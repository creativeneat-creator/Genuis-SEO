import { createClient, type SupabaseClient } from '@supabase/supabase-js';

let clientPromise: Promise<SupabaseClient | null> | null = null;
let cachedAccessToken: string | null = null;
let sessionActiveFlag = false;

export function getInMemoryAccessToken(): string | null {
  return cachedAccessToken;
}

export function getInMemorySessionActive(): boolean {
  return Boolean(cachedAccessToken) || sessionActiveFlag;
}

export function setInMemorySessionActive(active: boolean) {
  sessionActiveFlag = active;
}

export function setInMemoryAccessToken(token: string | null) {
  cachedAccessToken = token;
  if (token) {
    sessionActiveFlag = true;
  }
  if (typeof window !== 'undefined') {
    window.__GSEO_TOKEN__ = token;
  }
}

async function resolvePublicSupabaseConfig(): Promise<{ url: string; anonKey: string } | null> {
  const envUrl = import.meta.env.VITE_SUPABASE_URL as string | undefined;
  const envKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;
  if (envUrl && envKey && !envUrl.includes('YOUR_PROJECT')) {
    return { url: envUrl, anonKey: envKey };
  }

  try {
    const res = await fetch('/api/auth/config');
    if (!res.ok) return null;
    const data = (await res.json()) as { configured?: boolean; supabaseUrl?: string; supabaseAnonKey?: string };
    if (data.configured && data.supabaseUrl && data.supabaseAnonKey) {
      return { url: data.supabaseUrl, anonKey: data.supabaseAnonKey };
    }
  } catch {
    return null;
  }
  return null;
}

export function getSupabaseBrowserClient(): Promise<SupabaseClient | null> {
  if (!clientPromise) {
    clientPromise = (async () => {
      const cfg = await resolvePublicSupabaseConfig();
      if (!cfg) return null;
      const client = createClient(cfg.url, cfg.anonKey, {
        auth: {
          autoRefreshToken: true,
          persistSession: true,
          detectSessionInUrl: true,
        },
      });
      client.auth.onAuthStateChange((_event, session) => {
        setInMemoryAccessToken(session?.access_token || null);
      });
      const { data } = await client.auth.getSession();
      setInMemoryAccessToken(data.session?.access_token || null);
      return client;
    })();
  }
  return clientPromise;
}
