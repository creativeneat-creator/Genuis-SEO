import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Code2,
  Copy,
  FileText,
  Globe,
  Link2,
  MapPin,
  MessageSquare,
  Plus,
  Radar,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import type {
  DuplicateCheckResult,
  DuplicateMatchItem,
  DuplicateScanReport,
  LocalBranchRecord,
  LocalCitationRecord,
  LocalPageRecord,
  LocalReviewRecord,
  SiteRecord,
  TwoVoiceRewriteResult,
  Lang,
} from '../../../shared/types';
import { api } from '../../lib/api';

interface LocalSeoPanelProps {
  activeSite: SiteRecord;
  onNotify: (msg: string, isError?: boolean) => void;
  lang?: Lang;
}

type LocalTab = 'branches' | 'pages' | 'reviews' | 'citations' | 'geogrid';

export const LocalSeoPanel: React.FC<LocalSeoPanelProps> = ({ activeSite, onNotify, lang = 'fr' }) => {
  const isFr = lang === 'fr';
  const [tab, setTab] = useState<LocalTab>('branches');
  const [branches, setBranches] = useState<LocalBranchRecord[]>([]);
  const [pages, setPages] = useState<LocalPageRecord[]>([]);
  const [reviews, setReviews] = useState<LocalReviewRecord[]>([]);
  const [citations, setCitations] = useState<LocalCitationRecord[]>([]);
  const [loading, setLoading] = useState(false);

  // Branch form
  const [brName, setBrName] = useState('');
  const [brCity, setBrCity] = useState(activeSite.localProfile?.city || '');
  const [brDistrict, setBrDistrict] = useState('');
  const [brPhone, setBrPhone] = useState(activeSite.localProfile?.phone || '');
  const [brAddress, setBrAddress] = useState('');

  // Local page form
  const [pgCity, setPgCity] = useState(activeSite.localProfile?.city || '');
  const [pgDistrict, setPgDistrict] = useState('');
  const [pgKeyword, setPgKeyword] = useState('');

  // Duplicate Shield state
  const [draftCheck, setDraftCheck] = useState<DuplicateCheckResult | null>(null);
  const [draftChecking, setDraftChecking] = useState(false);
  const [twoVoiceOpen, setTwoVoiceOpen] = useState(false);
  const [twoVoiceLoading, setTwoVoiceLoading] = useState(false);
  const [twoVoiceData, setTwoVoiceData] = useState<TwoVoiceRewriteResult | null>(null);
  const [applyingVoice, setApplyingVoice] = useState(false);
  const [scanLoading, setScanLoading] = useState(false);
  const [scanReport, setScanReport] = useState<DuplicateScanReport | null>(null);
  const [settingCanonicalKey, setSettingCanonicalKey] = useState<string | null>(null);

  // Review form
  const [revAuthor, setRevAuthor] = useState('');
  const [revRating, setRevRating] = useState(5);
  const [revSource, setRevSource] = useState<LocalReviewRecord['source']>('direct_site');
  const [revComment, setRevComment] = useState('');
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});

  // Citation form
  const [citName, setCitName] = useState('');
  const [citUrl, setCitUrl] = useState('');

  // Geo-grid interactive cell
  const [selectedCell, setSelectedCell] = useState<number>(12);

  const [confirmDelete, setConfirmDelete] = useState<{ type: 'branch' | 'citation'; id: string } | null>(null);
  const [observedGridRanks, setObservedGridRanks] = useState<Record<number, number | null>>({});
  const gridSaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (gridSaveTimerRef.current) clearTimeout(gridSaveTimerRef.current);
    };
  }, []);

  const loadSuite = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.getLocalSuite(activeSite.id);
      setBranches(res.branches);
      setPages(res.pages);
      setReviews(res.reviews);
      setCitations(res.citations);
      const mappedRanks: Record<number, number | null> = {};
      if (res.gridRanks && typeof res.gridRanks === 'object') {
        for (const [k, v] of Object.entries(res.gridRanks)) {
          const idx = Number(k);
          if (Number.isInteger(idx) && idx >= 0 && idx < 25) {
            mappedRanks[idx] = typeof v === 'number' ? v : null;
          }
        }
      }
      setObservedGridRanks(mappedRanks);
    } catch (e) {
      onNotify(e instanceof Error ? e.message : isFr ? 'Erreur chargement SEO Local' : 'Failed to load Local SEO suite', true);
    } finally {
      setLoading(false);
    }
  }, [activeSite.id, isFr, onNotify]);

  useEffect(() => {
    loadSuite();
    setScanReport(null);
  }, [loadSuite]);

  // Debounced live uniqueness gauge for Local Page draft
  useEffect(() => {
    if (tab !== 'pages' || !pgCity.trim() || pgKeyword.trim().length < 2) {
      setDraftCheck(null);
      setDraftChecking(false);
      return;
    }
    let cancelled = false;
    setDraftChecking(true);
    const timer = setTimeout(() => {
      void api
        .checkLocalPageDuplicates({
          siteId: activeSite.id,
          city: pgCity.trim(),
          district: pgDistrict.trim() || undefined,
          targetKeyword: pgKeyword.trim(),
          title: `${pgKeyword.trim()} à ${pgCity.trim()}${pgDistrict.trim() ? ` (${pgDistrict.trim()})` : ''}`,
          bodyParagraph: `${activeSite.siteName} accompagne les clients à ${pgCity.trim()}${pgDistrict.trim() ? ` (${pgDistrict.trim()})` : ''} pour « ${pgKeyword.trim()} » avec réponse rapide et support direct.`,
        })
        .then((res) => {
          if (!cancelled) {
            setDraftCheck({
              status: res.status,
              scorePct: res.scorePct,
              uniqueScorePct: res.uniqueScorePct,
              matches: res.matches,
            });
          }
        })
        .catch(() => {
          if (!cancelled) setDraftCheck(null);
        })
        .finally(() => {
          if (!cancelled) setDraftChecking(false);
        });
    }, 380);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [tab, activeSite.id, pgCity, pgDistrict, pgKeyword]);

  const handleOpenTwoVoices = async () => {
    if (!pgCity.trim() || !pgKeyword.trim()) {
      onNotify(isFr ? 'Renseignez d’abord une ville et un mot-clé.' : 'Enter a city and keyword first.', true);
      return;
    }
    setTwoVoiceOpen(true);
    setTwoVoiceLoading(true);
    try {
      const res = await api.generateTwoVoices({
        siteId: activeSite.id,
        businessName: activeSite.siteName,
        city: pgCity.trim(),
        district: pgDistrict.trim() || undefined,
        targetKeyword: pgKeyword.trim(),
        phone: branches[0]?.phone || activeSite.localProfile?.phone || undefined,
      });
      setTwoVoiceData({
        similarityPct: res.similarityPct,
        googleVoice: res.googleVoice,
        salesVoice: res.salesVoice,
      });
    } catch (err) {
      setTwoVoiceOpen(false);
      onNotify(err instanceof Error ? err.message : isFr ? 'Erreur génération Deux voix' : 'Two Voices error', true);
    } finally {
      setTwoVoiceLoading(false);
    }
  };

  const handleApplyGoogleVoice = async () => {
    if (!twoVoiceData || !pgCity.trim() || !pgKeyword.trim()) return;
    setApplyingVoice(true);
    try {
      await api.createLocalPage({
        siteId: activeSite.id,
        branchId: branches[0]?.id,
        city: pgCity.trim(),
        district: pgDistrict.trim(),
        targetKeyword: pgKeyword.trim(),
        title: twoVoiceData.googleVoice.title,
        h1: twoVoiceData.googleVoice.h1,
        metaDescription: twoVoiceData.googleVoice.metaDescription,
        bodyParagraph: twoVoiceData.googleVoice.bodyParagraph,
        faqQuestion: twoVoiceData.googleVoice.faqQuestion,
        faqAnswer: twoVoiceData.googleVoice.faqAnswer,
        status: 'ready',
      });
      setTwoVoiceOpen(false);
      setPgKeyword('');
      setPgDistrict('');
      setDraftCheck(null);
      onNotify(isFr ? 'Page locale créée avec la Voix Google unique.' : 'Local page created with unique Google Voice.');
      loadSuite();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : isFr ? 'Erreur création page locale' : 'Error creating local page', true);
    } finally {
      setApplyingVoice(false);
    }
  };

  const handleRunDuplicateScan = async () => {
    setScanLoading(true);
    try {
      const res = await api.runDuplicateScan({ siteId: activeSite.id, includeLiveFetch: true });
      setScanReport({
        scannedAt: res.scannedAt,
        uniqueScorePct: res.uniqueScorePct,
        totalChecked: res.totalChecked,
        livePagesScanned: res.livePagesScanned,
        duplicatesCount: res.duplicatesCount,
        similarCount: res.similarCount,
        matches: res.matches,
        canonicalDecisions: res.canonicalDecisions,
      });
      onNotify(
        isFr
          ? `Scan terminé : ${res.uniqueScorePct}% d’unicité (${res.duplicatesCount} doublon(s) fort(s)).`
          : `Scan done: ${res.uniqueScorePct}% unique (${res.duplicatesCount} duplicate(s)).`
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : isFr ? 'Erreur scan anti-doublons' : 'Duplicate scan error', true);
    } finally {
      setScanLoading(false);
    }
  };

  const handleSetCanonical = async (m: DuplicateMatchItem, pick: 'source' | 'target') => {
    const primary = pick === 'source'
      ? { kind: m.sourceKind, id: m.sourceId, label: m.sourceLabel, url: m.sourceUrl }
      : { kind: m.targetKind, id: m.targetId, label: m.targetLabel, url: m.targetUrl };
    const secondary = pick === 'source'
      ? { kind: m.targetKind, id: m.targetId, label: m.targetLabel, url: m.targetUrl }
      : { kind: m.sourceKind, id: m.sourceId, label: m.sourceLabel, url: m.sourceUrl };
    setSettingCanonicalKey(m.pairKey);
    try {
      const res = await api.setCanonicalPrimary({
        siteId: activeSite.id,
        pairKey: m.pairKey,
        primaryKind: primary.kind,
        primaryId: primary.id,
        primaryLabel: primary.label,
        primaryUrl: primary.url,
        secondaryKind: secondary.kind,
        secondaryId: secondary.id,
        secondaryLabel: secondary.label,
        secondaryUrl: secondary.url,
      });
      setScanReport((prev) =>
        prev
          ? {
              ...prev,
              matches: prev.matches.map((item) =>
                item.pairKey === m.pairKey ? { ...item, resolvedCanonicalId: res.decision.primaryId } : item
              ),
              canonicalDecisions: [
                res.decision,
                ...prev.canonicalDecisions.filter((d) => d.pairKey !== m.pairKey),
              ],
            }
          : prev
      );
      onNotify(
        isFr
          ? `Chef SEO défini : « ${primary.label} » mène Google.`
          : `Primary SEO page set: "${primary.label}".`
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : isFr ? 'Erreur arbitrage Chef SEO' : 'Error setting canonical', true);
    } finally {
      setSettingCanonicalKey(null);
    }
  };

  const avgRating = useMemo(() => {
    if (!reviews.length) return 0;
    return Number((reviews.reduce((s, r) => s + r.rating, 0) / reviews.length).toFixed(1));
  }, [reviews]);

  const napScore = useMemo(() => {
    if (!citations.length) return 100;
    const consistent = citations.filter((c) => c.napMatchStatus === 'consistent').length;
    return Math.round((consistent / citations.length) * 100);
  }, [citations]);

  const geoGridPoints = useMemo(() => {
    const baseCity = branches[0]?.city || activeSite.localProfile?.city || (isFr ? 'Centre' : 'Center');
    const labels = isFr
      ? [
          'Nord-Ouest', 'Nord', 'Nord-Est', 'Est-N', 'Lointain NE',
          'Ouest-N', 'Quartier NW', 'Zone Nord', 'Quartier NE', 'Est',
          'Ouest', 'Proche Ouest', baseCity, 'Proche Est', 'Est-S',
          'Sud-Ouest', 'Quartier SW', 'Zone Sud', 'Quartier SE', 'Périphérie E',
          'Lointain SW', 'Sud-O', 'Sud', 'Sud-E', 'Périphérie SE',
        ]
      : [
          'North-West', 'North', 'North-East', 'East-N', 'Far NE',
          'West-N', 'NW District', 'North Zone', 'NE District', 'East',
          'West', 'Inner West', baseCity, 'Inner East', 'East-S',
          'South-West', 'SW District', 'South Zone', 'SE District', 'Outer East',
          'Far SW', 'South-W', 'South', 'South-E', 'Outer SE',
        ];
    return Array.from({ length: 25 }, (_, idx) => {
      const row = Math.floor(idx / 5);
      const col = idx % 5;
      const dist = Math.hypot(row - 2, col - 2);
      const recorded = observedGridRanks[idx] ?? null;
      return { idx, label: labels[idx], distKm: Number((dist * 1.4).toFixed(1)), recordedRank: recorded };
    });
  }, [branches, activeSite.localProfile?.city, observedGridRanks, isFr]);

  const buildBranchJsonLd = (b: LocalBranchRecord) =>
    JSON.stringify(
      {
        '@context': 'https://schema.org',
        '@type': b.schemaType || 'LocalBusiness',
        name: b.name,
        url: b.websiteUrl || activeSite.siteUrl,
        telephone: b.phone,
        address: {
          '@type': 'PostalAddress',
          streetAddress: b.address,
          addressLocality: b.city,
          addressCountry: b.countryCode,
        },
        areaServed: b.serviceArea,
        openingHours: b.openingHours,
      },
      null,
      2
    );

  const TABS: Array<{ id: LocalTab; label: string; icon: React.ReactNode }> = [
    { id: 'branches', label: isFr ? `Établissements (${branches.length})` : `Locations (${branches.length})`, icon: <MapPin className="w-4 h-4" /> },
    { id: 'pages', label: isFr ? `Pages Locales (${pages.length})` : `Local Pages (${pages.length})`, icon: <FileText className="w-4 h-4" /> },
    { id: 'reviews', label: isFr ? `Avis (${reviews.length})` : `Reviews (${reviews.length})`, icon: <Star className="w-4 h-4" /> },
    { id: 'citations', label: isFr ? `Citations NAP (${napScore}%)` : `NAP Citations (${napScore}%)`, icon: <Link2 className="w-4 h-4" /> },
    { id: 'geogrid', label: isFr ? 'Radar Géo-Grille' : 'Geo-Grid Radar', icon: <Radar className="w-4 h-4" /> },
  ];

  return (
    <div className="space-y-4">
      {/* Autonomy banner */}
      <div className="rounded-2xl border border-emerald-200 dark:border-emerald-900/50 bg-gradient-to-r from-emerald-50 via-white to-sky-50 dark:from-emerald-950/30 dark:via-slate-900 dark:to-sky-950/20 p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="h-10 w-10 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
              {isFr
                ? 'SEO Local 100% Autonome — Sans obligation Google Business'
                : '100% Independent Local SEO — No Google Business required'}
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-300 max-w-2xl">
              {isFr ? (
                <>
                  Pilotez vos établissements, votre cohérence NAP, vos pages locales, vos avis directs/WhatsApp et votre radar de zone directement dans Genuis SEO. Google Business reste une <strong>option facultative</strong> que vous pouvez lier plus tard pour enrichir le suivi.
                </>
              ) : (
                <>
                  Manage locations, NAP consistency, local pages, direct/WhatsApp reviews, and your geo-grid radar directly inside Genuis SEO. Google Business remains an <strong>optional add-on</strong> you can connect later.
                </>
              )}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-3 text-xs font-semibold">
          <span className="px-3 py-1.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
            {isFr ? 'Note moyenne :' : 'Avg. rating:'} <b className="text-amber-600">{avgRating || '—'}/5</b>
          </span>
          <span className="px-3 py-1.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
            NAP : <b className="text-emerald-600">{napScore}%</b>
          </span>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-2 overflow-x-auto gseo-no-scrollbar pb-1">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`inline-flex items-center gap-2 whitespace-nowrap px-3.5 py-2 rounded-xl text-xs font-semibold border transition ${
              tab === t.id
                ? 'bg-emerald-600 text-white border-emerald-600'
                : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:border-emerald-300'
            }`}
          >
            {t.icon}
            {t.label}
          </button>
        ))}
      </div>

      {loading && <div className="text-xs text-slate-500">{isFr ? 'Chargement de la suite locale...' : 'Loading local suite...'}</div>}

      {/* BRANCHES */}
      {tab === 'branches' && (
        <div className="space-y-4">
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid md:grid-cols-6 gap-2 text-xs">
            <input value={brName} onChange={(e) => setBrName(e.target.value)} placeholder={isFr ? 'Nom établissement' : 'Business name'} className="rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent px-3 py-2" />
            <input value={brCity} onChange={(e) => setBrCity(e.target.value)} placeholder={isFr ? 'Ville' : 'City'} className="rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent px-3 py-2" />
            <input value={brDistrict} onChange={(e) => setBrDistrict(e.target.value)} placeholder={isFr ? 'Quartier' : 'District'} className="rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent px-3 py-2" />
            <input value={brAddress} onChange={(e) => setBrAddress(e.target.value)} placeholder={isFr ? 'Adresse' : 'Address'} className="rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent px-3 py-2" />
            <input value={brPhone} onChange={(e) => setBrPhone(e.target.value)} placeholder={isFr ? 'Tél / WhatsApp' : 'Phone / WhatsApp'} className="rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent px-3 py-2" />
            <button
              type="button"
              onClick={async () => {
                if (!brName.trim() || !brCity.trim()) return onNotify(isFr ? 'Nom et ville requis.' : 'Business name and city are required.', true);
                try {
                  await api.createLocalBranch({
                    siteId: activeSite.id,
                    name: brName,
                    city: brCity,
                    district: brDistrict,
                    address: brAddress,
                    phone: brPhone,
                    whatsapp: brPhone,
                    countryCode: activeSite.countryCode || 'BJ',
                    googleBusinessLinked: false,
                  });
                  setBrName(''); setBrDistrict(''); setBrAddress('');
                  onNotify(isFr ? 'Établissement ajouté (mode autonome).' : 'Location added (standalone mode).');
                  loadSuite();
                } catch (err) {
                  onNotify(err instanceof Error ? err.message : isFr ? 'Erreur ajout établissement' : 'Failed to add location', true);
                }
              }}
              className="inline-flex items-center justify-center gap-1 rounded-xl bg-emerald-600 text-white px-3 py-2 font-semibold"
            >
              <Plus className="w-3.5 h-3.5" /> {isFr ? 'Ajouter' : 'Add'}
            </button>
          </div>

          <div className="gseo-scroll max-h-[420px] pr-1.5 grid md:grid-cols-2 gap-3">
            {branches.map((b) => (
              <div key={b.id} className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2.5 text-xs">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="font-bold text-sm text-slate-900 dark:text-white">{b.name}</div>
                    <div className="text-slate-500">{b.address || b.district} — {b.city} ({b.countryCode})</div>
                    <div className="text-slate-500">{isFr ? 'Tél :' : 'Phone:'} {b.phone || '—'} · {isFr ? 'Horaires :' : 'Hours:'} {b.openingHours}</div>
                  </div>
                  {confirmDelete?.type === 'branch' && confirmDelete.id === b.id ? (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            await api.deleteLocalBranch(b.id);
                            setConfirmDelete(null);
                            onNotify(isFr ? 'Établissement supprimé.' : 'Location removed.');
                            loadSuite();
                          } catch (err) {
                            onNotify(err instanceof Error ? err.message : isFr ? 'Erreur suppression établissement' : 'Failed to remove location', true);
                          }
                        }}
                        className="px-2 py-1 rounded bg-rose-600 text-white text-[10px] font-bold"
                      >
                        {isFr ? 'Confirmer' : 'Confirm'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDelete(null)}
                        className="px-2 py-1 rounded border border-slate-200 dark:border-slate-700 text-[10px]"
                      >
                        {isFr ? 'Annuler' : 'Cancel'}
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDelete({ type: 'branch', id: b.id })}
                      className="text-slate-400 hover:text-rose-600"
                      aria-label={isFr ? `Supprimer ${b.name}` : `Delete ${b.name}`}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>

                {/* Optional GBP Toggle */}
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        await api.updateLocalBranch(b.id, { googleBusinessLinked: !b.googleBusinessLinked });
                        onNotify(!b.googleBusinessLinked ? (isFr ? 'Google Business lié (optionnel).' : 'Google Business linked (optional).') : (isFr ? 'Repassé en mode 100% autonome.' : 'Switched back to 100% standalone mode.'));
                        loadSuite();
                      } catch (err) {
                        onNotify(err instanceof Error ? err.message : isFr ? 'Erreur mise à jour établissement' : 'Failed to update location', true);
                      }
                    }}
                    className={`px-2.5 py-1 rounded-lg border text-[11px] font-semibold inline-flex items-center gap-1 ${
                      b.googleBusinessLinked
                        ? 'bg-sky-50 border-sky-300 text-sky-700 dark:bg-sky-950/40 dark:text-sky-200'
                        : 'bg-emerald-50 border-emerald-200 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-200'
                    }`}
                  >
                    <Globe className="w-3 h-3" />
                    {b.googleBusinessLinked
                      ? (isFr ? 'Google Business lié (option)' : 'Google Business linked (optional)')
                      : (isFr ? 'Autonome · Lier Google Business (option)' : 'Standalone · Link Google Business (optional)')}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText(buildBranchJsonLd(b));
                      onNotify(isFr ? 'Schema.org LocalBusiness copié.' : 'Schema.org LocalBusiness JSON-LD copied.');
                    }}
                    className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-[11px] font-semibold inline-flex items-center gap-1"
                  >
                    <Code2 className="w-3 h-3" /> {isFr ? 'Copier JSON-LD' : 'Copy JSON-LD'}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* LOCAL PAGES */}
      {tab === 'pages' && (
        <div className="space-y-4">
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3 text-xs">
            <div className="grid md:grid-cols-3 gap-2">
              <input value={pgCity} onChange={(e) => setPgCity(e.target.value)} placeholder={isFr ? 'Ville cible' : 'Target city'} className="rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent px-3 py-2 text-slate-900 dark:text-white" />
              <input value={pgDistrict} onChange={(e) => setPgDistrict(e.target.value)} placeholder={isFr ? 'Quartier ou secteur' : 'District or neighborhood'} className="rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent px-3 py-2 text-slate-900 dark:text-white" />
              <input value={pgKeyword} onChange={(e) => setPgKeyword(e.target.value)} placeholder={isFr ? 'Mot-clé local cible' : 'Target local keyword'} className="rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent px-3 py-2 text-slate-900 dark:text-white" />
            </div>

            {/* Single-row horizontal actions */}
            <div className="flex items-center gap-2 overflow-x-auto gseo-no-scrollbar">
              <button
                type="button"
                onClick={async () => {
                  if (!pgCity.trim() || !pgKeyword.trim()) {
                    return onNotify(isFr ? 'Ville et mot-clé requis.' : 'City and keyword are required.', true);
                  }
                  if (draftCheck && draftCheck.status !== 'unique') {
                    onNotify(
                      isFr
                        ? 'Contenu proche détecté : ouverture du Mode « Deux voix » pour créer une page unique.'
                        : 'Similar content detected: opening Two Voices mode for a unique page.'
                    );
                    void handleOpenTwoVoices();
                    return;
                  }
                  try {
                    await api.createLocalPage({
                      siteId: activeSite.id,
                      branchId: branches[0]?.id,
                      city: pgCity,
                      district: pgDistrict,
                      targetKeyword: pgKeyword,
                      bodyParagraph: `${activeSite.siteName} accompagne les clients à ${pgCity}${pgDistrict ? ` (${pgDistrict})` : ''} pour « ${pgKeyword} » avec réponse rapide et support direct.`,
                      status: 'ready',
                    });
                    setPgKeyword(''); setPgDistrict(''); setDraftCheck(null);
                    onNotify(isFr ? 'Page locale SEO générée.' : 'Local SEO page created.');
                    loadSuite();
                  } catch (err) {
                    onNotify(err instanceof Error ? err.message : isFr ? 'Erreur création page locale' : 'Failed to create local page', true);
                  }
                }}
                className="inline-flex items-center justify-center gap-1.5 min-h-[38px] rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white px-3.5 font-semibold whitespace-nowrap shrink-0"
              >
                <Plus className="w-3.5 h-3.5" /> {isFr ? 'Générer page locale' : 'Create local page'}
              </button>
              <button
                type="button"
                onClick={() => void handleOpenTwoVoices()}
                className="inline-flex items-center justify-center gap-1.5 min-h-[38px] rounded-xl bg-slate-900 dark:bg-teal-600 hover:opacity-95 text-white px-3.5 font-semibold whitespace-nowrap shrink-0"
              >
                <Sparkles className="w-3.5 h-3.5" /> {isFr ? 'Mode « Deux voix »' : 'Two Voices mode'}
              </button>
              <button
                type="button"
                onClick={() => void handleRunDuplicateScan()}
                disabled={scanLoading}
                className="inline-flex items-center justify-center gap-1.5 min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-100 px-3.5 font-semibold whitespace-nowrap shrink-0 disabled:opacity-60"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${scanLoading ? 'animate-spin' : ''}`} />
                {isFr ? 'Scanner les doublons' : 'Scan duplicates'}
              </button>
            </div>

            {/* Live Uniqueness Gauge */}
            {(draftChecking || draftCheck) && (
              <div
                className={`rounded-xl border px-3 py-2.5 space-y-2 ${
                  !draftCheck
                    ? 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 text-slate-600 dark:text-slate-300'
                    : draftCheck.status === 'duplicate'
                      ? 'border-rose-200 dark:border-rose-800/70 bg-rose-50/80 dark:bg-rose-950/30 text-rose-900 dark:text-rose-200'
                      : draftCheck.status === 'similar'
                        ? 'border-amber-200 dark:border-amber-800/70 bg-amber-50/80 dark:bg-amber-950/30 text-amber-900 dark:text-amber-200'
                        : 'border-emerald-200 dark:border-emerald-800/70 bg-emerald-50/80 dark:bg-emerald-950/30 text-emerald-900 dark:text-emerald-200'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 font-semibold">
                    {draftChecking ? (
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    ) : draftCheck?.status === 'unique' ? (
                      <CheckCircle2 className="w-3.5 h-3.5" />
                    ) : (
                      <AlertTriangle className="w-3.5 h-3.5" />
                    )}
                    {draftChecking
                      ? isFr ? 'Analyse d’unicité en cours…' : 'Checking uniqueness…'
                      : draftCheck?.status === 'duplicate'
                        ? isFr ? `Rouge · Doublon détecté (${draftCheck.scorePct}% similaire)` : `Duplicate detected (${draftCheck.scorePct}%)`
                        : draftCheck?.status === 'similar'
                          ? isFr ? `Orange · Contenu proche (${draftCheck.scorePct}% similaire)` : `Similar content (${draftCheck.scorePct}%)`
                          : isFr ? `Vert · Unique (${draftCheck?.uniqueScorePct}% d’unicité)` : `Unique (${draftCheck?.uniqueScorePct}%)`}
                  </span>
                  {draftCheck && draftCheck.status !== 'unique' && (
                    <button
                      type="button"
                      onClick={() => void handleOpenTwoVoices()}
                      className="text-[11px] font-bold underline whitespace-nowrap shrink-0"
                    >
                      {isFr ? 'Différencier' : 'Differentiate'}
                    </button>
                  )}
                </div>
                {draftCheck && (
                  <div className="h-1.5 w-full rounded-full bg-black/10 dark:bg-white/10 overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all ${
                        draftCheck.status === 'duplicate'
                          ? 'bg-rose-500'
                          : draftCheck.status === 'similar'
                            ? 'bg-amber-500'
                            : 'bg-emerald-500'
                      }`}
                      style={{ width: `${Math.max(6, draftCheck.uniqueScorePct)}%` }}
                    />
                  </div>
                )}
                {draftCheck && draftCheck.matches.length > 0 && (
                  <div className="space-y-1">
                    {draftCheck.matches.slice(0, 2).map((m) => (
                      <p key={m.id} className="text-[11px] opacity-90">
                        • <strong>{m.targetLabel}</strong> — {m.reason}
                      </p>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Cross-Entity Duplicate Scan Report */}
          {scanReport && (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span
                    className={`px-2.5 py-1 rounded-full text-[11px] font-bold ${
                      scanReport.uniqueScorePct >= 80
                        ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                        : scanReport.uniqueScorePct >= 55
                          ? 'bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300'
                          : 'bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300'
                    }`}
                  >
                    {scanReport.uniqueScorePct}% {isFr ? 'unicité' : 'unique'}
                  </span>
                  <span className="font-semibold text-slate-900 dark:text-white">
                    {isFr ? 'Bouclier croisé Site ↔ Vitrine WhatsAds ↔ Pages locales' : 'Cross-platform Duplicate Shield'}
                  </span>
                </div>
                <span className="text-[11px] text-slate-500">
                  {scanReport.totalChecked} {isFr ? 'élément(s) analysé(s)' : 'checked'} · {scanReport.livePagesScanned}{' '}
                  {isFr ? 'page(s) live lue(s)' : 'live fetched'}
                </span>
              </div>

              {scanReport.matches.length === 0 ? (
                <div className="rounded-xl border border-emerald-200 dark:border-emerald-800/60 bg-emerald-50/70 dark:bg-emerald-950/25 p-3 text-emerald-800 dark:text-emerald-200 flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>
                    {isFr
                      ? 'Aucun doublon détecté entre vos pages locales, votre site principal et vos vitrines WhatsAds.'
                      : 'No duplicates detected across your local pages, site, and WhatsAds storefronts.'}
                  </span>
                </div>
              ) : (
                <div className="space-y-2">
                  {scanReport.matches.map((m) => (
                    <div
                      key={m.id}
                      className={`rounded-xl border p-3 space-y-2 ${
                        m.resolvedCanonicalId
                          ? 'border-emerald-200 dark:border-emerald-800/60 bg-emerald-50/40 dark:bg-emerald-950/15'
                          : m.severity === 'duplicate'
                            ? 'border-rose-200 dark:border-rose-800/60 bg-rose-50/60 dark:bg-rose-950/20'
                            : 'border-amber-200 dark:border-amber-800/60 bg-amber-50/60 dark:bg-amber-950/20'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="font-semibold text-slate-900 dark:text-white">
                          {m.sourceLabel} <span className="text-slate-400">↔</span> {m.targetLabel}
                        </div>
                        <div className="flex items-center gap-1.5">
                          <span className="px-2 py-0.5 rounded-full bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[10.5px] font-bold">
                            {m.scorePct}%
                          </span>
                          {m.resolvedCanonicalId && (
                            <span className="px-2 py-0.5 rounded-full bg-emerald-600 text-white text-[10.5px] font-semibold">
                              {isFr ? 'Chef SEO défini' : 'Primary set'}
                            </span>
                          )}
                        </div>
                      </div>
                      <p className="text-[11px] text-slate-700 dark:text-slate-300">{m.reason}</p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">{m.recommendation}</p>
                      <div className="flex items-center gap-2 overflow-x-auto gseo-no-scrollbar pt-0.5">
                        <button
                          type="button"
                          disabled={settingCanonicalKey === m.pairKey}
                          onClick={() => void handleSetCanonical(m, 'source')}
                          className={`min-h-[32px] px-2.5 rounded-lg border text-[11px] font-semibold whitespace-nowrap shrink-0 ${
                            m.resolvedCanonicalId === m.sourceId
                              ? 'bg-emerald-600 text-white border-emerald-600'
                              : 'bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 border-slate-200 dark:border-slate-700'
                          }`}
                        >
                          {isFr ? `Chef SEO : ${m.sourceLabel.slice(0, 22)}` : `Primary: ${m.sourceLabel.slice(0, 22)}`}
                        </button>
                        <button
                          type="button"
                          disabled={settingCanonicalKey === m.pairKey}
                          onClick={() => void handleSetCanonical(m, 'target')}
                          className={`min-h-[32px] px-2.5 rounded-lg border text-[11px] font-semibold whitespace-nowrap shrink-0 ${
                            m.resolvedCanonicalId === m.targetId
                              ? 'bg-emerald-600 text-white border-emerald-600'
                              : 'bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 border-slate-200 dark:border-slate-700'
                          }`}
                        >
                          {isFr ? `Chef SEO : ${m.targetLabel.slice(0, 22)}` : `Primary: ${m.targetLabel.slice(0, 22)}`}
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          <div className="gseo-scroll max-h-[420px] pr-1.5 space-y-2.5">
            {pages.map((p) => (
              <div key={p.id} className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 text-xs space-y-1.5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="font-bold text-slate-900 dark:text-white">{p.title}</div>
                    <div className="text-[11px] font-mono text-indigo-600">{p.slug} · {p.city}{p.district ? ` (${p.district})` : ''}</div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard?.writeText(`<h1>${p.h1}</h1>\n<p>${p.bodyParagraph}</p>\n<h3>${p.faqQuestion}</h3>\n<p>${p.faqAnswer}</p>`);
                        onNotify(isFr ? 'Contenu HTML local copié.' : 'Local HTML content copied.');
                      }}
                      className="text-indigo-600 inline-flex items-center gap-1 font-semibold"
                    >
                      <Copy className="w-3.5 h-3.5" /> {isFr ? 'Copier' : 'Copy'}
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          await api.deleteLocalPage(p.id);
                          loadSuite();
                        } catch (err) {
                          onNotify(err instanceof Error ? err.message : isFr ? 'Erreur suppression page locale' : 'Failed to delete local page', true);
                        }
                      }}
                      className="text-slate-400 hover:text-rose-600"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
                <p className="text-slate-600 dark:text-slate-300">{p.metaDescription}</p>
              </div>
            ))}
          </div>

          {/* Mode « Deux voix » Modal */}
          {twoVoiceOpen && (
            <div
              className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 backdrop-blur-sm sm:p-4"
              onClick={() => !applyingVoice && setTwoVoiceOpen(false)}
            >
              <div
                role="dialog"
                aria-modal="true"
                onClick={(e) => e.stopPropagation()}
                className="w-full max-w-2xl rounded-t-3xl sm:rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] shadow-2xl max-h-[90vh] flex flex-col overflow-hidden"
              >
                <div className="px-4 sm:px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3">
                  <div>
                    <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                      <Sparkles className="w-4 h-4 text-teal-600" />
                      {isFr ? 'Mode « Deux voix » anti-doublon' : 'Two Voices anti-duplicate'}
                    </h3>
                    {twoVoiceData && (
                      <p className="text-[11px] text-emerald-600 dark:text-emerald-400 mt-0.5">
                        {isFr
                          ? `Écart garanti : seulement ${twoVoiceData.similarityPct}% de mots communs entre Google et WhatsApp.`
                          : `Only ${twoVoiceData.similarityPct}% word overlap between Google and WhatsApp.`}
                      </p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => !applyingVoice && setTwoVoiceOpen(false)}
                    className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="p-4 sm:p-6 overflow-y-auto gseo-scroll space-y-4 text-xs">
                  {twoVoiceLoading || !twoVoiceData ? (
                    <div className="py-10 flex items-center justify-center gap-2 text-slate-500">
                      <RefreshCw className="w-4 h-4 animate-spin" />
                      {isFr ? 'Génération des deux textes distincts…' : 'Generating distinct voices…'}
                    </div>
                  ) : (
                    <div className="grid md:grid-cols-2 gap-3.5">
                      {/* Voix Google */}
                      <div className="rounded-2xl border border-indigo-200 dark:border-indigo-800/60 bg-indigo-50/50 dark:bg-indigo-950/25 p-4 flex flex-col gap-2.5">
                        <span className="inline-flex w-fit px-2 py-0.5 rounded-full bg-indigo-600 text-white text-[10.5px] font-bold">
                          {isFr ? 'Voix Google (Page locale SEO)' : 'Google Voice (SEO page)'}
                        </span>
                        <div>
                          <p className="font-bold text-slate-900 dark:text-white">{twoVoiceData.googleVoice.title}</p>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                            {twoVoiceData.googleVoice.metaDescription}
                          </p>
                        </div>
                        <p className="text-slate-700 dark:text-slate-200 leading-relaxed">
                          {twoVoiceData.googleVoice.bodyParagraph}
                        </p>
                        <div className="rounded-xl bg-white/80 dark:bg-slate-900/60 border border-indigo-100 dark:border-indigo-900/50 p-2.5 text-[11px]">
                          <p className="font-semibold text-slate-900 dark:text-white">{twoVoiceData.googleVoice.faqQuestion}</p>
                          <p className="text-slate-600 dark:text-slate-300 mt-0.5">{twoVoiceData.googleVoice.faqAnswer}</p>
                        </div>
                        <button
                          type="button"
                          disabled={applyingVoice}
                          onClick={() => void handleApplyGoogleVoice()}
                          className="mt-auto min-h-[38px] rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-semibold disabled:opacity-60"
                        >
                          {applyingVoice
                            ? isFr ? 'Création…' : 'Creating…'
                            : isFr ? 'Appliquer à ma page locale' : 'Apply to local page'}
                        </button>
                      </div>

                      {/* Voix Vente / WhatsApp */}
                      <div className="rounded-2xl border border-emerald-200 dark:border-emerald-800/60 bg-emerald-50/50 dark:bg-emerald-950/25 p-4 flex flex-col gap-2.5">
                        <span className="inline-flex w-fit px-2 py-0.5 rounded-full bg-emerald-600 text-white text-[10.5px] font-bold">
                          {isFr ? 'Voix Vente (WhatsAds / Réseaux)' : 'Sales Voice (WhatsAds)'}
                        </span>
                        <p className="font-bold text-slate-900 dark:text-white">{twoVoiceData.salesVoice.headline}</p>
                        <p className="text-slate-700 dark:text-slate-200 leading-relaxed">
                          {twoVoiceData.salesVoice.bodyParagraph}
                        </p>
                        <p className="font-semibold text-emerald-700 dark:text-emerald-300">
                          {twoVoiceData.salesVoice.ctaLine}
                        </p>
                        <div className="rounded-xl bg-white/80 dark:bg-slate-900/60 border border-emerald-100 dark:border-emerald-900/50 p-2.5 text-[11px]">
                          <p className="text-slate-500 dark:text-slate-400 font-semibold">
                            {isFr ? 'Message WhatsApp pré-rempli :' : 'Prefilled WhatsApp message:'}
                          </p>
                          <p className="text-slate-800 dark:text-slate-200 mt-0.5">
                            {twoVoiceData.salesVoice.whatsappPrefill}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            const txt = `${twoVoiceData.salesVoice.headline}\n\n${twoVoiceData.salesVoice.bodyParagraph}\n\n${twoVoiceData.salesVoice.ctaLine}\n\nWhatsApp: ${twoVoiceData.salesVoice.whatsappPrefill}`;
                            void navigator.clipboard?.writeText(txt);
                            onNotify(isFr ? 'Texte Voix Vente copié pour WhatsAds.' : 'Sales Voice copied for WhatsAds.');
                          }}
                          className="mt-auto min-h-[38px] rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold inline-flex items-center justify-center gap-1.5"
                        >
                          <Copy className="w-3.5 h-3.5" />
                          {isFr ? 'Copier pour WhatsAds' : 'Copy for WhatsAds'}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* REVIEWS */}
      {tab === 'reviews' && (
        <div className="space-y-4">
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid md:grid-cols-5 gap-2 text-xs">
            <input value={revAuthor} onChange={(e) => setRevAuthor(e.target.value)} placeholder={isFr ? 'Nom du client' : 'Customer name'} className="rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent px-3 py-2" />
            <select value={revRating} onChange={(e) => setRevRating(Number(e.target.value))} className="rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent px-3 py-2">
              {[5, 4, 3, 2, 1].map((n) => <option key={n} value={n}>{n} {isFr ? 'étoile(s)' : n === 1 ? 'star' : 'stars'}</option>)}
            </select>
            <select value={revSource} onChange={(e) => setRevSource(e.target.value as LocalReviewRecord['source'])} className="rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent px-3 py-2">
              <option value="direct_site">{isFr ? 'Site direct' : 'Direct site'}</option>
              <option value="whatsapp">WhatsApp</option>
              <option value="facebook">Facebook</option>
              <option value="directory">{isFr ? 'Annuaire' : 'Directory'}</option>
              <option value="google_optional">{isFr ? 'Google (optionnel)' : 'Google (optional)'}</option>
            </select>
            <input value={revComment} onChange={(e) => setRevComment(e.target.value)} placeholder={isFr ? 'Commentaire...' : 'Comment...'} className="rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent px-3 py-2" />
            <button
              type="button"
              onClick={async () => {
                if (!revAuthor.trim() || !revComment.trim()) return onNotify(isFr ? 'Nom et avis requis.' : 'Customer name and comment required.', true);
                try {
                  await api.createLocalReview({
                    siteId: activeSite.id,
                    branchId: branches[0]?.id || '',
                    authorName: revAuthor,
                    rating: revRating,
                    source: revSource,
                    comment: revComment,
                  });
                  setRevAuthor(''); setRevComment('');
                  onNotify(isFr ? 'Avis enregistré.' : 'Review saved.');
                  loadSuite();
                } catch (err) {
                  onNotify(err instanceof Error ? err.message : isFr ? 'Erreur ajout avis' : 'Failed to add review', true);
                }
              }}
              className="rounded-xl bg-emerald-600 text-white px-3 py-2 font-semibold"
            >
              {isFr ? 'Ajouter avis' : 'Add review'}
            </button>
          </div>
          <div className="gseo-scroll max-h-[420px] pr-1.5 space-y-2.5">
            {reviews.map((r) => (
              <div key={r.id} className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 text-xs space-y-2">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <strong>{r.authorName}</strong>
                    <span className="text-amber-500 font-bold">{'★'.repeat(r.rating)}</span>
                    <span className="px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-[10px]">{r.source}</span>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        await api.deleteLocalReview(r.id);
                        loadSuite();
                      } catch (err) {
                        onNotify(err instanceof Error ? err.message : isFr ? 'Erreur suppression avis' : 'Failed to delete review', true);
                      }
                    }}
                    className="text-slate-400 hover:text-rose-600"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
                <p className="text-slate-700 dark:text-slate-200">{r.comment}</p>
                {r.reply ? (
                  <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200/70 dark:border-emerald-900/50 p-2.5 text-emerald-900 dark:text-emerald-200">
                    <span className="font-bold inline-flex items-center gap-1"><MessageSquare className="w-3 h-3" /> {isFr ? 'Votre réponse :' : 'Your reply:'}</span> {r.reply}
                  </div>
                ) : (
                  <div className="flex gap-2">
                    <input value={replyDrafts[r.id] || ''} onChange={(e) => setReplyDrafts({ ...replyDrafts, [r.id]: e.target.value })} placeholder={isFr ? 'Répondre à cet avis...' : 'Reply to this review...'} className="flex-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent px-3 py-1.5" />
                    <button
                      type="button"
                      onClick={async () => {
                        if (!replyDrafts[r.id]?.trim()) return;
                        try {
                          await api.replyLocalReview(r.id, replyDrafts[r.id]);
                          setReplyDrafts({ ...replyDrafts, [r.id]: '' });
                          onNotify(isFr ? 'Réponse publiée.' : 'Reply published.');
                          loadSuite();
                        } catch (err) {
                          onNotify(err instanceof Error ? err.message : isFr ? 'Erreur réponse avis' : 'Failed to publish reply', true);
                        }
                      }}
                      className="rounded-xl bg-indigo-600 text-white px-3 py-1.5 font-semibold"
                    >
                      {isFr ? 'Répondre' : 'Reply'}
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* CITATIONS */}
      {tab === 'citations' && (
        <div className="space-y-4">
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid md:grid-cols-3 gap-2 text-xs">
            <input value={citName} onChange={(e) => setCitName(e.target.value)} placeholder={isFr ? 'Nom annuaire / réseau' : 'Directory / network name'} className="rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent px-3 py-2" />
            <input value={citUrl} onChange={(e) => setCitUrl(e.target.value)} placeholder={isFr ? 'URL de la fiche (https://...)' : 'Listing URL (https://...)'} className="rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent px-3 py-2" />
            <button
              type="button"
              onClick={async () => {
                if (!citName.trim()) return;
                try {
                  await api.createLocalCitation({
                    siteId: activeSite.id,
                    branchId: branches[0]?.id || '',
                    directoryName: citName,
                    listingUrl: citUrl,
                    napMatchStatus: citUrl ? 'consistent' : 'missing',
                  });
                  setCitName(''); setCitUrl('');
                  onNotify(isFr ? 'Citation ajoutée.' : 'Citation added.');
                  loadSuite();
                } catch (err) {
                  onNotify(err instanceof Error ? err.message : isFr ? 'Erreur ajout citation' : 'Failed to add citation', true);
                }
              }}
              className="rounded-xl bg-emerald-600 text-white px-3 py-2 font-semibold"
            >
              {isFr ? 'Ajouter annuaire' : 'Add directory'}
            </button>
          </div>
          <div className="gseo-scroll max-h-[380px] pr-1.5 space-y-2">
            {citations.map((c) => (
              <div key={c.id} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div>
                  <div className="font-bold text-slate-900 dark:text-white">{c.directoryName}</div>
                  <div className="text-[11px] text-slate-500">{c.listingUrl || c.mismatchNote || (isFr ? 'Lien non renseigné' : 'Link not provided')}</div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={async () => {
                      const next = c.napMatchStatus === 'consistent' ? 'mismatch' : 'consistent';
                      try {
                        await api.updateLocalCitation(c.id, { napMatchStatus: next });
                        loadSuite();
                      } catch (err) {
                        onNotify(err instanceof Error ? err.message : isFr ? 'Erreur mise à jour citation' : 'Failed to update citation', true);
                      }
                    }}
                    className={`px-2.5 py-1 rounded-full text-[10px] font-bold inline-flex items-center gap-1 ${
                      c.napMatchStatus === 'consistent'
                        ? 'bg-emerald-100 text-emerald-700'
                        : c.napMatchStatus === 'mismatch'
                          ? 'bg-amber-100 text-amber-700'
                          : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    <CheckCircle2 className="w-3 h-3" />{' '}
                    {c.napMatchStatus === 'consistent'
                      ? (isFr ? 'NAP Cohérent' : 'NAP Consistent')
                      : c.napMatchStatus === 'mismatch'
                        ? (isFr ? 'Écart NAP' : 'NAP Mismatch')
                        : (isFr ? 'Manquant' : 'Missing')}
                  </button>
                  {confirmDelete?.type === 'citation' && confirmDelete.id === c.id ? (
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          await api.deleteLocalCitation(c.id);
                          setConfirmDelete(null);
                          loadSuite();
                        } catch (err) {
                          onNotify(err instanceof Error ? err.message : isFr ? 'Erreur suppression citation' : 'Failed to delete citation', true);
                        }
                      }}
                      className="px-2 py-0.5 rounded bg-rose-600 text-white text-[10px] font-bold"
                    >
                      {isFr ? 'Confirmer' : 'Confirm'}
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDelete({ type: 'citation', id: c.id })}
                      className="text-slate-400 hover:text-rose-600"
                      aria-label={isFr ? `Supprimer ${c.directoryName}` : `Delete ${c.directoryName}`}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* GEO-GRID RADAR (Zero simulated ranks — real recorded checks only) */}
      {tab === 'geogrid' && (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 grid lg:grid-cols-2 gap-5 items-center">
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-white mb-1">
              {isFr ? 'Radar Géo-Grille 5×5 (Relevés réels)' : '5×5 Geo-Grid Radar (Observed ranks)'}
            </h3>
            <p className="text-xs text-slate-500 mb-4">
              {isFr
                ? `Aucune position simulée : chaque case autour de ${branches[0]?.city || activeSite.localProfile?.city || 'votre ville'} reste à « — » tant qu’aucun relevé local réel n’a été enregistré.`
                : `No simulated rankings: each cell around ${branches[0]?.city || activeSite.localProfile?.city || 'your city'} stays at "—" until a real local check is recorded.`}
            </p>
            <div className="grid grid-cols-5 gap-2 max-w-sm">
              {geoGridPoints.map((pt) => {
                const bg =
                  pt.recordedRank === null
                    ? 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400'
                    : pt.recordedRank <= 3
                      ? 'bg-emerald-500 text-white'
                      : pt.recordedRank <= 7
                        ? 'bg-amber-400 text-slate-900'
                        : 'bg-rose-500 text-white';
                return (
                  <button
                    key={pt.idx}
                    type="button"
                    onClick={() => setSelectedCell(pt.idx)}
                    className={`aspect-square rounded-xl font-extrabold text-sm flex flex-col items-center justify-center transition ${bg} ${selectedCell === pt.idx ? 'ring-4 ring-indigo-500/40 scale-105' : 'opacity-90 hover:opacity-100'}`}
                  >
                    {pt.recordedRank !== null ? `#${pt.recordedRank}` : '—'}
                  </button>
                );
              })}
            </div>
          </div>
          <div className="rounded-2xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800 p-4 text-xs space-y-3">
            <div className="text-[11px] uppercase font-bold text-indigo-600">{isFr ? 'Zone sélectionnée' : 'Selected zone'}</div>
            <div className="text-lg font-extrabold text-slate-900 dark:text-white">{geoGridPoints[selectedCell]?.label}</div>
            <div>{isFr ? 'Distance du centre :' : 'Distance from center:'} <b>{geoGridPoints[selectedCell]?.distKm} km</b></div>
            <div>
              {isFr ? 'Position locale observée :' : 'Observed local rank:'}{' '}
              <b>
                {geoGridPoints[selectedCell]?.recordedRank !== null
                  ? `#${geoGridPoints[selectedCell]?.recordedRank}`
                  : (isFr ? 'Non mesurée' : 'Not measured')}
              </b>
            </div>
            <label className="block space-y-1">
              <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                {isFr ? 'Enregistrer un relevé réel (position 1 à 20)' : 'Record an observed rank (position 1 to 20)'}
              </span>
              <input
                type="number"
                min={1}
                max={20}
                value={observedGridRanks[selectedCell] ?? ''}
                onChange={(e) => {
                  const val = e.target.value ? Math.max(1, Math.min(20, Number(e.target.value))) : null;
                  const nextRanks = { ...observedGridRanks, [selectedCell]: val };
                  setObservedGridRanks(nextRanks);
                  const payload: Record<string, number | null> = {};
                  for (const [k, v] of Object.entries(nextRanks)) {
                    payload[String(k)] = typeof v === 'number' ? v : null;
                  }
                  if (gridSaveTimerRef.current) clearTimeout(gridSaveTimerRef.current);
                  const targetSiteId = activeSite.id;
                  gridSaveTimerRef.current = setTimeout(() => {
                    void api.saveLocalGridRanks(targetSiteId, payload).catch((err) => {
                      onNotify(err instanceof Error ? err.message : isFr ? 'Erreur sauvegarde relevé Géo-Grille' : 'Failed to save geo-grid check', true);
                    });
                  }, 350);
                }}
                placeholder={isFr ? 'ex: 3' : 'e.g. 3'}
                className="w-28 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs"
              />
            </label>
          </div>
        </div>
      )}
    </div>
  );
};
