import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import {
  S3Client,
  PutObjectCommand,
  GetObjectCommand,
  HeadBucketCommand,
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

export function getB2Config() {
  const endpoint = process.env.B2_ENDPOINT || '';
  const region = process.env.B2_REGION || 'us-west-004';
  const bucket = process.env.B2_BUCKET_NAME || 'genius-seo-media';
  const accessKeyId = process.env.B2_KEY_ID || '';
  const secretAccessKey = process.env.B2_APPLICATION_KEY || '';
  const publicCdnUrl = process.env.B2_PUBLIC_CDN_URL || '';
  const configured = Boolean(endpoint && accessKeyId && secretAccessKey && bucket);
  return { endpoint, region, bucket, accessKeyId, secretAccessKey, publicCdnUrl, configured };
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
  });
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

export function buildB2ObjectKey(params: { organizationId: string; siteId?: string; filename: string }): string {
  const safeName = sanitizeFilename(params.filename);
  const datePrefix = new Date().toISOString().slice(0, 10);
  const nonce = crypto.randomBytes(6).toString('hex');
  const scopeFolder = params.siteId ? `sites/${params.siteId}` : 'org';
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
    filename: params.filename,
  });
  const sha256Hash = crypto.createHash('sha256').update(params.buffer).digest('hex');
  const mediaKind = detectMediaKind(params.mimeType);
  const client = createB2Client();

  if (client) {
    await client.send(
      new PutObjectCommand({
        Bucket: cfg.bucket,
        Key: objectKey,
        Body: params.buffer,
        ContentType: params.mimeType,
        ContentLength: params.buffer.length,
        CacheControl: 'public, max-age=31536000, immutable',
      })
    );
    const publicUrl = cfg.publicCdnUrl ? `${cfg.publicCdnUrl.replace(/\/$/, '')}/${objectKey}` : null;
    return {
      configured: true,
      storedIn: 'backblaze_b2' as const,
      bucket: cfg.bucket,
      objectKey,
      sha256Hash,
      mediaKind,
      publicUrl,
      note: 'Média compressé et transféré directement vers Backblaze B2 (0 octet dans Supabase).',
    };
  }

  // Sandbox local disk vault (completely outside Supabase & JSON state!)
  const sandboxPath = resolveSafeSandboxPath(objectKey);
  await fs.promises.mkdir(path.dirname(sandboxPath), { recursive: true });
  await fs.promises.writeFile(sandboxPath, params.buffer);

  return {
    configured: false,
    storedIn: 'local_vault_sandbox' as const,
    bucket: cfg.bucket,
    objectKey,
    sha256Hash,
    mediaKind,
    publicUrl: null,
    note: 'Média compressé et isolé hors base de données (0 octet dans Supabase, prêt pour Backblaze B2).',
  };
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

  const cmd = new PutObjectCommand({
    Bucket: cfg.bucket,
    Key: objectKey,
    ContentType: params.mimeType,
    ContentLength: params.sizeBytes,
    CacheControl: 'public, max-age=31536000, immutable',
  });
  const uploadUrl = await getSignedUrl(client, cmd, { expiresIn: 900 });
  const publicUrl = cfg.publicCdnUrl ? `${cfg.publicCdnUrl.replace(/\/$/, '')}/${objectKey}` : null;

  return {
    configured: true,
    bucket: cfg.bucket,
    objectKey,
    sha256Hash: hash,
    mediaKind: detectMediaKind(params.mimeType),
    uploadUrl,
    publicUrl,
    expiresIn: 900,
    note: 'Upload direct navigateur → Backblaze B2 (0 octet de bande passante Supabase).',
  };
}

export async function createPresignedB2Download(objectKey: string) {
  const cfg = getB2Config();
  if (cfg.publicCdnUrl) {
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
  const cmd = new GetObjectCommand({ Bucket: cfg.bucket, Key: objectKey });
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
  try {
    await client.send(new HeadBucketCommand({ Bucket: cfg.bucket }));
    return {
      ok: true,
      configured: true,
      bucket: cfg.bucket,
      endpoint: cfg.endpoint,
      cdnActive: Boolean(cfg.publicCdnUrl),
    };
  } catch (err) {
    return {
      ok: false,
      configured: true,
      bucket: cfg.bucket,
      error: err instanceof Error ? err.message : 'head_bucket_failed',
      corsTemplate: getB2CorsTemplate(appUrl),
    };
  }
}

export async function deleteB2Object(objectKey: string): Promise<{ deletedRemote: boolean; reason?: string }> {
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
    await client.send(new DeleteObjectCommand({ Bucket: cfg.bucket, Key: objectKey }));
    return { deletedRemote: true };
  } catch (err) {
    return { deletedRemote: false, reason: err instanceof Error ? err.message : 'delete_failed' };
  }
}

export function getB2CorsTemplate(appUrl?: string) {
  const origins = new Set<string>(['https://genius-seo.onrender.com', 'http://localhost:3000']);
  if (appUrl && /^https?:\/\//i.test(appUrl)) {
    try {
      origins.add(new URL(appUrl).origin);
    } catch {
      // ignore invalid appUrl
    }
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

