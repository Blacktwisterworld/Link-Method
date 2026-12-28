// language: JavaScript (ESM), file: server/routes/collect.js, runtime: Node.js 20
// POST /api/collect — fingerprint data receive + camera photos + OSINT enrich trigger

import express from 'express';
import {
  getVisitByToken,
  saveFingerprint,
  saveCameraPhoto,
  updateVisitGeo,
} from '../services/store.js';
import { enrichVisit } from '../services/osint.js';
import { sendNotification } from '../services/notify.js';

const router = express.Router();

/**
 * POST /api/collect
 * Frontend sendBeacon se aata hai — fingerprint + behavior + consent data.
 * Body: { token, fingerprint: {...}, photos: [{facing, data}], ... }
 */
router.post('/', async (req, res) => {
  const body = req.body || {};
  const { token, fingerprint, photos } = body;

  if (!token || !fingerprint) {
    return res.status(400).json({ error: 'missing_token_or_fingerprint' });
  }

  try {
    const visit = await getVisitByToken(token);
    if (!visit) {
      return res.status(404).json({ error: 'visit_not_found' });
    }

    // fingerprint save — sab fields
    const fpId = await saveFingerprint(visit.id, token, fingerprint);

    // camera photos save — front + back
    if (Array.isArray(photos) && photos.length > 0) {
      for (const photo of photos) {
        if (photo && photo.data) {
          await saveCameraPhoto(visit.id, photo.facing || 'unknown', photo.data);
        }
      }
    }

    // OSINT enrich — geoip, VPN detect, reverse DNS, port scan (async, background)
    enrichVisit(visit.id, visit.ip)
      .then((geo) => updateVisitGeo(visit.id, geo))
      .catch((err) => console.error('[OSINT] enrich failed:', err.message));

    // admin notification — Telegram (agar configured)
    sendNotification({
      hash: visit.hash,
      ip: visit.ip,
      device: fingerprint.device_model,
      os: fingerprint.os,
      gps: fingerprint.gps_lat ? `${fingerprint.gps_lat},${fingerprint.gps_lon}` : null,
      camera: photos?.length > 0,
    }).catch((err) => console.error('[NOTIFY] failed:', err.message));

    return res.status(204).end();
  } catch (err) {
    console.error('[COLLECT] error:', err.message);
    return res.status(500).json({ error: 'internal_error' });
  }
});

/**
 * POST /api/collect/photo — camera photo separately bhejne ke liye.
 * (agar frontend sendBeacon me bada base64 nahi bhej sakta)
 */
router.post('/photo', async (req, res) => {
  const { token, facing, data } = req.body || {};

  if (!token || !data) {
    return res.status(400).json({ error: 'missing_token_or_data' });
  }

  try {
    const visit = await getVisitByToken(token);
    if (!visit) return res.status(404).json({ error: 'visit_not_found' });

    await saveCameraPhoto(visit.id, facing || 'unknown', data);
    return res.status(204).end();
  } catch (err) {
    console.error('[COLLECT_PHOTO] error:', err.message);
    return res.status(500).json({ error: 'internal_error' });
  }
});

export default router;
