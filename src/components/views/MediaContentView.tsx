import React, { useRef, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  FileArchive,
  Film,
  Globe,
  HardDrive,
  Image as ImageIcon,
  Lightbulb,
  Lock,
  PenLine,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import type {
  B2MediaAsset,
  ContentDraft,
  IdeaAnalysis,
  InfrastructureMetrics,
  Lang,
  MediaCompressionPreset,
  SiteRecord,
} from '../../../shared/types';
import { api } from '../../lib/api';
import { compressImageInBrowser, formatBytes } from '../../lib/mediaCompression';

interface MediaContentViewProps {
  lang: Lang;
  site?: SiteRecord;
  assets: B2MediaAsset[];
  drafts: ContentDraft[];
  ideaAnalyses: IdeaAnalysis[];
  infra: InfrastructureMetrics;
  creditsBalance: number;
  onRefresh: () => void;
}

type VaultHealthResult = Awaited<ReturnType<typeof api.checkB2Health>>;

export const MediaContentView: React.FC<MediaContentViewProps> = ({
  lang,
  site,
  assets,
  drafts,
  ideaAnalyses,
  infra,
  creditsBalance,
  onRefresh,
}) => {
  const fileRef = useRef<HTMLInputElement>(null);
  const [tab, setTab] = useState<'images' | 'video' | 'idea' | 'studio'>('images');
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState('');
  const [uploadNote, setUploadNote] = useState('');
  const [uploadError, setUploadError] = useState('');
  const [dragOver, setDragOver] = useState(false);
  const [altDrafts, setAltDrafts] = useState<Record<string, string>>({});
  const [compressionPreset, setCompressionPreset] = useState<MediaCompressionPreset>('balanced');
  const [autoCompress, setAutoCompress] = useState(true);
  const [uploadClass, setUploadClass] = useState<B2MediaAsset['classification']>('informative');
  const [uploadPublic, setUploadPublic] = useState(true);
  const [protectWoo, setProtectWoo] = useState(false);
  const [mediaMetaDrafts, setMediaMetaDrafts] = useState<
    Record<string, { transcriptStatus: 'none' | 'authorized' | 'completed'; schemaJsonLd: string }>
  >({});

  // Vault health diagnostic (tucked inside admin details)
  const [vaultChecking, setVaultChecking] = useState(false);
  const [vaultHealth, setVaultHealth] = useState<VaultHealthResult | null>(null);
  const [copiedPolicy, setCopiedPolicy] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [busyAssetId, setBusyAssetId] = useState<string | null>(null);
  const [copiedLinkId, setCopiedLinkId] = useState<string | null>(null);
  const [brokenPreviewIds, setBrokenPreviewIds] = useState<Record<string, boolean>>({});

  // Idea Intelligence
  const [ideaKind, setIdeaKind] = useState<IdeaAnalysis['inputKind']>('topic');
  const [ideaText, setIdeaText] = useState('');
  const [ideaBusy, setIdeaBusy] = useState(false);
  const [ideaMsg, setIdeaMsg] = useState('');

  // Content Studio
  const [kw, setKw] = useState('');
  const [kind, setKind] = useState<ContentDraft['kind']>('article');
  const [generating, setGenerating] = useState(false);
  const [studioMsg, setStudioMsg] = useState('');
  const [approvingId, setApprovingId] = useState<string | null>(null);

  const processFiles = async (fileList: FileList | File[]) => {
    const files = Array.from(fileList || []);
    if (!files.length) return;
    setUploading(true);
    setUploadNote('');
    setUploadError('');

    let totalOriginal = 0;
    let totalCompressed = 0;
    let b2Count = 0;
    let sandboxCount = 0;
    let deduplicatedCount = 0;
    const errors: string[] = [];
    const b2Warnings: string[] = [];

    try {
      for (let i = 0; i < files.length; i++) {
        const rawFile = files[i];
        setUploadProgress(
          lang === 'fr'
            ? `Compression automatique (${i + 1}/${files.length}) : ${rawFile.name}…`
            : `Auto-compressing (${i + 1}/${files.length}): ${rawFile.name}…`
        );

        try {
          const preCompressed = autoCompress
            ? await compressImageInBrowser(rawFile, {
                preset: compressionPreset,
                purpose: 'standard',
                protectOriginal: protectWoo,
              })
            : {
                file: rawFile,
                originalBytes: rawFile.size,
                compressedBytes: rawFile.size,
                savedPct: 0,
                clientCompressed: false,
              };

          const inferredClass: B2MediaAsset['classification'] =
            rawFile.type.startsWith('video/') || rawFile.type.startsWith('audio/')
              ? 'media'
              : rawFile.type === 'application/pdf' || rawFile.type === 'application/zip'
              ? 'document'
              : uploadClass;

          const res = await api.compressAndUploadB2Media(preCompressed.file, {
            siteId: site?.id,
            preset: compressionPreset,
            purpose: 'standard',
            classification: inferredClass,
            protectOriginal: protectWoo,
            isPublic: inferredClass === 'document' ? false : uploadPublic,
            originalSizeBytes: preCompressed.originalBytes,
          });

          totalOriginal += res.compression.originalBytes;
          totalCompressed += res.compression.compressedBytes;
          if (res.deduplicated) {
            deduplicatedCount += 1;
          } else if (res.storedIn === 'backblaze_b2') {
            b2Count += 1;
          } else {
            sandboxCount += 1;
            if (res.b2Error) b2Warnings.push(res.b2Error);
          }
        } catch (err) {
          errors.push(`${rawFile.name}: ${err instanceof Error ? err.message : 'Erreur compression/envoi'}`);
        }
      }

      if (b2Count > 0 || sandboxCount > 0 || deduplicatedCount > 0) {
        const savedBytes = Math.max(0, totalOriginal - totalCompressed);
        const savedPct = totalOriginal > 0 ? Number(((savedBytes / totalOriginal) * 100).toFixed(1)) : 0;
        const msgParts: string[] = [];
        if (b2Count > 0) {
          msgParts.push(
            lang === 'fr'
              ? `${b2Count} fichier(s) compressé(s) (${formatBytes(totalOriginal)} → ${formatBytes(totalCompressed)}, -${savedPct}%) et envoyé(s) sur Backblaze B2`
              : `${b2Count} file(s) compressed (${formatBytes(totalOriginal)} → ${formatBytes(totalCompressed)}, -${savedPct}%) and stored in Backblaze B2`
          );
        }
        if (sandboxCount > 0) {
          msgParts.push(
            lang === 'fr'
              ? `${sandboxCount} fichier(s) enregistré(s) en secours local (${formatBytes(totalOriginal)} → ${formatBytes(totalCompressed)}, -${savedPct}%)`
              : `${sandboxCount} file(s) stored in local fallback vault (${formatBytes(totalOriginal)} → ${formatBytes(totalCompressed)}, -${savedPct}%)`
          );
        }
        if (deduplicatedCount > 0) {
          msgParts.push(
            lang === 'fr'
              ? `${deduplicatedCount} doublon(s) évité(s) par empreinte SHA-256`
              : `${deduplicatedCount} duplicate(s) skipped via SHA-256`
          );
        }
        msgParts.push(lang === 'fr' ? '0 octet média & 0 base64 dans Supabase' : '0 media bytes & 0 base64 in Supabase');
        setUploadNote(msgParts.join(' · '));
      }
      if (b2Warnings.length > 0) {
        errors.unshift(
          lang === 'fr'
            ? `Non transféré dans votre bucket Backblaze B2 (${b2Warnings[0]}). Ouvrez « Diagnostic stockage Backblaze B2 » ci-dessous.`
            : `Not uploaded to your Backblaze B2 bucket (${b2Warnings[0]}). Check storage diagnostics below.`
        );
      }
      if (errors.length > 0) {
        setUploadError(errors.join(' | '));
      }
      onRefresh();
    } finally {
      setUploading(false);
      setUploadProgress('');
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      void processFiles(e.target.files);
    }
  };

  const handleCheckVault = async () => {
    setVaultChecking(true);
    setUploadError('');
    try {
      const res = await api.checkB2Health();
      setVaultHealth(res);
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Erreur vérification du coffre');
    } finally {
      setVaultChecking(false);
    }
  };

  const handleCopyPolicy = () => {
    if (!vaultHealth?.corsTemplate) return;
    navigator.clipboard?.writeText(JSON.stringify(vaultHealth.corsTemplate, null, 2)).catch(() => {});
    setCopiedPolicy(true);
    setTimeout(() => setCopiedPolicy(false), 1800);
  };

  const handleDownloadAsset = async (asset: B2MediaAsset) => {
    setBusyAssetId(asset.id);
    setUploadError('');
    setUploadNote('');
    try {
      const res = await api.getB2DownloadUrl(asset.id);
      const targetUrl = res.downloadUrl || asset.publicUrl;
      if (targetUrl) {
        const link = document.createElement('a');
        link.href = targetUrl;
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        document.body.appendChild(link);
        link.click();
        link.remove();
        setUploadNote(
          lang === 'fr'
            ? 'Média ouvert depuis votre Coffre Backblaze B2 (0 egress consommé côté Supabase).'
            : 'Media opened from your Backblaze B2 Vault (0 Supabase egress used).'
        );
      } else {
        setUploadNote(
          lang === 'fr'
            ? 'Le fichier n’a pas encore d’objet binaire distant associé.'
            : 'This asset has no remote binary object yet.'
        );
      }
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Erreur téléchargement');
    } finally {
      setBusyAssetId(null);
    }
  };

  const handleDeleteAsset = async (assetId: string) => {
    setBusyAssetId(assetId);
    setUploadError('');
    setUploadNote('');
    try {
      const res = await api.deleteB2Asset(assetId);
      setConfirmDeleteId(null);
      setUploadNote(
        res.deletedRemote
          ? lang === 'fr'
            ? 'Média supprimé définitivement de Backblaze B2.'
            : 'Media permanently removed from Backblaze B2.'
          : lang === 'fr'
          ? 'Média retiré de votre bibliothèque.'
          : 'Media removed from your library.'
      );
      onRefresh();
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Erreur suppression');
    } finally {
      setBusyAssetId(null);
    }
  };

  const saveAlt = async (assetId: string) => {
    const text = altDrafts[assetId];
    if (text === undefined) return;
    await api.updateB2Alt(assetId, text);
    setUploadNote(lang === 'fr' ? 'Description d’accessibilité enregistrée.' : 'Accessibility ALT description saved.');
    onRefresh();
  };

  const handleToggleVisibility = async (asset: B2MediaAsset) => {
    const currentlyPublic =
      typeof asset.isPublic === 'boolean'
        ? asset.isPublic
        : asset.classification !== 'document' && asset.mediaKind !== 'pdf' && asset.mediaKind !== 'zip';
    const nextPublic = !currentlyPublic;
    setBusyAssetId(asset.id);
    setUploadError('');
    try {
      await api.updateB2Visibility(asset.id, nextPublic);
      setUploadNote(
        nextPublic
          ? lang === 'fr'
            ? `${asset.filename} est désormais accessible publiquement (même avec le bucket B2 en mode privé).`
            : `${asset.filename} is now publicly accessible (even with a private B2 bucket).`
          : lang === 'fr'
            ? `${asset.filename} est désormais privé (authentification requise).`
            : `${asset.filename} is now private (authentication required).`
      );
      onRefresh();
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Erreur changement visibilité');
    } finally {
      setBusyAssetId(null);
    }
  };

  const handleCopyPublicLink = (asset: B2MediaAsset) => {
    const rel = asset.publicUrl || `/api/storage/b2/public/${encodeURIComponent(asset.id)}`;
    const fullUrl = /^https?:\/\//i.test(rel) ? rel : `${window.location.origin}${rel}`;
    navigator.clipboard?.writeText(fullUrl).catch(() => {});
    setCopiedLinkId(asset.id);
    setTimeout(() => setCopiedLinkId(null), 2000);
  };

  const saveVideoAudioMeta = async (asset: B2MediaAsset) => {
    const draft = mediaMetaDrafts[asset.id] || {
      transcriptStatus: asset.transcriptStatus || 'none',
      schemaJsonLd: asset.schemaJsonLd || '',
    };
    setBusyAssetId(asset.id);
    try {
      await api.updateB2MediaMeta(asset.id, {
        transcriptStatus: draft.transcriptStatus,
        schemaJsonLd: draft.schemaJsonLd,
      });
      setUploadNote(
        lang === 'fr'
          ? `Informations vidéo/audio mises à jour pour ${asset.filename}.`
          : `Video/audio metadata updated for ${asset.filename}.`
      );
      onRefresh();
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Erreur mise à jour média');
    } finally {
      setBusyAssetId(null);
    }
  };

  const handleAnalyzeIdea = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!site || !ideaText.trim() || ideaBusy) return;
    setIdeaBusy(true);
    setIdeaMsg('');
    try {
      const res = await api.analyzeIdea({ siteId: site.id, inputKind: ideaKind, content: ideaText.trim(), lang });
      setIdeaMsg(
        lang === 'fr'
          ? `Analyse terminée et ajoutée (${res.creditsBalance} crédits restants).`
          : `Analysis completed (${res.creditsBalance} credits remaining).`
      );
      setIdeaText('');
      onRefresh();
    } catch (err) {
      setIdeaMsg(err instanceof Error ? `${err.message} (remboursé si débité)` : 'Erreur analyse');
    } finally {
      setIdeaBusy(false);
    }
  };

  const handleGenerateBrief = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!site || !kw.trim()) return;
    setGenerating(true);
    setStudioMsg('');
    try {
      const res = await api.aiContentBrief({
        siteId: site.id,
        targetKeyword: kw.trim(),
        kind,
        lang,
      });
      setStudioMsg(
        lang === 'fr'
          ? `Brouillon prêt : « ${res.draft.title} » (${res.creditsBalance} crédits restants).`
          : `Draft ready: "${res.draft.title}" (${res.creditsBalance} credits remaining).`
      );
      setKw('');
      onRefresh();
    } catch (err) {
      setStudioMsg(err instanceof Error ? `${err.message} (crédits remboursés si prélevés)` : 'Erreur génération');
    } finally {
      setGenerating(false);
    }
  };

  const handleApproveDraft = async (draftId: string) => {
    setApprovingId(draftId);
    try {
      await api.approveDraft(draftId);
      onRefresh();
    } finally {
      setApprovingId(null);
    }
  };

  const imageAndDocAssets = assets.filter((a) => a.mediaKind !== 'video' && a.mediaKind !== 'audio');
  const videoAudioAssets = assets.filter((a) => a.mediaKind === 'video' || a.mediaKind === 'audio');
  const imageOnlyAssets = imageAndDocAssets.filter((a) => a.mediaKind === 'image');
  const missingAltCount = imageOnlyAssets.filter((a) => a.seoStatus === 'missing_alt' || !a.altText?.trim()).length;

  return (
    <div className="space-y-6">
      {/* Header + 4 Clear Tabs */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-semibold text-slate-900 dark:text-white">
            {lang === 'fr' ? 'Studio & Médias (Compression Auto → Backblaze B2)' : 'Studio & Media (Auto-Compressed → Backblaze B2)'}
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
            {lang === 'fr'
              ? 'Compression automatique avant envoi Backblaze B2 (Images WebP, Vidéos H.264, Audio MP3, PDF allégés) · 0 octet média & 0 base64 dans Supabase.'
              : 'Automatic compression before Backblaze B2 upload (WebP images, H.264 videos, MP3 audio, compressed PDFs) · 0 media bytes & 0 base64 in Supabase.'}
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-900 rounded-xl w-fit flex-wrap">
          {([
            ['images', lang === 'fr' ? 'Images & PDF' : 'Images & PDF', ImageIcon],
            ['video', lang === 'fr' ? 'Vidéos & Audio' : 'Video & Audio', Film],
            ['idea', lang === 'fr' ? 'Idées de sujets' : 'Topic Ideas', Lightbulb],
            ['studio', lang === 'fr' ? 'Rédaction SEO' : 'SEO Writing', PenLine],
          ] as const).map(([id, label, Icon]) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`inline-flex items-center gap-1.5 px-3 py-2 min-h-[38px] text-xs font-medium rounded-lg whitespace-nowrap transition-colors ${
                tab === id
                  ? 'bg-white dark:bg-[#0F1623] text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Feedback messages */}
      {uploadProgress && (
        <p className="text-xs text-indigo-700 dark:text-indigo-300 bg-indigo-500/10 border border-indigo-500/20 rounded-xl px-4 py-3 font-medium">
          {uploadProgress}
        </p>
      )}
      {uploadNote && (
        <p className="text-xs text-teal-700 dark:text-teal-300 bg-teal-500/10 border border-teal-500/20 rounded-xl px-4 py-3">
          {uploadNote}
        </p>
      )}
      {uploadError && (
        <p className="text-xs text-rose-700 dark:text-rose-300 bg-rose-500/10 border border-rose-500/20 rounded-xl px-4 py-3">
          {uploadError}
        </p>
      )}

      {/* Hidden shared multi-file input */}
      <input
        ref={fileRef}
        type="file"
        multiple
        accept="image/*,video/*,audio/*,application/pdf,application/zip"
        className="hidden"
        onChange={handleFileChange}
      />

      {/* TAB 1: IMAGES & DOCUMENTS */}
      {tab === 'images' && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-4 flex flex-col justify-between">
              <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                <span className="inline-flex items-center gap-1.5">
                  <HardDrive className="w-4 h-4 text-teal-500" />
                  <span>{lang === 'fr' ? 'Backblaze B2 compressé' : 'Compressed Backblaze B2'}</span>
                </span>
                <span className="font-mono text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
                  -{infra.backblazeB2.savedPct ?? 0}%
                </span>
              </div>
              <p className="mt-2 font-mono text-2xl font-semibold tabular-nums text-slate-900 dark:text-white">
                {infra.backblazeB2.totalMb} Mo
              </p>
              <p className="text-[11px] text-slate-500 mt-1">
                {lang === 'fr'
                  ? `${infra.supabase.compressionSavingsMb ?? 0} Mo économisés avant envoi · 0 base64 & 0 média dans Supabase`
                  : `${infra.supabase.compressionSavingsMb ?? 0} MB saved before upload · 0 base64 & 0 media in Supabase`}
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-4 flex flex-col justify-between">
              <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                <span className="inline-flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-emerald-500" />
                  <span>{lang === 'fr' ? 'Économie Supabase 500 Mo' : 'Supabase 500 MB Guard'}</span>
                </span>
                <span className="font-mono text-[11px] text-teal-600 dark:text-teal-400">
                  {infra.supabase.estimatedDiskMb}/{infra.supabase.diskBudgetMb} Mo
                </span>
              </div>
              <p className="mt-2 font-mono text-2xl font-semibold tabular-nums text-slate-900 dark:text-white">
                {imageOnlyAssets.length - missingAltCount} / {imageOnlyAssets.length || 0}
              </p>
              <p className="text-[11px] text-slate-500 mt-1">
                {missingAltCount > 0
                  ? lang === 'fr'
                    ? `${missingAltCount} image(s) sans texte ALT · Egress HTTP -${infra.supabase.egressSavedPct ?? 0}%`
                    : `${missingAltCount} image(s) missing ALT · HTTP Egress -${infra.supabase.egressSavedPct ?? 0}%`
                  : lang === 'fr'
                  ? `Toutes décrites · Egress HTTP réduit de ${infra.supabase.egressSavedPct ?? 0}%`
                  : `All described · HTTP Egress saved ${infra.supabase.egressSavedPct ?? 0}%`}
              </p>
            </div>

            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragOver(true);
              }}
              onDragLeave={() => setDragOver(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragOver(false);
                if (e.dataTransfer.files?.length) void processFiles(e.dataTransfer.files);
              }}
              className={`rounded-2xl border p-4 flex flex-col justify-between gap-2.5 transition-colors ${
                dragOver
                  ? 'border-teal-500 bg-teal-500/10'
                  : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623]'
              }`}
            >
              <div className="grid grid-cols-2 gap-2 text-[11px]">
                <select
                  value={uploadClass}
                  onChange={(e) => setUploadClass(e.target.value as B2MediaAsset['classification'])}
                  className="min-h-[34px] rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2 text-slate-800 dark:text-slate-200"
                >
                  <option value="informative">Image informative</option>
                  <option value="product">Photo produit</option>
                  <option value="logo">Logo</option>
                  <option value="decorative">Décorative</option>
                  <option value="document">PDF / Document</option>
                  <option value="media">Vidéo / Audio</option>
                </select>
                <select
                  value={compressionPreset}
                  onChange={(e) => setCompressionPreset(e.target.value as MediaCompressionPreset)}
                  className="min-h-[34px] rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2 text-slate-800 dark:text-slate-200"
                >
                  <option value="max_economy">Économie maximale</option>
                  <option value="balanced">Compression équilibrée</option>
                  <option value="high_quality">Haute qualité</option>
                </select>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600 dark:text-slate-300">
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={autoCompress}
                    onChange={(e) => setAutoCompress(e.target.checked)}
                    className="w-3.5 h-3.5 accent-teal-600"
                  />
                  <span>{lang === 'fr' ? 'Compression auto' : 'Auto compress'}</span>
                </label>
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={uploadPublic}
                    onChange={(e) => setUploadPublic(e.target.checked)}
                    className="w-3.5 h-3.5 accent-teal-600"
                  />
                  <span>{lang === 'fr' ? 'Public (tous)' : 'Public (everyone)'}</span>
                </label>
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={protectWoo}
                    onChange={(e) => setProtectWoo(e.target.checked)}
                    className="w-3.5 h-3.5 accent-teal-600"
                  />
                  <span>{lang === 'fr' ? 'Protéger originaux' : 'Protect originals'}</span>
                </label>
              </div>
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                disabled={uploading}
                className="w-full inline-flex items-center justify-center gap-2 min-h-[40px] rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-medium disabled:opacity-60"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>
                  {uploading
                    ? lang === 'fr' ? 'Compression & envoi…' : 'Compressing & uploading…'
                    : lang === 'fr' ? 'Glisser ou choisir (Images, Vidéo, Audio, PDF)' : 'Drop or choose (Images, Video, Audio, PDF)'}
                </span>
              </button>
            </div>
          </div>

          {/* Image & Document Inventory */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-teal-500" />
                <span>{lang === 'fr' ? 'Bibliothèque compressée (Images, Logos & PDF sur Backblaze B2)' : 'Compressed Library (Images, Logos & PDF on Backblaze B2)'}</span>
              </h2>
              <span className="text-xs font-mono tabular-nums text-slate-500">
                {imageAndDocAssets.length} {lang === 'fr' ? 'fichiers' : 'files'}
              </span>
            </div>
            {imageAndDocAssets.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500">
                {lang === 'fr'
                  ? 'Ajoutez vos premières images, logos ou PDF : le moteur les compresse automatiquement avant stockage sur Backblaze B2.'
                  : 'Upload your first images, logos or PDFs: the engine compresses them before Backblaze B2 storage.'}
              </div>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800/70 gseo-scroll max-h-[380px] pr-1">
                {imageAndDocAssets.map((asset) => {
                  const hasCompression = Boolean(asset.originalSizeBytes && asset.originalSizeBytes > asset.sizeBytes);
                  const savedPct = asset.compressionSavedPct ?? (
                    hasCompression && asset.originalSizeBytes
                      ? Number((((asset.originalSizeBytes - asset.sizeBytes) / asset.originalSizeBytes) * 100).toFixed(1))
                      : 0
                  );
                  const isPublicAsset =
                    typeof asset.isPublic === 'boolean'
                      ? asset.isPublic
                      : asset.classification === 'logo' ||
                        (asset.classification !== 'document' && asset.mediaKind !== 'pdf' && asset.mediaKind !== 'zip');
                  const thumbUrl = asset.publicUrl || (isPublicAsset ? `/api/storage/b2/public/${encodeURIComponent(asset.id)}` : '');
                  return (
                    <div key={asset.id} className="p-4 sm:px-5 flex flex-col xl:flex-row xl:items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        {asset.mediaKind === 'image' && thumbUrl && !brokenPreviewIds[asset.id] ? (
                          <img
                            src={thumbUrl}
                            alt={asset.altText || asset.filename}
                            loading="lazy"
                            onError={() => setBrokenPreviewIds((prev) => ({ ...prev, [asset.id]: true }))}
                            className="w-11 h-11 rounded-lg object-cover border border-slate-200 dark:border-slate-700 shrink-0 bg-slate-100 dark:bg-slate-900"
                          />
                        ) : (
                          <div className="w-11 h-11 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 flex items-center justify-center shrink-0 text-slate-500">
                            {asset.mediaKind === 'pdf' || asset.mediaKind === 'zip' || asset.classification === 'document' ? (
                              <FileArchive className="w-5 h-5" />
                            ) : (
                              <ImageIcon className="w-5 h-5" />
                            )}
                          </div>
                        )}
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="text-sm font-medium text-slate-900 dark:text-white truncate">{asset.filename}</p>
                            <span
                              className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-medium border ${
                                isPublicAsset
                                  ? 'bg-teal-500/10 border-teal-500/25 text-teal-700 dark:text-teal-300'
                                  : 'bg-slate-500/10 border-slate-500/25 text-slate-600 dark:text-slate-300'
                              }`}
                            >
                              {isPublicAsset ? <Globe className="w-2.5 h-2.5" /> : <Lock className="w-2.5 h-2.5" />}
                              <span>{isPublicAsset ? 'Public (tous)' : 'Privé'}</span>
                            </span>
                            {savedPct > 0 && (
                              <span className="inline-flex items-center rounded bg-emerald-500/10 border border-emerald-500/20 px-1.5 py-0.5 text-[10px] font-mono font-semibold text-emerald-700 dark:text-emerald-300">
                                {asset.originalSizeBytes ? `${formatBytes(asset.originalSizeBytes)} → ` : ''}
                                {formatBytes(asset.sizeBytes)} (-{savedPct}%)
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-slate-500 mt-0.5 truncate">
                            {asset.classification === 'product'
                              ? 'Produit'
                              : asset.classification === 'logo'
                              ? 'Logo'
                              : asset.classification === 'document'
                              ? 'Document / PDF'
                              : asset.classification === 'decorative'
                              ? 'Décorative'
                              : 'Informative'}
                            {' · '}
                            {formatBytes(asset.sizeBytes)}
                            {asset.compressionMethod ? ` · ${asset.compressionMethod}` : ''}
                            {asset.dimensions ? ` · ${asset.dimensions}` : ''}
                            {asset.protectedWooCommerce ? ' · Original protégé' : ''}
                            {' · '}
                            <span
                              className={
                                asset.seoStatus === 'optimized'
                                  ? 'text-emerald-600 dark:text-emerald-400 font-medium'
                                  : 'text-amber-600 dark:text-amber-400 font-medium'
                              }
                            >
                              {asset.seoStatus === 'optimized'
                                ? 'Optimisé'
                                : asset.seoStatus === 'missing_alt'
                                ? 'Description manquante'
                                : 'À vérifier'}
                            </span>
                          </p>
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 shrink-0 w-full xl:w-auto">
                        <input
                          value={altDrafts[asset.id] ?? asset.altText}
                          onChange={(e) => setAltDrafts((p) => ({ ...p, [asset.id]: e.target.value }))}
                          placeholder={lang === 'fr' ? 'Décrivez le média pour Google et l’accessibilité' : 'Describe media for search & accessibility'}
                          className="flex-1 min-w-[160px] xl:w-52 min-h-[38px] rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-xs text-slate-900 dark:text-white"
                        />
                        <button
                          type="button"
                          onClick={() => saveAlt(asset.id)}
                          className="min-h-[38px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
                        >
                          {lang === 'fr' ? 'Enregistrer' : 'Save'}
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleToggleVisibility(asset)}
                          disabled={busyAssetId === asset.id}
                          className="min-h-[38px] px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1 disabled:opacity-50"
                          title={isPublicAsset ? 'Passer en accès privé' : 'Rendre accessible à tous'}
                        >
                          {isPublicAsset ? <Lock className="w-3.5 h-3.5" /> : <Globe className="w-3.5 h-3.5 text-teal-500" />}
                          <span>{isPublicAsset ? 'Privé' : 'Public'}</span>
                        </button>
                        {isPublicAsset && (
                          <button
                            type="button"
                            onClick={() => handleCopyPublicLink(asset)}
                            className="min-h-[38px] px-2.5 rounded-lg border border-teal-500/30 bg-teal-500/10 text-xs font-medium text-teal-700 dark:text-teal-300 hover:bg-teal-500/20 inline-flex items-center gap-1"
                            title="Copier le lien public permanent"
                          >
                            {copiedLinkId === asset.id ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                            <span>{copiedLinkId === asset.id ? 'Copié' : 'Lien public'}</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => void handleDownloadAsset(asset)}
                          disabled={busyAssetId === asset.id}
                          className="min-h-[38px] px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1 disabled:opacity-50"
                          title="Ouvrir"
                        >
                          <Download className="w-3.5 h-3.5" />
                          <span>{lang === 'fr' ? 'Voir' : 'Open'}</span>
                        </button>
                        {confirmDeleteId === asset.id ? (
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => void handleDeleteAsset(asset.id)}
                              disabled={busyAssetId === asset.id}
                              className="min-h-[38px] px-2.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-medium disabled:opacity-50"
                            >
                              Confirmer
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="min-h-[38px] px-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs text-slate-600 dark:text-slate-300"
                            >
                              Annuler
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(asset.id)}
                            className="min-h-[38px] px-2.5 rounded-lg border border-rose-200 dark:border-rose-900/60 text-xs text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 inline-flex items-center gap-1"
                            title="Supprimer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Discreet collapsed admin diagnostic */}
          <details className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-4 text-xs">
            <summary className="cursor-pointer font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white">
              {lang === 'fr' ? 'Diagnostic stockage Backblaze B2 & protection Supabase 500 Mo' : 'Backblaze B2 & Supabase 500 MB Guard diagnostics'}
            </summary>
            <div className="mt-3 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-slate-500">
                  {infra.backblazeB2.configured
                    ? lang === 'fr'
                      ? 'Backblaze B2 S3 est actif : compression multi-format (WebP, H.264, MP3, Ghostscript PDF) avant envoi.'
                      : 'Backblaze B2 S3 active: multi-format compression (WebP, H.264, MP3, Ghostscript PDF) before upload.'
                    : lang === 'fr'
                    ? 'Mode coffre local actif (0 octet dans Supabase). Ajoutez les variables B2_* pour synchroniser directement vers votre bucket Backblaze.'
                    : 'Local sandbox vault active (0 bytes in Supabase). Configure B2_* env vars to push directly to your Backblaze bucket.'}
                </p>
                <button
                  type="button"
                  onClick={handleCheckVault}
                  disabled={vaultChecking}
                  className="inline-flex items-center gap-1.5 min-h-[34px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-60"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${vaultChecking ? 'animate-spin' : ''}`} />
                  <span>{vaultChecking ? 'Vérification…' : 'Vérifier la connexion'}</span>
                </button>
              </div>
              {vaultHealth && (
                <div className="rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200/70 dark:border-slate-800 p-3 space-y-2">
                  <p className="font-medium text-slate-900 dark:text-white">
                    Statut :{' '}
                    <span className={vaultHealth.configured && vaultHealth.ok ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400'}>
                      {vaultHealth.configured && vaultHealth.ok ? 'Backblaze B2 connecté' : 'Échec connexion bucket Backblaze B2 (secours local actif)'}
                    </span>
                  </p>
                  <p className="text-slate-500">
                    Bucket cible : <span className="font-mono text-slate-700 dark:text-slate-300">{vaultHealth.bucket}</span>
                    {vaultHealth.region ? ` · Région : ${vaultHealth.region}` : ''}
                    {vaultHealth.endpoint ? ` · Endpoint : ${vaultHealth.endpoint}` : ''}
                  </p>
                  {vaultHealth.availableBuckets && vaultHealth.availableBuckets.length > 0 && (
                    <p className="text-teal-700 dark:text-teal-300">
                      Buckets détectés sur ce compte B2 : <span className="font-mono font-semibold">{vaultHealth.availableBuckets.join(', ')}</span>
                    </p>
                  )}
                  {vaultHealth.error && <p className="text-rose-600 dark:text-rose-400">{vaultHealth.error}</p>}
                  {vaultHealth.corsTemplate && (
                    <div className="flex items-center justify-between gap-2 pt-1">
                      <span className="text-slate-500">Règles CORS prêtes pour votre bucket B2</span>
                      <button
                        type="button"
                        onClick={handleCopyPolicy}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-[11px]"
                      >
                        {copiedPolicy ? <Check className="w-3 h-3 text-teal-500" /> : <Copy className="w-3 h-3" />}
                        <span>{copiedPolicy ? 'Copié' : 'Copier'}</span>
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          </details>
        </div>
      )}

      {/* TAB 2: VIDEO & AUDIO */}
      {tab === 'video' && (
        <div className="space-y-5">
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                  <Film className="w-4 h-4 text-teal-500" />
                  <span>{lang === 'fr' ? 'Atelier Vidéos & Audio (Transcodage auto → Backblaze B2)' : 'Video & Audio Workshop (Auto Transcode → Backblaze B2)'}</span>
                </h2>
                <p className="text-xs text-slate-500 mt-1">
                  {lang === 'fr'
                    ? 'Vos vidéos (H.264/AAC FastStart) et audios (MP3 optimisé) sont compressés automatiquement avant Backblaze B2 sans jamais toucher à Supabase.'
                    : 'Videos (H.264/AAC FastStart) and audio (optimized MP3) are automatically compressed before Backblaze B2 without touching Supabase.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                disabled={uploading}
                className="inline-flex items-center gap-1.5 min-h-[38px] px-4 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-medium disabled:opacity-60"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>{uploading ? 'Compression en cours…' : lang === 'fr' ? 'Compresser & envoyer vidéo/audio' : 'Compress & upload video/audio'}</span>
              </button>
            </div>

            {videoAudioAssets.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 p-8 text-center text-xs text-slate-500">
                {lang === 'fr'
                  ? 'Aucun fichier vidéo ou audio rattaché à ce site pour le moment. Vous pouvez aussi analyser vos chaînes YouTube dans Métiers & Agence → SEO Vidéo.'
                  : 'No video or audio files attached yet. You can also inspect your YouTube channels under Specialties & Agency → Video SEO.'}
              </div>
            ) : (
              <div className="space-y-3">
                {videoAudioAssets.map((va) => {
                  const draft = mediaMetaDrafts[va.id] || {
                    transcriptStatus: va.transcriptStatus || 'none',
                    schemaJsonLd: va.schemaJsonLd || '',
                  };
                  const savedPct = va.compressionSavedPct ?? 0;
                  return (
                    <div
                      key={va.id}
                      className="p-4 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200/70 dark:border-slate-800 text-xs space-y-2.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="font-medium text-slate-900 dark:text-white">{va.filename}</p>
                          {savedPct > 0 && (
                            <span className="inline-flex items-center rounded bg-emerald-500/10 border border-emerald-500/20 px-1.5 py-0.5 text-[10px] font-mono font-semibold text-emerald-700 dark:text-emerald-300">
                              {va.originalSizeBytes ? `${formatBytes(va.originalSizeBytes)} → ` : ''}
                              {formatBytes(va.sizeBytes)} (-{savedPct}%)
                            </span>
                          )}
                        </div>
                        <span className="font-mono text-slate-500">
                          {formatBytes(va.sizeBytes)} {va.compressionMethod ? `· ${va.compressionMethod}` : ''} · Backblaze B2
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <label className="text-slate-500">Transcription :</label>
                        <select
                          value={draft.transcriptStatus}
                          onChange={(e) =>
                            setMediaMetaDrafts((prev) => ({
                              ...prev,
                              [va.id]: { ...draft, transcriptStatus: e.target.value as 'none' | 'authorized' | 'completed' },
                            }))
                          }
                          className="min-h-[34px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 text-xs"
                        >
                          <option value="none">Aucune (non transcrite)</option>
                          <option value="authorized">Autorisée (en attente)</option>
                          <option value="completed">Terminée</option>
                        </select>
                        <button
                          type="button"
                          disabled={busyAssetId === va.id}
                          onClick={() => saveVideoAudioMeta(va)}
                          className="min-h-[34px] px-3 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-xs font-medium disabled:opacity-50"
                        >
                          {lang === 'fr' ? 'Enregistrer les informations' : 'Save details'}
                        </button>
                        <button
                          type="button"
                          disabled={busyAssetId === va.id}
                          onClick={() => void handleToggleVisibility(va)}
                          className="min-h-[34px] px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 inline-flex items-center gap-1"
                        >
                          {va.isPublic !== false ? <Lock className="w-3.5 h-3.5" /> : <Globe className="w-3.5 h-3.5 text-teal-500" />}
                          <span>{va.isPublic !== false ? 'Passer privé' : 'Rendre public'}</span>
                        </button>
                        {va.isPublic !== false && (
                          <button
                            type="button"
                            onClick={() => handleCopyPublicLink(va)}
                            className="min-h-[34px] px-2.5 rounded-lg border border-teal-500/30 bg-teal-500/10 text-xs font-medium text-teal-700 dark:text-teal-300 inline-flex items-center gap-1"
                          >
                            {copiedLinkId === va.id ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                            <span>{copiedLinkId === va.id ? 'Copié' : 'Lien public'}</span>
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={busyAssetId === va.id}
                          onClick={() => void handleDownloadAsset(va)}
                          className="min-h-[34px] px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 inline-flex items-center gap-1"
                        >
                          <Download className="w-3.5 h-3.5" />
                          <span>Ouvrir</span>
                        </button>
                      </div>
                      <textarea
                        rows={3}
                        value={draft.schemaJsonLd}
                        onChange={(e) =>
                          setMediaMetaDrafts((prev) => ({
                            ...prev,
                            [va.id]: { ...draft, schemaJsonLd: e.target.value },
                          }))
                        }
                        placeholder='{"@context":"https://schema.org","@type":"VideoObject","name":"..."}'
                        className="w-full p-2.5 rounded-lg bg-slate-950 text-teal-300 font-mono text-[11px] border border-slate-800"
                      />
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: TOPIC IDEAS */}
      {tab === 'idea' && (
        <div className="space-y-5">
          <form onSubmit={handleAnalyzeIdea} className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                <Lightbulb className="w-4 h-4 text-amber-500" />
                <span>{lang === 'fr' ? 'Validation d’idées de sujets' : 'Topic idea validator'}</span>
              </h2>
              <span className="text-xs font-mono tabular-nums text-slate-500">
                Coût : 4 crédits · Solde : {creditsBalance}
              </span>
            </div>
            <p className="text-xs text-slate-500">
              {lang === 'fr'
                ? 'Testez un sujet, une question client, une offre ou une adresse de page pour connaître son potentiel et éviter les contenus en double.'
                : 'Test a topic, customer question, offer, or page URL to check potential and avoid overlapping content.'}
            </p>
            <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
              <select
                value={ideaKind}
                onChange={(e) => setIdeaKind(e.target.value as IdeaAnalysis['inputKind'])}
                className="md:col-span-3 min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-sm"
              >
                <option value="topic">Sujet</option>
                <option value="question">Question</option>
                <option value="text">Texte</option>
                <option value="url">Adresse de page</option>
                <option value="offer">Offre commerciale</option>
                <option value="document">Document</option>
                <option value="image">Image (description)</option>
                <option value="video">Vidéo (sujet)</option>
              </select>
              <input
                value={ideaText}
                onChange={(e) => setIdeaText(e.target.value)}
                placeholder="Décrivez votre idée, offre, question ou page…"
                className="md:col-span-6 min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-sm"
              />
              <button
                type="submit"
                disabled={!site || !ideaText.trim() || ideaBusy}
                className="md:col-span-3 min-h-[44px] rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-sm font-medium disabled:opacity-50"
              >
                {ideaBusy ? 'Analyse…' : 'Analyser l’idée'}
              </button>
            </div>
            {ideaMsg && <p className="text-xs text-teal-600 dark:text-teal-400">{ideaMsg}</p>}
          </form>

          <div className="space-y-3">
            {ideaAnalyses.map((idea) => (
              <div key={idea.id} className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-5 space-y-2 text-xs">
                <p className="text-slate-500">
                  {idea.inputKind} · risque de doublon : <span className="font-semibold">{idea.cannibalizationRisk}</span> · {idea.potentialLabel}
                </p>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">{idea.inputPreview}</h3>
                <p className="text-slate-600 dark:text-slate-300"><strong>Audience :</strong> {idea.audience} · <strong>Intention :</strong> {idea.searchIntent}</p>
                <p className="text-slate-600 dark:text-slate-300"><strong>Angle différenciant :</strong> {idea.differentiation}</p>
                <p className="text-slate-600 dark:text-slate-300"><strong>Plan recommandé :</strong> {idea.briefSummary}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 4: SEO WRITING STUDIO */}
      {tab === 'studio' && (
        <div className="space-y-5">
          <form
            onSubmit={handleGenerateBrief}
            className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-5 space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                {lang === 'fr' ? 'Atelier de rédaction SEO (8 formats prêts à publier)' : 'SEO Writing Studio (8 ready formats)'}
              </h2>
              <span className="text-xs font-mono tabular-nums text-slate-500">
                Coût : 8 crédits · Solde : {creditsBalance}
              </span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
              <input
                value={kw}
                onChange={(e) => setKw(e.target.value)}
                placeholder="Mot-clé cible (ex: robe wax moderne cotonou)"
                className="md:col-span-6 min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-sm text-slate-900 dark:text-white"
              />
              <select
                value={kind}
                onChange={(e) => setKind(e.target.value as ContentDraft['kind'])}
                className="md:col-span-3 min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-sm text-slate-900 dark:text-white"
              >
                <option value="article">Article de blog</option>
                <option value="landing">Page de présentation</option>
                <option value="product">Fiche produit</option>
                <option value="category">Page catégorie</option>
                <option value="service">Page de service</option>
                <option value="local_page">Page locale</option>
                <option value="faq">Questions fréquentes (FAQ)</option>
                <option value="multilingual">Contenu multilingue</option>
              </select>
              <button
                type="submit"
                disabled={!site || !kw.trim() || generating}
                className="md:col-span-3 inline-flex items-center justify-center gap-2 min-h-[44px] rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-sm font-medium disabled:opacity-50"
              >
                <PenLine className="w-4 h-4" />
                <span>{generating ? 'Rédaction…' : 'Générer le brouillon'}</span>
              </button>
            </div>
            {studioMsg && <p className="text-xs text-teal-600 dark:text-teal-400">{studioMsg}</p>}
          </form>

          <div className="space-y-3">
            {drafts.map((d) => (
              <div key={d.id} className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-5 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-x-2 text-xs text-slate-500">
                    <span>{d.kind}</span>
                    <span>·</span>
                    <span>v{d.version}</span>
                    <span>·</span>
                    <span>Cible : {d.targetKeyword}</span>
                    <span>·</span>
                    <span>{d.wordCount} mots</span>
                    <span>·</span>
                    <span>Originalité : {100 - d.duplicationScorePct}%</span>
                  </div>
                  {d.status !== 'approved' ? (
                    <button
                      type="button"
                      disabled={approvingId === d.id}
                      onClick={() => handleApproveDraft(d.id)}
                      className="min-h-[36px] px-3 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-xs font-medium inline-flex items-center gap-1.5"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>Approuver ce brouillon</span>
                    </button>
                  ) : (
                    <span className="text-xs font-medium text-emerald-600 dark:text-emerald-400">Validé pour publication</span>
                  )}
                </div>
                <h3 className="text-base font-semibold text-slate-900 dark:text-white">{d.title}</h3>
                <p className="text-xs text-slate-500">Description Google : {d.metaDescription}</p>
                <p className="text-sm text-slate-700 dark:text-slate-300 pt-1 whitespace-pre-line leading-relaxed">{d.body}</p>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
