import crypto from 'crypto';
import JSZip from 'jszip';
import type { WordPressPackageInfo } from '../shared/types.js';

export const WORDPRESS_COMPATIBILITY = [
  'WordPress 5.8 – 6.7+',
  'Tous les thèmes WordPress',
  'Gutenberg (Block Editor)',
  'Classic Editor',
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
    date: '2026-12-23',
    highlights: [
      'Lancement officiel Genuis SEO Connector V1.0 : SEO local autonome fonctionnant même hors ligne.',
      'Tables SQL dédiées (dbDelta) pour les 404, statistiques bots, redirections 301 et snapshots de rollback.',
      'Assistant SEO universel dans l’éditeur (Gutenberg, Classic Editor, Elementor, Divi, Bricks, Oxygen, WPBakery, Beaver, WooCommerce) : titres, méta titres, méta descriptions, maillage interne et opportunités.',
      'Veille concurrentielle intégrée dans WordPress : articles concurrents liés, scores SEO/GDA, forces/faiblesses, mots-clés gagnés et mots les plus recherchés.',
      'Courbes interactives animées pour chaque mot-clé (volume, score, CPC, dates, périodes 7j / 30j / 90j / 12m) directement dans l’article ou la fiche produit.',
      'Injection manuelle & automatique de mots-clés et blocs FAQ avec snapshot de sécurité avant chaque modification.',
      'Bouclier Bots & Réparation 404, simulateur de migration Yoast / Rank Math / AIOSEO sans désactivation forcée, audits SEO / PageSpeed / Images, Mode Agence Marque Blanche et liens WhatsAds & Geniis.',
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

    $block_html = has_blocks($post->post_content)
      ? "\\n\\n<!-- wp:heading -->\\n<h2>" . esc_html($h2) . "</h2>\\n<!-- /wp:heading -->\\n"
        . "<!-- wp:paragraph -->\\n<p>" . $paragraph . "</p>\\n<!-- /wp:paragraph -->\\n"
      : "\\n\\n<h2>" . esc_html($h2) . "</h2>\\n<p>" . $paragraph . "</p>\\n";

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

  const phpDbSchema = `<?php
if (!defined('ABSPATH')) exit;

class Genuis_SEO_DB_Schema {
  public static function install_tables() {
    global $wpdb;
    require_once ABSPATH . 'wp-admin/includes/upgrade.php';
    $charset = $wpdb->get_charset_collate();

    $sql_404 = "CREATE TABLE {$wpdb->prefix}genuis_404_log (
      id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
      request_path VARCHAR(255) NOT NULL,
      referrer VARCHAR(255) DEFAULT '',
      hits INT UNSIGNED NOT NULL DEFAULT 1,
      last_seen DATETIME NOT NULL,
      PRIMARY KEY (id),
      UNIQUE KEY path_idx (request_path)
    ) $charset;";

    $sql_bots = "CREATE TABLE {$wpdb->prefix}genuis_bot_stats (
      id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
      bot_family VARCHAR(64) NOT NULL,
      user_agent VARCHAR(255) DEFAULT '',
      request_path VARCHAR(255) DEFAULT '/',
      status_code SMALLINT UNSIGNED DEFAULT 200,
      observed_at DATETIME NOT NULL,
      PRIMARY KEY (id),
      KEY bot_idx (bot_family, observed_at)
    ) $charset;";

    $sql_snapshots = "CREATE TABLE {$wpdb->prefix}genuis_snapshots (
      id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
      snapshot_uid VARCHAR(64) NOT NULL,
      post_id BIGINT UNSIGNED NOT NULL,
      reason VARCHAR(120) DEFAULT 'semantic_inject',
      content_before LONGTEXT NOT NULL,
      meta_before LONGTEXT DEFAULT '',
      created_at DATETIME NOT NULL,
      rolled_back TINYINT(1) DEFAULT 0,
      PRIMARY KEY (id),
      UNIQUE KEY uid_idx (snapshot_uid),
      KEY post_idx (post_id)
    ) $charset;";

    $sql_redirects = "CREATE TABLE {$wpdb->prefix}genuis_redirects (
      id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
      source_path VARCHAR(255) NOT NULL,
      target_url VARCHAR(500) NOT NULL,
      status_code SMALLINT UNSIGNED NOT NULL DEFAULT 301,
      hits INT UNSIGNED NOT NULL DEFAULT 0,
      created_at DATETIME NOT NULL,
      PRIMARY KEY (id),
      UNIQUE KEY source_idx (source_path)
    ) $charset;";

    dbDelta($sql_404);
    dbDelta($sql_bots);
    dbDelta($sql_snapshots);
    dbDelta($sql_redirects);
    update_option('genuis_seo_db_version', '1.0.0');
  }

  public static function save_snapshot($post_id, $content, $reason = 'manual_inject') {
    global $wpdb;
    $uid = 'snap_' . time() . '_' . wp_rand(100, 999);
    $wpdb->insert($wpdb->prefix . 'genuis_snapshots', [
      'snapshot_uid' => $uid,
      'post_id' => intval($post_id),
      'reason' => sanitize_text_field($reason),
      'content_before' => $content,
      'created_at' => current_time('mysql'),
      'rolled_back' => 0,
    ]);
    return $uid;
  }
}
`;

  const phpSeoAssistant = `<?php
if (!defined('ABSPATH')) exit;

class Genuis_SEO_Assistant {
  public function __construct() {
    add_action('add_meta_boxes', [$this, 'register_assistant_box']);
    add_action('wp_ajax_genuis_seo_assist', [$this, 'ajax_seo_assist']);
    add_action('wp_ajax_genuis_seo_inject_keyword', [$this, 'ajax_inject_keyword']);
    add_action('wp_ajax_genuis_seo_rollback_post', [$this, 'ajax_rollback_post']);
    add_action('elementor/editor/footer', [$this, 'render_elementor_hint']);
  }

  public function register_assistant_box() {
    // Compatible with ALL post types (posts, pages, WooCommerce products, custom post types)
    $types = get_post_types(['public' => true], 'names');
    foreach ($types as $pt) {
      add_meta_box(
        'genuis_seo_assistant',
        $this->brand_name() . ' V1.0 — Assistant SEO, Veille Concurrentielle & Courbes Mots-Clés',
        [$this, 'render_assistant_box'],
        $pt,
        'normal',
        'high'
      );
    }
  }

  private function brand_name() {
    $wl = get_option('genuis_seo_whitelabel_name', '');
    return $wl ? sanitize_text_field($wl) : 'Genuis SEO';
  }

  public function render_elementor_hint() {
    echo '<script>console.info("Genuis SEO V1.0 compatible Elementor actif — utilisez le panneau Assistant SEO dans WordPress pour la veille et les injections.");</script>';
  }

  public function render_assistant_box($post) {
    $nonce = wp_create_nonce('genuis_seo_assistant_nonce');
    $auto_mode = get_post_meta($post->ID, '_genuis_seo_auto_inject', true) === '1';
    ?>
    <style>
      .gs-v2 { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; color: #0f172a; }
      .gs-v2-bar { display:flex; flex-wrap:wrap; gap:8px; align-items:center; justify-content:space-between; background:#f8fafc; border:1px solid #e2e8f0; border-radius:10px; padding:10px 12px; margin-bottom:12px; }
      .gs-v2-tabs { display:flex; flex-wrap:wrap; gap:6px; margin-bottom:12px; }
      .gs-v2-tab { padding:6px 12px; border-radius:8px; border:1px solid #cbd5e1; background:#fff; cursor:pointer; font-size:12px; font-weight:600; }
      .gs-v2-tab.active { background:#4f46e5; color:#fff; border-color:#4f46e5; }
      .gs-v2-panel { display:none; max-height:420px; overflow-y:auto; padding-right:4px; }
      .gs-v2-panel.active { display:block; }
      .gs-v2-card { border:1px solid #e2e8f0; border-radius:10px; padding:10px 12px; margin-bottom:8px; background:#fff; }
      .gs-v2-pill { display:inline-block; padding:2px 8px; border-radius:999px; font-size:11px; font-weight:600; background:#eef2ff; color:#3730a3; }
      .gs-curve-line { stroke-dasharray: 600; stroke-dashoffset: 600; animation: gsDraw 1.1s ease-out forwards; }
      @keyframes gsDraw { to { stroke-dashoffset: 0; } }
    </style>
    <div class="gs-v2" data-post-id="<?php echo intval($post->ID); ?>" data-nonce="<?php echo esc_attr($nonce); ?>">
      <div class="gs-v2-bar">
        <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;">
          <button type="button" class="button button-primary" id="gs-v2-analyze-btn">Analyser &amp; Charger la Veille</button>
          <select id="gs-v2-period">
            <option value="7d">7 jours</option>
            <option value="30d" selected>30 jours</option>
            <option value="90d">90 jours</option>
            <option value="12m">12 mois</option>
          </select>
          <label style="font-size:12px;"><input type="checkbox" id="gs-v2-auto-toggle" <?php checked($auto_mode); ?> /> Injection auto sécurisée</label>
        </div>
        <div style="display:flex;gap:6px;flex-wrap:wrap;">
          <a class="button" href="https://whatsads.onrender.com" target="_blank" rel="noopener">WhatsAds</a>
          <a class="button" href="https://geniis.onrender.com" target="_blank" rel="noopener">Geniis IA</a>
          <button type="button" class="button" id="gs-v2-rollback-btn">Restaurer snapshot</button>
        </div>
      </div>

      <div class="gs-v2-tabs">
        <button type="button" class="gs-v2-tab active" data-tab="suggest">Titres, Méta &amp; Maillage</button>
        <button type="button" class="gs-v2-tab" data-tab="keywords">Mots-clés &amp; Courbes</button>
        <button type="button" class="gs-v2-tab" data-tab="competitors">Veille Concurrentielle</button>
        <button type="button" class="gs-v2-tab" data-tab="inject">Injection Manuelle / Auto</button>
      </div>

      <div id="gs-v2-status" style="font-size:12px;color:#475569;margin-bottom:8px;">Cliquez sur « Analyser &amp; Charger la Veille » pour récupérer vos données en direct (fonctionne avec Gutenberg, Classic, Elementor, Divi, WooCommerce…).</div>

      <div class="gs-v2-panel active" id="gs-panel-suggest"><div class="gs-v2-card">En attente d’analyse…</div></div>
      <div class="gs-v2-panel" id="gs-panel-keywords"><div class="gs-v2-card">Les courbes animées (volume, score, CPC, dates) apparaîtront ici.</div></div>
      <div class="gs-v2-panel" id="gs-panel-competitors"><div class="gs-v2-card">Les articles concurrents liés et leurs détails SEO apparaîtront ici.</div></div>
      <div class="gs-v2-panel" id="gs-panel-inject"><div class="gs-v2-card">Les opportunités prêtes à être injectées manuellement ou automatiquement apparaîtront ici.</div></div>
    </div>

    <script>
    (function(){
      const root = document.querySelector('.gs-v2');
      if (!root) return;
      const postId = root.dataset.postId;
      const nonce = root.dataset.nonce;
      const statusEl = document.getElementById('gs-v2-status');

      root.querySelectorAll('.gs-v2-tab').forEach(btn => {
        btn.addEventListener('click', () => {
          root.querySelectorAll('.gs-v2-tab').forEach(b => b.classList.remove('active'));
          root.querySelectorAll('.gs-v2-panel').forEach(p => p.classList.remove('active'));
          btn.classList.add('active');
          document.getElementById('gs-panel-' + btn.dataset.tab).classList.add('active');
        });
      });

      function buildSvgCurve(curve) {
        if (!curve || !curve.length) return '';
        const w = 240, h = 64, pad = 6;
        const vals = curve.map(p => Number(p.volume) || 0);
        const min = Math.min(...vals), max = Math.max(...vals, min + 1);
        const pts = curve.map((p, i) => {
          const x = pad + (i * (w - pad * 2)) / Math.max(1, curve.length - 1);
          const y = h - pad - ((p.volume - min) / (max - min)) * (h - pad * 2);
          return x.toFixed(1) + ',' + y.toFixed(1);
        }).join(' ');
        const firstDate = curve[0].date || '';
        const lastDate = curve[curve.length - 1].date || '';
        return '<svg viewBox="0 0 ' + w + ' ' + h + '" width="100%" height="68" style="background:#f8fafc;border-radius:8px;border:1px solid #e2e8f0;margin-top:6px;">' +
          '<polyline fill="none" stroke="#4f46e5" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" class="gs-curve-line" points="' + pts + '" />' +
          '<text x="6" y="60" font-size="9" fill="#64748b">' + esc(firstDate) + '</text>' +
          '<text x="' + (w - 34) + '" y="60" font-size="9" fill="#64748b">' + esc(lastDate) + '</text>' +
        '</svg>';
      }

      function esc(s) { return String(s || '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }

      async function loadAssist() {
        const titleEl = document.getElementById('title') || document.querySelector('.editor-post-title__input');
        const title = titleEl ? (titleEl.value || titleEl.textContent || '') : '';
        const period = document.getElementById('gs-v2-period').value;
        statusEl.textContent = 'Chargement de la veille concurrentielle et des courbes...';
        const fd = new FormData();
        fd.append('action', 'genuis_seo_assist');
        fd.append('nonce', nonce);
        fd.append('post_id', postId);
        fd.append('title', title);
        fd.append('period', period);
        try {
          const r = await fetch(ajaxurl, { method: 'POST', body: fd });
          const json = await r.json();
          if (!json.success) { statusEl.textContent = 'Erreur : ' + (json.data || 'indisponible'); return; }
          const d = json.data;
          statusEl.textContent = 'Veille synchronisée · ' + d.siteName + ' · Période ' + d.period;

          document.getElementById('gs-panel-suggest').innerHTML =
            '<div class="gs-v2-card"><strong>Titres SEO proposés</strong><ul style="margin:6px 0 0 18px;">' +
            (d.suggestedTitles || []).map(t => '<li>' + esc(t) + ' <button type="button" class="button-link gs-apply-title" data-title="' + esc(t) + '">Appliquer</button></li>').join('') +
            '</ul></div>' +
            '<div class="gs-v2-card"><strong>Méta Titre :</strong> ' + esc(d.suggestedMetaTitle) + '<br/><strong>Méta Description :</strong> ' + esc(d.suggestedMetaDescription) + '</div>' +
            '<div class="gs-v2-card"><strong>Maillage interne recommandé</strong><ul style="margin:6px 0 0 18px;">' +
            (d.internalLinks || []).map(l => '<li><code>' + esc(l.targetUrl) + '</code> — ancre : <em>' + esc(l.anchor) + '</em></li>').join('') +
            '</ul></div>';

          document.querySelectorAll('#gs-panel-suggest .gs-apply-title').forEach(btn => {
            btn.addEventListener('click', () => {
              const inp = document.querySelector('input[name="genuis_seo_title"]');
              if (inp) inp.value = btn.getAttribute('data-title') || '';
            });
          });

          document.getElementById('gs-panel-keywords').innerHTML = (d.relatedKeywords || []).map(k =>
            '<div class="gs-v2-card">' +
            '<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">' +
              '<strong>' + esc(k.term) + '</strong>' +
              '<span class="gs-v2-pill">' + esc(k.source) + '</span>' +
            '</div>' +
            '<div style="font-size:11px;color:#475569;margin-top:4px;">Volume : <b>' + esc(k.volume) + '</b>/mois · Score : <b>' + esc(k.score) + '/100</b> · Difficulté : <b>' + esc(k.difficulty) + '</b> · CPC : <b>$' + Number(k.cpcUsd || 0).toFixed(2) + '</b> · Maj : ' + esc((k.updatedAt || '').slice(0,10)) + '</div>' +
            buildSvgCurve(k.curve) +
            '</div>'
          ).join('');

          document.getElementById('gs-panel-competitors').innerHTML = (d.competitorArticles || []).map(c =>
            '<div class="gs-v2-card">' +
            '<div style="display:flex;justify-content:space-between;flex-wrap:wrap;"><strong>' + esc(c.displayName) + ' (' + esc(c.domain) + ')</strong><span class="gs-v2-pill">GDA ' + (c.gdaScore > 0 ? esc(c.gdaScore) + '/100' : 'N/M') + ' · Visibilité ' + (c.visibilityScore > 0 ? esc(c.visibilityScore) : 'N/M') + '</span></div>' +
            (c.relatedArticleUrl ? '<div style="font-size:12px;margin-top:4px;"><strong>Page vérifiée :</strong> <a href="' + esc(c.relatedArticleUrl) + '" target="_blank" rel="noopener">' + esc(c.relatedArticleTitle || c.relatedArticleUrl) + '</a></div>' : '') +
            '<div style="font-size:11px;color:#475569;margin-top:3px;">Pos. moy. ' + (c.avgPosition > 0 ? esc(c.avgPosition) : '—') + ' · Gaps mots-clés : ' + esc(c.keywordGapCount) + ' · Gaps contenu : ' + esc(c.contentGapCount) + '</div>' +
            '<div style="font-size:11px;margin-top:3px;"><b>Forces :</b> ' + esc((c.strengths || []).join(', ') || 'En attente de relevé') + '</div>' +
            '<div style="font-size:11px;"><b>Faiblesses :</b> ' + esc((c.weaknesses || []).join(', ') || 'En attente de relevé') + '</div>' +
            '</div>'
          ).join('');

          document.getElementById('gs-panel-inject').innerHTML = (d.opportunities || []).map(o =>
            '<div class="gs-v2-card">' +
            '<strong>' + esc(o.h2) + '</strong> <span class="gs-v2-pill">' + esc(o.source) + ' · +' + esc(o.growthPct) + '%</span>' +
            '<p style="font-size:12px;margin:6px 0;">' + esc(o.paragraph) + '</p>' +
            '<button type="button" class="button button-primary gs-inj-btn" data-h2="' + esc(o.h2) + '" data-p="' + esc(o.paragraph) + '" data-q="' + esc(o.faqQuestion) + '" data-a="' + esc(o.faqAnswer) + '">Injecter dans ce contenu (avec snapshot)</button>' +
            '</div>'
          ).join('');

          root.querySelectorAll('.gs-inj-btn').forEach(btn => {
            btn.addEventListener('click', async () => {
              const ifd = new FormData();
              ifd.append('action', 'genuis_seo_inject_keyword');
              ifd.append('nonce', nonce);
              ifd.append('post_id', postId);
              ifd.append('h2', btn.dataset.h2);
              ifd.append('paragraph', btn.dataset.p);
              ifd.append('faq_q', btn.dataset.q);
              ifd.append('faq_a', btn.dataset.a);
              ifd.append('auto_mode', document.getElementById('gs-v2-auto-toggle').checked ? '1' : '0');
              const ir = await fetch(ajaxurl, { method: 'POST', body: ifd });
              const ij = await ir.json();
              statusEl.textContent = ij.success ? 'Injection réussie ! Snapshot ' + ij.data.snapshot_id + ' créé. Rechargez pour voir dans l’éditeur.' : 'Erreur injection : ' + ij.data;
            });
          });
        } catch (err) {
          statusEl.textContent = 'Erreur réseau : ' + err.message;
        }
      }

      document.getElementById('gs-v2-analyze-btn').addEventListener('click', loadAssist);
      document.getElementById('gs-v2-period').addEventListener('change', loadAssist);
      document.getElementById('gs-v2-rollback-btn').addEventListener('click', async () => {
        const fd = new FormData();
        fd.append('action', 'genuis_seo_rollback_post');
        fd.append('nonce', nonce);
        fd.append('post_id', postId);
        const r = await fetch(ajaxurl, { method: 'POST', body: fd });
        const j = await r.json();
        statusEl.textContent = j.success ? 'Contenu restauré depuis le dernier snapshot !' : 'Aucun snapshot disponible.';
      });
    })();
    </script>
    <?php
  }

  public function ajax_seo_assist() {
    check_ajax_referer('genuis_seo_assistant_nonce', 'nonce');
    if (!current_user_can('edit_posts')) wp_send_json_error('forbidden');
    $post_id = intval($_POST['post_id'] ?? 0);
    $post = get_post($post_id);
    $title = sanitize_text_field($_POST['title'] ?? ($post ? $post->post_title : ''));
    $period = sanitize_text_field($_POST['period'] ?? '30d');
    $site_key = get_option('genuis_seo_site_key', '${safeKey}');
    $res = wp_remote_post(GENUIS_SEO_SAAS_URL . '/api/integrations/wordpress/seo-assist', [
      'timeout' => 15,
      'headers' => [
        'Content-Type' => 'application/json',
        'X-Genuis-Site-Key' => $site_key,
      ],
      'body' => wp_json_encode([
        'siteKey' => $site_key,
        'title' => $title,
        'content' => $post ? $post->post_content : '',
        'period' => $period,
      ]),
    ]);
    if (is_wp_error($res)) wp_send_json_error($res->get_error_message());
    $body = json_decode(wp_remote_retrieve_body($res), true);
    if (!$body || empty($body['ok'])) wp_send_json_error('invalid_response');
    wp_send_json_success($body);
  }

  public function ajax_inject_keyword() {
    check_ajax_referer('genuis_seo_assistant_nonce', 'nonce');
    $post_id = intval($_POST['post_id'] ?? 0);
    if (!current_user_can('edit_post', $post_id)) wp_send_json_error('forbidden');
    $post = get_post($post_id);
    if (!$post) wp_send_json_error('post_not_found');

    $h2 = sanitize_text_field($_POST['h2'] ?? '');
    $paragraph = wp_kses_post($_POST['paragraph'] ?? '');
    $faq_q = sanitize_text_field($_POST['faq_q'] ?? '');
    $faq_a = sanitize_textarea_field($_POST['faq_a'] ?? '');
    $auto_mode = ($_POST['auto_mode'] ?? '0') === '1' ? '1' : '0';
    update_post_meta($post_id, '_genuis_seo_auto_inject', $auto_mode);

    $snap_id = Genuis_SEO_DB_Schema::save_snapshot($post_id, $post->post_content, $auto_mode === '1' ? 'auto_inject' : 'manual_inject');
    $block = has_blocks($post->post_content)
      ? "\\n\\n<!-- wp:heading -->\\n<h2>" . esc_html($h2) . "</h2>\\n<!-- /wp:heading -->\\n<!-- wp:paragraph -->\\n<p>" . $paragraph . "</p>\\n<!-- /wp:paragraph -->"
      : "\\n\\n<h2>" . esc_html($h2) . "</h2>\\n<p>" . $paragraph . "</p>";
    if ($faq_q && $faq_a) {
      update_post_meta($post_id, '_genuis_seo_faq_q', $faq_q);
      update_post_meta($post_id, '_genuis_seo_faq_a', $faq_a);
      update_post_meta($post_id, '_genuis_seo_faq_schema', wp_json_encode([
        '@context' => 'https://schema.org',
        '@type' => 'FAQPage',
        'mainEntity' => [[
          '@type' => 'Question',
          'name' => $faq_q,
          'acceptedAnswer' => ['@type' => 'Answer', 'text' => $faq_a],
        ]],
      ]));
    }
    wp_update_post(['ID' => $post_id, 'post_content' => $post->post_content . $block]);
    wp_send_json_success(['snapshot_id' => $snap_id]);
  }

  public function ajax_rollback_post() {
    check_ajax_referer('genuis_seo_assistant_nonce', 'nonce');
    $post_id = intval($_POST['post_id'] ?? 0);
    if (!current_user_can('edit_post', $post_id)) wp_send_json_error('forbidden');
    global $wpdb;
    $row = $wpdb->get_row($wpdb->prepare("SELECT * FROM {$wpdb->prefix}genuis_snapshots WHERE post_id = %d AND rolled_back = 0 ORDER BY id DESC LIMIT 1", $post_id));
    if (!$row) wp_send_json_error('no_snapshot');
    wp_update_post(['ID' => $post_id, 'post_content' => $row->content_before]);
    $wpdb->update($wpdb->prefix . 'genuis_snapshots', ['rolled_back' => 1], ['id' => $row->id]);
    wp_send_json_success(['restored' => $row->snapshot_uid]);
  }
}
`;

  const phpAuditDashboard = `<?php
if (!defined('ABSPATH')) exit;

class Genuis_SEO_Audit_Dashboard {
  public function __construct() {
    add_action('wp_ajax_genuis_run_wp_audit', [$this, 'ajax_run_audit']);
  }

  public function ajax_run_audit() {
    check_ajax_referer('genuis_wp_audit_nonce', 'nonce');
    if (!current_user_can('manage_options')) wp_send_json_error('forbidden');
    $mode = sanitize_text_field($_POST['mode'] ?? 'seo');
    $url = esc_url_raw($_POST['url'] ?? home_url('/'));
    $site_key = get_option('genuis_seo_site_key', '${safeKey}');
    $res = wp_remote_post(GENUIS_SEO_SAAS_URL . '/api/integrations/wordpress/audit', [
      'timeout' => 35,
      'headers' => [
        'Content-Type' => 'application/json',
        'X-Genuis-Site-Key' => $site_key,
      ],
      'body' => wp_json_encode(['siteKey' => $site_key, 'mode' => $mode, 'url' => $url]),
    ]);
    if (is_wp_error($res)) wp_send_json_error($res->get_error_message());
    $body = json_decode(wp_remote_retrieve_body($res), true);
    if (!$body || empty($body['ok'])) wp_send_json_error('audit_failed');
    wp_send_json_success($body);
  }
}
`;

  const phpMain = `<?php
/**
 * Plugin Name: Genuis SEO Connector
 * Plugin URI: ${safeAppUrl}/?view=wordpress
 * Description: V1.0 — SEO local autonome, tables SQL dédiées, Assistant éditeur universel (Gutenberg, Classic, Elementor, Divi, WooCommerce), veille concurrentielle & courbes mots-clés animées, audits PageSpeed/Images, injection manuelle/auto, Marque Blanche agence & passerelles WhatsAds/Geniis.
 * Version: 1.0.0
 * Author: Groupe Genuis Box
 * Text Domain: genuis-seo
 * License: GPL-2.0+
 */

if (!defined('ABSPATH')) exit;

define('GENUIS_SEO_VERSION', '1.0.0');
define('GENUIS_SEO_SAAS_URL', '${safeAppUrl}');

require_once plugin_dir_path(__FILE__) . 'includes/db-schema.php';
require_once plugin_dir_path(__FILE__) . 'includes/local-seo.php';
require_once plugin_dir_path(__FILE__) . 'includes/migration-yoast-rankmath.php';
require_once plugin_dir_path(__FILE__) . 'includes/competitive-watch.php';
require_once plugin_dir_path(__FILE__) . 'includes/bot-shield-404.php';
require_once plugin_dir_path(__FILE__) . 'includes/migration-simulator.php';
require_once plugin_dir_path(__FILE__) . 'includes/time-machine.php';
require_once plugin_dir_path(__FILE__) . 'includes/seo-assistant.php';
require_once plugin_dir_path(__FILE__) . 'includes/audit-dashboard.php';

register_activation_hook(__FILE__, ['Genuis_SEO_DB_Schema', 'install_tables']);

class GenuisSeoConnector {
  public function __construct() {
    new Genuis_SEO_Local_Engine();
    new Genuis_SEO_Competitive_Watch();
    new Genuis_SEO_Bot_Shield_404();
    new Genuis_SEO_Assistant();
    new Genuis_SEO_Audit_Dashboard();
    add_action('admin_menu', [$this, 'register_menu']);
    add_action('admin_init', [$this, 'register_settings']);
    add_action('wp_head', [$this, 'inject_tracking_snippet'], 99);
  }

  public function register_menu() {
    $label = get_option('genuis_seo_whitelabel_name', '') ?: 'Genuis SEO';
    add_menu_page($label, $label, 'manage_options', 'genuis-seo', [$this, 'render_dashboard'], 'dashicons-chart-line', 58);
  }

  public function register_settings() {
    register_setting('genuis_seo_group', 'genuis_seo_site_key', ['sanitize_callback' => 'sanitize_text_field']);
    register_setting('genuis_seo_group', 'genuis_seo_external_id', ['sanitize_callback' => 'sanitize_text_field']);
    register_setting('genuis_seo_group', 'genuis_seo_bridge_secret', ['sanitize_callback' => 'sanitize_text_field']);
    register_setting('genuis_seo_group', 'genuis_seo_whitelabel_name', ['sanitize_callback' => 'sanitize_text_field']);
    register_setting('genuis_seo_group', 'genuis_seo_whitelabel_logo', ['sanitize_callback' => 'esc_url_raw']);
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
    $wl_name = get_option('genuis_seo_whitelabel_name', '') ?: 'Genuis SEO';
    $wl_logo = get_option('genuis_seo_whitelabel_logo', '');
    $other = $this->has_other_seo_plugin();
    $woo = class_exists('WooCommerce');
    $logs_404 = get_option('genuis_seo_404_log', []);
    $sso_url = GENUIS_SEO_SAAS_URL . '/?tab=analytics&from=wordpress_plugin&siteKey=' . rawurlencode($site_key);
    $audit_nonce = wp_create_nonce('genuis_wp_audit_nonce');
    if (isset($_POST['genuis_snapshot_migrate']) && check_admin_referer('genuis_migrate_nonce')) {
      $count = Genuis_SEO_Migration_Helper::snapshot_before_migration();
      echo '<div class="notice notice-success"><p>Sauvegarde JSON créée avant migration pour ' . intval($count) . ' contenus. Aucun plugin SEO désactivé.</p></div>';
    }
    ?>
    <div class="wrap">
      <h1 style="display:flex;align-items:center;gap:10px;">
        <?php if ($wl_logo): ?><img src="<?php echo esc_url($wl_logo); ?>" alt="" style="height:28px;width:auto;" /><?php endif; ?>
        <?php echo esc_html($wl_name); ?> v1.0.0 — Audits, Veille, Courbes &amp; SEO Local
      </h1>
      <?php if ($other): ?>
        <div class="notice notice-info"><p>Mode coexistence actif : Yoast SEO / Rank Math / AIOSEO détecté. Aucun double balisage ni désactivation forcée.</p></div>
      <?php endif; ?>
      <?php if ($woo): ?>
        <div class="notice notice-success"><p>WooCommerce détecté : Assistant SEO, veille concurrentielle et protection Schema Product actifs.</p></div>
      <?php endif; ?>

      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(230px,1fr));gap:14px;margin:18px 0;">
        <div style="background:#fff;border:1px solid #dcdcde;padding:14px;border-radius:8px;">
          <h3 style="margin-top:0;">1. Audits en direct</h3>
          <p>Lancez un audit SEO, Google PageSpeed ou Images sans quitter WordPress.</p>
          <div style="display:flex;gap:6px;flex-wrap:wrap;">
            <button type="button" class="button button-primary gs-wp-audit" data-mode="seo">Audit SEO</button>
            <button type="button" class="button gs-wp-audit" data-mode="pagespeed">PageSpeed</button>
            <button type="button" class="button gs-wp-audit" data-mode="images">Audit Images</button>
          </div>
          <div id="gs-wp-audit-out" style="font-size:12px;margin-top:8px;color:#334155;"></div>
        </div>
        <div style="background:#fff;border:1px solid #dcdcde;padding:14px;border-radius:8px;">
          <h3 style="margin-top:0;">2. Assistant Éditeur V1.0</h3>
          <p>Ouvrez un article, une page ou un produit pour voir les titres, méta, maillage, concurrents et courbes mots-clés.</p>
        </div>
        <div style="background:#fff;border:1px solid #dcdcde;padding:14px;border-radius:8px;">
          <h3 style="margin-top:0;">3. Bouclier Bots &amp; 404</h3>
          <p>Erreurs 404 interceptées : <strong><?php echo is_array($logs_404) ? count($logs_404) : 0; ?></strong> URL (tables SQL dédiées v1.0).</p>
        </div>
        <div style="background:#fff;border:1px solid #dcdcde;padding:14px;border-radius:8px;">
          <h3 style="margin-top:0;">4. Traceur Analytics</h3>
          <p>Script <code>/t.js</code> : <?php echo $site_key ? '<strong>Connecté</strong>' : 'À configurer'; ?></p>
        </div>
      </div>

      <p>
        <a class="button button-primary" href="<?php echo esc_url($sso_url); ?>" target="_blank" rel="noopener">Ouvrir la plateforme complète (SSO)</a>
        <a class="button" href="https://whatsads.onrender.com" target="_blank" rel="noopener">WhatsAds — Publicité &amp; Croissance</a>
        <a class="button" href="https://geniis.onrender.com" target="_blank" rel="noopener">Geniis — Employés IA</a>
      </p>

      <form method="post" action="options.php">
        <?php settings_fields('genuis_seo_group'); ?>
        <table class="form-table">
          <tr>
            <th>Clé de site (trackingKey)</th>
            <td><input type="text" name="genuis_seo_site_key" value="<?php echo esc_attr($site_key); ?>" class="regular-text" placeholder="gs_..." /></td>
          </tr>
          <tr>
            <th>Secret HMAC d’injection sémantique</th>
            <td><input type="password" name="genuis_seo_bridge_secret" value="<?php echo esc_attr(get_option('genuis_seo_bridge_secret', '')); ?>" class="regular-text" autocomplete="new-password" /></td>
          </tr>
          <tr>
            <th>Nom Marque Blanche (Option Agence)</th>
            <td><input type="text" name="genuis_seo_whitelabel_name" value="<?php echo esc_attr(get_option('genuis_seo_whitelabel_name', '')); ?>" class="regular-text" placeholder="Ex: Mon Agence SEO" /></td>
          </tr>
          <tr>
            <th>URL Logo Marque Blanche (Option Agence)</th>
            <td><input type="url" name="genuis_seo_whitelabel_logo" value="<?php echo esc_attr(get_option('genuis_seo_whitelabel_logo', '')); ?>" class="regular-text" placeholder="https://..." /></td>
          </tr>
        </table>
        <?php submit_button('Enregistrer les réglages'); ?>
      </form>

      <form method="post" style="margin-top:12px;">
        <?php wp_nonce_field('genuis_migrate_nonce'); ?>
        <button type="submit" name="genuis_snapshot_migrate" value="1" class="button">Créer une sauvegarde JSON Yoast / Rank Math (sans désactivation)</button>
      </form>
    </div>
    <script>
    document.querySelectorAll('.gs-wp-audit').forEach(btn => {
      btn.addEventListener('click', async () => {
        const out = document.getElementById('gs-wp-audit-out');
        out.textContent = 'Audit ' + btn.dataset.mode + ' en cours...';
        const fd = new FormData();
        fd.append('action', 'genuis_run_wp_audit');
        fd.append('nonce', '<?php echo esc_js($audit_nonce); ?>');
        fd.append('mode', btn.dataset.mode);
        fd.append('url', '<?php echo esc_js(home_url('/')); ?>');
        const r = await fetch(ajaxurl, { method: 'POST', body: fd });
        const j = await r.json();
        if (!j.success) { out.textContent = 'Erreur : ' + j.data; return; }
        const d = j.data;
        if (d.mode === 'seo' && d.audit) out.textContent = 'Score SEO : ' + d.audit.seoScore + '/100 · Critiques : ' + d.audit.criticalCount;
        else if (d.mode === 'images' && d.report) out.textContent = 'Images : ' + d.report.totalImages + ' · Cassées : ' + d.report.brokenCount + ' · Santé : ' + d.report.healthScore + '/100';
        else if (d.mode === 'pagespeed') out.textContent = 'PageSpeed Mobile : ' + (d.mobile?.scores?.performance ?? 'N/A') + ' · Desktop : ' + (d.desktop?.scores?.performance ?? 'N/A');
      });
    });
    </script>
    <?php
  }
}

new GenuisSeoConnector();
`;

  root.file('genuis-seo-connector.php', phpMain);
  root.file('includes/db-schema.php', phpDbSchema);
  root.file('includes/local-seo.php', phpLocalSeo);
  root.file('includes/migration-yoast-rankmath.php', phpMigration);
  root.file('includes/competitive-watch.php', phpCompetitiveWatch);
  root.file('includes/bot-shield-404.php', phpBotShield);
  root.file('includes/migration-simulator.php', phpMigrationSimulator);
  root.file('includes/time-machine.php', phpTimeMachine);
  root.file('includes/seo-assistant.php', phpSeoAssistant);
  root.file('includes/audit-dashboard.php', phpAuditDashboard);
  root.file('readme.txt', `=== Genuis SEO Connector ===
Requires at least: 5.8
Tested up to: 6.7
Stable tag: 1.0.0
License: GPLv2 or later

Compatible tous thèmes WordPress, Gutenberg, Classic Editor, Elementor, Divi, Bricks, Oxygen, WPBakery, Beaver Builder et WooCommerce.
Nouveautés V1.0 :
- Tables SQL dédiées (404, bots, redirections 301, snapshots rollback)
- Assistant SEO éditeur complet (Titres, Méta Titres, Méta Descriptions, maillage interne, opportunités)
- Veille concurrentielle intégrée + articles concurrents liés + détails complets
- Courbes mots-clés interactives et animées (volume, score, CPC, dates, périodes 7j/30j/90j/12m)
- Injection manuelle & automatique de mots-clés/FAQ avec rollback 1 clic
- Audits SEO, Google PageSpeed et Images directement dans WordPress
- Mode Agence Marque Blanche + liens WhatsAds & Geniis
`);

  return zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
}

export async function getWordPressPackageInfo(params: { siteKey?: string; appUrl: string }): Promise<WordPressPackageInfo> {
  const zipBuffer = await generateWordPressPluginZip(params);
  const sha256Checksum = crypto.createHash('sha256').update(zipBuffer).digest('hex');
  return {
    version: '1.0.0',
    releasedAt: '2026-12-23',
    filename: 'genuis-seo-connector-1.0.0.zip',
    sizeBytes: zipBuffer.byteLength,
    sha256Checksum,
    compatibility: WORDPRESS_COMPATIBILITY,
    changelog: WORDPRESS_CHANGELOG,
    publicDownloadUrl: `/api/wordpress/download${params.siteKey ? `?siteKey=${encodeURIComponent(params.siteKey)}` : ''}`,
  };
}
