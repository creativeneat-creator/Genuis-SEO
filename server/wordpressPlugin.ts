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
    date: '2026-12-29',
    highlights: [
      'Suite complète niveau Rank Math Pro+ : Sitemaps XML paginés & alias /sitemap.xml (wp-sitemap.xml désactivé automatiquement), plan de site HTML ([genuis_sitemap]), robots.txt & /llms.txt IA, OpenGraph/Twitter, Fil d’Ariane ([genuis_breadcrumbs]) & Schema Graph complet.',
      'Score SEO On-Page 0–100 compatible Gutenberg & Classic Editor + Garde Anti-Cannibalisation locale + vérificateur de liens internes cassés sans faux positifs.',
      '100 % Dynamique au changement de domaine : URL SaaS configurable + auto-découverte HTTPS, URLs internes relatives (logo, OG, politique RGPD, redirections), réécriture auto des canonicals et champs compatibles chemins relatifs.',
      'Redirections Pro (auto-301 slug, Regex anti-ReDoS, 410/451, CSV), IndexNow avec vérification HTTP, Bouclier bots actif (anti-doublon, IP fiable proxy optionnel, rate-limit, blocage 403), alertes 404 email, noindex staging auto, rôles SEO granulaires.',
      'Bandeau cookies RGPD granulaire avec bouton « Gérer mes cookies » (retrait à tout moment), blocage différé des scripts & Google Consent Mode v2, Mises à jour auto vérifiées SHA-256, Time Machine SQL & désinstallation complète préparée.',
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

const WP_ZIP_CACHE_TTL_MS = 60_000;
const wpPackageCache = new Map<string, { buffer: Buffer; sha256Checksum: string; expiresAt: number }>();

function getCacheKey(params: { siteKey?: string; appUrl: string; whatsadsUrl?: string; geniisUrl?: string }): string {
  return JSON.stringify([
    (params.siteKey || '').trim(),
    sanitizeOriginUrl(params.appUrl, ''),
    sanitizeOriginUrl(params.whatsadsUrl, ''),
    sanitizeOriginUrl(params.geniisUrl, ''),
  ]);
}

async function buildOrGetCachedPluginPackage(params: {
  siteKey?: string;
  appUrl: string;
  whatsadsUrl?: string;
  geniisUrl?: string;
}): Promise<{ buffer: Buffer; sha256Checksum: string }> {
  const key = getCacheKey(params);
  const now = Date.now();
  const hit = wpPackageCache.get(key);
  if (hit && hit.expiresAt > now) {
    return { buffer: hit.buffer, sha256Checksum: hit.sha256Checksum };
  }
  const buffer = await generateWordPressPluginZipUncached(params);
  const sha256Checksum = crypto.createHash('sha256').update(buffer).digest('hex');
  if (wpPackageCache.size >= 50) {
    const oldestKey = wpPackageCache.keys().next().value;
    if (oldestKey) wpPackageCache.delete(oldestKey);
  }
  wpPackageCache.set(key, { buffer, sha256Checksum, expiresAt: now + WP_ZIP_CACHE_TTL_MS });
  return { buffer, sha256Checksum };
}

export async function generateWordPressPluginZip(params: {
  siteKey?: string;
  appUrl: string;
  whatsadsUrl?: string;
  geniisUrl?: string;
}): Promise<Buffer> {
  const pkg = await buildOrGetCachedPluginPackage(params);
  return pkg.buffer;
}

async function generateWordPressPluginZipUncached(params: {
  siteKey?: string;
  appUrl: string;
  whatsadsUrl?: string;
  geniisUrl?: string;
}): Promise<Buffer> {
  const zip = new JSZip();
  const root = zip.folder('genuis-seo-connector');
  if (!root) throw new Error('Impossible de créer le dossier du plugin.');

  const safeKey = (params.siteKey || '').replace(/[^a-zA-Z0-9_-]/g, '');
  const safeAppUrl = sanitizeOriginUrl(params.appUrl, '');
  const safeHttpsAppUrl = safeAppUrl.startsWith('https://') ? safeAppUrl : '';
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
      meta_before LONGTEXT NULL,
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
      category VARCHAR(64) NOT NULL DEFAULT 'general',
      is_active TINYINT(1) NOT NULL DEFAULT 1,
      starts_at DATETIME NULL,
      expires_at DATETIME NULL,
      hits INT UNSIGNED NOT NULL DEFAULT 0,
      created_at DATETIME NOT NULL,
      PRIMARY KEY (id),
      UNIQUE KEY source_idx (source_path),
      KEY cat_idx (category),
      KEY active_idx (is_active)
    ) $charset;";

    $sql_rate_limits = "CREATE TABLE {$wpdb->prefix}genuis_rate_limits (
      ip_hash CHAR(32) NOT NULL,
      bucket INT UNSIGNED NOT NULL,
      hits SMALLINT UNSIGNED NOT NULL DEFAULT 1,
      expires_at DATETIME NOT NULL,
      PRIMARY KEY (ip_hash, bucket),
      KEY exp_idx (expires_at)
    ) $charset;";

    $sql_consent_log = "CREATE TABLE {$wpdb->prefix}genuis_consent_log (
      id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
      consent_id VARCHAR(64) NOT NULL,
      status VARCHAR(24) NOT NULL DEFAULT 'declined',
      analytics TINYINT(1) NOT NULL DEFAULT 0,
      marketing TINYINT(1) NOT NULL DEFAULT 0,
      recorded_at DATETIME NOT NULL,
      PRIMARY KEY (id),
      KEY rec_idx (recorded_at)
    ) $charset;";

    dbDelta($sql_404);
    dbDelta($sql_bots);
    dbDelta($sql_snapshots);
    dbDelta($sql_redirects);
    dbDelta($sql_rate_limits);
    dbDelta($sql_consent_log);
    update_option('genuis_seo_db_version', GENUIS_SEO_DB_VERSION);
  }

  public static function maybe_upgrade() {
    if (get_option('genuis_seo_db_version') !== GENUIS_SEO_DB_VERSION || !self::tables_ready()) {
      self::install_tables();
    }
  }

  public static function table_exists($suffix) {
    global $wpdb;
    $t = $wpdb->prefix . $suffix;
    return $wpdb->get_var($wpdb->prepare('SHOW TABLES LIKE %s', $t)) === $t;
  }

  public static function tables_ready() {
    static $ready = null;
    if ($ready === true) return true;
    global $wpdb;
    $tables = ['genuis_404_log', 'genuis_bot_stats', 'genuis_snapshots', 'genuis_redirects', 'genuis_rate_limits', 'genuis_consent_log'];
    foreach ($tables as $t_suffix) {
      $t = $wpdb->prefix . $t_suffix;
      $found = $wpdb->get_var($wpdb->prepare('SHOW TABLES LIKE %s', $t));
      if ($found !== $t) {
        $ready = false;
        return false;
      }
    }
    $ready = true;
    return true;
  }

  public static function save_snapshot($post_id, $content, $meta_array = [], $reason = 'manual_inject') {
    if (!self::tables_ready()) self::install_tables();
    global $wpdb;
    $rand = function_exists('random_bytes') ? bin2hex(random_bytes(4)) : substr(md5(uniqid('', true)), 0, 8);
    $uid = 'snap_' . time() . '_' . $rand;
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
    add_action('admin_init', [$this, 'register_taxonomy_boxes']);
    add_action('template_redirect', [$this, 'handle_redirects_and_404'], 1);
    add_action('wp_head', [$this, 'render_local_head_tags'], 4);
    add_filter('pre_get_document_title', [$this, 'filter_document_title'], 20);
    add_filter('wp_robots', [$this, 'filter_wp_robots'], 99);
  }

  private function competing_plugin_active() {
    return defined('WPSEO_VERSION') || class_exists('RankMath') || defined('AIOSEO_VERSION');
  }

  private function is_staging_noindex() {
    return get_option('genuis_seo_auto_staging_noindex', '1') === '1'
      && class_exists('Genuis_SEO_Config')
      && Genuis_SEO_Config::is_staging_environment();
  }

  private function is_woo_shop_page() {
    return class_exists('WooCommerce') && function_exists('is_shop') && is_shop() && function_exists('wc_get_page_id');
  }

  private function is_woo_transactional_page() {
    if (!class_exists('WooCommerce')) return false;
    return (function_exists('is_cart') && is_cart())
      || (function_exists('is_checkout') && is_checkout())
      || (function_exists('is_account_page') && is_account_page());
  }

  private function fmt($tpl, $ctx = []) {
    return class_exists('Genuis_SEO_Config') ? Genuis_SEO_Config::format_seo_template($tpl, $ctx) : (string) $tpl;
  }

  public function register_taxonomy_boxes() {
    $taxes = class_exists('Genuis_SEO_Sitemap_Llms') ? Genuis_SEO_Sitemap_Llms::get_sitemap_taxonomies() : ['category', 'post_tag'];
    foreach ($taxes as $tax) {
      add_action($tax . '_edit_form_fields', [$this, 'render_taxonomy_fields'], 20);
      add_action('edited_' . $tax, [$this, 'save_taxonomy_fields'], 20);
    }
  }

  public function render_taxonomy_fields($term) {
    wp_nonce_field('genuis_seo_term_meta_save', 'genuis_seo_term_meta_nonce');
    $t_title = get_term_meta($term->term_id, '_genuis_seo_term_title', true);
    $t_desc = get_term_meta($term->term_id, '_genuis_seo_term_desc', true);
    $t_canon = get_term_meta($term->term_id, '_genuis_seo_term_canonical', true);
    $t_og_img = get_term_meta($term->term_id, '_genuis_seo_term_og_image', true);
    $t_noindex = get_term_meta($term->term_id, '_genuis_seo_term_noindex', true);
    ?>
    <tr class="form-field">
      <th scope="row"><label for="genuis_seo_term_title">Genuis SEO — <?php echo esc_html__('Titre SEO', 'genuis-seo'); ?></label></th>
      <td><input type="text" id="genuis_seo_term_title" name="genuis_seo_term_title" value="<?php echo esc_attr($t_title); ?>" maxlength="70" class="regular-text" /></td>
    </tr>
    <tr class="form-field">
      <th scope="row"><label for="genuis_seo_term_desc">Genuis SEO — <?php echo esc_html__('Meta description', 'genuis-seo'); ?></label></th>
      <td><textarea id="genuis_seo_term_desc" name="genuis_seo_term_desc" rows="3" maxlength="165" class="large-text"><?php echo esc_textarea($t_desc); ?></textarea></td>
    </tr>
    <tr class="form-field">
      <th scope="row"><label for="genuis_seo_term_canonical">Genuis SEO — <?php echo esc_html__('URL canonique', 'genuis-seo'); ?></label></th>
      <td><input type="text" id="genuis_seo_term_canonical" name="genuis_seo_term_canonical" value="<?php echo esc_attr($t_canon); ?>" placeholder="/categorie/... ou https://..." class="regular-text" /></td>
    </tr>
    <tr class="form-field">
      <th scope="row"><label for="genuis_seo_term_og_image">Genuis SEO — <?php echo esc_html__('Image OpenGraph / X', 'genuis-seo'); ?></label></th>
      <td><input type="text" id="genuis_seo_term_og_image" name="genuis_seo_term_og_image" value="<?php echo esc_attr($t_og_img); ?>" placeholder="/wp-content/uploads/categorie.jpg" class="regular-text" /></td>
    </tr>
    <tr class="form-field">
      <th scope="row"><label for="genuis_seo_term_noindex">Genuis SEO — Robots</label></th>
      <td><label><input type="checkbox" id="genuis_seo_term_noindex" name="genuis_seo_term_noindex" value="1" <?php checked($t_noindex, '1'); ?> /> <?php echo esc_html__('Noindex (exclure cette archive des moteurs & du sitemap)', 'genuis-seo'); ?></label></td>
    </tr>
    <?php
  }

  public function save_taxonomy_fields($term_id) {
    $nonce = Genuis_SEO_Config::post_str('genuis_seo_term_meta_nonce');
    if ($nonce === '' || !wp_verify_nonce($nonce, 'genuis_seo_term_meta_save')) return;
    if (!current_user_can('edit_term', $term_id) && !current_user_can('manage_categories')) return;
    if (isset($_POST['genuis_seo_term_title']) && is_string($_POST['genuis_seo_term_title'])) {
      update_term_meta($term_id, '_genuis_seo_term_title', sanitize_text_field(wp_unslash($_POST['genuis_seo_term_title'])));
    }
    if (isset($_POST['genuis_seo_term_desc']) && is_string($_POST['genuis_seo_term_desc'])) {
      update_term_meta($term_id, '_genuis_seo_term_desc', sanitize_textarea_field(wp_unslash($_POST['genuis_seo_term_desc'])));
    }
    if (isset($_POST['genuis_seo_term_canonical']) && is_string($_POST['genuis_seo_term_canonical'])) {
      $canon = Genuis_SEO_Config::normalize_local_url(wp_unslash($_POST['genuis_seo_term_canonical']));
      update_term_meta($term_id, '_genuis_seo_term_canonical', $canon);
    }
    if (isset($_POST['genuis_seo_term_og_image']) && is_string($_POST['genuis_seo_term_og_image'])) {
      $og = Genuis_SEO_Config::normalize_local_url(wp_unslash($_POST['genuis_seo_term_og_image']));
      update_term_meta($term_id, '_genuis_seo_term_og_image', $og);
    }
    update_term_meta($term_id, '_genuis_seo_term_noindex', isset($_POST['genuis_seo_term_noindex']) ? '1' : '0');
  }

  public function filter_wp_robots($robots) {
    if ($this->is_staging_noindex() || $this->is_woo_transactional_page() || is_404()) {
      $robots['noindex'] = true;
      $robots['nofollow'] = true;
      unset($robots['index'], $robots['follow']);
      return $robots;
    }
    if ($this->competing_plugin_active()) return $robots;

    if (is_singular()) {
      global $post;
      if ($post) {
        if (get_post_meta($post->ID, '_genuis_seo_noindex', true) === '1') {
          $robots['noindex'] = true;
          unset($robots['index']);
        }
        if (get_post_meta($post->ID, '_genuis_seo_nofollow', true) === '1') {
          $robots['nofollow'] = true;
          unset($robots['follow']);
        } elseif (!empty($robots['noindex']) && empty($robots['nofollow'])) {
          $robots['follow'] = true;
        }
        if (get_post_meta($post->ID, '_genuis_seo_noarchive', true) === '1') $robots['noarchive'] = true;
        if (get_post_meta($post->ID, '_genuis_seo_nosnippet', true) === '1') $robots['nosnippet'] = true;
        if (get_post_meta($post->ID, '_genuis_seo_noimageindex', true) === '1') $robots['noimageindex'] = true;
      }
      return $robots;
    }

    if (is_category() || is_tag() || is_tax()) {
      $term = get_queried_object();
      if ($term && !is_wp_error($term) && get_term_meta($term->term_id, '_genuis_seo_term_noindex', true) === '1') {
        $robots['noindex'] = true;
        $robots['follow'] = true;
        unset($robots['index']);
      }
      return $robots;
    }

    if (is_search() && get_option('genuis_seo_noindex_search', '1') === '1') {
      $robots['noindex'] = true;
      $robots['follow'] = true;
      unset($robots['index']);
      return $robots;
    }

    if ((is_author() || is_date()) && get_option('genuis_seo_noindex_archives', '0') === '1') {
      $robots['noindex'] = true;
      $robots['follow'] = true;
      unset($robots['index']);
      return $robots;
    }

    return $robots;
  }

  public function filter_document_title($title) {
    if ($this->competing_plugin_active()) return $title;
    if (is_singular()) {
      global $post;
      if (!$post) return $title;
      $custom = trim((string) get_post_meta($post->ID, '_genuis_seo_title', true));
      if ($custom !== '') return wp_strip_all_tags($this->fmt($custom, ['post' => $post]));
      $tpl_key = $post->post_type === 'page' ? 'genuis_seo_tpl_page_title' : 'genuis_seo_tpl_post_title';
      $tpl = trim((string) get_option($tpl_key, ''));
      return $tpl !== '' ? wp_strip_all_tags($this->fmt($tpl, ['post' => $post])) : $title;
    }
    if ($this->is_woo_shop_page()) {
      $shop_id = intval(wc_get_page_id('shop'));
      if ($shop_id > 0) {
        $shop_post = get_post($shop_id);
        $custom = trim((string) get_post_meta($shop_id, '_genuis_seo_title', true));
        if ($custom !== '') return wp_strip_all_tags($this->fmt($custom, ['post' => $shop_post]));
      }
    }
    if (is_front_page() || is_home()) {
      $pid = is_home() ? intval(get_option('page_for_posts', 0)) : intval(get_option('page_on_front', 0));
      if ($pid > 0) {
        $fp = get_post($pid);
        $custom = trim((string) get_post_meta($pid, '_genuis_seo_title', true));
        if ($custom !== '') return wp_strip_all_tags($this->fmt($custom, ['post' => $fp]));
      }
      $home_title = trim((string) get_option('genuis_seo_home_title', ''));
      if ($home_title !== '') return wp_strip_all_tags($this->fmt($home_title));
    }
    if (is_category() || is_tag() || is_tax()) {
      $term = get_queried_object();
      if ($term && !is_wp_error($term)) {
        $t_title = trim((string) get_term_meta($term->term_id, '_genuis_seo_term_title', true));
        if ($t_title !== '') return wp_strip_all_tags($this->fmt($t_title, ['term' => $term]));
        $tpl = trim((string) get_option('genuis_seo_tpl_tax_title', ''));
        if ($tpl !== '') return wp_strip_all_tags($this->fmt($tpl, ['term' => $term]));
      }
    }
    if (is_post_type_archive()) {
      $pt = get_queried_object();
      $pt_name = ($pt && !empty($pt->labels->name)) ? $pt->labels->name : get_bloginfo('name');
      $tpl = trim((string) get_option('genuis_seo_tpl_archive_title', ''));
      if ($tpl !== '') return wp_strip_all_tags($this->fmt($tpl, ['archive_title' => $pt_name]));
    }
    if (is_author()) {
      $author = get_queried_object();
      $aname = ($author && !empty($author->display_name)) ? $author->display_name : '';
      $tpl = trim((string) get_option('genuis_seo_tpl_author_title', ''));
      if ($tpl !== '' && $aname !== '') return wp_strip_all_tags($this->fmt($tpl, ['author' => $aname]));
    }
    if (is_date()) {
      $tpl = trim((string) get_option('genuis_seo_tpl_date_title', ''));
      if ($tpl !== '') return wp_strip_all_tags($this->fmt($tpl, ['date' => wp_get_document_title()]));
    }
    if (is_search()) {
      $tpl = trim((string) get_option('genuis_seo_tpl_search_title', ''));
      if ($tpl !== '') return wp_strip_all_tags($this->fmt($tpl));
    }
    if (is_404()) {
      $tpl = trim((string) get_option('genuis_seo_tpl_404_title', ''));
      if ($tpl !== '') return wp_strip_all_tags($this->fmt($tpl));
    }
    return $title;
  }

  public function add_seo_metabox() {
    $screens = class_exists('Genuis_SEO_Sitemap_Llms') ? Genuis_SEO_Sitemap_Llms::get_sitemap_post_types() : ['post', 'page', 'product'];
    if (empty($screens)) $screens = ['post', 'page'];
    foreach ($screens as $screen) {
      add_meta_box('genuis_seo_box', __('Genuis SEO — Optimisation locale hors-ligne', 'genuis-seo'), [$this, 'render_metabox'], $screen, 'normal', 'high');
    }
  }

  public function render_metabox($post) {
    wp_nonce_field('genuis_seo_meta_save', 'genuis_seo_meta_nonce');
    $title = get_post_meta($post->ID, '_genuis_seo_title', true);
    $desc = get_post_meta($post->ID, '_genuis_seo_desc', true);
    $canonical = get_post_meta($post->ID, '_genuis_seo_canonical', true);
    $noindex = get_post_meta($post->ID, '_genuis_seo_noindex', true);
    $nofollow = get_post_meta($post->ID, '_genuis_seo_nofollow', true);
    $noarchive = get_post_meta($post->ID, '_genuis_seo_noarchive', true);
    $nosnippet = get_post_meta($post->ID, '_genuis_seo_nosnippet', true);
    $noimageindex = get_post_meta($post->ID, '_genuis_seo_noimageindex', true);
    $og_title = get_post_meta($post->ID, '_genuis_seo_og_title', true);
    $og_desc = get_post_meta($post->ID, '_genuis_seo_og_desc', true);
    $og_image = get_post_meta($post->ID, '_genuis_seo_og_image', true);
    $preview_title = $title ?: get_the_title($post->ID);
    $plain = class_exists('Genuis_SEO_Internal_Links') ? Genuis_SEO_Internal_Links::extract_plain_text($post) : wp_strip_all_tags($post->post_excerpt ?: $post->post_content);
    $preview_desc = $desc ?: wp_trim_words($plain, 22);
    ?>
    <p><label><strong><?php echo esc_html__('Titre SEO', 'genuis-seo'); ?></strong> <span id="gseo-title-cnt" style="font-size:11px;color:#64748b;margin-left:6px;">0/65</span></label><br />
      <input type="text" id="gseo-title-inp" name="genuis_seo_title" value="<?php echo esc_attr($title); ?>" class="large-text" maxlength="70" placeholder="<?php echo esc_attr(get_the_title($post->ID)); ?>" /></p>
    <p><label><strong><?php echo esc_html__('Meta description', 'genuis-seo'); ?></strong> <span id="gseo-desc-cnt" style="font-size:11px;color:#64748b;margin-left:6px;">0/165</span></label><br />
      <textarea id="gseo-desc-inp" name="genuis_seo_desc" rows="3" class="large-text" maxlength="165"><?php echo esc_textarea($desc); ?></textarea></p>
    <p><label><strong><?php echo esc_html__('URL Canonique personnalisée (chemin relatif /... ou URL complète)', 'genuis-seo'); ?></strong></label><br />
      <input type="text" name="genuis_seo_canonical" value="<?php echo esc_attr($canonical); ?>" class="large-text" placeholder="/ma-page-canonique/ ou https://..." /></p>
    <div style="display:flex;flex-wrap:wrap;gap:14px;padding:8px 10px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:6px;margin-bottom:10px;font-size:12.5px;">
      <label><input type="checkbox" name="genuis_seo_noindex" value="1" <?php checked($noindex, '1'); ?> /> <code>noindex</code></label>
      <label><input type="checkbox" name="genuis_seo_nofollow" value="1" <?php checked($nofollow, '1'); ?> /> <code>nofollow</code></label>
      <label><input type="checkbox" name="genuis_seo_noarchive" value="1" <?php checked($noarchive, '1'); ?> /> <code>noarchive</code></label>
      <label><input type="checkbox" name="genuis_seo_nosnippet" value="1" <?php checked($nosnippet, '1'); ?> /> <code>nosnippet</code></label>
      <label><input type="checkbox" name="genuis_seo_noimageindex" value="1" <?php checked($noimageindex, '1'); ?> /> <code>noimageindex</code></label>
    </div>
    <details style="margin-bottom:10px;border:1px solid #e2e8f0;border-radius:6px;padding:8px 10px;">
      <summary style="cursor:pointer;font-weight:600;"><?php echo esc_html__('Réseaux Sociaux (OpenGraph & Twitter — surcharges facultatives)', 'genuis-seo'); ?></summary>
      <div style="margin-top:8px;">
        <p><label><?php echo esc_html__('Titre OpenGraph / X', 'genuis-seo'); ?></label><br /><input type="text" name="genuis_seo_og_title" value="<?php echo esc_attr($og_title); ?>" class="large-text" maxlength="95" placeholder="Laisser vide pour réutiliser le Titre SEO" /></p>
        <p><label><?php echo esc_html__('Description OpenGraph / X', 'genuis-seo'); ?></label><br /><textarea name="genuis_seo_og_desc" rows="2" class="large-text" maxlength="200" placeholder="Laisser vide pour réutiliser la Meta description"><?php echo esc_textarea($og_desc); ?></textarea></p>
        <p><label><?php echo esc_html__('Image OpenGraph personnalisée (chemin relatif ou URL)', 'genuis-seo'); ?></label><br /><input type="text" name="genuis_seo_og_image" value="<?php echo esc_attr($og_image); ?>" class="large-text" placeholder="/wp-content/uploads/partage.jpg ou https://..." /></p>
      </div>
    </details>
    <div style="background:#f8fafc;border:1px solid #e2e8f0;padding:10px;border-radius:6px;margin-top:8px;">
      <div style="font-size:11px;color:#64748b;"><?php echo esc_html__('Aperçu SERP local en direct', 'genuis-seo'); ?></div>
      <div id="gseo-serp-title" style="color:#1d4ed8;font-size:15px;font-weight:600;"><?php echo esc_html($preview_title); ?></div>
      <div style="color:#15803d;font-size:12px;"><?php echo esc_html(get_permalink($post->ID)); ?></div>
      <div id="gseo-serp-desc" style="color:#334155;font-size:13px;"><?php echo esc_html($preview_desc); ?></div>
    </div>
    <script>
    (function(){
      var ti = document.getElementById('gseo-title-inp');
      var di = document.getElementById('gseo-desc-inp');
      var tc = document.getElementById('gseo-title-cnt');
      var dc = document.getElementById('gseo-desc-cnt');
      var st = document.getElementById('gseo-serp-title');
      var sd = document.getElementById('gseo-serp-desc');
      var defTitle = <?php echo wp_json_encode($preview_title); ?>;
      var defDesc = <?php echo wp_json_encode($preview_desc); ?>;
      function refreshSerp() {
        var tv = ti ? ti.value.trim() : '';
        var dv = di ? di.value.trim() : '';
        if (tc) tc.textContent = tv.length + '/65 car.';
        if (dc) dc.textContent = dv.length + '/165 car.';
        var pageTitle = document.getElementById('title')?.value || defTitle;
        if (st) st.textContent = tv || pageTitle;
        var editorBody = document.getElementById('content')?.value || '';
        var cleanBody = editorBody ? editorBody.replace(/<[^>]+>/g, '').replace(/\\s+/g, ' ').trim().substring(0, 160) : '';
        if (sd) sd.textContent = dv || cleanBody || defDesc;
      }
      ti && ti.addEventListener('input', refreshSerp);
      di && di.addEventListener('input', refreshSerp);
      document.getElementById('title')?.addEventListener('input', refreshSerp);
      document.getElementById('content')?.addEventListener('input', refreshSerp);
      refreshSerp();
    })();
    </script>
    <?php
  }

  public function save_seo_metabox($post_id) {
    if (defined('DOING_AUTOSAVE') && DOING_AUTOSAVE) return;
    if (!current_user_can('edit_post', $post_id)) return;
    $nonce = Genuis_SEO_Config::post_str('genuis_seo_meta_nonce');
    $inline_nonce = Genuis_SEO_Config::post_str('_inline_edit');
    $is_quick = false;
    if ($nonce !== '' && wp_verify_nonce($nonce, 'genuis_seo_meta_save')) {
      $is_quick = false;
    } elseif ($inline_nonce !== '' && wp_verify_nonce($inline_nonce, 'inlineeditnonce') && isset($_POST['genuis_seo_title'])) {
      $is_quick = true;
    } else {
      return;
    }

    if (isset($_POST['genuis_seo_title']) && is_string($_POST['genuis_seo_title'])) {
      update_post_meta($post_id, '_genuis_seo_title', sanitize_text_field(wp_unslash($_POST['genuis_seo_title'])));
    }
    if (isset($_POST['genuis_seo_desc']) && is_string($_POST['genuis_seo_desc'])) {
      update_post_meta($post_id, '_genuis_seo_desc', sanitize_textarea_field(wp_unslash($_POST['genuis_seo_desc'])));
    }
    if (!$is_quick) {
      update_post_meta($post_id, '_genuis_seo_noindex', isset($_POST['genuis_seo_noindex']) ? '1' : '0');
    } elseif (isset($_POST['genuis_seo_quick_edit']) || isset($_POST['genuis_seo_noindex'])) {
      update_post_meta($post_id, '_genuis_seo_noindex', !empty($_POST['genuis_seo_noindex']) ? '1' : '0');
    }
    if ($is_quick) return;

    if (isset($_POST['genuis_seo_canonical']) && is_string($_POST['genuis_seo_canonical'])) {
      $canon = Genuis_SEO_Config::normalize_local_url(wp_unslash($_POST['genuis_seo_canonical']));
      update_post_meta($post_id, '_genuis_seo_canonical', $canon);
    }
    foreach (['nofollow', 'noarchive', 'nosnippet', 'noimageindex'] as $flag) {
      update_post_meta($post_id, '_genuis_seo_' . $flag, isset($_POST['genuis_seo_' . $flag]) ? '1' : '0');
    }
    if (isset($_POST['genuis_seo_og_title']) && is_string($_POST['genuis_seo_og_title'])) {
      update_post_meta($post_id, '_genuis_seo_og_title', sanitize_text_field(wp_unslash($_POST['genuis_seo_og_title'])));
    }
    if (isset($_POST['genuis_seo_og_desc']) && is_string($_POST['genuis_seo_og_desc'])) {
      update_post_meta($post_id, '_genuis_seo_og_desc', sanitize_textarea_field(wp_unslash($_POST['genuis_seo_og_desc'])));
    }
    if (isset($_POST['genuis_seo_og_image']) && is_string($_POST['genuis_seo_og_image'])) {
      $ogi = Genuis_SEO_Config::normalize_local_url(wp_unslash($_POST['genuis_seo_og_image']));
      update_post_meta($post_id, '_genuis_seo_og_image', $ogi);
    }
  }

  private function render_pagination_rel_links() {
    global $wp_query;
    if (!$wp_query || empty($wp_query->max_num_pages) || intval($wp_query->max_num_pages) <= 1) return;
    $paged = max(1, intval(get_query_var('paged')), intval(get_query_var('page')));
    $max = intval($wp_query->max_num_pages);
    if ($paged > 1 && function_exists('get_pagenum_link')) {
      $prev = get_pagenum_link($paged - 1, false);
      if ($prev) echo '<link rel="prev" href="' . esc_url($prev) . '" />' . "\\n";
    }
    if ($paged < $max && function_exists('get_pagenum_link')) {
      $next = get_pagenum_link($paged + 1, false);
      if ($next) echo '<link rel="next" href="' . esc_url($next) . '" />' . "\\n";
    }
  }

  public function render_local_head_tags() {
    $has_wp_robots = function_exists('wp_robots');
    if ($this->is_staging_noindex() || $this->is_woo_transactional_page() || is_404()) {
      if (!$has_wp_robots) echo '<meta name="robots" content="noindex,nofollow" />' . "\\n";
      return;
    }
    if ($this->competing_plugin_active()) return;

    $pag = class_exists('Genuis_SEO_Social_Schema') ? ['Genuis_SEO_Social_Schema', 'get_paginated_url'] : null;

    if (is_singular()) {
      global $post;
      if (!$post) return;
      $plain = class_exists('Genuis_SEO_Internal_Links') ? Genuis_SEO_Internal_Links::extract_plain_text($post) : wp_strip_all_tags($post->post_excerpt ?: $post->post_content);
      $raw_desc = trim((string) get_post_meta($post->ID, '_genuis_seo_desc', true));
      if ($raw_desc === '') {
        $tpl_key = $post->post_type === 'page' ? 'genuis_seo_tpl_page_desc' : 'genuis_seo_tpl_post_desc';
        $raw_desc = trim((string) get_option($tpl_key, ''));
      }
      $desc = $raw_desc !== '' ? $this->fmt($raw_desc, ['post' => $post]) : wp_trim_words($plain, 24);
      $canon_raw = get_post_meta($post->ID, '_genuis_seo_canonical', true);
      $canonical = ($canon_raw && class_exists('Genuis_SEO_Config'))
        ? Genuis_SEO_Config::resolve_local_url($canon_raw)
        : ($canon_raw ?: ($pag ? call_user_func($pag, get_permalink($post->ID)) : get_permalink($post->ID)));
      if ($desc) echo '<meta name="description" content="' . esc_attr($desc) . '" />' . "\\n";
      if ($canonical) echo '<link rel="canonical" href="' . esc_url($canonical) . '" />' . "\\n";
      if (!$has_wp_robots) {
        $dirs = [];
        if (get_post_meta($post->ID, '_genuis_seo_noindex', true) === '1') $dirs[] = 'noindex';
        if (get_post_meta($post->ID, '_genuis_seo_nofollow', true) === '1') $dirs[] = 'nofollow';
        if (get_post_meta($post->ID, '_genuis_seo_noarchive', true) === '1') $dirs[] = 'noarchive';
        if (get_post_meta($post->ID, '_genuis_seo_nosnippet', true) === '1') $dirs[] = 'nosnippet';
        if (get_post_meta($post->ID, '_genuis_seo_noimageindex', true) === '1') $dirs[] = 'noimageindex';
        if (!empty($dirs)) echo '<meta name="robots" content="' . esc_attr(implode(',', $dirs)) . '" />' . "\\n";
      }
      return;
    }

    if ($this->is_woo_shop_page()) {
      $shop_id = intval(wc_get_page_id('shop'));
      if ($shop_id > 0) {
        $shop_post = get_post($shop_id);
        $desc = $this->fmt(get_post_meta($shop_id, '_genuis_seo_desc', true) ?: wp_trim_words(wp_strip_all_tags(get_post_field('post_content', $shop_id)), 24), ['post' => $shop_post]);
        $canon_raw = get_post_meta($shop_id, '_genuis_seo_canonical', true);
        $base_c = ($canon_raw && class_exists('Genuis_SEO_Config')) ? Genuis_SEO_Config::resolve_local_url($canon_raw) : ($canon_raw ?: get_permalink($shop_id));
        $canonical = ($canon_raw === '' && $pag) ? call_user_func($pag, $base_c) : $base_c;
        if ($desc) echo '<meta name="description" content="' . esc_attr($desc) . '" />' . "\\n";
        if ($canonical) echo '<link rel="canonical" href="' . esc_url($canonical) . '" />' . "\\n";
        $this->render_pagination_rel_links();
      }
      return;
    }

    if (is_front_page() || is_home()) {
      $pid = is_home() ? intval(get_option('page_for_posts', 0)) : intval(get_option('page_on_front', 0));
      if ($pid > 0) {
        $fp = get_post($pid);
        $desc = $this->fmt(get_post_meta($pid, '_genuis_seo_desc', true) ?: get_option('genuis_seo_home_desc', '') ?: get_bloginfo('description'), ['post' => $fp]);
        $canon_raw = get_post_meta($pid, '_genuis_seo_canonical', true);
        $base_c = ($canon_raw && class_exists('Genuis_SEO_Config')) ? Genuis_SEO_Config::resolve_local_url($canon_raw) : ($canon_raw ?: get_permalink($pid));
        $canonical = ($canon_raw === '' && $pag) ? call_user_func($pag, $base_c) : $base_c;
      } else {
        $desc = $this->fmt(get_option('genuis_seo_home_desc', '') ?: get_bloginfo('description'));
        $canonical = $pag ? call_user_func($pag, home_url('/')) : home_url('/');
      }
      if ($desc) echo '<meta name="description" content="' . esc_attr($desc) . '" />' . "\\n";
      if ($canonical) echo '<link rel="canonical" href="' . esc_url($canonical) . '" />' . "\\n";
      $this->render_pagination_rel_links();
      return;
    }

    if (is_category() || is_tag() || is_tax()) {
      $term = get_queried_object();
      if ($term && !is_wp_error($term)) {
        $raw_d = get_term_meta($term->term_id, '_genuis_seo_term_desc', true) ?: get_option('genuis_seo_tpl_tax_desc', '');
        $desc = $raw_d ? $this->fmt($raw_d, ['term' => $term]) : wp_trim_words(wp_strip_all_tags($term->description ?: ''), 24);
        $canon_raw = trim((string) get_term_meta($term->term_id, '_genuis_seo_term_canonical', true));
        $tlink = get_term_link($term);
        $base_c = ($canon_raw !== '' && class_exists('Genuis_SEO_Config')) ? Genuis_SEO_Config::resolve_local_url($canon_raw) : (!is_wp_error($tlink) ? $tlink : '');
        $canonical = ($canon_raw === '' && $base_c && $pag) ? call_user_func($pag, $base_c) : $base_c;
        if ($desc) echo '<meta name="description" content="' . esc_attr($desc) . '" />' . "\\n";
        if ($canonical) echo '<link rel="canonical" href="' . esc_url($canonical) . '" />' . "\\n";
        if (!$has_wp_robots && get_term_meta($term->term_id, '_genuis_seo_term_noindex', true) === '1') {
          echo '<meta name="robots" content="noindex,follow" />' . "\\n";
        }
        $this->render_pagination_rel_links();
      }
      return;
    }

    if (is_post_type_archive()) {
      $pt = get_queried_object();
      $pt_name = ($pt && !empty($pt->labels->name)) ? $pt->labels->name : get_bloginfo('name');
      $raw_d = trim((string) get_option('genuis_seo_tpl_archive_desc', '')) ?: ($pt && !empty($pt->description) ? $pt->description : '');
      $desc = $raw_d ? $this->fmt($raw_d, ['archive_title' => $pt_name]) : '';
      $base_c = get_post_type_archive_link(get_query_var('post_type')) ?: home_url('/');
      $canonical = $pag ? call_user_func($pag, $base_c) : $base_c;
      if ($desc) echo '<meta name="description" content="' . esc_attr($desc) . '" />' . "\\n";
      if ($canonical) echo '<link rel="canonical" href="' . esc_url($canonical) . '" />' . "\\n";
      $this->render_pagination_rel_links();
      return;
    }

    if (is_author() || is_date()) {
      $base_c = home_url(add_query_arg([], false));
      $canonical = $pag ? call_user_func($pag, $base_c) : $base_c;
      if (is_author()) {
        $author = get_queried_object();
        if ($author && !empty($author->description)) {
          echo '<meta name="description" content="' . esc_attr(wp_trim_words(wp_strip_all_tags($author->description), 24)) . '" />' . "\\n";
        }
      }
      if ($canonical && get_option('genuis_seo_noindex_archives', '0') !== '1') {
        echo '<link rel="canonical" href="' . esc_url($canonical) . '" />' . "\\n";
      }
      $this->render_pagination_rel_links();
    }

    if (!$has_wp_robots && ((is_search() && get_option('genuis_seo_noindex_search', '1') === '1') || ((is_author() || is_date()) && get_option('genuis_seo_noindex_archives', '0') === '1'))) {
      echo '<meta name="robots" content="noindex,follow" />' . "\\n";
    }
  }

  private function is_ignored_404_path($uri) {
    $lower = strtolower((string) $uri);
    if (preg_match('/\\.(css|js|png|jpe?g|webp|gif|svg|ico|woff2?|ttf|eot|map|json)$/i', $lower)) return true;
    foreach (['favicon.ico', 'wp-cron.php', 'xmlrpc.php', 'apple-touch-icon', '/wp-json/', '/wp-admin', '/wp-login.php'] as $skip) {
      if (strpos($lower, $skip) !== false) return true;
    }
    return false;
  }

  public function handle_redirects_and_404() {
    if (is_admin() || wp_doing_ajax() || wp_doing_cron() || is_preview()) return;
    if (function_exists('wp_is_json_request') && wp_is_json_request()) return;
    $full_req = isset($_SERVER['REQUEST_URI']) && is_string($_SERVER['REQUEST_URI']) ? wp_unslash($_SERVER['REQUEST_URI']) : '/';
    if (strpos($full_req, '/wp-json/') !== false || strpos($full_req, '/wp-login.php') !== false || strpos($full_req, '/wp-admin') === 0) return;
    if (!Genuis_SEO_DB_Schema::tables_ready()) return;
    global $wpdb;
    $raw_path = wp_parse_url($full_req, PHP_URL_PATH) ?: '/';
    $rel_path = class_exists('Genuis_SEO_Config') ? Genuis_SEO_Config::strip_base_path($raw_path) : $raw_path;
    $raw_query = (string) (wp_parse_url($full_req, PHP_URL_QUERY) ?: '');
    $uri = substr(sanitize_text_field($rel_path), 0, 255);
    $current_full = $uri . ($raw_query !== '' ? ('?' . $raw_query) : '');
    $redirects_table = $wpdb->prefix . 'genuis_redirects';
    $row = class_exists('Genuis_SEO_Redirects_Pro')
      ? Genuis_SEO_Redirects_Pro::match_redirect_for_path($raw_path)
      : $wpdb->get_row($wpdb->prepare("SELECT id, source_path, target_url, status_code, is_regex FROM {$redirects_table} WHERE source_path = %s LIMIT 1", $uri));

    if ($row) {
      $code = in_array(intval($row->status_code), [301, 302, 307, 410, 451], true) ? intval($row->status_code) : 301;
      $wpdb->query($wpdb->prepare("UPDATE {$redirects_table} SET hits = hits + 1 WHERE id = %d", intval($row->id)));
      if ($code === 410 || $code === 451) {
        status_header($code);
        nocache_headers();
        echo $code === 410 ? '<h1>410 Gone</h1><p>' . esc_html__('Cette page a été définitivement supprimée.', 'genuis-seo') . '</p>' : '<h1>451 Unavailable For Legal Reasons</h1>';
        exit;
      }
      if (!empty($row->target_url)) {
        $target = class_exists('Genuis_SEO_Redirects_Pro')
          ? Genuis_SEO_Redirects_Pro::resolve_effective_target($row, $raw_path)
          : esc_url_raw($row->target_url, ['http', 'https']);
        $target_raw_path = wp_parse_url($target, PHP_URL_PATH) ?: '/';
        $target_path = class_exists('Genuis_SEO_Config') ? Genuis_SEO_Config::strip_base_path($target_raw_path) : $target_raw_path;
        $target_query = (string) (wp_parse_url($target, PHP_URL_QUERY) ?: '');
        $target_full = $target_path . ($target_query !== '' ? ('?' . $target_query) : '');
        if ($target && $target_full !== $current_full) {
          wp_redirect($target, $code);
          exit;
        }
      }
    }

    if (is_404() && !$this->is_ignored_404_path($uri)) {
      $ref = isset($_SERVER['HTTP_REFERER']) && is_string($_SERVER['HTTP_REFERER']) ? substr(esc_url_raw(wp_unslash($_SERVER['HTTP_REFERER'])), 0, 255) : '';
      $now = current_time('mysql');
      $log_table = $wpdb->prefix . 'genuis_404_log';
      $wpdb->query($wpdb->prepare(
        "INSERT INTO {$log_table} (request_path, referrer, hits, last_seen) VALUES (%s, %s, 1, %s)
         ON DUPLICATE KEY UPDATE hits = hits + 1, referrer = VALUES(referrer), last_seen = VALUES(last_seen)",
        $uri, $ref, $now
      ));
      if (get_option('genuis_seo_404_email_alerts', '0') === '1') {
        $hits = intval($wpdb->get_var($wpdb->prepare("SELECT hits FROM {$log_table} WHERE request_path = %s", $uri)));
        $alert_key = 'genuis_404_alert_' . md5($uri);
        if ($hits >= 10 && !get_transient($alert_key)) {
          $admin_email = sanitize_email(get_option('admin_email', ''));
          if ($admin_email) {
            set_transient($alert_key, '1', DAY_IN_SECONDS);
            @wp_mail(
              $admin_email,
              '[Genuis SEO] Alerte 404 fréquente : ' . $uri,
              "Une erreur 404 a atteint {$hits} hits sur " . home_url($uri) . "\\nRéférent : {$ref}\\nCréez une redirection 301 dans WP Admin → Genuis SEO → Technique & 404."
            );
          }
        }
      }
    }
  }
}
`;

  const phpMigration = `<?php
