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
 * Compresses images in-browser via HTMLCanvasElement BEFORE binary upload to high-performance cloud storage.
 * Videos, audio, PDFs, and ZIPs pass through untouched to the server compressor.
 * NEVER produces data URL strings for large files.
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
        const isLogoPurpose = purpose === 'logo_light' || purpose === 'logo_dark';
        let sx = 0;
        let sy = 0;
        let sw = origW;
        let sh = origH;

        if (isLogoPurpose && origW <= 2400 && origH <= 2400) {
          try {
            const probe = document.createElement('canvas');
            probe.width = origW;
            probe.height = origH;
            const pCtx = probe.getContext('2d', { willReadFrequently: true });
            if (pCtx) {
              pCtx.drawImage(img, 0, 0, origW, origH);
              const { data } = pCtx.getImageData(0, 0, origW, origH);
              const corners = [
                0,
                (origW - 1) * 4,
                (origH - 1) * origW * 4,
                ((origH - 1) * origW + (origW - 1)) * 4,
              ];
              const transparentBg = corners.filter((i) => data[i + 3] < 24).length >= 3;
              let bgR = 255;
              let bgG = 255;
              let bgB = 255;
              let bgA = 0;
              let canTrim = transparentBg;
              if (!transparentBg) {
                const c0r = data[corners[0]];
                const c0g = data[corners[0] + 1];
                const c0b = data[corners[0] + 2];
                const c0a = data[corners[0] + 3];
                canTrim = corners.every(
                  (i) =>
                    Math.abs(data[i] - c0r) <= 18 &&
                    Math.abs(data[i + 1] - c0g) <= 18 &&
                    Math.abs(data[i + 2] - c0b) <= 18 &&
                    Math.abs(data[i + 3] - c0a) <= 18
                );
                bgR = c0r;
                bgG = c0g;
                bgB = c0b;
                bgA = c0a;
              }
              if (canTrim) {
                let minX = origW;
                let minY = origH;
                let maxX = -1;
                let maxY = -1;
                for (let y = 0; y < origH; y++) {
                  const row = y * origW * 4;
                  for (let x = 0; x < origW; x++) {
                    const i = row + x * 4;
                    const a = data[i + 3];
                    const hit = transparentBg
                      ? a > 20
                      : Math.abs(data[i] - bgR) +
                          Math.abs(data[i + 1] - bgG) +
                          Math.abs(data[i + 2] - bgB) +
                          Math.abs(a - bgA) >
                        36;
                    if (hit) {
                      if (x < minX) minX = x;
                      if (y < minY) minY = y;
                      if (x > maxX) maxX = x;
                      if (y > maxY) maxY = y;
                    }
                  }
                }
                const cw = maxX - minX + 1;
                const ch = maxY - minY + 1;
                if (maxX > minX && maxY > minY && (cw / origW < 0.9 || ch / origH < 0.9)) {
                  const padX = Math.max(4, Math.round(cw * 0.04));
                  const padY = Math.max(4, Math.round(ch * 0.04));
                  sx = Math.max(0, minX - padX);
                  sy = Math.max(0, minY - padY);
                  sw = Math.min(origW, maxX + 1 + padX) - sx;
                  sh = Math.min(origH, maxY + 1 + padY) - sy;
                }
              }
            }
          } catch {
            // Fall back to full image if canvas read fails
          }
        }

        const outScale = Math.min(1, maxEdge / Math.max(sw, sh));
        const finalW = Math.max(1, Math.round(sw * outScale));
        const finalH = Math.max(1, Math.round(sh * outScale));

        const canvas = document.createElement('canvas');
        canvas.width = finalW;
        canvas.height = finalH;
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
        ctx.drawImage(img, sx, sy, sw, sh, 0, 0, finalW, finalH);

        canvas.toBlob(
          (blob) => {
            URL.revokeObjectURL(objectUrl);
            const wasTrimmed = sx !== 0 || sy !== 0 || sw !== origW || sh !== origH;
            if (!blob || (!wasTrimmed && blob.size >= file.size && outScale === 1 && file.type === targetMime)) {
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
              dimensions: `${finalW}x${finalH}`,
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
