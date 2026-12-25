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
    add_action('template_redirect', [$this, 'serve_virtual_docs'], 0);
    add_filter('robots_txt', [$this, 'filter_robots_txt'], 20, 2);
    add_shortcode('genuis_sitemap', [$this, 'shortcode_html_sitemap']);
  }

  public function register_rewrites() {
    add_rewrite_rule('^genuis-sitemap\\\\.xml$', 'index.php?genuis_vdoc=sitemap_index', 'top');
    add_rewrite_rule('^genuis-sitemap-(post|page|product)\\\\.xml$', 'index.php?genuis_vdoc=sitemap_type&genuis_stype=$matches[1]', 'top');
    add_rewrite_rule('^llms\\\\.txt$', 'index.php?genuis_vdoc=llms', 'top');
    if (get_option('genuis_seo_rewrites_flushed') !== GENUIS_SEO_DB_VERSION) {
      flush_rewrite_rules(false);
      update_option('genuis_seo_rewrites_flushed', GENUIS_SEO_DB_VERSION, false);
    }
  }

  public function register_query_vars($vars) {
    $vars[] = 'genuis_vdoc';
    $vars[] = 'genuis_stype';
    return $vars;
  }

  public function serve_virtual_docs() {
    $doc = get_query_var('genuis_vdoc');
    $req_path = wp_parse_url($_SERVER['REQUEST_URI'] ?? '', PHP_URL_PATH) ?: '';
    if (!$doc && $req_path === '/llms.txt') $doc = 'llms';
    if (!$doc && $req_path === '/genuis-sitemap.xml') $doc = 'sitemap_index';
    if (!$doc) return;

    if ($doc === 'sitemap_index') {
      if (get_option('genuis_seo_sitemap_enabled', '1') !== '1') return;
      header('Content-Type: application/xml; charset=UTF-8');
      echo '<?xml version="1.0" encoding="UTF-8"?>' . "\\n";
      echo '<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' . "\\n";
      foreach (['post', 'page', 'product'] as $pt) {
        if ($pt === 'product' && !post_type_exists('product')) continue;
        $count = wp_count_posts($pt);
        if (!$count || empty($count->publish)) continue;
        $url = home_url('/genuis-sitemap-' . $pt . '.xml');
        echo '  <sitemap><loc>' . esc_url($url) . '</loc><lastmod>' . esc_html(gmdate('c')) . '</lastmod></sitemap>' . "\\n";
      }
      echo '</sitemapindex>';
      exit;
    }

    if ($doc === 'sitemap_type') {
      if (get_option('genuis_seo_sitemap_enabled', '1') !== '1') return;
      $type = sanitize_key(get_query_var('genuis_stype') ?: 'page');
      if (!in_array($type, ['post', 'page', 'product'], true) || !post_type_exists($type)) return;
      $posts = get_posts([
        'post_type' => $type,
        'post_status' => 'publish',
        'posts_per_page' => 500,
        'orderby' => 'modified',
        'order' => 'DESC',
        'meta_query' => [
          'relation' => 'OR',
          ['key' => '_genuis_seo_noindex', 'compare' => 'NOT EXISTS'],
          ['key' => '_genuis_seo_noindex', 'value' => '1', 'compare' => '!='],
        ],
      ]);
      header('Content-Type: application/xml; charset=UTF-8');
      echo '<?xml version="1.0" encoding="UTF-8"?>' . "\\n";
      echo '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' . "\\n";
      foreach ($posts as $p) {
        echo '  <url><loc>' . esc_url(get_permalink($p->ID)) . '</loc><lastmod>' . esc_html(get_post_modified_time('c', true, $p)) . '</lastmod></url>' . "\\n";
      }
      echo '</urlset>';
      exit;
    }

    if ($doc === 'llms') {
      if (get_option('genuis_seo_llms_enabled', '1') !== '1') return;
      header('Content-Type: text/plain; charset=UTF-8');
      $custom = trim((string) get_option('genuis_seo_llms_custom', ''));
      if ($custom !== '') {
        echo $custom . "\\n";
        exit;
      }
      echo '# ' . sanitize_text_field(get_bloginfo('name')) . "\\n\\n";
      $desc = trim((string) get_bloginfo('description'));
      if ($desc !== '') echo '> ' . sanitize_text_field($desc) . "\\n\\n";
      echo '## Pages principales' . "\\n";
      $pages = get_posts([
        'post_type' => ['page', 'post'],
        'post_status' => 'publish',
        'posts_per_page' => 25,
        'orderby' => 'menu_order date',
        'order' => 'DESC',
      ]);
      foreach ($pages as $p) {
        if (get_post_meta($p->ID, '_genuis_seo_noindex', true) === '1') continue;
        $excerpt = wp_trim_words(wp_strip_all_tags($p->post_excerpt ?: $p->post_content), 18);
        echo '- [' . sanitize_text_field($p->post_title) . '](' . esc_url_raw(get_permalink($p->ID)) . ')';
        if ($excerpt) echo ': ' . sanitize_text_field($excerpt);
        echo "\\n";
      }
      echo "\\n## Sitemap\\n- " . esc_url_raw(home_url('/genuis-sitemap.xml')) . "\\n";
      exit;
    }
  }

  public function filter_robots_txt($output, $public) {
    $custom = trim((string) get_option('genuis_seo_robots_txt', ''));
    if ($custom !== '') {
      $out = $custom;
    } else {
      $out = $output;
    }
    if ($public && get_option('genuis_seo_sitemap_enabled', '1') === '1' && strpos($out, 'genuis-sitemap.xml') === false) {
      $out .= "\\nSitemap: " . esc_url_raw(home_url('/genuis-sitemap.xml')) . "\\n";
    }
    return $out;
  }

  public function shortcode_html_sitemap() {
    $types = ['page' => 'Pages', 'post' => 'Articles'];
    if (post_type_exists('product')) $types['product'] = 'Produits';
    $html = '<div class="genuis-html-sitemap">';
    foreach ($types as $pt => $label) {
      $items = get_posts(['post_type' => $pt, 'post_status' => 'publish', 'posts_per_page' => 100, 'orderby' => 'title', 'order' => 'ASC']);
      if (!$items) continue;
      $html .= '<h3>' . esc_html($label) . '</h3><ul>';
      foreach ($items as $p) {
        if (get_post_meta($p->ID, '_genuis_seo_noindex', true) === '1') continue;
        $html .= '<li><a href="' . esc_url(get_permalink($p->ID)) . '">' . esc_html(get_the_title($p->ID)) . '</a></li>';
      }
      $html .= '</ul>';
    }
    $html .= '</div>';
    return $html;
  }
}
`;

  const phpSocialSchema = `<?php
