/**
 * WordPress plugin extra modules & enqueued assets:
 * - Genuis SEO Auto-Translator (worldwide locale auto-translation + regional MO/JSON fallback)
 * - Ultra-complete WhatsAds & Geniis IA in-WordPress modals + WooCommerce & Floating WhatsApp
 * - WPBakery native vc_map integration
 * - Enqueued CSS & JS assets (modals, Gutenberg block sidebar, GDPR cookie banner)
 */

export function buildSharedQrJsHelper(): string {
  return `window.gseoMakeQrSvg = function(text, size) {
  size = Number(size) || 140;
  var expTable = new Uint8Array(512), logTable = new Uint8Array(256);
  for (var i = 0, x = 1; i < 255; i++) {
    expTable[i] = x; expTable[i + 255] = x; logTable[x] = i;
    x = (x << 1) ^ (x >= 128 ? 0x11d : 0);
  }
  function gfMul(a, b) { return (a === 0 || b === 0) ? 0 : expTable[logTable[a] + logTable[b]]; }
  function rsPoly(deg) {
    var p = [1];
    for (var i = 0; i < deg; i++) {
      var np = new Array(p.length + 1);
      np[0] = gfMul(p[0], expTable[i]);
      for (var j = 1; j < p.length; j++) np[j] = gfMul(p[j], expTable[i]) ^ p[j - 1];
      np[p.length] = p[p.length - 1];
      p = np;
    }
    return p.reverse();
  }
  function rsEncode(data, ecLen) {
    var gen = rsPoly(ecLen), ec = new Array(ecLen).fill(0);
    for (var i = 0; i < data.length; i++) {
      var lead = data[i] ^ ec[0];
      for (var j = 0; j < ecLen - 1; j++) ec[j] = ec[j + 1] ^ gfMul(lead, gen[j + 1]);
      ec[ecLen - 1] = gfMul(lead, gen[ecLen]);
    }
    return ec;
  }
  function versionBits(v) {
    var d = v << 12;
    for (var i = 5; i >= 0; i--) {
      if ((d >> (i + 12)) & 1) d ^= (0x1f25 << i);
    }
    return (v << 12) | d;
  }
  var raw = (typeof TextEncoder !== 'undefined') ? new TextEncoder().encode(String(text || '')) : [];
  if (!raw.length && text) {
    var tmp = [];
    for (var si = 0; si < text.length; si++) tmp.push(text.charCodeAt(si) & 0xff);
    raw = tmp;
  }
  var len = raw.length;
  var specs = [
    {ver:1,  maxBytes:17,  totalData:19,  ecPerBlk:7,  g1:[1,19],  g2:[0,0],  n:21, align:[]},
    {ver:2,  maxBytes:32,  totalData:34,  ecPerBlk:10, g1:[1,34],  g2:[0,0],  n:25, align:[6,18]},
    {ver:3,  maxBytes:53,  totalData:55,  ecPerBlk:15, g1:[1,55],  g2:[0,0],  n:29, align:[6,22]},
    {ver:4,  maxBytes:78,  totalData:80,  ecPerBlk:20, g1:[1,80],  g2:[0,0],  n:33, align:[6,26]},
    {ver:5,  maxBytes:106, totalData:108, ecPerBlk:26, g1:[1,108], g2:[0,0],  n:37, align:[6,30]},
    {ver:6,  maxBytes:134, totalData:136, ecPerBlk:18, g1:[2,68],  g2:[0,0],  n:41, align:[6,34]},
    {ver:7,  maxBytes:154, totalData:156, ecPerBlk:20, g1:[2,78],  g2:[0,0],  n:45, align:[6,22,38]},
    {ver:8,  maxBytes:192, totalData:194, ecPerBlk:24, g1:[2,97],  g2:[0,0],  n:49, align:[6,24,42]},
    {ver:9,  maxBytes:230, totalData:232, ecPerBlk:30, g1:[2,116], g2:[0,0],  n:53, align:[6,26,46]},
    {ver:10, maxBytes:271, totalData:274, ecPerBlk:18, g1:[2,68],  g2:[2,69], n:57, align:[6,28,50]}
  ];
  var sp = null;
  for (var k = 0; k < specs.length; k++) {
    if (len <= specs[k].maxBytes) { sp = specs[k]; break; }
  }
  if (!sp) {
    return '<div style="font-size:11px;color:#b45309;text-align:center;padding:8px;">QR &gt;271 B</div>';
  }
  var ver = sp.ver, totalData = sp.totalData, ecPerBlk = sp.ecPerBlk, n = sp.n;
  var bitStream = [];
  function pushBits(val, count) {
    for (var b = count - 1; b >= 0; b--) bitStream.push((val >> b) & 1);
  }
  pushBits(4, 4);
  pushBits(len, ver >= 10 ? 16 : 8);
  for (var i = 0; i < len; i++) pushBits(raw[i], 8);
  for (var t = 0; t < 4 && bitStream.length < totalData * 8; t++) bitStream.push(0);
  while (bitStream.length % 8 !== 0) bitStream.push(0);
  var buf = [];
  for (var i = 0; i < bitStream.length; i += 8) {
    var bVal = 0;
    for (var j = 0; j < 8; j++) bVal = (bVal << 1) | bitStream[i + j];
    buf.push(bVal);
  }
  var pad = [0xec, 0x11], pi = 0;
  while (buf.length < totalData) { buf.push(pad[pi % 2]); pi++; }
  var dataBlks = [], ecBlks = [], off = 0;
  for (var g = 0; g < sp.g1[0]; g++) {
    var sl1 = buf.slice(off, off + sp.g1[1]); off += sp.g1[1];
    dataBlks.push(sl1); ecBlks.push(rsEncode(sl1, ecPerBlk));
  }
  for (var g = 0; g < sp.g2[0]; g++) {
    var sl2 = buf.slice(off, off + sp.g2[1]); off += sp.g2[1];
    dataBlks.push(sl2); ecBlks.push(rsEncode(sl2, ecPerBlk));
  }
  var maxD = Math.max(sp.g1[1], sp.g2[1]);
  var allBytes = [];
  for (var di = 0; di < maxD; di++) {
    for (var bi = 0; bi < dataBlks.length; bi++) {
      if (di < dataBlks[bi].length) allBytes.push(dataBlks[bi][di]);
    }
  }
  for (var ei = 0; ei < ecPerBlk; ei++) {
    for (var bi = 0; bi < ecBlks.length; bi++) allBytes.push(ecBlks[bi][ei]);
  }
  var bits = [];
  for (var i = 0; i < allBytes.length; i++) {
    for (var b = 7; b >= 0; b--) bits.push((allBytes[i] >> b) & 1);
  }
  var mat = [], reserved = [];
  for (var r = 0; r < n; r++) { mat[r] = new Uint8Array(n); reserved[r] = new Uint8Array(n); }
  function putFinder(ox, oy) {
    for (var y = -1; y <= 7; y++) for (var x = -1; x <= 7; x++) {
      var px = ox + x, py = oy + y;
      if (px >= 0 && px < n && py >= 0 && py < n) {
        reserved[py][px] = 1;
        if (x >= 0 && x <= 6 && y >= 0 && y <= 6) {
          mat[py][px] = (x === 0 || x === 6 || y === 0 || y === 6 || (x >= 2 && x <= 4 && y >= 2 && y <= 4)) ? 1 : 0;
        } else { mat[py][px] = 0; }
      }
    }
  }
  function putAlign(cx, cy) {
    for (var dy = -2; dy <= 2; dy++) for (var dx = -2; dx <= 2; dx++) {
      var px = cx + dx, py = cy + dy;
      if (px >= 0 && px < n && py >= 0 && py < n) {
        reserved[py][px] = 1;
        var d = Math.max(Math.abs(dx), Math.abs(dy));
        mat[py][px] = (d === 2 || d === 0) ? 1 : 0;
      }
    }
  }
  putFinder(0, 0); putFinder(n - 7, 0); putFinder(0, n - 7);
  if (sp.align.length) {
    for (var ai = 0; ai < sp.align.length; ai++) for (var aj = 0; aj < sp.align.length; aj++) {
      var acx = sp.align[ai], acy = sp.align[aj];
      if ((acx === 6 && acy === 6) || (acx === 6 && acy === n - 7) || (acx === n - 7 && acy === 6)) continue;
      putAlign(acx, acy);
    }
  }
  for (var i = 8; i < n - 8; i++) {
    reserved[6][i] = 1; mat[6][i] = (i % 2 === 0) ? 1 : 0;
    reserved[i][6] = 1; mat[i][6] = (i % 2 === 0) ? 1 : 0;
  }
  reserved[4 * ver + 9][8] = 1; mat[4 * ver + 9][8] = 1;
  for (var i = 0; i < 9; i++) { reserved[8][i] = 1; reserved[i][8] = 1; }
  for (var i = n - 8; i < n; i++) { reserved[8][i] = 1; reserved[i][8] = 1; }
  if (ver >= 7) {
    var vb = versionBits(ver);
    for (var k = 0; k < 18; k++) {
      var bit = (vb >> k) & 1;
      var vr = Math.floor(k / 3), vc = n - 11 + (k % 3);
      reserved[vr][vc] = 1; mat[vr][vc] = bit;
      reserved[vc][vr] = 1; mat[vc][vr] = bit;
    }
  }
  var bitIdx = 0, dir = -1, col = n - 1;
  while (col > 0) {
    if (col === 6) col--;
    for (var row = 0; row < n; row++) {
      var r = (dir === -1) ? (n - 1 - row) : row;
      for (var c = 0; c < 2; c++) {
        var x = col - c;
        if (!reserved[r][x]) {
          var val = (bitIdx < bits.length) ? bits[bitIdx] : 0;
          bitIdx++;
          if ((r + x) % 2 === 0) val ^= 1;
          mat[r][x] = val;
        }
      }
    }
    dir = -dir; col -= 2;
  }
  var fmt = 0x77c4, fbits = [];
  for (var b = 14; b >= 0; b--) fbits.push((fmt >> b) & 1);
  var fpos1 = [[8,0],[8,1],[8,2],[8,3],[8,4],[8,5],[8,7],[8,8],[7,8],[5,8],[4,8],[3,8],[2,8],[1,8],[0,8]];
  var fpos2 = [[n-1,8],[n-2,8],[n-3,8],[n-4,8],[n-5,8],[n-6,8],[n-7,8],[8,n-8],[8,n-7],[8,n-6],[8,n-5],[8,n-4],[8,n-3],[8,n-2],[8,n-1]];
  for (var i = 0; i < 15; i++) {
    mat[fpos1[i][0]][fpos1[i][1]] = fbits[i];
    mat[fpos2[i][0]][fpos2[i][1]] = fbits[i];
  }
  var qz = 4, tot = n + qz * 2;
  var svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + tot + ' ' + tot + '" width="' + size + '" height="' + size + '" shape-rendering="crispEdges"><rect width="' + tot + '" height="' + tot + '" fill="#fff"/>';
  for (var y = 0; y < n; y++) for (var x = 0; x < n; x++) {
    if (mat[y][x]) svg += '<rect x="' + (x + qz) + '" y="' + (y + qz) + '" width="1" height="1" fill="#0f172a"/>';
  }
  return svg + '</svg>';
};`;
}

export function buildAutoTranslatorPhp(bundledLocales: string[]): string {
  const bundledPhp = bundledLocales.map((l) => `'${l}'`).join(', ');
  return `<?php
if (!defined('ABSPATH')) exit;

class Genuis_SEO_Auto_Translator {
  private static $bundled_locales = [${bundledPhp}];
  private static $runtime_dict = null;
  private static $resolved_locale = null;

  public static function init() {
    add_action('init', [__CLASS__, 'load_translations'], 0);
    add_filter('load_textdomain_mofile', [__CLASS__, 'fallback_regional_mofile'], 10, 2);
    add_filter('pre_load_script_translation_file', [__CLASS__, 'fallback_regional_script_json'], 10, 3);
    add_filter('gettext_genuis-seo', [__CLASS__, 'filter_gettext'], 10, 3);
    add_filter('gettext_with_context_genuis-seo', [__CLASS__, 'filter_gettext_ctx'], 10, 4);
    add_filter('ngettext_genuis-seo', [__CLASS__, 'filter_ngettext'], 10, 5);
    add_action('admin_init', [__CLASS__, 'maybe_auto_sync_locale']);
    add_action('wp_ajax_genuis_sync_locale', [__CLASS__, 'ajax_sync_locale']);
  }

  public static function get_bundled_locales() {
    return self::$bundled_locales;
  }

  public static function resolve_locale() {
    if (self::$resolved_locale !== null && !is_admin()) {
      return self::$resolved_locale;
    }
    $loc = '';
    if (!is_admin()) {
      if (function_exists('pll_current_language')) {
        $pll = pll_current_language('locale');
        if (is_string($pll) && $pll !== '') $loc = $pll;
      }
      if ($loc === '' && has_filter('wpml_current_language')) {
        $wpml = apply_filters('wpml_current_language', null);
        if (is_string($wpml) && $wpml !== '') $loc = $wpml;
      }
    }
    if ($loc === '' && function_exists('determine_locale')) {
      $loc = determine_locale();
    }
    if ($loc === '') {
      $loc = get_locale();
    }
    $loc = preg_replace('/[^A-Za-z0-9_-]/', '', (string) $loc);
    self::$resolved_locale = $loc ?: 'fr_FR';
    return self::$resolved_locale;
  }

  public static function map_to_bundled_locale($locale) {
    $norm = str_replace('-', '_', trim((string) $locale));
    if (in_array($norm, self::$bundled_locales, true)) return $norm;
    $lang = strtolower(substr($norm, 0, 2));
    if ($lang === 'fr') return 'fr_FR';
    $lang_map = [
      'en' => 'en_US',
      'es' => 'es_ES',
      'de' => 'de_DE',
      'pt' => 'pt_BR',
      'it' => 'it_IT',
      'nl' => 'nl_NL',
      'ar' => 'ar',
      'ja' => 'ja',
      'zh' => 'zh_CN',
      'ru' => 'ru_RU',
      'tr' => 'tr_TR',
      'pl' => 'pl_PL',
      'ko' => 'ko_KR',
      'hi' => 'hi_IN',
    ];
    if (isset($lang_map[$lang]) && in_array($lang_map[$lang], self::$bundled_locales, true)) {
      return $lang_map[$lang];
    }
    return '';
  }

  public static function load_translations() {
    $rel_lang = dirname(plugin_basename(GENUIS_SEO_PLUGIN_FILE)) . '/languages';
    load_plugin_textdomain('genuis-seo', false, $rel_lang);
    self::load_runtime_dict();
  }

  public static function fallback_regional_mofile($mofile, $domain) {
    if ($domain !== 'genuis-seo') return $mofile;
    if (is_string($mofile) && file_exists($mofile)) return $mofile;
    $locale = self::resolve_locale();
    $mapped = self::map_to_bundled_locale($locale);
    if ($mapped !== '' && $mapped !== 'fr_FR') {
      $candidate = dirname(GENUIS_SEO_PLUGIN_FILE) . '/languages/genuis-seo-' . $mapped . '.mo';
      if (file_exists($candidate)) return $candidate;
    }
    return $mofile;
  }

  public static function fallback_regional_script_json($file, $handle, $domain) {
    if ($domain !== 'genuis-seo') return $file;
    if (is_string($file) && file_exists($file)) return $file;
    $locale = self::resolve_locale();
    $mapped = self::map_to_bundled_locale($locale);
    if ($mapped !== '' && $mapped !== 'fr_FR') {
      $candidate = dirname(GENUIS_SEO_PLUGIN_FILE) . '/languages/genuis-seo-' . $mapped . '-' . $handle . '.json';
      if (file_exists($candidate)) return $candidate;
    }
    return $file;
  }

  public static function read_pot_msgids() {
    $pot_path = dirname(GENUIS_SEO_PLUGIN_FILE) . '/languages/genuis-seo.pot';
    if (!file_exists($pot_path)) return [];
    $raw = file_get_contents($pot_path);
    if (!is_string($raw) || $raw === '') return [];
    $ids = [];
    if (preg_match_all('/^msgid "((?:\\\\.|[^"\\\\])+)"$/m', $raw, $m)) {
      foreach ($m[1] as $line) {
        $id = str_replace(['\\\\"', '\\\\n', '\\\\\\\\'], ['"', "\\n", '\\\\'], $line);
        if ($id !== '') $ids[] = $id;
      }
    }
    return array_values(array_unique($ids));
  }

  private static function load_runtime_dict() {
    $loc = self::resolve_locale();
    $mapped = self::map_to_bundled_locale($loc);
    if ($mapped === 'fr_FR' || ($mapped !== '' && file_exists(dirname(GENUIS_SEO_PLUGIN_FILE) . '/languages/genuis-seo-' . $mapped . '.mo'))) {
      self::$runtime_dict = [];
      return;
    }
    $cached = get_option('genuis_seo_i18n_cache_' . sanitize_key($loc), []);
    if (empty($cached) && strpos($loc, '_') !== false) {
      $base_lang = strtolower(substr($loc, 0, 2));
      $cached = get_option('genuis_seo_i18n_cache_' . sanitize_key($base_lang), []);
    }
    self::$runtime_dict = is_array($cached) ? $cached : [];
  }

  public static function get_active_js_dictionary() {
    $loc = self::resolve_locale();
    $mapped = self::map_to_bundled_locale($loc);
    if ($mapped === 'fr_FR') return [];
    if ($mapped !== '') {
      $po_json = dirname(GENUIS_SEO_PLUGIN_FILE) . '/languages/genuis-seo-' . $mapped . '-genuis-seo-gutenberg.json';
      if (file_exists($po_json)) {
        $raw = json_decode((string) file_get_contents($po_json), true);
        if (is_array($raw['locale_data']['messages'] ?? null)) {
          $flat = [];
          foreach ($raw['locale_data']['messages'] as $k => $arr) {
            if ($k !== '' && is_array($arr) && !empty($arr[0])) $flat[$k] = (string) $arr[0];
          }
          return $flat;
        }
      }
    }
    if (self::$runtime_dict === null) self::load_runtime_dict();
    return is_array(self::$runtime_dict) ? self::$runtime_dict : [];
  }

  public static function sync_locale_from_saas($target_locale = '') {
    $loc = $target_locale !== '' ? preg_replace('/[^A-Za-z0-9_-]/', '', $target_locale) : self::resolve_locale();
    $mapped = self::map_to_bundled_locale($loc);
    if ($mapped !== '') {
      return ['status' => 'bundled', 'locale' => $loc, 'mapped' => $mapped, 'count' => count(self::read_pot_msgids())];
    }
    $strings = self::read_pot_msgids();
    if (empty($strings)) {
      return new WP_Error('gseo_empty_pot', 'Catalogue vide.');
    }
    $candidates = class_exists('Genuis_SEO_Config') ? Genuis_SEO_Config::get_candidate_saas_urls() : [];
    if (empty($candidates)) {
      return new WP_Error('gseo_no_saas', 'URL SaaS Genuis SEO non configurée.');
    }
    $chunks = array_chunk(array_slice($strings, 0, 1000), 400);
    $merged = [];
    $used_source = 'saas';
    foreach ($chunks as $chunk) {
      $body = wp_json_encode([
        'locale' => $loc,
        'languageName' => $loc,
        'strings' => $chunk,
      ]);
      $chunk_ok = false;
      foreach ($candidates as $base_url) {
        $res = wp_remote_post(rtrim($base_url, '/') . '/api/wordpress/translate-catalog', [
          'timeout' => 30,
          'headers' => ['Content-Type' => 'application/json'],
          'body' => $body,
        ]);
        if (is_wp_error($res)) continue;
        if (intval(wp_remote_retrieve_response_code($res)) === 200) {
          $data = json_decode((string) wp_remote_retrieve_body($res), true);
          if (!empty($data['ok']) && is_array($data['translations'] ?? null)) {
            foreach ($data['translations'] as $k => $v) {
              if (is_string($k) && is_string($v) && $v !== '') $merged[$k] = wp_strip_all_tags($v, false);
            }
            if (!empty($data['source'])) $used_source = (string) $data['source'];
            $chunk_ok = true;
            break;
          }
        }
      }
      if (!$chunk_ok) {
        return new WP_Error('gseo_i18n_sync_failed', 'Serveur de traduction indisponible.');
      }
    }
    update_option('genuis_seo_i18n_cache_' . sanitize_key($loc), $merged, false);
    self::$runtime_dict = $merged;
    return ['status' => 'translated', 'locale' => $loc, 'source' => $used_source, 'count' => count($merged)];
  }

  public static function maybe_auto_sync_locale() {
    if (!current_user_can('manage_options')) return;
    $loc = self::resolve_locale();
    if (self::map_to_bundled_locale($loc) !== '') return;
    $opt_key = 'genuis_seo_i18n_cache_' . sanitize_key($loc);
    $existing = get_option($opt_key, null);
    if (is_array($existing) && count($existing) >= 50) return;
    $lock_key = 'genuis_i18n_try_' . sanitize_key($loc);
    if (get_transient($lock_key)) return;
    set_transient($lock_key, '1', 6 * HOUR_IN_SECONDS);
    self::sync_locale_from_saas($loc);
  }

  public static function ajax_sync_locale() {
    check_ajax_referer('genuis_modals_nonce', 'nonce');
    if (!current_user_can('manage_options')) wp_send_json_error('forbidden', 403);
    $loc = isset($_POST['locale']) && is_string($_POST['locale']) ? sanitize_text_field(wp_unslash($_POST['locale'])) : '';
    $res = self::sync_locale_from_saas($loc);
    if (is_wp_error($res)) wp_send_json_error($res->get_error_message(), 400);
    wp_send_json_success($res);
  }

  public static function filter_gettext($translation, $text, $domain) {
    if ($domain !== 'genuis-seo') return $translation;
    if (self::$runtime_dict === null) self::load_runtime_dict();
    if (is_array(self::$runtime_dict) && isset(self::$runtime_dict[$text]) && self::$runtime_dict[$text] !== '') {
      return self::$runtime_dict[$text];
    }
    return $translation;
  }

  public static function filter_gettext_ctx($translation, $text, $context, $domain) {
    return self::filter_gettext($translation, $text, $domain);
  }

  public static function filter_ngettext($translation, $single, $plural, $number, $domain) {
    if ($domain !== 'genuis-seo') return $translation;
    $key = (intval($number) === 1) ? $single : $plural;
    return self::filter_gettext($translation, $key, $domain);
  }
}
Genuis_SEO_Auto_Translator::init();
`;
}

