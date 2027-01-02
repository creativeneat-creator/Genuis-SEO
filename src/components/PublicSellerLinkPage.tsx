import React, { useEffect, useState } from 'react';
import {
  Compass,
  ExternalLink,
  Mail,
  MapPin,
  MessageCircle,
  Phone,
  QrCode,
  Star,
} from 'lucide-react';
import type { ExplorerResource, ExplorerReview } from '../../shared/explorerContracts';
import { api } from '../lib/api';
import { ExplorerButton } from './ExplorerButton';

interface PublicSellerLinkPageProps {
  slug: string;
  onBackHome: () => void;
  onOpenExplorer: (explorerId?: string) => void;
}

function safeExternalHref(url?: string): string | null {
  if (!url) return null;
  const trimmed = url.trim();
  return /^https?:\/\//i.test(trimmed) ? trimmed : null;
}

function sanitizePhoneHref(phone?: string): string | null {
  if (!phone) return null;
  const cleaned = phone.replace(/[^0-9+]/g, '');
  return cleaned.length >= 6 ? cleaned : null;
}

export const PublicSellerLinkPage: React.FC<PublicSellerLinkPageProps> = ({
  slug,
  onBackHome,
  onOpenExplorer,
}) => {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [data, setData] = useState<{
    seller: {
      slug: string;
      displayName: string;
      tagline?: string;
      publicPhone?: string;
      publicWhatsapp?: string;
      publicEmail?: string;
      publicLocationLabel?: string;
      websiteUrl?: string;
    };
    resources: Array<
      ExplorerResource & {
        publicStockDisplay?: { label: string; tone: string; manualNote: string } | null;
      }
    >;
    reviews: ExplorerReview[];
    shareUrl: string;
    qrDataUrl: string | null;
  } | null>(null);

  useEffect(() => {
    setLoading(true);
    setError('');
    void api
      .getPublicSellerShowcase(slug)
      .then((res) => setData(res))
      .catch((err) => setError(err instanceof Error ? err.message : 'Page vendeur introuvable'))
      .finally(() => setLoading(false));
  }, [slug]);

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      <header className="sticky top-0 z-30 bg-white/95 dark:bg-slate-950/95 backdrop-blur border-b border-slate-200 dark:border-slate-800 px-4 sm:px-6 h-14 flex items-center justify-between gap-3">
        <button type="button" onClick={onBackHome} className="inline-flex items-center gap-2 text-sm font-bold cursor-pointer">
          <span className="w-8 h-8 rounded-xl bg-teal-600 text-white flex items-center justify-center">
            <Compass className="w-4 h-4" />
          </span>
          <span>GENIUS EXPLORER</span>
        </button>
        <ExplorerButton onClick={() => onOpenExplorer()} />
      </header>

      <main className="max-w-5xl mx-auto px-4 sm:px-6 py-8 space-y-6">
        {loading ? (
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-10 text-center text-sm text-slate-500">
            Chargement de la vitrine vendeur…
          </div>
        ) : error || !data ? (
          <div className="rounded-2xl border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/30 p-8 text-center space-y-3">
            <p className="text-sm font-semibold text-rose-700 dark:text-rose-300">{error || 'Lien vendeur introuvable.'}</p>
            <button type="button" onClick={onBackHome} className="px-4 py-2 rounded-xl bg-teal-600 text-white text-xs font-semibold cursor-pointer">
              Retour à l’accueil
            </button>
          </div>
        ) : (
          <>
            <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-6">
              <div className="space-y-2">
                <h1 className="text-2xl font-bold tracking-tight">{data.seller.displayName}</h1>
                {data.seller.tagline && <p className="text-sm text-slate-600 dark:text-slate-300">{data.seller.tagline}</p>}
                {data.seller.publicLocationLabel && (
                  <p className="text-xs text-slate-500 inline-flex items-center gap-1">
                    <MapPin className="w-3.5 h-3.5 text-teal-600" />
                    {data.seller.publicLocationLabel}
                  </p>
                )}
                <div className="flex flex-wrap gap-2 pt-2">
                  {(() => {
                    const waDigits = (data.seller.publicWhatsapp || '').replace(/[^0-9]/g, '');
                    return waDigits.length >= 6 ? (
                      <a
                        href={`https://wa.me/${waDigits}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-3 py-1.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold inline-flex items-center gap-1.5"
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                        WhatsApp
                      </a>
                    ) : null;
                  })()}
                  {sanitizePhoneHref(data.seller.publicPhone) && (
                    <a
                      href={`tel:${sanitizePhoneHref(data.seller.publicPhone)}`}
                      className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold inline-flex items-center gap-1.5"
                    >
                      <Phone className="w-3.5 h-3.5" />
                      {data.seller.publicPhone}
                    </a>
                  )}
                  {data.seller.publicEmail && (
                    <a
                      href={`mailto:${data.seller.publicEmail}`}
                      className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold inline-flex items-center gap-1.5"
                    >
                      <Mail className="w-3.5 h-3.5" />
                      Email
                    </a>
                  )}
                  {safeExternalHref(data.seller.websiteUrl) && (
                    <a
                      href={safeExternalHref(data.seller.websiteUrl)!}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold inline-flex items-center gap-1.5"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      Site web
                    </a>
                  )}
                </div>
              </div>
              {data.qrDataUrl && (
                <div className="flex flex-col items-center gap-1.5 shrink-0">
                  <img src={data.qrDataUrl} alt="QR Code" className="w-28 h-28 rounded-xl border border-slate-200 bg-white p-1.5" />
                  <span className="text-[10px] text-slate-500 inline-flex items-center gap-1">
                    <QrCode className="w-3 h-3" />
                    Scanner & partager
                  </span>
                </div>
              )}
            </section>

            <section className="space-y-3">
              <h2 className="text-sm font-bold uppercase tracking-wider text-slate-500">
                Offres & produits publiés ({data.resources.length})
              </h2>
              {data.resources.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-8 text-center text-xs text-slate-500">
                  Ce vendeur n’a pas encore publié d’offres publiques.
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {data.resources.map((r) => (
                    <div
                      key={r.explorerId}
                      className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="text-sm font-semibold">{r.title}</h3>
                        {r.price !== null && r.price !== undefined && (
                          <span className="text-xs font-bold tabular-nums shrink-0">
                            {r.price.toLocaleString('fr-FR')} {r.currency}
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-600 dark:text-slate-300">{r.shortDescription}</p>
                      {r.publicStockDisplay && (
                        <p className="text-[11px] text-teal-700 dark:text-teal-300 font-medium">
                          {r.publicStockDisplay.label} · <span className="text-slate-400">{r.publicStockDisplay.manualNote}</span>
                        </p>
                      )}
                      <button
                        type="button"
                        onClick={() => onOpenExplorer(r.explorerId)}
                        className="text-xs font-semibold text-teal-700 dark:text-teal-300 inline-flex items-center gap-1 cursor-pointer hover:underline"
                      >
                        Voir la fiche complète
                        <ExternalLink className="w-3 h-3" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {data.reviews.length > 0 && (
              <section className="space-y-3">
                <h2 className="text-sm font-bold uppercase tracking-wider text-slate-500">
                  Avis publics ({data.reviews.length})
                </h2>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {data.reviews.map((rv) => (
                    <div key={rv.id} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-1 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="font-semibold">{rv.authorDisplayName}</span>
                        <span className="inline-flex items-center gap-0.5 font-bold text-amber-600">
                          <Star className="w-3.5 h-3.5 fill-amber-500" />
                          {rv.rating.toFixed(1)}
                        </span>
                      </div>
                      <p className="text-slate-600 dark:text-slate-300">{rv.comment}</p>
                    </div>
                  ))}
                </div>
              </section>
            )}
          </>
        )}
      </main>
    </div>
  );
};
