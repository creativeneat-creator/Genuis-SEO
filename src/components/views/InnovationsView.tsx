import React, { useEffect, useState } from 'react';
import {
  Award,
  Bot,
  Compass,
  GitBranch,
  History,
  Plus,
  RotateCcw,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import type {
  BotHitRecord,
  DataNetworkBenchmarkSummary,
  GeoMentionRecord,
  Lang,
  Organization,
  ProofOfIndexRow,
  SeoDiffGuardRecord,
  SiteRecord,
  ZeroPartyIntentSignal,
} from '../../../shared/types';
import { api } from '../../lib/api';

interface InnovationsViewProps {
  lang: Lang;
  site?: SiteRecord;
  organization: Organization;
  geoMentions: GeoMentionRecord[];
  proofOfIndex: ProofOfIndexRow[];
  zeroPartyIntent: ZeroPartyIntentSignal[];
  seoDiffGuards: SeoDiffGuardRecord[];
  botHits: BotHitRecord[];
  onRefresh: () => void;
}

type InnovTab = 'geo' | 'proof_of_index' | 'zero_party' | 'give_to_get' | 'diff_guard';

export const InnovationsView: React.FC<InnovationsViewProps> = ({
  lang,
  site,
  organization,
  geoMentions,
  proofOfIndex,
  zeroPartyIntent,
  seoDiffGuards,
  botHits,
  onRefresh,
}) => {
  const [tab, setTab] = useState<InnovTab>('geo');
  const [engine, setEngine] = useState<GeoMentionRecord['engine']>('ChatGPT');
  const [queryPrompt, setQueryPrompt] = useState('');
  const [cited, setCited] = useState(true);
  const [citedUrl, setCitedUrl] = useState('/');
  const [busy, setBusy] = useState(false);
  const [benchmarks, setBenchmarks] = useState<DataNetworkBenchmarkSummary | null>(null);
  const [msg, setMsg] = useState('');

  useEffect(() => {
    api
      .getDataNetworkBenchmarks()
      .then((res) => setBenchmarks(res))
      .catch(() => {});
  }, [organization.dataNetworkOptIn]);

  const handleAddGeo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!site || !queryPrompt.trim() || busy) return;
    setBusy(true);
    try {
      await api.addGeoMention({
        siteId: site.id,
        engine,
        query: queryPrompt.trim(),
        brandMentioned: cited,
        citedUrl: cited ? citedUrl.trim() || '/' : undefined,
        sentiment: cited ? 'positive' : 'absent',
      });
      setQueryPrompt('');
      onRefresh();
    } catch (err) {
      setMsg(err instanceof Error ? err.message : 'Erreur enregistrement citation');
    } finally {
      setBusy(false);
    }
  };

  const handleToggleGiveToGet = async () => {
    setBusy(true);
    setMsg('');
    try {
      const next = !organization.dataNetworkOptIn;
      const res = await api.updateDataNetworkConsent(
        next,
        next ? ['sector_traffic_trends', 'keyword_benchmarks', 'cwv_aggregates'] : []
      );
      setMsg(
        next
          ? `Participation activée · Crédits Genuis disponibles : ${res.organization.creditsBalance}`
          : 'Participation révoquée avec effet immédiat.'
      );
      onRefresh();
    } catch (err) {
      setMsg(err instanceof Error ? err.message : 'Action impossible');
    } finally {
      setBusy(false);
    }
  };

  const handleRollback = async (guardId: string) => {
    setBusy(true);
    try {
      await api.rollbackDiffGuard(guardId);
      setMsg('Rollback effectué : modification restaurée sur snapshot antérieur.');
      onRefresh();
    } catch (err) {
      setMsg(err instanceof Error ? err.message : 'Erreur restauration rollback');
    } finally {
      setBusy(false);
    }
  };

  const citationRate = geoMentions.length
    ? Math.round((geoMentions.filter((m) => m.brandMentioned).length / geoMentions.length) * 100)
    : 0;

  const subTabs: Array<{ id: InnovTab; label: string }> = [
    { id: 'geo', label: '1. GEO & AI Telemetry' },
    { id: 'proof_of_index', label: '2. Proof-of-Index & Revenue' },
    { id: 'zero_party', label: '3. Zero-Party Intent Graph' },
    { id: 'give_to_get', label: '4. Give-to-Get Data Network' },
    { id: 'diff_guard', label: '5. SEO Diff & Rollback Guard' },
  ];

  return (
    <div className="space-y-4 sm:space-y-6">
      <div>
        <div className="flex items-center gap-1.5 sm:gap-2 text-[10.5px] sm:text-xs font-mono text-indigo-700 dark:text-indigo-400">
          <Sparkles className="w-3.5 h-3.5 shrink-0" />
          <span>{lang === 'fr' ? 'Suite SEO & GEO' : 'SEO & GEO Suite'}</span>
        </div>
        <h1 className="font-display text-lg sm:text-2xl font-bold text-slate-950 dark:text-white mt-0.5 leading-tight">
          {lang === 'fr' ? 'Suite SEO & GEO — Visibilité IA, Indexation & Protection' : 'SEO & GEO Suite — AI Visibility, Indexing & Protection'}
        </h1>
        <p className="text-[11.5px] sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5 leading-snug">
          {lang === 'fr'
            ? 'Télémétrie croisée combinant réponses génératives IA, logs bots, indexation réelle, intention sans cookie et garde-fous causaux.'
            : 'Cross-telemetry combining generative AI citations, bot logs, indexing proofs, cookieless intent and causal rollback guards.'}
        </p>
      </div>

      {/* Horizontal Sub-Nav */}
      <div className="flex items-center gap-1 overflow-x-auto gseo-no-scrollbar border-b border-slate-200 dark:border-slate-800 pb-px -mx-1 px-1">
        {subTabs.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`px-3 sm:px-3.5 py-2 sm:py-2.5 text-[11.5px] sm:text-xs font-medium border-b-2 transition-colors whitespace-nowrap shrink-0 ${
              tab === t.id
                ? 'border-indigo-600 text-indigo-700 dark:text-indigo-400 dark:border-indigo-400'
                : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {msg && (
        <div className="rounded-xl border border-teal-500/30 bg-teal-500/5 px-4 py-3 text-xs text-teal-800 dark:text-teal-300">
          {msg}
        </div>
      )}

      {/* INNOVATION 1: GEO & AI ANSWER TELEMETRY */}
      {tab === 'geo' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-4">
              <p className="text-xs text-slate-500">Taux de citation IA observé</p>
              <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-indigo-700 dark:text-indigo-400">{citationRate}%</p>
              <p className="text-[11px] text-slate-500 mt-1">Analyse en direct · {geoMentions.length} requête(s)</p>
            </div>
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-4">
              <p className="text-xs text-slate-500">Hits crawlers IA (logs serveur)</p>
              <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-slate-950 dark:text-white">
                {botHits.filter((b) => /GPTBot|ClaudeBot|Perplexity/i.test(b.botFamily)).length}
              </p>
              <p className="text-[11px] font-mono text-slate-500 mt-1">crawler · /v1/collect/bot</p>
            </div>
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-4 flex flex-col justify-between">
              <p className="text-xs text-slate-500">Directives /llms.txt actives</p>
              <a
                href={`/llms.txt?siteId=${encodeURIComponent(site?.id || '')}`}
                target="_blank"
                rel="noreferrer"
                className="font-mono text-sm font-semibold text-indigo-600 dark:text-indigo-400 hover:underline mt-2"
              >
                Inspecter /llms.txt →
              </a>
            </div>
          </div>

          <form onSubmit={handleAddGeo} className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-4 grid grid-cols-1 md:grid-cols-12 gap-3">
            <select
              value={engine}
              onChange={(e) => setEngine(e.target.value as GeoMentionRecord['engine'])}
              className="md:col-span-2 min-h-[40px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-xs"
            >
              <option value="ChatGPT">ChatGPT</option>
              <option value="Perplexity">Perplexity</option>
              <option value="Claude">Claude</option>
              <option value="Gemini">Gemini</option>
              <option value="Google AI Overview">AI Overview</option>
            </select>
            <input
              value={queryPrompt}
              onChange={(e) => setQueryPrompt(e.target.value)}
              placeholder="Prompt testé (ex: meilleure agence SEO Cotonou)…"
              className="md:col-span-5 min-h-[40px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-xs"
            />
            <select
              value={cited ? 'yes' : 'no'}
              onChange={(e) => setCited(e.target.value === 'yes')}
              className="md:col-span-2 min-h-[40px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-xs"
            >
              <option value="yes">Marque citée</option>
              <option value="no">Absente</option>
            </select>
            <input
              value={citedUrl}
              onChange={(e) => setCitedUrl(e.target.value)}
              placeholder="/url-citee"
              className="md:col-span-1 min-h-[40px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2.5 text-xs font-mono"
            />
            <button
              type="submit"
              disabled={!site || busy || !queryPrompt.trim()}
              className="md:col-span-2 min-h-[40px] rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-medium inline-flex items-center justify-center gap-1.5 disabled:opacity-50"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Consigner</span>
            </button>
          </form>

          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Bot className="w-4 h-4 text-indigo-600" />
                <h2 className="text-sm font-semibold text-slate-900 dark:text-white">Journal des citations génératives (GEO)</h2>
              </div>
              <span className="text-xs text-slate-500">Vérification moteurs IA</span>
            </div>
            <div className="overflow-x-auto gseo-scroll max-h-[420px]">
              <table className="w-full text-left text-xs">
                <thead className="text-slate-500 border-b border-slate-100 dark:border-slate-800">
                  <tr>
                    <th className="py-2.5 px-5 font-medium">Moteur IA</th>
                    <th className="py-2.5 px-4 font-medium">Requête / Prompt</th>
                    <th className="py-2.5 px-4 font-medium">Citation</th>
                    <th className="py-2.5 px-4 font-medium">URL source</th>
                    <th className="py-2.5 px-5 font-medium text-right">Date</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                  {geoMentions.map((m) => (
                    <tr key={m.id}>
                      <td className="py-2.5 px-5 font-mono uppercase text-indigo-700 dark:text-indigo-400">{m.engine}</td>
                      <td className="py-2.5 px-4 font-medium text-slate-900 dark:text-white">{m.query}</td>
                      <td className={`py-2.5 px-4 font-mono ${m.brandMentioned ? 'text-emerald-600' : 'text-rose-600'}`}>
                        {m.brandMentioned ? 'Citée' : 'Absente'}
                      </td>
                      <td className="py-2.5 px-4 font-mono text-slate-500">{m.citedUrl || '—'}</td>
                      <td className="py-2.5 px-5 text-right font-mono text-slate-400">
                        {new Date(m.observedAt).toLocaleDateString(lang === 'fr' ? 'fr-FR' : 'en-US')}
                      </td>
                    </tr>
                  ))}
                  {geoMentions.length === 0 && (
                    <tr>
                      <td colSpan={5} className="py-8 text-center text-slate-500">Aucune observation GEO enregistrée pour ce site.</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* INNOVATION 2: PROOF-OF-INDEX & LOG-TO-REVENUE MATRIX */}
      {tab === 'proof_of_index' && (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                Proof-of-Index & Log-to-Revenue Matrix
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Croisement en temps réel des passages de robots, du statut d’indexation et des conversions mesurées sur le site.
              </p>
            </div>
            <span className="text-xs font-mono text-teal-700 dark:text-teal-400">budget crawl vs rentabilité</span>
          </div>
          <div className="overflow-x-auto gseo-scroll max-h-[420px]">
            <table className="w-full text-left text-xs">
              <thead className="text-slate-500 border-b border-slate-100 dark:border-slate-800">
                <tr>
                  <th className="py-2.5 px-5 font-medium">URL</th>
                  <th className="py-2.5 px-4 font-medium">Bots détectés</th>
                  <th className="py-2.5 px-4 font-medium">Indexation</th>
                  <th className="py-2.5 px-4 font-medium text-right">Visites Analytics</th>
                  <th className="py-2.5 px-4 font-medium text-right">Conversions</th>
                  <th className="py-2.5 px-5 font-medium text-right">Verdict budget crawl</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                {proofOfIndex.map((row) => (
                  <tr key={row.url}>
                    <td className="py-2.5 px-5 font-mono text-slate-900 dark:text-white">{row.url}</td>
                    <td className="py-2.5 px-4 font-mono tabular-nums text-indigo-700 dark:text-indigo-400">{row.botHits30d}</td>
                    <td className="py-2.5 px-4 font-mono">
                      {row.indexedObserved ? `HTTP ${row.httpStatus || 200} · Indexée` : 'Non indexée'}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums">{row.visitors30d}</td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums font-semibold text-teal-700 dark:text-teal-400">{row.conversions30d}</td>
                    <td className="py-2.5 px-5 text-right font-mono">
                      <span className={row.crawlWasteFlag ? 'text-amber-600' : 'text-emerald-600'}>
                        {row.crawlWasteFlag ? 'Budget gaspillé (0 conv.)' : 'Rentable'}
                      </span>
                    </td>
                  </tr>
                ))}
                {proofOfIndex.length === 0 && (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-slate-500">
                      Exécutez un crawl ou ingérez des hits tracker/bots pour alimenter la matrice Proof-of-Index.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* INNOVATION 3: ZERO-PARTY INTENT GRAPH */}
      {tab === 'zero_party' && (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Compass className="w-4 h-4 text-teal-600" />
              <div>
                <h2 className="text-sm font-semibold text-slate-900 dark:text-white">Zero-Party Intent Graph (Cookieless-first)</h2>
                <p className="text-xs text-slate-500">Reconstitution d’intention à partir du scroll, de l’hésitation formulaire et de la recherche interne.</p>
              </div>
            </div>
            <span className="text-xs text-slate-500">Mesure directe</span>
          </div>
          <div className="overflow-x-auto gseo-scroll max-h-[420px]">
            <table className="w-full text-left text-xs">
              <thead className="text-slate-500 border-b border-slate-100 dark:border-slate-800">
                <tr>
                  <th className="py-2.5 px-5 font-medium">Page</th>
                  <th className="py-2.5 px-4 font-medium text-right">Scroll moy.</th>
                  <th className="py-2.5 px-4 font-medium text-right">Hésitation form.</th>
                  <th className="py-2.5 px-4 font-medium">Stade détecté</th>
                  <th className="py-2.5 px-5 font-medium">CTA / Action recommandée</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                {zeroPartyIntent.map((sig) => (
                  <tr key={sig.path}>
                    <td className="py-2.5 px-5 font-mono text-slate-900 dark:text-white">{sig.path}</td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums">{sig.avgScrollDepthPct}%</td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums">{sig.avgFormHesitationMs} ms</td>
                    <td className="py-2.5 px-4 font-mono text-indigo-700 dark:text-indigo-400">{sig.inferredIntent}</td>
                    <td className="py-2.5 px-5 text-slate-600 dark:text-slate-300">{sig.recommendedAction}</td>
                  </tr>
                ))}
                {zeroPartyIntent.length === 0 && (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-slate-500">Aucun signal comportemental sans cookie collecté pour ce site.</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* INNOVATION 4: GIVE-TO-GET DATA NETWORK v2 */}
      {tab === 'give_to_get' && (
        <div className="space-y-6">
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="space-y-1.5">
              <div className="flex items-center gap-2 text-teal-700 dark:text-teal-400 text-xs font-semibold">
                <Award className="w-4 h-4" />
                <span>Économie Give-to-Get · Genuis Data Network v2 (k-anonymity ≥ 5)</span>
              </div>
              <p className="text-sm text-slate-700 dark:text-slate-300">
                Autorisez le partage agrégé et anonymisé (zéro URL privée, zéro PII) pour débloquer automatiquement <strong className="font-mono">+25 Genuis Credits</strong> et les benchmarks sectoriels comparatifs.
              </p>
              <p className="text-xs font-mono text-slate-500">
                Statut : {organization.dataNetworkOptIn ? 'opt-in actif · crédits débloqués' : 'non activé'} · Crédits actuels : {organization.creditsBalance}
              </p>
            </div>
            <button
              type="button"
              onClick={handleToggleGiveToGet}
              disabled={busy}
              className={`min-h-[42px] px-5 rounded-xl text-xs font-medium whitespace-nowrap shrink-0 ${
                organization.dataNetworkOptIn
                  ? 'border border-rose-300 text-rose-700 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/30'
                  : 'bg-teal-600 hover:bg-teal-700 text-white'
              }`}
            >
              {organization.dataNetworkOptIn ? 'Révoquer le partage' : 'Activer Give-to-Get (+25 crédits)'}
            </button>
          </div>

          {benchmarks && (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-5 space-y-4">
              <div className="flex items-center justify-between text-xs">
                <h3 className="font-semibold text-sm text-slate-900 dark:text-white">
                  Benchmarks sectoriels agrégés ({benchmarks.contributorsCount} domaines · seuil k={benchmarks.minimumRequired})
                </h3>
                <span className="text-slate-500">Moyenne secteur</span>
              </div>
              {!benchmarks.thresholdMet ? (
                <div className="rounded-xl border border-amber-500/30 bg-amber-500/5 p-4 text-xs text-amber-800 dark:text-amber-300 flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 shrink-0" />
                  <span>{benchmarks.reason || 'Seuil minimum k=5 requis pour afficher les agrégats.'}</span>
                </div>
              ) : (
                benchmarks.benchmarks && (
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 text-xs space-y-1">
                      <p className="font-semibold text-slate-900 dark:text-white">Score SEO médian</p>
                      <p className="font-mono text-teal-700 dark:text-teal-400">{benchmarks.benchmarks.avgSeoScore}/100</p>
                      <p className="font-mono text-slate-500">Collectif anonymisé (k ≥ 5)</p>
                    </div>
                    <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 text-xs space-y-1">
                      <p className="font-semibold text-slate-900 dark:text-white">Temps de réponse serveur médian</p>
                      <p className="font-mono text-teal-700 dark:text-teal-400">{benchmarks.benchmarks.avgLoadSpeedMs} ms</p>
                      <p className="font-mono text-slate-500">Moyenne réseau</p>
                    </div>
                    <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 text-xs space-y-1">
                      <p className="font-semibold text-slate-900 dark:text-white">Taux de rebond moyen</p>
                      <p className="font-mono text-teal-700 dark:text-teal-400">{benchmarks.benchmarks.avgBounceRatePct}%</p>
                      <p className="font-mono text-slate-500">{benchmarks.contributorsCount} sites participants</p>
                    </div>
                  </div>
                )
              )}
            </div>
          )}
        </div>
      )}

      {/* INNOVATION 5: AUTONOMOUS SEO DIFF & ROLLBACK GUARD */}
      {tab === 'diff_guard' && (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <GitBranch className="w-4 h-4 text-teal-600" />
              <div>
                <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Autonomous SEO Diff & Rollback Guard
                </h2>
                <p className="text-xs text-slate-500">
                  Suivi avant/après chaque modification (title, canonical, schema, contenu) normalisé sur la saisonnalité avec rollback 1 clic.
                </p>
              </div>
            </div>
            <span className="text-xs font-mono text-slate-500">{seoDiffGuards.length} garde-fou(s)</span>
          </div>

          <div className="divide-y divide-slate-100 dark:divide-slate-800 gseo-scroll max-h-[380px] pr-1">
            {seoDiffGuards.map((g) => (
              <div key={g.id} className="p-5 space-y-3 text-xs">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <span className="font-mono uppercase text-[11px] text-indigo-700 dark:text-indigo-400">{g.changeType}</span>
                    <h3 className="font-semibold text-sm text-slate-900 dark:text-white">{g.summary}</h3>
                    <p className="font-mono text-[11px] text-slate-500">{g.targetUrl} · {new Date(g.createdAt).toLocaleString('fr-FR')}</p>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className={`font-mono ${g.status === 'rolled_back' ? 'text-rose-600' : g.causalVerdict === 'regression_alert' ? 'text-amber-600' : 'text-emerald-600'}`}>
                      {g.status === 'rolled_back' ? 'Annulé (rollback)' : `Verdict : ${g.causalVerdict}`}
                    </span>
                    {g.status !== 'rolled_back' && (
                      <button
                        type="button"
                        onClick={() => handleRollback(g.id)}
                        disabled={busy}
                        className="min-h-[34px] px-3 rounded-lg border border-rose-300 dark:border-rose-800 text-rose-700 dark:text-rose-300 inline-flex items-center gap-1.5 hover:bg-rose-50 dark:hover:bg-rose-950/30"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>Rollback 1 clic</span>
                      </button>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 font-mono text-[11px]">
                  <div className="rounded-xl bg-rose-50/60 dark:bg-rose-950/20 border border-rose-200/70 dark:border-rose-900/40 p-3">
                    <p className="text-rose-700 dark:text-rose-400 mb-1">Avant (snapshot) · {g.preWindowVisitors} vis.</p>
                    <p className="text-slate-700 dark:text-slate-300 break-words">{g.beforeSnapshot}</p>
                  </div>
                  <div className="rounded-xl bg-emerald-50/60 dark:bg-emerald-950/20 border border-emerald-200/70 dark:border-emerald-900/40 p-3">
                    <p className="text-emerald-700 dark:text-emerald-400 mb-1">Après · {g.postWindowVisitors ?? 'fenêtre en cours'} (saisonn. {g.networkSeasonalDeltaPct}%)</p>
                    <p className="text-slate-700 dark:text-slate-300 break-words">{g.afterSnapshot}</p>
                  </div>
                </div>
              </div>
            ))}
            {seoDiffGuards.length === 0 && (
              <div className="p-8 text-center text-xs text-slate-500 flex flex-col items-center gap-2">
                <History className="w-5 h-5 text-slate-400" />
                <span>Appliquez un correctif depuis le War Room SEO pour déclencher un suivi Diff & Rollback automatique.</span>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
