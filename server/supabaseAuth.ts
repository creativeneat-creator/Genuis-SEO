import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import type { NextFunction, Request, Response } from 'express';
import { getGeniisAllowedOrigins, getOrCreateRuntimeSecret, parseCookieHeader, verifySsoSessionCookie } from './security.js';
import { store } from './store.js';
import {
  USER_SESSION_PREFIX,
  verifyPasswordAgainstHash,
  verifyPasswordAgainstHashAsync,
  verifySignedUserSessionToken,
} from './otpAuthService.js';
import type { MembershipRecord, UserModulePermissions } from '../shared/types.js';

export const DEFAULT_ORG_UUID = '00000000-0000-4000-8000-000000000001';

// Persistent revocation registry for logged-out bearer tokens (TTL 24h)
const DATA_DIR = path.resolve(process.env.GENIUS_SEO_DATA_DIR || path.join(process.cwd(), 'data'));
const REVOKED_TOKENS_PATH = path.join(DATA_DIR, 'revoked-tokens.json');
const revokedTokenHashes = new Map<string, number>();
const REVOCATION_TTL_MS = 24 * 60 * 60 * 1000;

function loadRevokedTokens() {
  try {
    if (!fs.existsSync(REVOKED_TOKENS_PATH)) return;
    const raw = JSON.parse(fs.readFileSync(REVOKED_TOKENS_PATH, 'utf8')) as Record<string, number>;
    const now = Date.now();
    for (const [k, exp] of Object.entries(raw || {})) {
      if (typeof exp === 'number' && exp > now) {
        revokedTokenHashes.set(k, exp);
      }
    }
  } catch {
    // Ignore corrupt cache file
  }
}

