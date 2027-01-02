import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { spawn, type ChildProcess } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import JSZip from 'jszip';
import { computeHmacHex, verifyBridgeV1Signature } from '../server/security.js';
import { buildEmptyProductionState } from '../server/store.js';
import { createTestAccountToken } from '../server/supabaseAuth.js';

const DEV_BASE_URL = process.env.VERIFY_BASE_URL || 'http://127.0.0.1:3000';
const TEST_BRIDGE_SECRET = 'verify_bridge_secret_v4_0123456789';

function getFreePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.unref();
    srv.on('error', reject);
    srv.listen(0, '127.0.0.1', () => {
      const addr = srv.address();
      const port = typeof addr === 'object' && addr ? addr.port : 3098;
      srv.close(() => resolve(port));
    });
  });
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

function buildBridgeV1Headers(secret: string, rawBody: string, overrides?: { timestamp?: string; nonce?: string }) {
  const timestamp = overrides?.timestamp ?? String(Math.floor(Date.now() / 1000));
  const nonce = overrides?.nonce ?? `nonce_${crypto.randomBytes(8).toString('hex')}`;
  const keyId = 'geniis-main';
  const sigHex = computeHmacHex(secret, `${timestamp}.${nonce}.${rawBody}`);
  return {
    'Content-Type': 'application/json',
    'X-Genuis-Bridge-Version': 'v1',
    'X-Genuis-Key-Id': keyId,
    'X-Genuis-Timestamp': timestamp,
    'X-Genuis-Nonce': nonce,
    'X-Genuis-Signature': `sha256=${sigHex}`,
  };
}

function buildLegacyGeniisHeaders(secret: string, rawBody: string, timestampOverride?: string) {
  const timestamp = timestampOverride ?? String(Math.floor(Date.now() / 1000));
  const sigHex = computeHmacHex(secret, `${timestamp}.${rawBody}`);
  return {
    'Content-Type': 'application/json',
    'X-Geniis-Timestamp': timestamp,
    'X-Geniis-Signature': `sha256=${sigHex}`,
  };
}

async function waitForHealth(url: string, timeoutMs = 15000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(`${url}/api/health`);
      if (res.ok) return;
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`Timeout waiting for ${url}/api/health`);
}

