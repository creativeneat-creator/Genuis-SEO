import type { BrandDisplayMode, SiteIdentityConfig } from '../../shared/types';

export function resolveBrandDisplayMode(identity?: Partial<SiteIdentityConfig> | null): BrandDisplayMode {
  if (!identity) return 'logo_and_text';
  if (
    identity.brandDisplayMode === 'logo_only' ||
    identity.brandDisplayMode === 'text_only' ||
    identity.brandDisplayMode === 'logo_and_text'
  ) {
    return identity.brandDisplayMode;
  }
  if (identity.showSiteNameWithLogo === false) {
    return 'logo_only';
  }
  return 'logo_and_text';
}

export function getBrandDisplayFlags(identity?: Partial<SiteIdentityConfig> | null): {
  mode: BrandDisplayMode;
  showLogo: boolean;
  showText: boolean;
} {
  const mode = resolveBrandDisplayMode(identity);
  return {
    mode,
    showLogo: mode === 'logo_only' || mode === 'logo_and_text',
    showText: mode === 'text_only' || mode === 'logo_and_text',
  };
}

export function resolveBrandAssetUrl(url?: string | null, updatedAt?: string | null): string {
  const cleaned = (url || '').trim();
  if (!cleaned) return '/icon.svg';
  if (cleaned === '/icon.svg' || !updatedAt) return cleaned;
  if (/^data:/i.test(cleaned)) return '/icon.svg';
  const sep = cleaned.includes('?') ? '&' : '?';
  return `${cleaned}${sep}v=${encodeURIComponent(updatedAt)}`;
}

