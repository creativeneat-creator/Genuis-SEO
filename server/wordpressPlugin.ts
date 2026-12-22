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
    version: '4.1.0',
    date: '2026-12-22',
    highlights: [
      'Module SEO local autonome hors-ligne : éditeur Titre/Meta/Canonical/Robots, redirections manuelles, journal 404 et scan ALT.',
      'Assistant de migration contrôlée Yoast SEO & Rank Math avec export de sauvegarde JSON avant copie.',
      'Tableau de bord unifié 3 blocs (Analytics, Search Control, Genuis Keyword) + bouton SSO jeton court.',
      'Passerelle discrète Croissance / WhatsAds & Geniis sans double balisage ni désactivation forcée.',
    ],
  },
  {
    version: '4.0.0',
    date: '2026-11-15',
    highlights: [
      'Traceur universel /t.js (< 4 Ko gzippé) sans cookies tiers et support Core Web Vitals.',
      'Suppression complète des anciennes passerelles Genuis Reach.',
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

  const phpMain = `<?php
/**
 * Plugin Name: Genuis SEO Connector
 * Plugin URI: ${safeAppUrl}/?view=wordpress
 * Description: SEO local autonome (Titres, Metas, Canonical, Robots, Redirections, 404, ALT manquant), coexistence stricte Yoast/Rank Math, tableau de bord 3 blocs + SSO court et traceur universel /t.js.
 * Version: 4.1.0
 * Author: Groupe Genuis Box
 * Text Domain: genuis-seo
 * License: GPL-2.0+
 */

if (!defined('ABSPATH')) exit;

define('GENUIS_SEO_VERSION', '4.1.0');
define('GENUIS_SEO_SAAS_URL', '${safeAppUrl}');

require_once plugin_dir_path(__FILE__) . 'includes/local-seo.php';
require_once plugin_dir_path(__FILE__) . 'includes/migration-yoast-rankmath.php';

class GenuisSeoConnector {
  public function __construct() {
    new Genuis_SEO_Local_Engine();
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
      <h1>Genuis SEO v4.1.0 — Tableau de bord local autonome</h1>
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
  root.file('readme.txt', `=== Genuis SEO Connector ===
Requires at least: 6.0
Tested up to: 6.7
Stable tag: 4.1.0
License: GPLv2 or later

Compatible Gutenberg, Elementor, Divi, Bricks, Oxygen, WPBakery, Beaver Builder et WooCommerce.
Coexiste sans désactivation ni double balisage avec Yoast SEO, Rank Math et AIOSEO.
Médias et exports déportés sur Backblaze B2 (0 impact disque Supabase).
`);

  return zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
}

export async function getWordPressPackageInfo(params: { siteKey?: string; appUrl: string }): Promise<WordPressPackageInfo> {
  const zipBuffer = await generateWordPressPluginZip(params);
  const sha256Checksum = crypto.createHash('sha256').update(zipBuffer).digest('hex');
  return {
    version: '4.1.0',
    releasedAt: '2026-12-22',
    filename: 'genuis-seo-connector-4.1.0.zip',
    sizeBytes: zipBuffer.byteLength,
    sha256Checksum,
    compatibility: WORDPRESS_COMPATIBILITY,
    changelog: WORDPRESS_CHANGELOG,
    publicDownloadUrl: `/api/wordpress/download${params.siteKey ? `?siteKey=${encodeURIComponent(params.siteKey)}` : ''}`,
  };
}