if (!defined('ABSPATH')) exit;

class Genuis_SEO_Social_Schema {
  public function __construct() {
    add_action('wp_head', [$this, 'render_social_meta'], 6);
    add_action('wp_head', [$this, 'render_schema_graph'], 8);
    add_shortcode('genuis_breadcrumbs', [$this, 'shortcode_breadcrumbs']);
  }

  private function competing_plugin_active() {
    return defined('WPSEO_VERSION') || class_exists('RankMath') || defined('AIOSEO_VERSION');
  }

  public function render_social_meta() {
    if ($this->competing_plugin_active() || !is_singular()) return;
    global $post;
    if (!$post) return;
    $title = get_post_meta($post->ID, '_genuis_seo_title', true) ?: get_the_title($post->ID);
    $desc = get_post_meta($post->ID, '_genuis_seo_desc', true) ?: wp_trim_words(wp_strip_all_tags($post->post_excerpt ?: $post->post_content), 24);
    $url = get_permalink($post->ID);
    $img = get_the_post_thumbnail_url($post->ID, 'large') ?: get_option('genuis_seo_default_og_image', '');
    $og_type = $post->post_type === 'post' ? 'article' : 'website';

    echo '<meta property="og:type" content="' . esc_attr($og_type) . '" />' . "\\n";
    echo '<meta property="og:site_name" content="' . esc_attr(get_bloginfo('name')) . '" />' . "\\n";
    echo '<meta property="og:title" content="' . esc_attr($title) . '" />' . "\\n";
    if ($desc) echo '<meta property="og:description" content="' . esc_attr($desc) . '" />' . "\\n";
    echo '<meta property="og:url" content="' . esc_url($url) . '" />' . "\\n";
    if ($img) echo '<meta property="og:image" content="' . esc_url($img) . '" />' . "\\n";
    echo '<meta name="twitter:card" content="' . ($img ? 'summary_large_image' : 'summary') . '" />' . "\\n";
    echo '<meta name="twitter:title" content="' . esc_attr($title) . '" />' . "\\n";
    if ($desc) echo '<meta name="twitter:description" content="' . esc_attr($desc) . '" />' . "\\n";
    if ($img) echo '<meta name="twitter:image" content="' . esc_url($img) . '" />' . "\\n";
  }

  public static function get_supported_schema_types() {
    return [
      'Article', 'Organization', 'WebSite', 'WebPage', 'LocalBusiness',
      'Product', 'FAQPage', 'HowTo', 'Event', 'VideoObject',
      'SoftwareApplication', 'Course', 'Person',
    ];
  }

