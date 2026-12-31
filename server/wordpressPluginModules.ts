import { buildSharedQrJsHelper } from './wordpressPluginExtras.js';

export interface WpModuleParams {
  safeKey: string;
  safeAppUrl: string;
  safeWhatsAdsUrl: string;
  safeGeniisUrl: string;
}

export function buildRankMathProModules(_params: WpModuleParams): Record<string, string> {
  const phpSitemapLlms = `<?php
if (!defined('ABSPATH')) exit;

class Genuis_SEO_Sitemap_Llms {
  public function __construct() {
    add_action('init', [$this, 'register_rewrites']);
    add_filter('query_vars', [$this, 'register_query_vars']);
    add_action('template_redirect', [$this, 'maybe_redirect_attachment'], -1);
    add_action('template_redirect', [$this, 'serve_virtual_docs'], 0);
    add_filter('robots_txt', [$this, 'filter_robots_txt'], 20, 2);
    add_filter('wp_sitemaps_enabled', [$this, 'maybe_disable_core_sitemaps']);
    add_filter('the_content_feed', [$this, 'append_rss_attribution'], 20);
    add_filter('the_excerpt_rss', [$this, 'append_rss_attribution'], 20);
    add_shortcode('genuis_sitemap', [$this, 'shortcode_html_sitemap']);
  }

  public function maybe_redirect_attachment() {
    if (is_admin() || !is_attachment() || $this->competing_plugin_active()) return;
    if (get_option('genuis_seo_redirect_attachments', '1') !== '1') return;
    global $post;
    $target = ($post && !empty($post->post_parent)) ? get_permalink($post->post_parent) : home_url('/');
    if (!$target || is_wp_error($target)) $target = home_url('/');
    wp_safe_redirect($target, 301);
    exit;
  }

  public function append_rss_attribution($content) {
    if (!is_feed() || get_option('genuis_seo_rss_footer_enabled', '1') !== '1') return $content;
    global $post;
    if (!$post || empty($post->ID)) return $content;
    $tpl = trim((string) get_option('genuis_seo_rss_footer_text', ''));
    if ($tpl === '') {
      $tpl = sprintf(
        /* translators: 1: home URL, 2: site name, 3: post permalink */
        '<p><em>' . __('Article publié initialement sur <a href="%1$s">%2$s</a> — <a href="%3$s">Lire l’article complet</a>.', 'genuis-seo') . '</em></p>',
        esc_url(home_url('/')),
        esc_html(get_bloginfo('name')),
        esc_url(get_permalink($post->ID))
      );
      return $content . "\n" . $tpl;
    }
    $replaced = str_replace(
      ['%%POSTLINK%%', '%%BLOGLINK%%', '%%BLOGNAME%%', '%%POSTTITLE%%', '%%permalink%%', '%%title%%', '%%sitename%%', '%%bloglink%%'],
      [
        '<a href="' . esc_url(get_permalink($post->ID)) . '">' . esc_html(get_the_title($post->ID)) . '</a>',
        '<a href="' . esc_url(home_url('/')) . '">' . esc_html(get_bloginfo('name')) . '</a>',
        esc_html(get_bloginfo('name')),
        esc_html(get_the_title($post->ID)),
        '<a href="' . esc_url(get_permalink($post->ID)) . '">' . esc_html(get_the_title($post->ID)) . '</a>',
        esc_html(get_the_title($post->ID)),
        esc_html(get_bloginfo('name')),
        '<a href="' . esc_url(home_url('/')) . '">' . esc_html(get_bloginfo('name')) . '</a>',
      ],
      $tpl
    );
    return $content . "\n" . wp_kses_post($replaced);
  }

  public function maybe_disable_core_sitemaps($enabled) {
    if ($this->competing_plugin_active()) return $enabled;
    if (get_option('genuis_seo_sitemap_enabled', '1') === '1') return false;
    return $enabled;
  }

  public static function get_sitemap_post_types() {
    $all = get_post_types(['public' => true], 'names');
    unset($all['attachment']);
    $configured = get_option('genuis_seo_cpt_sitemaps_configured', '0') === '1';
    $selected = get_option('genuis_seo_cpt_sitemaps', '');
    if ($configured) {
      if (!is_array($selected) || empty($selected)) return [];
      return array_values(array_intersect(array_keys($all), array_map('sanitize_key', $selected)));
    }
    if (is_array($selected) && !empty($selected)) {
      $filtered = array_values(array_intersect(array_keys($all), array_map('sanitize_key', $selected)));
      if (!empty($filtered)) return $filtered;
    }
    return array_values($all);
  }

  public static function get_sitemap_taxonomies() {
    $taxes = get_taxonomies(['public' => true], 'names');
    unset($taxes['post_format']);
    return array_values($taxes);
  }

  private static function xml_url($url) {
    $raw = esc_url_raw((string) $url, ['http', 'https']);
    return htmlspecialchars($raw, ENT_XML1 | ENT_QUOTES, 'UTF-8');
  }

  private static function xml_text($text) {
    return htmlspecialchars(wp_strip_all_tags((string) $text), ENT_XML1 | ENT_QUOTES, 'UTF-8');
  }

  private function get_relative_request_path() {
    $req_uri = isset($_SERVER['REQUEST_URI']) && is_string($_SERVER['REQUEST_URI']) ? wp_unslash($_SERVER['REQUEST_URI']) : '';
    $req_path = wp_parse_url($req_uri, PHP_URL_PATH) ?: '';
    if (class_exists('Genuis_SEO_Config')) {
      return Genuis_SEO_Config::strip_base_path($req_path);
    }
    $base_path = wp_parse_url(home_url('/'), PHP_URL_PATH) ?: '/';
    $base_trimmed = rtrim($base_path, '/');
    if ($base_trimmed !== '' && strpos($req_path, $base_trimmed) === 0) {
      $req_path = substr($req_path, strlen($base_trimmed));
    }
    return '/' . ltrim((string) $req_path, '/');
  }

  public function register_rewrites() {
    add_rewrite_rule('^sitemap\\.xml$', 'index.php?genuis_vdoc=sitemap_index', 'top');
    add_rewrite_rule('^genuis-sitemap\\.xml$', 'index.php?genuis_vdoc=sitemap_index', 'top');
    add_rewrite_rule('^genuis-sitemap\\.xsl$', 'index.php?genuis_vdoc=sitemap_xsl', 'top');
    add_rewrite_rule('^genuis-sitemap-video-([0-9]+)\\.xml$', 'index.php?genuis_vdoc=sitemap_video&genuis_spage=$matches[1]', 'top');
    add_rewrite_rule('^genuis-sitemap-video\\.xml$', 'index.php?genuis_vdoc=sitemap_video&genuis_spage=1', 'top');
    add_rewrite_rule('^genuis-sitemap-news\\.xml$', 'index.php?genuis_vdoc=sitemap_news', 'top');
    add_rewrite_rule('^locations\\.kml$', 'index.php?genuis_vdoc=locations_kml', 'top');
    add_rewrite_rule('^geo-sitemap\\.xml$', 'index.php?genuis_vdoc=sitemap_geo', 'top');
    add_rewrite_rule('^genuis-sitemap-tax-([a-z0-9_-]+)-([0-9]+)\\.xml$', 'index.php?genuis_vdoc=sitemap_tax&genuis_stype=$matches[1]&genuis_spage=$matches[2]', 'top');
    add_rewrite_rule('^genuis-sitemap-tax-([a-z0-9_-]+)\\.xml$', 'index.php?genuis_vdoc=sitemap_tax&genuis_stype=$matches[1]&genuis_spage=1', 'top');
    add_rewrite_rule('^genuis-sitemap-([a-z0-9_-]+)-([0-9]+)\\.xml$', 'index.php?genuis_vdoc=sitemap_type&genuis_stype=$matches[1]&genuis_spage=$matches[2]', 'top');
    add_rewrite_rule('^genuis-sitemap-([a-z0-9_-]+)\\.xml$', 'index.php?genuis_vdoc=sitemap_type&genuis_stype=$matches[1]&genuis_spage=1', 'top');
    add_rewrite_rule('^llms\\.txt$', 'index.php?genuis_vdoc=llms', 'top');
    if (get_option('genuis_seo_rewrites_flushed') !== GENUIS_SEO_DB_VERSION . '_r5' || get_option('genuis_seo_needs_rewrite_flush') === '1') {
      flush_rewrite_rules(false);
      update_option('genuis_seo_rewrites_flushed', GENUIS_SEO_DB_VERSION . '_r5', false);
      delete_option('genuis_seo_needs_rewrite_flush');
    }
  }

  public function register_query_vars($vars) {
    $vars[] = 'genuis_vdoc';
    $vars[] = 'genuis_stype';
    $vars[] = 'genuis_spage';
    return $vars;
  }

  private function competing_plugin_active() {
    return defined('WPSEO_VERSION') || class_exists('RankMath') || defined('AIOSEO_VERSION');
  }

  private function is_product_excluded_for_sitemap($post_id, $post_type) {
    if ($post_type !== 'product') return false;
    if (function_exists('has_term') && has_term('exclude-from-catalog', 'product_visibility', $post_id)) {
      return true;
    }
    if (get_option('genuis_seo_sitemap_exclude_outofstock', '0') === '1') {
      $stock = get_post_meta($post_id, '_stock_status', true);
      if ($stock === 'outofstock') return true;
    }
    return false;
  }

  private function apply_woo_sitemap_query_filters(&$args, $types) {
    $has_product = is_array($types) ? in_array('product', $types, true) : ($types === 'product');
    if (!$has_product || !class_exists('WooCommerce')) return;
    if (taxonomy_exists('product_visibility')) {
      $args['tax_query'] = isset($args['tax_query']) && is_array($args['tax_query']) ? $args['tax_query'] : [];
      $args['tax_query'][] = [
        'taxonomy' => 'product_visibility',
        'field' => 'slug',
        'terms' => ['exclude-from-catalog'],
        'operator' => 'NOT IN',
      ];
    }
    if (get_option('genuis_seo_sitemap_exclude_outofstock', '0') === '1') {
      if (!isset($args['meta_query']) || !is_array($args['meta_query'])) {
        $args['meta_query'] = [];
      }
      $existing_mq = $args['meta_query'];
      $stock_mq = [
        'relation' => 'OR',
        ['key' => '_stock_status', 'compare' => 'NOT EXISTS'],
        ['key' => '_stock_status', 'value' => 'outofstock', 'compare' => '!='],
      ];
      $args['meta_query'] = !empty($existing_mq)
        ? ['relation' => 'AND', $existing_mq, $stock_mq]
        : $stock_mq;
    }
  }

  private function get_woo_excluded_product_ids() {
    $excluded = [];
    if (!class_exists('WooCommerce')) return $excluded;
    if (taxonomy_exists('product_visibility')) {
      $term = get_term_by('slug', 'exclude-from-catalog', 'product_visibility');
      if ($term && !is_wp_error($term)) {
        $objs = get_objects_in_term($term->term_id, 'product_visibility');
        if (is_array($objs)) {
          $excluded = array_merge($excluded, array_map('intval', $objs));
        }
      }
    }
    if (get_option('genuis_seo_sitemap_exclude_outofstock', '0') === '1') {
      global $wpdb;
      $oos = $wpdb->get_col("SELECT post_id FROM {$wpdb->postmeta} WHERE meta_key = '_stock_status' AND meta_value = 'outofstock'");
      if (is_array($oos)) {
        $excluded = array_merge($excluded, array_map('intval', $oos));
      }
    }
    return array_values(array_unique(array_filter($excluded)));
  }

  private function extract_post_images($post) {
    $imgs = [];
    $push_img = function ($src) use (&$imgs) {
      if (!is_string($src) || $src === '' || strpos($src, 'data:') === 0) return;
      $resolved = (strpos($src, '/') === 0 && strpos($src, '//') !== 0)
        ? (class_exists('Genuis_SEO_Config') ? Genuis_SEO_Config::resolve_local_url($src) : home_url($src))
        : $src;
      $clean = esc_url_raw($resolved, ['http', 'https']);
      if ($clean && !in_array($clean, $imgs, true)) $imgs[] = $clean;
    };

    $thumb = get_the_post_thumbnail_url($post->ID, 'large');
    if ($thumb) $push_img($thumb);

    // WooCommerce product gallery images
    if ($post->post_type === 'product') {
      $gallery = (string) get_post_meta($post->ID, '_product_image_gallery', true);
      if ($gallery !== '') {
        foreach (array_slice(array_filter(array_map('intval', explode(',', $gallery))), 0, 5) as $att_id) {
          $gurl = wp_get_attachment_image_url($att_id, 'large');
          if ($gurl) $push_img($gurl);
        }
      }
    }

    // HTML images in post_content
    if (preg_match_all('/<img\\b[^>]*\\bsrc=["\\x27]([^"\\x27]+)["\\x27]/i', (string) $post->post_content, $m)) {
      foreach (array_slice($m[1], 0, 6) as $src) {
        $push_img($src);
      }
    }

    // Elementor / Bricks / Divi / Oxygen / Beaver Builder JSON images
    foreach (['_elementor_data', '_bricks_page_content_2', '_fl_builder_data', 'ct_builder_shortcodes'] as $bkey) {
      $raw_builder = get_post_meta($post->ID, $bkey, true);
      if (is_string($raw_builder) && $raw_builder !== '') {
        if (preg_match_all('/https?:\\\\\\\\?\\\\/\\\\\\\\?\\\\/(?:\\\\\\\\\\\\/|[^"\\\\s\\\\\\\\])+\\\\.(?:jpg|jpeg|png|webp|avif|gif)/i', $raw_builder, $bm)) {
          foreach (array_slice($bm[0], 0, 5) as $bu) {
            $push_img(str_replace('\\\\/', '/', $bu));
          }
        }
      }
    }

    return array_slice($imgs, 0, 10);
  }

  private function extract_video_entries_for_post($post) {
    $videos = [];
    $extra = get_post_meta($post->ID, '_genuis_seo_schema_extra', true);
    if (!is_array($extra)) $extra = [];
    $thumb = get_the_post_thumbnail_url($post->ID, 'large') ?: (class_exists('Genuis_SEO_Config') ? Genuis_SEO_Config::resolve_local_url(get_option('genuis_seo_default_og_image', '')) : '');
    $desc = get_post_meta($post->ID, '_genuis_seo_desc', true) ?: wp_trim_words(wp_strip_all_tags($post->post_excerpt ?: $post->post_content), 24);
    $pub = get_post_time('c', true, $post);

    if (!empty($extra['video_url'])) {
      $videos[] = [
        'title' => get_the_title($post->ID),
        'desc' => $desc ?: get_the_title($post->ID),
        'thumb' => $thumb,
        'content_loc' => esc_url_raw($extra['video_url']),
        'player_loc' => !empty($extra['video_embed_url']) ? esc_url_raw($extra['video_embed_url']) : '',
        'duration' => !empty($extra['video_duration']) ? $extra['video_duration'] : '',
        'pub' => !empty($extra['video_upload']) ? $extra['video_upload'] : $pub,
      ];
    }

    $chunks = [(string) $post->post_content];
    foreach (['_elementor_data', '_bricks_page_content_2', '_fl_builder_data', 'ct_builder_shortcodes', '_et_pb_old_content'] as $bk) {
      $bv = get_post_meta($post->ID, $bk, true);
      if (is_string($bv) && $bv !== '') $chunks[] = str_replace('\\/', '/', $bv);
    }
    $all_meta = get_post_meta($post->ID);
    if (is_array($all_meta)) {
      foreach ($all_meta as $mk => $mv_arr) {
        if (strpos((string) $mk, '_') === 0) continue;
        foreach ((array) $mv_arr as $mv) {
          if (is_string($mv) && (stripos($mv, 'youtu') !== false || stripos($mv, 'vimeo') !== false)) {
            $chunks[] = $mv;
          }
        }
      }
    }
    $raw = implode(' ', $chunks);
    if (preg_match_all('#https?://(?:www\\.)?(?:youtube\\.com/watch\\?v=|youtube\\.com/embed/|youtu\\.be/|player\\.vimeo\\.com/video/|vimeo\\.com/)([A-Za-z0-9_-]{6,20})#i', $raw, $ym, PREG_SET_ORDER)) {
      $seen_vids = [];
      foreach ($ym as $match) {
        $is_yt = stripos($match[0], 'youtu') !== false;
        $vid_id = $match[1];
        if (isset($seen_vids[$vid_id])) continue;
        $seen_vids[$vid_id] = true;
        $player = $is_yt ? ('https://www.youtube.com/embed/' . $vid_id) : ('https://player.vimeo.com/video/' . $vid_id);
        $vthumb = $thumb ?: ($is_yt ? ('https://i.ytimg.com/vi/' . $vid_id . '/hqdefault.jpg') : '');
        if ($vthumb) {
          $videos[] = [
            'title' => get_the_title($post->ID),
            'desc' => $desc ?: get_the_title($post->ID),
            'thumb' => $vthumb,
            'content_loc' => '',
            'player_loc' => $player,
            'duration' => '',
            'pub' => $pub,
          ];
        }
        if (count($videos) >= 4) break;
      }
    }
    return $videos;
  }

  private function collect_video_sitemap_posts() {
    $types = self::get_sitemap_post_types();
    if (empty($types)) return [];
    $args = [
      'post_type' => $types,
      'post_status' => 'publish',
      'posts_per_page' => 500,
      'orderby' => 'modified',
      'order' => 'DESC',
      'meta_query' => [
        'relation' => 'OR',
        ['key' => '_genuis_seo_noindex', 'compare' => 'NOT EXISTS'],
        ['key' => '_genuis_seo_noindex', 'value' => '1', 'compare' => '!='],
      ],
    ];
    $this->apply_woo_sitemap_query_filters($args, $types);
    $posts = get_posts($args);
    $matched = [];
    foreach ($posts as $p) {
      if (!empty($p->post_password)) continue;
      if ($this->is_product_excluded_for_sitemap($p->ID, $p->post_type)) continue;
      $vids = $this->extract_video_entries_for_post($p);
      $valid_vids = array_values(array_filter($vids, function ($v) {
        return !empty($v['thumb']) && (!empty($v['content_loc']) || !empty($v['player_loc']));
      }));
      if (!empty($valid_vids)) {
        $matched[] = ['post' => $p, 'videos' => $valid_vids];
      }
    }
    return $matched;
  }

  private function get_news_sitemap_count() {
    if (get_option('genuis_seo_news_sitemap_enabled', '0') !== '1') return 0;
    global $wpdb;
    $since = gmdate('Y-m-d H:i:s', time() - 48 * 3600);
    return intval($wpdb->get_var($wpdb->prepare(
      "SELECT COUNT(DISTINCT p.ID) FROM {$wpdb->posts} p
       LEFT JOIN {$wpdb->postmeta} pm ON (p.ID = pm.post_id AND pm.meta_key = '_genuis_seo_noindex')
       WHERE p.post_type = 'post' AND p.post_status = 'publish' AND p.post_password = '' AND p.post_date_gmt >= %s
       AND (pm.meta_value IS NULL OR pm.meta_value != '1')",
      $since
    )));
  }

  private function get_geo_locations_for_kml() {
    $locs = [];
    $saved = get_option('genuis_seo_local_locations', []);
    if (is_array($saved)) {
      foreach ($saved as $loc) {
        if (!is_array($loc)) continue;
        $lat = isset($loc['lat']) ? floatval($loc['lat']) : 0.0;
        $lng = isset($loc['lng']) ? floatval($loc['lng']) : 0.0;
        if ($lat != 0.0 || $lng != 0.0) {
          $locs[] = $loc;
        }
      }
    }
    $primary_lat = floatval(get_option('genuis_seo_local_lat', '0'));
    $primary_lng = floatval(get_option('genuis_seo_local_lng', '0'));
    if (($primary_lat != 0.0 || $primary_lng != 0.0) && empty($locs)) {
      $locs[] = [
        'name' => get_option('genuis_seo_schema_org_name', '') ?: get_bloginfo('name'),
        'address' => (string) get_option('genuis_seo_local_street', ''),
        'city' => (string) get_option('genuis_seo_local_city', ''),
        'postal' => (string) get_option('genuis_seo_local_postal', ''),
        'country' => (string) get_option('genuis_seo_local_country', ''),
        'phone' => (string) get_option('genuis_seo_local_phone', ''),
        'lat' => $primary_lat,
        'lng' => $primary_lng,
        'url' => home_url('/'),
      ];
    }
    return $locs;
  }

  private function get_slice_lastmod($pt, $offset, $limit, $excluded_ids = []) {
    global $wpdb;
    $excl_sql = !empty($excluded_ids) ? (' AND p.ID NOT IN (' . implode(',', array_map('intval', $excluded_ids)) . ')') : '';
    $row = $wpdb->get_var($wpdb->prepare(
      "SELECT MAX(sub.post_modified_gmt) FROM (
        SELECT p.post_modified_gmt FROM {$wpdb->posts} p
        LEFT JOIN {$wpdb->postmeta} pm ON (p.ID = pm.post_id AND pm.meta_key = '_genuis_seo_noindex')
        WHERE p.post_type = %s AND p.post_status = 'publish' AND p.post_password = '' AND (pm.meta_value IS NULL OR pm.meta_value != '1'){$excl_sql}
        ORDER BY p.post_modified_gmt DESC LIMIT %d OFFSET %d
      ) sub",
      $pt, intval($limit), intval($offset)
    ));
    if ($row && $row !== '0000-00-00 00:00:00') {
      return gmdate('c', strtotime($row . ' UTC'));
    }
    return '';
  }

  private function count_indexable_terms($tax) {
    global $wpdb;
    return intval($wpdb->get_var($wpdb->prepare(
      "SELECT COUNT(DISTINCT t.term_id) FROM {$wpdb->terms} t
       INNER JOIN {$wpdb->term_taxonomy} tt ON (t.term_id = tt.term_id AND tt.taxonomy = %s AND tt.count > 0)
       LEFT JOIN {$wpdb->termmeta} tm ON (t.term_id = tm.term_id AND tm.meta_key = '_genuis_seo_term_noindex')
       WHERE tm.meta_value IS NULL OR tm.meta_value != '1'",
      $tax
    )));
  }

  private function get_taxonomy_lastmod($tax) {
    global $wpdb;
    $row = $wpdb->get_var($wpdb->prepare(
      "SELECT MAX(p.post_modified_gmt) FROM {$wpdb->posts} p
       INNER JOIN {$wpdb->term_relationships} tr ON (p.ID = tr.object_id)
       INNER JOIN {$wpdb->term_taxonomy} tt ON (tr.term_taxonomy_id = tt.term_taxonomy_id AND tt.taxonomy = %s)
       WHERE p.post_status = 'publish'",
      $tax
    ));
    if ($row && $row !== '0000-00-00 00:00:00') {
      return gmdate('c', strtotime($row . ' UTC'));
    }
    return '';
  }

  private function get_term_lastmod($term_id) {
    global $wpdb;
    $row = $wpdb->get_var($wpdb->prepare(
      "SELECT MAX(p.post_modified_gmt) FROM {$wpdb->posts} p
       INNER JOIN {$wpdb->term_relationships} tr ON (p.ID = tr.object_id)
       INNER JOIN {$wpdb->term_taxonomy} tt ON (tr.term_taxonomy_id = tt.term_taxonomy_id AND tt.term_id = %d)
       WHERE p.post_status = 'publish'",
      intval($term_id)
    ));
    if ($row && $row !== '0000-00-00 00:00:00') {
      return gmdate('c', strtotime($row . ' UTC'));
    }
    return '';
  }

  public function serve_virtual_docs() {
    $doc = get_query_var('genuis_vdoc');
    $req_path = $this->get_relative_request_path();
    if (!$doc && $req_path === '/llms.txt') $doc = 'llms';
    if (!$doc && $req_path === '/genuis-sitemap.xml') $doc = 'sitemap_index';
    if (!$doc && $req_path === '/genuis-sitemap.xsl') $doc = 'sitemap_xsl';
    if (!$doc && preg_match('#^/genuis-sitemap-video-([0-9]+)\\.xml$#', $req_path, $vm)) {
      $doc = 'sitemap_video';
      set_query_var('genuis_spage', intval($vm[1]));
    }
    if (!$doc && $req_path === '/genuis-sitemap-video.xml') $doc = 'sitemap_video';
    if (!$doc && $req_path === '/genuis-sitemap-news.xml') $doc = 'sitemap_news';
    if (!$doc && $req_path === '/locations.kml') $doc = 'locations_kml';
    if (!$doc && $req_path === '/geo-sitemap.xml') $doc = 'sitemap_geo';
    if (!$doc && $req_path === '/sitemap.xml' && !$this->competing_plugin_active()) $doc = 'sitemap_index';
    if (!$doc && preg_match('#^/genuis-sitemap-tax-([a-z0-9_-]+)-([0-9]+)\\.xml$#', $req_path, $m)) {
      $doc = 'sitemap_tax';
      set_query_var('genuis_stype', $m[1]);
      set_query_var('genuis_spage', intval($m[2]));
    } elseif (!$doc && preg_match('#^/genuis-sitemap-tax-([a-z0-9_-]+)\\.xml$#', $req_path, $m)) {
      $doc = 'sitemap_tax';
      set_query_var('genuis_stype', $m[1]);
      set_query_var('genuis_spage', 1);
    } elseif (!$doc && preg_match('#^/genuis-sitemap-([a-z0-9_-]+)-([0-9]+)\\.xml$#', $req_path, $m)) {
      $doc = 'sitemap_type';
      set_query_var('genuis_stype', $m[1]);
      set_query_var('genuis_spage', intval($m[2]));
    } elseif (!$doc && preg_match('#^/genuis-sitemap-([a-z0-9_-]+)\\.xml$#', $req_path, $m)) {
      $doc = 'sitemap_type';
      set_query_var('genuis_stype', $m[1]);
      set_query_var('genuis_spage', 1);
    }
    if (!$doc) return;

    if ($doc === 'sitemap_xsl') {
      header('Content-Type: text/xsl; charset=UTF-8');
      echo '<?xml version="1.0" encoding="UTF-8"?>' . "\n";
      ?>
<xsl:stylesheet version="2.0" xmlns:xsl="http://www.w3.org/1999/XSL/Transform" xmlns:sitemap="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1" xmlns:video="http://www.google.com/schemas/sitemap-video/1.1" xmlns:news="http://www.google.com/schemas/sitemap-news/0.9">
<xsl:output method="html" version="1.0" encoding="UTF-8" indent="yes"/>
<xsl:template match="/">
<html><head><title>Sitemap XML — <?php echo esc_html(get_bloginfo('name')); ?></title>
<style>body{font-family:system-ui,-apple-system,sans-serif;background:#f8fafc;color:#0f172a;margin:32px auto;max-width:960px;padding:0 16px}h1{font-size:20px;color:#0f766e}table{width:100%;border-collapse:collapse;background:#fff;border:1px solid #e2e8f0;border-radius:10px;overflow:hidden}th,td{padding:10px 12px;border-bottom:1px solid #f1f5f9;text-align:left;font-size:13px}th{background:#f1f5f9;color:#475569}a{color:#0d9488;text-decoration:none}</style>
</head><body>
<h1><?php echo esc_html__('Plan de site XML', 'genuis-seo'); ?> — <?php echo esc_html(get_bloginfo('name')); ?></h1>
<table><thead><tr><th>URL</th><th><?php echo esc_html__('Images / Médias', 'genuis-seo'); ?></th><th><?php echo esc_html__('Dernière modification', 'genuis-seo'); ?></th></tr></thead><tbody>
<xsl:for-each select="//sitemap:sitemap">
  <tr><td><a href="{sitemap:loc}"><xsl:value-of select="sitemap:loc"/></a></td><td>—</td><td><xsl:value-of select="sitemap:lastmod"/></td></tr>
</xsl:for-each>
<xsl:for-each select="//sitemap:url">
  <tr><td><a href="{sitemap:loc}"><xsl:value-of select="sitemap:loc"/></a></td><td><xsl:value-of select="count(image:image) + count(video:video)"/></td><td><xsl:value-of select="sitemap:lastmod"/></td></tr>
</xsl:for-each>
</tbody></table></body></html>
</xsl:template>
</xsl:stylesheet>
      <?php
      exit;
    }

    if ($doc === 'sitemap_index') {
      if (get_option('genuis_seo_sitemap_enabled', '1') !== '1') return;
      if ($this->competing_plugin_active() && $req_path === '/sitemap.xml') return;
      global $wpdb;
      $per_page = 500;
      $woo_excluded = $this->get_woo_excluded_product_ids();
      status_header(200);
      header('Content-Type: application/xml; charset=UTF-8');
      echo '<?xml version="1.0" encoding="UTF-8"?>' . "\n";
      echo '<?xml-stylesheet type="text/xsl" href="' . self::xml_url(home_url('/genuis-sitemap.xsl')) . '"?>' . "\n";
      echo '<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' . "\n";
      foreach (self::get_sitemap_post_types() as $pt) {
        if (!post_type_exists($pt)) continue;
        $pt_excl = ($pt === 'product') ? $woo_excluded : [];
        $excl_sql = !empty($pt_excl) ? (' AND p.ID NOT IN (' . implode(',', array_map('intval', $pt_excl)) . ')') : '';
        $total = intval($wpdb->get_var($wpdb->prepare(
          "SELECT COUNT(DISTINCT p.ID) FROM {$wpdb->posts} p
           LEFT JOIN {$wpdb->postmeta} pm ON (p.ID = pm.post_id AND pm.meta_key = '_genuis_seo_noindex')
           WHERE p.post_type = %s AND p.post_status = 'publish' AND p.post_password = '' AND (pm.meta_value IS NULL OR pm.meta_value != '1'){$excl_sql}",
          $pt
        )));
        if ($total <= 0) continue;
        $pages = max(1, intval(ceil($total / $per_page)));
        for ($i = 1; $i <= $pages; $i++) {
          $suffix = ($pages === 1) ? ('/genuis-sitemap-' . $pt . '.xml') : ('/genuis-sitemap-' . $pt . '-' . $i . '.xml');
          $lm = $this->get_slice_lastmod($pt, ($i - 1) * $per_page, $per_page, $pt_excl);
          echo '  <sitemap><loc>' . self::xml_url(home_url($suffix)) . '</loc>' . ($lm ? '<lastmod>' . self::xml_text($lm) . '</lastmod>' : '') . '</sitemap>' . "\n";
        }
      }
      foreach (self::get_sitemap_taxonomies() as $tax) {
        if (!taxonomy_exists($tax)) continue;
        $count = $this->count_indexable_terms($tax);
        if ($count <= 0) continue;
        $pages = max(1, intval(ceil($count / $per_page)));
        $tlm = $this->get_taxonomy_lastmod($tax);
        for ($i = 1; $i <= $pages; $i++) {
          $suffix = ($pages === 1) ? ('/genuis-sitemap-tax-' . $tax . '.xml') : ('/genuis-sitemap-tax-' . $tax . '-' . $i . '.xml');
          echo '  <sitemap><loc>' . self::xml_url(home_url($suffix)) . '</loc>' . ($tlm ? '<lastmod>' . self::xml_text($tlm) . '</lastmod>' : '') . '</sitemap>' . "\n";
        }
      }
      if (get_option('genuis_seo_video_sitemap_enabled', '1') === '1') {
        $video_items = $this->collect_video_sitemap_posts();
        if (!empty($video_items)) {
          $vpages = max(1, intval(ceil(count($video_items) / 250)));
          for ($vi = 1; $vi <= $vpages; $vi++) {
            $vsuf = $vpages === 1 ? '/genuis-sitemap-video.xml' : ('/genuis-sitemap-video-' . $vi . '.xml');
            echo '  <sitemap><loc>' . self::xml_url(home_url($vsuf)) . '</loc></sitemap>' . "\n";
          }
        }
      }
      if ($this->get_news_sitemap_count() > 0) {
        echo '  <sitemap><loc>' . self::xml_url(home_url('/genuis-sitemap-news.xml')) . '</loc></sitemap>' . "\n";
      }
      if (!empty($this->get_geo_locations_for_kml())) {
        echo '  <sitemap><loc>' . self::xml_url(home_url('/geo-sitemap.xml')) . '</loc></sitemap>' . "\n";
      }
      echo '</sitemapindex>';
      exit;
    }

    if ($doc === 'sitemap_type') {
      if (get_option('genuis_seo_sitemap_enabled', '1') !== '1') return;
      $type = sanitize_key(get_query_var('genuis_stype') ?: 'page');
      $page = max(1, intval(get_query_var('genuis_spage') ?: 1));
      if (!in_array($type, self::get_sitemap_post_types(), true) || !post_type_exists($type)) return;
      $args = [
        'post_type' => $type,
        'post_status' => 'publish',
        'posts_per_page' => 500,
        'paged' => $page,
        'orderby' => 'modified',
        'order' => 'DESC',
        'meta_query' => [
          'relation' => 'OR',
          ['key' => '_genuis_seo_noindex', 'compare' => 'NOT EXISTS'],
          ['key' => '_genuis_seo_noindex', 'value' => '1', 'compare' => '!='],
        ],
      ];
      $this->apply_woo_sitemap_query_filters($args, $type);
      $posts = get_posts($args);
      status_header(200);
      header('Content-Type: application/xml; charset=UTF-8');
      echo '<?xml version="1.0" encoding="UTF-8"?>' . "\n";
      echo '<?xml-stylesheet type="text/xsl" href="' . self::xml_url(home_url('/genuis-sitemap.xsl')) . '"?>' . "\n";
      echo '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">' . "\n";
      foreach ($posts as $p) {
        if (!empty($p->post_password) || $this->is_product_excluded_for_sitemap($p->ID, $p->post_type)) continue;
        echo '  <url><loc>' . self::xml_url(get_permalink($p->ID)) . '</loc><lastmod>' . self::xml_text(get_post_modified_time('c', true, $p)) . '</lastmod>';
        foreach ($this->extract_post_images($p) as $img_url) {
          echo '<image:image><image:loc>' . self::xml_url($img_url) . '</image:loc></image:image>';
        }
        echo '</url>' . "\n";
      }
      echo '</urlset>';
      exit;
    }

    if ($doc === 'sitemap_tax') {
      if (get_option('genuis_seo_sitemap_enabled', '1') !== '1') return;
      $tax = sanitize_key(get_query_var('genuis_stype') ?: 'category');
      $page = max(1, intval(get_query_var('genuis_spage') ?: 1));
      if (!in_array($tax, self::get_sitemap_taxonomies(), true) || !taxonomy_exists($tax)) return;
      $terms = get_terms([
        'taxonomy' => $tax,
        'hide_empty' => true,
        'orderby' => 'term_id',
        'order' => 'ASC',
        'number' => 500,
        'offset' => ($page - 1) * 500,
        'meta_query' => [
          'relation' => 'OR',
          ['key' => '_genuis_seo_term_noindex', 'compare' => 'NOT EXISTS'],
          ['key' => '_genuis_seo_term_noindex', 'value' => '1', 'compare' => '!='],
        ],
      ]);
      if (is_wp_error($terms)) $terms = [];
      status_header(200);
      header('Content-Type: application/xml; charset=UTF-8');
      echo '<?xml version="1.0" encoding="UTF-8"?>' . "\n";
      echo '<?xml-stylesheet type="text/xsl" href="' . self::xml_url(home_url('/genuis-sitemap.xsl')) . '"?>' . "\n";
      echo '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' . "\n";
      foreach ($terms as $term) {
        if (get_term_meta($term->term_id, '_genuis_seo_term_noindex', true) === '1') continue;
        $link = get_term_link($term);
        if (!is_wp_error($link) && $link) {
          $tlm = $this->get_term_lastmod($term->term_id);
          echo '  <url><loc>' . self::xml_url($link) . '</loc>' . ($tlm ? '<lastmod>' . self::xml_text($tlm) . '</lastmod>' : '') . '</url>' . "\n";
        }
      }
      echo '</urlset>';
      exit;
    }

    if ($doc === 'sitemap_video') {
      if (get_option('genuis_seo_sitemap_enabled', '1') !== '1') return;
      $page = max(1, intval(get_query_var('genuis_spage') ?: 1));
      $all_items = $this->collect_video_sitemap_posts();
      $slice = array_slice($all_items, ($page - 1) * 250, 250);
      status_header(200);
      header('Content-Type: application/xml; charset=UTF-8');
      echo '<?xml version="1.0" encoding="UTF-8"?>' . "\n";
      echo '<?xml-stylesheet type="text/xsl" href="' . self::xml_url(home_url('/genuis-sitemap.xsl')) . '"?>' . "\n";
      echo '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:video="http://www.google.com/schemas/sitemap-video/1.1">' . "\n";
      foreach ($slice as $entry) {
        $p = $entry['post'];
        echo '  <url><loc>' . self::xml_url(get_permalink($p->ID)) . '</loc>';
        foreach ($entry['videos'] as $v) {
          echo '<video:video>';
          echo '<video:thumbnail_loc>' . self::xml_url($v['thumb']) . '</video:thumbnail_loc>';
          echo '<video:title>' . self::xml_text($v['title']) . '</video:title>';
          echo '<video:description>' . self::xml_text($v['desc']) . '</video:description>';
          if (!empty($v['content_loc'])) echo '<video:content_loc>' . self::xml_url($v['content_loc']) . '</video:content_loc>';
          if (!empty($v['player_loc'])) echo '<video:player_loc>' . self::xml_url($v['player_loc']) . '</video:player_loc>';
          if (!empty($v['pub'])) echo '<video:publication_date>' . self::xml_text($v['pub']) . '</video:publication_date>';
          echo '</video:video>';
        }
        echo '</url>' . "\n";
      }
      echo '</urlset>';
      exit;
    }

    if ($doc === 'sitemap_news') {
      if (get_option('genuis_seo_sitemap_enabled', '1') !== '1' || get_option('genuis_seo_news_sitemap_enabled', '0') !== '1') return;
      $since = gmdate('Y-m-d H:i:s', time() - 48 * 3600);
      $posts = get_posts([
        'post_type' => 'post',
        'post_status' => 'publish',
        'posts_per_page' => 500,
        'date_query' => [['after' => $since, 'column' => 'post_date_gmt', 'inclusive' => true]],
        'meta_query' => [
          'relation' => 'OR',
          ['key' => '_genuis_seo_noindex', 'compare' => 'NOT EXISTS'],
          ['key' => '_genuis_seo_noindex', 'value' => '1', 'compare' => '!='],
        ],
      ]);
      $pub_name = get_option('genuis_seo_schema_org_name', '') ?: get_bloginfo('name');
      $lang_code = strtolower(substr(get_locale() ?: 'fr', 0, 2));
      status_header(200);
      header('Content-Type: application/xml; charset=UTF-8');
      echo '<?xml version="1.0" encoding="UTF-8"?>' . "\n";
      echo '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:news="http://www.google.com/schemas/sitemap-news/0.9">' . "\n";
      foreach ($posts as $p) {
        if (!empty($p->post_password)) continue;
        echo '  <url><loc>' . self::xml_url(get_permalink($p->ID)) . '</loc><news:news>';
        echo '<news:publication><news:name>' . self::xml_text($pub_name) . '</news:name><news:language>' . self::xml_text($lang_code) . '</news:language></news:publication>';
        echo '<news:publication_date>' . self::xml_text(get_post_time('c', true, $p)) . '</news:publication_date>';
        echo '<news:title>' . self::xml_text(get_the_title($p->ID)) . '</news:title>';
        echo '</news:news></url>' . "\n";
      }
      echo '</urlset>';
      exit;
    }

    if ($doc === 'locations_kml') {
      $locs = $this->get_geo_locations_for_kml();
      $org_name = get_option('genuis_seo_schema_org_name', '') ?: get_bloginfo('name');
      status_header(200);
      header('Content-Type: application/vnd.google-earth.kml+xml; charset=UTF-8');
      echo '<?xml version="1.0" encoding="UTF-8"?>' . "\n";
      echo '<kml xmlns="http://www.opengis.net/kml/2.2" xmlns:atom="http://www.w3.org/2005/Atom">' . "\n";
      echo '  <Document>' . "\n";
      echo '    <name>' . self::xml_text($org_name) . '</name>' . "\n";
      echo '    <atom:link href="' . self::xml_url(home_url('/')) . '" />' . "\n";
      foreach ($locs as $loc) {
        $lat = floatval($loc['lat'] ?? 0);
        $lng = floatval($loc['lng'] ?? 0);
        $addr = trim(implode(', ', array_filter([
          $loc['address'] ?? '',
          trim(($loc['postal'] ?? '') . ' ' . ($loc['city'] ?? '')),
          $loc['country'] ?? '',
        ])));
        echo '    <Placemark>' . "\n";
        echo '      <name>' . self::xml_text($loc['name'] ?? $org_name) . '</name>' . "\n";
        echo '      <description>' . self::xml_text(trim($addr . (!empty($loc['phone']) ? ' — ' . $loc['phone'] : ''))) . '</description>' . "\n";
        if ($addr !== '') echo '      <address>' . self::xml_text($addr) . '</address>' . "\n";
        if (!empty($loc['phone'])) echo '      <phoneNumber>' . self::xml_text($loc['phone']) . '</phoneNumber>' . "\n";
        echo '      <Point><coordinates>' . $lng . ',' . $lat . ',0</coordinates></Point>' . "\n";
        echo '    </Placemark>' . "\n";
      }
      echo '  </Document>' . "\n";
      echo '</kml>';
      exit;
    }

    if ($doc === 'sitemap_geo') {
      $locs = $this->get_geo_locations_for_kml();
      if (empty($locs)) return;
      status_header(200);
      header('Content-Type: application/xml; charset=UTF-8');
      echo '<?xml version="1.0" encoding="UTF-8"?>' . "\n";
      echo '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' . "\n";
      echo '  <url><loc>' . self::xml_url(home_url('/locations.kml')) . '</loc></url>' . "\n";
      echo '</urlset>';
      exit;
    }

    if ($doc === 'llms') {
      if (get_option('genuis_seo_llms_enabled', '1') !== '1') return;
      status_header(200);
      header('Content-Type: text/plain; charset=UTF-8');
      $custom = trim((string) get_option('genuis_seo_llms_custom', ''));
      if ($custom !== '') {
        echo $custom . "\n";
        exit;
      }
      echo '# ' . sanitize_text_field(get_bloginfo('name')) . "\n\n";
      $desc = trim((string) get_bloginfo('description'));
      if ($desc !== '') echo '> ' . sanitize_text_field($desc) . "\n\n";
      $types = self::get_sitemap_post_types();
      if (!empty($types)) {
        echo '## Pages principales' . "\n";
        $args = [
          'post_type' => $types,
          'post_status' => 'publish',
          'posts_per_page' => 40,
          'orderby' => 'menu_order date',
          'order' => 'DESC',
          'has_password' => false,
          'meta_query' => [
            'relation' => 'OR',
            ['key' => '_genuis_seo_noindex', 'compare' => 'NOT EXISTS'],
            ['key' => '_genuis_seo_noindex', 'value' => '1', 'compare' => '!='],
          ],
        ];
        $this->apply_woo_sitemap_query_filters($args, $types);
        $pages = get_posts($args);
        $shown = 0;
        foreach ($pages as $p) {
          if ($shown >= 25) break;
          if (!empty($p->post_password) || $this->is_product_excluded_for_sitemap($p->ID, $p->post_type)) continue;
          $plain = class_exists('Genuis_SEO_Internal_Links') ? Genuis_SEO_Internal_Links::extract_plain_text($p) : wp_strip_all_tags($p->post_excerpt ?: $p->post_content);
          $excerpt = wp_trim_words($plain, 18);
          echo '- [' . sanitize_text_field($p->post_title) . '](' . esc_url_raw(get_permalink($p->ID)) . ')';
          if ($excerpt) echo ': ' . sanitize_text_field($excerpt);
          echo "\n";
          $shown++;
        }
      }
      $cats = get_terms(['taxonomy' => ['category', 'product_cat'], 'hide_empty' => true, 'number' => 10]);
      if (!is_wp_error($cats) && !empty($cats)) {
        echo "\n## " . esc_html__('Catégories & Thématiques', 'genuis-seo') . "\n";
        foreach ($cats as $t) {
          if (get_term_meta($t->term_id, '_genuis_seo_term_noindex', true) === '1') continue;
          $tl = get_term_link($t);
          if (!is_wp_error($tl)) echo '- [' . sanitize_text_field($t->name) . '](' . esc_url_raw($tl) . ")\n";
        }
      }
      $locs = $this->get_geo_locations_for_kml();
      if (!empty($locs)) {
        echo "\n## " . esc_html__('Établissements & Localisation', 'genuis-seo') . "\n";
        foreach (array_slice($locs, 0, 10) as $loc) {
          $addr = trim(implode(', ', array_filter([$loc['address'] ?? '', $loc['postal'] ?? '', $loc['city'] ?? '', $loc['country'] ?? ''])));
          echo '- ' . sanitize_text_field($loc['name'] ?? get_bloginfo('name'));
          if ($addr !== '') echo ' — ' . sanitize_text_field($addr);
          if (!empty($loc['phone'])) echo ' (' . sanitize_text_field($loc['phone']) . ')';
          echo "\n";
        }
      }
      echo "\n## Sitemaps\n- " . esc_url_raw(home_url('/sitemap.xml')) . "\n- " . esc_url_raw(home_url('/genuis-sitemap.xml')) . "\n";
      if (!empty($locs)) echo '- ' . esc_url_raw(home_url('/locations.kml')) . "\n";
      exit;
    }
  }

  public function filter_robots_txt($output, $public) {
    $custom = trim((string) get_option('genuis_seo_robots_txt', ''));
    $out = $custom !== '' ? $custom : $output;
    if (get_option('genuis_seo_auto_staging_noindex', '1') === '1' && class_exists('Genuis_SEO_Config') && Genuis_SEO_Config::is_staging_environment()) {
      return "User-agent: *\nDisallow: /\n";
    }
    if ($public && get_option('genuis_seo_sitemap_enabled', '1') === '1' && strpos($out, 'sitemap.xml') === false) {
      $out .= "\nSitemap: " . esc_url_raw(home_url('/sitemap.xml')) . "\n";
    }
    return $out;
  }

  public function shortcode_html_sitemap() {
    $html = '<div class="genuis-html-sitemap">';
    foreach (self::get_sitemap_post_types() as $pt) {
      $pt_obj = get_post_type_object($pt);
      if (!$pt_obj) continue;
      $label = $pt_obj->labels->name ?: ucfirst($pt);
      $items = get_posts([
        'post_type' => $pt,
        'post_status' => 'publish',
        'posts_per_page' => 200,
        'orderby' => 'title',
        'order' => 'ASC',
        'meta_query' => [
          'relation' => 'OR',
          ['key' => '_genuis_seo_noindex', 'compare' => 'NOT EXISTS'],
          ['key' => '_genuis_seo_noindex', 'value' => '1', 'compare' => '!='],
        ],
      ]);
      if (!$items) continue;
      $list = '';
      foreach ($items as $p) {
        if (!empty($p->post_password)) continue;
        $list .= '<li><a href="' . esc_url(get_permalink($p->ID)) . '">' . esc_html(get_the_title($p->ID)) . '</a></li>';
      }
      if ($list !== '') {
        $html .= '<h3>' . esc_html($label) . '</h3><ul>' . $list . '</ul>';
      }
    }
    $html .= '</div>';
    return $html;
  }

  public static function flush_sitemap_caches() {
    global $wpdb;
    update_option('genuis_seo_needs_rewrite_flush', '1', false);
    delete_transient('genuis_seo_img_health_60');
    delete_transient('genuis_seo_migration_sim_cache');
    if (class_exists('Genuis_SEO_Internal_Links') && method_exists('Genuis_SEO_Internal_Links', 'clear_caches')) {
      Genuis_SEO_Internal_Links::clear_caches();
    }
    if (isset($wpdb) && !empty($wpdb->options)) {
      $like = $wpdb->esc_like('_transient_genuis_seo_sitemap_') . '%';
      $like_to = $wpdb->esc_like('_transient_timeout_genuis_seo_sitemap_') . '%';
      $wpdb->query($wpdb->prepare("DELETE FROM {$wpdb->options} WHERE option_name LIKE %s OR option_name LIKE %s", $like, $like_to));
    }
    flush_rewrite_rules(false);
    return true;
  }
}
`;

  const phpSocialSchema = `<?php
if (!defined('ABSPATH')) exit;

class Genuis_SEO_Social_Schema {
  public function __construct() {
    add_action('wp_head', [$this, 'render_webmaster_verifications'], 2);
    add_action('wp_head', [$this, 'render_social_meta'], 6);
    add_action('wp_head', [$this, 'render_schema_graph'], 8);
    add_shortcode('genuis_breadcrumbs', [$this, 'shortcode_breadcrumbs']);
  }

  private function competing_plugin_active() {
    return defined('WPSEO_VERSION') || class_exists('RankMath') || defined('AIOSEO_VERSION');
  }

  private function is_woo_product_page() {
    return class_exists('WooCommerce') && function_exists('is_product') && is_product();
  }

  private function is_woo_shop_page() {
    return class_exists('WooCommerce') && function_exists('is_shop') && is_shop();
  }

  public static function get_paginated_url($base_url) {
    $paged = max(1, intval(get_query_var('paged')), intval(get_query_var('page')));
    if ($paged > 1 && function_exists('get_pagenum_link')) {
      $p = get_pagenum_link($paged, false);
      if (is_string($p) && $p !== '') return $p;
    }
    return $base_url;
  }

  private function fmt($raw, $context = []) {
    return class_exists('Genuis_SEO_Config') ? Genuis_SEO_Config::format_seo_template($raw, $context) : (string) $raw;
  }

  public function render_webmaster_verifications() {
    if (is_admin()) return;
    $tags = [
      'genuis_seo_verify_google' => 'google-site-verification',
      'genuis_seo_verify_bing' => 'msvalidate.01',
      'genuis_seo_verify_yandex' => 'yandex-verification',
      'genuis_seo_verify_pinterest' => 'p:domain_verify',
      'genuis_seo_verify_baidu' => 'baidu-site-verification',
    ];
    foreach ($tags as $opt => $meta_name) {
      $val = trim((string) get_option($opt, ''));
      if ($val !== '') {
        if (preg_match('/content=["\\x27]([^"\\x27]+)["\\x27]/i', $val, $m)) $val = $m[1];
        echo '<meta name="' . esc_attr($meta_name) . '" content="' . esc_attr($val) . '" />' . "\n";
      }
    }
  }

  public function render_social_meta() {
    if ($this->competing_plugin_active()) return;
    $site_name = get_bloginfo('name');
    $locale = str_replace('-', '_', get_locale() ?: 'fr_FR');
    $title = '';
    $desc = '';
    $url = '';
    $img_raw = get_option('genuis_seo_default_og_image', '');
    $img_w = 0;
    $img_h = 0;
    $og_type = 'website';

    if (is_singular()) {
      global $post;
      if (!$post) return;
      $raw_title = get_post_meta($post->ID, '_genuis_seo_og_title', true)
        ?: get_post_meta($post->ID, '_genuis_seo_title', true)
        ?: get_the_title($post->ID);
      $raw_desc = get_post_meta($post->ID, '_genuis_seo_og_desc', true)
        ?: get_post_meta($post->ID, '_genuis_seo_desc', true)
        ?: wp_trim_words(class_exists('Genuis_SEO_Internal_Links') ? Genuis_SEO_Internal_Links::extract_plain_text($post) : wp_strip_all_tags($post->post_excerpt ?: $post->post_content), 24);
      $title = $this->fmt($raw_title, ['post' => $post]);
      $desc = $this->fmt($raw_desc, ['post' => $post]);
      $url = self::get_paginated_url(get_permalink($post->ID));
      $custom_og = trim((string) get_post_meta($post->ID, '_genuis_seo_og_image', true));
      if ($custom_og !== '') {
        $img_raw = $custom_og;
      } else {
        $thumb_id = get_post_thumbnail_id($post->ID);
        if ($thumb_id) {
          $src = wp_get_attachment_image_src($thumb_id, 'large');
          if ($src) {
            $img_raw = $src[0];
            $img_w = intval($src[1]);
            $img_h = intval($src[2]);
          }
        }
      }
      if ($post->post_type === 'post') {
        $og_type = 'article';
      } elseif ($this->is_woo_product_page()) {
        $og_type = 'product';
      }
    } elseif ($this->is_woo_shop_page() && function_exists('wc_get_page_id')) {
      $shop_id = intval(wc_get_page_id('shop'));
      if ($shop_id > 0) {
        $shop_post = get_post($shop_id);
        $title = $this->fmt(get_post_meta($shop_id, '_genuis_seo_og_title', true) ?: get_post_meta($shop_id, '_genuis_seo_title', true) ?: get_the_title($shop_id), ['post' => $shop_post]);
        $desc = $this->fmt(get_post_meta($shop_id, '_genuis_seo_og_desc', true) ?: get_post_meta($shop_id, '_genuis_seo_desc', true) ?: get_bloginfo('description'), ['post' => $shop_post]);
        $url = self::get_paginated_url(get_permalink($shop_id));
        $custom_og = trim((string) get_post_meta($shop_id, '_genuis_seo_og_image', true));
        if ($custom_og !== '') {
          $img_raw = $custom_og;
        } else {
          $thumb_id = get_post_thumbnail_id($shop_id);
          if ($thumb_id) {
            $src = wp_get_attachment_image_src($thumb_id, 'large');
            if ($src) { $img_raw = $src[0]; $img_w = intval($src[1]); $img_h = intval($src[2]); }
          }
        }
      }
    } elseif (is_front_page() || is_home()) {
      $front_id = is_home() ? intval(get_option('page_for_posts', 0)) : intval(get_option('page_on_front', 0));
      if ($front_id > 0) {
        $fp = get_post($front_id);
        $title = $this->fmt(get_post_meta($front_id, '_genuis_seo_og_title', true) ?: get_post_meta($front_id, '_genuis_seo_title', true) ?: get_the_title($front_id), ['post' => $fp]);
        $desc = $this->fmt(get_post_meta($front_id, '_genuis_seo_og_desc', true) ?: get_post_meta($front_id, '_genuis_seo_desc', true) ?: get_bloginfo('description'), ['post' => $fp]);
        $url = self::get_paginated_url(get_permalink($front_id));
        $custom_og = trim((string) get_post_meta($front_id, '_genuis_seo_og_image', true));
        if ($custom_og !== '') $img_raw = $custom_og;
        elseif (has_post_thumbnail($front_id)) {
          $src = wp_get_attachment_image_src(get_post_thumbnail_id($front_id), 'large');
          if ($src) { $img_raw = $src[0]; $img_w = intval($src[1]); $img_h = intval($src[2]); }
        }
      } else {
        $title = $this->fmt(get_option('genuis_seo_home_title', '') ?: $site_name);
        $desc = $this->fmt(get_option('genuis_seo_home_desc', '') ?: get_bloginfo('description'));
        $url = self::get_paginated_url(home_url('/'));
      }
    } elseif (is_category() || is_tag() || is_tax()) {
      $term = get_queried_object();
      if ($term && !is_wp_error($term)) {
        $tpl_t = get_term_meta($term->term_id, '_genuis_seo_term_title', true) ?: get_option('genuis_seo_tpl_tax_title', '');
        $tpl_d = get_term_meta($term->term_id, '_genuis_seo_term_desc', true) ?: get_option('genuis_seo_tpl_tax_desc', '');
        $title = $this->fmt($tpl_t ?: ($term->name . ' %%sep%% %%sitename%% %%page%%'), ['term' => $term]);
        $desc = $this->fmt($tpl_d ?: wp_trim_words(wp_strip_all_tags($term->description ?: ''), 24), ['term' => $term]);
        $tlink = get_term_link($term);
        $url = !is_wp_error($tlink) ? self::get_paginated_url($tlink) : home_url('/');
        $term_og = trim((string) get_term_meta($term->term_id, '_genuis_seo_term_og_image', true));
        if ($term_og !== '') {
          $img_raw = $term_og;
        } elseif ($term->taxonomy === 'product_cat') {
          $tid = intval(get_term_meta($term->term_id, 'thumbnail_id', true));
          if ($tid > 0) {
            $src = wp_get_attachment_image_src($tid, 'large');
            if ($src) { $img_raw = $src[0]; $img_w = intval($src[1]); $img_h = intval($src[2]); }
          }
        }
      }
    } elseif (is_post_type_archive()) {
      $pt = get_queried_object();
      $pt_name = $pt && !empty($pt->labels->name) ? $pt->labels->name : $site_name;
      $title = $this->fmt(get_option('genuis_seo_tpl_archive_title', '') ?: ($pt_name . ' %%sep%% %%sitename%% %%page%%'), ['archive_title' => $pt_name]);
      $desc = $this->fmt(get_option('genuis_seo_tpl_archive_desc', '') ?: ($pt && !empty($pt->description) ? $pt->description : ''), ['archive_title' => $pt_name]);
      $url = self::get_paginated_url(get_post_type_archive_link(get_query_var('post_type')) ?: home_url('/'));
    } elseif (is_author()) {
      $author = get_queried_object();
      $aname = $author && !empty($author->display_name) ? $author->display_name : $site_name;
      $title = $this->fmt(get_option('genuis_seo_tpl_author_title', '') ?: ($aname . ' %%sep%% %%sitename%% %%page%%'), ['author' => $aname]);
      $desc = $author && !empty($author->description) ? wp_trim_words(wp_strip_all_tags($author->description), 24) : '';
      $url = $author ? self::get_paginated_url(get_author_posts_url($author->ID)) : home_url('/');
    } elseif (is_date()) {
      $title = wp_get_document_title();
      $url = self::get_paginated_url(home_url(add_query_arg([], false)));
    } elseif (is_search()) {
      $title = $this->fmt(get_option('genuis_seo_tpl_search_title', '') ?: (__('Recherche', 'genuis-seo') . ' : %%searchphrase%% %%sep%% %%sitename%%'));
      $url = get_search_link();
    } else {
      return;
    }

    $img = ($img_raw && class_exists('Genuis_SEO_Config')) ? Genuis_SEO_Config::resolve_local_url($img_raw) : $img_raw;
    if (!$title || !$url) return;

    echo '<meta property="og:locale" content="' . esc_attr($locale) . '" />' . "\n";
    echo '<meta property="og:type" content="' . esc_attr($og_type) . '" />' . "\n";
    echo '<meta property="og:site_name" content="' . esc_attr($site_name) . '" />' . "\n";
    echo '<meta property="og:title" content="' . esc_attr($title) . '" />' . "\n";
    if ($desc) echo '<meta property="og:description" content="' . esc_attr($desc) . '" />' . "\n";
    echo '<meta property="og:url" content="' . esc_url($url) . '" />' . "\n";
    if ($img) {
      echo '<meta property="og:image" content="' . esc_url($img) . '" />' . "\n";
      if ($img_w > 0 && $img_h > 0) {
        echo '<meta property="og:image:width" content="' . intval($img_w) . '" />' . "\n";
        echo '<meta property="og:image:height" content="' . intval($img_h) . '" />' . "\n";
      }
    }
    if ($og_type === 'article' && is_singular()) {
      global $post;
      if ($post) {
        echo '<meta property="article:published_time" content="' . esc_attr(get_the_date('c', $post)) . '" />' . "\n";
        echo '<meta property="article:modified_time" content="' . esc_attr(get_the_modified_date('c', $post)) . '" />' . "\n";
      }
    }
    if ($og_type === 'product' && $this->is_woo_product_page() && function_exists('wc_get_product')) {
      global $post;
      $product = $post ? wc_get_product($post->ID) : null;
      if ($product) {
        $price = $product->get_price();
        if ($price !== '' && is_numeric($price)) {
          echo '<meta property="product:price:amount" content="' . esc_attr($price) . '" />' . "\n";
          echo '<meta property="product:price:currency" content="' . esc_attr(get_woocommerce_currency()) . '" />' . "\n";
        }
        echo '<meta property="product:availability" content="' . ($product->is_in_stock() ? 'in stock' : 'out of stock') . '" />' . "\n";
      }
    }
    echo '<meta name="twitter:card" content="' . ($img ? 'summary_large_image' : 'summary') . '" />' . "\n";
    echo '<meta name="twitter:title" content="' . esc_attr($title) . '" />' . "\n";
    if ($desc) echo '<meta name="twitter:description" content="' . esc_attr($desc) . '" />' . "\n";
    if ($img) echo '<meta name="twitter:image" content="' . esc_url($img) . '" />' . "\n";
  }

  public static function get_supported_schema_types() {
    return [
      'Article', 'BlogPosting', 'NewsArticle', 'Organization', 'WebSite', 'WebPage', 'LocalBusiness',
      'Service', 'Product', 'FAQPage', 'HowTo', 'Event', 'VideoObject',
      'SoftwareApplication', 'Course', 'Person',
    ];
  }

  public function render_schema_graph() {
    if ($this->competing_plugin_active()) return;
    $home = home_url('/');
    $site_name = get_bloginfo('name');
    $org_name = get_option('genuis_seo_schema_org_name', '') ?: $site_name;
    $org_logo_raw = get_option('genuis_seo_org_logo', '') ?: get_site_icon_url(512);
    $org_logo = ($org_logo_raw && class_exists('Genuis_SEO_Config')) ? Genuis_SEO_Config::resolve_local_url($org_logo_raw) : $org_logo_raw;
    $org_type = get_option('genuis_seo_schema_default_org', 'Organization');
    if (!in_array($org_type, ['Organization', 'LocalBusiness', 'Person'], true)) $org_type = 'Organization';

    $graph = [];
    $org_node = [
      '@type' => $org_type,
      '@id' => $home . '#organization',
      'name' => $org_name,
      'url' => $home,
    ];
    if ($org_logo) {
      $org_node['logo'] = [
        '@type' => 'ImageObject',
        '@id' => $home . '#logo',
        'url' => esc_url_raw($org_logo),
      ];
      $org_node['image'] = ['@id' => $home . '#logo'];
    }
    $same_as_raw = trim((string) get_option('genuis_seo_org_sameas', ''));
    if ($same_as_raw !== '') {
      $same_as = [];
      foreach (preg_split('/[\\r\\n,]+/', $same_as_raw) as $u) {
        $clean_u = esc_url_raw(trim($u), ['http', 'https']);
        if ($clean_u) $same_as[] = $clean_u;
      }
      if (!empty($same_as)) $org_node['sameAs'] = array_values(array_unique($same_as));
    }
    $primary_phone = trim((string) get_option('genuis_seo_local_phone', ''));
    $primary_street = trim((string) get_option('genuis_seo_local_street', ''));
    $primary_city = trim((string) get_option('genuis_seo_local_city', ''));
    $primary_postal = trim((string) get_option('genuis_seo_local_postal', ''));
    $primary_country = trim((string) get_option('genuis_seo_local_country', ''));
    $primary_lat = floatval(get_option('genuis_seo_local_lat', '0'));
    $primary_lng = floatval(get_option('genuis_seo_local_lng', '0'));
    $primary_hours = trim((string) get_option('genuis_seo_local_hours', ''));
    if ($primary_phone !== '') $org_node['telephone'] = $primary_phone;
    if ($primary_street !== '' || $primary_city !== '') {
      $org_node['address'] = array_filter([
        '@type' => 'PostalAddress',
        'streetAddress' => $primary_street ?: null,
        'addressLocality' => $primary_city ?: null,
        'postalCode' => $primary_postal ?: null,
        'addressCountry' => $primary_country ?: null,
      ]);
    }
    if ($org_type === 'LocalBusiness' && ($primary_lat != 0.0 || $primary_lng != 0.0)) {
      $org_node['geo'] = ['@type' => 'GeoCoordinates', 'latitude' => $primary_lat, 'longitude' => $primary_lng];
    }
    if ($org_type === 'LocalBusiness' && $primary_hours !== '') {
      $org_node['openingHours'] = array_values(array_filter(array_map('trim', preg_split('/[\\r\\n]+/', $primary_hours))));
    }
    $graph[] = $org_node;

    $extra_locs = get_option('genuis_seo_local_locations', []);
    if (is_array($extra_locs)) {
      foreach ($extra_locs as $li => $loc) {
        if (!is_array($loc) || empty($loc['name'])) continue;
        $lnode = [
          '@type' => !empty($loc['type']) ? sanitize_text_field($loc['type']) : 'LocalBusiness',
          '@id' => $home . '#location-' . ($li + 1),
          'name' => sanitize_text_field($loc['name']),
          'parentOrganization' => ['@id' => $home . '#organization'],
          'url' => !empty($loc['url']) ? esc_url_raw($loc['url']) : $home,
        ];
        if (!empty($loc['phone'])) $lnode['telephone'] = sanitize_text_field($loc['phone']);
        if (!empty($loc['address']) || !empty($loc['city'])) {
          $lnode['address'] = array_filter([
            '@type' => 'PostalAddress',
            'streetAddress' => !empty($loc['address']) ? sanitize_text_field($loc['address']) : null,
            'addressLocality' => !empty($loc['city']) ? sanitize_text_field($loc['city']) : null,
            'postalCode' => !empty($loc['postal']) ? sanitize_text_field($loc['postal']) : null,
            'addressCountry' => !empty($loc['country']) ? sanitize_text_field($loc['country']) : null,
          ]);
        }
        $llat = isset($loc['lat']) ? floatval($loc['lat']) : 0.0;
        $llng = isset($loc['lng']) ? floatval($loc['lng']) : 0.0;
        if ($llat != 0.0 || $llng != 0.0) {
          $lnode['geo'] = ['@type' => 'GeoCoordinates', 'latitude' => $llat, 'longitude' => $llng];
        }
        if (!empty($loc['hours'])) {
          $lnode['openingHours'] = array_values(array_filter(array_map('trim', preg_split('/[\\r\\n]+/', (string) $loc['hours']))));
        }
        $graph[] = $lnode;
      }
    }

    $website_node = [
      '@type' => 'WebSite',
      '@id' => $home . '#website',
      'url' => $home,
      'name' => $site_name,
      'publisher' => ['@id' => $home . '#organization'],
    ];
    if (get_option('genuis_seo_sitelinks_search', '1') === '1') {
      $website_node['potentialAction'] = [
        '@type' => 'SearchAction',
        'target' => $home . '?s={search_term_string}',
        'query-input' => 'required name=search_term_string',
      ];
    }
    $graph[] = $website_node;

    if (is_singular()) {
      global $post;
      if ($post) {
        $url = get_permalink($post->ID);
        $title = $this->fmt(get_post_meta($post->ID, '_genuis_seo_title', true) ?: get_the_title($post->ID), ['post' => $post]);
        $desc = $this->fmt(get_post_meta($post->ID, '_genuis_seo_desc', true) ?: wp_trim_words(class_exists('Genuis_SEO_Internal_Links') ? Genuis_SEO_Internal_Links::extract_plain_text($post) : wp_strip_all_tags($post->post_excerpt ?: $post->post_content), 24), ['post' => $post]);
        $schema_type = get_post_meta($post->ID, '_genuis_seo_schema_type', true) ?: ($post->post_type === 'post' ? 'Article' : 'WebPage');
        if (!in_array($schema_type, self::get_supported_schema_types(), true)) $schema_type = 'WebPage';
        if ($this->is_woo_product_page()) {
          $schema_type = 'ItemPage';
        }

        // Avoid emitting duplicate standalone Organization or WebSite root nodes; bind cleanly to WebPage + #organization/#website.
        $effective_type = in_array($schema_type, ['Organization', 'WebSite'], true) ? 'WebPage' : $schema_type;
        $page_node = [
          '@type' => $effective_type,
          '@id' => $url . '#primary',
          'url' => $url,
          'name' => $title,
        ];
        if ($schema_type === 'Organization') {
          $page_node['about'] = ['@id' => $home . '#organization'];
          $page_node['mainEntity'] = ['@id' => $home . '#organization'];
        } elseif ($schema_type === 'WebSite') {
          $page_node['isPartOf'] = ['@id' => $home . '#website'];
        }
        if ($desc !== '') $page_node['description'] = $desc;

        $is_creative = in_array($effective_type, ['Article', 'BlogPosting', 'NewsArticle', 'WebPage', 'ItemPage', 'HowTo', 'Course', 'SoftwareApplication', 'VideoObject', 'FAQPage'], true);
        if ($is_creative) {
          $page_node['isPartOf'] = ['@id' => $home . '#website'];
          $page_node['publisher'] = ['@id' => $home . '#organization'];
          $page_node['datePublished'] = get_the_date('c', $post);
          $page_node['dateModified'] = get_the_modified_date('c', $post);
        }
        if ($this->is_woo_product_page()) {
          $page_node['mainEntity'] = ['@id' => $url . '#product'];
        }
        if (in_array($effective_type, ['Article', 'BlogPosting', 'NewsArticle'], true)) {
          $page_node['headline'] = $title;
          $page_node['author'] = ['@type' => 'Person', 'name' => get_the_author_meta('display_name', $post->post_author)];
          $page_node['mainEntityOfPage'] = ['@id' => $url . '#primary'];
        }

        $thumb = get_the_post_thumbnail_url($post->ID, 'large');
        if (!$thumb && preg_match('/<img\\b[^>]*\\bsrc=["\\x27]([^"\\x27]+)["\\x27]/i', (string) $post->post_content, $im)) {
          $thumb = $im[1];
        }
        if (!$thumb) {
          $def_og = get_option('genuis_seo_default_og_image', '');
          if ($def_og) $thumb = class_exists('Genuis_SEO_Config') ? Genuis_SEO_Config::resolve_local_url($def_og) : $def_og;
        }
        if ($thumb) $page_node['image'] = esc_url_raw($thumb);

        $extra = get_post_meta($post->ID, '_genuis_seo_schema_extra', true);
        if (!is_array($extra)) $extra = [];

        if ($effective_type === 'FAQPage') {
          $items = get_post_meta($post->ID, '_genuis_seo_faq_items', true);
          $entities = [];
          if (is_array($items)) {
            foreach ($items as $it) {
              if (!empty($it['q']) && !empty($it['a'])) {
                $entities[] = [
                  '@type' => 'Question',
                  'name' => sanitize_text_field($it['q']),
                  'acceptedAnswer' => ['@type' => 'Answer', 'text' => wp_strip_all_tags($it['a'])],
                ];
              }
            }
          }
          if (empty($entities)) {
            $fq = get_post_meta($post->ID, '_genuis_seo_faq_q', true);
            $fa = get_post_meta($post->ID, '_genuis_seo_faq_a', true);
            if ($fq && $fa) {
              $entities[] = [
                '@type' => 'Question',
                'name' => sanitize_text_field($fq),
                'acceptedAnswer' => ['@type' => 'Answer', 'text' => wp_strip_all_tags($fa)],
              ];
            }
          }
          if (!empty($entities)) $page_node['mainEntity'] = $entities;
        } elseif ($effective_type === 'Event') {
          if (!empty($extra['event_start'])) $page_node['startDate'] = sanitize_text_field($extra['event_start']);
          if (!empty($extra['event_end'])) $page_node['endDate'] = sanitize_text_field($extra['event_end']);
          if (!empty($extra['event_location'])) {
            $page_node['location'] = ['@type' => 'Place', 'name' => sanitize_text_field($extra['event_location']), 'address' => sanitize_text_field($extra['event_location'])];
          }
          $page_node['eventStatus'] = !empty($extra['event_status']) ? sanitize_text_field($extra['event_status']) : 'https://schema.org/EventScheduled';
          $page_node['eventAttendanceMode'] = !empty($extra['event_attendance']) ? sanitize_text_field($extra['event_attendance']) : 'https://schema.org/OfflineEventAttendanceMode';
          $page_node['organizer'] = ['@id' => $home . '#organization'];
          if (isset($extra['event_price']) && $extra['event_price'] !== '') {
            $page_node['offers'] = [
              '@type' => 'Offer',
              'url' => $url,
              'price' => sanitize_text_field($extra['event_price']),
              'priceCurrency' => !empty($extra['event_currency']) ? strtoupper(sanitize_text_field($extra['event_currency'])) : 'EUR',
              'availability' => 'https://schema.org/InStock',
            ];
          }
        } elseif ($effective_type === 'VideoObject') {
          if (!empty($extra['video_url'])) $page_node['contentUrl'] = esc_url_raw($extra['video_url']);
          if (!empty($extra['video_embed_url'])) $page_node['embedUrl'] = esc_url_raw($extra['video_embed_url']);
          if (!empty($extra['video_duration'])) $page_node['duration'] = sanitize_text_field($extra['video_duration']);
          $page_node['uploadDate'] = !empty($extra['video_upload']) ? sanitize_text_field($extra['video_upload']) : get_the_date('c', $post);
          if ($thumb) $page_node['thumbnailUrl'] = esc_url_raw($thumb);
        } elseif ($effective_type === 'HowTo') {
          if (!empty($extra['howto_steps'])) {
            $lines = array_values(array_filter(array_map('trim', preg_split('/\\r\\n|\\r|\\n/', (string) $extra['howto_steps']))));
            $steps = [];
            foreach ($lines as $idx => $line) {
              $steps[] = ['@type' => 'HowToStep', 'position' => $idx + 1, 'name' => sanitize_text_field($line), 'text' => sanitize_text_field($line)];
            }
            if (!empty($steps)) $page_node['step'] = $steps;
          }
          if (!empty($extra['howto_time'])) $page_node['totalTime'] = sanitize_text_field($extra['howto_time']);
        } elseif ($effective_type === 'Course') {
          $page_node['provider'] = [
            '@type' => 'Organization',
            'name' => !empty($extra['course_provider']) ? sanitize_text_field($extra['course_provider']) : $org_name,
          ];
        } elseif ($effective_type === 'SoftwareApplication') {
          $page_node['applicationCategory'] = !empty($extra['app_category']) ? sanitize_text_field($extra['app_category']) : 'BusinessApplication';
          $page_node['operatingSystem'] = !empty($extra['app_os']) ? sanitize_text_field($extra['app_os']) : 'Web, WordPress';
          if (isset($extra['app_price']) && $extra['app_price'] !== '') {
            $page_node['offers'] = ['@type' => 'Offer', 'price' => sanitize_text_field($extra['app_price']), 'priceCurrency' => 'EUR'];
          }
        } elseif ($effective_type === 'Service') {
          $page_node['serviceType'] = !empty($extra['service_type']) ? sanitize_text_field($extra['service_type']) : $title;
          $page_node['provider'] = ['@id' => $home . '#organization'];
          if (!empty($extra['service_area'])) $page_node['areaServed'] = sanitize_text_field($extra['service_area']);
          if (isset($extra['service_price']) && $extra['service_price'] !== '') {
            $page_node['offers'] = [
              '@type' => 'Offer',
              'url' => $url,
              'price' => sanitize_text_field($extra['service_price']),
              'priceCurrency' => !empty($extra['service_currency']) ? strtoupper(sanitize_text_field($extra['service_currency'])) : 'EUR',
            ];
          }
        } elseif ($effective_type === 'Product' && !$this->is_woo_product_page()) {
          if (!empty($extra['product_brand'])) {
            $page_node['brand'] = ['@type' => 'Brand', 'name' => sanitize_text_field($extra['product_brand'])];
          }
          if (!empty($extra['product_sku'])) {
            $page_node['sku'] = sanitize_text_field($extra['product_sku']);
          }
          if (isset($extra['product_price']) && $extra['product_price'] !== '') {
            $page_node['offers'] = [
              '@type' => 'Offer',
              'url' => $url,
              'price' => sanitize_text_field($extra['product_price']),
              'priceCurrency' => !empty($extra['product_currency']) ? strtoupper(sanitize_text_field($extra['product_currency'])) : 'EUR',
              'availability' => !empty($extra['product_availability']) ? esc_url_raw($extra['product_availability']) : 'https://schema.org/InStock',
            ];
          }
          if (!empty($extra['product_rating']) && !empty($extra['product_review_count'])) {
            $page_node['aggregateRating'] = [
              '@type' => 'AggregateRating',
              'ratingValue' => floatval($extra['product_rating']),
              'reviewCount' => max(1, intval($extra['product_review_count'])),
            ];
          }
        } elseif ($effective_type === 'LocalBusiness') {
          if (!empty($extra['lb_phone'])) $page_node['telephone'] = sanitize_text_field($extra['lb_phone']);
          if (!empty($extra['lb_address'])) $page_node['address'] = ['@type' => 'PostalAddress', 'streetAddress' => sanitize_text_field($extra['lb_address'])];
          if (!empty($extra['lb_price_range'])) $page_node['priceRange'] = sanitize_text_field($extra['lb_price_range']);
          if (!empty($extra['lb_lat']) && !empty($extra['lb_lng'])) {
            $page_node['geo'] = ['@type' => 'GeoCoordinates', 'latitude' => floatval($extra['lb_lat']), 'longitude' => floatval($extra['lb_lng'])];
          }
          if (!empty($extra['lb_hours'])) {
            $page_node['openingHours'] = array_values(array_filter(array_map('trim', preg_split('/[\\r\\n]+/', (string) $extra['lb_hours']))));
          }
        } elseif ($effective_type === 'Person') {
          if (!empty($extra['person_job'])) $page_node['jobTitle'] = sanitize_text_field($extra['person_job']);
        }
        $graph[] = $page_node;

        if ($this->is_woo_product_page() && class_exists('Genuis_SEO_WooCommerce')) {
          $product_node = Genuis_SEO_WooCommerce::build_product_node($post->ID);
          if ($product_node) $graph[] = $product_node;
        }
      }
    } elseif (is_category() || is_tag() || is_tax() || is_post_type_archive() || $this->is_woo_shop_page()) {
      global $wp_query;
      $col_url = self::get_paginated_url(home_url(add_query_arg([], false)));
      $col_name = wp_get_document_title();
      $list_items = [];
      if (!empty($wp_query->posts)) {
        foreach (array_slice($wp_query->posts, 0, 10) as $idx => $ap) {
          $list_items[] = [
            '@type' => 'ListItem',
            'position' => $idx + 1,
            'url' => get_permalink($ap->ID),
            'name' => get_the_title($ap->ID),
          ];
        }
      }
      $col_node = [
        '@type' => 'CollectionPage',
        '@id' => esc_url_raw($col_url) . '#collection',
        'url' => esc_url_raw($col_url),
        'name' => $col_name,
        'isPartOf' => ['@id' => $home . '#website'],
      ];
      if (!empty($list_items)) {
        $col_node['mainEntity'] = ['@type' => 'ItemList', 'itemListElement' => $list_items];
      }
      $graph[] = $col_node;
    }

    $crumbs = $this->build_breadcrumb_items();
    if (count($crumbs) >= 2) {
      $list = [];
      foreach ($crumbs as $i => $c) {
        $list[] = ['@type' => 'ListItem', 'position' => $i + 1, 'name' => $c['name'], 'item' => $c['url']];
      }
      $current_url = is_singular() ? get_permalink() : self::get_paginated_url(home_url(add_query_arg([], false)));
      $graph[] = ['@type' => 'BreadcrumbList', '@id' => esc_url_raw($current_url) . '#breadcrumbs', 'itemListElement' => $list];
    }

    if (is_singular()) {
      $custom_ld_raw = (string) get_post_meta(get_queried_object_id(), '_genuis_seo_custom_jsonld', true);
      if ($custom_ld_raw !== '') {
        $custom_ld = json_decode($custom_ld_raw, true);
        if (is_array($custom_ld)) {
          if (!empty($custom_ld['@graph']) && is_array($custom_ld['@graph'])) {
            foreach ($custom_ld['@graph'] as $gn) {
              if (is_array($gn)) $graph[] = $gn;
            }
          } elseif (isset($custom_ld[0]) && is_array($custom_ld[0])) {
            foreach ($custom_ld as $gn) {
              if (is_array($gn)) $graph[] = $gn;
            }
          } else {
            unset($custom_ld['@context']);
            $graph[] = $custom_ld;
          }
        }
      }
    }

    $payload = ['@context' => 'https://schema.org', '@graph' => $graph];
    $json = wp_json_encode($payload, JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    if ($json) echo '<script type="application/ld+json">' . $json . '</script>' . "\n";
  }

  private function pick_primary_term($post_id, $taxonomy) {
    $terms = get_the_terms($post_id, $taxonomy);
    if (empty($terms) || is_wp_error($terms)) return null;
    $primary_id = intval(get_post_meta($post_id, '_genuis_seo_primary_cat', true));
    if ($primary_id > 0) {
      foreach ($terms as $t) {
        if (intval($t->term_id) === $primary_id) return $t;
      }
    }
    return reset($terms);
  }

  private function is_breadcrumb_enabled() {
    return get_option('genuis_seo_breadcrumb_enable', '1') === '1';
  }

  private function build_breadcrumb_items($post = null) {
    if (!$this->is_breadcrumb_enabled()) return [];
    $items = [];
    if (get_option('genuis_seo_breadcrumb_show_home', '1') === '1') {
      $home_label = trim((string) get_option('genuis_seo_breadcrumb_home_text', ''));
      if ($home_label === '') {
        $home_label = trim((string) get_option('genuis_seo_breadcrumb_home', ''));
      }
      if ($home_label === '') {
        $home_label = __('Accueil', 'genuis-seo');
      }
      $items[] = ['name' => $home_label, 'url' => home_url('/')];
    }
    if ($post || is_singular()) {
      $p = $post ?: get_queried_object();
      if (!$p || empty($p->ID)) return $items;
      if ($p->post_type === 'post') {
        $cat = $this->pick_primary_term($p->ID, 'category');
        if ($cat) {
          $anc = array_reverse(get_ancestors($cat->term_id, 'category', 'taxonomy'));
          foreach ($anc as $aid) {
            $at = get_term($aid, 'category');
            if ($at && !is_wp_error($at)) $items[] = ['name' => $at->name, 'url' => get_category_link($at->term_id)];
          }
          $items[] = ['name' => $cat->name, 'url' => get_category_link($cat->term_id)];
        }
      } elseif ($p->post_type === 'product' && taxonomy_exists('product_cat')) {
        if (function_exists('wc_get_page_id')) {
          $shop_id = intval(wc_get_page_id('shop'));
          if ($shop_id > 0) $items[] = ['name' => get_the_title($shop_id), 'url' => get_permalink($shop_id)];
        }
        $tcat = $this->pick_primary_term($p->ID, 'product_cat');
        if ($tcat) {
          $anc = array_reverse(get_ancestors($tcat->term_id, 'product_cat', 'taxonomy'));
          foreach ($anc as $aid) {
            $at = get_term($aid, 'product_cat');
            if ($at && !is_wp_error($at)) {
              $al = get_term_link($at);
              if (!is_wp_error($al)) $items[] = ['name' => $at->name, 'url' => $al];
            }
          }
          $tlink = get_term_link($tcat);
          if (!is_wp_error($tlink)) $items[] = ['name' => $tcat->name, 'url' => $tlink];
        }
      } elseif (!empty($p->post_parent)) {
        $ancestors = array_reverse(get_post_ancestors($p->ID));
        foreach ($ancestors as $aid) {
          $items[] = ['name' => get_the_title($aid), 'url' => get_permalink($aid)];
        }
      } else {
        $primary_tax = sanitize_key((string) get_option('genuis_seo_breadcrumb_primary_tax', ''));
        if ($primary_tax !== '' && taxonomy_exists($primary_tax) && is_object_in_taxonomy($p->post_type, $primary_tax)) {
          $pt_term = $this->pick_primary_term($p->ID, $primary_tax);
          if ($pt_term) {
            $anc = array_reverse(get_ancestors($pt_term->term_id, $primary_tax, 'taxonomy'));
            foreach ($anc as $aid) {
              $at = get_term($aid, $primary_tax);
              if ($at && !is_wp_error($at)) {
                $al = get_term_link($at);
                if (!is_wp_error($al)) $items[] = ['name' => $at->name, 'url' => $al];
              }
            }
            $tlink = get_term_link($pt_term);
            if (!is_wp_error($tlink)) $items[] = ['name' => $pt_term->name, 'url' => $tlink];
          }
        }
      }
      $items[] = ['name' => get_the_title($p->ID), 'url' => get_permalink($p->ID)];
      return $items;
    }
    if (is_category() || is_tag() || is_tax()) {
      $term = get_queried_object();
      if ($term && !is_wp_error($term)) {
        if (!empty($term->parent)) {
          $anc = array_reverse(get_ancestors($term->term_id, $term->taxonomy, 'taxonomy'));
          foreach ($anc as $tid) {
            $parent_term = get_term($tid, $term->taxonomy);
            if ($parent_term && !is_wp_error($parent_term)) {
              $plink = get_term_link($parent_term);
              if (!is_wp_error($plink)) $items[] = ['name' => $parent_term->name, 'url' => $plink];
            }
          }
        }
        $tlink = get_term_link($term);
        $items[] = ['name' => $term->name, 'url' => !is_wp_error($tlink) ? $tlink : home_url('/')];
      }
    } elseif ($this->is_woo_shop_page() && function_exists('wc_get_page_id')) {
      $shop_id = intval(wc_get_page_id('shop'));
      if ($shop_id > 0) $items[] = ['name' => get_the_title($shop_id), 'url' => get_permalink($shop_id)];
    } elseif (is_post_type_archive()) {
      $pt = get_queried_object();
      if ($pt && !empty($pt->labels->name)) {
        $items[] = ['name' => $pt->labels->name, 'url' => get_post_type_archive_link($pt->name) ?: home_url('/')];
      }
    } elseif (is_author()) {
      $author = get_queried_object();
      if ($author && !empty($author->display_name)) {
        $items[] = ['name' => $author->display_name, 'url' => get_author_posts_url($author->ID)];
      }
    } elseif (is_search()) {
      $items[] = ['name' => __('Recherche', 'genuis-seo') . ' : ' . get_search_query(), 'url' => get_search_link()];
    }
    return $items;
  }

  public function shortcode_breadcrumbs() {
    if (!$this->is_breadcrumb_enabled()) return '';
    $items = $this->build_breadcrumb_items();
    if (count($items) < 2) return '';
    $sep = trim((string) get_option('genuis_seo_breadcrumb_separator', ''));
    if ($sep === '') {
      $sep = trim((string) get_option('genuis_seo_breadcrumb_sep', '›'));
    }
    if ($sep === '') $sep = '›';
    $parts = [];
    foreach ($items as $i => $item) {
      if ($i === count($items) - 1) {
        $parts[] = '<span aria-current="page">' . esc_html($item['name']) . '</span>';
      } else {
        $parts[] = '<a href="' . esc_url($item['url']) . '">' . esc_html($item['name']) . '</a>';
      }
    }
    return '<nav class="genuis-breadcrumbs" aria-label="Fil d’Ariane">' . implode(' <span aria-hidden="true">' . esc_html($sep) . '</span> ', $parts) . '</nav>';
  }
}
`;

  const phpRedirectsPro = `<?php
if (!defined('ABSPATH')) exit;

class Genuis_SEO_Redirects_Pro {
  public function __construct() {
    add_action('post_updated', [$this, 'auto_redirect_on_slug_change'], 10, 3);
    add_action('admin_post_genuis_export_redirects_csv', [$this, 'handle_export_csv']);
    add_action('admin_post_genuis_export_redirects_htaccess', [$this, 'handle_export_htaccess']);
    add_action('admin_post_genuis_export_redirects_nginx', [$this, 'handle_export_nginx']);
  }

  public static function normalize_target($raw_target) {
    $raw = is_string($raw_target) ? trim($raw_target) : '';
    if ($raw === '') return '';
    if (strpos($raw, '/') === 0 && strpos($raw, '//') !== 0) {
      $stripped = class_exists('Genuis_SEO_Config') ? Genuis_SEO_Config::strip_base_path($raw) : $raw;
      return substr(sanitize_text_field($stripped), 0, 500);
    }
    $url = esc_url_raw($raw, ['http', 'https']);
    if (!$url) return '';
    $home_host = strtolower((string) wp_parse_url(home_url('/'), PHP_URL_HOST));
    $target_host = strtolower((string) wp_parse_url($url, PHP_URL_HOST));
    if ($home_host && $target_host === $home_host) {
      $path = wp_parse_url($url, PHP_URL_PATH) ?: '/';
      if (class_exists('Genuis_SEO_Config')) {
        $path = Genuis_SEO_Config::strip_base_path($path);
      }
      $query = wp_parse_url($url, PHP_URL_QUERY);
      return substr($path . ($query ? ('?' . $query) : ''), 0, 500);
    }
    return substr($url, 0, 500);
  }

  public static function resolve_target($stored_target) {
    $val = is_string($stored_target) ? trim($stored_target) : '';
    if ($val === '') return '';
    if (strpos($val, '/') === 0 && strpos($val, '//') !== 0) {
      return class_exists('Genuis_SEO_Config')
        ? Genuis_SEO_Config::resolve_local_url($val)
        : esc_url_raw(home_url($val), ['http', 'https']);
    }
    return esc_url_raw($val, ['http', 'https']);
  }

  public static function upsert_redirect($data) {
    if (!Genuis_SEO_DB_Schema::tables_ready()) return false;
    global $wpdb;
    $table = $wpdb->prefix . 'genuis_redirects';
    $src = substr(sanitize_text_field((string) ($data['source_path'] ?? '')), 0, 255);
    if ($src === '') return false;
    $is_regex = !empty($data['is_regex']) ? 1 : 0;
    $existing_id = intval($wpdb->get_var($wpdb->prepare(
      "SELECT id FROM {$table} WHERE source_path = %s AND is_regex = %d LIMIT 1",
      $src, $is_regex
    )));
    $row = [
      'source_path' => $src,
      'target_url' => substr((string) ($data['target_url'] ?? ''), 0, 500),
      'status_code' => intval($data['status_code'] ?? 301),
      'is_regex' => $is_regex,
      'category' => substr(sanitize_text_field((string) ($data['category'] ?? 'general')), 0, 64),
      'is_active' => isset($data['is_active']) ? (intval($data['is_active']) ? 1 : 0) : 1,
      'starts_at' => !empty($data['starts_at']) ? sanitize_text_field((string) $data['starts_at']) : null,
      'expires_at' => !empty($data['expires_at']) ? sanitize_text_field((string) $data['expires_at']) : null,
    ];
    if ($existing_id > 0) {
      if (isset($data['hits']) && intval($data['hits']) > 0) {
        $row['hits'] = intval($data['hits']);
      }
      $wpdb->update($table, $row, ['id' => $existing_id]);
      return $existing_id;
    }
    $row['hits'] = max(0, intval($data['hits'] ?? 0));
    $row['created_at'] = current_time('mysql', true);
    $wpdb->insert($table, $row);
    return intval($wpdb->insert_id);
  }

  private static function compute_post_permalink($post_obj) {
    if (!$post_obj || empty($post_obj->ID)) return '';
    $url = get_permalink($post_obj);
    if ($url) return $url;
    if (is_post_type_hierarchical($post_obj->post_type)) {
      return home_url('/' . ltrim(get_page_uri($post_obj), '/') . '/');
    }
    return home_url('/' . ltrim($post_obj->post_name, '/') . '/');
  }

  public function auto_redirect_on_slug_change($post_id, $post_after, $post_before) {
    if (get_option('genuis_seo_auto_slug_redirect', '1') !== '1') return;
    if (wp_is_post_revision($post_id) || wp_is_post_autosave($post_id)) return;
    if ($post_after->post_status !== 'publish' || $post_before->post_status !== 'publish') return;
    if (!is_post_type_viewable($post_after->post_type)) return;
    if ($post_after->post_name === $post_before->post_name && intval($post_after->post_parent) === intval($post_before->post_parent)) return;

    $old_url = self::compute_post_permalink($post_before);
    $old_rel = self::normalize_target($old_url);
    $old_path = wp_parse_url($old_rel, PHP_URL_PATH) ?: $old_rel;
    $new_url = get_permalink($post_id);
    $new_rel = self::normalize_target($new_url);
    $new_path = wp_parse_url($new_rel, PHP_URL_PATH) ?: $new_rel;
    if (!$old_path || !$new_rel || rtrim($old_path, '/') === rtrim($new_path, '/')) return;

    self::upsert_redirect([
      'source_path' => substr($old_path, 0, 255),
      'target_url' => substr($new_rel, 0, 500),
      'status_code' => 301,
      'is_regex' => 0,
      'category' => 'auto-slug',
      'is_active' => 1,
    ]);
  }

  public static function delimit_regex($pattern) {
    $escaped = preg_replace('/(?<!\\\\\\\\)#/', '\\\\#', trim((string) $pattern));
    return '#' . $escaped . '#i';
  }

  public static function validate_safe_regex($pattern) {
    $pattern = is_string($pattern) ? trim($pattern) : '';
    if ($pattern === '' || strlen($pattern) > 180) return false;
    if (preg_match('/\\([^)]*[+*][^)]*\\)[+*]/', $pattern)) return false;
    if (preg_match('/\\([^)]*\\|[^)]*\\)[+*]/', $pattern)) return false;
    if (preg_match('/\\{\\d+,\\d*\\}[+*]/', $pattern)) return false;
    $delimited = self::delimit_regex($pattern);
    $ok = @preg_match($delimited, '');
    return $ok !== false;
  }

  public static function match_redirect_for_path($uri_path, $raw_request_uri = '') {
    if (!Genuis_SEO_DB_Schema::tables_ready()) return null;
    global $wpdb;
    $table = $wpdb->prefix . 'genuis_redirects';
    $now = current_time('mysql', true);
    $rel_path = class_exists('Genuis_SEO_Config') ? Genuis_SEO_Config::strip_base_path($uri_path) : $uri_path;
    $no_slash = ($rel_path === '/') ? '/' : rtrim($rel_path, '/');
    $with_slash = ($rel_path === '/') ? '/' : ($no_slash . '/');

    $candidates = [$rel_path, $no_slash, $with_slash, $uri_path];
    if ($raw_request_uri !== '' && strpos($raw_request_uri, '?') !== false) {
      $full_rel = class_exists('Genuis_SEO_Config') ? Genuis_SEO_Config::strip_base_path($raw_request_uri) : $raw_request_uri;
      $q_part = strstr($raw_request_uri, '?');
      $q_candidates = [
        $full_rel,
        $no_slash . $q_part,
        $with_slash . $q_part,
      ];
      $placeholders = implode(', ', array_fill(0, count($q_candidates), '%s'));
      $params = array_merge($q_candidates, [$now, $now]);
      $exact_q = $wpdb->get_row($wpdb->prepare(
        "SELECT id, source_path, target_url, status_code, is_regex FROM {$table}
         WHERE is_regex = 0 AND is_active = 1 AND source_path IN ({$placeholders})
         AND (starts_at IS NULL OR starts_at <= %s) AND (expires_at IS NULL OR expires_at >= %s)
         ORDER BY id ASC LIMIT 1",
        ...$params
      ));
      if ($exact_q) return $exact_q;
    }

    $candidates = array_values(array_unique(array_filter($candidates)));
    if (!empty($candidates)) {
      $placeholders = implode(', ', array_fill(0, count($candidates), '%s'));
      $params = array_merge($candidates, [$now, $now]);
      $exact = $wpdb->get_row($wpdb->prepare(
        "SELECT id, source_path, target_url, status_code, is_regex FROM {$table}
         WHERE is_regex = 0 AND is_active = 1 AND source_path IN ({$placeholders})
         AND (starts_at IS NULL OR starts_at <= %s) AND (expires_at IS NULL OR expires_at >= %s)
         ORDER BY id ASC LIMIT 1",
        ...$params
      ));
      if ($exact) return $exact;
    }

    $regex_rows = $wpdb->get_results($wpdb->prepare(
      "SELECT id, source_path, target_url, status_code, is_regex FROM {$table}
       WHERE is_regex = 1 AND is_active = 1
       AND (starts_at IS NULL OR starts_at <= %s) AND (expires_at IS NULL OR expires_at >= %s)
       ORDER BY id ASC LIMIT 100",
      $now, $now
    ));
    if (!$regex_rows) return null;
    $full_match_target = ($raw_request_uri !== '')
      ? (class_exists('Genuis_SEO_Config') ? Genuis_SEO_Config::strip_base_path($raw_request_uri) : $raw_request_uri)
      : $rel_path;
    foreach ($regex_rows as $r) {
      if (!self::validate_safe_regex($r->source_path)) continue;
      $delimited = self::delimit_regex($r->source_path);
      if (@preg_match($delimited, $full_match_target) || @preg_match($delimited, $rel_path)) {
        return $r;
      }
    }
    return null;
  }

  public static function resolve_effective_target($redirect_row, $request_path) {
    if (empty($redirect_row->target_url)) return '';
    $raw_target = (string) $redirect_row->target_url;
    $rel_path = class_exists('Genuis_SEO_Config') ? Genuis_SEO_Config::strip_base_path($request_path) : $request_path;
    if (!empty($redirect_row->is_regex) && self::validate_safe_regex($redirect_row->source_path)) {
      $delimited = self::delimit_regex($redirect_row->source_path);
      $replaced = @preg_replace($delimited, $raw_target, $rel_path, 1);
      if (is_string($replaced) && $replaced !== '') {
        $raw_target = $replaced;
      }
    }
    return self::resolve_target($raw_target);
  }

  public static function detect_redirect_conflict($src, $dst, $is_regex = 0, $exclude_id = 0) {
    if ($is_regex || !$dst) return '';
    $resolved = self::resolve_target($dst);
    $dst_raw_path = wp_parse_url($resolved, PHP_URL_PATH) ?: '/';
    $dst_path = class_exists('Genuis_SEO_Config') ? Genuis_SEO_Config::strip_base_path($dst_raw_path) : $dst_raw_path;
    $dst_query = wp_parse_url($resolved, PHP_URL_QUERY);
    $src_path_only = wp_parse_url($src, PHP_URL_PATH) ?: $src;
    $src_query = wp_parse_url($src, PHP_URL_QUERY);
    $src_norm = class_exists('Genuis_SEO_Config') ? Genuis_SEO_Config::strip_base_path($src_path_only) : $src_path_only;
    if ($dst_query === $src_query && rtrim($dst_path, '/') === rtrim($src_norm, '/')) {
      return __('Boucle détectée : source et destination identiques.', 'genuis-seo');
    }
    if (Genuis_SEO_DB_Schema::tables_ready()) {
      global $wpdb;
      $table = $wpdb->prefix . 'genuis_redirects';
      $no_s = ($dst_path === '/') ? '/' : rtrim($dst_path, '/');
      $with_s = ($dst_path === '/') ? '/' : ($no_s . '/');
      $hop = $wpdb->get_row($wpdb->prepare(
        "SELECT id, target_url FROM {$table} WHERE is_regex = 0 AND is_active = 1 AND id != %d AND source_path IN (%s, %s) LIMIT 1",
        intval($exclude_id), $no_s, $with_s
      ));
      if ($hop) {
        return sprintf(__('Chaîne de redirection détectée : la cible %s redirige déjà vers %s.', 'genuis-seo'), $dst_path, $hop->target_url);
      }
      // Multi-hop DFS cycle detection (up to 16 hops)
      $src_canon = ($src_norm === '/') ? '/' : rtrim($src_norm, '/');
      $visited = [$src_canon => true];
      $cur_dst = $dst_path;
      for ($step = 0; $step < 16; $step++) {
        $c_no = ($cur_dst === '/') ? '/' : rtrim($cur_dst, '/');
        $c_with = ($cur_dst === '/') ? '/' : ($c_no . '/');
        if (isset($visited[$c_no])) {
          return sprintf(__('Boucle indirecte détectée : la chaîne de redirection revient vers %s.', 'genuis-seo'), $c_no);
        }
        $visited[$c_no] = true;
        $next = $wpdb->get_row($wpdb->prepare(
          "SELECT target_url FROM {$table} WHERE is_regex = 0 AND is_active = 1 AND id != %d AND source_path IN (%s, %s) LIMIT 1",
          intval($exclude_id), $c_no, $c_with
        ));
        if (!$next || empty($next->target_url)) break;
        $n_res = self::resolve_target($next->target_url);
        $n_raw = wp_parse_url($n_res, PHP_URL_PATH) ?: '/';
        $cur_dst = class_exists('Genuis_SEO_Config') ? Genuis_SEO_Config::strip_base_path($n_raw) : $n_raw;
      }
    }
    return '';
  }

  public static function csv_safe_cell($value) {
    if (class_exists('Genuis_SEO_Config')) return Genuis_SEO_Config::csv_safe_cell($value);
    $s = (string) $value;
    if ($s !== '' && preg_match('/^[=+\\-@\\t\\r]/', $s)) {
      return "'" . $s;
    }
    return $s;
  }

  public function handle_export_csv() {
    if (!current_user_can('manage_options') && !current_user_can('genuis_seo_manage_settings') && !current_user_can('genuis_seo_manage_redirects')) wp_die('Forbidden');
    check_admin_referer('gs_admin_actions');
    global $wpdb;
    $rows = $wpdb->get_results("SELECT source_path, target_url, status_code, is_regex, category, is_active, starts_at, expires_at, hits FROM {$wpdb->prefix}genuis_redirects ORDER BY id DESC", ARRAY_A) ?: [];
    header('Content-Type: text/csv; charset=UTF-8');
    header('Content-Disposition: attachment; filename="genuis-redirects.csv"');
    $out = fopen('php://output', 'w');
    fputcsv($out, ['source_path', 'target_url', 'status_code', 'is_regex', 'category', 'is_active', 'starts_at', 'expires_at', 'hits']);
    foreach ($rows as $row) {
      fputcsv($out, [
        self::csv_safe_cell($row['source_path'] ?? ''),
        self::csv_safe_cell($row['target_url'] ?? ''),
        intval($row['status_code'] ?? 301),
        intval($row['is_regex'] ?? 0),
        self::csv_safe_cell($row['category'] ?? 'general'),
        intval($row['is_active'] ?? 1),
        self::csv_safe_cell($row['starts_at'] ?? ''),
        self::csv_safe_cell($row['expires_at'] ?? ''),
        intval($row['hits'] ?? 0),
      ]);
    }
    fclose($out);
    exit;
  }

  public function handle_export_htaccess() {
    if (!current_user_can('manage_options') && !current_user_can('genuis_seo_manage_settings') && !current_user_can('genuis_seo_manage_redirects')) wp_die('Forbidden');
    check_admin_referer('gs_admin_actions');
    global $wpdb;
    $rows = $wpdb->get_results("SELECT source_path, target_url, status_code, is_regex FROM {$wpdb->prefix}genuis_redirects WHERE is_active = 1 ORDER BY id ASC", ARRAY_A) ?: [];
    $esc_apache_dst = function ($u) {
      $clean = str_replace(["\\r", "\\n", "\\0", '"'], '', (string) $u);
      return str_replace(' ', '%20', $clean);
    };
    $lines = ['# BEGIN Genuis SEO Redirects', '<IfModule mod_rewrite.c>', 'RewriteEngine On'];
    foreach ($rows as $r) {
      $src = str_replace(["\\r", "\\n", "\\0"], '', (string) $r['source_path']);
      $dst = $esc_apache_dst($r['target_url']);
      $code = intval($r['status_code']);
      if (empty($r['is_regex']) && strpos($src, '?') !== false) {
        list($src_path, $src_qs) = explode('?', $src, 2);
        $pat = '^' . str_replace(' ', '\\\\ ', preg_quote(ltrim($src_path, '/'), '/')) . '/?$';
        $lines[] = 'RewriteCond %{QUERY_STRING} ^' . str_replace(' ', '\\\\ ', preg_quote($src_qs, '/')) . '$ [NC]';
        if ($code === 410 || $code === 451) {
          $lines[] = 'RewriteRule "' . $pat . '" - [R=' . $code . ',L]';
        } elseif ($dst !== '') {
          $lines[] = 'RewriteRule "' . $pat . '" "' . $dst . '" [R=' . $code . ',L,NE,QSD]';
        }
        continue;
      }
      $pat_raw = !empty($r['is_regex']) ? str_replace('"', '\\\\"', ltrim($src, '^/')) : ('^' . preg_quote(ltrim($src, '/'), '/') . '/?$');
      $pat = str_replace(' ', '\\\\ ', $pat_raw);
      if ($code === 410 || $code === 451) {
        $lines[] = 'RewriteRule "' . $pat . '" - [R=' . $code . ',L]';
      } elseif ($dst !== '') {
        $lines[] = 'RewriteRule "' . $pat . '" "' . $dst . '" [R=' . $code . ',L,NE]';
      }
    }
    $lines[] = '</IfModule>';
    $lines[] = '# END Genuis SEO Redirects';
    header('Content-Type: text/plain; charset=UTF-8');
    header('Content-Disposition: attachment; filename="genuis-redirects.htaccess.txt"');
    echo implode("\\n", $lines) . "\\n";
    exit;
  }

  public function handle_export_nginx() {
    if (!current_user_can('manage_options') && !current_user_can('genuis_seo_manage_settings') && !current_user_can('genuis_seo_manage_redirects')) wp_die('Forbidden');
    check_admin_referer('gs_admin_actions');
    global $wpdb;
    $rows = $wpdb->get_results("SELECT source_path, target_url, status_code, is_regex FROM {$wpdb->prefix}genuis_redirects WHERE is_active = 1 ORDER BY id ASC", ARRAY_A) ?: [];
    $esc_nginx_str = function ($s) {
      $clean = str_replace(["\\r", "\\n", "\\0"], '', (string) $s);
      return str_replace(['\\\\', '"', ';', '{', '}'], ['\\\\\\\\', '\\\\"', '\\\\;', '\\\\{', '\\\\}'], $clean);
    };
    $lines = ['# Genuis SEO Nginx Redirects'];
    foreach ($rows as $r) {
      $src = str_replace(["\\r", "\\n", "\\0"], '', (string) $r['source_path']);
      $dst = str_replace(["\\r", "\\n", "\\0", ';', '{', '}', '"'], '', (string) $r['target_url']);
      $dst = str_replace(' ', '%20', $dst);
      $code = intval($r['status_code']);
      if (empty($r['is_regex']) && strpos($src, '?') !== false) {
        list($src_path, $src_qs) = explode('?', $src, 2);
        $qpat = $esc_nginx_str('^' . preg_quote($src_path, '/') . '\\\\?' . preg_quote($src_qs, '/') . '$');
        $lines[] = 'if ($request_uri ~* "' . $qpat . '") { return ' . $code . (($code === 410 || $code === 451) ? '' : (' "' . $dst . '"')) . '; }';
        continue;
      }
      if ($code === 410 || $code === 451) {
        $op = !empty($r['is_regex']) ? '~*' : '=';
        $loc_src = $esc_nginx_str($src);
        $lines[] = 'location ' . $op . ' "' . $loc_src . '" { return ' . $code . '; }';
      } elseif ($dst !== '') {
        $flag = $code === 301 ? 'permanent' : 'redirect';
        $pat = $esc_nginx_str(!empty($r['is_regex']) ? $src : ('^' . preg_quote($src, '/') . '/?$'));
        $lines[] = 'rewrite "' . $pat . '" "' . $dst . '" ' . $flag . ';';
      }
    }
    header('Content-Type: text/plain; charset=UTF-8');
    header('Content-Disposition: attachment; filename="genuis-redirects.nginx.conf"');
    echo implode("\\n", $lines) . "\\n";
    exit;
  }

  public static function import_csv_content($csv_text) {
    if (!Genuis_SEO_DB_Schema::tables_ready()) return 0;
    $lines = preg_split('/\\r\\n|\\r|\\n/', trim((string) $csv_text));
    $count = 0;
    foreach ($lines as $idx => $line) {
      if ($idx === 0 && stripos($line, 'source_path') !== false) continue;
      if (trim($line) === '') continue;
      $cols = str_getcsv($line);
      if (count($cols) < 2) continue;
      $src = substr(sanitize_text_field(trim($cols[0])), 0, 255);
      $dst = self::normalize_target(trim($cols[1]));
      $code = isset($cols[2]) && in_array(intval($cols[2]), [301, 302, 307, 410, 451], true) ? intval($cols[2]) : 301;
      $is_regex = !empty($cols[3]) && intval($cols[3]) === 1 ? 1 : 0;
      $cat = isset($cols[4]) && trim($cols[4]) !== '' ? sanitize_text_field(trim($cols[4])) : 'csv-import';
      $is_active = isset($cols[5]) && $cols[5] !== '' ? (intval($cols[5]) ? 1 : 0) : 1;
      $starts_at = isset($cols[6]) && trim($cols[6]) !== '' ? sanitize_text_field(trim($cols[6])) : null;
      $expires_at = isset($cols[7]) && trim($cols[7]) !== '' ? sanitize_text_field(trim($cols[7])) : null;
      if (!$src) continue;
      if ($is_regex && !self::validate_safe_regex($src)) continue;
      if (!$is_regex) {
        $src = class_exists('Genuis_SEO_Config') ? Genuis_SEO_Config::strip_base_path('/' . ltrim($src, '/')) : ('/' . ltrim($src, '/'));
      }
      if (!in_array($code, [410, 451], true) && !$dst) continue;
      if (!$is_regex && self::detect_redirect_conflict($src, $dst, 0) !== '') continue;
      if (self::upsert_redirect([
        'source_path' => $src,
        'target_url' => $dst,
        'status_code' => $code,
        'is_regex' => $is_regex,
        'category' => $cat,
        'is_active' => $is_active,
        'starts_at' => $starts_at,
        'expires_at' => $expires_at,
      ])) {
        $count++;
      }
    }
    return $count;
  }

  public static function import_from_third_party($provider = 'auto') {
    if (!Genuis_SEO_DB_Schema::tables_ready()) {
      return ['imported' => 0, 'source' => 'none'];
    }
    global $wpdb;
    $imported = 0;
    $sources = [];

    // 1. Plugin "Redirection" (redirection_items)
    if ($provider === 'auto' || $provider === 'redirection') {
      $red_table = $wpdb->prefix . 'redirection_items';
      if ($wpdb->get_var($wpdb->prepare('SHOW TABLES LIKE %s', $red_table)) === $red_table) {
        $rows = $wpdb->get_results("SELECT url, regex, action_code, action_data, last_count, status FROM {$red_table} WHERE action_type IN ('url', 'error') LIMIT 500", ARRAY_A) ?: [];
        foreach ($rows as $row) {
          $src = trim((string) ($row['url'] ?? ''));
          $is_regex = !empty($row['regex']) ? 1 : 0;
          $code = in_array(intval($row['action_code'] ?? 301), [301, 302, 307, 410, 451], true) ? intval($row['action_code']) : 301;
          $raw_data = $row['action_data'] ?? '';
          $parsed_data = is_serialized($raw_data) ? @unserialize((string) $raw_data, ['allowed_classes' => false]) : null;
          $dst_raw = is_serialized($raw_data) ? (is_array($parsed_data) ? ($parsed_data['url'] ?? '') : '') : (string) $raw_data;
          $dst = self::normalize_target($dst_raw);
          if (!$src || (!in_array($code, [410, 451], true) && !$dst)) continue;
          if ($is_regex && !self::validate_safe_regex($src)) continue;
          if (!$is_regex) {
            $src = class_exists('Genuis_SEO_Config') ? Genuis_SEO_Config::strip_base_path('/' . ltrim($src, '/')) : ('/' . ltrim($src, '/'));
          }
          if (self::upsert_redirect([
            'source_path' => $src,
            'target_url' => $dst,
            'status_code' => $code,
            'is_regex' => $is_regex,
            'category' => 'redirection-import',
            'is_active' => (($row['status'] ?? 'enabled') === 'enabled') ? 1 : 0,
            'hits' => intval($row['last_count'] ?? 0),
          ])) {
            $imported++;
          }
        }
        $sources[] = 'Redirection';
      }
    }

    // 2. Plugin "Simple 301 Redirects" (option 301_redirects)
    if ($provider === 'auto' || $provider === 'simple301') {
      $s301 = get_option('301_redirects', []);
      if (is_array($s301) && !empty($s301)) {
        foreach ($s301 as $src_raw => $dst_raw) {
          $src = '/' . ltrim(trim((string) $src_raw), '/');
          $dst = self::normalize_target((string) $dst_raw);
          if ($src === '/' || !$dst) continue;
          if (self::upsert_redirect([
            'source_path' => $src,
            'target_url' => $dst,
            'status_code' => 301,
            'is_regex' => 0,
            'category' => 'simple301-import',
            'is_active' => 1,
          ])) {
            $imported++;
          }
        }
        $sources[] = 'Simple 301 Redirects';
      }
    }

    // 3. Plugin "Safe Redirect Manager" (CPT redirect_rule)
    if ($provider === 'auto' || $provider === 'srm') {
      $srm_posts = get_posts(['post_type' => 'redirect_rule', 'post_status' => 'publish', 'posts_per_page' => 250]);
      if (!empty($srm_posts)) {
        foreach ($srm_posts as $sp) {
          $src = trim((string) get_post_meta($sp->ID, '_redirect_rule_from', true));
          $dst = self::normalize_target((string) get_post_meta($sp->ID, '_redirect_rule_to', true));
          $code = in_array(intval(get_post_meta($sp->ID, '_redirect_rule_status_code', true)), [301, 302, 307, 410, 451], true)
            ? intval(get_post_meta($sp->ID, '_redirect_rule_status_code', true))
            : 301;
          $is_regex = get_post_meta($sp->ID, '_redirect_rule_from_regex', true) === '1' ? 1 : 0;
          if (!$src || (!in_array($code, [410, 451], true) && !$dst)) continue;
          if ($is_regex && !self::validate_safe_regex($src)) continue;
          if (self::upsert_redirect([
            'source_path' => $is_regex ? $src : ('/' . ltrim($src, '/')),
            'target_url' => $dst,
            'status_code' => $code,
            'is_regex' => $is_regex,
            'category' => 'srm-import',
            'is_active' => 1,
          ])) {
            $imported++;
          }
        }
        $sources[] = 'Safe Redirect Manager';
      }
    }

    return [
      'imported' => $imported,
      'source' => !empty($sources) ? implode(', ', $sources) : __('Aucune source détectée', 'genuis-seo'),
    ];
  }
}
`;

  const phpIndexNow = `<?php
if (!defined('ABSPATH')) exit;

class Genuis_SEO_IndexNow {
  private static $queued_pings = [];
  private static $shutdown_registered = false;

  public function __construct() {
    add_action('transition_post_status', [$this, 'on_publish'], 10, 3);
    add_action('template_redirect', [$this, 'serve_key_file'], 0);
  }

  public static function get_or_create_key() {
    $key = get_option('genuis_seo_indexnow_key', '');
    if (!$key || !preg_match('/^[a-f0-9]{32}$/', $key)) {
      $key = bin2hex(random_bytes(16));
      update_option('genuis_seo_indexnow_key', $key, false);
    }
    return $key;
  }

  public function serve_key_file() {
    $key = get_option('genuis_seo_indexnow_key', '');
    if (!$key) return;
    $req_uri = isset($_SERVER['REQUEST_URI']) && is_string($_SERVER['REQUEST_URI']) ? wp_unslash($_SERVER['REQUEST_URI']) : '';
    $raw_req = wp_parse_url($req_uri, PHP_URL_PATH) ?: '/';
    $rel = class_exists('Genuis_SEO_Config') ? Genuis_SEO_Config::strip_base_path($raw_req) : $raw_req;
    if (rtrim($rel, '/') === '/' . $key . '.txt') {
      header('Content-Type: text/plain; charset=UTF-8');
      echo $key;
      exit;
    }
  }

  public function on_publish($new_status, $old_status, $post) {
    if (class_exists('Genuis_SEO_Config') && Genuis_SEO_Config::is_staging_environment()) return;
    if (!$post || wp_is_post_revision($post->ID) || wp_is_post_autosave($post->ID)) return;
    if (!empty($post->post_password)) return;
    $is_publish = ($new_status === 'publish');
    $is_trashed_pub = ($old_status === 'publish' && $new_status === 'trash');
    if (!$is_publish && !$is_trashed_pub) return;
    $allowed = class_exists('Genuis_SEO_Sitemap_Llms') ? Genuis_SEO_Sitemap_Llms::get_sitemap_post_types() : ['post', 'page', 'product'];
    if (!in_array($post->post_type, $allowed, true)) return;
    // Defer ping until shutdown so metabox save_post writes _genuis_seo_noindex first.
    self::$queued_pings[intval($post->ID)] = $is_trashed_pub ? 'URL_DELETED' : 'URL_UPDATED';
    if (!self::$shutdown_registered) {
      self::$shutdown_registered = true;
      add_action('shutdown', [__CLASS__, 'flush_queued_pings'], 20);
    }
  }

  public static function flush_queued_pings() {
    if (empty(self::$queued_pings)) return;
    $queue = self::$queued_pings;
    self::$queued_pings = [];
    foreach ($queue as $post_id => $action_type) {
      if (get_post_meta($post_id, '_genuis_seo_noindex', true) === '1') continue;
      $url = get_permalink($post_id);
      if (!$url) continue;
      if (get_option('genuis_seo_indexnow_enabled', '1') === '1') {
        self::ping_url($url, false);
      }
      if (get_option('genuis_seo_google_indexing_enabled', '0') === '1' && self::get_google_sa_json() !== '') {
        self::ping_google_indexing($url, $action_type, false);
      }
    }
  }

  public static function get_google_sa_json() {
    return trim((string) get_option('genuis_seo_google_indexing_key', ''));
  }

  private static function append_log($url, $status, $engine = 'IndexNow') {
    $log = get_option('genuis_seo_indexnow_log', []);
    if (!is_array($log)) $log = [];
    array_unshift($log, [
      'url' => esc_url_raw($url),
      'at' => current_time('mysql', true),
      'status' => $status,
      'engine' => $engine,
    ]);
    update_option('genuis_seo_indexnow_log', array_slice($log, 0, 40), false);
  }

  private static function b64url($data) {
    return rtrim(strtr(base64_encode($data), '+/', '-_'), '=');
  }

  private static function get_google_access_token() {
    $cached = get_transient('genuis_seo_gidx_token');
    if (is_string($cached) && $cached !== '') return $cached;
    $raw_json = self::get_google_sa_json();
    if ($raw_json === '' || !function_exists('openssl_sign')) return new WP_Error('gidx_missing', __('Clé JSON Google ou OpenSSL manquante', 'genuis-seo'));
    $sa = json_decode($raw_json, true);
    if (!is_array($sa) || empty($sa['client_email']) || empty($sa['private_key'])) {
      return new WP_Error('gidx_invalid', __('JSON Compte de Service Google invalide', 'genuis-seo'));
    }
    $now = time();
    $header = self::b64url(wp_json_encode(['alg' => 'RS256', 'typ' => 'JWT']));
    $claims = self::b64url(wp_json_encode([
      'iss' => $sa['client_email'],
      'scope' => 'https://www.googleapis.com/auth/indexing',
      'aud' => 'https://oauth2.googleapis.com/token',
      'exp' => $now + 3600,
      'iat' => $now,
    ]));
    $signature = '';
    if (!@openssl_sign($header . '.' . $claims, $signature, $sa['private_key'], OPENSSL_ALGO_SHA256)) {
      return new WP_Error('gidx_sign', __('Signature RSA SHA-256 impossible', 'genuis-seo'));
    }
    $jwt = $header . '.' . $claims . '.' . self::b64url($signature);
    $tok_res = wp_remote_post('https://oauth2.googleapis.com/token', [
      'timeout' => 10,
      'body' => [
        'grant_type' => 'urn:ietf:params:oauth:grant-type:jwt-bearer',
        'assertion' => $jwt,
      ],
    ]);
    if (is_wp_error($tok_res)) return $tok_res;
    $body = json_decode((string) wp_remote_retrieve_body($tok_res), true);
    if (empty($body['access_token'])) {
      return new WP_Error('gidx_oauth', substr((string) wp_remote_retrieve_body($tok_res), 0, 120));
    }
    $ttl = max(300, intval($body['expires_in'] ?? 3600) - 120);
    set_transient('genuis_seo_gidx_token', $body['access_token'], $ttl);
    return $body['access_token'];
  }

  public static function ping_google_indexing($url, $type = 'URL_UPDATED', $blocking = true) {
    $token = self::get_google_access_token();
    if (is_wp_error($token)) {
      $msg = 'error: ' . substr($token->get_error_message(), 0, 80);
      self::append_log($url, $msg, 'Google');
      return false;
    }
    $res = wp_remote_post('https://indexing.googleapis.com/v3/urlNotifications:publish', [
      'timeout' => $blocking ? 10 : 5,
      'blocking' => (bool) $blocking,
      'headers' => [
        'Authorization' => 'Bearer ' . $token,
        'Content-Type' => 'application/json; charset=utf-8',
      ],
      'body' => wp_json_encode([
        'url' => esc_url_raw($url),
        'type' => ($type === 'URL_DELETED') ? 'URL_DELETED' : 'URL_UPDATED',
      ]),
    ]);
    $ok = false;
    if (is_wp_error($res)) {
      $status = 'error: ' . substr($res->get_error_message(), 0, 80);
    } elseif ($blocking) {
      $code = intval(wp_remote_retrieve_response_code($res));
      $ok = ($code >= 200 && $code < 300);
      $status = 'HTTP ' . $code . ($ok ? ' OK' : ' Refusé');
    } else {
      $ok = true;
      $status = 'queued';
    }
    self::append_log($url, $status, 'Google');
    return $ok;
  }

  public static function ping_google_indexing_api($url, $type = 'URL_UPDATED', $blocking = true) {
    return self::ping_google_indexing($url, $type, $blocking);
  }

  public static function ping_url($url, $blocking = false) {
    $key = self::get_or_create_key();
    $host = wp_parse_url(home_url('/'), PHP_URL_HOST);
    if (!$host) return false;
    $endpoint = 'https://api.indexnow.org/indexnow';
    $payload = [
      'host' => $host,
      'key' => $key,
      'keyLocation' => home_url('/' . $key . '.txt'),
      'urlList' => [esc_url_raw($url)],
    ];
    $res = wp_remote_post($endpoint, [
      'timeout' => $blocking ? 8 : 4,
      'blocking' => (bool) $blocking,
      'headers' => ['Content-Type' => 'application/json; charset=utf-8'],
      'body' => wp_json_encode($payload),
    ]);
    $ok = false;
    if (is_wp_error($res)) {
      $status = 'error: ' . substr($res->get_error_message(), 0, 80);
    } elseif ($blocking) {
      $code = intval(wp_remote_retrieve_response_code($res));
      $ok = ($code >= 200 && $code < 300);
      $status = 'HTTP ' . $code . ($ok ? ' OK' : ' Refusé');
    } else {
      $ok = true;
      $status = 'queued';
    }
    self::append_log($url, $status, 'IndexNow');
    return $ok;
  }
}
`;

  const phpImageSeo = `<?php
if (!defined('ABSPATH')) exit;

class Genuis_SEO_Image_SEO {
  public function __construct() {
    add_filter('wp_get_attachment_image_attributes', [$this, 'auto_alt_and_title'], 20, 2);
    add_filter('the_content', [$this, 'inject_missing_alt_in_content'], 25);
  }

  private function fallback_label($attachment = null) {
    if ($attachment && !empty($attachment->post_title)) {
      $clean = trim(str_replace(['-', '_'], ' ', $attachment->post_title));
      if ($clean) return ucfirst($clean);
    }
    return is_singular() ? get_the_title() : get_bloginfo('name');
  }

  public function auto_alt_and_title($attr, $attachment) {
    if (get_option('genuis_seo_auto_image_alt', '1') === '1' && empty($attr['alt'])) {
      $attr['alt'] = sanitize_text_field($this->fallback_label($attachment));
    }
    if (empty($attr['title']) && get_option('genuis_seo_auto_image_title', '0') === '1') {
      $attr['title'] = sanitize_text_field($this->fallback_label($attachment));
    }
    $cls = (string) ($attr['class'] ?? '');
    $is_hero = (!empty($attr['fetchpriority']) && $attr['fetchpriority'] === 'high')
      || strpos($cls, 'custom-logo') !== false
      || strpos($cls, 'wp-post-image') !== false
      || strpos($cls, 'no-lazy') !== false;
    if (empty($attr['loading']) && !$is_hero) {
      $attr['loading'] = 'lazy';
    }
    return $attr;
  }

  public function inject_missing_alt_in_content($content) {
    if (get_option('genuis_seo_auto_image_alt', '1') !== '1' || is_admin() || is_feed()) return $content;
    $fallback = esc_attr(is_singular() ? get_the_title() : get_bloginfo('name'));
    $img_index = 0;
    return preg_replace_callback('/<img\\b([^>]*?)(\\s*\\/?)>/i', function ($m) use ($fallback, &$img_index) {
      $attrs = $m[1];
      $self_close = $m[2];
      if (!preg_match('/\\balt\\s*=/i', $attrs)) {
        $attrs .= ' alt="' . $fallback . '"';
      }
      $is_high_priority = preg_match('/fetchpriority\\s*=\\s*["\\x27]high["\\x27]/i', $attrs) || strpos($attrs, 'no-lazy') !== false;
      if ($img_index === 0) {
        if (!preg_match('/\\bfetchpriority\\s*=/i', $attrs) && !preg_match('/loading\\s*=\\s*["\\x27]lazy["\\x27]/i', $attrs)) {
          $attrs .= ' fetchpriority="high"';
        }
      } elseif (!$is_high_priority && !preg_match('/\\bloading\\s*=/i', $attrs)) {
        $attrs .= ' loading="lazy"';
      }
      $img_index++;
      return '<img' . $attrs . $self_close . '>';
    }, $content);
  }

  public static function bulk_fill_missing_alt_in_db($limit = 200) {
    $attachments = get_posts([
      'post_type' => 'attachment',
      'post_mime_type' => 'image',
      'post_status' => 'inherit',
      'posts_per_page' => intval($limit),
      'meta_query' => [
        'relation' => 'OR',
        ['key' => '_wp_attachment_image_alt', 'compare' => 'NOT EXISTS'],
        ['key' => '_wp_attachment_image_alt', 'value' => '', 'compare' => '='],
      ],
    ]);
    $fixed = 0;
    foreach ($attachments as $att) {
      $label = '';
      if (!empty($att->post_parent)) {
        $parent_title = get_the_title($att->post_parent);
        if ($parent_title) $label = $parent_title;
      }
      if (!$label && !empty($att->post_title)) {
        $label = ucfirst(trim(str_replace(['-', '_'], ' ', $att->post_title)));
      }
      if ($label) {
        update_post_meta($att->ID, '_wp_attachment_image_alt', sanitize_text_field($label));
        $fixed++;
      }
    }
    delete_transient('genuis_seo_img_health_60');
    return $fixed;
  }

  public static function scan_image_health($limit = 60, $force = false) {
    $cache_key = 'genuis_seo_img_health_' . intval($limit);
    if (!$force) {
      $cached = get_transient($cache_key);
      if (is_array($cached)) return $cached;
    }
    $types = class_exists('Genuis_SEO_Sitemap_Llms') ? Genuis_SEO_Sitemap_Llms::get_sitemap_post_types() : ['post', 'page', 'product'];
    if (empty($types)) $types = ['post', 'page'];
    $posts = get_posts(['post_type' => $types, 'post_status' => 'publish', 'posts_per_page' => intval($limit), 'update_post_term_cache' => false]);
    $missing_alt = 0;
    $missing_dims = 0;
    $total = 0;
    foreach ($posts as $p) {
      $html_sources = [(string) $p->post_content];
      $all_meta = get_post_meta($p->ID);
      if (is_array($all_meta)) {
        foreach ($all_meta as $mk => $mvs) {
          if (strpos((string) $mk, '_') === 0 && !in_array($mk, ['_bricks_page_content_2', 'ct_builder_shortcodes', '_et_pb_old_content'], true)) continue;
          foreach ((array) $mvs as $mv) {
            if (is_string($mv) && stripos($mv, '<img') !== false) $html_sources[] = $mv;
          }
        }
      }
      foreach ($html_sources as $src_html) {
        if (preg_match_all('/<img\\b([^>]*)>/i', $src_html, $matches)) {
          foreach ($matches[1] as $attrs) {
            $total++;
            if (!preg_match("/\\balt\\s*=\\s*[\\"'][^\\"']+[\\"']/i", $attrs)) $missing_alt++;
            if (!preg_match('/\\bwidth\\s*=/i', $attrs) || !preg_match('/\\bheight\\s*=/i', $attrs)) $missing_dims++;
          }
        }
      }
      $thumb_id = get_post_thumbnail_id($p->ID);
      if ($thumb_id) {
        $total++;
        if (trim((string) get_post_meta($thumb_id, '_wp_attachment_image_alt', true)) === '') $missing_alt++;
      }
    }
    $res = ['total' => $total, 'missing_alt' => $missing_alt, 'missing_dims' => $missing_dims];
    set_transient($cache_key, $res, 15 * MINUTE_IN_SECONDS);
    return $res;
  }
}
`;

  const phpWooSeo = `<?php
if (!defined('ABSPATH')) exit;

class Genuis_SEO_WooCommerce {
  public function __construct() {
    add_action('wp_head', [$this, 'render_standalone_fallback'], 9);
    add_filter('woocommerce_structured_data_product', [$this, 'maybe_suppress_native_schema'], 99, 2);
    add_action('add_meta_boxes', [$this, 'add_gtin_box']);
    add_action('save_post_product', [$this, 'save_gtin_box']);
  }

  private static function woo_active() {
    return class_exists('WooCommerce') && function_exists('wc_get_product');
  }

  private static function competing_active() {
    return defined('WPSEO_VERSION') || class_exists('RankMath') || defined('AIOSEO_VERSION');
  }

  public function maybe_suppress_native_schema($markup, $product) {
    if (!self::woo_active() || self::competing_active()) return $markup;
    if (function_exists('is_product') && is_product()) {
      return [];
    }
    return $markup;
  }

  public function add_gtin_box() {
    if (!self::woo_active()) return;
    add_meta_box('genuis_woo_seo', __('Genuis SEO — Identifiants Produit (GTIN / Marque / MPN)', 'genuis-seo'), [$this, 'render_gtin_box'], 'product', 'side', 'default');
  }

  public function render_gtin_box($post) {
    wp_nonce_field('genuis_woo_save', 'genuis_woo_nonce');
    $gtin = get_post_meta($post->ID, '_genuis_woo_gtin', true);
    $mpn = get_post_meta($post->ID, '_genuis_woo_mpn', true);
    $brand = get_post_meta($post->ID, '_genuis_woo_brand', true);
    echo '<p><label>GTIN / EAN<br/><input type="text" name="genuis_woo_gtin" value="' . esc_attr($gtin) . '" class="widefat" /></label></p>';
    echo '<p><label>MPN<br/><input type="text" name="genuis_woo_mpn" value="' . esc_attr($mpn) . '" class="widefat" /></label></p>';
    echo '<p><label>' . esc_html__('Marque (laisser vide = taxonomie produit)', 'genuis-seo') . '<br/><input type="text" name="genuis_woo_brand" value="' . esc_attr($brand) . '" class="widefat" /></label></p>';
    echo '<div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:8px;padding-top:8px;border-top:1px solid #e2e8f0;">';
    $wa_attrs = class_exists('Genuis_SEO_Content_Score') ? Genuis_SEO_Content_Score::build_whatsads_boost_attrs($post->ID) : '';
    echo '<button type="button" class="button" data-gseo-open-modal="whatsads"' . $wa_attrs . ' style="border-color:#0d9488;color:#0f766e;">WhatsAds</button>';
    echo '<button type="button" class="button" data-gseo-open-modal="geniis" data-gseo-target-tab="campaigns"' . $wa_attrs . ' style="border-color:#312e81;color:#312e81;">Geniis IA</button>';
    echo '</div>';
  }

  public function save_gtin_box($post_id) {
    $nonce = isset($_POST['genuis_woo_nonce']) && is_string($_POST['genuis_woo_nonce']) ? wp_unslash($_POST['genuis_woo_nonce']) : '';
    if ($nonce === '' || !wp_verify_nonce($nonce, 'genuis_woo_save')) return;
    if (defined('DOING_AUTOSAVE') && DOING_AUTOSAVE) return;
    if (!current_user_can('edit_post', $post_id)) return;
    foreach (['genuis_woo_gtin' => '_genuis_woo_gtin', 'genuis_woo_mpn' => '_genuis_woo_mpn', 'genuis_woo_brand' => '_genuis_woo_brand'] as $field => $meta_key) {
      if (isset($_POST[$field]) && is_string($_POST[$field])) {
        update_post_meta($post_id, $meta_key, sanitize_text_field(wp_unslash($_POST[$field])));
      }
    }
  }

  private static function resolve_product_brand($post_id) {
    $manual = trim((string) get_post_meta($post_id, '_genuis_woo_brand', true));
    if ($manual !== '') return $manual;
    foreach (['product_brand', 'pa_brand', 'pa_marque', 'pwb-brand', 'yith_product_brand', 'berocket_brand'] as $tax) {
      if (!taxonomy_exists($tax)) continue;
      $terms = get_the_terms($post_id, $tax);
      if (!empty($terms) && !is_wp_error($terms)) {
        $first = reset($terms);
        if (!empty($first->name)) return $first->name;
      }
    }
    return get_bloginfo('name');
  }

  private static function build_merchant_return_policy($country) {
    $days = max(0, intval(get_option('genuis_seo_woo_return_days', '14')));
    $fee_mode = (string) get_option('genuis_seo_woo_return_fees', 'free');
    $fee_url = 'https://schema.org/FreeReturn';
    if ($fee_mode === 'customer') $fee_url = 'https://schema.org/ReturnFeesCustomerResponsibility';
    elseif ($fee_mode === 'original') $fee_url = 'https://schema.org/OriginalShippingFees';
    $policy = [
      '@type' => 'MerchantReturnPolicy',
      'applicableCountry' => $country,
      'returnPolicyCategory' => $days > 0 ? 'https://schema.org/MerchantReturnFiniteReturnWindow' : 'https://schema.org/MerchantReturnNotPermitted',
    ];
    if ($days > 0) {
      $policy['merchantReturnDays'] = $days;
      $policy['returnMethod'] = 'https://schema.org/ReturnByMail';
      $policy['returnFees'] = $fee_url;
    }
    $return_url_raw = trim((string) get_option('genuis_seo_woo_merchant_return_url', ''));
    if ($return_url_raw !== '') {
      $resolved_ret = class_exists('Genuis_SEO_Config') ? Genuis_SEO_Config::resolve_local_url($return_url_raw) : esc_url_raw($return_url_raw);
      if ($resolved_ret) $policy['merchantReturnLink'] = $resolved_ret;
    }
    return $policy;
  }

  private static function build_shipping_details($country, $currency) {
    $rate_raw = trim((string) get_option('genuis_seo_woo_shipping_rate', ''));
    if ($rate_raw === '' || !is_numeric($rate_raw)) return null;
    $h_min = max(0, intval(get_option('genuis_seo_woo_handling_days_min', '0')));
    $h_max = max($h_min, intval(get_option('genuis_seo_woo_handling_days_max', '1')));
    $t_min = max(0, intval(get_option('genuis_seo_woo_shipping_days_min', '1')));
    $t_max = max($t_min, intval(get_option('genuis_seo_woo_shipping_days_max', '3')));
    return [
      '@type' => 'OfferShippingDetails',
      'shippingRate' => [
        '@type' => 'MonetaryAmount',
        'value' => strval(floatval($rate_raw)),
        'currency' => $currency,
      ],
      'shippingDestination' => [
        '@type' => 'DefinedRegion',
        'addressCountry' => $country,
      ],
      'deliveryTime' => [
        '@type' => 'ShippingDeliveryTime',
        'handlingTime' => ['@type' => 'QuantitativeValue', 'minValue' => $h_min, 'maxValue' => $h_max, 'unitCode' => 'DAY'],
        'transitTime' => ['@type' => 'QuantitativeValue', 'minValue' => $t_min, 'maxValue' => $t_max, 'unitCode' => 'DAY'],
      ],
    ];
  }

  public static function build_product_node($post_id) {
    if (!self::woo_active() || self::competing_active()) return null;
    $product = wc_get_product($post_id);
    if (!$product) return null;

    $url = get_permalink($post_id);
    $gtin = trim((string) get_post_meta($post_id, '_genuis_woo_gtin', true));
    $mpn = trim((string) get_post_meta($post_id, '_genuis_woo_mpn', true));
    $brand = self::resolve_product_brand($post_id);
    $currency = function_exists('get_woocommerce_currency') ? get_woocommerce_currency() : 'EUR';
    $availability = $product->is_in_stock() ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock';
    $custom_country = strtoupper(trim((string) get_option('genuis_seo_woo_shipping_country', '')));
    $base_country = function_exists('wc_get_base_location') ? (wc_get_base_location()['country'] ?? 'FR') : 'FR';
    $country = preg_match('/^[A-Z]{2}$/', $custom_country) ? $custom_country : $base_country;
    $merchant_enabled = get_option('genuis_seo_woo_merchant_schema', '0') === '1';
    $return_policy = $merchant_enabled ? self::build_merchant_return_policy($country) : null;
    $shipping_details = $merchant_enabled ? self::build_shipping_details($country, $currency) : null;

    $sale_until = '';
    if ($product->is_on_sale()) {
      $sale_dt = $product->get_date_on_sale_to();
      $sale_until = $sale_dt ? $sale_dt->date('Y-m-d') : gmdate('Y-12-31');
    }

    $offers = null;
    $variants = [];
    if ($product->is_type('variable')) {
      $low = $product->get_variation_price('min', true);
      $high = $product->get_variation_price('max', true);
      $children = $product->get_children();
      $offers = [
        '@type' => 'AggregateOffer',
        'url' => $url,
        'priceCurrency' => $currency,
        'offerCount' => max(1, count($children)),
        'availability' => $availability,
      ];
      if ($low !== '' && is_numeric($low)) $offers['lowPrice'] = strval($low);
      if ($high !== '' && is_numeric($high)) $offers['highPrice'] = strval($high);
      if ($return_policy) $offers['hasMerchantReturnPolicy'] = $return_policy;
      if ($shipping_details) $offers['shippingDetails'] = $shipping_details;

      foreach (array_slice($children, 0, 15) as $cid) {
        $var = wc_get_product($cid);
        if (!$var) continue;
        $vp = $var->get_price();
        $v_node = [
          '@type' => 'Product',
          'name' => $var->get_name(),
          'url' => $var->get_permalink(),
        ];
        if ($var->get_sku()) $v_node['sku'] = $var->get_sku();
        if ($vp !== '' && is_numeric($vp)) {
          $v_offer = [
            '@type' => 'Offer',
            'url' => $var->get_permalink(),
            'priceCurrency' => $currency,
            'price' => strval($vp),
            'availability' => $var->is_in_stock() ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock',
          ];
          if ($var->is_on_sale()) {
            $vdt = $var->get_date_on_sale_to();
            $v_offer['priceValidUntil'] = $vdt ? $vdt->date('Y-m-d') : gmdate('Y-12-31');
          }
          if ($return_policy) $v_offer['hasMerchantReturnPolicy'] = $return_policy;
          if ($shipping_details) $v_offer['shippingDetails'] = $shipping_details;
          $v_node['offers'] = $v_offer;
        }
        $variants[] = $v_node;
      }
    } else {
      $price = $product->get_price();
      if ($price !== '' && is_numeric($price)) {
        $offers = [
          '@type' => 'Offer',
          'url' => $url,
          'priceCurrency' => $currency,
          'price' => strval($price),
          'availability' => $availability,
        ];
        if ($sale_until !== '') $offers['priceValidUntil'] = $sale_until;
        if ($return_policy) $offers['hasMerchantReturnPolicy'] = $return_policy;
        if ($shipping_details) $offers['shippingDetails'] = $shipping_details;
      }
    }

    $schema = [
      '@type' => 'Product',
      '@id' => $url . '#product',
      'url' => $url,
      'mainEntityOfPage' => ['@id' => $url . '#primary'],
      'name' => $product->get_name(),
      'description' => wp_strip_all_tags($product->get_short_description() ?: $product->get_description()),
      'brand' => ['@type' => 'Brand', 'name' => $brand],
    ];
    if ($product->get_sku()) $schema['sku'] = $product->get_sku();
    if ($offers) $schema['offers'] = $offers;
    if (!empty($variants)) $schema['hasVariant'] = $variants;
    if ($gtin !== '') $schema['gtin'] = $gtin;
    if ($mpn !== '') $schema['mpn'] = $mpn;

    $rating_count = intval($product->get_rating_count());
    if ($rating_count > 0) {
      $schema['aggregateRating'] = [
        '@type' => 'AggregateRating',
        'ratingValue' => strval($product->get_average_rating()),
        'reviewCount' => $rating_count,
      ];
      $reviews = get_comments([
        'post_id' => $post_id,
        'type' => 'review',
        'status' => 'approve',
        'number' => 5,
      ]);
      if (!empty($reviews)) {
        $rev_nodes = [];
        foreach ($reviews as $rev) {
          $rating = intval(get_comment_meta($rev->comment_ID, 'rating', true));
          $rn = [
            '@type' => 'Review',
            'author' => ['@type' => 'Person', 'name' => $rev->comment_author ?: 'Client'],
            'datePublished' => gmdate('Y-m-d', strtotime($rev->comment_date_gmt . ' UTC')),
            'reviewBody' => wp_strip_all_tags($rev->comment_content),
          ];
          if ($rating >= 1 && $rating <= 5) {
            $rn['reviewRating'] = ['@type' => 'Rating', 'ratingValue' => $rating, 'bestRating' => 5, 'worstRating' => 1];
          }
          $rev_nodes[] = $rn;
        }
        if (!empty($rev_nodes)) $schema['review'] = $rev_nodes;
      }
    }

    $images = [];
    $main_img = get_the_post_thumbnail_url($post_id, 'large');
    if ($main_img) $images[] = esc_url_raw($main_img);
    foreach (array_slice($product->get_gallery_image_ids(), 0, 5) as $gid) {
      $gurl = wp_get_attachment_image_url($gid, 'large');
      if ($gurl) $images[] = esc_url_raw($gurl);
    }
    if (!empty($images)) {
      $schema['image'] = count($images) === 1 ? $images[0] : $images;
    }

    return $schema;
  }

  public static function handle_export_woo_csv() {
    if (!current_user_can('manage_options') && !current_user_can('genuis_seo_manage_settings')) wp_die('Forbidden');
    check_admin_referer('gs_admin_actions');
    $safe = function ($v) {
      if (class_exists('Genuis_SEO_Config')) return Genuis_SEO_Config::csv_safe_cell($v);
      $s = (string) $v;
      return ($s !== '' && preg_match('/^[=+\\-@\\t\\r]/', $s)) ? ("'" . $s) : $s;
    };
    $products = get_posts(['post_type' => 'product', 'post_status' => 'publish', 'posts_per_page' => 1000]);
    header('Content-Type: text/csv; charset=UTF-8');
    header('Content-Disposition: attachment; filename="genuis-woo-identifiers.csv"');
    $out = fopen('php://output', 'w');
    fputcsv($out, ['post_id', 'title', 'sku', 'gtin', 'mpn', 'brand']);
    foreach ($products as $p) {
      $sku = (string) get_post_meta($p->ID, '_sku', true);
      $gtin = (string) get_post_meta($p->ID, '_genuis_woo_gtin', true);
      $mpn = (string) get_post_meta($p->ID, '_genuis_woo_mpn', true);
      $brand = (string) get_post_meta($p->ID, '_genuis_woo_brand', true);
      fputcsv($out, [intval($p->ID), $safe($p->post_title), $safe($sku), $safe($gtin), $safe($mpn), $safe($brand)]);
    }
    fclose($out);
    exit;
  }

  public static function import_woo_csv($csv_text) {
    $lines = preg_split('/\\r\\n|\\r|\\n/', trim((string) $csv_text));
    $updated = 0;
    foreach ($lines as $idx => $line) {
      if ($idx === 0 && stripos($line, 'gtin') !== false) continue;
      if (trim($line) === '') continue;
      $cols = str_getcsv($line);
      if (count($cols) < 5) continue;
      $pid = intval($cols[0]);
      $sku = trim((string) ($cols[2] ?? ''));
      if ($pid <= 0 && $sku !== '' && function_exists('wc_get_product_id_by_sku')) {
        $pid = intval(wc_get_product_id_by_sku($sku));
      }
      if ($pid <= 0 || get_post_type($pid) !== 'product') continue;
      $gtin = sanitize_text_field(trim((string) ($cols[3] ?? '')));
      $mpn = sanitize_text_field(trim((string) ($cols[4] ?? '')));
      $brand = sanitize_text_field(trim((string) ($cols[5] ?? '')));
      update_post_meta($pid, '_genuis_woo_gtin', $gtin);
      update_post_meta($pid, '_genuis_woo_mpn', $mpn);
      update_post_meta($pid, '_genuis_woo_brand', $brand);
      $updated++;
    }
    return $updated;
  }

  public static function import_gtin_csv($csv_text) {
    return self::import_woo_csv($csv_text);
  }

  public function render_standalone_fallback() {
    if (class_exists('Genuis_SEO_Social_Schema')) return;
    if (!self::woo_active() || !function_exists('is_product') || !is_product()) return;
    global $post;
    if (!$post) return;
    $node = self::build_product_node($post->ID);
    if (!$node) return;
    $payload = array_merge(['@context' => 'https://schema.org'], $node);
    $json = wp_json_encode($payload, JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    if ($json) echo '<script type="application/ld+json">' . $json . '</script>' . "\n";
  }
}
`;

  const phpMultilingualRoles = `<?php
if (!defined('ABSPATH')) exit;

class Genuis_SEO_Multilingual_Roles {
  public function __construct() {
    add_action('wp_head', [$this, 'render_hreflang_tags'], 7);
    add_action('init', [$this, 'ensure_role_caps']);
    add_filter('option_page_capability_genuis_seo_group', [$this, 'settings_page_capability']);
    add_filter('option_page_capability_genuis_seo_cookie_group', [$this, 'settings_page_capability']);
    add_filter('option_page_capability_genuis_seo_gidx_group', [$this, 'settings_page_capability']);
  }

  public function settings_page_capability($cap) {
    return current_user_can('manage_options') ? 'manage_options' : 'genuis_seo_manage_settings';
  }

  public static function get_multilingual_status() {
    if (function_exists('pll_get_post_translations') || class_exists('PLL_Frontend_Filters_Links')) {
      return ['active' => true, 'plugin' => 'Polylang', 'delegated' => class_exists('PLL_Frontend_Filters_Links')];
    }
    if (has_filter('wpml_element_trid') || has_action('wp_head', 'wpml_hreflang_head')) {
      return ['active' => true, 'plugin' => 'WPML', 'delegated' => (bool) has_action('wp_head', 'wpml_hreflang_head')];
    }
    if (class_exists('TRP_Translate_Press')) {
      return ['active' => true, 'plugin' => 'TranslatePress', 'delegated' => true];
    }
    if (function_exists('weglot_get_current_language')) {
      return ['active' => true, 'plugin' => 'Weglot', 'delegated' => true];
    }
    return ['active' => false, 'plugin' => 'Standard', 'delegated' => false];
  }

  private function normalize_hreflang_code($raw) {
    $clean = strtolower(str_replace('_', '-', trim((string) $raw)));
    return $clean ?: 'en';
  }

  public function render_hreflang_tags() {
    $ml = self::get_multilingual_status();
    if ($ml['delegated']) return;
    $links = [];
    $default_lang = '';

    $shop_id = (class_exists('WooCommerce') && function_exists('is_shop') && is_shop() && function_exists('wc_get_page_id')) ? intval(wc_get_page_id('shop')) : 0;

    if (is_singular() || $shop_id > 0) {
      global $post;
      $pid = $shop_id > 0 ? $shop_id : ($post ? intval($post->ID) : 0);
      $ptype = $shop_id > 0 ? 'page' : ($post ? $post->post_type : 'page');
      if ($pid <= 0) return;
      if (function_exists('pll_get_post_translations')) {
        $trans = pll_get_post_translations($pid);
        if (is_array($trans) && count($trans) > 1) {
          foreach ($trans as $lang => $tid) {
            $links[$this->normalize_hreflang_code($lang)] = get_permalink($tid);
          }
          $default_lang = function_exists('pll_default_language') ? $this->normalize_hreflang_code(pll_default_language()) : '';
        }
      } elseif (has_filter('wpml_element_trid') && has_filter('wpml_get_element_translations')) {
        $trid = apply_filters('wpml_element_trid', null, $pid, 'post_' . $ptype);
        $trans = $trid ? apply_filters('wpml_get_element_translations', null, $trid, 'post_' . $ptype) : [];
        if (is_array($trans) && count($trans) > 1) {
          foreach ($trans as $lang => $obj) {
            if (!empty($obj->element_id)) $links[$this->normalize_hreflang_code($lang)] = get_permalink(intval($obj->element_id));
          }
          $default_lang = $this->normalize_hreflang_code(apply_filters('wpml_default_language', ''));
        }
      }
    } elseif (is_front_page() || is_home()) {
      if (function_exists('pll_languages_list') && function_exists('pll_home_url')) {
        $langs = pll_languages_list();
        if (is_array($langs) && count($langs) > 1) {
          foreach ($langs as $lang) {
            $links[$this->normalize_hreflang_code($lang)] = pll_home_url($lang);
          }
          $default_lang = function_exists('pll_default_language') ? $this->normalize_hreflang_code(pll_default_language()) : '';
        }
      } elseif (has_filter('wpml_active_languages')) {
        $langs = apply_filters('wpml_active_languages', null, ['skip_missing' => 1]);
        if (is_array($langs) && count($langs) > 1) {
          foreach ($langs as $l) {
            if (!empty($l['url']) && !empty($l['language_code'])) {
              $links[$this->normalize_hreflang_code($l['language_code'])] = $l['url'];
            }
          }
          $default_lang = $this->normalize_hreflang_code(apply_filters('wpml_default_language', ''));
        }
      }
    } elseif (is_category() || is_tag() || is_tax()) {
      $term = get_queried_object();
      if ($term && !is_wp_error($term)) {
        if (function_exists('pll_get_term_translations')) {
          $trans = pll_get_term_translations($term->term_id);
          if (is_array($trans) && count($trans) > 1) {
            foreach ($trans as $lang => $tid) {
              $tl = get_term_link(intval($tid), $term->taxonomy);
              if (!is_wp_error($tl)) $links[$this->normalize_hreflang_code($lang)] = $tl;
            }
            $default_lang = function_exists('pll_default_language') ? $this->normalize_hreflang_code(pll_default_language()) : '';
          }
        } elseif (has_filter('wpml_element_trid') && has_filter('wpml_get_element_translations')) {
          $trid = apply_filters('wpml_element_trid', null, $term->term_id, 'tax_' . $term->taxonomy);
          $trans = $trid ? apply_filters('wpml_get_element_translations', null, $trid, 'tax_' . $term->taxonomy) : [];
          if (is_array($trans) && count($trans) > 1) {
            foreach ($trans as $lang => $obj) {
              if (!empty($obj->element_id)) {
                $tl = get_term_link(intval($obj->element_id), $term->taxonomy);
                if (!is_wp_error($tl)) $links[$this->normalize_hreflang_code($lang)] = $tl;
              }
            }
            $default_lang = $this->normalize_hreflang_code(apply_filters('wpml_default_language', ''));
          }
        }
      }
    } elseif (is_post_type_archive()) {
      if (function_exists('pll_the_languages')) {
        $langs = pll_the_languages(['raw' => 1]);
        if (is_array($langs) && count($langs) > 1) {
          foreach ($langs as $l) {
            if (!empty($l['slug']) && !empty($l['url']) && empty($l['no_translation'])) {
              $links[$this->normalize_hreflang_code($l['slug'])] = $l['url'];
            }
          }
          $default_lang = function_exists('pll_default_language') ? $this->normalize_hreflang_code(pll_default_language()) : '';
        }
      } elseif (has_filter('wpml_active_languages')) {
        $langs = apply_filters('wpml_active_languages', null, ['skip_missing' => 1]);
        if (is_array($langs) && count($langs) > 1) {
          foreach ($langs as $l) {
            if (!empty($l['url']) && !empty($l['language_code'])) {
              $links[$this->normalize_hreflang_code($l['language_code'])] = $l['url'];
            }
          }
          $default_lang = $this->normalize_hreflang_code(apply_filters('wpml_default_language', ''));
        }
      }
    }

    if (empty($links)) return;
    foreach ($links as $lang => $url) {
      echo '<link rel="alternate" hreflang="' . esc_attr($lang) . '" href="' . esc_url($url) . '" />' . "\n";
    }
    $default_url = ($default_lang && !empty($links[$default_lang])) ? $links[$default_lang] : reset($links);
    if ($default_url) {
      echo '<link rel="alternate" hreflang="x-default" href="' . esc_url($default_url) . '" />' . "\n";
    }
  }

  public static function get_seo_caps() {
    return [
      'genuis_seo_edit' => __('Éditer titres/méta & score SEO', 'genuis-seo'),
      'genuis_seo_manage_redirects' => __('Gérer 404 & redirections', 'genuis-seo'),
      'genuis_seo_manage_settings' => __('Administrer réglages & HMAC', 'genuis-seo'),
    ];
  }

  public static function apply_role_caps_map($matrix) {
    global $wp_roles;
    if (!$wp_roles) return;
    foreach ($wp_roles->role_objects as $role_key => $role_obj) {
      if ($role_key === 'administrator') continue;
      foreach (array_keys(self::get_seo_caps()) as $cap) {
        $grant = !empty($matrix[$role_key][$cap]);
        if ($grant && !$role_obj->has_cap($cap)) $role_obj->add_cap($cap);
        if (!$grant && $role_obj->has_cap($cap)) $role_obj->remove_cap($cap);
      }
    }
  }

  public function ensure_role_caps() {
    if (get_option('genuis_seo_roles_version') === GENUIS_SEO_DB_VERSION && get_role('genuis_seo_manager')) {
      return;
    }
    $admin = get_role('administrator');
    if ($admin) {
      foreach (array_keys(self::get_seo_caps()) as $cap) {
        if (!$admin->has_cap($cap)) $admin->add_cap($cap);
      }
    }
    if (!get_role('genuis_seo_manager')) {
      add_role('genuis_seo_manager', 'Genuis SEO Manager', [
        'read' => true,
        'edit_posts' => true,
        'edit_others_posts' => true,
        'edit_published_posts' => true,
        'edit_pages' => true,
        'edit_others_pages' => true,
        'genuis_seo_edit' => true,
        'genuis_seo_manage_redirects' => true,
        'genuis_seo_manage_settings' => true,
      ]);
    }
    $editor = get_role('editor');
    if ($editor && !$editor->has_cap('genuis_seo_edit') && get_option('genuis_seo_roles_init') !== '1') {
      $editor->add_cap('genuis_seo_edit');
      update_option('genuis_seo_roles_init', '1', false);
    }
    update_option('genuis_seo_roles_version', GENUIS_SEO_DB_VERSION, false);
  }
}
`;

  const phpContentScore = `<?php
if (!defined('ABSPATH')) exit;

class Genuis_SEO_Content_Score {
  public function __construct() {
    add_action('add_meta_boxes', [$this, 'add_score_metabox']);
    add_action('save_post', [$this, 'save_focus_keywords']);
    add_action('wp_ajax_genuis_check_cannibalization', [$this, 'ajax_check_cannibalization']);
    add_action('wp_ajax_genuis_get_post_links', [$this, 'ajax_get_post_links']);
    add_action('admin_init', [$this, 'register_list_columns_and_bulk']);
    add_action('quick_edit_custom_box', [$this, 'render_quick_edit_box'], 10, 2);
    add_action('bulk_edit_custom_box', [$this, 'render_bulk_edit_box'], 10, 2);
    add_action('admin_footer-edit.php', [$this, 'render_quick_bulk_js']);
    add_action('init', [$this, 'register_gutenberg_meta']);
    add_action('enqueue_block_editor_assets', [$this, 'enqueue_gutenberg_sidebar']);
  }

  public function register_gutenberg_meta() {
    if (!function_exists('register_post_meta')) return;
    $types = class_exists('Genuis_SEO_Sitemap_Llms') ? Genuis_SEO_Sitemap_Llms::get_sitemap_post_types() : ['post', 'page', 'product'];
    $keys = [
      '_genuis_seo_title' => ['type' => 'string', 'cb' => 'sanitize_text_field'],
      '_genuis_seo_desc' => ['type' => 'string', 'cb' => 'sanitize_textarea_field'],
      '_genuis_seo_focus_keywords' => ['type' => 'string', 'cb' => 'sanitize_text_field'],
      '_genuis_seo_canonical' => ['type' => 'string', 'cb' => 'sanitize_text_field'],
      '_genuis_seo_noindex' => ['type' => 'string', 'cb' => 'sanitize_text_field'],
      '_genuis_seo_nofollow' => ['type' => 'string', 'cb' => 'sanitize_text_field'],
      '_genuis_seo_schema_type' => ['type' => 'string', 'cb' => 'sanitize_text_field'],
      '_genuis_seo_og_title' => ['type' => 'string', 'cb' => 'sanitize_text_field'],
      '_genuis_seo_og_desc' => ['type' => 'string', 'cb' => 'sanitize_textarea_field'],
      '_genuis_seo_og_image' => ['type' => 'string', 'cb' => class_exists('Genuis_SEO_Config') ? ['Genuis_SEO_Config', 'normalize_local_url'] : 'esc_url_raw'],
      '_genuis_seo_primary_cat' => ['type' => 'integer', 'cb' => 'absint'],
      '_genuis_seo_faq_q' => ['type' => 'string', 'cb' => 'sanitize_text_field'],
      '_genuis_seo_faq_a' => ['type' => 'string', 'cb' => 'sanitize_textarea_field'],
    ];
    foreach ($types as $pt) {
      foreach ($keys as $meta_key => $cfg) {
        register_post_meta($pt, $meta_key, [
          'single' => true,
          'type' => $cfg['type'],
          'show_in_rest' => true,
          'sanitize_callback' => $cfg['cb'],
          'auth_callback' => function ($allowed, $key, $post_id) {
            return current_user_can('edit_post', $post_id);
          },
        ]);
      }
      register_post_meta($pt, '_genuis_seo_faq_items', [
        'single' => true,
        'type' => 'array',
        'show_in_rest' => [
          'schema' => [
            'type' => 'array',
            'items' => [
              'type' => 'object',
              'properties' => [
                'q' => ['type' => 'string'],
                'a' => ['type' => 'string'],
              ],
            ],
          ],
        ],
        'sanitize_callback' => function ($val) {
          if (!is_array($val)) return [];
          $out = [];
          foreach (array_slice($val, 0, 30) as $it) {
            if (!is_array($it)) continue;
            $q = sanitize_text_field((string) ($it['q'] ?? ''));
            $a = sanitize_textarea_field((string) ($it['a'] ?? ''));
            if ($q !== '' && $a !== '') $out[] = ['q' => $q, 'a' => $a];
          }
          return $out;
        },
        'auth_callback' => function ($allowed, $key, $post_id) {
          return current_user_can('edit_post', $post_id);
        },
      ]);
      register_post_meta($pt, '_genuis_seo_schema_extra', [
        'single' => true,
        'type' => 'object',
        'show_in_rest' => [
          'schema' => [
            'type' => 'object',
            'additionalProperties' => ['type' => 'string'],
          ],
        ],
        'sanitize_callback' => function ($val) {
          if (!is_array($val)) return [];
          $allowed = [
            'event_start', 'event_end', 'event_location', 'event_price', 'event_currency',
            'video_url', 'video_embed_url', 'video_duration', 'video_upload',
            'howto_time', 'howto_steps', 'course_provider', 'app_category', 'app_os', 'app_price',
            'service_type', 'service_area', 'service_price', 'service_currency',
            'product_brand', 'product_sku', 'product_price', 'product_currency', 'product_rating', 'product_review_count',
            'lb_phone', 'lb_address', 'lb_price_range', 'person_job',
          ];
          $clean = [];
          foreach ($allowed as $ek) {
            if (!isset($val[$ek])) continue;
            $raw = (string) $val[$ek];
            if ($ek === 'howto_steps') $clean[$ek] = sanitize_textarea_field($raw);
            elseif (strpos($ek, '_url') !== false) $clean[$ek] = esc_url_raw($raw);
            else $clean[$ek] = sanitize_text_field($raw);
          }
          return $clean;
        },
        'auth_callback' => function ($allowed, $key, $post_id) {
          return current_user_can('edit_post', $post_id);
        },
      ]);
    }
  }

  public static function get_supported_post_types() {
    $all = get_post_types(['public' => true], 'names');
    unset($all['attachment']);
    $types = array_values($all);
    if (empty($types)) {
      $types = ['post', 'page', 'product'];
    }
    return apply_filters('genuis_seo_supported_post_types', $types);
  }

  public function register_list_columns_and_bulk() {
    $screens = self::get_supported_post_types();
    foreach ($screens as $pt) {
      add_filter("manage_{$pt}_posts_columns", [$this, 'add_seo_columns']);
      add_action("manage_{$pt}_posts_custom_column", [$this, 'render_seo_column'], 10, 2);
    }
    add_filter('post_row_actions', [$this, 'add_whatsads_row_action'], 20, 2);
    add_filter('page_row_actions', [$this, 'add_whatsads_row_action'], 20, 2);
  }

  public static function build_whatsads_boost_attrs($post_id) {
    $post = get_post($post_id);
    if (!$post) return '';
    $title = (string) get_the_title($post_id);
    $url = (string) get_permalink($post_id);
    $excerpt = wp_trim_words(wp_strip_all_tags((string) ($post->post_excerpt ?: $post->post_content)), 24, '…');
    $image = function_exists('get_the_post_thumbnail_url') ? (string) (get_the_post_thumbnail_url($post_id, 'large') ?: '') : '';
    $kw = (string) get_post_meta($post_id, '_genuis_seo_focus_keywords', true);
    $score = self::compute_php_score($post_id);
    $price = '';
    $currency = '';
    if ($post->post_type === 'product' && function_exists('wc_get_product')) {
      $prod = wc_get_product($post_id);
      if ($prod) {
        $price = wp_strip_all_tags((string) $prod->get_price_html());
        if (function_exists('get_woocommerce_currency')) $currency = (string) get_woocommerce_currency();
      }
    }
    return ' data-gseo-post-id="' . intval($post_id) . '"'
      . ' data-gseo-post-type="' . esc_attr($post->post_type) . '"'
      . ' data-gseo-title="' . esc_attr($title) . '"'
      . ' data-gseo-url="' . esc_url($url) . '"'
      . ' data-gseo-excerpt="' . esc_attr($excerpt) . '"'
      . ' data-gseo-image="' . esc_url($image) . '"'
      . ' data-gseo-price="' . esc_attr($price) . '"'
      . ' data-gseo-currency="' . esc_attr($currency) . '"'
      . ' data-gseo-score="' . intval($score) . '"'
      . ' data-gseo-keyword="' . esc_attr($kw) . '"';
  }

  public function add_whatsads_row_action($actions, $post) {
    if (!$post || !is_object($post) || !current_user_can('edit_post', $post->ID)) return $actions;
    $allowed = self::get_supported_post_types();
    if (!in_array($post->post_type, $allowed, true)) return $actions;
    $attrs = self::build_whatsads_boost_attrs($post->ID);
    $actions['genuis_whatsads_boost'] = '<a href="#" data-gseo-open-modal="whatsads"' . $attrs . ' style="color:#0f766e;font-weight:600;">' . esc_html__('Propulser avec WhatsAds', 'genuis-seo') . '</a>';
    $actions['genuis_geniis_studio'] = '<a href="#" data-gseo-open-modal="geniis" data-gseo-target-tab="chat"' . $attrs . ' style="color:#312e81;font-weight:600;">' . esc_html__('GENIIS IA', 'genuis-seo') . '</a>';
    return $actions;
  }

  public function add_seo_columns($cols) {
    $cols['genuis_seo_score'] = __('Score & Index SEO', 'genuis-seo');
    $cols['genuis_seo_details'] = __('Titre & Mot-clé SEO', 'genuis-seo');
    return $cols;
  }

  public static function compute_php_score($post_id) {
    $post = get_post($post_id);
    if (!$post) return 0;
    $kws = trim((string) get_post_meta($post_id, '_genuis_seo_focus_keywords', true));
    $lower_fn = function_exists('mb_strtolower') ? 'mb_strtolower' : 'strtolower';
    $len_fn = function_exists('mb_strlen') ? 'mb_strlen' : 'strlen';
    $primary = $kws !== '' ? $lower_fn(trim(explode(',', $kws)[0])) : '';
    $title = trim((string) get_post_meta($post_id, '_genuis_seo_title', true)) ?: get_the_title($post_id);
    $desc = trim((string) get_post_meta($post_id, '_genuis_seo_desc', true));
    $plain = class_exists('Genuis_SEO_Internal_Links') ? Genuis_SEO_Internal_Links::extract_plain_text($post) : wp_strip_all_tags($post->post_content);
    $words = class_exists('Genuis_SEO_Internal_Links') ? Genuis_SEO_Internal_Links::count_words_unicode($plain) : str_word_count($plain);
    $lt = $lower_fn($title);
    $ld = $lower_fn($desc);
    $lc = $lower_fn($plain);
    $t_len = $len_fn($title);
    $d_len = $len_fn($desc);
    $score = 0;
    if ($primary !== '') $score += 10;
    if ($primary !== '' && (function_exists('mb_strpos') ? mb_strpos($lt, $primary) : strpos($lt, $primary)) !== false) $score += 15;
    if ($t_len >= 30 && $t_len <= 65) $score += 10;
    if ($d_len >= 110 && $d_len <= 165) $score += 10;
    if ($primary !== '' && (function_exists('mb_strpos') ? mb_strpos($ld, $primary) : strpos($ld, $primary)) !== false) $score += 10;
    if ($primary !== '' && (function_exists('mb_strpos') ? mb_strpos(substr($lc, 0, 600), $primary) : strpos(substr($lc, 0, 600), $primary)) !== false) $score += 10;
    if ($words >= 450) $score += 15;
    if (preg_match('/<h[2-3][^>]*>/i', (string) $post->post_content)) $score += 10;
    if (strpos((string) $post->post_content, '<a ') !== false) $score += 10;
    return min(100, $score);
  }

  public function render_seo_column($col, $post_id) {
    if ($col === 'genuis_seo_score') {
      $score = self::compute_php_score($post_id);
      $noindex = get_post_meta($post_id, '_genuis_seo_noindex', true) === '1';
      $color = $score >= 80 ? '#059669' : ($score >= 50 ? '#d97706' : '#dc2626');
      echo '<strong style="color:' . esc_attr($color) . ';font-size:13px;">' . intval($score) . '/100</strong><br/>';
      echo '<span style="font-size:11px;color:' . ($noindex ? '#b91c1c' : '#0f766e') . ';">' . ($noindex ? 'noindex' : 'index') . '</span>';
      if (current_user_can('edit_post', $post_id)) {
        $btn_attrs = self::build_whatsads_boost_attrs($post_id);
        echo '<div style="margin-top:5px;display:flex;flex-wrap:wrap;gap:4px;">';
        echo '<button type="button" class="button button-small" data-gseo-open-modal="whatsads"' . $btn_attrs . ' style="font-size:10.5px;line-height:1.3;min-height:24px;padding:0 7px;color:#0f766e;border-color:#99f6e4;background:#f0fdfa;">' . esc_html__('Propulser avec WhatsAds', 'genuis-seo') . '</button>';
        echo '<button type="button" class="button button-small" data-gseo-open-modal="geniis" data-gseo-target-tab="chat"' . $btn_attrs . ' style="font-size:10.5px;line-height:1.3;min-height:24px;padding:0 7px;color:#312e81;border-color:#c7d2fe;background:#eef2ff;">GENIIS IA</button>';
        echo '</div>';
      }
    } elseif ($col === 'genuis_seo_details') {
      $t = (string) get_post_meta($post_id, '_genuis_seo_title', true);
      $d = (string) get_post_meta($post_id, '_genuis_seo_desc', true);
      $kw = (string) get_post_meta($post_id, '_genuis_seo_focus_keywords', true);
      $ni = get_post_meta($post_id, '_genuis_seo_noindex', true) === '1' ? '1' : '0';
      echo '<div style="font-size:11.5px;line-height:1.35;">';
      echo '<strong>T:</strong> ' . esc_html($t ?: '—') . '<br/>';
      echo '<strong>KW:</strong> ' . esc_html($kw ?: '—');
      echo '<span class="gseo-qe-data" data-title="' . esc_attr($t) . '" data-desc="' . esc_attr($d) . '" data-kw="' . esc_attr($kw) . '" data-noindex="' . esc_attr($ni) . '" style="display:none;"></span>';
      echo '</div>';
    }
  }

  public function render_quick_edit_box($col_name, $post_type) {
    if ($col_name !== 'genuis_seo_details') return;
    wp_nonce_field('genuis_quick_edit_save', 'genuis_quick_edit_nonce');
    ?>
    <fieldset class="inline-edit-col-right" style="margin-top:8px;border-top:1px solid #e2e8f0;padding-top:8px;">
      <div class="inline-edit-col">
        <span class="title" style="width:auto;font-weight:700;color:#0f766e;"><?php echo esc_html__('Genuis SEO (Modification rapide)', 'genuis-seo'); ?></span>
        <label><span class="title"><?php echo esc_html__('Titre SEO', 'genuis-seo'); ?></span><span class="input-text-wrap"><input type="text" name="genuis_seo_title" class="gseo-qe-title" value="" maxlength="70" /></span></label>
        <label><span class="title"><?php echo esc_html__('Méta Desc', 'genuis-seo'); ?></span><span class="input-text-wrap"><input type="text" name="genuis_seo_desc" class="gseo-qe-desc" value="" maxlength="165" /></span></label>
        <label><span class="title"><?php echo esc_html__('Mots-clés', 'genuis-seo'); ?></span><span class="input-text-wrap"><input type="text" name="genuis_seo_focus_keywords" class="gseo-qe-kw" value="" /></span></label>
        <label class="alignleft"><input type="checkbox" name="genuis_seo_noindex" class="gseo-qe-noindex" value="1" /> <span class="checkbox-title">Noindex</span></label>
      </div>
    </fieldset>
    <?php
  }

  public function render_bulk_edit_box($col_name, $post_type) {
    if ($col_name !== 'genuis_seo_details') return;
    ?>
    <fieldset class="inline-edit-col-right">
      <div class="inline-edit-col">
        <span class="title" style="width:auto;font-weight:700;color:#0f766e;"><?php echo esc_html__('Genuis SEO (Édition en masse)', 'genuis-seo'); ?></span>
        <label><span class="title"><?php echo esc_html__('Indexation', 'genuis-seo'); ?></span>
          <select name="genuis_bulk_noindex">
            <option value=""><?php echo esc_html__('— Ne pas modifier —', 'genuis-seo'); ?></option>
            <option value="0"><?php echo esc_html__('Autoriser l’indexation (index)', 'genuis-seo'); ?></option>
            <option value="1"><?php echo esc_html__('Exclure (noindex)', 'genuis-seo'); ?></option>
          </select>
        </label>
        <label><span class="title"><?php echo esc_html__('Mot-clé', 'genuis-seo'); ?></span><span class="input-text-wrap"><input type="text" name="genuis_bulk_focus_kw" value="" placeholder="<?php esc_attr_e('Laisser vide pour conserver', 'genuis-seo'); ?>" /></span></label>
      </div>
    </fieldset>
    <?php
  }

  public function render_quick_bulk_js() {
    ?>
    <script>
    (function($){
      if (typeof inlineEditPost === 'undefined') return;
      var origEdit = inlineEditPost.edit;
      inlineEditPost.edit = function(id) {
        origEdit.apply(this, arguments);
        var postId = typeof id === 'object' ? parseInt(this.getId(id), 10) : parseInt(id, 10);
        if (!postId) return;
        var row = document.getElementById('post-' + postId);
        var editRow = document.getElementById('edit-' + postId);
        if (!row || !editRow) return;
        var dataEl = row.querySelector('.gseo-qe-data');
        if (!dataEl) return;
        var t = editRow.querySelector('.gseo-qe-title');
        var d = editRow.querySelector('.gseo-qe-desc');
        var k = editRow.querySelector('.gseo-qe-kw');
        var ni = editRow.querySelector('.gseo-qe-noindex');
        if (t) t.value = dataEl.getAttribute('data-title') || '';
        if (d) d.value = dataEl.getAttribute('data-desc') || '';
        if (k) k.value = dataEl.getAttribute('data-kw') || '';
        if (ni) ni.checked = dataEl.getAttribute('data-noindex') === '1';
      };
    })(window.jQuery);
    </script>
    <?php
  }

  public function add_score_metabox() {
    $screens = self::get_supported_post_types();
    if (empty($screens)) $screens = ['post', 'page'];
    foreach ($screens as $screen) {
      add_meta_box('genuis_content_score', __('Genuis SEO — Score On-Page (0–100), Schema & Anti-Cannibalisation', 'genuis-seo'), [$this, 'render_box'], $screen, 'normal', 'high');
    }
  }

  public function render_box($post) {
    wp_nonce_field('genuis_score_save', 'genuis_score_nonce');
    $kws = get_post_meta($post->ID, '_genuis_seo_focus_keywords', true) ?: '';
    $schema_type = get_post_meta($post->ID, '_genuis_seo_schema_type', true) ?: ($post->post_type === 'post' ? 'Article' : 'WebPage');
    $extra = get_post_meta($post->ID, '_genuis_seo_schema_extra', true);
    if (!is_array($extra)) $extra = [];
    $primary_cat = intval(get_post_meta($post->ID, '_genuis_seo_primary_cat', true));
    $tax_name = ($post->post_type === 'product' && taxonomy_exists('product_cat')) ? 'product_cat' : 'category';
    $terms = taxonomy_exists($tax_name) ? get_the_terms($post->ID, $tax_name) : [];
    if (is_wp_error($terms) || !is_array($terms)) $terms = [];
    $nonce = wp_create_nonce('genuis_cannibal_nonce');
    $builder_plain = class_exists('Genuis_SEO_Internal_Links') ? Genuis_SEO_Internal_Links::extract_builder_text_only($post->ID) : '';
    ?>
    <div style="font-size:12px;line-height:1.5;">
      <div style="display:flex;gap:12px;flex-wrap:wrap;align-items:center;margin-bottom:10px;">
        <div style="flex:1;min-width:220px;">
          <label><strong><?php echo esc_html__('Mots-clés cibles (jusqu’à 5, séparés par virgule)', 'genuis-seo'); ?></strong></label><br/>
          <input type="text" id="gs-focus-kws" name="genuis_seo_focus_keywords" value="<?php echo esc_attr($kws); ?>" class="large-text" placeholder="<?php esc_attr_e('ex: seo local, agence web', 'genuis-seo'); ?>" />
        </div>
        <div>
          <label><strong><?php echo esc_html__('Type Schema JSON-LD', 'genuis-seo'); ?></strong></label><br/>
          <select id="gs-schema-type-select" name="genuis_seo_schema_type">
            <?php foreach (Genuis_SEO_Social_Schema::get_supported_schema_types() as $st): ?>
              <option value="<?php echo esc_attr($st); ?>" <?php selected($schema_type, $st); ?>><?php echo esc_html($st); ?></option>
            <?php endforeach; ?>
          </select>
        </div>
        <?php if (!empty($terms) && count($terms) > 1): ?>
        <div>
          <label><strong><?php echo esc_html__('Catégorie Principale (Fil d’Ariane & URL)', 'genuis-seo'); ?></strong></label><br/>
          <select name="genuis_seo_primary_cat">
            <option value="0">— <?php echo esc_html__('Par défaut', 'genuis-seo'); ?> —</option>
            <?php foreach ($terms as $t): ?>
              <option value="<?php echo intval($t->term_id); ?>" <?php selected($primary_cat, $t->term_id); ?>><?php echo esc_html($t->name); ?></option>
            <?php endforeach; ?>
          </select>
        </div>
        <?php endif; ?>
        <div style="text-align:center;min-width:90px;padding:8px 12px;border-radius:10px;background:#f1f5f9;border:1px solid #cbd5e1;">
          <div style="font-size:10px;color:#475569;"><?php echo esc_html__('SCORE', 'genuis-seo'); ?></div>
          <div id="gs-score-val" style="font-size:22px;font-weight:800;color:#0d9488;">--</div>
        </div>
      </div>

      <!-- Dynamic Rich Schema Properties -->
      <div id="gs-schema-extra-wrap" style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;padding:10px;margin-bottom:10px;display:none;">
        <div class="gs-schema-group" data-types="Event" style="display:none;gap:8px;flex-wrap:wrap;">
          <input type="text" name="genuis_seo_schema_extra[event_start]" value="<?php echo esc_attr($extra['event_start'] ?? ''); ?>" placeholder="<?php esc_attr_e('Début (YYYY-MM-DDTHH:MM)', 'genuis-seo'); ?>" />
          <input type="text" name="genuis_seo_schema_extra[event_end]" value="<?php echo esc_attr($extra['event_end'] ?? ''); ?>" placeholder="<?php esc_attr_e('Fin (YYYY-MM-DDTHH:MM)', 'genuis-seo'); ?>" />
          <input type="text" name="genuis_seo_schema_extra[event_location]" value="<?php echo esc_attr($extra['event_location'] ?? ''); ?>" placeholder="<?php esc_attr_e('Lieu', 'genuis-seo'); ?>" class="regular-text" />
          <input type="text" name="genuis_seo_schema_extra[event_price]" value="<?php echo esc_attr($extra['event_price'] ?? ''); ?>" placeholder="<?php esc_attr_e('Prix', 'genuis-seo'); ?>" />
          <input type="text" name="genuis_seo_schema_extra[event_currency]" value="<?php echo esc_attr($extra['event_currency'] ?? 'EUR'); ?>" placeholder="<?php esc_attr_e('Devise (EUR)', 'genuis-seo'); ?>" style="width:80px;" />
        </div>
        <div class="gs-schema-group" data-types="VideoObject" style="display:none;gap:8px;flex-wrap:wrap;">
          <input type="url" name="genuis_seo_schema_extra[video_url]" value="<?php echo esc_attr($extra['video_url'] ?? ''); ?>" placeholder="<?php esc_attr_e('URL vidéo MP4', 'genuis-seo'); ?>" class="regular-text" />
          <input type="url" name="genuis_seo_schema_extra[video_embed_url]" value="<?php echo esc_attr($extra['video_embed_url'] ?? ''); ?>" placeholder="<?php esc_attr_e('URL Embed', 'genuis-seo'); ?>" class="regular-text" />
          <input type="text" name="genuis_seo_schema_extra[video_duration]" value="<?php echo esc_attr($extra['video_duration'] ?? ''); ?>" placeholder="<?php esc_attr_e('Durée ISO (PT3M20S)', 'genuis-seo'); ?>" />
          <input type="text" name="genuis_seo_schema_extra[video_upload]" value="<?php echo esc_attr($extra['video_upload'] ?? ''); ?>" placeholder="<?php esc_attr_e('Date (YYYY-MM-DD)', 'genuis-seo'); ?>" />
        </div>
        <div class="gs-schema-group" data-types="HowTo" style="display:none;flex-direction:column;gap:6px;">
          <input type="text" name="genuis_seo_schema_extra[howto_time]" value="<?php echo esc_attr($extra['howto_time'] ?? ''); ?>" placeholder="<?php esc_attr_e('Temps estimé (PT20M)', 'genuis-seo'); ?>" />
          <textarea name="genuis_seo_schema_extra[howto_steps]" rows="3" class="large-text" placeholder="<?php esc_attr_e('Étapes (1/ligne)', 'genuis-seo'); ?>"><?php echo esc_textarea($extra['howto_steps'] ?? ''); ?></textarea>
        </div>
        <div class="gs-schema-group" data-types="Course" style="display:none;gap:8px;flex-wrap:wrap;">
          <input type="text" name="genuis_seo_schema_extra[course_provider]" value="<?php echo esc_attr($extra['course_provider'] ?? ''); ?>" placeholder="<?php esc_attr_e('Organisme / Provider', 'genuis-seo'); ?>" class="regular-text" />
        </div>
        <div class="gs-schema-group" data-types="SoftwareApplication" style="display:none;gap:8px;flex-wrap:wrap;">
          <input type="text" name="genuis_seo_schema_extra[app_category]" value="<?php echo esc_attr($extra['app_category'] ?? ''); ?>" placeholder="<?php esc_attr_e('Catégorie app', 'genuis-seo'); ?>" />
          <input type="text" name="genuis_seo_schema_extra[app_os]" value="<?php echo esc_attr($extra['app_os'] ?? ''); ?>" placeholder="<?php esc_attr_e('OS (Web, iOS...)', 'genuis-seo'); ?>" />
          <input type="text" name="genuis_seo_schema_extra[app_price]" value="<?php echo esc_attr($extra['app_price'] ?? ''); ?>" placeholder="<?php esc_attr_e('Prix EUR', 'genuis-seo'); ?>" />
        </div>
        <div class="gs-schema-group" data-types="Service" style="display:none;gap:8px;flex-wrap:wrap;">
          <input type="text" name="genuis_seo_schema_extra[service_type]" value="<?php echo esc_attr($extra['service_type'] ?? ''); ?>" placeholder="<?php esc_attr_e('Type de service', 'genuis-seo'); ?>" class="regular-text" />
          <input type="text" name="genuis_seo_schema_extra[service_area]" value="<?php echo esc_attr($extra['service_area'] ?? ''); ?>" placeholder="<?php esc_attr_e('Zone desservie', 'genuis-seo'); ?>" />
          <input type="text" name="genuis_seo_schema_extra[service_price]" value="<?php echo esc_attr($extra['service_price'] ?? ''); ?>" placeholder="<?php esc_attr_e('Tarif', 'genuis-seo'); ?>" />
          <input type="text" name="genuis_seo_schema_extra[service_currency]" value="<?php echo esc_attr($extra['service_currency'] ?? 'EUR'); ?>" placeholder="<?php esc_attr_e('Devise', 'genuis-seo'); ?>" style="width:70px;" />
        </div>
        <div class="gs-schema-group" data-types="Product" style="display:none;gap:8px;flex-wrap:wrap;">
          <input type="text" name="genuis_seo_schema_extra[product_brand]" value="<?php echo esc_attr($extra['product_brand'] ?? ''); ?>" placeholder="<?php esc_attr_e('Marque', 'genuis-seo'); ?>" />
          <input type="text" name="genuis_seo_schema_extra[product_sku]" value="<?php echo esc_attr($extra['product_sku'] ?? ''); ?>" placeholder="SKU" />
          <input type="text" name="genuis_seo_schema_extra[product_price]" value="<?php echo esc_attr($extra['product_price'] ?? ''); ?>" placeholder="<?php esc_attr_e('Prix', 'genuis-seo'); ?>" />
          <input type="text" name="genuis_seo_schema_extra[product_currency]" value="<?php echo esc_attr($extra['product_currency'] ?? 'EUR'); ?>" placeholder="<?php esc_attr_e('Devise', 'genuis-seo'); ?>" style="width:70px;" />
          <input type="text" name="genuis_seo_schema_extra[product_rating]" value="<?php echo esc_attr($extra['product_rating'] ?? ''); ?>" placeholder="<?php esc_attr_e('Note (4.8)', 'genuis-seo'); ?>" style="width:80px;" />
          <input type="text" name="genuis_seo_schema_extra[product_review_count]" value="<?php echo esc_attr($extra['product_review_count'] ?? ''); ?>" placeholder="<?php esc_attr_e('Nb avis', 'genuis-seo'); ?>" style="width:80px;" />
        </div>
        <div class="gs-schema-group" data-types="LocalBusiness" style="display:none;gap:8px;flex-wrap:wrap;">
          <input type="text" name="genuis_seo_schema_extra[lb_phone]" value="<?php echo esc_attr($extra['lb_phone'] ?? ''); ?>" placeholder="<?php esc_attr_e('Téléphone', 'genuis-seo'); ?>" />
          <input type="text" name="genuis_seo_schema_extra[lb_address]" value="<?php echo esc_attr($extra['lb_address'] ?? ''); ?>" placeholder="<?php esc_attr_e('Adresse complète', 'genuis-seo'); ?>" class="regular-text" />
          <input type="text" name="genuis_seo_schema_extra[lb_price_range]" value="<?php echo esc_attr($extra['lb_price_range'] ?? ''); ?>" placeholder="<?php esc_attr_e('Gamme prix (€€)', 'genuis-seo'); ?>" />
        </div>
        <div class="gs-schema-group" data-types="Person" style="display:none;gap:8px;flex-wrap:wrap;">
          <input type="text" name="genuis_seo_schema_extra[person_job]" value="<?php echo esc_attr($extra['person_job'] ?? ''); ?>" placeholder="<?php esc_attr_e('Intitulé de poste', 'genuis-seo'); ?>" class="regular-text" />
        </div>
      </div>

      <div id="gs-score-checks" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:6px;margin-bottom:10px;"></div>
      <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;">
        <button type="button" class="button" id="gs-recalc-score"><?php echo esc_html__('Recalculer le score', 'genuis-seo'); ?></button>
        <button type="button" class="button" id="gs-check-cannibal"><?php echo esc_html__('Vérifier la cannibalisation locale', 'genuis-seo'); ?></button>
        <button type="button" class="button" data-gseo-open-modal="whatsads"<?php echo self::build_whatsads_boost_attrs($post->ID); ?> style="border-color:#0d9488;color:#0f766e;">WhatsAds</button>
        <button type="button" class="button" data-gseo-open-modal="geniis" data-gseo-target-tab="chat"<?php echo self::build_whatsads_boost_attrs($post->ID); ?> style="border-color:#312e81;color:#312e81;">Geniis IA</button>
        <span id="gs-cannibal-out" style="color:#475569;"></span>
      </div>
    </div>
    <?php
    $score_i18n = [
      'kw_defined' => __('Mot-clé principal défini', 'genuis-seo'),
      'kw_title' => __('Mot-clé présent dans le titre', 'genuis-seo'),
      'title_len' => __('Longueur titre idéale (30–65 car.)', 'genuis-seo'),
      'desc_len' => __('Meta description optimale (110–165 car.)', 'genuis-seo'),
      'kw_desc' => __('Mot-clé dans la meta description', 'genuis-seo'),
      'kw_intro' => __('Mot-clé dans l’introduction', 'genuis-seo'),
      'words' => __('Volume contenu >= 450 mots', 'genuis-seo'),
      'headings' => __('Sous-titres H2/H3 présents', 'genuis-seo'),
      'internal_link' => __('Lien interne détecté', 'genuis-seo'),
      'need_kw' => __('Saisissez au moins un mot-clé principal.', 'genuis-seo'),
      'analyzing' => __('Analyse locale en cours...', 'genuis-seo'),
      'err' => __('Erreur : ', 'genuis-seo'),
      'no_conflict' => __('Aucune cannibalisation détectée pour :', 'genuis-seo'),
      'conflict_alert' => __('Alerte : autre(s) page(s) ciblent déjà ce mot-clé :', 'genuis-seo'),
    ];
    ?>
    <script>
    (function(){
      const si = <?php echo wp_json_encode($score_i18n); ?> || {};
      const builderFallbackText = <?php echo wp_json_encode($builder_plain); ?> || '';
      const stSel = document.getElementById('gs-schema-type-select');
      const extraWrap = document.getElementById('gs-schema-extra-wrap');
      function syncSchemaFields() {
        if (!stSel || !extraWrap) return;
        const val = stSel.value;
        let anyVisible = false;
        extraWrap.querySelectorAll('.gs-schema-group').forEach(g => {
          const match = (g.dataset.types || '').split(',').includes(val);
          g.style.display = match ? 'flex' : 'none';
          if (match) anyVisible = true;
        });
        extraWrap.style.display = anyVisible ? 'block' : 'none';
      }
      stSel?.addEventListener('change', syncSchemaFields);
      syncSchemaFields();

      function stripShortcodeTags(str) {
        return String(str || '').replace(/\\[(?:\\/?)(?:et_pb_[^\\]]+|vc_[^\\]]+|fl_builder_[^\\]]+|ct_[^\\]]+|bricks_[^\\]]+)\\]/gi, ' ');
      }

      function getEditorContent() {
        let base = '';
        try {
          if (window.wp && window.wp.data && window.wp.data.select) {
            const ed = window.wp.data.select('core/editor');
            if (ed && typeof ed.getEditedPostContent === 'function') {
              const c = ed.getEditedPostContent();
              if (typeof c === 'string' && c.length > 0) base = c;
            }
          }
        } catch(e) { if (window.console && console.debug) console.debug('[Genuis SEO]', e); }
        if (!base) {
          try {
            if (window.tinymce && typeof window.tinymce.get === 'function') {
              const tmce = window.tinymce.get('content');
              if (tmce && !tmce.isHidden()) base = tmce.getContent() || '';
            }
          } catch(e) { if (window.console && console.debug) console.debug('[Genuis SEO]', e); }
        }
        if (!base) base = document.getElementById('content')?.value || '';
        return builderFallbackText ? (base + ' ' + builderFallbackText) : base;
      }
      function getEditorTitle() {
        const custom = document.querySelector('input[name="genuis_seo_title"]')?.value;
        if (custom && custom.trim()) return custom.trim();
        try {
          if (window.wp && window.wp.data && window.wp.data.select) {
            const ed = window.wp.data.select('core/editor');
            if (ed && typeof ed.getEditedPostAttribute === 'function') {
              const t = ed.getEditedPostAttribute('title');
              if (typeof t === 'string' && t.trim()) return t.trim();
            }
          }
        } catch(e) { if (window.console && console.debug) console.debug('[Genuis SEO]', e); }
        return (document.getElementById('title')?.value || document.querySelector('.editor-post-title__input')?.textContent || '').trim();
      }
      function computeScore(){
        const kwRaw = (document.getElementById('gs-focus-kws')?.value || '').trim();
        const kws = kwRaw.split(',').map(s => s.trim().toLowerCase()).filter(Boolean).slice(0, 5);
        const primary = kws[0] || '';
        const title = getEditorTitle();
        const descEl = document.querySelector('textarea[name="genuis_seo_desc"]');
        const rawHtml = getEditorContent();
        const desc = (descEl?.value || '').trim();
        const rawContent = stripShortcodeTags(rawHtml).replace(/<!--[\\s\\S]*?-->/g, ' ').replace(/<[^>]+>/g, ' ').replace(/\\s+/g, ' ').trim();
        const words = rawContent ? rawContent.split(/\\s+/).filter(Boolean).length : 0;
        const lowerTitle = title.toLowerCase(), lowerDesc = desc.toLowerCase(), lowerContent = rawContent.toLowerCase();
        const first150 = lowerContent.slice(0, 600);
        const hasHeading = /<h[2-3][^>]*>/i.test(rawHtml);
        const hasInternalLink = rawHtml.includes(window.location.hostname) || /href=["']\\/(?!\\/)/i.test(rawHtml);
        const checks = [
          { ok: primary.length > 0, label: si.kw_defined || 'Focus keyword', pts: 10 },
          { ok: primary && lowerTitle.includes(primary), label: si.kw_title || 'Keyword in title', pts: 15 },
          { ok: title.length >= 30 && title.length <= 65, label: si.title_len || 'Title length (30-65)', pts: 10 },
          { ok: desc.length >= 110 && desc.length <= 165, label: si.desc_len || 'Meta length (110-165)', pts: 10 },
          { ok: primary && lowerDesc.includes(primary), label: si.kw_desc || 'Keyword in meta', pts: 10 },
          { ok: primary && first150.includes(primary), label: si.kw_intro || 'Keyword in intro', pts: 10 },
          { ok: words >= 450, label: (si.words || 'Words >= 450') + ' (' + words + ')', pts: 15 },
          { ok: hasHeading, label: si.headings || 'H2/H3 headings', pts: 10 },
          { ok: hasInternalLink, label: si.internal_link || 'Internal link', pts: 10 },
        ];
        let score = 0;
        checks.forEach(c => { if (c.ok) score += c.pts; });
        const valEl = document.getElementById('gs-score-val');
        if (valEl) {
          valEl.textContent = score + '/100';
          valEl.style.color = score >= 80 ? '#059669' : (score >= 50 ? '#d97706' : '#dc2626');
        }
        const box = document.getElementById('gs-score-checks');
        if (box) {
          box.textContent = '';
          checks.forEach(c => {
            const div = document.createElement('div');
            div.style.cssText = 'padding:5px 8px;border-radius:6px;background:' + (c.ok ? '#ecfdf5' : '#fef2f2') + ';color:' + (c.ok ? '#065f46' : '#991b1b') + ';';
            div.textContent = (c.ok ? '✓ ' : '✗ ') + c.label + ' (+' + c.pts + ')';
            box.appendChild(div);
          });
        }
      }
      document.getElementById('gs-recalc-score')?.addEventListener('click', computeScore);
      document.getElementById('gs-focus-kws')?.addEventListener('input', computeScore);
      document.querySelector('input[name="genuis_seo_title"]')?.addEventListener('input', computeScore);
      document.querySelector('textarea[name="genuis_seo_desc"]')?.addEventListener('input', computeScore);
      document.getElementById('content')?.addEventListener('input', computeScore);
      try {
        if (window.wp && window.wp.data && window.wp.data.subscribe) {
          let t = null;
          window.wp.data.subscribe(() => {
            clearTimeout(t);
            t = setTimeout(computeScore, 600);
          });
        }
      } catch(e) { if (window.console && console.debug) console.debug('[Genuis SEO]', e); }
      document.getElementById('gs-check-cannibal')?.addEventListener('click', async () => {
        const out = document.getElementById('gs-cannibal-out');
        const kw = (document.getElementById('gs-focus-kws')?.value || '').split(',')[0].trim();
        if (!kw) { out.textContent = si.need_kw || 'Keyword required.'; return; }
        out.textContent = si.analyzing || '...';
        const fd = new FormData();
        fd.append('action', 'genuis_check_cannibalization');
        fd.append('nonce', '<?php echo esc_js($nonce); ?>');
        fd.append('post_id', '<?php echo intval($post->ID); ?>');
        fd.append('keyword', kw);
        const r = await fetch(ajaxurl, { method: 'POST', body: fd });
        const j = await r.json();
        if (!j.success) { out.textContent = (si.err || 'Error: ') + j.data; return; }
        if (!j.data.conflicts.length) {
          out.style.color = '#059669';
          out.textContent = (si.no_conflict || '') + ' ' + kw;
        } else {
          out.style.color = '#b45309';
          out.textContent = j.data.conflicts.length + ' ' + (si.conflict_alert || '') + ' ' + j.data.conflicts.map(c => c.title).join(', ');
        }
      });
      computeScore();
    })();
    </script>
    <?php
  }

  public function save_focus_keywords($post_id) {
    if (defined('DOING_AUTOSAVE') && DOING_AUTOSAVE) return;
    if (!current_user_can('edit_post', $post_id)) return;

    // Handle Quick Edit Save
    if (isset($_POST['genuis_quick_edit_nonce']) && wp_verify_nonce(wp_unslash($_POST['genuis_quick_edit_nonce']), 'genuis_quick_edit_save')) {
      if (isset($_POST['genuis_seo_title']) && is_string($_POST['genuis_seo_title'])) {
        update_post_meta($post_id, '_genuis_seo_title', sanitize_text_field(wp_unslash($_POST['genuis_seo_title'])));
      }
      if (isset($_POST['genuis_seo_desc']) && is_string($_POST['genuis_seo_desc'])) {
        update_post_meta($post_id, '_genuis_seo_desc', sanitize_textarea_field(wp_unslash($_POST['genuis_seo_desc'])));
      }
      if (isset($_POST['genuis_seo_focus_keywords']) && is_string($_POST['genuis_seo_focus_keywords'])) {
        $raw_kw = wp_unslash($_POST['genuis_seo_focus_keywords']);
        $parts = array_slice(array_filter(array_map('sanitize_text_field', array_map('trim', explode(',', $raw_kw)))), 0, 5);
        update_post_meta($post_id, '_genuis_seo_focus_keywords', implode(', ', $parts));
      }
      $ni = !empty($_POST['genuis_seo_noindex']) ? '1' : '0';
      update_post_meta($post_id, '_genuis_seo_noindex', $ni);
      return;
    }

    // Bulk Edit save handler (uses wp's _wpnonce bulk-posts)
    if (isset($_REQUEST['bulk_edit']) && check_admin_referer('bulk-posts', '_wpnonce')) {
      $bni = isset($_REQUEST['genuis_bulk_noindex']) && is_string($_REQUEST['genuis_bulk_noindex']) ? $_REQUEST['genuis_bulk_noindex'] : '';
      if ($bni === '0' || $bni === '1') {
        update_post_meta($post_id, '_genuis_seo_noindex', $bni);
      }
      $bkw = isset($_REQUEST['genuis_bulk_focus_kw']) && is_string($_REQUEST['genuis_bulk_focus_kw']) ? trim(wp_unslash($_REQUEST['genuis_bulk_focus_kw'])) : '';
      if ($bkw !== '') {
        $parts = array_slice(array_filter(array_map('sanitize_text_field', array_map('trim', explode(',', $bkw)))), 0, 5);
        update_post_meta($post_id, '_genuis_seo_focus_keywords', implode(', ', $parts));
      }
      return;
    }

    $nonce = isset($_POST['genuis_score_nonce']) && is_string($_POST['genuis_score_nonce']) ? wp_unslash($_POST['genuis_score_nonce']) : '';
    if ($nonce === '' || !wp_verify_nonce($nonce, 'genuis_score_save')) return;

    if (isset($_POST['genuis_seo_focus_keywords']) && is_string($_POST['genuis_seo_focus_keywords'])) {
      $raw_kw = wp_unslash($_POST['genuis_seo_focus_keywords']);
      $parts = array_slice(array_filter(array_map('sanitize_text_field', array_map('trim', explode(',', $raw_kw)))), 0, 5);
      update_post_meta($post_id, '_genuis_seo_focus_keywords', implode(', ', $parts));
    }
    if (isset($_POST['genuis_seo_schema_type']) && is_string($_POST['genuis_seo_schema_type'])) {
      $st = sanitize_text_field(wp_unslash($_POST['genuis_seo_schema_type']));
      if (in_array($st, Genuis_SEO_Social_Schema::get_supported_schema_types(), true)) {
        update_post_meta($post_id, '_genuis_seo_schema_type', $st);
      }
    }
    if (isset($_POST['genuis_seo_primary_cat'])) {
      $pcat = intval($_POST['genuis_seo_primary_cat']);
      update_post_meta($post_id, '_genuis_seo_primary_cat', $pcat);
    }
    if (isset($_POST['genuis_seo_schema_extra']) && is_array($_POST['genuis_seo_schema_extra'])) {
      $clean_extra = [];
      foreach (wp_unslash($_POST['genuis_seo_schema_extra']) as $ek => $ev) {
        if (!is_string($ev)) continue;
        $key = sanitize_key($ek);
        if ($key === 'howto_steps') {
          $clean_extra[$key] = sanitize_textarea_field($ev);
        } elseif ($key === 'video_url' || $key === 'video_embed_url') {
          $clean_extra[$key] = esc_url_raw($ev);
        } else {
          $clean_extra[$key] = sanitize_text_field($ev);
        }
      }
      update_post_meta($post_id, '_genuis_seo_schema_extra', wp_slash($clean_extra));
    }
  }

  public function ajax_check_cannibalization() {
    check_ajax_referer('genuis_cannibal_nonce', 'nonce');
    $post_id = intval($_POST['post_id'] ?? 0);
    if ($post_id > 0 && !current_user_can('edit_post', $post_id)) wp_send_json_error('forbidden', 403);
    if (!current_user_can('edit_posts') && !current_user_can('genuis_seo_edit')) wp_send_json_error('forbidden', 403);
    $raw_in = isset($_POST['keyword']) && is_string($_POST['keyword']) ? wp_unslash($_POST['keyword']) : '';
    $raw_kw = trim(sanitize_text_field($raw_in));
    $kw = function_exists('mb_strtolower') ? mb_strtolower($raw_kw, 'UTF-8') : strtolower($raw_kw);
    if (!$kw) wp_send_json_error('empty_keyword');
    global $wpdb;
    $like = '%' . $wpdb->esc_like($kw) . '%';
    $rows = $wpdb->get_results($wpdb->prepare(
      "SELECT DISTINCT p.ID, p.post_title FROM {$wpdb->posts} p
       LEFT JOIN {$wpdb->postmeta} pm ON (p.ID = pm.post_id AND pm.meta_key = '_genuis_seo_focus_keywords')
       WHERE p.post_status = 'publish' AND p.post_type != 'attachment' AND p.ID != %d
       AND (LOWER(pm.meta_value) LIKE %s OR LOWER(p.post_title) LIKE %s)
       LIMIT 10",
      $post_id, $like, $like
    ), ARRAY_A) ?: [];
    $conflicts = array_map(function ($r) {
      return ['id' => intval($r['ID']), 'title' => $r['post_title'], 'url' => get_permalink(intval($r['ID']))];
    }, $rows);
    wp_send_json_success(['conflicts' => $conflicts]);
  }

  public function ajax_get_post_links() {
    check_ajax_referer('genuis_gutenberg_nonce', 'nonce');
    $post_id = intval($_POST['post_id'] ?? 0);
    if ($post_id > 0) {
      if (!current_user_can('edit_post', $post_id)) wp_send_json_error('forbidden', 403);
    } elseif (!current_user_can('edit_posts') && !current_user_can('edit_products') && !current_user_can('genuis_seo_edit')) {
      wp_send_json_error('forbidden', 403);
    }
    $links = class_exists('Genuis_SEO_Internal_Links') ? Genuis_SEO_Internal_Links::suggest_links_for_post($post_id, 8) : [];
    wp_send_json_success(['links' => $links]);
  }

  public function enqueue_gutenberg_sidebar() {
    if (!function_exists('register_block_type') || !current_user_can('edit_posts')) return;
    $post = get_post();
    if (!$post) return;
    $post_id = $post->ID;
    $types = class_exists('Genuis_SEO_Sitemap_Llms') ? Genuis_SEO_Sitemap_Llms::get_sitemap_post_types() : ['post', 'page'];
    if (!in_array($post->post_type, $types, true)) return;

    $tax_name = ($post->post_type === 'product' && taxonomy_exists('product_cat')) ? 'product_cat' : 'category';
    $terms = taxonomy_exists($tax_name) ? get_the_terms($post_id, $tax_name) : [];
    if (is_wp_error($terms) || !is_array($terms)) $terms = [];
    $cats = [];
    foreach ($terms as $t) {
      $cats[] = ['id' => intval($t->term_id), 'name' => (string) $t->name];
    }
    $schema_types = class_exists('Genuis_SEO_Social_Schema') ? Genuis_SEO_Social_Schema::get_supported_schema_types() : ['Article', 'BlogPosting', 'WebPage', 'Product', 'FAQPage'];

    $raw_faq_items = get_post_meta($post_id, '_genuis_seo_faq_items', true);
    $faq_items = [];
    if (is_array($raw_faq_items)) {
      foreach ($raw_faq_items as $it) {
        if (is_array($it) && (!empty($it['q']) || !empty($it['a']))) {
          $faq_items[] = ['q' => (string) ($it['q'] ?? ''), 'a' => (string) ($it['a'] ?? '')];
        }
      }
    }
    if (empty($faq_items)) {
      $fq0 = (string) get_post_meta($post_id, '_genuis_seo_faq_q', true);
      $fa0 = (string) get_post_meta($post_id, '_genuis_seo_faq_a', true);
      if ($fq0 !== '' || $fa0 !== '') $faq_items[] = ['q' => $fq0, 'a' => $fa0];
    }
    $schema_extra = get_post_meta($post_id, '_genuis_seo_schema_extra', true);
    if (!is_array($schema_extra)) $schema_extra = new stdClass();

    $meta = [
      'title' => (string) get_post_meta($post_id, '_genuis_seo_title', true),
      'desc' => (string) get_post_meta($post_id, '_genuis_seo_desc', true),
      'kws' => (string) get_post_meta($post_id, '_genuis_seo_focus_keywords', true),
      'canonical' => (string) get_post_meta($post_id, '_genuis_seo_canonical', true),
      'noindex' => get_post_meta($post_id, '_genuis_seo_noindex', true) === '1',
      'nofollow' => get_post_meta($post_id, '_genuis_seo_nofollow', true) === '1',
      'schemaType' => (string) (get_post_meta($post_id, '_genuis_seo_schema_type', true) ?: ($post->post_type === 'post' ? 'Article' : 'WebPage')),
      'schemaTypes' => array_values($schema_types),
      'schemaExtra' => $schema_extra,
      'ogTitle' => (string) get_post_meta($post_id, '_genuis_seo_og_title', true),
      'ogDesc' => (string) get_post_meta($post_id, '_genuis_seo_og_desc', true),
      'ogImage' => (string) get_post_meta($post_id, '_genuis_seo_og_image', true),
      'primaryCat' => intval(get_post_meta($post_id, '_genuis_seo_primary_cat', true)),
      'categories' => $cats,
      'faqQ' => (string) ($faq_items[0]['q'] ?? ''),
      'faqA' => (string) ($faq_items[0]['a'] ?? ''),
      'faqItems' => $faq_items,
      'permalink' => get_permalink($post_id),
      'siteName' => get_bloginfo('name'),
      'siteUrl' => home_url('/'),
      'nonce' => wp_create_nonce('genuis_gutenberg_nonce'),
      'postId' => $post_id,
      'i18n' => class_exists('Genuis_SEO_Auto_Translator') ? Genuis_SEO_Auto_Translator::get_active_js_dictionary() : [],
    ];

    $ver = defined('GENUIS_SEO_VERSION') ? GENUIS_SEO_VERSION : '1.0.0';
    $base_url = plugin_dir_url(GENUIS_SEO_PLUGIN_FILE);
    wp_enqueue_script('genuis-seo-gutenberg', $base_url . 'assets/js/genuis-gutenberg.js', ['wp-plugins', 'wp-element', 'wp-data', 'wp-i18n'], $ver, true);
    wp_localize_script('genuis-seo-gutenberg', 'GenuisGutenbergMeta', $meta);
    if (function_exists('wp_set_script_translations')) {
      wp_set_script_translations('genuis-seo-gutenberg', 'genuis-seo', dirname(GENUIS_SEO_PLUGIN_FILE) . '/languages');
    }
  }
}
`;

  const phpInternalLinks = `<?php
if (!defined('ABSPATH')) exit;

class Genuis_SEO_Internal_Links {
  private static $qr_script_rendered = false;

  public function __construct() {
    add_shortcode('genuis_track_link', [$this, 'shortcode_track_link']);
    add_action('save_post', [__CLASS__, 'clear_caches']);
    add_action('deleted_post', [__CLASS__, 'clear_caches']);
  }

  public static function extract_builder_text_only($post_id) {
    $chunks = [];
    $el = get_post_meta($post_id, '_elementor_data', true);
    if (is_string($el) && $el !== '') {
      $decoded = json_decode($el, true);
      if (is_array($decoded)) {
        array_walk_recursive($decoded, function ($val, $k) use (&$chunks) {
          if (is_string($val) && in_array($k, ['editor', 'title', 'title_text', 'description_text', 'text', 'html', 'caption', 'alert_title', 'alert_description', 'tab_content', 'accordion_content', 'url'], true)) {
            $chunks[] = $val;
          }
        });
      }
    }
    foreach (['_bricks_page_content_2', 'ct_builder_shortcodes', '_fl_builder_data', '_et_builder_custom_css'] as $bk) {
      $bv = get_post_meta($post_id, $bk, true);
      if (is_array($bv)) {
        array_walk_recursive($bv, function ($val) use (&$chunks) {
          if (is_string($val) && strlen($val) > 2 && strpos($val, '{') !== 0) $chunks[] = $val;
        });
      } elseif (is_string($bv) && $bv !== '') {
        $chunks[] = $bv;
      }
    }

    // ACF (Advanced Custom Fields) custom content scan
    $acf_meta = get_post_meta($post_id);
    if (is_array($acf_meta)) {
      foreach ($acf_meta as $mk => $mvals) {
        if (strpos($mk, '_') === 0 || strpos($mk, 'genuis_') === 0) continue;
        foreach ((array) $mvals as $mv) {
          if (is_string($mv) && strlen($mv) > 3 && !is_numeric($mv)) {
            $chunks[] = $mv;
          }
        }
      }
    }

    return implode(' ', $chunks);
  }

  public static function extract_plain_text($post_or_id) {
    $post = is_object($post_or_id) ? $post_or_id : get_post(intval($post_or_id));
    if (!$post) return '';
    $raw = (string) ($post->post_content ?: $post->post_excerpt);
    $raw .= ' ' . self::extract_builder_text_only($post->ID);
    $clean = preg_replace('/\\[(?:\\/?)(?:et_pb_[^\\]]+|vc_[^\\]]+|fl_builder_[^\\]]+|ct_[^\\]]+|bricks_[^\\]]+)\\]/i', ' ', $raw);
    return trim(preg_replace('/\\s+/', ' ', wp_strip_all_tags($clean)));
  }

  public static function count_words_unicode($html) {
    $clean = preg_replace('/\\[(?:\\/?)(?:et_pb_[^\\]]+|vc_[^\\]]+|fl_builder_[^\\]]+|ct_[^\\]]+|bricks_[^\\]]+)\\]/i', ' ', (string) $html);
    $text = trim(wp_strip_all_tags($clean));
    if ($text === '') return 0;
    if (preg_match_all('/[\\p{L}\\p{N}]+/u', $text, $m)) {
      return count($m[0]);
    }
    return str_word_count($text);
  }

  public static function clear_caches() {
    delete_transient('genuis_seo_orphans_cache');
    delete_transient('genuis_seo_broken_links_cache');
    delete_transient('genuis_seo_img_health_60');
  }

  private static function extract_hrefs_from_raw($html, $builder_raw = '', $post_id = 0) {
    $hrefs = [];
    if (preg_match_all('/<a\\b[^>]*href=["\\x27]([^"\\x27]+)["\\x27]/i', (string) $html, $m)) {
      foreach ($m[1] as $h) $hrefs[] = $h;
    }
    if (is_string($builder_raw) && $builder_raw !== '') {
      if (preg_match_all('/"url":"([^"]+)"/i', $builder_raw, $bm)) {
        foreach ($bm[1] as $h) $hrefs[] = str_replace('\\/', '/', $h);
      }
      if (preg_match_all('/(?:url|link|button_url)=["\\x27]([^"\\x27]+)["\\x27]/i', $builder_raw, $sm)) {
        foreach ($sm[1] as $h) $hrefs[] = $h;
      }
    }
    if ($post_id > 0) {
      $all_meta = get_post_meta($post_id);
      if (is_array($all_meta)) {
        foreach ($all_meta as $mk => $mvals) {
          if (strpos($mk, '_') === 0) continue;
          foreach ((array) $mvals as $mv) {
            if (is_string($mv) && preg_match('#^https?://#i', $mv)) {
              $hrefs[] = $mv;
            } elseif (is_string($mv) && preg_match_all('/<a\\b[^>]*href=["\\x27]([^"\\x27]+)["\\x27]/i', $mv, $am)) {
              foreach ($am[1] as $h) $hrefs[] = $h;
            }
          }
        }
      }
    }
    return $hrefs;
  }

  public static function get_orphan_pages($limit = 20, $force = false) {
    if (!$force) {
      $cached = get_transient('genuis_seo_orphans_cache');
      if (is_array($cached)) return array_slice($cached, 0, intval($limit));
    }
    $types = class_exists('Genuis_SEO_Sitemap_Llms') ? Genuis_SEO_Sitemap_Llms::get_sitemap_post_types() : ['post', 'page'];
    if (empty($types)) return [];
    global $wpdb;
    $placeholders = implode(', ', array_fill(0, count($types), '%s'));
    $rows = $wpdb->get_results($wpdb->prepare(
      "SELECT p.ID, p.post_title, p.post_content, pm.meta_value AS el_data
       FROM {$wpdb->posts} p
       LEFT JOIN {$wpdb->postmeta} pm ON (p.ID = pm.post_id AND pm.meta_key = '_elementor_data')
       WHERE p.post_status = 'publish' AND p.post_type IN ({$placeholders})
       ORDER BY p.ID DESC LIMIT 2000",
      $types
    ), ARRAY_A) ?: [];

    $linked_ids = [];
    $linked_paths = [];
    foreach ($rows as $r) {
      $pid = intval($r['ID']);
      foreach (self::extract_hrefs_from_raw($r['post_content'] ?? '', $r['el_data'] ?? '', $pid) as $href) {
        $path = wp_parse_url($href, PHP_URL_PATH);
        if ($path) $linked_paths[untrailingslashit(strtolower($path))] = true;
        $query = (string) wp_parse_url($href, PHP_URL_QUERY);
        if ($query && preg_match('/(?:^|&)(?:p|page_id)=(\\d+)/', $query, $qm)) {
          $linked_ids[intval($qm[1])] = true;
        }
      }
    }
    $orphans = [];
    $front_id = intval(get_option('page_on_front', 0));
    foreach ($rows as $r) {
      $pid = intval($r['ID']);
      if ($pid === $front_id) continue;
      $perm_path = untrailingslashit(strtolower((string) wp_parse_url(get_permalink($pid), PHP_URL_PATH)));
      if (empty($linked_paths[$perm_path]) && empty($linked_ids[$pid])) {
        $orphans[] = ['id' => $pid, 'title' => get_the_title($pid), 'url' => get_permalink($pid)];
      }
    }
    set_transient('genuis_seo_orphans_cache', $orphans, 15 * MINUTE_IN_SECONDS);
    return array_slice($orphans, 0, intval($limit));
  }

  public static function get_content_decay_alerts($limit = 20) {
    $cutoff = gmdate('Y-m-d H:i:s', time() - 180 * 86400);
    $types = class_exists('Genuis_SEO_Sitemap_Llms') ? Genuis_SEO_Sitemap_Llms::get_sitemap_post_types() : ['post', 'page'];
    if (empty($types)) $types = ['post', 'page'];
    global $wpdb;
    $placeholders = implode(', ', array_fill(0, count($types), '%s'));
    $sql = $wpdb->prepare(
      "SELECT ID, post_title, post_modified, post_content FROM {$wpdb->posts}
       WHERE post_status = 'publish' AND post_type IN ({$placeholders}) AND post_modified < %s
       ORDER BY post_modified ASC LIMIT %d",
      array_merge($types, [$cutoff, intval($limit)])
    );
    $rows = $wpdb->get_results($sql, ARRAY_A) ?: [];
    $out = [];
    foreach ($rows as $r) {
      $words = self::count_words_unicode($r['post_content'] . ' ' . self::extract_builder_text_only(intval($r['ID'])));
      $out[] = [
        'id' => intval($r['ID']),
        'title' => $r['post_title'],
        'modified' => substr($r['post_modified'], 0, 10),
        'words' => $words,
        'url' => get_permalink(intval($r['ID'])),
      ];
    }
    return $out;
  }

  public static function suggest_links_for_post($post_id, $limit = 6) {
    $source = get_post($post_id);
    if (!$source) return [];
    $lower_fn = function_exists('mb_strtolower') ? 'mb_strtolower' : 'strtolower';
    $len_fn = function_exists('mb_strlen') ? 'mb_strlen' : 'strlen';
    $kws_raw = $lower_fn((string) get_post_meta($post_id, '_genuis_seo_focus_keywords', true));
    $kws = array_filter(array_map('trim', explode(',', $kws_raw)));
    $title_clean = $lower_fn(preg_replace('/[^\\p{L}\\p{N}\\s]/u', ' ', (string) $source->post_title));
    $title_words = array_filter(preg_split('/\\s+/u', $title_clean), function ($w) use ($len_fn) { return $len_fn($w) >= 4; });
    $words = array_unique(array_merge($kws, $title_words));
    if (empty($words)) return [];
    $types = class_exists('Genuis_SEO_Sitemap_Llms') ? Genuis_SEO_Sitemap_Llms::get_sitemap_post_types() : ['post', 'page', 'product'];
    if (empty($types)) $types = ['post', 'page'];
    $candidates = get_posts(['post_type' => $types, 'post_status' => 'publish', 'posts_per_page' => 80, 'exclude' => [$post_id], 'update_post_meta_cache' => false]);
    $scored = [];
    foreach ($candidates as $c) {
      $hay = $lower_fn($c->post_title . ' ' . wp_strip_all_tags($c->post_excerpt));
      $hits = 0;
      foreach ($words as $w) {
        if ((function_exists('mb_strpos') ? mb_strpos($hay, $w) : strpos($hay, $w)) !== false) $hits++;
      }
      if ($hits > 0) $scored[] = ['id' => $c->ID, 'title' => get_the_title($c->ID), 'url' => get_permalink($c->ID), 'score' => $hits];
    }
    usort($scored, function ($a, $b) { return $b['score'] <=> $a['score']; });
    return array_slice($scored, 0, intval($limit));
  }

  public static function check_broken_links($limit = 30, $force = false) {
    if (!$force) {
      $cached = get_transient('genuis_seo_broken_links_cache');
      if (is_array($cached)) return array_slice($cached, 0, intval($limit));
    }
    $types = class_exists('Genuis_SEO_Sitemap_Llms') ? Genuis_SEO_Sitemap_Llms::get_sitemap_post_types() : ['post', 'page'];
    if (empty($types)) return [];
    global $wpdb;
    $placeholders = implode(', ', array_fill(0, count($types), '%s'));
    $rows = $wpdb->get_results($wpdb->prepare(
      "SELECT p.ID, p.post_title, p.post_content, pm.meta_value AS el_data
       FROM {$wpdb->posts} p
       LEFT JOIN {$wpdb->postmeta} pm ON (p.ID = pm.post_id AND pm.meta_key = '_elementor_data')
       WHERE p.post_status = 'publish' AND p.post_type IN ({$placeholders})
       ORDER BY p.ID DESC LIMIT 1000",
      $types
    ), ARRAY_A) ?: [];

    $home_host = strtolower((string) wp_parse_url(home_url('/'), PHP_URL_HOST));
    $broken = [];
    $seen_valid = [];
    $ext_checked = 0;
    $skip_prefixes = ['/wp-admin', '/wp-login', '/wp-content', '/wp-includes', '/wp-json', '/feed', '/author/', '/shop', '/cart', '/checkout', '/my-account', '/panier', '/commander', '/mon-compte', '/boutique', '/sitemap', '/genuis-sitemap', '/llms.txt', '/robots.txt'];

    // Build exact valid term path lookup map
    $valid_term_paths = [];
    foreach (get_taxonomies(['public' => true], 'names') as $tx) {
      $terms = get_terms(['taxonomy' => $tx, 'hide_empty' => false, 'number' => 400]);
      if (!is_wp_error($terms)) {
        foreach ($terms as $t) {
          $tl = get_term_link($t);
          if (!is_wp_error($tl)) {
            $tp = wp_parse_url($tl, PHP_URL_PATH);
            if ($tp) $valid_term_paths[untrailingslashit(strtolower(class_exists('Genuis_SEO_Config') ? Genuis_SEO_Config::strip_base_path($tp) : $tp))] = true;
          }
        }
      }
    }

    foreach ($rows as $r) {
      $pid = intval($r['ID']);
      foreach (self::extract_hrefs_from_raw($r['post_content'] ?? '', $r['el_data'] ?? '', $pid) as $href) {
        if (strpos($href, '#') === 0 || strpos($href, 'mailto:') === 0 || strpos($href, 'tel:') === 0 || strpos($href, 'javascript:') === 0) continue;
        $full = (strpos($href, '/') === 0 && strpos($href, '//') !== 0)
          ? (class_exists('Genuis_SEO_Config') ? Genuis_SEO_Config::resolve_local_url($href) : home_url($href))
          : $href;
        $host = strtolower((string) wp_parse_url($full, PHP_URL_HOST));
        if (!$host) continue;

        if ($host !== $home_host) {
          if ($ext_checked < 15 && preg_match('#^https?://#i', $full)) {
            $ext_key = 'genuis_ext_chk_' . md5($full);
            $ext_state = get_transient($ext_key);
            if ($ext_state === false) {
              $ext_checked++;
              $resp = wp_remote_head(esc_url_raw($full), ['timeout' => 3, 'redirection' => 2]);
              $code = is_wp_error($resp) ? 0 : intval(wp_remote_retrieve_response_code($resp));
              $ext_state = ($code >= 400 || $code === 0) && $code !== 403 && $code !== 405 ? ('broken_' . $code) : 'ok';
              set_transient($ext_key, $ext_state, 6 * HOUR_IN_SECONDS);
            }
            if (is_string($ext_state) && strpos($ext_state, 'broken_') === 0) {
              $broken[] = ['post_id' => $pid, 'post_title' => $r['post_title'], 'broken_url' => $full . ' (' . substr($ext_state, 7) . ')', 'edit_url' => get_edit_post_link($pid, '')];
            }
          }
          continue;
        }

        $query = (string) wp_parse_url($full, PHP_URL_QUERY);
        if ($query && preg_match('/(^|&)(s|add-to-cart|wc-ajax|p|page_id)=/', $query)) continue;
        $path = wp_parse_url($full, PHP_URL_PATH) ?: '/';
        $rel_path = class_exists('Genuis_SEO_Config') ? Genuis_SEO_Config::strip_base_path($path) : $path;
        if ($rel_path === '/' || preg_match('/\\.(jpg|jpeg|png|webp|gif|pdf|zip|svg|mp4|mp3|css|js)$/i', $rel_path)) continue;
        $lower_path = untrailingslashit(strtolower($rel_path));
        $skip = false;
        foreach ($skip_prefixes as $sp) {
          if (strpos($lower_path . '/', $sp) === 0 || substr($lower_path . '/', -6) === '/feed/') { $skip = true; break; }
        }
        if ($skip) continue;
        if (isset($seen_valid[$lower_path]) || isset($valid_term_paths[$lower_path])) continue;
        if (url_to_postid($full) > 0) { $seen_valid[$lower_path] = true; continue; }
        if (class_exists('Genuis_SEO_Redirects_Pro') && Genuis_SEO_Redirects_Pro::match_redirect_for_path($rel_path)) { $seen_valid[$lower_path] = true; continue; }
        $broken[] = ['post_id' => $pid, 'post_title' => $r['post_title'], 'broken_url' => $full, 'edit_url' => get_edit_post_link($pid, '')];
        if (count($broken) >= 60) break 2;
      }
    }
    set_transient('genuis_seo_broken_links_cache', $broken, 15 * MINUTE_IN_SECONDS);
    return array_slice($broken, 0, intval($limit));
  }

  public function shortcode_track_link($atts) {
    $a = shortcode_atts([
      'type' => 'whatsapp',
      'target' => '',
      'url' => '',
      'label' => 'Nous contacter',
      'class' => 'genuis-tracked-cta',
      'size' => '132',
    ], $atts);
    $raw_target = trim((string) ($a['target'] !== '' ? $a['target'] : $a['url']));
    $url = esc_url($raw_target, ['http', 'https', 'tel', 'mailto']);
    if (!$url) return '';
    $type = sanitize_key($a['type']) ?: 'whatsapp';
    $goal = ($type === 'qr') ? 'qr_scan' : ($type . '_click');
    $link_html = '<a href="' . $url . '" class="' . esc_attr($a['class']) . '" data-gs-goal="' . esc_attr($goal) . '" data-genuis-event="' . esc_attr($goal) . '" rel="noopener">' . esc_html($a['label']) . '</a>';

    if ($type === 'qr') {
      $size = max(84, min(320, intval($a['size'])));
      $qr_id = 'gseo-qr-' . substr(md5($url . uniqid('', true)), 0, 8);
      $out = '<div class="gseo-qr-card" style="display:inline-flex;flex-direction:column;align-items:center;gap:8px;padding:12px;border:1px solid #cbd5e1;border-radius:10px;background:#fff;box-shadow:0 1px 3px rgba(0,0,0,0.06);">';
      $out .= '<div id="' . esc_attr($qr_id) . '" data-gseo-qr="' . esc_attr($url) . '" data-size="' . intval($size) . '" style="width:' . intval($size) . 'px;height:' . intval($size) . 'px;display:flex;align-items:center;justify-content:center;background:#fff;"></div>';
      $out .= $link_html . '</div>';
      if (!self::$qr_script_rendered) {
        self::$qr_script_rendered = true;
        // Pure ISO/IEC 18004 QR Code Byte Generator (Versions 1-10, ECC-L, Mask-0, Reed-Solomon GF(256))
        $too_long_msg = esc_js(__('URL trop longue pour QR inline (>271 octets).', 'genuis-seo'));
        $out .= '<script>(function(){if(window.gseoQrInit)return;window.gseoQrInit=true;
if(typeof window.gseoMakeQrSvg!=="function"){' . buildSharedQrJsHelper() . '}
document.querySelectorAll("[data-gseo-qr]").forEach(function(el){var t=el.getAttribute("data-gseo-qr")||"";var s=Number(el.getAttribute("data-size")||132);var svg=window.gseoMakeQrSvg(t,s);if(svg.indexOf("QR &gt;271")!==-1){el.innerHTML=\'<div style="font-size:11px;color:#b45309;text-align:center;padding:8px;">\'+\'' . $too_long_msg . '\'+\'</div>\';}else{el.innerHTML=svg;}});})();</script>';
      }
      return $out;
    }

    return $link_html;
  }
}
`;

  return {
    'includes/sitemap-llms.php': phpSitemapLlms,
    'includes/social-schema.php': phpSocialSchema,
    'includes/redirects-pro.php': phpRedirectsPro,
    'includes/indexnow.php': phpIndexNow,
    'includes/image-seo.php': phpImageSeo,
    'includes/woocommerce-seo.php': phpWooSeo,
    'includes/multilingual-roles.php': phpMultilingualRoles,
    'includes/content-score.php': phpContentScore,
    'includes/internal-links.php': phpInternalLinks,
  };
}
