import React, { useEffect, useState } from 'react';
import {
  Activity,
  Bot,
  Check,
  Eye,
  Plus,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  TrendingUp,
} from 'lucide-react';
import type {
  AgentPermission,
  AiTaskLog,
  CompetitorRecord,
  DailyRollup,
  DataNetworkBenchmarkSummary,
  GeniisEmbedContext,
  GeniisEmbedTab,
  Lang,
  Organization,
  RecoveryIncident,
  SiteRecord,
} from '../../../shared/types';
import { api } from '../../lib/api';
import { CopilotPanel } from '../copilot/CopilotPanel';
import { useCopilot } from '../../lib/copilot';

interface IntelligenceHubViewProps {
  lang: Lang;
  site?: SiteRecord;
  organization: Organization;
  agents: AgentPermission[];
  aiTasks: AiTaskLog[];
  competitors: CompetitorRecord[];
  incidents: RecoveryIncident[];
  rollups: DailyRollup[];
  creditsBalance: number;
  geminiConfigured: boolean;
  onRefresh: () => void;
  onOpenGeniis?: (opts?: { siteId?: string; targetTab?: GeniisEmbedTab; context?: GeniisEmbedContext }) => void;
}

const DATA_NETWORK_SCOPES = [
  { id: 'aggregated_traffic_trends', fr: 'Tendances agrégées de trafic', en: 'Aggregated traffic trends' },
  { id: 'sector_benchmarks', fr: 'Benchmarks sectoriels (seuil min. contributeurs)', en: 'Sector benchmarks (min contributor threshold)' },
  { id: 'keyword_seasonality', fr: 'Saisonnalité des mots-clés', en: 'Keyword seasonality' },
  { id: 'technical_signals', fr: 'Signaux techniques anonymisés', en: 'Anonymized technical signals' },
];

