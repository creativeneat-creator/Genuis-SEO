import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Building2,
  Check,
  Copy,
  FilePlus2,
  FileText,
  Globe,
  Palette,
  Plus,
  Search,
  TrendingUp,
  UserCog,
  Users,
  Wallet,
} from 'lucide-react';
import type {
  AgencyClient,
  AgencyInvoiceRecord,
  AgencyProfileConfig,
  AgencyQuoteRecord,
  AgencyTeamMember,
  Lang,
  SiteRecord,
} from '../../../shared/types';
import { convertCurrency, formatMoneyConverted } from '../../../shared/worldData';
import { useLocale } from '../../lib/locale';

interface AgencyHomeViewProps {
  lang: Lang;
  profile?: AgencyProfileConfig;
  clients: AgencyClient[];
  sites: SiteRecord[];
  quotes: AgencyQuoteRecord[];
  invoices: AgencyInvoiceRecord[];
  team: AgencyTeamMember[];
  portalTokens?: Record<string, string>;
  appUrl: string;
  onOpenClient: (clientId: string) => void;
  onNavigateSection: (view: 'agencyClients' | 'agencyBilling' | 'agencyTeam' | 'agencyBranding') => void;
  onQuickNewClient: () => void;
  onQuickNewQuote: () => void;
}

function formatMoney(amount: number, currencyCode = 'XOF', locale = 'fr'): string {
  return formatMoneyConverted(amount, currencyCode, currencyCode, locale);
}

