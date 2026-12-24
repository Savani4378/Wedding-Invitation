/*
 * lib/store.js — Neon (serverless Postgres) storage for the invitation.
 *
 * Uses @neondatabase/serverless (pure HTTP driver, no native deps — ideal
 * for Vercel/edge functions). The connection string comes exclusively from
 * the DATABASE_URL environment variable on the server; it is never sent
 * to the browser.
 *
 * Tables are created lazily on first use, so no manual SQL step is needed
 * (sql/schema.sql is kept as documentation / for manual setups).
 */
const { neon } = require('@neondatabase/serverless');
const DEFAULT_CONTENT = require('../content-defaults.js');

let _sql = null;
let _ensured = null;

function db() {
  if (!_sql) {
    if (!process.env.DATABASE_URL) {
      const err = new Error('DATABASE_URL is not configured');
      err.code = 'NO_DATABASE_URL';
      throw err;
    }
    _sql = neon(process.env.DATABASE_URL);
  }
  return _sql;
}

async function ensureTables() {
  if (!_ensured) {
    const sql = db();
    _ensured = (async () => {
      await sql`
        CREATE TABLE IF NOT EXISTS site_content (
          id         int PRIMARY KEY CHECK (id = 1),
          content    jsonb NOT NULL,
          updated_at timestamptz NOT NULL DEFAULT now()
        )`;
      await sql`
        CREATE TABLE IF NOT EXISTS rsvps (
          id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
          name       text NOT NULL,
          phone      text,
          attend     text,
          guests     int,
          message    text,
          lang       text,
          payload    jsonb NOT NULL DEFAULT '{}'::jsonb,
          created_at timestamptz NOT NULL DEFAULT now()
        )`;
    })();
  }
  return _ensured;
}

/* ---------- content ---------- */

function isPlainObject(v) {
  return v !== null && typeof v === 'object' && !Array.isArray(v);
}

/* Deep-merge `over` onto a clone of `base`; arrays/scalars from `over` win
 * when present and correctly typed. Unknown keys are dropped. */
function mergeContent(base, over) {
  if (!isPlainObject(over)) return base;
  const out = Array.isArray(base) ? [...base] : { ...base };
  for (const key of Object.keys(base)) {
    if (!(key in over)) continue;
    const b = base[key];
    const o = over[key];
    if (Array.isArray(b)) {
      if (Array.isArray(o)) out[key] = o;
    } else if (isPlainObject(b)) {
      out[key] = isPlainObject(o) ? mergeContent(b, o) : b;
    } else if (o !== undefined && o !== null && typeof o === typeof b) {
      out[key] = o;
    } else if (typeof b === 'boolean' && typeof o === 'boolean') {
      out[key] = o;
    }
  }
  return out;
}

function clampStr(v, max) {
  return typeof v === 'string' ? v.slice(0, max) : v;
}

/* Validate/clamp admin-supplied content before it is stored. */
function sanitizeContent(input) {
  const merged = mergeContent(JSON.parse(JSON.stringify(DEFAULT_CONTENT)), input);

  for (const section of ['couple', 'wedding', 'reception', 'venue', 'rsvp']) {
    for (const key of Object.keys(merged[section])) {
      merged[section][key] = clampStr(merged[section][key], 600);
    }
  }
  merged.settings.autoplayMusic = !!merged.settings.autoplayMusic;
  for (const key of Object.keys(merged.settings.show)) {
    merged.settings.show[key] = !!merged.settings.show[key];
  }
  for (const key of Object.keys(merged.settings.theme)) {
    const v = merged.settings.theme[key];
    merged.settings.theme[key] =
      typeof v === 'string' && /^#[0-9a-fA-F]{3,8}$/.test(v) ? v : DEFAULT_CONTENT.settings.theme[key];
  }

  const EVENT_FIELDS = ['icon', 'when', 'name', 'where', 'dressLabel', 'dressValue', 'swatch', 'gradient'];
  merged.events = (Array.isArray(merged.events) ? merged.events : [])
    .slice(0, 30)
    .map((ev) => {
      const out = {};
      for (const f of EVENT_FIELDS) out[f] = typeof ev?.[f] === 'string' ? ev[f].slice(0, 2000) : '';
      return out;
    })
    .filter((ev) => ev.name || ev.when);

  merged.story = (Array.isArray(merged.story) ? merged.story : [])
    .slice(0, 30)
    .map((s) => ({
      /* src may be an http(s)/relative URL or a bounded data: URL upload */
      src: typeof s?.src === 'string' ? s.src.slice(0, 900000) : '',
      caption: typeof s?.caption === 'string' ? s.caption.slice(0, 200) : ''
    }))
    .filter((s) => s.src);

  if (JSON.stringify(merged).length > 900000) {
    const err = new Error('Content is too large (max ~900 KB). Compress or host story photos instead of uploading large data URLs.');
    err.code = 'TOO_LARGE';
    throw err;
  }
  return merged;
}

