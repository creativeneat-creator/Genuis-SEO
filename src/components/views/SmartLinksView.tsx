import React, { useCallback, useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import {
  Bar,
  BarChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
} from 'recharts';
import {
  Activity,
  AlertTriangle,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Download,
  ExternalLink,
  Link2,
  Megaphone,
  MessageCircle,
  Pause,
  Pencil,
  Play,
  Plus,
  QrCode,
  RefreshCw,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import type {
  DuplicateCheckResult,
  Lang,
  SiteRecord,
  SmartLinkEnriched,
  SmartLinkPlatform,
  SmartLinkRecommendation,
  SmartLinksPayload,
  WhatsAdsContextPrefill,
} from '../../../shared/types';
import { api } from '../../lib/api';
import { useNotifications } from '../../lib/notifications';

interface SmartLinksViewProps {
  lang: Lang;
  site?: SiteRecord;
  defaultCurrency?: string;
  onOpenWhatsAds?: (context?: WhatsAdsContextPrefill) => void;
}

interface PlatformMeta {
  id: SmartLinkPlatform;
  labelFr: string;
  labelEn: string;
  shortLabel: string;
  placeholderFr: string;
  placeholderEn: string;
  badgeCls: string;
  dotCls: string;
}

const PLATFORMS: PlatformMeta[] = [
  {
    id: 'whatsapp',
    labelFr: 'WhatsApp',
    labelEn: 'WhatsApp',
    shortLabel: 'WhatsApp',
    placeholderFr: 'Numéro avec indicatif (ex: +229 97 00 00 00) ou lien wa.me',
    placeholderEn: 'Phone with country code (e.g. +229 97 00 00 00) or wa.me link',
    badgeCls: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800/60',
    dotCls: 'bg-emerald-500',
  },
  {
    id: 'whatsapp_channel',
    labelFr: 'Chaîne WhatsApp',
    labelEn: 'WhatsApp Channel',
    shortLabel: 'Chaîne WA',
    placeholderFr: 'https://whatsapp.com/channel/...',
    placeholderEn: 'https://whatsapp.com/channel/...',
    badgeCls: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800/60',
    dotCls: 'bg-emerald-600',
  },
  {
    id: 'tiktok',
    labelFr: 'TikTok',
    labelEn: 'TikTok',
    shortLabel: 'TikTok',
    placeholderFr: 'https://www.tiktok.com/@votrecompte',
    placeholderEn: 'https://www.tiktok.com/@yourhandle',
    badgeCls: 'bg-slate-100 text-slate-800 border-slate-200 dark:bg-slate-800 dark:text-slate-100 dark:border-slate-700',
    dotCls: 'bg-slate-900 dark:bg-slate-200',
  },
  {
    id: 'facebook',
    labelFr: 'Facebook',
    labelEn: 'Facebook',
    shortLabel: 'Facebook',
    placeholderFr: 'https://www.facebook.com/votrepage',
    placeholderEn: 'https://www.facebook.com/yourpage',
    badgeCls: 'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/50 dark:text-blue-300 dark:border-blue-800/60',
    dotCls: 'bg-blue-600',
  },
  {
    id: 'instagram',
    labelFr: 'Instagram',
    labelEn: 'Instagram',
    shortLabel: 'Instagram',
    placeholderFr: 'https://www.instagram.com/votrecompte',
    placeholderEn: 'https://www.instagram.com/yourhandle',
    badgeCls: 'bg-pink-50 text-pink-700 border-pink-200 dark:bg-pink-950/50 dark:text-pink-300 dark:border-pink-800/60',
    dotCls: 'bg-pink-500',
  },
  {
    id: 'x',
    labelFr: 'X (Twitter)',
    labelEn: 'X (Twitter)',
    shortLabel: 'X',
    placeholderFr: 'https://x.com/votrecompte',
    placeholderEn: 'https://x.com/yourhandle',
    badgeCls: 'bg-slate-100 text-slate-800 border-slate-200 dark:bg-slate-800 dark:text-slate-100 dark:border-slate-700',
    dotCls: 'bg-slate-700 dark:bg-slate-300',
  },
  {
    id: 'youtube',
    labelFr: 'YouTube',
    labelEn: 'YouTube',
    shortLabel: 'YouTube',
    placeholderFr: 'https://www.youtube.com/@votrechaine',
    placeholderEn: 'https://www.youtube.com/@yourchannel',
    badgeCls: 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-800/60',
    dotCls: 'bg-rose-600',
  },
  {
    id: 'linkedin',
    labelFr: 'LinkedIn',
    labelEn: 'LinkedIn',
    shortLabel: 'LinkedIn',
    placeholderFr: 'https://www.linkedin.com/company/...',
    placeholderEn: 'https://www.linkedin.com/company/...',
    badgeCls: 'bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/50 dark:text-sky-300 dark:border-sky-800/60',
    dotCls: 'bg-sky-600',
  },
  {
    id: 'telegram',
    labelFr: 'Telegram',
    labelEn: 'Telegram',
    shortLabel: 'Telegram',
    placeholderFr: 'https://t.me/votrecanal',
    placeholderEn: 'https://t.me/yourchannel',
    badgeCls: 'bg-cyan-50 text-cyan-700 border-cyan-200 dark:bg-cyan-950/50 dark:text-cyan-300 dark:border-cyan-800/60',
    dotCls: 'bg-cyan-500',
  },
  {
    id: 'other',
    labelFr: 'Autre lien',
    labelEn: 'Other link',
    shortLabel: 'Autre',
    placeholderFr: 'https://votre-catalogue-ou-offre.com',
    placeholderEn: 'https://your-catalog-or-offer.com',
    badgeCls: 'bg-teal-50 text-teal-700 border-teal-200 dark:bg-teal-950/50 dark:text-teal-300 dark:border-teal-800/60',
    dotCls: 'bg-teal-600',
  },
];

function getPlatformMeta(id: SmartLinkPlatform): PlatformMeta {
  return PLATFORMS.find((p) => p.id === id) || PLATFORMS[PLATFORMS.length - 1];
}

export const SmartLinksView: React.FC<SmartLinksViewProps> = ({
  lang,
  site,
  defaultCurrency = 'XOF',
  onOpenWhatsAds,
}) => {
  const isFr = lang === 'fr';
  const { notifyLegacy } = useNotifications();

  const [data, setData] = useState<SmartLinksPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [platformFilter, setPlatformFilter] = useState<'all' | SmartLinkPlatform>('all');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [checkingHealthId, setCheckingHealthId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Create / Edit modal
  const [formOpen, setFormOpen] = useState(false);
  const [editingLink, setEditingLink] = useState<SmartLinkEnriched | null>(null);
  const [formPlatform, setFormPlatform] = useState<SmartLinkPlatform>('whatsapp');
  const [formTitle, setFormTitle] = useState('');
  const [formInput, setFormInput] = useState('');
  const [formSlug, setFormSlug] = useState('');
  const [formMessage, setFormMessage] = useState('');
  const [formChannelLabel, setFormChannelLabel] = useState('');
  const [formSaving, setFormSaving] = useState(false);
  const [formError, setFormError] = useState('');
  const [linkDupCheck, setLinkDupCheck] = useState<DuplicateCheckResult | null>(null);
  const [linkDupChecking, setLinkDupChecking] = useState(false);

  // QR modal
  const [qrLink, setQrLink] = useState<SmartLinkEnriched | null>(null);
  const [qrDataUrl, setQrDataUrl] = useState('');

  // Sale / Conversion quick modal
  const [saleLink, setSaleLink] = useState<SmartLinkEnriched | null>(null);
  const [saleAmount, setSaleAmount] = useState('');
  const [saleSaving, setSaleSaving] = useState(false);

  const loadLinks = useCallback(
    async (silent = false) => {
      if (silent) setRefreshing(true);
      else setLoading(true);
      try {
        const res = await api.getSmartLinks({ siteId: site?.id, lang });
        setData(res);
      } catch (err) {
        notifyLegacy(
          err instanceof Error
            ? err.message
            : isFr
              ? 'Impossible de charger vos liens.'
              : 'Unable to load your links.',
          true
        );
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [site?.id, lang, isFr, notifyLegacy]
  );

  useEffect(() => {
    void loadLinks();
  }, [loadLinks]);

  // Debounced live duplicate detection inside Create/Edit modal
  useEffect(() => {
    if (!formOpen || formInput.trim().length < 4) {
      setLinkDupCheck(null);
      setLinkDupChecking(false);
      return;
    }
    let cancelled = false;
    setLinkDupChecking(true);
    const timer = setTimeout(() => {
      void api
        .checkSmartLinkDuplicates({
          platform: formPlatform,
          originalInput: formInput.trim(),
          title: formTitle.trim() || undefined,
          channelLabel: formChannelLabel.trim() || undefined,
          excludeLinkId: editingLink?.id,
        })
        .then((res) => {
          if (!cancelled) {
            setLinkDupCheck({
              status: res.status,
              scorePct: res.scorePct,
              uniqueScorePct: res.uniqueScorePct,
              matches: res.matches,
            });
          }
        })
        .catch(() => {
          if (!cancelled) setLinkDupCheck(null);
        })
        .finally(() => {
          if (!cancelled) setLinkDupChecking(false);
        });
    }, 350);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [formOpen, formPlatform, formInput, formTitle, formChannelLabel, editingLink?.id]);

  useEffect(() => {
    if (!qrLink) {
      setQrDataUrl('');
      return;
    }
    let active = true;
    QRCode.toDataURL(qrLink.qrShortUrl, {
      width: 512,
      margin: 2,
      color: { dark: '#0F172A', light: '#FFFFFF' },
    })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {
        if (active) setQrDataUrl('');
      });
    return () => {
      active = false;
    };
  }, [qrLink]);

  const openCreateModal = (presetPlatform: SmartLinkPlatform = 'whatsapp') => {
    setEditingLink(null);
    setFormPlatform(presetPlatform);
    setFormTitle('');
    setFormInput('');
    setFormSlug('');
    setFormMessage(
      presetPlatform === 'whatsapp'
        ? isFr
          ? 'Bonjour, je vous contacte suite à votre publication'
          : 'Hello, I am reaching out from your post'
        : ''
    );
    setFormChannelLabel('');
    setFormError('');
    setLinkDupCheck(null);
    setFormOpen(true);
  };

  const openEditModal = (link: SmartLinkEnriched) => {
    setEditingLink(link);
    setFormPlatform(link.platform);
    setFormTitle(link.title);
    setFormInput(link.originalInput);
    setFormSlug(link.slug);
    setFormMessage((link.prefillMessage || '').replace(/\s*\[ref:[^\]]+\]\s*$/i, ''));
    setFormChannelLabel(link.channelLabel || '');
    setFormError('');
    setLinkDupCheck(null);
    setFormOpen(true);
  };

  const handleSaveForm = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    if (!formTitle.trim() || !formInput.trim()) {
      setFormError(isFr ? 'Veuillez renseigner un nom et une URL ou un numéro.' : 'Please provide a title and URL or phone number.');
      return;
    }
    setFormSaving(true);
    try {
      if (editingLink) {
        await api.updateSmartLink(editingLink.id, {
          title: formTitle.trim(),
          platform: formPlatform,
          originalInput: formInput.trim(),
          prefillMessage: formPlatform === 'whatsapp' ? formMessage.trim() : undefined,
          channelLabel: formChannelLabel.trim() || undefined,
        });
        notifyLegacy(isFr ? 'Lien mis à jour. Votre QR code reste valide.' : 'Link updated. Your QR code remains valid.');
      } else {
        await api.createSmartLink({
          siteId: site?.id,
          platform: formPlatform,
          title: formTitle.trim(),
          originalInput: formInput.trim(),
          slug: formSlug.trim() || undefined,
          prefillMessage: formPlatform === 'whatsapp' ? formMessage.trim() : undefined,
          channelLabel: formChannelLabel.trim() || undefined,
          revenueCurrency: defaultCurrency,
        });
        notifyLegacy(isFr ? 'Lien court créé et prêt à être partagé.' : 'Short link created and ready to share.');
      }
      setFormOpen(false);
      await loadLinks(true);
    } catch (err) {
      const code = err instanceof Error ? err.message : '';
      if (code === 'invalid_whatsapp_phone') {
        setFormError(isFr ? 'Numéro WhatsApp invalide (ajoutez l’indicatif pays, ex: +22997000000).' : 'Invalid WhatsApp phone number.');
      } else if (code === 'smart_link_limit_reached') {
        setFormError(isFr ? 'Limite de liens atteinte pour votre forfait. Passez à un forfait supérieur.' : 'Link quota reached for your plan.');
      } else if (code === 'blocked_destination_domain' || code === 'suspicious_destination_domain') {
        setFormError(isFr ? 'Ce domaine de destination est bloqué par la politique de sécurité.' : 'This destination domain is blocked by security policy.');
      } else if (code === 'link_suspended_by_admin') {
        setFormError(isFr ? 'Ce lien est suspendu par la modération et ne peut pas être réactivé.' : 'This link is suspended by moderation.');
      } else {
        setFormError(isFr ? 'Lien invalide. Vérifiez l’adresse saisie (http/https).' : 'Invalid URL. Please check the link entered.');
      }
    } finally {
      setFormSaving(false);
    }
  };

  const handleCopy = async (text: string, key: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      notifyLegacy(isFr ? 'Lien copié dans le presse-papiers.' : 'Link copied to clipboard.');
      window.setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 2000);
    } catch {
      notifyLegacy(isFr ? 'Copie impossible sur ce navigateur.' : 'Unable to copy on this browser.', true);
    }
  };

  const handleToggleStatus = async (link: SmartLinkEnriched) => {
    const next = link.status === 'active' ? 'paused' : 'active';
    try {
      await api.updateSmartLink(link.id, { status: next });
      notifyLegacy(next === 'active' ? (isFr ? 'Lien réactivé.' : 'Link resumed.') : isFr ? 'Lien mis en pause.' : 'Link paused.');
      await loadLinks(true);
    } catch {
      notifyLegacy(isFr ? 'Mise à jour impossible.' : 'Update failed.', true);
    }
  };

  const handleHealthCheck = async (link: SmartLinkEnriched) => {
    setCheckingHealthId(link.id);
    try {
      const res = await api.checkSmartLinkHealth(link.id);
      const st = res.link?.lastHealthStatus;
      notifyLegacy(
        st === 'ok'
          ? isFr ? 'Lien actif et rapide.' : 'Link reachable and fast.'
          : st === 'slow'
            ? isFr ? 'Lien accessible mais lent.' : 'Link reachable but slow.'
            : isFr ? 'Attention : ce lien semble inaccessible.' : 'Warning: destination link seems unreachable.',
        st === 'broken'
      );
      await loadLinks(true);
    } catch {
      notifyLegacy(isFr ? 'Vérification impossible.' : 'Health check failed.', true);
    } finally {
      setCheckingHealthId(null);
    }
  };

  const handleDelete = async (id: string) => {
    setDeletingId(id);
    try {
      await api.deleteSmartLink(id);
      setConfirmDeleteId(null);
      notifyLegacy(isFr ? 'Lien supprimé.' : 'Link deleted.');
      await loadLinks(true);
    } catch {
      notifyLegacy(isFr ? 'Suppression impossible.' : 'Delete failed.', true);
    } finally {
      setDeletingId(null);
    }
  };

  const handleLogSale = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!saleLink) return;
    setSaleSaving(true);
    try {
      const parsedAmount = Number(saleAmount.replace(/[^0-9.,]/g, '').replace(',', '.'));
      await api.recordSmartLinkConversion(saleLink.id, {
        count: 1,
        revenueAmount: Number.isFinite(parsedAmount) && parsedAmount > 0 ? parsedAmount : undefined,
        revenueCurrency: saleLink.revenueCurrency || defaultCurrency,
      });
      notifyLegacy(isFr ? 'Vente confirmée enregistrée.' : 'Confirmed sale recorded.');
      setSaleLink(null);
      setSaleAmount('');
      await loadLinks(true);
    } catch {
      notifyLegacy(isFr ? 'Impossible d’enregistrer la vente.' : 'Could not record sale.', true);
    } finally {
      setSaleSaving(false);
    }
  };

  const triggerWhatsAdsBoost = (prefill?: WhatsAdsContextPrefill, linkId?: string) => {
    void api.trackSmartLinkWhatsAdsClick(linkId).catch(() => {});
    onOpenWhatsAds?.(prefill);
  };

  const handleRecommendationAction = (rec: SmartLinkRecommendation, link?: SmartLinkEnriched) => {
    if (rec.actionKind === 'whatsads') {
      triggerWhatsAdsBoost(rec.whatsAdsPrefill, link?.id);
      return;
    }
    if (rec.actionKind === 'edit_link' && link) {
      openEditModal(link);
      return;
    }
    if (rec.actionKind === 'qr' && link) {
      setQrLink(link);
      return;
    }
    if (rec.actionKind === 'copy' && link) {
      void handleCopy(link.shortUrl, link.id);
      return;
    }
    if (rec.actionKind === 'health' && link) {
      void handleHealthCheck(link);
    }
  };

  const handleDownloadQr = () => {
    if (!qrDataUrl || !qrLink) return;
    const a = document.createElement('a');
    a.href = qrDataUrl;
    a.download = `qr-${qrLink.slug}.png`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    notifyLegacy(isFr ? 'QR code PNG téléchargé.' : 'QR code PNG downloaded.');
  };

  const filteredLinks = useMemo(() => {
    const list = data?.links || [];
    if (platformFilter === 'all') return list;
    return list.filter((l) => l.platform === platformFilter);
  }, [data?.links, platformFilter]);

  const summary = data?.summary;
  const globalBoostRec = summary?.globalRecommendations.find((r) => r.actionKind === 'whatsads');

  return (
    <div className="space-y-4 sm:space-y-6">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 lg:gap-4">
        <div>
          <div className="flex items-center gap-1.5 text-[10.5px] sm:text-xs font-mono text-teal-700 dark:text-teal-400">
            <Link2 className="w-3.5 h-3.5 shrink-0" />
            <span>{isFr ? 'WhatsApp, Facebook, TikTok, X, Instagram & QR Code' : 'WhatsApp, Facebook, TikTok, X, Instagram & QR Code'}</span>
          </div>
          <h1 className="font-display text-lg sm:text-2xl font-bold text-slate-950 dark:text-white mt-0.5">
            {isFr ? 'Liens Intelligents & Réseaux' : 'Smart Links & Social'}
          </h1>
          <p className="text-[11.5px] sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5 leading-snug">
            {isFr
              ? 'Suivez vos vrais clics humains, filtrez les robots d’aperçu, imprimez vos QR codes dynamiques et reliez vos ventes.'
              : 'Track real human clicks, filter preview bots, print dynamic QR codes, and log confirmed sales.'}
          </p>
          <div className="flex flex-wrap items-center gap-2 mt-1">
            {data?.planLimit !== null && data?.planLimit !== undefined && (
              <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                {data.summary.totalLinks} / {data.planLimit} {isFr ? 'liens utilisés' : 'links used'}
              </span>
            )}
            {(summary?.whatsAdsSyncedCount ?? 0) > 0 && (
              <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-teal-50 text-teal-700 border border-teal-200 dark:bg-teal-950/50 dark:text-teal-300 dark:border-teal-800/60">
                {summary?.whatsAdsSyncedCount} {isFr ? 'vitrine(s) WhatsAds synchro' : 'synced WhatsAds storefront(s)'}
              </span>
            )}
          </div>
        </div>

        <div className="grid grid-cols-2 sm:flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => void loadLinks(true)}
            disabled={refreshing}
            className="inline-flex items-center justify-center gap-1.5 min-h-[40px] px-3 sm:px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0F1623] text-[11.5px] sm:text-xs font-medium text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 shrink-0 ${refreshing ? 'animate-spin' : ''}`} />
            <span>{isFr ? 'Actualiser' : 'Refresh'}</span>
          </button>
          <button
            type="button"
            onClick={() => openCreateModal('whatsapp')}
            className="inline-flex items-center justify-center gap-1.5 min-h-[40px] px-3 sm:px-4 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-[11.5px] sm:text-xs font-semibold whitespace-nowrap"
          >
            <Plus className="w-4 h-4 shrink-0" />
            <span>{isFr ? 'Nouveau lien' : 'New link'}</span>
          </button>
        </div>
      </div>

      {/* Preview Domain Warning before printing QR codes */}
      {data?.shortDomainIsPreview && (
        <div className="rounded-2xl border border-amber-200 dark:border-amber-800/60 bg-amber-50/80 dark:bg-amber-950/25 px-4 py-3 flex items-start gap-2.5 text-[11.5px] sm:text-xs text-amber-800 dark:text-amber-200">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <p className="leading-relaxed">
            {isFr
              ? 'Domaine de prévisualisation actif : tous vos liens basculeront automatiquement dans ce tableau dès que le domaine officiel sera configuré par l’Admin. Évitez d’imprimer des affiches QR définitives avant ce réglage.'
              : 'Preview domain active: all displayed links will switch automatically once the Admin configures your official short domain. Avoid printing permanent QR posters until then.'}
          </p>
        </div>
      )}

      {/* Real KPI Strip */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-4">
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1320] p-3 sm:p-4">
          <p className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 truncate">
            {isFr ? 'Clics humains réels' : 'Real human clicks'}
          </p>
          <p className="mt-1 font-mono text-lg sm:text-2xl font-bold tabular-nums text-slate-950 dark:text-white">
            {(summary?.totalHumanClicks ?? 0).toLocaleString(isFr ? 'fr-FR' : 'en-US')}
          </p>
          <p className="mt-0.5 text-[10.5px] sm:text-[11px] text-slate-500 truncate">
            {summary?.clicks7d ?? 0} {isFr ? 'sur 7 jours' : 'last 7 days'}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1320] p-3 sm:p-4">
          <p className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 truncate">
            {isFr ? 'Robots d’aperçu filtrés' : 'Preview bots filtered'}
          </p>
          <p className="mt-1 font-mono text-lg sm:text-2xl font-bold tabular-nums text-slate-950 dark:text-white">
            {(summary?.totalBotClicks ?? 0).toLocaleString(isFr ? 'fr-FR' : 'en-US')}
          </p>
          <p className="mt-0.5 text-[10.5px] sm:text-[11px] text-teal-600 dark:text-teal-400 truncate">
            {isFr ? 'Zéro faux clic compté' : 'Zero fake clicks counted'}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1320] p-3 sm:p-4">
          <p className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 truncate">
            {isFr ? 'Scans QR Code' : 'QR Code scans'}
          </p>
          <p className="mt-1 font-mono text-lg sm:text-2xl font-bold tabular-nums text-slate-950 dark:text-white">
            {(summary?.totalQrScans ?? 0).toLocaleString(isFr ? 'fr-FR' : 'en-US')}
          </p>
          <p className="mt-0.5 text-[10.5px] sm:text-[11px] text-slate-500 truncate">
            {summary?.peakHourGlobal !== null && summary?.peakHourGlobal !== undefined
              ? `${isFr ? 'Pic' : 'Peak'} : ${String(summary.peakHourGlobal).padStart(2, '0')}h`
              : isFr ? 'En attente de scans' : 'Awaiting scans'}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1320] p-3 sm:p-4">
          <p className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 truncate">
            {isFr ? 'Ventes / Leads confirmés' : 'Confirmed sales / leads'}
          </p>
          <p className="mt-1 font-mono text-lg sm:text-2xl font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
            {(summary?.totalConversions ?? 0).toLocaleString(isFr ? 'fr-FR' : 'en-US')}
          </p>
          <p className="mt-0.5 text-[10.5px] sm:text-[11px] text-slate-500 truncate">
            {(summary?.totalConversions ?? 0) > 0
              ? `${summary?.verifiedConversions ?? 0} auto · ${summary?.manualConversions ?? 0} ${isFr ? 'manuel' : 'manual'}${(summary?.totalRevenue ?? 0) > 0 ? ` · ${summary!.totalRevenue.toLocaleString(isFr ? 'fr-FR' : 'en-US')} ${summary!.revenueCurrency}` : ''}`
              : isFr ? 'Auto WhatsAds ou saisie secours' : 'Auto sync or manual fallback'}
          </p>
        </div>
      </section>

      {/* Automatic WhatsAds Boost Banner when traffic/clicks/sales are low */}
      {globalBoostRec && onOpenWhatsAds && (
        <section className="rounded-2xl border border-amber-300/80 dark:border-amber-500/40 bg-amber-50/80 dark:bg-amber-950/20 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3.5">
          <div className="flex items-start gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-amber-100 dark:bg-amber-900/50 text-amber-700 dark:text-amber-300 flex items-center justify-center shrink-0">
              <Megaphone className="w-4.5 h-4.5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-semibold text-slate-950 dark:text-white leading-snug">
                {globalBoostRec.title}
              </h2>
              <p className="text-[11.5px] sm:text-xs text-slate-700 dark:text-slate-300 mt-0.5 leading-relaxed">
                {globalBoostRec.message}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => triggerWhatsAdsBoost(globalBoostRec.whatsAdsPrefill)}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 min-h-[42px] px-4 rounded-xl bg-slate-950 dark:bg-teal-600 hover:bg-slate-800 dark:hover:bg-teal-700 text-white text-xs font-semibold whitespace-nowrap shrink-0"
          >
            <Sparkles className="w-3.5 h-3.5 shrink-0" />
            <span>{globalBoostRec.actionLabel}</span>
          </button>
        </section>
      )}

      {/* Platform Filter Strip (single-row scrollable) */}
      {(data?.links?.length ?? 0) > 0 && (
        <div className="flex items-center gap-1.5 overflow-x-auto gseo-no-scrollbar -mx-1 px-1 pb-0.5">
          <button
            type="button"
            onClick={() => setPlatformFilter('all')}
            className={`min-h-[34px] px-3 rounded-xl text-[11.5px] font-medium whitespace-nowrap shrink-0 border transition-colors ${
              platformFilter === 'all'
                ? 'bg-slate-900 dark:bg-teal-600 text-white border-slate-900 dark:border-teal-600'
                : 'bg-white dark:bg-[#0D1320] text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-800'
            }`}
          >
            {isFr ? `Tous (${data!.links.length})` : `All (${data!.links.length})`}
          </button>
          {PLATFORMS.filter((p) => (data?.links || []).some((l) => l.platform === p.id)).map((p) => {
            const count = (data?.links || []).filter((l) => l.platform === p.id).length;
            const active = platformFilter === p.id;
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => setPlatformFilter(p.id)}
                className={`inline-flex items-center gap-1.5 min-h-[34px] px-3 rounded-xl text-[11.5px] font-medium whitespace-nowrap shrink-0 border transition-colors ${
                  active
                    ? 'bg-teal-600 text-white border-teal-600'
                    : 'bg-white dark:bg-[#0D1320] text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-800'
                }`}
              >
                <span className={`w-1.5 h-1.5 rounded-full ${active ? 'bg-white' : p.dotCls}`} />
                <span>
                  {p.shortLabel} ({count})
                </span>
              </button>
            );
          })}
        </div>
      )}

      {/* Loading / Empty / List */}
      {loading ? (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1320] p-8 text-center text-xs text-slate-500">
          {isFr ? 'Chargement de vos liens réels…' : 'Loading your real links…'}
        </div>
      ) : filteredLinks.length === 0 ? (
        <section className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D1320] p-5 sm:p-8 text-center space-y-4">
          <div className="w-12 h-12 rounded-2xl bg-teal-50 dark:bg-teal-950/50 text-teal-600 dark:text-teal-400 flex items-center justify-center mx-auto">
            <Link2 className="w-6 h-6" />
          </div>
          <div className="space-y-1 max-w-lg mx-auto">
            <h2 className="text-base sm:text-lg font-semibold text-slate-950 dark:text-white">
              {isFr ? 'Aucun lien suivi pour le moment' : 'No tracked links yet'}
            </h2>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
              {isFr
                ? 'Ajoutez votre numéro WhatsApp ou vos liens TikTok, Facebook, X, Instagram pour mesurer vos vrais clics, générer un QR code imprimable et recevoir des conseils concrets.'
                : 'Add your WhatsApp number or TikTok, Facebook, X, Instagram links to track real clicks, generate printable QR codes, and get real recommendations.'}
            </p>
          </div>
          <div className="flex items-center justify-start sm:justify-center gap-2 overflow-x-auto gseo-no-scrollbar pb-0.5">
            {(['whatsapp', 'tiktok', 'facebook', 'instagram', 'x'] as SmartLinkPlatform[]).map((pid) => {
              const meta = getPlatformMeta(pid);
              return (
                <button
                  key={pid}
                  type="button"
                  onClick={() => openCreateModal(pid)}
                  className="inline-flex items-center gap-1.5 min-h-[38px] px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 hover:border-teal-500 text-xs font-medium text-slate-800 dark:text-slate-100 whitespace-nowrap shrink-0"
                >
                  <span className={`w-2 h-2 rounded-full ${meta.dotCls}`} />
                  <span>+ {meta.shortLabel}</span>
                </button>
              );
            })}
          </div>
        </section>
      ) : (
        <div className="space-y-3 sm:space-y-4">
          {filteredLinks.map((link) => {
            const meta = getPlatformMeta(link.platform);
            const expanded = expandedId === link.id;
            const healthTone =
              link.lastHealthStatus === 'ok'
                ? 'text-emerald-600 dark:text-emerald-400'
                : link.lastHealthStatus === 'slow'
                  ? 'text-amber-600 dark:text-amber-400'
                  : link.lastHealthStatus === 'broken'
                    ? 'text-rose-600 dark:text-rose-400'
                    : 'text-slate-400';

            return (
              <article
                key={link.id}
                className="rounded-2xl border border-slate-200/90 dark:border-slate-800/90 bg-white dark:bg-[#0D1320] overflow-hidden shadow-xs"
              >
                <div className="p-3.5 sm:p-5 space-y-3">
                  {/* Top Row */}
                  <div className="flex items-start justify-between gap-2.5">
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[10.5px] font-semibold ${meta.badgeCls}`}>
                          <span className={`w-1.5 h-1.5 rounded-full ${meta.dotCls}`} />
                          {isFr ? meta.labelFr : meta.labelEn}
                        </span>
                        {link.channelLabel && (
                          <span className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                            {link.channelLabel}
                          </span>
                        )}
                        {link.sourceProduct === 'whatsads' && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[10px] font-semibold bg-teal-50 text-teal-700 border-teal-200 dark:bg-teal-950/50 dark:text-teal-300 dark:border-teal-800/60">
                            {isFr ? 'Synchronisé WhatsAds' : 'Synced from WhatsAds'}
                          </span>
                        )}
                        {link.adminSuspended && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[10px] font-semibold bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-800/60">
                            {isFr ? 'Suspendu' : 'Suspended'}
                          </span>
                        )}
                        {link.status === 'paused' && !link.adminSuspended && (
                          <span className="text-[10.5px] font-semibold text-amber-600 dark:text-amber-400">
                            · {isFr ? 'En pause' : 'Paused'}
                          </span>
                        )}
                      </div>
                      <h3 className="text-sm sm:text-base font-semibold text-slate-950 dark:text-white truncate">
                        {link.title}
                      </h3>
                      <div className="flex items-center gap-1.5 text-[11px] font-mono text-teal-700 dark:text-teal-400 min-w-0">
                        <span className="truncate">{link.shortUrl}</span>
                        <span className={`shrink-0 ${healthTone}`} title={link.lastHealthStatus || 'unchecked'}>
                          {link.lastHealthStatus === 'ok'
                            ? '· OK'
                            : link.lastHealthStatus === 'broken'
                              ? '· 404'
                              : link.lastHealthStatus === 'slow'
                                ? '· Lent'
                                : ''}
                        </span>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => setExpandedId(expanded ? null : link.id)}
                      className="inline-flex items-center gap-1 min-h-[34px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-800 text-[11px] font-medium text-slate-600 dark:text-slate-300 shrink-0"
                    >
                      <span>{expanded ? (isFr ? 'Réduire' : 'Hide') : isFr ? 'Détails' : 'Insights'}</span>
                      {expanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                    </button>
                  </div>

                  {/* Metrics Row */}
                  <div className="grid grid-cols-4 gap-2 rounded-xl bg-slate-50 dark:bg-slate-900/70 px-3 py-2.5 text-center">
                    <div>
                      <p className="font-mono text-sm sm:text-base font-bold tabular-nums text-slate-950 dark:text-white">
                        {link.humanClicks}
                      </p>
                      <p className="text-[10px] text-slate-500">{isFr ? 'Humains' : 'Humans'}</p>
                    </div>
                    <div>
                      <p className="font-mono text-sm sm:text-base font-bold tabular-nums text-slate-600 dark:text-slate-300">
                        {link.botClicks}
                      </p>
                      <p className="text-[10px] text-slate-500">{isFr ? 'Robots' : 'Bots'}</p>
                    </div>
                    <div>
                      <p className="font-mono text-sm sm:text-base font-bold tabular-nums text-indigo-600 dark:text-indigo-400">
                        {link.qrScans}
                      </p>
                      <p className="text-[10px] text-slate-500">QR</p>
                    </div>
                    <div>
                      <p className="font-mono text-sm sm:text-base font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
                        {link.conversions}
                      </p>
                      <p className="text-[10px] text-slate-500">
                        {link.conversions > 0
                          ? `${link.verifiedConversions ?? 0}A · ${link.manualConversions ?? 0}M`
                          : isFr ? 'Ventes' : 'Sales'}
                      </p>
                    </div>
                  </div>

                  {/* Single-row Primary Actions */}
                  <div className="grid grid-cols-4 sm:flex items-center gap-1.5 sm:gap-2">
                    <button
                      type="button"
                      onClick={() => void handleCopy(link.shortUrl, link.id)}
                      className="inline-flex items-center justify-center gap-1 min-h-[38px] px-2 sm:px-3 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-[11px] sm:text-xs font-medium whitespace-nowrap"
                    >
                      {copiedKey === link.id ? <Check className="w-3.5 h-3.5 shrink-0" /> : <Copy className="w-3.5 h-3.5 shrink-0" />}
                      <span className="truncate">{copiedKey === link.id ? (isFr ? 'Copié' : 'Copied') : isFr ? 'Copier' : 'Copy'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setQrLink(link)}
                      className="inline-flex items-center justify-center gap-1 min-h-[38px] px-2 sm:px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 text-[11px] sm:text-xs font-medium whitespace-nowrap"
                    >
                      <QrCode className="w-3.5 h-3.5 shrink-0" />
                      <span>QR</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setSaleLink(link);
                        setSaleAmount('');
                      }}
                      className="inline-flex items-center justify-center gap-1 min-h-[38px] px-2 sm:px-3 rounded-xl border border-emerald-300 dark:border-emerald-700 bg-emerald-50/70 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300 text-[11px] sm:text-xs font-semibold whitespace-nowrap"
                    >
                      <ShoppingBag className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">{isFr ? '+1 Vente' : '+1 Sale'}</span>
                    </button>
                    {onOpenWhatsAds && link.needsWhatsAdsBoost ? (
                      <button
                        type="button"
                        onClick={() => {
                          const waRec = link.recommendations.find((r) => r.actionKind === 'whatsads');
                          triggerWhatsAdsBoost(waRec?.whatsAdsPrefill, link.id);
                        }}
                        className="inline-flex items-center justify-center gap-1 min-h-[38px] px-2 sm:px-3 rounded-xl bg-slate-950 dark:bg-amber-600 hover:bg-slate-800 dark:hover:bg-amber-500 text-white text-[11px] sm:text-xs font-semibold whitespace-nowrap"
                      >
                        <Megaphone className="w-3.5 h-3.5 shrink-0" />
                        <span className="truncate">Booster</span>
                      </button>
                    ) : (
                      <a
                        href={link.shortUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center justify-center gap-1 min-h-[38px] px-2 sm:px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 text-[11px] sm:text-xs font-medium whitespace-nowrap"
                      >
                        <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                        <span>{isFr ? 'Tester' : 'Open'}</span>
                      </a>
                    )}
                  </div>

                  {/* Top Real Recommendation inline (always visible when action needed) */}
                  {link.recommendations.length > 0 && !expanded && (
                    <div
                      className={`rounded-xl border px-3 py-2.5 flex items-center justify-between gap-2.5 text-[11.5px] ${
                        link.recommendations[0].severity === 'warning'
                          ? 'bg-rose-50/70 dark:bg-rose-950/20 border-rose-200 dark:border-rose-800/50 text-rose-800 dark:text-rose-200'
                          : link.recommendations[0].severity === 'boost'
                            ? 'bg-amber-50/70 dark:bg-amber-950/20 border-amber-200 dark:border-amber-800/50 text-amber-900 dark:text-amber-200'
                            : 'bg-teal-50/70 dark:bg-teal-950/20 border-teal-200 dark:border-teal-800/50 text-teal-900 dark:text-teal-200'
                      }`}
                    >
                      <span className="min-w-0 line-clamp-2 leading-snug">
                        <strong>{link.recommendations[0].title} :</strong> {link.recommendations[0].message}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleRecommendationAction(link.recommendations[0], link)}
                        className="shrink-0 font-semibold underline whitespace-nowrap"
                      >
                        {link.recommendations[0].actionLabel}
                      </button>
                    </div>
                  )}
                </div>

                {/* Expanded Insights Panel */}
                {expanded && (
                  <div className="border-t border-slate-100 dark:border-slate-800/80 bg-slate-50/60 dark:bg-slate-900/40 p-3.5 sm:p-5 space-y-4">
                    {/* Breakdown strip */}
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                      <div className="rounded-xl bg-white dark:bg-[#0D1320] border border-slate-200/70 dark:border-slate-800 px-3 py-2">
                        <p className="text-[10.5px] text-slate-500">{isFr ? 'Appareil / OS' : 'Device / OS'}</p>
                        <p className="font-semibold text-slate-900 dark:text-white truncate">
                          {link.topDevice} · {link.topOs}
                        </p>
                      </div>
                      <div className="rounded-xl bg-white dark:bg-[#0D1320] border border-slate-200/70 dark:border-slate-800 px-3 py-2">
                        <p className="text-[10.5px] text-slate-500">{isFr ? 'Source principale' : 'Top source'}</p>
                        <p className="font-semibold text-slate-900 dark:text-white truncate">{link.topReferrer}</p>
                      </div>
                      <div className="rounded-xl bg-white dark:bg-[#0D1320] border border-slate-200/70 dark:border-slate-800 px-3 py-2">
                        <p className="text-[10.5px] text-slate-500">{isFr ? 'Meilleure heure' : 'Peak hour'}</p>
                        <p className="font-semibold text-slate-900 dark:text-white truncate">
                          {link.peakHour !== null ? `${String(link.peakHour).padStart(2, '0')}h` : '—'}
                        </p>
                      </div>
                      <div className="rounded-xl bg-white dark:bg-[#0D1320] border border-slate-200/70 dark:border-slate-800 px-3 py-2">
                        <p className="text-[10.5px] text-slate-500">{isFr ? 'Tag d’attribution' : 'Attribution tag'}</p>
                        <p className="font-mono font-semibold text-teal-600 dark:text-teal-400 truncate">
                          [ref:{link.refTag}]
                        </p>
                      </div>
                    </div>

                    {/* 7-day Real Click Spark Chart */}
                    <div className="rounded-xl bg-white dark:bg-[#0D1320] border border-slate-200/70 dark:border-slate-800 p-3">
                      <div className="flex items-center justify-between text-[11px] text-slate-500 mb-2">
                        <span>{isFr ? 'Activité réelle des 7 derniers jours' : 'Real clicks — last 7 days'}</span>
                        <span>{isFr ? `Taux de conversion : ${link.conversionRatePct}%` : `Conversion rate: ${link.conversionRatePct}%`}</span>
                      </div>
                      <div className="h-28 w-full">
                        <ResponsiveContainer width="100%" height="100%">
                          <BarChart data={link.dailySpark} margin={{ top: 4, right: 4, left: 4, bottom: 0 }}>
                            <XAxis dataKey="day" tick={{ fontSize: 10, fill: '#94A3B8' }} axisLine={false} tickLine={false} />
                            <Tooltip
                              contentStyle={{
                                backgroundColor: '#0F1623',
                                borderColor: '#1E293B',
                                borderRadius: '10px',
                                fontSize: '11px',
                                color: '#F8FAFC',
                              }}
                            />
                            <Bar dataKey="human" name={isFr ? 'Humains' : 'Humans'} fill="#0D9488" radius={[4, 4, 0, 0]} />
                            <Bar dataKey="bot" name={isFr ? 'Robots' : 'Bots'} fill="#94A3B8" radius={[4, 4, 0, 0]} />
                          </BarChart>
                        </ResponsiveContainer>
                      </div>
                    </div>

                    {/* All real recommendations */}
                    {link.recommendations.length > 0 && (
                      <div className="space-y-2">
                        <p className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                          {isFr ? 'Recommandations basées sur vos vraies mesures' : 'Recommendations based on your real data'}
                        </p>
                        {link.recommendations.map((rec) => (
                          <div
                            key={rec.id}
                            className="rounded-xl bg-white dark:bg-[#0D1320] border border-slate-200 dark:border-slate-800 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                          >
                            <div className="min-w-0">
                              <p className="text-xs font-semibold text-slate-900 dark:text-white">{rec.title}</p>
                              <p className="text-[11.5px] text-slate-600 dark:text-slate-400 mt-0.5 leading-snug">
                                {rec.message}
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={() => handleRecommendationAction(rec, link)}
                              className={`min-h-[36px] px-3 rounded-lg text-[11.5px] font-semibold whitespace-nowrap shrink-0 ${
                                rec.actionKind === 'whatsads'
                                  ? 'bg-slate-950 dark:bg-teal-600 text-white'
                                  : 'border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-100'
                              }`}
                            >
                              {rec.actionLabel}
                            </button>
                          </div>
                        ))}
                      </div>
                    )}

                    {/* Destination & management controls in 1 scrollable horizontal row */}
                    <div className="flex items-center gap-2 overflow-x-auto gseo-no-scrollbar flex-nowrap pt-1">
                      <button
                        type="button"
                        onClick={() => openEditModal(link)}
                        className="inline-flex items-center gap-1.5 min-h-[36px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D1320] text-[11.5px] font-medium text-slate-800 dark:text-slate-100 whitespace-nowrap shrink-0"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                        <span>{isFr ? 'Modifier' : 'Edit'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleHealthCheck(link)}
                        disabled={checkingHealthId === link.id}
                        className="inline-flex items-center gap-1.5 min-h-[36px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D1320] text-[11.5px] font-medium text-slate-800 dark:text-slate-100 whitespace-nowrap shrink-0 disabled:opacity-60"
                      >
                        <Activity className={`w-3.5 h-3.5 ${checkingHealthId === link.id ? 'animate-spin' : ''}`} />
                        <span>{isFr ? 'Vérifier le lien' : 'Check health'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleToggleStatus(link)}
                        className="inline-flex items-center gap-1.5 min-h-[36px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D1320] text-[11.5px] font-medium text-slate-800 dark:text-slate-100 whitespace-nowrap shrink-0"
                      >
                        {link.status === 'active' ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                        <span>{link.status === 'active' ? (isFr ? 'Mettre en pause' : 'Pause') : isFr ? 'Activer' : 'Resume'}</span>
                      </button>
                      {confirmDeleteId === link.id ? (
                        <>
                          <button
                            type="button"
                            disabled={deletingId === link.id}
                            onClick={() => void handleDelete(link.id)}
                            className="min-h-[36px] px-3 rounded-lg bg-rose-600 text-white text-[11.5px] font-semibold whitespace-nowrap shrink-0 disabled:opacity-60"
                          >
                            {isFr ? 'Confirmer' : 'Confirm'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="min-h-[36px] px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 text-[11.5px] whitespace-nowrap shrink-0"
                          >
                            {isFr ? 'Annuler' : 'Cancel'}
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(link.id)}
                          className="inline-flex items-center gap-1.5 min-h-[36px] px-3 rounded-lg border border-rose-200 dark:border-rose-800/60 text-rose-600 dark:text-rose-400 text-[11.5px] font-medium whitespace-nowrap shrink-0"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>{isFr ? 'Supprimer' : 'Delete'}</span>
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}

      {/* Create / Edit Link Bottom Sheet Modal */}
      {formOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 backdrop-blur-sm sm:p-4"
          onClick={() => !formSaving && setFormOpen(false)}
        >
          <form
            role="dialog"
            aria-modal="true"
            onSubmit={handleSaveForm}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg rounded-t-3xl sm:rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] shadow-2xl max-h-[90vh] flex flex-col overflow-hidden"
          >
            <div className="pt-3 sm:hidden flex justify-center shrink-0">
              <div className="w-10 h-1 bg-slate-300 dark:bg-slate-700 rounded-full" />
            </div>
            <div className="px-4 sm:px-6 pt-3.5 sm:pt-5 pb-3.5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3 shrink-0">
              <div>
                <h2 className="font-display text-base sm:text-lg font-semibold text-slate-950 dark:text-white">
                  {editingLink
                    ? isFr ? 'Modifier la destination' : 'Edit destination'
                    : isFr ? 'Nouveau lien suivi' : 'New tracked link'}
                </h2>
                {editingLink && (
                  <p className="text-[11px] text-teal-600 dark:text-teal-400">
                    {isFr ? 'Votre QR code imprimé reste 100 % fonctionnel.' : 'Your printed QR code keeps working.'}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => !formSaving && setFormOpen(false)}
                className="w-9 h-9 rounded-xl flex items-center justify-center text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="px-4 sm:px-6 py-4 overflow-y-auto gseo-scroll space-y-3.5">
              <div>
                <label className="block text-[11.5px] font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  {isFr ? 'Plateforme' : 'Platform'}
                </label>
                <div className="flex items-center gap-1.5 overflow-x-auto gseo-no-scrollbar pb-0.5">
                  {PLATFORMS.map((p) => {
                    const active = formPlatform === p.id;
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => setFormPlatform(p.id)}
                        className={`inline-flex items-center gap-1.5 min-h-[36px] px-3 rounded-xl border text-[11.5px] font-medium whitespace-nowrap shrink-0 transition-colors ${
                          active
                            ? 'bg-teal-600 text-white border-teal-600'
                            : 'bg-slate-50 dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                        }`}
                      >
                        <span className={`w-2 h-2 rounded-full ${active ? 'bg-white' : p.dotCls}`} />
                        <span>{p.shortLabel}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="block text-[11.5px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  {isFr ? 'Nom du lien' : 'Link title'}
                </label>
                <input
                  required
                  value={formTitle}
                  onChange={(e) => setFormTitle(e.target.value)}
                  placeholder={isFr ? 'Ex : Commande Robes TikTok' : 'e.g. Summer Dresses WhatsApp'}
                  className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-sm text-slate-900 dark:text-white"
                />
              </div>

              {formPlatform !== 'whatsapp' && !editingLink && (data?.syncedStorefronts?.length ?? 0) > 0 && (
                <div>
                  <label className="block text-[11px] font-semibold text-teal-700 dark:text-teal-300 mb-1">
                    {isFr ? 'Pointer vers une vitrine locale WhatsAds (optionnel)' : 'Point to a WhatsAds storefront (optional)'}
                  </label>
                  <div className="flex items-center gap-1.5 overflow-x-auto gseo-no-scrollbar pb-0.5">
                    {data!.syncedStorefronts.map((sf) => (
                      <button
                        key={sf.id}
                        type="button"
                        onClick={() => {
                          setFormInput(sf.url);
                          if (!formTitle.trim()) {
                            setFormTitle(`${getPlatformMeta(formPlatform).shortLabel} → ${sf.label}`.slice(0, 120));
                          }
                        }}
                        className="min-h-[32px] px-2.5 rounded-lg border border-teal-200 dark:border-teal-800 bg-teal-50/70 dark:bg-teal-950/40 text-[11px] font-medium text-teal-800 dark:text-teal-200 whitespace-nowrap shrink-0"
                      >
                        {sf.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div>
                <label className="block text-[11.5px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  {formPlatform === 'whatsapp'
                    ? isFr ? 'Numéro WhatsApp ou lien wa.me' : 'WhatsApp phone or wa.me link'
                    : isFr ? 'Lien de destination' : 'Destination URL'}
                </label>
                <input
                  required
                  value={formInput}
                  onChange={(e) => setFormInput(e.target.value)}
                  placeholder={isFr ? getPlatformMeta(formPlatform).placeholderFr : getPlatformMeta(formPlatform).placeholderEn}
                  className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-sm font-mono text-slate-900 dark:text-white"
                />

                {/* Soft Merge / Live Duplicate Detection */}
                {linkDupChecking && (
                  <p className="mt-1.5 text-[11px] text-slate-500 flex items-center gap-1.5">
                    <RefreshCw className="w-3 h-3 animate-spin" />
                    <span>{isFr ? 'Vérification des doublons…' : 'Checking duplicates…'}</span>
                  </p>
                )}
                {!linkDupChecking && linkDupCheck && linkDupCheck.status !== 'unique' && linkDupCheck.matches.length > 0 && (() => {
                  const first = linkDupCheck.matches[0];
                  const existingLink = (data?.links || []).find((l) => l.id === first.targetId);
                  const fallbackShortUrl =
                    first.targetUrl && first.targetUrl.startsWith('/')
                      ? `${(data?.shortDomain || window.location.origin).replace(/\/+$/, '')}${first.targetUrl}`
                      : first.targetUrl || '';
                  const copyUrl = existingLink?.shortUrl || fallbackShortUrl;
                  return (
                    <div
                      className={`mt-2 rounded-xl border p-3 space-y-2 text-[11.5px] ${
                        linkDupCheck.status === 'duplicate'
                          ? 'border-amber-300 dark:border-amber-700/70 bg-amber-50/90 dark:bg-amber-950/30 text-amber-950 dark:text-amber-100'
                          : 'border-sky-200 dark:border-sky-800/60 bg-sky-50/80 dark:bg-sky-950/25 text-sky-950 dark:text-sky-100'
                      }`}
                    >
                      <div className="flex items-start gap-2">
                        <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
                        <div className="min-w-0">
                          <p className="font-semibold">
                            {isFr ? 'Doublon détecté :' : 'Duplicate detected:'} {first.targetLabel}
                          </p>
                          <p className="text-[11px] opacity-90 mt-0.5">{first.reason}</p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 overflow-x-auto gseo-no-scrollbar">
                        {copyUrl && (
                          <button
                            type="button"
                            onClick={() => {
                              setFormOpen(false);
                              if (existingLink) setExpandedId(existingLink.id);
                              void handleCopy(copyUrl, existingLink?.id || first.targetId);
                            }}
                            className="min-h-[34px] px-3 rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-[11px] font-semibold whitespace-nowrap shrink-0"
                          >
                            {isFr ? 'Utiliser le lien existant' : 'Use existing link'}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            if (!formChannelLabel.trim()) {
                              const suggested =
                                formPlatform === 'tiktok'
                                  ? 'Bio TikTok'
                                  : formPlatform === 'instagram'
                                    ? 'Bio Instagram'
                                    : formPlatform === 'facebook'
                                      ? 'Page Facebook'
                                      : isFr
                                        ? 'Flyer Comptoir'
                                        : 'Counter Flyer';
                              setFormChannelLabel(suggested);
                            }
                            setLinkDupCheck(null);
                            notifyLegacy(
                              isFr
                                ? 'Emplacement différencié : vos statistiques resteront séparées.'
                                : 'Placement separated for clean tracking.'
                            );
                          }}
                          className="min-h-[34px] px-3 rounded-lg border border-amber-400 dark:border-amber-600 bg-white dark:bg-slate-900 text-amber-900 dark:text-amber-200 text-[11px] font-semibold whitespace-nowrap shrink-0"
                        >
                          {isFr ? 'Créer une variante' : 'Create a variant'}
                        </button>
                      </div>
                    </div>
                  );
                })()}
              </div>

              {formPlatform === 'whatsapp' && (
                <div>
                  <label className="block text-[11.5px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    {isFr ? 'Message WhatsApp pré-rempli' : 'Pre-filled WhatsApp message'}
                  </label>
                  <textarea
                    rows={2}
                    value={formMessage}
                    onChange={(e) => setFormMessage(e.target.value)}
                    placeholder={isFr ? 'Bonjour, je veux commander...' : 'Hello, I want to order...'}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-sm text-slate-900 dark:text-white"
                  />
                  <p className="mt-1 text-[11px] text-teal-600 dark:text-teal-400 flex items-center gap-1">
                    <MessageCircle className="w-3 h-3 shrink-0" />
                    <span>{isFr ? 'Une signature discrète [ref:CODE] est ajoutée automatiquement pour identifier le canal.' : 'A discreet [ref:CODE] tag is added automatically to identify the source.'}</span>
                  </p>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11.5px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    {isFr ? 'Emplacement (optionnel)' : 'Placement (optional)'}
                  </label>
                  <input
                    value={formChannelLabel}
                    onChange={(e) => setFormChannelLabel(e.target.value)}
                    placeholder={isFr ? 'Bio TikTok, Statut, Flyer...' : 'TikTok Bio, Status, Flyer...'}
                    className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-xs text-slate-900 dark:text-white"
                  />
                </div>
                {!editingLink && (
                  <div>
                    <label className="block text-[11.5px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      {isFr ? 'Slug court (optionnel)' : 'Custom slug (optional)'}
                    </label>
                    <input
                      value={formSlug}
                      onChange={(e) => setFormSlug(e.target.value)}
                      placeholder="ex: salon-mamy"
                      className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-xs font-mono text-slate-900 dark:text-white"
                    />
                  </div>
                )}
              </div>

              {formError && (
                <div className="rounded-xl border border-rose-200 dark:border-rose-800/60 bg-rose-50 dark:bg-rose-950/30 px-3 py-2 text-xs text-rose-700 dark:text-rose-300 flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>{formError}</span>
                </div>
              )}
            </div>

            <div className="px-4 sm:px-6 py-3.5 pb-[calc(1.25rem+env(safe-area-inset-bottom,0px))] sm:pb-4 border-t border-slate-100 dark:border-slate-800 grid grid-cols-2 gap-2.5 shrink-0">
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                disabled={formSaving}
                className="min-h-[42px] rounded-xl border border-slate-300 dark:border-slate-700 text-sm font-medium text-slate-700 dark:text-slate-200"
              >
                {isFr ? 'Annuler' : 'Cancel'}
              </button>
              <button
                type="submit"
                disabled={formSaving}
                className="min-h-[42px] rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-sm font-semibold disabled:opacity-60"
              >
                {formSaving ? (isFr ? 'Enregistrement…' : 'Saving…') : editingLink ? (isFr ? 'Mettre à jour' : 'Update') : isFr ? 'Créer le lien' : 'Create link'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* QR Code Printable Modal */}
      {qrLink && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 backdrop-blur-sm sm:p-4"
          onClick={() => setQrLink(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-t-3xl sm:rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-5 pb-[calc(1.5rem+env(safe-area-inset-bottom,0px))] sm:p-6 text-center space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-base font-semibold text-slate-950 dark:text-white truncate">
                {qrLink.title}
              </h3>
              <button
                type="button"
                onClick={() => setQrLink(null)}
                className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="rounded-2xl bg-white p-4 inline-flex border border-slate-200 mx-auto">
              {qrDataUrl ? (
                <img src={qrDataUrl} alt={`QR Code ${qrLink.title}`} className="w-48 h-48" />
              ) : (
                <div className="w-48 h-48 flex items-center justify-center text-xs text-slate-500">
                  {isFr ? 'Génération…' : 'Generating…'}
                </div>
              )}
            </div>
            <p className="text-[11px] font-mono text-slate-500 truncate">{qrLink.qrShortUrl}</p>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => void handleCopy(qrLink.qrShortUrl, `${qrLink.id}-qr`)}
                className="inline-flex items-center justify-center gap-1.5 min-h-[42px] rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-800 dark:text-slate-100"
              >
                <Copy className="w-3.5 h-3.5" />
                <span>{isFr ? 'Copier lien QR' : 'Copy QR link'}</span>
              </button>
              <button
                type="button"
                onClick={handleDownloadQr}
                disabled={!qrDataUrl}
                className="inline-flex items-center justify-center gap-1.5 min-h-[42px] rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold disabled:opacity-60"
              >
                <Download className="w-3.5 h-3.5" />
                <span>{isFr ? 'Télécharger PNG' : 'Download PNG'}</span>
              </button>
            </div>
            <p className="text-[11px] text-slate-500 flex items-center justify-center gap-1">
              <ShieldCheck className="w-3.5 h-3.5 text-teal-500 shrink-0" />
              <span>{isFr ? 'QR dynamique : modifiable sans réimprimer.' : 'Dynamic QR: update destination without reprinting.'}</span>
            </p>
          </div>
        </div>
      )}

      {/* Confirm Sale / Conversion Modal */}
      {saleLink && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 backdrop-blur-sm sm:p-4"
          onClick={() => !saleSaving && setSaleLink(null)}
        >
          <form
            role="dialog"
            aria-modal="true"
            onSubmit={handleLogSale}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-t-3xl sm:rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-5 pb-[calc(1.5rem+env(safe-area-inset-bottom,0px))] sm:p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-base font-semibold text-slate-950 dark:text-white truncate">
                {isFr ? 'Enregistrer 1 vente confirmée' : 'Log 1 confirmed sale'}
              </h3>
              <button
                type="button"
                onClick={() => !saleSaving && setSaleLink(null)}
                className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {saleLink.title} · <span className="font-mono">[ref:{saleLink.refTag}]</span>
            </p>
            <p className="text-[11px] leading-relaxed rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200/80 dark:border-slate-800 px-3 py-2 text-slate-600 dark:text-slate-400">
              {isFr
                ? 'Saisie manuelle de secours (ventes cash / comptoir). Les ventes confirmées depuis WhatsAds ou une boutique connectée remontent automatiquement en « Vérifiées (auto) ».'
                : 'Manual fallback for cash/in-store sales. Confirmed orders from WhatsAds or connected stores sync automatically as Verified.'}
            </p>
            <div>
              <label className="block text-[11.5px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                {isFr ? `Montant encaissé en ${saleLink.revenueCurrency} (optionnel)` : `Revenue in ${saleLink.revenueCurrency} (optional)`}
              </label>
              <input
                type="number"
                min="0"
                step="any"
                inputMode="decimal"
                value={saleAmount}
                onChange={(e) => setSaleAmount(e.target.value)}
                placeholder="Ex: 15000"
                className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-sm font-mono text-slate-900 dark:text-white"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setSaleLink(null)}
                disabled={saleSaving}
                className="min-h-[42px] rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200"
              >
                {isFr ? 'Annuler' : 'Cancel'}
              </button>
              <button
                type="submit"
                disabled={saleSaving}
                className="min-h-[42px] rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold disabled:opacity-60"
              >
                {saleSaving ? (isFr ? 'Enregistrement…' : 'Saving…') : isFr ? 'Valider +1 vente' : 'Confirm +1 sale'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
