import React, { useEffect, useMemo, useState } from 'react';
import { AgencyCopilotSettingsCard } from '../agency/AgencyCopilotSettingsCard';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Building2,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Copy,
  ExternalLink,
  Eye,
  FileCheck2,
  FilePlus2,
  FileText,
  Globe,
  Layers,
  Lock,
  MessageSquare,
  Monitor,
  Palette,
  Percent,
  Phone,
  Plus,
  Printer,
  RefreshCw,
  Search,
  Share2,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Trash2,
  TrendingDown,
  TrendingUp,
  Upload,
  UserCheck,
  UserPlus,
  Users,
  Wallet,
  X,
  Zap,
} from 'lucide-react';
import type {
  AgencyClient,
  AgencyDocumentLine,
  AgencyInvoiceRecord,
  AgencyPayoutRecord,
  AgencyProfileConfig,
  AgencyQuoteRecord,
  AgencyTeamMember,
  AuditReport,
  DailyRollup,
  KeywordRecord,
  Lang,
  SiteRecord,
} from '../../../shared/types';
import { api } from '../../lib/api';
import { compressImageInBrowser } from '../../lib/mediaCompression';
import { useLocale } from '../../lib/locale';
import { convertCurrency, formatMoneyFromEur, getCurrencyByCode, WORLD_CURRENCIES } from '../../../shared/worldData';

const ZERO_DECIMAL_CURRENCIES = new Set([
  'XOF', 'XAF', 'XPF', 'JPY', 'KRW', 'VND', 'IDR', 'CLP', 'PYG', 'GNF',
  'UGX', 'TZS', 'RWF', 'BIF', 'NGN', 'CDF', 'MGA', 'IRR', 'IQD', 'LBP',
  'LAK', 'KHR', 'MMK', 'UZS',
]);

const formatDirectMoney = (amount: number, currencyCode = 'EUR', localeCode = 'fr'): string => {
  const code = getCurrencyByCode(currencyCode).code;
  const zeroDec = ZERO_DECIMAL_CURRENCIES.has(code);
  const rounded = zeroDec ? Math.round(amount) : Number(amount.toFixed(2));
  if (code === 'XOF' || code === 'XAF') {
    return `${new Intl.NumberFormat(localeCode).format(rounded)} FCFA`;
  }
  try {
    return new Intl.NumberFormat(localeCode, {
      style: 'currency',
      currency: code,
      maximumFractionDigits: zeroDec ? 0 : 2,
      minimumFractionDigits: zeroDec ? 0 : 2,
    }).format(rounded);
  } catch {
    return `${new Intl.NumberFormat(localeCode).format(rounded)} ${code}`;
  }
};

interface AgencyStudioPanelProps {
  profile: AgencyProfileConfig;
  clients: AgencyClient[];
  quotes: AgencyQuoteRecord[];
  invoices: AgencyInvoiceRecord[];
  team: AgencyTeamMember[];
  payouts?: AgencyPayoutRecord[];
  sites: SiteRecord[];
  isAdmin?: boolean;
  onRefresh: () => void;
  onNotify: (msg: string, isError?: boolean) => void;
  keywords?: KeywordRecord[];
  audits?: AuditReport[];
  rollups?: DailyRollup[];
  portalTokens?: Record<string, string>;
  lang?: Lang;
  controlledTab?: StudioTab;
  onOpenClientCockpit?: (clientId: string) => void;
  autoOpenNewClientToken?: number;
  autoOpenNewQuoteToken?: number;
}

type StudioTab = 'dashboard' | 'clients' | 'billing' | 'branding' | 'team';
type ClientCockpitSubTab = 'sites' | 'keywords' | 'audits' | 'billing' | 'team_notes';

const DEFAULT_LINE = (targetCurrency = 'XOF'): AgencyDocumentLine => {
  const unitPrice = Math.round(convertCurrency(350, 'EUR', targetCurrency));
  const wholesaleUnitCost = Math.round(convertCurrency(150, 'EUR', targetCurrency));
  return {
    id: `ln_${Date.now()}_${typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function' ? crypto.randomUUID().slice(0, 6) : String(Date.now()).slice(-6)}`,
    description: 'Pack SEO Technique & Suivi Mensuel',
    quantity: 1,
    unitPrice,
    wholesaleUnitCost,
    taxPct: 18,
  };
};

