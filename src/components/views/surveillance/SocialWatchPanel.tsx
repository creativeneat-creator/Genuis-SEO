import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  ExternalLink,
  Info,
  MessageSquareText,
  Plus,
  Sparkles,
  Trash2,
} from 'lucide-react';
import type {
  Lang,
  SiteRecord,
  SocialChannelRecord,
  SocialCommentInsight,
  SocialCommentIntent,
  SocialPlatform,
} from '../../../../shared/types';
import { api } from '../../../lib/api';

interface SocialWatchPanelProps {
  lang: Lang;
  site?: SiteRecord;
  channels: SocialChannelRecord[];
  comments: SocialCommentInsight[];
  onRefresh: () => void;
  onOpportunityCreated: (query: string) => void;
}

const PLATFORM_LABELS: Record<SocialPlatform, string> = {
  whatsapp: 'WhatsApp',
  youtube: 'YouTube',
  facebook: 'Facebook',
  instagram: 'Instagram',
  linkedin: 'LinkedIn',
  tiktok: 'TikTok',
  x: 'X (Twitter)',
  pinterest: 'Pinterest',
};

const INTENT_META: Record<
  SocialCommentIntent,
  { labelFr: string; labelEn: string; cls: string }
> = {
  purchase: {
    labelFr: 'Intention d’achat',
    labelEn: 'Purchase intent',
    cls: 'text-emerald-700 dark:text-emerald-300 bg-emerald-500/10 border-emerald-500/30',
  },
  question: {
    labelFr: 'Question (FAQ SEO)',
    labelEn: 'Question (FAQ SEO)',
    cls: 'text-sky-700 dark:text-sky-300 bg-sky-500/10 border-sky-500/30',
  },
  objection: {
    labelFr: 'Objection / Frein',
    labelEn: 'Objection',
    cls: 'text-amber-700 dark:text-amber-300 bg-amber-500/10 border-amber-500/30',
  },
  comparison: {
    labelFr: 'Comparaison rival',
    labelEn: 'Comparison',
    cls: 'text-purple-700 dark:text-purple-300 bg-purple-500/10 border-purple-500/30',
  },
  support: {
    labelFr: 'Support / Friction',
    labelEn: 'Support / Friction',
    cls: 'text-rose-700 dark:text-rose-300 bg-rose-500/10 border-rose-500/30',
  },
  positive: {
    labelFr: 'Avis positif',
    labelEn: 'Positive',
    cls: 'text-teal-700 dark:text-teal-300 bg-teal-500/10 border-teal-500/30',
  },
};

