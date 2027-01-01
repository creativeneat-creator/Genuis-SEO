import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNotifications } from '../../lib/notifications';
import {
  AlertTriangle,
  BookOpen,
  Bot,
  Check,
  CheckCircle2,
  ChevronRight,
  Clock,
  ExternalLink,
  FlaskConical,
  Image as ImageIcon,
  KeyRound,
  Lock,
  MessageSquare,
  RefreshCw,
  RotateCcw,
  Send,
  Shield,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  UserCheck,
  Video,
  Wrench,
} from 'lucide-react';
import type {
  AuditReport,
  ExpertMissionRecord,
  ExpertMissionScope,
  ExpertMissionStatus,
  FixEngineStatePayload,
  FixItemRecord,
  GoogleGuidelineRef,
  Lang,
  SiteRecord,
  TitleExperimentRecord,
} from '../../../shared/types';
import { api } from '../../lib/api';
import { useLocale } from '../../lib/locale';
import { formatMoneyConverted } from '../../../shared/worldData';
import {
  classifyFixRouting,
  computePerIssuePricing,
  evaluateFixLiveModeration,
} from '../../../shared/fixModeration';
import { FixStudioModal, type FixStudioMode } from './FixStudioModal';
import { BatchSelectionCheckoutModal } from './BatchSelectionCheckoutModal';

interface FixEnginePanelProps {
  site?: SiteRecord;
  latestAudit?: AuditReport;
  isAdmin?: boolean;
  lang: Lang;
  onRefreshAudit?: () => void;
  onOpenFeexPay?: (opts: {
    kind: 'expert_mission' | 'credits_pack' | 'service_purchase';
    mission?: { id: string; title: string; priceUsd: number };
    creditsAmount?: number;
    serviceId?: string;
  }) => void;
}

type SubTab = 'repairs' | 'shield' | 'experts' | 'guidelines';
type FilterMode = 'all' | 'critical' | 'warning' | 'standard' | 'studio' | 'applied' | 'rolled_back';

const STATUS_LABELS: Record<FixItemRecord['status'], { fr: string; en: string; tone: string }> = {
  proposed: { fr: 'Proposée', en: 'Proposed', tone: 'text-slate-600 dark:text-slate-400' },
  approved: { fr: 'Validée', en: 'Approved', tone: 'text-sky-700 dark:text-sky-400' },
  applied: { fr: 'Appliquée', en: 'Applied', tone: 'text-emerald-700 dark:text-emerald-400' },
  rolled_back: { fr: 'Annulée', en: 'Rolled back', tone: 'text-amber-700 dark:text-amber-400' },
  escalated: { fr: 'Confiée à un expert', en: 'With expert', tone: 'text-indigo-700 dark:text-indigo-400' },
};

const MISSION_STEPS: { key: ExpertMissionStatus; fr: string; en: string }[] = [
  { key: 'requested', fr: 'Demande reçue', en: 'Requested' },
  { key: 'assigned', fr: 'Expert assigné', en: 'Assigned' },
  { key: 'in_progress', fr: 'Corrections en cours', en: 'In progress' },
  { key: 'qa_audit', fr: 'Audit de contrôle', en: 'QA audit' },
  { key: 'delivered', fr: 'Livré', en: 'Delivered' },
];

const SEVERITY_TEXT: Record<'critical' | 'warning' | 'info', { fr: string; en: string; cls: string }> = {
  critical: { fr: 'Critique', en: 'Critical', cls: 'text-rose-700 dark:text-rose-400' },
  warning: { fr: 'Avertissement', en: 'Warning', cls: 'text-amber-700 dark:text-amber-400' },
  info: { fr: 'Info', en: 'Info', cls: 'text-sky-700 dark:text-sky-400' },
};

const MAX_BATCH_APPLY = 20;

const PAYMENT_STATUS_LABELS: Record<string, { fr: string; en: string; cls: string }> = {
  pending: { fr: 'Paiement en attente', en: 'Payment pending', cls: 'text-amber-700 dark:text-amber-400' },
  confirmed: { fr: 'Paiement confirmé', en: 'Payment confirmed', cls: 'text-emerald-700 dark:text-emerald-400' },
  failed: { fr: 'Paiement échoué', en: 'Payment failed', cls: 'text-rose-700 dark:text-rose-400' },
  refunded: { fr: 'Remboursé', en: 'Refunded', cls: 'text-slate-600 dark:text-slate-400' },
};

