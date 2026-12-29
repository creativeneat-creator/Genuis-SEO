import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ExternalLink,
  FileText,
  Globe,
  Lock,
  Mail,
  MessageSquareQuote,
  Palette,
  Plus,
  RefreshCw,
  Save,
  Search,
  Settings,
  Trash2,
  User,
} from 'lucide-react';
import type {
  Lang,
  PlatformFaqCategory,
  PlatformFaqItem,
  PlatformSeoConfig,
} from '../../../shared/types';
import { api } from '../../lib/api';
import { ProfileView } from './ProfileView';

export type AdminConfigTab = 'profile' | 'seo' | 'analytics' | 'faqs' | 'identity' | 'system';

interface AdminConfigurationViewProps {
  lang: Lang;
  initialTab?: AdminConfigTab;
  onNotify: (msg: string, tone?: 'info' | 'success' | 'warning' | 'error') => void;
  onOpenIdentity: () => void;
  onOpenPages: () => void;
  onOpenSettings: () => void;
  onOpenWarRoom: () => void;
  onConfigUpdated?: () => void;
}

const FAQ_CATEGORIES: Array<{ id: PlatformFaqCategory; labelFr: string; labelEn: string }> = [
  { id: 'start', labelFr: 'Démarrage', labelEn: 'Getting started' },
  { id: 'seo', labelFr: 'SEO & Google', labelEn: 'SEO & Google' },
  { id: 'wordpress', labelFr: 'WordPress & Kit Web', labelEn: 'WordPress & Web Kit' },
  { id: 'pricing', labelFr: 'Tarifs & Crédits', labelEn: 'Pricing & Credits' },
  { id: 'privacy', labelFr: 'Confidentialité & Données', labelEn: 'Privacy & Data' },
];

