import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertCircle,
  ArrowUpRight,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  ExternalLink,
  Image as ImageIcon,
  Layers,
  Loader2,
  Maximize2,
  Minimize2,
  RefreshCw,
  RotateCcw,
  Search,
  Send,
  ShieldCheck,
  Sparkles,
  Store,
  Upload,
  Wand2,
  Wallet,
  X,
} from 'lucide-react';
import type {
  Lang,
  WhatsAdsAutopilotProposal,
  WhatsAdsCampaignDraft,
  WhatsAdsCampaignObjective,
  WhatsAdsCampaignRecord,
  WhatsAdsCampaignSource,
  WhatsAdsCockpitStatus,
  WhatsAdsContextPrefill,
  WhatsAdsStudioMediaVariant,
  WhatsAdsWorthPrediction,
} from '../../shared/types';
import { api } from '../lib/api';
import { ExplorerButton } from './ExplorerButton';

interface WhatsAdsStudioModalProps {
  open: boolean;
  lang: Lang;
  onClose: () => void;
  context?: WhatsAdsContextPrefill | null;
  embeddedMode?: boolean;
  wpEmbedToken?: string;
  onOpenExplorer?: () => void;
}

const ALL_SOURCES: Array<{ id: WhatsAdsCampaignSource; labelFr: string; labelEn: string }> = [
  { id: 'whatsapp_status', labelFr: 'WhatsApp Statut', labelEn: 'WhatsApp Status' },
  { id: 'whatsapp_channel', labelFr: 'Chaîne WhatsApp', labelEn: 'WhatsApp Channel' },
  { id: 'tiktok', labelFr: 'TikTok', labelEn: 'TikTok' },
  { id: 'youtube', labelFr: 'YouTube', labelEn: 'YouTube' },
  { id: 'facebook', labelFr: 'Facebook', labelEn: 'Facebook' },
  { id: 'instagram', labelFr: 'Instagram', labelEn: 'Instagram' },
  { id: 'telegram', labelFr: 'Telegram', labelEn: 'Telegram' },
  { id: 'web', labelFr: 'Web & Réseau', labelEn: 'Web Network' },
];

const OBJECTIVES: Array<{ id: WhatsAdsCampaignObjective; labelFr: string; labelEn: string }> = [
  { id: 'whatsapp_leads', labelFr: 'Leads WhatsApp directs', labelEn: 'Direct WhatsApp Leads' },
  { id: 'traffic', labelFr: 'Trafic qualifié vers la page', labelEn: 'Qualified Page Traffic' },
  { id: 'conversions', labelFr: 'Ventes & Conversions', labelEn: 'Sales & Conversions' },
  { id: 'awareness', labelFr: 'Notoriété & Vues WORTH', labelEn: 'Awareness & WORTH Views' },
];

const MIN_BUDGET_BY_CURRENCY: Record<string, number> = {
  USD: 5,
  EUR: 5,
  XOF: 3000,
};

const MAX_BUDGET_BY_CURRENCY: Record<string, number> = {
  USD: 100000,
  EUR: 100000,
  XOF: 10000000,
};

function getMinBudget(currency: string): number {
  return MIN_BUDGET_BY_CURRENCY[String(currency || 'USD').toUpperCase()] ?? 5;
}

function getMaxBudget(currency: string): number {
  return MAX_BUDGET_BY_CURRENCY[String(currency || 'USD').toUpperCase()] ?? 100000;
}

function isHttpUrl(url: string): boolean {
  return /^https?:\/\//i.test(url.trim());
}

type MediaSlotKey = 'primaryMediaUrl' | 'storyMediaUrl' | 'bannerMediaUrl';

// Module-level session draft memory so closing and reopening preserves edits immediately without touching localStorage for auth
const sessionDraftCache = new Map<string, WhatsAdsCampaignDraft>();

function buildInitialDraft(contextKey: string, ctx?: WhatsAdsContextPrefill | null, lang: Lang = 'fr'): WhatsAdsCampaignDraft {
  const cached = sessionDraftCache.get(contextKey);
  if (cached) return cached;

  const isFr = lang === 'fr';
  const isProduct = ctx?.sourceType === 'woo_product' || ctx?.postType === 'product' || Boolean(ctx?.productPrice);
  const title = ctx?.title ? (isProduct ? `Promo : ${ctx.title}` : `Boost : ${ctx.title}`) : '';
  const kwHint = ctx?.focusKeyword ? ` (${ctx.focusKeyword})` : '';
  const priceHint = ctx?.productPrice ? ` · ${ctx.productPrice}` : '';
  const hook = ctx?.excerpt
    ? `${ctx.excerpt}${priceHint}`
    : ctx?.title
      ? isFr
        ? `Découvrez ${ctx.title}${kwHint}${priceHint} directement sur WhatsApp.`
        : `Discover ${ctx.title}${kwHint}${priceHint} directly on WhatsApp.`
      : '';
  const cur = (ctx?.currency || 'USD').toUpperCase();
  const safeCur = MIN_BUDGET_BY_CURRENCY[cur] ? cur : 'USD';
  const defaultBudget = safeCur === 'XOF' ? 15000 : 25;

  return {
    contextKey,
    title: title.slice(0, 180),
    destinationUrl: ctx?.sourceUrl || '',
    sources: isProduct ? ['whatsapp_status', 'instagram', 'tiktok'] : ['whatsapp_status', 'whatsapp_channel', 'web'],
    objective: isProduct ? 'conversions' : 'whatsapp_leads',
    hookText: hook.slice(0, 600),
    ctaLabel: isProduct
      ? isFr ? 'Commander sur WhatsApp' : 'Order on WhatsApp'
      : isFr ? 'En savoir plus' : 'Learn more',
    targetCountries: 'BJ, CI, SN, CM, FR',
    targetInterests: ctx?.focusKeyword || (isProduct ? (isFr ? 'E-commerce, Shopping local' : 'E-commerce, Local shopping') : (isFr ? 'Services, Information' : 'Services, News')),
    targetLanguage: isFr ? 'fr' : 'en',
    budgetAmount: defaultBudget,
    budgetCurrency: safeCur,
    durationDays: 7,
    primaryMediaUrl: ctx?.featuredImage || '',
    storyMediaUrl: '',
    bannerMediaUrl: '',
    updatedAt: new Date().toISOString(),
  };
}

