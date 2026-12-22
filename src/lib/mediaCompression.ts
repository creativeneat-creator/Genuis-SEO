import type { MediaCompressionPreset } from '../../shared/types';

export type ClientMediaPurpose = 'standard' | 'logo_light' | 'logo_dark' | 'favicon';

export interface ClientCompressionResult {
  file: File;
  originalBytes: number;
  compressedBytes: number;
  savedPct: number;
  dimensions?: string;
  clientCompressed: boolean;
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 Ko';
  if (bytes >= 1024 * 1024) {
    return `${(bytes / (1024 * 1024)).toFixed(2)} Mo`;
  }
  return `${Math.max(1, Math.round(bytes / 1024))} Ko`;
}

/**
 * Compresses images in-browser via HTMLCanvasElement BEFORE binary upload to Backblaze B2.
 * Videos, audio, PDFs, and ZIPs pass through untouched to the server ffmpeg/Ghostscript compressor.
 * NEVER uses FileReader.readAsDataURL or produces base64 strings.
 */
export async function compressImageInBrowser(
  file: File,
  opts?: {
    preset?: MediaCompressionPreset;
    purpose?: ClientMediaPurpose;
    protectOriginal?: boolean;
  }
): Promise<ClientCompressionResult> {
  const originalBytes = file.size;
  const preset = opts?.preset || 'balanced';
  const purpose = opts?.purpose || 'standard';
  const protectOriginal = Boolean(opts?.protectOriginal);

  const isRasterImage =
    file.type.startsWith('image/') &&
    file.type !== 'image/svg+xml' &&
    file.type !== 'image/x-icon' &&
    file.type !== 'image/vnd.microsoft.icon';

  if (!isRasterImage) {
    return {
      file,
      originalBytes,
      compressedBytes: originalBytes,
      savedPct: 0,
      clientCompressed: false,
    };
  }

  return new Promise((resolve) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();

    img.onload = () => {
      const origW = img.naturalWidth || 0;
      const origH = img.naturalHeight || 0;
      const origDim = origW > 0 && origH > 0 ? `${origW}x${origH}` : undefined;

      if (protectOriginal || origW === 0 || origH === 0) {
        URL.revokeObjectURL(objectUrl);
        resolve({
          file,
          originalBytes,
          compressedBytes: originalBytes,
          savedPct: 0,
          dimensions: origDim,
          clientCompressed: false,
        });
        return;
      }

      const maxEdge =
        purpose === 'favicon'
          ? 96
          : purpose === 'logo_light' || purpose === 'logo_dark'
          ? 512
          : preset === 'max_economy'
          ? 1280
          : preset === 'high_quality'
          ? 1920
          : 1600;

      const scale = Math.min(1, maxEdge / Math.max(origW, origH));
      const targetW = Math.max(1, Math.round(origW * scale));
      const targetH = Math.max(1, Math.round(origH * scale));

      const targetMime = purpose === 'favicon' ? 'image/png' : 'image/webp';
      const quality =
        purpose === 'favicon'
          ? 0.92
          : purpose === 'logo_light' || purpose === 'logo_dark'
          ? 0.88
          : preset === 'max_economy'
          ? 0.74
          : preset === 'high_quality'
          ? 0.88
          : 0.82;

      try {
        const canvas = document.createElement('canvas');
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          URL.revokeObjectURL(objectUrl);
          resolve({
            file,
            originalBytes,
            compressedBytes: originalBytes,
            savedPct: 0,
            dimensions: origDim,
            clientCompressed: false,
          });
          return;
        }

        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(img, 0, 0, targetW, targetH);

        canvas.toBlob(
          (blob) => {
            URL.revokeObjectURL(objectUrl);
            if (!blob || (blob.size >= file.size && scale === 1 && file.type === targetMime)) {
              resolve({
                file,
                originalBytes,
                compressedBytes: originalBytes,
                savedPct: 0,
                dimensions: origDim,
                clientCompressed: false,
              });
              return;
            }

            if (blob.size >= file.size && purpose === 'standard') {
              resolve({
                file,
                originalBytes,
                compressedBytes: originalBytes,
                savedPct: 0,
                dimensions: origDim,
                clientCompressed: false,
              });
              return;
            }

            const ext = targetMime === 'image/png' ? 'png' : 'webp';
            const cleanBase = file.name.replace(/\.[^.]+$/, '') || 'media';
            const nextFile = new File([blob], `${cleanBase}.${ext}`, { type: targetMime });
            const savedPct =
              originalBytes > 0
                ? Number((Math.max(0, originalBytes - nextFile.size) / originalBytes * 100).toFixed(1))
                : 0;

            resolve({
              file: nextFile,
              originalBytes,
              compressedBytes: nextFile.size,
              savedPct,
              dimensions: `${targetW}x${targetH}`,
              clientCompressed: true,
            });
          },
          targetMime,
          quality
        );
      } catch {
        URL.revokeObjectURL(objectUrl);
        resolve({
          file,
          originalBytes,
          compressedBytes: originalBytes,
          savedPct: 0,
          dimensions: origDim,
          clientCompressed: false,
        });
      }
    };

    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      resolve({
        file,
        originalBytes,
        compressedBytes: originalBytes,
        savedPct: 0,
        clientCompressed: false,
      });
    };

    img.src = objectUrl;
  });
}
