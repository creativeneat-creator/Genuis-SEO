import React, { useState } from 'react';
import { Check, Download, Radar, RefreshCw, RotateCcw, ShieldAlert } from 'lucide-react';
import type {
  AuditIssue,
  AuditReport,
  AutopilotMode,
  AutopilotRun,
  CrawlJob,
  Lang,
  ProjectRecord,
  SiteRecord,
} from '../../../shared/types';
import { api } from '../../lib/api';

interface AuditViewProps {
  lang: Lang;
  site?: SiteRecord;
  project?: ProjectRecord;
  audits: AuditReport[];
  crawlJobs: CrawlJob[];
  autopilotRuns: AutopilotRun[];
  auditing: boolean;
  onRunAudit: () => void;
  onRefresh: () => void;
}

export const AuditView: React.FC<AuditViewProps> = ({
  lang,
  site,
  project,
  audits,
  crawlJobs,
  autopilotRuns,
  auditing,
  onRunAudit,
  onRefresh,
}) => {
  const [tab, setTab] = useState<'express' | 'crawler' | 'autopilot'>('express');
  const [filter, setFilter] = useState<'all' | 'critical' | 'warning' | 'info'>('all');
  const [busyIssueId, setBusyIssueId] = useState<string | null>(null);
  const [crawling, setCrawling] = useState(false);
  const [maxUrls, setMaxUrls] = useState(6);
  const [crawlMsg, setCrawlMsg] = useState('');
  const [savingMode, setSavingMode] = useState(false);

  const latest = audits[0];
  const latestCrawl = crawlJobs[0];
  const issues = (latest?.issues || []).filter((i) => filter === 'all' || i.severity === filter);

  const changeIssueStatus = async (issue: AuditIssue, status: AuditIssue['fixStatus']) => {
    setBusyIssueId(issue.id);
    try {
      await api.updateIssueStatus(issue.id, status);
      onRefresh();
    } finally {
      setBusyIssueId(null);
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
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-semibold text-slate-900 dark:text-white">
            {lang === 'fr' ? 'Audit Express, Search Crawler & Autopilot' : 'Express Audit, Search Crawler & Autopilot'}
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
            {lang === 'fr'
              ? 'Exploration HTML réelle anti-SSRF · Zéro HTML brut en base Supabase (exports Backblaze B2)'
              : 'Live anti-SSRF HTML crawler · Zero raw HTML inside Supabase (reports on Backblaze B2)'}
          </p>
        </div>
        <button
          onClick={onRunAudit}
          disabled={!site || auditing}
          className="inline-flex items-center justify-center gap-2 min-h-[44px] px-5 rounded-xl bg-teal-600 hover:bg-teal-700 disabled:opacity-60 text-white text-sm font-medium whitespace-nowrap"
        >
          <RefreshCw className={`w-4 h-4 ${auditing ? 'animate-spin' : ''}`} />
          <span>{auditing ? (lang === 'fr' ? 'Exploration…' : 'Crawling…') : (lang === 'fr' ? 'Lancer un Audit Express' : 'Run Express Audit')}</span>
        </button>
      </div>

      {/* Sub-navigation */}
      <div className="flex flex-wrap gap-2 border-b border-slate-200 dark:border-slate-800 pb-3">
        {([
          { id: 'express', label: 'Audit Express & Technique' },
          { id: 'crawler', label: 'Search Crawler multi-URL' },
          { id: 'autopilot', label: 'Autopilot (11 étapes)' },
        ] as const).map((item) => (
          <button
            key={item.id}
            onClick={() => setTab(item.id)}
            className={`min-h-[40px] px-4 rounded-xl text-sm font-medium transition-colors whitespace-nowrap ${
              tab === item.id
                ? 'bg-teal-600 text-white'
                : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/70'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {tab === 'express' && (
        latest ? (
          <>
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-5">
              <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-100 dark:border-slate-800">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                  <span className="font-semibold text-slate-900 dark:text-white font-mono tabular-nums text-sm">
                    {latest.seoScore}/100
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>{latest.source === 'crawler_live' ? 'Crawler en direct' : 'Diagnostic structurel'}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">{latest.loadSpeedMs} ms</span>
                  <span aria-hidden="true">·</span>
                  <span>{Math.round(latest.summary.htmlBytes / 1024)} Ko inspectés</span>
                  <span aria-hidden="true">·</span>
                  <span>{latest.summary.hreflangCount || 0} hreflang</span>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[11px] font-mono text-slate-400 truncate max-w-full mr-1">
                    B2: {latest.reportB2Key}
                  </span>
                  <button
                    type="button"
                    onClick={() => api.downloadProtectedFile(`/api/audit/${encodeURIComponent(latest.id)}/export?format=json`, `audit-${latest.id}.json`)}
                    className="inline-flex items-center gap-1.5 min-h-[34px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 text-[11px] font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
                  >
                    <Download className="w-3 h-3" />
                    <span>Export JSON</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => api.downloadProtectedFile(`/api/audit/${encodeURIComponent(latest.id)}/export?format=csv`, `audit-${latest.id}.csv`)}
                    className="inline-flex items-center gap-1.5 min-h-[34px] px-3 rounded-lg border border-teal-500/40 text-[11px] font-medium text-teal-700 dark:text-teal-300 hover:bg-teal-500/10 whitespace-nowrap"
                  >
                    <Download className="w-3 h-3" />
                    <span>Export CSV</span>
                  </button>
                </div>
              </div>
              {latest.summary.fetchNote && (
                <p className="mt-3 text-xs text-slate-600 dark:text-slate-400">{latest.summary.fetchNote}</p>
              )}
              <div className="mt-4 grid grid-cols-2 sm:grid-cols-4 gap-3">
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
            </div>

            <div className="flex flex-wrap items-center gap-1.5 p-1 bg-slate-100 dark:bg-slate-900 rounded-xl w-fit">
              {(['all', 'critical', 'warning', 'info'] as const).map((sev) => (
                <button
                  key={sev}
                  onClick={() => setFilter(sev)}
                  className={`px-3 py-2 min-h-[38px] text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
                    filter === sev
                      ? 'bg-white dark:bg-[#0F1623] text-slate-900 dark:text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {sev === 'all' ? 'Tout' : sev === 'critical' ? 'Critiques' : sev === 'warning' ? 'Avertissements' : 'Infos'}
                </button>
              ))}
            </div>

            <div className="space-y-3">
              {issues.map((iss) => (
                <div
                  key={iss.id}
                  className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-5"
                >
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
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
                        <span className="text-slate-500 dark:text-slate-400">
                          {iss.fixStatus === 'applied' ? 'Appliqué' : iss.fixStatus === 'rolled_back' ? 'Annulé (rollback)' : iss.fixStatus === 'pending_approval' ? 'Validation humaine requise' : iss.fixStatus === 'previewed' ? 'Prévisualisé' : 'Détecté'}
                        </span>
                      </div>
                      <h3 className="text-sm sm:text-base font-semibold text-slate-900 dark:text-white">{iss.title}</h3>
                      <p className="text-xs font-mono text-slate-500 break-all">{iss.targetUrl}</p>
                    </div>
                    {iss.requiresHumanApproval && iss.fixStatus !== 'applied' && (
                      <span className="inline-flex items-center gap-1.5 text-xs text-amber-600 dark:text-amber-400 shrink-0">
                        <ShieldAlert className="w-3.5 h-3.5" />
                        Validation humaine
                      </span>
                    )}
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

                  {iss.proposedPatch && (
                    <pre className="mt-3 p-3 rounded-xl bg-slate-950 text-teal-300 text-[11px] font-mono overflow-x-auto">
                      {iss.proposedPatch}
                    </pre>
                  )}

                  <div className="mt-4 flex flex-wrap gap-2">
                    {iss.fixStatus !== 'applied' && (
                      <button
                        disabled={busyIssueId === iss.id}
                        onClick={() => changeIssueStatus(iss, 'applied')}
                        className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-xs font-medium disabled:opacity-50"
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>{iss.requiresHumanApproval ? 'Approuver & appliquer' : 'Appliquer (snapshot prêt)'}</span>
                      </button>
                    )}
                    {iss.fixStatus === 'applied' && (
                      <button
                        disabled={busyIssueId === iss.id}
                        onClick={() => changeIssueStatus(iss, 'rolled_back')}
                        className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-800"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>Rollback snapshot</span>
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </>
        ) : (
          <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 p-10 text-center">
            <p className="text-sm text-slate-600 dark:text-slate-400">
              {lang === 'fr' ? 'Aucun audit enregistré pour ce site. Lancez votre premier Audit Express.' : 'No audit recorded for this site yet.'}
            </p>
          </div>
        )
      )}

      {tab === 'crawler' && (
        <div className="space-y-5">
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                <Radar className="w-4 h-4 text-teal-500" />
                <span>Search Crawler multi-URL borné (anti-SSRF)</span>
              </h2>
              <p className="text-xs text-slate-500 mt-1">
                Découvre sitemap.xml, robots.txt et liens internes. Empreinte SHA-256 uniquement — aucun HTML brut enregistré. HTML brut inspecté sans exécution JavaScript navigateur headless.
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
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="text-slate-500 border-b border-slate-100 dark:border-slate-800">
                    <tr>
                      <th className="py-2.5 px-5 font-medium">URL</th>
                      <th className="py-2.5 px-3 font-medium">HTTP</th>
                      <th className="py-2.5 px-3 font-medium">Mots</th>
                      <th className="py-2.5 px-3 font-medium">Canonical</th>
                      <th className="py-2.5 px-3 font-medium">SHA-256</th>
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
            <div className="divide-y divide-slate-100 dark:divide-slate-800/70 text-xs">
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
    </div>
  );
};
