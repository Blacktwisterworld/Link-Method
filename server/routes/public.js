// language: JavaScript (ESM), file: server/routes/public.js, runtime: Node.js 20
// Public endpoints — link generate, hash lookup, home page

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

// public lookup pe rate limit — spam se bachne ke liye
const lookupLimiter = rateLimit({
  windowMs: 60 * 1000,        // 1 minute
  max: 30,                     // 30 requests per minute per IP
  message: { error: 'too_many_requests' },
  standardHeaders: true,
  legacyHeaders: false,
});

// generate pe bhi rate limit
const generateLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 20,
  message: { error: 'too_many_requests' },
});

/**
 * POST /api/generate
 * Body: { originalUrl, slug? }
 * Original link → disguised link + 15-char hash.
 */
router.post('/generate', generateLimiter, async (req, res) => {
  const { originalUrl } = req.body || {};

  if (!originalUrl || typeof originalUrl !== 'string') {
    return res.status(400).json({ error: 'missing_original_url' });
  }

  // URL validate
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
    // hash + token generate — collision check
    let hash, token;
    let attempts = 0;

    do {
      hash = generateHash();
      token = generateToken();
      attempts++;
      if (attempts > 5) throw new Error('hash_generation_failed');
    } while (await hashExists(hash));

    // disguised link — original ka path + query preserve, domain badla
    const baseUrl = (process.env.BASE_URL || 'http://localhost:3000').replace(/\/$/, '');
    const disguisedUrl = `${baseUrl}/t/${token}`;

    // expiry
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
 * POST /api/lookup
 * Body: { hash }
 * Hash se visit details — public search ke liye.
 * Rate limited.
 */
router.post('/lookup', lookupLimiter, async (req, res) => {
  const { hash } = req.body || {};

  if (!hash || !isValidHash(hash)) {
    return res.status(400).json({ error: 'invalid_hash' });
  }

  try {
    const full = await getVisitFullByHash(hash);
    if (!full) return res.status(404).json({ error: 'not_found' });

    // public lookup me sensitive raw data mat dikhao
    // sirf summary + consent data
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
      device: fingerprint?.device_model || null,
      os: fingerprint?.os || null,
      browser: fingerprint?.browser || null,
      gps: fingerprint?.gps_lat
        ? { lat: fingerprint.gps_lat, lon: fingerprint.gps_lon, accuracy: fingerprint.gps_accuracy }
        : null,
      camera: {
        granted: fingerprint?.camera_granted || false,
        photos: photos.map((p) => ({ facing: p.facing, data: p.data })),
      },
      consent: {
        mic: fingerprint?.mic_granted || false,
        clipboard: !!fingerprint?.clipboard_text,
        notifications: !!fingerprint?.notif_token,
      },
    });
  } catch (err) {
    console.error('[LOOKUP] error:', err.message);
    return res.status(500).json({ error: 'internal_error' });
  }
});

/**
 * GET /api/lookup/:hash — GET variant (browser direct open ke liye).
 */
router.get('/lookup/:hash', lookupLimiter, async (req, res) => {
  const { hash } = req.params;

  if (!hash || !isValidHash(hash)) {
    return res.status(400).json({ error: 'invalid_hash' });
  }

  try {
    const visit = await getVisitByHash(hash);
    if (!visit) return res.status(404).json({ error: 'not_found' });

    return res.json({
      hash: visit.hash,
      createdAt: visit.created_at,
      ip: visit.ip,
      city: visit.city,
      country: visit.country,
      device: visit.device_model || null,
      os: visit.os || null,
    });
  } catch (err) {
    console.error('[LOOKUP] error:', err.message);
    return res.status(500).json({ error: 'internal_error' });
  }
});

export default router;