function persistRevokedTokens() {
  try {
    const now = Date.now();
    const out: Record<string, number> = {};
    for (const [k, exp] of revokedTokenHashes.entries()) {
      if (exp > now) out[k] = exp;
    }
    fs.mkdirSync(DATA_DIR, { recursive: true, mode: 0o700 });
    const tmpPath = `${REVOKED_TOKENS_PATH}.${process.pid}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(out), { encoding: 'utf8', mode: 0o600 });
    fs.renameSync(tmpPath, REVOKED_TOKENS_PATH);
  } catch {
    // Non-fatal in read-only runtimes
  }
}

loadRevokedTokens();

function hashTokenForRevocation(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

const REVOCATION_MAX_ENTRIES = 1500;

export function revokeSessionToken(token: string): void {
  if (!token || token.length < 16) return;
  const now = Date.now();
  for (const [k, exp] of revokedTokenHashes.entries()) {
    if (exp <= now) revokedTokenHashes.delete(k);
  }
  revokedTokenHashes.set(hashTokenForRevocation(token), now + REVOCATION_TTL_MS);
  if (revokedTokenHashes.size > REVOCATION_MAX_ENTRIES) {
    const entries = Array.from(revokedTokenHashes.entries()).sort((a, b) => a[1] - b[1]);
    const removeCount = entries.length - REVOCATION_MAX_ENTRIES;
    for (let i = 0; i < removeCount; i += 1) {
      revokedTokenHashes.delete(entries[i][0]);
    }
  }
  persistRevokedTokens();
}

export function isSessionTokenRevoked(token: string): boolean {
  if (!token) return false;
  const hash = hashTokenForRevocation(token);
  const exp = revokedTokenHashes.get(hash);
  if (!exp) return false;
  if (exp <= Date.now()) {
    revokedTokenHashes.delete(hash);
    persistRevokedTokens();
    return false;
  }
  return true;
}

export function getTestAccountsAvailability(): {
  enabled: boolean;
  accounts: { user: boolean; agency: boolean; admin: boolean };
  requirePasswords: { user: boolean; agency: boolean; admin: boolean };
} {
  const isProd = process.env.NODE_ENV === 'production';
  const allowInProd = process.env.ALLOW_TEST_ACCOUNTS === 'true';
  const reqUser = Boolean(String(process.env.TEST_USER_PASSWORD || '').trim()) || Boolean(store.getUserPasswordHash('usr_test_user'));
  const reqAgency = Boolean(String(process.env.TEST_AGENCY_PASSWORD || '').trim()) || Boolean(store.getUserPasswordHash('usr_test_agency'));

  const secPolicy = store.getSecurityPolicy();
  const policyAccounts = secPolicy.testAccountsEnabled || { user: true, agency: true, admin: false };
  const managedUsers = store.getManagedUsers();
  const isNotSuspended = (userId: string, email: string) => {
    const m = managedUsers.find(
      (u) => u.id === userId || u.email.toLowerCase() === email.toLowerCase()
    );
    return !m || m.status !== 'suspended';
  };

  const user =
    (!isProd || allowInProd || reqUser) &&
    policyAccounts.user !== false &&
    isNotSuspended('usr_test_user', 'user@genuis-seo.test');
  const agency =
    (!isProd || allowInProd || reqAgency) &&
    policyAccounts.agency !== false &&
    isNotSuspended('usr_test_agency', 'agence@genuis-seo.test');

  return {
    enabled: user || agency,
    accounts: { user, agency, admin: false },
    requirePasswords: { user: reqUser, agency: reqAgency, admin: false },
  };
}

const getTestTokenSecret = () =>
  getOrCreateRuntimeSecret(
    ['TEST_SESSION_SECRET', 'SESSION_SECRET', 'SESSION_SIGNING_SECRET', 'OTP_MASTER_SECRET', 'SUPABASE_SERVICE_ROLE_KEY'],
    'session_signing'
  );
const TEST_TOKEN_PREFIX = 'gtest_v1.';
const VALID_ACTOR_ROLES: ActorRole[] = ['owner', 'admin', 'agency', 'editor', 'analyst', 'viewer'];

export type TestAccountType = 'user' | 'agency';
export type ActorRole = 'owner' | 'admin' | 'agency' | 'editor' | 'analyst' | 'viewer';

export const ROLE_RANK: Record<ActorRole, number> = {
  viewer: 1,
  analyst: 2,
  editor: 3,
  agency: 3,
  admin: 4,
  owner: 5,
};

export const TEST_ACCOUNTS: Record<TestAccountType, { userId: string; email: string; role: ActorRole; envVar: string }> = {
  user: {
    userId: 'usr_test_user',
    email: 'user@genuis-seo.test',
    role: 'editor',
    envVar: 'TEST_USER_PASSWORD',
  },
  agency: {
    userId: 'usr_test_agency',
    email: 'agence@genuis-seo.test',
    role: 'agency',
    envVar: 'TEST_AGENCY_PASSWORD',
  },
};

export const USER_SESSION_COOKIE_NAME = 'genuis_user_session';
export const USER_SESSION_COOKIE_MAX_AGE_SEC = 24 * 60 * 60;

export function isRequestHttps(req: Request): boolean {
  if (req.secure) return true;
  const fwd = String(req.header('x-forwarded-proto') || '')
    .split(',')[0]
    ?.trim()
    .toLowerCase();
  return fwd === 'https';
}

export function setUserSessionCookie(req: Request, res: Response, token: string): void {
  if (!token) return;
  const isHttps = isRequestHttps(req);
  const parts = [
    `${USER_SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
    'Path=/',
    `Max-Age=${USER_SESSION_COOKIE_MAX_AGE_SEC}`,
    'HttpOnly',
  ];
  if (isHttps) {
    parts.push('SameSite=None', 'Secure', 'Partitioned');
  } else {
    parts.push('SameSite=Lax');
  }
  res.append('Set-Cookie', parts.join('; '));
}

export function clearUserSessionCookie(req: Request, res: Response): void {
  const isHttps = isRequestHttps(req);
  const buildClear = (name: string) => {
    const parts = [
      `${name}=`,
      'Path=/',
      'Max-Age=0',
      'Expires=Thu, 01 Jan 1970 00:00:00 GMT',
      'HttpOnly',
    ];
    if (isHttps) {
      parts.push('SameSite=None', 'Secure', 'Partitioned');
    } else {
      parts.push('SameSite=Lax');
    }
    return parts.join('; ');
  };
  res.append('Set-Cookie', buildClear(USER_SESSION_COOKIE_NAME));
  res.append('Set-Cookie', buildClear('genuis_sso_session'));
}

export interface VerifiedActor {
  authenticated: boolean;
  userId: string;
  email: string;
  role: ActorRole;
  organizationId: string;
  source: 'supabase_auth' | 'geniis_sso' | 'test_account';
  testAccountType?: TestAccountType;
  ssoSiteId?: string;
  authViaCookie?: boolean;
}

export interface AuthenticatedRequest extends Request {
  actor?: VerifiedActor;
  rawBody?: string;
}

function hashPasswordScrypt(password: string, salt: Buffer): Buffer {
  return crypto.scryptSync(password, salt, 32);
}

function hashPasswordScryptAsync(password: string, salt: Buffer): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    crypto.scrypt(password, salt, 32, (err, derived) => {
      if (err) return reject(err);
      resolve(derived);
    });
  });
}

