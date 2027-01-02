import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  Eye,
  FileText,
  Film,
  Globe,
  Image as ImageIcon,
  Lightbulb,
  Loader2,
  Lock,
  Music,
  PenLine,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
  X,
  Zap,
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

function resolveAssetIsPublic(asset: B2MediaAsset): boolean {
  if (typeof asset.isPublic === 'boolean') return asset.isPublic;
  return (
    asset.classification === 'logo' ||
    (asset.classification !== 'document' && asset.mediaKind !== 'pdf' && asset.mediaKind !== 'zip')
  );
}

function formatOptimizationLabel(method: string | undefined, lang: Lang): string {
  if (!method) return '';
  const m = method.toLowerCase();
  if (m === 'original_protected') {
    return lang === 'fr' ? 'Qualité originale' : 'Original quality';
  }
  if (m.includes('logo')) {
    return lang === 'fr' ? 'Logo optimisé' : 'Optimized logo';
  }
  if (m.includes('favicon')) {
    return lang === 'fr' ? 'Icône optimisée' : 'Optimized icon';
  }
  if (m.includes('already_optimal') || m === 'original_passthrough') {
    return lang === 'fr' ? 'Déjà optimal' : 'Already optimal';
  }
  if (m.includes('webp') || m.includes('imagemagick')) {
    return lang === 'fr' ? 'Format web rapide' : 'Fast web format';
  }
  if (m.includes('ghostscript')) {
    return lang === 'fr' ? 'Document allégé' : 'Lightweight PDF';
  }
  if (m.includes('h264')) {
    return lang === 'fr' ? 'Vidéo fluide web' : 'Web-ready video';
  }
  if (m.includes('mp3')) {
    return lang === 'fr' ? 'Audio optimisé' : 'Optimized audio';
  }
  return lang === 'fr' ? 'Optimisé' : 'Optimized';
}

function formatClassificationLabel(classification: B2MediaAsset['classification'], lang: Lang): string {
  if (classification === 'product') return lang === 'fr' ? 'Produit' : 'Product';
  if (classification === 'logo') return 'Logo';
  if (classification === 'document') return lang === 'fr' ? 'Document / PDF' : 'Document / PDF';
  if (classification === 'decorative') return lang === 'fr' ? 'Décorative' : 'Decorative';
  if (classification === 'media') return lang === 'fr' ? 'Vidéo / Audio' : 'Video / Audio';
  return lang === 'fr' ? 'Image' : 'Image';
}

function extractMediaSummary(rawSchema: string | undefined, fallbackText: string): string {
  const raw = (rawSchema || '').trim();
  if (!raw) return fallbackText;
  if (raw.startsWith('{')) {
    try {
      const parsed = JSON.parse(raw) as { description?: string; name?: string };
      return String(parsed.description || parsed.name || fallbackText || '').trim();
    } catch {
      return fallbackText;
    }
  }
  return raw;
}

function buildMediaSchemaPayload(asset: B2MediaAsset, summaryText: string): string {
  const clean = summaryText.trim();
  if (!clean) return '';
  return JSON.stringify({
    '@context': 'https://schema.org',
    '@type': asset.mediaKind === 'audio' ? 'AudioObject' : 'VideoObject',
    name: clean,
    description: clean,
  });
}

interface MediaThumbnailProps {
  asset: B2MediaAsset;
  isPublicAsset: boolean;
  lang: Lang;
  onOpenPreview: (asset: B2MediaAsset) => void;
}

