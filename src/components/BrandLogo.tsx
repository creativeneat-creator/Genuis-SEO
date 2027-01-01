import React, { useEffect, useState } from 'react';

interface BrandLogoProps {
  src: string;
  alt: string;
  className?: string;
  fallbackSrc?: string;
  /** Disable automatic empty-margin trimming (defaults to false). */
  disableAutoTrim?: boolean;
  /** Relative padding kept around detected artwork (default 4%). */
  trimPaddingRatio?: number;
}

const trimmedUrlCache = new Map<string, string>();
const inflightTrim = new Map<string, Promise<string>>();

/**
 * Detects whether a URL is safe to inspect via HTMLCanvasElement without CORS tainting.
 */
function canInspectOnCanvas(src: string): boolean {
  if (!src) return false;
  if (src.startsWith('data:image/')) return true;
  if (src.startsWith('/') && !src.startsWith('//')) return true;
  try {
    const parsed = new URL(src, window.location.href);
    return parsed.origin === window.location.origin;
  } catch {
    return false;
  }
}

/**
 * Automatically trims uniform empty outer margins (transparent OR solid background)
 * from raster brand logos so uploaded square logos fill their header/sidebar slot cleanly.
 * Never keys out interior colors and always preserves a small breathing margin.
 */
function computeTrimmedLogoUrl(src: string, paddingRatio: number): Promise<string> {
  const cacheKey = `${src}|${paddingRatio}`;
  const cached = trimmedUrlCache.get(cacheKey);
  if (cached) return Promise.resolve(cached);

  const existing = inflightTrim.get(cacheKey);
  if (existing) return existing;

  const task = new Promise<string>((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.decoding = 'async';

    img.onload = () => {
      try {
        const w = img.naturalWidth;
        const h = img.naturalHeight;
        if (!w || !h || w > 2048 || h > 2048) {
          trimmedUrlCache.set(cacheKey, src);
          resolve(src);
          return;
        }

        const sampleCanvas = document.createElement('canvas');
        sampleCanvas.width = w;
        sampleCanvas.height = h;
        const ctx = sampleCanvas.getContext('2d', { willReadFrequently: true });
        if (!ctx) {
          trimmedUrlCache.set(cacheKey, src);
          resolve(src);
          return;
        }

        ctx.drawImage(img, 0, 0, w, h);
        const { data } = ctx.getImageData(0, 0, w, h);

        // Determine outer background color from the 4 corners (handles both transparent and solid bg)
        const corners = [
          0,
          (w - 1) * 4,
          (h - 1) * w * 4,
          ((h - 1) * w + (w - 1)) * 4,
        ];
        const transparentCorners = corners.filter((i) => data[i + 3] < 24).length >= 3;

        let bgR = 255;
        let bgG = 255;
        let bgB = 255;
        let bgA = 0;

        if (!transparentCorners) {
          // Verify corners share a similar solid color before treating it as background
          const c0r = data[corners[0]];
          const c0g = data[corners[0] + 1];
          const c0b = data[corners[0] + 2];
          const c0a = data[corners[0] + 3];
          const uniformCorners = corners.every((i) => {
            return (
              Math.abs(data[i] - c0r) <= 18 &&
              Math.abs(data[i + 1] - c0g) <= 18 &&
              Math.abs(data[i + 2] - c0b) <= 18 &&
              Math.abs(data[i + 3] - c0a) <= 18
            );
          });
          if (!uniformCorners) {
            trimmedUrlCache.set(cacheKey, src);
            resolve(src);
            return;
          }
          bgR = c0r;
          bgG = c0g;
          bgB = c0b;
          bgA = c0a;
        }

        let minX = w;
        let minY = h;
        let maxX = -1;
        let maxY = -1;

        for (let y = 0; y < h; y++) {
          const rowOffset = y * w * 4;
          for (let x = 0; x < w; x++) {
            const i = rowOffset + x * 4;
            const a = data[i + 3];
            const isContent = transparentCorners
              ? a > 20
              : Math.abs(data[i] - bgR) +
                  Math.abs(data[i + 1] - bgG) +
                  Math.abs(data[i + 2] - bgB) +
                  Math.abs(a - bgA) >
                36;
            if (isContent) {
              if (x < minX) minX = x;
              if (y < minY) minY = y;
              if (x > maxX) maxX = x;
              if (y > maxY) maxY = y;
            }
          }
        }

        if (maxX <= minX || maxY <= minY) {
          trimmedUrlCache.set(cacheKey, src);
          resolve(src);
          return;
        }

        const rawCropW = maxX - minX + 1;
        const rawCropH = maxY - minY + 1;

        // Only crop when there is meaningful wasted margin (> 10% total on either axis)
        if (rawCropW / w > 0.9 && rawCropH / h > 0.9) {
          trimmedUrlCache.set(cacheKey, src);
          resolve(src);
          return;
        }

        const padX = Math.max(2, Math.round(rawCropW * paddingRatio));
        const padY = Math.max(2, Math.round(rawCropH * paddingRatio));

        const sx = Math.max(0, minX - padX);
        const sy = Math.max(0, minY - padY);
        const ex = Math.min(w, maxX + 1 + padX);
        const ey = Math.min(h, maxY + 1 + padY);
        const outW = Math.max(1, ex - sx);
        const outH = Math.max(1, ey - sy);

        const outCanvas = document.createElement('canvas');
        outCanvas.width = outW;
        outCanvas.height = outH;
        const outCtx = outCanvas.getContext('2d');
        if (!outCtx) {
          trimmedUrlCache.set(cacheKey, src);
          resolve(src);
          return;
        }

        outCtx.imageSmoothingEnabled = true;
        outCtx.imageSmoothingQuality = 'high';
        outCtx.drawImage(img, sx, sy, outW, outH, 0, 0, outW, outH);

        const dataUrl = outCanvas.toDataURL('image/png');
        trimmedUrlCache.set(cacheKey, dataUrl);
        resolve(dataUrl);
      } catch {
        trimmedUrlCache.set(cacheKey, src);
        resolve(src);
      } finally {
        inflightTrim.delete(cacheKey);
      }
    };

    img.onerror = () => {
      inflightTrim.delete(cacheKey);
      resolve(src);
    };

    img.src = src;
  });

  inflightTrim.set(cacheKey, task);
  return task;
}

