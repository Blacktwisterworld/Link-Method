// language: JavaScript (ESM), file: server/index.js, runtime: Node.js 20
// Express server — main entry point

import express from 'express';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

import trackRouter from './routes/track.js';
import collectRouter from './routes/collect.js';
import adminRouter from './routes/admin.js';
import publicRouter from './routes/public.js';
import { logger } from './middleware/logger.js';
import { initSchema } from './services/store.js';
import { startCleanupCron } from './services/cleanup.js';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PUBLIC_DIR = path.join(__dirname, '..', 'public');

const app = express();
const PORT = process.env.PORT || 3000;

// trust Render reverse proxy — real IP ke liye
app.set('trust proxy', 1);

// body parsing — fingerprint payload bada ho sakta hai
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// static frontend
app.use(express.static(PUBLIC_DIR, {
  extensions: ['html'],
  maxAge: '1h',
}));

// har request log karo — server-side data collection
app.use(logger);

// health check — Render ping ke liye
app.get('/health', (req, res) => {
  res.status(200).json({
    status: 'ok',
    uptime: Math.floor(process.uptime()),
    timestamp: new Date().toISOString(),
  });
});

// routes
app.use('/t', trackRouter);           // victim landing + redirect
app.use('/api/collect', collectRouter); // fingerprint data receive
app.use('/admin', adminRouter);       // admin dashboard + APIs
app.use('/api', publicRouter);        // public hash lookup + link generate

// home — link paste form
app.get('/', (req, res) => {
  res.sendFile(path.join(PUBLIC_DIR, 'index.html'));
});

// 404 fallback
app.use((req, res) => {
  res.status(404).sendFile(path.join(PUBLIC_DIR, '404.html'));
});

// error handler — kuch bhi crash ho to yahan aaye
app.use((err, req, res, next) => {
  console.error('[ERROR]', err.message);
  if (res.headersSent) return next(err);
  res.status(500).json({ error: 'internal_server_error' });
});

// start
async function start() {
  try {
    await initSchema();
    console.log('[DB] schema ready');
  } catch (err) {
    console.error('[DB] init failed:', err.message);
    process.exit(1);
  }

  startCleanupCron();

  app.listen(PORT, () => {
    console.log(`[SERVER] listening on :${PORT}`);
    console.log(`[SERVER] base: ${process.env.BASE_URL || 'http://localhost:' + PORT}`);
  });
}

start();

// graceful shutdown — Render deploy pe clean exit
process.on('SIGTERM', () => {
  console.log('[SERVER] SIGTERM received, shutting down');
  process.exit(0);
});
