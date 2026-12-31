import React, { useCallback, useEffect, useState } from 'react';
import { generateQrDataUrl } from '../../lib/qrCode';
import {
  Activity,
  Check,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  FileCode2,
  Globe,
  Inbox,
  Lock,
  MailCheck,
  QrCode,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Wand2,
} from 'lucide-react';
import type {
  Lang,
  SiteHealthReport,
  SiteLeadRecord,
  SiteRecord,
  SiteToolkitConfig,
  SiteToolkitLinks,
  SiteUxTelemetrySummary,
} from '../../../shared/types';
import { api } from '../../lib/api';

interface SiteToolkitViewProps {
  lang: Lang;
  site?: SiteRecord;
  onRefresh?: () => void;
}

type ToolkitTab = 'pages' | 'health' | 'leads' | 'widgets';

export const SiteToolkitView: React.FC<SiteToolkitViewProps> = ({ lang, site, onRefresh }) => {
  const isFr = lang === 'fr';
  const [tab, setTab] = useState<ToolkitTab>('pages');
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [checkingHealth, setCheckingHealth] = useState(false);
  const [pushingWp, setPushingWp] = useState(false);

  const [toolkit, setToolkit] = useState<SiteToolkitConfig | null>(null);
  const [links, setLinks] = useState<SiteToolkitLinks | null>(null);
  const [robotsTxt, setRobotsTxt] = useState('');
  const [health, setHealth] = useState<SiteHealthReport | null>(null);
  const [leads, setLeads] = useState<SiteLeadRecord[]>([]);
  const [ux, setUx] = useState<SiteUxTelemetrySummary | null>(null);
  const [trackingSnippet, setTrackingSnippet] = useState('');
  const [qrDataUrl, setQrDataUrl] = useState('');

  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [leadFilter, setLeadFilter] = useState<'all' | 'new' | 'replied' | 'archived'>('all');

  // Form states aligned with toolkit and dynamic site URL
  const [customUrlsText, setCustomUrlsText] = useState('');
  const [siteUrlInput, setSiteUrlInput] = useState(site?.siteUrl || '');
  const [linkMode, setLinkMode] = useState<'site' | 'hosted'>('site');

  const loadToolkit = useCallback(async (targetSiteId: string) => {
    setLoading(true);
    setNotice(null);
    try {
      const res = await api.getSiteToolkit(targetSiteId);
      setToolkit(res.toolkit);
      setLinks(res.links);
      setRobotsTxt(res.robotsTxtPreview || '');
      setHealth(res.health);
      setLeads(res.leads || []);
      setUx(res.ux || null);
      setTrackingSnippet(res.trackingSnippet || '');
      setCustomUrlsText((res.toolkit.customSitemapUrls || []).join('\n'));
      setSiteUrlInput(res.site?.siteUrl || site?.siteUrl || '');
      setLinkMode(res.toolkit.preferredLinkMode || (res.site?.siteUrl ? 'site' : 'hosted'));
    } catch (err) {
      setNotice({
        kind: 'err',
        text: err instanceof Error ? err.message : isFr ? 'Impossible de charger le Kit Web.' : 'Failed to load Web Kit.',
      });
    } finally {
      setLoading(false);
    }
  }, [isFr, site?.siteUrl]);

  useEffect(() => {
    if (!site?.id) {
      setToolkit(null);
      setLinks(null);
      setHealth(null);
      setLeads([]);
      return;
    }
    void loadToolkit(site.id);
  }, [site?.id, loadToolkit]);

  useEffect(() => {
    const targetUrl = linkMode === 'site' && links?.siteUrls?.bio ? links.siteUrls.bio : links?.bioUrl;
    if (!targetUrl) {
      setQrDataUrl('');
      return;
    }
    try {
      const url = generateQrDataUrl(targetUrl, { margin: 1, darkColor: '#0f172a', lightColor: '#ffffff' });
      setQrDataUrl(url);
    } catch {
      setQrDataUrl('');
    }
  }, [links?.bioUrl, links?.siteUrls?.bio, linkMode]);

  const handleCopy = async (id: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(id);
      window.setTimeout(() => setCopiedKey(null), 1600);
    } catch {
      // Clipboard blocked
    }
  };

  const handleToggleLinkMode = async (mode: 'site' | 'hosted') => {
    setLinkMode(mode);
    if (!site || !toolkit) return;
    try {
      const res = await api.updateSiteToolkit(site.id, { preferredLinkMode: mode });
      setToolkit(res.toolkit);
      setLinks(res.links);
    } catch {
      // Keep optimistic mode
    }
  };

  const handleSaveToolkit = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!site || !toolkit) return;
    setSaving(true);
    setNotice(null);
    try {
      const parsedUrls = customUrlsText
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter(Boolean)
        .slice(0, 120);
      const res = await api.updateSiteToolkit(site.id, {
        siteUrl: siteUrlInput.trim() || undefined,
        preferredLinkMode: linkMode,
        companyName: toolkit.companyName,
        legalRepresentative: toolkit.legalRepresentative,
        contactEmail: toolkit.contactEmail,
        phone: toolkit.phone,
        whatsapp: toolkit.whatsapp,
        address: toolkit.address,
        countryCode: toolkit.countryCode,
        language: toolkit.language,
        bioTagline: toolkit.bioTagline,
        autoLegalEnabled: toolkit.autoLegalEnabled,
        autoPrivacyEnabled: toolkit.autoPrivacyEnabled,
        autoContactEnabled: toolkit.autoContactEnabled,
        autoSitemapEnabled: toolkit.autoSitemapEnabled,
        autoBioEnabled: toolkit.autoBioEnabled,
        autoStatusEnabled: toolkit.autoStatusEnabled,
        customSitemapUrls: parsedUrls,
        widgets: toolkit.widgets,
      });
      setToolkit(res.toolkit);
      setLinks(res.links);
      setRobotsTxt(res.robotsTxtPreview || '');
      setNotice({
        kind: 'ok',
        text: isFr
          ? 'Domaine, sitemap XML, pages automatiques et widgets mis à jour en direct.'
          : 'Domain, XML sitemap, auto pages, and widgets updated live.',
      });
      onRefresh?.();
    } catch (err) {
      setNotice({
        kind: 'err',
        text: err instanceof Error ? err.message : isFr ? 'Erreur lors de la sauvegarde.' : 'Save failed.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleRunHealthCheck = async () => {
    if (!site) return;
    setCheckingHealth(true);
    setNotice(null);
    try {
      const res = await api.runSiteHealthCheck(site.id);
      setHealth(res.report);
      if (res.toolkit) setToolkit(res.toolkit);
      setNotice({
        kind: 'ok',
        text: isFr ? 'Contrôle Uptime, SSL, DNS & E-mail terminé.' : 'Uptime, SSL, DNS & Email check complete.',
      });
    } catch (err) {
      setNotice({
        kind: 'err',
        text: err instanceof Error ? err.message : isFr ? 'Contrôle impossible.' : 'Health check failed.',
      });
    } finally {
      setCheckingHealth(false);
    }
  };

  const handlePushWordPress = async () => {
    if (!site) return;
    setPushingWp(true);
    setNotice(null);
    try {
      const res = await api.pushWordPressAutoPages(site.id);
      setNotice({
        kind: res.syncStatus === 'failed' ? 'err' : 'ok',
        text: res.detail,
      });
    } catch (err) {
      setNotice({
        kind: 'err',
        text: err instanceof Error ? err.message : isFr ? 'Envoi WordPress impossible.' : 'WordPress push failed.',
      });
    } finally {
      setPushingWp(false);
    }
  };

  const handleLeadStatus = async (leadId: string, status: 'new' | 'replied' | 'archived') => {
    if (!site) return;
    try {
      const res = await api.updateSiteLeadStatus(site.id, leadId, status);
      setLeads(res.leads || []);
    } catch {
      // ignore transient error
    }
  };

  if (!site) {
    return (
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1320] p-8 text-center text-sm text-slate-600 dark:text-slate-400">
        {isFr
          ? 'Ajoutez ou sélectionnez d’abord un site web pour obtenir instantanément ses pages légales, Contact, Sitemap et widgets.'
          : 'Add or select a website first to instantly generate its Legal, Contact, Sitemap, and widgets.'}
      </div>
    );
  }

  const newLeadsCount = leads.filter((l) => l.status === 'new').length;
  const visibleLeads = leadFilter === 'all' ? leads : leads.filter((l) => l.status === leadFilter);

  const isSiteMode = linkMode === 'site' && Boolean(links?.siteUrls);

  const pageRows: Array<{
    id: string;
    enabledKey: keyof Pick<
      SiteToolkitConfig,
      'autoContactEnabled' | 'autoLegalEnabled' | 'autoPrivacyEnabled' | 'autoSitemapEnabled' | 'autoBioEnabled' | 'autoStatusEnabled'
    >;
    title: string;
    desc: string;
    url: string;
    siteUrl: string;
    hostedUrl: string;
  }> = links && toolkit
    ? [
        {
          id: 'contact',
          enabledKey: 'autoContactEnabled',
          title: isFr ? 'Page Contact & Devis' : 'Contact & Quote Page',
          desc: isFr
            ? 'Formulaire interactif anti-spam + bouton WhatsApp relié à votre boîte Messages.'
            : 'Interactive anti-spam form + WhatsApp link routed directly to your Leads inbox.',
          url: isSiteMode && links.siteUrls ? links.siteUrls.contact : links.hostedUrls?.contact || links.contactUrl,
          siteUrl: links.siteUrls?.contact || '',
          hostedUrl: links.hostedUrls?.contact || links.contactUrl,
        },
        {
          id: 'legal',
          enabledKey: 'autoLegalEnabled',
          title: isFr ? 'Page Mentions légales' : 'Legal Notice Page',
          desc: isFr
            ? 'Mentions obligatoires générées automatiquement à partir des infos de votre site.'
            : 'Mandatory publisher & copyright notice generated from your site details.',
          url: isSiteMode && links.siteUrls ? links.siteUrls.legal : links.hostedUrls?.legal || links.legalUrl,
          siteUrl: links.siteUrls?.legal || '',
          hostedUrl: links.hostedUrls?.legal || links.legalUrl,
        },
        {
          id: 'privacy',
          enabledKey: 'autoPrivacyEnabled',
          title: isFr ? 'Confidentialité & Cookies' : 'Privacy & Cookies Policy',
          desc: isFr
            ? 'Conforme RGPD, liste automatiquement les traceurs détectés sur votre site.'
            : 'GDPR-ready privacy notice listing active technologies detected on your site.',
          url: isSiteMode && links.siteUrls ? links.siteUrls.privacy : links.hostedUrls?.privacy || links.privacyUrl,
          siteUrl: links.siteUrls?.privacy || '',
          hostedUrl: links.hostedUrls?.privacy || links.privacyUrl,
        },
        {
          id: 'sitemap',
          enabledKey: 'autoSitemapEnabled',
          title: 'Sitemap XML Universel',
          desc: isFr
            ? 'Plan XML dynamique indexant toutes les pages de votre domaine pour Google Search Console et Bing.'
            : 'Dynamic XML sitemap indexing all pages under your domain for Google Search Console & Bing.',
          url: isSiteMode && links.siteUrls ? links.siteUrls.sitemap : links.hostedUrls?.sitemap || links.sitemapUrl,
          siteUrl: links.siteUrls?.sitemap || '',
          hostedUrl: links.hostedUrls?.sitemap || links.sitemapUrl,
        },
        {
          id: 'bio',
          enabledKey: 'autoBioEnabled',
          title: isFr ? 'Carte Liens (Link-in-Bio)' : 'Link-in-Bio Card',
          desc: isFr
            ? 'Mini-page mobile pour Instagram, TikTok, WhatsApp Business + QR Code scannable.'
            : 'Mobile bio link hub for Instagram, TikTok, WhatsApp Business + scannable QR.',
          url: isSiteMode && links.siteUrls ? links.siteUrls.bio : links.hostedUrls?.bio || links.bioUrl,
          siteUrl: links.siteUrls?.bio || '',
          hostedUrl: links.hostedUrls?.bio || links.bioUrl,
        },
        {
          id: 'status',
          enabledKey: 'autoStatusEnabled',
          title: isFr ? 'Page Statut en direct' : 'Live Status Page',
          desc: isFr
            ? 'Affiche à vos clients la disponibilité et la sécurité SSL en temps réel.'
            : 'Public trust page showing real-time uptime, SSL, and email protection.',
          url: isSiteMode && links.siteOrigin ? `${links.siteOrigin}/status` : (links.hostedUrls?.status || links.statusUrl),
          siteUrl: links.siteOrigin ? `${links.siteOrigin}/status` : '',
          hostedUrl: links.hostedUrls?.status || links.statusUrl,
        },
      ]
    : [];

  return (
    <div className="space-y-6">
      {/* Header */}
      <section className="rounded-2xl border border-slate-200/90 dark:border-slate-800/90 bg-white dark:bg-[#0D1320] p-5 sm:p-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1 min-w-0">
            <div className="flex items-center gap-2 text-xs font-medium text-teal-600 dark:text-teal-400">
              <Sparkles className="w-4 h-4 shrink-0" />
              <span>{isFr ? 'Prêt à l’emploi · Aucun code requis' : 'Ready to use · Zero code required'}</span>
            </div>
            <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-slate-900 dark:text-white truncate">
              {isFr ? `Kit Web & Pages Auto — ${site.siteName}` : `Web Kit & Auto Pages — ${site.siteName}`}
            </h1>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400">
              {isFr
                ? 'Vos pages Contact, Mentions légales, Confidentialité et Sitemap XML sont générées automatiquement. Copiez simplement les liens ou poussez-les sur WordPress en 1 clic.'
                : 'Your Contact, Legal Notice, Privacy Policy, and XML Sitemap are generated automatically. Simply copy the links or publish to WordPress in 1 click.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={handlePushWordPress}
              disabled={pushingWp}
              className="inline-flex items-center gap-2 min-h-[40px] px-4 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-800 dark:text-slate-100 hover:border-teal-500 disabled:opacity-60 transition-colors"
            >
              <Wand2 className={`w-4 h-4 text-teal-600 ${pushingWp ? 'animate-spin' : ''}`} />
              <span>
                {pushingWp
                  ? isFr ? 'Création WordPress…' : 'Creating WP pages…'
                  : isFr ? 'Créer dans WordPress (1 clic)' : 'Create in WordPress (1 click)'}
              </span>
            </button>
            <button
              type="button"
              onClick={() => void loadToolkit(site.id)}
              disabled={loading}
              className="inline-flex items-center gap-2 min-h-[40px] px-3.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-medium disabled:opacity-60 transition-colors"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>{isFr ? 'Actualiser' : 'Refresh'}</span>
            </button>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="mt-5 pt-4 border-t border-slate-100 dark:border-slate-800 flex items-center gap-2 overflow-x-auto">
          {(
            [
              { id: 'pages' as const, label: isFr ? 'Pages & Sitemap Auto' : 'Auto Pages & Sitemap', icon: Globe },
              { id: 'health' as const, label: isFr ? 'Sentinelle Santé & E-mail' : 'Health & Email Sentinel', icon: Activity },
              {
                id: 'leads' as const,
                label: isFr ? `Messages & Leads (${newLeadsCount})` : `Messages & Leads (${newLeadsCount})`,
                icon: Inbox,
              },
              { id: 'widgets' as const, label: isFr ? 'Widgets 1-Clic' : '1-Click Widgets', icon: SlidersHorizontal },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-medium whitespace-nowrap transition-colors ${
                  active
                    ? 'bg-slate-900 dark:bg-teal-600 text-white'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span className="tabular-nums">{item.label}</span>
              </button>
            );
          })}
        </div>
      </section>

      {notice && (
        <div
          role="status"
          className={`rounded-xl border px-4 py-3 text-xs font-medium flex items-center gap-2 ${
            notice.kind === 'ok'
              ? 'border-emerald-200 dark:border-emerald-800/70 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-200'
              : 'border-rose-200 dark:border-rose-800/70 bg-rose-50 dark:bg-rose-950/30 text-rose-800 dark:text-rose-200'
          }`}
        >
          {notice.kind === 'ok' ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <ShieldAlert className="w-4 h-4 shrink-0" />}
          <span>{notice.text}</span>
        </div>
      )}

      {/* TAB 1: AUTO PAGES & SITEMAP */}
      {tab === 'pages' && toolkit && links && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          {/* Left: 6 Instant Ready Links */}
          <div className="xl:col-span-7 space-y-4">
            <section className="rounded-2xl border border-slate-200/90 dark:border-slate-800/90 bg-white dark:bg-[#0D1320] p-5 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
                <div>
                  <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                    {isFr ? '1. Vos liens prêts à partager' : '1. Ready-to-use live URLs'}
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    {isFr
                      ? 'Générés automatiquement selon l’adresse de votre site ou hébergés sans configuration.'
                      : 'Dynamically generated from your site URL or hosted zero-config.'}
                  </p>
                </div>

                {/* Mode Selector */}
                <div className="inline-flex items-center p-0.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-900 text-xs shrink-0">
                  <button
                    type="button"
                    onClick={() => void handleToggleLinkMode('site')}
                    className={`px-3 py-1.5 rounded-lg font-medium transition-colors ${
                      linkMode === 'site'
                        ? 'bg-white dark:bg-slate-800 text-teal-600 dark:text-teal-400 shadow-xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    {isFr ? 'Mon Domaine' : 'My Domain'}
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleToggleLinkMode('hosted')}
                    className={`px-3 py-1.5 rounded-lg font-medium transition-colors ${
                      linkMode === 'hosted'
                        ? 'bg-white dark:bg-slate-800 text-teal-600 dark:text-teal-400 shadow-xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    {isFr ? 'Hébergé Genuis' : 'Genuis Hosted'}
                  </button>
                </div>
              </div>

              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {pageRows.map((row) => {
                  const enabled = Boolean(toolkit[row.enabledKey]);
                  return (
                    <div key={row.id} className="py-3.5 first:pt-1 last:pb-1 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="min-w-0 space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <label className="inline-flex items-center gap-2 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={enabled}
                              onChange={(e) =>
                                setToolkit((prev) => (prev ? { ...prev, [row.enabledKey]: e.target.checked } : prev))
                              }
                              className="rounded border-slate-300 dark:border-slate-700 text-teal-600 focus:ring-teal-500"
                            />
                            <span className="text-sm font-semibold text-slate-900 dark:text-white">{row.title}</span>
                          </label>
                          {row.id !== 'status' && (
                            <span
                              className={`px-1.5 py-0.5 rounded text-[10px] font-semibold border ${
                                isSiteMode
                                  ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                                  : 'bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-800'
                              }`}
                            >
                              {isSiteMode ? (isFr ? 'Votre domaine' : 'Your domain') : isFr ? 'Hébergé 0 config' : 'Hosted'}
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-slate-600 dark:text-slate-400">{row.desc}</p>
                        <p className="text-[11px] font-mono text-teal-700 dark:text-teal-400 truncate">{row.url}</p>

                        {/* Dual URL Helper */}
                        {isSiteMode && row.hostedUrl && row.hostedUrl !== row.url && (
                          <div className="flex items-center gap-1.5 text-[10px] text-slate-500 dark:text-slate-400">
                            <span>{isFr ? 'Miroir hébergé direct :' : 'Direct hosted mirror:'}</span>
                            <button
                              type="button"
                              onClick={() => void handleCopy(`${row.id}-alt`, row.hostedUrl)}
                              className="font-mono text-teal-700 dark:text-teal-400 hover:underline"
                            >
                              {copiedKey === `${row.id}-alt` ? (isFr ? 'Copié !' : 'Copied!') : isFr ? 'Copier l’URL hébergée' : 'Copy hosted URL'}
                            </button>
                          </div>
                        )}
                        {!isSiteMode && row.siteUrl && (
                          <div className="flex items-center gap-1.5 text-[10px] text-slate-500 dark:text-slate-400">
                            <span>{isFr ? 'Cible sur votre domaine :' : 'Target on your domain:'}</span>
                            <button
                              type="button"
                              onClick={() => void handleCopy(`${row.id}-site`, row.siteUrl)}
                              className="font-mono text-teal-700 dark:text-teal-400 hover:underline"
                            >
                              {copiedKey === `${row.id}-site` ? (isFr ? 'Copié !' : 'Copied!') : isFr ? 'Copier l’adresse domaine' : 'Copy domain URL'}
                            </button>
                          </div>
                        )}
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => void handleCopy(row.id, row.url)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-teal-500"
                        >
                          {copiedKey === row.id ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                          <span>{copiedKey === row.id ? (isFr ? 'Copié' : 'Copied') : isFr ? 'Copier' : 'Copy'}</span>
                        </button>
                        <a
                          href={row.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-medium ${
                            enabled
                              ? 'bg-slate-900 dark:bg-slate-800 text-white hover:bg-teal-600'
                              : 'bg-slate-100 dark:bg-slate-900 text-slate-400 pointer-events-none'
                          }`}
                        >
                          <span>{isFr ? 'Ouvrir' : 'Open'}</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>

            {/* Bio QR Code & robots.txt quick helper */}
            <section className="rounded-2xl border border-slate-200/90 dark:border-slate-800/90 bg-white dark:bg-[#0D1320] p-5 grid grid-cols-1 sm:grid-cols-2 gap-5 items-center">
              <div className="flex items-center gap-4">
                <div className="w-24 h-24 rounded-xl border border-slate-200 dark:border-slate-700 bg-white p-1.5 shrink-0 flex items-center justify-center">
                  {qrDataUrl ? (
                    <img src={qrDataUrl} alt="QR Code" className="w-full h-full object-contain" />
                  ) : (
                    <QrCode className="w-8 h-8 text-slate-400" />
                  )}
                </div>
                <div className="space-y-2 min-w-0">
                  <p className="text-sm font-semibold text-slate-900 dark:text-white">
                    {isFr ? 'QR Code Carte & Contact' : 'QR Code Card & Contact'}
                  </p>
                  <p className="text-xs text-slate-600 dark:text-slate-400">
                    {isFr ? 'À imprimer sur flyers, cartes ou comptoir.' : 'Print on flyers, cards, or counter.'}
                  </p>
                  {qrDataUrl && (
                    <a
                      href={qrDataUrl}
                      download={`qr-${toolkit.publicSlug}.svg`}
                      className="inline-flex items-center gap-1.5 text-xs font-medium text-teal-600 dark:text-teal-400 hover:underline"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>{isFr ? 'Télécharger le QR' : 'Download QR'}</span>
                    </a>
                  )}
                </div>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                    <FileCode2 className="w-4 h-4 text-teal-600" />
                    robots.txt prêt à copier
                  </span>
                  <button
                    type="button"
                    onClick={() => void handleCopy('robots', robotsTxt)}
                    className="text-xs font-medium text-teal-600 dark:text-teal-400 hover:underline"
                  >
                    {copiedKey === 'robots' ? (isFr ? 'Copié' : 'Copied') : isFr ? 'Copier' : 'Copy'}
                  </button>
                </div>
                <pre className="rounded-xl bg-slate-950 text-teal-300 p-3 text-[11px] font-mono overflow-x-auto leading-relaxed">
                  {robotsTxt || 'User-agent: *\nAllow: /'}
                </pre>
              </div>
            </section>
          </div>

          {/* Right: 10-second Personalization & Custom Sitemap URLs */}
          <form
            onSubmit={handleSaveToolkit}
            className="xl:col-span-5 rounded-2xl border border-slate-200/90 dark:border-slate-800/90 bg-white dark:bg-[#0D1320] p-5 space-y-4"
          >
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                {isFr ? '2. Personnaliser en 10 secondes' : '2. Customize in 10 seconds'}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {isFr
                  ? 'Toutes vos pages hébergées (et WordPress) se mettent à jour automatiquement.'
                  : 'All hosted pages (and WordPress) update automatically from these fields.'}
              </p>
            </div>

            <div className="rounded-xl border border-teal-200/80 dark:border-teal-800/60 bg-teal-50/60 dark:bg-teal-950/20 p-3 space-y-1.5">
              <label className="block space-y-1 text-xs">
                <span className="font-semibold text-teal-950 dark:text-teal-200">
                  {isFr ? 'Adresse URL principale de votre site (Domaine)' : 'Primary Website URL (Domain)'}
                </span>
                <input
                  type="url"
                  value={siteUrlInput}
                  onChange={(e) => setSiteUrlInput(e.target.value)}
                  placeholder="https://mon-domaine.com"
                  className="w-full px-3 py-2 rounded-xl border border-teal-300 dark:border-teal-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white font-mono text-xs"
                />
              </label>
              <p className="text-[11px] text-teal-800 dark:text-teal-300">
                {isFr
                  ? 'Si votre site est hébergé sous un nouveau domaine, modifiez l’adresse ici : le sitemap XML et tous les liens s’actualisent immédiatement.'
                  : 'If your site moves to a new domain, update it here: the XML sitemap and all page links update immediately.'}
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <label className="space-y-1">
                <span className="font-medium text-slate-700 dark:text-slate-300">{isFr ? 'Entreprise / Site' : 'Business / Site'}</span>
                <input
                  type="text"
                  value={toolkit.companyName}
                  onChange={(e) => setToolkit({ ...toolkit, companyName: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-white"
                />
              </label>
              <label className="space-y-1">
                <span className="font-medium text-slate-700 dark:text-slate-300">{isFr ? 'Responsable légal' : 'Legal contact'}</span>
                <input
                  type="text"
                  value={toolkit.legalRepresentative}
                  onChange={(e) => setToolkit({ ...toolkit, legalRepresentative: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-white"
                />
              </label>
              <label className="space-y-1">
                <span className="font-medium text-slate-700 dark:text-slate-300">{isFr ? 'E-mail de contact' : 'Contact email'}</span>
                <input
                  type="email"
                  value={toolkit.contactEmail}
                  onChange={(e) => setToolkit({ ...toolkit, contactEmail: e.target.value })}
                  placeholder="contact@exemple.com"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-white"
                />
              </label>
              <label className="space-y-1">
                <span className="font-medium text-slate-700 dark:text-slate-300">WhatsApp</span>
                <input
                  type="text"
                  value={toolkit.whatsapp}
                  onChange={(e) => setToolkit({ ...toolkit, whatsapp: e.target.value })}
                  placeholder="+229..."
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-white"
                />
              </label>
              <label className="space-y-1">
                <span className="font-medium text-slate-700 dark:text-slate-300">{isFr ? 'Téléphone' : 'Phone'}</span>
                <input
                  type="text"
                  value={toolkit.phone}
                  onChange={(e) => setToolkit({ ...toolkit, phone: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-white"
                />
              </label>
              <label className="space-y-1">
                <span className="font-medium text-slate-700 dark:text-slate-300">{isFr ? 'Langue des pages' : 'Pages language'}</span>
                <select
                  value={toolkit.language}
                  onChange={(e) => setToolkit({ ...toolkit, language: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-white"
                >
                  <option value="fr">Français</option>
                  <option value="en">English</option>
                </select>
              </label>
            </div>

            <label className="block space-y-1 text-xs">
              <span className="font-medium text-slate-700 dark:text-slate-300">{isFr ? 'Adresse postale / Ville' : 'Address / City'}</span>
              <input
                type="text"
                value={toolkit.address}
                onChange={(e) => setToolkit({ ...toolkit, address: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-white"
              />
            </label>

            <label className="block space-y-1 text-xs">
              <span className="font-medium text-slate-700 dark:text-slate-300">
                {isFr ? 'Slogan Carte Bio' : 'Bio Card Tagline'}
              </span>
              <input
                type="text"
                value={toolkit.bioTagline}
                onChange={(e) => setToolkit({ ...toolkit, bioTagline: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-white"
              />
            </label>

            <label className="block space-y-1 text-xs">
              <span className="font-medium text-slate-700 dark:text-slate-300">
                {isFr ? 'URLs supplémentaires dans le Sitemap XML (1 par ligne)' : 'Extra URLs for XML Sitemap (1 per line)'}
              </span>
              <textarea
                rows={4}
                value={customUrlsText}
                onChange={(e) => setCustomUrlsText(e.target.value)}
                placeholder="/services&#10;/tarifs&#10;/a-propos"
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-white font-mono text-[11px]"
              />
            </label>

            <button
              type="submit"
              disabled={saving}
              className="w-full min-h-[42px] rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold disabled:opacity-60 transition-colors"
            >
              {saving
                ? isFr ? 'Enregistrement…' : 'Saving…'
                : isFr ? 'Enregistrer & Mettre à jour mes pages' : 'Save & Update Auto Pages'}
            </button>
          </form>
        </div>
      )}

      {/* TAB 2: HEALTH, SSL, EMAIL SPF/DMARC & UX TELEMETRY */}
      {tab === 'health' && (
        <div className="space-y-5">
          <section className="rounded-2xl border border-slate-200/90 dark:border-slate-800/90 bg-white dark:bg-[#0D1320] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                {isFr ? 'Sentinelle Temps Réel : Disponibilité, Certificat SSL & Anti-Spam E-mail' : 'Real-Time Sentinel: Uptime, SSL & Email Deliverability'}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {health?.checkedAt
                  ? `${isFr ? 'Dernier contrôle :' : 'Last check:'} ${health.checkedAt.replace('T', ' ').slice(0, 16)}`
                  : isFr
                    ? 'Lancez un contrôle instantané pour tester HTTP, SSL, MX/SPF/DMARC et vos en-têtes.'
                    : 'Run an instant check to test HTTP, SSL, MX/SPF/DMARC, and security headers.'}
              </p>
            </div>
            <button
              type="button"
              onClick={handleRunHealthCheck}
              disabled={checkingHealth}
              className="inline-flex items-center justify-center gap-2 min-h-[42px] px-4 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold disabled:opacity-60 shrink-0"
            >
              <RefreshCw className={`w-4 h-4 ${checkingHealth ? 'animate-spin' : ''}`} />
              <span>{checkingHealth ? (isFr ? 'Vérification…' : 'Checking…') : isFr ? 'Vérifier maintenant' : 'Check Now'}</span>
            </button>
          </section>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="rounded-2xl border border-slate-200/90 dark:border-slate-800/90 bg-white dark:bg-[#0D1320] p-4 space-y-1.5">
              <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                <span>{isFr ? 'Disponibilité HTTP' : 'HTTP Uptime'}</span>
                <Globe className="w-4 h-4 text-teal-600" />
              </div>
              <p className="text-xl font-semibold tabular-nums text-slate-900 dark:text-white">
                {health ? (health.isOnline ? `OK · ${health.responseMs ?? '—'} ms` : `HTTP ${health.httpStatus ?? 'ERR'}`) : '—'}
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">{health?.uptimeNote || (isFr ? 'En attente de test' : 'Pending check')}</p>
            </div>

            <div className="rounded-2xl border border-slate-200/90 dark:border-slate-800/90 bg-white dark:bg-[#0D1320] p-4 space-y-1.5">
              <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                <span>{isFr ? 'Certificat SSL / HTTPS' : 'SSL Certificate'}</span>
                <Lock className="w-4 h-4 text-emerald-600" />
              </div>
              <p className="text-xl font-semibold tabular-nums text-slate-900 dark:text-white">
                {health ? (health.sslValid ? `${health.sslDaysRemaining ?? '—'} j` : isFr ? 'À réparer' : 'Action needed') : '—'}
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                {health?.sslIssuer ? `${health.sslIssuer}` : isFr ? 'Expiration SSL' : 'SSL expiry'}
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200/90 dark:border-slate-800/90 bg-white dark:bg-[#0D1320] p-4 space-y-1.5">
              <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                <span>{isFr ? 'E-mail Pro (MX / SPF / DMARC)' : 'Email Auth'}</span>
                <MailCheck className="w-4 h-4 text-indigo-600" />
              </div>
              <p className="text-xl font-semibold tabular-nums text-slate-900 dark:text-white">
                {health
                  ? `${[health.emailMxOk, health.emailSpfOk, health.emailDmarcOk].filter(Boolean).length}/3 OK`
                  : '—'}
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {health
                  ? `MX ${health.emailMxOk ? '✓' : '✕'} · SPF ${health.emailSpfOk ? '✓' : '✕'} · DMARC ${health.emailDmarcOk ? '✓' : '✕'}`
                  : isFr ? 'Évite le dossier Spam' : 'Prevents Spam placement'}
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200/90 dark:border-slate-800/90 bg-white dark:bg-[#0D1320] p-4 space-y-1.5">
              <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                <span>{isFr ? 'Frictions UX (/t.js)' : 'UX Signals'}</span>
                <ShieldCheck className="w-4 h-4 text-amber-600" />
              </div>
              <p className="text-xl font-semibold tabular-nums text-slate-900 dark:text-white">
                {ux ? `${ux.rageClicksCount} / ${ux.jsErrorsCount}` : '0 / 0'}
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {isFr ? 'Clics rageurs / Erreurs JS' : 'Rage clicks / JS errors'}
              </p>
            </div>
          </div>

          {health && health.issues.length > 0 && (
            <section className="rounded-2xl border border-slate-200/90 dark:border-slate-800/90 bg-white dark:bg-[#0D1320] p-5 space-y-3">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                {isFr ? 'Diagnostic clair & Actions recommandées' : 'Clear Diagnostic & Fix Guide'}
              </h3>
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {health.issues.map((issue) => (
                  <div key={issue.code} className="py-3 first:pt-1 last:pb-1 space-y-1">
                    <div className="flex items-center gap-2">
                      <span
                        className={`w-2 h-2 rounded-full ${
                          issue.severity === 'critical'
                            ? 'bg-rose-500'
                            : issue.severity === 'warning'
                              ? 'bg-amber-500'
                              : 'bg-emerald-500'
                        }`}
                      />
                      <span className="text-xs font-semibold text-slate-900 dark:text-white">{issue.title}</span>
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-400 pl-4">{issue.fixAdvice}</p>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      )}

      {/* TAB 3: MINI-CRM LEADS */}
      {tab === 'leads' && (
        <section className="rounded-2xl border border-slate-200/90 dark:border-slate-800/90 bg-white dark:bg-[#0D1320] p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                {isFr ? 'Boîte de réception Contacts & Leads' : 'Contacts & Leads Inbox'}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {isFr
                  ? 'Centralise les demandes reçues depuis votre Page Contact auto et votre Bulle Widget.'
                  : 'Collects inquiries from your hosted Contact Page and floating Contact Widget.'}
              </p>
            </div>
            <div className="flex items-center gap-1.5 text-xs">
              {(
                [
                  { id: 'all' as const, label: isFr ? 'Tous' : 'All' },
                  { id: 'new' as const, label: isFr ? 'Nouveaux' : 'New' },
                  { id: 'replied' as const, label: isFr ? 'Répondus' : 'Replied' },
                  { id: 'archived' as const, label: isFr ? 'Archivés' : 'Archived' },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setLeadFilter(f.id)}
                  className={`px-3 py-1.5 rounded-lg font-medium ${
                    leadFilter === f.id
                      ? 'bg-slate-900 dark:bg-teal-600 text-white'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          {visibleLeads.length === 0 ? (
            <div className="py-10 text-center text-xs text-slate-500 dark:text-slate-400 space-y-2">
              <p>
                {isFr
                  ? 'Aucun message reçu pour le moment. Partagez votre Page Contact ou activez la Bulle Contact !'
                  : 'No messages yet. Share your auto Contact Page or enable the Contact Widget!'}
              </p>
              {links?.contactUrl && (
                <a
                  href={links.contactUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-teal-600 dark:text-teal-400 font-medium hover:underline"
                >
                  <span>{isFr ? 'Tester ma page Contact →' : 'Test my Contact page →'}</span>
                </a>
              )}
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {visibleLeads.map((lead) => (
                <div key={lead.id} className="py-4 flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="font-semibold text-slate-900 dark:text-white">{lead.name}</span>
                      <span className="text-slate-500 dark:text-slate-400 font-mono">{lead.email}</span>
                      {lead.phone && <span className="text-slate-500 dark:text-slate-400">· {lead.phone}</span>}
                      <span className="text-[11px] text-slate-400 tabular-nums">
                        · {lead.createdAt.replace('T', ' ').slice(0, 16)}
                      </span>
                    </div>
                    <p className="text-xs text-slate-700 dark:text-slate-300 whitespace-pre-wrap">{lead.message}</p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0 text-xs">
                    <button
                      type="button"
                      onClick={() => void handleLeadStatus(lead.id, 'replied')}
                      className={`px-2.5 py-1 rounded-lg border ${
                        lead.status === 'replied'
                          ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300'
                          : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {isFr ? 'Répondu' : 'Replied'}
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleLeadStatus(lead.id, 'archived')}
                      className={`px-2.5 py-1 rounded-lg border ${
                        lead.status === 'archived'
                          ? 'border-slate-500 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200'
                          : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {isFr ? 'Archiver' : 'Archive'}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* TAB 4: 1-CLICK WIDGETS IN /t.js */}
      {tab === 'widgets' && toolkit && (
        <form
          onSubmit={handleSaveToolkit}
          className="rounded-2xl border border-slate-200/90 dark:border-slate-800/90 bg-white dark:bg-[#0D1320] p-5 space-y-5"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                {isFr ? 'Widgets 1-Clic intégrés à votre script unique (/t.js)' : '1-Click Widgets built into your /t.js script'}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {isFr
                  ? 'Activez ou coupez chaque outil sans toucher au code de votre site. Aucun script supplémentaire à installer.'
                  : 'Toggle each visitor tool cleanly without editing your website code again.'}
              </p>
            </div>
            {trackingSnippet && (
              <button
                type="button"
                onClick={() => void handleCopy('snippet', trackingSnippet)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-teal-500 shrink-0"
              >
                {copiedKey === 'snippet' ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedKey === 'snippet' ? (isFr ? 'Script copié' : 'Snippet copied') : isFr ? 'Copier script /t.js' : 'Copy /t.js script'}</span>
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {(
              [
                {
                  key: 'contactWidgetEnabled' as const,
                  title: isFr ? 'Bulle Contact & WhatsApp' : 'Contact & WhatsApp Bubble',
                  desc: isFr
                    ? 'Affiche un bouton flottant Contact + WhatsApp qui envoie directement les leads ici.'
                    : 'Floating Contact + WhatsApp widget sending leads straight to your inbox.',
                },
                {
                  key: 'cookieBannerEnabled' as const,
                  title: isFr ? 'Bandeau Confidentialité RGPD' : 'Privacy & Cookie Notice Bar',
                  desc: isFr
                    ? 'Informe vos visiteurs de manière propre avec lien vers votre page Confidentialité.'
                    : 'Lightweight privacy notice linked to your hosted Privacy Policy.',
                },
                {
                  key: 'accessibilityWidgetEnabled' as const,
                  title: isFr ? 'Barre Accessibilité (Aa + Contraste)' : 'Accessibility Bar (Aa + Contrast)',
                  desc: isFr
                    ? 'Permet aux visiteurs d’agrandir le texte ou d’activer le contraste élevé en 1 clic.'
                    : 'Lets visitors enlarge text or switch high contrast in 1 click.',
                },
                {
                  key: 'aiVisitorAssistantEnabled' as const,
                  title: isFr ? 'Assistant Visiteur 8 langues' : '8-Language Visitor Assistant',
                  desc: isFr
                    ? 'Répond automatiquement dans la langue du visiteur à partir des infos de votre site.'
                    : 'Auto-replies to visitors in their own language using your site info.',
                },
                {
                  key: 'uxSentinelEnabled' as const,
                  title: isFr ? 'Sentinelle Frictions UX (Clics rageurs & Erreurs JS)' : 'UX Sentinel (Rage Clicks & JS Errors)',
                  desc: isFr
                    ? 'Détecte les boutons morts et bugs JavaScript sans ralentir votre site.'
                    : 'Spots broken clicks and JS crashes without slowing down pages.',
                },
                {
                  key: 'trustBadgeEnabled' as const,
                  title: isFr ? 'Indicateur Confiance & Sécurité' : 'Trust & Security Indicator',
                  desc: isFr
                    ? 'Valide la présence des mentions légales et du contrôle SSL pour rassurer les clients.'
                    : 'Highlights active legal compliance and SSL checks for visitor trust.',
                },
              ] as const
            ).map((item) => {
              const checked = Boolean(toolkit.widgets[item.key]);
              return (
                <label
                  key={item.key}
                  className="flex items-start justify-between gap-3 rounded-xl border border-slate-200 dark:border-slate-800 p-4 cursor-pointer hover:border-teal-500/60"
                >
                  <div className="space-y-1">
                    <span className="block text-xs font-semibold text-slate-900 dark:text-white">{item.title}</span>
                    <span className="block text-xs text-slate-500 dark:text-slate-400">{item.desc}</span>
                  </div>
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={(e) =>
                      setToolkit({
                        ...toolkit,
                        widgets: { ...toolkit.widgets, [item.key]: e.target.checked },
                      })
                    }
                    className="mt-0.5 rounded border-slate-300 dark:border-slate-700 text-teal-600 focus:ring-teal-500 shrink-0"
                  />
                </label>
              );
            })}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-slate-100 dark:border-slate-800 text-xs">
            <label className="space-y-1">
              <span className="font-medium text-slate-700 dark:text-slate-300">{isFr ? 'Couleur principale' : 'Accent color'}</span>
              <input
                type="color"
                value={toolkit.widgets.accentColor || '#0d9488'}
                onChange={(e) =>
                  setToolkit({ ...toolkit, widgets: { ...toolkit.widgets, accentColor: e.target.value } })
                }
                className="w-full h-10 p-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 cursor-pointer"
              />
            </label>
            <label className="space-y-1">
              <span className="font-medium text-slate-700 dark:text-slate-300">{isFr ? 'Langue assistant visiteur' : 'Assistant language'}</span>
              <select
                value={toolkit.widgets.assistantLanguage || 'auto'}
                onChange={(e) =>
                  setToolkit({ ...toolkit, widgets: { ...toolkit.widgets, assistantLanguage: e.target.value } })
                }
                className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-white"
              >
                <option value="auto">{isFr ? 'Auto (Langue du visiteur)' : 'Auto (Visitor language)'}</option>
                <option value="fr">Français</option>
                <option value="en">English</option>
                <option value="es">Español</option>
                <option value="de">Deutsch</option>
                <option value="pt">Português</option>
                <option value="it">Italiano</option>
                <option value="ar">العربية</option>
                <option value="nl">Nederlands</option>
              </select>
            </label>
            <label className="space-y-1">
              <span className="font-medium text-slate-700 dark:text-slate-300">{isFr ? 'Message d’accueil' : 'Welcome message'}</span>
              <input
                type="text"
                value={toolkit.widgets.assistantWelcome || ''}
                onChange={(e) =>
                  setToolkit({ ...toolkit, widgets: { ...toolkit.widgets, assistantWelcome: e.target.value } })
                }
                className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-white"
              />
            </label>
          </div>

          <button
            type="submit"
            disabled={saving}
            className="min-h-[42px] px-6 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold disabled:opacity-60"
          >
            {saving
              ? isFr ? 'Enregistrement…' : 'Saving…'
              : isFr ? 'Enregistrer & Activer sur mon site' : 'Save & Activate Widgets'}
          </button>
        </form>
      )}
    </div>
  );
};