export async function verifyTestAccountPasswordAsync(
  accountType: TestAccountType,
  suppliedPassword: string | undefined
): Promise<{ ok: true } | { ok: false; status: number; error: string }> {
  const meta = TEST_ACCOUNTS[accountType];
  const availability = getTestAccountsAvailability();
  if (!meta || !availability.accounts[accountType]) {
    return { ok: false, status: 403, error: 'test_account_disabled' };
  }
  const configuredPassword = String(process.env[meta.envVar] || '').trim();
  const storedHash = store.getUserPasswordHash(meta.userId);
  const isProd = process.env.NODE_ENV === 'production';
  const allowTestAccountsInProd = process.env.ALLOW_TEST_ACCOUNTS === 'true';

  if (storedHash) {
    if (!suppliedPassword || !suppliedPassword.trim()) {
      return { ok: false, status: 401, error: 'password_required' };
    }
    const valid = await verifyPasswordAgainstHashAsync(suppliedPassword.trim(), storedHash);
    if (!valid) {
      return { ok: false, status: 401, error: 'invalid_credentials' };
    }
    return { ok: true };
  }

  if (configuredPassword) {
    if (!suppliedPassword || !suppliedPassword.trim()) {
      return { ok: false, status: 401, error: 'password_required' };
    }
    const salt = crypto.createHash('sha256').update(`genuis_test_salt:${accountType}`).digest();
    const expectedHash = await hashPasswordScryptAsync(configuredPassword, salt);
    const suppliedHash = await hashPasswordScryptAsync(suppliedPassword.trim(), salt);
    if (expectedHash.length !== suppliedHash.length || !crypto.timingSafeEqual(expectedHash, suppliedHash)) {
      return { ok: false, status: 401, error: 'invalid_credentials' };
    }
    return { ok: true };
  }

  if (isProd && !allowTestAccountsInProd) {
    return { ok: false, status: 403, error: 'test_accounts_disabled_in_production' };
  }
  return { ok: true };
}

export function verifyTestAccountPassword(
  accountType: TestAccountType,
  suppliedPassword: string | undefined
): { ok: true } | { ok: false; status: number; error: string } {
  const meta = TEST_ACCOUNTS[accountType];
  const availability = getTestAccountsAvailability();
  if (!meta || !availability.accounts[accountType]) {
    return { ok: false, status: 403, error: 'test_account_disabled' };
  }
  const configuredPassword = String(process.env[meta.envVar] || '').trim();
  const storedHash = store.getUserPasswordHash(meta.userId);
  const isProd = process.env.NODE_ENV === 'production';
  const allowTestAccountsInProd = process.env.ALLOW_TEST_ACCOUNTS === 'true';

  if (storedHash) {
    if (!suppliedPassword || !suppliedPassword.trim()) {
      return { ok: false, status: 401, error: 'password_required' };
    }
    const valid = verifyPasswordAgainstHash(suppliedPassword.trim(), storedHash);
    if (!valid) {
      return { ok: false, status: 401, error: 'invalid_credentials' };
    }
    return { ok: true };
  }

  if (configuredPassword) {
    if (!suppliedPassword || !suppliedPassword.trim()) {
      return { ok: false, status: 401, error: 'password_required' };
    }
    const salt = crypto.createHash('sha256').update(`genuis_test_salt:${accountType}`).digest();
    const expectedHash = hashPasswordScrypt(configuredPassword, salt);
    const suppliedHash = hashPasswordScrypt(suppliedPassword.trim(), salt);
    if (expectedHash.length !== suppliedHash.length || !crypto.timingSafeEqual(expectedHash, suppliedHash)) {
      return { ok: false, status: 401, error: 'invalid_credentials' };
    }
    return { ok: true };
  }

  // No env or stored password configured: allow direct test-account login in non-prod or when explicitly enabled
  if (isProd && !allowTestAccountsInProd) {
    return { ok: false, status: 403, error: 'test_accounts_disabled_in_production' };
  }
  return { ok: true };
}

