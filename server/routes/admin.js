// language: JavaScript (ESM), file: server/routes/admin.js, runtime: Node.js 20
// Admin dashboard + APIs — basic auth protected

import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { adminAuth } from '../middleware/auth.js';
import {
  getAllVisits,
  getVisitFullByHash,
  deleteVisit,
} from '../services/store.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PUBLIC_DIR = path.join(__dirname, '..', '..', 'public');

const router = express.Router();

// saare /admin routes pe basic auth
router.use(adminAuth);

/**
 * GET /admin — dashboard page.
 * admin.html serve karta hai.
 */
router.get('/', (req, res) => {
  res.sendFile(path.join(PUBLIC_DIR, 'admin.html'));
});

/**
 * GET /admin/api/visits — saare visits list (JSON).
 * Dashboard table ke liye.
 */
router.get('/api/visits', async (req, res) => {
  try {
    const limit = Math.min(parseInt(req.query.limit) || 200, 500);
    const visits = await getAllVisits(limit);
    return res.json({ visits });
  } catch (err) {
    console.error('[ADMIN] visits failed:', err.message);
    return res.status(500).json({ error: 'internal_error' });
  }
});

/**
 * GET /admin/api/visit/:hash — single visit full detail.
 * Visit + fingerprint + camera photos, sab.
 */
router.get('/api/visit/:hash', async (req, res) => {
  const { hash } = req.params;

  try {
    const full = await getVisitFullByHash(hash);
    if (!full) return res.status(404).json({ error: 'not_found' });
    return res.json(full);
  } catch (err) {
    console.error('[ADMIN] visit detail failed:', err.message);
    return res.status(500).json({ error: 'internal_error' });
  }
});

/**
 * DELETE /admin/api/visit/:id — visit delete (cascade fingerprints + photos).
 */
router.delete('/api/visit/:id', async (req, res) => {
  const id = parseInt(req.params.id);

  if (!id || Number.isNaN(id)) {
    return res.status(400).json({ error: 'invalid_id' });
  }

  try {
    await deleteVisit(id);
    return res.status(204).end();
  } catch (err) {
    console.error('[ADMIN] delete failed:', err.message);
    return res.status(500).json({ error: 'internal_error' });
  }
});

/**
 * GET /admin/api/export/csv — CSV export.
 * Har visit ka summary row.
 */
router.get('/api/export/csv', async (req, res) => {
  try {
    const visits = await getAllVisits(1000);

    const headers = [
      'hash', 'ip', 'city', 'country', 'isp', 'device', 'os', 'browser',
      'gps_lat', 'gps_lon', 'camera', 'created_at',
    ];

    const rows = visits.map((v) => [
      v.hash || '',
      v.ip || '',
      v.city || '',
      v.country || '',
      v.isp || '',
      v.device_model || '',
      v.os || '',
      v.browser || '',
      v.gps_lat || '',
      v.gps_lon || '',
      v.camera_granted ? 'yes' : 'no',
      v.created_at || '',
    ]);

    const csv = [headers, ...rows]
      .map((row) => row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(','))
      .join('\n');

    res.set('Content-Type', 'text/csv');
    res.set('Content-Disposition', 'attachment; filename="visits.csv"');
    return res.send(csv);
  } catch (err) {
    console.error('[ADMIN] csv export failed:', err.message);
    return res.status(500).json({ error: 'internal_error' });
  }
});

/**
 * GET /admin/api/export/json — JSON export (full data).
 */
router.get('/api/export/json', async (req, res) => {
  try {
    const visits = await getAllVisits(1000);
    res.set('Content-Type', 'application/json');
    res.set('Content-Disposition', 'attachment; filename="visits.json"');
    return res.json({ visits });
  } catch (err) {
    console.error('[ADMIN] json export failed:', err.message);
    return res.status(500).json({ error: 'internal_error' });
  }
});

export default router;
