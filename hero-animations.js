/*
 * hero-animations.js — entrance, parallax, floating blossoms & scroll cue
 * for the wedding invitation hero. Plain script (IIFE, no imports): the
 * coordinator drops it in after the (optional) GSAP CDN script. It never
 * touches the global #petals canvas, the cover, or the name typing.
 *
 * INTEGRATION CONTRACT (coordinator)
 * 1. Load order: GSAP CDN first (optional), then this file:
 *      <script src="https://cdn.jsdelivr.net/npm/gsap@3/dist/gsap.min.js"></script>
 *      <script src="hero-animations.js" defer></script>
 *    If `window.gsap` is absent the module degrades to CSS classes instead
 *    (see 4) and never throws.
 * 2. Markup hooks (all optional, every lookup is null-guarded):
 *      panel ........ .hero-panel, else #panel, else .panel
 *      photo ........ .panel-photo / .hero-photo inside the panel
 *      silks ........ .hero-silks
 *      corner blooms  .corner-blossom (any count). On the pre-redesign
 *                     markup, .floral corners inside the panel are used
 *                     when no .corner-blossom exists.
 *      scroll cue ... .scroll-cue  -> smooth-scrolls to #saveTheDate
 *    Any descendant of the panel with [data-depth] is also parallaxed.
 * 3. `data-depth` = peak mouse-parallax displacement in px when the pointer
 *    is at the hero's edge. Suggested: photo 6, corners 16-22, silks -14
 *    (negative = opposite direction). Elements without it get class-based
 *    defaults (photo 6, silks -14, corners 16-21, generic 10).
 * 4. Fallback CSS needed ONLY when GSAP is absent (this file just adds the
 *    classes; suggested rules):
 *      .hero-panel.hero-in, .panel.hero-in { animation: heroPanelIn .9s cubic-bezier(.2,.8,.25,1) both; }
 *      @keyframes heroPanelIn { from { opacity:0; transform: scale(.96) translateY(18px); } to { opacity:1; transform: none; } }
 *      .corner-blossom.corner-float { animation: heroCornerFloat 4.8s ease-in-out infinite alternate; }
 *      @keyframes heroCornerFloat { from { translate: 0 0; } to { translate: 0 7px; } }
 *    Tip: animate the independent `translate` property (not `transform`) in
 *    corner-float keyframes so the float composes with JS offsets.
 * 5. Do not put a CSS transform animation/transition on the same node this
 *    file parallaxes — animate a child instead. Mirrored corners
 *    (e.g. scaleX(-1)) are safe: GSAP reads them, and the no-GSAP path uses
 *    the independent `translate` property where available.
 * 6. `.rise` children are intentionally NOT animated here: existing CSS
 *    (`body.opened .rise` with --d delays) already staggers them, and the
 *    GSAP entrance owns only the panel container + blossom corners so the
 *    two never fight over opacity/transform.
 */