  public function render_schema_graph() {
    if ($this->competing_plugin_active()) return;
    $home = home_url('/');
    $site_name = get_bloginfo('name');
    $org_name = get_option('genuis_seo_schema_org_name', '') ?: $site_name;
    $org_logo = get_option('genuis_seo_whitelabel_logo', '') ?: get_site_icon_url(512);
    $org_type = get_option('genuis_seo_schema_default_org', 'Organization');
    if (!in_array($org_type, ['Organization', 'LocalBusiness', 'Person'], true)) $org_type = 'Organization';

    $graph = [];
    $org_node = [
      '@type' => $org_type,
      '@id' => $home . '#organization',
      'name' => $org_name,
      'url' => $home,
    ];
    if ($org_logo) $org_node['logo'] = esc_url_raw($org_logo);
    $graph[] = $org_node;

    $graph[] = [
      '@type' => 'WebSite',
      '@id' => $home . '#website',
      'url' => $home,
      'name' => $site_name,
      'publisher' => ['@id' => $home . '#organization'],
      'potentialAction' => [
        '@type' => 'SearchAction',
        'target' => $home . '?s={search_term_string}',
        'query-input' => 'required name=search_term_string',
      ],
    ];

    if (is_singular()) {
      global $post;
      if ($post) {
        $url = get_permalink($post->ID);
        $title = get_post_meta($post->ID, '_genuis_seo_title', true) ?: get_the_title($post->ID);
        $desc = get_post_meta($post->ID, '_genuis_seo_desc', true) ?: wp_trim_words(wp_strip_all_tags($post->post_excerpt ?: $post->post_content), 24);
        $schema_type = get_post_meta($post->ID, '_genuis_seo_schema_type', true) ?: ($post->post_type === 'post' ? 'Article' : 'WebPage');
        if (!in_array($schema_type, self::get_supported_schema_types(), true)) $schema_type = 'WebPage';

        $page_node = [
          '@type' => $schema_type,
          '@id' => $url . '#primary',
          'url' => $url,
          'name' => $title,
          'headline' => $title,
          'description' => $desc,
          'isPartOf' => ['@id' => $home . '#website'],
          'publisher' => ['@id' => $home . '#organization'],
          'datePublished' => get_the_date('c', $post),
          'dateModified' => get_the_modified_date('c', $post),
        ];
        $thumb = get_the_post_thumbnail_url($post->ID, 'large');
        if ($thumb) $page_node['image'] = esc_url_raw($thumb);
        if ($schema_type === 'Article') {
          $page_node['author'] = ['@type' => 'Person', 'name' => get_the_author_meta('display_name', $post->post_author)];
        }
        $graph[] = $page_node;

        $crumbs = $this->build_breadcrumb_items($post);
        if (count($crumbs) >= 2) {
          $list = [];
          foreach ($crumbs as $i => $c) {
            $list[] = ['@type' => 'ListItem', 'position' => $i + 1, 'name' => $c['name'], 'item' => $c['url']];
          }
          $graph[] = ['@type' => 'BreadcrumbList', '@id' => $url . '#breadcrumbs', 'itemListElement' => $list];
        }
      }
    }

    $payload = ['@context' => 'https://schema.org', '@graph' => $graph];
    $json = wp_json_encode($payload, JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    if ($json) echo '<script type="application/ld+json">' . $json . '</script>' . "\\n";
  }

  private function build_breadcrumb_items($post) {
    $items = [['name' => 'Accueil', 'url' => home_url('/')]];
    if ($post->post_type === 'post') {
      $cats = get_the_category($post->ID);
      if (!empty($cats) && !is_wp_error($cats)) {
        $items[] = ['name' => $cats[0]->name, 'url' => get_category_link($cats[0]->term_id)];
      }
    } elseif ($post->post_parent) {
      $ancestors = array_reverse(get_post_ancestors($post->ID));
      foreach ($ancestors as $aid) {
        $items[] = ['name' => get_the_title($aid), 'url' => get_permalink($aid)];
      }
    }
    $items[] = ['name' => get_the_title($post->ID), 'url' => get_permalink($post->ID)];
    return $items;
  }

  public function shortcode_breadcrumbs() {
    if (!is_singular()) return '';
    global $post;
    if (!$post) return '';
    $items = $this->build_breadcrumb_items($post);
    $parts = [];
    foreach ($items as $i => $item) {
      if ($i === count($items) - 1) {
        $parts[] = '<span aria-current="page">' . esc_html($item['name']) . '</span>';
      } else {
        $parts[] = '<a href="' . esc_url($item['url']) . '">' . esc_html($item['name']) . '</a>';
      }
    }
    return '<nav class="genuis-breadcrumbs" aria-label="Fil d’Ariane">' . implode(' <span aria-hidden="true">›</span> ', $parts) . '</nav>';
  }
}
`;

  const phpRedirectsPro = `<?php
if (!defined('ABSPATH')) exit;

class Genuis_SEO_Redirects_Pro {
  public function __construct() {
    add_action('post_updated', [$this, 'auto_redirect_on_slug_change'], 10, 3);
    add_action('admin_post_genuis_export_redirects_csv', [$this, 'handle_export_csv']);
  }

  public function auto_redirect_on_slug_change($post_id, $post_after, $post_before) {
    if (get_option('genuis_seo_auto_slug_redirect', '1') !== '1') return;
    if (wp_is_post_revision($post_id) || wp_is_post_autosave($post_id)) return;
    if ($post_after->post_status !== 'publish' || $post_before->post_status !== 'publish') return;
    if ($post_after->post_name === $post_before->post_name) return;

    $old_url = home_url('/' . ltrim($post_before->post_name, '/') . '/');
    $old_path = wp_parse_url($old_url, PHP_URL_PATH);
    $new_url = get_permalink($post_id);
    $new_path = wp_parse_url($new_url, PHP_URL_PATH);
    if (!$old_path || !$new_url || $old_path === $new_path) return;

    if (!Genuis_SEO_DB_Schema::tables_ready()) return;
    global $wpdb;
    $wpdb->replace($wpdb->prefix . 'genuis_redirects', [
      'source_path' => substr($old_path, 0, 255),
      'target_url' => substr(esc_url_raw($new_url, ['http', 'https']), 0, 500),
      'status_code' => 301,
      'is_regex' => 0,
      'hits' => 0,
      'created_at' => current_time('mysql'),
    ]);
  }

  public static function validate_safe_regex($pattern) {
    $pattern = trim((string) $pattern);
    if ($pattern === '' || strlen($pattern) > 180) return false;
    // Reject obvious nested-quantifier ReDoS patterns
    if (preg_match('/\\\\([^)]*[+*][^)]*\\\\)[+*]/', $pattern)) return false;
    $delimited = '#' . str_replace('#', '\\\\#', $pattern) . '#i';
    $ok = @preg_match($delimited, '');
    return $ok !== false;
  }

