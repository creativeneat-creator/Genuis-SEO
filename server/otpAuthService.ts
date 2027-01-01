import crypto from 'crypto';
import type { Lang, ManagedUserRecord, SignupRoleChoice } from '../shared/types.js';
import { getCountryByCode, guessCountryFromTimezone, WORLD_CURRENCIES } from '../shared/worldData.js';
import { normalizeCanonicalEmail, validateEmailSecurity, validatePasswordStrength } from './emailSecurityService.js';
import { getEmailProviderStatus, isOtpSandboxAllowed, sendOtpEmail } from './mailerService.js';
import { getOrCreateRuntimeSecret } from './security.js';
import { store } from './store.js';
import { DEFAULT_ORG_UUID, ensureUserMembership, type ActorRole, type VerifiedActor } from './supabaseAuth.js';

export type OtpPurpose =
  | 'signup'
  | 'login_2fa'
  | 'password_reset'
  | 'profile_password_change'
  | 'admin_servers_unlock'
  | 'admin_security_test';

const getOtpMasterSecret = () =>
  getOrCreateRuntimeSecret(
    ['OTP_MASTER_SECRET', 'SESSION_SECRET', 'SESSION_SIGNING_SECRET', 'TEST_SESSION_SECRET', 'SUPABASE_SERVICE_ROLE_KEY'],
    'otp_master'
  );

const getUserSessionSecret = () =>
  getOrCreateRuntimeSecret(
    ['SESSION_SECRET', 'SESSION_SIGNING_SECRET', 'TEST_SESSION_SECRET', 'OTP_MASTER_SECRET', 'SUPABASE_SERVICE_ROLE_KEY'],
    'session_signing'
  );

export const USER_SESSION_PREFIX = 'gusr_v1.';
export const ADMIN_VAULT_TOKEN_PREFIX = 'gadm_vlt1.';

function getLiveOtpPolicy() {
  const p = store.getSecurityPolicy();
  return {
    digits: Math.max(4, Math.min(10, Math.floor(p.otpLength))),
    ttlMs: Math.max(1, Math.min(30, Math.floor(p.otpTtlMinutes))) * 60_000,
    ttlMinutes: Math.max(1, Math.min(30, Math.floor(p.otpTtlMinutes))),
    maxAttempts: Math.max(3, Math.min(10, Math.floor(p.otpMaxAttempts))),
    lockoutMs: Math.max(5, Math.min(120, Math.floor(p.otpLockoutMinutes))) * 60_000,
    maxResends: Math.max(1, Math.min(10, Math.floor(p.otpMaxResends))),
    resendCooldownBaseSec: Math.max(15, Math.min(180, Math.floor(p.otpResendCooldownSec))),
    allowSandboxInDev: p.otpAllowSandboxInDev !== false,
    passwordPolicy: {
      minLength: p.minPasswordLength,
      minClasses: p.minPasswordClasses,
      blockCommonWeak: p.blockCommonWeakPasswords,
      blockEmailSubstring: p.blockEmailInPassword,
    },
  };
}

export function maskEmailAddress(email: string): string {
  const clean = String(email || '').trim().toLowerCase();
  const [loc = '', dom = ''] = clean.split('@');
  if (!dom) return '***';
  const visible = loc.length <= 2 ? loc.slice(0, 1) : loc.slice(0, 2);
  return `${visible}***@${dom}`;
}

export interface OtpChallengeRecord {
  id: string;
  emailCanonical: string;
  emailRaw: string;
  purpose: OtpPurpose;
  saltHex: string;
  otpHmacHex: string;
  otpLength?: number;
  boundActorUserId?: string;
  isSyntheticDummy?: boolean;
  pendingPayload?: {
    fullName?: string;
    countryCode?: string;
    passwordScryptHash?: string;
    requestedRole?: SignupRoleChoice;
    businessActivity?: string;
    firstSiteUrl?: string;
    agencyName?: string;
    agencyClientRange?: string;
    agencyWebsite?: string;
    preferredCurrency?: string;
    localeExplicit?: boolean;
  };
  ipHash: string;
  userAgentHash: string;
  attempts: number;
  maxAttempts: number;
  resendCount: number;
  lastSentAtMs: number;
  lockedUntilMs?: number;
  expiresAtMs: number;
  usedAtMs?: number;
  createdAtMs: number;
}

const challengesMap = new Map<string, OtpChallengeRecord>();

function sha256Hex(value: string): string {
  return crypto.createHash('sha256').update(value).digest('hex');
}

const consumingChallengeIds = new Set<string>();

function scryptAsync(password: string, salt: string, keylen = 32): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    crypto.scrypt(password, salt, keylen, (err, derived) => {
      if (err) return reject(err);
      resolve(derived);
    });
  });
}

export async function hashPasswordWithSaltAsync(password: string): Promise<string> {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = await scryptAsync(password, salt, 32);
  return `${salt}:${derived.toString('hex')}`;
}