const MediaThumbnail: React.FC<MediaThumbnailProps> = ({ asset, isPublicAsset, lang, onOpenPreview }) => {
  const directPublicUrl =
    asset.publicUrl || (isPublicAsset ? `/api/storage/b2/public/${encodeURIComponent(asset.id)}` : '');
  const [resolvedUrl, setResolvedUrl] = useState<string>(directPublicUrl);
  const [broken, setBroken] = useState(false);

  useEffect(() => {
    let active = true;
    let revokeUrl: string | null = null;
    setBroken(false);

    if (asset.mediaKind !== 'image') {
      setResolvedUrl('');
      return;
    }

    if (directPublicUrl) {
      setResolvedUrl(directPublicUrl);
      return;
    }

    // Fetch authenticated thumbnail cleanly when the asset is private
    api
      .fetchAssetPreviewUrl({ id: asset.id, publicUrl: asset.publicUrl, isPublic: isPublicAsset })
      .then((result) => {
        if (!active) {
          if (result.revoke) URL.revokeObjectURL(result.url);
          return;
        }
        if (result.revoke) revokeUrl = result.url;
        setResolvedUrl(result.url);
      })
      .catch(() => {
        if (active) setBroken(true);
      });

    return () => {
      active = false;
      if (revokeUrl) URL.revokeObjectURL(revokeUrl);
    };
  }, [asset.id, asset.mediaKind, asset.publicUrl, directPublicUrl, isPublicAsset]);

  const isDoc = asset.mediaKind === 'pdf' || asset.mediaKind === 'zip' || asset.classification === 'document';

  return (
    <button
      type="button"
      onClick={() => onOpenPreview(asset)}
      title={lang === 'fr' ? 'Agrandir l’aperçu' : 'Open preview'}
      className="group relative w-20 h-14 rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-900 shrink-0 flex items-center justify-center focus:outline-none focus:ring-2 focus:ring-teal-500/40"
    >
      {asset.mediaKind === 'image' && resolvedUrl && !broken ? (
        <img
          src={resolvedUrl}
          alt={asset.altText || asset.filename}
          loading="lazy"
          onError={() => setBroken(true)}
          className="w-full h-full object-cover transition-transform duration-200 group-hover:scale-105"
        />
      ) : isDoc ? (
        <div className="flex flex-col items-center justify-center text-teal-600 dark:text-teal-400 gap-0.5">
          <FileText className="w-5 h-5" />
          <span className="text-[9px] font-bold uppercase tracking-wider">PDF</span>
        </div>
      ) : (
        <ImageIcon className="w-5 h-5 text-slate-400" />
      )}
      <span className="absolute inset-0 bg-slate-950/0 group-hover:bg-slate-950/35 transition-colors flex items-center justify-center">
        <Eye className="w-4 h-4 text-white opacity-0 group-hover:opacity-100 transition-opacity drop-shadow" />
      </span>
    </button>
  );
};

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
    Record<string, { transcriptStatus: 'none' | 'authorized' | 'completed'; summaryText: string }>
  >({});

  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [busyAssetId, setBusyAssetId] = useState<string | null>(null);
  const [copiedLinkId, setCopiedLinkId] = useState<string | null>(null);

  // Lightbox / real preview modal state
  const [previewAsset, setPreviewAsset] = useState<B2MediaAsset | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string>('');
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewError, setPreviewError] = useState('');
  const [savingAltInModal, setSavingAltInModal] = useState(false);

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

  // Load real preview source inside modal and revoke blob URL on close/unmount
  useEffect(() => {
    if (!previewAsset) {
      setPreviewUrl('');
      setPreviewError('');
      setPreviewLoading(false);
      return;
    }

    let active = true;
    let revokeUrl: string | null = null;
    setPreviewLoading(true);
    setPreviewError('');
    setPreviewUrl('');

    const isPublic = resolveAssetIsPublic(previewAsset);
    api
      .fetchAssetPreviewUrl({ id: previewAsset.id, publicUrl: previewAsset.publicUrl, isPublic })
      .then((res) => {
        if (!active) {
          if (res.revoke) URL.revokeObjectURL(res.url);
          return;
        }
        if (res.revoke) revokeUrl = res.url;
        setPreviewUrl(res.url);
      })
      .catch(() => {
        if (active) {
          setPreviewError(
            lang === 'fr'
              ? 'Aperçu indisponible pour ce fichier pour le moment.'
              : 'Preview is unavailable for this file right now.'
          );
        }
      })
      .finally(() => {
        if (active) setPreviewLoading(false);
      });

    return () => {
      active = false;
      if (revokeUrl) URL.revokeObjectURL(revokeUrl);
    };
  }, [previewAsset, lang]);

  // Close preview modal with Escape key
  useEffect(() => {
    if (!previewAsset) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPreviewAsset(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [previewAsset]);

  const processFiles = async (fileList: FileList | File[]) => {
    const files = Array.from(fileList || []);
    if (!files.length) return;
    setUploading(true);
    setUploadNote('');
    setUploadError('');

    let totalOriginal = 0;
    let totalCompressed = 0;
    let addedCount = 0;
    let deduplicatedCount = 0;
    const errors: string[] = [];

    try {
      for (let i = 0; i < files.length; i++) {
        const rawFile = files[i];
        setUploadProgress(
          lang === 'fr'
            ? `Optimisation automatique (${i + 1}/${files.length}) : ${rawFile.name}…`
            : `Optimizing (${i + 1}/${files.length}): ${rawFile.name}…`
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
          } else {
            addedCount += 1;
          }
        } catch (err) {
          errors.push(
            `${rawFile.name}: ${
              err instanceof Error
                ? err.message
                : lang === 'fr'
                ? 'Erreur lors de l’envoi'
                : 'Upload error'
            }`
          );
        }
      }

      if (addedCount > 0 || deduplicatedCount > 0) {
        const savedBytes = Math.max(0, totalOriginal - totalCompressed);
        const savedPct = totalOriginal > 0 ? Number(((savedBytes / totalOriginal) * 100).toFixed(1)) : 0;
        const msgParts: string[] = [];
        if (addedCount > 0) {
          msgParts.push(
            lang === 'fr'
              ? savedPct > 0
                ? `${addedCount} fichier(s) allégé(s) (${formatBytes(totalOriginal)} → ${formatBytes(totalCompressed)}, -${savedPct}%) et ajouté(s) à votre galerie`
                : `${addedCount} fichier(s) ajouté(s) à votre galerie (${formatBytes(totalCompressed)})`
              : savedPct > 0
              ? `${addedCount} file(s) optimized (${formatBytes(totalOriginal)} → ${formatBytes(totalCompressed)}, -${savedPct}%) and added to your library`
              : `${addedCount} file(s) added to your library (${formatBytes(totalCompressed)})`
          );
        }
        if (deduplicatedCount > 0) {
          msgParts.push(
            lang === 'fr'
              ? `${deduplicatedCount} fichier(s) déjà présent(s) dans votre galerie`
              : `${deduplicatedCount} file(s) already in your library`
          );
        }
        setUploadNote(msgParts.join(' · '));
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

  const handleDownloadAsset = async (asset: B2MediaAsset) => {
    setBusyAssetId(asset.id);
    setUploadError('');
    setUploadNote('');
    try {
      await api.downloadAssetFile({
        id: asset.id,
        filename: asset.filename,
        publicUrl: asset.publicUrl,
        isPublic: resolveAssetIsPublic(asset),
      });
      setUploadNote(
        lang === 'fr' ? `${asset.filename} téléchargé.` : `${asset.filename} downloaded.`
      );
    } catch {
      setUploadError(
        lang === 'fr'
          ? 'Ce fichier n’a pas encore d’élément téléchargeable disponible.'
          : 'This file does not have a downloadable file available yet.'
      );
    } finally {
      setBusyAssetId(null);
    }
  };

  const handleDeleteAsset = async (assetId: string) => {
    setBusyAssetId(assetId);
    setUploadError('');
    setUploadNote('');
    try {
      await api.deleteB2Asset(assetId);
      setConfirmDeleteId(null);
      if (previewAsset?.id === assetId) setPreviewAsset(null);
      setUploadNote(lang === 'fr' ? 'Fichier retiré de votre galerie.' : 'File removed from your library.');
      onRefresh();
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Erreur suppression');
    } finally {
      setBusyAssetId(null);
    }
  };

  const saveAlt = async (assetId: string, fromModal = false) => {
    const currentAsset = assets.find((a) => a.id === assetId);
    const text = altDrafts[assetId] ?? currentAsset?.altText;
    if (text === undefined) return;
    if (fromModal) setSavingAltInModal(true);
    try {
      await api.updateB2Alt(assetId, text);
      if (previewAsset?.id === assetId) {
        setPreviewAsset((prev) => (prev ? { ...prev, altText: text, seoStatus: text.trim() ? 'optimized' : 'missing_alt' } : prev));
      }
      setUploadNote(
        lang === 'fr' ? 'Description pour Google enregistrée.' : 'Search & accessibility description saved.'
      );
      onRefresh();
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Erreur enregistrement description');
    } finally {
      if (fromModal) setSavingAltInModal(false);
    }
  };

  const handleToggleVisibility = async (asset: B2MediaAsset) => {
    const currentlyPublic = resolveAssetIsPublic(asset);
    const nextPublic = !currentlyPublic;
    setBusyAssetId(asset.id);
    setUploadError('');
    try {
      await api.updateB2Visibility(asset.id, nextPublic);
      if (previewAsset?.id === asset.id) {
        setPreviewAsset((prev) => (prev ? { ...prev, isPublic: nextPublic } : prev));
      }
      setUploadNote(
        nextPublic
          ? lang === 'fr'
            ? `${asset.filename} est maintenant public et visible sur votre site.`
            : `${asset.filename} is now public.`
          : lang === 'fr'
          ? `${asset.filename} est maintenant privé.`
          : `${asset.filename} is now private.`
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
      summaryText: extractMediaSummary(asset.schemaJsonLd, asset.altText || ''),
    };
    setBusyAssetId(asset.id);
    try {
      await api.updateB2MediaMeta(asset.id, {
        transcriptStatus: draft.transcriptStatus,
        schemaJsonLd: buildMediaSchemaPayload(asset, draft.summaryText),
      });
      setUploadNote(
        lang === 'fr'
          ? `Informations mises à jour pour ${asset.filename}.`
          : `Details updated for ${asset.filename}.`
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
    } catch (err) {
      setStudioMsg(err instanceof Error ? err.message : 'Erreur validation brouillon');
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
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 lg:gap-4">
        <div>
          <h1 className="text-lg sm:text-2xl font-semibold text-slate-900 dark:text-white">
            {lang === 'fr' ? 'Studio & Médias' : 'Studio & Media'}
          </h1>
          <p className="text-[11.5px] sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5 sm:mt-1 leading-snug">
            {lang === 'fr'
              ? 'Allégez vos images, vidéos et documents automatiquement pour accélérer votre site et améliorer votre visibilité sur Google.'
              : 'Automatically optimize your images, videos, and documents to speed up your site and improve search visibility.'}
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-900 rounded-xl w-full lg:w-fit overflow-x-auto gseo-no-scrollbar flex-nowrap">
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
              className={`inline-flex items-center gap-1.5 px-3 py-2 min-h-[36px] sm:min-h-[38px] text-[11.5px] sm:text-xs font-medium rounded-lg whitespace-nowrap shrink-0 transition-colors ${
                tab === id
                  ? 'bg-white dark:bg-[#0F1623] text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Icon className="w-3.5 h-3.5 shrink-0" />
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
                  <Zap className="w-4 h-4 text-teal-500" />
                  <span>{lang === 'fr' ? 'Poids total de vos médias' : 'Total media size'}</span>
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
                  ? `${infra.supabase.compressionSavingsMb ?? 0} Mo économisés automatiquement sur vos fichiers`
                  : `${infra.supabase.compressionSavingsMb ?? 0} MB saved automatically across your files`}
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-4 flex flex-col justify-between">
              <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                <span className="inline-flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-emerald-500" />
                  <span>{lang === 'fr' ? 'Images prêtes pour Google' : 'Search-ready images'}</span>
                </span>
                <span className="font-mono text-[11px] text-teal-600 dark:text-teal-400">
                  {missingAltCount === 0
                    ? lang === 'fr'
                      ? '100% prêtes'
                      : '100% ready'
                    : lang === 'fr'
                    ? `${missingAltCount} à décrire`
                    : `${missingAltCount} to describe`}
                </span>
              </div>
              <p className="mt-2 font-mono text-2xl font-semibold tabular-nums text-slate-900 dark:text-white">
                {imageOnlyAssets.length - missingAltCount} / {imageOnlyAssets.length || 0}
              </p>
              <p className="text-[11px] text-slate-500 mt-1">
                {missingAltCount > 0
                  ? lang === 'fr'
                    ? `${missingAltCount} image(s) sans description pour Google`
                    : `${missingAltCount} image(s) missing description`
                  : lang === 'fr'
                  ? 'Toutes vos images ont une description claire'
                  : 'All images have a clear description'}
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
                  <option value="informative">Image du site</option>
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
                  <option value="max_economy">Gain de place max</option>
                  <option value="balanced">Allègement équilibré</option>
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
                  <span>{lang === 'fr' ? 'Alléger auto' : 'Auto optimize'}</span>
                </label>
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={uploadPublic}
                    onChange={(e) => setUploadPublic(e.target.checked)}
                    className="w-3.5 h-3.5 accent-teal-600"
                  />
                  <span>{lang === 'fr' ? 'Visible par tous' : 'Public access'}</span>
                </label>
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={protectWoo}
                    onChange={(e) => setProtectWoo(e.target.checked)}
                    className="w-3.5 h-3.5 accent-teal-600"
                  />
                  <span>{lang === 'fr' ? 'Garder l’original' : 'Keep original'}</span>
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
                    ? lang === 'fr'
                      ? 'Optimisation & ajout…'
                      : 'Optimizing & uploading…'
                    : lang === 'fr'
                    ? 'Ajouter des images, vidéos ou PDF'
                    : 'Add images, videos or PDFs'}
                </span>
              </button>
            </div>
          </div>

          {/* Image & Document Inventory */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-teal-500" />
                <span>{lang === 'fr' ? 'Bibliothèque d’images et documents' : 'Images & Documents Library'}</span>
              </h2>
              <span className="text-xs font-mono tabular-nums text-slate-500">
                {imageAndDocAssets.length} {lang === 'fr' ? 'fichiers' : 'files'}
              </span>
            </div>
            {imageAndDocAssets.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500">
                {lang === 'fr'
                  ? 'Ajoutez vos premières images, logos ou PDF : ils sont allégés automatiquement pour accélérer vos pages.'
                  : 'Upload your first images, logos or PDFs: they are automatically optimized for fast loading.'}
              </div>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800/70 gseo-scroll max-h-[440px] pr-1">
                {imageAndDocAssets.map((asset) => {
                  const hasCompression = Boolean(asset.originalSizeBytes && asset.originalSizeBytes > asset.sizeBytes);
                  const savedPct =
                    asset.compressionSavedPct ??
                    (hasCompression && asset.originalSizeBytes
                      ? Number((((asset.originalSizeBytes - asset.sizeBytes) / asset.originalSizeBytes) * 100).toFixed(1))
                      : 0);
                  const isPublicAsset = resolveAssetIsPublic(asset);
                  const optLabel = formatOptimizationLabel(asset.compressionMethod, lang);
                  return (
                    <div
                      key={asset.id}
                      className="p-4 sm:px-5 flex flex-col xl:flex-row xl:items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-3.5 min-w-0">
                        <MediaThumbnail
                          asset={asset}
                          isPublicAsset={isPublicAsset}
                          lang={lang}
                          onOpenPreview={setPreviewAsset}
                        />
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              onClick={() => setPreviewAsset(asset)}
                              className="text-sm font-medium text-slate-900 dark:text-white hover:text-teal-600 dark:hover:text-teal-400 truncate text-left transition-colors"
                            >
                              {asset.filename}
                            </button>
                            <span
                              className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-medium border ${
                                isPublicAsset
                                  ? 'bg-teal-500/10 border-teal-500/25 text-teal-700 dark:text-teal-300'
                                  : 'bg-slate-500/10 border-slate-500/25 text-slate-600 dark:text-slate-300'
                              }`}
                            >
                              {isPublicAsset ? <Globe className="w-2.5 h-2.5" /> : <Lock className="w-2.5 h-2.5" />}
                              <span>{isPublicAsset ? 'Public' : 'Privé'}</span>
                            </span>
                            {savedPct > 0 && (
                              <span className="inline-flex items-center rounded bg-emerald-500/10 border border-emerald-500/20 px-1.5 py-0.5 text-[10px] font-mono font-semibold text-emerald-700 dark:text-emerald-300">
                                {asset.originalSizeBytes ? `${formatBytes(asset.originalSizeBytes)} → ` : ''}
                                {formatBytes(asset.sizeBytes)} (-{savedPct}%)
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-slate-500 mt-0.5 truncate">
                            {formatClassificationLabel(asset.classification, lang)}
                            {' · '}
                            {formatBytes(asset.sizeBytes)}
                            {optLabel ? ` · ${optLabel}` : ''}
                            {asset.dimensions ? ` · ${asset.dimensions}` : ''}
                            {' · '}
                            <span
                              className={
                                asset.seoStatus === 'optimized'
                                  ? 'text-emerald-600 dark:text-emerald-400 font-medium'
                                  : 'text-amber-600 dark:text-amber-400 font-medium'
                              }
                            >
                              {asset.seoStatus === 'optimized'
                                ? lang === 'fr'
                                  ? 'Prête pour Google'
                                  : 'Search-ready'
                                : asset.seoStatus === 'missing_alt'
                                ? lang === 'fr'
                                  ? 'Description manquante'
                                  : 'Missing description'
                                : lang === 'fr'
                                ? 'À vérifier'
                                : 'To review'}
                            </span>
                          </p>
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 shrink-0 w-full xl:w-auto">
                        <input
                          value={altDrafts[asset.id] ?? asset.altText}
                          onChange={(e) => setAltDrafts((p) => ({ ...p, [asset.id]: e.target.value }))}
                          placeholder={lang === 'fr' ? 'Décrivez cette image pour Google' : 'Describe image for Google'}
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
                          title={isPublicAsset ? 'Passer en accès privé' : 'Rendre visible par tous'}
                        >
                          {isPublicAsset ? <Lock className="w-3.5 h-3.5" /> : <Globe className="w-3.5 h-3.5 text-teal-500" />}
                          <span>{isPublicAsset ? 'Privé' : 'Public'}</span>
                        </button>
                        {isPublicAsset && (
                          <button
                            type="button"
                            onClick={() => handleCopyPublicLink(asset)}
                            className="min-h-[38px] px-2.5 rounded-lg border border-teal-500/30 bg-teal-500/10 text-xs font-medium text-teal-700 dark:text-teal-300 hover:bg-teal-500/20 inline-flex items-center gap-1"
                            title="Copier le lien de partage"
                          >
                            {copiedLinkId === asset.id ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                            <span>{copiedLinkId === asset.id ? 'Copié' : 'Lien public'}</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setPreviewAsset(asset)}
                          disabled={busyAssetId === asset.id}
                          className="min-h-[38px] px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1 disabled:opacity-50"
                          title={lang === 'fr' ? 'Voir l’aperçu' : 'Preview'}
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>{lang === 'fr' ? 'Voir' : 'Preview'}</span>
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
                  <span>{lang === 'fr' ? 'Atelier Vidéos & Audio' : 'Video & Audio Workshop'}</span>
                </h2>
                <p className="text-xs text-slate-500 mt-1">
                  {lang === 'fr'
                    ? 'Vos vidéos et fichiers audio sont allégés automatiquement pour une lecture rapide et fluide sur ordinateur comme sur mobile.'
                    : 'Your video and audio files are automatically optimized for smooth, fast playback across desktop and mobile.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                disabled={uploading}
                className="inline-flex items-center gap-1.5 min-h-[38px] px-4 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-medium disabled:opacity-60"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>
                  {uploading
                    ? lang === 'fr'
                      ? 'Ajout en cours…'
                      : 'Uploading…'
                    : lang === 'fr'
                    ? 'Ajouter une vidéo ou un audio'
                    : 'Add video or audio'}
                </span>
              </button>
            </div>

            {videoAudioAssets.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 p-8 text-center text-xs text-slate-500">
                {lang === 'fr'
                  ? 'Aucun fichier vidéo ou audio rattaché à ce site pour le moment. Vous pouvez aussi analyser vos chaînes YouTube dans Solutions par Activité → SEO Vidéo.'
                  : 'No video or audio files attached yet. You can also inspect your YouTube channels under Business Toolkits → Video SEO.'}
              </div>
            ) : (
              <div className="space-y-3">
                {videoAudioAssets.map((va) => {
                  const defaultSummary = extractMediaSummary(va.schemaJsonLd, va.altText || '');
                  const draft = mediaMetaDrafts[va.id] || {
                    transcriptStatus: va.transcriptStatus || 'none',
                    summaryText: defaultSummary,
                  };
                  const savedPct = va.compressionSavedPct ?? 0;
                  const optLabel = formatOptimizationLabel(va.compressionMethod, lang);
                  const isPublicAsset = resolveAssetIsPublic(va);
                  return (
                    <div
                      key={va.id}
                      className="p-4 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200/70 dark:border-slate-800 text-xs space-y-3"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2.5">
                          <button
                            type="button"
                            onClick={() => setPreviewAsset(va)}
                            className="w-10 h-10 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 flex items-center justify-center text-teal-600 dark:text-teal-400 hover:bg-teal-50 dark:hover:bg-teal-950/30 transition-colors"
                            title={lang === 'fr' ? 'Lire / Aperçu' : 'Play / Preview'}
                          >
                            {va.mediaKind === 'audio' ? <Music className="w-4 h-4" /> : <Film className="w-4 h-4" />}
                          </button>
                          <button
                            type="button"
                            onClick={() => setPreviewAsset(va)}
                            className="font-medium text-slate-900 dark:text-white hover:text-teal-600 dark:hover:text-teal-400"
                          >
                            {va.filename}
                          </button>
                          {savedPct > 0 && (
                            <span className="inline-flex items-center rounded bg-emerald-500/10 border border-emerald-500/20 px-1.5 py-0.5 text-[10px] font-mono font-semibold text-emerald-700 dark:text-emerald-300">
                              {va.originalSizeBytes ? `${formatBytes(va.originalSizeBytes)} → ` : ''}
                              {formatBytes(va.sizeBytes)} (-{savedPct}%)
                            </span>
                          )}
                        </div>
                        <span className="font-mono text-slate-500">
                          {formatBytes(va.sizeBytes)} {optLabel ? `· ${optLabel}` : ''}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <label className="text-slate-500">Sous-titres / texte :</label>
                        <select
                          value={draft.transcriptStatus}
                          onChange={(e) =>
                            setMediaMetaDrafts((prev) => ({
                              ...prev,
                              [va.id]: {
                                ...draft,
                                transcriptStatus: e.target.value as 'none' | 'authorized' | 'completed',
                              },
                            }))
                          }
                          className="min-h-[34px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 text-xs"
                        >
                          <option value="none">Aucune transcription</option>
                          <option value="authorized">Autorisée (en attente)</option>
                          <option value="completed">Terminée</option>
                        </select>
                        <button
                          type="button"
                          disabled={busyAssetId === va.id}
                          onClick={() => saveVideoAudioMeta(va)}
                          className="min-h-[34px] px-3 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-xs font-medium disabled:opacity-50"
                        >
                          {lang === 'fr' ? 'Enregistrer' : 'Save details'}
                        </button>
                        <button
                          type="button"
                          disabled={busyAssetId === va.id}
                          onClick={() => void handleToggleVisibility(va)}
                          className="min-h-[34px] px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 inline-flex items-center gap-1"
                        >
                          {isPublicAsset ? <Lock className="w-3.5 h-3.5" /> : <Globe className="w-3.5 h-3.5 text-teal-500" />}
                          <span>{isPublicAsset ? 'Passer privé' : 'Rendre public'}</span>
                        </button>
                        {isPublicAsset && (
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
                          onClick={() => setPreviewAsset(va)}
                          className="min-h-[34px] px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 inline-flex items-center gap-1"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>{lang === 'fr' ? 'Voir' : 'Preview'}</span>
                        </button>
                      </div>
                      <div className="space-y-1">
                        <label className="block text-[11px] font-medium text-slate-500">
                          {lang === 'fr' ? 'Titre et résumé pour Google' : 'Title & summary for search engines'}
                        </label>
                        <input
                          value={draft.summaryText}
                          onChange={(e) =>
                            setMediaMetaDrafts((prev) => ({
                              ...prev,
                              [va.id]: { ...draft, summaryText: e.target.value },
                            }))
                          }
                          placeholder={
                            lang === 'fr'
                              ? 'Ex : Présentation de la collection Atelier Kora à Cotonou'
                              : 'e.g. Atelier Kora seasonal collection showcase'
                          }
                          className="w-full min-h-[36px] px-3 rounded-lg bg-white dark:bg-slate-900 text-slate-900 dark:text-white text-xs border border-slate-300 dark:border-slate-700"
                        />
                      </div>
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
                placeholder="Mot-clé cible principal"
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

      {/* REAL MEDIA LIGHTBOX / PREVIEW MODAL */}
      {previewAsset && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={previewAsset.filename}
          onClick={() => setPreviewAsset(null)}
          className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-4xl rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] shadow-2xl overflow-hidden flex flex-col max-h-[92vh]"
          >
            {/* Modal Header */}
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-sm sm:text-base font-semibold text-slate-900 dark:text-white truncate">
                    {previewAsset.filename}
                  </h3>
                  <span
                    className={`inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] font-medium border ${
                      resolveAssetIsPublic(previewAsset)
                        ? 'bg-teal-500/10 border-teal-500/25 text-teal-700 dark:text-teal-300'
                        : 'bg-slate-500/10 border-slate-500/25 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {resolveAssetIsPublic(previewAsset) ? <Globe className="w-3 h-3" /> : <Lock className="w-3 h-3" />}
                    <span>{resolveAssetIsPublic(previewAsset) ? 'Public' : 'Privé'}</span>
                  </span>
                </div>
                <p className="text-xs text-slate-500 mt-0.5">
                  {formatClassificationLabel(previewAsset.classification, lang)}
                  {' · '}
                  {previewAsset.originalSizeBytes && previewAsset.originalSizeBytes > previewAsset.sizeBytes
                    ? `${formatBytes(previewAsset.originalSizeBytes)} → ${formatBytes(previewAsset.sizeBytes)} (-${previewAsset.compressionSavedPct ?? 0}%)`
                    : formatBytes(previewAsset.sizeBytes)}
                  {previewAsset.dimensions ? ` · ${previewAsset.dimensions}` : ''}
                  {formatOptimizationLabel(previewAsset.compressionMethod, lang)
                    ? ` · ${formatOptimizationLabel(previewAsset.compressionMethod, lang)}`
                    : ''}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewAsset(null)}
                aria-label={lang === 'fr' ? 'Fermer l’aperçu' : 'Close preview'}
                className="p-2 rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Modal Media Stage */}
            <div className="p-4 sm:p-6 bg-slate-100 dark:bg-slate-950/70 flex items-center justify-center min-h-[280px] overflow-auto">
              {previewLoading ? (
                <div className="flex flex-col items-center gap-2 text-xs text-slate-500">
                  <Loader2 className="w-6 h-6 animate-spin text-teal-600" />
                  <span>{lang === 'fr' ? 'Chargement de l’aperçu…' : 'Loading preview…'}</span>
                </div>
              ) : previewError ? (
                <div className="text-center space-y-2 max-w-sm">
                  <div className="w-12 h-12 mx-auto rounded-full bg-slate-200 dark:bg-slate-800 flex items-center justify-center text-slate-500">
                    {previewAsset.mediaKind === 'video' ? <Film className="w-6 h-6" /> : <ImageIcon className="w-6 h-6" />}
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-400">{previewError}</p>
                </div>
              ) : previewAsset.mediaKind === 'image' && previewUrl ? (
                <img
                  src={previewUrl}
                  alt={previewAsset.altText || previewAsset.filename}
                  className="max-h-[60vh] w-auto max-w-full rounded-xl object-contain shadow-md"
                />
              ) : previewAsset.mediaKind === 'pdf' && previewUrl ? (
                <iframe
                  title={previewAsset.filename}
                  src={previewUrl}
                  className="w-full h-[60vh] rounded-xl border border-slate-200 dark:border-slate-800 bg-white"
                />
              ) : previewAsset.mediaKind === 'video' && previewUrl ? (
                <video
                  controls
                  src={previewUrl}
                  className="max-h-[60vh] w-full rounded-xl bg-black"
                />
              ) : previewAsset.mediaKind === 'audio' && previewUrl ? (
                <div className="w-full max-w-md rounded-xl bg-white dark:bg-slate-900 p-5 border border-slate-200 dark:border-slate-800 space-y-3">
                  <div className="flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-200">
                    <Music className="w-4 h-4 text-teal-500" />
                    <span className="truncate">{previewAsset.filename}</span>
                  </div>
                  <audio controls src={previewUrl} className="w-full" />
                </div>
              ) : (
                <p className="text-xs text-slate-500">
                  {lang === 'fr' ? 'Aperçu disponible après envoi complet du fichier.' : 'Preview available once uploaded.'}
                </p>
              )}
            </div>

            {/* Modal Footer: ALT editor + Actions */}
            <div className="px-5 py-3.5 border-t border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              {previewAsset.mediaKind === 'image' ? (
                <div className="flex items-center gap-2 flex-1 min-w-0">
                  <input
                    value={altDrafts[previewAsset.id] ?? previewAsset.altText}
                    onChange={(e) => setAltDrafts((p) => ({ ...p, [previewAsset.id]: e.target.value }))}
                    placeholder={lang === 'fr' ? 'Description de l’image pour Google' : 'Image description for Google'}
                    className="flex-1 min-h-[38px] rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-xs text-slate-900 dark:text-white"
                  />
                  <button
                    type="button"
                    disabled={savingAltInModal}
                    onClick={() => void saveAlt(previewAsset.id, true)}
                    className="min-h-[38px] px-3 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-xs font-medium whitespace-nowrap disabled:opacity-60"
                  >
                    {savingAltInModal
                      ? lang === 'fr'
                        ? 'Enregistrement…'
                        : 'Saving…'
                      : lang === 'fr'
                      ? 'Enregistrer'
                      : 'Save'}
                  </button>
                </div>
              ) : (
                <div className="text-xs text-slate-500 truncate">
                  {previewAsset.altText || previewAsset.filename}
                </div>
              )}

              <div className="flex items-center gap-2 shrink-0">
                {resolveAssetIsPublic(previewAsset) && (
                  <button
                    type="button"
                    onClick={() => handleCopyPublicLink(previewAsset)}
                    className="min-h-[38px] px-3 rounded-lg border border-teal-500/30 bg-teal-500/10 text-xs font-medium text-teal-700 dark:text-teal-300 hover:bg-teal-500/20 inline-flex items-center gap-1.5"
                  >
                    {copiedLinkId === previewAsset.id ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiedLinkId === previewAsset.id ? 'Copié' : 'Copier le lien'}</span>
                  </button>
                )}
                <button
                  type="button"
                  disabled={busyAssetId === previewAsset.id || Boolean(previewError)}
                  onClick={() => void handleDownloadAsset(previewAsset)}
                  className="min-h-[38px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 disabled:opacity-50"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>{lang === 'fr' ? 'Télécharger' : 'Download'}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