  public static function match_redirect_for_path($uri) {
    if (!Genuis_SEO_DB_Schema::tables_ready()) return null;
    global $wpdb;
    $table = $wpdb->prefix . 'genuis_redirects';
    $exact = $wpdb->get_row($wpdb->prepare("SELECT id, source_path, target_url, status_code, is_regex FROM {$table} WHERE is_regex = 0 AND source_path = %s LIMIT 1", $uri));
    if ($exact) return $exact;

    $regex_rows = $wpdb->get_results("SELECT id, source_path, target_url, status_code, is_regex FROM {$table} WHERE is_regex = 1 ORDER BY id ASC LIMIT 80");
    if (!$regex_rows) return null;
    foreach ($regex_rows as $r) {
      if (!self::validate_safe_regex($r->source_path)) continue;
      $delimited = '#' . str_replace('#', '\\\\#', $r->source_path) . '#i';
      if (@preg_match($delimited, $uri)) {
        return $r;
      }
    }
    return null;
  }

  public function handle_export_csv() {
    if (!current_user_can('manage_options')) wp_die('Forbidden');
    check_admin_referer('gs_admin_actions');
    global $wpdb;
    $rows = $wpdb->get_results("SELECT source_path, target_url, status_code, is_regex, hits FROM {$wpdb->prefix}genuis_redirects ORDER BY id DESC", ARRAY_A) ?: [];
    header('Content-Type: text/csv; charset=UTF-8');
    header('Content-Disposition: attachment; filename="genuis-redirects.csv"');
    $out = fopen('php://output', 'w');
    fputcsv($out, ['source_path', 'target_url', 'status_code', 'is_regex', 'hits']);
    foreach ($rows as $row) fputcsv($out, $row);
    fclose($out);
    exit;
  }

  public static function import_csv_content($csv_text) {
    if (!Genuis_SEO_DB_Schema::tables_ready()) return 0;
    global $wpdb;
    $lines = preg_split('/\\r\\n|\\r|\\n/', trim((string) $csv_text));
    $count = 0;
    foreach ($lines as $idx => $line) {
      if ($idx === 0 && stripos($line, 'source_path') !== false) continue;
      if (trim($line) === '') continue;
      $cols = str_getcsv($line);
      if (count($cols) < 2) continue;
      $src = substr(sanitize_text_field(trim($cols[0])), 0, 255);
      $dst = substr(esc_url_raw(trim($cols[1]), ['http', 'https']), 0, 500);
      $code = isset($cols[2]) && in_array(intval($cols[2]), [301, 302, 307, 410, 451], true) ? intval($cols[2]) : 301;
      $is_regex = !empty($cols[3]) && intval($cols[3]) === 1 ? 1 : 0;
      if (!$src) continue;
      if ($is_regex && !self::validate_safe_regex($src)) continue;
      if (!$is_regex) $src = '/' . ltrim($src, '/');
      if (!in_array($code, [410, 451], true) && !$dst) continue;
      // Loop guard
      if (!$is_regex && $dst && wp_parse_url($dst, PHP_URL_PATH) === $src) continue;
      $wpdb->replace($wpdb->prefix . 'genuis_redirects', [
        'source_path' => $src,
        'target_url' => $dst,
        'status_code' => $code,
        'is_regex' => $is_regex,
        'hits' => 0,
        'created_at' => current_time('mysql'),
      ]);
      $count++;
    }
    return $count;
  }
}
`;

  const phpIndexNow = `<?php
if (!defined('ABSPATH')) exit;

class Genuis_SEO_IndexNow {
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
    $req = wp_parse_url($_SERVER['REQUEST_URI'] ?? '', PHP_URL_PATH) ?: '';
    if ($req === '/' . $key . '.txt') {
      header('Content-Type: text/plain; charset=UTF-8');
      echo $key;
      exit;
    }
  }

  public function on_publish($new_status, $old_status, $post) {
    if (get_option('genuis_seo_indexnow_enabled', '1') !== '1') return;
    if ($new_status !== 'publish') return;
    if (wp_is_post_revision($post->ID) || wp_is_post_autosave($post->ID)) return;
    if (!in_array($post->post_type, ['post', 'page', 'product'], true)) return;
    $url = get_permalink($post->ID);
    if ($url) self::ping_url($url);
  }