export async function verifyPasswordAgainstHashAsync(password: string, storedHash: string): Promise<boolean> {
  const parts = String(storedHash || '').split(':');
  if (parts.length !== 2) return false;
  const [salt, expectedHex] = parts;
  if (!salt || !expectedHex) return false;
  try {
    const derived = await scryptAsync(password, salt, 32);
    const expected = Buffer.from(expectedHex, 'hex');
    return derived.length === expected.length && crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

export function hashPasswordWithSalt(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 32).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPasswordAgainstHash(password: string, storedHash: string): boolean {
  const parts = String(storedHash || '').split(':');
  if (parts.length !== 2) return false;
  const [salt, expectedHex] = parts;
  if (!salt || !expectedHex) return false;
  try {
    const derived = crypto.scryptSync(password, salt, 32);
    const expected = Buffer.from(expectedHex, 'hex');
    return derived.length === expected.length && crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

async function tryConsumeOtpChallengeAtomic(challenge: OtpChallengeRecord, nowMs: number): Promise<boolean> {
  if (challenge.usedAtMs || consumingChallengeIds.has(challenge.id)) {
    return false;
  }
  consumingChallengeIds.add(challenge.id);
  try {
    const supabase = store.getSupabaseClient();
    if (supabase) {
      const { data, error } = await supabase
        .from('auth_otp_challenges')
        .update({ used_at: new Date(nowMs).toISOString(), updated_at: new Date(nowMs).toISOString() })
        .eq('id', challenge.id)
        .is('used_at', null)
        .select('id')
        .maybeSingle();
      if (!error && !data) {
        return false;
      }
      if (error) {
        const code = String((error as { code?: string }).code || '');
        if (code !== '42P01' && code !== 'PGRST205') {
          console.warn(`[OTP atomic consume failed] ${challenge.id}: ${error.message}`);
          return false;
        }
      }
    }
    challenge.usedAtMs = nowMs;
    return true;
  } finally {
    consumingChallengeIds.delete(challenge.id);
  }
}

function computeOtpHmac(params: {
  saltHex: string;
  challengeId: string;
  emailCanonical: string;
  purpose: OtpPurpose;
  code: string;
}): string {
  return crypto
    .createHmac('sha256', getOtpMasterSecret())
    .update(`${params.saltHex}:${params.challengeId}:${params.emailCanonical}:${params.purpose}:${params.code}`)
    .digest('hex');
}

function generateOtpCsprng(digits = 6): string {
  const safeDigits = Math.max(4, Math.min(10, Math.floor(digits)));
  const min = Math.pow(10, safeDigits - 1);
  const max = Math.pow(10, safeDigits);
  return crypto.randomInt(min, max).toString();
}

export function createSignedUserSessionToken(actor: {
  userId: string;
  email: string;
  role: ActorRole;
  organizationId?: string;
}): string {
  const payload = Buffer.from(
    JSON.stringify({
      u: actor.userId,
      e: actor.email,
      r: actor.role,
      o: actor.organizationId || DEFAULT_ORG_UUID,
      iat: Date.now(),
      exp: Date.now() + 24 * 60 * 60 * 1000,
    }),
    'utf8'
  ).toString('base64url');
  const sig = crypto.createHmac('sha256', getUserSessionSecret()).update(payload).digest('base64url');
  return `${USER_SESSION_PREFIX}${payload}.${sig}`;
}

export function verifySignedUserSessionToken(token: string): VerifiedActor | null {
  if (!token || !token.startsWith(USER_SESSION_PREFIX)) return null;
  const rest = token.slice(USER_SESSION_PREFIX.length);
  const dot = rest.indexOf('.');
  if (dot <= 0) return null;
  const payload = rest.slice(0, dot);
  const sig = rest.slice(dot + 1);
  const expectedSig = crypto.createHmac('sha256', getUserSessionSecret()).update(payload).digest('base64url');
  const a = Buffer.from(sig);
  const b = Buffer.from(expectedSig);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
      u?: string;
      e?: string;
      r?: ActorRole;
      o?: string;
      exp?: number;
    };
    if (!parsed.exp || Date.now() > parsed.exp || !parsed.u || !parsed.e) return null;
    return {
      authenticated: true,
      userId: parsed.u,
      email: parsed.e,
      role: parsed.r || 'editor',
      organizationId: parsed.o || DEFAULT_ORG_UUID,
      source: 'supabase_auth',
    };
  } catch {
    return null;
  }
}

async function persistOtpChallengeToSupabase(record: OtpChallengeRecord) {
  const supabase = store.getSupabaseClient();
  if (!supabase) return;
  try {
    const serializedPayload = {
      ...(record.pendingPayload || {}),
      _otpMeta: {
        otpLength: record.otpLength,
        boundActorUserId: record.boundActorUserId,
        lastSentAtMs: record.lastSentAtMs,
        isSyntheticDummy: record.isSyntheticDummy,
      },
    };
    const { error } = await supabase.from('auth_otp_challenges').upsert(
      {
        id: record.id,
        organization_id: DEFAULT_ORG_UUID,
        email_canonical: record.emailCanonical,
        email_raw: record.emailRaw,
        purpose: record.purpose,
        salt_hex: record.saltHex,
        otp_hmac_hex: record.otpHmacHex,
        pending_payload: serializedPayload,
        ip_hash: record.ipHash,
        user_agent_hash: record.userAgentHash,
        attempts: record.attempts,
        max_attempts: record.maxAttempts,
        resend_count: record.resendCount,
        locked_until: record.lockedUntilMs ? new Date(record.lockedUntilMs).toISOString() : null,
        expires_at: new Date(record.expiresAtMs).toISOString(),
        used_at: record.usedAtMs ? new Date(record.usedAtMs).toISOString() : null,
        created_at: new Date(record.createdAtMs).toISOString(),
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'id' }
    );
    if (error) {
      const code = String((error as { code?: string }).code || '');
      // Only warn if not table-missing during bootstrap
      if (code !== '42P01' && code !== 'PGRST205') {
        console.warn(`[OTP Supabase persist warning] ${record.id} (${record.purpose}): ${error.message}`);
      }
    }
  } catch {
    // Migration 005/006 may not be applied yet; in-memory vault handles active challenges seamlessly
  }
}

async function loadOtpChallenge(challengeId: string): Promise<OtpChallengeRecord | null> {
  const local = challengesMap.get(challengeId);
  if (local) return local;
  const supabase = store.getSupabaseClient();
  if (!supabase) return null;
  try {
    const { data } = await supabase
      .from('auth_otp_challenges')
      .select(
        'id, email_canonical, email_raw, purpose, salt_hex, otp_hmac_hex, pending_payload, ip_hash, user_agent_hash, attempts, max_attempts, resend_count, locked_until, expires_at, used_at, created_at'
      )
      .eq('id', challengeId)
      .maybeSingle();
    if (!data) return null;
    const rawPayload = (data.pending_payload && typeof data.pending_payload === 'object'
      ? { ...(data.pending_payload as Record<string, unknown>) }
      : {}) as Record<string, unknown>;
    const otpMeta = (rawPayload._otpMeta && typeof rawPayload._otpMeta === 'object'
      ? (rawPayload._otpMeta as { otpLength?: number; boundActorUserId?: string; lastSentAtMs?: number; isSyntheticDummy?: boolean })
      : undefined);
    delete rawPayload._otpMeta;
    const hydrated: OtpChallengeRecord = {
      id: String(data.id),
      emailCanonical: String(data.email_canonical),
      emailRaw: String(data.email_raw),
      purpose: data.purpose as OtpPurpose,
      saltHex: String(data.salt_hex),
      otpHmacHex: String(data.otp_hmac_hex),
      otpLength: typeof otpMeta?.otpLength === 'number' ? otpMeta.otpLength : undefined,
      boundActorUserId: typeof otpMeta?.boundActorUserId === 'string' ? otpMeta.boundActorUserId : undefined,
      isSyntheticDummy: Boolean(otpMeta?.isSyntheticDummy),
      pendingPayload: Object.keys(rawPayload).length > 0
        ? (rawPayload as OtpChallengeRecord['pendingPayload'])
        : undefined,
      ipHash: String(data.ip_hash || ''),
      userAgentHash: String(data.user_agent_hash || ''),
      attempts: Number(data.attempts || 0),
      maxAttempts: Number(data.max_attempts || getLiveOtpPolicy().maxAttempts),
      resendCount: Number(data.resend_count || 0),
      lastSentAtMs:
        typeof otpMeta?.lastSentAtMs === 'number' && Number.isFinite(otpMeta.lastSentAtMs)
          ? otpMeta.lastSentAtMs
          : new Date(String(data.created_at)).getTime(),
      lockedUntilMs: data.locked_until ? new Date(String(data.locked_until)).getTime() : undefined,
      expiresAtMs: new Date(String(data.expires_at)).getTime(),
      usedAtMs: data.used_at ? new Date(String(data.used_at)).getTime() : undefined,
      createdAtMs: new Date(String(data.created_at)).getTime(),
    };
    challengesMap.set(challengeId, hydrated);
    return hydrated;
  } catch {
    return null;
  }
}

function purgeExpiredChallenges() {
  const cutoff = Date.now() - 30 * 60_000;
  for (const [id, ch] of challengesMap.entries()) {
    if (ch.expiresAtMs < cutoff) challengesMap.delete(id);
  }
}

export async function requestSignupOtp(params: {
  email: string;
  password: string;
  fullName: string;
  countryCode?: string;
  requestedRole?: SignupRoleChoice;
  businessActivity?: string;
  firstSiteUrl?: string;
  agencyName?: string;
  agencyClientRange?: string;
  agencyWebsite?: string;
  preferredCurrency?: string;
  lang?: Lang;
  ip: string;
  userAgent: string;
}): Promise<
  | {
      ok: true;
      challengeId: string;
      otpLength: number;
      maxAttempts: number;
      expiresInSec: number;
      resendCooldownSec: number;
      maskedEmail: string;
      provider: string;
      sandboxCode?: string;
    }
  | { ok: false; status: number; error: string; message: string; suggestedEmail?: string }
> {
  purgeExpiredChallenges();

  // 1. Strict anti-fake / anti-disposable / DNS-MX validation
  const verdict = await validateEmailSecurity(params.email, {
    checkMx: true,
    allowRoleAddress: false,
    extraBlockedDomains: store.getBlockedEmailDomains(),
  });
  if (!verdict.valid) {
    return {
      ok: false,
      status: 400,
      error: verdict.code,
      message: params.lang === 'en' ? verdict.messageEn : verdict.messageFr,
      suggestedEmail: verdict.suggestedEmail,
    };
  }

  // 2. Password hygiene & strength check (dynamic admin policy)
  const policy = getLiveOtpPolicy();
  const pwdVerdict = validatePasswordStrength(params.password, verdict.normalizedEmail, policy.passwordPolicy);
  if (!pwdVerdict.valid) {
    return {
      ok: false,
      status: 400,
      error: 'weak_password',
      message: (params.lang === 'en' ? pwdVerdict.reasonEn : pwdVerdict.reasonFr) || 'Mot de passe insuffisant.',
    };
  }

  // 3. Anti-duplicate canonical email check (blocks +alias & Gmail dot farming)
  const existing = store
    .getManagedUsers()
    .find(
      (u) =>
        u.email.toLowerCase() === verdict.normalizedEmail ||
        normalizeCanonicalEmail(u.email).canonical === verdict.canonicalEmail
    );
  if (existing) {
    return {
      ok: false,
      status: 409,
      error: 'email_already_registered',
      message:
        params.lang === 'en'
          ? 'An account already exists with this email address.'
          : 'Un compte existe déjà avec cette adresse e-mail.',
    };
  }

  // 4. Verify transactional mailer is configured (or preview sandbox in non-production only)
  const mailerStatus = getEmailProviderStatus();
  if (!mailerStatus.configured && !isOtpSandboxAllowed(policy.allowSandboxInDev)) {
    return {
      ok: false,
      status: 503,
      error: 'email_delivery_not_configured',
      message:
        params.lang === 'en'
          ? 'Email code delivery is temporarily unavailable. Please try again later.'
          : 'L’envoi du code par e-mail est momentanément indisponible. Réessayez plus tard.',
    };
  }

  // 5. Generate CSPRNG OTP + per-challenge salt + HMAC digest (zero plaintext storage!)
  const challengeId = `otp_${crypto.randomUUID()}`;
  const saltHex = crypto.randomBytes(16).toString('hex');
  const otpCode = generateOtpCsprng(policy.digits);
  const otpHmacHex = computeOtpHmac({
    saltHex,
    challengeId,
    emailCanonical: verdict.canonicalEmail,
    purpose: 'signup',
    code: otpCode,
  });

  const now = Date.now();
  const record: OtpChallengeRecord = {
    id: challengeId,
    emailCanonical: verdict.canonicalEmail,
    emailRaw: verdict.normalizedEmail,
    purpose: 'signup',
    saltHex,
    otpHmacHex,
    otpLength: policy.digits,
    pendingPayload: (() => {
      const defaultCountry =
        getCountryByCode(guessCountryFromTimezone(store.getGeneralSettings().timezone)) || getCountryByCode('BJ');
      const explicitCountry = getCountryByCode(params.countryCode);
      const countryMeta = explicitCountry || defaultCountry;
      const resolvedCountryCode =
        countryMeta?.code || (params.countryCode || defaultCountry?.code || 'BJ').slice(0, 2).toUpperCase();
      const rawCur = (params.preferredCurrency || '').trim().toUpperCase().slice(0, 6);
      const validCur = WORLD_CURRENCIES.find((c) => c.code === rawCur)?.code;
      const resolvedCurrency = validCur || countryMeta?.currency || store.getGeneralSettings().currency || 'XOF';
      return {
        fullName: params.fullName.trim().slice(0, 120),
        countryCode: resolvedCountryCode,
        passwordScryptHash: undefined,
        requestedRole: params.requestedRole === 'agency' ? 'agency' : 'user',
        businessActivity: params.businessActivity ? params.businessActivity.trim().slice(0, 80) : undefined,
        firstSiteUrl: params.firstSiteUrl ? params.firstSiteUrl.trim().slice(0, 200) : undefined,
        agencyName: params.agencyName ? params.agencyName.trim().slice(0, 120) : undefined,
        agencyClientRange: params.agencyClientRange ? params.agencyClientRange.trim().slice(0, 40) : undefined,
        agencyWebsite: params.agencyWebsite ? params.agencyWebsite.trim().slice(0, 200) : undefined,
        preferredCurrency: resolvedCurrency,
        localeExplicit: Boolean(params.countryCode || validCur),
      };
    })(),
    ipHash: sha256Hex(params.ip),
    userAgentHash: sha256Hex(params.userAgent),
    attempts: 0,
    maxAttempts: policy.maxAttempts,
    resendCount: 0,
    lastSentAtMs: now,
    expiresAtMs: now + policy.ttlMs,
    createdAtMs: now,
  };

  if (record.pendingPayload) {
    record.pendingPayload.passwordScryptHash = await hashPasswordWithSaltAsync(params.password);
  }
  challengesMap.set(challengeId, record);
  await persistOtpChallengeToSupabase(record);

  const mailRes = await sendOtpEmail({
    to: verdict.normalizedEmail,
    code: otpCode,
    purpose: 'signup',
    lang: params.lang || 'fr',
    brandName: store.getSiteIdentity().siteName || 'Genuis SEO',
    expiresMinutes: policy.ttlMinutes,
    allowSandboxInDev: policy.allowSandboxInDev,
  });

  if (!mailRes.ok) {
    challengesMap.delete(challengeId);
    const sb = store.getSupabaseClient();
    if (sb) {
      Promise.resolve(sb.from('auth_otp_challenges').delete().eq('id', challengeId))
        .then(({ error }) => {
          if (error) console.warn('[OTP delete warning]', error.message);
        })
        .catch((err) => console.warn('[OTP delete error]', err instanceof Error ? err.message : String(err)));
    }
    return {
      ok: false,
      status: 502,
      error: 'otp_send_failed',
      message: mailRes.error,
    };
  }

  store.logAdminAction('auth.otp_requested', 'user', `OTP signup (${policy.digits} chiffres) émis pour ${verdict.canonicalEmail}`, verdict.normalizedEmail);

  return {
    ok: true,
    challengeId,
    otpLength: policy.digits,
    maxAttempts: policy.maxAttempts,
    expiresInSec: Math.floor(policy.ttlMs / 1000),
    resendCooldownSec: policy.resendCooldownBaseSec,
    maskedEmail: maskEmailAddress(verdict.normalizedEmail),
    provider: mailRes.provider,
    sandboxCode:
      isOtpSandboxAllowed(policy.allowSandboxInDev) && mailRes.provider === 'sandbox_simulation'
        ? mailRes.sandboxCode
        : undefined,
  };
}

export async function verifySignupOtp(params: {
  challengeId: string;
  code: string;
  lang?: Lang;
}): Promise<
  | {
      ok: true;
      token: string;
      actor: VerifiedActor;
      actorLocale: {
        countryCode: string;
        continent?: string;
        preferredCurrency: string;
        preferredLanguage: string;
      };
    }
  | { ok: false; status: number; error: string; message: string; remainingAttempts?: number }
> {
  const challenge = await loadOtpChallenge(params.challengeId);
  if (!challenge || challenge.purpose !== 'signup') {
    return {
      ok: false,
      status: 404,
      error: 'otp_challenge_not_found',
      message: params.lang === 'en' ? 'Verification session not found or expired.' : 'Session de vérification introuvable ou expirée.',
    };
  }
  const now = Date.now();
  if (challenge.usedAtMs) {
    return {
      ok: false,
      status: 409,
      error: 'otp_already_used',
      message: params.lang === 'en' ? 'This verification code has already been used.' : 'Ce code a déjà été utilisé.',
    };
  }
  if (challenge.lockedUntilMs && now < challenge.lockedUntilMs) {
    return {
      ok: false,
      status: 429,
      error: 'otp_locked',
      message: params.lang === 'en' ? 'Too many invalid attempts. Request a new code.' : 'Trop de tentatives invalides. Demandez un nouveau code.',
    };
  }
  if (now > challenge.expiresAtMs) {
    return {
      ok: false,
      status: 410,
      error: 'otp_expired',
      message: params.lang === 'en' ? 'This code has expired. Please resend a new one.' : 'Ce code a expiré. Demandez un nouveau code.',
    };
  }

  const policy = getLiveOtpPolicy();
  const expectedDigits = challenge.otpLength || policy.digits;
  const cleanCode = String(params.code || '').replace(/\D/g, '');
  if (cleanCode.length !== expectedDigits) {
    return {
      ok: false,
      status: 400,
      error: 'otp_invalid_format',
      message:
        params.lang === 'en'
          ? `Enter a valid ${expectedDigits}-digit code.`
          : `Saisissez un code valide à ${expectedDigits} chiffres.`,
    };
  }

  const expectedHmac = challenge.otpHmacHex;
  const suppliedHmac = computeOtpHmac({
    saltHex: challenge.saltHex,
    challengeId: challenge.id,
    emailCanonical: challenge.emailCanonical,
    purpose: challenge.purpose,
    code: cleanCode,
  });
  const a = Buffer.from(expectedHmac, 'hex');
  const b = Buffer.from(suppliedHmac, 'hex');
  const matches = a.length === b.length && crypto.timingSafeEqual(a, b);

  if (!matches) {
    challenge.attempts += 1;
    if (challenge.attempts >= challenge.maxAttempts) {
      challenge.lockedUntilMs = now + policy.lockoutMs;
    }
    await persistOtpChallengeToSupabase(challenge);
    store.logAdminAction(
      'auth.otp_failed',
      'user',
      `Échec OTP (${challenge.attempts}/${challenge.maxAttempts}) pour ${challenge.emailCanonical}`,
      challenge.emailRaw
    );
    return {
      ok: false,
      status: 401,
      error: challenge.attempts >= challenge.maxAttempts ? 'otp_max_attempts' : 'otp_invalid_code',
      message:
        challenge.attempts >= challenge.maxAttempts
          ? params.lang === 'en'
            ? 'Maximum attempts reached. Challenge locked.'
            : 'Nombre maximal d’essais atteint. Code verrouillé.'
          : params.lang === 'en'
            ? `Incorrect ${expectedDigits}-digit code.`
            : `Code à ${expectedDigits} chiffres incorrect.`,
      remainingAttempts: Math.max(0, challenge.maxAttempts - challenge.attempts),
    };
  }

  // Mark challenge as atomically consumed before creating any account
  const consumed = await tryConsumeOtpChallengeAtomic(challenge, now);
  if (!consumed) {
    return {
      ok: false,
      status: 409,
      error: 'otp_already_used',
      message: params.lang === 'en' ? 'This verification code has already been used.' : 'Ce code a déjà été utilisé.',
    };
  }

  // Provision real user in Supabase Auth Admin (when configured) + seo_memberships + managedUsers
  let finalUserId = `usr_${crypto.randomUUID().slice(0, 12)}`;
  let finalRole: ActorRole = 'viewer';
  const supabase = store.getSupabaseClient();

  if (supabase) {
    let createdAuthUserId: string | null = null;
    try {
      const tempRandomPwd = crypto.randomBytes(24).toString('base64url');
      const { data: created, error: createErr } = await supabase.auth.admin.createUser({
        email: challenge.emailRaw,
        password: tempRandomPwd,
        email_confirm: true,
        user_metadata: {
          full_name: challenge.pendingPayload?.fullName || '',
          country_code:
            challenge.pendingPayload?.countryCode ||
            guessCountryFromTimezone(store.getGeneralSettings().timezone) ||
            'BJ',
          otp_verified: true,
        },
      });
      if (createErr) {
        const msg = String(createErr.message || '').toLowerCase();
        if (msg.includes('already') || msg.includes('exists') || msg.includes('registered')) {
          return {
            ok: false,
            status: 409,
            error: 'email_already_registered',
            message:
              params.lang === 'en'
                ? 'An account with this email already exists. Please sign in.'
                : 'Un compte existe déjà avec cette adresse e-mail. Connectez-vous.',
          };
        }
        return {
          ok: false,
          status: 503,
          error: 'auth_provisioning_failed',
          message:
            params.lang === 'en'
              ? 'Unable to create your account right now. Please try again.'
              : 'Impossible de créer votre compte pour le moment. Veuillez réessayer.',
        };
      } else if (created?.user?.id) {
        createdAuthUserId = created.user.id;
        const memberActor = await ensureUserMembership(createdAuthUserId, challenge.emailRaw);
        finalUserId = createdAuthUserId;
        finalRole = memberActor.role;
      }
    } catch (err) {
      console.warn('[OTP signup membership sync error]', err instanceof Error ? err.message : err);
      if (createdAuthUserId) {
        try {
          await supabase.auth.admin.deleteUser(createdAuthUserId);
        } catch {
          // Best-effort cleanup to prevent orphaned Supabase Auth user without seo_memberships
        }
      }
      return {
        ok: false,
        status: 503,
        error: 'membership_provisioning_failed',
        message:
          params.lang === 'en'
            ? 'Account setup failed temporarily. Please request a new code and try again.'
            : 'Initialisation du compte temporairement indisponible. Demandez un nouveau code et réessayez.',
      };
    }
  }

  const requestedRole: SignupRoleChoice =
    challenge.pendingPayload?.requestedRole === 'agency' ? 'agency' : 'user';
  const configuredDefaultRole = store.getGeneralSettings().defaultNewUserRole;
  const fallbackUserRole: ActorRole =
    configuredDefaultRole === 'analyst' || configuredDefaultRole === 'viewer' || configuredDefaultRole === 'editor'
      ? configuredDefaultRole
      : 'viewer';
  const assignedRole: ActorRole =
    finalRole === 'owner' || finalRole === 'admin'
      ? finalRole
      : requestedRole === 'agency'
        ? 'agency'
        : supabase
          ? finalRole
          : fallbackUserRole;

  const agencyAutoApprove = store.getGeneralSettings().agencyAutoApprove !== false;
  const userStatus = requestedRole === 'agency' && !agencyAutoApprove ? 'invited' : 'active';
  const defaultRolePerms = store.getGeneralSettings().defaultRolePermissions?.[assignedRole];

  const defaultCountry =
    getCountryByCode(guessCountryFromTimezone(store.getGeneralSettings().timezone)) || getCountryByCode('BJ');
  const countryMeta = getCountryByCode(challenge.pendingPayload?.countryCode) || defaultCountry;
  const resolvedCountryCode =
    countryMeta?.code || (challenge.pendingPayload?.countryCode || defaultCountry?.code || 'BJ').slice(0, 2).toUpperCase();
  const rawCur = (challenge.pendingPayload?.preferredCurrency || '').trim().toUpperCase().slice(0, 6);
  const resolvedCurrency =
    WORLD_CURRENCIES.find((c) => c.code === rawCur)?.code ||
    countryMeta?.currency ||
    store.getGeneralSettings().currency ||
    'XOF';

  const createdAt = new Date().toISOString();
  const managedUser: ManagedUserRecord = {
    id: finalUserId,
    email: challenge.emailRaw,
    fullName: challenge.pendingPayload?.fullName || challenge.emailRaw.split('@')[0],
    role: assignedRole,
    status: userStatus,
    planCode: 'free',
    continent: countryMeta?.continent,
    countryCode: resolvedCountryCode,
    preferredLanguage: params.lang || 'fr',
    preferredCurrency: resolvedCurrency,
    localeExplicit: challenge.pendingPayload?.localeExplicit,
    company: requestedRole === 'agency' ? (challenge.pendingPayload?.agencyName || challenge.pendingPayload?.fullName) : undefined,
    signupOriginRole: requestedRole,
    businessActivity: challenge.pendingPayload?.businessActivity,
    firstSiteUrl: challenge.pendingPayload?.firstSiteUrl,
    agencyName: challenge.pendingPayload?.agencyName,
    agencyClientRange: challenge.pendingPayload?.agencyClientRange,
    agencyWebsite: challenge.pendingPayload?.agencyWebsite,
    permissions: defaultRolePerms ? { ...defaultRolePerms } : undefined,
    sitesCount: 0,
    emailVerified: true,
    createdAt,
    lastLoginAt: createdAt,
    twoFactorEnabled: false,
    notes: `Vérifié OTP ${challenge.otpLength || 6} chiffres · Profil ${requestedRole === 'agency' ? 'Agence' : 'Utilisateur'} (${new Date().toISOString()})`,
  };
  store.upsertRegisteredManagedUser(managedUser, challenge.pendingPayload?.passwordScryptHash, 'email');

  if (requestedRole === 'agency') {
    store.updateAgencyProfile(
      {
        agencyName: challenge.pendingPayload?.agencyName || `${managedUser.fullName} Studio`,
        contactEmail: challenge.emailRaw,
        defaultCurrency: resolvedCurrency,
      },
      challenge.emailRaw
    );
  }

  store.logAdminAction(
    'auth.signup_verified',
    'user',
    `Inscription vérifiée par OTP (${requestedRole}) : ${challenge.emailRaw}`,
    challenge.emailRaw
  );

  const actor: VerifiedActor = {
    authenticated: true,
    userId: finalUserId,
    email: challenge.emailRaw,
    role: assignedRole,
    organizationId: DEFAULT_ORG_UUID,
    source: 'supabase_auth',
  };
  const token = createSignedUserSessionToken(actor);
  return {
    ok: true,
    token,
    actor,
    actorLocale: {
      countryCode: resolvedCountryCode,
      continent: countryMeta?.continent,
      preferredCurrency: resolvedCurrency,
      preferredLanguage: params.lang || 'fr',
    },
  };
}

export async function requestPasswordResetOtp(params: {
  email: string;
  lang?: Lang;
  ip: string;
  userAgent: string;
}): Promise<
  | {
      ok: true;
      challengeId: string;
      otpLength: number;
      maxAttempts: number;
      expiresInSec: number;
      resendCooldownSec: number;
      maskedEmail: string;
      provider?: string;
      sandboxCode?: string;
    }
  | { ok: false; status: number; error: string; message: string }
> {
  const verdict = await validateEmailSecurity(params.email, {
    checkMx: true,
    allowRoleAddress: true,
    extraBlockedDomains: store.getBlockedEmailDomains(),
  });
  if (!verdict.valid) {
    return {
      ok: false,
      status: 400,
      error: verdict.code,
      message: params.lang === 'en' ? verdict.messageEn : verdict.messageFr,
    };
  }
  const policy = getLiveOtpPolicy();
  const mailerStatus = getEmailProviderStatus();
  if (!mailerStatus.configured && !isOtpSandboxAllowed(policy.allowSandboxInDev)) {
    return {
      ok: false,
      status: 503,
      error: 'email_delivery_not_configured',
      message:
        params.lang === 'en'
          ? 'Email code delivery is temporarily unavailable. Please try again later.'
          : 'L’envoi du code par e-mail est momentanément indisponible. Réessayez plus tard.',
    };
  }

  const user = store
    .getManagedUsers()
    .find(
      (u) =>
        u.email.toLowerCase() === verdict.normalizedEmail ||
        normalizeCanonicalEmail(u.email).canonical === verdict.canonicalEmail
    );

  const challengeId = `otp_${crypto.randomUUID()}`;
  const saltHex = crypto.randomBytes(16).toString('hex');
  const otpCode = generateOtpCsprng(policy.digits);
  const otpHmacHex = computeOtpHmac({
    saltHex,
    challengeId,
    emailCanonical: verdict.canonicalEmail,
    purpose: 'password_reset',
    code: otpCode,
  });

  const now = Date.now();
  const isDeliverableUser = Boolean(user && user.status !== 'suspended');
  const record: OtpChallengeRecord = {
    id: challengeId,
    emailCanonical: verdict.canonicalEmail,
    emailRaw: user?.email || verdict.normalizedEmail,
    purpose: 'password_reset',
    saltHex,
    otpHmacHex,
    otpLength: policy.digits,
    isSyntheticDummy: !isDeliverableUser,
    ipHash: sha256Hex(params.ip),
    userAgentHash: sha256Hex(params.userAgent),
    attempts: 0,
    maxAttempts: policy.maxAttempts,
    resendCount: 0,
    lastSentAtMs: now,
    expiresAtMs: now + policy.ttlMs,
    createdAtMs: now,
  };
  challengesMap.set(challengeId, record);
  await persistOtpChallengeToSupabase(record);

  let resetMailRes: { ok: true; provider: string; sandboxCode?: string } | { ok: false; error: string } | null = null;
  if (isDeliverableUser && user) {
    resetMailRes = await sendOtpEmail({
      to: user.email,
      code: otpCode,
      purpose: 'password_reset',
      lang: params.lang || 'fr',
      brandName: store.getSiteIdentity().siteName || 'Genuis SEO',
      expiresMinutes: policy.ttlMinutes,
      allowSandboxInDev: policy.allowSandboxInDev,
    });
    if (!resetMailRes.ok) {
      challengesMap.delete(challengeId);
      const sb = store.getSupabaseClient();
      if (sb) {
        Promise.resolve(sb.from('auth_otp_challenges').delete().eq('id', challengeId))
          .then(({ error }) => {
            if (error) console.warn('[OTP delete warning]', error.message);
          })
          .catch((err) => console.warn('[OTP delete error]', err instanceof Error ? err.message : String(err)));
      }
      return {
        ok: false,
        status: 502,
        error: 'otp_send_failed',
        message: resetMailRes.error,
      };
    }
  }

  return {
    ok: true,
    challengeId,
    otpLength: policy.digits,
    maxAttempts: policy.maxAttempts,
    expiresInSec: Math.floor(policy.ttlMs / 1000),
    resendCooldownSec: policy.resendCooldownBaseSec,
    maskedEmail: maskEmailAddress(verdict.normalizedEmail),
    provider: resetMailRes?.provider || (isOtpSandboxAllowed(policy.allowSandboxInDev) ? 'sandbox_simulation' : 'mailer'),
    // Sandbox codes are strictly disabled in production (isOtpSandboxAllowed returns false in prod).
    sandboxCode:
      isOtpSandboxAllowed(policy.allowSandboxInDev) &&
      resetMailRes?.provider === 'sandbox_simulation' &&
      !record.isSyntheticDummy
        ? resetMailRes.sandboxCode
        : undefined,
  };
}

export async function confirmPasswordResetOtp(params: {
  challengeId: string;
  code: string;
  newPassword: string;
  lang?: Lang;
}): Promise<{ ok: true } | { ok: false; status: number; error: string; message: string }> {
  const challenge = await loadOtpChallenge(params.challengeId);
  if (!challenge || challenge.purpose !== 'password_reset') {
    return { ok: false, status: 404, error: 'otp_challenge_not_found', message: 'Session expirée ou introuvable.' };
  }
  const now = Date.now();
  if (challenge.usedAtMs) {
    return {
      ok: false,
      status: 410,
      error: 'otp_already_used',
      message: params.lang === 'en' ? 'This verification code has already been used.' : 'Ce code a déjà été utilisé.',
    };
  }
  if (now > challenge.expiresAtMs) {
    return {
      ok: false,
      status: 410,
      error: 'otp_expired',
      message: params.lang === 'en' ? 'This verification code has expired.' : 'Ce code de vérification a expiré.',
    };
  }
  if (challenge.lockedUntilMs && now < challenge.lockedUntilMs) {
    return {
      ok: false,
      status: 423,
      error: 'otp_locked',
      message:
        params.lang === 'en'
          ? 'Too many incorrect attempts. Please try again later.'
          : 'Trop de tentatives incorrectes. Réessayez plus tard.',
    };
  }
  const policy = getLiveOtpPolicy();
  const pwdCheck = validatePasswordStrength(params.newPassword, challenge.emailRaw, policy.passwordPolicy);
  if (!pwdCheck.valid) {
    return {
      ok: false,
      status: 400,
      error: 'weak_password',
      message: (params.lang === 'en' ? pwdCheck.reasonEn : pwdCheck.reasonFr) || 'Mot de passe trop faible.',
    };
  }

  const expectedDigits = challenge.otpLength || policy.digits;
  const cleanCode = String(params.code || '').replace(/\D/g, '');
  const expected = Buffer.from(challenge.otpHmacHex, 'hex');
  const supplied = Buffer.from(
    computeOtpHmac({
      saltHex: challenge.saltHex,
      challengeId: challenge.id,
      emailCanonical: challenge.emailCanonical,
      purpose: 'password_reset',
      code: cleanCode,
    }),
    'hex'
  );
  if (cleanCode.length !== expectedDigits || expected.length !== supplied.length || !crypto.timingSafeEqual(expected, supplied)) {
    challenge.attempts += 1;
    if (challenge.attempts >= challenge.maxAttempts) challenge.lockedUntilMs = now + policy.lockoutMs;
    await persistOtpChallengeToSupabase(challenge);
    return {
      ok: false,
      status: 401,
      error: 'otp_invalid_code',
      message:
        params.lang === 'en'
          ? `Incorrect ${expectedDigits}-digit code.`
          : `Code à ${expectedDigits} chiffres incorrect.`,
    };
  }

  const user = store
    .getManagedUsers()
    .find(
      (u) =>
        u.email.toLowerCase() === challenge.emailRaw.toLowerCase() ||
        normalizeCanonicalEmail(u.email).canonical === challenge.emailCanonical
    );
  if (!user) {
    return { ok: false, status: 404, error: 'account_not_found', message: 'Aucun compte associé.' };
  }

  const consumed = await tryConsumeOtpChallengeAtomic(challenge, now);
  if (!consumed) {
    return { ok: false, status: 409, error: 'otp_already_used', message: 'Ce code a déjà été utilisé.' };
  }

  const newHash = await hashPasswordWithSaltAsync(params.newPassword);
  store.setUserPasswordHash(user.id, newHash);
  store.updateManagedUser(
    user.id,
    {
      forcePasswordReset: false,
      accountLocked: false,
      lastPasswordResetAt: new Date(now).toISOString(),
    } as Partial<ManagedUserRecord>,
    user.email
  );

  const supabase = store.getSupabaseClient();
  if (supabase && /^[0-9a-f-]{36}$/i.test(user.id)) {
    try {
      await supabase.auth.admin.updateUserById(user.id, { password: params.newPassword });
    } catch {
      // Scrypt local credential updated regardless
    }
  }
  store.logAdminAction('auth.password_reset', 'user', `Mot de passe réinitialisé via OTP pour ${user.email}`, user.email);
  return { ok: true };
}

export async function resendOtpChallenge(params: {
  challengeId: string;
  lang?: Lang;
  expectedPurpose?: OtpPurpose;
  allowedPurposes?: OtpPurpose[];
  boundActorUserId?: string;
}): Promise<
  | { ok: true; expiresInSec: number; resendCooldownSec: number; otpLength: number; sandboxCode?: string }
  | { ok: false; status: number; error: string; message: string; retryAfterSec?: number }
> {
  const challenge = await loadOtpChallenge(params.challengeId);
  if (!challenge || challenge.usedAtMs) {
    return { ok: false, status: 404, error: 'otp_challenge_not_found', message: 'Défi introuvable ou déjà validé.' };
  }
  if (params.expectedPurpose && challenge.purpose !== params.expectedPurpose) {
    return { ok: false, status: 403, error: 'otp_purpose_mismatch', message: 'Défi invalide pour cette opération.' };
  }
  if (params.allowedPurposes && !params.allowedPurposes.includes(challenge.purpose)) {
    return { ok: false, status: 403, error: 'otp_purpose_forbidden', message: 'Renvoi non autorisé depuis ce point d’entrée.' };
  }
  if (params.boundActorUserId && challenge.boundActorUserId !== params.boundActorUserId) {
    return { ok: false, status: 403, error: 'otp_actor_mismatch', message: 'Défi associé à une autre session.' };
  }
  const policy = getLiveOtpPolicy();
  const now = Date.now();
  if (challenge.lockedUntilMs && now < challenge.lockedUntilMs) {
    return {
      ok: false,
      status: 429,
      error: 'otp_locked',
      message: params.lang === 'en' ? 'Too many invalid attempts. Request a new challenge.' : 'Trop de tentatives invalides. Recommencez une nouvelle demande.',
    };
  }
  if (challenge.resendCount >= policy.maxResends) {
    return {
      ok: false,
      status: 429,
      error: 'otp_resend_limit',
      message: params.lang === 'en' ? 'Resend limit reached. Start again.' : 'Limite de renvoi atteinte. Recommencez.',
    };
  }

  const cooldownSec = policy.resendCooldownBaseSec * Math.pow(2, challenge.resendCount);
  const elapsedSec = Math.floor((now - challenge.lastSentAtMs) / 1000);
  if (elapsedSec < cooldownSec) {
    const retryAfterSec = cooldownSec - elapsedSec;
    return {
      ok: false,
      status: 429,
      error: 'otp_cooldown',
      message:
        params.lang === 'en'
          ? `Please wait ${retryAfterSec}s before requesting a new code.`
          : `Patientez ${retryAfterSec}s avant de renvoyer un code.`,
      retryAfterSec,
    };
  }

  // Prevent arbitrary email bombing on synthetic dummy password_reset challenges while preserving anti-enumeration
  if (challenge.isSyntheticDummy) {
    challenge.resendCount += 1;
    challenge.lastSentAtMs = now;
    challenge.expiresAtMs = now + policy.ttlMs;
    await persistOtpChallengeToSupabase(challenge);
    return {
      ok: true,
      expiresInSec: Math.floor(policy.ttlMs / 1000),
      resendCooldownSec: policy.resendCooldownBaseSec * Math.pow(2, challenge.resendCount),
      otpLength: policy.digits,
    };
  }

  const newSalt = crypto.randomBytes(16).toString('hex');
  const newCode = generateOtpCsprng(policy.digits);
  const newOtpHmac = computeOtpHmac({
    saltHex: newSalt,
    challengeId: challenge.id,
    emailCanonical: challenge.emailCanonical,
    purpose: challenge.purpose,
    code: newCode,
  });

  const isTestDomainDestination = /\.(test|local|localhost|internal)$/i.test(
    challenge.emailRaw.trim().toLowerCase().split('@')[1] || ''
  );
  const mailRes =
    isTestDomainDestination && isOtpSandboxAllowed(policy.allowSandboxInDev)
      ? ({ ok: true, provider: 'sandbox_simulation', sandboxCode: newCode } as const)
      : await sendOtpEmail({
          to: challenge.emailRaw,
          code: newCode,
          purpose: challenge.purpose,
          lang: params.lang || 'fr',
          brandName: store.getSiteIdentity().siteName || 'Genuis SEO',
          expiresMinutes: policy.ttlMinutes,
          allowSandboxInDev: policy.allowSandboxInDev,
        });
  if (!mailRes.ok) {
    return { ok: false, status: 502, error: 'otp_send_failed', message: mailRes.error };
  }

  challenge.saltHex = newSalt;
  challenge.otpLength = policy.digits;
  challenge.otpHmacHex = newOtpHmac;
  challenge.resendCount += 1;
  challenge.maxAttempts = policy.maxAttempts;
  challenge.lastSentAtMs = now;
  challenge.expiresAtMs = now + policy.ttlMs;
  await persistOtpChallengeToSupabase(challenge);
  return {
    ok: true,
    expiresInSec: Math.floor(policy.ttlMs / 1000),
    resendCooldownSec: policy.resendCooldownBaseSec * Math.pow(2, challenge.resendCount),
    otpLength: policy.digits,
    sandboxCode:
      isOtpSandboxAllowed(policy.allowSandboxInDev) && mailRes.provider === 'sandbox_simulation'
        ? mailRes.sandboxCode
        : undefined,
  };
}

// ============================================================================
// Admin Servers & Env Vault — Step-Up Password + Email OTP Protection
// ============================================================================

export function getAdminVaultPasscodeSource(): 'env' | 'vault' | 'none' {
  if (String(process.env.ADMIN_SERVERS_PASSCODE || '').trim().length > 0) return 'env';
  if (store.getAdminVaultPasscodeHash()) return 'vault';
  return 'none';
}

export async function verifyAdminVaultPasscode(
  candidatePassword: string
): Promise<{ ok: boolean; source: 'env' | 'vault' | 'none' }> {
  const envPass = String(process.env.ADMIN_SERVERS_PASSCODE || '').trim();
  const cleanCandidate = String(candidatePassword || '');
  if (!cleanCandidate) return { ok: false, source: getAdminVaultPasscodeSource() };

  // Env passcode ALWAYS takes priority over claimed vault fallback hash
  if (envPass) {
    const a = crypto.createHash('sha256').update(cleanCandidate).digest();
    const b = crypto.createHash('sha256').update(envPass).digest();
    return { ok: crypto.timingSafeEqual(a, b), source: 'env' };
  }
  const vaultHash = store.getAdminVaultPasscodeHash();
  if (vaultHash) {
    return { ok: await verifyPasswordAgainstHashAsync(cleanCandidate, vaultHash), source: 'vault' };
  }
  return { ok: false, source: 'none' };
}

export function createAdminVaultUnlockToken(actor: { userId: string; email: string }): {
  token: string;
  expiresAtMs: number;
  expiresAtIso: string;
} {
  const policy = store.getSecurityPolicy();
  const ttlMs = Math.max(5, Math.min(120, Math.floor(policy.serversUnlockTtlMinutes))) * 60_000;
  const expiresAtMs = Date.now() + ttlMs;
  const payload = Buffer.from(
    JSON.stringify({
      p: 'admin_servers_unlock',
      u: actor.userId,
      e: actor.email.toLowerCase(),
      ep: store.getAdminVaultEpoch(),
      iat: Date.now(),
      exp: expiresAtMs,
    }),
    'utf8'
  ).toString('base64url');
  const sig = crypto.createHmac('sha256', getOtpMasterSecret()).update(`vault:${payload}`).digest('base64url');
  return {
    token: `${ADMIN_VAULT_TOKEN_PREFIX}${payload}.${sig}`,
    expiresAtMs,
    expiresAtIso: new Date(expiresAtMs).toISOString(),
  };
}

export function verifyAdminVaultUnlockToken(
  token: string | undefined | null,
  actor: { userId: string; email: string }
): { valid: boolean; expiresAtMs?: number; expiresAtIso?: string } {
  if (!token || !token.startsWith(ADMIN_VAULT_TOKEN_PREFIX)) return { valid: false };
  const rest = token.slice(ADMIN_VAULT_TOKEN_PREFIX.length);
  const dot = rest.indexOf('.');
  if (dot <= 0) return { valid: false };
  const payload = rest.slice(0, dot);
  const sig = rest.slice(dot + 1);
  const expectedSig = crypto.createHmac('sha256', getOtpMasterSecret()).update(`vault:${payload}`).digest('base64url');
  const a = Buffer.from(sig);
  const b = Buffer.from(expectedSig);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return { valid: false };
  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
      p?: string;
      u?: string;
      e?: string;
      ep?: number;
      exp?: number;
    };
    if (parsed.p !== 'admin_servers_unlock') return { valid: false };
    if (!parsed.exp || Date.now() > parsed.exp) return { valid: false };
    if (parsed.u !== actor.userId || String(parsed.e || '').toLowerCase() !== actor.email.toLowerCase()) {
      return { valid: false };
    }
    if (Number(parsed.ep || 0) !== store.getAdminVaultEpoch()) return { valid: false };
    return { valid: true, expiresAtMs: parsed.exp, expiresAtIso: new Date(parsed.exp).toISOString() };
  } catch {
    return { valid: false };
  }
}

