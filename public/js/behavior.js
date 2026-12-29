// language: JavaScript (ESM), file: public/js/behavior.js, runtime: browser
// Mouse, scroll, clicks, tab focus, idle, tap heatmap, pinch/zoom, visibility timeline

/**
 * Behavior tracking start karo.
 * Returns object with getSummary() + getRealtime() methods.
 */
export function startBehaviorTracking() {
  const data = {
    mouse_moves: 0,
    clicks: 0,
    scroll_depth: 0,
    time_on_page: 0,
    tab_blur_count: 0,
    typed_chars: 0,
    copy_events: 0,
  };

  // extended fields
  const extended = {
    tap_heatmap: [],          // [{x, y, t}]
    pinch_zooms: 0,
    zoom_level: 1,
    visibility_timeline: [],  // [{state, t}]
    click_through_ms: null,   // link open se pehle tap tak
    active_time_ms: 0,
    background_time_ms: 0,
    first_interaction_ms: null,
    last_interaction_ms: null,
    session_id: null,
    referrer: document.referrer || null,
    entry_page: location.pathname + location.search,
    scroll_events: 0,
    key_events: 0,
    touch_events: 0,
    device_orientation_changes: 0,
  };

  const startedAt = Date.now();
  let lastMouseMove = 0;
  let maxScroll = 0;
  let lastInteraction = startedAt;
  let firstInteraction = null;
  let hiddenAt = null;

  // session id — sessionStorage se reuse (same tab me same session)
  try {
    let sid = sessionStorage.getItem('pt_sid');
    if (!sid) {
      sid = Array.from(crypto.getRandomValues(new Uint8Array(8)))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');
      sessionStorage.setItem('pt_sid', sid);
    }
    extended.session_id = sid;
  } catch {
    extended.session_id = null;
  }

  // ---- interaction helper ----
  const recordInteraction = () => {
    const now = Date.now();
    lastInteraction = now;
    if (firstInteraction === null) {
      firstInteraction = now;
      extended.first_interaction_ms = now - startedAt;
    }
    extended.last_interaction_ms = now - startedAt;
  };

  // ---- mouse / touch move ----
  const onMove = (e) => {
    const now = Date.now();
    if (now - lastMouseMove < 500) return;
    lastMouseMove = now;
    data.mouse_moves++;
    recordInteraction();
  };
  window.addEventListener('mousemove', onMove, { passive: true });

  // ---- touch move + tap heatmap ----
  const onTouchMove = (e) => {
    data.mouse_moves++;
    extended.touch_events++;
    recordInteraction();

    // pinch zoom detect — 2 fingers
    if (e.touches && e.touches.length === 2) {
      extended.pinch_zooms++;
    }
  };
  window.addEventListener('touchmove', onTouchMove, { passive: true });

  // ---- clicks + tap heatmap ----
  const onClick = (e) => {
    data.clicks++;
    recordInteraction();

    const x = e.clientX ?? e.pageX ?? 0;
    const y = e.clientY ?? e.pageY ?? 0;

    // heatmap — max 100 points (memory safe)
    if (extended.tap_heatmap.length < 100) {
      extended.tap_heatmap.push({
        x: Math.round(x),
        y: Math.round(y),
        t: Date.now() - startedAt,
      });
    }

    // click-through timing — pehla click jab link khulne wala ho
    if (extended.click_through_ms === null) {
      extended.click_through_ms = Date.now() - startedAt;
    }
  };
  window.addEventListener('click', onClick, { passive: true });

  // touchstart — tap
  const onTouchStart = (e) => {
    extended.touch_events++;
    recordInteraction();

    if (e.touches && e.touches.length === 1) {
      const t = e.touches[0];
      if (extended.tap_heatmap.length < 100) {
        extended.tap_heatmap.push({
          x: Math.round(t.clientX),
          y: Math.round(t.clientY),
          t: Date.now() - startedAt,
        });
      }
    }

    // pinch start
    if (e.touches && e.touches.length === 2) {
      extended.pinch_zooms++;
    }
  };
  window.addEventListener('touchstart', onTouchStart, { passive: true });

  // ---- scroll ----
  const onScroll = () => {
    extended.scroll_events++;
    const doc = document.documentElement;
    const scrollTop = window.scrollY || doc.scrollTop;
    const scrollHeight = doc.scrollHeight - doc.clientHeight;
    if (scrollHeight <= 0) return;
    const pct = Math.min(100, Math.round((scrollTop / scrollHeight) * 100));
    if (pct > maxScroll) maxScroll = pct;
    recordInteraction();
  };
  window.addEventListener('scroll', onScroll, { passive: true });

  // ---- wheel zoom (desktop) ----
  const onWheel = (e) => {
    if (e.ctrlKey) {
      extended.zoom_level = Math.round((extended.zoom_level + (e.deltaY < 0 ? 0.1 : -0.1)) * 100) / 100;
      extended.zoom_level = Math.max(0.25, Math.min(5, extended.zoom_level));
    }
  };
  window.addEventListener('wheel', onWheel, { passive: true });

  // ---- visibility timeline ----
  const pushVisibility = (state) => {
    const now = Date.now();
    extended.visibility_timeline.push({ state, t: now - startedAt });

    // max 50 entries
    if (extended.visibility_timeline.length > 50) {
      extended.visibility_timeline.shift();
    }

    if (state === 'hidden') {
      hiddenAt = now;
      data.tab_blur_count++;
    } else if (state === 'visible' && hiddenAt !== null) {
      extended.background_time_ms += now - hiddenAt;
      hiddenAt = null;
    }
  };

  document.addEventListener('visibilitychange', () => {
    pushVisibility(document.hidden ? 'hidden' : 'visible');
  });

  window.addEventListener('blur', () => {
    pushVisibility('blur');
  });
  window.addEventListener('focus', () => {
    pushVisibility('focus');
  });

  // ---- typing ----
  const onKeyDown = (e) => {
    extended.key_events++;
    if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) {
      data.typed_chars++;
    }
    recordInteraction();
  };
  document.addEventListener('keydown', onKeyDown, { passive: true });

  // ---- copy events ----
  const onCopy = () => {
    data.copy_events++;
    recordInteraction();
  };
  document.addEventListener('copy', onCopy, { passive: true });

  // ---- orientation change ----
  window.addEventListener('orientationchange', () => {
    extended.device_orientation_changes++;
  });

  /**
   * Summary return karo — finalize all fields.
   */
  function getSummary() {
    const now = Date.now();
    const totalTime = Math.round((now - startedAt) / 1000);

    // active time = total - background
    const background = extended.background_time_ms + (hiddenAt !== null ? now - hiddenAt : 0);

    data.time_on_page = totalTime;
    data.scroll_depth = maxScroll;

    extended.active_time_ms = Math.round((now - startedAt) - background);
    extended.background_time_ms = Math.round(background);

    // if still hidden, don't double-count
    return {
      ...data,
      ...extended,
    };
  }

  /**
   * Realtime snapshot — sendBeacon se pehle call kar sakte ho.
   * Full summary + current state.
   */
  function getRealtime() {
    const now = Date.now();
    return {
      elapsed_ms: now - startedAt,
      active_ms: now - startedAt - extended.background_time_ms,
      is_visible: !document.hidden,
      last_interaction_ms: extended.last_interaction_ms,
    };
  }

  return { getSummary, getRealtime };
}