export function buildModalsPhp(): string {
  return `<?php
if (!defined('ABSPATH')) exit;

class Genuis_SEO_Modals {
  public static function init() {
    add_action('admin_enqueue_scripts', [__CLASS__, 'enqueue_admin_assets']);
    add_action('wp_enqueue_scripts', [__CLASS__, 'enqueue_builder_assets']);
    add_action('admin_footer', [__CLASS__, 'render_modals_shell']);
    add_action('elementor/editor/footer', [__CLASS__, 'render_modals_shell']);
    add_action('wp_footer', [__CLASS__, 'render_frontend_whatsapp_widget'], 95);
    add_action('wp_footer', [__CLASS__, 'maybe_render_builder_modals'], 98);
    add_action('woocommerce_after_add_to_cart_button', [__CLASS__, 'render_woo_product_whatsapp_button'], 25);

    add_action('wp_ajax_genuis_save_whatsads_config', [__CLASS__, 'ajax_save_whatsads_config']);
    add_action('wp_ajax_genuis_whatsads_dispatch', [__CLASS__, 'ajax_whatsads_dispatch']);
    add_action('wp_ajax_genuis_whatsads_embed_session', [__CLASS__, 'ajax_whatsads_embed_session']);
    add_action('wp_ajax_genuis_geniis_embed_session', [__CLASS__, 'ajax_geniis_embed_session']);
    add_action('wp_ajax_genuis_geniis_full_launch_url', [__CLASS__, 'ajax_geniis_full_launch_url']);
    add_action('wp_ajax_genuis_geniis_action', [__CLASS__, 'ajax_geniis_action']);
    add_action('wp_ajax_genuis_geniis_apply_meta', [__CLASS__, 'ajax_geniis_apply_meta']);

    // WPBakery native vc_map SEO & WhatsAds CTA block
    add_action('vc_before_init', [__CLASS__, 'register_wpbakery_element']);
    add_shortcode('genuis_seo_faq_cta', [__CLASS__, 'render_wpbakery_shortcode']);
  }

  private static function is_builder_preview() {
    return isset($_GET['bricks']) || isset($_GET['ct_builder']) || isset($_GET['et_fb'])
      || isset($_GET['fl_builder']) || isset($_GET['elementor-preview']) || isset($_GET['vc_editable']) || isset($_GET['vcv-action']);
  }

  public static function build_modal_config($post_id = 0) {
    if ($post_id <= 0) {
      $post_id = intval($_GET['post'] ?? ($_GET['post_id'] ?? ($_GET['p'] ?? 0)));
      if ($post_id <= 0 && !is_admin()) $post_id = intval(get_the_ID() ?: get_queried_object_id());
    }
    $post_obj = $post_id > 0 ? get_post($post_id) : null;
    $post_title = $post_obj ? $post_obj->post_title : get_bloginfo('name');
    $post_url = $post_obj ? get_permalink($post_obj->ID) : home_url('/');
    $post_type = $post_obj ? $post_obj->post_type : 'site';
    $woo_price = '';
    $woo_sku = '';
    if ($post_obj && $post_type === 'product' && function_exists('wc_get_product')) {
      $prod = wc_get_product($post_obj->ID);
      if ($prod) {
        $woo_price = wp_strip_all_tags((string) $prod->get_price_html());
        $woo_sku = (string) $prod->get_sku();
      }
    }
    $lang_dict = class_exists('Genuis_SEO_Auto_Translator') ? Genuis_SEO_Auto_Translator::get_active_js_dictionary() : [];

    return [
      'ajaxUrl' => admin_url('admin-ajax.php'),
      'nonce' => wp_create_nonce('genuis_modals_nonce'),
      'assistNonce' => wp_create_nonce('genuis_seo_assistant_nonce'),
      'isRtl' => function_exists('is_rtl') && is_rtl(),
      'locale' => class_exists('Genuis_SEO_Auto_Translator') ? Genuis_SEO_Auto_Translator::resolve_locale() : get_locale(),
      'siteName' => get_bloginfo('name'),
      'siteKey' => (string) get_option('genuis_seo_site_key', ''),
      'homeUrl' => home_url('/'),
      'adminUrl' => admin_url('admin.php?page=genuis-seo'),
      'bridgeSettingsUrl' => admin_url('admin.php?page=genuis-seo&gs_tab=settings#gseo-bridge-keys'),
      'saasUrl' => class_exists('Genuis_SEO_Config') ? Genuis_SEO_Config::get_saas_url() : '',
      'whatsadsUrl' => trim((string) get_option('genuis_seo_whatsads_url', defined('GENUIS_SEO_DEFAULT_WHATSADS_URL') ? GENUIS_SEO_DEFAULT_WHATSADS_URL : '')),
      'geniisUrl' => trim((string) get_option('genuis_seo_geniis_url', defined('GENUIS_SEO_DEFAULT_GENIIS_URL') ? GENUIS_SEO_DEFAULT_GENIIS_URL : '')),
      'hasBridge' => (bool) get_option('genuis_seo_bridge_secret', ''),
      'hasGeniisEmbed' => true,
      'post' => [
        'id' => $post_id,
        'title' => $post_title,
        'url' => $post_url,
        'type' => $post_type,
        'price' => $woo_price,
        'sku' => $woo_sku,
        'focusKeyword' => $post_id > 0 ? (string) get_post_meta($post_id, '_genuis_seo_focus_keywords', true) : '',
        'seoScore' => ($post_id > 0 && class_exists('Genuis_SEO_Content_Score')) ? intval(Genuis_SEO_Content_Score::compute_php_score($post_id)) : null,
      ],
      'wa' => [
        'enabled' => get_option('genuis_seo_wa_enabled', '0') === '1',
        'wooEnabled' => get_option('genuis_seo_wa_woo_enabled', '0') === '1',
        'phone' => (string) get_option('genuis_seo_wa_phone', get_option('genuis_seo_local_phone', '')),
        'position' => (string) get_option('genuis_seo_wa_position', 'right'),
        'color' => (string) get_option('genuis_seo_wa_color', '#16a34a'),
        'btnLabel' => (string) get_option('genuis_seo_wa_btn_label', __('Discuter sur WhatsApp', 'genuis-seo')),
        'greeting' => (string) get_option('genuis_seo_wa_greeting', __('Bonjour ! Besoin d’aide ?', 'genuis-seo')),
        'message' => (string) get_option('genuis_seo_wa_message', __('Bonjour, je souhaite plus d’informations à propos de :', 'genuis-seo')),
      ],
      'i18n' => array_merge([
        'copy_ok' => __('Copié dans le presse-papiers ✓', 'genuis-seo'),
        'saved_ok' => __('Enregistré avec succès ✓', 'genuis-seo'),
        'working' => __('Traitement en cours…', 'genuis-seo'),
        'net_err' => __('Erreur réseau.', 'genuis-seo'),
        'apply' => __('Appliquer', 'genuis-seo'),
        'insert_editor' => __('Insérer dans l’éditeur', 'genuis-seo'),
        'add_to_faq' => __('Ajouter aux FAQ Schema', 'genuis-seo'),
        'need_phone' => __('Renseignez un numéro WhatsApp international (ex. +33612345678).', 'genuis-seo'),
        'sync_ok' => __('Événement WhatsAds synchronisé ✓', 'genuis-seo'),
        'studio_unset' => __('URL externe non configurée — vous utilisez le studio intégré directement dans WordPress.', 'genuis-seo'),
        'no_post' => __('Ouvrez un article, une page ou un produit pour appliquer ces métas directement, ou copiez-les ci-dessous.', 'genuis-seo'),
        'applied_title' => __('Titre SEO appliqué ✓', 'genuis-seo'),
        'applied_meta' => __('Meta description appliquée ✓', 'genuis-seo'),
        'applied_faq' => __('FAQ Schema enregistrée sur cet article ✓', 'genuis-seo'),
        'injected_draft' => __('Contenu injecté dans l’éditeur (snapshot SQL créé) ✓', 'genuis-seo'),
        'seo_titles_lbl' => __('Titres SEO :', 'genuis-seo'),
        'meta_desc_lbl' => __('Meta Description :', 'genuis-seo'),
        'keywords_lbl' => __('Mots-clés :', 'genuis-seo'),
        'schema_lbl' => __('Schema :', 'genuis-seo'),
        'cockpit_loading' => __('Chargement du WhatsAds Campaign Cockpit sécurisé…', 'genuis-seo'),
        'cockpit_fallback' => __('Connectez votre site à Genuis SEO (Bridge V1 HMAC) pour ouvrir la création de campagnes multi-sources et Studio Créa ici. Les outils WhatsApp locaux gratuits restent disponibles ci-dessous.', 'genuis-seo'),
        'cockpit_open_local' => __('Utiliser les outils WhatsApp locaux', 'genuis-seo'),
        'cockpit_retry' => __('Réessayer', 'genuis-seo'),
        'cockpit_tab_campaign' => __('Campaign Cockpit (Cloud)', 'genuis-seo'),
        'cockpit_tab_local' => __('Outils WhatsApp locaux', 'genuis-seo'),
        'cockpit_active_item' => __('Élément actif :', 'genuis-seo'),
      ], $lang_dict),
    ];
  }

  public static function enqueue_admin_assets($hook = '') {
    $is_target = (strpos((string) $hook, 'genuis-seo') !== false)
      || in_array($hook, ['post.php', 'post-new.php', 'edit.php', 'plugins.php'], true)
      || isset($_GET['elementor']) || self::is_builder_preview();
    if (!$is_target) return;
    $ver = defined('GENUIS_SEO_VERSION') ? GENUIS_SEO_VERSION : '1.0.0';
    $base_url = plugin_dir_url(GENUIS_SEO_PLUGIN_FILE);
    wp_enqueue_style('genuis-seo-admin', $base_url . 'assets/css/genuis-admin.css', [], $ver);
    wp_enqueue_script('genuis-geniis-embed', $base_url . 'assets/js/geniis-embed.js', [], $ver, true);
    wp_enqueue_script('genuis-seo-modals', $base_url . 'assets/js/genuis-modals.js', ['genuis-geniis-embed'], $ver, true);
    wp_localize_script('genuis-seo-modals', 'GenuisModalsCfg', self::build_modal_config());
    if (function_exists('wp_set_script_translations')) {
      wp_set_script_translations('genuis-seo-modals', 'genuis-seo', dirname(GENUIS_SEO_PLUGIN_FILE) . '/languages');
    }
  }

  public static function enqueue_builder_assets() {
    if (is_admin() || !self::is_builder_preview()) return;
    if (!current_user_can('edit_posts') && !current_user_can('edit_products') && !current_user_can('genuis_seo_edit')) return;
    $ver = defined('GENUIS_SEO_VERSION') ? GENUIS_SEO_VERSION : '1.0.0';
    $base_url = plugin_dir_url(GENUIS_SEO_PLUGIN_FILE);
    wp_enqueue_style('genuis-seo-admin', $base_url . 'assets/css/genuis-admin.css', [], $ver);
    wp_enqueue_script('genuis-geniis-embed', $base_url . 'assets/js/geniis-embed.js', [], $ver, true);
    wp_enqueue_script('genuis-seo-modals', $base_url . 'assets/js/genuis-modals.js', ['genuis-geniis-embed'], $ver, true);
    wp_localize_script('genuis-seo-modals', 'GenuisModalsCfg', self::build_modal_config());
    if (function_exists('wp_set_script_translations')) {
      wp_set_script_translations('genuis-seo-modals', 'genuis-seo', dirname(GENUIS_SEO_PLUGIN_FILE) . '/languages');
    }
  }

  public static function maybe_render_builder_modals() {
    if (is_admin() || !self::is_builder_preview()) return;
    if (!current_user_can('edit_posts') && !current_user_can('edit_products') && !current_user_can('genuis_seo_edit')) return;
    self::render_modals_shell();
  }

  public static function render_modals_shell() {
    if (!current_user_can('edit_posts') && !current_user_can('edit_products') && !current_user_can('genuis_seo_edit') && !current_user_can('manage_options')) return;
    static $rendered = false;
    if ($rendered) return;
    $rendered = true;
    $cfg = self::build_modal_config();
    $rtl_attr = !empty($cfg['isRtl']) ? ' dir="rtl"' : '';
    ?>
    <!-- WHATSADS CAMPAIGN COCKPIT XL MODAL -->
    <div id="gseo-modal-whatsads" class="gseo-modal-backdrop" hidden<?php echo $rtl_attr; ?> role="dialog" aria-modal="true" aria-label="<?php esc_attr_e('WhatsAds Campaign Cockpit', 'genuis-seo'); ?>">
      <div class="gseo-modal-box gseo-modal-box-xl">
        <div class="gseo-modal-hd" style="background:linear-gradient(135deg,#064e3b,#0d9488);">
          <div style="min-width:0;">
            <strong><?php echo esc_html__('WhatsAds Campaign Cockpit', 'genuis-seo'); ?></strong>
            <div style="font-size:12px;opacity:.9;"><?php echo esc_html__('Campagnes multi-sources, Studio Créa, statistiques & outils WhatsApp sans quitter WordPress', 'genuis-seo'); ?></div>
          </div>
          <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;justify-content:flex-end;">
            <div class="gseo-wa-mode-switch" role="tablist">
              <button type="button" class="gseo-wa-mode-btn active" id="gseo-wa-mode-cockpit" data-wa-mode="cockpit" role="tab" aria-selected="true"><?php echo esc_html__('Campaign Cockpit (Cloud)', 'genuis-seo'); ?></button>
              <button type="button" class="gseo-wa-mode-btn" id="gseo-wa-mode-local" data-wa-mode="local" role="tab" aria-selected="false"><?php echo esc_html__('Outils WhatsApp locaux', 'genuis-seo'); ?></button>
            </div>
            <?php if (!empty($cfg['whatsadsUrl'])): ?>
              <a class="gseo-mbtn-ghost" href="<?php echo esc_url($cfg['whatsadsUrl']); ?>" target="_blank" rel="noopener"><?php echo esc_html__('Ouvrir WhatsAds Externe ↗', 'genuis-seo'); ?></a>
            <?php endif; ?>
            <button type="button" class="gseo-modal-close" data-gseo-close aria-label="<?php esc_attr_e('Fermer', 'genuis-seo'); ?>">&times;</button>
          </div>
        </div>

        <div id="gseo-wa-cockpit-wrap" class="gseo-wa-cockpit-wrap">
          <div id="gseo-wa-cockpit-bar" class="gseo-wa-cockpit-bar">
            <span id="gseo-wa-cockpit-ctx" class="gseo-wa-cockpit-ctx"></span>
            <div style="display:flex;gap:6px;align-items:center;">
              <button type="button" class="gseo-mbtn" id="gseo-wa-cockpit-retry"><?php echo esc_html__('Réessayer', 'genuis-seo'); ?></button>
              <button type="button" class="gseo-mbtn" id="gseo-wa-cockpit-to-local"><?php echo esc_html__('Outils WhatsApp locaux', 'genuis-seo'); ?></button>
            </div>
          </div>
          <div id="gseo-wa-cockpit-state" class="gseo-wa-cockpit-state" hidden></div>
          <iframe id="gseo-wa-cockpit-frame" class="gseo-wa-cockpit-frame" title="<?php esc_attr_e('WhatsAds Campaign Cockpit', 'genuis-seo'); ?>" allow="clipboard-read; clipboard-write; publickey-credentials-get" sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox allow-modals"></iframe>
        </div>

        <div id="gseo-wa-local-wrap" hidden style="display:flex;flex-direction:column;flex:1;min-height:0;">
          <div class="gseo-modal-tabs" data-scope="whatsads">
            <button type="button" class="gseo-mtab active" data-tab="wa-links"><?php echo esc_html__('1. Liens & QR Traqués', 'genuis-seo'); ?></button>
            <button type="button" class="gseo-mtab" data-tab="wa-widget"><?php echo esc_html__('2. Widget & WooCommerce', 'genuis-seo'); ?></button>
            <button type="button" class="gseo-mtab" data-tab="wa-sync"><?php echo esc_html__('3. Campagnes & Bridge', 'genuis-seo'); ?></button>
          </div>
          <div class="gseo-modal-body" style="flex:1;min-height:0;">
            <div id="gseo-mpane-wa-links" class="gseo-mpane active">
              <div class="gseo-mgrid">
                <div>
                  <label class="gseo-mlbl"><?php echo esc_html__('Numéro WhatsApp (format international)', 'genuis-seo'); ?></label>
                  <input type="text" id="gseo-wa-gen-phone" class="gseo-minput" value="<?php echo esc_attr($cfg['wa']['phone']); ?>" placeholder="+33612345678" />
                  <label class="gseo-mlbl"><?php echo esc_html__('Message pré-rempli', 'genuis-seo'); ?></label>
                  <textarea id="gseo-wa-gen-msg" rows="2" class="gseo-minput"><?php echo esc_textarea(trim($cfg['wa']['message'] . ' ' . $cfg['post']['title'] . ' (' . $cfg['post']['url'] . ')')); ?></textarea>
                  <div class="gseo-mgrid2">
                    <div>
                      <label class="gseo-mlbl"><?php echo esc_html__('Campagne UTM', 'genuis-seo'); ?></label>
                      <input type="text" id="gseo-wa-gen-utm" class="gseo-minput" value="wp_whatsads" placeholder="promo_hiver" />
                    </div>
                    <div>
                      <label class="gseo-mlbl"><?php echo esc_html__('Libellé du lien / bouton', 'genuis-seo'); ?></label>
                      <input type="text" id="gseo-wa-gen-label" class="gseo-minput" value="<?php echo esc_attr($cfg['wa']['btnLabel']); ?>" />
                    </div>
                  </div>
                  <div class="gseo-mgrid2">
                    <div>
                      <label class="gseo-mlbl"><?php echo esc_html__('Mode d’affichage', 'genuis-seo'); ?></label>
                      <select id="gseo-wa-gen-type" class="gseo-minput">
                        <option value="whatsapp"><?php echo esc_html__('Bouton / Lien cliquable', 'genuis-seo'); ?></option>
                        <option value="qr"><?php echo esc_html__('Carte QR Code + Lien', 'genuis-seo'); ?></option>
                      </select>
                    </div>
                    <div>
                      <label class="gseo-mlbl"><?php echo esc_html__('Taille QR (px)', 'genuis-seo'); ?></label>
                      <input type="number" id="gseo-wa-gen-qrsize" min="84" max="320" value="150" class="gseo-minput" />
                    </div>
                  </div>
                  <label class="gseo-mlbl"><?php echo esc_html__('Lien direct généré (wa.me)', 'genuis-seo'); ?></label>
                  <input type="text" id="gseo-wa-out-url" class="gseo-minput" readonly />
                  <label class="gseo-mlbl"><?php echo esc_html__('Shortcode WordPress prêt à coller', 'genuis-seo'); ?></label>
                  <input type="text" id="gseo-wa-out-sc" class="gseo-minput" readonly />
                  <div class="gseo-mactions">
                    <button type="button" class="gseo-mbtn-primary" id="gseo-wa-copy-sc"><?php echo esc_html__('Copier le shortcode', 'genuis-seo'); ?></button>
                    <button type="button" class="gseo-mbtn" id="gseo-wa-copy-url"><?php echo esc_html__('Copier le lien wa.me', 'genuis-seo'); ?></button>
                    <button type="button" class="gseo-mbtn" id="gseo-wa-insert-editor"><?php echo esc_html__('Insérer dans l’éditeur', 'genuis-seo'); ?></button>
                  </div>
                </div>
                <div class="gseo-mcard" style="display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;">
                  <strong style="margin-bottom:8px;"><?php echo esc_html__('Aperçu QR Code HD (ISO V1–V10)', 'genuis-seo'); ?></strong>
                  <div id="gseo-wa-qr-preview" style="background:#fff;padding:10px;border-radius:10px;border:1px solid #e2e8f0;min-height:160px;display:flex;align-items:center;justify-content:center;"></div>
                  <button type="button" class="gseo-mbtn" id="gseo-wa-dl-qr" style="margin-top:10px;"><?php echo esc_html__('Télécharger QR (.svg)', 'genuis-seo'); ?></button>
                </div>
              </div>
            </div>

            <div id="gseo-mpane-wa-widget" class="gseo-mpane">
              <div class="gseo-mcard">
                <div class="gseo-mgrid2">
                  <label class="gseo-mtoggle"><input type="checkbox" id="gseo-wa-w-enabled" <?php checked($cfg['wa']['enabled']); ?> /> <span><?php echo esc_html__('Afficher le bouton flottant WhatsApp sur tout le site', 'genuis-seo'); ?></span></label>
                  <label class="gseo-mtoggle"><input type="checkbox" id="gseo-wa-w-woo" <?php checked($cfg['wa']['wooEnabled']); ?> /> <span><?php echo esc_html__('Afficher « Commander / Question sur WhatsApp » sur les produits WooCommerce', 'genuis-seo'); ?></span></label>
                </div>
                <div class="gseo-mgrid2" style="margin-top:10px;">
                  <div>
                    <label class="gseo-mlbl"><?php echo esc_html__('Numéro WhatsApp principal', 'genuis-seo'); ?></label>
                    <input type="text" id="gseo-wa-w-phone" class="gseo-minput" value="<?php echo esc_attr($cfg['wa']['phone']); ?>" placeholder="+33612345678" />
                  </div>
                  <div>
                    <label class="gseo-mlbl"><?php echo esc_html__('Texte du bouton', 'genuis-seo'); ?></label>
                    <input type="text" id="gseo-wa-w-label" class="gseo-minput" value="<?php echo esc_attr($cfg['wa']['btnLabel']); ?>" />
                  </div>
                  <div>
                    <label class="gseo-mlbl"><?php echo esc_html__('Position sur l’écran', 'genuis-seo'); ?></label>
                    <select id="gseo-wa-w-pos" class="gseo-minput">
                      <option value="right" <?php selected($cfg['wa']['position'], 'right'); ?>><?php echo esc_html__('Bas droite', 'genuis-seo'); ?></option>
                      <option value="left" <?php selected($cfg['wa']['position'], 'left'); ?>><?php echo esc_html__('Bas gauche', 'genuis-seo'); ?></option>
                    </select>
                  </div>
                  <div>
                    <label class="gseo-mlbl"><?php echo esc_html__('Couleur du bouton', 'genuis-seo'); ?></label>
                    <input type="color" id="gseo-wa-w-color" value="<?php echo esc_attr($cfg['wa']['color']); ?>" style="height:38px;width:100%;border-radius:8px;border:1px solid #cbd5e1;" />
                  </div>
                </div>
                <label class="gseo-mlbl"><?php echo esc_html__('Message d’accueil (infobulle)', 'genuis-seo'); ?></label>
                <input type="text" id="gseo-wa-w-greeting" class="gseo-minput" value="<?php echo esc_attr($cfg['wa']['greeting']); ?>" />
                <label class="gseo-mlbl"><?php echo esc_html__('Message automatique envoyé dans WhatsApp', 'genuis-seo'); ?></label>
                <textarea id="gseo-wa-w-msg" rows="2" class="gseo-minput"><?php echo esc_textarea($cfg['wa']['message']); ?></textarea>
                <div class="gseo-mactions">
                  <button type="button" class="gseo-mbtn-primary" id="gseo-wa-save-widget"><?php echo esc_html__('Enregistrer & Activer sur WordPress', 'genuis-seo'); ?></button>
                </div>
              </div>
            </div>

            <div id="gseo-mpane-wa-sync" class="gseo-mpane">
              <div class="gseo-mcard">
                <label class="gseo-mlbl"><?php echo esc_html__('URL WhatsAds Studio (optionnel — lien d’ouverture externe)', 'genuis-seo'); ?></label>
                <input type="url" id="gseo-wa-ext-url" class="gseo-minput" value="<?php echo esc_attr($cfg['whatsadsUrl']); ?>" placeholder="https://app.whatsads.com" />
                <label class="gseo-mlbl"><?php echo esc_html__('Nom de l’événement / campagne à synchroniser', 'genuis-seo'); ?></label>
                <input type="text" id="gseo-wa-sync-campaign" class="gseo-minput" value="<?php echo esc_attr(sanitize_title($cfg['post']['title'] ?: 'site_promo')); ?>" />
                <div class="gseo-mactions">
                  <button type="button" class="gseo-mbtn-primary" id="gseo-wa-dispatch-btn"><?php echo esc_html__('Synchroniser la campagne vers WhatsAds / Bridge', 'genuis-seo'); ?></button>
                </div>
                <div id="gseo-wa-sync-out" class="gseo-mstatus" style="margin-top:10px;"></div>
              </div>
            </div>
            <div id="gseo-wa-modal-status" class="gseo-mstatus"></div>
          </div>
        </div>
      </div>
    </div>

    <!-- GENIIS IA ULTRA-COMPLETE MODAL -->
    <div id="gseo-modal-geniis" class="gseo-modal-backdrop" hidden<?php echo $rtl_attr; ?> role="dialog" aria-modal="true" aria-label="<?php esc_attr_e('Geniis IA Studio — WordPress', 'genuis-seo'); ?>">
      <div class="gseo-modal-box">
        <div class="gseo-modal-hd" style="background:linear-gradient(135deg,#0f172a,#312e81);">
          <div>
            <strong>Geniis IA Studio</strong>
            <div style="font-size:12px;opacity:.88;"><?php echo esc_html__('Optimisation SEO, Multi-FAQ Schema, Rédaction & Assistant IA directement dans WordPress', 'genuis-seo'); ?></div>
          </div>
          <div style="display:flex;gap:8px;align-items:center;">
            <?php if (!empty($cfg['geniisUrl'])): ?>
              <a class="gseo-mbtn-ghost" href="<?php echo esc_url($cfg['geniisUrl']); ?>" target="_blank" rel="noopener"><?php echo esc_html__('Ouvrir Geniis Externe ↗', 'genuis-seo'); ?></a>
            <?php endif; ?>
            <button type="button" class="gseo-modal-close" data-gseo-close>&times;</button>
          </div>
        </div>
        <div class="gseo-modal-tabs" data-scope="geniis">
          <button type="button" class="gseo-mtab active" data-tab="gi-opt"><?php echo esc_html__('1. Titre, Méta & Mots-clés IA', 'genuis-seo'); ?></button>
          <button type="button" class="gseo-mtab" data-tab="gi-faq"><?php echo esc_html__('2. FAQ Schema JSON-LD', 'genuis-seo'); ?></button>
          <button type="button" class="gseo-mtab" data-tab="gi-draft"><?php echo esc_html__('3. Plan H2 & Rédaction', 'genuis-seo'); ?></button>
          <button type="button" class="gseo-mtab" data-tab="gi-chat"><?php echo esc_html__('4. Chat & Configuration', 'genuis-seo'); ?></button>
        </div>
        <div class="gseo-modal-body">
          <div class="gseo-mcard" style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;justify-content:space-between;margin-bottom:10px;">
            <div>
              <strong><?php echo esc_html__('Contexte actif :', 'genuis-seo'); ?></strong>
              <span id="gseo-gi-ctx"><?php echo esc_html($cfg['post']['title'] . ($cfg['post']['id'] ? ' (#' . intval($cfg['post']['id']) . ')' : '')); ?></span>
            </div>
            <button type="button" class="gseo-mbtn-primary" id="gseo-gi-run-all"><?php echo esc_html__('Générer optimisation IA complète', 'genuis-seo'); ?></button>
          </div>

          <div id="gseo-mpane-gi-opt" class="gseo-mpane active">
            <div id="gseo-gi-opt-out" class="gseo-mcard"><?php echo esc_html__('Cliquez sur « Générer optimisation IA complète » pour obtenir 3 titres SEO, méta description, mots-clés cibles et schéma recommandé.', 'genuis-seo'); ?></div>
          </div>
          <div id="gseo-mpane-gi-faq" class="gseo-mpane">
            <div id="gseo-gi-faq-out" class="gseo-mcard"><?php echo esc_html__('Les paires Question/Réponse FAQ générées apparaîtront ici, prêtes à être ajoutées au Schema JSON-LD de la page.', 'genuis-seo'); ?></div>
          </div>
          <div id="gseo-mpane-gi-draft" class="gseo-mpane">
            <div id="gseo-gi-draft-out" class="gseo-mcard"><?php echo esc_html__('Le plan H2/H3 et le brouillon structuré apparaîtront ici, prêts à être injectés avec snapshot SQL.', 'genuis-seo'); ?></div>
          </div>
          <div id="gseo-mpane-gi-chat" class="gseo-mpane">
            <div class="gseo-mcard">
              <label class="gseo-mlbl"><?php echo esc_html__('Poser une question SEO à Geniis IA sur cette page ou ce site', 'genuis-seo'); ?></label>
              <div style="display:flex;gap:8px;flex-wrap:wrap;">
                <input type="text" id="gseo-gi-chat-q" class="gseo-minput" style="flex:1;" placeholder="<?php esc_attr_e('Ex: Comment améliorer le score et le maillage de cette page ?', 'genuis-seo'); ?>" />
                <button type="button" class="gseo-mbtn-primary" id="gseo-gi-chat-send"><?php echo esc_html__('Demander', 'genuis-seo'); ?></button>
              </div>
              <div id="gseo-gi-chat-out" style="margin-top:10px;white-space:pre-wrap;font-size:13px;color:#0f172a;"></div>
              <hr style="margin:14px 0;border:none;border-top:1px solid #e2e8f0;" />
              <div style="background:#f0fdfa;border:1px solid #99f6e4;border-radius:10px;padding:12px;font-size:12.5px;color:#0f766e;">
                <strong><?php echo esc_html__('Grand Modal GENIIS unifié & SSO automatique :', 'genuis-seo'); ?></strong>
                <p style="margin:4px 0 8px;font-size:12px;color:#134e4a;line-height:1.4;">
                  <?php echo esc_html__('Pour piloter vos agents GENIIS directement dans ce grand modal immersif sans reconnexion, activez le Pont Bridge V1 HMAC dans l’onglet « Connexion & Outils » du plugin.', 'genuis-seo'); ?>
                </p>
                <a class="gseo-mbtn-primary" href="<?php echo esc_url(admin_url('admin.php?page=genuis-seo&gs_tab=settings#gseo-bridge-keys')); ?>" style="display:inline-block;text-decoration:none;">
                  <?php echo esc_html__('Configurer le Pont Bridge V1 HMAC →', 'genuis-seo'); ?>
                </a>
              </div>
              <div style="margin-top:12px;">
                <label class="gseo-mlbl"><?php echo esc_html__('URL Geniis Studio externe de repli (optionnel)', 'genuis-seo'); ?></label>
                <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:4px;">
                  <input type="url" id="gseo-gi-ext-url" class="gseo-minput" style="flex:1;" value="<?php echo esc_attr($cfg['geniisUrl']); ?>" placeholder="https://geniis.example.com" />
                  <button type="button" class="gseo-mbtn" id="gseo-gi-save-url"><?php echo esc_html__('Enregistrer URL', 'genuis-seo'); ?></button>
                </div>
              </div>
            </div>
          </div>
          <div id="gseo-gi-modal-status" class="gseo-mstatus"></div>
        </div>
      </div>
    </div>
    <?php
  }

  public static function render_frontend_whatsapp_widget() {
    if (is_admin() || get_option('genuis_seo_wa_enabled', '0') !== '1') return;
    $phone = preg_replace('/[^0-9]/', '', (string) get_option('genuis_seo_wa_phone', get_option('genuis_seo_local_phone', '')));
    if ($phone === '') return;
    $pos = get_option('genuis_seo_wa_position', 'right') === 'left' ? 'left:18px;' : 'right:18px;';
    $color = sanitize_hex_color((string) get_option('genuis_seo_wa_color', '#16a34a')) ?: '#16a34a';
    $label = (string) get_option('genuis_seo_wa_btn_label', __('Discuter sur WhatsApp', 'genuis-seo'));
    $greeting = (string) get_option('genuis_seo_wa_greeting', '');
    $base_msg = (string) get_option('genuis_seo_wa_message', __('Bonjour, je souhaite plus d’informations à propos de :', 'genuis-seo'));
    $page_url = home_url(add_query_arg([]));
    $wa_url = 'https://wa.me/' . $phone . '?text=' . rawurlencode(trim($base_msg . ' ' . wp_get_document_title() . ' ' . $page_url));
    $rtl = (function_exists('is_rtl') && is_rtl()) ? ' dir="rtl"' : '';
    ?>
    <div id="gseo-wa-float"<?php echo $rtl; ?> style="position:fixed;bottom:20px;<?php echo $pos; ?>z-index:99990;display:flex;flex-direction:column;align-items:flex-end;gap:8px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;">
      <?php if ($greeting !== ''): ?>
        <div style="background:#fff;color:#0f172a;padding:7px 12px;border-radius:12px;font-size:12px;font-weight:600;box-shadow:0 6px 20px rgba(15,23,42,.18);border:1px solid #e2e8f0;max-width:240px;"><?php echo esc_html($greeting); ?></div>
      <?php endif; ?>
      <a href="<?php echo esc_url($wa_url); ?>" target="_blank" rel="noopener" data-gs-goal="whatsapp_click" data-genuis-event="whatsapp_click" style="display:inline-flex;align-items:center;gap:8px;padding:11px 16px;border-radius:999px;background:<?php echo esc_attr($color); ?>;color:#fff;font-weight:700;font-size:13px;text-decoration:none;box-shadow:0 10px 24px rgba(15,23,42,.25);">
        <span>WhatsApp</span><span>·</span><span><?php echo esc_html($label); ?></span>
      </a>
    </div>
    <?php
  }

  public static function render_woo_product_whatsapp_button() {
    if (get_option('genuis_seo_wa_woo_enabled', '0') !== '1') return;
    if (!function_exists('wc_get_product')) return;
    global $product;
    if (!$product || !is_object($product)) return;
    $phone = preg_replace('/[^0-9]/', '', (string) get_option('genuis_seo_wa_phone', get_option('genuis_seo_local_phone', '')));
    if ($phone === '') return;
    $color = sanitize_hex_color((string) get_option('genuis_seo_wa_color', '#16a34a')) ?: '#16a34a';
    $title = $product->get_name();
    $price = wp_strip_all_tags((string) $product->get_price_html());
    $msg = trim(__('Bonjour, je souhaite commander / obtenir des infos sur :', 'genuis-seo') . ' ' . $title . ($price ? ' (' . $price . ')' : '') . ' - ' . get_permalink($product->get_id()));
    $wa_url = 'https://wa.me/' . $phone . '?text=' . rawurlencode($msg);
    echo '<a href="' . esc_url($wa_url) . '" target="_blank" rel="noopener" class="button alt" data-gs-goal="woo_whatsapp_click" data-genuis-event="woo_whatsapp_click" style="margin-left:8px;background:' . esc_attr($color) . ';color:#fff;border-color:' . esc_attr($color) . ';">' . esc_html__('Commander sur WhatsApp', 'genuis-seo') . '</a>';
  }

  public static function ajax_save_whatsads_config() {
    check_ajax_referer('genuis_modals_nonce', 'nonce');
    if (!current_user_can('manage_options') && !current_user_can('genuis_seo_manage_settings')) {
      wp_send_json_error('forbidden', 403);
    }
    $s = function ($k) {
      return isset($_POST[$k]) && is_string($_POST[$k]) ? wp_unslash($_POST[$k]) : '';
    };
    if (isset($_POST['wa_enabled'])) {
      update_option('genuis_seo_wa_enabled', $s('wa_enabled') === '1' ? '1' : '0', false);
      update_option('genuis_seo_wa_woo_enabled', $s('wa_woo_enabled') === '1' ? '1' : '0', false);
      update_option('genuis_seo_wa_phone', sanitize_text_field($s('wa_phone')), false);
      update_option('genuis_seo_wa_position', $s('wa_position') === 'left' ? 'left' : 'right', false);
      $color = sanitize_hex_color($s('wa_color')) ?: '#16a34a';
      update_option('genuis_seo_wa_color', $color, false);
      update_option('genuis_seo_wa_btn_label', sanitize_text_field($s('wa_btn_label')), false);
      update_option('genuis_seo_wa_greeting', sanitize_text_field($s('wa_greeting')), false);
      update_option('genuis_seo_wa_message', sanitize_textarea_field($s('wa_message')), false);
    }
    if (isset($_POST['whatsads_url'])) {
      update_option('genuis_seo_whatsads_url', esc_url_raw($s('whatsads_url'), ['http', 'https']), false);
    }
    if (isset($_POST['geniis_url'])) {
      update_option('genuis_seo_geniis_url', esc_url_raw($s('geniis_url'), ['http', 'https']), false);
    }
    wp_send_json_success(['saved' => true]);
  }

  public static function ajax_whatsads_dispatch() {
    check_ajax_referer('genuis_modals_nonce', 'nonce');
    if (!current_user_can('edit_posts') && !current_user_can('edit_products') && !current_user_can('genuis_seo_edit')) {
      wp_send_json_error('forbidden', 403);
    }
    $campaign = sanitize_text_field((string) ($_POST['campaign'] ?? 'wp_whatsads'));
    $phone = sanitize_text_field((string) ($_POST['phone'] ?? ''));
    $target = esc_url_raw((string) ($_POST['target_url'] ?? home_url('/')));
    $whatsads_url = esc_url_raw((string) ($_POST['whatsads_url'] ?? ''), ['http', 'https']);
    if ($whatsads_url !== '' && current_user_can('manage_options')) {
      update_option('genuis_seo_whatsads_url', $whatsads_url, false);
    }
    if (class_exists('Genuis_SEO_Assistant') && get_option('genuis_seo_bridge_secret', '')) {
      $res = Genuis_SEO_Assistant::signed_saas_post('/api/integrations/wordpress/whatsads-event', [
        'siteUrl' => home_url('/'),
        'eventName' => 'whatsapp_campaign_sync',
        'campaign' => $campaign,
        'phone' => $phone,
        'targetUrl' => $target,
        'instanceId' => class_exists('Genuis_SEO_Lifecycle') ? Genuis_SEO_Lifecycle::get_instance_id() : '',
      ], 15);
      if (!is_wp_error($res) && intval(wp_remote_retrieve_response_code($res)) === 200) {
        $data = json_decode((string) wp_remote_retrieve_body($res), true);
        if (is_array($data)) wp_send_json_success($data);
      }
    }
    wp_send_json_success([
      'ok' => true,
      'mode' => 'local_wp',
      'campaign' => $campaign,
      'syncedAt' => gmdate('c'),
      'note' => __('Campagne enregistrée localement dans WordPress (connectez Bridge V1 HMAC pour la synchro SaaS temps réel).', 'genuis-seo'),
    ]);
  }

  public static function ajax_whatsads_embed_session() {
    check_ajax_referer('genuis_modals_nonce', 'nonce');
    if (!current_user_can('edit_posts') && !current_user_can('edit_products') && !current_user_can('genuis_seo_edit')) {
      wp_send_json_error('forbidden', 403);
    }
    if (!class_exists('Genuis_SEO_Assistant') || !get_option('genuis_seo_bridge_secret', '')) {
      wp_send_json_success(['ok' => true, 'fallbackLocal' => true, 'reason' => 'bridge_unconfigured']);
    }
    $s = function ($k) {
      return isset($_POST[$k]) && is_string($_POST[$k]) ? wp_unslash($_POST[$k]) : '';
    };
    $post_id = intval($_POST['post_id'] ?? 0);
    $post_type = sanitize_key($s('post_type'));
    $title = sanitize_text_field($s('title'));
    $source_url = esc_url_raw($s('source_url'), ['http', 'https']);
    $excerpt = sanitize_textarea_field($s('excerpt'));
    $featured_image = esc_url_raw($s('featured_image'), ['http', 'https']);
    $product_price = sanitize_text_field($s('product_price'));
    $currency = sanitize_text_field($s('currency'));
    $focus_keyword = sanitize_text_field($s('focus_keyword'));
    $seo_score = isset($_POST['seo_score']) && $_POST['seo_score'] !== '' ? max(0, min(100, intval($_POST['seo_score']))) : null;

    if ($post_id > 0 && current_user_can('edit_post', $post_id)) {
      $post_obj = get_post($post_id);
      if ($post_obj) {
        if ($post_type === '') $post_type = $post_obj->post_type;
        if ($title === '') $title = (string) $post_obj->post_title;
        if ($source_url === '') $source_url = (string) get_permalink($post_id);
        if ($excerpt === '') $excerpt = wp_trim_words(wp_strip_all_tags((string) ($post_obj->post_excerpt ?: $post_obj->post_content)), 28, '…');
        if ($featured_image === '' && function_exists('get_the_post_thumbnail_url')) {
          $featured_image = (string) (get_the_post_thumbnail_url($post_id, 'large') ?: '');
        }
        if ($focus_keyword === '') {
          $focus_keyword = (string) get_post_meta($post_id, '_genuis_seo_focus_keywords', true);
        }
        if ($seo_score === null && class_exists('Genuis_SEO_Content_Score')) {
          $seo_score = intval(Genuis_SEO_Content_Score::compute_php_score($post_id));
        }
        if ($post_type === 'product' && function_exists('wc_get_product')) {
          $prod = wc_get_product($post_id);
          if ($prod) {
            if ($product_price === '') $product_price = wp_strip_all_tags((string) $prod->get_price_html());
            if ($currency === '' && function_exists('get_woocommerce_currency')) $currency = (string) get_woocommerce_currency();
          }
        }
      }
    }

    $payload = [
      'siteUrl' => home_url('/'),
      'postId' => $post_id > 0 ? $post_id : 0,
      'postType' => $post_type !== '' ? $post_type : 'site',
      'sourceUrl' => $source_url !== '' ? $source_url : home_url('/'),
      'title' => $title !== '' ? $title : get_bloginfo('name'),
      'excerpt' => $excerpt,
      'featuredImage' => $featured_image,
      'productPrice' => $product_price,
      'currency' => $currency !== '' ? $currency : 'USD',
      'focusKeyword' => $focus_keyword,
      'lang' => class_exists('Genuis_SEO_Auto_Translator') ? Genuis_SEO_Auto_Translator::resolve_locale() : get_locale(),
      'instanceId' => class_exists('Genuis_SEO_Lifecycle') ? Genuis_SEO_Lifecycle::get_instance_id() : '',
    ];
    if ($seo_score !== null) $payload['seoScore'] = $seo_score;

    $res = Genuis_SEO_Assistant::signed_saas_post('/api/integrations/wordpress/whatsads-embed-session', $payload, 15);
    if (!is_wp_error($res) && intval(wp_remote_retrieve_response_code($res)) === 200) {
      $data = json_decode((string) wp_remote_retrieve_body($res), true);
      if (is_array($data) && !empty($data['embedUrl'])) {
        wp_send_json_success([
          'ok' => true,
          'embedUrl' => esc_url_raw((string) $data['embedUrl'], ['http', 'https']),
          'appOrigin' => esc_url_raw((string) ($data['appOrigin'] ?? ''), ['http', 'https']),
          'whatsadsOrigin' => esc_url_raw((string) ($data['whatsadsOrigin'] ?? ''), ['http', 'https']),
          'expiresAt' => (string) ($data['expiresAt'] ?? ''),
        ]);
      }
    }
    wp_send_json_success(['ok' => true, 'fallbackLocal' => true, 'reason' => 'bridge_unreachable']);
  }

  public static function ajax_geniis_embed_session() {
    check_ajax_referer('genuis_modals_nonce', 'nonce');
    if (!current_user_can('edit_posts') && !current_user_can('edit_products') && !current_user_can('genuis_seo_edit')) {
      wp_send_json_error('forbidden', 403);
    }
    if (!class_exists('Genuis_SEO_Assistant') || !get_option('genuis_seo_bridge_secret', '')) {
      wp_send_json_success([
        'ok' => false,
        'status' => 'unconfigured',
        'missingVars' => ['GENIIS_APP_URL', 'GENIIS_BRIDGE_SECRET'],
        'message' => __('Reliez d’abord ce site WordPress à Genuis SEO (onglet Intégrations → Bridge V1 HMAC) pour ouvrir votre espace GENIIS SSO dans ce modal.', 'genuis-seo'),
      ]);
    }
    $raw_ctx = isset($_POST['context_json']) && is_string($_POST['context_json'])
      ? json_decode((string) wp_unslash($_POST['context_json']), true)
      : [];
    if (!is_array($raw_ctx)) $raw_ctx = [];
    $post_id = intval($_POST['post_id'] ?? ($raw_ctx['postId'] ?? 0));
    $target_tab = sanitize_key((string) ($_POST['target_tab'] ?? 'campaigns'));
    if (!in_array($target_tab, ['campaigns', 'agents', 'chat', 'stats'], true)) {
      $target_tab = 'campaigns';
    }
    $raw_parent = isset($_POST['parent_origin']) && is_string($_POST['parent_origin']) ? trim((string) wp_unslash($_POST['parent_origin'])) : '';
    $home_parts = wp_parse_url(home_url('/'));
    $default_origin = (!empty($home_parts['scheme']) && !empty($home_parts['host']))
      ? $home_parts['scheme'] . '://' . $home_parts['host'] . (!empty($home_parts['port']) ? ':' . intval($home_parts['port']) : '')
      : home_url('/');
    $parent_origin = esc_url_raw($raw_parent !== '' ? $raw_parent : $default_origin, ['http', 'https']);

    $title = sanitize_text_field((string) ($raw_ctx['postTitle'] ?? ($raw_ctx['title'] ?? '')));
    $post_type = sanitize_key((string) ($raw_ctx['postType'] ?? 'site'));
    $source_url = esc_url_raw((string) ($raw_ctx['postUrl'] ?? ($raw_ctx['targetUrl'] ?? '')), ['http', 'https']);
    $excerpt = sanitize_textarea_field((string) ($raw_ctx['postExcerpt'] ?? ($raw_ctx['excerpt'] ?? '')));
    $focus_keyword = sanitize_text_field((string) ($raw_ctx['keyword'] ?? ($raw_ctx['focusKeyword'] ?? '')));
    $seo_score = isset($raw_ctx['seoScore']) && is_numeric($raw_ctx['seoScore']) ? max(0, min(100, intval($raw_ctx['seoScore']))) : null;

    if ($post_id > 0 && current_user_can('edit_post', $post_id)) {
      $post_obj = get_post($post_id);
      if ($post_obj) {
        if ($post_type === 'site' || $post_type === '') $post_type = $post_obj->post_type;
        if ($title === '') $title = (string) $post_obj->post_title;
        if ($source_url === '') $source_url = (string) get_permalink($post_id);
        if ($excerpt === '') $excerpt = wp_trim_words(wp_strip_all_tags((string) ($post_obj->post_excerpt ?: $post_obj->post_content)), 28, '…');
        if ($focus_keyword === '') $focus_keyword = (string) get_post_meta($post_id, '_genuis_seo_focus_keywords', true);
        if ($seo_score === null && class_exists('Genuis_SEO_Content_Score')) {
          $seo_score = intval(Genuis_SEO_Content_Score::compute_php_score($post_id));
        }
      }
    }

    $payload = [
      'siteUrl' => home_url('/'),
      'targetTab' => $target_tab,
      'parentOrigin' => $parent_origin,
      'postId' => $post_id > 0 ? $post_id : 0,
      'postType' => $post_type !== '' ? $post_type : 'site',
      'title' => $title !== '' ? $title : get_bloginfo('name'),
      'excerpt' => $excerpt,
      'sourceUrl' => $source_url !== '' ? $source_url : home_url('/'),
      'focusKeyword' => $focus_keyword,
      'lang' => class_exists('Genuis_SEO_Auto_Translator') ? Genuis_SEO_Auto_Translator::resolve_locale() : get_locale(),
      'instanceId' => class_exists('Genuis_SEO_Lifecycle') ? Genuis_SEO_Lifecycle::get_instance_id() : '',
    ];
    if ($seo_score !== null) $payload['seoScore'] = $seo_score;

    $res = Genuis_SEO_Assistant::signed_saas_post('/api/integrations/wordpress/geniis-embed-session', $payload, 15);
    if (!is_wp_error($res)) {
      $data = json_decode((string) wp_remote_retrieve_body($res), true);
      if (is_array($data)) {
        if (!empty($data['ok']) && !empty($data['embedUrl'])) {
          wp_send_json_success([
            'ok' => true,
            'status' => 'ok',
            'embedUrl' => esc_url_raw((string) $data['embedUrl'], ['http', 'https']),
            'allowedOrigin' => esc_url_raw((string) ($data['allowedOrigin'] ?? ''), ['http', 'https']),
            'launchUrl' => !empty($data['launchUrl']) ? esc_url_raw((string) $data['launchUrl'], ['http', 'https']) : '',
            'expiresAt' => (string) ($data['expiresAt'] ?? ''),
            'expiresInSeconds' => intval($data['expiresInSeconds'] ?? 60),
          ]);
        }
        wp_send_json_success([
          'ok' => false,
          'status' => sanitize_key((string) ($data['status'] ?? 'unreachable')),
          'connectUrl' => !empty($data['connectUrl']) ? esc_url_raw((string) $data['connectUrl'], ['http', 'https']) : '',
          'missingVars' => is_array($data['missingVars'] ?? null) ? array_map('sanitize_text_field', $data['missingVars']) : [],
          'message' => sanitize_text_field((string) ($data['message'] ?? __('Pont SSO GENIIS indisponible.', 'genuis-seo'))),
        ]);
      }
    }
    wp_send_json_success([
      'ok' => false,
      'status' => 'unreachable',
      'message' => __('Impossible de joindre le relais Genuis SEO pour ouvrir GENIIS.', 'genuis-seo'),
    ]);
  }

  public static function ajax_geniis_full_launch_url() {
    check_ajax_referer('genuis_modals_nonce', 'nonce');
    if (!current_user_can('edit_posts') && !current_user_can('edit_products') && !current_user_can('genuis_seo_edit')) {
      wp_send_json_error('forbidden', 403);
    }
    if (!class_exists('Genuis_SEO_Assistant') || !get_option('genuis_seo_bridge_secret', '')) {
      wp_send_json_success([
        'ok' => false,
        'status' => 'unconfigured',
        'message' => __('Reliez ce site WordPress à Genuis SEO pour générer un lien SSO GENIIS.', 'genuis-seo'),
      ]);
    }
    $raw_ctx = isset($_POST['context_json']) && is_string($_POST['context_json'])
      ? json_decode((string) wp_unslash($_POST['context_json']), true)
      : [];
    if (!is_array($raw_ctx)) $raw_ctx = [];
    $post_id = intval($_POST['post_id'] ?? ($raw_ctx['postId'] ?? 0));
    $target_tab = sanitize_key((string) ($_POST['target_tab'] ?? 'stats'));
    if (!in_array($target_tab, ['campaigns', 'agents', 'chat', 'stats'], true)) {
      $target_tab = 'stats';
    }
    $payload = [
      'siteUrl' => home_url('/'),
      'targetTab' => $target_tab,
      'postId' => $post_id > 0 ? $post_id : 0,
      'title' => sanitize_text_field((string) ($raw_ctx['postTitle'] ?? ($raw_ctx['title'] ?? ''))),
      'sourceUrl' => esc_url_raw((string) ($raw_ctx['postUrl'] ?? ($raw_ctx['targetUrl'] ?? '')), ['http', 'https']),
      'focusKeyword' => sanitize_text_field((string) ($raw_ctx['keyword'] ?? ($raw_ctx['focusKeyword'] ?? ''))),
    ];
    $res = Genuis_SEO_Assistant::signed_saas_post('/api/integrations/wordpress/geniis-full-launch', $payload, 15);
    if (!is_wp_error($res)) {
      $data = json_decode((string) wp_remote_retrieve_body($res), true);
      if (is_array($data)) {
        if (!empty($data['ok']) && !empty($data['launchUrl'])) {
          wp_send_json_success([
            'ok' => true,
            'status' => 'ok',
            'launchUrl' => esc_url_raw((string) $data['launchUrl'], ['http', 'https']),
            'expiresInSeconds' => intval($data['expiresInSeconds'] ?? 60),
          ]);
        }
        wp_send_json_success([
          'ok' => false,
          'status' => sanitize_key((string) ($data['status'] ?? 'unreachable')),
          'message' => sanitize_text_field((string) ($data['message'] ?? __('Lien SSO GENIIS indisponible.', 'genuis-seo'))),
        ]);
      }
    }
    wp_send_json_success([
      'ok' => false,
      'status' => 'unreachable',
      'message' => __('Impossible de générer le lien SSO GENIIS pour le moment.', 'genuis-seo'),
    ]);
  }

  public static function ajax_geniis_action() {
    check_ajax_referer('genuis_modals_nonce', 'nonce');
    if (!current_user_can('edit_posts') && !current_user_can('edit_products') && !current_user_can('genuis_seo_edit')) {
      wp_send_json_error('forbidden', 403);
    }
    $post_id = intval($_POST['post_id'] ?? 0);
    $action = sanitize_key((string) ($_POST['geniis_action'] ?? 'optimize_seo'));
    $title = sanitize_text_field((string) wp_unslash($_POST['title'] ?? ''));
    $content = wp_kses_post((string) wp_unslash($_POST['content'] ?? ''));
    $question = sanitize_text_field((string) wp_unslash($_POST['question'] ?? ''));
    $post_obj = $post_id > 0 ? get_post($post_id) : null;
    if ($post_obj && $title === '') $title = $post_obj->post_title;
    if ($post_obj && $content === '') $content = $post_obj->post_content;
    $kws_raw = $post_id > 0 ? (string) get_post_meta($post_id, '_genuis_seo_focus_keywords', true) : '';
    $kws = array_values(array_filter(array_map('trim', explode(',', $kws_raw))));
    $loc = class_exists('Genuis_SEO_Auto_Translator') ? Genuis_SEO_Auto_Translator::resolve_locale() : get_locale();

    if (class_exists('Genuis_SEO_Assistant') && get_option('genuis_seo_bridge_secret', '')) {
      $res = Genuis_SEO_Assistant::signed_saas_post('/api/integrations/wordpress/geniis-action', [
        'siteUrl' => home_url('/'),
        'action' => $action,
        'title' => $title,
        'content' => wp_trim_words(wp_strip_all_tags($content), 450, ''),
        'focusKeywords' => $kws,
        'question' => $question,
        'lang' => $loc,
        'postType' => $post_obj ? $post_obj->post_type : 'post',
      ], 25);
      if (!is_wp_error($res) && intval(wp_remote_retrieve_response_code($res)) === 200) {
        $data = json_decode((string) wp_remote_retrieve_body($res), true);
        if (!empty($data['ok'])) wp_send_json_success($data);
      }
    }

    // Intelligent local fallback inside WordPress when SaaS Bridge is not yet connected
    $topic = $title !== '' ? $title : get_bloginfo('name');
    $site_name = get_bloginfo('name');
    $score = ($post_id > 0 && class_exists('Genuis_SEO_Content_Score')) ? Genuis_SEO_Content_Score::compute_php_score($post_id) : 0;
    wp_send_json_success([
      'ok' => true,
      'source' => 'local_wp',
      'score' => $score,
      'titles' => [
        $topic . ' — ' . $site_name,
        $topic . ' : ' . __('Guide complet & Conseils', 'genuis-seo'),
        $topic . ' | ' . __('Questions fréquentes & Comparatif', 'genuis-seo'),
      ],
      'metaDescription' => wp_trim_words(wp_strip_all_tags($content ?: $topic . ' — ' . $site_name), 24, '…'),
      'focusKeywords' => !empty($kws) ? $kws : [strtolower($topic)],
      'h2Plan' => [
        $topic . ' : ' . __('Points clés', 'genuis-seo'),
        __('Comment passer à l’action efficacement', 'genuis-seo'),
        __('Questions fréquentes', 'genuis-seo'),
      ],
      'faqs' => [
        ['q' => $topic . ' ?', 'a' => wp_trim_words(wp_strip_all_tags($content ?: $topic . ' — ' . $site_name), 28, '.')],
      ],
      'recommendedSchema' => ($post_obj && $post_obj->post_type === 'product') ? 'Product' : 'Article',
      'draftBody' => '<h2>' . esc_html($topic) . '</h2><p>' . esc_html(wp_trim_words(wp_strip_all_tags($content ?: $topic), 35, '…')) . '</p>',
      'chatAnswer' => $action === 'chat'
        ? sprintf(__('Score local : %d/100. Ajoutez le mot-clé principal dans le titre SEO, la méta description et au moins 2 sous-titres H2.', 'genuis-seo'), $score)
        : '',
    ]);
  }

  public static function ajax_geniis_apply_meta() {
    check_ajax_referer('genuis_modals_nonce', 'nonce');
    $post_id = intval($_POST['post_id'] ?? 0);
    if ($post_id <= 0 || !current_user_can('edit_post', $post_id)) {
      wp_send_json_error('forbidden', 403);
    }
    $field = sanitize_key((string) ($_POST['field'] ?? ''));
    if ($field === 'title') {
      update_post_meta($post_id, '_genuis_seo_title', wp_slash(sanitize_text_field((string) wp_unslash($_POST['value'] ?? ''))));
    } elseif ($field === 'desc') {
      update_post_meta($post_id, '_genuis_seo_desc', wp_slash(sanitize_textarea_field((string) wp_unslash($_POST['value'] ?? ''))));
    } elseif ($field === 'keywords') {
      update_post_meta($post_id, '_genuis_seo_focus_keywords', wp_slash(sanitize_text_field((string) wp_unslash($_POST['value'] ?? ''))));
    } elseif ($field === 'schema') {
      $st = sanitize_text_field((string) wp_unslash($_POST['value'] ?? 'Article'));
      $allowed = class_exists('Genuis_SEO_Social_Schema') ? Genuis_SEO_Social_Schema::get_supported_schema_types() : ['Article', 'BlogPosting', 'WebPage', 'Product', 'FAQPage'];
      if (in_array($st, $allowed, true)) update_post_meta($post_id, '_genuis_seo_schema_type', $st);
    } elseif ($field === 'faqs') {
      $raw_faqs = json_decode((string) wp_unslash($_POST['value'] ?? '[]'), true);
      if (is_array($raw_faqs)) {
        $existing = get_post_meta($post_id, '_genuis_seo_faq_items', true);
        if (!is_array($existing)) $existing = [];
        foreach ($raw_faqs as $item) {
          if (!is_array($item)) continue;
          $q = sanitize_text_field((string) ($item['q'] ?? ''));
          $a = sanitize_textarea_field((string) ($item['a'] ?? ''));
          if ($q !== '' && $a !== '') $existing[] = ['q' => $q, 'a' => $a];
        }
        $existing = array_slice($existing, 0, 20);
        update_post_meta($post_id, '_genuis_seo_faq_items', wp_slash($existing));
        if (!empty($existing[0])) {
          update_post_meta($post_id, '_genuis_seo_faq_q', wp_slash($existing[0]['q']));
          update_post_meta($post_id, '_genuis_seo_faq_a', wp_slash($existing[0]['a']));
        }
      }
    } elseif ($field === 'jsonld') {
      $raw_ld = (string) wp_unslash($_POST['value'] ?? '');
      if (strlen($raw_ld) <= 65536) {
        $decoded_ld = json_decode($raw_ld, true);
        if (is_array($decoded_ld) && !empty($decoded_ld)) {
          $safe_ld = wp_json_encode($decoded_ld, JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
          if ($safe_ld) update_post_meta($post_id, '_genuis_seo_custom_jsonld', wp_slash($safe_ld));
        }
      }
    } elseif ($field === 'draft') {
      $post_obj = get_post($post_id);
      if ($post_obj) {
        if (class_exists('Genuis_SEO_DB_Schema')) {
          $snap_meta = class_exists('Genuis_SEO_Time_Machine') ? Genuis_SEO_Time_Machine::capture_meta($post_id) : [];
          Genuis_SEO_DB_Schema::save_snapshot($post_id, (string) $post_obj->post_content, $snap_meta, 'geniis_modal_draft');
        }
        $append_html = wp_kses_post((string) wp_unslash($_POST['value'] ?? ''));
        $new_content = trim((string) $post_obj->post_content . "\\n\\n" . $append_html);
        wp_update_post(wp_slash(['ID' => $post_id, 'post_content' => $new_content]));
      }
    }
    $score = class_exists('Genuis_SEO_Content_Score') ? Genuis_SEO_Content_Score::compute_php_score($post_id) : 0;
    wp_send_json_success(['applied' => true, 'field' => $field, 'score' => $score]);
  }

  public static function register_wpbakery_element() {
    if (!function_exists('vc_map')) return;
    vc_map([
      'name' => __('Genuis SEO — FAQ & WhatsAds CTA', 'genuis-seo'),
      'base' => 'genuis_seo_faq_cta',
      'category' => 'Genuis SEO',
      'description' => __('Bloc FAQ structuré ou CTA WhatsAds traqué compatible WPBakery', 'genuis-seo'),
      'params' => [
        ['type' => 'textfield', 'heading' => __('Question FAQ', 'genuis-seo'), 'param_name' => 'question'],
        ['type' => 'textarea', 'heading' => __('Réponse FAQ', 'genuis-seo'), 'param_name' => 'answer'],
        ['type' => 'textfield', 'heading' => __('Numéro WhatsApp CTA', 'genuis-seo'), 'param_name' => 'phone'],
        ['type' => 'textfield', 'heading' => __('Libellé bouton WhatsApp', 'genuis-seo'), 'param_name' => 'cta_label'],
      ],
    ]);
  }

  public static function render_wpbakery_shortcode($atts = []) {
    $a = shortcode_atts(['question' => '', 'answer' => '', 'phone' => '', 'cta_label' => 'WhatsApp'], $atts, 'genuis_seo_faq_cta');
    $out = '';
    if ($a['question'] !== '' && $a['answer'] !== '') {
      $out .= '<div class="gseo-vc-faq" style="padding:14px;border:1px solid #e2e8f0;border-radius:10px;margin:10px 0;"><strong>' . esc_html($a['question']) . '</strong><p style="margin:6px 0 0;">' . esc_html($a['answer']) . '</p></div>';
    }
    $clean_phone = preg_replace('/[^0-9]/', '', (string) $a['phone']);
    if ($clean_phone !== '') {
      $url = 'https://wa.me/' . $clean_phone;
      $out .= do_shortcode('[genuis_track_link target="' . esc_attr($url) . '" label="' . esc_attr($a['cta_label']) . '" type="whatsapp"]');
    }
    return $out;
  }
}
Genuis_SEO_Modals::init();
`;
}

