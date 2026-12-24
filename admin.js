/*
 * admin.js — invitation admin panel (/admin.html).
 *
 * Talks to the serverless API in api/:
 *   GET    /api/content   public   → live content from Neon
 *   PUT    /api/content   admin    → save content (x-admin-password header)
 *   GET    /api/rsvps     admin    → list guest RSVPs
 *   DELETE /api/rsvps?id=  admin   → remove one RSVP
 *
 * Offline (file:// or static-only host): the panel still opens with factory
 * defaults from content-defaults.js and Export JSON works; Save is disabled
 * with an explanatory banner until the Neon API is deployed.
 */
(function () {
  'use strict';

  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const clone = (o) => JSON.parse(JSON.stringify(o));
  const DEFAULTS = window.DEFAULT_CONTENT ? clone(window.DEFAULT_CONTENT) : null;

  let state = DEFAULTS ? clone(DEFAULTS) : null;
  let password = '';
  try { password = sessionStorage.getItem('adminPass') || ''; } catch (e) { password = ''; }
  let offline = false;
  let dirty = false;
  let appInitialized = false;
  let rsvpCache = [];
  let rsvpFilter = 'all';
  let rsvpQuery = '';
  let rsvpSort = 'new';

  /* ---------- tiny path helpers ---------- */
  function getPath(obj, path) {
    return path.split('.').reduce((acc, k) => (acc == null ? undefined : acc[k]), obj);
  }
  function setPath(obj, path, value) {
    const keys = path.split('.');
    let cur = obj;
    for (let i = 0; i < keys.length - 1; i++) {
      if (!cur[keys[i]] || typeof cur[keys[i]] !== 'object') cur[keys[i]] = {};
      cur = cur[keys[i]];
    }
    cur[keys[keys.length - 1]] = value;
  }
  function merge(base, over) {
    if (!over || typeof over !== 'object') return base;
    const out = Array.isArray(base) ? [...base] : { ...base };
    for (const key of Object.keys(base)) {
      if (!(key in over)) continue;
      const b = base[key], o = over[key];
      if (Array.isArray(b)) { if (Array.isArray(o)) out[key] = o; }
      else if (b && typeof b === 'object') out[key] = (o && typeof o === 'object') ? merge(b, o) : b;
      else if (o !== undefined && o !== null && typeof o === typeof b) out[key] = o;
    }
    return out;
  }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, (c) =>
      ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  /* ---------- toast / status ---------- */
  let toastTimer = null;
  function toast(msg) {
    const t = $('#toast');
    if (!t) return;
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove('show'), 2800);
  }
  function setDirty(v, label) {
    dirty = v;
    const el = $('#saveState');
    if (el) {
      el.textContent = label || (v ? 'Unsaved changes…' : 'All changes saved');
      el.classList.toggle('dirty', v);
    }
    const btn = $('#saveBtn');
    if (btn) btn.disabled = offline;
  }
  function setStorageStatus(txt) {
    const el = $('#storageStatus');
    if (el) el.textContent = txt;
  }

  /* ---------- API helpers ---------- */
  function authHeaders() {
    const h = { 'Content-Type': 'application/json' };
    if (password) h['x-admin-password'] = password;
    return h;
  }
  async function api(path, options) {
    const res = await fetch(path, options);
    let body = null;
    try { body = await res.json(); } catch (e) { /* empty body */ }
    return { status: res.status, ok: res.ok, body };
  }

  /* ---------- scalar form binding ---------- */
  function fillForm() {
    $$('[data-path]').forEach((input) => {
      const val = getPath(state, input.dataset.path);
      if (input.type === 'checkbox') input.checked = !!val;
      else if (input.type === 'color') {
        input.value = (typeof val === 'string' && /^#[0-9a-fA-F]{6}$/.test(val)) ? val : '#800f35';
      } else input.value = val == null ? '' : String(val);
    });
  }
  function bindForm() {
    $$('[data-path]').forEach((input) => {
      input.addEventListener('input', () => {
        const value = input.type === 'checkbox' ? input.checked : input.value;
        setPath(state, input.dataset.path, value);
        setDirty(true);
      });
    });
  }

  /* ---------- events editor ---------- */
  const ICON_OPTIONS = [
    ['mata', 'Mata Pujan — lamp'],
    ['haldi', 'Haldi — sunshine'],
    ['mehendi', 'Mehendi — cone'],
    ['sangeet', 'Sangeet — dholak'],
    ['ghat', 'Ghat Sthapana — kalash'],
    ['baraat', 'Baraat — flag']
  ];
  function renderEvents() {
    const wrap = $('#eventsList');
    if (!wrap || !state) return;
    wrap.innerHTML = state.events.map((ev, i) => {
      const iconOpts = ICON_OPTIONS.map(([k, label]) =>
        `<option value="${k}"${ev.icon === k ? ' selected' : ''}>${label}</option>`).join('');
      return `<div class="repeat-card" data-ev="${i}">
        <div class="repeat-head">
          <strong>${esc(ev.name || 'New event')}</strong>
          <button type="button" class="icon-btn" data-act="up" title="Move up" aria-label="Move up">↑</button>
          <button type="button" class="icon-btn" data-act="down" title="Move down" aria-label="Move down">↓</button>
          <button type="button" class="icon-btn remove" data-act="remove" title="Remove" aria-label="Remove event">✕</button>
        </div>
        <div class="repeat-grid">
          <div class="field"><label>Event name</label><input data-field="name" value="${esc(ev.name)}"></div>
          <div class="field"><label>When (day · date · time)</label><input data-field="when" value="${esc(ev.when)}"></div>
          <div class="field"><label>Where</label><input data-field="where" value="${esc(ev.where)}"></div>
          <div class="field"><label>Icon</label><select data-field="icon">${iconOpts}</select></div>
          <div class="field"><label>Dress code value</label><input data-field="dressValue" value="${esc(ev.dressValue)}"></div>
          <div class="field"><label>Dress code label</label><input data-field="dressLabel" value="${esc(ev.dressLabel)}"></div>
          <div class="field"><label>Swatch (CSS colour)</label><input data-field="swatch" class="mono" value="${esc(ev.swatch)}"></div>
          <div class="field"><label>Card gradient (CSS background)</label><input data-field="gradient" class="mono" value="${esc(ev.gradient)}"></div>
        </div>
      </div>`;
    }).join('');

    $$('.repeat-card', wrap).forEach((card) => {
      const idx = parseInt(card.dataset.ev, 10);
      $$('[data-field]', card).forEach((input) => {
        input.addEventListener('input', () => {
          state.events[idx][input.dataset.field] = input.value;
          const title = $('.repeat-head strong', card);
          if (title && input.dataset.field === 'name') title.textContent = input.value || 'New event';
          setDirty(true);
        });
      });
      $$('[data-act]', card).forEach((btn) => {
        btn.addEventListener('click', () => {
          const act = btn.dataset.act;
          const arr = state.events;
          if (act === 'remove') arr.splice(idx, 1);
          else if (act === 'up' && idx > 0) [arr[idx - 1], arr[idx]] = [arr[idx], arr[idx - 1]];
          else if (act === 'down' && idx < arr.length - 1) [arr[idx + 1], arr[idx]] = [arr[idx], arr[idx + 1]];
          else return;
          renderEvents();
          setDirty(true);
        });
      });
    });
  }

  /* ---------- story editor ---------- */
  function renderStory() {
    const wrap = $('#storyList');
    if (!wrap || !state) return;
    wrap.innerHTML = state.story.map((s, i) => `
      <div class="repeat-card story-row-card" data-ev="${i}">
        <div class="repeat-head"><strong>${esc(s.caption || 'New photo')}</strong>
          <button type="button" class="icon-btn" data-act="up" title="Move up" aria-label="Move up">↑</button>
          <button type="button" class="icon-btn" data-act="down" title="Move down" aria-label="Move down">↓</button>
          <button type="button" class="icon-btn remove" data-act="remove" title="Remove" aria-label="Remove photo">✕</button>
        </div>
        <div class="story-row">
          <img data-thumb src="${esc(s.src)}" alt="" onerror="this.style.visibility='hidden'" onload="this.style.visibility='visible'">
          <div class="grid1">
            <div class="field"><label>Photo URL (or upload below)</label><input data-field="src" class="mono" value="${esc(s.src)}"></div>
            <div class="field"><label>Caption pill</label><input data-field="caption" value="${esc(s.caption)}"></div>
            <div class="field"><label>…or upload a photo (kept small — under ~300 KB)</label><input type="file" data-upload accept="image/*"></div>
          </div>
        </div>
      </div>`).join('');

    $$('.repeat-card', wrap).forEach((card) => {
      const idx = parseInt(card.dataset.ev, 10);
      const thumb = $('[data-thumb]', card);
      $$('[data-field]', card).forEach((input) => {
        input.addEventListener('input', () => {
          state.story[idx][input.dataset.field] = input.value;
          if (input.dataset.field === 'src' && thumb) { thumb.src = input.value; thumb.style.visibility = 'visible'; }
          if (input.dataset.field === 'caption') {
            const title = $('.repeat-head strong', card);
            if (title) title.textContent = input.value || 'New photo';
          }
          setDirty(true);
        });
      });
      const uploader = $('[data-upload]', card);
      if (uploader) {
        uploader.addEventListener('change', () => {
          const file = uploader.files && uploader.files[0];
          if (!file) return;
          if (file.size > 400 * 1024) { toast('Photo too large — please use one under 400 KB, or host it and paste the URL.'); uploader.value = ''; return; }
          const reader = new FileReader();
          reader.onload = () => {
            state.story[idx].src = String(reader.result);
            const srcInput = $('[data-field="src"]', card);
            if (srcInput) srcInput.value = state.story[idx].src.slice(0, 60) + '…';
            if (thumb) { thumb.src = state.story[idx].src; thumb.style.visibility = 'visible'; }
            setDirty(true);
            toast('Photo attached — press Save changes to publish.');
          };
          reader.readAsDataURL(file);
        });
      }
      $$('[data-act]', card).forEach((btn) => {
        btn.addEventListener('click', () => {
          const act = btn.dataset.act;
          const arr = state.story;
          if (act === 'remove') arr.splice(idx, 1);
          else if (act === 'up' && idx > 0) [arr[idx - 1], arr[idx]] = [arr[idx], arr[idx - 1]];
          else if (act === 'down' && idx < arr.length - 1) [arr[idx + 1], arr[idx]] = [arr[idx], arr[idx + 1]];
          else return;
          renderStory();
          setDirty(true);
        });
      });
    });
  }

  function renderAll() {
    fillForm();
    renderEvents();
    renderStory();
  }

  /* ---------- tabs ---------- */
  function bindTabs() {
    $$('.tab').forEach((tab) => {
      tab.addEventListener('click', () => {
        $$('.tab').forEach((t) => t.classList.toggle('active', t === tab));
        $$('.panel').forEach((p) => p.classList.toggle('active', p.dataset.panel === tab.dataset.tab));
        if (tab.dataset.tab === 'responses') loadRsvps();
        window.scrollTo({ top: 0, behavior: 'smooth' });
      });
    });
  }

  /* ---------- save / load ---------- */
  async function loadContent() {
    try {
      const { ok, body } = await api('/api/content');
      if (ok && body && body.content) {
        state = merge(clone(DEFAULTS), body.content);
        offline = body.storage !== 'neon';
        setStorageStatus(offline
          ? '⚠ API reachable but Neon is not configured — showing defaults'
          : 'Connected to Neon' + (body.updatedAt ? ' · last saved ' + new Date(body.updatedAt).toLocaleString() : ''));
        if (offline) $('#offlineBanner').hidden = false;
        return;
      }
      throw new Error('bad response');
    } catch (e) {
      offline = true;
      setStorageStatus('⚠ Offline mode — API unreachable');
      $('#offlineBanner').hidden = false;
    }
  }

  async function saveContent() {
    if (offline) { toast('Offline — deploy with the Neon API first (see README), or use Export JSON.'); return; }
    const btn = $('#saveBtn');
    btn.disabled = true;
    const original = btn.textContent;
    btn.textContent = 'Saving…';
    try {
      const { status, ok, body } = await api('/api/content', {
        method: 'PUT',
        headers: authHeaders(),
        body: JSON.stringify({ content: state })
      });
      if (status === 401) { toast('Session expired — please log in again.'); logout(); return; }
      if (status === 503) { toast((body && body.error) || 'Admin password is not configured on the server.'); return; }
      if (status === 413) { toast((body && body.error) || 'Content too large.'); return; }
      if (!ok) { toast('Save failed (' + status + ') — ' + ((body && body.error) || 'try again.')); return; }
      if (body && body.content) state = merge(clone(DEFAULTS), body.content);
      renderAll();
      setDirty(false, 'Saved ✓ ' + new Date().toLocaleTimeString());
      setStorageStatus('Connected to Neon · last saved ' + new Date().toLocaleString());
      toast('Saved — the invitation is updated for all guests.');
      reloadPreview();
    } catch (e) {
      toast('Could not reach the API. Check your connection / deployment.');
    } finally {
      btn.disabled = offline;
      btn.textContent = original;
    }
  }

  function reloadPreview() {
    const frame = $('#previewFrame');
    if (frame) frame.src = 'index.html?t=' + Date.now();
  }

  /* ---------- RSVPs ---------- */
  async function loadRsvps() {
    const wrap = $('#rsvpTableWrap');
    if (offline) { wrap.innerHTML = '<p class="hint">RSVPs live in Neon — deploy the API to see them here.</p>'; return; }
    wrap.innerHTML = '<p class="hint">Loading…</p>';
    try {
      const { status, ok, body } = await api('/api/rsvps', { headers: authHeaders() });
      if (status === 401) { logout(); return; }
      if (!ok) { wrap.innerHTML = '<p class="hint">Could not load RSVPs (' + status + ').</p>'; return; }
      rsvpCache = (body && body.rsvps) || [];
      renderRsvps();
    } catch (e) {
      wrap.innerHTML = '<p class="hint">Could not reach the API.</p>';
    }
  }

  function relTime(iso) {
    if (!iso) return '';
    const t = new Date(iso).getTime();
    if (isNaN(t)) return '';
    const s = Math.max(0, Math.floor((Date.now() - t) / 1000));
    if (s < 60) return 'just now';
    const m = Math.floor(s / 60);
    if (m < 60) return m + 'm ago';
    const h = Math.floor(m / 60);
    if (h < 24) return h + 'h ago';
    const d = Math.floor(h / 24);
    if (d < 30) return d + 'd ago';
    return new Date(iso).toLocaleDateString();
  }
  function initials(name) {
    return String(name || '?').trim().split(/\s+/).slice(0, 2)
      .map((w) => w.charAt(0).toUpperCase()).join('') || '?';
  }
  function isAccept(r) { return r.attend !== 'Regretfully Declines'; }
  function filteredRsvps() {
    let list = [...rsvpCache];
    if (rsvpFilter === 'accept') list = list.filter(isAccept);
    else if (rsvpFilter === 'decline') list = list.filter((r) => !isAccept(r));
    const q = rsvpQuery.trim().toLowerCase();
    if (q) {
      list = list.filter((r) =>
        [r.name, r.phone, r.message].some((v) => String(v || '').toLowerCase().includes(q)));
    }
    if (rsvpSort === 'old') list.reverse();
    else if (rsvpSort === 'name') list.sort((a, b) => String(a.name).localeCompare(String(b.name)));
    else if (rsvpSort === 'guests') list.sort((a, b) => (b.guests || 0) - (a.guests || 0));
    /* 'new' = API order (newest first) */
    return list;
  }

  function renderRsvps() {
    const wrap = $('#rsvpTableWrap');
    if (!wrap) return;
    const total = rsvpCache.length;
    const accepted = rsvpCache.filter(isAccept);
    const expected = accepted.reduce((sum, r) => sum + (parseInt(r.guests, 10) || 0), 0);
    const set = (id, v) => { const el = $(id); if (el) el.textContent = v; };
    set('#statTotal', total);
    set('#statAccept', accepted.length);
    set('#statDecline', total - accepted.length);
    set('#statGuests', expected);

    const badge = $('#rsvpCount');
    if (badge) { badge.hidden = !total; badge.textContent = total; }
    const upd = $('#rsvpUpdated');
    if (upd) upd.textContent = total
      ? `${expected} guest(s) expected at the venue · ${accepted.length} attending · ${total - accepted.length} declined.`
      : 'No responses yet.';

    if (!total) {
      wrap.innerHTML = `<div class="empty-state">
        <div class="ring" aria-hidden="true">♥</div>
        <h3>No RSVPs yet</h3>
        <p>As guests open the invitation and respond, their answers will appear here —
           with phone numbers, guest counts and messages for the couple.<br>
           Share the invitation link, then hit <strong>Reload</strong> to check for new responses.</p>
      </div>`;
      return;
    }

    const list = filteredRsvps();
    if (!list.length) {
      wrap.innerHTML = `<div class="empty-state">
        <div class="ring" aria-hidden="true">⌕</div>
        <h3>No guests match</h3>
        <p>Nothing matches the current search/filter. Try a different name, or clear the filter above.</p>
      </div>`;
      return;
    }

    const rows = list.map((r) => {
      const accepts = isAccept(r);
      const when = r.created_at ? new Date(r.created_at).toLocaleString() : '—';
      const rel = relTime(r.created_at);
      const telHref = r.phone ? String(r.phone).replace(/[^\d+]/g, '') : '';
      const waDigits = r.phone ? String(r.phone).replace(/\D/g, '') : '';
      const phoneCell = r.phone
        ? `<span class="phone-links"><a href="tel:${esc(telHref)}">${esc(r.phone)}</a>` +
          (waDigits.length >= 7
            ? `<a class="mini-btn" href="https://wa.me/${esc(waDigits)}" target="_blank" rel="noopener" title="Message on WhatsApp" aria-label="WhatsApp ${esc(r.name)}">💬</a>`
            : '') + '</span>'
        : '<span class="pill no">not given</span>';
      return `<tr>
        <td data-label="Guest"><div class="guest-cell"><span class="avatar" aria-hidden="true">${esc(initials(r.name))}</span>
          <span><span class="guest-name">${esc(r.name)}</span><br><span class="guest-when">${esc(when)}${rel ? ' · ' + esc(rel) : ''}</span></span></div></td>
        <td data-label="Phone">${phoneCell}</td>
        <td data-label="Response"><span class="pill${accepts ? '' : ' no'}">${esc(r.attend || '—')}</span></td>
        <td data-label="Guests">${r.guests == null ? '—' : esc(r.guests)}</td>
        <td data-label="Message" class="msg-cell"><span class="msg">${r.message ? esc(r.message) : '<span class="dim">—</span>'}</span></td>
        <td><button type="button" class="icon-btn remove" data-del="${esc(r.id)}" title="Delete RSVP" aria-label="Delete RSVP from ${esc(r.name)}">✕</button></td>
      </tr>`;
    }).join('');
    wrap.innerHTML = `<table><thead><tr><th>Guest</th><th>Phone</th><th>Response</th><th>Guests</th><th>Message</th><th></th></tr></thead><tbody>${rows}</tbody></table>`;

    /* two-step delete: first click arms ("Sure?"), second click deletes */
    $$('[data-del]', wrap).forEach((btn) => {
      btn.addEventListener('click', async () => {
        if (!btn.classList.contains('confirming')) {
          btn.classList.add('confirming');
          btn.textContent = 'Sure?';
          btn.title = 'Click again to delete permanently';
          setTimeout(() => {
            if (btn.isConnected) { btn.classList.remove('confirming'); btn.innerHTML = '✕'; btn.title = 'Delete RSVP'; }
          }, 3000);
          return;
        }
        try {
          const { ok } = await api('/api/rsvps?id=' + encodeURIComponent(btn.dataset.del), {
            method: 'DELETE', headers: authHeaders()
          });
          if (ok) { toast('RSVP deleted.'); loadRsvps(); } else toast('Delete failed.');
        } catch (e) { toast('Delete failed — could not reach the API.'); }
      });
    });
  }

  function exportCsv() {
    const list = filteredRsvps();
    if (!list.length) { toast('No RSVPs to export for the current filter.'); return; }
    const cell = (v) => '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"';
    const lines = [['Name', 'Phone', 'Response', 'Guests', 'Message', 'Language', 'Submitted'].join(',')];
    list.forEach((r) => lines.push([r.name, r.phone, r.attend, r.guests, r.message, r.lang, r.created_at].map(cell).join(',')));
    download(new Blob([lines.join('\n')], { type: 'text/csv' }), 'rsvps.csv');
    toast('Downloaded ' + list.length + ' RSVP(s) as CSV.');
  }

  /* ---------- export / import / reset ---------- */
  function download(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  }
  function exportJson() {
    download(new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' }), 'site-content.json');
    toast('Backup downloaded.');
  }
  function importJson(file) {
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        const content = parsed.content || parsed;
        if (!content || typeof content !== 'object' || !content.couple) throw new Error('no content');
        state = merge(clone(DEFAULTS), content);
        renderAll();
        setDirty(true);
        toast('Imported — press Save changes to publish to Neon.');
      } catch (e) {
        toast('That file does not look like a site-content backup.');
      }
    };
    reader.readAsText(file);
  }

  /* ---------- auth / entry ---------- */
  function enterApp() {
    $('#loginView').hidden = true;
    $('#adminApp').hidden = false;
    window.scrollTo(0, 0);
    initApp();
  }
  async function initApp() {
    /* bind listeners only once — re-login after logout must not stack them */
    if (!appInitialized) {
      bindForm();
      bindTabs();
      appInitialized = true;
    }
    await loadContent();
    renderAll();
    setDirty(false);
    loadRsvps();
    reloadPreview();
    window.scrollTo(0, 0);
  }
  function logout() {
    try { sessionStorage.removeItem('adminPass'); } catch (e) {}
    password = '';
    $('#adminApp').hidden = true;
    $('#loginView').hidden = false;
    showLoginError('');
    const p = $('#passInput');
    if (p) p.value = '';
    window.scrollTo(0, 0);
  }

  function bindChrome() {
    $('#saveBtn').addEventListener('click', saveContent);
    $('#logoutBtn').addEventListener('click', () => { logout(); toast('Logged out.'); });
    $('#reloadPreview').addEventListener('click', reloadPreview);
    $('#reloadRsvps').addEventListener('click', loadRsvps);
    $('#exportCsvBtn').addEventListener('click', exportCsv);
    const rsvpSearch = $('#rsvpSearch');
    if (rsvpSearch) rsvpSearch.addEventListener('input', () => { rsvpQuery = rsvpSearch.value; renderRsvps(); });
    $$('.chip').forEach((chip) => {
      chip.addEventListener('click', () => {
        rsvpFilter = chip.dataset.filter;
        $$('.chip').forEach((c) => c.classList.toggle('active', c === chip));
        renderRsvps();
      });
    });
    const rsvpSortSel = $('#rsvpSort');
    if (rsvpSortSel) rsvpSortSel.addEventListener('change', () => { rsvpSort = rsvpSortSel.value; renderRsvps(); });
    $('#exportBtn').addEventListener('click', exportJson);
    $('#resetBtn').addEventListener('click', () => {
      if (!confirm('Reset the editor to factory defaults? (Nothing is published until you Save.)')) return;
      state = clone(DEFAULTS);
      renderAll();
      setDirty(true);
      toast('Editor reset to defaults — Save to publish.');
    });
    const imp = $('#importFile');
    if (imp) imp.addEventListener('change', () => { if (imp.files && imp.files[0]) importJson(imp.files[0]); });
    $('#addEventBtn').addEventListener('click', () => {
      state.events.push({
        icon: 'mata', when: '', name: 'New Event', where: '', dressLabel: 'Dress Code',
        dressValue: '', swatch: '#e8d5ae',
        gradient: 'radial-gradient(90px 70px at 30% 18%,rgba(255,215,140,.85),transparent 70%),linear-gradient(180deg,#ffb26b 0%,#ef6a44 40%,#fff3f0 66%,#ffffff 100%)'
      });
      renderEvents();
      setDirty(true);
    });
    $('#addStoryBtn').addEventListener('click', () => {
      state.story.push({ src: '', caption: 'New photo' });
      renderStory();
      setDirty(true);
    });
  }

  function showLoginError(msg) {
    const el = $('#loginError');
    if (!el) return;
    el.textContent = msg;
    el.hidden = !msg;
  }

  document.addEventListener('DOMContentLoaded', () => {
    bindChrome();
    if (!DEFAULTS) {
      showLoginError('content-defaults.js failed to load — make sure it sits next to admin.html.');
      return;
    }
    $('#loginForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      showLoginError('');
      password = $('#passInput').value || '';
      const btn = $('#loginForm button[type="submit"]');
      const btnOriginal = btn ? btn.textContent : '';
      if (btn) { btn.disabled = true; btn.textContent = 'Checking…'; }
      try {
        const { status, body } = await api('/api/rsvps', { headers: authHeaders() });
        if (status === 200) {
          try { sessionStorage.setItem('adminPass', password); } catch (err) {}
          enterApp();
          return;
        }
        if (status === 401) { showLoginError('Incorrect password.'); return; }
        if (status === 503) {
          showLoginError((body && body.error) || 'ADMIN_PASSWORD is not set on the server yet.');
          return;
        }
        showLoginError('Unexpected response (' + status + ').');
      } catch (err) {
        showLoginError('Cannot reach the API. Deploy this site with its serverless functions (Vercel) and set DATABASE_URL + ADMIN_PASSWORD — or continue offline below.');
      } finally {
        if (btn) { btn.disabled = false; btn.textContent = btnOriginal; }
      }
    });
    $('#offlineBtn').addEventListener('click', () => {
      password = '';
      offline = true;
      enterApp();
    });

    /* returning session: straight back in if the saved password verifies */
    if (password) {
      api('/api/rsvps', { headers: authHeaders() })
        .then(({ status }) => { if (status === 200) enterApp(); })
        .catch(() => { /* stay on login */ });
    }
  });
})();
