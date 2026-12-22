import { execFile } from 'child_process';
import crypto from 'crypto';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { promisify } from 'util';
import type { MediaCompressionPreset } from '../shared/types.js';

const execFileAsync = promisify(execFile);

export type MediaPurpose = 'standard' | 'logo_light' | 'logo_dark' | 'favicon';

export interface CompressedMediaResult {
  outputBuffer: Buffer;
  outputFilename: string;
  outputMimeType: string;
  originalBytes: number;
  compressedBytes: number;
  savedBytes: number;
  savedPct: number;
  dimensions?: string;
  compressionMethod: string;
  webpAvailable: boolean;
}

const IMAGE_MIMES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/gif',
  'image/avif',
  'image/x-icon',
  'image/vnd.microsoft.icon',
]);

const VIDEO_MIMES = new Set([
  'video/mp4',
  'video/webm',
  'video/quicktime',
  'video/x-msvideo',
  'video/x-matroska',
]);

const AUDIO_MIMES = new Set([
  'audio/mpeg',
  'audio/mp3',
  'audio/wav',
  'audio/x-wav',
  'audio/ogg',
  'audio/mp4',
  'audio/aac',
  'audio/flac',
]);

function baseNameWithoutExt(filename: string): string {
  const clean = path.basename(filename).replace(/\.[^.]+$/, '');
  return clean.replace(/[^a-zA-Z0-9._-]/g, '-').replace(/-+/g, '-').slice(0, 100) || 'media';
}

function getQualitySettings(preset: MediaCompressionPreset) {
  if (preset === 'max_economy') {
    return { imageQ: '72', maxImgDim: 1280, crf: '28', videoWidth: 1024, audioBitrate: '64k', pdfProfile: '/screen' };
  }
  if (preset === 'high_quality') {
    return { imageQ: '88', maxImgDim: 2048, crf: '22', videoWidth: 1920, audioBitrate: '128k', pdfProfile: '/printer' };
  }
  return { imageQ: '80', maxImgDim: 1600, crf: '25', videoWidth: 1280, audioBitrate: '96k', pdfProfile: '/ebook' };
}

async function safeUnlink(filePath: string) {
  try {
    if (fs.existsSync(filePath)) await fs.promises.unlink(filePath);
  } catch {
    // ignore cleanup errors
  }
}

async function inspectImageDimensions(filePath: string): Promise<string | undefined> {
  try {
    const { stdout } = await execFileAsync('identify', ['-format', '%wx%h', `${filePath}[0]`], { timeout: 6000 });
    const trimmed = stdout.trim();
    if (/^\d+x\d+$/.test(trimmed)) return trimmed;
  } catch {
    // ignore if identify unavailable
  }
  return undefined;
}