export function createTestAccountToken(accountType: TestAccountType): { token: string; actor: VerifiedActor } {
  const meta = TEST_ACCOUNTS[accountType];
  const managed = store.getManagedUsers().find((u) => u.email.toLowerCase() === meta.email.toLowerCase());
  const effectiveRole: ActorRole = (managed?.role as ActorRole) || meta.role;
  const payload = Buffer.from(
    JSON.stringify({
      t: accountType,
      r: effectiveRole,
      e: meta.email,
      u: managed?.id || meta.userId,
      exp: Date.now() + 12 * 60 * 60 * 1000,
    }),
    'utf8'
  ).toString('base64url');
  const sig = crypto.createHmac('sha256', getTestTokenSecret()).update(payload).digest('base64url');
  const token = `${TEST_TOKEN_PREFIX}${payload}.${sig}`;
  return {
    token,
    actor: {
      authenticated: true,
      userId: managed?.id || meta.userId,
      email: meta.email,
      role: effectiveRole,
      organizationId: DEFAULT_ORG_UUID,
      source: 'test_account',
      testAccountType: accountType,
    },
  };
}

export function verifyTestAccountToken(token: string): VerifiedActor | null {
  if (!token || !token.startsWith(TEST_TOKEN_PREFIX)) return null;
  const rest = token.slice(TEST_TOKEN_PREFIX.length);
  const dot = rest.indexOf('.');
  if (dot <= 0) return null;
  const payload = rest.slice(0, dot);
  const sig = rest.slice(dot + 1);
  const expected = crypto.createHmac('sha256', getTestTokenSecret()).update(payload).digest('base64url');
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
      t?: TestAccountType;
      r?: ActorRole;
      e?: string;
      u?: string;
      exp?: number;
    };
    if (!parsed.exp || Date.now() > parsed.exp) return null;
    if (parsed.t !== 'user' && parsed.t !== 'agency' && parsed.t !== 'admin') return null;
    const meta = TEST_ACCOUNTS[parsed.t];
    const effectiveRole: ActorRole = parsed.r && VALID_ACTOR_ROLES.includes(parsed.r) ? parsed.r : meta.role;
    return {
      authenticated: true,
      userId: parsed.u || meta.userId,
      email: parsed.e || meta.email,
      role: effectiveRole,
      organizationId: DEFAULT_ORG_UUID,
      source: 'test_account',
      testAccountType: parsed.t,
    };
  } catch {
    return null;
  }
}

export function hasBearerAuthorizationHeader(req: Request): boolean {
  const header = req.header('Authorization') || req.header('authorization') || '';
  return /^Bearer\s+/i.test(header.trim());
}

export function extractBearerToken(req: Request): string | null {
  const header = req.header('Authorization') || req.header('authorization');
  if (!header) return null;
  const match = header.trim().match(/^Bearer\s+(.+)$/i);
  if (!match) return null;
  const token = match[1].trim();
  return token.length > 20 ? token : null;
}

export async function verifySupabaseBearerToken(req: Request): Promise<VerifiedActor | null> {
  const supabase = store.getSupabaseClient();
  const token = extractBearerToken(req);
  if (!supabase || !token) return null;

  const { data, error } = await supabase.auth.getUser(token);
  if (error || !data?.user) return null;

  const user = data.user;
  const { data: membership } = await supabase
    .from('seo_memberships')
    .select('organization_id, role')
    .eq('user_id', user.id)
    .limit(1)
    .maybeSingle();

  const role = (membership?.role as ActorRole) || 'viewer';
  const organizationId = (membership?.organization_id as string) || DEFAULT_ORG_UUID;

  return {
    authenticated: true,
    userId: user.id,
    email: user.email || '',
    role,
    organizationId,
    source: 'supabase_auth',
  };
}

