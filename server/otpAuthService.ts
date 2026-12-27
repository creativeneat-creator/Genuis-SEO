import crypto from 'crypto';
import type { Lang, ManagedUserRecord, SignupRoleChoice } from '../shared/types.js';
import { getCountryByCode, WORLD_CURRENCIES } from '../shared/worldData.js';
import { normalizeCanonicalEmail, validateEmailSecurity, validatePasswordStrength } from './emailSecurityService.js';
import { getEmailProviderStatus, isOtpSandboxAllowed, sendOtpEmail } from './mailerService.js';
import { getOrCreateRuntimeSecret } from './security.js';
import { store } from './store.js';
import { DEFAULT_ORG_UUID, ensureUserMembership, type ActorRole, type VerifiedActor } from './supabaseAuth.js';

export type OtpPurpose = 'signup' | 'login_2fa' | 'password_reset';

const getOtpMasterSecret = () =>
  getOrCreateRuntimeSecret(
    ['OTP_MASTER_SECRET', 'SESSION_SIGNING_SECRET', 'TEST_SESSION_SECRET', 'SUPABASE_SERVICE_ROLE_KEY'],
    'otp_master'
  );

const getUserSessionSecret = () =>
  getOrCreateRuntimeSecret(
    ['SESSION_SIGNING_SECRET', 'TEST_SESSION_SECRET', 'OTP_MASTER_SECRET', 'SUPABASE_SERVICE_ROLE_KEY'],
    'session_signing'
  );

export const USER_SESSION_PREFIX = 'gusr_v1.';
const OTP_TTL_MS = 5 * 60_000; // 5 minutes strict lifetime
const OTP_MAX_ATTEMPTS = 5;
const OTP_MAX_RESENDS = 3;

export interface OtpChallengeRecord {
  id: string;
  emailCanonical: string;
  emailRaw: string;
  purpose: OtpPurpose;
  saltHex: string;
  otpHmacHex: string;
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

function generateSixDigitOtpCsprng(): string {
  return crypto.randomInt(100_000, 1_000_000).toString();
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
    await supabase.from('auth_otp_challenges').upsert(
      {
        id: record.id,
        organization_id: DEFAULT_ORG_UUID,
        email_canonical: record.emailCanonical,
        email_raw: record.emailRaw,
        purpose: record.purpose,
        salt_hex: record.saltHex,
        otp_hmac_hex: record.otpHmacHex,
        pending_payload: record.pendingPayload || null,
        ip_hash: record.ipHash,
        user_agent_hash: record.userAgentHash,
        attempts: record.attempts,
        max_attempts: record.maxAttempts,
        resend_count: record.resendCount,
        locked_until: record.lockedUntilMs ? new Date(record.lockedUntilMs).toISOString() : null,
        expires_at: new Date(record.expiresAtMs).toISOString(),
        used_at: record.usedAtMs ? new Date(record.usedAtMs).toISOString() : null,
        created_at: new Date(record.createdAtMs).toISOString(),
      },
      { onConflict: 'id' }
    );
  } catch {
    // Migration 005 may not be applied yet; in-memory vault handles active challenges seamlessly
  }
}

