import crypto from 'crypto';
import dns from 'dns/promises';
import fs from 'fs';
import net from 'net';
import path from 'path';
import type { Request, Response, NextFunction } from 'express';

const REPLAY_WINDOW_MS = 5 * 60 * 1000; // 5 minutes anti-replay window
const NONCE_TTL_MS = 10 * 60 * 1000; // 10 minutes nonce replay cache
const rateBuckets = new Map<string, { count: number; resetAt: number }>();
const seenBridgeNonces = new Map<string, number>();

const DATA_DIR = path.resolve(process.env.GENIUS_SEO_DATA_DIR || path.join(process.cwd(), 'data'));
const RUNTIME_SECRETS_PATH = path.join(DATA_DIR, '.runtime-secrets.json');
const runtimeSecretCache = new Map<string, string>();
let warnedMissingSecret = false;

export function getOrCreateRuntimeSecret(envVarNames: string[], purposeKey: string): string {
  for (const name of envVarNames) {
    const val = String(process.env[name] || '').trim();
    if (val) return val;
  }
  const cached = runtimeSecretCache.get(purposeKey);
  if (cached) return cached;

  try {
    if (fs.existsSync(RUNTIME_SECRETS_PATH)) {
      const parsed = JSON.parse(fs.readFileSync(RUNTIME_SECRETS_PATH, 'utf8')) as Record<string, string>;
      if (parsed && typeof parsed[purposeKey] === 'string' && parsed[purposeKey].length >= 32) {
        runtimeSecretCache.set(purposeKey, parsed[purposeKey]);
        return parsed[purposeKey];
      }
    }
  } catch {
    // Regenerate below if unreadable
  }

  if (process.env.NODE_ENV === 'production' && !warnedMissingSecret) {
    warnedMissingSecret = true;
    console.warn(`[GENIUS SEO SECURITY] ${envVarNames[0]} missing in production; using persisted runtime secret.`);
  }

  const generated = crypto.randomBytes(32).toString('hex');
  runtimeSecretCache.set(purposeKey, generated);
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true, mode: 0o700 });
    let current: Record<string, string> = {};
    if (fs.existsSync(RUNTIME_SECRETS_PATH)) {
      try {
        current = JSON.parse(fs.readFileSync(RUNTIME_SECRETS_PATH, 'utf8')) as Record<string, string>;
      } catch {
        current = {};
      }
    }
    const next = { ...current, [purposeKey]: generated };
    const tmpPath = `${RUNTIME_SECRETS_PATH}.${process.pid}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(next), { encoding: 'utf8', mode: 0o600 });
    fs.renameSync(tmpPath, RUNTIME_SECRETS_PATH);
  } catch {
    // Non-fatal in read-only filesystem
  }
  return generated;
}

export function getGeniisAppUrl(): string {
  return (process.env.GENIIS_APP_URL || process.env.GENIIS_URL || '').trim().replace(/\/+$/, '');
}

export function getGeniisBridgeKeyId(): string {
  return (process.env.GENIIS_BRIDGE_KEY_ID || process.env.GENUIS_BRIDGE_KEY_ID || 'genuis-seo-v1').trim();
}

export function getGeniisBridgeSecret(): string {
  return (
    process.env.GENIIS_BRIDGE_SECRET ||
    process.env.GENUIS_BRIDGE_SECRET ||
    process.env.GENIUS_BRIDGE_SECRET ||
    ''
  ).trim();
}

export function getGeniisWebhookSecret(): string {
  return (process.env.GENIIS_WEBHOOK_SECRET || process.env.GENUIS_WEBHOOK_SECRET || getGeniisBridgeSecret()).trim();
}

export function getGenuisWebhookUrl(): string {
  return (process.env.GENIIS_WEBHOOK_URL || process.env.GENUIS_WEBHOOK_URL || '').trim().replace(/\/+$/, '');
}

export function getGeniisSsoTtlSeconds(): number {
  const raw = Number(process.env.GENIIS_SSO_TTL_SECONDS || 60);
  if (!Number.isFinite(raw)) return 60;
  return Math.max(30, Math.min(120, Math.round(raw)));
}

export function getGeniisAllowedOrigins(): string[] {
  const origins = new Set<string>();
  const add = (candidate: string) => {
    const clean = candidate.trim();
    if (!clean) return;
    try {
      const u = new URL(clean);
      if (u.protocol === 'https:' || u.protocol === 'http:') {
        origins.add(u.origin);
      }
    } catch {
      // ignore invalid origin
    }
  };
  const appUrl = getGeniisAppUrl();
  if (appUrl) add(appUrl);
  for (const part of String(process.env.GENIIS_ALLOWED_ORIGIN || '').split(',')) {
    add(part);
  }
  return Array.from(origins);
}

export function getWhatsAdsBridgeSecret(): string {
  return String(process.env.WHATSADS_BRIDGE_SECRET || '').trim();
}

export function getExplorerBridgeConfig() {
  const apiUrl = String(process.env.EXPLORER_API_URL || '').trim().replace(/\/+$/, '');
  const eventsPath = String(process.env.EXPLORER_EVENTS_PATH || '/api/v1/explorer/webhook').trim();
  const keyId = String(process.env.EXPLORER_KEY_ID || 'genius-seo-explorer-v1').trim();
  const bridgeSecret = String(process.env.EXPLORER_BRIDGE_SECRET || '').trim();
  const webhookSecret = String(process.env.EXPLORER_WEBHOOK_SECRET || bridgeSecret).trim();
  const previousKeyId = String(process.env.EXPLORER_PREVIOUS_KEY_ID || '').trim();
  const previousWebhookSecret = String(
    process.env.EXPLORER_PREVIOUS_WEBHOOK_SECRET || process.env.EXPLORER_PREVIOUS_BRIDGE_SECRET || ''
  ).trim();
  const whatsAdsEventsUrl = String(process.env.WHATSADS_EXPLORER_STATS_URL || '').trim().replace(/\/+$/, '');
  return {
    apiUrl,
    eventsPath: eventsPath.startsWith('/') ? eventsPath : `/${eventsPath}`,
    keyId,
    bridgeSecret,
    webhookSecret,
    previousKeyId,
    previousWebhookSecret,
    whatsAdsEventsUrl,
    remoteConfigured: Boolean(apiUrl && bridgeSecret),
  };
}

export function getSessionSecret(): string {
  return getOrCreateRuntimeSecret(
    ['SESSION_SECRET', 'SESSION_SIGNING_SECRET', 'TEST_SESSION_SECRET'],
    'session_signing'
  );
}

/**
 * Generates HMAC-SHA256 signature matching the exact bridge contract:
 * HMAC-SHA256(secret, `${timestamp}.${rawBody}`) or HMAC-SHA256(secret, rawBody)
 */
export function computeHmacHex(secret: string, payload: string): string {
  return crypto.createHmac('sha256', secret).update(payload, 'utf8').digest('hex');
}

export function safeCompareHex(a: string, b: string): boolean {
  const cleanA = a.replace(/^sha256=/i, '').trim().toLowerCase();
  const cleanB = b.replace(/^sha256=/i, '').trim().toLowerCase();
  if (cleanA.length !== cleanB.length || cleanA.length === 0) return false;
  try {
    return crypto.timingSafeEqual(Buffer.from(cleanA, 'hex'), Buffer.from(cleanB, 'hex'));
  } catch {
    return false;
  }
}

export function verifyBridgeSignature(options: {
  secret: string;
  rawBody: string;
  signatureHeader?: string;
  timestampHeader?: string;
  requireTimestamp?: boolean;
}): { ok: boolean; reason?: string } {
  const { secret, rawBody, signatureHeader, timestampHeader, requireTimestamp = true } = options;

  if (!secret) {
    return { ok: false, reason: 'bridge_secret_not_configured' };
  }
  if (!signatureHeader) {
    return { ok: false, reason: 'missing_signature_header' };
  }

  if (requireTimestamp) {
    if (!timestampHeader) {
      return { ok: false, reason: 'missing_timestamp_header' };
    }
    const tsNum = Number(timestampHeader);
    const parsedMs = Number.isFinite(tsNum)
      ? (tsNum < 1e12 ? tsNum * 1000 : tsNum)
      : Date.parse(timestampHeader);
    if (!Number.isFinite(parsedMs)) {
      return { ok: false, reason: 'invalid_timestamp' };
    }
    if (Math.abs(Date.now() - parsedMs) > REPLAY_WINDOW_MS) {
      return { ok: false, reason: 'timestamp_outside_replay_window' };
    }
    const signedPayload = `${timestampHeader}.${rawBody}`;
    const expected = computeHmacHex(secret, signedPayload);
    if (safeCompareHex(signatureHeader, expected)) {
      return { ok: true };
    }
    return { ok: false, reason: 'invalid_hmac_signature' };
  }

  // WhatsAds supports either HMAC of timestamp.body or HMAC of body
  if (timestampHeader) {
    const tsNum = Number(timestampHeader);
    const parsedMs = Number.isFinite(tsNum)
      ? (tsNum < 1e12 ? tsNum * 1000 : tsNum)
      : Date.parse(timestampHeader);
    if (Number.isFinite(parsedMs) && Math.abs(Date.now() - parsedMs) <= REPLAY_WINDOW_MS) {
      const expectedTs = computeHmacHex(secret, `${timestampHeader}.${rawBody}`);
      if (safeCompareHex(signatureHeader, expectedTs)) {
        return { ok: true };
      }
    }
  }
  const expectedRaw = computeHmacHex(secret, rawBody);
  if (safeCompareHex(signatureHeader, expectedRaw)) {
    return { ok: true };
  }
  return { ok: false, reason: 'invalid_hmac_signature' };
}

/**
 * Verifies /api/bridge/v1/* headers from the Geniis Bridge spec:
 * X-Genuis-Bridge-Version, X-Genuis-Key-Id, X-Genuis-Timestamp (±300s),
 * X-Genuis-Nonce (10 min replay lock), X-Genuis-Signature: sha256=<hex>
 */
export function verifyBridgeV1Signature(options: {
  secret: string;
  expectedKeyId?: string;
  fallbackKeys?: Array<{ keyId?: string; secret: string }>;
  rawBody: string;
  versionHeader?: string;
  keyIdHeader?: string;
  timestampHeader?: string;
  nonceHeader?: string;
  signatureHeader?: string;
}): { ok: boolean; reason?: string; matchedKeyId?: string } {
  const {
    secret,
    expectedKeyId: explicitKeyId,
    fallbackKeys = [],
    rawBody,
    versionHeader,
    keyIdHeader,
    timestampHeader,
    nonceHeader,
    signatureHeader,
  } = options;

  const primaryKeyId = (
    explicitKeyId ||
    process.env.GENIIS_BRIDGE_KEY_ID ||
    process.env.GENUIS_BRIDGE_KEY_ID ||
    ''
  ).trim();

  const candidateKeys: Array<{ keyId: string; secret: string }> = [];
  if (secret) candidateKeys.push({ keyId: primaryKeyId, secret });
  for (const fk of fallbackKeys) {
    if (fk.secret && fk.secret.trim()) {
      candidateKeys.push({ keyId: (fk.keyId || '').trim(), secret: fk.secret.trim() });
    }
  }

  if (candidateKeys.length === 0) return { ok: false, reason: 'bridge_secret_not_configured' };
  if (!versionHeader || !['v1', '1', '1.0'].includes(versionHeader.trim().toLowerCase())) {
    return { ok: false, reason: 'invalid_bridge_version' };
  }
  const incomingKeyId = (keyIdHeader || '').trim();
  if (!incomingKeyId) {
    return { ok: false, reason: 'missing_key_id' };
  }

  // Match active or rotation-window previous key by keyId
  const matchingCandidates = candidateKeys.filter((k) => !k.keyId || k.keyId === incomingKeyId);
  if (matchingCandidates.length === 0) {
    return { ok: false, reason: 'unknown_bridge_key_id' };
  }

  if (!timestampHeader) return { ok: false, reason: 'missing_timestamp_header' };
  const tsNum = Number(timestampHeader);
  const parsedMs = Number.isFinite(tsNum)
    ? (tsNum < 1e12 ? tsNum * 1000 : tsNum)
    : Date.parse(timestampHeader);
  if (!Number.isFinite(parsedMs) || Math.abs(Date.now() - parsedMs) > REPLAY_WINDOW_MS) {
    return { ok: false, reason: 'timestamp_outside_replay_window' };
  }

  const nonce = (nonceHeader || '').trim();
  if (nonce.length < 8 || nonce.length > 128) {
    return { ok: false, reason: 'invalid_or_missing_nonce' };
  }

  const now = Date.now();
  if (seenBridgeNonces.size > 5000) {
    for (const [k, exp] of seenBridgeNonces.entries()) {
      if (exp < now) seenBridgeNonces.delete(k);
    }
    // Hard cap against memory exhaustion if flooded with valid nonces inside TTL
    if (seenBridgeNonces.size > 20000) {
      const excess = seenBridgeNonces.size - 15000;
      let removed = 0;
      for (const k of seenBridgeNonces.keys()) {
        seenBridgeNonces.delete(k);
        removed += 1;
        if (removed >= excess) break;
      }
    }
  }
  const nonceKey = `${incomingKeyId}:${nonce}`;
  const existingExp = seenBridgeNonces.get(nonceKey);
  if (existingExp && existingExp > now) {
    return { ok: false, reason: 'nonce_replay_detected' };
  }

  if (!signatureHeader || !/^sha256=/i.test(signatureHeader.trim())) {
    return { ok: false, reason: 'invalid_signature_format' };
  }

  // Strictly bind HMAC signature to timestamp, nonce, and rawBody to guarantee replay protection integrity
  const signedInput = `${timestampHeader}.${nonce}.${rawBody}`;
  const validCandidate = matchingCandidates.find((c) => safeCompareHex(signatureHeader, computeHmacHex(c.secret, signedInput)));
  if (!validCandidate) {
    return { ok: false, reason: 'invalid_hmac_signature' };
  }

  seenBridgeNonces.set(nonceKey, now + NONCE_TTL_MS);
  return { ok: true, matchedKeyId: incomingKeyId };
}

export function signSsoSessionCookie(payload: {
  siteId: string;
  source: string;
  exp: number;
  role?: 'viewer' | 'analyst' | 'editor';
}): string {
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = computeHmacHex(getSessionSecret(), encoded);
  return `${encoded}.${sig}`;
}

export function verifySsoSessionCookie(
  rawValue?: string
): { siteId: string; source: string; exp: number; role: 'viewer' | 'analyst' | 'editor' } | null {
  if (!rawValue) return null;
  const parts = rawValue.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  const expected = computeHmacHex(getSessionSecret(), encoded);
  if (!safeCompareHex(sig, expected)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as {
      siteId?: string;
      source?: string;
      exp?: number;
      role?: string;
    };
    if (!parsed.siteId || !parsed.exp || parsed.exp < Date.now()) return null;
    const role: 'viewer' | 'analyst' | 'editor' =
      parsed.role === 'editor' || parsed.role === 'analyst' || parsed.role === 'viewer' ? parsed.role : 'viewer';
    return { siteId: parsed.siteId, source: parsed.source || 'geniis', exp: parsed.exp, role };
  } catch {
    return null;
  }
}

export function isPrivateIp(ip: string): boolean {
  if (net.isIPv4(ip)) {
    const parts = ip.split('.').map(Number);
    const [a, b] = parts;
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
    if (a >= 224) return true;
    return false;
  }
  if (net.isIPv6(ip)) {
    const normalized = ip.toLowerCase();
    if (normalized === '::1' || normalized === '::') return true;
    if (normalized.startsWith('fc') || normalized.startsWith('fd')) return true;
    if (normalized.startsWith('fe80:')) return true;
    if (normalized.startsWith('::ffff:')) {
      return isPrivateIp(normalized.slice(7));
    }
    return false;
  }
  return true;
}

export interface SafeUrlResult {
  ok: boolean;
  reason?: string;
  normalizedUrl?: string;
  normalizedDomain?: string;
  parsed?: URL;
}

export async function validateSafePublicUrl(
  rawUrl: string,
  options: { requireHttps?: boolean; resolveDns?: boolean } = {}
): Promise<SafeUrlResult> {
  const { requireHttps = false, resolveDns = false } = options;
  let candidate = (rawUrl || '').trim();
  if (!candidate) return { ok: false, reason: 'empty_url' };
  if (!/^https?:\/\//i.test(candidate)) {
    candidate = `https://${candidate}`;
  }

  let parsed: URL;
  try {
    parsed = new URL(candidate);
  } catch {
    return { ok: false, reason: 'invalid_url_syntax' };
  }

  if (requireHttps && parsed.protocol !== 'https:') {
    return { ok: false, reason: 'https_required' };
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return { ok: false, reason: 'unsupported_protocol' };
  }
  if (parsed.username || parsed.password) {
    return { ok: false, reason: 'credentials_in_url_forbidden' };
  }

  const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '').replace(/\.$/, '');
  if (
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host === 'metadata.google.internal' ||
    host === '169.254.169.254'
  ) {
    return { ok: false, reason: 'private_host_blocked' };
  }

  if (net.isIP(host) && isPrivateIp(host)) {
    return { ok: false, reason: 'private_ip_blocked' };
  }

  if (resolveDns && !net.isIP(host)) {
    try {
      const addresses = await dns.lookup(host, { all: true });
      if (!addresses.length) {
        return { ok: false, reason: 'dns_no_records' };
      }
      for (const addr of addresses) {
        if (isPrivateIp(addr.address)) {
          return { ok: false, reason: 'dns_resolved_to_private_ip' };
        }
      }
    } catch {
      return { ok: false, reason: 'dns_resolution_failed' };
    }
  }

  const normalizedDomain = host.replace(/^www\./, '');
  const cleanPath = parsed.pathname === '/' ? '' : parsed.pathname.replace(/\/+$/, '');
  const normalizedUrl = `${parsed.protocol}//${host}${cleanPath}${parsed.search}`;

  return { ok: true, normalizedUrl, normalizedDomain, parsed };
}