function applyManagedUserPolicy(
  actor: VerifiedActor
): { ok: true; actor: VerifiedActor } | { ok: false; status: number; error: string } {
  if (actor.userId === 'usr_test_admin' || actor.email?.toLowerCase() === 'admin@genuis-seo.test') {
    return { ok: false, status: 403, error: 'test_account_disabled' };
  }
  const testTypeByUserId: Record<string, TestAccountType | undefined> = {
    usr_test_user: 'user',
    usr_test_agency: 'agency',
  };
  const testTypeByEmail: Record<string, TestAccountType | undefined> = {
    'user@genuis-seo.test': 'user',
    'agence@genuis-seo.test': 'agency',
  };
  const inferredTestType =
    actor.testAccountType ||
    testTypeByUserId[actor.userId] ||
    (actor.email ? testTypeByEmail[actor.email.toLowerCase()] : undefined);
  if (inferredTestType && !getTestAccountsAvailability().accounts[inferredTestType]) {
    return { ok: false, status: 403, error: 'test_account_disabled' };
  }

  if (!actor.email) return { ok: true, actor };
  const managed = store
    .getManagedUsers()
    .find((u) => u.email.toLowerCase() === actor.email.toLowerCase());
  if (!managed) return { ok: true, actor };

  if (managed.status === 'suspended') {
    return { ok: false, status: 403, error: 'account_suspended' };
  }
  if (managed.accountLocked) {
    return { ok: false, status: 403, error: 'account_locked' };
  }
  if (managed.forcePasswordReset) {
    return { ok: false, status: 403, error: 'force_password_reset' };
  }
  const effectiveRole: ActorRole = (managed.role as ActorRole) || actor.role;
  return { ok: true, actor: { ...actor, role: effectiveRole, userId: managed.id || actor.userId } };
}

function isSameOriginCookieMutationSafe(req: Request, actor: VerifiedActor): boolean {
  if (!actor.authViaCookie && actor.source !== 'geniis_sso') return true;
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method.toUpperCase())) return true;
  const secFetchSite = String(req.get('sec-fetch-site') || '').trim().toLowerCase();
  if (secFetchSite === 'cross-site') return false;
  const origin = req.get('origin');
  const referer = req.get('referer');
  const allowedHosts = new Set<string>();
  const directHost = (req.get('host') || '').trim().toLowerCase();
  if (directHost) allowedHosts.add(directHost);
  const fwdHost = String(req.get('x-forwarded-host') || '')
    .split(',')[0]
    ?.trim()
    .toLowerCase();
  if (fwdHost) allowedHosts.add(fwdHost);
  const configuredOrigins = [...getGeniisAllowedOrigins()];
  if (process.env.APP_URL) configuredOrigins.push(process.env.APP_URL);
  for (const rawEntry of configuredOrigins) {
    for (const part of String(rawEntry || '').split(',')) {
      const clean = part.trim();
      if (!clean) continue;
      try {
        allowedHosts.add(new URL(clean).host.toLowerCase());
      } catch {
        // ignore invalid config URL
      }
    }
  }
  const candidate = origin || referer;
  if (candidate) {
    try {
      const host = new URL(candidate).host.toLowerCase();
      return allowedHosts.has(host);
    } catch {
      return false;
    }
  }
  // Fail closed on state-changing cookie-authenticated requests lacking both Origin and Referer
  return false;
}

export function getActorPlan(actor?: VerifiedActor) {
  const isAdmin = actor?.role === 'owner' || actor?.role === 'admin';
  if (actor && !isAdmin && actor.authenticated) {
    const managed = store
      .getManagedUsers()
      .find(
        (u) =>
          u.id === actor.userId ||
          (actor.email && u.email.toLowerCase() === actor.email.toLowerCase())
      );
    if (managed?.planCode) {
      const found = store.getPlans().find((p) => p.code === managed.planCode);
      if (found) return found;
    }
  }
  return store.getActivePlan();
}