  public static function ping_url($url) {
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
      'timeout' => 5,
      'blocking' => false,
      'headers' => ['Content-Type' => 'application/json; charset=utf-8'],
      'body' => wp_json_encode($payload),
    ]);
    $log = get_option('genuis_seo_indexnow_log', []);
    if (!is_array($log)) $log = [];
    array_unshift($log, [
      'url' => esc_url_raw($url),
      'at' => current_time('mysql'),
      'status' => is_wp_error($res) ? 'error' : 'queued',
    ]);
    update_option('genuis_seo_indexnow_log', array_slice($log, 0, 30), false);
    return !is_wp_error($res);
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
    if (get_option('genuis_seo_auto_image_alt', '1') !== '1') return $attr;
    if (empty($attr['alt'])) {
      $attr['alt'] = sanitize_text_field($this->fallback_label($attachment));
    }
    if (empty($attr['title']) && get_option('genuis_seo_auto_image_title', '0') === '1') {
      $attr['title'] = sanitize_text_field($this->fallback_label($attachment));
    }
    if (empty($attr['loading'])) $attr['loading'] = 'lazy';
    return $attr;
  }

  public function inject_missing_alt_in_content($content) {
    if (get_option('genuis_seo_auto_image_alt', '1') !== '1' || is_admin() || is_feed()) return $content;
    $fallback = esc_attr(is_singular() ? get_the_title() : get_bloginfo('name'));
    return preg_replace_callback('/<img\\b([^>]*)>/i', function ($m) use ($fallback) {
      $attrs = $m[1];
      if (!preg_match('/\\balt\\s*=/i', $attrs)) {
        $attrs .= ' alt="' . $fallback . '"';
      }
      if (!preg_match('/\\bloading\\s*=/i', $attrs)) {
        $attrs .= ' loading="lazy"';
      }
      return '<img' . $attrs . '>';
    }, $content);
  }

  public static function scan_image_health($limit = 30) {
    $posts = get_posts(['post_type' => ['post', 'page', 'product'], 'post_status' => 'publish', 'posts_per_page' => intval($limit)]);
    $missing_alt = 0;
    $missing_dims = 0;
    $total = 0;
    foreach ($posts as $p) {
      if (preg_match_all('/<img\\b([^>]*)>/i', $p->post_content, $matches)) {
        foreach ($matches[1] as $attrs) {
          $total++;
          if (!preg_match('/\\balt\\s*=\\s*["\'][^"\']+["\']/i', $attrs)) $missing_alt++;
          if (!preg_match('/\\bwidth\\s*=/i', $attrs) || !preg_match('/\\bheight\\s*=/i', $attrs)) $missing_dims++;
        }
      }
    }
    return ['total' => $total, 'missing_alt' => $missing_alt, 'missing_dims' => $missing_dims];
  }
}
`;

  const phpWooSeo = `<?php
if (!defined('ABSPATH')) exit;

class Genuis_SEO_WooCommerce {
  public function __construct() {
    add_action('wp_head', [$this, 'render_product_schema'], 9);
    add_action('add_meta_boxes', [$this, 'add_gtin_box']);
    add_action('save_post_product', [$this, 'save_gtin_box']);
  }

  private function woo_active() {
    return class_exists('WooCommerce') && function_exists('wc_get_product');
  }

  public function add_gtin_box() {
    if (!$this->woo_active()) return;
    add_meta_box('genuis_woo_seo', 'Genuis SEO — Identifiants Produit (GTIN / Marque / MPN)', [$this, 'render_gtin_box'], 'product', 'side', 'default');
  }

  public function render_gtin_box($post) {
    wp_nonce_field('genuis_woo_save', 'genuis_woo_nonce');
    $gtin = get_post_meta($post->ID, '_genuis_woo_gtin', true);
    $mpn = get_post_meta($post->ID, '_genuis_woo_mpn', true);
    $brand = get_post_meta($post->ID, '_genuis_woo_brand', true);
    echo '<p><label>GTIN / EAN<br/><input type="text" name="genuis_woo_gtin" value="' . esc_attr($gtin) . '" class="widefat" /></label></p>';
    echo '<p><label>MPN<br/><input type="text" name="genuis_woo_mpn" value="' . esc_attr($mpn) . '" class="widefat" /></label></p>';
    echo '<p><label>Marque<br/><input type="text" name="genuis_woo_brand" value="' . esc_attr($brand) . '" class="widefat" /></label></p>';
  }

  public function save_gtin_box($post_id) {
    if (!isset($_POST['genuis_woo_nonce']) || !wp_verify_nonce($_POST['genuis_woo_nonce'], 'genuis_woo_save')) return;
    if (defined('DOING_AUTOSAVE') && DOING_AUTOSAVE) return;
    if (!current_user_can('edit_post', $post_id)) return;
    if (isset($_POST['genuis_woo_gtin'])) update_post_meta($post_id, '_genuis_woo_gtin', sanitize_text_field($_POST['genuis_woo_gtin']));
    if (isset($_POST['genuis_woo_mpn'])) update_post_meta($post_id, '_genuis_woo_mpn', sanitize_text_field($_POST['genuis_woo_mpn']));
    if (isset($_POST['genuis_woo_brand'])) update_post_meta($post_id, '_genuis_woo_brand', sanitize_text_field($_POST['genuis_woo_brand']));
  }

