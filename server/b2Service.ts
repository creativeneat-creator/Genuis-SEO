import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { Readable } from 'stream';
import {
  S3Client,
  PutObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  HeadBucketCommand,
  ListBucketsCommand,
  ListObjectsV2Command,
  DeleteObjectCommand,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';

const ALLOWED_MIME_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/avif',
  'image/gif',
  'image/x-icon',
  'image/vnd.microsoft.icon',
  'video/mp4',
  'video/webm',
  'video/quicktime',
  'video/x-msvideo',
  'video/x-matroska',
  'audio/mpeg',
  'audio/mp3',
  'audio/wav',
  'audio/x-wav',
  'audio/ogg',
  'audio/mp4',
  'audio/aac',
  'audio/flac',
  'application/pdf',
  'application/zip',
]);

export const MAX_UPLOAD_BYTES = 50 * 1024 * 1024; // 50 MB guard per asset
const LOCAL_B2_SANDBOX_DIR = path.resolve(process.cwd(), 'data', 'b2-local-vault');

export function isAllowedMediaMime(mimeType: string): boolean {
  return ALLOWED_MIME_TYPES.has(mimeType.toLowerCase().split(';')[0].trim());
}

function cleanEnvValue(raw?: string): string {
  return String(raw || '').trim().replace(/^['"]|['"]$/g, '');
}

function normalizeHttpUrl(raw?: string, keepPath = false): string {
  const clean = cleanEnvValue(raw);
  if (!clean) return '';
  const withProto = /^https?:\/\//i.test(clean) ? clean : `https://${clean}`;
  try {
    const parsed = new URL(withProto);
    if (keepPath) {
      return `${parsed.origin}${parsed.pathname}`.replace(/\/+$/, '');
    }
    return parsed.origin;
  } catch {
    return '';
  }
}

function isPlaceholderValue(val: string): boolean {
  return !val || /^(your[_-]|replace[_-]|changeme|placeholder|example)/i.test(val);
}

export function getB2Config() {
  const endpoint = normalizeHttpUrl(process.env.B2_ENDPOINT);
  const inferredRegion = endpoint.match(/s3\.([a-z0-9-]+)\.backblazeb2\.com/i)?.[1];
  const region = inferredRegion || cleanEnvValue(process.env.B2_REGION) || 'us-west-004';
  const rawBucketEnv = cleanEnvValue(process.env.B2_BUCKET_NAME);
  const hasExplicitBucket = Boolean(rawBucketEnv && !isPlaceholderValue(rawBucketEnv));
  const bucket = hasExplicitBucket ? rawBucketEnv : '';
  const accessKeyId = cleanEnvValue(process.env.B2_KEY_ID);
  const secretAccessKey = cleanEnvValue(process.env.B2_APPLICATION_KEY);
  const publicCdnUrl = normalizeHttpUrl(process.env.B2_PUBLIC_CDN_URL, true);
  const bucketPrivate = String(process.env.B2_BUCKET_VISIBILITY || 'private').toLowerCase() !== 'public';
  const cdnSignsPrivate = String(process.env.B2_PUBLIC_CDN_SIGNS_PRIVATE || '').toLowerCase() === 'true';
  const allowDirectCdnUrl = Boolean(publicCdnUrl && (!bucketPrivate || cdnSignsPrivate));
  const configured = Boolean(
    endpoint &&
      !isPlaceholderValue(endpoint) &&
      !isPlaceholderValue(accessKeyId) &&
      !isPlaceholderValue(secretAccessKey) &&
      !isPlaceholderValue(bucket)
  );
  return {
    endpoint,
    region,
    bucket,
    hasExplicitBucket,
    accessKeyId,
    secretAccessKey,
    publicCdnUrl,
    bucketPrivate,
    cdnSignsPrivate,
    allowDirectCdnUrl,
    configured,
  };
}

function createB2Client() {
  const cfg = getB2Config();
  if (!cfg.configured) return null;
  return new S3Client({
    region: cfg.region,
    endpoint: cfg.endpoint,
    credentials: {
      accessKeyId: cfg.accessKeyId,
      secretAccessKey: cfg.secretAccessKey,
    },
    forcePathStyle: true,
    requestChecksumCalculation: 'WHEN_REQUIRED',
    responseChecksumValidation: 'WHEN_REQUIRED',
  });
}

let cachedBucketResolution:
  | { cacheKey: string; activeBucket: string; availableBuckets?: string[]; expiresAt: number }
  | null = null;

async function resolveActiveB2Bucket(
  client: S3Client,
  cfg: ReturnType<typeof getB2Config>
): Promise<{ bucket: string; availableBuckets?: string[]; autoResolved: boolean; error?: string }> {
  const cacheKey = `${cfg.endpoint}|${cfg.accessKeyId}|${cfg.bucket}`;
  if (cachedBucketResolution && cachedBucketResolution.cacheKey === cacheKey && Date.now() < cachedBucketResolution.expiresAt) {
    return {
      bucket: cachedBucketResolution.activeBucket,
      availableBuckets: cachedBucketResolution.availableBuckets,
      autoResolved: cachedBucketResolution.activeBucket !== cfg.bucket,
    };
  }

  try {
    await client.send(new HeadBucketCommand({ Bucket: cfg.bucket }));
    cachedBucketResolution = {
      cacheKey,
      activeBucket: cfg.bucket,
      expiresAt: Date.now() + 5 * 60_000,
    };
    return { bucket: cfg.bucket, autoResolved: false };
  } catch (err) {
    const awsErr = err as { name?: string; message?: string; Code?: string; $metadata?: { httpStatusCode?: number } };
    const status = awsErr?.$metadata?.httpStatusCode;
    const detail = [awsErr?.Code || awsErr?.name, status ? `HTTP ${status}` : '', awsErr?.message]
      .filter(Boolean)
      .join(' · ');

    let availableBuckets: string[] | undefined;
    try {
      const list = await client.send(new ListBucketsCommand({}));
      if (list.Buckets?.length) {
        availableBuckets = list.Buckets.map((b) => b.Name).filter((n): n is string => Boolean(n));
      }
    } catch {
      // Single-bucket app keys don't permit ListBuckets
    }

    if (availableBuckets?.length) {
      const exactInsensitive = availableBuckets.find((b) => b.toLowerCase() === cfg.bucket.toLowerCase());
      const fallbackBucket =
        exactInsensitive || (!cfg.hasExplicitBucket || availableBuckets.length === 1 ? availableBuckets[0] : undefined);
      if (fallbackBucket) {
        console.warn(`[B2 Bucket Auto-Resolved] "${cfg.bucket}" introuvable → utilisation de "${fallbackBucket}"`);
        cachedBucketResolution = {
          cacheKey,
          activeBucket: fallbackBucket,
          availableBuckets,
          expiresAt: Date.now() + 5 * 60_000,
        };
        return {
          bucket: fallbackBucket,
          availableBuckets,
          autoResolved: fallbackBucket !== cfg.bucket,
        };
      }
    }

    return {
      bucket: cfg.bucket,
      availableBuckets,
      autoResolved: false,
      error: detail || 'head_bucket_failed',
    };
  }
}

export function detectMediaKind(mimeType: string): 'image' | 'video' | 'audio' | 'pdf' | 'zip' | 'other' {
  const clean = mimeType.toLowerCase();
  if (clean.startsWith('image/')) return 'image';
  if (clean.startsWith('video/')) return 'video';
  if (clean.startsWith('audio/')) return 'audio';
  if (clean === 'application/pdf') return 'pdf';
  if (clean === 'application/zip') return 'zip';
  return 'other';
}

export function sanitizeFilename(name: string): string {
  return (
    name
      .toLowerCase()
      .replace(/[^a-z0-9.\-_]/g, '-')
      .replace(/-+/g, '-')
      .slice(0, 120) || 'asset'
  );
}

export function buildB2ObjectKey(params: {
  organizationId: string;
  siteId?: string;
  purpose?: string;
  filename: string;
}): string {
  const safeName = sanitizeFilename(params.filename);
  const datePrefix = new Date().toISOString().slice(0, 10);
  const nonce = crypto.randomBytes(6).toString('hex');
  const isPlatformBranding =
    !params.siteId &&
    (params.purpose === 'logo_light' || params.purpose === 'logo_dark' || params.purpose === 'favicon');
  const scopeFolder = isPlatformBranding
    ? 'platform-branding'
    : params.siteId
      ? `sites/${params.siteId}`
      : 'org';
  return `orgs/${params.organizationId}/${scopeFolder}/${datePrefix}/${nonce}-${safeName}`;
}

function resolveSafeSandboxPath(objectKey: string): string {
  const cleaned = objectKey.replace(/[^a-zA-Z0-9._/-]/g, '-').replace(/\.\.+/g, '');
  const full = path.resolve(LOCAL_B2_SANDBOX_DIR, cleaned);
  if (!full.startsWith(LOCAL_B2_SANDBOX_DIR + path.sep)) {
    throw new Error('invalid_sandbox_key');
  }
  return full;
}

export async function uploadBufferToB2(params: {
  organizationId: string;
  siteId?: string;
  purpose?: string;
  filename: string;
  mimeType: string;
  buffer: Buffer;
}) {
  if (!isAllowedMediaMime(params.mimeType)) {
    throw new Error(`Type MIME non autorisé : ${params.mimeType}`);
  }
  if (params.buffer.length <= 0 || params.buffer.length > MAX_UPLOAD_BYTES) {
    throw new Error('Taille de fichier invalide (max 50 Mo).');
  }

  const cfg = getB2Config();
  const objectKey = buildB2ObjectKey({
    organizationId: params.organizationId,
    siteId: params.siteId,
    purpose: params.purpose,
    filename: params.filename,
  });
  const sha256Hash = crypto.createHash('sha256').update(params.buffer).digest('hex');
  const mediaKind = detectMediaKind(params.mimeType);
  const client = createB2Client();
  let b2Error: string | undefined;

  if (client) {
    const resolved = await resolveActiveB2Bucket(client, cfg);
    const activeBucket = resolved.bucket;
    try {
      await client.send(
        new PutObjectCommand({
          Bucket: activeBucket,
          Key: objectKey,
          Body: params.buffer,
          ContentType: params.mimeType,
          ContentLength: params.buffer.length,
          CacheControl: 'public, max-age=31536000, immutable',
        })
      );
      const publicUrl = cfg.allowDirectCdnUrl ? `${cfg.publicCdnUrl.replace(/\/$/, '')}/${objectKey}` : null;
      return {
        configured: true,
        storedIn: 'backblaze_b2' as const,
        bucket: activeBucket,
        bucketPrivate: cfg.bucketPrivate,
        objectKey,
        sha256Hash,
        mediaKind,
        publicUrl,
        b2Error: undefined as string | undefined,
        note: cfg.bucketPrivate
          ? `Média compressé et transféré vers votre bucket Backblaze B2 privé (${activeBucket}) — servi publiquement via proxy sécurisé, 0 octet dans Supabase.`
          : `Média compressé et transféré directement vers Backblaze B2 (${activeBucket}, 0 octet dans Supabase).`,
      };
    } catch (b2Err) {
      const awsErr = b2Err as { name?: string; Code?: string; message?: string; $metadata?: { httpStatusCode?: number } };
      const status = awsErr?.$metadata?.httpStatusCode;
      b2Error = [awsErr?.Code || awsErr?.name, status ? `HTTP ${status}` : '', awsErr?.message].filter(Boolean).join(' · ') || 'b2_put_failed';
      console.error('[B2 Upload failed]', b2Error);
      throw new Error(
        `Envoi vers Backblaze B2 refusé (${b2Error}). Aucun média n’a été enregistré dans Supabase ni en stockage temporaire.`
      );
    }
  }

  if (process.env.NODE_ENV === 'production') {
    throw new Error(
      'Backblaze B2 non configuré en production. Définissez B2_ENDPOINT, B2_KEY_ID, B2_APPLICATION_KEY et B2_BUCKET_NAME.'
    );
  }

  // Non-production local disk vault (outside Supabase & JSON state)
  const sandboxPath = resolveSafeSandboxPath(objectKey);
  await fs.promises.mkdir(path.dirname(sandboxPath), { recursive: true });
  await fs.promises.writeFile(sandboxPath, params.buffer);

  return {
    configured: false,
    storedIn: 'local_vault_sandbox' as const,
    bucket: cfg.bucket,
    bucketPrivate: cfg.bucketPrivate,
    objectKey,
    sha256Hash,
    mediaKind,
    publicUrl: null,
    b2Error,
    note: b2Error
      ? `Enregistré en coffre local de secours hors production (Backblaze B2 a refusé l’envoi : ${b2Error}).`
      : 'Média compressé et isolé hors base de données (mode aperçu local, prêt pour Backblaze B2).',
  };
}

export async function checkB2ObjectExists(objectKey: string, bucketOverride?: string): Promise<boolean> {
  const cfg = getB2Config();
  const client = createB2Client();
  if (!client) return false;
  try {
    const targetBucket =
      bucketOverride && bucketOverride !== 'local_vault_sandbox'
        ? bucketOverride
        : (await resolveActiveB2Bucket(client, cfg)).bucket;
    await client.send(new HeadObjectCommand({ Bucket: targetBucket, Key: objectKey }));
    return true;
  } catch {
    return false;
  }
}

let cachedBucketKeys: { bucket: string; keys: string[]; expiresAt: number } | null = null;

export async function findB2ObjectByBasename(
  basename: string,
  bucketOverride?: string
): Promise<{ bucket: string; key: string } | null> {
  const cleanName = basename.trim().toLowerCase();
  if (!cleanName) return null;
  const cfg = getB2Config();
  const client = createB2Client();
  if (!client) return null;
  try {
    const targetBucket =
      bucketOverride && bucketOverride !== 'local_vault_sandbox'
        ? bucketOverride
        : (await resolveActiveB2Bucket(client, cfg)).bucket;

    let keys: string[];
    if (cachedBucketKeys && cachedBucketKeys.bucket === targetBucket && Date.now() < cachedBucketKeys.expiresAt) {
      keys = cachedBucketKeys.keys;
    } else {
      const list = await client.send(new ListObjectsV2Command({ Bucket: targetBucket, MaxKeys: 500 }));
      keys = (list.Contents || []).map((obj) => obj.Key).filter((k): k is string => Boolean(k));
      cachedBucketKeys = { bucket: targetBucket, keys, expiresAt: Date.now() + 60_000 };
    }

    const suffixMatch = keys.find((k) => k.toLowerCase().endsWith(`/${cleanName}`) || k.toLowerCase() === cleanName);
    if (suffixMatch) return { bucket: targetBucket, key: suffixMatch };

    // Also try matching after the 12-hex nonce prefix (e.g. "gemini_generated_image-white.webp")
    const withoutNonce = cleanName.replace(/^[a-f0-9]{12}-/, '');
    if (withoutNonce && withoutNonce !== cleanName) {
      const looseMatch = keys.find((k) => k.toLowerCase().endsWith(`-${withoutNonce}`) || k.toLowerCase().endsWith(`/${withoutNonce}`));
      if (looseMatch) return { bucket: targetBucket, key: looseMatch };
    }
    return null;
  } catch {
    return null;
  }
}

export async function readSandboxVaultFile(objectKey: string): Promise<Buffer | null> {
  try {
    const sandboxPath = resolveSafeSandboxPath(objectKey);
    if (!fs.existsSync(sandboxPath)) return null;
    return await fs.promises.readFile(sandboxPath);
  } catch {
    return null;
  }
}

export interface B2ObjectStreamResult {
  stream: Readable;
  contentType?: string;
  contentLength?: number;
  etag?: string;
}

/**
 * Fetches an object from Backblaze B2 using server-side S3 credentials so that
 * public images remain accessible to everyone even when the Backblaze B2 bucket is PRIVATE.
 */
export async function fetchB2ObjectForDelivery(
  objectKey: string,
  bucketOverride?: string
): Promise<B2ObjectStreamResult | null> {
  const cfg = getB2Config();
  const client = createB2Client();
  if (!client) return null;

  const targetBucket =
    bucketOverride && bucketOverride !== 'local_vault_sandbox'
      ? bucketOverride
      : (await resolveActiveB2Bucket(client, cfg)).bucket;
  const out = await client.send(new GetObjectCommand({ Bucket: targetBucket, Key: objectKey }));
  if (!out.Body) return null;

  let stream: Readable;
  const body = out.Body as unknown;
  if (body instanceof Readable) {
    stream = body;
  } else if (typeof (body as { transformToWebStream?: () => unknown }).transformToWebStream === 'function') {
    const webStream = (body as { transformToWebStream: () => ReadableStream }).transformToWebStream();
    stream = Readable.fromWeb(webStream as import('stream/web').ReadableStream);
  } else if (typeof (body as { transformToByteArray?: () => Promise<Uint8Array> }).transformToByteArray === 'function') {
    const bytes = await (body as { transformToByteArray: () => Promise<Uint8Array> }).transformToByteArray();
    stream = Readable.from(Buffer.from(bytes));
  } else {
    stream = Readable.from(body as AsyncIterable<Uint8Array>);
  }

  return {
    stream,
    contentType: out.ContentType,
    contentLength: typeof out.ContentLength === 'number' ? out.ContentLength : undefined,
    etag: out.ETag,
  };
}

export async function createPresignedB2Upload(params: {
  organizationId: string;
  siteId?: string;
  filename: string;
  mimeType: string;
  sizeBytes: number;
  sha256Hash?: string;
}) {
  if (!isAllowedMediaMime(params.mimeType)) {
    throw new Error(`Type MIME non autorisé : ${params.mimeType}`);
  }
  if (!Number.isFinite(params.sizeBytes) || params.sizeBytes <= 0 || params.sizeBytes > MAX_UPLOAD_BYTES) {
    throw new Error('Taille de fichier invalide (max 50 Mo).');
  }

  const cfg = getB2Config();
  const objectKey = buildB2ObjectKey({
    organizationId: params.organizationId,
    siteId: params.siteId,
    filename: params.filename,
  });
  const hash =
    params.sha256Hash && /^[a-f0-9]{64}$/i.test(params.sha256Hash)
      ? params.sha256Hash.toLowerCase()
      : crypto.createHash('sha256').update(`${objectKey}:${params.sizeBytes}`).digest('hex');

  const client = createB2Client();
  if (!client) {
    return {
      configured: false,
      bucket: cfg.bucket,
      objectKey,
      sha256Hash: hash,
      mediaKind: detectMediaKind(params.mimeType),
      uploadUrl: null,
      publicUrl: null,
      expiresIn: 900,
      note: 'Variables B2 non configurées : métadonnées enregistrées dans le registre local (aucun octet stocké dans Supabase).',
    };
  }

  const activeBucket = (await resolveActiveB2Bucket(client, cfg)).bucket;
  const cmd = new PutObjectCommand({
    Bucket: activeBucket,
    Key: objectKey,
    ContentType: params.mimeType,
    ContentLength: params.sizeBytes,
    CacheControl: 'public, max-age=31536000, immutable',
  });
  const uploadUrl = await getSignedUrl(client, cmd, { expiresIn: 900 });
  const publicUrl = cfg.allowDirectCdnUrl ? `${cfg.publicCdnUrl.replace(/\/$/, '')}/${objectKey}` : null;

  return {
    configured: true,
    bucket: activeBucket,
    objectKey,
    sha256Hash: hash,
    mediaKind: detectMediaKind(params.mimeType),
    uploadUrl,
    publicUrl,
    expiresIn: 900,
    note: 'Upload direct navigateur → Backblaze B2 (0 octet de bande passante Supabase).',
  };
}

export async function createPresignedB2Download(objectKey: string, bucketOverride?: string) {
  const cfg = getB2Config();
  if (cfg.allowDirectCdnUrl) {
    return {
      configured: cfg.configured,
      downloadUrl: `${cfg.publicCdnUrl.replace(/\/$/, '')}/${objectKey}`,
      viaCdn: true,
    };
  }
  const client = createB2Client();
  if (!client) {
    return { configured: false, downloadUrl: null, viaCdn: false };
  }
  const activeBucket =
    bucketOverride && bucketOverride !== 'local_vault_sandbox'
      ? bucketOverride
      : (await resolveActiveB2Bucket(client, cfg)).bucket;
  const cmd = new GetObjectCommand({ Bucket: activeBucket, Key: objectKey });
  const downloadUrl = await getSignedUrl(client, cmd, { expiresIn: 900 });
  return { configured: true, downloadUrl, viaCdn: false };
}

export async function checkB2Connectivity(appUrl?: string) {
  const cfg = getB2Config();
  if (!cfg.configured) {
    return {
      ok: false,
      configured: false,
      bucket: cfg.bucket,
      endpoint: cfg.endpoint || 'https://s3.us-west-004.backblazeb2.com',
      requiredEnvVars: ['B2_ENDPOINT', 'B2_REGION', 'B2_BUCKET_NAME', 'B2_KEY_ID', 'B2_APPLICATION_KEY'],
      corsTemplate: getB2CorsTemplate(appUrl),
    };
  }
  const client = createB2Client();
  if (!client) return { ok: false, configured: false, bucket: cfg.bucket };
  const resolved = await resolveActiveB2Bucket(client, cfg);
  if (!resolved.error) {
    return {
      ok: true,
      configured: true,
      bucket: resolved.bucket,
      configuredBucket: cfg.bucket,
      autoResolvedBucket: resolved.autoResolved,
      availableBuckets: resolved.availableBuckets,
      endpoint: cfg.endpoint,
      region: cfg.region,
      cdnActive: Boolean(cfg.publicCdnUrl),
    };
  }
  return {
    ok: false,
    configured: true,
    bucket: cfg.bucket,
    endpoint: cfg.endpoint,
    region: cfg.region,
    availableBuckets: resolved.availableBuckets,
    error: resolved.error,
    corsTemplate: getB2CorsTemplate(appUrl),
  };
}

export async function deleteB2Object(
  objectKey: string,
  bucketOverride?: string
): Promise<{ deletedRemote: boolean; reason?: string }> {
  try {
    const sandboxPath = resolveSafeSandboxPath(objectKey);
    if (fs.existsSync(sandboxPath)) await fs.promises.unlink(sandboxPath);
  } catch {
    // ignore local cleanup
  }
  const cfg = getB2Config();
  const client = createB2Client();
  if (!client) return { deletedRemote: false, reason: 'b2_not_configured' };
  try {
    const targetBucket =
      bucketOverride && bucketOverride !== 'local_vault_sandbox'
        ? bucketOverride
        : (await resolveActiveB2Bucket(client, cfg)).bucket;
    await client.send(new DeleteObjectCommand({ Bucket: targetBucket, Key: objectKey }));
    return { deletedRemote: true };
  } catch (err) {
    return { deletedRemote: false, reason: err instanceof Error ? err.message : 'delete_failed' };
  }
}

export interface B2BrandingObjectSummary {
  bucket: string;
  key: string;
  filename: string;
  sizeBytes: number;
  lastModified?: string;
  suggestedField: 'logoLightUrl' | 'logoDarkUrl' | 'faviconUrl';
  mimeType: string;
  publicUrl?: string;
}

function guessBrandingMime(filename: string): string {
  const lower = filename.toLowerCase();
  if (lower.endsWith('.webp')) return 'image/webp';
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg';
  if (lower.endsWith('.gif')) return 'image/gif';
  if (lower.endsWith('.svg')) return 'image/svg+xml';
  if (lower.endsWith('.ico')) return 'image/x-icon';
  if (lower.endsWith('.avif')) return 'image/avif';
  return 'image/png';
}

function inferBrandingFieldFromKey(key: string): 'logoLightUrl' | 'logoDarkUrl' | 'faviconUrl' {
  const lower = key.toLowerCase();
  if (lower.includes('favicon') || lower.endsWith('.ico')) return 'faviconUrl';
  if (lower.includes('dark') || lower.includes('sombre')) return 'logoDarkUrl';
  return 'logoLightUrl';
}

export async function listB2BrandingObjects(
  organizationId?: string
): Promise<{ configured: boolean; bucket: string; objects: B2BrandingObjectSummary[]; error?: string }> {
  const cfg = getB2Config();
  const client = createB2Client();
  if (!client) {
    return { configured: false, bucket: cfg.bucket, objects: [], error: 'b2_not_configured' };
  }
  try {
    const resolved = await resolveActiveB2Bucket(client, cfg);
    const activeBucket = resolved.bucket;
    const prefix = organizationId ? `orgs/${organizationId}/platform-branding/` : '';
    let contents: Array<{ Key?: string; Size?: number; LastModified?: Date }> = [];

    if (prefix) {
      const scoped = await client.send(
        new ListObjectsV2Command({ Bucket: activeBucket, Prefix: prefix, MaxKeys: 200 })
      );
      contents = scoped.Contents || [];
    }

    // Broaden search if nothing found under platform-branding/ (covers legacy keys or other org prefixes)
    if (contents.length === 0) {
      const full = await client.send(
        new ListObjectsV2Command({ Bucket: activeBucket, MaxKeys: 500 })
      );
      contents = (full.Contents || []).filter((item) => {
        const key = String(item.Key || '').toLowerCase();
        if (!/\.(png|jpe?g|webp|gif|svg|ico|avif)$/i.test(key)) return false;
        return (
          key.includes('platform-branding') ||
          key.includes('logo') ||
          key.includes('favicon') ||
          key.includes('brand')
        );
      });
    }

    const objects: B2BrandingObjectSummary[] = contents
      .filter((item) => Boolean(item.Key))
      .sort((a, b) => (b.LastModified?.getTime() || 0) - (a.LastModified?.getTime() || 0))
      .slice(0, 60)
      .map((item) => {
        const key = String(item.Key);
        const filename = path.basename(key);
        return {
          bucket: activeBucket,
          key,
          filename,
          sizeBytes: Number(item.Size || 0),
          lastModified: item.LastModified ? item.LastModified.toISOString() : undefined,
          suggestedField: inferBrandingFieldFromKey(key),
          mimeType: guessBrandingMime(filename),
          publicUrl: cfg.allowDirectCdnUrl ? `${cfg.publicCdnUrl.replace(/\/$/, '')}/${key}` : undefined,
        };
      });

    return { configured: true, bucket: activeBucket, objects };
  } catch (err) {
    return {
      configured: true,
      bucket: cfg.bucket,
      objects: [],
      error: err instanceof Error ? err.message : 'b2_list_failed',
    };
  }
}

export function getB2CorsTemplate(appUrl?: string) {
  const origins = new Set<string>();
  const addOrigin = (candidate?: string) => {
    if (!candidate || !/^https?:\/\//i.test(candidate)) return;
    try {
      origins.add(new URL(candidate).origin);
    } catch {
      // ignore invalid URL
    }
  };
  addOrigin(appUrl);
  addOrigin(process.env.APP_URL);
  if (process.env.NODE_ENV !== 'production' || origins.size === 0) {
    origins.add('http://localhost:3000');
  }
  return [
    {
      corsRuleName: 'geniusSeoDirectUpload',
      allowedOrigins: [...origins],
      allowedOperations: ['s3_put', 's3_get', 's3_head'],
      allowedHeaders: ['content-type', 'content-length'],
      exposeHeaders: ['etag'],
      maxAgeSeconds: 3600,
    },
  ];
}