export const AdminConfigurationView: React.FC<AdminConfigurationViewProps> = ({
  lang,
  initialTab = 'profile',
  onNotify,
  onOpenIdentity,
  onOpenPages,
  onOpenSettings,
  onOpenWarRoom,
  onConfigUpdated,
}) => {
  const isFr = lang === 'fr';
  const [activeTab, setActiveTab] = useState<AdminConfigTab>(initialTab);
  const [loading, setLoading] = useState(true);
  const [savingSeo, setSavingSeo] = useState(false);

  // Real persisted state
  const [seoForm, setSeoForm] = useState<PlatformSeoConfig | null>(null);
  const [keywordsText, setKeywordsText] = useState('');
  const [robotsValidation, setRobotsValidation] = useState<{
    valid: boolean;
    warnings: string[];
    hasSitemap: boolean;
    blocksRootAll: boolean;
  } | null>(null);
  const [faqs, setFaqs] = useState<PlatformFaqItem[]>([]);
  const [connectors, setConnectors] = useState<{
    redirectUri: string;
    googleOAuthConfigured: boolean;
    ga4: { configured: boolean; connected: boolean; lastPropertyId: string | null; lastSyncAt: string | null; status: string };
    gsc: { configured: boolean; connected: boolean; lastSiteUrl: string | null; lastSyncAt: string | null; status: string };
  } | null>(null);
  const [smtpStatus, setSmtpStatus] = useState<{ configured?: boolean; provider?: string; fromEmail?: string } | null>(null);
  const [geminiConfigured, setGeminiConfigured] = useState(false);

  // FAQ form state
  const [faqCategoryFilter, setFaqCategoryFilter] = useState<'all' | PlatformFaqCategory>('all');
  const [editingFaqId, setEditingFaqId] = useState<string | null>(null);
  const [faqCategory, setFaqCategory] = useState<PlatformFaqCategory>('seo');
  const [faqQFr, setFaqQFr] = useState('');
  const [faqQEn, setFaqQEn] = useState('');
  const [faqAFr, setFaqAFr] = useState('');
  const [faqAEn, setFaqAEn] = useState('');
  const [faqPublished, setFaqPublished] = useState(true);
  const [savingFaq, setSavingFaq] = useState(false);

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);

  const loadConfig = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.getAdminPlatformSeo();
      setSeoForm(res.seoConfig);
      setKeywordsText((res.seoConfig.targetKeywords || []).join(', '));
      setRobotsValidation(res.robotsValidation);
      setFaqs(res.faqs || []);
      setConnectors(res.connectors);
      setSmtpStatus(res.smtpStatus || null);
      setGeminiConfigured(Boolean(res.geminiConfigured));
    } catch (err) {
      onNotify(err instanceof Error ? err.message : isFr ? 'Erreur chargement configuration.' : 'Failed to load configuration.', 'error');
    } finally {
      setLoading(false);
    }
  }, [isFr, onNotify]);

  useEffect(() => {
    loadConfig();
  }, [loadConfig]);

  const handleSaveSeo = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!seoForm) return;
    setSavingSeo(true);
    try {
      const targetKeywords = keywordsText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      const res = await api.updateAdminPlatformSeo({
        canonicalUrl: seoForm.canonicalUrl.trim(),
        metaTitle: seoForm.metaTitle.trim(),
        metaDescription: seoForm.metaDescription.trim(),
        targetKeywords,
        robotsTxt: seoForm.robotsTxt,
        ga4MeasurementId: seoForm.ga4MeasurementId.trim(),
        ga4PropertyId: seoForm.ga4PropertyId.trim(),
        gscVerificationToken: seoForm.gscVerificationToken.trim(),
        gscSiteUrl: seoForm.gscSiteUrl.trim(),
        indexNowKey: seoForm.indexNowKey.trim(),
        autopilotMinorEnabled: seoForm.autopilotMinorEnabled,
        settingsLocked: seoForm.settingsLocked,
      });
      setSeoForm(res.seoConfig);
      setRobotsValidation(res.robotsValidation);
      onNotify(isFr ? 'Configuration SEO & Google enregistrée.' : 'SEO & Google settings saved.', 'success');
      onConfigUpdated?.();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erreur sauvegarde SEO', 'error');
    } finally {
      setSavingSeo(false);
    }
  };

  const resetFaqForm = () => {
    setEditingFaqId(null);
    setFaqCategory('seo');
    setFaqQFr('');
    setFaqQEn('');
    setFaqAFr('');
    setFaqAEn('');
    setFaqPublished(true);
  };

  const startEditFaq = (item: PlatformFaqItem) => {
    setEditingFaqId(item.id);
    setFaqCategory(item.category);
    setFaqQFr(item.questionFr);
    setFaqQEn(item.questionEn);
    setFaqAFr(item.answerFr);
    setFaqAEn(item.answerEn);
    setFaqPublished(item.published);
  };

  const handleSaveFaq = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!faqQFr.trim() || !faqAFr.trim()) return;
    setSavingFaq(true);
    try {
      if (editingFaqId) {
        const res = await api.updateAdminFaq(editingFaqId, {
          category: faqCategory,
          questionFr: faqQFr.trim(),
          questionEn: faqQEn.trim() || faqQFr.trim(),
          answerFr: faqAFr.trim(),
          answerEn: faqAEn.trim() || faqAFr.trim(),
          published: faqPublished,
        });
        setFaqs(res.faqs);
        onNotify(isFr ? 'FAQ mise à jour.' : 'FAQ updated.', 'success');
      } else {
        const res = await api.createAdminFaq({
          category: faqCategory,
          questionFr: faqQFr.trim(),
          questionEn: faqQEn.trim() || faqQFr.trim(),
          answerFr: faqAFr.trim(),
          answerEn: faqAEn.trim() || faqAFr.trim(),
          published: faqPublished,
        });
        setFaqs(res.faqs);
        onNotify(isFr ? 'Nouvelle FAQ ajoutée et synchronisée.' : 'FAQ created and synced.', 'success');
      }
      resetFaqForm();
      onConfigUpdated?.();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erreur FAQ', 'error');
    } finally {
      setSavingFaq(false);
    }
  };

  const handleToggleFaqPublish = async (item: PlatformFaqItem) => {
    try {
      const res = await api.updateAdminFaq(item.id, { published: !item.published });
      setFaqs(res.faqs);
      onConfigUpdated?.();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erreur', 'error');
    }
  };

  const handleDeleteFaq = async (id: string) => {
    try {
      const res = await api.deleteAdminFaq(id);
      setFaqs(res.faqs);
      if (editingFaqId === id) resetFaqForm();
      onNotify(isFr ? 'FAQ supprimée.' : 'FAQ deleted.', 'success');
      onConfigUpdated?.();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erreur suppression', 'error');
    }
  };

  const titleLen = seoForm?.metaTitle?.length || 0;
  const descLen = seoForm?.metaDescription?.length || 0;
  const filteredFaqs = faqs.filter((f) => faqCategoryFilter === 'all' || f.category === faqCategoryFilter);

  const tabs: Array<{ id: AdminConfigTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'profile', label: isFr ? 'Profil Admin' : 'Admin Profile', icon: User },
    { id: 'seo', label: isFr ? 'SEO Global & robots.txt' : 'Global SEO & robots.txt', icon: Search },
    { id: 'analytics', label: 'Google Analytics & Search Console', icon: Activity },
    { id: 'faqs', label: `${isFr ? 'FAQ Dynamique' : 'Dynamic FAQs'} (${faqs.length})`, icon: MessageSquareQuote },
    { id: 'identity', label: isFr ? 'Identité, Logo & Pages' : 'Brand, Logo & Pages', icon: Palette },
    { id: 'system', label: isFr ? 'SMTP & État réel' : 'SMTP & Status', icon: Mail },
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/80 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-teal-50 dark:bg-teal-950/50 text-teal-600 dark:text-teal-400 flex items-center justify-center shrink-0">
            <Settings className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              {isFr ? 'Administration · Centre de Configuration' : 'Admin · Configuration Center'}
            </p>
            <h1 className="text-lg font-bold tracking-tight text-slate-950 dark:text-white truncate">
              {isFr
                ? 'Profil, SEO Global, robots.txt, Google Analytics, Search Console & FAQ'
                : 'Profile, Global SEO, robots.txt, Google Analytics, Search Console & FAQs'}
            </h1>
          </div>
        </div>
        <button
          type="button"
          onClick={onOpenWarRoom}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-950 dark:bg-teal-600 text-white text-xs font-semibold hover:opacity-90 shrink-0"
        >
          <span>{isFr ? 'Ouvrir Genuis SEO War Room' : 'Open SEO War Room'}</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap items-center gap-1.5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/80 p-1.5">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors ${
                active
                  ? 'bg-slate-950 dark:bg-teal-600 text-white'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Tab 1: Admin Profile */}
      {activeTab === 'profile' && (
        <ProfileView
          lang={lang}
          onNotify={(msg, isError) => onNotify(msg, isError ? 'error' : 'success')}
          compactHeader
        />
      )}

      {/* Tab 2: Global SEO & robots.txt */}
      {activeTab === 'seo' && (
        loading || !seoForm ? (
          <div className="h-64 rounded-2xl bg-slate-200/70 dark:bg-slate-800/40 animate-pulse" />
        ) : (
          <form onSubmit={handleSaveSeo} className="space-y-6">
            <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/80 p-6 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-base font-bold text-slate-950 dark:text-white">
                  {isFr ? 'Métadonnées globales du site Genuis SEO' : 'Global Genuis SEO Metadata'}
                </h2>
                <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={seoForm.settingsLocked}
                    onChange={(e) => setSeoForm({ ...seoForm, settingsLocked: e.target.checked })}
                    className="rounded border-slate-300 text-teal-600 focus:ring-teal-500"
                  />
                  <Lock className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                  <span>{isFr ? 'Verrouiller contre toute réinitialisation' : 'Lock against resets'}</span>
                </label>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    {isFr ? 'URL canonique principale' : 'Canonical URL'}
                  </label>
                  <input
                    type="url"
                    value={seoForm.canonicalUrl}
                    onChange={(e) => setSeoForm({ ...seoForm, canonicalUrl: e.target.value })}
                    placeholder="https://genuis-seo.com"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm font-mono text-slate-900 dark:text-white"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    {isFr ? 'Clé IndexNow' : 'IndexNow Key'}
                  </label>
                  <input
                    type="text"
                    value={seoForm.indexNowKey}
                    onChange={(e) => setSeoForm({ ...seoForm, indexNowKey: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm font-mono text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <label className="font-semibold text-slate-700 dark:text-slate-300">Meta Title</label>
                  <span className={`font-mono tabular-nums ${titleLen >= 30 && titleLen <= 65 ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400'}`}>
                    {titleLen} / 65 car. ({isFr ? 'recommandé Google : 30–65' : 'Google rec: 30–65'})
                  </span>
                </div>
                <input
                  type="text"
                  value={seoForm.metaTitle}
                  onChange={(e) => setSeoForm({ ...seoForm, metaTitle: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm text-slate-900 dark:text-white"
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <label className="font-semibold text-slate-700 dark:text-slate-300">Meta Description</label>
                  <span className={`font-mono tabular-nums ${descLen >= 110 && descLen <= 160 ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400'}`}>
                    {descLen} / 160 car. ({isFr ? 'recommandé Google : 110–160' : 'Google rec: 110–160'})
                  </span>
                </div>
                <textarea
                  rows={3}
                  value={seoForm.metaDescription}
                  onChange={(e) => setSeoForm({ ...seoForm, metaDescription: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm text-slate-900 dark:text-white"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  {isFr ? 'Mots-clés cibles (séparés par des virgules)' : 'Target keywords (comma-separated)'}
                </label>
                <input
                  type="text"
                  value={keywordsText}
                  onChange={(e) => setKeywordsText(e.target.value)}
                  placeholder="audit seo, seo technique, plugin wordpress seo, core web vitals"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm text-slate-900 dark:text-white"
                />
              </div>
            </section>

            <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/80 p-6 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-bold text-slate-950 dark:text-white">
                    {isFr ? 'Éditeur robots.txt en direct' : 'Live robots.txt Editor'}
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {isFr ? 'Servi dynamiquement avec ETag et suivi des robots explorateurs.' : 'Served dynamically with ETag and bot crawl logging.'}
                  </p>
                </div>
                <div className="flex items-center gap-3 text-xs font-semibold">
                  <a href="/robots.txt" target="_blank" rel="noreferrer" className="text-teal-600 dark:text-teal-400 hover:underline inline-flex items-center gap-1">
                    /robots.txt <ExternalLink className="w-3 h-3" />
                  </a>
                  <a href="/sitemap.xml" target="_blank" rel="noreferrer" className="text-teal-600 dark:text-teal-400 hover:underline inline-flex items-center gap-1">
                    /sitemap.xml <ExternalLink className="w-3 h-3" />
                  </a>
                </div>
              </div>

              <textarea
                rows={8}
                value={seoForm.robotsTxt}
                onChange={(e) => setSeoForm({ ...seoForm, robotsTxt: e.target.value })}
                className="w-full px-4 py-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-950 text-emerald-300 font-mono text-xs leading-relaxed"
              />

              {robotsValidation && (
                <div
                  className={`rounded-xl border px-4 py-3 text-xs space-y-1 ${
                    robotsValidation.valid
                      ? 'border-emerald-200 dark:border-emerald-800/60 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-200'
                      : 'border-amber-200 dark:border-amber-800/60 bg-amber-50 dark:bg-amber-950/30 text-amber-800 dark:text-amber-200'
                  }`}
                >
                  <div className="flex items-center gap-2 font-semibold">
                    {robotsValidation.valid ? (
                      <CheckCircle2 className="w-4 h-4" />
                    ) : (
                      <AlertTriangle className="w-4 h-4" />
                    )}
                    <span>
                      {robotsValidation.valid
                        ? isFr ? 'robots.txt valide · Sitemap référencé' : 'Valid robots.txt · Sitemap referenced'
                        : isFr ? 'Points d’attention détectés' : 'Warnings detected'}
                    </span>
                  </div>
                  {robotsValidation.warnings.map((w, i) => (
                    <p key={i} className="pl-6">• {w}</p>
                  ))}
                </div>
              )}

              <div className="flex justify-end pt-2">
                <button
                  type="submit"
                  disabled={savingSeo}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-500 text-white text-sm font-semibold transition-colors disabled:opacity-60"
                >
                  <Save className="w-4 h-4" />
                  <span>{savingSeo ? (isFr ? 'Enregistrement...' : 'Saving...') : isFr ? 'Enregistrer SEO & robots.txt' : 'Save SEO & robots.txt'}</span>
                </button>
              </div>
            </section>
          </form>
        )
      )}

      {/* Tab 3: Google Analytics & Search Console */}
      {activeTab === 'analytics' && (
        loading || !seoForm ? (
          <div className="h-64 rounded-2xl bg-slate-200/70 dark:bg-slate-800/40 animate-pulse" />
        ) : (
          <form onSubmit={handleSaveSeo} className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/80 p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-slate-950 dark:text-white">Google Analytics 4 (GA4)</h3>
                  <span className={`text-xs font-semibold ${connectors?.ga4?.connected ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-500'}`}>
                    {connectors?.ga4?.connected ? (isFr ? 'OAuth connecté' : 'OAuth connected') : (isFr ? 'Non connecté en OAuth' : 'Not OAuth connected')}
                  </span>
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    {isFr ? 'Measurement ID (injecté dans <head>)' : 'Measurement ID (injected in <head>)'}
                  </label>
                  <input
                    type="text"
                    value={seoForm.ga4MeasurementId}
                    onChange={(e) => setSeoForm({ ...seoForm, ga4MeasurementId: e.target.value })}
                    placeholder="G-XXXXXXXXXX"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm font-mono text-slate-900 dark:text-white"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    {isFr ? 'Property ID numérique GA4 (API Data)' : 'Numeric GA4 Property ID (Data API)'}
                  </label>
                  <input
                    type="text"
                    value={seoForm.ga4PropertyId}
                    onChange={(e) => setSeoForm({ ...seoForm, ga4PropertyId: e.target.value })}
                    placeholder="123456789"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm font-mono text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/80 p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-slate-950 dark:text-white">Google Search Console (GSC)</h3>
                  <span className={`text-xs font-semibold ${connectors?.gsc?.connected ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-500'}`}>
                    {connectors?.gsc?.connected ? (isFr ? 'OAuth connecté' : 'OAuth connected') : (isFr ? 'Non connecté en OAuth' : 'Not OAuth connected')}
                  </span>
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    {isFr ? 'Balise ou token de vérification google-site-verification' : 'google-site-verification token or meta tag'}
                  </label>
                  <input
                    type="text"
                    value={seoForm.gscVerificationToken}
                    onChange={(e) => setSeoForm({ ...seoForm, gscVerificationToken: e.target.value })}
                    placeholder="ex: AbCdEf123456..."
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm font-mono text-slate-900 dark:text-white"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    {isFr ? 'Propriété GSC (URL ou sc-domain:...)' : 'GSC property (URL or sc-domain:...)'}
                  </label>
                  <input
                    type="text"
                    value={seoForm.gscSiteUrl}
                    onChange={(e) => setSeoForm({ ...seoForm, gscSiteUrl: e.target.value })}
                    placeholder="https://genuis-seo.com/"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm font-mono text-slate-900 dark:text-white"
                  />
                </div>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 px-5 py-4">
              <p className="text-xs text-slate-600 dark:text-slate-300">
                {isFr
                  ? 'Le tag GA4 gtag.js est injecté uniquement lorsque l’ID respecte le format G-XXXXXXX. La balise de vérification Search Console est automatiquement servie dans le <head> HTML.'
                  : 'The GA4 gtag.js tag is injected only when the ID matches G-XXXXXXX. The Search Console verification meta tag is served automatically in the HTML <head>.'}
              </p>
              <button
                type="submit"
                disabled={savingSeo}
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-500 text-white text-sm font-semibold shrink-0 disabled:opacity-60"
              >
                <Save className="w-4 h-4" />
                <span>{savingSeo ? '...' : isFr ? 'Enregistrer Google' : 'Save Google settings'}</span>
              </button>
            </div>
          </form>
        )
      )}

      {/* Tab 4: Dynamic FAQs CRUD */}
      {activeTab === 'faqs' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form
            onSubmit={handleSaveFaq}
            className="lg:col-span-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/80 p-5 space-y-4 h-fit"
          >
            <h2 className="text-base font-bold text-slate-950 dark:text-white flex items-center gap-2">
              <Plus className="w-4 h-4 text-teal-600 dark:text-teal-400" />
              <span>
                {editingFaqId
                  ? isFr ? 'Modifier la FAQ' : 'Edit FAQ'
                  : isFr ? 'Ajouter une FAQ dynamique' : 'Add dynamic FAQ'}
              </span>
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {isFr
                ? 'Chaque FAQ publiée est synchronisée sur la page d’accueil et dans le JSON-LD FAQPage conforme Google.'
                : 'Every published FAQ is synced to the landing page and Google-compliant FAQPage JSON-LD.'}
            </p>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                {isFr ? 'Catégorie' : 'Category'}
              </label>
              <select
                value={faqCategory}
                onChange={(e) => setFaqCategory(e.target.value as PlatformFaqCategory)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm text-slate-900 dark:text-white"
              >
                {FAQ_CATEGORIES.map((c) => (
                  <option key={c.id} value={c.id}>{isFr ? c.labelFr : c.labelEn}</option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">Question (FR) *</label>
              <input
                required
                value={faqQFr}
                onChange={(e) => setFaqQFr(e.target.value)}
                className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm text-slate-900 dark:text-white"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">Réponse (FR) *</label>
              <textarea
                required
                rows={4}
                value={faqAFr}
                onChange={(e) => setFaqAFr(e.target.value)}
                className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm text-slate-900 dark:text-white"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">Question (EN)</label>
              <input
                value={faqQEn}
                onChange={(e) => setFaqQEn(e.target.value)}
                className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm text-slate-900 dark:text-white"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">Answer (EN)</label>
              <textarea
                rows={2}
                value={faqAEn}
                onChange={(e) => setFaqAEn(e.target.value)}
                className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm text-slate-900 dark:text-white"
              />
            </div>

            <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={faqPublished}
                onChange={(e) => setFaqPublished(e.target.checked)}
                className="rounded border-slate-300 text-teal-600 focus:ring-teal-500"
              />
              <span>{isFr ? 'Publiée sur le site public' : 'Published on public site'}</span>
            </label>

            <div className="flex items-center justify-end gap-2 pt-2">
              {editingFaqId && (
                <button
                  type="button"
                  onClick={resetFaqForm}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  {isFr ? 'Annuler' : 'Cancel'}
                </button>
              )}
              <button
                type="submit"
                disabled={savingFaq}
                className="px-5 py-2 rounded-xl bg-teal-600 hover:bg-teal-500 text-white text-xs font-semibold disabled:opacity-60"
              >
                {savingFaq ? '...' : editingFaqId ? (isFr ? 'Mettre à jour' : 'Update') : (isFr ? 'Ajouter la FAQ' : 'Add FAQ')}
              </button>
            </div>
          </form>

          <section className="lg:col-span-7 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/80 p-5 space-y-4">
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setFaqCategoryFilter('all')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${
                  faqCategoryFilter === 'all'
                    ? 'bg-slate-950 dark:bg-teal-600 text-white'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                {isFr ? 'Toutes' : 'All'} ({faqs.length})
              </button>
              {FAQ_CATEGORIES.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setFaqCategoryFilter(c.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${
                    faqCategoryFilter === c.id
                      ? 'bg-slate-950 dark:bg-teal-600 text-white'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  {isFr ? c.labelFr : c.labelEn}
                </button>
              ))}
            </div>

            <div className="space-y-2.5 max-h-[640px] overflow-y-auto pr-1">
              {filteredFaqs.map((item) => (
                <div
                  key={item.id}
                  className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/50 p-4 space-y-2"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                        {FAQ_CATEGORIES.find((c) => c.id === item.category)?.[isFr ? 'labelFr' : 'labelEn']} · {item.published ? (isFr ? 'Publiée' : 'Published') : (isFr ? 'Brouillon' : 'Draft')}
                        {item.source === 'war_room_keyword' ? ' · War Room' : ''}
                      </p>
                      <h3 className="text-sm font-bold text-slate-950 dark:text-white mt-0.5">{item.questionFr}</h3>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleToggleFaqPublish(item)}
                        className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-[11px] font-semibold text-slate-700 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-800"
                      >
                        {item.published ? (isFr ? 'Masquer' : 'Hide') : (isFr ? 'Publier' : 'Publish')}
                      </button>
                      <button
                        type="button"
                        onClick={() => startEditFaq(item)}
                        className="px-2.5 py-1 rounded-lg bg-slate-900 dark:bg-slate-800 text-white text-[11px] font-semibold"
                      >
                        {isFr ? 'Éditer' : 'Edit'}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteFaq(item.id)}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-rose-500"
                        aria-label="Supprimer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">{item.answerFr}</p>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      {/* Tab 5: Identity, Logo & Pages (launchers to existing full editors) */}
      {activeTab === 'identity' && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {[
            {
              title: isFr ? 'Identité & Logo' : 'Brand & Logo',
              desc: isFr
                ? 'Modifiez le nom de la marque, les logos clair/sombre, favicon, email de contact et coordonnées légales.'
                : 'Edit brand name, light/dark logos, favicon, contact email and legal address.',
              icon: Palette,
              action: onOpenIdentity,
            },
            {
              title: isFr ? 'Pages légales & À propos' : 'Legal & About Pages',
              desc: isFr
                ? 'Gérez les contenus publiés : À propos, Confidentialité & RGPD, Mentions légales et Conditions d’utilisation.'
                : 'Manage published pages: About, Privacy & GDPR, Legal Notice and Terms of Use.',
              icon: FileText,
              action: onOpenPages,
            },
            {
              title: isFr ? 'Paramètres généraux' : 'General Settings',
              desc: isFr
                ? 'Bandeau d’annonce global, comptes démo, maintenance, intégrations et réglages plateforme.'
                : 'Global announcement banner, demo accounts, maintenance mode and platform settings.',
              icon: Globe,
              action: onOpenSettings,
            },
          ].map((card) => {
            const Icon = card.icon;
            return (
              <button
                key={card.title}
                type="button"
                onClick={card.action}
                className="text-left rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/80 hover:border-teal-500 p-6 space-y-3 transition-colors"
              >
                <div className="w-10 h-10 rounded-xl bg-teal-50 dark:bg-teal-950/50 text-teal-600 dark:text-teal-400 flex items-center justify-center">
                  <Icon className="w-5 h-5" />
                </div>
                <h3 className="text-base font-bold text-slate-950 dark:text-white">{card.title}</h3>
                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">{card.desc}</p>
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-teal-600 dark:text-teal-400">
                  {isFr ? 'Ouvrir l’éditeur' : 'Open editor'} <ArrowRight className="w-3.5 h-3.5" />
                </span>
              </button>
            );
          })}
        </div>
      )}

      {/* Tab 6: Real System & SMTP Status */}
      {activeTab === 'system' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/80 p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-950 dark:text-white flex items-center gap-2">
                <Mail className="w-4 h-4 text-teal-600 dark:text-teal-400" />
                <span>{isFr ? 'Envoi d’emails (SMTP / OTP)' : 'Email Delivery (SMTP / OTP)'}</span>
              </h3>
              <span className={`text-xs font-semibold ${smtpStatus?.configured ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400'}`}>
                {smtpStatus?.configured ? (isFr ? 'Configuré' : 'Configured') : (isFr ? 'Non configuré' : 'Not configured')}
              </span>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-300">
              {smtpStatus?.provider ? `Fournisseur : ${smtpStatus.provider}` : isFr ? 'Définissez vos variables SMTP côté serveur pour activer les emails transactionnels et OTP.' : 'Set server-side SMTP env vars to enable transactional emails and OTP.'}
              {smtpStatus?.fromEmail ? ` · Expéditeur : ${smtpStatus.fromEmail}` : ''}
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/80 p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-950 dark:text-white flex items-center gap-2">
                <RefreshCw className="w-4 h-4 text-teal-600 dark:text-teal-400" />
                <span>{isFr ? 'Analyse comportementale IA (Gemini)' : 'AI Behavioral Analysis (Gemini)'}</span>
              </h3>
              <span className={`text-xs font-semibold ${geminiConfigured ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400'}`}>
                {geminiConfigured ? (isFr ? 'Clé active' : 'Key active') : (isFr ? 'Clé manquante' : 'Key missing')}
              </span>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-300">
              {geminiConfigured
                ? isFr ? 'Disponible dans la War Room pour analyser les parcours visiteurs réels à la demande.' : 'Available in the War Room to analyze real visitor journeys on demand.'
                : isFr ? 'Ajoutez GEMINI_API_KEY côté serveur pour activer l’analyse IA comportementale.' : 'Add server-side GEMINI_API_KEY to enable AI behavioral analysis.'}
            </p>
          </div>
        </div>
      )}
    </div>
  );
};