async function loadOtpChallenge(challengeId: string): Promise<OtpChallengeRecord | null> {
  const local = challengesMap.get(challengeId);
  if (local) return local;
  const supabase = store.getSupabaseClient();
  if (!supabase) return null;
  try {
    const { data } = await supabase.from('auth_otp_challenges').select('*').eq('id', challengeId).maybeSingle();
    if (!data) return null;
    const hydrated: OtpChallengeRecord = {
      id: String(data.id),
      emailCanonical: String(data.email_canonical),
      emailRaw: String(data.email_raw),
      purpose: data.purpose as OtpPurpose,
      saltHex: String(data.salt_hex),
      otpHmacHex: String(data.otp_hmac_hex),
      pendingPayload: (data.pending_payload as OtpChallengeRecord['pendingPayload']) || undefined,
      ipHash: String(data.ip_hash || ''),
      userAgentHash: String(data.user_agent_hash || ''),
      attempts: Number(data.attempts || 0),
      maxAttempts: Number(data.max_attempts || OTP_MAX_ATTEMPTS),
      resendCount: Number(data.resend_count || 0),
      lastSentAtMs:
        data.resend_count && Number(data.resend_count) > 0
          ? new Date(String(data.updated_at || data.expires_at)).getTime() - OTP_TTL_MS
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

  // 2. Password hygiene & strength check
  const pwdVerdict = validatePasswordStrength(params.password, verdict.normalizedEmail);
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
  if (!mailerStatus.configured && !isOtpSandboxAllowed()) {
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

  // 5. Generate CSPRNG 6-digit OTP + per-challenge salt + HMAC digest (zero plaintext storage!)
  const challengeId = `otp_${crypto.randomUUID()}`;
  const saltHex = crypto.randomBytes(16).toString('hex');
  const otpCode = generateSixDigitOtpCsprng();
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
    pendingPayload: (() => {
      const countryMeta = getCountryByCode(params.countryCode) || getCountryByCode('FR');
      const resolvedCountryCode = countryMeta?.code || (params.countryCode || 'FR').slice(0, 2).toUpperCase();
      const rawCur = (params.preferredCurrency || '').trim().toUpperCase().slice(0, 6);
      const validCur = WORLD_CURRENCIES.find((c) => c.code === rawCur)?.code;
      const resolvedCurrency = validCur || countryMeta?.currency || 'EUR';
      return {
        fullName: params.fullName.trim().slice(0, 120),
        countryCode: resolvedCountryCode,
        passwordScryptHash: hashPasswordWithSalt(params.password),
        requestedRole: params.requestedRole === 'agency' ? 'agency' : 'user',
        businessActivity: params.businessActivity ? params.businessActivity.trim().slice(0, 80) : undefined,
        firstSiteUrl: params.firstSiteUrl ? params.firstSiteUrl.trim().slice(0, 200) : undefined,
        agencyName: params.agencyName ? params.agencyName.trim().slice(0, 120) : undefined,
        agencyClientRange: params.agencyClientRange ? params.agencyClientRange.trim().slice(0, 40) : undefined,
        agencyWebsite: params.agencyWebsite ? params.agencyWebsite.trim().slice(0, 200) : undefined,
        preferredCurrency: resolvedCurrency,
      };
    })(),
    ipHash: sha256Hex(params.ip),
    userAgentHash: sha256Hex(params.userAgent),
    attempts: 0,
    maxAttempts: OTP_MAX_ATTEMPTS,
    resendCount: 0,
    lastSentAtMs: now,
    expiresAtMs: now + OTP_TTL_MS,
    createdAtMs: now,
  };

  challengesMap.set(challengeId, record);
  await persistOtpChallengeToSupabase(record);

  const mailRes = await sendOtpEmail({
    to: verdict.normalizedEmail,
    code: otpCode,
    purpose: 'signup',
    lang: params.lang || 'fr',
    brandName: store.getSiteIdentity().siteName || 'Genuis SEO',
    expiresMinutes: 5,
  });

  if (!mailRes.ok) {
    challengesMap.delete(challengeId);
    const sb = store.getSupabaseClient();
    if (sb) {
      sb.from('auth_otp_challenges').delete().eq('id', challengeId).then(() => {}, () => {});
    }
    return {
      ok: false,
      status: 502,
      error: 'otp_send_failed',
      message: mailRes.error,
    };
  }

  store.logAdminAction('auth.otp_requested', 'user', `OTP signup émis pour ${verdict.canonicalEmail}`, verdict.normalizedEmail);

  const [loc, dom] = verdict.normalizedEmail.split('@');
  const maskedEmail = `${loc.slice(0, 2)}***@${dom}`;
  return {
    ok: true,
    challengeId,
    expiresInSec: Math.floor(OTP_TTL_MS / 1000),
    resendCooldownSec: 45,
    maskedEmail,
    provider: mailRes.provider,
    sandboxCode:
      isOtpSandboxAllowed() && mailRes.provider === 'sandbox_simulation' ? mailRes.sandboxCode : undefined,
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

  const cleanCode = String(params.code || '').replace(/\D/g, '');
  if (cleanCode.length !== 6) {
    return {
      ok: false,
      status: 400,
      error: 'otp_invalid_format',
      message: params.lang === 'en' ? 'Enter a valid 6-digit code.' : 'Saisissez un code valide à 6 chiffres.',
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
      challenge.lockedUntilMs = now + 15 * 60_000;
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
            ? 'Incorrect 6-digit code.'
            : 'Code à 6 chiffres incorrect.',
      remainingAttempts: Math.max(0, challenge.maxAttempts - challenge.attempts),
    };
  }

  // Mark challenge as atomically consumed
  challenge.usedAtMs = now;
  await persistOtpChallengeToSupabase(challenge);

  // Provision real user in Supabase Auth Admin (when configured) + seo_memberships + managedUsers
  let finalUserId = `usr_${crypto.randomUUID().slice(0, 12)}`;
  let finalRole: ActorRole = 'editor';
  const supabase = store.getSupabaseClient();

  if (supabase) {
    try {
      const tempRandomPwd = crypto.randomBytes(24).toString('base64url');
      const { data: created, error: createErr } = await supabase.auth.admin.createUser({
        email: challenge.emailRaw,
        password: tempRandomPwd,
        email_confirm: true,
        user_metadata: {
          full_name: challenge.pendingPayload?.fullName || '',
          country_code: challenge.pendingPayload?.countryCode || 'FR',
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
      } else if (created?.user?.id) {
        finalUserId = created.user.id;
        const memberActor = await ensureUserMembership(finalUserId, challenge.emailRaw);
        finalRole = memberActor.role;
      }
    } catch {
      // Proceed with sovereign managedUsers credential if Supabase Auth admin API is temporarily unreachable
    }
  }

  const requestedRole: SignupRoleChoice =
    challenge.pendingPayload?.requestedRole === 'agency' ? 'agency' : 'user';
  const assignedRole: ActorRole =
    finalRole === 'owner' || finalRole === 'admin'
      ? finalRole
      : requestedRole === 'agency'
        ? 'agency'
        : (store.getGeneralSettings().defaultNewUserRole === 'analyst' || store.getGeneralSettings().defaultNewUserRole === 'viewer'
            ? store.getGeneralSettings().defaultNewUserRole!
            : 'editor');

  const agencyAutoApprove = store.getGeneralSettings().agencyAutoApprove !== false;
  const userStatus = requestedRole === 'agency' && !agencyAutoApprove ? 'invited' : 'active';
  const defaultRolePerms = store.getGeneralSettings().defaultRolePermissions?.[assignedRole];

  const countryMeta = getCountryByCode(challenge.pendingPayload?.countryCode) || getCountryByCode('FR');
  const resolvedCountryCode = countryMeta?.code || (challenge.pendingPayload?.countryCode || 'FR').slice(0, 2).toUpperCase();
  const rawCur = (challenge.pendingPayload?.preferredCurrency || '').trim().toUpperCase().slice(0, 6);
  const resolvedCurrency =
    WORLD_CURRENCIES.find((c) => c.code === rawCur)?.code || countryMeta?.currency || 'EUR';

  const createdAt = new Date().toISOString();
  const managedUser: ManagedUserRecord = {
    id: finalUserId,
    email: challenge.emailRaw,
    fullName: challenge.pendingPayload?.fullName || challenge.emailRaw.split('@')[0],
    role: assignedRole,
    status: userStatus,
    planCode: requestedRole === 'agency' ? 'agency' : 'free',
    continent: countryMeta?.continent,
    countryCode: resolvedCountryCode,
    preferredLanguage: params.lang || 'fr',
    preferredCurrency: resolvedCurrency,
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
    notes: `Vérifié OTP 6 chiffres · Profil ${requestedRole === 'agency' ? 'Agence' : 'Utilisateur'} (${new Date().toISOString()})`,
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
      expiresInSec: number;
      resendCooldownSec: number;
      maskedEmail: string;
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
  const mailerStatus = getEmailProviderStatus();
  if (!mailerStatus.configured && !isOtpSandboxAllowed()) {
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
  const otpCode = generateSixDigitOtpCsprng();
  const otpHmacHex = computeOtpHmac({
    saltHex,
    challengeId,
    emailCanonical: verdict.canonicalEmail,
    purpose: 'password_reset',
    code: otpCode,
  });

  const now = Date.now();
  const record: OtpChallengeRecord = {
    id: challengeId,
    emailCanonical: verdict.canonicalEmail,
    emailRaw: user?.email || verdict.normalizedEmail,
    purpose: 'password_reset',
    saltHex,
    otpHmacHex,
    ipHash: sha256Hex(params.ip),
    userAgentHash: sha256Hex(params.userAgent),
    attempts: 0,
    maxAttempts: OTP_MAX_ATTEMPTS,
    resendCount: 0,
    lastSentAtMs: now,
    expiresAtMs: now + OTP_TTL_MS,
    createdAtMs: now,
  };
  challengesMap.set(challengeId, record);
  await persistOtpChallengeToSupabase(record);

  let resetMailRes: { ok: boolean; provider?: string; sandboxCode?: string } | null = null;
  if (user && user.status !== 'suspended') {
    resetMailRes = await sendOtpEmail({
      to: user.email,
      code: otpCode,
      purpose: 'password_reset',
      lang: params.lang || 'fr',
      brandName: store.getSiteIdentity().siteName || 'Genuis SEO',
      expiresMinutes: 5,
    });
  }

  const [loc, dom] = verdict.normalizedEmail.split('@');
  return {
    ok: true,
    challengeId,
    expiresInSec: Math.floor(OTP_TTL_MS / 1000),
    resendCooldownSec: 45,
    maskedEmail: `${loc.slice(0, 2)}***@${dom}`,
    sandboxCode:
      isOtpSandboxAllowed() && resetMailRes?.provider === 'sandbox_simulation'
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
  if (challenge.usedAtMs || now > challenge.expiresAtMs || (challenge.lockedUntilMs && now < challenge.lockedUntilMs)) {
    return { ok: false, status: 410, error: 'otp_unavailable', message: 'Code expiré, déjà utilisé ou verrouillé.' };
  }
  const pwdCheck = validatePasswordStrength(params.newPassword, challenge.emailRaw);
  if (!pwdCheck.valid) {
    return {
      ok: false,
      status: 400,
      error: 'weak_password',
      message: (params.lang === 'en' ? pwdCheck.reasonEn : pwdCheck.reasonFr) || 'Mot de passe trop faible.',
    };
  }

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
  if (cleanCode.length !== 6 || expected.length !== supplied.length || !crypto.timingSafeEqual(expected, supplied)) {
    challenge.attempts += 1;
    if (challenge.attempts >= challenge.maxAttempts) challenge.lockedUntilMs = now + 15 * 60_000;
    await persistOtpChallengeToSupabase(challenge);
    return { ok: false, status: 401, error: 'otp_invalid_code', message: 'Code à 6 chiffres incorrect.' };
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

  challenge.usedAtMs = now;
  await persistOtpChallengeToSupabase(challenge);

  const newHash = hashPasswordWithSalt(params.newPassword);
  store.setUserPasswordHash(user.id, newHash);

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
}): Promise<
  | { ok: true; expiresInSec: number; resendCooldownSec: number; sandboxCode?: string }
  | { ok: false; status: number; error: string; message: string; retryAfterSec?: number }
> {
  const challenge = await loadOtpChallenge(params.challengeId);
  if (!challenge || challenge.usedAtMs) {
    return { ok: false, status: 404, error: 'otp_challenge_not_found', message: 'Défi introuvable ou déjà validé.' };
  }
  const now = Date.now();
  if (challenge.resendCount >= OTP_MAX_RESENDS) {
    return {
      ok: false,
      status: 429,
      error: 'otp_resend_limit',
      message: params.lang === 'en' ? 'Resend limit reached. Start again.' : 'Limite de renvoi atteinte. Recommencez.',
    };
  }

  const cooldownSec = 45 * Math.pow(2, challenge.resendCount); // 45s -> 90s -> 180s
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

  const newSalt = crypto.randomBytes(16).toString('hex');
  const newCode = generateSixDigitOtpCsprng();
  challenge.saltHex = newSalt;
  challenge.otpHmacHex = computeOtpHmac({
    saltHex: newSalt,
    challengeId: challenge.id,
    emailCanonical: challenge.emailCanonical,
    purpose: challenge.purpose,
    code: newCode,
  });
  challenge.resendCount += 1;
  challenge.attempts = 0;
  challenge.lockedUntilMs = undefined;
  challenge.lastSentAtMs = now;
  challenge.expiresAtMs = now + OTP_TTL_MS;
  await persistOtpChallengeToSupabase(challenge);

  const mailRes = await sendOtpEmail({
    to: challenge.emailRaw,
    code: newCode,
    purpose: challenge.purpose,
    lang: params.lang || 'fr',
    brandName: store.getSiteIdentity().siteName || 'Genuis SEO',
    expiresMinutes: 5,
  });
  if (!mailRes.ok) {
    return { ok: false, status: 502, error: 'otp_send_failed', message: mailRes.error };
  }
  return {
    ok: true,
    expiresInSec: Math.floor(OTP_TTL_MS / 1000),
    resendCooldownSec: 45 * Math.pow(2, challenge.resendCount),
    sandboxCode:
      isOtpSandboxAllowed() && mailRes.provider === 'sandbox_simulation' ? mailRes.sandboxCode : undefined,
  };
}
