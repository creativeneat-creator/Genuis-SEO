import React from 'react';
import {
  ArrowLeft,
  Building2,
  FileText,
  Info,
  Mail,
  MapPin,
  Moon,
  Phone,
  Scale,
  ShieldCheck,
  Sun,
} from 'lucide-react';
import type {
  Lang,
  PublicPageRecord,
  PublicPageSlug,
  SiteIdentityConfig,
} from '../../shared/types';
import { getBrandDisplayFlags, resolveBrandAssetUrl } from '../lib/branding';
import { LocaleSwitcher } from './LocaleSwitcher';

interface PublicInfoPageProps {
  slug: PublicPageSlug;
  lang: Lang;
  theme: 'light' | 'dark';
  identity: SiteIdentityConfig;
  pages: PublicPageRecord[];
  isAuthenticated?: boolean;
  onToggleTheme: () => void;
  onSelectPage: (slug: PublicPageSlug) => void;
  onBackHome: () => void;
  onEnterWorkspace: () => void;
}

const SLUG_META: Record<PublicPageSlug, { fr: string; en: string; icon: React.ComponentType<{ className?: string }> }> = {
  about: { fr: 'À propos', en: 'About', icon: Info },
  privacy: { fr: 'Politique de confidentialité', en: 'Privacy Policy', icon: ShieldCheck },
  legal: { fr: 'Mentions légales', en: 'Legal Notice', icon: Scale },
  terms: { fr: 'Conditions d’utilisation', en: 'Terms of Use', icon: FileText },
};

