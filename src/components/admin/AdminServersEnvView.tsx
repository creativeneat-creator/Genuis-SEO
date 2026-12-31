import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Check,
  Copy,
  KeyRound,
  Link2,
  Loader2,
  Lock,
  Mail,
  RefreshCw,
  Search,
  Server,
  ShieldCheck,
} from 'lucide-react';
import type { AdminServersVaultStatus, Lang } from '../../../shared/types';
import {
  api,
  getInMemoryAdminVaultToken,
  setInMemoryAdminVaultToken,
  type ServerEnvOverviewResponse,
} from '../../lib/api';

interface AdminServersEnvViewProps {
  lang: Lang;
  onNotify?: (msg: string, ok?: boolean) => void;
  onOpenSecurity?: () => void;
}

export function AdminServersEnvView({ lang, onNotify, onOpenSecurity }: AdminServersEnvViewProps) {
  const isFr = lang === 'fr';
  const [vaultStatus, setVaultStatus] = useState<AdminServersVaultStatus | null>(null);
  const [data, setData] = useState<ServerEnvOverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Unlock flow state (strictly in-memory)
  const [setupPwd, setSetupPwd] = useState('');
  const [setupPwdConfirm, setSetupPwdConfirm] = useState('');
  const [password, setPassword] = useState('');
  const [otpChallenge, setOtpChallenge] = useState<{
    challengeId: string;
    otpLength: number;
    maskedEmail: string;
    expiresInSec: number;
    provider: string;
    sandboxCode?: string;
  } | null>(null);
  const [otpCode, setOtpCode] = useState('');
  const [resendCooldown, setResendCooldown] = useState(0);
  const [unlockBusy, setUnlockBusy] = useState(false);
  const [unlockError, setUnlockError] = useState('');

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const t = window.setTimeout(() => setResendCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => window.clearTimeout(t);
  }, [resendCooldown]);

  const loadOverview = useCallback(async (overrideToken?: string | null) => {
    setLoading(true);
    setError('');
    try {
      const statusRes = await api.adminGetServersVaultStatus(overrideToken);
      setVaultStatus(statusRes.status);
      if (!statusRes.status.protectionEnabled || statusRes.status.unlocked) {
        const res = await api.adminGetServerEnvOverview(overrideToken);
        setData(res);
      } else {
        setData(null);
      }
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : isFr
            ? 'Impossible de charger la configuration technique des serveurs.'
            : 'Unable to load technical server configuration.';
      if (msg.toLowerCase().includes('verrouill') || msg.toLowerCase().includes('vault_locked')) {
        setInMemoryAdminVaultToken(null);
        setData(null);
      } else {
        setError(msg);
      }
    } finally {
      setLoading(false);
    }
  }, [isFr]);

  useEffect(() => {
    void loadOverview(getInMemoryAdminVaultToken());
  }, [loadOverview]);

  const handleClaimInitialPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setUnlockError('');
    if (!setupPwd || setupPwd !== setupPwdConfirm) {
      setUnlockError(
        isFr ? 'Les deux mots de passe ne correspondent pas.' : 'Passwords do not match.'
      );
      return;
    }
    setUnlockBusy(true);
    try {
      const res = await api.adminClaimServersVaultPassword(setupPwd);
      setVaultStatus(res.status);
      setPassword(setupPwd);
      setSetupPwd('');
      setSetupPwdConfirm('');
      onNotify?.(
        isFr ? 'Mot de passe coffre créé. Vous pouvez maintenant déverrouiller.' : 'Vault passcode created.',
        true
      );
    } catch (err) {
      setUnlockError(
        err instanceof Error ? err.message : isFr ? 'Création impossible.' : 'Setup failed.'
      );
    } finally {
      setUnlockBusy(false);
    }
  };

  const handleRequestUnlock = async (e: React.FormEvent) => {
    e.preventDefault();
    setUnlockError('');
    setUnlockBusy(true);
    try {
      const res = await api.adminRequestServersVaultUnlock({
        password: vaultStatus?.requirePassword ? password : undefined,
        lang,
      });
      if (res.step === 'unlocked' && res.token) {
        setInMemoryAdminVaultToken(res.token);
        setPassword('');
        setOtpChallenge(null);
        await loadOverview(res.token);
        onNotify?.(isFr ? 'Section déverrouillée.' : 'Section unlocked.', true);
      } else if (res.step === 'otp_required' && res.challengeId) {
        setOtpChallenge({
          challengeId: res.challengeId,
          otpLength: res.otpLength || vaultStatus?.otpLength || 6,
          maskedEmail: res.maskedEmail || vaultStatus?.otpTargetMasked || '***',
          expiresInSec: res.expiresInSec || 300,
          provider: res.provider || 'smtp',
          sandboxCode: res.sandboxCode,
        });
        setOtpCode('');
        setResendCooldown(res.resendCooldownSec || 45);
        setPassword('');
      }
    } catch (err) {
      setUnlockError(
        err instanceof Error ? err.message : isFr ? 'Vérification refusée.' : 'Verification failed.'
      );
    } finally {
      setUnlockBusy(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!otpChallenge) return;
    setUnlockError('');
    setUnlockBusy(true);
    try {
      const res = await api.adminVerifyServersVaultOtp({
        challengeId: otpChallenge.challengeId,
        code: otpCode.replace(/\D/g, ''),
        lang,
      });
      setInMemoryAdminVaultToken(res.token);
      setOtpChallenge(null);
      setOtpCode('');
      await loadOverview(res.token);
      onNotify?.(isFr ? 'Coffre Serveurs & Variables déverrouillé.' : 'Servers & Env Vars unlocked.', true);
    } catch (err) {
      setUnlockError(
        err instanceof Error ? err.message : isFr ? 'Code OTP incorrect.' : 'Incorrect OTP code.'
      );
    } finally {
      setUnlockBusy(false);
    }
  };

  const handleResendOtp = async () => {
    if (!otpChallenge || resendCooldown > 0) return;
    setUnlockError('');
    setUnlockBusy(true);
    try {
      const res = await api.adminResendServersVaultOtp({
        challengeId: otpChallenge.challengeId,
        lang,
      });
      setOtpChallenge((cur) =>
        cur
          ? {
              ...cur,
              otpLength: res.otpLength || cur.otpLength,
              expiresInSec: res.expiresInSec,
              sandboxCode: res.sandboxCode,
            }
          : cur
      );
      setResendCooldown(res.resendCooldownSec || 45);
      onNotify?.(isFr ? 'Nouveau code OTP envoyé.' : 'New OTP code sent.', true);
    } catch (err) {
      setUnlockError(
        err instanceof Error ? err.message : isFr ? 'Impossible de renvoyer le code.' : 'Resend failed.'
      );
    } finally {
      setUnlockBusy(false);
    }
  };

  const handleLockNow = async () => {
    try {
      const res = await api.adminLockServersVault();
      setInMemoryAdminVaultToken(null);
      setData(null);
      setOtpChallenge(null);
      setVaultStatus(res.status);
      onNotify?.(isFr ? 'Section verrouillée.' : 'Section locked.', true);
    } catch (err) {
      setError(err instanceof Error ? err.message : isFr ? 'Verrouillage impossible.' : 'Lock failed.');
    }
  };

  const copyValue = async (key: string, value: string, label?: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey((cur) => (cur === key ? null : cur)), 1800);
      if (onNotify) {
        onNotify(isFr ? `${label || key} copié.` : `${label || key} copied.`, true);
      }
    } catch {
      if (onNotify) {
        onNotify(isFr ? 'Copie impossible depuis ce navigateur.' : 'Clipboard copy failed.', false);
      }
    }
  };

  const totals = useMemo(() => {
    if (!data) return { configured: 0, total: 0, missingRequired: 0 };
    const allVars = data.envGroups.flatMap((g) => g.vars);
    return {
      configured: allVars.filter((v) => v.configured).length,
      total: allVars.length,
      missingRequired: allVars.filter((v) => v.required && !v.configured).length,
    };
  }, [data]);

  const filteredGroups = useMemo(() => {
    if (!data) return [];
    const q = search.trim().toLowerCase();
    if (!q) return data.envGroups;
    return data.envGroups
      .map((g) => ({
        ...g,
        vars: g.vars.filter(
          (v) =>
            v.name.toLowerCase().includes(q) ||
            (isFr ? v.hintFr : v.hintEn).toLowerCase().includes(q) ||
            (v.mirrorOf || '').toLowerCase().includes(q)
        ),
      }))
      .filter((g) => g.vars.length > 0);
  }, [data, search, isFr]);

  const filteredWhatsAdsRemote = useMemo(() => {
    if (!data) return [];
    const q = search.trim().toLowerCase();
    if (!q) return data.whatsadsRemoteVars;
    return data.whatsadsRemoteVars.filter(
      (v) =>
        v.name.toLowerCase().includes(q) ||
        (isFr ? v.hintFr : v.hintEn).toLowerCase().includes(q) ||
        (v.valueToCopy || '').toLowerCase().includes(q) ||
        (v.mirrorOf || '').toLowerCase().includes(q)
    );
  }, [data, search, isFr]);

  const filteredGeniisRemote = useMemo(() => {
    if (!data?.geniisRemoteVars) return [];
    const q = search.trim().toLowerCase();
    if (!q) return data.geniisRemoteVars;
    return data.geniisRemoteVars.filter(
      (v) =>
        v.name.toLowerCase().includes(q) ||
        (isFr ? v.hintFr : v.hintEn).toLowerCase().includes(q) ||
        (v.valueToCopy || '').toLowerCase().includes(q) ||
        (v.mirrorOf || '').toLowerCase().includes(q)
    );
  }, [data, search, isFr]);

  if (loading && !data && !vaultStatus) {
    return (
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-8 flex items-center justify-center gap-2.5 text-sm text-slate-500">
        <Loader2 className="w-4 h-4 animate-spin text-teal-600" />
        <span>{isFr ? 'Vérification de sécurité du coffre…' : 'Checking vault security…'}</span>
      </div>
    );
  }

  // LOCKED GATE (Password + Email OTP enforced server-side)
  if (vaultStatus && vaultStatus.protectionEnabled && !vaultStatus.unlocked) {
    const needsInitialSetup = vaultStatus.requirePassword && vaultStatus.canClaimInitialPasscode;

    return (
      <div className="max-w-lg mx-auto py-6">
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-6 sm:p-7 space-y-5">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-teal-50 dark:bg-teal-950/50 border border-teal-200 dark:border-teal-800/60 flex items-center justify-center text-teal-600 dark:text-teal-400 shrink-0">
              <Lock className="w-5 h-5" />
            </div>
            <div className="space-y-1">
              <h1 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                {isFr ? 'Accès protégé — Serveurs & Variables' : 'Protected Access — Servers & Env Vars'}
              </h1>
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                {needsInitialSetup
                  ? isFr
                    ? 'Première utilisation : créez votre mot de passe coffre. Il sera haché (scrypt) et scellé côté serveur.'
                    : 'First run: create your vault passcode. It will be scrypt-hashed and sealed on the server.'
                  : otpChallenge
                    ? isFr
                      ? `Un code à ${otpChallenge.otpLength} chiffres a été envoyé à ${otpChallenge.maskedEmail}.`
                      : `A ${otpChallenge.otpLength}-digit code was sent to ${otpChallenge.maskedEmail}.`
                    : isFr
                      ? `Double vérification active (${
                          [
                            vaultStatus.requirePassword ? 'Mot de passe' : null,
                            vaultStatus.requireOtp ? `OTP ${vaultStatus.otpLength} chiffres` : null,
                          ]
                            .filter(Boolean)
                            .join(' + ')
                        }). Session valable ${vaultStatus.unlockTtlMinutes} min en mémoire.`
                      : `Step-up verification required (${
                          [
                            vaultStatus.requirePassword ? 'Passcode' : null,
                            vaultStatus.requireOtp ? `${vaultStatus.otpLength}-digit OTP` : null,
                          ]
                            .filter(Boolean)
                            .join(' + ')
                        }). Session valid ${vaultStatus.unlockTtlMinutes}m in memory.`}
              </p>
            </div>
          </div>

          {needsInitialSetup ? (
            <form onSubmit={handleClaimInitialPassword} className="space-y-3.5">
              <label className="block space-y-1 text-xs">
                <span className="font-medium text-slate-700 dark:text-slate-300">
                  {isFr ? 'Nouveau mot de passe coffre' : 'New vault passcode'}
                </span>
                <input
                  type="password"
                  required
                  value={setupPwd}
                  onChange={(e) => setSetupPwd(e.target.value)}
                  autoComplete="new-password"
                  placeholder="••••••••••••"
                  className="w-full min-h-[42px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3"
                />
              </label>
              <label className="block space-y-1 text-xs">
                <span className="font-medium text-slate-700 dark:text-slate-300">
                  {isFr ? 'Confirmer le mot de passe' : 'Confirm passcode'}
                </span>
                <input
                  type="password"
                  required
                  value={setupPwdConfirm}
                  onChange={(e) => setSetupPwdConfirm(e.target.value)}
                  autoComplete="new-password"
                  placeholder="••••••••••••"
                  className="w-full min-h-[42px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3"
                />
              </label>
              {unlockError && <p className="text-xs text-rose-600 dark:text-rose-400">{unlockError}</p>}
              <button
                type="submit"
                disabled={unlockBusy}
                className="w-full min-h-[42px] rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-60"
              >
                {unlockBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <KeyRound className="w-4 h-4" />}
                <span>{isFr ? 'Créer le mot de passe coffre' : 'Create vault passcode'}</span>
              </button>
            </form>
          ) : otpChallenge ? (
            <form onSubmit={handleVerifyOtp} className="space-y-4">
              {otpChallenge.sandboxCode && (
                <div className="rounded-xl border border-amber-200 dark:border-amber-800/60 bg-amber-50 dark:bg-amber-950/30 px-3.5 py-2.5 text-xs text-amber-800 dark:text-amber-200">
                  {isFr ? 'Aperçu hors-production (SMTP non configuré) :' : 'Dev preview (SMTP unset):'}{' '}
                  <strong className="font-mono tracking-widest ml-1">{otpChallenge.sandboxCode}</strong>
                </div>
              )}
              <label className="block space-y-1.5 text-xs">
                <span className="font-medium text-slate-700 dark:text-slate-300">
                  {isFr
                    ? `Code OTP à ${otpChallenge.otpLength} chiffres`
                    : `${otpChallenge.otpLength}-digit OTP code`}
                </span>
                <input
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={otpChallenge.otpLength}
                  required
                  value={otpCode}
                  onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, otpChallenge.otpLength))}
                  placeholder={'•'.repeat(otpChallenge.otpLength)}
                  className="w-full min-h-[48px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-center font-mono text-xl tracking-[0.4em]"
                />
              </label>
              {unlockError && <p className="text-xs text-rose-600 dark:text-rose-400">{unlockError}</p>}
              <button
                type="submit"
                disabled={unlockBusy || otpCode.length !== otpChallenge.otpLength}
                className="w-full min-h-[42px] rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-60"
              >
                {unlockBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <ShieldCheck className="w-4 h-4" />}
                <span>{isFr ? 'Vérifier et déverrouiller' : 'Verify & unlock'}</span>
              </button>
              <div className="flex items-center justify-between text-[11px] text-slate-500 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setOtpChallenge(null);
                    setOtpCode('');
                    setUnlockError('');
                  }}
                  className="hover:text-slate-800 dark:hover:text-slate-200"
                >
                  {isFr ? '← Retour' : '← Back'}
                </button>
                <button
                  type="button"
                  disabled={resendCooldown > 0 || unlockBusy}
                  onClick={() => void handleResendOtp()}
                  className="text-teal-600 dark:text-teal-400 hover:underline disabled:text-slate-400 disabled:no-underline"
                >
                  {resendCooldown > 0
                    ? isFr
                      ? `Renvoyer dans ${resendCooldown}s`
                      : `Resend in ${resendCooldown}s`
                    : isFr
                      ? 'Renvoyer un code'
                      : 'Resend code'}
                </button>
              </div>
            </form>
          ) : (
            <form onSubmit={handleRequestUnlock} className="space-y-4">
              {vaultStatus.requirePassword && (
                <label className="block space-y-1 text-xs">
                  <span className="font-medium text-slate-700 dark:text-slate-300">
                    {isFr ? 'Mot de passe coffre' : 'Vault passcode'}
                  </span>
                  <input
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    autoComplete="current-password"
                    placeholder="••••••••••••"
                    className="w-full min-h-[42px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3"
                  />
                </label>
              )}
              {vaultStatus.requireOtp && (
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0B111C] px-3.5 py-2.5 flex items-center gap-2.5 text-xs text-slate-600 dark:text-slate-400">
                  <Mail className="w-4 h-4 text-teal-600 shrink-0" />
                  <span>
                    {isFr
                      ? `Le code OTP (${vaultStatus.otpLength} chiffres) sera envoyé à ${vaultStatus.otpTargetMasked}.`
                      : `The ${vaultStatus.otpLength}-digit OTP code will be sent to ${vaultStatus.otpTargetMasked}.`}
                  </span>
                </div>
              )}
              {unlockError && <p className="text-xs text-rose-600 dark:text-rose-400">{unlockError}</p>}
              <button
                type="submit"
                disabled={unlockBusy}
                className="w-full min-h-[42px] rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-60"
              >
                {unlockBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <KeyRound className="w-4 h-4" />}
                <span>
                  {vaultStatus.requireOtp
                    ? isFr
                      ? 'Vérifier et envoyer le code OTP'
                      : 'Verify & send OTP code'
                    : isFr
                      ? 'Déverrouiller la section'
                      : 'Unlock section'}
                </span>
              </button>
            </form>
          )}

          {onOpenSecurity && (
            <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex justify-center">
              <button
                type="button"
                onClick={onOpenSecurity}
                className="text-[11px] font-medium text-slate-500 hover:text-teal-600 dark:hover:text-teal-400"
              >
                {isFr ? 'Configurer la politique OTP & Sécurité →' : 'Configure OTP & Security policy →'}
              </button>
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-5 sm:p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-2 text-xs font-semibold text-teal-600 dark:text-teal-400">
            <Server className="w-4 h-4" />
            <span>{isFr ? 'Configuration Technique Centralisée' : 'Centralized Technical Configuration'}</span>
          </div>
          <h1 className="font-display text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            {isFr ? 'Serveurs, Ponts & Variables d’environnement' : 'Servers, Bridges & Environment Variables'}
          </h1>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 max-w-3xl">
            {isFr
              ? 'Toutes les URLs de callback, webhooks, origines autorisées et paramètres serveur pour WhatsAds, Geniis IA, le stockage cloud et WordPress sont regroupés ici. Aucun secret privé n’est jamais exposé dans cette interface.'
              : 'All callback URLs, webhooks, allowed origins, and server settings for WhatsAds, Geniis AI, cloud storage, and WordPress are centralized here. No private secrets are ever exposed in this UI.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {vaultStatus?.protectionEnabled && (
            <button
              type="button"
              onClick={() => void handleLockNow()}
              className="min-h-[40px] px-3.5 rounded-xl border border-amber-300 dark:border-amber-800 text-xs font-semibold text-amber-700 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-950/30 inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <Lock className="w-3.5 h-3.5" />
              <span>{isFr ? 'Verrouiller' : 'Lock'}</span>
            </button>
          )}
          {onOpenSecurity && (
            <button
              type="button"
              onClick={onOpenSecurity}
              className="min-h-[40px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <ShieldCheck className="w-3.5 h-3.5 text-teal-600" />
              <span>{isFr ? 'Sécurité & OTP' : 'Security & OTP'}</span>
            </button>
          )}
          {data?.envBlockTemplate && (
            <button
              type="button"
              onClick={() => copyValue('env_block', data.envBlockTemplate, isFr ? 'Bloc modèle .env WhatsAds' : 'WhatsAds .env template')}
              className="min-h-[40px] px-3.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              {copiedKey === 'env_block' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{isFr ? 'Copier le modèle .env' : 'Copy .env template'}</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => void loadOverview(getInMemoryAdminVaultToken())}
            disabled={loading}
            className="min-h-[40px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>{isFr ? 'Actualiser' : 'Refresh'}</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/30 px-4 py-3 text-xs text-rose-800 dark:text-rose-200">
          {error}
        </div>
      )}

      {data && (
        <>
          {/* Compact KPI Strip */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-4">
              <p className="text-[11px] font-medium text-slate-500">{isFr ? 'Variables configurées' : 'Configured vars'}</p>
              <p className="font-mono text-2xl font-bold tabular-nums text-slate-900 dark:text-white mt-1">
                {totals.configured} / {totals.total}
              </p>
              <p className="text-[11px] text-slate-500 mt-0.5 font-mono tabular-nums">
                {totals.missingRequired > 0
                  ? isFr
                    ? `${totals.missingRequired} requise(s) manquante(s)`
                    : `${totals.missingRequired} required missing`
                  : isFr
                    ? 'Toutes les requises actives'
                    : 'All required active'}
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-4">
              <p className="text-[11px] font-medium text-slate-500">{isFr ? 'Pont WhatsAds' : 'WhatsAds Bridge'}</p>
              <p
                className={`text-lg font-bold mt-1.5 ${
                  data.whatsadsConnectedFlag ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400'
                }`}
              >
                {data.whatsadsConnectedFlag
                  ? isFr ? 'Prêt (env détectées)' : 'Ready (env set)'
                  : isFr ? 'En attente de clés' : 'Awaiting env keys'}
              </p>
              <p className="text-[11px] text-slate-500 mt-0.5">
                {isFr
                  ? `Workspace: ${data.whatsadsWorkspaceEmbedEnabled ? 'ON' : 'OFF'} · SSO: ${data.whatsadsSsoTicketEnabled ? 'ON' : 'OFF'}`
                  : `Workspace: ${data.whatsadsWorkspaceEmbedEnabled ? 'ON' : 'OFF'} · SSO: ${data.whatsadsSsoTicketEnabled ? 'ON' : 'OFF'}`}
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-4">
              <p className="text-[11px] font-medium text-slate-500">{isFr ? 'Pont Geniis IA' : 'Geniis AI Bridge'}</p>
              <p
                className={`text-lg font-bold mt-1.5 ${
                  data.geniisConfigured ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400'
                }`}
              >
                {data.geniisConfigured
                  ? isFr ? 'Prêt (env détectées)' : 'Ready (env set)'
                  : isFr ? 'En attente de clés' : 'Awaiting env keys'}
              </p>
              <p className="text-[11px] text-slate-500 mt-0.5 font-mono">
                {data.nodeEnv} · {data.region}
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-4">
              <p className="text-[11px] font-medium text-slate-500">{isFr ? 'URL effective Genuis SEO' : 'Active Genuis SEO URL'}</p>
              <p className="font-mono text-xs text-slate-900 dark:text-white mt-2 break-all line-clamp-2">
                {data.effectiveAppUrl}
              </p>
              <button
                type="button"
                onClick={() => copyValue('eff_url', data.effectiveAppUrl, 'APP_URL')}
                className="mt-1.5 text-[11px] font-medium text-teal-600 dark:text-teal-400 hover:underline inline-flex items-center gap-1"
              >
                {copiedKey === 'eff_url' ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                <span>{isFr ? 'Copier l’origine' : 'Copy origin'}</span>
              </button>
            </div>
          </div>

          {/* Search Filter */}
          <div className="relative max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={isFr ? 'Rechercher une variable, URL ou rôle…' : 'Search a variable, URL or role…'}
              className="w-full min-h-[40px] pl-9 pr-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0F1623] text-xs"
            />
          </div>

          {/* SECTION 1: À RENSEIGNER CÔTÉ WHATSADS */}
          <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <Link2 className="w-4 h-4 text-teal-600" />
                  <span>
                    {isFr
                      ? '1. Valeurs à copier côté WhatsAds (Serveur WhatsAds)'
                      : '1. Values to copy into WhatsAds (WhatsAds Server)'}
                  </span>
                </h2>
                <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">
                  {isFr
                    ? 'À coller dans les variables d’environnement de votre serveur WhatsAds (plateforme distante) pour autoriser l’iframe du cockpit, le callback OAuth (/api/whatsads/oauth/callback) et les webhooks vers Genuis SEO.'
                    : 'Paste these values into your remote WhatsAds server environment so it trusts Genuis SEO, allows cockpit embedding, and validates OAuth (/api/whatsads/oauth/callback) & webhooks.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => copyValue('wa_block', data.envBlockTemplate, isFr ? 'Modèle .env complet' : 'Full .env template')}
                className="min-h-[34px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 text-[11px] font-medium hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1.5"
              >
                {copiedKey === 'wa_block' ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
                <span>{isFr ? 'Tout copier (.env modèle)' : 'Copy all (.env template)'}</span>
              </button>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 text-slate-500">
                  <tr>
                    <th className="py-2.5 px-5 font-medium">{isFr ? 'Variable WhatsAds' : 'WhatsAds Variable'}</th>
                    <th className="py-2.5 px-4 font-medium">{isFr ? 'Valeur / Action' : 'Value / Action'}</th>
                    <th className="py-2.5 px-4 font-medium">{isFr ? 'Miroir Genuis SEO' : 'Genuis SEO Mirror'}</th>
                    <th className="py-2.5 px-5 font-medium">{isFr ? 'Rôle' : 'Purpose'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                  {filteredWhatsAdsRemote.map((item) => (
                    <tr key={item.name} className="align-top">
                      <td className="py-3 px-5 font-mono font-semibold text-slate-900 dark:text-white whitespace-nowrap">
                        {item.name}
                        {item.required && <span className="ml-1.5 text-teal-600 dark:text-teal-400">*</span>}
                      </td>
                      <td className="py-3 px-4">
                        {item.valueToCopy ? (
                          <div className="flex items-start gap-2">
                            <code className="font-mono text-[11px] text-slate-800 dark:text-slate-200 break-all bg-slate-100 dark:bg-slate-900 px-2 py-1 rounded-md">
                              {item.valueToCopy}
                            </code>
                            <button
                              type="button"
                              onClick={() => copyValue(`wa_${item.name}`, item.valueToCopy!, item.name)}
                              className="shrink-0 min-h-[28px] px-2 rounded-md border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1 text-[11px]"
                              title={isFr ? 'Copier' : 'Copy'}
                            >
                              {copiedKey === `wa_${item.name}` ? (
                                <Check className="w-3 h-3 text-emerald-600" />
                              ) : (
                                <Copy className="w-3 h-3" />
                              )}
                            </button>
                          </div>
                        ) : (
                          <span className="text-[11px] text-amber-700 dark:text-amber-400 font-medium inline-flex items-center gap-1">
                            <KeyRound className="w-3 h-3" />
                            <span>
                              {isFr ? 'Secret privé — gérer dans les env serveur uniquement' : 'Private secret — manage in server env only'}
                            </span>
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 font-mono text-[11px] text-slate-600 dark:text-slate-400 whitespace-nowrap">
                        {item.mirrorOf || '—'}
                      </td>
                      <td className="py-3 px-5 text-slate-600 dark:text-slate-400 max-w-md">
                        {isFr ? item.hintFr : item.hintEn}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {/* SECTION 2: À RENSEIGNER CÔTÉ GENIIS */}
          {data.geniisRemoteVars && data.geniisRemoteVars.length > 0 && (
            <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                    <Server className="w-4 h-4 text-teal-600" />
                    <span>
                      {isFr
                        ? '2. Valeurs à copier côté GENIIS (Serveur GENIIS — Pont & Modal SSO Unifié)'
                        : '2. Values to copy into GENIIS (GENIIS Server — Bridge & Unified SSO Modal)'}
                    </span>
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">
                    {isFr
                      ? 'À coller dans la configuration de votre espace GENIIS afin qu’il reconnaisse Genuis SEO, valide les signatures entrantes et autorise le Grand Modal intégré sur Genuis SEO et WordPress.'
                      : 'Paste these values into your GENIIS configuration so it trusts Genuis SEO, verifies signed requests and allows the Unified Modal on Genuis SEO and WordPress.'}
                  </p>
                </div>
                {data.geniisEmbedContract && (
                  <button
                    type="button"
                    onClick={() =>
                      copyValue(
                        'geniis_contract',
                        JSON.stringify(data.geniisEmbedContract, null, 2),
                        isFr ? 'Contrat Embed GENIIS JSON' : 'GENIIS Embed Contract JSON'
                      )
                    }
                    className="min-h-[34px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 text-[11px] font-medium hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1.5"
                  >
                    {copiedKey === 'geniis_contract' ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
                    <span>{isFr ? 'Copier contrat Embed JSON' : 'Copy Embed Contract JSON'}</span>
                  </button>
                )}
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 text-slate-500">
                    <tr>
                      <th className="py-2.5 px-5 font-medium">{isFr ? 'Variable GENIIS' : 'GENIIS Variable'}</th>
                      <th className="py-2.5 px-4 font-medium">{isFr ? 'Valeur / Action' : 'Value / Action'}</th>
                      <th className="py-2.5 px-4 font-medium">{isFr ? 'Miroir Genuis SEO' : 'Genuis SEO Mirror'}</th>
                      <th className="py-2.5 px-5 font-medium">{isFr ? 'Rôle' : 'Purpose'}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                    {filteredGeniisRemote.map((item) => (
                      <tr key={item.name} className="align-top">
                        <td className="py-3 px-5 font-mono font-semibold text-slate-900 dark:text-white whitespace-nowrap">
                          {item.name}
                          {item.required && <span className="ml-1.5 text-teal-600 dark:text-teal-400">*</span>}
                        </td>
                        <td className="py-3 px-4">
                          {item.valueToCopy ? (
                            <div className="flex items-start gap-2">
                              <code className="font-mono text-[11px] text-slate-800 dark:text-slate-200 break-all bg-slate-100 dark:bg-slate-900 px-2 py-1 rounded-md">
                                {item.valueToCopy}
                              </code>
                              <button
                                type="button"
                                onClick={() => copyValue(`gn_${item.name}`, item.valueToCopy!, item.name)}
                                className="shrink-0 min-h-[28px] px-2 rounded-md border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1 text-[11px]"
                                title={isFr ? 'Copier' : 'Copy'}
                              >
                                {copiedKey === `gn_${item.name}` ? (
                                  <Check className="w-3 h-3 text-emerald-600" />
                                ) : (
                                  <Copy className="w-3 h-3" />
                                )}
                              </button>
                            </div>
                          ) : (
                            <span className="text-[11px] text-amber-700 dark:text-amber-400 font-medium inline-flex items-center gap-1">
                              <KeyRound className="w-3 h-3" />
                              <span>
                                {isFr ? 'Secret privé — gérer dans les env serveur uniquement' : 'Private secret — manage in server env only'}
                              </span>
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-4 font-mono text-[11px] text-slate-600 dark:text-slate-400 whitespace-nowrap">
                          {item.mirrorOf || '—'}
                        </td>
                        <td className="py-3 px-5 text-slate-600 dark:text-slate-400 max-w-md">
                          {isFr ? item.hintFr : item.hintEn}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {/* SECTION 3: ENDPOINTS PUBLICS DU PONT */}
          <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-5 space-y-3">
            <div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                {isFr ? '3. Endpoints publics & scopes OAuth PKCE (URLs d’intégration)' : '3. Public Endpoints & OAuth PKCE Scopes (Integration URLs)'}
              </h2>
              <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">
                {isFr
                  ? 'Points d’accès réseau utilisés pour la négociation OAuth PKCE, la réception de webhooks et l’ouverture directe des modaux SSO unifiés depuis le Web et WordPress.'
                  : 'Network endpoints used for OAuth PKCE flows, incoming webhooks and unified SSO modal sessions across Web and WordPress.'}
              </p>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
              {[
                { label: 'OAuth Authorize', val: data.publicEndpoints.oauthAuthorize },
                { label: 'OAuth Token', val: data.publicEndpoints.oauthToken },
                { label: 'OAuth Revoke', val: data.publicEndpoints.oauthRevoke },
                { label: 'Callback OAuth Genuis SEO', val: data.publicEndpoints.oauthCallback },
                { label: 'Webhook entrant WhatsAds', val: data.publicEndpoints.whatsadsWebhookUrl },
                { label: 'Embed WordPress WhatsAds V1', val: data.publicEndpoints.wpEmbedEndpoint },
                ...(data.publicEndpoints.geniisEmbedEndpoint
                  ? [{ label: 'GENIIS Unified Modal Session (Web)', val: data.publicEndpoints.geniisEmbedEndpoint }]
                  : []),
                ...(data.publicEndpoints.geniisWpEmbedEndpoint
                  ? [{ label: 'GENIIS Unified Modal Relay (WordPress V1)', val: data.publicEndpoints.geniisWpEmbedEndpoint }]
                  : []),
              ].map((ep) => (
                <div
                  key={ep.label}
                  className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0B111C] p-3 flex items-start justify-between gap-2"
                >
                  <div className="min-w-0">
                    <p className="text-[11px] font-medium text-slate-500">{ep.label}</p>
                    <p className="font-mono text-[11px] text-slate-900 dark:text-white break-all mt-0.5">{ep.val}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => copyValue(`ep_${ep.label}`, ep.val, ep.label)}
                    className="shrink-0 min-h-[28px] px-2 rounded-md border border-slate-200 dark:border-slate-700 hover:bg-white dark:hover:bg-slate-800"
                    title={isFr ? 'Copier' : 'Copy'}
                  >
                    {copiedKey === `ep_${ep.label}` ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
                  </button>
                </div>
              ))}
            </div>
            <p className="text-[11px] text-slate-500 pt-1">
              <strong className="text-slate-700 dark:text-slate-300">Scopes OAuth :</strong>{' '}
              <span className="font-mono">{data.publicEndpoints.scopes.join(' ')}</span>
            </p>
          </section>

          {/* SECTION 4: VARIABLES SERVEUR GENUIS SEO (STATUT BOOLÉEN UNIQUEMENT) */}
          <div className="space-y-4">
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-[#0B111C] px-5 py-4">
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                {isFr
                  ? '4. Variables serveur internes de Genuis SEO (audit de présence en temps réel)'
                  : '4. Internal Genuis SEO Server Variables (live configuration audit)'}
              </h2>
              <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">
                {isFr
                  ? 'Contrôle en direct les variables définies sur CE serveur Genuis SEO (statut Configurée / Manquante sans jamais exposer les secrets). Les groupes 4.1 et 4.2 fonctionnent en miroir des sections 1 et 2 ci-dessus.'
                  : 'Live presence check for variables defined on THIS Genuis SEO server (Configured / Missing status without revealing secret values). Groups 4.1 and 4.2 mirror sections 1 and 2 above.'}
              </p>
            </div>
            {filteredGroups.map((group) => (
              <section
                key={group.id}
                className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] overflow-hidden"
              >
                <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-start justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                      {isFr ? group.titleFr : group.titleEn}
                    </h3>
                    {(isFr ? group.descriptionFr : group.descriptionEn) && (
                      <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">
                        {isFr ? group.descriptionFr : group.descriptionEn}
                      </p>
                    )}
                  </div>
                  <span className="font-mono tabular-nums text-[11px] text-slate-500 shrink-0 pt-0.5">
                    {group.vars.filter((v) => v.configured).length}/{group.vars.length}
                  </span>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                      {group.vars.map((v) => (
                        <tr key={v.name} className="align-top">
                          <td className="py-2.5 px-5 font-mono font-semibold text-slate-900 dark:text-white whitespace-nowrap">
                            {v.name}
                            {v.required && <span className="ml-1 text-teal-600 dark:text-teal-400">*</span>}
                          </td>
                          <td className="py-2.5 px-4 whitespace-nowrap">
                            <span
                              className={`text-[11px] font-semibold ${
                                v.configured
                                  ? 'text-emerald-600 dark:text-emerald-400'
                                  : v.required
                                    ? 'text-rose-600 dark:text-rose-400'
                                    : 'text-slate-400 dark:text-slate-500'
                              }`}
                            >
                              {v.configured
                                ? isFr ? 'Configurée' : 'Configured'
                                : v.required
                                  ? isFr ? 'Manquante (requise)' : 'Missing (required)'
                                  : isFr ? 'Non définie' : 'Not set'}
                            </span>
                          </td>
                          <td className="py-2.5 px-4 font-mono text-[11px] text-slate-500 whitespace-nowrap">
                            {v.mirrorOf || (v.isSecret ? (isFr ? 'Secret serveur' : 'Server secret') : '—')}
                          </td>
                          <td className="py-2.5 px-5 text-slate-600 dark:text-slate-400">
                            {isFr ? v.hintFr : v.hintEn}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            ))}
          </div>

          {/* Security Footer Note */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0B111C] p-4 flex items-start gap-3 text-xs text-slate-600 dark:text-slate-400">
            <ShieldCheck className="w-4 h-4 text-teal-600 shrink-0 mt-0.5" />
            <p>
              {isFr
                ? 'Règle de sécurité : les clés privées et secrets d’authentification se renseignent uniquement dans les paramètres sécurisés de votre hébergeur. Cette page n’affiche que des URLs publiques et l’état booléen (Configurée / Manquante).'
                : 'Security rule: private keys and server secrets are configured only inside your hosting provider settings. This page displays only public URLs and boolean configured status.'}
            </p>
          </div>
        </>
      )}
    </div>
  );
}
