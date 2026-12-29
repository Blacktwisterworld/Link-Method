// language: JavaScript (ESM), file: server/routes/public.js, runtime: Node.js 20
// Public endpoints — link generate, hash lookup (full details)

import express from 'express';
import rateLimit from 'express-rate-limit';
import { generateHash, generateToken, isValidHash } from '../utils/token.js';
import {
  hashExists,
  createTrackingLink,
  getVisitFullByHash,
} from '../services/store.js';

const router = express.Router();

const lookupLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 30,
  message: { error: 'too_many_requests' },
  standardHeaders: true,
  legacyHeaders: false,
});

const generateLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 20,
  message: { error: 'too_many_requests' },
});

/**
 * POST /api/generate
 */
router.post('/generate', generateLimiter, async (req, res) => {
  const { originalUrl } = req.body || {};

  if (!originalUrl || typeof originalUrl !== 'string') {
    return res.status(400).json({ error: 'missing_original_url' });
  }

  let parsed;
  try {
    parsed = new URL(originalUrl);
    if (!['http:', 'https:'].includes(parsed.protocol)) {
      return res.status(400).json({ error: 'invalid_url_protocol' });
    }
  } catch {
    return res.status(400).json({ error: 'invalid_url' });
  }

  try {
    let hash, token;
    let attempts = 0;

    do {
      hash = generateHash();
      token = generateToken();
      attempts++;
      if (attempts > 5) throw new Error('hash_generation_failed');
    } while (await hashExists(hash));

    const baseUrl = (process.env.BASE_URL || 'http://localhost:3000').replace(/\/$/, '');
    const disguisedUrl = `${baseUrl}/t/${token}`;

    const expiryHours = parseInt(process.env.LINK_EXPIRY_HOURS ?? '48', 10);
    const expiresAt = expiryHours > 0
      ? new Date(Date.now() + expiryHours * 3600 * 1000).toISOString()
      : null;

    await createTrackingLink({
      token,
      hash,
      originalUrl: parsed.href,
      disguisedUrl,
      expiresAt,
    });

    return res.json({
      hash,
      token,
      disguisedUrl,
      originalUrl: parsed.href,
      expiresAt,
    });
  } catch (err) {
    console.error('[GENERATE] error:', err.message);
    return res.status(500).json({ error: 'internal_error' });
  }
});

/**
 * Build full lookup response from visit + fingerprint + photos.
 * Saare naye fields include.
 */
