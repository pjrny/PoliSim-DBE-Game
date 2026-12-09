/* ============================================================================
   PoliSim-DBE vNext — Live Bottom-Right Feed (E18)
   Presentation-only wall-clock scheduler. Zero simulation effect.
   Pause/filter controls, reduced-motion, mobile handling.
   Bounded DOM/memory. Deterministic equivalence (feed on/off same state).
   ========================================================================== */
(function (root, factory) {
  var M = factory(root);
  root.LIVE_FEED = M;
  if (typeof module !== 'undefined' && module.exports) module.exports = M;
})(typeof window !== 'undefined' ? window : globalThis, function (root) {
  'use strict';

  /* ---- config ---- */
  var CONFIG = {
    maxItems: 120,          // bounded DOM
    intervalMs: 3500,       // wall-clock tick
    mobileIntervalMs: 5000,
    reducedMotionIntervalMs: 8000,
    filterDefaults: { hist: true, social: true, alert: true, event: true, react: true }
  };

  /* ---- feed state (never touches game state) ---- */
  var feedState = {
    running: false,
    paused: false,
    timer: null,
    items: [],              // {id, turn, lane, text, ts}
    filters: Object.assign({}, CONFIG.filterDefaults),
    unread: 0,
    reducedMotion: false,
    isMobile: false
  };

  function now() { return Date.now(); }

  /* ---- push an item (called by UI after engine advanceTurn) ---- */
  function push(st, item) {
    if (!item || !item.lane) return;
    var rec = {
      id: 'f_' + (st.turn || 0) + '_' + item.lane + '_' + feedState.items.length,
      turn: st.turn || 0,
      lane: item.lane,
      text: String(item.text || ''),
      ts: now()
    };
    feedState.items.push(rec);
    if (feedState.items.length > CONFIG.maxItems) {
      feedState.items = feedState.items.slice(-CONFIG.maxItems);
    }
    feedState.unread++;
    return rec;
  }

  /* ---- push multiple items from engine log ---- */
  function pushTurn(st) {
    if (!st || !st.newsLog || !st.newsLog.length) return;
    // only push items from the current turn that haven't been pushed yet
    var lastTurn = feedState.items.length ? feedState.items[feedState.items.length - 1].turn : -1;
    st.newsLog.forEach(function (n) {
      if (n.turn > lastTurn) push(st, n);
    });
    // also push pendingLog items as alerts
    if (st.pendingLog && st.pendingLog.length) {
      st.pendingLog.forEach(function (t) {
        push(st, { lane: 'alert', text: t });
      });
    }
  }

  /* ---- start the wall-clock scheduler ---- */
  function start() {
    if (feedState.running) return;
    feedState.running = true;
    tick();
  }

  /* ---- stop ---- */
  function stop() {
    feedState.running = false;
    if (feedState.timer) { clearTimeout(feedState.timer); feedState.timer = null; }
  }

  /* ---- pause / resume ---- */
  function pause() { feedState.paused = true; }
  function resume() { feedState.paused = false; }
  function togglePause() { feedState.paused = !feedState.paused; return feedState.paused; }

  /* ---- set filter ---- */
  function setFilter(lane, on) {
    feedState.filters[lane] = !!on;
  }

  /* ---- reduced motion ---- */
  function setReducedMotion(on) {
    feedState.reducedMotion = !!on;
  }

  /* ---- detect mobile ---- */
  function detectMobile() {
    feedState.isMobile = typeof window !== 'undefined' && window.innerWidth < 768;
  }

  /* ---- wall-clock tick: just presentation, no simulation ---- */
  function tick() {
    if (!feedState.running) return;
    var interval = feedState.reducedMotion ? CONFIG.reducedMotionIntervalMs :
                   (feedState.isMobile ? CONFIG.mobileIntervalMs : CONFIG.intervalMs);
    feedState.timer = setTimeout(tick, interval);
  }

  /* ---- get visible items (for UI render) ---- */
  function visibleItems() {
    return feedState.items.filter(function (it) {
      return feedState.filters[it.lane] !== false;
    }).slice(-40); // render at most 40 visible
  }

  /* ---- read-only status ---- */
  function status() {
    return {
      running: feedState.running,
      paused: feedState.paused,
      unread: feedState.unread,
      total: feedState.items.length,
      filters: Object.assign({}, feedState.filters),
      reducedMotion: feedState.reducedMotion,
      isMobile: feedState.isMobile
    };
  }

  /* ---- clear (user action, still no simulation effect) ---- */
  function clear() {
    feedState.items = [];
    feedState.unread = 0;
  }

  /* ---- reset (new game) ---- */
  function reset() {
    stop();
    feedState.items = [];
    feedState.unread = 0;
    feedState.paused = false;
    feedState.filters = Object.assign({}, CONFIG.filterDefaults);
  }

  return {
    CONFIG: CONFIG,
    push: push,
    pushTurn: pushTurn,
    start: start,
    stop: stop,
    pause: pause,
    resume: resume,
    togglePause: togglePause,
    setFilter: setFilter,
    setReducedMotion: setReducedMotion,
    detectMobile: detectMobile,
    visibleItems: visibleItems,
    status: status,
    clear: clear,
    reset: reset,
    _feedState: feedState // exposed for testing
  };
});