  public function render_product_schema() {
    if (!$this->woo_active() || !function_exists('is_product') || !is_product()) return;
    if (defined('WPSEO_VERSION') || class_exists('RankMath') || defined('AIOSEO_VERSION')) return;
    global $post;
    if (!$post) return;
    $product = wc_get_product($post->ID);
    if (!$product) return;
    $gtin = get_post_meta($post->ID, '_genuis_woo_gtin', true);
    $mpn = get_post_meta($post->ID, '_genuis_woo_mpn', true);
    $brand = get_post_meta($post->ID, '_genuis_woo_brand', true) ?: get_bloginfo('name');
    $schema = [
      '@context' => 'https://schema.org',
      '@type' => 'Product',
      'name' => $product->get_name(),
      'description' => wp_strip_all_tags($product->get_short_description() ?: $product->get_description()),
      'sku' => $product->get_sku() ?: ('P-' . $post->ID),
      'brand' => ['@type' => 'Brand', 'name' => $brand],
      'offers' => [
        '@type' => 'Offer',
        'url' => get_permalink($post->ID),
        'priceCurrency' => get_woocommerce_currency(),
        'price' => $product->get_price(),
        'availability' => $product->is_in_stock() ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock',
      ],
    ];
    if ($gtin) $schema['gtin'] = $gtin;
    if ($mpn) $schema['mpn'] = $mpn;
    $img = get_the_post_thumbnail_url($post->ID, 'large');
    if ($img) $schema['image'] = esc_url_raw($img);
    $json = wp_json_encode($schema, JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    if ($json) echo '<script type="application/ld+json">' . $json . '</script>' . "\\n";
  }
}
`;

  const phpMultilingualRoles = `<?php
if (!defined('ABSPATH')) exit;

class Genuis_SEO_Multilingual_Roles {
  public function __construct() {
    add_action('wp_head', [$this, 'render_hreflang_tags'], 7);
    add_action('init', [$this, 'ensure_role_caps']);
  }

  public function render_hreflang_tags() {
    if (!is_singular()) return;
    global $post;
    if (!$post) return;
    $links = [];
    if (function_exists('pll_get_post_translations')) {
      $trans = pll_get_post_translations($post->ID);
      if (is_array($trans) && count($trans) > 1) {
        foreach ($trans as $lang => $tid) {
          $links[$lang] = get_permalink($tid);
        }
      }
    } elseif (has_filter('wpml_element_trid') && has_filter('wpml_get_element_translations')) {
      $trid = apply_filters('wpml_element_trid', null, $post->ID, 'post_' . $post->post_type);
      $trans = $trid ? apply_filters('wpml_get_element_translations', null, $trid, 'post_' . $post->post_type) : [];
      if (is_array($trans) && count($trans) > 1) {
        foreach ($trans as $lang => $obj) {
          if (!empty($obj->element_id)) $links[$lang] = get_permalink(intval($obj->element_id));
        }
      }
    }
    if (empty($links)) return;
    foreach ($links as $lang => $url) {
      echo '<link rel="alternate" hreflang="' . esc_attr($lang) . '" href="' . esc_url($url) . '" />' . "\\n";
    }
    $default_url = reset($links);
    if ($default_url) {
      echo '<link rel="alternate" hreflang="x-default" href="' . esc_url($default_url) . '" />' . "\\n";
    }
  }

  public static function get_seo_caps() {
    return [
      'genuis_seo_edit' => 'Éditer titres/méta & score SEO',
      'genuis_seo_manage_redirects' => 'Gérer 404 & redirections',
      'genuis_seo_manage_settings' => 'Administrer réglages & HMAC',
    ];
  }

  public function ensure_role_caps() {
    $admin = get_role('administrator');
    if ($admin) {
      foreach (array_keys(self::get_seo_caps()) as $cap) {
        if (!$admin->has_cap($cap)) $admin->add_cap($cap);
      }
    }
    $editor = get_role('editor');
    if ($editor && !$editor->has_cap('genuis_seo_edit') && get_option('genuis_seo_roles_init') !== '1') {
      $editor->add_cap('genuis_seo_edit');
      update_option('genuis_seo_roles_init', '1', false);
    }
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
  }

  public function add_score_metabox() {
    foreach (['post', 'page', 'product'] as $screen) {
      add_meta_box('genuis_content_score', 'Genuis SEO — Score On-Page (0–100) & Anti-Cannibalisation', [$this, 'render_box'], $screen, 'normal', 'high');
    }
  }

