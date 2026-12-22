interface SpotifyTokenCache {
  accessToken: string;
  expiresAt: number;
}

let tokenCache: SpotifyTokenCache | null = null;

export function isSpotifyConfigured(): boolean {
  return Boolean(process.env.SPOTIFY_CLIENT_ID && process.env.SPOTIFY_CLIENT_SECRET);
}

async function getSpotifyAppToken(): Promise<string | null> {
  const clientId = process.env.SPOTIFY_CLIENT_ID || '';
  const clientSecret = process.env.SPOTIFY_CLIENT_SECRET || '';
  if (!clientId || !clientSecret) return null;

  if (tokenCache && Date.now() < tokenCache.expiresAt - 60_000) {
    return tokenCache.accessToken;
  }

  const basic = Buffer.from(`${clientId}:${clientSecret}`, 'utf8').toString('base64');
  const res = await fetch('https://accounts.spotify.com/api/token', {
    method: 'POST',
    headers: {
      Authorization: `Basic ${basic}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: 'grant_type=client_credentials',
  });
  const json = (await res.json().catch(() => ({}))) as { access_token?: string; expires_in?: number };
  if (!res.ok || !json.access_token) return null;

  tokenCache = {
    accessToken: json.access_token,
    expiresAt: Date.now() + (json.expires_in || 3500) * 1000,
  };
  return tokenCache.accessToken;
}

/**
 * Isolated public Spotify Web API lookup (shows, episodes, artists).
 * Strictly NEVER claims private streaming, audience, or ranking metrics.
 */
export async function searchSpotifyVisibility(query: string) {
  const clean = (query || '').trim().slice(0, 100);
  if (!clean) {
    return { ok: false as const, status: 400, error: 'empty_query' };
  }
  if (!isSpotifyConfigured()) {
    return {
      ok: false as const,
      status: 503,
      error: 'spotify_not_configured',
      requiredEnvVars: ['SPOTIFY_CLIENT_ID', 'SPOTIFY_CLIENT_SECRET'],
    };
  }

  const token = await getSpotifyAppToken();
  if (!token) {
    return { ok: false as const, status: 502, error: 'spotify_token_failed' };
  }

  const url = `https://api.spotify.com/v1/search?type=artist,show&limit=6&q=${encodeURIComponent(clean)}`;
  const res = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
  const data = (await res.json().catch(() => ({}))) as {
    artists?: { items?: Array<{ id?: string; name?: string; followers?: { total?: number }; external_urls?: { spotify?: string }; genres?: string[] }> };
    shows?: { items?: Array<{ id?: string; name?: string; publisher?: string; total_episodes?: number; external_urls?: { spotify?: string } }> };
    error?: { message?: string };
  };

  if (!res.ok) {
    return { ok: false as const, status: res.status, error: data.error?.message || `Spotify HTTP ${res.status}` };
  }

  return {
    ok: true as const,
    source: 'spotify_web_api' as const,
    dataStatus: 'official' as const,
    note: 'Données publiques catalogue Spotify uniquement (aucune statistique privée d’audience ni classement).',
    fetchedAt: new Date().toISOString(),
    artists: (data.artists?.items || []).map((a) => ({
      id: a.id || '',
      name: a.name || '',
      followers: a.followers?.total ?? null,
      genres: (a.genres || []).slice(0, 3),
      url: a.external_urls?.spotify || '',
    })),
    shows: (data.shows?.items || []).map((s) => ({
      id: s.id || '',
      name: s.name || '',
      publisher: s.publisher || '',
      totalEpisodes: s.total_episodes ?? null,
      url: s.external_urls?.spotify || '',
    })),
  };
}
