import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { validateSafePublicUrl } from './security.js';
import { store } from './store.js';

export type GoogleService = 'ga4' | 'gsc';

interface PendingOAuthState {
  service: GoogleService;
  actorKey: string;
  codeVerifier: string;
  redirectUri: string;
  expiresAt: number;
}

interface StoredGoogleToken {
  service: GoogleService;
  accessToken: string;
  refreshToken?: string;
  expiresAt: number;
  scope: string;
  connectedAt: string;
  lastPropertyOrSite?: string;
  lastSyncAt?: string;
}

const OAUTH_STATES_PATH = path.resolve(process.cwd(), 'data', 'google-oauth-states.json');
const pendingStates = new Map<string, PendingOAuthState>();

function loadPendingStates() {
  try {
    if (!fs.existsSync(OAUTH_STATES_PATH)) return;
    const raw = JSON.parse(fs.readFileSync(OAUTH_STATES_PATH, 'utf8')) as Record<string, PendingOAuthState>;
    const now = Date.now();
    for (const [k, v] of Object.entries(raw || {})) {
      if (v && v.expiresAt > now) pendingStates.set(k, v);
    }
  } catch {
    // Ignore corrupt temp file
  }
}

function savePendingStates() {
  try {
    fs.mkdirSync(path.dirname(OAUTH_STATES_PATH), { recursive: true });
    const obj: Record<string, PendingOAuthState> = {};
    const now = Date.now();
    for (const [k, v] of pendingStates.entries()) {
      if (v.expiresAt > now) obj[k] = v;
    }
    const tmp = `${OAUTH_STATES_PATH}.${process.pid}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(obj), 'utf8');
    fs.renameSync(tmp, OAUTH_STATES_PATH);
  } catch {
    // Non-fatal in read-only runtimes
  }
}

loadPendingStates();

function scopedTokenKey(service: GoogleService, actorKey = 'local'): string {
  const safeActor = (actorKey || 'local').trim().toLowerCase().replace(/[^a-z0-9_.@-]/g, '_') || 'local';
  return `${service}::${safeActor}`;
}

function getToken(service: GoogleService, actorKey = 'local'): StoredGoogleToken | undefined {
  return store.getStoredGoogleToken(scopedTokenKey(service, actorKey)) as StoredGoogleToken | undefined;
}

function setToken(service: GoogleService, token: StoredGoogleToken, actorKey = 'local'): void {
  store.setStoredGoogleToken(scopedTokenKey(service, actorKey), token);
}

function deleteToken(service: GoogleService, actorKey = 'local'): void {
  store.deleteStoredGoogleToken(scopedTokenKey(service, actorKey));
}

const GOOGLE_SCOPES: Record<GoogleService, string> = {
  ga4: 'https://www.googleapis.com/auth/analytics.readonly',
  gsc: 'https://www.googleapis.com/auth/webmasters.readonly',
};

function base64Url(buf: Buffer): string {
  return buf.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function getGoogleOAuthConfig() {
  const clientId = process.env.GOOGLE_OAUTH_CLIENT_ID || '';
  const clientSecret = process.env.GOOGLE_OAUTH_CLIENT_SECRET || '';
  const configured = Boolean(clientId && clientSecret);
  return { clientId, clientSecret, configured };
}

export function getGoogleRedirectUri(appUrl: string): string {
  return `${appUrl.replace(/\/$/, '')}/api/connectors/google/callback`;
}

export function getConnectorsStatus(appUrl: string, actorKey = 'local') {
  const gCfg = getGoogleOAuthConfig();
  const redirectUri = getGoogleRedirectUri(appUrl);
  const ga4Token = getToken('ga4', actorKey);
  const gscToken = getToken('gsc', actorKey);
  const bingConfigured = Boolean(process.env.BING_WEBMASTER_API_KEY);
  const yandexConfigured = Boolean(process.env.YANDEX_WEBMASTER_TOKEN);

  return {
    redirectUri,
    googleOAuthConfigured: gCfg.configured,
    requiredGoogleEnvVars: ['GOOGLE_OAUTH_CLIENT_ID', 'GOOGLE_OAUTH_CLIENT_SECRET'],
    ga4: {
      configured: gCfg.configured,
      connected: Boolean(ga4Token),
      connectedAt: ga4Token?.connectedAt || null,
      lastPropertyId: ga4Token?.lastPropertyOrSite || null,
      lastSyncAt: ga4Token?.lastSyncAt || null,
      scope: GOOGLE_SCOPES.ga4,
      status: !gCfg.configured ? 'env_missing' : ga4Token ? 'connected' : 'ready_to_connect',
    },
    gsc: {
      configured: gCfg.configured,
      connected: Boolean(gscToken),
      connectedAt: gscToken?.connectedAt || null,
      lastSiteUrl: gscToken?.lastPropertyOrSite || null,
      lastSyncAt: gscToken?.lastSyncAt || null,
      scope: GOOGLE_SCOPES.gsc,
      status: !gCfg.configured ? 'env_missing' : gscToken ? 'connected' : 'ready_to_connect',
    },
    bing: {
      configured: bingConfigured,
      status: bingConfigured ? 'configured' : 'env_missing',
    },
    yandex: {
      configured: yandexConfigured,
      status: yandexConfigured ? 'configured' : 'env_missing',
    },
  };
}

export function createGoogleAuthorizeUrl(service: GoogleService, appUrl: string, actorKey = 'local') {
  const cfg = getGoogleOAuthConfig();
  const redirectUri = getGoogleRedirectUri(appUrl);
  if (!cfg.configured) {
    return {
      ok: false as const,
      configured: false,
      redirectUri,
      requiredEnvVars: ['GOOGLE_OAUTH_CLIENT_ID', 'GOOGLE_OAUTH_CLIENT_SECRET'],
      error: 'google_oauth_not_configured',
    };
  }

  // Cleanup expired CSRF states
  const now = Date.now();
  for (const [k, v] of pendingStates.entries()) {
    if (v.expiresAt < now) pendingStates.delete(k);
  }

  const state = base64Url(crypto.randomBytes(24));
  const codeVerifier = base64Url(crypto.randomBytes(48));
  const codeChallenge = base64Url(crypto.createHash('sha256').update(codeVerifier).digest());

  pendingStates.set(state, {
    service,
    actorKey: actorKey || 'local',
    codeVerifier,
    redirectUri,
    expiresAt: now + 10 * 60_000,
  });
  savePendingStates();

  const url = new URL('https://accounts.google.com/o/oauth2/v2/auth');
  url.searchParams.set('client_id', cfg.clientId);
  url.searchParams.set('redirect_uri', redirectUri);
  url.searchParams.set('response_type', 'code');
  url.searchParams.set('scope', GOOGLE_SCOPES[service]);
  url.searchParams.set('access_type', 'offline');
  url.searchParams.set('prompt', 'consent');
  url.searchParams.set('state', state);
  url.searchParams.set('code_challenge', codeChallenge);
  url.searchParams.set('code_challenge_method', 'S256');

  return {
    ok: true as const,
    configured: true,
    redirectUri,
    authUrl: url.toString(),
  };
}

export async function handleGoogleOAuthCallback(code: string, state: string) {
  const pending = pendingStates.get(state);
  pendingStates.delete(state); // One-time CSRF state consumption
  savePendingStates();

  if (!pending || Date.now() > pending.expiresAt) {
    return { ok: false as const, error: 'invalid_or_expired_oauth_state' };
  }

  const cfg = getGoogleOAuthConfig();
  if (!cfg.configured) {
    return { ok: false as const, error: 'google_oauth_not_configured' };
  }

  const body = new URLSearchParams({
    code,
    client_id: cfg.clientId,
    client_secret: cfg.clientSecret,
    redirect_uri: pending.redirectUri,
    grant_type: 'authorization_code',
    code_verifier: pending.codeVerifier,
  });

  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: body.toString(),
  });

  const json = (await res.json().catch(() => ({}))) as {
    access_token?: string;
    refresh_token?: string;
    expires_in?: number;
    scope?: string;
    error?: string;
  };

  if (!res.ok || !json.access_token) {
    store.logAdminAction(`oauth.${pending.service}.failed`, 'connector', `HTTP ${res.status} (${json.error || 'token_error'})`);
    return { ok: false as const, service: pending.service, error: json.error || 'oauth_token_exchange_failed' };
  }

  setToken(
    pending.service,
    {
      service: pending.service,
      accessToken: json.access_token,
      refreshToken: json.refresh_token,
      expiresAt: Date.now() + (json.expires_in || 3500) * 1000,
      scope: json.scope || GOOGLE_SCOPES[pending.service],
      connectedAt: new Date().toISOString(),
    },
    pending.actorKey
  );

  store.logAdminAction(`oauth.${pending.service}.connected`, 'connector', `PKCE vérifié, scope=${GOOGLE_SCOPES[pending.service]}`, pending.actorKey);
  return { ok: true as const, service: pending.service };
}

async function getValidAccessToken(service: GoogleService, actorKey = 'local'): Promise<string | null> {
  const token = getToken(service, actorKey);
  if (!token) return null;

  if (Date.now() < token.expiresAt - 60_000) {
    return token.accessToken;
  }

  const cfg = getGoogleOAuthConfig();
  if (!token.refreshToken || !cfg.configured) {
    deleteToken(service, actorKey);
    return null;
  }

  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: cfg.clientId,
      client_secret: cfg.clientSecret,
      refresh_token: token.refreshToken,
      grant_type: 'refresh_token',
    }).toString(),
  });

  const json = (await res.json().catch(() => ({}))) as { access_token?: string; expires_in?: number };
  if (!res.ok || !json.access_token) {
    deleteToken(service, actorKey);
    return null;
  }

  token.accessToken = json.access_token;
  token.expiresAt = Date.now() + (json.expires_in || 3500) * 1000;
  setToken(service, token, actorKey);
  return token.accessToken;
}

export async function disconnectGoogleConnector(service: GoogleService, actorKey = 'local') {
  const token = getToken(service, actorKey);
  deleteToken(service, actorKey);
  if (token?.accessToken) {
    await fetch(`https://oauth2.googleapis.com/revoke?token=${encodeURIComponent(token.accessToken)}`, {
      method: 'POST',
    }).catch((err) => console.warn(`[oauth] ${service} revoke failed:`, err instanceof Error ? err.message : String(err)));
  }
  store.logAdminAction(`oauth.${service}.revoked`, 'connector', 'Jeton supprimé côté serveur', actorKey);
  return { ok: true };
}

