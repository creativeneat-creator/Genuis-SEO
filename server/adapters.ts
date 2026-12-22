/**
 * Les 8 adaptateurs obligatoires définis dans le Cahier des Charges V1.0 (§3.4).
 * Chacun fonctionne en mode dégradé local lorsque la plateforme externe est absente.
 */
import type { SiteRecord } from '../shared/types.js';
import { store } from './store.js';
import { whatsAdsBridgeService } from './whatsadsBridge.js';
import { getGeniisBridgeSecret } from './security.js';

export interface IdentityProviderAdapter {
  readonly mode: 'supabase_auth' | 'local_degraded';
  getCurrentActor(): { userId: string; email: string; role: 'owner' | 'admin' | 'editor' | 'analyst' | 'viewer' };
}

export interface SiteRegistryAdapter {
  listActiveSites(): SiteRecord[];
  findById(siteId: string): SiteRecord | undefined;
  findByExternalId(externalId: string): SiteRecord | undefined;
}

export interface WhatsAdsIntegrationAdapter {
  isAvailable(): boolean;
  pullAssets(): Promise<{ pulled: number; mode: string }>;
}

export interface GeniisIntegrationAdapter {
  isAvailable(): boolean;
  getExposedTools(): string[];
}

export interface AuthorizationAdapter {
  canExecute(role: string, scope: string, humanApproved: boolean): { allowed: boolean; reason?: string };
}

export interface EventTransportAdapter {
  enqueue(target: 'whatsads' | 'geniis', eventType: string, assetId: string, idempotencyKey: string, payload: Record<string, unknown>): void;
}

export interface ProductEntitlementAdapter {
  checkQuota(resource: 'sites' | 'keywords' | 'credits', currentCount: number): { allowed: boolean; limit: number };
}

export interface AnalyticsSourceAdapter {
  getSourceLabel(source: 'genius' | 'ga4' | 'gsc' | 'bing' | 'yandex'): { label: string; connected: boolean };
}

export const SENSITIVE_HUMAN_SCOPES = new Set([
  'seo:content:publish',
  'seo:technical:apply',
  'page:delete',
  'media:delete',
  'metadata:bulk_edit',
  'canonical:modify',
  'robots:modify',
  'redirect:create',
  'url:change',
  'schema:critical_modify',
  'server:config_modify',
  'indexing:modify',
  'data:bulk_export',
]);

export const GENIIS_EXPOSED_TOOLS = [
  'run_seo_audit',
  'get_seo_summary',
  'get_search_performance',
  'get_keyword_opportunities',
  'get_technical_issues',
  'generate_content_brief',
  'create_content_draft',
  'propose_seo_fix',
  'apply_approved_seo_fix',
  'export_seo_report',
] as const;

export const identityProviderAdapter: IdentityProviderAdapter = {
  get mode() {
    return store.isSupabaseConfigured() ? 'supabase_auth' : 'local_degraded';
  },
  getCurrentActor() {
    return {
      userId: 'usr_owner_local',
      email: 'owner@genius-seo.local',
      role: 'owner',
    };
  },
};

export const siteRegistryAdapter: SiteRegistryAdapter = {
  listActiveSites: () => store.getSites(false),
  findById: (id) => store.getSiteById(id),
  findByExternalId: (extId) => store.getSiteByExternalId(extId),
};

export const whatsAdsIntegrationAdapter: WhatsAdsIntegrationAdapter = {
  isAvailable: () => whatsAdsBridgeService.isConfigured(),
  pullAssets: async () => {
    const r = await whatsAdsBridgeService.pullCanonicalAssets();
    return { pulled: r.pulled, mode: r.mode };
  },
};

export const geniisIntegrationAdapter: GeniisIntegrationAdapter = {
  isAvailable: () => Boolean(getGeniisBridgeSecret()),
  getExposedTools: () => [...GENIIS_EXPOSED_TOOLS],
};

export const authorizationAdapter: AuthorizationAdapter = {
  canExecute(role, scope, humanApproved) {
    if (role === 'agent' && SENSITIVE_HUMAN_SCOPES.has(scope) && !humanApproved) {
      return { allowed: false, reason: 'human_approval_required_for_sensitive_action' };
    }
    if (role === 'viewer' && scope !== 'seo:site:read' && scope !== 'seo:analytics:read') {
      return { allowed: false, reason: 'insufficient_role' };
    }
    return { allowed: true };
  },
};

export const eventTransportAdapter: EventTransportAdapter = {
  enqueue(targetProduct, eventType, canonicalAssetId, idempotencyKey, payload) {
    store.enqueueOutbox({ targetProduct, eventType, canonicalAssetId, idempotencyKey, payload });
  },
};

export const productEntitlementAdapter: ProductEntitlementAdapter = {
  checkQuota(resource, currentCount) {
    const plan = store.getActivePlanConfig();
    if (resource === 'sites') return { allowed: currentCount < plan.sitesLimit, limit: plan.sitesLimit };
    if (resource === 'keywords') return { allowed: currentCount < plan.keywordsLimit, limit: plan.keywordsLimit };
    return { allowed: store.getOrganization().creditsBalance > 0, limit: plan.creditsIncluded };
  },
};

export const analyticsSourceAdapter: AnalyticsSourceAdapter = {
  getSourceLabel(source) {
    if (source === 'genius') return { label: 'Genuis Analytics (natif sans cookie)', connected: true };
    if (source === 'ga4') return { label: 'Google Analytics 4 (OAuth officiel)', connected: Boolean(process.env.GOOGLE_OAUTH_CLIENT_ID) };
    if (source === 'gsc') return { label: 'Google Search Console (OAuth officiel)', connected: Boolean(process.env.GOOGLE_OAUTH_CLIENT_ID) };
    if (source === 'bing') return { label: 'Bing Webmaster Tools', connected: Boolean(process.env.BING_WEBMASTER_API_KEY) };
    return { label: 'Yandex Webmaster', connected: Boolean(process.env.YANDEX_WEBMASTER_TOKEN) };
  },
};