const formatDateShort = (iso?: string, lang: Lang = 'fr') => {
  if (!iso) return '—';
  try {
    return new Date(iso).toLocaleDateString(lang === 'fr' ? 'fr-FR' : 'en-US', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  } catch {
    return iso.slice(0, 10);
  }
};

export const FixEnginePanel: React.FC<FixEnginePanelProps> = ({
  site,
  latestAudit,
  isAdmin = false,
  lang,
  onRefreshAudit,
  onOpenFeexPay,
}) => {
  const { currency: localeCurrency } = useLocale();
  const [subTab, setSubTab] = useState<SubTab>('repairs');
  const [filter, setFilter] = useState<FilterMode>('all');
  const [state, setState] = useState<FixEngineStatePayload | null>(null);
  const [guidelines, setGuidelines] = useState<GoogleGuidelineRef[]>([]);
  const [loading, setLoading] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [generating, setGenerating] = useState(false);
  const [lockingBaseline, setLockingBaseline] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [batchApplying, setBatchApplying] = useState(false);
  const { notify } = useNotifications();
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'warn' | 'err'; text: string } | null>(null);
  const [allMissionsView, setAllMissionsView] = useState(false);

  useEffect(() => {
    if (!feedback?.text) return;
    notify(feedback.text, {
      tone: feedback.type === 'ok' ? 'success' : feedback.type === 'warn' ? 'warning' : 'error',
      category: 'seo',
    });
  }, [feedback, notify]);

  // Interactive 4-Mode Fix Studio Modal + Batch Cost Checkout Modal + Vault Reveal
  const [studioModalItem, setStudioModalItem] = useState<FixItemRecord | null>(null);
  const [studioInitialMode, setStudioInitialMode] = useState<FixStudioMode>('simple');
  const [batchModalMode, setBatchModalMode] = useState<'ai' | 'human' | null>(null);
  const [revealedVaults, setRevealedVaults] = useState<
    Record<string, { channels?: string[]; loginUrl?: string; username?: string; secret?: string; extraNotes?: string }>
  >({});

  // Title A/B Experiment form
  const [expUrl, setExpUrl] = useState('');
  const [expA, setExpA] = useState('');
  const [expB, setExpB] = useState('');
  const [expDays, setExpDays] = useState(14);
  const [expBusy, setExpBusy] = useState(false);
  const [expDrafts, setExpDrafts] = useState<
    Record<string, { clicksA: string; impressionsA: string; clicksB: string; impressionsB: string }>
  >({});

  // Expert mission form
  const [missionScope, setMissionScope] = useState<ExpertMissionScope>('technical_urgency');
  const [missionNote, setMissionNote] = useState('');
  const [missionIssueIds, setMissionIssueIds] = useState<string[]>([]);
  const [missionSubmitting, setMissionSubmitting] = useState(false);
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [adminDrafts, setAdminDrafts] = useState<
    Record<string, { status: ExpertMissionStatus; expertName: string; videoUrl: string }>
  >({});

  const fr = lang === 'fr';

  const loadState = useCallback(async () => {
    if (!site?.id) {
      setState(null);
      return;
    }
    setLoading(true);
    try {
      const [res, gRes] = await Promise.all([
        api.getFixEngineState(site.id, isAdmin && allMissionsView),
        api.getFixEngineGuidelines(),
      ]);
      setState(res);
      setGuidelines(gRes.guidelines || []);
      setAdminDrafts(() => {
        const next: Record<string, { status: ExpertMissionStatus; expertName: string; videoUrl: string }> = {};
        for (const m of res.expertMissions || []) {
          next[m.id] = {
            status: m.status,
            expertName: m.assignedExpertName || '',
            videoUrl: m.videoSummaryUrl || '',
          };
        }
        return next;
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : fr ? 'Impossible de charger les réparations.' : 'Failed to load fixes.',
      });
    } finally {
      setLoading(false);
    }
  }, [site?.id, isAdmin, allMissionsView, fr]);

  useEffect(() => {
    void loadState();
  }, [loadState]);

  useEffect(() => {
    if (site?.normalizedDomain) {
      setExpUrl((cur) => cur || `https://${site.normalizedDomain}/`);
    }
  }, [site?.normalizedDomain]);

  const items = state?.items || [];
  const appliedCount = useMemo(() => items.filter((i) => i.status === 'applied').length, [items]);
  const proposedCount = useMemo(() => items.filter((i) => i.status === 'proposed' || i.status === 'approved').length, [items]);
  const potentialGainPts = useMemo(
    () => items.filter((i) => i.status !== 'applied' && i.status !== 'rolled_back').reduce((s, i) => s + i.estimatedScoreGainPts, 0),
    [items]
  );
  const regressions = state?.regressions || [];
  const expertScopes = state?.pricing?.expertScopes || [];

  const filteredItems = useMemo(() => {
    return items.filter((item) => {
      if (filter === 'critical') return item.severity === 'critical';
      if (filter === 'warning') return item.severity === 'warning';
      if (filter === 'standard') return item.tier === 'standard_auto';
      if (filter === 'studio') return item.tier === 'studio_advanced';
      if (filter === 'applied') return item.status === 'applied';
      if (filter === 'rolled_back') return item.status === 'rolled_back';
      return true;
    });
  }, [items, filter]);

  const selectedTotals = useMemo(() => {
    const selected = items.filter((i) => selectedIds.includes(i.id));
    let aiCredits = 0;
    let expertUsd = 0;
    for (const it of selected) {
      const p = computePerIssuePricing({ category: it.category, severity: it.severity, title: it.title });
      aiCredits += it.aiCreditsCost ?? p.aiCredits;
      expertUsd += it.expertPriceUsd ?? p.expertUsd;
    }
    return {
      count: selected.length,
      aiCredits,
      expertUsd: selected.length > 0 ? Math.max(29, expertUsd) : 0,
    };
  }, [items, selectedIds]);

  const estimatedQuote = useMemo(() => {
    const scopeDef = expertScopes.find((s) => s.scope === missionScope);
    if (!scopeDef) return null;
    const allIssues = latestAudit?.issues || [];
    const targetIssues = missionIssueIds.length > 0 ? allIssues.filter((i) => missionIssueIds.includes(i.id)) : allIssues;
    const criticals = targetIssues.filter((i) => i.severity === 'critical').length;
    const cappedCritical = Math.min(20, Math.max(0, criticals));
    const extraIssues = Math.max(0, Math.min(25, targetIssues.length - cappedCritical));
    return {
      priceUsd: scopeDef.baseUsd + cappedCritical * scopeDef.perCriticalUsd + extraIssues * 8,
      days: scopeDef.deliveryDays,
      issuesCount: targetIssues.length,
      criticalCount: criticals,
    };
  }, [expertScopes, missionScope, latestAudit?.issues, missionIssueIds]);

  const handleGenerateStandard = async () => {
    if (!site?.id || generating) return;
    setGenerating(true);
    setFeedback(null);
    try {
      const res = await api.generateStandardFixes(site.id);
      setFeedback({
        type: 'ok',
        text: fr
          ? `${res.generatedCount} correction(s) standard conforme(s) Google prête(s) à prévisualiser (0 crédit).`
          : `${res.generatedCount} Google-compliant standard fix(es) ready to review (0 credits).`,
      });
      await loadState();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : fr ? 'Génération impossible.' : 'Unable to generate fixes.',
      });
    } finally {
      setGenerating(false);
    }
  };

  const handleStudioGenerate = async (item: FixItemRecord, includeVisual: boolean) => {
    setBusyId(item.id);
    setFeedback(null);
    try {
      const res = await api.generateStudioFix({ itemId: item.id, includeVisual, lang });
      setFeedback({
        type: 'ok',
        text: fr
          ? `Variantes éditoriales${includeVisual ? ' & brief visuel' : ''} générées (${res.creditsCharged} crédits). Solde : ${res.creditsBalance}.`
          : `Editorial variants${includeVisual ? ' & visual brief' : ''} generated (${res.creditsCharged} credits). Balance: ${res.creditsBalance}.`,
      });
      await loadState();
      onRefreshAudit?.();
    } catch (err) {
      setFeedback({
        type: 'warn',
        text:
          err instanceof Error
            ? err.message
            : fr
              ? 'Le Studio Éditorial & Visuel n’est pas disponible sur ce serveur.'
              : 'Editorial & Visual Studio is unavailable on this server.',
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleSelectVariant = async (itemId: string, variantId: string) => {
    setBusyId(itemId);
    try {
      await api.selectFixVariant(itemId, variantId);
      await loadState();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Error' });
    } finally {
      setBusyId(null);
    }
  };

  const handleApply = async (item: FixItemRecord) => {
    setBusyId(item.id);
    setFeedback(null);
    try {
      await api.applyFixItem(item.id);
      setSelectedIds((prev) => prev.filter((id) => id !== item.id));
      setFeedback({
        type: 'ok',
        text: fr
          ? `Correction « ${item.title} » appliquée. Disponible dans l’onglet Intégrations pour déploiement multi-CMS.`
          : `Fix "${item.title}" applied. Ready in Integrations for multi-CMS deployment.`,
      });
      await loadState();
      onRefreshAudit?.();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Error' });
    } finally {
      setBusyId(null);
    }
  };

  const handleRollback = async (item: FixItemRecord) => {
    setBusyId(item.id);
    setFeedback(null);
    try {
      await api.rollbackFixItem(item.id);
      setFeedback({
        type: 'warn',
        text: fr ? `Retour arrière effectué pour « ${item.title} ».` : `Rolled back "${item.title}".`,
      });
      await loadState();
      onRefreshAudit?.();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Error' });
    } finally {
      setBusyId(null);
    }
  };

  const handleBatchApply = async () => {
    if (!site?.id || selectedIds.length === 0 || batchApplying) return;
    setBatchApplying(true);
    setFeedback(null);
    try {
      const res = await api.batchApplyFixes(site.id, selectedIds);
      setSelectedIds([]);
      setFeedback({
        type: 'ok',
        text: fr
          ? `${res.appliedCount} correction(s) appliquée(s) en lot avec rollback individuel actif.`
          : `${res.appliedCount} fix(es) applied in batch with individual rollback enabled.`,
      });
      await loadState();
      onRefreshAudit?.();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Error' });
    } finally {
      setBatchApplying(false);
    }
  };

  const handleLockBaseline = async () => {
    if (!site?.id || lockingBaseline) return;
    setLockingBaseline(true);
    setFeedback(null);
    try {
      await api.lockFixBaseline(site.id);
      setFeedback({
        type: 'ok',
        text: fr
          ? 'Bouclier anti-régression verrouillé sur le dernier audit.'
          : 'Anti-regression shield locked to the latest audit.',
      });
      await loadState();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Error' });
    } finally {
      setLockingBaseline(false);
    }
  };

  const handleEscalateShortcut = (item: FixItemRecord) => {
    setStudioModalItem(item);
    setStudioInitialMode('human_expert');
  };

  const handleRevealVault = async (missionId: string) => {
    setBusyId(missionId);
    try {
      const res = await api.revealMissionVault(missionId);
      setRevealedVaults((prev) => ({ ...prev, [missionId]: res.vault }));
      await loadState();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Vault error' });
    } finally {
      setBusyId(null);
    }
  };

  const handlePurgeVault = async (missionId: string) => {
    setBusyId(missionId);
    try {
      await api.purgeMissionVault(missionId);
      setRevealedVaults((prev) => {
        const next = { ...prev };
        delete next[missionId];
        return next;
      });
      setFeedback({ type: 'ok', text: fr ? 'Coffre d’accès purgé définitivement.' : 'Access vault purged.' });
      await loadState();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Error' });
    } finally {
      setBusyId(null);
    }
  };

  const handleCreateExperiment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!site?.id || expA.trim().length < 5 || expB.trim().length < 5) return;
    setExpBusy(true);
    setFeedback(null);
    try {
      await api.createTitleExperiment({
        siteId: site.id,
        targetUrl: expUrl.trim() || `https://${site.normalizedDomain}/`,
        variantA: expA.trim(),
        variantB: expB.trim(),
        durationDays: expDays,
      });
      setExpA('');
      setExpB('');
      setFeedback({
        type: 'ok',
        text: fr ? 'Test A/B de titres créé.' : 'Title A/B test created.',
      });
      await loadState();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Error' });
    } finally {
      setExpBusy(false);
    }
  };

  const handleUpdateExperiment = async (exp: TitleExperimentRecord, nextStatus?: TitleExperimentRecord['status']) => {
    const draft = expDrafts[exp.id];
    setBusyId(exp.id);
    try {
      await api.updateTitleExperiment(exp.id, {
        status: nextStatus || exp.status,
        clicksA: draft ? Number(draft.clicksA) || 0 : exp.clicksA,
        impressionsA: draft ? Number(draft.impressionsA) || 0 : exp.impressionsA,
        clicksB: draft ? Number(draft.clicksB) || 0 : exp.clicksB,
        impressionsB: draft ? Number(draft.impressionsB) || 0 : exp.impressionsB,
      });
      await loadState();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Error' });
    } finally {
      setBusyId(null);
    }
  };

  const handleCreateMission = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!site?.id || missionSubmitting) return;
    setMissionSubmitting(true);
    setFeedback(null);
    try {
      const res = await api.createExpertMission({
        siteId: site.id,
        scope: missionScope,
        issueIds: missionIssueIds,
        note: missionNote.trim() || undefined,
      });
      setMissionNote('');
      setMissionIssueIds([]);
      setFeedback({
        type: 'ok',
        text: fr
          ? `Mission #${res.mission.id} transmise à l’équipe SEO (${formatMoneyConverted(res.mission.quotedPriceUsd, 'USD', localeCurrency, lang)}, délai estimé ${res.mission.estimatedDeliveryDays} j).`
          : `Mission #${res.mission.id} submitted to SEO team (${formatMoneyConverted(res.mission.quotedPriceUsd, 'USD', localeCurrency, lang)}, est. ${res.mission.estimatedDeliveryDays} days).`,
      });
      await loadState();
      if (onOpenFeexPay && res.mission.quotedPriceUsd > 0) {
        onOpenFeexPay({
          kind: 'expert_mission',
          mission: {
            id: res.mission.id,
            title: `${res.mission.scopeLabel} · ${res.mission.siteName}`,
            priceUsd: res.mission.quotedPriceUsd,
          },
        });
      }
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Error' });
    } finally {
      setMissionSubmitting(false);
    }
  };

  const handleSendMissionNote = async (missionId: string) => {
    const text = (replyDrafts[missionId] || '').trim();
    if (!text) return;
    setBusyId(missionId);
    try {
      await api.updateExpertMission(missionId, { clientNote: text });
      setReplyDrafts((prev) => ({ ...prev, [missionId]: '' }));
      await loadState();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Error' });
    } finally {
      setBusyId(null);
    }
  };

  const handleAdminUpdateMission = async (mission: ExpertMissionRecord, verifyJ30 = false) => {
    const draft = adminDrafts[mission.id];
    if (!draft && !verifyJ30) return;
    setBusyId(mission.id);
    try {
      await api.updateExpertMission(mission.id, {
        status: draft?.status,
        assignedExpertName: draft?.expertName,
        videoSummaryUrl: draft?.videoUrl,
        verifyJ30,
      });
      setFeedback({
        type: 'ok',
        text: verifyJ30
          ? fr ? 'Vérification J+30 enregistrée.' : 'Day+30 verification recorded.'
          : fr ? 'Statut mission mis à jour.' : 'Mission status updated.',
      });
      await loadState();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Error' });
    } finally {
      setBusyId(null);
    }
  };

  if (!site) {
    return (
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-8 text-center text-sm text-slate-500">
        {fr ? 'Sélectionnez un site pour accéder au moteur de réparation.' : 'Select a site to open the fix engine.'}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header & Primary Action */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div className="space-y-1">
          <h2 className="text-lg sm:text-xl font-semibold text-slate-900 dark:text-white tracking-tight">
            {fr ? 'Centre de Réparations & Experts' : 'Fix & Expert Center'}
          </h2>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
            {fr
              ? 'Palier 1 inclus et déterministe · Palier 2 Studio Éditorial & Visuel (crédits) · Palier 3 Expert SEO humain. Chaque action cite la norme Google officielle.'
              : 'Tier 1 included & deterministic · Tier 2 Editorial & Visual Studio (credits) · Tier 3 Human SEO Expert. Every item cites the official Google guideline.'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleGenerateStandard}
            disabled={generating || !latestAudit}
            className="inline-flex items-center justify-center gap-2 min-h-[40px] px-4 rounded-xl bg-teal-600 hover:bg-teal-700 disabled:opacity-50 text-white text-xs sm:text-sm font-medium whitespace-nowrap transition-colors"
          >
            <Wrench className={`w-4 h-4 ${generating ? 'animate-spin' : ''}`} />
            <span>
              {generating
                ? fr ? 'Analyse des correctifs…' : 'Generating…'
                : fr ? 'Générer réparations (Palier 1)' : 'Generate standard fixes'}
            </span>
          </button>
          <button
            type="button"
            onClick={() => void loadState()}
            disabled={loading}
            className="inline-flex items-center justify-center min-h-[40px] w-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0F1623] text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
            aria-label={fr ? 'Actualiser' : 'Refresh'}
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Feedback Banner */}
      {feedback && (
        <div
          role="status"
          className={`rounded-xl border px-4 py-3 text-xs sm:text-sm flex items-center justify-between gap-3 ${
            feedback.type === 'ok'
              ? 'border-emerald-500/30 bg-emerald-500/5 text-emerald-800 dark:text-emerald-300'
              : feedback.type === 'warn'
                ? 'border-amber-500/30 bg-amber-500/5 text-amber-800 dark:text-amber-300'
                : 'border-rose-500/30 bg-rose-500/5 text-rose-800 dark:text-rose-300'
          }`}
        >
          <span>{feedback.text}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-xs opacity-70 hover:opacity-100 whitespace-nowrap shrink-0"
          >
            {fr ? 'Fermer' : 'Dismiss'}
          </button>
        </div>
      )}

      {/* 4-Column KPI Strip */}
      <div className="grid grid-cols-2 xl:grid-cols-4 gap-3 sm:gap-4">
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-4 sm:p-5">
          <p className="text-[11px] uppercase tracking-wider text-slate-500 dark:text-slate-400">
            {fr ? 'Corrections prêtes' : 'Fixes queued'}
          </p>
          <p className="font-mono text-2xl sm:text-3xl font-semibold tabular-nums text-slate-900 dark:text-white mt-1.5">
            {proposedCount}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            {items.length} {fr ? 'au total' : 'total'} · {fr ? 'rollback 1 clic' : '1-click rollback'}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-4 sm:p-5">
          <p className="text-[11px] uppercase tracking-wider text-slate-500 dark:text-slate-400">
            {fr ? 'Déjà appliquées' : 'Applied'}
          </p>
          <p className="font-mono text-2xl sm:text-3xl font-semibold tabular-nums text-emerald-700 dark:text-emerald-400 mt-1.5">
            {appliedCount}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            {fr ? 'Prêtes à déployer en Intégrations' : 'Ready in Integrations'}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-4 sm:p-5">
          <p className="text-[11px] uppercase tracking-wider text-slate-500 dark:text-slate-400">
            {fr ? 'Gain estimé' : 'Est. score lift'}
          </p>
          <p className="font-mono text-2xl sm:text-3xl font-semibold tabular-nums text-teal-700 dark:text-teal-400 mt-1.5">
            +{Math.min(40, potentialGainPts)} pts
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            {fr ? 'Solde crédits' : 'Credit balance'} ·{' '}
            <span className="font-mono tabular-nums">{state?.creditsBalance ?? 0}</span>
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-4 sm:p-5">
          <p className="text-[11px] uppercase tracking-wider text-slate-500 dark:text-slate-400">
            {fr ? 'Bouclier SEO' : 'SEO Shield'}
          </p>
          <p
            className={`font-mono text-2xl sm:text-3xl font-semibold tabular-nums mt-1.5 ${
              regressions.length > 0
                ? 'text-rose-700 dark:text-rose-400'
                : state?.baseline
                  ? 'text-emerald-700 dark:text-emerald-400'
                  : 'text-slate-900 dark:text-white'
            }`}
          >
            {state?.baseline ? (regressions.length > 0 ? `${regressions.length} alerte${regressions.length > 1 ? 's' : ''}` : 'Protégé') : 'Inactif'}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            {state?.baseline
              ? `${fr ? 'Réf.' : 'Locked'} ${formatDateShort(state.baseline.lockedAt, lang)}`
              : fr ? 'Aucune référence figée' : 'No locked baseline'}
          </p>
        </div>
      </div>

      {/* Single-line Scrollable Sub-Tabs */}
      <div className="overflow-x-auto -mx-1 px-1 pb-1">
        <div className="flex items-center gap-1 border-b border-slate-200 dark:border-slate-800 min-w-max">
          {(
            [
              { id: 'repairs', icon: SlidersHorizontal, label: fr ? 'Réparations (Palier 1 & 2)' : 'Fixes (Tier 1 & 2)' },
              { id: 'shield', icon: Shield, label: fr ? 'Bouclier & Tests A/B' : 'Shield & A/B Tests' },
              {
                id: 'experts',
                icon: UserCheck,
                label: fr
                  ? `Experts Humains (${state?.expertMissions?.length || 0})`
                  : `Human Experts (${state?.expertMissions?.length || 0})`,
              },
              {
                id: 'guidelines',
                icon: BookOpen,
                label: fr
                  ? `Normes Google (${state?.guidelinesCount || guidelines.length || 12})`
                  : `Google Guidelines (${state?.guidelinesCount || guidelines.length || 12})`,
              },
            ] as const
          ).map((t) => {
            const Icon = t.icon;
            const active = subTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setSubTab(t.id)}
                className={`inline-flex items-center gap-2 min-h-[42px] px-4 text-xs sm:text-sm font-medium whitespace-nowrap shrink-0 border-b-2 transition-colors ${
                  active
                    ? 'border-teal-600 text-teal-700 dark:text-teal-400'
                    : 'border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* TAB 1: REPAIRS (TIER 1 & TIER 2) */}
      {subTab === 'repairs' && (
        <div className="space-y-5">
          {/* 3-Tier Overview Bar (clean hairline, zero badge soup) */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 sm:gap-4 items-stretch">
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-4 flex flex-col justify-between gap-2">
              <div>
                <p className="text-[11px] uppercase tracking-wider text-teal-700 dark:text-teal-400 font-medium">
                  Palier 1 · {fr ? 'Inclus' : 'Included'}
                </p>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white mt-1">
                  {fr ? 'Réparation Automatique Standard' : 'Standard Automatic Repair'}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  {fr
                    ? 'Règles déterministes exactes : canonical, viewport, JSON-LD, robots.txt, sitemap, ALT, LCP, en-têtes sécurité.'
                    : 'Deterministic rules: canonical, viewport, JSON-LD, robots.txt, sitemap, ALT, LCP, security headers.'}
                </p>
              </div>
              <p className="text-xs font-mono text-slate-600 dark:text-slate-300 tabular-nums">0 crédit</p>
            </div>
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-4 flex flex-col justify-between gap-2">
              <div>
                <p className="text-[11px] uppercase tracking-wider text-slate-700 dark:text-slate-300 font-medium">
                  Palier 2 · {fr ? 'Payant crédits' : 'Credit add-on'}
                </p>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white mt-1">
                  {fr ? 'Studio Éditorial & Visuel' : 'Editorial & Visual Studio'}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  {fr
                    ? '3 variantes éditoriales prêtes à tester, conformes aux limites de pixels Google, plus un brief visuel WebP/AVIF & ALT (sans fichier image généré).'
                    : '3 testable editorial variants aligned with Google snippet guidelines, plus a WebP/AVIF & ALT visual brief (no image file generated).'}
                </p>
              </div>
              <p className="text-xs font-mono text-slate-600 dark:text-slate-300 tabular-nums">
                {state?.pricing?.studioCopyCredits ?? 15} crédits texte · {state?.pricing?.studioVisualCredits ?? 25} crédits + brief visuel
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-4 flex flex-col justify-between gap-2">
              <div>
                <p className="text-[11px] uppercase tracking-wider text-indigo-700 dark:text-indigo-400 font-medium">
                  Palier 3 · {fr ? 'Premium humain' : 'Human premium'}
                </p>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white mt-1">
                  {fr ? 'Intervention d’Expert SEO' : 'Human SEO Expert Intervention'}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  {fr
                    ? 'Un spécialiste senior reprend vos pages critiques avec jalons tracés, synthèse vidéo et contrôle J+30.'
                    : 'A senior specialist fixes critical issues with tracked milestones, video recap, and Day+30 verification.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSubTab('experts')}
                className="inline-flex items-center gap-1 text-xs font-medium text-indigo-700 dark:text-indigo-400 hover:underline w-fit"
              >
                <span>{fr ? 'Demander un devis précis' : 'Request tailored quote'}</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Filter & Batch Bar */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="overflow-x-auto -mx-1 px-1">
              <div className="flex items-center gap-1.5 min-w-max">
                {(
                  [
                    { id: 'all', label: fr ? 'Tous' : 'All' },
                    { id: 'critical', label: fr ? 'Critiques' : 'Critical' },
                    { id: 'warning', label: fr ? 'Avertissements' : 'Warnings' },
                    { id: 'standard', label: fr ? 'Standard' : 'Standard' },
                    { id: 'studio', label: fr ? 'Studio' : 'Studio' },
                    { id: 'applied', label: fr ? 'Appliqués' : 'Applied' },
                    { id: 'rolled_back', label: fr ? 'Annulés' : 'Rolled back' },
                  ] as const
                ).map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setFilter(f.id)}
                    className={`min-h-[34px] px-3 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                      filter === f.id
                        ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                        : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/70'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>
            {selectedIds.length > 0 && (
              <div className="flex flex-wrap items-center gap-2 shrink-0 rounded-xl border border-teal-500/30 bg-teal-500/[0.06] px-3 py-2">
                <span className="text-xs font-mono font-semibold text-slate-900 dark:text-white tabular-nums">
                  {selectedTotals.count} {fr ? 'cochée(s)' : 'checked'} · IA {selectedTotals.aiCredits} cr. · Expert {formatMoneyConverted(selectedTotals.expertUsd, 'USD', localeCurrency, lang)}
                </span>
                <button
                  type="button"
                  onClick={() => setSelectedIds([])}
                  className="text-xs text-slate-500 hover:text-slate-900 dark:hover:text-white whitespace-nowrap px-1"
                >
                  {fr ? 'Effacer' : 'Clear'}
                </button>
                <button
                  type="button"
                  onClick={handleBatchApply}
                  disabled={batchApplying}
                  className="inline-flex items-center justify-center gap-1.5 min-h-[34px] px-3 rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-medium whitespace-nowrap"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>{batchApplying ? (fr ? 'Application…' : 'Applying…') : (fr ? 'Appliquer (0 cr.)' : 'Apply (0 cr.)')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setBatchModalMode('ai')}
                  className="inline-flex items-center justify-center gap-1.5 min-h-[34px] px-3 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold whitespace-nowrap"
                >
                  <Bot className="w-3.5 h-3.5" />
                  <span>{fr ? `Expert IA (${selectedTotals.aiCredits} cr.)` : `AI Expert (${selectedTotals.aiCredits} cr.)`}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setBatchModalMode('human')}
                  className="inline-flex items-center justify-center gap-1.5 min-h-[34px] px-3 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold whitespace-nowrap"
                >
                  <UserCheck className="w-3.5 h-3.5" />
                  <span>{fr ? `Expert Humain → Caisse` : `Human Expert → Checkout`}</span>
                </button>
              </div>
            )}
          </div>

          {/* Honest notice when Studio is not configured server-side */}
          {state && !state.studioAvailable && (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900/50 px-4 py-3 text-xs text-slate-600 dark:text-slate-400 flex items-start gap-2.5">
              <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
              <span>
                {fr
                  ? 'Le Studio Éditorial & Visuel (Palier 2) est momentanément indisponible sur cet environnement : aucun crédit ne sera débité. Le Palier 1 (gratuit) et le Palier 3 (Experts humains) restent pleinement opérationnels.'
                  : 'The Editorial & Visual Studio (Tier 2) is currently unavailable on this environment: no credits will be charged. Tier 1 (included) and Tier 3 (Human experts) remain fully available.'}
              </span>
            </div>
          )}

          {/* Items List */}
          {filteredItems.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-8 sm:p-10 text-center space-y-3">
              <p className="text-sm font-medium text-slate-900 dark:text-white">
                {items.length === 0
                  ? fr ? 'Aucune réparation générée pour ce site.' : 'No fixes generated for this site yet.'
                  : fr ? 'Aucun élément ne correspond à ce filtre.' : 'No items match this filter.'}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                {latestAudit
                  ? fr
                    ? 'Lancez le Palier 1 pour transformer les anomalies de votre dernier audit en correctifs précis avec aperçu Avant / Après.'
                    : 'Run Tier 1 to turn findings from your latest audit into concrete before/after patches.'
                  : fr
                    ? 'Exécutez d’abord un audit technique pour alimenter le moteur de réparation.'
                    : 'Run a technical audit first to populate the fix engine.'}
              </p>
              {items.length === 0 && latestAudit && (
                <button
                  type="button"
                  onClick={handleGenerateStandard}
                  disabled={generating}
                  className="inline-flex items-center gap-2 min-h-[40px] px-4 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs sm:text-sm font-medium"
                >
                  <Wrench className="w-4 h-4" />
                  <span>{fr ? 'Générer maintenant (Palier 1)' : 'Generate now (Tier 1)'}</span>
                </button>
              )}
            </div>
          ) : (
            <div className="space-y-4">
              {filteredItems.map((item) => {
                const st = STATUS_LABELS[item.status];
                const sev = SEVERITY_TEXT[item.severity];
                const checked = selectedIds.includes(item.id);
                const isBusy = busyId === item.id;
                const canSelect = item.status === 'proposed' || item.status === 'approved' || item.status === 'rolled_back';
                const routing = classifyFixRouting({
                  category: item.category,
                  title: item.title,
                  fieldLabel: item.fieldLabel,
                  hasLiveConnector: state?.hasLiveConnector,
                });
                const pricing = computePerIssuePricing({
                  category: item.category,
                  severity: item.severity,
                  title: item.title,
                });
                const unitAi = item.aiCreditsCost ?? pricing.aiCredits;
                const unitUsd = item.expertPriceUsd ?? pricing.expertUsd;
                const liveMod = evaluateFixLiveModeration({
                  category: item.category,
                  fieldLabel: item.fieldLabel,
                  beforeValue: item.beforeValue,
                  afterValue: item.afterValue,
                  lang,
                });
                return (
                  <article
                    key={item.id}
                    className={`rounded-2xl border bg-white dark:bg-[#0F1623] p-4 sm:p-5 space-y-4 transition-colors ${
                      checked ? 'border-teal-500 ring-1 ring-teal-500/20' : 'border-slate-200 dark:border-slate-800'
                    }`}
                  >
                    {/* Card Header — unboxed inline metadata with · */}
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                      <div className="flex items-start gap-3 min-w-0">
                        {canSelect && (
                          <input
                            type="checkbox"
                            checked={checked}
                            disabled={!checked && selectedIds.length >= MAX_BATCH_APPLY}
                            onChange={(e) => {
                              if (e.target.checked) {
                                if (selectedIds.length >= MAX_BATCH_APPLY) {
                                  setFeedback({
                                    type: 'warn',
                                    text: fr
                                      ? `Limite de ${MAX_BATCH_APPLY} corrections par lot atteinte. Appliquez d’abord ce lot avant d’en sélectionner d’autres.`
                                      : `Batch limit of ${MAX_BATCH_APPLY} fixes reached. Apply this batch first.`,
                                  });
                                  return;
                                }
                                setSelectedIds((prev) => [...prev, item.id]);
                              } else {
                                setSelectedIds((prev) => prev.filter((id) => id !== item.id));
                              }
                            }}
                            className="mt-1 h-4 w-4 rounded border-slate-300 dark:border-slate-600 text-teal-600 focus:ring-teal-500 disabled:opacity-40 shrink-0"
                            aria-label={item.title}
                          />
                        )}
                        <div className="min-w-0 space-y-1">
                          <h3 className="text-sm sm:text-base font-semibold text-slate-900 dark:text-white leading-snug">
                            {item.title}
                          </h3>
                          <p className="text-xs text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                            <span className={`font-medium ${sev.cls}`}>{fr ? sev.fr : sev.en}</span>
                            <span aria-hidden="true">·</span>
                            <span className={`font-medium ${st.tone}`}>{fr ? st.fr : st.en}</span>
                            <span aria-hidden="true">·</span>
                            <span className={routing.feasibilityMode === 'auto_console' ? 'text-teal-700 dark:text-teal-400 font-medium' : 'text-amber-700 dark:text-amber-400 font-medium'}>
                              {fr ? routing.badgeLabelFr : routing.badgeLabelEn}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
                              Score {liveMod.beforeScore}→{liveMod.score}/100 (+{item.estimatedScoreGainPts} pts)
                            </span>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono truncate max-w-[240px]">{item.targetUrl}</span>
                          </p>
                        </div>
                      </div>
                      <div className="flex flex-col items-start sm:items-end gap-1 shrink-0">
                        <span className="text-xs font-mono tabular-nums font-semibold text-slate-900 dark:text-white">
                          {fr ? 'Coût unitaire :' : 'Unit cost:'} 0 cr. | IA {unitAi} cr. | Expert {formatMoneyConverted(unitUsd, 'USD', localeCurrency, lang)}
                        </span>
                        <a
                          href={item.guideline.officialUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 text-xs text-teal-700 dark:text-teal-400 hover:underline whitespace-nowrap"
                        >
                          <span className="font-mono">{item.guideline.code}</span>
                          <span className="hidden sm:inline">· {item.guideline.domain}</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      </div>
                    </div>

                    {/* Google Guideline Policy Note */}
                    <p className="text-xs text-slate-600 dark:text-slate-400">
                      <span className="font-medium text-slate-800 dark:text-slate-200">{item.guideline.title} :</span>{' '}
                      {item.guideline.requirement}
                    </p>

                    {item.liveVerification && (
                      <div
                        className={`rounded-xl px-3 py-2 text-xs border ${
                          item.liveVerification.status === 'verified_live'
                            ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-800 dark:text-emerald-300'
                            : 'border-amber-500/30 bg-amber-500/10 text-amber-800 dark:text-amber-300'
                        }`}
                      >
                        <span className="font-semibold">{fr ? 'Contrôle live : ' : 'Live verification: '}</span>
                        <span>{item.liveVerification.detail}</span>
                      </div>
                    )}

                    {/* Studio Variants Selector (when present) */}
                    {item.variants && item.variants.length > 0 && (
                      <div className="space-y-2">
                        <p className="text-[11px] uppercase tracking-wider text-slate-500 dark:text-slate-400 font-medium">
                          {fr ? 'Variantes éditoriales conformes Google' : 'Google-compliant editorial variants'}
                        </p>
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5 items-stretch">
                          {item.variants.map((v) => {
                            const selected = item.selectedVariantId === v.id;
                            return (
                              <button
                                key={v.id}
                                type="button"
                                disabled={isBusy}
                                onClick={() => handleSelectVariant(item.id, v.id)}
                                className={`text-left p-3 rounded-xl border transition-colors flex flex-col justify-between gap-2 ${
                                  selected
                                    ? 'border-teal-600 bg-teal-500/5 dark:bg-teal-500/10'
                                    : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                                }`}
                              >
                                <div className="space-y-1">
                                  <p className="text-xs font-semibold text-slate-900 dark:text-white flex items-center justify-between gap-2">
                                    <span>{v.label}</span>
                                    {selected && <Check className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400 shrink-0" />}
                                  </p>
                                  <p className="text-xs text-slate-700 dark:text-slate-300 line-clamp-2">
                                    {v.title || v.metaDescription || v.altText || v.contentSnippet}
                                  </p>
                                </div>
                                <p className="text-[11px] text-slate-500 dark:text-slate-400">{v.rationale}</p>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {/* Visual Brief & Real WebP Asset (when generated via Studio) */}
                    {item.visualBrief && (
                      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/40 p-3.5 space-y-2.5 text-xs">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <p className="font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                            <ImageIcon className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                            <span>{fr ? 'Visuel & Brief conforme Google Images & LCP' : 'Visual & Brief (Google Images & LCP)'}</span>
                          </p>
                          {item.visualAssetUrl && (
                            <a
                              href={item.visualAssetUrl}
                              download={item.visualBrief.recommendedFilename || 'seo-visual.webp'}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 text-[11px] font-medium text-teal-700 dark:text-teal-400 hover:underline"
                            >
                              {fr ? 'Télécharger le WebP (1200×630)' : 'Download WebP (1200×630)'}
                            </a>
                          )}
                        </div>
                        {item.visualAssetUrl && (
                          <div className="rounded-lg overflow-hidden border border-slate-200 dark:border-slate-700 bg-slate-950 max-w-md">
                            <img
                              src={item.visualAssetUrl}
                              alt={item.visualBrief.recommendedAlt}
                              width={1200}
                              height={630}
                              className="w-full h-auto block object-cover"
                            />
                          </div>
                        )}
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1 text-slate-600 dark:text-slate-400">
                          <p><span className="text-slate-800 dark:text-slate-200 font-medium">Fichier :</span> <span className="font-mono">{item.visualBrief.recommendedFilename}</span></p>
                          <p><span className="text-slate-800 dark:text-slate-200 font-medium">Format :</span> {item.visualBrief.formatAdvice}</p>
                          <p><span className="text-slate-800 dark:text-slate-200 font-medium">Dimensions :</span> {item.visualBrief.dimensionsAdvice}</p>
                          <p><span className="text-slate-800 dark:text-slate-200 font-medium">ALT :</span> {item.visualBrief.recommendedAlt}</p>
                        </div>
                        <p className="text-slate-500 dark:text-slate-400">{item.visualBrief.compositionNote}</p>
                      </div>
                    )}

                    {/* Avant / Après 2-column Diff */}
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 items-stretch">
                      <div className="rounded-xl border border-rose-500/20 bg-rose-500/[0.03] p-3 flex flex-col">
                        <p className="text-[11px] uppercase tracking-wider text-rose-700 dark:text-rose-400 font-medium mb-1.5">
                          {fr ? 'Avant' : 'Before'} · {item.fieldLabel}
                        </p>
                        <pre className="font-mono text-[11px] sm:text-xs text-slate-700 dark:text-slate-300 whitespace-pre-wrap break-words flex-1 leading-relaxed">
                          {item.beforeValue}
                        </pre>
                      </div>
                      <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/[0.04] p-3 flex flex-col">
                        <p className="text-[11px] uppercase tracking-wider text-emerald-700 dark:text-emerald-400 font-medium mb-1.5">
                          {fr ? 'Après (proposition en direct)' : 'After (live proposal)'} · {item.sourceLabel}
                        </p>
                        <pre className="font-mono text-[11px] sm:text-xs text-slate-900 dark:text-slate-100 whitespace-pre-wrap break-words flex-1 leading-relaxed">
                          {item.afterValue}
                        </pre>
                      </div>
                    </div>

                    {/* Actions Row */}
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setStudioModalItem(item);
                            setStudioInitialMode('simple');
                          }}
                          className="inline-flex items-center gap-1.5 min-h-[36px] px-4 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold whitespace-nowrap transition-colors"
                        >
                          <Sparkles className="w-3.5 h-3.5" />
                          <span>{fr ? 'Corriger (4 options)' : 'Fix (4 options)'}</span>
                        </button>
                        {item.status !== 'applied' ? (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleApply(item)}
                            className="inline-flex items-center gap-1.5 min-h-[36px] px-3 rounded-lg border border-teal-500/40 text-teal-700 dark:text-teal-300 hover:bg-teal-500/10 disabled:opacity-50 text-xs font-medium whitespace-nowrap transition-colors"
                          >
                            <Check className="w-3.5 h-3.5" />
                            <span>{fr ? 'Appliquer vite' : 'Quick apply'}</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleRollback(item)}
                            className="inline-flex items-center gap-1.5 min-h-[36px] px-3 rounded-lg border border-amber-500/40 text-amber-800 dark:text-amber-300 hover:bg-amber-500/10 disabled:opacity-50 text-xs font-medium whitespace-nowrap transition-colors"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                            <span>{fr ? 'Annuler (Rollback)' : 'Rollback'}</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            setStudioModalItem(item);
                            setStudioInitialMode('ai_expert');
                          }}
                          className="inline-flex items-center gap-1.5 min-h-[36px] px-3 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-medium whitespace-nowrap transition-colors"
                        >
                          <Bot className="w-3.5 h-3.5" />
                          <span>{fr ? `Expert IA (${unitAi} cr.)` : `AI Expert (${unitAi} cr.)`}</span>
                        </button>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleEscalateShortcut(item)}
                        className="inline-flex items-center gap-1.5 min-h-[36px] px-3 rounded-lg text-xs font-medium text-indigo-700 dark:text-indigo-400 hover:bg-indigo-500/10 whitespace-nowrap transition-colors"
                      >
                        <UserCheck className="w-3.5 h-3.5" />
                        <span>
                          {fr
                            ? `Expert Humain (${formatMoneyConverted(unitUsd, 'USD', localeCurrency, lang)})`
                            : `Human Expert (${formatMoneyConverted(unitUsd, 'USD', localeCurrency, lang)})`}
                        </span>
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: ANTI-REGRESSION SHIELD & TITLE A/B TESTS */}
      {subTab === 'shield' && (
        <div className="space-y-6">
          {/* Anti-Regression Shield */}
          <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-teal-600 dark:text-teal-400" />
                  <span>{fr ? 'Bouclier Anti-Régression SEO' : 'SEO Anti-Regression Shield'}</span>
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  {fr
                    ? 'Figez l’état validé de votre site (HTTPS, canonical, robots, sitemap, H1, title, directives) pour détecter instantanément toute dérive après une mise en ligne.'
                    : 'Lock your validated baseline (HTTPS, canonical, robots, sitemap, H1, title, directives) to detect any post-deploy drift automatically.'}
                </p>
              </div>
              <button
                type="button"
                disabled={lockingBaseline || !latestAudit}
                onClick={handleLockBaseline}
                className="inline-flex items-center justify-center gap-2 min-h-[38px] px-4 rounded-xl bg-teal-600 hover:bg-teal-700 disabled:opacity-50 text-white text-xs font-medium whitespace-nowrap shrink-0"
              >
                <Lock className="w-3.5 h-3.5" />
                <span>
                  {lockingBaseline
                    ? fr ? 'Verrouillage…' : 'Locking…'
                    : state?.baseline
                      ? fr ? 'Actualiser la référence' : 'Update baseline'
                      : fr ? 'Verrouiller l’audit actuel' : 'Lock current audit'}
                </span>
              </button>
            </div>

            {state?.baseline ? (
              <div className="space-y-4">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs pt-2 border-t border-slate-100 dark:border-slate-800">
                  <div>
                    <p className="text-slate-500">Score figé</p>
                    <p className="font-mono font-semibold text-slate-900 dark:text-white tabular-nums mt-0.5">
                      {state.baseline.seoScore}/100
                    </p>
                  </div>
                  <div>
                    <p className="text-slate-500">HTTPS · Canonical</p>
                    <p className="font-medium text-slate-900 dark:text-white mt-0.5">
                      {state.baseline.httpsEnabled ? 'OK' : 'Non'} · {state.baseline.hasCanonical ? 'OK' : 'Manquant'}
                    </p>
                  </div>
                  <div>
                    <p className="text-slate-500">Robots · Sitemap</p>
                    <p className="font-medium text-slate-900 dark:text-white mt-0.5">
                      {state.baseline.hasRobotsTxt ? 'OK' : 'Manquant'} · {state.baseline.hasSitemapXml ? 'OK' : 'Manquant'}
                    </p>
                  </div>
                  <div>
                    <p className="text-slate-500">Balises H1</p>
                    <p className="font-mono font-semibold text-slate-900 dark:text-white tabular-nums mt-0.5">
                      {state.baseline.h1Count}
                    </p>
                  </div>
                </div>

                {regressions.length === 0 ? (
                  <p className="text-xs text-emerald-700 dark:text-emerald-400 flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    <span>{fr ? 'Aucune régression détectée par rapport à la référence verrouillée.' : 'No regression detected compared to the locked baseline.'}</span>
                  </p>
                ) : (
                  <div className="divide-y divide-slate-100 dark:divide-slate-800 border-t border-slate-100 dark:border-slate-800">
                    {regressions.map((r) => (
                      <div key={r.id} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                        <div>
                          <p className={`font-semibold ${r.severity === 'critical' ? 'text-rose-700 dark:text-rose-400' : 'text-amber-700 dark:text-amber-400'}`}>
                            {r.label}
                          </p>
                          <p className="text-slate-500 dark:text-slate-400 mt-0.5">
                            {fr ? 'Attendu' : 'Expected'} : <span className="font-mono text-slate-700 dark:text-slate-300">{r.expected}</span> · {fr ? 'Observé' : 'Observed'} : <span className="font-mono text-rose-700 dark:text-rose-400">{r.observed}</span>
                          </p>
                        </div>
                        <a
                          href={r.guideline.officialUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-teal-700 dark:text-teal-400 hover:underline whitespace-nowrap shrink-0"
                        >
                          <span className="font-mono">{r.guideline.code}</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {fr
                  ? 'Cliquez sur « Verrouiller l’audit actuel » pour activer la surveillance continue.'
                  : 'Click "Lock current audit" to enable continuous drift alerts.'}
              </p>
            )}
          </section>

          {/* A/B Title Experiments */}
          <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-5 space-y-5">
            <div>
              <h3 className="text-base font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                <FlaskConical className="w-4 h-4 text-teal-600 dark:text-teal-400" />
                <span>{fr ? 'Tests A/B de titres (14 jours — CTR réel)' : 'Title A/B Tests (14-day CTR tracking)'}</span>
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                {fr
                  ? 'Comparez deux titres conformes Google (≤ 60 caractères recommandés, sans sur-optimisation) sur des périodes séquentielles, puis verrouillez le gagnant.'
                  : 'Compare two Google-compliant title variants sequentially and lock the higher-CTR winner.'}
              </p>
            </div>

            <form onSubmit={handleCreateExperiment} className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div className="md:col-span-2 flex flex-col sm:flex-row gap-3">
                <input
                  type="text"
                  value={expUrl}
                  onChange={(e) => setExpUrl(e.target.value)}
                  placeholder="https://votre-site.com/page"
                  className="flex-1 min-h-[40px] px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent text-xs sm:text-sm text-slate-900 dark:text-white"
                  required
                />
                <select
                  value={expDays}
                  onChange={(e) => setExpDays(Number(e.target.value))}
                  className="min-h-[40px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0F1623] text-xs sm:text-sm text-slate-900 dark:text-white"
                >
                  <option value={7}>7 {fr ? 'jours' : 'days'}</option>
                  <option value={14}>14 {fr ? 'jours' : 'days'}</option>
                  <option value={21}>21 {fr ? 'jours' : 'days'}</option>
                  <option value={28}>28 {fr ? 'jours' : 'days'}</option>
                </select>
              </div>
              <input
                type="text"
                value={expA}
                onChange={(e) => setExpA(e.target.value)}
                maxLength={110}
                placeholder={fr ? 'Variante A (titre actuel ou témoin)' : 'Variant A (control title)'}
                className="min-h-[40px] px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent text-xs sm:text-sm text-slate-900 dark:text-white"
                required
              />
              <input
                type="text"
                value={expB}
                onChange={(e) => setExpB(e.target.value)}
                maxLength={110}
                placeholder={fr ? 'Variante B (nouvelle proposition)' : 'Variant B (challenger title)'}
                className="min-h-[40px] px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent text-xs sm:text-sm text-slate-900 dark:text-white"
                required
              />
              <div className="md:col-span-2 flex justify-end">
                <button
                  type="submit"
                  disabled={expBusy}
                  className="inline-flex items-center gap-2 min-h-[38px] px-4 rounded-xl bg-teal-600 hover:bg-teal-700 disabled:opacity-50 text-white text-xs font-medium whitespace-nowrap"
                >
                  <span>{expBusy ? fr ? 'Création…' : 'Creating…' : fr ? 'Lancer le test A/B' : 'Start A/B test'}</span>
                </button>
              </div>
            </form>

            {(state?.experiments || []).length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {fr ? 'Aucun test A/B actif pour ce site.' : 'No active A/B tests for this site.'}
              </p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800 border-t border-slate-100 dark:border-slate-800">
                {(state?.experiments || []).map((exp) => {
                  const ctrA = exp.impressionsA > 0 ? ((exp.clicksA / exp.impressionsA) * 100).toFixed(2) : '0.00';
                  const ctrB = exp.impressionsB > 0 ? ((exp.clicksB / exp.impressionsB) * 100).toFixed(2) : '0.00';
                  const draft = expDrafts[exp.id] || {
                    clicksA: String(exp.clicksA),
                    impressionsA: String(exp.impressionsA),
                    clicksB: String(exp.clicksB),
                    impressionsB: String(exp.impressionsB),
                  };
                  return (
                    <div key={exp.id} className="py-4 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <span className="font-mono text-slate-600 dark:text-slate-400 truncate max-w-full">
                          {exp.targetUrl}
                        </span>
                        <span className="text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                          {exp.durationDays}j · {exp.status === 'completed' ? `${fr ? 'Gagnant' : 'Winner'} : ${exp.winner || 'tie'}` : exp.status}
                        </span>
                      </div>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                        <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 space-y-2">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-semibold text-slate-900 dark:text-white">A · {exp.variantA}</span>
                            <span className="font-mono tabular-nums text-teal-700 dark:text-teal-400 shrink-0">{ctrA}% CTR</span>
                          </div>
                          <div className="grid grid-cols-2 gap-2">
                            <input
                              type="number"
                              min={0}
                              value={draft.clicksA}
                              onChange={(e) => setExpDrafts((p) => ({ ...p, [exp.id]: { ...draft, clicksA: e.target.value } }))}
                              placeholder="Clics A"
                              className="min-h-[34px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent font-mono tabular-nums"
                            />
                            <input
                              type="number"
                              min={0}
                              value={draft.impressionsA}
                              onChange={(e) => setExpDrafts((p) => ({ ...p, [exp.id]: { ...draft, impressionsA: e.target.value } }))}
                              placeholder="Impr. A"
                              className="min-h-[34px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent font-mono tabular-nums"
                            />
                          </div>
                        </div>
                        <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 space-y-2">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-semibold text-slate-900 dark:text-white">B · {exp.variantB}</span>
                            <span className="font-mono tabular-nums text-teal-700 dark:text-teal-400 shrink-0">{ctrB}% CTR</span>
                          </div>
                          <div className="grid grid-cols-2 gap-2">
                            <input
                              type="number"
                              min={0}
                              value={draft.clicksB}
                              onChange={(e) => setExpDrafts((p) => ({ ...p, [exp.id]: { ...draft, clicksB: e.target.value } }))}
                              placeholder="Clics B"
                              className="min-h-[34px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent font-mono tabular-nums"
                            />
                            <input
                              type="number"
                              min={0}
                              value={draft.impressionsB}
                              onChange={(e) => setExpDrafts((p) => ({ ...p, [exp.id]: { ...draft, impressionsB: e.target.value } }))}
                              placeholder="Impr. B"
                              className="min-h-[34px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent font-mono tabular-nums"
                            />
                          </div>
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          disabled={busyId === exp.id}
                          onClick={() => handleUpdateExperiment(exp)}
                          className="min-h-[32px] px-3 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                        >
                          {fr ? 'Enregistrer les mesures' : 'Save metrics'}
                        </button>
                        {exp.status !== 'completed' && (
                          <button
                            type="button"
                            disabled={busyId === exp.id}
                            onClick={() => handleUpdateExperiment(exp, 'completed')}
                            className="min-h-[32px] px-3 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-xs font-medium"
                          >
                            {fr ? 'Clôturer & désigner le gagnant' : 'Finish & lock winner'}
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      )}

      {/* TAB 3: HUMAN SEO EXPERTS (TIER 3) */}
      {subTab === 'experts' && (
        <div className="space-y-6">
          <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-5 space-y-5">
            <div>
              <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                {fr ? 'Confier la correction à un Expert SEO humain' : 'Hire a Human SEO Expert'}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                {fr
                  ? 'Le devis est calculé côté serveur selon le nombre réel d’anomalies et leur gravité. Livraison tracée étape par étape, synthèse vidéo et vérification J+30 incluse.'
                  : 'Quote is calculated server-side from actual issue counts and severity. Tracked milestones, video recap, and Day+30 verification included.'}
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 items-stretch">
              {expertScopes.map((sc) => {
                const selected = missionScope === sc.scope;
                return (
                  <button
                    key={sc.scope}
                    type="button"
                    onClick={() => setMissionScope(sc.scope)}
                    className={`text-left p-4 rounded-xl border transition-colors flex flex-col justify-between gap-2 ${
                      selected
                        ? 'border-indigo-600 bg-indigo-500/5 dark:bg-indigo-500/10'
                        : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                    }`}
                  >
                    <p className="text-sm font-semibold text-slate-900 dark:text-white">{sc.label}</p>
                    <p className="text-xs font-mono tabular-nums text-slate-600 dark:text-slate-400">
                      {fr ? 'Dès' : 'From'} {formatMoneyConverted(sc.baseUsd, 'USD', localeCurrency, lang)} · {sc.deliveryDays} j
                    </p>
                  </button>
                );
              })}
            </div>

            <form onSubmit={handleCreateMission} className="space-y-3 pt-2 border-t border-slate-100 dark:border-slate-800">
              {missionIssueIds.length > 0 && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-indigo-500/30 bg-indigo-500/5 px-3.5 py-2 text-xs text-indigo-800 dark:text-indigo-300">
                  <span>
                    {missionIssueIds.length}{' '}
                    {fr ? 'anomalie(s) ciblée(s) sélectionnée(s) pour ce devis.' : 'targeted issue(s) selected for this quote.'}
                  </span>
                  <button
                    type="button"
                    onClick={() => setMissionIssueIds([])}
                    className="font-medium underline underline-offset-2 hover:opacity-80"
                  >
                    {fr ? 'Réinitialiser' : 'Reset'}
                  </button>
                </div>
              )}
              <textarea
                rows={3}
                value={missionNote}
                onChange={(e) => setMissionNote(e.target.value)}
                maxLength={1200}
                placeholder={
                  fr
                    ? 'Précisez vos priorités métier, accès CMS ou contraintes de calendrier…'
                    : 'Share business priorities, CMS constraints, or launch deadlines…'
                }
                className="w-full p-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent text-xs sm:text-sm text-slate-900 dark:text-white"
              />
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                {estimatedQuote && (
                  <p className="text-xs text-slate-600 dark:text-slate-400">
                    {fr ? 'Estimation serveur' : 'Server estimate'} :{' '}
                    <span className="font-mono font-semibold text-slate-900 dark:text-white tabular-nums">
                      {formatMoneyConverted(estimatedQuote.priceUsd, 'USD', localeCurrency, lang)}
                    </span>{' '}
                    · {estimatedQuote.days} j · {estimatedQuote.issuesCount} {fr ? 'anomalie(s)' : 'issue(s)'} ({estimatedQuote.criticalCount} {fr ? 'critique(s)' : 'critical'})
                  </p>
                )}
                <button
                  type="submit"
                  disabled={missionSubmitting}
                  className="inline-flex items-center justify-center gap-2 min-h-[40px] px-5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs sm:text-sm font-medium whitespace-nowrap shrink-0"
                >
                  <UserCheck className="w-4 h-4" />
                  <span>{missionSubmitting ? fr ? 'Envoi…' : 'Submitting…' : fr ? 'Commander la mission' : 'Request mission'}</span>
                </button>
              </div>
            </form>
          </section>

          {/* Missions Tracker */}
          <section className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                {fr ? 'Suivi des missions en cours & livrées' : 'Mission tracker'}
              </h3>
              {isAdmin && (
                <button
                  type="button"
                  onClick={() => setAllMissionsView((v) => !v)}
                  className="text-xs text-indigo-700 dark:text-indigo-400 hover:underline"
                >
                  {allMissionsView
                    ? fr ? 'Voir uniquement ce site' : 'Current site only'
                    : fr ? 'Admin : voir toutes les missions' : 'Admin: view all missions'}
                </button>
              )}
            </div>

            {(state?.expertMissions || []).length === 0 ? (
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-6 text-center text-xs text-slate-500">
                {fr ? 'Aucune mission d’expert enregistrée.' : 'No expert missions yet.'}
              </div>
            ) : (
              (state?.expertMissions || []).map((mission) => {
                const draft = adminDrafts[mission.id] || {
                  status: mission.status,
                  expertName: mission.assignedExpertName || '',
                  videoUrl: mission.videoSummaryUrl || '',
                };
                return (
                  <article
                    key={mission.id}
                    className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-5 space-y-4"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div>
                        <h4 className="text-sm sm:text-base font-semibold text-slate-900 dark:text-white">
                          {mission.scopeLabel} · {mission.siteName}
                        </h4>
                        <p className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums mt-0.5 flex flex-wrap items-center gap-x-1.5">
                          <span>#{mission.id}</span>
                          <span>·</span>
                          <span>{formatMoneyConverted(mission.quotedPriceUsd, 'USD', localeCurrency, lang)}</span>
                          {mission.paymentStatus && (
                            <>
                              <span>·</span>
                              <span
                                className={`font-sans font-medium ${
                                  (PAYMENT_STATUS_LABELS[mission.paymentStatus] || PAYMENT_STATUS_LABELS.pending).cls
                                }`}
                              >
                                {fr
                                  ? (PAYMENT_STATUS_LABELS[mission.paymentStatus] || PAYMENT_STATUS_LABELS.pending).fr
                                  : (PAYMENT_STATUS_LABELS[mission.paymentStatus] || PAYMENT_STATUS_LABELS.pending).en}
                              </span>
                            </>
                          )}
                          <span>·</span>
                          <span>{mission.issuesCount} anomalies</span>
                          <span>·</span>
                          <span>{mission.estimatedDeliveryDays} j</span>
                          {mission.assignedExpertName ? ` · Expert : ${mission.assignedExpertName}` : ''}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        {onOpenFeexPay && mission.quotedPriceUsd > 0 && mission.paymentStatus !== 'confirmed' && mission.paymentStatus !== 'refunded' && (
                          <button
                            type="button"
                            onClick={() =>
                              onOpenFeexPay({
                                kind: 'expert_mission',
                                mission: {
                                  id: mission.id,
                                  title: `${mission.scopeLabel} · ${mission.siteName}`,
                                  priceUsd: mission.quotedPriceUsd,
                                },
                              })
                            }
                            className="inline-flex items-center gap-1.5 min-h-[34px] px-3 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold whitespace-nowrap transition-colors"
                          >
                            <span>{fr ? 'Payer avec FeexPay' : 'Pay with FeexPay'}</span>
                          </button>
                        )}
                        {mission.videoSummaryUrl && (
                          <a
                            href={mission.videoSummaryUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 text-xs font-medium text-teal-700 dark:text-teal-400 hover:underline whitespace-nowrap shrink-0"
                          >
                            <Video className="w-3.5 h-3.5" />
                            <span>{fr ? 'Synthèse vidéo' : 'Video recap'}</span>
                          </a>
                        )}
                      </div>
                    </div>

                    {/* 5-step Milestone Timeline */}
                    <div className="overflow-x-auto pb-1">
                      <div className="grid grid-cols-5 gap-2 min-w-[540px]">
                        {MISSION_STEPS.map((step) => {
                          const ms = mission.milestones.find((m) => m.key === step.key);
                          const done = Boolean(ms?.completedAt);
                          return (
                            <div
                              key={step.key}
                              className={`rounded-xl border p-2.5 text-xs ${
                                done
                                  ? 'border-emerald-500/30 bg-emerald-500/5 text-emerald-800 dark:text-emerald-300'
                                  : 'border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400'
                              }`}
                            >
                              <div className="flex items-center gap-1.5 font-medium">
                                {done ? <Check className="w-3.5 h-3.5 shrink-0" /> : <Clock className="w-3.5 h-3.5 shrink-0" />}
                                <span className="truncate">{fr ? step.fr : step.en}</span>
                              </div>
                              {ms?.completedAt && (
                                <p className="text-[11px] font-mono opacity-80 mt-1">{formatDateShort(ms.completedAt, lang)}</p>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    {/* J+30 Verification Line & Encrypted Access Vault */}
                    <div className="text-xs text-slate-600 dark:text-slate-400 flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                        <span className="font-medium text-slate-800 dark:text-slate-200">
                          {fr ? 'Vérification J+30' : 'Day+30 verification'} :
                        </span>
                        {mission.j30VerifiedAt ? (
                          <span className="text-emerald-700 dark:text-emerald-400 font-mono tabular-nums">
                            {formatDateShort(mission.j30VerifiedAt, lang)} · {mission.j30ScoreBefore ?? '—'} → {mission.j30ScoreAfter ?? '—'}/100
                          </span>
                        ) : (
                          <span>
                            {fr ? 'Planifiée le' : 'Due'} {formatDateShort(mission.followUpAuditDueAt, lang)}
                          </span>
                        )}
                      </div>

                      {mission.accessVaultSummary && (
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-teal-700 dark:text-teal-400">
                            <Lock className="w-3 h-3" />
                            <span>
                              {mission.accessVaultSummary.status === 'purged'
                                ? fr ? 'Coffre purgé' : 'Vault purged'
                                : mission.accessVaultSummary.status === 'viewed_by_expert'
                                  ? fr ? 'Accès consulté par l’expert' : 'Viewed by expert'
                                  : fr ? 'Coffre chiffré AES-256' : 'AES-256 Encrypted Vault'}
                            </span>
                            {mission.accessVaultSummary.loginUrlHost ? ` (${mission.accessVaultSummary.loginUrlHost})` : ''}
                          </span>
                          {isAdmin && mission.accessVaultSummary.status !== 'purged' && (
                            <button
                              type="button"
                              disabled={busyId === mission.id}
                              onClick={() => handleRevealVault(mission.id)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-indigo-600 text-white text-[11px] font-semibold"
                            >
                              <KeyRound className="w-3 h-3" />
                              <span>{fr ? 'Révéler accès' : 'Reveal vault'}</span>
                            </button>
                          )}
                          {mission.accessVaultSummary.status !== 'purged' && (
                            <button
                              type="button"
                              disabled={busyId === mission.id}
                              onClick={() => handlePurgeVault(mission.id)}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-rose-500/30 text-rose-600 dark:text-rose-400 text-[11px]"
                            >
                              <Trash2 className="w-3 h-3" />
                              <span>{fr ? 'Purger' : 'Purge'}</span>
                            </button>
                          )}
                        </div>
                      )}
                    </div>

                    {isAdmin && revealedVaults[mission.id] && (
                      <div className="rounded-xl border border-indigo-500/40 bg-indigo-500/5 p-3 text-xs font-mono space-y-1">
                        <p className="font-sans font-semibold text-indigo-700 dark:text-indigo-300">
                          {fr ? 'Identifiants déchiffrés (session temporaire) :' : 'Decrypted temporary credentials:'}
                        </p>
                        {revealedVaults[mission.id].loginUrl && <p>URL : {revealedVaults[mission.id].loginUrl}</p>}
                        {revealedVaults[mission.id].username && <p>User : {revealedVaults[mission.id].username}</p>}
                        {revealedVaults[mission.id].secret && <p>Secret : {revealedVaults[mission.id].secret}</p>}
                        {revealedVaults[mission.id].extraNotes && <p>Notes : {revealedVaults[mission.id].extraNotes}</p>}
                      </div>
                    )}

                    {/* Admin Controls */}
                    {isAdmin && (
                      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/40 p-3.5 grid grid-cols-1 md:grid-cols-4 gap-2.5">
                        <select
                          value={draft.status}
                          onChange={(e) =>
                            setAdminDrafts((p) => ({
                              ...p,
                              [mission.id]: { ...draft, status: e.target.value as ExpertMissionStatus },
                            }))
                          }
                          className="min-h-[36px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0F1623] text-xs"
                        >
                          {MISSION_STEPS.map((s) => (
                            <option key={s.key} value={s.key}>{fr ? s.fr : s.en}</option>
                          ))}
                        </select>
                        <input
                          type="text"
                          value={draft.expertName}
                          onChange={(e) =>
                            setAdminDrafts((p) => ({ ...p, [mission.id]: { ...draft, expertName: e.target.value } }))
                          }
                          placeholder={fr ? 'Nom de l’expert' : 'Expert name'}
                          className="min-h-[36px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0F1623] text-xs"
                        />
                        <input
                          type="url"
                          value={draft.videoUrl}
                          onChange={(e) =>
                            setAdminDrafts((p) => ({ ...p, [mission.id]: { ...draft, videoUrl: e.target.value } }))
                          }
                          placeholder="https://... (vidéo)"
                          className="min-h-[36px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0F1623] text-xs"
                        />
                        <div className="flex gap-2">
                          <button
                            type="button"
                            disabled={busyId === mission.id}
                            onClick={() => handleAdminUpdateMission(mission, false)}
                            className="flex-1 min-h-[36px] px-3 rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-medium whitespace-nowrap"
                          >
                            {fr ? 'Mettre à jour' : 'Save'}
                          </button>
                          <button
                            type="button"
                            disabled={busyId === mission.id}
                            onClick={() => handleAdminUpdateMission(mission, true)}
                            className="min-h-[36px] px-2.5 rounded-lg border border-emerald-500/40 text-emerald-700 dark:text-emerald-400 text-xs font-medium whitespace-nowrap"
                          >
                            J+30
                          </button>
                        </div>
                      </div>
                    )}

                    {/* Notes Thread */}
                    <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                      {mission.notes.map((n) => (
                        <div key={n.id} className="text-xs flex flex-col gap-0.5">
                          <span className="text-slate-500 dark:text-slate-400">
                            <span className="font-medium text-slate-800 dark:text-slate-200">
                              {n.authorRole === 'expert' ? (fr ? 'Expert' : 'Expert') : (fr ? 'Client' : 'Client')}
                            </span>{' '}
                            · {n.author} · {formatDateShort(n.createdAt, lang)}
                          </span>
                          <p className="text-slate-700 dark:text-slate-300">{n.body}</p>
                        </div>
                      ))}
                      <div className="flex gap-2 pt-1">
                        <input
                          type="text"
                          value={replyDrafts[mission.id] || ''}
                          onChange={(e) => setReplyDrafts((p) => ({ ...p, [mission.id]: e.target.value }))}
                          placeholder={fr ? 'Ajouter un message sur cette mission…' : 'Add a note to this mission…'}
                          className="flex-1 min-h-[36px] px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent text-xs"
                        />
                        <button
                          type="button"
                          disabled={busyId === mission.id || !(replyDrafts[mission.id] || '').trim()}
                          onClick={() => handleSendMissionNote(mission.id)}
                          className="inline-flex items-center gap-1.5 min-h-[36px] px-3 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-45"
                        >
                          <MessageSquare className="w-3.5 h-3.5" />
                          <Send className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })
            )}
          </section>
        </div>
      )}

      {/* TAB 4: OFFICIAL GOOGLE GUIDELINES */}
      {subTab === 'guidelines' && (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800">
            <h3 className="text-sm sm:text-base font-semibold text-slate-900 dark:text-white">
              {fr ? 'Référentiel officiel Google Search Central & Web.dev' : 'Official Google Search Central & Web.dev Rules'}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              {fr
                ? 'Chaque diagnostic, correction automatique, variante éditoriale et mission expert respecte strictement ces exigences publiques.'
                : 'Every diagnostic, automatic fix, editorial variant, and expert mission strictly adheres to these public guidelines.'}
            </p>
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {guidelines.map((g) => (
              <div key={g.code} className="p-4 sm:p-5 flex flex-col lg:flex-row lg:items-start justify-between gap-3">
                <div className="space-y-1 max-w-3xl">
                  <p className="text-xs text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-x-2">
                    <span className="font-mono font-semibold text-teal-700 dark:text-teal-400">{g.code}</span>
                    <span aria-hidden="true">·</span>
                    <span>{g.domain}</span>
                  </p>
                  <h4 className="text-sm font-semibold text-slate-900 dark:text-white">{g.title}</h4>
                  <p className="text-xs text-slate-700 dark:text-slate-300">{g.requirement}</p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">{g.policyNote}</p>
                </div>
                <a
                  href={g.officialUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-teal-700 dark:text-teal-400 hover:underline whitespace-nowrap shrink-0"
                >
                  <span>{fr ? 'Documentation Google' : 'Google Docs'}</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 4-Mode Interactive Fix Studio Modal */}
      <FixStudioModal
        open={Boolean(studioModalItem)}
        item={studioModalItem}
        site={site}
        lang={lang}
        initialMode={studioInitialMode}
        studioAvailable={Boolean(state?.studioAvailable)}
        hasLiveConnector={Boolean(state?.hasLiveConnector)}
        creditsBalance={state?.creditsBalance ?? 0}
        onClose={() => setStudioModalItem(null)}
        onUpdated={async (updatedItem) => {
          if (updatedItem) setStudioModalItem(updatedItem);
          await loadState();
          onRefreshAudit?.();
        }}
        onMissionCreated={(msn) => {
          setFeedback({
            type: 'ok',
            text: fr
              ? `Mission #${msn.id} créée (${formatMoneyConverted(msn.quotedPriceUsd, 'USD', localeCurrency, lang)}). La messagerie expert est prête.`
              : `Mission #${msn.id} created (${formatMoneyConverted(msn.quotedPriceUsd, 'USD', localeCurrency, lang)}). Expert chat is ready.`,
          });
          setSubTab('experts');
        }}
        onOpenFeexPay={onOpenFeexPay}
      />

      {/* Batch Per-Fix Pricing & Vault Checkout Modal */}
      <BatchSelectionCheckoutModal
        open={batchModalMode !== null}
        mode={batchModalMode || 'ai'}
        items={items}
        initialSelectedIds={selectedIds}
        site={site}
        lang={lang}
        studioAvailable={Boolean(state?.studioAvailable)}
        hasLiveConnector={Boolean(state?.hasLiveConnector)}
        creditsBalance={state?.creditsBalance ?? 0}
        onClose={() => setBatchModalMode(null)}
        onCompletedAi={async (processedCount, creditsCharged) => {
          setFeedback({
            type: 'ok',
            text: fr
              ? `Expert IA terminé : ${processedCount} correction(s) enrichie(s) (${creditsCharged} crédits).`
              : `AI Expert done: ${processedCount} fix(es) upgraded (${creditsCharged} credits).`,
          });
          setSelectedIds([]);
          await loadState();
          onRefreshAudit?.();
        }}
        onCompletedHuman={async (mission) => {
          setFeedback({
            type: 'ok',
            text: fr
              ? `Mission #${mission.id} créée (${formatMoneyConverted(mission.quotedPriceUsd, 'USD', localeCurrency, lang)}). Finalisez le paiement pour démarrer avec l’expert.`
              : `Mission #${mission.id} created (${formatMoneyConverted(mission.quotedPriceUsd, 'USD', localeCurrency, lang)}). Complete checkout to start with the expert.`,
          });
          setSelectedIds([]);
          setSubTab('experts');
          await loadState();
          onRefreshAudit?.();
        }}
        onOpenFeexPay={onOpenFeexPay}
      />
    </div>
  );
};
