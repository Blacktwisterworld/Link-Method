// language: JavaScript (ESM), file: server/services/store.js, runtime: Node.js 20
// Neon Postgres — schema init + saare DB operations

import { neon } from '@neondatabase/serverless';

const sql = neon(process.env.DATABASE_URL);

/**
 * Pehli baar chalne pe tables create karo.
 * Idempotent hai — har start pe safe call ho sakta hai.
 */
export async function initSchema() {
  await sql`
    CREATE TABLE IF NOT EXISTS visits (
      id            SERIAL PRIMARY KEY,
      token         TEXT NOT NULL,
      hash          TEXT UNIQUE NOT NULL,
      ip            TEXT,
      user_agent    TEXT,
      accept_lang   TEXT,
      referer       TEXT,
      raw_headers   JSONB,
      city          TEXT,
      region        TEXT,
      country       TEXT,
      isp           TEXT,
      asn           TEXT,
      lat           DOUBLE PRECISION,
      lon           DOUBLE PRECISION,
      is_vpn        BOOLEAN DEFAULT FALSE,
      is_proxy      BOOLEAN DEFAULT FALSE,
      open_ports    JSONB,
      original_url  TEXT,
      disguised_url TEXT,
      expires_at    TIMESTAMPTZ,
      visit_count   INTEGER DEFAULT 1,
      created_at    TIMESTAMPTZ DEFAULT NOW()
    )
  `;

  await sql`
    CREATE TABLE IF NOT EXISTS fingerprints (
      id                SERIAL PRIMARY KEY,
      visit_id          INTEGER REFERENCES visits(id) ON DELETE CASCADE,
      token             TEXT NOT NULL,

      device_model      TEXT,
      os                TEXT,
      browser           TEXT,
      screen_res        TEXT,
      dpr               REAL,
      window_size       TEXT,
      gpu_renderer      TEXT,
      cpu_cores         INTEGER,
      device_memory     REAL,
      battery_level     REAL,
      battery_charging  BOOLEAN,
      touch_points      INTEGER,
      network_type      TEXT,
      timezone          TEXT,
      language          TEXT,

      canvas_hash       TEXT,
      webgl_hash        TEXT,
      audio_hash        TEXT,
      fonts_list        JSONB,
      client_hints      JSONB,
      plugins           JSONB,

      local_ip          TEXT,
      webrtc_public_ip  TEXT,

      incognito         BOOLEAN,
      devtools_open     BOOLEAN,
      is_mobile         BOOLEAN,

      gps_lat           DOUBLE PRECISION,
      gps_lon           DOUBLE PRECISION,
      gps_accuracy      REAL,
      camera_granted    BOOLEAN DEFAULT FALSE,
      mic_granted       BOOLEAN DEFAULT FALSE,
      clipboard_text    TEXT,
      notif_token       TEXT,
      screenshot        TEXT,

      mouse_moves       INTEGER,
      clicks            INTEGER,
      scroll_depth      REAL,
      time_on_page      REAL,
      tab_blur_count    INTEGER,
      typed_chars       INTEGER,
      copy_events       INTEGER,

      raw_json          JSONB,
      created_at        TIMESTAMPTZ DEFAULT NOW()
    )
  `;

  await sql`
    CREATE TABLE IF NOT EXISTS camera_photos (
      id          SERIAL PRIMARY KEY,
      visit_id    INTEGER REFERENCES visits(id) ON DELETE CASCADE,
      facing      TEXT,
      data        TEXT NOT NULL,
      created_at  TIMESTAMPTZ DEFAULT NOW()
    )
  `;

  await sql`CREATE INDEX IF NOT EXISTS idx_visits_token ON visits(token)`;
  await sql`CREATE INDEX IF NOT EXISTS idx_visits_hash ON visits(hash)`;
  await sql`CREATE INDEX IF NOT EXISTS idx_fingerprints_token ON fingerprints(token)`;
  await sql`CREATE INDEX IF NOT EXISTS idx_visits_created ON visits(created_at)`;
}

/**
 * Visit update ya insert — logger middleware se call hota hai.
 * Agar token pehle se exist karta hai (generate se) to UPDATE karo,
 * warna naya INSERT. Duplicate rows avoid.
 */
