import React, { useEffect, useState } from 'react';
import { CreditCard, Database, Download, FileText, KeyRound, Link2Off, ShieldCheck, Trash2, Users } from 'lucide-react';
import type {
  AdminAuditEntry,
  CreditTransaction,
  InfrastructureMetrics,
  Lang,
  MembershipRecord,
  Organization,
  OwnershipVerification,
  PaymentProvider,
  PaymentStatus,
  PaymentTransactionRecord,
  PlanCode,
  PlanConfig,
  SiteRecord,
} from '../../../shared/types';
import { api } from '../../lib/api';
import { useLocale } from '../../lib/locale';
import { formatMoneyConverted } from '../../../shared/worldData';

interface AdminInfraViewProps {
  lang: Lang;
  site?: SiteRecord;
  organization: Organization;
  infra: InfrastructureMetrics;
  plans: PlanConfig[];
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
  featureFlags,
  creditTransactions,
  paymentTransactions,
  adminAuditLogs,
  adaptersStatus,
  onRefresh,
}) => {
  const { currency: localeCurrency, formatPlanPriceLabel } = useLocale();
  const [subTab, setSubTab] = useState<'infra' | 'costs' | 'security' | 'billing' | 'report'>('infra');
  const [pruneMsg, setPruneMsg] = useState('');
  const [pruning, setPruning] = useState(false);
  const [verifyMethod, setVerifyMethod] = useState<OwnershipVerification['method']>('dns');
  const [challenge, setChallenge] = useState<OwnershipVerification | null>(null);
  const [verifying, setVerifying] = useState(false);
  const [verifyFeedback, setVerifyFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  // Admin Plan / Credits / RBAC / Disassociation state
  const [editingPlan, setEditingPlan] = useState<PlanCode>('starter');
  const [planPriceDraft, setPlanPriceDraft] = useState('');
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

  useEffect(() => {
    const found = plans.find((p) => p.code === editingPlan);
    if (found) {
      setPlanPriceDraft(found.priceMonthlyLabel);
      setPlanSitesDraft(String(found.sitesLimit));
      setPlanCreditsDraft(String(found.creditsIncluded));
      setPlanCompetitorsLimitDraft(String(found.competitorsLimit ?? 5));
      setPlanAutoInjectLimitDraft(String(found.autoInjectionMonthlyLimit ?? 0));
      setPlanWatchEnabledDraft(found.competitiveWatchEnabled ?? true);
      setPlanManualInjectDraft(found.manualSemanticInjectionEnabled ?? true);
      setPlanAutoInjectDraft(found.autoSemanticInjectionEnabled ?? false);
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
      onRefresh();
    } finally {
      setPruning(false);
    }
  };

  const toggleFlag = async (key: string) => {
    await api.toggleFeatureFlag(key);
    onRefresh();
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
      await api.updatePlanConfig(editingPlan, {
        priceMonthlyLabel: planPriceDraft.trim() || undefined,
        sitesLimit: Number(planSitesDraft) || undefined,
        creditsIncluded: Number(planCreditsDraft) || undefined,
        competitiveWatchEnabled: planWatchEnabledDraft,
        competitorsLimit: Math.max(0, Number(planCompetitorsLimitDraft) || 0),
        manualSemanticInjectionEnabled: planManualInjectDraft,
        autoSemanticInjectionEnabled: planAutoInjectDraft,
        autoInjectionMonthlyLimit: Math.max(0, Number(planAutoInjectLimitDraft) || 0),
      });
      setBillingMsg(`Plan ${editingPlan} mis à jour et journalisé (versionné).`);
      onRefresh();
    } catch (err) {
      setBillingMsg(err instanceof Error ? err.message : 'Erreur mise à jour plan');
    }
  };

  const handleSwitchOrgPlan = async (planCode: PlanCode) => {
    setBillingMsg('');
    try {
      await api.setOrganizationPlan(planCode);
      setBillingMsg(`Organisation basculée vers le plan ${planCode}.`);
      onRefresh();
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
      setBillingMsg(`Solde Genuis Credits mis à jour : ${res.organization.creditsBalance}.`);
      onRefresh();
    } catch (err) {
      setBillingMsg(err instanceof Error ? err.message : 'Erreur ajustement crédits');
    }
  };

  const handleCreateCheckout = async (e: React.FormEvent) => {
    e.preventDefault();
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
              ? 'Protection disque 500 Mo / egress Supabase · 16 métriques coûts · Backblaze B2 · Render'
              : 'Supabase 500 MB disk / egress guard · 16 unit cost metrics · Backblaze B2 · Render'}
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
                <span className="text-sm font-semibold text-slate-900 dark:text-white">Supabase PostgreSQL & Auth</span>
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
                DB : {infra.supabase.configured ? 'Live' : 'Sandbox local'} · Cache hit {rc.cacheHitRatioPct}% · Egress économisé {infra.supabase.egressSavedPct ?? 0}%
              </p>
              <p className="text-[11px] text-emerald-600 dark:text-emerald-400 font-medium">
                0 média &amp; 0 base64 en DB · {infra.supabase.base64BlockedCount ?? 0} tentative(s) base64 bloquée(s)
              </p>
              {!infra.supabase.configured && infra.supabase.diagnosticHint && (
                <p className="text-[11px] text-amber-600 dark:text-amber-400 leading-snug">
                  {infra.supabase.diagnosticHint}
                </p>
              )}
            </div>

            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-5 space-y-3">
              <span className="text-sm font-semibold text-slate-900 dark:text-white">Backblaze B2 Storage (Auto-compressé)</span>
              <p className="font-mono text-2xl font-semibold tabular-nums text-slate-900 dark:text-white">
                {infra.backblazeB2.totalMb} Mo
              </p>
              <p className="text-xs text-slate-500">
                {infra.backblazeB2.totalAssets} objets · Gain compression : -{infra.backblazeB2.savedPct ?? 0}% ({infra.supabase.compressionSavingsMb ?? 0} Mo économisés avant envoi B2)
              </p>
              <p className="text-[11px] text-teal-600 dark:text-teal-400">
                {infra.backblazeB2.configured ? 'Bucket B2 privé + proxy public permanent actif' : 'Mode coffre local + B2 privé prêt'}
                {infra.backblazeB2.cdnActive ? ' · CDN actif' : ''}
              </p>
              {!infra.backblazeB2.configured && infra.backblazeB2.diagnosticHint && (
                <p className="text-[11px] text-amber-600 dark:text-amber-400 leading-snug">
                  {infra.backblazeB2.diagnosticHint}
                </p>
              )}
            </div>

            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-5 space-y-3">
              <span className="text-sm font-semibold text-slate-900 dark:text-white">Serveur Render</span>
              <p className="font-mono text-2xl font-semibold tabular-nums text-slate-900 dark:text-white">
                {infra.render.memoryMb} Mo RAM
              </p>
              <p className="text-xs text-slate-500">
                Node {infra.render.nodeVersion} · Région {infra.render.region} · Uptime {infra.render.uptimeSeconds}s
              </p>
              <p className="text-[11px] text-slate-500">Blueprint : render.yaml · Health : /api/health</p>
            </div>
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
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">Empreinte estimée par table Supabase</h2>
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
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">8 Adaptateurs obligatoires (§3.4)</h2>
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
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">Feature Flags</h2>
              <div className="space-y-2">
                {Object.entries(featureFlags).map(([flag, enabled]) => (
                  <div key={flag} className="flex items-center justify-between py-1 text-xs">
                    <span className="font-mono text-slate-700 dark:text-slate-300">{flag}</span>
                    <button
                      onClick={() => toggleFlag(flag)}
                      className={`min-h-[34px] px-3 rounded-lg font-medium ${
                        enabled
                          ? 'bg-teal-600/15 text-teal-700 dark:text-teal-300'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-500'
                      }`}
                    >
                      {enabled ? 'Actif' : 'Désactivé'}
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
          <p className="text-xs text-slate-500">
            Les 16 métriques du Resource Control Center (§29 du cahier des charges V1.0). Estimations unitaires calculées côté serveur.
          </p>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            {[
              { label: 'Coût / 1 000 événements', val: `$${rc.costPer1kEventsUsd}` },
              { label: 'Coût / 1 000 URL crawlées', val: `$${rc.costPer1kCrawlsUsd}` },
              { label: 'Coût / requête SERP', val: `$${rc.costPerSerpQueryUsd}` },
              { label: 'Coût / mot-clé suivi', val: `$${rc.costPerKeywordTrackedUsd}` },
              { label: 'Coût / tâche IA', val: `$${rc.costPerAiTaskUsd}` },
              { label: 'Coût / rapport', val: `$${rc.costPerReportUsd}` },
              { label: 'Coût / site', val: `$${rc.costPerSiteUsd}` },
              { label: 'Coût / tenant', val: `$${rc.costPerTenantUsd}` },
              { label: 'Compute Render', val: `$${rc.computeUsd}` },
              { label: 'Stockage Backblaze B2', val: `$${rc.storageB2Usd}` },
              { label: 'Bande passante (egress)', val: `$${rc.bandwidthUsd}` },
              { label: 'Tokens IA (30j)', val: rc.tokensUsed30d.toLocaleString('fr-FR') },
              { label: 'Taux cache Render', val: `${rc.cacheHitRatioPct}%` },
              { label: 'Coût fournisseurs', val: `$${rc.providerTotalUsd}` },
              { label: 'Marge estimée', val: `${rc.estimatedMarginPct}%` },
              { label: 'Seuil alerte budget', val: `${rc.budgetAlertPct}%` },
            ].map((item) => (
              <div key={item.label} className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-4">
                <p className="text-[11px] text-slate-500">{item.label}</p>
                <p className="font-mono tabular-nums text-lg font-semibold text-slate-900 dark:text-white mt-1">{item.val}</p>
              </div>
            ))}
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
                  <span>Vérification de propriété du site (§6.3)</span>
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
                  <span>Membres, Rôles RBAC & Dissociation de comptes (§6.2 / §30)</span>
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
              <p className="text-xs text-slate-500">Aucun membership Supabase chargé (créez un utilisateur Supabase Auth pour gérer ses droits RBAC).</p>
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
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">Journal d’audit administrateur (§30)</h2>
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
                  <ul className="mt-4 space-y-1.5 text-xs text-slate-600 dark:text-slate-400 font-mono tabular-nums">
                    <li>{p.sitesLimit} sites</li>
                    <li>{p.crawlUrlsPerMonth.toLocaleString('fr-FR')} URL crawl/mois</li>
                    <li>{p.eventsPerMonth.toLocaleString('fr-FR')} events/mois</li>
                    <li>{p.storageB2Gb} Go Backblaze B2</li>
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
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                Administration dynamique des tarifs & quotas (§28)
              </h2>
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
                  value={planPriceDraft}
                  onChange={(e) => setPlanPriceDraft(e.target.value)}
                  placeholder="Tarif affiché (ex: 29 $/mois)"
                  className="min-h-[38px] rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2.5"
                />
                <input
                  type="number"
                  min={1}
                  value={planSitesDraft}
                  onChange={(e) => setPlanSitesDraft(e.target.value)}
                  placeholder="Sites max"
                  className="min-h-[38px] rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2.5 font-mono"
                />
                <input
                  type="number"
                  min={0}
                  value={planCreditsDraft}
                  onChange={(e) => setPlanCreditsDraft(e.target.value)}
                  placeholder="Crédits inclus"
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
                  className="min-h-[38px] rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2.5 font-mono"
                />
              </div>
              <div className="space-y-1.5 pt-1 text-[11px] text-slate-700 dark:text-slate-300">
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
              <span className="font-mono text-xs tabular-nums text-slate-500">
                {paymentTransactions.length} transaction(s)
              </span>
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
                      const numMatch = matched.priceMonthlyLabel.match(/(\d+(?:[.,]\d+)?)/);
                      if (numMatch) setPayAmountUsd(String(Math.max(1, Math.round(Number(numMatch[1].replace(',', '.'))))));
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
                    const numMatch = matched.priceMonthlyLabel.match(/(\d+(?:[.,]\d+)?)/);
                    if (numMatch) setPayAmountUsd(String(Math.max(1, Math.round(Number(numMatch[1].replace(',', '.'))))));
                    setPayCredits(String(matched.creditsIncluded));
                  }
                }}
                className="min-h-[38px] rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2.5 disabled:opacity-50"
              >
                {plans.map((p) => (
                  <option key={p.code} value={p.code}>{p.name}</option>
                ))}
              </select>
              <input
                type="number"
                min={1}
                value={payAmountUsd}
                onChange={(e) => setPayAmountUsd(e.target.value)}
                placeholder="Montant USD"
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
                          <p className="font-medium text-slate-900 dark:text-white">{tx.provider}</p>
                          <p className="text-[11px] text-slate-500 font-mono">{tx.referenceCode}</p>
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
                Rapport complet — Genuis SEO V1.0 (Supabase + Backblaze B2 + Render)
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Architecture unifiée : 5 innovations GEO/Proof-of-Index/Zero-Party/Give-to-Get/Diff-Guard, 8 adaptateurs, 10 outils Geniis et WhatsAds PKCE.
              </p>
            </div>
          </div>

          <section className="space-y-2">
            <h3 className="text-base font-semibold text-slate-900 dark:text-white">1. Stratégie anti-saturation Supabase (500 Mo) & anti-egress</h3>
            <ul className="list-disc pl-5 space-y-1.5 text-xs sm:text-sm">
              <li><strong>Zéro fichier binaire & zéro HTML brut dans Supabase :</strong> médias, PDF et exports d’audit passent vers Backblaze B2 via URL signées directes.</li>
              <li><strong>Rollups journaliers & purge pg_cron 7j :</strong> la table <code className="font-mono">analytics_daily_rollups</code> condense chaque journée en 1 ligne/site.</li>
              <li><strong>Cache serveur Render & Cloudflare CDN :</strong> cache en mémoire côté serveur (<code className="font-mono">X-Cache: HIT</code>) + en-têtes <code className="font-mono">Cache-Control</code>.</li>
            </ul>
          </section>

          <section className="space-y-2">
            <h3 className="text-base font-semibold text-slate-900 dark:text-white">2. Sécurité & séparation stricte de l’écosystème</h3>
            <p className="text-xs sm:text-sm">
              Les 3 plateformes (Genuis SEO, WhatsAds, Geniis) restent indépendantes avec vérification HMAC-SHA256 anti-rejeu 5 minutes, anti-SSRF DNS, 10 outils Geniis contrôlés (HTTP 403 sans validation humaine) et journalisation sans fuite de jeton.
            </p>
          </section>
        </article>
      )}
    </div>
  );
};
