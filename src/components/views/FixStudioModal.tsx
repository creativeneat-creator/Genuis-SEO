import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Bot,
  Check,
  CheckCircle2,
  ClipboardCopy,
  ExternalLink,
  Globe,
  Laptop,
  Lock,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  Sparkles,
  UserCheck,
  Wrench,
  X,
} from 'lucide-react';
import type { FixItemRecord, Lang, SiteRecord } from '../../../shared/types';
import {
  applyQuickModerationImprovement,
  classifyFixRouting,
  computePerIssuePricing,
  evaluateFixLiveModeration,
  type VaultChannelId,
} from '../../../shared/fixModeration';
import { formatMoneyConverted } from '../../../shared/worldData';
import { useLocale } from '../../lib/locale';
import { api } from '../../lib/api';

export type FixStudioMode = 'simple' | 'manual' | 'ai_expert' | 'human_expert';

const VAULT_CHANNEL_LABELS: Record<VaultChannelId, { fr: string; en: string; placeholderUrl: string }> = {
  wp_admin: {
    fr: 'WordPress Admin (compte temporaire Éditeur/Admin)',
    en: 'WordPress Admin (temporary Editor/Admin user)',
    placeholderUrl: 'https://votresite.com/wp-admin',
  },
  cms_admin: {
    fr: 'Accès CMS (Shopify / Webflow / Wix / Back-office)',
    en: 'CMS Access (Shopify / Webflow / Wix / Back-office)',
    placeholderUrl: 'https://admin.shopify.com/...',
  },
  cloudflare_dns: {
    fr: 'Cloudflare / CDN / DNS (en-têtes & redirections)',
    en: 'Cloudflare / CDN / DNS (headers & redirects)',
    placeholderUrl: 'https://dash.cloudflare.com',
  },
  hosting_sftp: {
    fr: 'Hébergeur / cPanel / SFTP (.htaccess / Nginx / serveur)',
    en: 'Hosting / cPanel / SFTP (.htaccess / Nginx / server)',
    placeholderUrl: 'https://panel.hebergeur.com:2083',
  },
};

interface FixStudioModalProps {
  open: boolean;
  item: FixItemRecord | null;
  site?: SiteRecord;
  lang: Lang;
  initialMode?: FixStudioMode;
  studioAvailable: boolean;
  hasLiveConnector?: boolean;
  creditsBalance: number;
  keywords?: string[];
  onClose: () => void;
  onUpdated: (updatedItem?: FixItemRecord) => Promise<void> | void;
  onMissionCreated?: (mission: { id: string; scopeLabel: string; siteName: string; quotedPriceUsd: number }) => void;
  onOpenFeexPay?: (opts: {
    kind: 'expert_mission' | 'credits_pack' | 'service_purchase';
    mission?: { id: string; title: string; priceUsd: number };
    creditsAmount?: number;
  }) => void;
}