export async function requestAdminVaultOtp(params: {
  actorUserId: string;
  targetEmail: string;
  lang?: Lang;
  ip: string;
  userAgent: string;
  purpose?: 'admin_servers_unlock' | 'admin_security_test';
}): Promise<
  | {
      ok: true;
      challengeId: string;
      otpLength: number;
      expiresInSec: number;
      resendCooldownSec: number;
      maskedEmail: string;
      provider: string;
      sandboxCode?: string;
    }
  | { ok: false; status: number; error: string; message: string }
> {
  purgeExpiredChallenges();
  const policy = getLiveOtpPolicy();
  const purpose = params.purpose || 'admin_servers_unlock';
  const emailInfo = normalizeCanonicalEmail(params.targetEmail);
  if (!emailInfo.domain) {
    return {
      ok: false,
      status: 400,
      error: 'invalid_target_email',
      message: params.lang === 'en' ? 'Invalid OTP destination email.' : 'Adresse e-mail de destination OTP invalide.',
    };
  }

  const mailerStatus = getEmailProviderStatus();
  if (!mailerStatus.configured && !isOtpSandboxAllowed(policy.allowSandboxInDev)) {
    return {
      ok: false,
      status: 503,
      error: 'email_delivery_not_configured',
      message:
        params.lang === 'en'
          ? 'Email delivery is not configured on the server (set RESEND_API_KEY, BREVO_API_KEY or SMTP_*).'
          : 'Aucun fournisseur e-mail n’est configuré sur le serveur (définissez RESEND_API_KEY, BREVO_API_KEY ou SMTP_*).',
    };
  }

  const challengeId = `otp_${crypto.randomUUID()}`;
  const saltHex = crypto.randomBytes(16).toString('hex');
  const otpCode = generateOtpCsprng(policy.digits);
  const otpHmacHex = computeOtpHmac({
    saltHex,
    challengeId,
    emailCanonical: emailInfo.canonical,
    purpose,
    code: otpCode,
  });

  const now = Date.now();
  const record: OtpChallengeRecord = {
    id: challengeId,
    emailCanonical: emailInfo.canonical,
    emailRaw: emailInfo.normalized,
    purpose,
    saltHex,
    otpHmacHex,
    otpLength: policy.digits,
    boundActorUserId: params.actorUserId,
    ipHash: sha256Hex(params.ip),
    userAgentHash: sha256Hex(params.userAgent),
    attempts: 0,
    maxAttempts: policy.maxAttempts,
    resendCount: 0,
    lastSentAtMs: now,
    expiresAtMs: now + policy.ttlMs,
    createdAtMs: now,
  };

  challengesMap.set(challengeId, record);
  await persistOtpChallengeToSupabase(record);

  const mailRes = await sendOtpEmail({
    to: emailInfo.normalized,
    code: otpCode,
    purpose,
    lang: params.lang || 'fr',
    brandName: store.getSiteIdentity().siteName || 'Genuis SEO',
    expiresMinutes: policy.ttlMinutes,
    allowSandboxInDev: policy.allowSandboxInDev,
  });

  if (!mailRes.ok) {
    challengesMap.delete(challengeId);
    const sb = store.getSupabaseClient();
    if (sb) {
      Promise.resolve(sb.from('auth_otp_challenges').delete().eq('id', challengeId))
        .then(({ error }) => {
          if (error) console.warn('[OTP delete warning]', error.message);
        })
        .catch((err) => console.warn('[OTP delete error]', err instanceof Error ? err.message : String(err)));
    }
    return {
      ok: false,
      status: 502,
      error: 'otp_send_failed',
      message: mailRes.error,
    };
  }

  store.logAdminAction(
    purpose === 'admin_security_test' ? 'security.test_otp_sent' : 'security.vault_otp_sent',
    'security',
    `OTP ${purpose} (${policy.digits} chiffres) envoyé vers ${maskEmailAddress(emailInfo.normalized)}`,
    emailInfo.normalized
  );

  return {
    ok: true,
    challengeId,
    otpLength: policy.digits,
    expiresInSec: Math.floor(policy.ttlMs / 1000),
    resendCooldownSec: policy.resendCooldownBaseSec,
    maskedEmail: maskEmailAddress(emailInfo.normalized),
    provider: mailRes.provider,
    sandboxCode:
      isOtpSandboxAllowed(policy.allowSandboxInDev) && mailRes.provider === 'sandbox_simulation'
        ? mailRes.sandboxCode
        : undefined,
  };
}