export function rateLimitMiddleware(options: { windowMs: number; max: number; prefix: string }) {
  return (req: Request, res: Response, next: NextFunction) => {
    const ip = req.ip || req.socket.remoteAddress || 'unknown';
    const key = `${options.prefix}:${ip}`;
    const now = Date.now();
    if (rateBuckets.size > 2000) {
      for (const [k, b] of rateBuckets.entries()) {
        if (now > b.resetAt) rateBuckets.delete(k);
      }
    }
    const bucket = rateBuckets.get(key);
    if (!bucket || now > bucket.resetAt) {
      rateBuckets.set(key, { count: 1, resetAt: now + options.windowMs });
      return next();
    }
    bucket.count += 1;
    if (bucket.count > options.max) {
      res.setHeader('Retry-After', String(Math.ceil((bucket.resetAt - now) / 1000)));
      return res.status(429).json({ ok: false, error: 'rate_limit_exceeded' });
    }
    return next();
  };
}

/**
 * Non-blocking statistical rate guard: returns true if under budget, false if burst exceeded.
 * Used on public redirects (/r/:slug) so shared mobile/CGNAT IPs are never blocked from reaching WhatsApp/storefronts,
 * while excess bot/spam hits cannot bloat server RAM, disk, or Supabase snapshot egress.
 */
