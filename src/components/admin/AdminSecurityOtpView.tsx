import React, { useCallback, useEffect, useState } from 'react';
import {
  Check,
  KeyRound,
  Loader2,
  Lock,
  Mail,
  Plus,
  RefreshCw,
  Save,
  Send,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import type { Lang, SecurityPolicyConfig, TestAccountsAvailability } from '../../../shared/types';
import {
  api,
  setInMemoryAdminVaultToken,
  type AdminSecurityPolicyResponse,
} from '../../lib/api';
import { TestAccountsToggleCard } from './TestAccountsToggleCard';

interface AdminSecurityOtpViewProps {
  lang: Lang;
  currentActorEmail?: string;
  onNotify?: (msg: string, ok?: boolean) => void;
  onOpenServers?: () => void;
  onTestAccountsUpdated?: (availability?: TestAccountsAvailability) => void;
}

export function AdminSecurityOtpView({
  lang,
  currentActorEmail,
  onNotify,
  onOpenServers,
  onTestAccountsUpdated,
}: AdminSecurityOtpViewProps) {
  const isFr = lang === 'fr';
  const [data, setData] = useState<AdminSecurityPolicyResponse | null>(null);
  const [draft, setDraft] = useState<SecurityPolicyConfig | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  // Blocked email domains state
  const [newDomain, setNewDomain] = useState('');
  const [domainBusy, setDomainBusy] = useState(false);

  // Vault passcode setup / change state
  const [currentPwd, setCurrentPwd] = useState('');
  const [newPwd, setNewPwd] = useState('');
  const [confirmPwd, setConfirmPwd] = useState('');
  const [pwdBusy, setPwdBusy] = useState(false);
  const [pwdMsg, setPwdMsg] = useState<{ ok: boolean; text: string } | null>(null);

  // Live OTP test state
  const [testEmail, setTestEmail] = useState('');
  const [testBusy, setTestBusy] = useState(false);
  const [testResult, setTestResult] = useState<{ ok: boolean; text: string } | null>(null);

  const loadPolicy = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.adminGetSecurityPolicy();
      setData(res);
      setDraft(res.policy);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : isFr
            ? 'Impossible de charger la politique de sécurité et OTP.'
            : 'Unable to load security and OTP policy.'
      );
    } finally {
      setLoading(false);
    }
  }, [isFr]);

  useEffect(() => {
    void loadPolicy();
  }, [loadPolicy]);

  const setField = <K extends keyof SecurityPolicyConfig>(key: K, value: SecurityPolicyConfig[K]) => {
    setDraft((cur) => (cur ? { ...cur, [key]: value } : cur));
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft) return;
    setSaving(true);
    setError('');
    setSuccessMsg('');
    try {
      const res = await api.adminUpdateSecurityPolicy({
        otpLength: draft.otpLength,
        otpTtlMinutes: draft.otpTtlMinutes,
        otpMaxAttempts: draft.otpMaxAttempts,
        otpLockoutMinutes: draft.otpLockoutMinutes,
        otpMaxResends: draft.otpMaxResends,
        otpResendCooldownSec: draft.otpResendCooldownSec,
        otpAllowSandboxInDev: draft.otpAllowSandboxInDev,
        minPasswordLength: draft.minPasswordLength,
        minPasswordClasses: draft.minPasswordClasses,
        blockCommonWeakPasswords: draft.blockCommonWeakPasswords,
        blockEmailInPassword: draft.blockEmailInPassword,
        protectServersEnv: draft.protectServersEnv,
        serversRequirePassword: draft.serversRequirePassword,
        serversRequireOtp: draft.serversRequireOtp,
        serversUnlockTtlMinutes: draft.serversUnlockTtlMinutes,
        serversOtpEmailOverride: (draft.serversOtpEmailOverride || '').trim(),
      });
      setDraft(res.policy);
      setData((cur) => (cur ? { ...cur, policy: res.policy, vaultStatus: res.vaultStatus } : cur));
      const msg = isFr
        ? 'Politique Sécurité & OTP enregistrée et appliquée immédiatement.'
        : 'Security & OTP policy saved and applied immediately.';
      setSuccessMsg(msg);
      onNotify?.(msg, true);
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : isFr
            ? 'Échec de l’enregistrement.'
            : 'Save failed.';
      setError(msg);
      onNotify?.(msg, false);
    } finally {
      setSaving(false);
    }
  };

  const handleAddDomain = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newDomain.trim()) return;
    setDomainBusy(true);
    setError('');
    try {
      const res = await api.adminAddBlockedEmailDomain(newDomain.trim());
      setData((cur) => (cur ? { ...cur, blockedEmailDomains: res.blockedEmailDomains } : cur));
      setNewDomain('');
      onNotify?.(isFr ? 'Domaine ajouté à la liste noire.' : 'Domain blocked.', true);
    } catch (err) {
      setError(err instanceof Error ? err.message : isFr ? 'Domaine invalide.' : 'Invalid domain.');
    } finally {
      setDomainBusy(false);
    }
  };

  const handleRemoveDomain = async (domain: string) => {
    setDomainBusy(true);
    try {
      const res = await api.adminRemoveBlockedEmailDomain(domain);
      setData((cur) => (cur ? { ...cur, blockedEmailDomains: res.blockedEmailDomains } : cur));
      onNotify?.(isFr ? 'Domaine retiré.' : 'Domain removed.', true);
    } catch (err) {
      setError(err instanceof Error ? err.message : isFr ? 'Suppression impossible.' : 'Remove failed.');
    } finally {
      setDomainBusy(false);
    }
  };

  const handleSaveVaultPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwdMsg(null);
    if (!newPwd || newPwd !== confirmPwd) {
      setPwdMsg({
        ok: false,
        text: isFr ? 'Les deux mots de passe ne correspondent pas.' : 'Passwords do not match.',
      });
      return;
    }
    setPwdBusy(true);
    try {
      const isInitial = data?.vaultStatus.canClaimInitialPasscode;
      const res = isInitial
        ? await api.adminClaimServersVaultPassword(newPwd)
        : await api.adminChangeServersVaultPassword({ currentPassword: currentPwd, newPassword: newPwd });
      setInMemoryAdminVaultToken(null);
      setData((cur) =>
        cur
          ? {
              ...cur,
              vaultStatus: res.status,
              secretsHealth: { ...cur.secretsHealth, vaultPasscodeConfigured: true },
            }
          : cur
      );
      setCurrentPwd('');
      setNewPwd('');
      setConfirmPwd('');
      const msg = isInitial
        ? isFr
          ? 'Mot de passe coffre créé et scellé dans le coffre chiffré.'
          : 'Vault passcode created and sealed in encrypted vault.'
        : isFr
          ? 'Mot de passe coffre modifié. Toutes les sessions coffre précédentes sont révoquées.'
          : 'Vault passcode updated. Previous unlock sessions have been revoked.';
      setPwdMsg({ ok: true, text: msg });
      onNotify?.(msg, true);
    } catch (err) {
      setPwdMsg({
        ok: false,
        text: err instanceof Error ? err.message : isFr ? 'Impossible de mettre à jour le mot de passe.' : 'Failed to update passcode.',
      });
    } finally {
      setPwdBusy(false);
    }
  };

  const handleSendTestOtp = async () => {
    setTestBusy(true);
    setTestResult(null);
    try {
      const res = await api.adminSendTestOtp({
        email: testEmail.trim() || undefined,
        lang,
      });
      const devNote = res.sandboxCode
        ? isFr
          ? ` (Aperçu dev : ${res.sandboxCode})`
          : ` (Dev preview: ${res.sandboxCode})`
        : '';
      setTestResult({
        ok: true,
        text: isFr
          ? `OTP de test (${res.otpLength} chiffres) envoyé vers ${res.maskedEmail} via ${res.provider}.${devNote}`
          : `Test OTP (${res.otpLength} digits) sent to ${res.maskedEmail} via ${res.provider}.${devNote}`,
      });
    } catch (err) {
      setTestResult({
        ok: false,
        text: err instanceof Error ? err.message : isFr ? 'Échec de l’envoi du test OTP.' : 'Test OTP failed.',
      });
    } finally {
      setTestBusy(false);
    }
  };

  const handleLockNow = async () => {
    try {
      const res = await api.adminLockServersVault();
      setInMemoryAdminVaultToken(null);
      setData((cur) => (cur ? { ...cur, vaultStatus: res.status } : cur));
      onNotify?.(isFr ? 'Section Serveurs & Variables verrouillée.' : 'Servers & Env Vars locked.', true);
    } catch (err) {
      setError(err instanceof Error ? err.message : isFr ? 'Verrouillage impossible.' : 'Lock failed.');
    }
  };

  if (loading && !draft) {
    return (
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-8 flex items-center justify-center gap-2.5 text-sm text-slate-500">
        <Loader2 className="w-4 h-4 animate-spin text-teal-600" />
        <span>{isFr ? 'Chargement de la politique Sécurité & OTP…' : 'Loading Security & OTP policy…'}</span>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-5 sm:p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-2 text-xs font-semibold text-teal-600 dark:text-teal-400">
            <ShieldCheck className="w-4 h-4" />
            <span>{isFr ? 'Gouvernance Authentification & Coffre' : 'Authentication & Vault Governance'}</span>
          </div>
          <h1 className="font-display text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            {isFr ? 'Sécurité, Politique OTP & Protection du Coffre' : 'Security, OTP Policy & Vault Protection'}
          </h1>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 max-w-3xl">
            {isFr
              ? 'Réglez ici le nombre de chiffres des codes OTP, leur durée de validité, l’anti-brute-force, les règles de mot de passe et la double protection (Mot de passe + OTP e-mail) de la section Serveurs & Variables.'
              : 'Configure OTP digit length, lifetime, brute-force lockouts, password rules, and password + email OTP protection for Servers & Env Vars.'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {onOpenServers && (
            <button
              type="button"
              onClick={onOpenServers}
              className="min-h-[40px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1.5"
            >
              <Lock className="w-3.5 h-3.5" />
              <span>{isFr ? 'Ouvrir Serveurs & Variables' : 'Open Servers & Env Vars'}</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => void loadPolicy()}
            disabled={loading}
            className="min-h-[40px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1.5"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>{isFr ? 'Actualiser' : 'Refresh'}</span>
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      {data && draft && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-4">
            <p className="text-[11px] font-medium text-slate-500">{isFr ? 'Format OTP actif' : 'Active OTP format'}</p>
            <p className="font-mono text-2xl font-bold tabular-nums text-slate-900 dark:text-white mt-1">
              {draft.otpLength} {isFr ? 'chiffres' : 'digits'}
            </p>
            <p className="text-[11px] text-slate-500 mt-0.5">
              {isFr ? `Validité ${draft.otpTtlMinutes} min · ${draft.otpMaxAttempts} essais` : `Valid ${draft.otpTtlMinutes}m · ${draft.otpMaxAttempts} tries`}
            </p>
          </div>
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-4">
            <p className="text-[11px] font-medium text-slate-500">{isFr ? 'Fournisseur e-mail OTP' : 'OTP email provider'}</p>
            <p
              className={`text-lg font-bold mt-1.5 ${
                data.emailProvider.configured
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : 'text-amber-600 dark:text-amber-400'
              }`}
            >
              {data.emailProvider.configured
                ? data.emailProvider.provider.toUpperCase()
                : data.emailProvider.sandboxAllowed
                  ? isFr ? 'Sandbox dev actif' : 'Dev sandbox on'
                  : isFr ? 'Non configuré' : 'Not configured'}
            </p>
            <p className="text-[11px] text-slate-500 mt-0.5 truncate">{data.emailProvider.fromAddress}</p>
          </div>
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-4">
            <p className="text-[11px] font-medium text-slate-500">{isFr ? 'Verrou Serveurs & Variables' : 'Servers & Env Lock'}</p>
            <p
              className={`text-lg font-bold mt-1.5 ${
                draft.protectServersEnv
                  ? 'text-teal-600 dark:text-teal-400'
                  : 'text-rose-600 dark:text-rose-400'
              }`}
            >
              {draft.protectServersEnv ? (isFr ? 'Protégé' : 'Protected') : isFr ? 'Désactivé' : 'Disabled'}
            </p>
            <p className="text-[11px] text-slate-500 mt-0.5">
              {draft.protectServersEnv
                ? `${draft.serversRequirePassword ? (isFr ? 'Mot de passe' : 'Password') : ''}${
                    draft.serversRequirePassword && draft.serversRequireOtp ? ' + ' : ''
                  }${draft.serversRequireOtp ? 'OTP e-mail' : ''} · ${draft.serversUnlockTtlMinutes}m`
                : isFr
                  ? 'Accès admin direct'
                  : 'Direct admin access'}
            </p>
          </div>
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-4">
            <p className="text-[11px] font-medium text-slate-500">{isFr ? 'Clé maître OTP' : 'OTP Master Secret'}</p>
            <p
              className={`text-lg font-bold mt-1.5 ${
                data.secretsHealth.otpMasterSecretConfigured
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : 'text-amber-600 dark:text-amber-400'
              }`}
            >
              {data.secretsHealth.otpMasterSecretConfigured
                ? isFr ? 'Configurée (env)' : 'Set (env)'
                : isFr ? 'Clé runtime auto' : 'Auto runtime key'}
            </p>
            <p className="text-[11px] text-slate-500 mt-0.5 font-mono">{data.secretsHealth.nodeEnv}</p>
          </div>
        </div>
      )}

      {error && (
        <div className="rounded-xl border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/30 px-4 py-3 text-xs text-rose-800 dark:text-rose-200">
          {error}
        </div>
      )}
      {successMsg && (
        <div className="rounded-xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50 dark:bg-emerald-950/30 px-4 py-3 text-xs text-emerald-800 dark:text-emerald-200 flex items-center gap-2">
          <Check className="w-4 h-4 shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      {draft && (
        <TestAccountsToggleCard
          lang={lang}
          accounts={draft.testAccountsEnabled}
          currentActorEmail={currentActorEmail}
          onNotify={onNotify}
          onUpdated={(nextAccounts, availability) => {
            setDraft((cur) => (cur ? { ...cur, testAccountsEnabled: nextAccounts } : cur));
            setData((cur) =>
              cur
                ? {
                    ...cur,
                    policy: { ...cur.policy, testAccountsEnabled: nextAccounts },
                    ...(availability ? { testAccounts: availability } : {}),
                  }
                : cur
            );
            onTestAccountsUpdated?.(availability);
          }}
        />
      )}

      {/* MAIN POLICY FORM */}
      {draft && (
        <form onSubmit={handleSave} className="space-y-6">
          {/* 1. OTP POLICY */}
          <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-5 sm:p-6 space-y-5">
            <div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <KeyRound className="w-4 h-4 text-teal-600" />
                <span>{isFr ? '1. Configuration des codes OTP e-mail' : '1. Email OTP Code Settings'}</span>
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                {isFr
                  ? 'Appliqué immédiatement à l’inscription, à la réinitialisation de mot de passe et au déverrouillage coffre.'
                  : 'Applied immediately to signup, password reset, and vault unlock challenges.'}
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <label className="space-y-1.5 text-xs">
                <span className="font-medium text-slate-700 dark:text-slate-300">
                  {isFr ? 'Nombre de chiffres OTP (4 à 10)' : 'OTP digit length (4 to 10)'}
                </span>
                <select
                  value={draft.otpLength}
                  onChange={(e) => setField('otpLength', Number(e.target.value))}
                  className="w-full min-h-[42px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 font-mono"
                >
                  {[4, 5, 6, 7, 8, 9, 10].map((n) => (
                    <option key={n} value={n}>
                      {n} {isFr ? 'chiffres' : 'digits'}{n === 6 ? (isFr ? ' (standard)' : ' (default)') : n === 8 ? (isFr ? ' (renforcé)' : ' (strong)') : ''}
                    </option>
                  ))}
                </select>
              </label>

              <label className="space-y-1.5 text-xs">
                <span className="font-medium text-slate-700 dark:text-slate-300">
                  {isFr ? 'Durée de validité (minutes)' : 'Code lifetime (minutes)'}
                </span>
                <input
                  type="number"
                  min={1}
                  max={30}
                  value={draft.otpTtlMinutes}
                  onChange={(e) => setField('otpTtlMinutes', Number(e.target.value))}
                  className="w-full min-h-[42px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 font-mono tabular-nums"
                />
              </label>

              <label className="space-y-1.5 text-xs">
                <span className="font-medium text-slate-700 dark:text-slate-300">
                  {isFr ? 'Essais max avant verrouillage' : 'Max attempts before lockout'}
                </span>
                <input
                  type="number"
                  min={3}
                  max={10}
                  value={draft.otpMaxAttempts}
                  onChange={(e) => setField('otpMaxAttempts', Number(e.target.value))}
                  className="w-full min-h-[42px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 font-mono tabular-nums"
                />
              </label>

              <label className="space-y-1.5 text-xs">
                <span className="font-medium text-slate-700 dark:text-slate-300">
                  {isFr ? 'Durée de verrouillage (minutes)' : 'Lockout duration (minutes)'}
                </span>
                <input
                  type="number"
                  min={5}
                  max={120}
                  value={draft.otpLockoutMinutes}
                  onChange={(e) => setField('otpLockoutMinutes', Number(e.target.value))}
                  className="w-full min-h-[42px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 font-mono tabular-nums"
                />
              </label>

              <label className="space-y-1.5 text-xs">
                <span className="font-medium text-slate-700 dark:text-slate-300">
                  {isFr ? 'Renvois max par défi' : 'Max resends per challenge'}
                </span>
                <input
                  type="number"
                  min={1}
                  max={10}
                  value={draft.otpMaxResends}
                  onChange={(e) => setField('otpMaxResends', Number(e.target.value))}
                  className="w-full min-h-[42px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 font-mono tabular-nums"
                />
              </label>

              <label className="space-y-1.5 text-xs">
                <span className="font-medium text-slate-700 dark:text-slate-300">
                  {isFr ? 'Délai initial de renvoi (secondes)' : 'Base resend cooldown (seconds)'}
                </span>
                <input
                  type="number"
                  min={15}
                  max={180}
                  value={draft.otpResendCooldownSec}
                  onChange={(e) => setField('otpResendCooldownSec', Number(e.target.value))}
                  className="w-full min-h-[42px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 font-mono tabular-nums"
                />
              </label>
            </div>

            <label className="flex items-start gap-3 text-xs pt-1 cursor-pointer">
              <input
                type="checkbox"
                checked={draft.otpAllowSandboxInDev}
                onChange={(e) => setField('otpAllowSandboxInDev', e.target.checked)}
                className="mt-0.5 rounded border-slate-300 text-teal-600 focus:ring-teal-500"
              />
              <span>
                <strong className="text-slate-900 dark:text-white">
                  {isFr ? 'Autoriser le mode aperçu OTP hors production' : 'Allow OTP preview sandbox outside production'}
                </strong>
                <span className="block text-slate-500">
                  {isFr
                    ? 'Toujours bloqué automatiquement lorsque NODE_ENV=production. Utile en prévisualisation sans serveur SMTP/Resend configuré.'
                    : 'Always strictly disabled when NODE_ENV=production. Useful for preview testing before SMTP/Resend is configured.'}
                </span>
              </span>
            </label>
          </section>

          {/* 2. PASSWORD POLICY */}
          <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-5 sm:p-6 space-y-5">
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">
              {isFr ? '2. Politique de robustesse des mots de passe' : '2. Password Strength Policy'}
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <label className="space-y-1.5 text-xs">
                <span className="font-medium text-slate-700 dark:text-slate-300">
                  {isFr ? 'Longueur minimale (8 à 24)' : 'Minimum length (8 to 24)'}
                </span>
                <input
                  type="number"
                  min={8}
                  max={24}
                  value={draft.minPasswordLength}
                  onChange={(e) => setField('minPasswordLength', Number(e.target.value))}
                  className="w-full min-h-[42px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 font-mono tabular-nums"
                />
              </label>

              <label className="space-y-1.5 text-xs">
                <span className="font-medium text-slate-700 dark:text-slate-300">
                  {isFr ? 'Types de caractères requis (maj, min, chiffre, symbole)' : 'Required character classes'}
                </span>
                <select
                  value={draft.minPasswordClasses}
                  onChange={(e) => setField('minPasswordClasses', Number(e.target.value))}
                  className="w-full min-h-[42px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3"
                >
                  <option value={2}>{isFr ? '2 types minimum' : 'At least 2 classes'}</option>
                  <option value={3}>{isFr ? '3 types minimum (recommandé)' : 'At least 3 classes (recommended)'}</option>
                  <option value={4}>{isFr ? '4 types obligatoires (strict)' : 'All 4 classes required (strict)'}</option>
                </select>
              </label>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <label className="flex items-start gap-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={draft.blockCommonWeakPasswords}
                  onChange={(e) => setField('blockCommonWeakPasswords', e.target.checked)}
                  className="mt-0.5 rounded border-slate-300 text-teal-600 focus:ring-teal-500"
                />
                <span className="text-slate-700 dark:text-slate-300">
                  {isFr ? 'Bloquer les mots de passe courants / faibles' : 'Block common weak passwords'}
                </span>
              </label>
              <label className="flex items-start gap-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={draft.blockEmailInPassword}
                  onChange={(e) => setField('blockEmailInPassword', e.target.checked)}
                  className="mt-0.5 rounded border-slate-300 text-teal-600 focus:ring-teal-500"
                />
                <span className="text-slate-700 dark:text-slate-300">
                  {isFr ? 'Interdire l’identifiant e-mail dans le mot de passe' : 'Disallow email username inside password'}
                </span>
              </label>
            </div>
          </section>

          {/* 3. SERVERS & ENV VAULT PROTECTION */}
          <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-5 sm:p-6 space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <Lock className="w-4 h-4 text-teal-600" />
                  <span>{isFr ? '3. Verrou de la section « Serveurs & Variables »' : '3. « Servers & Env Vars » Vault Lock'}</span>
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  {isFr
                    ? 'Exige une double vérification avant d’afficher les URLs, webhooks et statuts serveur. Désactiver ou alléger ce verrou nécessite une session coffre déverrouillée.'
                    : 'Requires step-up verification before displaying URLs, webhooks, and env statuses. Relaxing this lock requires an unlocked vault session.'}
                </p>
              </div>
              {data?.vaultStatus.unlocked && draft.protectServersEnv && (
                <button
                  type="button"
                  onClick={() => void handleLockNow()}
                  className="min-h-[34px] px-3 rounded-lg border border-amber-300 dark:border-amber-800 text-[11px] font-semibold text-amber-700 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-950/30"
                >
                  {isFr ? 'Verrouiller maintenant' : 'Lock now'}
                </button>
              )}
            </div>

            <div className="space-y-3 text-xs">
              <label className="flex items-start gap-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={draft.protectServersEnv}
                  onChange={(e) => setField('protectServersEnv', e.target.checked)}
                  className="mt-0.5 rounded border-slate-300 text-teal-600 focus:ring-teal-500"
                />
                <span className="text-slate-800 dark:text-slate-200 font-medium">
                  {isFr ? 'Activer le verrouillage de « Serveurs & Variables »' : 'Enable lock on « Servers & Env Vars »'}
                </span>
              </label>

              <div className="pl-6 grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="flex items-start gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={draft.serversRequirePassword}
                    disabled={!draft.protectServersEnv}
                    onChange={(e) => setField('serversRequirePassword', e.target.checked)}
                    className="mt-0.5 rounded border-slate-300 text-teal-600 focus:ring-teal-500 disabled:opacity-50"
                  />
                  <span className="text-slate-700 dark:text-slate-300">
                    {isFr ? 'Exiger le mot de passe coffre' : 'Require vault passcode'}
                  </span>
                </label>

                <label className="flex items-start gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={draft.serversRequireOtp}
                    disabled={!draft.protectServersEnv}
                    onChange={(e) => setField('serversRequireOtp', e.target.checked)}
                    className="mt-0.5 rounded border-slate-300 text-teal-600 focus:ring-teal-500 disabled:opacity-50"
                  />
                  <span className="text-slate-700 dark:text-slate-300">
                    {isFr ? 'Exiger un code OTP par e-mail' : 'Require email OTP code'}
                  </span>
                </label>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <label className="space-y-1.5 text-xs">
                <span className="font-medium text-slate-700 dark:text-slate-300">
                  {isFr ? 'Durée d’accès après déverrouillage (minutes)' : 'Unlock session duration (minutes)'}
                </span>
                <input
                  type="number"
                  min={5}
                  max={120}
                  value={draft.serversUnlockTtlMinutes}
                  onChange={(e) => setField('serversUnlockTtlMinutes', Number(e.target.value))}
                  className="w-full min-h-[42px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 font-mono tabular-nums"
                />
              </label>

              <label className="space-y-1.5 text-xs">
                <span className="font-medium text-slate-700 dark:text-slate-300">
                  {isFr ? 'E-mail OTP dédié (optionnel — défaut : votre e-mail admin)' : 'Dedicated OTP email (optional — default: admin email)'}
                </span>
                <input
                  type="email"
                  value={draft.serversOtpEmailOverride || ''}
                  onChange={(e) => setField('serversOtpEmailOverride', e.target.value)}
                  placeholder="security@domaine.com"
                  className="w-full min-h-[42px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3"
                />
              </label>
            </div>

            <div className="flex justify-end pt-2">
              <button
                type="submit"
                disabled={saving}
                className="min-h-[42px] px-5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold inline-flex items-center gap-2 disabled:opacity-60"
              >
                {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                <span>{isFr ? 'Enregistrer la politique Sécurité & OTP' : 'Save Security & OTP Policy'}</span>
              </button>
            </div>
          </section>
        </form>
      )}

      {/* 4. VAULT PASSCODE MANAGEMENT */}
      {data && (
        <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <KeyRound className="w-4 h-4 text-teal-600" />
                <span>
                  {isFr ? '4. Mot de passe du coffre Serveurs & Variables' : '4. Servers & Env Vault Passcode'}
                </span>
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                {data.vaultStatus.passcodeSource === 'env'
                  ? isFr
                    ? 'Actuellement imposé par la variable serveur ADMIN_SERVERS_PASSCODE (prioritaire).'
                    : 'Currently enforced by server env var ADMIN_SERVERS_PASSCODE (highest priority).'
                  : data.vaultStatus.passcodeSource === 'vault'
                    ? isFr
                      ? 'Enregistré de façon chiffrée (hachage scrypt salé) dans le coffre serveur.'
                      : 'Stored securely (salted scrypt hash) inside the encrypted server vault.'
                    : isFr
                      ? 'Aucun mot de passe coffre défini pour le moment — créez-le ci-dessous ou définissez ADMIN_SERVERS_PASSCODE côté serveur.'
                      : 'No vault passcode configured yet — create one below or set ADMIN_SERVERS_PASSCODE on the server.'}
              </p>
            </div>
            <span
              className={`text-[11px] font-semibold ${
                data.vaultStatus.passcodeConfigured
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : 'text-amber-600 dark:text-amber-400'
              }`}
            >
              {data.vaultStatus.passcodeConfigured
                ? isFr ? 'Configuré' : 'Configured'
                : isFr ? 'À définir' : 'Not set'}
            </span>
          </div>

          {data.vaultStatus.passcodeSource !== 'env' && (
            <form onSubmit={handleSaveVaultPassword} className="grid grid-cols-1 md:grid-cols-3 gap-3 items-end">
              {!data.vaultStatus.canClaimInitialPasscode && !data.vaultStatus.unlocked && (
                <label className="space-y-1 text-xs">
                  <span className="font-medium text-slate-700 dark:text-slate-300">
                    {isFr ? 'Mot de passe actuel' : 'Current passcode'}
                  </span>
                  <input
                    type="password"
                    value={currentPwd}
                    onChange={(e) => setCurrentPwd(e.target.value)}
                    autoComplete="current-password"
                    className="w-full min-h-[40px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3"
                  />
                </label>
              )}
              <label className="space-y-1 text-xs">
                <span className="font-medium text-slate-700 dark:text-slate-300">
                  {data.vaultStatus.canClaimInitialPasscode
                    ? isFr ? 'Nouveau mot de passe coffre' : 'Initial vault passcode'
                    : isFr ? 'Nouveau mot de passe' : 'New passcode'}
                </span>
                <input
                  type="password"
                  value={newPwd}
                  onChange={(e) => setNewPwd(e.target.value)}
                  autoComplete="new-password"
                  className="w-full min-h-[40px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3"
                />
              </label>
              <label className="space-y-1 text-xs">
                <span className="font-medium text-slate-700 dark:text-slate-300">
                  {isFr ? 'Confirmer le mot de passe' : 'Confirm passcode'}
                </span>
                <input
                  type="password"
                  value={confirmPwd}
                  onChange={(e) => setConfirmPwd(e.target.value)}
                  autoComplete="new-password"
                  className="w-full min-h-[40px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3"
                />
              </label>
              <div>
                <button
                  type="submit"
                  disabled={pwdBusy}
                  className="min-h-[40px] px-4 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-60"
                >
                  {pwdBusy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>
                    {data.vaultStatus.canClaimInitialPasscode
                      ? isFr ? 'Créer le mot de passe coffre' : 'Set initial passcode'
                      : isFr ? 'Mettre à jour le mot de passe' : 'Update passcode'}
                  </span>
                </button>
              </div>
            </form>
          )}
          {pwdMsg && (
            <p className={`text-xs ${pwdMsg.ok ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}`}>
              {pwdMsg.text}
            </p>
          )}
        </section>
      )}

      {/* 5. TEST OTP + 6. BLOCKED EMAIL DOMAINS */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-5 space-y-4">
          <div>
            <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Mail className="w-4 h-4 text-teal-600" />
              <span>{isFr ? '5. Tester l’envoi OTP en direct' : '5. Live OTP Delivery Test'}</span>
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {isFr
                ? 'Vérifie que votre fournisseur e-mail et votre longueur OTP fonctionnent réellement.'
                : 'Verify that your email provider and current OTP length work end-to-end.'}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <input
              type="email"
              value={testEmail}
              onChange={(e) => setTestEmail(e.target.value)}
              placeholder={isFr ? 'E-mail (vide = votre e-mail admin)' : 'Email (empty = your admin email)'}
              className="flex-1 min-w-[200px] min-h-[40px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-xs"
            />
            <button
              type="button"
              onClick={() => void handleSendTestOtp()}
              disabled={testBusy}
              className="min-h-[40px] px-4 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-60"
            >
              {testBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
              <span>{isFr ? 'Envoyer un test' : 'Send test'}</span>
            </button>
          </div>
          {testResult && (
            <p className={`text-xs ${testResult.ok ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}`}>
              {testResult.text}
            </p>
          )}
        </section>

        <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-5 space-y-4">
          <div>
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">
              {isFr ? '6. Domaines e-mail bloqués (anti-spam)' : '6. Blocked Email Domains'}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {isFr
                ? 'S’ajoute automatiquement à la liste noire intégrée de domaines jetables.'
                : 'Added on top of the built-in disposable email domain blocklist.'}
            </p>
          </div>
          <form onSubmit={handleAddDomain} className="flex gap-2">
            <input
              type="text"
              value={newDomain}
              onChange={(e) => setNewDomain(e.target.value)}
              placeholder="spam-domain.com"
              className="flex-1 min-h-[40px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-xs font-mono"
            />
            <button
              type="submit"
              disabled={domainBusy}
              className="min-h-[40px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{isFr ? 'Bloquer' : 'Block'}</span>
            </button>
          </form>
          <div className="max-h-[160px] overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800 text-xs">
            {(data?.blockedEmailDomains || []).length === 0 ? (
              <p className="text-slate-400 py-2">
                {isFr ? 'Aucun domaine supplémentaire bloqué.' : 'No extra domains blocked.'}
              </p>
            ) : (
              data!.blockedEmailDomains.map((dom) => (
                <div key={dom} className="py-2 flex items-center justify-between gap-2">
                  <span className="font-mono text-slate-700 dark:text-slate-300">{dom}</span>
                  <button
                    type="button"
                    onClick={() => void handleRemoveDomain(dom)}
                    disabled={domainBusy}
                    className="p-1 text-slate-400 hover:text-rose-600"
                    title={isFr ? 'Retirer' : 'Remove'}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
