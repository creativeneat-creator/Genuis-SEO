import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  CreditCard,
  ExternalLink,
  Globe,
  Loader2,
  Lock,
  Phone,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Sparkles,
  X,
  XCircle,
} from 'lucide-react';
import type { CreditPackConfig, Lang, PaidServiceConfig, PaymentTransactionRecord, PlanCode, PlanConfig, PlanFeatureCatalogItem } from '../../shared/types';
import { api } from '../lib/api';
import { formatMoneyConverted } from '../../shared/worldData';
import { DEFAULT_CREDIT_PACKS, getEffectivePlanPricing, type BillingCycle } from '../../shared/pricing';
import { isFeaturePromoActive } from '../../shared/planFeatures';
import { useLocale } from '../lib/locale';

type FeexPayConfigPayload = Awaited<ReturnType<typeof api.getFeexPayConfig>>;
type FeexPayCountryCode = FeexPayConfigPayload['countries'][number]['code'];

export interface FeexPayModalProps {
  open: boolean;
  onClose: () => void;
  lang: Lang;
  plans: PlanConfig[];
  featureCatalog?: PlanFeatureCatalogItem[];
  creditPacks?: CreditPackConfig[];
  paidServices?: PaidServiceConfig[];
  defaultKind?: 'subscription' | 'credits_pack' | 'expert_mission' | 'service_purchase' | 'addon_purchase';
  defaultPlanCode?: PlanCode;
  defaultBillingCycle?: BillingCycle;
  defaultCreditsAmount?: number;
  defaultServiceId?: string;
  defaultAddonFeatureId?: string;
  mission?: { id: string; title: string; priceUsd: number };
  customerEmail?: string;
  onSuccess?: (tx: PaymentTransactionRecord) => void;
}

type Step = 'select' | 'pending' | 'confirmed' | 'failed';

function formatXof(amount: number, currency: 'XOF' | 'XAF' = 'XOF'): string {
  return `${Math.round(amount).toLocaleString('fr-FR')} ${currency === 'XAF' ? 'FCFA' : 'FCFA'}`;
}

const PaymentCountdown: React.FC<{ deadlineMs: number }> = ({ deadlineMs }) => {
  const [remaining, setRemaining] = useState<number>(() =>
    Math.max(0, Math.ceil((deadlineMs - Date.now()) / 1000))
  );

  useEffect(() => {
    const update = () => setRemaining(Math.max(0, Math.ceil((deadlineMs - Date.now()) / 1000)));
    update();
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        update();
      }
    }, 1000);
    const onVisibility = () => {
      if (document.visibilityState === 'visible') update();
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [deadlineMs]);

  return (
    <span className="font-mono tabular-nums text-slate-900 dark:text-white">
      {Math.floor(remaining / 60)}:{String(remaining % 60).padStart(2, '0')}
    </span>
  );
};

