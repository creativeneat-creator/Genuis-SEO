import React from 'react';
import { BrandLogo } from './BrandLogo';
import { ExplorerButton } from './ExplorerButton';
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  CheckCircle2,
  ExternalLink,
  FileText,
  Info,
  Lock,
  Mail,
  MapPin,
  MessageCircle,
  Moon,
  Phone,
  Scale,
  Server,
  ShieldCheck,
  Sun,
} from 'lucide-react';
import type {
  Lang,
  PublicPageRecord,
  PublicPageSlug,
  SiteIdentityConfig,
} from '../../shared/types';
import { interpolateLegalText } from '../../shared/legalTemplate';
import { getBrandDisplayFlags, resolveBrandAssetUrl } from '../lib/branding';
import { LocaleSwitcher } from './LocaleSwitcher';
import aboutEditorialImg from '../assets/images/page_about_editorial_1798215434048.webp';
import privacyShieldImg from '../assets/images/page_privacy_shield_1798215434119.webp';
import legalNoticeImg from '../assets/images/page_legal_notice_1798215436749.webp';
import termsTransparencyImg from '../assets/images/page_terms_transparency_1798215435853.webp';

interface PublicInfoPageProps {
  slug: PublicPageSlug;
  lang: Lang;
  theme: 'light' | 'dark';
  identity: SiteIdentityConfig;
  pages: PublicPageRecord[];
  isAuthenticated?: boolean;
  isAdmin?: boolean;
  onToggleTheme: () => void;
  onSelectPage: (slug: PublicPageSlug) => void;
  onBackHome: () => void;
  onEnterWorkspace: () => void;
  onOpenExplorer?: () => void;
}

const SLUG_VISUALS: Record<
  PublicPageSlug,
  {
    fr: string;
    en: string;
    defaultKickerFr: string;
    defaultKickerEn: string;
    image: string;
    imageAltFr: string;
    imageAltEn: string;
    icon: React.ComponentType<{ className?: string }>;
  }
> = {
  about: {
    fr: 'À propos',
    en: 'About',
    defaultKickerFr: 'Notre équipe, notre groupe & notre mission',
    defaultKickerEn: 'Our team, group & mission',
    image: aboutEditorialImg,
    imageAltFr: 'Équipe travaillant au sein du groupe éditeur de la plateforme',
    imageAltEn: 'Team working within the platform publisher group',
    icon: Info,
  },
  privacy: {
    fr: 'Politique de confidentialité',
    en: 'Privacy Policy',
    defaultKickerFr: 'Vie privée & conformité',
    defaultKickerEn: 'Privacy & compliance',
    image: privacyShieldImg,
    imageAltFr: 'Bouclier de verre illustrant la protection des données sans cookies publicitaires',
    imageAltEn: 'Glass shield symbolizing cookieless privacy-first data protection',
    icon: ShieldCheck,
  },
  legal: {
    fr: 'Mentions légales',
    en: 'Legal Notice',
    defaultKickerFr: 'Gouvernance & éditeur',
    defaultKickerEn: 'Governance & publisher',
    image: legalNoticeImg,
    imageAltFr: 'Espace de gouvernance et transparence juridique',
    imageAltEn: 'Corporate governance and legal transparency workspace',
    icon: Scale,
  },
  terms: {
    fr: 'Conditions d’utilisation',
    en: 'Terms of Use',
    defaultKickerFr: 'Règles claires & transparentes',
    defaultKickerEn: 'Clear & fair terms',
    image: termsTransparencyImg,
    imageAltFr: 'Blocs de verre imbriqués symbolisant un engagement transparent',
    imageAltEn: 'Interlocking glass blocks symbolizing transparent agreements',
    icon: FileText,
  },
};

function safeExternalUrl(url?: string): string | null {
  if (!url) return null;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:' ? parsed.toString() : null;
  } catch {
    return null;
  }
}

