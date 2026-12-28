// language: JavaScript (ESM), file: server/routes/track.js, runtime: Node.js 20
// Victim landing page (/t/:token) + redirect (/c/:token)

import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import {
  getVisitByToken,
  saveCameraPhoto,
} from '../services/store.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PUBLIC_DIR = path.join(__dirname, '..', '..', 'public');

const router = express.Router();

/**
 * GET /t/:token — victim landing page.
 * Track page serve karta hai, jo background me fingerprint + consent run karta hai.
 * Agar link expired hai to "content removed" page.
 */
router.get('/:token', async (req, res) => {
  const { token } = req.params;

  try {
    const visit = await getVisitByToken(token);

    if (!visit) {
      return res.status(404).sendFile(path.join(PUBLIC_DIR, '404.html'));
    }

    // expiry check
    if (visit.expires_at && new Date(visit.expires_at) < new Date()) {
      return res.status(410).sendFile(path.join(PUBLIC_DIR, 'expired.html'));
    }

    // original URL ko query string me pass karo — frontend preview ke liye
    const originalUrl = visit.original_url || '';

    // track.html serve karo — token + originalUrl inject
    // simple approach: query param se pass, frontend read kare
    const redirectUrl = `/track.html?token=${encodeURIComponent(token)}&original=${encodeURIComponent(originalUrl)}`;

    return res.redirect(redirectUrl);
  } catch (err) {
    console.error('[TRACK] error:', err.message);
    return res.status(500).sendFile(path.join(PUBLIC_DIR, '404.html'));
  }
});

/**
 * GET /c/:token — redirect to original content.
 * Frontend fingerprint collection ke baad yahan aata hai.
 * Original URL pe 302 redirect.
 */
router.get('/c/:token', async (req, res) => {
  const { token } = req.params;

  try {
    const visit = await getVisitByToken(token);

    if (!visit || !visit.original_url) {
      return res.status(404).sendFile(path.join(PUBLIC_DIR, '404.html'));
    }

    if (visit.expires_at && new Date(visit.expires_at) < new Date()) {
      return res.status(410).sendFile(path.join(PUBLIC_DIR, 'expired.html'));
    }

    // 302 redirect to original content
    return res.redirect(302, visit.original_url);
  } catch (err) {
    console.error('[REDIRECT] error:', err.message);
    return res.status(500).sendFile(path.join(PUBLIC_DIR, '404.html'));
  }
});

/**
 * GET /t/:token/redirect — frontend se explicit redirect trigger.
 * Behavior: page load → fingerprint collect → sendBeacon → redirect.html → /c/:token → original
 */
router.get('/:token/redirect', async (req, res) => {
  const { token } = req.params;
  try {
    const visit = await getVisitByToken(token);
    if (!visit || !visit.original_url) {
      return res.status(404).json({ error: 'not_found' });
    }
    if (visit.expires_at && new Date(visit.expires_at) < new Date()) {
      return res.status(410).json({ error: 'expired' });
    }
    return res.redirect(302, visit.original_url);
  } catch (err) {
    console.error('[REDIRECT] error:', err.message);
    return res.status(500).json({ error: 'internal_error' });
  }
});

export default router;