export function consumeSoftRateLimit(prefix: string, ipOrKey: string, windowMs = 60_000, max = 60): boolean {
  const key = `${prefix}:${ipOrKey || 'unknown'}`;
  const now = Date.now();
  if (rateBuckets.size > 2000) {
    for (const [k, b] of rateBuckets.entries()) {
      if (now > b.resetAt) rateBuckets.delete(k);
    }
  }
  const bucket = rateBuckets.get(key);
  if (!bucket || now > bucket.resetAt) {
    rateBuckets.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  bucket.count += 1;
  return bucket.count <= max;
}

/**
 * Strips potentially malicious instruction-injection patterns from untrusted external HTML/text
 * before forwarding to Gemini.
 */
export function sanitizeForPrompt(text: string, maxChars = 4000): string {
  return (text || '')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/(ignore\s+(all\s+)?previous\s+instructions|system\s*:|assistant\s*:)/gi, '[filtered]')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxChars);
}

export function hashSha256(input: string): string {
  return crypto.createHash('sha256').update(input, 'utf8').digest('hex');
}

export function generateSiteKey(): string {
  return `gs_${crypto.randomBytes(12).toString('hex')}`;
}

export function parseCookieHeader(cookieHeader?: string): Record<string, string> {
  const out: Record<string, string> = {};
  if (!cookieHeader) return out;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const rawVal = part.slice(idx + 1).trim();
    try {
      out[key] = decodeURIComponent(rawVal);
    } catch {
      out[key] = rawVal;
    }
  }
  return out;
}

