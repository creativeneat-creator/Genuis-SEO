import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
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
  ShieldCheck,
  Star,
  Trash2,
} from 'lucide-react';
import type {
  LocalBranchRecord,
  LocalCitationRecord,
  LocalPageRecord,
  LocalReviewRecord,
  SiteRecord,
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
      onNotify(e instanceof Error ? e.message : 'Erreur chargement SEO Local', true);
    } finally {
      setLoading(false);
    }
  }, [activeSite.id, onNotify]);

  useEffect(() => {
    loadSuite();
  }, [loadSuite]);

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
    const baseCity = branches[0]?.city || activeSite.localProfile?.city || 'Centre';
    const labels = [
      'Nord-Ouest', 'Nord', 'Nord-Est', 'Est-N', 'Lointain NE',
      'Ouest-N', 'Quartier NW', 'Zone Nord', 'Quartier NE', 'Est',
      'Ouest', 'Proche Ouest', baseCity, 'Proche Est', 'Est-S',
      'Sud-Ouest', 'Quartier SW', 'Zone Sud', 'Quartier SE', 'Périphérie E',
      'Lointain SW', 'Sud-O', 'Sud', 'Sud-E', 'Périphérie SE',
    ];
    return Array.from({ length: 25 }, (_, idx) => {
      const row = Math.floor(idx / 5);
      const col = idx % 5;
      const dist = Math.hypot(row - 2, col - 2);
      const recorded = observedGridRanks[idx] ?? null;
      return { idx, label: labels[idx], distKm: Number((dist * 1.4).toFixed(1)), recordedRank: recorded };
    });
  }, [branches, activeSite.localProfile?.city, observedGridRanks]);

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
    { id: 'branches', label: `Établissements (${branches.length})`, icon: <MapPin className="w-4 h-4" /> },
    { id: 'pages', label: `Pages Locales (${pages.length})`, icon: <FileText className="w-4 h-4" /> },
    { id: 'reviews', label: `Avis (${reviews.length})`, icon: <Star className="w-4 h-4" /> },
    { id: 'citations', label: `Citations NAP (${napScore}%)`, icon: <Link2 className="w-4 h-4" /> },
    { id: 'geogrid', label: 'Radar Géo-Grille', icon: <Radar className="w-4 h-4" /> },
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
              SEO Local 100% Autonome — Sans obligation Google Business
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-300 max-w-2xl">
              Pilotez vos établissements, votre cohérence NAP, vos pages locales, vos avis directs/WhatsApp et votre radar de zone directement dans Genuis SEO. Google Business reste une <strong>option facultative</strong> que vous pouvez lier plus tard pour enrichir le suivi.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-3 text-xs font-semibold">
          <span className="px-3 py-1.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700">Note moyenne : <b className="text-amber-600">{avgRating || '—'}/5</b></span>
          <span className="px-3 py-1.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700">NAP : <b className="text-emerald-600">{napScore}%</b></span>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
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

      {loading && <div className="text-xs text-slate-500">Chargement de la suite locale...</div>}

      {/* BRANCHES */}
      {tab === 'branches' && (
        <div className="space-y-4">
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid md:grid-cols-6 gap-2 text-xs">
            <input value={brName} onChange={(e) => setBrName(e.target.value)} placeholder="Nom établissement" className="rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent px-3 py-2" />
            <input value={brCity} onChange={(e) => setBrCity(e.target.value)} placeholder="Ville" className="rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent px-3 py-2" />
            <input value={brDistrict} onChange={(e) => setBrDistrict(e.target.value)} placeholder="Quartier" className="rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent px-3 py-2" />
            <input value={brAddress} onChange={(e) => setBrAddress(e.target.value)} placeholder="Adresse" className="rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent px-3 py-2" />
            <input value={brPhone} onChange={(e) => setBrPhone(e.target.value)} placeholder="Tél / WhatsApp" className="rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent px-3 py-2" />
            <button
              type="button"
              onClick={async () => {
                if (!brName.trim() || !brCity.trim()) return onNotify('Nom et ville requis.', true);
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
                  onNotify('Établissement ajouté (mode autonome).');
                  loadSuite();
                } catch (err) {
                  onNotify(err instanceof Error ? err.message : 'Erreur ajout établissement', true);
                }
              }}
              className="inline-flex items-center justify-center gap-1 rounded-xl bg-emerald-600 text-white px-3 py-2 font-semibold"
            >
              <Plus className="w-3.5 h-3.5" /> Ajouter
            </button>
          </div>

          <div className="gseo-scroll max-h-[420px] pr-1.5 grid md:grid-cols-2 gap-3">
            {branches.map((b) => (
              <div key={b.id} className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2.5 text-xs">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="font-bold text-sm text-slate-900 dark:text-white">{b.name}</div>
                    <div className="text-slate-500">{b.address || b.district} — {b.city} ({b.countryCode})</div>
                    <div className="text-slate-500">Tél : {b.phone || '—'} · Horaires : {b.openingHours}</div>
                  </div>
                  {confirmDelete?.type === 'branch' && confirmDelete.id === b.id ? (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            await api.deleteLocalBranch(b.id);
                            setConfirmDelete(null);
                            onNotify('Établissement supprimé.');
                            loadSuite();
                          } catch (err) {
                            onNotify(err instanceof Error ? err.message : 'Erreur suppression établissement', true);
                          }
                        }}
                        className="px-2 py-1 rounded bg-rose-600 text-white text-[10px] font-bold"
                      >
                        Confirmer
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDelete(null)}
                        className="px-2 py-1 rounded border border-slate-200 dark:border-slate-700 text-[10px]"
                      >
                        Annuler
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDelete({ type: 'branch', id: b.id })}
                      className="text-slate-400 hover:text-rose-600"
                      aria-label={`Supprimer ${b.name}`}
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
                        onNotify(!b.googleBusinessLinked ? 'Google Business lié (optionnel).' : 'Repassé en mode 100% autonome.');
                        loadSuite();
                      } catch (err) {
                        onNotify(err instanceof Error ? err.message : 'Erreur mise à jour établissement', true);
                      }
                    }}
                    className={`px-2.5 py-1 rounded-lg border text-[11px] font-semibold inline-flex items-center gap-1 ${
                      b.googleBusinessLinked
                        ? 'bg-sky-50 border-sky-300 text-sky-700 dark:bg-sky-950/40 dark:text-sky-200'
                        : 'bg-emerald-50 border-emerald-200 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-200'
                    }`}
                  >
                    <Globe className="w-3 h-3" />
                    {b.googleBusinessLinked ? 'Google Business lié (option)' : 'Autonome · Lier Google Business (option)'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText(buildBranchJsonLd(b));
                      onNotify('Schema.org LocalBusiness copié.');
                    }}
                    className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-[11px] font-semibold inline-flex items-center gap-1"
                  >
                    <Code2 className="w-3 h-3" /> Copier JSON-LD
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
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid md:grid-cols-4 gap-2 text-xs">
            <input value={pgCity} onChange={(e) => setPgCity(e.target.value)} placeholder="Ville cible" className="rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent px-3 py-2" />
            <input value={pgDistrict} onChange={(e) => setPgDistrict(e.target.value)} placeholder="Quartier ou secteur" className="rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent px-3 py-2" />
            <input value={pgKeyword} onChange={(e) => setPgKeyword(e.target.value)} placeholder="Mot-clé local cible" className="rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent px-3 py-2" />
            <button
              type="button"
              onClick={async () => {
                if (!pgCity.trim() || !pgKeyword.trim()) return onNotify('Ville et mot-clé requis.', true);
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
                  setPgKeyword(''); setPgDistrict('');
                  onNotify('Page locale SEO générée.');
                  loadSuite();
                } catch (err) {
                  onNotify(err instanceof Error ? err.message : 'Erreur création page locale', true);
                }
              }}
              className="inline-flex items-center justify-center gap-1 rounded-xl bg-emerald-600 text-white px-3 py-2 font-semibold"
            >
              <Plus className="w-3.5 h-3.5" /> Générer page locale
            </button>
          </div>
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
                        onNotify('Contenu HTML local copié.');
                      }}
                      className="text-indigo-600 inline-flex items-center gap-1 font-semibold"
                    >
                      <Copy className="w-3.5 h-3.5" /> Copier
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          await api.deleteLocalPage(p.id);
                          loadSuite();
                        } catch (err) {
                          onNotify(err instanceof Error ? err.message : 'Erreur suppression page locale', true);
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
        </div>
      )}

      {/* REVIEWS */}
      {tab === 'reviews' && (
        <div className="space-y-4">
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid md:grid-cols-5 gap-2 text-xs">
            <input value={revAuthor} onChange={(e) => setRevAuthor(e.target.value)} placeholder="Nom du client" className="rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent px-3 py-2" />
            <select value={revRating} onChange={(e) => setRevRating(Number(e.target.value))} className="rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent px-3 py-2">
              {[5, 4, 3, 2, 1].map((n) => <option key={n} value={n}>{n} étoile(s)</option>)}
            </select>
            <select value={revSource} onChange={(e) => setRevSource(e.target.value as LocalReviewRecord['source'])} className="rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent px-3 py-2">
              <option value="direct_site">Site direct</option>
              <option value="whatsapp">WhatsApp</option>
              <option value="facebook">Facebook</option>
              <option value="directory">Annuaire</option>
              <option value="google_optional">Google (optionnel)</option>
            </select>
            <input value={revComment} onChange={(e) => setRevComment(e.target.value)} placeholder="Commentaire..." className="rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent px-3 py-2" />
            <button
              type="button"
              onClick={async () => {
                if (!revAuthor.trim() || !revComment.trim()) return onNotify('Nom et avis requis.', true);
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
                  onNotify('Avis enregistré.');
                  loadSuite();
                } catch (err) {
                  onNotify(err instanceof Error ? err.message : 'Erreur ajout avis', true);
                }
              }}
              className="rounded-xl bg-emerald-600 text-white px-3 py-2 font-semibold"
            >
              Ajouter avis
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
                        onNotify(err instanceof Error ? err.message : 'Erreur suppression avis', true);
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
                    <span className="font-bold inline-flex items-center gap-1"><MessageSquare className="w-3 h-3" /> Votre réponse :</span> {r.reply}
                  </div>
                ) : (
                  <div className="flex gap-2">
                    <input value={replyDrafts[r.id] || ''} onChange={(e) => setReplyDrafts({ ...replyDrafts, [r.id]: e.target.value })} placeholder="Répondre à cet avis..." className="flex-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent px-3 py-1.5" />
                    <button
                      type="button"
                      onClick={async () => {
                        if (!replyDrafts[r.id]?.trim()) return;
                        try {
                          await api.replyLocalReview(r.id, replyDrafts[r.id]);
                          setReplyDrafts({ ...replyDrafts, [r.id]: '' });
                          onNotify('Réponse publiée.');
                          loadSuite();
                        } catch (err) {
                          onNotify(err instanceof Error ? err.message : 'Erreur réponse avis', true);
                        }
                      }}
                      className="rounded-xl bg-indigo-600 text-white px-3 py-1.5 font-semibold"
                    >
                      Répondre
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
            <input value={citName} onChange={(e) => setCitName(e.target.value)} placeholder="Nom annuaire / réseau" className="rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent px-3 py-2" />
            <input value={citUrl} onChange={(e) => setCitUrl(e.target.value)} placeholder="URL de la fiche (https://...)" className="rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent px-3 py-2" />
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
                  onNotify('Citation ajoutée.');
                  loadSuite();
                } catch (err) {
                  onNotify(err instanceof Error ? err.message : 'Erreur ajout citation', true);
                }
              }}
              className="rounded-xl bg-emerald-600 text-white px-3 py-2 font-semibold"
            >
              Ajouter annuaire
            </button>
          </div>
          <div className="gseo-scroll max-h-[380px] pr-1.5 space-y-2">
            {citations.map((c) => (
              <div key={c.id} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div>
                  <div className="font-bold text-slate-900 dark:text-white">{c.directoryName}</div>
                  <div className="text-[11px] text-slate-500">{c.listingUrl || c.mismatchNote || 'Lien non renseigné'}</div>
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
                        onNotify(err instanceof Error ? err.message : 'Erreur mise à jour citation', true);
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
                    <CheckCircle2 className="w-3 h-3" /> {c.napMatchStatus === 'consistent' ? 'NAP Cohérent' : c.napMatchStatus === 'mismatch' ? 'Écart NAP' : 'Manquant'}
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
                          onNotify(err instanceof Error ? err.message : 'Erreur suppression citation', true);
                        }
                      }}
                      className="px-2 py-0.5 rounded bg-rose-600 text-white text-[10px] font-bold"
                    >
                      Confirmer
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDelete({ type: 'citation', id: c.id })}
                      className="text-slate-400 hover:text-rose-600"
                      aria-label={`Supprimer ${c.directoryName}`}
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
            <h3 className="text-sm font-bold text-slate-900 dark:text-white mb-1">Radar Géo-Grille 5×5 (Relevés réels)</h3>
            <p className="text-xs text-slate-500 mb-4">
              Aucune position simulée : chaque case autour de {branches[0]?.city || activeSite.localProfile?.city || 'votre ville'} reste à « — » tant qu’aucun relevé local réel n’a été enregistré.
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
            <div className="text-[11px] uppercase font-bold text-indigo-600">Zone sélectionnée</div>
            <div className="text-lg font-extrabold text-slate-900 dark:text-white">{geoGridPoints[selectedCell]?.label}</div>
            <div>Distance du centre : <b>{geoGridPoints[selectedCell]?.distKm} km</b></div>
            <div>
              Position locale observée :{' '}
              <b>
                {geoGridPoints[selectedCell]?.recordedRank !== null
                  ? `#${geoGridPoints[selectedCell]?.recordedRank}`
                  : 'Non mesurée'}
              </b>
            </div>
            <label className="block space-y-1">
              <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                Enregistrer un relevé réel (position 1 à 20)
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
                      onNotify(err instanceof Error ? err.message : 'Erreur sauvegarde relevé Géo-Grille', true);
                    });
                  }, 350);
                }}
                placeholder="ex: 3"
                className="w-28 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs"
              />
            </label>
          </div>
        </div>
      )}
    </div>
  );
};
