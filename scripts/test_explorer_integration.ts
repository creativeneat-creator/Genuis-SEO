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
import { computeHmacHex } from '../server/security.js';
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

    // Security 1: Unauthenticated Explorer endpoint blocked fail-closed (401)
    await test('Security 1: Endpoint Explorer protégé refuse l’accès anonyme (401)', async () => {
      const r = await fetch(`${baseUrl}/api/explorer/search`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: 'Cotonou' }),
      });
      assert.equal(r.status, 401);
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

      // Laisser un avis multi-critères + réponse du propriétaire + signalement
      const revRes = await fetch(`${baseUrl}/api/explorer/reviews`, {
        method: 'POST',
        headers: userHeaders,
        body: JSON.stringify({
          explorerId: seoExplorerId,
          rating: 5,
          criteriaScores: { accueil: 5, fiabilite: 5, qualite: 4, engagements: 5 },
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

      // Admin suspend puis restaure
      const suspRes = await fetch(`${baseUrl}/api/explorer/admin/moderation/${encodeURIComponent(seoExplorerId)}`, {
        method: 'POST',
        headers: adminHeaders,
        body: JSON.stringify({ action: 'suspend', note: 'Contrôle test' }),
      });
      assert.equal(suspRes.status, 200);
      assert.equal(((await suspRes.json()) as { resource: { status: string } }).resource.status, 'suspended');

      const restRes = await fetch(`${baseUrl}/api/explorer/admin/moderation/${encodeURIComponent(seoExplorerId)}`, {
        method: 'POST',
        headers: adminHeaders,
        body: JSON.stringify({ action: 'restore', note: 'Validation test' }),
      });
      assert.equal(restRes.status, 200);
      assert.equal(((await restRes.json()) as { resource: { status: string } }).resource.status, 'verified');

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