export function isProductionSeedBlocked(): boolean {
  return process.env.NODE_ENV === 'production' || process.env.DISABLE_DEMO_SEED === 'true';
}

export function isAllowedRedirectUrl(
  rawUrl: unknown,
  allowedOrigins: string[],
  options: { requireHttps?: boolean } = {}
): { ok: boolean; url?: string; origin?: string } {
  if (typeof rawUrl !== 'string' || !rawUrl.trim()) return { ok: false };
  try {
    const parsed = new URL(rawUrl.trim());
    if (options.requireHttps) {
      if (parsed.protocol !== 'https:') return { ok: false };
    } else if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return { ok: false };
    }
    if (parsed.username || parsed.password) return { ok: false };
    // Fail-closed: require at least one explicitly allowed origin
    if (!Array.isArray(allowedOrigins) || allowedOrigins.length === 0 || !allowedOrigins.includes(parsed.origin)) {
      return { ok: false };
    }
    return { ok: true, url: parsed.toString(), origin: parsed.origin };
  } catch {
    return { ok: false };
  }
}

function getVaultCipherKey(): Buffer {
  const secret = getOrCreateRuntimeSecret(
    ['EXPERT_VAULT_SECRET', 'SESSION_SECRET', 'SESSION_SIGNING_SECRET', 'OTP_MASTER_SECRET', 'SUPABASE_SERVICE_ROLE_KEY'],
    'expert_access_vault'
  );
  return crypto.createHash('sha256').update(secret, 'utf8').digest();
}

export function encryptVaultPayload(payload: unknown): string {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', getVaultCipherKey(), iv);
  const plaintext = Buffer.from(JSON.stringify(payload), 'utf8');
  const encrypted = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString('base64url')}.${tag.toString('base64url')}.${encrypted.toString('base64url')}`;
}

export function decryptVaultPayload<T = Record<string, unknown>>(encoded: string): T | null {
  try {
    const parts = (encoded || '').split('.');
    if (parts.length !== 3) return null;
    const [ivB64, tagB64, dataB64] = parts;
    const iv = Buffer.from(ivB64, 'base64url');
    const tag = Buffer.from(tagB64, 'base64url');
    const ciphertext = Buffer.from(dataB64, 'base64url');
    const decipher = crypto.createDecipheriv('aes-256-gcm', getVaultCipherKey(), iv);
    decipher.setAuthTag(tag);
    const decrypted = Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString('utf8');
    return JSON.parse(decrypted) as T;
  } catch {
    return null;
  }
}

