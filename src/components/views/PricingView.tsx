import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  CreditCard,
  ShieldCheck,
  Smartphone,
  Zap,
} from 'lucide-react';
import type { CreditPackConfig, Lang, Organization, PaidServiceConfig, PlanCode, PlanConfig } from '../../../shared/types';
import {
  DEFAULT_CREDIT_PACKS,
  getEffectivePlanPricing,
  getPlanFeatures,
  type BillingCycle,
} from '../../../shared/pricing';
import { formatMoneyConverted } from '../../../shared/worldData';
import { useLocale } from '../../lib/locale';

export interface PricingViewProps {
  lang: Lang;
  plans: PlanConfig[];
  creditPacks?: CreditPackConfig[];
  paidServices?: PaidServiceConfig[];
  organization: Organization;
  creditsBalance: number;
  selectedPlanCode?: PlanCode | null;
  selectedBillingCycle?: BillingCycle;
  onSelectPlanChange?: (planCode: PlanCode, billingCycle: BillingCycle) => void;
  onOpenFeexPay: (opts: {
    kind: 'subscription' | 'credits_pack' | 'service_purchase' | 'expert_mission';
    planCode?: PlanCode;
    billingCycle?: BillingCycle;
    creditsAmount?: number;
    serviceId?: string;
    mission?: { id: string; title: string; priceUsd: number };
  }) => void;
}

