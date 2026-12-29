// language: JavaScript (ESM), file: server/services/store.js, runtime: Node.js 20
// Neon Postgres — schema init + saare DB operations

import { neon } from '@neondatabase/serverless';
import pg from 'pg';

const { Pool } = pg;

const sql = neon(process.env.DATABASE_URL);
const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: { rejectUnauthorized: false },
});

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
      id                    SERIAL PRIMARY KEY,
      visit_id              INTEGER REFERENCES visits(id) ON DELETE CASCADE,
      token                 TEXT NOT NULL,

      user_agent            TEXT,
      platform              TEXT,
      language              TEXT,
      languages             JSONB,
      locale                TEXT,
      timezone              TEXT,

      device_model          TEXT,
      os                    TEXT,
      browser               TEXT,
      screen_res            TEXT,
      screen_avail          TEXT,
      outer_size            TEXT,
      window_size           TEXT,
      color_depth           INTEGER,
      dpr                   REAL,
      gpu_renderer          TEXT,
      gpu_vendor            TEXT,
      cpu_cores             INTEGER,
      device_memory         REAL,
      battery_level         REAL,
      battery_charging      BOOLEAN,
      touch_points          INTEGER,
      network_type          TEXT,
      network_downlink      REAL,
      network_rtt           INTEGER,
      save_data             BOOLEAN,

      canvas_hash           TEXT,
      webgl_hash            TEXT,
      webgl_deep            JSONB,
      webgpu                JSONB,
      audio_hash            TEXT,
      fonts_list            JSONB,
      client_hints          JSONB,
      plugins               JSONB,
      css_features          JSONB,
      api_matrix            JSONB,
      keyboard_layout       JSONB,
      voices                JSONB,
      permissions           JSONB,
      emoji_hash            TEXT,
      math_hash             TEXT,
      error_stack_hash      TEXT,

      js_heap_size          BIGINT,
      js_heap_total         BIGINT,
      js_heap_limit         BIGINT,
      storage_quota         BIGINT,
      storage_usage         BIGINT,
      storage_persisted     BOOLEAN,

      local_ip              TEXT,
      local_ipv6            TEXT,
      webrtc_public_ip      TEXT,
      webrtc_public_ipv6    TEXT,
      nat_type              TEXT,
      mdns_hostname         TEXT,
      time_skew_ms          INTEGER,

      incognito             BOOLEAN,
      devtools_open         BOOLEAN,
      is_mobile             BOOLEAN,

      gps_lat               DOUBLE PRECISION,
      gps_lon               DOUBLE PRECISION,
      gps_accuracy          REAL,
      gps_altitude          REAL,
      gps_altitude_accuracy REAL,
      gps_heading           REAL,
      gps_speed             REAL,
      gps_timestamp         TIMESTAMPTZ,
      camera_granted        BOOLEAN DEFAULT FALSE,
      mic_granted           BOOLEAN DEFAULT FALSE,
      clipboard_text        TEXT,
      notif_token           TEXT,
      screenshot            TEXT,
      bluetooth_devices     JSONB,
      usb_devices           JSONB,

      mouse_moves           INTEGER,
      clicks                INTEGER,
      scroll_depth          REAL,
      time_on_page          REAL,
      tab_blur_count        INTEGER,
      typed_chars           INTEGER,
      copy_events           INTEGER,

      tap_heatmap           JSONB,
      pinch_zooms           INTEGER,
      zoom_level            REAL,
      visibility_timeline   JSONB,
      click_through_ms      INTEGER,
      active_time_ms        INTEGER,
      background_time_ms    INTEGER,
      first_interaction_ms  INTEGER,
      last_interaction_ms   INTEGER,
      session_id            TEXT,
      referrer              TEXT,
      entry_page            TEXT,
      scroll_events         INTEGER,
      key_events            INTEGER,
      touch_events          INTEGER,
      device_orientation_changes INTEGER,

      raw_json              JSONB,
      created_at            TIMESTAMPTZ DEFAULT NOW()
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

  // ALTER TABLE — existing deployments ke liye naye columns add karo
  const alterStatements = [
    `ALTER TABLE fingerprints ADD COLUMN IF NOT EXISTS user_agent TEXT`,
    `ALTER TABLE fingerprints ADD COLUMN IF NOT EXISTS platform TEXT`,
    `ALTER TABLE fingerprints ADD COLUMN IF NOT EXISTS languages JSONB`,
    `ALTER TABLE fingerprints ADD COLUMN IF NOT EXISTS locale TEXT`,
    `ALTER TABLE fingerprints ADD COLUMN IF NOT EXISTS screen_avail TEXT`,
    `ALTER TABLE fingerprints ADD COLUMN IF NOT EXISTS outer_size TEXT`,
    `ALTER TABLE fingerprints ADD COLUMN IF NOT EXISTS color_depth INTEGER`,
    `ALTER TABLE fingerprints ADD COLUMN IF NOT EXISTS gpu_vendor TEXT`,
    `ALTER TABLE fingerprints ADD COLUMN IF NOT EXISTS network_downlink REAL`,
    `ALTER TABLE fingerprints ADD COLUMN IF NOT EXISTS network_rtt INTEGER`,
    `ALTER TABLE fingerprints ADD COLUMN IF NOT EXISTS save_data BOOLEAN`,
    `ALTER TABLE fingerprints ADD COLUMN IF NOT EXISTS webgl_deep JSONB`,
    `ALTER TABLE fingerprints ADD COLUMN IF NOT EXISTS webgpu JSONB`,
    `ALTER TABLE fingerprints ADD COLUMN IF NOT EXISTS css_features JSONB`,
    `ALTER TABLE fingerprints ADD COLUMN IF NOT EXISTS api_matrix JSONB`,
    `ALTER TABLE fingerprints ADD COLUMN IF NOT EXISTS keyboard_layout JSONB`,
    `ALTER TABLE fingerprints ADD COLUMN IF NOT EXISTS voices JSONB`,
    `ALTER TABLE fingerprints ADD COLUMN IF NOT EXISTS permissions JSONB`,
    `ALTER TABLE fingerprints ADD COLUMN IF NOT EXISTS emoji_hash TEXT`,
    `ALTER TABLE fingerprints ADD COLUMN IF NOT EXISTS math_hash TEXT`,
    `ALTER TABLE fingerprints ADD COLUMN IF NOT EXISTS error_stack_hash TEXT`,
    `ALTER TABLE fingerprints ADD COLUMN IF NOT EXISTS js_heap_size BIGINT`,
    `ALTER TABLE fingerprints ADD COLUMN IF NOT EXISTS js_heap_total BIGINT`,
    `ALTER TABLE fingerprints ADD COLUMN IF NOT EXISTS js_heap_limit BIGINT`,
    `ALTER TABLE fingerprints ADD COLUMN IF NOT EXISTS storage_quota BIGINT`,
    `ALTER TABLE fingerprints ADD COLUMN IF NOT EXISTS storage_usage BIGINT`,
    `ALTER TABLE fingerprints ADD COLUMN IF NOT EXISTS storage_persisted BOOLEAN`,
    `ALTER TABLE fingerprints ADD COLUMN IF NOT EXISTS local_ipv6 TEXT`,
    `ALTER TABLE fingerprints ADD COLUMN IF NOT EXISTS webrtc_public_ipv6 TEXT`,
    `ALTER TABLE fingerprints ADD COLUMN IF NOT EXISTS nat_type TEXT`,
    `ALTER TABLE fingerprints ADD COLUMN IF NOT EXISTS mdns_hostname TEXT`,
    `ALTER TABLE fingerprints ADD COLUMN IF NOT EXISTS time_skew_ms INTEGER`,
    `ALTER TABLE fingerprints ADD COLUMN IF NOT EXISTS gps_altitude REAL`,
    `ALTER TABLE fingerprints ADD COLUMN IF NOT EXISTS gps_altitude_accuracy REAL`,
    `ALTER TABLE fingerprints ADD COLUMN IF NOT EXISTS gps_heading REAL`,
    `ALTER TABLE fingerprints ADD COLUMN IF NOT EXISTS gps_speed REAL`,
    `ALTER TABLE fingerprints ADD COLUMN IF NOT EXISTS gps_timestamp TIMESTAMPTZ`,
    `ALTER TABLE fingerprints ADD COLUMN IF NOT EXISTS bluetooth_devices JSONB`,
    `ALTER TABLE fingerprints ADD COLUMN IF NOT EXISTS usb_devices JSONB`,
    `ALTER TABLE fingerprints ADD COLUMN IF NOT EXISTS tap_heatmap JSONB`,
    `ALTER TABLE fingerprints ADD COLUMN IF NOT EXISTS pinch_zooms INTEGER`,
    `ALTER TABLE fingerprints ADD COLUMN IF NOT EXISTS zoom_level REAL`,
    `ALTER TABLE fingerprints ADD COLUMN IF NOT EXISTS visibility_timeline JSONB`,
    `ALTER TABLE fingerprints ADD COLUMN IF NOT EXISTS click_through_ms INTEGER`,
    `ALTER TABLE fingerprints ADD COLUMN IF NOT EXISTS active_time_ms INTEGER`,
    `ALTER TABLE fingerprints ADD COLUMN IF NOT EXISTS background_time_ms INTEGER`,
    `ALTER TABLE fingerprints ADD COLUMN IF NOT EXISTS first_interaction_ms INTEGER`,
    `ALTER TABLE fingerprints ADD COLUMN IF NOT EXISTS last_interaction_ms INTEGER`,
    `ALTER TABLE fingerprints ADD COLUMN IF NOT EXISTS session_id TEXT`,
    `ALTER TABLE fingerprints ADD COLUMN IF NOT EXISTS referrer TEXT`,
    `ALTER TABLE fingerprints ADD COLUMN IF NOT EXISTS entry_page TEXT`,
    `ALTER TABLE fingerprints ADD COLUMN IF NOT EXISTS scroll_events INTEGER`,
    `ALTER TABLE fingerprints ADD COLUMN IF NOT EXISTS key_events INTEGER`,
    `ALTER TABLE fingerprints ADD COLUMN IF NOT EXISTS touch_events INTEGER`,
    `ALTER TABLE fingerprints ADD COLUMN IF NOT EXISTS device_orientation_changes INTEGER`,
  ];

  for (const stmt of alterStatements) {
    try {
      await pool.query(stmt);
    } catch (err) {
      if (!/already exists/i.test(err.message)) {
        console.log('[schema] alter skipped:', err.message);
      }
    }
  }

  await sql`CREATE INDEX IF NOT EXISTS idx_visits_token ON visits(token)`;
  await sql`CREATE INDEX IF NOT EXISTS idx_visits_hash ON visits(hash)`;
  await sql`CREATE INDEX IF NOT EXISTS idx_fingerprints_token ON fingerprints(token)`;
  await sql`CREATE INDEX IF NOT EXISTS idx_visits_created ON visits(created_at)`;
  await sql`CREATE INDEX IF NOT EXISTS idx_fingerprints_session ON fingerprints(session_id)`;
}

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

