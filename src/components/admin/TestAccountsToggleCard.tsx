import React, { useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, Loader2, Lock, ShieldCheck, User } from 'lucide-react';
import type { Lang, TestAccountsAvailability, TestAccountsEnabledMap } from '../../../shared/types';
import { api, clearBootstrapCache } from '../../lib/api';

interface TestAccountsToggleCardProps {
  lang: Lang;
  accounts?: TestAccountsEnabledMap;
  currentActorEmail?: string;
  onUpdated?: (nextAccounts: TestAccountsEnabledMap, availability?: TestAccountsAvailability) => void;
  onNotify?: (msg: string, ok?: boolean) => void;
  compact?: boolean;
}

const DEFAULT_MAP: TestAccountsEnabledMap = { user: true, agency: true, admin: false };

export function TestAccountsToggleCard({
  lang,
  accounts: controlledAccounts,
  currentActorEmail,
  onUpdated,
  onNotify,
  compact = false,
}: TestAccountsToggleCardProps) {
  const isFr = lang === 'fr';
  const [accounts, setAccounts] = useState<TestAccountsEnabledMap>(controlledAccounts || DEFAULT_MAP);
  const [requirePasswords, setRequirePasswords] = useState<TestAccountsEnabledMap>({
    user: false,
    agency: false,
    admin: false,
  });
  const [loading, setLoading] = useState(!controlledAccounts);
  const [saving, setSaving] = useState(false);
  const [pendingSelfAdminDisable, setPendingSelfAdminDisable] = useState<TestAccountsEnabledMap | null>(null);

  useEffect(() => {
    if (controlledAccounts) {
      setAccounts(controlledAccounts);
      setLoading(false);
    }
  }, [controlledAccounts]);

  useEffect(() => {
    let active = true;
    api
      .adminGetSecurityPolicy()
      .then((res) => {
        if (!active) return;
        const map = res.policy?.testAccountsEnabled;
        if (!controlledAccounts && map) {
          setAccounts({
            user: map.user !== false,
            agency: map.agency !== false,
            admin: false,
          });
        }
        if (res.testAccounts?.requirePasswords) {
          setRequirePasswords(res.testAccounts.requirePasswords);
        }
      })
      .catch(() => {
        // Ignore silent fetch error; keep defaults
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [controlledAccounts]);

  useEffect(() => {
    const onLocalSync = (evt: Event) => {
      const detail = (evt as CustomEvent<{
        policyAccounts?: TestAccountsEnabledMap;
        availability?: TestAccountsAvailability;
        testAccounts?: TestAccountsAvailability;
      }>).detail;
      if (detail?.policyAccounts) {
        setAccounts(detail.policyAccounts);
      }
      const avail = detail?.availability || detail?.testAccounts;
      if (avail?.requirePasswords) {
        setRequirePasswords(avail.requirePasswords);
      }
    };
    window.addEventListener('gseo:test-accounts-sync', onLocalSync as EventListener);
    let bc: BroadcastChannel | null = null;
    if (typeof BroadcastChannel !== 'undefined') {
      try {
        bc = new BroadcastChannel('genuis_seo_test_accounts');
        bc.onmessage = (msg) => {
          if (msg?.data?.policyAccounts) {
            setAccounts(msg.data.policyAccounts);
          }
          if (msg?.data?.availability?.requirePasswords) {
            setRequirePasswords(msg.data.availability.requirePasswords);
          }
        };
      } catch {
        // ignore BroadcastChannel errors
      }
    }
    return () => {
      window.removeEventListener('gseo:test-accounts-sync', onLocalSync as EventListener);
      bc?.close();
    };
  }, []);

  const activeCount = [accounts.user, accounts.agency].filter(Boolean).length;

  const commitChange = async (nextMap: TestAccountsEnabledMap) => {
    const normalizedMap: TestAccountsEnabledMap = { ...nextMap, admin: false };
    setSaving(true);
    setPendingSelfAdminDisable(null);
    const prev = accounts;
    setAccounts(normalizedMap);
    try {
      const res = await api.adminUpdateSecurityPolicy({ testAccountsEnabled: normalizedMap });
      const savedMap: TestAccountsEnabledMap = { ...(res.policy?.testAccountsEnabled || normalizedMap), admin: false };
      setAccounts(savedMap);
      clearBootstrapCache();
      window.dispatchEvent(
        new CustomEvent('gseo:test-accounts-sync', {
          detail: { policyAccounts: savedMap, availability: res.testAccounts },
        })
      );
      if (typeof BroadcastChannel !== 'undefined') {
        try {
          const bc = new BroadcastChannel('genuis_seo_test_accounts');
          bc.postMessage({ policyAccounts: savedMap, availability: res.testAccounts });
          bc.close();
        } catch {
          // ignore
        }
      }
      onUpdated?.(savedMap, res.testAccounts);
      const nextCount = [savedMap.user, savedMap.agency].filter(Boolean).length;
      const msg = res.syncWarning
        ? isFr
          ? `Comptes test enregistrés localement (${nextCount}/2 actifs), avertissement sync Supabase : ${res.syncWarning}`
          : `Test accounts saved locally (${nextCount}/2 active), Supabase sync warning: ${res.syncWarning}`
        : nextCount === 0
          ? isFr
            ? 'Les 2 comptes test sont maintenant désactivés et synchronisés partout.'
            : 'Both test accounts are now disabled and synced everywhere.'
          : isFr
            ? `Comptes test mis à jour (${nextCount}/2 actif(s)) et synchronisés partout.`
            : `Test accounts updated (${nextCount}/2 active) and synced everywhere.`;
      onNotify?.(msg, !res.syncWarning);
    } catch (err) {
      setAccounts(prev);
      onNotify?.(
        err instanceof Error ? err.message : isFr ? 'Impossible de mettre à jour les comptes test.' : 'Failed to update test accounts.',
        false
      );
    } finally {
      setSaving(false);
    }
  };

  const requestUpdate = (nextMap: TestAccountsEnabledMap) => {
    if (saving || loading) return;
    void commitChange(nextMap);
  };

  const toggleOne = (key: keyof TestAccountsEnabledMap) => {
    requestUpdate({
      ...accounts,
      [key]: !accounts[key],
    });
  };

  const items: Array<{
    key: keyof TestAccountsEnabledMap;
    title: string;
    email: string;
    desc: string;
    icon: React.ComponentType<{ className?: string }>;
    accent: string;
  }> = [
    {
      key: 'user',
      title: isFr ? 'Compte Test User' : 'User Test Account',
      email: 'user@genuis-seo.test',
      desc: isFr ? 'Espace client SEO standard' : 'Standard SEO client workspace',
      icon: User,
      accent: 'text-teal-600 dark:text-teal-400',
    },
    {
      key: 'agency',
      title: isFr ? 'Compte Test Agence' : 'Agency Test Account',
      email: 'agence@genuis-seo.test',
      desc: isFr ? 'Marque blanche, clients, devis' : 'White-label, clients, quotes',
      icon: ShieldCheck,
      accent: 'text-amber-600 dark:text-amber-400',
    },
  ];

  return (
    <section
      className={`rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] ${
        compact ? 'p-4 space-y-3' : 'p-5 sm:p-6 space-y-4'
      }`}
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">
              {isFr ? 'Contrôle des comptes test (Accès rapide démo)' : 'Demo Test Accounts Control (Quick Access)'}
            </h2>
            <span
              className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                activeCount === 0
                  ? 'bg-rose-100 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300'
                  : activeCount === 2
                    ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300'
                    : 'bg-amber-100 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300'
              }`}
            >
              {activeCount === 0
                ? isFr ? '0 / 2 actifs (désactivés)' : '0 / 2 active (disabled)'
                : isFr ? `${activeCount} / 2 actif(s)` : `${activeCount} / 2 active`}
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            {isFr
              ? 'Désactivez 1 ou les 2 comptes test (User / Agence). Le compte test Admin a été supprimé. Synchronisé partout.'
              : 'Disable 1 or both demo test accounts (User / Agency). Admin test account has been removed. Synced everywhere.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={saving || loading || activeCount === 2}
            onClick={() => requestUpdate({ user: true, agency: true, admin: false })}
            className="min-h-[34px] px-3 rounded-xl border border-emerald-300 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300 text-xs font-semibold hover:bg-emerald-100 dark:hover:bg-emerald-950/60 disabled:opacity-45 transition-colors cursor-pointer"
          >
            {isFr ? 'Tout activer (2)' : 'Enable all (2)'}
          </button>
          <button
            type="button"
            disabled={saving || loading || activeCount === 0}
            onClick={() => requestUpdate({ user: false, agency: false, admin: false })}
            className="min-h-[34px] px-3 rounded-xl border border-rose-300 dark:border-rose-800 bg-rose-50/70 dark:bg-rose-950/30 text-rose-700 dark:text-rose-300 text-xs font-semibold hover:bg-rose-100 dark:hover:bg-rose-950/60 disabled:opacity-45 transition-colors cursor-pointer"
          >
            {isFr ? 'Désactiver les 2' : 'Disable all 2'}
          </button>
        </div>
      </div>

      {pendingSelfAdminDisable && (
        <div className="rounded-xl border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/40 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
          <div className="flex items-start gap-2.5 text-amber-900 dark:text-amber-200">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
            <span>
              {isFr
                ? 'Vous êtes actuellement connecté avec le compte test Admin. Le désactiver coupera immédiatement votre session test actuelle — assurez-vous d’avoir un compte administrateur réel (e-mail + mot de passe) pour vous reconnecter.'
                : 'You are currently signed in with the Admin test account. Disabling it will end your current test session immediately — make sure you have a real admin account to sign back in.'}
            </span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={saving}
              onClick={() => void commitChange(pendingSelfAdminDisable)}
              className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-semibold cursor-pointer disabled:opacity-60"
            >
              {isFr ? 'Confirmer la désactivation' : 'Confirm disable'}
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => setPendingSelfAdminDisable(null)}
              className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 font-semibold cursor-pointer"
            >
              {isFr ? 'Annuler' : 'Cancel'}
            </button>
          </div>
        </div>
      )}

      {loading ? (
        <div className="flex items-center gap-2 text-xs text-slate-500 py-2">
          <Loader2 className="w-4 h-4 animate-spin text-teal-600" />
          <span>{isFr ? 'Chargement de l’état des comptes test…' : 'Loading test account status…'}</span>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {items.map((item) => {
            const Icon = item.icon;
            const enabled = accounts[item.key];
            return (
              <div
                key={item.key}
                className={`rounded-xl border p-3.5 flex items-center justify-between gap-3 transition-colors ${
                  enabled
                    ? 'border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/60'
                    : 'border-rose-200/80 dark:border-rose-900/50 bg-rose-50/40 dark:bg-rose-950/20'
                }`}
              >
                <div className="flex items-start gap-2.5 min-w-0">
                  <div className="w-8 h-8 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-center shrink-0 mt-0.5">
                    <Icon className={`w-4 h-4 ${item.accent}`} />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-slate-900 dark:text-white truncate flex items-center gap-1.5">
                      <span>{item.title}</span>
                      {requirePasswords[item.key] && (
                        <span
                          title={isFr ? 'Protégé par mot de passe' : 'Password protected'}
                          className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-indigo-600 dark:text-indigo-400"
                        >
                          <Lock className="w-3 h-3" />
                        </span>
                      )}
                    </p>
                    <p className="text-[11px] font-mono text-slate-500 truncate">{item.email}</p>
                    <p className="text-[11px] text-slate-500 truncate mt-0.5">{item.desc}</p>
                  </div>
                </div>

                <div className="flex flex-col items-end gap-1 shrink-0">
                  <button
                    type="button"
                    role="switch"
                    aria-checked={enabled}
                    aria-label={item.title}
                    disabled={saving}
                    onClick={() => toggleOne(item.key)}
                    className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors cursor-pointer disabled:opacity-60 ${
                      enabled ? 'bg-teal-600' : 'bg-slate-300 dark:bg-slate-700'
                    }`}
                  >
                    <span
                      className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${
                        enabled ? 'translate-x-6' : 'translate-x-1'
                      }`}
                    />
                  </button>
                  <span
                    className={`text-[10px] font-semibold inline-flex items-center gap-1 ${
                      enabled ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'
                    }`}
                  >
                    {enabled ? (
                      <>
                        <CheckCircle2 className="w-3 h-3" />
                        <span>{isFr ? 'Actif' : 'Active'}</span>
                      </>
                    ) : (
                      <span>{isFr ? 'Désactivé' : 'Disabled'}</span>
                    )}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