export const PublicInfoPage: React.FC<PublicInfoPageProps> = ({
  slug,
  lang,
  theme,
  identity,
  pages,
  isAuthenticated = false,
  isAdmin = false,
  onToggleTheme,
  onSelectPage,
  onBackHome,
  onEnterWorkspace,
  onOpenExplorer,
}) => {
  const visibleSlugs = (['about', 'privacy', 'legal', 'terms'] as PublicPageSlug[]).filter((s) => {
    if (isAdmin) return true;
    const p = pages.find((item) => item.slug === s);
    return p ? p.published !== false : true;
  });

  const page = pages.find((p) => p.slug === slug);
  const isUnpublishedForVisitor = !isAdmin && page?.published === false;
  const visual = SLUG_VISUALS[slug];

  const tVar = (val?: string) => interpolateLegalText(val, identity);
  const title = page ? tVar(lang === 'fr' ? page.titleFr : page.titleEn) : visual[lang];
  const kicker = tVar(
    (lang === 'fr' ? page?.kickerFr : page?.kickerEn) ||
      (lang === 'fr' ? visual.defaultKickerFr : visual.defaultKickerEn)
  );
  const subtitle = page ? tVar(lang === 'fr' ? page.subtitleFr : page.subtitleEn) : '';
  const rawHighlights = (lang === 'fr' ? page?.highlightsFr : page?.highlightsEn) || [];
  const highlights = rawHighlights.map((h) => tVar(h)).filter(Boolean);
  const sections = (page ? (lang === 'fr' ? page.sectionsFr : page.sectionsEn) : []).map((sec) => ({
    heading: tVar(sec.heading),
    body: tVar(sec.body),
  }));

  const activeLogo = resolveBrandAssetUrl(
    theme === 'dark' ? identity.logoDarkUrl || identity.logoLightUrl : identity.logoLightUrl || identity.logoDarkUrl,
    identity.updatedAt
  );
  const { showLogo, showText } = getBrandDisplayFlags(identity);
  const Icon = visual.icon;

  const socialEntries = [
    { key: 'linkedin', label: 'LinkedIn', url: safeExternalUrl(identity.socials?.linkedin) },
    { key: 'facebook', label: 'Facebook', url: safeExternalUrl(identity.socials?.facebook) },
    { key: 'instagram', label: 'Instagram', url: safeExternalUrl(identity.socials?.instagram) },
    { key: 'twitter', label: 'X / Twitter', url: safeExternalUrl(identity.socials?.twitter) },
    { key: 'youtube', label: 'YouTube', url: safeExternalUrl(identity.socials?.youtube) },
  ].filter((entry): entry is { key: string; label: string; url: string } => Boolean(entry.url));

  return (
    <div className="min-h-screen bg-[#F8FAFC] dark:bg-[#0B0F19] text-slate-900 dark:text-slate-100 flex flex-col">
      {/* Unified Header matching LandingPage height & logo scale */}
      <header className="sticky top-0 z-30 h-16 sm:h-20 lg:h-24 pt-safe border-b border-slate-200/90 dark:border-slate-800/90 bg-white/95 dark:bg-[#0B0F19]/95 backdrop-blur-md">
        <div className="max-w-7xl mx-auto h-full px-3.5 sm:px-4 lg:px-8 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={onBackHome}
            className="flex items-center gap-2.5 text-sm font-semibold text-slate-900 dark:text-white hover:opacity-85 shrink-0 min-w-0"
          >
            {showLogo && (
              <BrandLogo
                key={`info-${activeLogo}`}
                src={activeLogo}
                alt={identity.siteName}
                className={`${showText ? 'h-9 sm:h-12 lg:h-[58px] max-w-[136px] sm:max-w-[190px] lg:max-w-[220px]' : 'h-10 sm:h-[58px] lg:h-[72px] max-w-[152px] sm:max-w-[220px] lg:max-w-[260px]'} w-auto rounded-md object-contain shrink-0`}
              />
            )}
            {showText && <span className="truncate text-base sm:text-lg lg:text-xl font-display font-bold">{identity.siteName}</span>}
          </button>

          <div className="flex items-center gap-2.5">
            {onOpenExplorer && <ExplorerButton onClick={onOpenExplorer} />}
            <LocaleSwitcher compact />
            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={lang === 'fr' ? 'Changer de thème' : 'Toggle theme'}
              className="min-h-[38px] min-w-[38px] rounded-lg border border-slate-200 dark:border-slate-800 inline-flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={onBackHome}
              className="inline-flex items-center gap-1.5 min-h-[38px] px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>{lang === 'fr' ? 'Accueil' : 'Home'}</span>
            </button>
            <button
              type="button"
              onClick={onEnterWorkspace}
              className="min-h-[38px] px-4 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              {!isAuthenticated && <Lock className="w-3.5 h-3.5" />}
              <span>
                {isAuthenticated
                  ? lang === 'fr' ? 'Ouvrir l’espace' : 'Open app'
                  : lang === 'fr' ? 'Connexion' : 'Sign in'}
              </span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-6xl w-full mx-auto px-4 lg:px-8 py-10 space-y-8">
        {/* Page Switcher Tabs (hides unpublished pages for visitors) */}
        <nav className="flex flex-wrap items-center gap-2">
          {visibleSlugs.map((s) => {
            const TabIcon = SLUG_VISUALS[s].icon;
            const p = pages.find((item) => item.slug === s);
            return (
              <button
                key={s}
                type="button"
                onClick={() => onSelectPage(s)}
                className={`inline-flex items-center gap-2 min-h-[42px] px-4 rounded-xl text-xs sm:text-sm font-semibold border transition-colors whitespace-nowrap ${
                  s === slug
                    ? 'bg-slate-950 dark:bg-white border-slate-950 dark:border-white text-white dark:text-slate-950 shadow-xs'
                    : 'bg-white dark:bg-[#0D1320] border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:border-teal-500'
                }`}
              >
                <TabIcon className="w-4 h-4 shrink-0" />
                <span>{SLUG_VISUALS[s][lang]}</span>
                {isAdmin && p?.published === false && (
                  <span className="text-[10px] font-medium text-amber-500">(Brouillon)</span>
                )}
              </button>
            );
          })}
        </nav>

        {isUnpublishedForVisitor ? (
          <section className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1320] p-10 text-center space-y-4">
            <h1 className="font-display text-2xl font-bold text-slate-950 dark:text-white">
              {lang === 'fr' ? 'Page temporairement indisponible' : 'Page temporarily unavailable'}
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-400">
              {lang === 'fr'
                ? 'Cette page est actuellement en cours de mise à jour par l’administrateur.'
                : 'This page is currently being updated by the administrator.'}
            </p>
            <button
              type="button"
              onClick={onBackHome}
              className="min-h-[40px] px-5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold"
            >
              {lang === 'fr' ? 'Retour à l’accueil' : 'Back to home'}
            </button>
          </section>
        ) : (
          <>
            {/* Illustrated Editorial Hero Banner */}
            <section className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1320] overflow-hidden shadow-lg">
              <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch">
                <div className="lg:col-span-6 p-6 sm:p-10 flex flex-col justify-between gap-6">
                  <div className="space-y-4">
                    <div className="inline-flex items-center gap-2 text-xs font-semibold text-teal-700 dark:text-teal-400">
                      <Icon className="w-4 h-4" />
                      <span>{kicker}</span>
                    </div>
                    <h1 className="font-display text-2xl sm:text-4xl font-extrabold tracking-tight text-slate-950 dark:text-white leading-tight text-balance">
                      {title}
                    </h1>
                    {subtitle && (
                      <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 leading-relaxed">
                        {subtitle}
                      </p>
                    )}
                  </div>

                  <div className="space-y-3 pt-4 border-t border-slate-200/80 dark:border-slate-800">
                    {highlights.length > 0 && (
                      <>
                        <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                          {lang === 'fr' ? 'L’essentiel en quelques points' : 'Key takeaways'}
                        </p>
                        <ul className="space-y-2 text-xs sm:text-sm text-slate-700 dark:text-slate-200">
                          {highlights.map((h, i) => (
                            <li key={`${i}-${h}`} className="flex items-start gap-2">
                              <CheckCircle2 className="w-4 h-4 text-teal-600 dark:text-teal-400 shrink-0 mt-0.5" />
                              <span>{h}</span>
                            </li>
                          ))}
                        </ul>
                      </>
                    )}
                    {page?.updatedAt && (
                      <p className="text-[11px] text-slate-400 pt-2">
                        {lang === 'fr' ? 'Dernière mise à jour :' : 'Last updated:'}{' '}
                        {new Date(page.updatedAt).toLocaleDateString(lang === 'fr' ? 'fr-FR' : 'en-US')}
                      </p>
                    )}
                  </div>
                </div>

                <div className="lg:col-span-6 bg-slate-900 relative min-h-[240px]">
                  <img
                    src={visual.image}
                    alt={lang === 'fr' ? visual.imageAltFr : visual.imageAltEn}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                </div>
              </div>
            </section>

            {/* Content Layout: Sticky Table of Contents + Rich Reading Article */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
              <aside className="lg:col-span-4 lg:sticky lg:top-28 space-y-5">
                <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1320] p-5 space-y-3">
                  <p className="text-xs font-semibold text-slate-900 dark:text-white">
                    {lang === 'fr' ? 'Sommaire rapide' : 'Quick contents'}
                  </p>
                  <nav className="space-y-1.5 text-xs">
                    {sections.map((sec, idx) => (
                      <a
                        key={idx}
                        href={`#section-${idx}`}
                        className="block py-1.5 px-2.5 rounded-lg text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-teal-700 dark:hover:text-teal-400 transition-colors"
                      >
                        {sec.heading}
                      </a>
                    ))}
                  </nav>
                </div>

                {/* Publisher & Direct Contact Card 100% synced from Admin Identity */}
                <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1320] p-5 space-y-3 text-xs">
                  <p className="font-semibold text-slate-950 dark:text-white flex items-center gap-2 text-sm">
                    <Building2 className="w-4 h-4 text-teal-600 shrink-0" />
                    <span>{identity.companyLegalName || identity.siteName}</span>
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                    {lang === 'fr'
                      ? `${identity.siteName} fait partie du groupe Genuis Box, également propriétaire de Geniis et de WhatsAds.`
                      : `${identity.siteName} is part of Groupe Genuis Box, also owner of Geniis and WhatsAds.`}
                  </p>
                  {identity.registrationNumber && (
                    <p className="text-slate-500 dark:text-slate-400 font-mono text-[11px]">{identity.registrationNumber}</p>
                  )}
                  {identity.hostingProvider && (
                    <p className="text-slate-600 dark:text-slate-300 flex items-start gap-2">
                      <Server className="w-3.5 h-3.5 text-teal-600 shrink-0 mt-0.5" />
                      <span>
                        <strong className="font-medium">{lang === 'fr' ? 'Hébergement :' : 'Hosting:'}</strong>{' '}
                        {identity.hostingProvider}
                      </span>
                    </p>
                  )}
                  {(identity.address || identity.city || identity.country) && (
                    <p className="text-slate-600 dark:text-slate-300 flex items-start gap-2">
                      <MapPin className="w-3.5 h-3.5 text-teal-600 shrink-0 mt-0.5" />
                      <span>{[identity.address, identity.city, identity.country].filter(Boolean).join(', ')}</span>
                    </p>
                  )}
                  {identity.contactEmail && (
                    <p className="text-slate-600 dark:text-slate-300 flex items-center gap-2">
                      <Mail className="w-3.5 h-3.5 text-teal-600 shrink-0" />
                      <a href={`mailto:${identity.contactEmail}`} className="hover:text-teal-600 hover:underline break-all">
                        {identity.contactEmail}
                      </a>
                    </p>
                  )}
                  {identity.supportEmail && identity.supportEmail !== identity.contactEmail && (
                    <p className="text-slate-600 dark:text-slate-300 flex items-center gap-2">
                      <Mail className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
                      <a href={`mailto:${identity.supportEmail}`} className="hover:text-teal-600 hover:underline break-all">
                        {lang === 'fr' ? 'Support :' : 'Support:'} {identity.supportEmail}
                      </a>
                    </p>
                  )}
                  {identity.phone && (
                    <p className="text-slate-600 dark:text-slate-300 flex items-center gap-2">
                      <Phone className="w-3.5 h-3.5 text-teal-600 shrink-0" />
                      <span>{identity.phone}</span>
                    </p>
                  )}
                  {identity.whatsapp && identity.whatsapp !== identity.phone && (
                    <p className="text-slate-600 dark:text-slate-300 flex items-center gap-2">
                      <MessageCircle className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                      <span>WhatsApp : {identity.whatsapp}</span>
                    </p>
                  )}
                  {identity.openingHours && (
                    <p className="text-slate-500 dark:text-slate-400 pt-2 border-t border-slate-100 dark:border-slate-800">
                      {identity.openingHours}
                    </p>
                  )}
                  {socialEntries.length > 0 && (
                    <div className="flex flex-wrap gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                      {socialEntries.map((s) => (
                        <a
                          key={s.key}
                          href={s.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-[11px] font-medium text-teal-700 dark:text-teal-400 hover:underline"
                        >
                          <span>{s.label}</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      ))}
                    </div>
                  )}
                </div>
              </aside>

              <article className="lg:col-span-8 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1320] p-6 sm:p-10 space-y-8 shadow-xs">
                {sections.map((sec, idx) => (
                  <section
                    key={idx}
                    id={`section-${idx}`}
                    className="scroll-mt-28 space-y-2.5 pb-6 border-b border-slate-100 dark:border-slate-800/80 last:border-b-0 last:pb-0"
                  >
                    <h2 className="font-display text-lg sm:text-xl font-bold text-slate-950 dark:text-white">
                      {sec.heading}
                    </h2>
                    <p className="text-sm sm:text-[15px] text-slate-600 dark:text-slate-300 leading-relaxed whitespace-pre-line">
                      {sec.body}
                    </p>
                  </section>
                ))}

                <div className="rounded-2xl border border-teal-500/30 bg-teal-50/50 dark:bg-teal-950/25 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="space-y-1">
                    <p className="font-semibold text-sm text-slate-950 dark:text-white">
                      {lang === 'fr' ? 'Une question sur nos engagements ou vos données ?' : 'Questions about our commitments or your data?'}
                    </p>
                    <p className="text-xs text-slate-600 dark:text-slate-300">
                      {lang === 'fr'
                        ? 'Notre équipe vous répond rapidement via notre adresse officielle ou depuis votre espace client.'
                        : 'Our team replies quickly via our official contact address or inside your workspace.'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={onEnterWorkspace}
                    className="min-h-[40px] px-4 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
                  >
                    <span>{lang === 'fr' ? 'Accéder à la plateforme' : 'Open platform'}</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </article>
            </div>
          </>
        )}
      </main>

      <footer className="border-t border-slate-200 dark:border-slate-800 py-8 px-4 lg:px-8 max-w-7xl w-full mx-auto flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-400">
        <span>
          © {new Date().getFullYear()} {identity.companyLegalName || identity.siteName} — {identity.siteName}, Geniis &amp; WhatsAds.
        </span>
        <button type="button" onClick={onBackHome} className="hover:text-teal-600 dark:hover:text-teal-400 font-medium">
          {lang === 'fr' ? 'Retour à la page d’accueil' : 'Back to homepage'}
        </button>
      </footer>
    </div>
  );
};
