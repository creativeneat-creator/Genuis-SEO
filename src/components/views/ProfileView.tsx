import React, { useEffect, useState } from 'react';
import { CheckCircle2, KeyRound, Mail, RefreshCw, Save, ShieldCheck, Upload, Wand2 } from 'lucide-react';
import type { Lang, UserNotificationPrefs, UserProfileViewPayload } from '../../../shared/types';
import { WORLD_CURRENCIES, WORLD_LANGUAGES } from '../../../shared/worldData';
import { api, clearBootstrapCache } from '../../lib/api';
import { compressImageInBrowser } from '../../lib/mediaCompression';
import { setInMemoryAccessToken } from '../../lib/supabaseClient';

interface ProfileViewProps {
  lang: Lang;
  onNotify: (msg: string, isError?: boolean) => void;
  onProfileSaved?: (profile: UserProfileViewPayload) => void;
  compactHeader?: boolean;
}

const DEFAULT_NOTIFS: UserNotificationPrefs = {
  emailAlerts: true,
  sslAlerts: true,
  leadAlerts: true,
  weeklyDigest: false,
};

export const ProfileView: React.FC<ProfileViewProps> = ({
  lang,
  onNotify,
  onProfileSaved,
  compactHeader = false,
}) => {
  const isFr = lang === 'fr';
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [applyingToolkit, setApplyingToolkit] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [profile, setProfile] = useState<UserProfileViewPayload | null>(null);
  const [notifs, setNotifs] = useState<UserNotificationPrefs>(DEFAULT_NOTIFS);

  // Password + OTP form
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [otpDestEmail, setOtpDestEmail] = useState('');
  const [otpChallengeId, setOtpChallengeId] = useState<string | null>(null);
  const [otpCode, setOtpCode] = useState('');
  const [otpLength, setOtpLength] = useState(6);
  const [otpMaskedEmail, setOtpMaskedEmail] = useState('');
  const [otpSandboxCode, setOtpSandboxCode] = useState('');
  const [otpCooldownSec, setOtpCooldownSec] = useState(0);
  const [requestingOtp, setRequestingOtp] = useState(false);
  const [savingPwd, setSavingPwd] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const res = await api.getMyProfile();
      setProfile(res.profile);
      setNotifs(res.profile.notifications || DEFAULT_NOTIFS);
      if (res.profile.defaultOtpEmail) {
        setOtpDestEmail((prev) => prev || res.profile.defaultOtpEmail || '');
      }
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Impossible de charger le profil.', true);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    setSaving(true);
    try {
      const res = await api.updateMyProfile({
        fullName: profile.fullName,
        jobTitle: profile.jobTitle,
        bio: profile.bio,
        company: profile.company,
        phone: profile.phone,
        whatsapp: profile.whatsapp,
        countryCode: profile.countryCode,
        city: profile.city,
        address: profile.address,
        timezone: profile.timezone,
        preferredLanguage: profile.preferredLanguage,
        preferredCurrency: profile.preferredCurrency,
        avatarUrl: profile.avatarUrl,
        twoFactorEnabled: profile.twoFactorEnabled,
        notifications: notifs,
      });
      const merged: UserProfileViewPayload = { ...profile, ...res.profile, notifications: notifs };
      setProfile(merged);
      onProfileSaved?.(merged);
      onNotify(
        res.syncWarning
          ? `Profil enregistré localement (sync cloud : ${res.syncWarning})`
          : isFr
            ? 'Profil mis à jour et synchronisé.'
            : 'Profile updated and synced.',
        Boolean(res.syncWarning)
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erreur lors de la sauvegarde.', true);
    } finally {
      setSaving(false);
    }
  };

  const handleAvatarUpload = async (file: File) => {
    if (!profile) return;
    setUploadingAvatar(true);
    try {
      const pre = await compressImageInBrowser(file, { preset: 'balanced', purpose: 'logo_light' });
      const up = await api.compressAndUploadB2Media(pre.file, {
        preset: 'balanced',
        purpose: 'logo_light',
        classification: 'logo',
        isPublic: true,
        originalSizeBytes: pre.originalBytes,
      });
      setProfile((p) => (p ? { ...p, avatarUrl: up.publicUrl } : p));
      await api.updateMyProfile({ avatarUrl: up.publicUrl });
      onNotify(isFr ? 'Photo de profil mise à jour.' : 'Profile photo updated.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Upload impossible.', true);
    } finally {
      setUploadingAvatar(false);
    }
  };

  useEffect(() => {
    if (otpCooldownSec <= 0) return;
    const timer = window.setInterval(() => {
      setOtpCooldownSec((s) => (s > 1 ? s - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [otpCooldownSec]);

  const validatePasswordFields = (): boolean => {
    if (profile?.hasPasswordAuth && !currentPassword.trim()) {
      onNotify(isFr ? 'Saisissez votre mot de passe actuel.' : 'Enter your current password.', true);
      return false;
    }
    if (newPassword.length < 8) {
      onNotify(isFr ? 'Minimum 8 caractères requis.' : 'At least 8 characters required.', true);
      return false;
    }
    if (newPassword !== confirmPassword) {
      onNotify(isFr ? 'Les mots de passe ne correspondent pas.' : 'Passwords do not match.', true);
      return false;
    }
    return true;
  };

  const handleRequestPasswordOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validatePasswordFields()) return;
    setRequestingOtp(true);
    try {
      const res = await api.requestProfilePasswordOtp({
        ...(profile?.isTestAccount && otpDestEmail.trim() ? { destinationEmail: otpDestEmail.trim() } : {}),
        lang,
      });
      setOtpChallengeId(res.challengeId);
      setOtpLength(res.otpLength || 6);
      setOtpMaskedEmail(res.maskedEmail);
      setOtpCooldownSec(res.resendCooldownSec || 45);
      setOtpSandboxCode(res.sandboxCode || '');
      setOtpCode(res.sandboxCode || '');
      onNotify(
        res.sandboxCode
          ? isFr
            ? `Code OTP (aperçu) : ${res.sandboxCode}`
            : `OTP code (preview): ${res.sandboxCode}`
          : isFr
            ? `Code OTP envoyé à ${res.maskedEmail}.`
            : `OTP code sent to ${res.maskedEmail}.`
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : isFr ? 'Envoi OTP impossible.' : 'Failed to send OTP.', true);
    } finally {
      setRequestingOtp(false);
    }
  };

  const handleResendPasswordOtp = async () => {
    if (!otpChallengeId || otpCooldownSec > 0) return;
    setRequestingOtp(true);
    try {
      const res = await api.resendProfilePasswordOtp({ challengeId: otpChallengeId, lang });
      setOtpCooldownSec(res.resendCooldownSec || 45);
      setOtpLength(res.otpLength || otpLength);
      if (res.sandboxCode) {
        setOtpSandboxCode(res.sandboxCode);
        setOtpCode(res.sandboxCode);
      }
      onNotify(
        res.sandboxCode
          ? isFr
            ? `Nouveau code OTP (aperçu) : ${res.sandboxCode}`
            : `New OTP code (preview): ${res.sandboxCode}`
          : isFr
            ? `Nouveau code OTP envoyé à ${otpMaskedEmail}.`
            : `New OTP code sent to ${otpMaskedEmail}.`
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : isFr ? 'Renvoi OTP impossible.' : 'Failed to resend OTP.', true);
    } finally {
      setRequestingOtp(false);
    }
  };

  const handleConfirmPasswordWithOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!otpChallengeId) {
      await handleRequestPasswordOtp(e);
      return;
    }
    if (!validatePasswordFields()) return;
    const cleanOtp = otpCode.replace(/\D/g, '');
    if (cleanOtp.length < 4) {
      onNotify(
        isFr ? `Saisissez le code OTP à ${otpLength} chiffres.` : `Enter the ${otpLength}-digit OTP code.`,
        true
      );
      return;
    }
    setSavingPwd(true);
    try {
      const res = await api.updateMyPassword({
        currentPassword: currentPassword || undefined,
        newPassword,
        otpChallengeId,
        otpCode: cleanOtp,
        lang,
      });
      if (res.token) {
        setInMemoryAccessToken(res.token);
      }
      clearBootstrapCache();
      if (res.testAccounts) {
        window.dispatchEvent(
          new CustomEvent('gseo:test-accounts-sync', {
            detail: { testAccounts: res.testAccounts },
          })
        );
        if (typeof BroadcastChannel !== 'undefined') {
          try {
            const bc = new BroadcastChannel('genuis_seo_test_accounts');
            bc.postMessage({ availability: res.testAccounts });
            bc.close();
          } catch {
            // ignore
          }
        }
      }
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setOtpChallengeId(null);
      setOtpCode('');
      setOtpSandboxCode('');
      setOtpCooldownSec(0);
      setProfile((p) => (p ? { ...p, hasPasswordAuth: true } : p));
      onNotify(
        res.syncWarning
          ? `${res.message || (isFr ? 'Mot de passe mis à jour.' : 'Password updated.')} (${res.syncWarning})`
          : res.message || (isFr ? 'Mot de passe mis à jour après vérification OTP.' : 'Password updated after OTP verification.'),
        Boolean(res.syncWarning)
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Impossible de modifier le mot de passe.', true);
    } finally {
      setSavingPwd(false);
    }
  };

  const handleApplyToToolkits = async () => {
    setApplyingToolkit(true);
    try {
      const res = await api.applyProfileToToolkits();
      onNotify(
        isFr
          ? `Coordonnées appliquées à ${res.updatedCount} Kit(s) Web (Contact & Mentions légales).`
          : `Details applied to ${res.updatedCount} Web Kit(s).`
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Action impossible.', true);
    } finally {
      setApplyingToolkit(false);
    }
  };

  if (loading && !profile) {
    return (
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-8 flex items-center justify-center gap-2 text-sm text-slate-500">
        <RefreshCw className="w-4 h-4 animate-spin" />
        <span>{isFr ? 'Chargement du profil…' : 'Loading profile…'}</span>
      </div>
    );
  }

  if (!profile) return null;

  const inputCls =
    'w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500/40';

  return (
    <div className="space-y-6 max-w-4xl">
      {!compactHeader && (
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div className="space-y-1">
            <h1 className="font-display text-2xl font-bold text-slate-950 dark:text-white">
              {isFr ? 'Mon Profil & Préférences' : 'My Profile & Preferences'}
            </h1>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              {profile.email}
              <span aria-hidden="true"> · </span>
              {profile.role.toUpperCase()}
              <span aria-hidden="true"> · </span>
              {isFr ? 'Forfait' : 'Plan'} {profile.planCode}
            </p>
          </div>
          <button
            type="button"
            disabled={applyingToolkit}
            onClick={() => void handleApplyToToolkits()}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-teal-500/40 text-xs font-semibold text-teal-700 dark:text-teal-300 hover:bg-teal-50 dark:hover:bg-teal-950/40 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
          >
            <Wand2 className="w-3.5 h-3.5" />
            <span>
              {applyingToolkit
                ? isFr ? 'Application…' : 'Applying…'
                : isFr ? 'Réutiliser dans mes Kit Web' : 'Apply to my Web Kits'}
            </span>
          </button>
        </div>
      )}

      <form onSubmit={handleSave} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-6 space-y-6">
        {/* Avatar row */}
        <div className="flex flex-col sm:flex-row sm:items-center gap-4 pb-5 border-b border-slate-200/80 dark:border-slate-800/80">
          <div className="w-16 h-16 rounded-full border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 overflow-hidden flex items-center justify-center shrink-0">
            {profile.avatarUrl ? (
              <img
                src={profile.avatarUrl}
                alt={profile.fullName}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            ) : (
              <span className="text-lg font-bold text-slate-600 dark:text-slate-300">
                {(profile.fullName || profile.email).slice(0, 2).toUpperCase()}
              </span>
            )}
          </div>
          <div className="space-y-1 flex-1 min-w-0">
            <p className="text-sm font-semibold text-slate-950 dark:text-white">{profile.fullName || profile.email}</p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {isFr ? 'Photo compressée et stockée sans base64.' : 'Compressed photo stored without base64.'}
            </p>
            <label className="inline-flex items-center gap-1.5 text-xs font-medium text-teal-700 dark:text-teal-400 hover:underline cursor-pointer pt-1">
              <Upload className="w-3.5 h-3.5" />
              <span>{uploadingAvatar ? (isFr ? 'Envoi…' : 'Uploading…') : isFr ? 'Changer la photo' : 'Change photo'}</span>
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                disabled={uploadingAvatar}
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  e.target.value = '';
                  if (f) void handleAvatarUpload(f);
                }}
              />
            </label>
          </div>
        </div>

        {/* Identity fields */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <label className="space-y-1.5 text-xs font-medium text-slate-700 dark:text-slate-300">
            <span>{isFr ? 'Nom complet' : 'Full name'}</span>
            <input
              type="text"
              required
              value={profile.fullName || ''}
              onChange={(e) => setProfile({ ...profile, fullName: e.target.value })}
              className={inputCls}
            />
          </label>
          <label className="space-y-1.5 text-xs font-medium text-slate-700 dark:text-slate-300">
            <span>{isFr ? 'Fonction / Rôle' : 'Job title'}</span>
            <input
              type="text"
              value={profile.jobTitle || ''}
              onChange={(e) => setProfile({ ...profile, jobTitle: e.target.value })}
              className={inputCls}
            />
          </label>
          <label className="space-y-1.5 text-xs font-medium text-slate-700 dark:text-slate-300">
            <span>{isFr ? 'Entreprise / Organisation' : 'Company / Organization'}</span>
            <input
              type="text"
              value={profile.company || ''}
              onChange={(e) => setProfile({ ...profile, company: e.target.value })}
              className={inputCls}
            />
          </label>
          <label className="space-y-1.5 text-xs font-medium text-slate-700 dark:text-slate-300">
            <span>{isFr ? 'Téléphone' : 'Phone'}</span>
            <input
              type="text"
              value={profile.phone || ''}
              onChange={(e) => setProfile({ ...profile, phone: e.target.value })}
              className={inputCls}
            />
          </label>
          <label className="space-y-1.5 text-xs font-medium text-slate-700 dark:text-slate-300">
            <span>WhatsApp</span>
            <input
              type="text"
              value={profile.whatsapp || ''}
              onChange={(e) => setProfile({ ...profile, whatsapp: e.target.value })}
              className={inputCls}
            />
          </label>
          <label className="space-y-1.5 text-xs font-medium text-slate-700 dark:text-slate-300">
            <span>{isFr ? 'Adresse postale' : 'Address'}</span>
            <input
              type="text"
              value={profile.address || ''}
              onChange={(e) => setProfile({ ...profile, address: e.target.value })}
              className={inputCls}
            />
          </label>
          <label className="space-y-1.5 text-xs font-medium text-slate-700 dark:text-slate-300">
            <span>{isFr ? 'Ville' : 'City'}</span>
            <input
              type="text"
              value={profile.city || ''}
              onChange={(e) => setProfile({ ...profile, city: e.target.value })}
              className={inputCls}
            />
          </label>
          <label className="space-y-1.5 text-xs font-medium text-slate-700 dark:text-slate-300">
            <span>{isFr ? 'Code pays (ISO)' : 'Country code (ISO)'}</span>
            <input
              type="text"
              maxLength={2}
              value={profile.countryCode || ''}
              onChange={(e) => setProfile({ ...profile, countryCode: e.target.value.toUpperCase() })}
              className={inputCls}
            />
          </label>
          <label className="space-y-1.5 text-xs font-medium text-slate-700 dark:text-slate-300">
            <span>{isFr ? 'Langue préférée' : 'Preferred language'}</span>
            <select
              value={profile.preferredLanguage || 'fr'}
              onChange={(e) => setProfile({ ...profile, preferredLanguage: e.target.value })}
              className={inputCls}
            >
              {WORLD_LANGUAGES.map((l) => (
                <option key={l.code} value={l.code}>{l.name}</option>
              ))}
            </select>
          </label>
          <label className="space-y-1.5 text-xs font-medium text-slate-700 dark:text-slate-300">
            <span>{isFr ? 'Devise préférée' : 'Preferred currency'}</span>
            <select
              value={profile.preferredCurrency || 'EUR'}
              onChange={(e) => setProfile({ ...profile, preferredCurrency: e.target.value })}
              className={inputCls}
            >
              {WORLD_CURRENCIES.map((c) => (
                <option key={c.code} value={c.code}>{c.code} — {c.name}</option>
              ))}
            </select>
          </label>
        </div>

        <label className="block space-y-1.5 text-xs font-medium text-slate-700 dark:text-slate-300">
          <span>{isFr ? 'Présentation courte' : 'Short bio'}</span>
          <textarea
            rows={2}
            value={profile.bio || ''}
            onChange={(e) => setProfile({ ...profile, bio: e.target.value })}
            className={inputCls}
          />
        </label>

        {/* Notifications */}
        <div className="pt-4 border-t border-slate-200/80 dark:border-slate-800/80 space-y-3">
          <p className="text-sm font-semibold text-slate-950 dark:text-white">
            {isFr ? 'Préférences d’alertes' : 'Alert preferences'}
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs text-slate-700 dark:text-slate-300">
            {(
              [
                ['emailAlerts', isFr ? 'Alertes critiques par e-mail' : 'Critical email alerts'],
                ['sslAlerts', isFr ? 'Alertes expiration SSL & panne' : 'SSL expiry & outage alerts'],
                ['leadAlerts', isFr ? 'Nouveaux messages / leads Contact' : 'New Contact form leads'],
                ['weeklyDigest', isFr ? 'Résumé hebdomadaire SEO' : 'Weekly SEO digest'],
              ] as const
            ).map(([key, label]) => (
              <label key={key} className="flex items-center gap-2.5 cursor-pointer py-1">
                <input
                  type="checkbox"
                  checked={notifs[key]}
                  onChange={(e) => setNotifs({ ...notifs, [key]: e.target.checked })}
                  className="rounded border-slate-300 text-teal-600 focus:ring-teal-500"
                />
                <span>{label}</span>
              </label>
            ))}
          </div>
        </div>

        <div className="flex items-center justify-end pt-2">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-950 text-xs font-semibold hover:opacity-90 transition-opacity cursor-pointer disabled:opacity-60"
          >
            <Save className="w-3.5 h-3.5" />
            <span>{saving ? (isFr ? 'Enregistrement…' : 'Saving…') : isFr ? 'Enregistrer mon profil' : 'Save profile'}</span>
          </button>
        </div>
      </form>

      {/* Security / OTP-Verified Password section */}
      <form
        onSubmit={otpChallengeId ? handleConfirmPasswordWithOtp : handleRequestPasswordOtp}
        className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-6 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-slate-950 dark:text-white flex items-center gap-2">
              <KeyRound className="w-4 h-4 text-teal-600 dark:text-teal-400" />
              <span>{isFr ? 'Sécurité du compte (Modification avec OTP)' : 'Account Security (OTP Verification)'}</span>
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {isFr
                ? 'Un code OTP à usage unique envoyé par e-mail confirme chaque changement de mot de passe.'
                : 'A single-use email OTP verification code confirms every password change.'}
            </p>
          </div>
          {profile.emailVerified && (
            <span className="inline-flex items-center gap-1 text-xs text-emerald-700 dark:text-emerald-400">
              <CheckCircle2 className="w-3.5 h-3.5" />
              {isFr ? 'E-mail vérifié' : 'Email verified'}
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {profile.hasPasswordAuth && (
            <label className="space-y-1.5 text-xs font-medium text-slate-700 dark:text-slate-300">
              <span>{isFr ? 'Mot de passe actuel' : 'Current password'}</span>
              <input
                type="password"
                required
                disabled={Boolean(otpChallengeId)}
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                className={inputCls}
              />
            </label>
          )}
          <label className="space-y-1.5 text-xs font-medium text-slate-700 dark:text-slate-300">
            <span>{isFr ? 'Nouveau mot de passe (min 8 car.)' : 'New password (min 8 chars)'}</span>
            <input
              type="password"
              required
              minLength={8}
              disabled={Boolean(otpChallengeId)}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className={inputCls}
            />
          </label>
          <label className="space-y-1.5 text-xs font-medium text-slate-700 dark:text-slate-300">
            <span>{isFr ? 'Confirmer' : 'Confirm'}</span>
            <input
              type="password"
              required
              minLength={8}
              disabled={Boolean(otpChallengeId)}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              className={inputCls}
            />
          </label>
        </div>

        {profile.isTestAccount && !otpChallengeId && (
          <label className="block space-y-1.5 text-xs font-medium text-slate-700 dark:text-slate-300">
            <span className="inline-flex items-center gap-1.5">
              <Mail className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
              {isFr
                ? 'E-mail réel de réception du code OTP (pour recevoir le code par e-mail)'
                : 'Real email address for OTP delivery'}
            </span>
            <input
              type="email"
              value={otpDestEmail}
              onChange={(e) => setOtpDestEmail(e.target.value)}
              placeholder={isFr ? 'ex: votre.email@gmail.com' : 'e.g. your.email@gmail.com'}
              className={inputCls}
            />
          </label>
        )}

        {otpChallengeId && (
          <div className="rounded-xl border border-teal-500/30 bg-teal-50/50 dark:bg-teal-950/25 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="inline-flex items-center gap-1.5 font-semibold text-teal-800 dark:text-teal-200">
                <ShieldCheck className="w-4 h-4" />
                {isFr
                  ? `Code OTP à ${otpLength} chiffres envoyé vers ${otpMaskedEmail}`
                  : `${otpLength}-digit OTP code sent to ${otpMaskedEmail}`}
              </span>
              <button
                type="button"
                disabled={requestingOtp || otpCooldownSec > 0}
                onClick={() => void handleResendPasswordOtp()}
                className="text-xs font-semibold text-teal-700 dark:text-teal-300 hover:underline disabled:opacity-50 cursor-pointer"
              >
                {otpCooldownSec > 0
                  ? isFr
                    ? `Renvoyer (${otpCooldownSec}s)`
                    : `Resend (${otpCooldownSec}s)`
                  : isFr
                    ? 'Renvoyer le code'
                    : 'Resend code'}
              </button>
            </div>
            {otpSandboxCode && (
              <p className="text-[11px] font-mono text-amber-700 dark:text-amber-300">
                {isFr ? `Code aperçu local : ${otpSandboxCode}` : `Preview code: ${otpSandboxCode}`}
              </p>
            )}
            <div className="flex flex-col sm:flex-row sm:items-center gap-3">
              <input
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                required
                maxLength={10}
                value={otpCode}
                onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, ''))}
                placeholder={isFr ? `Code à ${otpLength} chiffres` : `${otpLength}-digit code`}
                className="w-full sm:w-56 rounded-lg border border-teal-400/50 dark:border-teal-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm font-mono tracking-widest text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500/40"
              />
              <button
                type="button"
                onClick={() => {
                  setOtpChallengeId(null);
                  setOtpCode('');
                  setOtpSandboxCode('');
                }}
                className="text-xs text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200 underline self-start sm:self-center cursor-pointer"
              >
                {isFr ? 'Modifier les mots de passe' : 'Edit passwords'}
              </button>
            </div>
          </div>
        )}

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={requestingOtp || savingPwd}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold transition-colors cursor-pointer disabled:opacity-60"
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>
              {otpChallengeId
                ? savingPwd
                  ? isFr ? 'Vérification OTP…' : 'Verifying OTP…'
                  : isFr ? 'Confirmer avec le code OTP' : 'Confirm with OTP code'
                : requestingOtp
                  ? isFr ? 'Envoi du code OTP…' : 'Sending OTP…'
                  : isFr ? 'Recevoir le code OTP et valider' : 'Send OTP code to verify'}
            </span>
          </button>
        </div>
      </form>
    </div>
  );
};