export const PublicInfoPage: React.FC<PublicInfoPageProps> = ({
  slug,
  lang,
  theme,
  identity,
  pages,
  isAuthenticated = false,
  onToggleTheme,
  onSelectPage,
  onBackHome,
  onEnterWorkspace,
}) => {
  const page = pages.find((p) => p.slug === slug);
  const title = page ? (lang === 'fr' ? page.titleFr : page.titleEn) : SLUG_META[slug][lang];
  const subtitle = page ? (lang === 'fr' ? page.subtitleFr : page.subtitleEn) : '';
  const sections = page ? (lang === 'fr' ? page.sectionsFr : page.sectionsEn) : [];
  const activeLogo = resolveBrandAssetUrl(
    theme === 'dark' ? identity.logoDarkUrl || identity.logoLightUrl : identity.logoLightUrl || identity.logoDarkUrl,
    identity.updatedAt
  );
  const { showLogo, showText } = getBrandDisplayFlags(identity);
  const Icon = SLUG_META[slug].icon;

  return (
    <div className="min-h-screen bg-[#F8FAFC] dark:bg-[#0B0F19] text-slate-900 dark:text-slate-100 flex flex-col">
      {/* Header */}
      <header className="sticky top-0 z-30 h-28 border-b border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-[#0B0F19]/95 backdrop-blur-md">
        <div className="max-w-5xl mx-auto h-full px-4 lg:px-8 flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={onBackHome}
            className="flex items-center gap-3.5 text-sm font-semibold text-slate-900 dark:text-white hover:opacity-85 shrink-0"
          >
            {showLogo && (
              <img
                key={`info-${activeLogo}`}
                src={activeLogo}
                alt={identity.siteName}
                onError={(e) => {
                  if (!e.currentTarget.src.endsWith('/icon.svg')) e.currentTarget.src = '/icon.svg';
                }}
                className={`${showText ? 'h-20 sm:h-24 max-w-[340px]' : 'h-24 sm:h-[104px] max-w-[400px]'} w-auto rounded-lg object-contain shrink-0`}
              />
            )}
            {showText && <span className="truncate text-lg font-bold">{identity.siteName}</span>}
          </button>

          <div className="flex items-center gap-2">
            <LocaleSwitcher compact />
            <button
              type="button"
              onClick={onToggleTheme}
              aria-label="Changer de thème"
              className="w-9 h-9 rounded-lg border border-slate-200 dark:border-slate-700 inline-flex items-center justify-center text-slate-600 dark:text-slate-300"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={onBackHome}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>{lang === 'fr' ? 'Accueil' : 'Home'}</span>
            </button>
            <button
              type="button"
              onClick={onEnterWorkspace}
              className="px-3.5 py-2 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold"
            >
              {isAuthenticated
                ? lang === 'fr' ? 'Ouvrir l’espace' : 'Open app'
                : lang === 'fr' ? 'Se connecter' : 'Sign in'}
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-4xl w-full mx-auto px-4 lg:px-8 py-10 space-y-8">
        {/* Page switcher tabs */}
        <nav className="flex flex-wrap items-center gap-2">
          {(['about', 'privacy', 'legal', 'terms'] as PublicPageSlug[]).map((s) => {
            const TabIcon = SLUG_META[s].icon;
            return (
              <button
                key={s}
                type="button"
                onClick={() => onSelectPage(s)}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-medium border transition-colors ${
                  s === slug
                    ? 'bg-teal-600 border-teal-600 text-white'
                    : 'bg-white dark:bg-[#0F1623] border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:border-teal-500'
                }`}
              >
                <TabIcon className="w-3.5 h-3.5" />
                <span>{SLUG_META[s][lang]}</span>
              </button>
            );
          })}
        </nav>

        <article className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-6 sm:p-10 space-y-8">
          <header className="space-y-2 border-b border-slate-100 dark:border-slate-800 pb-6">
            <div className="inline-flex items-center gap-2 text-xs font-medium text-teal-600 dark:text-teal-400">
              <Icon className="w-4 h-4" />
              <span>{identity.siteName}</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-950 dark:text-white">{title}</h1>
            {subtitle && <p className="text-sm text-slate-600 dark:text-slate-400">{subtitle}</p>}
            {page?.updatedAt && (
              <p className="text-[11px] text-slate-400 pt-1">
                {lang === 'fr' ? 'Dernière mise à jour :' : 'Last updated:'}{' '}
                {new Date(page.updatedAt).toLocaleDateString(lang === 'fr' ? 'fr-FR' : 'en-US')}
              </p>
            )}
          </header>

          <div className="space-y-6">
            {sections.map((sec, idx) => (
              <section key={idx} className="space-y-2">
                <h2 className="text-base font-semibold text-slate-950 dark:text-white">{sec.heading}</h2>
                <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed whitespace-pre-line">{sec.body}</p>
              </section>
            ))}
          </div>

          {/* Official publisher & contact card synced from Admin Identity */}
          <aside className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 p-5 grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
            <div className="space-y-1.5">
              <p className="font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                <Building2 className="w-4 h-4 text-teal-600" />
                {identity.companyLegalName || identity.siteName}
              </p>
              {identity.registrationNumber && (
                <p className="text-slate-500 dark:text-slate-400">{identity.registrationNumber}</p>
              )}
              {(identity.address || identity.city || identity.country) && (
                <p className="text-slate-600 dark:text-slate-300 flex items-start gap-1.5">
                  <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
                  <span>{[identity.address, identity.city, identity.country].filter(Boolean).join(', ')}</span>
                </p>
              )}
            </div>
            <div className="space-y-1.5">
              <p className="font-semibold text-slate-900 dark:text-white">
                {lang === 'fr' ? 'Nous contacter' : 'Contact us'}
              </p>
              {identity.contactEmail && (
                <p className="text-slate-600 dark:text-slate-300 flex items-center gap-1.5">
                  <Mail className="w-3.5 h-3.5 text-teal-600 shrink-0" />
                  <a href={`mailto:${identity.contactEmail}`} className="hover:underline">
                    {identity.contactEmail}
                  </a>
                </p>
              )}
              {identity.phone && (
                <p className="text-slate-600 dark:text-slate-300 flex items-center gap-1.5">
                  <Phone className="w-3.5 h-3.5 text-teal-600 shrink-0" />
                  <span>{identity.phone}</span>
                </p>
              )}
              {identity.openingHours && (
                <p className="text-slate-500 dark:text-slate-400">{identity.openingHours}</p>
              )}
            </div>
          </aside>
        </article>
      </main>
    </div>
  );
};
