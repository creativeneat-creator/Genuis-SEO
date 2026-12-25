import type { SiteIdentityConfig } from './types.js';

export const LEGAL_TEMPLATE_VARS: Array<{ token: string; labelFr: string; labelEn: string }> = [
  { token: '{{siteName}}', labelFr: 'Nom de la plateforme', labelEn: 'Platform name' },
  { token: '{{companyLegalName}}', labelFr: 'Raison sociale / Groupe', labelEn: 'Legal company / Group' },
  { token: '{{registrationNumber}}', labelFr: 'N° RCCM / SIRET', labelEn: 'Registration number' },
  { token: '{{hostingProvider}}', labelFr: 'Hébergeur', labelEn: 'Hosting provider' },
  { token: '{{address}}', labelFr: 'Adresse postale', labelEn: 'Street address' },
  { token: '{{city}}', labelFr: 'Ville', labelEn: 'City' },
  { token: '{{country}}', labelFr: 'Pays', labelEn: 'Country' },
  { token: '{{fullAddress}}', labelFr: 'Adresse complète', labelEn: 'Full address' },
  { token: '{{contactEmail}}', labelFr: 'E-mail de contact', labelEn: 'Contact email' },
  { token: '{{supportEmail}}', labelFr: 'E-mail support', labelEn: 'Support email' },
  { token: '{{phone}}', labelFr: 'Téléphone', labelEn: 'Phone' },
  { token: '{{whatsapp}}', labelFr: 'WhatsApp', labelEn: 'WhatsApp' },
  { token: '{{openingHours}}', labelFr: 'Horaires', labelEn: 'Opening hours' },
  { token: '{{year}}', labelFr: 'Année en cours', labelEn: 'Current year' },
];

export function interpolateLegalText(
  text: string | undefined,
  identity?: Partial<SiteIdentityConfig>
): string {
  if (!text) return '';
  const siteName = (identity?.siteName || 'Genuis SEO').trim();
  const companyLegalName = (identity?.companyLegalName || 'Groupe Genuis Box SAS').trim();
  const registrationNumber = (identity?.registrationNumber || '').trim();
  const hostingProvider = (identity?.hostingProvider || 'Infrastructure cloud sécurisée').trim();
  const address = (identity?.address || '').trim();
  const city = (identity?.city || '').trim();
  const country = (identity?.country || '').trim();
  const fullAddress = [address, city, country].filter(Boolean).join(', ');
  const contactEmail = (identity?.contactEmail || '').trim();
  const supportEmail = (identity?.supportEmail || contactEmail).trim();
  const phone = (identity?.phone || '').trim();
  const whatsapp = (identity?.whatsapp || phone).trim();
  const openingHours = (identity?.openingHours || '').trim();
  const year = String(new Date().getFullYear());

  const map: Record<string, string> = {
    siteName,
    companyLegalName,
    registrationNumber,
    hostingProvider,
    address,
    city,
    country,
    fullAddress,
    contactEmail,
    supportEmail,
    phone,
    whatsapp,
    openingHours,
    year,
  };

  return text.replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (match, key: string) => {
    if (key in map) return map[key] || match;
    return match;
  });
}