export async function fetchGa4Report(propertyId: string, actorKey = 'local') {
  if (!/^\d{5,20}$/.test(propertyId.trim())) {
    return { ok: false as const, status: 400, error: 'invalid_ga4_property_id' };
  }

  const accessToken = await getValidAccessToken('ga4', actorKey);
  if (!accessToken) {
    return { ok: false as const, status: 401, error: 'ga4_not_connected' };
  }

  const res = await fetch(`https://analyticsdata.googleapis.com/v1beta/properties/${propertyId.trim()}:runReport`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      dateRanges: [{ startDate: '30daysAgo', endDate: 'today' }],
      metrics: [
        { name: 'activeUsers' },
        { name: 'sessions' },
        { name: 'screenPageViews' },
        { name: 'conversions' },
      ],
    }),
  });

  const data = (await res.json().catch(() => ({}))) as {
    rows?: Array<{ metricValues?: Array<{ value?: string }> }>;
    error?: { message?: string };
  };

  if (!res.ok) {
    return { ok: false as const, status: res.status, error: data.error?.message || `GA4 HTTP ${res.status}` };
  }

  const values = data.rows?.[0]?.metricValues || [];
  const token = getToken('ga4', actorKey);
  if (token) {
    token.lastPropertyOrSite = propertyId.trim();
    token.lastSyncAt = new Date().toISOString();
    setToken('ga4', token, actorKey);
  }

  return {
    ok: true as const,
    source: 'ga4' as const,
    dataStatus: 'official' as const,
    propertyId: propertyId.trim(),
    period: '30d',
    fetchedAt: new Date().toISOString(),
    metrics: {
      activeUsers: Number(values[0]?.value || 0),
      sessions: Number(values[1]?.value || 0),
      screenPageViews: Number(values[2]?.value || 0),
      conversions: Number(values[3]?.value || 0),
    },
  };
}

