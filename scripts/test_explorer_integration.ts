import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { spawn, type ChildProcess } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import {
  assertNoConfidentialSeoFields,
  EXPLORER_CONTRACT_VERSION,
  ExplorerAddressSchema,
  ExplorerResourceSchema,
  formatExplorerNamespacedId,
  getCountryAdminLabels,
} from '../shared/explorerContracts.js';
import { computeHmacHex, verifyBridgeV1Signature } from '../server/security.js';
import { sanitizeResourceForPublicView } from '../server/explorerService.js';

const TEST_BRIDGE_SECRET = 'explorer_verify_hmac_secret_9876543210';
const TEST_KEY_ID = 'genius-seo-explorer-v1';
const TEST_SESSION_SECRET = 'explorer_test_session_signing_secret_0123456789';
const DEFAULT_ORG_ID = '00000000-0000-4000-8000-000000000001';

function mintSessionToken(actor: { userId: string; email: string; role: 'editor' | 'admin' | 'viewer'; organizationId?: string }): string {
  const payload = Buffer.from(
    JSON.stringify({
      u: actor.userId,
      e: actor.email,
      r: actor.role,
      o: actor.organizationId || DEFAULT_ORG_ID,
      iat: Date.now(),
      exp: Date.now() + 24 * 60 * 60 * 1000,
    }),
    'utf8'
  ).toString('base64url');
  const sig = crypto.createHmac('sha256', TEST_SESSION_SECRET).update(payload).digest('base64url');
  return `gusr_v1.${payload}.${sig}`;
}

let passed = 0;

async function test(name: string, fn: () => Promise<void> | void) {
  try {
    await fn();
    passed += 1;
    console.log(`PASS: ${name}`);
  } catch (err) {
    console.error(`FAIL: ${name}`);
    console.error(err);
    process.exitCode = 1;
    throw err;
  }
}

function getFreePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.unref();
    srv.on('error', reject);
    srv.listen(0, '127.0.0.1', () => {
      const addr = srv.address();
      const port = typeof addr === 'object' && addr ? addr.port : 3199;
      srv.close(() => resolve(port));
    });
  });
}

async function waitForHealth(baseUrl: string, timeoutMs = 15000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const r = await fetch(`${baseUrl}/api/health`);
      if (r.ok) return;
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`Timeout waiting for ${baseUrl}/api/health`);
}

function signWebhookHeaders(
  secret: string,
  rawBody: string,
  overrides?: { timestamp?: string; nonce?: string; keyId?: string; signature?: string }
) {
  const timestamp = overrides?.timestamp ?? String(Math.floor(Date.now() / 1000));
  const nonce = overrides?.nonce ?? `expnonce_${crypto.randomBytes(8).toString('hex')}`;
  const keyId = overrides?.keyId ?? TEST_KEY_ID;
  const sig = overrides?.signature ?? `sha256=${computeHmacHex(secret, `${timestamp}.${nonce}.${rawBody}`)}`;
  return {
    'Content-Type': 'application/json',
    'X-Genuis-Bridge-Version': 'v1',
    'X-Genuis-Key-Id': keyId,
    'X-Genuis-Timestamp': timestamp,
    'X-Genuis-Nonce': nonce,
    'X-Genuis-Signature': sig,
  };
}

