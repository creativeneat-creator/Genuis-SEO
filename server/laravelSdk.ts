import JSZip from 'jszip';

export async function generateLaravelSdkZip(params: {
  siteKey?: string;
  appUrl: string;
}): Promise<Buffer> {
  const zip = new JSZip();
  const root = zip.folder('genius-seo-laravel');
  if (!root) throw new Error('Impossible de créer le dossier du SDK Laravel.');

  const safeKey = (params.siteKey || '').replace(/[^a-zA-Z0-9_-]/g, '');
  let safeAppUrl = 'https://genius-seo.onrender.com';
  try {
    const parsedUrl = new URL(params.appUrl || safeAppUrl);
    if (parsedUrl.protocol === 'https:' || parsedUrl.protocol === 'http:') {
      safeAppUrl = parsedUrl.origin.replace(/['\\\r\n]/g, '');
    }
  } catch {
    safeAppUrl = 'https://genius-seo.onrender.com';
  }

  root.file(
    'composer.json',
    JSON.stringify(
      {
        name: 'genuis-box/genius-seo-laravel',
        description: 'Official Genuis SEO V1.0 (Groupe Genuis Box) Laravel / Composer SDK (Bridge V1 HMAC + /v1/collect/bot AI crawler telemetry)',
        type: 'library',
        license: 'MIT',
        require: {
          php: '^8.1',
          'illuminate/support': '^10.0|^11.0|^12.0',
          'illuminate/http': '^10.0|^11.0|^12.0',
        },
        autoload: {
          'psr-4': {
            'GenuisBox\\GeniusSeo\\': 'src/',
          },
        },
        extra: {
          laravel: {
            providers: ['GenuisBox\\GeniusSeo\\GeniusSeoServiceProvider'],
          },
        },
      },
      null,
      2
    )
  );

  root.file(
    'config/genius-seo.php',
    `<?php

return [
    'base_url' => env('GENUIS_SEO_URL', env('GENIUS_SEO_URL', '${safeAppUrl}')),
    'site_key' => env('GENUIS_SEO_SITE_KEY', env('GENIUS_SEO_SITE_KEY', '${safeKey}')),
    'bridge_key_id' => env('GENUIS_BRIDGE_KEY_ID', env('GENIUS_BRIDGE_KEY_ID', 'geniis-prod-v1')),
    'bridge_secret' => env('GENUIS_BRIDGE_SECRET', env('GENIUS_BRIDGE_SECRET', '')),
    'timeout_seconds' => (int) env('GENIUS_SEO_TIMEOUT', 5),
];
`
  );

  root.file(
    'src/GeniusSeoClient.php',
    `<?php

namespace GenuisBox\\GeniusSeo;

use Illuminate\\Support\\Facades\\Http;

class GeniusSeoClient
{
    public function __construct(
        private readonly string $baseUrl,
        private readonly string $siteKey,
        private readonly string $bridgeKeyId,
        private readonly string $bridgeSecret,
        private readonly int $timeoutSeconds = 5,
    ) {}

    public function trackerScriptTag(?string $overrideSiteKey = null): string
    {
        $key = htmlspecialchars($overrideSiteKey ?: $this->siteKey, ENT_QUOTES, 'UTF-8');
        $src = htmlspecialchars(rtrim($this->baseUrl, '/') . '/t.js?key=' . rawurlencode($key), ENT_QUOTES, 'UTF-8');
        return "<script async defer src=\\"{$src}\\" data-genius-key=\\"{$key}\\"></script>";
    }

    public function trackBotHit(string $userAgent, string $path = '/', int $statusCode = 200): bool
    {
        if (!$this->siteKey) {
            return false;
        }
        try {
            $res = Http::timeout(2)->post(rtrim($this->baseUrl, '/') . '/v1/collect/bot', [
                'siteKey' => $this->siteKey,
                'userAgent' => substr($userAgent, 0, 240),
                'path' => substr($path ?: '/', 0, 240),
                'statusCode' => $statusCode,
                'source' => 'laravel_sdk',
            ]);
            return $res->successful();
        } catch (\\Throwable) {
            return false;
        }
    }

    public function bridgePost(string $endpointPath, array $payload): array
    {
        if (!$this->bridgeSecret) {
            throw new \\RuntimeException('GENUIS_BRIDGE_SECRET manquant dans .env');
        }
        $rawBody = json_encode($payload, JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR);
        $timestamp = (string) time();
        $nonce = bin2hex(random_bytes(12));
        $signature = hash_hmac('sha256', "{$timestamp}.{$nonce}.{$rawBody}", $this->bridgeSecret);

        $response = Http::timeout($this->timeoutSeconds)
            ->withHeaders([
                'Content-Type' => 'application/json',
                'X-Genuis-Bridge-Version' => 'v1',
                'X-Genuis-Key-Id' => $this->bridgeKeyId,
                'X-Genuis-Timestamp' => $timestamp,
                'X-Genuis-Nonce' => $nonce,
                'X-Genuis-Signature' => "sha256={$signature}",
            ])
            ->withBody($rawBody, 'application/json')
            ->post(rtrim($this->baseUrl, '/') . '/' . ltrim($endpointPath, '/'));

        return $response->json() ?? ['ok' => false, 'status' => $response->status()];
    }
}
`
  );

  root.file(
    'src/Http/Middleware/TrackAiBots.php',
    `<?php

namespace GenuisBox\\GeniusSeo\\Http\\Middleware;

use Closure;
use GenuisBox\\GeniusSeo\\GeniusSeoClient;
use Illuminate\\Http\\Request;

class TrackAiBots
{
    private const BOT_PATTERN = '/(GPTBot|OAI-SearchBot|ClaudeBot|PerplexityBot|Googlebot|Bingbot|YandexBot)/i';

    public function __construct(private readonly GeniusSeoClient $client) {}

    public function handle(Request $request, Closure $next)
    {
        return $next($request);
    }

    public function terminate(Request $request, $response): void
    {
        $ua = (string) $request->userAgent();
        if ($ua !== '' && preg_match(self::BOT_PATTERN, $ua)) {
            $status = method_exists($response, 'getStatusCode') ? $response->getStatusCode() : 200;
            $this->client->trackBotHit($ua, '/' . ltrim($request->path(), '/'), $status);
        }
    }
}
`
  );

  root.file(
    'src/GeniusSeoServiceProvider.php',
    `<?php

namespace GenuisBox\\GeniusSeo;

use Illuminate\\Support\\ServiceProvider;

class GeniusSeoServiceProvider extends ServiceProvider
{
    public function register(): void
    {
        $this->mergeConfigFrom(__DIR__ . '/../config/genius-seo.php', 'genius-seo');
        $this->app->singleton(GeniusSeoClient::class, function ($app) {
            $cfg = $app['config']->get('genius-seo', []);
            return new GeniusSeoClient(
                (string) ($cfg['base_url'] ?? '${safeAppUrl}'),
                (string) ($cfg['site_key'] ?? '${safeKey}'),
                (string) ($cfg['bridge_key_id'] ?? 'geniis-prod-v1'),
                (string) ($cfg['bridge_secret'] ?? ''),
                (int) ($cfg['timeout_seconds'] ?? 5),
            );
        });
    }

    public function boot(): void
    {
        $this->publishes([
            __DIR__ . '/../config/genius-seo.php' => config_path('genius-seo.php'),
        ], 'genius-seo-config');
    }
}
`
  );

  root.file(
    'README.md',
    `# GENIUS SEO Laravel / Composer SDK V1.0

1. Ajoutez le package dans votre projet Laravel et publiez \`config/genius-seo.php\`.
2. Configurez \`GENUIS_SEO_URL=${safeAppUrl}\` et \`GENUIS_SEO_SITE_KEY=${safeKey || 'gs_...'}\` (ainsi que \`GENUIS_BRIDGE_SECRET\` si vous utilisez le Bridge V1 HMAC) dans votre \`.env\`. Les alias \`GENIUS_*\` sont également reconnus.
3. Ajoutez \`app(GeniusSeoClient::class)->trackerScriptTag()\` dans votre layout Blade (\`<head>\`).
4. Enregistrez \`\\GenuisBox\\GeniusSeo\\Http\\Middleware\\TrackAiBots::class\` (middleware *terminable* non bloquant) pour remonter les passages GPTBot, ClaudeBot, PerplexityBot, Googlebot et Bingbot vers \`/v1/collect/bot\`.
`
  );

  return zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
}
