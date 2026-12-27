import crypto from 'crypto';
import JSZip from 'jszip';
import type { WordPressPackageInfo } from '../shared/types.js';
import { buildRankMathProModules } from './wordpressPluginModules.js';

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
    date: '2026-12-25',
    highlights: [
      'Suite complète niveau Rank Math Pro+ : Sitemaps XML & HTML ([genuis_sitemap]), robots.txt & /llms.txt IA, OpenGraph & Twitter Cards, Fil d’Ariane ([genuis_breadcrumbs]) & Schema Graph complet (@id).',
      'Score SEO On-Page 0–100 en direct (jusqu’à 5 mots-clés cibles) + Garde Anti-Cannibalisation locale interrogeant tous les contenus publiés.',
      'Redirections Pro : auto-301 au changement de slug, Regex sécurisées, codes 410/451, protection anti-boucle, import/export CSV, « Vider les 404 » & redirection 1-clic depuis chaque 404.',
      'IndexNow instantané (Bing/Yandex), Image SEO (alt/title auto non destructif + contrôle CLS), WooCommerce Product Schema (GTIN/MPN/Marque), hreflang Polylang/WPML & Rôles SEO granulaires.',
      'Fiabilité & Sécurité renforcées : migration DB auto (plugins_loaded), journalisation robots sur shutdown + purge WP-Cron 30j + relais /v1/collect/bot optionnel, Key ID HMAC configurable, Test de connexion HMAC en direct, Révocation du secret, Export/Restauration JSON & traduction des variables Yoast/RankMath, FAQ visible <details> couplée au JSON-LD.',
    ],
  },
];

function sanitizeOriginUrl(raw: string | undefined, fallback: string): string {
  const candidate = (raw || '').trim();
  if (!candidate) return fallback;
  try {
    const parsedUrl = new URL(candidate);
    if (parsedUrl.protocol === 'https:' || parsedUrl.protocol === 'http:') {
      return parsedUrl.origin.replace(/['\\\r\n]/g, '');
    }
  } catch {
    // ignore invalid URL
  }
  return fallback;
}

export async function generateWordPressPluginZip(params: {
  siteKey?: string;
  appUrl: string;
  whatsadsUrl?: string;
  geniisUrl?: string;
}): Promise<Buffer> {
  const zip = new JSZip();
  const root = zip.folder('genuis-seo-connector');
  if (!root) throw new Error('Impossible de créer le dossier du plugin.');

  const safeKey = (params.siteKey || '').replace(/[^a-zA-Z0-9_-]/g, '');
  const safeAppUrl = sanitizeOriginUrl(params.appUrl, 'https://genuis-seo.onrender.com');
  const safeWhatsAdsUrl = sanitizeOriginUrl(params.whatsadsUrl, '');
  const safeGeniisUrl = sanitizeOriginUrl(params.geniisUrl, '');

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
      bot_kind VARCHAR(16) NOT NULL DEFAULT 'good',
      user_agent VARCHAR(255) DEFAULT '',
      request_path VARCHAR(255) DEFAULT '/',
      status_code SMALLINT UNSIGNED DEFAULT 200,
      observed_at DATETIME NOT NULL,
      PRIMARY KEY (id),
      KEY bot_idx (bot_family, observed_at),
      KEY kind_idx (bot_kind, observed_at)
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
      is_regex TINYINT(1) NOT NULL DEFAULT 0,
      hits INT UNSIGNED NOT NULL DEFAULT 0,
      created_at DATETIME NOT NULL,
      PRIMARY KEY (id),
      UNIQUE KEY source_idx (source_path)
    ) $charset;";

    dbDelta($sql_404);
    dbDelta($sql_bots);
    dbDelta($sql_snapshots);
    dbDelta($sql_redirects);
    update_option('genuis_seo_db_version', GENUIS_SEO_DB_VERSION);
  }

  public static function maybe_upgrade() {
    if (get_option('genuis_seo_db_version') !== GENUIS_SEO_DB_VERSION) {
      self::install_tables();
    }
  }

  public static function tables_ready() {
    static $ready = null;
    if ($ready !== null) return $ready;
    global $wpdb;
    $t = $wpdb->prefix . 'genuis_redirects';
    $found = $wpdb->get_var($wpdb->prepare('SHOW TABLES LIKE %s', $t));
    $ready = ($found === $t);
    return $ready;
  }

  public static function save_snapshot($post_id, $content, $meta_array = [], $reason = 'manual_inject') {
    if (!self::tables_ready()) self::install_tables();
    global $wpdb;
    $uid = 'snap_' . time() . '_' . wp_rand(100, 999);
    $wpdb->insert($wpdb->prefix . 'genuis_snapshots', [
      'snapshot_uid' => $uid,
      'post_id' => intval($post_id),
      'reason' => sanitize_text_field($reason),
      'content_before' => $content,
      'meta_before' => wp_json_encode(is_array($meta_array) ? $meta_array : []),
      'created_at' => current_time('mysql'),
      'rolled_back' => 0,
    ]);
    return $uid;
  }
}
`;

  const phpLocalSeo = `<?php
if (!defined('ABSPATH')) exit;

class Genuis_SEO_Local_Engine {
  public function __construct() {
    add_action('add_meta_boxes', [$this, 'add_seo_metabox']);
    add_action('save_post', [$this, 'save_seo_metabox']);
    add_action('template_redirect', [$this, 'handle_redirects_and_404'], 1);
    add_action('wp_head', [$this, 'render_local_head_tags'], 4);
    add_filter('pre_get_document_title', [$this, 'filter_document_title'], 20);
  }

  private function competing_plugin_active() {
    return defined('WPSEO_VERSION') || class_exists('RankMath') || defined('AIOSEO_VERSION');
  }

  public function filter_document_title($title) {
    if ($this->competing_plugin_active() || !is_singular()) return $title;
    global $post;
    if (!$post) return $title;
    $custom = get_post_meta($post->ID, '_genuis_seo_title', true);
    return $custom ? wp_strip_all_tags($custom) : $title;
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
    if (!$post) return;
    $desc = get_post_meta($post->ID, '_genuis_seo_desc', true) ?: wp_trim_words(wp_strip_all_tags($post->post_excerpt ?: $post->post_content), 24);
    $canonical = get_post_meta($post->ID, '_genuis_seo_canonical', true) ?: get_permalink($post->ID);
    $noindex = get_post_meta($post->ID, '_genuis_seo_noindex', true);
    if ($desc) echo '<meta name="description" content="' . esc_attr($desc) . '" />' . "\\n";
    if ($canonical) echo '<link rel="canonical" href="' . esc_url($canonical) . '" />' . "\\n";
    if ($noindex === '1') echo '<meta name="robots" content="noindex,follow" />' . "\\n";
  }

  private function is_ignored_404_path($uri) {
    $lower = strtolower((string) $uri);
    if (preg_match('/\\.(css|js|png|jpe?g|webp|gif|svg|ico|woff2?|ttf|eot|map|json)$/i', $lower)) return true;
    foreach (['favicon.ico', 'wp-cron.php', 'xmlrpc.php', 'apple-touch-icon'] as $skip) {
      if (strpos($lower, $skip) !== false) return true;
    }
    return false;
  }

  public function handle_redirects_and_404() {
    if (!Genuis_SEO_DB_Schema::tables_ready()) return;
    global $wpdb;
    $raw_uri = isset($_SERVER['REQUEST_URI']) ? wp_parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH) : '/';
    $uri = substr(sanitize_text_field($raw_uri ?: '/'), 0, 255);
    $redirects_table = $wpdb->prefix . 'genuis_redirects';
    $row = class_exists('Genuis_SEO_Redirects_Pro')
      ? Genuis_SEO_Redirects_Pro::match_redirect_for_path($uri)
      : $wpdb->get_row($wpdb->prepare("SELECT id, target_url, status_code FROM {$redirects_table} WHERE source_path = %s LIMIT 1", $uri));

    if ($row) {
      $code = in_array(intval($row->status_code), [301, 302, 307, 410, 451], true) ? intval($row->status_code) : 301;
      $wpdb->query($wpdb->prepare("UPDATE {$redirects_table} SET hits = hits + 1 WHERE id = %d", intval($row->id)));
      if ($code === 410 || $code === 451) {
        status_header($code);
        nocache_headers();
        echo $code === 410 ? '<h1>410 Gone</h1><p>Cette page a été définitivement supprimée.</p>' : '<h1>451 Unavailable For Legal Reasons</h1>';
        exit;
      }
      if (!empty($row->target_url)) {
        $target = esc_url_raw($row->target_url, ['http', 'https']);
        $target_path = wp_parse_url($target, PHP_URL_PATH);
        if ($target && $target_path !== $uri) {
          wp_redirect($target, $code);
          exit;
        }
      }
    }

    if (is_404() && !$this->is_ignored_404_path($uri)) {
      $ref = isset($_SERVER['HTTP_REFERER']) ? substr(esc_url_raw($_SERVER['HTTP_REFERER']), 0, 255) : '';
      $now = current_time('mysql');
      $log_table = $wpdb->prefix . 'genuis_404_log';
      $wpdb->query($wpdb->prepare(
        "INSERT INTO {$log_table} (request_path, referrer, hits, last_seen) VALUES (%s, %s, 1, %s)
         ON DUPLICATE KEY UPDATE hits = hits + 1, referrer = VALUES(referrer), last_seen = VALUES(last_seen)",
        $uri, $ref, $now
      ));
    }
  }
}
`;

  const phpMigration = `<?php
if (!defined('ABSPATH')) exit;

class Genuis_SEO_Migration_Helper {
  public static function snapshot_before_migration() {
    $snapshot = ['exported_at' => current_time('c'), 'yoast' => [], 'rankmath' => [], 'aioseo' => []];
    $paged = 1;
    $total = 0;
    do {
      $posts = get_posts([
        'post_type' => ['post', 'page', 'product'],
        'posts_per_page' => 200,
        'paged' => $paged,
        'post_status' => 'any',
      ]);
      foreach ($posts as $p) {
        $total++;
        $snapshot['yoast'][$p->ID] = [
          'title' => get_post_meta($p->ID, '_yoast_wpseo_title', true),
          'desc' => get_post_meta($p->ID, '_yoast_wpseo_metadesc', true),
        ];
        $snapshot['rankmath'][$p->ID] = [
          'title' => get_post_meta($p->ID, 'rank_math_title', true),
          'desc' => get_post_meta($p->ID, 'rank_math_description', true),
        ];
        $snapshot['aioseo'][$p->ID] = [
          'title' => get_post_meta($p->ID, '_aioseo_title', true),
          'desc' => get_post_meta($p->ID, '_aioseo_description', true),
        ];
      }
      $paged++;
    } while (count($posts) === 200 && $paged <= 25);

    update_option('genuis_seo_migration_backup', wp_json_encode($snapshot), false);
    return $total;
  }

  public static function translate_seo_variables($text, $post) {
    $sep = apply_filters('document_title_separator', '-');
    $excerpt = $post ? wp_trim_words(wp_strip_all_tags($post->post_excerpt ?: $post->post_content), 22) : '';
    $replacements = [
      '%%title%%' => $post ? get_the_title($post->ID) : '',
      '%title%' => $post ? get_the_title($post->ID) : '',
      '%%sep%%' => $sep,
      '%sep%' => $sep,
      '%%sitename%%' => get_bloginfo('name'),
      '%sitename%' => get_bloginfo('name'),
      '%%excerpt%%' => $excerpt,
      '%excerpt%' => $excerpt,
      '%%currentyear%%' => gmdate('Y'),
      '%currentyear%' => gmdate('Y'),
      '%%page%%' => '',
      '%page%' => '',
    ];
    $out = str_replace(array_keys($replacements), array_values($replacements), (string) $text);
    return trim(preg_replace('/\\s+/', ' ', $out));
  }

  public static function restore_from_backup() {
    $raw = get_option('genuis_seo_migration_backup', '');
    if (!$raw) return 0;
    $data = json_decode($raw, true);
    if (!is_array($data)) return 0;
    $restored = 0;
    foreach (['yoast' => ['_yoast_wpseo_title', '_yoast_wpseo_metadesc'], 'rankmath' => ['rank_math_title', 'rank_math_description'], 'aioseo' => ['_aioseo_title', '_aioseo_description']] as $src => $keys) {
      if (empty($data[$src]) || !is_array($data[$src])) continue;
      foreach ($data[$src] as $pid => $vals) {
        if (!empty($vals['title'])) update_post_meta(intval($pid), $keys[0], sanitize_text_field($vals['title']));
        if (!empty($vals['desc'])) update_post_meta(intval($pid), $keys[1], sanitize_textarea_field($vals['desc']));
        $restored++;
      }
    }
    return $restored;
  }