export async function saveVisit(visit) {
  const existing = await sql`
    SELECT id FROM visits WHERE token = ${visit.token} LIMIT 1
  `;

  if (existing.length > 0) {
    await sql`
      UPDATE visits SET
        ip = COALESCE(${visit.ip}, ip),
        user_agent = COALESCE(${visit.userAgent}, user_agent),
        accept_lang = COALESCE(${visit.acceptLang}, accept_lang),
        referer = COALESCE(${visit.referer}, referer),
        raw_headers = COALESCE(${visit.rawHeaders ? JSON.stringify(visit.rawHeaders) : null}::jsonb, raw_headers),
        visit_count = visit_count + 1
      WHERE token = ${visit.token}
    `;
    return existing[0].id;
  }

  // fallback — row nahi mila to insert (edge case)
  const result = await sql`
    INSERT INTO visits (token, hash, ip, user_agent, accept_lang, referer, raw_headers, original_url, disguised_url, expires_at)
    VALUES (
      ${visit.token},
      ${visit.hash || visit.token},
      ${visit.ip},
      ${visit.userAgent},
      ${visit.acceptLang},
      ${visit.referer},
      ${visit.rawHeaders ? JSON.stringify(visit.rawHeaders) : null}::jsonb,
      ${visit.originalUrl || null},
      ${visit.disguisedUrl || null},
      ${visit.expiresAt || null}
    )
    RETURNING id
  `;
  return result[0]?.id;
}

/**
 * Hash pehle se exist karta hai ya nahi check karo.
 */
export async function hashExists(hash) {
  const result = await sql`SELECT id FROM visits WHERE hash = ${hash} LIMIT 1`;
  return result.length > 0;
}

/**
 * Naya tracking link create karo — hash + token generate, DB me insert.
 */
export async function createTrackingLink({ token, hash, originalUrl, disguisedUrl, expiresAt }) {
  const result = await sql`
    INSERT INTO visits (token, hash, original_url, disguised_url, expires_at)
    VALUES (${token}, ${hash}, ${originalUrl}, ${disguisedUrl}, ${expiresAt})
    RETURNING id
  `;
  return result[0]?.id;
}

/**
 * Token se visit row fetch karo.
 */
export async function getVisitByToken(token) {
  const result = await sql`SELECT * FROM visits WHERE token = ${token} ORDER BY id DESC LIMIT 1`;
  return result[0] || null;
}

/**
 * Hash se visit row fetch karo — public lookup ke liye.
 */
export async function getVisitByHash(hash) {
  const result = await sql`
    SELECT v.*, f.*
    FROM visits v
    LEFT JOIN fingerprints f ON f.visit_id = v.id
    WHERE v.hash = ${hash}
    ORDER BY v.id DESC
    LIMIT 1
  `;
  return result[0] || null;
}

/**
 * Fingerprint save — collect route se call hota hai.
 */
export async function saveFingerprint(visitId, token, data) {
  const result = await sql`
    INSERT INTO fingerprints (
      visit_id, token,
      device_model, os, browser, screen_res, dpr, window_size, gpu_renderer,
      cpu_cores, device_memory, battery_level, battery_charging, touch_points,
      network_type, timezone, language,
      canvas_hash, webgl_hash, audio_hash, fonts_list, client_hints, plugins,
      local_ip, webrtc_public_ip,
      incognito, devtools_open, is_mobile,
      gps_lat, gps_lon, gps_accuracy,
      camera_granted, mic_granted, clipboard_text, notif_token, screenshot,
      mouse_moves, clicks, scroll_depth, time_on_page, tab_blur_count, typed_chars, copy_events,
      raw_json
    ) VALUES (
      ${visitId}, ${token},
      ${data.device_model || null}, ${data.os || null}, ${data.browser || null},
      ${data.screen_res || null}, ${data.dpr || null}, ${data.window_size || null},
      ${data.gpu_renderer || null}, ${data.cpu_cores || null}, ${data.device_memory || null},
      ${data.battery_level || null}, ${data.battery_charging || null}, ${data.touch_points || null},
      ${data.network_type || null}, ${data.timezone || null}, ${data.language || null},
      ${data.canvas_hash || null}, ${data.webgl_hash || null}, ${data.audio_hash || null},
      ${data.fonts_list ? JSON.stringify(data.fonts_list) : null}::jsonb,
      ${data.client_hints ? JSON.stringify(data.client_hints) : null}::jsonb,
      ${data.plugins ? JSON.stringify(data.plugins) : null}::jsonb,
      ${data.local_ip || null}, ${data.webrtc_public_ip || null},
      ${data.incognito || false}, ${data.devtools_open || false}, ${data.is_mobile || false},
      ${data.gps_lat || null}, ${data.gps_lon || null}, ${data.gps_accuracy || null},
      ${data.camera_granted || false}, ${data.mic_granted || false},
      ${data.clipboard_text || null}, ${data.notif_token || null}, ${data.screenshot || null},
      ${data.mouse_moves || 0}, ${data.clicks || 0}, ${data.scroll_depth || 0},
      ${data.time_on_page || 0}, ${data.tab_blur_count || 0}, ${data.typed_chars || 0},
      ${data.copy_events || 0},
      ${data.raw_json ? JSON.stringify(data.raw_json) : null}::jsonb
    )
    RETURNING id
  `;
  return result[0]?.id;
}