if (!defined('ABSPATH')) exit;

class Genuis_SEO_Migration_Helper {
  private static function get_aioseo_table_map() {
    global $wpdb;
    $t = $wpdb->prefix . 'aioseo_posts';
    if ($wpdb->get_var($wpdb->prepare('SHOW TABLES LIKE %s', $t)) !== $t) return [];
    $rows = $wpdb->get_results("SELECT post_id, title, description, canonical_url, robots_noindex, robots_nofollow, og_title, og_description, og_image_custom_url FROM {$t}", ARRAY_A) ?: [];
    $map = [];
    foreach ($rows as $r) {
      $map[intval($r['post_id'])] = [
        'title' => (string) ($r['title'] ?? ''),
        'desc' => (string) ($r['description'] ?? ''),
        'canonical' => (string) ($r['canonical_url'] ?? ''),
        'noindex' => !empty($r['robots_noindex']) ? '1' : '0',
        'nofollow' => !empty($r['robots_nofollow']) ? '1' : '0',
        'og_title' => (string) ($r['og_title'] ?? ''),
        'og_desc' => (string) ($r['og_description'] ?? ''),
        'og_image' => (string) ($r['og_image_custom_url'] ?? ''),
      ];
    }
    return $map;
  }

  public static function snapshot_before_migration() {
    $snapshot = ['exported_at' => current_time('c'), 'yoast' => [], 'rankmath' => [], 'aioseo' => [], 'seopress' => []];
    $aio_map = self::get_aioseo_table_map();
    $paged = 1;
    $total = 0;
    $post_types = class_exists('Genuis_SEO_Sitemap_Llms') ? Genuis_SEO_Sitemap_Llms::get_sitemap_post_types() : ['post', 'page', 'product'];
    if (empty($post_types)) $post_types = ['post', 'page', 'product'];
    do {
      $ids = get_posts([
        'post_type' => $post_types,
        'posts_per_page' => 200,
        'paged' => $paged,
        'post_status' => 'any',
        'fields' => 'ids',
        'no_found_rows' => true,
      ]);
      foreach ($ids as $pid) {
        $total++;
        $snapshot['yoast'][$pid] = [
          'title' => get_post_meta($pid, '_yoast_wpseo_title', true),
          'desc' => get_post_meta($pid, '_yoast_wpseo_metadesc', true),
          'canonical' => get_post_meta($pid, '_yoast_wpseo_canonical', true),
          'focuskw' => get_post_meta($pid, '_yoast_wpseo_focuskw', true),
          'og_title' => get_post_meta($pid, '_yoast_wpseo_opengraph-title', true),
          'og_desc' => get_post_meta($pid, '_yoast_wpseo_opengraph-description', true),
          'og_image' => get_post_meta($pid, '_yoast_wpseo_opengraph-image', true),
        ];
        $snapshot['rankmath'][$pid] = [
          'title' => get_post_meta($pid, 'rank_math_title', true),
          'desc' => get_post_meta($pid, 'rank_math_description', true),
          'canonical' => get_post_meta($pid, 'rank_math_canonical_url', true),
          'focuskw' => get_post_meta($pid, 'rank_math_focus_keyword', true),
          'og_title' => get_post_meta($pid, 'rank_math_facebook_title', true),
          'og_desc' => get_post_meta($pid, 'rank_math_facebook_description', true),
          'og_image' => get_post_meta($pid, 'rank_math_facebook_image', true),
        ];
        $snapshot['aioseo'][$pid] = [
          'title' => get_post_meta($pid, '_aioseo_title', true) ?: ($aio_map[$pid]['title'] ?? ''),
          'desc' => get_post_meta($pid, '_aioseo_description', true) ?: ($aio_map[$pid]['desc'] ?? ''),
          'canonical' => get_post_meta($pid, '_aioseo_canonical_url', true) ?: ($aio_map[$pid]['canonical'] ?? ''),
        ];
        $snapshot['seopress'][$pid] = [
          'title' => get_post_meta($pid, '_seopress_titles_title', true),
          'desc' => get_post_meta($pid, '_seopress_titles_desc', true),
          'canonical' => get_post_meta($pid, '_seopress_robots_canonical', true),
          'focuskw' => get_post_meta($pid, '_seopress_analysis_target_kw', true),
        ];
      }
      $paged++;
    } while (count($ids) === 200 && $paged <= 250);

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
      '%%sitetitle%%' => get_bloginfo('name'),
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
    $sources = [
      'yoast' => ['title' => '_yoast_wpseo_title', 'desc' => '_yoast_wpseo_metadesc', 'canonical' => '_yoast_wpseo_canonical', 'focuskw' => '_yoast_wpseo_focuskw', 'og_title' => '_yoast_wpseo_opengraph-title', 'og_desc' => '_yoast_wpseo_opengraph-description', 'og_image' => '_yoast_wpseo_opengraph-image'],
      'rankmath' => ['title' => 'rank_math_title', 'desc' => 'rank_math_description', 'canonical' => 'rank_math_canonical_url', 'focuskw' => 'rank_math_focus_keyword', 'og_title' => 'rank_math_facebook_title', 'og_desc' => 'rank_math_facebook_description', 'og_image' => 'rank_math_facebook_image'],
      'aioseo' => ['title' => '_aioseo_title', 'desc' => '_aioseo_description', 'canonical' => '_aioseo_canonical_url'],
      'seopress' => ['title' => '_seopress_titles_title', 'desc' => '_seopress_titles_desc', 'canonical' => '_seopress_robots_canonical', 'focuskw' => '_seopress_analysis_target_kw'],
    ];
    foreach ($sources as $src => $keys) {
      if (empty($data[$src]) || !is_array($data[$src])) continue;
      foreach ($data[$src] as $pid => $vals) {
        if (!is_array($vals)) continue;
        foreach ($keys as $f => $mkey) {
          if (!empty($vals[$f])) {
            $clean = ($f === 'desc' || $f === 'og_desc') ? sanitize_textarea_field($vals[$f]) : sanitize_text_field($vals[$f]);
            update_post_meta(intval($pid), $mkey, $clean);
          }
        }
        $restored++;
      }
    }
    return $restored;
  }

  public static function import_redirects_from_other_plugins() {
    if (!Genuis_SEO_DB_Schema::tables_ready()) return 0;
    global $wpdb;
    $target_table = $wpdb->prefix . 'genuis_redirects';
    $imported = 0;

    // Rank Math redirections table
    $rm_table = $wpdb->prefix . 'rank_math_redirections';
    if ($wpdb->get_var($wpdb->prepare('SHOW TABLES LIKE %s', $rm_table)) === $rm_table) {
      $rm_rows = $wpdb->get_results("SELECT sources, url_to, header_code, status FROM {$rm_table} WHERE status = 'active'", ARRAY_A) ?: [];
      foreach ($rm_rows as $r) {
        $srcs = @unserialize($r['sources']);
        if (!is_array($srcs)) $srcs = json_decode((string) $r['sources'], true);
        if (!is_array($srcs)) continue;
        $code = in_array(intval($r['header_code']), [301, 302, 307, 410, 451], true) ? intval($r['header_code']) : 301;
        $dst = class_exists('Genuis_SEO_Redirects_Pro') ? Genuis_SEO_Redirects_Pro::normalize_target((string) ($r['url_to'] ?? '')) : '';
        foreach ($srcs as $s) {
          $pat = trim((string) ($s['pattern'] ?? ''));
          if ($pat === '') continue;
          $is_rx = (!empty($s['comparison']) && $s['comparison'] === 'regex') ? 1 : 0;
          if ($is_rx && class_exists('Genuis_SEO_Redirects_Pro') && !Genuis_SEO_Redirects_Pro::validate_safe_regex($pat)) continue;
          $src_norm = $is_rx ? $pat : Genuis_SEO_Config::strip_base_path('/' . ltrim($pat, '/'));
          if (class_exists('Genuis_SEO_Redirects_Pro') && !$is_rx && Genuis_SEO_Redirects_Pro::detect_redirect_conflict($src_norm, $dst, 0) !== '') continue;
          $wpdb->replace($target_table, [
            'source_path' => substr($src_norm, 0, 255),
            'target_url' => substr($dst, 0, 500),
            'status_code' => $code,
            'is_regex' => $is_rx,
            'hits' => 0,
            'created_at' => current_time('mysql'),
          ]);
          $imported++;
        }
      }
    }

    // Yoast SEO Premium redirects option
    $yoast_redirs = get_option('wpseo-premium-redirects-base', []);
    if (is_array($yoast_redirs)) {
      foreach ($yoast_redirs as $yr) {
        if (!is_array($yr) || empty($yr['origin'])) continue;
        $is_rx = (!empty($yr['format']) && $yr['format'] === 'regex') ? 1 : 0;
        $pat = trim((string) $yr['origin']);
        $code = in_array(intval($yr['type'] ?? 301), [301, 302, 307, 410, 451], true) ? intval($yr['type']) : 301;
        $dst = class_exists('Genuis_SEO_Redirects_Pro') ? Genuis_SEO_Redirects_Pro::normalize_target((string) ($yr['url'] ?? '')) : '';
        if ($is_rx && class_exists('Genuis_SEO_Redirects_Pro') && !Genuis_SEO_Redirects_Pro::validate_safe_regex($pat)) continue;
        $src_norm = $is_rx ? $pat : Genuis_SEO_Config::strip_base_path('/' . ltrim($pat, '/'));
        $wpdb->replace($target_table, [
          'source_path' => substr($src_norm, 0, 255),
          'target_url' => substr($dst, 0, 500),
          'status_code' => $code,
          'is_regex' => $is_rx,
          'hits' => 0,
          'created_at' => current_time('mysql'),
        ]);
        $imported++;
      }
    }

    return $imported;
  }

  public static function import_meta_non_destructive(&$redirects_imported = 0) {
    $aio_map = self::get_aioseo_table_map();
    $paged = 1;
    $imported = 0;
    $post_types = class_exists('Genuis_SEO_Sitemap_Llms') ? Genuis_SEO_Sitemap_Llms::get_sitemap_post_types() : ['post', 'page', 'product'];
    if (empty($post_types)) $post_types = ['post', 'page', 'product'];
    do {
      $posts = get_posts([
        'post_type' => $post_types,
        'posts_per_page' => 200,
        'paged' => $paged,
        'post_status' => 'any',
        'no_found_rows' => true,
      ]);
      foreach ($posts as $p) {
        $pid = $p->ID;
        if (!get_post_meta($pid, '_genuis_seo_title', true)) {
          $src_title = get_post_meta($pid, '_yoast_wpseo_title', true)
            ?: get_post_meta($pid, 'rank_math_title', true)
            ?: get_post_meta($pid, '_seopress_titles_title', true)
            ?: get_post_meta($pid, '_aioseo_title', true)
            ?: ($aio_map[$pid]['title'] ?? '');
          if ($src_title) {
            update_post_meta($pid, '_genuis_seo_title', sanitize_text_field(self::translate_seo_variables($src_title, $p)));
            $imported++;
          }
        }
        if (!get_post_meta($pid, '_genuis_seo_desc', true)) {
          $src_desc = get_post_meta($pid, '_yoast_wpseo_metadesc', true)
            ?: get_post_meta($pid, 'rank_math_description', true)
            ?: get_post_meta($pid, '_seopress_titles_desc', true)
            ?: get_post_meta($pid, '_aioseo_description', true)
            ?: ($aio_map[$pid]['desc'] ?? '');
          if ($src_desc) {
            update_post_meta($pid, '_genuis_seo_desc', sanitize_textarea_field(self::translate_seo_variables($src_desc, $p)));
          }
        }
        if (!get_post_meta($pid, '_genuis_seo_canonical', true)) {
          $src_can = get_post_meta($pid, '_yoast_wpseo_canonical', true)
            ?: get_post_meta($pid, 'rank_math_canonical_url', true)
            ?: get_post_meta($pid, '_seopress_robots_canonical', true)
            ?: get_post_meta($pid, '_aioseo_canonical_url', true)
            ?: ($aio_map[$pid]['canonical'] ?? '');
          if ($src_can) update_post_meta($pid, '_genuis_seo_canonical', Genuis_SEO_Config::normalize_local_url($src_can));
        }
        if (!get_post_meta($pid, '_genuis_seo_focus_keywords', true)) {
          $src_kw = get_post_meta($pid, '_yoast_wpseo_focuskw', true)
            ?: get_post_meta($pid, 'rank_math_focus_keyword', true)
            ?: get_post_meta($pid, '_seopress_analysis_target_kw', true);
          if ($src_kw) update_post_meta($pid, '_genuis_seo_focus_keywords', sanitize_text_field($src_kw));
        }
        if (!get_post_meta($pid, '_genuis_seo_og_title', true)) {
          $ogt = get_post_meta($pid, '_yoast_wpseo_opengraph-title', true)
            ?: get_post_meta($pid, 'rank_math_facebook_title', true)
            ?: get_post_meta($pid, '_seopress_social_fb_title', true)
            ?: ($aio_map[$pid]['og_title'] ?? '');
          if ($ogt) update_post_meta($pid, '_genuis_seo_og_title', sanitize_text_field(self::translate_seo_variables($ogt, $p)));
        }
        if (!get_post_meta($pid, '_genuis_seo_og_desc', true)) {
          $ogd = get_post_meta($pid, '_yoast_wpseo_opengraph-description', true)
            ?: get_post_meta($pid, 'rank_math_facebook_description', true)
            ?: get_post_meta($pid, '_seopress_social_fb_desc', true)
            ?: ($aio_map[$pid]['og_desc'] ?? '');
          if ($ogd) update_post_meta($pid, '_genuis_seo_og_desc', sanitize_textarea_field(self::translate_seo_variables($ogd, $p)));
        }
        if (!get_post_meta($pid, '_genuis_seo_og_image', true)) {
          $ogi = get_post_meta($pid, '_yoast_wpseo_opengraph-image', true)
            ?: get_post_meta($pid, 'rank_math_facebook_image', true)
            ?: get_post_meta($pid, '_seopress_social_fb_img', true)
            ?: ($aio_map[$pid]['og_image'] ?? '');
          if ($ogi) update_post_meta($pid, '_genuis_seo_og_image', Genuis_SEO_Config::normalize_local_url($ogi));
        }
        if (get_post_meta($pid, '_genuis_seo_noindex', true) === '') {
          $rm_robots = get_post_meta($pid, 'rank_math_robots', true);
          $ni = (get_post_meta($pid, '_yoast_wpseo_meta-robots-noindex', true) === '1')
            || (is_array($rm_robots) && in_array('noindex', $rm_robots, true))
            || (get_post_meta($pid, '_seopress_robots_index', true) === 'yes')
            || (!empty($aio_map[$pid]['noindex']) && $aio_map[$pid]['noindex'] === '1');
          if ($ni) update_post_meta($pid, '_genuis_seo_noindex', '1');
          $nf = (get_post_meta($pid, '_yoast_wpseo_meta-robots-nofollow', true) === '1')
            || (is_array($rm_robots) && in_array('nofollow', $rm_robots, true))
            || (get_post_meta($pid, '_seopress_robots_follow', true) === 'yes')
            || (!empty($aio_map[$pid]['nofollow']) && $aio_map[$pid]['nofollow'] === '1');
          if ($nf) update_post_meta($pid, '_genuis_seo_nofollow', '1');
        }
      }
      $paged++;
    } while (count($posts) === 200 && $paged <= 250);
    $redirects_imported = self::import_redirects_from_other_plugins();
    delete_transient('genuis_seo_migration_sim_cache');
    return $imported;
  }
}
`;

  const phpMigrationSimulator = `<?php
if (!defined('ABSPATH')) exit;

class Genuis_SEO_Migration_Simulator {
  public static function run_dry_run($force = false) {
    if (!$force) {
      $cached = get_transient('genuis_seo_migration_sim_cache');
      if (is_array($cached)) return $cached;
    }
    global $wpdb;
    $aio_table = $wpdb->prefix . 'aioseo_posts';
    $has_aio_table = ($wpdb->get_var($wpdb->prepare('SHOW TABLES LIKE %s', $aio_table)) === $aio_table);
    $aio_ids = $has_aio_table ? array_flip($wpdb->get_col("SELECT post_id FROM {$aio_table} WHERE (title IS NOT NULL AND title != '') OR (description IS NOT NULL AND description != '')") ?: []) : [];
    $paged = 1;
    $scanned = 0;
    $yoast_count = 0;
    $rankmath_count = 0;
    $aioseo_count = 0;
    $seopress_count = 0;
    $post_types = class_exists('Genuis_SEO_Sitemap_Llms') ? Genuis_SEO_Sitemap_Llms::get_sitemap_post_types() : ['post', 'page', 'product'];
    if (empty($post_types)) $post_types = ['post', 'page', 'product'];
    do {
      $ids = get_posts([
        'post_type' => $post_types,
        'posts_per_page' => 250,
        'paged' => $paged,
        'post_status' => 'publish',
        'fields' => 'ids',
        'no_found_rows' => true,
      ]);
      foreach ($ids as $pid) {
        $scanned++;
        if (get_post_meta($pid, '_yoast_wpseo_title', true) || get_post_meta($pid, '_yoast_wpseo_metadesc', true)) $yoast_count++;
        if (get_post_meta($pid, 'rank_math_title', true) || get_post_meta($pid, 'rank_math_description', true)) $rankmath_count++;
        if (get_post_meta($pid, '_aioseo_title', true) || get_post_meta($pid, '_aioseo_description', true) || isset($aio_ids[$pid])) $aioseo_count++;
        if (get_post_meta($pid, '_seopress_titles_title', true) || get_post_meta($pid, '_seopress_titles_desc', true)) $seopress_count++;
      }
      $paged++;
    } while (count($ids) === 250 && $paged <= 200);
    $res = [
      'scanned' => $scanned,
      'yoast' => $yoast_count,
      'rankmath' => $rankmath_count,
      'aioseo' => $aioseo_count,
      'seopress' => $seopress_count,
      'safe_mode' => true,
    ];
    set_transient('genuis_seo_migration_sim_cache', $res, 15 * MINUTE_IN_SECONDS);
    return $res;
  }
}
`;

  const phpTimeMachine = `<?php
if (!defined('ABSPATH')) exit;

class Genuis_SEO_Time_Machine {
  public static function meta_keys() {
    return [
      '_genuis_seo_faq_schema', '_genuis_seo_faq_q', '_genuis_seo_faq_a', '_genuis_seo_faq_items',
      '_genuis_seo_title', '_genuis_seo_desc', '_genuis_seo_canonical', '_genuis_seo_noindex',
      '_genuis_seo_nofollow', '_genuis_seo_noarchive', '_genuis_seo_nosnippet', '_genuis_seo_noimageindex',
      '_genuis_seo_og_title', '_genuis_seo_og_desc', '_genuis_seo_og_image',
      '_genuis_seo_schema_type', '_genuis_seo_schema_extra', '_genuis_seo_focus_keywords',
    ];
  }

  public static function capture_meta($post_id, $extra = []) {
    $data = is_array($extra) ? $extra : [];
    foreach (self::meta_keys() as $k) {
      $data[$k] = get_post_meta($post_id, $k, true);
    }
    return $data;
  }

  public static function list_recent_snapshots($limit = 20) {
    global $wpdb;
    $table = $wpdb->prefix . 'genuis_snapshots';
    return $wpdb->get_results($wpdb->prepare(
      "SELECT snapshot_uid, post_id, reason, created_at, rolled_back FROM {$table} ORDER BY id DESC LIMIT %d",
      intval($limit)
    ), ARRAY_A) ?: [];
  }