function buildComparativeChartPoints(campaign?: WhatsAdsCampaignRecord | null) {
  const timeline = campaign?.timeline && campaign.timeline.length >= 2 ? campaign.timeline : [];
  if (timeline.length === 0) return null;
  const maxWorth = Math.max(1, ...timeline.map((t) => t.worthViews || 0));
  const maxImp = Math.max(1, ...timeline.map((t) => t.impressions || 0));
  const w = 520;
  const h = 110;
  const pad = 8;
  const toPath = (vals: number[], maxV: number) =>
    vals
      .map((v, idx) => {
        const x = pad + (idx / Math.max(1, vals.length - 1)) * (w - pad * 2);
        const y = h - pad - (v / maxV) * (h - pad * 2);
        return `${idx === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(' ');
  return {
    width: w,
    height: h,
    worthPath: toPath(timeline.map((t) => t.worthViews || 0), maxWorth),
    impPath: toPath(timeline.map((t) => t.impressions || 0), maxImp),
    labels: timeline.map((t) => t.date),
  };
}

export function WhatsAdsStudioModal({
  open,
  lang,
  onClose,
  context,
  embeddedMode = false,
  wpEmbedToken,
  onOpenExplorer,
}: WhatsAdsStudioModalProps) {
  const isFr = lang === 'fr';
  const [resolvedPrefill, setResolvedPrefill] = useState<WhatsAdsContextPrefill | null>(context || null);
  const contextKey = useMemo(() => {
    return `${resolvedPrefill?.siteId || 'global'}:${resolvedPrefill?.postId || resolvedPrefill?.sourceUrl || 'default'}`;
  }, [resolvedPrefill]);

  const [loadingStatus, setLoadingStatus] = useState(true);
  const [status, setStatus] = useState<WhatsAdsCockpitStatus | null>(null);
  const [errorBanner, setErrorBanner] = useState('');
  const [noticeBanner, setNoticeBanner] = useState('');

  // Smart auth & popup block recovery
  const [oauthStarting, setOauthStarting] = useState(false);
  const [oauthPopupBlockedUrl, setOauthPopupBlockedUrl] = useState('');
  const [oauthInProgress, setOauthInProgress] = useState(false);
  const popupRef = useRef<Window | null>(null);

  // Builder mode (Workspace iframe when flag active vs Native Genuis SEO)
  const [workspaceUrl, setWorkspaceUrl] = useState<string>('');
  const [useWorkspaceIframe, setUseWorkspaceIframe] = useState(false);

  // Campaign Builder Draft
  const [draft, setDraft] = useState<WhatsAdsCampaignDraft>(() => buildInitialDraft('default', context, lang));
  const [worthPrediction, setWorthPrediction] = useState<WhatsAdsWorthPrediction | null>(null);
  const [predictingWorth, setPredictingWorth] = useState(false);
  const [retargetingSeo, setRetargetingSeo] = useState(false);
  const [uploadingSlot, setUploadingSlot] = useState<MediaSlotKey | null>(null);

  // Studio Créa Drawer
  const [studioSlot, setStudioSlot] = useState<MediaSlotKey | null>(null);
  const [studioPrompt, setStudioPrompt] = useState('');
  const [studioStyle, setStudioStyle] = useState('commercial_clean');
  const [studioGenerating, setStudioGenerating] = useState(false);
  const [studioVariants, setStudioVariants] = useState<WhatsAdsStudioMediaVariant[]>([]);

  // Embedded Checkout (/bridge/checkout/:intentId or /bridge/storefront/:intentId)
  const [preparingCheckout, setPreparingCheckout] = useState(false);
  const [preparingStorefront, setPreparingStorefront] = useState(false);
  const [checkoutFrame, setCheckoutFrame] = useState<{
    intentId: string;
    kind: 'checkout' | 'storefront';
    url: string;
    origin: string;
  } | null>(null);

  // Lower Panel (Pilotage & Stats) — draggable height + collapse/expand buttons
  const [statsPanelSize, setStatsPanelSize] = useState<'collapsed' | 'standard' | 'expanded'>('standard');
  const [customStatsHeight, setCustomStatsHeight] = useState<number | null>(null);
  const [isResizingStats, setIsResizingStats] = useState(false);
  const [campaigns, setCampaigns] = useState<WhatsAdsCampaignRecord[]>([]);
  const [loadingCampaigns, setLoadingCampaigns] = useState(false);
  const [campaignFilter, setCampaignFilter] = useState<'all' | 'active' | 'moderation' | 'paused' | 'draft'>('all');
  const [campaignSearch, setCampaignSearch] = useState('');
  const [selectedCampaignId, setSelectedCampaignId] = useState<string | null>(null);
  const [selectedCampaignStats, setSelectedCampaignStats] = useState<WhatsAdsCampaignRecord | null>(null);
  const [proposals, setProposals] = useState<WhatsAdsAutopilotProposal[]>([]);
  const [decidingProposalId, setDecidingProposalId] = useState<string | null>(null);
  const [checkingAutopilot, setCheckingAutopilot] = useState(false);
  const [ssoOpening, setSsoOpening] = useState(false);

  const draftDirtyRef = useRef(false);
  const worthReqRef = useRef(0);
  const statsReqRef = useRef(0);
  const renewSentRef = useRef(false);

  const getParentTargetOrigin = useCallback(() => {
    try {
      if (document.referrer) return new URL(document.referrer).origin;
    } catch {
      // ignore
    }
    return '*';
  }, []);

  const notifyWpTokenExpired = useCallback(() => {
    if (!embeddedMode || renewSentRef.current) return;
    if (window.parent && window.parent !== window) {
      renewSentRef.current = true;
      window.parent.postMessage({ type: 'GSEO_WP_MODAL_RENEW_TOKEN' }, getParentTargetOrigin());
    }
  }, [embeddedMode, getParentTargetOrigin]);

  const handleClose = useCallback(() => {
    if (embeddedMode && window.parent && window.parent !== window) {
      window.parent.postMessage({ type: 'GSEO_WP_MODAL_CLOSE' }, getParentTargetOrigin());
    }
    onClose();
  }, [embeddedMode, onClose, getParentTargetOrigin]);

  const handleStartStatsResize = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    const startY = e.clientY;
    const baseHeight =
      customStatsHeight ??
      (statsPanelSize === 'collapsed'
        ? 48
        : statsPanelSize === 'expanded'
          ? Math.round(window.innerHeight * 0.52)
          : Math.round(window.innerHeight * 0.34));
    setIsResizingStats(true);

    const onMove = (ev: PointerEvent) => {
      const delta = startY - ev.clientY;
      const maxH = Math.round(window.innerHeight * 0.68);
      const next = Math.max(48, Math.min(maxH, Math.round(baseHeight + delta)));
      setCustomStatsHeight(next);
      if (next <= 56) {
        setStatsPanelSize('collapsed');
      } else if (next >= Math.round(window.innerHeight * 0.48)) {
        setStatsPanelSize('expanded');
      } else {
        setStatsPanelSize('standard');
      }
    };
    const onUp = () => {
      setIsResizingStats(false);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  }, [customStatsHeight, statsPanelSize]);

  // ESC shortcut
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') {
        ev.preventDefault();
        if (checkoutFrame) {
          setCheckoutFrame(null);
        } else if (studioSlot) {
          setStudioSlot(null);
        } else {
          handleClose();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, checkoutFrame, studioSlot, handleClose]);

  // Sync incoming context updates (clear stale post context when reopened globally)
  useEffect(() => {
    if (!embeddedMode) {
      setResolvedPrefill(context || null);
    }
  }, [context, embeddedMode]);

  // Persist draft in session cache & debounced server store
  const updateDraft = useCallback(
    (patch: Partial<WhatsAdsCampaignDraft>) => {
      draftDirtyRef.current = true;
      setDraft((prev) => {
        const next: WhatsAdsCampaignDraft = {
          ...prev,
          ...patch,
          contextKey,
          updatedAt: new Date().toISOString(),
        };
        sessionDraftCache.set(contextKey, next);
        return next;
      });
    },
    [contextKey]
  );

  const draftSaveTimerRef = useRef<number | null>(null);
  useEffect(() => {
    if (!open || !draft.contextKey || !draftDirtyRef.current) return;
    if (draftSaveTimerRef.current) window.clearTimeout(draftSaveTimerRef.current);
    draftSaveTimerRef.current = window.setTimeout(() => {
      api.whatsadsCockpit.saveDraft(draft, wpEmbedToken).catch(() => {});
    }, 650);
    return () => {
      if (draftSaveTimerRef.current) window.clearTimeout(draftSaveTimerRef.current);
    };
  }, [open, draft, wpEmbedToken]);

  const loadConnectedWorkspaceData = useCallback(
    async (st: WhatsAdsCockpitStatus, activePrefill: WhatsAdsContextPrefill | null) => {
      if (!st.connected) return;
      setLoadingCampaigns(true);
      try {
        const [campRes, propRes, wsRes] = await Promise.all([
          api.whatsadsCockpit.listCampaigns(wpEmbedToken).catch(() => ({ campaigns: [] as WhatsAdsCampaignRecord[] })),
          api.whatsadsCockpit.listAutopilotProposals(wpEmbedToken).catch(() => ({ proposals: [] as WhatsAdsAutopilotProposal[] })),
          st.workspaceEmbedEnabled
            ? api.whatsadsCockpit.getWorkspaceUrl(activePrefill || undefined, wpEmbedToken).catch(() => ({ active: false }))
            : Promise.resolve({ active: false } as { active: boolean; workspaceUrl?: string }),
        ]);
        setCampaigns(campRes.campaigns || []);
        setProposals(propRes.proposals || []);
        if (campRes.campaigns?.length) {
          setSelectedCampaignId((prev) => prev || campRes.campaigns[0].id);
        }
        if (wsRes.active && 'workspaceUrl' in wsRes && wsRes.workspaceUrl) {
          setWorkspaceUrl(wsRes.workspaceUrl);
          setUseWorkspaceIframe(true);
        } else {
          setWorkspaceUrl('');
          setUseWorkspaceIframe(false);
        }
      } finally {
        setLoadingCampaigns(false);
      }
    },
    [wpEmbedToken]
  );

  const refreshCockpitStatus = useCallback(async () => {
    setLoadingStatus(true);
    setErrorBanner('');
    try {
      let activePrefill = context || null;
      let st: WhatsAdsCockpitStatus;

      if (embeddedMode && wpEmbedToken) {
        const boot = await api.whatsadsCockpit.getEmbedBootstrap(wpEmbedToken);
        activePrefill = boot.prefill || activePrefill;
        setResolvedPrefill(activePrefill);
        st = boot.status;
      } else {
        const res = await api.whatsadsCockpit.getStatus(wpEmbedToken);
        st = res.status;
      }
      setStatus(st);

      const key = `${activePrefill?.siteId || 'global'}:${activePrefill?.postId || activePrefill?.sourceUrl || 'default'}`;
      draftDirtyRef.current = false;
      if (!sessionDraftCache.has(key)) {
        const serverDraft = await api.whatsadsCockpit.getDraft(key, wpEmbedToken).catch(() => ({ draft: null }));
        if (serverDraft?.draft) {
          sessionDraftCache.set(key, serverDraft.draft);
          setDraft(serverDraft.draft);
        } else {
          const fresh = buildInitialDraft(key, activePrefill, lang);
          sessionDraftCache.set(key, fresh);
          setDraft(fresh);
        }
      } else {
        setDraft(sessionDraftCache.get(key)!);
      }

      if (st.connected) {
        await loadConnectedWorkspaceData(st, activePrefill);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg.includes('invalid_wp_embed_token')) {
        notifyWpTokenExpired();
        setErrorBanner(
          isFr
            ? 'Session WordPress expirée — renouvellement automatique en cours…'
            : 'WordPress embed session expired — renewing automatically…'
        );
      } else {
        setErrorBanner(
          msg || (isFr ? 'Impossible de vérifier la connexion WhatsAds.' : 'Unable to check WhatsAds connection.')
        );
      }
    } finally {
      setLoadingStatus(false);
    }
  }, [context, embeddedMode, wpEmbedToken, loadConnectedWorkspaceData, lang, isFr, notifyWpTokenExpired]);

  useEffect(() => {
    if (!open) return;
    void refreshCockpitStatus();
  }, [open, refreshCockpitStatus]);

  // Strict origin-checked postMessage & BroadcastChannel listener for OAuth PKCE & WhatsAds Checkout/Storefront
  useEffect(() => {
    if (!open) return;
    const allowedWhatsAdsOrigin = status?.whatsadsOrigin || '';

    const handleMessage = (event: MessageEvent) => {
      const data = event.data as Record<string, unknown> | null;
      if (!data || typeof data.type !== 'string') return;

      // 1. OAuth PKCE callback (strictly from Genuis SEO origin)
      if (data.type === 'WHATSADS_OAUTH_CONNECTED') {
        if (event.origin !== window.location.origin) return;
        setOauthInProgress(false);
        setOauthPopupBlockedUrl('');
        if (data.ok) {
          setNoticeBanner(
            isFr ? 'Compte WhatsAds connecté avec succès.' : 'WhatsAds account connected.'
          );
          void refreshCockpitStatus();
        } else {
          setErrorBanner(String(data.message || (isFr ? 'Connexion WhatsAds refusée.' : 'WhatsAds connection refused.')));
        }
        return;
      }

      // 2. Embedded Checkout / Storefront completion (strictly from WhatsAds origin)
      if (data.type === 'WHATSADS_CAMPAIGN_SUBMITTED' || data.type === 'WHATSADS_STOREFRONT_COMPLETED') {
        if (!allowedWhatsAdsOrigin || event.origin !== allowedWhatsAdsOrigin) return;
        setCheckoutFrame(null);
        setNoticeBanner(
          data.type === 'WHATSADS_CAMPAIGN_SUBMITTED'
            ? isFr
              ? 'Campagne soumise et séquestre validé avec succès sur WhatsAds.'
              : 'Campaign submitted and escrow confirmed on WhatsAds.'
            : isFr
              ? 'Vitrine WhatsAds configurée avec succès.'
              : 'WhatsAds storefront setup completed.'
        );
        void refreshCockpitStatus();
      }
    };

    window.addEventListener('message', handleMessage);

    let bc: BroadcastChannel | null = null;
    if (typeof BroadcastChannel !== 'undefined') {
      bc = new BroadcastChannel('gseo_whatsads_oauth');
      bc.onmessage = (ev) => {
        const d = ev.data as Record<string, unknown> | null;
        if (d?.type === 'WHATSADS_OAUTH_CONNECTED') {
          setOauthInProgress(false);
          setOauthPopupBlockedUrl('');
          if (d.ok) {
            setNoticeBanner(isFr ? 'Compte WhatsAds connecté avec succès.' : 'WhatsAds account connected.');
            void refreshCockpitStatus();
          } else {
            setErrorBanner(String(d.message || (isFr ? 'Connexion interrompue.' : 'Connection interrupted.')));
          }
        }
      };
    }

    // Focus/visibility detection if OAuth popup was opened in tab or blocked initially
    const onFocusCheck = () => {
      if (oauthInProgress) {
        void refreshCockpitStatus();
      }
    };
    window.addEventListener('focus', onFocusCheck);

    return () => {
      window.removeEventListener('message', handleMessage);
      window.removeEventListener('focus', onFocusCheck);
      if (bc) bc.close();
    };
  }, [open, status?.whatsadsOrigin, oauthInProgress, isFr, refreshCockpitStatus]);

  // Debounced live WORTH prediction with anti-race sequence guard
  useEffect(() => {
    if (!open || !status?.connected || useWorkspaceIframe) return;
    if (!draft.sources.length || draft.budgetAmount <= 0) return;

    const reqId = ++worthReqRef.current;
    const timer = window.setTimeout(() => {
      setPredictingWorth(true);
      api.whatsadsCockpit
        .predictWorth(
          {
            sources: draft.sources,
            objective: draft.objective,
            budgetAmount: draft.budgetAmount,
            budgetCurrency: draft.budgetCurrency,
            durationDays: draft.durationDays,
            targetCountries: draft.targetCountries,
          },
          wpEmbedToken
        )
        .then((res) => {
          if (reqId === worthReqRef.current) setWorthPrediction(res.prediction);
        })
        .catch(() => {
          if (reqId === worthReqRef.current) setWorthPrediction(null);
        })
        .finally(() => {
          if (reqId === worthReqRef.current) setPredictingWorth(false);
        });
    }, 500);

    return () => window.clearTimeout(timer);
  }, [
    open,
    status?.connected,
    useWorkspaceIframe,
    draft.sources,
    draft.objective,
    draft.budgetAmount,
    draft.budgetCurrency,
    draft.durationDays,
    draft.targetCountries,
    wpEmbedToken,
  ]);

  // Fetch detailed stats when a campaign row is selected (with anti-race sequence guard)
  useEffect(() => {
    if (!open || !status?.connected || !selectedCampaignId) {
      setSelectedCampaignStats(null);
      return;
    }
    const base = campaigns.find((c) => c.id === selectedCampaignId) || null;
    setSelectedCampaignStats(base);
    const reqId = ++statsReqRef.current;
    api.whatsadsCockpit
      .getCampaignStats(selectedCampaignId, wpEmbedToken)
      .then((res) => {
        if (reqId !== statsReqRef.current) return;
        const s = (res.stats || {}) as Record<string, unknown>;
        const timeline = Array.isArray(s.timeline)
          ? (s.timeline as WhatsAdsCampaignRecord['timeline'])
          : Array.isArray(s.daily)
            ? (s.daily as WhatsAdsCampaignRecord['timeline'])
            : undefined;
        if (base) {
          setSelectedCampaignStats({
            ...base,
            timeline,
            impressions: s.impressions !== undefined ? Number(s.impressions) : base.impressions,
            worthVerifiedViews: s.worthVerifiedViews !== undefined ? Number(s.worthVerifiedViews) : base.worthVerifiedViews,
            clicks: s.clicks !== undefined ? Number(s.clicks) : base.clicks,
            leads: s.leads !== undefined ? Number(s.leads) : base.leads,
            spentAmount: s.spentAmount !== undefined ? Number(s.spentAmount) : base.spentAmount,
          });
        }
      })
      .catch(() => {});
  }, [open, status?.connected, selectedCampaignId, campaigns, wpEmbedToken]);

  const handleStartOAuth = async (promptConsent = false) => {
    setOauthStarting(true);
    setErrorBanner('');
    setOauthPopupBlockedUrl('');
    try {
      const { authorizeUrl } = await api.whatsadsCockpit.startOAuth(promptConsent, wpEmbedToken);
      const w = 540;
      const h = 720;
      const left = Math.max(0, Math.round(window.screenX + (window.outerWidth - w) / 2));
      const top = Math.max(0, Math.round(window.screenY + (window.outerHeight - h) / 2));
      const popup = window.open(
        authorizeUrl,
        'whatsads_oauth_pkce',
        `width=${w},height=${h},left=${left},top=${top},menubar=no,toolbar=no,status=no,resizable=yes,scrollbars=yes`
      );
      setOauthInProgress(true);
      if (!popup || popup.closed || typeof popup.closed === 'undefined') {
        setOauthPopupBlockedUrl(authorizeUrl);
      } else {
        popupRef.current = popup;
        popup.focus();
      }
    } catch (err) {
      setErrorBanner(
        err instanceof Error
          ? err.message
          : isFr ? 'Impossible de démarrer OAuth PKCE.' : 'Unable to start OAuth PKCE.'
      );
    } finally {
      setOauthStarting(false);
    }
  };

  const handleRevokeOAuth = async () => {
    setErrorBanner('');
    try {
      await api.whatsadsCockpit.revokeOAuth(wpEmbedToken);
      setCampaigns([]);
      setProposals([]);
      setNoticeBanner(isFr ? 'Session WhatsAds déconnectée.' : 'WhatsAds disconnected.');
      await refreshCockpitStatus();
    } catch (err) {
      setErrorBanner(
        err instanceof Error
          ? err.message
          : isFr ? 'Erreur lors de la déconnexion.' : 'Failed to disconnect WhatsAds.'
      );
    }
  };

  const handleOpenExternalSso = async (targetPath = '/dashboard') => {
    setSsoOpening(true);
    setOauthPopupBlockedUrl('');
    try {
      const res = await api.whatsadsCockpit.createSsoTicket(targetPath, wpEmbedToken);
      const popup = window.open(res.url, '_blank', 'noopener,noreferrer');
      if (!popup || popup.closed || typeof popup.closed === 'undefined') {
        setOauthPopupBlockedUrl(res.url);
      }
    } catch {
      if (status?.whatsadsWebUrl) {
        setOauthPopupBlockedUrl(status.whatsadsWebUrl);
      } else {
        setErrorBanner(
          isFr
            ? 'Impossible d’ouvrir l’espace externe WhatsAds pour le moment.'
            : 'Unable to open WhatsAds external workspace right now.'
        );
      }
    } finally {
      setSsoOpening(false);
    }
  };

  const handleRetargetFromSeo = async () => {
    setRetargetingSeo(true);
    setErrorBanner('');
    try {
      const res = await api.whatsadsCockpit.retargetFromSeo(
        {
          siteId: resolvedPrefill?.siteId,
          sourceUrl: draft.destinationUrl || resolvedPrefill?.sourceUrl,
          title: draft.title || resolvedPrefill?.title,
          focusKeyword: resolvedPrefill?.focusKeyword,
          seoScore: resolvedPrefill?.seoScore,
          productPrice: resolvedPrefill?.productPrice,
          currency: draft.budgetCurrency,
          excerpt: resolvedPrefill?.excerpt,
        },
        wpEmbedToken
      );
      const sug = (res.suggestion || {}) as Record<string, unknown>;
      updateDraft({
        title: typeof sug.title === 'string' && sug.title ? sug.title : draft.title,
        hookText: typeof sug.hookText === 'string' && sug.hookText ? sug.hookText : typeof sug.hook === 'string' ? sug.hook : draft.hookText,
        targetInterests: typeof sug.targetInterests === 'string' && sug.targetInterests ? sug.targetInterests : draft.targetInterests,
        targetCountries: typeof sug.targetCountries === 'string' && sug.targetCountries ? sug.targetCountries : draft.targetCountries,
        ctaLabel: typeof sug.ctaLabel === 'string' && sug.ctaLabel ? sug.ctaLabel : draft.ctaLabel,
        sources: Array.isArray(sug.sources) && sug.sources.length ? (sug.sources as WhatsAdsCampaignSource[]) : draft.sources,
      });
      setNoticeBanner(isFr ? 'Angle SEO et ciblage optimisés depuis Genuis SEO.' : 'SEO angle & targeting applied.');
    } catch (err) {
      setErrorBanner(
        err instanceof Error
          ? err.message
          : isFr ? 'Retargeting SEO indisponible pour le moment.' : 'SEO retargeting is currently unavailable.'
      );
    } finally {
      setRetargetingSeo(false);
    }
  };

  const handleResetPrefill = () => {
    draftDirtyRef.current = true;
    sessionDraftCache.delete(contextKey);
    const fresh = buildInitialDraft(contextKey, resolvedPrefill, lang);
    sessionDraftCache.set(contextKey, fresh);
    setDraft(fresh);
    setNoticeBanner(isFr ? 'Champs réinitialisés.' : 'Fields reset.');
  };

  const handleDuplicateCampaign = (camp: WhatsAdsCampaignRecord) => {
    const cur = (camp.budgetCurrency || draft.budgetCurrency || 'USD').toUpperCase();
    const safeCur = MIN_BUDGET_BY_CURRENCY[cur] ? cur : 'USD';
    updateDraft({
      title: isFr ? `Copie — ${camp.title}` : `Copy — ${camp.title}`,
      destinationUrl: camp.destinationUrl || draft.destinationUrl,
      sources: camp.sources?.length ? camp.sources : draft.sources,
      objective: (camp.objective as WhatsAdsCampaignObjective) || draft.objective,
      budgetCurrency: safeCur,
      budgetAmount: Math.max(getMinBudget(safeCur), Number(camp.budgetAmount || draft.budgetAmount)),
    });
    setNoticeBanner(
      isFr
        ? 'Paramètres copiés dans le constructeur — vérifiez puis lancez la campagne.'
        : 'Campaign settings loaded into builder — review and launch.'
    );
  };

  const handleUploadMediaFile = async (slot: MediaSlotKey, file?: File | null) => {
    if (!file) return;
    setErrorBanner('');
    if (!/^image\/(jpeg|png|webp|gif)$/i.test(file.type)) {
      setErrorBanner(
        isFr ? 'Formats d’image supportés : JPEG, PNG, WebP ou GIF.' : 'Supported image formats: JPEG, PNG, WebP or GIF.'
      );
      return;
    }
    if (file.size > 8 * 1024 * 1024) {
      setErrorBanner(isFr ? 'Taille maximale autorisée : 8 Mo.' : 'Maximum allowed image size: 8 MB.');
      return;
    }
    setUploadingSlot(slot);
    try {
      const res = await api.whatsadsCockpit.uploadMedia(file, wpEmbedToken);
      updateDraft({ [slot]: res.publicUrl });
      setNoticeBanner(
        isFr
          ? `Image téléversée${res.savedPct ? ` (${res.savedPct}% optimisée)` : ''}.`
          : `Image uploaded${res.savedPct ? ` (${res.savedPct}% optimized)` : ''}.`
      );
    } catch (err) {
      setErrorBanner(
        err instanceof Error
          ? err.message
          : isFr ? 'Échec du téléversement de l’image.' : 'Image upload failed.'
      );
    } finally {
      setUploadingSlot(null);
    }
  };

  const openStudioForSlot = (slot: MediaSlotKey) => {
    setStudioSlot(slot);
    setStudioVariants([]);
    if (!studioPrompt) {
      const baseTitle = draft.title || resolvedPrefill?.title || (isFr ? 'Mon offre' : 'My offer');
      const kw = resolvedPrefill?.focusKeyword ? ` · ${resolvedPrefill.focusKeyword}` : '';
      const price = resolvedPrefill?.productPrice ? ` · ${resolvedPrefill.productPrice}` : '';
      setStudioPrompt(
        isFr
          ? `Visuel publicitaire net et attractif pour "${baseTitle}"${kw}${price}, fond épuré studio, lisible sur mobile.`
          : `Clean high-converting ad creative for "${baseTitle}"${kw}${price}, minimalist studio backdrop, mobile-ready.`
      );
    }
  };

  const handleGenerateStudio = async () => {
    if (!studioSlot || !studioPrompt.trim()) return;
    setStudioGenerating(true);
    setErrorBanner('');
    try {
      const aspectRatio =
        studioSlot === 'storyMediaUrl' ? '9:16' : studioSlot === 'bannerMediaUrl' ? '16:9' : '1:1';
      const res = await api.whatsadsCockpit.generateStudioMedia(
        {
          prompt: studioPrompt.trim(),
          aspectRatio,
          style: studioStyle,
          title: draft.title,
          destinationUrl: draft.destinationUrl,
          focusKeyword: resolvedPrefill?.focusKeyword,
          productPrice: resolvedPrefill?.productPrice,
          variantsCount: 3,
        },
        wpEmbedToken
      );
      setStudioVariants(res.variants || []);
      if (!res.variants?.length) {
        setErrorBanner(isFr ? 'Aucun visuel retourné par Studio Créa.' : 'No variants returned by Studio Créa.');
      }
    } catch (err) {
      setErrorBanner(
        err instanceof Error ? err.message : isFr ? 'Erreur Studio Créa.' : 'Studio Créa error.'
      );
    } finally {
      setStudioGenerating(false);
    }
  };

  const launchPreparedIntent = async (intentType: 'campaign' | 'storefront') => {
    setErrorBanner('');
    const cleanUrl = draft.destinationUrl.trim();
    if (!draft.title.trim() || !cleanUrl || draft.sources.length === 0) {
      setErrorBanner(
        isFr
          ? 'Renseignez le titre, l’URL de destination et au moins une source publicitaire.'
          : 'Please provide campaign title, destination URL, and at least one channel.'
      );
      return;
    }
    if (!isHttpUrl(cleanUrl)) {
      setErrorBanner(
        isFr
          ? 'L’URL de destination doit commencer par https:// ou http://.'
          : 'Destination URL must start with https:// or http://.'
      );
      return;
    }
    const minBudget = getMinBudget(draft.budgetCurrency);
    if (intentType === 'campaign' && Number(draft.budgetAmount) < minBudget) {
      setErrorBanner(
        isFr
          ? `Budget minimum requis : ${minBudget} ${draft.budgetCurrency}.`
          : `Minimum required budget: ${minBudget} ${draft.budgetCurrency}.`
      );
      return;
    }

    const rawMediaEntries: Array<{ slot: string; url: string }> = [
      draft.primaryMediaUrl.trim() ? { slot: 'primary', url: draft.primaryMediaUrl.trim() } : null,
      draft.storyMediaUrl.trim() ? { slot: 'story', url: draft.storyMediaUrl.trim() } : null,
      draft.bannerMediaUrl.trim() ? { slot: 'banner', url: draft.bannerMediaUrl.trim() } : null,
    ].filter(Boolean) as Array<{ slot: string; url: string }>;

    const invalidMedia = rawMediaEntries.find((m) => !isHttpUrl(m.url));
    if (invalidMedia) {
      setErrorBanner(
        isFr
          ? 'Chaque URL de média doit être une adresse valide commençant par https:// ou http://.'
          : 'Each media URL must start with https:// or http://.'
      );
      return;
    }

    if (intentType === 'storefront') setPreparingStorefront(true);
    else setPreparingCheckout(true);

    try {
      const res = await api.whatsadsCockpit.prepareCampaign(
        {
          intentType,
          title: draft.title.trim(),
          destinationUrl: cleanUrl,
          sources: draft.sources,
          objective: draft.objective,
          hookText: draft.hookText.trim(),
          ctaLabel: draft.ctaLabel.trim(),
          targetCountries: draft.targetCountries.trim(),
          targetInterests: draft.targetInterests.trim(),
          targetLanguage: draft.targetLanguage,
          budgetAmount: Number(draft.budgetAmount),
          budgetCurrency: draft.budgetCurrency,
          durationDays: Number(draft.durationDays),
          mediaAssets: rawMediaEntries,
        },
        wpEmbedToken
      );
      if (!res.checkoutUrl) {
        throw new Error(isFr ? 'URL de validation WhatsAds manquante.' : 'Missing WhatsAds checkout URL.');
      }
      setCheckoutFrame({
        intentId: res.intentId,
        kind: intentType === 'storefront' ? 'storefront' : res.kind,
        url: res.checkoutUrl,
        origin: res.whatsadsOrigin,
      });
    } catch (err) {
      setErrorBanner(
        err instanceof Error
          ? err.message
          : isFr ? 'Échec de préparation de la campagne.' : 'Failed to prepare campaign.'
      );
    } finally {
      setPreparingCheckout(false);
      setPreparingStorefront(false);
    }
  };

  const handlePrepareAndCheckout = async (e: React.FormEvent) => {
    e.preventDefault();
    await launchPreparedIntent('campaign');
  };

  const handleDecideProposal = async (proposalId: string, decision: 'approve' | 'reject') => {
    setDecidingProposalId(proposalId);
    try {
      await api.whatsadsCockpit.decideAutopilotProposal(proposalId, decision, undefined, wpEmbedToken);
      setProposals((prev) =>
        prev.map((p) => (p.id === proposalId ? { ...p, status: decision === 'approve' ? 'approved' : 'rejected' } : p))
      );
      setNoticeBanner(
        decision === 'approve'
          ? isFr
            ? 'Recommandation Autopilot appliquée.'
            : 'Autopilot recommendation approved.'
          : isFr
            ? 'Recommandation Autopilot ignorée.'
            : 'Autopilot recommendation rejected.'
      );
    } catch (err) {
      setErrorBanner(
        err instanceof Error
          ? err.message
          : isFr ? 'Décision Autopilot refusée.' : 'Autopilot decision failed.'
      );
    } finally {
      setDecidingProposalId(null);
    }
  };

  const handleRunAutopilotCheck = async () => {
    setCheckingAutopilot(true);
    try {
      await api.whatsadsCockpit.runAutopilotCheck(selectedCampaignId || undefined, wpEmbedToken);
      const propRes = await api.whatsadsCockpit.listAutopilotProposals(wpEmbedToken);
      setProposals(propRes.proposals || []);
    } catch (err) {
      setErrorBanner(
        err instanceof Error
          ? err.message
          : isFr ? 'Analyse Autopilot indisponible.' : 'Autopilot check unavailable.'
      );
    } finally {
      setCheckingAutopilot(false);
    }
  };

  const filteredCampaigns = useMemo(() => {
    return campaigns.filter((c) => {
      if (campaignFilter !== 'all' && c.status !== campaignFilter) return false;
      if (campaignSearch.trim()) {
        const q = campaignSearch.toLowerCase();
        if (!c.title.toLowerCase().includes(q) && !(c.destinationUrl || '').toLowerCase().includes(q)) return false;
      }
      return true;
    });
  }, [campaigns, campaignFilter, campaignSearch]);

  const comparativeChart = useMemo(() => buildComparativeChartPoints(selectedCampaignStats), [selectedCampaignStats]);

  if (!open) return null;

  const isHttpsTarget = /^https:\/\//i.test(draft.destinationUrl || '');
  const hasMedia = Boolean(draft.primaryMediaUrl || draft.storyMediaUrl || draft.bannerMediaUrl);

  return (
    <div
      className={
        embeddedMode
          ? 'fixed inset-0 z-50 bg-slate-50 dark:bg-[#0B111C] flex flex-col overflow-hidden'
          : 'fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-sm sm:p-4'
      }
      role="dialog"
      aria-modal="true"
      aria-label="WhatsAds Campaign Cockpit"
      onClick={() => {
        if (!embeddedMode && !preparingCheckout) handleClose();
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={
          embeddedMode
            ? 'w-full h-full flex flex-col bg-white dark:bg-[#0F1623] text-slate-900 dark:text-slate-100 overflow-hidden'
            : 'w-full h-full sm:w-[94vw] sm:h-[92vh] sm:max-w-[1600px] sm:rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] text-slate-900 dark:text-slate-100 shadow-2xl flex flex-col overflow-hidden'
        }
      >
        {/* COMPACT COCKPIT HEADER */}
        <header className="px-4 sm:px-6 py-3 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <div className="flex items-center gap-2.5">
              <h2 className="font-display text-base sm:text-lg font-bold tracking-tight text-slate-900 dark:text-white whitespace-nowrap truncate">
                WhatsAds Campaign Cockpit
              </h2>
            </div>
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              <span className={status?.connected ? 'text-emerald-600 dark:text-emerald-400 font-medium' : 'text-amber-600 dark:text-amber-400 font-medium'}>
                {loadingStatus
                  ? isFr ? 'Vérification…' : 'Checking…'
                  : status?.connected
                    ? isFr ? 'Connecté (OAuth PKCE)' : 'Connected (OAuth PKCE)'
                    : status?.needsReauth
                      ? isFr ? 'Session expirée' : 'Session expired'
                      : isFr ? 'Non connecté' : 'Not connected'}
              </span>
              {status?.accountLabel && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="truncate max-w-[200px]">{status.accountLabel}</span>
                </>
              )}
              {status?.wallet && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="inline-flex items-center gap-1 font-mono tabular-nums text-slate-700 dark:text-slate-200 font-medium">
                    <Wallet className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                    {status.wallet.balance.toFixed(2)} {status.wallet.currency}
                  </span>
                </>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0 flex-wrap">
            {onOpenExplorer && <ExplorerButton variant="solid" onClick={onOpenExplorer} />}
            {status?.connected && (
              <>
                <button
                  type="button"
                  onClick={() => handleStartOAuth(true)}
                  className="min-h-[38px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap shrink-0 inline-flex items-center gap-1.5"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>{isFr ? 'Reconnecter' : 'Reconnect'}</span>
                </button>
                <button
                  type="button"
                  onClick={handleRevokeOAuth}
                  className="min-h-[38px] px-3 rounded-lg border border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-500 hover:text-rose-600 dark:hover:text-rose-400 whitespace-nowrap shrink-0"
                >
                  {isFr ? 'Délier' : 'Disconnect'}
                </button>
              </>
            )}
            <button
              type="button"
              disabled={ssoOpening}
              onClick={() => handleOpenExternalSso('/dashboard')}
              className="min-h-[38px] px-3.5 rounded-lg bg-slate-900 dark:bg-slate-800 hover:bg-slate-800 dark:hover:bg-slate-700 text-white text-xs font-medium whitespace-nowrap shrink-0 inline-flex items-center gap-1.5"
            >
              <span>{isFr ? 'Ouvrir dans WhatsAds' : 'Open in WhatsAds'}</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={handleClose}
              aria-label={isFr ? 'Fermer' : 'Close'}
              className="min-h-[38px] min-w-[38px] inline-flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-800 text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </header>

        {/* INLINE FEEDBACK & POPUP RECOVERY */}
        {(errorBanner || noticeBanner || oauthPopupBlockedUrl) && (
          <div className="px-4 sm:px-6 pt-3 space-y-2 shrink-0">
            {oauthPopupBlockedUrl && (
              <div className="rounded-xl border border-amber-300 dark:border-amber-700/60 bg-amber-50 dark:bg-amber-950/30 px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs">
                <span className="text-amber-900 dark:text-amber-200">
                  {isFr
                    ? 'Votre navigateur a bloqué l’ouverture de la fenêtre WhatsAds. Cliquez ci-contre pour continuer — votre brouillon restera intact.'
                    : 'Your browser blocked the external WhatsAds window. Open it below to continue without losing your draft.'}
                </span>
                <a
                  href={oauthPopupBlockedUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-[34px] px-3 rounded-lg bg-amber-600 text-white font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
                >
                  <span>{isFr ? 'Autoriser l’ouverture' : 'Allow popup'}</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>
            )}
            {errorBanner && (
              <div className="rounded-xl border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/30 px-4 py-2.5 flex items-center justify-between gap-3 text-xs text-rose-800 dark:text-rose-200">
                <span className="inline-flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{errorBanner}</span>
                </span>
                <button type="button" onClick={() => setErrorBanner('')} className="text-rose-600 hover:underline shrink-0">
                  {isFr ? 'Masquer' : 'Dismiss'}
                </button>
              </div>
            )}
            {noticeBanner && (
              <div className="rounded-xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50 dark:bg-emerald-950/30 px-4 py-2.5 flex items-center justify-between gap-3 text-xs text-emerald-800 dark:text-emerald-200">
                <span className="inline-flex items-center gap-2">
                  <Check className="w-4 h-4 shrink-0" />
                  <span>{noticeBanner}</span>
                </span>
                <button type="button" onClick={() => setNoticeBanner('')} className="text-emerald-700 hover:underline shrink-0">
                  OK
                </button>
              </div>
            )}
          </div>
        )}

        {/* BODY CONTAINER */}
        <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
          {loadingStatus ? (
            /* SKELETON */
            <div className="p-6 space-y-5 animate-pulse flex-1 overflow-y-auto">
              <div className="h-14 rounded-xl bg-slate-100 dark:bg-slate-800/70" />
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
                <div className="lg:col-span-2 h-80 rounded-xl bg-slate-100 dark:bg-slate-800/70" />
                <div className="h-80 rounded-xl bg-slate-100 dark:bg-slate-800/70" />
              </div>
              <div className="h-44 rounded-xl bg-slate-100 dark:bg-slate-800/70" />
            </div>
          ) : !status?.connected ? (
            /* SMART AUTH MINIMALIST 3-BENEFIT ONBOARDING */
            <div className="flex-1 overflow-y-auto flex items-center justify-center p-6">
              <div className="max-w-xl w-full rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1320] p-6 sm:p-8 space-y-6">
                <div className="space-y-2">
                  <p className="text-xs font-medium text-teal-600 dark:text-teal-400">
                    {status?.needsReauth
                      ? isFr
                        ? 'Reconnexion sécurisée · Brouillon conservé'
                        : 'Secure Reconnect · Draft preserved'
                      : 'OAuth 2.0 PKCE S256'}
                  </p>
                  <h3 className="font-display text-xl sm:text-2xl font-bold text-slate-900 dark:text-white [text-wrap:balance]">
                    {status?.needsReauth
                      ? isFr
                        ? 'Votre session WhatsAds a expiré — reconnectez-vous en un clic'
                        : 'Your WhatsAds session expired — reconnect in one click'
                      : isFr
                        ? 'Lancez et pilotez vos campagnes WhatsAds sans quitter WordPress ni Genuis SEO'
                        : 'Launch and monitor WhatsAds campaigns without leaving Genuis SEO or WordPress'}
                  </h3>
                  <p className="text-sm text-slate-600 dark:text-slate-400">
                    {isFr
                      ? 'Liaison chiffrée côté serveur Genuis SEO. Aucun secret OAuth n’est jamais exposé côté navigateur ni sur vos sites WordPress.'
                      : 'Encrypted server-side PKCE linkage. Zero OAuth secrets are ever exposed to the browser or WordPress.'}
                  </p>
                </div>

                <ul className="space-y-3 text-sm text-slate-700 dark:text-slate-300 border-y border-slate-100 dark:border-slate-800/80 py-5">
                  <li className="flex items-start gap-3">
                    <span className="font-mono text-xs text-teal-600 dark:text-teal-400 pt-0.5">01</span>
                    <span>
                      <strong className="text-slate-900 dark:text-white">
                        {isFr ? 'Diffusion multi-sources & Studio Créa :' : 'Multi-channel launch & Studio Créa:'}
                      </strong>{' '}
                      {isFr
                        ? 'WhatsApp Statut/Chaîne, TikTok, YouTube, Facebook, Instagram, Telegram et Web avec génération visuelle intégrée.'
                        : 'WhatsApp Status/Channel, TikTok, YouTube, Facebook, Instagram, Telegram and Web with integrated visual creation.'}
                    </span>
                  </li>
                  <li className="flex items-start gap-3">
                    <span className="font-mono text-xs text-teal-600 dark:text-teal-400 pt-0.5">02</span>
                    <span>
                      <strong className="text-slate-900 dark:text-white">
                        {isFr ? 'Pré-remplissage SEO & WooCommerce :' : 'SEO & WooCommerce auto-prefill:'}
                      </strong>{' '}
                      {isFr
                        ? 'titre, URL cible, prix produit et angle de retargeting SEO pré-chargés automatiquement avec prédiction WORTH en direct.'
                        : 'target URL, product price, and SEO retargeting angles pre-filled automatically with live WORTH prediction.'}
                    </span>
                  </li>
                  <li className="flex items-start gap-3">
                    <span className="font-mono text-xs text-teal-600 dark:text-teal-400 pt-0.5">03</span>
                    <span>
                      <strong className="text-slate-900 dark:text-white">
                        {isFr ? 'Paiement séquestre vérifié & Autopilot :' : 'Escrow-verified checkout & Autopilot:'}
                      </strong>{' '}
                      {isFr
                        ? 'validation PIN/OTP/Passkey dans WhatsAds sans aucun débit silencieux, suivie des recommandations Autopilot en 1 clic.'
                        : 'explicit PIN/OTP/Passkey checkout inside the modal with zero silent charges plus 1-click Autopilot optimization.'}
                    </span>
                  </li>
                </ul>

                {resolvedPrefill?.title && (
                  <div className="rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200/80 dark:border-slate-800 p-3.5 text-xs text-slate-600 dark:text-slate-400">
                    <span className="font-medium text-slate-900 dark:text-white">
                      {isFr ? 'Contexte prêt à promouvoir :' : 'Ready context:'}
                    </span>{' '}
                    {resolvedPrefill.title}
                    {resolvedPrefill.productPrice ? ` · ${resolvedPrefill.productPrice}` : ''}
                    {resolvedPrefill.sourceUrl ? ` · ${resolvedPrefill.sourceUrl}` : ''}
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    disabled={oauthStarting}
                    onClick={() => handleStartOAuth(Boolean(status?.needsReauth))}
                    className="min-h-[44px] px-5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-sm font-semibold inline-flex items-center gap-2 whitespace-nowrap disabled:opacity-60"
                  >
                    {oauthStarting ? <Loader2 className="w-4 h-4 animate-spin" /> : <ShieldCheck className="w-4 h-4" />}
                    <span>
                      {status?.needsReauth
                        ? isFr
                          ? 'Reconnecter mon compte WhatsAds'
                          : 'Reconnect my WhatsAds account'
                        : isFr
                          ? 'Connecter mon compte WhatsAds'
                          : 'Connect my WhatsAds account'}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={refreshCockpitStatus}
                    className="min-h-[44px] px-4 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
                  >
                    {isFr ? 'Vérifier le statut' : 'Refresh status'}
                  </button>
                </div>
              </div>
            </div>
          ) : (
            /* CONNECTED CAMPAIGN COCKPIT (TOP: BUILDER / CHECKOUT, BOTTOM: PILOTAGE & STATS) */
            <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
              {/* UPPER SECTION */}
              <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-6 space-y-5 relative">
                {checkoutFrame ? (
                  /* EMBEDDED ESCROW CHECKOUT / STOREFRONT FRAME */
                  <div className="h-full min-h-[460px] flex flex-col rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden bg-white dark:bg-[#0D1320]">
                    <div className="px-4 py-2.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 bg-slate-50 dark:bg-slate-900/70">
                      <div className="text-xs">
                        <span className="font-semibold text-slate-900 dark:text-white">
                          {checkoutFrame.kind === 'storefront'
                            ? isFr ? 'Finalisation Vitrine WhatsAds' : 'WhatsAds Storefront Setup'
                            : isFr ? 'Validation séquestre sécurisée (PIN / OTP / Passkey)' : 'Secure Escrow Checkout (PIN / OTP / Passkey)'}
                        </span>
                        <span className="text-slate-500 ml-2 font-mono tabular-nums">#{checkoutFrame.intentId}</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setCheckoutFrame(null)}
                        className="min-h-[34px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-800"
                      >
                        {isFr ? '← Retour au constructeur' : '← Back to builder'}
                      </button>
                    </div>
                    <iframe
                      title="WhatsAds Secure Checkout"
                      src={checkoutFrame.url}
                      className="w-full flex-1 min-h-[420px] border-0 bg-white"
                      allow="publickey-credentials-get *; clipboard-write"
                    />
                  </div>
                ) : (
                  <>
                    {/* CONTEXT BAR + READINESS + MODE SWITCH */}
                    <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-200 dark:border-slate-800">
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-600 dark:text-slate-400">
                          <span className="font-semibold text-slate-900 dark:text-white">
                            {resolvedPrefill?.title || (isFr ? 'Nouvelle campagne WhatsAds' : 'New WhatsAds campaign')}
                          </span>
                          {resolvedPrefill?.seoScore !== undefined && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="font-mono tabular-nums">SEO {resolvedPrefill.seoScore}/100</span>
                            </>
                          )}
                          {resolvedPrefill?.focusKeyword && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span>{resolvedPrefill.focusKeyword}</span>
                            </>
                          )}
                          {resolvedPrefill?.productPrice && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
                                {resolvedPrefill.productPrice}
                              </span>
                            </>
                          )}
                        </div>
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-500">
                          <span className={isHttpsTarget ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400'}>
                            {isHttpsTarget
                              ? isFr ? 'HTTPS prêt' : 'HTTPS ready'
                              : isFr ? 'HTTPS recommandé' : 'HTTPS recommended'}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className={hasMedia ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-500'}>
                            {hasMedia
                              ? isFr ? 'Visuel prêt' : 'Creative ready'
                              : isFr ? 'Ajoutez un média ou utilisez Studio Créa' : 'Upload a visual or use Studio Créa'}
                          </span>
                          {resolvedPrefill?.trackerActive !== undefined && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className={resolvedPrefill.trackerActive ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600'}>
                                {resolvedPrefill.trackerActive
                                  ? isFr ? 'Traceur Genuis actif' : 'Genuis tracker active'
                                  : isFr ? 'Traceur Genuis en attente' : 'Genuis tracker pending'}
                              </span>
                            </>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-2 flex-wrap shrink-0">
                        {workspaceUrl && (
                          <button
                            type="button"
                            onClick={() => setUseWorkspaceIframe((v) => !v)}
                            className="min-h-[36px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
                          >
                            {useWorkspaceIframe
                              ? isFr ? 'Mode Natif Genuis SEO' : 'Genuis SEO Native Mode'
                              : isFr ? 'Workspace WhatsAds Complet' : 'Full WhatsAds Workspace'}
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={preparingStorefront}
                          onClick={() => launchPreparedIntent('storefront')}
                          className="min-h-[36px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 whitespace-nowrap"
                        >
                          {preparingStorefront ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Store className="w-3.5 h-3.5" />}
                          <span>{isFr ? 'Vitrine WhatsAds' : 'WhatsAds Storefront'}</span>
                        </button>
                        <button
                          type="button"
                          disabled={retargetingSeo}
                          onClick={handleRetargetFromSeo}
                          className="min-h-[36px] px-3 rounded-lg border border-teal-600/40 text-teal-700 dark:text-teal-300 text-xs font-medium hover:bg-teal-50 dark:hover:bg-teal-950/30 inline-flex items-center gap-1.5 whitespace-nowrap"
                        >
                          {retargetingSeo ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                          <span>{isFr ? 'Retarget SEO' : 'SEO Retarget'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={handleResetPrefill}
                          className="min-h-[36px] px-3 rounded-lg border border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 whitespace-nowrap"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          <span>{isFr ? 'Réinitialiser' : 'Reset'}</span>
                        </button>
                      </div>
                    </div>

                    {useWorkspaceIframe && workspaceUrl ? (
                      /* FEATURE-FLAGGED /bridge/workspace FULL IFRAME EMBED */
                      <div className="rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden bg-white min-h-[460px] flex flex-col">
                        <iframe
                          title="WhatsAds Workspace Embed"
                          src={workspaceUrl}
                          className="w-full h-[520px] border-0"
                          allow="clipboard-write"
                        />
                      </div>
                    ) : (
                      /* NATIVE MULTI-SOURCE CAMPAIGN BUILDER + STUDIO CRÉA + PREDICT WORTH */
                      <form onSubmit={handlePrepareAndCheckout} className="grid grid-cols-1 xl:grid-cols-12 gap-6">
                        {/* LEFT 8 COLS: FORM */}
                        <div className="xl:col-span-8 space-y-5">
                          {/* Multi-source selector */}
                          <div className="space-y-2">
                            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                              {isFr ? 'Canaux & sources de diffusion' : 'Campaign channels & sources'}
                            </label>
                            <div className="flex flex-wrap gap-2">
                              {ALL_SOURCES.map((src) => {
                                const active = draft.sources.includes(src.id);
                                return (
                                  <button
                                    key={src.id}
                                    type="button"
                                    onClick={() => {
                                      const next = active
                                        ? draft.sources.filter((s) => s !== src.id)
                                        : [...draft.sources, src.id];
                                      if (next.length > 0) updateDraft({ sources: next });
                                    }}
                                    className={`min-h-[38px] px-3 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap ${
                                      active
                                        ? 'border-teal-600 bg-teal-600 text-white'
                                        : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 text-slate-700 dark:text-slate-300 hover:border-slate-300'
                                    }`}
                                  >
                                    {isFr ? src.labelFr : src.labelEn}
                                  </button>
                                );
                              })}
                            </div>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <div>
                              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                                {isFr ? 'Titre de la campagne' : 'Campaign title'}
                              </label>
                              <input
                                type="text"
                                required
                                value={draft.title}
                                onChange={(e) => updateDraft({ title: e.target.value })}
                                placeholder={isFr ? 'Ex. Lancement Collection Automne' : 'Ex. Autumn Launch Campaign'}
                                className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                              />
                            </div>
                            <div>
                              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                                {isFr ? 'URL de destination (page ou produit)' : 'Destination URL'}
                              </label>
                              <input
                                type="url"
                                required
                                value={draft.destinationUrl}
                                onChange={(e) => updateDraft({ destinationUrl: e.target.value })}
                                placeholder="https://votre-site.com/produit"
                                className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm font-mono"
                              />
                            </div>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                            <div>
                              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                                {isFr ? 'Objectif publicitaire' : 'Campaign objective'}
                              </label>
                              <select
                                value={draft.objective}
                                onChange={(e) => updateDraft({ objective: e.target.value as WhatsAdsCampaignObjective })}
                                className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                              >
                                {OBJECTIVES.map((o) => (
                                  <option key={o.id} value={o.id}>
                                    {isFr ? o.labelFr : o.labelEn}
                                  </option>
                                ))}
                              </select>
                            </div>
                            <div>
                              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                                {isFr ? 'Budget total' : 'Total budget'}
                              </label>
                              <div className="flex gap-2">
                                <input
                                  type="number"
                                  min={getMinBudget(draft.budgetCurrency)}
                                  max={getMaxBudget(draft.budgetCurrency)}
                                  value={draft.budgetAmount}
                                  onChange={(e) =>
                                    updateDraft({ budgetAmount: Math.max(0, Number(e.target.value || 0)) })
                                  }
                                  className="flex-1 min-h-[42px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm font-mono tabular-nums"
                                />
                                <select
                                  value={draft.budgetCurrency}
                                  onChange={(e) => {
                                    const nextCur = e.target.value;
                                    const nextMin = getMinBudget(nextCur);
                                    updateDraft({
                                      budgetCurrency: nextCur,
                                      budgetAmount: draft.budgetAmount < nextMin ? nextMin : draft.budgetAmount,
                                    });
                                  }}
                                  className="w-24 min-h-[42px] px-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono"
                                >
                                  <option value="USD">USD</option>
                                  <option value="EUR">EUR</option>
                                  <option value="XOF">XOF</option>
                                </select>
                              </div>
                              <p className="text-[11px] text-slate-400 mt-1 font-mono tabular-nums">
                                {isFr ? 'Min :' : 'Min:'} {getMinBudget(draft.budgetCurrency)} {draft.budgetCurrency}
                              </p>
                            </div>
                            <div>
                              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                                {isFr ? 'Durée (jours)' : 'Duration (days)'}
                              </label>
                              <input
                                type="number"
                                min={1}
                                max={90}
                                value={draft.durationDays}
                                onChange={(e) => updateDraft({ durationDays: Math.max(1, Number(e.target.value || 1)) })}
                                className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm font-mono tabular-nums"
                              />
                            </div>
                          </div>

                          <div>
                            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                              {isFr ? 'Accroche & message publicitaire' : 'Ad headline & hook copy'}
                            </label>
                            <textarea
                              rows={2}
                              value={draft.hookText}
                              onChange={(e) => updateDraft({ hookText: e.target.value })}
                              placeholder={isFr ? 'Accroche claire orientée bénéfice client et appel à l’action…' : 'Compelling customer-focused ad hook…'}
                              className="w-full p-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                            />
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                            <div>
                              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                                {isFr ? 'Pays cibles (ISO)' : 'Target countries'}
                              </label>
                              <input
                                type="text"
                                value={draft.targetCountries}
                                onChange={(e) => updateDraft({ targetCountries: e.target.value })}
                                placeholder="BJ, CI, SN, FR"
                                className="w-full min-h-[40px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono"
                              />
                            </div>
                            <div>
                              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                                {isFr ? 'Audience & centres d’intérêt' : 'Audience & interests'}
                              </label>
                              <input
                                type="text"
                                value={draft.targetInterests}
                                onChange={(e) => updateDraft({ targetInterests: e.target.value })}
                                className="w-full min-h-[40px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                              />
                            </div>
                            <div>
                              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                                {isFr ? 'Bouton CTA' : 'CTA label'}
                              </label>
                              <input
                                type="text"
                                value={draft.ctaLabel}
                                onChange={(e) => updateDraft({ ctaLabel: e.target.value })}
                                className="w-full min-h-[40px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                              />
                            </div>
                          </div>

                          {/* MEDIA FIELDS WITH « MÉDIA STUDIO CRÉA » BUTTON RIGHT IN FRONT OF EACH FIELD */}
                          <div className="space-y-3 pt-2 border-t border-slate-200 dark:border-slate-800">
                            <p className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                              {isFr ? 'Médias créatifs & accès direct Studio Créa' : 'Creative media & Studio Créa direct access'}
                            </p>
                            {([
                              { key: 'primaryMediaUrl', label: isFr ? 'Visuel principal (1:1 / 4:5 Feed)' : 'Primary creative (1:1 / 4:5 Feed)' },
                              { key: 'storyMediaUrl', label: isFr ? 'Visuel vertical (9:16 WhatsApp Statut / TikTok)' : 'Vertical creative (9:16 Status / TikTok)' },
                              { key: 'bannerMediaUrl', label: isFr ? 'Bannière paysage (16:9 YouTube / Web)' : 'Landscape banner (16:9 YouTube / Web)' },
                            ] as const).map((slot) => (
                              <div key={slot.key} className="space-y-1">
                                <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400">
                                  {slot.label}
                                </label>
                                <div className="flex flex-wrap sm:flex-nowrap items-center gap-2">
                                  <button
                                    type="button"
                                    onClick={() => openStudioForSlot(slot.key)}
                                    className="min-h-[40px] px-3 rounded-xl bg-teal-50 dark:bg-teal-950/50 border border-teal-300 dark:border-teal-800 text-teal-800 dark:text-teal-200 text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-teal-100 dark:hover:bg-teal-900/50 whitespace-nowrap shrink-0"
                                  >
                                    <Wand2 className="w-3.5 h-3.5" />
                                    <span>{isFr ? 'Média Studio Créa' : 'Studio Créa Media'}</span>
                                  </button>
                                  <label
                                    className={`min-h-[40px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 text-xs font-medium inline-flex items-center gap-1.5 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer ${
                                      uploadingSlot === slot.key ? 'opacity-60 pointer-events-none' : ''
                                    }`}
                                  >
                                    {uploadingSlot === slot.key ? (
                                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                    ) : (
                                      <Upload className="w-3.5 h-3.5" />
                                    )}
                                    <span>{isFr ? 'Importer' : 'Upload'}</span>
                                    <input
                                      type="file"
                                      accept="image/jpeg,image/png,image/webp,image/gif"
                                      className="sr-only"
                                      onChange={(e) => {
                                        const f = e.target.files?.[0];
                                        e.target.value = '';
                                        void handleUploadMediaFile(slot.key, f);
                                      }}
                                    />
                                  </label>
                                  <input
                                    type="url"
                                    value={draft[slot.key]}
                                    onChange={(e) => updateDraft({ [slot.key]: e.target.value })}
                                    placeholder="https://..."
                                    className="flex-1 min-w-[180px] min-h-[40px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono"
                                  />
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>

                        {/* RIGHT 4 COLS: LIVE WORTH PREDICTION + SUMMARY + SUBMIT */}
                        <div className="xl:col-span-4 space-y-4">
                          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0B111C] p-4 space-y-4">
                            <div className="flex items-center justify-between">
                              <h4 className="text-xs font-semibold text-slate-900 dark:text-white">
                                {isFr ? 'Prédiction WORTH en temps réel' : 'Live WORTH Prediction'}
                              </h4>
                              {predictingWorth && <Loader2 className="w-3.5 h-3.5 animate-spin text-teal-600" />}
                            </div>

                            {worthPrediction ? (
                              <div className="grid grid-cols-2 gap-3">
                                <div className="py-2 border-b border-slate-200/80 dark:border-slate-800">
                                  <p className="text-[11px] text-slate-500">{isFr ? 'Vues vérifiées WORTH' : 'WORTH Verified Views'}</p>
                                  <p className="text-base font-bold font-mono tabular-nums text-teal-600 dark:text-teal-400">
                                    {worthPrediction.estimatedVerifiedWorthViews.toLocaleString()}
                                  </p>
                                </div>
                                <div className="py-2 border-b border-slate-200/80 dark:border-slate-800">
                                  <p className="text-[11px] text-slate-500">{isFr ? 'Impressions estimées' : 'Est. Impressions'}</p>
                                  <p className="text-base font-bold font-mono tabular-nums text-slate-900 dark:text-white">
                                    {worthPrediction.estimatedViews.toLocaleString()}
                                  </p>
                                </div>
                                <div className="py-2">
                                  <p className="text-[11px] text-slate-500">{isFr ? 'Clics / Leads est.' : 'Est. Clicks / Leads'}</p>
                                  <p className="text-sm font-semibold font-mono tabular-nums text-slate-900 dark:text-white">
                                    {worthPrediction.estimatedClicks.toLocaleString()} / {worthPrediction.estimatedLeads.toLocaleString()}
                                  </p>
                                </div>
                                <div className="py-2">
                                  <p className="text-[11px] text-slate-500">{isFr ? 'Coût / vue WORTH' : 'Cost / WORTH view'}</p>
                                  <p className="text-sm font-semibold font-mono tabular-nums text-slate-900 dark:text-white">
                                    {worthPrediction.estimatedCostPerVerifiedView.toFixed(4)} {worthPrediction.currency || draft.budgetCurrency}
                                  </p>
                                </div>
                              </div>
                            ) : (
                              <p className="text-xs text-slate-500 py-2">
                                {predictingWorth
                                  ? isFr ? 'Calcul de l’estimation WORTH…' : 'Calculating WORTH forecast…'
                                  : isFr
                                    ? 'Ajustez le budget, la durée ou les canaux pour obtenir la prédiction WORTH en direct.'
                                    : 'Adjust budget, duration or sources to fetch live WORTH forecast.'}
                              </p>
                            )}

                            {draft.primaryMediaUrl && (
                              <div className="rounded-lg overflow-hidden border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
                                <img
                                  src={draft.primaryMediaUrl}
                                  alt={draft.title || 'Preview'}
                                  referrerPolicy="no-referrer"
                                  className="w-full h-36 object-cover"
                                  onError={(e) => {
                                    (e.currentTarget as HTMLImageElement).style.display = 'none';
                                  }}
                                />
                              </div>
                            )}

                            <button
                              type="submit"
                              disabled={preparingCheckout}
                              className="w-full min-h-[44px] px-4 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-60"
                            >
                              {preparingCheckout ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                              <span>
                                {isFr ? 'Passer au paiement séquestre sécurisé' : 'Proceed to Secure Escrow Checkout'}
                              </span>
                            </button>
                            <p className="text-[11px] text-slate-500 text-center">
                              {isFr
                                ? 'Aucun débit automatique : la confirmation finale s’effectue par PIN/OTP/Passkey dans WhatsAds.'
                                : 'No silent billing: final authorization happens via PIN/OTP/Passkey inside WhatsAds checkout.'}
                            </p>
                          </div>
                        </div>
                      </form>
                    )}

                    {/* STUDIO CRÉA INLINE DRAWER */}
                    {studioSlot && (
                      <div className="rounded-2xl border border-teal-300 dark:border-teal-800 bg-white dark:bg-[#0D1320] p-5 space-y-4">
                        <div className="flex items-center justify-between gap-3">
                          <div>
                            <h4 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                              <ImageIcon className="w-4 h-4 text-teal-600" />
                              <span>Studio Créa WhatsAds</span>
                            </h4>
                            <p className="text-xs text-slate-500">
                              {isFr ? 'Générez des visuels optimisés pour vos campagnes et insérez-les en un clic.' : 'Generate campaign-ready visuals and insert in one click.'}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => setStudioSlot(null)}
                            className="min-h-[34px] px-3 rounded-lg border border-slate-200 dark:border-slate-700 text-xs"
                          >
                            {isFr ? 'Fermer' : 'Close'}
                          </button>
                        </div>

                        <div className="flex flex-col sm:flex-row gap-3">
                          <input
                            type="text"
                            value={studioPrompt}
                            onChange={(e) => setStudioPrompt(e.target.value)}
                            placeholder={isFr ? 'Décrivez le visuel publicitaire souhaité…' : 'Describe your ad visual…'}
                            className="flex-1 min-h-[42px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                          />
                          <select
                            value={studioStyle}
                            onChange={(e) => setStudioStyle(e.target.value)}
                            className="min-h-[42px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                          >
                            <option value="commercial_clean">{isFr ? 'Studio Commercial' : 'Commercial Studio'}</option>
                            <option value="editorial_contrast">{isFr ? 'Éditorial Contraste' : 'Editorial Contrast'}</option>
                            <option value="minimal_product">{isFr ? 'Produit Minimaliste' : 'Minimalist Product'}</option>
                            <option value="social_vertical">{isFr ? 'Social Dynamique' : 'Dynamic Social'}</option>
                          </select>
                          <button
                            type="button"
                            disabled={studioGenerating}
                            onClick={handleGenerateStudio}
                            className="min-h-[42px] px-4 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
                          >
                            {studioGenerating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Wand2 className="w-4 h-4" />}
                            <span>{isFr ? 'Générer variantes' : 'Generate variants'}</span>
                          </button>
                        </div>

                        {studioVariants.length > 0 && (
                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2">
                            {studioVariants.map((variant) => (
                              <div
                                key={variant.id}
                                className="rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden bg-slate-50 dark:bg-slate-900/60 flex flex-col"
                              >
                                <img
                                  src={variant.thumbnailUrl || variant.url}
                                  alt={variant.headline || 'Studio Créa'}
                                  referrerPolicy="no-referrer"
                                  className="w-full h-36 object-cover"
                                />
                                <div className="p-3 flex-1 flex flex-col justify-between gap-2">
                                  <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-2">
                                    {variant.headline || variant.caption || variant.aspectRatio}
                                  </p>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      updateDraft({ [studioSlot]: variant.url });
                                      setStudioSlot(null);
                                      setNoticeBanner(isFr ? 'Visuel Studio Créa inséré.' : 'Studio Créa visual applied.');
                                    }}
                                    className="w-full min-h-[36px] rounded-lg bg-slate-900 dark:bg-teal-600 text-white text-xs font-medium"
                                  >
                                    {isFr ? 'Utiliser ce média' : 'Use this visual'}
                                  </button>
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </>
                )}
              </div>

              {/* DRAG HANDLE TO RESIZE PILOTAGE & STATS PANEL */}
              <div
                onPointerDown={handleStartStatsResize}
                role="separator"
                aria-orientation="horizontal"
                title={isFr ? 'Glisser pour redimensionner le volet' : 'Drag to resize panel'}
                className={`h-2 shrink-0 cursor-row-resize flex items-center justify-center border-t border-slate-200 dark:border-slate-800 bg-slate-100/80 dark:bg-slate-900 hover:bg-teal-100/70 dark:hover:bg-teal-950/60 transition-colors ${
                  isResizingStats ? 'bg-teal-200/70 dark:bg-teal-900/60' : ''
                }`}
              >
                <span className="w-10 h-1 rounded-full bg-slate-300 dark:bg-slate-700" />
              </div>

              {/* LOWER SECTION — COLLAPSIBLE / RESIZABLE PILOTAGE & STATS */}
              <div
                style={customStatsHeight ? { height: `${customStatsHeight}px` } : undefined}
                className={`bg-slate-50/70 dark:bg-[#0B111C] flex flex-col shrink-0 ${
                  isResizingStats ? '' : 'transition-all'
                } ${
                  customStatsHeight
                    ? ''
                    : statsPanelSize === 'collapsed'
                      ? 'h-[48px]'
                      : statsPanelSize === 'expanded'
                        ? 'h-[52vh]'
                        : 'h-[34vh] min-h-[240px]'
                }`}
              >
                <div className="px-4 sm:px-6 h-[48px] flex items-center justify-between gap-3 border-b border-slate-200/70 dark:border-slate-800 shrink-0">
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="text-xs font-bold text-slate-900 dark:text-white inline-flex items-center gap-1.5 whitespace-nowrap">
                      <Activity className="w-3.5 h-3.5 text-teal-600" />
                      <span>{isFr ? 'Pilotage, Statistiques & Autopilot' : 'Campaign Analytics & Autopilot'}</span>
                    </span>
                    <span className="text-xs font-mono tabular-nums text-slate-500">
                      {campaigns.length} {isFr ? 'campagne(s)' : 'campaign(s)'} · {proposals.filter((p) => p.status === 'pending').length} {isFr ? 'proposition(s)' : 'proposal(s)'}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleOpenExternalSso(selectedCampaignId ? `/campaigns/${encodeURIComponent(selectedCampaignId)}/analytics` : '/analytics')}
                      className="min-h-[32px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 text-[11px] font-medium text-slate-700 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-800 hidden sm:inline-flex items-center gap-1 whitespace-nowrap"
                    >
                      <span>{isFr ? 'Analyse détaillée sur WhatsAds (sans reconnexion)' : 'Detailed Analytics on WhatsAds'}</span>
                      <ArrowUpRight className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setCustomStatsHeight(null);
                        setStatsPanelSize(statsPanelSize === 'collapsed' ? 'standard' : 'collapsed');
                      }}
                      className="min-h-[32px] px-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-800"
                      title={isFr ? 'Réduire / Ouvrir' : 'Collapse / Expand'}
                    >
                      {statsPanelSize === 'collapsed' ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                    </button>
                    {statsPanelSize !== 'collapsed' && (
                      <button
                        type="button"
                        onClick={() => {
                          setCustomStatsHeight(null);
                          setStatsPanelSize(statsPanelSize === 'expanded' ? 'standard' : 'expanded');
                        }}
                        className="min-h-[32px] px-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-800"
                        title={isFr ? 'Agrandir / Normal' : 'Maximize / Restore'}
                      >
                        {statsPanelSize === 'expanded' ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
                      </button>
                    )}
                  </div>
                </div>

                {statsPanelSize !== 'collapsed' && (
                  <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:px-6 grid grid-cols-1 lg:grid-cols-12 gap-5">
                    {/* CAMPAIGNS TABLE + MINI COMPARATIVE CHART */}
                    <div className="lg:col-span-8 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-200/70 dark:bg-slate-800/80">
                          {(['all', 'active', 'moderation', 'paused', 'draft'] as const).map((stKey) => (
                            <button
                              key={stKey}
                              type="button"
                              onClick={() => setCampaignFilter(stKey)}
                              className={`px-2.5 py-1 rounded-md text-[11px] font-medium whitespace-nowrap ${
                                campaignFilter === stKey
                                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                                  : 'text-slate-600 dark:text-slate-400'
                              }`}
                            >
                              {stKey === 'all'
                                ? isFr ? 'Toutes' : 'All'
                                : stKey === 'active'
                                  ? isFr ? 'Actives' : 'Active'
                                  : stKey === 'moderation'
                                    ? isFr ? 'Modération' : 'Review'
                                    : stKey === 'paused'
                                      ? isFr ? 'En pause' : 'Paused'
                                      : isFr ? 'Brouillons' : 'Drafts'}
                            </button>
                          ))}
                        </div>
                        <div className="relative">
                          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                          <input
                            type="search"
                            value={campaignSearch}
                            onChange={(e) => setCampaignSearch(e.target.value)}
                            placeholder={isFr ? 'Filtrer les campagnes…' : 'Filter campaigns…'}
                            className="min-h-[32px] pl-8 pr-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                          />
                        </div>
                      </div>

                      {loadingCampaigns ? (
                        <div className="h-24 rounded-xl bg-slate-200/50 dark:bg-slate-800/40 animate-pulse" />
                      ) : filteredCampaigns.length === 0 ? (
                        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-5 text-xs text-slate-500">
                          {isFr
                            ? 'Aucune campagne enregistrée pour cette organisation pour le moment. Créez votre première campagne ci-dessus.'
                            : 'No campaigns found for this organization yet. Create your first campaign above.'}
                        </div>
                      ) : (
                        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] overflow-x-auto">
                          <table className="w-full text-left text-xs">
                            <thead className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                              <tr>
                                <th className="py-2 px-3 font-medium">{isFr ? 'Campagne' : 'Campaign'}</th>
                                <th className="py-2 px-2 font-medium">{isFr ? 'Statut' : 'Status'}</th>
                                <th className="py-2 px-2 font-medium text-right">Impr.</th>
                                <th className="py-2 px-2 font-medium text-right">WORTH</th>
                                <th className="py-2 px-2 font-medium text-right">{isFr ? 'Clics' : 'Clicks'}</th>
                                <th className="py-2 px-2 font-medium text-right">Leads</th>
                                <th className="py-2 px-2 font-medium text-right">{isFr ? 'Dépensé' : 'Spent'}</th>
                                <th className="py-2 px-3 font-medium text-right">{isFr ? 'Actions' : 'Actions'}</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                              {filteredCampaigns.map((camp) => (
                                <tr
                                  key={camp.id}
                                  onClick={() => setSelectedCampaignId(camp.id)}
                                  className={`cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/40 ${
                                    selectedCampaignId === camp.id ? 'bg-teal-50/60 dark:bg-teal-950/20' : ''
                                  }`}
                                >
                                  <td className="py-2 px-3 font-medium text-slate-900 dark:text-white truncate max-w-[180px]">
                                    {camp.title}
                                  </td>
                                  <td className="py-2 px-2 text-slate-600 dark:text-slate-300">{camp.status}</td>
                                  <td className="py-2 px-2 text-right font-mono tabular-nums">{camp.impressions.toLocaleString()}</td>
                                  <td className="py-2 px-2 text-right font-mono tabular-nums text-teal-600 dark:text-teal-400">
                                    {camp.worthVerifiedViews.toLocaleString()}
                                  </td>
                                  <td className="py-2 px-2 text-right font-mono tabular-nums">{camp.clicks.toLocaleString()}</td>
                                  <td className="py-2 px-2 text-right font-mono tabular-nums">{camp.leads.toLocaleString()}</td>
                                  <td className="py-2 px-2 text-right font-mono tabular-nums">
                                    {Number(camp.spentAmount || 0).toFixed(2)} {camp.budgetCurrency || 'USD'}
                                  </td>
                                  <td className="py-2 px-3 text-right whitespace-nowrap">
                                    <div className="inline-flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
                                      <button
                                        type="button"
                                        onClick={() => handleDuplicateCampaign(camp)}
                                        title={isFr ? 'Dupliquer dans le constructeur' : 'Duplicate into builder'}
                                        className="px-2 py-1 rounded-md border border-slate-200 dark:border-slate-700 text-[11px] hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1"
                                      >
                                        <Copy className="w-3 h-3" />
                                        <span className="hidden xl:inline">{isFr ? 'Dupliquer' : 'Copy'}</span>
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => handleOpenExternalSso(`/campaigns/${encodeURIComponent(camp.id)}`)}
                                        title={isFr ? 'Gérer sur WhatsAds' : 'Manage on WhatsAds'}
                                        className="px-2 py-1 rounded-md border border-slate-200 dark:border-slate-700 text-[11px] hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1"
                                      >
                                        <span>{isFr ? 'Gérer' : 'Manage'}</span>
                                        <ArrowUpRight className="w-3 h-3" />
                                      </button>
                                    </div>
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}

                      {comparativeChart && (
                        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-3">
                          <div className="flex items-center justify-between text-[11px] text-slate-500 mb-1.5">
                            <span>
                              {isFr ? 'Évolution comparative :' : 'Comparative evolution:'}{' '}
                              <strong className="text-slate-900 dark:text-white">{selectedCampaignStats?.title}</strong>
                            </span>
                            <span>{isFr ? 'Teal : Vues WORTH · Gris : Impressions' : 'Teal: WORTH views · Gray: Impressions'}</span>
                          </div>
                          <svg viewBox={`0 0 ${comparativeChart.width} ${comparativeChart.height}`} className="w-full h-24 overflow-visible">
                            <path d={comparativeChart.impPath} fill="none" stroke="currentColor" className="text-slate-300 dark:text-slate-700" strokeWidth="1.5" />
                            <path d={comparativeChart.worthPath} fill="none" stroke="currentColor" className="text-teal-600 dark:text-teal-400" strokeWidth="2.2" />
                          </svg>
                        </div>
                      )}
                    </div>

                    {/* AUTOPILOT PROPOSALS */}
                    <div className="lg:col-span-4 space-y-2.5">
                      <div className="flex items-center justify-between">
                        <h5 className="text-xs font-semibold text-slate-900 dark:text-white inline-flex items-center gap-1.5">
                          <Layers className="w-3.5 h-3.5 text-teal-600" />
                          <span>Autopilot WhatsAds</span>
                        </h5>
                        <button
                          type="button"
                          disabled={checkingAutopilot}
                          onClick={handleRunAutopilotCheck}
                          className="text-[11px] font-medium text-teal-600 dark:text-teal-400 hover:underline inline-flex items-center gap-1"
                        >
                          {checkingAutopilot && <Loader2 className="w-3 h-3 animate-spin" />}
                          <span>{isFr ? 'Actualiser' : 'Check now'}</span>
                        </button>
                      </div>

                      {proposals.length === 0 ? (
                        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-4 text-xs text-slate-500">
                          {isFr
                            ? 'Aucune recommandation Autopilot en attente pour l’instant.'
                            : 'No pending Autopilot recommendations right now.'}
                        </div>
                      ) : (
                        <div className="space-y-2">
                          {proposals.map((prop) => (
                            <div
                              key={prop.id}
                              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-3 space-y-2 text-xs"
                            >
                              <div className="flex items-start justify-between gap-2">
                                <p className="font-semibold text-slate-900 dark:text-white">{prop.title}</p>
                                <span className="text-[11px] text-slate-500 shrink-0">{prop.status}</span>
                              </div>
                              {prop.rationale && <p className="text-slate-600 dark:text-slate-400 text-[11px]">{prop.rationale}</p>}
                              {prop.status === 'pending' && (
                                <div className="flex items-center gap-2 pt-1">
                                  <button
                                    type="button"
                                    disabled={decidingProposalId === prop.id}
                                    onClick={() => handleDecideProposal(prop.id, 'approve')}
                                    className="min-h-[30px] px-2.5 rounded-lg bg-teal-600 text-white text-[11px] font-medium"
                                  >
                                    {isFr ? 'Approuver' : 'Approve'}
                                  </button>
                                  <button
                                    type="button"
                                    disabled={decidingProposalId === prop.id}
                                    onClick={() => handleDecideProposal(prop.id, 'reject')}
                                    className="min-h-[30px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 text-[11px]"
                                  >
                                    {isFr ? 'Ignorer' : 'Reject'}
                                  </button>
                                </div>
                              )}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
