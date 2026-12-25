import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Copy,
  ExternalLink,
  Globe,
  Lock,
  Printer,
  RefreshCw,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import type { AuditReport, KeywordRecord, SiteRecord } from '../../../shared/types';
import { getInMemoryAccessToken } from '../../lib/supabaseClient';

interface PublicPortalPayload {
  ok: boolean;
  client: {
    id: string;
    clientName: string;
    companyLegalName?: string;
    city?: string;
    countryCode?: string;
    whiteLabelEnabled: boolean;
    status: 'active' | 'paused';
    sitesCount: number;
  };
  agency: {
    agencyName: string;
    tagline?: string;
    logoLightUrl?: string;
    logoDarkUrl?: string;
    primaryColor?: string;
    customDomain?: string;
    contactEmail?: string;
    phone?: string;
    reportFooterNote?: string;
  };
  sites: SiteRecord[];
  keywords: KeywordRecord[];
  audits: AuditReport[];
}

interface PublicClientPortalProps {
  clientId: string;
  shareToken?: string;
  onExit: () => void;
  onOpenLogin: () => void;
}

export const PublicClientPortal: React.FC<PublicClientPortalProps> = ({
  clientId,
  shareToken,
  onExit,
  onOpenLogin,
}) => {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [data, setData] = useState<PublicPortalPayload | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);

  const fetchPortalData = async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = shareToken ? `?t=${encodeURIComponent(shareToken)}` : '';
      const token = getInMemoryAccessToken();
      const headers: Record<string, string> = {};
      if (token) headers.Authorization = `Bearer ${token}`;
      const res = await fetch(`/api/portal/${encodeURIComponent(clientId)}${qs}`, { headers });
      const json = (await res.json().catch(() => null)) as (PublicPortalPayload & { message?: string }) | null;
      if (!res.ok || !json?.ok) {
        throw new Error(json?.message || 'Portail client introuvable ou lien d’accès invalide.');
      }
      setData(json);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur de chargement du portail');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchPortalData();
  }, [clientId, shareToken]);

  const handleCopyPortalLink = () => {
    const url = window.location.href;
    navigator.clipboard?.writeText(url).catch(() => {});
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2500);
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] dark:bg-[#080C14] flex flex-col items-center justify-center p-4">
        <RefreshCw className="w-8 h-8 text-indigo-600 animate-spin mb-3" />
        <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">
          Chargement de votre espace de visibilité en direct…
        </p>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] dark:bg-[#080C14] flex flex-col items-center justify-center p-4">
        <div className="max-w-md w-full rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 text-center space-y-4 shadow-sm">
          <div className="w-12 h-12 rounded-full bg-rose-50 dark:bg-rose-950/40 text-rose-600 mx-auto flex items-center justify-center font-bold text-lg">
            !
          </div>
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">Portail client indisponible</h2>
          <p className="text-xs text-slate-500">{error || 'Le portail demandé n’a pas pu être chargé.'}</p>
          <div className="flex justify-center gap-2 pt-2">
            <button
              type="button"
              onClick={onExit}
              className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              Retour à l’accueil
            </button>
            <button
              type="button"
              onClick={onOpenLogin}
              className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-bold hover:bg-indigo-700"
            >
              Connexion agence
            </button>
          </div>
        </div>
      </div>
    );
  }

  const { client, agency, sites, keywords, audits } = data;
  const brandColor = agency.primaryColor || '#4f46e5';

  const avgSeoScore =
    sites.length > 0
      ? Math.round(sites.reduce((acc, s) => acc + (s.seoScore || 0), 0) / sites.length)
      : null;
  const totalVisitors = sites.reduce((acc, s) => acc + (s.monthlyVisitors || 0), 0);
  const totalIndexed = sites.reduce((acc, s) => acc + (s.indexedPages || 0), 0);
  const top10Keywords = keywords.filter((k) => k.positionObserved && k.positionObserved <= 10).length;

  return (
    <div className="min-h-screen bg-[#F8FAFC] dark:bg-[#080C14] text-slate-900 dark:text-slate-100 flex flex-col">
      {/* 1. White-label Top Navigation */}
      <header className="border-b border-slate-200/90 dark:border-slate-800/90 bg-white/95 dark:bg-[#0B101B]/95 backdrop-blur-md sticky top-0 z-30">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            {agency.logoLightUrl ? (
              <img
                src={agency.logoLightUrl}
                alt={agency.agencyName}
                className="h-10 w-10 rounded-xl object-contain bg-white border border-slate-200 p-1 shadow-sm shrink-0"
              />
            ) : (
              <div
                className="h-10 w-10 rounded-xl flex items-center justify-center text-white font-extrabold text-lg shadow-sm shrink-0"
                style={{ backgroundColor: brandColor }}
              >
                {(agency.agencyName || 'A').slice(0, 1).toUpperCase()}
              </div>
            )}
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <span className="font-extrabold text-sm uppercase tracking-wider" style={{ color: brandColor }}>
                  {agency.agencyName}
                </span>
                <span className="text-[10px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 px-2 py-0.5 rounded-full font-mono">
                  {agency.customDomain || window.location.host}
                </span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Portail Client Sécurisé · Visibilité & Référencement Naturel
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap print:hidden">
            <button
              type="button"
              onClick={handleCopyPortalLink}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 transition whitespace-nowrap"
            >
              {copiedLink ? <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copiedLink ? 'Lien copié !' : 'Partager l’accès'}</span>
            </button>

            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 min-h-[36px] rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-white dark:hover:bg-slate-100 text-white dark:text-slate-900 text-xs font-bold shadow-sm transition whitespace-nowrap"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Exporter PDF</span>
            </button>

            <button
              type="button"
              onClick={onOpenLogin}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] rounded-xl text-xs font-semibold text-slate-500 hover:text-slate-900 dark:hover:text-white transition whitespace-nowrap"
              title="Connexion réservée aux gestionnaires"
            >
              <Lock className="w-3.5 h-3.5" />
              <span>Accès Agence</span>
            </button>
          </div>
        </div>
      </header>

      {/* 2. Main Portal Content */}
      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6">
        <div className="rounded-3xl border border-slate-200/90 dark:border-slate-800/90 bg-gradient-to-r from-slate-50 via-indigo-50/20 to-teal-50/30 dark:from-slate-900 dark:via-slate-900 dark:to-indigo-950/30 p-6 sm:p-8 space-y-3 shadow-sm">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-2xl sm:text-3xl font-black text-slate-900 dark:text-white tracking-tight">
                  Bonjour {client.clientName}
                </h1>
                <span className="px-3 py-1 rounded-full text-xs font-bold bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                  Suivi de Visibilité Actif
                </span>
              </div>
              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 mt-1 max-w-2xl leading-relaxed">
                Suivez en temps réel la santé technique de vos sites web, vos positions sur Google et les actions
                d’optimisation menées pour développer votre présence en ligne par votre agence{' '}
                <strong>{agency.agencyName}</strong>.
              </p>
            </div>
            <button
              type="button"
              onClick={fetchPortalData}
              className="inline-flex items-center gap-1.5 self-start px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold hover:bg-slate-50 whitespace-nowrap"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Actualiser</span>
            </button>
          </div>
        </div>

        {/* 3. Four Real KPI Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-1 shadow-sm">
            <span className="text-xs text-slate-500 dark:text-slate-400 block font-medium">Santé SEO Globale</span>
            <div className="text-3xl font-black font-mono tabular-nums text-emerald-600 dark:text-emerald-400">
              {avgSeoScore !== null ? `${avgSeoScore}/100` : '—'}
            </div>
            <span className="text-[11px] text-slate-400">
              {avgSeoScore !== null ? 'Moyenne des sites suivis' : 'Aucun site rattaché'}
            </span>
          </div>

          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-1 shadow-sm">
            <span className="text-xs text-slate-500 dark:text-slate-400 block font-medium">Visiteurs Mensuels</span>
            <div className="text-3xl font-black font-mono tabular-nums text-slate-900 dark:text-white">
              {totalVisitors.toLocaleString('fr-FR')}
            </div>
            <span className="text-[11px] text-slate-400">Audience naturelle cumulée</span>
          </div>

          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-1 shadow-sm">
            <span className="text-xs text-slate-500 dark:text-slate-400 block font-medium">Mots-clés en 1ère Page</span>
            <div className="text-3xl font-black font-mono tabular-nums text-indigo-600 dark:text-indigo-400">
              {top10Keywords}
            </div>
            <span className="text-[11px] text-slate-400">Top 10 sur Google</span>
          </div>

          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-1 shadow-sm">
            <span className="text-xs text-slate-500 dark:text-slate-400 block font-medium">Pages Indexées</span>
            <div className="text-3xl font-black font-mono tabular-nums text-slate-900 dark:text-white">
              {totalIndexed}
            </div>
            <span className="text-[11px] text-slate-400">Présentes dans les moteurs</span>
          </div>
        </div>

        {/* 4. Assigned Sites Cards */}
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-slate-900 dark:text-white uppercase tracking-wider flex items-center gap-2">
              <Globe className="w-4 h-4 text-indigo-500" />
              <span>Vos sites web sous gestion ({sites.length})</span>
            </h2>
          </div>

          {sites.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 p-8 text-center text-xs text-slate-500">
              Aucun site n’est encore associé à votre compte. Votre agence configure actuellement votre espace.
            </div>
          ) : (
            <div className="grid md:grid-cols-2 gap-4">
              {sites.map((s) => (
                <div
                  key={s.id}
                  className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3 shadow-sm"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="font-extrabold text-base text-slate-900 dark:text-white">{s.siteName}</div>
                      <a
                        href={s.siteUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="text-xs font-mono text-indigo-600 dark:text-indigo-400 hover:underline inline-flex items-center gap-1 mt-0.5"
                      >
                        {s.siteUrl} <ExternalLink className="w-3 h-3" />
                      </a>
                    </div>
                    <span
                      className={`px-3 py-1 rounded-xl text-xs font-black font-mono tabular-nums ${
                        s.seoScore >= 80
                          ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                          : s.seoScore >= 60
                          ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                          : 'bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300'
                      }`}
                    >
                      SEO {s.seoScore}/100
                    </span>
                  </div>

                  <div className="grid grid-cols-3 gap-2 text-center text-xs bg-slate-50 dark:bg-slate-800/40 p-2.5 rounded-xl border border-slate-100 dark:border-slate-800">
                    <div>
                      <span className="text-slate-400 block text-[10px]">Temps de réponse</span>
                      <strong className="font-mono tabular-nums">{(s.loadSpeedMs / 1000).toFixed(1)}s</strong>
                    </div>
                    <div>
                      <span className="text-slate-400 block text-[10px]">Pages explorées</span>
                      <strong className="font-mono tabular-nums">{s.indexedPages}</strong>
                    </div>
                    <div>
                      <span className="text-slate-400 block text-[10px]">Suivi</span>
                      <strong className={s.criticalIssuesCount > 0 ? 'text-amber-600 dark:text-amber-400' : 'text-emerald-600 dark:text-emerald-400'}>
                        {s.criticalIssuesCount > 0 ? `${s.criticalIssuesCount} alerte(s)` : 'Conforme'}
                      </strong>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* 5. Top Google Keyword Rankings */}
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 shadow-sm">
          <div>
            <h2 className="text-sm font-bold text-slate-900 dark:text-white uppercase tracking-wider flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-amber-500" />
              <span>Vos positions observées sur Google ({keywords.length})</span>
            </h2>
            <p className="text-xs text-slate-500">
              Positions relevées sur les recherches de vos clients potentiels.
            </p>
          </div>

          {keywords.length === 0 ? (
            <p className="text-xs text-slate-500 py-6 text-center">
              Les mots-clés stratégiques sont en cours de configuration par votre agence.
            </p>
          ) : (
            <div className="overflow-x-auto gseo-scroll max-h-[360px]">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 dark:bg-slate-800 text-slate-500 border-b border-slate-100 dark:border-slate-800">
                  <tr>
                    <th className="py-2.5 px-3 font-semibold">Requête recherchée</th>
                    <th className="py-2.5 px-3 font-semibold text-right">Position Google</th>
                    <th className="py-2.5 px-3 font-semibold text-right">Recherches mensuelles</th>
                    <th className="py-2.5 px-3 font-semibold text-right">Intention</th>
                    <th className="py-2.5 px-3 font-semibold text-right">Visibilité</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {keywords.map((kw) => (
                    <tr key={kw.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                      <td className="py-2.5 px-3 font-semibold text-slate-900 dark:text-white">{kw.term}</td>
                      <td className="py-2.5 px-3 text-right font-mono font-bold text-indigo-700 dark:text-indigo-400">
                        {kw.positionObserved ? `#${kw.positionObserved}` : '—'}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                        {kw.volumeEst > 0 ? kw.volumeEst.toLocaleString('fr-FR') : '—'}
                      </td>
                      <td className="py-2.5 px-3 text-right capitalize text-slate-500">{kw.intent}</td>
                      <td className="py-2.5 px-3 text-right">
                        <span className="text-[11px] font-bold text-emerald-600">
                          {kw.positionObserved && kw.positionObserved <= 10 ? '1ère page' : 'En progression'}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* 6. Technical Audit Health Synthesis */}
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3 shadow-sm">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-emerald-600" />
            <h2 className="text-sm font-bold text-slate-900 dark:text-white uppercase tracking-wider">
              Synthèse technique & accompagnement agence ({audits.length} audit{audits.length > 1 ? 's' : ''})
            </h2>
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
            Vos sites web sont audités régulièrement pour vérifier la rapidité d’affichage, la sécurité HTTPS et
            l’indexation sur Google. Toutes les interventions techniques sont supervisées par votre équipe dédiée chez{' '}
            <strong>{agency.agencyName}</strong>.
          </p>
        </div>

        {/* 7. Agency Contact & Footer Note */}
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-xs">
          <div>
            <span className="font-bold text-slate-900 dark:text-white block">
              Votre agence conseil : {agency.agencyName}
            </span>
            <span className="text-slate-500">
              {agency.contactEmail} {agency.phone ? `· ${agency.phone}` : ''}
            </span>
            {agency.reportFooterNote && (
              <p className="text-[11px] text-slate-400 mt-1 italic">{agency.reportFooterNote}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onExit}
            className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-semibold self-start sm:self-center hover:bg-slate-100"
          >
            Quitter le portail
          </button>
        </div>
      </main>
    </div>
  );
};