export function buildAdminCssAsset(): string {
  return `.gseo-modal-backdrop{position:fixed;inset:0;z-index:999998;background:rgba(15,23,42,.62);backdrop-filter:blur(3px);display:flex;align-items:center;justify-content:center;padding:16px}
.gseo-modal-backdrop[hidden]{display:none!important}
.gseo-modal-box{width:100%;max-width:860px;max-height:90vh;display:flex;flex-direction:column;background:#fff;color:#0f172a;border-radius:16px;overflow:hidden;box-shadow:0 24px 60px rgba(2,6,23,.38);font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif}
.gseo-modal-box-xl{width:94vw;max-width:1680px;height:92vh;max-height:92vh}
@media(max-width:740px){.gseo-modal-box-xl{width:100vw;height:100vh;max-height:100vh;border-radius:0}.gseo-modal-backdrop{padding:0}}
.gseo-wa-mode-switch{display:inline-flex;background:rgba(2,6,23,.24);border:1px solid rgba(255,255,255,.22);border-radius:9px;padding:2px;gap:2px}
.gseo-wa-mode-btn{background:transparent;border:none;color:rgba(255,255,255,.88);font-size:11.5px;font-weight:700;padding:5px 10px;border-radius:7px;cursor:pointer;white-space:nowrap}
.gseo-wa-mode-btn.active{background:#fff;color:#065f46}
.gseo-wa-cockpit-wrap{display:flex;flex-direction:column;flex:1;min-height:0;background:#f8fafc}
.gseo-wa-cockpit-wrap[hidden],#gseo-wa-local-wrap[hidden]{display:none!important}
.gseo-wa-cockpit-bar{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;padding:8px 16px;border-bottom:1px solid #e2e8f0;background:#fff;font-size:12px;color:#334155}
.gseo-wa-cockpit-ctx{font-weight:600;color:#0f172a;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:65vw}
.gseo-wa-cockpit-state{padding:16px 20px;margin:14px 16px;border-radius:10px;border:1px solid #99f6e4;background:#f0fdfa;color:#115e59;font-size:13px;line-height:1.45}
.gseo-wa-cockpit-state[hidden]{display:none!important}
.gseo-wa-cockpit-frame{flex:1;width:100%;min-height:0;border:0;background:#fff}
.gseo-modal-hd{padding:14px 18px;color:#fff;display:flex;align-items:center;justify-content:space-between;gap:12px}
.gseo-modal-hd strong{font-size:16px}
.gseo-modal-close{background:rgba(255,255,255,.15);border:none;color:#fff;width:32px;height:32px;border-radius:8px;font-size:20px;line-height:1;cursor:pointer}
.gseo-modal-close:hover{background:rgba(255,255,255,.28)}
.gseo-modal-tabs{display:flex;flex-wrap:wrap;gap:6px;padding:10px 18px;background:#f8fafc;border-bottom:1px solid #e2e8f0}
.gseo-mtab{padding:7px 12px;border-radius:8px;border:1px solid #cbd5e1;background:#fff;color:#334155;font-size:12px;font-weight:600;cursor:pointer}
.gseo-mtab.active{background:#0d9488;color:#fff;border-color:#0d9488}
.gseo-modal-body{padding:16px 20px;overflow-y:auto;font-size:13px}
.gseo-mpane{display:none}
.gseo-mpane.active{display:block}
.gseo-mgrid{display:grid;grid-template-columns:1.3fr 1fr;gap:14px}
.gseo-mgrid2{display:grid;grid-template-columns:1fr 1fr;gap:10px}
@media(max-width:740px){.gseo-mgrid,.gseo-mgrid2{grid-template-columns:1fr}}
.gseo-mcard{border:1px solid #e2e8f0;border-radius:12px;padding:14px;background:#f8fafc}
.gseo-mlbl{display:block;font-size:12px;font-weight:700;color:#334155;margin:8px 0 4px}
.gseo-minput{width:100%;box-sizing:border-box;padding:8px 10px;border:1px solid #cbd5e1;border-radius:8px;background:#fff;color:#0f172a;font-size:12.5px}
.gseo-mactions{display:flex;flex-wrap:wrap;gap:8px;margin-top:12px}
.gseo-mbtn,.gseo-mbtn-primary,.gseo-mbtn-ghost{display:inline-flex;align-items:center;gap:6px;padding:8px 13px;border-radius:8px;font-size:12px;font-weight:700;cursor:pointer;text-decoration:none}
.gseo-mbtn{background:#fff;border:1px solid #cbd5e1;color:#0f172a}
.gseo-mbtn-primary{background:#0d9488;border:1px solid #0d9488;color:#fff}
.gseo-mbtn-ghost{background:rgba(255,255,255,.16);border:1px solid rgba(255,255,255,.3);color:#fff}
.gseo-mtoggle{display:flex;align-items:center;gap:8px;background:#fff;padding:10px;border:1px solid #e2e8f0;border-radius:8px;font-weight:600}
.gseo-mstatus{margin-top:10px;font-size:12.5px;font-weight:600;color:#0f766e}
[dir="rtl"] .gseo-modal-hd,[dir="rtl"] .gseo-modal-tabs,[dir="rtl"] .gseo-modal-body{text-align:right}`;
}