(function () {
  'use strict';

  /* Idempotent if accidentally included twice. */
  if (window.__heroAnim) return;

  /* ------------------------------------------------------------------ *
   * Small helpers
   * ------------------------------------------------------------------ */

  function qs(selector, root) {
    try { return (root || document).querySelector(selector) || null; }
    catch (e) { return null; }
  }

  function qsa(selector, root) {
    try {
      return Array.prototype.slice.call((root || document).querySelectorAll(selector) || []);
    } catch (e) { return []; }
  }

  function mq(query) {
    try { return typeof window.matchMedia === 'function' ? window.matchMedia(query) : null; }
    catch (e) { return null; }
  }

  function clamp(v, min, max) { return Math.min(max, Math.max(min, v)); }

  function getGsap() {
    try { return window.gsap || null; } catch (e) { return null; }
  }

  /* rAF with a setTimeout fallback for webviews without it. */
  function raf(cb) {
    if (typeof window.requestAnimationFrame === 'function') return window.requestAnimationFrame(cb);
    return setTimeout(function () { cb(Date.now()); }, 16);
  }

  function cancelRaf(id) {
    if (id === null || id === undefined) return;
    if (typeof window.cancelAnimationFrame === 'function') window.cancelAnimationFrame(id);
    else clearTimeout(id);
  }

  function closest(el, selector) {
    try { return el && typeof el.closest === 'function' ? el.closest(selector) : null; }
    catch (e) { return null; }
  }

  /* ------------------------------------------------------------------ *
   * Environment / motion preferences
   * ------------------------------------------------------------------ */

  var reducedMq = mq('(prefers-reduced-motion: reduce)');
  var reducedMotion = !!(reducedMq && reducedMq.matches);
  var fineMq = mq('(pointer: fine)');
  var finePointer = !!(fineMq && fineMq.matches);
  /* Reduced motion disables ALL parallax, floating and entrance motion. */
  var motionOK = !reducedMotion;

  /* ------------------------------------------------------------------ *
   * State
   *
   * Movement is composed on a plain proxy object per layer
   * (mouse x/y + scroll y + float y) and rendered to the element once per
   * frame. That is deliberate: mouse parallax, scroll parallax and the
   * blossom float all want to move the same corners, and writing them as
   * separate tweens/transforms would make them overwrite each other.
   * GSAP drives the proxies (quickTo / yoyo tween); without GSAP the rAF
   * loop lerps the proxies itself. Either way one code path renders.
   * ------------------------------------------------------------------ */

  var panel = null;
  var heroRoot = null;
  var cueEl = null;
  var layers = [];

  var initialized = false;
  var destroyed = false;
  var openedHandled = false;
  var entranceDone = false;
  var renderReady = false;   /* becomes true when entrance finishes */
  var isActive = true;       /* IntersectionObserver gate */

  var rafId = null;
  var loopRunning = false;
  var lastTs = 0;
  var scrollRafId = null;
  var entranceSafety = null;

  var mutationObs = null;
  var intersectionObs = null;
  var openFallbackId = null;
  var floatTweens = [];

  /* ------------------------------------------------------------------ *
   * Layer registry
   * ------------------------------------------------------------------ */

  function kindOf(el) {
    if (!el || !el.classList) return 'generic';
    if (el.classList.contains('panel-photo') || el.classList.contains('hero-photo')) return 'photo';
    if (el.classList.contains('hero-silks')) return 'silks';
    if (el.classList.contains('corner-blossom') || el.classList.contains('floral')) return 'corner';
    return 'generic';
  }

  function defaultDepth(kind, index) {
    if (kind === 'photo') return 6;                    /* moves least */
    if (kind === 'silks') return -14;                  /* moves opposite */
    if (kind === 'corner') return 16 + (index % 2) * 5; /* moves most */
    return 10;
  }

  function parseDepth(el, fallback) {
    var raw = el && typeof el.getAttribute === 'function' ? el.getAttribute('data-depth') : null;
    var v = parseFloat(raw);
    return isFinite(v) ? v : fallback;
  }

  function registerLayer(el) {
    if (!el) return null;
    for (var i = 0; i < layers.length; i++) {
      if (layers[i].el === el) return layers[i];
    }
    var kind = kindOf(el);
    var index = layers.length;
    var layer = {
      el: el,
      kind: kind,
      index: index,
      depth: parseDepth(el, defaultDepth(kind, index)),
      proxy: { mx: 0, my: 0 },      /* mouse offset, px (GSAP quickTo target) */
      float: { v: 0 },              /* float offset, px (GSAP yoyo target) */
      targetMX: 0,
      targetMY: 0,
      scrollY: 0,                   /* scroll-parallax offset, px */
      baseScale: kind === 'photo' ? 1.08 : 1, /* oversized so drift never reveals an edge */
      setMX: null,
      setMY: null,
      floatTween: null,
      lastX: null,
      lastY: null,
      lastScale: null
    };
    layers.push(layer);
    return layer;
  }

  function collectLayers() {
    var scope = panel || document;
    registerLayer(qs('.panel-photo, .hero-photo', scope) || qs('.panel-photo, .hero-photo', document));

    qsa('.hero-silks', scope).forEach(registerLayer);
    if (panel) qsa('.hero-silks', document).forEach(registerLayer);

    var corners = qsa('.corner-blossom', scope);
    if (!corners.length && panel) corners = qsa('.corner-blossom', document);
    if (!corners.length && panel) corners = qsa('.floral', panel); /* pre-redesign markup */
    corners.forEach(registerLayer);

    /* Catch-all: anything else inside the panel carrying data-depth. */
    if (panel) qsa('[data-depth]', panel).forEach(registerLayer);
  }

  /* ------------------------------------------------------------------ *
   * Rendering (one rAF loop, paused when the hero is off-screen)
   * ------------------------------------------------------------------ */

  function fallbackTransform(layer, x, y) {
    var s = layer.el && layer.el.style;
    if (!s) return;
    /* The independent `translate`/`scale` properties compose with any CSS
       transform the element already has (mirrored corners, running CSS
       animations) instead of replacing it. Older engines get `transform`. */
    if ('translate' in s) {
      s.translate = x.toFixed(2) + 'px ' + y.toFixed(2) + 'px';
      if (layer.baseScale !== 1 && 'scale' in s) s.scale = String(layer.baseScale);
    } else {
      s.transform = 'translate3d(' + x.toFixed(2) + 'px,' + y.toFixed(2) + 'px,0)' +
        (layer.baseScale !== 1 ? ' scale(' + layer.baseScale + ')' : '');
    }
  }

  function applyLayer(layer, x, y) {
    /* Skip no-op writes: keeps converged layers still and avoids
       retriggering any CSS transitions on the same node. */
    if (layer.lastX !== null &&
        Math.abs(x - layer.lastX) < 0.05 &&
        Math.abs(y - layer.lastY) < 0.05 &&
        layer.lastScale === layer.baseScale) return;
    layer.lastX = x;
    layer.lastY = y;
    layer.lastScale = layer.baseScale;

    var g = getGsap();
    if (g && typeof g.set === 'function') {
      try {
        var vars = { x: x, y: y };
        if (layer.baseScale !== 1) vars.scale = layer.baseScale;
        g.set(layer.el, vars);
        return;
      } catch (e) { /* fall through to the direct-style path */ }
    }
    fallbackTransform(layer, x, y);
  }

  function stepLayers(dt) {
    /* Frame-rate-independent lerp factor (~0.08 at 60fps), used only when
       GSAP quickTo is not driving the proxy. */
    var k = 1 - Math.pow(0.92, Math.max(dt, 0.1) / 16.7);
    for (var i = 0; i < layers.length; i++) {
      var layer = layers[i];
      if (!layer.setMX) layer.proxy.mx += (layer.targetMX - layer.proxy.mx) * k;
      if (!layer.setMY) layer.proxy.my += (layer.targetMY - layer.proxy.my) * k;
      var floatY = layer.floatTween ? layer.float.v : 0;
      applyLayer(layer, layer.proxy.mx, layer.proxy.my + layer.scrollY + floatY);
    }
  }

  function tick(ts) {
    rafId = null;
    if (destroyed || !isActive || !motionOK || !renderReady) { loopRunning = false; return; }
    var now = typeof ts === 'number' ? ts : Date.now();
    var dt = lastTs ? Math.min(now - lastTs, 100) : 16.7;
    lastTs = now;
    stepLayers(dt);
    rafId = raf(tick);
    loopRunning = true;
  }

  function startLoop() {
    if (loopRunning || destroyed || !isActive || !motionOK || !renderReady) return;
    lastTs = 0;
    rafId = raf(tick);
    loopRunning = true;
  }

  function stopLoop() {
    if (rafId !== null) { cancelRaf(rafId); rafId = null; }
    loopRunning = false;
  }

  /* ------------------------------------------------------------------ *
   * Scroll parallax (rAF-throttled, passive)
   * ------------------------------------------------------------------ */

  function scrollDriftFor(layer) {
    /* px travelled over the first ~1.2 viewport heights of scrolling */
    if (layer.kind === 'photo') return 20;   /* lags downward, scale covers the gap */
    if (layer.kind === 'silks') return 10;
    if (layer.kind === 'corner') return -(12 + (layer.index % 3) * 4);
    return clamp(-layer.depth * 0.6, -18, 18);
  }

  function updateScrollParallax() {
    if (!motionOK || !heroRoot) return;
    var vh = window.innerHeight ||
      (document.documentElement && document.documentElement.clientHeight) || 800;
    var top = 0;
    try { top = heroRoot.getBoundingClientRect().top; } catch (e) { return; }
    var progress = clamp(-top / (vh * 1.2), 0, 1);
    for (var i = 0; i < layers.length; i++) {
      layers[i].scrollY = progress * scrollDriftFor(layers[i]);
    }
  }

  function onScroll() {
    if (destroyed || !isActive || !motionOK || scrollRafId !== null) return;
    scrollRafId = raf(function () {
      scrollRafId = null;
      updateScrollParallax();
    });
  }

  /* ------------------------------------------------------------------ *
   * Mouse parallax (desktop fine pointers only)
   * ------------------------------------------------------------------ */

  function setMouseTargets(nx, ny) {
    for (var i = 0; i < layers.length; i++) {
      var layer = layers[i];
      layer.targetMX = nx * layer.depth;
      layer.targetMY = ny * layer.depth * 0.7; /* vertical travel slightly reduced */
      if (layer.setMX) { try { layer.setMX(layer.targetMX); } catch (e) {} }
      if (layer.setMY) { try { layer.setMY(layer.targetMY); } catch (e) {} }
    }
  }

  function onMouseMove(e) {
    if (destroyed || !isActive || !motionOK || !heroRoot || !e) return;
    var rect;
    try { rect = heroRoot.getBoundingClientRect(); } catch (err) { return; }
    if (!rect || !rect.width || !rect.height) return;
    var nx = clamp(((e.clientX - rect.left) / rect.width) * 2 - 1, -1, 1);
    var ny = clamp(((e.clientY - rect.top) / rect.height) * 2 - 1, -1, 1);
    setMouseTargets(nx, ny);
  }

  function onMouseLeave() {
    if (destroyed) return;
    setMouseTargets(0, 0);
  }

  /* ------------------------------------------------------------------ *
   * Visibility gate: pause the loop + float tweens off-screen.
   * Listeners stay attached but early-return while inactive — re-adding
   * them on every re-entry would cost more than the boolean check.
   * ------------------------------------------------------------------ */

  function pauseFloats() {
    floatTweens.forEach(function (tw) {
      try { if (tw && typeof tw.pause === 'function') tw.pause(); } catch (e) {}
    });
  }

  function playFloats() {
    floatTweens.forEach(function (tw) {
      try { if (tw && typeof tw.play === 'function') tw.play(); } catch (e) {}
    });
  }

  function setActive(active) {
    isActive = !!active;
    if (heroRoot && heroRoot.dataset) {
      try { heroRoot.dataset.active = isActive ? 'true' : 'false'; } catch (e) {}
    }
    if (destroyed) return;
    if (!isActive) {
      stopLoop();
      pauseFloats();
    } else {
      playFloats();
      updateScrollParallax();
      startLoop();
    }
  }

  function setupIntersectionObserver() {
    if (!heroRoot || typeof IntersectionObserver !== 'function') return;
    try {
      intersectionObs = new IntersectionObserver(function (entries) {
        for (var i = 0; i < entries.length; i++) setActive(!!entries[i].isIntersecting);
      }, { threshold: 0, rootMargin: '80px 0px' });
      intersectionObs.observe(heroRoot);
    } catch (e) { intersectionObs = null; }
  }

  /* ------------------------------------------------------------------ *
   * Entrance (runs once, when body.opened appears)
   * ------------------------------------------------------------------ */

  function setupCssFloats() {
    layers.forEach(function (layer) {
      if (layer.kind === 'corner' && !layer.floatTween) {
        try { layer.el.classList.add('corner-float'); } catch (e) {}
      }
    });
  }

  function setupGsapLayers(g) {
    layers.forEach(function (layer) {
      if (typeof g.quickTo === 'function' && !layer.setMX) {
        try {
          var fx = g.quickTo(layer.proxy, 'mx', { duration: 0.55, ease: 'power3.out' });
          var fy = g.quickTo(layer.proxy, 'my', { duration: 0.55, ease: 'power3.out' });
          if (typeof fx === 'function') layer.setMX = fx;
          if (typeof fy === 'function') layer.setMY = fy;
        } catch (e) { layer.setMX = null; layer.setMY = null; }
      }
      if (layer.kind === 'corner' && !layer.floatTween && typeof g.to === 'function') {
        try {
          var tw = g.to(layer.float, {
            v: 7,
            duration: 2.2 + (layer.index % 3) * 0.45,
            ease: 'sine.inOut',
            yoyo: true,
            repeat: -1,
            delay: -(layer.index * 0.6) /* desync the corners */
          });
          if (tw && typeof tw.pause === 'function') {
            layer.floatTween = tw;
            floatTweens.push(tw);
            if (!isActive) tw.pause();
          }
        } catch (e) { /* CSS float below covers this corner */ }
      }
    });
    /* Corners without a GSAP float tween get the CSS-class fallback. */
    setupCssFloats();
  }

  function finishEntrance(g) {
    if (entranceDone || destroyed) return;
    entranceDone = true;
    renderReady = true;
    if (entranceSafety !== null) { clearTimeout(entranceSafety); entranceSafety = null; }
    if (g && panel && typeof g.set === 'function') {
      try { g.set(panel, { clearProps: 'transform,opacity' }); } catch (e) {}
    }
    updateScrollParallax();
    startLoop();
  }

  function handleOpened() {
    if (openedHandled || destroyed) return;
    openedHandled = true;
    cleanupOpenWatchers();

    var g = getGsap();

    /* Reduced motion: no animation at all, just land on the final state. */
    if (reducedMotion) {
      if (panel) { try { panel.classList.add('hero-in'); } catch (e) {} }
      finishEntrance(g);
      return;
    }

    if (g && typeof g.fromTo === 'function') {
      try {
        setupGsapLayers(g);

        if (panel) {
          /* Panel carries the entrance: fade + settle from 0.96 / +18px.
             (.rise text stagger stays with the existing CSS — see header.) */
          g.fromTo(panel,
            { opacity: 0, scale: 0.96, y: 18 },
            {
              opacity: 1, scale: 1, y: 0,
              duration: 1.05, ease: 'power3.out', transformOrigin: '50% 50%',
              onComplete: function () { finishEntrance(g); }
            });

          /* Corners fade in complementary to the panel. Opacity only:
             a scale tween would flatten authored scaleX(-1) mirror flips. */
          var cornerEls = layers
            .filter(function (l) { return l.kind === 'corner'; })
            .map(function (l) { return l.el; });
          if (cornerEls.length) {
            g.fromTo(cornerEls,
              { opacity: 0 },
              { opacity: 1, duration: 0.9, delay: 0.15, stagger: 0.09, ease: 'power3.out' });
          }
        } else {
          finishEntrance(g);
        }

        /* Safety net: if a tween stalls (or is a test double that never
           fires onComplete), still release the render loop. */
        entranceSafety = setTimeout(function () { finishEntrance(g); }, 1400);
        return;
      } catch (e) {
        if (entranceSafety !== null) { clearTimeout(entranceSafety); entranceSafety = null; }
        /* fall through to the CSS-class entrance */
      }
    }

    /* No GSAP (or it failed): CSS classes own the entrance + float. */
    setupCssFloats();
    if (panel) { try { panel.classList.add('hero-in'); } catch (e) {} }
    finishEntrance(null);
  }

  function cleanupOpenWatchers() {
    if (mutationObs) {
      try { mutationObs.disconnect(); } catch (e) {}
      mutationObs = null;
    }
    if (openFallbackId !== null) { clearInterval(openFallbackId); openFallbackId = null; }
  }

  function watchForOpen() {
    if (!document.body) return;
    if (document.body.classList && document.body.classList.contains('opened')) {
      handleOpened();
      return;
    }

    /* Primary: react the moment `opened` lands on <body>. */
    if (typeof MutationObserver === 'function') {
      try {
        mutationObs = new MutationObserver(function () {
          if (document.body && document.body.classList.contains('opened')) handleOpened();
        });
        mutationObs.observe(document.body, { attributes: true, attributeFilter: ['class'] });
      } catch (e) { mutationObs = null; }
    }

    /* Fallback (also covers webviews without MutationObserver): poll for
       the first ~8 seconds. The observer stays armed after that, so a
       leisurely cover-tap still gets the entrance. */
    var tries = 0;
    openFallbackId = setInterval(function () {
      tries++;
      if (document.body && document.body.classList.contains('opened')) { handleOpened(); return; }
      if (tries >= 40) { clearInterval(openFallbackId); openFallbackId = null; }
    }, 200);
  }

  /* ------------------------------------------------------------------ *
   * Scroll cue -> #saveTheDate
   * ------------------------------------------------------------------ */

  function onCueClick(e) {
    if (e && typeof e.preventDefault === 'function') e.preventDefault();
    var target = document.getElementById('saveTheDate');
    if (!target || typeof target.scrollIntoView !== 'function') return;
    try {
      target.scrollIntoView({ behavior: reducedMotion ? 'auto' : 'smooth', block: 'start' });
    } catch (err) {
      try { target.scrollIntoView(); } catch (e2) {}
    }
  }

  function bindScrollCue() {
    cueEl = qs('.scroll-cue', heroRoot) || qs('.scroll-cue', document);
    if (cueEl) cueEl.addEventListener('click', onCueClick);
  }

  /* ------------------------------------------------------------------ *
   * Teardown
   * ------------------------------------------------------------------ */

  function destroy() {
    if (destroyed) return;
    destroyed = true;

    cleanupOpenWatchers();
    if (entranceSafety !== null) { clearTimeout(entranceSafety); entranceSafety = null; }
    if (scrollRafId !== null) { cancelRaf(scrollRafId); scrollRafId = null; }
    stopLoop();

    if (intersectionObs) {
      try { intersectionObs.disconnect(); } catch (e) {}
      intersectionObs = null;
    }
    try { window.removeEventListener('scroll', onScroll); } catch (e) {}
    if (heroRoot) {
      try { heroRoot.removeEventListener('mousemove', onMouseMove); } catch (e) {}
      try { heroRoot.removeEventListener('mouseleave', onMouseLeave); } catch (e) {}
    }
    if (cueEl) { try { cueEl.removeEventListener('click', onCueClick); } catch (e) {} }

    var g = getGsap();
    layers.forEach(function (layer) {
      if (g && typeof g.set === 'function') {
        try { g.set(layer.el, { clearProps: 'transform,opacity' }); } catch (e) {}
      }
      if (g && typeof g.killTweensOf === 'function') {
        try { g.killTweensOf([layer.proxy, layer.float, layer.el]); } catch (e) {}
      }
      if (layer.el && layer.el.style) {
        try {
          layer.el.style.transform = '';
          layer.el.style.translate = '';
          layer.el.style.scale = '';
        } catch (e) {}
      }
      try { layer.el.classList.remove('corner-float'); } catch (e) {}
      layer.lastX = null; layer.lastY = null; layer.lastScale = null;
    });
    floatTweens = [];

    if (heroRoot && heroRoot.dataset) {
      try { delete heroRoot.dataset.active; } catch (e) {}
    }
    if (window.__heroAnim && window.__heroAnim.destroy === destroy) {
      try { delete window.__heroAnim; } catch (e) { window.__heroAnim = undefined; }
    }
  }

  /* ------------------------------------------------------------------ *
   * Init
   * ------------------------------------------------------------------ */

  function init() {
    if (initialized || destroyed) return;
    initialized = true;

    panel = qs('.hero-panel') || (document.getElementById ? document.getElementById('panel') : null) || qs('.panel');
    heroRoot = closest(panel, '.hero-wrap') || qs('.hero-wrap') ||
      (panel && panel.parentElement) || panel;

    collectLayers();
    bindScrollCue();

    if (heroRoot && heroRoot.dataset) {
      try { heroRoot.dataset.active = 'true'; } catch (e) {}
    }

    if (motionOK && finePointer && heroRoot) {
      heroRoot.addEventListener('mousemove', onMouseMove);
      heroRoot.addEventListener('mouseleave', onMouseLeave);
    }
    if (motionOK) {
      window.addEventListener('scroll', onScroll, { passive: true });
    }

    setupIntersectionObserver();
    updateScrollParallax(); /* prime offsets; applied once entrance completes */

    /* With no cover in the DOM there is no tap-to-open moment to wait for:
       treat the hero as already open. Otherwise wait for body.opened. */
    var hasCover = !!(document.getElementById && document.getElementById('cover'));
    if (hasCover) watchForOpen();
    else handleOpened();
  }

  /* Public debug/tests handle. `version` is the only enumerable key;
     destroy() stays available without polluting equality checks. */
  var api = { version: 1 };
  Object.defineProperty(api, 'destroy', { value: destroy, enumerable: false });
  window.__heroAnim = api;

  if (typeof document !== 'undefined' && document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
