/*
 * enhance.js — progressive enhancements for the Milan weds Purvisha invite.
 * Plain script (IIFE, no imports). Load GSAP core + ScrollTrigger (both
 * optional) BEFORE this file, then this file with defer:
 *   <script src="https://cdn.jsdelivr.net/npm/gsap@3/dist/gsap.min.js"></script>
 *   <script src="https://cdn.jsdelivr.net/npm/gsap@3/dist/ScrollTrigger.min.js"></script>
 *   <script src="enhance.js" defer></script>
 *
 * Degradation: if gsap and/or ScrollTrigger are absent, nothing here
 * throws and the existing IntersectionObserver ".reveal -> .in" system
 * in index.html stays the fallback (this file simply does no reveal
 * animation). Carousel arrows, the reception .ics download, the toast,
 * RSVP helpers and button press do not need GSAP and still run.
 * prefers-reduced-motion: GSAP reveals, parallax decor and button-press
 * are skipped entirely (carousel scrolling becomes instant, not smooth);
 * the IntersectionObserver/CSS fallback is untouched.
 *
 * RSVP wiring for the coordinator — do NOT add a second submit listener.
 * In the existing #rsvpForm "submit" handler in index.html, make this
 * 3-step change (window.__enhance is set by this file before any submit
 * can happen, so no load-order race):
 *   1) After `const data = {...};` and before the localStorage save:
 *        if (window.__enhance && !window.__enhance.validatePhone(data.phone)) { toast("Please enter a valid phone number"); $("#f-phone").focus(); return; }
 *   2) Immediately before `try{ localStorage.setItem(...) }`:
 *        if (window.__enhance) window.__enhance.setRSVPLoading(true);
 *   3) Immediately after that try/catch, before `$("#rsvpFields").hidden = true;`:
 *        if (window.__enhance) window.__enhance.setRSVPLoading(false);
 * validatePhone("") === true because the phone field is optional; a
 * non-empty value must be 7-15 digits with an optional leading "+"
 * (spaces, dashes, parentheses and dots are ignored). setRSVPLoading(true)
 * disables "#rsvpForm button[type=submit]", swaps its text to "Sending…"
 * (preceded by a <span class="spinner"> for enhance.css) and adds
 * .is-loading; (false) restores
 * the original label/markup. Note the current handler is synchronous, so
 * steps 2-3 mainly guard against double-submits; if the save becomes
 * async, move step 3 into its finally block.
 *
 * Markup hooks (all optional, every lookup is null-guarded):
 *   .reveal sections ............ GSAP/ScrollTrigger reveal (see above)
 *   [data-carousel] .car-arrow .. buttons with data-dir="-1|1", aria-labels;
 *                                 each scrolls its .track by one card + gap
 *   #addReceptionBtn ............ click downloads the reception .ics;
 *                                 reads window.CONFIG.receptionStartISO /
 *                                 receptionEndISO / receptionLocation
 *                                 (fallbacks: the 13 Feb 2027 20:00-23:00
 *                                 +05:30 slot at Sheesh Mahal, Raj Vilas)
 *   #toast ...................... reused by the local showToast() helper
 *   .bg-decor__inner ............ scrub parallax y:60 (ScrollTrigger),
 *                                 or a scroll-listener fallback (gsap only)
 *   .btn / .btn-open ............ delegated pointerdown adds .btn-press
 * Exposes: window.__enhance = { validatePhone, setRSVPLoading, showToast }
 *          window.__enhanceReady = true once init has run.
 */