export const FixStudioModal: React.FC<FixStudioModalProps> = ({
  open,
  item,
  site,
  lang,
  initialMode = 'simple',
  studioAvailable,
  hasLiveConnector = false,
  creditsBalance,
  keywords = [],
  onClose,
  onUpdated,
  onMissionCreated,
  onOpenFeexPay,
}) => {
  const { currency: localeCurrency } = useLocale();
  const fr = lang !== 'en';

  const [mode, setMode] = useState<FixStudioMode>(initialMode);
  const [draftAfter, setDraftAfter] = useState('');
  const [serpDevice, setSerpDevice] = useState<'desktop' | 'mobile'>('desktop');
  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ type: 'ok' | 'warn' | 'err'; text: string } | null>(null);
  const [copied, setCopied] = useState(false);

  // Human Expert Vault fields inside Mode 4
  const [selectedChannels, setSelectedChannels] = useState<VaultChannelId[]>([]);
  const [loginUrl, setLoginUrl] = useState('');
  const [vaultUser, setVaultUser] = useState('');
  const [vaultSecret, setVaultSecret] = useState('');
  const [vaultNote, setVaultNote] = useState('');
  const [tempConfirmed, setTempConfirmed] = useState(true);

  const routing = useMemo(() => {
    if (!item) return null;
    return classifyFixRouting({
      category: item.category,
      title: item.title,
      fieldLabel: item.fieldLabel,
      hasLiveConnector,
    });
  }, [item, hasLiveConnector]);

  const pricing = useMemo(() => {
    if (!item) return { aiCredits: 12, aiVisualCredits: 22, expertUsd: 29 };
    return {
      aiCredits: item.aiCreditsCost ?? computePerIssuePricing({ category: item.category, severity: item.severity, title: item.title }).aiCredits,
      aiVisualCredits: (item.aiCreditsCost ?? 12) + 10,
      expertUsd: item.expertPriceUsd ?? computePerIssuePricing({ category: item.category, severity: item.severity, title: item.title }).expertUsd,
    };
  }, [item]);

  useEffect(() => {
    if (!open || !item) return;
    setMode(initialMode);
    setDraftAfter(item.afterValue || '');
    setNotice(null);
    setCopied(false);
    const defaultChannels = routing?.requiredVaultChannels || ['wp_admin'];
    setSelectedChannels(defaultChannels);
    setLoginUrl(
      defaultChannels.includes('wp_admin') && site?.siteUrl
        ? `${site.siteUrl.replace(/\/+$/, '')}/wp-admin`
        : site?.siteUrl || ''
    );
    setVaultUser('');
    setVaultSecret('');
    setVaultNote('');
  }, [open, item?.id, initialMode, routing?.requiredVaultChannels?.join(','), site?.siteUrl]);

  const moderation = useMemo(() => {
    if (!item) return null;
    return evaluateFixLiveModeration({
      category: item.category,
      fieldLabel: item.fieldLabel,
      beforeValue: item.beforeValue,
      afterValue: draftAfter,
      keywords,
      siteDomain: site?.normalizedDomain,
      lang,
    });
  }, [item, draftAfter, keywords, site?.normalizedDomain, lang]);

  if (!open || !item || !routing || !moderation) return null;

  const statusBadge =
    moderation.googleStatus === 'compliant'
      ? {
          cls: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300',
          label: fr ? 'Conforme Google' : 'Google Compliant',
        }
      : moderation.googleStatus === 'needs_work'
        ? {
            cls: 'border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300',
            label: fr ? 'À optimiser' : 'Needs optimization',
          }
        : {
            cls: 'border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300',
            label: fr ? 'Bloqué par modération' : 'Blocked by moderation',
          };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(draftAfter);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setNotice({ type: 'warn', text: fr ? 'Copie manuelle requise.' : 'Manual copy required.' });
    }
  };

  const handleApply = async () => {
    if (!moderation.canApply) {
      setNotice({
        type: 'err',
        text: fr
          ? 'Corrigez d’abord l’alerte bloquante signalée par la modération Google.'
          : 'Resolve the blocking moderation error before applying.',
      });
      return;
    }
    setBusy('apply');
    setNotice(null);
    try {
      const res = await api.applyFixItem(item.id, draftAfter, lang);
      setNotice({
        type: 'ok',
        text: routing.consolePushSupported
          ? fr
            ? 'Correctif appliqué avec point de restauration ! Utilisez « Revérifier en direct » après synchronisation sur votre site.'
            : 'Fix applied with rollback snapshot! Run "Verify Live" once synced to your site.'
          : fr
            ? 'Correctif validé et enregistré avec point de restauration. Collez le bloc sur votre site puis cliquez sur « Revérifier en direct ».'
            : 'Fix validated & snapshot saved. Paste the snippet on your site then click "Verify Live".',
      });
      await onUpdated(res.item);
    } catch (err) {
      setNotice({ type: 'err', text: err instanceof Error ? err.message : 'Erreur' });
    } finally {
      setBusy(null);
    }
  };

  const handleRollback = async () => {
    setBusy('rollback');
    setNotice(null);
    try {
      const res = await api.rollbackFixItem(item.id);
      setDraftAfter(res.item.afterValue);
      setNotice({ type: 'warn', text: fr ? 'Retour arrière effectué vers la version précédente.' : 'Rolled back to previous state.' });
      await onUpdated(res.item);
    } catch (err) {
      setNotice({ type: 'err', text: err instanceof Error ? err.message : 'Erreur' });
    } finally {
      setBusy(null);
    }
  };

  const handleVerifyLive = async () => {
    setBusy('verify');
    setNotice(null);
    try {
      const res = await api.verifyFixLive(item.id, lang);
      setNotice({
        type: res.verification.status === 'verified_live' ? 'ok' : 'warn',
        text: res.verification.detail,
      });
      await onUpdated(res.item);
    } catch (err) {
      setNotice({ type: 'err', text: err instanceof Error ? err.message : 'Verification error' });
    } finally {
      setBusy(null);
    }
  };

  const handleGenerateAiVariants = async (includeVisual: boolean) => {
    if (!studioAvailable) {
      setNotice({
        type: 'warn',
        text: fr
          ? 'Le moteur IA avancé n’est pas activé sur ce serveur — utilisez les boutons d’amélioration instantanée (0 crédit) ou l’Expert humain.'
          : 'AI generator is disabled on this environment — use 1-click refinements (0 credits) or Human Expert.',
      });
      return;
    }
    const cost = includeVisual ? pricing.aiVisualCredits : pricing.aiCredits;
    if (creditsBalance < cost) {
      setNotice({
        type: 'warn',
        text: fr
          ? `Il faut ${cost} crédits (solde actuel : ${creditsBalance}).`
          : `${cost} credits needed (balance: ${creditsBalance}).`,
      });
      return;
    }
    setBusy('ai');
    setNotice(null);
    try {
      const res = await api.generateStudioFix({ itemId: item.id, includeVisual, lang });
      setDraftAfter(res.item.afterValue);
      setNotice({
        type: 'ok',
        text: fr
          ? `3 variantes Expert IA générées (${res.creditsCharged} crédits). Nouveau solde : ${res.creditsBalance}.`
          : `3 AI Expert variants generated (${res.creditsCharged} credits). Balance: ${res.creditsBalance}.`,
      });
      await onUpdated(res.item);
    } catch (err) {
      setNotice({ type: 'err', text: err instanceof Error ? err.message : 'AI error' });
    } finally {
      setBusy(null);
    }
  };

  const handleSelectVariant = async (variantId: string) => {
    setBusy('variant');
    try {
      const res = await api.selectFixVariant(item.id, variantId);
      setDraftAfter(res.item.afterValue);
      await onUpdated(res.item);
    } catch (err) {
      setNotice({ type: 'err', text: err instanceof Error ? err.message : 'Error' });
    } finally {
      setBusy(null);
    }
  };

  const handleSubmitHumanExpert = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!site?.id) return;
    setBusy('expert');
    setNotice(null);
    try {
      const res = await api.createExpertMission({
        siteId: site.id,
        scope: item.category === 'core_web_vitals' || item.category === 'crawl_redirects' ? 'technical_urgency' : 'editorial_refonte',
        fixIds: [item.id],
        issueIds: item.issueId ? [item.issueId] : [],
        note: `${item.title} (${item.targetUrl})${vaultNote.trim() ? `\n${vaultNote.trim()}` : ''}`,
        accessVault: {
          channels: selectedChannels,
          loginUrl: loginUrl.trim() || undefined,
          username: vaultUser.trim() || undefined,
          secret: vaultSecret.trim() || undefined,
          extraNotes: vaultNote.trim() || undefined,
          tempAccountConfirmed: tempConfirmed,
        },
      });
      await onUpdated();
      onMissionCreated?.(res.mission);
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
      setNotice({ type: 'err', text: err instanceof Error ? err.message : 'Erreur mission' });
    } finally {
      setBusy(null);
    }
  };

  const serpPreviewUrl = item.targetUrl || `https://${site?.normalizedDomain || 'votre-site.com'}/`;
  const serpPreviewTitle =
    moderation.extractedTitle ||
    (item.category === 'title_meta' ? draftAfter.replace(/<[^>]+>/g, '').slice(0, 68) : site?.siteName || 'Page');
  const serpPreviewDesc =
    moderation.extractedDescription ||
    (item.category !== 'title_meta' ? site?.siteName : '') ||
    (fr
      ? 'Aperçu en direct du résultat tel que Google l’affichera sur ordinateur et mobile.'
      : 'Live Google search snippet preview across desktop and mobile.');

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-sm p-3 sm:p-5 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label={item.title}
    >
      <div className="w-full max-w-5xl rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] shadow-2xl overflow-hidden my-auto max-h-[92vh] flex flex-col">
        {/* Top Modal Header */}
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-start justify-between gap-4 shrink-0">
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span
                className={`font-semibold ${
                  item.severity === 'critical'
                    ? 'text-rose-600 dark:text-rose-400'
                    : item.severity === 'warning'
                      ? 'text-amber-600 dark:text-amber-400'
                      : 'text-sky-600 dark:text-sky-400'
                }`}
              >
                {item.severity === 'critical' ? (fr ? 'Critique' : 'Critical') : item.severity === 'warning' ? (fr ? 'Avertissement' : 'Warning') : 'Info'}
              </span>
              <span className="text-slate-400">·</span>
              <span className={routing.feasibilityMode === 'auto_console' ? 'text-teal-700 dark:text-teal-400 font-medium' : 'text-amber-700 dark:text-amber-400 font-medium'}>
                {fr ? routing.badgeLabelFr : routing.badgeLabelEn}
              </span>
              <span className="text-slate-400">·</span>
              <span className="font-mono text-emerald-700 dark:text-emerald-400">+{item.estimatedScoreGainPts} pts</span>
            </div>
            <h2 className="text-base sm:text-lg font-semibold text-slate-900 dark:text-white leading-snug">
              {item.title}
            </h2>
            <p className="text-xs font-mono text-slate-500 truncate">{item.targetUrl}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-slate-900 dark:hover:text-white shrink-0"
            aria-label={fr ? 'Fermer' : 'Close'}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* 4-Mode Selector Strip */}
        <div className="px-5 py-3 bg-slate-50 dark:bg-slate-900/60 border-b border-slate-200 dark:border-slate-800 grid grid-cols-2 lg:grid-cols-4 gap-2 shrink-0">
          {(
            [
              {
                id: 'simple' as const,
                icon: Wrench,
                title: fr ? '1. Immédiate simple' : '1. Simple immediate',
                cost: fr ? '0 crédit' : '0 credits',
                sub: routing.consolePushSupported ? (fr ? 'Console + Rollback' : 'Console + Rollback') : (fr ? 'Modèle prêt 1 clic' : '1-click template'),
              },
              {
                id: 'manual' as const,
                icon: Globe,
                title: fr ? '2. Manuelle assistée' : '2. Guided manual',
                cost: fr ? '0 crédit' : '0 credits',
                sub: fr ? 'Éditeur + guide CMS + ping live' : 'Editor + CMS guide + live ping',
              },
              {
                id: 'ai_expert' as const,
                icon: Bot,
                title: fr ? '3. Expert IA' : '3. AI Expert',
                cost: `${pricing.aiCredits} ${fr ? 'crédits' : 'credits'}`,
                sub: fr ? '3 variantes SERP + score live' : '3 SERP variants + live score',
              },
              {
                id: 'human_expert' as const,
                icon: UserCheck,
                title: fr ? '4. Expert humain' : '4. Human Expert',
                cost: formatMoneyConverted(pricing.expertUsd, 'USD', localeCurrency, lang),
                sub: fr ? 'Fait sur votre site + suivi J+30' : 'Done-for-you + Day+30 QA',
              },
            ] as const
          ).map((opt) => {
            const Icon = opt.icon;
            const active = mode === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => setMode(opt.id)}
                className={`text-left p-2.5 rounded-xl border transition-all flex flex-col justify-between gap-1 ${
                  active
                    ? opt.id === 'human_expert'
                      ? 'border-indigo-500 bg-indigo-500/10 text-slate-900 dark:text-white'
                      : 'border-teal-600 bg-teal-500/10 text-slate-900 dark:text-white'
                    : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] text-slate-600 dark:text-slate-300 hover:border-slate-300 dark:hover:border-slate-700'
                }`}
              >
                <div className="flex items-center justify-between gap-1.5">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold truncate">
                    <Icon className="w-3.5 h-3.5 shrink-0 text-teal-600 dark:text-teal-400" />
                    <span className="truncate">{opt.title}</span>
                  </span>
                  <span className="text-[11px] font-mono font-semibold tabular-nums text-slate-900 dark:text-white shrink-0">
                    {opt.cost}
                  </span>
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">{opt.sub}</p>
              </button>
            );
          })}
        </div>

        {/* Scrollable Body */}
        <div className="p-5 space-y-5 overflow-y-auto gseo-scroll flex-1">
          {notice && (
            <div
              className={`rounded-xl border px-4 py-3 text-xs flex items-center justify-between gap-2 ${
                notice.type === 'ok'
                  ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-800 dark:text-emerald-300'
                  : notice.type === 'warn'
                    ? 'border-amber-500/30 bg-amber-500/10 text-amber-800 dark:text-amber-300'
                    : 'border-rose-500/30 bg-rose-500/10 text-rose-800 dark:text-rose-300'
              }`}
            >
              <span>{notice.text}</span>
              {notice.type === 'warn' && creditsBalance < pricing.aiCredits && onOpenFeexPay && (
                <button
                  type="button"
                  onClick={() => onOpenFeexPay({ kind: 'credits_pack', creditsAmount: 500 })}
                  className="px-2.5 py-1 rounded-lg bg-teal-600 text-white font-semibold whitespace-nowrap"
                >
                  {fr ? 'Recharger crédits' : 'Buy credits'}
                </button>
              )}
            </div>
          )}

          {/* MODE 4: HUMAN EXPERT VAULT + DIRECT DELEGATION */}
          {mode === 'human_expert' ? (
            <form onSubmit={handleSubmitHumanExpert} className="space-y-5">
              <div className="rounded-2xl border border-indigo-500/30 bg-indigo-500/[0.04] p-4 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                    <UserCheck className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                    <span>{fr ? 'Intervention directe par un Expert SEO humain' : 'Direct Human SEO Expert Intervention'}</span>
                  </h3>
                  <span className="font-mono text-sm font-bold text-indigo-700 dark:text-indigo-300 tabular-nums">
                    {formatMoneyConverted(pricing.expertUsd, 'USD', localeCurrency, lang)}
                  </span>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-300">
                  {fr
                    ? 'Nos spécialistes appliquent la correction directement sur votre site, vérifient la mise en ligne sans régression et démarrent la messagerie en direct juste après règlement.'
                    : 'Our specialists implement the fix directly on your site, verify production rollout with zero regression, and open direct chat immediately after checkout.'}
                </p>
              </div>

              {/* Contextual Access Vault */}
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 p-4 space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h4 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                      <Lock className="w-4 h-4 text-teal-600 dark:text-teal-400" />
                      <span>{fr ? 'Coffre d’accès requis pour cette correction' : 'Encrypted Access Vault for this fix'}</span>
                    </h4>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      {fr
                        ? 'Chiffrement AES-256 côté serveur · visible uniquement par l’expert assigné et purgé dès la livraison.'
                        : 'Server-side AES-256 encrypted · accessible only to the assigned expert and auto-purged upon delivery.'}
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {(Object.keys(VAULT_CHANNEL_LABELS) as VaultChannelId[]).map((ch) => {
                    const checked = selectedChannels.includes(ch);
                    const recommended = routing.requiredVaultChannels.includes(ch);
                    return (
                      <label
                        key={ch}
                        className={`flex items-start gap-2.5 p-3 rounded-xl border cursor-pointer text-xs ${
                          checked
                            ? 'border-indigo-500 bg-indigo-500/5 text-slate-900 dark:text-white'
                            : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'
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
                          className="mt-0.5 h-4 w-4 rounded border-slate-300 text-indigo-600"
                        />
                        <div className="min-w-0">
                          <p className="font-medium leading-snug">{fr ? VAULT_CHANNEL_LABELS[ch].fr : VAULT_CHANNEL_LABELS[ch].en}</p>
                          {recommended && (
                            <p className="text-[11px] text-teal-700 dark:text-teal-400 mt-0.5">
                              {fr ? 'Recommandé pour ce correctif' : 'Recommended for this fix'}
                            </p>
                          )}
                        </div>
                      </label>
                    );
                  })}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                  <div>
                    <label className="block text-slate-500 mb-1">{fr ? 'URL de connexion' : 'Login URL'}</label>
                    <input
                      type="text"
                      value={loginUrl}
                      onChange={(e) => setLoginUrl(e.target.value)}
                      placeholder={VAULT_CHANNEL_LABELS[selectedChannels[0] || 'wp_admin'].placeholderUrl}
                      className="w-full min-h-[38px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-500 mb-1">{fr ? 'Identifiant / Email temporaire' : 'Temporary username / email'}</label>
                    <input
                      type="text"
                      value={vaultUser}
                      onChange={(e) => setVaultUser(e.target.value)}
                      placeholder="seo-expert-temp@..."
                      className="w-full min-h-[38px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-500 mb-1">{fr ? 'Mot de passe ou jeton temporaire' : 'Temporary password or token'}</label>
                    <input
                      type="password"
                      value={vaultSecret}
                      onChange={(e) => setVaultSecret(e.target.value)}
                      placeholder="••••••••••••"
                      className="w-full min-h-[38px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-white"
                    />
                  </div>
                </div>

                <textarea
                  rows={2}
                  value={vaultNote}
                  onChange={(e) => setVaultNote(e.target.value)}
                  placeholder={
                    fr
                      ? 'Précisions pour l’expert (ex. fuseau horaire, page sensible, instructions spécifiques)…'
                      : 'Notes for the expert (timezone, sensitive pages, deployment notes)…'
                  }
                  className="w-full p-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs text-slate-900 dark:text-white"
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
                      ? 'Je confirme fournir un accès dédié/temporaire révocable après intervention.'
                      : 'I confirm sharing a temporary/revocable access for this task.'}
                  </span>
                </label>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <p className="text-xs text-slate-500">
                  {fr
                    ? 'Passage direct en caisse FeexPay → messagerie expert ouverte immédiatement.'
                    : 'Proceeds to FeexPay checkout → expert chat opens immediately.'}
                </p>
                <button
                  type="submit"
                  disabled={busy === 'expert'}
                  className="inline-flex items-center gap-2 min-h-[42px] px-5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs sm:text-sm font-semibold"
                >
                  <UserCheck className="w-4 h-4" />
                  <span>
                    {busy === 'expert'
                      ? fr ? 'Création & chiffrement…' : 'Encrypting…'
                      : `${fr ? 'Passer à la caisse' : 'Proceed to checkout'} (${formatMoneyConverted(pricing.expertUsd, 'USD', localeCurrency, lang)})`}
                  </span>
                </button>
              </div>
            </form>
          ) : (
            <>
              {/* LIVE SCORE EVOLUTION & GOOGLE MODERATION BAR */}
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/40 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div>
                      <p className="text-[11px] uppercase tracking-wider text-slate-500">
                        {fr ? 'Score qualité Google en direct' : 'Live Google Quality Score'}
                      </p>
                      <div className="flex items-center gap-2 mt-0.5 font-mono tabular-nums">
                        <span className="text-sm text-slate-500">{moderation.beforeScore}/100</span>
                        <ArrowRight className="w-3.5 h-3.5 text-slate-400" />
                        <span
                          className={`text-xl font-bold ${
                            moderation.score >= 80
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : moderation.score >= 55
                                ? 'text-amber-600 dark:text-amber-400'
                                : 'text-rose-600 dark:text-rose-400'
                          }`}
                        >
                          {moderation.score}/100
                        </span>
                        <span className="text-xs font-semibold text-teal-600 dark:text-teal-400">
                          ({moderation.deltaScore >= 0 ? `+${moderation.deltaScore}` : moderation.deltaScore} pts)
                        </span>
                      </div>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className={`px-3 py-1.5 rounded-xl border text-xs font-semibold ${statusBadge.cls}`}>
                      {statusBadge.label}
                    </span>
                    <a
                      href={item.guideline.officialUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-xs text-teal-700 dark:text-teal-400 hover:underline px-2 py-1"
                    >
                      <span className="font-mono">{item.guideline.code}</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  </div>
                </div>

                {/* Animated Progress Bar */}
                <div className="h-2 w-full rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                  <div
                    className={`h-full transition-all duration-300 ${
                      moderation.googleStatus === 'compliant'
                        ? 'bg-emerald-500'
                        : moderation.googleStatus === 'needs_work'
                          ? 'bg-amber-500'
                          : 'bg-rose-500'
                    }`}
                    style={{ width: `${moderation.score}%` }}
                  />
                </div>

                {/* Moderation Signals */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2 pt-1">
                  {moderation.checks.map((chk) => (
                    <div
                      key={chk.id}
                      className="flex items-start gap-2 rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200/80 dark:border-slate-800 px-3 py-2 text-xs"
                    >
                      {chk.status === 'pass' ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                      ) : chk.status === 'warn' ? (
                        <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
                      ) : (
                        <ShieldAlert className="w-4 h-4 text-rose-500 shrink-0 mt-0.5" />
                      )}
                      <div className="min-w-0">
                        <p className="font-medium text-slate-900 dark:text-white">{chk.label}</p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">{chk.detail}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* AI EXPERT VARIANTS SECTION WHEN MODE 3 */}
              {mode === 'ai_expert' && (
                <div className="rounded-2xl border border-teal-500/30 bg-teal-500/[0.04] p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                        <Sparkles className="w-4 h-4 text-teal-600 dark:text-teal-400" />
                        <span>{fr ? 'Studio Expert IA — Génération & variantes' : 'AI Expert Studio — Variants'}</span>
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {fr
                          ? `Solde actuel : ${creditsBalance} crédits · Coût pour cette correction : ${pricing.aiCredits} crédits`
                          : `Balance: ${creditsBalance} credits · Cost for this fix: ${pricing.aiCredits} credits`}
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        disabled={busy === 'ai'}
                        onClick={() => handleGenerateAiVariants(false)}
                        className="inline-flex items-center gap-1.5 min-h-[36px] px-3.5 rounded-xl bg-teal-600 hover:bg-teal-700 disabled:opacity-50 text-white text-xs font-semibold"
                      >
                        <Bot className="w-3.5 h-3.5" />
                        <span>
                          {busy === 'ai'
                            ? fr ? 'Génération IA…' : 'Generating…'
                            : `${fr ? 'Générer 3 variantes IA' : 'Generate 3 AI variants'} (${pricing.aiCredits} cr.)`}
                        </span>
                      </button>
                      <button
                        type="button"
                        disabled={busy === 'ai'}
                        onClick={() => handleGenerateAiVariants(true)}
                        className="inline-flex items-center gap-1.5 min-h-[36px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-slate-800"
                      >
                        <span>{fr ? `+ Visuel WebP (${pricing.aiVisualCredits} cr.)` : `+ WebP Visual (${pricing.aiVisualCredits} cr.)`}</span>
                      </button>
                    </div>
                  </div>

                  {item.variants && item.variants.length > 0 && (
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
                      {item.variants.map((v) => {
                        const selected = item.selectedVariantId === v.id;
                        return (
                          <button
                            key={v.id}
                            type="button"
                            disabled={busy === 'variant'}
                            onClick={() => handleSelectVariant(v.id)}
                            className={`text-left p-3 rounded-xl border transition-colors flex flex-col justify-between gap-1.5 ${
                              selected
                                ? 'border-teal-600 bg-white dark:bg-[#0F1623] ring-1 ring-teal-500/40'
                                : 'border-slate-200 dark:border-slate-800 bg-white/70 dark:bg-[#0F1623]/70'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-xs font-semibold text-slate-900 dark:text-white">{v.label}</span>
                              {selected && <Check className="w-3.5 h-3.5 text-teal-600" />}
                            </div>
                            <p className="text-xs text-slate-700 dark:text-slate-300 line-clamp-2">
                              {v.title || v.metaDescription || v.altText || v.contentSnippet}
                            </p>
                            <p className="text-[11px] text-slate-500">{v.rationale}</p>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* GOOGLE SERP SIMULATOR (Desktop / Mobile) */}
              {(item.category === 'title_meta' || item.category === 'canonical_index' || item.category === 'structured_data') && (
                <div className="rounded-2xl border border-slate-200 dark:border-slate-800 p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs font-semibold text-slate-900 dark:text-white">
                      {fr ? 'Simulateur Google Search en direct' : 'Live Google Search Preview'}
                    </p>
                    <div className="flex items-center gap-1 p-0.5 rounded-lg bg-slate-100 dark:bg-slate-900">
                      <button
                        type="button"
                        onClick={() => setSerpDevice('desktop')}
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-medium ${
                          serpDevice === 'desktop'
                            ? 'bg-white dark:bg-[#0F1623] text-slate-900 dark:text-white shadow-sm'
                            : 'text-slate-500'
                        }`}
                      >
                        <Laptop className="w-3 h-3" />
                        <span>Desktop</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setSerpDevice('mobile')}
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-medium ${
                          serpDevice === 'mobile'
                            ? 'bg-white dark:bg-[#0F1623] text-slate-900 dark:text-white shadow-sm'
                            : 'text-slate-500'
                        }`}
                      >
                        <Smartphone className="w-3 h-3" />
                        <span>Mobile</span>
                      </button>
                    </div>
                  </div>
                  <div
                    className={`rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 p-4 ${
                      serpDevice === 'mobile' ? 'max-w-[360px]' : 'w-full'
                    }`}
                  >
                    <p className="text-[11px] text-slate-500 truncate">{serpPreviewUrl}</p>
                    <p
                      className={`text-base font-medium text-[#1a0dab] dark:text-sky-400 mt-0.5 leading-snug ${
                        serpDevice === 'mobile' ? 'line-clamp-2' : 'truncate'
                      }`}
                    >
                      {serpPreviewTitle}
                    </p>
                    <p className="text-xs text-slate-600 dark:text-slate-300 mt-1 line-clamp-2 leading-relaxed">
                      {serpPreviewDesc}
                    </p>
                    {moderation.titleChars > 0 && (
                      <p className="text-[10px] font-mono text-slate-400 mt-2">
                        Title: {moderation.titleChars} car. (~{moderation.titlePixelsDesktop}/580 px)
                        {moderation.descChars > 0 ? ` · Meta: ${moderation.descChars} car. (~${moderation.descPixelsDesktop}/920 px)` : ''}
                      </p>
                    )}
                  </div>
                </div>
              )}

              {/* BEFORE / LIVE-EDITABLE AFTER WORKSPACE */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-stretch">
                <div className="rounded-2xl border border-rose-500/20 bg-rose-500/[0.03] p-4 flex flex-col">
                  <p className="text-[11px] uppercase tracking-wider text-rose-700 dark:text-rose-400 font-semibold mb-2">
                    {fr ? 'Avant (détecté sur la page)' : 'Before (detected on site)'} · {item.fieldLabel}
                  </p>
                  <pre className="font-mono text-xs text-slate-700 dark:text-slate-300 whitespace-pre-wrap break-words flex-1 leading-relaxed">
                    {item.beforeValue}
                  </pre>
                </div>

                <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/[0.03] p-4 flex flex-col gap-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-[11px] uppercase tracking-wider text-emerald-700 dark:text-emerald-400 font-semibold">
                      {fr ? 'Après (proposition live éditable)' : 'After (live editable fix)'}
                    </p>
                    <button
                      type="button"
                      onClick={handleCopy}
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
                    >
                      <ClipboardCopy className="w-3.5 h-3.5" />
                      <span>{copied ? (fr ? 'Copié !' : 'Copied!') : (fr ? 'Copier' : 'Copy')}</span>
                    </button>
                  </div>

                  <textarea
                    rows={5}
                    value={draftAfter}
                    onChange={(e) => setDraftAfter(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 p-3 font-mono text-xs text-slate-900 dark:text-slate-100 leading-relaxed focus:outline-none focus:ring-2 focus:ring-teal-500"
                  />

                  {/* 1-Click Quick Refinements */}
                  <div className="flex flex-wrap gap-1.5">
                    {item.category === 'title_meta' && (
                      <>
                        <button
                          type="button"
                          onClick={() =>
                            setDraftAfter((cur) =>
                              applyQuickModerationImprovement({
                                action: 'trim_mobile',
                                currentAfter: cur,
                                category: item.category,
                                siteName: site?.siteName,
                                siteDomain: site?.normalizedDomain,
                              })
                            )
                          }
                          className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0F1623] text-[11px] font-medium text-slate-700 dark:text-slate-200 hover:border-teal-500"
                        >
                          {fr ? 'Raccourcir pour mobile' : 'Trim for mobile'}
                        </button>
                        {keywords[0] && (
                          <button
                            type="button"
                            onClick={() =>
                              setDraftAfter((cur) =>
                                applyQuickModerationImprovement({
                                  action: 'add_keyword',
                                  currentAfter: cur,
                                  category: item.category,
                                  siteName: site?.siteName,
                                  primaryKeyword: keywords[0],
                                })
                              )
                            }
                            className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0F1623] text-[11px] font-medium text-slate-700 dark:text-slate-200 hover:border-teal-500"
                          >
                            {fr ? `Inclure « ${keywords[0]} »` : `Add "${keywords[0]}"`}
                          </button>
                        )}
                      </>
                    )}
                    {item.category === 'canonical_index' && site?.normalizedDomain && (
                      <button
                        type="button"
                        onClick={() =>
                          setDraftAfter((cur) =>
                            applyQuickModerationImprovement({
                              action: 'force_https_canonical',
                              currentAfter: cur,
                              category: item.category,
                              siteDomain: site.normalizedDomain,
                            })
                          )
                        }
                        className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0F1623] text-[11px] font-medium text-slate-700 dark:text-slate-200 hover:border-teal-500"
                      >
                        {fr ? 'Forcer HTTPS absolu' : 'Force HTTPS canonical'}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        setDraftAfter((cur) =>
                          applyQuickModerationImprovement({
                            action: 'simplify_natural',
                            currentAfter: cur,
                            category: item.category,
                          })
                        )
                      }
                      className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0F1623] text-[11px] font-medium text-slate-700 dark:text-slate-200 hover:border-teal-500"
                    >
                      {fr ? 'Simplifier le ton' : 'Simplify wording'}
                    </button>
                  </div>
                </div>
              </div>

              {/* CONSOLE VS SITE ACTION GUIDANCE + LIVE VERIFICATION STATUS */}
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 p-4 space-y-2.5 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4 text-teal-600 dark:text-teal-400" />
                    <span>{fr ? routing.detailFr : routing.detailEn}</span>
                  </p>
                </div>
                <ol className="list-decimal list-inside space-y-1 text-slate-600 dark:text-slate-300">
                  {(fr ? routing.cmsStepsFr : routing.cmsStepsEn).map((st, idx) => (
                    <li key={idx}>{st}</li>
                  ))}
                </ol>
                {item.liveVerification && (
                  <div
                    className={`rounded-xl px-3 py-2 text-xs border ${
                      item.liveVerification.status === 'verified_live'
                        ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-800 dark:text-emerald-300'
                        : 'border-amber-500/30 bg-amber-500/10 text-amber-800 dark:text-amber-300'
                    }`}
                  >
                    <span className="font-semibold">{fr ? 'Dernier contrôle en direct : ' : 'Last live check: '}</span>
                    <span>{item.liveVerification.detail}</span>
                  </div>
                )}
              </div>
            </>
          )}
        </div>

        {/* Bottom Action Footer (for Modes 1, 2, 3) */}
        {mode !== 'human_expert' && (
          <div className="px-5 py-3.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 flex flex-wrap items-center justify-between gap-2 shrink-0">
            <div className="flex flex-wrap items-center gap-2">
              {item.status !== 'applied' ? (
                <button
                  type="button"
                  disabled={busy === 'apply' || !moderation.canApply}
                  onClick={handleApply}
                  className="inline-flex items-center gap-1.5 min-h-[38px] px-4 rounded-xl bg-teal-600 hover:bg-teal-700 disabled:opacity-50 text-white text-xs font-semibold"
                >
                  <Check className="w-4 h-4" />
                  <span>
                    {busy === 'apply'
                      ? fr ? 'Application…' : 'Applying…'
                      : routing.consolePushSupported
                        ? fr ? 'Appliquer + Snapshot Rollback' : 'Apply + Rollback Snapshot'
                        : fr ? 'Valider & enregistrer le correctif' : 'Validate & save patch'}
                  </span>
                </button>
              ) : (
                <button
                  type="button"
                  disabled={busy === 'rollback'}
                  onClick={handleRollback}
                  className="inline-flex items-center gap-1.5 min-h-[38px] px-4 rounded-xl border border-amber-500/40 text-amber-800 dark:text-amber-300 hover:bg-amber-500/10 text-xs font-semibold"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>{fr ? 'Annuler (Rollback)' : 'Rollback'}</span>
                </button>
              )}

              <button
                type="button"
                disabled={busy === 'verify'}
                onClick={handleVerifyLive}
                className="inline-flex items-center gap-1.5 min-h-[38px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0F1623] text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-medium"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${busy === 'verify' ? 'animate-spin' : ''}`} />
                <span>{fr ? 'J’ai modifié → Revérifier l’URL' : 'Updated on site → Verify Live'}</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => setMode('human_expert')}
              className="inline-flex items-center gap-1.5 min-h-[38px] px-3.5 rounded-xl text-xs font-semibold text-indigo-700 dark:text-indigo-400 hover:bg-indigo-500/10"
            >
              <UserCheck className="w-3.5 h-3.5" />
              <span>
                {fr ? 'Confier à un Expert humain' : 'Switch to Human Expert'} ({formatMoneyConverted(pricing.expertUsd, 'USD', localeCurrency, lang)})
              </span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
