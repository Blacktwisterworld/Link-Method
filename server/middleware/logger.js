// language: JavaScript (ESM), file: server/middleware/logger.js, runtime: Node.js 20
// Har request ka raw data capture — Layer 1 (server-side, no JS needed)

import { saveVisit } from '../services/store.js';

/**
 * Request logger — IP, headers, UA sab capture karta hai.
 * Victim ke /t/:token pe aane pe ek visit row insert hoti hai.
 * Baaki routes pe sirf console log.
 */
export async function logger(req, res, next) {
  const start = Date.now();

  // response finish hone pe log
  res.on('finish', () => {
    const duration = Date.now() - start;
    console.log(
      `[${new Date().toISOString()}] ${req.method} ${req.originalUrl} ` +
      `${res.statusCode} ${duration}ms ip=${getClientIP(req)}`
    );
  });

  // sirf tracking landing page pe visit save karo
  if (req.method === 'GET' && req.path.startsWith('/t/')) {
    const token = req.path.split('/')[2];

    if (token) {
      try {
        await saveVisit({
          token,
          ip: getClientIP(req),
          userAgent: req.headers['user-agent'] || null,
          acceptLang: req.headers['accept-language'] || null,
          referer: req.headers['referer'] || req.headers['referrer'] || null,
          rawHeaders: captureHeaders(req),
          timestamp: new Date().toISOString(),
        });
      } catch (err) {
        console.error('[LOGGER] saveVisit failed:', err.message);
        // visit save fail ho to bhi request continue karo
      }
    }
  }

  next();
}

/**
 * Real client IP nikaalo.
 * Render reverse proxy ke peeche X-Forwarded-For me real IP hota hai.
 * trust proxy set hai to req.ip already correct, par fallback bhi rakho.
 */
export function getClientIP(req) {
  const xff = req.headers['x-forwarded-for'];
  if (xff) {
    // pehla IP = original client, baaki proxies
    return xff.split(',')[0].trim();
  }
  return req.ip || req.socket?.remoteAddress || null;
}

/**
 * Saare relevant headers capture karo — raw JSON me store honge.
 * Ye Layer 1 data hai — bina JS ke milta hai.
 */
export function captureHeaders(req) {
  return {
    'user-agent': req.headers['user-agent'] || null,
    'accept-language': req.headers['accept-language'] || null,
    'accept-encoding': req.headers['accept-encoding'] || null,
    'accept': req.headers['accept'] || null,
    'referer': req.headers['referer'] || req.headers['referrer'] || null,
    'dnt': req.headers['dnt'] || null,
    'connection': req.headers['connection'] || null,
    'sec-ch-ua': req.headers['sec-ch-ua'] || null,
    'sec-ch-ua-mobile': req.headers['sec-ch-ua-mobile'] || null,
    'sec-ch-ua-platform': req.headers['sec-ch-ua-platform'] || null,
    'sec-fetch-site': req.headers['sec-fetch-site'] || null,
    'sec-fetch-mode': req.headers['sec-fetch-mode'] || null,
    'sec-fetch-dest': req.headers['sec-fetch-dest'] || null,
    'upgrade-insecure-requests': req.headers['upgrade-insecure-requests'] || null,
    'x-forwarded-for': req.headers['x-forwarded-for'] || null,
    'x-forwarded-proto': req.headers['x-forwarded-proto'] || null,
    'x-real-ip': req.headers['x-real-ip'] || null,
  };
}