export async function verifyAdminVaultOtp(params: {
  challengeId: string;
  code: string;
  actor: { userId: string; email: string };
  lang?: Lang;
}): Promise<
  | { ok: true; token: string; expiresAtIso: string; expiresAtMs: number }
  | { ok: false; status: number; error: string; message: string; remainingAttempts?: number }
> {
  const challenge = await loadOtpChallenge(params.challengeId);
  if (!challenge || challenge.purpose !== 'admin_servers_unlock') {
    return {
      ok: false,
      status: 404,
      error: 'otp_challenge_not_found',
      message: params.lang === 'en' ? 'Verification challenge not found or expired.' : 'Session de vérification introuvable ou expirée.',
    };
  }
  if (challenge.boundActorUserId && challenge.boundActorUserId !== params.actor.userId) {
    return {
      ok: false,
      status: 403,
      error: 'otp_actor_mismatch',
      message: params.lang === 'en' ? 'Challenge bound to a different session.' : 'Ce défi appartient à une autre session.',
    };
  }
  const now = Date.now();
  if (challenge.usedAtMs) {
    return {
      ok: false,
      status: 409,
      error: 'otp_already_used',
      message: params.lang === 'en' ? 'Code already used.' : 'Ce code a déjà été utilisé.',
    };
  }
  if (challenge.lockedUntilMs && now < challenge.lockedUntilMs) {
    return {
      ok: false,
      status: 429,
      error: 'otp_locked',
      message: params.lang === 'en' ? 'Too many invalid attempts. Request a new code.' : 'Trop de tentatives invalides. Recommencez.',
    };
  }
  if (now > challenge.expiresAtMs) {
    return {
      ok: false,
      status: 410,
      error: 'otp_expired',
      message: params.lang === 'en' ? 'Code expired. Request a new one.' : 'Ce code a expiré. Demandez un nouveau code.',
    };
  }

  const policy = getLiveOtpPolicy();
  const expectedDigits = challenge.otpLength || policy.digits;
  const cleanCode = String(params.code || '').replace(/\D/g, '');
  if (cleanCode.length !== expectedDigits) {
    return {
      ok: false,
      status: 400,
      error: 'otp_invalid_format',
      message:
        params.lang === 'en'
          ? `Enter a valid ${expectedDigits}-digit code.`
          : `Saisissez un code valide à ${expectedDigits} chiffres.`,
    };
  }

  const expected = Buffer.from(challenge.otpHmacHex, 'hex');
  const supplied = Buffer.from(
    computeOtpHmac({
      saltHex: challenge.saltHex,
      challengeId: challenge.id,
      emailCanonical: challenge.emailCanonical,
      purpose: challenge.purpose,
      code: cleanCode,
    }),
    'hex'
  );
  if (expected.length !== supplied.length || !crypto.timingSafeEqual(expected, supplied)) {
    challenge.attempts += 1;
    if (challenge.attempts >= challenge.maxAttempts) {
      challenge.lockedUntilMs = now + policy.lockoutMs;
    }
    await persistOtpChallengeToSupabase(challenge);
    store.logAdminAction(
      'security.vault_otp_failed',
      'security',
      `Échec OTP coffre Serveurs (${challenge.attempts}/${challenge.maxAttempts})`,
      params.actor.email
    );
    return {
      ok: false,
      status: 401,
      error: challenge.attempts >= challenge.maxAttempts ? 'otp_max_attempts' : 'otp_invalid_code',
      message:
        challenge.attempts >= challenge.maxAttempts
          ? params.lang === 'en'
            ? 'Maximum attempts reached. Challenge locked.'
            : 'Nombre maximal d’essais atteint. Code verrouillé.'
          : params.lang === 'en'
            ? `Incorrect ${expectedDigits}-digit code.`
            : `Code à ${expectedDigits} chiffres incorrect.`,
      remainingAttempts: Math.max(0, challenge.maxAttempts - challenge.attempts),
    };
  }

  const consumed = await tryConsumeOtpChallengeAtomic(challenge, now);
  if (!consumed) {
    return {
      ok: false,
      status: 409,
      error: 'otp_already_used',
      message: params.lang === 'en' ? 'Code already used.' : 'Ce code a déjà été utilisé.',
    };
  }
  const unlock = createAdminVaultUnlockToken(params.actor);
  store.logAdminAction('security.vault_unlocked', 'security', 'Section Serveurs & Variables déverrouillée (Mot de passe + OTP)', params.actor.email);
  return { ok: true, token: unlock.token, expiresAtIso: unlock.expiresAtIso, expiresAtMs: unlock.expiresAtMs };
}