async function main() {
  console.log('=== GENIUS EXPLORER — Suite de Tests Croisés, Sécurité & Conformité ===');

  // 1. Tests unitaires de contrats, labels adaptatifs et confidentialité SEO/GPS
  await test('Unit 1: Contrats versionnés, identifiants namespaced et labels pays adaptatifs', () => {
    assert.equal(EXPLORER_CONTRACT_VERSION, '1.0.0');
    assert.equal(formatExplorerNamespacedId('whatsads', 'product', '12345'), 'whatsads:product:12345');
    assert.equal(formatExplorerNamespacedId('geniis', 'ai_agent', 'ag_01'), 'geniis:ai_agent:ag_01');
    assert.equal(formatExplorerNamespacedId('genius-seo', 'website', 'site_77'), 'genius-seo:website:site_77');

    assert.equal(getCountryAdminLabels('BJ').level1Fr, 'Département');
    assert.equal(getCountryAdminLabels('TG').level1Fr, 'Région');
    assert.equal(getCountryAdminLabels('US').level1Fr, 'État');
    assert.equal(getCountryAdminLabels('CA').level1Fr, 'Province / Territoire');
  });

  await test('Unit 2: Bloqueur strict de données SEO confidentielles (audits, mots-clés, trafic)', () => {
    const check = assertNoConfidentialSeoFields({
      title: 'Site Public',
      audits: [{ criticalCount: 4 }],
      keywords: [{ term: 'secret seo kw' }],
      privateHomeCoordinates: { lat: 6.37, lng: 2.39 },
      trackingSnippet: '<script></script>',
    });
    assert.equal(check.safe, false);
    assert.ok(check.violations.length >= 4);
  });

  await test('Unit 3: Masquage strict des coordonnées GPS d’une adresse personnelle (§19)', () => {
    const res = ExplorerResourceSchema.parse({
      explorerId: 'exp_home_test',
      namespacedId: 'genius-seo:professional:home_1',
      sourcePlatform: 'genius-seo',
      sourceId: 'home_1',
      organizationId: 'org-test',
      resourceType: 'professional',
      category: 'accountant',
      title: 'Expert Comptable Indépendant',
      shortDescription: 'Accompagnement fiscal et comptable PME',
      address: ExplorerAddressSchema.parse({
        countryCode: 'BJ',
        adminLevel1: 'Littoral',
        adminLevel2: 'Cotonou',
        locality: 'Haie Vive',
        street: 'Rue 412 Villa Privée 14',
        lat: 6.3654,
        lng: 2.4183,
        addressKind: 'personal',
        personalPrivacyLevel: 'city_only',
      }),
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });

    const sanitized = sanitizeResourceForPublicView(res);
    assert.equal(sanitized.address?.lat, null);
    assert.equal(sanitized.address?.lng, null);
    assert.equal(sanitized.address?.street, undefined);
    assert.equal(sanitized.publishableLocation?.lat, null);
    assert.equal(sanitized.publishableLocation?.lng, null);
    assert.equal(sanitized.publishableLocation?.precision, 'city');
    assert.equal(sanitized.publishableLocation?.city, 'Cotonou');
  });

  await test('Unit 4: Rotation double clé HMAC (verifyBridgeV1Signature fallbackKeys)', () => {
    const prevKeyId = 'genius-seo-explorer-prev';
    const prevSecret = 'previous_rotation_hmac_secret_1234567890';
    const rawBody = JSON.stringify({ eventId: 'evt_rot_01' });
    const ts = String(Math.floor(Date.now() / 1000));
    const nonce = `rot_${crypto.randomBytes(6).toString('hex')}`;
    const sig = `sha256=${computeHmacHex(prevSecret, `${ts}.${nonce}.${rawBody}`)}`;

    const res = verifyBridgeV1Signature({
      secret: TEST_BRIDGE_SECRET,
      expectedKeyId: TEST_KEY_ID,
      fallbackKeys: [{ keyId: prevKeyId, secret: prevSecret }],
      rawBody,
      versionHeader: 'v1',
      keyIdHeader: prevKeyId,
      timestampHeader: ts,
      nonceHeader: nonce,
      signatureHeader: sig,
    });
    assert.equal(res.ok, true);
    assert.equal(res.matchedKeyId, prevKeyId);
  });

  // 2. Serveur Express isolé pour tests HTTP complets (Auth, HMAC, Workflow croisé, Geo Demand, Modération)
  const port = await getFreePort();
  const baseUrl = `http://127.0.0.1:${port}`;
  const tmpDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'gseo-explorer-test-'));

  let proc: ChildProcess | null = null;
  try {
    proc = spawn('npx', ['tsx', 'server.ts'], {
      cwd: process.cwd(),
      detached: true,
      env: {
        ...process.env,
        NODE_ENV: 'production',
        PORT: String(port),
        APP_URL: baseUrl,
        GENIUS_SEO_DATA_DIR: tmpDataDir,
        DISABLE_DEMO_SEED: 'true',
        ALLOW_TEST_ACCOUNTS: 'true',
        SESSION_SECRET: TEST_SESSION_SECRET,
        EXPLORER_KEY_ID: TEST_KEY_ID,
        EXPLORER_BRIDGE_SECRET: TEST_BRIDGE_SECRET,
        EXPLORER_WEBHOOK_SECRET: TEST_BRIDGE_SECRET,
        GENIIS_BRIDGE_KEY_ID: TEST_KEY_ID,
        GENIIS_BRIDGE_SECRET: TEST_BRIDGE_SECRET,
        SUPABASE_URL: '',
        SUPABASE_SERVICE_ROLE_KEY: '',
      },
      stdio: ['ignore', 'pipe', 'pipe'],
    });

    await waitForHealth(baseUrl);

    const userToken = mintSessionToken({ userId: 'usr_test_user', email: 'user@genuis-seo.test', role: 'editor' });
    const adminToken = mintSessionToken({ userId: 'usr_explorer_verify_admin', email: 'explorer-verify-admin@example.org', role: 'admin' });
    const userHeaders = {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${userToken}`,
    };
    const adminHeaders = {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${adminToken}`,
    };

    const reviewerToken = mintSessionToken({ userId: 'usr_test_reviewer', email: 'reviewer@genuis-seo.test', role: 'editor' });
    const reviewerHeaders = {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${reviewerToken}`,
    };

    // Security 1: Protected private/mutation endpoints return 401; public read-only search returns 200
    await test('Security 1: Endpoints privés/mutations refusent l’anonyme (401), recherche publique v1 autorisée (200)', async () => {
      const rMy = await fetch(`${baseUrl}/api/v1/explorer/my-profiles`);
      assert.equal(rMy.status, 401);
      const rAdmin = await fetch(`${baseUrl}/api/v1/explorer/admin/overview`);
      assert.equal(rAdmin.status, 401);
      const rPub = await fetch(`${baseUrl}/api/v1/explorer/profiles/publish`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ siteId: 'x', explicitConsent: true }),
      });
      assert.equal(rPub.status, 401);

      const rSearchPublic = await fetch(`${baseUrl}/api/v1/explorer/search`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: 'Cotonou' }),
      });
      assert.equal(rSearchPublic.status, 200);
      const jPub = (await rSearchPublic.json()) as { ok: boolean };
      assert.equal(jPub.ok, true);
    });

    // Security 2: Webhook rejects invalid HMAC, expired timestamp, and replayed nonce (401)
    await test('Security 2: Webhook interservices rejette HMAC invalide, timestamp expiré et rejeu de nonce', async () => {
      const evtBody = JSON.stringify({
        contractVersion: EXPLORER_CONTRACT_VERSION,
        eventId: 'evt_bad_sig_001',
        eventType: 'resource.published',
        occurredAt: new Date().toISOString(),
        sourcePlatform: 'whatsads',
        sourceId: 'wa_prod_bad',
        namespacedId: 'whatsads:product:wa_prod_bad',
        organizationId: 'org-wa',
        authorizedPayload: { title: 'Test', shortDescription: 'Test payload valid', category: 'electronics' },
      });

      const rInvalid = await fetch(`${baseUrl}/api/explorer/v1/webhook`, {
        method: 'POST',
        headers: signWebhookHeaders(TEST_BRIDGE_SECRET, evtBody, { signature: 'sha256=deadbeef' }),
        body: evtBody,
      });
      assert.equal(rInvalid.status, 401);

      const oldTs = String(Math.floor(Date.now() / 1000) - 600);
      const rExpired = await fetch(`${baseUrl}/api/explorer/v1/webhook`, {
        method: 'POST',
        headers: signWebhookHeaders(TEST_BRIDGE_SECRET, evtBody, { timestamp: oldTs }),
        body: evtBody,
      });
      assert.equal(rExpired.status, 401);

      const validHeaders = signWebhookHeaders(TEST_BRIDGE_SECRET, evtBody);
      const rFirst = await fetch(`${baseUrl}/api/explorer/v1/webhook`, {
        method: 'POST',
        headers: validHeaders,
        body: evtBody,
      });
      assert.equal(rFirst.status, 200);

      // Rejeu exact du même nonce & signature
      const rReplay = await fetch(`${baseUrl}/api/explorer/v1/webhook`, {
        method: 'POST',
        headers: validHeaders,
        body: evtBody,
      });
      assert.equal(rReplay.status, 401);
    });

    // Security 3: Private / recruited GENIIS AI agent rejected (422)
    await test('Security 3: Un agent IA GENIIS privé ou déjà recruté ne peut jamais être publié (422)', async () => {
      const privateAgentBody = JSON.stringify({
        contractVersion: EXPLORER_CONTRACT_VERSION,
        eventId: 'evt_geniis_priv_01',
        eventType: 'resource.published',
        occurredAt: new Date().toISOString(),
        sourcePlatform: 'geniis',
        sourceId: 'agent_priv_1',
        namespacedId: 'geniis:ai_agent:agent_priv_1',
        organizationId: 'org-geniis',
        authorizedPayload: {
          resourceType: 'ai_agent',
          title: 'Agent Interne Recruté',
          shortDescription: 'Agent déjà affecté à un client privé',
          category: 'ai_accounting',
          status: 'recruited',
          agentDetails: {
            agentName: 'Agent Interne',
            roleTitle: 'Comptable interne',
            isPrivateOrRecruited: true,
          },
        },
      });
      const r = await fetch(`${baseUrl}/api/explorer/v1/webhook`, {
        method: 'POST',
        headers: signWebhookHeaders(TEST_BRIDGE_SECRET, privateAgentBody),
        body: privateAgentBody,
      });
      assert.equal(r.status, 422);
      const json = (await r.json()) as { error: string };
      assert.equal(json.error, 'private_or_recruited_agent_cannot_be_published');

      // Also verify Zod rejects javascript: & SSRF URLs on webhook authorizedPayload
      const badUrlBody = JSON.stringify({
        contractVersion: EXPLORER_CONTRACT_VERSION,
        eventId: 'evt_webhook_ssrf_01',
        eventType: 'resource.published',
        occurredAt: new Date().toISOString(),
        sourcePlatform: 'whatsads',
        sourceId: 'wa_ssrf_test',
        namespacedId: 'whatsads:product:wa_ssrf_test',
        organizationId: 'org-wa',
        authorizedPayload: {
          title: 'Malicious URL test',
          shortDescription: 'Should be rejected by Zod SafePublicUrlSchema',
          canonicalUrl: 'http://169.254.169.254/latest/meta-data',
        },
      });
      const rSsrf = await fetch(`${baseUrl}/api/v1/explorer/webhook`, {
        method: 'POST',
        headers: signWebhookHeaders(TEST_BRIDGE_SECRET, badUrlBody),
        body: badUrlBody,
      });
      assert.equal(rSsrf.status, 400);

      const jsUrlBody = JSON.stringify({
        contractVersion: EXPLORER_CONTRACT_VERSION,
        eventId: 'evt_webhook_js_01',
        eventType: 'resource.published',
        occurredAt: new Date().toISOString(),
        sourcePlatform: 'whatsads',
        sourceId: 'wa_js_test',
        namespacedId: 'whatsads:product:wa_js_test',
        organizationId: 'org-wa',
        authorizedPayload: {
          title: 'JS URL test',
          shortDescription: 'Should be rejected by Zod SafePublicUrlSchema',
          canonicalUrl: 'javascript:alert(1)',
        },
      });
      const rJs = await fetch(`${baseUrl}/api/v1/explorer/webhook`, {
        method: 'POST',
        headers: signWebhookHeaders(TEST_BRIDGE_SECRET, jsUrlBody),
        body: jsUrlBody,
      });
      assert.equal(rJs.status, 400);
    });

    // Security 4: SSRF URL & confidential SEO blocker on publish endpoint
    await test('Security 4: Protection anti-SSRF et blocage des champs SEO confidentiels sur /publish', async () => {
      const createSiteRes = await fetch(`${baseUrl}/api/sites`, {
        method: 'POST',
        headers: userHeaders,
        body: JSON.stringify({
          siteName: 'Bénin Tech Boutique',
          siteUrl: 'https://example.org',
          assetKind: 'local_store',
          countryCode: 'BJ',
          city: 'Cotonou',
        }),
      });
      if (createSiteRes.status !== 201) {
        const errText = await createSiteRes.text();
        throw new Error(`POST /api/sites failed ${createSiteRes.status}: ${errText}`);
      }
      const createdSite = (await createSiteRes.json()) as { site: { id: string } };

      const leakRes = await fetch(`${baseUrl}/api/explorer/profiles/publish`, {
        method: 'POST',
        headers: userHeaders,
        body: JSON.stringify({
          siteId: createdSite.site.id,
          explicitConsent: true,
          audits: [{ score: 42 }],
        }),
      });
      assert.equal(leakRes.status, 422);

      const ssrfRes = await fetch(`${baseUrl}/api/explorer/profiles/publish`, {
        method: 'POST',
        headers: userHeaders,
        body: JSON.stringify({
          siteId: createdSite.site.id,
          explicitConsent: true,
          images: ['http://169.254.169.254/latest/meta-data'],
        }),
      });
      assert.equal(ssrfRes.status, 400);
    });

    // Integration 1: Cross-platform publishing (WhatsAds Product + GENIIS Agent + GENIUS SEO Site) + Update + Unpublish + Delete
    let seoExplorerId = '';
    let seoNamespacedId = '';
    let waProductExplorerId = '';
    await test('Integration 1: Cycle complet WhatsAds, GENIIS, GENIUS SEO -> Index -> Update -> Dépublication -> Suppression', async () => {
      // A. WhatsAds publie un produit (téléphone Samsung à Cotonou + sponsorisé)
      const waEvt = JSON.stringify({
        contractVersion: EXPLORER_CONTRACT_VERSION,
        eventId: 'evt_wa_samsung_01',
        eventType: 'resource.published',
        occurredAt: new Date().toISOString(),
        sourcePlatform: 'whatsads',
        sourceId: 'prod_samsung_a55',
        namespacedId: 'whatsads:product:prod_samsung_a55',
        organizationId: 'org-wa-retail',
        authorizedPayload: {
          resourceType: 'product',
          category: 'electronics',
          title: 'Téléphone Samsung Galaxy A55 Cotonou',
          shortDescription: 'Smartphone Samsung neuf garanti 12 mois, livraison Cotonou & Abomey-Calavi',
          price: 235000,
          currency: 'XOF',
          availability: 'available',
          publicWhatsapp: '+22997001122',
          tags: ['samsung', 'téléphone', 'cotonou', 'smartphone'],
          address: {
            countryCode: 'BJ',
            adminLevel1: 'Littoral',
            adminLevel2: 'Cotonou',
            locality: 'Akpakpa',
            lat: 6.369,
            lng: 2.432,
            addressKind: 'professional',
          },
          deliveryZones: [
            { id: 'dz_1', role: 'delivery', countryCode: 'BJ', city: 'Cotonou', estimatedDelay: '2h' },
          ],
          sponsoredCampaign: {
            campaignId: 'camp_wa_electronics_01',
            advertiserOrgId: 'org-wa-retail',
            label: 'Sponsorisé',
            placement: 'top_slot',
            targetCategories: ['electronics'],
            targetCities: ['Cotonou'],
            active: true,
          },
        },
      });
      const waRes = await fetch(`${baseUrl}/api/explorer/v1/webhook`, {
        method: 'POST',
        headers: signWebhookHeaders(TEST_BRIDGE_SECRET, waEvt),
        body: waEvt,
      });
      assert.equal(waRes.status, 200);
      const waJson = (await waRes.json()) as { explorerId: string; namespacedId: string };
      waProductExplorerId = waJson.explorerId;
      assert.equal(waJson.namespacedId, 'whatsads:product:prod_samsung_a55');

      // B. GENIIS publie un agent IA comptable disponible
      const geniisEvt = JSON.stringify({
        contractVersion: EXPLORER_CONTRACT_VERSION,
        eventId: 'evt_geniis_compta_01',
        eventType: 'resource.published',
        occurredAt: new Date().toISOString(),
        sourcePlatform: 'geniis',
        sourceId: 'agent_compta_pro',
        namespacedId: 'geniis:ai_agent:agent_compta_pro',
        organizationId: 'org-geniis-ai',
        authorizedPayload: {
          resourceType: 'ai_agent',
          category: 'ai_accounting',
          title: 'Agent IA Comptable OHADA Disponible',
          shortDescription: 'Agent IA comptable pour facturation, TVA et rapprochements bancaires SYSCOHADA.',
          availability: 'available',
          tags: ['comptable', 'agent ia', 'syscohada'],
          agentDetails: {
            agentName: 'FiscBot OHADA',
            roleTitle: 'Agent IA Comptable',
            skills: ['SYSCOHADA', 'TVA', 'Rapprochement bancaire'],
            missions: ['Tenue comptable mensuelle'],
            languages: ['fr', 'en'],
            isPrivateOrRecruited: false,
          },
        },
      });
      const genRes = await fetch(`${baseUrl}/api/explorer/v1/webhook`, {
        method: 'POST',
        headers: signWebhookHeaders(TEST_BRIDGE_SECRET, geniisEvt),
        body: geniisEvt,
      });
      assert.equal(genRes.status, 200);

      // Idempotence stricte par eventId (nouveau nonce, même eventId)
      const dupEvtRes = await fetch(`${baseUrl}/api/v1/explorer/webhook`, {
        method: 'POST',
        headers: signWebhookHeaders(TEST_BRIDGE_SECRET, geniisEvt),
        body: geniisEvt,
      });
      assert.equal(dupEvtRes.status, 200);
      assert.equal(((await dupEvtRes.json()) as { duplicate?: boolean }).duplicate, true);

      // Événement obsolète (occurredAt antérieur) ignoré
      const staleEvt = JSON.stringify({
        contractVersion: EXPLORER_CONTRACT_VERSION,
        eventId: 'evt_geniis_stale_01',
        eventType: 'resource.updated',
        occurredAt: new Date(Date.now() - 60_000).toISOString(),
        sourcePlatform: 'geniis',
        sourceId: 'agent_compta_pro',
        namespacedId: 'geniis:ai_agent:agent_compta_pro',
        organizationId: 'org-geniis-ai',
        authorizedPayload: { title: 'Titre Obsolète' },
      });
      const staleRes = await fetch(`${baseUrl}/api/v1/explorer/webhook`, {
        method: 'POST',
        headers: signWebhookHeaders(TEST_BRIDGE_SECRET, staleEvt),
        body: staleEvt,
      });
      assert.equal(staleRes.status, 200);
      assert.equal(((await staleRes.json()) as { staleIgnored?: boolean }).staleIgnored, true);

      // C. GENIUS SEO publie son site autorisé
      const myRes = await fetch(`${baseUrl}/api/explorer/my-profiles`, { headers: userHeaders });
      assert.equal(myRes.status, 200);
      const myJson = (await myRes.json()) as { eligibleSites: Array<{ id: string }> };
      assert.ok(myJson.eligibleSites.length > 0);
      const targetSiteId = myJson.eligibleSites[0].id;

      const pubRes = await fetch(`${baseUrl}/api/explorer/profiles/publish`, {
        method: 'POST',
        headers: userHeaders,
        body: JSON.stringify({
          siteId: targetSiteId,
          explicitConsent: true,
          resourceType: 'business',
          category: 'computers',
          shortDescription: 'Vente de matériel informatique & ordinateurs professionnels à Abomey-Calavi',
          deliveryZones: [
            {
              id: 'dz_calavi_pn',
              role: 'delivery',
              countryCode: 'BJ',
              city: 'Porto-Novo',
              estimatedDelay: '24h',
              feeAmount: 2000,
              currency: 'XOF',
            },
          ],
          address: {
            countryCode: 'BJ',
            adminLevel1: 'Atlantique',
            adminLevel2: 'Abomey-Calavi',
            locality: 'Tankpè',
            addressKind: 'professional',
          },
        }),
      });
      assert.equal(pubRes.status, 201);
      const pubJson = (await pubRes.json()) as { resource: { explorerId: string; namespacedId: string } };
      seoExplorerId = pubJson.resource.explorerId;
      seoNamespacedId = pubJson.resource.namespacedId;
      assert.ok(pubJson.resource.namespacedId.startsWith('genius-seo:'));

      // D. Update -> Unpublish -> Search hidden -> Republish
      const patchRes = await fetch(`${baseUrl}/api/explorer/profiles/${encodeURIComponent(seoExplorerId)}`, {
        method: 'PATCH',
        headers: userHeaders,
        body: JSON.stringify({
          title: 'Bénin Tech Informatique Calavi',
          price: 185000,
          currency: 'XOF',
        }),
      });
      assert.equal(patchRes.status, 200);

      const unpubRes = await fetch(`${baseUrl}/api/explorer/profiles/${encodeURIComponent(seoExplorerId)}/visibility`, {
        method: 'POST',
        headers: userHeaders,
        body: JSON.stringify({ visibility: 'private', indexAuthorized: false }),
      });
      assert.equal(unpubRes.status, 200);

      const hiddenSearch = await fetch(`${baseUrl}/api/explorer/search`, {
        method: 'POST',
        headers: userHeaders,
        body: JSON.stringify({ query: 'Bénin Tech Informatique Calavi' }),
      });
      const hiddenJson = (await hiddenSearch.json()) as { results: Array<{ resource: { explorerId: string } }> };
      assert.ok(!hiddenJson.results.some((r) => r.resource.explorerId === seoExplorerId));

      // Re-publish for subsequent geo-demand tests
      await fetch(`${baseUrl}/api/explorer/profiles/${encodeURIComponent(seoExplorerId)}/visibility`, {
        method: 'POST',
        headers: userHeaders,
        body: JSON.stringify({ visibility: 'public', indexAuthorized: true }),
      });
    });

    // Search Intelligence & Contextual Advertising
    await test('Integration 2: Recherche sémantique/ambiguë, tolérance fautes, pondération 7 facteurs et publicité contextuelle', async () => {
      // Typo tolerance: "telfone samsung cotnou"
      const rTypo = await fetch(`${baseUrl}/api/explorer/search`, {
        method: 'POST',
        headers: userHeaders,
        body: JSON.stringify({ query: 'telfone samsung cotnou' }),
      });
      assert.equal(rTypo.status, 200);
      const jTypo = (await rTypo.json()) as {
        results: Array<{ resource: { explorerId: string }; scoreBreakdown: Record<string, number> }>;
        sponsoredResults: Array<{ resource: { explorerId: string } }>;
      };
      assert.ok(jTypo.results.some((x) => x.resource.explorerId === waProductExplorerId));
      assert.ok(jTypo.results[0]?.scoreBreakdown?.textMatch !== undefined);
      assert.ok(jTypo.sponsoredResults.some((x) => x.resource.explorerId === waProductExplorerId));

      // Ambiguous query "comptable" returns multiple interpretations + zero unrelated electronics ad!
      const rAmb = await fetch(`${baseUrl}/api/explorer/search`, {
        method: 'POST',
        headers: userHeaders,
        body: JSON.stringify({ query: 'comptable' }),
      });
      assert.equal(rAmb.status, 200);
      const jAmb = (await rAmb.json()) as {
        intent: { ambiguous: boolean; interpretations: Array<{ label: string }> };
        sponsoredResults: Array<{ resource: { category: string } }>;
      };
      assert.equal(jAmb.intent.ambiguous, true);
      assert.ok(jAmb.intent.interpretations.length >= 2);
      // Une recherche comptable ne doit jamais afficher de publicité électronique hors contexte (§32)
      assert.equal(jAmb.sponsoredResults.filter((s) => s.resource.category === 'electronics').length, 0);

      // Sponsored analytics deduplication (§33)
      const spEvtId = 'sp_evt_dedup_001';
      const ev1 = await fetch(`${baseUrl}/api/explorer/sponsored/event`, {
        method: 'POST',
        headers: userHeaders,
        body: JSON.stringify({
          eventId: spEvtId,
          campaignId: 'camp_wa_electronics_01',
          explorerId: waProductExplorerId,
          namespacedId: 'whatsads:product:prod_samsung_a55',
          eventType: 'click',
          placement: 'top_slot',
        }),
      });
      assert.equal(ev1.status, 200);
      assert.equal(((await ev1.json()) as { recorded: { duplicate: boolean } }).recorded.duplicate, false);

      const ev2 = await fetch(`${baseUrl}/api/explorer/sponsored/event`, {
        method: 'POST',
        headers: userHeaders,
        body: JSON.stringify({
          eventId: spEvtId,
          campaignId: 'camp_wa_electronics_01',
          explorerId: waProductExplorerId,
          namespacedId: 'whatsads:product:prod_samsung_a55',
          eventType: 'click',
          placement: 'top_slot',
        }),
      });
      assert.equal(ev2.status, 200);
      assert.equal(((await ev2.json()) as { recorded: { duplicate: boolean } }).recorded.duplicate, true);
    });

    // Geo Demand Intelligence (§22-23)
    await test('Integration 3: Ciblage géographique Demand Intelligence (Abomey-Calavi livrant à Porto-Novo vs non-pertinent)', async () => {
      // Seed 2 extra providers via webhook:
      // 1) Abomey-Calavi boutique SANS livraison à Porto-Novo (NE doit PAS recevoir la demande)
      const calaviOnlyEvt = JSON.stringify({
        contractVersion: EXPLORER_CONTRACT_VERSION,
        eventId: 'evt_calavi_no_pn',
        eventType: 'resource.published',
        occurredAt: new Date().toISOString(),
        sourcePlatform: 'whatsads',
        sourceId: 'store_calavi_only',
        namespacedId: 'whatsads:business:store_calavi_only',
        organizationId: 'org-calavi-only',
        authorizedPayload: {
          resourceType: 'business',
          category: 'computers',
          title: 'Informatique Calavi Local Uniquement',
          shortDescription: 'Ordinateurs et maintenance uniquement à Abomey-Calavi',
          address: { countryCode: 'BJ', adminLevel2: 'Abomey-Calavi', addressKind: 'professional' },
          deliveryZones: [{ id: 'dz_c1', role: 'delivery', countryCode: 'BJ', city: 'Abomey-Calavi' }],
        },
      });
      await fetch(`${baseUrl}/api/explorer/v1/webhook`, {
        method: 'POST',
        headers: signWebhookHeaders(TEST_BRIDGE_SECRET, calaviOnlyEvt),
        body: calaviOnlyEvt,
      });

      // 2) Restaurant situé à Porto-Novo (mauvaise catégorie -> NE doit PAS recevoir demande d'ordinateur)
      const restoPnEvt = JSON.stringify({
        contractVersion: EXPLORER_CONTRACT_VERSION,
        eventId: 'evt_pn_resto',
        eventType: 'resource.published',
        occurredAt: new Date().toISOString(),
        sourcePlatform: 'whatsads',
        sourceId: 'resto_pn_1',
        namespacedId: 'whatsads:business:resto_pn_1',
        organizationId: 'org-resto-pn',
        authorizedPayload: {
          resourceType: 'business',
          category: 'restaurant',
          title: 'Saveurs de Porto-Novo',
          shortDescription: 'Cuisine locale africaine et grillades à Porto-Novo',
          address: { countryCode: 'BJ', adminLevel2: 'Porto-Novo', addressKind: 'professional' },
          deliveryZones: [{ id: 'dz_pn1', role: 'delivery', countryCode: 'BJ', city: 'Porto-Novo' }],
        },
      });
      await fetch(`${baseUrl}/api/explorer/v1/webhook`, {
        method: 'POST',
        headers: signWebhookHeaders(TEST_BRIDGE_SECRET, restoPnEvt),
        body: restoPnEvt,
      });

      // Search zero-result specific high-end cluster at Porto-Novo so demand routing runs
      const rZero = await fetch(`${baseUrl}/api/explorer/search`, {
        method: 'POST',
        headers: userHeaders,
        body: JSON.stringify({
          query: 'supercalculateur quantique nvidia h200 gpu haute densite livraison Porto-Novo',
          category: 'computers',
          deliveryOnly: true,
        }),
      });
      assert.equal(rZero.status, 200);
      const jZero = (await rZero.json()) as {
        totalCount: number;
        zeroResultDemandRecorded?: { demandId: string; matchedProvidersCount: number; alertSuggested: boolean };
      };
      assert.equal(jZero.totalCount, 0);
      assert.ok(jZero.zeroResultDemandRecorded?.demandId);
      assert.ok((jZero.zeroResultDemandRecorded?.matchedProvidersCount || 0) >= 1);

      const allProfilesRes = await fetch(`${baseUrl}/api/explorer/admin/overview`, { headers: adminHeaders });
      const adminSnap = (await allProfilesRes.json()) as {
        demands: Array<{ id: string; matchedNamespacedIds: string[] }>;
        insights: { anonymized: boolean; unmetDemands: Array<{ id: string; topic: string }> };
      };
      const recordedDemand = adminSnap.demands.find((d) => d.id === jZero.zeroResultDemandRecorded?.demandId);
      assert.ok(recordedDemand);
      // Vendor in Abomey-Calavi that explicitly declared deliveryZones for Porto-Novo SHOULD match
      assert.ok(recordedDemand.matchedNamespacedIds.includes(seoNamespacedId));
      // Verify Porto-Novo restaurant & Calavi-without-PN are NOT matched
      assert.ok(!recordedDemand.matchedNamespacedIds.some((id) => id.includes('resto_pn_1') || id.includes('store_calavi_only')));
      assert.equal(adminSnap.insights.anonymized, true);
      assert.ok(adminSnap.insights.unmetDemands.length >= 1);
    });

    // Claims anti-usurpation + Reviews + Moderation (§15, §27, §44)
    await test('Integration 4: Anti-usurpation des revendications, avis multi-critères et modération admin', async () => {
      // Un utilisateur quelconque ne peut PAS revendiquer un produit WhatsAds d'une autre organisation
      const badClaim = await fetch(`${baseUrl}/api/explorer/profiles/${encodeURIComponent(waProductExplorerId)}/claim`, {
        method: 'POST',
        headers: userHeaders,
        body: JSON.stringify({
          verificationMethod: 'domain_dns_meta',
          evidenceNote: 'Tentative usurpation externe',
        }),
      });
      assert.equal(badClaim.status, 403);

      // Auto-avis du propriétaire strictement bloqué (403)
      const selfRev = await fetch(`${baseUrl}/api/v1/explorer/reviews`, {
        method: 'POST',
        headers: userHeaders,
        body: JSON.stringify({
          explorerId: seoExplorerId,
          rating: 5,
          comment: 'Auto-évaluation interdite',
        }),
      });
      assert.equal(selfRev.status, 403);

      // Avis multi-critères par un autre utilisateur + réponse du propriétaire
      const revRes = await fetch(`${baseUrl}/api/v1/explorer/reviews`, {
        method: 'POST',
        headers: reviewerHeaders,
        body: JSON.stringify({
          explorerId: seoExplorerId,
          rating: 5,
          criteriaScores: { welcome: 5, reliability: 5, service_quality: 4, commitments: 5 },
          comment: 'Livraison rapide à Porto-Novo depuis Calavi, matériel conforme.',
        }),
      });
      assert.equal(revRes.status, 201);
      const revJson = (await revRes.json()) as { review: { id: string } };

      const replyRes = await fetch(`${baseUrl}/api/explorer/reviews/${encodeURIComponent(revJson.review.id)}/reply`, {
        method: 'POST',
        headers: userHeaders,
        body: JSON.stringify({ text: 'Merci pour votre confiance !' }),
      });
      assert.equal(replyRes.status, 200);

      // Admin suspend -> avis sur ressource suspendue refusé (404) -> restaure
      const suspRes = await fetch(`${baseUrl}/api/explorer/admin/moderation/${encodeURIComponent(seoExplorerId)}`, {
        method: 'POST',
        headers: adminHeaders,
        body: JSON.stringify({ action: 'suspend', note: 'Contrôle test' }),
      });
      assert.equal(suspRes.status, 200);
      assert.equal(((await suspRes.json()) as { resource: { status: string } }).resource.status, 'suspended');

      const suspRev = await fetch(`${baseUrl}/api/v1/explorer/reviews`, {
        method: 'POST',
        headers: reviewerHeaders,
        body: JSON.stringify({
          explorerId: seoExplorerId,
          rating: 4,
          comment: 'Ne doit pas passer sur fiche suspendue',
        }),
      });
      assert.equal(suspRev.status, 404);

      const restRes = await fetch(`${baseUrl}/api/explorer/admin/moderation/${encodeURIComponent(seoExplorerId)}`, {
        method: 'POST',
        headers: adminHeaders,
        body: JSON.stringify({ action: 'restore', note: 'Validation test' }),
      });
      assert.equal(restRes.status, 200);
      assert.equal(((await restRes.json()) as { resource: { status: string } }).resource.status, 'verified');

      // Agent IA recruté via resource.updated est automatiquement masqué de la recherche publique
      const hideAgentEvt = JSON.stringify({
        contractVersion: EXPLORER_CONTRACT_VERSION,
        eventId: 'evt_geniis_recruited_update',
        eventType: 'resource.updated',
        occurredAt: new Date(Date.now() + 5_000).toISOString(),
        sourcePlatform: 'geniis',
        sourceId: 'agent_compta_pro',
        namespacedId: 'geniis:ai_agent:agent_compta_pro',
        organizationId: 'org-geniis-ai',
        authorizedPayload: {
          availability: 'recruited',
          agentDetails: {
            agentName: 'FiscBot OHADA',
            roleTitle: 'Agent IA Comptable',
            isPrivateOrRecruited: true,
          },
        },
      });
      const rHideAgent = await fetch(`${baseUrl}/api/v1/explorer/webhook`, {
        method: 'POST',
        headers: signWebhookHeaders(TEST_BRIDGE_SECRET, hideAgentEvt),
        body: hideAgentEvt,
      });
      assert.equal(rHideAgent.status, 200);
      const afterHideSearch = await fetch(`${baseUrl}/api/v1/explorer/search`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: 'FiscBot OHADA' }),
      });
      const afterHideJson = (await afterHideSearch.json()) as { results: Array<{ resource: { namespacedId: string } }> };
      assert.ok(!afterHideJson.results.some((x) => x.resource.namespacedId === 'geniis:ai_agent:agent_compta_pro'));

      // Réconciliation outbox ne duplique jamais les entrées
      const beforeStatus = (await (
        await fetch(`${baseUrl}/api/v1/explorer/connector/status`, { headers: adminHeaders })
      ).json()) as { health: { outboxPendingCount: number } };
      await fetch(`${baseUrl}/api/v1/explorer/connector/reconcile`, { method: 'POST', headers: adminHeaders });
      const afterStatus = (await (
        await fetch(`${baseUrl}/api/v1/explorer/connector/status`, { headers: adminHeaders })
      ).json()) as { health: { outboxPendingCount: number } };
      assert.ok(afterStatus.health.outboxPendingCount <= beforeStatus.health.outboxPendingCount);

      // Delete cleanup
      const delRes = await fetch(`${baseUrl}/api/explorer/profiles/${encodeURIComponent(seoExplorerId)}?mode=delete`, {
        method: 'DELETE',
        headers: userHeaders,
      });
      assert.equal(delRes.status, 200);
    });

    // Non-regression GENIUS SEO core routes
    await test('Non-regression: Routes GENIUS SEO (bootstrap, smart-links, connectors) intactes', async () => {
      const rBoot = await fetch(`${baseUrl}/api/bootstrap`, { headers: userHeaders });
      assert.equal(rBoot.status, 200);
      const rLinks = await fetch(`${baseUrl}/api/smart-links`, { headers: userHeaders });
      assert.equal(rLinks.status, 200);
      const rConn = await fetch(`${baseUrl}/api/explorer/connector/status`, { headers: userHeaders });
      assert.equal(rConn.status, 200);
    });

    // Addendum 1: Product Hub sans boutique + confidentialité SEO + Stock Intelligence atomique
    let hubProductId = '';
    let firstVariantId = '';
    await test('Addendum 1: Product Hub sans boutique (sourceOfTruth=explorer), variantes & Stock Intelligence atomique', async () => {
      // Confidential SEO fields must be rejected on product creation
      const leakProd = await fetch(`${baseUrl}/api/v1/explorer/products`, {
        method: 'POST',
        headers: userHeaders,
        body: JSON.stringify({
          title: 'Produit interdit',
          shortDescription: 'Test fuite SEO',
          category: 'electronics',
          keywords: [{ term: 'secret' }],
        }),
      });
      assert.equal(leakProd.status, 422);

      // Valid standalone product with 2 variants & range stock display mode
      const createRes = await fetch(`${baseUrl}/api/v1/explorer/products`, {
        method: 'POST',
        headers: userHeaders,
        body: JSON.stringify({
          title: 'Montre connectée Genius Watch Pro',
          shortDescription: 'Montre connectée étanche vendue sans boutique en ligne à Cotonou',
          category: 'electronics',
          brand: 'Genius',
          price: 45000,
          wholesalePrice: 38000,
          minOrderQty: 2,
          currency: 'XOF',
          skuRef: 'GWP-01',
          minStockThreshold: 5,
          stockDisplayMode: 'range',
          initialStock: 10,
          variantItems: [
            { label: 'Noir / 42mm', sku: 'GWP-BLK-42', price: 45000, stockCount: 6 },
            { label: 'Argent / 46mm', sku: 'GWP-SLV-46', price: 49000, stockCount: 4 },
          ],
          visibility: 'public',
          publicWhatsapp: '+22997009988',
          address: {
            countryCode: 'BJ',
            adminLevel1: 'Littoral',
            adminLevel2: 'Cotonou',
            addressKind: 'professional',
            personalPrivacyLevel: 'city_only',
          },
        }),
      });
      assert.equal(createRes.status, 201);
      const createJson = (await createRes.json()) as {
        resource: {
          explorerId: string;
          sourceOfTruth: string;
          productDetails: {
            stockCount: number;
            stockDisplayMode: string;
            stockDeclaredManually: boolean;
            variantItems: Array<{ id: string; stockCount: number }>;
          };
        };
      };
      hubProductId = createJson.resource.explorerId;
      firstVariantId = createJson.resource.productDetails.variantItems[0].id;
      assert.equal(createJson.resource.sourceOfTruth, 'explorer');
      assert.equal(createJson.resource.productDetails.stockCount, 10);
      assert.equal(createJson.resource.productDetails.stockDeclaredManually, true);

      // Stock movement: negative stock MUST be blocked (409)
      const negRes = await fetch(`${baseUrl}/api/v1/explorer/products/${encodeURIComponent(hubProductId)}/stock-movement`, {
        method: 'POST',
        headers: userHeaders,
        body: JSON.stringify({
          variantId: firstVariantId,
          type: 'sale',
          quantity: 99,
          note: 'Vente impossible au-delà du stock',
        }),
      });
      assert.equal(negRes.status, 409);
      assert.equal(((await negRes.json()) as { error: string }).error, 'negative_stock_not_allowed');

      // Valid sale of 3 units on variant 1 -> total stock drops 10 -> 7 (variant 6 -> 3)
      const saleRes = await fetch(`${baseUrl}/api/v1/explorer/products/${encodeURIComponent(hubProductId)}/stock-movement`, {
        method: 'POST',
        headers: userHeaders,
        body: JSON.stringify({
          variantId: firstVariantId,
          type: 'sale',
          quantity: 3,
          reference: 'VENTE-001',
        }),
      });
      assert.equal(saleRes.status, 201);
      const saleJson = (await saleRes.json()) as {
        movement: { id: string; newStock: number };
        resource: { productDetails: { stockCount: number } };
      };
      assert.equal(saleJson.movement.newStock, 3);
      assert.equal(saleJson.resource.productDetails.stockCount, 7);

      // Reversal entry restores stock without deleting history
      const revMoveRes = await fetch(`${baseUrl}/api/v1/explorer/products/${encodeURIComponent(hubProductId)}/stock-movement`, {
        method: 'POST',
        headers: userHeaders,
        body: JSON.stringify({
          variantId: firstVariantId,
          type: 'reversal',
          quantity: 3,
          reversesMovementId: saleJson.movement.id,
          note: 'Annulation écriture VENTE-001',
        }),
      });
      assert.equal(revMoveRes.status, 201);

      // History retains all entries (initial + sale + reversal)
      const histRes = await fetch(`${baseUrl}/api/v1/explorer/products/${encodeURIComponent(hubProductId)}/stock-movements`, {
        headers: userHeaders,
      });
      assert.equal(histRes.status, 200);
      const histJson = (await histRes.json()) as { movements: Array<{ type: string }>; stockCount: number };
      assert.ok(histJson.movements.length >= 3);
      assert.ok(histJson.movements.some((m) => m.type === 'reversal'));
      assert.equal(histJson.stockCount, 10);

      // Unauthorized user cannot modify owner's stock (403)
      const unauthStock = await fetch(`${baseUrl}/api/v1/explorer/products/${encodeURIComponent(hubProductId)}/stock-movement`, {
        method: 'POST',
        headers: reviewerHeaders,
        body: JSON.stringify({ type: 'in', quantity: 5 }),
      });
      assert.equal(unauthStock.status, 403);
    });

    // Addendum 2: Seller Link & QR Code public sanitization (hides exact stockCount when mode != 'exact')
    await test('Addendum 2: Seller Link public, QR code serveur et masquage strict du stock exact', async () => {
      const saveLink = await fetch(`${baseUrl}/api/v1/explorer/seller-link/mine`, {
        method: 'PUT',
        headers: userHeaders,
        body: JSON.stringify({
          slug: 'boutique-genius-test',
          displayName: 'Genius Test Seller',
          tagline: 'Accessoires tech vérifiés à Cotonou',
          publicWhatsapp: '+22997009988',
          publicLocationLabel: 'Cotonou, Bénin',
          active: true,
        }),
      });
      assert.equal(saveLink.status, 200);
      const saveJson = (await saveLink.json()) as { sellerLink: { slug: string }; qrDataUrl: string | null };
      assert.equal(saveJson.sellerLink.slug, 'boutique-genius-test');
      assert.ok(saveJson.qrDataUrl?.startsWith('data:image/png;base64,'));

      // Another user cannot hijack the same slug (409)
      const hijackSlug = await fetch(`${baseUrl}/api/v1/explorer/seller-link/mine`, {
        method: 'PUT',
        headers: reviewerHeaders,
        body: JSON.stringify({ slug: 'boutique-genius-test', displayName: 'Impostor' }),
      });
      assert.equal(hijackSlug.status, 409);

      // Public showcase honors stockDisplayMode='range': exact stockCount MUST be null & variant stockCount masked to 0
      const pubRes = await fetch(`${baseUrl}/api/v1/explorer/public/seller/boutique-genius-test`);
      assert.equal(pubRes.status, 200);
      const pubJson = (await pubRes.json()) as {
        resources: Array<{
          explorerId: string;
          publicStockDisplay: { label: string; manualNote: string } | null;
          productDetails?: { stockCount: number | null; variantItems?: Array<{ stockCount: number }> };
        }>;
      };
      const shown = pubJson.resources.find((r) => r.explorerId === hubProductId);
      assert.ok(shown);
      assert.equal(shown.productDetails?.stockCount, null);
      assert.ok(shown.publicStockDisplay?.label);
      assert.ok(shown.publicStockDisplay?.manualNote.toLowerCase().includes('déclaré'));
      for (const v of shown.productDetails?.variantItems || []) {
        assert.equal(v.stockCount, 0);
      }
    });

    // Addendum 3: Claim Center OTP challenge, rejection reason & appeal workflow
    await test('Addendum 3: Claim Center — OTP haché, rejet motivé et recours avec historique', async () => {
      // Seed an unclaimed business profile via webhook
      const unclaimedEvt = JSON.stringify({
        contractVersion: EXPLORER_CONTRACT_VERSION,
        eventId: 'evt_unclaimed_claim_test',
        eventType: 'resource.published',
        occurredAt: new Date().toISOString(),
        sourcePlatform: 'whatsads',
        sourceId: 'biz_unclaimed_claim_1',
        namespacedId: 'whatsads:business:biz_unclaimed_claim_1',
        organizationId: DEFAULT_ORG_ID,
        authorizedPayload: {
          resourceType: 'business',
          category: 'electronics',
          title: 'Atelier Réparation Test Claim',
          shortDescription: 'Fiche publique prête à être revendiquée',
          claimedByOwner: false,
        },
      });
      const seedRes = await fetch(`${baseUrl}/api/v1/explorer/webhook`, {
        method: 'POST',
        headers: signWebhookHeaders(TEST_BRIDGE_SECRET, unclaimedEvt),
        body: unclaimedEvt,
      });
      assert.equal(seedRes.status, 200);
      const { explorerId: unclaimedId } = (await seedRes.json()) as { explorerId: string };

      const claimRes = await fetch(`${baseUrl}/api/v1/explorer/profiles/${encodeURIComponent(unclaimedId)}/claim`, {
        method: 'POST',
        headers: userHeaders,
        body: JSON.stringify({
          verificationMethod: 'business_email_otp',
          evidenceNote: 'Preuve de propriété domaine atelier-test.bj',
        }),
      });
      assert.equal(claimRes.status, 201);
      const claimId = ((await claimRes.json()) as { claim: { claimId: string } }).claim.claimId;

      // Request OTP -> must NOT expose raw code
      const otpReq = await fetch(`${baseUrl}/api/v1/explorer/claims/${encodeURIComponent(claimId)}/request-otp`, {
        method: 'POST',
        headers: userHeaders,
      });
      assert.equal(otpReq.status, 200);
      const otpJson = (await otpReq.json()) as Record<string, unknown>;
      assert.equal(otpJson.code, undefined);

      // Invalid OTP rejected (403)
      const badOtp = await fetch(`${baseUrl}/api/v1/explorer/claims/${encodeURIComponent(claimId)}/verify-otp`, {
        method: 'POST',
        headers: userHeaders,
        body: JSON.stringify({ code: '000000' }),
      });
      assert.equal(badOtp.status, 403);

      // Invalid decision string rejected (400)
      const invalidDecRes = await fetch(`${baseUrl}/api/v1/explorer/admin/claims/${encodeURIComponent(claimId)}/decide`, {
        method: 'POST',
        headers: adminHeaders,
        body: JSON.stringify({ decision: 'reject', reason: 'Invalid value test' }),
      });
      assert.equal(invalidDecRes.status, 400);

      // Admin rejects with reason
      const rejectRes = await fetch(`${baseUrl}/api/v1/explorer/admin/claims/${encodeURIComponent(claimId)}/decide`, {
        method: 'POST',
        headers: adminHeaders,
        body: JSON.stringify({ decision: 'rejected', reason: 'Justificatif incomplet, merci de fournir le RCCM.' }),
      });
      assert.equal(rejectRes.status, 200);
      const rejJson = (await rejectRes.json()) as { claim: { status: string; rejectionReason?: string } };
      assert.equal(rejJson.claim.status, 'rejected');
      assert.ok(rejJson.claim.rejectionReason?.includes('RCCM'));

      // Double decision on already-rejected claim returns 409
      const doubleDecRes = await fetch(`${baseUrl}/api/v1/explorer/admin/claims/${encodeURIComponent(claimId)}/decide`, {
        method: 'POST',
        headers: adminHeaders,
        body: JSON.stringify({ decision: 'approved', reason: 'Should fail' }),
      });
      assert.equal(doubleDecRes.status, 409);

      // Owner submits appeal
      const appealRes = await fetch(`${baseUrl}/api/v1/explorer/claims/${encodeURIComponent(claimId)}/appeal`, {
        method: 'POST',
        headers: userHeaders,
        body: JSON.stringify({ appealNote: 'Voici la référence RCCM complète RB/COT/2026/B/1234.' }),
      });
      assert.equal(appealRes.status, 200);
      const appJson = (await appealRes.json()) as { claim: { status: string; history: unknown[] } };
      assert.equal(appJson.claim.status, 'appealed');
      assert.ok(appJson.claim.history.length >= 2);
    });

    // Addendum 4: Alert Center, Demand privacy & Owner Insights (no fake conversions)
    await test('Addendum 4: Alert Center (11 catégories & préférences), Demand Center privacy & Owner Insights réels', async () => {
      const alertsRes = await fetch(`${baseUrl}/api/v1/explorer/alerts`, { headers: userHeaders });
      assert.equal(alertsRes.status, 200);
      const alertsJson = (await alertsRes.json()) as {
        alerts: Array<{ category: string }>;
        preferences: { categories: Record<string, boolean> };
      };
      assert.equal(Object.keys(alertsJson.preferences.categories).length, 11);
      assert.ok(alertsJson.alerts.some((a) => a.category === 'products'));

      // Pause alerts preference
      const prefRes = await fetch(`${baseUrl}/api/v1/explorer/alerts/preferences`, {
        method: 'PUT',
        headers: userHeaders,
        body: JSON.stringify({ frequency: 'daily', paused: true }),
      });
      assert.equal(prefRes.status, 200);
      const prefJson = (await prefRes.json()) as { preferences: { frequency: string; paused: boolean } };
      assert.equal(prefJson.preferences.frequency, 'daily');
      assert.equal(prefJson.preferences.paused, true);

      // Record a real contact click metric -> check Owner Insights separates metrics strictly
      const metricRes = await fetch(`${baseUrl}/api/v1/explorer/profiles/${encodeURIComponent(hubProductId)}/metric`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ eventType: 'contact_click', channel: 'whatsapp' }),
      });
      assert.equal(metricRes.status, 200);

      const insRes = await fetch(`${baseUrl}/api/v1/explorer/insights/owner`, { headers: userHeaders });
      assert.equal(insRes.status, 200);
      const insJson = (await insRes.json()) as {
        insights: {
          totals: {
            views: number;
            impressions: number;
            clicks: number;
            profileOpens: number;
            contacts: number;
            demandsReceived: number;
          };
          disclaimer: string;
        };
      };
      assert.ok(insJson.insights.totals.contacts >= 1);
      assert.ok(insJson.insights.disclaimer.toLowerCase().includes('vente'));

      // Demand Center never exposes requester contact without consent
      const demRes = await fetch(`${baseUrl}/api/v1/explorer/demands/mine`, { headers: userHeaders });
      assert.equal(demRes.status, 200);
      const demJson = (await demRes.json()) as {
        demands: Array<{ requesterContactSharedWithConsent: boolean }>;
      };
      for (const d of demJson.demands) {
        assert.equal(d.requesterContactSharedWithConsent, false);
      }
    });

    // Audit Regression Suite: verify all audit hardening fixes
    await test('Audit Regression 1: Stock rules (negative variant correction, zero correction, duplicate reversal)', async () => {
      // Negative correction on variant MUST be rejected (409)
      const negCorr = await fetch(`${baseUrl}/api/v1/explorer/products/${encodeURIComponent(hubProductId)}/stock-movement`, {
        method: 'POST',
        headers: userHeaders,
        body: JSON.stringify({
          variantId: firstVariantId,
          type: 'correction',
          quantity: -5,
          note: 'Correction négative interdite',
        }),
      });
      assert.equal(negCorr.status, 409);
      assert.equal(((await negCorr.json()) as { error: string }).error, 'negative_stock_not_allowed');

      // Zero correction IS allowed (set variant stock to 0), then restore to 6
      const zeroCorr = await fetch(`${baseUrl}/api/v1/explorer/products/${encodeURIComponent(hubProductId)}/stock-movement`, {
        method: 'POST',
        headers: userHeaders,
        body: JSON.stringify({
          variantId: firstVariantId,
          type: 'correction',
          quantity: 0,
          note: 'Rupture inventaire',
        }),
      });
      assert.equal(zeroCorr.status, 201);
      const zeroMoveId = ((await zeroCorr.json()) as { movement: { id: string; newStock: number } }).movement.id;

      // Reversing once succeeds
      const rev1 = await fetch(`${baseUrl}/api/v1/explorer/products/${encodeURIComponent(hubProductId)}/stock-movement`, {
        method: 'POST',
        headers: userHeaders,
        body: JSON.stringify({
          variantId: firstVariantId,
          type: 'reversal',
          quantity: 0,
          reversesMovementId: zeroMoveId,
        }),
      });
      assert.equal(rev1.status, 201);

      // Reversing the same movement twice MUST fail (409 movement_already_reversed)
      const rev2 = await fetch(`${baseUrl}/api/v1/explorer/products/${encodeURIComponent(hubProductId)}/stock-movement`, {
        method: 'POST',
        headers: userHeaders,
        body: JSON.stringify({
          variantId: firstVariantId,
          type: 'reversal',
          quantity: 0,
          reversesMovementId: zeroMoveId,
        }),
      });
      assert.equal(rev2.status, 409);
      assert.equal(((await rev2.json()) as { error: string }).error, 'movement_already_reversed');

      // Reversing a reversal MUST fail (409 cannot_reverse_reversal)
      const rev1Id = ((await rev1.json()) as { movement: { id: string } }).movement.id;
      const revOfRev = await fetch(`${baseUrl}/api/v1/explorer/products/${encodeURIComponent(hubProductId)}/stock-movement`, {
        method: 'POST',
        headers: userHeaders,
        body: JSON.stringify({
          variantId: firstVariantId,
          type: 'reversal',
          quantity: 0,
          reversesMovementId: rev1Id,
        }),
      });
      assert.equal(revOfRev.status, 409);
      assert.equal(((await revOfRev.json()) as { error: string }).error, 'cannot_reverse_reversal');

      // Invalid promoPrice > price rejected (400)
      const badPromo = await fetch(`${baseUrl}/api/v1/explorer/products`, {
        method: 'POST',
        headers: userHeaders,
        body: JSON.stringify({
          title: 'Produit Promo Invalide',
          shortDescription: 'Test promo supérieure au prix standard',
          category: 'electronics',
          price: 10000,
          promoPrice: 15000,
        }),
      });
      assert.equal(badPromo.status, 400);
      assert.equal(((await badPromo.json()) as { error: string }).error, 'promo_price_exceeds_price');
    });

    await test('Audit Regression 2: Paused Seller Link slug reservation & public stock masking in search/profile', async () => {
      // Pause owner's seller link
      const pauseRes = await fetch(`${baseUrl}/api/v1/explorer/seller-link/mine`, {
        method: 'PUT',
        headers: userHeaders,
        body: JSON.stringify({
          slug: 'boutique-genius-test',
          displayName: 'Genius Test Seller',
          active: false,
        }),
      });
      assert.equal(pauseRes.status, 200);

      // Public endpoint returns 404 when paused
      const pubPaused = await fetch(`${baseUrl}/api/v1/explorer/public/seller/boutique-genius-test`);
      assert.equal(pubPaused.status, 404);

      // Another user STILL cannot hijack the paused slug (409)
      const hijackPaused = await fetch(`${baseUrl}/api/v1/explorer/seller-link/mine`, {
        method: 'PUT',
        headers: reviewerHeaders,
        body: JSON.stringify({ slug: 'boutique-genius-test', displayName: 'Hijacker' }),
      });
      assert.equal(hijackPaused.status, 409);

      // Public search & GET /profiles/:id mask exact stockCount when mode='range' while exposing publicStockDisplay
      const sRes = await fetch(`${baseUrl}/api/v1/explorer/search`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: 'Genius Watch Pro' }),
      });
      assert.equal(sRes.status, 200);
      const sJson = (await sRes.json()) as {
        results: Array<{
          resource: {
            explorerId: string;
            publicStockDisplay?: { label: string } | null;
            productDetails?: { stockCount: number | null; variantItems?: Array<{ stockCount: number }> };
          };
        }>;
      };
      const foundInSearch = sJson.results.find((x) => x.resource.explorerId === hubProductId)?.resource;
      assert.ok(foundInSearch);
      assert.equal(foundInSearch.productDetails?.stockCount, null);
      assert.ok(foundInSearch.publicStockDisplay?.label);
      for (const v of foundInSearch.productDetails?.variantItems || []) {
        assert.equal(v.stockCount, 0);
      }

      const pubGet = await fetch(`${baseUrl}/api/v1/explorer/profiles/${encodeURIComponent(hubProductId)}`);
      assert.equal(pubGet.status, 200);
      const pubGetJson = (await pubGet.json()) as {
        resource: {
          publicStockDisplay?: { label: string } | null;
          productDetails?: { stockCount: number | null };
        };
      };
      assert.equal(pubGetJson.resource.productDetails?.stockCount, null);
      assert.ok(pubGetJson.resource.publicStockDisplay?.label);
    });

    await test('Audit Regression 3: Claim OTP lockout after 5 failed attempts & review report dedupe', async () => {
      // Create a fresh unclaimed resource & claim for OTP brute-force lockout test
      const evt = JSON.stringify({
        contractVersion: EXPLORER_CONTRACT_VERSION,
        eventId: 'evt_otp_lockout_test',
        eventType: 'resource.published',
        occurredAt: new Date().toISOString(),
        sourcePlatform: 'whatsads',
        sourceId: 'biz_otp_lockout_1',
        namespacedId: 'whatsads:business:biz_otp_lockout_1',
        organizationId: DEFAULT_ORG_ID,
        authorizedPayload: {
          resourceType: 'business',
          category: 'electronics',
          title: 'Atelier OTP Lockout Test',
          shortDescription: 'Fiche pour vérification du verrouillage OTP',
          claimedByOwner: false,
        },
      });
      const rSeed = await fetch(`${baseUrl}/api/v1/explorer/webhook`, {
        method: 'POST',
        headers: signWebhookHeaders(TEST_BRIDGE_SECRET, evt),
        body: evt,
      });
      assert.equal(rSeed.status, 200);
      const { explorerId: lockResId } = (await rSeed.json()) as { explorerId: string };

      const claimRes = await fetch(`${baseUrl}/api/v1/explorer/profiles/${encodeURIComponent(lockResId)}/claim`, {
        method: 'POST',
        headers: userHeaders,
        body: JSON.stringify({
          verificationMethod: 'business_email_otp',
          evidenceNote: 'Preuve test verrouillage OTP',
        }),
      });
      assert.equal(claimRes.status, 201);
      const claimId = ((await claimRes.json()) as { claim: { claimId: string } }).claim.claimId;

      await fetch(`${baseUrl}/api/v1/explorer/claims/${encodeURIComponent(claimId)}/request-otp`, {
        method: 'POST',
        headers: userHeaders,
      });

      // Attempts 1..4 -> 403 invalid_otp_code; Attempt 5 -> 429 otp_max_attempts_exceeded
      for (let i = 1; i <= 4; i++) {
        const res = await fetch(`${baseUrl}/api/v1/explorer/claims/${encodeURIComponent(claimId)}/verify-otp`, {
          method: 'POST',
          headers: userHeaders,
          body: JSON.stringify({ code: `11111${i}` }),
        });
        assert.equal(res.status, 403);
      }
      const lockedRes = await fetch(`${baseUrl}/api/v1/explorer/claims/${encodeURIComponent(claimId)}/verify-otp`, {
        method: 'POST',
        headers: userHeaders,
        body: JSON.stringify({ code: '999999' }),
      });
      assert.equal(lockedRes.status, 429);
      assert.equal(((await lockedRes.json()) as { error: string }).error, 'otp_max_attempts_exceeded');

      // Duplicate review reports by the same user must be deduped (use a third-party org resource so reviewer != owner org)
      const revTargetEvt = JSON.stringify({
        contractVersion: EXPLORER_CONTRACT_VERSION,
        eventId: 'evt_review_dedupe_target',
        eventType: 'resource.published',
        occurredAt: new Date().toISOString(),
        sourcePlatform: 'whatsads',
        sourceId: 'biz_rev_dedupe_1',
        namespacedId: 'whatsads:business:biz_rev_dedupe_1',
        organizationId: 'org-whatsads-review-dedupe',
        authorizedPayload: {
          resourceType: 'business',
          category: 'electronics',
          title: 'Boutique Avis Déduplication',
          shortDescription: 'Boutique tierce pour tester la déduplication des signalements',
          claimedByOwner: false,
        },
      });
      const rRevTarget = await fetch(`${baseUrl}/api/v1/explorer/webhook`, {
        method: 'POST',
        headers: signWebhookHeaders(TEST_BRIDGE_SECRET, revTargetEvt),
        body: revTargetEvt,
      });
      assert.equal(rRevTarget.status, 200);
      const { explorerId: revTargetId } = (await rRevTarget.json()) as { explorerId: string };

      const revCreate = await fetch(`${baseUrl}/api/v1/explorer/reviews`, {
        method: 'POST',
        headers: reviewerHeaders,
        body: JSON.stringify({
          explorerId: revTargetId,
          rating: 4,
          comment: 'Avis pour vérifier la déduplication des signalements.',
        }),
      });
      assert.equal(revCreate.status, 201);
      const revId = ((await revCreate.json()) as { review: { id: string } }).review.id;

      const rep1 = await fetch(`${baseUrl}/api/v1/explorer/reviews/${encodeURIComponent(revId)}/report`, {
        method: 'POST',
        headers: userHeaders,
        body: JSON.stringify({ notes: 'Premier signalement' }),
      });
      assert.equal(rep1.status, 200);
      const rep1Json = (await rep1.json()) as { review: { abuseReportsCount: number } };
      assert.equal(rep1Json.review.abuseReportsCount, 1);

      const rep2 = await fetch(`${baseUrl}/api/v1/explorer/reviews/${encodeURIComponent(revId)}/report`, {
        method: 'POST',
        headers: userHeaders,
        body: JSON.stringify({ notes: 'Doublon signalement même compte' }),
      });
      assert.equal(rep2.status, 200);
      const rep2Json = (await rep2.json()) as { duplicate?: boolean; review: { abuseReportsCount: number } };
      assert.equal(rep2Json.duplicate, true);
      assert.equal(rep2Json.review.abuseReportsCount, 1);
    });

    await test('Audit Regression 4: Private address filter oracle, webhook source-of-truth & foreign demand reply guard', async () => {
      // Create a product with private residential address (district = SecretDistrict99)
      const privProd = await fetch(`${baseUrl}/api/v1/explorer/products`, {
        method: 'POST',
        headers: userHeaders,
        body: JSON.stringify({
          title: 'Article Domicile Privé Test',
          shortDescription: 'Produit vendu depuis un domicile strictement privé',
          category: 'other',
          visibility: 'public',
          address: {
            countryCode: 'BJ',
            adminLevel1: 'SecretRegion99',
            adminLevel2: 'Cotonou',
            adminLevel3: 'SecretArrond99',
            locality: 'SecretDistrict99',
            addressKind: 'personal',
            personalPrivacyLevel: 'private',
          },
        }),
      });
      assert.equal(privProd.status, 201);
      const privJson = (await privProd.json()) as { resource: { explorerId: string; namespacedId: string } };

      // Probing via adminLevel1 / arrondissement / district filters MUST return 0 matches
      const probe = await fetch(`${baseUrl}/api/v1/explorer/search`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: 'Article Domicile Privé', district: 'SecretDistrict99' }),
      });
      assert.equal(probe.status, 200);
      const probeJson = (await probe.json()) as { results: Array<{ resource: { explorerId: string } }> };
      assert.ok(!probeJson.results.some((x) => x.resource.explorerId === privJson.resource.explorerId));

      // Webhook cannot overwrite an Explorer-native (sourceOfTruth='explorer') resource (409)
      const overwriteEvt = JSON.stringify({
        contractVersion: EXPLORER_CONTRACT_VERSION,
        eventId: 'evt_overwrite_native_explorer',
        eventType: 'resource.updated',
        occurredAt: new Date(Date.now() + 10_000).toISOString(),
        sourcePlatform: 'genius-seo',
        sourceId: privJson.resource.explorerId.replace(/^exp_/, ''),
        namespacedId: privJson.resource.namespacedId,
        organizationId: DEFAULT_ORG_ID,
        authorizedPayload: {
          title: 'Hijacked Native Product',
          price: 1,
        },
      });
      const overwriteRes = await fetch(`${baseUrl}/api/v1/explorer/webhook`, {
        method: 'POST',
        headers: signWebhookHeaders(TEST_BRIDGE_SECRET, overwriteEvt),
        body: overwriteEvt,
      });
      assert.equal(overwriteRes.status, 409);
      assert.equal(((await overwriteRes.json()) as { error: string }).error, 'explorer_is_source_of_truth');

      // Demand respond with a foreign explorerId returns 403
      const myDemands = (await (
        await fetch(`${baseUrl}/api/v1/explorer/demands/mine`, { headers: adminHeaders })
      ).json()) as { demands: Array<{ id: string }> };
      if (myDemands.demands.length > 0) {
        const badDemResp = await fetch(
          `${baseUrl}/api/v1/explorer/demands/${encodeURIComponent(myDemands.demands[0].id)}/respond`,
          {
            method: 'POST',
            headers: userHeaders,
            body: JSON.stringify({
              explorerId: waProductExplorerId,
              message: 'Réponse utilisant une ressource tierce interdite',
            }),
          }
        );
        assert.equal(badDemResp.status, 403);
      }
    });

    await test('Audit Regression 5: Round 2 Hardening (initial stock ledger 0->qty, seller link filters, reviews guards, admin moderation action, bulk reversal reject, watchlist privacy, address coherence)', async () => {
      // 1. Initial product stock movement ledger entry MUST be 0 -> qty (quantity = qty)
      const r2ProdRes = await fetch(`${baseUrl}/api/v1/explorer/products`, {
        method: 'POST',
        headers: userHeaders,
        body: JSON.stringify({
          title: 'Produit Test Ledger Round 2',
          shortDescription: 'Vérification du registre immuable de stock initial',
          category: 'electronics',
          price: 15000,
          currency: 'XOF',
          initialStock: 8,
          visibility: 'public',
        }),
      });
      assert.equal(r2ProdRes.status, 201);
      const r2Prod = ((await r2ProdRes.json()) as { resource: { explorerId: string } }).resource;

      const r2MovRes = await fetch(`${baseUrl}/api/v1/explorer/products/${encodeURIComponent(r2Prod.explorerId)}/stock-movements`, {
        headers: userHeaders,
      });
      assert.equal(r2MovRes.status, 200);
      const r2MovJson = (await r2MovRes.json()) as { movements: Array<{ previousStock: number; newStock: number; quantity: number; origin?: string }> };
      assert.ok(r2MovJson.movements.length >= 1);
      const initialEntry = r2MovJson.movements[r2MovJson.movements.length - 1];
      assert.equal(initialEntry.previousStock, 0);
      assert.equal(initialEntry.newStock, 8);
      assert.equal(initialEntry.quantity, 8);
      assert.equal(initialEntry.origin, 'initial');

      // 2. Address coherence validation on product creation
      const badAddrProd = await fetch(`${baseUrl}/api/v1/explorer/products`, {
        method: 'POST',
        headers: userHeaders,
        body: JSON.stringify({
          title: 'Produit GPS Incohérent',
          shortDescription: 'Adresse avec pays BJ mais coordonnées en France',
          category: 'electronics',
          address: {
            countryCode: 'BJ',
            lat: 48.8566, // Paris coordinates
            lng: 2.3522,
          },
        }),
      });
      assert.equal(badAddrProd.status, 400);
      assert.equal(((await badAddrProd.json()) as { error: string }).error, 'invalid_address_coherence');

      // 3. Draft/private product is excluded from public seller link
      const draftProdRes = await fetch(`${baseUrl}/api/v1/explorer/products`, {
        method: 'POST',
        headers: userHeaders,
        body: JSON.stringify({
          title: 'Produit Brouillon Privé',
          shortDescription: 'Ne doit jamais apparaître sur la vitrine publique du vendeur',
          category: 'electronics',
          visibility: 'private',
        }),
      });
      assert.equal(draftProdRes.status, 201);
      const draftProdId = ((await draftProdRes.json()) as { resource: { explorerId: string } }).resource.explorerId;

      // Reactivate seller link for testing public showcase
      await fetch(`${baseUrl}/api/v1/explorer/seller-link/mine`, {
        method: 'PUT',
        headers: userHeaders,
        body: JSON.stringify({
          slug: 'boutique-genius-test',
          displayName: 'Genius Test Seller',
          active: true,
        }),
      });
      const sellerShowcaseRes = await fetch(`${baseUrl}/api/v1/explorer/public/seller/boutique-genius-test`);
      assert.equal(sellerShowcaseRes.status, 200);
      const sellerShowcase = (await sellerShowcaseRes.json()) as { resources: Array<{ explorerId: string }> };
      assert.ok(!sellerShowcase.resources.some((r) => r.explorerId === draftProdId));

      // 4. GET /profiles/:id/reviews and POST /reviews on draft/private resource return 404
      const revGet404 = await fetch(`${baseUrl}/api/v1/explorer/profiles/${encodeURIComponent(draftProdId)}/reviews`);
      assert.equal(revGet404.status, 404);

      const revPost404 = await fetch(`${baseUrl}/api/v1/explorer/reviews`, {
        method: 'POST',
        headers: reviewerHeaders,
        body: JSON.stringify({
          explorerId: draftProdId,
          rating: 5,
          comment: 'Ne doit pas être autorisé sur fiche privée/brouillon',
        }),
      });
      assert.equal(revPost404.status, 404);

      // 5. Admin moderation action must be strictly validated ('suspend' | 'restore' | 'approve')
      const invalidModAction = await fetch(`${baseUrl}/api/v1/explorer/admin/moderation/${encodeURIComponent(r2Prod.explorerId)}`, {
        method: 'POST',
        headers: adminHeaders,
        body: JSON.stringify({ action: 'ban_permanently' }),
      });
      assert.equal(invalidModAction.status, 400);
      assert.equal(((await invalidModAction.json()) as { error: string }).error, 'invalid_moderation_action');

      // 6. Bulk stock update rejects 'reversal' (only forward movement types allowed in bulk)
      const bulkRev = await fetch(`${baseUrl}/api/v1/explorer/products/bulk-stock`, {
        method: 'POST',
        headers: userHeaders,
        body: JSON.stringify({
          items: [{ explorerId: r2Prod.explorerId, type: 'reversal', quantity: 1 }],
        }),
      });
      assert.equal(bulkRev.status, 400);

      // 7. Watchlist never leaks private resource prices to unauthorized users
      const watchPriv = await fetch(`${baseUrl}/api/v1/explorer/watchlist`, {
        method: 'POST',
        headers: reviewerHeaders,
        body: JSON.stringify({
          kind: 'resource',
          targetExplorerId: draftProdId,
          targetTitle: 'Produit Privé Cible',
          priceWatchEnabled: true,
        }),
      });
      assert.equal(watchPriv.status, 201);
      const watchPrivJson = (await watchPriv.json()) as { item: { lastObservedPrice: number | null; priceWatchEnabled: boolean } };
      assert.equal(watchPrivJson.item.lastObservedPrice, null);
      assert.equal(watchPrivJson.item.priceWatchEnabled, false);
    });
  } finally {
    if (proc?.pid) {
      try {
        process.kill(-proc.pid, 'SIGTERM');
      } catch {
        try {
          proc.kill('SIGTERM');
        } catch {
          // ignore
        }
      }
    }
    try {
      fs.rmSync(tmpDataDir, { recursive: true, force: true });
    } catch {
      // ignore
    }
  }

  console.log(`\nALL ${passed} GENIUS EXPLORER INTEGRATION & SECURITY TESTS PASSED.`);
}

main().catch((err) => {
  console.error('Explorer verification failed:', err);
  process.exit(1);
});
