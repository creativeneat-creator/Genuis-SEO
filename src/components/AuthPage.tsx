import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useNotifications } from '../lib/notifications';
import { BrandLogo } from './BrandLogo';
import { ExplorerButton } from './ExplorerButton';
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  CheckCircle2,
  Eye,
  EyeOff,
  Globe,
  KeyRound,
  Lock,
  Mail,
  Moon,
  RefreshCw,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Sun,
  User,
} from 'lucide-react';
import type { Lang, SignupRoleChoice, SiteIdentityConfig, TestAccountsAvailability } from '../../shared/types';
import {
  getCountriesGroupedByContinent,
  getCountryByCode,
  getCurrencyByCode,
  WORLD_CURRENCIES,
} from '../../shared/worldData';
import { api } from '../lib/api';
import { useLocale } from '../lib/locale';
import { getBrandDisplayFlags, resolveBrandAssetUrl } from '../lib/branding';
import { getSupabaseBrowserClient, setInMemoryAccessToken } from '../lib/supabaseClient';
import { LocaleSwitcher } from './LocaleSwitcher';
import type { AuthSessionUser } from './AuthModal';
import authWelcomeImg from '../assets/images/auth_seo_workspace_1798241049981.webp';

export type AuthPageMode = 'login' | 'signup' | 'forgot' | 'otp_signup' | 'otp_reset';

interface AuthPageProps {
  lang: Lang;
  theme: 'light' | 'dark';
  identity?: SiteIdentityConfig;
  initialMode?: 'login' | 'signup';
  user: AuthSessionUser | null;
  onToggleTheme: () => void;
  onBackHome: () => void;
  onOpenExplorer?: () => void;
  onAuthSuccess: (user: AuthSessionUser, redirectView?: 'overview' | 'specialty' | 'admin' | 'agencyHome') => void;
  onQuickTestLogin: (accountType: 'user' | 'agency', password?: string) => Promise<void>;
  testAccountsEnabled?: boolean;
  testAccounts?: TestAccountsAvailability;
  onTestAccountsSync?: (next: TestAccountsAvailability) => void;
}

function GoogleIcon() {
  return (
    <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.3 0 6.08-1.09 8.1-2.96l-3.88-3.05c-1.09.73-2.49 1.16-4.22 1.16-3.24 0-5.99-2.19-6.97-5.14H1.02v3.14C3.05 21.18 7.21 24 12 24Z"
      />
      <path
        fill="#FBBC05"
        d="M5.03 14.01c-.25-.73-.39-1.51-.39-2.31s.14-1.58.39-2.31V6.25H1.02C.37 7.55 0 9.02 0 10.7s.37 3.15 1.02 4.45l4.01-3.14Z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.79 0 3.4.62 4.67 1.83l3.5-3.5C18.07 1.19 15.29 0 12 0 7.21 0 3.05 2.82 1.02 6.85l4.01 3.14c.98-2.95 3.73-5.24 6.97-5.24Z"
      />
    </svg>
  );
}

function XIcon() {
  return (
    <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0 fill-current" aria-hidden="true">
      <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
    </svg>
  );
}

function FacebookIcon() {
  return (
    <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0" aria-hidden="true">
      <path
        fill="#1877F2"
        d="M24 12.073C24 5.405 18.627 0 12 0S0 5.405 0 12.073C0 18.1 4.388 23.094 10.125 24v-8.437H7.078v-3.49h3.047V9.41c0-3.025 1.792-4.697 4.533-4.697 1.312 0 2.686.236 2.686.236v2.97h-1.513c-1.491 0-1.956.93-1.956 1.886v2.268h3.328l-.532 3.49h-2.796V24C19.612 23.094 24 18.1 24 12.073Z"
      />
    </svg>
  );
}

const OTP_GRID_CLASS: Record<number, string> = {
  4: 'grid-cols-4',
  5: 'grid-cols-5',
  6: 'grid-cols-6',
  7: 'grid-cols-4 sm:grid-cols-7',
  8: 'grid-cols-4 sm:grid-cols-8',
  9: 'grid-cols-5 sm:grid-cols-9',
  10: 'grid-cols-5 sm:grid-cols-10',
};

function clampOtpLength(n: unknown, fallback = 6): number {
  const v = Number(n);
  if (!Number.isFinite(v)) return fallback;
  return Math.max(4, Math.min(10, Math.round(v)));
}

function emptyOtpArray(len: number): string[] {
  return Array.from({ length: clampOtpLength(len) }, () => '');
}

function evaluatePasswordScore(
  password: string,
  minLength = 8
): { score: number; classes: number; hasUpper: boolean; hasLower: boolean; hasDigit: boolean; hasSymbol: boolean } {
  const hasUpper = /[A-Z]/.test(password);
  const hasLower = /[a-z]/.test(password);
  const hasDigit = /\d/.test(password);
  const hasSymbol = /[^a-zA-Z0-9]/.test(password);
  const classes = [hasUpper, hasLower, hasDigit, hasSymbol].filter(Boolean).length;
  const lenBonus = password.length >= Math.max(12, minLength + 2) ? 1 : 0;
  const score = password.length === 0 ? 0 : Math.min(4, Math.max(1, classes + lenBonus - (password.length < minLength ? 1 : 0)));
  return { score, classes, hasUpper, hasLower, hasDigit, hasSymbol };
}

