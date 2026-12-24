/*
 * api/content.js — GET/PUT the invitation content stored in Neon.
 *
 *   GET  /api/content   public  → { content, updatedAt, storage }
 *   PUT  /api/content   admin   → saves { content } (x-admin-password header)
 *
 * If Neon is unreachable the GET still returns factory defaults with
 * storage:"fallback" so the invitation never goes blank.
 */
const store = require('../lib/store.js');
const { requireAdmin } = require('../lib/auth.js');

function json(res, status, body) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', status === 200 ? 'no-cache' : 'no-store');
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
    if (req.method === 'GET') {
      try {
        const { content, updatedAt } = await store.getContent();
        return json(res, 200, { content, updatedAt, storage: 'neon' });
      } catch (e) {
        return json(res, 200, {
          content: store.DEFAULT_CONTENT,
          updatedAt: null,
          storage: 'fallback',
          note: 'Neon unreachable — serving defaults'
        });
      }
    }

    if (req.method === 'PUT' || req.method === 'POST') {
      const auth = requireAdmin(req);
      if (!auth.ok) return json(res, auth.status, { error: auth.error });
      const body = parseBody(req);
      const content = body && (body.content || body);
      if (!content || typeof content !== 'object') {
        return json(res, 400, { error: 'Expected JSON body: { "content": { ... } }' });
      }
      const saved = await store.saveContent(content);
      return json(res, 200, { ok: true, updatedAt: saved.updatedAt, content: saved.content });
    }

    res.setHeader('Allow', 'GET, PUT');
    return json(res, 405, { error: 'Method not allowed' });
  } catch (e) {
    if (e && e.code === 'TOO_LARGE') return json(res, 413, { error: e.message });
    console.error('api/content error:', e);
    return json(res, 500, { error: 'Server error' });
  }
};
