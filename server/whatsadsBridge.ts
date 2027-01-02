import crypto from 'crypto';
import {
  computeHmacHex,
  getSessionSecret,
  getWhatsAdsBridgeSecret,
  safeCompareHex,
  validateSafePublicUrl,
  verifyBridgeSignature,
} from './security.js';
import { store } from './store.js';
import type {
  SiteRecord,
  WhatsAdsAutopilotProposal,
  WhatsAdsCampaignRecord,
  WhatsAdsCockpitStatus,
  WhatsAdsContextPrefill,
  WhatsAdsStudioMediaVariant,
  WhatsAdsWalletInfo,
  WhatsAdsWorthPrediction,
} from '../shared/types.js';

export const WHATSADS_OAUTH_SCOPES = [
  'wallet:read',
  'ai_studio:use',
  'campaigns:write',
  'campaigns:read',
  'analytics:read',
  'storefronts:read',
  'storefronts:write',
] as const;

export interface WhatsAdsAsset {
  canonical_site_id: string;
  asset_kind: 'local_store' | 'website' | 'landing_page' | 'domain';
  label: string;
  url: string;
  domain: string;
  country_code: string;
  verification_status?: string;
  seo_sync_status?: string;
  updated_at?: string;
}

export interface WhatsAdsBridgeEventPayload {
  event_type: 'seo.audit.completed' | 'seo.issue.detected' | 'seo.recommendation.created';
  canonical_asset_id: string;
  idempotency_key: string;
  payload: {
    overall_score: number;
    load_speed_ms: number;
    indexed_pages: number;
    critical_issues_count: number;
    top_keywords: string[];
  };
}

export interface WpEmbedSessionClaims {
  v: 1;
  sid: string;
  siteId: string;
  orgId: string;
  userId: string;
  domain: string;
  exp: number;
}

const PKCE_TTL_MS = 10 * 60 * 1000;
const WP_EMBED_TTL_MS = 4 * 60 * 60 * 1000;
const SAFE_ID_RE = /^[A-Za-z0-9._-]{2,128}$/;

export class WhatsAdsBridgeError extends Error {
  public readonly statusCode: number;
  public readonly code: string;
  constructor(code: string, message: string, statusCode = 502) {
    super(message);
    this.code = code;
    this.statusCode = statusCode;
  }
}

class WhatsAdsBridgeService {
  private failures = 0;
  private circuitOpenUntil = 0;

  public getClientId(): string {
    return (process.env.WHATSADS_CLIENT_ID || 'geniis_native_bridge').trim();
  }

  private getClientSecret(): string {
    return (process.env.WHATSADS_OAUTH_SECRET || '').trim();
  }

