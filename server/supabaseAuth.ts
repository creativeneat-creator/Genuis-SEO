import crypto from 'crypto';
import type { NextFunction, Request, Response } from 'express';
import { parseCookieHeader, verifySsoSessionCookie } from './security.js';
import { store } from './store.js';
import type { MembershipRecord } from '../shared/types.js';

export const DEFAULT_ORG_UUID = '00000000-0000-4000-8000-000000000001';

const DEMO_TOKEN_SECRET = process.env.DEMO_SESSION_SECRET || crypto.randomBytes(32).toString('hex');
const DEMO_TOKEN_PREFIX = 'gdemo_v1.';

export type ActorRole = 'owner' | 'admin' | 'editor' | 'analyst' | 'viewer';

export const ROLE_RANK: Record<ActorRole, number> = {
  viewer: 1,
  analyst: 2,
  editor: 3,
  admin: 4,
  owner: 5,
};

export interface VerifiedActor {
  authenticated: boolean;
  userId: string;
  email: string;
  role: ActorRole;
  organizationId: string;
  source: 'supabase_auth' | 'geniis_sso' | 'demo_session' | 'local_degraded';
  demoMode?: 'user' | 'admin';
  ssoSiteId?: string;
}

export interface AuthenticatedRequest extends Request {
  actor?: VerifiedActor;
  rawBody?: string;
}

export function createDemoSessionToken(mode: 'user' | 'admin'): { token: string; actor: VerifiedActor } {
  const role: ActorRole = mode === 'admin' ? 'admin' : 'editor';
  const email = mode === 'admin' ? 'admin.demo@genuis-seo.com' : 'user.demo@genuis-seo.com';
  const userId = mode === 'admin' ? 'usr_demo_admin' : 'usr_demo_user';
  const payload = Buffer.from(
    JSON.stringify({
      m: mode,
      r: role,
      e: email,
      u: userId,
      exp: Date.now() + 12 * 60 * 60 * 1000,
    }),
    'utf8'
  ).toString('base64url');
  const sig = crypto.createHmac('sha256', DEMO_TOKEN_SECRET).update(payload).digest('base64url');
  const token = `${DEMO_TOKEN_PREFIX}${payload}.${sig}`;
  return {
    token,
    actor: {
      authenticated: true,
      userId,
      email,
      role,
      organizationId: DEFAULT_ORG_UUID,
      source: 'demo_session',
      demoMode: mode,
    },
  };
}

export function verifyDemoSessionToken(token: string): VerifiedActor | null {
  if (!token || !token.startsWith(DEMO_TOKEN_PREFIX)) return null;
  const rest = token.slice(DEMO_TOKEN_PREFIX.length);
  const dot = rest.indexOf('.');
  if (dot <= 0) return null;
  const payload = rest.slice(0, dot);
  const sig = rest.slice(dot + 1);
  const expected = crypto.createHmac('sha256', DEMO_TOKEN_SECRET).update(payload).digest('base64url');
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
      m?: 'user' | 'admin';
      r?: ActorRole;
      e?: string;
      u?: string;
      exp?: number;
    };
    if (!parsed.exp || Date.now() > parsed.exp) return null;
    if (parsed.m !== 'user' && parsed.m !== 'admin') return null;
    const role: ActorRole = parsed.m === 'admin' ? 'admin' : 'editor';
    return {
      authenticated: true,
      userId: parsed.u || (parsed.m === 'admin' ? 'usr_demo_admin' : 'usr_demo_user'),
      email: parsed.e || (parsed.m === 'admin' ? 'admin.demo@genuis-seo.com' : 'user.demo@genuis-seo.com'),
      role,
      organizationId: DEFAULT_ORG_UUID,
      source: 'demo_session',
      demoMode: parsed.m,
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

export async function resolveApiActor(
  req: Request
): Promise<{ ok: true; actor: VerifiedActor } | { ok: false; status: number; error: string }> {
  // 1. Explicit Authorization: Bearer header (signed demo token OR Supabase JWT)
  if (hasBearerAuthorizationHeader(req)) {
    const rawToken = extractBearerToken(req);
    if (rawToken && rawToken.startsWith(DEMO_TOKEN_PREFIX)) {
      const demoActor = verifyDemoSessionToken(rawToken);
      if (!demoActor) return { ok: false, status: 401, error: 'invalid_demo_token' };
      return { ok: true, actor: demoActor };
    }
    const verified = await verifySupabaseBearerToken(req);
    if (!verified) {
      return { ok: false, status: 401, error: 'invalid_token' };
    }
    return { ok: true, actor: verified };
  }

  // 2. Signed HttpOnly SSO session cookie from Geniis single-use code exchange
  const cookies = parseCookieHeader(req.headers.cookie);
  const sso = verifySsoSessionCookie(cookies['genuis_sso_session']);
  if (sso) {
    return {
      ok: true,
      actor: {
        authenticated: true,
        userId: 'sso_geniis',
        email: 'sso@geniis.bridge',
        role: 'editor',
        organizationId: DEFAULT_ORG_UUID,
        source: 'geniis_sso',
        ssoSiteId: sso.siteId,
      },
    };
  }

  // 3. Require authentication strictly in production or when ENFORCE_API_AUTH=true
  if (process.env.NODE_ENV === 'production' || process.env.ENFORCE_API_AUTH === 'true') {
    return { ok: false, status: 401, error: 'auth_required' };
  }

  // 4. Local sandbox fallback only in non-production environments when no auth header is sent
  return {
    ok: true,
    actor: {
      authenticated: false,
      userId: 'usr_owner_local',
      email: 'owner@genius-seo.local',
      role: 'owner',
      organizationId: DEFAULT_ORG_UUID,
      source: 'local_degraded',
    },
  };
}

export function requireApiActor(minRole: ActorRole = 'viewer') {
  return async (req: Request, res: Response, next: NextFunction) => {
    const resolved = await resolveApiActor(req);
    if (!resolved.ok) {
      return res.status(resolved.status).json({ ok: false, error: resolved.error });
    }

    const { actor } = resolved;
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

  const assignedRole: ActorRole = (count ?? 0) === 0 ? 'owner' : 'editor';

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