export async function requestProfilePasswordChangeOtp(params: {
  actor: { userId: string; email: string; role: ActorRole; source: VerifiedActor['source'] };
  destinationEmail?: string;
  lang?: Lang;
  ip: string;
  userAgent: string;
}): Promise<
  | {
      ok: true;
      challengeId: string;
      otpLength: number;
      maxAttempts: number;
      expiresInSec: number;
      resendCooldownSec: number;
      maskedEmail: string;
      provider: string;
      sandboxCode?: string;
    }
  | { ok: false; status: number; error: string; message: string }
> {
  purgeExpiredChallenges();
  if (params.actor.source === 'geniis_sso') {
    return {
      ok: false,
      status: 403,
      error: 'sso_password_change_forbidden',
      message:
        params.lang === 'en'
          ? 'Password changes are disabled for embedded SSO sessions.'
          : 'La modification du mot de passe est désactivée pour les sessions SSO embarquées.',
    };
  }
  const policy = getLiveOtpPolicy();
  const actorEmailClean = String(params.actor.email || '').trim().toLowerCase();
  const actorDomain = actorEmailClean.split('@')[1] || '';
  const isSyntheticTestEmail = /\.(test|local|localhost|internal)$/i.test(actorDomain) || !actorDomain.includes('.');

  let targetEmail = actorEmailClean;
  let useSandboxForSyntheticTest = false;

  if (isSyntheticTestEmail) {
    const requestedDest = String(params.destinationEmail || '').trim();
    const adminOverride =
      params.actor.role === 'admin' || params.actor.role === 'owner'
        ? String(store.getSecurityPolicy().serversOtpEmailOverride || '').trim()
        : '';
    const candidate = requestedDest || adminOverride;
    if (candidate) {
      const verdict = await validateEmailSecurity(candidate, {
        checkMx: true,
      });
      if (!verdict.valid) {
        return {
          ok: false,
          status: 400,
          error: verdict.code || 'invalid_target_email',
          message:
            (params.lang === 'en' ? verdict.messageEn : verdict.messageFr) ||
            (params.lang === 'en' ? 'Invalid OTP destination email.' : 'Adresse e-mail de réception OTP invalide.'),
        };
      }
      targetEmail = verdict.normalizedEmail;
    } else if (isOtpSandboxAllowed(policy.allowSandboxInDev)) {
      targetEmail = actorEmailClean;
      useSandboxForSyntheticTest = true;
    } else {
      return {
        ok: false,
        status: 400,
        error: 'otp_destination_email_required',
        message:
          params.lang === 'en'
            ? 'Enter a valid real email address to receive your OTP code.'
            : 'Renseignez une adresse e-mail réelle valide pour recevoir votre code OTP.',
      };
    }
  } else {
    const verdict = await validateEmailSecurity(actorEmailClean, {
      checkMx: false,
    });
    if (!verdict.valid) {
      return {
        ok: false,
        status: 400,
        error: 'invalid_target_email',
        message:
          params.lang === 'en'
            ? 'Account email cannot receive an OTP verification code.'
            : 'L’adresse e-mail du compte ne peut pas recevoir de code OTP.',
      };
    }
    targetEmail = verdict.normalizedEmail;
  }

  const mailerStatus = getEmailProviderStatus();
  if (!useSandboxForSyntheticTest && !mailerStatus.configured && !isOtpSandboxAllowed(policy.allowSandboxInDev)) {
    return {
      ok: false,
      status: 503,
      error: 'email_delivery_not_configured',
      message:
        params.lang === 'en'
          ? 'Email code delivery is temporarily unavailable. Please try again later.'
          : 'L’envoi du code par e-mail est momentanément indisponible. Réessayez plus tard.',
    };
  }

  const emailInfo = normalizeCanonicalEmail(targetEmail);
  const challengeId = `otp_${crypto.randomUUID()}`;
  const saltHex = crypto.randomBytes(16).toString('hex');
  const otpCode = generateOtpCsprng(policy.digits);
  const otpHmacHex = computeOtpHmac({
    saltHex,
    challengeId,
    emailCanonical: emailInfo.canonical,
    purpose: 'profile_password_change',
    code: otpCode,
  });

  const now = Date.now();
  const record: OtpChallengeRecord = {
    id: challengeId,
    emailCanonical: emailInfo.canonical,
    emailRaw: emailInfo.normalized,
    purpose: 'profile_password_change',
    saltHex,
    otpHmacHex,
    otpLength: policy.digits,
    boundActorUserId: params.actor.userId,
    ipHash: sha256Hex(params.ip),
    userAgentHash: sha256Hex(params.userAgent),
    attempts: 0,
    maxAttempts: policy.maxAttempts,
    resendCount: 0,
    lastSentAtMs: now,
    expiresAtMs: now + policy.ttlMs,
    createdAtMs: now,
  };
  challengesMap.set(challengeId, record);
  await persistOtpChallengeToSupabase(record);

  const mailRes = useSandboxForSyntheticTest
    ? ({ ok: true, provider: 'sandbox_simulation', sandboxCode: otpCode } as const)
    : await sendOtpEmail({
        to: emailInfo.normalized,
        code: otpCode,
        purpose: 'profile_password_change',
        lang: params.lang || 'fr',
        brandName: store.getSiteIdentity().siteName || 'Genuis SEO',
        expiresMinutes: policy.ttlMinutes,
        allowSandboxInDev: policy.allowSandboxInDev,
      });

  if (!mailRes.ok) {
    challengesMap.delete(challengeId);
    const sb = store.getSupabaseClient();
    if (sb) {
      Promise.resolve(sb.from('auth_otp_challenges').delete().eq('id', challengeId))
        .then(({ error }) => {
          if (error) console.warn('[OTP delete warning]', error.message);
        })
        .catch((err) => console.warn('[OTP delete error]', err instanceof Error ? err.message : String(err)));
    }
    return {
      ok: false,
      status: 502,
      error: 'otp_send_failed',
      message: mailRes.error,
    };
  }

  store.logAdminAction(
    'auth.password_change_otp_sent',
    'user',
    `OTP changement mot de passe (${policy.digits} chiffres) envoyé pour ${params.actor.email} vers ${maskEmailAddress(emailInfo.normalized)}`,
    params.actor.email
  );

  return {
    ok: true,
    challengeId,
    otpLength: policy.digits,
    maxAttempts: policy.maxAttempts,
    expiresInSec: Math.floor(policy.ttlMs / 1000),
    resendCooldownSec: policy.resendCooldownBaseSec,
    maskedEmail: maskEmailAddress(emailInfo.normalized),
    provider: mailRes.provider,
    sandboxCode:
      isOtpSandboxAllowed(policy.allowSandboxInDev) && mailRes.provider === 'sandbox_simulation'
        ? mailRes.sandboxCode
        : undefined,
  };
}