export function AuthPage({
  lang,
  theme,
  identity,
  initialMode = 'login',
  user,
  onToggleTheme,
  onBackHome,
  onOpenExplorer,
  onAuthSuccess,
  onQuickTestLogin,
  testAccountsEnabled = false,
  testAccounts,
  onTestAccountsSync,
}: AuthPageProps) {
  const isFr = lang === 'fr';
  const locale = useLocale();
  const [mode, setMode] = useState<AuthPageMode>(initialMode);
  const [busy, setBusy] = useState(false);
  const [oauthBusy, setOauthBusy] = useState<'' | 'google' | 'twitter' | 'facebook'>('');
  const { notify } = useNotifications();
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [shakeOtp, setShakeOtp] = useState(false);

  useEffect(() => {
    if (!notice) return;
    notify(notice, { tone: 'success', category: 'security' });
  }, [notice, notify]);

  useEffect(() => {
    if (!error) return;
    notify(error, { tone: 'error', category: 'security' });
  }, [error, notify]);

  // Role & Tailored Fields
  const [signupRole, setSignupRole] = useState<SignupRoleChoice>('user');
  const [fullName, setFullName] = useState('');
  const [countryCode, setCountryCode] = useState(() => locale.countryCode || 'BJ');
  const [preferredCurrency, setPreferredCurrency] = useState<string>(
    () => locale.currency || getCountryByCode(locale.countryCode || 'BJ')?.currency || 'XOF'
  );
  const [businessActivity, setBusinessActivity] = useState('site_vitrine');
  const [firstSiteUrl, setFirstSiteUrl] = useState('');
  const [agencyName, setAgencyName] = useState('');
  const [agencyClientRange, setAgencyClientRange] = useState('1-5');
  const [agencyWebsite, setAgencyWebsite] = useState('');

  const groupedCountries = useMemo(
    () => getCountriesGroupedByContinent(isFr ? 'fr' : 'en'),
    [isFr]
  );

  // Keep signup selectors synced when changed via global LocaleSwitcher or auto-detection
  useEffect(() => {
    if (locale.countryCode && locale.countryCode !== countryCode) {
      setCountryCode(locale.countryCode);
    }
  }, [locale.countryCode]);

  useEffect(() => {
    if (locale.currency && locale.currency !== preferredCurrency) {
      setPreferredCurrency(locale.currency);
    }
  }, [locale.currency]);

  const handleCountryChange = (nextCode: string) => {
    setCountryCode(nextCode);
    const meta = getCountryByCode(nextCode);
    const nextCurrency = meta ? getCurrencyByCode(meta.currency).code : preferredCurrency;
    setPreferredCurrency(nextCurrency);
    locale.setCountry(nextCode, false);
    locale.setCurrency(nextCurrency);
  };

  const handleCurrencyChange = (nextCur: string) => {
    const resolved = getCurrencyByCode(nextCur).code;
    setPreferredCurrency(resolved);
    locale.setCurrency(resolved);
  };
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [showPwd, setShowPwd] = useState(false);

  // Live email security check
  const [emailCheckBusy, setEmailCheckBusy] = useState(false);
  const [emailCheck, setEmailCheck] = useState<{
    email: string;
    valid: boolean;
    message: string;
    suggestedEmail?: string;
    mxValid?: boolean;
  } | null>(null);

  // Dynamic OTP & Password Policy State (synced from /api/auth/config & OTP responses)
  const [otpLength, setOtpLength] = useState(6);
  const [otpTtlMinutes, setOtpTtlMinutes] = useState(5);
  const [otpMaxAttempts, setOtpMaxAttempts] = useState(5);
  const [minPwdLen, setMinPwdLen] = useState(8);
  const [minPwdClasses, setMinPwdClasses] = useState(4);
  const [challengeId, setChallengeId] = useState('');
  const [maskedEmail, setMaskedEmail] = useState('');
  const [otpDigits, setOtpDigits] = useState<string[]>(() => emptyOtpArray(6));
  const [expiresSec, setExpiresSec] = useState(0);
  const [resendCooldownSec, setResendCooldownSec] = useState(0);
  const [remainingAttempts, setRemainingAttempts] = useState<number | null>(null);
  const otpRefs = useRef<Array<HTMLInputElement | null>>([]);

  useEffect(() => {
    let cancelled = false;
    api
      .getAuthConfig()
      .then((cfg) => {
        if (cancelled) return;
        if (cfg?.testAccounts) {
          onTestAccountsSync?.(cfg.testAccounts);
        }
        if (!cfg?.otpPolicy) return;
        const nextLen = clampOtpLength(cfg.otpPolicy.otpLength, 6);
        setOtpLength(nextLen);
        setOtpDigits((prev) => (prev.length === nextLen || prev.some(Boolean) ? prev : emptyOtpArray(nextLen)));
        if (Number.isFinite(cfg.otpPolicy.otpTtlMinutes)) {
          setOtpTtlMinutes(Math.max(1, Math.round(cfg.otpPolicy.otpTtlMinutes)));
        }
        if (Number.isFinite(cfg.otpPolicy.otpMaxAttempts)) {
          setOtpMaxAttempts(Math.max(1, Math.round(cfg.otpPolicy.otpMaxAttempts)));
        }
        if (Number.isFinite(cfg.otpPolicy.minPasswordLength)) {
          setMinPwdLen(Math.max(6, Math.round(cfg.otpPolicy.minPasswordLength)));
        }
        if (Number.isFinite(cfg.otpPolicy.minPasswordClasses)) {
          setMinPwdClasses(Math.max(1, Math.min(4, Math.round(cfg.otpPolicy.minPasswordClasses))));
        }
      })
      .catch(() => {
        // Fallback defaults remain active if config fetch fails
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // Test password state if TEST_*_PASSWORD env is set
  const [testPassword, setTestPassword] = useState('');
  const [requireTestPwd, setRequireTestPwd] = useState(false);

  // Live countdown timers for OTP expiry and resend cooldown
  useEffect(() => {
    if (expiresSec <= 0 && resendCooldownSec <= 0) return;
    const timer = setInterval(() => {
      setExpiresSec((s) => (s > 0 ? s - 1 : 0));
      setResendCooldownSec((s) => (s > 0 ? s - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [expiresSec > 0, resendCooldownSec > 0]);

  // Surface OAuth provider errors returned in query string or hash
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const hashParams = new URLSearchParams((window.location.hash || '').replace(/^#/, ''));
    const errDesc = params.get('error_description') || hashParams.get('error_description');
    if (errDesc) {
      setError(decodeURIComponent(errDesc.replace(/\+/g, ' ')));
      window.history.replaceState({}, document.title, `${window.location.pathname}?page=auth`);
    }
  }, []);

  // Debounced server-side anti-disposable & DNS/MX email check during signup
  useEffect(() => {
    if (mode !== 'signup') return;
    const trimmed = email.trim();
    if (!trimmed || !trimmed.includes('@') || trimmed.split('@')[1]?.indexOf('.') === -1) {
      setEmailCheck(null);
      return;
    }
    let cancelled = false;
    const timer = setTimeout(async () => {
      setEmailCheckBusy(true);
      try {
        const res = await api.checkEmailSecurity(trimmed);
        if (!cancelled) {
          setEmailCheck({
            email: trimmed,
            valid: res.valid,
            message: isFr ? res.messageFr : res.messageEn,
            suggestedEmail: res.suggestedEmail,
            mxValid: res.mxValid,
          });
        }
      } catch {
        if (!cancelled) setEmailCheck(null);
      } finally {
        if (!cancelled) setEmailCheckBusy(false);
      }
    }, 450);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [email, mode, isFr]);

  const activeLogo =
    theme === 'dark'
      ? identity?.logoDarkUrl || identity?.logoLightUrl || '/icon.svg'
      : identity?.logoLightUrl || identity?.logoDarkUrl || '/icon.svg';
  const versionedLogo = resolveBrandAssetUrl(activeLogo, identity?.updatedAt);
  const brandName = identity?.siteName || 'Genuis SEO';
  const { showLogo, showText } = getBrandDisplayFlags(identity);

  const pwdStats = evaluatePasswordScore(mode === 'otp_reset' ? newPassword : password, minPwdLen);
  const otpString = otpDigits.join('');

  const triggerOtpShake = () => {
    setShakeOtp(false);
    requestAnimationFrame(() => setShakeOtp(true));
    setTimeout(() => setShakeOtp(false), 380);
  };

  const handleOtpInput = (idx: number, raw: string) => {
    const clean = raw.replace(/\D/g, '');
    const lastIdx = otpLength - 1;
    if (clean.length > 1) {
      const next = emptyOtpArray(otpLength);
      for (let i = 0; i < otpLength; i++) next[i] = otpDigits[i] || '';
      for (let i = 0; i < otpLength && idx + i < otpLength; i++) {
        next[idx + i] = clean[i] || '';
      }
      setOtpDigits(next);
      const focusIdx = Math.min(lastIdx, idx + clean.length);
      otpRefs.current[focusIdx]?.focus();
      return;
    }
    const next = emptyOtpArray(otpLength);
    for (let i = 0; i < otpLength; i++) next[i] = otpDigits[i] || '';
    next[idx] = clean;
    setOtpDigits(next);
    if (clean && idx < lastIdx) {
      otpRefs.current[idx + 1]?.focus();
    }
  };

  const handleOtpKeyDown = (idx: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    const lastIdx = otpLength - 1;
    if (e.key === 'Backspace' && !otpDigits[idx] && idx > 0) {
      otpRefs.current[idx - 1]?.focus();
    } else if (e.key === 'ArrowLeft' && idx > 0) {
      otpRefs.current[idx - 1]?.focus();
    } else if (e.key === 'ArrowRight' && idx < lastIdx) {
      otpRefs.current[idx + 1]?.focus();
    }
  };

  const handleOtpPaste = (e: React.ClipboardEvent) => {
    const pasted = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, otpLength);
    if (pasted.length > 0) {
      e.preventDefault();
      const next = emptyOtpArray(otpLength);
      for (let i = 0; i < pasted.length; i++) next[i] = pasted[i];
      setOtpDigits(next);
      otpRefs.current[Math.min(otpLength - 1, pasted.length - 1)]?.focus();
    }
  };

  const handleOAuthLogin = async (provider: 'google' | 'twitter' | 'facebook') => {
    setError('');
    setNotice('');
    setOauthBusy(provider);
    try {
      const supabase = await getSupabaseBrowserClient();
      if (!supabase) {
        throw new Error(
          isFr
            ? `La connexion avec ${provider === 'twitter' ? 'X' : provider} n’est pas encore activée sur cet espace.`
            : `${provider === 'twitter' ? 'X' : provider} sign-in is not enabled yet.`
        );
      }
      // Remember chosen role & non-sensitive onboarding fields across external OAuth redirect
      try {
        sessionStorage.setItem(
          'gseo_pending_oauth_signup',
          JSON.stringify({
            requestedRole: mode === 'signup' ? signupRole : 'user',
            isSignupIntent: mode === 'signup',
            agencyName: mode === 'signup' && signupRole === 'agency' ? agencyName.trim() : undefined,
            countryCode,
            preferredCurrency,
          })
        );
      } catch {
        // ignore storage errors
      }
      const roleQuery = mode === 'signup' ? `&oauth_role=${signupRole}` : '';
      const redirectTo = `${window.location.origin}/?page=auth&oauth_provider=${provider}${roleQuery}`;
      const { error: oauthErr } = await supabase.auth.signInWithOAuth({
        provider,
        options: { redirectTo },
      });
      if (oauthErr) throw new Error(oauthErr.message);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Connexion impossible');
      setOauthBusy('');
    }
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    setBusy(true);
    try {
      const res = await api.loginWithPassword({ email: email.trim(), password, lang });
      if (!res.ok || !res.token || !res.actor) {
        triggerOtpShake();
        throw new Error(res.message || res.error || (isFr ? 'E-mail ou mot de passe incorrect.' : 'Invalid email or password.'));
      }
      setInMemoryAccessToken(res.token);
      if (res.actorLocale) {
        locale.hydrateFromAccount({
          countryCode: res.actorLocale.countryCode,
          currency: res.actorLocale.preferredCurrency,
          language: res.actorLocale.preferredLanguage,
        });
      }
      const role = res.actor.role;
      const targetView = role === 'admin' || role === 'owner' ? 'admin' : role === 'agency' ? 'agencyHome' : 'overview';
      onAuthSuccess(res.actor, targetView);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur de connexion');
    } finally {
      setBusy(false);
    }
  };

  const handleSignupRequestOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    if (!(password.length >= minPwdLen && pwdStats.classes >= minPwdClasses)) {
      setError(
        isFr
          ? `Utilisez au moins ${minPwdLen} caractères avec au moins ${minPwdClasses} type(s) parmi : majuscule, minuscule, chiffre et symbole.`
          : `Use at least ${minPwdLen} characters including at least ${minPwdClasses} of: uppercase, lowercase, digit, symbol.`
      );
      return;
    }
    if (signupRole === 'agency' && !agencyName.trim()) {
      setError(isFr ? 'Veuillez renseigner le nom de votre agence.' : 'Please enter your agency name.');
      return;
    }
    setBusy(true);
    try {
      const res = await api.requestSignupOtp({
        email: email.trim(),
        password,
        fullName: fullName.trim(),
        countryCode,
        requestedRole: signupRole,
        businessActivity: signupRole === 'user' ? businessActivity : undefined,
        firstSiteUrl: signupRole === 'user' && firstSiteUrl.trim() ? firstSiteUrl.trim() : undefined,
        agencyName: signupRole === 'agency' ? agencyName.trim() : undefined,
        agencyClientRange: signupRole === 'agency' ? agencyClientRange : undefined,
        agencyWebsite: signupRole === 'agency' && agencyWebsite.trim() ? agencyWebsite.trim() : undefined,
        preferredCurrency,
        lang,
      });
      if (!res.ok || !res.challengeId) {
        if (res.suggestedEmail) {
          setEmailCheck({
            email: email.trim(),
            valid: false,
            message: res.message || '',
            suggestedEmail: res.suggestedEmail,
          });
        }
        throw new Error(res.message || res.error || (isFr ? 'Impossible d’envoyer le code.' : 'Unable to send code.'));
      }
      const nextLen = clampOtpLength(res.otpLength ?? res.sandboxCode?.length ?? otpLength, otpLength);
      setOtpLength(nextLen);
      setChallengeId(res.challengeId);
      setMaskedEmail(res.maskedEmail || email.trim());
      setExpiresSec(res.expiresInSec || otpTtlMinutes * 60);
      setResendCooldownSec(res.resendCooldownSec || 45);
      setRemainingAttempts(res.maxAttempts ?? otpMaxAttempts);
      if (res.sandboxCode) {
        const padded = emptyOtpArray(nextLen);
        res.sandboxCode.slice(0, nextLen).split('').forEach((d, i) => { padded[i] = d; });
        setOtpDigits(padded);
        setNotice(
          isFr
            ? `Code de vérification (mode aperçu) : ${res.sandboxCode}`
            : `Verification code (preview mode): ${res.sandboxCode}`
        );
      } else {
        setOtpDigits(emptyOtpArray(nextLen));
      }
      setMode('otp_signup');
      setTimeout(() => otpRefs.current[0]?.focus(), 100);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur d’inscription');
    } finally {
      setBusy(false);
    }
  };

  const handleVerifySignupOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (otpString.length !== otpLength) {
      triggerOtpShake();
      setError(
        isFr
          ? `Saisissez les ${otpLength} chiffres du code de vérification.`
          : `Enter all ${otpLength} digits of your code.`
      );
      return;
    }
    setError('');
    setBusy(true);
    try {
      const res = await api.verifySignupOtp({ challengeId, code: otpString, lang });
      if (!res.ok || !res.token || !res.actor) {
        if (typeof res.remainingAttempts === 'number') {
          setRemainingAttempts(res.remainingAttempts);
        }
        triggerOtpShake();
        throw new Error(res.message || res.error || (isFr ? 'Code invalide.' : 'Invalid verification code.'));
      }
      setInMemoryAccessToken(res.token);
      locale.hydrateFromAccount({
        countryCode: res.actorLocale?.countryCode || countryCode,
        currency: res.actorLocale?.preferredCurrency || preferredCurrency,
        language: res.actorLocale?.preferredLanguage,
      });
      const nextRole = res.actor.role;
      onAuthSuccess(
        res.actor,
        nextRole === 'admin' || nextRole === 'owner'
          ? 'admin'
          : nextRole === 'agency'
            ? 'agencyHome'
            : 'overview'
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Échec de vérification');
    } finally {
      setBusy(false);
    }
  };

  const handleForgotRequestOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    setBusy(true);
    try {
      const res = await api.requestPasswordResetOtp({ email: email.trim(), lang });
      if (!res.ok || !res.challengeId) {
        throw new Error(res.message || res.error || 'Erreur');
      }
      const nextLen = clampOtpLength(res.otpLength ?? res.sandboxCode?.length ?? otpLength, otpLength);
      setOtpLength(nextLen);
      setChallengeId(res.challengeId);
      setMaskedEmail(res.maskedEmail || email.trim());
      setExpiresSec(res.expiresInSec || otpTtlMinutes * 60);
      setResendCooldownSec(res.resendCooldownSec || 45);
      setRemainingAttempts(res.maxAttempts ?? otpMaxAttempts);
      if (res.sandboxCode) {
        const padded = emptyOtpArray(nextLen);
        res.sandboxCode.slice(0, nextLen).split('').forEach((d, i) => { padded[i] = d; });
        setOtpDigits(padded);
        setNotice(
          isFr
            ? `Code de réinitialisation (mode aperçu) : ${res.sandboxCode}`
            : `Reset code (preview mode): ${res.sandboxCode}`
        );
      } else {
        setOtpDigits(emptyOtpArray(nextLen));
      }
      setNewPassword('');
      setMode('otp_reset');
      setTimeout(() => otpRefs.current[0]?.focus(), 100);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur réinitialisation');
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmResetOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (otpString.length !== otpLength) {
      triggerOtpShake();
      setError(isFr ? `Code à ${otpLength} chiffres requis.` : `${otpLength}-digit code required.`);
      return;
    }
    setError('');
    setBusy(true);
    try {
      const res = await api.confirmPasswordResetOtp({
        challengeId,
        code: otpString,
        newPassword,
        lang,
      });
      if (!res.ok) {
        triggerOtpShake();
        throw new Error(res.message || res.error || 'Réinitialisation refusée');
      }
      setPassword('');
      setNewPassword('');
      setNotice(
        isFr
          ? 'Mot de passe mis à jour avec succès. Connectez-vous avec votre nouveau mot de passe.'
          : 'Password updated successfully. Please sign in with your new password.'
      );
      setMode('login');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Échec réinitialisation');
    } finally {
      setBusy(false);
    }
  };

  const handleResendCode = async () => {
    if (!challengeId || resendCooldownSec > 0 || busy) return;
    setError('');
    setBusy(true);
    try {
      const res = await api.resendOtp({ challengeId, lang });
      if (!res.ok) {
        if (res.retryAfterSec) setResendCooldownSec(res.retryAfterSec);
        throw new Error(res.message || res.error || 'Renvoi impossible');
      }
      const nextLen = clampOtpLength(res.otpLength ?? res.sandboxCode?.length ?? otpLength, otpLength);
      setOtpLength(nextLen);
      setExpiresSec(res.expiresInSec || otpTtlMinutes * 60);
      setResendCooldownSec(res.resendCooldownSec || 90);
      if (res.sandboxCode) {
        const padded = emptyOtpArray(nextLen);
        res.sandboxCode.slice(0, nextLen).split('').forEach((d, i) => { padded[i] = d; });
        setOtpDigits(padded);
        setNotice(
          isFr
            ? `Nouveau code (mode aperçu) : ${res.sandboxCode}`
            : `New code (preview mode): ${res.sandboxCode}`
        );
      } else {
        setOtpDigits(emptyOtpArray(nextLen));
        setNotice(
          isFr
            ? `Un nouveau code à ${nextLen} chiffres vient d’être envoyé.`
            : `A new ${nextLen}-digit code has been sent.`
        );
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur lors du renvoi du code de vérification');
    } finally {
      setBusy(false);
    }
  };

  const [pendingTestShortcut, setPendingTestShortcut] = useState<'user' | 'agency' | null>(null);

  const handleTestShortcut = async (accountType: 'user' | 'agency') => {
    const needsPwd = Boolean(testAccounts?.requirePasswords?.[accountType]);
    if (needsPwd && !testPassword.trim()) {
      setRequireTestPwd(true);
      setPendingTestShortcut(accountType);
      setError(
        isFr
          ? `Mot de passe requis pour le compte test ${accountType === 'agency' ? 'Agence' : 'User'}.`
          : `Password required for ${accountType} test account.`
      );
      return;
    }
    setError('');
    setBusy(true);
    try {
      await onQuickTestLogin(accountType, testPassword || undefined);
      setPendingTestShortcut(null);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Accès test indisponible';
      if (msg === 'password_required' || msg === 'invalid_credentials') {
        setRequireTestPwd(true);
        setPendingTestShortcut(accountType);
        setError(
          msg === 'invalid_credentials'
            ? isFr ? 'Mot de passe du compte test incorrect.' : 'Invalid test account password.'
            : isFr ? 'Ce compte test exige un mot de passe.' : 'Password required for this test account.'
        );
      } else if (msg === 'test_account_disabled') {
        setError(isFr ? 'Ce compte test a été désactivé par l’administrateur.' : 'This test account has been disabled by an administrator.');
        api.getAuthConfig().then((cfg) => {
          if (cfg?.testAccounts) onTestAccountsSync?.(cfg.testAccounts);
        }).catch(() => {});
      } else {
        setError(msg);
      }
    } finally {
      setBusy(false);
    }
  };

  const formatTimer = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  return (
    <div className="min-h-[100dvh] bg-white lg:bg-[#F8FAFC] dark:bg-[#0E1525] lg:dark:bg-[#080C14] text-slate-900 dark:text-slate-100 flex flex-col">
      {/* Clean Native Mobile Top Bar / Desktop 3-Zone Header */}
      <header className="h-14 sm:h-16 lg:h-24 pt-safe border-b border-slate-200/80 dark:border-slate-800/80 bg-white/95 dark:bg-[#0B101B]/95 backdrop-blur-md sticky top-0 z-30 shrink-0">
        <div className="max-w-6xl mx-auto h-full px-3 sm:px-4 lg:px-8 flex items-center justify-between gap-2 lg:gap-6">
          <div className="flex items-center gap-1.5 sm:gap-2.5 min-w-0 shrink-0">
            <button
              type="button"
              onClick={onBackHome}
              aria-label={isFr ? 'Retour accueil' : 'Back home'}
              className="sm:hidden min-h-[40px] min-w-[36px] -ml-1 inline-flex items-center justify-center rounded-xl text-slate-700 dark:text-slate-200 active:bg-slate-100 dark:active:bg-slate-800 transition-colors shrink-0"
            >
              <ArrowLeft className="w-[18px] h-[18px]" />
            </button>
            <button
              type="button"
              onClick={onBackHome}
              className="flex items-center gap-2 lg:gap-3.5 min-w-0 whitespace-nowrap shrink-0 text-left group"
            >
              {showLogo && (
                <BrandLogo
                  src={versionedLogo}
                  alt={brandName}
                  className={`${showText ? 'h-8 sm:h-11 lg:h-[60px] max-w-[120px] sm:max-w-[190px] lg:max-w-[240px]' : 'h-9 sm:h-12 lg:h-[72px] max-w-[140px] sm:max-w-[220px] lg:max-w-[280px]'} w-auto rounded-md object-contain transition-transform duration-200 group-hover:scale-[1.02] shrink-0`}
                />
              )}
              {showText && (
                <span className="font-display font-bold text-[14px] sm:text-lg lg:text-xl tracking-tight text-slate-900 dark:text-white whitespace-nowrap shrink-0">
                  {brandName}
                </span>
              )}
            </button>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {onOpenExplorer && <ExplorerButton onClick={onOpenExplorer} />}
            <button
              type="button"
              onClick={onBackHome}
              className="hidden sm:inline-flex items-center gap-1.5 min-h-[40px] px-3.5 rounded-xl text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap shrink-0 transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>{isFr ? 'Retour accueil' : 'Back home'}</span>
            </button>
            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={theme === 'dark' ? 'Passer en mode clair' : 'Passer en mode sombre'}
              className="min-h-[38px] min-w-[38px] sm:min-h-[40px] sm:min-w-[40px] inline-flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
            <LocaleSwitcher compact />
          </div>
        </div>
      </header>

      {/* Main Split Portal — Native Edge-to-Edge Hero + Overlapping Sheet on Mobile, Balanced 2-Col Split on Desktop */}
      <main className="flex-1 flex flex-col lg:items-center lg:justify-center lg:px-8 lg:py-12">
        {/* Mobile Creative Hero Header with Scrim Overlay */}
        <section className="lg:hidden relative w-full h-[182px] sm:h-[225px] overflow-hidden bg-gradient-to-br from-slate-900 via-teal-950 to-slate-900 shrink-0 gseo-auth-panel-in">
          <img
            src={authWelcomeImg}
            alt={isFr ? 'Stratège digitale analysant la croissance SEO et les performances web' : 'Digital strategist analyzing SEO growth and web performance'}
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover object-center scale-[1.01]"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-slate-950/95 via-slate-950/48 to-slate-950/15" />
          <div className="absolute inset-x-0 bottom-9 px-4 sm:px-6 space-y-1">
            <p className="text-[10.5px] font-medium text-teal-300 tracking-wide">
              {isFr ? 'Espace personnel & équipes' : 'Personal & Team Workspace'}
            </p>
            <h1 className="font-display text-[17px] sm:text-xl font-bold tracking-tight text-white leading-snug [text-wrap:balance] max-w-[92%]">
              {isFr
                ? 'Accédez à votre espace en toute sérénité.'
                : 'Sign in to your workspace with ease.'}
            </h1>
            <p className="text-[11px] sm:text-xs text-slate-200/90 leading-snug line-clamp-2 max-w-[95%]">
              {isFr
                ? 'Retrouvez vos sites, vos analyses et vos collaborateurs au même endroit.'
                : 'Access your websites, insights, and team in one place.'}
            </p>
          </div>
        </section>

        <div className="w-full lg:max-w-6xl flex-1 lg:flex-none flex flex-col lg:grid lg:grid-cols-12 lg:gap-10 lg:items-stretch">
          {/* Desktop Left Showcase Column */}
          <section className="hidden lg:flex lg:col-span-5 relative overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1525] p-7 flex-col justify-between gap-6 gseo-auth-panel-in">
            <div className="space-y-5">
              <div className="space-y-2.5">
                <p className="text-xs font-medium text-teal-700 dark:text-teal-400">
                  {isFr ? 'Espace personnel & équipes' : 'Personal & Team Workspace'}
                </p>
                <h1 className="font-display text-3xl font-bold tracking-tight text-slate-950 dark:text-white leading-tight [text-wrap:balance]">
                  {isFr
                    ? 'Accédez à votre espace en toute sérénité.'
                    : 'Sign in to your workspace with ease.'}
                </h1>
                <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                  {isFr
                    ? 'Retrouvez vos sites, vos analyses et vos collaborateurs au même endroit avec votre e-mail ou votre compte Google, X ou Facebook.'
                    : 'Access your websites, insights, and team in one place using your email or your Google, X, or Facebook account.'}
                </p>
              </div>

              {/* Curated Editorial Illustration */}
              <div className="relative overflow-hidden rounded-xl border border-slate-200/80 dark:border-slate-800 bg-gradient-to-br from-teal-50 via-slate-50 to-slate-100 dark:from-slate-900 dark:to-slate-800 aspect-[4/3]">
                <img
                  src={authWelcomeImg}
                  alt={isFr ? 'Stratège digitale analysant la croissance SEO et les performances web sur son tableau de bord' : 'Digital strategist analyzing SEO growth and web performance on her dashboard'}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover object-center"
                />
              </div>

              <div className="space-y-3.5 pt-2 border-t border-slate-100 dark:border-slate-800/90">
                <div className="flex items-start gap-3">
                  <div className="w-8 h-8 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 flex items-center justify-center shrink-0">
                    <ShieldCheck className="w-4 h-4 text-teal-600 dark:text-teal-400" />
                  </div>
                  <div>
                    <p className="text-xs font-semibold text-slate-900 dark:text-white">
                      {isFr ? 'Comptes authentiques uniquement' : 'Real verified accounts only'}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 leading-relaxed">
                      {isFr
                        ? 'Les adresses jetables ou invalides sont automatiquement refusées pour garder un environnement fiable.'
                        : 'Temporary or invalid email addresses are automatically filtered out to keep every workspace trustworthy.'}
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-3">
                  <div className="w-8 h-8 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 flex items-center justify-center shrink-0">
                    <KeyRound className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                  </div>
                  <div>
                    <p className="text-xs font-semibold text-slate-900 dark:text-white">
                      {isFr ? `Confirmation par code à ${otpLength} chiffres` : `${otpLength}-digit email confirmation`}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 leading-relaxed">
                      {isFr
                        ? `Un code unique valable ${otpTtlMinutes} minute${otpTtlMinutes > 1 ? 's' : ''} confirme votre inscription ou la récupération de votre mot de passe.`
                        : `A single-use ${otpTtlMinutes}-minute code confirms your sign-up or password recovery safely.`}
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-3">
                  <div className="w-8 h-8 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 flex items-center justify-center shrink-0">
                    <Globe className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                  </div>
                  <div>
                    <p className="text-xs font-semibold text-slate-900 dark:text-white">
                      {isFr ? 'Vos données et médias restent privés' : 'Private workspace & media protection'}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 leading-relaxed">
                      {isFr
                        ? 'Vos sites, rapports et visuels restent sauvegardés et protégés pour vous et votre équipe.'
                        : 'Your sites, reports, and brand visuals remain securely saved for you and your team.'}
                    </p>
                  </div>
                </div>
              </div>
            </div>

            {user && (
              <div className="relative pt-4 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs text-slate-500">{isFr ? 'Session active' : 'Active session'}</p>
                  <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">{user.email}</p>
                </div>
                <button
                  type="button"
                  onClick={() => onAuthSuccess(user, 'overview')}
                  className="min-h-[38px] px-3.5 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold whitespace-nowrap shrink-0 transition-colors"
                >
                  {isFr ? 'Ouvrir mon espace' : 'Open Workspace'}
                </button>
              </div>
            )}
          </section>

          {/* Interactive Auth Panel — Native Overlapping Bottom Sheet on Mobile */}
          <section className="relative z-10 -mt-6 lg:mt-0 flex-1 lg:col-span-7 rounded-t-[26px] lg:rounded-2xl border-t border-slate-200/70 lg:border lg:border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1525] shadow-[0_-10px_28px_-14px_rgba(15,23,42,0.22)] dark:shadow-[0_-10px_28px_-14px_rgba(0,0,0,0.65)] lg:shadow-none px-4 pt-2.5 pb-6 sm:px-6 lg:p-8 flex flex-col justify-between gseo-auth-panel-in">
            <div className="space-y-4 sm:space-y-5 lg:space-y-6">
              {/* Native Bottom-Sheet Grab Handle (mobile only) */}
              <div className="lg:hidden w-9 h-1 rounded-full bg-slate-200 dark:bg-slate-700 mx-auto" aria-hidden="true" />

              {/* Mobile Active Session Quick Bar */}
              {user && (
                <div className="lg:hidden rounded-xl border border-teal-200/80 dark:border-teal-900/60 bg-teal-50/50 dark:bg-teal-950/25 px-3 py-2 flex items-center justify-between gap-2.5">
                  <div className="min-w-0">
                    <p className="text-[10px] text-teal-700 dark:text-teal-400 font-medium">{isFr ? 'Session active' : 'Active session'}</p>
                    <p className="text-[11.5px] font-semibold text-slate-900 dark:text-white truncate">{user.email}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onAuthSuccess(user, 'overview')}
                    className="min-h-[34px] px-3 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-[11px] font-semibold whitespace-nowrap shrink-0 transition-colors"
                  >
                    {isFr ? 'Ouvrir' : 'Open'}
                  </button>
                </div>
              )}

              {/* Centered Top Mode Switcher (Connexion | Créer un compte) */}
              {(mode === 'login' || mode === 'signup' || mode === 'forgot') && (
                <div className="flex flex-col items-center lg:flex-row lg:items-center lg:justify-between gap-2 lg:gap-3">
                  <div className="w-full max-w-[300px] lg:w-auto lg:max-w-none mx-auto lg:mx-0 grid grid-cols-2 lg:inline-flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-900">
                    <button
                      type="button"
                      onClick={() => {
                        setMode('login');
                        setError('');
                        setNotice('');
                      }}
                      className={`min-h-[38px] px-3 lg:px-4 rounded-lg text-[11.5px] lg:text-xs font-semibold flex items-center justify-center text-center whitespace-nowrap transition-all duration-150 ${
                        mode === 'login'
                          ? 'bg-white dark:bg-[#161F33] text-slate-900 dark:text-white shadow-xs'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      {isFr ? 'Connexion' : 'Sign In'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setMode('signup');
                        setError('');
                        setNotice('');
                      }}
                      className={`min-h-[38px] px-3 lg:px-4 rounded-lg text-[11.5px] lg:text-xs font-semibold flex items-center justify-center text-center whitespace-nowrap transition-all duration-150 ${
                        mode === 'signup'
                          ? 'bg-white dark:bg-[#161F33] text-slate-900 dark:text-white shadow-xs'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      {isFr ? 'Créer un compte' : 'Create Account'}
                    </button>
                  </div>
                  <span className="text-[10.5px] lg:text-xs text-slate-500 dark:text-slate-400 text-center lg:text-right">
                    {mode === 'signup'
                      ? isFr
                        ? 'Confirmation par e-mail'
                        : 'Email confirmation'
                      : mode === 'forgot'
                        ? isFr
                          ? 'Récupération de compte'
                          : 'Account recovery'
                        : isFr
                          ? 'Accès protégé'
                          : 'Protected access'}
                  </span>
                </div>
              )}

              {/* Dual Role Selector (compact side-by-side on mobile) */}
              {mode === 'signup' && (
                <div className="space-y-2 gseo-auth-step-in">
                  <p className="text-[11px] sm:text-xs font-semibold text-slate-700 dark:text-slate-200 text-center lg:text-left">
                    {isFr ? '1. Choisissez votre type de compte :' : '1. Choose your account type:'}
                  </p>
                  <div className="grid grid-cols-2 gap-2 sm:gap-3">
                    <button
                      type="button"
                      onClick={() => {
                        setSignupRole('user');
                        setError('');
                      }}
                      className={`p-2.5 sm:p-3.5 rounded-xl border text-left transition-all flex flex-col sm:flex-row items-center sm:items-start gap-2 sm:gap-3 ${
                        signupRole === 'user'
                          ? 'border-teal-500 bg-teal-50/70 dark:bg-teal-950/30 ring-2 ring-teal-500/20'
                          : 'border-slate-200 dark:border-slate-800 hover:border-teal-300 dark:hover:border-teal-800 bg-white dark:bg-[#121B2E]'
                      }`}
                    >
                      <div className={`w-8 h-8 sm:w-9 sm:h-9 rounded-lg flex items-center justify-center shrink-0 ${signupRole === 'user' ? 'bg-teal-600 text-white' : 'bg-slate-100 dark:bg-slate-800 text-slate-500'}`}>
                        <User className="w-4 h-4" />
                      </div>
                      <div className="min-w-0 text-center sm:text-left">
                        <p className="text-[11.5px] sm:text-xs font-bold text-slate-900 dark:text-white leading-tight">
                          <span className="sm:hidden">{isFr ? 'Utilisateur' : 'User'}</span>
                          <span className="hidden sm:inline">{isFr ? 'Utilisateur / Entreprise' : 'User / Business'}</span>
                        </p>
                        <p className="text-[10px] sm:text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 leading-snug line-clamp-2">
                          <span className="sm:hidden">{isFr ? 'Site, boutique, commerce' : 'Site, store, local'}</span>
                          <span className="hidden sm:inline">{isFr ? 'Analysez votre site, votre boutique ou votre commerce local.' : 'Analyze your website, store, or local business.'}</span>
                        </p>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setSignupRole('agency');
                        setError('');
                      }}
                      className={`p-2.5 sm:p-3.5 rounded-xl border text-left transition-all flex flex-col sm:flex-row items-center sm:items-start gap-2 sm:gap-3 ${
                        signupRole === 'agency'
                          ? 'border-amber-500 bg-amber-50/70 dark:bg-amber-950/30 ring-2 ring-amber-500/20'
                          : 'border-slate-200 dark:border-slate-800 hover:border-amber-300 dark:hover:border-amber-800 bg-white dark:bg-[#121B2E]'
                      }`}
                    >
                      <div className={`w-8 h-8 sm:w-9 sm:h-9 rounded-lg flex items-center justify-center shrink-0 ${signupRole === 'agency' ? 'bg-amber-600 text-white' : 'bg-slate-100 dark:bg-slate-800 text-slate-500'}`}>
                        <Building2 className="w-4 h-4" />
                      </div>
                      <div className="min-w-0 text-center sm:text-left">
                        <p className="text-[11.5px] sm:text-xs font-bold text-slate-900 dark:text-white leading-tight">
                          <span className="sm:hidden">{isFr ? 'Agence SEO' : 'SEO Agency'}</span>
                          <span className="hidden sm:inline">{isFr ? 'Agence / Consultant SEO' : 'Agency / SEO Consultant'}</span>
                        </p>
                        <p className="text-[10px] sm:text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 leading-snug line-clamp-2">
                          <span className="sm:hidden">{isFr ? 'Multi-clients & devis' : 'Multi-client & quotes'}</span>
                          <span className="hidden sm:inline">{isFr ? 'Multi-clients, marque blanche, devis & tarifs revendeur.' : 'Multi-client portal, white-label, quotes & agency rates.'}</span>
                        </p>
                      </div>
                    </button>
                  </div>
                </div>
              )}

              {/* Social OAuth Providers Row — Strictly 1 Single Line on Mobile (Google · X · Facebook) */}
              {(mode === 'login' || mode === 'signup') && (
                <div className="space-y-2.5 sm:space-y-3">
                  {mode === 'signup' && (
                    <p className="text-[10.5px] sm:text-[11px] font-medium text-slate-500 dark:text-slate-400 text-center lg:text-left">
                      {isFr
                        ? `Inscription rapide en tant que ${signupRole === 'agency' ? 'Agence SEO' : 'Utilisateur'} :`
                        : `Quick sign-up as ${signupRole === 'agency' ? 'SEO Agency' : 'User'}:`}
                    </p>
                  )}
                  <div className="grid grid-cols-3 gap-2 sm:gap-2.5">
                    <button
                      type="button"
                      disabled={busy || Boolean(oauthBusy)}
                      onClick={() => handleOAuthLogin('google')}
                      className="min-h-[42px] sm:min-h-[44px] px-2 sm:px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 lg:bg-white dark:bg-[#121B2E] hover:bg-slate-100 dark:hover:bg-slate-800/80 text-[11px] sm:text-xs font-semibold text-slate-800 dark:text-slate-100 inline-flex items-center justify-center gap-1.5 sm:gap-2 transition-all duration-150 active:scale-[0.98] whitespace-nowrap"
                    >
                      {oauthBusy === 'google' ? <RefreshCw className="w-3.5 h-3.5 sm:w-4 sm:h-4 animate-spin shrink-0" /> : <GoogleIcon />}
                      <span className="truncate">Google</span>
                    </button>
                    <button
                      type="button"
                      disabled={busy || Boolean(oauthBusy)}
                      onClick={() => handleOAuthLogin('twitter')}
                      className="min-h-[42px] sm:min-h-[44px] px-2 sm:px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 lg:bg-white dark:bg-[#121B2E] hover:bg-slate-100 dark:hover:bg-slate-800/80 text-[11px] sm:text-xs font-semibold text-slate-800 dark:text-slate-100 inline-flex items-center justify-center gap-1.5 sm:gap-2 transition-all duration-150 active:scale-[0.98] whitespace-nowrap"
                    >
                      {oauthBusy === 'twitter' ? <RefreshCw className="w-3.5 h-3.5 sm:w-4 sm:h-4 animate-spin shrink-0" /> : <XIcon />}
                      <span className="sm:hidden">X</span>
                      <span className="hidden sm:inline">X / Twitter</span>
                    </button>
                    <button
                      type="button"
                      disabled={busy || Boolean(oauthBusy)}
                      onClick={() => handleOAuthLogin('facebook')}
                      className="min-h-[42px] sm:min-h-[44px] px-2 sm:px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 lg:bg-white dark:bg-[#121B2E] hover:bg-slate-100 dark:hover:bg-slate-800/80 text-[11px] sm:text-xs font-semibold text-slate-800 dark:text-slate-100 inline-flex items-center justify-center gap-1.5 sm:gap-2 transition-all duration-150 active:scale-[0.98] whitespace-nowrap"
                    >
                      {oauthBusy === 'facebook' ? <RefreshCw className="w-3.5 h-3.5 sm:w-4 sm:h-4 animate-spin shrink-0" /> : <FacebookIcon />}
                      <span className="truncate">Facebook</span>
                    </button>
                  </div>

                  <div className="relative flex items-center py-0.5 sm:py-1">
                    <div className="flex-1 border-t border-slate-200 dark:border-slate-800" />
                    <span className="px-2.5 sm:px-3 text-[10.5px] sm:text-xs text-slate-400 whitespace-nowrap">
                      {isFr ? 'ou avec votre adresse e-mail' : 'or with your email'}
                    </span>
                    <div className="flex-1 border-t border-slate-200 dark:border-slate-800" />
                  </div>
                </div>
              )}

              {/* Alert / Notice Feedback */}
              {error && (
                <div
                  role="alert"
                  className="rounded-xl border border-rose-200 dark:border-rose-900/70 bg-rose-50 dark:bg-rose-950/35 px-3.5 py-2.5 text-[11.5px] sm:text-xs text-rose-700 dark:text-rose-300 flex items-start gap-2 gseo-auth-step-in"
                >
                  <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{error}</span>
                </div>
              )}
              {notice && (
                <div className="rounded-xl border border-teal-200 dark:border-teal-900/70 bg-teal-50 dark:bg-teal-950/35 px-3.5 py-2.5 text-[11.5px] sm:text-xs text-teal-800 dark:text-teal-300 flex items-start gap-2 gseo-auth-step-in">
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{notice}</span>
                </div>
              )}

              {/* MODE 1: LOGIN */}
              {mode === 'login' && (
                <form key="step-login" onSubmit={handleLoginSubmit} className={`space-y-3.5 sm:space-y-4 gseo-auth-step-in ${shakeOtp ? 'gseo-auth-shake' : ''}`}>
                  <div>
                    <label className="block text-[11px] sm:text-xs font-medium text-slate-700 dark:text-slate-300 mb-1 sm:mb-1.5">
                      {isFr ? 'Adresse e-mail' : 'Email address'}
                    </label>
                    <div className="relative">
                      <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="email"
                        required
                        autoComplete="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="nom@entreprise.com"
                        className="w-full min-h-[42px] sm:min-h-[44px] pl-9 sm:pl-10 pr-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-[13px] sm:text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500/40"
                      />
                    </div>
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1 sm:mb-1.5">
                      <label className="block text-[11px] sm:text-xs font-medium text-slate-700 dark:text-slate-300">
                        {isFr ? 'Mot de passe' : 'Password'}
                      </label>
                      <button
                        type="button"
                        onClick={() => {
                          setMode('forgot');
                          setError('');
                          setNotice('');
                        }}
                        className="text-[11px] sm:text-xs font-medium text-teal-700 dark:text-teal-400 hover:underline"
                      >
                        {isFr ? 'Mot de passe oublié ?' : 'Forgot password?'}
                      </button>
                    </div>
                    <div className="relative">
                      <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type={showPwd ? 'text' : 'password'}
                        required
                        autoComplete="current-password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="••••••••"
                        className="w-full min-h-[42px] sm:min-h-[44px] pl-9 sm:pl-10 pr-10 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-[13px] sm:text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500/40"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPwd((v) => !v)}
                        aria-label={showPwd ? 'Masquer' : 'Afficher'}
                        className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-white"
                      >
                        {showPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={busy}
                    className="w-full min-h-[44px] sm:min-h-[46px] px-4 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-[13px] sm:text-sm font-semibold inline-flex items-center justify-center gap-2 transition-all duration-150 active:scale-[0.99] disabled:opacity-60 shadow-sm shadow-teal-600/20"
                  >
                    {busy ? <RefreshCw className="w-4 h-4 animate-spin" /> : <ArrowRight className="w-4 h-4" />}
                    <span>{isFr ? 'Se connecter à mon espace' : 'Sign in to workspace'}</span>
                  </button>
                </form>
              )}

              {/* MODE 2: SIGNUP */}
              {mode === 'signup' && (
                <form key="step-signup" onSubmit={handleSignupRequestOtp} className="space-y-3.5 sm:space-y-4 gseo-auth-step-in">
                  <div>
                    <label className="block text-[11px] sm:text-xs font-medium text-slate-700 dark:text-slate-300 mb-1 sm:mb-1.5">
                      {signupRole === 'agency'
                        ? isFr ? 'Nom du responsable' : 'Manager full name'
                        : isFr ? 'Nom complet' : 'Full name'}
                    </label>
                    <input
                      type="text"
                      required
                      minLength={2}
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder={isFr ? 'Ex. Nadia Kora' : 'Ex. Nadia Kora'}
                      className="w-full min-h-[42px] sm:min-h-[44px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-[13px] sm:text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500/40"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-3.5">
                    <div>
                      <label className="block text-[11px] sm:text-xs font-medium text-slate-700 dark:text-slate-300 mb-1 sm:mb-1.5">
                        {isFr ? 'Pays (classé par continent)' : 'Country (by continent)'}
                      </label>
                      <select
                        value={countryCode}
                        onChange={(e) => handleCountryChange(e.target.value)}
                        className="w-full min-h-[42px] sm:min-h-[44px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-[12.5px] sm:text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500/40"
                      >
                        {groupedCountries.map(({ continent, countries }) => (
                          <optgroup
                            key={continent.id}
                            label={`${isFr ? continent.nameFr : continent.nameEn} (${countries.length})`}
                          >
                            {countries.map((c) => (
                              <option key={c.code} value={c.code}>
                                {c.code} · {isFr ? c.nameFr : c.nameEn} ({c.currency})
                              </option>
                            ))}
                          </optgroup>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] sm:text-xs font-medium text-slate-700 dark:text-slate-300 mb-1 sm:mb-1.5">
                        {signupRole === 'agency'
                          ? isFr ? 'Devise de facturation' : 'Billing currency'
                          : isFr ? 'Devise préférée' : 'Preferred currency'}
                      </label>
                      <select
                        value={preferredCurrency}
                        onChange={(e) => handleCurrencyChange(e.target.value)}
                        className="w-full min-h-[42px] sm:min-h-[44px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-[12.5px] sm:text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500/40"
                      >
                        {WORLD_CURRENCIES.map((cur) => (
                          <option key={cur.code} value={cur.code}>
                            {cur.code} ({cur.symbol}) — {cur.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {/* Role-specific fields */}
                  {signupRole === 'user' ? (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3 sm:p-3.5 rounded-xl border border-teal-200/70 dark:border-teal-900/50 bg-teal-50/40 dark:bg-teal-950/15">
                      <div>
                        <label className="block text-[11px] sm:text-xs font-medium text-slate-700 dark:text-slate-300 mb-1 sm:mb-1.5">
                          {isFr ? 'Votre activité principale' : 'Primary activity'}
                        </label>
                        <select
                          value={businessActivity}
                          onChange={(e) => setBusinessActivity(e.target.value)}
                          className="w-full min-h-[40px] sm:min-h-[42px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-[12px] text-slate-900 dark:text-white"
                        >
                          <option value="site_vitrine">{isFr ? 'Site vitrine / Entreprise' : 'Company website'}</option>
                          <option value="ecommerce">{isFr ? 'Boutique en ligne (E-commerce)' : 'Online store (E-commerce)'}</option>
                          <option value="commerce_local">{isFr ? 'Commerce local / Restaurant / Cabinet' : 'Local business / Store'}</option>
                          <option value="createur_media">{isFr ? 'Créateur YouTube / Podcast / Média' : 'YouTube / Podcast / Media'}</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-[11px] sm:text-xs font-medium text-slate-700 dark:text-slate-300 mb-1 sm:mb-1.5">
                          {isFr ? 'Adresse de votre site (optionnel)' : 'Your website URL (optional)'}
                        </label>
                        <input
                          type="url"
                          value={firstSiteUrl}
                          onChange={(e) => setFirstSiteUrl(e.target.value)}
                          placeholder="https://monsite.com"
                          className="w-full min-h-[40px] sm:min-h-[42px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-[12px] text-slate-900 dark:text-white"
                        />
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-3 p-3 sm:p-3.5 rounded-xl border border-amber-200/80 dark:border-amber-900/50 bg-amber-50/40 dark:bg-amber-950/15">
                      <div>
                        <label className="block text-[11px] sm:text-xs font-medium text-slate-700 dark:text-slate-300 mb-1 sm:mb-1.5">
                          {isFr ? 'Nom de votre agence *' : 'Agency name *'}
                        </label>
                        <input
                          type="text"
                          required
                          minLength={2}
                          value={agencyName}
                          onChange={(e) => setAgencyName(e.target.value)}
                          placeholder="Ex. Studio Atlas Digital"
                          className="w-full min-h-[40px] sm:min-h-[42px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-[12px] text-slate-900 dark:text-white"
                        />
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-[11px] sm:text-xs font-medium text-slate-700 dark:text-slate-300 mb-1 sm:mb-1.5">
                            {isFr ? 'Nombre de clients actifs' : 'Active clients'}
                          </label>
                          <select
                            value={agencyClientRange}
                            onChange={(e) => setAgencyClientRange(e.target.value)}
                            className="w-full min-h-[40px] sm:min-h-[42px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-[12px] text-slate-900 dark:text-white"
                          >
                            <option value="1-5">{isFr ? '1 à 5 clients' : '1 to 5 clients'}</option>
                            <option value="6-20">{isFr ? '6 à 20 clients' : '6 to 20 clients'}</option>
                            <option value="20+">{isFr ? 'Plus de 20 clients' : '20+ clients'}</option>
                          </select>
                        </div>
                        <div>
                          <label className="block text-[11px] sm:text-xs font-medium text-slate-700 dark:text-slate-300 mb-1 sm:mb-1.5">
                            {isFr ? 'Site de l’agence (optionnel)' : 'Agency website (optional)'}
                          </label>
                          <input
                            type="url"
                            value={agencyWebsite}
                            onChange={(e) => setAgencyWebsite(e.target.value)}
                            placeholder="https://mon-agence.com"
                            className="w-full min-h-[40px] sm:min-h-[42px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-[12px] text-slate-900 dark:text-white"
                          />
                        </div>
                      </div>
                    </div>
                  )}

                  <div>
                    <div className="flex items-center justify-between mb-1 sm:mb-1.5">
                      <label className="block text-[11px] sm:text-xs font-medium text-slate-700 dark:text-slate-300">
                        {isFr ? 'Adresse e-mail' : 'Email address'}
                      </label>
                      {emailCheckBusy && (
                        <span className="text-[10.5px] text-slate-500 inline-flex items-center gap-1">
                          <RefreshCw className="w-3 h-3 animate-spin" />
                          <span>{isFr ? 'Vérification…' : 'Checking…'}</span>
                        </span>
                      )}
                    </div>
                    <div className="relative">
                      <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="email"
                        required
                        autoComplete="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="prenom@entreprise.com"
                        className={`w-full min-h-[42px] sm:min-h-[44px] pl-9 sm:pl-10 pr-3 rounded-xl border bg-slate-50 dark:bg-slate-900 text-[13px] sm:text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 transition-colors ${
                          emailCheck && !emailCheck.valid
                            ? 'border-rose-400 dark:border-rose-700 focus:ring-rose-500/30'
                            : emailCheck?.valid
                              ? 'border-emerald-400 dark:border-emerald-700 focus:ring-emerald-500/30'
                              : 'border-slate-300 dark:border-slate-700 focus:ring-teal-500/40'
                        }`}
                      />
                    </div>
                    {emailCheck && (
                      <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 text-[11px] sm:text-xs">
                        <span
                          className={
                            emailCheck.valid ? 'text-emerald-700 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'
                          }
                        >
                          {emailCheck.message}
                        </span>
                        {emailCheck.suggestedEmail && (
                          <button
                            type="button"
                            onClick={() => setEmail(emailCheck.suggestedEmail!)}
                            className="font-semibold text-teal-700 dark:text-teal-400 hover:underline"
                          >
                            {isFr ? `Corriger → ${emailCheck.suggestedEmail}` : `Use ${emailCheck.suggestedEmail}`}
                          </button>
                        )}
                      </div>
                    )}
                  </div>

                  <div>
                    <label className="block text-[11px] sm:text-xs font-medium text-slate-700 dark:text-slate-300 mb-1 sm:mb-1.5">
                      {isFr ? `Mot de passe (${minPwdLen} caractères minimum)` : `Password (${minPwdLen} characters minimum)`}
                    </label>
                    <div className="relative">
                      <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type={showPwd ? 'text' : 'password'}
                        required
                        minLength={minPwdLen}
                        autoComplete="new-password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Ex: Genuis!2026#Seo"
                        className="w-full min-h-[42px] sm:min-h-[44px] pl-9 sm:pl-10 pr-10 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-[13px] sm:text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500/40"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPwd((v) => !v)}
                        aria-label={showPwd ? 'Masquer' : 'Afficher'}
                        className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-white"
                      >
                        {showPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                    {/* 4-segment Password Strength Indicator */}
                    <div className="mt-1.5 space-y-1">
                      <div className="grid grid-cols-4 gap-1.5">
                        {[1, 2, 3, 4].map((lvl) => (
                          <div
                            key={lvl}
                            className={`h-1.5 rounded-full transition-colors duration-200 ${
                              pwdStats.score >= lvl
                                ? pwdStats.score >= 3
                                  ? 'bg-emerald-500'
                                  : pwdStats.score === 2
                                    ? 'bg-amber-500'
                                    : 'bg-rose-500'
                                : 'bg-slate-200 dark:bg-slate-800'
                            }`}
                          />
                        ))}
                      </div>
                      <p className="text-[10.5px] sm:text-[11px] text-slate-500 dark:text-slate-400">
                        {isFr
                          ? `Requis : au moins ${minPwdClasses} type(s) parmi majuscule, minuscule, chiffre et caractère spécial.`
                          : `Required: at least ${minPwdClasses} of uppercase, lowercase, digit, and special symbol.`}
                      </p>
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={busy || Boolean(emailCheck && !emailCheck.valid)}
                    className="w-full min-h-[44px] sm:min-h-[46px] px-4 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-[13px] sm:text-sm font-semibold inline-flex items-center justify-center gap-2 transition-all duration-150 active:scale-[0.99] disabled:opacity-60 shadow-sm shadow-teal-600/20"
                  >
                    {busy ? <RefreshCw className="w-4 h-4 animate-spin" /> : <KeyRound className="w-4 h-4" />}
                    <span>{isFr ? `Recevoir mon code à ${otpLength} chiffres` : `Send ${otpLength}-digit verification code`}</span>
                  </button>
                </form>
              )}

              {/* MODE 3: FORGOT PASSWORD REQUEST */}
              {mode === 'forgot' && (
                <form key="step-forgot" onSubmit={handleForgotRequestOtp} className="space-y-3.5 sm:space-y-4 gseo-auth-step-in">
                  <div className="space-y-1 text-center lg:text-left">
                    <h2 className="font-display font-bold text-base sm:text-lg text-slate-900 dark:text-white">
                      {isFr ? 'Réinitialiser votre mot de passe' : 'Reset your password'}
                    </h2>
                    <p className="text-[11.5px] sm:text-xs text-slate-500 dark:text-slate-400">
                      {isFr
                        ? `Entrez votre adresse e-mail vérifiée pour recevoir un code à ${otpLength} chiffres sécurisé.`
                        : `Enter your verified email address to receive a secure ${otpLength}-digit reset code.`}
                    </p>
                  </div>
                  <div>
                    <label className="block text-[11px] sm:text-xs font-medium text-slate-700 dark:text-slate-300 mb-1 sm:mb-1.5">
                      {isFr ? 'Adresse e-mail' : 'Email address'}
                    </label>
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="nom@entreprise.com"
                      className="w-full min-h-[42px] sm:min-h-[44px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-[13px] sm:text-sm text-slate-900 dark:text-white"
                    />
                  </div>
                  <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                    <button
                      type="submit"
                      disabled={busy}
                      className="w-full sm:w-auto min-h-[42px] sm:min-h-[44px] px-4 sm:px-5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-[12.5px] sm:text-sm font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-60"
                    >
                      {busy ? <RefreshCw className="w-4 h-4 animate-spin" /> : <KeyRound className="w-4 h-4" />}
                      <span>{isFr ? `Envoyer le code à ${otpLength} chiffres` : `Send ${otpLength}-digit code`}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setMode('login');
                        setError('');
                      }}
                      className="w-full sm:w-auto min-h-[42px] sm:min-h-[44px] px-4 rounded-xl border border-slate-300 dark:border-slate-700 text-[12px] font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center justify-center"
                    >
                      {isFr ? 'Retour connexion' : 'Back to sign in'}
                    </button>
                  </div>
                </form>
              )}

              {/* MODE 4 & 5: DYNAMIC OTP VERIFICATION (SIGNUP OR PASSWORD RESET) */}
              {(mode === 'otp_signup' || mode === 'otp_reset') && (
                <form
                  key={`step-${mode}`}
                  onSubmit={mode === 'otp_signup' ? handleVerifySignupOtp : handleConfirmResetOtp}
                  className="space-y-4 sm:space-y-5 gseo-auth-step-in"
                >
                  <div className="space-y-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setMode(mode === 'otp_signup' ? 'signup' : 'forgot');
                        setError('');
                        setNotice('');
                      }}
                      className="inline-flex items-center gap-1.5 text-[11px] sm:text-xs font-medium text-slate-500 hover:text-slate-900 dark:hover:text-white"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                      <span>{isFr ? 'Modifier l’adresse e-mail' : 'Change email address'}</span>
                    </button>
                    <h2 className="font-display font-bold text-base sm:text-xl text-slate-950 dark:text-white">
                      {isFr ? `Vérification par code à ${otpLength} chiffres` : `${otpLength}-digit verification code`}
                    </h2>
                    <p className="text-[11.5px] sm:text-xs text-slate-600 dark:text-slate-400">
                      {isFr ? 'Code envoyé à' : 'Code sent to'}{' '}
                      <strong className="font-mono text-slate-900 dark:text-white">{maskedEmail || email}</strong> ·{' '}
                      <span className="font-mono tabular-nums text-teal-700 dark:text-teal-400">
                        {expiresSec > 0 ? formatTimer(expiresSec) : isFr ? 'Expiré' : 'Expired'}
                      </span>
                    </p>
                  </div>

                  {/* Dynamic-Length Animated OTP Inputs */}
                  <div
                    className={`grid ${OTP_GRID_CLASS[otpLength] || 'grid-cols-6'} gap-1.5 sm:gap-2.5 ${shakeOtp ? 'gseo-auth-shake' : ''}`}
                    onPaste={handleOtpPaste}
                  >
                    {otpDigits.map((digit, idx) => (
                      <input
                        key={idx}
                        ref={(el) => {
                          otpRefs.current[idx] = el;
                        }}
                        type="text"
                        inputMode="numeric"
                        autoComplete={idx === 0 ? 'one-time-code' : 'off'}
                        maxLength={1}
                        aria-label={`${isFr ? 'Chiffre' : 'Digit'} ${idx + 1}`}
                        value={digit}
                        onChange={(e) => handleOtpInput(idx, e.target.value)}
                        onKeyDown={(e) => handleOtpKeyDown(idx, e)}
                        className={`h-11 sm:h-16 text-center font-mono text-lg sm:text-2xl font-bold tabular-nums rounded-xl border bg-slate-50 dark:bg-slate-900 text-slate-950 dark:text-white focus:outline-none focus:ring-2 transition-all duration-150 ${
                          digit
                            ? 'border-teal-500 ring-teal-500/25 gseo-otp-pop'
                            : 'border-slate-300 dark:border-slate-700 focus:border-teal-500 focus:ring-teal-500/30'
                        }`}
                      />
                    ))}
                  </div>

                  {mode === 'otp_reset' && (
                    <div>
                      <label className="block text-[11px] sm:text-xs font-medium text-slate-700 dark:text-slate-300 mb-1 sm:mb-1.5">
                        {isFr ? 'Nouveau mot de passe sécurisé' : 'New strong password'}
                      </label>
                      <input
                        type={showPwd ? 'text' : 'password'}
                        required
                        minLength={minPwdLen}
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                        className="w-full min-h-[42px] sm:min-h-[44px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-[13px] sm:text-sm text-slate-900 dark:text-white"
                      />
                      <p className="mt-1 text-[10.5px] sm:text-[11px] text-slate-500 dark:text-slate-400">
                        {isFr
                          ? `Minimum ${minPwdLen} caractères et ${minPwdClasses} type(s) (majuscule, minuscule, chiffre, symbole).`
                          : `Minimum ${minPwdLen} characters and ${minPwdClasses} character type(s).`}
                      </p>
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] sm:text-xs text-slate-500 dark:text-slate-400">
                    <span>
                      {remainingAttempts !== null
                        ? isFr
                          ? `Tentatives restantes : ${remainingAttempts}`
                          : `Attempts left: ${remainingAttempts}`
                        : isFr
                          ? `Code à usage unique valable ${otpTtlMinutes} minute${otpTtlMinutes > 1 ? 's' : ''}`
                          : `Single-use code valid for ${otpTtlMinutes} minute${otpTtlMinutes > 1 ? 's' : ''}`}
                    </span>
                    <button
                      type="button"
                      disabled={resendCooldownSec > 0 || busy}
                      onClick={handleResendCode}
                      className="font-semibold text-teal-700 dark:text-teal-400 hover:underline disabled:text-slate-400 disabled:no-underline"
                    >
                      {resendCooldownSec > 0
                        ? isFr
                          ? `Renvoyer dans ${resendCooldownSec}s`
                          : `Resend in ${resendCooldownSec}s`
                        : isFr
                          ? 'Renvoyer un code'
                          : 'Resend code'}
                    </button>
                  </div>

                  <button
                    type="submit"
                    disabled={busy || otpString.length !== otpLength}
                    className="w-full min-h-[44px] sm:min-h-[46px] px-4 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-[13px] sm:text-sm font-semibold inline-flex items-center justify-center gap-2 transition-all duration-150 active:scale-[0.99] disabled:opacity-60 shadow-sm shadow-teal-600/20"
                  >
                    {busy ? <RefreshCw className="w-4 h-4 animate-spin" /> : <ShieldCheck className="w-4 h-4" />}
                    <span>
                      {mode === 'otp_signup'
                        ? isFr
                          ? 'Valider et activer mon compte'
                          : 'Verify & activate account'
                        : isFr
                          ? 'Valider et changer le mot de passe'
                          : 'Verify & update password'}
                    </span>
                  </button>
                </form>
              )}
            </div>

            {/* Quick Test Access + Compact Mobile Trust Micro-Strip */}
            <div className="mt-5 sm:mt-7 space-y-4">
              {(() => {
                const showUser = testAccounts ? testAccounts.accounts.user : testAccountsEnabled;
                const showAgency = testAccounts ? testAccounts.accounts.agency : testAccountsEnabled;
                const count = [showUser, showAgency].filter(Boolean).length;
                if (count === 0) return null;
                const gridCls = count === 2 ? 'grid-cols-2' : 'grid-cols-1';
                return (
                  <div className="pt-4 sm:pt-5 border-t border-slate-100 dark:border-slate-800 space-y-2.5">
                    <div className="flex items-center justify-center lg:justify-between gap-2 text-[11px] sm:text-xs text-slate-500 dark:text-slate-400">
                      <span className="font-medium">
                        {isFr ? 'Accès test rapide' : 'Quick test access'}
                      </span>
                    </div>
                    {requireTestPwd && (
                      <div className="flex gap-2">
                        <input
                          type="password"
                          autoFocus
                          value={testPassword}
                          onChange={(e) => setTestPassword(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' && pendingTestShortcut) {
                              e.preventDefault();
                              void handleTestShortcut(pendingTestShortcut);
                            }
                          }}
                          placeholder={isFr ? 'Mot de passe du compte test' : 'Test account password'}
                          className="flex-1 min-h-[40px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-[12px] text-slate-900 dark:text-white"
                        />
                        {pendingTestShortcut && (
                          <button
                            type="button"
                            disabled={busy || !testPassword.trim()}
                            onClick={() => void handleTestShortcut(pendingTestShortcut)}
                            className="px-3.5 min-h-[40px] rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-[12px] font-semibold disabled:opacity-50 cursor-pointer"
                          >
                            {isFr ? 'Valider' : 'Unlock'}
                          </button>
                        )}
                      </div>
                    )}
                    <div className={`grid ${gridCls} gap-2`}>
                      {showUser && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleTestShortcut('user')}
                          className="min-h-[40px] px-2.5 rounded-xl border border-teal-200 dark:border-teal-800/70 bg-teal-50/40 dark:bg-teal-950/20 hover:border-teal-500 text-[11.5px] sm:text-xs font-semibold text-teal-800 dark:text-teal-200 inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
                        >
                          <User className="w-3.5 h-3.5 shrink-0" />
                          <span>User</span>
                          {testAccounts?.requirePasswords?.user && <Lock className="w-3 h-3 opacity-75 shrink-0" />}
                        </button>
                      )}
                      {showAgency && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleTestShortcut('agency')}
                          className="min-h-[40px] px-2.5 rounded-xl border border-amber-200 dark:border-amber-800/70 bg-amber-50/40 dark:bg-amber-950/20 hover:border-amber-500 text-[11.5px] sm:text-xs font-semibold text-amber-800 dark:text-amber-200 inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
                        >
                          <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                          <span>{isFr ? 'Agence' : 'Agency'}</span>
                          {testAccounts?.requirePasswords?.agency && <Lock className="w-3 h-3 opacity-75 shrink-0" />}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })()}

              {/* Compact Native Trust Assurances Row (mobile/tablet only) */}
              <div className="lg:hidden pt-4 border-t border-slate-100 dark:border-slate-800/90 grid grid-cols-3 gap-2 text-center pb-safe">
                <div className="flex flex-col items-center gap-1 px-1">
                  <div className="w-7 h-7 rounded-lg bg-teal-50 dark:bg-teal-950/40 text-teal-600 dark:text-teal-400 flex items-center justify-center">
                    <ShieldCheck className="w-3.5 h-3.5" />
                  </div>
                  <p className="text-[10px] font-semibold text-slate-800 dark:text-slate-200 leading-tight">
                    {isFr ? 'Comptes vérifiés' : 'Verified'}
                  </p>
                </div>
                <div className="flex flex-col items-center gap-1 px-1">
                  <div className="w-7 h-7 rounded-lg bg-indigo-50 dark:bg-indigo-950/40 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
                    <KeyRound className="w-3.5 h-3.5" />
                  </div>
                  <p className="text-[10px] font-semibold text-slate-800 dark:text-slate-200 leading-tight">
                    {isFr ? `Code ${otpLength} chiffres` : `${otpLength}-digit OTP`}
                  </p>
                </div>
                <div className="flex flex-col items-center gap-1 px-1">
                  <div className="w-7 h-7 rounded-lg bg-amber-50 dark:bg-amber-950/40 text-amber-600 dark:text-amber-400 flex items-center justify-center">
                    <Globe className="w-3.5 h-3.5" />
                  </div>
                  <p className="text-[10px] font-semibold text-slate-800 dark:text-slate-200 leading-tight">
                    {isFr ? 'Données privées' : 'Private data'}
                  </p>
                </div>
              </div>
            </div>
          </section>
        </div>
      </main>
    </div>
  );
}