  public function render_box($post) {
    wp_nonce_field('genuis_score_save', 'genuis_score_nonce');
    $kws = get_post_meta($post->ID, '_genuis_seo_focus_keywords', true) ?: '';
    $schema_type = get_post_meta($post->ID, '_genuis_seo_schema_type', true) ?: ($post->post_type === 'post' ? 'Article' : 'WebPage');
    $nonce = wp_create_nonce('genuis_cannibal_nonce');
    ?>
    <div style="font-size:12px;line-height:1.5;">
      <div style="display:flex;gap:12px;flex-wrap:wrap;align-items:center;margin-bottom:10px;">
        <div style="flex:1;min-width:220px;">
          <label><strong>Mots-clés cibles (jusqu’à 5, séparés par virgule)</strong></label><br/>
          <input type="text" id="gs-focus-kws" name="genuis_seo_focus_keywords" value="<?php echo esc_attr($kws); ?>" class="large-text" placeholder="ex: seo local cotonou, agence seo bénin" />
        </div>
        <div>
          <label><strong>Type Schema JSON-LD</strong></label><br/>
          <select name="genuis_seo_schema_type">
            <?php foreach (Genuis_SEO_Social_Schema::get_supported_schema_types() as $st): ?>
              <option value="<?php echo esc_attr($st); ?>" <?php selected($schema_type, $st); ?>><?php echo esc_html($st); ?></option>
            <?php endforeach; ?>
          </select>
        </div>
        <div style="text-align:center;min-width:90px;padding:8px 12px;border-radius:10px;background:#f1f5f9;border:1px solid #cbd5e1;">
          <div style="font-size:10px;color:#475569;">SCORE</div>
          <div id="gs-score-val" style="font-size:22px;font-weight:800;color:#0d9488;">--</div>
        </div>
      </div>
      <div id="gs-score-checks" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:6px;margin-bottom:10px;"></div>
      <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;">
        <button type="button" class="button" id="gs-recalc-score">Recalculer le score</button>
        <button type="button" class="button" id="gs-check-cannibal">Vérifier la cannibalisation locale</button>
        <span id="gs-cannibal-out" style="color:#475569;"></span>
      </div>
    </div>
    <script>
    (function(){
      function computeScore(){
        const kwRaw = (document.getElementById('gs-focus-kws')?.value || '').trim();
        const kws = kwRaw.split(',').map(s => s.trim().toLowerCase()).filter(Boolean).slice(0, 5);
        const primary = kws[0] || '';
        const titleEl = document.querySelector('input[name="genuis_seo_title"]') || document.getElementById('title');
        const descEl = document.querySelector('textarea[name="genuis_seo_desc"]');
        const contentEl = document.getElementById('content');
        const title = (titleEl?.value || '').trim();
        const desc = (descEl?.value || '').trim();
        const rawContent = (contentEl?.value || '').replace(/<[^>]+>/g, ' ').trim();
        const words = rawContent ? rawContent.split(/\\s+/).length : 0;
        const lowerTitle = title.toLowerCase(), lowerDesc = desc.toLowerCase(), lowerContent = rawContent.toLowerCase();
        const first150 = lowerContent.slice(0, 600);
        const hasHeading = /<h[2-3][^>]*>/i.test(contentEl?.value || '');
        const hasInternalLink = (contentEl?.value || '').includes(window.location.hostname);
        const checks = [
          { ok: primary.length > 0, label: 'Mot-clé principal défini', pts: 10 },
          { ok: primary && lowerTitle.includes(primary), label: 'Mot-clé présent dans le titre', pts: 15 },
          { ok: title.length >= 30 && title.length <= 65, label: 'Longueur titre idéale (30–65 car.)', pts: 10 },
          { ok: desc.length >= 110 && desc.length <= 165, label: 'Meta description optimale (110–165 car.)', pts: 10 },
          { ok: primary && lowerDesc.includes(primary), label: 'Mot-clé dans la meta description', pts: 10 },
          { ok: primary && first150.includes(primary), label: 'Mot-clé dans l’introduction', pts: 10 },
          { ok: words >= 450, label: 'Volume contenu >= 450 mots (' + words + ')', pts: 15 },
          { ok: hasHeading, label: 'Sous-titres H2/H3 présents', pts: 10 },
          { ok: hasInternalLink, label: 'Lien interne détecté', pts: 10 },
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
          box.innerHTML = checks.map(c =>
            '<div style="padding:5px 8px;border-radius:6px;background:' + (c.ok ? '#ecfdf5' : '#fef2f2') + ';color:' + (c.ok ? '#065f46' : '#991b1b') + ';">' +
            (c.ok ? '✓ ' : '✗ ') + c.label + ' (+' + c.pts + ')</div>'
          ).join('');
        }
      }
      document.getElementById('gs-recalc-score')?.addEventListener('click', computeScore);
      document.getElementById('gs-focus-kws')?.addEventListener('input', computeScore);
      document.getElementById('gs-check-cannibal')?.addEventListener('click', async () => {
        const out = document.getElementById('gs-cannibal-out');
        const kw = (document.getElementById('gs-focus-kws')?.value || '').split(',')[0].trim();
        if (!kw) { out.textContent = 'Saisissez au moins un mot-clé principal.'; return; }
        out.textContent = 'Analyse locale en cours...';
        const fd = new FormData();
        fd.append('action', 'genuis_check_cannibalization');
        fd.append('nonce', '<?php echo esc_js($nonce); ?>');
        fd.append('post_id', '<?php echo intval($post->ID); ?>');
        fd.append('keyword', kw);
        const r = await fetch(ajaxurl, { method: 'POST', body: fd });
        const j = await r.json();
        if (!j.success) { out.textContent = 'Erreur : ' + j.data; return; }
        if (!j.data.conflicts.length) {
          out.style.color = '#059669';
          out.textContent = 'Aucune cannibalisation détectée pour « ' + kw + ' ».';
        } else {
          out.style.color = '#b45309';
          out.textContent = 'Alerte : ' + j.data.conflicts.length + ' autre(s) page(s) ciblent déjà ce mot-clé : ' + j.data.conflicts.map(c => c.title).join(', ');
        }
      });
      computeScore();
    })();
    </script>
    <?php
  }

  public function save_focus_keywords($post_id) {
    if (!isset($_POST['genuis_score_nonce']) || !wp_verify_nonce($_POST['genuis_score_nonce'], 'genuis_score_save')) return;
    if (defined('DOING_AUTOSAVE') && DOING_AUTOSAVE) return;
    if (!current_user_can('edit_post', $post_id)) return;
    if (isset($_POST['genuis_seo_focus_keywords'])) {
      $parts = array_slice(array_filter(array_map('sanitize_text_field', array_map('trim', explode(',', $_POST['genuis_seo_focus_keywords'])))), 0, 5);
      update_post_meta($post_id, '_genuis_seo_focus_keywords', implode(', ', $parts));
    }
    if (isset($_POST['genuis_seo_schema_type'])) {
      $st = sanitize_text_field($_POST['genuis_seo_schema_type']);
      if (in_array($st, Genuis_SEO_Social_Schema::get_supported_schema_types(), true)) {
        update_post_meta($post_id, '_genuis_seo_schema_type', $st);
      }
    }
  }

