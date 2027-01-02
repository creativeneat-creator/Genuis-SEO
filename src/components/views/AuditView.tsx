import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Bot,
  Check,
  Code2,
  Download,
  FileText,
  Gauge,
  GitCompare,
  Globe,
  Link2,
  Printer,
  Radar,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Trash2,
  UserCheck,
  Video,
  Wrench,
} from 'lucide-react';
import type {
  AuditIssue,
  AuditReport,
  AutopilotMode,
  AutopilotRun,
  CrawlJob,
  FixEngineStatePayload,
  FixItemRecord,
  GeniisEmbedContext,
  GeniisEmbedTab,
  Lang,
  LinkProspectRecord,
  ProjectRecord,
  ReportLang,
  ScheduledAuditRecord,
  SiteRecord,
  WhatsAdsContextPrefill,
  YouTubeAuditResult,
} from '../../../shared/types';
import { api } from '../../lib/api';
import { useLocale } from '../../lib/locale';
import { formatMoneyConverted } from '../../../shared/worldData';
import {
  classifyFixCategoryFromIssue,
  classifyFixRouting,
  computePerIssuePricing,
} from '../../../shared/fixModeration';
import {
  InsightRadarCard,
  MiroirLiveCard,
  QuickChecklistPanel,
  ReportLanguageBar,
  YouTubeStudioCard,
} from '../AuditVisualComponents';
import { AuditExtrasPanel } from './AuditExtrasPanel';
import { FixEnginePanel } from './FixEnginePanel';
import { FixStudioModal, type FixStudioMode } from './FixStudioModal';
import { BatchSelectionCheckoutModal } from './BatchSelectionCheckoutModal';

interface AuditViewProps {
  lang: Lang;
  site?: SiteRecord;
  project?: ProjectRecord;
  audits: AuditReport[];
  crawlJobs: CrawlJob[];
  autopilotRuns: AutopilotRun[];
  scheduledAudits?: ScheduledAuditRecord[];
  auditing: boolean;
  isAdmin?: boolean;
  onRunAudit: (auditType?: 'express' | 'deep') => void;
  onRefresh: () => void;
  onOpenFeexPay?: (opts: {
    kind: 'expert_mission' | 'credits_pack' | 'service_purchase';
    mission?: { id: string; title: string; priceUsd: number };
    creditsAmount?: number;
    serviceId?: string;
  }) => void;
  onOpenWhatsAds?: (context?: WhatsAdsContextPrefill) => void;
  onOpenGeniis?: (opts?: { siteId?: string; targetTab?: GeniisEmbedTab; context?: GeniisEmbedContext }) => void;
}

const EFFORT_LABELS: Record<'low' | 'medium' | 'high', string> = {
  low: 'Rapide',
  medium: 'Moyen',
  high: 'Élevé',
};

