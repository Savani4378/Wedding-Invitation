/*
 * lib/auth.js — admin authentication for the serverless API.
 *
 * The admin password lives ONLY in the ADMIN_PASSWORD environment variable
 * on the server (set it in Vercel → Settings → Environment Variables).
 * The admin page sends it as the `x-admin-password` header over HTTPS.
 * If ADMIN_PASSWORD is unset, admin writes are refused (secure default).
 */
const crypto = require('crypto');

function timingSafeEqual(a, b) {
  const bufA = Buffer.from(String(a));
  const bufB = Buffer.from(String(b));
  if (bufA.length !== bufB.length) {
    /* still burn a comparison to avoid leaking length via timing */
    crypto.timingSafeEqual(bufA, bufA);
    return false;
  }
  return crypto.timingSafeEqual(bufA, bufB);
}

/*
 * Returns one of:
 *   { ok: true }
 *   { ok: false, status: 401, error: 'Unauthorized' }
 *   { ok: false, status: 503, error: 'ADMIN_PASSWORD is not configured...' }
 */
function requireAdmin(req) {
  const expected = process.env.ADMIN_PASSWORD;
  if (!expected) {
    return {
      ok: false,
      status: 503,
      error: 'Admin password is not configured on the server. Set the ADMIN_PASSWORD environment variable (see README).'
    };
  }
  const headers = req.headers || {};
  let provided = headers['x-admin-password'] || '';
  if (!provided) {
    const auth = headers.authorization || '';
    if (typeof auth === 'string' && auth.toLowerCase().startsWith('bearer ')) {
      provided = auth.slice(7).trim();
    }
  }
  if (!provided || !timingSafeEqual(provided, expected)) {
    return { ok: false, status: 401, error: 'Unauthorized' };
  }
  return { ok: true };
}

module.exports = { requireAdmin, timingSafeEqual };