export const AgencyStudioPanel: React.FC<AgencyStudioPanelProps> = ({
  profile: initialProfile,
  clients,
  quotes,
  invoices,
  team,
  payouts = [],
  sites,
  isAdmin = false,
  onRefresh,
  onNotify,
  keywords = [],
  audits = [],
  rollups = [],
  portalTokens = {},
  lang = 'fr',
  controlledTab,
  onOpenClientCockpit,
  autoOpenNewClientToken = 0,
  autoOpenNewQuoteToken = 0,
}) => {
  const { currency: detectedCurrency } = useLocale();
  // Navigation & Client selection
  const [selectedClientId, setSelectedClientId] = useState<string>('all');
  const [clientSearchQuery, setClientSearchQuery] = useState('');
  const [clientDropdownOpen, setClientDropdownOpen] = useState(false);
  const [tab, setTab] = useState<StudioTab>(controlledTab || 'dashboard');
  const [clientCockpitTab, setClientCockpitTab] = useState<ClientCockpitSubTab>('sites');

  useEffect(() => {
    if (controlledTab) {
      setTab(controlledTab);
      setSelectedClientId('all');
    }
  }, [controlledTab]);

  // Full-immersion white-label client portal (Mode Miroir / Ghost View)
  const [ghostPortalClient, setGhostPortalClient] = useState<AgencyClient | null>(null);

  // Agency profile state
  const [profile, setProfile] = useState<AgencyProfileConfig>(initialProfile);
  const fallbackCurrency = detectedCurrency || profile.defaultCurrency || 'XOF';
  const [saving, setSaving] = useState(false);
  const [busyInvoiceId, setBusyInvoiceId] = useState<string | null>(null);
  const [runningAuditSiteId, setRunningAuditSiteId] = useState<string | null>(null);
  const [uploadingField, setUploadingField] = useState<'logoLightUrl' | 'logoDarkUrl' | 'faviconUrl' | null>(null);

  // Client editor state
  const [clientModalOpen, setClientModalOpen] = useState(false);
  const [editingClientId, setEditingClientId] = useState<string | null>(null);
  const [clientDraft, setClientDraft] = useState<Partial<AgencyClient>>({});

  // Document creator state (Quote or Invoice)
  const [docMode, setDocMode] = useState<'quote' | 'invoice' | null>(null);
  const [docClientId, setDocClientId] = useState<string>(clients[0]?.id || '');
  const [docDate, setDocDate] = useState<string>(() =>
    new Date(Date.now() + 15 * 86_400_000).toISOString().slice(0, 10)
  );
  const [docLines, setDocLines] = useState<AgencyDocumentLine[]>(() => [DEFAULT_LINE(detectedCurrency || initialProfile.defaultCurrency || 'XOF')]);
  const [docClauses, setDocClauses] = useState<string>(initialProfile.legalClauses || '');
  const [previewDoc, setPreviewDoc] = useState<{ kind: 'Devis' | 'Facture'; doc: AgencyQuoteRecord | AgencyInvoiceRecord } | null>(null);

  // Team member creator state
  const [memberName, setMemberName] = useState('');
  const [memberEmail, setMemberEmail] = useState('');
  const [memberRole, setMemberRole] = useState<AgencyTeamMember['role']>('seo_lead');
  const [memberSalary, setMemberSalary] = useState<string>('');
  const [memberCommission, setMemberCommission] = useState<string>('');
  const [memberPayoutMethod, setMemberPayoutMethod] = useState<string>('Mobile Money');

  // Team payroll creator state
  const [payoutMemberId, setPayoutMemberId] = useState<string>('');
  const [payoutPeriod, setPayoutPeriod] = useState<string>(() => new Date().toISOString().slice(0, 7));
  const [payoutBase, setPayoutBase] = useState<string>('');
  const [payoutCommission, setPayoutCommission] = useState<string>('0');
  const [payoutBonus, setPayoutBonus] = useState<string>('0');
  const [payoutNotes, setPayoutNotes] = useState<string>('');
  const [busyPayoutId, setBusyPayoutId] = useState<string | null>(null);

  // Client notes draft state
  const [clientNotesDraft, setClientNotesDraft] = useState<string>('');
  const [savingNotes, setSavingNotes] = useState(false);

  // Inline delete confirmation state (no window.confirm)
  const [confirmDelete, setConfirmDelete] = useState<{ type: string; id: string } | null>(null);

  useEffect(() => {
    setProfile(initialProfile);
  }, [initialProfile]);

  useEffect(() => {
    if (autoOpenNewClientToken > 0) {
      setEditingClientId(null);
      setClientDraft({
        clientName: '',
        companyLegalName: '',
        contactEmail: '',
        contactPhone: '',
        currency: fallbackCurrency,
        pricingMode: 'markup_pct',
        markupPct: initialProfile.defaultMarkupPct ?? 35,
        baseWholesaleEur: 100,
        status: 'active',
        assignedSiteIds: [],
      });
      setClientModalOpen(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoOpenNewClientToken]);

  useEffect(() => {
    if (autoOpenNewQuoteToken > 0) {
      setDocClientId(clients[0]?.id || '');
      setDocClauses(initialProfile.legalClauses || '');
      setDocMode('quote');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoOpenNewQuoteToken]);

  const activeClient = useMemo(() => {
    if (selectedClientId === 'all') return null;
    return clients.find((c) => c.id === selectedClientId) || null;
  }, [clients, selectedClientId]);

  // Sync client notes draft whenever selected client changes
  useEffect(() => {
    if (activeClient) {
      setClientNotesDraft(activeClient.notes || '');
    }
  }, [activeClient]);

  // Compute pricing and margins for any client (baseWholesaleEur & customMonthlyPriceEur are always stored in EUR)
  const computeClientMonthlyPrice = (c: AgencyClient) => {
    const wholesaleEur = c.baseWholesaleEur ?? 100;
    const currency = fallbackCurrency || c.currency || 'XOF';
    let priceEur = wholesaleEur;
    if (c.pricingMode === 'custom_price' && typeof c.customMonthlyPriceEur === 'number') {
      priceEur = c.customMonthlyPriceEur;
    } else {
      const markup = c.markupPct ?? profile.defaultMarkupPct ?? 35;
      priceEur = Number((wholesaleEur * (1 + markup / 100)).toFixed(2));
    }
    const marginEur = Number((priceEur - wholesaleEur).toFixed(2));
    return {
      price: priceEur,
      margin: marginEur,
      priceFormatted: formatMoneyFromEur(priceEur, currency, lang),
      marginFormatted: formatMoneyFromEur(marginEur, currency, lang),
      wholesaleFormatted: formatMoneyFromEur(wholesaleEur, currency, lang),
      currency,
    };
  };

  // Macro Portfolio Stats (converted accurately into the active display currency)
  const macroStats = useMemo(() => {
    const toDisplay = (amount: number, sourceCurrency?: string) =>
      convertCurrency(amount, sourceCurrency || 'EUR', fallbackCurrency);
    const paidTotal = invoices
      .filter((i) => i.status === 'paid')
      .reduce((s, i) => s + toDisplay(i.total, i.currency), 0);
    const pendingInvTotal = invoices
      .filter((i) => i.status !== 'paid' && i.status !== 'cancelled')
      .reduce((s, i) => s + toDisplay(i.total, i.currency), 0);
    const quotesPipeline = quotes
      .filter((q) => q.status !== 'rejected' && q.status !== 'converted')
      .reduce((s, q) => s + toDisplay(q.total, q.currency), 0);
    const totalMargin = [...invoices, ...quotes.filter((q) => q.status !== 'converted')].reduce(
      (s, d) => s + toDisplay(d.estimatedMargin || 0, d.currency),
      0
    );
    const activeClients = clients.filter((c) => c.status === 'active').length;
    const totalManagedSites = clients.reduce((acc, c) => acc + (c.assignedSiteIds?.length || c.sitesCount || 0), 0);
    return { paidTotal, pendingInvTotal, quotesPipeline, totalMargin, activeClients, totalManagedSites };
  }, [clients, fallbackCurrency, quotes, invoices]);

  // Filtered sites for active client
  const activeClientSites = useMemo(() => {
    if (!activeClient) return [];
    const assignedIds = activeClient.assignedSiteIds || [];
    return sites.filter((s) => assignedIds.includes(s.id));
  }, [activeClient, sites]);

  // Filtered keywords for active client
  const activeClientKeywords = useMemo(() => {
    if (!activeClient) return [];
    const assignedIds = activeClient.assignedSiteIds || [];
    return keywords.filter((k) => assignedIds.includes(k.siteId));
  }, [activeClient, keywords]);

  // Filtered audits for active client
  const activeClientAudits = useMemo(() => {
    if (!activeClient) return [];
    const assignedIds = activeClient.assignedSiteIds || [];
    return audits.filter((a) => assignedIds.includes(a.siteId));
  }, [activeClient, audits]);

  // Filtered invoices and quotes for active client
  const activeClientQuotes = useMemo(() => {
    if (!activeClient) return [];
    return quotes.filter((q) => q.clientId === activeClient.id);
  }, [activeClient, quotes]);

  const activeClientInvoices = useMemo(() => {
    if (!activeClient) return [];
    return invoices.filter((i) => i.clientId === activeClient.id);
  }, [activeClient, invoices]);

  // Cross-client urgent health alerts
  const crossClientAlerts = useMemo(() => {
    const alerts: Array<{
      id: string;
      clientId: string;
      clientName: string;
      siteId: string;
      siteName: string;
      type: 'critical_issues' | 'speed_slow' | 'score_low';
      message: string;
      metric: string;
    }> = [];

    for (const client of clients) {
      const clientSites = sites.filter((s) => (client.assignedSiteIds || []).includes(s.id));
      for (const site of clientSites) {
        if (site.criticalIssuesCount > 0) {
          alerts.push({
            id: `alert_crit_${site.id}`,
            clientId: client.id,
            clientName: client.clientName,
            siteId: site.id,
            siteName: site.siteName,
            type: 'critical_issues',
            message: `${site.criticalIssuesCount} problème(s) bloquant(s) nécessitant une intervention`,
            metric: `${site.criticalIssuesCount} bloquant(s)`,
          });
        }
        if (site.loadSpeedMs > 2500) {
          alerts.push({
            id: `alert_spd_${site.id}`,
            clientId: client.id,
            clientName: client.clientName,
            siteId: site.id,
            siteName: site.siteName,
            type: 'speed_slow',
            message: `Temps de chargement élevé (${(site.loadSpeedMs / 1000).toFixed(1)}s)`,
            metric: `${(site.loadSpeedMs / 1000).toFixed(1)}s`,
          });
        }
        if (site.seoScore < 60) {
          alerts.push({
            id: `alert_seo_${site.id}`,
            clientId: client.id,
            clientName: client.clientName,
            siteId: site.id,
            siteName: site.siteName,
            type: 'score_low',
            message: `Score SEO inférieur à la moyenne (${site.seoScore}/100)`,
            metric: `${site.seoScore}/100`,
          });
        }
      }
    }
    return alerts.slice(0, 5);
  }, [clients, sites]);

  // Filtered client list by search query
  const filteredClients = useMemo(() => {
    if (!clientSearchQuery.trim()) return clients;
    const q = clientSearchQuery.toLowerCase();
    return clients.filter(
      (c) =>
        c.clientName.toLowerCase().includes(q) ||
        c.contactEmail.toLowerCase().includes(q) ||
        (c.companyLegalName && c.companyLegalName.toLowerCase().includes(q)) ||
        (c.city && c.city.toLowerCase().includes(q))
    );
  }, [clients, clientSearchQuery]);

  // Asset upload handler
  const handleAgencyAssetUpload = async (
    field: 'logoLightUrl' | 'logoDarkUrl' | 'faviconUrl',
    purpose: 'logo_light' | 'logo_dark' | 'favicon',
    file: File | undefined
  ) => {
    if (!file) return;
    setUploadingField(field);
    try {
      const pre = await compressImageInBrowser(file, { preset: 'balanced', purpose });
      const uploaded = await api.compressAndUploadB2Media(pre.file, {
        preset: 'balanced',
        purpose,
        classification: 'logo',
        isPublic: true,
        originalSizeBytes: file.size,
      });
      const nextUrl = uploaded.publicUrl;
      setProfile((prev) => ({ ...prev, [field]: nextUrl }));
      await api.updateAgencyProfile({ [field]: nextUrl });
      onRefresh();
      onNotify('Visuel agence téléversé dans le cloud et enregistré.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Téléversement impossible.', true);
    } finally {
      setUploadingField(null);
    }
  };

  // Run live express audit for a client site
  const handleRunExpressAudit = async (siteId: string) => {
    setRunningAuditSiteId(siteId);
    try {
      await api.runAudit(siteId, 'express');
      onNotify('Audit SEO express exécuté avec succès.');
      onRefresh();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erreur lors de l’audit', true);
    } finally {
      setRunningAuditSiteId(null);
    }
  };

  // Quick toggle site assignment to current client
  const handleToggleSiteAssignment = async (siteId: string) => {
    if (!activeClient) return;
    const current = activeClient.assignedSiteIds || [];
    const nextAssigned = current.includes(siteId)
      ? current.filter((id) => id !== siteId)
      : [...current, siteId];

    try {
      await api.updateAgencyClient(activeClient.id, { assignedSiteIds: nextAssigned });
      onNotify(
        nextAssigned.includes(siteId)
          ? 'Site assigné au client.'
          : 'Site dissocié du client.'
      );
      onRefresh();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erreur d’assignation', true);
    }
  };

  // Save confidential internal notes for active client
  const handleSaveClientNotes = async () => {
    if (!activeClient) return;
    setSavingNotes(true);
    try {
      await api.updateAgencyClient(activeClient.id, { notes: clientNotesDraft });
      onNotify('Notes internes confidentielles enregistrées.');
      onRefresh();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erreur de sauvegarde', true);
    } finally {
      setSavingNotes(false);
    }
  };

  // Build signed white-label client portal URL
  const buildClientPortalUrl = (client: AgencyClient, token?: string) => {
    const resolvedToken = token || portalTokens[client.id];
    const origin = typeof window !== 'undefined' ? window.location.origin : '';
    const path = resolvedToken
      ? `/?portal=${encodeURIComponent(client.id)}&t=${encodeURIComponent(resolvedToken)}`
      : `/?portal=${encodeURIComponent(client.id)}`;
    return `${origin}${path}`;
  };

  // Copy white-label client portal link with signed token
  const handleCopyClientPortalLink = async (client: AgencyClient) => {
    try {
      let token = portalTokens[client.id];
      if (!token) {
        const res = await api.getAgencyClientPortalLink(client.id);
        token = res.token;
      }
      const link = buildClientPortalUrl(client, token);
      await navigator.clipboard?.writeText(link);
      onNotify(`Lien sécurisé du client ${client.clientName} copié dans le presse-papiers.`);
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : 'Impossible de générer le lien sécurisé du portail client.',
        true
      );
    }
  };

  // Client modal handlers
  const openNewClient = () => {
    setEditingClientId(null);
    setClientDraft({
      clientName: '',
      contactEmail: '',
      contactPhone: '',
      companyLegalName: '',
      city: '',
      countryCode: profile.countryCode || 'BJ',
      sitesQuota: 3,
      creditsQuota: 250,
      whiteLabelEnabled: true,
      pricingMode: 'markup_pct',
      baseWholesaleEur: 120,
      markupPct: profile.defaultMarkupPct || 35,
      customMonthlyPriceEur: 199,
      currency: fallbackCurrency,
      billingCycle: 'monthly',
      assignedSiteIds: [],
      status: 'active',
      notes: '',
    });
    setClientModalOpen(true);
  };

  const openEditClient = (c: AgencyClient) => {
    setEditingClientId(c.id);
    setClientDraft({
      ...c,
      pricingMode: c.pricingMode || 'markup_pct',
      baseWholesaleEur: c.baseWholesaleEur ?? 120,
      markupPct: c.markupPct ?? profile.defaultMarkupPct ?? 35,
      currency: c.currency || fallbackCurrency,
      billingCycle: c.billingCycle || 'monthly',
      assignedSiteIds: c.assignedSiteIds || [],
    });
    setClientModalOpen(true);
  };

  const saveClient = async () => {
    if (!clientDraft.clientName?.trim() || !clientDraft.contactEmail?.trim()) {
      onNotify('Nom et e-mail du client requis.', true);
      return;
    }
    setSaving(true);
    try {
      if (editingClientId) {
        await api.updateAgencyClient(editingClientId, clientDraft);
        onNotify('Fiche client mise à jour avec succès.');
      } else {
        const created = await api.createAgencyClient({
          ...clientDraft,
          sitesQuota: Number(clientDraft.sitesQuota) || 3,
          creditsQuota: Number(clientDraft.creditsQuota) || 250,
          whiteLabelEnabled: Boolean(clientDraft.whiteLabelEnabled),
        });
        onNotify('Nouveau client agence créé.');
        if (created?.client?.id) {
          if (onOpenClientCockpit) {
            onOpenClientCockpit(created.client.id);
          } else {
            setSelectedClientId(created.client.id);
          }
        }
      }
      setClientModalOpen(false);
      onRefresh();
    } catch (e) {
      onNotify(e instanceof Error ? e.message : 'Erreur client', true);
    } finally {
      setSaving(false);
    }
  };

  const saveProfile = async () => {
    setSaving(true);
    try {
      const res = await api.updateAgencyProfile(profile);
      setProfile(res.profile);
      onNotify('Identité marque blanche & clauses enregistrées.');
      onRefresh();
    } catch (e) {
      onNotify(e instanceof Error ? e.message : 'Erreur profil agence', true);
    } finally {
      setSaving(false);
    }
  };

  const submitDoc = async () => {
    if (!docClientId || docLines.length === 0) {
      onNotify('Sélectionnez un client et au moins une prestation.', true);
      return;
    }
    setSaving(true);
    try {
      if (docMode === 'quote') {
        await api.createAgencyQuote({
          clientId: docClientId,
          currency: fallbackCurrency,
          validUntil: docDate,
          lines: docLines,
          clauses: docClauses,
        });
        onNotify('Devis agence créé avec succès.');
      } else {
        await api.createAgencyInvoice({
          clientId: docClientId,
          currency: fallbackCurrency,
          dueDate: docDate,
          lines: docLines,
          clauses: docClauses,
        });
        onNotify('Facture agence émise.');
      }
      setDocMode(null);
      setDocLines([DEFAULT_LINE(fallbackCurrency)]);
      onRefresh();
    } catch (e) {
      onNotify(e instanceof Error ? e.message : 'Erreur document', true);
    } finally {
      setSaving(false);
    }
  };

  const convertQuote = async (quoteId: string) => {
    setSaving(true);
    try {
      const res = await api.convertQuoteToInvoice(quoteId);
      onNotify(`Devis converti en facture ${res.invoice.number}.`);
      onRefresh();
    } catch (e) {
      onNotify(e instanceof Error ? e.message : 'Conversion impossible', true);
    } finally {
      setSaving(false);
    }
  };

  const addTeamMember = async () => {
    if (!memberName.trim() || !memberEmail.trim()) {
      onNotify(lang === 'fr' ? 'Nom et e-mail requis pour le collaborateur.' : 'Name and email are required for the team member.', true);
      return;
    }
    setSaving(true);
    try {
      const salaryVal = Number(memberSalary);
      const commissionVal = Number(memberCommission);
      await api.createAgencyTeamMember({
        fullName: memberName,
        email: memberEmail,
        role: memberRole,
        assignedClientIds: clients.map((c) => c.id),
        salaryMonthlyUsd: Number.isFinite(salaryVal) && salaryVal > 0 ? salaryVal : undefined,
        commissionRatePct: Number.isFinite(commissionVal) && commissionVal > 0 ? commissionVal : undefined,
        payoutMethod: memberPayoutMethod.trim() || undefined,
      });
      setMemberName('');
      setMemberEmail('');
      setMemberSalary('');
      setMemberCommission('');
      onNotify(lang === 'fr' ? 'Collaborateur ajouté à votre équipe agence.' : 'Team member added to your agency.');
      onRefresh();
    } catch (e) {
      onNotify(e instanceof Error ? e.message : 'Erreur équipe', true);
    } finally {
      setSaving(false);
    }
  };

  const createTeamPayout = async () => {
    const targetMemberId = payoutMemberId || team[0]?.id || '';
    if (!targetMemberId) {
      onNotify(lang === 'fr' ? 'Sélectionnez un collaborateur à rémunérer.' : 'Select a team member to pay.', true);
      return;
    }
    const baseSalaryUsd = Number(payoutBase || 0);
    const commissionUsd = Number(payoutCommission || 0);
    const bonusUsd = Number(payoutBonus || 0);
    if (baseSalaryUsd + commissionUsd + bonusUsd <= 0) {
      onNotify(lang === 'fr' ? 'Saisissez un montant positif (salaire, commission ou prime).' : 'Enter a positive amount (salary, commission, or bonus).', true);
      return;
    }
    setSaving(true);
    try {
      await api.createAgencyPayout({
        memberId: targetMemberId,
        periodLabel: payoutPeriod.trim() || new Date().toISOString().slice(0, 7),
        baseSalaryUsd,
        commissionUsd,
        bonusUsd,
        currency: 'USD',
        status: 'scheduled',
        notes: payoutNotes.trim() || undefined,
      });
      setPayoutBase('');
      setPayoutCommission('0');
      setPayoutBonus('0');
      setPayoutNotes('');
      onNotify(lang === 'fr' ? 'Fiche de paie / commission programmée.' : 'Payroll / commission entry scheduled.');
      onRefresh();
    } catch (e) {
      onNotify(e instanceof Error ? e.message : 'Erreur paie', true);
    } finally {
      setSaving(false);
    }
  };

  const markTeamPayoutPaid = async (id: string) => {
    setBusyPayoutId(id);
    try {
      await api.updateAgencyPayoutStatus(id, 'paid');
      onNotify(lang === 'fr' ? 'Versement marqué comme payé.' : 'Payout marked as paid.');
      onRefresh();
    } catch (e) {
      onNotify(e instanceof Error ? e.message : 'Erreur mise à jour', true);
    } finally {
      setBusyPayoutId(null);
    }
  };

  const executeDelete = async (type: string, id: string) => {
    try {
      if (type === 'client') {
        await api.deleteAgencyClient(id);
        if (selectedClientId === id) setSelectedClientId('all');
      } else if (type === 'quote') await api.deleteAgencyQuote(id);
      else if (type === 'invoice') await api.deleteAgencyInvoice(id);
      else if (type === 'team') await api.deleteAgencyTeamMember(id);
      else if (type === 'payout') await api.deleteAgencyPayout(id);
      setConfirmDelete(null);
      onNotify(lang === 'fr' ? 'Élément supprimé.' : 'Item deleted.');
      onRefresh();
    } catch (e) {
      onNotify(e instanceof Error ? e.message : 'Suppression impossible', true);
    }
  };

  const docTotals = useMemo(() => {
    const subtotal = docLines.reduce((s, l) => s + (Number(l.quantity) || 0) * (Number(l.unitPrice) || 0), 0);
    const tax = docLines.reduce((s, l) => s + (Number(l.quantity) || 0) * (Number(l.unitPrice) || 0) * ((Number(l.taxPct) || 0) / 100), 0);
    const cost = docLines.reduce((s, l) => s + (Number(l.quantity) || 0) * (Number(l.wholesaleUnitCost) || 0), 0);
    return { subtotal, tax, total: subtotal + tax, margin: subtotal - cost };
  }, [docLines]);

  // Quick upsell creation: pre-fills a quote for an issue detected on client's site (input in EUR, converted to active currency)
  const handleCreateUpsellQuote = (issueTitle: string, suggestedPriceEur: number) => {
    if (!activeClient) return;
    const convertedPrice = Math.round(convertCurrency(suggestedPriceEur, 'EUR', fallbackCurrency));
    setDocClientId(activeClient.id);
    setDocLines([
      {
        id: `ln_${Date.now()}`,
        description: `Correction SEO : ${issueTitle}`,
        quantity: 1,
        unitPrice: convertedPrice,
        wholesaleUnitCost: Math.round(convertedPrice * 0.35),
        taxPct: 18,
      },
    ]);
    setDocClauses(profile.legalClauses || '');
    setDocMode('quote');
  };

  // Sub-navigation tabs when viewing "Tous les clients"
  const MACRO_TABS: Array<{ id: StudioTab; label: string; icon: React.ReactNode }> = [
    { id: 'dashboard', label: 'Vue d’ensemble & Marges', icon: <TrendingUp className="w-4 h-4" /> },
    { id: 'clients', label: `Portefeuille Clients (${clients.length})`, icon: <Building2 className="w-4 h-4" /> },
    { id: 'billing', label: `Devis & Factures (${quotes.length + invoices.length})`, icon: <FileText className="w-4 h-4" /> },
    { id: 'branding', label: 'Identité Marque Blanche', icon: <Palette className="w-4 h-4" /> },
    { id: 'team', label: `Équipe Agence (${team.length})`, icon: <Users className="w-4 h-4" /> },
  ];

  // Sub-navigation tabs when viewing a SPECIFIC client
  const CLIENT_TABS: Array<{ id: ClientCockpitSubTab; label: string; count?: number; icon: React.ReactNode }> = [
    { id: 'sites', label: 'Sites & Performance', count: activeClientSites.length, icon: <Globe className="w-4 h-4" /> },
    { id: 'keywords', label: 'Mots-clés & Visibilité', count: activeClientKeywords.length, icon: <Sparkles className="w-4 h-4" /> },
    { id: 'audits', label: 'Audits & Opportunités', count: activeClientAudits.length, icon: <ShieldAlert className="w-4 h-4" /> },
    { id: 'billing', label: 'Tarifs, Devis & Factures', count: activeClientQuotes.length + activeClientInvoices.length, icon: <FileText className="w-4 h-4" /> },
    { id: 'team_notes', label: 'Équipe & Notes Internes', icon: <Lock className="w-4 h-4" /> },
  ];

  return (
    <div className="space-y-5">
      {/* 1. TOP AGENCY BRANDING & COMMAND BAR */}
      <div className="rounded-2xl border border-indigo-200/80 dark:border-indigo-900/60 bg-gradient-to-r from-indigo-50/90 via-white to-teal-50/70 dark:from-slate-900 dark:via-slate-900 dark:to-indigo-950/40 p-4 sm:p-5 shadow-sm">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          {/* Agency identity */}
          <div className="flex items-center gap-3.5">
            {profile.logoLightUrl ? (
              <img
                src={profile.logoLightUrl}
                alt={profile.agencyName}
                className="h-12 w-12 rounded-xl object-contain bg-white border border-slate-200 p-1 shadow-sm shrink-0"
              />
            ) : (
              <div
                className="h-12 w-12 rounded-xl flex items-center justify-center text-white font-extrabold text-xl shadow-sm shrink-0"
                style={{ backgroundColor: profile.primaryColor || '#4f46e5' }}
              >
                {(profile.agencyName || 'A').slice(0, 1).toUpperCase()}
              </div>
            )}
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-lg font-black text-slate-900 dark:text-white tracking-tight">
                  {profile.agencyName}
                </h2>
                <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-teal-100 text-teal-800 dark:bg-teal-950/60 dark:text-teal-200 border border-teal-200 dark:border-teal-800">
                  Command Center Multi-Clients
                </span>
                <span className="text-[11px] text-slate-500 font-mono">
                  {profile.customDomain || 'Domaine personnalisé non configuré'}
                </span>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                {profile.tagline || 'Supervision complète, marges et portails clients dédiés en marque blanche.'}
              </p>
            </div>
          </div>

          {/* Quick Agency Actions */}
          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={openNewClient}
              className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white px-3.5 py-2 min-h-[38px] text-xs font-semibold shadow-sm transition whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" /> Nouveau client
            </button>
            <button
              type="button"
              onClick={() => {
                setDocClientId(activeClient ? activeClient.id : clients[0]?.id || '');
                setDocClauses(profile.legalClauses || '');
                setDocMode('quote');
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2 min-h-[38px] text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-50 transition whitespace-nowrap shrink-0"
            >
              <FilePlus2 className="w-3.5 h-3.5" /> Nouveau devis
            </button>
          </div>
        </div>

        {/* 2. DYNAMIC CLIENT SWITCHER BAR (hidden when driven by Agency Sidebar) */}
        {!controlledTab && (
        <div className="mt-4 pt-4 border-t border-slate-200/80 dark:border-slate-800/80 flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
              Espace actif :
            </span>

            {/* "Tous les clients" toggle */}
            <button
              type="button"
              onClick={() => setSelectedClientId('all')}
              className={`inline-flex items-center gap-2 px-3 py-1.5 min-h-[34px] rounded-xl text-xs font-bold transition whitespace-nowrap ${
                selectedClientId === 'all'
                  ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900 shadow-sm'
                  : 'bg-white/80 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:bg-white'
              }`}
            >
              <Users className="w-3.5 h-3.5" />
              <span>Tous les clients ({clients.length})</span>
            </button>

            {/* Quick Client Selector Dropdown */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setClientDropdownOpen(!clientDropdownOpen)}
                className={`inline-flex items-center gap-2 px-3 py-1.5 min-h-[34px] rounded-xl text-xs font-semibold border transition whitespace-nowrap ${
                  selectedClientId !== 'all'
                    ? 'bg-indigo-600 text-white border-indigo-600 shadow-sm'
                    : 'bg-white/80 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-white'
                }`}
              >
                <Building2 className="w-3.5 h-3.5" />
                <span>
                  {activeClient ? activeClient.clientName : 'Sélectionner un client…'}
                </span>
                <ChevronDown className="w-3.5 h-3.5 ml-0.5 opacity-80" />
              </button>

              {/* Dropdown Menu */}
              {clientDropdownOpen && (
                <div className="absolute left-0 mt-1.5 w-72 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xl z-30 p-2 space-y-1.5 animate-in fade-in slide-in-from-top-2">
                  <div className="relative px-1 pt-1">
                    <Search className="w-3.5 h-3.5 absolute left-3 top-3 text-slate-400" />
                    <input
                      type="text"
                      value={clientSearchQuery}
                      onChange={(e) => setClientSearchQuery(e.target.value)}
                      placeholder="Filtrer par nom ou e-mail…"
                      className="w-full pl-8 pr-2 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-100"
                    />
                  </div>
                  <div className="max-h-56 overflow-y-auto gseo-scroll space-y-1 pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedClientId('all');
                        setClientDropdownOpen(false);
                      }}
                      className="w-full text-left px-2.5 py-1.5 rounded-lg text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-between text-slate-700 dark:text-slate-300"
                    >
                      <span className="flex items-center gap-1.5">
                        <Users className="w-3.5 h-3.5 text-slate-400" /> Vue portefeuille global
                      </span>
                      {selectedClientId === 'all' && <Check className="w-3.5 h-3.5 text-indigo-600" />}
                    </button>
                    {filteredClients.map((c) => {
                      const p = computeClientMonthlyPrice(c);
                      const isSelected = selectedClientId === c.id;
                      return (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() => {
                            setSelectedClientId(c.id);
                            setClientDropdownOpen(false);
                          }}
                          className={`w-full text-left px-2.5 py-2 rounded-lg text-xs transition flex items-center justify-between ${
                            isSelected
                              ? 'bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 font-bold'
                              : 'hover:bg-slate-50 dark:hover:bg-slate-800/60 text-slate-700 dark:text-slate-300'
                          }`}
                        >
                          <div>
                            <div className="font-semibold text-slate-900 dark:text-white truncate max-w-[170px]">
                              {c.clientName}
                            </div>
                            <div className="text-[10px] text-slate-400">
                              {c.assignedSiteIds?.length || 0} site(s) · +{p.marginFormatted}/m
                            </div>
                          </div>
                          {isSelected ? (
                            <Check className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                          ) : (
                            <span className="text-[10px] font-mono font-semibold text-emerald-600">
                              {p.priceFormatted}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Quick previous/next client navigator if a client is active */}
          {activeClient && (
            <div className="flex items-center gap-1.5 text-xs text-slate-500">
              <span>Client {clients.findIndex((c) => c.id === activeClient.id) + 1} sur {clients.length}</span>
              <button
                type="button"
                onClick={() => {
                  const idx = clients.findIndex((c) => c.id === activeClient.id);
                  const prev = idx > 0 ? clients[idx - 1] : clients[clients.length - 1];
                  if (prev) setSelectedClientId(prev.id);
                }}
                className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300"
                title="Client précédent"
              >
                <ArrowLeft className="w-3 h-3" />
              </button>
              <button
                type="button"
                onClick={() => {
                  const idx = clients.findIndex((c) => c.id === activeClient.id);
                  const next = idx < clients.length - 1 ? clients[idx + 1] : clients[0];
                  if (next) setSelectedClientId(next.id);
                }}
                className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300"
                title="Client suivant"
              >
                <ArrowRight className="w-3 h-3" />
              </button>
            </div>
          )}
        </div>
        )}
      </div>

      {/* =========================================================================
          VIEW A: MACRO PORTFOLIO VIEW (When "Tous les clients" is active)
         ========================================================================= */}
      {selectedClientId === 'all' && (
        <div className="space-y-5">
          {/* Sub-nav for Macro view (hidden when driven by Agency Sidebar) */}
          {!controlledTab && (
          <div className="flex items-center gap-2 overflow-x-auto gseo-snap-x gseo-no-scrollbar pb-1">
            {MACRO_TABS.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`gseo-snap-start shrink-0 inline-flex items-center gap-2 whitespace-nowrap px-3.5 py-2 min-h-[42px] rounded-xl text-xs font-semibold border transition ${
                  tab === t.id
                    ? 'bg-indigo-600 text-white border-indigo-600 shadow-sm'
                    : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:border-indigo-300'
                }`}
              >
                {t.icon}
                {t.label}
              </button>
            ))}
          </div>
          )}

          {/* TAB: DASHBOARD MACRO */}
          {tab === 'dashboard' && (
            <div className="space-y-4">
              {/* 4 Macro KPI Cards */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-3.5">
                {[
                  {
                    label: 'Chiffre d’affaires encaissé',
                    value: formatDirectMoney(macroStats.paidTotal, fallbackCurrency, lang),
                    icon: <Wallet className="w-4 h-4 text-emerald-600" />,
                    sub: `${invoices.filter((i) => i.status === 'paid').length} facture(s) soldée(s)`,
                  },
                  {
                    label: 'Marge nette agence estimée',
                    value: formatDirectMoney(macroStats.totalMargin, fallbackCurrency, lang),
                    icon: <Percent className="w-4 h-4 text-indigo-600" />,
                    sub: `Marge standard : +${profile.defaultMarkupPct}%`,
                  },
                  {
                    label: 'Pipeline devis en cours',
                    value: formatDirectMoney(macroStats.quotesPipeline, fallbackCurrency, lang),
                    icon: <FileText className="w-4 h-4 text-amber-600" />,
                    sub: `${quotes.filter((q) => q.status !== 'converted').length} devis envoyé(s)`,
                  },
                  {
                    label: 'Sites & Clients actifs',
                    value: `${macroStats.totalManagedSites} sites · ${macroStats.activeClients} cl.`,
                    icon: <Building2 className="w-4 h-4 text-teal-600" />,
                    sub: `Remise grossiste admin : -${profile.adminWholesaleDiscountPct}%`,
                  },
                ].map((k) => (
                  <div
                    key={k.label}
                    className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-sm"
                  >
                    <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                      <span>{k.label}</span>
                      {k.icon}
                    </div>
                    <div className="mt-2 text-2xl font-extrabold text-slate-900 dark:text-white tabular-nums">
                      {k.value}
                    </div>
                    <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">{k.sub}</div>
                  </div>
                ))}
              </div>

              {/* Cross-client Urgent Alerts Strip */}
              {crossClientAlerts.length > 0 && (
                <div className="rounded-2xl border border-amber-200 dark:border-amber-900/50 bg-amber-50/50 dark:bg-amber-950/20 p-4 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <AlertTriangle className="w-4 h-4 text-amber-600" />
                      <h3 className="text-xs font-bold text-amber-900 dark:text-amber-200 uppercase tracking-wider">
                        Alertes prioritaires à traiter sur vos sites clients ({crossClientAlerts.length})
                      </h3>
                    </div>
                    <span className="text-[11px] text-amber-700 dark:text-amber-300">
                      Action immédiate recommandée
                    </span>
                  </div>
                  <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2 text-xs">
                    {crossClientAlerts.map((alt) => (
                      <div
                        key={alt.id}
                        className="rounded-xl border border-amber-200/80 dark:border-amber-900/60 bg-white dark:bg-slate-900 p-3 flex flex-col justify-between gap-2"
                      >
                        <div>
                          <div className="flex items-center justify-between gap-1">
                            <span className="font-bold text-slate-900 dark:text-white truncate">
                              {alt.clientName}
                            </span>
                            <span className="font-mono text-[10px] font-bold text-rose-600 bg-rose-50 dark:bg-rose-950/40 px-1.5 py-0.5 rounded">
                              {alt.metric}
                            </span>
                          </div>
                          <p className="text-[11px] text-slate-500 truncate mt-0.5">{alt.siteName}</p>
                          <p className="text-xs text-slate-700 dark:text-slate-300 mt-1">{alt.message}</p>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedClientId(alt.clientId);
                            setClientCockpitTab('audits');
                          }}
                          className="text-[11px] font-bold text-indigo-600 hover:text-indigo-700 dark:text-indigo-400 inline-flex items-center gap-1 self-start"
                        >
                          Ouvrir cockpit client <ChevronRight className="w-3 h-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Master Client Portfolio Grid with direct "Ouvrir cockpit client" */}
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                      Portefeuille de vos clients ({clients.length})
                    </h3>
                    <p className="text-xs text-slate-500">
                      Cliquez sur un client pour ouvrir son cockpit complet ou son tableau de bord unique marque blanche.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={openNewClient}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 text-white px-3 py-1.5 text-xs font-semibold"
                  >
                    <Plus className="w-3.5 h-3.5" /> Nouveau client
                  </button>
                </div>

                <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-3.5 pt-1">
                  {clients.map((c) => {
                    const p = computeClientMonthlyPrice(c);
                    const clientAssignedSites = sites.filter((s) => (c.assignedSiteIds || []).includes(s.id));
                    const avgScore = clientAssignedSites.length > 0
                      ? Math.round(clientAssignedSites.reduce((acc, s) => acc + s.seoScore, 0) / clientAssignedSites.length)
                      : null;

                    return (
                      <div
                        key={c.id}
                        className="rounded-2xl border border-slate-200 dark:border-slate-800 p-4 bg-slate-50/40 dark:bg-slate-800/20 hover:border-indigo-300 dark:hover:border-indigo-700 transition space-y-3 flex flex-col justify-between"
                      >
                        <div className="space-y-2">
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <h4 className="font-extrabold text-sm text-slate-900 dark:text-white">
                                {c.clientName}
                              </h4>
                              <p className="text-[11px] text-slate-500 truncate">
                                {c.companyLegalName || c.contactEmail} {c.city ? `· ${c.city}` : ''}
                              </p>
                            </div>
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                c.status === 'active'
                                  ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                                  : 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                              }`}
                            >
                              {c.status === 'active' ? 'Actif' : 'En pause'}
                            </span>
                          </div>

                          {/* Quick Site pill & SEO score */}
                          <div className="flex items-center gap-2 flex-wrap text-xs">
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white dark:bg-slate-800 border text-slate-700 dark:text-slate-300 text-[11px] font-medium">
                              <Globe className="w-3 h-3 text-indigo-500" />
                              {clientAssignedSites.length} site(s) assigné(s)
                            </span>
                            {avgScore !== null && (
                              <span
                                className={`px-2 py-0.5 rounded-md text-[11px] font-bold ${
                                  avgScore >= 80
                                    ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                    : avgScore >= 60
                                    ? 'bg-amber-50 text-amber-700 border border-amber-200'
                                    : 'bg-rose-50 text-rose-700 border border-rose-200'
                                }`}
                              >
                                SEO {avgScore}/100
                              </span>
                            )}
                          </div>

                          {/* Financials pill */}
                          <div className="grid grid-cols-2 gap-2 text-[11px] bg-white dark:bg-slate-900 rounded-xl p-2 border border-slate-200/70 dark:border-slate-800">
                            <div>
                              <span className="text-slate-400 block text-[10px]">Facturé client</span>
                              <strong className="font-mono font-bold text-slate-900 dark:text-white">
                                {p.priceFormatted}/m
                              </strong>
                            </div>
                            <div>
                              <span className="text-slate-400 block text-[10px]">Marge agence</span>
                              <strong className="font-mono font-bold text-emerald-600 dark:text-emerald-400">
                                +{p.marginFormatted}/m
                              </strong>
                            </div>
                          </div>
                        </div>

                        {/* Direct action buttons */}
                        <div className="pt-2 border-t border-slate-200/70 dark:border-slate-800 flex items-center justify-between gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              if (onOpenClientCockpit) {
                                onOpenClientCockpit(c.id);
                              } else {
                                setSelectedClientId(c.id);
                                setClientCockpitTab('sites');
                              }
                            }}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold transition shadow-sm"
                          >
                            <Building2 className="w-3.5 h-3.5" /> Ouvrir cockpit
                          </button>

                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => setGhostPortalClient(c)}
                              className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300"
                              title="Ouvrir le tableau de bord unique du client (Mode Miroir)"
                            >
                              <Eye className="w-3.5 h-3.5 text-indigo-600" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleCopyClientPortalLink(c)}
                              className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300"
                              title="Copier le lien d'accès client"
                            >
                              <Copy className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => openEditClient(c)}
                              className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300"
                              title="Modifier la configuration client"
                            >
                              <Palette className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* TAB: CLIENTS LIST FULL */}
          {tab === 'clients' && (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Gestion détaillée du portefeuille ({clients.length} clients)
                </h3>
                <button
                  type="button"
                  onClick={openNewClient}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 text-white px-3 py-1.5 text-xs font-semibold"
                >
                  <Plus className="w-3.5 h-3.5" /> Ajouter un client
                </button>
              </div>
              <div className="gseo-scroll max-h-[500px] pr-1.5 grid md:grid-cols-2 gap-3.5">
                {clients.map((c) => {
                  const p = computeClientMonthlyPrice(c);
                  return (
                    <div
                      key={c.id}
                      className="rounded-2xl border border-slate-200 dark:border-slate-800 p-4 space-y-3 bg-slate-50/50 dark:bg-slate-800/30"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="font-extrabold text-slate-900 dark:text-white text-sm">
                            {c.clientName}
                          </div>
                          <div className="text-xs text-slate-500">
                            {c.contactEmail}
                            {c.contactPhone ? ` · ${c.contactPhone}` : ''}
                          </div>
                        </div>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            c.status === 'active' ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700'
                          }`}
                        >
                          {c.status === 'active' ? 'Actif' : 'Pause'}
                        </span>
                      </div>

                      <div className="grid grid-cols-3 gap-2 text-[11px] bg-white dark:bg-slate-900 rounded-xl p-2.5 border border-slate-200/70 dark:border-slate-800">
                        <div>
                          <span className="text-slate-400 block text-[10px]">Facturé</span>
                          <strong className="font-mono text-indigo-700 dark:text-indigo-300">
                            {p.priceFormatted}
                          </strong>
                        </div>
                        <div>
                          <span className="text-slate-400 block text-[10px]">Marge nette</span>
                          <strong className="font-mono text-emerald-600 dark:text-emerald-400">
                            +{p.marginFormatted}
                          </strong>
                        </div>
                        <div>
                          <span className="text-slate-400 block text-[10px]">Quotas</span>
                          <strong>{c.assignedSiteIds?.length || c.sitesCount} sites</strong>
                        </div>
                      </div>

                      <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-200/70 dark:border-slate-800">
                        <button
                          type="button"
                          onClick={() => {
                            if (onOpenClientCockpit) {
                              onOpenClientCockpit(c.id);
                            } else {
                              setSelectedClientId(c.id);
                              setClientCockpitTab('sites');
                            }
                          }}
                          className="inline-flex items-center gap-1 text-xs font-bold text-indigo-600 hover:underline"
                        >
                          <Building2 className="w-3.5 h-3.5" /> Ouvrir cockpit client
                        </button>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => openEditClient(c)}
                            className="text-xs font-semibold text-slate-600 dark:text-slate-300 hover:text-indigo-600"
                          >
                            Modifier
                          </button>
                          {confirmDelete?.type === 'client' && confirmDelete.id === c.id ? (
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => executeDelete('client', c.id)}
                                className="px-2 py-0.5 rounded bg-rose-600 text-white text-[11px] font-semibold"
                              >
                                Confirmer
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDelete(null)}
                                className="px-2 py-0.5 rounded border text-[11px]"
                              >
                                Annuler
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDelete({ type: 'client', id: c.id })}
                              className="text-slate-400 hover:text-rose-600 p-1"
                              title="Supprimer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* TAB: BILLING (QUOTES & INVOICES) */}
          {tab === 'billing' && (
            <div className="space-y-4">
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setDocClientId(clients[0]?.id || '');
                    setDocClauses(profile.legalClauses || '');
                    setDocMode('quote');
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 text-white px-3.5 py-2 min-h-[38px] text-xs font-semibold shadow-sm"
                >
                  <FilePlus2 className="w-3.5 h-3.5" /> Créer un devis
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setDocClientId(clients[0]?.id || '');
                    setDocClauses(profile.legalClauses || '');
                    setDocMode('invoice');
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-teal-600 text-white px-3.5 py-2 min-h-[38px] text-xs font-semibold shadow-sm"
                >
                  <FileCheck2 className="w-3.5 h-3.5" /> Créer une facture
                </button>
              </div>

              <div className="grid lg:grid-cols-2 gap-4">
                {/* Quotes list */}
                <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white mb-3">
                    Devis Agence ({quotes.length})
                  </h3>
                  <div className="gseo-scroll max-h-[420px] pr-1.5 space-y-2.5">
                    {quotes.map((q) => (
                      <div key={q.id} className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <div>
                            <div className="font-bold text-xs text-slate-900 dark:text-white">
                              {q.number} · {q.clientName}
                            </div>
                            <div className="text-[11px] text-slate-500">
                              Valide jusqu’au {q.validUntil} · Marge : +{formatDirectMoney(q.estimatedMargin, q.currency || fallbackCurrency, lang)}
                            </div>
                          </div>
                          <div className="text-right">
                            <div className="font-mono font-extrabold text-sm">{formatDirectMoney(q.total, q.currency || fallbackCurrency, lang)}</div>
                            <span className="text-[10px] font-bold uppercase text-indigo-600">{q.status}</span>
                          </div>
                        </div>
                        <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-slate-100 dark:border-slate-800">
                          <button
                            type="button"
                            onClick={() => setPreviewDoc({ kind: 'Devis', doc: q })}
                            className="text-[11px] font-semibold text-slate-600 dark:text-slate-300 hover:underline inline-flex items-center gap-1"
                          >
                            <Printer className="w-3 h-3" /> Aperçu / Imprimer
                          </button>
                          {q.status !== 'converted' && (
                            <button
                              type="button"
                              onClick={() => convertQuote(q.id)}
                              className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 hover:underline"
                            >
                              → Convertir en facture
                            </button>
                          )}
                          {confirmDelete?.type === 'quote' && confirmDelete.id === q.id ? (
                            <button
                              type="button"
                              onClick={() => executeDelete('quote', q.id)}
                              className="text-[11px] text-rose-600 font-bold ml-auto"
                            >
                              Confirmer suppression
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDelete({ type: 'quote', id: q.id })}
                              className="ml-auto text-slate-400 hover:text-rose-600 p-1"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Invoices list */}
                <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white mb-3">
                    Factures Agence ({invoices.length})
                  </h3>
                  <div className="gseo-scroll max-h-[420px] pr-1.5 space-y-2.5">
                    {invoices.map((inv) => (
                      <div key={inv.id} className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <div>
                            <div className="font-bold text-xs text-slate-900 dark:text-white">
                              {inv.number} · {inv.clientName}
                            </div>
                            <div className="text-[11px] text-slate-500">
                              Échéance : {inv.dueDate} · Marge : +{formatDirectMoney(inv.estimatedMargin, inv.currency || fallbackCurrency, lang)}
                            </div>
                          </div>
                          <div className="text-right">
                            <div className="font-mono font-extrabold text-sm">{formatDirectMoney(inv.total, inv.currency || fallbackCurrency, lang)}</div>
                            <span
                              className={`text-[10px] font-bold uppercase ${
                                inv.status === 'paid' ? 'text-emerald-600' : 'text-amber-600'
                              }`}
                            >
                              {inv.status}
                            </span>
                          </div>
                        </div>
                        <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-slate-100 dark:border-slate-800">
                          <button
                            type="button"
                            onClick={() => setPreviewDoc({ kind: 'Facture', doc: inv })}
                            className="text-[11px] font-semibold text-slate-600 dark:text-slate-300 hover:underline inline-flex items-center gap-1"
                          >
                            <Printer className="w-3 h-3" /> Aperçu / Imprimer
                          </button>
                          {inv.status !== 'paid' && (
                            <button
                              type="button"
                              disabled={busyInvoiceId === inv.id}
                              onClick={async () => {
                                setBusyInvoiceId(inv.id);
                                try {
                                  await api.updateAgencyInvoice(inv.id, { status: 'paid' });
                                  onNotify(`Facture ${inv.number} marquée payée.`);
                                  onRefresh();
                                } catch (err) {
                                  onNotify(err instanceof Error ? err.message : 'Erreur facture.', true);
                                } finally {
                                  setBusyInvoiceId(null);
                                }
                              }}
                              className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 hover:underline inline-flex items-center gap-1 disabled:opacity-50"
                            >
                              <CheckCircle2 className="w-3 h-3" />
                              {busyInvoiceId === inv.id ? 'Validation…' : 'Marquer payée'}
                            </button>
                          )}
                          {confirmDelete?.type === 'invoice' && confirmDelete.id === inv.id ? (
                            <button
                              type="button"
                              onClick={() => executeDelete('invoice', inv.id)}
                              className="text-[11px] text-rose-600 font-bold ml-auto"
                            >
                              Confirmer
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDelete({ type: 'invoice', id: inv.id })}
                              className="ml-auto text-slate-400 hover:text-rose-600 p-1"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB: BRANDING & CLAUSES */}
          {tab === 'branding' && (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Identité Visuelle Marque Blanche & Clauses Contractuelles
              </h3>
              <div className="grid md:grid-cols-2 gap-3.5 text-xs">
                <label className="space-y-1">
                  <span className="font-semibold text-slate-700 dark:text-slate-300">Nom officiel de l’agence</span>
                  <input
                    value={profile.agencyName}
                    onChange={(e) => setProfile({ ...profile, agencyName: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent px-3 py-2"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-semibold text-slate-700 dark:text-slate-300">Slogan / Tagline</span>
                  <input
                    value={profile.tagline}
                    onChange={(e) => setProfile({ ...profile, tagline: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent px-3 py-2"
                  />
                </label>

                {/* Logo & Favicon uploaders */}
                <div className="md:col-span-2 grid sm:grid-cols-3 gap-3">
                  {(
                    [
                      { field: 'logoLightUrl', purpose: 'logo_light', label: 'Logo clair (Cloud)' },
                      { field: 'logoDarkUrl', purpose: 'logo_dark', label: 'Logo sombre (Cloud)' },
                      { field: 'faviconUrl', purpose: 'favicon', label: 'Favicon onglet (Cloud)' },
                    ] as const
                  ).map((item) => (
                    <div
                      key={item.field}
                      className="rounded-xl border border-slate-200 dark:border-slate-700 p-3 space-y-2 bg-slate-50/50 dark:bg-slate-800/40"
                    >
                      <span className="font-semibold text-slate-700 dark:text-slate-300 block text-xs">
                        {item.label}
                      </span>
                      <input
                        value={profile[item.field] || ''}
                        onChange={(e) => setProfile({ ...profile, [item.field]: e.target.value })}
                        placeholder="/api/storage/b2/public/..."
                        className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent px-2.5 py-1.5 text-[11px]"
                      />
                      <label className="inline-flex items-center gap-1.5 cursor-pointer text-[11px] font-semibold text-indigo-600 dark:text-indigo-400 hover:underline">
                        <Upload className="w-3.5 h-3.5" />
                        <span>{uploadingField === item.field ? 'Téléversement…' : 'Téléverser dans le cloud'}</span>
                        <input
                          type="file"
                          accept="image/png,image/jpeg,image/webp,image/svg+xml,image/x-icon"
                          className="hidden"
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            e.target.value = '';
                            handleAgencyAssetUpload(item.field, item.purpose, f);
                          }}
                        />
                      </label>
                    </div>
                  ))}
                </div>

                <label className="space-y-1">
                  <span className="font-semibold text-slate-700 dark:text-slate-300">Domaine personnalisé marque blanche</span>
                  <input
                    value={profile.customDomain}
                    onChange={(e) => setProfile({ ...profile, customDomain: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent px-3 py-2 font-mono"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-semibold text-slate-700 dark:text-slate-300">Couleur principale de votre agence</span>
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      value={profile.primaryColor || '#4f46e5'}
                      onChange={(e) => setProfile({ ...profile, primaryColor: e.target.value })}
                      className="h-10 w-16 rounded-xl border border-slate-200 dark:border-slate-700 p-1 cursor-pointer"
                    />
                    <input
                      value={profile.primaryColor || '#4f46e5'}
                      onChange={(e) => setProfile({ ...profile, primaryColor: e.target.value })}
                      className="flex-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent px-3 py-2 font-mono"
                    />
                  </div>
                </label>
                <label className="space-y-1">
                  <span className="font-semibold text-slate-700 dark:text-slate-300">Devise de facturation par défaut</span>
                  <select
                    value={profile.defaultCurrency || fallbackCurrency}
                    onChange={(e) => setProfile({ ...profile, defaultCurrency: e.target.value.toUpperCase() })}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 font-semibold"
                  >
                    {WORLD_CURRENCIES.map((c) => (
                      <option key={c.code} value={c.code}>
                        {c.code} ({c.symbol}) — {c.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="space-y-1">
                  <span className="font-semibold text-slate-700 dark:text-slate-300">Marge par défaut sur abonnements (%)</span>
                  <input
                    type="number"
                    value={profile.defaultMarkupPct}
                    onChange={(e) => setProfile({ ...profile, defaultMarkupPct: Number(e.target.value) })}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent px-3 py-2 font-mono"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-semibold text-slate-700 dark:text-slate-300">Raison sociale légale</span>
                  <input
                    value={profile.legalName}
                    onChange={(e) => setProfile({ ...profile, legalName: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent px-3 py-2"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-semibold text-slate-700 dark:text-slate-300">Numéro IFU / Fiscal</span>
                  <input
                    value={profile.taxNumber}
                    onChange={(e) => setProfile({ ...profile, taxNumber: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent px-3 py-2 font-mono"
                  />
                </label>
                <label className="space-y-1 md:col-span-2">
                  <span className="font-semibold text-slate-700 dark:text-slate-300">Coordonnées bancaires & Mobile Money</span>
                  <input
                    value={profile.bankDetails}
                    onChange={(e) => setProfile({ ...profile, bankDetails: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent px-3 py-2"
                  />
                </label>
                <label className="space-y-1 md:col-span-2">
                  <span className="font-semibold text-slate-700 dark:text-slate-300">Clauses contractuelles (devis & factures)</span>
                  <textarea
                    rows={3}
                    value={profile.legalClauses}
                    onChange={(e) => setProfile({ ...profile, legalClauses: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent px-3 py-2"
                  />
                </label>
                <label className="space-y-1 md:col-span-2">
                  <span className="font-semibold text-slate-700 dark:text-slate-300">Pied de page des rapports marque blanche</span>
                  <input
                    value={profile.reportFooterNote}
                    onChange={(e) => setProfile({ ...profile, reportFooterNote: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent px-3 py-2"
                  />
                </label>
              </div>
              <div className="flex justify-end pt-2">
                <button
                  type="button"
                  disabled={saving}
                  onClick={saveProfile}
                  className="rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white px-5 py-2.5 text-xs font-bold disabled:opacity-60 shadow-sm"
                >
                  {saving ? 'Enregistrement…' : 'Enregistrer la configuration agence'}
                </button>
              </div>
              <div className="pt-4 border-t border-slate-100 dark:border-slate-800">
                <AgencyCopilotSettingsCard
                  clients={clients}
                  agencyName={profile.agencyName}
                />
              </div>
            </div>
          )}

          {/* TAB: TEAM & PAYROLL */}
          {tab === 'team' && (
            <div className="space-y-4">
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                      {lang === 'fr' ? `Collaborateurs de votre agence (${team.length})` : `Agency team members (${team.length})`}
                    </h3>
                    <p className="text-xs text-slate-500">
                      {lang === 'fr'
                        ? 'Attribuez des rôles opérationnels, salaires mensuels et taux de commission pour votre équipe.'
                        : 'Assign operational roles, monthly salaries, and commission rates for your team.'}
                    </p>
                  </div>
                </div>
                <div className="grid md:grid-cols-6 gap-2 text-xs">
                  <input
                    value={memberName}
                    onChange={(e) => setMemberName(e.target.value)}
                    placeholder={lang === 'fr' ? 'Nom & prénom' : 'Full name'}
                    className="rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent px-3 py-2"
                  />
                  <input
                    value={memberEmail}
                    onChange={(e) => setMemberEmail(e.target.value)}
                    placeholder="consultant@agence.com"
                    className="rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent px-3 py-2"
                  />
                  <select
                    value={memberRole}
                    onChange={(e) => setMemberRole(e.target.value as AgencyTeamMember['role'])}
                    className="rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent px-3 py-2"
                  >
                    <option value="manager">{lang === 'fr' ? 'Manager Agence' : 'Agency Manager'}</option>
                    <option value="seo_lead">{lang === 'fr' ? 'Consultant SEO Principal' : 'Lead SEO Consultant'}</option>
                    <option value="editor">{lang === 'fr' ? 'Rédacteur de contenu' : 'Content Editor'}</option>
                    <option value="analyst">{lang === 'fr' ? 'Analyste Technique' : 'Technical Analyst'}</option>
                    <option value="viewer">{lang === 'fr' ? 'Lecteur rapports' : 'Report Viewer'}</option>
                  </select>
                  <input
                    type="number"
                    min="0"
                    value={memberSalary}
                    onChange={(e) => setMemberSalary(e.target.value)}
                    placeholder={lang === 'fr' ? 'Salaire / mois ($)' : 'Salary / mo ($)'}
                    className="rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent px-3 py-2"
                  />
                  <div className="grid grid-cols-2 gap-1.5">
                    <input
                      type="number"
                      min="0"
                      max="100"
                      value={memberCommission}
                      onChange={(e) => setMemberCommission(e.target.value)}
                      placeholder="Comm. %"
                      className="rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent px-2.5 py-2"
                    />
                    <input
                      value={memberPayoutMethod}
                      onChange={(e) => setMemberPayoutMethod(e.target.value)}
                      placeholder={lang === 'fr' ? 'Moyen paie' : 'Method'}
                      className="rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent px-2.5 py-2"
                    />
                  </div>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={addTeamMember}
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-indigo-600 text-white px-3 py-2 font-semibold shadow-sm disabled:opacity-50"
                  >
                    <UserPlus className="w-3.5 h-3.5" /> {lang === 'fr' ? 'Ajouter' : 'Add'}
                  </button>
                </div>
                <div className="gseo-scroll max-h-[340px] pr-1.5 space-y-2">
                  {team.map((m) => (
                    <div
                      key={m.id}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 dark:border-slate-800 p-3 text-xs bg-slate-50/50 dark:bg-slate-800/30"
                    >
                      <div>
                        <div className="font-bold text-slate-900 dark:text-white">{m.fullName}</div>
                        <div className="text-slate-500">
                          {m.email} · {lang === 'fr' ? 'Rôle :' : 'Role:'}{' '}
                          <span className="font-semibold text-indigo-600">{m.role}</span>
                          {typeof m.salaryMonthlyUsd === 'number' && m.salaryMonthlyUsd > 0 && (
                            <> · {lang === 'fr' ? 'Base' : 'Base'}: <b>${m.salaryMonthlyUsd}/mo</b></>
                          )}
                          {typeof m.commissionRatePct === 'number' && m.commissionRatePct > 0 && (
                            <> · {lang === 'fr' ? 'Commission' : 'Commission'}: <b>{m.commissionRatePct}%</b></>
                          )}
                          {m.payoutMethod && <> · {m.payoutMethod}</>}
                        </div>
                      </div>
                      <div className="flex items-center gap-3">
                        <div className="text-right">
                          <div className="text-[11px] font-bold text-emerald-700 dark:text-emerald-400">
                            {lang === 'fr' ? 'Versé :' : 'Paid:'} ${Number(m.totalPaidOutUsd || 0).toFixed(0)}
                          </div>
                          {m.lastPayoutAt && (
                            <div className="text-[10px] text-slate-400">
                              {new Date(m.lastPayoutAt).toLocaleDateString(lang === 'fr' ? 'fr-FR' : 'en-US')}
                            </div>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setPayoutMemberId(m.id);
                            setPayoutBase(String(m.salaryMonthlyUsd || 0));
                          }}
                          className="px-2.5 py-1 rounded-lg border border-indigo-200 dark:border-indigo-800 text-indigo-700 dark:text-indigo-300 font-semibold hover:bg-indigo-50 dark:hover:bg-indigo-950/40"
                        >
                          {lang === 'fr' ? 'Préparer paie' : 'Pay'}
                        </button>
                        {confirmDelete?.type === 'team' && confirmDelete.id === m.id ? (
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => executeDelete('team', m.id)}
                              className="px-2 py-1 rounded bg-rose-600 text-white text-[10px] font-bold"
                            >
                              {lang === 'fr' ? 'Confirmer' : 'Confirm'}
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDelete(null)}
                              className="px-2 py-1 rounded border border-slate-200 dark:border-slate-700 text-[10px]"
                            >
                              {lang === 'fr' ? 'Annuler' : 'Cancel'}
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDelete({ type: 'team', id: m.id })}
                            className="text-slate-400 hover:text-rose-600 p-1"
                            title={lang === 'fr' ? 'Retirer' : 'Remove'}
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Paie & Commissions équipe */}
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                      <Wallet className="w-4 h-4 text-emerald-600" />
                      <span>{lang === 'fr' ? `Paie & Commissions équipe (${payouts.length})` : `Team Payroll & Commissions (${payouts.length})`}</span>
                    </h3>
                    <p className="text-xs text-slate-500">
                      {lang === 'fr'
                        ? 'Programmez, suivez et validez les salaires et commissions de vos collaborateurs.'
                        : 'Schedule, track, and validate salaries and commissions for your team.'}
                    </p>
                  </div>
                </div>
                {team.length > 0 && (
                  <div className="grid md:grid-cols-6 gap-2 text-xs">
                    <select
                      value={payoutMemberId || team[0]?.id || ''}
                      onChange={(e) => {
                        const mid = e.target.value;
                        setPayoutMemberId(mid);
                        const found = team.find((t) => t.id === mid);
                        if (found?.salaryMonthlyUsd) setPayoutBase(String(found.salaryMonthlyUsd));
                      }}
                      className="rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent px-3 py-2"
                    >
                      {team.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.fullName}
                        </option>
                      ))}
                    </select>
                    <input
                      value={payoutPeriod}
                      onChange={(e) => setPayoutPeriod(e.target.value)}
                      placeholder="2026-12"
                      className="rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent px-3 py-2"
                    />
                    <input
                      type="number"
                      min="0"
                      value={payoutBase}
                      onChange={(e) => setPayoutBase(e.target.value)}
                      placeholder={lang === 'fr' ? 'Salaire ($)' : 'Salary ($)'}
                      className="rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent px-3 py-2"
                    />
                    <input
                      type="number"
                      min="0"
                      value={payoutCommission}
                      onChange={(e) => setPayoutCommission(e.target.value)}
                      placeholder={lang === 'fr' ? 'Commission ($)' : 'Commission ($)'}
                      className="rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent px-3 py-2"
                    />
                    <input
                      type="number"
                      min="0"
                      value={payoutBonus}
                      onChange={(e) => setPayoutBonus(e.target.value)}
                      placeholder={lang === 'fr' ? 'Prime ($)' : 'Bonus ($)'}
                      className="rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent px-3 py-2"
                    />
                    <button
                      type="button"
                      disabled={saving}
                      onClick={createTeamPayout}
                      className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white px-3 py-2 font-semibold shadow-sm disabled:opacity-50"
                    >
                      <Plus className="w-3.5 h-3.5" /> {lang === 'fr' ? 'Programmer paie' : 'Schedule payout'}
                    </button>
                  </div>
                )}
                {payouts.length === 0 ? (
                  <p className="text-xs text-slate-400 text-center py-4">
                    {lang === 'fr' ? 'Aucun versement enregistré pour le moment.' : 'No payroll entries recorded yet.'}
                  </p>
                ) : (
                  <div className="gseo-scroll max-h-[300px] pr-1.5 space-y-2">
                    {payouts.map((p) => (
                      <div
                        key={p.id}
                        className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 dark:border-slate-800 p-3 text-xs"
                      >
                        <div>
                          <div className="font-bold text-slate-900 dark:text-white">
                            {p.memberName} · <span className="text-indigo-600">{p.periodLabel}</span>
                          </div>
                          <div className="text-slate-500">
                            Base: ${p.baseAmountUsd} · Comm.: ${p.commissionAmountUsd} · Bonus: ${p.bonusAmountUsd} · {p.paymentMethod}
                          </div>
                        </div>
                        <div className="flex items-center gap-2.5">
                          <div className="text-right">
                            <div className="font-mono font-extrabold text-sm text-slate-900 dark:text-white">
                              ${p.totalAmountUsd}
                            </div>
                            <span
                              className={`text-[10px] font-bold uppercase ${
                                p.status === 'paid' ? 'text-emerald-600' : 'text-amber-600'
                              }`}
                            >
                              {p.status === 'paid' ? (lang === 'fr' ? 'Payé' : 'Paid') : (lang === 'fr' ? 'Programmé' : 'Scheduled')}
                            </span>
                          </div>
                          {p.status !== 'paid' && (
                            <button
                              type="button"
                              disabled={busyPayoutId === p.id}
                              onClick={() => markTeamPayoutPaid(p.id)}
                              className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold disabled:opacity-50"
                            >
                              {busyPayoutId === p.id ? '…' : lang === 'fr' ? 'Marquer payé' : 'Mark paid'}
                            </button>
                          )}
                          {confirmDelete?.type === 'payout' && confirmDelete.id === p.id ? (
                            <button
                              type="button"
                              onClick={() => executeDelete('payout', p.id)}
                              className="px-2 py-1 rounded bg-rose-600 text-white text-[10px] font-bold"
                            >
                              {lang === 'fr' ? 'Confirmer' : 'Confirm'}
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDelete({ type: 'payout', id: p.id })}
                              className="text-slate-400 hover:text-rose-600 p-1"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* =========================================================================
          VIEW B: DEDICATED INDIVIDUAL CLIENT WORKSPACE
          (When a specific client is selected: selectedClientId !== 'all')
         ========================================================================= */}
      {selectedClientId !== 'all' && activeClient && (
        <div className="space-y-5 animate-in fade-in duration-200">
          {/* CLIENT CONTEXT HERO CARD */}
          <div className="rounded-2xl border-2 border-indigo-500/40 dark:border-indigo-500/30 bg-white dark:bg-slate-900 p-5 shadow-sm space-y-4">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div className="space-y-1.5">
                <div className="flex items-center gap-2.5 flex-wrap">
                  <button
                    type="button"
                    onClick={() => setSelectedClientId('all')}
                    className="inline-flex items-center gap-1 text-xs font-bold text-slate-500 hover:text-indigo-600 mr-1"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" /> Tous les clients
                  </button>
                  <h3 className="text-xl font-black text-slate-900 dark:text-white">
                    {activeClient.clientName}
                  </h3>
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-xs font-bold ${
                      activeClient.status === 'active'
                        ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300 border border-emerald-200'
                        : 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300 border border-amber-200'
                    }`}
                  >
                    {activeClient.status === 'active' ? 'Client actif' : 'En pause'}
                  </span>
                  {activeClient.whiteLabelEnabled && (
                    <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800">
                      Marque blanche totale
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-3 text-xs text-slate-500 flex-wrap">
                  {activeClient.companyLegalName && (
                    <span><strong>Entité :</strong> {activeClient.companyLegalName}</span>
                  )}
                  <span><strong>E-mail :</strong> {activeClient.contactEmail}</span>
                  {activeClient.contactPhone && (
                    <span className="flex items-center gap-1">
                      <Phone className="w-3 h-3 text-emerald-600" /> {activeClient.contactPhone}
                    </span>
                  )}
                  {activeClient.city && (
                    <span><strong>Ville :</strong> {activeClient.city} ({activeClient.countryCode || 'BJ'})</span>
                  )}
                </div>
              </div>

              {/* Top Action Buttons for this client */}
              <div className="flex items-center gap-2 flex-wrap">
                {/* 🌟 HERO BUTTON: OPEN CLIENT PORTAL (GHOST VIEW) */}
                <button
                  type="button"
                  onClick={() => setGhostPortalClient(activeClient)}
                  className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-teal-600 to-indigo-600 hover:from-teal-700 hover:to-indigo-700 text-white px-4 py-2 min-h-[38px] text-xs font-bold shadow-md transition whitespace-nowrap shrink-0"
                >
                  <Eye className="w-4 h-4" />
                  <span>Ouvrir son tableau de bord unique</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleCopyClientPortalLink(activeClient)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2 min-h-[38px] text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-50 transition whitespace-nowrap shrink-0"
                >
                  <Copy className="w-3.5 h-3.5" />
                  <span>Copier lien accès client</span>
                </button>

                <button
                  type="button"
                  onClick={() => openEditClient(activeClient)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 min-h-[38px] text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-50 transition whitespace-nowrap shrink-0"
                >
                  <Palette className="w-3.5 h-3.5" />
                  <span>Modifier la fiche</span>
                </button>
              </div>
            </div>

            {/* Financial & Operational strip for this client */}
            {(() => {
              const p = computeClientMonthlyPrice(activeClient);
              return (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-3 border-t border-slate-100 dark:border-slate-800 text-xs">
                  <div className="bg-slate-50 dark:bg-slate-800/50 p-2.5 rounded-xl">
                    <span className="text-slate-500 block text-[11px]">Tarification client</span>
                    <strong className="font-mono text-sm text-slate-900 dark:text-white">
                      {p.priceFormatted}/mois
                    </strong>
                    <span className="block text-[10px] text-slate-400 mt-0.5">
                      {activeClient.pricingMode === 'custom_price' ? 'Prix fixe convenu' : `Majoration +${activeClient.markupPct ?? profile.defaultMarkupPct}%`}
                    </span>
                  </div>

                  <div className="bg-slate-50 dark:bg-slate-800/50 p-2.5 rounded-xl">
                    <span className="text-slate-500 block text-[11px]">Marge nette agence</span>
                    <strong className="font-mono text-sm text-emerald-600 dark:text-emerald-400">
                      +{p.marginFormatted}/mois
                    </strong>
                    <span className="block text-[10px] text-slate-400 mt-0.5">
                      Coût gros : {p.wholesaleFormatted}
                    </span>
                  </div>

                  <div className="bg-slate-50 dark:bg-slate-800/50 p-2.5 rounded-xl">
                    <span className="text-slate-500 block text-[11px]">Sites sous contrat</span>
                    <strong className="font-mono text-sm text-slate-900 dark:text-white">
                      {activeClientSites.length} / {activeClient.sitesQuota}
                    </strong>
                    <span className="block text-[10px] text-slate-400 mt-0.5">
                      Quota alloué au client
                    </span>
                  </div>

                  <div className="bg-slate-50 dark:bg-slate-800/50 p-2.5 rounded-xl">
                    <span className="text-slate-500 block text-[11px]">Consommation crédits</span>
                    <strong className="font-mono text-sm text-indigo-600 dark:text-indigo-400">
                      {activeClient.creditsUsed} / {activeClient.creditsQuota} cr.
                    </strong>
                    <span className="block text-[10px] text-slate-400 mt-0.5">
                      Audits & IA du mois
                    </span>
                  </div>
                </div>
              );
            })()}
          </div>

          {/* DEDICATED CLIENT SUB-TABS */}
          <div className="flex items-center gap-2 overflow-x-auto pb-1">
            {CLIENT_TABS.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setClientCockpitTab(t.id)}
                className={`inline-flex items-center gap-2 whitespace-nowrap px-3.5 py-2 min-h-[38px] rounded-xl text-xs font-semibold border transition ${
                  clientCockpitTab === t.id
                    ? 'bg-indigo-600 text-white border-indigo-600 shadow-sm'
                    : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:border-indigo-300'
                }`}
              >
                {t.icon}
                <span>{t.label}</span>
                {typeof t.count === 'number' && (
                  <span
                    className={`px-1.5 py-0.2 rounded-md text-[10px] font-bold ${
                      clientCockpitTab === t.id
                        ? 'bg-white/20 text-white'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    {t.count}
                  </span>
                )}
              </button>
            ))}
          </div>

          {/* SUB-PANEL 1: SITES DU CLIENT & GESTION DES SITES */}
          {clientCockpitTab === 'sites' && (
            <div className="space-y-4">
              {/* Client assigned sites list */}
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                      Sites gérés pour {activeClient.clientName} ({activeClientSites.length})
                    </h4>
                    <p className="text-xs text-slate-500">
                      Scores en temps réel, vitesse de chargement, pages indexées et lancement d’audits express.
                    </p>
                  </div>
                </div>

                {activeClientSites.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 p-8 text-center text-xs text-slate-500 space-y-2">
                    <Globe className="w-8 h-8 mx-auto text-slate-400" />
                    <p className="font-semibold text-slate-800 dark:text-slate-200">
                      Aucun site n’est actuellement assigné à ce client.
                    </p>
                    <p>
                      Cochez un ou plusieurs sites ci-dessous pour les rattacher instantanément à son espace.
                    </p>
                  </div>
                ) : (
                  <div className="grid md:grid-cols-2 gap-4">
                    {activeClientSites.map((s) => (
                      <div
                        key={s.id}
                        className="rounded-2xl border border-slate-200 dark:border-slate-800 p-4 space-y-3 bg-slate-50/40 dark:bg-slate-800/30"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="font-extrabold text-sm text-slate-900 dark:text-white">
                              {s.siteName}
                            </div>
                            <a
                              href={s.siteUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="text-xs text-indigo-600 dark:text-indigo-400 hover:underline inline-flex items-center gap-1 font-mono mt-0.5"
                            >
                              {s.siteUrl} <ExternalLink className="w-3 h-3" />
                            </a>
                          </div>
                          <div className="text-right">
                            <span
                              className={`px-2.5 py-1 rounded-xl text-xs font-black tabular-nums ${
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
                        </div>

                        {/* Real Metrics Strip */}
                        <div className="grid grid-cols-4 gap-2 text-center text-[11px] bg-white dark:bg-slate-900 p-2.5 rounded-xl border border-slate-200/70 dark:border-slate-800">
                          <div>
                            <span className="text-slate-400 block text-[10px]">Vitesse</span>
                            <strong className="font-mono tabular-nums text-slate-800 dark:text-slate-200">
                              {(s.loadSpeedMs / 1000).toFixed(1)}s
                            </strong>
                          </div>
                          <div>
                            <span className="text-slate-400 block text-[10px]">Visiteurs/m</span>
                            <strong className="font-mono tabular-nums text-slate-800 dark:text-slate-200">
                              {s.monthlyVisitors.toLocaleString(lang === 'fr' ? 'fr-FR' : 'en-US')}
                            </strong>
                          </div>
                          <div>
                            <span className="text-slate-400 block text-[10px]">Indexées</span>
                            <strong className="font-mono tabular-nums text-slate-800 dark:text-slate-200">
                              {s.indexedPages}
                            </strong>
                          </div>
                          <div>
                            <span className="text-slate-400 block text-[10px]">Bloquants</span>
                            <strong
                              className={`font-mono tabular-nums ${
                                s.criticalIssuesCount > 0 ? 'text-rose-600 font-bold' : 'text-emerald-600'
                              }`}
                            >
                              {s.criticalIssuesCount}
                            </strong>
                          </div>
                        </div>

                        {/* Actions for this site */}
                        <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-200/70 dark:border-slate-800">
                          <button
                            type="button"
                            disabled={runningAuditSiteId === s.id}
                            onClick={() => handleRunExpressAudit(s.id)}
                            className="inline-flex items-center gap-1.5 text-xs font-bold text-indigo-600 hover:text-indigo-700 dark:text-indigo-400 disabled:opacity-50"
                          >
                            <RefreshCw className={`w-3.5 h-3.5 ${runningAuditSiteId === s.id ? 'animate-spin' : ''}`} />
                            <span>{runningAuditSiteId === s.id ? 'Audit en cours…' : 'Lancer un audit express'}</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => handleToggleSiteAssignment(s.id)}
                            className="text-xs text-rose-600 hover:underline"
                          >
                            Dissocier ce site
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Quick Site Associator / Reassigner */}
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <h4 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                      <Layers className="w-4 h-4 text-indigo-600" />
                      <span>Rattachement rapide des sites de l'agence à ce client</span>
                    </h4>
                    <p className="text-xs text-slate-500">
                      Cochez ou décochez les sites de votre inventaire à associer à {activeClient.clientName}. La mise à jour est immédiate.
                    </p>
                  </div>
                </div>

                <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2.5 pt-1">
                  {sites.map((s) => {
                    const isAssigned = (activeClient.assignedSiteIds || []).includes(s.id);
                    return (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => handleToggleSiteAssignment(s.id)}
                        className={`text-left p-3 rounded-xl border text-xs transition flex items-center justify-between gap-2 ${
                          isAssigned
                            ? 'bg-indigo-50/80 dark:bg-indigo-950/40 border-indigo-500 text-slate-900 dark:text-white font-semibold'
                            : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/50 text-slate-600 dark:text-slate-400'
                        }`}
                      >
                        <div className="truncate">
                          <div className="font-bold truncate">{s.siteName}</div>
                          <div className="text-[11px] text-slate-400 font-mono truncate">{s.normalizedDomain}</div>
                        </div>
                        <div
                          className={`w-5 h-5 rounded-md flex items-center justify-center shrink-0 border transition ${
                            isAssigned
                              ? 'bg-indigo-600 border-indigo-600 text-white'
                              : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800'
                          }`}
                        >
                          {isAssigned && <Check className="w-3.5 h-3.5" />}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* SUB-PANEL 2: MOTS-CLÉS DE CE CLIENT */}
          {clientCockpitTab === 'keywords' && (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                    Mots-clés & Visibilité des sites de {activeClient.clientName} ({activeClientKeywords.length})
                  </h4>
                  <p className="text-xs text-slate-500">
                    Positions réelles observées sur les moteurs pour les domaines assignés à ce client.
                  </p>
                </div>
              </div>

              {activeClientKeywords.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 p-8 text-center text-xs text-slate-500 space-y-1">
                  <Sparkles className="w-6 h-6 mx-auto text-slate-400" />
                  <p className="font-medium text-slate-800 dark:text-slate-200">
                    Aucun mot-clé rattaché aux sites de ce client.
                  </p>
                  <p>
                    Ajoutez des mots-clés dans la vue Mots-clés pour les sites de ce client ({activeClientSites.map((s) => s.siteName).join(', ') || 'aucun site assigné'}).
                  </p>
                </div>
              ) : (
                <div className="overflow-x-auto gseo-scroll max-h-[460px]">
                  <table className="w-full text-left text-xs">
                    <thead className="sticky top-0 bg-slate-50 dark:bg-slate-800 text-slate-500 border-b border-slate-100 dark:border-slate-800">
                      <tr>
                        <th className="py-2.5 px-3 font-medium">Mot-clé / Terme</th>
                        <th className="py-2.5 px-3 font-medium text-right">Position Google</th>
                        <th className="py-2.5 px-3 font-medium text-right">Volume de recherche</th>
                        <th className="py-2.5 px-3 font-medium text-right">Difficulté</th>
                        <th className="py-2.5 px-3 font-medium text-right">Intention</th>
                        <th className="py-2.5 px-3 font-medium text-right">Statut visibilité</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {activeClientKeywords.map((kw) => (
                        <tr key={kw.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                          <td className="py-2.5 px-3 font-semibold text-slate-900 dark:text-white">
                            {kw.term}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono font-bold">
                            {kw.positionObserved ? (
                              <span
                                className={`px-2 py-0.5 rounded-full text-[11px] ${
                                  kw.positionObserved <= 3
                                    ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                                    : kw.positionObserved <= 10
                                    ? 'bg-indigo-100 text-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-300'
                                    : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                                }`}
                              >
                                #{kw.positionObserved}
                              </span>
                            ) : (
                              '—'
                            )}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                            {kw.volumeEst > 0 ? kw.volumeEst.toLocaleString(lang === 'fr' ? 'fr-FR' : 'en-US') : '—'}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                            {kw.difficulty > 0 ? `${kw.difficulty}/100` : '—'}
                          </td>
                          <td className="py-2.5 px-3 text-right capitalize text-slate-500">
                            {kw.intent}
                          </td>
                          <td className="py-2.5 px-3 text-right">
                            <span className="text-[11px] font-semibold text-emerald-600">
                              {kw.positionObserved && kw.positionObserved <= 10 ? 'Première page' : 'En progression'}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {/* SUB-PANEL 3: AUDITS & OPPORTUNITÉS D'UPSELL POUR L'AGENCE */}
          {clientCockpitTab === 'audits' && (
            <div className="space-y-4">
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h4 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                      <Zap className="w-4 h-4 text-amber-500" />
                      <span>Opportunités de prestations & upsell pour {activeClient.clientName}</span>
                    </h4>
                    <p className="text-xs text-slate-500">
                      Transformez les anomalies techniques détectées sur les sites de votre client en devis rentables pour votre agence.
                    </p>
                  </div>
                </div>

                {activeClientAudits.length === 0 ? (
                  <p className="text-xs text-slate-500 py-4 text-center">
                    Aucun audit récent enregistré pour les sites de ce client. Lancez un audit express depuis l'onglet « Sites ».
                  </p>
                ) : (
                  <div className="space-y-3">
                    {activeClientAudits.flatMap((audit) =>
                      (audit.issues || []).map((issue, idx) => (
                        <div
                          key={`${audit.id}_${idx}`}
                          className="rounded-xl border border-slate-200 dark:border-slate-800 p-3.5 bg-slate-50/50 dark:bg-slate-800/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                        >
                          <div className="space-y-1">
                            <div className="flex items-center gap-2">
                              <span
                                className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                  issue.severity === 'critical'
                                    ? 'bg-rose-100 text-rose-700'
                                    : 'bg-amber-100 text-amber-700'
                                }`}
                              >
                                {issue.severity === 'critical' ? 'Critique' : 'Recommandation'}
                              </span>
                              <span className="font-bold text-slate-900 dark:text-white">{issue.title}</span>
                            </div>
                            <p className="text-slate-500 text-[11px]">{issue.recommendation || issue.evidence || issue.consequence}</p>
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            <button
                              type="button"
                              onClick={() => handleCreateUpsellQuote(issue.title, 250)}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-xs shadow-sm whitespace-nowrap"
                            >
                              <FilePlus2 className="w-3.5 h-3.5" />
                              <span>Devis d'intervention (+{formatMoneyFromEur(250, fallbackCurrency, lang)})</span>
                            </button>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* SUB-PANEL 4: FACTURES & DEVIS DÉDIÉS AU CLIENT */}
          {clientCockpitTab === 'billing' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                  Devis & Factures de {activeClient.clientName}
                </h4>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setDocClientId(activeClient.id);
                      setDocClauses(profile.legalClauses || '');
                      setDocMode('quote');
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 text-white px-3 py-1.5 text-xs font-semibold"
                  >
                    <FilePlus2 className="w-3.5 h-3.5" /> Nouveau devis
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setDocClientId(activeClient.id);
                      setDocClauses(profile.legalClauses || '');
                      setDocMode('invoice');
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-teal-600 text-white px-3 py-1.5 text-xs font-semibold"
                  >
                    <FileCheck2 className="w-3.5 h-3.5" /> Nouvelle facture
                  </button>
                </div>
              </div>

              <div className="grid lg:grid-cols-2 gap-4">
                {/* Client Quotes */}
                <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
                  <h5 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-3">
                    Devis émis pour ce client ({activeClientQuotes.length})
                  </h5>
                  {activeClientQuotes.length === 0 ? (
                    <p className="text-xs text-slate-500 py-6 text-center">Aucun devis pour le moment.</p>
                  ) : (
                    <div className="space-y-2.5">
                      {activeClientQuotes.map((q) => (
                        <div key={q.id} className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 space-y-2">
                          <div className="flex items-center justify-between gap-2">
                            <div>
                              <div className="font-bold text-xs text-slate-900 dark:text-white">{q.number}</div>
                              <div className="text-[11px] text-slate-500">
                                Valide jusqu’au {q.validUntil} · Marge : +{formatDirectMoney(q.estimatedMargin, q.currency || fallbackCurrency, lang)}
                              </div>
                            </div>
                            <div className="text-right">
                              <div className="font-mono font-extrabold text-sm">{formatDirectMoney(q.total, q.currency || fallbackCurrency, lang)}</div>
                              <span className="text-[10px] font-bold uppercase text-indigo-600">{q.status}</span>
                            </div>
                          </div>
                          <div className="flex items-center gap-2 pt-1 border-t border-slate-100 dark:border-slate-800">
                            <button
                              type="button"
                              onClick={() => setPreviewDoc({ kind: 'Devis', doc: q })}
                              className="text-[11px] font-semibold text-slate-600 dark:text-slate-300 hover:underline inline-flex items-center gap-1"
                            >
                              <Printer className="w-3 h-3" /> Imprimer / PDF
                            </button>
                            {q.status !== 'converted' && (
                              <button
                                type="button"
                                onClick={() => convertQuote(q.id)}
                                className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 hover:underline"
                              >
                                → Convertir en facture
                              </button>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Client Invoices */}
                <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
                  <h5 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-3">
                    Factures émises pour ce client ({activeClientInvoices.length})
                  </h5>
                  {activeClientInvoices.length === 0 ? (
                    <p className="text-xs text-slate-500 py-6 text-center">Aucune facture pour le moment.</p>
                  ) : (
                    <div className="space-y-2.5">
                      {activeClientInvoices.map((inv) => (
                        <div key={inv.id} className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 space-y-2">
                          <div className="flex items-center justify-between gap-2">
                            <div>
                              <div className="font-bold text-xs text-slate-900 dark:text-white">{inv.number}</div>
                              <div className="text-[11px] text-slate-500">
                                Échéance : {inv.dueDate} · Marge : +{formatDirectMoney(inv.estimatedMargin, inv.currency || fallbackCurrency, lang)}
                              </div>
                            </div>
                            <div className="text-right">
                              <div className="font-mono font-extrabold text-sm">{formatDirectMoney(inv.total, inv.currency || fallbackCurrency, lang)}</div>
                              <span
                                className={`text-[10px] font-bold uppercase ${
                                  inv.status === 'paid' ? 'text-emerald-600' : 'text-amber-600'
                                }`}
                              >
                                {inv.status}
                              </span>
                            </div>
                          </div>
                          <div className="flex items-center gap-2 pt-1 border-t border-slate-100 dark:border-slate-800">
                            <button
                              type="button"
                              onClick={() => setPreviewDoc({ kind: 'Facture', doc: inv })}
                              className="text-[11px] font-semibold text-slate-600 dark:text-slate-300 hover:underline inline-flex items-center gap-1"
                            >
                              <Printer className="w-3 h-3" /> Imprimer / PDF
                            </button>
                            {inv.status !== 'paid' && (
                              <button
                                type="button"
                                disabled={busyInvoiceId === inv.id}
                                onClick={async () => {
                                  setBusyInvoiceId(inv.id);
                                  try {
                                    await api.updateAgencyInvoice(inv.id, { status: 'paid' });
                                    onNotify(`Facture ${inv.number} marquée payée.`);
                                    onRefresh();
                                  } catch (err) {
                                    onNotify(err instanceof Error ? err.message : 'Erreur', true);
                                  } finally {
                                    setBusyInvoiceId(null);
                                  }
                                }}
                                className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 hover:underline inline-flex items-center gap-1 disabled:opacity-50"
                              >
                                <CheckCircle2 className="w-3 h-3" />
                                {busyInvoiceId === inv.id ? 'Validation…' : 'Marquer payée'}
                              </button>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* SUB-PANEL 5: ÉQUIPE ASSIGNÉE & NOTES INTERNES CONFIDENTIELLES */}
          {clientCockpitTab === 'team_notes' && (
            <div className="grid md:grid-cols-2 gap-4">
              {/* Confidential notes */}
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                    <Lock className="w-4 h-4 text-amber-500" />
                    <span>Notes internes agence (confidentielles)</span>
                  </h4>
                  <span className="text-[10px] font-bold text-amber-700 bg-amber-50 dark:bg-amber-950/40 px-2 py-0.5 rounded-full">
                    Strictement privé
                  </span>
                </div>
                <p className="text-xs text-slate-500">
                  Ces notes ne sont <strong>jamais visibles</strong> par le client dans son tableau de bord unique ni dans ses rapports PDF.
                </p>
                <textarea
                  rows={6}
                  value={clientNotesDraft}
                  onChange={(e) => setClientNotesDraft(e.target.value)}
                  placeholder="Notes stratégiques, historique des échanges, objections du client, objectifs de marge..."
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 p-3 text-xs leading-relaxed"
                />
                <div className="flex justify-end">
                  <button
                    type="button"
                    disabled={savingNotes}
                    onClick={handleSaveClientNotes}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-2 text-xs font-bold disabled:opacity-50 shadow-sm"
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>{savingNotes ? 'Enregistrement…' : 'Enregistrer les notes'}</span>
                  </button>
                </div>
              </div>

              {/* Assigned Team Lead */}
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
                <h4 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                  <UserCheck className="w-4 h-4 text-teal-600" />
                  <span>Consultants et équipe affectée à ce client</span>
                </h4>
                <p className="text-xs text-slate-500">
                  Membres de votre agence autorisés à suivre ce compte et répondre aux demandes du client.
                </p>
                <div className="space-y-2 pt-1">
                  {team.length === 0 ? (
                    <p className="text-xs text-slate-400 py-4 text-center">
                      Aucun collaborateur créé dans l'équipe pour le moment.
                    </p>
                  ) : (
                    team.map((m) => (
                      <div
                        key={m.id}
                        className="flex items-center justify-between p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 text-xs bg-slate-50/50 dark:bg-slate-800/20"
                      >
                        <div>
                          <div className="font-bold text-slate-900 dark:text-white">{m.fullName}</div>
                          <div className="text-[11px] text-slate-500">{m.email} · {m.role}</div>
                        </div>
                        <span className="text-[10px] font-bold text-teal-700 dark:text-teal-400 bg-teal-50 dark:bg-teal-950/40 px-2 py-0.5 rounded-md">
                          Affecté au compte
                        </span>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* =========================================================================
          🌟 3. MODE MIROIR / TABLEAU DE BORD UNIQUE DU CLIENT (PORTAIL CLIENT BLANC)
          Rendered when ghostPortalClient is active
         ========================================================================= */}
      {ghostPortalClient && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-md flex items-center justify-center p-2 sm:p-4 animate-in fade-in">
          <div className="w-full max-w-5xl rounded-3xl bg-white text-slate-900 p-6 sm:p-8 space-y-6 max-h-[92vh] overflow-y-auto gseo-scroll shadow-2xl border border-slate-200">
            {/* White-label portal top bar */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-200">
              <div className="flex items-center gap-3">
                {profile.logoLightUrl ? (
                  <img
                    src={profile.logoLightUrl}
                    alt={profile.agencyName}
                    className="h-10 w-10 rounded-xl object-contain bg-slate-50 border p-1"
                  />
                ) : (
                  <div
                    className="h-10 w-10 rounded-xl flex items-center justify-center text-white font-black text-lg"
                    style={{ backgroundColor: profile.primaryColor || '#4f46e5' }}
                  >
                    {(profile.agencyName || 'A').slice(0, 1).toUpperCase()}
                  </div>
                )}
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-black text-sm uppercase tracking-wider" style={{ color: profile.primaryColor || '#4f46e5' }}>
                      {profile.agencyName}
                    </span>
                    <span className="text-[10px] font-bold bg-slate-100 text-slate-700 px-2 py-0.5 rounded-full font-mono max-w-[320px] truncate">
                      {buildClientPortalUrl(ghostPortalClient)}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500">
                    Portail Client Sécurisé Marque Blanche · Mode Miroir Actif
                  </p>
                </div>
              </div>

              {/* Action buttons */}
              <div className="flex items-center gap-2 print:hidden">
                <a
                  href={buildClientPortalUrl(ghostPortalClient)}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-indigo-200 bg-indigo-50 hover:bg-indigo-100 text-xs font-semibold text-indigo-700"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>Ouvrir le portail</span>
                </a>
                <button
                  type="button"
                  onClick={() => handleCopyClientPortalLink(ghostPortalClient)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-300 hover:bg-slate-50 text-xs font-semibold text-slate-700"
                >
                  <Share2 className="w-3.5 h-3.5 text-indigo-600" />
                  <span>Partager l'accès client</span>
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-900 text-white text-xs font-bold hover:bg-slate-800"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Imprimer / Exporter PDF</span>
                </button>
                <button
                  type="button"
                  onClick={() => setGhostPortalClient(null)}
                  className="p-1.5 rounded-xl border border-slate-200 hover:bg-slate-100 text-slate-500"
                  title="Fermer le mode miroir"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Client Welcome Hero */}
            <div className="rounded-2xl bg-gradient-to-r from-slate-50 via-indigo-50/30 to-teal-50/40 p-6 border border-slate-200/80 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-2xl font-black text-slate-900 tracking-tight">
                  Bonjour {ghostPortalClient.clientName} 👋
                </h2>
                <span className="px-3 py-1 rounded-full text-xs font-bold bg-emerald-100 text-emerald-800">
                  Suivi de Visibilité Actif
                </span>
              </div>
              <p className="text-xs text-slate-600 max-w-2xl leading-relaxed">
                Retrouvez l’état en direct de vos sites web, le positionnement de vos mots-clés stratégiques et les actions menées par votre agence <strong>{profile.agencyName}</strong> pour développer votre clientèle.
              </p>
            </div>

            {/* Client Real KPI Strip */}
            {(() => {
              const clientSites = sites.filter((s) => (ghostPortalClient.assignedSiteIds || []).includes(s.id));
              const clientKws = keywords.filter((k) => (ghostPortalClient.assignedSiteIds || []).includes(k.siteId));
              const avgScore = clientSites.length > 0
                ? Math.round(clientSites.reduce((acc, s) => acc + s.seoScore, 0) / clientSites.length)
                : null;
              const totalVisitors = clientSites.reduce((acc, s) => acc + s.monthlyVisitors, 0);
              const totalIndexed = clientSites.reduce((acc, s) => acc + s.indexedPages, 0);
              const top10Kws = clientKws.filter((k) => k.positionObserved && k.positionObserved <= 10).length;

              return (
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
                  <div className="rounded-2xl border border-slate-200 bg-slate-50/50 p-4 space-y-1">
                    <span className="text-xs text-slate-500 block">Score de Santé SEO</span>
                    <div className="text-2xl font-black font-mono text-emerald-600">
                      {avgScore !== null ? `${avgScore}/100` : '—'}
                    </div>
                    <span className="text-[11px] text-slate-400">
                      {avgScore !== null ? 'Moyenne des sites suivis' : 'Aucun site assigné'}
                    </span>
                  </div>
                  <div className="rounded-2xl border border-slate-200 bg-slate-50/50 p-4 space-y-1">
                    <span className="text-xs text-slate-500 block">Visiteurs mensuels</span>
                    <div className="text-2xl font-black font-mono text-slate-900">
                      {totalVisitors.toLocaleString(lang === 'fr' ? 'fr-FR' : 'en-US')}
                    </div>
                    <span className="text-[11px] text-slate-400">Audience organique</span>
                  </div>
                  <div className="rounded-2xl border border-slate-200 bg-slate-50/50 p-4 space-y-1">
                    <span className="text-xs text-slate-500 block">Mots-clés en 1ère page</span>
                    <div className="text-2xl font-black font-mono text-indigo-600">{top10Kws}</div>
                    <span className="text-[11px] text-slate-400">Top 10 sur Google</span>
                  </div>
                  <div className="rounded-2xl border border-slate-200 bg-slate-50/50 p-4 space-y-1">
                    <span className="text-xs text-slate-500 block">Pages indexées</span>
                    <div className="text-2xl font-black font-mono text-slate-900">{totalIndexed}</div>
                    <span className="text-[11px] text-slate-400">Visibles sur Google</span>
                  </div>
                </div>
              );
            })()}

            {/* Sites of the Client */}
            <div className="space-y-3">
              <h3 className="text-sm font-bold text-slate-900 uppercase tracking-wider">
                Vos Sites Web Sous Gestion
              </h3>
              <div className="grid md:grid-cols-2 gap-3.5">
                {sites
                  .filter((s) => (ghostPortalClient.assignedSiteIds || []).includes(s.id))
                  .map((s) => (
                    <div key={s.id} className="rounded-2xl border border-slate-200 p-4 space-y-2 bg-slate-50/30">
                      <div className="flex items-start justify-between">
                        <div>
                          <div className="font-extrabold text-sm text-slate-900">{s.siteName}</div>
                          <div className="text-xs text-indigo-600 font-mono">{s.siteUrl}</div>
                        </div>
                        <span className="px-2.5 py-1 rounded-xl text-xs font-black bg-emerald-100 text-emerald-800 font-mono">
                          {s.seoScore}/100
                        </span>
                      </div>
                      <div className="grid grid-cols-3 gap-2 text-[11px] pt-1">
                        <div><span className="text-slate-400 block">Vitesse mobile</span><strong>{(s.loadSpeedMs / 1000).toFixed(1)}s</strong></div>
                        <div><span className="text-slate-400 block">Pages actives</span><strong>{s.indexedPages}</strong></div>
                        <div><span className="text-slate-400 block">Indexation</span><strong className="text-emerald-600">Conforme</strong></div>
                      </div>
                    </div>
                  ))}
              </div>
            </div>

            {/* Top Keywords for the client */}
            <div className="space-y-3">
              <h3 className="text-sm font-bold text-slate-900 uppercase tracking-wider">
                Vos Principales Positions sur Google
              </h3>
              <div className="overflow-x-auto rounded-xl border border-slate-200">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
                    <tr>
                      <th className="py-2.5 px-3 font-semibold">Requête recherchée</th>
                      <th className="py-2.5 px-3 font-semibold text-right">Position</th>
                      <th className="py-2.5 px-3 font-semibold text-right">Recherches / mois</th>
                      <th className="py-2.5 px-3 font-semibold text-right">Intention</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {keywords
                      .filter((k) => (ghostPortalClient.assignedSiteIds || []).includes(k.siteId))
                      .slice(0, 5)
                      .map((kw) => (
                        <tr key={kw.id}>
                          <td className="py-2.5 px-3 font-semibold text-slate-900">{kw.term}</td>
                          <td className="py-2.5 px-3 text-right font-mono font-bold text-indigo-700">
                            #{kw.positionObserved ?? '—'}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono">
                            {kw.volumeEst > 0 ? kw.volumeEst.toLocaleString(lang === 'fr' ? 'fr-FR' : 'en-US') : '—'}
                          </td>
                          <td className="py-2.5 px-3 text-right capitalize text-slate-500">{kw.intent}</td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* White-label Agency Contact & Footer Note */}
            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
              <div>
                <span className="font-bold text-slate-900 block">Votre agence conseil : {profile.agencyName}</span>
                <span className="text-slate-500">
                  {profile.legalName} · {profile.contactEmail} {profile.phone ? `· ${profile.phone}` : ''}
                </span>
                <p className="text-[11px] text-slate-400 mt-1 italic">{profile.reportFooterNote}</p>
              </div>
              <button
                type="button"
                onClick={() => setGhostPortalClient(null)}
                className="px-4 py-2 rounded-xl bg-slate-200 hover:bg-slate-300 text-slate-800 font-bold self-start sm:self-center"
              >
                Fermer l'aperçu client
              </button>
            </div>
          </div>
        </div>
      )}

      {/* =========================================================================
          4. MODAL: CLIENT CREATE / EDIT
         ========================================================================= */}
      {clientModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in">
          <div className="w-full max-w-2xl rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4 max-h-[90vh] overflow-y-auto gseo-scroll">
            <div className="flex items-center justify-between border-b pb-3 border-slate-100 dark:border-slate-800">
              <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
                {editingClientId ? 'Modifier la fiche client' : 'Nouveau client agence'}
              </h3>
              <button
                type="button"
                onClick={() => setClientModalOpen(false)}
                className="text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid sm:grid-cols-2 gap-3 text-xs">
              <label className="space-y-1">
                <span className="font-semibold text-slate-700 dark:text-slate-300">Nom commercial du client</span>
                <input
                  value={clientDraft.clientName || ''}
                  onChange={(e) => setClientDraft({ ...clientDraft, clientName: e.target.value })}
                  placeholder="Nom commercial du client"
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-2 bg-transparent"
                />
              </label>
              <label className="space-y-1">
                <span className="font-semibold text-slate-700 dark:text-slate-300">Raison sociale légale</span>
                <input
                  value={clientDraft.companyLegalName || ''}
                  onChange={(e) => setClientDraft({ ...clientDraft, companyLegalName: e.target.value })}
                  placeholder="Raison sociale légale"
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-2 bg-transparent"
                />
              </label>
              <label className="space-y-1">
                <span className="font-semibold text-slate-700 dark:text-slate-300">Email de contact</span>
                <input
                  value={clientDraft.contactEmail || ''}
                  onChange={(e) => setClientDraft({ ...clientDraft, contactEmail: e.target.value })}
                  placeholder="direction@client.com"
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-2 bg-transparent"
                />
              </label>
              <label className="space-y-1">
                <span className="font-semibold text-slate-700 dark:text-slate-300">Téléphone / WhatsApp</span>
                <input
                  value={clientDraft.contactPhone || ''}
                  onChange={(e) => setClientDraft({ ...clientDraft, contactPhone: e.target.value })}
                  placeholder="+229 97 00 11 22"
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-2 bg-transparent"
                />
              </label>
              <label className="space-y-1">
                <span className="font-semibold text-slate-700 dark:text-slate-300">Ville</span>
                <input
                  value={clientDraft.city || ''}
                  onChange={(e) => setClientDraft({ ...clientDraft, city: e.target.value })}
                  placeholder="Cotonou"
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-2 bg-transparent"
                />
              </label>
              <label className="space-y-1">
                <span className="font-semibold text-slate-700 dark:text-slate-300">Statut du compte</span>
                <select
                  value={clientDraft.status || 'active'}
                  onChange={(e) => setClientDraft({ ...clientDraft, status: e.target.value as 'active' | 'paused' })}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-2 bg-transparent"
                >
                  <option value="active">Actif</option>
                  <option value="paused">En pause</option>
                </select>
              </label>

              {/* Pricing section */}
              <label className="space-y-1">
                <span className="font-semibold text-slate-700 dark:text-slate-300">Mode de tarification</span>
                <select
                  value={clientDraft.pricingMode || 'markup_pct'}
                  onChange={(e) =>
                    setClientDraft({ ...clientDraft, pricingMode: e.target.value as 'markup_pct' | 'custom_price' })
                  }
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-2 bg-transparent"
                >
                  <option value="markup_pct">Majoration % sur coût de gros</option>
                  <option value="custom_price">Prix mensuel fixe négocié</option>
                </select>
              </label>
              <label className="space-y-1">
                <span className="font-semibold text-slate-700 dark:text-slate-300">
                  Coût de gros mensuel base (EUR → converti en {clientDraft.currency || fallbackCurrency})
                </span>
                <input
                  type="number"
                  value={clientDraft.baseWholesaleEur ?? 120}
                  onChange={(e) => setClientDraft({ ...clientDraft, baseWholesaleEur: Number(e.target.value) })}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-2 bg-transparent font-mono"
                />
              </label>

              {clientDraft.pricingMode === 'custom_price' ? (
                <label className="space-y-1">
                  <span className="font-semibold text-slate-700 dark:text-slate-300">Prix mensuel facturé au client</span>
                  <input
                    type="number"
                    value={clientDraft.customMonthlyPriceEur ?? 199}
                    onChange={(e) =>
                      setClientDraft({ ...clientDraft, customMonthlyPriceEur: Number(e.target.value) })
                    }
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-2 bg-transparent font-mono font-bold text-indigo-600"
                  />
                </label>
              ) : (
                <label className="space-y-1">
                  <span className="font-semibold text-slate-700 dark:text-slate-300">Marge agence (%)</span>
                  <input
                    type="number"
                    value={clientDraft.markupPct ?? 35}
                    onChange={(e) => setClientDraft({ ...clientDraft, markupPct: Number(e.target.value) })}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-2 bg-transparent font-mono"
                  />
                </label>
              )}

              <label className="space-y-1">
                <span className="font-semibold text-slate-700 dark:text-slate-300">Quota de sites autorisés</span>
                <input
                  type="number"
                  value={clientDraft.sitesQuota ?? 3}
                  onChange={(e) => setClientDraft({ ...clientDraft, sitesQuota: Number(e.target.value) })}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-2 bg-transparent font-mono"
                />
              </label>

              <label className="space-y-1">
                <span className="font-semibold text-slate-700 dark:text-slate-300">Quota de crédits IA / mois</span>
                <input
                  type="number"
                  value={clientDraft.creditsQuota ?? 250}
                  onChange={(e) => setClientDraft({ ...clientDraft, creditsQuota: Number(e.target.value) })}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-2 bg-transparent font-mono"
                />
              </label>

              <label className="flex items-center gap-2 pt-5 sm:col-span-2">
                <input
                  type="checkbox"
                  checked={Boolean(clientDraft.whiteLabelEnabled)}
                  onChange={(e) => setClientDraft({ ...clientDraft, whiteLabelEnabled: e.target.checked })}
                  className="rounded border-slate-300 text-indigo-600 h-4 w-4"
                />
                <span className="font-semibold text-slate-800 dark:text-slate-200">
                  Activer la marque blanche totale pour ce client (votre logo et domaine uniquement)
                </span>
              </label>
            </div>

            {/* Sites assignment selector */}
            <div className="space-y-1.5 text-xs pt-2 border-t border-slate-100 dark:border-slate-800">
              <div className="font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                <Globe className="w-3.5 h-3.5 text-indigo-500" />
                <span>Sites assignés à ce client ({clientDraft.assignedSiteIds?.length || 0})</span>
              </div>
              <div className="flex flex-wrap gap-2 pt-1">
                {sites.map((s) => {
                  const selected = (clientDraft.assignedSiteIds || []).includes(s.id);
                  return (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => {
                        const cur = clientDraft.assignedSiteIds || [];
                        setClientDraft({
                          ...clientDraft,
                          assignedSiteIds: selected ? cur.filter((id) => id !== s.id) : [...cur, s.id],
                        });
                      }}
                      className={`px-3 py-1.5 rounded-xl border text-xs font-semibold transition ${
                        selected
                          ? 'bg-indigo-600 text-white border-indigo-600 shadow-sm'
                          : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50'
                      }`}
                    >
                      {s.siteName}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Confidential Notes */}
            <div className="space-y-1.5 text-xs pt-2">
              <span className="font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                <Lock className="w-3.5 h-3.5 text-amber-500" />
                <span>Notes confidentielles de l’agence</span>
              </span>
              <textarea
                rows={2}
                value={clientDraft.notes || ''}
                onChange={(e) => setClientDraft({ ...clientDraft, notes: e.target.value })}
                placeholder="Notes internes privées sur ce client..."
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent px-3 py-2"
              />
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setClientModalOpen(false)}
                className="rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2 text-xs font-semibold hover:bg-slate-50"
              >
                Annuler
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={saveClient}
                className="rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white px-5 py-2 text-xs font-bold disabled:opacity-50 shadow-sm"
              >
                {saving ? 'Enregistrement…' : 'Enregistrer'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* =========================================================================
          5. MODAL: QUOTE / INVOICE CREATOR
         ========================================================================= */}
      {docMode && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in">
          <div className="w-full max-w-3xl rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4 max-h-[90vh] overflow-y-auto gseo-scroll">
            <div className="flex items-center justify-between border-b pb-3 border-slate-100 dark:border-slate-800">
              <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
                {docMode === 'quote' ? 'Créer un devis marque blanche' : 'Émettre une facture marque blanche'}
              </h3>
              <button type="button" onClick={() => setDocMode(null)}>
                <X className="w-5 h-5 text-slate-400" />
              </button>
            </div>
            <div className="grid sm:grid-cols-2 gap-3 text-xs">
              <label className="space-y-1">
                <span className="font-semibold text-slate-700 dark:text-slate-300">Client destinataire</span>
                <select
                  value={docClientId}
                  onChange={(e) => setDocClientId(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-2 bg-transparent"
                >
                  {clients.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.clientName}
                    </option>
                  ))}
                </select>
              </label>
              <label className="space-y-1">
                <span className="font-semibold text-slate-700 dark:text-slate-300">
                  {docMode === 'quote' ? 'Date de validité' : 'Date d’échéance'}
                </span>
                <input
                  type="date"
                  value={docDate}
                  onChange={(e) => setDocDate(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-2 bg-transparent"
                />
              </label>
            </div>
            <div className="space-y-2">
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-300 block">
                Lignes de prestations & coûts
              </span>
              {docLines.map((ln, idx) => (
                <div key={ln.id} className="grid grid-cols-12 gap-2 items-center text-xs">
                  <input
                    value={ln.description}
                    onChange={(e) =>
                      setDocLines(docLines.map((x, i) => (i === idx ? { ...x, description: e.target.value } : x)))
                    }
                    placeholder="Description de la prestation"
                    className="col-span-5 rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 bg-transparent"
                  />
                  <input
                    type="number"
                    value={ln.quantity}
                    onChange={(e) =>
                      setDocLines(
                        docLines.map((x, i) => (i === idx ? { ...x, quantity: Number(e.target.value) } : x))
                      )
                    }
                    placeholder="Qté"
                    className="col-span-1 rounded-lg border border-slate-200 dark:border-slate-700 px-2 py-1.5 bg-transparent text-center"
                  />
                  <input
                    type="number"
                    value={ln.unitPrice}
                    onChange={(e) =>
                      setDocLines(
                        docLines.map((x, i) => (i === idx ? { ...x, unitPrice: Number(e.target.value) } : x))
                      )
                    }
                    placeholder="Prix HT"
                    className="col-span-2 rounded-lg border border-slate-200 dark:border-slate-700 px-2 py-1.5 bg-transparent text-right font-mono"
                  />
                  <input
                    type="number"
                    value={ln.wholesaleUnitCost ?? 0}
                    onChange={(e) =>
                      setDocLines(
                        docLines.map((x, i) =>
                          i === idx ? { ...x, wholesaleUnitCost: Number(e.target.value) } : x
                        )
                      )
                    }
                    placeholder="Coût HT"
                    className="col-span-2 rounded-lg border border-slate-200 dark:border-slate-700 px-2 py-1.5 bg-transparent text-right font-mono text-slate-400"
                  />
                  <input
                    type="number"
                    value={ln.taxPct ?? 0}
                    onChange={(e) =>
                      setDocLines(
                        docLines.map((x, i) => (i === idx ? { ...x, taxPct: Number(e.target.value) } : x))
                      )
                    }
                    placeholder="TVA %"
                    className="col-span-1 rounded-lg border border-slate-200 dark:border-slate-700 px-2 py-1.5 bg-transparent text-center font-mono"
                  />
                  <button
                    type="button"
                    onClick={() => setDocLines(docLines.filter((_, i) => i !== idx))}
                    className="col-span-1 text-rose-500 justify-self-center hover:bg-rose-50 dark:hover:bg-rose-950/40 p-1 rounded"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
              <button
                type="button"
                onClick={() => setDocLines([...docLines, DEFAULT_LINE(fallbackCurrency)])}
                className="text-xs font-semibold text-indigo-600 hover:underline pt-1 inline-flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" /> Ajouter une prestation
              </button>
            </div>
            <label className="block space-y-1 text-xs">
              <span className="font-semibold text-slate-700 dark:text-slate-300">Conditions & mentions légales</span>
              <textarea
                rows={2}
                value={docClauses}
                onChange={(e) => setDocClauses(e.target.value)}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-2 bg-transparent"
              />
            </label>
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 p-3 text-xs">
              <div>
                Sous-total HT : <b>{formatDirectMoney(docTotals.subtotal, fallbackCurrency, lang)}</b> · TVA : <b>{formatDirectMoney(docTotals.tax, fallbackCurrency, lang)}</b> ·{' '}
                <span className="text-emerald-700 dark:text-emerald-400 font-bold">
                  Marge estimée : +{formatDirectMoney(docTotals.margin, fallbackCurrency, lang)}
                </span>
              </div>
              <div className="text-base font-extrabold text-slate-900 dark:text-white">
                Total TTC : {formatDirectMoney(docTotals.total, fallbackCurrency, lang)}
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setDocMode(null)}
                className="rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2 text-xs font-semibold"
              >
                Annuler
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={submitDoc}
                className="rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white px-5 py-2 text-xs font-bold shadow-sm disabled:opacity-50"
              >
                {saving ? 'Enregistrement…' : 'Enregistrer le document'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* =========================================================================
          6. MODAL: PRINTABLE WHITE-LABEL PREVIEW
         ========================================================================= */}
      {previewDoc && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in">
          <div className="w-full max-w-2xl rounded-2xl bg-white text-slate-900 p-6 space-y-5 max-h-[90vh] overflow-y-auto gseo-scroll shadow-2xl">
            <div className="flex items-start justify-between border-b pb-4">
              <div>
                <h2 className="text-xl font-extrabold" style={{ color: profile.primaryColor || '#4f46e5' }}>
                  {profile.agencyName}
                </h2>
                <div className="text-xs text-slate-600">
                  {profile.legalName} · {profile.taxNumber}
                </div>
                <div className="text-xs text-slate-500">
                  {profile.city} · {profile.contactEmail} · {profile.phone}
                </div>
              </div>
              <div className="text-right">
                <div className="text-xs uppercase font-bold text-slate-400">{previewDoc.kind}</div>
                <div className="text-lg font-extrabold">{previewDoc.doc.number}</div>
                <div className="text-xs text-slate-500">
                  Client : <b>{previewDoc.doc.clientName}</b>
                </div>
              </div>
            </div>
            <table className="w-full text-xs text-left">
              <thead>
                <tr className="border-b">
                  <th className="py-2">Description</th>
                  <th className="py-2 text-right">Qté</th>
                  <th className="py-2 text-right">PU HT</th>
                  <th className="py-2 text-right">TVA</th>
                  <th className="py-2 text-right">Total HT</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {previewDoc.doc.lines.map((l) => {
                  const docCurrency = previewDoc.doc.currency || fallbackCurrency;
                  return (
                    <tr key={l.id}>
                      <td className="py-2">{l.description}</td>
                      <td className="py-2 text-right">{l.quantity}</td>
                      <td className="py-2 text-right font-mono">{formatDirectMoney(l.unitPrice, docCurrency, lang)}</td>
                      <td className="py-2 text-right">{l.taxPct ?? 0}%</td>
                      <td className="py-2 text-right font-mono">{formatDirectMoney(l.quantity * l.unitPrice, docCurrency, lang)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            <div className="text-right text-sm space-y-1 border-t pt-3">
              <div>
                Sous-total HT : <b>{formatDirectMoney(previewDoc.doc.subtotal, previewDoc.doc.currency || fallbackCurrency, lang)}</b>
              </div>
              <div>
                TVA : <b>{formatDirectMoney(previewDoc.doc.taxTotal, previewDoc.doc.currency || fallbackCurrency, lang)}</b>
              </div>
              <div className="text-lg font-extrabold">
                Total TTC : {formatDirectMoney(previewDoc.doc.total, previewDoc.doc.currency || fallbackCurrency, lang)}
              </div>
            </div>
            <div className="text-[11px] text-slate-500 bg-slate-50 rounded-xl p-3 space-y-1">
              <div>
                <b>Paiement :</b> {profile.bankDetails}
              </div>
              <div>
                <b>Clauses :</b> {previewDoc.doc.clauses}
              </div>
              <div className="pt-1 italic">{profile.reportFooterNote}</div>
            </div>
            <div className="flex justify-end gap-2 print:hidden">
              <button
                type="button"
                onClick={() => setPreviewDoc(null)}
                className="rounded-xl border px-4 py-2 text-xs font-semibold"
              >
                Fermer
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 text-white px-4 py-2 text-xs font-bold"
              >
                <Printer className="w-3.5 h-3.5" /> Imprimer / PDF
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