export function AgencyHomeView({
  lang,
  profile,
  clients,
  sites,
  quotes,
  invoices,
  team,
  portalTokens = {},
  appUrl,
  onOpenClient,
  onNavigateSection,
  onQuickNewClient,
  onQuickNewQuote,
}: AgencyHomeViewProps) {
  const [search, setSearch] = useState('');
  const [copiedClientId, setCopiedClientId] = useState<string | null>(null);
  const { currency: localeCurrency } = useLocale();
  const currency = localeCurrency || profile?.defaultCurrency || 'XOF';
  const accent = profile?.primaryColor || '#d97706';

  const stats = useMemo(() => {
    const activeClients = clients.filter((c) => c.status === 'active').length;
    const assignedIds = new Set(clients.flatMap((c) => c.assignedSiteIds || []));
    const portfolioSites = sites.filter((s) => assignedIds.has(s.id));
    const totalSites = portfolioSites.length;
    const avgScore =
      totalSites > 0
        ? Math.round(portfolioSites.reduce((sum, s) => sum + (s.seoScore || 0), 0) / totalSites)
        : 0;
    const paidInvoices = invoices.filter((i) => i.status === 'paid');
    const pendingInvoices = invoices.filter((i) => i.status !== 'paid' && i.status !== 'cancelled');
    const revenuePaid = paidInvoices.reduce(
      (s, i) => s + convertCurrency(i.total, i.currency || 'EUR', currency),
      0
    );
    const revenuePending = pendingInvoices.reduce(
      (s, i) => s + convertCurrency(i.total, i.currency || 'EUR', currency),
      0
    );
    const openQuotes = quotes.filter((q) => q.status !== 'rejected' && q.status !== 'converted').length;
    return {
      activeClients,
      totalSites,
      avgScore,
      revenuePaid,
      revenuePending,
      paidCount: paidInvoices.length,
      pendingCount: pendingInvoices.length,
      openQuotes,
    };
  }, [clients, currency, invoices, quotes, sites]);

  const enrichedClients = useMemo(() => {
    const q = search.trim().toLowerCase();
    return clients
      .filter((c) => {
        if (!q) return true;
        return (
          c.clientName.toLowerCase().includes(q) ||
          (c.companyLegalName || '').toLowerCase().includes(q) ||
          (c.contactEmail || '').toLowerCase().includes(q)
        );
      })
      .map((c) => {
        const ids = c.assignedSiteIds || [];
        const cSites = sites.filter((s) => ids.includes(s.id));
        const avgSeo =
          cSites.length > 0
            ? Math.round(cSites.reduce((sum, s) => sum + (s.seoScore || 0), 0) / cSites.length)
            : null;
        const criticalAlerts = cSites.reduce((sum, s) => sum + (s.criticalIssuesCount || 0), 0);
        const pendingInv = invoices.filter(
          (i) => i.clientId === c.id && i.status !== 'paid' && i.status !== 'cancelled'
        ).length;
        return { client: c, sites: cSites, avgSeo, criticalAlerts, pendingInv };
      });
  }, [clients, invoices, search, sites]);

  const alerts = useMemo(() => {
    const list: Array<{ id: string; title: string; subtitle: string; tone: 'amber' | 'rose' | 'teal'; onClick: () => void }> = [];
    for (const c of clients) {
      if ((c.assignedSiteIds?.length || 0) === 0) {
        list.push({
          id: `nosite_${c.id}`,
          title: lang === 'fr' ? `${c.clientName} sans site` : `${c.clientName} has no site`,
          subtitle: lang === 'fr' ? 'Ouvrir pour créer ou rattacher un site.' : 'Open to add or link a site.',
          tone: 'amber',
          onClick: () => onOpenClient(c.id),
        });
      }
    }
    const overdue = invoices.filter((i) => i.status === 'overdue' || i.status === 'sent');
    if (overdue.length > 0) {
      list.push({
        id: 'pending_inv',
        title:
          lang === 'fr'
            ? `${overdue.length} facture(s) en attente de règlement`
            : `${overdue.length} pending invoice(s)`,
        subtitle: formatMoney(
          overdue.reduce((s, i) => s + convertCurrency(i.total, i.currency || 'EUR', currency), 0),
          currency,
          lang
        ),
        tone: 'rose',
        onClick: () => onNavigateSection('agencyBilling'),
      });
    }
    const weakSites = sites.filter((s) => s.seoScore > 0 && s.seoScore < 60);
    if (weakSites.length > 0) {
      const ownerClient = clients.find((c) => c.assignedSiteIds?.includes(weakSites[0].id));
      list.push({
        id: 'weak_seo',
        title:
          lang === 'fr'
            ? `${weakSites.length} site(s) avec score SEO < 60`
            : `${weakSites.length} site(s) scoring below 60`,
        subtitle: weakSites[0].siteName,
        tone: 'teal',
        onClick: () => (ownerClient ? onOpenClient(ownerClient.id) : onNavigateSection('agencyClients')),
      });
    }
    return list.slice(0, 5);
  }, [clients, currency, invoices, lang, onNavigateSection, onOpenClient, sites]);

  const handleCopyPortal = async (clientId: string) => {
    const token = portalTokens[clientId];
    const url = `${appUrl.replace(/\/$/, '')}/portal/${encodeURIComponent(clientId)}${token ? `?t=${encodeURIComponent(token)}` : ''}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedClientId(clientId);
      setTimeout(() => setCopiedClientId((cur) => (cur === clientId ? null : cur)), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <div className="space-y-6">
      {/* Executive Agency Header */}
      <section className="rounded-2xl border border-amber-200/80 dark:border-amber-900/50 bg-gradient-to-br from-amber-50/90 via-white to-slate-50 dark:from-amber-950/30 dark:via-[#0F1623] dark:to-slate-900/80 p-5 sm:p-6 shadow-sm">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-start gap-4 min-w-0">
            {profile?.logoLightUrl ? (
              <img
                src={profile.logoLightUrl}
                alt={profile.agencyName}
                className="w-12 h-12 rounded-2xl object-contain bg-white border border-slate-200 p-1 shadow-sm shrink-0"
              />
            ) : (
              <div
                className="w-12 h-12 rounded-2xl flex items-center justify-center text-white font-display font-bold text-xl shadow-sm shrink-0"
                style={{ backgroundColor: accent }}
              >
                {(profile?.agencyName || 'A').slice(0, 1).toUpperCase()}
              </div>
            )}
            <div className="min-w-0">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-amber-700 dark:text-amber-400">
                {lang === 'fr' ? 'Tour de contrôle Agence' : 'Agency Command Center'}
              </p>
              <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white tracking-tight truncate">
                {profile?.agencyName || (lang === 'fr' ? 'Mon Agence SEO' : 'My SEO Agency')}
              </h1>
              <p className="text-sm text-slate-600 dark:text-slate-400 mt-0.5">
                {lang === 'fr'
                  ? 'Pilotez vos clients, factures et équipes. Sélectionnez un client pour ouvrir son tableau de bord complet.'
                  : 'Manage clients, billing, and team. Select any client to open their full isolated workspace.'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={onQuickNewQuote}
              className="inline-flex items-center gap-2 min-h-[42px] px-4 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-sm font-medium text-slate-800 dark:text-slate-100 transition-colors"
            >
              <FilePlus2 className="w-4 h-4" />
              <span>{lang === 'fr' ? 'Nouveau devis' : 'New quote'}</span>
            </button>
            <button
              type="button"
              onClick={onQuickNewClient}
              className="inline-flex items-center gap-2 min-h-[42px] px-4 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-sm font-semibold shadow-sm transition-colors"
            >
              <Plus className="w-4 h-4" />
              <span>{lang === 'fr' ? 'Nouveau client' : 'New client'}</span>
            </button>
          </div>
        </div>
      </section>

      {/* 4 Portfolio KPIs */}
      <section className="grid sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-5 space-y-1.5">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>{lang === 'fr' ? 'Clients actifs' : 'Active clients'}</span>
            <Users className="w-4 h-4 text-amber-600 dark:text-amber-400" />
          </div>
          <p className="font-display text-3xl font-bold text-slate-900 dark:text-white tabular-nums">
            {stats.activeClients}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {clients.length} {lang === 'fr' ? 'au total' : 'total'} · {team.length} {lang === 'fr' ? 'membre(s)' : 'member(s)'}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-5 space-y-1.5">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>{lang === 'fr' ? 'Sites sous gestion' : 'Managed sites'}</span>
            <Globe className="w-4 h-4 text-teal-600 dark:text-teal-400" />
          </div>
          <p className="font-display text-3xl font-bold text-slate-900 dark:text-white tabular-nums">
            {stats.totalSites}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {lang === 'fr' ? 'Répartis sur vos comptes clients' : 'Across client accounts'}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-5 space-y-1.5">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>{lang === 'fr' ? 'CA encaissé' : 'Revenue collected'}</span>
            <Wallet className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
          </div>
          <p className="font-display text-2xl font-bold text-slate-900 dark:text-white tabular-nums truncate">
            {formatMoney(stats.revenuePaid, currency, lang)}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {stats.pendingCount > 0
              ? `${formatMoney(stats.revenuePending, currency, lang)} ${lang === 'fr' ? 'en attente' : 'pending'}`
              : `${stats.paidCount} ${lang === 'fr' ? 'facture(s) payée(s)' : 'paid invoice(s)'}`}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-5 space-y-1.5">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>{lang === 'fr' ? 'Score SEO moyen' : 'Avg. SEO score'}</span>
            <TrendingUp className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
          </div>
          <p className="font-display text-3xl font-bold text-slate-900 dark:text-white tabular-nums">
            {stats.totalSites > 0 ? `${stats.avgScore}/100` : '—'}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {stats.openQuotes} {lang === 'fr' ? 'devis ouvert(s)' : 'open quote(s)'}
          </p>
        </div>
      </section>

      {/* Main Split: Portfolio Table + Quick Actions & Alerts */}
      <div className="grid lg:grid-cols-3 gap-5 items-start">
        <section className="lg:col-span-2 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] overflow-hidden">
          <div className="p-4 sm:p-5 border-b border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                {lang === 'fr' ? 'Portefeuille clients' : 'Client portfolio'}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {lang === 'fr'
                  ? 'Cliquez sur un client pour basculer tout le tableau de bord sur ses données.'
                  : 'Click a client to switch the entire workspace to their data.'}
              </p>
            </div>
            <div className="relative w-full sm:w-60">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={lang === 'fr' ? 'Filtrer un client…' : 'Filter clients…'}
                className="w-full h-9 pl-9 pr-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-500/40"
              />
            </div>
          </div>

          {enrichedClients.length === 0 ? (
            <div className="p-10 text-center space-y-3">
              <div className="w-12 h-12 rounded-2xl bg-slate-100 dark:bg-slate-800 mx-auto flex items-center justify-center text-slate-400">
                <Building2 className="w-6 h-6" />
              </div>
              <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                {lang === 'fr' ? 'Aucun client pour le moment.' : 'No clients yet.'}
              </p>
              <button
                type="button"
                onClick={onQuickNewClient}
                className="inline-flex items-center gap-2 min-h-[40px] px-4 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold"
              >
                <Plus className="w-4 h-4" />
                {lang === 'fr' ? 'Créer votre premier client' : 'Create your first client'}
              </button>
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {enrichedClients.map(({ client: c, sites: cSites, avgSeo, criticalAlerts, pendingInv }) => {
                const scoreTone =
                  avgSeo === null
                    ? 'text-slate-400 bg-slate-100 dark:bg-slate-800'
                    : avgSeo >= 75
                      ? 'text-emerald-700 bg-emerald-50 dark:text-emerald-300 dark:bg-emerald-950/40'
                      : avgSeo >= 55
                        ? 'text-amber-700 bg-amber-50 dark:text-amber-300 dark:bg-amber-950/40'
                        : 'text-rose-700 bg-rose-50 dark:text-rose-300 dark:bg-rose-950/40';
                return (
                  <div
                    key={c.id}
                    className="p-4 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50/70 dark:hover:bg-slate-800/30 transition-colors"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className="w-10 h-10 rounded-xl flex items-center justify-center text-white font-bold text-sm shrink-0"
                        style={{ backgroundColor: accent }}
                      >
                        {c.clientName.slice(0, 1).toUpperCase()}
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                          {c.clientName}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                          {cSites.length} site(s)
                          {criticalAlerts > 0 ? ` · ${criticalAlerts} ${lang === 'fr' ? 'alerte(s)' : 'alert(s)'}` : ''}
                          {pendingInv > 0 ? ` · ${pendingInv} ${lang === 'fr' ? 'facture(s) en attente' : 'pending inv.'}` : ''}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0 flex-wrap">
                      <span className={`px-2.5 py-1 rounded-lg text-xs font-semibold tabular-nums ${scoreTone}`}>
                        {avgSeo !== null ? `${avgSeo}/100` : '—'}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleCopyPortal(c.id)}
                        title={lang === 'fr' ? 'Copier le lien portail client' : 'Copy client portal link'}
                        className="h-9 w-9 rounded-xl border border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                      >
                        {copiedClientId === c.id ? (
                          <Check className="w-3.5 h-3.5 text-emerald-500" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => onOpenClient(c.id)}
                        className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-xl bg-slate-900 dark:bg-teal-600 hover:bg-slate-800 dark:hover:bg-teal-700 text-white text-xs font-semibold transition-colors"
                      >
                        <span>{lang === 'fr' ? 'Ouvrir' : 'Open'}</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Right Column: Quick Agency Sections & Alerts */}
        <div className="space-y-5">
          <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-5 space-y-3">
            <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
              {lang === 'fr' ? 'Gestion de l’agence' : 'Agency management'}
            </h2>
            <div className="space-y-2">
              {[
                {
                  id: 'agencyClients' as const,
                  label: lang === 'fr' ? 'Gestion des clients' : 'Client management',
                  sub: `${clients.length} ${lang === 'fr' ? 'fiche(s)' : 'record(s)'}`,
                  icon: Users,
                },
                {
                  id: 'agencyBilling' as const,
                  label: lang === 'fr' ? 'Factures & Devis' : 'Invoices & Quotes',
                  sub: `${invoices.length} ${lang === 'fr' ? 'facture(s)' : 'inv.'} · ${quotes.length} ${lang === 'fr' ? 'devis' : 'quotes'}`,
                  icon: FileText,
                },
                {
                  id: 'agencyTeam' as const,
                  label: lang === 'fr' ? 'Équipe & Rôles' : 'Team & Roles',
                  sub: `${team.length} ${lang === 'fr' ? 'collaborateur(s)' : 'member(s)'}`,
                  icon: UserCog,
                },
                {
                  id: 'agencyBranding' as const,
                  label: lang === 'fr' ? 'Marque blanche & Tarifs' : 'White-label & Pricing',
                  sub: profile?.customDomain || (lang === 'fr' ? 'Logos, devises, marges' : 'Logos, currencies, margins'),
                  icon: Palette,
                },
              ].map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onNavigateSection(item.id)}
                    className="w-full p-3 rounded-xl border border-slate-200/80 dark:border-slate-800 hover:border-amber-300 dark:hover:border-amber-700 hover:bg-amber-50/40 dark:hover:bg-amber-950/20 flex items-center justify-between gap-3 text-left transition-colors"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-8 h-8 rounded-lg bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-600 dark:text-slate-300 shrink-0">
                        <Icon className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">{item.label}</p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">{item.sub}</p>
                      </div>
                    </div>
                    <ArrowRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  </button>
                );
              })}
            </div>
          </section>

          <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-5 space-y-3">
            <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
              {lang === 'fr' ? 'Priorités portefeuille' : 'Portfolio priorities'}
            </h2>
            {alerts.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {lang === 'fr' ? 'Tout est au vert sur vos comptes clients.' : 'All client accounts look healthy.'}
              </p>
            ) : (
              <div className="space-y-2">
                {alerts.map((al) => (
                  <button
                    key={al.id}
                    type="button"
                    onClick={al.onClick}
                    className={`w-full p-3 rounded-xl border text-left flex items-start gap-2.5 transition-opacity hover:opacity-90 ${
                      al.tone === 'rose'
                        ? 'border-rose-200 dark:border-rose-900/50 bg-rose-50/70 dark:bg-rose-950/30 text-rose-800 dark:text-rose-200'
                        : al.tone === 'amber'
                          ? 'border-amber-200 dark:border-amber-900/50 bg-amber-50/70 dark:bg-amber-950/30 text-amber-800 dark:text-amber-200'
                          : 'border-teal-200 dark:border-teal-900/50 bg-teal-50/70 dark:bg-teal-950/30 text-teal-800 dark:text-teal-200'
                    }`}
                  >
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                    <div className="min-w-0">
                      <p className="text-xs font-semibold truncate">{al.title}</p>
                      <p className="text-[11px] opacity-80 truncate">{al.subtitle}</p>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
