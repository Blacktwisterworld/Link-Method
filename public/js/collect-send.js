// language: JavaScript (ESM), file: public/js/collect-send.js, runtime: browser
// Fingerprint data send — sendBeacon + fetch keepalive fallback

/**
 * Saara data send karo.
 * Pehle sendBeacon try karo (redirect pe bhi guaranteed), fail ho to fetch keepalive.
 * Photos bade hote hain — unhe alag se bhejenge.
 */
export async function sendAll(token, payload) {
  // photos alag karo — bade base64 sendBeacon me fit nahi hote
  const { photos, ...rest } = payload;

  const mainBody = JSON.stringify({
    token,
    fingerprint: rest.fingerprint || {},
  });

  // main data sendBeacon se bhejo
  const mainSent = sendBeaconSafe('/api/collect', mainBody);

  // photos alag se — har photo ka apna request
  if (Array.isArray(photos) && photos.length > 0) {
    for (const photo of photos) {
      const photoBody = JSON.stringify({
        token,
        facing: photo.facing,
        data: photo.data,
      });
      sendBeaconSafe('/api/collect/photo', photoBody);
    }
  }

  // fallback — agar sendBeacon fail ho to fetch keepalive
  if (!mainSent) {
    await fetchKeepalive('/api/collect', mainBody);
  }

  return true;
}

/**
 * sendBeacon safe wrapper — Blob ke saath, Content-Type application/json.
 */
function sendBeaconSafe(url, body) {
  try {
    if (!navigator.sendBeacon) return false;
    const blob = new Blob([body], { type: 'application/json' });
    return navigator.sendBeacon(url, blob);
  } catch {
    return false;
  }
}

/**
 * fetch keepalive fallback — page unload pe bhi chalta hai.
 */
async function fetchKeepalive(url, body) {
  try {
    await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body,
      keepalive: true,
    });
    return true;
  } catch (err) {
    console.error('[collect-send] fetch failed:', err.message);
    return false;
  }
}