export function buildModalsJsAsset(): string {
  return `(function(){
  if (window.gseoModalsInitialized) return;
  window.gseoModalsInitialized = true;
  ${buildSharedQrJsHelper()}

  var cfg = window.GenuisModalsCfg || {};
  var dict = cfg.i18n || {};
  function t(k, fb) { return (dict && dict[k]) ? dict[k] : (fb || k); }
  function esc(s) { return String(s || '').replace(/[&<>"']/g, function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]; }); }

  function getPostTitle() {
    try {
      if (window.wp && window.wp.data && window.wp.data.select) {
        var ed = window.wp.data.select('core/editor');
        if (ed && ed.getEditedPostAttribute) {
          var v = ed.getEditedPostAttribute('title');
          if (v) return v;
        }
      }
    } catch (e) { if (window.console && console.debug) console.debug('[Genuis SEO]', e); }
    var ti = document.getElementById('title') || document.getElementById('gseo-el-title');
    if (ti && ti.value) return ti.value;
    return (cfg.post && cfg.post.title) || cfg.siteName || '';
  }

  function getPostContent() {
    try {
      if (window.wp && window.wp.data && window.wp.data.select) {
        var ed = window.wp.data.select('core/editor');
        if (ed && ed.getEditedPostContent) {
          var c = ed.getEditedPostContent();
          if (c) return c;
        }
      }
    } catch (e) { if (window.console && console.debug) console.debug('[Genuis SEO]', e); }
    try {
      if (window.tinymce && window.tinymce.get) {
        var mce = window.tinymce.get('content');
        if (mce) return mce.getContent() || '';
      }
    } catch (e) { if (window.console && console.debug) console.debug('[Genuis SEO]', e); }
    var cl = document.getElementById('content');
    return cl ? (cl.value || '') : '';
  }

  function applyEditorSeoField(field, val) {
    var map = {
      title: ['#gs-seo-title', '#gseo-el-title', '#genuis-gb-seo-title'],
      desc: ['#gs-seo-desc', '#gseo-el-desc', '#genuis-gb-seo-desc'],
      keywords: ['#gs-focus-kws', '#gseo-el-kw']
    };
    if (map[field]) {
      map[field].forEach(function(sel){
        var el = document.querySelector(sel);
        if (el) { el.value = val; el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); }
      });
    }
    try {
      if (window.wp && window.wp.data && window.wp.data.dispatch && cfg.post && cfg.post.id) {
        var disp = window.wp.data.dispatch('core/editor');
        if (disp && disp.editPost) {
          var metaPatch = {};
          if (field === 'title') metaPatch._genuis_seo_title = val;
          if (field === 'desc') metaPatch._genuis_seo_desc = val;
          if (field === 'keywords') metaPatch._genuis_seo_focus_keywords = val;
          if (field === 'schema') metaPatch._genuis_seo_schema_type = val;
          if (Object.keys(metaPatch).length) disp.editPost({ meta: metaPatch });
        }
      }
    } catch (e) { if (window.console && console.debug) console.debug('[Genuis SEO]', e); }
  }

  function insertIntoEditor(snippet) {
    var inserted = false;
    try {
      if (window.wp && window.wp.data && window.wp.data.dispatch && window.wp.blocks) {
        var disp = window.wp.data.dispatch('core/block-editor') || window.wp.data.dispatch('core/editor');
        var blk = window.wp.blocks.createBlock('core/html', { content: snippet });
        if (disp && typeof disp.insertBlocks === 'function') {
          disp.insertBlocks(blk);
          inserted = true;
        }
      }
    } catch (e) { if (window.console && console.debug) console.debug('[Genuis SEO]', e); }
    if (!inserted) {
      try {
        if (window.tinymce && window.tinymce.get) {
          var mce = window.tinymce.get('content');
          if (mce) { mce.insertContent('\\n' + snippet); inserted = true; }
        }
      } catch (e) { if (window.console && console.debug) console.debug('[Genuis SEO]', e); }
    }
    if (!inserted) {
      var cl = document.getElementById('content');
      if (cl) { cl.value = (cl.value ? cl.value + '\\n\\n' : '') + snippet; inserted = true; }
    }
    return inserted;
  }

  var activeCockpitOrigin = '';
  var activeWhatsAdsCtx = null;
  var activeCockpitRenewAttempts = 0;

  function setWhatsAdsMode(mode) {
    var cockpitWrap = document.getElementById('gseo-wa-cockpit-wrap');
    var localWrap = document.getElementById('gseo-wa-local-wrap');
    var btnCockpit = document.getElementById('gseo-wa-mode-cockpit');
    var btnLocal = document.getElementById('gseo-wa-mode-local');
    var isLocal = mode === 'local';
    if (cockpitWrap) cockpitWrap.hidden = isLocal;
    if (localWrap) localWrap.hidden = !isLocal;
    if (btnCockpit) { btnCockpit.classList.toggle('active', !isLocal); btnCockpit.setAttribute('aria-selected', isLocal ? 'false' : 'true'); }
    if (btnLocal) { btnLocal.classList.toggle('active', isLocal); btnLocal.setAttribute('aria-selected', isLocal ? 'true' : 'false'); }
    if (isLocal) refreshWhatsAdsBuilder();
  }

  function extractContextFromButton(btn) {
    if (!btn || !btn.getAttribute) return null;
    var pid = btn.getAttribute('data-gseo-post-id');
    var title = btn.getAttribute('data-gseo-title');
    var ttab = btn.getAttribute('data-gseo-target-tab');
    if (!pid && !title && !ttab) return null;
    return {
      postId: pid ? Number(pid) || 0 : 0,
      postType: btn.getAttribute('data-gseo-post-type') || 'post',
      title: title || '',
      sourceUrl: btn.getAttribute('data-gseo-url') || '',
      excerpt: btn.getAttribute('data-gseo-excerpt') || '',
      featuredImage: btn.getAttribute('data-gseo-image') || '',
      productPrice: btn.getAttribute('data-gseo-price') || '',
      currency: btn.getAttribute('data-gseo-currency') || '',
      seoScore: btn.getAttribute('data-gseo-score') || '',
      focusKeyword: btn.getAttribute('data-gseo-keyword') || '',
      targetTab: ttab || ''
    };
  }

  function loadWhatsAdsCockpit(ctx) {
    activeWhatsAdsCtx = ctx || {
      postId: (cfg.post && cfg.post.id) || 0,
      postType: (cfg.post && cfg.post.type) || 'site',
      title: getPostTitle(),
      sourceUrl: (cfg.post && cfg.post.url) || cfg.homeUrl || '',
      excerpt: '',
      featuredImage: '',
      productPrice: (cfg.post && cfg.post.price) || '',
      currency: '',
      seoScore: '',
      focusKeyword: ''
    };
    var ctxEl = document.getElementById('gseo-wa-cockpit-ctx');
    if (ctxEl) {
      var label = activeWhatsAdsCtx.title || cfg.siteName || '';
      if (activeWhatsAdsCtx.postId) label += ' (#' + activeWhatsAdsCtx.postId + ')';
      ctxEl.textContent = t('cockpit_active_item', 'Élément actif :') + ' ' + label;
    }
    var msgEl = document.getElementById('gseo-wa-gen-msg');
    if (msgEl && activeWhatsAdsCtx.title) {
      var baseMsg = (cfg.wa && cfg.wa.message) ? cfg.wa.message : '';
      msgEl.value = (baseMsg + ' ' + activeWhatsAdsCtx.title + (activeWhatsAdsCtx.sourceUrl ? ' (' + activeWhatsAdsCtx.sourceUrl + ')' : '')).trim();
    }
    var stEl = document.getElementById('gseo-wa-cockpit-state');
    var frameEl = document.getElementById('gseo-wa-cockpit-frame');
    setWhatsAdsMode('cockpit');
    if (stEl) { stEl.hidden = false; stEl.textContent = t('cockpit_loading', 'Chargement du WhatsAds Campaign Cockpit sécurisé…'); }
    if (frameEl) { frameEl.hidden = true; frameEl.src = 'about:blank'; }
    var fd = new FormData();
    fd.append('action', 'genuis_whatsads_embed_session');
    fd.append('nonce', cfg.nonce || '');
    fd.append('post_id', String(activeWhatsAdsCtx.postId || 0));
    fd.append('post_type', String(activeWhatsAdsCtx.postType || 'site'));
    fd.append('title', String(activeWhatsAdsCtx.title || ''));
    fd.append('source_url', String(activeWhatsAdsCtx.sourceUrl || ''));
    fd.append('excerpt', String(activeWhatsAdsCtx.excerpt || ''));
    fd.append('featured_image', String(activeWhatsAdsCtx.featuredImage || ''));
    fd.append('product_price', String(activeWhatsAdsCtx.productPrice || ''));
    fd.append('currency', String(activeWhatsAdsCtx.currency || ''));
    fd.append('focus_keyword', String(activeWhatsAdsCtx.focusKeyword || ''));
    if (activeWhatsAdsCtx.seoScore !== '') fd.append('seo_score', String(activeWhatsAdsCtx.seoScore));

    fetch(cfg.ajaxUrl, { method: 'POST', body: fd })
      .then(function(r){ if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
      .then(function(j){
        if (!j || !j.success || !j.data || j.data.fallbackLocal || !j.data.embedUrl) {
          activeCockpitOrigin = '';
          if (stEl) { stEl.hidden = false; stEl.textContent = t('cockpit_fallback'); }
          if (frameEl) frameEl.hidden = true;
          setWhatsAdsMode('local');
          var localSt = document.getElementById('gseo-wa-modal-status');
          if (localSt) localSt.textContent = t('cockpit_fallback');
          return;
        }
        try {
          activeCockpitOrigin = j.data.appOrigin ? new URL(j.data.appOrigin).origin : new URL(j.data.embedUrl).origin;
        } catch (e) {
          activeCockpitOrigin = '';
        }
        if (stEl) stEl.hidden = true;
        if (frameEl) {
          frameEl.hidden = false;
          frameEl.src = j.data.embedUrl;
        }
      })
      .catch(function(){
        activeCockpitOrigin = '';
        if (stEl) { stEl.hidden = false; stEl.textContent = t('cockpit_fallback'); }
        if (frameEl) frameEl.hidden = true;
      });
  }

  function closeModal(bd) {
    if (!bd) return;
    bd.hidden = true;
    if (bd.id === 'gseo-modal-whatsads') {
      var frameEl = document.getElementById('gseo-wa-cockpit-frame');
      if (frameEl) frameEl.src = 'about:blank';
      activeCockpitOrigin = '';
      activeCockpitRenewAttempts = 0;
    }
  }

  function openLocalGeniisModal(ctx) {
    document.querySelectorAll('.gseo-modal-backdrop').forEach(function(m){ closeModal(m); });
    var target = document.getElementById('gseo-modal-geniis');
    if (target) {
      target.hidden = false;
      var c = document.getElementById('gseo-gi-ctx');
      var titleLbl = (ctx && ctx.title) || getPostTitle();
      var pidLbl = (ctx && ctx.postId) || (cfg.post && cfg.post.id) || 0;
      if (c) c.textContent = titleLbl + (pidLbl ? ' (#' + pidLbl + ')' : '');
    }
  }

  function applyGeniisInsertPayload(payload) {
    if (!payload || typeof payload !== 'object') return false;
    var pid = Number(payload.postId || (cfg.post && cfg.post.id) || 0);
    var changed = false;
    if (payload.title) { applyEditorSeoField('title', String(payload.title)); saveGeniisMetaAjax(pid, 'title', String(payload.title)); changed = true; }
    if (payload.metaDescription) { applyEditorSeoField('desc', String(payload.metaDescription)); saveGeniisMetaAjax(pid, 'desc', String(payload.metaDescription)); changed = true; }
    if (payload.focusKeywords) {
      var kwsVal = Array.isArray(payload.focusKeywords) ? payload.focusKeywords.join(', ') : String(payload.focusKeywords);
      applyEditorSeoField('keywords', kwsVal); saveGeniisMetaAjax(pid, 'keywords', kwsVal); changed = true;
    }
    if (payload.recommendedSchema || payload.schemaType) {
      var stVal = String(payload.recommendedSchema || payload.schemaType);
      applyEditorSeoField('schema', stVal); saveGeniisMetaAjax(pid, 'schema', stVal); changed = true;
    }
    if (Array.isArray(payload.faqs) && payload.faqs.length && pid) {
      saveGeniisMetaAjax(pid, 'faqs', JSON.stringify(payload.faqs)); changed = true;
    }
    var customLd = payload.jsonLd || payload.schemaJson;
    if (customLd && pid) {
      try {
        var parsedLd = (typeof customLd === 'string') ? JSON.parse(customLd) : customLd;
        if (parsedLd && typeof parsedLd === 'object') {
          saveGeniisMetaAjax(pid, 'jsonld', JSON.stringify(parsedLd));
          changed = true;
        }
      } catch (e) {}
    }
    var bodySnippet = payload.html || payload.draftBody || payload.content || '';
    if (bodySnippet) {
      if (insertIntoEditor(String(bodySnippet))) {
        changed = true;
      } else if (pid) {
        saveGeniisMetaAjax(pid, 'draft', String(bodySnippet));
        changed = true;
      }
    }
    return changed;
  }

  function saveGeniisMetaAjax(pid, field, val) {
    if (!pid) return;
    var fd = new FormData();
    fd.append('action', 'genuis_geniis_apply_meta');
    fd.append('nonce', cfg.nonce || '');
    fd.append('post_id', String(pid));
    fd.append('field', field);
    fd.append('value', typeof val === 'string' ? val : JSON.stringify(val));
    fetch(cfg.ajaxUrl, { method: 'POST', body: fd }).catch(function(){});
  }

  function openModal(name, ctx) {
    if (name === 'geniis' && window.GeniisModal && typeof window.GeniisModal.open === 'function') {
      document.querySelectorAll('.gseo-modal-backdrop').forEach(function(m){ closeModal(m); });
      var resolvedPostId = (ctx && ctx.postId) ? Number(ctx.postId) : ((cfg.post && cfg.post.id) ? Number(cfg.post.id) : 0);
      var resolvedTitle = (ctx && ctx.title) || getPostTitle();
      var resolvedUrl = (ctx && ctx.sourceUrl) || (cfg.post && cfg.post.url) || cfg.homeUrl || '';
      var resolvedScoreRaw = (ctx && ctx.seoScore !== '' && ctx.seoScore !== undefined) ? Number(ctx.seoScore) : (cfg.post && typeof cfg.post.seoScore === 'number' ? cfg.post.seoScore : undefined);
      var resolvedKw = (ctx && ctx.focusKeyword) || (cfg.post && cfg.post.focusKeyword) || '';
      var resolvedTab = (ctx && ctx.targetTab) ? ctx.targetTab : (resolvedPostId ? 'chat' : 'campaigns');
      window.GeniisModal.open({
        siteId: cfg.siteKey || cfg.homeUrl || 'wp_site',
        targetTab: resolvedTab,
        lang: cfg.locale || 'fr',
        context: {
          source: (ctx && ctx.postType === 'product') ? 'woo_product' : (resolvedPostId ? 'wp_post' : 'site'),
          siteId: cfg.siteKey || cfg.homeUrl || 'wp_site',
          siteName: cfg.siteName || '',
          siteUrl: cfg.homeUrl || '',
          seoScore: (typeof resolvedScoreRaw === 'number' && !isNaN(resolvedScoreRaw)) ? resolvedScoreRaw : undefined,
          keyword: resolvedKw || undefined,
          targetUrl: resolvedUrl,
          postId: resolvedPostId || undefined,
          postType: (ctx && ctx.postType) || (cfg.post && cfg.post.type) || 'site',
          postTitle: resolvedTitle || undefined,
          postExcerpt: (ctx && ctx.excerpt) || undefined,
          postUrl: resolvedUrl || undefined,
          lang: cfg.locale || 'fr'
        },
        wpAjax: { ajaxUrl: cfg.ajaxUrl, nonce: cfg.nonce || '', postId: resolvedPostId || 0 },
        onConfigureBridge: function(){
          if (cfg.bridgeSettingsUrl) {
            window.location.href = cfg.bridgeSettingsUrl;
          } else if (cfg.adminUrl) {
            window.location.href = cfg.adminUrl + '&gs_tab=settings#gseo-bridge-keys';
          } else {
            openLocalGeniisModal(ctx || null);
          }
        },
        onInsertContent: applyGeniisInsertPayload
      });
      return;
    }
    document.querySelectorAll('.gseo-modal-backdrop').forEach(function(m){ closeModal(m); });
    var target = document.getElementById('gseo-modal-' + name);
    if (target) {
      target.hidden = false;
      if (name === 'whatsads') {
        activeCockpitRenewAttempts = 0;
        refreshWhatsAdsBuilder();
        loadWhatsAdsCockpit(ctx || null);
      }
      if (name === 'geniis') {
        openLocalGeniisModal(ctx || null);
      }
    }
  }
  window.gseoOpenModal = openModal;

  document.getElementById('gseo-wa-mode-cockpit')?.addEventListener('click', function(){ setWhatsAdsMode('cockpit'); });
  document.getElementById('gseo-wa-mode-local')?.addEventListener('click', function(){ setWhatsAdsMode('local'); });
  document.getElementById('gseo-wa-cockpit-to-local')?.addEventListener('click', function(){ setWhatsAdsMode('local'); });
  document.getElementById('gseo-wa-cockpit-retry')?.addEventListener('click', function(){ activeCockpitRenewAttempts = 0; loadWhatsAdsCockpit(activeWhatsAdsCtx); });

  window.addEventListener('message', function(ev){
    if (!activeCockpitOrigin || ev.origin !== activeCockpitOrigin) return;
    if (ev.data && ev.data.type === 'GSEO_WP_MODAL_CLOSE') {
      closeModal(document.getElementById('gseo-modal-whatsads'));
    } else if (ev.data && ev.data.type === 'GSEO_WP_MODAL_RENEW_TOKEN') {
      if (activeCockpitRenewAttempts < 1) {
        activeCockpitRenewAttempts += 1;
        loadWhatsAdsCockpit(activeWhatsAdsCtx);
      }
    }
  });

  document.addEventListener('keydown', function(ev){
    if (ev.key === 'Escape') {
      document.querySelectorAll('.gseo-modal-backdrop').forEach(function(m){ if (!m.hidden) closeModal(m); });
    }
  });

  document.addEventListener('click', function(ev) {
    var openBtn = ev.target && ev.target.closest ? ev.target.closest('[data-gseo-open-modal]') : null;
    if (openBtn) {
      ev.preventDefault();
      var modalName = openBtn.getAttribute('data-gseo-open-modal');
      openModal(modalName, extractContextFromButton(openBtn));
      return;
    }
    var closeBtn = ev.target && ev.target.closest ? ev.target.closest('[data-gseo-close]') : null;
    if (closeBtn) {
      closeModal(closeBtn.closest('.gseo-modal-backdrop'));
      return;
    }
    if (ev.target && ev.target.classList && ev.target.classList.contains('gseo-modal-backdrop')) {
      closeModal(ev.target);
    }
    var tabBtn = ev.target && ev.target.closest ? ev.target.closest('.gseo-mtab') : null;
    if (tabBtn) {
      var modal = tabBtn.closest('.gseo-modal-box');
      if (!modal) return;
      modal.querySelectorAll('.gseo-mtab').forEach(function(b){ b.classList.remove('active'); });
      modal.querySelectorAll('.gseo-mpane').forEach(function(p){ p.classList.remove('active'); });
      tabBtn.classList.add('active');
      var pane = modal.querySelector('#gseo-mpane-' + tabBtn.getAttribute('data-tab'));
      if (pane) pane.classList.add('active');
    }
  });

  // WhatsAds Modal Builder
  function refreshWhatsAdsBuilder() {
    var phEl = document.getElementById('gseo-wa-gen-phone');
    var msgEl = document.getElementById('gseo-wa-gen-msg');
    var utmEl = document.getElementById('gseo-wa-gen-utm');
    var lblEl = document.getElementById('gseo-wa-gen-label');
    var typEl = document.getElementById('gseo-wa-gen-type');
    var qrsEl = document.getElementById('gseo-wa-gen-qrsize');
    var outUrl = document.getElementById('gseo-wa-out-url');
    var outSc = document.getElementById('gseo-wa-out-sc');
    var qrBox = document.getElementById('gseo-wa-qr-preview');
    if (!phEl || !outUrl || !outSc) return;
    var digits = (phEl.value || '').replace(/[^0-9]/g, '');
    var msg = (msgEl ? msgEl.value : '').trim();
    var utm = (utmEl ? utmEl.value : '').trim();
    var label = (lblEl ? lblEl.value : 'WhatsApp').replace(/"/g, "'");
    var typ = typEl ? typEl.value : 'whatsapp';
    var qrs = qrsEl ? Number(qrsEl.value || 150) : 150;
    var url = 'https://wa.me/' + (digits || '000000000') + '?text=' + encodeURIComponent(msg + (utm ? ' [' + utm + ']' : ''));
    outUrl.value = url;
    var safeLabel = String(label || '').replace(/"/g, '&quot;');
    outSc.value = '[genuis_track_link url="' + url + '" label="' + safeLabel + '" type="' + typ + '" size="' + qrs + '"]';
    if (qrBox && typeof window.gseoMakeQrSvg === 'function') {
      qrBox.innerHTML = window.gseoMakeQrSvg(url, Math.min(200, Math.max(96, qrs)));
    }
  }
  ['gseo-wa-gen-phone','gseo-wa-gen-msg','gseo-wa-gen-utm','gseo-wa-gen-label','gseo-wa-gen-type','gseo-wa-gen-qrsize'].forEach(function(id){
    var el = document.getElementById(id);
    if (el) el.addEventListener('input', refreshWhatsAdsBuilder);
    if (el) el.addEventListener('change', refreshWhatsAdsBuilder);
  });

  function copyValue(id, statusId) {
    var el = document.getElementById(id);
    var st = document.getElementById(statusId);
    if (!el) return;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(el.value).then(function(){ if (st) st.textContent = t('copy_ok'); });
    } else {
      el.select(); document.execCommand('copy'); if (st) st.textContent = t('copy_ok');
    }
  }
  document.getElementById('gseo-wa-copy-sc')?.addEventListener('click', function(){ copyValue('gseo-wa-out-sc', 'gseo-wa-modal-status'); });
  document.getElementById('gseo-wa-copy-url')?.addEventListener('click', function(){ copyValue('gseo-wa-out-url', 'gseo-wa-modal-status'); });
  document.getElementById('gseo-wa-insert-editor')?.addEventListener('click', function(){
    var sc = document.getElementById('gseo-wa-out-sc');
    var st = document.getElementById('gseo-wa-modal-status');
    if (sc && insertIntoEditor(sc.value)) {
      if (st) st.textContent = t('saved_ok');
    } else if (sc) {
      copyValue('gseo-wa-out-sc', 'gseo-wa-modal-status');
    }
  });
  document.getElementById('gseo-wa-dl-qr')?.addEventListener('click', function(){
    var box = document.getElementById('gseo-wa-qr-preview');
    var svgEl = box ? box.querySelector('svg') : null;
    if (!svgEl) return;
    var blob = new Blob([svgEl.outerHTML], { type: 'image/svg+xml;charset=utf-8' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'whatsads-qr.svg';
    a.click();
    setTimeout(function(){ URL.revokeObjectURL(a.href); }, 1000);
  });

  document.getElementById('gseo-wa-save-widget')?.addEventListener('click', function(){
    var st = document.getElementById('gseo-wa-modal-status');
    var phone = (document.getElementById('gseo-wa-w-phone')?.value || '').trim();
    if (document.getElementById('gseo-wa-w-enabled')?.checked && !phone) {
      if (st) st.textContent = t('need_phone');
      return;
    }
    if (st) st.textContent = t('working');
    var fd = new FormData();
    fd.append('action', 'genuis_save_whatsads_config');
    fd.append('nonce', cfg.nonce || '');
    fd.append('wa_enabled', document.getElementById('gseo-wa-w-enabled')?.checked ? '1' : '0');
    fd.append('wa_woo_enabled', document.getElementById('gseo-wa-w-woo')?.checked ? '1' : '0');
    fd.append('wa_phone', phone);
    fd.append('wa_position', document.getElementById('gseo-wa-w-pos')?.value || 'right');
    fd.append('wa_color', document.getElementById('gseo-wa-w-color')?.value || '#16a34a');
    fd.append('wa_btn_label', document.getElementById('gseo-wa-w-label')?.value || 'WhatsApp');
    fd.append('wa_greeting', document.getElementById('gseo-wa-w-greeting')?.value || '');
    fd.append('wa_message', document.getElementById('gseo-wa-w-msg')?.value || '');
    fetch(cfg.ajaxUrl, { method: 'POST', body: fd })
      .then(function(r){ return r.json(); })
      .then(function(j){ if (st) st.textContent = j.success ? t('saved_ok') : (j.data || 'Error'); })
      .catch(function(){ if (st) st.textContent = t('net_err'); });
  });

  document.getElementById('gseo-wa-dispatch-btn')?.addEventListener('click', function(){
    var out = document.getElementById('gseo-wa-sync-out');
    if (out) out.textContent = t('working');
    var fd = new FormData();
    fd.append('action', 'genuis_whatsads_dispatch');
    fd.append('nonce', cfg.nonce || '');
    fd.append('campaign', document.getElementById('gseo-wa-sync-campaign')?.value || 'wp_whatsads');
    fd.append('phone', document.getElementById('gseo-wa-gen-phone')?.value || '');
    fd.append('target_url', (cfg.post && cfg.post.url) || cfg.homeUrl || '');
    fd.append('whatsads_url', document.getElementById('gseo-wa-ext-url')?.value || '');
    fetch(cfg.ajaxUrl, { method: 'POST', body: fd })
      .then(function(r){ return r.json(); })
      .then(function(j){
        if (out) out.textContent = j.success ? (t('sync_ok') + (j.data && j.data.note ? ' — ' + j.data.note : '')) : (j.data || 'Error');
      })
      .catch(function(){ if (out) out.textContent = t('net_err'); });
  });

  // Geniis IA Modal
  function applyOrSaveMeta(field, val, msgKey) {
    applyEditorSeoField(field, val);
    var st = document.getElementById('gseo-gi-modal-status');
    var pid = (cfg.post && cfg.post.id) ? Number(cfg.post.id) : 0;
    if (!pid) {
      if (st) st.textContent = t(msgKey) + ' (' + t('no_post') + ')';
      return;
    }
    var fd = new FormData();
    fd.append('action', 'genuis_geniis_apply_meta');
    fd.append('nonce', cfg.nonce || '');
    fd.append('post_id', String(pid));
    fd.append('field', field);
    fd.append('value', typeof val === 'string' ? val : JSON.stringify(val));
    fetch(cfg.ajaxUrl, { method: 'POST', body: fd })
      .then(function(r){ return r.json(); })
      .then(function(j){
        if (st) st.textContent = j.success ? t(msgKey) : (j.data || 'Error');
      })
      .catch(function(){ if (st) st.textContent = t('net_err'); });
  }

  document.getElementById('gseo-gi-run-all')?.addEventListener('click', function(){
    var st = document.getElementById('gseo-gi-modal-status');
    if (st) st.textContent = t('working');
    var fd = new FormData();
    fd.append('action', 'genuis_geniis_action');
    fd.append('nonce', cfg.nonce || '');
    fd.append('geniis_action', 'optimize_seo');
    fd.append('post_id', String((cfg.post && cfg.post.id) || 0));
    fd.append('title', getPostTitle());
    fd.append('content', getPostContent().slice(0, 14000));
    fetch(cfg.ajaxUrl, { method: 'POST', body: fd })
      .then(function(r){ return r.json(); })
      .then(function(j){
        if (!j.success || !j.data) { if (st) st.textContent = j.data || 'Error'; return; }
        var d = j.data;
        if (st) st.textContent = '';

        // 1. Titles & Meta
        var optEl = document.getElementById('gseo-gi-opt-out');
        if (optEl) {
          var h = '<div><strong>' + esc(t('seo_titles_lbl')) + '</strong></div>';
          (d.titles || []).forEach(function(ti){
            h += '<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin:6px 0;padding:8px;background:#fff;border:1px solid #e2e8f0;border-radius:8px;"><span>' + esc(ti) + '</span><button type="button" class="gseo-mbtn-primary gseo-gi-ap" data-f="title" data-v="' + esc(ti) + '">' + esc(t('apply')) + '</button></div>';
          });
          if (d.metaDescription) {
            h += '<div style="margin-top:10px;"><strong>' + esc(t('meta_desc_lbl')) + '</strong><div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-top:6px;padding:8px;background:#fff;border:1px solid #e2e8f0;border-radius:8px;"><span>' + esc(d.metaDescription) + '</span><button type="button" class="gseo-mbtn-primary gseo-gi-ap" data-f="desc" data-v="' + esc(d.metaDescription) + '">' + esc(t('apply')) + '</button></div></div>';
          }
          if (d.focusKeywords && d.focusKeywords.length) {
            var kws = d.focusKeywords.join(', ');
            h += '<div style="margin-top:10px;"><strong>' + esc(t('keywords_lbl')) + '</strong> <code>' + esc(kws) + '</code> <button type="button" class="gseo-mbtn gseo-gi-ap" data-f="keywords" data-v="' + esc(kws) + '">' + esc(t('apply')) + '</button></div>';
          }
          if (d.recommendedSchema) {
            h += '<div style="margin-top:8px;"><strong>' + esc(t('schema_lbl')) + '</strong> <code>' + esc(d.recommendedSchema) + '</code> <button type="button" class="gseo-mbtn gseo-gi-ap" data-f="schema" data-v="' + esc(d.recommendedSchema) + '">' + esc(t('apply')) + '</button></div>';
          }
          optEl.innerHTML = h;
          optEl.querySelectorAll('.gseo-gi-ap').forEach(function(b){
            b.addEventListener('click', function(){
              var f = b.getAttribute('data-f');
              var v = b.getAttribute('data-v');
              applyOrSaveMeta(f, v, f === 'title' ? 'applied_title' : (f === 'desc' ? 'applied_meta' : 'saved_ok'));
            });
          });
        }

        // 2. FAQs
        var faqEl = document.getElementById('gseo-gi-faq-out');
        if (faqEl) {
          var faqs = d.faqs || [];
          var fh = faqs.map(function(q){
            return '<div style="margin-bottom:8px;padding:8px;background:#fff;border:1px solid #e2e8f0;border-radius:8px;"><strong>' + esc(q.q) + '</strong><div style="margin-top:4px;color:#475569;">' + esc(q.a) + '</div></div>';
          }).join('');
          if (faqs.length) {
            fh += '<button type="button" class="gseo-mbtn-primary" id="gseo-gi-add-faqs">' + esc(t('add_to_faq')) + '</button>';
          }
          faqEl.innerHTML = fh || '—';
          document.getElementById('gseo-gi-add-faqs')?.addEventListener('click', function(){
            applyOrSaveMeta('faqs', faqs, 'applied_faq');
          });
        }

        // 3. H2 Plan & Draft
        var drEl = document.getElementById('gseo-gi-draft-out');
        if (drEl) {
          var planHtml = '';
          if (d.h2Plan && d.h2Plan.length) {
            planHtml += '<ul>' + d.h2Plan.map(function(h2){ return '<li><code>&lt;h2&gt;</code> ' + esc(h2) + '</li>'; }).join('') + '</ul>';
          }
          var draftText = d.draftBody || (d.h2Plan || []).map(function(h2){ return '<h2>' + h2 + '</h2>\\n<p>...</p>'; }).join('\\n');
          planHtml += '<textarea id="gseo-gi-draft-area" rows="6" class="gseo-minput">' + esc(draftText) + '</textarea>';
          planHtml += '<div class="gseo-mactions"><button type="button" class="gseo-mbtn-primary" id="gseo-gi-inject-draft">' + esc(t('insert_editor')) + '</button></div>';
          drEl.innerHTML = planHtml;
          document.getElementById('gseo-gi-inject-draft')?.addEventListener('click', function(){
            var area = document.getElementById('gseo-gi-draft-area');
            if (!area) return;
            insertIntoEditor(area.value);
            if (cfg.post && cfg.post.id) applyOrSaveMeta('draft', area.value, 'injected_draft');
            else if (st) st.textContent = t('injected_draft');
          });
        }
      })
      .catch(function(){ if (st) st.textContent = t('net_err'); });
  });

  document.getElementById('gseo-gi-chat-send')?.addEventListener('click', function(){
    var qEl = document.getElementById('gseo-gi-chat-q');
    var out = document.getElementById('gseo-gi-chat-out');
    if (!qEl || !out || !qEl.value.trim()) return;
    out.textContent = t('working');
    var fd = new FormData();
    fd.append('action', 'genuis_geniis_action');
    fd.append('nonce', cfg.nonce || '');
    fd.append('geniis_action', 'chat');
    fd.append('post_id', String((cfg.post && cfg.post.id) || 0));
    fd.append('title', getPostTitle());
    fd.append('content', getPostContent().slice(0, 8000));
    fd.append('question', qEl.value.trim());
    fetch(cfg.ajaxUrl, { method: 'POST', body: fd })
      .then(function(r){ return r.json(); })
      .then(function(j){ out.textContent = (j.success && j.data) ? (j.data.chatAnswer || j.data.metaDescription || 'OK') : (j.data || 'Error'); })
      .catch(function(){ out.textContent = t('net_err'); });
  });

  document.getElementById('gseo-gi-save-url')?.addEventListener('click', function(){
    var st = document.getElementById('gseo-gi-modal-status');
    var u = document.getElementById('gseo-gi-ext-url')?.value || '';
    var fd = new FormData();
    fd.append('action', 'genuis_save_whatsads_config');
    fd.append('nonce', cfg.nonce || '');
    fd.append('geniis_url', u);
    fetch(cfg.ajaxUrl, { method: 'POST', body: fd })
      .then(function(r){ return r.json(); })
      .then(function(j){ if (st) st.textContent = j.success ? t('saved_ok') : (j.data || 'Error'); })
      .catch(function(){ if (st) st.textContent = t('net_err'); });
  });
})();`;
}