  public static function restore_snapshot($snapshot_uid_or_guard) {
    global $wpdb;
    $table = $wpdb->prefix . 'genuis_snapshots';
    $key = sanitize_text_field($snapshot_uid_or_guard);
    if ($key === '') return false;
    $row = $wpdb->get_row($wpdb->prepare("SELECT * FROM {$table} WHERE snapshot_uid = %s LIMIT 1", $key));
    if (!$row) {
      $like = '%"diffGuardId":"' . $wpdb->esc_like($key) . '"%';
      $row = $wpdb->get_row($wpdb->prepare("SELECT * FROM {$table} WHERE meta_before LIKE %s ORDER BY id DESC LIMIT 1", $like));
    }
    if (!$row) return false;
    $post_id = intval($row->post_id);
    if (!get_post($post_id)) return false;
    $upd = wp_update_post([
      'ID' => $post_id,
      'post_content' => $row->content_before,
    ], true);
    if (is_wp_error($upd)) return false;
    $meta = json_decode($row->meta_before ?: '{}', true);
    if (is_array($meta)) {
      foreach (self::meta_keys() as $k) {
        if (array_key_exists($k, $meta)) {
          if ($meta[$k] !== '' && $meta[$k] !== null && $meta[$k] !== []) update_post_meta($post_id, $k, $meta[$k]);
          else delete_post_meta($post_id, $k);
        }
      }
    }
    if (class_exists('Genuis_SEO_Internal_Links')) Genuis_SEO_Internal_Links::clear_caches();
    $wpdb->update($table, ['rolled_back' => 1], ['id' => intval($row->id)]);
    return $row->snapshot_uid;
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

  private function competing_plugin_active() {
    return defined('WPSEO_VERSION') || class_exists('RankMath') || defined('AIOSEO_VERSION');
  }

  public function render_visible_faq_block($content) {
    if (!is_singular() || !in_the_loop() || !is_main_query()) return $content;
    global $post;
    if (!$post || strpos($content, 'gs-faq-block') !== false) return $content;
    $items = get_post_meta($post->ID, '_genuis_seo_faq_items', true);
    if (!is_array($items) || empty($items)) {
      $q = trim((string) get_post_meta($post->ID, '_genuis_seo_faq_q', true));
      $a = trim((string) get_post_meta($post->ID, '_genuis_seo_faq_a', true));
      if ($q && $a) $items = [['q' => $q, 'a' => $a]];
    }
    if (!is_array($items) || empty($items)) return $content;
    $faq_html = '';
    foreach ($items as $it) {
      if (empty($it['q']) || empty($it['a'])) continue;
      $faq_html .= "\\n<details class=\\"gs-faq-block\\" style=\\"margin-top:1.1rem;padding:0.9rem 1.1rem;border:1px solid #cbd5e1;border-radius:10px;background:#f8fafc;\\">"
        . '<summary style="font-weight:700;cursor:pointer;">' . esc_html($it['q']) . '</summary>'
        . '<p style="margin:0.6rem 0 0;">' . esc_html($it['a']) . '</p></details>';
    }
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
    register_rest_route('genuis-seo/v1', '/auto-pages', [
      'methods' => 'POST',
      'callback' => [$this, 'handle_auto_pages'],
      'permission_callback' => [$this, 'verify_hmac_request'],
    ]);
  }

  // Strict Bridge V1 HMAC + Site Key / Key ID validation + dynamic SaaS URL sync
  public function verify_hmac_request($request) {
    $secret = get_option('genuis_seo_bridge_secret', '');
    if (!$secret) {
      return new WP_Error('genuis_missing_secret', 'Secret HMAC Genuis non configuré.', ['status' => 401]);
    }
    $configured_site_key = class_exists('Genuis_SEO_Config') ? Genuis_SEO_Config::get_site_key() : trim((string) get_option('genuis_seo_site_key', ''));
    $header_site_key = trim((string) $request->get_header('x-genuis-site-key'));
    if ($configured_site_key && $header_site_key && !hash_equals($configured_site_key, $header_site_key)) {
      return new WP_Error('genuis_invalid_site_key', 'Clé de site invalide.', ['status' => 403]);
    }
    $configured_key_id = trim((string) get_option('genuis_seo_key_id', ''));
    $header_key_id = trim((string) $request->get_header('x-genuis-key-id'));
    if ($configured_key_id && $header_key_id && !hash_equals($configured_key_id, $header_key_id)) {
      return new WP_Error('genuis_invalid_key_id', 'Key ID invalide.', ['status' => 403]);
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

    $header_saas_url = trim((string) $request->get_header('x-genuis-saas-url'));
    if ($header_saas_url && class_exists('Genuis_SEO_Config')) {
      Genuis_SEO_Config::record_working_saas_url($header_saas_url);
    }
    return true;
  }

  private function resolve_post_by_url($target_url) {
    $post_id = url_to_postid(esc_url_raw($target_url));
    if ($post_id > 0) return get_post($post_id);
    $path = wp_parse_url($target_url, PHP_URL_PATH);
    if ($path && $path !== '/') {
      $slug = sanitize_title(basename(untrailingslashit($path)));
      $types = class_exists('Genuis_SEO_Sitemap_Llms') ? Genuis_SEO_Sitemap_Llms::get_sitemap_post_types() : ['post', 'page', 'product'];
      if (empty($types)) $types = ['post', 'page', 'product'];
      $found = get_page_by_path($slug, OBJECT, $types);
      if ($found) return $found;
    }
    return null;
  }

  private function extract_faq_items_from_jsonld($faq_raw) {
    if (empty($faq_raw)) return [];
    $data = is_string($faq_raw) ? json_decode($faq_raw, true) : $faq_raw;
    if (!is_array($data) || empty($data['mainEntity']) || !is_array($data['mainEntity'])) return [];
    $items = [];
    foreach ($data['mainEntity'] as $node) {
      if (!is_array($node)) continue;
      $q = sanitize_text_field($node['name'] ?? '');
      $a_raw = is_array($node['acceptedAnswer'] ?? null) ? ($node['acceptedAnswer']['text'] ?? '') : '';
      $a = sanitize_textarea_field($a_raw);
      if ($q && $a) $items[] = ['q' => $q, 'a' => $a];
    }
    return $items;
  }

  public function handle_semantic_inject($request) {
    $params = $request->get_json_params();
    $target_url = sanitize_text_field($params['targetUrl'] ?? '');
    $h2 = sanitize_text_field($params['h2'] ?? '');
    $paragraph = wp_kses_post($params['paragraph'] ?? '');
    $faq_question = sanitize_text_field($params['faqQuestion'] ?? '');
    $faq_answer = sanitize_textarea_field($params['faqAnswer'] ?? '');
    $faq_jsonld = $params['faqJsonLd'] ?? '';
    $mode = sanitize_text_field($params['mode'] ?? 'manual');
    $placement = sanitize_key($params['placement'] ?? 'h2_section');
    $diff_guard_id = sanitize_text_field($params['diffGuardId'] ?? '');

    $parsed_faq_items = $this->extract_faq_items_from_jsonld($faq_jsonld);
    if (empty($parsed_faq_items) && $faq_question && $faq_answer) {
      $parsed_faq_items[] = ['q' => $faq_question, 'a' => $faq_answer];
    }

    if (!$target_url || ((!$h2 || !$paragraph) && empty($parsed_faq_items))) {
      return new WP_Error('genuis_invalid_payload', 'targetUrl ainsi que h2/paragraph ou faqJsonLd sont requis.', ['status' => 400]);
    }
    $post = $this->resolve_post_by_url($target_url);
    if (!$post) {
      return new WP_Error('genuis_post_not_found', 'Page cible introuvable dans WordPress.', ['status' => 404]);
    }

    $marker_seed = $h2 ?: ($parsed_faq_items[0]['q'] ?? wp_json_encode($parsed_faq_items));
    $marker = '<!-- genuis-inj:' . substr(md5((string) $marker_seed), 0, 10) . ' -->';
    if ($h2 && $paragraph && strpos($post->post_content, $marker) !== false) {
      return rest_ensure_response(['ok' => true, 'deduplicated' => true, 'postId' => $post->ID]);
    }

    $snap_meta = class_exists('Genuis_SEO_Time_Machine')
      ? Genuis_SEO_Time_Machine::capture_meta($post->ID, ['diffGuardId' => $diff_guard_id])
      : [
          '_genuis_seo_faq_schema' => get_post_meta($post->ID, '_genuis_seo_faq_schema', true),
          '_genuis_seo_faq_q' => get_post_meta($post->ID, '_genuis_seo_faq_q', true),
          '_genuis_seo_faq_a' => get_post_meta($post->ID, '_genuis_seo_faq_a', true),
          '_genuis_seo_faq_items' => get_post_meta($post->ID, '_genuis_seo_faq_items', true),
          'diffGuardId' => $diff_guard_id,
        ];
    $snapshot_id = Genuis_SEO_DB_Schema::save_snapshot($post->ID, $post->post_content, $snap_meta, $mode);

    if ($h2 && $paragraph) {
      $block_html = has_blocks($post->post_content)
        ? "\\n\\n" . $marker . "\\n<!-- wp:heading -->\\n<h2>" . esc_html($h2) . "</h2>\\n<!-- /wp:heading -->\\n"
          . "<!-- wp:paragraph -->\\n<p>" . $paragraph . "</p>\\n<!-- /wp:paragraph -->\\n"
        : "\\n\\n" . $marker . "\\n<h2>" . esc_html($h2) . "</h2>\\n<p>" . $paragraph . "</p>\\n";

      $new_content = ($placement === 'intro') ? ($block_html . "\\n" . $post->post_content) : ($post->post_content . $block_html);
      wp_update_post(['ID' => $post->ID, 'post_content' => $new_content]);
    }

    if (!empty($parsed_faq_items)) {
      $existing_items = get_post_meta($post->ID, '_genuis_seo_faq_items', true);
      if (!is_array($existing_items)) $existing_items = [];
      $by_q = [];
      foreach ($existing_items as $ex) {
        if (!empty($ex['q'])) $by_q[$ex['q']] = $ex;
      }
      foreach ($parsed_faq_items as $it) {
        $by_q[$it['q']] = $it;
      }
      $merged_items = array_values($by_q);
      update_post_meta($post->ID, '_genuis_seo_faq_items', $merged_items);
      update_post_meta($post->ID, '_genuis_seo_faq_q', $merged_items[0]['q']);
      update_post_meta($post->ID, '_genuis_seo_faq_a', $merged_items[0]['a']);
      $main_entities = array_map(function ($it) {
        return [
          '@type' => 'Question',
          'name' => $it['q'],
          'acceptedAnswer' => ['@type' => 'Answer', 'text' => $it['a']],
        ];
      }, $merged_items);
      update_post_meta($post->ID, '_genuis_seo_faq_schema', wp_json_encode([
        '@context' => 'https://schema.org',
        '@type' => 'FAQPage',
        'mainEntity' => $main_entities,
      ], JSON_HEX_TAG | JSON_HEX_AMP | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES));
    }

    if (class_exists('Genuis_SEO_Internal_Links')) {
      Genuis_SEO_Internal_Links::clear_caches();
    }

    return rest_ensure_response([
      'ok' => true,
      'snapshotId' => $snapshot_id,
      'diffGuardId' => $diff_guard_id ?: null,
      'postId' => $post->ID,
      'mode' => $mode,
      'placement' => $placement,
      'appliedAt' => current_time('c'),
    ]);
  }

  public function handle_content_gap($request) {
    $types = class_exists('Genuis_SEO_Sitemap_Llms') ? Genuis_SEO_Sitemap_Llms::get_sitemap_post_types() : ['post', 'page', 'product'];
    if (empty($types)) $types = ['post', 'page', 'product'];
    $posts = get_posts(['post_type' => $types, 'posts_per_page' => 50, 'post_status' => 'publish']);
    $gaps = [];
    foreach ($posts as $p) {
      $full_text = $p->post_content;
      if (class_exists('Genuis_SEO_Internal_Links')) {
        $extra = Genuis_SEO_Internal_Links::extract_builder_text_only($p->ID);
        if ($extra !== '') $full_text .= ' ' . $extra;
      }
      $words = class_exists('Genuis_SEO_Internal_Links') ? Genuis_SEO_Internal_Links::count_words_unicode($full_text) : str_word_count(wp_strip_all_tags($full_text));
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
    $snapshot_id = sanitize_text_field($params['snapshotId'] ?? ($params['diffGuardId'] ?? ''));
    $restored_uid = Genuis_SEO_Time_Machine::restore_snapshot($snapshot_id);
    if (!$restored_uid) {
      return new WP_Error('genuis_snapshot_missing', 'Snapshot introuvable.', ['status' => 404]);
    }
    return rest_ensure_response(['ok' => true, 'snapshotId' => $restored_uid, 'restoredAt' => current_time('c')]);
  }

  public function handle_auto_pages($request) {
    $params = $request->get_json_params();
    $pages = is_array($params['pages'] ?? null) ? $params['pages'] : [];
    if (empty($pages)) {
      return new WP_Error('genuis_invalid_pages', 'Aucune page fournie.', ['status' => 400]);
    }
    $results = [];
    foreach (array_slice($pages, 0, 6) as $p) {
      if (!is_array($p)) continue;
      $slug = sanitize_title(is_string($p['slug'] ?? null) ? $p['slug'] : '');
      $title = sanitize_text_field(is_string($p['title'] ?? null) ? $p['title'] : '');
      $content = wp_kses_post(is_string($p['content'] ?? null) ? $p['content'] : '');
      if (!$slug || !$title || !$content) continue;
      $existing = get_page_by_path($slug, OBJECT, 'page');
      if ($existing) {
        $snap_meta = class_exists('Genuis_SEO_Time_Machine') ? Genuis_SEO_Time_Machine::capture_meta($existing->ID) : [];
        Genuis_SEO_DB_Schema::save_snapshot($existing->ID, $existing->post_content, $snap_meta, 'auto_pages_update');
        wp_update_post(['ID' => $existing->ID, 'post_title' => $title, 'post_content' => $content, 'post_status' => 'publish']);
        $post_id = $existing->ID;
        $action = 'updated';
      } else {
        $post_id = wp_insert_post([
          'post_type' => 'page',
          'post_status' => 'publish',
          'post_name' => $slug,
          'post_title' => $title,
          'post_content' => $content,
        ]);
        $action = 'created';
      }
      if (!is_wp_error($post_id) && $post_id > 0) {
        $results[] = ['id' => intval($post_id), 'slug' => $slug, 'url' => get_permalink($post_id), 'action' => $action, 'status' => $action];
      }
    }
    if (array_key_exists('enableSitemap', $params)) {
      update_option('genuis_seo_sitemap_enabled', $params['enableSitemap'] ? '1' : '0', false);
    }
    flush_rewrite_rules(false);
    return rest_ensure_response(['ok' => true, 'pages' => $results, 'sitemapUrl' => home_url('/genuis-sitemap.xml')]);
  }

  public function render_injected_faq_schema() {
    if ($this->competing_plugin_active() || !is_singular()) return;
    global $post;
    if (!$post) return;
    if (get_post_meta($post->ID, '_genuis_seo_schema_type', true) === 'FAQPage') return;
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
    $screens = class_exists('Genuis_SEO_Sitemap_Llms') ? Genuis_SEO_Sitemap_Llms::get_sitemap_post_types() : ['post', 'page', 'product'];
    foreach ($screens as $screen) {
      add_meta_box('genuis_seo_watch_box', 'Genuis SEO — Veille Concurrentielle', [$this, 'render_sidebar_box'], $screen, 'side', 'high');
    }
  }

  public function render_sidebar_box($post) {
    global $wpdb;
    $full_text = $post->post_content;
    if (class_exists('Genuis_SEO_Internal_Links')) {
      $extra = Genuis_SEO_Internal_Links::extract_builder_text_only($post->ID);
      if ($extra !== '') $full_text .= ' ' . $extra;
    }
    $words = class_exists('Genuis_SEO_Internal_Links') ? Genuis_SEO_Internal_Links::count_words_unicode($full_text) : str_word_count(wp_strip_all_tags($full_text));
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
  private $good_bots = [
    'googlebot', 'google-extended', 'googleother', 'bingbot', 'yandex', 'duckduckbot',
    'applebot', 'applebot-extended', 'gptbot', 'chatgpt-user', 'claudebot',
    'perplexitybot', 'oai-searchbot', 'cohere-ai', 'meta-externalagent',
  ];
  private $bad_bots = [
    'ahrefsbot', 'semrushbot', 'mj12bot', 'dotbot', 'blexbot', 'scrapy',
    'bytespider', 'petalbot', 'ccbot', 'diffbot', 'dataforseobot',
  ];

  public function __construct() {
    add_action('init', [$this, 'maybe_block_bad_bot'], 1);
    add_action('shutdown', [$this, 'inspect_crawler_visit'], 5);
    add_action('genuis_seo_purge_bots_cron', [$this, 'purge_old_bot_logs']);
    if (!wp_next_scheduled('genuis_seo_purge_bots_cron')) {
      wp_schedule_event(time() + 3600, 'daily', 'genuis_seo_purge_bots_cron');
    }
  }

  private static $already_logged = false;

  public static function get_client_ip() {
    $trust_proxy = get_option('genuis_seo_trust_proxy_headers', '0') === '1';
    if ($trust_proxy) {
      $candidates = [];
      if (!empty($_SERVER['HTTP_CF_CONNECTING_IP']) && is_string($_SERVER['HTTP_CF_CONNECTING_IP'])) $candidates[] = $_SERVER['HTTP_CF_CONNECTING_IP'];
      if (!empty($_SERVER['HTTP_X_FORWARDED_FOR']) && is_string($_SERVER['HTTP_X_FORWARDED_FOR'])) {
        foreach (explode(',', $_SERVER['HTTP_X_FORWARDED_FOR']) as $part) {
          $candidates[] = trim($part);
        }
      }
      foreach ($candidates as $ip) {
        if (filter_var($ip, FILTER_VALIDATE_IP)) return $ip;
      }
    }
    $remote = is_string($_SERVER['REMOTE_ADDR'] ?? null) ? $_SERVER['REMOTE_ADDR'] : '';
    return filter_var($remote, FILTER_VALIDATE_IP) ? $remote : '';
  }

  private function get_list($base, $opt_name) {
    $custom_raw = trim((string) get_option($opt_name, ''));
    if ($custom_raw === '') return $base;
    $extra = array_filter(array_map(function ($line) {
      return strtolower(trim(sanitize_text_field($line)));
    }, preg_split('/[\\r\\n,]+/', $custom_raw)));
    return array_values(array_unique(array_merge($base, $extra)));
  }

  private function verify_rdns_if_enabled($family, $ip) {
    if (get_option('genuis_seo_verify_bot_dns', '0') !== '1' || !$ip) return true;
    $expected_suffixes = [];
    if (strpos($family, 'google') === 0) $expected_suffixes = ['.googlebot.com', '.google.com'];
    elseif ($family === 'bingbot') $expected_suffixes = ['.search.msn.com'];
    elseif ($family === 'applebot') $expected_suffixes = ['.applebot.apple.com'];
    if (empty($expected_suffixes)) return true;

    $cache_key = 'genuis_rdns_' . md5($family . '_' . $ip);
    $cached = get_transient($cache_key);
    if ($cached !== false) return $cached === '1';

    $host = @gethostbyaddr($ip);
    $ok = false;
    if (is_string($host) && $host !== '' && $host !== $ip) {
      $lower_host = strtolower($host);
      foreach ($expected_suffixes as $sfx) {
        if (substr($lower_host, -strlen($sfx)) === $sfx) {
          $resolved = @gethostbyname($host);
          if ($resolved === $ip) $ok = true;
          break;
        }
      }
    }
    set_transient($cache_key, $ok ? '1' : '0', DAY_IN_SECONDS);
    return $ok;
  }

  private function detect_bot($ua) {
    $lower = strtolower((string) $ua);
    if (!$lower) return null;
    foreach ($this->get_list($this->bad_bots, 'genuis_seo_custom_bad_bots') as $b) {
      if ($b !== '' && strpos($lower, $b) !== false) return ['family' => $b, 'kind' => 'bad'];
    }
    foreach ($this->get_list($this->good_bots, 'genuis_seo_custom_good_bots') as $b) {
      if ($b !== '' && strpos($lower, $b) !== false) return ['family' => $b, 'kind' => 'good'];
    }
    return null;
  }

  private function increment_rate_limit($ip) {
    $bucket = intval(floor(time() / 60));
    if (function_exists('wp_using_ext_object_cache') && wp_using_ext_object_cache()) {
      $ckey = 'genuis_rl_' . $bucket . '_' . md5($ip);
      $added = wp_cache_add($ckey, 1, 'genuis_seo', 90);
      if (!$added) {
        return intval(wp_cache_incr($ckey, 1, 'genuis_seo'));
      }
      return 1;
    }
    if (class_exists('Genuis_SEO_DB_Schema') && Genuis_SEO_DB_Schema::table_exists('genuis_rate_limits')) {
      global $wpdb;
      $table = $wpdb->prefix . 'genuis_rate_limits';
      $ip_hash = md5($bucket . '|' . $ip);
      $expires = gmdate('Y-m-d H:i:s', ($bucket + 2) * 60);
      $wpdb->query($wpdb->prepare(
        "INSERT INTO {$table} (ip_hash, bucket, hits, expires_at) VALUES (%s, %d, 1, %s) ON DUPLICATE KEY UPDATE hits = hits + 1",
        $ip_hash,
        $bucket,
        $expires
      ));
      return intval($wpdb->get_var($wpdb->prepare("SELECT hits FROM {$table} WHERE ip_hash = %s AND bucket = %d", $ip_hash, $bucket)));
    }
    return 1;
  }

  private function maybe_forward_bot_event($ua, $path, $status_code, $ip, $reason = 'crawler_visit') {
    if (get_option('genuis_seo_forward_bots', '0') !== '1') return;
    $site_key = class_exists('Genuis_SEO_Config') ? Genuis_SEO_Config::get_site_key() : get_option('genuis_seo_site_key', '');
    $saas_url = class_exists('Genuis_SEO_Config') ? Genuis_SEO_Config::get_saas_url() : '';
    if (!$site_key || !$saas_url) return;
    $fwd_key = 'genuis_fwd_cap_' . md5($reason . gmdate('YmdHi'));
    $fwd_cnt = intval(get_transient($fwd_key));
    if ($fwd_cnt >= 10) return;
    set_transient($fwd_key, $fwd_cnt + 1, MINUTE_IN_SECONDS);
    $clean_ua = trim(substr(sanitize_text_field((string) $ua), 0, 240));
    if (strlen($clean_ua) < 2) $clean_ua = 'Unknown/RateLimited';
    wp_remote_post($saas_url . '/v1/collect/bot', [
      'timeout' => 2,
      'blocking' => false,
      'headers' => ['Content-Type' => 'application/json'],
      'body' => wp_json_encode([
        'siteKey' => $site_key,
        'userAgent' => $clean_ua,
        'path' => substr($path, 0, 240),
        'statusCode' => intval($status_code),
        'ip' => $ip,
        'reason' => $reason,
        'source' => 'wordpress_plugin',
      ]),
    ]);
  }

  public function maybe_block_bad_bot() {
    if (is_admin() || wp_doing_ajax() || wp_doing_cron() || is_user_logged_in()) return;
    if (get_option('genuis_seo_block_bad_bots', '0') !== '1') return;
    $raw_req = is_string($_SERVER['REQUEST_URI'] ?? null) ? $_SERVER['REQUEST_URI'] : '/';
    $raw_path = wp_parse_url($raw_req, PHP_URL_PATH) ?: '/';
    $rel_path = class_exists('Genuis_SEO_Config') ? Genuis_SEO_Config::strip_base_path($raw_path) : $raw_path;
    $path = substr(sanitize_text_field($rel_path), 0, 255);
    if (preg_match('/\\.(css|js|png|jpe?g|webp|gif|svg|ico|woff2?|ttf|map)$/i', $path)) return;
    if ($path === '/robots.txt' || strpos($path, 'sitemap') !== false || strpos($path, 'llms.txt') !== false) return;

    $ua = is_string($_SERVER['HTTP_USER_AGENT'] ?? null) ? $_SERVER['HTTP_USER_AGENT'] : '';
    $hit = $this->detect_bot($ua);
    $ip = self::get_client_ip();

    $spoofed_good_bot = ($hit && $hit['kind'] === 'good' && !$this->verify_rdns_if_enabled($hit['family'], $ip));
    $rate_exceeded = false;
    if ($ip) {
      $accept_lang = is_string($_SERVER['HTTP_ACCEPT_LANGUAGE'] ?? null) ? $_SERVER['HTTP_ACCEPT_LANGUAGE'] : '';
      $accept = is_string($_SERVER['HTTP_ACCEPT'] ?? null) ? $_SERVER['HTTP_ACCEPT'] : '';
      $is_browser = ($ua !== '' && $accept_lang !== '' && strpos($accept, 'text/html') !== false);
      $limit = ($hit && $hit['kind'] === 'good' && !$spoofed_good_bot) ? 120 : ($is_browser ? 150 : 60);
      $cnt = $this->increment_rate_limit($ip);
      if ($cnt > $limit) $rate_exceeded = true;
    }

    $is_bad_ua = ($hit && $hit['kind'] === 'bad') || $spoofed_good_bot;
    if (!$is_bad_ua && !$rate_exceeded) return;

    self::$already_logged = true;
    $status = ($rate_exceeded && !$is_bad_ua) ? 429 : 403;
    $family = $spoofed_good_bot ? ('spoofed_' . $hit['family']) : ($is_bad_ua ? $hit['family'] : 'rate_limit');
    $reason = $rate_exceeded ? 'rate_limit_blocked' : 'bot_shield_403';

    if (Genuis_SEO_DB_Schema::tables_ready()) {
      $db_throttle = $ip ? ('genuis_db_blk_' . md5($ip)) : '';
      if (!$db_throttle || !get_transient($db_throttle)) {
        if ($db_throttle) set_transient($db_throttle, 1, 15);
        global $wpdb;
        $wpdb->insert($wpdb->prefix . 'genuis_bot_stats', [
          'bot_family' => sanitize_text_field($family),
          'bot_kind' => 'bad',
          'user_agent' => substr(sanitize_text_field($ua ?: 'Unknown/RateLimited'), 0, 255),
          'request_path' => $path,
          'status_code' => $status,
          'observed_at' => current_time('mysql'),
        ]);
      }
    }
    $this->maybe_forward_bot_event($ua, $path, $status, $ip, $reason);

    status_header($status);
    nocache_headers();
    if ($status === 429) header('Retry-After: 60');
    header('Content-Type: text/plain; charset=UTF-8');
    echo $status === 429 ? '429 Too Many Requests - Rate limited by Genuis SEO Shield' : '403 Forbidden - Blocked by Genuis SEO Bot Shield';
    exit;
  }

  public function purge_old_bot_logs() {
    global $wpdb;
    if (Genuis_SEO_DB_Schema::tables_ready()) {
      $bot_cutoff = gmdate('Y-m-d H:i:s', time() - 30 * 86400);
      $log_cutoff = gmdate('Y-m-d H:i:s', time() - 90 * 86400);
      $wpdb->query($wpdb->prepare("DELETE FROM {$wpdb->prefix}genuis_bot_stats WHERE observed_at < %s", $bot_cutoff));
      $wpdb->query($wpdb->prepare("DELETE FROM {$wpdb->prefix}genuis_404_log WHERE last_seen < %s", $log_cutoff));
    }
    if (Genuis_SEO_DB_Schema::table_exists('genuis_rate_limits')) {
      $wpdb->query($wpdb->prepare("DELETE FROM {$wpdb->prefix}genuis_rate_limits WHERE expires_at < %s", gmdate('Y-m-d H:i:s')));
    }
    if (Genuis_SEO_DB_Schema::table_exists('genuis_consent_log')) {
      $wpdb->query($wpdb->prepare("DELETE FROM {$wpdb->prefix}genuis_consent_log WHERE recorded_at < %s", gmdate('Y-m-d H:i:s', time() - 180 * 86400)));
    }
  }

  public function inspect_crawler_visit() {
    if (self::$already_logged) return;
    if (is_admin() || wp_doing_ajax() || wp_doing_cron()) return;
    $raw_ua = (string) ($_SERVER['HTTP_USER_AGENT'] ?? '');
    $hit = $this->detect_bot($raw_ua);
    if (!$hit || !Genuis_SEO_DB_Schema::tables_ready()) return;
    $family = $hit['family'];
    $kind = $hit['kind'];
    global $wpdb;
    $raw_path = wp_parse_url($_SERVER['REQUEST_URI'] ?? '/', PHP_URL_PATH) ?: '/';
    $path = substr(sanitize_text_field(class_exists('Genuis_SEO_Config') ? Genuis_SEO_Config::strip_base_path($raw_path) : $raw_path), 0, 255);
    $status = intval(http_response_code() ?: 200);
    $wpdb->insert($wpdb->prefix . 'genuis_bot_stats', [
      'bot_family' => sanitize_text_field($family),
      'bot_kind' => $kind,
      'user_agent' => substr(sanitize_text_field($raw_ua), 0, 255),
      'request_path' => $path,
      'status_code' => $status,
      'observed_at' => current_time('mysql'),
    ]);
    $this->maybe_forward_bot_event($raw_ua, $path, $status, self::get_client_ip(), 'crawler_visit');
  }

  public static function suggest_redirect_for_404($path) {
    $clean_path = class_exists('Genuis_SEO_Config') ? Genuis_SEO_Config::strip_base_path($path) : $path;
    $slug = sanitize_title(basename(untrailingslashit($clean_path)));
    if (!$slug) return null;
    $types = get_post_types(['public' => true], 'names');
    unset($types['attachment']);
    $candidate = get_page_by_path($slug, OBJECT, array_values($types));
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
    add_action('wp_ajax_genuis_save_elementor_seo', [$this, 'ajax_save_elementor_seo']);
    add_action('elementor/editor/footer', [$this, 'render_builder_drawer']);
    add_action('wp_footer', [$this, 'maybe_render_frontend_builder_drawer'], 99);
  }

  public static function signed_saas_post($endpoint, $payload_array, $timeout = 20) {
    $site_key = class_exists('Genuis_SEO_Config') ? Genuis_SEO_Config::get_site_key() : get_option('genuis_seo_site_key', '${safeKey}');
    $secret = get_option('genuis_seo_bridge_secret', '');
    $key_id = trim((string) get_option('genuis_seo_key_id', '')) ?: 'geniis-prod-v1';
    $candidates = class_exists('Genuis_SEO_Config')
      ? Genuis_SEO_Config::get_candidate_saas_urls()
      : array_filter([defined('GENUIS_SEO_DEFAULT_SAAS_URL') ? GENUIS_SEO_DEFAULT_SAAS_URL : '']);
    if (empty($candidates)) {
      return new WP_Error('genuis_missing_saas_url', 'Renseignez l’URL du domaine SaaS Genuis SEO dans les réglages.');
    }
    if (!$secret) {
      return new WP_Error('genuis_missing_secret', 'Renseignez le secret Bridge V1 HMAC dans les réglages Genuis SEO.');
    }
    $body = wp_json_encode($payload_array);
    $last_res = null;
    foreach ($candidates as $idx => $base_url) {
      $ts = strval(time());
      $nonce = bin2hex(random_bytes(12));
      $sig = hash_hmac('sha256', $ts . '.' . $nonce . '.' . $body, $secret);
      $res = wp_remote_post(rtrim($base_url, '/') . $endpoint, [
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
      $last_res = $res;
      if (!is_wp_error($res)) {
        $code = intval(wp_remote_retrieve_response_code($res));
        if ($code > 0 && $code < 500) {
          if ($idx > 0 && $code < 400 && class_exists('Genuis_SEO_Config')) {
            Genuis_SEO_Config::record_working_saas_url($base_url);
          }
          return $res;
        }
      }
    }
    return $last_res;
  }

  public function register_assistant_box() {
    $types = class_exists('Genuis_SEO_Sitemap_Llms') ? Genuis_SEO_Sitemap_Llms::get_sitemap_post_types() : ['post', 'page', 'product'];
    foreach ($types as $pt) {
      add_meta_box(
        'genuis_seo_assistant',
        $this->brand_name() . ' 1.0 — Assistant SEO, Veille Concurrentielle & Courbes Mots-Clés',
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

  public function maybe_render_frontend_builder_drawer() {
    if (is_admin()) return;
    $is_builder = isset($_GET['bricks']) || isset($_GET['ct_builder']) || isset($_GET['et_fb']) || isset($_GET['fl_builder']) || isset($_GET['elementor-preview']) || isset($_GET['vc_editable']) || isset($_GET['vcv-action']);
    if (!$is_builder) return;
    $this->render_builder_drawer();
  }

  public function render_builder_drawer() {
    $post_id = intval($_GET['post'] ?? ($_GET['post_id'] ?? ($_GET['p'] ?? 0)));
    if ($post_id <= 0) $post_id = intval(get_the_ID() ?: get_queried_object_id());
    if ($post_id > 0 && !current_user_can('edit_post', $post_id)) return;
    if ($post_id <= 0 && !current_user_can('edit_posts') && !current_user_can('genuis_seo_edit')) return;
    $nonce = wp_create_nonce('genuis_elementor_seo_nonce');
    $assist_nonce = wp_create_nonce('genuis_seo_assistant_nonce');
    $seo_title = $post_id ? (string) get_post_meta($post_id, '_genuis_seo_title', true) : '';
    $seo_desc = $post_id ? (string) get_post_meta($post_id, '_genuis_seo_desc', true) : '';
    $seo_kw = $post_id ? (string) get_post_meta($post_id, '_genuis_seo_focus_keywords', true) : '';
    $seo_canon = $post_id ? (string) get_post_meta($post_id, '_genuis_seo_canonical', true) : '';
    $seo_noindex = $post_id && get_post_meta($post_id, '_genuis_seo_noindex', true) === '1';
    $seo_nofollow = $post_id && get_post_meta($post_id, '_genuis_seo_nofollow', true) === '1';
    $og_title = $post_id ? (string) get_post_meta($post_id, '_genuis_seo_og_title', true) : '';
    $og_desc = $post_id ? (string) get_post_meta($post_id, '_genuis_seo_og_desc', true) : '';
    $og_image = $post_id ? (string) get_post_meta($post_id, '_genuis_seo_og_image', true) : '';
    $schema_type = $post_id ? ((string) get_post_meta($post_id, '_genuis_seo_schema_type', true) ?: 'Article') : 'Article';
    $php_score = ($post_id && class_exists('Genuis_SEO_Content_Score')) ? Genuis_SEO_Content_Score::compute_php_score($post_id) : 0;
    ?>
    <div id="gseo-el-wrap" style="position:fixed;bottom:16px;right:16px;z-index:999999;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;">
      <button type="button" id="gseo-el-toggle" style="background:#0f172a;color:#f8fafc;border:1.5px solid #0d9488;padding:8px 13px;border-radius:10px;font-size:12px;font-weight:700;cursor:pointer;box-shadow:0 8px 20px rgba(0,0,0,.3);">
        <?php echo esc_html($this->brand_name()); ?> · <span id="gseo-el-badge"><?php echo intval($php_score); ?>/100</span>
      </button>
      <div id="gseo-el-drawer" style="display:none;margin-top:8px;width:360px;max-width:calc(100vw - 32px);max-height:78vh;overflow-y:auto;background:#ffffff;color:#0f172a;border:1px solid #cbd5e1;border-radius:14px;padding:14px;box-shadow:0 18px 44px rgba(15,23,42,.32);font-size:12px;">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
          <strong><?php echo esc_html($this->brand_name()); ?> (Éditeur Visuel)</strong>
          <button type="button" id="gseo-el-close" style="background:none;border:none;font-size:18px;cursor:pointer;color:#64748b;">×</button>
        </div>
        <div style="display:flex;gap:4px;margin-bottom:10px;">
          <button type="button" class="gseo-el-tab" data-t="seo" style="flex:1;padding:6px;border:1px solid #0d9488;background:#0d9488;color:#fff;border-radius:6px;font-weight:600;cursor:pointer;">SEO &amp; Score</button>
          <button type="button" class="gseo-el-tab" data-t="social" style="flex:1;padding:6px;border:1px solid #cbd5e1;background:#f8fafc;color:#0f172a;border-radius:6px;font-weight:600;cursor:pointer;">Social &amp; Schema</button>
          <button type="button" class="gseo-el-tab" data-t="ia" style="flex:1;padding:6px;border:1px solid #cbd5e1;background:#f8fafc;color:#0f172a;border-radius:6px;font-weight:600;cursor:pointer;">Assistant IA</button>
        </div>

        <div id="gseo-el-pane-seo">
          <label style="display:block;font-weight:600;margin-bottom:3px;">Titre SEO <span id="gseo-el-tc" style="color:#64748b;"></span></label>
          <input type="text" id="gseo-el-title" value="<?php echo esc_attr($seo_title); ?>" maxlength="70" style="width:100%;padding:6px 8px;border:1px solid #cbd5e1;border-radius:6px;margin-bottom:8px;" />
          <label style="display:block;font-weight:600;margin-bottom:3px;">Meta description <span id="gseo-el-dc" style="color:#64748b;"></span></label>
          <textarea id="gseo-el-desc" rows="2" maxlength="165" style="width:100%;padding:6px 8px;border:1px solid #cbd5e1;border-radius:6px;margin-bottom:8px;"><?php echo esc_textarea($seo_desc); ?></textarea>
          <label style="display:block;font-weight:600;margin-bottom:3px;">Mots-clés cibles (virgules)</label>
          <input type="text" id="gseo-el-kw" value="<?php echo esc_attr($seo_kw); ?>" style="width:100%;padding:6px 8px;border:1px solid #cbd5e1;border-radius:6px;margin-bottom:8px;" />
          <label style="display:block;font-weight:600;margin-bottom:3px;">URL Canonique</label>
          <input type="text" id="gseo-el-canon" value="<?php echo esc_attr($seo_canon); ?>" placeholder="/slug/ ou https://..." style="width:100%;padding:6px 8px;border:1px solid #cbd5e1;border-radius:6px;margin-bottom:8px;" />
          <div style="display:flex;gap:12px;margin-bottom:8px;">
            <label style="display:flex;align-items:center;gap:5px;"><input type="checkbox" id="gseo-el-noindex" <?php checked($seo_noindex); ?> /> <code>noindex</code></label>
            <label style="display:flex;align-items:center;gap:5px;"><input type="checkbox" id="gseo-el-nofollow" <?php checked($seo_nofollow); ?> /> <code>nofollow</code></label>
          </div>
        </div>

        <div id="gseo-el-pane-social" style="display:none;">
          <label style="display:block;font-weight:600;margin-bottom:3px;">Type Schema JSON-LD</label>
          <select id="gseo-el-schema" style="width:100%;padding:6px 8px;border:1px solid #cbd5e1;border-radius:6px;margin-bottom:8px;">
            <?php foreach (['Article','BlogPosting','WebPage','FAQPage','HowTo','LocalBusiness','Service','Product','Event','VideoObject','Person'] as $st): ?>
              <option value="<?php echo esc_attr($st); ?>" <?php selected($schema_type, $st); ?>><?php echo esc_html($st); ?></option>
            <?php endforeach; ?>
          </select>
          <label style="display:block;font-weight:600;margin-bottom:3px;">Titre OpenGraph / X</label>
          <input type="text" id="gseo-el-ogt" value="<?php echo esc_attr($og_title); ?>" maxlength="95" style="width:100%;padding:6px 8px;border:1px solid #cbd5e1;border-radius:6px;margin-bottom:8px;" />
          <label style="display:block;font-weight:600;margin-bottom:3px;">Description OpenGraph / X</label>
          <textarea id="gseo-el-ogd" rows="2" maxlength="200" style="width:100%;padding:6px 8px;border:1px solid #cbd5e1;border-radius:6px;margin-bottom:8px;"><?php echo esc_textarea($og_desc); ?></textarea>
          <label style="display:block;font-weight:600;margin-bottom:3px;">Image OpenGraph</label>
          <input type="text" id="gseo-el-ogi" value="<?php echo esc_attr($og_image); ?>" placeholder="/wp-content/uploads/..." style="width:100%;padding:6px 8px;border:1px solid #cbd5e1;border-radius:6px;margin-bottom:8px;" />
        </div>

        <div id="gseo-el-pane-ia" style="display:none;">
          <button type="button" id="gseo-el-assist-btn" style="width:100%;background:#0f172a;color:#fff;border:none;padding:7px 10px;border-radius:6px;font-weight:700;cursor:pointer;margin-bottom:8px;">Charger recommandations IA (HMAC)</button>
          <div id="gseo-el-assist-out" style="max-height:220px;overflow-y:auto;border:1px solid #e2e8f0;border-radius:8px;padding:8px;background:#f8fafc;">Cliquez pour récupérer titres SEO et mots-clés liés.</div>
        </div>

        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-top:8px;padding-top:8px;border-top:1px solid #e2e8f0;">
          <span id="gseo-el-status" style="font-size:11px;color:#0f766e;"></span>
          <button type="button" id="gseo-el-save" style="background:#0d9488;color:#fff;border:none;padding:7px 12px;border-radius:6px;font-weight:700;cursor:pointer;">Enregistrer SEO</button>
        </div>
      </div>
    </div>
    <script>
    (function(){
      var gseoAjax = '<?php echo esc_js(admin_url('admin-ajax.php')); ?>';
      var pid = <?php echo intval($post_id); ?> || (window.elementor && window.elementor.config && window.elementor.config.document ? Number(window.elementor.config.document.id) : 0);
      var tog = document.getElementById('gseo-el-toggle');
      var drw = document.getElementById('gseo-el-drawer');
      var cls = document.getElementById('gseo-el-close');
      var btn = document.getElementById('gseo-el-save');
      if (!tog || !drw || !btn) return;
      function updCounts(){
        var ti = document.getElementById('gseo-el-title'), di = document.getElementById('gseo-el-desc');
        var tc = document.getElementById('gseo-el-tc'), dc = document.getElementById('gseo-el-dc');
        if (ti && tc) tc.textContent = '(' + ti.value.length + '/65)';
        if (di && dc) dc.textContent = '(' + di.value.length + '/165)';
      }
      updCounts();
      document.getElementById('gseo-el-title')?.addEventListener('input', updCounts);
      document.getElementById('gseo-el-desc')?.addEventListener('input', updCounts);
      tog.addEventListener('click', function(){ drw.style.display = drw.style.display === 'none' ? 'block' : 'none'; });
      cls && cls.addEventListener('click', function(){ drw.style.display = 'none'; });
      drw.querySelectorAll('.gseo-el-tab').forEach(function(tb){
        tb.addEventListener('click', function(){
          drw.querySelectorAll('.gseo-el-tab').forEach(function(x){ x.style.background = '#f8fafc'; x.style.color = '#0f172a'; x.style.borderColor = '#cbd5e1'; });
          tb.style.background = '#0d9488'; tb.style.color = '#fff'; tb.style.borderColor = '#0d9488';
          ['seo','social','ia'].forEach(function(k){
            var p = document.getElementById('gseo-el-pane-' + k);
            if (p) p.style.display = (k === tb.dataset.t) ? 'block' : 'none';
          });
        });
      });
      document.getElementById('gseo-el-assist-btn')?.addEventListener('click', function(){
        var out = document.getElementById('gseo-el-assist-out');
        if (!pid) { out.textContent = 'ID de page introuvable.'; return; }
        out.textContent = 'Analyse HMAC...';
        var liveDomText = '';
        var bArea = document.querySelector('.elementor-section-wrap, .et_builder_inner_content, .ct-inner-content, #bricks-content, .vc_row, .entry-content, main');
        if (bArea) liveDomText = (bArea.innerText || bArea.textContent || '').trim();
        var afd = new FormData();
        afd.append('action', 'genuis_seo_assist');
        afd.append('nonce', '<?php echo esc_js($assist_nonce); ?>');
        afd.append('post_id', String(pid));
        afd.append('title', document.getElementById('gseo-el-title').value);
        if (liveDomText) afd.append('content', liveDomText.substring(0, 15000));
        afd.append('period', '30d');
        fetch(gseoAjax, { method: 'POST', body: afd })
          .then(function(r){ return r.json(); })
          .then(function(j){
            if (!j.success) { out.textContent = 'Erreur : ' + (j.data || 'indisponible'); return; }
            var d = j.data || {};
            var html = '<strong>Titres proposés :</strong><br/>' + (d.suggestedTitles || []).slice(0, 3).map(function(t){
              return '<div style="margin:4px 0;"><a href="#" class="gseo-el-pick" data-t="' + String(t).replace(/"/g, '&quot;') + '">' + String(t).replace(/</g, '&lt;') + '</a></div>';
            }).join('');
            if (d.suggestedMetaDescription) {
              html += '<div style="margin-top:8px;padding-top:6px;border-top:1px dashed #cbd5e1;"><strong>Méta :</strong> ' + String(d.suggestedMetaDescription).replace(/</g, '&lt;') + ' <button type="button" class="gseo-el-pick-desc" data-d="' + String(d.suggestedMetaDescription).replace(/"/g, '&quot;') + '" style="margin-left:6px;font-size:10px;padding:2px 6px;background:#0d9488;color:#fff;border:none;border-radius:4px;cursor:pointer;">Appliquer</button></div>';
            }
            out.innerHTML = html;
            out.querySelectorAll('.gseo-el-pick').forEach(function(a){
              a.addEventListener('click', function(ev){
                ev.preventDefault();
                document.getElementById('gseo-el-title').value = a.getAttribute('data-t') || '';
                updCounts();
              });
            });
            out.querySelectorAll('.gseo-el-pick-desc').forEach(function(b){
              b.addEventListener('click', function(ev){
                ev.preventDefault();
                var dsc = b.getAttribute('data-d') || '';
                if (dsc) { document.getElementById('gseo-el-desc').value = dsc; updCounts(); }
              });
            });
          })
          .catch(function(){ out.textContent = 'Erreur réseau'; });
      });
      btn.addEventListener('click', function(){
        var st = document.getElementById('gseo-el-status');
        if (!pid) { st.textContent = 'Post ID manquant.'; return; }
        st.textContent = 'Enregistrement...';
        var fd = new FormData();
        fd.append('action', 'genuis_save_elementor_seo');
        fd.append('nonce', '<?php echo esc_js($nonce); ?>');
        fd.append('post_id', String(pid));
        fd.append('seo_title', document.getElementById('gseo-el-title').value);
        fd.append('seo_desc', document.getElementById('gseo-el-desc').value);
        fd.append('focus_kw', document.getElementById('gseo-el-kw').value);
        fd.append('canonical', document.getElementById('gseo-el-canon').value);
        fd.append('schema_type', document.getElementById('gseo-el-schema').value);
        fd.append('og_title', document.getElementById('gseo-el-ogt').value);
        fd.append('og_desc', document.getElementById('gseo-el-ogd').value);
        fd.append('og_image', document.getElementById('gseo-el-ogi').value);
        if (document.getElementById('gseo-el-noindex').checked) fd.append('noindex', '1');
        if (document.getElementById('gseo-el-nofollow').checked) fd.append('nofollow', '1');
        fetch(gseoAjax, { method: 'POST', body: fd })
          .then(function(r){ return r.json(); })
          .then(function(j){
            if (j.success && j.data && typeof j.data.score === 'number') {
              var b = document.getElementById('gseo-el-badge');
              if (b) b.textContent = j.data.score + '/100';
            }
            st.textContent = j.success ? 'Enregistré ✓' : ('Erreur: ' + (j.data || 'échec'));
          })
          .catch(function(){ st.textContent = 'Erreur réseau'; });
      });
    })();
    </script>
    <?php
  }

  public function ajax_save_elementor_seo() {
    check_ajax_referer('genuis_elementor_seo_nonce', 'nonce');
    $post_id = intval($_POST['post_id'] ?? 0);
    if (!$post_id || !current_user_can('edit_post', $post_id)) wp_send_json_error('forbidden', 403);
    $s = function ($k) {
      return class_exists('Genuis_SEO_Config') ? Genuis_SEO_Config::post_str($k) : (is_string($_POST[$k] ?? null) ? wp_unslash($_POST[$k]) : '');
    };
    update_post_meta($post_id, '_genuis_seo_title', sanitize_text_field($s('seo_title')));
    update_post_meta($post_id, '_genuis_seo_desc', sanitize_textarea_field($s('seo_desc')));
    $kw_parts = array_slice(array_filter(array_map('sanitize_text_field', array_map('trim', explode(',', $s('focus_kw'))))), 0, 5);
    update_post_meta($post_id, '_genuis_seo_focus_keywords', implode(', ', $kw_parts));
    $canon = $s('canonical');
    if (class_exists('Genuis_SEO_Config')) $canon = Genuis_SEO_Config::normalize_local_url($canon);
    update_post_meta($post_id, '_genuis_seo_canonical', $canon);
    update_post_meta($post_id, '_genuis_seo_noindex', !empty($_POST['noindex']) ? '1' : '0');
    update_post_meta($post_id, '_genuis_seo_nofollow', !empty($_POST['nofollow']) ? '1' : '0');
    update_post_meta($post_id, '_genuis_seo_og_title', sanitize_text_field($s('og_title')));
    update_post_meta($post_id, '_genuis_seo_og_desc', sanitize_textarea_field($s('og_desc')));
    $ogi = $s('og_image');
    if (class_exists('Genuis_SEO_Config')) $ogi = Genuis_SEO_Config::normalize_local_url($ogi);
    update_post_meta($post_id, '_genuis_seo_og_image', $ogi);
    $st = sanitize_text_field($s('schema_type'));
    if ($st) update_post_meta($post_id, '_genuis_seo_schema_type', $st);
    $score = class_exists('Genuis_SEO_Content_Score') ? Genuis_SEO_Content_Score::compute_php_score($post_id) : 0;
    wp_send_json_success(['saved' => true, 'score' => $score]);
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

      function syncEditorContent(newContent) {
        if (typeof newContent !== 'string') return;
        try {
          if (window.wp && window.wp.data && window.wp.data.dispatch) {
            const disp = window.wp.data.dispatch('core/editor');
            if (disp && typeof disp.editPost === 'function') {
              disp.editPost({ content: newContent });
            }
          }
        } catch(e) {}
        try {
          if (window.tinymce && typeof window.tinymce.get === 'function') {
            const tmce = window.tinymce.get('content');
            if (tmce) tmce.setContent(newContent);
          }
        } catch(e) {}
        const classic = document.getElementById('content');
        if (classic) classic.value = newContent;
      }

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
        const gbEditor = (window.wp && window.wp.data && window.wp.data.select) ? window.wp.data.select('core/editor') : null;
        const gbTitle = gbEditor && gbEditor.getEditedPostAttribute ? gbEditor.getEditedPostAttribute('title') : '';
        const titleEl = document.getElementById('title') || document.querySelector('.editor-post-title__input');
        const title = (typeof gbTitle === 'string' && gbTitle.trim()) ? gbTitle : (titleEl ? (titleEl.value || titleEl.textContent || '') : '');
        let liveContent = '';
        try {
          if (gbEditor && typeof gbEditor.getEditedPostContent === 'function') {
            liveContent = gbEditor.getEditedPostContent() || '';
          }
        } catch(e) {}
        if (!liveContent && window.tinymce && typeof window.tinymce.get === 'function') {
          const tmce = window.tinymce.get('content');
          if (tmce) liveContent = tmce.getContent() || '';
        }
        if (!liveContent) {
          const classic = document.getElementById('content');
          if (classic && classic.value) liveContent = classic.value;
        }
        const period = document.getElementById('gs-v2-period').value;
        statusEl.textContent = 'Chargement sécurisé (Bridge V1 HMAC)...';
        const fd = new FormData();
        fd.append('action', 'genuis_seo_assist');
        fd.append('nonce', nonce);
        fd.append('post_id', postId);
        fd.append('title', title);
        fd.append('content', liveContent);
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
              if (inp) {
                inp.value = btn.getAttribute('data-title') || '';
                inp.dispatchEvent(new Event('input', { bubbles: true }));
              }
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
              if (ij.success && ij.data.new_content) syncEditorContent(ij.data.new_content);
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
        if (j.success && j.data.new_content) syncEditorContent(j.data.new_content);
        statusEl.textContent = j.success ? 'Contenu et métas FAQ restaurés depuis ' + j.data.restored : 'Aucun snapshot SQL disponible.';
      });
    })();
    </script>
    <?php
  }

  public function ajax_seo_assist() {
    check_ajax_referer('genuis_seo_assistant_nonce', 'nonce');
    $post_id = intval($_POST['post_id'] ?? 0);
    if ($post_id > 0 && !current_user_can('edit_post', $post_id)) wp_send_json_error('forbidden', 403);
    if (!current_user_can('edit_posts') && !current_user_can('genuis_seo_edit')) wp_send_json_error('forbidden', 403);
    $post = get_post($post_id);
    $raw_title = class_exists('Genuis_SEO_Config') ? Genuis_SEO_Config::post_str('title') : (is_string($_POST['title'] ?? null) ? wp_unslash($_POST['title']) : '');
    $title = sanitize_text_field($raw_title !== '' ? $raw_title : ($post ? $post->post_title : ''));
    $raw_content = class_exists('Genuis_SEO_Config') ? Genuis_SEO_Config::post_str('content') : (is_string($_POST['content'] ?? null) ? wp_unslash($_POST['content']) : '');
    $content = $raw_content !== '' ? $raw_content : ($post ? $post->post_content : '');
    if ($post && class_exists('Genuis_SEO_Internal_Links')) {
      $btxt = Genuis_SEO_Internal_Links::extract_builder_text_only($post->ID);
      if ($btxt !== '') $content .= "\n" . $btxt;
    }
    $period_raw = class_exists('Genuis_SEO_Config') ? Genuis_SEO_Config::post_str('period', '30d') : '30d';
    $period = sanitize_text_field($period_raw ?: '30d');
    $res = self::signed_saas_post('/api/integrations/wordpress/seo-assist', [
      'siteUrl' => home_url('/'),
      'title' => $title,
      'content' => $content,
      'period' => $period,
    ], 15);
    if (is_wp_error($res)) wp_send_json_error($res->get_error_message());
    $code = intval(wp_remote_retrieve_response_code($res));
    $body = json_decode(wp_remote_retrieve_body($res), true);
    if ($code < 200 || $code >= 300 || !$body || empty($body['ok'])) {
      wp_send_json_error($body['error'] ?? ('HTTP ' . $code));
    }
    wp_send_json_success($body);
  }

  public function ajax_inject_keyword() {
    check_ajax_referer('genuis_seo_assistant_nonce', 'nonce');
    $post_id = intval($_POST['post_id'] ?? 0);
    if (!current_user_can('edit_post', $post_id)) wp_send_json_error('forbidden', 403);
    $post = get_post($post_id);
    if (!$post) wp_send_json_error('post_not_found');

    $s = function ($k) {
      return class_exists('Genuis_SEO_Config') ? Genuis_SEO_Config::post_str($k) : (is_string($_POST[$k] ?? null) ? wp_unslash($_POST[$k]) : '');
    };
    $h2 = sanitize_text_field($s('h2'));
    $paragraph = wp_kses_post($s('paragraph'));
    $faq_q = sanitize_text_field($s('faq_q'));
    $faq_a = sanitize_textarea_field($s('faq_a'));

    if ((!$h2 || !$paragraph) && (!$faq_q || !$faq_a)) {
      wp_send_json_error('empty_payload');
    }

    $marker_seed = $h2 ?: $faq_q;
    $marker = '<!-- genuis-inj:' . substr(md5($marker_seed), 0, 10) . ' -->';
    if ($h2 && $paragraph && strpos($post->post_content, $marker) !== false) {
      wp_send_json_success(['deduplicated' => true, 'new_content' => $post->post_content]);
    }

    $snap_meta = class_exists('Genuis_SEO_Time_Machine')
      ? Genuis_SEO_Time_Machine::capture_meta($post_id)
      : [
          '_genuis_seo_faq_schema' => get_post_meta($post_id, '_genuis_seo_faq_schema', true),
          '_genuis_seo_faq_q' => get_post_meta($post_id, '_genuis_seo_faq_q', true),
          '_genuis_seo_faq_a' => get_post_meta($post_id, '_genuis_seo_faq_a', true),
          '_genuis_seo_faq_items' => get_post_meta($post_id, '_genuis_seo_faq_items', true),
        ];
    $snap_id = Genuis_SEO_DB_Schema::save_snapshot($post_id, $post->post_content, $snap_meta, 'manual_inject');

    $new_content = $post->post_content;
    if ($h2 && $paragraph) {
      $block = has_blocks($post->post_content)
        ? "\\n\\n" . $marker . "\\n<!-- wp:heading -->\\n<h2>" . esc_html($h2) . "</h2>\\n<!-- /wp:heading -->\\n<!-- wp:paragraph -->\\n<p>" . $paragraph . "</p>\\n<!-- /wp:paragraph -->"
        : "\\n\\n" . $marker . "\\n<h2>" . esc_html($h2) . "</h2>\\n<p>" . $paragraph . "</p>";
      $new_content = $post->post_content . $block;
      wp_update_post(['ID' => $post_id, 'post_content' => $new_content]);
    }

    if ($faq_q && $faq_a) {
      $existing_items = get_post_meta($post_id, '_genuis_seo_faq_items', true);
      if (!is_array($existing_items)) $existing_items = [];
      $by_q = [];
      foreach ($existing_items as $ex) {
        if (!empty($ex['q'])) $by_q[$ex['q']] = $ex;
      }
      $by_q[$faq_q] = ['q' => $faq_q, 'a' => $faq_a];
      $merged_items = array_values($by_q);
      update_post_meta($post_id, '_genuis_seo_faq_items', $merged_items);
      update_post_meta($post_id, '_genuis_seo_faq_q', $merged_items[0]['q']);
      update_post_meta($post_id, '_genuis_seo_faq_a', $merged_items[0]['a']);
      $main_entities = array_map(function ($it) {
        return [
          '@type' => 'Question',
          'name' => $it['q'],
          'acceptedAnswer' => ['@type' => 'Answer', 'text' => $it['a']],
        ];
      }, $merged_items);
      update_post_meta($post_id, '_genuis_seo_faq_schema', wp_json_encode([
        '@context' => 'https://schema.org',
        '@type' => 'FAQPage',
        'mainEntity' => $main_entities,
      ], JSON_HEX_TAG | JSON_HEX_AMP | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES));
    }
    wp_send_json_success(['snapshot_id' => $snap_id, 'new_content' => $new_content]);
  }

  public function ajax_rollback_post() {
    check_ajax_referer('genuis_seo_assistant_nonce', 'nonce');
    $post_id = intval($_POST['post_id'] ?? 0);
    if (!current_user_can('edit_post', $post_id)) wp_send_json_error('forbidden', 403);
    global $wpdb;
    $row = $wpdb->get_row($wpdb->prepare(
      "SELECT snapshot_uid FROM {$wpdb->prefix}genuis_snapshots WHERE post_id = %d AND rolled_back = 0 ORDER BY id DESC LIMIT 1",
      $post_id
    ));
    if (!$row) wp_send_json_error('no_snapshot');
    Genuis_SEO_Time_Machine::restore_snapshot($row->snapshot_uid);
    $restored_content = (string) get_post_field('post_content', $post_id);
    wp_send_json_success(['restored' => $row->snapshot_uid, 'new_content' => $restored_content]);
  }
}
`;

  const phpAuditDashboard = `<?php
if (!defined('ABSPATH')) exit;

class Genuis_SEO_Audit_Dashboard {
  public function __construct() {
    add_action('wp_ajax_genuis_run_wp_audit', [$this, 'ajax_run_audit']);
    add_action('wp_ajax_genuis_test_hmac_connection', [$this, 'ajax_test_connection']);
    add_action('wp_ajax_genuis_fetch_wp_analytics', [$this, 'ajax_fetch_analytics']);
  }

  private function can_manage() {
    return current_user_can('manage_options') || current_user_can('genuis_seo_manage_settings');
  }

  public function ajax_test_connection() {
    check_ajax_referer('genuis_wp_audit_nonce', 'nonce');
    if (!$this->can_manage()) wp_send_json_error('forbidden', 403);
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

  public function ajax_fetch_analytics() {
    check_ajax_referer('genuis_wp_audit_nonce', 'nonce');
    if (!$this->can_manage()) wp_send_json_error('forbidden', 403);
    $range = sanitize_text_field(wp_unslash($_POST['range'] ?? '28d'));
    $res = Genuis_SEO_Assistant::signed_saas_post('/api/integrations/wordpress/search-analytics', [
      'siteUrl' => home_url('/'),
      'range' => $range,
    ], 20);
    if (is_wp_error($res)) wp_send_json_error($res->get_error_message());
    $body = json_decode(wp_remote_retrieve_body($res), true);
    if (!$body || empty($body['ok'])) wp_send_json_error($body['error'] ?? 'analytics_unavailable');
    wp_send_json_success($body);
  }

  public function ajax_run_audit() {
    check_ajax_referer('genuis_wp_audit_nonce', 'nonce');
    if (!$this->can_manage()) wp_send_json_error('forbidden', 403);
    $mode = sanitize_text_field(wp_unslash($_POST['mode'] ?? 'seo'));
    $url = esc_url_raw(wp_unslash($_POST['url'] ?? home_url('/')));
    $res = Genuis_SEO_Assistant::signed_saas_post('/api/integrations/wordpress/audit', [
      'mode' => $mode,
      'url' => $url,
      'siteUrl' => home_url('/'),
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
define('GENUIS_SEO_DB_VERSION', '1.5.0');
define('GENUIS_SEO_DEFAULT_SAAS_URL', '${safeAppUrl}');
define('GENUIS_SEO_DEFAULT_SITE_KEY', '${safeKey}');
define('GENUIS_SEO_PLUGIN_FILE', __FILE__);

class Genuis_SEO_Config {
  public static function post_str($key, $default = '') {
    if (!isset($_POST[$key]) || !is_string($_POST[$key])) return $default;
    return wp_unslash($_POST[$key]);
  }

  public static function req_str($key, $default = '') {
    if (!isset($_REQUEST[$key]) || !is_string($_REQUEST[$key])) return $default;
    return wp_unslash($_REQUEST[$key]);
  }

  public static function get_site_key() {
    $stored = trim((string) get_option('genuis_seo_site_key', ''));
    if ($stored !== '') return $stored;
    return defined('GENUIS_SEO_DEFAULT_SITE_KEY') ? trim((string) GENUIS_SEO_DEFAULT_SITE_KEY) : '';
  }

  public static function ensure_defaults_persisted() {
    if (get_option('genuis_seo_site_key', '') === '' && defined('GENUIS_SEO_DEFAULT_SITE_KEY') && GENUIS_SEO_DEFAULT_SITE_KEY !== '') {
      update_option('genuis_seo_site_key', GENUIS_SEO_DEFAULT_SITE_KEY, false);
    }
    $existing_saas = trim((string) get_option('genuis_seo_saas_url', ''));
    if ($existing_saas === '' && defined('GENUIS_SEO_DEFAULT_SAAS_URL') && GENUIS_SEO_DEFAULT_SAAS_URL && !self::is_ephemeral_url(GENUIS_SEO_DEFAULT_SAAS_URL)) {
      update_option('genuis_seo_saas_url', rtrim(GENUIS_SEO_DEFAULT_SAAS_URL, '/'), false);
    }
  }

  public static function is_ephemeral_url($url) {
    $host = strtolower((string) wp_parse_url((string) $url, PHP_URL_HOST));
    if (!$host || $host === 'localhost' || $host === '127.0.0.1') return true;
    foreach (['ais-dev-', 'ais-pre-', '.local', '.test', '.invalid'] as $marker) {
      if (strpos($host, $marker) !== false) return true;
    }
    return false;
  }

  public static function get_candidate_saas_urls() {
    $list = [];
    $primary = trim((string) get_option('genuis_seo_saas_url', ''));
    if ($primary !== '') {
      $clean = esc_url_raw($primary, ['http', 'https']);
      if ($clean) $list[] = rtrim($clean, '/');
    }
    $raw_fallbacks = (string) get_option('genuis_seo_saas_fallback_urls', '');
    if ($raw_fallbacks !== '') {
      foreach (preg_split('/[\\r\\n,]+/', $raw_fallbacks) as $fb) {
        $fb = trim($fb);
        if ($fb === '') continue;
        $clean_fb = esc_url_raw($fb, ['http', 'https']);
        if ($clean_fb) $list[] = rtrim($clean_fb, '/');
      }
    }
    $def = defined('GENUIS_SEO_DEFAULT_SAAS_URL') ? trim((string) GENUIS_SEO_DEFAULT_SAAS_URL) : '';
    if ($def !== '') {
      $clean_def = esc_url_raw($def, ['http', 'https']);
      if ($clean_def) $list[] = rtrim($clean_def, '/');
    }
    $list = array_values(array_unique(array_filter($list)));
    usort($list, function ($a, $b) {
      $ea = self::is_ephemeral_url($a) ? 1 : 0;
      $eb = self::is_ephemeral_url($b) ? 1 : 0;
      return $ea <=> $eb;
    });
    return $list;
  }

  public static function get_saas_url() {
    $candidates = self::get_candidate_saas_urls();
    return !empty($candidates) ? $candidates[0] : '';
  }

  public static function record_working_saas_url($new_url) {
    $clean = esc_url_raw((string) $new_url, ['https']);
    if (!$clean || self::is_ephemeral_url($clean)) return false;
    $clean = rtrim($clean, '/');
    $current = trim((string) get_option('genuis_seo_saas_url', ''));
    if ($current !== '' && rtrim($current, '/') !== $clean) {
      $fbs = array_filter(array_map('trim', preg_split('/[\\r\\n,]+/', (string) get_option('genuis_seo_saas_fallback_urls', ''))));
      if (!in_array(rtrim($current, '/'), $fbs, true) && !self::is_ephemeral_url($current)) {
        array_unshift($fbs, rtrim($current, '/'));
        update_option('genuis_seo_saas_fallback_urls', implode("\\n", array_slice($fbs, 0, 5)), false);
      }
    }
    if (rtrim($current, '/') !== $clean) {
      update_option('genuis_seo_saas_url', $clean, false);
      delete_transient('genuis_seo_update_manifest');
      return true;
    }
    return false;
  }

  public static function format_seo_template($template, $ctx = []) {
    $tpl = (string) $template;
    if ($tpl === '') return '';
    $sitename = sanitize_text_field(get_bloginfo('name'));
    $sep = apply_filters('document_title_separator', '-');
    $paged = max(1, intval(get_query_var('paged') ?: get_query_var('page') ?: 1));
    $page_str = $paged > 1 ? ('Page ' . $paged) : '';

    $post_obj = isset($ctx['post']) && is_object($ctx['post']) ? $ctx['post'] : null;
    $term_obj = isset($ctx['term']) && is_object($ctx['term']) ? $ctx['term'] : null;
    $post_id = intval($ctx['post_id'] ?? ($post_obj ? $post_obj->ID : get_queried_object_id()));

    $title = (string) ($ctx['title'] ?? '');
    if ($title === '') {
      if ($post_id > 0 && ($post_obj || get_post($post_id))) {
        $title = get_the_title($post_id);
      } elseif ($term_obj && !empty($term_obj->name)) {
        $title = $term_obj->name;
      } elseif (!empty($ctx['archive_title'])) {
        $title = $ctx['archive_title'];
      } elseif (!empty($ctx['date'])) {
        $title = $ctx['date'];
      } elseif (is_front_page()) {
        $title = get_bloginfo('name');
      } else {
        $title = single_term_title('', false) ?: single_post_title('', false);
      }
    }

    $cat = (string) ($ctx['category'] ?? '');
    if ($cat === '' && $term_obj && !empty($term_obj->name)) {
      $cat = $term_obj->name;
    } elseif ($cat === '' && $post_id > 0) {
      $terms = get_the_terms($post_id, 'category');
      if (is_array($terms) && !empty($terms) && !is_wp_error($terms)) $cat = $terms[0]->name;
    }

    $excerpt = (string) ($ctx['excerpt'] ?? '');
    if ($excerpt === '' && $term_obj && !empty($term_obj->description)) {
      $excerpt = wp_trim_words(wp_strip_all_tags($term_obj->description), 26, '...');
    } elseif ($excerpt === '' && $post_id > 0) {
      $p = $post_obj ?: get_post($post_id);
      if ($p) $excerpt = wp_trim_words(wp_strip_all_tags($p->post_excerpt ?: $p->post_content), 26, '...');
    }

    $author = (string) ($ctx['author'] ?? (is_author() ? get_the_author_meta('display_name', get_queried_object_id()) : ''));
    $search = (string) ($ctx['search'] ?? (is_search() ? get_search_query() : ''));
    $repl = [
      '%%title%%' => $title,
      '%%sep%%' => $sep,
      '%%sitename%%' => $sitename,
      '%%sitetitle%%' => $sitename,
      '%%page%%' => $page_str,
      '%%category%%' => $cat,
      '%%tag%%' => $cat,
      '%%excerpt%%' => $excerpt,
      '%%term_description%%' => $excerpt,
      '%%currentyear%%' => gmdate('Y'),
      '%%currentmonth%%' => gmdate('m'),
      '%%searchphrase%%' => $search,
      '%%author%%' => $author,
      '%%date%%' => (string) ($ctx['date'] ?? ''),
      '%%archive%%' => (string) ($ctx['archive_title'] ?? ''),
    ];
    $out = strtr($tpl, $repl);
    $out = preg_replace('/\\s+' . preg_quote($sep, '/') . '\\s+' . preg_quote($sep, '/') . '\\s+/', ' ' . $sep . ' ', $out);
    $out = preg_replace('/\\s+/', ' ', (string) $out);
    return trim((string) $out, " \\t\\n\\r\\0\\x0B" . $sep);
  }

  public static function get_base_path() {
    $path = wp_parse_url(home_url('/'), PHP_URL_PATH) ?: '/';
    $trimmed = rtrim($path, '/');
    return ($trimmed === '' || $trimmed === '/') ? '' : $trimmed;
  }

  public static function strip_base_path($raw_path) {
    $path = '/' . ltrim((string) $raw_path, '/');
    $base = self::get_base_path();
    if ($base !== '' && ($path === $base || strpos($path, $base . '/') === 0)) {
      $path = substr($path, strlen($base));
      if ($path === '' || $path === false) return '/';
    }
    return '/' . ltrim((string) $path, '/');
  }

  public static function is_staging_environment() {
    if (function_exists('wp_get_environment_type')) {
      $env = wp_get_environment_type();
      if (in_array($env, ['local', 'development', 'staging'], true)) return true;
    }
    $host = strtolower((string) wp_parse_url(home_url('/'), PHP_URL_HOST));
    if (!$host) return false;
    if ($host === 'localhost' || $host === '127.0.0.1') return true;
    foreach (['.local', '.test', '.staging', '.invalid', 'staging.', 'dev.', 'preprod.', 'ais-dev-'] as $marker) {
      if (strpos($host, $marker) !== false) return true;
    }
    return false;
  }

  public static function normalize_local_url($raw_url) {
    $raw = trim((string) $raw_url);
    if ($raw === '') return '';
    if (strpos($raw, '/') === 0 && strpos($raw, '//') !== 0) {
      return sanitize_text_field(self::strip_base_path($raw));
    }
    $clean = esc_url_raw($raw, ['http', 'https']);
    if (!$clean) return '';
    $home_host = strtolower(preg_replace('/^www\\./', '', (string) wp_parse_url(home_url('/'), PHP_URL_HOST)));
    $host = strtolower(preg_replace('/^www\\./', '', (string) wp_parse_url($clean, PHP_URL_HOST)));
    if ($home_host && $host === $home_host) {
      $path = wp_parse_url($clean, PHP_URL_PATH) ?: '/';
      $path = self::strip_base_path($path);
      $query = wp_parse_url($clean, PHP_URL_QUERY);
      return $path . ($query ? ('?' . $query) : '');
    }
    return $clean;
  }

  public static function resolve_local_url($stored) {
    $val = trim((string) $stored);
    if ($val === '') return '';
    if (strpos($val, '/') === 0 && strpos($val, '//') !== 0) {
      $rel = self::strip_base_path($val);
      return esc_url_raw(home_url($rel), ['http', 'https']);
    }
    return esc_url_raw($val, ['http', 'https']);
  }

  private static function rewrite_prefixes($current_home, $last_home) {
    $prefixes = [];
    if ($last_home !== '') {
      $prefixes[] = $last_home;
      $alt = (strpos($last_home, 'https://') === 0) ? ('http://' . substr($last_home, 8)) : (strpos($last_home, 'http://') === 0 ? ('https://' . substr($last_home, 7)) : '');
      if ($alt && $alt !== $current_home) $prefixes[] = $alt;
    }
    if (strpos($current_home, 'https://') === 0) {
      $prefixes[] = 'http://' . substr($current_home, 8);
    }
    return array_values(array_unique(array_filter($prefixes)));
  }

  public static function maybe_handle_domain_change() {
    $current_home = rtrim(home_url('/'), '/');
    if (!$current_home) return;
    $last_home = rtrim((string) get_option('genuis_seo_last_home_url', ''), '/');
    $needs_https_fix = (strpos($current_home, 'https://') === 0 && get_option('genuis_seo_https_normalized', '') !== $current_home);
    if ($last_home === $current_home && !$needs_https_fix) return;

    $prefixes = self::rewrite_prefixes($current_home, $last_home);
    if (!empty($prefixes)) {
      foreach (['genuis_seo_cookie_policy_url', 'genuis_seo_default_og_image', 'genuis_seo_whitelabel_logo', 'genuis_seo_org_logo'] as $opt) {
        $val = (string) get_option($opt, '');
        foreach ($prefixes as $px) {
          if ($val && strpos($val, $px) === 0) {
            $rel = substr($val, strlen($px)) ?: '/';
            update_option($opt, self::normalize_local_url($rel), false);
            break;
          }
        }
      }
      foreach (['genuis_seo_robots_txt', 'genuis_seo_llms_custom'] as $txt_opt) {
        $txt = (string) get_option($txt_opt, '');
        if ($txt !== '') {
          $new_txt = str_replace($prefixes, $current_home, $txt);
          if ($new_txt !== $txt) update_option($txt_opt, $new_txt, false);
        }
      }
      $ilog = get_option('genuis_seo_indexnow_log', []);
      if (is_array($ilog) && !empty($ilog)) {
        foreach ($ilog as &$entry) {
          if (!empty($entry['url'])) $entry['url'] = str_replace($prefixes, $current_home, $entry['url']);
        }
        unset($entry);
        update_option('genuis_seo_indexnow_log', $ilog, false);
      }

      global $wpdb;
      foreach ($prefixes as $px) {
        $like = $wpdb->esc_like($px) . '%';
        if (class_exists('Genuis_SEO_DB_Schema') && Genuis_SEO_DB_Schema::tables_ready()) {
          $table = $wpdb->prefix . 'genuis_redirects';
          $rows = $wpdb->get_results($wpdb->prepare("SELECT id, target_url FROM {$table} WHERE target_url LIKE %s", $like));
          if ($rows) {
            foreach ($rows as $r) {
              $rel = substr($r->target_url, strlen($px)) ?: '/';
              $wpdb->update($table, ['target_url' => self::normalize_local_url($rel)], ['id' => intval($r->id)]);
            }
          }
          $snap_tbl = $wpdb->prefix . 'genuis_snapshots';
          $snaps = $wpdb->get_results($wpdb->prepare("SELECT id, content_before, meta_before FROM {$snap_tbl} WHERE content_before LIKE %s OR meta_before LIKE %s LIMIT 200", '%' . $wpdb->esc_like($px) . '%', '%' . $wpdb->esc_like($px) . '%'));
          if ($snaps) {
            foreach ($snaps as $sn) {
              $wpdb->update($snap_tbl, [
                'content_before' => str_replace($px, $current_home, (string) $sn->content_before),
                'meta_before' => str_replace($px, $current_home, (string) $sn->meta_before),
              ], ['id' => intval($sn->id)]);
            }
          }
        }
        $meta_rows = $wpdb->get_results($wpdb->prepare(
          "SELECT meta_id, meta_value FROM {$wpdb->postmeta} WHERE meta_key IN ('_genuis_seo_canonical', '_genuis_seo_og_image') AND meta_value LIKE %s",
          $like
        ));
        if ($meta_rows) {
          foreach ($meta_rows as $mr) {
            $rel_val = substr($mr->meta_value, strlen($px)) ?: '/';
            $wpdb->update($wpdb->postmeta, ['meta_value' => self::normalize_local_url($rel_val)], ['meta_id' => intval($mr->meta_id)]);
          }
        }
        $faq_rows = $wpdb->get_results($wpdb->prepare(
          "SELECT meta_id, meta_value FROM {$wpdb->postmeta} WHERE meta_key IN ('_genuis_seo_faq_a', '_genuis_seo_faq_schema', '_genuis_seo_faq_items') AND meta_value LIKE %s",
          '%' . $wpdb->esc_like($px) . '%'
        ));
        if ($faq_rows) {
          foreach ($faq_rows as $fr) {
            $wpdb->update($wpdb->postmeta, ['meta_value' => str_replace($px, $current_home, (string) $fr->meta_value)], ['meta_id' => intval($fr->meta_id)]);
          }
        }
        $term_rows = $wpdb->get_results($wpdb->prepare(
          "SELECT meta_id, meta_value FROM {$wpdb->termmeta} WHERE meta_key IN ('_genuis_seo_term_canonical', '_genuis_seo_term_og_image') AND meta_value LIKE %s",
          $like
        ));
        if ($term_rows) {
          foreach ($term_rows as $tr) {
            $rel_t = substr($tr->meta_value, strlen($px)) ?: '/';
            $wpdb->update($wpdb->termmeta, ['meta_value' => self::normalize_local_url($rel_t)], ['meta_id' => intval($tr->meta_id)]);
          }
        }
      }
      if (class_exists('Genuis_SEO_Internal_Links')) {
        Genuis_SEO_Internal_Links::clear_caches();
      }
      delete_transient('genuis_seo_migration_sim_cache');
      delete_transient('genuis_seo_wp_hb_sent');
      update_option('genuis_seo_needs_rewrite_flush', '1', false);

      if ($last_home !== '' && $last_home !== $current_home && class_exists('Genuis_SEO_Lifecycle')) {
        Genuis_SEO_Lifecycle::send('action', ['actionName' => 'domain_changed', 'actionTarget' => $current_home]);
        if (get_option('genuis_seo_bridge_secret', '') && class_exists('Genuis_SEO_Assistant')) {
          Genuis_SEO_Assistant::signed_saas_post('/api/integrations/wordpress/test-connection', [
            'siteUrl' => home_url('/'),
            'wpVersion' => get_bloginfo('version'),
            'pluginVersion' => GENUIS_SEO_VERSION,
          ], 5);
        }
      }
    }
    update_option('genuis_seo_last_home_url', $current_home, false);
    if (strpos($current_home, 'https://') === 0) {
      update_option('genuis_seo_https_normalized', $current_home, false);
    }
    self::ensure_defaults_persisted();
  }
}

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
require_once plugin_dir_path(__FILE__) . 'includes/cookie-banner.php';
require_once plugin_dir_path(__FILE__) . 'includes/auto-updater.php';

function genuis_seo_activate_plugin($network_wide = false) {
  if (function_exists('is_multisite') && is_multisite() && $network_wide && function_exists('get_sites')) {
    foreach (get_sites(['fields' => 'ids', 'number' => 200]) as $blog_id) {
      switch_to_blog(intval($blog_id));
      Genuis_SEO_Config::ensure_defaults_persisted();
      Genuis_SEO_DB_Schema::install_tables();
      restore_current_blog();
    }
  } else {
    Genuis_SEO_Config::ensure_defaults_persisted();
    Genuis_SEO_DB_Schema::install_tables();
  }
  Genuis_SEO_Lifecycle::on_activate();
}
register_activation_hook(__FILE__, 'genuis_seo_activate_plugin');
register_deactivation_hook(__FILE__, ['Genuis_SEO_Lifecycle', 'on_deactivate']);
add_action('wp_initialize_site', function ($new_site) {
  if (!is_object($new_site) || empty($new_site->blog_id)) return;
  switch_to_blog(intval($new_site->blog_id));
  Genuis_SEO_Config::ensure_defaults_persisted();
  Genuis_SEO_DB_Schema::install_tables();
  restore_current_blog();
});
add_action('plugins_loaded', ['Genuis_SEO_Config', 'ensure_defaults_persisted'], 1);
add_action('plugins_loaded', ['Genuis_SEO_DB_Schema', 'maybe_upgrade']);
add_action('plugins_loaded', ['Genuis_SEO_Config', 'maybe_handle_domain_change']);
add_action('plugins_loaded', function () {
  load_plugin_textdomain('genuis-seo', false, dirname(plugin_basename(__FILE__)) . '/languages');
});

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
    $saas_url = Genuis_SEO_Config::get_saas_url();
    if (!$saas_url) return;
    $host = wp_parse_url(home_url('/'), PHP_URL_HOST) ?: '';
    $user = function_exists('wp_get_current_user') ? wp_get_current_user() : null;
    $payload = array_merge([
      'product' => 'wordpress_plugin',
      'eventType' => $event_type,
      'instanceId' => self::get_instance_id(),
      'siteKey' => Genuis_SEO_Config::get_site_key(),
      'siteDomain' => $host,
      'userEmail' => ($user && !empty($user->user_email)) ? $user->user_email : '',
      'pluginVersion' => GENUIS_SEO_VERSION,
      'wpVersion' => get_bloginfo('version'),
      'phpVersion' => PHP_VERSION,
      'language' => substr(get_locale(), 0, 5),
      'source' => 'wp_plugin',
    ], $extra);

    wp_remote_post($saas_url . '/api/telemetry/lifecycle', [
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
    add_action('admin_post_genuis_export_settings', [$this, 'export_settings_json']);
    add_action('admin_post_genuis_export_redirects_csv', [$this, 'export_redirects_csv']);
    add_action('admin_post_genuis_export_redirects_htaccess', [$this, 'export_redirects_htaccess']);
    add_action('admin_post_genuis_export_redirects_nginx', [$this, 'export_redirects_nginx']);
    add_action('admin_post_genuis_export_404_csv', [$this, 'export_404_csv']);
    add_action('admin_post_genuis_export_consent_csv', [$this, 'export_consent_csv']);
    add_action('admin_post_genuis_export_woo_gtin_csv', [$this, 'export_woo_gtin_csv']);
    add_action('update_option_genuis_seo_saas_url', [$this, 'on_saas_url_updated']);
    add_action('update_option_genuis_seo_sitemap_enabled', [$this, 'on_rewrite_option_updated']);
    add_action('update_option_genuis_seo_llms_enabled', [$this, 'on_rewrite_option_updated']);
    add_action('wp_ajax_genuis_send_lifecycle_feedback', [$this, 'ajax_send_lifecycle_feedback']);
    add_action('admin_footer-plugins.php', [$this, 'render_deactivation_modal']);
    add_action('wp_head', [$this, 'inject_tracking_snippet'], 99);
    add_filter('pre_update_option_genuis_seo_bridge_secret', [$this, 'preserve_secret_if_empty'], 10, 2);
  }

  public function maybe_send_heartbeat() {
    if (!current_user_can('manage_options')) return;
    $site_key = Genuis_SEO_Config::get_site_key();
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
    $raw_phase = Genuis_SEO_Config::post_str('phase', 'activate');
    $phase = in_array($raw_phase, ['activate', 'deactivate'], true) ? $raw_phase : 'activate';
    $code = sanitize_key(Genuis_SEO_Config::post_str('reason_code'));
    $text = sanitize_textarea_field(Genuis_SEO_Config::post_str('reason_text'));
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

  public function export_redirects_csv() {
    check_admin_referer('gs_admin_actions');
    if (!current_user_can('manage_options') && !current_user_can('genuis_seo_manage_redirects')) wp_die('Forbidden');
    if (class_exists('Genuis_SEO_Redirects_Pro')) {
      Genuis_SEO_Redirects_Pro::export_csv();
    }
    exit;
  }

  public function export_redirects_htaccess() {
    check_admin_referer('gs_admin_actions');
    if (!current_user_can('manage_options') && !current_user_can('genuis_seo_manage_redirects')) wp_die('Forbidden');
    if (class_exists('Genuis_SEO_Redirects_Pro')) {
      Genuis_SEO_Redirects_Pro::export_htaccess();
    }
    exit;
  }

  public function export_redirects_nginx() {
    check_admin_referer('gs_admin_actions');
    if (!current_user_can('manage_options') && !current_user_can('genuis_seo_manage_redirects')) wp_die('Forbidden');
    if (class_exists('Genuis_SEO_Redirects_Pro')) {
      Genuis_SEO_Redirects_Pro::export_nginx();
    }
    exit;
  }

  public function export_404_csv() {
    check_admin_referer('gs_admin_actions');
    if (!current_user_can('manage_options') && !current_user_can('genuis_seo_manage_redirects')) wp_die('Forbidden');
    global $wpdb;
    $rows = $wpdb->get_results("SELECT request_path, referrer, hits, last_seen FROM {$wpdb->prefix}genuis_404_log ORDER BY hits DESC LIMIT 10000", ARRAY_A) ?: [];
    header('Content-Type: text/csv; charset=UTF-8');
    header('Content-Disposition: attachment; filename="genuis-seo-404-log.csv"');
    $out = fopen('php://output', 'w');
    fputcsv($out, ['Chemin 404', 'Referrer', 'Occurrences (Hits)', 'Dernière Détection']);
    foreach ($rows as $r) {
      fputcsv($out, [$r['request_path'], $r['referrer'], $r['hits'], $r['last_seen']]);
    }
    fclose($out);
    exit;
  }

  public function export_consent_csv() {
    check_admin_referer('gs_admin_actions');
    if (!current_user_can('manage_options')) wp_die('Forbidden');
    global $wpdb;
    $rows = $wpdb->get_results("SELECT consent_id, status, analytics, marketing, recorded_at FROM {$wpdb->prefix}genuis_consent_log ORDER BY id DESC LIMIT 5000", ARRAY_A) ?: [];
    header('Content-Type: text/csv; charset=UTF-8');
    header('Content-Disposition: attachment; filename="genuis-seo-consent-log.csv"');
    $out = fopen('php://output', 'w');
    fputcsv($out, ['Identifiant Consentement', 'Statut', 'Analytics', 'Marketing', 'Horodatage (UTC)']);
    foreach ($rows as $r) {
      fputcsv($out, [$r['consent_id'], $r['status'], $r['analytics'], $r['marketing'], $r['recorded_at']]);
    }
    fclose($out);
    exit;
  }

  public function export_woo_gtin_csv() {
    check_admin_referer('gs_admin_actions');
    if (!current_user_can('manage_options') && !current_user_can('genuis_seo_manage_settings')) wp_die('Forbidden');
    if (class_exists('Genuis_SEO_WooCommerce')) {
      Genuis_SEO_WooCommerce::export_gtin_csv();
    }
    exit;
  }

  public function on_saas_url_updated() {
    delete_transient('genuis_seo_update_manifest');
    delete_transient('genuis_seo_wp_hb_sent');
  }

  public function on_rewrite_option_updated() {
    flush_rewrite_rules(false);
  }

  public function register_menu() {
    $label = get_option('genuis_seo_whitelabel_name', '') ?: 'Genuis SEO';
    if (current_user_can('manage_options')) {
      $cap = 'manage_options';
    } elseif (current_user_can('genuis_seo_manage_settings')) {
      $cap = 'genuis_seo_manage_settings';
    } elseif (current_user_can('genuis_seo_manage_redirects')) {
      $cap = 'genuis_seo_manage_redirects';
    } else {
      $cap = 'manage_options';
    }
    add_menu_page($label, $label, $cap, 'genuis-seo', [$this, 'render_dashboard'], 'dashicons-chart-line', 58);
  }

  public static function sanitize_cpt_list($val) {
    if (!is_array($val)) return [];
    return array_values(array_filter(array_map('sanitize_key', $val)));
  }

  public function export_settings_json() {
    if (!current_user_can('manage_options')) wp_die('Forbidden');
    check_admin_referer('gs_admin_actions');
    $keys = [
      'genuis_seo_saas_url', 'genuis_seo_saas_fallback_urls', 'genuis_seo_whitelabel_name', 'genuis_seo_whitelabel_logo',
      'genuis_seo_home_title', 'genuis_seo_home_desc', 'genuis_seo_noindex_search', 'genuis_seo_noindex_archives',
      'genuis_seo_schema_org_name', 'genuis_seo_schema_default_org', 'genuis_seo_org_logo', 'genuis_seo_org_sameas',
      'genuis_seo_default_og_image', 'genuis_seo_robots_txt', 'genuis_seo_llms_custom', 'genuis_seo_sitemap_enabled',
      'genuis_seo_video_sitemap_enabled', 'genuis_seo_news_sitemap_enabled', 'genuis_seo_sitelinks_search',
      'genuis_seo_woo_merchant_schema', 'genuis_seo_woo_merchant_return_url', 'genuis_seo_woo_shipping_country', 'genuis_seo_woo_shipping_rate',
      'genuis_seo_cpt_sitemaps', 'genuis_seo_llms_enabled', 'genuis_seo_indexnow_enabled',
      'genuis_seo_google_indexing_key', 'genuis_seo_redirect_attachments',
      'genuis_seo_breadcrumb_enable', 'genuis_seo_breadcrumb_separator', 'genuis_seo_breadcrumb_home_text', 'genuis_seo_breadcrumb_primary_tax',
      'genuis_seo_rss_footer_text', 'genuis_seo_local_phone', 'genuis_seo_local_street', 'genuis_seo_local_city',
      'genuis_seo_local_postal', 'genuis_seo_local_country', 'genuis_seo_local_lat', 'genuis_seo_local_lng', 'genuis_seo_local_hours',
      'genuis_seo_auto_slug_redirect', 'genuis_seo_auto_image_alt', 'genuis_seo_auto_image_title', 'genuis_seo_forward_bots',
      'genuis_seo_block_bad_bots', 'genuis_seo_custom_good_bots', 'genuis_seo_custom_bad_bots', 'genuis_seo_verify_bot_dns',
      'genuis_seo_trust_proxy_headers', 'genuis_seo_auto_staging_noindex', 'genuis_seo_404_email_alerts',
      'genuis_seo_tjs_require_consent', 'genuis_seo_cookie_banner_enabled', 'genuis_seo_cookie_auto_block',
      'genuis_seo_cookie_policy_url', 'genuis_seo_cookie_btn_pos', 'genuis_seo_verify_google', 'genuis_seo_verify_bing',
      'genuis_seo_verify_yandex', 'genuis_seo_verify_pinterest', 'genuis_seo_verify_baidu',
      'genuis_seo_tpl_post_title', 'genuis_seo_tpl_post_desc', 'genuis_seo_tpl_page_title', 'genuis_seo_tpl_page_desc',
      'genuis_seo_tpl_tax_title', 'genuis_seo_tpl_tax_desc', 'genuis_seo_tpl_archive_title', 'genuis_seo_tpl_archive_desc',
      'genuis_seo_tpl_author_title', 'genuis_seo_tpl_date_title', 'genuis_seo_tpl_search_title', 'genuis_seo_tpl_404_title',
    ];
    $dump = [];
    foreach ($keys as $k) {
      $v = get_option($k, null);
      if ($v !== null) $dump[$k] = $v;
    }
    header('Content-Type: application/json; charset=UTF-8');
    header('Content-Disposition: attachment; filename="genuis-seo-settings.json"');
    echo wp_json_encode(['pluginVersion' => GENUIS_SEO_VERSION, 'exportedAt' => gmdate('c'), 'options' => $dump], JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
  }

  public function register_settings() {
    $opts = [
      'genuis_seo_saas_url' => 'esc_url_raw',
      'genuis_seo_saas_fallback_urls' => 'sanitize_textarea_field',
      'genuis_seo_site_key' => 'sanitize_text_field',
      'genuis_seo_key_id' => 'sanitize_text_field',
      'genuis_seo_bridge_secret' => 'sanitize_text_field',
      'genuis_seo_whitelabel_name' => 'sanitize_text_field',
      'genuis_seo_whitelabel_logo' => ['Genuis_SEO_Config', 'normalize_local_url'],
      'genuis_seo_whatsads_url' => 'esc_url_raw',
      'genuis_seo_geniis_url' => 'esc_url_raw',
      'genuis_seo_home_title' => 'sanitize_text_field',
      'genuis_seo_home_desc' => 'sanitize_textarea_field',
      'genuis_seo_noindex_search' => 'sanitize_text_field',
      'genuis_seo_noindex_archives' => 'sanitize_text_field',
      'genuis_seo_schema_org_name' => 'sanitize_text_field',
      'genuis_seo_schema_default_org' => 'sanitize_text_field',
      'genuis_seo_org_logo' => ['Genuis_SEO_Config', 'normalize_local_url'],
      'genuis_seo_org_sameas' => 'sanitize_textarea_field',
      'genuis_seo_default_og_image' => ['Genuis_SEO_Config', 'normalize_local_url'],
      'genuis_seo_robots_txt' => 'sanitize_textarea_field',
      'genuis_seo_llms_custom' => 'sanitize_textarea_field',
      'genuis_seo_sitemap_enabled' => 'sanitize_text_field',
      'genuis_seo_video_sitemap_enabled' => 'sanitize_text_field',
      'genuis_seo_news_sitemap_enabled' => 'sanitize_text_field',
      'genuis_seo_sitelinks_search' => 'sanitize_text_field',
      'genuis_seo_woo_merchant_schema' => 'sanitize_text_field',
      'genuis_seo_woo_merchant_return_url' => ['Genuis_SEO_Config', 'normalize_local_url'],
      'genuis_seo_woo_shipping_country' => 'sanitize_text_field',
      'genuis_seo_woo_shipping_rate' => 'sanitize_text_field',
      'genuis_seo_cpt_sitemaps' => [__CLASS__, 'sanitize_cpt_list'],
      'genuis_seo_cpt_sitemaps_configured' => 'sanitize_text_field',
      'genuis_seo_llms_enabled' => 'sanitize_text_field',
      'genuis_seo_indexnow_enabled' => 'sanitize_text_field',
      'genuis_seo_google_indexing_key' => 'sanitize_textarea_field',
      'genuis_seo_redirect_attachments' => 'sanitize_text_field',
      'genuis_seo_breadcrumb_enable' => 'sanitize_text_field',
      'genuis_seo_breadcrumb_separator' => 'sanitize_text_field',
      'genuis_seo_breadcrumb_home_text' => 'sanitize_text_field',
      'genuis_seo_breadcrumb_primary_tax' => 'sanitize_text_field',
      'genuis_seo_rss_footer_text' => 'wp_kses_post',
      'genuis_seo_local_phone' => 'sanitize_text_field',
      'genuis_seo_local_street' => 'sanitize_text_field',
      'genuis_seo_local_city' => 'sanitize_text_field',
      'genuis_seo_local_postal' => 'sanitize_text_field',
      'genuis_seo_local_country' => 'sanitize_text_field',
      'genuis_seo_local_lat' => 'sanitize_text_field',
      'genuis_seo_local_lng' => 'sanitize_text_field',
      'genuis_seo_local_hours' => 'sanitize_textarea_field',
      'genuis_seo_auto_slug_redirect' => 'sanitize_text_field',
      'genuis_seo_auto_image_alt' => 'sanitize_text_field',
      'genuis_seo_auto_image_title' => 'sanitize_text_field',
      'genuis_seo_forward_bots' => 'sanitize_text_field',
      'genuis_seo_block_bad_bots' => 'sanitize_text_field',
      'genuis_seo_custom_good_bots' => 'sanitize_textarea_field',
      'genuis_seo_custom_bad_bots' => 'sanitize_textarea_field',
      'genuis_seo_verify_bot_dns' => 'sanitize_text_field',
      'genuis_seo_trust_proxy_headers' => 'sanitize_text_field',
      'genuis_seo_auto_staging_noindex' => 'sanitize_text_field',
      'genuis_seo_404_email_alerts' => 'sanitize_text_field',
      'genuis_seo_tjs_require_consent' => 'sanitize_text_field',
      'genuis_seo_cookie_auto_block' => 'sanitize_text_field',
      'genuis_seo_verify_google' => 'sanitize_text_field',
      'genuis_seo_verify_bing' => 'sanitize_text_field',
      'genuis_seo_verify_yandex' => 'sanitize_text_field',
      'genuis_seo_verify_pinterest' => 'sanitize_text_field',
      'genuis_seo_verify_baidu' => 'sanitize_text_field',
      'genuis_seo_tpl_post_title' => 'sanitize_text_field',
      'genuis_seo_tpl_post_desc' => 'sanitize_text_field',
      'genuis_seo_tpl_page_title' => 'sanitize_text_field',
      'genuis_seo_tpl_page_desc' => 'sanitize_text_field',
      'genuis_seo_tpl_tax_title' => 'sanitize_text_field',
      'genuis_seo_tpl_tax_desc' => 'sanitize_text_field',
      'genuis_seo_tpl_archive_title' => 'sanitize_text_field',
      'genuis_seo_tpl_archive_desc' => 'sanitize_text_field',
      'genuis_seo_tpl_author_title' => 'sanitize_text_field',
      'genuis_seo_tpl_date_title' => 'sanitize_text_field',
      'genuis_seo_tpl_search_title' => 'sanitize_text_field',
      'genuis_seo_tpl_404_title' => 'sanitize_text_field',
    ];
    foreach ($opts as $opt => $cb) {
      register_setting('genuis_seo_group', $opt, ['sanitize_callback' => $cb]);
    }
    register_setting('genuis_seo_cookie_group', 'genuis_seo_cookie_banner_enabled', ['sanitize_callback' => 'sanitize_text_field']);
    register_setting('genuis_seo_cookie_group', 'genuis_seo_cookie_auto_block', ['sanitize_callback' => 'sanitize_text_field']);
    register_setting('genuis_seo_cookie_group', 'genuis_seo_cookie_policy_url', ['sanitize_callback' => ['Genuis_SEO_Config', 'normalize_local_url']]);
    register_setting('genuis_seo_cookie_group', 'genuis_seo_cookie_btn_pos', ['sanitize_callback' => 'sanitize_key']);
  }

  private function has_other_seo_plugin() {
    return defined('WPSEO_VERSION') || class_exists('RankMath') || defined('AIOSEO_VERSION');
  }

  public function inject_tracking_snippet() {
    $site_key = Genuis_SEO_Config::get_site_key();
    $saas_url = Genuis_SEO_Config::get_saas_url();
    if (!$site_key || !$saas_url) return;
    $src = esc_url($saas_url . '/t.js?key=' . rawurlencode($site_key));
    $require_consent = get_option('genuis_seo_tjs_require_consent', '0') === '1' && get_option('genuis_seo_cookie_banner_enabled', '0') === '1';
    if ($require_consent) {
      echo '<script type="text/plain" data-gseo-consent="analytics" async defer src="' . $src . '" data-genius-key="' . esc_attr($site_key) . '"></script>' . "\\n";
    } else {
      echo '<script async defer src="' . $src . '" data-genius-key="' . esc_attr($site_key) . '"></script>' . "\\n";
    }
  }

  public function render_dashboard() {
    $can_admin = current_user_can('manage_options');
    $can_settings = $can_admin || current_user_can('genuis_seo_manage_settings');
    $can_redirects = $can_settings || current_user_can('genuis_seo_manage_redirects');
    if (!$can_redirects) return;
    global $wpdb;
    $notice = '';
    $force_rescan = false;

    if ($can_redirects && isset($_POST['gs_add_redirect']) && check_admin_referer('gs_admin_actions')) {
      $is_regex = !empty($_POST['gs_is_regex']) ? 1 : 0;
      $raw_src = trim(sanitize_text_field(Genuis_SEO_Config::post_str('gs_source_path')));
      $src = $is_regex ? $raw_src : Genuis_SEO_Config::strip_base_path('/' . ltrim($raw_src, '/'));
      $dst = Genuis_SEO_Redirects_Pro::normalize_target(Genuis_SEO_Config::post_str('gs_target_url'));
      $code = in_array(intval(Genuis_SEO_Config::post_str('gs_status_code', '301')), [301, 302, 307, 410, 451], true) ? intval(Genuis_SEO_Config::post_str('gs_status_code', '301')) : 301;
      $conflict = Genuis_SEO_Redirects_Pro::detect_redirect_conflict($src, $dst, $is_regex);
      if ($is_regex && !Genuis_SEO_Redirects_Pro::validate_safe_regex($src)) {
        $notice = 'Expression Regex invalide ou refusée (sécurité ReDoS).';
      } elseif ($conflict) {
        $notice = $conflict;
      } elseif ($src && (in_array($code, [410, 451], true) || $dst)) {
        if (class_exists('Genuis_SEO_Redirects_Pro')) {
          Genuis_SEO_Redirects_Pro::upsert_redirect($src, $dst, $code, $is_regex);
        } else {
          $wpdb->replace($wpdb->prefix . 'genuis_redirects', [
            'source_path' => substr($src, 0, 255),
            'target_url' => substr($dst, 0, 500),
            'status_code' => $code,
            'is_regex' => $is_regex,
            'hits' => 0,
            'created_at' => current_time('mysql'),
          ]);
        }
        $notice = 'Redirection enregistrée (cible interne stockée en chemin relatif dynamique).';
        Genuis_SEO_Lifecycle::send('action', ['actionName' => 'redirect_added', 'actionTarget' => $src]);
      }
    }
    if ($can_redirects && isset($_POST['gs_edit_redirect']) && check_admin_referer('gs_admin_actions')) {
      $redir_id = intval(Genuis_SEO_Config::post_str('gs_redirect_id', '0'));
      $is_regex = !empty($_POST['gs_is_regex']) ? 1 : 0;
      $raw_src = trim(sanitize_text_field(Genuis_SEO_Config::post_str('gs_source_path')));
      $src = $is_regex ? $raw_src : Genuis_SEO_Config::strip_base_path('/' . ltrim($raw_src, '/'));
      $dst = Genuis_SEO_Redirects_Pro::normalize_target(Genuis_SEO_Config::post_str('gs_target_url'));
      $code = in_array(intval(Genuis_SEO_Config::post_str('gs_status_code', '301')), [301, 302, 307, 410, 451], true) ? intval(Genuis_SEO_Config::post_str('gs_status_code', '301')) : 301;
      $conflict = $redir_id > 0 ? Genuis_SEO_Redirects_Pro::detect_redirect_conflict($src, $dst, $is_regex, $redir_id) : 'Identifiant invalide.';
      if ($is_regex && !Genuis_SEO_Redirects_Pro::validate_safe_regex($src)) {
        $notice = 'Expression Regex invalide ou refusée (sécurité ReDoS).';
      } elseif ($conflict) {
        $notice = $conflict;
      } elseif ($redir_id > 0 && $src && (in_array($code, [410, 451], true) || $dst)) {
        $wpdb->update(
          $wpdb->prefix . 'genuis_redirects',
          [
            'source_path' => substr($src, 0, 255),
            'target_url' => substr($dst, 0, 500),
            'status_code' => $code,
            'is_regex' => $is_regex,
          ],
          ['id' => $redir_id],
          ['%s', '%s', '%d', '%d'],
          ['%d']
        );
        $notice = 'Redirection #' . $redir_id . ' mise à jour.';
      }
    }
    if ($can_redirects && isset($_POST['gs_import_csv']) && check_admin_referer('gs_admin_actions')) {
      $n = Genuis_SEO_Redirects_Pro::import_csv_content(Genuis_SEO_Config::post_str('gs_csv_text'));
      $notice = intval($n) . ' redirection(s) importée(s) depuis CSV.';
    }
    if ($can_redirects && isset($_POST['gs_import_3p_redirects']) && check_admin_referer('gs_admin_actions')) {
      $p3 = sanitize_text_field(Genuis_SEO_Config::post_str('gs_3p_plugin'));
      $cnt = class_exists('Genuis_SEO_Redirects_Pro') ? Genuis_SEO_Redirects_Pro::import_from_third_party($p3) : 0;
      $notice = intval($cnt) . ' redirection(s) importée(s) depuis ' . esc_html($p3) . '.';
    }
    if ($can_redirects && isset($_POST['gs_delete_redirect']) && check_admin_referer('gs_admin_actions')) {
      $wpdb->delete($wpdb->prefix . 'genuis_redirects', ['id' => intval(Genuis_SEO_Config::post_str('gs_redirect_id', '0'))]);
      $notice = 'Redirection supprimée.';
    }
    if ($can_redirects && isset($_POST['gs_delete_404_entry']) && check_admin_referer('gs_admin_actions')) {
      $id404 = intval(Genuis_SEO_Config::post_str('gs_404_id', '0'));
      if ($id404 > 0) {
        $wpdb->delete($wpdb->prefix . 'genuis_404_log', ['id' => $id404]);
        $notice = 'Entrée 404 supprimée.';
      }
    }
    if ($can_redirects && isset($_POST['gs_clear_404']) && check_admin_referer('gs_admin_actions')) {
      $wpdb->query("TRUNCATE TABLE {$wpdb->prefix}genuis_404_log");
      $notice = 'Journal 404 vidé.';
    }
    if ($can_settings && isset($_POST['gs_ping_google_indexing']) && check_admin_referer('gs_admin_actions')) {
      $gurl = esc_url_raw(Genuis_SEO_Config::post_str('gs_google_url', home_url('/')));
      $gaction = sanitize_text_field(Genuis_SEO_Config::post_str('gs_google_action', 'URL_UPDATED'));
      $gok = class_exists('Genuis_SEO_IndexNow') ? Genuis_SEO_IndexNow::ping_google_indexing_api($gurl, $gaction) : false;
      $notice = $gok ? ('Google Indexing API : requête ' . esc_html($gaction) . ' envoyée avec succès pour ' . esc_html($gurl)) : 'Google Indexing API : échec ou clé JSON service account invalide.';
    }
    if ($can_settings && isset($_POST['gs_import_woo_gtin_csv']) && check_admin_referer('gs_admin_actions')) {
      $gcsv = Genuis_SEO_Config::post_str('gs_woo_gtin_csv_text');
      $gcnt = class_exists('Genuis_SEO_WooCommerce') ? Genuis_SEO_WooCommerce::import_gtin_csv($gcsv) : 0;
      $notice = intval($gcnt) . ' produit(s) WooCommerce mis à jour avec GTIN / MPN / Brand.';
    }
    if ($can_settings && isset($_POST['gs_save_local_locations']) && check_admin_referer('gs_admin_actions')) {
      $locs_raw = is_array($_POST['gs_locs'] ?? null) ? wp_unslash($_POST['gs_locs']) : [];
      $clean_locs = [];
      foreach ($locs_raw as $l) {
        if (!is_array($l) || empty($l['name'])) continue;
        $clean_locs[] = [
          'name' => sanitize_text_field($l['name']),
          'type' => sanitize_text_field($l['type'] ?? 'LocalBusiness'),
          'phone' => sanitize_text_field($l['phone'] ?? ''),
          'address' => sanitize_text_field($l['address'] ?? ''),
          'city' => sanitize_text_field($l['city'] ?? ''),
          'postal' => sanitize_text_field($l['postal'] ?? ''),
          'country' => sanitize_text_field($l['country'] ?? ''),
          'lat' => floatval($l['lat'] ?? 0),
          'lng' => floatval($l['lng'] ?? 0),
          'hours' => sanitize_textarea_field($l['hours'] ?? ''),
          'url' => esc_url_raw($l['url'] ?? ''),
        ];
      }
      update_option('genuis_seo_local_locations', $clean_locs, false);
      $notice = count($clean_locs) . ' établissement(s) secondaire(s) enregistré(s) (inclus dans Schema Graph multi-adresses & KML).';
    }
    if ($can_settings && isset($_POST['gs_revoke_hmac']) && check_admin_referer('gs_admin_actions')) {
      $this->allow_clear_secret = true;
      update_option('genuis_seo_bridge_secret', '');
      update_option('genuis_seo_key_id', '');
      $this->allow_clear_secret = false;
      $notice = 'Secret Bridge V1 HMAC révoqué et effacé de WordPress.';
    }
    if ($can_settings && isset($_POST['gs_restore_snap']) && check_admin_referer('gs_admin_actions')) {
      $ok = Genuis_SEO_Time_Machine::restore_snapshot(sanitize_text_field(Genuis_SEO_Config::post_str('gs_snap_uid')));
      $notice = $ok ? 'Snapshot restauré (contenu + métas SEO).' : 'Snapshot introuvable.';
    }
    if ($can_admin && isset($_POST['genuis_snapshot_migrate']) && check_admin_referer('gs_admin_actions')) {
      $count = Genuis_SEO_Migration_Helper::snapshot_before_migration();
      $notice = 'Sauvegarde JSON créée pour ' . intval($count) . ' contenus.';
    }
    if ($can_admin && isset($_POST['genuis_restore_migrate']) && check_admin_referer('gs_admin_actions')) {
      $restored = Genuis_SEO_Migration_Helper::restore_from_backup();
      $notice = intval($restored) . ' fiches restaurées depuis la sauvegarde JSON.';
    }
    if ($can_admin && isset($_POST['genuis_import_migrate']) && check_admin_referer('gs_admin_actions')) {
      $redir_imp = 0;
      $imp = Genuis_SEO_Migration_Helper::import_meta_non_destructive($redir_imp);
      $notice = intval($imp) . ' titres/descriptions/métas importés + ' . intval($redir_imp) . ' redirection(s) importée(s) (variables Yoast/RankMath traduites).';
    }
    if ($can_admin && isset($_POST['gs_import_settings_json']) && check_admin_referer('gs_admin_actions')) {
      $raw_json = Genuis_SEO_Config::post_str('gs_settings_json_text');
      $dec = json_decode($raw_json, true);
      $imported_opts = 0;
      if (is_array($dec) && !empty($dec['options']) && is_array($dec['options'])) {
        foreach ($dec['options'] as $k => $v) {
          if (!is_string($k) || strpos($k, 'genuis_seo_') !== 0) continue;
          if (in_array($k, ['genuis_seo_bridge_secret', 'genuis_seo_key_id', 'genuis_seo_site_key'], true)) continue;
          update_option($k, is_array($v) ? self::sanitize_cpt_list($v) : sanitize_textarea_field((string) $v), false);
          $imported_opts++;
        }
        flush_rewrite_rules(false);
        $notice = $imported_opts . ' réglage(s) Genuis SEO importé(s) avec succès.';
      } else {
        $notice = 'JSON de réglages invalide.';
      }
    }
    if ($can_settings && isset($_POST['gs_ping_indexnow']) && check_admin_referer('gs_admin_actions')) {
      $u = esc_url_raw(Genuis_SEO_Config::post_str('gs_indexnow_url', home_url('/')));
      $ok = Genuis_SEO_IndexNow::ping_url($u, true);
      $last_log = get_option('genuis_seo_indexnow_log', []);
      $last_status = (!empty($last_log[0]['status'])) ? $last_log[0]['status'] : ($ok ? 'OK' : 'Erreur');
      $notice = ($ok ? 'Ping IndexNow accepté : ' : 'Ping IndexNow refusé / échoué : ') . $last_status . ' (' . $u . ')';
      if ($ok) Genuis_SEO_Lifecycle::send('action', ['actionName' => 'indexnow_ping', 'actionTarget' => $u]);
    }
    if ($can_admin && isset($_POST['gs_create_essential_pages']) && check_admin_referer('gs_admin_actions')) {
      $site_name_wp = sanitize_text_field(get_bloginfo('name')) ?: 'Mon Site';
      $admin_email_wp = sanitize_email(get_option('admin_email', ''));
      $auto_defs = [
        ['slug' => 'a-propos', 'title' => 'À propos', 'content' => '<p>Bienvenue sur <strong>' . esc_html($site_name_wp) . '</strong>. Découvrez notre mission, nos engagements qualité et comment nous accompagnons nos clients.</p><p>Une question ? Écrivez-nous à <a href="mailto:' . esc_attr($admin_email_wp) . '">' . esc_html($admin_email_wp) . '</a>.</p>'],
        ['slug' => 'mentions-legales', 'title' => 'Mentions légales', 'content' => '<p><strong>Éditeur :</strong> ' . esc_html($site_name_wp) . '</p><p><strong>Contact :</strong> ' . esc_html($admin_email_wp) . '</p><p>Tous droits réservés.</p>'],
        ['slug' => 'politique-de-confidentialite', 'title' => 'Politique de confidentialité', 'content' => '<p><strong>' . esc_html($site_name_wp) . '</strong> protège la confidentialité de vos visiteurs et applique une mesure sans traceur publicitaire.</p><p>Demandes RGPD : ' . esc_html($admin_email_wp) . '.</p>'],
        ['slug' => 'contact', 'title' => 'Contact', 'content' => '<p>Contactez <strong>' . esc_html($site_name_wp) . '</strong> à l’adresse : <a href="mailto:' . esc_attr($admin_email_wp) . '">' . esc_html($admin_email_wp) . '</a></p>'],
      ];
      $created_cnt = 0;
      foreach ($auto_defs as $ap) {
        if (!get_page_by_path($ap['slug'], OBJECT, 'page')) {
          $pid = wp_insert_post(['post_type' => 'page', 'post_status' => 'publish', 'post_name' => $ap['slug'], 'post_title' => $ap['title'], 'post_content' => $ap['content']]);
          if (!is_wp_error($pid) && $pid > 0) $created_cnt++;
        }
      }
      update_option('genuis_seo_sitemap_enabled', '1', false);
      flush_rewrite_rules(false);
      $notice = $created_cnt . ' page(s) essentielle(s) créée(s) (À propos, Mentions légales, Confidentialité, Contact) et Sitemap XML activé (/sitemap.xml).';
    }
    if ($can_settings && isset($_POST['gs_toggle_cookie_banner']) && check_admin_referer('gs_admin_actions')) {
      $enabled = Genuis_SEO_Config::post_str('gs_cookie_banner_enabled', '0') === '1' ? '1' : '0';
      $auto_blk = !empty($_POST['gs_cookie_auto_block']) ? '1' : '0';
      $policy_url = Genuis_SEO_Config::normalize_local_url(Genuis_SEO_Config::post_str('gs_cookie_policy_url', '/politique-de-confidentialite/'));
      $pos_raw = sanitize_key(Genuis_SEO_Config::post_str('gs_cookie_btn_pos', 'left'));
      $pos = in_array($pos_raw, ['left', 'right', 'hidden'], true) ? $pos_raw : 'left';
      update_option('genuis_seo_cookie_banner_enabled', $enabled, false);
      update_option('genuis_seo_cookie_auto_block', $auto_blk, false);
      update_option('genuis_seo_cookie_policy_url', $policy_url, false);
      update_option('genuis_seo_cookie_btn_pos', $pos, false);
      $notice = $enabled === '1' ? 'Bandeau cookies / RGPD activé.' : 'Bandeau cookies / RGPD désactivé.';
      Genuis_SEO_Lifecycle::send('action', ['actionName' => 'cookie_banner_toggled', 'actionTarget' => $enabled]);
    }
    if ($can_settings && isset($_POST['gs_rescan_local']) && check_admin_referer('gs_admin_actions')) {
      Genuis_SEO_Internal_Links::clear_caches();
      delete_transient('genuis_seo_migration_sim_cache');
      $force_rescan = true;
      $notice = 'Analyse locale relancée (orphelins, liens cassés, images et simulateur actualisés).';
    }
    if ($can_settings && isset($_POST['gs_bulk_fix_image_alts']) && check_admin_referer('gs_admin_actions')) {
      $fixed_alts = class_exists('Genuis_SEO_Image_SEO') ? Genuis_SEO_Image_SEO::bulk_fill_missing_alt_in_db(200) : 0;
      $force_rescan = true;
      $notice = intval($fixed_alts) . ' image(s) de la médiathèque complétée(s) avec un texte Alt.';
    }
    if ($can_redirects && isset($_POST['gs_purge_bot_logs']) && check_admin_referer('gs_admin_actions')) {
      (new Genuis_SEO_Bot_Shield_404())->purge_old_bot_logs();
      $notice = 'Anciens journaux bots (>30j) et 404 (>90j) purgés.';
    }
    if ($can_admin && isset($_POST['gs_save_role_caps']) && check_admin_referer('gs_admin_actions')) {
      $raw_matrix = is_array($_POST['gs_role_caps'] ?? null) ? wp_unslash($_POST['gs_role_caps']) : [];
      Genuis_SEO_Multilingual_Roles::apply_role_caps_map($raw_matrix);
      $notice = 'Permissions SEO mises à jour pour les rôles WordPress.';
    }

    $allowed_tabs = ['overview', 'redirects'];
    if ($can_settings) {
      $allowed_tabs[] = 'content';
      $allowed_tabs[] = 'social';
      $allowed_tabs[] = 'settings';
    }
    if ($can_admin) {
      $allowed_tabs[] = 'local';
    }
    $default_tab = $can_settings ? 'overview' : 'redirects';
    $req_tab = sanitize_key(Genuis_SEO_Config::req_str('gs_tab'));
    if (isset($_POST['gs_bulk_fix_image_alts']) || isset($_POST['gs_ping_indexnow']) || isset($_POST['gs_rescan_local'])) {
      $req_tab = 'content';
    } elseif (isset($_POST['gs_add_redirect']) || isset($_POST['gs_edit_redirect']) || isset($_POST['gs_delete_redirect']) || isset($_POST['gs_import_csv']) || isset($_POST['gs_clear_404']) || isset($_POST['gs_restore_snap'])) {
      $req_tab = 'redirects';
    } elseif (isset($_POST['gs_create_essential_pages']) || isset($_POST['gs_toggle_cookie_banner'])) {
      $req_tab = 'social';
    } elseif (isset($_POST['genuis_snapshot_migrate']) || isset($_POST['genuis_restore_migrate']) || isset($_POST['genuis_import_migrate'])) {
      $req_tab = 'local';
    } elseif (isset($_POST['gs_save_role_caps']) || isset($_POST['gs_revoke_hmac']) || isset($_POST['gs_import_settings_json'])) {
      $req_tab = 'settings';
    }
    $active_tab = in_array($req_tab, $allowed_tabs, true) ? $req_tab : $default_tab;

    $saas_url = Genuis_SEO_Config::get_saas_url();
    $site_key = Genuis_SEO_Config::get_site_key();
    $key_id = get_option('genuis_seo_key_id', '');
    $has_secret = (bool) get_option('genuis_seo_bridge_secret', '');
    $wl_name = get_option('genuis_seo_whitelabel_name', '') ?: 'Genuis SEO';
    $wl_logo = Genuis_SEO_Config::resolve_local_url(get_option('genuis_seo_whitelabel_logo', ''));
    $whatsads_url = get_option('genuis_seo_whatsads_url', '${safeWhatsAdsUrl}');
    $geniis_url = get_option('genuis_seo_geniis_url', '${safeGeniisUrl}');
    $other = $this->has_other_seo_plugin();

    $per_page = 25;
    $redir_q = trim(sanitize_text_field(wp_unslash($_GET['gs_redir_q'] ?? '')));
    $redir_page = max(1, intval($_GET['gs_redir_page'] ?? 1));
    $log404_q = trim(sanitize_text_field(wp_unslash($_GET['gs_404_q'] ?? '')));
    $log404_page = max(1, intval($_GET['gs_404_page'] ?? 1));

    $logs_404 = [];
    $logs_404_total = 0;
    $redirects = [];
    $redirects_total = 0;
    if (Genuis_SEO_DB_Schema::tables_ready()) {
      $r_offset = ($redir_page - 1) * $per_page;
      if ($redir_q !== '') {
        $like_r = '%' . $wpdb->esc_like($redir_q) . '%';
        $redirects_total = intval($wpdb->get_var($wpdb->prepare("SELECT COUNT(*) FROM {$wpdb->prefix}genuis_redirects WHERE source_path LIKE %s OR target_url LIKE %s", $like_r, $like_r)));
        $redirects = $wpdb->get_results($wpdb->prepare("SELECT * FROM {$wpdb->prefix}genuis_redirects WHERE source_path LIKE %s OR target_url LIKE %s ORDER BY id DESC LIMIT %d OFFSET %d", $like_r, $like_r, $per_page, $r_offset), ARRAY_A) ?: [];
      } else {
        $redirects_total = intval($wpdb->get_var("SELECT COUNT(*) FROM {$wpdb->prefix}genuis_redirects"));
        $redirects = $wpdb->get_results($wpdb->prepare("SELECT * FROM {$wpdb->prefix}genuis_redirects ORDER BY id DESC LIMIT %d OFFSET %d", $per_page, $r_offset), ARRAY_A) ?: [];
      }

      $l_offset = ($log404_page - 1) * $per_page;
      if ($log404_q !== '') {
        $like_404 = '%' . $wpdb->esc_like($log404_q) . '%';
        $logs_404_total = intval($wpdb->get_var($wpdb->prepare("SELECT COUNT(*) FROM {$wpdb->prefix}genuis_404_log WHERE request_path LIKE %s", $like_404)));
        $logs_404 = $wpdb->get_results($wpdb->prepare("SELECT * FROM {$wpdb->prefix}genuis_404_log WHERE request_path LIKE %s ORDER BY hits DESC LIMIT %d OFFSET %d", $like_404, $per_page, $l_offset), ARRAY_A) ?: [];
      } else {
        $logs_404_total = intval($wpdb->get_var("SELECT COUNT(*) FROM {$wpdb->prefix}genuis_404_log"));
        $logs_404 = $wpdb->get_results($wpdb->prepare("SELECT * FROM {$wpdb->prefix}genuis_404_log ORDER BY hits DESC LIMIT %d OFFSET %d", $per_page, $l_offset), ARRAY_A) ?: [];
      }
    }
    $redir_total_pages = max(1, (int) ceil($redirects_total / $per_page));
    $log404_total_pages = max(1, (int) ceil($logs_404_total / $per_page));

    $snapshots = Genuis_SEO_DB_Schema::tables_ready() ? Genuis_SEO_Time_Machine::list_recent_snapshots(25) : [];
    $bot_summary = Genuis_SEO_DB_Schema::tables_ready() ? ($wpdb->get_results("SELECT bot_family, bot_kind, status_code, COUNT(*) as total FROM {$wpdb->prefix}genuis_bot_stats GROUP BY bot_family, bot_kind, status_code ORDER BY total DESC LIMIT 25", ARRAY_A) ?: []) : [];
    $sim = Genuis_SEO_Migration_Simulator::run_dry_run($force_rescan);
    $img_health = Genuis_SEO_Image_SEO::scan_image_health(30, $force_rescan);
    $orphans = Genuis_SEO_Internal_Links::get_orphan_pages(15, $force_rescan);
    $decays = Genuis_SEO_Internal_Links::get_content_decay_alerts(15);
    $broken_links = Genuis_SEO_Internal_Links::check_broken_links(20, $force_rescan);
    $indexnow_key = Genuis_SEO_IndexNow::get_or_create_key();
    $indexnow_log = get_option('genuis_seo_indexnow_log', []);
    $audit_nonce = wp_create_nonce('genuis_wp_audit_nonce');
    $sso_url = ($saas_url ?: home_url('/')) . '/?tab=analytics&from=wordpress_plugin&siteKey=' . rawurlencode($site_key);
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
              <span>Version <?php echo esc_html(GENUIS_SEO_VERSION); ?> · Groupe Genuis Box</span>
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
          <button type="button" class="gseo-nav-item gs-admin-tab <?php echo $active_tab === 'overview' ? 'active' : ''; ?>" data-tab="overview"><span>1. Vue d’ensemble</span><span class="gseo-nav-count"><?php echo intval($readiness); ?>%</span></button>
          <?php if ($can_settings): ?>
            <button type="button" class="gseo-nav-item gs-admin-tab <?php echo $active_tab === 'content' ? 'active' : ''; ?>" data-tab="content"><span>2. SEO &amp; Contenu</span><span class="gseo-nav-count"><?php echo count($orphans) + count($decays); ?></span></button>
          <?php endif; ?>
          <button type="button" class="gseo-nav-item gs-admin-tab <?php echo $active_tab === 'redirects' ? 'active' : ''; ?>" data-tab="redirects"><span>3. Technique &amp; 404</span><span class="gseo-nav-count"><?php echo intval($logs_404_total); ?></span></button>
          <?php if ($can_settings): ?>
            <button type="button" class="gseo-nav-item gs-admin-tab <?php echo $active_tab === 'social' ? 'active' : ''; ?>" data-tab="social"><span>4. Social &amp; Schémas</span></button>
          <?php endif; ?>
          <?php if ($can_admin): ?>
            <button type="button" class="gseo-nav-item gs-admin-tab <?php echo $active_tab === 'local' ? 'active' : ''; ?>" data-tab="local"><span>5. Boutique &amp; Migration</span></button>
          <?php endif; ?>
          <?php if ($can_settings): ?>
            <button type="button" class="gseo-nav-item gs-admin-tab <?php echo $active_tab === 'settings' ? 'active' : ''; ?>" data-tab="settings"><span>6. Connexion &amp; Outils</span></button>
          <?php endif; ?>
        </nav>

        <div>
          <!-- PILLAR 1: OVERVIEW -->
          <div id="gs-pane-overview" class="gseo-pane <?php echo $active_tab === 'overview' ? 'active' : ''; ?>">
            <div class="gseo-kpis">
              <div class="gseo-kpi"><div class="gseo-kpi-label">Redirections actives</div><div class="gseo-kpi-val"><?php echo intval($redirects_total); ?></div><div class="gseo-kpi-sub">301 / 302 / 307 / 410</div></div>
              <div class="gseo-kpi"><div class="gseo-kpi-label">Erreurs 404</div><div class="gseo-kpi-val"><?php echo intval($logs_404_total); ?></div><div class="gseo-kpi-sub">À rediriger en 1 clic</div></div>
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

            <div class="gseo-card" id="gs-analytics-widget">
              <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px;margin-bottom:10px;">
                <div>
                  <h3 style="margin:0;">Analytics Moteurs &amp; Suivi de Mots-Clés (Rank Tracker)</h3>
                  <div style="font-size:12px;color:#64748b;">Données réelles synchronisées via Bridge V1 HMAC (Search Console &amp; traceur).</div>
                </div>
                <div class="gseo-form-row">
                  <select id="gs-analytics-range" class="gseo-select" style="padding:5px 9px;font-size:12px;">
                    <option value="28d">28 derniers jours</option>
                    <option value="7d">7 derniers jours</option>
                    <option value="90d">90 derniers jours</option>
                  </select>
                  <button type="button" id="gs-analytics-refresh" class="gseo-btn gseo-btn-primary" style="padding:6px 12px;font-size:12px;">Actualiser Analytics</button>
                </div>
              </div>
              <div id="gs-analytics-kpis" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(120px,1fr));gap:10px;margin-bottom:14px;">
                <div class="gseo-kpi" style="padding:12px;"><div class="gseo-kpi-label">Clics</div><div class="gseo-kpi-val" id="gsa-clicks" style="font-size:18px;">--</div></div>
                <div class="gseo-kpi" style="padding:12px;"><div class="gseo-kpi-label">Impressions</div><div class="gseo-kpi-val" id="gsa-impressions" style="font-size:18px;">--</div></div>
                <div class="gseo-kpi" style="padding:12px;"><div class="gseo-kpi-label">CTR Moyen</div><div class="gseo-kpi-val" id="gsa-ctr" style="font-size:18px;">--</div></div>
                <div class="gseo-kpi" style="padding:12px;"><div class="gseo-kpi-label">Position Moy.</div><div class="gseo-kpi-val" id="gsa-pos" style="font-size:18px;">--</div></div>
                <div class="gseo-kpi" style="padding:12px;"><div class="gseo-kpi-label">Mots-clés Suivis</div><div class="gseo-kpi-val" id="gsa-kws" style="font-size:18px;">--</div></div>
              </div>
              <div class="gseo-table-wrap">
                <table class="gseo-table">
                  <thead><tr><th>Mot-clé ciblé</th><th>Position</th><th>Évolution</th><th>Clics</th><th>Impressions</th></tr></thead>
                  <tbody id="gs-analytics-kw-tbody">
                    <tr><td colspan="5" style="color:#64748b;text-align:center;padding:16px;">Cliquez sur « Actualiser Analytics » pour interroger le pont SaaS HMAC.</td></tr>
                  </tbody>
                </table>
              </div>
            </div>

            <div class="gseo-card">
              <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px;margin-bottom:10px;">
                <h3 style="margin:0;">Statistiques Robots (30 derniers jours)</h3>
                <form method="post"><?php wp_nonce_field('gs_admin_actions'); ?><button type="submit" name="gs_purge_bot_logs" value="1" class="gseo-btn" style="padding:6px 11px;font-size:12px;">Purger logs (&gt;30j)</button></form>
              </div>
              <div class="gseo-table-wrap">
                <table class="gseo-table"><thead><tr><th>Famille</th><th>Type</th><th>Statut HTTP</th><th>Passages</th></tr></thead><tbody>
                <?php if (!$bot_summary): ?><tr><td colspan="4">Aucun passage robot enregistré pour le moment.</td></tr><?php endif; ?>
                <?php foreach ($bot_summary as $b): ?>
                  <tr><td><strong><?php echo esc_html($b['bot_family']); ?></strong></td><td><?php echo $b['bot_kind'] === 'good' ? 'Moteur / IA autorisé' : 'Scraper / Audit tiers'; ?></td><td><?php echo intval($b['status_code'] ?? 200); ?></td><td><?php echo intval($b['total']); ?></td></tr>
                <?php endforeach; ?>
                </tbody></table>
              </div>
            </div>
          </div>

          <?php if ($can_settings): ?>
          <!-- PILLAR 2: SEO & CONTENT -->
          <div id="gs-pane-content" class="gseo-pane <?php echo $active_tab === 'content' ? 'active' : ''; ?>">
            <div class="gseo-card">
              <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px;margin-bottom:8px;">
                <h3 style="margin:0;">IndexNow instantané &amp; Santé des images</h3>
                <form method="post" class="gseo-form-row"><?php wp_nonce_field('gs_admin_actions'); ?><button type="submit" name="gs_bulk_fix_image_alts" value="1" class="gseo-btn gseo-btn-primary">Corriger Alt manquants (Médiathèque)</button><button type="submit" name="gs_rescan_local" value="1" class="gseo-btn">Relancer l’analyse locale</button></form>
              </div>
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

            <div class="gseo-card">
              <h3>Vérificateur de liens internes cassés (<?php echo count($broken_links); ?>)</h3>
              <p>Analyse locale des liens internes sans redirection valide ni page publiée.</p>
              <div class="gseo-table-wrap"><table class="gseo-table"><thead><tr><th>Page source</th><th>Lien interne suspect</th><th>Action</th></tr></thead><tbody>
              <?php if (!$broken_links): ?><tr><td colspan="3">Aucun lien interne cassé détecté.</td></tr><?php endif; ?>
              <?php foreach ($broken_links as $bl): ?><tr><td><?php echo esc_html($bl['post_title']); ?></td><td><code><?php echo esc_html($bl['broken_url']); ?></code></td><td><?php if (!empty($bl['edit_url'])): ?><a href="<?php echo esc_url($bl['edit_url']); ?>">Corriger →</a><?php endif; ?></td></tr><?php endforeach; ?>
              </tbody></table></div>
            </div>
          </div>
          <?php endif; ?>

          <!-- PILLAR 3: TECHNICAL, REDIRECTS & TIME MACHINE -->
          <div id="gs-pane-redirects" class="gseo-pane <?php echo $active_tab === 'redirects' ? 'active' : ''; ?>">
            <div class="gseo-card">
              <h3>Redirections Pro (301/302/307/410/451, Regex, CSV) — <?php echo intval($redirects_total); ?> règle(s)</h3>
              <form method="post" class="gseo-form-row" style="margin-bottom:12px;">
                <?php wp_nonce_field('gs_admin_actions'); ?>
                <input type="hidden" name="gs_tab" value="redirects" />
                <input type="text" name="gs_source_path" placeholder="/ancienne-url ou ^/blog/(.*)" required class="gseo-input" style="flex:1;min-width:180px;" />
                <input type="text" name="gs_target_url" placeholder="/nouvelle-page/ ou https://... (vide pour 410/451)" class="gseo-input" style="flex:1;min-width:180px;" />
                <select name="gs_status_code" class="gseo-select"><option value="301">301</option><option value="302">302</option><option value="307">307</option><option value="410">410 Gone</option><option value="451">451</option></select>
                <label style="font-size:12.5px;font-weight:600;"><input type="checkbox" name="gs_is_regex" value="1" /> Regex</label>
                <button type="submit" name="gs_add_redirect" value="1" class="gseo-btn gseo-btn-primary">Ajouter</button>
              </form>
              <div class="gseo-form-row" style="margin-bottom:12px;gap:8px;flex-wrap:wrap;">
                <form method="post" class="gseo-form-row" style="background:#f8fafc;padding:8px 12px;border:1px solid #e2e8f0;border-radius:10px;">
                  <?php wp_nonce_field('gs_admin_actions'); ?>
                  <input type="hidden" name="gs_tab" value="redirects" />
                  <span style="font-size:12px;font-weight:700;">Importer depuis extension :</span>
                  <select name="gs_3p_plugin" class="gseo-select" style="padding:4px 8px;font-size:12px;">
                    <option value="redirection">Extension Redirection (wp_redirection_items)</option>
                    <option value="simple-301-redirects">Simple 301 Redirects</option>
                    <option value="safe-redirect-manager">Safe Redirect Manager</option>
                  </select>
                  <button type="submit" name="gs_import_3p_redirects" value="1" class="gseo-btn" style="padding:5px 10px;font-size:12px;">Importer en 1 clic</button>
                </form>
              </div>
              <div class="gseo-form-row" style="margin-bottom:12px;justify-content:space-between;">
                <form method="get" class="gseo-form-row" style="flex:1;min-width:220px;">
                  <input type="hidden" name="page" value="genuis-seo" />
                  <input type="hidden" name="gs_tab" value="redirects" />
                  <?php if ($log404_q !== ''): ?><input type="hidden" name="gs_404_q" value="<?php echo esc_attr($log404_q); ?>" /><?php endif; ?>
                  <input type="search" name="gs_redir_q" value="<?php echo esc_attr($redir_q); ?>" placeholder="Filtrer par source ou cible..." class="gseo-input" style="min-width:200px;" />
                  <button type="submit" class="gseo-btn">Rechercher</button>
                  <?php if ($redir_q !== ''): ?><a class="gseo-btn" href="<?php echo esc_url(admin_url('admin.php?page=genuis-seo&gs_tab=redirects')); ?>">Réinitialiser</a><?php endif; ?>
                </form>
                <div class="gseo-form-row">
                  <a class="gseo-btn" href="<?php echo esc_url(wp_nonce_url(admin_url('admin-post.php?action=genuis_export_redirects_csv'), 'gs_admin_actions')); ?>">Exporter CSV</a>
                  <a class="gseo-btn" href="<?php echo esc_url(wp_nonce_url(admin_url('admin-post.php?action=genuis_export_redirects_htaccess'), 'gs_admin_actions')); ?>">Exporter .htaccess</a>
                  <a class="gseo-btn" href="<?php echo esc_url(wp_nonce_url(admin_url('admin-post.php?action=genuis_export_redirects_nginx'), 'gs_admin_actions')); ?>">Exporter Nginx</a>
                </div>
              </div>
              <details style="margin-bottom:14px;"><summary style="cursor:pointer;font-weight:700;font-size:13px;">Importer des redirections CSV</summary>
                <form method="post" style="margin-top:8px;">
                  <?php wp_nonce_field('gs_admin_actions'); ?>
                  <input type="hidden" name="gs_tab" value="redirects" />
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
                  <td>
                    <details style="display:inline-block;margin-right:6px;">
                      <summary class="gseo-btn" style="padding:5px 9px;font-size:11.5px;list-style:none;">Modifier</summary>
                      <form method="post" style="margin-top:6px;padding:8px;background:#f8fafc;border:1px solid #cbd5e1;border-radius:8px;display:grid;gap:6px;min-width:240px;">
                        <?php wp_nonce_field('gs_admin_actions'); ?>
                        <input type="hidden" name="gs_tab" value="redirects" />
                        <input type="hidden" name="gs_redirect_id" value="<?php echo intval($r['id']); ?>" />
                        <input type="text" name="gs_source_path" value="<?php echo esc_attr($r['source_path']); ?>" class="gseo-input" required />
                        <input type="text" name="gs_target_url" value="<?php echo esc_attr($r['target_url']); ?>" class="gseo-input" placeholder="/cible/ (vide pour 410)" />
                        <div class="gseo-form-row">
                          <select name="gs_status_code" class="gseo-select">
                            <?php foreach ([301, 302, 307, 410, 451] as $sc_opt): ?>
                              <option value="<?php echo $sc_opt; ?>" <?php selected(intval($r['status_code']), $sc_opt); ?>><?php echo $sc_opt; ?></option>
                            <?php endforeach; ?>
                          </select>
                          <label style="font-size:11.5px;"><input type="checkbox" name="gs_is_regex" value="1" <?php checked(!empty($r['is_regex'])); ?> /> Regex</label>
                        </div>
                        <button type="submit" name="gs_edit_redirect" value="1" class="gseo-btn gseo-btn-primary" style="padding:5px 9px;font-size:11.5px;">Enregistrer</button>
                      </form>
                    </details>
                    <form method="post" style="display:inline;"><?php wp_nonce_field('gs_admin_actions'); ?><input type="hidden" name="gs_tab" value="redirects" /><input type="hidden" name="gs_redirect_id" value="<?php echo intval($r['id']); ?>" /><button type="submit" name="gs_delete_redirect" value="1" class="gseo-btn gseo-btn-danger" style="padding:5px 9px;font-size:11.5px;">Supprimer</button></form>
                  </td>
                </tr>
              <?php endforeach; ?>
              </tbody></table></div>
              <?php if ($redir_total_pages > 1): ?>
                <div class="gseo-form-row" style="margin-top:10px;justify-content:space-between;">
                  <span style="font-size:12px;color:#64748b;">Page <?php echo intval($redir_page); ?> / <?php echo intval($redir_total_pages); ?></span>
                  <div class="gseo-form-row">
                    <?php if ($redir_page > 1): ?><a class="gseo-btn" href="<?php echo esc_url(add_query_arg(['page' => 'genuis-seo', 'gs_tab' => 'redirects', 'gs_redir_q' => $redir_q, 'gs_redir_page' => $redir_page - 1, 'gs_404_q' => $log404_q, 'gs_404_page' => $log404_page], admin_url('admin.php'))); ?>">← Précédent</a><?php endif; ?>
                    <?php if ($redir_page < $redir_total_pages): ?><a class="gseo-btn" href="<?php echo esc_url(add_query_arg(['page' => 'genuis-seo', 'gs_tab' => 'redirects', 'gs_redir_q' => $redir_q, 'gs_redir_page' => $redir_page + 1, 'gs_404_q' => $log404_q, 'gs_404_page' => $log404_page], admin_url('admin.php'))); ?>">Suivant →</a><?php endif; ?>
                  </div>
                </div>
              <?php endif; ?>
            </div>

            <div class="gseo-card">
              <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px;margin-bottom:10px;">
                <div>
                  <h3 style="margin:0;">Erreurs 404 détectées (<?php echo intval($logs_404_total); ?>)</h3>
                  <div style="font-size:12px;color:#64748b;">Détection automatique avec enregistrement des référents réels.</div>
                </div>
                <div class="gseo-form-row">
                  <a class="gseo-btn" href="<?php echo esc_url(wp_nonce_url(admin_url('admin-post.php?action=genuis_export_404_csv'), 'gs_admin_actions')); ?>">Exporter 404 (CSV)</a>
                  <form method="post"><?php wp_nonce_field('gs_admin_actions'); ?><input type="hidden" name="gs_tab" value="redirects" /><button type="submit" name="gs_clear_404" value="1" class="gseo-btn">Vider les 404</button></form>
                </div>
              </div>
              <form method="get" class="gseo-form-row" style="margin-bottom:10px;">
                <input type="hidden" name="page" value="genuis-seo" />
                <input type="hidden" name="gs_tab" value="redirects" />
                <?php if ($redir_q !== ''): ?><input type="hidden" name="gs_redir_q" value="<?php echo esc_attr($redir_q); ?>" /><?php endif; ?>
                <input type="search" name="gs_404_q" value="<?php echo esc_attr($log404_q); ?>" placeholder="Filtrer les chemins 404..." class="gseo-input" style="min-width:200px;" />
                <button type="submit" class="gseo-btn">Filtrer</button>
                <?php if ($log404_q !== ''): ?><a class="gseo-btn" href="<?php echo esc_url(admin_url('admin.php?page=genuis-seo&gs_tab=redirects')); ?>">Réinitialiser</a><?php endif; ?>
              </form>
              <div class="gseo-table-wrap"><table class="gseo-table"><thead><tr><th>Chemin</th><th>Referrer</th><th>Hits</th><th>Dernière vue</th><th>Rediriger en 1 clic</th><th>Action</th></tr></thead><tbody>
              <?php if (!$logs_404): ?><tr><td colspan="6">Aucune erreur 404 enregistrée.</td></tr><?php endif; ?>
              <?php foreach ($logs_404 as $l): $sug = Genuis_SEO_Bot_Shield_404::suggest_redirect_for_404($l['request_path']); ?>
                <tr>
                  <td><code><?php echo esc_html($l['request_path']); ?></code></td>
                  <td><span style="font-size:11px;color:#64748b;"><?php echo esc_html($l['referrer'] ?: 'Direct / Aucun'); ?></span></td>
                  <td><?php echo intval($l['hits']); ?></td>
                  <td><?php echo esc_html($l['last_seen']); ?></td>
                  <td>
                    <form method="post" class="gseo-form-row">
                      <?php wp_nonce_field('gs_admin_actions'); ?>
                      <input type="hidden" name="gs_tab" value="redirects" />
                      <input type="hidden" name="gs_source_path" value="<?php echo esc_attr($l['request_path']); ?>" />
                      <input type="hidden" name="gs_status_code" value="301" />
                      <input type="text" name="gs_target_url" value="<?php echo esc_attr($sug ?: '/'); ?>" class="gseo-input" style="min-width:170px;" />
                      <button type="submit" name="gs_add_redirect" value="1" class="gseo-btn gseo-btn-primary" style="padding:6px 10px;">301</button>
                    </form>
                  </td>
                  <td>
                    <form method="post" style="display:inline;">
                      <?php wp_nonce_field('gs_admin_actions'); ?>
                      <input type="hidden" name="gs_tab" value="redirects" />
                      <input type="hidden" name="gs_404_id" value="<?php echo intval($l['id']); ?>" />
                      <button type="submit" name="gs_delete_404_entry" value="1" class="gseo-btn gseo-btn-danger" style="padding:4px 8px;font-size:11px;" title="Supprimer cette ligne">✕</button>
                    </form>
                  </td>
                </tr>
              <?php endforeach; ?>
              </tbody></table></div>
              <?php if ($log404_total_pages > 1): ?>
                <div class="gseo-form-row" style="margin-top:10px;justify-content:space-between;">
                  <span style="font-size:12px;color:#64748b;">Page <?php echo intval($log404_page); ?> / <?php echo intval($log404_total_pages); ?></span>
                  <div class="gseo-form-row">
                    <?php if ($log404_page > 1): ?><a class="gseo-btn" href="<?php echo esc_url(add_query_arg(['page' => 'genuis-seo', 'gs_tab' => 'redirects', 'gs_redir_q' => $redir_q, 'gs_redir_page' => $redir_page, 'gs_404_q' => $log404_q, 'gs_404_page' => $log404_page - 1], admin_url('admin.php'))); ?>">← Précédent</a><?php endif; ?>
                    <?php if ($log404_page < $log404_total_pages): ?><a class="gseo-btn" href="<?php echo esc_url(add_query_arg(['page' => 'genuis-seo', 'gs_tab' => 'redirects', 'gs_redir_q' => $redir_q, 'gs_redir_page' => $redir_page, 'gs_404_q' => $log404_q, 'gs_404_page' => $log404_page + 1], admin_url('admin.php'))); ?>">Suivant →</a><?php endif; ?>
                  </div>
                </div>
              <?php endif; ?>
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
                  <td><form method="post" style="display:inline;"><?php wp_nonce_field('gs_admin_actions'); ?><input type="hidden" name="gs_tab" value="redirects" /><input type="hidden" name="gs_snap_uid" value="<?php echo esc_attr($s['snapshot_uid']); ?>" /><button type="submit" name="gs_restore_snap" value="1" class="gseo-btn" style="padding:5px 10px;">Restaurer</button></form></td>
                </tr>
              <?php endforeach; ?>
              </tbody></table></div>
            </div>
          </div>

          <?php if ($can_settings): ?>
          <!-- PILLAR 4: SOCIAL & SCHEMA -->
          <div id="gs-pane-social" class="gseo-pane <?php echo $active_tab === 'social' ? 'active' : ''; ?>">
            <div class="gseo-card">
              <h3>Sitemaps XML, Index IA &amp; Shortcodes</h3>
              <p>Vos documents SEO sont générés dynamiquement sans alourdir la base de données.</p>
              <div class="gseo-chip-row">
                <a class="gseo-chip" href="<?php echo esc_url(home_url('/sitemap.xml')); ?>" target="_blank" rel="noopener">Sitemap Index → /sitemap.xml</a>
                <a class="gseo-chip" href="<?php echo esc_url(home_url('/genuis-sitemap-video.xml')); ?>" target="_blank" rel="noopener">Sitemap Vidéo</a>
                <a class="gseo-chip" href="<?php echo esc_url(home_url('/genuis-sitemap-news.xml')); ?>" target="_blank" rel="noopener">Sitemap News</a>
                <a class="gseo-chip" href="<?php echo esc_url(home_url('/llms.txt')); ?>" target="_blank" rel="noopener">Index IA → /llms.txt</a>
              </div>
              <?php if ($can_admin): ?>
              <form method="post" class="gseo-form-row" style="margin-top:14px;">
                <?php wp_nonce_field('gs_admin_actions'); ?>
                <button type="submit" name="gs_create_essential_pages" value="1" class="gseo-btn gseo-btn-primary">
                  Créer mes 4 pages essentielles en 1 clic (À propos, Mentions légales, Confidentialité, Contact)
                </button>
              </form>
              <?php endif; ?>
              <form method="post" style="margin-top:16px;padding-top:14px;border-top:1px solid #e2e8f0;display:grid;gap:8px;">
                <?php wp_nonce_field('gs_admin_actions'); $cb_on = get_option('genuis_seo_cookie_banner_enabled', '0') === '1'; $cb_blk = get_option('genuis_seo_cookie_auto_block', '1') === '1'; $cb_url = get_option('genuis_seo_cookie_policy_url', '/politique-de-confidentialite/'); $cb_pos = get_option('genuis_seo_cookie_btn_pos', 'left'); ?>
                <strong>Bandeau Cookies &amp; Consentement RGPD granulaire (Consent Mode v2 par défaut + WP Consent API + retrait)</strong>
                <div class="gseo-form-row" style="gap:8px;align-items:center;flex-wrap:wrap;">
                  <select name="gs_cookie_banner_enabled" style="padding:6px 10px;border-radius:8px;border:1px solid #cbd5e1;">
                    <option value="0" <?php selected(!$cb_on); ?>>Désactivé</option>
                    <option value="1" <?php selected($cb_on); ?>>Activé (Tout accepter / refuser / personnaliser)</option>
                  </select>
                  <select name="gs_cookie_btn_pos" style="padding:6px 10px;border-radius:8px;border:1px solid #cbd5e1;">
                    <option value="left" <?php selected($cb_pos, 'left'); ?>>Bouton « Cookies » : Bas Gauche</option>
                    <option value="right" <?php selected($cb_pos, 'right'); ?>>Bouton « Cookies » : Bas Droite</option>
                    <option value="hidden" <?php selected($cb_pos, 'hidden'); ?>>Bouton flottant masqué</option>
                  </select>
                  <input type="text" name="gs_cookie_policy_url" value="<?php echo esc_attr($cb_url); ?>" placeholder="/politique-de-confidentialite/ (chemin relatif auto)" style="flex:1;min-width:220px;padding:6px 10px;border-radius:8px;border:1px solid #cbd5e1;" />
                  <label style="font-size:12.5px;display:flex;align-items:center;gap:5px;"><input type="checkbox" name="gs_cookie_auto_block" value="1" <?php checked($cb_blk); ?> /> Blocage auto GA/GTM/Pixel/YouTube avant accord</label>
                  <button type="submit" name="gs_toggle_cookie_banner" value="1" class="gseo-btn">Enregistrer</button>
                  <a class="gseo-btn" href="<?php echo esc_url(wp_nonce_url(admin_url('admin-post.php?action=genuis_export_consent_csv'), 'gs_admin_actions')); ?>">Télécharger Registre Consentements (CSV)</a>
                </div>
                <span style="font-size:12px;color:#64748b;">Astuce : balisez vos scripts optionnels avec <code>type="text/plain" data-gseo-consent="analytics"</code> ou <code>"marketing"</code> pour les bloquer jusqu’à l’accord du visiteur.</span>
              </form>
              <div style="margin-top:16px;display:grid;gap:8px;font-size:13px;">
                <div>Plan de site HTML : <code>[genuis_sitemap]</code> · Geo Sitemap XML : <a href="<?php echo esc_url(home_url('/geo-sitemap.xml')); ?>" target="_blank" rel="noopener">/geo-sitemap.xml</a> · KML : <a href="<?php echo esc_url(home_url('/locations.kml')); ?>" target="_blank" rel="noopener">/locations.kml</a></div>
                <div>Fil d’Ariane Schema : <code>[genuis_breadcrumbs]</code></div>
                <div>Bouton / lien « Gérer mes cookies » (footer) : <code>[genuis_cookie_settings label="Gérer mes cookies"]</code></div>
                <div>Lien suivi WhatsApp / Appel / QR : <code>[genuis_track_link type="whatsapp" target="https://wa.me/..." label="Écrire sur WhatsApp"]</code> · QR dynamique : <code>[genuis_track_link type="qr" target="https://..." label="Scanner le QR Code"]</code></div>
              </div>
            </div>

            <div class="gseo-card">
              <h3>Fil d’Ariane Breadcrumbs &amp; Footer RSS</h3>
              <p>Activez le balisage BreadcrumbList Schema.org et la signature d’attribution automatique sur vos flux RSS.</p>
              <div class="gseo-settings-grid">
                <div class="gseo-field">
                  <label>Séparateur de fil d’Ariane</label>
                  <input type="text" name="genuis_seo_breadcrumb_separator" value="<?php echo esc_attr(get_option('genuis_seo_breadcrumb_separator', '»')); ?>" class="gseo-input" placeholder="» ou /" />
                </div>
                <div class="gseo-field">
                  <label>Texte page d’accueil</label>
                  <input type="text" name="genuis_seo_breadcrumb_home_text" value="<?php echo esc_attr(get_option('genuis_seo_breadcrumb_home_text', 'Accueil')); ?>" class="gseo-input" placeholder="Accueil" />
                </div>
                <div class="gseo-field">
                  <label>Footer RSS (Attribution automatique anti-plagiat)</label>
                  <textarea name="genuis_seo_rss_footer_text" rows="2" class="gseo-textarea" placeholder="Cet article %%title%% est paru sur %%sitename%% : %%permalink%%"><?php echo esc_textarea(get_option('genuis_seo_rss_footer_text', '')); ?></textarea>
                </div>
              </div>
            </div>
          </div>
          <?php endif; ?>

          <?php if ($can_admin): ?>
          <!-- PILLAR 5: STORE, LOCAL & MIGRATION -->
          <div id="gs-pane-local" class="gseo-pane <?php echo $active_tab === 'local' ? 'active' : ''; ?>">
            <div class="gseo-kpis">
              <div class="gseo-kpi"><div class="gseo-kpi-label">WooCommerce</div><div class="gseo-kpi-val" style="font-size:18px;"><?php echo class_exists('WooCommerce') ? 'Actif' : 'Non détecté'; ?></div><div class="gseo-kpi-sub">Product + Variables + Avis</div></div>
              <div class="gseo-kpi"><div class="gseo-kpi-label">Multilingue</div><div class="gseo-kpi-val" style="font-size:18px;"><?php echo (function_exists('pll_get_post_translations') || has_filter('wpml_element_trid')) ? 'hreflang actif' : 'Standard'; ?></div><div class="gseo-kpi-sub">Polylang / WPML</div></div>
              <div class="gseo-kpi"><div class="gseo-kpi-label">Contenus analysés</div><div class="gseo-kpi-val"><?php echo intval($sim['scanned']); ?></div><div class="gseo-kpi-sub">Simulation sans risque</div></div>
            </div>

            <?php if (class_exists('WooCommerce')): ?>
            <div class="gseo-card">
              <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px;margin-bottom:8px;">
                <h3 style="margin:0;">WooCommerce Merchant &amp; Identifiants Produits (GTIN/MPN/Brand)</h3>
                <a class="gseo-btn" href="<?php echo esc_url(wp_nonce_url(admin_url('admin-post.php?action=genuis_export_woo_gtin_csv'), 'gs_admin_actions')); ?>">Exporter Produits GTIN (CSV)</a>
              </div>
              <p>Conformité Google Merchant Center (politique de retours, shipping details et identifiants uniques EAN / UPC / MPN).</p>
              <details style="margin-top:10px;"><summary style="cursor:pointer;font-weight:700;">Importer GTIN / MPN / Brand par lot (CSV)</summary>
                <form method="post" style="margin-top:8px;">
                  <?php wp_nonce_field('gs_admin_actions'); ?>
                  <input type="hidden" name="gs_tab" value="local" />
                  <textarea name="gs_woo_gtin_csv_text" rows="3" class="gseo-textarea" placeholder="product_id,gtin,mpn,brand&#10;123,0123456789123,MPN-123,MaMarque"></textarea>
                  <button type="submit" name="gs_import_woo_gtin_csv" value="1" class="gseo-btn" style="margin-top:8px;">Mettre à jour les produits</button>
                </form>
              </details>
            </div>
            <?php endif; ?>

            <div class="gseo-card">
              <h3>Établissements secondaires (Local SEO Multi-Adresses)</h3>
              <p>Vos adresses secondaires sont intégrées dans le Schema Graph de la page d’accueil et exportées dans <code>/locations.kml</code>.</p>
              <?php $cur_locs = get_option('genuis_seo_local_locations', []); ?>
              <form method="post" style="display:grid;gap:10px;">
                <?php wp_nonce_field('gs_admin_actions'); ?>
                <input type="hidden" name="gs_tab" value="local" />
                <div style="display:grid;gap:8px;">
                  <?php for ($idx = 0; $idx < max(2, count($cur_locs) + 1); $idx++): $loc = $cur_locs[$idx] ?? []; ?>
                    <div style="padding:10px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:6px;">
                      <input type="text" name="gs_locs[<?php echo $idx; ?>][name]" value="<?php echo esc_attr($loc['name'] ?? ''); ?>" placeholder="Nom établissement (ex: Agence Lyon)" class="gseo-input" />
                      <input type="text" name="gs_locs[<?php echo $idx; ?>][phone]" value="<?php echo esc_attr($loc['phone'] ?? ''); ?>" placeholder="Téléphone" class="gseo-input" />
                      <input type="text" name="gs_locs[<?php echo $idx; ?>][address]" value="<?php echo esc_attr($loc['address'] ?? ''); ?>" placeholder="Adresse rue" class="gseo-input" />
                      <input type="text" name="gs_locs[<?php echo $idx; ?>][city]" value="<?php echo esc_attr($loc['city'] ?? ''); ?>" placeholder="Ville" class="gseo-input" />
                      <input type="text" name="gs_locs[<?php echo $idx; ?>][postal]" value="<?php echo esc_attr($loc['postal'] ?? ''); ?>" placeholder="Code postal" class="gseo-input" />
                      <input type="text" name="gs_locs[<?php echo $idx; ?>][lat]" value="<?php echo esc_attr($loc['lat'] ?? ''); ?>" placeholder="Latitude" class="gseo-input" />
                      <input type="text" name="gs_locs[<?php echo $idx; ?>][lng]" value="<?php echo esc_attr($loc['lng'] ?? ''); ?>" placeholder="Longitude" class="gseo-input" />
                    </div>
                  <?php endfor; ?>
                </div>
                <button type="submit" name="gs_save_local_locations" value="1" class="gseo-btn gseo-btn-primary" style="justify-self:start;">Enregistrer les établissements</button>
              </form>
            </div>

            <div class="gseo-card">
              <h3>Simulateur, Sauvegarde JSON &amp; Migration</h3>
              <p>Métadonnées détectées : Yoast (<strong><?php echo intval($sim['yoast']); ?></strong>) · Rank Math (<strong><?php echo intval($sim['rankmath']); ?></strong>) · AIOSEO (<strong><?php echo intval($sim['aioseo']); ?></strong>) · SEOPress (<strong><?php echo intval($sim['seopress'] ?? 0); ?></strong>).</p>
              <form method="post" class="gseo-form-row">
                <?php wp_nonce_field('gs_admin_actions'); ?>
                <button type="submit" name="genuis_snapshot_migrate" value="1" class="gseo-btn">1. Sauvegarder JSON</button>
                <button type="submit" name="genuis_import_migrate" value="1" class="gseo-btn gseo-btn-primary">2. Importer vers Genuis SEO</button>
                <button type="submit" name="genuis_restore_migrate" value="1" class="gseo-btn">Restaurer</button>
                <a class="gseo-btn" href="<?php echo esc_url(wp_nonce_url(admin_url('admin-post.php?action=genuis_export_migration_backup'), 'gs_admin_actions')); ?>">Télécharger backup .JSON</a>
              </form>
            </div>
          </div>
          <?php endif; ?>

          <?php if ($can_settings): ?>
          <!-- PILLAR 6: CONNECTION & SETTINGS -->
          <div id="gs-pane-settings" class="gseo-pane <?php echo $active_tab === 'settings' ? 'active' : ''; ?>">
            <form method="post" action="options.php" class="gseo-card" style="display:flex;flex-direction:column;gap:18px;">
              <?php settings_fields('genuis_seo_group'); ?>
              <input type="hidden" name="genuis_seo_cpt_sitemaps_configured" value="1" />
              <div>
                <h3>Connexion sécurisée Bridge V1 HMAC &amp; Domaine SaaS dynamique</h3>
                <p>Collez les identifiants générés dans Genuis SEO (Intégrations → WordPress). Si votre domaine SaaS change, modifiez-le ici ou laissez l’auto-mise à jour le synchroniser sans réinstaller le plugin.</p>
                <div class="gseo-settings-grid">
                  <div class="gseo-field"><label>URL du serveur Genuis SEO (dynamique)</label><input type="url" name="genuis_seo_saas_url" value="<?php echo esc_attr($saas_url); ?>" class="gseo-input" placeholder="https://votre-domaine-seo.com" /></div>
                  <div class="gseo-field"><label>URLs SaaS de secours (failover, 1 par ligne)</label><textarea name="genuis_seo_saas_fallback_urls" rows="2" class="gseo-textarea" placeholder="https://backup-saas.exemple.com"><?php echo esc_textarea(get_option('genuis_seo_saas_fallback_urls', '')); ?></textarea></div>
                  <div class="gseo-field"><label>Clé de site (Site Key)</label><input type="text" name="genuis_seo_site_key" value="<?php echo esc_attr($site_key); ?>" class="gseo-input" placeholder="gs_..." /></div>
                  <div class="gseo-field"><label>Key ID Bridge V1</label><input type="text" name="genuis_seo_key_id" value="<?php echo esc_attr($key_id); ?>" class="gseo-input" placeholder="wp-..." /></div>
                  <div class="gseo-field"><label>Secret Bridge V1 HMAC</label><input type="password" name="genuis_seo_bridge_secret" value="" class="gseo-input" autocomplete="new-password" placeholder="<?php echo $has_secret ? 'Configuré (laisser vide pour conserver)' : 'Collez le secret HMAC'; ?>" /></div>
                </div>
                <p style="margin:8px 0 0;font-size:12px;color:#0f766e;">Domaine WordPress suivi automatiquement : <strong><?php echo esc_html(home_url('/')); ?></strong><?php if (Genuis_SEO_Config::is_staging_environment()): ?> · <em>Environnement staging détecté (noindex auto disponible)</em><?php endif; ?></p>
              </div>

              <div>
                <h3>Modules actifs &amp; Protections</h3>
                <div class="gseo-toggle-grid">
                  <label class="gseo-toggle"><span>Sitemaps XML (/sitemap.xml &amp; /genuis-sitemap.xml)</span><input type="checkbox" name="genuis_seo_sitemap_enabled" value="1" <?php checked(get_option('genuis_seo_sitemap_enabled', '1'), '1'); ?> /></label>
                  <label class="gseo-toggle"><span>Sitemap Vidéo XML</span><input type="checkbox" name="genuis_seo_video_sitemap_enabled" value="1" <?php checked(get_option('genuis_seo_video_sitemap_enabled', '1'), '1'); ?> /></label>
                  <label class="gseo-toggle"><span>Sitemap Google News (48h)</span><input type="checkbox" name="genuis_seo_news_sitemap_enabled" value="1" <?php checked(get_option('genuis_seo_news_sitemap_enabled', '0'), '1'); ?> /></label>
                  <label class="gseo-toggle"><span>Index IA /llms.txt</span><input type="checkbox" name="genuis_seo_llms_enabled" value="1" <?php checked(get_option('genuis_seo_llms_enabled', '1'), '1'); ?> /></label>
                  <label class="gseo-toggle"><span>Ping IndexNow auto</span><input type="checkbox" name="genuis_seo_indexnow_enabled" value="1" <?php checked(get_option('genuis_seo_indexnow_enabled', '1'), '1'); ?> /></label>
                  <label class="gseo-toggle"><span>Redirection 301 auto (slug)</span><input type="checkbox" name="genuis_seo_auto_slug_redirect" value="1" <?php checked(get_option('genuis_seo_auto_slug_redirect', '1'), '1'); ?> /></label>
                  <label class="gseo-toggle"><span>Alt automatique images</span><input type="checkbox" name="genuis_seo_auto_image_alt" value="1" <?php checked(get_option('genuis_seo_auto_image_alt', '1'), '1'); ?> /></label>
                  <label class="gseo-toggle"><span>Attribut title auto sur images</span><input type="checkbox" name="genuis_seo_auto_image_title" value="1" <?php checked(get_option('genuis_seo_auto_image_title', '0'), '1'); ?> /></label>
                  <label class="gseo-toggle"><span>Schema Sitelinks SearchBox</span><input type="checkbox" name="genuis_seo_sitelinks_search" value="1" <?php checked(get_option('genuis_seo_sitelinks_search', '1'), '1'); ?> /></label>
                  <label class="gseo-toggle"><span>WooCommerce Merchant Return Policy</span><input type="checkbox" name="genuis_seo_woo_merchant_schema" value="1" <?php checked(get_option('genuis_seo_woo_merchant_schema', '0'), '1'); ?> /></label>
                  <label class="gseo-toggle"><span>Remontée bots IA</span><input type="checkbox" name="genuis_seo_forward_bots" value="1" <?php checked(get_option('genuis_seo_forward_bots', '0'), '1'); ?> /></label>
                  <label class="gseo-toggle"><span>Bloquer scrapers malveillants (HTTP 403 + rate-limit)</span><input type="checkbox" name="genuis_seo_block_bad_bots" value="1" <?php checked(get_option('genuis_seo_block_bad_bots', '0'), '1'); ?> /></label>
                  <label class="gseo-toggle"><span>Vérification rDNS anti-usurpation Googlebot/Bingbot</span><input type="checkbox" name="genuis_seo_verify_bot_dns" value="1" <?php checked(get_option('genuis_seo_verify_bot_dns', '0'), '1'); ?> /></label>
                  <label class="gseo-toggle"><span>Faire confiance aux en-têtes Proxy/Cloudflare (IP réelle)</span><input type="checkbox" name="genuis_seo_trust_proxy_headers" value="1" <?php checked(get_option('genuis_seo_trust_proxy_headers', '0'), '1'); ?> /></label>
                  <label class="gseo-toggle"><span>Noindex auto sur domaines staging/local</span><input type="checkbox" name="genuis_seo_auto_staging_noindex" value="1" <?php checked(get_option('genuis_seo_auto_staging_noindex', '1'), '1'); ?> /></label>
                  <label class="gseo-toggle"><span>Alerte email 404 fréquentes (≥10 hits)</span><input type="checkbox" name="genuis_seo_404_email_alerts" value="1" <?php checked(get_option('genuis_seo_404_email_alerts', '0'), '1'); ?> /></label>
                  <label class="gseo-toggle"><span>Noindex pages de recherche (?s=)</span><input type="checkbox" name="genuis_seo_noindex_search" value="1" <?php checked(get_option('genuis_seo_noindex_search', '1'), '1'); ?> /></label>
                  <label class="gseo-toggle"><span>Noindex archives date &amp; auteur</span><input type="checkbox" name="genuis_seo_noindex_archives" value="1" <?php checked(get_option('genuis_seo_noindex_archives', '0'), '1'); ?> /></label>
                  <label class="gseo-toggle"><span>Conditionner le traceur /t.js au consentement cookies</span><input type="checkbox" name="genuis_seo_tjs_require_consent" value="1" <?php checked(get_option('genuis_seo_tjs_require_consent', '0'), '1'); ?> /></label>
                  <label class="gseo-toggle"><span>Rediriger URLs des médias / pièces jointes vers l’article parent</span><input type="checkbox" name="genuis_seo_redirect_attachments" value="1" <?php checked(get_option('genuis_seo_redirect_attachments', '0'), '1'); ?> /></label>
                </div>
                <div style="margin-top:12px;">
                  <strong style="font-size:12.5px;display:block;margin-bottom:6px;">Types de contenus inclus dans le Sitemap XML :</strong>
                  <div class="gseo-form-row" style="gap:10px;">
                    <?php
                      $all_cpts = get_post_types(['public' => true], 'objects');
                      unset($all_cpts['attachment']);
                      $active_cpts = Genuis_SEO_Sitemap_Llms::get_sitemap_post_types();
                      foreach ($all_cpts as $cpt_key => $cpt_obj):
                    ?>
                      <label style="font-size:12.5px;"><input type="checkbox" name="genuis_seo_cpt_sitemaps[]" value="<?php echo esc_attr($cpt_key); ?>" <?php checked(in_array($cpt_key, $active_cpts, true)); ?> /> <?php echo esc_html($cpt_obj->labels->name ?: $cpt_key); ?> (<code><?php echo esc_html($cpt_key); ?></code>)</label>
                    <?php endforeach; ?>
                  </div>
                </div>
              </div>

              <div>
                <h3>Modèles Globaux Titres/Méta &amp; Webmaster Verification</h3>
                <p style="font-size:12px;color:#64748b;margin-bottom:10px;">Variables supportées : <code>%%title%%</code>, <code>%%sep%%</code>, <code>%%sitename%%</code>, <code>%%page%%</code>, <code>%%category%%</code>, <code>%%excerpt%%</code>, <code>%%currentyear%%</code>, <code>%%author%%</code>, <code>%%searchphrase%%</code>, <code>%%date%%</code>.</p>
                <div class="gseo-settings-grid">
                  <div class="gseo-field"><label>Template Titre Articles</label><input type="text" name="genuis_seo_tpl_post_title" value="<?php echo esc_attr(get_option('genuis_seo_tpl_post_title', '')); ?>" class="gseo-input" placeholder="%%title%% %%page%% %%sep%% %%sitename%%" /></div>
                  <div class="gseo-field"><label>Template Méta Articles</label><input type="text" name="genuis_seo_tpl_post_desc" value="<?php echo esc_attr(get_option('genuis_seo_tpl_post_desc', '')); ?>" class="gseo-input" placeholder="%%excerpt%%" /></div>
                  <div class="gseo-field"><label>Template Titre Pages</label><input type="text" name="genuis_seo_tpl_page_title" value="<?php echo esc_attr(get_option('genuis_seo_tpl_page_title', '')); ?>" class="gseo-input" placeholder="%%title%% %%sep%% %%sitename%%" /></div>
                  <div class="gseo-field"><label>Template Méta Pages</label><input type="text" name="genuis_seo_tpl_page_desc" value="<?php echo esc_attr(get_option('genuis_seo_tpl_page_desc', '')); ?>" class="gseo-input" placeholder="%%excerpt%%" /></div>
                  <div class="gseo-field"><label>Template Titre Taxonomies</label><input type="text" name="genuis_seo_tpl_tax_title" value="<?php echo esc_attr(get_option('genuis_seo_tpl_tax_title', '')); ?>" class="gseo-input" placeholder="%%title%% %%page%% %%sep%% %%sitename%%" /></div>
                  <div class="gseo-field"><label>Template Méta Taxonomies</label><input type="text" name="genuis_seo_tpl_tax_desc" value="<?php echo esc_attr(get_option('genuis_seo_tpl_tax_desc', '')); ?>" class="gseo-input" /></div>
                  <div class="gseo-field"><label>Template Titre Archives CPT</label><input type="text" name="genuis_seo_tpl_archive_title" value="<?php echo esc_attr(get_option('genuis_seo_tpl_archive_title', '')); ?>" class="gseo-input" /></div>
                  <div class="gseo-field"><label>Template Titre Archives par Date</label><input type="text" name="genuis_seo_tpl_date_title" value="<?php echo esc_attr(get_option('genuis_seo_tpl_date_title', '')); ?>" class="gseo-input" placeholder="Archives de %%date%% %%sep%% %%sitename%%" /></div>
                  <div class="gseo-field"><label>Template Titre Auteur</label><input type="text" name="genuis_seo_tpl_author_title" value="<?php echo esc_attr(get_option('genuis_seo_tpl_author_title', '')); ?>" class="gseo-input" placeholder="%%author%% %%page%% %%sep%% %%sitename%%" /></div>
                  <div class="gseo-field"><label>Template Titre Recherche</label><input type="text" name="genuis_seo_tpl_search_title" value="<?php echo esc_attr(get_option('genuis_seo_tpl_search_title', '')); ?>" class="gseo-input" placeholder="Recherche : %%searchphrase%% %%sep%% %%sitename%%" /></div>
                  <div class="gseo-field"><label>Template Titre 404</label><input type="text" name="genuis_seo_tpl_404_title" value="<?php echo esc_attr(get_option('genuis_seo_tpl_404_title', '')); ?>" class="gseo-input" placeholder="Page introuvable (404) %%sep%% %%sitename%%" /></div>
                </div>
                <div class="gseo-settings-grid" style="margin-top:12px;">
                  <div class="gseo-field"><label>Google Search Console (code content)</label><input type="text" name="genuis_seo_verify_google" value="<?php echo esc_attr(get_option('genuis_seo_verify_google', '')); ?>" class="gseo-input" /></div>
                  <div class="gseo-field"><label>Bing Webmaster Tools</label><input type="text" name="genuis_seo_verify_bing" value="<?php echo esc_attr(get_option('genuis_seo_verify_bing', '')); ?>" class="gseo-input" /></div>
                  <div class="gseo-field"><label>Yandex Webmaster</label><input type="text" name="genuis_seo_verify_yandex" value="<?php echo esc_attr(get_option('genuis_seo_verify_yandex', '')); ?>" class="gseo-input" /></div>
                  <div class="gseo-field"><label>Pinterest Verification</label><input type="text" name="genuis_seo_verify_pinterest" value="<?php echo esc_attr(get_option('genuis_seo_verify_pinterest', '')); ?>" class="gseo-input" /></div>
                  <div class="gseo-field"><label>Baidu Verification</label><input type="text" name="genuis_seo_verify_baidu" value="<?php echo esc_attr(get_option('genuis_seo_verify_baidu', '')); ?>" class="gseo-input" /></div>
                </div>
              </div>

              <div>
                <h3>Accueil SEO, Schema, OpenGraph, Bots &amp; Marque Blanche</h3>
                <div class="gseo-settings-grid">
                  <div class="gseo-field"><label>Titre SEO Page d’accueil / Blog</label><input type="text" name="genuis_seo_home_title" value="<?php echo esc_attr(get_option('genuis_seo_home_title', '')); ?>" class="gseo-input" placeholder="Laisser vide pour le titre WordPress par défaut" /></div>
                  <div class="gseo-field"><label>Méta-description Page d’accueil / Blog</label><input type="text" name="genuis_seo_home_desc" value="<?php echo esc_attr(get_option('genuis_seo_home_desc', '')); ?>" class="gseo-input" placeholder="Description SEO de votre page d’accueil" /></div>
                  <div class="gseo-field"><label>Nom Schema / Organisation</label><input type="text" name="genuis_seo_schema_org_name" value="<?php echo esc_attr(get_option('genuis_seo_schema_org_name', '')); ?>" class="gseo-input" /></div>
                  <div class="gseo-field"><label>Type Schema par défaut</label>
                    <select name="genuis_seo_schema_default_org" class="gseo-select">
                      <?php $dt = get_option('genuis_seo_schema_default_org', 'Organization'); ?>
                      <option value="Organization" <?php selected($dt, 'Organization'); ?>>Organization</option>
                      <option value="LocalBusiness" <?php selected($dt, 'LocalBusiness'); ?>>LocalBusiness</option>
                      <option value="Person" <?php selected($dt, 'Person'); ?>>Person</option>
                    </select>
                  </div>
                  <div class="gseo-field"><label>Logo officiel du site Schema (chemin relatif ou URL)</label><input type="text" name="genuis_seo_org_logo" value="<?php echo esc_attr(get_option('genuis_seo_org_logo', '')); ?>" class="gseo-input" placeholder="/wp-content/uploads/logo-site.png" /></div>
                  <div class="gseo-field"><label>Image OpenGraph par défaut (chemin relatif ou URL)</label><input type="text" name="genuis_seo_default_og_image" value="<?php echo esc_attr(get_option('genuis_seo_default_og_image', '')); ?>" class="gseo-input" placeholder="/wp-content/uploads/og.jpg" /></div>
                  <div class="gseo-field"><label>Nom Marque Blanche (Interface Admin)</label><input type="text" name="genuis_seo_whitelabel_name" value="<?php echo esc_attr(get_option('genuis_seo_whitelabel_name', '')); ?>" class="gseo-input" /></div>
                  <div class="gseo-field"><label>Logo Marque Blanche (Header Admin uniquement)</label><input type="text" name="genuis_seo_whitelabel_logo" value="<?php echo esc_attr(get_option('genuis_seo_whitelabel_logo', '')); ?>" class="gseo-input" placeholder="/wp-content/uploads/agence-logo.png" /></div>
                  <div class="gseo-field"><label>URL WhatsAds</label><input type="url" name="genuis_seo_whatsads_url" value="<?php echo esc_attr($whatsads_url); ?>" class="gseo-input" /></div>
                  <div class="gseo-field"><label>URL Geniis IA</label><input type="url" name="genuis_seo_geniis_url" value="<?php echo esc_attr($geniis_url); ?>" class="gseo-input" /></div>
                </div>
                <div class="gseo-settings-grid" style="margin-top:12px;">
                  <div class="gseo-field"><label>Réseaux sociaux Schema sameAs (1 URL par ligne)</label><textarea name="genuis_seo_org_sameas" rows="3" class="gseo-textarea" placeholder="https://www.linkedin.com/company/...&#10;https://www.instagram.com/..."><?php echo esc_textarea(get_option('genuis_seo_org_sameas', '')); ?></textarea></div>
                  <div class="gseo-field"><label>robots.txt personnalisé</label><textarea name="genuis_seo_robots_txt" rows="3" class="gseo-textarea" placeholder="Laisser vide pour conserver le robots.txt automatique"><?php echo esc_textarea(get_option('genuis_seo_robots_txt', '')); ?></textarea></div>
                  <div class="gseo-field"><label>/llms.txt personnalisé</label><textarea name="genuis_seo_llms_custom" rows="3" class="gseo-textarea" placeholder="Laisser vide pour génération automatique"><?php echo esc_textarea(get_option('genuis_seo_llms_custom', '')); ?></textarea></div>
                  <div class="gseo-field"><label>Bots autorisés supplémentaires (1 par ligne)</label><textarea name="genuis_seo_custom_good_bots" rows="2" class="gseo-textarea" placeholder="amazonbot&#10;youbot"><?php echo esc_textarea(get_option('genuis_seo_custom_good_bots', '')); ?></textarea></div>
                  <div class="gseo-field"><label>Scrapers à bloquer en plus (1 par ligne)</label><textarea name="genuis_seo_custom_bad_bots" rows="2" class="gseo-textarea" placeholder="barkrowler&#10;seokicks"><?php echo esc_textarea(get_option('genuis_seo_custom_bad_bots', '')); ?></textarea></div>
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

            <div class="gseo-card">
              <h3>Google Indexing API (Service Account JSON) &amp; Ping Immédiat</h3>
              <p>Indexez vos URLs en quelques minutes sur Google. Déposez la clé privée de votre compte de service Google Cloud activé pour l'API Google Search Console / Indexing.</p>
              <form method="post" action="options.php" style="margin-bottom:14px;">
                <?php settings_fields('genuis_seo_group'); ?>
                <div class="gseo-field">
                  <label>Clé Service Account JSON</label>
                  <textarea name="genuis_seo_google_indexing_key" rows="3" class="gseo-textarea" placeholder='{"type":"service_account","project_id":"...","private_key_id":"...","private_key":"-----BEGIN PRIVATE KEY...","client_email":"...@...iam.gserviceaccount.com"}'><?php echo esc_textarea(get_option('genuis_seo_google_indexing_key', '')); ?></textarea>
                </div>
                <div style="margin-top:8px;">
                  <button type="submit" class="gseo-btn">Enregistrer la clé Google Indexing</button>
                </div>
              </form>
              <form method="post" style="display:flex;gap:8px;align-items:flex-end;flex-wrap:wrap;background:#f8fafc;padding:12px;border-radius:10px;border:1px solid #e2e8f0;">
                <?php wp_nonce_field('gs_admin_actions'); ?>
                <input type="hidden" name="gs_tab" value="settings" />
                <div class="gseo-field" style="flex:2;min-width:240px;margin:0;">
                  <label style="font-size:12px;">URL à soumettre directement à Google</label>
                  <input type="url" name="gs_google_url" value="<?php echo esc_attr(home_url('/')); ?>" class="gseo-input" required />
                </div>
                <div class="gseo-field" style="flex:1;min-width:140px;margin:0;">
                  <label style="font-size:12px;">Action</label>
                  <select name="gs_google_action" class="gseo-select">
                    <option value="URL_UPDATED">Mise à jour (URL_UPDATED)</option>
                    <option value="URL_DELETED">Suppression (URL_DELETED)</option>
                  </select>
                </div>
                <button type="submit" name="gs_ping_google_indexing" value="1" class="gseo-btn gseo-btn-primary">Ping Google Indexing</button>
              </form>
            </div>

            <?php if ($can_admin): ?>
              <div class="gseo-card">
                <h3>Export / Import des Réglages SEO (.JSON)</h3>
                <p>Transférez toute votre configuration SEO entre sites sans exposer les secrets HMAC.</p>
                <div class="gseo-form-row" style="margin-bottom:10px;">
                  <a class="gseo-btn" href="<?php echo esc_url(wp_nonce_url(admin_url('admin-post.php?action=genuis_export_settings'), 'gs_admin_actions')); ?>">Exporter les réglages (.JSON)</a>
                </div>
                <form method="post">
                  <?php wp_nonce_field('gs_admin_actions'); ?>
                  <input type="hidden" name="gs_tab" value="settings" />
                  <textarea name="gs_settings_json_text" rows="3" class="gseo-textarea" placeholder="Collez ici le contenu JSON exporté depuis Genuis SEO..."></textarea>
                  <button type="submit" name="gs_import_settings_json" value="1" class="gseo-btn gseo-btn-primary" style="margin-top:8px;">Importer les réglages JSON</button>
                </form>
              </div>
              <form method="post" class="gseo-card">
                <?php wp_nonce_field('gs_admin_actions'); ?>
                <h3>Contrôle d’accès par Rôle WordPress</h3>
                <p>Attribuez les permissions Genuis SEO par rôle utilisateur (l’Administrateur conserve toujours tous les droits).</p>
                <div class="gseo-table-wrap">
                  <table class="gseo-table">
                    <thead><tr><th>Rôle</th><?php foreach (Genuis_SEO_Multilingual_Roles::get_seo_caps() as $ck => $cl): ?><th><?php echo esc_html($cl); ?></th><?php endforeach; ?></tr></thead>
                    <tbody>
                    <?php
                      global $wp_roles;
                      if ($wp_roles):
                        foreach ($wp_roles->roles as $rk => $rdata):
                          if ($rk === 'administrator') continue;
                          $role_obj = get_role($rk);
                    ?>
                      <tr>
                        <td><strong><?php echo esc_html(translate_user_role($rdata['name'])); ?></strong> (<code><?php echo esc_html($rk); ?></code>)</td>
                        <?php foreach (array_keys(Genuis_SEO_Multilingual_Roles::get_seo_caps()) as $ck): ?>
                          <td><input type="checkbox" name="gs_role_caps[<?php echo esc_attr($rk); ?>][<?php echo esc_attr($ck); ?>]" value="1" <?php checked($role_obj && $role_obj->has_cap($ck)); ?> /></td>
                        <?php endforeach; ?>
                      </tr>
                    <?php endforeach; endif; ?>
                    </tbody>
                  </table>
                </div>
                <div style="margin-top:12px;"><button type="submit" name="gs_save_role_caps" value="1" class="gseo-btn gseo-btn-primary">Enregistrer les permissions</button></div>
              </form>
            <?php endif; ?>

            <?php if ($has_secret && $can_settings): ?>
              <form method="post" class="gseo-card" style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:10px;">
                <?php wp_nonce_field('gs_admin_actions'); ?>
                <input type="hidden" name="gs_tab" value="settings" />
                <span style="font-size:13px;color:#475569;">Révoquer immédiatement la clé Bridge V1 HMAC enregistrée sur ce site.</span>
                <button type="submit" name="gs_revoke_hmac" value="1" class="gseo-btn gseo-btn-danger">Révoquer le secret HMAC</button>
              </form>
            <?php endif; ?>
          </div>
          <?php endif; ?>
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
      async function loadWpAnalytics() {
        var refreshBtn = document.getElementById('gs-analytics-refresh');
        var rangeSel = document.getElementById('gs-analytics-range');
        var tbody = document.getElementById('gs-analytics-kw-tbody');
        if (!tbody) return;
        if (refreshBtn) refreshBtn.disabled = true;
        tbody.innerHTML = '<tr><td colspan="5" style="text-align:center;padding:16px;color:#64748b;">Chargement des données réelles HMAC Search Console &amp; traceur...</td></tr>';
        try {
          var fd = new FormData();
          fd.append('action', 'genuis_fetch_wp_analytics');
          fd.append('nonce', '<?php echo esc_js($audit_nonce); ?>');
          fd.append('range', rangeSel ? rangeSel.value : '28d');
          var r = await fetch(ajaxurl, { method: 'POST', body: fd });
          var j = await r.json();
          if (!j.success) {
            tbody.innerHTML = '<tr><td colspan="5" style="text-align:center;padding:16px;color:#dc2626;">Impossible de charger les analytics (' + esc(j.data || 'Erreur') + '). Vérifiez votre connexion Bridge V1 HMAC.</td></tr>';
            return;
          }
          var d = j.data;
          var ro = d.rollups || {};
          document.getElementById('gsa-clicks').textContent = Number(ro.totalClicks || 0).toLocaleString();
          document.getElementById('gsa-impressions').textContent = Number(ro.totalImpressions || 0).toLocaleString();
          document.getElementById('gsa-ctr').textContent = (ro.avgCtr != null ? ro.avgCtr : '0') + '%';
          document.getElementById('gsa-pos').textContent = ro.avgPosition != null ? ro.avgPosition : '--';
          document.getElementById('gsa-kws').textContent = Number(ro.trackedKeywordsCount || 0).toLocaleString();

          var kws = d.keywords || [];
          if (!kws.length) {
            tbody.innerHTML = '<tr><td colspan="5" style="text-align:center;padding:16px;color:#64748b;">Aucun mot-clé suivi trouvé pour ce site.</td></tr>';
          } else {
            tbody.innerHTML = kws.map(function(k){
              var diff = k.diff || 0;
              var diffHtml = diff > 0 ? '<span style="color:#059669;font-weight:600;">▲ +' + esc(diff) + '</span>' : (diff < 0 ? '<span style="color:#dc2626;font-weight:600;">▼ ' + esc(diff) + '</span>' : '<span style="color:#64748b;">—</span>');
              return '<tr><td><strong>' + esc(k.keyword) + '</strong>' + (k.targetUrl ? '<br><small style="color:#64748b;">' + esc(k.targetUrl) + '</small>' : '') + '</td><td>' + esc(k.position != null ? k.position : '--') + '</td><td>' + diffHtml + '</td><td>' + Number(k.clicks || 0).toLocaleString() + '</td><td>' + Number(k.impressions || 0).toLocaleString() + '</td></tr>';
            }).join('');
          }
        } catch (err) {
          tbody.innerHTML = '<tr><td colspan="5" style="text-align:center;padding:16px;color:#dc2626;">Erreur réseau lors du chargement des analytics.</td></tr>';
        } finally {
          if (refreshBtn) refreshBtn.disabled = false;
        }
      }
      document.getElementById('gs-analytics-refresh')?.addEventListener('click', loadWpAnalytics);
      document.getElementById('gs-analytics-range')?.addEventListener('change', loadWpAnalytics);
      if (document.getElementById('gs-pane-overview')?.classList.contains('active')) {
        loadWpAnalytics();
      }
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

if (defined('WP_CLI') && WP_CLI) {
  WP_CLI::add_command('genuis-seo', 'Genuis_SEO_CLI_Command');
  class Genuis_SEO_CLI_Command {
    public function status() {
      WP_CLI::log('Genuis SEO Connector v' . GENUIS_SEO_VERSION . ' (DB ' . GENUIS_SEO_DB_VERSION . ')');
      WP_CLI::log('Home URL: ' . home_url('/'));
      WP_CLI::log('SaaS URL: ' . (Genuis_SEO_Config::get_saas_url() ?: 'non configuré'));
      WP_CLI::log('Site Key: ' . (Genuis_SEO_Config::get_site_key() ?: 'non configurée'));
      WP_CLI::log('Tables SQL prêtes: ' . (Genuis_SEO_DB_Schema::tables_ready() ? 'OUI' : 'NON'));
    }
    public function domain_sync() {
      delete_option('genuis_seo_https_normalized');
      Genuis_SEO_Config::maybe_handle_domain_change();
      flush_rewrite_rules(false);
      WP_CLI::success('Synchronisation de domaine et réécritures terminées pour ' . home_url('/'));
    }
    public function flush_sitemaps() {
      Genuis_SEO_Sitemap_Llms::flush_sitemap_caches();
      flush_rewrite_rules(false);
      WP_CLI::success('Caches Sitemap & règles de réécriture actualisés.');
    }
    public function migrate() {
      Genuis_SEO_Migration_Helper::snapshot_before_migration();
      $redirs = 0;
      $metas = Genuis_SEO_Migration_Helper::import_meta_non_destructive($redirs);
      WP_CLI::success($metas . ' fiches SEO et ' . $redirs . ' redirections importées.');
    }
    public function export_settings() {
      WP_CLI::line(wp_json_encode([
        'pluginVersion' => GENUIS_SEO_VERSION,
        'homeUrl' => home_url('/'),
        'saasUrl' => Genuis_SEO_Config::get_saas_url(),
      ], JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES));
    }
  }
}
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
  root.file(
    'includes/cookie-banner.php',
    `<?php
if (!defined('ABSPATH')) exit;

class Genuis_SEO_Cookie_Banner {
  public static function init() {
    add_action('wp_head', [__CLASS__, 'render_consent_defaults'], 1);
    add_action('wp_footer', [__CLASS__, 'render_banner'], 95);
    add_filter('script_loader_tag', [__CLASS__, 'filter_script_tag'], 20, 3);
    add_filter('embed_oembed_html', [__CLASS__, 'filter_oembed_html'], 20, 3);
    add_action('rest_api_init', [__CLASS__, 'register_rest_routes']);
    add_action('wp_ajax_genuis_record_consent', [__CLASS__, 'ajax_record_consent']);
    add_action('wp_ajax_nopriv_genuis_record_consent', [__CLASS__, 'ajax_record_consent']);
    add_shortcode('genuis_cookie_settings', [__CLASS__, 'shortcode_cookie_settings']);
    add_filter('wp_consent_api_registered_statistics', '__return_true');
    add_filter('wp_consent_api_registered_marketing', '__return_true');
  }

  public static function register_rest_routes() {
    register_rest_route('genuis-seo/v1', '/consent-proof', [
      'methods' => 'POST',
      'callback' => [__CLASS__, 'rest_record_consent'],
      'permission_callback' => '__return_true',
    ]);
  }

  public static function rest_record_consent($request) {
    $params = $request instanceof WP_REST_Request ? ($request->get_json_params() ?: $request->get_body_params()) : [];
    $status = sanitize_text_field($params['status'] ?? 'declined');
    if (!in_array($status, ['accepted', 'declined', 'custom'], true)) {
      $status = 'declined';
    }
    $analytics = !empty($params['analytics']) ? 1 : 0;
    $marketing = !empty($params['marketing']) ? 1 : 0;
    $cid = sanitize_text_field($params['consent_id'] ?? '');
    if ($cid === '') {
      $ip = isset($_SERVER['REMOTE_ADDR']) && is_string($_SERVER['REMOTE_ADDR']) ? $_SERVER['REMOTE_ADDR'] : '';
      $cid = 'gc_' . substr(hash('sha256', wp_salt('auth') . '|' . $ip . '|' . gmdate('Y-m-d')), 0, 28);
    }
    $cid = substr($cid, 0, 64);
    if (class_exists('Genuis_SEO_DB_Schema') && Genuis_SEO_DB_Schema::table_exists('genuis_consent_log')) {
      global $wpdb;
      $wpdb->insert("{$wpdb->prefix}genuis_consent_log", [
        'consent_id' => $cid,
        'status' => $status,
        'analytics' => $analytics,
        'marketing' => $marketing,
        'recorded_at' => gmdate('Y-m-d H:i:s'),
      ]);
    }
    return new WP_REST_Response(['recorded' => true, 'consent_id' => $cid], 200);
  }

  public static function shortcode_cookie_settings($atts = []) {
    $a = shortcode_atts(['label' => __('Gérer mes cookies', 'genuis-seo')], $atts);
    return '<button type="button" class="gseo-open-cookie-settings" style="background:none;border:none;padding:0;color:inherit;font:inherit;text-decoration:underline;cursor:pointer;">' . esc_html($a['label']) . '</button>';
  }

  private static function should_auto_block() {
    return !is_admin()
      && get_option('genuis_seo_cookie_banner_enabled', '0') === '1'
      && get_option('genuis_seo_cookie_auto_block', '1') === '1';
  }

  public static function filter_script_tag($tag, $handle, $src) {
    if (!self::should_auto_block() || !is_string($tag)) return $tag;
    $h = strtolower((string) $handle);
    if (strpos($h, 'genuis') !== false) return $tag;
    $src_str = is_string($src) ? strtolower($src) : '';
    $tag_str = strtolower($tag);
    $cat = '';
    foreach (['googletagmanager.com', 'google-analytics.com', 'matomo', 'piwik', 'clarity.ms', 'static.hotjar.com', 'plausible.io'] as $p) {
      if (($src_str !== '' && strpos($src_str, $p) !== false) || ($src_str === '' && (strpos($tag_str, $p) !== false || strpos($tag_str, 'gtag(') !== false))) {
        $cat = 'analytics'; break;
      }
    }
    if ($cat === '') {
      foreach (['connect.facebook.net', 'doubleclick.net', 'googlesyndication.com', 'googleadservices.com', 'analytics.tiktok.com', 'snap.licdn.com', 'ads-twitter.com'] as $p) {
        if (($src_str !== '' && strpos($src_str, $p) !== false) || ($src_str === '' && (strpos($tag_str, $p) !== false || strpos($tag_str, 'fbq(') !== false))) {
          $cat = 'marketing'; break;
        }
      }
    }
    if ($cat === '' || strpos($tag, 'data-gseo-consent') !== false) return $tag;
    if (preg_match('/\\btype\\s*=\\s*([\\"\\\'])[^\\"\\\']*\\1/i', $tag)) {
      $tag = preg_replace('/\\btype\\s*=\\s*([\\"\\\'])[^\\"\\\']*\\1/i', 'type="text/plain" data-gseo-consent="' . esc_attr($cat) . '"', $tag, 1);
    } else {
      $tag = preg_replace('/<script\\b/i', '<script type="text/plain" data-gseo-consent="' . esc_attr($cat) . '"', $tag, 1);
    }
    return $tag;
  }

  public static function filter_oembed_html($html, $url, $attr) {
    if (!self::should_auto_block() || !is_string($html) || stripos($html, '<iframe') === false) return $html;
    if (strpos($html, 'data-gseo-consent') !== false) return $html;
    $lower = strtolower((string) $url . ' ' . $html);
    $matched = false;
    foreach (['youtube.com', 'youtu.be', 'youtube-nocookie.com', 'vimeo.com', 'google.com/maps', 'maps.google.', 'tiktok.com', 'instagram.com'] as $host) {
      if (strpos($lower, $host) !== false) { $matched = true; break; }
    }
    if (!$matched) return $html;
    $blocked = preg_replace('/\\bsrc\\s*=\\s*([\\"\\\'])([^\\"\\\']+)\\1/i', 'src="about:blank" data-gseo-src="$2" data-gseo-consent="marketing"', $html, 1);
    if (!$blocked || $blocked === $html) return $html;
    $overlay = '<div class="gseo-embed-gate" style="margin-top:8px;padding:12px 14px;border-radius:10px;border:1px solid rgba(148,163,184,0.35);background:rgba(15,23,42,0.9);color:#f8fafc;font-size:12.5px;display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;">'
      . '<span>' . esc_html__('Contenu externe bloqué conformément à vos préférences cookies (YouTube/Vimeo/Maps).', 'genuis-seo') . '</span>'
      . '<button type="button" class="gseo-embed-allow-btn" style="padding:7px 12px;border-radius:8px;border:1px solid #0d9488;background:#0d9488;color:#fff;font-weight:600;font-size:12px;cursor:pointer;">' . esc_html__('Autoriser et afficher', 'genuis-seo') . '</button>'
      . '</div>';
    return '<div class="gseo-embed-wrap">' . $blocked . $overlay . '</div>';
  }

  public static function ajax_record_consent() {
    check_ajax_referer('gseo_consent_nonce');
    $status = sanitize_text_field(class_exists('Genuis_SEO_Config') ? Genuis_SEO_Config::post_str('status', 'declined') : 'declined');
    if (!in_array($status, ['accepted', 'declined', 'custom'], true)) {
      $status = 'declined';
    }
    $analytics = (class_exists('Genuis_SEO_Config') && Genuis_SEO_Config::post_str('analytics', '0') === '1') ? 1 : 0;
    $marketing = (class_exists('Genuis_SEO_Config') && Genuis_SEO_Config::post_str('marketing', '0') === '1') ? 1 : 0;
    $cid = sanitize_text_field(class_exists('Genuis_SEO_Config') ? Genuis_SEO_Config::post_str('consent_id', '') : '');
    if ($cid === '') {
      $ip = isset($_SERVER['REMOTE_ADDR']) && is_string($_SERVER['REMOTE_ADDR']) ? $_SERVER['REMOTE_ADDR'] : '';
      $cid = 'gc_' . substr(hash('sha256', wp_salt('auth') . '|' . $ip . '|' . gmdate('Y-m-d')), 0, 28);
    }
    $cid = substr($cid, 0, 64);
    if (class_exists('Genuis_SEO_DB_Schema') && Genuis_SEO_DB_Schema::table_exists('genuis_consent_log')) {
      global $wpdb;
      $wpdb->insert("{$wpdb->prefix}genuis_consent_log", [
        'consent_id' => $cid,
        'status' => $status,
        'analytics' => $analytics,
        'marketing' => $marketing,
        'recorded_at' => gmdate('Y-m-d H:i:s'),
      ]);
    }
    wp_send_json_success(['recorded' => true, 'consent_id' => $cid]);
  }

  public static function render_consent_defaults() {
    if (is_admin() || get_option('genuis_seo_cookie_banner_enabled', '0') !== '1') return;
    ?>
    <script>
      window.dataLayer = window.dataLayer || [];
      function gtag(){ window.dataLayer.push(arguments); }
      (function(){
        var def = { analytics_storage: 'denied', ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied', wait_for_update: 500 };
        try {
          var raw = localStorage.getItem('genuis_cookie_consent');
          if (raw === 'accepted') {
            def.analytics_storage = 'granted';
            def.ad_storage = 'granted';
            def.ad_user_data = 'granted';
            def.ad_personalization = 'granted';
          } else if (raw && raw !== 'declined') {
            var p = JSON.parse(raw);
            if (p && p.analytics) def.analytics_storage = 'granted';
            if (p && p.marketing) {
              def.ad_storage = 'granted';
              def.ad_user_data = 'granted';
              def.ad_personalization = 'granted';
            }
          }
        } catch(e) {}
        gtag('consent', 'default', def);
      })();
    </script>
    <?php
  }

  public static function render_banner() {
    if (is_admin() || get_option('genuis_seo_cookie_banner_enabled', '0') !== '1') return;
    $policy_raw = get_option('genuis_seo_cookie_policy_url', '/politique-de-confidentialite/');
    $policy_url = esc_url(class_exists('Genuis_SEO_Config') ? Genuis_SEO_Config::resolve_local_url($policy_raw) : home_url('/politique-de-confidentialite/'));
    $site_name = esc_html(get_bloginfo('name') ?: 'Ce site');
    $btn_pos = get_option('genuis_seo_cookie_btn_pos', 'left');
    $reopen_pos = ($btn_pos === 'right') ? 'right:16px;left:auto;' : 'left:16px;';
    $consent_ajax_cfg = wp_json_encode([
      'ajaxUrl' => admin_url('admin-ajax.php'),
      'restUrl' => rest_url('genuis-seo/v1/consent-proof'),
      'nonce' => wp_create_nonce('gseo_consent_nonce'),
    ]);
    ?>
    <?php if ($btn_pos !== 'hidden'): ?>
      <button type="button" id="gseo-cb-reopen" aria-label="<?php esc_attr_e('Gérer mes cookies', 'genuis-seo'); ?>" style="display:none;position:fixed;<?php echo $reopen_pos; ?>bottom:16px;z-index:99998;padding:7px 12px;border-radius:999px;border:1px solid rgba(148,163,184,0.45);background:rgba(15,23,42,0.92);color:#e2e8f0;font-family:system-ui,-apple-system,sans-serif;font-size:11.5px;font-weight:600;cursor:pointer;box-shadow:0 8px 20px rgba(2,6,23,0.28);">Cookies</button>
    <?php endif; ?>
    <div id="gseo-cookie-banner" role="dialog" aria-live="polite" aria-label="Préférences de confidentialité" style="display:none;position:fixed;left:16px;right:16px;bottom:16px;z-index:99999;max-width:720px;margin:0 auto;background:#0f172a;color:#f8fafc;border:1px solid rgba(148,163,184,0.28);border-radius:14px;padding:16px 18px;box-shadow:0 18px 40px rgba(2,6,23,0.45);font-family:system-ui,-apple-system,sans-serif;font-size:13px;line-height:1.45;">
      <div style="display:flex;flex-wrap:wrap;gap:12px;align-items:center;justify-content:space-between;">
        <div style="flex:1;min-width:240px;">
          <strong style="display:block;margin-bottom:4px;font-size:14px;">Confidentialité &amp; Cookies</strong>
          <span><?php echo $site_name; ?> respecte votre vie privée. Choisissez vos préférences — aucun script non essentiel n’est chargé sans votre accord. <a href="<?php echo $policy_url; ?>" style="color:#5eead4;text-decoration:underline;">Politique de confidentialité</a></span>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;flex-shrink:0;">
          <button type="button" id="gseo-cb-customize" style="padding:9px 12px;border-radius:9px;border:1px solid rgba(148,163,184,0.4);background:rgba(255,255,255,0.06);color:#e2e8f0;font-weight:600;font-size:12px;cursor:pointer;">Personnaliser</button>
          <button type="button" id="gseo-cb-decline" style="padding:9px 14px;border-radius:9px;border:1px solid rgba(248,250,252,0.35);background:transparent;color:#f8fafc;font-weight:600;font-size:12px;cursor:pointer;">Tout refuser</button>
          <button type="button" id="gseo-cb-accept" style="padding:9px 14px;border-radius:9px;border:1px solid #0d9488;background:#0d9488;color:#ffffff;font-weight:600;font-size:12px;cursor:pointer;">Tout accepter</button>
        </div>
      </div>
      <div id="gseo-cb-prefs" style="display:none;margin-top:12px;padding-top:12px;border-top:1px solid rgba(148,163,184,0.22);gap:10px;flex-direction:column;">
        <label style="display:flex;align-items:center;gap:8px;font-size:12.5px;color:#cbd5e1;"><input type="checkbox" checked disabled /> <strong>Essentiels</strong> — Sécurité et fonctionnement du site (toujours actifs)</label>
        <label style="display:flex;align-items:center;gap:8px;font-size:12.5px;color:#f8fafc;cursor:pointer;"><input type="checkbox" id="gseo-cb-analytics" /> <strong>Mesure d’audience</strong> — Statistiques anonymisées de fréquentation</label>
        <label style="display:flex;align-items:center;gap:8px;font-size:12.5px;color:#f8fafc;cursor:pointer;"><input type="checkbox" id="gseo-cb-marketing" /> <strong>Marketing</strong> — Pixels publicitaires et suivi de conversions</label>
        <div style="display:flex;justify-content:flex-end;">
          <button type="button" id="gseo-cb-save" style="padding:8px 14px;border-radius:8px;border:1px solid #0d9488;background:#0d9488;color:#fff;font-weight:600;font-size:12px;cursor:pointer;">Enregistrer mes choix</button>
        </div>
      </div>
    </div>
    <script>
    (function(){
      var key = 'genuis_cookie_consent';
      var idKey = 'genuis_cookie_consent_id';
      var ajaxCfg = <?php echo $consent_ajax_cfg; ?>;
      var el = document.getElementById('gseo-cookie-banner');
      var reopen = document.getElementById('gseo-cb-reopen');
      var prefsBox = document.getElementById('gseo-cb-prefs');
      if (!el) return;
      function getConsentId() {
        try {
          var existingId = localStorage.getItem(idKey);
          if (existingId) return existingId;
          var gen = 'gc_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 10);
          localStorage.setItem(idKey, gen);
          return gen;
        } catch(e) { return 'gc_anon'; }
      }
      function updateGoogleConsentMode(prefs) {
        try {
          window.dataLayer = window.dataLayer || [];
          function gtag(){ window.dataLayer.push(arguments); }
          gtag('consent', 'update', {
            analytics_storage: prefs.analytics ? 'granted' : 'denied',
            ad_storage: prefs.marketing ? 'granted' : 'denied',
            ad_user_data: prefs.marketing ? 'granted' : 'denied',
            ad_personalization: prefs.marketing ? 'granted' : 'denied'
          });
          if (typeof window.wp_set_consent === 'function') {
            window.wp_set_consent('statistics', prefs.analytics ? 'allow' : 'deny');
            window.wp_set_consent('marketing', prefs.marketing ? 'allow' : 'deny');
          }
        } catch(e) {}
      }
      function clearCookie(name) {
        var host = window.location.hostname;
        var parts = host.split('.');
        var domains = ['', host];
        if (parts.length >= 2) domains.push('.' + parts.slice(-2).join('.'));
        domains.forEach(function(d){
          document.cookie = name + '=;expires=Thu, 01 Jan 1970 00:00:00 GMT;path=/' + (d ? ';domain=' + d : '');
        });
      }
      function enforceRevocation(prefs) {
        if (!prefs.analytics) {
          ['_ga', '_gid', '_gat'].forEach(clearCookie);
          document.cookie.split(';').forEach(function(c){
            var cname = c.split('=')[0].trim();
            if (cname.indexOf('_ga_') === 0) clearCookie(cname);
          });
        }
        if (!prefs.marketing) {
          ['_fbp', '_fbc', '_ttclid', '_gcl_au'].forEach(clearCookie);
        }
      }
      function activateAllowedScripts(prefs) {
        document.querySelectorAll('script[type="text/plain"][data-gseo-consent]').forEach(function(oldScript){
          var cat = oldScript.getAttribute('data-gseo-consent');
          if ((cat === 'analytics' && prefs.analytics) || (cat === 'marketing' && prefs.marketing)) {
            var s = document.createElement('script');
            s.async = false;
            Array.from(oldScript.attributes).forEach(function(attr){
              if (attr.name === 'type' || attr.name === 'data-gseo-consent') return;
              s.setAttribute(attr.name, attr.value);
            });
            s.text = oldScript.textContent || '';
            oldScript.parentNode.replaceChild(s, oldScript);
          }
        });
        if (prefs.marketing) {
          document.querySelectorAll('iframe[data-gseo-src]').forEach(function(ifr){
            var src = ifr.getAttribute('data-gseo-src');
            if (src) {
              ifr.setAttribute('src', src);
              ifr.removeAttribute('data-gseo-src');
            }
            var gate = ifr.parentNode && ifr.parentNode.querySelector ? ifr.parentNode.querySelector('.gseo-embed-gate') : null;
            if (gate) gate.remove();
          });
        }
      }
      function readSaved() {
        try {
          var raw = localStorage.getItem(key);
          if (!raw) return null;
          if (raw === 'accepted') return { status: 'accepted', analytics: true, marketing: true };
          if (raw === 'declined') return { status: 'declined', analytics: false, marketing: false };
          return JSON.parse(raw);
        } catch(e) { return null; }
      }
      function openPrefsModal() {
        var cur = readSaved() || { analytics: false, marketing: false };
        var aBox = document.getElementById('gseo-cb-analytics');
        var mBox = document.getElementById('gseo-cb-marketing');
        if (aBox) aBox.checked = !!cur.analytics;
        if (mBox) mBox.checked = !!cur.marketing;
        if (prefsBox) prefsBox.style.display = 'flex';
        if (reopen) reopen.style.display = 'none';
        el.style.display = 'block';
      }
      function logConsentProof(prefs) {
        if (!ajaxCfg || !window.fetch) return;
        try {
          var payload = {
            consent_id: getConsentId(),
            status: prefs.status,
            analytics: prefs.analytics ? 1 : 0,
            marketing: prefs.marketing ? 1 : 0
          };
          if (ajaxCfg.restUrl) {
            fetch(ajaxCfg.restUrl, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify(payload),
              keepalive: true
            }).catch(function(){});
            return;
          }
          if (ajaxCfg.ajaxUrl) {
            var fd = new FormData();
            fd.append('action', 'genuis_record_consent');
            fd.append('_ajax_nonce', ajaxCfg.nonce || '');
            fd.append('consent_id', payload.consent_id);
            fd.append('status', payload.status);
            fd.append('analytics', payload.analytics ? '1' : '0');
            fd.append('marketing', payload.marketing ? '1' : '0');
            fetch(ajaxCfg.ajaxUrl, { method: 'POST', credentials: 'same-origin', body: fd, keepalive: true }).catch(function(){});
          }
        } catch(e) {}
      }
      function saveChoice(status, analytics, marketing) {
        var prefs = { status: status, analytics: !!analytics, marketing: !!marketing, updatedAt: new Date().toISOString() };
        try { localStorage.setItem(key, JSON.stringify(prefs)); } catch(e) {}
        try {
          var sec = window.location.protocol === 'https:' ? ';Secure' : '';
          document.cookie = 'gseo_consent=' + encodeURIComponent(status) + ';path=/;max-age=15552000;SameSite=Lax' + sec;
        } catch(e) {}
        el.style.display = 'none';
        if (reopen) reopen.style.display = 'inline-block';
        updateGoogleConsentMode(prefs);
        enforceRevocation(prefs);
        activateAllowedScripts(prefs);
        logConsentProof(prefs);
        try { window.dispatchEvent(new CustomEvent('genuis:consent', { detail: prefs })); } catch(e) {}
      }
      var existing = readSaved();
      if (existing && (existing.status === 'accepted' || existing.status === 'declined' || existing.status === 'custom')) {
        updateGoogleConsentMode(existing);
        enforceRevocation(existing);
        activateAllowedScripts(existing);
        if (reopen) reopen.style.display = 'inline-block';
      } else {
        el.style.display = 'block';
      }
      if (reopen) {
        reopen.addEventListener('click', openPrefsModal);
      }
      document.addEventListener('click', function(ev){
        var trig = ev.target && ev.target.closest ? ev.target.closest('.gseo-open-cookie-settings, a[href="#gseo-cookies"]') : null;
        if (trig) {
          ev.preventDefault();
          openPrefsModal();
          return;
        }
        var allowEmbed = ev.target && ev.target.closest ? ev.target.closest('.gseo-embed-allow-btn') : null;
        if (allowEmbed) {
          ev.preventDefault();
          var cur = readSaved() || { analytics: false, marketing: false };
          saveChoice(cur.analytics ? 'accepted' : 'custom', !!cur.analytics, true);
        }
      });
      document.getElementById('gseo-cb-customize')?.addEventListener('click', function(){
        if (prefsBox) prefsBox.style.display = prefsBox.style.display === 'flex' ? 'none' : 'flex';
      });
      document.getElementById('gseo-cb-accept')?.addEventListener('click', function(){ saveChoice('accepted', true, true); });
      document.getElementById('gseo-cb-decline')?.addEventListener('click', function(){ saveChoice('declined', false, false); });
      document.getElementById('gseo-cb-save')?.addEventListener('click', function(){
        var a = !!document.getElementById('gseo-cb-analytics')?.checked;
        var m = !!document.getElementById('gseo-cb-marketing')?.checked;
        saveChoice('custom', a, m);
      });
    })();
    </script>
    <?php
  }
}
Genuis_SEO_Cookie_Banner::init();
`
  );

  root.file(
    'includes/auto-updater.php',
    `<?php
if (!defined('ABSPATH')) exit;

class Genuis_SEO_Auto_Updater {
  private static $slug = 'genuis-seo-connector';
  private static $plugin_basename = 'genuis-seo-connector/genuis-seo-connector.php';
  private static $cache_key = 'genuis_seo_update_manifest';

  public static function init() {
    add_filter('pre_set_site_transient_update_plugins', [__CLASS__, 'check_for_update']);
    add_filter('plugins_api', [__CLASS__, 'plugin_info'], 20, 3);
    add_filter('upgrader_pre_download', [__CLASS__, 'verify_download_checksum'], 10, 4);
  }

  private static function is_safe_remote_url($url, $require_https = true) {
    $clean = esc_url_raw((string) $url, $require_https ? ['https'] : ['http', 'https']);
    if (!$clean) return false;
    $host = strtolower((string) wp_parse_url($clean, PHP_URL_HOST));
    if (!$host || $host === 'localhost' || filter_var($host, FILTER_VALIDATE_IP)) return false;
    foreach (['ais-dev-', 'ais-pre-', '.local', '.test', '.staging'] as $blocked) {
      if (strpos($host, $blocked) !== false) return false;
    }
    return $clean;
  }

  public static function fetch_manifest($force = false) {
    if (!$force) {
      $cached = get_transient(self::$cache_key);
      if (is_array($cached)) return $cached;
    }
    $candidates = class_exists('Genuis_SEO_Config') ? Genuis_SEO_Config::get_candidate_saas_urls() : [];
    if (empty($candidates)) return null;
    foreach ($candidates as $saas_url) {
      $manifest_url = self::with_site_key(rtrim($saas_url, '/') . '/api/public/wordpress-update-manifest');
      $res = wp_remote_get($manifest_url, ['timeout' => 8]);
      if (is_wp_error($res) || intval(wp_remote_retrieve_response_code($res)) !== 200) continue;
      $data = json_decode(wp_remote_retrieve_body($res), true);
      if (!is_array($data) || empty($data['version']) || empty($data['download_url'])) continue;

      if (!empty($data['canonicalSaasUrl'])) {
        $canon = self::is_safe_remote_url($data['canonicalSaasUrl'], true);
        if ($canon) {
          $canon = rtrim($canon, '/');
          if (class_exists('Genuis_SEO_Config')) {
            Genuis_SEO_Config::record_working_saas_url($canon);
          } else {
            update_option('genuis_seo_saas_url', $canon, false);
          }
        }
      } elseif (class_exists('Genuis_SEO_Config')) {
        Genuis_SEO_Config::record_working_saas_url($saas_url);
      }

      set_transient(self::$cache_key, $data, 12 * HOUR_IN_SECONDS);
      return $data;
    }
    return null;
  }

  private static function with_site_key($url) {
    $sk = class_exists('Genuis_SEO_Config') ? Genuis_SEO_Config::get_site_key() : trim((string) get_option('genuis_seo_site_key', ''));
    if ($sk !== '') {
      return add_query_arg('siteKey', rawurlencode($sk), $url);
    }
    return $url;
  }

  public static function verify_download_checksum($reply, $package, $upgrader, $hook_extra = []) {
    if ($reply !== false || empty($package) || !is_string($package)) return $reply;
    $is_target = (!empty($hook_extra['plugin']) && $hook_extra['plugin'] === self::$plugin_basename)
      || (strpos($package, '/api/wordpress/download') !== false);
    if (!$is_target) return $reply;

    $manifest = self::fetch_manifest(true);
    if (!is_array($manifest) || empty($manifest['sha256'])) {
      $cached = get_transient(self::$cache_key);
      if (is_array($cached) && !empty($cached['sha256'])) {
        $manifest = $cached;
      }
    }
    if (!is_array($manifest) || empty($manifest['sha256'])) {
      return new WP_Error('genuis_missing_checksum', 'Empreinte SHA-256 introuvable dans le manifeste Genuis SEO.');
    }
    $expected = strtolower(trim((string) $manifest['sha256']));
    if (strlen($expected) !== 64 || !ctype_xdigit($expected)) {
      return new WP_Error('genuis_invalid_checksum', 'Empreinte SHA-256 invalide dans le manifeste Genuis SEO.');
    }

    if (!function_exists('download_url')) {
      require_once ABSPATH . 'wp-admin/includes/file.php';
    }
    $tmp = download_url($package, 60);
    if (is_wp_error($tmp)) return $tmp;

    $actual = strtolower((string) hash_file('sha256', $tmp));
    if (!hash_equals($expected, $actual)) {
      @unlink($tmp);
      return new WP_Error('genuis_checksum_mismatch', 'Intégrité SHA-256 du paquet Genuis SEO invalide.');
    }
    return $tmp;
  }

  public static function check_for_update($transient) {
    if (empty($transient->checked)) return $transient;
    $manifest = self::fetch_manifest(false);
    if (!$manifest) return $transient;
    $pkg_url = self::is_safe_remote_url($manifest['download_url'], true);
    if (!$pkg_url) return $transient;
    $pkg_url = self::with_site_key($pkg_url);
    if (version_compare($manifest['version'], GENUIS_SEO_VERSION, '>')) {
      $item = new stdClass();
      $item->slug = self::$slug;
      $item->plugin = self::$plugin_basename;
      $item->new_version = sanitize_text_field($manifest['version']);
      $item->url = esc_url_raw($manifest['homepage'] ?? Genuis_SEO_Config::get_saas_url());
      $item->package = $pkg_url;
      $item->requires = sanitize_text_field($manifest['requires'] ?? '5.8');
      $item->tested = sanitize_text_field($manifest['tested'] ?? '6.7');
      $item->requires_php = sanitize_text_field($manifest['requires_php'] ?? '7.4');
      $transient->response[self::$plugin_basename] = $item;
    }
    return $transient;
  }

  public static function plugin_info($result, $action, $args) {
    if ($action !== 'plugin_information' || empty($args->slug) || $args->slug !== self::$slug) return $result;
    $manifest = self::fetch_manifest(false);
    if (!$manifest) return $result;
    $safe_dl = self::is_safe_remote_url($manifest['download_url'] ?? '', true);
    if (!$safe_dl) return $result;
    $safe_dl = self::with_site_key($safe_dl);
    $info = new stdClass();
    $info->name = 'Genuis SEO Connector';
    $info->slug = self::$slug;
    $info->version = sanitize_text_field($manifest['version']);
    $info->author = 'Groupe Genuis Box';
    $info->homepage = esc_url_raw($manifest['homepage'] ?? Genuis_SEO_Config::get_saas_url());
    $info->download_link = $safe_dl;
    $info->requires = sanitize_text_field($manifest['requires'] ?? '5.8');
    $info->tested = sanitize_text_field($manifest['tested'] ?? '6.7');
    $info->requires_php = sanitize_text_field($manifest['requires_php'] ?? '7.4');
    $info->last_updated = sanitize_text_field($manifest['last_updated'] ?? '');
    $clean_sections = [];
    if (is_array($manifest['sections'] ?? null)) {
      foreach ($manifest['sections'] as $sk => $sv) {
        $clean_sections[sanitize_key($sk)] = wp_kses_post((string) $sv);
      }
    }
    $info->sections = !empty($clean_sections) ? $clean_sections : [
      'description' => 'Suite SEO complète niveau Rank Math Pro+ connectée à Genuis SEO.',
    ];
    return $info;
  }
}
Genuis_SEO_Auto_Updater::init();
`
  );

  const proModules = buildRankMathProModules({ safeKey, safeAppUrl, safeWhatsAdsUrl, safeGeniisUrl });
  for (const [relPath, content] of Object.entries(proModules)) {
    root.file(relPath, content);
  }

  root.file(
    'uninstall.php',
    `<?php
if (!defined('WP_UNINSTALL_PLUGIN')) { exit; }

$saas_url = trim((string) get_option('genuis_seo_saas_url', ''));
if ($saas_url === '') {
  $saas_url = '${safeHttpsAppUrl}';
}
$instance_id = get_option('genuis_seo_instance_id', '');
$site_key = trim((string) get_option('genuis_seo_site_key', ''));
if ($site_key === '') {
  $site_key = '${safeKey}';
}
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
      'siteKey' => $site_key,
      'siteDomain' => $host,
      'pluginVersion' => '1.0.0',
      'wpVersion' => get_bloginfo('version'),
      'phpVersion' => PHP_VERSION,
      'source' => 'wp_plugin',
      'actionName' => 'plugin_uninstalled',
    ]),
  ]);
}

function genuis_seo_cleanup_single_site() {
  wp_clear_scheduled_hook('genuis_seo_purge_bots_cron');
  global $wpdb;
  foreach (['genuis_404_log', 'genuis_bot_stats', 'genuis_redirects', 'genuis_snapshots', 'genuis_rate_limits', 'genuis_consent_log'] as $t) {
    $wpdb->query("DROP TABLE IF EXISTS {$wpdb->prefix}{$t}");
  }
  $opt_like = $wpdb->esc_like('genuis_seo_') . '%';
  $tr_like = $wpdb->esc_like('_transient_genuis_') . '%';
  $tr_to_like = $wpdb->esc_like('_transient_timeout_genuis_') . '%';
  $wpdb->query($wpdb->prepare("DELETE FROM {$wpdb->options} WHERE option_name LIKE %s OR option_name LIKE %s OR option_name LIKE %s", $opt_like, $tr_like, $tr_to_like));
  $meta_seo = $wpdb->esc_like('_genuis_seo_') . '%';
  $meta_woo = $wpdb->esc_like('_genuis_woo_') . '%';
  $wpdb->query($wpdb->prepare("DELETE FROM {$wpdb->postmeta} WHERE meta_key LIKE %s OR meta_key LIKE %s", $meta_seo, $meta_woo));
  if (!empty($wpdb->termmeta)) {
    $wpdb->query($wpdb->prepare("DELETE FROM {$wpdb->termmeta} WHERE meta_key LIKE %s", $meta_seo));
  }
  remove_role('genuis_seo_manager');
  global $wp_roles;
  if ($wp_roles) {
    foreach ($wp_roles->role_objects as $role_obj) {
      foreach (['genuis_seo_edit', 'genuis_seo_manage_redirects', 'genuis_seo_manage_settings'] as $cap) {
        if ($role_obj->has_cap($cap)) $role_obj->remove_cap($cap);
      }
    }
  }
}

if (function_exists('is_multisite') && is_multisite() && function_exists('get_sites')) {
  foreach (get_sites(['fields' => 'ids', 'number' => 200]) as $blog_id) {
    switch_to_blog(intval($blog_id));
    genuis_seo_cleanup_single_site();
    restore_current_blog();
  }
} else {
  genuis_seo_cleanup_single_site();
}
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

Suite SEO complète niveau Rank Math Pro+ : Sitemaps XML paginés & /sitemap.xml, plan de site HTML, /llms.txt, robots.txt, Score 0-100 compatible Gutenberg, Anti-Cannibalisation locale, Schema Graph & Breadcrumbs, OpenGraph/Twitter, Redirections Regex/410/451/auto-slug/CSV relatives, IndexNow avec vérification HTTP, Image SEO, WooCommerce Product Schema, Polylang/WPML hreflang, Rôles SEO granulaires, Liens internes/Orphelins/Cassés/Content Decay, Liens suivis [genuis_track_link], Bouclier bots actif (403 + rate-limit), Alertes 404, Noindex staging auto, Bandeau RGPD granulaire avec retrait & Consent Mode v2, Mises à jour auto, Time Machine SQL & Bridge V1 HMAC.
Compatible tous thèmes WordPress, Gutenberg, Classic Editor, Elementor, Divi, Bricks, Oxygen, WPBakery, Beaver Builder et WooCommerce.
`
  );

  root.file(
    'languages/genuis-seo.pot',
    `# Copyright (C) 2026 Groupe Genuis Box
# This file is distributed under the GPLv2 or later.
msgid ""
msgstr ""
"Project-Id-Version: Genuis SEO Connector 1.0.0\\n"
"Report-Msgid-Bugs-To: https://genuis-seo.com\\n"
"POT-Creation-Date: 2026-12-29 00:00:00+0000\\n"
"MIME-Version: 1.0\\n"
"Content-Type: text/plain; charset=UTF-8\\n"
"Content-Transfer-Encoding: 8bit\\n"
"PO-Revision-Date: 2026-MO-DA HO:MI+ZONE\\n"
"Last-Translator: Groupe Genuis Box\\n"
"Language-Team: French\\n"
"X-Domain: genuis-seo\\n"

msgid "Gérer les redirections SEO"
msgstr ""

msgid "Gérer les réglages Genuis SEO"
msgstr ""

msgid "Éditer le score et les métas SEO"
msgstr ""

msgid "Éditer titres/méta & score SEO"
msgstr ""

msgid "Gérer 404 & redirections"
msgstr ""

msgid "Administrer réglages & HMAC"
msgstr ""

msgid "Accueil"
msgstr ""

msgid "Résultats pour : "
msgstr ""

msgid "Recherche"
msgstr ""

msgid "Plan de site XML"
msgstr ""

msgid "Dernière modification"
msgstr ""

msgid "Gérer mes cookies"
msgstr ""

msgid "Contenu externe bloqué conformément à vos préférences cookies (YouTube/Vimeo/Maps)."
msgstr ""

msgid "Autoriser et afficher"
msgstr ""

msgid "Titre SEO"
msgstr ""

msgid "Meta description"
msgstr ""

msgid "URL canonique"
msgstr ""

msgid "Image OpenGraph / X"
msgstr ""

msgid "Noindex (exclure cette archive des moteurs & du sitemap)"
msgstr ""

msgid "Genuis SEO — Optimisation locale hors-ligne"
msgstr ""

msgid "URL Canonique personnalisée (chemin relatif /... ou URL complète)"
msgstr ""

msgid "Réseaux Sociaux (OpenGraph & Twitter — surcharges facultatives)"
msgstr ""

msgid "Titre OpenGraph / X"
msgstr ""

msgid "Description OpenGraph / X"
msgstr ""

msgid "Image OpenGraph personnalisée (chemin relatif ou URL)"
msgstr ""

msgid "Aperçu SERP local en direct"
msgstr ""

msgid "Cette page a été définitivement supprimée."
msgstr ""

msgid "Boucle détectée : source et destination identiques."
msgstr ""

msgid "Genuis SEO — Identifiants Produit (GTIN / Marque / MPN)"
msgstr ""

msgid "Marque"
msgstr ""

msgid "Score & Index SEO"
msgstr ""

msgid "Titre & Mot-clé SEO"
msgstr ""

msgid "Genuis SEO — Score On-Page (0–100), Schema & Anti-Cannibalisation"
msgstr ""

msgid "Mots-clés cibles (jusqu’à 5, séparés par virgule)"
msgstr ""

msgid "Type Schema JSON-LD"
msgstr ""

msgid "Recalculer le score"
msgstr ""

msgid "Vérifier la cannibalisation locale"
msgstr ""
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
  const { buffer: zipBuffer, sha256Checksum } = await buildOrGetCachedPluginPackage(params);
  return {
    version: '1.0.0',
    releasedAt: '2026-12-29',
    filename: 'genuis-seo-connector-1.0.0.zip',
    sizeBytes: zipBuffer.byteLength,
    sha256Checksum,
    compatibility: WORDPRESS_COMPATIBILITY,
    changelog: WORDPRESS_CHANGELOG,
    publicDownloadUrl: `/api/wordpress/download${params.siteKey ? `?siteKey=${encodeURIComponent(params.siteKey)}` : ''}`,
  };
}
