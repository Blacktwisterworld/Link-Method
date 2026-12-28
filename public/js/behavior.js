// language: JavaScript (ESM), file: public/js/behavior.js, runtime: browser
// Mouse, scroll, clicks, tab focus, idle time tracking

/**
 * Behavior tracking start karo.
 * Returns object with getSummary() method — collected data.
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

  const startedAt = Date.now();
  let lastMouseMove = 0;
  let maxScroll = 0;

  // mouse/touch movement — throttled (500ms)
  const onMove = () => {
    const now = Date.now();
    if (now - lastMouseMove < 500) return;
    lastMouseMove = now;
    data.mouse_moves++;
  };
  window.addEventListener('mousemove', onMove, { passive: true });
  window.addEventListener('touchmove', onMove, { passive: true });

  // clicks / taps
  const onClick = () => {
    data.clicks++;
  };
  window.addEventListener('click', onClick, { passive: true });
  window.addEventListener('touchstart', onClick, { passive: true });

  // scroll depth — max percentage
  const onScroll = () => {
    const doc = document.documentElement;
    const scrollTop = window.scrollY || doc.scrollTop;
    const scrollHeight = doc.scrollHeight - doc.clientHeight;
    if (scrollHeight <= 0) return;
    const pct = Math.min(100, Math.round((scrollTop / scrollHeight) * 100));
    if (pct > maxScroll) maxScroll = pct;
  };
  window.addEventListener('scroll', onScroll, { passive: true });

  // tab focus/blur — victim ne app switch kiya ya nahi
  const onBlur = () => {
    data.tab_blur_count++;
  };
  window.addEventListener('blur', onBlur);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) data.tab_blur_count++;
  });

  // typing — form inputs pe
  const onKeyDown = (e) => {
    if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) {
      data.typed_chars++;
    }
  };
  document.addEventListener('keydown', onKeyDown, { passive: true });

  // copy events
  const onCopy = () => {
    data.copy_events++;
  };
  document.addEventListener('copy', onCopy, { passive: true });

  /**
   * Summary return karo — time_on_page + scroll_depth update karke.
   */
  function getSummary() {
    data.time_on_page = Math.round((Date.now() - startedAt) / 1000);
    data.scroll_depth = maxScroll;
    return { ...data };
  }

  return { getSummary };
}