export async function resolveApiActor(
  req: Request
): Promise<{ ok: true; actor: VerifiedActor } | { ok: false; status: number; error: string }> {
  // 1. Explicit Authorization: Bearer header (signed test-account token OR Supabase JWT)
  if (hasBearerAuthorizationHeader(req)) {
    const rawToken = extractBearerToken(req);
    if (rawToken && isSessionTokenRevoked(rawToken)) {
      return { ok: false, status: 401, error: 'session_revoked' };
    }
    if (rawToken && rawToken.startsWith(TEST_TOKEN_PREFIX)) {
      const testActor = verifyTestAccountToken(rawToken);
      if (!testActor) return { ok: false, status: 401, error: 'invalid_session_token' };
      return applyManagedUserPolicy(testActor);
    }
    if (rawToken && rawToken.startsWith(USER_SESSION_PREFIX)) {
      const userActor = verifySignedUserSessionToken(rawToken);
      if (!userActor) return { ok: false, status: 401, error: 'invalid_session_token' };
      return applyManagedUserPolicy(userActor);
    }
    const verified = await verifySupabaseBearerToken(req);
    if (!verified) {
      return { ok: false, status: 401, error: 'invalid_token' };
    }
    return applyManagedUserPolicy(verified);
  }

  // 2. Signed HttpOnly user session cookie (persists login across browser refreshes securely)
  const cookies = parseCookieHeader(req.headers.cookie);
  const rawCookieToken = cookies[USER_SESSION_COOKIE_NAME];
  if (rawCookieToken) {
    if (isSessionTokenRevoked(rawCookieToken)) {
      return { ok: false, status: 401, error: 'session_revoked' };
    }
    if (rawCookieToken.startsWith(TEST_TOKEN_PREFIX)) {
      const testActor = verifyTestAccountToken(rawCookieToken);
      if (testActor) {
        const res = applyManagedUserPolicy(testActor);
        return res.ok ? { ok: true, actor: { ...res.actor, authViaCookie: true } } : res;
      }
    }
    if (rawCookieToken.startsWith(USER_SESSION_PREFIX)) {
      const userActor = verifySignedUserSessionToken(rawCookieToken);
      if (userActor) {
        const res = applyManagedUserPolicy(userActor);
        return res.ok ? { ok: true, actor: { ...res.actor, authViaCookie: true } } : res;
      }
    }
  }

  // 3. Signed HttpOnly SSO session cookie from Geniis single-use code exchange
  const sso = verifySsoSessionCookie(cookies['genuis_sso_session']);
  if (sso) {
    return {
      ok: true,
      actor: {
        authenticated: true,
        userId: 'sso_geniis',
        email: 'sso@geniis.bridge',
        role: sso.role || 'viewer',
        organizationId: DEFAULT_ORG_UUID,
        source: 'geniis_sso',
        ssoSiteId: sso.siteId,
        authViaCookie: true,
      },
    };
  }

  // 4. Strictly require authentication (no phantom local account outside explicit accounts)
  return { ok: false, status: 401, error: 'auth_required' };
}

export function requireApiActor(minRole: ActorRole = 'viewer') {
  return async (req: Request, res: Response, next: NextFunction) => {
    const resolved = await resolveApiActor(req);
    if (!resolved.ok) {
      return res.status(resolved.status).json({ ok: false, error: resolved.error });
    }

    const { actor } = resolved;
    if (!isSameOriginCookieMutationSafe(req, actor)) {
      return res.status(403).json({ ok: false, error: 'csrf_origin_mismatch' });
    }
    if (ROLE_RANK[minRole] >= ROLE_RANK.admin && !actor.authenticated) {
      return res.status(401).json({ ok: false, error: 'auth_required' });
    }
    const currentOrgId = store.getOrganization().id;
    if (actor.organizationId !== DEFAULT_ORG_UUID && actor.organizationId !== currentOrgId) {
      return res.status(403).json({ ok: false, error: 'tenant_isolation_violation' });
    }

    if (ROLE_RANK[actor.role] < ROLE_RANK[minRole]) {
      return res.status(403).json({
        ok: false,
        error: 'insufficient_role',
        requiredRole: minRole,
        currentRole: actor.role,
      });
    }
    (req as AuthenticatedRequest).actor = actor;
    return next();
  };
}

export function getActorAllowedSiteIds(actor?: VerifiedActor): string[] | null {
  if (!actor) return [];
  if (actor.role === 'owner' || actor.role === 'admin') return null; // unrestricted
  const allSites = store.getSites(false);
  const managed = store
    .getManagedUsers()
    .find((u) => u.id === actor.userId || (actor.email && u.email.toLowerCase() === actor.email.toLowerCase()));
  if (managed && Array.isArray(managed.assignedSiteIds) && managed.assignedSiteIds.length > 0) {
    return managed.assignedSiteIds;
  }
  if (actor.role === 'agency') {
    const ids = new Set<string>();
    for (const c of store.getAgencyClients(actor.email, false)) {
      for (const sid of c.assignedSiteIds || []) ids.add(sid);
    }
    return [...ids];
  }
  if (actor.email) {
    const clientMatch = store
      .getAgencyClients()
      .find((c) => c.contactEmail?.toLowerCase() === actor.email.toLowerCase());
    if (clientMatch && Array.isArray(clientMatch.assignedSiteIds) && clientMatch.assignedSiteIds.length > 0) {
      return clientMatch.assignedSiteIds;
    }
  }
  if (actor.userId === 'usr_test_user') {
    const firstClient = store.getAgencyClients()[0];
    if (firstClient?.assignedSiteIds?.length) return [...firstClient.assignedSiteIds];
    return allSites[0]?.id ? [allSites[0].id] : [];
  }
  if (actor.source === 'geniis_sso' && actor.ssoSiteId) {
    return [actor.ssoSiteId];
  }
  return [];
}