export async function compressMediaBeforeB2(params: {
  buffer: Buffer;
  filename: string;
  mimeType: string;
  preset?: MediaCompressionPreset;
  purpose?: MediaPurpose;
  protectOriginal?: boolean;
}): Promise<CompressedMediaResult> {
  const {
    buffer,
    filename,
    mimeType,
    preset = 'balanced',
    purpose = 'standard',
    protectOriginal = false,
  } = params;

  const originalBytes = buffer.length;
  const normalizedMime = mimeType.toLowerCase().split(';')[0].trim();

  // Respect explicit "protect original shop photo" flag while still stripping nothing destructive
  if (protectOriginal) {
    return {
      outputBuffer: buffer,
      outputFilename: filename,
      outputMimeType: normalizedMime,
      originalBytes,
      compressedBytes: originalBytes,
      savedBytes: 0,
      savedPct: 0,
      compressionMethod: 'original_protected',
      webpAvailable: normalizedMime === 'image/webp',
    };
  }

  const tmpId = crypto.randomBytes(6).toString('hex');
  const tmpDir = os.tmpdir();
  const safeBase = baseNameWithoutExt(filename);
  const inExt = path.extname(filename).replace(/[^a-zA-Z0-9.]/g, '').slice(0, 10) || '.bin';
  const inputPath = path.join(tmpDir, `gseo_in_${tmpId}${inExt}`);
  const cfg = getQualitySettings(preset);

  let outputPath = '';
  let candidateMime = normalizedMime;
  let candidateFilename = filename;
  let method = 'passthrough';
  let dimensions: string | undefined;

  try {
    await fs.promises.writeFile(inputPath, buffer);

    // 1. IMAGES (ImageMagick convert)
    if (IMAGE_MIMES.has(normalizedMime)) {
      dimensions = await inspectImageDimensions(inputPath);
      const isFavicon = purpose === 'favicon';
      const isLogo = purpose === 'logo_light' || purpose === 'logo_dark';

      if (isFavicon) {
        outputPath = path.join(tmpDir, `gseo_out_${tmpId}.png`);
        candidateMime = 'image/png';
        candidateFilename = `${safeBase}.png`;
        await execFileAsync(
          'convert',
          [inputPath, '-auto-orient', '-strip', '-resize', '96x96>', '-define', 'png:compression-level=9', outputPath],
          { timeout: 15_000 }
        );
        method = 'imagemagick_favicon_png_96px';
      } else {
        const targetMax = isLogo ? 512 : cfg.maxImgDim;
        const targetQ = isLogo ? '84' : cfg.imageQ;
        outputPath = path.join(tmpDir, `gseo_out_${tmpId}.webp`);
        candidateMime = 'image/webp';
        candidateFilename = `${safeBase}.webp`;
        await execFileAsync(
          'convert',
          [
            `${inputPath}[0]`,
            '-auto-orient',
            '-strip',
            '-resize',
            `${targetMax}x${targetMax}>`,
            '-quality',
            targetQ,
            '-define',
            'webp:method=6',
            outputPath,
          ],
          { timeout: 20_000 }
        );
        method = isLogo ? 'imagemagick_logo_webp_512px' : `imagemagick_webp_q${targetQ}`;
      }
      const outDim = await inspectImageDimensions(outputPath);
      if (outDim) dimensions = outDim;
    }
    // 2. VIDEOS (FFmpeg H.264 + AAC faststart)
    else if (VIDEO_MIMES.has(normalizedMime)) {
      outputPath = path.join(tmpDir, `gseo_out_${tmpId}.mp4`);
      candidateMime = 'video/mp4';
      candidateFilename = `${safeBase}.mp4`;
      await execFileAsync(
        'ffmpeg',
        [
          '-y',
          '-i',
          inputPath,
          '-c:v',
          'libx264',
          '-preset',
          'veryfast',
          '-crf',
          cfg.crf,
          '-vf',
          `scale='min(${cfg.videoWidth},iw)':-2`,
          '-pix_fmt',
          'yuv420p',
          '-c:a',
          'aac',
          '-b:a',
          cfg.audioBitrate,
          '-movflags',
          '+faststart',
          outputPath,
        ],
        { timeout: 60_000 }
      );
      method = `ffmpeg_h264_crf${cfg.crf}`;
    }
    // 3. AUDIO (FFmpeg MP3 optimized web stream)
    else if (AUDIO_MIMES.has(normalizedMime)) {
      outputPath = path.join(tmpDir, `gseo_out_${tmpId}.mp3`);
      candidateMime = 'audio/mpeg';
      candidateFilename = `${safeBase}.mp3`;
      await execFileAsync(
        'ffmpeg',
        ['-y', '-i', inputPath, '-vn', '-ar', '44100', '-c:a', 'libmp3lame', '-b:a', cfg.audioBitrate, outputPath],
        { timeout: 45_000 }
      );
      method = `ffmpeg_mp3_${cfg.audioBitrate}`;
    }
    // 4. PDF (Ghostscript pdfwrite image & font optimization)
    else if (normalizedMime === 'application/pdf') {
      outputPath = path.join(tmpDir, `gseo_out_${tmpId}.pdf`);
      candidateMime = 'application/pdf';
      candidateFilename = `${safeBase}.pdf`;
      await execFileAsync(
        'gs',
        [
          '-sDEVICE=pdfwrite',
          '-dCompatibilityLevel=1.4',
          `-dPDFSETTINGS=${cfg.pdfProfile}`,
          '-dNOPAUSE',
          '-dQUIET',
          '-dBATCH',
          `-sOutputFile=${outputPath}`,
          inputPath,
        ],
        { timeout: 45_000 }
      );
      method = `ghostscript_${cfg.pdfProfile.replace('/', '')}`;
    }

    if (outputPath && fs.existsSync(outputPath)) {
      const compressedBuf = await fs.promises.readFile(outputPath);
      if (compressedBuf.length > 0 && compressedBuf.length < originalBytes) {
        const savedBytes = originalBytes - compressedBuf.length;
        const savedPct = Number(((savedBytes / originalBytes) * 100).toFixed(1));
        return {
          outputBuffer: compressedBuf,
          outputFilename: candidateFilename,
          outputMimeType: candidateMime,
          originalBytes,
          compressedBytes: compressedBuf.length,
          savedBytes,
          savedPct,
          dimensions,
          compressionMethod: method,
          webpAvailable: candidateMime === 'image/webp',
        };
      }
      // If compressed file happened to be larger (already highly compressed input), keep smaller original
      return {
        outputBuffer: buffer,
        outputFilename: filename,
        outputMimeType: normalizedMime,
        originalBytes,
        compressedBytes: originalBytes,
        savedBytes: 0,
        savedPct: 0,
        dimensions,
        compressionMethod: `${method}_already_optimal`,
        webpAvailable: normalizedMime === 'image/webp',
      };
    }
  } catch (err) {
    console.warn('[mediaCompressor] Fallback to original binary:', err instanceof Error ? err.message : err);
  } finally {
    await safeUnlink(inputPath);
    if (outputPath) await safeUnlink(outputPath);
  }

  return {
    outputBuffer: buffer,
    outputFilename: filename,
    outputMimeType: normalizedMime,
    originalBytes,
    compressedBytes: originalBytes,
    savedBytes: 0,
    savedPct: 0,
    dimensions,
    compressionMethod: 'original_passthrough',
    webpAvailable: normalizedMime === 'image/webp',
  };
}
