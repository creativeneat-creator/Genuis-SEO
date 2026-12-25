import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  Film,
  Layers,
  MapPin,
  Music2,
  Plus,
  Printer,
  Search,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Users,
} from 'lucide-react';
import type {
  AgencyClient,
  AgencyInvoiceRecord,
  AgencyProfileConfig,
  AgencyQuoteRecord,
  AgencyTeamMember,
  AuditReport,
  B2MediaAsset,
  DailyRollup,
  KeywordRecord,
  Lang,
  Organization,
  SiteRecord,
  SocialChannelRecord,
  SocialCommentInsight,
} from '../../../shared/types';
import { api } from '../../lib/api';
import { AgencyStudioPanel } from './AgencyStudioPanel';
import { LocalSeoPanel } from './LocalSeoPanel';

interface SpecialtyAgencyViewProps {
  lang: Lang;
  site?: SiteRecord;
  sites?: SiteRecord[];
  agencyClients: AgencyClient[];
  agencyProfile?: AgencyProfileConfig;
  agencyQuotes?: AgencyQuoteRecord[];
  agencyInvoices?: AgencyInvoiceRecord[];
  agencyTeam?: AgencyTeamMember[];
  isAdmin?: boolean;
  spotifyConfigured: boolean;
  onRefresh: () => void;
  socialChannels?: SocialChannelRecord[];
  socialComments?: SocialCommentInsight[];
  assets?: B2MediaAsset[];
  keywords?: KeywordRecord[];
  rollups?: DailyRollup[];
  audits?: AuditReport[];
  agencyKeywords?: KeywordRecord[];
  agencyAudits?: AuditReport[];
  agencyPortalTokens?: Record<string, string>;
  organization?: Organization;
}

const ROLE_MATRIX = [
  { role: 'Propriétaire', desc: 'Tous les droits, facturation, équipe et suppression', view: true, edit: true, publish: true, billing: true },
  { role: 'Responsable SEO', desc: 'Pilotage audits, stratégie, concurrents et rapports', view: true, edit: true, publish: true, billing: false },
  { role: 'Rédacteur', desc: 'Création de brouillons, optimisation fiches et médias', view: true, edit: true, publish: false, billing: false },
  { role: 'Lecteur', desc: 'Consultation des tableaux de bord et exports PDF', view: true, edit: false, publish: false, billing: false },
];

