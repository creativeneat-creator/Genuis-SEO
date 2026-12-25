import React, { useState } from 'react';
import { LogOut, Shield, ShieldCheck, User, X } from 'lucide-react';
import type { Lang } from '../../shared/types';
import { api } from '../lib/api';
import { getSupabaseBrowserClient, setInMemoryAccessToken } from '../lib/supabaseClient';

export interface AuthSessionUser {
  userId: string;
  email: string;
  role: string;
}

interface AuthModalProps {
  open: boolean;
  lang: Lang;
  user: AuthSessionUser | null;
  authConfigured: boolean;
  onClose: () => void;
  onOpenFullAuth?: (mode?: 'login' | 'signup') => void;
  onAuthChanged: (user: AuthSessionUser | null) => void;
  testAccountsEnabled?: boolean;
}

export function AuthModal({ open, lang, user, authConfigured, onClose, onOpenFullAuth, onAuthChanged, testAccountsEnabled = false }: AuthModalProps) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [testPassword, setTestPassword] = useState('');
  const [requireTestPwd, setRequireTestPwd] = useState(false);

  if (!open) return null;

  const handleTestLogin = async (accountType: 'user' | 'agency' | 'admin') => {
    setBusy(true);
    setError('');
    try {
      const res = await api.loginTestAccount(accountType, testPassword || undefined);
      setInMemoryAccessToken(res.token);
      setTestPassword('');
      setRequireTestPwd(false);
      onAuthChanged({
        userId: res.actor.userId,
        email: res.actor.email,
        role: res.actor.role,
      });
      onClose();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Connexion test indisponible';
      if (msg === 'password_required' || msg === 'invalid_credentials') {
        setRequireTestPwd(true);
        setError(
          msg === 'invalid_credentials'
            ? lang === 'fr' ? 'Mot de passe incorrect.' : 'Invalid password.'
            : lang === 'fr' ? 'Ce compte test nécessite un mot de passe.' : 'This test account requires a password.'
        );
      } else {
        setError(msg);
      }
    } finally {
      setBusy(false);
    }
  };

  const handleLogout = async () => {
    setBusy(true);
    try {
      await api.logout().catch(() => {});
      const supabase = await getSupabaseBrowserClient();
      if (supabase) await supabase.auth.signOut().catch(() => {});
      setInMemoryAccessToken(null);
      onAuthChanged(null);
      onClose();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm sm:p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        className="w-full max-w-md rounded-t-3xl sm:rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-6 pb-[calc(1.5rem+env(safe-area-inset-bottom,0px))] shadow-2xl space-y-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="w-10 h-1 bg-slate-300 dark:bg-slate-700 rounded-full mx-auto sm:hidden" />
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-teal-600 dark:text-teal-400" />
            <h2 className="font-display font-semibold text-base text-slate-900 dark:text-white">
              {user
                ? lang === 'fr' ? 'Mon compte sécurisé' : 'My Secure Account'
                : lang === 'fr' ? 'Connexion sécurisée' : 'Secure Sign In'}
            </h2>
          </div>
          <button
            onClick={onClose}
            aria-label="Fermer"
            className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {user ? (
          <div className="space-y-4">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 p-4 space-y-1">
              <p className="text-sm font-medium text-slate-900 dark:text-white truncate">{user.email}</p>
              <p className="text-xs text-slate-500">
                {lang === 'fr' ? 'Profil actif' : 'Active profile'} :{' '}
                <strong className="text-slate-800 dark:text-slate-200">
                  {user.role === 'admin' || user.role === 'owner'
                    ? lang === 'fr' ? 'Administrateur' : 'Administrator'
                    : user.role === 'agency'
                      ? lang === 'fr' ? 'Agence Pro (non-admin)' : 'Agency Pro (non-admin)'
                      : lang === 'fr' ? 'Utilisateur' : 'User'}
                </strong>
              </p>
            </div>
            <button
              onClick={handleLogout}
              disabled={busy}
              className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl border border-rose-300 dark:border-rose-800 text-rose-600 dark:text-rose-400 text-sm font-medium hover:bg-rose-50 dark:hover:bg-rose-950/40"
            >
              <LogOut className="w-4 h-4" />
              <span>{lang === 'fr' ? 'Se déconnecter' : 'Sign out'}</span>
            </button>
          </div>
        ) : (
          <div className="space-y-3">
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              {lang === 'fr'
                ? 'Pour protéger votre compte, la connexion et l’inscription (avec code de vérification à 6 chiffres et filtre anti-faux emails) s’effectuent sur la page sécurisée dédiée.'
                : 'To protect your account, sign-in and sign-up (with 6-digit verification code and disposable-email filtering) happen on the dedicated secure page.'}
            </p>
            {onOpenFullAuth && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => onOpenFullAuth('login')}
                  className="w-full min-h-[42px] px-3.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold flex items-center justify-center gap-2 transition-colors"
                >
                  <ShieldCheck className="w-4 h-4 shrink-0" />
                  <span>{lang === 'fr' ? 'Se connecter' : 'Sign in'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => onOpenFullAuth('signup')}
                  className="w-full min-h-[42px] px-3.5 rounded-xl border border-teal-500/40 bg-teal-50/70 dark:bg-teal-950/30 hover:bg-teal-100/80 dark:hover:bg-teal-950/50 text-teal-800 dark:text-teal-200 text-xs font-semibold flex items-center justify-center gap-2 transition-colors"
                >
                  <span>{lang === 'fr' ? 'Créer un compte' : 'Create account'}</span>
                </button>
              </div>
            )}
            {!authConfigured && testAccountsEnabled && (
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {lang === 'fr'
                  ? 'Le mode local est actif : vous pouvez aussi utiliser l’un des 3 comptes test ci-dessous.'
                  : 'Local mode is active: you can also use one of the 3 test accounts below.'}
              </p>
            )}
          </div>
        )}

        {testAccountsEnabled && (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900/50 p-3.5 space-y-2.5">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              {lang === 'fr' ? '3 comptes test (user · agence · admin)' : '3 test accounts (user · agency · admin)'}
            </p>
            {requireTestPwd && (
              <input
                type="password"
                value={testPassword}
                onChange={(e) => setTestPassword(e.target.value)}
                placeholder={lang === 'fr' ? 'Mot de passe du compte test' : 'Test account password'}
                className="w-full min-h-[38px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0F1623] px-3 text-xs text-slate-900 dark:text-white"
              />
            )}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => handleTestLogin('user')}
                className="flex items-center gap-2 px-2.5 py-2 rounded-xl border border-teal-200 dark:border-teal-800/70 bg-white dark:bg-[#0F1623] hover:border-teal-500 text-left transition-colors"
              >
                <User className="w-4 h-4 text-teal-600 dark:text-teal-400 shrink-0" />
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">User</p>
                  <p className="text-[10px] text-slate-500 truncate">{lang === 'fr' ? 'Client SEO' : 'SEO client'}</p>
                </div>
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => handleTestLogin('agency')}
                className="flex items-center gap-2 px-2.5 py-2 rounded-xl border border-amber-200 dark:border-amber-800/70 bg-white dark:bg-[#0F1623] hover:border-amber-500 text-left transition-colors"
              >
                <ShieldCheck className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                    {lang === 'fr' ? 'Agence' : 'Agency'}
                  </p>
                  <p className="text-[10px] text-slate-500 truncate">{lang === 'fr' ? 'Non-admin' : 'Non-admin'}</p>
                </div>
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => handleTestLogin('admin')}
                className="flex items-center gap-2 px-2.5 py-2 rounded-xl border border-indigo-200 dark:border-indigo-800/70 bg-white dark:bg-[#0F1623] hover:border-indigo-500 text-left transition-colors"
              >
                <Shield className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">Admin</p>
                  <p className="text-[10px] text-slate-500 truncate">{lang === 'fr' ? 'Plateforme' : 'Platform'}</p>
                </div>
              </button>
            </div>
            {error && <p className="text-xs text-rose-600 dark:text-rose-400">{error}</p>}
          </div>
        )}
      </div>
    </div>
  );
}
