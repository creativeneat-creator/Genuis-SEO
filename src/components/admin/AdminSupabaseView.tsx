import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Code2,
  Copy,
  Database,
  Download,
  RefreshCw,
  ShieldCheck,
  UploadCloud,
} from 'lucide-react';
import type { InfrastructureMetrics, Lang } from '../../../shared/types';
import { api } from '../../lib/api';

interface AdminSupabaseViewProps {
  lang: Lang;
  infra: InfrastructureMetrics;
  onRefresh: () => void | Promise<void>;
  onNotify?: (text: string, ok?: boolean) => void;
}

type SupabaseStatusPayload = Awaited<ReturnType<typeof api.getSupabaseManagementStatus>>['status'];

export const AdminSupabaseView: React.FC<AdminSupabaseViewProps> = ({
  lang,
  infra,
  onRefresh,
  onNotify,
}) => {
  const [loading, setLoading] = useState(true);
  const [status, setStatus] = useState<SupabaseStatusPayload | null>(null);
  const [sqlScript, setSqlScript] = useState('');
  const [showSql, setShowSql] = useState(false);
  const [copiedSql, setCopiedSql] = useState(false);
  const [excludeMedia, setExcludeMedia] = useState(true);
  const [runMigrationsFirst, setRunMigrationsFirst] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [migrating, setMigrating] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  const loadStatus = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.getSupabaseManagementStatus();
      setStatus(res.status);
      setSqlScript(res.sqlScript || '');
    } catch (err) {
      setFeedback({
        ok: false,
        text: err instanceof Error ? err.message : 'Impossible de vérifier l’état de la base de données.',
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadStatus();
  }, [loadStatus]);

  const handleCopySql = async () => {
    if (!sqlScript) return;
    try {
      await navigator.clipboard.writeText(sqlScript);
      setCopiedSql(true);
      setTimeout(() => setCopiedSql(false), 2500);
      onNotify?.('Script SQL complet (001→008) copié dans le presse-papiers.', true);
    } catch {
      setShowSql(true);
      onNotify?.('Copie auto bloquée — sélectionnez le script SQL ci-dessous.', false);
    }
  };

  const handleRunMigrationsOnly = async () => {
    if (migrating) return;
    setMigrating(true);
    setFeedback(null);
    try {
      const res = (await api.runSupabaseMigrations()) as Awaited<ReturnType<typeof api.runSupabaseMigrations>> & {
        warning?: string;
      };
      if (res.ok) {
        const msg = res.warning
          ? res.warning
          : `Schéma SQL déployé (${res.migration.newlyApplied} migration(s) appliquée(s)) et cache rechargé.`;
        setFeedback({ ok: true, text: msg });
        onNotify?.(msg, true);
      } else {
        const msg =
          res.sync?.error ||
          res.migration?.error ||
          res.error ||
          'Initialisation automatique indisponible — vérifiez la connexion ou copiez le script ci-dessous.';
        setFeedback({ ok: false, text: msg });
        onNotify?.(msg, false);
      }
      await loadStatus();
      await Promise.resolve(onRefresh());
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Erreur d’exécution — copiez le script complet dans votre console cloud.';
      setFeedback({ ok: false, text: msg });
      onNotify?.(msg, false);
    } finally {
      setMigrating(false);
    }
  };

  const handleSyncAllToSupabase = async () => {
    if (syncing) return;
    setSyncing(true);
    setFeedback(null);
    try {
      const res = await api.syncAllToSupabase({
        excludeMedia,
        runMigrations: runMigrationsFirst,
      });
      setStatus(res.status);
      if (res.ok && res.sync.synced) {
        const kb = (res.sync.payloadBytes / 1024).toFixed(1);
        const msg = `Synchronisation complète réussie (${kb} Ko envoyés, médias externes séparés, ${res.sync.base64BlockedTotal ?? 0} image(s) brute(s) filtrée(s)).`;
        setFeedback({ ok: true, text: msg });
        onNotify?.(msg, true);
      } else {
        const msg =
          res.sync.error ||
          res.migration?.error ||
          'Synchronisation cloud incomplète — vérifiez les tables manquantes ci-dessous.';
        setFeedback({ ok: false, text: msg });
        onNotify?.(msg, false);
      }
      await Promise.resolve(onRefresh());
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erreur lors de la synchronisation complète.';
      setFeedback({ ok: false, text: msg });
      onNotify?.(msg, false);
    } finally {
      setSyncing(false);
    }
  };

  const tables = status?.tables || [];
  const readyTablesCount = tables.filter((t) => t.exists).length;
  const inv = status?.localInventory;
  const isLiveSynced = Boolean(status?.configured && status?.synced && status.missingTablesCount === 0);

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="rounded-2xl border border-teal-200/80 dark:border-teal-800/60 bg-gradient-to-br from-teal-50/90 via-white to-slate-50 dark:from-teal-950/30 dark:via-[#0F1623] dark:to-slate-900/70 p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1.5">
          <div className="inline-flex items-center gap-2 text-xs font-semibold text-teal-700 dark:text-teal-300">
            <Database className="w-4 h-4" />
            <span>
              {lang === 'fr'
                ? 'Base de données Cloud · Structure & Synchronisation Totale'
                : 'Cloud Database · Schema & Full Sync'}
            </span>
          </div>
          <h2 className="text-lg sm:text-xl font-bold text-slate-950 dark:text-white">
            {lang === 'fr'
              ? 'Déployer les tables & synchroniser toutes les données (médias séparés)'
              : 'Deploy tables & sync all app data (media stored separately)'}
          </h2>
          <p className="text-xs text-slate-600 dark:text-slate-300 max-w-2xl">
            {lang === 'fr'
              ? 'Déployez la structure de base et poussez instantanément toutes vos configurations (identité, paramètres, pages, forfaits, packs, services, utilisateurs, sites, SEO & facturation) vers le cloud, tout en gardant les fichiers médias dans le stockage dédié.'
              : 'Deploy database structure and push all configurations and SEO data to the cloud while keeping media files in dedicated storage.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={loadStatus}
            disabled={loading}
            className="inline-flex items-center gap-2 min-h-[40px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>{lang === 'fr' ? 'Actualiser l’état' : 'Refresh status'}</span>
          </button>

          <button
            type="button"
            disabled={syncing || !status?.configured}
            onClick={handleSyncAllToSupabase}
            className="inline-flex items-center gap-2 min-h-[42px] px-5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs sm:text-sm font-semibold shadow-sm disabled:opacity-50"
          >
            <UploadCloud className={`w-4 h-4 ${syncing ? 'animate-pulse' : ''}`} />
            <span>
              {syncing
                ? 'Synchronisation en cours…'
                : 'Synchroniser les données cloud'}
            </span>
          </button>
        </div>
      </div>

      {/* Live Status Feedback */}
      {feedback && (
        <div
          className={`rounded-xl border p-4 text-xs font-medium flex items-start gap-2.5 ${
            feedback.ok
              ? 'border-emerald-300 bg-emerald-50 text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200'
              : 'border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-200'
          }`}
        >
          {feedback.ok ? (
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
          ) : (
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* Diagnostics Strip */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-4 space-y-1.5">
          <p className="text-[11px] font-medium text-slate-500">Espace cloud actif</p>
          <p className="font-mono text-sm font-bold text-slate-900 dark:text-white truncate">
            {status?.projectRef || 'Non configuré'}
          </p>
          <p
            className={`text-[11px] font-semibold ${
              isLiveSynced
                ? 'text-emerald-600 dark:text-emerald-400'
                : 'text-amber-600 dark:text-amber-400'
            }`}
          >
            {isLiveSynced
              ? 'Live & Synchronisé'
              : status?.mismatchDiagnostic
                ? 'Incohérence URL / Clé'
                : status?.missingTablesCount
                  ? `${status.missingTablesCount} table(s) à créer`
                  : 'En attente de sync'}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-4 space-y-1.5">
          <p className="text-[11px] font-medium text-slate-500">Tables prêtes</p>
          <p className="font-mono text-xl font-bold text-slate-900 dark:text-white">
            {readyTablesCount} / {tables.length || 14}
          </p>
          <p className="text-[11px] text-slate-500">
            Connexion directe : {status?.databaseUrlConfigured ? 'Configurée (Auto-init actif)' : 'Absente (Script manuel)'}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-4 space-y-1.5">
          <p className="text-[11px] font-medium text-slate-500">Poids données à synchroniser</p>
          <p className="font-mono text-xl font-bold text-slate-900 dark:text-white">
            {inv ? `${(inv.approxPayloadBytes / 1024).toFixed(1)} Ko` : `${infra.supabase.estimatedDiskMb} Mo`}
          </p>
          <p className="text-[11px] text-emerald-600 dark:text-emerald-400 font-medium">
            Optimisé · 0 média lourd intégré
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-4 space-y-1.5">
          <p className="text-[11px] font-medium text-slate-500">Protection médias intégrés</p>
          <p className="font-mono text-xl font-bold text-teal-600 dark:text-teal-400">
            {inv?.base64BlockedCount ?? infra.supabase.base64BlockedCount ?? 0} bloqué(s)
          </p>
          <p className="text-[11px] text-slate-500">
            {status?.lastSyncAt
              ? `Dernière sync : ${new Date(status.lastSyncAt).toLocaleString(lang === 'fr' ? 'fr-FR' : 'en-US')}`
              : 'Jamais synchronisé'}
          </p>
        </div>
      </div>

      {/* Warning if mismatch or sync error */}
      {(status?.mismatchDiagnostic || status?.lastSyncError || status?.lastMigrationError) && (
        <div className="rounded-2xl border border-amber-300 dark:border-amber-800 bg-amber-50/70 dark:bg-amber-950/30 p-4 space-y-1 text-xs text-amber-900 dark:text-amber-200">
          <p className="font-semibold flex items-center gap-1.5">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>Diagnostic Base de données</span>
          </p>
          {status?.mismatchDiagnostic && <p>{status.mismatchDiagnostic}</p>}
          {status?.lastSyncError && <p>{status.lastSyncError}</p>}
          {status?.lastMigrationError && <p>Initialisation : {status.lastMigrationError}</p>}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Card 1: Options & Sync All Data */}
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-950 dark:text-white flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-teal-500" />
              <span>Synchronisation des données applicatives</span>
            </h3>
            <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-teal-500/10 text-teal-700 dark:text-teal-300">
              Optimisation Active
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-xs">
            {[
              { label: 'Sites', val: inv?.sites ?? 0 },
              { label: 'Utilisateurs', val: inv?.users ?? 0 },
              { label: 'Forfaits', val: inv?.plans ?? 0 },
              { label: 'Packs crédits', val: inv?.creditPacks ?? 0 },
              { label: 'Services payants', val: inv?.paidServices ?? 0 },
              { label: 'Pages publiques', val: inv?.publicPages ?? 0 },
              { label: 'Mots-clés SEO', val: inv?.keywords ?? 0 },
              { label: 'Audits (méta)', val: inv?.audits ?? 0 },
              { label: 'Transactions', val: inv?.paymentTransactions ?? 0 },
            ].map((item) => (
              <div
                key={item.label}
                className="rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 px-3 py-2 flex items-center justify-between"
              >
                <span className="text-slate-600 dark:text-slate-300">{item.label}</span>
                <span className="font-mono font-bold text-slate-900 dark:text-white">{item.val}</span>
              </div>
            ))}
          </div>

          <div className="space-y-2.5 pt-1 border-t border-slate-100 dark:border-slate-800 text-xs">
            <label className="flex items-start gap-2.5 cursor-pointer">
              <input
                type="checkbox"
                checked={excludeMedia}
                onChange={(e) => setExcludeMedia(e.target.checked)}
                className="mt-0.5 rounded border-slate-300 text-teal-600 focus:ring-teal-500"
              />
              <div>
                <span className="font-semibold text-slate-900 dark:text-white">
                  Séparer les fichiers médias volumineux (Recommandé)
                </span>
                <p className="text-[11px] text-slate-500">
                  {inv?.b2MediaAssetsExcluded ?? 0} fichier(s) média restent dans le stockage dédié ; aucune image lourde n’encombre la base principale.
                </p>
              </div>
            </label>

            <label className="flex items-start gap-2.5 cursor-pointer">
              <input
                type="checkbox"
                checked={runMigrationsFirst}
                onChange={(e) => setRunMigrationsFirst(e.target.checked)}
                className="mt-0.5 rounded border-slate-300 text-teal-600 focus:ring-teal-500"
              />
              <div>
                <span className="font-semibold text-slate-900 dark:text-white">
                  Vérifier et créer les tables manquantes avant l’envoi
                </span>
                <p className="text-[11px] text-slate-500">
                  Prépare automatiquement les tables nécessaires et rafraîchit le schéma avant de pousser les données.
                </p>
              </div>
            </label>
          </div>

          <div className="flex flex-wrap gap-2.5 pt-1">
            <button
              type="button"
              disabled={syncing || !status?.configured}
              onClick={handleSyncAllToSupabase}
              className="inline-flex items-center gap-2 min-h-[40px] px-4 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold disabled:opacity-50"
            >
              <UploadCloud className="w-4 h-4" />
              <span>{syncing ? 'Synchronisation…' : 'Synchroniser vers le cloud'}</span>
            </button>
            <button
              type="button"
              disabled={migrating}
              onClick={handleRunMigrationsOnly}
              className="inline-flex items-center gap-2 min-h-[40px] px-4 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50"
            >
              <Database className="w-3.5 h-3.5" />
              <span>{migrating ? 'Préparation…' : 'Initialiser les tables'}</span>
            </button>
          </div>
        </div>

        {/* Card 2: Live Table Readiness */}
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-950 dark:text-white">
              Vérification des tables cloud
            </h3>
            <span className="text-[11px] font-mono text-slate-500">
              {readyTablesCount}/{tables.length} actives
            </span>
          </div>
          <div className="max-h-[300px] overflow-y-auto gseo-scroll divide-y divide-slate-100 dark:divide-slate-800/70 text-xs">
            {tables.map((t) => (
              <div key={t.table} className="py-2 flex items-center justify-between gap-2">
                <span className="font-mono text-slate-800 dark:text-slate-200 truncate">{t.table}</span>
                {t.exists ? (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 font-mono text-[11px] shrink-0">
                    <CheckCircle2 className="w-3 h-3" />
                    <span>{t.rowsCount ?? 0} ligne(s)</span>
                  </span>
                ) : (
                  <span
                    title={t.error || 'Absente'}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-500/10 text-amber-700 dark:text-amber-300 text-[11px] shrink-0"
                  >
                    <AlertTriangle className="w-3 h-3" />
                    <span>Manquante</span>
                  </span>
                )}
              </div>
            ))}
            {tables.length === 0 && (
              <p className="py-6 text-center text-slate-500">Chargement de l’état des tables…</p>
            )}
          </div>
        </div>
      </div>

      {/* Card 3: Complete SQL Script Bundle (Copy / Download / View) */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-slate-950 dark:text-white flex items-center gap-2">
              <Code2 className="w-4 h-4 text-indigo-500" />
              <span>Script complet d’initialisation de la base de données</span>
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              À utiliser manuellement dans votre console cloud si l’initialisation automatique est désactivée.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleCopySql}
              disabled={!sqlScript}
              className="inline-flex items-center gap-1.5 min-h-[36px] px-3.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold disabled:opacity-50"
            >
              <Copy className="w-3.5 h-3.5" />
              <span>{copiedSql ? 'Script SQL copié !' : 'Copier le script SQL'}</span>
            </button>
            <button
              type="button"
              onClick={() =>
                api.downloadProtectedFile('/api/admin/supabase-schema/all_migrations_001_008.sql', 'all_migrations_001_008.sql')
              }
              className="inline-flex items-center gap-1.5 min-h-[36px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Télécharger (.sql)</span>
            </button>
            <button
              type="button"
              onClick={() => setShowSql((v) => !v)}
              className="inline-flex items-center gap-1.5 min-h-[36px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <span>{showSql ? 'Masquer le SQL' : 'Afficher le script SQL'}</span>
            </button>
          </div>
        </div>

        {showSql && (
          <textarea
            readOnly
            rows={16}
            value={sqlScript}
            onFocus={(e) => e.currentTarget.select()}
            className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-950 text-emerald-300 font-mono text-[11px] p-4 leading-relaxed"
          />
        )}
      </div>
    </div>
  );
};