async function main() {
  console.log('=== GENIUS SEO V4.0 Verification Suite ===');

  // 1. Unit checks (empty production state + Bridge V1 HMAC/anti-replay)
  await test('Unit: buildEmptyProductionState isolates production from demo seed', () => {
    const empty = buildEmptyProductionState();
    assert.equal(empty.sites.length, 0);
    assert.equal(empty.keywords.length, 0);
    assert.equal(empty.rollups.length, 0);
    assert.equal(empty.audits.length, 0);
    assert.equal(empty.organization.dataNetworkOptIn, false);
  });

  await test('Unit: verifyBridgeV1Signature validates HMAC, rejects replay nonce and expired timestamp', () => {
    const body = JSON.stringify({ ping: true });
    const ts = String(Math.floor(Date.now() / 1000));
    const nonce = `unit_${crypto.randomBytes(8).toString('hex')}`;
    const sig = `sha256=${computeHmacHex(TEST_BRIDGE_SECRET, `${ts}.${nonce}.${body}`)}`;

    const ok1 = verifyBridgeV1Signature({
      secret: TEST_BRIDGE_SECRET,
      rawBody: body,
      versionHeader: 'v1',
      keyIdHeader: 'geniis-main',
      timestampHeader: ts,
      nonceHeader: nonce,
      signatureHeader: sig,
    });
    assert.equal(ok1.ok, true);

    const replay = verifyBridgeV1Signature({
      secret: TEST_BRIDGE_SECRET,
      rawBody: body,
      versionHeader: 'v1',
      keyIdHeader: 'geniis-main',
      timestampHeader: ts,
      nonceHeader: nonce,
      signatureHeader: sig,
    });
    assert.equal(replay.ok, false);
    assert.equal(replay.reason, 'nonce_replay_detected');

    const oldTs = String(Math.floor(Date.now() / 1000) - 600);
    const expiredSig = `sha256=${computeHmacHex(TEST_BRIDGE_SECRET, `${oldTs}.${nonce}2.${body}`)}`;
    const expired = verifyBridgeV1Signature({
      secret: TEST_BRIDGE_SECRET,
      rawBody: body,
      versionHeader: 'v1',
      keyIdHeader: 'geniis-main',
      timestampHeader: oldTs,
      nonceHeader: `${nonce}2`,
      signatureHeader: expiredSig,
    });
    assert.equal(expired.ok, false);
    assert.equal(expired.reason, 'timestamp_outside_replay_window');
  });

  // 2. Live dev server checks
  await test('Live /api/health returns 200', async () => {
    const res = await fetch(`${DEV_BASE_URL}/api/health`);
    assert.equal(res.status, 200);
    const json = (await res.json()) as { ok: boolean; service: string };
    assert.equal(json.ok, true);
    assert.equal(json.service, 'genuis-seo-v1');
  });

  await test('Live API rejects invalid Bearer JWT fail-closed (401 invalid_token)', async () => {
    const r1 = await fetch(`${DEV_BASE_URL}/api/bootstrap`, {
      headers: { Authorization: 'Bearer invalid.token.value' },
    });
    assert.equal(r1.status, 401);
    const b1 = (await r1.json()) as { error: string };
    assert.equal(b1.error, 'invalid_token');

    const r2 = await fetch(`${DEV_BASE_URL}/api/auth/status`, {
      headers: { Authorization: 'Bearer invalid.token.value' },
    });
    assert.equal(r2.status, 401);
    const b2 = (await r2.json()) as { error: string };
    assert.equal(b2.error, 'invalid_token');
  });

  await test('Live SSRF protection blocks localhost, metadata, and private IP on POST /api/sites', async () => {
    const loginRes = await fetch(`${DEV_BASE_URL}/api/auth/test-login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ accountType: 'user' }),
    });
    const { token } = (await loginRes.json()) as { token: string };
    for (const badUrl of ['http://127.0.0.1:8080', 'http://169.254.169.254/latest/meta-data', 'http://10.0.0.1']) {
      const res = await fetch(`${DEV_BASE_URL}/api/sites`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ siteName: 'Bad SSRF Test', siteUrl: badUrl }),
      });
      assert.equal(res.status, 400, `Expected 400 for ${badUrl}`);
    }
  });

  await test('Universal tracker /t.js is < 4 KB gzipped', async () => {
    const res = await fetch(`${DEV_BASE_URL}/t.js?key=gs_verify_demo`);
    assert.equal(res.status, 200);
    const script = await res.text();
    const gzBytes = zlib.gzipSync(Buffer.from(script, 'utf8')).length;
    assert.ok(gzBytes < 4096, `Expected /t.js gzipped size < 4096, got ${gzBytes}`);
  });

  await test('Collector POST /v1/collect & POST /v1/collect/bot ingest events cleanly', async () => {
    const bootRes = await fetch(`${DEV_BASE_URL}/api/bootstrap`);
    assert.equal(bootRes.status, 200);
    const boot = (await bootRes.json()) as {
      sites: Array<{ id: string; genuisSiteKey: string }>;
    };
    assert.ok(boot.sites.length > 0, 'Expected at least 1 site in dev bootstrap');
    const targetSite = boot.sites[0];

    const collectRes = await fetch(`${DEV_BASE_URL}/v1/collect`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        siteKey: targetSite.genuisSiteKey,
        eventName: 'page_view',
        path: '/verify-smoke',
        deviceType: 'desktop',
        countryCode: 'BJ',
        cwv: { lcp: 1450, inp: 90, cls: 0.02, ttfb: 220 },
      }),
    });
    assert.equal(collectRes.status, 202);
    const collectJson = (await collectRes.json()) as { ok: boolean; trackingStatus: string };
    assert.equal(collectJson.ok, true);
    assert.equal(collectJson.trackingStatus, 'tracking_active');

    const botRes = await fetch(`${DEV_BASE_URL}/v1/collect/bot`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        siteKey: targetSite.genuisSiteKey,
        userAgent: 'Mozilla/5.0 AppleWebKit/537.36 (compatible; GPTBot/1.0)',
        path: '/verify-smoke',
        statusCode: 200,
      }),
    });
    assert.equal(botRes.status, 202);
    const botJson = (await botRes.json()) as { ok: boolean; botFamily: string };
    assert.equal(botJson.botFamily, 'GPTBot');
  });

  await test('Keywords never invent metrics (0 unverified) & CSV import deduplicates', async () => {
    const bootRes = await fetch(`${DEV_BASE_URL}/api/bootstrap`);
    const boot = (await bootRes.json()) as { sites: Array<{ id: string }> };
    const siteId = boot.sites[0].id;

    const kwRes = await fetch(`${DEV_BASE_URL}/api/keywords`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        siteId,
        term: `audit seo cotonou ${Date.now()}`,
        intent: 'commercial',
        cluster: 'Verify',
        targetUrl: '/verify-kw',
      }),
    });
    assert.equal(kwRes.status, 201);
    const kwJson = (await kwRes.json()) as {
      ok: boolean;
      keyword: { volumeEst: number; difficulty: number; cpcUsd: number; dataStatus: string };
    };
    assert.equal(kwJson.keyword.volumeEst, 0);
    assert.equal(kwJson.keyword.difficulty, 0);
    assert.equal(kwJson.keyword.cpcUsd, 0);
    assert.equal(kwJson.keyword.dataStatus, 'unverified');

    const csvUnique = `mot_verify_${Date.now()}`;
    const csvText = `term,intent,cluster,targetUrl\n${csvUnique},informational,Verify,/v1\n${csvUnique},informational,Verify,/v1`;
    const importRes = await fetch(`${DEV_BASE_URL}/api/keywords/import`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ siteId, csvText }),
    });
    assert.equal(importRes.status, 201);
    const importJson = (await importRes.json()) as { ok: boolean; addedCount: number };
    assert.equal(importJson.addedCount, 1);
  });

  await test('Data Network suppresses benchmarks below minimum 5 contributors', async () => {
    const res = await fetch(`${DEV_BASE_URL}/api/data-network/benchmarks`);
    assert.equal(res.status, 200);
    const json = (await res.json()) as {
      ok: boolean;
      thresholdMet: boolean;
      reason?: string;
      minimumRequired: number;
    };
    assert.equal(json.minimumRequired, 5);
    assert.equal(json.thresholdMet, false);
    assert.equal(json.reason, 'small_group_suppressed');
  });

  await test('WordPress v4.1 ZIP & Laravel SDK ZIP pack cleanly with /t.js, local SEO, migration & zero legacy GENUIS REACH', async () => {
    const wpRes = await fetch(`${DEV_BASE_URL}/api/wordpress/download?siteKey=gs_verify`);
    assert.equal(wpRes.status, 200);
    const wpZip = await JSZip.loadAsync(Buffer.from(await wpRes.arrayBuffer()));
    const wpFiles = Object.keys(wpZip.files);
    assert.ok(wpFiles.length >= 4);
    assert.ok(wpFiles.some((f) => f.endsWith('genuis-seo-connector.php')));
    assert.ok(wpFiles.some((f) => f.endsWith('includes/local-seo.php')));
    assert.ok(wpFiles.some((f) => f.endsWith('includes/migration-yoast-rankmath.php')));
    let combinedWp = '';
    for (const f of wpFiles) {
      if (!wpZip.files[f].dir) {
        combinedWp += await wpZip.files[f].async('string');
      }
    }
    assert.ok(combinedWp.includes('/t.js'), 'WordPress plugin must point tracker to /t.js');
    assert.ok(!/genuis\s*reach/i.test(combinedWp), 'WordPress plugin must not mention legacy GENUIS REACH');

    const larRes = await fetch(`${DEV_BASE_URL}/api/sdk/laravel/download?siteKey=gs_verify`);
    assert.equal(larRes.status, 200);
    const larZip = await JSZip.loadAsync(Buffer.from(await larRes.arrayBuffer()));
    const larFiles = Object.keys(larZip.files);
    assert.ok(larFiles.some((f) => f.endsWith('composer.json')));
    assert.ok(larFiles.some((f) => f.endsWith('GeniusSeoClient.php')));
    assert.ok(larFiles.some((f) => f.endsWith('TrackAiBots.php')));
  });

  await test('V3.0 Public endpoints, Zero-Party Intent Graph, AI Q&A, GEO, Give-to-Get & Idempotent Payments', async () => {
    const plansRes = await fetch(`${DEV_BASE_URL}/api/public/plans`);
    assert.equal(plansRes.status, 200);
    const plansJson = (await plansRes.json()) as { ok: boolean; plans: unknown[] };
    assert.equal(plansJson.ok, true);
    assert.ok(plansJson.plans.length >= 4);

    const wpInfoRes = await fetch(`${DEV_BASE_URL}/api/public/wordpress-info`);
    assert.equal(wpInfoRes.status, 200);
    const wpInfo = (await wpInfoRes.json()) as { version: string; sha256?: string; sha256Checksum?: string };
    assert.equal(wpInfo.version, '1.0.0');
    const hash = wpInfo.sha256 || wpInfo.sha256Checksum || '';
    assert.equal(hash.length, 64);

    const badPublicAudit = await fetch(`${DEV_BASE_URL}/api/public/express-audit`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url: 'http://127.0.0.1:8080' }),
    });
    assert.equal(badPublicAudit.status, 400);

    const pubAudit = await fetch(`${DEV_BASE_URL}/api/public/express-audit`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url: 'https://example.com' }),
    });
    assert.equal(pubAudit.status, 200);
    const pubAuditJson = (await pubAudit.json()) as { ok: boolean; readOnlyNotice: string };
    assert.equal(pubAuditJson.readOnlyNotice, 'Recommandation seulement — écriture absente');

    const bootRes = await fetch(`${DEV_BASE_URL}/api/bootstrap`);
    const boot = (await bootRes.json()) as {
      sites: Array<{ id: string; genuisSiteKey: string }>;
      organization: { creditsBalance: number };
    };
    const targetSite = boot.sites[0];

    const zpRes = await fetch(`${DEV_BASE_URL}/v1/collect`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        siteKey: targetSite.genuisSiteKey,
        eventName: 'form_start',
        path: '/devis-seo',
        scrollDepth: 82,
        durationSec: 120,
        formHesitationMs: 4800,
        internalSearchTerm: 'audit wordpress',
        utmSource: 'linkedin',
        utmMedium: 'organic',
        utmCampaign: 'q4_launch',
        revenueUsd: 199,
      }),
    });
    assert.equal(zpRes.status, 202);

    const afterZpBootRes = await fetch(`${DEV_BASE_URL}/api/bootstrap?siteId=${encodeURIComponent(targetSite.id)}`);
    const afterZpBoot = (await afterZpBootRes.json()) as { zeroPartyIntent: Array<{ path: string; inferredIntent: string }> };
    assert.ok(afterZpBoot.zeroPartyIntent.some((z) => z.path === '/devis-seo'));

    const aiQRes = await fetch(`${DEV_BASE_URL}/api/ai/analytics-query`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ siteId: targetSite.id, question: 'Quelles pages convertissent le mieux ?', lang: 'fr' }),
    });
    assert.equal(aiQRes.status, 200);
    const aiQJson = (await aiQRes.json()) as { ok: boolean; dataSource: string };
    assert.equal(aiQJson.dataSource, 'observed_tracker');

    const geoRes = await fetch(`${DEV_BASE_URL}/api/innovations/geo`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        siteId: targetSite.id,
        engine: 'ChatGPT',
        queryPrompt: 'Meilleur outil SEO francophone',
        cited: true,
        sentiment: 'positive',
      }),
    });
    assert.equal(geoRes.status, 201);

    const idempKey = `verify_pay_${Date.now()}`;
    const pay1 = await fetch(`${DEV_BASE_URL}/api/payments/checkout`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        provider: 'feexpay',
        planCode: 'pro',
        amountUsd: 79,
        creditsGranted: 1500,
        idempotencyKey: idempKey,
      }),
    });
    assert.equal(pay1.status, 201);
    const pay1Json = (await pay1.json()) as { duplicate: boolean; transaction: { id: string; status: string } };
    assert.equal(pay1Json.duplicate, false);

    const pay2 = await fetch(`${DEV_BASE_URL}/api/payments/checkout`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        provider: 'feexpay',
        planCode: 'pro',
        amountUsd: 79,
        creditsGranted: 1500,
        idempotencyKey: idempKey,
      }),
    });
    assert.equal(pay2.status, 201);
    const pay2Json = (await pay2.json()) as { duplicate: boolean; transaction: { id: string } };
    assert.equal(pay2Json.duplicate, true);
    assert.equal(pay2Json.transaction.id, pay1Json.transaction.id);

    const adminLoginRes = await fetch(`${DEV_BASE_URL}/api/auth/test-login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ accountType: 'admin' }),
    });
    const adminLogin = (await adminLoginRes.json()) as { token: string };

    const admPay = await fetch(`${DEV_BASE_URL}/api/admin/payments/${encodeURIComponent(pay1Json.transaction.id)}/action`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminLogin.token}`,
      },
      body: JSON.stringify({ status: 'confirmed' }),
    });
    assert.equal(admPay.status, 200);
    const admPayJson = (await admPay.json()) as { transaction: { status: string } };
    assert.equal(admPayJson.transaction.status, 'confirmed');
  });

  // 3. Ephemeral Production-Mode Server Verification (Auth fail-closed, Empty seed, Bridge V1, SSO, Ownership, Tool guard)
  const prodPort = await getFreePort();
  const PROD_BASE_URL = `http://127.0.0.1:${prodPort}`;
  let prodProc: ChildProcess | null = null;
  const tmpProdDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'genius-seo-verify-'));
  try {
    const tsxCli = path.resolve('node_modules/tsx/dist/cli.mjs');
    prodProc = spawn(process.execPath, [tsxCli, 'server.ts'], {
      detached: true,
      env: {
        ...process.env,
        PORT: String(prodPort),
        APP_URL: PROD_BASE_URL,
        NODE_ENV: 'production',
        DISABLE_DEMO_SEED: 'true',
        ENFORCE_API_AUTH: 'true',
        GENUIS_BRIDGE_SECRET: TEST_BRIDGE_SECRET,
        GENIIS_BRIDGE_SECRET: TEST_BRIDGE_SECRET,
        GENIUS_SEO_DATA_DIR: tmpProdDataDir,
        SUPABASE_URL: '',
        VITE_SUPABASE_URL: '',
        SUPABASE_SERVICE_ROLE_KEY: '',
        DATABASE_URL: '',
      },
      stdio: ['ignore', 'pipe', 'pipe'],
    });

    await waitForHealth(PROD_BASE_URL);

    await test('Production server enforces auth fail-closed on protected API & admin routes', async () => {
      const r1 = await fetch(`${PROD_BASE_URL}/api/bootstrap`);
      assert.equal(r1.status, 401);
      const b1 = (await r1.json()) as { error: string };
      assert.equal(b1.error, 'auth_required');

      const r2 = await fetch(`${PROD_BASE_URL}/api/admin/memberships`);
      assert.equal(r2.status, 401);
      const b2 = (await r2.json()) as { error: string };
      assert.equal(b2.error, 'auth_required');
    });

    await test('Production Bridge V1: HMAC, anti-replay, unverified ownership, SSO single-use, tool guard, and disconnect', async () => {
      const syncBody = JSON.stringify({
        tenantOrgId: 'org-geniis-prod-verify',
        externalSiteId: 'ext-verify-001',
        siteName: 'Verify Production Site',
        siteUrl: 'https://example.org',
        action: 'upsert',
      });
      const headers = buildBridgeV1Headers(TEST_BRIDGE_SECRET, syncBody);
      const syncRes = await fetch(`${PROD_BASE_URL}/api/bridge/v1/sync-site`, {
        method: 'POST',
        headers,
        body: syncBody,
      });
      assert.equal(syncRes.status, 200);
      const syncJson = (await syncRes.json()) as {
        ok: boolean;
        genuisSeoSiteId: string;
        trackingSnippet: string;
      };
      assert.ok(syncJson.genuisSeoSiteId);
      assert.ok(syncJson.trackingSnippet.includes('/t.js?key='));

      // Replay exact same nonce & signature -> 401
      const replayRes = await fetch(`${PROD_BASE_URL}/api/bridge/v1/sync-site`, {
        method: 'POST',
        headers,
        body: syncBody,
      });
      assert.equal(replayRes.status, 401);

      // Launch token + single-use SSO cookie + empty production state + unverified ownership
      const launchBody = JSON.stringify({
        externalSiteId: 'ext-verify-001',
        targetTab: 'analytics',
      });
      const launchRes = await fetch(`${PROD_BASE_URL}/api/bridge/v1/launch-token`, {
        method: 'POST',
        headers: buildBridgeV1Headers(TEST_BRIDGE_SECRET, launchBody),
        body: launchBody,
      });
      assert.equal(launchRes.status, 200);
      const launchJson = (await launchRes.json()) as { launchUrl: string };

      const ssoRes = await fetch(launchJson.launchUrl, { redirect: 'manual' });
      assert.equal(ssoRes.status, 302);
      const setCookie = ssoRes.headers.get('set-cookie') || '';
      assert.ok(setCookie.includes('genuis_sso_session='));
      const cookiePair = setCookie.split(';')[0];

      // Replay SSO code -> 401
      const ssoReplayRes = await fetch(launchJson.launchUrl, { redirect: 'manual' });
      assert.equal(ssoReplayRes.status, 401);

      // Bootstrap with SSO cookie shows zero demo sites/rollups and unverified ownership on synced site
      const ssoBootRes = await fetch(`${PROD_BASE_URL}/api/bootstrap?siteId=${encodeURIComponent(syncJson.genuisSeoSiteId)}`, {
        headers: { Cookie: cookiePair },
      });
      assert.equal(ssoBootRes.status, 200);
      const ssoBoot = (await ssoBootRes.json()) as {
        sites: Array<{ id: string; ownershipVerified: boolean }>;
        rollups: Array<{ pageviews: number }>;
        keywords: unknown[];
      };
      assert.equal(ssoBoot.sites.length, 1);
      assert.equal(ssoBoot.sites[0].ownershipVerified, false);
      assert.equal(ssoBoot.rollups.length, 1);
      assert.equal(ssoBoot.rollups[0].pageviews, 0);
      assert.equal(ssoBoot.keywords.length, 0);

      // Ownership verification without published challenge returns 422
      const verifyOwnRes = await fetch(
        `${PROD_BASE_URL}/api/sites/${encodeURIComponent(syncJson.genuisSeoSiteId)}/verify-ownership`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Cookie: cookiePair },
          body: JSON.stringify({ method: 'html_meta' }),
        }
      );
      assert.equal(verifyOwnRes.status, 422);

      // Geniis tool apply_approved_seo_fix requires humanApproved=true -> 403
      const toolBody = JSON.stringify({
        siteId: syncJson.genuisSeoSiteId,
        humanApproved: false,
        payload: { issueId: 'iss_none' },
      });
      const toolRes = await fetch(`${PROD_BASE_URL}/api/integrations/geniis/tools/apply_approved_seo_fix`, {
        method: 'POST',
        headers: buildLegacyGeniisHeaders(TEST_BRIDGE_SECRET, toolBody),
        body: toolBody,
      });
      assert.equal(toolRes.status, 403);
      const toolJson = (await toolRes.json()) as { error: string };
      assert.equal(toolJson.error, 'human_approval_required_for_sensitive_action');

      // Disconnect cleanup
      const discBody = JSON.stringify({ externalSiteId: 'ext-verify-001', action: 'disconnect' });
      const discRes = await fetch(`${PROD_BASE_URL}/api/bridge/v1/sync-site`, {
        method: 'POST',
        headers: buildBridgeV1Headers(TEST_BRIDGE_SECRET, discBody),
        body: discBody,
      });
      assert.equal(discRes.status, 200);
      const discJson = (await discRes.json()) as { status: string };
      assert.equal(discJson.status, 'disconnected');
    });
  } finally {
    if (prodProc?.pid) {
      try {
        process.kill(-prodProc.pid, 'SIGTERM');
      } catch {
        try {
          prodProc.kill('SIGTERM');
        } catch {
          // ignore
        }
      }
    }
    try {
      fs.rmSync(tmpProdDataDir, { recursive: true, force: true });
    } catch {
      // ignore cleanup error
    }
  }

  console.log(`\nALL ${passed} VERIFICATION SUITES PASSED.`);
}

main().catch((err) => {
  console.error('Verification failed:', err);
  process.exit(1);
});
