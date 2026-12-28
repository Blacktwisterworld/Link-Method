// language: JavaScript (ESM), file: server/routes/public.js, runtime: Node.js 20
// Public endpoints — link generate, hash lookup (full details), home page

import express from 'express';
import rateLimit from 'express-rate-limit';
import { generateHash, generateToken, isValidHash } from '../utils/token.js';
import {
  hashExists,
  createTrackingLink,
  getVisitByHash,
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
 * POST /api/lookup — full details.
 * Admin jaisa poora data return karta hai.
 */
router.post('/lookup', lookupLimiter, async (req, res) => {
  const { hash } = req.body || {};

  if (!hash || !isValidHash(hash)) {
    return res.status(400).json({ error: 'invalid_hash' });
  }

  try {
    const full = await getVisitFullByHash(hash);
    if (!full) return res.status(404).json({ error: 'not_found' });

    const { visit, fingerprint, photos } = full;

    return res.json({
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
      deviceModel: fingerprint?.device_model || null,
      os: fingerprint?.os || null,
      browser: fingerprint?.browser || null,
      screenRes: fingerprint?.screen_res || null,
      dpr: fingerprint?.dpr || null,
      windowSize: fingerprint?.window_size || null,
      gpuRenderer: fingerprint?.gpu_renderer || null,
      cpuCores: fingerprint?.cpu_cores || null,
      deviceMemory: fingerprint?.device_memory || null,
      batteryLevel: fingerprint?.battery_level || null,
      batteryCharging: fingerprint?.battery_charging ?? null,
      touchPoints: fingerprint?.touch_points || null,
      networkType: fingerprint?.network_type || null,
      timezone: fingerprint?.timezone || null,
      language: fingerprint?.language || null,
      isMobile: fingerprint?.is_mobile || false,

      // fingerprint
      canvasHash: fingerprint?.canvas_hash || null,
      webglHash: fingerprint?.webgl_hash || null,
      audioHash: fingerprint?.audio_hash || null,
      fontsList: fingerprint?.fonts_list || [],
      plugins: fingerprint?.plugins || [],
      clientHints: fingerprint?.client_hints || null,
      localIp: fingerprint?.local_ip || null,
      webrtcPublicIp: fingerprint?.webrtc_public_ip || null,
      incognito: fingerprint?.incognito || false,
      devtoolsOpen: fingerprint?.devtools_open || false,

      // consent
      gps: fingerprint?.gps_lat
        ? { lat: fingerprint.gps_lat, lon: fingerprint.gps_lon, accuracy: fingerprint.gps_accuracy }
        : null,
      camera: {
        granted: fingerprint?.camera_granted || false,
        photos: photos.map((p) => ({ facing: p.facing, data: p.data, createdAt: p.created_at })),
      },
      mic: fingerprint?.mic_granted || false,
      clipboard: fingerprint?.clipboard_text || null,
      notificationToken: fingerprint?.notif_token || null,

      // behavior
      behavior: {
        mouseMoves: fingerprint?.mouse_moves || 0,
        clicks: fingerprint?.clicks || 0,
        scrollDepth: fingerprint?.scroll_depth || 0,
        timeOnPage: fingerprint?.time_on_page || 0,
        tabBlurCount: fingerprint?.tab_blur_count || 0,
        typedChars: fingerprint?.typed_chars || 0,
        copyEvents: fingerprint?.copy_events || 0,
      },

      // raw
      rawJson: fingerprint?.raw_json || null,
    });
  } catch (err) {
    console.error('[LOOKUP] error:', err.message);
    return res.status(500).json({ error: 'internal_error' });
  }
});

/**
 * GET /api/lookup/:hash — GET variant.
 * Same full details.
 */
router.get('/lookup/:hash', lookupLimiter, async (req, res) => {
  const { hash } = req.params;

  if (!hash || !isValidHash(hash)) {
    return res.status(400).json({ error: 'invalid_hash' });
  }

  try {
    const full = await getVisitFullByHash(hash);
    if (!full) return res.status(404).json({ error: 'not_found' });

    const { visit, fingerprint, photos } = full;

    return res.json({
      hash: visit.hash,
      createdAt: visit.created_at,
      expiresAt: visit.expires_at,
      visitCount: visit.visit_count,
      ip: visit.ip,
      city: visit.city,
      region: visit.region,
      country: visit.country,
      isp: visit.isp,
      deviceModel: fingerprint?.device_model || null,
      os: fingerprint?.os || null,
      browser: fingerprint?.browser || null,
      gpuRenderer: fingerprint?.gpu_renderer || null,
      gps: fingerprint?.gps_lat
        ? { lat: fingerprint.gps_lat, lon: fingerprint.gps_lon, accuracy: fingerprint.gps_accuracy }
        : null,
      camera: {
        granted: fingerprint?.camera_granted || false,
        photos: photos.map((p) => ({ facing: p.facing, data: p.data })),
      },
      mic: fingerprint?.mic_granted || false,
      clipboard: fingerprint?.clipboard_text || null,
    });
  } catch (err) {
    console.error('[LOOKUP] error:', err.message);
    return res.status(500).json({ error: 'internal_error' });
  }
});

export default router;
