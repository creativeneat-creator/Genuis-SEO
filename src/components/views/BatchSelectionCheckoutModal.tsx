import React, { useEffect, useMemo, useState } from 'react';
import {
  Bot,
  Check,
  Lock,
  Sparkles,
  UserCheck,
  X,
} from 'lucide-react';
import type {
  ExpertMissionRecord,
  ExpertMissionScope,
  FixItemRecord,
  Lang,
  SiteRecord,
} from '../../../shared/types';
import {
  classifyFixRouting,
  computePerIssuePricing,
  type VaultChannelId,
} from '../../../shared/fixModeration';
import { formatMoneyConverted } from '../../../shared/worldData';
import { useLocale } from '../../lib/locale';
import { api } from '../../lib/api';

const CHANNEL_INFO: Record<VaultChannelId, { fr: string; en: string; urlPlaceholder: string }> = {
  wp_admin: {
    fr: 'WordPress Admin (compte temporaire)',
    en: 'WordPress Admin (temporary user)',
    urlPlaceholder: 'https://votresite.com/wp-admin',
  },
  cms_admin: {
    fr: 'Back-office CMS (Shopify / Webflow / Wix)',
    en: 'CMS Admin (Shopify / Webflow / Wix)',
    urlPlaceholder: 'https://admin.shopify.com/...',
  },
  cloudflare_dns: {
    fr: 'Cloudflare / CDN / DNS',
    en: 'Cloudflare / CDN / DNS',
    urlPlaceholder: 'https://dash.cloudflare.com',
  },
  hosting_sftp: {
    fr: 'Hébergeur / cPanel / SFTP (.htaccess / serveur)',
    en: 'Hosting / cPanel / SFTP (.htaccess / server)',
    urlPlaceholder: 'https://panel.hebergeur.com:2083',
  },
};

interface BatchSelectionCheckoutModalProps {
  open: boolean;
  mode: 'ai' | 'human';
  items: FixItemRecord[];
  initialSelectedIds: string[];
  site?: SiteRecord;
  lang: Lang;
  studioAvailable: boolean;
  hasLiveConnector?: boolean;
  creditsBalance: number;
  onClose: () => void;
  onCompletedAi?: (processedCount: number, creditsCharged: number) => Promise<void> | void;
  onCompletedHuman?: (mission: ExpertMissionRecord) => Promise<void> | void;
  onOpenFeexPay?: (opts: {
    kind: 'expert_mission' | 'credits_pack' | 'service_purchase';
    mission?: { id: string; title: string; priceUsd: number };
    creditsAmount?: number;
  }) => void;
}