export async function fetchSearchConsoleReport(siteUrl: string, actorKey = 'local') {
  const trimmed = (siteUrl || '').trim();
  let propertyKey = '';

  if (/^sc-domain:/i.test(trimmed)) {
    const domain = trimmed.slice('sc-domain:'.length).toLowerCase().trim();
    if (!/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/.test(domain)) {
      return { ok: false as const, status: 400, error: 'invalid_site_url' };
    }
    propertyKey = `sc-domain:${domain}`;
  } else {
    const safe = await validateSafePublicUrl(trimmed, { requireHttps: false });
    if (!safe.ok || !safe.normalizedUrl || !safe.parsed) {
      return { ok: false as const, status: 400, error: 'invalid_site_url' };
    }
    // Google Search Console requires a trailing slash for root URL-prefix properties
    propertyKey = safe.parsed.pathname === '/' ? `${safe.normalizedUrl}/` : safe.normalizedUrl;
  }

  const accessToken = await getValidAccessToken('gsc', actorKey);
  if (!accessToken) {
    return { ok: false as const, status: 401, error: 'gsc_not_connected' };
  }

  const endDate = new Date().toISOString().slice(0, 10);
  const startDate = new Date(Date.now() - 28 * 86_400_000).toISOString().slice(0, 10);
  const encodedSite = encodeURIComponent(propertyKey);

  const res = await fetch(`https://www.googleapis.com/webmasters/v3/sites/${encodedSite}/searchAnalytics/query`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      startDate,
      endDate,
      dimensions: ['query'],
      rowLimit: 25,
    }),
  });

  const data = (await res.json().catch(() => ({}))) as {
    rows?: Array<{ keys?: string[]; clicks?: number; impressions?: number; ctr?: number; position?: number }>;
    error?: { message?: string };
  };

  if (!res.ok) {
    return { ok: false as const, status: res.status, error: data.error?.message || `GSC HTTP ${res.status}` };
  }

  const token = getToken('gsc', actorKey);
  if (token) {
    token.lastPropertyOrSite = propertyKey;
    token.lastSyncAt = new Date().toISOString();
    setToken('gsc', token, actorKey);
  }

  return {
    ok: true as const,
    source: 'gsc' as const,
    dataStatus: 'official' as const,
    siteUrl: propertyKey,
    period: `${startDate} → ${endDate}`,
    fetchedAt: new Date().toISOString(),
    queries: (data.rows || []).map((r) => ({
      query: r.keys?.[0] || '',
      clicks: r.clicks || 0,
      impressions: r.impressions || 0,
      ctrPct: Number(((r.ctr || 0) * 100).toFixed(2)),
      position: Number((r.position || 0).toFixed(1)),
    })),
  };
}