  private normalizeSafeHttpOriginUrl(raw?: string): string {
    const trimmed = (raw || '').trim().replace(/\/+$/, '');
    if (!trimmed) return '';
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
        return trimmed;
      }
    } catch {
      // ignore invalid URL
    }
    return '';
  }

  public getApiBaseUrl(): string {
    return (
      this.normalizeSafeHttpOriginUrl(process.env.WHATSADS_API_URL) ||
      this.normalizeSafeHttpOriginUrl(process.env.WHATSADS_URL) ||
      'https://whatsads.onrender.com'
    );
  }

  public getWebBaseUrl(): string {
    return (
      this.normalizeSafeHttpOriginUrl(process.env.WHATSADS_URL) ||
      this.normalizeSafeHttpOriginUrl(process.env.WHATSADS_API_URL) ||
      'https://whatsads.onrender.com'
    );
  }

  public getAllowedOrigins(): string[] {
    const set = new Set<string>();
    for (const candidate of [this.getApiBaseUrl(), this.getWebBaseUrl()]) {
      try {
        const u = new URL(candidate);
        if (u.protocol === 'https:' || u.protocol === 'http:') {
          set.add(u.origin);
        }
      } catch {
        // ignore invalid url
      }
    }
    if (set.size === 0) {
      set.add('https://whatsads.onrender.com');
    }
    return [...set];
  }

  public isConfigured(): boolean {
    return Boolean((process.env.WHATSADS_API_URL || process.env.WHATSADS_URL) && (getWhatsAdsBridgeSecret() || this.getClientSecret()));
  }

  public isWorkspaceEmbedEnabled(): boolean {
    return process.env.WHATSADS_WORKSPACE_EMBED === 'true' || Boolean(store.getFeatureFlags().whatsadsWorkspaceEmbed);
  }

  public isSsoTicketEnabled(): boolean {
    return process.env.WHATSADS_SSO_TICKET_ENABLED === 'true' || Boolean(store.getFeatureFlags().whatsadsSsoTicket);
  }

  public getOAuthSpecs() {
    const apiBase = this.getApiBaseUrl();
    return {
      clientId: this.getClientId(),
      authorizeEndpoint: `${apiBase}/api/v1/bridge/authorize`,
      tokenEndpoint: `${apiBase}/api/v1/bridge/token`,
      revokeEndpoint: `${apiBase}/api/v1/bridge/revoke`,
      pkceRequired: true,
      codeChallengeMethod: 'S256',
      scopes: [...WHATSADS_OAUTH_SCOPES],
    };
  }

  private cleanupExpiredSessions() {
    store.pruneExpiredWhatsAdsSessions();
  }

  public verifyIncomingWebhook(rawBody: string, signature?: string, timestamp?: string) {
    return verifyBridgeSignature({
      secret: getWhatsAdsBridgeSecret(),
      rawBody,
      signatureHeader: signature,
      timestampHeader: timestamp,
      requireTimestamp: false,
    });
  }

  private async fetchWithRetry(url: string, init: RequestInit, retries = 2): Promise<Response> {
    if (Date.now() < this.circuitOpenUntil) {
      throw new WhatsAdsBridgeError('whatsads_circuit_open', 'Passerelle WhatsAds temporairement saturée, nouvelle tentative dans quelques secondes.', 503);
    }
    let lastErr: unknown;
    for (let attempt = 0; attempt <= retries; attempt++) {
      try {
        const ctrl = new AbortController();
        const timer = setTimeout(() => ctrl.abort(), 9000);
        const res = await fetch(url, { ...init, signal: ctrl.signal });
        clearTimeout(timer);
        if (res.ok || (res.status < 500 && res.status !== 429)) {
          this.failures = 0;
          return res;
        }
        lastErr = new Error(`HTTP ${res.status}`);
      } catch (err) {
        lastErr = err;
      }
      if (attempt < retries) {
        await new Promise((r) => setTimeout(r, 250 * Math.pow(2, attempt)));
      }
    }
    this.failures += 1;
    if (this.failures >= 4) this.circuitOpenUntil = Date.now() + 30_000;
    throw new WhatsAdsBridgeError(
      'whatsads_network_error',
      lastErr instanceof Error ? lastErr.message : 'Erreur réseau vers WhatsAds',
      502
    );
  }

  // ============================================================================
  // OAuth 2.0 PKCE S256 (Zero secret on client / browser / WordPress)
  // ============================================================================
  public startOAuthPkce(params: {
    appBaseUrl: string;
    organizationId: string;
    userId: string;
    promptConsent?: boolean;
  }): { authorizeUrl: string; state: string; whatsadsOrigin: string; redirectUri: string } {
    this.cleanupExpiredSessions();
    const state = crypto.randomBytes(24).toString('base64url');
    const codeVerifier = crypto.randomBytes(48).toString('base64url');
    const codeChallenge = crypto.createHash('sha256').update(codeVerifier, 'ascii').digest('base64url');
    const redirectUri = `${params.appBaseUrl.replace(/\/+$/, '')}/api/whatsads/oauth/callback`;

    store.setWhatsAdsPendingPkce(state, {
      state,
      codeVerifier,
      redirectUri,
      organizationId: params.organizationId,
      userId: params.userId,
      createdAt: Date.now(),
      expiresAt: Date.now() + PKCE_TTL_MS,
    });

    const authUrl = new URL(`${this.getApiBaseUrl()}/api/v1/bridge/authorize`);
    authUrl.searchParams.set('response_type', 'code');
    authUrl.searchParams.set('client_id', this.getClientId());
    authUrl.searchParams.set('redirect_uri', redirectUri);
    authUrl.searchParams.set('scope', WHATSADS_OAUTH_SCOPES.join(' '));
    authUrl.searchParams.set('state', state);
    authUrl.searchParams.set('code_challenge', codeChallenge);
    authUrl.searchParams.set('code_challenge_method', 'S256');
    authUrl.searchParams.set('geniis_organization_id', params.organizationId);
    if (params.promptConsent) {
      authUrl.searchParams.set('prompt', 'consent');
    }

    return {
      authorizeUrl: authUrl.toString(),
      state,
      whatsadsOrigin: new URL(this.getApiBaseUrl()).origin,
      redirectUri,
    };
  }

  public async exchangeOAuthCode(params: { code: string; state: string }): Promise<{
    organizationId: string;
    accountLabel?: string;
    whatsadsOrgName?: string;
  }> {
    this.cleanupExpiredSessions();
    const pending = store.consumeWhatsAdsPendingPkce(params.state);
    if (!pending || pending.expiresAt <= Date.now()) {
      throw new WhatsAdsBridgeError('invalid_oauth_state', 'Session PKCE expirée ou invalide. Veuillez relancer la connexion.', 400);
    }

    const tokenEndpoint = `${this.getApiBaseUrl()}/api/v1/bridge/token`;
    const bodyPayload: Record<string, string> = {
      grant_type: 'authorization_code',
      client_id: this.getClientId(),
      code: params.code,
      redirect_uri: pending.redirectUri,
      code_verifier: pending.codeVerifier,
    };
    const secret = this.getClientSecret();
    if (secret) {
      bodyPayload.client_secret = secret;
    }

    const res = await this.fetchWithRetry(tokenEndpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify(bodyPayload),
    });

    const json = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    if (!res.ok || typeof json.access_token !== 'string' || !json.access_token) {
      const errMsg = String(json.error_description || json.message || json.error || `HTTP ${res.status}`);
      throw new WhatsAdsBridgeError('oauth_token_exchange_failed', errMsg, res.status >= 400 ? res.status : 502);
    }

    const expiresInSec = Number(json.expires_in || 3600);
    const whatsadsOrg = (json.organization as Record<string, unknown> | undefined) || {};
    const accountLabel = String(
      json.account_label || json.user_email || whatsadsOrg.name || json.whatsads_organization_name || 'Compte WhatsAds lié'
    );

    store.setStoredWhatsAdsToken(pending.organizationId, {
      organizationId: pending.organizationId,
      accessToken: json.access_token,
      refreshToken: typeof json.refresh_token === 'string' ? json.refresh_token : undefined,
      tokenType: typeof json.token_type === 'string' ? json.token_type : 'Bearer',
      expiresAt: Date.now() + Math.max(60, expiresInSec) * 1000,
      scope: typeof json.scope === 'string' ? json.scope : WHATSADS_OAUTH_SCOPES.join(' '),
      connectedAt: new Date().toISOString(),
      accountLabel,
      whatsadsOrgId: typeof json.whatsads_organization_id === 'string'
        ? json.whatsads_organization_id
        : typeof whatsadsOrg.id === 'string'
          ? whatsadsOrg.id
          : undefined,
      whatsadsOrgName: typeof whatsadsOrg.name === 'string' ? whatsadsOrg.name : accountLabel,
      needsReauth: false,
    });

    store.addAuditLog({
      sourceProduct: 'whatsads',
      endpoint: 'POST /api/v1/bridge/token',
      outcome: 'success',
      statusCode: 200,
      note: `Connexion OAuth PKCE S256 établie pour ${pending.organizationId}`,
    });

    return {
      organizationId: pending.organizationId,
      accountLabel,
      whatsadsOrgName: typeof whatsadsOrg.name === 'string' ? whatsadsOrg.name : accountLabel,
    };
  }

  public async ensureValidAccessToken(organizationId: string): Promise<string> {
    const stored = store.getStoredWhatsAdsToken(organizationId);
    if (!stored || !stored.accessToken) {
      throw new WhatsAdsBridgeError('whatsads_not_connected', 'Compte WhatsAds non lié.', 401);
    }
    if (stored.needsReauth) {
      throw new WhatsAdsBridgeError('whatsads_reauth_required', 'Votre session WhatsAds a expiré. Reconnectez-vous sans perdre votre brouillon.', 401);
    }
    if (stored.expiresAt > Date.now() + 60_000) {
      return stored.accessToken;
    }
    if (!stored.refreshToken) {
      store.markWhatsAdsNeedsReauth(organizationId, true);
      throw new WhatsAdsBridgeError('whatsads_reauth_required', 'Session WhatsAds expirée. Reconnectez votre compte en un clic.', 401);
    }

    const bodyPayload: Record<string, string> = {
      grant_type: 'refresh_token',
      client_id: this.getClientId(),
      refresh_token: stored.refreshToken,
    };
    const secret = this.getClientSecret();
    if (secret) bodyPayload.client_secret = secret;

    const res = await this.fetchWithRetry(`${this.getApiBaseUrl()}/api/v1/bridge/token`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify(bodyPayload),
    });

    const json = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    if (!res.ok || typeof json.access_token !== 'string' || !json.access_token) {
      store.markWhatsAdsNeedsReauth(organizationId, true);
      throw new WhatsAdsBridgeError('whatsads_reauth_required', 'Rafraîchissement de session refusé. Reconnectez votre compte WhatsAds.', 401);
    }

    const expiresInSec = Number(json.expires_in || 3600);
    store.setStoredWhatsAdsToken(organizationId, {
      ...stored,
      accessToken: json.access_token,
      refreshToken: typeof json.refresh_token === 'string' ? json.refresh_token : stored.refreshToken,
      expiresAt: Date.now() + Math.max(60, expiresInSec) * 1000,
      needsReauth: false,
    });
    return json.access_token;
  }

  public async revokeOAuthToken(organizationId: string): Promise<void> {
    const stored = store.getStoredWhatsAdsToken(organizationId);
    if (stored?.accessToken || stored?.refreshToken) {
      try {
        await this.fetchWithRetry(`${this.getApiBaseUrl()}/api/v1/bridge/revoke`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Accept: 'application/json',
            ...(stored.accessToken ? { Authorization: `Bearer ${stored.accessToken}` } : {}),
          },
          body: JSON.stringify({
            client_id: this.getClientId(),
            token: stored.refreshToken || stored.accessToken,
          }),
        });
      } catch {
        // Best-effort remote revoke; always clear local encrypted vault entry
      }
    }
    store.deleteStoredWhatsAdsToken(organizationId);
    store.addAuditLog({
      sourceProduct: 'whatsads',
      endpoint: 'POST /api/v1/bridge/revoke',
      outcome: 'success',
      statusCode: 200,
      note: `Connexion OAuth WhatsAds révoquée pour ${organizationId}`,
    });
  }

  private async requestWithToken<T = Record<string, unknown>>(
    organizationId: string,
    pathAndQuery: string,
    init: RequestInit = {}
  ): Promise<T> {
    let token = await this.ensureValidAccessToken(organizationId);
    const url = `${this.getApiBaseUrl()}${pathAndQuery.startsWith('/') ? pathAndQuery : `/${pathAndQuery}`}`;

    let res = await this.fetchWithRetry(url, {
      ...init,
      headers: {
        Accept: 'application/json',
        ...(init.body ? { 'Content-Type': 'application/json' } : {}),
        ...(init.headers || {}),
        Authorization: `Bearer ${token}`,
      },
    });

    // Retry once on 401 by attempting refresh
    if (res.status === 401) {
      const cur = store.getStoredWhatsAdsToken(organizationId);
      if (cur) {
        store.setStoredWhatsAdsToken(organizationId, { ...cur, expiresAt: 0 });
        token = await this.ensureValidAccessToken(organizationId);
        res = await this.fetchWithRetry(url, {
          ...init,
          headers: {
            Accept: 'application/json',
            ...(init.body ? { 'Content-Type': 'application/json' } : {}),
            ...(init.headers || {}),
            Authorization: `Bearer ${token}`,
          },
        });
      }
    }

    const json = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    if (!res.ok) {
      if (res.status === 401) {
        store.markWhatsAdsNeedsReauth(organizationId, true);
        throw new WhatsAdsBridgeError('whatsads_reauth_required', 'Session WhatsAds expirée. Veuillez vous reconnecter sans perdre votre brouillon.', 401);
      }
      const errMsg = String(json.message || json.error_description || json.error || `WhatsAds HTTP ${res.status}`);
      throw new WhatsAdsBridgeError(`whatsads_http_${res.status}`, errMsg, res.status);
    }
    return json as T;
  }

  // ============================================================================
  // Smart Status & Cockpit REST Bridge Endpoints
  // ============================================================================
  public async getCockpitStatus(organizationId: string): Promise<WhatsAdsCockpitStatus> {
    const stored = store.getStoredWhatsAdsToken(organizationId);
    const apiBase = this.getApiBaseUrl();
    const webBase = this.getWebBaseUrl();
    const whatsadsOrigin = new URL(webBase).origin;
    const baseStatus: WhatsAdsCockpitStatus = {
      connected: false,
      needsReauth: Boolean(stored?.needsReauth),
      authMode: 'not_connected',
      oauthConfigured: Boolean(apiBase && this.getClientId()),
      bridgeConfigured: this.isConfigured(),
      hasClientSecret: Boolean(this.getClientSecret()),
      whatsadsApiUrl: apiBase,
      whatsadsWebUrl: webBase,
      whatsadsOrigin,
      clientId: this.getClientId(),
      accountLabel: stored?.accountLabel,
      whatsadsOrganizationId: stored?.whatsadsOrgId,
      whatsadsOrganizationName: stored?.whatsadsOrgName,
      scopes: stored?.scope ? stored.scope.split(/\s+/).filter(Boolean) : [...WHATSADS_OAUTH_SCOPES],
      expiresAt: stored?.expiresAt,
      workspaceEmbedEnabled: this.isWorkspaceEmbedEnabled(),
      ssoTicketEnabled: this.isSsoTicketEnabled(),
      wallet: null,
    };

    if (!stored || !stored.accessToken) {
      return baseStatus;
    }

    try {
      const wallet = await this.fetchWallet(organizationId);
      return {
        ...baseStatus,
        connected: true,
        needsReauth: false,
        authMode: 'oauth_pkce',
        wallet,
      };
    } catch (err) {
      if (err instanceof WhatsAdsBridgeError && err.code === 'whatsads_reauth_required') {
        return {
          ...baseStatus,
          connected: false,
          needsReauth: true,
        };
      }
      // If token exists & isn't expired, keep connected cleanly even if wallet probe temporarily throttles
      return {
        ...baseStatus,
        connected: !stored.needsReauth && stored.expiresAt > Date.now(),
        authMode: !stored.needsReauth ? 'oauth_pkce' : 'not_connected',
      };
    }
  }

  public async fetchWallet(organizationId: string): Promise<WhatsAdsWalletInfo> {
    const raw = await this.requestWithToken<Record<string, unknown>>(organizationId, '/api/v1/bridge/geniis/wallet', {
      method: 'GET',
    });
    const w = (raw.wallet as Record<string, unknown> | undefined) || raw;
    return {
      balance: Number(w.balance ?? w.availableBalance ?? 0),
      currency: String(w.currency || 'USD'),
      escrowBalance: w.escrowBalance !== undefined ? Number(w.escrowBalance) : undefined,
      worthCredits: w.worthCredits !== undefined ? Number(w.worthCredits) : undefined,
      organizationName: typeof w.organizationName === 'string' ? w.organizationName : undefined,
    };
  }

  public async listCampaigns(organizationId: string): Promise<WhatsAdsCampaignRecord[]> {
    const raw = await this.requestWithToken<Record<string, unknown>>(
      organizationId,
      `/api/v1/bridge/geniis/campaigns?geniisOrganizationId=${encodeURIComponent(organizationId)}`,
      { method: 'GET' }
    );
    const arr = Array.isArray(raw.campaigns) ? raw.campaigns : Array.isArray(raw.data) ? raw.data : [];
    return arr.map((item) => {
      const c = item as Record<string, unknown>;
      const metrics = (c.metrics as Record<string, unknown> | undefined) || {};
      return {
        id: String(c.id || c.campaignId || ''),
        title: String(c.title || c.name || 'Campagne WhatsAds'),
        status: String(c.status || 'active'),
        sources: Array.isArray(c.sources) ? (c.sources as WhatsAdsCampaignRecord['sources']) : ['whatsapp_status'],
        objective: typeof c.objective === 'string' ? c.objective : undefined,
        destinationUrl: typeof c.destinationUrl === 'string' ? c.destinationUrl : typeof c.targetUrl === 'string' ? c.targetUrl : undefined,
        budgetAmount: c.budgetAmount !== undefined ? Number(c.budgetAmount) : c.budget !== undefined ? Number(c.budget) : undefined,
        budgetCurrency: typeof c.budgetCurrency === 'string' ? c.budgetCurrency : 'USD',
        spentAmount: Number(c.spentAmount ?? metrics.spent ?? 0),
        impressions: Number(c.impressions ?? metrics.impressions ?? 0),
        worthVerifiedViews: Number(c.worthVerifiedViews ?? c.verifiedViews ?? metrics.worthVerifiedViews ?? 0),
        clicks: Number(c.clicks ?? metrics.clicks ?? 0),
        leads: Number(c.leads ?? metrics.leads ?? 0),
        createdAt: typeof c.createdAt === 'string' ? c.createdAt : undefined,
        updatedAt: typeof c.updatedAt === 'string' ? c.updatedAt : undefined,
      };
    });
  }

  public async getCampaignStats(organizationId: string, campaignId: string) {
    if (!SAFE_ID_RE.test(campaignId)) {
      throw new WhatsAdsBridgeError('invalid_campaign_id', 'Identifiant de campagne invalide.', 400);
    }
    return this.requestWithToken<Record<string, unknown>>(
      organizationId,
      `/api/v1/bridge/geniis/campaigns/${encodeURIComponent(campaignId)}/stats`,
      { method: 'GET' }
    );
  }

  public async predictWorth(
    organizationId: string,
    payload: {
      sources: string[];
      objective: string;
      budgetAmount: number;
      budgetCurrency: string;
      durationDays: number;
      targetCountries?: string;
    }
  ): Promise<WhatsAdsWorthPrediction> {
    const qs = new URLSearchParams({
      sources: payload.sources.join(','),
      objective: payload.objective,
      budgetAmount: String(payload.budgetAmount),
      budgetCurrency: payload.budgetCurrency,
      durationDays: String(payload.durationDays),
      ...(payload.targetCountries ? { targetCountries: payload.targetCountries } : {}),
    });
    const raw = await this.requestWithToken<Record<string, unknown>>(
      organizationId,
      `/api/v1/bridge/geniis/predict-worth?${qs.toString()}`,
      { method: 'GET' }
    );
    const p = (raw.prediction as Record<string, unknown> | undefined) || raw;
    return {
      estimatedViews: Number(p.estimatedViews ?? p.views ?? 0),
      estimatedVerifiedWorthViews: Number(p.estimatedVerifiedWorthViews ?? p.verifiedViews ?? 0),
      estimatedClicks: Number(p.estimatedClicks ?? p.clicks ?? 0),
      estimatedLeads: Number(p.estimatedLeads ?? p.leads ?? 0),
      estimatedCostPerVerifiedView: Number(p.estimatedCostPerVerifiedView ?? p.cpv ?? 0),
      confidenceScore: Number(p.confidenceScore ?? p.confidence ?? 0),
      recommendedBudget: p.recommendedBudget !== undefined ? Number(p.recommendedBudget) : undefined,
      currency: typeof p.currency === 'string' ? p.currency : payload.budgetCurrency,
    };
  }

  public async generateStudioMedia(
    organizationId: string,
    payload: {
      prompt: string;
      aspectRatio: '1:1' | '4:5' | '9:16' | '16:9';
      style?: string;
      title?: string;
      destinationUrl?: string;
      focusKeyword?: string;
      productPrice?: string;
      variantsCount?: number;
    }
  ): Promise<{ variants: WhatsAdsStudioMediaVariant[] }> {
    const raw = await this.requestWithToken<Record<string, unknown>>(
      organizationId,
      '/api/v1/bridge/geniis/studio/generate',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    );
    const arr = Array.isArray(raw.variants)
      ? raw.variants
      : Array.isArray(raw.assets)
        ? raw.assets
        : raw.url
          ? [raw]
          : [];
    const variants: WhatsAdsStudioMediaVariant[] = arr
      .map((item, idx) => {
        const v = item as Record<string, unknown>;
        const mediaUrl = String(v.url || v.mediaUrl || '');
        if (!mediaUrl || !/^https?:\/\//i.test(mediaUrl)) return null;
        return {
          id: String(v.id || `studio_${idx + 1}`),
          url: mediaUrl,
          thumbnailUrl: typeof v.thumbnailUrl === 'string' ? v.thumbnailUrl : mediaUrl,
          aspectRatio: (v.aspectRatio as WhatsAdsStudioMediaVariant['aspectRatio']) || payload.aspectRatio,
          caption: typeof v.caption === 'string' ? v.caption : undefined,
          headline: typeof v.headline === 'string' ? v.headline : undefined,
          source: 'studio_crea',
        };
      })
      .filter(Boolean) as WhatsAdsStudioMediaVariant[];

    return { variants };
  }

  public async prepareCampaign(organizationId: string, payload: Record<string, unknown>) {
    const raw = await this.requestWithToken<Record<string, unknown>>(
      organizationId,
      '/api/v1/bridge/geniis/prepare-campaign',
      {
        method: 'POST',
        body: JSON.stringify({
          ...payload,
          geniisOrganizationId: organizationId,
        }),
      }
    );
    const intentId = String(raw.intentId || raw.intent_id || raw.id || '');
    const webBase = this.getWebBaseUrl();
    const isStorefront =
      String(raw.kind || raw.intentType || payload.intentType || payload.kind || '').toLowerCase() === 'storefront';
    const safeCheckoutUrl = SAFE_ID_RE.test(intentId)
      ? `${webBase}/bridge/${isStorefront ? 'storefront' : 'checkout'}/${encodeURIComponent(intentId)}`
      : '';
    return {
      intentId,
      kind: isStorefront ? 'storefront' : 'checkout',
      checkoutUrl: safeCheckoutUrl,
      whatsadsOrigin: new URL(webBase).origin,
      summary: raw.summary || null,
    };
  }

  public async retargetFromSeo(organizationId: string, payload: Record<string, unknown>) {
    return this.requestWithToken<Record<string, unknown>>(
      organizationId,
      '/api/v1/bridge/geniis/retarget-from-seo',
      {
        method: 'POST',
        body: JSON.stringify({
          ...payload,
          geniisOrganizationId: organizationId,
        }),
      }
    );
  }

  public async listAutopilotProposals(organizationId: string): Promise<WhatsAdsAutopilotProposal[]> {
    const raw = await this.requestWithToken<Record<string, unknown>>(
      organizationId,
      `/api/v1/bridge/geniis/autopilot/proposals?geniisOrganizationId=${encodeURIComponent(organizationId)}`,
      { method: 'GET' }
    );
    const arr = Array.isArray(raw.proposals) ? raw.proposals : Array.isArray(raw.data) ? raw.data : [];
    return arr.map((item) => {
      const p = item as Record<string, unknown>;
      return {
        id: String(p.id || ''),
        campaignId: typeof p.campaignId === 'string' ? p.campaignId : undefined,
        campaignTitle: typeof p.campaignTitle === 'string' ? p.campaignTitle : undefined,
        title: String(p.title || p.action || 'Recommandation Autopilot'),
        rationale: String(p.rationale || p.reason || p.summary || ''),
        expectedImpact: typeof p.expectedImpact === 'string' ? p.expectedImpact : undefined,
        priority: p.priority === 'high' || p.priority === 'medium' || p.priority === 'low' ? p.priority : 'medium',
        status: (p.status as WhatsAdsAutopilotProposal['status']) || 'pending',
        createdAt: typeof p.createdAt === 'string' ? p.createdAt : undefined,
      };
    });
  }

  public async decideAutopilotProposal(
    organizationId: string,
    proposalId: string,
    decision: 'approve' | 'reject',
    note?: string
  ) {
    if (!SAFE_ID_RE.test(proposalId)) {
      throw new WhatsAdsBridgeError('invalid_proposal_id', 'Identifiant de proposition invalide.', 400);
    }
    return this.requestWithToken<Record<string, unknown>>(
      organizationId,
      `/api/v1/bridge/geniis/autopilot/proposals/${encodeURIComponent(proposalId)}/decide`,
      {
        method: 'POST',
        body: JSON.stringify({ decision, proposalId, ...(note ? { note } : {}) }),
      }
    );
  }

  public async runAutopilotCheck(organizationId: string, campaignId?: string) {
    return this.requestWithToken<Record<string, unknown>>(
      organizationId,
      '/api/v1/bridge/geniis/autopilot-check',
      {
        method: 'POST',
        body: JSON.stringify({
          geniisOrganizationId: organizationId,
          ...(campaignId ? { campaignId } : {}),
        }),
      }
    );
  }

  public async createSsoLaunchUrl(organizationId: string, targetPath = '/dashboard'): Promise<{
    mode: 'sso_ticket' | 'fallback';
    url: string;
  }> {
    const webBase = this.getWebBaseUrl();
    const safeTarget = /^\/(?!\/|\\)/.test(targetPath) ? targetPath : '/dashboard';
    const fallbackUrl = `${webBase}${safeTarget}`;

    if (!this.isSsoTicketEnabled()) {
      return { mode: 'fallback', url: fallbackUrl };
    }

    try {
      const stored = store.getStoredWhatsAdsToken(organizationId);
      if (!stored?.accessToken) {
        return { mode: 'fallback', url: fallbackUrl };
      }
      const res = await this.fetchWithRetry(`${this.getApiBaseUrl()}/api/v1/bridge/sso-ticket`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          Authorization: `Bearer ${stored.accessToken}`,
        },
        body: JSON.stringify({
          geniisOrganizationId: organizationId,
          redirectTo: safeTarget,
        }),
      });
      if (!res.ok) {
        return { mode: 'fallback', url: fallbackUrl };
      }
      const data = (await res.json().catch(() => ({}))) as { ticket?: string; url?: string };
      if (data.ticket && SAFE_ID_RE.test(data.ticket)) {
        const ssoUrl = new URL(`${webBase}/bridge/sso`);
        ssoUrl.searchParams.set('ticket', data.ticket);
        if (safeTarget !== '/dashboard') ssoUrl.searchParams.set('redirect', safeTarget);
        return { mode: 'sso_ticket', url: ssoUrl.toString() };
      }
      return { mode: 'fallback', url: fallbackUrl };
    } catch {
      return { mode: 'fallback', url: fallbackUrl };
    }
  }

  public getWorkspaceEmbedUrl(organizationId: string, context?: WhatsAdsContextPrefill): {
    active: boolean;
    workspaceUrl?: string;
    whatsadsOrigin: string;
  } {
    const webBase = this.getWebBaseUrl();
    const whatsadsOrigin = new URL(webBase).origin;
    if (!this.isWorkspaceEmbedEnabled()) {
      return { active: false, whatsadsOrigin };
    }
    const url = new URL(`${webBase}/bridge/workspace`);
    url.searchParams.set('geniisOrganizationId', organizationId);
    if (context?.sourceUrl) url.searchParams.set('sourceUrl', context.sourceUrl);
    if (context?.title) url.searchParams.set('title', context.title);
    if (context?.focusKeyword) url.searchParams.set('keyword', context.focusKeyword);
    if (context?.productPrice) url.searchParams.set('price', context.productPrice);
    if (typeof context?.seoScore === 'number') url.searchParams.set('seoScore', String(context.seoScore));
    return {
      active: true,
      workspaceUrl: url.toString(),
      whatsadsOrigin,
    };
  }

  // ============================================================================
  // Signed WordPress Embed Session (Zero client secret / token exposed to WP)
  // ============================================================================
  public createWpEmbedSession(params: {
    site: SiteRecord;
    prefill: WhatsAdsContextPrefill;
  }): { embedToken: string; expiresAt: number } {
    this.cleanupExpiredSessions();
    const sid = `wpe_${crypto.randomBytes(12).toString('hex')}`;
    const exp = Date.now() + WP_EMBED_TTL_MS;
    const claims: WpEmbedSessionClaims = {
      v: 1,
      sid,
      siteId: params.site.id,
      orgId: params.site.organizationId || store.getOrganization().id,
      userId: `wp:${params.site.id}`,
      domain: params.site.normalizedDomain,
      exp,
    };
    const encoded = Buffer.from(JSON.stringify(claims), 'utf8').toString('base64url');
    const sig = computeHmacHex(getSessionSecret(), `wp_embed.${encoded}`);
    store.setWhatsAdsWpPrefill(sid, { prefill: params.prefill, expiresAt: exp });
    return {
      embedToken: `wt_v1.${encoded}.${sig}`,
      expiresAt: exp,
    };
  }

  public verifyWpEmbedToken(rawToken?: string): {
    claims: WpEmbedSessionClaims;
    prefill: WhatsAdsContextPrefill | null;
  } | null {
    if (!rawToken || !rawToken.startsWith('wt_v1.')) return null;
    const parts = rawToken.split('.');
    if (parts.length !== 3) return null;
    const [, encoded, sig] = parts;
    const expected = computeHmacHex(getSessionSecret(), `wp_embed.${encoded}`);
    if (!safeCompareHex(sig, expected)) return null;
    try {
      const claims = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as WpEmbedSessionClaims;
      if (!claims?.sid || !claims?.siteId || !claims?.orgId || !claims?.exp || claims.exp <= Date.now()) {
        return null;
      }
      const prefill = store.getWhatsAdsWpPrefill(claims.sid);
      return {
        claims,
        prefill,
      };
    } catch {
      return null;
    }
  }

  // ============================================================================
  // Legacy & Inbound Bridge Sync (Assets + SEO Events)
  // ============================================================================
  public async pullCanonicalAssets(): Promise<{ pulled: number; provisioned: SiteRecord[]; mode: string }> {
    const baseUrl = this.getApiBaseUrl();
    const secret = getWhatsAdsBridgeSecret();

    if (!process.env.WHATSADS_API_URL || !secret) {
      store.addAuditLog({
        sourceProduct: 'whatsads',
        endpoint: 'GET /api/v1/bridge/assets',
        outcome: 'success',
        statusCode: 200,
        note: 'Pull différé : WHATSADS_API_URL ou secret absent (mode autonome actif)',
      });
      return { pulled: 0, provisioned: [], mode: 'autonomous_standby' };
    }

    const timestamp = String(Math.floor(Date.now() / 1000));
    const sig = computeHmacHex(secret, `${timestamp}.`);
    const res = await this.fetchWithRetry(`${baseUrl}/api/v1/bridge/assets`, {
      method: 'GET',
      headers: {
        'x-geniis-signature': sig,
        'x-geniis-timestamp': timestamp,
        Accept: 'application/json',
      },
    });

    if (!res.ok) {
      store.addAuditLog({
        sourceProduct: 'whatsads',
        endpoint: 'GET /api/v1/bridge/assets',
        outcome: 'error',
        statusCode: res.status,
        note: `Erreur pull périodique WhatsAds HTTP ${res.status}`,
      });
      throw new Error(`WhatsAds API HTTP ${res.status}`);
    }

    const data = (await res.json()) as { assets?: WhatsAdsAsset[] };
    const assets = Array.isArray(data.assets) ? data.assets : [];
    const provisioned: SiteRecord[] = [];
    for (const asset of assets) {
      const site = await this.provisionAsset(asset);
      if (site) provisioned.push(site);
    }

    store.addAuditLog({
      sourceProduct: 'whatsads',
      endpoint: 'GET /api/v1/bridge/assets',
      outcome: 'success',
      statusCode: 200,
      note: `${provisioned.length} actif(s) synchronisé(s) depuis WhatsAds`,
    });
    return { pulled: assets.length, provisioned, mode: 'live' };
  }

  public async provisionAsset(asset: WhatsAdsAsset): Promise<SiteRecord | null> {
    const safeUrl = await validateSafePublicUrl(asset.url, { requireHttps: true, resolveDns: true });
    if (!safeUrl.ok || !safeUrl.normalizedUrl || !safeUrl.normalizedDomain) return null;

    const city = asset.asset_kind === 'local_store'
      ? asset.label.replace(/^Boutique\s+/i, '').split(' ')[0]
      : undefined;

    const site = store.upsertSite({
      siteName: asset.label,
      normalizedDomain: safeUrl.normalizedDomain,
      siteUrl: safeUrl.normalizedUrl,
      assetKind: asset.asset_kind || 'website',
      provider: asset.asset_kind === 'local_store' ? 'WhatsAds Storefront' : 'WhatsAds Web',
      language: 'fr',
      countryCode: (asset.country_code || 'BJ').toUpperCase(),
      sourceProduct: 'whatsads',
      externalSiteId: asset.canonical_site_id,
      city,
    });

    // Automatically mirror the WhatsAds storefront/asset into Liens & Réseaux (no manual re-creation needed)
    store.syncWhatsAdsStorefrontSmartLink({
      storefrontId: asset.canonical_site_id || site.id,
      organizationId: site.organizationId,
      siteId: site.id,
      title: asset.label,
      url: safeUrl.normalizedUrl,
      channelLabel: asset.asset_kind === 'local_store' ? 'Vitrine locale WhatsAds' : 'Site synchronisé WhatsAds',
    });

    const sb = store.getSupabaseClient();
    if (sb) {
      const schemaJsonLd = asset.asset_kind === 'local_store'
        ? {
            '@context': 'https://schema.org',
            '@type': 'LocalBusiness',
            name: asset.label,
            url: safeUrl.normalizedUrl,
            address: {
              '@type': 'PostalAddress',
              addressLocality: city || 'Cotonou',
              addressCountry: (asset.country_code || 'BJ').toUpperCase(),
            },
          }
        : {
            '@context': 'https://schema.org',
            '@type': 'WebSite',
            name: asset.label,
            url: safeUrl.normalizedUrl,
          };

      Promise.resolve(
        sb.from('integrated_properties').upsert(
          {
            id: site.id,
            canonical_site_id: asset.canonical_site_id,
            source_platform: 'whatsads',
            asset_kind: asset.asset_kind || 'website',
            label: asset.label,
            url: safeUrl.normalizedUrl,
            domain: safeUrl.normalizedDomain,
            country_code: (asset.country_code || 'BJ').toUpperCase(),
            city: city || null,
            schema_jsonld: schemaJsonLd,
            indexability_ok: true,
            sync_status: 'active',
            updated_at: new Date().toISOString(),
          },
          { onConflict: 'canonical_site_id' }
        )
      )
        .then(({ error }) => {
          if (error) console.warn(`[Supabase upsert warning] integrated_properties: ${error.message}`);
        })
        .catch((err) => {
          console.warn('[Supabase upsert error] integrated_properties:', err instanceof Error ? err.message : String(err));
        });
    }

    return site;
  }

  public async dispatchSeoEvent(event: WhatsAdsBridgeEventPayload) {
    const outboxItem = store.enqueueOutbox({
      targetProduct: 'whatsads',
      eventType: event.event_type,
      canonicalAssetId: event.canonical_asset_id,
      idempotencyKey: event.idempotency_key,
      payload: event.payload as unknown as Record<string, unknown>,
    });

    const baseUrl = this.getApiBaseUrl();
    const secret = getWhatsAdsBridgeSecret();
    if (!process.env.WHATSADS_API_URL || !secret) {
      return { queued: true, sent: false, outboxItem, reason: 'whatsads_not_configured' };
    }

    const body = JSON.stringify(event);
    const sig = computeHmacHex(secret, body);
    try {
      const res = await this.fetchWithRetry(`${baseUrl}/api/v1/bridge/assets/events`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-geniis-signature': sig,
        },
        body,
      });
      if (res.ok) {
        store.updateOutboxStatus(outboxItem.id, 'sent');
        return { queued: true, sent: true, outboxItem };
      }
      store.updateOutboxStatus(outboxItem.id, 'failed', `HTTP ${res.status}`);
      return { queued: true, sent: false, outboxItem, reason: `HTTP ${res.status}` };
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erreur réseau';
      store.updateOutboxStatus(outboxItem.id, 'failed', msg);
      return { queued: true, sent: false, outboxItem, reason: msg };
    }
  }
}

export const whatsAdsBridgeService = new WhatsAdsBridgeService();
