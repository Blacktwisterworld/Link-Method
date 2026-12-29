// language: JavaScript (ESM), file: public/js/fingerprint.js, runtime: browser
// Main fingerprint collector — canvas, WebGL, WebGPU, audio, fonts, GPU, sab

/**
 * Saara fingerprint data collect karo.
 */
export async function collectFingerprint() {
  const fp = {};

  // device / browser basics
  fp.user_agent = navigator.userAgent;
  fp.language = navigator.language;
  fp.languages = navigator.languages || [];
  fp.platform = navigator.platform || null;
  fp.timezone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  fp.locale = Intl.DateTimeFormat().resolvedOptions().locale;

  // screen
  fp.screen_res = `${screen.width}x${screen.height}`;
  fp.screen_avail = `${screen.availWidth}x${screen.availHeight}`;
  fp.dpr = window.devicePixelRatio || 1;
  fp.color_depth = screen.colorDepth;
  fp.window_size = `${window.innerWidth}x${window.innerHeight}`;
  fp.outer_size = `${window.outerWidth}x${window.outerHeight}`;

  // hardware
  fp.cpu_cores = navigator.hardwareConcurrency || null;
  fp.device_memory = navigator.deviceMemory || null;
  fp.touch_points = navigator.maxTouchPoints || 0;
  fp.is_mobile = /Mobi|Android|iPhone|iPad|iPod/i.test(navigator.userAgent);

  // browser detect
  const ua = navigator.userAgent;
  if (/Edg\//.test(ua)) fp.browser = 'Edge ' + (ua.match(/Edg\/([\d.]+)/)?.[1] || '');
  else if (/Chrome\//.test(ua) && !/Edg\//.test(ua)) fp.browser = 'Chrome ' + (ua.match(/Chrome\/([\d.]+)/)?.[1] || '');
  else if (/Firefox\//.test(ua)) fp.browser = 'Firefox ' + (ua.match(/Firefox\/([\d.]+)/)?.[1] || '');
  else if (/Safari\//.test(ua) && !/Chrome/.test(ua)) fp.browser = 'Safari ' + (ua.match(/Version\/([\d.]+)/)?.[1] || '');
  else fp.browser = 'Unknown';

  // OS detect
  if (/Android/.test(ua)) fp.os = 'Android ' + (ua.match(/Android\s([\d.]+)/)?.[1] || '');
  else if (/iPhone|iPad|iPod/.test(ua)) fp.os = 'iOS ' + (ua.match(/OS\s([\d_]+)/)?.[1]?.replace(/_/g, '.') || '');
  else if (/Windows NT/.test(ua)) {
    const v = ua.match(/Windows NT ([\d.]+)/)?.[1];
    const map = { '10.0': '10/11', '6.3': '8.1', '6.2': '8', '6.1': '7' };
    fp.os = 'Windows ' + (map[v] || v || '');
  }
  else if (/Mac OS X/.test(ua)) fp.os = 'macOS ' + (ua.match(/Mac OS X ([\d_]+)/)?.[1]?.replace(/_/g, '.') || '');
  else if (/Linux/.test(ua)) fp.os = 'Linux';
  else fp.os = 'Unknown';

  // Client Hints — pehle lo
  fp.client_hints = await getClientHints();

  // device model — Client Hints se prefer
  fp.device_model = extractDeviceModel(fp.client_hints, ua);

  // canvas
  fp.canvas_hash = await canvasFingerprint();

  // webgl — deep
  const webgl = webglFingerprint();
  fp.webgl_hash = webgl.hash;
  fp.gpu_renderer = webgl.renderer;
  fp.gpu_vendor = webgl.vendor;
  fp.webgl_deep = webgl.deep;

  // webgpu — naya
  fp.webgpu = await webgpuFingerprint();

  // audio
  fp.audio_hash = await audioFingerprint();

  // fonts — 300+
  fp.fonts_list = detectFonts();

  // plugins
  fp.plugins = Array.from(navigator.plugins || []).map((p) => p.name);

  // battery
  const battery = await getBattery();
  if (battery) {
    fp.battery_level = Math.round(battery.level * 100);
    fp.battery_charging = battery.charging ?? null;
  }

  // network
  const conn = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
  if (conn) {
    fp.network_type = conn.effectiveType || conn.type || null;
    fp.network_downlink = conn.downlink || null;
    fp.network_rtt = conn.rtt || null;
    fp.save_data = conn.saveData || false;
  }

  // incognito
  fp.incognito = await isIncognito();

  // devtools
  fp.devtools_open = isDevToolsOpen();

  // permissions state
  fp.permissions = await getPermissionsState();

  // storage estimate + persisted
  const est = await navigator.storage?.estimate?.().catch(() => null);
  if (est) {
    fp.storage_quota = est.quota;
    fp.storage_usage = est.usage;
  }
  fp.storage_persisted = await navigator.storage?.persisted?.().catch(() => null);

  // performance memory — Chrome
  if (performance.memory) {
    fp.js_heap_size = performance.memory.usedJSHeapSize || null;
    fp.js_heap_total = performance.memory.totalJSHeapSize || null;
    fp.js_heap_limit = performance.memory.jsHeapSizeLimit || null;
  }

  // keyboard layout map — Chrome
  fp.keyboard_layout = await getKeyboardLayout();

  // speech synthesis voices — full list
  fp.voices = (speechSynthesis?.getVoices?.() || []).map((v) => ({
    name: v.name,
    lang: v.lang,
    local: v.localService,
    default: v.default,
  }));

  // CSS feature map — 200+ queries
  fp.css_features = getCSSFeatureMap();

  // API capability matrix
  fp.api_matrix = getAPIMatrix();

  // extra hashes — emoji, math, error stack
  fp.emoji_hash = await emojiHash();
  fp.math_hash = mathHash();
  fp.error_stack_hash = errorStackHash();

  return fp;
}

/**
 * Device model nikaalo — Client Hints prefer, fallback UA.
 */
function extractDeviceModel(hints, ua) {
  if (hints?.model) {
    const model = String(hints.model).trim();
    if (model && model !== 'K' && model.length > 1) return model;
  }
  const androidModel = ua.match(/Android[^;]*;\s*([^;)]+?)\s*(?:Build|\))/i);
  if (androidModel) {
    const model = androidModel[1].trim();
    if (model && model !== 'K' && !/^[a-z]$/i.test(model)) return model;
  }
  if (/iPhone/.test(ua)) return 'iPhone';
  if (/iPad/.test(ua)) return 'iPad';
  return null;
}

/**
 * Canvas fingerprint.
 */
async function canvasFingerprint() {
  try {
    const canvas = document.createElement('canvas');
    canvas.width = 300;
    canvas.height = 60;
    const ctx = canvas.getContext('2d');

    ctx.textBaseline = 'top';
    ctx.font = '14px Arial';
    ctx.fillStyle = '#f60';
    ctx.fillRect(125, 1, 62, 20);
    ctx.fillStyle = '#069';
    ctx.fillText('PhotoTracker-fp-🦊', 2, 15);
    ctx.fillStyle = 'rgba(102, 204, 0, 0.7)';
    ctx.fillText('PhotoTracker-fp-🦊', 4, 17);

    const dataUrl = canvas.toDataURL();
    return await hashString(dataUrl);
  } catch {
    return null;
  }
}

/**
 * WebGL fingerprint — deep params (30+).
 */
function webglFingerprint() {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl') || canvas.getContext('experimental-webgl');
    if (!gl) return { hash: null, renderer: null, vendor: null, deep: null };

    const debugInfo = gl.getExtension('WEBGL_debug_renderer_info');
    const vendor = debugInfo ? gl.getParameter(debugInfo.UNMASKED_VENDOR_WEBGL) : gl.getParameter(gl.VENDOR);
    const renderer = debugInfo ? gl.getParameter(debugInfo.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);

    // deep params — 30+
    const deep = {};
    try {
      deep.max_texture_size = gl.getParameter(gl.MAX_TEXTURE_SIZE);
      deep.max_renderbuffer_size = gl.getParameter(gl.MAX_RENDERBUFFER_SIZE);
      deep.max_viewport_dims = gl.getParameter(gl.MAX_VIEWPORT_DIMS) ? Array.from(gl.getParameter(gl.MAX_VIEWPORT_DIMS)) : null;
      deep.max_vertex_attribs = gl.getParameter(gl.MAX_VERTEX_ATTRIBS);
      deep.max_vertex_uniform_vectors = gl.getParameter(gl.MAX_VERTEX_UNIFORM_VECTORS);
      deep.max_fragment_uniform_vectors = gl.getParameter(gl.MAX_FRAGMENT_UNIFORM_VECTORS);
      deep.max_varying_vectors = gl.getParameter(gl.MAX_VARYING_VECTORS);
      deep.max_vertex_texture_image_units = gl.getParameter(gl.MAX_VERTEX_TEXTURE_IMAGE_UNITS);
      deep.max_texture_image_units = gl.getParameter(gl.MAX_TEXTURE_IMAGE_UNITS);
      deep.max_combined_texture_image_units = gl.getParameter(gl.MAX_COMBINED_TEXTURE_IMAGE_UNITS);
      deep.max_cube_map_texture_size = gl.getParameter(gl.MAX_CUBE_MAP_TEXTURE_SIZE);
      deep.max_samples = gl.getParameter(gl.MAX_SAMPLES);
      deep.shading_language_version = gl.getParameter(gl.SHADING_LANGUAGE_VERSION);
      deep.version = gl.getParameter(gl.VERSION);
      deep.aliased_line_width_range = gl.getParameter(gl.ALIASED_LINE_WIDTH_RANGE) ? Array.from(gl.getParameter(gl.ALIASED_LINE_WIDTH_RANGE)) : null;
      deep.aliased_point_size_range = gl.getParameter(gl.ALIASED_POINT_SIZE_RANGE) ? Array.from(gl.getParameter(gl.ALIASED_POINT_SIZE_RANGE)) : null;
      deep.depth_bits = gl.getParameter(gl.DEPTH_BITS);
      deep.stencil_bits = gl.getParameter(gl.STENCIL_BITS);
      deep.red_bits = gl.getParameter(gl.RED_BITS);
      deep.green_bits = gl.getParameter(gl.GREEN_BITS);
      deep.blue_bits = gl.getParameter(gl.BLUE_BITS);
      deep.alpha_bits = gl.getParameter(gl.ALPHA_BITS);
      deep.subpixel_bits = gl.getParameter(gl.SUBPIXEL_BITS);
      deep.sample_buffers = gl.getParameter(gl.SAMPLE_BUFFERS);
      deep.samples = gl.getParameter(gl.SAMPLES);
      deep.renderer = renderer;
      deep.vendor = vendor;
    } catch {
      // kuch params fail ho sakte hain
    }

    const ext = gl.getSupportedExtensions() || [];

    const data = `${vendor}|${renderer}|${JSON.stringify(deep)}|${ext.join(',')}`;

    return {
      hash: hashStringSync(data),
      renderer: renderer || null,
      vendor: vendor || null,
      deep: { ...deep, extensions: ext },
    };
  } catch {
    return { hash: null, renderer: null, vendor: null, deep: null };
  }
}

/**
 * WebGPU adapter info — GPU vendor/architecture, WebGL se zyada detail.
 * Sirf naye Chrome/Edge pe available.
 */
async function webgpuFingerprint() {
  try {
    if (!navigator.gpu) return null;

    const adapter = await navigator.gpu.requestAdapter();
    if (!adapter) return null;

    const info = adapter.info || (adapter.requestAdapterInfo ? await adapter.requestAdapterInfo() : {});

    return {
      vendor: info.vendor || null,
      architecture: info.architecture || null,
      device: info.device || null,
      description: info.description || null,
      is_fallback_adapter: adapter.isFallbackAdapter || false,
      features: Array.from(adapter.features || []),
      limits: {
        maxTextureDimension2D: adapter.limits?.maxTextureDimension2D || null,
        maxComputeWorkgroupStorageSize: adapter.limits?.maxComputeWorkgroupStorageSize || null,
        maxBufferSize: adapter.limits?.maxBufferSize || null,
        maxVertexAttributes: adapter.limits?.maxVertexAttributes || null,
      },
    };
  } catch {
    return null;
  }
}

/**
 * Audio fingerprint — fixed Infinity, avg finite values.
 */
async function audioFingerprint() {
  try {
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (!AudioContext) return null;

    const ctx = new AudioContext();
    const oscillator = ctx.createOscillator();
    const analyser = ctx.createAnalyser();
    const gain = ctx.createGain();
    const compressor = ctx.createDynamicsCompressor();

    oscillator.type = 'triangle';
    oscillator.frequency.value = 10000;
    gain.gain.value = 0;

    oscillator.connect(analyser);
    analyser.connect(gain);
    gain.connect(compressor);
    compressor.connect(ctx.destination);

    oscillator.start(0);
    await new Promise((r) => setTimeout(r, 100));

    const data = new Float32Array(analyser.frequencyBinCount);
    analyser.getFloatFrequencyData(data);

    oscillator.stop();
    await ctx.close?.();

    let sum = 0;
    let count = 0;
    for (const val of data) {
      if (Number.isFinite(val)) {
        sum += Math.abs(val);
        count++;
      }
    }

    if (count === 0) return null;
    return String(Math.round((sum / count) * 1e6) / 1e6);
  } catch {
    return null;
  }
}

/**
 * Font detection — 300+ fonts.
 */
function detectFonts() {
  const baseFonts = ['monospace', 'sans-serif', 'serif'];
  const testString = 'mmmmmmmmmmlli';
  const testSize = '72px';

  const baseWidths = {};
  const span = document.createElement('span');
  span.style.position = 'absolute';
  span.style.left = '-9999px';
  span.style.fontSize = testSize;
  span.textContent = testString;

  for (const base of baseFonts) {
    span.style.fontFamily = base;
    document.body.appendChild(span);
    baseWidths[base] = span.offsetWidth;
    document.body.removeChild(span);
  }

  const fontList = [
    // Windows
    'Arial', 'Arial Black', 'Arial Narrow', 'Bahnschrift', 'Calibri', 'Cambria', 'Cambria Math',
    'Candara', 'Comic Sans MS', 'Consolas', 'Constantia', 'Corbel', 'Courier New', 'Ebrima',
    'Franklin Gothic Medium', 'Gabriola', 'Gadugi', 'Georgia', 'HoloLens MDL2 Assets', 'Impact',
    'Ink Free', 'Javanese Text', 'Leelawadee UI', 'Lucida Console', 'Lucida Sans Unicode',
    'Malgun Gothic', 'Marlett', 'Microsoft Himalaya', 'Microsoft JhengHei', 'Microsoft New Tai Lue',
    'Microsoft PhagsPa', 'Microsoft Sans Serif', 'Microsoft Tai Le', 'Microsoft YaHei',
    'Microsoft Yi Baiti', 'MingLiU-ExtB', 'Mongolian Baiti', 'MS Gothic', 'MV Boli',
    'Myanmar Text', 'Nirmala UI', 'Palatino Linotype', 'Segoe MDL2 Assets', 'Segoe Print',
    'Segoe Script', 'Segoe UI', 'Segoe UI Historic', 'Segoe UI Emoji', 'Segoe UI Symbol',
    'SimSun', 'Sitka', 'Sylfaen', 'Symbol', 'Tahoma', 'Times New Roman', 'Trebuchet MS',
    'Verdana', 'Webdings', 'Wingdings', 'Yu Gothic',

    // macOS
    'American Typewriter', 'Andale Mono', 'Apple Chancery', 'Apple Color Emoji', 'Apple SD Gothic Neo',
    'Apple Symbols', 'AppleGothic', 'AppleMyungjo', 'Arial Hebrew', 'Arial Rounded MT Bold',
    'Avenir', 'Avenir Next', 'Avenir Next Condensed', 'Baskerville', 'Big Caslon', 'Bodoni 72',
    'Bodoni 72 Oldstyle', 'Bodoni 72 Smallcaps', 'Bradley Hand', 'Brush Script MT', 'Chalkboard',
    'Chalkboard SE', 'Chalkduster', 'Charter', 'Cochin', 'Comic Sans MS', 'Copperplate',
    'Corsiva Hebrew', 'Courier', 'Courier New', 'Damascus', 'DecoType Naskh', 'Devanagari MT',
    'Didot', 'DIN Alternate', 'DIN Condensed', 'Diwan Kufi', 'Diwan Thuluth', 'Euphemia UCAS',
    'Farah', 'Farisi', 'Futura', 'Galvji', 'Geeza Pro', 'Geneva', 'Gill Sans', 'Grantha Sangam MN',
    'Gujarati MT', 'Gujarati Sangam MN', 'Gurmukhi MN', 'Gurmukhi MT', 'Heiti SC', 'Heiti TC',
    'Helvetica', 'Helvetica Neue', 'Herculanum', 'Hiragino Kaku Gothic ProN', 'Hiragino Maru Gothic ProN',
    'Hiragino Mincho ProN', 'Hiragino Sans', 'Hiragino Sans GB', 'Hoefler Text', 'InaiMathi',
    'ITF Devanagari', 'Kailasa', 'Kannada MN', 'Kannada Sangam MN', 'Kefa', 'Khmer MN', 'Khmer Sangam MN',
    'Klee', 'Kohinoor Bangla', 'Kohinoor Devanagari', 'Kohinoor Gujarati', 'Kohinoor Telugu',
    'Kokonor', 'Krungthep', 'KufiStandardGK', 'Lao MN', 'Lao Sangam MN', 'Lucida Grande',
    'Luminari', 'Malayalam MN', 'Malayalam Sangam MN', 'Marker Felt', 'Menlo', 'Microsoft Sans Serif',
    'Mishafi', 'Mishafi Gold', 'Monaco', 'Mshtakan', 'Mukta Mahee', 'Myanmar MN', 'Myanmar Sangam MN',
    'Nadeem', 'New Peninim MT', 'Noteworthy', 'Noto Nastaliq Urdu', 'Noto Sans Kannada', 'Noto Sans Myanmar',
    'Noto Sans Oriya', 'Noto Serif Myanmar', 'Optima', 'Oriya MN', 'Oriya Sangam MN', 'Palatino',
    'Papyrus', 'Party LET', 'PCMyungjo', 'Phosphate', 'PilGi', 'PingFang HK', 'PingFang SC',
    'PingFang TC', 'Plantagenet Cherokee', 'PSL Ornaments', 'Raanana', 'Rockwell', 'Sana',
    'Sathu', 'Savoye LET', 'Shree Devanagari 714', 'SignPainter', 'Silom', 'Sinhala MN',
    'Sinhala Sangam MN', 'Skia', 'Snell Roundhand', 'Songti SC', 'Songti TC', 'STIXGeneral',
    'STIXIntegralsD', 'STIXIntegralsSm', 'STIXIntegralsUp', 'STIXIntegralsUpD', 'STIXIntegralsUpSm',
    'STIXNonUnicode', 'STIXSizeFiveSym', 'STIXSizeFourSym', 'STIXSizeOneSym', 'STIXSizeThreeSym',
    'STIXSizeTwoSym', 'STIXVariants', 'STSong', 'Sukhumvit Set', 'Symbol', 'Tahoma', 'Tamil MN',
    'Tamil Sangam MN', 'Telugu MN', 'Telugu Sangam MN', 'Thonburi', 'Times', 'Times New Roman',
    'Trattatello', 'Trebuchet MS', 'Verdana', 'Waseem', 'Wawati SC', 'Wawati TC', 'Webdings',
    'Weibei SC', 'Weibei TC', 'Wingdings', 'Wingdings 2', 'Wingdings 3', 'Xingkai SC', 'Yuanti SC',
    'Yuppy SC', 'Zapf Dingbats', 'Zapfino',

    // Android / Linux / common
    'Roboto', 'Roboto Condensed', 'Roboto Mono', 'Open Sans', 'Lato', 'Montserrat', 'Poppins',
    'Inter', 'Noto Sans', 'Noto Serif', 'Noto Color Emoji', 'Noto Sans Devanagari', 'Noto Sans Bengali',
    'Noto Sans Tamil', 'Noto Sans Telugu', 'Noto Sans Gujarati', 'Noto Sans Kannada', 'Noto Sans Malayalam',
    'Noto Sans Gurmukhi', 'Noto Sans Oriya', 'Noto Sans Sinhala', 'Noto Sans Thai', 'Noto Sans Arabic',
    'Ubuntu', 'Ubuntu Mono', 'Ubuntu Condensed', 'DejaVu Sans', 'DejaVu Sans Mono', 'DejaVu Serif',
    'Liberation Sans', 'Liberation Serif', 'Liberation Mono', 'Fira Sans', 'Fira Code', 'Fira Mono',
    'Source Sans Pro', 'Source Code Pro', 'Source Serif Pro', 'Droid Sans', 'Droid Serif', 'Droid Sans Mono',
    'Cantarell', 'Oxygen', 'Oxygen Mono', 'Hack', 'JetBrains Mono', 'Cascadia Code', 'Cascadia Mono',
    'SF Pro Text', 'SF Pro Display', 'SF Pro Rounded', 'SF Mono', 'San Francisco', 'New York', 'Cupertino',
    'Bangla', 'Bangla Sangam MN', 'Mukta', 'Hind', 'Lohit Devanagari', 'Lohit Bengali', 'Lohit Tamil',
    'Kalam', 'Pragati Narrow', 'Rozha One', 'Yatra One', 'Baloo', 'Tiro Devanagari Hindi',
  ];

  const detected = [];
  const seen = new Set();

  for (const font of fontList) {
    if (seen.has(font)) continue;
    seen.add(font);

    let found = false;
    for (const base of baseFonts) {
      span.style.fontFamily = `"${font}", ${base}`;
      document.body.appendChild(span);
      const width = span.offsetWidth;
      document.body.removeChild(span);
      if (width !== baseWidths[base]) {
        found = true;
        break;
      }
    }
    if (found) detected.push(font);
  }

  return detected;
}

/**
 * Battery.
 */
async function getBattery() {
  try {
    if (!navigator.getBattery) return null;
    const b = await navigator.getBattery();
    return {
      level: b.level,
      charging: typeof b.charging === 'boolean' ? b.charging : null,
    };
  } catch {
    return null;
  }
}

/**
 * Client Hints — Chrome high-entropy.
 */
async function getClientHints() {
  try {
    const uaData = navigator.userAgentData;
    if (!uaData) return null;

    const hints = {
      brands: uaData.brands,
      mobile: uaData.mobile,
      platform: uaData.platform,
    };

    if (uaData.getHighEntropyValues) {
      const high = await uaData.getHighEntropyValues([
        'architecture', 'bitness', 'model', 'platformVersion',
        'fullVersionList', 'wow64', 'uaFullVersion',
      ]);
      Object.assign(hints, high);
    }

    return hints;
  } catch {
    return null;
  }
}

/**
 * Incognito detect.
 */
async function isIncognito() {
  try {
    if (!navigator.storage?.estimate) return false;
    const est = await navigator.storage.estimate();
    return (est.quota || 0) < 200 * 1024 * 1024;
  } catch {
    return false;
  }
}

/**
 * DevTools detect.
 */
function isDevToolsOpen() {
  try {
    const t0 = performance.now();
    // eslint-disable-next-line no-debugger
    debugger;
    const t1 = performance.now();
    return (t1 - t0) > 100;
  } catch {
    return false;
  }
}

/**
 * Permissions state.
 */
async function getPermissionsState() {
  const names = ['geolocation', 'notifications', 'camera', 'microphone', 'clipboard-read'];
  const result = {};

  for (const name of names) {
    try {
      const status = await navigator.permissions?.query?.({ name });
      if (status) result[name] = status.state;
    } catch {
      // unsupported
    }
  }

  return result;
}

/**
 * Keyboard layout map — Chrome. Physical key mapping = region signal.
 */
async function getKeyboardLayout() {
  try {
    if (!navigator.keyboard?.getLayoutMap) return null;
    const map = await navigator.keyboard.getLayoutMap();
    const layout = {};
    for (const [key, value] of map) {
      layout[key] = value;
    }
    return layout;
  } catch {
    return null;
  }
}

/**
 * CSS feature map — 200+ queries. Browser + OS version combo.
 */
function getCSSFeatureMap() {
  try {
    if (typeof CSS === 'undefined' || !CSS.supports) return null;

    const queries = [
      'display:grid', 'display:flex', 'display:contents', 'display:flow-root',
      'display:inline-grid', 'display:inline-flex', 'display:ruby', 'display:run-in',
      'display:table-caption', 'display:table-cell', 'display:table-column',
      'display:table-column-group', 'display:table-footer-group', 'display:table-header-group',
      'display:table-row', 'display:table-row-group', 'display:list-item',
      'position:sticky', 'position:fixed', 'position:absolute', 'position:relative',
      'position:static', 'position:webkit-sticky',
      'color:color(display-p3 1 0 0)', 'color:lab(50% 40 59.5)', 'color:lch(52.2% 72.2 50)',
      'color:oklab(59% 0.1 0.1)', 'color:oklch(60% 0.15 50)', 'color:color-mix(in srgb, red, blue)',
      'color:light-dark(white, black)', 'color:color-contrast(white vs black)',
      'grid-template-columns:subgrid', 'grid-template-rows:subgrid',
      'container-type:inline-size', 'container-type:size', 'container-type:normal',
      'aspect-ratio:1', 'accent-color:red', 'appearance:none', 'appearance:auto',
      'backdrop-filter:blur(10px)', 'backdrop-filter:none',
      'background-clip:text', 'background-clip:padding-box', 'background-clip:border-box',
      'background-origin:content-box', 'background-blend-mode:multiply',
      'border-image:url(x) 30', 'border-radius:1px', 'box-decoration-break:clone',
      'box-shadow:0 0 1px red', 'box-sizing:border-box', 'box-sizing:content-box',
      'caret-color:red', 'clip-path:circle(50%)', 'clip-path:polygon(0 0,100% 0,0 100%)',
      'color-scheme:dark light', 'column-count:2', 'column-gap:1rem', 'column-rule:1px solid red',
      'content-visibility:auto', 'content-visibility:hidden', 'content-visibility:visible',
      'cursor:pointer', 'cursor:grab', 'cursor:not-allowed',
      'filter:blur(2px)', 'filter:brightness(2)', 'filter:contrast(2)', 'filter:grayscale(1)',
      'filter:hue-rotate(90deg)', 'filter:invert(1)', 'filter:saturate(2)', 'filter:sepia(1)',
      'flex-direction:column', 'flex-wrap:wrap', 'flex-grow:1', 'flex-shrink:1',
      'font-display:swap', 'font-display:optional', 'font-display:fallback',
      'font-feature-settings:"liga"', 'font-kerning:normal', 'font-optical-sizing:auto',
      'font-size-adjust:0.5', 'font-stretch:condensed', 'font-variant-caps:small-caps',
      'font-variation-settings:"wght" 400', 'font-weight:900',
      'gap:1rem', 'row-gap:1rem', 'column-gap:1rem',
      'gradient:linear-gradient(red,blue)',
      'hyphens:auto', 'image-rendering:pixelated',
      'isolation:isolate', 'justify-content:center', 'justify-items:center', 'justify-self:center',
      'line-clamp:3', 'line-height:1.5',
      'mask-image:url(x)', 'mask-mode:alpha', 'mask-size:cover', 'mask-type:luminance',
      'mix-blend-mode:multiply', 'mix-blend-mode:screen',
      'object-fit:cover', 'object-fit:contain', 'object-position:center',
      'opacity:0.5', 'outline-offset:2px',
      'overflow:clip', 'overflow:overlay', 'overflow-anchor:auto',
      'padding-block:1rem', 'padding-inline:1rem', 'margin-block:1rem', 'margin-inline:1rem',
      'perspective:100px', 'perspective-origin:center',
      'place-content:center', 'place-items:center', 'place-self:center',
      'pointer-events:none',
      'quotes:"«" "»"',
      'resize:both', 'resize:horizontal',
      'rotate:45deg', 'scale:1.5', 'translate:10px 20px',
      'scroll-behavior:smooth', 'scroll-snap-type:x mandatory', 'scroll-snap-align:start',
      'scrollbar-color:red blue', 'scrollbar-width:thin', 'scrollbar-gutter:stable',
      'shape-outside:circle(50%)', 'shape-margin:1rem',
      'text-align:center', 'text-align:justify', 'text-align:start', 'text-align-last:center',
      'text-decoration-color:red', 'text-decoration-line:underline', 'text-decoration-style:wavy',
      'text-decoration-thickness:2px', 'text-emphasis:filled', 'text-justify:inter-word',
      'text-orientation:mixed', 'text-overflow:ellipsis', 'text-rendering:optimizeLegibility',
      'text-shadow:0 0 1px red', 'text-stroke:1px red', 'text-transform:uppercase',
      'text-underline-offset:2px', 'text-wrap:balance', 'text-wrap:pretty',
      'touch-action:none', 'touch-action:pan-y',
      'transform:rotate(45deg)', 'transform-style:preserve-3d', 'transform-origin:center',
      'transition:all 1s', 'transition-behavior:allow-discrete',
      'translate:10px', 'unicode-bidi:isolate',
      'user-select:none', 'user-select:text',
      'vertical-align:middle',
      'view-transition-name:foo',
      'white-space:nowrap', 'white-space:pre-wrap', 'white-space-collapse:preserve',
      'will-change:transform',
      'word-break:break-all', 'word-break:keep-all', 'word-spacing:2px', 'word-wrap:break-word',
      'writing-mode:vertical-rl', 'writing-mode:vertical-lr',
      'z-index:1', 'zoom:1.5',
      'overflow-wrap:anywhere', 'overflow-wrap:break-word',
      'font-synthesis:none', 'font-palette:dark',
      'counter-reset:foo', 'counter-set:foo 1', 'counter-increment:foo',
      'hanging-punctuation:first', 'initial-letter:2',
      'line-break:strict', 'line-break:loose',
      'overflow-clip-margin:10px',
      'position-anchor:--foo', 'position-area:top',
      'view-timeline-name:--foo', 'scroll-timeline-name:--foo',
      'animation-timeline:scroll()', 'animation-range:entry 0% entry 100%',
      'color-scheme:only light',
      'forced-color-adjust:none', 'forced-color-adjust:auto',
      'print-color-adjust:exact',
      'isolation:auto',
      'overscroll-behavior:contain', 'overscroll-behavior:none',
      'scroll-margin:10px', 'scroll-padding:10px',
      'inset:0', 'inset-inline:0', 'inset-block:0',
      'aspect-ratio:16 / 9',
      'contain:layout', 'contain:paint', 'contain:size', 'contain:strict', 'contain:content',
      'content-visibility:auto',
      'field-sizing:content',
      'interpolate-size:allow-keywords',
      'anchor-name:--foo',
      'popover:auto',
      'text-box-trim:trim-both', 'text-box-edge:cap alphabetic',
      'font-size:clamp(1rem, 2vw, 2rem)',
      'width:min(50%, 100px)', 'width:max(50%, 100px)', 'width:clamp(50%, 75%, 100px)',
      'width:fit-content', 'width:min-content', 'width:max-content',
      'width:stretch', 'width:-webkit-fill-available',
      'height:100dvh', 'height:100svh', 'height:100lvh', 'height:100dvw',
      'width:env(safe-area-inset-top)', 'padding-top:env(safe-area-inset-top)',
    ];

    const result = {};
    for (const q of queries) {
      try {
        result[q] = CSS.supports(q);
      } catch {
        // skip
      }
    }

    return result;
  } catch {
    return null;
  }
}

/**
 * API capability matrix — har feature yes/no = device profile.
 */
function getAPIMatrix() {
  try {
    return {
      webxr: 'xr' in navigator,
      webusb: 'usb' in navigator,
      webbluetooth: 'bluetooth' in navigator,
      webserial: 'serial' in navigator,
      webhid: 'hid' in navigator,
      nfc: 'NDEFReader' in window,
      midi: 'requestMIDIAccess' in navigator,
      webauthn: 'credentials' in navigator && 'PublicKeyCredential' in window,
      payment_request: 'PaymentRequest' in window,
      web_share: 'share' in navigator,
      clipboard_api: 'clipboard' in navigator,
      notifications: 'Notification' in window,
      service_worker: 'serviceWorker' in navigator,
      push: 'PushManager' in window,
      web_push: 'PushManager' in window && 'serviceWorker' in navigator,
      background_sync: 'sync' in (window.ServiceWorkerRegistration?.prototype || {}),
      periodic_sync: 'periodicSync' in (window.ServiceWorkerRegistration?.prototype || {}),
      wake_lock: 'wakeLock' in navigator,
      vibration: 'vibrate' in navigator,
      battery: 'getBattery' in navigator,
      geolocation: 'geolocation' in navigator,
      media_devices: 'mediaDevices' in navigator,
      media_recorder: 'MediaRecorder' in window,
      get_display_media: 'mediaDevices' in navigator && 'getDisplayMedia' in navigator.mediaDevices,
      screen_capture: 'mediaDevices' in navigator,
      file_system_access: 'showOpenFilePicker' in window,
      file_picker: 'showOpenFilePicker' in window,
      web_speech_recognition: 'SpeechRecognition' in window || 'webkitSpeechRecognition' in window,
      speech_synthesis: 'speechSynthesis' in window,
      web_audio: 'AudioContext' in window || 'webkitAudioContext' in window,
      webgl: 'WebGLRenderingContext' in window,
      webgl2: 'WebGL2RenderingContext' in window,
      webgpu: 'gpu' in navigator,
      web_workers: 'Worker' in window,
      shared_workers: 'SharedWorker' in window,
      web_assembly: 'WebAssembly' in window,
      web_codecs: 'VideoEncoder' in window,
      web_transport: 'WebTransport' in window,
      web_rtc: 'RTCPeerConnection' in window,
      rtc_data_channel: 'RTCDataChannel' in window,
      web_sockets: 'WebSocket' in window,
      indexed_db: 'indexedDB' in window,
      cache_api: 'caches' in window,
      cookies: navigator.cookieEnabled,
      local_storage: (() => { try { localStorage.setItem('t', '1'); localStorage.removeItem('t'); return true; } catch { return false; } })(),
      session_storage: (() => { try { sessionStorage.setItem('t', '1'); sessionStorage.removeItem('t'); return true; } catch { return false; } })(),
      dnt: navigator.doNotTrack,
      pdf_viewer: 'pdfViewerEnabled' in navigator,
      web_nfc: 'NDEFReader' in window,
      bluetooth_scan: 'bluetooth' in navigator,
      eye_dropper: 'EyeDropper' in window,
      screen_orientation: 'screen' in window && 'orientation' in screen,
      device_orientation: 'DeviceOrientationEvent' in window,
      device_motion: 'DeviceMotionEvent' in window,
      ambient_light: 'AmbientLightSensor' in window,
      proximity: 'ProximitySensor' in window,
      accelerometer: 'Accelerometer' in window,
      gyroscope: 'Gyroscope' in window,
      magnetometer: 'Magnetometer' in window,
    };
  } catch {
    return null;
  }
}

/**
 * Emoji rendering hash — OS/Android version signal.
 */
async function emojiHash() {
  try {
    const canvas = document.createElement('canvas');
    canvas.width = 200;
    canvas.height = 60;
    const ctx = canvas.getContext('2d');
    ctx.font = '32px "Noto Color Emoji", "Apple Color Emoji", "Segoe UI Emoji", sans-serif';
    ctx.textBaseline = 'top';
    ctx.fillText('🦊🐱🐶🐼🐨🦁', 4, 4);
    const dataUrl = canvas.toDataURL();
    return await hashString(dataUrl);
  } catch {
    return null;
  }
}

/**
 * Math precision hash — browser differences.
 */
function mathHash() {
  try {
    const values = [
      Math.tan(1), Math.tan(2), Math.tan(-1),
      Math.sin(1), Math.sin(2), Math.sin(1e10),
      Math.cos(1), Math.cos(1e10),
      Math.atan2(1, 1), Math.atan2(0.5, 0.5),
      Math.pow(2, 0.5), Math.sqrt(2), Math.sqrt(3),
      Math.exp(1), Math.log(2), Math.log(1e100),
      Math.acos(0.5), Math.asin(0.5),
      Math.E, Math.PI,
      Math.fround(5.5), Math.clz32(1),
      Math.log2(8), Math.log10(1000),
      Math.hypot(1, 2), Math.cbrt(27),
    ];
    return hashStringSync(values.map((v) => v.toString()).join(','));
  } catch {
    return null;
  }
}

/**
 * Error stack hash — OS/browser error string differences.
 */
function errorStackHash() {
  try {
    const stack = new Error('fingerprint').stack || '';
    const typeError = new TypeError('x').toString();
    const refError = new ReferenceError('y').toString();
    return hashStringSync(stack + typeError + refError);
  } catch {
    return null;
  }
}

/**
 * SHA-256 hash.
 */
async function hashString(str) {
  try {
    const buf = new TextEncoder().encode(str);
    const hashBuf = await crypto.subtle.digest('SHA-256', buf);
    return Array.from(new Uint8Array(hashBuf))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  } catch {
    return null;
  }
}

/**
 * Sync hash.
 */
function hashStringSync(str) {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, '0');
}