export const SocialWatchPanel: React.FC<SocialWatchPanelProps> = ({
  lang,
  site,
  channels,
  comments,
  onRefresh,
  onOpportunityCreated,
}) => {
  const [ownerFilter, setOwnerFilter] = useState<'all' | 'own' | 'competitor'>('all');
  const [platformFilter, setPlatformFilter] = useState<'all' | SocialPlatform>('all');
  const [intentFilter, setIntentFilter] = useState<'all' | SocialCommentIntent>('all');

  // Add channel form
  const [newPlatform, setNewPlatform] = useState<SocialPlatform>('youtube');
  const [newOwner, setNewOwner] = useState<'own' | 'competitor'>('own');
  const [newName, setNewName] = useState('');
  const [newUrl, setNewUrl] = useState('');
  const [addingChannel, setAddingChannel] = useState(false);

  // Comment analyzer form
  const [cmtPlatform, setCmtPlatform] = useState<SocialPlatform>('youtube');
  const [cmtChannelId, setCmtChannelId] = useState('');
  const [cmtTitle, setCmtTitle] = useState('');
  const [cmtText, setCmtText] = useState('');
  const [analyzingCmt, setAnalyzingCmt] = useState(false);
  const [convertingId, setConvertingId] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);

  const filteredChannels = useMemo(
    () =>
      channels.filter((c) => {
        if (ownerFilter !== 'all' && c.ownerKind !== ownerFilter) return false;
        if (platformFilter !== 'all' && c.platform !== platformFilter) return false;
        return true;
      }),
    [channels, ownerFilter, platformFilter]
  );

  const filteredComments = useMemo(
    () =>
      comments.filter((c) => {
        if (platformFilter !== 'all' && c.platform !== platformFilter) return false;
        if (intentFilter !== 'all' && c.intent !== intentFilter) return false;
        return true;
      }),
    [comments, platformFilter, intentFilter]
  );

  const intentCounts = useMemo(() => {
    const map: Record<SocialCommentIntent, number> = {
      purchase: 0,
      question: 0,
      objection: 0,
      comparison: 0,
      support: 0,
      positive: 0,
    };
    comments.forEach((c) => {
      map[c.intent] = (map[c.intent] || 0) + 1;
    });
    return map;
  }, [comments]);

  const handleAddChannel = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!site || !newName.trim() || !newUrl.trim() || addingChannel) return;
    setAddingChannel(true);
    setNotice(null);
    try {
      await api.addSocialChannel({
        siteId: site.id,
        platform: newPlatform,
        ownerKind: newOwner,
        name: newName.trim(),
        url: newUrl.trim(),
      });
      setNewName('');
      setNewUrl('');
      setNotice({
        ok: true,
        text:
          lang === 'fr'
            ? `Chaîne ${PLATFORM_LABELS[newPlatform]} ajoutée à la veille.`
            : `${PLATFORM_LABELS[newPlatform]} channel added to watch.`,
      });
      onRefresh();
    } catch (err) {
      setNotice({ ok: false, text: err instanceof Error ? err.message : 'Erreur ajout chaîne' });
    } finally {
      setAddingChannel(false);
    }
  };

  const handleDeleteChannel = async (id: string) => {
    try {
      await api.deleteSocialChannel(id);
      onRefresh();
    } catch (err) {
      setNotice({ ok: false, text: err instanceof Error ? err.message : 'Suppression impossible' });
    }
  };

  const handleAnalyzeComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!site || !cmtText.trim() || analyzingCmt) return;
    setAnalyzingCmt(true);
    setNotice(null);
    try {
      const selectedChannel = channels.find((c) => c.id === cmtChannelId);
      const res = await api.analyzeSocialComment({
        siteId: site.id,
        channelId: selectedChannel?.id,
        platform: selectedChannel?.platform || cmtPlatform,
        channelName: selectedChannel?.name || PLATFORM_LABELS[cmtPlatform],
        sourceTitle: cmtTitle.trim() || (lang === 'fr' ? 'Publication / vidéo sociale' : 'Social post / video'),
        commentText: cmtText.trim(),
      });
      setCmtText('');
      setCmtTitle('');
      const meta = INTENT_META[res.comment.intent];
      setNotice({
        ok: true,
        text:
          lang === 'fr'
            ? `Commentaire classifié : ${meta.labelFr} (${res.comment.confidencePct}%) · Mot-clé suggéré : « ${res.comment.suggestedKeyword} ».`
            : `Comment classified: ${meta.labelEn} (${res.comment.confidencePct}%) · Suggested keyword: "${res.comment.suggestedKeyword}".`,
      });
      onRefresh();
    } catch (err) {
      setNotice({ ok: false, text: err instanceof Error ? err.message : 'Analyse impossible' });
    } finally {
      setAnalyzingCmt(false);
    }
  };

  const handleConvert = async (cmt: SocialCommentInsight) => {
    setConvertingId(cmt.id);
    setNotice(null);
    try {
      const res = await api.convertSocialCommentToOpportunity(cmt.id);
      setNotice({
        ok: true,
        text:
          lang === 'fr'
            ? `Opportunité SEO créée : « ${res.opportunity.query} » — prête dans l’onglet Opportunités.`
            : `SEO opportunity created: "${res.opportunity.query}" — ready in Opportunities tab.`,
      });
      onRefresh();
      onOpportunityCreated(res.opportunity.query);
    } catch (err) {
      setNotice({ ok: false, text: err instanceof Error ? err.message : 'Conversion impossible' });
    } finally {
      setConvertingId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Transparent API Access Notice */}
      <div className="rounded-2xl border border-sky-200 dark:border-sky-900/60 bg-sky-50/70 dark:bg-sky-950/30 p-4 flex items-start gap-3 text-xs text-sky-900 dark:text-sky-200">
        <Info className="w-4 h-4 shrink-0 mt-0.5 text-sky-600 dark:text-sky-400" />
        <p className="leading-relaxed">
          <strong>{lang === 'fr' ? 'Transparence API réseaux sociaux : ' : 'Social API Transparency: '}</strong>
          {lang === 'fr'
            ? 'YouTube Data API v3 autorise la lecture des statistiques et commentaires publics des chaînes concurrentes. Sur Facebook, Instagram et LinkedIn, Meta/LinkedIn autorisent l’analyse complète de vos propres pages (via OAuth), mais limitent la collecte automatique des commentaires privés ou tiers : utilisez l’analyseur ci-dessous pour coller tout commentaire Facebook/social observé et le transformer en opportunité SEO.'
            : 'YouTube Data API v3 allows reading public competitor stats and comments. On Facebook, Instagram, and LinkedIn, OAuth exposes full insights for your own pages while restricting automated third-party comment scraping — use the intent analyzer below to paste any observed comment and convert it into an SEO opportunity.'}
        </p>
      </div>

      {notice && (
        <div
          className={`rounded-xl border px-4 py-3 text-xs font-medium ${
            notice.ok
              ? 'bg-teal-50 dark:bg-teal-500/10 border-teal-200 dark:border-teal-500/30 text-teal-800 dark:text-teal-200'
              : 'bg-rose-50 dark:bg-rose-500/10 border-rose-200 dark:border-rose-500/30 text-rose-700 dark:text-rose-300'
          }`}
        >
          {notice.text}
        </div>
      )}

      {/* Add Social Channel Form */}
      <form
        onSubmit={handleAddChannel}
        className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-4 sm:p-5 space-y-3"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
            {lang === 'fr'
              ? 'Ajouter votre chaîne YouTube, page Facebook ou un lien concurrent'
              : 'Add your YouTube channel, Facebook page, or competitor link'}
          </h2>
          <span className="text-[11px] text-slate-500">
            YouTube · Facebook · Instagram · LinkedIn · TikTok · X · Pinterest
          </span>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5 text-xs">
          <select
            value={newPlatform}
            onChange={(e) => setNewPlatform(e.target.value as SocialPlatform)}
            className="md:col-span-2 min-h-[40px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3"
          >
            {Object.entries(PLATFORM_LABELS).map(([k, label]) => (
              <option key={k} value={k}>
                {label}
              </option>
            ))}
          </select>
          <select
            value={newOwner}
            onChange={(e) => setNewOwner(e.target.value as 'own' | 'competitor')}
            className="md:col-span-2 min-h-[40px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3"
          >
            <option value="own">{lang === 'fr' ? 'Ma chaîne / page' : 'My channel'}</option>
            <option value="competitor">{lang === 'fr' ? 'Concurrent' : 'Competitor'}</option>
          </select>
          <input
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder={lang === 'fr' ? 'Nom (ex: Chaîne Officielle YouTube)' : 'Name (e.g. Official YouTube)'}
            className="md:col-span-3 min-h-[40px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3"
          />
          <input
            value={newUrl}
            onChange={(e) => setNewUrl(e.target.value)}
            placeholder="https://youtube.com/@..."
            className="md:col-span-3 min-h-[40px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 font-mono"
          />
          <button
            type="submit"
            disabled={!site || addingChannel || !newName.trim() || !newUrl.trim()}
            className="md:col-span-2 inline-flex items-center justify-center gap-1.5 min-h-[40px] px-3 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-medium disabled:opacity-50"
          >
            <Plus className="w-4 h-4" />
            <span>{addingChannel ? '…' : lang === 'fr' ? 'Ajouter' : 'Add'}</span>
          </button>
        </div>
      </form>

      {/* Channel Filters */}
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <select
          value={ownerFilter}
          onChange={(e) => setOwnerFilter(e.target.value as 'all' | 'own' | 'competitor')}
          className="min-h-[36px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0F1623] px-3"
        >
          <option value="all">{lang === 'fr' ? 'Toutes les chaînes' : 'All channels'}</option>
          <option value="own">{lang === 'fr' ? 'Mes réseaux' : 'My channels'}</option>
          <option value="competitor">{lang === 'fr' ? 'Concurrents' : 'Competitors'}</option>
        </select>
        <select
          value={platformFilter}
          onChange={(e) => setPlatformFilter(e.target.value as 'all' | SocialPlatform)}
          className="min-h-[36px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0F1623] px-3"
        >
          <option value="all">{lang === 'fr' ? 'Toutes plateformes' : 'All platforms'}</option>
          {Object.entries(PLATFORM_LABELS).map(([k, label]) => (
            <option key={k} value={k}>
              {label}
            </option>
          ))}
        </select>
      </div>

      {/* Channels Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {filteredChannels.length === 0 ? (
          <div className="md:col-span-2 rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 p-8 text-center text-xs text-slate-500">
            {lang === 'fr'
              ? 'Aucune chaîne sociale suivie pour ce filtre. Ajoutez votre chaîne YouTube ou page Facebook ci-dessus.'
              : 'No social channels match this filter yet.'}
          </div>
        ) : (
          filteredChannels.map((ch) => (
            <article
              key={ch.id}
              className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-4 sm:p-5 space-y-3"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2 text-[11px]">
                    <span className="font-semibold text-teal-600 dark:text-teal-400">
                      {PLATFORM_LABELS[ch.platform]}
                    </span>
                    <span className="text-slate-400">·</span>
                    <span
                      className={
                        ch.ownerKind === 'own'
                          ? 'text-emerald-600 dark:text-emerald-400 font-medium'
                          : 'text-amber-600 dark:text-amber-400 font-medium'
                      }
                    >
                      {ch.ownerKind === 'own'
                        ? lang === 'fr'
                          ? 'Ma chaîne'
                          : 'Own channel'
                        : lang === 'fr'
                          ? 'Concurrent'
                          : 'Competitor'}
                    </span>
                    <span className="text-slate-400">·</span>
                    <span className="font-mono text-slate-500">{ch.dataStatus}</span>
                  </div>
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white mt-1 truncate">
                    {ch.name}
                  </h3>
                  <a
                    href={ch.url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-[11px] font-mono text-slate-500 hover:text-teal-600 truncate max-w-full"
                  >
                    <span className="truncate">{ch.handle}</span>
                    <ExternalLink className="w-3 h-3 shrink-0" />
                  </a>
                </div>
                <button
                  type="button"
                  onClick={() => handleDeleteChannel(ch.id)}
                  title={lang === 'fr' ? 'Retirer la chaîne' : 'Remove channel'}
                  className="p-2 rounded-lg text-slate-400 hover:text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/30"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs font-mono tabular-nums pt-1 border-t border-slate-100 dark:border-slate-800">
                <div>
                  <p className="font-sans text-[10px] text-slate-500">{lang === 'fr' ? 'Abonnés' : 'Subscribers'}</p>
                  <p className="font-semibold text-slate-900 dark:text-white">{ch.subscribers.toLocaleString('fr-FR')}</p>
                </div>
                <div>
                  <p className="font-sans text-[10px] text-slate-500">{lang === 'fr' ? 'Vues/mois' : 'Views/mo'}</p>
                  <p className="font-semibold text-slate-900 dark:text-white">{ch.monthlyViews.toLocaleString('fr-FR')}</p>
                </div>
                <div>
                  <p className="font-sans text-[10px] text-slate-500">{lang === 'fr' ? 'Trafic site' : 'Site referrals'}</p>
                  <p className="font-semibold text-teal-600 dark:text-teal-400">{ch.siteReferralVisits.toLocaleString('fr-FR')}</p>
                </div>
                <div>
                  <p className="font-sans text-[10px] text-slate-500">{lang === 'fr' ? 'Engagement' : 'Engagement'}</p>
                  <p className="font-semibold text-emerald-600 dark:text-emerald-400">{ch.engagementRatePct}%</p>
                </div>
              </div>

              <div className="text-[11px] text-slate-500 dark:text-slate-400 flex flex-wrap gap-x-3 gap-y-1">
                <span>
                  <strong className="text-slate-700 dark:text-slate-300">{lang === 'fr' ? 'Format fort :' : 'Top format:'}</strong>{' '}
                  {ch.topFormat}
                </span>
                <span>·</span>
                <span>{ch.postingCadence}</span>
              </div>

              {ch.topKeywords.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {ch.topKeywords.map((kw) => (
                    <span
                      key={kw}
                      className="text-[11px] px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300"
                    >
                      {kw}
                    </span>
                  ))}
                </div>
              )}
            </article>
          ))
        )}
      </div>

      {/* Comment Intent Analyzer */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <MessageSquareText className="w-4 h-4 text-teal-500" />
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              {lang === 'fr'
                ? 'Analyseur d’intention des commentaires (YouTube, Facebook & Réseaux)'
                : 'Comment Intent Analyzer (YouTube, Facebook & Social)'}
            </h2>
          </div>
          <span className="text-xs font-mono text-slate-500">{comments.length} analysé(s)</span>
        </div>

        {/* Intent breakdown strip */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2 text-xs">
          {(Object.keys(INTENT_META) as SocialCommentIntent[]).map((k) => {
            const meta = INTENT_META[k];
            const active = intentFilter === k;
            return (
              <button
                key={k}
                type="button"
                onClick={() => setIntentFilter(active ? 'all' : k)}
                className={`rounded-xl border p-2.5 text-left transition-colors ${
                  active ? meta.cls : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-900'
                }`}
              >
                <p className="text-[11px] truncate">{lang === 'fr' ? meta.labelFr : meta.labelEn}</p>
                <p className="font-mono text-base font-semibold tabular-nums mt-0.5 text-slate-900 dark:text-white">
                  {intentCounts[k]}
                </p>
              </button>
            );
          })}
        </div>

        {/* Paste comment to classify */}
        <form onSubmit={handleAnalyzeComment} className="rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200/80 dark:border-slate-800 p-4 space-y-3 text-xs">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
            <select
              value={cmtChannelId}
              onChange={(e) => {
                setCmtChannelId(e.target.value);
                const found = channels.find((c) => c.id === e.target.value);
                if (found) setCmtPlatform(found.platform);
              }}
              className="min-h-[38px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0F1623] px-3"
            >
              <option value="">{lang === 'fr' ? 'Plateforme libre…' : 'Custom platform…'}</option>
              {channels.map((ch) => (
                <option key={ch.id} value={ch.id}>
                  {PLATFORM_LABELS[ch.platform]} · {ch.name}
                </option>
              ))}
            </select>
            {!cmtChannelId && (
              <select
                value={cmtPlatform}
                onChange={(e) => setCmtPlatform(e.target.value as SocialPlatform)}
                className="min-h-[38px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0F1623] px-3"
              >
                {Object.entries(PLATFORM_LABELS).map(([k, label]) => (
                  <option key={k} value={k}>
                    {label}
                  </option>
                ))}
              </select>
            )}
            <input
              value={cmtTitle}
              onChange={(e) => setCmtTitle(e.target.value)}
              placeholder={lang === 'fr' ? 'Titre vidéo / post Facebook' : 'Video / Facebook post title'}
              className={`min-h-[38px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0F1623] px-3 ${cmtChannelId ? 'md:col-span-2' : ''}`}
            />
          </div>
          <textarea
            rows={2}
            value={cmtText}
            onChange={(e) => setCmtText(e.target.value)}
            placeholder={
              lang === 'fr'
                ? 'Collez un commentaire observé sur YouTube ou Facebook (ex: « Combien coûte votre service avec paiement Wave ? »)…'
                : 'Paste a YouTube or Facebook comment to classify its intent…'
            }
            className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0F1623] p-3"
          />
          <button
            type="submit"
            disabled={!site || analyzingCmt || cmtText.trim().length < 5}
            className="inline-flex items-center gap-1.5 min-h-[38px] px-4 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-medium disabled:opacity-50"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>{analyzingCmt ? '…' : lang === 'fr' ? 'Analyser l’intention & extraire le mot-clé' : 'Analyze intent & extract keyword'}</span>
          </button>
        </form>

        {/* Comments feed */}
        <div className="divide-y divide-slate-100 dark:divide-slate-800 gseo-scroll max-h-[380px] pr-1">
          {filteredComments.length === 0 ? (
            <p className="py-6 text-center text-xs text-slate-500">
              {lang === 'fr' ? 'Aucun commentaire pour ce filtre.' : 'No comments match this filter.'}
            </p>
          ) : (
            filteredComments.map((cmt) => {
              const meta = INTENT_META[cmt.intent];
              return (
                <div key={cmt.id} className="py-4 flex flex-col lg:flex-row lg:items-start justify-between gap-4 text-xs">
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className={`px-2 py-0.5 rounded-md border text-[11px] font-medium ${meta.cls}`}>
                        {lang === 'fr' ? meta.labelFr : meta.labelEn} · {cmt.confidencePct}%
                      </span>
                      <span className="font-semibold text-slate-700 dark:text-slate-300">
                        {PLATFORM_LABELS[cmt.platform]}
                      </span>
                      <span className="text-slate-400">·</span>
                      <span className="text-slate-500 truncate">{cmt.channelName}</span>
                    </div>
                    <p className="text-sm text-slate-900 dark:text-white leading-relaxed">
                      « {cmt.commentText} »
                    </p>
                    <p className="text-[11px] text-slate-500">
                      {cmt.sourceTitle} · {lang === 'fr' ? 'Mot-clé suggéré : ' : 'Suggested keyword: '}
                      <strong className="font-mono text-teal-600 dark:text-teal-400">{cmt.suggestedKeyword}</strong>
                    </p>
                  </div>
                  <div className="shrink-0">
                    {cmt.convertedToOpportunityId ? (
                      <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
                        {lang === 'fr' ? 'Converti en opportunité SEO' : 'Converted to SEO opportunity'}
                      </span>
                    ) : (
                      <button
                        type="button"
                        disabled={convertingId === cmt.id}
                        onClick={() => handleConvert(cmt)}
                        className="inline-flex items-center gap-1.5 min-h-[36px] px-3.5 rounded-xl border border-teal-500/40 bg-teal-500/10 text-teal-700 dark:text-teal-300 hover:bg-teal-500/20 font-medium disabled:opacity-50"
                      >
                        <span>
                          {convertingId === cmt.id
                            ? '…'
                            : lang === 'fr'
                              ? 'Convertir en opportunité SEO'
                              : 'Convert to SEO opportunity'}
                        </span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </section>
    </div>
  );
};
