import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useNotifications } from '../../lib/notifications';
import {
  Archive,
  ArrowDown,
  ArrowUp,
  Check,
  CheckCircle2,
  Copy,
  Download,
  Eye,
  Flag,
  GripVertical,
  Layers,
  LayoutGrid,
  Pencil,
  Plus,
  RotateCcw,
  Save,
  Search,
  Shield,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import type {
  Lang,
  PlanCode,
  PlanConfig,
  PlanFeatureAllocation,
  PlanFeatureBadge,
  PlanFeatureCatalogItem,
  PlanFeatureCategory,
  PlanFeatureType,
} from '../../../shared/types';
import {
  PLAN_FEATURE_BADGES,
  PLAN_FEATURE_CATEGORIES,
  PLAN_FEATURE_PACKS,
  PLAN_FEATURE_TYPES,
  PLAN_ORDER,
  computePlanMarginEstimate,
  formatFeatureAllocation,
  getCardHighlightsForPlan,
  getFeatureBadgeLabel,
  getFeatureCategoryLabel,
  isFeaturePromoActive,
} from '../../../shared/planFeatures';
import { getEffectivePlanPricing } from '../../../shared/pricing';
import { formatMoneyConverted, getCurrencyByCode } from '../../../shared/worldData';
import { api } from '../../lib/api';
import { useLocale } from '../../lib/locale';
import { AdminCurrencySelect, CurrencyAmountInput } from './CurrencyAmountInput';

interface AdminFeatureStudioPanelProps {
  lang: Lang;
  plans: PlanConfig[];
  initialCatalog?: PlanFeatureCatalogItem[];
  featureFlags: Record<string, boolean>;
  localeCurrency?: string;
  onSaved: () => void;
}

interface FeatureDraft {
  id?: string;
  key: string;
  category: PlanFeatureCategory;
  type: PlanFeatureType;
  labelFr: string;
  labelEn: string;
  descriptionFr: string;
  descriptionEn: string;
  unitFr: string;
  unitEn: string;
  tierOptionsFr: string;
  tierOptionsEn: string;
  badge: PlanFeatureBadge;
  linkedFlagKey: string;
  estimatedUnitCostUsd: string;
  promoStartsAt: string;
  promoEndsAt: string;
  promoLabelFr: string;
  promoLabelEn: string;
  grandfatherExisting: boolean;
  showOnCard: boolean;
  showInComparison: boolean;
  archived: boolean;
  allocations: Record<PlanCode, PlanFeatureAllocation>;
}

const EMPTY_ALLOC: PlanFeatureAllocation = { enabled: false };

function makeEmptyDraft(): FeatureDraft {
  return {
    key: '',
    category: 'audit',
    type: 'boolean',
    labelFr: '',
    labelEn: '',
    descriptionFr: '',
    descriptionEn: '',
    unitFr: '',
    unitEn: '',
    tierOptionsFr: 'Standard, Avancé, Prioritaire',
    tierOptionsEn: 'Standard, Advanced, Priority',
    badge: 'new',
    linkedFlagKey: '',
    estimatedUnitCostUsd: '0.5',
    promoStartsAt: '',
    promoEndsAt: '',
    promoLabelFr: '',
    promoLabelEn: '',
    grandfatherExisting: true,
    showOnCard: true,
    showInComparison: true,
    archived: false,
    allocations: {
      free: { enabled: false },
      starter: { enabled: false },
      professional: { enabled: true },
      agency: { enabled: true },
    },
  };
}

function itemToDraft(item: PlanFeatureCatalogItem): FeatureDraft {
  return {
    id: item.id,
    key: item.key,
    category: item.category,
    type: item.type,
    labelFr: item.labelFr,
    labelEn: item.labelEn || '',
    descriptionFr: item.descriptionFr || '',
    descriptionEn: item.descriptionEn || '',
    unitFr: item.unitFr || '',
    unitEn: item.unitEn || '',
    tierOptionsFr: (item.tierOptionsFr || []).join(', '),
    tierOptionsEn: (item.tierOptionsEn || []).join(', '),
    badge: item.badge || 'none',
    linkedFlagKey: item.linkedFlagKey || '',
    estimatedUnitCostUsd: String(item.estimatedUnitCostUsd ?? 0),
    promoStartsAt: item.promoStartsAt || '',
    promoEndsAt: item.promoEndsAt || '',
    promoLabelFr: item.promoLabelFr || '',
    promoLabelEn: item.promoLabelEn || '',
    grandfatherExisting: item.grandfatherExisting !== false,
    showOnCard: item.showOnCard !== false,
    showInComparison: item.showInComparison !== false,
    archived: Boolean(item.archived),
    allocations: {
      free: { ...(item.allocations?.free || EMPTY_ALLOC) },
      starter: { ...(item.allocations?.starter || EMPTY_ALLOC) },
      professional: { ...(item.allocations?.professional || EMPTY_ALLOC) },
      agency: { ...(item.allocations?.agency || EMPTY_ALLOC) },
    },
  };
}

function badgeToneClass(badge?: PlanFeatureBadge): string {
  switch (badge) {
    case 'new':
      return 'bg-teal-50 text-teal-700 border-teal-200 dark:bg-teal-950/50 dark:text-teal-300 dark:border-teal-800/60';
    case 'popular':
      return 'bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950/50 dark:text-indigo-300 dark:border-indigo-800/60';
    case 'exclusive':
      return 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800/60';
    case 'partner':
      return 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800/60';
    case 'beta':
    case 'soon':
      return 'bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700';
    default:
      return '';
  }
}

export const AdminFeatureStudioPanel: React.FC<AdminFeatureStudioPanelProps> = ({
  lang,
  plans,
  initialCatalog,
  featureFlags,
  localeCurrency: propLocaleCurrency,
  onSaved,
}) => {
  const isFr = lang === 'fr';
  const { currency: ctxCurrency, formatPlanPriceLabel } = useLocale();
  const effectiveLocaleCurrency = propLocaleCurrency || ctxCurrency || 'XOF';
  const [inputCurrency, setInputCurrency] = useState<string>(() => effectiveLocaleCurrency);
  const currencyManualRef = useRef(false);
  useEffect(() => {
    if (!currencyManualRef.current && effectiveLocaleCurrency) {
      setInputCurrency(effectiveLocaleCurrency);
    }
  }, [effectiveLocaleCurrency]);
  const activeCurMeta = getCurrencyByCode(inputCurrency);
  const [studioTab, setStudioTab] = useState<'matrix' | 'catalog' | 'preview'>('matrix');
  const [catalog, setCatalog] = useState<PlanFeatureCatalogItem[]>(() => initialCatalog || []);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [dirtyIds, setDirtyIds] = useState<Set<string>>(() => new Set());
  const { notifyOk } = useNotifications();
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    if (!feedback?.text) return;
    notifyOk(feedback.text, feedback.ok, { category: 'admin', scope: 'admin' });
  }, [feedback, notifyOk]);
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'all' | PlanFeatureCategory>('all');
  const [showArchived, setShowArchived] = useState(false);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [modalDraft, setModalDraft] = useState<FeatureDraft | null>(null);
  const [cloneOpen, setCloneOpen] = useState(false);
  const [cloneSource, setCloneSource] = useState<PlanCode>('professional');
  const [cloneTarget, setCloneTarget] = useState<PlanCode>('starter');
  const [packsOpen, setPacksOpen] = useState(false);

  useEffect(() => {
    if (initialCatalog && initialCatalog.length > 0 && dirtyIds.size === 0) {
      setCatalog(initialCatalog);
    }
  }, [initialCatalog, dirtyIds.size]);

  useEffect(() => {
    if (initialCatalog && initialCatalog.length > 0) return;
    setLoading(true);
    api
      .getAdminPlanFeatures()
      .then((res) => {
        if (res.ok && res.featureCatalog) setCatalog(res.featureCatalog);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [initialCatalog]);

  const flagKeys = useMemo(() => Object.keys(featureFlags || {}).sort(), [featureFlags]);

  const eurToUsd = useMemo(() => getCurrencyByCode('USD').rateFromEur || 1.08, []);

  const orderedPlans = useMemo(() => {
    const byCode = new Map(plans.map((p) => [p.code, p]));
    return PLAN_ORDER.map((code) => byCode.get(code)).filter(Boolean) as PlanConfig[];
  }, [plans]);

  const planMargins = useMemo(() => {
    return orderedPlans.map((p) => {
      const monthlyEur = p.code === 'free' ? 0 : getEffectivePlanPricing(p, 'monthly').monthlyEquivalentEur;
      const monthlyUsd = monthlyEur * eurToUsd;
      const activeCount = catalog.filter((f) => !f.archived && f.allocations?.[p.code]?.enabled).length;
      const est = computePlanMarginEstimate(catalog, p.code, monthlyUsd);
      return { plan: p, activeCount, monthlyUsd, ...est };
    });
  }, [orderedPlans, catalog, eurToUsd]);

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return [...catalog]
      .sort((a, b) => a.order - b.order)
      .filter((f) => (showArchived ? true : !f.archived))
      .filter((f) => (categoryFilter === 'all' ? true : f.category === categoryFilter))
      .filter((f) => {
        if (!q) return true;
        return `${f.labelFr} ${f.labelEn} ${f.key} ${f.descriptionFr || ''}`.toLowerCase().includes(q);
      });
  }, [catalog, search, categoryFilter, showArchived]);

  const markDirty = (id: string) => {
    setDirtyIds((prev) => {
      const next = new Set(prev);
      next.add(id);
      return next;
    });
  };

  const updateCell = (itemId: string, planCode: PlanCode, patch: Partial<PlanFeatureAllocation>) => {
    setCatalog((prev) =>
      prev.map((item) => {
        if (item.id !== itemId) return item;
        return {
          ...item,
          allocations: {
            ...item.allocations,
            [planCode]: {
              ...(item.allocations?.[planCode] || EMPTY_ALLOC),
              ...patch,
            },
          },
        };
      })
    );
    markDirty(itemId);
  };

  const toggleShowOnCard = (itemId: string) => {
    setCatalog((prev) =>
      prev.map((item) => (item.id === itemId ? { ...item, showOnCard: !item.showOnCard } : item))
    );
    markDirty(itemId);
  };

  const moveRow = (itemId: string, direction: -1 | 1) => {
    const sorted = [...catalog].sort((a, b) => a.order - b.order);
    const idx = sorted.findIndex((i) => i.id === itemId);
    const targetIdx = idx + direction;
    if (idx < 0 || targetIdx < 0 || targetIdx >= sorted.length) return;
    const swapped = [...sorted];
    const [moved] = swapped.splice(idx, 1);
    swapped.splice(targetIdx, 0, moved);
    const reordered = swapped.map((it, i) => ({ ...it, order: i + 1 }));
    setCatalog(reordered);
    setDirtyIds((prev) => {
      const next = new Set(prev);
      reordered.forEach((it) => next.add(it.id));
      return next;
    });
  };

  const handleDropRow = (targetId: string) => {
    if (!draggingId || draggingId === targetId) {
      setDraggingId(null);
      return;
    }
    const sorted = [...catalog].sort((a, b) => a.order - b.order);
    const fromIdx = sorted.findIndex((i) => i.id === draggingId);
    const toIdx = sorted.findIndex((i) => i.id === targetId);
    if (fromIdx < 0 || toIdx < 0) {
      setDraggingId(null);
      return;
    }
    const [moved] = sorted.splice(fromIdx, 1);
    sorted.splice(toIdx, 0, moved);
    const reordered = sorted.map((it, i) => ({ ...it, order: i + 1 }));
    setCatalog(reordered);
    setDirtyIds((prev) => {
      const next = new Set(prev);
      reordered.forEach((it) => next.add(it.id));
      return next;
    });
    setDraggingId(null);
  };

  const handleSaveMatrix = async () => {
    if (dirtyIds.size === 0) return;
    setSaving(true);
    setFeedback(null);
    try {
      const updates = catalog
        .filter((it) => dirtyIds.has(it.id))
        .map((it) => ({
          id: it.id,
          order: it.order,
          badge: it.badge,
          showOnCard: it.showOnCard,
          showInComparison: it.showInComparison,
          archived: it.archived,
          allocations: it.allocations,
        }));
      const res = await api.bulkUpdatePlanFeatureMatrix({ updates });
      if (res.ok) {
        setCatalog(res.featureCatalog);
        setDirtyIds(new Set());
        setFeedback({
          ok: true,
          text: isFr
            ? `${updates.length} option(s) enregistrée(s) et synchronisée(s) sur tout le site.`
            : `${updates.length} feature(s) saved and synced site-wide.`,
        });
        onSaved();
      }
    } catch (err) {
      setFeedback({
        ok: false,
        text: err instanceof Error ? err.message : isFr ? 'Échec de la sauvegarde.' : 'Save failed.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleSaveModal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!modalDraft || !modalDraft.labelFr.trim()) return;
    setSaving(true);
    setFeedback(null);
    try {
      const res = await api.saveAdminPlanFeature({
        id: modalDraft.id,
        key: modalDraft.key.trim() || undefined,
        category: modalDraft.category,
        type: modalDraft.type,
        labelFr: modalDraft.labelFr.trim(),
        labelEn: modalDraft.labelEn.trim() || modalDraft.labelFr.trim(),
        descriptionFr: modalDraft.descriptionFr.trim() || undefined,
        descriptionEn: modalDraft.descriptionEn.trim() || undefined,
        unitFr: modalDraft.unitFr.trim() || undefined,
        unitEn: modalDraft.unitEn.trim() || undefined,
        tierOptionsFr:
          modalDraft.type === 'tier'
            ? modalDraft.tierOptionsFr.split(',').map((s) => s.trim()).filter(Boolean)
            : undefined,
        tierOptionsEn:
          modalDraft.type === 'tier'
            ? modalDraft.tierOptionsEn.split(',').map((s) => s.trim()).filter(Boolean)
            : undefined,
        badge: modalDraft.badge,
        linkedFlagKey: modalDraft.linkedFlagKey.trim(),
        estimatedUnitCostUsd: Math.max(0, Number(modalDraft.estimatedUnitCostUsd) || 0),
        promoStartsAt: modalDraft.promoStartsAt.trim(),
        promoEndsAt: modalDraft.promoEndsAt.trim(),
        promoLabelFr: modalDraft.promoLabelFr.trim(),
        promoLabelEn: modalDraft.promoLabelEn.trim(),
        grandfatherExisting: modalDraft.grandfatherExisting,
        showOnCard: modalDraft.showOnCard,
        showInComparison: modalDraft.showInComparison,
        archived: modalDraft.archived,
        allocations: modalDraft.allocations,
      });
      if (res.ok) {
        setCatalog(res.featureCatalog);
        setModalDraft(null);
        setDirtyIds(new Set());
        setFeedback({
          ok: true,
          text: modalDraft.id
            ? isFr ? 'Option mise à jour et synchronisée.' : 'Option updated and synced.'
            : isFr ? 'Nouvelle option ajoutée au catalogue et aux forfaits.' : 'New feature added to catalog and plans.',
        });
        onSaved();
      }
    } catch (err) {
      setFeedback({
        ok: false,
        text: err instanceof Error ? err.message : isFr ? 'Impossible d’enregistrer.' : 'Could not save.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (item: PlanFeatureCatalogItem) => {
    setSaving(true);
    setFeedback(null);
    try {
      const res = await api.deleteAdminPlanFeature(item.id);
      if (res.ok) {
        setCatalog(res.featureCatalog);
        setDirtyIds((prev) => {
          const next = new Set(prev);
          next.delete(item.id);
          return next;
        });
        setFeedback({
          ok: true,
          text: isFr ? `« ${item.labelFr} » supprimée du catalogue.` : `“${item.labelEn}” removed from catalog.`,
        });
        onSaved();
      }
    } catch (err) {
      setFeedback({ ok: false, text: err instanceof Error ? err.message : 'Erreur' });
    } finally {
      setSaving(false);
    }
  };

  const handleArchiveToggle = async (item: PlanFeatureCatalogItem) => {
    setSaving(true);
    try {
      const res = await api.bulkUpdatePlanFeatureMatrix({
        updates: [{ id: item.id, archived: !item.archived }],
      });
      if (res.ok) {
        setCatalog(res.featureCatalog);
        setFeedback({
          ok: true,
          text: !item.archived
            ? isFr ? `« ${item.labelFr} » archivée.` : 'Feature archived.'
            : isFr ? `« ${item.labelFr} » restaurée.` : 'Feature restored.',
        });
        onSaved();
      }
    } finally {
      setSaving(false);
    }
  };

  const handleImportPresets = async () => {
    setSaving(true);
    setFeedback(null);
    try {
      const res = await api.importAdminPlanFeaturePresets();
      if (res.ok) {
        setCatalog(res.featureCatalog);
        setFeedback({
          ok: true,
          text:
            res.importedCount > 0
              ? isFr
                ? `${res.importedCount} fonctionnalité(s) du site importée(s) avec succès.`
                : `${res.importedCount} platform feature(s) imported.`
              : isFr
                ? 'Toutes les fonctionnalités détectées du site sont déjà dans votre catalogue.'
                : 'All detected platform features are already in your catalog.',
        });
        if (res.importedCount > 0) onSaved();
      }
    } catch (err) {
      setFeedback({ ok: false, text: err instanceof Error ? err.message : 'Erreur import' });
    } finally {
      setSaving(false);
    }
  };

  const handleApplyPack = async (packId: string) => {
    setSaving(true);
    setPacksOpen(false);
    setFeedback(null);
    try {
      const res = await api.bulkUpdatePlanFeatureMatrix({ packId });
      if (res.ok) {
        setCatalog(res.featureCatalog);
        setDirtyIds(new Set());
        setFeedback({
          ok: true,
          text: isFr ? 'Pack stratégique appliqué et synchronisé sur tout le site.' : 'Strategic pack applied and synced.',
        });
        onSaved();
      }
    } catch (err) {
      setFeedback({ ok: false, text: err instanceof Error ? err.message : 'Erreur pack' });
    } finally {
      setSaving(false);
    }
  };

  const handleClonePlan = async () => {
    if (cloneSource === cloneTarget) return;
    setSaving(true);
    setCloneOpen(false);
    setFeedback(null);
    try {
      const res = await api.cloneAdminPlanFeatures(cloneSource, cloneTarget);
      if (res.ok) {
        setCatalog(res.featureCatalog);
        setDirtyIds(new Set());
        setFeedback({
          ok: true,
          text: isFr
            ? `Options de « ${cloneSource} » clonées vers « ${cloneTarget} ».`
            : `Cloned options from “${cloneSource}” to “${cloneTarget}”.`,
        });
        onSaved();
      }
    } catch (err) {
      setFeedback({ ok: false, text: err instanceof Error ? err.message : 'Erreur clonage' });
    } finally {
      setSaving(false);
    }
  };

  const handleDuplicate = (item: PlanFeatureCatalogItem) => {
    const draft = itemToDraft(item);
    draft.id = undefined;
    draft.key = `${item.key}_copy`;
    draft.labelFr = `${item.labelFr} (copie)`;
    draft.labelEn = `${item.labelEn || item.labelFr} (copy)`;
    setModalDraft(draft);
  };

  const renderCellControl = (item: PlanFeatureCatalogItem, planCode: PlanCode) => {
    const alloc = item.allocations?.[planCode] || EMPTY_ALLOC;
    if (item.type === 'boolean') {
      return (
        <div className="flex flex-col items-center gap-1">
          <button
            type="button"
            onClick={() => updateCell(item.id, planCode, { enabled: !alloc.enabled })}
            className={`w-8 h-8 rounded-lg border flex items-center justify-center transition-colors ${
              alloc.enabled
                ? 'bg-teal-600 border-teal-600 text-white hover:bg-teal-700'
                : 'bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-400 hover:border-teal-400'
            }`}
            title={alloc.enabled ? (isFr ? 'Incluse (cliquer pour retirer)' : 'Included (click to disable)') : (isFr ? 'Exclue (cliquer pour inclure)' : 'Excluded (click to enable)')}
          >
            {alloc.enabled ? <Check className="w-4 h-4" /> : <X className="w-3.5 h-3.5" />}
          </button>
          {!alloc.enabled && alloc.addonPriceUsd ? (
            <span className="font-mono text-[10px] text-amber-600 dark:text-amber-400">
              +{formatMoneyConverted(alloc.addonPriceUsd, 'USD', inputCurrency, lang)}
            </span>
          ) : !alloc.enabled && alloc.creditsCost ? (
            <span className="font-mono text-[10px] text-indigo-600 dark:text-indigo-400">{alloc.creditsCost} cr.</span>
          ) : null}
        </div>
      );
    }

    if (item.type === 'quota') {
      return (
        <div className="flex flex-col items-center gap-1 min-w-[100px]">
          <div className="flex items-center gap-1">
            <input
              type="number"
              min={0}
              disabled={Boolean(alloc.unlimited)}
              value={alloc.unlimited ? '' : String(alloc.limit ?? 0)}
              onChange={(e) => {
                const n = Math.max(0, Number(e.target.value) || 0);
                updateCell(item.id, planCode, { limit: n, enabled: n > 0, unlimited: false });
              }}
              placeholder={alloc.unlimited ? '∞' : '0'}
              className="w-16 min-h-[30px] rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-1.5 text-center font-mono text-[11px] disabled:opacity-50"
            />
            <button
              type="button"
              onClick={() => updateCell(item.id, planCode, { unlimited: !alloc.unlimited, enabled: !alloc.unlimited || (alloc.limit ?? 0) > 0 })}
              className={`min-h-[30px] px-1.5 rounded-md border text-[11px] font-mono ${
                alloc.unlimited
                  ? 'bg-teal-600 border-teal-600 text-white'
                  : 'border-slate-200 dark:border-slate-700 text-slate-500 hover:border-teal-400'
              }`}
              title={isFr ? 'Basculer illimité' : 'Toggle unlimited'}
            >
              ∞
            </button>
          </div>
          {!alloc.enabled && !alloc.unlimited && alloc.creditsCost ? (
            <span className="font-mono text-[10px] text-indigo-600 dark:text-indigo-400">{alloc.creditsCost} cr.</span>
          ) : null}
        </div>
      );
    }

    if (item.type === 'tier') {
      const options = isFr
        ? item.tierOptionsFr && item.tierOptionsFr.length > 0 ? item.tierOptionsFr : ['Standard', 'Avancé', 'Dédié']
        : item.tierOptionsEn && item.tierOptionsEn.length > 0 ? item.tierOptionsEn : item.tierOptionsFr || ['Standard', 'Advanced', 'Dedicated'];
      return (
        <select
          value={alloc.enabled ? alloc.tierValue || options[0] || '' : '__off__'}
          onChange={(e) => {
            const v = e.target.value;
            if (v === '__off__') {
              updateCell(item.id, planCode, { enabled: false });
            } else {
              updateCell(item.id, planCode, { enabled: true, tierValue: v });
            }
          }}
          className="min-h-[30px] max-w-[130px] rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-1.5 text-[11px]"
        >
          <option value="__off__">—</option>
          {options.map((opt) => (
            <option key={opt} value={opt}>{opt}</option>
          ))}
          {alloc.tierValue && !options.includes(alloc.tierValue) && (
            <option value={alloc.tierValue}>{alloc.tierValue}</option>
          )}
        </select>
      );
    }

    if (item.type === 'credits') {
      return (
        <div className="flex flex-col items-center gap-1 min-w-[96px]">
          <button
            type="button"
            onClick={() => updateCell(item.id, planCode, { enabled: !alloc.enabled })}
            className={`px-2 py-0.5 rounded border text-[10px] font-medium ${
              alloc.enabled
                ? 'bg-indigo-600 border-indigo-600 text-white'
                : 'border-slate-200 dark:border-slate-700 text-slate-500'
            }`}
          >
            {alloc.enabled ? (isFr ? 'Actif' : 'Active') : (isFr ? 'Crédits' : 'Credits')}
          </button>
          <input
            type="number"
            min={0}
            value={String(alloc.creditsCost ?? 0)}
            onChange={(e) => updateCell(item.id, planCode, { creditsCost: Math.max(0, Number(e.target.value) || 0) })}
            className="w-16 min-h-[26px] rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-1 text-center font-mono text-[10px]"
            title={isFr ? 'Coût en crédits (0 = gratuit inclus)' : 'Credit cost (0 = included free)'}
          />
        </div>
      );
    }

    // teaser
    return (
      <div className="flex flex-col items-center gap-1 min-w-[90px]">
        <button
          type="button"
          onClick={() => updateCell(item.id, planCode, { enabled: !alloc.enabled })}
          className={`px-2 py-0.5 rounded border text-[10px] font-medium ${
            alloc.enabled
              ? 'bg-amber-500 border-amber-500 text-white'
              : 'border-slate-200 dark:border-slate-700 text-slate-500'
          }`}
        >
          {alloc.enabled ? (isFr ? 'Essai' : 'Trial') : '—'}
        </button>
        {alloc.enabled && (
          <input
            type="number"
            min={0}
            value={String(alloc.limit ?? 0)}
            onChange={(e) => updateCell(item.id, planCode, { limit: Math.max(0, Number(e.target.value) || 0) })}
            className="w-14 min-h-[26px] rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-1 text-center font-mono text-[10px]"
            title={isFr ? 'Actions/mois autorisées (0 = complet)' : 'Trial actions/mo (0 = full)'}
          />
        )}
      </div>
    );
  };

  return (
    <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] overflow-hidden">
      {/* Header */}
      <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-slate-900 dark:text-white flex items-center gap-2">
            <Layers className="w-4 h-4 text-teal-600" />
            <span>{isFr ? 'Studio d’offres & Catalogue dynamique de fonctionnalités' : 'Offer Studio & Dynamic Feature Catalog'}</span>
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            {isFr
              ? 'Créez, classez et attribuez librement vos options entre forfaits. Tout se synchronise sur l’accueil, Tarifs et droits API.'
              : 'Create, organize, and assign any platform feature across plans. Syncs live to Landing, Pricing, and API entitlements.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <AdminCurrencySelect
            value={inputCurrency}
            localeCurrency={effectiveLocaleCurrency}
            lang={lang}
            onChange={(next) => {
              currencyManualRef.current = true;
              setInputCurrency(next);
            }}
          />
          <div className="inline-flex rounded-lg border border-slate-200 dark:border-slate-700 p-0.5 bg-slate-50 dark:bg-slate-900 text-xs">
            {(
              [
                ['matrix', isFr ? 'Matrice' : 'Matrix', LayoutGrid],
                ['catalog', isFr ? 'Catalogue' : 'Catalog', Layers],
                ['preview', isFr ? 'Aperçu cartes' : 'Card preview', Eye],
              ] as const
            ).map(([id, label, Icon]) => (
              <button
                key={id}
                type="button"
                onClick={() => setStudioTab(id)}
                className={`px-2.5 py-1.5 rounded-md font-medium flex items-center gap-1.5 transition-colors ${
                  studioTab === id
                    ? 'bg-white dark:bg-slate-800 text-slate-950 dark:text-white shadow-sm'
                    : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{label}</span>
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setModalDraft(makeEmptyDraft())}
            className="min-h-[36px] px-3 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold flex items-center gap-1.5"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{isFr ? 'Nouvelle option' : 'New feature'}</span>
          </button>
        </div>
      </div>

      {/* Margin & Coverage Strip */}
      <div className="px-5 py-3 bg-slate-50/70 dark:bg-slate-900/40 border-b border-slate-100 dark:border-slate-800 grid grid-cols-2 lg:grid-cols-4 gap-3">
        {planMargins.map(({ plan, activeCount, estimatedCostUsd, marginPct, status }) => (
          <div
            key={plan.code}
            className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#0B0F19] px-3 py-2 flex items-center justify-between gap-2 text-xs"
          >
            <div className="min-w-0">
              <p className="font-semibold text-slate-900 dark:text-white truncate">{plan.name}</p>
              <p className="font-mono text-[11px] text-slate-500 tabular-nums">
                {activeCount} {isFr ? 'actives' : 'active'} · ~{formatMoneyConverted(estimatedCostUsd, 'USD', inputCurrency, lang)}/{isFr ? 'mois' : 'mo'}
              </p>
            </div>
            <span
              className={`font-mono text-[11px] font-semibold px-2 py-0.5 rounded border tabular-nums shrink-0 ${
                status === 'healthy'
                  ? 'text-emerald-700 bg-emerald-50 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800/60'
                  : status === 'tight'
                    ? 'text-amber-700 bg-amber-50 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800/60'
                    : 'text-rose-700 bg-rose-50 border-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-800/60'
              }`}
              title={isFr ? 'Marge estimée après coût interne des options activées' : 'Estimated margin after internal option cost'}
            >
              {marginPct === null ? (isFr ? 'Gratuit' : 'Free') : `${marginPct}%`}
            </span>
          </div>
        ))}
      </div>

      {/* Toolbar */}
      <div className="px-5 py-3 border-b border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2.5 text-xs">
        <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[220px]">
          <div className="relative flex-1 max-w-[260px]">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={isFr ? 'Rechercher une option...' : 'Search a feature...'}
              className="w-full min-h-[34px] rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 pl-8 pr-2.5 text-xs"
            />
          </div>
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value as 'all' | PlanFeatureCategory)}
            className="min-h-[34px] rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2.5 text-xs"
          >
            <option value="all">{isFr ? 'Toutes catégories' : 'All categories'}</option>
            {PLAN_FEATURE_CATEGORIES.map((c) => (
              <option key={c.id} value={c.id}>{isFr ? c.labelFr : c.labelEn}</option>
            ))}
          </select>
          <label className="flex items-center gap-1.5 text-slate-600 dark:text-slate-400 cursor-pointer">
            <input
              type="checkbox"
              checked={showArchived}
              onChange={(e) => setShowArchived(e.target.checked)}
              className="rounded border-slate-300"
            />
            <span>{isFr ? 'Archivées' : 'Archived'}</span>
          </label>
        </div>

        <div className="flex flex-wrap items-center gap-2 relative">
          <button
            type="button"
            disabled={saving}
            onClick={handleImportPresets}
            className="min-h-[34px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-1.5 font-medium"
          >
            <Download className="w-3.5 h-3.5 text-teal-600" />
            <span>{isFr ? 'Auto-détecter du site' : 'Import site features'}</span>
          </button>

          <div className="relative">
            <button
              type="button"
              onClick={() => { setPacksOpen((v) => !v); setCloneOpen(false); }}
              className="min-h-[34px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-1.5 font-medium"
            >
              <Sparkles className="w-3.5 h-3.5 text-indigo-600" />
              <span>{isFr ? 'Packs 1 clic' : '1-click packs'}</span>
            </button>
            {packsOpen && (
              <div className="absolute right-0 mt-1.5 w-72 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0F1623] shadow-lg p-2 z-30 space-y-1.5">
                {PLAN_FEATURE_PACKS.map((pk) => (
                  <button
                    key={pk.id}
                    type="button"
                    onClick={() => handleApplyPack(pk.id)}
                    className="w-full text-left p-2 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
                  >
                    <p className="font-semibold text-slate-900 dark:text-white">{isFr ? pk.labelFr : pk.labelEn}</p>
                    <p className="text-[11px] text-slate-500 leading-snug mt-0.5">{isFr ? pk.descriptionFr : pk.descriptionEn}</p>
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="relative">
            <button
              type="button"
              onClick={() => { setCloneOpen((v) => !v); setPacksOpen(false); }}
              className="min-h-[34px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-1.5 font-medium"
            >
              <Copy className="w-3.5 h-3.5 text-slate-600 dark:text-slate-300" />
              <span>{isFr ? 'Cloner' : 'Clone'}</span>
            </button>
            {cloneOpen && (
              <div className="absolute right-0 mt-1.5 w-64 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0F1623] shadow-lg p-3 z-30 space-y-2">
                <p className="font-semibold text-slate-900 dark:text-white">{isFr ? 'Copier les options d’un forfait' : 'Clone plan options'}</p>
                <div className="grid grid-cols-2 gap-2">
                  <select
                    value={cloneSource}
                    onChange={(e) => setCloneSource(e.target.value as PlanCode)}
                    className="min-h-[32px] rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-1.5 text-[11px]"
                  >
                    {orderedPlans.map((p) => <option key={p.code} value={p.code}>{p.name}</option>)}
                  </select>
                  <select
                    value={cloneTarget}
                    onChange={(e) => setCloneTarget(e.target.value as PlanCode)}
                    className="min-h-[32px] rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-1.5 text-[11px]"
                  >
                    {orderedPlans.map((p) => <option key={p.code} value={p.code}>{p.name}</option>)}
                  </select>
                </div>
                <button
                  type="button"
                  disabled={cloneSource === cloneTarget || saving}
                  onClick={handleClonePlan}
                  className="w-full min-h-[32px] rounded-lg bg-slate-900 dark:bg-teal-600 text-white text-[11px] font-semibold disabled:opacity-40"
                >
                  {isFr ? 'Appliquer la copie' : 'Apply clone'}
                </button>
              </div>
            )}
          </div>

          {dirtyIds.size > 0 && (
            <button
              type="button"
              disabled={saving}
              onClick={handleSaveMatrix}
              className="min-h-[34px] px-3 rounded-lg bg-slate-950 dark:bg-teal-500 text-white dark:text-slate-950 font-semibold flex items-center gap-1.5"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{saving ? '...' : isFr ? `Enregistrer (${dirtyIds.size})` : `Save (${dirtyIds.size})`}</span>
            </button>
          )}
        </div>
      </div>

      {feedback && (
        <div
          className={`px-5 py-2.5 text-xs border-b border-slate-100 dark:border-slate-800 ${
            feedback.ok
              ? 'bg-teal-50/70 text-teal-800 dark:bg-teal-950/30 dark:text-teal-300'
              : 'bg-rose-50 text-rose-700 dark:bg-rose-950/30 dark:text-rose-300'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {loading ? (
        <div className="p-10 text-center text-xs text-slate-500">{isFr ? 'Chargement du catalogue...' : 'Loading feature catalog...'}</div>
      ) : studioTab === 'matrix' ? (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs min-w-[920px]">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 bg-slate-50/60 dark:bg-slate-900/30">
                <th className="py-3 pl-4 pr-2 font-semibold w-[36%]">{isFr ? 'Fonctionnalité (glisser pour réordonner)' : 'Feature (drag to reorder)'}</th>
                {orderedPlans.map((p) => (
                  <th key={p.code} className="py-3 px-2 font-semibold text-center text-slate-900 dark:text-white">
                    {p.name}
                  </th>
                ))}
                <th className="py-3 px-2 font-semibold text-center">{isFr ? 'Carte' : 'Card'}</th>
                <th className="py-3 pr-4 pl-2 font-semibold text-right">{isFr ? 'Actions' : 'Actions'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
              {filteredItems.map((item) => {
                const flagPaused = Boolean(item.linkedFlagKey && featureFlags[item.linkedFlagKey] === false);
                const promoActive = isFeaturePromoActive(item);
                const badgeText = getFeatureBadgeLabel(item.badge, lang);
                return (
                  <tr
                    key={item.id}
                    draggable
                    onDragStart={() => setDraggingId(item.id)}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={() => handleDropRow(item.id)}
                    className={`hover:bg-slate-50/70 dark:hover:bg-slate-900/40 transition-colors ${
                      item.archived ? 'opacity-55' : ''
                    } ${dirtyIds.has(item.id) ? 'bg-teal-50/30 dark:bg-teal-950/15' : ''}`}
                  >
                    <td className="py-2.5 pl-4 pr-2">
                      <div className="flex items-start gap-2">
                        <div className="flex flex-col items-center gap-0.5 pt-0.5 text-slate-400 shrink-0">
                          <GripVertical className="w-3.5 h-3.5 cursor-grab" />
                          <div className="flex">
                            <button type="button" onClick={() => moveRow(item.id, -1)} className="hover:text-teal-600" title={isFr ? 'Monter' : 'Move up'}>
                              <ArrowUp className="w-3 h-3" />
                            </button>
                            <button type="button" onClick={() => moveRow(item.id, 1)} className="hover:text-teal-600" title={isFr ? 'Descendre' : 'Move down'}>
                              <ArrowDown className="w-3 h-3" />
                            </button>
                          </div>
                        </div>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-semibold text-slate-900 dark:text-white leading-snug">
                              {isFr ? item.labelFr : item.labelEn || item.labelFr}
                            </span>
                            {badgeText && (
                              <span className={`px-1.5 py-0.5 rounded border text-[10px] font-medium ${badgeToneClass(item.badge)}`}>
                                {badgeText}
                              </span>
                            )}
                            {promoActive && (
                              <span className="px-1.5 py-0.5 rounded border text-[10px] font-medium bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-800/60">
                                {isFr ? item.promoLabelFr || 'Promo' : item.promoLabelEn || item.promoLabelFr || 'Promo'}
                              </span>
                            )}
                            {flagPaused && (
                              <span
                                className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded border text-[10px] bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800/60"
                                title={`featureFlag "${item.linkedFlagKey}" désactivé globalement`}
                              >
                                <Flag className="w-2.5 h-2.5" />
                                <span>{isFr ? 'En pause' : 'Paused'}</span>
                              </span>
                            )}
                          </div>
                          <div className="flex flex-wrap items-center gap-2 text-[10px] text-slate-500 mt-0.5">
                            <span>{getFeatureCategoryLabel(item.category, lang)}</span>
                            <span>·</span>
                            <span className="font-mono">{item.type}</span>
                            {item.estimatedUnitCostUsd ? (
                              <>
                                <span>·</span>
                                <span className="font-mono">{formatMoneyConverted(item.estimatedUnitCostUsd, 'USD', inputCurrency, lang)}</span>
                              </>
                            ) : null}
                            {item.grandfatherExisting && (
                              <span title={isFr ? 'Anciens abonnés protégés si retirée' : 'Grandfathered for existing subscribers'}>
                                <Shield className="w-2.5 h-2.5 inline text-teal-600" />
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                    </td>
                    {orderedPlans.map((p) => (
                      <td key={`${item.id}-${p.code}`} className="py-2.5 px-2 text-center align-middle">
                        {renderCellControl(item, p.code)}
                      </td>
                    ))}
                    <td className="py-2.5 px-2 text-center align-middle">
                      <button
                        type="button"
                        onClick={() => toggleShowOnCard(item.id)}
                        className={`px-2 py-1 rounded border text-[10px] font-medium ${
                          item.showOnCard
                            ? 'bg-teal-50 text-teal-700 border-teal-200 dark:bg-teal-950/40 dark:text-teal-300 dark:border-teal-800/60'
                            : 'text-slate-400 border-slate-200 dark:border-slate-700'
                        }`}
                      >
                        {item.showOnCard ? (isFr ? 'Oui' : 'Yes') : (isFr ? 'Non' : 'No')}
                      </button>
                    </td>
                    <td className="py-2.5 pr-4 pl-2 text-right align-middle">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setModalDraft(itemToDraft(item))}
                          className="p-1.5 rounded-md hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300"
                          title={isFr ? 'Modifier' : 'Edit'}
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDuplicate(item)}
                          className="p-1.5 rounded-md hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300"
                          title={isFr ? 'Dupliquer' : 'Duplicate'}
                        >
                          <Copy className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleArchiveToggle(item)}
                          className="p-1.5 rounded-md hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500"
                          title={item.archived ? (isFr ? 'Restaurer' : 'Restore') : (isFr ? 'Archiver' : 'Archive')}
                        >
                          {item.archived ? <RotateCcw className="w-3.5 h-3.5" /> : <Archive className="w-3.5 h-3.5" />}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(item)}
                          className="p-1.5 rounded-md hover:bg-rose-50 dark:hover:bg-rose-950/40 text-rose-500"
                          title={isFr ? 'Supprimer' : 'Delete'}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
              {filteredItems.length === 0 && (
                <tr>
                  <td colSpan={orderedPlans.length + 3} className="py-8 text-center text-xs text-slate-500">
                    {isFr ? 'Aucune option ne correspond au filtre.' : 'No features match your filter.'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      ) : studioTab === 'catalog' ? (
        <div className="p-5 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3 text-xs">
          {filteredItems.map((item) => {
            const badgeText = getFeatureBadgeLabel(item.badge, lang);
            return (
              <div
                key={item.id}
                className={`rounded-xl border p-4 space-y-2.5 bg-slate-50/50 dark:bg-[#0B0F19] ${
                  item.archived ? 'border-dashed border-slate-300 dark:border-slate-700 opacity-65' : 'border-slate-200 dark:border-slate-800'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-semibold text-slate-900 dark:text-white">
                      {isFr ? item.labelFr : item.labelEn || item.labelFr}
                    </p>
                    <p className="font-mono text-[10px] text-slate-400 mt-0.5">{item.key} · {getFeatureCategoryLabel(item.category, lang)}</p>
                  </div>
                  {badgeText && (
                    <span className={`px-1.5 py-0.5 rounded border text-[10px] font-medium shrink-0 ${badgeToneClass(item.badge)}`}>
                      {badgeText}
                    </span>
                  )}
                </div>
                {(item.descriptionFr || item.descriptionEn) && (
                  <p className="text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed">
                    {isFr ? item.descriptionFr : item.descriptionEn || item.descriptionFr}
                  </p>
                )}
                <div className="grid grid-cols-4 gap-1 text-[10px] font-mono pt-1">
                  {orderedPlans.map((p) => {
                    const f = formatFeatureAllocation(item, item.allocations?.[p.code], lang);
                    return (
                      <div key={p.code} className="rounded border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] px-1.5 py-1 text-center">
                        <div className="text-slate-400 truncate">{p.name.slice(0, 4)}</div>
                        <div className={f.muted ? 'text-slate-400' : 'text-teal-700 dark:text-teal-400 font-semibold truncate'}>
                          {f.text}
                        </div>
                      </div>
                    );
                  })}
                </div>
                <div className="flex items-center justify-between pt-1 border-t border-slate-200/70 dark:border-slate-800">
                  <span className="text-[10px] text-slate-500">
                    {item.linkedFlagKey
                      ? `Flag: ${item.linkedFlagKey}`
                      : `${isFr ? 'Coût est. :' : 'Est. cost:'} ${formatMoneyConverted(item.estimatedUnitCostUsd ?? 0, 'USD', inputCurrency, lang)}`}
                  </span>
                  <div className="flex items-center gap-1">
                    <button type="button" onClick={() => setModalDraft(itemToDraft(item))} className="text-teal-600 font-medium hover:underline">
                      {isFr ? 'Éditer' : 'Edit'}
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="p-5 space-y-4">
          <p className="text-xs text-slate-500">
            {isFr
              ? 'Aperçu en temps réel des cartes tarifaires telles qu’elles s’affichent sur la page d’accueil et la page Tarifs.'
              : 'Live preview of plan cards as visitors see them on the Landing and Pricing pages.'}
          </p>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            {orderedPlans.map((p) => {
              const highlights = getCardHighlightsForPlan(catalog, p.code, lang, 7);
              const isHl = Boolean(p.highlighted ?? p.code === 'professional');
              return (
                <div
                  key={`prev-${p.code}`}
                  className={`rounded-2xl border p-5 flex flex-col gap-3 ${
                    isHl
                      ? 'bg-slate-950 text-white border-slate-900 dark:border-teal-500/60'
                      : 'bg-white dark:bg-[#0B0F19] text-slate-900 dark:text-white border-slate-200 dark:border-slate-800'
                  }`}
                >
                  <div>
                    <h4 className="font-display font-bold text-base">{p.name}</h4>
                    <p className={`text-[11px] mt-0.5 ${isHl ? 'text-slate-400' : 'text-slate-500'}`}>{p.audience}</p>
                    <p className="font-display text-xl font-extrabold mt-2">{formatPlanPriceLabel(p.priceMonthlyLabel)}</p>
                  </div>
                  <ul className="space-y-1.5 text-xs">
                    {highlights.map((h) => (
                      <li key={h.id} className="flex items-start gap-2">
                        <CheckCircle2 className={`w-3.5 h-3.5 shrink-0 mt-0.5 ${isHl ? 'text-teal-400' : 'text-teal-600'}`} />
                        <span className="leading-snug">
                          {h.text}
                          {h.badgeLabel && (
                            <span className="ml-1 text-[10px] opacity-80 font-medium">· {h.badgeLabel}</span>
                          )}
                          {h.promoLabel && (
                            <span className="ml-1 text-[10px] text-rose-400 font-semibold">· {h.promoLabel}</span>
                          )}
                        </span>
                      </li>
                    ))}
                    {highlights.length === 0 && (
                      <li className="text-[11px] opacity-60">{isFr ? 'Aucune option marquée « Carte »' : 'No card highlights selected'}</li>
                    )}
                  </ul>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Create / Edit Option Modal */}
      {modalDraft && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveModal}
            className="w-full max-w-3xl max-h-[90vh] overflow-y-auto rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0F1623] p-5 space-y-4 text-xs shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                {modalDraft.id
                  ? isFr ? 'Modifier l’option de forfait' : 'Edit plan feature'
                  : isFr ? 'Créer une nouvelle option de forfait' : 'Create new plan feature'}
              </h3>
              <button type="button" onClick={() => setModalDraft(null)} className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="space-y-1">
                <span className="font-medium text-slate-600 dark:text-slate-300">{isFr ? 'Nom (FR) *' : 'Label (FR) *'}</span>
                <input
                  required
                  value={modalDraft.labelFr}
                  onChange={(e) => setModalDraft({ ...modalDraft, labelFr: e.target.value })}
                  placeholder="Ex: Audits IA programmés"
                  className="w-full min-h-[36px] rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2.5"
                />
              </label>
              <label className="space-y-1">
                <span className="font-medium text-slate-600 dark:text-slate-300">{isFr ? 'Nom (EN)' : 'Label (EN)'}</span>
                <input
                  value={modalDraft.labelEn}
                  onChange={(e) => setModalDraft({ ...modalDraft, labelEn: e.target.value })}
                  placeholder="Ex: Scheduled AI audits"
                  className="w-full min-h-[36px] rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2.5"
                />
              </label>
              <label className="space-y-1">
                <span className="font-medium text-slate-600 dark:text-slate-300">{isFr ? 'Description courte (FR)' : 'Short description (FR)'}</span>
                <input
                  value={modalDraft.descriptionFr}
                  onChange={(e) => setModalDraft({ ...modalDraft, descriptionFr: e.target.value })}
                  className="w-full min-h-[36px] rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2.5"
                />
              </label>
              <label className="space-y-1">
                <span className="font-medium text-slate-600 dark:text-slate-300">{isFr ? 'Description courte (EN)' : 'Short description (EN)'}</span>
                <input
                  value={modalDraft.descriptionEn}
                  onChange={(e) => setModalDraft({ ...modalDraft, descriptionEn: e.target.value })}
                  className="w-full min-h-[36px] rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2.5"
                />
              </label>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <label className="space-y-1">
                <span className="font-medium text-slate-600 dark:text-slate-300">{isFr ? 'Catégorie' : 'Category'}</span>
                <select
                  value={modalDraft.category}
                  onChange={(e) => setModalDraft({ ...modalDraft, category: e.target.value as PlanFeatureCategory })}
                  className="w-full min-h-[36px] rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2"
                >
                  {PLAN_FEATURE_CATEGORIES.map((c) => <option key={c.id} value={c.id}>{isFr ? c.labelFr : c.labelEn}</option>)}
                </select>
              </label>
              <label className="space-y-1">
                <span className="font-medium text-slate-600 dark:text-slate-300">{isFr ? 'Type d’option' : 'Option type'}</span>
                <select
                  value={modalDraft.type}
                  onChange={(e) => setModalDraft({ ...modalDraft, type: e.target.value as PlanFeatureType })}
                  className="w-full min-h-[36px] rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2"
                >
                  {PLAN_FEATURE_TYPES.map((t) => <option key={t.id} value={t.id}>{isFr ? t.labelFr : t.labelEn}</option>)}
                </select>
              </label>
              <label className="space-y-1">
                <span className="font-medium text-slate-600 dark:text-slate-300">Badge</span>
                <select
                  value={modalDraft.badge}
                  onChange={(e) => setModalDraft({ ...modalDraft, badge: e.target.value as PlanFeatureBadge })}
                  className="w-full min-h-[36px] rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2"
                >
                  {PLAN_FEATURE_BADGES.map((b) => <option key={b.id} value={b.id}>{isFr ? b.labelFr : b.labelEn}</option>)}
                </select>
              </label>
              <label className="space-y-1">
                <span className="font-medium text-slate-600 dark:text-slate-300">
                  {isFr ? `Coût interne (${activeCurMeta.symbol}/mois)` : `Est. cost (${activeCurMeta.symbol}/mo)`}
                </span>
                <CurrencyAmountInput
                  usdValue={Number(modalDraft.estimatedUnitCostUsd) || 0}
                  currency={inputCurrency}
                  minUsd={0}
                  onChangeUsd={(usd) => setModalDraft({ ...modalDraft, estimatedUnitCostUsd: String(usd) })}
                  className="w-full min-h-[36px] rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2.5 font-mono"
                />
              </label>
            </div>

            {modalDraft.type === 'quota' && (
              <div className="grid grid-cols-2 gap-3">
                <label className="space-y-1">
                  <span className="font-medium text-slate-600 dark:text-slate-300">{isFr ? 'Unité (FR)' : 'Unit (FR)'}</span>
                  <input value={modalDraft.unitFr} onChange={(e) => setModalDraft({ ...modalDraft, unitFr: e.target.value })} placeholder="ex: audits/mois" className="w-full min-h-[36px] rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2.5" />
                </label>
                <label className="space-y-1">
                  <span className="font-medium text-slate-600 dark:text-slate-300">{isFr ? 'Unité (EN)' : 'Unit (EN)'}</span>
                  <input value={modalDraft.unitEn} onChange={(e) => setModalDraft({ ...modalDraft, unitEn: e.target.value })} placeholder="ex: audits/mo" className="w-full min-h-[36px] rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2.5" />
                </label>
              </div>
            )}

            {modalDraft.type === 'tier' && (
              <div className="grid grid-cols-2 gap-3">
                <label className="space-y-1">
                  <span className="font-medium text-slate-600 dark:text-slate-300">{isFr ? 'Niveaux FR (virgules)' : 'Tiers FR (comma-sep)'}</span>
                  <input value={modalDraft.tierOptionsFr} onChange={(e) => setModalDraft({ ...modalDraft, tierOptionsFr: e.target.value })} className="w-full min-h-[36px] rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2.5" />
                </label>
                <label className="space-y-1">
                  <span className="font-medium text-slate-600 dark:text-slate-300">{isFr ? 'Niveaux EN (virgules)' : 'Tiers EN (comma-sep)'}</span>
                  <input value={modalDraft.tierOptionsEn} onChange={(e) => setModalDraft({ ...modalDraft, tierOptionsEn: e.target.value })} className="w-full min-h-[36px] rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2.5" />
                </label>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="space-y-1">
                <span className="font-medium text-slate-600 dark:text-slate-300">{isFr ? 'Clé technique (auto si vide)' : 'Technical key (auto if blank)'}</span>
                <input value={modalDraft.key} onChange={(e) => setModalDraft({ ...modalDraft, key: e.target.value })} placeholder="ex: scheduled_ai_reports" className="w-full min-h-[36px] rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2.5 font-mono" />
              </label>
              <label className="space-y-1">
                <span className="font-medium text-slate-600 dark:text-slate-300">{isFr ? 'Lier à un Feature Flag global' : 'Link to global Feature Flag'}</span>
                <select value={modalDraft.linkedFlagKey} onChange={(e) => setModalDraft({ ...modalDraft, linkedFlagKey: e.target.value })} className="w-full min-h-[36px] rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2 font-mono">
                  <option value="">{isFr ? '— Aucun —' : '— None —'}</option>
                  {flagKeys.map((fk) => (
                    <option key={fk} value={fk}>{fk} ({featureFlags[fk] ? 'ON' : 'OFF'})</option>
                  ))}
                </select>
              </label>
            </div>

            {/* Promo window */}
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 space-y-2 bg-slate-50/50 dark:bg-[#0B0F19]">
              <p className="font-semibold text-slate-800 dark:text-slate-200">{isFr ? 'Offre flash / promotion temporaire (optionnel)' : 'Flash offer / temporary promo (optional)'}</p>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                <input type="date" value={modalDraft.promoStartsAt} onChange={(e) => setModalDraft({ ...modalDraft, promoStartsAt: e.target.value })} className="min-h-[34px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2" />
                <input type="date" value={modalDraft.promoEndsAt} onChange={(e) => setModalDraft({ ...modalDraft, promoEndsAt: e.target.value })} className="min-h-[34px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2" />
                <input value={modalDraft.promoLabelFr} onChange={(e) => setModalDraft({ ...modalDraft, promoLabelFr: e.target.value })} placeholder="Libellé FR (ex: x2 ce mois)" className="min-h-[34px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2" />
                <input value={modalDraft.promoLabelEn} onChange={(e) => setModalDraft({ ...modalDraft, promoLabelEn: e.target.value })} placeholder="Label EN (ex: 2x this mo)" className="min-h-[34px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2" />
              </div>
            </div>

            {/* Per-plan allocation */}
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 space-y-2.5 bg-slate-50/50 dark:bg-[#0B0F19]">
              <p className="font-semibold text-slate-800 dark:text-slate-200">{isFr ? 'Attribution par forfait (incluse, quota, crédits ou add-on)' : 'Per-plan allocation (included, quota, credits or add-on)'}</p>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                {orderedPlans.map((p) => {
                  const a = modalDraft.allocations[p.code] || EMPTY_ALLOC;
                  const setA = (patch: Partial<PlanFeatureAllocation>) =>
                    setModalDraft({
                      ...modalDraft,
                      allocations: { ...modalDraft.allocations, [p.code]: { ...a, ...patch } },
                    });
                  return (
                    <div key={p.code} className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0F1623] p-2.5 space-y-2">
                      <label className="flex items-center justify-between font-semibold cursor-pointer">
                        <span>{p.name}</span>
                        <input type="checkbox" checked={Boolean(a.enabled)} onChange={(e) => setA({ enabled: e.target.checked })} />
                      </label>
                      {(modalDraft.type === 'quota' || modalDraft.type === 'teaser') && (
                        <input
                          type="number"
                          min={0}
                          placeholder={modalDraft.type === 'teaser' ? 'Essais/mois' : 'Quota'}
                          value={String(a.limit ?? '')}
                          onChange={(e) => setA({ limit: Math.max(0, Number(e.target.value) || 0) })}
                          className="w-full min-h-[30px] rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2 font-mono text-[11px]"
                        />
                      )}
                      {modalDraft.type === 'tier' && (
                        <input
                          placeholder="Palier"
                          value={a.tierValue || ''}
                          onChange={(e) => setA({ tierValue: e.target.value })}
                          className="w-full min-h-[30px] rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2 text-[11px]"
                        />
                      )}
                      <input
                        type="number"
                        min={0}
                        placeholder={isFr ? 'Déblocage cr.' : 'Unlock cr.'}
                        value={a.creditsCost ? String(a.creditsCost) : ''}
                        onChange={(e) => setA({ creditsCost: Math.max(0, Number(e.target.value) || 0) || undefined })}
                        className="w-full min-h-[30px] rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2 font-mono text-[11px]"
                      />
                      <CurrencyAmountInput
                        allowEmpty
                        usdValue={a.addonPriceUsd ?? 0}
                        currency={inputCurrency}
                        minUsd={0}
                        placeholder={isFr ? `Add-on ${activeCurMeta.symbol}/mois` : `Add-on ${activeCurMeta.symbol}/mo`}
                        onChangeUsd={(usd) => setA({ addonPriceUsd: usd > 0 ? usd : undefined })}
                        className="w-full min-h-[30px] rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2 font-mono text-[11px]"
                      />
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-4 text-xs text-slate-600 dark:text-slate-300">
              <label className="flex items-center gap-1.5 cursor-pointer">
                <input type="checkbox" checked={modalDraft.showOnCard} onChange={(e) => setModalDraft({ ...modalDraft, showOnCard: e.target.checked })} />
                <span>{isFr ? 'Afficher sur les cartes' : 'Show on pricing cards'}</span>
              </label>
              <label className="flex items-center gap-1.5 cursor-pointer">
                <input type="checkbox" checked={modalDraft.showInComparison} onChange={(e) => setModalDraft({ ...modalDraft, showInComparison: e.target.checked })} />
                <span>{isFr ? 'Afficher dans le comparatif' : 'Show in comparison table'}</span>
              </label>
              <label className="flex items-center gap-1.5 cursor-pointer">
                <input type="checkbox" checked={modalDraft.grandfatherExisting} onChange={(e) => setModalDraft({ ...modalDraft, grandfatherExisting: e.target.checked })} />
                <span>{isFr ? 'Protéger les anciens abonnés si retirée' : 'Grandfather existing subscribers'}</span>
              </label>
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
              <button type="button" onClick={() => setModalDraft(null)} className="min-h-[38px] px-4 rounded-lg border border-slate-300 dark:border-slate-700 font-medium">
                {isFr ? 'Annuler' : 'Cancel'}
              </button>
              <button type="submit" disabled={saving} className="min-h-[38px] px-4 rounded-lg bg-teal-600 hover:bg-teal-700 text-white font-semibold">
                {saving ? '...' : isFr ? 'Enregistrer & synchroniser' : 'Save & sync'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
