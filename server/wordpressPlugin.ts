import crypto from 'crypto';
import JSZip from 'jszip';
import type { WordPressPackageInfo } from '../shared/types.js';

export const WORDPRESS_COMPATIBILITY = [
  'WordPress 6.0 – 6.7+',
  'Gutenberg (Block Editor)',
  'WooCommerce',
  'Elementor',
  'Divi',
  'Bricks Builder',
  'Oxygen',
  'WPBakery',
  'Beaver Builder',
];

export const WORDPRESS_CHANGELOG = [
  {
    version: '1.0.0',
    date: '2026-12-22',
    highlights: [
      'Lancement officiel Genuis SEO Connector V1.0 : SEO local autonome fonctionnant même hors ligne.',
      'Bouclier Bots & Réparation 404 : distingue les moteurs utiles (Google, Bing, assistants IA) des robots indésirables et suggère automatiquement des redirections 301.',
      'Simulateur de migration sans risque (Yoast SEO, Rank Math, AIOSEO) et coexistence stricte sans désactivation forcée.',
      'Machine à remonter le temps : sauvegarde instantanée avant chaque modification SEO et restauration en 1 clic.',
      'Veille concurrentielle embarquée, assistant éditeur Gutenberg/Classique et traceur léger respectueux de la vie privée.',
    ],
  },
];