  public static function import_meta_non_destructive() {
    $paged = 1;
    $imported = 0;
    do {
      $posts = get_posts([
        'post_type' => ['post', 'page', 'product'],
        'posts_per_page' => 200,
        'paged' => $paged,
        'post_status' => 'any',
      ]);
      foreach ($posts as $p) {
        $cur_title = get_post_meta($p->ID, '_genuis_seo_title', true);
        $cur_desc = get_post_meta($p->ID, '_genuis_seo_desc', true);
        if (!$cur_title) {
          $src_title = get_post_meta($p->ID, '_yoast_wpseo_title', true)
            ?: get_post_meta($p->ID, 'rank_math_title', true)
            ?: get_post_meta($p->ID, '_aioseo_title', true);
          if ($src_title) {
            update_post_meta($p->ID, '_genuis_seo_title', sanitize_text_field(self::translate_seo_variables($src_title, $p)));
            $imported++;
          }
        }
        if (!$cur_desc) {
          $src_desc = get_post_meta($p->ID, '_yoast_wpseo_metadesc', true)
            ?: get_post_meta($p->ID, 'rank_math_description', true)
            ?: get_post_meta($p->ID, '_aioseo_description', true);
          if ($src_desc) {
            update_post_meta($p->ID, '_genuis_seo_desc', sanitize_textarea_field(self::translate_seo_variables($src_desc, $p)));
          }
        }
      }
      $paged++;
    } while (count($posts) === 200 && $paged <= 25);
    return $imported;
  }
}
`;

  const phpMigrationSimulator = `<?php
if (!defined('ABSPATH')) exit;

