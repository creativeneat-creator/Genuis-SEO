import { computeHmacHex, getWhatsAdsBridgeSecret, validateSafePublicUrl, verifyBridgeSignature } from './security.js';
import { store } from './store.js';
import type { SiteRecord } from '../shared/types.js';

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

class WhatsAdsBridgeService {
  private failures = 0;
  private circuitOpenUntil = 0;
  public readonly clientId = process.env.WHATSADS_CLIENT_ID || 'geniis_native_bridge';

  private getBaseUrl(): string {
    return (process.env.WHATSADS_API_URL || '').replace(/\/$/, '');
  }

  public isConfigured(): boolean {
    return Boolean(this.getBaseUrl() && getWhatsAdsBridgeSecret());
  }

  public getOAuthSpecs() {
    const base = this.getBaseUrl() || 'https://whatsads.onrender.com';
    return {
      clientId: this.clientId,
      authorizeEndpoint: `${base}/api/v1/bridge/authorize`,
      tokenEndpoint: `${base}/api/v1/bridge/token`,
      pkceRequired: true,
      scopes: ['assets:read', 'seo:events:write'],
    };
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

  private async fetchWithRetry(url: string, init: RequestInit, retries = 3): Promise<Response> {
    if (Date.now() < this.circuitOpenUntil) {
      throw new Error('Circuit breaker WhatsAds ouvert temporairement');
    }
    let lastErr: unknown;
    for (let attempt = 0; attempt < retries; attempt++) {
      try {
        const ctrl = new AbortController();
        const timer = setTimeout(() => ctrl.abort(), 7000);
        const res = await fetch(url, { ...init, signal: ctrl.signal });
        clearTimeout(timer);
        if (res.ok) {
          this.failures = 0;
          return res;
        }
        if (res.status < 500 && res.status !== 429) return res;
        lastErr = new Error(`HTTP ${res.status}`);
      } catch (err) {
        lastErr = err;
      }
      await new Promise((r) => setTimeout(r, 300 * Math.pow(2, attempt)));
    }
    this.failures += 1;
    if (this.failures >= 3) this.circuitOpenUntil = Date.now() + 60_000;
    throw lastErr instanceof Error ? lastErr : new Error('Échec réseau WhatsAds');
  }

  public async pullCanonicalAssets(): Promise<{ pulled: number; provisioned: SiteRecord[]; mode: string }> {
    const baseUrl = this.getBaseUrl();
    const secret = getWhatsAdsBridgeSecret();

    if (!baseUrl || !secret) {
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

      sb.from('integrated_properties')
        .upsert(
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
        .then(() => {});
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

    const baseUrl = this.getBaseUrl();
    const secret = getWhatsAdsBridgeSecret();
    if (!baseUrl || !secret) {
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