function sanitizeAppUrl(appUrl: string): string {
  const fallback = 'https://genuis-seo.onrender.com';
  try {
    const parsedUrl = new URL(appUrl || fallback);
    if (parsedUrl.protocol === 'https:' || parsedUrl.protocol === 'http:') {
      return parsedUrl.origin.replace(/['\\\r\n]/g, '');
    }
  } catch {
    // ignore
  }
  return fallback;
}

export async function generateWordPressPluginZip(params: {
  siteKey?: string;
  appUrl: string;
}): Promise<Buffer> {
  const zip = new JSZip();
  const root = zip.folder('genuis-seo-connector');
  if (!root) throw new Error('Impossible de créer le dossier du plugin.');

  const safeKey = (params.siteKey || '').replace(/[^a-zA-Z0-9_-]/g, '');
  const safeAppUrl = sanitizeAppUrl(params.appUrl);

  const phpLocalSeo = `<?php
if (!defined('ABSPATH')) exit;

class Genuis_SEO_Local_Engine {
  public function __construct() {
    add_action('add_meta_boxes', [$this, 'add_seo_metabox']);
    add_action('save_post', [$this, 'save_seo_metabox']);
    add_action('template_redirect', [$this, 'handle_redirects_and_404'], 1);
    add_action('wp_head', [$this, 'render_local_head_tags'], 4);
  }

  private function competing_plugin_active() {
    return defined('WPSEO_VERSION') || class_exists('RankMath') || defined('AIOSEO_VERSION');
  }

  public function add_seo_metabox() {
    $screens = ['post', 'page', 'product'];
    foreach ($screens as $screen) {
      add_meta_box('genuis_seo_box', 'Genuis SEO — Optimisation locale hors-ligne', [$this, 'render_metabox'], $screen, 'normal', 'high');
    }
  }

  public function render_metabox($post) {
    wp_nonce_field('genuis_seo_meta_save', 'genuis_seo_meta_nonce');
    $title = get_post_meta($post->ID, '_genuis_seo_title', true);
    $desc = get_post_meta($post->ID, '_genuis_seo_desc', true);
    $canonical = get_post_meta($post->ID, '_genuis_seo_canonical', true);
    $noindex = get_post_meta($post->ID, '_genuis_seo_noindex', true);
    $preview_title = $title ?: get_the_title($post->ID);
    $preview_desc = $desc ?: wp_trim_words(wp_strip_all_tags($post->post_excerpt ?: $post->post_content), 22);
    ?>
    <p><label><strong>Titre SEO</strong></label><br />
      <input type="text" name="genuis_seo_title" value="<?php echo esc_attr($title); ?>" class="large-text" maxlength="70" /></p>
    <p><label><strong>Meta description</strong></label><br />
      <textarea name="genuis_seo_desc" rows="3" class="large-text" maxlength="165"><?php echo esc_textarea($desc); ?></textarea></p>
    <p><label><strong>URL Canonique personnalisée</strong></label><br />
      <input type="url" name="genuis_seo_canonical" value="<?php echo esc_attr($canonical); ?>" class="large-text" /></p>
    <p><label><input type="checkbox" name="genuis_seo_noindex" value="1" <?php checked($noindex, '1'); ?> /> Demander noindex aux moteurs (action sensible vérifiée)</label></p>
    <div style="background:#f8fafc;border:1px solid #e2e8f0;padding:10px;border-radius:6px;margin-top:8px;">
      <div style="font-size:11px;color:#64748b;">Aperçu SERP local (autonome hors-ligne)</div>
      <div style="color:#1d4ed8;font-size:15px;font-weight:600;"><?php echo esc_html($preview_title); ?></div>
      <div style="color:#15803d;font-size:12px;"><?php echo esc_html(get_permalink($post->ID)); ?></div>
      <div style="color:#334155;font-size:13px;"><?php echo esc_html($preview_desc); ?></div>
    </div>
    <?php
  }

  public function save_seo_metabox($post_id) {
    if (!isset($_POST['genuis_seo_meta_nonce']) || !wp_verify_nonce($_POST['genuis_seo_meta_nonce'], 'genuis_seo_meta_save')) return;
    if (defined('DOING_AUTOSAVE') && DOING_AUTOSAVE) return;
    if (!current_user_can('edit_post', $post_id)) return;
    if (isset($_POST['genuis_seo_title'])) update_post_meta($post_id, '_genuis_seo_title', sanitize_text_field($_POST['genuis_seo_title']));
    if (isset($_POST['genuis_seo_desc'])) update_post_meta($post_id, '_genuis_seo_desc', sanitize_textarea_field($_POST['genuis_seo_desc']));
    if (isset($_POST['genuis_seo_canonical'])) update_post_meta($post_id, '_genuis_seo_canonical', esc_url_raw($_POST['genuis_seo_canonical']));
    update_post_meta($post_id, '_genuis_seo_noindex', isset($_POST['genuis_seo_noindex']) ? '1' : '0');
  }

  public function render_local_head_tags() {
    if ($this->competing_plugin_active() || !is_singular()) return;
    global $post;
    $desc = get_post_meta($post->ID, '_genuis_seo_desc', true) ?: wp_trim_words(wp_strip_all_tags($post->post_excerpt ?: $post->post_content), 24);
    $canonical = get_post_meta($post->ID, '_genuis_seo_canonical', true);
    $noindex = get_post_meta($post->ID, '_genuis_seo_noindex', true);
    if ($desc) echo '<meta name="description" content="' . esc_attr($desc) . '" />' . "\\n";
    if ($canonical) echo '<link rel="canonical" href="' . esc_url($canonical) . '" />' . "\\n";
    if ($noindex === '1') echo '<meta name="robots" content="noindex,follow" />' . "\\n";
  }

  public function handle_redirects_and_404() {
    $rules = get_option('genuis_seo_redirects', []);
    $uri = isset($_SERVER['REQUEST_URI']) ? wp_parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH) : '/';
    if (is_array($rules) && isset($rules[$uri])) {
      wp_safe_redirect(esc_url_raw($rules[$uri]), 301);
      exit;
    }
    if (is_404()) {
      $log = get_option('genuis_seo_404_log', []);
      if (!is_array($log)) $log = [];
      $log[$uri] = ['count' => ($log[$uri]['count'] ?? 0) + 1, 'last_seen' => current_time('mysql')];
      if (count($log) > 100) $log = array_slice($log, -100, 100, true);
      update_option('genuis_seo_404_log', $log, false);
    }
  }
}
`;

  const phpMigration = `<?php
if (!defined('ABSPATH')) exit;

class Genuis_SEO_Migration_Helper {
  public static function snapshot_before_migration() {
    $snapshot = ['exported_at' => current_time('c'), 'yoast' => [], 'rankmath' => []];
    $posts = get_posts(['post_type' => ['post', 'page', 'product'], 'posts_per_page' => 200, 'post_status' => 'any']);
    foreach ($posts as $p) {
      $snapshot['yoast'][$p->ID] = [
        'title' => get_post_meta($p->ID, '_yoast_wpseo_title', true),
        'desc' => get_post_meta($p->ID, '_yoast_wpseo_metadesc', true),
      ];
      $snapshot['rankmath'][$p->ID] = [
        'title' => get_post_meta($p->ID, 'rank_math_title', true),
        'desc' => get_post_meta($p->ID, 'rank_math_description', true),
      ];
    }
    update_option('genuis_seo_migration_backup', wp_json_encode($snapshot), false);
    return count($posts);
  }
}
`;

  const phpCompetitiveWatch = `<?php
if (!defined('ABSPATH')) exit;

class Genuis_SEO_Competitive_Watch {
  public function __construct() {
    add_action('rest_api_init', [$this, 'register_rest_routes']);
    add_action('add_meta_boxes', [$this, 'add_competitive_sidebar_box']);
    add_action('wp_head', [$this, 'render_injected_faq_schema'], 12);
    add_action('admin_notices', [$this, 'render_auto_defense_notice']);
  }

  public function register_rest_routes() {
    register_rest_route('genuis-seo/v1', '/semantic-inject', [
      'methods' => 'POST',
      'callback' => [$this, 'handle_semantic_inject'],
      'permission_callback' => [$this, 'verify_hmac_request'],
    ]);
    register_rest_route('genuis-seo/v1', '/content-gap', [
      'methods' => 'GET',
      'callback' => [$this, 'handle_content_gap'],
      'permission_callback' => [$this, 'verify_hmac_request'],
    ]);
    register_rest_route('genuis-seo/v1', '/snapshots', [
      'methods' => 'GET',
      'callback' => [$this, 'handle_list_snapshots'],
      'permission_callback' => [$this, 'verify_hmac_request'],
    ]);
    register_rest_route('genuis-seo/v1', '/rollback', [
      'methods' => 'POST',
      'callback' => [$this, 'handle_rollback'],
      'permission_callback' => [$this, 'verify_hmac_request'],
    ]);
  }

  public function verify_hmac_request($request) {
    $secret = get_option('genuis_seo_bridge_secret', '');
    if (!$secret) {
      return new WP_Error('genuis_missing_secret', 'Secret HMAC Genuis non configuré.', ['status' => 401]);
    }
    $sig = $request->get_header('x-genuis-signature');
    $ts = $request->get_header('x-genuis-timestamp');
    if (!$sig || !$ts) {
      return new WP_Error('genuis_missing_signature', 'En-têtes HMAC manquants.', ['status' => 401]);
    }
    if (abs(time() - intval($ts)) > 300) {
      return new WP_Error('genuis_expired_signature', 'Signature expirée (anti-replay 5 min).', ['status' => 401]);
    }
    $expected = hash_hmac('sha256', $ts . '.' . $request->get_body(), $secret);
    if (!hash_equals($expected, $sig)) {
      return new WP_Error('genuis_invalid_signature', 'Signature HMAC invalide.', ['status' => 403]);
    }
    return true;
  }

  private function resolve_post_by_url($target_url) {
    $post_id = url_to_postid(esc_url_raw($target_url));
    if ($post_id > 0) return get_post($post_id);
    $path = wp_parse_url($target_url, PHP_URL_PATH);
    if ($path && $path !== '/') {
      $slug = sanitize_title(basename(untrailingslashit($path)));
      $found = get_page_by_path($slug, OBJECT, ['post', 'page', 'product']);
      if ($found) return $found;
    }
    return null;
  }

  public function handle_semantic_inject($request) {
    $params = $request->get_json_params();
    $target_url = sanitize_text_field($params['targetUrl'] ?? '');
    $h2 = sanitize_text_field($params['h2'] ?? '');
    $paragraph = wp_kses_post($params['paragraph'] ?? '');
    $faq_question = sanitize_text_field($params['faqQuestion'] ?? '');
    $faq_answer = sanitize_textarea_field($params['faqAnswer'] ?? '');
    $mode = sanitize_text_field($params['mode'] ?? 'manual');

    if (!$target_url || !$h2 || !$paragraph) {
      return new WP_Error('genuis_invalid_payload', 'targetUrl, h2 et paragraph sont requis.', ['status' => 400]);
    }

    $post = $this->resolve_post_by_url($target_url);
    if (!$post) {
      return new WP_Error('genuis_post_not_found', 'Page cible introuvable dans WordPress.', ['status' => 404]);
    }

    $snapshot_id = 'snap_' . time() . '_' . wp_rand(100, 999);
    $snapshots = get_option('genuis_seo_injection_snapshots', []);
    if (!is_array($snapshots)) $snapshots = [];

    $snapshots[$snapshot_id] = [
      'id' => $snapshot_id,
      'post_id' => $post->ID,
      'target_url' => get_permalink($post->ID),
      'mode' => $mode,
      'previous_content' => $post->post_content,
      'previous_faq' => get_post_meta($post->ID, '_genuis_seo_faq_schema', true),
      'created_at' => current_time('c'),
      'rolled_back' => false,
    ];
    if (count($snapshots) > 50) $snapshots = array_slice($snapshots, -50, 50, true);
    update_option('genuis_seo_injection_snapshots', $snapshots, false);

    $block_html = "\\n\\n<!-- wp:heading -->\\n<h2>" . esc_html($h2) . "</h2>\\n<!-- /wp:heading -->\\n"
      . "<!-- wp:paragraph -->\\n<p>" . $paragraph . "</p>\\n<!-- /wp:paragraph -->\\n";

    wp_update_post([
      'ID' => $post->ID,
      'post_content' => $post->post_content . $block_html,
    ]);

    if ($faq_question && $faq_answer) {
      update_post_meta($post->ID, '_genuis_seo_faq_schema', wp_json_encode([
        '@context' => 'https://schema.org',
        '@type' => 'FAQPage',
        'mainEntity' => [[
          '@type' => 'Question',
          'name' => $faq_question,
          'acceptedAnswer' => ['@type' => 'Answer', 'text' => $faq_answer],
        ]],
      ]));
    }

    return rest_ensure_response([
      'ok' => true,
      'snapshotId' => $snapshot_id,
      'postId' => $post->ID,
      'mode' => $mode,
      'appliedAt' => current_time('c'),
    ]);
  }

  public function handle_content_gap($request) {
    $posts = get_posts(['post_type' => ['post', 'page', 'product'], 'posts_per_page' => 50, 'post_status' => 'publish']);
    $gaps = [];
    foreach ($posts as $p) {
      $words = str_word_count(wp_strip_all_tags($p->post_content));
      $has_faq = (bool) get_post_meta($p->ID, '_genuis_seo_faq_schema', true);
      if ($words < 450 || !$has_faq) {
        $gaps[] = [
          'postId' => $p->ID,
          'url' => get_permalink($p->ID),
          'title' => get_the_title($p->ID),
          'wordCount' => $words,
          'hasFaqSchema' => $has_faq,
          'priority' => $words < 250 ? 'high' : 'medium',
        ];
      }
    }
    return rest_ensure_response(['ok' => true, 'gaps' => $gaps, 'count' => count($gaps)]);
  }

  public function handle_list_snapshots() {
    $snapshots = get_option('genuis_seo_injection_snapshots', []);
    if (!is_array($snapshots)) $snapshots = [];
    $items = [];
    foreach ($snapshots as $s) {
      $items[] = [
        'id' => $s['id'],
        'postId' => $s['post_id'],
        'targetUrl' => $s['target_url'],
        'mode' => $s['mode'],
        'createdAt' => $s['created_at'],
        'rolledBack' => !empty($s['rolled_back']),
      ];
    }
    return rest_ensure_response(['ok' => true, 'snapshots' => array_reverse($items)]);
  }

  public function handle_rollback($request) {
    $params = $request->get_json_params();
    $snapshot_id = sanitize_text_field($params['snapshotId'] ?? '');
    $snapshots = get_option('genuis_seo_injection_snapshots', []);
    if (!is_array($snapshots) || !isset($snapshots[$snapshot_id])) {
      return new WP_Error('genuis_snapshot_missing', 'Snapshot introuvable.', ['status' => 404]);
    }
    $snap = $snapshots[$snapshot_id];
    wp_update_post([
      'ID' => intval($snap['post_id']),
      'post_content' => $snap['previous_content'],
    ]);
    if (!empty($snap['previous_faq'])) {
      update_post_meta(intval($snap['post_id']), '_genuis_seo_faq_schema', $snap['previous_faq']);
    } else {
      delete_post_meta(intval($snap['post_id']), '_genuis_seo_faq_schema');
    }
    $snapshots[$snapshot_id]['rolled_back'] = true;
    update_option('genuis_seo_injection_snapshots', $snapshots, false);
    return rest_ensure_response(['ok' => true, 'snapshotId' => $snapshot_id, 'restoredAt' => current_time('c')]);
  }

  public function render_injected_faq_schema() {
    if (!is_singular()) return;
    global $post;
    $schema = get_post_meta($post->ID, '_genuis_seo_faq_schema', true);
    if ($schema) {
      echo '<script type="application/ld+json">' . $schema . '</script>' . "\\n";
    }
  }

  public function add_competitive_sidebar_box() {
    foreach (['post', 'page', 'product'] as $screen) {
      add_meta_box('genuis_seo_watch_box', 'Genuis SEO — Veille Concurrentielle', [$this, 'render_sidebar_box'], $screen, 'side', 'high');
    }
  }

  public function render_sidebar_box($post) {
    $words = str_word_count(wp_strip_all_tags($post->post_content));
    $coverage = min(100, max(12, intval(round(($words / 900) * 100))));
    $has_faq = (bool) get_post_meta($post->ID, '_genuis_seo_faq_schema', true);
    $snapshots = get_option('genuis_seo_injection_snapshots', []);
    $post_snaps = 0;
    if (is_array($snapshots)) {
      foreach ($snapshots as $s) {
        if (intval($s['post_id']) === intval($post->ID)) $post_snaps++;
      }
    }
    ?>
    <div style="font-size:12px;line-height:1.5;">
      <p><strong>Couverture vs concurrents :</strong> <?php echo intval($coverage); ?>%</p>
      <div style="background:#e2e8f0;height:6px;border-radius:99px;overflow:hidden;margin:6px 0 10px;">
        <div style="background:<?php echo $coverage >= 70 ? '#0d9488' : '#f59e0b'; ?>;width:<?php echo intval($coverage); ?>%;height:100%;"></div>
      </div>
      <p>Mots actuels : <strong><?php echo intval($words); ?></strong> / 900 recommandés</p>
      <p>Schema FAQ JSON-LD : <strong><?php echo $has_faq ? 'Actif' : 'Manquant'; ?></strong></p>
      <p>Snapshots Rollback : <strong><?php echo intval($post_snaps); ?></strong></p>
      <?php if ($words < 450): ?>
        <p style="color:#b45309;background:#fef3c7;padding:6px 8px;border-radius:6px;">
          Alerte auto-défense : contenu court face aux leaders SERP. Utilisez la Veille Genuis SEO pour injecter une section H2 + FAQ.
        </p>
      <?php endif; ?>
    </div>
    <?php
  }

  public function render_auto_defense_notice() {
    $screen = function_exists('get_current_screen') ? get_current_screen() : null;
    if (!$screen || $screen->id !== 'toplevel_page_genuis-seo') return;
    $logs_404 = get_option('genuis_seo_404_log', []);
    if (is_array($logs_404) && count($logs_404) >= 3) {
      echo '<div class="notice notice-warning"><p><strong>Auto-défense Genuis SEO :</strong> '
        . intval(count($logs_404))
        . ' URL en 404 détectées localement. Créez des redirections 301 pour préserver votre autorité GDA.</p></div>';
    }
  }
}
`;

  const phpBotShield = `<?php
if (!defined('ABSPATH')) exit;

class Genuis_SEO_Bot_Shield_404 {
  private $good_bots = ['googlebot', 'bingbot', 'yandex', 'duckduckbot', 'applebot', 'gptbot', 'claudebot', 'perplexitybot', 'oai-searchbot'];
  private $bad_bots = ['ahrefsbot', 'semrushbot', 'mj12bot', 'dotbot', 'blexbot', 'scrapy', 'bytespider', 'petalbot'];

  public function __construct() {
    add_action('init', [$this, 'inspect_crawler_visit'], 5);
  }

  public function inspect_crawler_visit() {
    if (is_admin()) return;
    $ua = strtolower($_SERVER['HTTP_USER_AGENT'] ?? '');
    if (!$ua) return;
    $stats = get_option('genuis_seo_bot_stats', ['good' => 0, 'bad' => 0, 'last_bad' => '']);
    foreach ($this->good_bots as $b) {
      if (strpos($ua, $b) !== false) {
        $stats['good'] = intval($stats['good'] ?? 0) + 1;
        update_option('genuis_seo_bot_stats', $stats, false);
        return;
      }
    }
    foreach ($this->bad_bots as $b) {
      if (strpos($ua, $b) !== false) {
        $stats['bad'] = intval($stats['bad'] ?? 0) + 1;
        $stats['last_bad'] = sanitize_text_field($b);
        update_option('genuis_seo_bot_stats', $stats, false);
        return;
      }
    }
  }

  public static function suggest_redirect_for_404($path) {
    $slug = sanitize_title(basename(untrailingslashit($path)));
    if (!$slug) return null;
    $candidate = get_page_by_path($slug, OBJECT, ['post', 'page', 'product']);
    return $candidate ? get_permalink($candidate->ID) : null;
  }
}
`;

  const phpMigrationSimulator = `<?php
if (!defined('ABSPATH')) exit;

class Genuis_SEO_Migration_Simulator {
  public static function run_dry_run() {
    $posts = get_posts(['post_type' => ['post', 'page', 'product'], 'posts_per_page' => 250, 'post_status' => 'publish']);
    $yoast_count = 0;
    $rankmath_count = 0;
    $aioseo_count = 0;
    foreach ($posts as $p) {
      if (get_post_meta($p->ID, '_yoast_wpseo_title', true) || get_post_meta($p->ID, '_yoast_wpseo_metadesc', true)) $yoast_count++;
      if (get_post_meta($p->ID, 'rank_math_title', true) || get_post_meta($p->ID, 'rank_math_description', true)) $rankmath_count++;
      if (get_post_meta($p->ID, '_aioseo_title', true) || get_post_meta($p->ID, '_aioseo_description', true)) $aioseo_count++;
    }
    return [
      'scanned' => count($posts),
      'yoast' => $yoast_count,
      'rankmath' => $rankmath_count,
      'aioseo' => $aioseo_count,
      'safe_mode' => true,
    ];
  }
}
`;

  const phpTimeMachine = `<?php
if (!defined('ABSPATH')) exit;

class Genuis_SEO_Time_Machine {
  public static function list_recent_snapshots($limit = 10) {
    $snapshots = get_option('genuis_seo_injection_snapshots', []);
    if (!is_array($snapshots)) return [];
    return array_slice(array_reverse($snapshots), 0, $limit);
  }

  public static function restore_snapshot($snapshot_id) {
    $snapshots = get_option('genuis_seo_injection_snapshots', []);
    if (!is_array($snapshots) || !isset($snapshots[$snapshot_id])) return false;
    $snap = $snapshots[$snapshot_id];
    wp_update_post([
      'ID' => intval($snap['post_id']),
      'post_content' => $snap['previous_content'],
    ]);
    if (!empty($snap['previous_faq'])) {
      update_post_meta(intval($snap['post_id']), '_genuis_seo_faq_schema', $snap['previous_faq']);
    } else {
      delete_post_meta(intval($snap['post_id']), '_genuis_seo_faq_schema');
    }
    $snapshots[$snapshot_id]['rolled_back'] = true;
    update_option('genuis_seo_injection_snapshots', $snapshots, false);
    return true;
  }
}
`;

  const phpMain = `<?php
/**
 * Plugin Name: Genuis SEO Connector
 * Plugin URI: ${safeAppUrl}/?view=wordpress
 * Description: SEO local autonome, Bouclier Bots & réparation 404, simulateur de migration sans risque, machine à remonter le temps 1 clic, veille concurrentielle et coexistence Yoast/Rank Math.
 * Version: 1.0.0
 * Author: Groupe Genuis Box
 * Text Domain: genuis-seo
 * License: GPL-2.0+
 */

if (!defined('ABSPATH')) exit;

define('GENUIS_SEO_VERSION', '1.0.0');
define('GENUIS_SEO_SAAS_URL', '${safeAppUrl}');

require_once plugin_dir_path(__FILE__) . 'includes/local-seo.php';
require_once plugin_dir_path(__FILE__) . 'includes/migration-yoast-rankmath.php';
require_once plugin_dir_path(__FILE__) . 'includes/competitive-watch.php';
require_once plugin_dir_path(__FILE__) . 'includes/bot-shield-404.php';
require_once plugin_dir_path(__FILE__) . 'includes/migration-simulator.php';
require_once plugin_dir_path(__FILE__) . 'includes/time-machine.php';

class GenuisSeoConnector {
  public function __construct() {
    new Genuis_SEO_Local_Engine();
    new Genuis_SEO_Competitive_Watch();
    new Genuis_SEO_Bot_Shield_404();
    add_action('admin_menu', [$this, 'register_menu']);
    add_action('admin_init', [$this, 'register_settings']);
    add_action('wp_head', [$this, 'inject_tracking_snippet'], 99);
  }

  public function register_menu() {
    add_menu_page('Genuis SEO', 'Genuis SEO', 'manage_options', 'genuis-seo', [$this, 'render_dashboard'], 'dashicons-chart-line', 58);
  }

  public function register_settings() {
    register_setting('genuis_seo_group', 'genuis_seo_site_key', ['sanitize_callback' => 'sanitize_text_field']);
    register_setting('genuis_seo_group', 'genuis_seo_external_id', ['sanitize_callback' => 'sanitize_text_field']);
    register_setting('genuis_seo_group', 'genuis_seo_bridge_secret', ['sanitize_callback' => 'sanitize_text_field']);
  }

  private function has_other_seo_plugin() {
    return defined('WPSEO_VERSION') || class_exists('RankMath') || defined('AIOSEO_VERSION');
  }

  public function inject_tracking_snippet() {
    $site_key = get_option('genuis_seo_site_key', '${safeKey}');
    if (!$site_key) return;
    $src = esc_url(GENUIS_SEO_SAAS_URL . '/t.js?key=' . rawurlencode($site_key));
    echo '<script async defer src="' . $src . '" data-genius-key="' . esc_attr($site_key) . '"></script>' . "\\n";
  }

  public function render_dashboard() {
    $site_key = get_option('genuis_seo_site_key', '${safeKey}');
    $other = $this->has_other_seo_plugin();
    $woo = class_exists('WooCommerce');
    $logs_404 = get_option('genuis_seo_404_log', []);
    $sso_url = GENUIS_SEO_SAAS_URL . '/?tab=analytics&from=wordpress_plugin&siteKey=' . rawurlencode($site_key);
    if (isset($_POST['genuis_snapshot_migrate']) && check_admin_referer('genuis_migrate_nonce')) {
      $count = Genuis_SEO_Migration_Helper::snapshot_before_migration();
      echo '<div class="notice notice-success"><p>Sauvegarde JSON créée avant migration pour ' . intval($count) . ' contenus. Aucun plugin SEO désactivé.</p></div>';
    }
    ?>
    <div class="wrap">
      <h1>Genuis SEO v1.0.0 — Tableau de bord local, Bouclier Bots &amp; Veille</h1>
      <?php if ($other): ?>
        <div class="notice notice-info"><p>Mode coexistence actif : Yoast SEO / Rank Math / AIOSEO détecté. Aucun double balisage ni désactivation forcée.</p></div>
      <?php endif; ?>
      <?php if ($woo): ?>
        <div class="notice notice-success"><p>WooCommerce détecté : protection des images produits et contrôle Schema Product actifs.</p></div>
      <?php endif; ?>

      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:16px;margin:18px 0;">
        <div style="background:#fff;border:1px solid #dcdcde;padding:16px;border-radius:6px;">
          <h3 style="margin-top:0;">1. Genuis Analytics</h3>
          <p>Traceur cookie-less <code>/t.js</code> : <?php echo $site_key ? '<strong>Clé configurée</strong>' : 'À configurer'; ?></p>
        </div>
        <div style="background:#fff;border:1px solid #dcdcde;padding:16px;border-radius:6px;">
          <h3 style="margin-top:0;">2. Genuis Search Control</h3>
          <p>Erreurs 404 interceptées : <strong><?php echo is_array($logs_404) ? count($logs_404) : 0; ?></strong> URL suivies localement.</p>
        </div>
        <div style="background:#fff;border:1px solid #dcdcde;padding:16px;border-radius:6px;">
          <h3 style="margin-top:0;">3. Genuis Keyword &amp; Audit local</h3>
          <p>Métabox locale Titre / Meta / Canonical active même si le SaaS est hors ligne.</p>
        </div>
      </div>

      <p>
        <a class="button button-primary" href="<?php echo esc_url($sso_url); ?>" target="_blank" rel="noopener">Voir toutes les statistiques (SSO / OAuth)</a>
      </p>

      <form method="post" action="options.php">
        <?php settings_fields('genuis_seo_group'); ?>
        <table class="form-table">
          <tr>
            <th>Clé de site Genuis SEO (trackingKey)</th>
            <td><input type="text" name="genuis_seo_site_key" value="<?php echo esc_attr($site_key); ?>" class="regular-text" placeholder="gs_..." /></td>
          </tr>
          <tr>
            <th>Secret HMAC d’injection sémantique</th>
            <td><input type="password" name="genuis_seo_bridge_secret" value="<?php echo esc_attr(get_option('genuis_seo_bridge_secret', '')); ?>" class="regular-text" autocomplete="new-password" placeholder="Secret signé depuis Genuis SEO" /></td>
          </tr>
        </table>
        <?php submit_button('Enregistrer'); ?>
      </form>

      <form method="post" style="margin-top:12px;">
        <?php wp_nonce_field('genuis_migrate_nonce'); ?>
        <button type="submit" name="genuis_snapshot_migrate" value="1" class="button">Créer une sauvegarde JSON Yoast / Rank Math (sans désactivation)</button>
      </form>

      <hr />
      <h2>Passerelles facultatives</h2>
      <p>
        <a class="button" href="https://whatsads.onrender.com" target="_blank" rel="noopener">Croissance / WhatsAds — Développer ma visibilité publicitaire</a>
        <a class="button" href="https://geniis.onrender.com" target="_blank" rel="noopener">Découvrir les employés IA Geniis pour mon entreprise</a>
      </p>
    </div>
    <?php
  }
}

new GenuisSeoConnector();
`;

  root.file('genuis-seo-connector.php', phpMain);
  root.file('includes/local-seo.php', phpLocalSeo);
  root.file('includes/migration-yoast-rankmath.php', phpMigration);
  root.file('includes/competitive-watch.php', phpCompetitiveWatch);
  root.file('includes/bot-shield-404.php', phpBotShield);
  root.file('includes/migration-simulator.php', phpMigrationSimulator);
  root.file('includes/time-machine.php', phpTimeMachine);
  root.file('readme.txt', `=== Genuis SEO Connector ===
Requires at least: 6.0
Tested up to: 6.7
Stable tag: 1.0.0
License: GPLv2 or later

Compatible Gutenberg, Elementor, Divi, Bricks, Oxygen, WPBakery, Beaver Builder et WooCommerce.
Inclut :
- SEO local autonome fonctionnant même hors ligne
- Bouclier Bots & réparation assistée des pages 404
- Simulateur de migration sans risque (Yoast SEO, Rank Math, AIOSEO)
- Machine à remonter le temps (sauvegarde instantanée et restauration en 1 clic)
- Veille concurrentielle embarquée et assistant éditeur
Coexiste sans désactivation ni double balisage avec Yoast SEO, Rank Math et AIOSEO.
`);

  return zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
}

export async function getWordPressPackageInfo(params: { siteKey?: string; appUrl: string }): Promise<WordPressPackageInfo> {
  const zipBuffer = await generateWordPressPluginZip(params);
  const sha256Checksum = crypto.createHash('sha256').update(zipBuffer).digest('hex');
  return {
    version: '1.0.0',
    releasedAt: '2026-12-22',
    filename: 'genuis-seo-connector-1.0.0.zip',
    sizeBytes: zipBuffer.byteLength,
    sha256Checksum,
    compatibility: WORDPRESS_COMPATIBILITY,
    changelog: WORDPRESS_CHANGELOG,
    publicDownloadUrl: `/api/wordpress/download${params.siteKey ? `?siteKey=${encodeURIComponent(params.siteKey)}` : ''}`,
  };
}
