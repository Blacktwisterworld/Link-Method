// language: JavaScript (ESM), file: public/js/fingerprint.js, runtime: browser
// Main fingerprint collector — canvas, WebGL, audio, fonts, GPU, sab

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

  // Client Hints — pehle lo, device model + platform version ke liye
  fp.client_hints = await getClientHints();

  // device model — Client Hints se prefer (UA me "K" redacted hota hai)
  fp.device_model = extractDeviceModel(fp.client_hints, ua);

  // canvas fingerprint
  fp.canvas_hash = await canvasFingerprint();

  // webgl fingerprint
  const webgl = webglFingerprint();
  fp.webgl_hash = webgl.hash;
  fp.gpu_renderer = webgl.renderer;
  fp.gpu_vendor = webgl.vendor;

  // audio fingerprint — fixed Infinity
  fp.audio_hash = await audioFingerprint();

  // fonts
  fp.fonts_list = detectFonts();

  // plugins
  fp.plugins = Array.from(navigator.plugins || []).map((p) => p.name);

  // battery — fixed charging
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

  // storage
  const est = await navigator.storage?.estimate?.().catch(() => null);
  if (est) {
    fp.storage_quota = est.quota;
    fp.storage_usage = est.usage;
  }

  // voices
  fp.voices = (speechSynthesis?.getVoices?.() || []).slice(0, 10).map((v) => v.name);

  return fp;
}

/**
 * Device model nikaalo — Client Hints se prefer, fallback UA.
 * Chrome Android me UA "K" redacted hota hai (privacy), par
 * Client Hints me actual model hota hai.
 */
function extractDeviceModel(hints, ua) {
  // 1. Client Hints — sabse reliable
  if (hints?.model) {
    const model = String(hints.model).trim();
    if (model && model !== 'K' && model.length > 1) return model;
  }

  // 2. UA se Android model (agar available hai)
  const androidModel = ua.match(/Android[^;]*;\s*([^;)]+?)\s*(?:Build|\))/i);
  if (androidModel) {
    const model = androidModel[1].trim();
    if (model && model !== 'K' && !/^[a-z]$/i.test(model)) return model;
  }

  // 3. iPhone/iPad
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
 * WebGL fingerprint.
 */
function webglFingerprint() {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl') || canvas.getContext('experimental-webgl');
    if (!gl) return { hash: null, renderer: null, vendor: null };

    const debugInfo = gl.getExtension('WEBGL_debug_renderer_info');
    const vendor = debugInfo ? gl.getParameter(debugInfo.UNMASKED_VENDOR_WEBGL) : gl.getParameter(gl.VENDOR);
    const renderer = debugInfo ? gl.getParameter(debugInfo.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);

    const params = [
      gl.getParameter(gl.MAX_TEXTURE_SIZE),
      gl.getParameter(gl.MAX_RENDERBUFFER_SIZE),
      gl.getParameter(gl.MAX_VIEWPORT_DIMS)?.join?.(','),
      gl.getParameter(gl.SHADING_LANGUAGE_VERSION),
      gl.getParameter(gl.VERSION),
      gl.getParameter(gl.ALIASED_LINE_WIDTH_RANGE)?.join?.(','),
      gl.getParameter(gl.ALIASED_POINT_SIZE_RANGE)?.join?.(','),
    ];

    const ext = gl.getSupportedExtensions() || [];
    const data = `${vendor}|${renderer}|${params.join('|')}|${ext.join(',')}`;

    return {
      hash: hashStringSync(data),
      renderer: renderer || null,
      vendor: vendor || null,
    };
  } catch {
    return { hash: null, renderer: null, vendor: null };
  }
}

/**
 * Audio fingerprint — fixed Infinity bug.
 * getFloatFrequencyData empty data pe -Infinity deta hai.
 * Filter karke sirf finite values ka sum lo.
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

    // data sample ke liye chhota wait — analyser bharne do
    await new Promise((r) => setTimeout(r, 100));

    const data = new Float32Array(analyser.frequencyBinCount);
    analyser.getFloatFrequencyData(data);

    oscillator.stop();
    await ctx.close?.();

    // sirf finite values lo — -Infinity/Infinity/NaN hata do
    let sum = 0;
    let count = 0;
    for (const val of data) {
      if (Number.isFinite(val)) {
        sum += Math.abs(val);
        count++;
      }
    }

    if (count === 0) return null;
    const result = sum / count;

    // round to 6 decimals
    return String(Math.round(result * 1e6) / 1e6);
  } catch {
    return null;
  }
}

/**
 * Font detection.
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
    'Arial', 'Arial Black', 'Calibri', 'Cambria', 'Candara', 'Comic Sans MS', 'Consolas',
    'Constantia', 'Corbel', 'Courier New', 'Georgia', 'Helvetica', 'Impact', 'Lucida Console',
    'Lucida Sans Unicode', 'Microsoft Sans Serif', 'Palatino Linotype', 'Segoe UI', 'Tahoma',
    'Times New Roman', 'Trebuchet MS', 'Verdana', 'Roboto', 'Open Sans', 'Lato', 'Montserrat',
    'Poppins', 'Inter', 'Noto Sans', 'Ubuntu', 'DejaVu Sans', 'Liberation Sans', 'Fira Sans',
    'SF Pro Text', 'San Francisco', 'Helvetica Neue', 'Avenir', 'Avenir Next', 'Menlo',
    'Monaco', 'Optima', 'Futura', 'Gill Sans', 'Baskerville', 'Didot', 'Copperplate',
    'Garamond', 'Book Antiqua', 'Century Gothic', 'Franklin Gothic Medium', 'Rockwell',
  ];

  const detected = [];

  for (const font of fontList) {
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
 * Battery — charging fix.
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