export function IntelligenceHubView({
  lang,
  site,
  organization,
  agents,
  aiTasks,
  competitors,
  incidents,
  rollups,
  creditsBalance,
  geminiConfigured,
  onRefresh,
  onOpenGeniis,
}: IntelligenceHubViewProps) {
  const copilot = useCopilot();
  const [tab, setTab] = useState<'ai' | 'watch' | 'recovery' | 'bi' | 'network'>('ai');
  const copilotActions = copilot.sessions
    .flatMap((s) =>
      s.messages
        .filter((m) => m.pendingAction)
        .map((m) => ({ sessionTitle: s.title, action: m.pendingAction! }))
    )
    .sort((a, b) => (b.action.resolvedAt || b.action.createdAt).localeCompare(a.action.resolvedAt || a.action.createdAt));
  const [newCompetitor, setNewCompetitor] = useState('');
  const [addingComp, setAddingComp] = useState(false);
  const [compError, setCompError] = useState('');
  const [checkingCompId, setCheckingCompId] = useState<string | null>(null);
  const [scanningRecovery, setScanningRecovery] = useState(false);
  const [recoveryMsg, setRecoveryMsg] = useState('');
  const [busyIncidentId, setBusyIncidentId] = useState<string | null>(null);
  const [consentSaving, setConsentSaving] = useState(false);
  const [selectedScopes, setSelectedScopes] = useState<string[]>(organization.dataNetworkScopes || []);
  const [networkBenchmarks, setNetworkBenchmarks] = useState<DataNetworkBenchmarkSummary | null>(null);

  useEffect(() => {
    setSelectedScopes(organization.dataNetworkScopes || []);
  }, [organization.dataNetworkScopes]);

  useEffect(() => {
    if (tab !== 'network') return;
    api
      .getDataNetworkBenchmarks()
      .then((res) => setNetworkBenchmarks(res))
      .catch(() => {});
  }, [tab, organization.dataNetworkOptIn, organization.dataNetworkVersion]);

  const totalVisitors30d = rollups.reduce((s, r) => s + r.uniqueVisitors, 0);
  const totalConv30d = rollups.reduce((s, r) => s + r.conversions, 0);
  const totalRevEst = rollups.reduce((s, r) => s + (r.revenueEstimatedUsd || 0), 0);
  const convRate = totalVisitors30d > 0 ? ((totalConv30d / totalVisitors30d) * 100).toFixed(2) : '0.00';

  const handleAddCompetitor = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!site || !newCompetitor.trim() || addingComp) return;
    setAddingComp(true);
    setCompError('');
    try {
      await api.addCompetitor(site.id, newCompetitor.trim());
      setNewCompetitor('');
      onRefresh();
    } catch (err) {
      setCompError(err instanceof Error ? err.message : 'Domaine refusé');
    } finally {
      setAddingComp(false);
    }
  };

  const handleCheckCompetitor = async (id: string) => {
    setCheckingCompId(id);
    setCompError('');
    try {
      await api.checkCompetitor(id);
      onRefresh();
    } catch (err) {
      setCompError(err instanceof Error ? err.message : 'Analyse impossible');
    } finally {
      setCheckingCompId(null);
    }
  };

  const handleScanRecovery = async () => {
    if (!site || scanningRecovery) return;
    setScanningRecovery(true);
    setRecoveryMsg('');
    try {
      const res = await api.scanRecovery(site.id);
      if (res.status === 'incident_detected') {
        setRecoveryMsg(
          `Baisse de ${Math.abs(res.deltaPct)}% détectée (${res.previousAvgVisitors} → ${res.recentAvgVisitors} vis./j). Incident créé en statut hypothèse.`
        );
      } else if (res.status === 'insufficient_history') {
        setRecoveryMsg('Historique rollups insuffisant (< 4 jours) pour calculer une variation.');
      } else {
        setRecoveryMsg(
          `Tendance saine (${res.deltaPct >= 0 ? '+' : ''}${res.deltaPct}% vs période précédente : ${res.previousAvgVisitors} → ${res.recentAvgVisitors} vis./j).`
        );
      }
      onRefresh();
    } finally {
      setScanningRecovery(false);
    }
  };

  const handleVerifyIncident = async (id: string, status: 'investigating' | 'mitigating' | 'verified' | 'closed') => {
    setBusyIncidentId(id);
    try {
      await api.updateRecoveryIncident(id, { causalityStatus: 'verified', status });
      onRefresh();
    } catch (err) {
      setRecoveryMsg(err instanceof Error ? err.message : 'Erreur mise à jour incident');
    } finally {
      setBusyIncidentId(null);
    }
  };

  const handleToggleAgent = async (id: string) => {
    try {
      await api.toggleAgent(id);
      onRefresh();
    } catch {
      // ignore transient error
    }
  };

  const handleSaveConsent = async (optIn: boolean) => {
    setConsentSaving(true);
    try {
      await api.updateDataNetworkConsent(optIn, optIn ? selectedScopes : []);
      onRefresh();
    } catch {
      // ignore transient error
    } finally {
      setConsentSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Sub-navigation */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 pb-3">
        <div className="flex flex-wrap gap-2">
          {([
            { id: 'ai', label: lang === 'fr' ? 'Genuis Copilot & Agents' : 'Genuis Copilot & Agents' },
            { id: 'watch', label: lang === 'fr' ? 'Veille & Marché' : 'Competitor Watch' },
            { id: 'recovery', label: 'Recovery Center' },
            { id: 'bi', label: 'Business Intelligence' },
            { id: 'network', label: 'Data Network (Opt-in)' },
          ] as const).map((t) => (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={`min-h-[40px] px-4 rounded-xl text-sm font-medium transition-colors whitespace-nowrap ${
                tab === t.id
                  ? 'bg-teal-600 text-white'
                  : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/70'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
        {onOpenGeniis && (
          <button
            type="button"
            onClick={() =>
              onOpenGeniis({
                siteId: site?.id,
                targetTab: 'agents',
                context: site
                  ? {
                      source: 'intelligence',
                      siteId: site.id,
                      siteName: site.siteName,
                      siteUrl: site.siteUrl,
                      seoScore: site.seoScore,
                    }
                  : { source: 'intelligence' },
              })
            }
            className="inline-flex items-center gap-1.5 min-h-[38px] px-3.5 rounded-xl bg-slate-900 dark:bg-teal-600 hover:bg-slate-800 dark:hover:bg-teal-700 text-white text-xs font-semibold whitespace-nowrap"
          >
            <Bot className="w-3.5 h-3.5" />
            <span>{lang === 'fr' ? 'Ouvrir GENIIS Agents' : 'Open GENIIS Agents'}</span>
          </button>
        )}
      </div>

      {/* Tab 1: Sovereign Internal Copilot + Agents + Task log */}
      {tab === 'ai' && (
        <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
          <div className="xl:col-span-2 space-y-2">
            <CopilotPanel lang={lang} />
            <p className="text-[11px] text-slate-500 dark:text-slate-400 px-1">
              {lang === 'fr'
                ? `Moteur interne souverain gratuit (0 crédit, synchronisé avec le tiroir latéral droit). ${geminiConfigured ? 'Gemini serveur reste disponible en option dans les studios dédiés.' : ''}`
                : `Free sovereign internal engine (0 credits, synced with the right-edge dock). ${geminiConfigured ? 'Server Gemini remains optional inside dedicated studios.' : ''}`}
            </p>
          </div>

          <div className="space-y-6">
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-5 space-y-3">
              <h3 className="font-display font-semibold text-sm text-slate-900 dark:text-white">
                {lang === 'fr' ? 'Agents Genuis autorisés' : 'Authorized Genuis Agents'}
              </h3>
              <div className="divide-y divide-slate-100 dark:divide-slate-800 gseo-scroll max-h-[380px] pr-1">
                {agents.map((ag) => (
                  <div key={ag.id} className="py-3 flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-900 dark:text-white truncate">{ag.agentName}</p>
                      <p className="text-xs text-slate-500 mt-0.5">
                        {ag.role} · {ag.scopes.length} scopes · {ag.status === 'active' ? 'Actif' : 'Révoqué'}
                      </p>
                    </div>
                    <button
                      onClick={() => handleToggleAgent(ag.id)}
                      className="min-h-[36px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0"
                    >
                      {ag.status === 'active' ? 'Révoquer' : 'Activer'}
                    </button>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-display font-semibold text-sm text-slate-900 dark:text-white">
                  {lang === 'fr' ? 'Journal des actions Copilot' : 'Copilot Actions Log'}
                </h3>
                <span className="font-mono text-[11px] text-emerald-600 dark:text-emerald-400">
                  0 cr.
                </span>
              </div>
              {copilotActions.length === 0 ? (
                <p className="text-xs text-slate-500 py-3">
                  {lang === 'fr'
                    ? 'Aucune action demandée pour le moment. Collez un lien ou demandez un audit dans le chat pour voir son suivi ici.'
                    : 'No actions requested yet. Paste a link or request an audit in chat to track it here.'}
                </p>
              ) : (
                <div className="space-y-2 max-h-56 overflow-y-auto gseo-scroll pr-1">
                  {copilotActions.slice(0, 10).map(({ action }) => (
                    <div key={action.id} className="text-xs border-b border-slate-100 dark:border-slate-800 pb-2 last:border-b-0">
                      <div className="flex items-start justify-between gap-2">
                        <span className="font-medium text-slate-800 dark:text-slate-200 truncate">
                          {action.title}
                        </span>
                        <span
                          className={`font-mono text-[10px] shrink-0 ${
                            action.status === 'executed'
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : action.status === 'failed'
                                ? 'text-rose-600 dark:text-rose-400'
                                : action.status === 'cancelled'
                                  ? 'text-slate-400'
                                  : 'text-amber-600 dark:text-amber-400'
                          }`}
                        >
                          {action.status === 'executed'
                            ? lang === 'fr' ? 'Exécutée' : 'Executed'
                            : action.status === 'failed'
                              ? lang === 'fr' ? 'Échec' : 'Failed'
                              : action.status === 'cancelled'
                                ? lang === 'fr' ? 'Annulée' : 'Cancelled'
                                : lang === 'fr' ? 'En attente' : 'Pending'}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500 mt-0.5 truncate">
                        {action.directLinkLabel || action.targetView}
                      </p>
                    </div>
                  ))}
                </div>
              )}
              {aiTasks.length > 0 && (
                <p className="text-[11px] text-slate-400 pt-1 border-t border-slate-100 dark:border-slate-800">
                  {lang === 'fr'
                    ? `${aiTasks.length} tâche(s) Gemini optionnelle(s) enregistrée(s) depuis les studios éditoriaux.`
                    : `${aiTasks.length} optional Gemini task(s) logged from editorial studios.`}
                </p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Tab 2: Competitor Watch & Market Intelligence */}
      {tab === 'watch' && (
        <div className="space-y-6">
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div>
                <h2 className="font-display font-semibold text-base text-slate-900 dark:text-white">
                  {lang === 'fr' ? 'Competitor Watch & Market Intelligence' : 'Competitor Watch & Market Intelligence'}
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  {lang === 'fr'
                    ? 'Analyse limitée aux données publiques accessibles. Aucune donnée privée concurrente.'
                    : 'Public signals only. Private competitor metrics are never claimed.'}
                </p>
              </div>
              <form onSubmit={handleAddCompetitor} className="flex gap-2">
                <input
                  value={newCompetitor}
                  onChange={(e) => setNewCompetitor(e.target.value)}
                  placeholder="concurrent.com"
                  className="min-h-[42px] w-48 sm:w-56 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-sm text-slate-900 dark:text-white"
                />
                <button
                  type="submit"
                  disabled={!site || addingComp || !newCompetitor.trim()}
                  className="min-h-[42px] px-4 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-medium inline-flex items-center gap-1.5"
                >
                  <Plus className="w-4 h-4" />
                  <span>Ajouter</span>
                </button>
              </form>
            </div>

            {compError && <p className="text-xs text-rose-600 dark:text-rose-400">{compError}</p>}

            {competitors.length === 0 ? (
              <p className="text-sm text-slate-500 py-8 text-center">Aucun concurrent suivi pour ce site.</p>
            ) : (
              <div className="overflow-x-auto gseo-scroll max-h-[420px]">
                <table className="w-full text-sm text-left">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500">
                      <th className="py-2.5 pr-4 font-medium">Domaine public</th>
                      <th className="py-2.5 px-4 font-medium">Visibilité</th>
                      <th className="py-2.5 px-4 font-medium">Keyword Gap</th>
                      <th className="py-2.5 px-4 font-medium">Content Gap</th>
                      <th className="py-2.5 px-4 font-medium">Dernier changement</th>
                      <th className="py-2.5 px-4 font-medium">Statut</th>
                      <th className="py-2.5 pl-4 font-medium text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {competitors.map((c) => (
                      <tr key={c.id}>
                        <td className="py-3 pr-4 font-mono text-xs text-slate-900 dark:text-white flex items-center gap-2">
                          <Eye className="w-3.5 h-3.5 text-teal-500 shrink-0" />
                          <span>{c.domain}</span>
                        </td>
                        <td className="py-3 px-4 font-mono tabular-nums">{c.visibilityScore}/100</td>
                        <td className="py-3 px-4 font-mono tabular-nums">{c.keywordGapCount}</td>
                        <td className="py-3 px-4 font-mono tabular-nums">{c.contentGapCount}</td>
                        <td className="py-3 px-4 text-xs text-slate-600 dark:text-slate-400">{c.changeSummary}</td>
                        <td className="py-3 px-4 text-xs text-slate-500">{c.dataStatus}</td>
                        <td className="py-3 pl-4 text-right">
                          <button
                            type="button"
                            onClick={() => handleCheckCompetitor(c.id)}
                            disabled={checkingCompId === c.id}
                            className="inline-flex items-center gap-1.5 min-h-[34px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50"
                          >
                            <RefreshCw className={`w-3 h-3 ${checkingCompId === c.id ? 'animate-spin' : ''}`} />
                            <span>{checkingCompId === c.id ? 'Scan…' : 'Analyser'}</span>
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

      {/* Tab 3: Recovery Center */}
      {tab === 'recovery' && (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="font-display font-semibold text-base text-slate-900 dark:text-white">Recovery Center</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                {lang === 'fr'
                  ? 'Distinction stricte entre hypothèses diagnostiques et causalité vérifiée après preuve.'
                  : 'Strict separation between diagnostic hypotheses and verified root causes.'}
              </p>
            </div>
            <button
              type="button"
              onClick={handleScanRecovery}
              disabled={!site || scanningRecovery}
              className="inline-flex items-center gap-1.5 min-h-[40px] px-4 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-medium disabled:opacity-50 shrink-0"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${scanningRecovery ? 'animate-spin' : ''}`} />
              <span>{scanningRecovery ? 'Analyse…' : 'Scanner les rollups'}</span>
            </button>
          </div>

          {recoveryMsg && <p className="text-xs text-teal-600 dark:text-teal-400">{recoveryMsg}</p>}

          {incidents.length === 0 ? (
            <div className="py-10 text-center text-slate-500">
              <ShieldCheck className="w-8 h-8 text-emerald-500 mx-auto mb-2" />
              <p className="text-sm">Aucun incident de baisse organique détecté sur ce site.</p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800 gseo-scroll max-h-[380px] pr-1">
              {incidents.map((inc) => (
                <div key={inc.id} className="py-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 text-sm font-medium text-slate-900 dark:text-white">
                      <ShieldAlert className="w-4 h-4 text-amber-500 shrink-0" />
                      <span>{inc.title}</span>
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-400">
                      Cause probable : {inc.probableCause}
                    </p>
                    <p className="text-[11px] font-mono text-slate-500">
                      Causalité : {inc.causalityStatus === 'verified' ? 'vérifiée' : 'hypothèse (non confirmée)'}
                      {' · '}statut : {inc.status}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="font-mono tabular-nums text-sm font-semibold text-rose-500 mr-1">
                      {inc.dropPct}%
                    </span>
                    {inc.causalityStatus !== 'verified' && (
                      <button
                        type="button"
                        disabled={busyIncidentId === inc.id}
                        onClick={() => handleVerifyIncident(inc.id, 'mitigating')}
                        className="inline-flex items-center gap-1 min-h-[34px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                      >
                        <Check className="w-3 h-3 text-teal-500" />
                        <span>Confirmer preuve</span>
                      </button>
                    )}
                    {inc.status !== 'closed' && (
                      <button
                        type="button"
                        disabled={busyIncidentId === inc.id}
                        onClick={() => handleVerifyIncident(inc.id, 'closed')}
                        className="inline-flex items-center gap-1 min-h-[34px] px-3 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-medium"
                      >
                        <span>Résoudre</span>
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Tab 4: Business Intelligence */}
      {tab === 'bi' && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-5">
              <p className="text-xs text-slate-500">Visiteurs uniques (30j)</p>
              <p className="font-mono tabular-nums text-2xl font-bold text-slate-900 dark:text-white mt-1">
                {totalVisitors30d.toLocaleString()}
              </p>
              <p className="text-[11px] text-slate-500 mt-1">mesuré · agrégé</p>
            </div>
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-5">
              <p className="text-xs text-slate-500">Conversions (30j)</p>
              <p className="font-mono tabular-nums text-2xl font-bold text-slate-900 dark:text-white mt-1">
                {totalConv30d}
              </p>
              <p className="text-[11px] text-slate-500 mt-1">taux {convRate}%</p>
            </div>
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-5">
              <p className="text-xs text-slate-500">Revenu estimé (30j)</p>
              <p className="font-mono tabular-nums text-2xl font-bold text-teal-600 dark:text-teal-400 mt-1">
                ${totalRevEst.toFixed(0)}
              </p>
              <p className="text-[11px] text-amber-600 dark:text-amber-400 mt-1">estimé — non garanti</p>
            </div>
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-5">
              <p className="text-xs text-slate-500">Potentiel trafic SEO</p>
              <p className="font-mono tabular-nums text-2xl font-bold text-slate-900 dark:text-white mt-1">
                +{site?.estimatedTrafficUpsidePercent || 0}%
              </p>
              <p className="text-[11px] text-slate-500 mt-1">prédit · indicatif</p>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-5 flex items-start gap-3">
            <TrendingUp className="w-5 h-5 text-teal-500 shrink-0 mt-0.5" />
            <div className="text-sm text-slate-600 dark:text-slate-300 space-y-1">
              <p className="font-medium text-slate-900 dark:text-white">
                Growth Hub & Synthèse décisionnelle
              </p>
              <p className="text-xs text-slate-500">
                Les revenus affichés sont explicitement indiqués comme « estimés » tant qu’aucune boutique e-commerce connectée (WooCommerce / Stripe) n’a confirmé les encaissements réels.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Tab 5: Data Network Granular Opt-In */}
      {tab === 'network' && (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-5 space-y-5">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2 className="font-display font-semibold text-base text-slate-900 dark:text-white">
                Genuis Data Network — Consentement granulaire
              </h2>
              <p className="text-xs text-slate-500 mt-1">
                Participation 100% volontaire, révocable à tout moment. Aucune donnée personnelle, aucun identifiant visiteur, aucune donnée Search Console / GA4 / WhatsAds privée n’est partagée.
              </p>
            </div>
            <span className="font-mono text-xs text-slate-500 whitespace-nowrap">
              v{organization.dataNetworkVersion} · {organization.dataNetworkOptIn ? 'Actif' : 'Désactivé'}
            </span>
          </div>

          <div className="space-y-3">
            {DATA_NETWORK_SCOPES.map((scope) => {
              const checked = selectedScopes.includes(scope.id);
              return (
                <label
                  key={scope.id}
                  className="flex items-center gap-3 p-3 rounded-xl border border-slate-200 dark:border-slate-800 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/40"
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={(e) => {
                      setSelectedScopes((prev) =>
                        e.target.checked ? [...prev, scope.id] : prev.filter((s) => s !== scope.id)
                      );
                    }}
                    className="w-4 h-4 accent-teal-600"
                  />
                  <span className="text-sm text-slate-800 dark:text-slate-200">
                    {lang === 'fr' ? scope.fr : scope.en}
                  </span>
                </label>
              );
            })}
          </div>

          <div className="flex flex-wrap gap-3">
            <button
              onClick={() => handleSaveConsent(true)}
              disabled={consentSaving || selectedScopes.length === 0}
              className="min-h-[44px] px-5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-sm font-medium disabled:opacity-60 inline-flex items-center gap-2"
            >
              <Activity className="w-4 h-4" />
              <span>{lang === 'fr' ? 'Activer le partage agrégé' : 'Enable aggregated sharing'}</span>
            </button>
            <button
              onClick={() => handleSaveConsent(false)}
              disabled={consentSaving}
              className="min-h-[44px] px-5 rounded-xl border border-slate-300 dark:border-slate-700 text-sm font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              {lang === 'fr' ? 'Révoquer tout consentement' : 'Revoke all consent'}
            </button>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 p-4 space-y-2 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="font-semibold text-slate-900 dark:text-white">
                Benchmarks agrégés & protection de la confidentialité
              </p>
              <span className="font-mono text-slate-500">
                Contributeurs : {networkBenchmarks?.contributorsCount ?? 0} / {networkBenchmarks?.minimumRequired ?? 5}
              </span>
            </div>
            {networkBenchmarks?.thresholdMet && networkBenchmarks.benchmarks ? (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1 font-mono tabular-nums">
                <div>
                  <span className="text-slate-500">Score SEO moyen : </span>
                  <strong className="text-teal-600 dark:text-teal-400">{networkBenchmarks.benchmarks.avgSeoScore}/100</strong>
                </div>
                <div>
                  <span className="text-slate-500">Vitesse moyenne : </span>
                  <strong className="text-slate-900 dark:text-white">{networkBenchmarks.benchmarks.avgLoadSpeedMs} ms</strong>
                </div>
                <div>
                  <span className="text-slate-500">Rebond moyen : </span>
                  <strong className="text-slate-900 dark:text-white">{networkBenchmarks.benchmarks.avgBounceRatePct}%</strong>
                </div>
              </div>
            ) : (
              <p className="text-amber-600 dark:text-amber-400">
                {lang === 'fr'
                  ? `Seuil d’anonymat (< ${networkBenchmarks?.minimumRequired ?? 5} contributeurs) : agrégation masquée pour empêcher toute ré-identification.`
                  : `Anonymity threshold (< ${networkBenchmarks?.minimumRequired ?? 5} contributors): aggregation suppressed to prevent re-identification.`}
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