export const FeexPayModal: React.FC<FeexPayModalProps> = ({
  open,
  onClose,
  lang,
  plans,
  featureCatalog: featureCatalogProp,
  creditPacks: creditPacksProp,
  paidServices: paidServicesProp,
  defaultKind = 'credits_pack',
  defaultPlanCode = 'professional',
  defaultBillingCycle = 'monthly',
  defaultCreditsAmount = 1500,
  defaultServiceId,
  defaultAddonFeatureId,
  mission,
  customerEmail,
  onSuccess,
}) => {
  const isFr = lang === 'fr';
  const { countryCode: localeCountry, currency: localeCurrency } = useLocale();

  const [config, setConfig] = useState<FeexPayConfigPayload | null>(null);
  const [fetchedPacks, setFetchedPacks] = useState<CreditPackConfig[] | null>(null);
  const [fetchedServices, setFetchedServices] = useState<PaidServiceConfig[] | null>(null);
  const [fetchedCatalog, setFetchedCatalog] = useState<PlanFeatureCatalogItem[] | null>(null);
  const [loadingCfg, setLoadingCfg] = useState(false);

  const [kind, setKind] = useState<'subscription' | 'credits_pack' | 'expert_mission' | 'service_purchase' | 'addon_purchase'>(
    mission ? 'expert_mission' : defaultKind
  );
  const [planCode, setPlanCode] = useState<PlanCode>(defaultPlanCode);
  const [billingCycle, setBillingCycle] = useState<BillingCycle>(defaultBillingCycle);
  const [creditsAmount, setCreditsAmount] = useState<number>(defaultCreditsAmount);
  const [serviceId, setServiceId] = useState<string>(defaultServiceId || '');
  const [addonFeatureId, setAddonFeatureId] = useState<string>(defaultAddonFeatureId || '');

  const [country, setCountry] = useState<FeexPayCountryCode>('BJ');
  const [operatorId, setOperatorId] = useState<string>('mtn_bj');
  const [phone, setPhone] = useState<string>('');
  const [firstName, setFirstName] = useState<string>('');
  const [lastName, setLastName] = useState<string>('');
  const [email, setEmail] = useState<string>(customerEmail || '');
  const [otp, setOtp] = useState<string>('');
  const [company, setCompany] = useState<string>('');

  const [step, setStep] = useState<Step>('select');
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [tx, setTx] = useState<PaymentTransactionRecord | null>(null);
  const [remoteRef, setRemoteRef] = useState<string | undefined>();
  const [paymentUrl, setPaymentUrl] = useState<string | undefined>();
  const [pendingDeadlineMs, setPendingDeadlineMs] = useState<number>(() => Date.now() + 120_000);
  const [pollWarning, setPollWarning] = useState<string>('');
  const [checkingManual, setCheckingManual] = useState(false);
  const pollTimerRef = useRef<number | null>(null);

  const clearPoller = () => {
    if (pollTimerRef.current !== null) {
      window.clearInterval(pollTimerRef.current);
      pollTimerRef.current = null;
    }
  };

  useEffect(() => {
    if (!open) {
      clearPoller();
      return;
    }
    setStep('select');
    setErrorMsg('');
    setTx(null);
    setRemoteRef(undefined);
    setPaymentUrl(undefined);
    setPollWarning('');
    setKind(mission ? 'expert_mission' : defaultKind);
    setPlanCode(defaultPlanCode);
    setBillingCycle(defaultBillingCycle);
    setCreditsAmount(defaultCreditsAmount);
    setServiceId(defaultServiceId || '');
    setAddonFeatureId(defaultAddonFeatureId || '');
    setEmail(customerEmail || '');
    setOtp('');

    setLoadingCfg(true);
    Promise.all([
      api.getFeexPayConfig(),
      !creditPacksProp?.length || !paidServicesProp?.length || !featureCatalogProp?.length ? api.getPublicPlans().catch(() => null) : Promise.resolve(null),
    ])
      .then(([cfg, pub]) => {
        setConfig(cfg);
        if (pub?.creditPacks?.length) setFetchedPacks(pub.creditPacks);
        if (pub?.paidServices?.length) setFetchedServices(pub.paidServices);
        if (pub?.featureCatalog?.length) setFetchedCatalog(pub.featureCatalog);
        const matchCountry = cfg.countries.find((c) => c.code === localeCountry)?.code || 'BJ';
        setCountry(matchCountry);
        const firstOp = cfg.operators.find((o) => o.country === matchCountry) || cfg.operators[0];
        if (firstOp) setOperatorId(firstOp.id);
      })
      .catch(() => setConfig(null))
      .finally(() => setLoadingCfg(false));

    return () => clearPoller();
  }, [open, mission, defaultKind, defaultPlanCode, defaultBillingCycle, defaultCreditsAmount, defaultServiceId, defaultAddonFeatureId, customerEmail, localeCountry]);

  useEffect(() => {
    if (step !== 'pending' || !tx?.id) {
      clearPoller();
      return;
    }
    const deadlineMs = Date.now() + 120_000;
    setPendingDeadlineMs(deadlineMs);
    setPollWarning('');
    let cancelled = false;
    let inFlight = false;
    let consecutiveErrors = 0;

    const pollOnce = () => {
      if (cancelled || Date.now() >= deadlineMs) {
        clearPoller();
        return;
      }
      if (document.visibilityState !== 'visible' || inFlight) return;
      inFlight = true;
      api
        .checkFeexPayPaymentStatus(tx.id)
        .then((res) => {
          if (cancelled) return;
          consecutiveErrors = 0;
          setPollWarning('');
          setTx(res.transaction);
          if (res.remoteStatus === 'SUCCESSFUL' || res.transaction.status === 'confirmed') {
            clearPoller();
            setStep('confirmed');
            onSuccess?.(res.transaction);
          } else if (res.remoteStatus === 'FAILED' || res.remoteStatus === 'CANCELLED' || res.transaction.status === 'failed') {
            clearPoller();
            setErrorMsg(res.reason || res.transaction.failureReason || (isFr ? 'Transaction refusée ou annulée.' : 'Payment declined or cancelled.'));
            setStep('failed');
          }
        })
        .catch(() => {
          if (cancelled) return;
          consecutiveErrors += 1;
          if (consecutiveErrors >= 3) {
            setPollWarning(
              isFr
                ? 'Réseau instable pendant la vérification automatique. Utilisez « Vérifier le statut maintenant ».'
                : 'Unstable connection during automatic verification. Use "Check status now".'
            );
          }
        })
        .finally(() => {
          inFlight = false;
        });
    };

    pollTimerRef.current = window.setInterval(pollOnce, 4500);
    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        pollOnce();
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);

    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', onVisibilityChange);
      clearPoller();
    };
  }, [step, tx?.id, isFr, onSuccess]);

  const paidPlans = useMemo(
    () => plans.filter((p) => p.code !== 'free' && getEffectivePlanPricing(p, 'monthly').totalUsd > 0),
    [plans]
  );

  const countryOperators = useMemo(
    () => (config?.operators || []).filter((o) => o.country === country),
    [config, country]
  );

  const selectedOperator = useMemo(
    () => (config?.operators || []).find((o) => o.id === operatorId) || countryOperators[0],
    [config, operatorId, countryOperators]
  );

  const activeCreditPacks = useMemo(() => {
    const src = creditPacksProp?.length ? creditPacksProp : fetchedPacks?.length ? fetchedPacks : DEFAULT_CREDIT_PACKS;
    return src.filter((p) => p.enabled);
  }, [creditPacksProp, fetchedPacks]);

  const directPaidServices = useMemo(() => {
    const src = paidServicesProp?.length ? paidServicesProp : fetchedServices || [];
    return src.filter((s) => s.enabled && s.billingMode === 'direct_payment' && s.priceUsd > 0);
  }, [paidServicesProp, fetchedServices]);

  const purchasableAddons = useMemo(() => {
    const src = featureCatalogProp?.length ? featureCatalogProp : fetchedCatalog || [];
    return src.filter((f) => !f.archived && typeof f.addonPriceUsd === 'number' && f.addonPriceUsd > 0);
  }, [featureCatalogProp, fetchedCatalog]);

  useEffect(() => {
    if (kind === 'service_purchase' && !serviceId && directPaidServices[0]) {
      setServiceId(directPaidServices[0].id);
    }
    if (kind === 'addon_purchase' && !addonFeatureId && purchasableAddons[0]) {
      setAddonFeatureId(purchasableAddons[0].id);
    }
  }, [kind, serviceId, directPaidServices, addonFeatureId, purchasableAddons]);

  const selectedAddon = useMemo(
    () => purchasableAddons.find((a) => a.id === addonFeatureId || a.key === addonFeatureId) || purchasableAddons[0],
    [purchasableAddons, addonFeatureId]
  );

  const selectedAddonPriceUsd = useMemo(() => {
    if (!selectedAddon?.addonPriceUsd) return 0;
    return isFeaturePromoActive(selectedAddon)
      ? Math.max(1, Number((selectedAddon.addonPriceUsd * 0.5).toFixed(2)))
      : selectedAddon.addonPriceUsd;
  }, [selectedAddon]);

  const selectedAmountUsd = useMemo(() => {
    if (kind === 'expert_mission' && mission) return mission.priceUsd;
    if (kind === 'credits_pack') {
      return activeCreditPacks.find((p) => p.credits === creditsAmount)?.priceUsd ?? activeCreditPacks[0]?.priceUsd ?? 29;
    }
    if (kind === 'service_purchase') {
      return directPaidServices.find((s) => s.id === serviceId)?.priceUsd ?? directPaidServices[0]?.priceUsd ?? 0;
    }
    if (kind === 'addon_purchase') {
      return selectedAddonPriceUsd;
    }
    const p = paidPlans.find((pl) => pl.code === planCode);
    return getEffectivePlanPricing(p, billingCycle).totalUsd;
  }, [kind, mission, creditsAmount, activeCreditPacks, directPaidServices, serviceId, selectedAddonPriceUsd, paidPlans, planCode, billingCycle]);

  const activeFxRate =
    selectedOperator?.currency === 'XAF'
      ? config?.fxRateXaf || config?.fxRateXof || 610
      : config?.fxRateXof || 610;

  const selectedAmountXof = Math.max(
    selectedOperator?.minAmount || 100,
    Math.round(selectedAmountUsd * activeFxRate)
  );

  const itemSummary = useMemo(() => {
    if (kind === 'expert_mission' && mission) return mission.title;
    if (kind === 'credits_pack') {
      return isFr ? `Pack de ${creditsAmount.toLocaleString('fr-FR')} crédits` : `${creditsAmount.toLocaleString('en-US')} credits pack`;
    }
    if (kind === 'service_purchase') {
      const svc = directPaidServices.find((s) => s.id === serviceId) || directPaidServices[0];
      return svc ? (isFr ? svc.labelFr : svc.labelEn) : isFr ? 'Service payant' : 'Paid service';
    }
    if (kind === 'addon_purchase') {
      return selectedAddon
        ? `${isFr ? 'Option' : 'Add-on'} : ${isFr ? selectedAddon.labelFr : selectedAddon.labelEn || selectedAddon.labelFr}`
        : isFr ? 'Option à la carte' : 'Plan add-on';
    }
    const p = paidPlans.find((pl) => pl.code === planCode);
    const pr = getEffectivePlanPricing(p, billingCycle);
    const cycleText = pr.cycle === 'annual' ? (isFr ? 'Annuel' : 'Annual') : isFr ? 'Mensuel' : 'Monthly';
    return p ? `${isFr ? 'Abonnement' : 'Subscription'} ${p.name} (${cycleText})` : 'Abonnement';
  }, [kind, mission, creditsAmount, directPaidServices, serviceId, selectedAddon, paidPlans, planCode, billingCycle, isFr]);

  if (!open) return null;

  const handleSelectCountry = (code: FeexPayCountryCode) => {
    setCountry(code);
    setErrorMsg('');
    const ops = (config?.operators || []).filter((o) => o.country === code);
    if (ops[0]) setOperatorId(ops[0].id);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedOperator) return;
    setErrorMsg('');

    const digits = phone.replace(/\D/g, '');
    const isCard = selectedOperator.id === 'card_intl';
    const cleanFirst = firstName.trim();
    const cleanLast = lastName.trim();
    const cleanEmail = email.trim();

    if (!cleanFirst || !cleanLast) {
      setErrorMsg(
        isFr
          ? 'Veuillez renseigner votre prénom et votre nom (requis par FeexPay).'
          : 'Please enter both your first and last name (required by FeexPay).'
      );
      return;
    }
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setErrorMsg(
        isFr
          ? 'Veuillez saisir une adresse email valide pour recevoir votre reçu.'
          : 'Please enter a valid email address for your receipt.'
      );
      return;
    }
    if (!isCard) {
      if (digits.length < 8) {
        setErrorMsg(
          isFr
            ? `Saisissez votre numéro complet avec l’indicatif (ex : ${selectedOperator.phoneHint}).`
            : `Enter your full phone number with country code (e.g. ${selectedOperator.phoneHint}).`
        );
        return;
      }
    }

    const fullPhone =
      digits.length >= 8
        ? !isCard && selectedOperator.dialPrefix && !digits.startsWith(selectedOperator.dialPrefix)
          ? `${selectedOperator.dialPrefix}${digits}`
          : digits
        : '';

    setBusy(true);
    try {
      const activePlanObj = paidPlans.find((pl) => pl.code === planCode);
      const effectiveCycle = getEffectivePlanPricing(activePlanObj, billingCycle).cycle;
      const res = await api.initiateFeexPayPayment({
        kind,
        planCode: kind === 'subscription' ? planCode : undefined,
        billingCycle: kind === 'subscription' ? effectiveCycle : undefined,
        creditsAmount: kind === 'credits_pack' ? creditsAmount : undefined,
        missionId: kind === 'expert_mission' ? mission?.id : undefined,
        serviceId: kind === 'service_purchase' ? serviceId || directPaidServices[0]?.id : undefined,
        addonFeatureId: kind === 'addon_purchase' ? selectedAddon?.id || addonFeatureId : undefined,
        operatorId: selectedOperator.id,
        phoneNumber: fullPhone || undefined,
        firstName: cleanFirst,
        lastName: cleanLast,
        customerName: `${cleanFirst} ${cleanLast}`.trim(),
        customerEmail: cleanEmail,
        otp: otp.replace(/\D/g, '') || undefined,
        company: company.trim() || undefined,
        idempotencyKey: `fxp_${kind}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
      });
      if (res.transaction) setTx(res.transaction);
      if (res.reference) setRemoteRef(res.reference);
      if (res.paymentUrl) setPaymentUrl(res.paymentUrl);

      if (res.remoteStatus === 'SUCCESSFUL' || res.transaction?.status === 'confirmed') {
        setStep('confirmed');
        if (res.transaction) onSuccess?.(res.transaction);
      } else {
        setPendingDeadlineMs(Date.now() + 120_000);
        setStep('pending');
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : isFr
            ? 'Impossible d’initier le paiement FeexPay.'
            : 'Unable to initiate FeexPay payment.'
      );
    } finally {
      setBusy(false);
    }
  };

  const handleManualStatusCheck = async () => {
    if (!tx?.id || checkingManual) return;
    setCheckingManual(true);
    try {
      const res = await api.checkFeexPayPaymentStatus(tx.id);
      setTx(res.transaction);
      if (res.remoteStatus === 'SUCCESSFUL' || res.transaction.status === 'confirmed') {
        clearPoller();
        setStep('confirmed');
        onSuccess?.(res.transaction);
      } else if (res.remoteStatus === 'FAILED' || res.remoteStatus === 'CANCELLED' || res.transaction.status === 'failed') {
        clearPoller();
        setErrorMsg(res.reason || res.transaction.failureReason || (isFr ? 'Paiement refusé.' : 'Payment declined.'));
        setStep('failed');
      }
    } catch {
      // keep waiting calmly
    } finally {
      setCheckingManual(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[100] bg-slate-950/70 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-5"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="gseo-sheet-in w-full max-w-2xl max-h-[92dvh] overflow-y-auto gseo-scroll rounded-t-3xl sm:rounded-3xl border-t sm:border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1320] shadow-2xl pb-safe"
      >
        {/* Top gradient header */}
        <div className="relative px-6 py-5 bg-gradient-to-br from-slate-950 via-teal-950 to-slate-900 text-white overflow-hidden">
          <div className="flex items-start justify-between gap-4 relative z-10">
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-[11px] font-mono text-teal-300">
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>FeexPay API v2</span>
                {config && (
                  <span className="uppercase opacity-80">
                    · {config.mode === 'sandbox' ? 'Sandbox' : 'Live'}
                  </span>
                )}
              </div>
              <h2 className="text-lg sm:text-xl font-bold tracking-tight">
                {isFr ? 'Paiement sécurisé Mobile Money & Carte' : 'Secure Mobile Money & Card Checkout'}
              </h2>
              <p className="text-xs text-slate-300">
                {isFr
                  ? 'Validation instantanée MTN, Moov, Celtiis, Wave, Orange, Free, Airtel & Visa/Mastercard.'
                  : 'Instant checkout across MTN, Moov, Celtiis, Wave, Orange, Free, Airtel & Visa/Mastercard.'}
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-full bg-white/10 hover:bg-white/20 text-white transition-colors shrink-0"
              aria-label={isFr ? 'Fermer' : 'Close'}
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Live summary bar inside header */}
          <div className="relative z-10 mt-4 flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-white/10 border border-white/15 px-4 py-2.5 backdrop-blur-sm">
            <div className="min-w-0">
              <p className="text-[11px] text-teal-200">{isFr ? 'Commande' : 'Order'}</p>
              <p className="text-sm font-semibold truncate">{itemSummary}</p>
            </div>
            <div className="text-right shrink-0">
              <p className="font-mono text-lg font-extrabold text-white">
                {formatXof(selectedAmountXof, selectedOperator?.currency || 'XOF')}
              </p>
              <p className="text-[10px] font-mono text-slate-300">
                ≈ {formatMoneyConverted(selectedAmountUsd, 'USD', localeCurrency === 'XOF' || localeCurrency === 'XAF' ? 'EUR' : localeCurrency, lang)}
              </p>
            </div>
          </div>
        </div>

        {/* Body */}
        <div className="p-5 sm:p-6 space-y-5">
          {loadingCfg && (
            <div className="py-10 flex items-center justify-center gap-2 text-sm text-slate-500">
              <Loader2 className="w-4 h-4 animate-spin text-teal-600" />
              <span>{isFr ? 'Chargement des opérateurs FeexPay…' : 'Loading FeexPay channels…'}</span>
            </div>
          )}

          {!loadingCfg && config && !config.configured && step === 'select' && (
            <div className="rounded-2xl border border-amber-300/70 dark:border-amber-700/50 bg-amber-50 dark:bg-amber-950/30 p-4 flex items-start gap-3 text-xs text-amber-900 dark:text-amber-200">
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <p className="font-semibold">
                  {isFr
                    ? 'Passerelle de paiement en attente d’activation par l’administrateur'
                    : 'Payment gateway pending administrator activation'}
                </p>
                <p className="leading-relaxed opacity-90">
                  {isFr
                    ? 'L’interface de paiement est prête. Aucun débit réel n’est effectué tant que les accès marchands ne sont pas activés par l’administrateur.'
                    : 'The checkout interface is ready. No live charge can occur until the administrator activates merchant credentials.'}
                </p>
              </div>
            </div>
          )}

          {/* STEP 1: SELECT OFFER + COUNTRY + OPERATOR + PHONE */}
          {!loadingCfg && step === 'select' && (
            <form onSubmit={handleSubmit} className="space-y-5">
              {/* Offer picker (hidden if locked to an expert mission) */}
              {!mission && (
                <div className="space-y-3">
                  <div className="inline-flex flex-wrap rounded-xl bg-slate-100 dark:bg-slate-900 p-1 text-xs font-medium gap-0.5">
                    <button
                      type="button"
                      onClick={() => setKind('credits_pack')}
                      className={`px-3.5 py-1.5 rounded-lg transition-colors ${
                        kind === 'credits_pack'
                          ? 'bg-white dark:bg-slate-800 text-slate-950 dark:text-white shadow-sm'
                          : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      <span className="inline-flex items-center gap-1.5">
                        <Sparkles className="w-3.5 h-3.5 text-teal-600" />
                        {isFr ? 'Packs de crédits' : 'Credit packs'}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setKind('subscription')}
                      className={`px-3.5 py-1.5 rounded-lg transition-colors ${
                        kind === 'subscription'
                          ? 'bg-white dark:bg-slate-800 text-slate-950 dark:text-white shadow-sm'
                          : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      {isFr ? 'Abonnements' : 'Subscriptions'}
                    </button>
                    {directPaidServices.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setKind('service_purchase')}
                        className={`px-3.5 py-1.5 rounded-lg transition-colors ${
                          kind === 'service_purchase'
                            ? 'bg-white dark:bg-slate-800 text-slate-950 dark:text-white shadow-sm'
                            : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
                        }`}
                      >
                        {isFr ? `Services (${directPaidServices.length})` : `Services (${directPaidServices.length})`}
                      </button>
                    )}
                    {purchasableAddons.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setKind('addon_purchase')}
                        className={`px-3.5 py-1.5 rounded-lg transition-colors ${
                          kind === 'addon_purchase'
                            ? 'bg-white dark:bg-slate-800 text-slate-950 dark:text-white shadow-sm'
                            : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
                        }`}
                      >
                        {isFr ? `Options (${purchasableAddons.length})` : `Add-ons (${purchasableAddons.length})`}
                      </button>
                    )}
                  </div>

                  {kind === 'credits_pack' ? (
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                      {activeCreditPacks.map((pack) => {
                        const active = creditsAmount === pack.credits;
                        return (
                          <button
                            key={pack.id}
                            type="button"
                            onClick={() => setCreditsAmount(pack.credits)}
                            className={`rounded-2xl border p-3 text-left transition-all ${
                              active
                                ? 'border-teal-600 bg-teal-50/70 dark:bg-teal-950/30 ring-1 ring-teal-500/40'
                                : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-1">
                              <span className="font-mono text-sm font-bold text-slate-950 dark:text-white">
                                {pack.credits.toLocaleString('fr-FR')}
                              </span>
                              {pack.bonusLabel && (
                                <span className="text-[10px] font-mono font-bold text-emerald-600 dark:text-emerald-400">
                                  {pack.bonusLabel}
                                </span>
                              )}
                            </div>
                            <p className="text-[11px] text-slate-500 mt-0.5">{isFr ? 'crédits' : 'credits'}</p>
                            <p className="font-mono text-xs font-semibold text-teal-700 dark:text-teal-300 mt-1.5">
                              {formatXof(pack.priceUsd * activeFxRate)}
                              {localeCurrency !== 'XOF' && localeCurrency !== 'XAF' && (
                                <span className="block text-[10px] font-normal text-slate-500">
                                  ≈ {formatMoneyConverted(pack.priceUsd, 'USD', localeCurrency, lang)}
                                </span>
                              )}
                            </p>
                          </button>
                        );
                      })}
                    </div>
                  ) : kind === 'service_purchase' ? (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-56 overflow-y-auto pr-1">
                      {directPaidServices.map((svc) => {
                        const active = (serviceId || directPaidServices[0]?.id) === svc.id;
                        return (
                          <button
                            key={svc.id}
                            type="button"
                            onClick={() => setServiceId(svc.id)}
                            className={`rounded-2xl border p-3 text-left transition-all ${
                              active
                                ? 'border-teal-600 bg-teal-50/70 dark:bg-teal-950/30 ring-1 ring-teal-500/40'
                                : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                            }`}
                          >
                            <p className="text-xs font-bold text-slate-950 dark:text-white leading-snug">
                              {isFr ? svc.labelFr : svc.labelEn}
                            </p>
                            {(svc.descriptionFr || svc.descriptionEn) && (
                              <p className="text-[11px] text-slate-500 mt-0.5 line-clamp-2">
                                {isFr ? svc.descriptionFr : svc.descriptionEn}
                              </p>
                            )}
                            <p className="font-mono text-xs font-semibold text-teal-700 dark:text-teal-300 mt-1.5">
                              {formatXof(svc.priceUsd * activeFxRate)} ({formatMoneyConverted(svc.priceUsd, 'USD', localeCurrency, lang)})
                            </p>
                          </button>
                        );
                      })}
                    </div>
                  ) : kind === 'addon_purchase' ? (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-56 overflow-y-auto pr-1">
                      {purchasableAddons.map((addon) => {
                        const active = (selectedAddon?.id) === addon.id;
                        const promo = isFeaturePromoActive(addon);
                        const effectivePrice = promo
                          ? Math.max(1, Number(((addon.addonPriceUsd || 0) * 0.5).toFixed(2)))
                          : addon.addonPriceUsd || 0;
                        return (
                          <button
                            key={addon.id}
                            type="button"
                            onClick={() => setAddonFeatureId(addon.id)}
                            className={`rounded-2xl border p-3 text-left transition-all ${
                              active
                                ? 'border-teal-600 bg-teal-50/70 dark:bg-teal-950/30 ring-1 ring-teal-500/40'
                                : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-1.5">
                              <p className="text-xs font-bold text-slate-950 dark:text-white leading-snug">
                                {isFr ? addon.labelFr : addon.labelEn || addon.labelFr}
                              </p>
                              {promo && (
                                <span className="text-[10px] font-bold text-rose-600 dark:text-rose-400 shrink-0">
                                  -50%
                                </span>
                              )}
                            </div>
                            {(addon.descriptionFr || addon.descriptionEn) && (
                              <p className="text-[11px] text-slate-500 mt-0.5 line-clamp-2">
                                {isFr ? addon.descriptionFr : addon.descriptionEn || addon.descriptionFr}
                              </p>
                            )}
                            <p className="font-mono text-xs font-semibold text-teal-700 dark:text-teal-300 mt-1.5">
                              {formatXof(effectivePrice * activeFxRate)} ({formatMoneyConverted(effectivePrice, 'USD', localeCurrency, lang)})
                            </p>
                          </button>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {paidPlans.some((p) => p.annualBillingEnabled !== false) && (
                        <div className="inline-flex p-0.5 rounded-lg bg-slate-100 dark:bg-slate-900 text-[11px] font-semibold">
                          <button
                            type="button"
                            onClick={() => setBillingCycle('monthly')}
                            className={`px-3 py-1 rounded-md transition-colors ${
                              billingCycle === 'monthly'
                                ? 'bg-white dark:bg-slate-800 text-slate-950 dark:text-white shadow-xs'
                                : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
                            }`}
                          >
                            {isFr ? 'Mensuel' : 'Monthly'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setBillingCycle('annual')}
                            className={`px-3 py-1 rounded-md transition-colors ${
                              billingCycle === 'annual'
                                ? 'bg-teal-600 text-white shadow-xs'
                                : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
                            }`}
                          >
                            {isFr ? 'Annuel (remise)' : 'Annual (save)'}
                          </button>
                        </div>
                      )}
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                        {paidPlans.map((plan) => {
                          const pr = getEffectivePlanPricing(plan, billingCycle);
                          const active = planCode === plan.code;
                          return (
                            <button
                              key={plan.code}
                              type="button"
                              onClick={() => setPlanCode(plan.code)}
                              className={`rounded-2xl border p-3.5 text-left transition-all ${
                                active
                                  ? 'border-teal-600 bg-teal-50/70 dark:bg-teal-950/30 ring-1 ring-teal-500/40'
                                  : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-1">
                                <p className="text-sm font-bold text-slate-950 dark:text-white">{plan.name}</p>
                                {pr.cycle === 'annual' && pr.discountPercent > 0 && (
                                  <span className="text-[10px] font-mono font-bold text-emerald-600 dark:text-emerald-400">
                                    -{pr.discountPercent}%
                                  </span>
                                )}
                              </div>
                              <p className="text-[11px] text-slate-500 mt-0.5">
                                {plan.creditsIncluded.toLocaleString('fr-FR')} cr./mois
                              </p>
                              <p className="font-mono text-xs font-semibold text-teal-700 dark:text-teal-300 mt-1.5">
                                {formatXof(pr.totalUsd * activeFxRate)} {pr.cycle === 'annual' ? (isFr ? '/ an' : '/ yr') : isFr ? '/ mois' : '/ mo'}
                                {localeCurrency !== 'XOF' && localeCurrency !== 'XAF' && (
                                  <span className="block text-[10px] font-normal text-slate-500">
                                    ≈ {formatMoneyConverted(pr.totalUsd, 'USD', localeCurrency, lang)}
                                  </span>
                                )}
                              </p>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Country selector */}
              <div className="space-y-2">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                  <Globe className="w-3.5 h-3.5 text-teal-600" />
                  <span>{isFr ? '1. Choisissez votre pays ou mode' : '1. Select your country or card'}</span>
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {(config?.countries || []).map((c) => (
                    <button
                      key={c.code}
                      type="button"
                      onClick={() => handleSelectCountry(c.code)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-medium border transition-colors ${
                        country === c.code
                          ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 border-slate-900 dark:border-white'
                          : 'border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-900'
                      }`}
                    >
                      {c.code !== 'INTL' && <span className="font-mono text-[10px] mr-1.5 opacity-70">{c.code}</span>}
                      {isFr ? c.labelFr : c.labelEn}
                    </button>
                  ))}
                </div>
              </div>

              {/* Operator selector */}
              <div className="space-y-2">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                  {country === 'INTL' ? (
                    <CreditCard className="w-3.5 h-3.5 text-teal-600" />
                  ) : (
                    <Smartphone className="w-3.5 h-3.5 text-teal-600" />
                  )}
                  <span>{isFr ? '2. Réseau de paiement' : '2. Payment network'}</span>
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                  {countryOperators.map((op) => {
                    const active = op.id === selectedOperator?.id;
                    return (
                      <button
                        key={op.id}
                        type="button"
                        onClick={() => {
                          setOperatorId(op.id);
                          setErrorMsg('');
                        }}
                        className={`rounded-2xl border px-3.5 py-3 text-left transition-all flex items-center gap-2.5 ${
                          active
                            ? 'border-teal-600 bg-teal-50/70 dark:bg-teal-950/30 ring-1 ring-teal-500/40'
                            : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                        }`}
                      >
                        <span
                          className="w-8 h-8 rounded-xl shrink-0 flex items-center justify-center font-bold text-[10px] text-slate-950"
                          style={{ backgroundColor: op.accentHex }}
                        >
                          {op.shortName.slice(0, 3).toUpperCase()}
                        </span>
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-slate-950 dark:text-white truncate">{op.name}</p>
                          <p className="text-[10px] text-slate-500">
                            {op.flow === 'redirect_url'
                              ? isFr ? 'Lien sécurisé' : 'Secure link'
                              : isFr ? 'Push / USSD' : 'USSD push'}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Customer billing info (official FeexPay API v2 fields) */}
              <div className="space-y-3.5 pt-2 border-t border-slate-100 dark:border-slate-800">
                <p className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                  {isFr ? '3. Coordonnées de facturation FeexPay' : '3. FeexPay billing details'}
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
                      {isFr ? 'Prénom *' : 'First name *'}
                    </label>
                    <input
                      type="text"
                      required
                      autoComplete="given-name"
                      value={firstName}
                      onChange={(e) => setFirstName(e.target.value)}
                      placeholder={isFr ? 'ex. Awa' : 'e.g. Awa'}
                      className="w-full min-h-[42px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-xs text-slate-950 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500/40"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
                      {isFr ? 'Nom *' : 'Last name *'}
                    </label>
                    <input
                      type="text"
                      required
                      autoComplete="family-name"
                      value={lastName}
                      onChange={(e) => setLastName(e.target.value)}
                      placeholder={isFr ? 'ex. Koné' : 'e.g. Kone'}
                      className="w-full min-h-[42px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-xs text-slate-950 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500/40"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
                      {isFr ? 'Email du reçu *' : 'Receipt email *'}
                    </label>
                    <input
                      type="email"
                      required
                      autoComplete="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="vous@domaine.com"
                      className="w-full min-h-[42px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-xs text-slate-950 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500/40"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
                      {isFr ? 'Société (optionnel)' : 'Company (optional)'}
                    </label>
                    <input
                      type="text"
                      autoComplete="organization"
                      value={company}
                      onChange={(e) => setCompany(e.target.value)}
                      placeholder={isFr ? 'Nom de l’entreprise' : 'Company name'}
                      className="w-full min-h-[42px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-xs text-slate-950 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500/40"
                    />
                  </div>
                </div>

                {selectedOperator && selectedOperator.id !== 'card_intl' ? (
                  <div className="space-y-1.5">
                    <label className="text-xs font-medium text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                      <Phone className="w-3.5 h-3.5 text-teal-600" />
                      <span>
                        {isFr ? 'Numéro Mobile Money *' : 'Mobile Money number *'}
                      </span>
                    </label>
                    <div className="flex rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 overflow-hidden focus-within:ring-2 focus-within:ring-teal-500/40">
                      <span className="px-3.5 flex items-center text-xs font-mono font-bold text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 border-r border-slate-200 dark:border-slate-700">
                        +{selectedOperator.dialPrefix}
                      </span>
                      <input
                        type="tel"
                        required
                        autoComplete="tel"
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        placeholder={selectedOperator.phoneHint.replace(selectedOperator.dialPrefix, '')}
                        className="flex-1 min-h-[44px] px-3.5 bg-transparent text-sm font-mono tabular-nums text-slate-950 dark:text-white focus:outline-none"
                      />
                    </div>
                    <p className="text-[11px] text-slate-500">
                      {isFr ? selectedOperator.instructionFr : selectedOperator.instructionEn}
                    </p>
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    <label className="text-xs font-medium text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                      <Phone className="w-3.5 h-3.5 text-slate-400" />
                      <span>
                        {isFr ? 'Téléphone de facturation (avec indicatif, optionnel)' : 'Billing phone (with country code, optional)'}
                      </span>
                    </label>
                    <input
                      type="tel"
                      autoComplete="tel"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="+229 01 97 00 00 00"
                      className="w-full min-h-[42px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-xs font-mono tabular-nums text-slate-950 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500/40"
                    />
                    <p className="text-[11px] text-slate-500">
                      {isFr
                        ? 'Les informations de votre carte Visa/Mastercard seront saisies directement sur la page sécurisée FeexPay.'
                        : 'Your Visa/Mastercard details will be entered directly on FeexPay’s secure hosted checkout page.'}
                    </p>
                  </div>
                )}

                {selectedOperator && selectedOperator.id.startsWith('orange_') && (
                  <div className="space-y-1">
                    <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
                      {isFr ? 'Code OTP Orange Money (optionnel)' : 'Orange Money OTP code (optional)'}
                    </label>
                    <input
                      type="text"
                      inputMode="numeric"
                      maxLength={10}
                      value={otp}
                      onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 10))}
                      placeholder={isFr ? 'Code généré via votre menu Orange si requis' : 'Code from your Orange menu if required'}
                      className="w-full min-h-[40px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-xs font-mono tabular-nums text-slate-950 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500/40"
                    />
                  </div>
                )}
              </div>

              {errorMsg && (
                <div className="rounded-xl border border-rose-300/70 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 px-3.5 py-2.5 text-xs text-rose-700 dark:text-rose-300">
                  {errorMsg}
                </div>
              )}

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
                <div className="flex items-center gap-1.5 text-[11px] text-slate-500">
                  <Lock className="w-3.5 h-3.5 text-emerald-600" />
                  <span>
                    {isFr
                      ? 'Validation serveur sécurisée & chiffrée'
                      : 'Encrypted server-verified payment'}
                  </span>
                </div>
                <button
                  type="submit"
                  disabled={busy || !selectedOperator}
                  className="inline-flex items-center justify-center gap-2 min-h-[44px] px-6 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-sm font-semibold shadow-sm disabled:opacity-60 transition-colors"
                >
                  {busy ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>{isFr ? 'Initiation…' : 'Initiating…'}</span>
                    </>
                  ) : (
                    <>
                      <span>
                        {isFr
                          ? `Payer ${formatXof(selectedAmountXof, selectedOperator?.currency || 'XOF')}`
                          : `Pay ${formatXof(selectedAmountXof, selectedOperator?.currency || 'XOF')}`}
                      </span>
                      <ArrowRight className="w-4 h-4" />
                    </>
                  )}
                </button>
              </div>
            </form>
          )}

          {/* STEP 2: PENDING (Live Push / USSD or Redirect URL + Polling) */}
          {step === 'pending' && (
            <div className="py-4 text-center space-y-5">
              <div className="mx-auto w-16 h-16 rounded-2xl bg-teal-500/10 text-teal-600 flex items-center justify-center relative">
                <span className="animate-ping absolute inline-flex h-12 w-12 rounded-2xl bg-teal-400 opacity-30" />
                <Smartphone className="w-7 h-7 relative" />
              </div>

              <div className="space-y-1.5 max-w-md mx-auto">
                <h3 className="text-lg font-bold text-slate-950 dark:text-white">
                  {isFr ? 'Confirmez le paiement sur votre téléphone' : 'Approve the payment on your phone'}
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  {selectedOperator
                    ? isFr ? selectedOperator.instructionFr : selectedOperator.instructionEn
                    : isFr ? 'Suivez les instructions de votre opérateur.' : 'Follow your operator prompt.'}
                </p>
              </div>

              <div className="max-w-sm mx-auto rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 p-4 text-xs space-y-2">
                <div className="flex justify-between">
                  <span className="text-slate-500">{isFr ? 'Référence' : 'Reference'}</span>
                  <span className="font-mono font-semibold text-slate-900 dark:text-white">
                    {remoteRef || tx?.referenceCode || '—'}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">{isFr ? 'Montant' : 'Amount'}</span>
                  <span className="font-mono font-bold text-teal-700 dark:text-teal-300">
                    {formatXof(tx?.amountXof || selectedAmountXof, selectedOperator?.currency || 'XOF')}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">{isFr ? 'Temps restant' : 'Time remaining'}</span>
                  <PaymentCountdown deadlineMs={pendingDeadlineMs} />
                </div>
              </div>

              {pollWarning && (
                <div className="max-w-sm mx-auto rounded-xl border border-amber-200 dark:border-amber-800/60 bg-amber-50/80 dark:bg-amber-950/30 px-3 py-2 text-[11px] text-amber-800 dark:text-amber-200 flex items-center gap-2 text-left">
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                  <span>{pollWarning}</span>
                </div>
              )}

              {paymentUrl && (
                <a
                  href={paymentUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 min-h-[44px] px-6 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-sm font-semibold"
                >
                  <span>{isFr ? 'Ouvrir la page sécurisée' : 'Open secure checkout page'}</span>
                  <ExternalLink className="w-4 h-4" />
                </a>
              )}

              <div className="flex flex-wrap items-center justify-center gap-2 pt-2">
                <button
                  type="button"
                  onClick={handleManualStatusCheck}
                  disabled={checkingManual}
                  className="inline-flex items-center gap-1.5 min-h-[38px] px-4 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${checkingManual ? 'animate-spin' : ''}`} />
                  <span>{isFr ? 'Vérifier le statut maintenant' : 'Check status now'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    clearPoller();
                    setStep('select');
                  }}
                  className="min-h-[38px] px-4 rounded-xl text-xs text-slate-500 hover:text-slate-900 dark:hover:text-white"
                >
                  {isFr ? 'Changer de réseau' : 'Switch network'}
                </button>
              </div>
            </div>
          )}

          {/* STEP 3: CONFIRMED RECEIPT */}
          {step === 'confirmed' && (
            <div className="py-5 text-center space-y-4">
              <div className="mx-auto w-16 h-16 rounded-full bg-emerald-500/10 text-emerald-600 flex items-center justify-center">
                <CheckCircle2 className="w-9 h-9" />
              </div>
              <div className="space-y-1">
                <h3 className="text-xl font-bold text-slate-950 dark:text-white">
                  {isFr ? 'Paiement confirmé !' : 'Payment confirmed!'}
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-300">
                  {isFr
                    ? 'Votre compte a été mis à jour instantanément.'
                    : 'Your account has been upgraded instantly.'}
                </p>
              </div>
              {tx && (
                <div className="max-w-sm mx-auto rounded-2xl border border-emerald-200 dark:border-emerald-800/60 bg-emerald-50/60 dark:bg-emerald-950/20 p-4 text-xs space-y-1.5">
                  <div className="flex justify-between">
                    <span className="text-slate-500">{isFr ? 'Reçu' : 'Receipt'}</span>
                    <span className="font-mono font-semibold text-slate-900 dark:text-white">{tx.referenceCode}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">{isFr ? 'Montant' : 'Amount'}</span>
                    <span className="font-mono font-bold text-emerald-700 dark:text-emerald-300">
                      {formatXof(tx.amountXof, selectedOperator?.currency || 'XOF')}
                    </span>
                  </div>
                  {tx.creditsAmount ? (
                    <div className="flex justify-between">
                      <span className="text-slate-500">{isFr ? 'Crédits ajoutés' : 'Credits added'}</span>
                      <span className="font-mono font-bold text-slate-900 dark:text-white">
                        +{tx.creditsAmount.toLocaleString('fr-FR')}
                      </span>
                    </div>
                  ) : null}
                </div>
              )}
              <button
                type="button"
                onClick={onClose}
                className="min-h-[42px] px-6 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-semibold"
              >
                {isFr ? 'Continuer sur mon tableau de bord' : 'Continue to dashboard'}
              </button>
            </div>
          )}

          {/* STEP 4: FAILED */}
          {step === 'failed' && (
            <div className="py-5 text-center space-y-4">
              <div className="mx-auto w-16 h-16 rounded-full bg-rose-500/10 text-rose-600 flex items-center justify-center">
                <XCircle className="w-9 h-9" />
              </div>
              <div className="space-y-1 max-w-md mx-auto">
                <h3 className="text-lg font-bold text-slate-950 dark:text-white">
                  {isFr ? 'Paiement non abouti' : 'Payment not completed'}
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-300">
                  {errorMsg || (isFr ? 'La transaction a été refusée ou a expiré.' : 'The transaction was declined or expired.')}
                </p>
              </div>
              <div className="flex justify-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setErrorMsg('');
                    setStep('select');
                  }}
                  className="min-h-[42px] px-6 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold"
                >
                  {isFr ? 'Réessayer' : 'Try again'}
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="min-h-[42px] px-5 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-medium"
                >
                  {isFr ? 'Fermer' : 'Close'}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