export function canActorAccessSite(actor: VerifiedActor | undefined, siteId: string | undefined): boolean {
  if (!actor || !siteId) return false;
  const allowed = getActorAllowedSiteIds(actor);
  if (allowed === null) return true;
  return allowed.includes(siteId);
}

export function getActorEffectivePermissions(actor?: VerifiedActor): Partial<UserModulePermissions> | null {
  if (!actor) return null;
  if (actor.role === 'owner' || actor.role === 'admin') return null; // unrestricted
  const managed = store
    .getManagedUsers()
    .find((u) => u.id === actor.userId || (actor.email && u.email.toLowerCase() === actor.email.toLowerCase()));
  return managed?.permissions ? { ...managed.permissions } : null;
}

export function hasActorModulePermission(
  actor: VerifiedActor | undefined,
  permissionKey: keyof UserModulePermissions
): boolean {
  if (!actor) return false;
  if (actor.role === 'owner' || actor.role === 'admin') return true;
  const perms = getActorEffectivePermissions(actor);
  if (!perms) return true; // no explicit override object configured for this user
  if (perms[permissionKey] === undefined) return false; // fail closed when an explicit permissions map omits a key
  return Boolean(perms[permissionKey]);
}

export function requireModulePermission(permissionKey: keyof UserModulePermissions) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    if (!hasActorModulePermission(req.actor, permissionKey)) {
      return res.status(403).json({
        ok: false,
        error: 'module_permission_denied',
        permission: permissionKey,
      });
    }
    return next();
  };
}

export function getActorFeatureEntitlement(actor: VerifiedActor | undefined, featureKey: string) {
  const plan = getActorPlan(actor);
  return store.getFeatureEntitlement(featureKey, actor?.email, plan.code);
}

export function requireFeatureEntitlement(featureKey: string, options: { allowCreditsUnlock?: boolean } = {}) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    const actor = req.actor;
    const isAdmin = actor?.role === 'owner' || actor?.role === 'admin';
    if (isAdmin) return next();
    const ent = getActorFeatureEntitlement(actor, featureKey);
    if (!ent) return next(); // Custom keys not targeting this specific endpoint do not block
    if (ent.globallyPaused || ent.reason === 'flag_paused') {
      return res.status(403).json({
        ok: false,
        error: 'feature_globally_paused',
        featureKey,
        message: 'Cette fonctionnalité est temporairement mise en pause par l’administrateur.',
      });
    }
    if (ent.allowed) return next();
    if (options.allowCreditsUnlock && ent.reason === 'credits_unlock' && ent.creditsCost) {
      return next();
    }
    return res.status(403).json({
      ok: false,
      error: 'feature_not_in_plan',
      featureKey,
      upgradePlanCode: ent.upgradePlanCode,
      addonPriceUsd: ent.addonPriceUsd,
      creditsCost: ent.creditsCost,
      message: 'Cette option n’est pas incluse dans votre forfait actuel. Activez-la ou mettez à niveau votre offre.',
    });
  };
}

export function requireAgencyOrAdmin() {
  return async (req: Request, res: Response, next: NextFunction) => {
    const resolved = await resolveApiActor(req);
    if (!resolved.ok) {
      return res.status(resolved.status).json({ ok: false, error: resolved.error });
    }
    const { actor } = resolved;
    if (!isSameOriginCookieMutationSafe(req, actor)) {
      return res.status(403).json({ ok: false, error: 'csrf_origin_mismatch' });
    }
    if (!actor.authenticated) {
      return res.status(401).json({ ok: false, error: 'auth_required' });
    }
    const currentOrgId = store.getOrganization().id;
    if (actor.organizationId !== DEFAULT_ORG_UUID && actor.organizationId !== currentOrgId) {
      return res.status(403).json({ ok: false, error: 'tenant_isolation_violation' });
    }
    if (actor.role !== 'agency' && actor.role !== 'admin' && actor.role !== 'owner') {
      return res.status(403).json({
        ok: false,
        error: 'agency_or_admin_required',
        currentRole: actor.role,
      });
    }
    (req as AuthenticatedRequest).actor = actor;
    return next();
  };
}

