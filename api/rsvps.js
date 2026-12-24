/*
 * api/rsvps.js — guest RSVPs stored in Neon.
 *
 *   POST   /api/rsvps        public → create an RSVP { name, phone?, attend, guests, message?, lang? }
 *   GET    /api/rsvps        admin  → list RSVPs (newest first)
 *   DELETE /api/rsvps?id=…   admin  → delete one RSVP
 *
 * Admin calls need the x-admin-password header (see lib/auth.js).
 */
const store = require('../lib/store.js');
const { requireAdmin } = require('../lib/auth.js');

function json(res, status, body) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(body));
}

function parseBody(req) {
  if (req.body && typeof req.body === 'object') return req.body;
  if (typeof req.body === 'string' && req.body) {
    try { return JSON.parse(req.body); } catch (e) { return null; }
  }
  return null;
}

module.exports = async (req, res) => {
  try {
    if (req.method === 'POST') {
      const body = parseBody(req);
      if (!body) return json(res, 400, { error: 'Expected a JSON body' });
      const row = await store.addRsvp(body);
      return json(res, 201, { ok: true, id: row && row.id, createdAt: row && row.created_at });
    }

    if (req.method === 'GET') {
      const auth = requireAdmin(req);
      if (!auth.ok) return json(res, auth.status, { error: auth.error });
      const url = new URL(req.url || '/', 'http://localhost');
      const rows = await store.listRsvps(url.searchParams.get('limit') || 500);
      return json(res, 200, { rsvps: rows });
    }

    if (req.method === 'DELETE') {
      const auth = requireAdmin(req);
      if (!auth.ok) return json(res, auth.status, { error: auth.error });
      const url = new URL(req.url || '/', 'http://localhost');
      const id = url.searchParams.get('id') || '';
      const gone = await store.deleteRsvp(id);
      return json(res, gone ? 200 : 404, gone ? { ok: true } : { error: 'RSVP not found' });
    }

    res.setHeader('Allow', 'GET, POST, DELETE');
    return json(res, 405, { error: 'Method not allowed' });
  } catch (e) {
    if (e && e.code === 'VALIDATION') return json(res, e.status || 400, { error: e.message });
    console.error('api/rsvps error:', e);
    return json(res, 500, { error: 'Server error' });
  }
};