class Genuis_SEO_Migration_Simulator {
  public static function run_dry_run() {
    $paged = 1;
    $scanned = 0;
    $yoast_count = 0;
    $rankmath_count = 0;
    $aioseo_count = 0;
    do {
      $posts = get_posts([
        'post_type' => ['post', 'page', 'product'],
        'posts_per_page' => 250,
        'paged' => $paged,
        'post_status' => 'publish',
      ]);
      foreach ($posts as $p) {
        $scanned++;
        if (get_post_meta($p->ID, '_yoast_wpseo_title', true) || get_post_meta($p->ID, '_yoast_wpseo_metadesc', true)) $yoast_count++;
        if (get_post_meta($p->ID, 'rank_math_title', true) || get_post_meta($p->ID, 'rank_math_description', true)) $rankmath_count++;
        if (get_post_meta($p->ID, '_aioseo_title', true) || get_post_meta($p->ID, '_aioseo_description', true)) $aioseo_count++;
      }
      $paged++;
    } while (count($posts) === 250 && $paged <= 20);
    return [
      'scanned' => $scanned,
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
  public static function list_recent_snapshots($limit = 20) {
    global $wpdb;
    $table = $wpdb->prefix . 'genuis_snapshots';
    return $wpdb->get_results($wpdb->prepare(
      "SELECT snapshot_uid, post_id, reason, created_at, rolled_back FROM {$table} ORDER BY id DESC LIMIT %d",
      intval($limit)
    ), ARRAY_A) ?: [];
  }

  public static function restore_snapshot($snapshot_uid) {
    global $wpdb;
    $table = $wpdb->prefix . 'genuis_snapshots';
    $row = $wpdb->get_row($wpdb->prepare("SELECT * FROM {$table} WHERE snapshot_uid = %s LIMIT 1", sanitize_text_field($snapshot_uid)));
    if (!$row) return false;
    wp_update_post([
      'ID' => intval($row->post_id),
      'post_content' => $row->content_before,
    ]);
    $meta = json_decode($row->meta_before ?: '{}', true);
    if (is_array($meta)) {
      foreach (['_genuis_seo_faq_schema', '_genuis_seo_faq_q', '_genuis_seo_faq_a'] as $k) {
        if (!empty($meta[$k])) update_post_meta(intval($row->post_id), $k, $meta[$k]);
        else delete_post_meta(intval($row->post_id), $k);
      }
    }
    $wpdb->update($table, ['rolled_back' => 1], ['id' => intval($row->id)]);
    return true;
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
    add_filter('the_content', [$this, 'render_visible_faq_block'], 30);
    add_action('admin_notices', [$this, 'render_auto_defense_notice']);
  }

  public function render_visible_faq_block($content) {
    if (!is_singular() || !in_the_loop() || !is_main_query()) return $content;
    global $post;
    if (!$post) return $content;
    $q = trim((string) get_post_meta($post->ID, '_genuis_seo_faq_q', true));
    $a = trim((string) get_post_meta($post->ID, '_genuis_seo_faq_a', true));
    if (!$q || !$a || strpos($content, 'gs-faq-block') !== false) return $content;
    $faq_html = '\\n<details class="gs-faq-block" style="margin-top:1.5rem;padding:0.9rem 1.1rem;border:1px solid #cbd5e1;border-radius:10px;background:#f8fafc;">'
      . '<summary style="font-weight:700;cursor:pointer;">' . esc_html($q) . '</summary>'
      . '<p style="margin:0.6rem 0 0;">' . esc_html($a) . '</p></details>';
    return $content . $faq_html;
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

  // Strict Bridge V1 HMAC: X-Genuis-Timestamp + X-Genuis-Nonce (anti-replay) + X-Genuis-Signature (sha256=...)
  public function verify_hmac_request($request) {
    $secret = get_option('genuis_seo_bridge_secret', '');
    if (!$secret) {
      return new WP_Error('genuis_missing_secret', 'Secret HMAC Genuis non configuré.', ['status' => 401]);
    }
    $sig = trim((string) $request->get_header('x-genuis-signature'));
    $ts = trim((string) $request->get_header('x-genuis-timestamp'));
    $nonce = trim((string) $request->get_header('x-genuis-nonce'));
    if (!$sig || !$ts || !$nonce) {
      return new WP_Error('genuis_missing_signature', 'En-têtes Bridge V1 HMAC manquants (timestamp, nonce, signature).', ['status' => 401]);
    }
    if (abs(time() - intval($ts)) > 300) {
      return new WP_Error('genuis_expired_signature', 'Signature expirée (fenêtre 5 min).', ['status' => 401]);
    }
    $nonce_key = 'genuis_nonce_' . md5($nonce);
    if (get_transient($nonce_key)) {
      return new WP_Error('genuis_replayed_nonce', 'Nonce déjà utilisé (protection anti-replay).', ['status' => 401]);
    }
    $expected_hex = hash_hmac('sha256', $ts . '.' . $nonce . '.' . $request->get_body(), $secret);
    $normalized_sig = (strpos($sig, 'sha256=') === 0) ? substr($sig, 7) : $sig;
    if (!hash_equals($expected_hex, $normalized_sig)) {
      return new WP_Error('genuis_invalid_signature', 'Signature HMAC invalide.', ['status' => 403]);
    }
    set_transient($nonce_key, 1, 300);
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

    $marker = '<!-- genuis-inj:' . substr(md5($h2), 0, 10) . ' -->';
    if (strpos($post->post_content, $marker) !== false) {
      return rest_ensure_response(['ok' => true, 'deduplicated' => true, 'postId' => $post->ID]);
    }

    $snapshot_id = Genuis_SEO_DB_Schema::save_snapshot($post->ID, $post->post_content, [
      '_genuis_seo_faq_schema' => get_post_meta($post->ID, '_genuis_seo_faq_schema', true),
      '_genuis_seo_faq_q' => get_post_meta($post->ID, '_genuis_seo_faq_q', true),
      '_genuis_seo_faq_a' => get_post_meta($post->ID, '_genuis_seo_faq_a', true),
    ], $mode);

    $block_html = has_blocks($post->post_content)
      ? "\\n\\n" . $marker . "\\n<!-- wp:heading -->\\n<h2>" . esc_html($h2) . "</h2>\\n<!-- /wp:heading -->\\n"
        . "<!-- wp:paragraph -->\\n<p>" . $paragraph . "</p>\\n<!-- /wp:paragraph -->\\n"
      : "\\n\\n" . $marker . "\\n<h2>" . esc_html($h2) . "</h2>\\n<p>" . $paragraph . "</p>\\n";

    wp_update_post(['ID' => $post->ID, 'post_content' => $post->post_content . $block_html]);

    if ($faq_question && $faq_answer) {
      update_post_meta($post->ID, '_genuis_seo_faq_q', $faq_question);
      update_post_meta($post->ID, '_genuis_seo_faq_a', $faq_answer);
      update_post_meta($post->ID, '_genuis_seo_faq_schema', wp_json_encode([
        '@context' => 'https://schema.org',
        '@type' => 'FAQPage',
        'mainEntity' => [[
          '@type' => 'Question',
          'name' => $faq_question,
          'acceptedAnswer' => ['@type' => 'Answer', 'text' => $faq_answer],
        ]],
      ], JSON_HEX_TAG | JSON_HEX_AMP | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES));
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
    return rest_ensure_response(['ok' => true, 'snapshots' => Genuis_SEO_Time_Machine::list_recent_snapshots(30)]);
  }

  public function handle_rollback($request) {
    $params = $request->get_json_params();
    $snapshot_id = sanitize_text_field($params['snapshotId'] ?? '');
    if (!Genuis_SEO_Time_Machine::restore_snapshot($snapshot_id)) {
      return new WP_Error('genuis_snapshot_missing', 'Snapshot introuvable.', ['status' => 404]);
    }
    return rest_ensure_response(['ok' => true, 'snapshotId' => $snapshot_id, 'restoredAt' => current_time('c')]);
  }

  public function render_injected_faq_schema() {
    if (!is_singular()) return;
    global $post;
    if (!$post) return;
    $raw = get_post_meta($post->ID, '_genuis_seo_faq_schema', true);
    if (!$raw) return;
    $decoded = json_decode($raw, true);
    if (!is_array($decoded)) return;
    $safe_json = wp_json_encode($decoded, JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    if ($safe_json) {
      echo '<script type="application/ld+json">' . $safe_json . '</script>' . "\\n";
    }
  }

  public function add_competitive_sidebar_box() {
    foreach (['post', 'page', 'product'] as $screen) {
      add_meta_box('genuis_seo_watch_box', 'Genuis SEO — Veille Concurrentielle', [$this, 'render_sidebar_box'], $screen, 'side', 'high');
    }
  }

  public function render_sidebar_box($post) {
    global $wpdb;
    $words = str_word_count(wp_strip_all_tags($post->post_content));
    $coverage = min(100, max(12, intval(round(($words / 900) * 100))));
    $has_faq = (bool) get_post_meta($post->ID, '_genuis_seo_faq_schema', true);
    $post_snaps = intval($wpdb->get_var($wpdb->prepare(
      "SELECT COUNT(*) FROM {$wpdb->prefix}genuis_snapshots WHERE post_id = %d",
      intval($post->ID)
    )));
    ?>
    <div style="font-size:12px;line-height:1.5;">
      <p><strong>Couverture vs concurrents :</strong> <?php echo intval($coverage); ?>%</p>
      <div style="background:#e2e8f0;height:6px;border-radius:99px;overflow:hidden;margin:6px 0 10px;">
        <div style="background:<?php echo $coverage >= 70 ? '#0d9488' : '#f59e0b'; ?>;width:<?php echo intval($coverage); ?>%;height:100%;"></div>
      </div>
      <p>Mots actuels : <strong><?php echo intval($words); ?></strong> / 900 recommandés</p>
      <p>Schema FAQ JSON-LD : <strong><?php echo $has_faq ? 'Actif' : 'Manquant'; ?></strong></p>
      <p>Snapshots Rollback (SQL) : <strong><?php echo intval($post_snaps); ?></strong></p>
      <?php if ($words < 450): ?>
        <p style="color:#b45309;background:#fef3c7;padding:6px 8px;border-radius:6px;">
          Alerte auto-défense : contenu court face aux leaders SERP. Utilisez l’Assistant Genuis SEO pour injecter une section H2 + FAQ.
        </p>
      <?php endif; ?>
    </div>
    <?php
  }

  public function render_auto_defense_notice() {
    $screen = function_exists('get_current_screen') ? get_current_screen() : null;
    if (!$screen || $screen->id !== 'toplevel_page_genuis-seo') return;
    global $wpdb;
    $count_404 = intval($wpdb->get_var("SELECT COUNT(*) FROM {$wpdb->prefix}genuis_404_log"));
    if ($count_404 >= 3) {
      echo '<div class="notice notice-warning"><p><strong>Auto-défense Genuis SEO :</strong> '
        . intval($count_404)
        . ' URL en 404 enregistrées dans SQL. Créez des redirections 301 depuis l’onglet 404 &amp; Redirections.</p></div>';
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
    add_action('shutdown', [$this, 'inspect_crawler_visit'], 5);
    add_action('genuis_seo_purge_bots_cron', [$this, 'purge_old_bot_logs']);
    if (!wp_next_scheduled('genuis_seo_purge_bots_cron')) {
      wp_schedule_event(time() + 3600, 'daily', 'genuis_seo_purge_bots_cron');
    }
  }

  public function purge_old_bot_logs() {
    if (!Genuis_SEO_DB_Schema::tables_ready()) return;
    global $wpdb;
    $cutoff = gmdate('Y-m-d H:i:s', time() - 30 * 86400);
    $wpdb->query($wpdb->prepare("DELETE FROM {$wpdb->prefix}genuis_bot_stats WHERE observed_at < %s", $cutoff));
  }

  public function inspect_crawler_visit() {
    if (is_admin() || wp_doing_ajax() || wp_doing_cron()) return;
    $ua = strtolower((string) ($_SERVER['HTTP_USER_AGENT'] ?? ''));
    if (!$ua) return;
    $family = '';
    $kind = 'good';
    foreach ($this->good_bots as $b) {
      if (strpos($ua, $b) !== false) { $family = $b; $kind = 'good'; break; }
    }
    if (!$family) {
      foreach ($this->bad_bots as $b) {
        if (strpos($ua, $b) !== false) { $family = $b; $kind = 'bad'; break; }
      }
    }
    if (!$family || !Genuis_SEO_DB_Schema::tables_ready()) return;
    global $wpdb;
    $path = substr(sanitize_text_field(wp_parse_url($_SERVER['REQUEST_URI'] ?? '/', PHP_URL_PATH) ?: '/'), 0, 255);
    $status = intval(http_response_code() ?: 200);
    $wpdb->insert($wpdb->prefix . 'genuis_bot_stats', [
      'bot_family' => sanitize_text_field($family),
      'bot_kind' => $kind,
      'user_agent' => substr(sanitize_text_field($_SERVER['HTTP_USER_AGENT'] ?? ''), 0, 255),
      'request_path' => $path,
      'status_code' => $status,
      'observed_at' => current_time('mysql'),
    ]);

    // Optional non-blocking forward to SaaS /v1/collect/bot
    if (get_option('genuis_seo_forward_bots', '0') === '1') {
      $site_key = get_option('genuis_seo_site_key', '');
      if ($site_key) {
        wp_remote_post(GENUIS_SEO_SAAS_URL . '/v1/collect/bot', [
          'timeout' => 2,
          'blocking' => false,
          'headers' => ['Content-Type' => 'application/json'],
          'body' => wp_json_encode([
            'siteKey' => $site_key,
            'userAgent' => substr(sanitize_text_field($_SERVER['HTTP_USER_AGENT'] ?? ''), 0, 240),
            'path' => substr($path, 0, 240),
            'statusCode' => $status,
            'source' => 'wordpress_plugin',
          ]),
        ]);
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

  public static function signed_saas_post($endpoint, $payload_array, $timeout = 20) {
    $site_key = get_option('genuis_seo_site_key', '${safeKey}');
    $secret = get_option('genuis_seo_bridge_secret', '');
    $key_id = trim((string) get_option('genuis_seo_key_id', '')) ?: 'geniis-prod-v1';
    if (!$secret) {
      return new WP_Error('genuis_missing_secret', 'Renseignez le secret Bridge V1 HMAC dans les réglages Genuis SEO.');
    }
    $body = wp_json_encode($payload_array);
    $ts = strval(time());
    $nonce = bin2hex(random_bytes(12));
    $sig = hash_hmac('sha256', $ts . '.' . $nonce . '.' . $body, $secret);
    return wp_remote_post(GENUIS_SEO_SAAS_URL . $endpoint, [
      'timeout' => $timeout,
      'headers' => [
        'Content-Type' => 'application/json',
        'X-Genuis-Site-Key' => $site_key,
        'X-Genuis-Bridge-Version' => 'v1',
        'X-Genuis-Key-Id' => $key_id,
        'X-Genuis-Timestamp' => $ts,
        'X-Genuis-Nonce' => $nonce,
        'X-Genuis-Signature' => 'sha256=' . $sig,
      ],
      'body' => $body,
    ]);
  }

  public function register_assistant_box() {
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
    echo '<script>console.info("Genuis SEO V1.0 compatible Elementor actif.");</script>';
  }

  public function render_assistant_box($post) {
    $nonce = wp_create_nonce('genuis_seo_assistant_nonce');
    $whatsads_url = get_option('genuis_seo_whatsads_url', '${safeWhatsAdsUrl}');
    $geniis_url = get_option('genuis_seo_geniis_url', '${safeGeniisUrl}');
    ?>
    <style>
      .gs-v2 { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; color: #0f172a; }
      .gs-v2-bar { display:flex; flex-wrap:wrap; gap:8px; align-items:center; justify-content:space-between; background:#f8fafc; border:1px solid #e2e8f0; border-radius:10px; padding:10px 12px; margin-bottom:12px; }
      .gs-v2-tabs { display:flex; flex-wrap:wrap; gap:6px; margin-bottom:12px; }
      .gs-v2-tab { padding:6px 12px; border-radius:8px; border:1px solid #cbd5e1; background:#fff; cursor:pointer; font-size:12px; font-weight:600; }
      .gs-v2-tab.active { background:#0d9488; color:#fff; border-color:#0d9488; }
      .gs-v2-panel { display:none; max-height:420px; overflow-y:auto; padding-right:4px; }
      .gs-v2-panel.active { display:block; }
      .gs-v2-card { border:1px solid #e2e8f0; border-radius:10px; padding:10px 12px; margin-bottom:8px; background:#fff; }
      .gs-v2-pill { display:inline-block; padding:2px 8px; border-radius:999px; font-size:11px; font-weight:600; background:#ccfbf1; color:#115e59; }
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
        </div>
        <div style="display:flex;gap:6px;flex-wrap:wrap;">
          <?php if ($whatsads_url): ?><a class="button" href="<?php echo esc_url($whatsads_url); ?>" target="_blank" rel="noopener">WhatsAds</a><?php endif; ?>
          <?php if ($geniis_url): ?><a class="button" href="<?php echo esc_url($geniis_url); ?>" target="_blank" rel="noopener">Geniis IA</a><?php endif; ?>
          <button type="button" class="button" id="gs-v2-rollback-btn">Restaurer snapshot</button>
        </div>
      </div>

      <div class="gs-v2-tabs">
        <button type="button" class="gs-v2-tab active" data-tab="suggest">Titres, Méta &amp; Maillage</button>
        <button type="button" class="gs-v2-tab" data-tab="keywords">Mots-clés &amp; Courbes</button>
        <button type="button" class="gs-v2-tab" data-tab="competitors">Veille Concurrentielle</button>
        <button type="button" class="gs-v2-tab" data-tab="inject">Injection Sécurisée</button>
      </div>

      <div id="gs-v2-status" style="font-size:12px;color:#475569;margin-bottom:8px;">Cliquez sur « Analyser &amp; Charger la Veille » (signature sécurisée Bridge V1 HMAC requise).</div>

      <div class="gs-v2-panel active" id="gs-panel-suggest"><div class="gs-v2-card">En attente d’analyse…</div></div>
      <div class="gs-v2-panel" id="gs-panel-keywords"><div class="gs-v2-card">Les courbes d’évolution apparaîtront ici dès que 2 relevés réels existent.</div></div>
      <div class="gs-v2-panel" id="gs-panel-competitors"><div class="gs-v2-card">Les concurrents observés et leurs écarts apparaîtront ici.</div></div>
      <div class="gs-v2-panel" id="gs-panel-inject"><div class="gs-v2-card">Les opportunités prêtes à injecter (avec déduplication et snapshot SQL complet) apparaîtront ici.</div></div>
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

      function esc(s) { return String(s || '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }

      function buildSvgCurve(curve) {
        if (!curve || curve.length < 2) {
          return '<div style="font-size:11px;color:#64748b;margin-top:6px;">Courbe en attente de relevés multiples (zéro donnée inventée).</div>';
        }
        const series = curve.map(p => (typeof p.score === 'number' ? p.score : (Number(p.volume) || 0)));
        const w = 240, h = 64, pad = 6;
        const min = Math.min(...series), max = Math.max(...series, min + 1);
        const pts = series.map((val, i) => {
          const x = pad + (i * (w - pad * 2)) / Math.max(1, series.length - 1);
          const y = h - pad - ((val - min) / (max - min)) * (h - pad * 2);
          return x.toFixed(1) + ',' + y.toFixed(1);
        }).join(' ');
        return '<svg viewBox="0 0 ' + w + ' ' + h + '" width="100%" height="68" style="background:#f8fafc;border-radius:8px;border:1px solid #e2e8f0;margin-top:6px;">' +
          '<polyline fill="none" stroke="#0d9488" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" class="gs-curve-line" points="' + pts + '" />' +
          '<text x="6" y="60" font-size="9" fill="#64748b">' + esc(curve[0].date) + '</text>' +
          '<text x="' + (w - 34) + '" y="60" font-size="9" fill="#64748b">' + esc(curve[curve.length - 1].date) + '</text>' +
        '</svg>';
      }

      async function loadAssist() {
        const titleEl = document.getElementById('title') || document.querySelector('.editor-post-title__input');
        const title = titleEl ? (titleEl.value || titleEl.textContent || '') : '';
        const period = document.getElementById('gs-v2-period').value;
        statusEl.textContent = 'Chargement sécurisé (Bridge V1 HMAC)...';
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
            '<div style="font-size:11px;color:#475569;margin-top:4px;">Volume : <b>' + esc(k.volume) + '</b>/mois · Difficulté : <b>' + esc(k.difficulty) + '</b> · CPC : <b>$' + Number(k.cpcUsd || 0).toFixed(2) + '</b></div>' +
            buildSvgCurve(k.curve) +
            '</div>'
          ).join('');

          document.getElementById('gs-panel-competitors').innerHTML = (d.competitorArticles || []).map(c =>
            '<div class="gs-v2-card">' +
            '<div style="display:flex;justify-content:space-between;flex-wrap:wrap;"><strong>' + esc(c.displayName) + ' (' + esc(c.domain) + ')</strong><span class="gs-v2-pill">GDA ' + (c.gdaScore > 0 ? esc(c.gdaScore) + '/100' : 'N/M') + '</span></div>' +
            '<div style="font-size:11px;color:#475569;margin-top:3px;">Pos. moy. ' + (c.avgPosition > 0 ? esc(c.avgPosition) : '—') + ' · Gaps mots-clés : ' + esc(c.keywordGapCount) + ' · Gaps contenu : ' + esc(c.contentGapCount) + '</div>' +
            '<div style="font-size:11px;margin-top:3px;"><b>Forces :</b> ' + esc((c.strengths || []).join(', ') || 'En attente de relevé') + '</div>' +
            '<div style="font-size:11px;"><b>Faiblesses :</b> ' + esc((c.weaknesses || []).join(', ') || 'En attente de relevé') + '</div>' +
            '</div>'
          ).join('');

          document.getElementById('gs-panel-inject').innerHTML = (d.opportunities || []).map(o =>
            '<div class="gs-v2-card">' +
            '<strong>' + esc(o.h2) + '</strong> <span class="gs-v2-pill">' + esc(o.source) + ' · +' + esc(o.growthPct) + '%</span>' +
            '<p style="font-size:12px;margin:6px 0;">' + esc(o.paragraph) + '</p>' +
            '<button type="button" class="button button-primary gs-inj-btn" data-h2="' + esc(o.h2) + '" data-p="' + esc(o.paragraph) + '" data-q="' + esc(o.faqQuestion) + '" data-a="' + esc(o.faqAnswer) + '">Injecter (avec snapshot SQL)</button>' +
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
              const ir = await fetch(ajaxurl, { method: 'POST', body: ifd });
              const ij = await ir.json();
              statusEl.textContent = ij.success
                ? (ij.data.deduplicated ? 'Bloc déjà présent (dédupliqué).' : 'Injection réussie ! Snapshot SQL ' + ij.data.snapshot_id + ' créé.')
                : 'Erreur injection : ' + ij.data;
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
        statusEl.textContent = j.success ? 'Contenu et métas FAQ restaurés depuis ' + j.data.restored : 'Aucun snapshot SQL disponible.';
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
    $res = self::signed_saas_post('/api/integrations/wordpress/seo-assist', [
      'title' => $title,
      'content' => $post ? $post->post_content : '',
      'period' => $period,
    ], 15);
    if (is_wp_error($res)) wp_send_json_error($res->get_error_message());
    $body = json_decode(wp_remote_retrieve_body($res), true);
    if (!$body || empty($body['ok'])) wp_send_json_error($body['error'] ?? 'invalid_response');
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

    $marker = '<!-- genuis-inj:' . substr(md5($h2), 0, 10) . ' -->';
    if (strpos($post->post_content, $marker) !== false) {
      wp_send_json_success(['deduplicated' => true]);
    }

    $snap_id = Genuis_SEO_DB_Schema::save_snapshot($post_id, $post->post_content, [
      '_genuis_seo_faq_schema' => get_post_meta($post_id, '_genuis_seo_faq_schema', true),
      '_genuis_seo_faq_q' => get_post_meta($post_id, '_genuis_seo_faq_q', true),
      '_genuis_seo_faq_a' => get_post_meta($post_id, '_genuis_seo_faq_a', true),
    ], 'manual_inject');

    $block = has_blocks($post->post_content)
      ? "\\n\\n" . $marker . "\\n<!-- wp:heading -->\\n<h2>" . esc_html($h2) . "</h2>\\n<!-- /wp:heading -->\\n<!-- wp:paragraph -->\\n<p>" . $paragraph . "</p>\\n<!-- /wp:paragraph -->"
      : "\\n\\n" . $marker . "\\n<h2>" . esc_html($h2) . "</h2>\\n<p>" . $paragraph . "</p>";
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
      ], JSON_HEX_TAG | JSON_HEX_AMP | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES));
    }
    wp_update_post(['ID' => $post_id, 'post_content' => $post->post_content . $block]);
    wp_send_json_success(['snapshot_id' => $snap_id]);
  }

  public function ajax_rollback_post() {
    check_ajax_referer('genuis_seo_assistant_nonce', 'nonce');
    $post_id = intval($_POST['post_id'] ?? 0);
    if (!current_user_can('edit_post', $post_id)) wp_send_json_error('forbidden');
    global $wpdb;
    $row = $wpdb->get_row($wpdb->prepare(
      "SELECT snapshot_uid FROM {$wpdb->prefix}genuis_snapshots WHERE post_id = %d AND rolled_back = 0 ORDER BY id DESC LIMIT 1",
      $post_id
    ));
    if (!$row) wp_send_json_error('no_snapshot');
    Genuis_SEO_Time_Machine::restore_snapshot($row->snapshot_uid);
    wp_send_json_success(['restored' => $row->snapshot_uid]);
  }
}
`;

  const phpAuditDashboard = `<?php
if (!defined('ABSPATH')) exit;

class Genuis_SEO_Audit_Dashboard {
  public function __construct() {
    add_action('wp_ajax_genuis_run_wp_audit', [$this, 'ajax_run_audit']);
    add_action('wp_ajax_genuis_test_hmac_connection', [$this, 'ajax_test_connection']);
  }

  public function ajax_test_connection() {
    check_ajax_referer('genuis_wp_audit_nonce', 'nonce');
    if (!current_user_can('manage_options')) wp_send_json_error('forbidden');
    $res = Genuis_SEO_Assistant::signed_saas_post('/api/integrations/wordpress/test-connection', [
      'siteUrl' => home_url('/'),
      'wpVersion' => get_bloginfo('version'),
      'pluginVersion' => GENUIS_SEO_VERSION,
    ], 15);
    if (is_wp_error($res)) wp_send_json_error($res->get_error_message());
    $body = json_decode(wp_remote_retrieve_body($res), true);
    if (!$body || empty($body['ok'])) wp_send_json_error($body['error'] ?? ('HTTP ' . wp_remote_retrieve_response_code($res)));
    wp_send_json_success($body);
  }

  public function ajax_run_audit() {
    check_ajax_referer('genuis_wp_audit_nonce', 'nonce');
    if (!current_user_can('manage_options')) wp_send_json_error('forbidden');
    $mode = sanitize_text_field($_POST['mode'] ?? 'seo');
    $url = esc_url_raw($_POST['url'] ?? home_url('/'));
    $res = Genuis_SEO_Assistant::signed_saas_post('/api/integrations/wordpress/audit', [
      'mode' => $mode,
      'url' => $url,
    ], 35);
    if (is_wp_error($res)) wp_send_json_error($res->get_error_message());
    $body = json_decode(wp_remote_retrieve_body($res), true);
    if (!$body || empty($body['ok'])) wp_send_json_error($body['error'] ?? 'audit_failed');
    wp_send_json_success($body);
  }
}
`;

  const phpMain = `<?php
/**
 * Plugin Name: Genuis SEO Connector
 * Plugin URI: ${safeAppUrl}/?view=wordpress
 * Description: Suite SEO Complète (niveau Rank Math Pro+) — Groupe Genuis Box (Genuis SEO, Geniis & WhatsAds). Sitemaps XML & /llms.txt, Score 0-100 & Anti-Cannibalisation, Schema Graph & Breadcrumbs, OpenGraph/Twitter, Redirections Regex/410/auto-slug/CSV, IndexNow, Image SEO, WooCommerce, Polylang/WPML hreflang, Rôles SEO, Time Machine, Assistant & Bridge V1 HMAC.
 * Version: 1.0.0
 * Author: Groupe Genuis Box
 * Text Domain: genuis-seo
 * License: GPL-2.0+
 */

if (!defined('ABSPATH')) exit;

define('GENUIS_SEO_VERSION', '1.0.0');
define('GENUIS_SEO_DB_VERSION', '1.2.0');
define('GENUIS_SEO_SAAS_URL', '${safeAppUrl}');

require_once plugin_dir_path(__FILE__) . 'includes/db-schema.php';
require_once plugin_dir_path(__FILE__) . 'includes/redirects-pro.php';
require_once plugin_dir_path(__FILE__) . 'includes/sitemap-llms.php';
require_once plugin_dir_path(__FILE__) . 'includes/social-schema.php';
require_once plugin_dir_path(__FILE__) . 'includes/indexnow.php';
require_once plugin_dir_path(__FILE__) . 'includes/image-seo.php';
require_once plugin_dir_path(__FILE__) . 'includes/woocommerce-seo.php';
require_once plugin_dir_path(__FILE__) . 'includes/multilingual-roles.php';
require_once plugin_dir_path(__FILE__) . 'includes/content-score.php';
require_once plugin_dir_path(__FILE__) . 'includes/internal-links.php';
require_once plugin_dir_path(__FILE__) . 'includes/local-seo.php';
require_once plugin_dir_path(__FILE__) . 'includes/migration-yoast-rankmath.php';
require_once plugin_dir_path(__FILE__) . 'includes/competitive-watch.php';
require_once plugin_dir_path(__FILE__) . 'includes/bot-shield-404.php';
require_once plugin_dir_path(__FILE__) . 'includes/migration-simulator.php';
require_once plugin_dir_path(__FILE__) . 'includes/time-machine.php';
require_once plugin_dir_path(__FILE__) . 'includes/seo-assistant.php';
require_once plugin_dir_path(__FILE__) . 'includes/audit-dashboard.php';

register_activation_hook(__FILE__, ['Genuis_SEO_DB_Schema', 'install_tables']);
register_activation_hook(__FILE__, ['Genuis_SEO_Lifecycle', 'on_activate']);
register_deactivation_hook(__FILE__, ['Genuis_SEO_Lifecycle', 'on_deactivate']);
add_action('plugins_loaded', ['Genuis_SEO_DB_Schema', 'maybe_upgrade']);

class Genuis_SEO_Lifecycle {
  public static function get_instance_id() {
    $id = get_option('genuis_seo_instance_id', '');
    if (!$id) {
      $id = 'wp_' . substr(md5(home_url('/') . '|' . wp_salt('auth')), 0, 16);
      update_option('genuis_seo_instance_id', $id, false);
    }
    return $id;
  }

  public static function send($event_type, $extra = []) {
    if (!defined('GENUIS_SEO_SAAS_URL') || !GENUIS_SEO_SAAS_URL) return;
    $host = wp_parse_url(home_url('/'), PHP_URL_HOST) ?: '';
    $user = function_exists('wp_get_current_user') ? wp_get_current_user() : null;
    $payload = array_merge([
      'product' => 'wordpress_plugin',
      'eventType' => $event_type,
      'instanceId' => self::get_instance_id(),
      'siteKey' => get_option('genuis_seo_site_key', ''),
      'siteDomain' => $host,
      'userEmail' => ($user && !empty($user->user_email)) ? $user->user_email : '',
      'pluginVersion' => '1.0.0',
      'wpVersion' => get_bloginfo('version'),
      'phpVersion' => PHP_VERSION,
      'language' => substr(get_locale(), 0, 5),
      'source' => 'wp_plugin',
    ], $extra);

    wp_remote_post(rtrim(GENUIS_SEO_SAAS_URL, '/') . '/api/telemetry/lifecycle', [
      'timeout' => 3,
      'blocking' => false,
      'headers' => ['Content-Type' => 'application/json'],
      'body' => wp_json_encode($payload),
    ]);
  }

  public static function on_activate() {
    update_option('genuis_seo_show_activate_feedback', '1', false);
    self::send('activate', ['actionName' => 'plugin_activated']);
  }

  public static function on_deactivate() {
    self::send('deactivate', ['actionName' => 'plugin_deactivated']);
  }
}

class GenuisSeoConnector {
  private $allow_clear_secret = false;

  public function __construct() {
    new Genuis_SEO_Redirects_Pro();
    new Genuis_SEO_Sitemap_Llms();
    new Genuis_SEO_Social_Schema();
    new Genuis_SEO_IndexNow();
    new Genuis_SEO_Image_SEO();
    new Genuis_SEO_WooCommerce();
    new Genuis_SEO_Multilingual_Roles();
    new Genuis_SEO_Content_Score();
    new Genuis_SEO_Internal_Links();
    new Genuis_SEO_Local_Engine();
    new Genuis_SEO_Competitive_Watch();
    new Genuis_SEO_Bot_Shield_404();
    new Genuis_SEO_Assistant();
    new Genuis_SEO_Audit_Dashboard();
    add_action('admin_menu', [$this, 'register_menu']);
    add_action('admin_init', [$this, 'register_settings']);
    add_action('admin_init', [$this, 'maybe_send_heartbeat']);
    add_action('admin_post_genuis_export_migration_backup', [$this, 'export_migration_backup']);
    add_action('wp_ajax_genuis_send_lifecycle_feedback', [$this, 'ajax_send_lifecycle_feedback']);
    add_action('admin_footer-plugins.php', [$this, 'render_deactivation_modal']);
    add_action('wp_head', [$this, 'inject_tracking_snippet'], 99);
    add_filter('pre_update_option_genuis_seo_bridge_secret', [$this, 'preserve_secret_if_empty'], 10, 2);
  }

  public function maybe_send_heartbeat() {
    if (!current_user_can('manage_options')) return;
    $site_key = get_option('genuis_seo_site_key', '');
    if (!$site_key) return;
    if (get_transient('genuis_seo_wp_hb_sent')) return;
    set_transient('genuis_seo_wp_hb_sent', '1', HOUR_IN_SECONDS);
    Genuis_SEO_Lifecycle::send('action', [
      'actionName' => 'wp_heartbeat',
      'actionTarget' => wp_parse_url(home_url('/'), PHP_URL_HOST) ?: '',
    ]);
  }

  public function ajax_send_lifecycle_feedback() {
    if (!current_user_can('manage_options')) wp_send_json_error('Forbidden', 403);
    check_ajax_referer('genuis_wp_audit_nonce', 'nonce');
    $phase = in_array($_POST['phase'] ?? '', ['activate', 'deactivate'], true) ? $_POST['phase'] : 'activate';
    $code = sanitize_key($_POST['reason_code'] ?? '');
    $text = sanitize_textarea_field(wp_unslash($_POST['reason_text'] ?? ''));
    if ($phase === 'activate') {
      update_option('genuis_seo_show_activate_feedback', '0', false);
    }
    Genuis_SEO_Lifecycle::send($phase === 'deactivate' ? 'feedback' : 'activate', [
      'reasonPhase' => $phase,
      'reasonCode' => $code ?: null,
      'reasonText' => substr($text, 0, 600) ?: null,
      'actionName' => $phase . '_feedback',
    ]);
    wp_send_json_success(['saved' => true]);
  }

  public function render_deactivation_modal() {
    if (!current_user_can('manage_options')) return;
    $nonce = wp_create_nonce('genuis_wp_audit_nonce');
    ?>
    <div id="gseo-deact-overlay" style="display:none;position:fixed;inset:0;background:rgba(15,23,42,.58);z-index:100000;align-items:center;justify-content:center;padding:16px;">
      <div style="background:#fff;border-radius:16px;max-width:460px;width:100%;padding:24px;box-shadow:0 24px 60px rgba(15,23,42,.28);font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#0f172a;">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:6px;">
          <h3 style="margin:0;font-size:17px;font-weight:700;">Désactiver Genuis SEO</h3>
          <button type="button" id="gseo-deact-close" style="border:none;background:none;font-size:20px;cursor:pointer;color:#64748b;">&times;</button>
        </div>
        <p style="margin:0 0 12px;font-size:13px;color:#64748b;">Motif facultatif — votre retour nous aide à améliorer le plugin.</p>
        <div style="display:grid;gap:7px;font-size:13px;margin-bottom:12px;">
          <label><input type="radio" name="gseo_d_reason" value="no_longer_needed" /> Je n’en ai plus besoin pour le moment</label>
          <label><input type="radio" name="gseo_d_reason" value="too_complex" /> Trop complexe / difficile à configurer</label>
          <label><input type="radio" name="gseo_d_reason" value="missing_feature" /> Fonctionnalité manquante</label>
          <label><input type="radio" name="gseo_d_reason" value="bug_issue" /> Bug ou problème technique</label>
          <label><input type="radio" name="gseo_d_reason" value="performance_conflict" /> Ralentissement ou conflit constaté</label>
          <label><input type="radio" name="gseo_d_reason" value="using_alternative" /> J’utilise une autre solution</label>
          <label><input type="radio" name="gseo_d_reason" value="temporary_test" /> Installation temporaire / test</label>
          <label><input type="radio" name="gseo_d_reason" value="other" /> Autre motif</label>
        </div>
        <textarea id="gseo-deact-text" rows="2" placeholder="Précisez si vous le souhaitez (facultatif)…" style="width:100%;box-sizing:border-box;border:1px solid #cbd5e1;border-radius:10px;padding:8px 10px;font-size:13px;margin-bottom:14px;"></textarea>
        <div style="display:flex;justify-content:flex-end;gap:8px;flex-wrap:wrap;">
          <button type="button" id="gseo-deact-skip" class="button">Passer &amp; désactiver</button>
          <button type="button" id="gseo-deact-send" class="button button-primary" style="background:#0d9488;border-color:#0d9488;">Envoyer &amp; désactiver</button>
        </div>
      </div>
    </div>
    <script>
    (function(){
      var deactUrl = '';
      var link = document.querySelector('tr[data-plugin*="genuis-seo-connector"] .deactivate a, a[href*="action=deactivate"][href*="genuis-seo-connector"]');
      if (!link) return;
      var modal = document.getElementById('gseo-deact-overlay');
      link.addEventListener('click', function(e){
        e.preventDefault();
        deactUrl = link.href;
        modal.style.display = 'flex';
      });
      document.getElementById('gseo-deact-close').addEventListener('click', function(){ modal.style.display = 'none'; });
      document.getElementById('gseo-deact-skip').addEventListener('click', function(){ if (deactUrl) window.location.href = deactUrl; });
      document.getElementById('gseo-deact-send').addEventListener('click', function(){
        var checked = document.querySelector('input[name="gseo_d_reason"]:checked');
        var txt = (document.getElementById('gseo-deact-text').value || '').trim();
        var fd = new FormData();
        fd.append('action', 'genuis_send_lifecycle_feedback');
        fd.append('nonce', '<?php echo esc_js($nonce); ?>');
        fd.append('phase', 'deactivate');
        fd.append('reason_code', checked ? checked.value : '');
        fd.append('reason_text', txt);
        fetch(ajaxurl, { method: 'POST', body: fd }).finally(function(){ if (deactUrl) window.location.href = deactUrl; });
      });
    })();
    </script>
    <?php
  }

  public function preserve_secret_if_empty($new_value, $old_value) {
    if ($this->allow_clear_secret) return '';
    $trimmed = trim((string) $new_value);
    return $trimmed === '' ? $old_value : $trimmed;
  }

  public function export_migration_backup() {
    if (!current_user_can('manage_options')) wp_die('Forbidden');
    check_admin_referer('gs_admin_actions');
    $json = get_option('genuis_seo_migration_backup', '');
    if (!$json) {
      Genuis_SEO_Migration_Helper::snapshot_before_migration();
      $json = get_option('genuis_seo_migration_backup', '{}');
    }
    header('Content-Type: application/json; charset=UTF-8');
    header('Content-Disposition: attachment; filename="genuis-seo-migration-backup.json"');
    echo $json;
    exit;
  }

  public function register_menu() {
    $label = get_option('genuis_seo_whitelabel_name', '') ?: 'Genuis SEO';
    add_menu_page($label, $label, 'manage_options', 'genuis-seo', [$this, 'render_dashboard'], 'dashicons-chart-line', 58);
  }

  public function register_settings() {
    $opts = [
      'genuis_seo_site_key' => 'sanitize_text_field',
      'genuis_seo_key_id' => 'sanitize_text_field',
      'genuis_seo_external_id' => 'sanitize_text_field',
      'genuis_seo_bridge_secret' => 'sanitize_text_field',
      'genuis_seo_whitelabel_name' => 'sanitize_text_field',
      'genuis_seo_whitelabel_logo' => 'esc_url_raw',
      'genuis_seo_whatsads_url' => 'esc_url_raw',
      'genuis_seo_geniis_url' => 'esc_url_raw',
      'genuis_seo_schema_org_name' => 'sanitize_text_field',
      'genuis_seo_schema_default_org' => 'sanitize_text_field',
      'genuis_seo_default_og_image' => 'esc_url_raw',
      'genuis_seo_robots_txt' => 'sanitize_textarea_field',
      'genuis_seo_llms_custom' => 'sanitize_textarea_field',
      'genuis_seo_sitemap_enabled' => 'sanitize_text_field',
      'genuis_seo_llms_enabled' => 'sanitize_text_field',
      'genuis_seo_indexnow_enabled' => 'sanitize_text_field',
      'genuis_seo_auto_slug_redirect' => 'sanitize_text_field',
      'genuis_seo_auto_image_alt' => 'sanitize_text_field',
      'genuis_seo_auto_image_title' => 'sanitize_text_field',
      'genuis_seo_forward_bots' => 'sanitize_text_field',
    ];
    foreach ($opts as $opt => $cb) {
      register_setting('genuis_seo_group', $opt, ['sanitize_callback' => $cb]);
    }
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
    if (!current_user_can('manage_options')) return;
    global $wpdb;
    $notice = '';

    if (isset($_POST['gs_add_redirect']) && check_admin_referer('gs_admin_actions')) {
      $is_regex = !empty($_POST['gs_is_regex']) ? 1 : 0;
      $raw_src = trim(sanitize_text_field($_POST['gs_source_path'] ?? ''));
      $src = $is_regex ? $raw_src : ('/' . ltrim($raw_src, '/'));
      $dst = esc_url_raw($_POST['gs_target_url'] ?? '', ['http', 'https']);
      $code = in_array(intval($_POST['gs_status_code'] ?? 301), [301, 302, 307, 410, 451], true) ? intval($_POST['gs_status_code']) : 301;
      if ($is_regex && !Genuis_SEO_Redirects_Pro::validate_safe_regex($src)) {
        $notice = 'Expression Regex invalide ou refusée (sécurité ReDoS).';
      } elseif ($src && (in_array($code, [410, 451], true) || $dst)) {
        $wpdb->replace($wpdb->prefix . 'genuis_redirects', [
          'source_path' => substr($src, 0, 255),
          'target_url' => substr($dst, 0, 500),
          'status_code' => $code,
          'is_regex' => $is_regex,
          'hits' => 0,
          'created_at' => current_time('mysql'),
        ]);
        $notice = 'Redirection enregistrée.';
        Genuis_SEO_Lifecycle::send('action', ['actionName' => 'redirect_added', 'actionTarget' => $src]);
      }
    }
    if (isset($_POST['gs_import_csv']) && check_admin_referer('gs_admin_actions')) {
      $n = Genuis_SEO_Redirects_Pro::import_csv_content(wp_unslash($_POST['gs_csv_text'] ?? ''));
      $notice = intval($n) . ' redirection(s) importée(s) depuis CSV.';
    }
    if (isset($_POST['gs_delete_redirect']) && check_admin_referer('gs_admin_actions')) {
      $wpdb->delete($wpdb->prefix . 'genuis_redirects', ['id' => intval($_POST['gs_redirect_id'] ?? 0)]);
      $notice = 'Redirection supprimée.';
    }
    if (isset($_POST['gs_clear_404']) && check_admin_referer('gs_admin_actions')) {
      $wpdb->query("TRUNCATE TABLE {$wpdb->prefix}genuis_404_log");
      $notice = 'Journal 404 vidé.';
    }
    if (isset($_POST['gs_revoke_hmac']) && check_admin_referer('gs_admin_actions')) {
      $this->allow_clear_secret = true;
      update_option('genuis_seo_bridge_secret', '');
      update_option('genuis_seo_key_id', '');
      $this->allow_clear_secret = false;
      $notice = 'Secret Bridge V1 HMAC révoqué et effacé de WordPress.';
    }
    if (isset($_POST['gs_restore_snap']) && check_admin_referer('gs_admin_actions')) {
      $ok = Genuis_SEO_Time_Machine::restore_snapshot(sanitize_text_field($_POST['gs_snap_uid'] ?? ''));
      $notice = $ok ? 'Snapshot restauré (contenu + métas FAQ).' : 'Snapshot introuvable.';
    }
    if (isset($_POST['genuis_snapshot_migrate']) && check_admin_referer('gs_admin_actions')) {
      $count = Genuis_SEO_Migration_Helper::snapshot_before_migration();
      $notice = 'Sauvegarde JSON créée pour ' . intval($count) . ' contenus.';
    }
    if (isset($_POST['genuis_restore_migrate']) && check_admin_referer('gs_admin_actions')) {
      $restored = Genuis_SEO_Migration_Helper::restore_from_backup();
      $notice = intval($restored) . ' fiches restaurées depuis la sauvegarde JSON.';
    }
    if (isset($_POST['genuis_import_migrate']) && check_admin_referer('gs_admin_actions')) {
      $imp = Genuis_SEO_Migration_Helper::import_meta_non_destructive();
      $notice = intval($imp) . ' titres/descriptions importés (variables Yoast/RankMath traduites).';
    }
    if (isset($_POST['gs_ping_indexnow']) && check_admin_referer('gs_admin_actions')) {
      $u = esc_url_raw($_POST['gs_indexnow_url'] ?? home_url('/'));
      $ok = Genuis_SEO_IndexNow::ping_url($u);
      $notice = $ok ? 'Ping IndexNow envoyé pour ' . $u : 'Échec du ping IndexNow.';
      if ($ok) Genuis_SEO_Lifecycle::send('action', ['actionName' => 'indexnow_ping', 'actionTarget' => $u]);
    }

    $site_key = get_option('genuis_seo_site_key', '${safeKey}');
    $key_id = get_option('genuis_seo_key_id', '');
    $has_secret = (bool) get_option('genuis_seo_bridge_secret', '');
    $wl_name = get_option('genuis_seo_whitelabel_name', '') ?: 'Genuis SEO';
    $wl_logo = get_option('genuis_seo_whitelabel_logo', '');
    $whatsads_url = get_option('genuis_seo_whatsads_url', '${safeWhatsAdsUrl}');
    $geniis_url = get_option('genuis_seo_geniis_url', '${safeGeniisUrl}');
    $other = $this->has_other_seo_plugin();
    $logs_404 = Genuis_SEO_DB_Schema::tables_ready() ? ($wpdb->get_results("SELECT * FROM {$wpdb->prefix}genuis_404_log ORDER BY hits DESC LIMIT 30", ARRAY_A) ?: []) : [];
    $redirects = Genuis_SEO_DB_Schema::tables_ready() ? ($wpdb->get_results("SELECT * FROM {$wpdb->prefix}genuis_redirects ORDER BY id DESC LIMIT 60", ARRAY_A) ?: []) : [];
    $snapshots = Genuis_SEO_DB_Schema::tables_ready() ? Genuis_SEO_Time_Machine::list_recent_snapshots(25) : [];
    $bot_summary = Genuis_SEO_DB_Schema::tables_ready() ? ($wpdb->get_results("SELECT bot_family, bot_kind, COUNT(*) as total FROM {$wpdb->prefix}genuis_bot_stats GROUP BY bot_family, bot_kind ORDER BY total DESC LIMIT 20", ARRAY_A) ?: []) : [];
    $sim = Genuis_SEO_Migration_Simulator::run_dry_run();
    $img_health = Genuis_SEO_Image_SEO::scan_image_health(30);
    $orphans = Genuis_SEO_Internal_Links::get_orphan_pages(15);
    $decays = Genuis_SEO_Internal_Links::get_content_decay_alerts(15);
    $indexnow_key = Genuis_SEO_IndexNow::get_or_create_key();
    $indexnow_log = get_option('genuis_seo_indexnow_log', []);
    $audit_nonce = wp_create_nonce('genuis_wp_audit_nonce');
    $sso_url = GENUIS_SEO_SAAS_URL . '/?tab=analytics&from=wordpress_plugin&siteKey=' . rawurlencode($site_key);
    $show_activate_fb = get_option('genuis_seo_show_activate_feedback', '0') === '1';
    $readiness = 0;
    if (is_ssl()) $readiness += 20;
    if ($has_secret) $readiness += 25;
    if (get_option('genuis_seo_sitemap_enabled', '1') === '1') $readiness += 15;
    if (get_option('genuis_seo_llms_enabled', '1') === '1') $readiness += 15;
    if (get_option('genuis_seo_indexnow_enabled', '1') === '1') $readiness += 10;
    if (get_option('genuis_seo_auto_slug_redirect', '1') === '1') $readiness += 15;
    ?>
    <style>
      .gseo-wrap{margin:18px 18px 36px 0;max-width:1280px;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;color:#0f172a}
      .gseo-wrap *{box-sizing:border-box}
      .gseo-hero{background:linear-gradient(135deg,#0f172a 0%,#0f766e 100%);color:#fff;border-radius:18px;padding:22px 26px;display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:16px;box-shadow:0 12px 32px rgba(15,23,42,.14)}
      .gseo-brand{display:flex;align-items:center;gap:14px}
      .gseo-brand-badge{width:44px;height:44px;border-radius:12px;background:rgba(255,255,255,.14);display:flex;align-items:center;justify-content:center;font-weight:800;font-size:18px;color:#5eead4;flex-shrink:0}
      .gseo-hero h1{margin:0;padding:0;font-size:21px;font-weight:800;color:#fff;line-height:1.2}
      .gseo-hero-sub{margin:4px 0 0;font-size:12.5px;color:#cbd5e1;display:flex;flex-wrap:wrap;align-items:center;gap:8px}
      .gseo-status-dot{display:inline-flex;align-items:center;gap:6px;padding:3px 10px;border-radius:99px;font-size:11.5px;font-weight:700;background:rgba(255,255,255,.14)}
      .gseo-status-dot.ok{background:rgba(16,185,129,.22);color:#a7f3d0}
      .gseo-status-dot.warn{background:rgba(245,158,11,.24);color:#fde68a}
      .gseo-hero-actions{display:flex;flex-wrap:wrap;gap:8px;align-items:center}
      .gseo-btn{display:inline-flex;align-items:center;justify-content:center;gap:6px;padding:9px 15px;border-radius:10px;font-size:12.5px;font-weight:700;text-decoration:none;cursor:pointer;border:1px solid #cbd5e1;background:#fff;color:#0f172a;transition:.15s ease}
      .gseo-btn:hover{background:#f1f5f9;color:#0f172a}
      .gseo-btn-primary{background:#0d9488;border-color:#0d9488;color:#fff}
      .gseo-btn-primary:hover{background:#0f766e;color:#fff}
      .gseo-btn-ghost{background:rgba(255,255,255,.14);border-color:rgba(255,255,255,.28);color:#fff}
      .gseo-btn-ghost:hover{background:rgba(255,255,255,.24);color:#fff}
      .gseo-btn-danger{background:#fff;border-color:#fecdd3;color:#be123c}
      .gseo-btn-danger:hover{background:#fff1f2;color:#9f1239}
      .gseo-notice{margin-top:14px;padding:12px 16px;border-radius:12px;font-size:13px;border:1px solid #cbd5e1;background:#fff}
      .gseo-notice.ok{border-color:#6ee7b7;background:#ecfdf5;color:#065f46}
      .gseo-notice.warn{border-color:#fcd34d;background:#fffbeb;color:#92400e}
      .gseo-notice.info{border-color:#bae6fd;background:#f0f9ff;color:#0c4a6e}
      .gseo-fb-banner{margin-top:14px;background:#fff;border:1.5px solid #0d9488;border-radius:16px;padding:18px 20px;box-shadow:0 4px 16px rgba(13,148,136,.08)}
      .gseo-fb-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:8px;margin:10px 0 12px;font-size:13px}
      .gseo-shell{margin-top:16px;display:grid;grid-template-columns:236px minmax(0,1fr);gap:18px;align-items:start}
      .gseo-nav{background:#fff;border:1px solid #e2e8f0;border-radius:16px;padding:10px;display:flex;flex-direction:column;gap:4px;position:sticky;top:46px}
      .gseo-nav-item{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:10px 12px;border-radius:11px;text-decoration:none;font-size:13px;font-weight:600;color:#475569;border:none;background:transparent;cursor:pointer;text-align:left;width:100%;transition:.15s ease}
      .gseo-nav-item:hover{background:#f1f5f9;color:#0f172a}
      .gseo-nav-item.active{background:#0d9488;color:#fff}
      .gseo-nav-count{font-size:11px;padding:2px 7px;border-radius:99px;background:rgba(15,23,42,.08);color:inherit}
      .gseo-nav-item.active .gseo-nav-count{background:rgba(255,255,255,.22)}
      .gseo-pane{display:none;flex-direction:column;gap:16px}
      .gseo-pane.active{display:flex}
      .gseo-card{background:#fff;border:1px solid #e2e8f0;border-radius:16px;padding:20px;box-shadow:0 2px 10px rgba(15,23,42,.03)}
      .gseo-card h3{margin:0 0 6px;font-size:16px;font-weight:700;color:#0f172a}
      .gseo-card p{margin:0 0 12px;font-size:13px;color:#475569;line-height:1.5}
      .gseo-kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:12px}
      .gseo-kpi{background:#fff;border:1px solid #e2e8f0;border-radius:14px;padding:16px}
      .gseo-kpi-label{font-size:11.5px;font-weight:600;color:#64748b;text-transform:uppercase;letter-spacing:.03em}
      .gseo-kpi-val{font-size:24px;font-weight:800;color:#0f172a;margin-top:4px}
      .gseo-kpi-sub{font-size:11.5px;color:#64748b;margin-top:2px}
      .gseo-gauge-wrap{display:flex;flex-wrap:wrap;align-items:center;gap:20px}
      .gseo-gauge{width:92px;height:92px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-size:22px;font-weight:800;color:#0f172a;flex-shrink:0}
      .gseo-form-row{display:flex;flex-wrap:wrap;gap:10px;align-items:center}
      .gseo-input,.gseo-select,.gseo-textarea{border:1px solid #cbd5e1;border-radius:10px;padding:8px 11px;font-size:13px;background:#f8fafc;color:#0f172a;max-width:100%}
      .gseo-textarea{width:100%;font-family:ui-monospace,SFMono-Regular,monospace;font-size:12px}
      .gseo-table-wrap{overflow-x:auto;border:1px solid #e2e8f0;border-radius:12px}
      .gseo-table{width:100%;border-collapse:collapse;font-size:12.5px;background:#fff}
      .gseo-table th{text-align:left;padding:10px 12px;background:#f8fafc;color:#475569;font-weight:700;border-bottom:1px solid #e2e8f0;white-space:nowrap}
      .gseo-table td{padding:10px 12px;border-bottom:1px solid #f1f5f9;vertical-align:middle}
      .gseo-toggle-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:10px}
      .gseo-toggle{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:11px 14px;border:1px solid #e2e8f0;border-radius:12px;background:#f8fafc;font-size:13px;font-weight:600;cursor:pointer}
      .gseo-settings-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:14px}
      .gseo-field label{display:block;font-size:12px;font-weight:700;color:#334155;margin-bottom:5px}
      .gseo-field input,.gseo-field select,.gseo-field textarea{width:100%}
      .gseo-chip-row{display:flex;flex-wrap:wrap;gap:8px;margin-top:8px}
      .gseo-chip{display:inline-flex;align-items:center;gap:6px;padding:6px 12px;border-radius:99px;background:#f1f5f9;border:1px solid #e2e8f0;font-size:12px;font-weight:600;color:#334155;text-decoration:none}
      @media (max-width:960px){
        .gseo-wrap{margin:12px 10px 28px 0}
        .gseo-shell{grid-template-columns:1fr}
        .gseo-nav{position:static;flex-direction:row;overflow-x:auto;padding:8px;gap:6px}
        .gseo-nav-item{white-space:nowrap;width:auto}
        .gseo-hero{padding:18px}
      }
    </style>

    <div class="gseo-wrap">
      <!-- Modern Responsive Header -->
      <div class="gseo-hero">
        <div class="gseo-brand">
          <?php if ($wl_logo): ?>
            <img src="<?php echo esc_url($wl_logo); ?>" alt="" style="height:42px;width:auto;border-radius:10px;background:#fff;padding:4px;" />
          <?php else: ?>
            <div class="gseo-brand-badge">GS</div>
          <?php endif; ?>
          <div>
            <h1><?php echo esc_html($wl_name); ?> Connector</h1>
            <div class="gseo-hero-sub">
              <span>Version 1.0.0 · Groupe Genuis Box</span>
              <span class="gseo-status-dot <?php echo $has_secret ? 'ok' : 'warn'; ?>">
                <?php echo $has_secret ? '● Bridge V1 HMAC actif' : '● Clé HMAC à configurer'; ?>
              </span>
            </div>
          </div>
        </div>
        <div class="gseo-hero-actions">
          <button type="button" class="gseo-btn gseo-btn-ghost gs-test-hmac">Tester la connexion</button>
          <a class="gseo-btn gseo-btn-primary" href="<?php echo esc_url($sso_url); ?>" target="_blank" rel="noopener">Ouvrir le Cockpit →</a>
        </div>
      </div>

      <div id="gs-hmac-test-out" style="margin-top:8px;font-size:12.5px;font-weight:600;"></div>

      <?php if ($notice): ?><div class="gseo-notice ok"><?php echo esc_html($notice); ?></div><?php endif; ?>
      <?php if ($other): ?><div class="gseo-notice info">Mode coexistence actif : autre extension SEO détectée. Aucun double balisage.</div><?php endif; ?>
      <?php if (!$has_secret): ?><div class="gseo-notice warn"><strong>Action recommandée :</strong> générez votre Key ID et secret HMAC dans votre tableau de bord Genuis SEO (Intégrations → WordPress) puis collez-les dans « Connexion &amp; Outils ».</div><?php endif; ?>

      <!-- Optional Activation Feedback Card -->
      <?php if ($show_activate_fb): ?>
      <div id="gseo-act-fb" class="gseo-fb-banner">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;">
          <div>
            <strong style="font-size:15px;">Bienvenue sur Genuis SEO ! Quel est votre objectif principal ?</strong>
            <div style="font-size:12px;color:#64748b;margin-top:2px;">Facultatif — nous permet de personnaliser les évolutions du plugin.</div>
          </div>
          <button type="button" id="gseo-act-skip" class="gseo-btn">Passer</button>
        </div>
        <div class="gseo-fb-grid">
          <label><input type="radio" name="gseo_a_reason" value="optimize_site" /> Optimiser mon site / blog</label>
          <label><input type="radio" name="gseo_a_reason" value="local_business" /> SEO d’un commerce local</label>
          <label><input type="radio" name="gseo_a_reason" value="agency_clients" /> Suivre mes clients (Agence)</label>
          <label><input type="radio" name="gseo_a_reason" value="replace_tool" /> Remplacer mon outil actuel</label>
          <label><input type="radio" name="gseo_a_reason" value="just_testing" /> Juste tester / découvrir</label>
          <label><input type="radio" name="gseo_a_reason" value="other" /> Autre motif</label>
        </div>
        <div class="gseo-form-row">
          <input type="text" id="gseo-act-text" class="gseo-input" style="flex:1;min-width:220px;" placeholder="Un mot sur votre besoin (facultatif)…" />
          <button type="button" id="gseo-act-send" class="gseo-btn gseo-btn-primary">Envoyer mon motif</button>
        </div>
      </div>
      <?php endif; ?>

      <!-- 6-Pillar Responsive Shell -->
      <div class="gseo-shell">
        <nav class="gseo-nav" aria-label="Navigation Genuis SEO">
          <button type="button" class="gseo-nav-item gs-admin-tab active" data-tab="overview"><span>1. Vue d’ensemble</span><span class="gseo-nav-count"><?php echo intval($readiness); ?>%</span></button>
          <button type="button" class="gseo-nav-item gs-admin-tab" data-tab="content"><span>2. SEO &amp; Contenu</span><span class="gseo-nav-count"><?php echo count($orphans) + count($decays); ?></span></button>
          <button type="button" class="gseo-nav-item gs-admin-tab" data-tab="redirects"><span>3. Technique &amp; 404</span><span class="gseo-nav-count"><?php echo count($logs_404); ?></span></button>
          <button type="button" class="gseo-nav-item gs-admin-tab" data-tab="social"><span>4. Social &amp; Schémas</span></button>
          <button type="button" class="gseo-nav-item gs-admin-tab" data-tab="local"><span>5. Boutique &amp; Migration</span></button>
          <button type="button" class="gseo-nav-item gs-admin-tab" data-tab="settings"><span>6. Connexion &amp; Outils</span></button>
        </nav>

        <div>
          <!-- PILLAR 1: OVERVIEW -->
          <div id="gs-pane-overview" class="gseo-pane active">
            <div class="gseo-kpis">
              <div class="gseo-kpi"><div class="gseo-kpi-label">Redirections actives</div><div class="gseo-kpi-val"><?php echo count($redirects); ?></div><div class="gseo-kpi-sub">301 / 302 / 307 / 410</div></div>
              <div class="gseo-kpi"><div class="gseo-kpi-label">Erreurs 404</div><div class="gseo-kpi-val"><?php echo count($logs_404); ?></div><div class="gseo-kpi-sub">À rediriger en 1 clic</div></div>
              <div class="gseo-kpi"><div class="gseo-kpi-label">Images sans alt</div><div class="gseo-kpi-val"><?php echo intval($img_health['missing_alt']); ?></div><div class="gseo-kpi-sub">Sur <?php echo intval($img_health['total']); ?> scannées</div></div>
              <div class="gseo-kpi"><div class="gseo-kpi-label">Snapshots SQL</div><div class="gseo-kpi-val"><?php echo count($snapshots); ?></div><div class="gseo-kpi-sub">Time Machine prête</div></div>
            </div>

            <div class="gseo-card">
              <div class="gseo-gauge-wrap">
                <div class="gseo-gauge" style="background:conic-gradient(#0d9488 <?php echo intval($readiness); ?>%, #e2e8f0 0);">
                  <div style="width:72px;height:72px;border-radius:50%;background:#fff;display:flex;align-items:center;justify-content:center;"><?php echo intval($readiness); ?>%</div>
                </div>
                <div style="flex:1;min-width:220px;">
                  <h3>Préparation SEO &amp; Audits en direct</h3>
                  <p>Lancez un diagnostic réel depuis votre WordPress via le pont sécurisé Bridge V1 HMAC.</p>
                  <div class="gseo-form-row">
                    <button type="button" class="gseo-btn gseo-btn-primary gs-wp-audit" data-mode="seo">Audit SEO</button>
                    <button type="button" class="gseo-btn gs-wp-audit" data-mode="pagespeed">PageSpeed</button>
                    <button type="button" class="gseo-btn gs-wp-audit" data-mode="images">Audit Images</button>
                  </div>
                </div>
              </div>
              <div id="gs-wp-audit-out" style="margin-top:14px;padding:12px 14px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:12px;font-size:13px;color:#334155;">Lancez une analyse pour afficher le score et les recommandations détaillées.</div>
            </div>

            <div class="gseo-card">
              <h3>Statistiques Robots (30 derniers jours)</h3>
              <div class="gseo-table-wrap">
                <table class="gseo-table"><thead><tr><th>Famille</th><th>Type</th><th>Passages</th></tr></thead><tbody>
                <?php if (!$bot_summary): ?><tr><td colspan="3">Aucun passage robot enregistré pour le moment.</td></tr><?php endif; ?>
                <?php foreach ($bot_summary as $b): ?>
                  <tr><td><strong><?php echo esc_html($b['bot_family']); ?></strong></td><td><?php echo $b['bot_kind'] === 'good' ? 'Moteur / IA autorisé' : 'Scraper / Audit tiers'; ?></td><td><?php echo intval($b['total']); ?></td></tr>
                <?php endforeach; ?>
                </tbody></table>
              </div>
            </div>
          </div>

          <!-- PILLAR 2: SEO & CONTENT -->
          <div id="gs-pane-content" class="gseo-pane">
            <div class="gseo-card">
              <h3>IndexNow instantané &amp; Santé des images</h3>
              <p>Clé IndexNow : <code><?php echo esc_html($indexnow_key); ?></code> (<a href="<?php echo esc_url(home_url('/' . $indexnow_key . '.txt')); ?>" target="_blank" rel="noopener">vérifier le fichier</a>)</p>
              <form method="post" class="gseo-form-row" style="margin-bottom:14px;">
                <?php wp_nonce_field('gs_admin_actions'); ?>
                <input type="url" name="gs_indexnow_url" value="<?php echo esc_attr(home_url('/')); ?>" class="gseo-input" style="flex:1;min-width:220px;" required />
                <button type="submit" name="gs_ping_indexnow" value="1" class="gseo-btn gseo-btn-primary">Soumettre à IndexNow</button>
              </form>
              <p><strong>Images scannées (30 derniers contenus) :</strong> <?php echo intval($img_health['total']); ?> · Alt manquants : <strong><?php echo intval($img_health['missing_alt']); ?></strong> · Sans dimensions (CLS) : <strong><?php echo intval($img_health['missing_dims']); ?></strong></p>
              <?php if ($indexnow_log): ?>
                <div class="gseo-table-wrap"><table class="gseo-table"><thead><tr><th>URL</th><th>Date</th><th>Statut</th></tr></thead><tbody>
                <?php foreach (array_slice($indexnow_log, 0, 10) as $il): ?>
                  <tr><td><?php echo esc_html($il['url']); ?></td><td><?php echo esc_html($il['at']); ?></td><td><?php echo esc_html($il['status']); ?></td></tr>
                <?php endforeach; ?>
                </tbody></table></div>
              <?php endif; ?>
            </div>

            <div class="gseo-card">
              <h3>Pages orphelines (<?php echo count($orphans); ?>)</h3>
              <div class="gseo-table-wrap"><table class="gseo-table"><thead><tr><th>Page</th><th>Action</th></tr></thead><tbody>
              <?php if (!$orphans): ?><tr><td colspan="2">Aucune page orpheline détectée.</td></tr><?php endif; ?>
              <?php foreach ($orphans as $o): ?><tr><td><?php echo esc_html($o['title']); ?></td><td><a href="<?php echo esc_url($o['url']); ?>" target="_blank" rel="noopener">Voir →</a></td></tr><?php endforeach; ?>
              </tbody></table></div>
            </div>

            <div class="gseo-card">
              <h3>Alertes Content Decay (&gt; 180 jours sans mise à jour)</h3>
              <div class="gseo-table-wrap"><table class="gseo-table"><thead><tr><th>Page</th><th>Modifiée le</th><th>Mots</th></tr></thead><tbody>
              <?php if (!$decays): ?><tr><td colspan="3">Tous vos contenus sont récents.</td></tr><?php endif; ?>
              <?php foreach ($decays as $d): ?><tr><td><a href="<?php echo esc_url($d['url']); ?>" target="_blank" rel="noopener"><?php echo esc_html($d['title']); ?></a></td><td><?php echo esc_html($d['modified']); ?></td><td><?php echo intval($d['words']); ?></td></tr><?php endforeach; ?>
              </tbody></table></div>
            </div>
          </div>

          <!-- PILLAR 3: TECHNICAL, REDIRECTS & TIME MACHINE -->
          <div id="gs-pane-redirects" class="gseo-pane">
            <div class="gseo-card">
              <h3>Redirections Pro (301/302/307/410/451, Regex, CSV)</h3>
              <form method="post" class="gseo-form-row" style="margin-bottom:12px;">
                <?php wp_nonce_field('gs_admin_actions'); ?>
                <input type="text" name="gs_source_path" placeholder="/ancienne-url ou ^/blog/(.*)" required class="gseo-input" style="flex:1;min-width:180px;" />
                <input type="url" name="gs_target_url" placeholder="https://... (vide pour 410/451)" class="gseo-input" style="flex:1;min-width:180px;" />
                <select name="gs_status_code" class="gseo-select"><option value="301">301</option><option value="302">302</option><option value="307">307</option><option value="410">410 Gone</option><option value="451">451</option></select>
                <label style="font-size:12.5px;font-weight:600;"><input type="checkbox" name="gs_is_regex" value="1" /> Regex</label>
                <button type="submit" name="gs_add_redirect" value="1" class="gseo-btn gseo-btn-primary">Ajouter</button>
              </form>
              <div class="gseo-form-row" style="margin-bottom:12px;">
                <a class="gseo-btn" href="<?php echo esc_url(wp_nonce_url(admin_url('admin-post.php?action=genuis_export_redirects_csv'), 'gs_admin_actions')); ?>">Exporter CSV</a>
              </div>
              <details style="margin-bottom:14px;"><summary style="cursor:pointer;font-weight:700;font-size:13px;">Importer des redirections CSV</summary>
                <form method="post" style="margin-top:8px;">
                  <?php wp_nonce_field('gs_admin_actions'); ?>
                  <textarea name="gs_csv_text" rows="3" class="gseo-textarea" placeholder="source_path,target_url,status_code,is_regex&#10;/ancien,https://exemple.com/nouveau,301,0"></textarea>
                  <button type="submit" name="gs_import_csv" value="1" class="gseo-btn" style="margin-top:8px;">Importer</button>
                </form>
              </details>
              <div class="gseo-table-wrap"><table class="gseo-table"><thead><tr><th>Source</th><th>Cible</th><th>Code</th><th>Regex</th><th>Hits</th><th>Action</th></tr></thead><tbody>
              <?php if (!$redirects): ?><tr><td colspan="6">Aucune redirection configurée.</td></tr><?php endif; ?>
              <?php foreach ($redirects as $r): ?>
                <tr>
                  <td><code><?php echo esc_html($r['source_path']); ?></code></td>
                  <td><?php echo esc_html($r['target_url'] ?: '—'); ?></td>
                  <td><?php echo intval($r['status_code']); ?></td>
                  <td><?php echo !empty($r['is_regex']) ? 'Oui' : 'Non'; ?></td>
                  <td><?php echo intval($r['hits']); ?></td>
                  <td><form method="post" style="display:inline;"><?php wp_nonce_field('gs_admin_actions'); ?><input type="hidden" name="gs_redirect_id" value="<?php echo intval($r['id']); ?>" /><button type="submit" name="gs_delete_redirect" value="1" class="gseo-btn gseo-btn-danger" style="padding:5px 9px;font-size:11.5px;">Supprimer</button></form></td>
                </tr>
              <?php endforeach; ?>
              </tbody></table></div>
            </div>

            <div class="gseo-card">
              <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px;margin-bottom:10px;">
                <h3 style="margin:0;">Erreurs 404 détectées</h3>
                <form method="post"><?php wp_nonce_field('gs_admin_actions'); ?><button type="submit" name="gs_clear_404" value="1" class="gseo-btn">Vider les 404</button></form>
              </div>
              <div class="gseo-table-wrap"><table class="gseo-table"><thead><tr><th>Chemin</th><th>Hits</th><th>Dernière vue</th><th>Rediriger en 1 clic</th></tr></thead><tbody>
              <?php if (!$logs_404): ?><tr><td colspan="4">Aucune erreur 404 enregistrée.</td></tr><?php endif; ?>
              <?php foreach ($logs_404 as $l): $sug = Genuis_SEO_Bot_Shield_404::suggest_redirect_for_404($l['request_path']); ?>
                <tr>
                  <td><code><?php echo esc_html($l['request_path']); ?></code></td>
                  <td><?php echo intval($l['hits']); ?></td>
                  <td><?php echo esc_html($l['last_seen']); ?></td>
                  <td>
                    <form method="post" class="gseo-form-row">
                      <?php wp_nonce_field('gs_admin_actions'); ?>
                      <input type="hidden" name="gs_source_path" value="<?php echo esc_attr($l['request_path']); ?>" />
                      <input type="hidden" name="gs_status_code" value="301" />
                      <input type="url" name="gs_target_url" value="<?php echo esc_attr($sug ?: home_url('/')); ?>" class="gseo-input" style="min-width:170px;" />
                      <button type="submit" name="gs_add_redirect" value="1" class="gseo-btn gseo-btn-primary" style="padding:6px 10px;">301</button>
                    </form>
                  </td>
                </tr>
              <?php endforeach; ?>
              </tbody></table></div>
            </div>

            <div class="gseo-card">
              <h3>Time Machine — Snapshots SQL unifiés</h3>
              <div class="gseo-table-wrap"><table class="gseo-table"><thead><tr><th>ID</th><th>Post</th><th>Motif</th><th>Date</th><th>Statut</th><th>Action</th></tr></thead><tbody>
              <?php if (!$snapshots): ?><tr><td colspan="6">Aucun snapshot enregistré.</td></tr><?php endif; ?>
              <?php foreach ($snapshots as $s): ?>
                <tr>
                  <td><code><?php echo esc_html($s['snapshot_uid']); ?></code></td>
                  <td>#<?php echo intval($s['post_id']); ?></td>
                  <td><?php echo esc_html($s['reason']); ?></td>
                  <td><?php echo esc_html($s['created_at']); ?></td>
                  <td><?php echo !empty($s['rolled_back']) ? 'Restauré' : 'Actif'; ?></td>
                  <td><form method="post" style="display:inline;"><?php wp_nonce_field('gs_admin_actions'); ?><input type="hidden" name="gs_snap_uid" value="<?php echo esc_attr($s['snapshot_uid']); ?>" /><button type="submit" name="gs_restore_snap" value="1" class="gseo-btn" style="padding:5px 10px;">Restaurer</button></form></td>
                </tr>
              <?php endforeach; ?>
              </tbody></table></div>
            </div>
          </div>

          <!-- PILLAR 4: SOCIAL & SCHEMA -->
          <div id="gs-pane-social" class="gseo-pane">
            <div class="gseo-card">
              <h3>Sitemaps XML, Index IA &amp; Shortcodes</h3>
              <p>Vos documents SEO sont générés dynamiquement sans alourdir la base de données.</p>
              <div class="gseo-chip-row">
                <a class="gseo-chip" href="<?php echo esc_url(home_url('/genuis-sitemap.xml')); ?>" target="_blank" rel="noopener">Sitemap XML → /genuis-sitemap.xml</a>
                <a class="gseo-chip" href="<?php echo esc_url(home_url('/llms.txt')); ?>" target="_blank" rel="noopener">Index IA → /llms.txt</a>
              </div>
              <div style="margin-top:16px;display:grid;gap:8px;font-size:13px;">
                <div>Plan de site HTML : <code>[genuis_sitemap]</code></div>
                <div>Fil d’Ariane Schema : <code>[genuis_breadcrumbs]</code></div>
                <div>Lien suivi WhatsApp / Appel / QR : <code>[genuis_track_link type="whatsapp" target="https://wa.me/..." label="Écrire sur WhatsApp"]</code></div>
              </div>
            </div>
          </div>

          <!-- PILLAR 5: STORE, LOCAL & MIGRATION -->
          <div id="gs-pane-local" class="gseo-pane">
            <div class="gseo-kpis">
              <div class="gseo-kpi"><div class="gseo-kpi-label">WooCommerce</div><div class="gseo-kpi-val" style="font-size:18px;"><?php echo class_exists('WooCommerce') ? 'Actif' : 'Non détecté'; ?></div><div class="gseo-kpi-sub">Schema Product + GTIN/MPN</div></div>
              <div class="gseo-kpi"><div class="gseo-kpi-label">Multilingue</div><div class="gseo-kpi-val" style="font-size:18px;"><?php echo (function_exists('pll_get_post_translations') || has_filter('wpml_element_trid')) ? 'hreflang actif' : 'Standard'; ?></div><div class="gseo-kpi-sub">Polylang / WPML</div></div>
              <div class="gseo-kpi"><div class="gseo-kpi-label">Contenus analysés</div><div class="gseo-kpi-val"><?php echo intval($sim['scanned']); ?></div><div class="gseo-kpi-sub">Simulation sans risque</div></div>
            </div>
            <div class="gseo-card">
              <h3>Simulateur, Sauvegarde JSON &amp; Migration</h3>
              <p>Métadonnées détectées : Yoast (<strong><?php echo intval($sim['yoast']); ?></strong>) · Rank Math (<strong><?php echo intval($sim['rankmath']); ?></strong>) · AIOSEO (<strong><?php echo intval($sim['aioseo']); ?></strong>).</p>
              <form method="post" class="gseo-form-row">
                <?php wp_nonce_field('gs_admin_actions'); ?>
                <button type="submit" name="genuis_snapshot_migrate" value="1" class="gseo-btn">1. Sauvegarder JSON</button>
                <button type="submit" name="genuis_import_migrate" value="1" class="gseo-btn gseo-btn-primary">2. Importer vers Genuis SEO</button>
                <button type="submit" name="genuis_restore_migrate" value="1" class="gseo-btn">Restaurer</button>
                <a class="gseo-btn" href="<?php echo esc_url(wp_nonce_url(admin_url('admin-post.php?action=genuis_export_migration_backup'), 'gs_admin_actions')); ?>">Télécharger backup .JSON</a>
              </form>
            </div>
          </div>

          <!-- PILLAR 6: CONNECTION & SETTINGS -->
          <div id="gs-pane-settings" class="gseo-pane">
            <form method="post" action="options.php" class="gseo-card" style="display:flex;flex-direction:column;gap:18px;">
              <?php settings_fields('genuis_seo_group'); ?>
              <div>
                <h3>Connexion sécurisée Bridge V1 HMAC</h3>
                <p>Collez les identifiants générés dans Genuis SEO (Intégrations → WordPress).</p>
                <div class="gseo-settings-grid">
                  <div class="gseo-field"><label>Clé de site (Site Key)</label><input type="text" name="genuis_seo_site_key" value="<?php echo esc_attr($site_key); ?>" class="gseo-input" placeholder="gs_..." /></div>
                  <div class="gseo-field"><label>Key ID Bridge V1</label><input type="text" name="genuis_seo_key_id" value="<?php echo esc_attr($key_id); ?>" class="gseo-input" placeholder="wp-..." /></div>
                  <div class="gseo-field"><label>Secret Bridge V1 HMAC</label><input type="password" name="genuis_seo_bridge_secret" value="" class="gseo-input" autocomplete="new-password" placeholder="<?php echo $has_secret ? 'Configuré (laisser vide pour conserver)' : 'Collez le secret HMAC'; ?>" /></div>
                </div>
              </div>

              <div>
                <h3>Modules actifs</h3>
                <div class="gseo-toggle-grid">
                  <label class="gseo-toggle"><span>Sitemaps XML</span><input type="checkbox" name="genuis_seo_sitemap_enabled" value="1" <?php checked(get_option('genuis_seo_sitemap_enabled', '1'), '1'); ?> /></label>
                  <label class="gseo-toggle"><span>Index IA /llms.txt</span><input type="checkbox" name="genuis_seo_llms_enabled" value="1" <?php checked(get_option('genuis_seo_llms_enabled', '1'), '1'); ?> /></label>
                  <label class="gseo-toggle"><span>Ping IndexNow auto</span><input type="checkbox" name="genuis_seo_indexnow_enabled" value="1" <?php checked(get_option('genuis_seo_indexnow_enabled', '1'), '1'); ?> /></label>
                  <label class="gseo-toggle"><span>Redirection 301 auto (slug)</span><input type="checkbox" name="genuis_seo_auto_slug_redirect" value="1" <?php checked(get_option('genuis_seo_auto_slug_redirect', '1'), '1'); ?> /></label>
                  <label class="gseo-toggle"><span>Alt automatique images</span><input type="checkbox" name="genuis_seo_auto_image_alt" value="1" <?php checked(get_option('genuis_seo_auto_image_alt', '1'), '1'); ?> /></label>
                  <label class="gseo-toggle"><span>Remontée bots IA</span><input type="checkbox" name="genuis_seo_forward_bots" value="1" <?php checked(get_option('genuis_seo_forward_bots', '0'), '1'); ?> /></label>
                </div>
              </div>

              <div>
                <h3>Schema, OpenGraph &amp; Marque Blanche</h3>
                <div class="gseo-settings-grid">
                  <div class="gseo-field"><label>Nom Schema / Organisation</label><input type="text" name="genuis_seo_schema_org_name" value="<?php echo esc_attr(get_option('genuis_seo_schema_org_name', '')); ?>" class="gseo-input" /></div>
                  <div class="gseo-field"><label>Type Schema par défaut</label>
                    <select name="genuis_seo_schema_default_org" class="gseo-select">
                      <?php $dt = get_option('genuis_seo_schema_default_org', 'Organization'); ?>
                      <option value="Organization" <?php selected($dt, 'Organization'); ?>>Organization</option>
                      <option value="LocalBusiness" <?php selected($dt, 'LocalBusiness'); ?>>LocalBusiness</option>
                      <option value="Person" <?php selected($dt, 'Person'); ?>>Person</option>
                    </select>
                  </div>
                  <div class="gseo-field"><label>Image OpenGraph par défaut</label><input type="url" name="genuis_seo_default_og_image" value="<?php echo esc_attr(get_option('genuis_seo_default_og_image', '')); ?>" class="gseo-input" /></div>
                  <div class="gseo-field"><label>Nom Marque Blanche</label><input type="text" name="genuis_seo_whitelabel_name" value="<?php echo esc_attr(get_option('genuis_seo_whitelabel_name', '')); ?>" class="gseo-input" /></div>
                  <div class="gseo-field"><label>URL Logo Marque Blanche</label><input type="url" name="genuis_seo_whitelabel_logo" value="<?php echo esc_attr(get_option('genuis_seo_whitelabel_logo', '')); ?>" class="gseo-input" /></div>
                  <div class="gseo-field"><label>URL WhatsAds</label><input type="url" name="genuis_seo_whatsads_url" value="<?php echo esc_attr($whatsads_url); ?>" class="gseo-input" /></div>
                  <div class="gseo-field"><label>URL Geniis IA</label><input type="url" name="genuis_seo_geniis_url" value="<?php echo esc_attr($geniis_url); ?>" class="gseo-input" /></div>
                </div>
                <div class="gseo-settings-grid" style="margin-top:12px;">
                  <div class="gseo-field"><label>robots.txt personnalisé</label><textarea name="genuis_seo_robots_txt" rows="3" class="gseo-textarea" placeholder="Laisser vide pour conserver le robots.txt automatique"><?php echo esc_textarea(get_option('genuis_seo_robots_txt', '')); ?></textarea></div>
                  <div class="gseo-field"><label>/llms.txt personnalisé</label><textarea name="genuis_seo_llms_custom" rows="3" class="gseo-textarea" placeholder="Laisser vide pour génération automatique"><?php echo esc_textarea(get_option('genuis_seo_llms_custom', '')); ?></textarea></div>
                </div>
              </div>

              <div class="gseo-form-row" style="justify-content:space-between;">
                <button type="submit" class="gseo-btn gseo-btn-primary">Enregistrer les réglages</button>
                <div class="gseo-chip-row" style="margin:0;">
                  <?php if ($whatsads_url): ?><a class="gseo-chip" href="<?php echo esc_url($whatsads_url); ?>" target="_blank" rel="noopener">WhatsAds →</a><?php endif; ?>
                  <?php if ($geniis_url): ?><a class="gseo-chip" href="<?php echo esc_url($geniis_url); ?>" target="_blank" rel="noopener">Geniis IA →</a><?php endif; ?>
                </div>
              </div>
            </form>

            <?php if ($has_secret): ?>
              <form method="post" class="gseo-card" style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:10px;">
                <?php wp_nonce_field('gs_admin_actions'); ?>
                <span style="font-size:13px;color:#475569;">Révoquer immédiatement la clé Bridge V1 HMAC enregistrée sur ce site.</span>
                <button type="submit" name="gs_revoke_hmac" value="1" class="gseo-btn gseo-btn-danger">Révoquer le secret HMAC</button>
              </form>
            <?php endif; ?>
          </div>
        </div>
      </div>
    </div>

    <script>
    (function(){
      document.querySelectorAll('.gs-admin-tab').forEach(function(tab){
        tab.addEventListener('click', function(e){
          e.preventDefault();
          document.querySelectorAll('.gs-admin-tab').forEach(function(t){ t.classList.remove('active'); });
          document.querySelectorAll('.gseo-pane').forEach(function(p){ p.classList.remove('active'); });
          tab.classList.add('active');
          var pane = document.getElementById('gs-pane-' + tab.dataset.tab);
          if (pane) pane.classList.add('active');
        });
      });
      function esc(s) { return String(s || '').replace(/[&<>"']/g, function(c){ return ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]); }); }
      var actBanner = document.getElementById('gseo-act-fb');
      if (actBanner) {
        function sendAct(sendData){
          var fd = new FormData();
          fd.append('action', 'genuis_send_lifecycle_feedback');
          fd.append('nonce', '<?php echo esc_js($audit_nonce); ?>');
          fd.append('phase', 'activate');
          if (sendData) {
            var checked = document.querySelector('input[name="gseo_a_reason"]:checked');
            fd.append('reason_code', checked ? checked.value : '');
            fd.append('reason_text', (document.getElementById('gseo-act-text').value || '').trim());
          }
          fetch(ajaxurl, { method: 'POST', body: fd }).finally(function(){ actBanner.style.display = 'none'; });
        }
        document.getElementById('gseo-act-skip')?.addEventListener('click', function(){ sendAct(false); });
        document.getElementById('gseo-act-send')?.addEventListener('click', function(){ sendAct(true); });
      }
      document.querySelector('.gs-test-hmac')?.addEventListener('click', async function(){
        var out = document.getElementById('gs-hmac-test-out');
        out.style.color = '#475569';
        out.textContent = 'Test HMAC en cours...';
        var fd = new FormData();
        fd.append('action', 'genuis_test_hmac_connection');
        fd.append('nonce', '<?php echo esc_js($audit_nonce); ?>');
        var r = await fetch(ajaxurl, { method: 'POST', body: fd });
        var j = await r.json();
        if (j.success) {
          out.style.color = '#059669';
          out.textContent = 'Connecté : ' + (j.data.siteName || j.data.normalizedDomain || 'OK');
        } else {
          out.style.color = '#dc2626';
          out.textContent = 'Échec : ' + (j.data || 'Erreur');
        }
      });
      document.querySelectorAll('.gs-wp-audit').forEach(function(btn){
        btn.addEventListener('click', async function(){
          var out = document.getElementById('gs-wp-audit-out');
          out.textContent = 'Audit ' + btn.dataset.mode + ' en cours (Bridge V1 HMAC)...';
          var fd = new FormData();
          fd.append('action', 'genuis_run_wp_audit');
          fd.append('nonce', '<?php echo esc_js($audit_nonce); ?>');
          fd.append('mode', btn.dataset.mode);
          fd.append('url', '<?php echo esc_js(home_url('/')); ?>');
          var r = await fetch(ajaxurl, { method: 'POST', body: fd });
          var j = await r.json();
          if (!j.success) { out.textContent = 'Erreur : ' + j.data; return; }
          var d = j.data;
          if (d.mode === 'seo' && d.audit) {
            var list = (d.audit.issues || []).slice(0, 12).map(function(i){
              return '<li><strong>[' + esc(i.severity) + '] ' + esc(i.title) + '</strong> — ' + esc(i.recommendation) + '</li>';
            }).join('');
            out.innerHTML = '<p><strong>Score SEO : ' + esc(d.audit.seoScore) + '/100</strong> · Critiques : ' + esc(d.audit.criticalCount) + ' · Alertes : ' + esc(d.audit.warningCount) + '</p><ul>' + list + '</ul>';
          } else if (d.mode === 'images' && d.report) {
            out.innerHTML = '<p>Images : <strong>' + esc(d.report.totalImages) + '</strong> · Cassées : <strong>' + esc(d.report.brokenCount) + '</strong> · Santé : <strong>' + esc(d.report.healthScore) + '/100</strong></p>';
          } else if (d.mode === 'pagespeed') {
            out.innerHTML = '<p>PageSpeed Mobile : <strong>' + esc(d.mobile?.scores?.performance ?? 'N/A') + '</strong> · Desktop : <strong>' + esc(d.desktop?.scores?.performance ?? 'N/A') + '</strong></p>';
          }
        });
      });
    })();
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

  const proModules = buildRankMathProModules({ safeKey, safeAppUrl, safeWhatsAdsUrl, safeGeniisUrl });
  for (const [relPath, content] of Object.entries(proModules)) {
    root.file(relPath, content);
  }

  root.file(
    'uninstall.php',
    `<?php
if (!defined('WP_UNINSTALL_PLUGIN')) { exit; }
$saas_url = '${safeAppUrl}';
$instance_id = get_option('genuis_seo_instance_id', '');
if ($saas_url) {
  $host = wp_parse_url(home_url('/'), PHP_URL_HOST) ?: '';
  wp_remote_post(rtrim($saas_url, '/') . '/api/telemetry/lifecycle', [
    'timeout' => 3,
    'blocking' => false,
    'headers' => ['Content-Type' => 'application/json'],
    'body' => wp_json_encode([
      'product' => 'wordpress_plugin',
      'eventType' => 'uninstall',
      'instanceId' => $instance_id ?: ('wp_' . substr(md5(home_url('/')), 0, 16)),
      'siteKey' => get_option('genuis_seo_site_key', ''),
      'siteDomain' => $host,
      'pluginVersion' => '1.0.0',
      'wpVersion' => get_bloginfo('version'),
      'phpVersion' => PHP_VERSION,
      'source' => 'wp_plugin',
      'actionName' => 'plugin_uninstalled',
    ]),
  ]);
}
delete_option('genuis_seo_show_activate_feedback');
`
  );

  root.file(
    'readme.txt',
    `=== Genuis SEO Connector ===
Requires at least: 5.8
Tested up to: 6.7
Stable tag: 1.0.0
License: GPLv2 or later
Author: Groupe Genuis Box (Genuis SEO, Geniis & WhatsAds)

Suite SEO complète niveau Rank Math Pro+ : Sitemaps XML & HTML, /llms.txt, robots.txt, Score 0-100, Anti-Cannibalisation locale, Schema Graph & Breadcrumbs, OpenGraph/Twitter, Redirections Regex/410/451/auto-slug/CSV, IndexNow, Image SEO, WooCommerce Product Schema, Polylang/WPML hreflang, Rôles SEO, Liens internes/Orphelins/Content Decay, Liens suivis [genuis_track_link], Time Machine SQL & Bridge V1 HMAC.
Compatible tous thèmes WordPress, Gutenberg, Classic Editor, Elementor, Divi, Bricks, Oxygen, WPBakery, Beaver Builder et WooCommerce.
`
  );

  return zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
}

export async function getWordPressPackageInfo(params: {
  siteKey?: string;
  appUrl: string;
  whatsadsUrl?: string;
  geniisUrl?: string;
}): Promise<WordPressPackageInfo> {
  const zipBuffer = await generateWordPressPluginZip(params);
  const sha256Checksum = crypto.createHash('sha256').update(zipBuffer).digest('hex');
  return {
    version: '1.0.0',
    releasedAt: '2026-12-25',
    filename: 'genuis-seo-connector-1.0.0.zip',
    sizeBytes: zipBuffer.byteLength,
    sha256Checksum,
    compatibility: WORDPRESS_COMPATIBILITY,
    changelog: WORDPRESS_CHANGELOG,
    publicDownloadUrl: `/api/wordpress/download${params.siteKey ? `?siteKey=${encodeURIComponent(params.siteKey)}` : ''}`,
  };
}