export async function fetchBingQueryStats(siteUrl: string) {
  const apiKey = process.env.BING_WEBMASTER_API_KEY || '';
  if (!apiKey) {
    return { ok: false as const, status: 503, error: 'bing_api_key_not_configured' };
  }
  const safe = await validateSafePublicUrl(siteUrl, { requireHttps: false });
  if (!safe.ok || !safe.normalizedUrl) {
    return { ok: false as const, status: 400, error: 'invalid_site_url' };
  }

  const endpoint = `https://ssl.bing.com/webmaster/api.svc/json/GetQueryStats?siteUrl=${encodeURIComponent(safe.normalizedUrl)}&apikey=${encodeURIComponent(apiKey)}`;
  const res = await fetch(endpoint);
  const data = (await res.json().catch(() => ({}))) as {
    d?: Array<{ Query?: string; Clicks?: number; Impressions?: number; AvgClickPosition?: number }>;
    Message?: string;
  };
  if (!res.ok) {
    return { ok: false as const, status: res.status, error: data.Message || `Bing HTTP ${res.status}` };
  }
  return {
    ok: true as const,
    source: 'bing' as const,
    dataStatus: 'official' as const,
    siteUrl: safe.normalizedUrl,
    fetchedAt: new Date().toISOString(),
    queries: (data.d || []).slice(0, 25).map((r) => ({
      query: r.Query || '',
      clicks: r.Clicks || 0,
      impressions: r.Impressions || 0,
      position: r.AvgClickPosition || 0,
    })),
  };
}

export async function fetchYandexHosts() {
  const token = process.env.YANDEX_WEBMASTER_TOKEN || '';
  if (!token) {
    return { ok: false as const, status: 503, error: 'yandex_token_not_configured' };
  }
  const userRes = await fetch('https://api.webmaster.yandex.net/v4/user', {
    headers: { Authorization: `OAuth ${token}` },
  });
  const userJson = (await userRes.json().catch(() => ({}))) as { user_id?: number; error_message?: string };
  if (!userRes.ok || !userJson.user_id) {
    return { ok: false as const, status: userRes.status || 502, error: userJson.error_message || `Yandex HTTP ${userRes.status}` };
  }
  const hostsRes = await fetch(`https://api.webmaster.yandex.net/v4/user/${userJson.user_id}/hosts`, {
    headers: { Authorization: `OAuth ${token}` },
  });
  const hostsJson = (await hostsRes.json().catch(() => ({}))) as {
    hosts?: Array<{ host_id?: string; unicode_host_url?: string; verified?: boolean }>;
    error_message?: string;
  };
  if (!hostsRes.ok) {
    return { ok: false as const, status: hostsRes.status, error: hostsJson.error_message || `Yandex HTTP ${hostsRes.status}` };
  }
  return {
    ok: true as const,
    source: 'yandex' as const,
    dataStatus: 'official' as const,
    fetchedAt: new Date().toISOString(),
    hosts: (hostsJson.hosts || []).map((h) => ({
      hostId: h.host_id || '',
      url: h.unicode_host_url || '',
      verified: Boolean(h.verified),
    })),
  };
}