export async function ensureUserMembership(userId: string, email: string): Promise<VerifiedActor> {
  const supabase = store.getSupabaseClient();
  if (!supabase) {
    throw new Error('Supabase non configuré');
  }

  await supabase.from('seo_organizations').upsert(
    {
      id: DEFAULT_ORG_UUID,
      name: store.getOrganization().name || 'Groupe Genuis Box',
      plan_code: store.getOrganization().planCode || 'professional',
      credits_balance: store.getOrganization().creditsBalance ?? 50,
    },
    { onConflict: 'id', ignoreDuplicates: true }
  );

  const { data: existing } = await supabase
    .from('seo_memberships')
    .select('organization_id, role')
    .eq('user_id', userId)
    .limit(1)
    .maybeSingle();

  if (existing) {
    return {
      authenticated: true,
      userId,
      email,
      role: existing.role as ActorRole,
      organizationId: existing.organization_id as string,
      source: 'supabase_auth',
    };
  }

  const { count } = await supabase
    .from('seo_memberships')
    .select('id', { count: 'exact', head: true })
    .eq('organization_id', DEFAULT_ORG_UUID);

  const allowFirstOwner = process.env.ALLOW_FIRST_USER_OWNER === 'true';
  const configuredDefaultRole = store.getGeneralSettings().defaultNewUserRole;
  const fallbackRole: ActorRole =
    configuredDefaultRole === 'editor' || configuredDefaultRole === 'analyst' || configuredDefaultRole === 'viewer'
      ? configuredDefaultRole
      : 'viewer';
  const assignedRole: ActorRole = allowFirstOwner && (count ?? 0) === 0 ? 'owner' : fallbackRole;

  const { error: insertError } = await supabase.from('seo_memberships').insert({
    organization_id: DEFAULT_ORG_UUID,
    user_id: userId,
    role: assignedRole,
  });

  if (insertError) {
    throw new Error(`Impossible de créer le profil membre : ${insertError.message}`);
  }

  store.logAdminAction('auth.membership_created', 'user', `${email} (${assignedRole})`, email);
  return {
    authenticated: true,
    userId,
    email,
    role: assignedRole,
    organizationId: DEFAULT_ORG_UUID,
    source: 'supabase_auth',
  };
}

export async function listOrganizationMemberships(): Promise<{
  configured: boolean;
  memberships: MembershipRecord[];
}> {
  const supabase = store.getSupabaseClient();
  if (!supabase) {
    return { configured: false, memberships: [] };
  }
  const { data, error } = await supabase
    .from('seo_memberships')
    .select('id, organization_id, user_id, role, created_at')
    .eq('organization_id', DEFAULT_ORG_UUID)
    .order('created_at', { ascending: true });

  if (error || !data) {
    return { configured: true, memberships: [] };
  }

  return {
    configured: true,
    memberships: data.map((row) => ({
      id: String(row.id),
      organizationId: String(row.organization_id),
      userId: String(row.user_id),
      role: row.role as ActorRole,
      createdAt: row.created_at ? String(row.created_at) : undefined,
    })),
  };
}

export async function updateOrganizationMembershipRole(
  membershipId: string,
  role: ActorRole,
  actorEmail: string
): Promise<{ ok: boolean; error?: string; membership?: MembershipRecord }> {
  const supabase = store.getSupabaseClient();
  if (!supabase) {
    return { ok: false, error: 'supabase_not_configured' };
  }

  const { data, error } = await supabase
    .from('seo_memberships')
    .update({ role })
    .eq('id', membershipId)
    .eq('organization_id', DEFAULT_ORG_UUID)
    .select('id, organization_id, user_id, role, created_at')
    .maybeSingle();

  if (error || !data) {
    return { ok: false, error: error?.message || 'membership_not_found' };
  }

  store.logAdminAction('membership.role_updated', 'user', `${membershipId} -> ${role}`, actorEmail);
  return {
    ok: true,
    membership: {
      id: String(data.id),
      organizationId: String(data.organization_id),
      userId: String(data.user_id),
      role: data.role as ActorRole,
      createdAt: data.created_at ? String(data.created_at) : undefined,
    },
  };
}
