import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  Download,
  ExternalLink,
  MessageSquare,
  Power,
  RefreshCw,
  Search,
  Trash2,
  Users,
  Zap,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { Lang, LifecycleAnalyticsPayload, LifecycleProduct } from '../../../shared/types';
import { api } from '../../lib/api';

interface AdminLifecyclePanelProps {
  product: LifecycleProduct;
  lang: Lang;
  onOpenPublicPage?: () => void;
}

const EVENT_LABELS: Record<string, string> = {
  download: 'Téléchargement',
  install: 'Installation',
  activate: 'Activation',
  action: 'Action',
  update: 'Mise à jour',
  deactivate: 'Désactivation',
  uninstall: 'Suppression / Désinst.',
  feedback: 'Motif / Avis',
};

const STATUS_BADGE: Record<string, { label: string; cls: string }> = {
  downloaded: { label: 'Téléchargé', cls: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300' },
  active: { label: 'Actif', cls: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300' },
  deactivated: { label: 'Désactivé', cls: 'bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300' },
  uninstalled: { label: 'Désinstallé', cls: 'bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300' },
};

export const AdminLifecyclePanel: React.FC<AdminLifecyclePanelProps> = ({
  product,
  lang,
  onOpenPublicPage,
}) => {
  const isWp = product === 'wordpress_plugin';
  const [data, setData] = useState<LifecycleAnalyticsPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [days, setDays] = useState(90);
  const [statusFilter, setStatusFilter] = useState('all');
  const [eventFilter, setEventFilter] = useState('all');
  const [browserFilter, setBrowserFilter] = useState('');
  const [search, setSearch] = useState('');
  const [subTab, setSubTab] = useState<'users' | 'events' | 'reasons'>('users');
  const [exporting, setExporting] = useState(false);

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.getAdminLifecycleAnalytics(product, {
        days,
        status: statusFilter,
        eventType: eventFilter,
        browser: browserFilter || undefined,
        search: search.trim() || undefined,
      });
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Impossible de charger les statistiques.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [product, days, statusFilter, eventFilter, browserFilter]);

  const handleExportCsv = async () => {
    setExporting(true);
    try {
      const blob = await api.exportAdminLifecycleCsv(product, days);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `genuis-lifecycle-${product}.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch {
      setError('Export CSV impossible.');
    } finally {
      setExporting(false);
    }
  };

  const title = isWp
    ? lang === 'fr'
      ? 'Suivi détaillé — Plugin WordPress'
      : 'Detailed Tracking — WordPress Plugin'
    : lang === 'fr'
      ? 'Suivi détaillé — Extension Navigateur'
      : 'Detailed Tracking — Browser Extension';

  const subtitle = isWp
    ? 'Chaque téléchargement, activation, action réalisée, désactivation, suppression et motif facultatif saisi par les utilisateurs du plugin.'
    : 'Chaque téléchargement, installation, activation, audit lancé, désinstallation et motif facultatif par navigateur et utilisateur.';

  const totals = data?.totals;

  const downloadUrl = isWp ? '/api/wordpress/download' : '/api/extension/download?browser=chromium';

  const browserOptions = useMemo(() => (data?.byBrowser || []).map((b) => b.name), [data?.byBrowser]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <h2 className="text-lg font-bold text-slate-950 dark:text-white">{title}</h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 max-w-2xl">{subtitle}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {onOpenPublicPage && (
            <button
              type="button"
              onClick={onOpenPublicPage}
              className="inline-flex items-center gap-1.5 min-h-[38px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>{lang === 'fr' ? 'Page de téléchargement' : 'Download page'}</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              const fname = isWp ? 'genuis-seo-connector-1.0.0.zip' : 'genuis-seo-extension-chromium-1.1.0.zip';
              api.downloadVerifiedZip(downloadUrl, fname).catch(() => {});
            }}
            className="inline-flex items-center gap-1.5 min-h-[38px] px-3.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{isWp ? 'Télécharger ZIP WP' : 'Télécharger Extension'}</span>
          </button>
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={exporting}
            className="inline-flex items-center gap-1.5 min-h-[38px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export CSV</span>
          </button>
          <button
            type="button"
            onClick={load}
            className="inline-flex items-center justify-center min-h-[38px] w-[38px] rounded-xl border border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
            title="Actualiser"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-300 bg-rose-50 dark:bg-rose-950/30 dark:border-rose-900 px-4 py-3 text-xs text-rose-700 dark:text-rose-300">
          {error}
        </div>
      )}

      {/* KPIs */}
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3">
        {[
          { label: 'Téléchargements', val: totals?.downloads ?? 0, icon: Download, cls: 'text-slate-900 dark:text-white' },
          { label: 'Activations', val: totals?.activations ?? 0, icon: Power, cls: 'text-emerald-600 dark:text-emerald-400' },
          { label: 'Instances actives', val: totals?.activeInstances ?? 0, icon: Users, cls: 'text-teal-600 dark:text-teal-400' },
          { label: 'Actions détaillées', val: totals?.actions ?? 0, icon: Zap, cls: 'text-indigo-600 dark:text-indigo-400' },
          { label: isWp ? 'Désactivations / Suppr.' : 'Désinstallations', val: isWp ? (totals?.deactivations ?? 0) + (totals?.uninstalls ?? 0) : totals?.uninstalls ?? 0, icon: Trash2, cls: 'text-rose-600 dark:text-rose-400' },
          { label: 'Motifs reçus', val: totals?.feedbackCount ?? 0, icon: MessageSquare, cls: 'text-amber-600 dark:text-amber-400' },
        ].map((kpi) => {
          const Icon = kpi.icon;
          return (
            <div
              key={kpi.label}
              className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-4"
            >
              <div className="flex items-center justify-between text-[11px] text-slate-500">
                <span>{kpi.label}</span>
                <Icon className="w-3.5 h-3.5 opacity-70" />
              </div>
              <p className={`mt-1.5 font-mono text-2xl font-bold tabular-nums ${kpi.cls}`}>{kpi.val}</p>
            </div>
          );
        })}
      </div>

      {/* Filters */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-4 flex flex-wrap items-center gap-2.5">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && load()}
            placeholder="Rechercher e-mail, domaine, ID, motif, action…"
            className="w-full min-h-[38px] pl-9 pr-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs"
          />
        </div>
        <select
          value={days}
          onChange={(e) => setDays(Number(e.target.value))}
          className="min-h-[38px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-xs"
        >
          <option value={7}>7 derniers jours</option>
          <option value={30}>30 derniers jours</option>
          <option value={90}>90 derniers jours</option>
          <option value={365}>12 mois</option>
        </select>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="min-h-[38px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-xs"
        >
          <option value="all">Tous statuts</option>
          <option value="active">Actif</option>
          <option value="downloaded">Téléchargé</option>
          <option value="deactivated">Désactivé</option>
          <option value="uninstalled">Désinstallé</option>
        </select>
        <select
          value={eventFilter}
          onChange={(e) => setEventFilter(e.target.value)}
          className="min-h-[38px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-xs"
        >
          <option value="all">Tous événements</option>
          <option value="download">Téléchargement</option>
          <option value="install">Installation</option>
          <option value="activate">Activation</option>
          <option value="action">Action</option>
          <option value="deactivate">Désactivation</option>
          <option value="uninstall">Désinstallation</option>
          <option value="feedback">Motif</option>
        </select>
        {!isWp && browserOptions.length > 0 && (
          <select
            value={browserFilter}
            onChange={(e) => setBrowserFilter(e.target.value)}
            className="min-h-[38px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-xs"
          >
            <option value="">Tous navigateurs</option>
            {browserOptions.map((b) => (
              <option key={b} value={b}>
                {b}
              </option>
            ))}
          </select>
        )}
        <button
          type="button"
          onClick={load}
          className="min-h-[38px] px-4 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-semibold"
        >
          Filtrer
        </button>
      </div>

      {/* Trend Chart */}
      {data && data.dailyTrend.length > 0 && (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-5 space-y-3">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
            <Activity className="w-4 h-4 text-teal-600" />
            <span>Évolution quotidienne (téléchargements, activations, actions, désinstallations)</span>
          </div>
          <div className="h-[220px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={data.dailyTrend}>
                <CartesianGrid strokeDasharray="3 3" stroke="#94a3b8" strokeOpacity={0.2} />
                <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                <Tooltip />
                <Area type="monotone" dataKey="downloads" name="Téléchargements" stroke="#0f766e" fill="#0d9488" fillOpacity={0.18} />
                <Area type="monotone" dataKey="activations" name="Activations" stroke="#059669" fill="#10b981" fillOpacity={0.18} />
                <Area type="monotone" dataKey="actions" name="Actions" stroke="#4f46e5" fill="#6366f1" fillOpacity={0.16} />
                <Area type="monotone" dataKey="uninstalls" name="Désinstallations" stroke="#e11d48" fill="#f43f5e" fillOpacity={0.16} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      {/* Sub-navigation */}
      <div className="flex flex-wrap items-center gap-2">
        {[
          { id: 'users' as const, label: `Utilisateurs / Instances (${data?.instances.length ?? 0})` },
          { id: 'events' as const, label: `Journal détaillé (${data?.events.length ?? 0})` },
          { id: 'reasons' as const, label: `Motifs & Commentaires (${totals?.feedbackCount ?? 0})` },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setSubTab(t.id)}
            className={`min-h-[38px] px-4 rounded-xl text-xs font-semibold transition-colors ${
              subTab === t.id
                ? 'bg-teal-600 text-white'
                : 'bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* USERS / INSTANCES TABLE */}
      {subTab === 'users' && (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] overflow-hidden">
          {!data || data.instances.length === 0 ? (
            <div className="p-10 text-center text-sm text-slate-500">
              Aucun événement réel enregistré sur cette période. Dès qu’un utilisateur télécharge, active ou utilise{' '}
              {isWp ? 'le plugin WordPress' : 'l’extension navigateur'}, il apparaît automatiquement ici.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="text-slate-500 border-b border-slate-100 dark:border-slate-800">
                  <tr>
                    <th className="py-3 px-4 font-medium">Utilisateur / Instance</th>
                    <th className="py-3 px-3 font-medium">{isWp ? 'Domaine' : 'Navigateur'}</th>
                    <th className="py-3 px-3 font-medium">Version</th>
                    <th className="py-3 px-3 font-medium">Statut</th>
                    <th className="py-3 px-3 font-medium text-right">Actions</th>
                    <th className="py-3 px-3 font-medium">Dernière action / motif</th>
                    <th className="py-3 px-4 font-medium text-right">Dernière activité</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                  {data.instances.map((inst) => {
                    const st = STATUS_BADGE[inst.status] || STATUS_BADGE.downloaded;
                    return (
                      <tr key={inst.instanceId}>
                        <td className="py-3 px-4">
                          <div className="font-semibold text-slate-900 dark:text-white">{inst.userEmail || inst.instanceId}</div>
                          <div className="font-mono text-[10.5px] text-slate-400">{inst.instanceId}</div>
                        </td>
                        <td className="py-3 px-3 text-slate-700 dark:text-slate-300">
                          {isWp ? inst.siteDomain || '—' : inst.browser || '—'}
                        </td>
                        <td className="py-3 px-3 font-mono text-slate-600 dark:text-slate-400">
                          v{inst.pluginVersion}
                          {isWp && inst.wpVersion ? <span className="text-[10.5px] text-slate-400"> · WP {inst.wpVersion}</span> : null}
                        </td>
                        <td className="py-3 px-3">
                          <span className={`inline-flex px-2 py-0.5 rounded-full text-[11px] font-semibold ${st.cls}`}>
                            {st.label}
                          </span>
                        </td>
                        <td className="py-3 px-3 text-right font-mono font-bold text-slate-900 dark:text-white">
                          {inst.actionsCount}
                        </td>
                        <td className="py-3 px-3 max-w-[220px]">
                          <div className="truncate text-slate-700 dark:text-slate-300">{inst.lastActionName || '—'}</div>
                          {inst.lastReasonText && (
                            <div className="truncate text-[11px] text-amber-700 dark:text-amber-400">« {inst.lastReasonText} »</div>
                          )}
                        </td>
                        <td className="py-3 px-4 text-right font-mono text-[11px] text-slate-500 whitespace-nowrap">
                          {new Date(inst.lastSeenAt).toLocaleString()}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* DETAILED EVENT TIMELINE */}
      {subTab === 'events' && (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] overflow-hidden">
          {!data || data.events.length === 0 ? (
            <div className="p-10 text-center text-sm text-slate-500">Aucun événement détaillé à afficher.</div>
          ) : (
            <div className="overflow-x-auto max-h-[520px]">
              <table className="w-full text-left text-xs">
                <thead className="text-slate-500 border-b border-slate-100 dark:border-slate-800">
                  <tr>
                    <th className="py-3 px-4 font-medium">Date</th>
                    <th className="py-3 px-3 font-medium">Événement</th>
                    <th className="py-3 px-3 font-medium">Utilisateur / ID</th>
                    <th className="py-3 px-3 font-medium">Action / Cible</th>
                    <th className="py-3 px-3 font-medium">Motif</th>
                    <th className="py-3 px-4 font-medium">Source</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                  {data.events.map((ev) => (
                    <tr key={ev.id}>
                      <td className="py-2.5 px-4 font-mono text-[11px] text-slate-500 whitespace-nowrap">
                        {new Date(ev.createdAt).toLocaleString()}
                      </td>
                      <td className="py-2.5 px-3 font-semibold text-slate-900 dark:text-white whitespace-nowrap">
                        {EVENT_LABELS[ev.eventType] || ev.eventType}
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="text-slate-800 dark:text-slate-200">{ev.userEmail || ev.siteDomain || ev.instanceId}</div>
                        {ev.browser && <div className="text-[10.5px] text-slate-400">{ev.browser} · v{ev.pluginVersion}</div>}
                      </td>
                      <td className="py-2.5 px-3 font-mono text-[11px] text-slate-600 dark:text-slate-300">
                        {ev.actionName || '—'}
                        {ev.actionTarget ? <span className="text-slate-400"> ({ev.actionTarget})</span> : null}
                      </td>
                      <td className="py-2.5 px-3 max-w-[260px]">
                        {ev.reasonCode && <span className="font-semibold text-amber-700 dark:text-amber-400">{ev.reasonCode}</span>}
                        {ev.reasonText && <div className="text-slate-600 dark:text-slate-300">{ev.reasonText}</div>}
                        {!ev.reasonCode && !ev.reasonText && <span className="text-slate-400">—</span>}
                      </td>
                      <td className="py-2.5 px-4 text-[11px] text-slate-500 whitespace-nowrap">{ev.source}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* REASONS & COMMENTS */}
      {subTab === 'reasons' && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-5 space-y-3">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Motifs d’activation</h3>
              {!data || data.byReason.activate.length === 0 ? (
                <p className="text-xs text-slate-500">Aucun motif d’activation reçu pour le moment.</p>
              ) : (
                <div className="h-[220px]">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={data.byReason.activate} layout="vertical" margin={{ left: 20 }}>
                      <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.2} />
                      <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11 }} />
                      <YAxis type="category" dataKey="label" width={140} tick={{ fontSize: 11 }} />
                      <Tooltip />
                      <Bar dataKey="count" name="Réponses" fill="#0d9488" radius={[0, 6, 6, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>

            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-5 space-y-3">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Motifs de désactivation / désinstallation</h3>
              {!data || data.byReason.uninstall.length === 0 ? (
                <p className="text-xs text-slate-500">Aucun motif de départ reçu pour le moment.</p>
              ) : (
                <div className="h-[220px]">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={data.byReason.uninstall} layout="vertical" margin={{ left: 20 }}>
                      <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.2} />
                      <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11 }} />
                      <YAxis type="category" dataKey="label" width={140} tick={{ fontSize: 11 }} />
                      <Tooltip />
                      <Bar dataKey="count" name="Réponses" fill="#e11d48" radius={[0, 6, 6, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-5 space-y-3">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Commentaires libres des utilisateurs</h3>
            {!data || data.comments.length === 0 ? (
              <p className="text-xs text-slate-500">Aucun commentaire libre saisi pour le moment.</p>
            ) : (
              <div className="space-y-2.5">
                {data.comments.map((c) => (
                  <div
                    key={c.id}
                    className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 p-3.5 text-xs space-y-1"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
                      <span className="font-semibold text-slate-900 dark:text-white">
                        {c.userEmail || c.siteDomain || c.instanceId}
                        {c.browser ? ` · ${c.browser}` : ''}
                      </span>
                      <span>
                        {c.phase === 'activate' ? 'Activation' : c.phase === 'deactivate' ? 'Désactivation' : 'Désinstallation'} ·{' '}
                        {new Date(c.createdAt).toLocaleString()}
                      </span>
                    </div>
                    <p className="text-slate-700 dark:text-slate-200">« {c.reasonText} »</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Browser / Version distribution */}
      {data && (data.byBrowser.length > 0 || data.byVersion.length > 0) && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {!isWp && data.byBrowser.length > 0 && (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-5 space-y-2.5">
              <h3 className="text-xs font-semibold text-slate-900 dark:text-white">Répartition par navigateur</h3>
              {data.byBrowser.map((b) => (
                <div key={b.name} className="flex items-center justify-between text-xs">
                  <span className="capitalize text-slate-700 dark:text-slate-300">{b.name}</span>
                  <span className="font-mono font-bold text-slate-900 dark:text-white">{b.count}</span>
                </div>
              ))}
            </div>
          )}
          {data.byVersion.length > 0 && (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-5 space-y-2.5">
              <h3 className="text-xs font-semibold text-slate-900 dark:text-white">Répartition par version</h3>
              {data.byVersion.map((v) => (
                <div key={v.version} className="flex items-center justify-between text-xs">
                  <span className="font-mono text-slate-700 dark:text-slate-300">v{v.version}</span>
                  <span className="font-mono font-bold text-slate-900 dark:text-white">{v.count}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