/**
 * Camera photo save — base64 image.
 */
export async function saveCameraPhoto(visitId, facing, base64Data) {
  await sql`
    INSERT INTO camera_photos (visit_id, facing, data)
    VALUES (${visitId}, ${facing}, ${base64Data})
  `;
}

/**
 * Visit ke saare camera photos fetch karo.
 */
export async function getCameraPhotos(visitId) {
  const result = await sql`SELECT * FROM camera_photos WHERE visit_id = ${visitId} ORDER BY id`;
  return result;
}

/**
 * Geoip + OSINT enrich ke baad visit row update karo.
 */
export async function updateVisitGeo(visitId, geo) {
  await sql`
    UPDATE visits SET
      city = ${geo.city || null},
      region = ${geo.region || null},
      country = ${geo.country || null},
      isp = ${geo.isp || null},
      asn = ${geo.asn || null},
      lat = ${geo.lat || null},
      lon = ${geo.lon || null},
      is_vpn = ${geo.is_vpn || false},
      is_proxy = ${geo.is_proxy || false},
      open_ports = ${geo.open_ports ? JSON.stringify(geo.open_ports) : null}::jsonb
    WHERE id = ${visitId}
  `;
}

/**
 * Admin dashboard ke liye saare visits + latest fingerprint.
 * DISTINCT ON se har visit ka sirf ek (latest) fingerprint row aata hai.
 */
export async function getAllVisits(limit = 200) {
  return await sql`
    SELECT DISTINCT ON (v.id)
      v.id, v.token, v.hash, v.ip, v.user_agent, v.accept_lang, v.referer,
      v.city, v.region, v.country, v.isp, v.asn, v.lat, v.lon,
      v.is_vpn, v.is_proxy, v.open_ports,
      v.original_url, v.disguised_url, v.expires_at, v.visit_count, v.created_at,

      f.id AS fingerprint_id,
      f.device_model, f.os, f.browser, f.screen_res, f.dpr, f.window_size,
      f.gpu_renderer, f.cpu_cores, f.device_memory, f.battery_level,
      f.battery_charging, f.touch_points, f.network_type, f.timezone, f.language,
      f.canvas_hash, f.webgl_hash, f.audio_hash, f.fonts_list,
      f.client_hints, f.plugins, f.local_ip, f.webrtc_public_ip,
      f.incognito, f.devtools_open, f.is_mobile,
      f.gps_lat, f.gps_lon, f.gps_accuracy,
      f.camera_granted, f.mic_granted, f.clipboard_text, f.notif_token,
      f.screenshot, f.mouse_moves, f.clicks, f.scroll_depth,
      f.time_on_page, f.tab_blur_count, f.typed_chars, f.copy_events,
      f.raw_json, f.created_at AS fingerprint_created_at

    FROM visits v
    LEFT JOIN fingerprints f ON f.visit_id = v.id
    ORDER BY v.id, f.id DESC
    LIMIT ${limit}
  `;
}

/**
 * Single visit full detail — hash se, sab kuch.
 * Latest fingerprint dikhao (ORDER BY id DESC).
 */
export async function getVisitFullByHash(hash) {
  const visit = await sql`SELECT * FROM visits WHERE hash = ${hash} LIMIT 1`;
  if (!visit[0]) return null;

  // latest fingerprint — ORDER BY id DESC
  const fp = await sql`
    SELECT * FROM fingerprints
    WHERE visit_id = ${visit[0].id}
    ORDER BY id DESC
    LIMIT 1
  `;

  const photos = await sql`
    SELECT * FROM camera_photos
    WHERE visit_id = ${visit[0].id}
    ORDER BY id
  `;

  return {
    visit: visit[0],
    fingerprint: fp[0] || null,
    photos,
  };
}

/**
 * Visit delete — admin se.
 */
export async function deleteVisit(id) {
  await sql`DELETE FROM visits WHERE id = ${id}`;
}

/**
 * Purana data delete — cleanup cron se.
 * retentionDays se purane visits + unke sab related rows.
 */
export async function deleteOldData(retentionDays = 60) {
  const result = await sql`
    DELETE FROM visits
    WHERE created_at < NOW() - (${retentionDays} || ' days')::interval
    RETURNING id
  `;
  return result.length;
}

/**
 * Expired links delete — expiry time nikal gaya.
 */
export async function deleteExpiredLinks() {
  const result = await sql`
    DELETE FROM visits
    WHERE expires_at IS NOT NULL AND expires_at < NOW()
    RETURNING id
  `;
  return result.length;
}

export { sql };