(function () {
  'use strict';

  /* Idempotent if the file is ever included twice. */
  if (window.__enhanceReady) return;

  /* ------------------------------------------------------------------ *
   * State / small helpers
   * ------------------------------------------------------------------ */

  var reducedMotion = false;
  try {
    reducedMotion = !!(window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  } catch (e) { reducedMotion = false; }

  var toastTimer = null;
  var rsvpLoading = false;
  var rsvpSavedButton = null;
  var rsvpSavedText = null;
  var rsvpSavedMarkup = null;
  var pluginRegistered = false;
  var pressBound = false;
  var decorScrollBound = false;

  function qs(selector, root) {
    try { return (root || document).querySelector(selector) || null; }
    catch (e) { return null; }
  }

  function qsa(selector, root) {
    try {
      return Array.prototype.slice.call((root || document).querySelectorAll(selector) || []);
    } catch (e) { return []; }
  }

  function clamp(v, min, max) { return Math.min(max, Math.max(min, v)); }

  function registerScrollTrigger(gsap) {
    if (pluginRegistered) return;
    pluginRegistered = true; /* register at most once, even across re-init */
    try {
      if (gsap && typeof gsap.registerPlugin === 'function' && window.ScrollTrigger) {
        gsap.registerPlugin(window.ScrollTrigger);
      }
    } catch (e) { /* a failed registration must never break the fallback */ }
  }

  /* ------------------------------------------------------------------ *
   * Toast — reuses the existing #toast element (index.html owns its CSS)
   * ------------------------------------------------------------------ */

  function showToast(msg) {
    try {
      var t = document.getElementById('toast');
      if (!t) return;
      t.textContent = (msg === null || msg === undefined) ? '' : String(msg);
      if (t.classList) t.classList.add('show');
      if (toastTimer) clearTimeout(toastTimer);
      toastTimer = setTimeout(function () {
        try {
          var el = document.getElementById('toast');
          if (el && el.classList) el.classList.remove('show');
        } catch (e2) { /* toast already gone; nothing to clear */ }
      }, 2600);
    } catch (e) { /* toasts are best-effort only */ }
  }

  /* ------------------------------------------------------------------ *
   * RSVP helpers (exposed as window.__enhance; see header for wiring)
   * ------------------------------------------------------------------ */

  function validatePhone(v) {
    if (v === null || v === undefined) return true; /* field is optional */
    var s = String(v).trim();
    if (!s) return true;
    var cleaned = s.replace(/[\s().-]/g, '');
    return /^\+?\d{7,15}$/.test(cleaned);
  }

  function getSubmitButton() {
    return qs('#rsvpForm button[type=submit]');
  }

  function setRSVPLoading(loading) {
    var btn = getSubmitButton();
    if (!btn) return;
    try {
      if (loading) {
        if (rsvpLoading && rsvpSavedButton === btn) return; /* don't overwrite the saved label */
        rsvpLoading = true;
        rsvpSavedButton = btn;
        rsvpSavedText = btn.textContent || '';
        rsvpSavedMarkup = (typeof btn.innerHTML === 'string') ? btn.innerHTML : null;
        btn.disabled = true;
        /* "Sending…" text plus a .spinner span: enhance.css styles
           button.is-loading (dimmed/disabled look) and .spinner (the
           spinning ring), and expects JS to place the span inside the
           button while sending. Falls back to plain text if DOM node
           creation/prepending is unavailable (e.g. a stub button). */
        try {
          var spinner = document.createElement('span');
          spinner.className = 'spinner';
          if (typeof spinner.setAttribute === 'function') {
            spinner.setAttribute('aria-hidden', 'true');
          }
          btn.textContent = '';
          btn.appendChild(spinner);
          btn.appendChild(document.createTextNode('Sending…'));
        } catch (spinnerErr) {
          btn.textContent = 'Sending…';
        }
        if (btn.classList) btn.classList.add('is-loading');
        if (typeof btn.setAttribute === 'function') btn.setAttribute('aria-busy', 'true');
      } else {
        if (rsvpSavedButton === btn) {
          if (rsvpSavedMarkup !== null) btn.innerHTML = rsvpSavedMarkup;
          else btn.textContent = rsvpSavedText;
        }
        btn.disabled = false;
        if (btn.classList) btn.classList.remove('is-loading');
        if (typeof btn.removeAttribute === 'function') btn.removeAttribute('aria-busy');
        if (rsvpSavedButton === btn) {
          rsvpSavedButton = null;
          rsvpSavedText = null;
          rsvpSavedMarkup = null;
        }
        rsvpLoading = false;
      }
    } catch (e) { /* a missing/odd button must never break the RSVP save */ }
  }

  window.__enhance = {
    validatePhone: validatePhone,
    setRSVPLoading: setRSVPLoading,
    showToast: showToast
  };

  /* ------------------------------------------------------------------ *
   * Config (window.CONFIG first, then a bare global CONFIG if the page
   * declares one, then the documented fallbacks)
   * ------------------------------------------------------------------ */

  function getConfig() {
    try { if (window.CONFIG) return window.CONFIG; } catch (e) { /* ignore */ }
    try {
      if (typeof CONFIG !== 'undefined' && CONFIG) return CONFIG;
    } catch (e) { /* TDZ / no such global — fall through to fallbacks */ }
    return null;
  }

  function configString(name, fallback) {
    try {
      var cfg = getConfig();
      var v = cfg ? cfg[name] : null;
      if (typeof v === 'string' && v.trim()) return v;
      if (typeof v === 'number' && isFinite(v)) return String(v);
    } catch (e) { /* fall through to fallback */ }
    return fallback;
  }

  function icsStamp(iso) {
    try {
      var d = new Date(iso);
      if (!d || isNaN(d.getTime())) return '';
      function p(n) { return String(n).padStart(2, '0'); }
      return d.getUTCFullYear() + p(d.getUTCMonth() + 1) + p(d.getUTCDate()) +
        'T' + p(d.getUTCHours()) + p(d.getUTCMinutes()) + '00Z';
    } catch (e) { return ''; }
  }

  /* ------------------------------------------------------------------ *
   * Grand Reception — "add to calendar" (.ics download, same pattern as
   * the existing baraat & pheras button in index.html)
   * ------------------------------------------------------------------ */

  function downloadReceptionIcs() {
    var startISO = configString('receptionStartISO', '2027-03-01T20:00:00+05:30');
    var endISO = configString('receptionEndISO', '2027-03-01T23:00:00+05:30');
    var location = configString('receptionLocation', '') ||
      configString('venue', 'Sheesh Mahal, Raj Vilas Palace, Surat, Gujarat');
    var groom = configString('groom', 'Milan');
    var bride = configString('bride', 'Purvisha');

    var ics = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//MilanWedsPurvisha//Invite//EN',
      'BEGIN:VEVENT',
      'UID:' + Date.now() + '@aarav-weds-ananya',
      'DTSTAMP:' + (icsStamp(new Date().toISOString()) || icsStamp(startISO) || '20270213T143000Z'),
      'DTSTART:' + (icsStamp(startISO) || '20270213T143000Z'),
      'DTEND:' + (icsStamp(endISO) || '20270213T173000Z'),
      'SUMMARY:' + groom + ' weds ' + bride + ' — Grand Reception',
      'LOCATION:' + location,
      'DESCRIPTION:Sunday 13 Feb 2027 8pm onwards · Dinner & dance. Dress code: Black Tie & Sarees.',
      'END:VEVENT',
      'END:VCALENDAR'
    ].join('\r\n');

    var url = null;
    var anchor = null;
    try {
      if (typeof Blob === 'undefined') throw new Error('Blob unavailable');
      if (!window.URL || typeof window.URL.createObjectURL !== 'function') {
        throw new Error('URL.createObjectURL unavailable');
      }
      url = window.URL.createObjectURL(new Blob([ics], { type: 'text/calendar' }));
      anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = 'aarav-weds-ananya-grand-reception.ics';
      (document.body || document.documentElement).appendChild(anchor);
      try { anchor.click(); } catch (clickErr) { /* cleanup + toast below still run */ }
      showToast(window.__lang === 'gu' ? 'કેલેન્ડર ફાઇલ ડાઉનલોડ થઈ' : 'Calendar file downloaded');
    } catch (e) {
      showToast(window.__lang === 'gu' ? 'કેલેન્ડર ફાઇલ ડાઉનલોડ થઈ શકી નહીં' : 'Could not download calendar file');
    } finally {
      if (anchor) {
        try {
          if (anchor.parentNode) anchor.parentNode.removeChild(anchor);
          else if (typeof anchor.remove === 'function') anchor.remove();
        } catch (e2) { /* already detached */ }
      }
      if (url) {
        setTimeout(function () {
          try {
            if (window.URL && typeof window.URL.revokeObjectURL === 'function') {
              window.URL.revokeObjectURL(url);
            }
          } catch (e3) { /* revoking is best-effort */ }
        }, 2000);
      }
    }
  }

  function initReceptionButton() {
    var btn = null;
    try { btn = document.getElementById('addReceptionBtn'); } catch (e) { btn = null; }
    if (!btn || typeof btn.addEventListener !== 'function') return;
    try {
      if (btn.dataset && btn.dataset.enhanceBound) return;
      if (btn.dataset) btn.dataset.enhanceBound = 'true';
    } catch (e) { /* still bind the listener below */ }
    btn.addEventListener('click', function (e) {
      if (e && typeof e.preventDefault === 'function') e.preventDefault();
      downloadReceptionIcs();
    });
  }

  /* ------------------------------------------------------------------ *
   * Section reveals — GSAP/ScrollTrigger on top of the existing IO
   * system. Without ScrollTrigger this does nothing at all, so the
   * IntersectionObserver in index.html remains the sole fallback.
   * ------------------------------------------------------------------ */

  function initReveals() {
    if (reducedMotion) return;
    var gsap = window.gsap || null;
    var ScrollTrigger = window.ScrollTrigger || null;
    if (!gsap || !ScrollTrigger || typeof gsap.fromTo !== 'function') return;

    registerScrollTrigger(gsap);

    qsa('.reveal').forEach(function (el) {
      if (!el || !el.classList) return;
      try {
        if (el.dataset && el.dataset.enhanceReveal) return; /* already enhanced */
        if (el.dataset) el.dataset.enhanceReveal = 'true';
      } catch (e) { /* continue without the marker */ }
      if (el.classList.contains('in')) return; /* IO already revealed it; don't rewind */
      try {
        gsap.fromTo(el,
          { opacity: 0, y: 28 },
          {
            opacity: 1,
            y: 0,
            duration: 0.9,
            ease: 'power3.out',
            scrollTrigger: {
              trigger: el,
              start: 'top 88%',
              once: true,
              onEnter: function () {
                try { el.classList.add('in'); } catch (e) { /* classList weirdness */ }
              }
            }
          });
      } catch (e) { /* IO fallback still reveals this section */ }
    });
  }

  /* ------------------------------------------------------------------ *
   * Carousel arrows + keyboard (tracks are already tabindex="0")
   * ------------------------------------------------------------------ */

  function cardStep(track) {
    if (!track) return 0;
    var first = null;
    try {
      first = track.querySelector('.fest-card,.story-card') || track.firstElementChild || null;
    } catch (e) { first = null; }
    if (!first) return track.clientWidth || 0;

    var w = first.offsetWidth || first.clientWidth || 0;
    if (!w) {
      try {
        var rect = (typeof first.getBoundingClientRect === 'function')
          ? first.getBoundingClientRect() : null;
        if (rect && rect.width) w = rect.width;
      } catch (e2) { /* keep w at 0 */ }
    }

    /* Gap: computed column gap first, else derived from the first two
       cards' offsets (same result in a real browser, robust in stubs). */
    var gap = 0;
    try {
      var cs = (typeof window.getComputedStyle === 'function')
        ? window.getComputedStyle(track) : null;
      if (cs) {
        var parsed = parseFloat(cs.columnGap || cs.gap || '');
        if (isFinite(parsed) && parsed > 0) gap = parsed;
      }
    } catch (e3) { /* fall through to the derived gap */ }
    if (!gap) {
      try {
        var second = first.nextElementSibling;
        if (second && typeof first.offsetLeft === 'number' &&
            typeof second.offsetLeft === 'number') {
          var derived = second.offsetLeft - first.offsetLeft - w;
          if (isFinite(derived) && derived > 0) gap = derived;
        }
      } catch (e4) { /* no second card / no layout — gap stays 0 */ }
    }

    if (!w) w = track.clientWidth || 0;
    return w + gap;
  }

  function scrollTrackBy(track, dir) {
    if (!track) return;
    var step = cardStep(track);
    if (!step || !isFinite(step)) return;
    var left = dir * step;
    var behavior = reducedMotion ? 'auto' : 'smooth';
    try {
      if (typeof track.scrollBy === 'function') {
        track.scrollBy({ left: left, behavior: behavior });
      } else if (typeof track.scrollTo === 'function') {
        track.scrollTo({ left: (track.scrollLeft || 0) + left, behavior: behavior });
      } else {
        track.scrollLeft = (track.scrollLeft || 0) + left;
      }
    } catch (e) {
      try { track.scrollLeft = (track.scrollLeft || 0) + left; } catch (e2) { /* no-op */ }
    }
  }

  function initCarousels() {
    qsa('[data-carousel] .car-arrow').forEach(function (btn) {
      if (!btn || typeof btn.addEventListener !== 'function') return;
      try {
        if (btn.dataset && btn.dataset.enhanceBound) return;
        if (btn.dataset) btn.dataset.enhanceBound = 'true';
      } catch (e) { /* still bind the listener below */ }
      btn.addEventListener('click', function () {
        var wrap = null;
        try { wrap = (typeof btn.closest === 'function') ? btn.closest('[data-carousel]') : null; }
        catch (e) { wrap = null; }
        if (!wrap) { try { wrap = btn.parentElement; } catch (e2) { wrap = null; } }
        if (!wrap || typeof wrap.querySelector !== 'function') return;
        var track = null;
        try { track = wrap.querySelector('.track'); } catch (e3) { track = null; }
        if (!track) return;
        var dir = NaN;
        try { dir = parseInt(btn.getAttribute('data-dir'), 10); } catch (e4) { dir = NaN; }
        if (!isFinite(dir) || dir === 0) {
          var label = '';
          try { label = btn.getAttribute('aria-label') || btn.textContent || ''; }
          catch (e5) { label = ''; }
          dir = /prev/i.test(label) ? -1 : 1;
        }
        scrollTrackBy(track, dir < 0 ? -1 : 1);
      });
    });

    /* Keyboard: tracks already carry tabindex="0", so give the arrow
       keys the same one-card step when a track has focus. */
    qsa('[data-carousel] .track').forEach(function (track) {
      if (!track || typeof track.addEventListener !== 'function') return;
      try {
        if (track.dataset && track.dataset.enhanceKeys) return;
        if (track.dataset) track.dataset.enhanceKeys = 'true';
      } catch (e) { /* still bind the listener below */ }
      track.addEventListener('keydown', function (e) {
        if (!e) return;
        var dir = 0;
        if (e.key === 'ArrowRight' || e.key === 'ArrowDown') dir = 1;
        else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') dir = -1;
        else return;
        if (typeof e.preventDefault === 'function') e.preventDefault();
        scrollTrackBy(track, dir);
      });
    });
  }

  /* ------------------------------------------------------------------ *
   * Parallax decor (.bg-decor__inner)
   *   gsap + ScrollTrigger -> scrub y:60 across the whole page scroll
   *   gsap only ............ passive, rAF-throttled scroll listener
   *   neither / reduced .... skipped entirely
   * ------------------------------------------------------------------ */

  function initDecorParallax() {
    if (reducedMotion) return;
    var els = qsa('.bg-decor__inner');
    if (!els.length) return;

    var gsap = window.gsap || null;
    var ScrollTrigger = window.ScrollTrigger || null;
    if (!gsap || typeof gsap.to !== 'function') return;

    if (ScrollTrigger) {
      registerScrollTrigger(gsap);
      els.forEach(function (el) {
        try {
          if (el.dataset && el.dataset.enhanceParallax) return;
          if (el.dataset) el.dataset.enhanceParallax = 'true';
        } catch (e) { /* continue without the marker */ }
        try {
          gsap.to(el, {
            y: 60,
            ease: 'none',
            scrollTrigger: {
              trigger: document.body || el,
              start: 'top top',
              end: 'bottom bottom',
              scrub: true
            }
          });
        } catch (e) { /* decor simply stays put */ }
      });
      return;
    }

    /* gsap only: simple scroll-listener fallback (no ScrollTrigger). */
    if (decorScrollBound) return;
    decorScrollBound = true;

    var scheduled = false;
    function updateDecor() {
      scheduled = false;
      if (reducedMotion) return;
      var list = qsa('.bg-decor__inner');
      if (!list.length) return;
      var docEl = document.documentElement || null;
      var scrollHeight = 0;
      try {
        scrollHeight = Math.max(
          docEl ? (docEl.scrollHeight || 0) : 0,
          document.body ? (document.body.scrollHeight || 0) : 0);
      } catch (e) { scrollHeight = 0; }
      var viewport = window.innerHeight || (docEl && docEl.clientHeight) || 0;
      var max = scrollHeight - viewport;
      var scrollY = 0;
      try { scrollY = window.scrollY || (docEl && docEl.scrollTop) || 0; }
      catch (e2) { scrollY = 0; }
      var progress = (max > 0) ? clamp(scrollY / max, 0, 1) : 0;
      var y = Math.round(progress * 60 * 100) / 100;
      list.forEach(function (el) {
        try {
          if (typeof gsap.set === 'function') gsap.set(el, { y: y });
          else if (el.style) el.style.transform = 'translateY(' + y + 'px)';
        } catch (e3) { /* decor simply stays put */ }
      });
    }

    function onScroll() {
      if (scheduled || reducedMotion) return;
      scheduled = true;
      if (typeof window.requestAnimationFrame === 'function') {
        window.requestAnimationFrame(updateDecor);
      } else {
        setTimeout(updateDecor, 16);
      }
    }

    try { window.addEventListener('scroll', onScroll, { passive: true }); }
    catch (e4) {
      try { window.addEventListener('scroll', onScroll); } catch (e5) { /* no scroll events */ }
    }
    updateDecor(); /* prime the initial position */
  }

  /* ------------------------------------------------------------------ *
   * Button micro-interaction: .btn-press is added on pointerdown and
   * removed on pointerup/cancel (or after 180ms). The coordinator's
   * enhance.css owns the actual scale transition; this only toggles
   * the class. Skipped under reduced motion.
   * ------------------------------------------------------------------ */

  function closestPressButton(node) {
    var current = node;
    while (current) {
      try {
        if (current.classList &&
            (current.classList.contains('btn') || current.classList.contains('btn-open'))) {
          return current;
        }
      } catch (e) { return null; }
      current = current.parentNode || null;
    }
    return null;
  }

  function initButtonPress() {
    if (pressBound) return;
    pressBound = true;
    if (reducedMotion) return;
    if (!document || typeof document.addEventListener !== 'function') return;

    try {
      document.addEventListener('pointerdown', function (e) {
        if (reducedMotion || !e) return;
        var btn = closestPressButton(e.target);
        if (!btn || !btn.classList) return;
        try { btn.classList.add('btn-press'); } catch (err) { return; }
        setTimeout(function () {
          try { btn.classList.remove('btn-press'); } catch (err2) { /* already gone */ }
        }, 180);
      }, { passive: true });
    } catch (e) { /* delegation unavailable — buttons still work natively */ }

    function clearPress(e) {
      if (!e) return;
      var btn = closestPressButton(e.target);
      if (btn && btn.classList) {
        try { btn.classList.remove('btn-press'); } catch (err) { /* ignore */ }
      }
    }
    try { document.addEventListener('pointerup', clearPress, { passive: true }); }
    catch (e2) { /* ignore */ }
    try { document.addEventListener('pointercancel', clearPress, { passive: true }); }
    catch (e3) { /* ignore */ }
  }

  /* ------------------------------------------------------------------ *
   * Init — every feature runs in its own try/catch so one failure can
   * never block the others (or the page's own scripts). init() is
   * safe to re-run on DOMContentLoaded/load: each feature marks the
   * elements it has already bound, so late-parsed hooks (e.g. a script
   * loaded without defer) are picked up exactly once.
   * ------------------------------------------------------------------ */

  function init() {
    try { initReveals(); } catch (e) { /* IO fallback remains */ }
    try { initCarousels(); } catch (e) { /* native swipe/dots remain */ }
    try { initReceptionButton(); } catch (e) { /* button inert without this */ }
    try { initDecorParallax(); } catch (e) { /* decor stays put */ }
    try { initButtonPress(); } catch (e) { /* buttons still work natively */ }
    try { window.__enhanceReady = true; } catch (e) { /* ignore */ }
  }

  init();

  if (document.readyState === 'loading' &&
      typeof document.addEventListener === 'function') {
    try { document.addEventListener('DOMContentLoaded', init); } catch (e) { /* ignore */ }
    try { window.addEventListener('load', init); } catch (e2) { /* ignore */ }
  }
})();