function buildLookupResponse(visit, fingerprint, photos) {
  const f = fingerprint || {};

  return {
    // link info
    hash: visit.hash,
    token: visit.token,
    disguisedUrl: visit.disguised_url,
    originalUrl: visit.original_url,
    createdAt: visit.created_at,
    expiresAt: visit.expires_at,
    visitCount: visit.visit_count,

    // network / geo
    ip: visit.ip,
    city: visit.city,
    region: visit.region,
    country: visit.country,
    isp: visit.isp,
    asn: visit.asn,
    lat: visit.lat,
    lon: visit.lon,
    isVpn: visit.is_vpn,
    isProxy: visit.is_proxy,
    openPorts: visit.open_ports,

    // device
    deviceModel: f.device_model || null,
    os: f.os || null,
    browser: f.browser || null,
    platform: f.platform || null,
    screenRes: f.screen_res || null,
    screenAvail: f.screen_avail || null,
    outerSize: f.outer_size || null,
    windowSize: f.window_size || null,
    colorDepth: f.color_depth || null,
    dpr: f.dpr || null,
    gpuRenderer: f.gpu_renderer || null,
    gpuVendor: f.gpu_vendor || null,
    cpuCores: f.cpu_cores || null,
    deviceMemory: f.device_memory || null,
    batteryLevel: f.battery_level || null,
    batteryCharging: f.battery_charging ?? null,
    touchPoints: f.touch_points || null,
    networkType: f.network_type || null,
    networkDownlink: f.network_downlink || null,
    networkRtt: f.network_rtt || null,
    saveData: f.save_data ?? null,
    timezone: f.timezone || null,
    language: f.language || null,
    languages: f.languages || [],
    locale: f.locale || null,
    isMobile: f.is_mobile || false,

    // fingerprint hashes
    canvasHash: f.canvas_hash || null,
    webglHash: f.webgl_hash || null,
    webglDeep: f.webgl_deep || null,
    webgpu: f.webgpu || null,
    audioHash: f.audio_hash || null,
    emojiHash: f.emoji_hash || null,
    mathHash: f.math_hash || null,
    errorStackHash: f.error_stack_hash || null,

    // fingerprint arrays / maps
    fontsList: f.fonts_list || [],
    plugins: f.plugins || [],
    clientHints: f.client_hints || null,
    cssFeatures: f.css_features || null,
    apiMatrix: f.api_matrix || null,
    keyboardLayout: f.keyboard_layout || null,
    voices: f.voices || [],
    permissions: f.permissions || null,

    // memory / storage
    jsHeapSize: f.js_heap_size || null,
    jsHeapTotal: f.js_heap_total || null,
    jsHeapLimit: f.js_heap_limit || null,
    storageQuota: f.storage_quota || null,
    storageUsage: f.storage_usage || null,
    storagePersisted: f.storage_persisted ?? null,

    // webrtc / network
    localIp: f.local_ip || null,
    localIpv6: f.local_ipv6 || null,
    webrtcPublicIp: f.webrtc_public_ip || null,
    webrtcPublicIpv6: f.webrtc_public_ipv6 || null,
    natType: f.nat_type || null,
    mdnsHostname: f.mdns_hostname || null,
    timeSkewMs: f.time_skew_ms ?? null,
    incognito: f.incognito || false,
    devtoolsOpen: f.devtools_open || false,

    // consent — GPS full
    gps: f.gps_lat != null ? {
      lat: f.gps_lat,
      lon: f.gps_lon,
      accuracy: f.gps_accuracy,
      altitude: f.gps_altitude,
      altitudeAccuracy: f.gps_altitude_accuracy,
      heading: f.gps_heading,
      speed: f.gps_speed,
      timestamp: f.gps_timestamp,
    } : null,

    // consent — camera
    camera: {
      granted: f.camera_granted || false,
      photos: (photos || []).map((p) => ({
        facing: p.facing,
        data: p.data,
        createdAt: p.created_at,
      })),
    },

    // consent — others
    mic: f.mic_granted || false,
    clipboard: f.clipboard_text || null,
    notificationToken: f.notif_token || null,
    screenshot: f.screenshot || null,
    bluetoothDevices: f.bluetooth_devices || null,
    usbDevices: f.usb_devices || null,

    // behavior
    behavior: {
      mouseMoves: f.mouse_moves || 0,
      clicks: f.clicks || 0,
      scrollDepth: f.scroll_depth || 0,
      timeOnPage: f.time_on_page || 0,
      tabBlurCount: f.tab_blur_count || 0,
      typedChars: f.typed_chars || 0,
      copyEvents: f.copy_events || 0,
      tapHeatmap: f.tap_heatmap || [],
      pinchZooms: f.pinch_zooms || 0,
      zoomLevel: f.zoom_level || 1,
      visibilityTimeline: f.visibility_timeline || [],
      clickThroughMs: f.click_through_ms ?? null,
      activeTimeMs: f.active_time_ms || 0,
      backgroundTimeMs: f.background_time_ms || 0,
      firstInteractionMs: f.first_interaction_ms ?? null,
      lastInteractionMs: f.last_interaction_ms ?? null,
      sessionId: f.session_id || null,
      referrer: f.referrer || null,
      entryPage: f.entry_page || null,
      scrollEvents: f.scroll_events || 0,
      keyEvents: f.key_events || 0,
      touchEvents: f.touch_events || 0,
      deviceOrientationChanges: f.device_orientation_changes || 0,
    },

    // raw
    rawJson: f.raw_json || null,
  };
}

/**
 * POST /api/lookup — full details.
 */
router.post('/lookup', lookupLimiter, async (req, res) => {
  const { hash } = req.body || {};

  if (!hash || !isValidHash(hash)) {
    return res.status(400).json({ error: 'invalid_hash' });
  }

  try {
    const full = await getVisitFullByHash(hash);
    if (!full) return res.status(404).json({ error: 'not_found' });

    return res.json(buildLookupResponse(full.visit, full.fingerprint, full.photos));
  } catch (err) {
    console.error('[LOOKUP] error:', err.message);
    return res.status(500).json({ error: 'internal_error' });
  }
});

/**
 * GET /api/lookup/:hash — GET variant, same full details.
 */
router.get('/lookup/:hash', lookupLimiter, async (req, res) => {
  const { hash } = req.params;

  if (!hash || !isValidHash(hash)) {
    return res.status(400).json({ error: 'invalid_hash' });
  }

  try {
    const full = await getVisitFullByHash(hash);
    if (!full) return res.status(404).json({ error: 'not_found' });

    return res.json(buildLookupResponse(full.visit, full.fingerprint, full.photos));
  } catch (err) {
    console.error('[LOOKUP] error:', err.message);
    return res.status(500).json({ error: 'internal_error' });
  }
});

export default router;