export function buildGutenbergJsAsset(): string {
  return `(function(wp){
  if (!wp || !wp.plugins || !wp.element) return;
  var PluginDocumentSettingPanel = (wp.editor && wp.editor.PluginDocumentSettingPanel) || (wp.editPost && wp.editPost.PluginDocumentSettingPanel);
  if (!PluginDocumentSettingPanel) return;
  var el = wp.element.createElement;
  var useState = wp.element.useState;
  var data = window.GenuisGutenbergMeta || {};
  var wp__ = (wp.i18n && wp.i18n.__) ? wp.i18n.__ : function(s) { return s; };
  function tr(text) {
    if (data.i18n && data.i18n[text]) return data.i18n[text];
    return wp__(text, 'genuis-seo');
  }

  function GenuisSidebar() {
    var _s = useState(data.title || ""), seoTitle = _s[0], setSeoTitle = _s[1];
    var _d = useState(data.desc || ""), seoDesc = _d[0], setSeoDesc = _d[1];
    var _k = useState(data.kws || ""), seoKws = _k[0], setSeoKws = _k[1];
    var _c = useState(data.canonical || ""), seoCanon = _c[0], setSeoCanon = _c[1];
    var _ni = useState(!!data.noindex), seoNoindex = _ni[0], setSeoNoindex = _ni[1];
    var _nf = useState(!!data.nofollow), seoNofollow = _nf[0], setSeoNofollow = _nf[1];
    var _st = useState(data.schemaType || "WebPage"), schemaType = _st[0], setSchemaType = _st[1];
    var _se = useState(data.schemaExtra && typeof data.schemaExtra === "object" ? data.schemaExtra : {}), schemaExtra = _se[0], setSchemaExtra = _se[1];
    var _ot = useState(data.ogTitle || ""), ogTitle = _ot[0], setOgTitle = _ot[1];
    var _od = useState(data.ogDesc || ""), ogDesc = _od[0], setOgDesc = _od[1];
    var _oi = useState(data.ogImage || ""), ogImage = _oi[0], setOgImage = _oi[1];
    var _pc = useState(parseInt(data.primaryCat || 0, 10) || 0), primaryCat = _pc[0], setPrimaryCat = _pc[1];
    var _fi = useState(Array.isArray(data.faqItems) && data.faqItems.length ? data.faqItems : (data.faqQ || data.faqA ? [{q:data.faqQ || "", a:data.faqA || ""}] : [{q:"", a:""}])), faqItems = _fi[0], setFaqItems = _fi[1];
    var _v = useState("google"), previewTab = _v[0], setPreviewTab = _v[1];
    var _l = useState([]), links = _l[0], setLinks = _l[1];
    var _ld = useState(false), loadingLinks = _ld[0], setLoadingLinks = _ld[1];

    var editorSel = wp.data && wp.data.select ? wp.data.select("core/editor") : null;
    var postTitle = editorSel ? (editorSel.getEditedPostAttribute("title") || "") : "";
    var primaryKw = (seoKws.split(",")[0] || "").trim().toLowerCase();
    var dispTitle = seoTitle || postTitle || tr("Sans titre");
    var dispDesc = seoDesc || tr("Ajoutez une méta-description pour inciter les utilisateurs à cliquer depuis les résultats Google.");
    var socialTitle = ogTitle || dispTitle;
    var socialDesc = ogDesc || dispDesc;

    var tLen = seoTitle.length;
    var dLen = seoDesc.length;
    var tColor = (tLen >= 30 && tLen <= 65) ? "#059669" : (tLen > 65 ? "#dc2626" : "#d97706");
    var dColor = (dLen >= 110 && dLen <= 165) ? "#059669" : (dLen > 165 ? "#dc2626" : "#d97706");

    var liveScore = 0;
    if (primaryKw) liveScore += 20;
    if (tLen >= 30 && tLen <= 65) liveScore += 25; else if (tLen > 0) liveScore += 12;
    if (dLen >= 110 && dLen <= 165) liveScore += 25; else if (dLen > 0) liveScore += 12;
    if (primaryKw && dispTitle.toLowerCase().indexOf(primaryKw) !== -1) liveScore += 15;
    if (primaryKw && seoDesc.toLowerCase().indexOf(primaryKw) !== -1) liveScore += 15;
    var scoreColor = liveScore >= 75 ? "#059669" : (liveScore >= 45 ? "#d97706" : "#dc2626");

    function syncField(inputName, metaKey, val, mode) {
      if (inputName) {
        var input = document.querySelector('[name="' + inputName + '"]');
        if (input) {
          if (mode === "bool") { input.checked = !!val; input.dispatchEvent(new Event("change", {bubbles:true})); }
          else { input.value = String(val); input.dispatchEvent(new Event(input.tagName === "SELECT" ? "change" : "input", {bubbles:true})); }
        }
      }
      if (wp.data && wp.data.dispatch) {
        var disp = wp.data.dispatch("core/editor");
        if (disp && disp.editPost) {
          var patch = {};
          if (mode === "bool") patch[metaKey] = val ? "1" : "0";
          else if (mode === "int") patch[metaKey] = parseInt(val, 10) || 0;
          else if (mode === "raw") patch[metaKey] = val;
          else patch[metaKey] = String(val);
          disp.editPost({ meta: patch });
        }
      }
    }

    function updateExtraField(k, v) {
      var next = Object.assign({}, schemaExtra);
      next[k] = String(v);
      setSchemaExtra(next);
      syncField("genuis_seo_schema_extra[" + k + "]", "_genuis_seo_schema_extra", next, "raw");
    }

    function syncFaqList(nextList) {
      setFaqItems(nextList);
      var clean = nextList.filter(function(it){ return it && it.q && it.a; }).map(function(it){ return {q:String(it.q), a:String(it.a)}; });
      if (wp.data && wp.data.dispatch) {
        var disp = wp.data.dispatch("core/editor");
        if (disp && disp.editPost) {
          disp.editPost({ meta: {
            _genuis_seo_faq_items: clean,
            _genuis_seo_faq_q: clean.length ? clean[0].q : "",
            _genuis_seo_faq_a: clean.length ? clean[0].a : ""
          }});
        }
      }
    }

    var schemaExtraMap = {
      Event: [["event_start",tr("Début (YYYY-MM-DDTHH:MM)")],["event_end",tr("Fin (YYYY-MM-DDTHH:MM)")],["event_location",tr("Lieu")],["event_price",tr("Prix")],["event_currency",tr("Devise (EUR)")]],
      VideoObject: [["video_url",tr("URL vidéo MP4")],["video_embed_url",tr("URL Embed")],["video_duration",tr("Durée ISO (PT3M20S)")],["video_upload",tr("Date (YYYY-MM-DD)")]],
      HowTo: [["howto_time",tr("Temps estimé (PT20M)")],["howto_steps",tr("Étapes (1/ligne)"),"textarea"]],
      Course: [["course_provider",tr("Organisme / Provider")]],
      SoftwareApplication: [["app_category",tr("Catégorie app")],["app_os",tr("OS (Web, iOS...)")],["app_price",tr("Prix EUR")]],
      Service: [["service_type",tr("Type de service")],["service_area",tr("Zone desservie")],["service_price",tr("Tarif")],["service_currency",tr("Devise (EUR)")]],
      Product: [["product_brand",tr("Marque")],["product_sku","SKU"],["product_price",tr("Prix")],["product_currency",tr("Devise")],["product_rating",tr("Note (4.8)")],["product_review_count",tr("Nb avis")]],
      LocalBusiness: [["lb_phone",tr("Téléphone")],["lb_address",tr("Adresse complète")],["lb_price_range",tr("Gamme prix (€€)")]],
      Person: [["person_job",tr("Intitulé de poste")]]
    };

    function loadLinks() {
      if (typeof ajaxurl === "undefined") return;
      setLoadingLinks(true);
      var fd = new FormData();
      fd.append("action", "genuis_get_post_links");
      fd.append("nonce", data.nonce || "");
      fd.append("post_id", String(data.postId || 0));
      fetch(ajaxurl, {method:"POST", body:fd}).then(function(r){return r.json();}).then(function(res){
        setLoadingLinks(false);
        if(res.success && res.data && res.data.links) setLinks(res.data.links);
      }).catch(function(err){ if (window.console && console.debug) console.debug('[Genuis SEO]', err); setLoadingLinks(false); });
    }

    return el(PluginDocumentSettingPanel, {
      name: "genuis-seo-panel",
      title: "Genuis SEO Pro+ (" + liveScore + "/100)",
      icon: "search"
    }, [
      el("div", {style:{display:"flex",gap:"6px",marginBottom:"10px"}}, [
        el("button", {
          type:"button",
          onClick:function(){
            if (!window.gseoOpenModal) return;
            var ed = (window.wp && wp.data && wp.data.select) ? wp.data.select("core/editor") : null;
            var ctx = {
              postId: ed && ed.getCurrentPostId ? Number(ed.getCurrentPostId()) || Number(data.postId || 0) : Number(data.postId || 0),
              postType: ed && ed.getCurrentPostType ? (ed.getCurrentPostType() || "post") : "post",
              title: ed && ed.getEditedPostAttribute ? (ed.getEditedPostAttribute("title") || "") : "",
              sourceUrl: ed && ed.getPermalink ? (ed.getPermalink() || "") : "",
              excerpt: ed && ed.getEditedPostAttribute ? (ed.getEditedPostAttribute("excerpt") || "") : ""
            };
            window.gseoOpenModal("whatsads", ctx);
          },
          style:{flex:1,padding:"6px 8px",fontSize:"11px",fontWeight:"700",borderRadius:"6px",border:"1px solid #0d9488",background:"#f0fdfa",color:"#0f766e",cursor:"pointer"}
        }, "WhatsAds"),
        el("button", {
          type:"button",
          onClick:function(){
            if (!window.gseoOpenModal) return;
            var ed = (window.wp && wp.data && wp.data.select) ? wp.data.select("core/editor") : null;
            var ctx = {
              postId: ed && ed.getCurrentPostId ? Number(ed.getCurrentPostId()) || Number(data.postId || 0) : Number(data.postId || 0),
              postType: ed && ed.getCurrentPostType ? (ed.getCurrentPostType() || "post") : "post",
              title: ed && ed.getEditedPostAttribute ? (ed.getEditedPostAttribute("title") || "") : "",
              sourceUrl: ed && ed.getPermalink ? (ed.getPermalink() || "") : "",
              excerpt: ed && ed.getEditedPostAttribute ? (ed.getEditedPostAttribute("excerpt") || "") : "",
              seoScore: liveScore,
              focusKeyword: seoKws || "",
              targetTab: "chat"
            };
            window.gseoOpenModal("geniis", ctx);
          },
          style:{flex:1,padding:"6px 8px",fontSize:"11px",fontWeight:"700",borderRadius:"6px",border:"1px solid #312e81",background:"#eef2ff",color:"#312e81",cursor:"pointer"}
        }, "Geniis IA")
      ]),

      el("div", {style:{display:"flex",alignItems:"center",justifyContent:"space-between",marginBottom:"10px",padding:"6px 8px",borderRadius:"6px",background:"#f8fafc",border:"1px solid #e2e8f0"}}, [
        el("span", {style:{fontSize:"11px",fontWeight:"600",color:"#334155"}}, tr("Score aperçu rapide")),
        el("strong", {style:{fontSize:"12px",color:scoreColor}}, liveScore + " / 100")
      ]),
      el("div", {style:{display:"flex",gap:"6px",marginBottom:"12px"}}, [
        el("button", {
          type:"button",
          onClick:function(){setPreviewTab("google");},
          style:{padding:"4px 8px",fontSize:"11px",borderRadius:"4px",border:"1px solid " + (previewTab==="google"?"#0d9488":"#cbd5e1"),background:previewTab==="google"?"#0d9488":"#fff",color:previewTab==="google"?"#fff":"#334155"}
        }, tr("Aperçu Google")),
        el("button", {
          type:"button",
          onClick:function(){setPreviewTab("social");},
          style:{padding:"4px 8px",fontSize:"11px",borderRadius:"4px",border:"1px solid " + (previewTab==="social"?"#0d9488":"#cbd5e1"),background:previewTab==="social"?"#0d9488":"#fff",color:previewTab==="social"?"#fff":"#334155"}
        }, tr("Aperçu Réseaux"))
      ]),

      previewTab==="google" ? el("div", {style:{padding:"10px",background:"#f8fafc",border:"1px solid #e2e8f0",borderRadius:"8px",marginBottom:"12px",fontFamily:"arial,sans-serif"}}, [
        el("div", {style:{fontSize:"11px",color:"#202124"}}, (data.siteUrl || "") + " › " + (data.permalink ? data.permalink.replace(data.siteUrl || "", "") : "")),
        el("div", {style:{fontSize:"15px",color:"#1a0dab",fontWeight:"500",lineHeight:"1.3",marginTop:"2px"}}, dispTitle),
        el("div", {style:{fontSize:"12px",color:"#4d5156",lineHeight:"1.4",marginTop:"4px"}}, dispDesc)
      ]) : el("div", {style:{padding:"10px",background:"#0f172a",color:"#fff",borderRadius:"8px",marginBottom:"12px"}}, [
        ogImage ? el("img", {src:ogImage, alt:"", style:{width:"100%",maxHeight:"110px",objectFit:"cover",borderRadius:"4px",marginBottom:"6px"}}) : null,
        el("div", {style:{fontSize:"10px",color:"#94a3b8",textTransform:"uppercase"}}, data.siteName || ""),
        el("div", {style:{fontSize:"13px",fontWeight:"700",marginTop:"2px"}}, socialTitle),
        el("div", {style:{fontSize:"11px",color:"#cbd5e1",marginTop:"2px"}}, socialDesc)
      ]),

      el("div", {style:{marginBottom:"10px"}}, [
        el("label", {style:{fontSize:"11px",fontWeight:"700",color:"#475569"}}, tr("Titre SEO") + " (" + tLen + "/65)"),
        el("input", {
          id:"genuis-gb-seo-title",
          type:"text",
          value:seoTitle,
          onChange:function(e){ setSeoTitle(e.target.value); syncField("genuis_seo_title", "_genuis_seo_title", e.target.value, "str"); },
          style:{width:"100%",padding:"6px",fontSize:"12px",borderRadius:"6px",border:"1px solid " + tColor,marginTop:"3px"}
        })
      ]),

      el("div", {style:{marginBottom:"10px"}}, [
        el("label", {style:{fontSize:"11px",fontWeight:"700",color:"#475569"}}, tr("Meta Description") + " (" + dLen + "/165)"),
        el("textarea", {
          id:"genuis-gb-seo-desc",
          rows:3,
          value:seoDesc,
          onChange:function(e){ setSeoDesc(e.target.value); syncField("genuis_seo_desc", "_genuis_seo_desc", e.target.value, "str"); },
          style:{width:"100%",padding:"6px",fontSize:"12px",borderRadius:"6px",border:"1px solid " + dColor,marginTop:"3px"}
        })
      ]),

      el("div", {style:{marginBottom:"10px"}}, [
        el("label", {style:{fontSize:"11px",fontWeight:"700",color:"#475569"}}, tr("Mots-clés cibles (virgules)")),
        el("input", {
          type:"text",
          value:seoKws,
          onChange:function(e){ setSeoKws(e.target.value); syncField("genuis_seo_focus_keywords", "_genuis_seo_focus_keywords", e.target.value, "str"); },
          placeholder:tr("ex: seo local, agence web"),
          style:{width:"100%",padding:"6px",fontSize:"12px",borderRadius:"6px",border:"1px solid #cbd5e1",marginTop:"3px"}
        })
      ]),

      el("div", {style:{marginBottom:"10px"}}, [
        el("label", {style:{fontSize:"11px",fontWeight:"700",color:"#475569"}}, tr("Type Schema JSON-LD")),
        el("select", {
          value:schemaType,
          onChange:function(e){ setSchemaType(e.target.value); syncField("genuis_seo_schema_type", "_genuis_seo_schema_type", e.target.value, "str"); },
          style:{width:"100%",padding:"6px",fontSize:"12px",borderRadius:"6px",border:"1px solid #cbd5e1",marginTop:"3px"}
        }, (data.schemaTypes || ["Article","WebPage"]).map(function(st){
          return el("option", {key:st, value:st}, st);
        }))
      ]),

      schemaExtraMap[schemaType] ? el("div", {style:{marginBottom:"10px",padding:"8px",background:"#f8fafc",border:"1px solid #e2e8f0",borderRadius:"6px"}}, [
        el("div", {style:{fontSize:"11px",fontWeight:"700",color:"#0f172a",marginBottom:"6px"}}, tr("Propriétés Schema") + " " + schemaType)
      ].concat(schemaExtraMap[schemaType].map(function(def){
        var k = def[0], ph = def[1], isArea = def[2] === "textarea";
        return el(isArea ? "textarea" : "input", {
          key: k,
          type: isArea ? undefined : "text",
          rows: isArea ? 2 : undefined,
          value: (schemaExtra && schemaExtra[k]) ? String(schemaExtra[k]) : "",
          placeholder: ph,
          onChange: function(e){ updateExtraField(k, e.target.value); },
          style:{width:"100%",padding:"5px 6px",fontSize:"11px",borderRadius:"6px",border:"1px solid #cbd5e1",marginBottom:"5px"}
        });
      }))) : null,

      (data.categories && data.categories.length > 1) ? el("div", {style:{marginBottom:"10px"}}, [
        el("label", {style:{fontSize:"11px",fontWeight:"700",color:"#475569"}}, tr("Catégorie principale")),
        el("select", {
          value:String(primaryCat),
          onChange:function(e){ var v = parseInt(e.target.value,10)||0; setPrimaryCat(v); syncField("genuis_seo_primary_cat", "_genuis_seo_primary_cat", v, "int"); },
          style:{width:"100%",padding:"6px",fontSize:"12px",borderRadius:"6px",border:"1px solid #cbd5e1",marginTop:"3px"}
        }, [el("option", {key:"0", value:"0"}, tr("— Par défaut —"))].concat(data.categories.map(function(cat){
          return el("option", {key:String(cat.id), value:String(cat.id)}, cat.name);
        })))
      ]) : null,

      el("div", {style:{marginBottom:"10px"}}, [
        el("label", {style:{fontSize:"11px",fontWeight:"700",color:"#475569"}}, tr("URL Canonique personnalisée")),
        el("input", {
          type:"text",
          value:seoCanon,
          onChange:function(e){ setSeoCanon(e.target.value); syncField("genuis_seo_canonical", "_genuis_seo_canonical", e.target.value, "str"); },
          placeholder:"/slug/ | https://...",
          style:{width:"100%",padding:"6px",fontSize:"12px",borderRadius:"6px",border:"1px solid #cbd5e1",marginTop:"3px"}
        })
      ]),

      el("div", {style:{display:"flex",gap:"12px",marginBottom:"12px",fontSize:"11px"}}, [
        el("label", {style:{display:"flex",alignItems:"center",gap:"4px",cursor:"pointer"}}, [
          el("input", {
            type:"checkbox",
            checked:seoNoindex,
            onChange:function(e){ setSeoNoindex(e.target.checked); syncField("genuis_seo_noindex", "_genuis_seo_noindex", e.target.checked, "bool"); }
          }),
          "Noindex"
        ]),
        el("label", {style:{display:"flex",alignItems:"center",gap:"4px",cursor:"pointer"}}, [
          el("input", {
            type:"checkbox",
            checked:seoNofollow,
            onChange:function(e){ setSeoNofollow(e.target.checked); syncField("genuis_seo_nofollow", "_genuis_seo_nofollow", e.target.checked, "bool"); }
          }),
          "Nofollow"
        ])
      ]),

      el("div", {style:{borderTop:"1px solid #e2e8f0",paddingTop:"10px",marginBottom:"10px"}}, [
        el("div", {style:{fontSize:"11px",fontWeight:"700",color:"#0f172a",marginBottom:"6px"}}, tr("OpenGraph / X (surcharges)")),
        el("input", {
          type:"text",
          value:ogTitle,
          onChange:function(e){ setOgTitle(e.target.value); syncField("genuis_seo_og_title", "_genuis_seo_og_title", e.target.value, "str"); },
          placeholder:tr("Titre OpenGraph / X"),
          style:{width:"100%",padding:"5px 6px",fontSize:"11px",borderRadius:"6px",border:"1px solid #cbd5e1",marginBottom:"6px"}
        }),
        el("textarea", {
          rows:2,
          value:ogDesc,
          onChange:function(e){ setOgDesc(e.target.value); syncField("genuis_seo_og_desc", "_genuis_seo_og_desc", e.target.value, "str"); },
          placeholder:tr("Description OpenGraph / X"),
          style:{width:"100%",padding:"5px 6px",fontSize:"11px",borderRadius:"6px",border:"1px solid #cbd5e1",marginBottom:"6px"}
        }),
        el("input", {
          type:"text",
          value:ogImage,
          onChange:function(e){ setOgImage(e.target.value); syncField("genuis_seo_og_image", "_genuis_seo_og_image", e.target.value, "str"); },
          placeholder:tr("Image OpenGraph"),
          style:{width:"100%",padding:"5px 6px",fontSize:"11px",borderRadius:"6px",border:"1px solid #cbd5e1"}
        })
      ]),

      el("div", {style:{borderTop:"1px solid #e2e8f0",marginBottom:"10px",background:schemaType==="FAQPage"?"#f0fdfa":"transparent",padding:schemaType==="FAQPage"?"8px":"10px 0 0",borderRadius:schemaType==="FAQPage"?"6px":"0"}}, [
        el("div", {style:{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:"6px"}}, [
          el("span", {style:{fontSize:"11px",fontWeight:"700",color:"#0f172a"}}, schemaType==="FAQPage" ? tr("FAQ Schema multi-questions (actif)") : tr("FAQ Schema (multi-questions)")),
          el("button", {
            type:"button",
            onClick:function(){ syncFaqList(faqItems.concat([{q:"", a:""}])); },
            style:{fontSize:"10px",padding:"2px 6px",borderRadius:"4px",border:"1px solid #0d9488",background:"#fff",color:"#0f766e",cursor:"pointer"}
          }, tr("+ Question"))
        ])
      ].concat(faqItems.map(function(item, idx){
        return el("div", {key:"faq-" + idx, style:{padding:"6px",marginBottom:"6px",background:"#fff",border:"1px solid #e2e8f0",borderRadius:"6px"}}, [
          el("input", {
            type:"text",
            value:item.q||"",
            onChange:function(e){ var nl = faqItems.slice(); nl[idx] = {q:e.target.value, a:item.a||""}; syncFaqList(nl); },
            placeholder:tr("Question") + " " + (idx + 1),
            style:{width:"100%",padding:"5px 6px",fontSize:"11px",borderRadius:"6px",border:"1px solid #cbd5e1",marginBottom:"4px"}
          }),
          el("textarea", {
            rows:2,
            value:item.a||"",
            onChange:function(e){ var nl = faqItems.slice(); nl[idx] = {q:item.q||"", a:e.target.value}; syncFaqList(nl); },
            placeholder:tr("Réponse concise"),
            style:{width:"100%",padding:"5px 6px",fontSize:"11px",borderRadius:"6px",border:"1px solid #cbd5e1",marginBottom:"4px"}
          }),
          faqItems.length > 1 ? el("button", {
            type:"button",
            onClick:function(){ var nl = faqItems.slice(); nl.splice(idx, 1); syncFaqList(nl); },
            style:{fontSize:"10px",padding:"2px 6px",borderRadius:"4px",border:"1px solid #fecaca",background:"#fef2f2",color:"#dc2626",cursor:"pointer"}
          }, tr("Retirer")) : null
        ]);
      }))),

      el("div", {style:{borderTop:"1px solid #e2e8f0",paddingTop:"10px",marginBottom:"12px"}}, [
        el("div", {style:{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:"6px"}}, [
          el("strong", {style:{fontSize:"11px",color:"#0f766e"}}, tr("Maillage interne intelligent")),
          el("button", {
            type:"button",
            onClick:loadLinks,
            style:{fontSize:"11px",padding:"2px 6px",borderRadius:"4px",border:"1px solid #cbd5e1",background:"#fff",cursor:"pointer"}
          }, loadingLinks ? "..." : tr("Suggérer"))
        ]),
        links.length > 0 ? el("div", {style:{fontSize:"11px",display:"flex",flexDirection:"column",gap:"4px"}}, links.map(function(l){
          return el("div", {style:{padding:"4px 6px",background:"#f1f5f9",borderRadius:"4px",display:"flex",justifyContent:"space-between",alignItems:"center"}}, [
            el("span", {style:{maxWidth:"160px",overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}, l.title),
            el("a", {href:l.url, target:"_blank", rel:"noopener", style:{color:"#0d9488",textDecoration:"none"}}, tr("Lien ↗"))
          ]);
        })) : (loadingLinks ? el("div", {style:{fontSize:"11px",color:"#64748b"}}, tr("Calcul des liens contextuels...")) : null)
      ])
    ]);
  }

  wp.plugins.registerPlugin("genuis-seo-gutenberg", { render: GenuisSidebar });
})(window.wp);`;
}