export async function verifyProfilePasswordOtpChallenge(params: {
  challengeId: string;
  code: string;
  actor: { userId: string; email: string };
  lang?: Lang;
}): Promise<
  | { ok: true; challenge: OtpChallengeRecord }
  | { ok: false; status: number; error: string; message: string; remainingAttempts?: number }
> {
  const challenge = await loadOtpChallenge(params.challengeId);
  if (!challenge || challenge.purpose !== 'profile_password_change') {
    return {
      ok: false,
      status: 404,
      error: 'otp_challenge_not_found',
      message: params.lang === 'en' ? 'OTP session not found or expired.' : 'Session OTP introuvable ou expirée.',
    };
  }
  if (!challenge.boundActorUserId || challenge.boundActorUserId !== params.actor.userId) {
    return {
      ok: false,
      status: 403,
      error: 'otp_actor_mismatch',
      message: params.lang === 'en' ? 'Challenge bound to a different user.' : 'Ce code OTP appartient à une autre session.',
    };
  }
  const now = Date.now();
  if (challenge.usedAtMs) {
    return {
      ok: false,
      status: 409,
      error: 'otp_already_used',
      message: params.lang === 'en' ? 'This verification code has already been used.' : 'Ce code OTP a déjà été utilisé.',
    };
  }
  if (challenge.lockedUntilMs && now < challenge.lockedUntilMs) {
    return {
      ok: false,
      status: 423,
      error: 'otp_locked',
      message:
        params.lang === 'en'
          ? 'Too many invalid attempts. Request a new code.'
          : 'Trop de tentatives invalides. Demandez un nouveau code.',
    };
  }
  if (now > challenge.expiresAtMs) {
    return {
      ok: false,
      status: 410,
      error: 'otp_expired',
      message: params.lang === 'en' ? 'Verification code expired.' : 'Ce code OTP a expiré. Demandez un nouveau code.',
    };
  }

  const policy = getLiveOtpPolicy();
  const expectedDigits = challenge.otpLength || policy.digits;
  const cleanCode = String(params.code || '').replace(/\D/g, '');
  if (cleanCode.length !== expectedDigits) {
    return {
      ok: false,
      status: 400,
      error: 'otp_invalid_format',
      message:
        params.lang === 'en'
          ? `Enter a valid ${expectedDigits}-digit code.`
          : `Saisissez un code valide à ${expectedDigits} chiffres.`,
    };
  }

  const expected = Buffer.from(challenge.otpHmacHex, 'hex');
  const supplied = Buffer.from(
    computeOtpHmac({
      saltHex: challenge.saltHex,
      challengeId: challenge.id,
      emailCanonical: challenge.emailCanonical,
      purpose: 'profile_password_change',
      code: cleanCode,
    }),
    'hex'
  );
  if (expected.length !== supplied.length || !crypto.timingSafeEqual(expected, supplied)) {
    challenge.attempts += 1;
    if (challenge.attempts >= challenge.maxAttempts) {
      challenge.lockedUntilMs = now + policy.lockoutMs;
    }
    await persistOtpChallengeToSupabase(challenge);
    return {
      ok: false,
      status: 401,
      error: challenge.attempts >= challenge.maxAttempts ? 'otp_max_attempts' : 'otp_invalid_code',
      message:
        challenge.attempts >= challenge.maxAttempts
          ? params.lang === 'en'
            ? 'Maximum attempts reached. Request a new code.'
            : 'Nombre maximal d’essais atteint. Demandez un nouveau code.'
          : params.lang === 'en'
            ? `Incorrect ${expectedDigits}-digit code.`
            : `Code à ${expectedDigits} chiffres incorrect.`,
      remainingAttempts: Math.max(0, challenge.maxAttempts - challenge.attempts),
    };
  }

  return { ok: true, challenge };
}

export async function consumeProfilePasswordOtpChallenge(challenge: OtpChallengeRecord): Promise<boolean> {
  return tryConsumeOtpChallengeAtomic(challenge, Date.now());
}