export const BatchSelectionCheckoutModal: React.FC<BatchSelectionCheckoutModalProps> = ({
  open,
  mode: initialMode,
  items,
  initialSelectedIds,
  site,
  lang,
  studioAvailable,
  hasLiveConnector = false,
  creditsBalance,
  onClose,
  onCompletedAi,
  onCompletedHuman,
  onOpenFeexPay,
}) => {
  const { currency: localeCurrency } = useLocale();
  const fr = lang !== 'en';

  const [mode, setMode] = useState<'ai' | 'human'>(initialMode);
  const [checkedIds, setCheckedIds] = useState<string[]>(initialSelectedIds);
  const [busy, setBusy] = useState(false);
  const [errMsg, setErrMsg] = useState<string | null>(null);

  // Vault state (only when mode === 'human')
  const [selectedChannels, setSelectedChannels] = useState<VaultChannelId[]>([]);
  const [loginUrl, setLoginUrl] = useState('');
  const [username, setUsername] = useState('');
  const [secret, setSecret] = useState('');
  const [note, setNote] = useState('');
  const [tempConfirmed, setTempConfirmed] = useState(true);

  const actionableItems = useMemo(
    () => items.filter((i) => i.status !== 'applied'),
    [items]
  );

  useEffect(() => {
    if (!open) return;
    setMode(initialMode);
    setErrMsg(null);
    const valid = initialSelectedIds.filter((id) => actionableItems.some((i) => i.id === id));
    setCheckedIds(valid.length > 0 ? valid : actionableItems.slice(0, 5).map((i) => i.id));
    setUsername('');
    setSecret('');
    setNote('');
  }, [open, initialMode, initialSelectedIds.join(','), actionableItems.length]);

  const checkedItems = useMemo(
    () => actionableItems.filter((i) => checkedIds.includes(i.id)),
    [actionableItems, checkedIds]
  );

  // Automatically determine required vault channels from currently checked fixes!
  const autoRequiredChannels = useMemo(() => {
    const set = new Set<VaultChannelId>();
    for (const it of checkedItems) {
      const routing = classifyFixRouting({
        category: it.category,
        title: it.title,
        fieldLabel: it.fieldLabel,
        hasLiveConnector,
      });
      for (const ch of routing.requiredVaultChannels) set.add(ch);
    }
    return set.size > 0 ? Array.from(set) : (['wp_admin'] as VaultChannelId[]);
  }, [checkedItems, hasLiveConnector]);

  useEffect(() => {
    if (!open) return;
    setSelectedChannels(autoRequiredChannels);
    setLoginUrl(
      autoRequiredChannels.includes('wp_admin') && site?.siteUrl
        ? `${site.siteUrl.replace(/\/+$/, '')}/wp-admin`
        : site?.siteUrl || ''
    );
  }, [open, autoRequiredChannels.join(','), site?.siteUrl]);

  const totals = useMemo(() => {
    let aiCredits = 0;
    let expertUsd = 0;
    let criticalCount = 0;
    for (const it of checkedItems) {
      const p = computePerIssuePricing({ category: it.category, severity: it.severity, title: it.title });
      aiCredits += it.aiCreditsCost ?? p.aiCredits;
      expertUsd += it.expertPriceUsd ?? p.expertUsd;
      if (it.severity === 'critical') criticalCount += 1;
    }
    return {
      count: checkedItems.length,
      aiCredits,
      expertUsd: checkedItems.length > 0 ? Math.max(29, expertUsd) : 0,
      criticalCount,
    };
  }, [checkedItems]);

  if (!open) return null;

  const inferScope = (): ExpertMissionScope => {
    const cats = new Set(checkedItems.map((i) => i.category));
    if (cats.has('crawl_redirects') || cats.has('security_headers') || cats.has('core_web_vitals')) {
      return checkedItems.length >= 6 ? 'full_audit_remediation' : 'technical_urgency';
    }
    return checkedItems.length >= 6 ? 'full_audit_remediation' : 'editorial_refonte';
  };

  const handleConfirmAi = async () => {
    if (!site?.id || checkedIds.length === 0) return;
    if (!studioAvailable) {
      setErrMsg(
        fr
          ? 'L’Expert IA génératif n’est pas encore activé sur ce serveur. Aucun crédit débité — vous pouvez basculer sur « Expert Humain » ci-dessus.'
          : 'Generative AI Expert is disabled on this environment. Switch to Human Expert above.'
      );
      return;
    }
    if (creditsBalance < totals.aiCredits) {
      setErrMsg(
        fr
          ? `Solde insuffisant (${creditsBalance} cr. disponibles sur ${totals.aiCredits} cr. nécessaires).`
          : `Insufficient credits (${creditsBalance} available of ${totals.aiCredits} needed).`
      );
      return;
    }
    setBusy(true);
    setErrMsg(null);
    try {
      const res = await api.batchGenerateAiFixes({
        siteId: site.id,
        itemIds: checkedIds,
        lang,
      });
      await onCompletedAi?.(res.processedCount, res.creditsCharged);
      onClose();
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : 'Erreur Expert IA');
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmHumanCheckout = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!site?.id || checkedIds.length === 0) return;
    setBusy(true);
    setErrMsg(null);
    try {
      const res = await api.createExpertMission({
        siteId: site.id,
        scope: inferScope(),
        fixIds: checkedIds,
        issueIds: checkedItems.map((i) => i.issueId).filter((x): x is string => Boolean(x)),
        note: note.trim() || undefined,
        accessVault: {
          channels: selectedChannels,
          loginUrl: loginUrl.trim() || undefined,
          username: username.trim() || undefined,
          secret: secret.trim() || undefined,
          extraNotes: note.trim() || undefined,
          tempAccountConfirmed: tempConfirmed,
        },
      });
      await onCompletedHuman?.(res.mission);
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
      onClose();
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : 'Erreur commande Expert');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-sm p-3 sm:p-5 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label={fr ? 'Devis & sélection des corrections' : 'Fix selection & checkout'}
    >
      <div className="w-full max-w-4xl rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] shadow-2xl overflow-hidden my-auto max-h-[92vh] flex flex-col">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-start justify-between gap-4 shrink-0">
          <div>
            <h2 className="text-base sm:text-lg font-semibold text-slate-900 dark:text-white">
              {fr ? 'Panier des corrections — Coût détaillé en direct' : 'Selected Fixes — Live Itemized Pricing'}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {fr
                ? 'Cochez ou décochez chaque anomalie pour ajuster instantanément votre coût final avant lancement ou passage en caisse.'
                : 'Check or uncheck any issue to update your live final cost before execution or checkout.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-slate-900 dark:hover:text-white"
            aria-label={fr ? 'Fermer' : 'Close'}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Mode Switcher */}
        <div className="px-5 py-3 bg-slate-50 dark:bg-slate-900/60 border-b border-slate-200 dark:border-slate-800 grid grid-cols-2 gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => setMode('ai')}
            className={`p-3 rounded-xl border text-left transition-all flex items-center justify-between gap-3 ${
              mode === 'ai'
                ? 'border-teal-600 bg-teal-500/10 text-slate-900 dark:text-white'
                : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] text-slate-600 dark:text-slate-300'
            }`}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <Bot className="w-4 h-4 text-teal-600 dark:text-teal-400 shrink-0" />
              <div className="min-w-0">
                <p className="text-xs font-semibold">{fr ? 'Confier à l’Expert IA' : 'Send to AI Expert'}</p>
                <p className="text-[11px] text-slate-500 truncate">{fr ? 'Variantes optimisées en crédits' : 'AI variants in credits'}</p>
              </div>
            </div>
            <span className="font-mono text-xs font-bold tabular-nums shrink-0">{totals.aiCredits} cr.</span>
          </button>

          <button
            type="button"
            onClick={() => setMode('human')}
            className={`p-3 rounded-xl border text-left transition-all flex items-center justify-between gap-3 ${
              mode === 'human'
                ? 'border-indigo-500 bg-indigo-500/10 text-slate-900 dark:text-white'
                : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] text-slate-600 dark:text-slate-300'
            }`}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <UserCheck className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
              <div className="min-w-0">
                <p className="text-xs font-semibold">{fr ? 'Confier à un Expert humain' : 'Hire Human Expert'}</p>
                <p className="text-[11px] text-slate-500 truncate">{fr ? 'Fait sur votre site + chat live' : 'Done on your site + live chat'}</p>
              </div>
            </div>
            <span className="font-mono text-xs font-bold tabular-nums shrink-0">
              {formatMoneyConverted(totals.expertUsd, 'USD', localeCurrency, lang)}
            </span>
          </button>
        </div>

        {/* Body */}
        <div className="p-5 space-y-5 overflow-y-auto gseo-scroll flex-1">
          {errMsg && (
            <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs text-rose-800 dark:text-rose-300 flex flex-wrap items-center justify-between gap-2">
              <span>{errMsg}</span>
              {mode === 'ai' && creditsBalance < totals.aiCredits && onOpenFeexPay && (
                <button
                  type="button"
                  onClick={() => onOpenFeexPay({ kind: 'credits_pack', creditsAmount: 500 })}
                  className="px-3 py-1 rounded-lg bg-teal-600 text-white font-semibold"
                >
                  {fr ? 'Recharger des crédits' : 'Top up credits'}
                </button>
              )}
            </div>
          )}

          {/* Select all / None bar */}
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-slate-900 dark:text-white">
              {checkedIds.length} / {actionableItems.length} {fr ? 'corrections cochées' : 'fixes checked'}
            </span>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setCheckedIds(actionableItems.map((i) => i.id))}
                className="text-teal-700 dark:text-teal-400 font-medium hover:underline"
              >
                {fr ? 'Tout cocher' : 'Select all'}
              </button>
              <button
                type="button"
                onClick={() => setCheckedIds([])}
                className="text-slate-500 hover:underline"
              >
                {fr ? 'Tout décocher' : 'Clear'}
              </button>
            </div>
          </div>

          {/* Checklist with per-fix costs */}
          <div className="divide-y divide-slate-100 dark:divide-slate-800 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden">
            {actionableItems.map((item) => {
              const checked = checkedIds.includes(item.id);
              const pricing = computePerIssuePricing({
                category: item.category,
                severity: item.severity,
                title: item.title,
              });
              const unitAi = item.aiCreditsCost ?? pricing.aiCredits;
              const unitUsd = item.expertPriceUsd ?? pricing.expertUsd;
              const routing = classifyFixRouting({
                category: item.category,
                title: item.title,
                fieldLabel: item.fieldLabel,
                hasLiveConnector,
              });
              return (
                <label
                  key={item.id}
                  className={`flex items-start justify-between gap-3 p-3.5 cursor-pointer transition-colors ${
                    checked ? 'bg-teal-500/[0.04]' : 'bg-white dark:bg-[#0F1623] opacity-75'
                  }`}
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={(e) =>
                        setCheckedIds((prev) =>
                          e.target.checked ? [...prev, item.id] : prev.filter((id) => id !== item.id)
                        )
                      }
                      className="mt-1 h-4 w-4 rounded border-slate-300 text-teal-600 shrink-0"
                    />
                    <div className="min-w-0 space-y-0.5">
                      <p className="text-xs sm:text-sm font-medium text-slate-900 dark:text-white leading-snug">
                        {item.title}
                      </p>
                      <p className="text-[11px] text-slate-500 flex flex-wrap items-center gap-x-2">
                        <span className={item.severity === 'critical' ? 'text-rose-600 font-medium' : 'text-amber-600 font-medium'}>
                          {item.severity === 'critical' ? (fr ? 'Critique' : 'Critical') : item.severity === 'warning' ? (fr ? 'Avertissement' : 'Warning') : 'Info'}
                        </span>
                        <span>·</span>
                        <span>{fr ? routing.badgeLabelFr : routing.badgeLabelEn}</span>
                        <span>·</span>
                        <span className="font-mono truncate max-w-[200px]">{item.targetUrl}</span>
                      </p>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="font-mono text-xs sm:text-sm font-bold tabular-nums text-slate-900 dark:text-white">
                      {mode === 'ai'
                        ? `${unitAi} cr.`
                        : formatMoneyConverted(unitUsd, 'USD', localeCurrency, lang)}
                    </p>
                    <p className="text-[10px] font-mono text-emerald-700 dark:text-emerald-400">
                      +{item.estimatedScoreGainPts} pts
                    </p>
                  </div>
                </label>
              );
            })}
          </div>

          {/* Dynamic Contextual Access Vault when Human Expert selected */}
          {mode === 'human' && checkedIds.length > 0 && (
            <form id="batch-human-form" onSubmit={handleConfirmHumanCheckout} className="rounded-2xl border border-indigo-500/30 bg-indigo-500/[0.03] p-4 space-y-3.5">
              <div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                  <Lock className="w-4 h-4 text-teal-600 dark:text-teal-400" />
                  <span>
                    {fr
                      ? 'Accès requis automatiquement détectés pour votre sélection'
                      : 'Auto-detected site access required for your selection'}
                  </span>
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  {fr
                    ? 'Seuls les accès strictement nécessaires aux anomalies cochées sont demandés (chiffrés AES-256 côté serveur).'
                    : 'Only accesses strictly needed by your checked fixes are requested (server-side AES-256 encrypted).'}
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {(Object.keys(CHANNEL_INFO) as VaultChannelId[]).map((ch) => {
                  const needed = autoRequiredChannels.includes(ch);
                  const checked = selectedChannels.includes(ch);
                  return (
                    <label
                      key={ch}
                      className={`flex items-center gap-2 p-2.5 rounded-xl border text-xs cursor-pointer ${
                        checked
                          ? 'border-indigo-500 bg-white dark:bg-[#0F1623] text-slate-900 dark:text-white'
                          : 'border-slate-200 dark:border-slate-800 text-slate-500'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={(e) =>
                          setSelectedChannels((prev) =>
                            e.target.checked ? [...prev, ch] : prev.filter((x) => x !== ch)
                          )
                        }
                        className="h-4 w-4 rounded border-slate-300 text-indigo-600"
                      />
                      <span className="flex-1 truncate">{fr ? CHANNEL_INFO[ch].fr : CHANNEL_INFO[ch].en}</span>
                      {needed && (
                        <span className="text-[10px] font-semibold text-teal-700 dark:text-teal-400 shrink-0">
                          {fr ? 'Requis' : 'Needed'}
                        </span>
                      )}
                    </label>
                  );
                })}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
                <input
                  type="text"
                  value={loginUrl}
                  onChange={(e) => setLoginUrl(e.target.value)}
                  placeholder={CHANNEL_INFO[selectedChannels[0] || 'wp_admin'].urlPlaceholder}
                  className="min-h-[38px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
                />
                <input
                  type="text"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder={fr ? 'Identifiant / Email temporaire' : 'Temporary username / email'}
                  className="min-h-[38px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
                />
                <input
                  type="password"
                  value={secret}
                  onChange={(e) => setSecret(e.target.value)}
                  placeholder={fr ? 'Mot de passe ou jeton temporaire' : 'Temporary password / token'}
                  className="min-h-[38px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
                />
              </div>

              <textarea
                rows={2}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder={fr ? 'Consignes métier ou créneaux préférés pour l’intervention…' : 'Business constraints or preferred rollout window…'}
                className="w-full p-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white"
              />

              <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={tempConfirmed}
                  onChange={(e) => setTempConfirmed(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-indigo-600"
                />
                <span>
                  {fr
                    ? 'Accès dédié révocable automatiquement purgé dès validation J+30.'
                    : 'Dedicated revocable access auto-purged upon delivery.'}
                </span>
              </label>
            </form>
          )}
        </div>

        {/* Sticky Live Cost Checkout Footer */}
        <div className="px-5 py-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/70 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shrink-0">
          <div>
            <p className="text-xs text-slate-500">
              {totals.count} {fr ? 'correction(s) retenue(s)' : 'selected fix(es)'}
              {mode === 'ai' ? ` · ${fr ? 'Votre solde' : 'Your balance'} : ${creditsBalance} cr.` : ''}
            </p>
            <p className="text-base sm:text-lg font-bold font-mono tabular-nums text-slate-900 dark:text-white">
              {fr ? 'Total final :' : 'Final total:'}{' '}
              {mode === 'ai'
                ? `${totals.aiCredits} ${fr ? 'crédits IA' : 'AI credits'}`
                : formatMoneyConverted(totals.expertUsd, 'USD', localeCurrency, lang)}
            </p>
          </div>

          {mode === 'ai' ? (
            <button
              type="button"
              disabled={busy || totals.count === 0}
              onClick={handleConfirmAi}
              className="inline-flex items-center justify-center gap-2 min-h-[42px] px-5 rounded-xl bg-teal-600 hover:bg-teal-700 disabled:opacity-50 text-white text-xs sm:text-sm font-semibold"
            >
              <Sparkles className="w-4 h-4" />
              <span>
                {busy
                  ? fr ? 'Traitement IA…' : 'Running AI…'
                  : `${fr ? 'Lancer l’Expert IA' : 'Run AI Expert'} (${totals.aiCredits} cr.)`}
              </span>
            </button>
          ) : (
            <button
              type="submit"
              form="batch-human-form"
              disabled={busy || totals.count === 0}
              className="inline-flex items-center justify-center gap-2 min-h-[42px] px-5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs sm:text-sm font-semibold"
            >
              <Check className="w-4 h-4" />
              <span>
                {busy
                  ? fr ? 'Préparation caisse…' : 'Preparing checkout…'
                  : `${fr ? 'Passer à la caisse' : 'Proceed to checkout'} (${formatMoneyConverted(totals.expertUsd, 'USD', localeCurrency, lang)})`}
              </span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
