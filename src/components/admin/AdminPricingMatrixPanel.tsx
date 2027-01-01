import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useNotifications } from '../../lib/notifications';
import { Calculator, Percent, Save, SlidersHorizontal, Sparkles, Tag, Wrench } from 'lucide-react';
import type { DynamicPricingMatrixConfig, FixCategory, Lang } from '../../../shared/types';
import { applyQuoteDiscounts, DEFAULT_PRICING_MATRIX, mergePricingMatrix } from '../../../shared/pricing';
import { computePerIssuePricing } from '../../../shared/fixModeration';
import { api } from '../../lib/api';
import { formatMoneyConverted, getCurrencyByCode } from '../../../shared/worldData';
import { AdminCurrencySelect, CurrencyAmountInput } from './CurrencyAmountInput';

interface AdminPricingMatrixPanelProps {
  lang: Lang;
  initialMatrix?: DynamicPricingMatrixConfig;
  localeCurrency: string;
  onSaved?: (matrix: DynamicPricingMatrixConfig) => void;
}

export const AdminPricingMatrixPanel: React.FC<AdminPricingMatrixPanelProps> = ({
  lang,
  initialMatrix,
  localeCurrency,
  onSaved,
}) => {
  const isFr = lang === 'fr';
  const [inputCurrency, setInputCurrency] = useState<string>(() => localeCurrency || 'XOF');
  const currencyManualRef = useRef(false);
  useEffect(() => {
    if (!currencyManualRef.current && localeCurrency) {
      setInputCurrency(localeCurrency);
    }
  }, [localeCurrency]);
  const activeCurMeta = getCurrencyByCode(inputCurrency);
  const [draft, setDraft] = useState<DynamicPricingMatrixConfig>(() =>
    mergePricingMatrix(initialMatrix || DEFAULT_PRICING_MATRIX)
  );
  const [activeTab, setActiveTab] = useState<'fixes' | 'actions' | 'discounts' | 'simulator'>('fixes');
  const [saving, setSaving] = useState(false);
  const { notifyLegacy } = useNotifications();
  const [notice, setNotice] = useState<{ text: string; isError?: boolean } | null>(null);

  useEffect(() => {
    if (!notice?.text) return;
    notifyLegacy(notice.text, notice.isError, { category: 'billing', scope: 'admin' });
  }, [notice, notifyLegacy]);

  // Live simulator controls
  const [simCategory, setSimCategory] = useState<FixCategory>('title_meta');
  const [simSeverity, setSimSeverity] = useState<'critical' | 'warning' | 'info'>('critical');
  const [simCount, setSimCount] = useState(5);
  const [simAgency, setSimAgency] = useState(false);
  const [simServer, setSimServer] = useState(false);

  const simResult = useMemo(() => {
    const unit = computePerIssuePricing({
      category: simCategory,
      severity: simSeverity,
      matrix: draft,
      isAgency: false,
      feasibilityMode: simServer ? 'cms_manual' : 'auto_console',
    });
    const batch = applyQuoteDiscounts({
      subtotalUsd: unit.expertUsd * simCount,
      itemsCount: simCount,
      matrix: draft,
      isAgency: simAgency,
    });
    const aiUnit = computePerIssuePricing({
      category: simCategory,
      severity: simSeverity,
      matrix: draft,
      isAgency: simAgency,
      feasibilityMode: simServer ? 'cms_manual' : 'auto_console',
    });
    return {
      unitExpertUsd: unit.expertUsd,
      unitAiCredits: aiUnit.aiCredits,
      totalAiCredits: aiUnit.aiCredits * simCount,
      ...batch,
    };
  }, [draft, simCategory, simSeverity, simCount, simAgency, simServer]);

  const handleSave = async () => {
    setSaving(true);
    setNotice(null);
    try {
      const res = await api.updatePricingMatrix({
        fixCategories: draft.fixCategories,
        severityBonusAi: draft.severityBonusAi,
        severityBonusExpertUsd: draft.severityBonusExpertUsd,
        serverActionSurchargeUsd: draft.serverActionSurchargeUsd,
        batchDiscountThreshold: draft.batchDiscountThreshold,
        batchDiscountPercent: draft.batchDiscountPercent,
        agencyWholesaleDiscountPercent: draft.agencyWholesaleDiscountPercent,
        globalPromoPercent: draft.globalPromoPercent,
        globalPromoLabel: draft.globalPromoLabel,
        actionCosts: draft.actionCosts,
      });
      setDraft(res.pricingMatrix);
      onSaved?.(res.pricingMatrix);
      setNotice({
        text: isFr
          ? 'Matrice tarifaire enregistrée et appliquée en temps réel sur toute la plateforme.'
          : 'Pricing matrix saved and applied live across the platform.',
      });
    } catch (err) {
      setNotice({
        text: err instanceof Error ? err.message : isFr ? 'Échec de sauvegarde.' : 'Save failed.',
        isError: true,
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-5 space-y-5">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-slate-900 dark:text-white flex items-center gap-2">
            <SlidersHorizontal className="w-4 h-4 text-teal-600 dark:text-teal-400" />
            <span>
              {isFr
                ? 'Studio Catalogue & Tarifs Dynamiques (Tout-Prix)'
                : 'Dynamic Catalog & Pricing Studio'}
            </span>
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            {isFr
              ? 'Réglez chaque catégorie de réparation, chaque action IA, les remises Agence/Lot et simulez vos prix en direct.'
              : 'Configure every repair category, AI action credit cost, Agency/Batch discounts, and preview live quotes.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <AdminCurrencySelect
            value={inputCurrency}
            localeCurrency={localeCurrency}
            lang={lang}
            onChange={(next) => {
              currencyManualRef.current = true;
              setInputCurrency(next);
            }}
          />
          <button
            type="button"
            disabled={saving}
            onClick={handleSave}
            className="inline-flex items-center justify-center gap-2 min-h-[38px] px-4 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold disabled:opacity-50"
          >
            <Save className="w-3.5 h-3.5" />
            <span>{saving ? (isFr ? 'Enregistrement…' : 'Saving…') : isFr ? 'Publier tous les tarifs' : 'Publish all prices'}</span>
          </button>
        </div>
      </div>

      {notice && (
        <div
          className={`rounded-xl border px-3.5 py-2.5 text-xs font-medium ${
            notice.isError
              ? 'border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/30 dark:text-rose-200'
              : 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900/60 dark:bg-emerald-950/30 dark:text-emerald-200'
          }`}
        >
          {notice.text}
        </div>
      )}

      {/* Sub-navigation */}
      <div className="flex flex-wrap items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-900 w-fit">
        {([
          ['fixes', isFr ? 'Réparations (8 catégories)' : 'Repairs (8 categories)', Wrench],
          ['actions', isFr ? 'Actions & Micro-crédits' : 'Actions & Micro-credits', Sparkles],
          ['discounts', isFr ? 'Remises, Agence & Promos' : 'Discounts & Promos', Percent],
          ['simulator', isFr ? 'Simulateur en direct' : 'Live Simulator', Calculator],
        ] as const).map(([id, label, Icon]) => (
          <button
            key={id}
            type="button"
            onClick={() => setActiveTab(id)}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
              activeTab === id
                ? 'bg-white dark:bg-[#0F1623] text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <Icon className="w-3.5 h-3.5" />
            <span>{label}</span>
          </button>
        ))}
      </div>

      {/* TAB 1: FIX CATEGORIES MATRIX */}
      {activeTab === 'fixes' && (
        <div className="space-y-4">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="text-slate-500 border-b border-slate-100 dark:border-slate-800">
                <tr>
                  <th className="py-2 pr-3 font-medium">{isFr ? 'Catégorie' : 'Category'}</th>
                  <th className="py-2 px-2 font-medium">{isFr ? 'Base Expert IA (cr.)' : 'AI Base (cr.)'}</th>
                  <th className="py-2 px-2 font-medium">{isFr ? 'Bonus visuel (cr.)' : 'Visual extra (cr.)'}</th>
                  <th className="py-2 px-2 font-medium">
                    {isFr ? `Base Expert Humain (${activeCurMeta.symbol})` : `Human Base (${activeCurMeta.symbol})`}
                  </th>
                  <th className="py-2 px-2 font-medium">{isFr ? 'Aperçu client' : 'Customer preview'}</th>
                  <th className="py-2 pl-2 font-medium text-right">{isFr ? 'Actif' : 'Active'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                {draft.fixCategories.map((cat, idx) => (
                  <tr key={cat.category}>
                    <td className="py-2.5 pr-3">
                      <p className="font-semibold text-slate-900 dark:text-white">
                        {isFr ? cat.labelFr : cat.labelEn}
                      </p>
                      <p className="text-[11px] font-mono text-slate-400">{cat.category}</p>
                    </td>
                    <td className="py-2.5 px-2">
                      <input
                        type="number"
                        min={0}
                        value={cat.aiCreditsBase}
                        onChange={(e) =>
                          setDraft((prev) => ({
                            ...prev,
                            fixCategories: prev.fixCategories.map((c, i) =>
                              i === idx ? { ...c, aiCreditsBase: Number(e.target.value) } : c
                            ),
                          }))
                        }
                        className="w-20 min-h-[34px] rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2 font-mono"
                      />
                    </td>
                    <td className="py-2.5 px-2">
                      <input
                        type="number"
                        min={0}
                        value={cat.aiVisualExtraCredits}
                        onChange={(e) =>
                          setDraft((prev) => ({
                            ...prev,
                            fixCategories: prev.fixCategories.map((c, i) =>
                              i === idx ? { ...c, aiVisualExtraCredits: Number(e.target.value) } : c
                            ),
                          }))
                        }
                        className="w-20 min-h-[34px] rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2 font-mono"
                      />
                    </td>
                    <td className="py-2.5 px-2">
                      <CurrencyAmountInput
                        usdValue={cat.expertUsdBase}
                        currency={inputCurrency}
                        minUsd={0}
                        onChangeUsd={(usd) =>
                          setDraft((prev) => ({
                            ...prev,
                            fixCategories: prev.fixCategories.map((c, i) =>
                              i === idx ? { ...c, expertUsdBase: usd } : c
                            ),
                          }))
                        }
                        className="w-28 min-h-[34px] rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2 font-mono"
                      />
                    </td>
                    <td className="py-2.5 px-2 font-mono text-slate-600 dark:text-slate-300 whitespace-nowrap">
                      <span>{formatMoneyConverted(cat.expertUsdBase, 'USD', inputCurrency, lang)}</span>
                      {inputCurrency !== 'USD' && (
                        <span className="block text-[10px] text-slate-400">≈ ${cat.expertUsdBase} USD</span>
                      )}
                    </td>
                    <td className="py-2.5 pl-2 text-right">
                      <input
                        type="checkbox"
                        checked={cat.enabled}
                        onChange={(e) =>
                          setDraft((prev) => ({
                            ...prev,
                            fixCategories: prev.fixCategories.map((c, i) =>
                              i === idx ? { ...c, enabled: e.target.checked } : c
                            ),
                          }))
                        }
                        className="w-4 h-4 accent-teal-600"
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-3 border-t border-slate-100 dark:border-slate-800 text-xs">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/40 p-3 space-y-2">
              <p className="font-semibold text-slate-800 dark:text-slate-200">
                {isFr ? 'Bonus gravité (Expert IA · crédits)' : 'Severity bonus (AI · credits)'}
              </p>
              <div className="grid grid-cols-3 gap-2">
                {(['critical', 'warning', 'info'] as const).map((sev) => (
                  <label key={sev} className="space-y-1">
                    <span className="text-[10px] uppercase text-slate-500">{sev}</span>
                    <input
                      type="number"
                      min={0}
                      value={draft.severityBonusAi[sev]}
                      onChange={(e) =>
                        setDraft((prev) => ({
                          ...prev,
                          severityBonusAi: { ...prev.severityBonusAi, [sev]: Number(e.target.value) },
                        }))
                      }
                      className="w-full min-h-[34px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 font-mono"
                    />
                  </label>
                ))}
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/40 p-3 space-y-2">
              <p className="font-semibold text-slate-800 dark:text-slate-200">
                {isFr
                  ? `Bonus gravité (Expert Humain · ${activeCurMeta.symbol})`
                  : `Severity bonus (Human · ${activeCurMeta.symbol})`}
              </p>
              <div className="grid grid-cols-3 gap-2">
                {(['critical', 'warning', 'info'] as const).map((sev) => (
                  <label key={sev} className="space-y-1">
                    <span className="text-[10px] uppercase text-slate-500">{sev}</span>
                    <CurrencyAmountInput
                      usdValue={draft.severityBonusExpertUsd[sev]}
                      currency={inputCurrency}
                      minUsd={0}
                      onChangeUsd={(usd) =>
                        setDraft((prev) => ({
                          ...prev,
                          severityBonusExpertUsd: { ...prev.severityBonusExpertUsd, [sev]: usd },
                        }))
                      }
                      className="w-full min-h-[34px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 font-mono"
                    />
                  </label>
                ))}
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/40 p-3 space-y-2">
              <p className="font-semibold text-slate-800 dark:text-slate-200">
                {isFr
                  ? `Supplément accès serveur / CMS (${activeCurMeta.symbol})`
                  : `Server / CMS access surcharge (${activeCurMeta.symbol})`}
              </p>
              <CurrencyAmountInput
                usdValue={draft.serverActionSurchargeUsd}
                currency={inputCurrency}
                minUsd={0}
                onChangeUsd={(usd) =>
                  setDraft((prev) => ({ ...prev, serverActionSurchargeUsd: usd }))
                }
                className="w-full min-h-[34px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 font-mono"
              />
              <p className="text-[10px] text-slate-500">
                {isFr ? 'Ajouté uniquement si une intervention sur le site ou serveur est nécessaire.' : 'Added only when on-site/server access is required.'}
              </p>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: UNIT ACTIONS & MICRO-CREDITS */}
      {activeTab === 'actions' && (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="text-slate-500 border-b border-slate-100 dark:border-slate-800">
              <tr>
                <th className="py-2 pr-3 font-medium">{isFr ? 'Action / Outil' : 'Action / Tool'}</th>
                <th className="py-2 px-2 font-medium">{isFr ? 'Coût (crédits)' : 'Cost (credits)'}</th>
                <th className="py-2 px-2 font-medium">{isFr ? 'Inclus gratuit' : 'Free included'}</th>
                <th className="py-2 pl-2 font-medium text-right">{isFr ? 'Actif' : 'Active'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
              {draft.actionCosts.map((act, idx) => (
                <tr key={act.id}>
                  <td className="py-2.5 pr-3">
                    <p className="font-semibold text-slate-900 dark:text-white">
                      {isFr ? act.labelFr : act.labelEn}
                    </p>
                    <p className="text-[11px] text-slate-500">{act.descriptionFr}</p>
                  </td>
                  <td className="py-2.5 px-2">
                    <input
                      type="number"
                      min={0}
                      disabled={act.freeIncluded}
                      value={act.freeIncluded ? 0 : act.creditsCost}
                      onChange={(e) =>
                        setDraft((prev) => ({
                          ...prev,
                          actionCosts: prev.actionCosts.map((a, i) =>
                            i === idx ? { ...a, creditsCost: Number(e.target.value) } : a
                          ),
                        }))
                      }
                      className="w-24 min-h-[34px] rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2 font-mono disabled:opacity-40"
                    />
                  </td>
                  <td className="py-2.5 px-2">
                    <label className="inline-flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={act.freeIncluded}
                        onChange={(e) =>
                          setDraft((prev) => ({
                            ...prev,
                            actionCosts: prev.actionCosts.map((a, i) =>
                              i === idx ? { ...a, freeIncluded: e.target.checked } : a
                            ),
                          }))
                        }
                        className="w-4 h-4 accent-emerald-600"
                      />
                      <span className="text-[11px] text-slate-600 dark:text-slate-300">
                        {isFr ? 'Gratuit' : 'Free'}
                      </span>
                    </label>
                  </td>
                  <td className="py-2.5 pl-2 text-right">
                    <input
                      type="checkbox"
                      checked={act.enabled}
                      onChange={(e) =>
                        setDraft((prev) => ({
                          ...prev,
                          actionCosts: prev.actionCosts.map((a, i) =>
                            i === idx ? { ...a, enabled: e.target.checked } : a
                          ),
                        }))
                      }
                      className="w-4 h-4 accent-teal-600"
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* TAB 3: DISCOUNTS, AGENCY & PROMO */}
      {activeTab === 'discounts' && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/40 p-4 space-y-3">
            <p className="font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
              <Tag className="w-4 h-4 text-teal-600" />
              <span>{isFr ? 'Remise automatique par lot' : 'Automatic batch discount'}</span>
            </p>
            <label className="block space-y-1">
              <span className="text-slate-500">{isFr ? 'À partir de (nb corrections)' : 'Starting from (fixes)'}</span>
              <input
                type="number"
                min={2}
                max={50}
                value={draft.batchDiscountThreshold}
                onChange={(e) =>
                  setDraft((prev) => ({ ...prev, batchDiscountThreshold: Number(e.target.value) }))
                }
                className="w-full min-h-[36px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 font-mono"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-slate-500">{isFr ? 'Réduction appliquée (%)' : 'Discount (%)'}</span>
              <input
                type="number"
                min={0}
                max={70}
                value={draft.batchDiscountPercent}
                onChange={(e) =>
                  setDraft((prev) => ({ ...prev, batchDiscountPercent: Number(e.target.value) }))
                }
                className="w-full min-h-[36px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 font-mono"
              />
            </label>
          </div>

          <div className="rounded-xl border border-amber-200 dark:border-amber-900/50 bg-amber-50/40 dark:bg-amber-950/15 p-4 space-y-3">
            <p className="font-semibold text-amber-900 dark:text-amber-200">
              {isFr ? 'Remise revendeur Agence' : 'Agency wholesale discount'}
            </p>
            <label className="block space-y-1">
              <span className="text-amber-800/80 dark:text-amber-300/80">
                {isFr ? 'Avantage permanent Agence (%)' : 'Permanent Agency discount (%)'}
              </span>
              <input
                type="number"
                min={0}
                max={70}
                value={draft.agencyWholesaleDiscountPercent}
                onChange={(e) =>
                  setDraft((prev) => ({ ...prev, agencyWholesaleDiscountPercent: Number(e.target.value) }))
                }
                className="w-full min-h-[36px] rounded-lg border border-amber-300 dark:border-amber-800 bg-white dark:bg-slate-950 px-2.5 font-mono"
              />
            </label>
            <p className="text-[11px] text-amber-800/70 dark:text-amber-300/70">
              {isFr
                ? 'S’applique automatiquement sur les devis de réparations et crédits pour les comptes au rôle Agence.'
                : 'Applies automatically on repair quotes and AI credits for Agency role accounts.'}
            </p>
          </div>

          <div className="rounded-xl border border-indigo-200 dark:border-indigo-900/50 bg-indigo-50/40 dark:bg-indigo-950/15 p-4 space-y-3">
            <p className="font-semibold text-indigo-900 dark:text-indigo-200">
              {isFr ? 'Campagne promotionnelle globale' : 'Global promotion'}
            </p>
            <label className="block space-y-1">
              <span className="text-indigo-800/80 dark:text-indigo-300/80">{isFr ? 'Remise globale (%)' : 'Global promo (%)'}</span>
              <input
                type="number"
                min={0}
                max={70}
                value={draft.globalPromoPercent}
                onChange={(e) =>
                  setDraft((prev) => ({ ...prev, globalPromoPercent: Number(e.target.value) }))
                }
                className="w-full min-h-[36px] rounded-lg border border-indigo-300 dark:border-indigo-800 bg-white dark:bg-slate-950 px-2.5 font-mono"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-indigo-800/80 dark:text-indigo-300/80">{isFr ? 'Libellé promo (optionnel)' : 'Promo label (optional)'}</span>
              <input
                value={draft.globalPromoLabel}
                onChange={(e) => setDraft((prev) => ({ ...prev, globalPromoLabel: e.target.value }))}
                placeholder="Ex. Offre Lancement"
                className="w-full min-h-[36px] rounded-lg border border-indigo-300 dark:border-indigo-800 bg-white dark:bg-slate-950 px-2.5"
              />
            </label>
          </div>
        </div>
      )}

      {/* TAB 4: LIVE SIMULATOR */}
      {activeTab === 'simulator' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 text-xs">
          <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-3 p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/40">
            <label className="space-y-1">
              <span className="text-slate-500">{isFr ? 'Catégorie simulée' : 'Category'}</span>
              <select
                value={simCategory}
                onChange={(e) => setSimCategory(e.target.value as FixCategory)}
                className="w-full min-h-[38px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5"
              >
                {draft.fixCategories.map((c) => (
                  <option key={c.category} value={c.category}>
                    {isFr ? c.labelFr : c.labelEn}
                  </option>
                ))}
              </select>
            </label>
            <label className="space-y-1">
              <span className="text-slate-500">{isFr ? 'Gravité' : 'Severity'}</span>
              <select
                value={simSeverity}
                onChange={(e) => setSimSeverity(e.target.value as 'critical' | 'warning' | 'info')}
                className="w-full min-h-[38px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5"
              >
                <option value="critical">Critique</option>
                <option value="warning">Avertissement</option>
                <option value="info">Info</option>
              </select>
            </label>
            <label className="space-y-1">
              <span className="text-slate-500">{isFr ? 'Nombre de corrections' : 'Number of fixes'}</span>
              <input
                type="number"
                min={1}
                max={30}
                value={simCount}
                onChange={(e) => setSimCount(Math.max(1, Number(e.target.value)))}
                className="w-full min-h-[38px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 font-mono"
              />
            </label>
            <div className="flex flex-col justify-end gap-2">
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={simAgency}
                  onChange={(e) => setSimAgency(e.target.checked)}
                  className="w-4 h-4 accent-amber-600"
                />
                <span>{isFr ? 'Profil client : Agence' : 'Client profile: Agency'}</span>
              </label>
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={simServer}
                  onChange={(e) => setSimServer(e.target.checked)}
                  className="w-4 h-4 accent-teal-600"
                />
                <span>{isFr ? 'Action serveur / CMS incluse' : 'Includes server / CMS edit'}</span>
              </label>
            </div>
          </div>

          <div className="lg:col-span-5 rounded-xl border border-teal-200 dark:border-teal-900/60 bg-teal-50/50 dark:bg-teal-950/20 p-4 space-y-2.5">
            <p className="text-[11px] font-bold uppercase tracking-wider text-teal-700 dark:text-teal-300">
              {isFr ? 'Aperçu instantané du devis client' : 'Live customer quote preview'}
            </p>
            <div className="flex items-baseline justify-between">
              <span className="text-slate-600 dark:text-slate-300">{isFr ? 'Total Expert IA' : 'AI Expert Total'}</span>
              <span className="font-mono text-lg font-bold text-slate-900 dark:text-white">
                {simResult.totalAiCredits} cr.
              </span>
            </div>
            <div className="flex items-baseline justify-between">
              <span className="text-slate-600 dark:text-slate-300">{isFr ? 'Sous-total Expert Humain' : 'Human Subtotal'}</span>
              <span className="font-mono text-slate-600 dark:text-slate-300">
                {formatMoneyConverted(simResult.subtotalUsd, 'USD', inputCurrency, lang)}
              </span>
            </div>
            <div className="flex items-baseline justify-between">
              <span className="text-slate-600 dark:text-slate-300">{isFr ? 'Remise cumulée' : 'Applied discount'}</span>
              <span className="font-mono font-semibold text-emerald-700 dark:text-emerald-400">
                -{simResult.totalDiscountPct}%
              </span>
            </div>
            <div className="pt-2 border-t border-teal-200/70 dark:border-teal-800/70 flex items-baseline justify-between">
              <span className="font-semibold text-slate-900 dark:text-white">{isFr ? 'Prix final caisse' : 'Final checkout price'}</span>
              <span className="font-mono text-xl font-bold text-teal-700 dark:text-teal-300">
                {formatMoneyConverted(simResult.finalUsd, 'USD', inputCurrency, lang)}
              </span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
