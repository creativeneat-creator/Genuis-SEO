import React, { useState } from 'react';
import {
  Building2,
  Check,
  Copy,
  ExternalLink,
  MapPin,
  Music2,
  Plus,
  Search,
  ShoppingBag,
} from 'lucide-react';
import type { AgencyClient, Lang, SiteRecord } from '../../../shared/types';
import { api } from '../../lib/api';

interface SpecialtyAgencyViewProps {
  lang: Lang;
  site?: SiteRecord;
  agencyClients: AgencyClient[];
  spotifyConfigured: boolean;
  onRefresh: () => void;
}

export function SpecialtyAgencyView({
  lang,
  site,
  agencyClients,
  spotifyConfigured,
  onRefresh,
}: SpecialtyAgencyViewProps) {
  const [tab, setTab] = useState<'local' | 'ecommerce' | 'agency' | 'spotify'>('local');
  const [copiedSchema, setCopiedSchema] = useState(false);
  const [clientName, setClientName] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [whiteLabel, setWhiteLabel] = useState(false);
  const [adding, setAdding] = useState(false);
  const [spotifyQuery, setSpotifyQuery] = useState('');
  const [spotifyBusy, setSpotifyBusy] = useState(false);
  const [spotifyError, setSpotifyError] = useState('');
  const [spotifyMissingEnv, setSpotifyMissingEnv] = useState<string[]>([]);
  const [spotifyData, setSpotifyData] = useState<{
    note?: string;
    artists: Array<{ id: string; name: string; followers: number | null; genres: string[]; url: string }>;
    shows: Array<{ id: string; name: string; publisher: string; totalEpisodes: number | null; url: string }>;
  } | null>(null);

  const localJsonLd = JSON.stringify(
    {
      '@context': 'https://schema.org',
      '@type': site?.localProfile?.schemaType || 'LocalBusiness',
      name: site?.siteName || 'Boutique locale',
      url: site?.siteUrl || 'https://example.com',
      telephone: site?.localProfile?.phone || '+229 01 00 00 00 00',
      address: {
        '@type': 'PostalAddress',
        addressLocality: site?.localProfile?.city || 'Cotonou',
        addressCountry: site?.countryCode || 'BJ',
      },
      openingHours: site?.localProfile?.openingHours || 'Mo-Sa 09:00-20:00',
      areaServed: site?.localProfile?.serviceArea || site?.countryCode || 'BJ',
    },
    null,
    2
  );

  const productJsonLd = JSON.stringify(
    {
      '@context': 'https://schema.org',
      '@type': 'Product',
      name: `${site?.siteName || 'Produit'} — Édition principale`,
      description: 'Fiche produit structurée WooCommerce compatible Yoast / Rank Math sans doublon.',
      offers: {
        '@type': 'Offer',
        priceCurrency: 'XOF',
        availability: 'https://schema.org/InStock',
        url: site?.siteUrl || 'https://example.com',
      },
    },
    null,
    2
  );

  const copyText = (text: string) => {
    navigator.clipboard.writeText(text).catch(() => {});
    setCopiedSchema(true);
    setTimeout(() => setCopiedSchema(false), 2000);
  };

  const handleAddClient = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!clientName.trim() || !contactEmail.trim() || adding) return;
    setAdding(true);
    try {
      await api.addAgencyClient({
        clientName: clientName.trim(),
        contactEmail: contactEmail.trim(),
        sitesQuota: 3,
        creditsQuota: 250,
        whiteLabelEnabled: whiteLabel,
      });
      setClientName('');
      setContactEmail('');
      setWhiteLabel(false);
      onRefresh();
    } finally {
      setAdding(false);
    }
  };

  const handleSpotifySearch = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = spotifyQuery.trim();
    if (!q || spotifyBusy) return;
    setSpotifyBusy(true);
    setSpotifyError('');
    setSpotifyMissingEnv([]);
    setSpotifyData(null);
    try {
      const res = await api.searchSpotify(q);
      if (!res.ok) {
        if (res.status === 503 && res.requiredEnvVars?.length) {
          setSpotifyMissingEnv(res.requiredEnvVars);
          setSpotifyError(
            lang === 'fr'
              ? 'API Spotify non configurée côté serveur.'
              : 'Spotify API is not configured on the server.'
          );
        } else {
          setSpotifyError(res.error || `HTTP ${res.status}`);
        }
        return;
      }
      setSpotifyData({
        note: res.note,
        artists: res.artists || [],
        shows: res.shows || [],
      });
    } catch (err) {
      setSpotifyError(err instanceof Error ? err.message : 'Erreur Spotify');
    } finally {
      setSpotifyBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap gap-2 border-b border-slate-200 dark:border-slate-800 pb-3">
        {([
          { id: 'local', label: 'Local SEO', icon: MapPin },
          { id: 'ecommerce', label: 'E-commerce SEO', icon: ShoppingBag },
          { id: 'agency', label: 'Agency Multi-Clients', icon: Building2 },
          { id: 'spotify', label: 'Spotify Visibility', icon: Music2 },
        ] as const).map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              onClick={() => setTab(item.id)}
              className={`min-h-[40px] px-4 rounded-xl text-sm font-medium inline-flex items-center gap-2 transition-colors whitespace-nowrap ${
                tab === item.id
                  ? 'bg-teal-600 text-white'
                  : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/70'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>

      {/* Local SEO */}
      {tab === 'local' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-5 space-y-4">
            <h2 className="font-display font-semibold text-base text-slate-900 dark:text-white">
              Profil NAP & SEO Local ({site?.assetKind === 'local_store' ? 'Vitrine locale WhatsAds' : 'Configuration locale'})
            </h2>
            <dl className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
              <div className="py-2.5 flex justify-between gap-4">
                <dt className="text-slate-500">Ville / Pays</dt>
                <dd className="font-medium text-slate-900 dark:text-white">
                  {site?.localProfile?.city || 'Non définie'} · {site?.countryCode || '—'}
                </dd>
              </div>
              <div className="py-2.5 flex justify-between gap-4">
                <dt className="text-slate-500">Zone de service</dt>
                <dd className="text-slate-800 dark:text-slate-200 text-right">{site?.localProfile?.serviceArea || 'À configurer'}</dd>
              </div>
              <div className="py-2.5 flex justify-between gap-4">
                <dt className="text-slate-500">Cohérence NAP</dt>
                <dd className="font-medium text-teal-600 dark:text-teal-400">
                  {site?.localProfile?.napVerified ? 'Vérifiée' : 'À vérifier'}
                </dd>
              </div>
              <div className="py-2.5 flex justify-between gap-4">
                <dt className="text-slate-500">Téléphone</dt>
                <dd className="font-mono text-xs text-slate-800 dark:text-slate-200">{site?.localProfile?.phone || '—'}</dd>
              </div>
              <div className="py-2.5 flex justify-between gap-4">
                <dt className="text-slate-500">Horaires</dt>
                <dd className="font-mono text-xs text-slate-800 dark:text-slate-200">{site?.localProfile?.openingHours || '—'}</dd>
              </div>
            </dl>
            <div>
              <p className="text-xs text-slate-500 mb-1.5">Mots-clés locaux ciblés</p>
              <p className="text-sm text-slate-800 dark:text-slate-200">
                {(site?.localProfile?.targetLocalKeywords || ['À renseigner']).join(' · ')}
              </p>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-display font-semibold text-sm text-slate-900 dark:text-white">
                JSON-LD LocalBusiness généré
              </h3>
              <button
                onClick={() => copyText(localJsonLd)}
                className="min-h-[36px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 text-xs inline-flex items-center gap-1.5 text-slate-700 dark:text-slate-300"
              >
                {copiedSchema ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedSchema ? 'Copié' : 'Copier'}</span>
              </button>
            </div>
            <pre className="p-3.5 rounded-xl bg-slate-950 text-teal-300 text-xs font-mono overflow-x-auto leading-relaxed">
              {localJsonLd}
            </pre>
          </div>
        </div>
      )}

      {/* E-commerce SEO */}
      {tab === 'ecommerce' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-5 space-y-4">
            <h2 className="font-display font-semibold text-base text-slate-900 dark:text-white">
              Contrôle E-commerce & WooCommerce
            </h2>
            <ul className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
              {[
                { label: 'Protection des images produits WooCommerce', state: 'Activée' },
                { label: 'Coexistence Yoast SEO / Rank Math / AIOSEO', state: 'Sans double balisage' },
                { label: 'Pagination & facettes / filtres canoniques', state: 'Recommandé' },
                { label: 'Disponibilité & prix Schema.org Product', state: 'Modèle prêt' },
                { label: 'Tracking événements view_item / add_to_cart / purchase', state: 'Collecteur v4 actif' },
              ].map((row) => (
                <li key={row.label} className="py-3 flex justify-between gap-4">
                  <span className="text-slate-700 dark:text-slate-300">{row.label}</span>
                  <span className="text-xs font-medium text-teal-600 dark:text-teal-400 whitespace-nowrap">{row.state}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-display font-semibold text-sm text-slate-900 dark:text-white">
                Aperçu Schema.org Product (JSON-LD)
              </h3>
              <button
                onClick={() => copyText(productJsonLd)}
                className="min-h-[36px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 text-xs inline-flex items-center gap-1.5 text-slate-700 dark:text-slate-300"
              >
                <Copy className="w-3.5 h-3.5" />
                <span>Copier</span>
              </button>
            </div>
            <pre className="p-3.5 rounded-xl bg-slate-950 text-teal-300 text-xs font-mono overflow-x-auto leading-relaxed">
              {productJsonLd}
            </pre>
          </div>
        </div>
      )}

      {/* Agency Multi-Clients */}
      {tab === 'agency' && (
        <div className="space-y-6">
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-5 space-y-4">
            <h2 className="font-display font-semibold text-base text-slate-900 dark:text-white">
              Portefeuille Agence multi-clients
            </h2>
            <p className="text-xs text-slate-500">
              Isolation stricte par organisation cliente. Marque blanche disponible selon le plan souscrit.
            </p>

            <form onSubmit={handleAddClient} className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-center">
              <input
                value={clientName}
                onChange={(e) => setClientName(e.target.value)}
                placeholder="Nom client"
                className="min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-sm"
              />
              <input
                type="email"
                value={contactEmail}
                onChange={(e) => setContactEmail(e.target.value)}
                placeholder="contact@client.com"
                className="min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-sm"
              />
              <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 min-h-[44px] px-2">
                <input
                  type="checkbox"
                  checked={whiteLabel}
                  onChange={(e) => setWhiteLabel(e.target.checked)}
                  className="w-4 h-4 accent-teal-600"
                />
                <span>Marque blanche</span>
              </label>
              <button
                type="submit"
                disabled={adding || !clientName.trim() || !contactEmail.trim()}
                className="min-h-[44px] px-4 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-sm font-medium inline-flex items-center justify-center gap-2"
              >
                <Plus className="w-4 h-4" />
                <span>Ajouter client</span>
              </button>
            </form>

            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500">
                    <th className="py-2.5 pr-4 font-medium">Client</th>
                    <th className="py-2.5 px-4 font-medium">Contact</th>
                    <th className="py-2.5 px-4 font-medium">Quota sites</th>
                    <th className="py-2.5 px-4 font-medium">Crédits</th>
                    <th className="py-2.5 pl-4 font-medium">Marque blanche</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {agencyClients.map((c) => (
                    <tr key={c.id}>
                      <td className="py-3 pr-4 font-medium text-slate-900 dark:text-white">{c.clientName}</td>
                      <td className="py-3 px-4 font-mono text-xs text-slate-500">{c.contactEmail}</td>
                      <td className="py-3 px-4 font-mono tabular-nums">{c.sitesCount} / {c.sitesQuota}</td>
                      <td className="py-3 px-4 font-mono tabular-nums">{c.creditsUsed} / {c.creditsQuota}</td>
                      <td className="py-3 pl-4 text-xs text-slate-600 dark:text-slate-300">
                        {c.whiteLabelEnabled ? 'Activée' : 'Standard'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Spotify Visibility (Isolated Official API Module) */}
      {tab === 'spotify' && (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-6 space-y-5">
          <div className="flex items-start gap-3">
            <Music2 className="w-6 h-6 text-emerald-500 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <h2 className="font-display font-semibold text-base text-slate-900 dark:text-white">
                Spotify Visibility — Module isolé (API officielle)
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-400">
                {spotifyConfigured
                  ? lang === 'fr'
                    ? 'Identifiants API Spotify détectés côté serveur. Recherche catalogue public (artistes & podcasts) uniquement.'
                    : 'Spotify API credentials detected on the server. Public catalog lookup (artists & podcasts) only.'
                  : lang === 'fr'
                    ? 'En attente des variables SPOTIFY_CLIENT_ID et SPOTIFY_CLIENT_SECRET sur Render. Aucune métrique privée ou classement non exposé n’est simulé.'
                    : 'Waiting for SPOTIFY_CLIENT_ID and SPOTIFY_CLIENT_SECRET on Render. No private audience or ranking metrics are simulated.'}
              </p>
              <p className="text-xs font-mono text-slate-500 pt-1">
                Statut source : {spotifyConfigured ? 'officiel' : 'indisponible'} · Isolé du noyau SEO principal
              </p>
            </div>
          </div>

          <form onSubmit={handleSpotifySearch} className="flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                value={spotifyQuery}
                onChange={(e) => setSpotifyQuery(e.target.value)}
                placeholder={lang === 'fr' ? 'Rechercher un artiste ou podcast (ex : Cotonou, marketing)' : 'Search artist or podcast (e.g. Cotonou, marketing)'}
                className="w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 pl-10 pr-3 text-sm"
              />
            </div>
            <button
              type="submit"
              disabled={spotifyBusy || !spotifyQuery.trim()}
              className="min-h-[44px] px-5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-sm font-medium inline-flex items-center justify-center gap-2 whitespace-nowrap"
            >
              <Search className="w-4 h-4" />
              <span>{spotifyBusy ? (lang === 'fr' ? 'Recherche…' : 'Searching…') : lang === 'fr' ? 'Rechercher (API)' : 'Search (API)'}</span>
            </button>
          </form>

          {spotifyError && (
            <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-xs text-amber-800 dark:text-amber-300 space-y-1">
              <p className="font-medium">{spotifyError}</p>
              {spotifyMissingEnv.length > 0 && (
                <p className="font-mono text-[11px]">
                  {lang === 'fr' ? 'Variables requises :' : 'Required env vars:'} {spotifyMissingEnv.join(', ')}
                </p>
              )}
            </div>
          )}

          {spotifyData && (
            <div className="space-y-4">
              {spotifyData.note && (
                <p className="text-xs text-slate-500">{spotifyData.note}</p>
              )}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-2">
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                    {lang === 'fr' ? `Artistes (${spotifyData.artists.length})` : `Artists (${spotifyData.artists.length})`}
                  </h3>
                  {spotifyData.artists.length === 0 ? (
                    <p className="text-xs text-slate-500">{lang === 'fr' ? 'Aucun artiste trouvé.' : 'No artists found.'}</p>
                  ) : (
                    <ul className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                      {spotifyData.artists.map((a) => (
                        <li key={a.id || a.name} className="py-2 flex items-center justify-between gap-3">
                          <div className="min-w-0">
                            <p className="font-medium text-slate-900 dark:text-white truncate">{a.name}</p>
                            <p className="text-slate-500 truncate">
                              {a.followers !== null ? `${a.followers.toLocaleString('fr-FR')} abonnés` : 'Abonnés n/a'}
                              {a.genres.length > 0 ? ` · ${a.genres.join(', ')}` : ''}
                            </p>
                          </div>
                          {a.url && (
                            <a
                              href={a.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400 shrink-0"
                            >
                              <span>Ouvrir</span>
                              <ExternalLink className="w-3 h-3" />
                            </a>
                          )}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-2">
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                    {lang === 'fr' ? `Podcasts / Shows (${spotifyData.shows.length})` : `Podcasts / Shows (${spotifyData.shows.length})`}
                  </h3>
                  {spotifyData.shows.length === 0 ? (
                    <p className="text-xs text-slate-500">{lang === 'fr' ? 'Aucun podcast trouvé.' : 'No shows found.'}</p>
                  ) : (
                    <ul className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                      {spotifyData.shows.map((s) => (
                        <li key={s.id || s.name} className="py-2 flex items-center justify-between gap-3">
                          <div className="min-w-0">
                            <p className="font-medium text-slate-900 dark:text-white truncate">{s.name}</p>
                            <p className="text-slate-500 truncate">
                              {s.publisher || 'Éditeur n/a'}
                              {s.totalEpisodes !== null ? ` · ${s.totalEpisodes} épisode(s)` : ''}
                            </p>
                          </div>
                          {s.url && (
                            <a
                              href={s.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400 shrink-0"
                            >
                              <span>Ouvrir</span>
                              <ExternalLink className="w-3 h-3" />
                            </a>
                          )}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
