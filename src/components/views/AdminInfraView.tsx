import React, { useCallback, useEffect, useRef, useState } from 'react';
import { CreditCard, Database, Download, FileText, KeyRound, Link2Off, RefreshCw, ShieldCheck, Smartphone, Trash2, Users } from 'lucide-react';
import type {
  AdminAuditEntry,
  CreditPackConfig,
  CreditTransaction,
  InfrastructureMetrics,
  Lang,
  MembershipRecord,
  Organization,
  OwnershipVerification,
  PaidServiceBillingMode,
  PaidServiceConfig,
  PaymentProvider,
  PaymentStatus,
  PaymentTransactionRecord,
  PlanCode,
  PlanConfig,
  SiteRecord,
} from '../../../shared/types';
import { api } from '../../lib/api';
import { useLocale } from '../../lib/locale';
import {
  DEFAULT_CREDIT_PACKS,
  getEffectivePlanPricing,
  isZeroDecimalCurrency,
  parsePriceLabelToEur,
  type BillingCycle,
} from '../../../shared/pricing';
import { convertFromEur, formatMoneyConverted, getCurrencyByCode } from '../../../shared/worldData';
import { FeexPayModal } from '../FeexPayModal';
import { AdminPricingMatrixPanel } from '../admin/AdminPricingMatrixPanel';
import { AdminFeatureStudioPanel } from '../admin/AdminFeatureStudioPanel';
import { AdminCurrencySelect, CurrencyAmountInput } from '../admin/CurrencyAmountInput';
import type { DynamicPricingMatrixConfig, PlanFeatureCatalogItem } from '../../../shared/types';

interface AdminInfraViewProps {
  lang: Lang;
  site?: SiteRecord;
  organization: Organization;
  infra: InfrastructureMetrics;
  plans: PlanConfig[];
  creditPacks?: CreditPackConfig[];
  paidServices?: PaidServiceConfig[];
  pricingMatrix?: DynamicPricingMatrixConfig;
  planFeatureCatalog?: PlanFeatureCatalogItem[];
  featureFlags: Record<string, boolean>;
  creditTransactions: CreditTransaction[];
  paymentTransactions: PaymentTransactionRecord[];
  adminAuditLogs: AdminAuditEntry[];
  adaptersStatus: {
    identity: string;
    whatsads: boolean;
    geniis: boolean;
    planSitesQuota: { allowed: boolean; limit: number };
    analyticsSources: Array<{ id: string; label: string; connected: boolean }>;
  };
  onRefresh: () => void;
}

