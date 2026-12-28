// language: JavaScript (ESM), file: server/middleware/auth.js, runtime: Node.js 20
// Admin basic auth — /admin routes ko protect karta hai

import crypto from 'crypto';

/**
 * Basic auth check.
 * Header: Authorization: Basic base64(user:pass)
 * Username koi bhi, password ADMIN_PASS se match karna chahiye.
 */
export function adminAuth(req, res, next) {
  const header = req.headers['authorization'];

  if (!header || !header.startsWith('Basic ')) {
    return unauthorized(res);
  }

  const encoded = header.slice('Basic '.length).trim();
  let decoded;

  try {
    decoded = Buffer.from(encoded, 'base64').toString('utf8');
  } catch {
    return unauthorized(res);
  }

  const sepIndex = decoded.indexOf(':');
  if (sepIndex === -1) return unauthorized(res);

  const password = decoded.slice(sepIndex + 1);
  const expected = process.env.ADMIN_PASS;

  if (!expected) {
    console.error('[AUTH] ADMIN_PASS not set');
    return res.status(500).json({ error: 'admin_password_not_configured' });
  }

  // timing-safe compare — brute force timing attack se bachne ke liye
  if (!timingSafeEqual(password, expected)) {
    return unauthorized(res);
  }

  req.admin = true;
  next();
}

function unauthorized(res) {
  res.set('WWW-Authenticate', 'Basic realm="Admin"');
  return res.status(401).json({ error: 'unauthorized' });
}

function timingSafeEqual(a, b) {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');

  // lengths different ho to pehle hi reject, par timing leak na ho
  if (bufA.length !== bufB.length) {
    // dummy compare — timing constant rakhne ke liye
    crypto.timingSafeEqual(bufB, bufB);
    return false;
  }

  return crypto.timingSafeEqual(bufA, bufB);
}