export const AuditView: React.FC<AuditViewProps> = ({
  lang,
  site,
  project,
  audits,
  crawlJobs,
  autopilotRuns,
  scheduledAudits = [],
  auditing,
  isAdmin = false,
  onRunAudit,
  onRefresh,
  onOpenFeexPay,
  onOpenWhatsAds,
  onOpenGeniis,
}) => {
  const [tab, setTab] = useState<
    | 'static'
    | 'repairs'
    | 'dynamic'
    | 'pages'
    | 'crawler'
    | 'autopilot'
    | 'pagespeed'
    | 'images'
    | 'scheduled'
    | 'radar'
    | 'checklist'
    | 'video'
    | 'links'
  >('static');
  const { currency: localeCurrency } = useLocale();
  const [reportLang, setReportLang] = useState<ReportLang>(lang === 'en' ? 'en' : 'fr');
  const [filter, setFilter] = useState<'all' | 'critical' | 'warning' | 'info'>('all');
  const [pillarFilter, setPillarFilter] = useState<string>('all');
  const [busyIssueId, setBusyIssueId] = useState<string | null>(null);
  const [crawling, setCrawling] = useState(false);
  const [maxUrls, setMaxUrls] = useState(6);
  const [crawlMsg, setCrawlMsg] = useState('');
  const [savingMode, setSavingMode] = useState(false);

  // Per-issue live Fix Engine integration in AuditView
  const [fixState, setFixState] = useState<FixEngineStatePayload | null>(null);
  const [checkedIssueIds, setCheckedIssueIds] = useState<string[]>([]);
  const [studioModalItem, setStudioModalItem] = useState<FixItemRecord | null>(null);
  const [studioModalMode, setStudioModalMode] = useState<FixStudioMode>('simple');
  const [batchModalMode, setBatchModalMode] = useState<'ai' | 'human' | null>(null);
  const [batchPreparing, setBatchPreparing] = useState(false);
  const [auditNotice, setAuditNotice] = useState<string | null>(null);

  // Studio Vidéo state
  const [ytUrl, setYtUrl] = useState('');
  const [ytBusy, setYtBusy] = useState(false);
  const [ytError, setYtError] = useState('');
  const [ytReport, setYtReport] = useState<YouTubeAuditResult | null>(null);

  // Liens & Partenariats CRM state
  const [prospects, setProspects] = useState<LinkProspectRecord[]>([]);
  const [prospectsLoading, setProspectsLoading] = useState(false);
  const [prospectDomain, setProspectDomain] = useState('');
  const [prospectEmail, setProspectEmail] = useState('');
  const [prospectAnchor, setProspectAnchor] = useState('');
  const [prospectCsv, setProspectCsv] = useState('');
  const [prospectMsg, setProspectMsg] = useState('');

  const latest = audits[0];
  const latestCrawl = crawlJobs[0];
  const previousCrawl = crawlJobs[1];
  const dyn = latest?.dynamicAudit;
  const pillars = latest?.pillars || [];

  const refreshFixState = useCallback(async () => {
    if (!site?.id) {
      setFixState(null);
      return;
    }
    try {
      const res = await api.getFixEngineState(site.id, false);
      setFixState(res);
    } catch {
      // non-fatal
    }
  }, [site?.id]);

  useEffect(() => {
    void refreshFixState();
  }, [refreshFixState, latest?.id]);

  useEffect(() => {
    if (!site?.id || tab !== 'links') return;
    let cancelled = false;
    setProspectsLoading(true);
    api
      .getLinkProspects(site.id)
      .then((res) => {
        if (!cancelled) setProspects(res.prospects || []);
      })
      .catch(() => {
        if (!cancelled) setProspects([]);
      })
      .finally(() => {
        if (!cancelled) setProspectsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [site?.id, tab]);

  const crawlDiff = useMemo(() => {
    if (!latestCrawl || !previousCrawl) return null;
    const prevMap = new Map(previousCrawl.pages.map((p) => [p.url, p]));
    const currMap = new Map(latestCrawl.pages.map((p) => [p.url, p]));
    const addedUrls = latestCrawl.pages.filter((p) => !prevMap.has(p.url)).map((p) => p.url);
    const removedUrls = previousCrawl.pages.filter((p) => !currMap.has(p.url)).map((p) => p.url);
    const changedHashCount = latestCrawl.pages.filter((p) => {
      const prev = prevMap.get(p.url);
      return prev && prev.contentHash && p.contentHash && prev.contentHash !== p.contentHash;
    }).length;
    return {
      deltaPages: latestCrawl.pagesCrawled - previousCrawl.pagesCrawled,
      deltaOrphans: latestCrawl.orphanCount - previousCrawl.orphanCount,
      deltaThin: latestCrawl.thinContentCount - previousCrawl.thinContentCount,
      addedUrls,
      removedUrls,
      changedHashCount,
    };
  }, [latestCrawl, previousCrawl]);

  const handleRunYouTubeAudit = async (e: React.FormEvent) => {
    e.preventDefault();
    const raw = ytUrl.trim();
    if (!raw || ytBusy) return;
    setYtBusy(true);
    setYtError('');
    try {
      const normalized = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
      const res = await api.auditYouTube(normalized);
      setYtReport(res.youtubeReport);
    } catch (err) {
      setYtError(err instanceof Error ? err.message : lang === 'fr' ? 'Analyse vidéo impossible.' : 'Video audit failed.');
    } finally {
      setYtBusy(false);
    }
  };

  const handleAddProspect = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!site || !prospectDomain.trim()) return;
    setProspectMsg('');
    try {
      const res = await api.createLinkProspect({
        siteId: site.id,
        domain: prospectDomain.trim(),
        contactEmail: prospectEmail.trim() || undefined,
        anchorPlanned: prospectAnchor.trim() || undefined,
        status: 'to_contact',
        source: 'manual',
      });
      setProspects(res.prospects || []);
      setProspectDomain('');
      setProspectEmail('');
      setProspectAnchor('');
      setProspectMsg(lang === 'fr' ? 'Partenaire ajouté.' : 'Partner added.');
    } catch (err) {
      setProspectMsg(err instanceof Error ? err.message : 'Erreur');
    }
  };

  const handleImportProspectsCsv = async () => {
    if (!site || !prospectCsv.trim()) return;
    const lines = prospectCsv
      .split(/\r?\n/)
      .map((l) => l.split(/[,;]/)[0]?.trim())
      .filter((d): d is string => Boolean(d && d.includes('.') && !d.toLowerCase().includes('domain')));
    const unique = Array.from(new Set(lines)).slice(0, 25);
    if (unique.length === 0) {
      setProspectMsg(lang === 'fr' ? 'Aucun domaine valide détecté.' : 'No valid domain detected.');
      return;
    }
    let added = 0;
    for (const domain of unique) {
      try {
        const res = await api.createLinkProspect({
          siteId: site.id,
          domain,
          status: 'to_contact',
          source: 'gsc_import',
        });
        setProspects(res.prospects || []);
        added += 1;
      } catch {
        // skip invalid or duplicate line
      }
    }
    setProspectCsv('');
    setProspectMsg(
      lang === 'fr'
        ? `${added} domaine(s) réel(s) importé(s) depuis votre liste.`
        : `${added} real domain(s) imported from your list.`
    );
  };

  const handleUpdateProspectStatus = async (id: string, status: LinkProspectRecord['status']) => {
    if (!site) return;
    try {
      const res = await api.updateLinkProspect(id, { siteId: site.id, status });
      setProspects(res.prospects || []);
    } catch {
      // ignore
    }
  };

  const handleDeleteProspect = async (id: string) => {
    if (!site) return;
    try {
      const res = await api.deleteLinkProspect(id, site.id);
      setProspects(res.prospects || []);
    } catch {
      // ignore
    }
  };

  const issues = useMemo(() => {
    const list = latest?.issues || [];
    return list.filter((i) => {
      if (filter !== 'all' && i.severity !== filter) return false;
      if (pillarFilter !== 'all' && i.pillar !== pillarFilter) return false;
      return true;
    });
  }, [latest?.issues, filter, pillarFilter]);

  const quickWinsCount = useMemo(
    () => (latest?.issues || []).filter((i) => (i.impactScore ?? 0) >= 65 && i.effortLevel === 'low').length,
    [latest?.issues]
  );

  const changeIssueStatus = async (issue: AuditIssue, status: AuditIssue['fixStatus']) => {
    setBusyIssueId(issue.id);
    try {
      await api.updateIssueStatus(issue.id, status);
      onRefresh();
    } finally {
      setBusyIssueId(null);
    }
  };

  const fixByIssueId = useMemo(() => {
    const map = new Map<string, FixItemRecord>();
    for (const f of fixState?.items || []) {
      if (f.issueId) map.set(f.issueId, f);
    }
    return map;
  }, [fixState?.items]);

  const checkedIssuesPricing = useMemo(() => {
    const all = latest?.issues || [];
    const chosen = all.filter((i) => checkedIssueIds.includes(i.id));
    let aiCredits = 0;
    let expertUsd = 0;
    for (const iss of chosen) {
      const cat = classifyFixCategoryFromIssue(iss);
      const p = computePerIssuePricing({ category: cat, severity: iss.severity, title: iss.title });
      const existing = fixByIssueId.get(iss.id);
      aiCredits += existing?.aiCreditsCost ?? p.aiCredits;
      expertUsd += existing?.expertPriceUsd ?? p.expertUsd;
    }
    return {
      count: chosen.length,
      aiCredits,
      expertUsd: chosen.length > 0 ? Math.max(29, expertUsd) : 0,
    };
  }, [latest?.issues, checkedIssueIds, fixByIssueId]);

  const openFixModalForIssue = async (issue: AuditIssue, mode: FixStudioMode = 'simple') => {
    if (!site?.id) return;
    const existing = fixByIssueId.get(issue.id);
    if (existing) {
      setStudioModalMode(mode);
      setStudioModalItem(existing);
      return;
    }
    setBusyIssueId(issue.id);
    try {
      const res = await api.ensureIssueFix(site.id, issue.id);
      await refreshFixState();
      setStudioModalMode(mode);
      setStudioModalItem(res.item);
    } catch (err) {
      setAuditNotice(err instanceof Error ? err.message : 'Erreur chargement studio');
    } finally {
      setBusyIssueId(null);
    }
  };

  const openBatchModalFromIssues = async (mode: 'ai' | 'human') => {
    if (!site?.id || checkedIssueIds.length === 0 || batchPreparing) return;
    setBatchPreparing(true);
    setAuditNotice(null);
    try {
      const needed = checkedIssueIds.filter((issueId) => !fixByIssueId.has(issueId));
      if (needed.length > 0) {
        await Promise.all(needed.map((issueId) => api.ensureIssueFix(site.id, issueId)));
      }
      await refreshFixState();
      setBatchModalMode(mode);
    } catch (err) {
      setAuditNotice(err instanceof Error ? err.message : 'Erreur préparation sélection');
    } finally {
      setBatchPreparing(false);
    }
  };

  const handleRunCrawl = async () => {
    if (!site || crawling) return;
    setCrawling(true);
    setCrawlMsg('');
    try {
      const res = await api.runCrawl(site.id, maxUrls);
      setCrawlMsg(`Crawl terminé : ${res.job.pagesCrawled} page(s) explorée(s), 0 HTML brut stocké en DB.`);
      onRefresh();
    } catch (err) {
      setCrawlMsg(err instanceof Error ? err.message : 'Erreur crawl');
    } finally {
      setCrawling(false);
    }
  };

  const handleModeChange = async (mode: AutopilotMode) => {
    if (!project || savingMode) return;
    setSavingMode(true);
    try {
      await api.setProjectAutopilotMode(project.id, mode);
      onRefresh();
    } finally {
      setSavingMode(false);
    }
  };

  const checks = latest
    ? [
        { label: 'HTTPS sécurisé', ok: latest.summary.httpsEnabled },
        { label: 'Balise Canonical', ok: latest.summary.hasCanonical },
        { label: 'Meta Viewport Mobile', ok: latest.summary.hasViewport },
        { label: 'OpenGraph Social', ok: latest.summary.hasOpenGraph },
        { label: 'Schema.org JSON-LD', ok: latest.summary.hasSchemaJsonLd },
        { label: 'robots.txt', ok: latest.summary.hasRobotsTxt },
        { label: 'sitemap.xml', ok: latest.summary.hasSitemapXml },
        { label: 'Unique H1', ok: latest.summary.h1Count === 1 },
      ]
    : [];

  return (
    <div className="space-y-4 sm:space-y-6">
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3 sm:gap-4 print:hidden">
        <div>
          <h1 className="text-lg sm:text-2xl font-semibold text-slate-900 dark:text-white">
            {lang === 'fr'
              ? 'Audit Technique Complet (Statique & Dynamique)'
              : 'Complete Technical Audit (Static & Dynamic)'}
          </h1>
          <p className="text-[11.5px] sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5 sm:mt-1 leading-snug">
            {lang === 'fr'
              ? '7 piliers pondérés, en-têtes sécurité HTTP, rendu JS/SPA, pages échantillonnées & exports JSON/CSV/PDF.'
              : '7 weighted pillars, HTTP security headers, JS/SPA rendering risk, sampled internal pages & JSON/CSV/PDF exports.'}
          </p>
        </div>
        <div className="grid grid-cols-2 sm:flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => onRunAudit('express')}
            disabled={!site || auditing}
            className="inline-flex items-center justify-center gap-1.5 sm:gap-2 min-h-[40px] sm:min-h-[42px] px-3 sm:px-4 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0F1623] text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-60 text-[11.5px] sm:text-xs font-medium whitespace-nowrap"
          >
            <RefreshCw className={`w-3.5 h-3.5 shrink-0 ${auditing ? 'animate-spin' : ''}`} />
            <span className="truncate">{lang === 'fr' ? 'Audit Express' : 'Express Audit'}</span>
          </button>
          <button
            type="button"
            onClick={() => onRunAudit('deep')}
            disabled={!site || auditing}
            className="inline-flex items-center justify-center gap-1.5 sm:gap-2 min-h-[40px] sm:min-h-[42px] px-3 sm:px-4 rounded-xl bg-teal-600 hover:bg-teal-700 disabled:opacity-60 text-white text-[11.5px] sm:text-xs font-medium whitespace-nowrap"
          >
            <Gauge className={`w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0 ${auditing ? 'animate-spin' : ''}`} />
            <span className="sm:hidden truncate">
              {auditing ? (lang === 'fr' ? 'Analyse…' : 'Auditing…') : lang === 'fr' ? 'Audit Complet' : 'Full Audit'}
            </span>
            <span className="hidden sm:inline">
              {auditing
                ? lang === 'fr'
                  ? 'Analyse approfondie…'
                  : 'Deep auditing…'
                : lang === 'fr'
                  ? 'Audit Complet & Dynamique'
                  : 'Full Static & Dynamic Audit'}
            </span>
          </button>
        </div>
      </div>

      {/* Sub-navigation */}
      <div className="overflow-x-auto gseo-no-scrollbar -mx-1 px-1 pb-0.5 print:hidden">
        <div className="flex items-center gap-1.5 sm:gap-2 border-b border-slate-200 dark:border-slate-800 pb-2.5 sm:pb-3 min-w-max">
          {([
            { id: 'static', label: lang === 'fr' ? 'Audit Statique (7 Piliers)' : 'Static Audit (7 Pillars)' },
            { id: 'radar', label: lang === 'fr' ? 'Radar 6 Axes' : '6-Axis Radar' },
            { id: 'checklist', label: lang === 'fr' ? 'Diagnostic Rapide' : 'Quick Diagnostic' },
            { id: 'repairs', label: lang === 'fr' ? 'Réparations & Experts' : 'Fixes & Experts' },
            { id: 'dynamic', label: lang === 'fr' ? 'Audit Dynamique & JS' : 'Dynamic & JS Audit' },
            { id: 'pagespeed', label: lang === 'fr' ? 'PageSpeed Officiel' : 'Official PageSpeed' },
            { id: 'images', label: lang === 'fr' ? 'Audit Images' : 'Image Audit' },
            { id: 'scheduled', label: lang === 'fr' ? 'Audits Programmés' : 'Scheduled Audits' },
            { id: 'pages', label: lang === 'fr' ? `Pages Échantillonnées (${dyn?.sampledPages?.length || 0})` : `Sampled Pages (${dyn?.sampledPages?.length || 0})` },
            { id: 'crawler', label: lang === 'fr' ? 'Spider Multi-Pages' : 'Multi-Page Spider' },
            { id: 'video', label: lang === 'fr' ? 'Studio Vidéo' : 'Video Studio' },
            { id: 'links', label: lang === 'fr' ? 'Liens & Partenariats' : 'Links & Partnerships' },
            { id: 'autopilot', label: lang === 'fr' ? 'Autopilot (11 étapes)' : 'Autopilot (11 steps)' },
          ] as const).map((item) => (
            <button
              key={item.id}
              onClick={() => setTab(item.id)}
              className={`min-h-[36px] sm:min-h-[40px] px-3 sm:px-4 rounded-lg sm:rounded-xl text-[11.5px] sm:text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                tab === item.id
                  ? 'bg-teal-600 text-white'
                  : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/70'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {/* Multilingual Report Switcher + Miroir Live Visual Preview */}
      {latest &&
        (tab === 'static' || tab === 'dynamic' || tab === 'pages' || tab === 'radar' || tab === 'checklist') && (
          <div className="space-y-4 print:hidden">
            <ReportLanguageBar
              reportLang={reportLang}
              onChangeReportLang={setReportLang}
              languageProfile={latest.languageProfile}
            />
            {latest.visualPreview && (
              <MiroirLiveCard
                preview={latest.visualPreview}
                languageProfile={latest.languageProfile}
                reportLang={reportLang}
                autoFetchScreenshot
              />
            )}
          </div>
        )}

      {/* Top Executive Summary (shown on static/dynamic/pages) */}
      {(tab === 'static' || tab === 'dynamic' || tab === 'pages') && latest && (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-100 dark:border-slate-800">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
              <span className="font-semibold text-slate-900 dark:text-white font-mono tabular-nums text-lg">
                {latest.seoScore}/100
              </span>
              <span aria-hidden="true">·</span>
              <span>{latest.auditType === 'deep' ? (lang === 'fr' ? 'Audit Complet & Dynamique' : 'Deep Audit') : 'Express'}</span>
              <span aria-hidden="true">·</span>
              <span>{latest.source === 'crawler_live' ? 'Crawler en direct' : 'Diagnostic structurel'}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">{latest.loadSpeedMs} ms</span>
              <span aria-hidden="true">·</span>
              <span>{Math.round(latest.summary.htmlBytes / 1024)} Ko</span>
              {typeof latest.summary.wordCount === 'number' && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">{latest.summary.wordCount} mots</span>
                </>
              )}
              {typeof latest.summary.titleWidthPxEst === 'number' && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">Title ≈ {latest.summary.titleWidthPxEst}px</span>
                </>
              )}
            </div>
            <div className="flex items-center gap-1.5 sm:gap-2 overflow-x-auto gseo-no-scrollbar flex-nowrap -mx-1 px-1 pb-0.5 sm:mx-0 sm:px-0 sm:pb-0 sm:flex-wrap print:hidden">
              <button
                type="button"
                onClick={() => api.downloadProtectedFile(`/api/audit/${encodeURIComponent(latest.id)}/export?format=json`, `audit-${latest.id}.json`)}
                className="inline-flex items-center gap-1.5 min-h-[34px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 text-[11px] font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
              >
                <Download className="w-3 h-3" />
                <span>JSON</span>
              </button>
              <button
                type="button"
                onClick={() => api.downloadProtectedFile(`/api/audit/${encodeURIComponent(latest.id)}/export?format=csv`, `audit-${latest.id}.csv`)}
                className="inline-flex items-center gap-1.5 min-h-[34px] px-3 rounded-lg border border-teal-500/40 text-[11px] font-medium text-teal-700 dark:text-teal-300 hover:bg-teal-500/10 whitespace-nowrap"
              >
                <Download className="w-3 h-3" />
                <span>CSV</span>
              </button>
              <button
                type="button"
                onClick={() => setTab('repairs')}
                className="inline-flex items-center gap-1.5 min-h-[34px] px-3.5 rounded-lg bg-teal-600 hover:bg-teal-700 text-[11px] font-medium text-white whitespace-nowrap transition-colors"
              >
                <Wrench className="w-3 h-3" />
                <span>{lang === 'fr' ? 'Corriger maintenant' : 'Fix now'}</span>
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 min-h-[34px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 text-[11px] font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
              >
                <Printer className="w-3 h-3" />
                <span>{lang === 'fr' ? 'Imprimer / PDF' : 'Print / PDF'}</span>
              </button>
              {onOpenWhatsAds && site && (
                <button
                  type="button"
                  onClick={() =>
                    onOpenWhatsAds({
                      sourceType: 'audit',
                      siteId: site.id,
                      siteName: site.siteName,
                      sourceUrl: site.siteUrl,
                      title: site.siteName,
                      seoScore: latest.seoScore,
                      loadSpeedMs: latest.loadSpeedMs,
                      hasOgImage: latest.summary.hasOpenGraph,
                      trackerActive: site.trackingStatus === 'tracking_active',
                    })
                  }
                  className="inline-flex items-center gap-1.5 min-h-[34px] px-3 rounded-lg border border-teal-600/40 text-[11px] font-semibold text-teal-700 dark:text-teal-300 hover:bg-teal-50 dark:hover:bg-teal-950/30 whitespace-nowrap"
                >
                  <Sparkles className="w-3 h-3" />
                  <span>{lang === 'fr' ? 'Propulser WhatsAds' : 'Boost in WhatsAds'}</span>
                </button>
              )}
              {onOpenGeniis && site && (
                <button
                  type="button"
                  onClick={() =>
                    onOpenGeniis({
                      siteId: site.id,
                      targetTab: latest.criticalCount > 0 ? 'chat' : 'campaigns',
                      context: {
                        source: 'audit',
                        siteId: site.id,
                        siteName: site.siteName,
                        siteUrl: site.siteUrl,
                        seoScore: latest.seoScore,
                        criticalIssuesCount: latest.criticalCount,
                        topIssues: (latest.issues || []).slice(0, 5).map((issue) => ({
                          title: issue.title,
                          severity: issue.severity,
                          pageUrl: issue.targetUrl,
                        })),
                      },
                    })
                  }
                  className="inline-flex items-center gap-1.5 min-h-[34px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-900 dark:bg-teal-600 text-[11px] font-semibold text-white hover:bg-slate-800 dark:hover:bg-teal-700 whitespace-nowrap"
                >
                  <Bot className="w-3 h-3" />
                  <span>{lang === 'fr' ? 'Corriger avec GENIIS' : 'Launch in GENIIS'}</span>
                </button>
              )}
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            <div className="rounded-xl bg-rose-500/5 border border-rose-500/20 p-3">
              <p className="text-slate-500">{lang === 'fr' ? 'Critiques' : 'Critical'}</p>
              <p className="font-mono text-xl font-semibold text-rose-600 dark:text-rose-400 tabular-nums mt-0.5">
                {latest.criticalCount}
              </p>
            </div>
            <div className="rounded-xl bg-amber-500/5 border border-amber-500/20 p-3">
              <p className="text-slate-500">{lang === 'fr' ? 'Avertissements' : 'Warnings'}</p>
              <p className="font-mono text-xl font-semibold text-amber-600 dark:text-amber-400 tabular-nums mt-0.5">
                {latest.warningCount}
              </p>
            </div>
            <div className="rounded-xl bg-emerald-500/5 border border-emerald-500/20 p-3">
              <p className="text-slate-500">{lang === 'fr' ? 'Contrôles validés' : 'Passed checks'}</p>
              <p className="font-mono text-xl font-semibold text-emerald-600 dark:text-emerald-400 tabular-nums mt-0.5">
                {latest.passedCount}
              </p>
            </div>
            <div className="rounded-xl bg-teal-500/5 border border-teal-500/20 p-3">
              <p className="text-slate-500">{lang === 'fr' ? 'Quick Wins (Impact×Effort)' : 'Quick Wins'}</p>
              <p className="font-mono text-xl font-semibold text-teal-600 dark:text-teal-400 tabular-nums mt-0.5">
                {quickWinsCount}
              </p>
            </div>
          </div>

          {latest.summary.fetchNote && (
            <p className="text-xs text-slate-600 dark:text-slate-400">{latest.summary.fetchNote}</p>
          )}
        </div>
      )}

      {tab === 'static' && (
        latest ? (
          <>
            {/* 7 Weighted Pillars */}
            {pillars.length > 0 && (
              <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                    {lang === 'fr' ? 'Score par pilier technique (7 piliers pondérés)' : 'Score by technical pillar (7 weighted)'}
                  </h2>
                  {pillarFilter !== 'all' && (
                    <button
                      type="button"
                      onClick={() => setPillarFilter('all')}
                      className="text-xs text-teal-600 dark:text-teal-400 hover:underline"
                    >
                      {lang === 'fr' ? 'Afficher tous les piliers' : 'Show all pillars'}
                    </button>
                  )}
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
                  {pillars.map((p) => {
                    const selected = pillarFilter === p.id;
                    const barColor =
                      p.score >= 80 ? 'bg-emerald-500' : p.score >= 60 ? 'bg-amber-500' : 'bg-rose-500';
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => setPillarFilter(selected ? 'all' : p.id)}
                        className={`text-left rounded-xl border p-3.5 transition-colors space-y-2 ${
                          selected
                            ? 'border-teal-500 bg-teal-50 dark:bg-teal-500/10'
                            : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-900/60'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="font-medium text-slate-800 dark:text-slate-100 truncate">{p.label}</span>
                          <span className="font-mono font-semibold tabular-nums text-slate-900 dark:text-white">
                            {p.score}/100
                          </span>
                        </div>
                        <div className="h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                          <div className={`h-full rounded-full ${barColor}`} style={{ width: `${p.score}%` }} />
                        </div>
                        <p className="text-[10px] font-mono text-slate-500">
                          poids {p.weightPct}% · {p.passed} OK · {p.issues} alerte(s)
                        </p>
                      </button>
                    );
                  })}
                </div>
              </section>
            )}

            {/* Quick Checks + Technical Metadata */}
            <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-5 space-y-4">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {checks.map((c) => (
                  <div
                    key={c.label}
                    className="flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200/70 dark:border-slate-800"
                  >
                    <span className="text-xs text-slate-700 dark:text-slate-300 truncate">{c.label}</span>
                    <span className={`text-xs font-medium shrink-0 ${c.ok ? 'text-teal-600 dark:text-teal-400' : 'text-amber-600 dark:text-amber-400'}`}>
                      {c.ok ? 'OK' : 'À voir'}
                    </span>
                  </div>
                ))}
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs pt-2 border-t border-slate-100 dark:border-slate-800">
                <div>
                  <p className="text-slate-500">Directives robots</p>
                  <p className="font-mono text-slate-800 dark:text-slate-200 mt-0.5 truncate">
                    {latest.summary.robotsDirectives || 'index, follow (par défaut)'}
                  </p>
                </div>
                <div>
                  <p className="text-slate-500">URLs Sitemap détectées</p>
                  <p className="font-mono text-slate-800 dark:text-slate-200 mt-0.5">
                    {latest.summary.sitemapUrlsCount ?? latest.indexedPagesCount} · {latest.summary.hreflangCount || 0} hreflang
                  </p>
                </div>
                <div>
                  <p className="text-slate-500">Types Schema.org détectés</p>
                  <p className="font-mono text-slate-800 dark:text-slate-200 mt-0.5 truncate">
                    {latest.summary.schemaTypes?.length ? latest.summary.schemaTypes.join(', ') : 'Aucun JSON-LD'}
                  </p>
                </div>
              </div>
            </section>

            {/* HTTP Security Headers Table */}
            {dyn?.securityHeaders && dyn.securityHeaders.length > 0 && (
              <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] overflow-hidden">
                <div className="px-5 py-3.5 border-b border-slate-100 dark:border-slate-800 flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-teal-500" />
                  <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                    {lang === 'fr' ? 'En-têtes de sécurité HTTP' : 'HTTP Security Headers'}
                  </h2>
                </div>
                <div className="overflow-x-auto gseo-scroll max-h-[420px]">
                  <table className="w-full text-left text-xs">
                    <thead className="text-slate-500 border-b border-slate-100 dark:border-slate-800">
                      <tr>
                        <th className="py-2.5 px-5 font-medium">En-tête</th>
                        <th className="py-2.5 px-3 font-medium">Statut</th>
                        <th className="py-2.5 px-3 font-medium">Valeur observée</th>
                        <th className="py-2.5 px-5 font-medium">Recommandation</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                      {dyn.securityHeaders.map((h) => (
                        <tr key={h.name}>
                          <td className="py-2.5 px-5 font-mono text-slate-900 dark:text-white whitespace-nowrap">{h.name}</td>
                          <td className="py-2.5 px-3 whitespace-nowrap">
                            <span className={h.present ? 'text-emerald-600 dark:text-emerald-400 font-medium' : 'text-amber-600 dark:text-amber-400 font-medium'}>
                              {h.present ? 'Présent' : 'Absent'}
                            </span>
                          </td>
                          <td className="py-2.5 px-3 font-mono text-slate-500 truncate max-w-[260px]">{h.value || '—'}</td>
                          <td className="py-2.5 px-5 text-slate-600 dark:text-slate-300">{h.recommendation}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            )}

            {/* Issues Filter + Live Batch Selection Bar */}
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 print:hidden">
              <div className="flex flex-wrap items-center gap-1.5 p-1 bg-slate-100 dark:bg-slate-900 rounded-xl w-fit">
                {(['all', 'critical', 'warning', 'info'] as const).map((sev) => (
                  <button
                    key={sev}
                    onClick={() => setFilter(sev)}
                    className={`px-3 py-2 min-h-[36px] text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
                      filter === sev
                        ? 'bg-white dark:bg-[#0F1623] text-slate-900 dark:text-white shadow-sm'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    {sev === 'all' ? 'Tout' : sev === 'critical' ? 'Critiques' : sev === 'warning' ? 'Avertissements' : 'Infos'}
                  </button>
                ))}
              </div>

              {checkedIssuesPricing.count > 0 && (
                <div className="flex flex-wrap items-center gap-2 rounded-xl border border-teal-500/35 bg-teal-500/[0.06] px-3.5 py-2">
                  <span className="text-xs font-mono font-semibold text-slate-900 dark:text-white tabular-nums">
                    {checkedIssuesPricing.count} {lang === 'fr' ? 'anomalie(s)' : 'issue(s)'} · IA {checkedIssuesPricing.aiCredits} cr. · Expert {formatMoneyConverted(checkedIssuesPricing.expertUsd, 'USD', localeCurrency, lang)}
                  </span>
                  <button
                    type="button"
                    onClick={() => setCheckedIssueIds([])}
                    className="text-xs text-slate-500 hover:text-slate-900 dark:hover:text-white px-1"
                  >
                    {lang === 'fr' ? 'Effacer' : 'Clear'}
                  </button>
                  <button
                    type="button"
                    disabled={batchPreparing}
                    onClick={() => void openBatchModalFromIssues('ai')}
                    className="inline-flex items-center gap-1.5 min-h-[34px] px-3 rounded-lg bg-teal-600 hover:bg-teal-700 disabled:opacity-50 text-white text-xs font-semibold whitespace-nowrap"
                  >
                    <Bot className="w-3.5 h-3.5" />
                    <span>{lang === 'fr' ? `Expert IA (${checkedIssuesPricing.aiCredits} cr.)` : `AI Expert (${checkedIssuesPricing.aiCredits} cr.)`}</span>
                  </button>
                  <button
                    type="button"
                    disabled={batchPreparing}
                    onClick={() => void openBatchModalFromIssues('human')}
                    className="inline-flex items-center gap-1.5 min-h-[34px] px-3 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-semibold whitespace-nowrap"
                  >
                    <UserCheck className="w-3.5 h-3.5" />
                    <span>{lang === 'fr' ? `Expert Humain → Caisse` : `Human Expert → Checkout`}</span>
                  </button>
                </div>
              )}
            </div>

            {auditNotice && (
              <div className="rounded-xl border border-teal-500/30 bg-teal-500/10 px-4 py-2.5 text-xs text-teal-800 dark:text-teal-300 flex items-center justify-between gap-2">
                <span>{auditNotice}</span>
                <button type="button" onClick={() => setAuditNotice(null)} className="underline">
                  {lang === 'fr' ? 'Fermer' : 'Dismiss'}
                </button>
              </div>
            )}

            {/* Prioritized Issues List */}
            <div className="space-y-3">
              {issues.map((iss) => {
                const cat = classifyFixCategoryFromIssue(iss);
                const routing = classifyFixRouting({
                  category: cat,
                  title: iss.title,
                  fieldLabel: iss.category,
                  hasLiveConnector: fixState?.hasLiveConnector,
                });
                const pricing = computePerIssuePricing({
                  category: cat,
                  severity: iss.severity,
                  title: iss.title,
                });
                const linkedFix = fixByIssueId.get(iss.id);
                const unitAi = linkedFix?.aiCreditsCost ?? pricing.aiCredits;
                const unitUsd = linkedFix?.expertPriceUsd ?? pricing.expertUsd;
                const isChecked = checkedIssueIds.includes(iss.id);
                const liveBefore = linkedFix?.beforeValue || iss.snapshotBefore || iss.evidence;
                const liveAfter = linkedFix?.afterValue || iss.proposedPatch || iss.recommendation;

                return (
                  <div
                    key={iss.id}
                    className={`rounded-2xl border bg-white dark:bg-[#0F1623] p-5 transition-colors ${
                      isChecked ? 'border-teal-500 ring-1 ring-teal-500/20' : 'border-slate-200 dark:border-slate-800'
                    }`}
                  >
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                      <div className="flex items-start gap-3 min-w-0">
                        {iss.fixStatus !== 'applied' && (
                          <input
                            type="checkbox"
                            checked={isChecked}
                            onChange={(e) =>
                              setCheckedIssueIds((prev) =>
                                e.target.checked ? [...prev, iss.id] : prev.filter((id) => id !== iss.id)
                              )
                            }
                            aria-label={iss.title}
                            className="mt-1 h-4 w-4 rounded border-slate-300 dark:border-slate-600 text-teal-600 shrink-0"
                          />
                        )}
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
                            <span
                              className={`font-medium ${
                                iss.severity === 'critical'
                                  ? 'text-rose-600 dark:text-rose-400'
                                  : iss.severity === 'warning'
                                    ? 'text-amber-600 dark:text-amber-400'
                                    : 'text-slate-500'
                              }`}
                            >
                              {iss.severity === 'critical' ? 'Critique' : iss.severity === 'warning' ? 'Avertissement' : 'Info'}
                            </span>
                            <span className="text-slate-400">·</span>
                            <span className="text-slate-500 dark:text-slate-400">{iss.category}</span>
                            <span className="text-slate-400">·</span>
                            <span className={routing.feasibilityMode === 'auto_console' ? 'text-teal-700 dark:text-teal-400 font-medium' : 'text-amber-700 dark:text-amber-400 font-medium'}>
                              {lang === 'fr' ? routing.badgeLabelFr : routing.badgeLabelEn}
                            </span>
                            {typeof iss.impactScore === 'number' && (
                              <>
                                <span className="text-slate-400">·</span>
                                <span className="font-mono text-teal-600 dark:text-teal-400">
                                  Impact {iss.impactScore}/100
                                </span>
                              </>
                            )}
                            {iss.effortLevel && (
                              <>
                                <span className="text-slate-400">·</span>
                                <span className="text-slate-500">Effort {EFFORT_LABELS[iss.effortLevel]}</span>
                              </>
                            )}
                            <span className="text-slate-400">·</span>
                            <span className="text-slate-500 dark:text-slate-400">
                              {iss.fixStatus === 'applied'
                                ? 'Appliqué'
                                : iss.fixStatus === 'rolled_back'
                                  ? 'Annulé (rollback)'
                                  : iss.fixStatus === 'pending_approval'
                                    ? 'Validation humaine requise'
                                    : iss.fixStatus === 'previewed'
                                      ? 'Prévisualisé'
                                      : 'Détecté'}
                            </span>
                          </div>
                          <h3 className="text-sm sm:text-base font-semibold text-slate-900 dark:text-white">{iss.title}</h3>
                          <p className="text-xs font-mono text-slate-500 break-all">{iss.targetUrl}</p>
                        </div>
                      </div>
                      <div className="flex flex-col items-start sm:items-end gap-1 shrink-0">
                        <span className="text-xs font-mono tabular-nums font-semibold text-slate-900 dark:text-white">
                          {lang === 'fr' ? 'Coût :' : 'Cost:'} 0 cr. | IA {unitAi} cr. | Expert {formatMoneyConverted(unitUsd, 'USD', localeCurrency, lang)}
                        </span>
                        {iss.requiresHumanApproval && iss.fixStatus !== 'applied' && (
                          <span className="inline-flex items-center gap-1.5 text-xs text-amber-600 dark:text-amber-400">
                            <ShieldAlert className="w-3.5 h-3.5" />
                            Validation humaine
                          </span>
                        )}
                      </div>
                    </div>

                    <dl className="mt-4 grid grid-cols-1 md:grid-cols-3 gap-3 text-xs border-t border-slate-100 dark:border-slate-800 pt-3">
                      <div>
                        <dt className="text-slate-500">Preuve</dt>
                        <dd className="mt-0.5 text-slate-800 dark:text-slate-200">{iss.evidence}</dd>
                      </div>
                      <div>
                        <dt className="text-slate-500">Conséquence</dt>
                        <dd className="mt-0.5 text-slate-800 dark:text-slate-200">{iss.consequence}</dd>
                      </div>
                      <div>
                        <dt className="text-slate-500">Recommandation & vérification</dt>
                        <dd className="mt-0.5 text-slate-800 dark:text-slate-200">{iss.recommendation}</dd>
                      </div>
                    </dl>

                    {/* Live Avant / Après Preview directly on the anomaly */}
                    <div className="mt-3.5 grid grid-cols-1 lg:grid-cols-2 gap-3 text-xs">
                      <div className="rounded-xl border border-rose-500/20 bg-rose-500/[0.03] p-3">
                        <p className="text-[11px] uppercase tracking-wider text-rose-700 dark:text-rose-400 font-semibold mb-1">
                          {lang === 'fr' ? 'Avant (actuel)' : 'Before (current)'}
                        </p>
                        <pre className="font-mono text-[11px] text-slate-700 dark:text-slate-300 whitespace-pre-wrap break-words leading-relaxed">
                          {liveBefore}
                        </pre>
                      </div>
                      <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/[0.04] p-3">
                        <p className="text-[11px] uppercase tracking-wider text-emerald-700 dark:text-emerald-400 font-semibold mb-1">
                          {lang === 'fr' ? 'Proposition Après en live' : 'Live After Proposal'}
                        </p>
                        <pre className="font-mono text-[11px] text-slate-900 dark:text-slate-100 whitespace-pre-wrap break-words leading-relaxed">
                          {liveAfter}
                        </pre>
                      </div>
                    </div>

                    <div className="mt-4 flex flex-wrap items-center justify-between gap-2 print:hidden">
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          disabled={busyIssueId === iss.id}
                          onClick={() => void openFixModalForIssue(iss, 'simple')}
                          className="inline-flex items-center gap-1.5 min-h-[38px] px-4 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold disabled:opacity-50"
                        >
                          <Sparkles className="w-3.5 h-3.5" />
                          <span>{busyIssueId === iss.id ? (lang === 'fr' ? 'Ouverture…' : 'Opening…') : (lang === 'fr' ? 'Corriger (4 options)' : 'Fix (4 options)')}</span>
                        </button>
                        <button
                          type="button"
                          disabled={busyIssueId === iss.id}
                          onClick={() => void openFixModalForIssue(iss, 'ai_expert')}
                          className="inline-flex items-center gap-1.5 min-h-[38px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-800"
                        >
                          <Bot className="w-3.5 h-3.5" />
                          <span>{lang === 'fr' ? `Expert IA (${unitAi} cr.)` : `AI Expert (${unitAi} cr.)`}</span>
                        </button>
                        {iss.fixStatus === 'applied' && (
                          <button
                            disabled={busyIssueId === iss.id}
                            onClick={() => changeIssueStatus(iss, 'rolled_back')}
                            className="inline-flex items-center gap-1.5 min-h-[38px] px-3.5 rounded-xl border border-amber-500/40 text-amber-700 dark:text-amber-300 text-xs font-medium hover:bg-amber-500/10"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                            <span>Rollback snapshot</span>
                          </button>
                        )}
                      </div>
                      <button
                        type="button"
                        disabled={busyIssueId === iss.id}
                        onClick={() => void openFixModalForIssue(iss, 'human_expert')}
                        className="inline-flex items-center gap-1.5 min-h-[38px] px-3 rounded-xl text-xs font-semibold text-indigo-700 dark:text-indigo-400 hover:bg-indigo-500/10"
                      >
                        <UserCheck className="w-3.5 h-3.5" />
                        <span>
                          {lang === 'fr'
                            ? `Expert Humain (${formatMoneyConverted(unitUsd, 'USD', localeCurrency, lang)})`
                            : `Human Expert (${formatMoneyConverted(unitUsd, 'USD', localeCurrency, lang)})`}
                        </span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        ) : (
          <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 p-10 text-center">
            <p className="text-sm text-slate-600 dark:text-slate-400">
              {lang === 'fr' ? 'Aucun audit enregistré pour ce site. Lancez votre premier Audit Complet.' : 'No audit recorded for this site yet.'}
            </p>
          </div>
        )
      )}

      {tab === 'dynamic' && (
        dyn ? (
          <div className="space-y-5">
            {/* Core Web Vitals Estimates */}
            <section className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              {[
                { label: 'LCP estimé (Largest Contentful Paint)', val: `${dyn.estimatedLcpSec}s`, ok: dyn.estimatedLcpSec <= 2.5 },
                { label: 'CLS estimé (Cumulative Layout Shift)', val: `${dyn.estimatedCls}`, ok: dyn.estimatedCls <= 0.1 },
                { label: 'INP estimé (Interaction to Next Paint)', val: `${dyn.estimatedInpMs} ms`, ok: dyn.estimatedInpMs <= 200 },
              ].map((m) => (
                <div key={m.label} className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-5">
                  <p className="text-xs text-slate-500">{m.label}</p>
                  <p className={`font-mono text-2xl font-semibold tabular-nums mt-2 ${m.ok ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400'}`}>
                    {m.val}
                  </p>
                  <p className="text-[11px] text-slate-500 mt-1">
                    {m.ok ? 'Zone recommandée' : 'À optimiser'} · Estimation statique
                  </p>
                </div>
              ))}
            </section>

            {/* JS & Rendering Risk Matrix */}
            <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                  <Code2 className="w-4 h-4 text-teal-500" />
                  <span>{lang === 'fr' ? 'Diagnostic de rendu JavaScript & SPA' : 'JavaScript & SPA Rendering Diagnostic'}</span>
                </h2>
                <span
                  className={`text-xs font-medium px-2.5 py-1 rounded-lg ${
                    dyn.htmlVsJsRisk === 'high'
                      ? 'bg-rose-500/10 text-rose-600 dark:text-rose-400'
                      : dyn.htmlVsJsRisk === 'medium'
                        ? 'bg-amber-500/10 text-amber-600 dark:text-amber-400'
                        : 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                  }`}
                >
                  Risque HTML vs JS : {dyn.htmlVsJsRisk === 'high' ? 'Élevé' : dyn.htmlVsJsRisk === 'medium' ? 'Modéré' : 'Faible'}
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                <div className="rounded-xl bg-slate-50 dark:bg-slate-900/70 p-3 border border-slate-200/70 dark:border-slate-800">
                  <p className="text-slate-500">Mode SPA détecté</p>
                  <p className="font-semibold text-slate-900 dark:text-white mt-1">{dyn.spaDetected ? 'Oui (risque rendu)' : 'Non (SSR / HTML)'}</p>
                </div>
                <div className="rounded-xl bg-slate-50 dark:bg-slate-900/70 p-3 border border-slate-200/70 dark:border-slate-800">
                  <p className="text-slate-500">Scripts bloquants</p>
                  <p className="font-mono font-semibold text-slate-900 dark:text-white mt-1">{dyn.renderBlockingScripts}</p>
                </div>
                <div className="rounded-xl bg-slate-50 dark:bg-slate-900/70 p-3 border border-slate-200/70 dark:border-slate-800">
                  <p className="text-slate-500">CSS bloquants</p>
                  <p className="font-mono font-semibold text-slate-900 dark:text-white mt-1">{dyn.renderBlockingStyles}</p>
                </div>
                <div className="rounded-xl bg-slate-50 dark:bg-slate-900/70 p-3 border border-slate-200/70 dark:border-slate-800">
                  <p className="text-slate-500">JS externe / inline</p>
                  <p className="font-mono font-semibold text-slate-900 dark:text-white mt-1">
                    {dyn.externalScriptsCount} ext · {dyn.inlineJsKb} Ko
                  </p>
                </div>
                <div className="rounded-xl bg-slate-50 dark:bg-slate-900/70 p-3 border border-slate-200/70 dark:border-slate-800">
                  <p className="text-slate-500">Formats images modernes</p>
                  <p className="font-mono font-semibold text-slate-900 dark:text-white mt-1">{dyn.modernImagePct}% WebP/AVIF</p>
                </div>
                <div className="rounded-xl bg-slate-50 dark:bg-slate-900/70 p-3 border border-slate-200/70 dark:border-slate-800">
                  <p className="text-slate-500">Dimensions img (CLS)</p>
                  <p className="font-mono font-semibold text-slate-900 dark:text-white mt-1">{dyn.explicitImgDimensionsPct}% explicites</p>
                </div>
                <div className="rounded-xl bg-slate-50 dark:bg-slate-900/70 p-3 border border-slate-200/70 dark:border-slate-800">
                  <p className="text-slate-500">Sauts H1→H6 / Langue</p>
                  <p className="font-mono font-semibold text-slate-900 dark:text-white mt-1">
                    {dyn.headingJumps} saut(s) · {dyn.docLang || 'non défini'}
                  </p>
                </div>
                <div className="rounded-xl bg-slate-50 dark:bg-slate-900/70 p-3 border border-slate-200/70 dark:border-slate-800">
                  <p className="text-slate-500">Compression / Contenu mixte</p>
                  <p className="font-mono font-semibold text-slate-900 dark:text-white mt-1">
                    {dyn.compressionEncoding || 'none'} · {dyn.mixedContentCount} mixte
                  </p>
                </div>
              </div>

              <div className="text-xs flex flex-wrap items-center gap-x-4 gap-y-2 pt-2 border-t border-slate-100 dark:border-slate-800 text-slate-600 dark:text-slate-300">
                <span>
                  <strong>Technologies / CMS détectés :</strong>{' '}
                  {dyn.frameworkHints.length ? dyn.frameworkHints.join(', ') : 'HTML standard / non signature'}
                </span>
                <span>·</span>
                <span>
                  <strong>Cache-Control :</strong> <code className="font-mono">{dyn.cacheControlHeader || 'absent'}</code>
                </span>
                <span>·</span>
                <span>
                  <strong>Fallback &lt;noscript&gt; :</strong> {dyn.noscriptFallback ? 'Présent' : 'Absent'}
                </span>
              </div>
            </section>
          </div>
        ) : (
          <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 p-10 text-center space-y-2">
            <FileText className="w-7 h-7 text-teal-500 mx-auto" />
            <p className="text-sm text-slate-600 dark:text-slate-400">
              {lang === 'fr'
                ? 'Cet audit antérieur ne contient pas encore la couche dynamique. Cliquez sur « Audit Complet & Dynamique ».'
                : 'This older audit lacks dynamic JS metrics. Click "Full Static & Dynamic Audit".'}
            </p>
          </div>
        )
      )}

      {tab === 'pages' && (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
              <Globe className="w-4 h-4 text-teal-500" />
              <span>{lang === 'fr' ? 'Pages internes clés échantillonnées' : 'Key Sampled Internal Pages'}</span>
            </h2>
            <span className="text-xs font-mono text-slate-500">{dyn?.sampledPages?.length || 0} URL</span>
          </div>
          {dyn?.sampledPages && dyn.sampledPages.length > 0 ? (
            <div className="overflow-x-auto gseo-scroll max-h-[420px]">
              <table className="w-full text-left text-xs">
                <thead className="text-slate-500 border-b border-slate-100 dark:border-slate-800">
                  <tr>
                    <th className="py-2.5 px-5 font-medium">URL</th>
                    <th className="py-2.5 px-3 font-medium">HTTP</th>
                    <th className="py-2.5 px-3 font-medium text-right">Temps</th>
                    <th className="py-2.5 px-3 font-medium text-right">Mots</th>
                    <th className="py-2.5 px-3 font-medium text-right">Title</th>
                    <th className="py-2.5 px-3 font-medium text-right">Meta</th>
                    <th className="py-2.5 px-3 font-medium text-right">H1</th>
                    <th className="py-2.5 px-3 font-medium">Canonical</th>
                    <th className="py-2.5 px-3 font-medium">JSON-LD</th>
                    <th className="py-2.5 px-5 font-medium text-right">ALT manq.</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                  {dyn.sampledPages.map((p) => (
                    <tr key={p.url}>
                      <td className="py-2.5 px-5 font-mono text-slate-900 dark:text-white truncate max-w-[260px]">{p.url}</td>
                      <td className="py-2.5 px-3 font-mono tabular-nums">{p.httpStatus || 'ERR'}</td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums">{p.loadMs} ms</td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums">{p.wordCount}</td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums">{p.titleLength}</td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums">{p.metaLength}</td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums">{p.h1Count}</td>
                      <td className="py-2.5 px-3">{p.hasCanonical ? 'OK' : 'Non'}</td>
                      <td className="py-2.5 px-3">{p.hasJsonLd ? 'OK' : 'Non'}</td>
                      <td className="py-2.5 px-5 text-right font-mono tabular-nums">{p.imgMissingAlt}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="p-8 text-center text-xs text-slate-500">
              {lang === 'fr'
                ? 'Lancez un « Audit Complet & Dynamique » pour échantillonner les pages internes clés du site.'
                : 'Run a "Full Static & Dynamic Audit" to inspect key internal pages.'}
            </p>
          )}
        </div>
      )}

      {tab === 'crawler' && (
        <div className="space-y-5">
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                <Radar className="w-4 h-4 text-teal-500" />
                <span>{lang === 'fr' ? 'Explorateur multi-pages sécurisé' : 'Secure multi-page crawler'}</span>
              </h2>
              <p className="text-xs text-slate-500 mt-1">
                {lang === 'fr'
                  ? 'Découvre automatiquement le plan du site, les consignes d’indexation et vos liens internes sans stocker le code source brut.'
                  : 'Automatically discovers your sitemap, indexing rules, and internal links without storing raw source code.'}
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <select
                value={maxUrls}
                onChange={(e) => setMaxUrls(Number(e.target.value))}
                className="min-h-[42px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-xs font-mono"
              >
                <option value={4}>Max 4 URL</option>
                <option value={6}>Max 6 URL</option>
                <option value={10}>Max 10 URL</option>
                <option value={15}>Max 15 URL</option>
              </select>
              <button
                onClick={handleRunCrawl}
                disabled={!site || crawling}
                className="min-h-[42px] px-4 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-medium disabled:opacity-60 whitespace-nowrap"
              >
                {crawling ? 'Crawl en cours…' : 'Lancer le crawl'}
              </button>
            </div>
          </div>

          {crawlMsg && <p className="text-xs text-teal-600 dark:text-teal-400">{crawlMsg}</p>}

          {crawlDiff && previousCrawl && latestCrawl && (
            <div className="rounded-2xl border border-teal-500/30 bg-teal-50/40 dark:bg-teal-950/20 p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                  <GitCompare className="w-4 h-4 text-teal-600" />
                  <span>
                    {lang === 'fr'
                      ? 'Comparaison Crawl A (dernier) vs Crawl B (précédent)'
                      : 'Crawl A (latest) vs Crawl B (previous) diff'}
                  </span>
                </h3>
                <span className="text-[11px] font-mono text-slate-500">
                  {new Date(previousCrawl.createdAt).toLocaleDateString()} → {new Date(latestCrawl.createdAt).toLocaleDateString()}
                </span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                <div className="rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-slate-800 p-3">
                  <p className="text-slate-500">{lang === 'fr' ? 'Delta pages' : 'Pages delta'}</p>
                  <p className="font-mono text-base font-bold text-slate-900 dark:text-white">
                    {crawlDiff.deltaPages > 0 ? `+${crawlDiff.deltaPages}` : crawlDiff.deltaPages}
                  </p>
                </div>
                <div className="rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-slate-800 p-3">
                  <p className="text-slate-500">{lang === 'fr' ? 'Delta orphelines' : 'Orphans delta'}</p>
                  <p className="font-mono text-base font-bold text-slate-900 dark:text-white">
                    {crawlDiff.deltaOrphans > 0 ? `+${crawlDiff.deltaOrphans}` : crawlDiff.deltaOrphans}
                  </p>
                </div>
                <div className="rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-slate-800 p-3">
                  <p className="text-slate-500">{lang === 'fr' ? 'Contenus modifiés' : 'Changed content'}</p>
                  <p className="font-mono text-base font-bold text-amber-600 dark:text-amber-400">
                    {crawlDiff.changedHashCount}
                  </p>
                </div>
                <div className="rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-slate-800 p-3">
                  <p className="text-slate-500">{lang === 'fr' ? 'URL ajoutées / retirées' : 'Added / removed URLs'}</p>
                  <p className="font-mono text-base font-bold text-slate-900 dark:text-white">
                    +{crawlDiff.addedUrls.length} / -{crawlDiff.removedUrls.length}
                  </p>
                </div>
              </div>
              {(crawlDiff.addedUrls.length > 0 || crawlDiff.removedUrls.length > 0) && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-[11px] font-mono">
                  {crawlDiff.addedUrls.length > 0 && (
                    <div className="rounded-xl bg-white dark:bg-[#0F1623] border border-emerald-200/70 dark:border-emerald-900/50 p-3 space-y-1">
                      <p className="font-sans font-semibold text-emerald-700 dark:text-emerald-400">
                        {lang === 'fr' ? 'Nouvelles URL' : 'New URLs'}
                      </p>
                      {crawlDiff.addedUrls.slice(0, 6).map((u) => (
                        <p key={u} className="truncate text-slate-700 dark:text-slate-300">+ {u}</p>
                      ))}
                    </div>
                  )}
                  {crawlDiff.removedUrls.length > 0 && (
                    <div className="rounded-xl bg-white dark:bg-[#0F1623] border border-rose-200/70 dark:border-rose-900/50 p-3 space-y-1">
                      <p className="font-sans font-semibold text-rose-700 dark:text-rose-400">
                        {lang === 'fr' ? 'URL retirées' : 'Removed URLs'}
                      </p>
                      {crawlDiff.removedUrls.slice(0, 6).map((u) => (
                        <p key={u} className="truncate text-slate-700 dark:text-slate-300">- {u}</p>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {latestCrawl ? (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] overflow-hidden">
              <div className="px-5 py-3.5 border-b border-slate-100 dark:border-slate-800 flex flex-wrap gap-x-3 gap-y-1 text-xs text-slate-500">
                <span className="font-medium text-slate-900 dark:text-white">{latestCrawl.pagesCrawled} pages</span>
                <span>·</span>
                <span>Orphelines : {latestCrawl.orphanCount}</span>
                <span>·</span>
                <span>Titres dupliqués : {latestCrawl.duplicateTitlesCount}</span>
                <span>·</span>
                <span>Contenu faible : {latestCrawl.thinContentCount}</span>
                <span>·</span>
                <span>robots.txt : {latestCrawl.robotsTxtOk ? 'OK' : 'Absent'}</span>
                <span>·</span>
                <span>Sitemap URLs : {latestCrawl.sitemapUrlsFound}</span>
                <span>·</span>
                <span>Chaînes redirect : {latestCrawl.redirectChainsCount}</span>
              </div>
              <div className="overflow-x-auto gseo-scroll max-h-[420px]">
                <table className="w-full text-left text-xs">
                  <thead className="text-slate-500 border-b border-slate-100 dark:border-slate-800">
                    <tr>
                      <th className="py-2.5 px-5 font-medium">URL</th>
                      <th className="py-2.5 px-3 font-medium">HTTP</th>
                      <th className="py-2.5 px-3 font-medium">Mots</th>
                      <th className="py-2.5 px-3 font-medium">Canonical</th>
                      <th className="py-2.5 px-3 font-medium">{lang === 'fr' ? 'Empreinte' : 'Signature'}</th>
                      <th className="py-2.5 px-5 font-medium text-right">Temps</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                    {latestCrawl.pages.map((p) => (
                      <tr key={p.url}>
                        <td className="py-2.5 px-5 font-mono text-slate-900 dark:text-white truncate max-w-[260px]">{p.url}</td>
                        <td className="py-2.5 px-3 font-mono tabular-nums">{p.httpStatus || 'ERR'}</td>
                        <td className="py-2.5 px-3 font-mono tabular-nums">{p.wordCount}</td>
                        <td className="py-2.5 px-3">{p.canonicalPresent ? 'OK' : 'Non'}</td>
                        <td className="py-2.5 px-3 font-mono text-slate-500">{p.contentHash ? `${p.contentHash.slice(0, 10)}…` : '—'}</td>
                        <td className="py-2.5 px-5 text-right font-mono tabular-nums text-slate-500">{p.loadMs} ms</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ) : (
            <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 p-10 text-center text-sm text-slate-500">
              Aucun crawl multi-URL exécuté pour ce site. Cliquez sur « Lancer le crawl ».
            </div>
          )}
        </div>
      )}

      {tab === 'autopilot' && (
        <div className="space-y-6">
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-5 space-y-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                Mode Autopilot du projet : {project?.name || 'Projet par défaut'}
              </h2>
              <p className="text-xs text-slate-500 mt-1">
                Workflow obligatoire : Détection → preuve → gravité → recommandation → prévisualisation → autorisation → snapshot → application → vérification → journalisation → rollback.
              </p>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {([
                { id: 'assisted', title: 'Assisté', desc: 'Validation humaine systématique avant toute application.' },
                { id: 'safe_auto', title: 'Automatique sécurisé', desc: 'Auto uniquement sur tâches bénignes (ALT, meta). Actions sensibles bloquées.' },
                { id: 'advanced', title: 'Autopilot avancé', desc: 'Exécution automatisée encadrée par scopes & snapshot rollback.' },
              ] as const).map((m) => (
                <button
                  key={m.id}
                  disabled={!project || savingMode}
                  onClick={() => handleModeChange(m.id)}
                  className={`text-left p-4 rounded-xl border transition-colors ${
                    project?.autopilotMode === m.id
                      ? 'border-teal-500 bg-teal-500/8'
                      : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/40'
                  }`}
                >
                  <p className="text-sm font-semibold text-slate-900 dark:text-white">{m.title}</p>
                  <p className="text-xs text-slate-500 mt-1">{m.desc}</p>
                </button>
              ))}
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-100 dark:border-slate-800">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Historique d’exécution Autopilot</h3>
            </div>
            <div className="divide-y divide-slate-100 dark:divide-slate-800/70 text-xs gseo-scroll max-h-[380px] pr-1">
              {autopilotRuns.length === 0 ? (
                <p className="p-5 text-slate-500">Aucune transition enregistrée pour ce site.</p>
              ) : (
                autopilotRuns.map((run) => (
                  <div key={run.id} className="px-5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                    <div>
                      <span className="font-medium text-slate-900 dark:text-white">{run.step}</span>
                      <span className="text-slate-400 mx-1.5">·</span>
                      <span className="text-slate-600 dark:text-slate-400">{run.note}</span>
                    </div>
                    <span className="font-mono text-slate-500 shrink-0">{run.actor} · {run.mode}</span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {tab === 'repairs' && (
        <FixEnginePanel
          site={site}
          latestAudit={latest}
          isAdmin={isAdmin}
          lang={lang}
          onRefreshAudit={onRefresh}
          onOpenFeexPay={onOpenFeexPay}
        />
      )}

      {(tab === 'pagespeed' || tab === 'images' || tab === 'scheduled') && site && (
        <AuditExtrasPanel
          site={site}
          mode={tab}
          initialScheduled={scheduledAudits}
          onRefreshBootstrap={onRefresh}
          lang={lang}
        />
      )}

      {tab === 'radar' && (
        latest?.insightRadar && latest.insightRadar.length > 0 ? (
          <InsightRadarCard
            axes={latest.insightRadar}
            issues={latest.issues || []}
            reportLang={reportLang}
          />
        ) : (
          <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 p-10 text-center text-sm text-slate-500">
            {lang === 'fr'
              ? 'Lancez un audit complet pour afficher le Radar 6 Axes et les gains rapides.'
              : 'Run a full audit to display the 6-Axis Radar and quick wins.'}
          </div>
        )
      )}

      {tab === 'checklist' && (
        latest?.quickChecklist && latest.quickChecklist.length > 0 ? (
          <QuickChecklistPanel
            items={latest.quickChecklist}
            prominence={latest.keywordProminence || []}
            reportLang={reportLang}
          />
        ) : (
          <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 p-10 text-center text-sm text-slate-500">
            {lang === 'fr'
              ? 'Lancez un audit pour générer la check-list actionnable et la proéminence sémantique.'
              : 'Run an audit to generate the actionable checklist and keyword prominence table.'}
          </div>
        )
      )}

      {tab === 'video' && (
        <div className="space-y-5">
          <form
            onSubmit={handleRunYouTubeAudit}
            className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-5 space-y-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                <Video className="w-4 h-4 text-rose-500" />
                <span>{lang === 'fr' ? 'Studio Vidéo — Diagnostic de vidéo & chaîne' : 'Video Studio — Video & channel audit'}</span>
              </h2>
              <span className="text-[11px] text-slate-500">
                {lang === 'fr'
                  ? 'Métadonnées publiques en direct · enrichissement temps réel si clé serveur active'
                  : 'Live public metadata · real-time enrichment when server key is active'}
              </span>
            </div>
            <div className="flex flex-col sm:flex-row gap-2.5">
              <input
                type="text"
                inputMode="url"
                value={ytUrl}
                onChange={(e) => setYtUrl(e.target.value)}
                placeholder="https://www.youtube.com/watch?v=... ou https://youtube.com/@chaine"
                className="flex-1 min-h-[42px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3.5 text-sm text-slate-900 dark:text-white"
              />
              <button
                type="submit"
                disabled={ytBusy || !ytUrl.trim()}
                className="min-h-[42px] px-5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold disabled:opacity-60 whitespace-nowrap"
              >
                {ytBusy ? (lang === 'fr' ? 'Analyse…' : 'Analyzing…') : (lang === 'fr' ? 'Analyser la vidéo' : 'Analyze video')}
              </button>
            </div>
            {ytError && <p className="text-xs text-rose-600 dark:text-rose-400">{ytError}</p>}
          </form>

          {ytReport ? (
            <YouTubeStudioCard report={ytReport} />
          ) : (
            <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 p-10 text-center text-sm text-slate-500">
              {lang === 'fr'
                ? 'Collez un lien YouTube (vidéo, Short ou chaîne) pour obtenir l’aperçu miniature, le score titre, la structure et la check-list d’optimisation.'
                : 'Paste a YouTube link (video, Short, or channel) to get thumbnail preview, title score, structure, and optimization checklist.'}
            </div>
          )}
        </div>
      )}

      {tab === 'links' && (
        <div className="space-y-5">
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                <Link2 className="w-4 h-4 text-teal-500" />
                <span>{lang === 'fr' ? 'Liens & Partenariats — CRM réel' : 'Links & Partnerships — Real CRM'}</span>
              </h2>
              <span className="text-[11px] text-slate-500">
                {lang === 'fr'
                  ? 'Aucun lien inventé : ajoutez vos partenaires ou importez votre export Search Console.'
                  : 'Zero fabricated links: add real partners or import your Search Console export.'}
              </span>
            </div>

            <form onSubmit={handleAddProspect} className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
              <input
                type="text"
                required
                value={prospectDomain}
                onChange={(e) => setProspectDomain(e.target.value)}
                placeholder="domaine-partenaire.com"
                className="min-h-[40px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-xs"
              />
              <input
                type="email"
                value={prospectEmail}
                onChange={(e) => setProspectEmail(e.target.value)}
                placeholder="contact@domaine.com"
                className="min-h-[40px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-xs"
              />
              <input
                type="text"
                value={prospectAnchor}
                onChange={(e) => setProspectAnchor(e.target.value)}
                placeholder={lang === 'fr' ? 'Ancre souhaitée' : 'Target anchor'}
                className="min-h-[40px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-xs"
              />
              <button
                type="submit"
                disabled={!site}
                className="min-h-[40px] px-4 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold disabled:opacity-60"
              >
                {lang === 'fr' ? 'Ajouter au pipeline' : 'Add to pipeline'}
              </button>
            </form>

            <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-slate-800">
              <label className="text-xs font-medium text-slate-600 dark:text-slate-400">
                {lang === 'fr'
                  ? 'Import rapide CSV (1 domaine par ligne ou colonne 1 de votre export Search Console)'
                  : 'Quick CSV import (1 domain per line or column 1 of your Search Console export)'}
              </label>
              <div className="flex flex-col sm:flex-row gap-2">
                <textarea
                  value={prospectCsv}
                  onChange={(e) => setProspectCsv(e.target.value)}
                  rows={2}
                  placeholder={'media-local.bj\nblog-expert.fr'}
                  className="flex-1 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-xs font-mono"
                />
                <button
                  type="button"
                  onClick={handleImportProspectsCsv}
                  disabled={!site || !prospectCsv.trim()}
                  className="min-h-[40px] px-4 rounded-xl border border-teal-500 text-teal-700 dark:text-teal-300 hover:bg-teal-50 dark:hover:bg-teal-950/30 text-xs font-semibold disabled:opacity-50 shrink-0"
                >
                  {lang === 'fr' ? 'Importer la liste' : 'Import list'}
                </button>
              </div>
              {prospectMsg && <p className="text-xs text-teal-600 dark:text-teal-400">{prospectMsg}</p>}
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] overflow-hidden">
            {prospectsLoading ? (
              <div className="p-8 text-center text-xs text-slate-500">{lang === 'fr' ? 'Chargement…' : 'Loading…'}</div>
            ) : prospects.length === 0 ? (
              <div className="p-10 text-center text-sm text-slate-500">
                {lang === 'fr'
                  ? 'Aucun domaine enregistré pour ce site. Ajoutez vos partenaires ci-dessus.'
                  : 'No domains saved for this site yet. Add your partners above.'}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="text-slate-500 border-b border-slate-100 dark:border-slate-800">
                    <tr>
                      <th className="py-2.5 px-5 font-medium">{lang === 'fr' ? 'Domaine' : 'Domain'}</th>
                      <th className="py-2.5 px-3 font-medium">Contact</th>
                      <th className="py-2.5 px-3 font-medium">{lang === 'fr' ? 'Ancre' : 'Anchor'}</th>
                      <th className="py-2.5 px-3 font-medium">Source</th>
                      <th className="py-2.5 px-3 font-medium">{lang === 'fr' ? 'Statut' : 'Status'}</th>
                      <th className="py-2.5 px-5 font-medium text-right">{lang === 'fr' ? 'Action' : 'Action'}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                    {prospects.map((p) => (
                      <tr key={p.id}>
                        <td className="py-2.5 px-5 font-mono text-slate-900 dark:text-white">{p.domain}</td>
                        <td className="py-2.5 px-3 text-slate-500">{p.contactEmail || '—'}</td>
                        <td className="py-2.5 px-3 text-slate-700 dark:text-slate-300">{p.anchorPlanned || '—'}</td>
                        <td className="py-2.5 px-3 text-slate-500">{p.source === 'gsc_import' ? 'Import GSC' : p.source}</td>
                        <td className="py-2.5 px-3">
                          <select
                            value={p.status}
                            onChange={(e) => handleUpdateProspectStatus(p.id, e.target.value as LinkProspectRecord['status'])}
                            className="rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2 py-1 text-xs"
                          >
                            <option value="to_contact">{lang === 'fr' ? 'À contacter' : 'To contact'}</option>
                            <option value="contacted">{lang === 'fr' ? 'Contacté' : 'Contacted'}</option>
                            <option value="acquired">{lang === 'fr' ? 'Obtenu' : 'Acquired'}</option>
                            <option value="lost">{lang === 'fr' ? 'Perdu' : 'Lost'}</option>
                          </select>
                        </td>
                        <td className="py-2.5 px-5 text-right">
                          <button
                            type="button"
                            onClick={() => handleDeleteProspect(p.id)}
                            aria-label="Supprimer"
                            className="inline-flex items-center justify-center p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* 4-Mode Interactive Fix Studio Modal triggered from any Audit anomaly */}
      <FixStudioModal
        open={Boolean(studioModalItem)}
        item={studioModalItem}
        site={site}
        lang={lang}
        initialMode={studioModalMode}
        studioAvailable={Boolean(fixState?.studioAvailable)}
        hasLiveConnector={Boolean(fixState?.hasLiveConnector)}
        creditsBalance={fixState?.creditsBalance ?? 0}
        onClose={() => setStudioModalItem(null)}
        onUpdated={async (updatedItem) => {
          if (updatedItem) setStudioModalItem(updatedItem);
          await refreshFixState();
          onRefresh();
        }}
        onMissionCreated={(msn) => {
          setAuditNotice(
            lang === 'fr'
              ? `Mission #${msn.id} créée (${formatMoneyConverted(msn.quotedPriceUsd, 'USD', localeCurrency, lang)}). Retrouvez le suivi & chat expert dans l’onglet Réparations.`
              : `Mission #${msn.id} created (${formatMoneyConverted(msn.quotedPriceUsd, 'USD', localeCurrency, lang)}). Track progress & chat in the Repairs tab.`
          );
          setTab('repairs');
        }}
        onOpenFeexPay={onOpenFeexPay}
      />

      {/* Batch Per-Fix Pricing & Vault Checkout Modal */}
      <BatchSelectionCheckoutModal
        open={batchModalMode !== null}
        mode={batchModalMode || 'ai'}
        items={fixState?.items || []}
        initialSelectedIds={checkedIssueIds
          .map((id) => fixByIssueId.get(id)?.id)
          .filter((x): x is string => Boolean(x))}
        site={site}
        lang={lang}
        studioAvailable={Boolean(fixState?.studioAvailable)}
        hasLiveConnector={Boolean(fixState?.hasLiveConnector)}
        creditsBalance={fixState?.creditsBalance ?? 0}
        onClose={() => setBatchModalMode(null)}
        onCompletedAi={async (processedCount, creditsCharged) => {
          setAuditNotice(
            lang === 'fr'
              ? `Expert IA terminé : ${processedCount} correction(s) optimisée(s) (${creditsCharged} crédits).`
              : `AI Expert done: ${processedCount} fix(es) upgraded (${creditsCharged} credits).`
          );
          setCheckedIssueIds([]);
          await refreshFixState();
          onRefresh();
        }}
        onCompletedHuman={async (mission) => {
          setAuditNotice(
            lang === 'fr'
              ? `Mission #${mission.id} transmise à nos experts (${formatMoneyConverted(mission.quotedPriceUsd, 'USD', localeCurrency, lang)}).`
              : `Mission #${mission.id} submitted to experts (${formatMoneyConverted(mission.quotedPriceUsd, 'USD', localeCurrency, lang)}).`
          );
          setCheckedIssueIds([]);
          setTab('repairs');
          await refreshFixState();
          onRefresh();
        }}
        onOpenFeexPay={onOpenFeexPay}
      />
    </div>
  );
};