export const AdminInfraView: React.FC<AdminInfraViewProps> = ({
  lang,
  site,
  organization,
  infra,
  plans,
  creditPacks,
  paidServices,
  pricingMatrix,
  planFeatureCatalog,
  featureFlags,
  creditTransactions,
  paymentTransactions,
  adminAuditLogs,
  adaptersStatus,
  onRefresh,
}) => {
  const { currency: localeCurrency, formatPlanPriceLabel } = useLocale();
  const [adminCurrency, setAdminCurrency] = useState<string>(() => localeCurrency || 'XOF');
  const adminCurrencyManualRef = useRef(false);
  useEffect(() => {
    if (!adminCurrencyManualRef.current && localeCurrency) {
      setAdminCurrency(localeCurrency);
    }
  }, [localeCurrency]);
  const adminCurMeta = getCurrencyByCode(adminCurrency);
  const [subTab, setSubTab] = useState<'infra' | 'costs' | 'security' | 'billing' | 'report'>('infra');
  const [pruneMsg, setPruneMsg] = useState('');
  const [pruning, setPruning] = useState(false);
  const [verifyMethod, setVerifyMethod] = useState<OwnershipVerification['method']>('dns');
  const [challenge, setChallenge] = useState<OwnershipVerification | null>(null);
  const [verifying, setVerifying] = useState(false);
  const [verifyFeedback, setVerifyFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [copilotCache, setCopilotCache] = useState<{
    briefingsCached: number;
    briefingsHitRatePct: number;
    snapshotsCached: number;
    snapshotsHitRatePct: number;
    repliesCached?: number;
    repliesHitRatePct?: number;
    etagsCached: number;
    etagsHitRatePct: number;
    idempotencyCached: number;
    totalHits: number;
    totalMisses: number;
    hitRatePct: number;
    totalSessions: number;
    uniqueOwners: number;
    maxSessionsPerUser: number;
    retentionDays: number;
    splitStorageMode?: string;
    ndjsonAppends?: number;
    ndjsonCompactions?: number;
    supabaseOwnerRowsSynced?: number;
    bytesSavedEstimate?: number;
  } | null>(null);
  const [copilotCacheLoading, setCopilotCacheLoading] = useState(false);

  const loadCopilotCache = useCallback(async () => {
    setCopilotCacheLoading(true);
    try {
      const res = await api.getCopilotCacheStats();
      if (res.ok && res.cache) setCopilotCache(res.cache);
    } catch {
      // ignore if non-admin or unavailable
    } finally {
      setCopilotCacheLoading(false);
    }
  }, []);

  useEffect(() => {
    if (subTab === 'infra') {
      void loadCopilotCache();
    }
  }, [subTab, loadCopilotCache]);

  // Admin Plan / Credits / RBAC / Disassociation state
  const [editingPlan, setEditingPlan] = useState<PlanCode>('starter');
  const [planNameDraft, setPlanNameDraft] = useState('');
  const [planAudienceDraft, setPlanAudienceDraft] = useState('');
  const [planPriceDraft, setPlanPriceDraft] = useState('');
  const [planAnnualPriceDraft, setPlanAnnualPriceDraft] = useState('');
  const [planMonthlyNumText, setPlanMonthlyNumText] = useState('');
  const [planAnnualNumText, setPlanAnnualNumText] = useState('');
  const monthlyPriceFocusedRef = useRef(false);
  const annualPriceFocusedRef = useRef(false);
  const [planAnnualDiscountDraft, setPlanAnnualDiscountDraft] = useState('20');
  const [planAnnualEnabledDraft, setPlanAnnualEnabledDraft] = useState(true);
  const [planHighlightedDraft, setPlanHighlightedDraft] = useState(false);
  const [planFeaturesDraft, setPlanFeaturesDraft] = useState('');
  const [planSitesDraft, setPlanSitesDraft] = useState('');
  const [planCreditsDraft, setPlanCreditsDraft] = useState('');
  const [planCompetitorsLimitDraft, setPlanCompetitorsLimitDraft] = useState('5');
  const [planAutoInjectLimitDraft, setPlanAutoInjectLimitDraft] = useState('0');
  const [planWatchEnabledDraft, setPlanWatchEnabledDraft] = useState(true);
  const [planManualInjectDraft, setPlanManualInjectDraft] = useState(true);
  const [planAutoInjectDraft, setPlanAutoInjectDraft] = useState(false);
  const [billingMsg, setBillingMsg] = useState('');
  const [creditDelta, setCreditDelta] = useState('100');
  const [creditReason, setCreditReason] = useState('Ajustement manuel administrateur');
  const [memberships, setMemberships] = useState<MembershipRecord[]>([]);
  const [securityMsg, setSecurityMsg] = useState('');
  const [payProvider, setPayProvider] = useState<PaymentProvider>('feexpay');
  const [payKind, setPayKind] = useState<'subscription' | 'credits_pack'>('subscription');
  const [payPlan, setPayPlan] = useState<PlanCode>('professional');
  const [payAmountUsd, setPayAmountUsd] = useState('49');
  const [payCredits, setPayCredits] = useState('1500');
  const [payIdempotencyKey, setPayIdempotencyKey] = useState(() => `pay_${Date.now()}`);
  const [payWalletNetwork, setPayWalletNetwork] = useState('USDT-TRC20 / ERC20 (MetaMask / Trust Wallet)');
  const [payMsg, setPayMsg] = useState('');
  const [payLoading, setPayLoading] = useState(false);
  const [feexPayOpen, setFeexPayOpen] = useState(false);
  const [feexPayDefaults, setFeexPayDefaults] = useState<{
    kind: 'subscription' | 'credits_pack' | 'service_purchase' | 'expert_mission' | 'addon_purchase';
    planCode?: PlanCode;
    billingCycle?: BillingCycle;
    creditsAmount?: number;
    serviceId?: string;
    addonId?: string;
    mission?: { id: string; title: string; priceUsd: number };
  }>({ kind: 'credits_pack', creditsAmount: 1500 });
  const [packsDraft, setPacksDraft] = useState<CreditPackConfig[]>(() =>
    creditPacks && creditPacks.length > 0 ? creditPacks : DEFAULT_CREDIT_PACKS
  );
  const [servicesDraft, setServicesDraft] = useState<PaidServiceConfig[]>(() => paidServices || []);
  const [flagsDraft, setFlagsDraft] = useState<Record<string, boolean>>(() => featureFlags || {});
  const [togglingFlag, setTogglingFlag] = useState<string | null>(null);
  const [flagMsg, setFlagMsg] = useState('');
  const [catalogMsg, setCatalogMsg] = useState('');
  const [savingPacks, setSavingPacks] = useState(false);
  const [savingServiceId, setSavingServiceId] = useState<string | null>(null);

  const lastSyncedPacksRef = useRef<string>(
    creditPacks && creditPacks.length > 0 ? JSON.stringify(creditPacks) : JSON.stringify(DEFAULT_CREDIT_PACKS)
  );
  const lastSyncedServicesRef = useRef<string>(paidServices ? JSON.stringify(paidServices) : '[]');
  const lastSyncedPlanRef = useRef<{ code: PlanCode; snapshot: string } | null>(null);

  const serializePlanToDraftSnapshot = (found: PlanConfig) =>
    JSON.stringify({
      name: found.name,
      audience: found.audience,
      priceMonthlyLabel: found.priceMonthlyLabel,
      priceAnnualLabel: found.priceAnnualLabel || '',
      annualDiscountPercent: String(found.annualDiscountPercent ?? 20),
      annualBillingEnabled: found.annualBillingEnabled !== false,
      highlighted: Boolean(found.highlighted ?? found.code === 'professional'),
      features: (found.features || []).join('\n'),
      sitesLimit: String(found.sitesLimit),
      creditsIncluded: String(found.creditsIncluded),
      competitorsLimit: String(found.competitorsLimit ?? 5),
      autoInjectionMonthlyLimit: String(found.autoInjectionMonthlyLimit ?? 0),
      competitiveWatchEnabled: found.competitiveWatchEnabled ?? true,
      manualSemanticInjectionEnabled: found.manualSemanticInjectionEnabled ?? true,
      autoSemanticInjectionEnabled: found.autoSemanticInjectionEnabled ?? false,
    });

  const formatLabelAmountForCurrency = useCallback((label: string, curCode: string): string => {
    const clean = String(label || '').trim();
    if (!clean) return '';
    if (/gratuit|free/i.test(clean)) return '0';
    const eur = parsePriceLabelToEur(clean);
    if (eur <= 0) return '0';
    const converted = convertFromEur(eur, curCode);
    return String(isZeroDecimalCurrency(curCode) ? Math.round(converted) : Number(converted.toFixed(2)));
  }, []);

  const buildCanonicalPlanLabel = useCallback((numVal: number, curCode: string, period: 'monthly' | 'annual'): string => {
    if (!Number.isFinite(numVal) || numVal <= 0) {
      return period === 'monthly' ? '0 FCFA / mois' : '';
    }
    const suffix = period === 'monthly' ? 'mois' : 'an';
    const code = curCode.toUpperCase();
    if (code === 'XOF' || code === 'XAF') return `${Math.round(numVal)} FCFA / ${suffix}`;
    if (code === 'USD') return `${Number(numVal.toFixed(2))} $ / ${suffix}`;
    if (code === 'GBP') return `${Number(numVal.toFixed(2))} £ / ${suffix}`;
    if (code === 'EUR') return `${Number(numVal.toFixed(2))} € / ${suffix}`;
    const rate = getCurrencyByCode(code).rateFromEur || 1;
    const eur = rate > 0 ? numVal / rate : numVal;
    return `${Number(eur.toFixed(2))} € / ${suffix}`;
  }, []);

  const applyPlanToDraft = useCallback(
    (found: PlanConfig) => {
      setPlanNameDraft(found.name);
      setPlanAudienceDraft(found.audience);
      setPlanPriceDraft(found.priceMonthlyLabel);
      setPlanAnnualPriceDraft(found.priceAnnualLabel || '');
      if (!monthlyPriceFocusedRef.current) {
        setPlanMonthlyNumText(formatLabelAmountForCurrency(found.priceMonthlyLabel, adminCurrency));
      }
      if (!annualPriceFocusedRef.current) {
        setPlanAnnualNumText(formatLabelAmountForCurrency(found.priceAnnualLabel || '', adminCurrency));
      }
      setPlanAnnualDiscountDraft(String(found.annualDiscountPercent ?? 20));
      setPlanAnnualEnabledDraft(found.annualBillingEnabled !== false);
      setPlanHighlightedDraft(Boolean(found.highlighted ?? found.code === 'professional'));
      setPlanFeaturesDraft((found.features || []).join('\n'));
      setPlanSitesDraft(String(found.sitesLimit));
      setPlanCreditsDraft(String(found.creditsIncluded));
      setPlanCompetitorsLimitDraft(String(found.competitorsLimit ?? 5));
      setPlanAutoInjectLimitDraft(String(found.autoInjectionMonthlyLimit ?? 0));
      setPlanWatchEnabledDraft(found.competitiveWatchEnabled ?? true);
      setPlanManualInjectDraft(found.manualSemanticInjectionEnabled ?? true);
      setPlanAutoInjectDraft(found.autoSemanticInjectionEnabled ?? false);
    },
    [adminCurrency, formatLabelAmountForCurrency]
  );

  useEffect(() => {
    if (!monthlyPriceFocusedRef.current) {
      setPlanMonthlyNumText(formatLabelAmountForCurrency(planPriceDraft, adminCurrency));
    }
    if (!annualPriceFocusedRef.current) {
      setPlanAnnualNumText(formatLabelAmountForCurrency(planAnnualPriceDraft, adminCurrency));
    }
  }, [adminCurrency, planPriceDraft, planAnnualPriceDraft, formatLabelAmountForCurrency]);

  const currentPlanDraftSnapshot = JSON.stringify({
    name: planNameDraft,
    audience: planAudienceDraft,
    priceMonthlyLabel: planPriceDraft,
    priceAnnualLabel: planAnnualPriceDraft,
    annualDiscountPercent: planAnnualDiscountDraft,
    annualBillingEnabled: planAnnualEnabledDraft,
    highlighted: planHighlightedDraft,
    features: planFeaturesDraft,
    sitesLimit: planSitesDraft,
    creditsIncluded: planCreditsDraft,
    competitorsLimit: planCompetitorsLimitDraft,
    autoInjectionMonthlyLimit: planAutoInjectLimitDraft,
    competitiveWatchEnabled: planWatchEnabledDraft,
    manualSemanticInjectionEnabled: planManualInjectDraft,
    autoSemanticInjectionEnabled: planAutoInjectDraft,
  });
  const latestPlanDraftSnapshotRef = useRef<string>(currentPlanDraftSnapshot);
  latestPlanDraftSnapshotRef.current = currentPlanDraftSnapshot;

  useEffect(() => {
    setFlagsDraft(featureFlags || {});
  }, [featureFlags]);

  useEffect(() => {
    if (!creditPacks || creditPacks.length === 0) return;
    const serialized = JSON.stringify(creditPacks);
    setPacksDraft((prev) => {
      const isDirty = lastSyncedPacksRef.current !== '' && JSON.stringify(prev) !== lastSyncedPacksRef.current;
      if (isDirty) return prev;
      if (serialized !== lastSyncedPacksRef.current) {
        lastSyncedPacksRef.current = serialized;
        return creditPacks;
      }
      return prev;
    });
  }, [creditPacks]);

  useEffect(() => {
    if (!paidServices) return;
    const serialized = JSON.stringify(paidServices);
    setServicesDraft((prev) => {
      if (prev.length === 0 && paidServices.length > 0) {
        lastSyncedServicesRef.current = serialized;
        return paidServices;
      }
      const isDirty = lastSyncedServicesRef.current !== '' && JSON.stringify(prev) !== lastSyncedServicesRef.current;
      if (isDirty) return prev;
      if (serialized !== lastSyncedServicesRef.current) {
        lastSyncedServicesRef.current = serialized;
        return paidServices;
      }
      return prev;
    });
  }, [paidServices]);

  useEffect(() => {
    const found = plans.find((p) => p.code === editingPlan);
    if (!found) return;
    const nextSnapshot = serializePlanToDraftSnapshot(found);
    const switchedPlan = !lastSyncedPlanRef.current || lastSyncedPlanRef.current.code !== found.code;
    const isDirty =
      !switchedPlan &&
      lastSyncedPlanRef.current !== null &&
      latestPlanDraftSnapshotRef.current !== lastSyncedPlanRef.current.snapshot;
    if (isDirty) return;
    if (switchedPlan || nextSnapshot !== lastSyncedPlanRef.current?.snapshot) {
      lastSyncedPlanRef.current = { code: found.code, snapshot: nextSnapshot };
      applyPlanToDraft(found);
    }
  }, [editingPlan, plans]);

  useEffect(() => {
    if (subTab !== 'security') return;
    api
      .getMemberships()
      .then((res) => setMemberships(res.memberships || []))
      .catch((err) => {
        setSecurityMsg(err instanceof Error ? err.message : 'Impossible de charger les memberships.');
      });
  }, [subTab]);

  const handlePrune = async () => {
    setPruning(true);
    try {
      const res = await api.pruneStorage();
      setPruneMsg(
        `Purge exécutée : ${res.removedEvents} événement(s) expiré(s) et ${res.removedExpiredTokens} jeton(s) SSO retirés.`
      );
      await Promise.resolve(onRefresh());
    } finally {
      setPruning(false);
    }
  };

  const [migrating, setMigrating] = useState(false);
  const handleRunMigrations = async () => {
    if (migrating) return;
    setMigrating(true);
    setPruneMsg('');
    try {
      const res = await api.runSupabaseMigrations();
      if (res.ok) {
        setPruneMsg(
          `Initialisation OK (${res.migration.newlyApplied} étape(s) appliquée(s)) et synchronisation cloud active !`
        );
      } else {
        setPruneMsg(
          res.sync?.error ||
            res.migration?.error ||
            res.error ||
            'Initialisation impossible — vérifiez la configuration serveur ou téléchargez le script.'
        );
      }
      await Promise.resolve(onRefresh());
    } catch (err) {
      setPruneMsg(
        err instanceof Error
          ? err.message
          : 'Connexion directe manquante : téléchargez le script complet et appliquez-le sur votre base.'
      );
    } finally {
      setMigrating(false);
    }
  };

  const toggleFlag = async (key: string) => {
    if (togglingFlag) return;
    const prevValue = Boolean(flagsDraft[key]);
    setTogglingFlag(key);
    setFlagMsg('');
    setFlagsDraft((prev) => ({ ...prev, [key]: !prevValue }));
    try {
      const res = await api.toggleFeatureFlag(key);
      if (res.featureFlags) {
        setFlagsDraft(res.featureFlags);
      }
      setFlagMsg(
        res.syncWarning
          ? `Option « ${key} » enregistrée localement (${res.syncWarning}).`
          : `Option « ${key} » mise à jour et synchronisée.`
      );
      await Promise.resolve(onRefresh());
    } catch (err) {
      setFlagsDraft((prev) => ({ ...prev, [key]: prevValue }));
      setFlagMsg(err instanceof Error ? err.message : `Erreur lors du changement de ${key}`);
    } finally {
      setTogglingFlag(null);
    }
  };

  const handleCreateChallenge = async () => {
    if (!site) return;
    setVerifyFeedback(null);
    const res = await api.createOwnershipChallenge(site.id, verifyMethod);
    setChallenge(res.challenge);
  };

  const handleMarkVerified = async () => {
    if (!site || verifying) return;
    setVerifying(true);
    setVerifyFeedback(null);
    try {
      const res = await api.verifyOwnership(site.id, verifyMethod);
      if (res.ok && res.verified) {
        setChallenge((c) => (c ? { ...c, status: 'verified' } : c));
        setVerifyFeedback({ ok: true, text: res.details || 'Propriété confirmée en direct.' });
        onRefresh();
      } else {
        setChallenge((c) => (c ? { ...c, status: 'failed' } : c));
        setVerifyFeedback({
          ok: false,
          text: res.details || res.reason || res.error || 'Vérification distante impossible.',
        });
      }
    } finally {
      setVerifying(false);
    }
  };

  const handleSavePlanConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setBillingMsg('');
    try {
      const res = await api.updatePlanConfig(editingPlan, {
        name: planNameDraft.trim() || undefined,
        audience: planAudienceDraft.trim() || undefined,
        priceMonthlyLabel: planPriceDraft.trim() || undefined,
        priceAnnualLabel: planAnnualPriceDraft.trim(),
        annualDiscountPercent: Math.max(0, Math.min(80, Number(planAnnualDiscountDraft) || 0)),
        annualBillingEnabled: planAnnualEnabledDraft,
        highlighted: planHighlightedDraft,
        features: planFeaturesDraft
          .split('\n')
          .map((line) => line.trim())
          .filter(Boolean),
        sitesLimit: Number(planSitesDraft) || undefined,
        creditsIncluded: Number(planCreditsDraft) || undefined,
        competitiveWatchEnabled: planWatchEnabledDraft,
        competitorsLimit: Math.max(0, Number(planCompetitorsLimitDraft) || 0),
        manualSemanticInjectionEnabled: planManualInjectDraft,
        autoSemanticInjectionEnabled: planAutoInjectDraft,
        autoInjectionMonthlyLimit: Math.max(0, Number(planAutoInjectLimitDraft) || 0),
      });
      if (res.plan) {
        lastSyncedPlanRef.current = { code: res.plan.code, snapshot: serializePlanToDraftSnapshot(res.plan) };
        applyPlanToDraft(res.plan);
      }
      setBillingMsg(
        res.syncWarning
          ? `Plan ${editingPlan} enregistré localement (${res.syncWarning}).`
          : `Plan ${editingPlan} mis à jour, journalisé et synchronisé.`
      );
      await Promise.resolve(onRefresh());
    } catch (err) {
      setBillingMsg(err instanceof Error ? err.message : 'Erreur mise à jour plan');
    }
  };

  const handleSwitchOrgPlan = async (planCode: PlanCode) => {
    setBillingMsg('');
    try {
      const res = await api.setOrganizationPlan(planCode);
      setBillingMsg(
        res.syncWarning
          ? `Organisation basculée vers ${planCode} localement (${res.syncWarning}).`
          : `Organisation basculée vers le plan ${planCode}.`
      );
      await Promise.resolve(onRefresh());
    } catch (err) {
      setBillingMsg(err instanceof Error ? err.message : 'Erreur changement de plan');
    }
  };

  const handleAdjustCredits = async (e: React.FormEvent) => {
    e.preventDefault();
    const delta = Number(creditDelta);
    if (!Number.isInteger(delta) || delta === 0) return;
    setBillingMsg('');
    try {
      const res = await api.adjustCredits(delta, creditReason.trim() || 'Ajustement admin');
      setBillingMsg(
        res.syncWarning
          ? `Solde mis à jour (${res.organization.creditsBalance}) (${res.syncWarning}).`
          : `Solde Genuis Credits mis à jour : ${res.organization.creditsBalance}.`
      );
      await Promise.resolve(onRefresh());
    } catch (err) {
      setBillingMsg(err instanceof Error ? err.message : 'Erreur ajustement crédits');
    }
  };

  const handleSavePacks = async () => {
    setSavingPacks(true);
    setCatalogMsg('');
    try {
      const sanitized = packsDraft.map((p) => ({
        ...p,
        credits: Math.max(10, Math.round(Number(p.credits) || 100)),
        priceUsd: Math.max(1, Number(Number(p.priceUsd || 1).toFixed(2))),
      }));
      const res = await api.updateCreditPacks(sanitized);
      lastSyncedPacksRef.current = JSON.stringify(res.creditPacks);
      setPacksDraft(res.creditPacks);
      setCatalogMsg(
        res.syncWarning
          ? `Packs enregistrés localement (${res.syncWarning}).`
          : 'Packs de crédits enregistrés et synchronisés.'
      );
      await Promise.resolve(onRefresh());
    } catch (err) {
      setCatalogMsg(err instanceof Error ? err.message : 'Erreur lors de la sauvegarde des packs');
    } finally {
      setSavingPacks(false);
    }
  };

  const handleSaveService = async (service: PaidServiceConfig) => {
    setSavingServiceId(service.id);
    setCatalogMsg('');
    try {
      const res = await api.updatePaidService(service.id, {
        billingMode: service.billingMode,
        priceUsd: Math.max(0, Number(Number(service.priceUsd || 0).toFixed(2))),
        creditsCost: Math.max(0, Math.round(Number(service.creditsCost) || 0)),
        enabled: service.enabled,
      });
      try {
        const prevSynced: PaidServiceConfig[] = lastSyncedServicesRef.current ? JSON.parse(lastSyncedServicesRef.current) : [];
        const nextSynced = prevSynced.some((s) => s.id === res.service.id)
          ? prevSynced.map((s) => (s.id === res.service.id ? res.service : s))
          : res.paidServices;
        lastSyncedServicesRef.current = JSON.stringify(nextSynced);
      } catch {
        lastSyncedServicesRef.current = JSON.stringify(res.paidServices);
      }
      setServicesDraft((prev) =>
        prev.length > 0 ? prev.map((s) => (s.id === res.service.id ? res.service : s)) : res.paidServices
      );
      setCatalogMsg(
        res.syncWarning
          ? `Service « ${service.labelFr} » enregistré localement (${res.syncWarning}).`
          : `Service « ${service.labelFr} » mis à jour, appliqué et synchronisé.`
      );
      await Promise.resolve(onRefresh());
    } catch (err) {
      setCatalogMsg(err instanceof Error ? err.message : 'Erreur lors de la mise à jour du service');
    } finally {
      setSavingServiceId(null);
    }
  };

  const openFeexPayWith = (opts: {
    kind: 'subscription' | 'credits_pack' | 'service_purchase' | 'expert_mission' | 'addon_purchase';
    planCode?: PlanCode;
    billingCycle?: BillingCycle;
    creditsAmount?: number;
    serviceId?: string;
    addonId?: string;
    mission?: { id: string; title: string; priceUsd: number };
  }) => {
    setFeexPayDefaults(opts);
    setFeexPayOpen(true);
  };

  const handleCreateCheckout = async (e: React.FormEvent) => {
    e.preventDefault();
    if (payProvider === 'feexpay') {
      openFeexPayWith({
        kind: payKind,
        planCode: payKind === 'subscription' ? payPlan : undefined,
        creditsAmount: Math.max(100, Number(payCredits) || 1500),
      });
      return;
    }
    setPayLoading(true);
    setPayMsg('');
    try {
      const res = await api.createPaymentCheckout({
        provider: payProvider,
        kind: payKind,
        planCode: payKind === 'subscription' ? payPlan : undefined,
        amountUsd: Math.max(1, Number(payAmountUsd) || 49),
        creditsAmount: Math.max(0, Number(payCredits) || 0),
        idempotencyKey: payIdempotencyKey.trim() || `pay_${Date.now()}`,
        walletAddress: payProvider.startsWith('crypto_') ? payWalletNetwork : undefined,
      });
      setPayMsg(
        res.duplicate
          ? `Doublon idempotent détecté (${res.transaction.id}) : aucune double facturation ni double crédit.`
          : `Transaction ${res.transaction.provider} créée (${res.transaction.status}).`
      );
      setPayIdempotencyKey(`pay_${Date.now()}`);
      onRefresh();
    } catch (err) {
      setPayMsg(err instanceof Error ? err.message : 'Erreur checkout paiement');
    } finally {
      setPayLoading(false);
    }
  };

  const handlePaymentStatusAction = async (txId: string, status: PaymentStatus) => {
    setPayMsg('');
    try {
      const res = await api.adminPaymentAction(txId, status);
      setPayMsg(
        res.duplicate
          ? `Transition idempotente ignorée : la transaction est déjà « ${res.transaction.status} ».`
          : `Statut paiement ${txId} mis à jour -> ${res.transaction.status}.`
      );
      onRefresh();
    } catch (err) {
      setPayMsg(err instanceof Error ? err.message : 'Erreur transition paiement');
    }
  };

  const handleRoleChange = async (membershipId: string, role: MembershipRecord['role']) => {
    setSecurityMsg('');
    const res = await api.updateMembershipRole(membershipId, role);
    if (res.ok) {
      setMemberships((prev) => prev.map((m) => (m.id === membershipId ? { ...m, role } : m)));
      setSecurityMsg(`Rôle mis à jour (${role}).`);
    } else {
      setSecurityMsg(res.error || 'Modification impossible.');
    }
  };

  const handleDisassociate = async () => {
    if (!site) return;
    setSecurityMsg('');
    try {
      await api.disassociateSiteLinks(site.id);
      setSecurityMsg(`Liens externes WhatsAds / Geniis dissociés pour ${site.siteName} sans perte de données SEO.`);
      onRefresh();
    } catch (err) {
      setSecurityMsg(err instanceof Error ? err.message : 'Dissociation impossible');
    }
  };

  const rc = infra.resourceCosts;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-semibold text-slate-900 dark:text-white">
            {lang === 'fr' ? 'Admin, Resource Control Center & Infra' : 'Admin, Resource Control Center & Infra'}
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
            {lang === 'fr'
              ? 'Protection stockage 500 Mo / trafic · 16 métriques coûts · Stockage cloud · Hébergement'
              : '500 MB storage / traffic guard · 16 unit cost metrics · Cloud storage · Hosting'}
          </p>
        </div>
        <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-900 rounded-xl w-fit flex-wrap">
          {([
            ['infra', 'Infra & SQL'],
            ['costs', '16 Coûts'],
            ['security', 'Sécurité & Audit'],
            ['billing', 'Plans & Crédits'],
            ['report', 'Rapport V1.0'],
          ] as const).map(([key, label]) => (
            <button
              key={key}
              onClick={() => setSubTab(key)}
              className={`px-3 py-2 min-h-[38px] text-xs font-medium rounded-lg whitespace-nowrap ${
                subTab === key
                  ? 'bg-white dark:bg-[#0F1623] text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {subTab === 'infra' && (
        <>
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-5 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-sm font-semibold text-slate-900 dark:text-white">Base de données Cloud & Authentification</span>
                <Database className="w-4 h-4 text-teal-500" />
              </div>
              <p className="font-mono text-2xl font-semibold tabular-nums text-slate-900 dark:text-white">
                {infra.supabase.estimatedDiskMb} / {infra.supabase.diskBudgetMb} Mo
              </p>
              <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                <div
                  className="h-full bg-teal-500 rounded-full"
                  style={{ width: `${Math.max(2, Math.min(100, infra.supabase.diskUsagePct))}%` }}
                />
              </div>
              <p className="text-xs text-slate-500">
                Base :{' '}
                {infra.supabase.configured
                  ? infra.supabase.synced === false
                    ? 'Configuré (Sync en erreur)'
                    : 'Live & Synchronisé'
                  : 'Mode local'}{' '}
                · Cache hit {rc.cacheHitRatioPct}% · Bande passante économisée {infra.supabase.egressSavedPct ?? 0}%
              </p>
              {infra.supabase.lastSyncAt && (
                <p className="text-[11px] text-slate-500">
                  Dernière sync : {new Date(infra.supabase.lastSyncAt).toLocaleString(lang === 'fr' ? 'fr-FR' : 'en-US')}
                </p>
              )}
              <p className="text-[11px] text-emerald-600 dark:text-emerald-400 font-medium">
                0 média lourd en base · {infra.supabase.base64BlockedCount ?? 0} tentative(s) image brute bloquée(s)
              </p>
              {(!infra.supabase.configured || infra.supabase.synced === false || Boolean(infra.supabase.lastSyncError)) &&
                infra.supabase.diagnosticHint && (
                  <p className="text-[11px] text-amber-600 dark:text-amber-400 leading-snug">
                    {infra.supabase.diagnosticHint}
                  </p>
                )}
            </div>

            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-5 space-y-3">
              <span className="text-sm font-semibold text-slate-900 dark:text-white">Stockage Médias Cloud (Auto-compressé)</span>
              <p className="font-mono text-2xl font-semibold tabular-nums text-slate-900 dark:text-white">
                {infra.backblazeB2.totalMb} Mo
              </p>
              <p className="text-xs text-slate-500">
                {infra.backblazeB2.totalAssets} objets · Gain compression : -{infra.backblazeB2.savedPct ?? 0}% ({infra.supabase.compressionSavingsMb ?? 0} Mo économisés avant envoi)
              </p>
              <p className="text-[11px] text-teal-600 dark:text-teal-400">
                {infra.backblazeB2.configured ? 'Coffre cloud privé + diffusion publique active' : 'Mode coffre local + stockage cloud prêt'}
                {infra.backblazeB2.cdnActive ? ' · Diffusion accélérée active' : ''}
              </p>
              {!infra.backblazeB2.configured && infra.backblazeB2.diagnosticHint && (
                <p className="text-[11px] text-amber-600 dark:text-amber-400 leading-snug">
                  {infra.backblazeB2.diagnosticHint}
                </p>
              )}
            </div>

            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-5 space-y-3">
              <span className="text-sm font-semibold text-slate-900 dark:text-white">Serveur Applicatif</span>
              <p className="font-mono text-2xl font-semibold tabular-nums text-slate-900 dark:text-white">
                {infra.render.memoryMb} Mo RAM
              </p>
              <p className="text-xs text-slate-500">
                Moteur {infra.render.nodeVersion} · Région {infra.render.region} · Disponibilité {infra.render.uptimeSeconds}s
              </p>
              <p className="text-[11px] text-slate-500">Service principal · État : en ligne</p>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <span className="text-sm font-semibold text-slate-900 dark:text-white">
                  {lang === 'fr' ? 'Cache & Optimisation Genuis Copilot' : 'Genuis Copilot Cache & Optimization'}
                </span>
                <p className="text-[11px] text-slate-500">
                  {lang === 'fr'
                    ? 'Stockage segmenté par compte + synchronisation différentielle · Compactage automatique'
                    : 'Per-account segmented storage + differential sync · Automatic compaction'}
                </p>
              </div>
              <button
                type="button"
                onClick={loadCopilotCache}
                disabled={copilotCacheLoading}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${copilotCacheLoading ? 'animate-spin' : ''}`} />
                <span>{lang === 'fr' ? 'Actualiser' : 'Refresh'}</span>
              </button>
            </div>
            {copilotCache ? (
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 text-xs">
                <div className="rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200/70 dark:border-slate-800 p-3">
                  <p className="text-[10px] text-slate-500 uppercase tracking-wide">Efficacité cache</p>
                  <p className="font-mono text-lg font-semibold text-emerald-600 dark:text-emerald-400">
                    {copilotCache.hitRatePct}%
                  </p>
                  <p className="text-[10px] text-slate-500">
                    {copilotCache.totalHits} succès / {copilotCache.totalMisses} manqués
                  </p>
                </div>
                <div className="rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200/70 dark:border-slate-800 p-3">
                  <p className="text-[10px] text-slate-500 uppercase tracking-wide">Réponses &amp; Captures</p>
                  <p className="font-mono text-lg font-semibold text-slate-900 dark:text-white">
                    {copilotCache.repliesCached ?? 0} / {copilotCache.snapshotsCached}
                  </p>
                  <p className="text-[10px] text-slate-500">
                    Empreintes {copilotCache.etagsCached} · Briefs {copilotCache.briefingsCached}
                  </p>
                </div>
                <div className="rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200/70 dark:border-slate-800 p-3">
                  <p className="text-[10px] text-slate-500 uppercase tracking-wide">Sessions actives</p>
                  <p className="font-mono text-lg font-semibold text-slate-900 dark:text-white">
                    {copilotCache.totalSessions}
                  </p>
                  <p className="text-[10px] text-slate-500">
                    {copilotCache.uniqueOwners} {lang === 'fr' ? 'comptes uniques' : 'unique owners'}
                  </p>
                </div>
                <div className="rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200/70 dark:border-slate-800 p-3">
                  <p className="text-[10px] text-slate-500 uppercase tracking-wide">Stockage segmenté</p>
                  <p className="font-mono text-sm font-semibold text-teal-600 dark:text-teal-400 truncate">
                    {copilotCache.splitStorageMode === 'supabase_split_threads' ? 'Sync Cloud' : 'Fichier Local'}
                  </p>
                  <p className="text-[10px] text-slate-500">
                    Local {copilotCache.ndjsonAppends ?? 0} · Cloud {copilotCache.supabaseOwnerRowsSynced ?? 0}
                  </p>
                </div>
                <div className="rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200/70 dark:border-slate-800 p-3">
                  <p className="text-[10px] text-slate-500 uppercase tracking-wide">Egress économisé</p>
                  <p className="font-mono text-lg font-semibold text-teal-600 dark:text-teal-400">
                    {(copilotCache.bytesSavedEstimate || 0) >= 1_048_576
                      ? `${((copilotCache.bytesSavedEstimate || 0) / 1_048_576).toFixed(2)} Mo`
                      : `${Math.round((copilotCache.bytesSavedEstimate || 0) / 1024)} Ko`}
                  </p>
                  <p className="text-[10px] text-slate-500">
                    {lang === 'fr' ? `Purge ${copilotCache.retentionDays}j · Comp. ${copilotCache.ndjsonCompactions ?? 0}` : `Purge ${copilotCache.retentionDays}d · Comp. ${copilotCache.ndjsonCompactions ?? 0}`}
                  </p>
                </div>
              </div>
            ) : (
              <p className="text-xs text-slate-500">
                {copilotCacheLoading
                  ? lang === 'fr'
                    ? 'Chargement des métriques…'
                    : 'Loading metrics…'
                  : lang === 'fr'
                    ? 'Métriques indisponibles.'
                    : 'Metrics unavailable.'}
              </p>
            )}
          </div>

          <div className="flex flex-wrap gap-3 items-center">
            <button
              onClick={handlePrune}
              disabled={pruning}
              className="inline-flex items-center gap-2 min-h-[42px] px-4 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-medium"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>{pruning ? 'Purge…' : 'Purger tampon (> 7j)'}</span>
            </button>
            <button
              type="button"
              onClick={() => api.downloadProtectedFile('/api/admin/supabase-schema/001_genius_seo_v4_schema.sql', '001_genius_seo_v4_schema.sql')}
              className="inline-flex items-center gap-2 min-h-[42px] px-4 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Migration 001 (Core)</span>
            </button>
            <button
              type="button"
              onClick={() => api.downloadProtectedFile('/api/admin/supabase-schema/002_genius_seo_v4_full_core.sql', '002_genius_seo_v4_full_core.sql')}
              className="inline-flex items-center gap-2 min-h-[42px] px-4 rounded-xl border border-teal-500/40 text-xs font-medium text-teal-700 dark:text-teal-300 hover:bg-teal-500/10"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Migration 002 (Full V1.0)</span>
            </button>
            <button
              type="button"
              onClick={() => api.downloadProtectedFile('/api/admin/supabase-schema/003_rls_policies_complete.sql', '003_rls_policies_complete.sql')}
              className="inline-flex items-center gap-2 min-h-[42px] px-4 rounded-xl border border-emerald-500/40 text-xs font-medium text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/10"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Migration 003 (RLS 36 tables)</span>
            </button>
            <button
              type="button"
              onClick={() => api.downloadProtectedFile('/api/admin/supabase-schema/004_bridge_v1_and_whatsads_contracts.sql', '004_bridge_v1_and_whatsads_contracts.sql')}
              className="inline-flex items-center gap-2 min-h-[42px] px-4 rounded-xl border border-teal-500/40 text-xs font-medium text-teal-700 dark:text-teal-300 hover:bg-teal-500/10"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Migration 004 (Bridge V1 & WhatsAds)</span>
            </button>
            <button
              type="button"
              onClick={() => api.downloadProtectedFile('/api/admin/supabase-schema/005_auth_otp_agency_local_sync.sql', '005_auth_otp_agency_local_sync.sql')}
              className="inline-flex items-center gap-2 min-h-[42px] px-4 rounded-xl border border-indigo-500/40 text-xs font-medium text-indigo-700 dark:text-indigo-300 hover:bg-indigo-500/10"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Migration 005 (OTP, Agence, Local)</span>
            </button>
            <button
              type="button"
              onClick={() => api.downloadProtectedFile('/api/admin/supabase-schema/006_dynamic_billing_catalog.sql', '006_dynamic_billing_catalog.sql')}
              className="inline-flex items-center gap-2 min-h-[42px] px-4 rounded-xl border border-amber-500/40 text-xs font-medium text-amber-700 dark:text-amber-300 hover:bg-amber-500/10"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Migration 006 (Billing)</span>
            </button>
            <button
              type="button"
              onClick={() => api.downloadProtectedFile('/api/admin/supabase-schema/007_copilot_split_threads.sql', '007_copilot_split_threads.sql')}
              className="inline-flex items-center gap-2 min-h-[42px] px-4 rounded-xl border border-teal-500/40 text-xs font-medium text-teal-700 dark:text-teal-300 hover:bg-teal-500/10"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Migration 007 (Copilot Split)</span>
            </button>
            <button
              type="button"
              onClick={() => api.downloadProtectedFile('/api/admin/supabase-schema/008_security_rls_hardening.sql', '008_security_rls_hardening.sql')}
              className="inline-flex items-center gap-2 min-h-[42px] px-4 rounded-xl border border-rose-500/40 text-xs font-medium text-rose-700 dark:text-rose-300 hover:bg-rose-500/10"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Migration 008 (RLS Hardening)</span>
            </button>
            <button
              type="button"
              onClick={() => api.downloadProtectedFile('/api/admin/supabase-schema/all_migrations_001_008.sql', 'all_migrations_001_008.sql')}
              className="inline-flex items-center gap-2 min-h-[42px] px-4 rounded-xl border border-emerald-600/50 bg-emerald-500/10 text-xs font-semibold text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/20"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Pack complet SQL (001→008)</span>
            </button>
            <button
              type="button"
              disabled={migrating}
              onClick={handleRunMigrations}
              className="inline-flex items-center gap-2 min-h-[42px] px-4 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-semibold hover:opacity-90 disabled:opacity-50"
            >
              <Database className="w-3.5 h-3.5" />
              <span>{migrating ? 'Initialisation…' : 'Initialiser & Sync Cloud'}</span>
            </button>
            <button
              type="button"
              onClick={() => api.downloadProtectedFile('/api/compliance/export', 'genius-seo-rgpd-export.json')}
              className="inline-flex items-center gap-2 min-h-[42px] px-4 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export RGPD (JSON)</span>
            </button>
            {pruneMsg && <span className="text-xs text-teal-600 dark:text-teal-400">{pruneMsg}</span>}
          </div>

          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-100 dark:border-slate-800">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">Empreinte estimée par table cloud</h2>
            </div>
            <div className="overflow-x-auto gseo-scroll max-h-[420px]">
              <table className="w-full text-left text-xs">
                <thead className="text-slate-500 border-b border-slate-100 dark:border-slate-800">
                  <tr>
                    <th className="py-2.5 px-5 font-medium">Table</th>
                    <th className="py-2.5 px-4 font-medium text-right">Lignes</th>
                    <th className="py-2.5 px-4 font-medium text-right">Taille est.</th>
                    <th className="py-2.5 px-5 font-medium">Politique de rétention</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                  {infra.supabase.tableBreakdown.map((row) => (
                    <tr key={row.table}>
                      <td className="py-2.5 px-5 font-mono text-slate-900 dark:text-white">{row.table}</td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-600 dark:text-slate-300">{row.rows}</td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-900 dark:text-white">{row.estimatedKb} Ko</td>
                      <td className="py-2.5 px-5 text-slate-500">{row.retentionPolicy}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-5 space-y-3">
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">Connecteurs & Services Actifs</h2>
              <ul className="divide-y divide-slate-100 dark:divide-slate-800 text-xs gseo-scroll max-h-[380px] pr-1">
                <li className="py-2 flex justify-between"><span>IdentityProviderAdapter</span><span className="font-mono text-teal-600 dark:text-teal-400">{adaptersStatus.identity}</span></li>
                <li className="py-2 flex justify-between"><span>WhatsAdsIntegrationAdapter</span><span className="font-mono text-slate-500">{adaptersStatus.whatsads ? 'connecté' : 'mode local'}</span></li>
                <li className="py-2 flex justify-between"><span>GeniisIntegrationAdapter</span><span className="font-mono text-slate-500">{adaptersStatus.geniis ? 'connecté' : 'mode local'}</span></li>
                <li className="py-2 flex justify-between"><span>ProductEntitlementAdapter (Sites)</span><span className="font-mono text-slate-500">limite {adaptersStatus.planSitesQuota.limit}</span></li>
                {adaptersStatus.analyticsSources.map((src) => (
                  <li key={src.id} className="py-2 flex justify-between">
                    <span>{src.label}</span>
                    <span className="font-mono text-slate-500">{src.connected ? 'actif' : 'inactif'}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-base font-semibold text-slate-900 dark:text-white">Feature Flags</h2>
                {flagMsg && (
                  <span className="text-[11px] font-medium text-teal-600 dark:text-teal-400">
                    {flagMsg}
                  </span>
                )}
              </div>
              <div className="space-y-2">
                {Object.entries(flagsDraft).map(([flag, enabled]) => (
                  <div key={flag} className="flex items-center justify-between py-1 text-xs">
                    <span className="font-mono text-slate-700 dark:text-slate-300">{flag}</span>
                    <button
                      type="button"
                      disabled={togglingFlag === flag}
                      onClick={() => toggleFlag(flag)}
                      className={`min-h-[34px] px-3 rounded-lg font-medium disabled:opacity-60 ${
                        enabled
                          ? 'bg-teal-600/15 text-teal-700 dark:text-teal-300'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-500'
                      }`}
                    >
                      {togglingFlag === flag ? '…' : enabled ? 'Actif' : 'Désactivé'}
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </>
      )}

      {subTab === 'costs' && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs text-slate-500">
              Indicateurs de coûts et ressources calculés côté serveur en temps réel ({localeCurrency}).
            </p>
          </div>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            {[
              { label: 'Coût / 1 000 événements', usd: rc.costPer1kEventsUsd },
              { label: 'Coût / 1 000 URL crawlées', usd: rc.costPer1kCrawlsUsd },
              { label: 'Coût / requête SERP', usd: rc.costPerSerpQueryUsd },
              { label: 'Coût / mot-clé suivi', usd: rc.costPerKeywordTrackedUsd },
              { label: 'Coût / tâche IA', usd: rc.costPerAiTaskUsd },
              { label: 'Coût / rapport', usd: rc.costPerReportUsd },
              { label: 'Coût / site', usd: rc.costPerSiteUsd },
              { label: 'Coût / tenant', usd: rc.costPerTenantUsd },
              { label: 'Calcul serveur', usd: rc.computeUsd },
              { label: 'Stockage cloud', usd: rc.storageB2Usd },
              { label: 'Bande passante (trafic)', usd: rc.bandwidthUsd },
              { label: 'Tokens IA (30j)', val: rc.tokensUsed30d.toLocaleString('fr-FR') },
              { label: 'Taux de cache serveur', val: `${rc.cacheHitRatioPct}%` },
              { label: 'Coût fournisseurs', usd: rc.providerTotalUsd },
              { label: 'Marge estimée', val: `${rc.estimatedMarginPct}%` },
              { label: 'Seuil alerte budget', val: `${rc.budgetAlertPct}%` },
            ].map((item) => {
              const primaryVal =
                typeof item.usd === 'number'
                  ? formatMoneyConverted(item.usd, 'USD', localeCurrency, lang)
                  : item.val;
              return (
                <div key={item.label} className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-4">
                  <p className="text-[11px] text-slate-500">{item.label}</p>
                  <p className="font-mono tabular-nums text-lg font-semibold text-slate-900 dark:text-white mt-1">{primaryVal}</p>
                  {typeof item.usd === 'number' && localeCurrency !== 'USD' && (
                    <p className="font-mono text-[10px] text-slate-400 mt-0.5">≈ ${item.usd} USD</p>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {subTab === 'security' && (
        <div className="space-y-6">
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-5 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                  <KeyRound className="w-4 h-4 text-teal-500" />
                  <span>Vérification de propriété du site</span>
                </h2>
                <p className="text-xs text-slate-500 mt-1">
                  Une URL transmise par WhatsAds ou Geniis ne prouve pas à elle seule la propriété technique du domaine.
                </p>
              </div>
              <span className="text-xs font-medium text-teal-600 dark:text-teal-400">
                {site?.ownershipVerified ? 'Propriété vérifiée' : 'À vérifier'}
              </span>
            </div>

            <div className="flex flex-wrap gap-2 items-center">
              <select
                value={verifyMethod}
                onChange={(e) => setVerifyMethod(e.target.value as OwnershipVerification['method'])}
                className="min-h-[42px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-xs"
              >
                <option value="dns">Enregistrement DNS TXT</option>
                <option value="html_tag">Balise meta HTML</option>
                <option value="file">Fichier /genius-seo-verify.txt</option>
                <option value="wordpress">Plugin WordPress</option>
              </select>
              <button
                onClick={handleCreateChallenge}
                disabled={!site}
                className="min-h-[42px] px-4 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-medium"
              >
                Générer le jeton
              </button>
              <button
                onClick={handleMarkVerified}
                disabled={!site || verifying}
                className="min-h-[42px] px-4 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-medium inline-flex items-center gap-1.5 disabled:opacity-50"
              >
                <ShieldCheck className="w-3.5 h-3.5 text-teal-500" />
                <span>{verifying ? 'Vérification DNS/HTTP…' : 'Vérifier en direct'}</span>
              </button>
            </div>

            {verifyFeedback && (
              <p className={`text-xs ${verifyFeedback.ok ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400'}`}>
                {verifyFeedback.text}
              </p>
            )}

            {challenge && (
              <div className="p-3.5 rounded-xl bg-slate-950 text-teal-300 text-xs font-mono space-y-1">
                <p>{challenge.instruction}</p>
                <p className="text-slate-400">Statut : {challenge.status}</p>
              </div>
            )}
          </div>

          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                  <Users className="w-4 h-4 text-teal-500" />
                  <span>Membres, Rôles &amp; Dissociation de comptes</span>
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Les comptes WhatsAds, Geniis et Genuis SEO restent autonomes. La dissociation supprime uniquement le lien externe.
                </p>
              </div>
              {site && (site.externalSiteId || site.sourceProduct !== 'genius_seo') && (
                <button
                  type="button"
                  onClick={handleDisassociate}
                  className="inline-flex items-center gap-1.5 min-h-[38px] px-3.5 rounded-xl border border-rose-300 dark:border-rose-800 text-xs font-medium text-rose-700 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/30"
                >
                  <Link2Off className="w-3.5 h-3.5" />
                  <span>Dissocier liens externes ({site.siteName})</span>
                </button>
              )}
            </div>
            {securityMsg && <p className="text-xs text-teal-600 dark:text-teal-400">{securityMsg}</p>}
            {memberships.length === 0 ? (
              <p className="text-xs text-slate-500">Aucun accès membre supplémentaire enregistré pour cet espace.</p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs gseo-scroll max-h-[380px] pr-1">
                {memberships.map((m) => (
                  <div key={m.id} className="py-2.5 flex items-center justify-between gap-3">
                    <span className="font-mono text-slate-700 dark:text-slate-300 truncate">{m.userId}</span>
                    <select
                      value={m.role}
                      onChange={(e) => handleRoleChange(m.id, e.target.value as MembershipRecord['role'])}
                      className="min-h-[34px] rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2.5 text-xs"
                    >
                      <option value="owner">owner</option>
                      <option value="admin">admin</option>
                      <option value="editor">editor</option>
                      <option value="analyst">analyst</option>
                      <option value="viewer">viewer</option>
                    </select>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-100 dark:border-slate-800">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">Journal d’audit administrateur</h2>
            </div>
            <div className="divide-y divide-slate-100 dark:divide-slate-800/70 text-xs gseo-scroll max-h-[380px] pr-1">
              {adminAuditLogs.map((entry) => (
                <div key={entry.id} className="px-5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                  <div>
                    <span className="font-mono text-slate-900 dark:text-white">{entry.action}</span>
                    <span className="text-slate-400 mx-1.5">·</span>
                    <span className="text-slate-600 dark:text-slate-400">{entry.diffSummary}</span>
                  </div>
                  <span className="font-mono text-slate-500 shrink-0">{entry.actor}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {subTab === 'billing' && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] px-4 py-3">
            <div className="text-xs text-slate-600 dark:text-slate-300">
              <span className="font-semibold text-slate-900 dark:text-white">
                {lang === 'fr' ? 'Configuration tarifaire locale' : 'Local pricing configuration'}
              </span>
              <span className="text-slate-400 mx-1.5">·</span>
              <span>
                {lang === 'fr'
                  ? `Devise détectée : ${localeCurrency}. Saisissez vos prix directement en ${adminCurMeta.code} (${adminCurMeta.symbol}).`
                  : `Detected currency: ${localeCurrency}. Edit amounts directly in ${adminCurMeta.code} (${adminCurMeta.symbol}).`}
              </span>
            </div>
            <AdminCurrencySelect
              value={adminCurrency}
              localeCurrency={localeCurrency}
              lang={lang}
              onChange={(nextCur) => {
                adminCurrencyManualRef.current = true;
                setAdminCurrency(nextCur);
              }}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {plans.map((p) => (
              <div
                key={p.code}
                className={`rounded-2xl border p-5 bg-white dark:bg-[#0F1623] flex flex-col justify-between gap-3 ${
                  organization.planCode === p.code
                    ? 'border-teal-500'
                    : 'border-slate-200 dark:border-slate-800'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between text-xs text-slate-500">
                    <span>{p.audience}</span>
                    <span className="font-mono">v{p.version}</span>
                  </div>
                  <h3 className="text-lg font-semibold text-slate-900 dark:text-white mt-1">{p.name}</h3>
                  <p className="font-mono text-xl font-semibold text-teal-600 dark:text-teal-400 mt-2">{formatPlanPriceLabel(p.priceMonthlyLabel)}</p>
                  {p.code !== 'free' && (
                    <p className="font-mono text-xs text-slate-500 mt-0.5">
                      {p.annualBillingEnabled === false
                        ? 'Facturation annuelle désactivée'
                        : `Annuel : ${p.priceAnnualLabel ? formatPlanPriceLabel(p.priceAnnualLabel) : `-${p.annualDiscountPercent ?? 20}%`}`}
                    </p>
                  )}
                  <ul className="mt-4 space-y-1.5 text-xs text-slate-600 dark:text-slate-400 font-mono tabular-nums">
                    <li>{p.sitesLimit} sites</li>
                    <li>{p.crawlUrlsPerMonth.toLocaleString('fr-FR')} URL crawl/mois</li>
                    <li>{p.eventsPerMonth.toLocaleString('fr-FR')} events/mois</li>
                    <li>{p.storageB2Gb} Go de stockage cloud</li>
                    <li>{p.creditsIncluded} crédits IA/mois</li>
                    <li>{p.competitorsLimit ?? 5} concurrents suivis</li>
                    <li className={p.competitiveWatchEnabled === false ? 'text-rose-500' : 'text-teal-600 dark:text-teal-400'}>
                      Veille : {p.competitiveWatchEnabled === false ? 'Désactivée' : 'Active'}
                    </li>
                    <li className={p.manualSemanticInjectionEnabled === false ? 'text-slate-400' : 'text-emerald-600 dark:text-emerald-400'}>
                      Inj. manuelle : {p.manualSemanticInjectionEnabled === false ? 'Non' : 'Oui'}
                    </li>
                    <li className={p.autoSemanticInjectionEnabled ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-400'}>
                      Auto-inj. : {p.autoSemanticInjectionEnabled ? `${p.autoInjectionMonthlyLimit ?? 0}/mois` : 'Désactivée'}
                    </li>
                  </ul>
                </div>
                <button
                  type="button"
                  disabled={organization.planCode === p.code}
                  onClick={() => handleSwitchOrgPlan(p.code)}
                  className="min-h-[36px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50"
                >
                  {organization.planCode === p.code ? 'Plan actif' : 'Activer ce plan'}
                </button>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <form onSubmit={handleSavePlanConfig} className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-5 space-y-3 text-xs">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Administration dynamique des tarifs & quotas
                </h2>
                <span className="font-mono text-[11px] text-teal-600 dark:text-teal-400">
                  {adminCurMeta.code} ({adminCurMeta.symbol})
                </span>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <select
                  value={editingPlan}
                  onChange={(e) => setEditingPlan(e.target.value as PlanCode)}
                  className="min-h-[38px] rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2.5"
                >
                  {plans.map((p) => (
                    <option key={p.code} value={p.code}>{p.name} ({p.code})</option>
                  ))}
                </select>
                <input
                  value={planNameDraft}
                  onChange={(e) => setPlanNameDraft(e.target.value)}
                  placeholder="Nom affiché (ex: Professional)"
                  className="min-h-[38px] rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2.5"
                />
                <input
                  value={planAudienceDraft}
                  onChange={(e) => setPlanAudienceDraft(e.target.value)}
                  placeholder="Sous-titre / cible"
                  className="col-span-2 min-h-[38px] rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2.5"
                />
                <label className="space-y-1">
                  <span className="text-[10px] text-slate-500">
                    Prix mensuel ({adminCurMeta.symbol}) · Aperçu : {formatPlanPriceLabel(planPriceDraft || '0')}
                  </span>
                  <input
                    type="number"
                    min={0}
                    step={isZeroDecimalCurrency(adminCurrency) ? '1' : '0.01'}
                    value={planMonthlyNumText}
                    onFocus={() => {
                      monthlyPriceFocusedRef.current = true;
                    }}
                    onChange={(e) => {
                      const raw = e.target.value;
                      setPlanMonthlyNumText(raw);
                      const num = Number(raw);
                      if (raw.trim() === '' || !Number.isFinite(num) || num <= 0) {
                        setPlanPriceDraft(buildCanonicalPlanLabel(0, adminCurrency, 'monthly'));
                      } else {
                        setPlanPriceDraft(buildCanonicalPlanLabel(num, adminCurrency, 'monthly'));
                      }
                    }}
                    onBlur={() => {
                      monthlyPriceFocusedRef.current = false;
                      setPlanMonthlyNumText(formatLabelAmountForCurrency(planPriceDraft, adminCurrency));
                    }}
                    placeholder={isZeroDecimalCurrency(adminCurrency) ? 'Ex: 32000' : 'Ex: 49'}
                    title="Prix mensuel affiché et facturé"
                    className="w-full min-h-[38px] rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2.5 font-mono"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[10px] text-slate-500">
                    Prix annuel ({adminCurMeta.symbol}) · vide = remise auto
                  </span>
                  <input
                    type="number"
                    min={0}
                    step={isZeroDecimalCurrency(adminCurrency) ? '1' : '0.01'}
                    value={planAnnualNumText}
                    onFocus={() => {
                      annualPriceFocusedRef.current = true;
                    }}
                    onChange={(e) => {
                      const raw = e.target.value;
                      setPlanAnnualNumText(raw);
                      if (raw.trim() === '') {
                        setPlanAnnualPriceDraft('');
                        return;
                      }
                      const num = Number(raw);
                      if (Number.isFinite(num) && num > 0) {
                        setPlanAnnualPriceDraft(buildCanonicalPlanLabel(num, adminCurrency, 'annual'));
                      }
                    }}
                    onBlur={() => {
                      annualPriceFocusedRef.current = false;
                      setPlanAnnualNumText(formatLabelAmountForCurrency(planAnnualPriceDraft, adminCurrency));
                    }}
                    placeholder={isZeroDecimalCurrency(adminCurrency) ? 'Ex: 308000' : 'Auto (-%)'}
                    title="Laisser vide pour calcul automatique avec la remise"
                    className="w-full min-h-[38px] rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2.5 font-mono"
                  />
                </label>
                <input
                  type="number"
                  min={0}
                  max={80}
                  value={planAnnualDiscountDraft}
                  onChange={(e) => setPlanAnnualDiscountDraft(e.target.value)}
                  placeholder="Remise annuelle (%)"
                  title="Remise annuelle automatique en %"
                  className="min-h-[38px] rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2.5 font-mono"
                />
                <input
                  type="number"
                  min={1}
                  value={planSitesDraft}
                  onChange={(e) => setPlanSitesDraft(e.target.value)}
                  placeholder="Sites max"
                  title="Nombre maximum de sites connectés"
                  className="min-h-[38px] rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2.5 font-mono"
                />
                <input
                  type="number"
                  min={0}
                  value={planCreditsDraft}
                  onChange={(e) => setPlanCreditsDraft(e.target.value)}
                  placeholder="Crédits inclus"
                  title="Crédits Genuis inclus par mois"
                  className="min-h-[38px] rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2.5 font-mono"
                />
                <input
                  type="number"
                  min={0}
                  value={planCompetitorsLimitDraft}
                  onChange={(e) => setPlanCompetitorsLimitDraft(e.target.value)}
                  placeholder="Concurrents max"
                  title="Limite de concurrents suivis"
                  className="min-h-[38px] rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2.5 font-mono"
                />
                <input
                  type="number"
                  min={0}
                  value={planAutoInjectLimitDraft}
                  onChange={(e) => setPlanAutoInjectLimitDraft(e.target.value)}
                  placeholder="Auto-inj. / mois"
                  title="Quota mensuel d'auto-injection sécurisée"
                  className="col-span-2 min-h-[38px] rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2.5 font-mono"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[11px] font-medium text-slate-500">
                  Avantages affichés (1 ligne = 1 avantage · laisser vide pour liste auto selon quotas)
                </label>
                <textarea
                  rows={4}
                  value={planFeaturesDraft}
                  onChange={(e) => setPlanFeaturesDraft(e.target.value)}
                  placeholder={'Ex:\n5 sites connectés\n250 crédits IA / mois\nSupport prioritaire WhatsApp'}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 p-2.5 text-xs"
                />
              </div>
              <div className="space-y-1.5 pt-1 text-[11px] text-slate-700 dark:text-slate-300">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={planAnnualEnabledDraft}
                    onChange={(e) => setPlanAnnualEnabledDraft(e.target.checked)}
                    className="rounded border-slate-300 text-teal-600 focus:ring-teal-500"
                  />
                  <span>Activer l’option de facturation annuelle pour ce plan</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={planHighlightedDraft}
                    onChange={(e) => setPlanHighlightedDraft(e.target.checked)}
                    className="rounded border-slate-300 text-teal-600 focus:ring-teal-500"
                  />
                  <span>Mettre en avant ce plan (« Recommandé »)</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={planWatchEnabledDraft}
                    onChange={(e) => setPlanWatchEnabledDraft(e.target.checked)}
                    className="rounded border-slate-300 text-teal-600 focus:ring-teal-500"
                  />
                  <span>Activer la veille concurrentielle automatique</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={planManualInjectDraft}
                    onChange={(e) => setPlanManualInjectDraft(e.target.checked)}
                    className="rounded border-slate-300 text-teal-600 focus:ring-teal-500"
                  />
                  <span>Autoriser l’injection sémantique manuelle (1 clic + diff)</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={planAutoInjectDraft}
                    onChange={(e) => setPlanAutoInjectDraft(e.target.checked)}
                    className="rounded border-slate-300 text-teal-600 focus:ring-teal-500"
                  />
                  <span>Autoriser l’auto-injection sécurisée (Rollback Guard)</span>
                </label>
              </div>
              <button
                type="submit"
                className="min-h-[38px] px-4 rounded-lg bg-teal-600 hover:bg-teal-700 text-white font-medium"
              >
                Enregistrer (versionné)
              </button>
            </form>

            <form onSubmit={handleAdjustCredits} className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-5 space-y-3 text-xs">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                Ajustement manuel Genuis Credits
              </h2>
              <div className="grid grid-cols-3 gap-2.5">
                <input
                  type="number"
                  value={creditDelta}
                  onChange={(e) => setCreditDelta(e.target.value)}
                  placeholder="+100 ou -50"
                  className="min-h-[38px] rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2.5 font-mono"
                />
                <input
                  value={creditReason}
                  onChange={(e) => setCreditReason(e.target.value)}
                  placeholder="Motif d'audit"
                  className="col-span-2 min-h-[38px] rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2.5"
                />
              </div>
              <button
                type="submit"
                className="min-h-[38px] px-4 rounded-lg border border-slate-300 dark:border-slate-700 font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                Appliquer l’ajustement
              </button>
              {billingMsg && <p className="text-teal-600 dark:text-teal-400">{billingMsg}</p>}
            </form>
          </div>

          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-5 space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                  Catalogue dynamique : Packs de crédits &amp; Services payants
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Toute modification tarifaire ou bascule vers paiement direct s’applique immédiatement aux services, à la page Prix et au paiement FeexPay.
                </p>
              </div>
              {catalogMsg && (
                <span className="text-xs font-medium text-teal-600 dark:text-teal-400">
                  {catalogMsg}
                </span>
              )}
            </div>

            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Packs de crédits
                </h3>
                <button
                  type="button"
                  disabled={savingPacks}
                  onClick={handleSavePacks}
                  className="min-h-[34px] px-3.5 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold disabled:opacity-50"
                >
                  {savingPacks ? 'Synchronisation…' : 'Enregistrer les packs'}
                </button>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3 text-xs">
                {packsDraft.map((pack, idx) => (
                  <div
                    key={pack.id}
                    className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 p-3 space-y-2.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[11px] text-slate-500">{pack.id}</span>
                      <label className="inline-flex items-center gap-1.5 cursor-pointer text-[11px]">
                        <input
                          type="checkbox"
                          checked={pack.enabled}
                          onChange={(e) =>
                            setPacksDraft((prev) =>
                              prev.map((item, i) => (i === idx ? { ...item, enabled: e.target.checked } : item))
                            )
                          }
                          className="rounded border-slate-300 text-teal-600 focus:ring-teal-500"
                        />
                        <span>Actif</span>
                      </label>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <label className="space-y-1">
                        <span className="text-[10px] text-slate-500">Crédits</span>
                        <input
                          type="number"
                          min={10}
                          value={pack.credits}
                          onChange={(e) =>
                            setPacksDraft((prev) =>
                              prev.map((item, i) =>
                                i === idx ? { ...item, credits: Number(e.target.value) } : item
                              )
                            )
                          }
                          className="w-full min-h-[34px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 font-mono"
                        />
                      </label>
                      <label className="space-y-1">
                        <span className="text-[10px] text-slate-500">
                          Prix ({adminCurMeta.symbol})
                        </span>
                        <CurrencyAmountInput
                          usdValue={pack.priceUsd}
                          currency={adminCurrency}
                          minUsd={1}
                          onChangeUsd={(usd) =>
                            setPacksDraft((prev) =>
                              prev.map((item, i) => (i === idx ? { ...item, priceUsd: usd } : item))
                            )
                          }
                          className="w-full min-h-[34px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 font-mono"
                        />
                        {adminCurrency !== 'USD' && (
                          <span className="block text-[10px] font-mono text-slate-400">≈ ${pack.priceUsd}</span>
                        )}
                      </label>
                    </div>
                    <label className="block space-y-1">
                      <span className="text-[10px] text-slate-500">Remise / Bonus (ex: -31%)</span>
                      <input
                        value={pack.bonusLabel || ''}
                        onChange={(e) =>
                          setPacksDraft((prev) =>
                            prev.map((item, i) =>
                              i === idx ? { ...item, bonusLabel: e.target.value } : item
                            )
                          )
                        }
                        className="w-full min-h-[34px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2"
                      />
                    </label>
                  </div>
                ))}
              </div>
            </div>

            <div className="space-y-3 border-t border-slate-100 dark:border-slate-800 pt-4">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                Services &amp; fonctionnalités payantes
              </h3>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="text-slate-500 border-b border-slate-100 dark:border-slate-800">
                    <tr>
                      <th className="py-2 pr-3 font-medium">Service</th>
                      <th className="py-2 px-2 font-medium">Mode de facturation</th>
                      <th className="py-2 px-2 font-medium">Prix ({adminCurMeta.symbol})</th>
                      <th className="py-2 px-2 font-medium">Coût crédits</th>
                      <th className="py-2 px-2 font-medium">Actif</th>
                      <th className="py-2 pl-2 font-medium text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                    {servicesDraft.map((service) => (
                      <tr key={service.id}>
                        <td className="py-2.5 pr-3">
                          <p className="font-medium text-slate-900 dark:text-white">{service.labelFr}</p>
                          <p className="text-[11px] text-slate-500 font-mono">{service.id}</p>
                        </td>
                        <td className="py-2.5 px-2">
                          <select
                            value={service.billingMode}
                            onChange={(e) =>
                              setServicesDraft((prev) =>
                                prev.map((s) =>
                                  s.id === service.id
                                    ? { ...s, billingMode: e.target.value as PaidServiceBillingMode }
                                    : s
                                )
                              )
                            }
                            className="min-h-[34px] rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2"
                          >
                            <option value="included">Inclus gratuit</option>
                            <option value="credits">Crédits Genuis</option>
                            <option value="direct_payment">Paiement direct FeexPay</option>
                          </select>
                        </td>
                        <td className="py-2.5 px-2">
                          <CurrencyAmountInput
                            usdValue={service.priceUsd}
                            currency={adminCurrency}
                            minUsd={0}
                            onChangeUsd={(usd) =>
                              setServicesDraft((prev) =>
                                prev.map((s) => (s.id === service.id ? { ...s, priceUsd: usd } : s))
                              )
                            }
                            className="w-28 min-h-[34px] rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2 font-mono"
                          />
                          {adminCurrency !== 'USD' && (
                            <span className="block text-[10px] font-mono text-slate-400 mt-0.5">≈ ${service.priceUsd}</span>
                          )}
                        </td>
                        <td className="py-2.5 px-2">
                          <input
                            type="number"
                            min={0}
                            value={service.creditsCost}
                            onChange={(e) =>
                              setServicesDraft((prev) =>
                                prev.map((s) =>
                                  s.id === service.id ? { ...s, creditsCost: Number(e.target.value) } : s
                                )
                              )
                            }
                            className="w-20 min-h-[34px] rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2 font-mono"
                          />
                        </td>
                        <td className="py-2.5 px-2">
                          <input
                            type="checkbox"
                            checked={service.enabled}
                            onChange={(e) =>
                              setServicesDraft((prev) =>
                                prev.map((s) =>
                                  s.id === service.id ? { ...s, enabled: e.target.checked } : s
                                )
                              )
                            }
                            className="rounded border-slate-300 text-teal-600 focus:ring-teal-500"
                          />
                        </td>
                        <td className="py-2.5 pl-2 text-right">
                          <button
                            type="button"
                            disabled={savingServiceId === service.id}
                            onClick={() => handleSaveService(service)}
                            className="min-h-[32px] px-3 rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900 font-medium text-[11px] hover:opacity-90 disabled:opacity-50"
                          >
                            {savingServiceId === service.id ? '…' : 'Enregistrer'}
                          </button>
                        </td>
                      </tr>
                    ))}
                    {servicesDraft.length === 0 && (
                      <tr>
                        <td colSpan={6} className="py-4 text-center text-slate-500">
                          Aucun service configurable chargé.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          <AdminFeatureStudioPanel
            lang={lang}
            plans={plans}
            initialCatalog={planFeatureCatalog}
            featureFlags={featureFlags}
            localeCurrency={adminCurrency}
            onSaved={() => onRefresh()}
          />

          <AdminPricingMatrixPanel
            lang={lang}
            initialMatrix={pricingMatrix}
            localeCurrency={adminCurrency}
            onSaved={() => onRefresh()}
          />

          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-5 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                  <CreditCard className="w-4 h-4 text-teal-500" />
                  <span>Passerelles de paiement (FeexPay · Crypto MetaMask/Trust Wallet · Virement)</span>
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Webhooks et transitions idempotentes (confirmed · pending · failed · expired · duplicate · refunded).
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => openFeexPayWith({ kind: 'credits_pack', creditsAmount: 1500 })}
                  className="inline-flex items-center gap-1.5 min-h-[36px] px-3.5 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold transition-colors"
                >
                  <Smartphone className="w-3.5 h-3.5" />
                  <span>{lang === 'fr' ? 'Payer avec FeexPay' : 'Pay with FeexPay'}</span>
                </button>
                <span className="font-mono text-xs tabular-nums text-slate-500">
                  {paymentTransactions.length} transaction(s)
                </span>
              </div>
            </div>

            <form onSubmit={handleCreateCheckout} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-7 gap-2.5 text-xs">
              <select
                value={payProvider}
                onChange={(e) => setPayProvider(e.target.value as PaymentProvider)}
                className="min-h-[38px] rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2.5"
              >
                <option value="feexpay">FeexPay (Mobile Money / Carte)</option>
                <option value="crypto_metamask">Crypto (MetaMask)</option>
                <option value="crypto_trustwallet">Crypto (Trust Wallet)</option>
                <option value="bank_transfer">Virement bancaire validé</option>
              </select>
              <select
                value={payKind}
                onChange={(e) => {
                  const nextKind = e.target.value as 'subscription' | 'credits_pack';
                  setPayKind(nextKind);
                  if (nextKind === 'subscription') {
                    const matched = plans.find((p) => p.code === payPlan);
                    if (matched) {
                      const usd = getEffectivePlanPricing(matched, 'monthly').monthlyUsd;
                      if (usd > 0) setPayAmountUsd(String(Math.max(1, Math.round(usd))));
                      setPayCredits(String(matched.creditsIncluded));
                    }
                  }
                }}
                className="min-h-[38px] rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2.5"
              >
                <option value="subscription">Abonnement plan</option>
                <option value="credits_pack">Pack de crédits</option>
              </select>
              <select
                value={payPlan}
                disabled={payKind !== 'subscription'}
                onChange={(e) => {
                  const nextPlan = e.target.value as PlanCode;
                  setPayPlan(nextPlan);
                  const matched = plans.find((p) => p.code === nextPlan);
                  if (matched) {
                    const usd = getEffectivePlanPricing(matched, 'monthly').monthlyUsd;
                    if (usd > 0) setPayAmountUsd(String(Math.max(1, Math.round(usd))));
                    setPayCredits(String(matched.creditsIncluded));
                  }
                }}
                className="min-h-[38px] rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2.5 disabled:opacity-50"
              >
                {plans.map((p) => (
                  <option key={p.code} value={p.code}>{p.name}</option>
                ))}
              </select>
              <CurrencyAmountInput
                usdValue={Number(payAmountUsd) || 0}
                currency={adminCurrency}
                minUsd={1}
                onChangeUsd={(usd) => setPayAmountUsd(String(usd))}
                placeholder={`Montant (${adminCurMeta.symbol})`}
                title={`Montant saisi en ${adminCurMeta.code} (${adminCurMeta.symbol})`}
                className="min-h-[38px] rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2.5 font-mono"
              />
              <input
                type="number"
                min={0}
                value={payCredits}
                onChange={(e) => setPayCredits(e.target.value)}
                placeholder="Crédits alloués"
                className="min-h-[38px] rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2.5 font-mono"
              />
              <input
                value={payProvider.startsWith('crypto_') ? payWalletNetwork : payIdempotencyKey}
                onChange={(e) =>
                  payProvider.startsWith('crypto_')
                    ? setPayWalletNetwork(e.target.value)
                    : setPayIdempotencyKey(e.target.value)
                }
                placeholder={payProvider.startsWith('crypto_') ? 'Adresse Wallet USDT/ETH' : 'Clé idempotence'}
                className="min-h-[38px] rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2.5 font-mono"
              />
              <button
                type="submit"
                disabled={payLoading}
                className="min-h-[38px] px-4 rounded-lg bg-teal-600 hover:bg-teal-700 text-white font-medium disabled:opacity-50"
              >
                {payLoading ? 'Initiation…' : 'Initier paiement'}
              </button>
            </form>

            {payMsg && <p className="text-xs text-teal-600 dark:text-teal-400">{payMsg}</p>}

            <div className="overflow-x-auto border-t border-slate-100 dark:border-slate-800 pt-3 gseo-scroll max-h-[420px]">
              <table className="w-full text-left text-xs">
                <thead className="text-slate-500 border-b border-slate-100 dark:border-slate-800">
                  <tr>
                    <th className="py-2 pr-3 font-medium">Fournisseur</th>
                    <th className="py-2 px-3 font-medium">Plan & Montant</th>
                    <th className="py-2 px-3 font-medium">Idempotence</th>
                    <th className="py-2 px-3 font-medium">Statut</th>
                    <th className="py-2 pl-3 font-medium text-right">Actions admin</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                  {paymentTransactions.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-4 text-center text-slate-500">
                        Aucune transaction enregistrée pour le moment.
                      </td>
                    </tr>
                  ) : (
                    paymentTransactions.map((tx) => (
                      <tr key={tx.id}>
                        <td className="py-2.5 pr-3">
                          <p className="font-medium text-slate-900 dark:text-white flex items-center gap-1.5">
                            <span>{tx.provider}</span>
                            {tx.operatorId && (
                              <span className="text-[10px] font-mono text-teal-600 dark:text-teal-400">
                                {tx.operatorId}
                              </span>
                            )}
                            {tx.feexpayMode && (
                              <span className="text-[10px] font-mono text-slate-400">
                                ({tx.feexpayMode})
                              </span>
                            )}
                          </p>
                          <p className="text-[11px] text-slate-500 font-mono">
                            {tx.referenceCode}
                            {tx.phoneMasked ? ` · ${tx.phoneMasked}` : ''}
                          </p>
                          {tx.externalReference && (
                            <p className="text-[10px] text-slate-400 font-mono truncate max-w-[200px]">
                              Ref: {tx.externalReference}
                            </p>
                          )}
                        </td>
                        <td className="py-2.5 px-3 font-mono tabular-nums text-slate-700 dark:text-slate-300">
                          {tx.planCode || 'Crédits'} · {formatMoneyConverted(tx.amountUsd, 'USD', localeCurrency, lang)} ({tx.creditsAmount || 0} cr.)
                        </td>
                        <td className="py-2.5 px-3 font-mono text-[11px] text-slate-500">
                          {tx.idempotencyKey}
                        </td>
                        <td className="py-2.5 px-3 font-mono text-[11px]">
                          <span
                            className={
                              tx.status === 'confirmed'
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : tx.status === 'refunded' || tx.status === 'failed'
                                  ? 'text-rose-600 dark:text-rose-400'
                                  : 'text-amber-600 dark:text-amber-400'
                            }
                          >
                            {tx.status}
                          </span>
                        </td>
                        <td className="py-2.5 pl-3 text-right">
                          <div className="inline-flex flex-wrap justify-end gap-1">
                            {(tx.status === 'pending' || tx.status === 'failed' || tx.status === 'expired') &&
                              (tx.kind !== 'expert_mission' || tx.idempotencyKey.startsWith('mission_')) && (
                              <button
                                type="button"
                                onClick={() => {
                                  const derivedMissionId =
                                    tx.kind === 'expert_mission' && tx.idempotencyKey.startsWith('mission_')
                                      ? tx.idempotencyKey.slice('mission_'.length)
                                      : undefined;
                                  openFeexPayWith({
                                    kind: tx.kind,
                                    planCode: tx.planCode,
                                    billingCycle: tx.billingCycle,
                                    creditsAmount: tx.creditsAmount,
                                    serviceId: tx.serviceId,
                                    mission: derivedMissionId
                                      ? {
                                          id: derivedMissionId,
                                          title: `Mission ${tx.referenceCode}`,
                                          priceUsd: tx.amountUsd,
                                        }
                                      : undefined,
                                  });
                                }}
                                className="px-2 py-1 rounded bg-teal-600 hover:bg-teal-700 text-white text-[10px] font-semibold"
                              >
                                Payer
                              </button>
                            )}
                            {(['confirmed', 'pending', 'failed', 'expired', 'duplicate', 'refunded'] as const).map((st) => (
                              <button
                                key={st}
                                type="button"
                                disabled={tx.status === st}
                                onClick={() => handlePaymentStatusAction(tx.id, st)}
                                className="px-2 py-1 rounded border border-slate-200 dark:border-slate-700 text-[10px] font-mono text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40"
                              >
                                {st}
                              </button>
                            ))}
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">Journal des Crédits Genuis (remboursement auto si échec)</h2>
              <span className="font-mono text-xs tabular-nums text-teal-600 dark:text-teal-400">Solde : {organization.creditsBalance}</span>
            </div>
            <div className="divide-y divide-slate-100 dark:divide-slate-800/70 text-xs gseo-scroll max-h-[380px] pr-1">
              {creditTransactions.slice(0, 8).map((tx) => (
                <div key={tx.id} className="px-5 py-3 flex items-center justify-between gap-2">
                  <div>
                    <p className="text-slate-900 dark:text-white font-medium">{tx.action}</p>
                    <p className="text-slate-500 text-[11px]">{tx.model || 'Système'} · {tx.status === 'refunded' ? 'Remboursé' : 'Validé'}</p>
                  </div>
                  <span className="font-mono tabular-nums text-slate-700 dark:text-slate-300">
                    {tx.status === 'refunded' ? '0' : `-${tx.actualCredits}`} crédits
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {subTab === 'report' && (
        <article className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-6 space-y-6 text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
          <div className="flex items-start gap-3">
            <FileText className="w-5 h-5 text-teal-500 shrink-0 mt-0.5" />
            <div>
              <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
                Rapport complet — Architecture Genuis SEO V1.1
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Architecture unifiée : 5 innovations GEO/Proof-of-Index/Zero-Party/Give-to-Get/Diff-Guard, connecteurs officiels, 10 outils Geniis et WhatsAds sécurisé.
              </p>
            </div>
          </div>

          <section className="space-y-2">
            <h3 className="text-base font-semibold text-slate-900 dark:text-white">1. Stratégie performance &amp; économie de bande passante</h3>
            <ul className="list-disc pl-5 space-y-1.5 text-xs sm:text-sm">
              <li><strong>Médias optimisés hors base principale :</strong> médias, PDF et exports d’audit sont stockés dans le coffre médias dédié avec liens sécurisés.</li>
              <li><strong>Agrégations journalières &amp; purge automatique 7j :</strong> les statistiques sont consolidées chaque jour pour garder une consultation instantanée.</li>
              <li><strong>Cache serveur &amp; diffusion accélérée :</strong> cache en mémoire côté serveur et mise en cache intelligente des réponses fréquentes.</li>
            </ul>
          </section>

          <section className="space-y-2">
            <h3 className="text-base font-semibold text-slate-900 dark:text-white">2. Sécurité &amp; séparation stricte de l’écosystème</h3>
            <p className="text-xs sm:text-sm">
              Les 3 plateformes (Genuis SEO, WhatsAds, Geniis) restent indépendantes avec vérification cryptographique anti-rejeu, protection SSRF, 10 outils Geniis contrôlés (validation humaine requise) et journalisation sans fuite de jeton.
            </p>
          </section>
        </article>
      )}
      <FeexPayModal
        open={feexPayOpen}
        onClose={() => setFeexPayOpen(false)}
        lang={lang}
        plans={plans}
        creditPacks={packsDraft}
        paidServices={servicesDraft}
        defaultKind={feexPayDefaults.kind}
        defaultPlanCode={feexPayDefaults.planCode}
        defaultBillingCycle={feexPayDefaults.billingCycle}
        defaultCreditsAmount={feexPayDefaults.creditsAmount}
        defaultServiceId={feexPayDefaults.serviceId}
        mission={feexPayDefaults.mission}
        onSuccess={(tx) => {
          setPayMsg(
            lang === 'fr'
              ? `Paiement FeexPay confirmé (${tx.referenceCode}).`
              : `FeexPay payment confirmed (${tx.referenceCode}).`
          );
          onRefresh();
        }}
      />
    </div>
  );
};