export function buildCookieBannerJsAsset(): string {
  return `(function(){
  var key = 'genuis_cookie_consent';
  var idKey = 'genuis_cookie_consent_id';
  var ajaxCfg = window.GenuisConsentCfg || null;
  var el = document.getElementById('gseo-cookie-banner');
  var reopen = document.getElementById('gseo-cb-reopen');
  var prefsBox = document.getElementById('gseo-cb-prefs');
  if (!el) return;
  function logDebug(err) {
    if (window.console && console.debug) console.debug('[Genuis SEO Cookie]', err);
  }
  function getConsentId() {
    try {
      var existingId = localStorage.getItem(idKey);
      if (existingId) return existingId;
      var gen = 'gc_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 10);
      localStorage.setItem(idKey, gen);
      return gen;
    } catch(e) { logDebug(e); return 'gc_anon'; }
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
    } catch(e) { logDebug(e); }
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
        if (src) { ifr.setAttribute('src', src); ifr.removeAttribute('data-gseo-src'); }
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
    } catch(e) { logDebug(e); return null; }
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
        }).catch(logDebug);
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
        fetch(ajaxCfg.ajaxUrl, { method: 'POST', credentials: 'same-origin', body: fd, keepalive: true }).catch(logDebug);
      }
    } catch(e) { logDebug(e); }
  }
  function saveChoice(status, analytics, marketing) {
    var prefs = { status: status, analytics: !!analytics, marketing: !!marketing, updatedAt: new Date().toISOString() };
    try { localStorage.setItem(key, JSON.stringify(prefs)); } catch(e) { logDebug(e); }
    try {
      var sec = window.location.protocol === 'https:' ? ';Secure' : '';
      document.cookie = 'gseo_consent=' + encodeURIComponent(status) + ';path=/;max-age=15552000;SameSite=Lax' + sec;
    } catch(e) { logDebug(e); }
    el.style.display = 'none';
    if (reopen) reopen.style.display = 'inline-block';
    updateGoogleConsentMode(prefs);
    enforceRevocation(prefs);
    activateAllowedScripts(prefs);
    logConsentProof(prefs);
    try { window.dispatchEvent(new CustomEvent('genuis:consent', { detail: prefs })); } catch(e) { logDebug(e); }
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
  if (reopen) reopen.addEventListener('click', openPrefsModal);
  document.addEventListener('click', function(ev){
    var trig = ev.target && ev.target.closest ? ev.target.closest('.gseo-open-cookie-settings, a[href="#gseo-cookies"]') : null;
    if (trig) { ev.preventDefault(); openPrefsModal(); return; }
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
    var status = (a && m) ? 'accepted' : ((!a && !m) ? 'declined' : 'custom');
    saveChoice(status, a, m);
  });
})();`;
}