export const BrandLogo: React.FC<BrandLogoProps> = ({
  src,
  alt,
  className = '',
  fallbackSrc = '/icon.svg',
  disableAutoTrim = false,
  trimPaddingRatio = 0.04,
}) => {
  const [resolvedSrc, setResolvedSrc] = useState<string>(() => {
    if (disableAutoTrim || !src) return src || fallbackSrc;
    return trimmedUrlCache.get(`${src}|${trimPaddingRatio}`) || src;
  });

  useEffect(() => {
    if (!src) {
      setResolvedSrc(fallbackSrc);
      return;
    }
    const lowerPath = src.toLowerCase().split('?')[0];
    const isSvg = lowerPath.endsWith('.svg');
    if (disableAutoTrim || isSvg || !canInspectOnCanvas(src)) {
      setResolvedSrc(src);
      return;
    }

    const cached = trimmedUrlCache.get(`${src}|${trimPaddingRatio}`);
    if (cached) {
      setResolvedSrc(cached);
      return;
    }

    setResolvedSrc(src);
    let active = true;
    void computeTrimmedLogoUrl(src, trimPaddingRatio).then((nextUrl) => {
      if (active && nextUrl) setResolvedSrc(nextUrl);
    });

    return () => {
      active = false;
    };
  }, [src, fallbackSrc, disableAutoTrim, trimPaddingRatio]);

  return (
    <img
      src={resolvedSrc || fallbackSrc}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={(e) => {
        if (!e.currentTarget.src.endsWith(fallbackSrc)) {
          setResolvedSrc(fallbackSrc);
        }
      }}
      className={className}
    />
  );
};
