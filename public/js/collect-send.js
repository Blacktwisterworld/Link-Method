// language: JavaScript (ESM), file: public/js/collect-send.js, runtime: browser
// Fingerprint data send — fingerprint beacon se, photos fetch keepalive se

/**
 * Saara data send karo.
 * - Fingerprint JSON chhota hai → sendBeacon se (guaranteed redirect pe)
 * - Photos bade hain → fetch keepalive se, retry ke saath
 */
export async function sendAll(token, payload) {
  const { photos, ...rest } = payload;

  // main fingerprint JSON — chhota, beacon se
  const mainBody = JSON.stringify({
    token,
    fingerprint: rest.fingerprint || {},
  });

  const mainSent = sendBeaconSafe('/api/collect', mainBody);

  if (!mainSent) {
    await fetchKeepalive('/api/collect', mainBody);
  }

  // photos alag — fetch keepalive + retry, beacon nahi
  if (Array.isArray(photos) && photos.length > 0) {
    await sendPhotos(token, photos);
  }

  return true;
}

/**
 * Photos bhejo — fetch keepalive se, retry ke saath.
 * Beacon se nahi bhejenge — 64KB limit ki wajah se fail hota hai.
 */
async function sendPhotos(token, photos) {
  for (const photo of photos) {
    if (!photo || !photo.data) continue;

    const photoBody = JSON.stringify({
      token,
      facing: photo.facing || 'unknown',
      data: photo.data,
    });

    // 3 baar retry — network flaky ho to bhi try karo
    let ok = false;
    for (let attempt = 1; attempt <= 3; attempt++) {
      ok = await fetchKeepalive('/api/collect/photo', photoBody);
      if (ok) break;
      await sleep(300 * attempt);
    }

    if (!ok) {
      console.warn(`[collect-send] photo failed after 3 attempts, facing=${photo.facing}`);
    }
  }
}

/**
 * sendBeacon safe wrapper — Blob ke saath, application/json content-type.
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
 * fetch keepalive — page unload pe bhi chalta hai.
 * Returns true/false based on HTTP status.
 */
async function fetchKeepalive(url, body) {
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body,
      keepalive: true,
    });
    return res.ok || res.status === 204;
  } catch (err) {
    console.error('[collect-send] fetch failed:', err.message);
    return false;
  }
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}
