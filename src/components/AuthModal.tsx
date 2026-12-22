import React, { useState } from 'react';
import { LogOut, ShieldCheck, X } from 'lucide-react';
import type { Lang } from '../../shared/types';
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
  onAuthChanged: (user: AuthSessionUser | null) => void;
}

export function AuthModal({ open, lang, user, authConfigured, onClose, onAuthChanged }: AuthModalProps) {
  const [mode, setMode] = useState<'login' | 'signup'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  if (!open) return null;

  const ensureMembership = async (token: string, fallbackEmail: string) => {
    const res = await fetch('/api/auth/ensure-membership', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
    });
    const data = (await res.json().catch(() => ({}))) as {
      ok?: boolean;
      actor?: { userId: string; email: string; role: string };
      error?: string;
    };
    if (res.ok && data.actor) {
      return { userId: data.actor.userId, email: data.actor.email || fallbackEmail, role: data.actor.role };
    }
    throw new Error(data.error || 'Profil utilisateur non synchronisé.');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    setBusy(true);
    try {
      const supabase = await getSupabaseBrowserClient();
      if (!supabase) {
        throw new Error(
          lang === 'fr'
            ? 'Supabase Auth n’est pas encore configuré (variables manquantes).'
            : 'Supabase Auth is not configured yet.'
        );
      }

      if (mode === 'login') {
        const { data, error: signErr } = await supabase.auth.signInWithPassword({ email, password });
        if (signErr) throw new Error(signErr.message);
        if (data.session?.access_token) {
          setInMemoryAccessToken(data.session.access_token);
          const actor = await ensureMembership(data.session.access_token, data.user.email || email);
          onAuthChanged(actor);
          onClose();
        }
      } else {
        const { data, error: upErr } = await supabase.auth.signUp({ email, password });
        if (upErr) throw new Error(upErr.message);
        if (data.session?.access_token) {
          setInMemoryAccessToken(data.session.access_token);
          const actor = await ensureMembership(data.session.access_token, data.user?.email || email);
          onAuthChanged(actor);
          onClose();
        } else {
          setNotice(
            lang === 'fr'
              ? 'Compte créé. Vérifiez votre boîte mail pour confirmer votre adresse avant de vous connecter.'
              : 'Account created. Please verify your email before signing in.'
          );
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur d’authentification');
    } finally {
      setBusy(false);
    }
  };

  const handleLogout = async () => {
    setBusy(true);
    try {
      const supabase = await getSupabaseBrowserClient();
      if (supabase) await supabase.auth.signOut();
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
        className="w-full max-w-md rounded-t-3xl sm:rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-6 pb-safe space-y-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="w-10 h-1 bg-slate-300 dark:bg-slate-700 rounded-full mx-auto sm:hidden" />
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-teal-600 dark:text-teal-400" />
            <h2 className="font-display font-semibold text-base text-slate-900 dark:text-white">
              {user
                ? lang === 'fr' ? 'Compte Supabase Auth' : 'Supabase Auth Account'
                : mode === 'login'
                  ? lang === 'fr' ? 'Connexion sécurisée' : 'Secure Sign In'
                  : lang === 'fr' ? 'Créer un compte' : 'Create Account'}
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

        {!authConfigured ? (
          <p className="text-sm text-slate-600 dark:text-slate-400">
            {lang === 'fr'
              ? 'Les clés publiques Supabase Auth (VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY) ne sont pas encore configurées.'
              : 'Supabase Auth public keys are not configured yet.'}
          </p>
        ) : user ? (
          <div className="space-y-4">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 p-4 space-y-1">
              <p className="text-sm font-medium text-slate-900 dark:text-white truncate">{user.email}</p>
              <p className="text-xs text-slate-500 font-mono">
                {lang === 'fr' ? 'Rôle' : 'Role'} : {user.role}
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
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-2 rounded-xl bg-slate-100 dark:bg-slate-900 p-1">
              <button
                type="button"
                onClick={() => { setMode('login'); setError(''); setNotice(''); }}
                className={`min-h-[36px] rounded-lg text-xs font-medium ${
                  mode === 'login' ? 'bg-white dark:bg-[#0F1623] text-slate-900 dark:text-white shadow-sm' : 'text-slate-500'
                }`}
              >
                {lang === 'fr' ? 'Connexion' : 'Sign in'}
              </button>
              <button
                type="button"
                onClick={() => { setMode('signup'); setError(''); setNotice(''); }}
                className={`min-h-[36px] rounded-lg text-xs font-medium ${
                  mode === 'signup' ? 'bg-white dark:bg-[#0F1623] text-slate-900 dark:text-white shadow-sm' : 'text-slate-500'
                }`}
              >
                {lang === 'fr' ? 'Inscription' : 'Sign up'}
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-xs text-slate-500 mb-1">Email</label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-sm text-slate-900 dark:text-white"
                  placeholder="vous@entreprise.com"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-500 mb-1">
                  {lang === 'fr' ? 'Mot de passe (8+ caractères)' : 'Password (8+ chars)'}
                </label>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-sm text-slate-900 dark:text-white"
                />
              </div>
            </div>

            {error && <p className="text-xs text-rose-600 dark:text-rose-400">{error}</p>}
            {notice && <p className="text-xs text-teal-600 dark:text-teal-400">{notice}</p>}

            <button
              type="submit"
              disabled={busy}
              className="w-full min-h-[44px] rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-sm font-medium disabled:opacity-60"
            >
              {busy
                ? '…'
                : mode === 'login'
                  ? lang === 'fr' ? 'Se connecter' : 'Sign in'
                  : lang === 'fr' ? 'Créer mon compte' : 'Create account'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