  public function ajax_check_cannibalization() {
    check_ajax_referer('genuis_cannibal_nonce', 'nonce');
    if (!current_user_can('edit_posts')) wp_send_json_error('forbidden');
    $post_id = intval($_POST['post_id'] ?? 0);
    $kw = strtolower(trim(sanitize_text_field($_POST['keyword'] ?? '')));
    if (!$kw) wp_send_json_error('empty_keyword');
    global $wpdb;
    $like = '%' . $wpdb->esc_like($kw) . '%';
    $rows = $wpdb->get_results($wpdb->prepare(
      "SELECT DISTINCT p.ID, p.post_title FROM {$wpdb->posts} p
       LEFT JOIN {$wpdb->postmeta} pm ON (p.ID = pm.post_id AND pm.meta_key = '_genuis_seo_focus_keywords')
       WHERE p.post_status = 'publish' AND p.post_type IN ('post','page','product') AND p.ID != %d
       AND (LOWER(pm.meta_value) LIKE %s OR LOWER(p.post_title) LIKE %s)
       LIMIT 10",
      $post_id, $like, $like
    ), ARRAY_A) ?: [];
    $conflicts = array_map(function ($r) {
      return ['id' => intval($r['ID']), 'title' => $r['post_title'], 'url' => get_permalink(intval($r['ID']))];
    }, $rows);
    wp_send_json_success(['conflicts' => $conflicts]);
  }
}
`;

  const phpInternalLinks = `<?php
if (!defined('ABSPATH')) exit;

class Genuis_SEO_Internal_Links {
  public function __construct() {
    add_shortcode('genuis_track_link', [$this, 'shortcode_track_link']);
  }

  public static function get_orphan_pages($limit = 20) {
    $posts = get_posts(['post_type' => ['post', 'page'], 'post_status' => 'publish', 'posts_per_page' => 120]);
    $all_content = '';
    foreach ($posts as $p) $all_content .= ' ' . $p->post_content;
    $orphans = [];
    $front_id = intval(get_option('page_on_front', 0));
    foreach ($posts as $p) {
      if ($p->ID === $front_id) continue;
      $slug = $p->post_name;
      if ($slug && strpos($all_content, '/' . $slug) === false && strpos($all_content, 'p=' . $p->ID) === false) {
        $orphans[] = ['id' => $p->ID, 'title' => get_the_title($p->ID), 'url' => get_permalink($p->ID)];
        if (count($orphans) >= intval($limit)) break;
      }
    }
    return $orphans;
  }

  public static function get_content_decay_alerts($limit = 20) {
    $cutoff = gmdate('Y-m-d H:i:s', time() - 180 * 86400);
    global $wpdb;
    $rows = $wpdb->get_results($wpdb->prepare(
      "SELECT ID, post_title, post_modified, post_content FROM {$wpdb->posts}
       WHERE post_status = 'publish' AND post_type IN ('post','page') AND post_modified < %s
       ORDER BY post_modified ASC LIMIT %d",
      $cutoff, intval($limit)
    ), ARRAY_A) ?: [];
    $out = [];
    foreach ($rows as $r) {
      $words = str_word_count(wp_strip_all_tags($r['post_content']));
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
    $kws = array_filter(array_map('trim', explode(',', strtolower((string) get_post_meta($post_id, '_genuis_seo_focus_keywords', true)))));
    $words = array_unique(array_merge($kws, array_filter(explode(' ', strtolower(preg_replace('/[^a-zA-Z0-9\\s]/u', ' ', $source->post_title))), function ($w) { return strlen($w) >= 5; })));
    if (empty($words)) return [];
    $candidates = get_posts(['post_type' => ['post', 'page', 'product'], 'post_status' => 'publish', 'posts_per_page' => 60, 'exclude' => [$post_id]]);
    $scored = [];
    foreach ($candidates as $c) {
      $hay = strtolower($c->post_title . ' ' . wp_strip_all_tags($c->post_excerpt));
      $hits = 0;
      foreach ($words as $w) { if (strpos($hay, $w) !== false) $hits++; }
      if ($hits > 0) $scored[] = ['id' => $c->ID, 'title' => get_the_title($c->ID), 'url' => get_permalink($c->ID), 'score' => $hits];
    }
    usort($scored, function ($a, $b) { return $b['score'] <=> $a['score']; });
    return array_slice($scored, 0, intval($limit));
  }

  // [genuis_track_link type="whatsapp" target="https://wa.me/..." label="Discuter sur WhatsApp" class="button"]
  public function shortcode_track_link($atts) {
    $a = shortcode_atts([
      'type' => 'whatsapp',
      'target' => '',
      'label' => 'Nous contacter',
      'class' => 'genuis-tracked-cta',
    ], $atts);
    $url = esc_url($a['target'], ['http', 'https', 'tel', 'mailto']);
    if (!$url) return '';
    $type = sanitize_key($a['type']);
    return '<a href="' . $url . '" class="' . esc_attr($a['class']) . '" data-genuis-event="' . esc_attr($type) . '_click" rel="noopener">' . esc_html($a['label']) . '</a>';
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