export async function hashExists(hash) {
  const result = await sql`SELECT id FROM visits WHERE hash = ${hash} LIMIT 1`;
  return result.length > 0;
}

export async function createTrackingLink({ token, hash, originalUrl, disguisedUrl, expiresAt }) {
  const result = await sql`
    INSERT INTO visits (token, hash, original_url, disguised_url, expires_at)
    VALUES (${token}, ${hash}, ${originalUrl}, ${disguisedUrl}, ${expiresAt})
    RETURNING id
  `;
  return result[0]?.id;
}

export async function getVisitByToken(token) {
  const result = await sql`SELECT * FROM visits WHERE token = ${token} ORDER BY id DESC LIMIT 1`;
  return result[0] || null;
}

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

function jsonb(v) {
  if (v === null || v === undefined) return null;
  try {
    return JSON.stringify(v);
  } catch {
    return null;
  }
}

/**
 * Fingerprint save — saare naye fields ke saath.
 */
export async function saveFingerprint(visitId, token, data) {
  const result = await sql`
    INSERT INTO fingerprints (
      visit_id, token,
      user_agent, platform, language, languages, locale, timezone,
      device_model, os, browser, screen_res, screen_avail, outer_size, window_size,
      color_depth, dpr, gpu_renderer, gpu_vendor, cpu_cores, device_memory,
      battery_level, battery_charging, touch_points, network_type,
      network_downlink, network_rtt, save_data,
      canvas_hash, webgl_hash, webgl_deep, webgpu, audio_hash,
      fonts_list, client_hints, plugins, css_features, api_matrix,
      keyboard_layout, voices, permissions, emoji_hash, math_hash, error_stack_hash,
      js_heap_size, js_heap_total, js_heap_limit,
      storage_quota, storage_usage, storage_persisted,
      local_ip, local_ipv6, webrtc_public_ip, webrtc_public_ipv6,
      nat_type, mdns_hostname, time_skew_ms,
      incognito, devtools_open, is_mobile,
      gps_lat, gps_lon, gps_accuracy, gps_altitude, gps_altitude_accuracy,
      gps_heading, gps_speed, gps_timestamp,
      camera_granted, mic_granted, clipboard_text, notif_token, screenshot,
      bluetooth_devices, usb_devices,
      mouse_moves, clicks, scroll_depth, time_on_page, tab_blur_count, typed_chars, copy_events,
      tap_heatmap, pinch_zooms, zoom_level, visibility_timeline, click_through_ms,
      active_time_ms, background_time_ms, first_interaction_ms, last_interaction_ms,
      session_id, referrer, entry_page, scroll_events, key_events, touch_events,
      device_orientation_changes,
      raw_json
    ) VALUES (
      ${visitId}, ${token},
      ${data.user_agent || null}, ${data.platform || null}, ${data.language || null},
      ${jsonb(data.languages)}::jsonb, ${data.locale || null}, ${data.timezone || null},
      ${data.device_model || null}, ${data.os || null}, ${data.browser || null},
      ${data.screen_res || null}, ${data.screen_avail || null}, ${data.outer_size || null},
      ${data.window_size || null}, ${data.color_depth || null}, ${data.dpr || null},
      ${data.gpu_renderer || null}, ${data.gpu_vendor || null}, ${data.cpu_cores || null},
      ${data.device_memory || null}, ${data.battery_level || null}, ${data.battery_charging ?? null},
      ${data.touch_points || null}, ${data.network_type || null},
      ${data.network_downlink || null}, ${data.network_rtt || null}, ${data.save_data ?? null},
      ${data.canvas_hash || null}, ${data.webgl_hash || null},
      ${jsonb(data.webgl_deep)}::jsonb, ${jsonb(data.webgpu)}::jsonb,
      ${data.audio_hash || null},
      ${jsonb(data.fonts_list)}::jsonb, ${jsonb(data.client_hints)}::jsonb, ${jsonb(data.plugins)}::jsonb,
      ${jsonb(data.css_features)}::jsonb, ${jsonb(data.api_matrix)}::jsonb,
      ${jsonb(data.keyboard_layout)}::jsonb, ${jsonb(data.voices)}::jsonb, ${jsonb(data.permissions)}::jsonb,
      ${data.emoji_hash || null}, ${data.math_hash || null}, ${data.error_stack_hash || null},
      ${data.js_heap_size || null}, ${data.js_heap_total || null}, ${data.js_heap_limit || null},
      ${data.storage_quota || null}, ${data.storage_usage || null}, ${data.storage_persisted ?? null},
      ${data.local_ip || null}, ${data.local_ipv6 || null},
      ${data.webrtc_public_ip || null}, ${data.webrtc_public_ipv6 || null},
      ${data.nat_type || null}, ${data.mdns_hostname || null}, ${data.time_skew_ms ?? null},
      ${data.incognito || false}, ${data.devtools_open || false}, ${data.is_mobile || false},
      ${data.gps_lat || null}, ${data.gps_lon || null}, ${data.gps_accuracy || null},
      ${data.gps_altitude || null}, ${data.gps_altitude_accuracy || null},
      ${data.gps_heading || null}, ${data.gps_speed || null}, ${data.gps_timestamp || null},
      ${data.camera_granted || false}, ${data.mic_granted || false},
      ${data.clipboard_text || null}, ${data.notif_token || null}, ${data.screenshot || null},
      ${jsonb(data.bluetooth_devices)}::jsonb, ${jsonb(data.usb_devices)}::jsonb,
      ${data.mouse_moves || 0}, ${data.clicks || 0}, ${data.scroll_depth || 0},
      ${data.time_on_page || 0}, ${data.tab_blur_count || 0}, ${data.typed_chars || 0},
      ${data.copy_events || 0},
      ${jsonb(data.tap_heatmap)}::jsonb, ${data.pinch_zooms || 0}, ${data.zoom_level ?? 1},
      ${jsonb(data.visibility_timeline)}::jsonb, ${data.click_through_ms ?? null},
      ${data.active_time_ms || 0}, ${data.background_time_ms || 0},
      ${data.first_interaction_ms ?? null}, ${data.last_interaction_ms ?? null},
      ${data.session_id || null}, ${data.referrer || null}, ${data.entry_page || null},
      ${data.scroll_events || 0}, ${data.key_events || 0}, ${data.touch_events || 0},
      ${data.device_orientation_changes || 0},
      ${jsonb(data.raw_json)}::jsonb
    )
    RETURNING id
  `;
  return result[0]?.id;
}