export const PricingView: React.FC<PricingViewProps> = ({
  lang,
  plans,
  creditPacks,
  paidServices = [],
  organization,
  creditsBalance,
  selectedPlanCode,
  selectedBillingCycle = 'monthly',
  onSelectPlanChange,
  onOpenFeexPay,
}) => {
  const activePacks = useMemo(
    () => (creditPacks?.length ? creditPacks : DEFAULT_CREDIT_PACKS).filter((p) => p.enabled),
    [creditPacks]
  );
  const activePaidServices = useMemo(
    () => paidServices.filter((s) => s.enabled && s.billingMode !== 'included'),
    [paidServices]
  );
  const isFr = lang === 'fr';
  const { currency: localeCurrency } = useLocale();

  const anyAnnualEnabled = useMemo(
    () => plans.some((p) => p.code !== 'free' && p.annualBillingEnabled !== false),
    [plans]
  );

  const maxAnnualDiscount = useMemo(() => {
    const vals = plans
      .filter((p) => p.code !== 'free' && p.annualBillingEnabled !== false)
      .map((p) => getEffectivePlanPricing(p, 'annual').discountPercent)
      .filter((n) => n > 0);
    return vals.length > 0 ? Math.max(...vals) : 0;
  }, [plans]);

  const [billingCycle, setBillingCycle] = useState<BillingCycle>(
    anyAnnualEnabled ? selectedBillingCycle : 'monthly'
  );
  const [focusedPlanCode, setFocusedPlanCode] = useState<PlanCode>(
    selectedPlanCode || (organization.planCode === 'free' ? 'professional' : organization.planCode)
  );

  useEffect(() => {
    if (selectedPlanCode) {
      setFocusedPlanCode(selectedPlanCode);
    }
  }, [selectedPlanCode]);

  useEffect(() => {
    if (!anyAnnualEnabled) {
      setBillingCycle('monthly');
      return;
    }
    if (selectedBillingCycle) {
      setBillingCycle(selectedBillingCycle);
    }
  }, [selectedBillingCycle, anyAnnualEnabled]);

  const activePlan = useMemo(
    () => plans.find((p) => p.code === organization.planCode),
    [plans, organization.planCode]
  );

  const focusedPlan = useMemo(
    () => plans.find((p) => p.code === focusedPlanCode) || plans[0],
    [plans, focusedPlanCode]
  );

  const focusedPricing = useMemo(
    () => getEffectivePlanPricing(focusedPlan, billingCycle),
    [focusedPlan, billingCycle]
  );

  const focusedFeatures = useMemo(
    () => (focusedPlan ? getPlanFeatures(focusedPlan, lang) : []),
    [focusedPlan, lang]
  );

  const handleCycleChange = (next: BillingCycle) => {
    setBillingCycle(next);
    if (focusedPlan) {
      onSelectPlanChange?.(focusedPlan.code, next);
    }
  };

  const handleSelectCard = (code: PlanCode) => {
    setFocusedPlanCode(code);
    onSelectPlanChange?.(code, billingCycle);
  };

  return (
    <div className="space-y-8 pb-10">
      {/* Header + Billing Switch */}
      <header className="flex flex-col lg:flex-row lg:items-end justify-between gap-5 pb-6 border-b border-slate-200 dark:border-slate-800">
        <div className="space-y-2 max-w-2xl">
          <p className="text-xs font-semibold text-teal-700 dark:text-teal-400">
            {isFr ? 'Prix & Facturation' : 'Pricing & Billing'}
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-950 dark:text-white text-balance">
            {isFr
              ? 'Formules, crédits et services à la demande.'
              : 'Plans, credits, and on-demand services.'}
          </h1>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 flex flex-wrap items-center gap-x-2.5 gap-y-1">
            <span>
              {isFr ? 'Formule active :' : 'Active plan:'}{' '}
              <strong className="font-semibold text-slate-950 dark:text-white">
                {activePlan?.name || organization.planCode}
              </strong>
            </span>
            <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">·</span>
            <span className="tabular-nums">
              {isFr ? 'Solde :' : 'Balance:'}{' '}
              <strong className="font-mono font-semibold text-teal-700 dark:text-teal-400">
                {creditsBalance.toLocaleString('fr-FR')} {isFr ? 'crédits' : 'credits'}
              </strong>
            </span>
          </p>
        </div>

        {anyAnnualEnabled && (
          <div
            role="group"
            aria-label={isFr ? 'Fréquence de facturation' : 'Billing cycle'}
            className="inline-flex self-start lg:self-end p-1 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-100/80 dark:bg-[#0F1623] text-xs font-semibold shrink-0"
          >
            <button
              type="button"
              onClick={() => handleCycleChange('monthly')}
              className={`min-h-[40px] px-4 rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                billingCycle === 'monthly'
                  ? 'bg-white dark:bg-slate-800 text-slate-950 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-950 dark:hover:text-white'
              }`}
            >
              {isFr ? 'Mensuel' : 'Monthly'}
            </button>
            <button
              type="button"
              onClick={() => handleCycleChange('annual')}
              className={`min-h-[40px] px-4 rounded-lg transition-colors inline-flex items-center gap-2 whitespace-nowrap shrink-0 ${
                billingCycle === 'annual'
                  ? 'bg-slate-950 dark:bg-teal-600 text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-950 dark:hover:text-white'
              }`}
            >
              <span>{isFr ? 'Annuel' : 'Annual'}</span>
              {maxAnnualDiscount > 0 && (
                <span
                  className={`font-mono text-[11px] tabular-nums ${
                    billingCycle === 'annual'
                      ? 'text-teal-300 dark:text-teal-100'
                      : 'text-teal-700 dark:text-teal-400'
                  }`}
                >
                  −{maxAnnualDiscount}%
                </span>
              )}
            </button>
          </div>
        )}
      </header>

      {/* Selected Offer Summary — Clean Split, Single Elevation */}
      {focusedPlan && (
        <section className="rounded-2xl border border-slate-900/15 dark:border-teal-500/40 bg-white dark:bg-[#0F1623] overflow-hidden">
          <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch">
            <div className="lg:col-span-7 p-6 sm:p-8 space-y-5">
              <div className="space-y-1.5">
                <p className="text-xs font-medium text-teal-700 dark:text-teal-400">
                  {selectedPlanCode === focusedPlan.code
                    ? isFr ? 'Sélection depuis l’accueil' : 'Selected from homepage'
                    : isFr ? 'Récapitulatif de l’offre' : 'Selected plan summary'}
                  {organization.planCode === focusedPlan.code && (
                    <span className="text-slate-500 dark:text-slate-400">
                      {' '}· {isFr ? 'Formule actuelle' : 'Current plan'}
                    </span>
                  )}
                </p>
                <h2 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-950 dark:text-white">
                  {focusedPlan.name}
                </h2>
                <p className="text-sm text-slate-600 dark:text-slate-400">
                  {focusedPlan.audience}
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2.5 pt-4 border-t border-slate-100 dark:border-slate-800">
                {focusedFeatures.map((feat, idx) => (
                  <div
                    key={`${focusedPlan.code}-feat-${idx}`}
                    className="flex items-start gap-2.5 text-xs text-slate-700 dark:text-slate-300"
                  >
                    <CheckCircle2 className="w-4 h-4 text-teal-600 dark:text-teal-400 shrink-0 mt-0.5" />
                    <span className="leading-snug">{feat}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="lg:col-span-5 bg-slate-950 text-white dark:bg-[#0A111D] p-6 sm:p-8 flex flex-col justify-between gap-6">
              <div className="space-y-4">
                <div className="flex items-center justify-between gap-3 text-xs">
                  <span className="text-slate-400">
                    {focusedPricing.cycle === 'annual'
                      ? isFr ? 'Facturation annuelle' : 'Annual billing'
                      : isFr ? 'Facturation mensuelle' : 'Monthly billing'}
                  </span>
                  {focusedPlan.code !== 'free' && focusedPricing.annualAvailable && (
                    <button
                      type="button"
                      onClick={() => handleCycleChange(focusedPricing.cycle === 'annual' ? 'monthly' : 'annual')}
                      className="font-semibold text-teal-400 hover:text-teal-300 transition-colors whitespace-nowrap"
                    >
                      {focusedPricing.cycle === 'annual'
                        ? isFr ? 'Passer au mensuel' : 'Switch to monthly'
                        : isFr
                          ? `Annuel (−${focusedPricing.discountPercent}%)`
                          : `Annual (−${focusedPricing.discountPercent}%)`}
                    </button>
                  )}
                </div>

                {focusedPlan.code === 'free' ? (
                  <div className="space-y-1.5">
                    <p className="font-display text-4xl font-extrabold tracking-tight">
                      {isFr ? 'Gratuit' : 'Free'}
                    </p>
                    <p className="text-xs text-slate-400 leading-relaxed">
                      {isFr
                        ? 'Aucun paiement requis. Rechargez des crédits à tout moment ou passez sur une formule supérieure.'
                        : 'No payment required. Top up credits anytime or upgrade to a higher plan.'}
                    </p>
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    <div className="flex items-baseline gap-2 flex-wrap">
                      <p className="font-display text-4xl font-extrabold tracking-tight tabular-nums">
                        {formatMoneyConverted(focusedPricing.monthlyEquivalentEur, 'EUR', localeCurrency, lang)}
                      </p>
                      <span className="text-xs text-slate-400">{isFr ? '/ mois' : '/ mo'}</span>
                    </div>
                    {focusedPricing.cycle === 'annual' ? (
                      <p className="text-xs text-teal-400 font-medium tabular-nums">
                        {isFr
                          ? `Facturé ${formatMoneyConverted(focusedPricing.totalEur, 'EUR', localeCurrency, lang)} / an · économie de ${formatMoneyConverted(focusedPricing.savingsEur, 'EUR', localeCurrency, lang)}`
                          : `Billed ${formatMoneyConverted(focusedPricing.totalEur, 'EUR', localeCurrency, lang)} / yr · save ${formatMoneyConverted(focusedPricing.savingsEur, 'EUR', localeCurrency, lang)}`}
                      </p>
                    ) : (
                      <p className="text-xs text-slate-400 tabular-nums">
                        {focusedPricing.annualAvailable
                          ? isFr
                            ? `Ou ${formatMoneyConverted(getEffectivePlanPricing(focusedPlan, 'annual').totalEur, 'EUR', localeCurrency, lang)} / an (−${focusedPricing.discountPercent}%)`
                            : `Or ${formatMoneyConverted(getEffectivePlanPricing(focusedPlan, 'annual').totalEur, 'EUR', localeCurrency, lang)} / yr (−${focusedPricing.discountPercent}%)`
                          : isFr ? 'Facturé chaque mois, sans engagement.' : 'Billed monthly, cancel anytime.'}
                      </p>
                    )}
                  </div>
                )}
              </div>

              <div className="space-y-3">
                {focusedPlan.code === 'free' ? (
                  <button
                    type="button"
                    onClick={() => onOpenFeexPay({ kind: 'credits_pack', creditsAmount: activePacks[0]?.credits || 500 })}
                    className="w-full min-h-[46px] px-4 rounded-xl bg-teal-500 hover:bg-teal-400 text-slate-950 text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
                  >
                    <Zap className="w-4 h-4" />
                    <span>{isFr ? 'Recharger des crédits' : 'Top up credits'}</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() =>
                      onOpenFeexPay({
                        kind: 'subscription',
                        planCode: focusedPlan.code,
                        billingCycle: focusedPricing.cycle,
                      })
                    }
                    className="w-full min-h-[48px] px-4 rounded-xl bg-teal-500 hover:bg-teal-400 text-slate-950 text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
                  >
                    <Smartphone className="w-4 h-4" />
                    <span>
                      {isFr
                        ? `Payer ${focusedPlan.name} avec FeexPay`
                        : `Pay ${focusedPlan.name} with FeexPay`}
                    </span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
                  <span className="inline-flex items-center gap-1.5">
                    <ShieldCheck className="w-3.5 h-3.5 text-teal-400" />
                    {isFr ? 'Mobile Money & Visa/MC' : 'Mobile Money & Visa/MC'}
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <CreditCard className="w-3.5 h-3.5 text-slate-500" />
                    {isFr ? 'Activation immédiate' : 'Instant activation'}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Plans Grid */}
      <section className="space-y-4">
        <h2 className="font-display text-lg font-bold text-slate-950 dark:text-white">
          {isFr ? 'Toutes les offres' : 'All plans'}
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4 items-stretch">
          {plans.map((p) => {
            const pricing = getEffectivePlanPricing(p, billingCycle);
            const isSelected = focusedPlan?.code === p.code;
            const isCurrent = organization.planCode === p.code;
            const isHighlighted = Boolean(p.highlighted ?? p.code === 'professional');
            const features = getPlanFeatures(p, lang);
            const sitesLabel =
              p.sitesLimit >= 999
                ? isFr ? 'Sites illimités' : 'Unlimited sites'
                : `${p.sitesLimit} ${p.sitesLimit > 1 ? 'sites' : 'site'}`;

            return (
              <div
                key={p.code}
                onClick={() => handleSelectCard(p.code)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    handleSelectCard(p.code);
                  }
                }}
                className={`rounded-2xl border p-6 flex flex-col justify-between gap-6 cursor-pointer transition-colors ${
                  isSelected
                    ? 'border-teal-600 bg-white dark:bg-[#0F1623] ring-1 ring-teal-500/30'
                    : isHighlighted
                      ? 'border-slate-900 dark:border-teal-500/60 bg-white dark:bg-[#0F1623]'
                      : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] hover:border-slate-300 dark:hover:border-slate-700'
                }`}
              >
                <div className="space-y-4">
                  <div className="space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="font-display font-bold text-lg text-slate-950 dark:text-white">
                        {p.name}
                      </h3>
                      {isCurrent ? (
                        <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                          {isFr ? 'Actuel' : 'Current'}
                        </span>
                      ) : isHighlighted ? (
                        <span className="text-xs font-semibold text-teal-700 dark:text-teal-400">
                          {isFr ? 'Populaire' : 'Popular'}
                        </span>
                      ) : null}
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {p.audience}
                    </p>
                  </div>

                  <div className="pb-4 border-b border-slate-100 dark:border-slate-800">
                    <div className="flex items-baseline gap-1.5 flex-wrap">
                      <p className="font-display text-3xl font-extrabold tracking-tight tabular-nums text-slate-950 dark:text-white">
                        {p.code === 'free'
                          ? formatMoneyConverted(0, 'EUR', localeCurrency, lang)
                          : formatMoneyConverted(pricing.monthlyEquivalentEur, 'EUR', localeCurrency, lang)}
                      </p>
                      <span className="text-xs text-slate-500">{isFr ? '/ mois' : '/ mo'}</span>
                    </div>
                    {p.code !== 'free' && pricing.cycle === 'annual' ? (
                      <p className="text-[11px] font-medium text-teal-700 dark:text-teal-400 mt-1 tabular-nums">
                        {isFr
                          ? `${formatMoneyConverted(pricing.totalEur, 'EUR', localeCurrency, lang)} / an · −${pricing.discountPercent}%`
                          : `${formatMoneyConverted(pricing.totalEur, 'EUR', localeCurrency, lang)} / yr · −${pricing.discountPercent}%`}
                      </p>
                    ) : p.code !== 'free' && !pricing.annualAvailable && billingCycle === 'annual' ? (
                      <p className="text-[11px] text-amber-600 dark:text-amber-400 mt-1">
                        {isFr ? 'Mensuel uniquement' : 'Monthly only'}
                      </p>
                    ) : (
                      <p className="text-[11px] font-mono tabular-nums text-slate-500 mt-1">
                        {sitesLabel} · {p.creditsIncluded.toLocaleString('fr-FR')} cr./mois
                      </p>
                    )}
                  </div>

                  <ul className="space-y-2 text-xs text-slate-600 dark:text-slate-300">
                    {features.slice(0, 5).map((feat, idx) => (
                      <li key={`${p.code}-f-${idx}`} className="flex items-start gap-2">
                        <CheckCircle2 className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400 shrink-0 mt-0.5" />
                        <span className="leading-snug">{feat}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleSelectCard(p.code);
                    if (p.code !== 'free') {
                      onOpenFeexPay({
                        kind: 'subscription',
                        planCode: p.code,
                        billingCycle: pricing.cycle,
                      });
                    }
                  }}
                  className={`mt-auto w-full min-h-[42px] px-4 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap ${
                    p.code === 'free'
                      ? 'border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                      : isSelected || isHighlighted
                        ? 'bg-teal-600 hover:bg-teal-700 text-white'
                        : 'border border-slate-300 dark:border-slate-700 hover:bg-slate-950 hover:text-white dark:hover:bg-white dark:hover:text-slate-950 text-slate-900 dark:text-white'
                  }`}
                >
                  {p.code === 'free'
                    ? isCurrent
                      ? isFr ? 'Plan actuel' : 'Current plan'
                      : isFr ? 'Voir les avantages' : 'View benefits'
                    : isFr ? 'Payer avec FeexPay' : 'Pay with FeexPay'}
                </button>
              </div>
            );
          })}
        </div>
      </section>

      {/* Comparison Matrix Table */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800">
          <h2 className="font-display font-bold text-base text-slate-950 dark:text-white">
            {isFr ? 'Tableau comparatif des limites' : 'Plan limits comparison'}
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs min-w-[620px]">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                <th className="py-3 pl-6 pr-4 font-semibold w-[32%]">
                  {isFr ? 'Paramètre' : 'Parameter'}
                </th>
                {plans.map((p) => (
                  <th
                    key={`dth-${p.code}`}
                    className={`py-3 px-4 font-display font-bold text-sm text-right ${
                      focusedPlan?.code === p.code
                        ? 'text-teal-700 dark:text-teal-400'
                        : 'text-slate-900 dark:text-white'
                    }`}
                  >
                    {p.name}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
              <tr className="hover:bg-slate-50/70 dark:hover:bg-slate-900/40">
                <td className="py-3 pl-6 pr-4 text-slate-700 dark:text-slate-300 font-medium">
                  {isFr ? 'Sites inclus' : 'Sites included'}
                </td>
                {plans.map((p) => (
                  <td key={`ds-${p.code}`} className="py-3 px-4 text-right font-mono tabular-nums text-slate-800 dark:text-slate-200">
                    {p.sitesLimit >= 999 ? (isFr ? 'Illimité' : 'Unlimited') : p.sitesLimit}
                  </td>
                ))}
              </tr>
              <tr className="hover:bg-slate-50/70 dark:hover:bg-slate-900/40">
                <td className="py-3 pl-6 pr-4 text-slate-700 dark:text-slate-300 font-medium">
                  {isFr ? 'Crédits mensuels' : 'Monthly credits'}
                </td>
                {plans.map((p) => (
                  <td key={`dc-${p.code}`} className="py-3 px-4 text-right font-mono tabular-nums text-slate-800 dark:text-slate-200">
                    {p.creditsIncluded.toLocaleString('fr-FR')}
                  </td>
                ))}
              </tr>
              <tr className="hover:bg-slate-50/70 dark:hover:bg-slate-900/40">
                <td className="py-3 pl-6 pr-4 text-slate-700 dark:text-slate-300 font-medium">
                  {isFr ? 'Concurrents suivis' : 'Tracked competitors'}
                </td>
                {plans.map((p) => (
                  <td key={`dk-${p.code}`} className="py-3 px-4 text-right font-mono tabular-nums text-slate-800 dark:text-slate-200">
                    {p.competitorsLimit ?? 3}
                  </td>
                ))}
              </tr>
              <tr className="hover:bg-slate-50/70 dark:hover:bg-slate-900/40">
                <td className="py-3 pl-6 pr-4 text-slate-700 dark:text-slate-300 font-medium">
                  {isFr ? 'Auto-correction / mois' : 'Auto-fixes / month'}
                </td>
                {plans.map((p) => (
                  <td key={`da-${p.code}`} className="py-3 px-4 text-right font-mono tabular-nums text-slate-800 dark:text-slate-200">
                    {p.autoSemanticInjectionEnabled
                      ? p.autoInjectionMonthlyLimit && p.autoInjectionMonthlyLimit > 0
                        ? p.autoInjectionMonthlyLimit
                        : isFr ? 'Incluse' : 'Included'
                      : '—'}
                  </td>
                ))}
              </tr>
              <tr className="hover:bg-slate-50/70 dark:hover:bg-slate-900/40">
                <td className="py-3 pl-6 pr-4 text-slate-700 dark:text-slate-300 font-medium">
                  {isFr ? 'Remise annuelle' : 'Annual discount'}
                </td>
                {plans.map((p) => {
                  const ann = getEffectivePlanPricing(p, 'annual');
                  return (
                    <td key={`dd-${p.code}`} className="py-3 px-4 text-right font-mono tabular-nums text-teal-700 dark:text-teal-400">
                      {p.code === 'free'
                        ? '—'
                        : ann.annualAvailable && ann.discountPercent > 0
                          ? `−${ann.discountPercent}%`
                          : isFr ? 'Mensuel' : 'Monthly'}
                    </td>
                  );
                })}
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      {/* Credit Packs — Clean Flat Divider Layout */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-base font-bold text-slate-950 dark:text-white flex items-center gap-2">
              <Zap className="w-4 h-4 text-teal-600" />
              <span>{isFr ? 'Packs de crédits à la carte' : 'On-demand credit packs'}</span>
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {isFr
                ? 'Sans changement d’abonnement et sans date d’expiration.'
                : 'No subscription change needed and credits never expire.'}
            </p>
          </div>
          <span className="font-mono text-xs tabular-nums text-slate-500">
            {isFr ? 'Solde :' : 'Balance:'} {creditsBalance.toLocaleString('fr-FR')} cr.
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-slate-100 dark:divide-slate-800">
          {activePacks.map((pack) => (
            <div key={pack.id} className="p-5 flex flex-col justify-between gap-4 hover:bg-slate-50/70 dark:hover:bg-slate-900/40 transition-colors">
              <div className="space-y-1">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="font-display text-2xl font-extrabold tabular-nums text-slate-950 dark:text-white">
                    {pack.credits.toLocaleString('fr-FR')}
                  </span>
                  {pack.bonusLabel && (
                    <span className="font-mono text-xs font-semibold text-teal-700 dark:text-teal-400">
                      {pack.bonusLabel}
                    </span>
                  )}
                </div>
                <p className="text-xs text-slate-500">
                  {isFr ? 'Crédits d’action Genuis' : 'Genuis action credits'}
                </p>
                <p className="font-mono text-sm font-bold text-slate-900 dark:text-white pt-1 tabular-nums">
                  {formatMoneyConverted(pack.priceUsd, 'USD', localeCurrency, lang)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onOpenFeexPay({ kind: 'credits_pack', creditsAmount: pack.credits })}
                className="w-full min-h-[40px] px-4 rounded-xl border border-slate-300 dark:border-slate-700 hover:bg-slate-950 hover:text-white hover:border-slate-950 dark:hover:bg-white dark:hover:text-slate-950 text-xs font-semibold text-slate-900 dark:text-white transition-colors whitespace-nowrap"
              >
                {isFr ? 'Recharger' : 'Top up'}
              </button>
            </div>
          ))}
        </div>
      </section>

      {/* Dynamic Paid Services Table (configured by Admin) */}
      {activePaidServices.length > 0 && (
        <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800">
            <h2 className="font-display text-base font-bold text-slate-950 dark:text-white">
              {isFr ? 'Services & fonctionnalités payantes' : 'Paid services & add-ons'}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {isFr
                ? 'Tarifs dynamiques gérés par l’administrateur et réglables directement via FeexPay ou en crédits.'
                : 'Live rates managed by the admin, payable directly via FeexPay or with credits.'}
            </p>
          </div>

          <div className="divide-y divide-slate-100 dark:divide-slate-800/70">
            {activePaidServices.map((svc) => (
              <div
                key={svc.id}
                className="px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-slate-50/70 dark:hover:bg-slate-900/40 transition-colors"
              >
                <div className="space-y-0.5 min-w-0">
                  <h3 className="text-sm font-semibold text-slate-950 dark:text-white">
                    {isFr ? svc.labelFr : svc.labelEn}
                  </h3>
                  {(svc.descriptionFr || svc.descriptionEn) && (
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {isFr ? svc.descriptionFr : svc.descriptionEn}
                    </p>
                  )}
                </div>

                <div className="flex items-center justify-between sm:justify-end gap-4 shrink-0">
                  <span className="font-mono text-sm font-bold tabular-nums text-slate-900 dark:text-white">
                    {svc.billingMode === 'direct_payment'
                      ? formatMoneyConverted(svc.priceUsd, 'USD', localeCurrency, lang)
                      : `${svc.creditsCost.toLocaleString('fr-FR')} ${isFr ? 'crédits' : 'credits'}`}
                  </span>

                  {svc.billingMode === 'direct_payment' ? (
                    <button
                      type="button"
                      onClick={() => onOpenFeexPay({ kind: 'service_purchase', serviceId: svc.id })}
                      className="min-h-[40px] px-4 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
                    >
                      <Smartphone className="w-3.5 h-3.5" />
                      <span>{isFr ? 'Payer avec FeexPay' : 'Pay with FeexPay'}</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onOpenFeexPay({ kind: 'credits_pack', creditsAmount: activePacks[0]?.credits || 500 })}
                      className="min-h-[40px] px-4 rounded-xl border border-slate-300 dark:border-slate-700 hover:bg-slate-950 hover:text-white dark:hover:bg-white dark:hover:text-slate-950 text-xs font-semibold text-slate-900 dark:text-white transition-colors whitespace-nowrap shrink-0"
                    >
                      {isFr ? 'Recharger des crédits' : 'Top up credits'}
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
};
