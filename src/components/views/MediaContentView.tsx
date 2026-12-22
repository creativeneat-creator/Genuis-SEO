import React, { useRef, useState } from 'react';
import { Check, Copy, Download, Film, HardDrive, Lightbulb, PenLine, RefreshCw, Trash2, Upload } from 'lucide-react';
import type {
  B2MediaAsset,
  ContentDraft,
  IdeaAnalysis,
  InfrastructureMetrics,
  Lang,
  SiteRecord,
} from '../../../shared/types';
import { api } from '../../lib/api';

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

type B2HealthResult = Awaited<ReturnType<typeof api.checkB2Health>>;

async function sha256Hex(file: File | Blob): Promise<string> {
  const buffer = await file.arrayBuffer();
  const digest = await crypto.subtle.digest('SHA-256', buffer);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

async function inspectAndMaybeConvertImage(
  file: File,
  convertToWebp: boolean
): Promise<{ uploadFile: File; dimensions?: string; webpAvailable: boolean }> {
  if (!file.type.startsWith('image/') || file.type === 'image/svg+xml') {
    return { uploadFile: file, webpAvailable: file.type === 'image/webp' };
  }
  return new Promise((resolve) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const dimensions = `${img.naturalWidth}x${img.naturalHeight}`;
      if (!convertToWebp || file.type === 'image/webp') {
        URL.revokeObjectURL(objectUrl);
        resolve({ uploadFile: file, dimensions, webpAvailable: file.type === 'image/webp' });
        return;
      }
      try {
        const canvas = document.createElement('canvas');
        canvas.width = img.naturalWidth;
        canvas.height = img.naturalHeight;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          URL.revokeObjectURL(objectUrl);
          resolve({ uploadFile: file, dimensions, webpAvailable: false });
          return;
        }
        ctx.drawImage(img, 0, 0);
        canvas.toBlob(
          (blob) => {
            URL.revokeObjectURL(objectUrl);
            if (!blob) {
              resolve({ uploadFile: file, dimensions, webpAvailable: false });
              return;
            }
            const nextName = file.name.replace(/\.[^.]+$/, '') + '.webp';
            resolve({
              uploadFile: new File([blob], nextName, { type: 'image/webp' }),
              dimensions,
              webpAvailable: true,
            });
          },
          'image/webp',
          0.86
        );
      } catch {
        URL.revokeObjectURL(objectUrl);
        resolve({ uploadFile: file, dimensions, webpAvailable: false });
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      resolve({ uploadFile: file, webpAvailable: false });
    };
    img.src = objectUrl;
  });
}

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
  const [tab, setTab] = useState<'b2' | 'idea' | 'studio'>('b2');
  const [uploading, setUploading] = useState(false);
  const [uploadNote, setUploadNote] = useState('');
  const [uploadError, setUploadError] = useState('');
  const [altDrafts, setAltDrafts] = useState<Record<string, string>>({});
  const [convertWebp, setConvertWebp] = useState(true);
  const [uploadClass, setUploadClass] = useState<B2MediaAsset['classification']>('informative');
  const [protectWoo, setProtectWoo] = useState(false);
  const [mediaMetaDrafts, setMediaMetaDrafts] = useState<
    Record<string, { transcriptStatus: 'none' | 'authorized' | 'completed'; schemaJsonLd: string }>
  >({});

  // B2 health & CORS check
  const [b2Checking, setB2Checking] = useState(false);
  const [b2Health, setB2Health] = useState<B2HealthResult | null>(null);
  const [copiedCors, setCopiedCors] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [busyAssetId, setBusyAssetId] = useState<string | null>(null);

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

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const rawFile = e.target.files?.[0];
    if (!rawFile) return;
    setUploading(true);
    setUploadNote('');
    setUploadError('');
    try {
      const inspected = await inspectAndMaybeConvertImage(rawFile, convertWebp);
      const file = inspected.uploadFile;
      const sha256Hash = typeof crypto !== 'undefined' && crypto.subtle ? await sha256Hex(file) : undefined;
      const presign = await api.presignB2Upload({
        siteId: site?.id,
        filename: file.name,
        mimeType: file.type || 'application/octet-stream',
        sizeBytes: file.size,
        sha256Hash,
        dimensions: inspected.dimensions,
        classification: uploadClass,
        protectedWooCommerce: protectWoo,
        webpAvailable: inspected.webpAvailable,
      });

      if (presign.deduplicated) {
        setUploadNote(
          `Doublon détecté via SHA-256 : le fichier existe déjà sur Backblaze B2 (${presign.objectKey}). Aucun ré-upload ni stockage Supabase.`
        );
      } else if (presign.configured && presign.uploadUrl) {
        const putRes = await fetch(presign.uploadUrl, {
          method: 'PUT',
          headers: { 'Content-Type': file.type || 'application/octet-stream' },
          body: file,
        });
        if (!putRes.ok) {
          throw new Error(`Upload Backblaze B2 refusé (HTTP ${putRes.status}). Vérifiez les règles CORS du bucket.`);
        }
        setUploadNote(`Fichier envoyé directement vers Backblaze B2 (${presign.objectKey}). 0 octet stocké dans Supabase.`);
      } else {
        setUploadNote(presign.note);
      }
      onRefresh();
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Erreur upload B2');
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const handleCheckB2 = async () => {
    setB2Checking(true);
    setUploadError('');
    try {
      const res = await api.checkB2Health();
      setB2Health(res);
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Erreur diagnostic B2');
    } finally {
      setB2Checking(false);
    }
  };

  const handleCopyCors = () => {
    if (!b2Health?.corsTemplate) return;
    navigator.clipboard?.writeText(JSON.stringify(b2Health.corsTemplate, null, 2)).catch(() => {});
    setCopiedCors(true);
    setTimeout(() => setCopiedCors(false), 1800);
  };

  const handleDownloadAsset = async (assetId: string) => {
    setBusyAssetId(assetId);
    setUploadError('');
    setUploadNote('');
    try {
      const res = await api.getB2DownloadUrl(assetId);
      if (res.configured && res.downloadUrl) {
        const link = document.createElement('a');
        link.href = res.downloadUrl;
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        document.body.appendChild(link);
        link.click();
        link.remove();
        setUploadNote(res.viaCdn ? 'Ouverture via Cloudflare CDN.' : 'URL signée Backblaze B2 temporaire générée.');
      } else {
        setUploadNote('Backblaze B2 non configuré sur le serveur : aucune URL distante disponible.');
      }
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Erreur téléchargement B2');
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
          ? `Média supprimé de Backblaze B2 et de l’inventaire Supabase (${res.deletedId}).`
          : `Entrée supprimée de l’inventaire (${res.deletedId}).`
      );
      onRefresh();
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Erreur suppression B2');
    } finally {
      setBusyAssetId(null);
    }
  };

  const saveAlt = async (assetId: string) => {
    const text = altDrafts[assetId];
    if (text === undefined) return;
    await api.updateB2Alt(assetId, text);
    onRefresh();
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
      setUploadNote(`Métadonnées média mises à jour pour ${asset.filename}.`);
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
      setIdeaMsg(`Analyse Idea Intelligence ajoutée (${res.creditsBalance} crédits restants).`);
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
      setStudioMsg(`Brouillon généré : « ${res.draft.title} » (${res.creditsBalance} crédits restants).`);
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

  const videoAudioAssets = assets.filter((a) => a.mediaKind === 'video' || a.mediaKind === 'audio');

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-semibold text-slate-900 dark:text-white">
            {lang === 'fr' ? 'Médias Backblaze B2, Idea Intelligence & Studio' : 'Backblaze B2 Media, Idea Intelligence & Studio'}
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
            {lang === 'fr'
              ? '100 % des médias (images, vidéos, sons, PDF, ZIP) sur Backblaze B2. Supabase ne garde que les métadonnées.'
              : 'All media (images, videos, audio, PDFs, ZIPs) route to Backblaze B2. Supabase keeps lightweight metadata only.'}
          </p>
        </div>
        <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-900 rounded-xl w-fit flex-wrap">
          {([
            ['b2', 'Labs Médias (B2)'],
            ['idea', 'Idea Intelligence'],
            ['studio', 'Content Studio'],
          ] as const).map(([id, label]) => (
            <button
              key={id}
              onClick={() => setTab(id)}
              className={`px-3 py-2 min-h-[38px] text-xs font-medium rounded-lg whitespace-nowrap ${
                tab === id ? 'bg-white dark:bg-[#0F1623] text-slate-900 dark:text-white shadow-sm' : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {tab === 'b2' && (
        <>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-4">
              <p className="text-xs text-slate-500">Stockage Backblaze B2</p>
              <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-slate-900 dark:text-white">
                {infra.backblazeB2.totalMb} Mo
              </p>
              <p className="text-[11px] text-slate-500 mt-0.5">Bucket : {infra.backblazeB2.bucket}</p>
            </div>
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-4">
              <p className="text-xs text-slate-500">Médias stockés dans Supabase</p>
              <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-teal-600 dark:text-teal-400">
                0 octet
              </p>
              <p className="text-[11px] text-slate-500 mt-0.5">Protection stricte du disque 500 Mo</p>
            </div>
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-4 flex flex-col justify-between gap-2">
              <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
                <HardDrive className="w-4 h-4 text-teal-500" />
                <span>{infra.backblazeB2.configured ? 'Backblaze B2 S3 actif' : 'Mode registre prêt (env B2 à renseigner)'}</span>
              </div>
              <input
                ref={fileRef}
                type="file"
                accept="image/*,video/*,audio/*,application/pdf,application/zip"
                className="hidden"
                onChange={handleFileChange}
              />
              <div className="flex flex-col gap-2">
                <div className="grid grid-cols-2 gap-2 text-[11px]">
                  <select
                    value={uploadClass}
                    onChange={(e) => setUploadClass(e.target.value as B2MediaAsset['classification'])}
                    className="min-h-[34px] rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2 text-slate-800 dark:text-slate-200"
                  >
                    <option value="informative">Image informative</option>
                    <option value="product">Produit WooCommerce</option>
                    <option value="logo">Logo</option>
                    <option value="decorative">Décorative</option>
                    <option value="media">Vidéo / Audio</option>
                  </select>
                  <label className="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-300 cursor-pointer px-1">
                    <input
                      type="checkbox"
                      checked={convertWebp}
                      onChange={(e) => setConvertWebp(e.target.checked)}
                      className="w-3.5 h-3.5 accent-teal-600"
                    />
                    <span>WebP auto</span>
                  </label>
                </div>
                <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-600 dark:text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={protectWoo}
                    onChange={(e) => setProtectWoo(e.target.checked)}
                    className="w-3.5 h-3.5 accent-teal-600"
                  />
                  <span>Protéger les originaux produits WooCommerce</span>
                </label>
                <button
                  onClick={() => fileRef.current?.click()}
                  disabled={uploading}
                  className="w-full inline-flex items-center justify-center gap-2 min-h-[40px] rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-medium disabled:opacity-60"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>{uploading ? 'Calcul SHA-256 & URL signée…' : 'Téléverser vers Backblaze B2'}</span>
                </button>
                <button
                  type="button"
                  onClick={handleCheckB2}
                  disabled={b2Checking}
                  className="w-full inline-flex items-center justify-center gap-2 min-h-[36px] rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-60"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${b2Checking ? 'animate-spin' : ''}`} />
                  <span>{b2Checking ? 'Test en cours…' : 'Tester Backblaze B2 / Config CORS'}</span>
                </button>
              </div>
            </div>
          </div>

          {uploadNote && (
            <p className="text-xs text-teal-600 dark:text-teal-400 bg-teal-500/5 border border-teal-500/20 rounded-xl px-4 py-3">
              {uploadNote}
            </p>
          )}
          {uploadError && (
            <p className="text-xs text-rose-600 dark:text-rose-400 bg-rose-500/5 border border-rose-500/20 rounded-xl px-4 py-3">
              {uploadError}
            </p>
          )}

          {b2Health && (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-5 space-y-3 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-semibold text-slate-900 dark:text-white">
                  Diagnostic Backblaze B2 — Bucket : <span className="font-mono">{b2Health.bucket}</span>
                </p>
                <span className={`font-mono ${b2Health.configured && b2Health.ok ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400'}`}>
                  {b2Health.configured && b2Health.ok
                    ? b2Health.cdnActive ? 'Connecté (CDN actif)' : 'Connecté (URL signées)'
                    : 'Non configuré / env requis'}
                </span>
              </div>
              {b2Health.error && (
                <p className="text-rose-600 dark:text-rose-400">{b2Health.error}</p>
              )}
              {b2Health.requiredEnvVars && b2Health.requiredEnvVars.length > 0 && (
                <div className="rounded-xl bg-amber-500/5 border border-amber-500/20 p-3 text-amber-700 dark:text-amber-300 space-y-1">
                  <p className="font-medium">Variables serveur à renseigner pour activer l’upload réel B2 :</p>
                  <p className="font-mono break-all">{b2Health.requiredEnvVars.join(', ')}</p>
                </div>
              )}
              {b2Health.corsTemplate && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-slate-600 dark:text-slate-400 font-medium">Règle CORS à coller dans Backblaze B2 :</p>
                    <button
                      type="button"
                      onClick={handleCopyCors}
                      className="inline-flex items-center gap-1.5 min-h-[32px] px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 text-[11px] font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                    >
                      {copiedCors ? <Check className="w-3 h-3 text-teal-500" /> : <Copy className="w-3 h-3" />}
                      <span>{copiedCors ? 'Copié' : 'Copier JSON CORS'}</span>
                    </button>
                  </div>
                  <pre className="p-3 rounded-xl bg-slate-950 text-teal-300 font-mono text-[11px] overflow-x-auto">
                    {JSON.stringify(b2Health.corsTemplate, null, 2)}
                  </pre>
                </div>
              )}
            </div>
          )}

          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">Image Lab — Inventaire & protection WooCommerce</h2>
              <span className="text-xs font-mono tabular-nums text-slate-500">{assets.length} fichiers</span>
            </div>
            <div className="divide-y divide-slate-100 dark:divide-slate-800/70">
              {assets.map((asset) => (
                <div key={asset.id} className="p-4 sm:px-5 flex flex-col xl:flex-row xl:items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-900 dark:text-white truncate">{asset.filename}</p>
                    <p className="text-xs text-slate-500 mt-0.5 font-mono truncate">
                      {asset.mediaKind} · {asset.classification} · {(asset.sizeBytes / 1024).toFixed(0)} Ko
                      {asset.dimensions ? ` · ${asset.dimensions}` : ''}
                      {asset.protectedWooCommerce ? ' · WooCommerce protégé' : ''}
                      {asset.webpAvailable ? ' · WebP prêt' : ''}
                      {' · '}{asset.seoStatus === 'optimized' ? 'Optimisé' : asset.seoStatus === 'missing_alt' ? 'ALT manquant' : 'À vérifier'}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0 w-full xl:w-auto">
                    <input
                      value={altDrafts[asset.id] ?? asset.altText}
                      onChange={(e) => setAltDrafts((p) => ({ ...p, [asset.id]: e.target.value }))}
                      placeholder="Texte ALT / description SEO"
                      className="flex-1 min-w-[180px] xl:w-56 min-h-[38px] rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-xs text-slate-900 dark:text-white"
                    />
                    <button
                      onClick={() => saveAlt(asset.id)}
                      className="min-h-[38px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
                    >
                      Enregistrer
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDownloadAsset(asset.id)}
                      disabled={busyAssetId === asset.id}
                      className="min-h-[38px] px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1 disabled:opacity-50"
                      title="Télécharger / Voir"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Voir</span>
                    </button>
                    {confirmDeleteId === asset.id ? (
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => handleDeleteAsset(asset.id)}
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
              ))}
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-5 space-y-3">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
              <Film className="w-4 h-4 text-teal-500" />
              <span>Video & Audio Lab (VideoObject & transcriptions autorisées)</span>
            </h2>
            {videoAudioAssets.length === 0 ? (
              <p className="text-xs text-slate-500">Aucun média vidéo/audio rattaché à ce site. Aucune analyse média n’est simulée.</p>
            ) : (
              <div className="space-y-3">
                {videoAudioAssets.map((va) => {
                  const draft = mediaMetaDrafts[va.id] || {
                    transcriptStatus: va.transcriptStatus || 'none',
                    schemaJsonLd: va.schemaJsonLd || '',
                  };
                  return (
                    <div key={va.id} className="p-4 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200/70 dark:border-slate-800 text-xs space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="font-medium text-slate-900 dark:text-white">{va.filename}</p>
                        <span className="font-mono text-slate-500">{(va.sizeBytes / 1024 / 1024).toFixed(2)} Mo sur Backblaze B2</span>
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
                          Enregistrer JSON-LD & statut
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
        </>
      )}

      {tab === 'idea' && (
        <div className="space-y-5">
          <form onSubmit={handleAnalyzeIdea} className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                <Lightbulb className="w-4 h-4 text-amber-500" />
                <span>Idea Intelligence multi-entrées</span>
              </h2>
              <span className="text-xs font-mono tabular-nums text-slate-500">Coût : 4 crédits · Solde : {creditsBalance}</span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
              <select
                value={ideaKind}
                onChange={(e) => setIdeaKind(e.target.value as IdeaAnalysis['inputKind'])}
                className="md:col-span-3 min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-sm"
              >
                <option value="topic">Sujet</option>
                <option value="question">Question</option>
                <option value="text">Texte</option>
                <option value="url">URL</option>
                <option value="offer">Offre commerciale</option>
                <option value="document">Document</option>
                <option value="image">Image (description)</option>
                <option value="video">Vidéo (sujet)</option>
              </select>
              <input
                value={ideaText}
                onChange={(e) => setIdeaText(e.target.value)}
                placeholder="Décrivez votre idée, offre, question ou URL…"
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
                <p className="text-slate-500 font-mono">{idea.inputKind} · cannibalisation : {idea.cannibalizationRisk} · {idea.potentialLabel}</p>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">{idea.inputPreview}</h3>
                <p className="text-slate-600 dark:text-slate-300"><strong>Audience :</strong> {idea.audience} · <strong>Intention :</strong> {idea.searchIntent}</p>
                <p className="text-slate-600 dark:text-slate-300"><strong>Différenciation :</strong> {idea.differentiation}</p>
                <p className="text-slate-600 dark:text-slate-300"><strong>Brief éditorial :</strong> {idea.briefSummary}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'studio' && (
        <div className="space-y-5">
          <form
            onSubmit={handleGenerateBrief}
            className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-5 space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">Content Studio IA (8 formats SEO)</h2>
              <span className="text-xs font-mono tabular-nums text-slate-500">
                Coût estimé : 8 crédits · Solde : {creditsBalance}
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
                <option value="landing">Landing page</option>
                <option value="product">Fiche produit</option>
                <option value="category">Catégorie e-commerce</option>
                <option value="service">Page de service</option>
                <option value="local_page">Page locale</option>
                <option value="faq">FAQ structurée</option>
                <option value="multilingual">Contenu multilingue</option>
              </select>
              <button
                type="submit"
                disabled={!site || !kw.trim() || generating}
                className="md:col-span-3 inline-flex items-center justify-center gap-2 min-h-[44px] rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-sm font-medium disabled:opacity-50"
              >
                <PenLine className="w-4 h-4" />
                <span>{generating ? 'Génération…' : 'Générer le brief'}</span>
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
                    <span>Duplication est. : {d.duplicationScorePct}%</span>
                  </div>
                  {d.status !== 'approved' ? (
                    <button
                      disabled={approvingId === d.id}
                      onClick={() => handleApproveDraft(d.id)}
                      className="min-h-[36px] px-3 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-xs font-medium inline-flex items-center gap-1.5"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>Approuver le brouillon</span>
                    </button>
                  ) : (
                    <span className="text-xs font-medium text-emerald-600 dark:text-emerald-400">Approuvé par humain</span>
                  )}
                </div>
                <h3 className="text-base font-semibold text-slate-900 dark:text-white">{d.title}</h3>
                <p className="text-xs text-slate-500">Meta : {d.metaDescription}</p>
                <p className="text-sm text-slate-700 dark:text-slate-300 pt-1 whitespace-pre-line leading-relaxed">{d.body}</p>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