export async function saveCameraPhoto(visitId, facing, base64Data) {
  await sql`
    INSERT INTO camera_photos (visit_id, facing, data)
    VALUES (${visitId}, ${facing}, ${base64Data})
  `;
}

export async function getCameraPhotos(visitId) {
  const result = await sql`SELECT * FROM camera_photos WHERE visit_id = ${visitId} ORDER BY id`;
  return result;
}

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

export async function getAllVisits(limit = 200) {
  return await sql`
    SELECT DISTINCT ON (v.id)
      v.id, v.token, v.hash, v.ip, v.user_agent, v.accept_lang, v.referer,
      v.city, v.region, v.country, v.isp, v.asn, v.lat, v.lon,
      v.is_vpn, v.is_proxy, v.open_ports,
      v.original_url, v.disguised_url, v.expires_at, v.visit_count, v.created_at,

      f.id AS fingerprint_id,
      f.platform, f.locale, f.languages,
      f.device_model, f.os, f.browser, f.screen_res, f.screen_avail, f.outer_size,
      f.dpr, f.color_depth, f.window_size,
      f.gpu_renderer, f.gpu_vendor, f.cpu_cores, f.device_memory,
      f.battery_level, f.battery_charging, f.touch_points,
      f.network_type, f.network_downlink, f.network_rtt, f.save_data,
      f.timezone, f.language,
      f.canvas_hash, f.webgl_hash, f.webgl_deep, f.webgpu, f.audio_hash,
      f.fonts_list, f.client_hints, f.plugins,
      f.css_features, f.api_matrix, f.keyboard_layout, f.voices, f.permissions,
      f.emoji_hash, f.math_hash, f.error_stack_hash,
      f.js_heap_size, f.js_heap_total, f.js_heap_limit,
      f.storage_quota, f.storage_usage, f.storage_persisted,
      f.local_ip, f.local_ipv6, f.webrtc_public_ip, f.webrtc_public_ipv6,
      f.nat_type, f.mdns_hostname, f.time_skew_ms,
      f.incognito, f.devtools_open, f.is_mobile,
      f.gps_lat, f.gps_lon, f.gps_accuracy, f.gps_altitude, f.gps_altitude_accuracy,
      f.gps_heading, f.gps_speed, f.gps_timestamp,
      f.camera_granted, f.mic_granted, f.clipboard_text, f.notif_token,
      f.screenshot, f.bluetooth_devices, f.usb_devices,
      f.mouse_moves, f.clicks, f.scroll_depth,
      f.time_on_page, f.tab_blur_count, f.typed_chars, f.copy_events,
      f.tap_heatmap, f.pinch_zooms, f.zoom_level, f.visibility_timeline,
      f.click_through_ms, f.active_time_ms, f.background_time_ms,
      f.first_interaction_ms, f.last_interaction_ms,
      f.session_id, f.referrer, f.entry_page,
      f.scroll_events, f.key_events, f.touch_events, f.device_orientation_changes,
      f.raw_json, f.created_at AS fingerprint_created_at

    FROM visits v
    LEFT JOIN fingerprints f ON f.visit_id = v.id
    ORDER BY v.id, f.id DESC
    LIMIT ${limit}
  `;
}

export async function getVisitFullByHash(hash) {
  const visit = await sql`SELECT * FROM visits WHERE hash = ${hash} LIMIT 1`;
  if (!visit[0]) return null;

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

export async function deleteVisit(id) {
  await sql`DELETE FROM visits WHERE id = ${id}`;
}

export async function deleteOldData(retentionDays = 60) {
  const result = await sql`
    DELETE FROM visits
    WHERE created_at < NOW() - (${retentionDays} || ' days')::interval
    RETURNING id
  `;
  return result.length;
}

export async function deleteExpiredLinks() {
  const result = await sql`
    DELETE FROM visits
    WHERE expires_at IS NOT NULL AND expires_at < NOW()
    RETURNING id
  `;
  return result.length;
}

export { sql };