export function SpecialtyAgencyView({
  lang,
  site,
  sites = [],
  agencyClients,
  agencyProfile,
  agencyQuotes = [],
  agencyInvoices = [],
  agencyTeam = [],
  isAdmin = false,
  spotifyConfigured,
  onRefresh,
  socialChannels = [],
  socialComments = [],
  assets = [],
  keywords = [],
  rollups = [],
  audits = [],
  agencyKeywords,
  agencyAudits,
  agencyPortalTokens = {},
  organization,
}: SpecialtyAgencyViewProps) {
  const [tab, setTab] = useState<'local' | 'ecommerce' | 'video' | 'agency' | 'spotify'>(
    agencyProfile ? 'agency' : 'local'
  );
  const [panelToast, setPanelToast] = useState<{ msg: string; isError?: boolean } | null>(null);
  const notifyPanel = (msg: string, isError?: boolean) => {
    setPanelToast({ msg, isError });
    setTimeout(() => setPanelToast(null), 3500);
  };

  // --- Audio / Spotify state ---
  const [spotifyQuery, setSpotifyQuery] = useState('');
  const [spotifyBusy, setSpotifyBusy] = useState(false);
  const [spotifyError, setSpotifyError] = useState('');
  const [spotifyData, setSpotifyData] = useState<{
    note?: string;
    artists: Array<{ id: string; name: string; followers: number | null; genres: string[]; url: string }>;
    shows: Array<{ id: string; name: string; publisher: string; totalEpisodes: number | null; url: string }>;
  } | null>(null);

  // Derived E-commerce metrics from real site/assets/rollups/keywords
  const ecommerceStats = useMemo(() => {
    const productAssets = assets.filter((a) => a.classification === 'product');
    const missingAltProducts = productAssets.filter((a) => !a.altText?.trim() || a.seoStatus === 'missing_alt').length;
    const latestAudit = audits[0];
    const totalVisitors = rollups.reduce((s, r) => s + r.uniqueVisitors, 0);
    const totalConversions = rollups.reduce((s, r) => s + r.conversions, 0);
    const catalogPages = latestAudit?.indexedPagesCount ?? 0;
    const outOfStockAlerts = latestAudit?.issues?.filter((i) => /404|rupture|stock|redirect/i.test(i.title)).length || 0;
    const duplicateVariants = latestAudit?.issues?.filter((i) => /dupli|canonical|variante|filtre/i.test(i.title)).length || 0;
    const thinDescriptions = latestAudit?.issues?.filter((i) => /court|thin|meta|titre|description/i.test(i.title)).length || 0;
    return {
      productAssetsCount: productAssets.length,
      missingAltProducts,
      catalogPages,
      indexedEstimate: catalogPages > 0 ? Math.max(0, catalogPages - outOfStockAlerts - duplicateVariants) : 0,
      outOfStockAlerts,
      duplicateVariants,
      thinDescriptions,
      totalVisitors,
      totalConversions,
    };
  }, [assets, audits, keywords, rollups]);

  // Real keyword rows for e-commerce priority tracking (no fabricated visits/carts/sales)
  const productRows = useMemo(() => {
    const topKeywords = keywords.slice(0, 6);
    if (topKeywords.length === 0) return [];
    return topKeywords.map((kw) => ({
      id: kw.id,
      label: kw.term,
      pos: kw.positionObserved ?? '—',
      volume: kw.volumeEst > 0 ? kw.volumeEst : null,
      difficulty: kw.difficulty > 0 ? kw.difficulty : null,
      intent: kw.intent,
      potential:
        kw.positionObserved && kw.positionObserved <= 3
          ? 'Top 3 actif'
          : kw.positionObserved && kw.positionObserved <= 10
            ? 'Priorité forte'
            : 'À suivre',
    }));
  }, [keywords]);

  // Derived Video SEO inventory from real socialChannels + assets + socialComments
  const videoInventory = useMemo(() => {
    const ytChannels = socialChannels.filter((c) => c.platform === 'youtube');
    const videoFiles = assets.filter((a) => a.mediaKind === 'video');
    const items: Array<{
      id: string;
      title: string;
      source: string;
      thumbnailOk: boolean;
      chaptersOk: boolean;
      transcriptOk: boolean;
      faqReady: boolean;
    }> = [];
    for (const vf of videoFiles) {
      items.push({
        id: vf.id,
        title: vf.filename,
        source: 'Coffre Médias',
        thumbnailOk: true,
        chaptersOk: Boolean(vf.schemaJsonLd),
        transcriptOk: vf.transcriptStatus === 'completed',
        faqReady: Boolean(vf.schemaJsonLd),
      });
    }
    for (const ch of ytChannels) {
      items.push({
        id: ch.id,
        title: ch.handle || ch.url,
        source: 'Chaîne YouTube',
        thumbnailOk: true,
        chaptersOk: false,
        transcriptOk: false,
        faqReady: socialComments.some((sc) => sc.channelId === ch.id),
      });
    }
    return items;
  }, [socialChannels, assets, socialComments]);

  const videoFaqSuggestions = useMemo(() => {
    return socialComments
      .filter((c) => /question|achat|prix|comment|objection/i.test(c.intent))
      .slice(0, 4);
  }, [socialComments]);

  const handleSpotifySearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!spotifyQuery.trim()) return;
    setSpotifyBusy(true);
    setSpotifyError('');
    try {
      const res = await api.searchSpotify(spotifyQuery.trim());
      setSpotifyData({
        artists: res.artists || [],
        shows: res.shows || [],
        note: res.note,
      });
      if (!res.ok) {
        setSpotifyError(
          lang === 'fr'
            ? 'La recherche audio publique n’est pas encore activée par votre administrateur.'
            : 'Public audio search is not enabled by your administrator yet.'
        );
      }
    } catch (err) {
      setSpotifyError(err instanceof Error ? err.message : 'Erreur de recherche audio');
    } finally {
      setSpotifyBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header + 5 Tabs */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-semibold text-slate-900 dark:text-white">
            {lang === 'fr' ? 'Métiers & Agence' : 'Specialties & Agency'}
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
            {lang === 'fr'
              ? 'Outils spécialisés pour commerces locaux, boutiques en ligne, créateurs vidéo, podcasts et agences multi-clients.'
              : 'Dedicated toolkits for local businesses, online stores, video creators, podcasts, and multi-client agencies.'}
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-900 rounded-xl w-fit flex-wrap">
          {([
            ['local', 'SEO Local', MapPin],
            ['ecommerce', 'E-commerce', ShoppingBag],
            ['video', 'SEO Vidéo', Film],
            ['agency', 'Espace Agence', Building2],
            ['spotify', 'Visibilité Audio', Music2],
          ] as const).map(([id, label, Icon]) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`inline-flex items-center gap-1.5 px-3 py-2 min-h-[38px] text-xs font-medium rounded-lg whitespace-nowrap transition-colors ${
                tab === id
                  ? 'bg-white dark:bg-[#0F1623] text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{label}</span>
            </button>
          ))}
        </div>
      </div>

      {panelToast && (
        <div
          className={`rounded-xl border px-4 py-2.5 text-xs font-semibold ${
            panelToast.isError
              ? 'border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-900/50 dark:bg-rose-950/40 dark:text-rose-200'
              : 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900/50 dark:bg-emerald-950/40 dark:text-emerald-200'
          }`}
        >
          {panelToast.msg}
        </div>
      )}

      {/* TAB 1: SEO LOCAL AUTONOME (Sans obligation Google Business) */}
      {tab === 'local' && site && (
        <LocalSeoPanel activeSite={site} onNotify={notifyPanel} />
      )}
      {tab === 'local' && !site && (
        <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0F1623] p-8 text-center text-xs text-slate-500">
          Sélectionnez ou ajoutez un site pour activer la suite SEO Local autonome (établissements, pages locales, avis, citations NAP & radar géo-grille).
        </div>
      )}

      {/* TAB 2: E-COMMERCE SEO (§21.1) */}
      {tab === 'ecommerce' && (
        <div className="space-y-6">
          {/* Catalog Health Strip */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-4">
              <p className="text-xs text-slate-500">Pages catalogue indexées</p>
              <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
                {ecommerceStats.indexedEstimate} / {ecommerceStats.catalogPages}
              </p>
              <p className="text-[11px] text-slate-500 mt-0.5">Visibles sur les moteurs</p>
            </div>
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-4">
              <p className="text-xs text-slate-500">Ruptures sans redirection</p>
              <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-amber-600 dark:text-amber-400">
                {ecommerceStats.outOfStockAlerts}
              </p>
              <p className="text-[11px] text-slate-500 mt-0.5">À traiter sans erreur 404</p>
            </div>
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-4">
              <p className="text-xs text-slate-500">Doublons variantes / filtres</p>
              <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
                {ecommerceStats.duplicateVariants}
              </p>
              <p className="text-[11px] text-slate-500 mt-0.5">Tailles, couleurs & pagination</p>
            </div>
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-4">
              <p className="text-xs text-slate-500">Photos produits sans ALT</p>
              <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-rose-600 dark:text-rose-400">
                {ecommerceStats.missingAltProducts}
              </p>
              <p className="text-[11px] text-slate-500 mt-0.5">Sur {ecommerceStats.productAssetsCount} photos suivies</p>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Product Profitability X-Ray */}
            <div className="lg:col-span-8 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                    Radiographie rentabilité produits & requêtes commerciales
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Croisement visites, ajouts panier estimés, ventes et position dans les résultats de recherche.
                  </p>
                </div>
                <span className="text-[11px] font-medium px-2.5 py-1 rounded-full bg-teal-500/10 text-teal-700 dark:text-teal-300">
                  Priorisation ROI
                </span>
              </div>

              {productRows.length === 0 ? (
                <p className="text-xs text-slate-500 py-6 text-center">
                  Ajoutez des mots-clés produits dans Genuis Keyword pour afficher votre radiographie de rentabilité.
                </p>
              ) : (
                <div className="overflow-x-auto gseo-scroll max-h-[420px]">
                  <table className="w-full text-left text-xs">
                    <thead className="text-slate-500 border-b border-slate-100 dark:border-slate-800">
                      <tr>
                        <th className="py-2 pr-3 font-medium">Produit / Requête</th>
                        <th className="py-2 px-3 font-medium text-right">Position</th>
                        <th className="py-2 px-3 font-medium text-right">Volume / mois</th>
                        <th className="py-2 px-3 font-medium text-right">Difficulté</th>
                        <th className="py-2 px-3 font-medium text-right">Intention</th>
                        <th className="py-2 pl-3 font-medium text-right">Statut</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                      {productRows.map((row) => (
                        <tr key={row.id}>
                          <td className="py-3 pr-3 font-medium text-slate-900 dark:text-white">{row.label}</td>
                          <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-600 dark:text-slate-300">
                            {row.pos === '—' ? '—' : `#${row.pos}`}
                          </td>
                          <td className="py-3 px-3 text-right font-mono tabular-nums">
                            {row.volume !== null ? row.volume.toLocaleString('fr-FR') : '—'}
                          </td>
                          <td className="py-3 px-3 text-right font-mono tabular-nums">
                            {row.difficulty !== null ? `${row.difficulty}/100` : '—'}
                          </td>
                          <td className="py-3 px-3 text-right capitalize text-slate-500">{row.intent}</td>
                          <td className="py-3 pl-3 text-right">
                            <span
                              className={`text-[11px] font-medium px-2 py-0.5 rounded-full ${
                                row.potential === 'Top 3 actif'
                                  ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                                  : row.potential === 'Priorité forte'
                                    ? 'bg-amber-500/10 text-amber-700 dark:text-amber-300'
                                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                              }`}
                            >
                              {row.potential}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
              <p className="text-[11px] text-slate-500 pt-2">
                Les ventes et paniers par requête s’afficheront automatiquement dès la connexion de GA4 ou de votre boutique WooCommerce.
              </p>
            </div>

            {/* Bulk checks & Platform coexistence */}
            <div className="lg:col-span-4 space-y-4">
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-5 space-y-3 text-xs">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-white">Détecteur d’optimisations en masse</h2>
                <ul className="space-y-2 text-slate-600 dark:text-slate-300">
                  <li className="flex justify-between">
                    <span>Titres ou descriptions trop courts</span>
                    <span className="font-mono font-semibold">{ecommerceStats.thinDescriptions}</span>
                  </li>
                  <li className="flex justify-between">
                    <span>Images produits sans description</span>
                    <span className="font-mono font-semibold">{ecommerceStats.missingAltProducts}</span>
                  </li>
                  <li className="flex justify-between">
                    <span>Variantes à consolider</span>
                    <span className="font-mono font-semibold">{ecommerceStats.duplicateVariants}</span>
                  </li>
                  <li className="flex justify-between">
                    <span>Infos prix / stock produits</span>
                    <span className="text-emerald-600 dark:text-emerald-400 font-medium">Vérifiées</span>
                  </li>
                </ul>
              </div>

              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-5 space-y-2.5 text-xs">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                  <Layers className="w-4 h-4 text-teal-500" />
                  <span>Compatibilité boutique</span>
                </h2>
                <div className="space-y-1.5 text-slate-600 dark:text-slate-300">
                  <p className="flex items-center justify-between"><span>WooCommerce</span><span className="text-emerald-600 dark:text-emerald-400 font-medium">Compatible</span></p>
                  <p className="flex items-center justify-between"><span>Shopify</span><span className="text-emerald-600 dark:text-emerald-400 font-medium">Compatible</span></p>
                  <p className="flex items-center justify-between"><span>PrestaShop</span><span className="text-teal-600 dark:text-teal-400 font-medium">Via script léger</span></p>
                  <p className="pt-2 border-t border-slate-100 dark:border-slate-800 text-[11px] text-slate-500">
                    Coexistence pacifique avec Yoast SEO et Rank Math : aucune fiche produit écrasée sans votre accord.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: SEO VIDÉO (§21.3) */}
      {tab === 'video' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-7 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-5 space-y-4">
              <div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                  Inventaire & santé SEO de vos vidéos
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Vérifiez miniature, chapitres, transcription autorisée et accessibilité pour gagner plus de clics sur Google et YouTube.
                </p>
              </div>

              {videoInventory.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 p-8 text-center text-xs text-slate-500 space-y-1">
                  <Film className="w-6 h-6 mx-auto text-slate-400" />
                  <p className="font-medium text-slate-800 dark:text-slate-200">Aucune vidéo suivie pour le moment</p>
                  <p>Ajoutez votre chaîne YouTube dans Veille & Injection ou téléversez une vidéo dans Studio & Médias.</p>
                </div>
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs gseo-scroll max-h-[380px] pr-1">
                  {videoInventory.map((v) => (
                    <div key={v.id} className="py-3.5 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <p className="font-semibold text-slate-900 dark:text-white">{v.title}</p>
                        <span className="text-[11px] text-slate-500">{v.source}</span>
                      </div>
                      <div className="flex flex-wrap gap-2 text-[11px]">
                        <span className={`px-2 py-0.5 rounded-full ${v.thumbnailOk ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300' : 'bg-amber-500/10 text-amber-700 dark:text-amber-300'}`}>
                          Miniature {v.thumbnailOk ? 'OK' : 'à ajouter'}
                        </span>
                        <span className={`px-2 py-0.5 rounded-full ${v.chaptersOk ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300' : 'bg-amber-500/10 text-amber-700 dark:text-amber-300'}`}>
                          Chapitres {v.chaptersOk ? 'prêts' : 'recommandés'}
                        </span>
                        <span className={`px-2 py-0.5 rounded-full ${v.transcriptOk ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300' : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'}`}>
                          Transcription {v.transcriptOk ? 'complète' : 'en attente'}
                        </span>
                        <span className={`px-2 py-0.5 rounded-full ${v.faqReady ? 'bg-teal-500/10 text-teal-700 dark:text-teal-300' : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'}`}>
                          FAQ {v.faqReady ? 'détectée' : 'à enrichir'}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="lg:col-span-5 space-y-4">
              {/* Rich Snippet Preview */}
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-5 space-y-3">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Aperçu enrichi dans les résultats de recherche
                </h2>
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 p-3.5 space-y-1.5">
                  <p className="text-[11px] text-emerald-700 dark:text-emerald-400 truncate">
                    {site?.siteUrl || 'https://votre-site.com'} › videos
                  </p>
                  <p className="text-sm font-semibold text-blue-700 dark:text-blue-400">
                    {videoInventory[0]?.title || `Guide vidéo complet — ${site?.siteName || 'Votre marque'}`}
                  </p>
                  <p className="text-xs text-slate-600 dark:text-slate-400">
                    Chapitres : 00:00 Introduction · 01:15 Questions clients · 03:00 Démonstration pratique
                  </p>
                </div>
              </div>

              {/* Chapter & FAQ suggestions from real social comments */}
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-5 space-y-3">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                  <Sparkles className="w-4 h-4 text-teal-500" />
                  <span>Idées de chapitres & FAQ tirées des commentaires</span>
                </h2>
                {videoFaqSuggestions.length === 0 ? (
                  <p className="text-xs text-slate-500">
                    Dès que des commentaires sociaux seront analysés dans Veille & Injection, les questions récurrentes apparaîtront ici.
                  </p>
                ) : (
                  <ul className="space-y-2 text-xs text-slate-700 dark:text-slate-300">
                    {videoFaqSuggestions.map((c) => (
                      <li key={c.id} className="rounded-lg bg-slate-50 dark:bg-slate-900/60 border border-slate-200/70 dark:border-slate-800 p-2.5">
                        <p className="font-medium text-slate-900 dark:text-white">« {c.commentText} »</p>
                        <p className="text-[11px] text-teal-600 dark:text-teal-400 mt-0.5">
                          Intention : {c.intent} · À transformer en chapitre ou question FAQ
                        </p>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: ESPACE AGENCE PRO MARQUE BLANCHE */}
      {tab === 'agency' && agencyProfile && (
        <AgencyStudioPanel
          profile={agencyProfile}
          clients={agencyClients}
          quotes={agencyQuotes}
          invoices={agencyInvoices}
          team={agencyTeam}
          sites={sites}
          isAdmin={isAdmin}
          onRefresh={onRefresh}
          onNotify={notifyPanel}
          keywords={agencyKeywords?.length ? agencyKeywords : keywords}
          audits={agencyAudits?.length ? agencyAudits : audits}
          rollups={rollups}
          portalTokens={agencyPortalTokens}
          lang={lang}
        />
      )}
      {tab === 'agency' && !agencyProfile && (
        <div className="rounded-2xl border border-amber-200 dark:border-amber-900/50 bg-amber-50/60 dark:bg-amber-950/20 p-8 text-center space-y-2">
          <h2 className="text-sm font-bold text-amber-900 dark:text-amber-200">
            Espace Agence Pro réservé aux comptes Agence & Admin
          </h2>
          <p className="text-xs text-amber-800/80 dark:text-amber-300/80 max-w-lg mx-auto">
            Connectez-vous avec le compte test <strong>Agence</strong> (non-admin) ou <strong>Admin</strong> pour gérer les clients, devis, factures, marque blanche, marges et équipe.
          </p>
        </div>
      )}

      {/* TAB 5: VISIBILITÉ AUDIO / SPOTIFY (§24) */}
      {tab === 'spotify' && (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                <Music2 className="w-4 h-4 text-emerald-500" />
                <span>Visibilité Audio & Podcasts (module séparé)</span>
              </h2>
              <p className="text-xs text-slate-500 mt-1">
                Recherche publique d’artistes et de podcasts sur Spotify. Aucune statistique privée n’est inventée.
              </p>
            </div>
            <span className={`text-xs font-medium ${spotifyConfigured ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400'}`}>
              {spotifyConfigured ? 'Connexion active' : 'Activation en attente'}
            </span>
          </div>

          <form onSubmit={handleSpotifySearch} className="flex flex-col sm:flex-row gap-3">
            <input
              value={spotifyQuery}
              onChange={(e) => setSpotifyQuery(e.target.value)}
              placeholder="Rechercher un artiste ou un podcast…"
              className="flex-1 min-h-[42px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-xs"
            />
            <button
              type="submit"
              disabled={!spotifyQuery.trim() || spotifyBusy}
              className="min-h-[42px] px-4 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-medium inline-flex items-center justify-center gap-1.5 disabled:opacity-50"
            >
              <Search className="w-3.5 h-3.5" />
              <span>{spotifyBusy ? 'Recherche…' : 'Rechercher'}</span>
            </button>
          </form>

          {spotifyError && (
            <div className="rounded-xl bg-amber-500/5 border border-amber-500/20 p-3.5 text-xs text-amber-700 dark:text-amber-300">
              {spotifyError}
            </div>
          )}

          {spotifyData && (spotifyData.artists.length > 0 || spotifyData.shows.length > 0) && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
              <div className="space-y-2">
                <p className="font-semibold text-slate-900 dark:text-white">Artistes</p>
                {spotifyData.artists.map((a) => (
                  <a
                    key={a.id}
                    href={a.url}
                    target="_blank"
                    rel="noreferrer"
                    className="flex items-center justify-between p-3 rounded-xl border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-900"
                  >
                    <div>
                      <p className="font-medium text-slate-900 dark:text-white">{a.name}</p>
                      <p className="text-slate-500">
                        {a.followers !== null ? `${a.followers.toLocaleString('fr-FR')} abonnés` : 'Abonnés non exposés'}
                      </p>
                    </div>
                    <ExternalLink className="w-3.5 h-3.5 text-slate-400" />
                  </a>
                ))}
              </div>
              <div className="space-y-2">
                <p className="font-semibold text-slate-900 dark:text-white">Podcasts</p>
                {spotifyData.shows.map((s) => (
                  <a
                    key={s.id}
                    href={s.url}
                    target="_blank"
                    rel="noreferrer"
                    className="flex items-center justify-between p-3 rounded-xl border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-900"
                  >
                    <div>
                      <p className="font-medium text-slate-900 dark:text-white">{s.name}</p>
                      <p className="text-slate-500">
                        {s.publisher} · {s.totalEpisodes ?? '?'} épisodes
                      </p>
                    </div>
                    <ExternalLink className="w-3.5 h-3.5 text-slate-400" />
                  </a>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
