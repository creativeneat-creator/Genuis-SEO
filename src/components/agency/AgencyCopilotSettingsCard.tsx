import React, { useEffect, useState } from 'react';
import { Compass, Loader2, ShieldCheck } from 'lucide-react';
import type { AgencyClient, AgencyCopilotConfig, CopilotModuleScope } from '../../../shared/types';
import { api } from '../../lib/api';

interface AgencyCopilotSettingsCardProps {
  clients: AgencyClient[];
  agencyName: string;
}

const MODULES: Array<{ id: CopilotModuleScope; label: string }> = [
  { id: 'seo', label: 'Synthèse SEO' },
  { id: 'keywords', label: 'Mots-clés & Top 10' },
  { id: 'audits', label: 'Audits techniques' },
  { id: 'analytics', label: 'Trafic & Audience' },
];

export function AgencyCopilotSettingsCard({ clients, agencyName }: AgencyCopilotSettingsCardProps) {
  const [config, setConfig] = useState<AgencyCopilotConfig | null>(null);
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState('');

  useEffect(() => {
    api
      .getAgencyCopilotConfig()
      .then((res) => {
        if (res.ok && res.config) setConfig(res.config);
      })
      .catch(() => {});
  }, []);

  if (!config) return null;

  const toggleModule = (mod: CopilotModuleScope) => {
    const has = config.allowedModules.includes(mod);
    const next = has
      ? config.allowedModules.filter((m) => m !== mod)
      : [...config.allowedModules, mod];
    setConfig({ ...config, allowedModules: next.length ? next : ['seo'] });
  };

  const toggleClient = (clientId: string, enabled: boolean) => {
    const prev = config.clientOverrides?.[clientId];
    setConfig({
      ...config,
      clientOverrides: {
        ...(config.clientOverrides || {}),
        [clientId]: { ...prev, enabled },
      },
    });
  };

  const handleSave = async () => {
    setSaving(true);
    setSavedMsg('');
    try {
      const res = await api.updateAgencyCopilotConfig({
        enabled: config.enabled,
        assistantName: config.assistantName,
        welcomeMessage: config.welcomeMessage,
        defaultTone: config.defaultTone,
        allowedModules: config.allowedModules,
        clientOverrides: config.clientOverrides,
      });
      if (res.ok && res.config) {
        setConfig(res.config);
        setSavedMsg('Assistant marque blanche enregistré.');
        setTimeout(() => setSavedMsg(''), 3000);
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-teal-600/10 border border-teal-500/20 flex items-center justify-center shrink-0">
            <Compass className="w-4 h-4 text-teal-600 dark:text-teal-400" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Assistant marque blanche pour vos portails clients
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Répond 100% au nom de <strong>{agencyName || 'votre agence'}</strong>, sans aucune mention de la plateforme, ni prix de gros, ni marges.
            </p>
          </div>
        </div>
        <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-300 cursor-pointer shrink-0">
          <input
            type="checkbox"
            checked={config.enabled}
            onChange={(e) => setConfig({ ...config, enabled: e.target.checked })}
            className="w-4 h-4 accent-teal-600"
          />
          <span>{config.enabled ? 'Activé' : 'Désactivé'}</span>
        </label>
      </div>

      <div className="grid md:grid-cols-2 gap-3 text-xs">
        <label className="space-y-1">
          <span className="font-semibold text-slate-700 dark:text-slate-300">
            Nom affiché aux clients
          </span>
          <input
            value={config.assistantName || ''}
            onChange={(e) => setConfig({ ...config, assistantName: e.target.value })}
            placeholder={`Ex. Assistant ${agencyName || 'Mon Agence'}`}
            className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent px-3 py-2"
          />
        </label>
        <label className="space-y-1">
          <span className="font-semibold text-slate-700 dark:text-slate-300">Ton par défaut</span>
          <select
            value={config.defaultTone}
            onChange={(e) =>
              setConfig({ ...config, defaultTone: e.target.value === 'expert' ? 'expert' : 'simple' })
            }
            className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent px-3 py-2"
          >
            <option value="simple">Clair & pédagogique (Dirigeant)</option>
            <option value="expert">Expert SEO</option>
          </select>
        </label>
        <label className="space-y-1 md:col-span-2">
          <span className="font-semibold text-slate-700 dark:text-slate-300">Message d’accueil client</span>
          <input
            value={config.welcomeMessage || ''}
            onChange={(e) => setConfig({ ...config, welcomeMessage: e.target.value })}
            placeholder={`Bonjour, posez une question sur votre visibilité suivie par ${agencyName || 'notre équipe'}.`}
            className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent px-3 py-2"
          />
        </label>
      </div>

      <div className="space-y-2 text-xs">
        <span className="font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
          <ShieldCheck className="w-3.5 h-3.5 text-teal-500" />
          Modules autorisés dans l’assistant client
        </span>
        <div className="flex flex-wrap gap-2">
          {MODULES.map((m) => {
            const active = config.allowedModules.includes(m.id);
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => toggleModule(m.id)}
                className={`px-3 py-1.5 rounded-xl border text-xs font-medium transition-colors ${
                  active
                    ? 'border-teal-500 bg-teal-50 dark:bg-teal-950/30 text-teal-700 dark:text-teal-300'
                    : 'border-slate-200 dark:border-slate-700 text-slate-500'
                }`}
              >
                {m.label}
              </button>
            );
          })}
        </div>
      </div>

      {clients.length > 0 && (
        <div className="space-y-2 text-xs pt-1 border-t border-slate-100 dark:border-slate-800">
          <span className="font-semibold text-slate-700 dark:text-slate-300">
            Accès par client
          </span>
          <div className="grid sm:grid-cols-2 md:grid-cols-3 gap-2">
            {clients.map((c) => {
              const override = config.clientOverrides?.[c.id];
              const isEnabled = override ? override.enabled : config.enabled;
              return (
                <label
                  key={c.id}
                  className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 cursor-pointer"
                >
                  <span className="truncate font-medium text-slate-800 dark:text-slate-200">
                    {c.clientName}
                  </span>
                  <input
                    type="checkbox"
                    checked={isEnabled}
                    onChange={(e) => toggleClient(c.id, e.target.checked)}
                    className="accent-teal-600 w-3.5 h-3.5 shrink-0"
                  />
                </label>
              );
            })}
          </div>
        </div>
      )}

      <div className="flex items-center justify-between gap-3 pt-1">
        <span className="text-xs text-emerald-600 dark:text-emerald-400 font-medium">{savedMsg}</span>
        <button
          type="button"
          disabled={saving}
          onClick={handleSave}
          className="rounded-xl bg-teal-600 hover:bg-teal-700 text-white px-4 py-2 text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-60"
        >
          {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
          <span>Enregistrer l’assistant</span>
        </button>
      </div>
    </div>
  );
}