async function getContent() {
  await ensureTables();
  const sql = db();
  const rows = await sql`SELECT content, updated_at FROM site_content WHERE id = 1`;
  if (!rows.length) return { content: JSON.parse(JSON.stringify(DEFAULT_CONTENT)), updatedAt: null };
  return { content: rows[0].content, updatedAt: rows[0].updated_at };
}

async function saveContent(content) {
  await ensureTables();
  const sql = db();
  const clean = sanitizeContent(content);
  const rows = await sql`
    INSERT INTO site_content (id, content, updated_at)
    VALUES (1, ${JSON.stringify(clean)}::jsonb, now())
    ON CONFLICT (id) DO UPDATE SET content = EXCLUDED.content, updated_at = now()
    RETURNING updated_at`;
  return { content: clean, updatedAt: rows[0] ? rows[0].updated_at : new Date().toISOString() };
}

/* ---------- RSVPs ---------- */

function validateRsvp(input) {
  const data = isPlainObject(input) ? input : {};
  const name = typeof data.name === 'string' ? data.name.trim().slice(0, 120) : '';
  if (!name) return { error: 'Please tell us your name' };
  const phone = typeof data.phone === 'string' ? data.phone.trim().slice(0, 40) : '';
  if (phone) {
    const cleaned = phone.replace(/[\s().-]/g, '');
    if (!/^\+?\d{7,15}$/.test(cleaned)) return { error: 'Please enter a valid phone number' };
  }
  let guests = parseInt(data.guests, 10);
  if (!Number.isFinite(guests)) guests = 1;
  guests = Math.min(20, Math.max(1, guests));
  const attend =
    data.attend === 'Regretfully Declines' ? 'Regretfully Declines' : 'Joyfully Accepts';
  const message = typeof data.message === 'string' ? data.message.trim().slice(0, 1000) : '';
  const lang = data.lang === 'gu' ? 'gu' : 'en';
  return { value: { name, phone: phone || null, attend, guests, message: message || null, lang } };
}

async function addRsvp(input) {
  const { value, error } = validateRsvp(input);
  if (error) {
    const err = new Error(error);
    err.code = 'VALIDATION';
    err.status = 400;
    throw err;
  }
  await ensureTables();
  const sql = db();
  const rows = await sql`
    INSERT INTO rsvps (name, phone, attend, guests, message, lang, payload)
    VALUES (${value.name}, ${value.phone}, ${value.attend}, ${value.guests},
            ${value.message}, ${value.lang}, ${JSON.stringify(value)}::jsonb)
    RETURNING id, created_at`;
  return rows[0] || null;
}

async function listRsvps(limit = 500) {
  await ensureTables();
  const sql = db();
  const lim = Math.min(1000, Math.max(1, parseInt(limit, 10) || 500));
  return sql`
    SELECT id, name, phone, attend, guests, message, lang, created_at
    FROM rsvps ORDER BY created_at DESC LIMIT ${lim}`;
}

async function deleteRsvp(id) {
  if (!id || typeof id !== 'string') return false;
  await ensureTables();
  const sql = db();
  const rows = await sql`DELETE FROM rsvps WHERE id = ${id}::uuid RETURNING id`;
  return rows.length > 0;
}

module.exports = {
  DEFAULT_CONTENT,
  mergeContent,
  sanitizeContent,
  validateRsvp,
  getContent,
  saveContent,
  addRsvp,
  listRsvps,
  deleteRsvp
};
