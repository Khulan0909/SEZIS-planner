// Нууц үг (scrypt) болон token (HMAC-SHA256) — гадны сангүй.
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

// .env-д SESSION_SECRET байвал түүнийг ашиглана (Render зэрэг файл хадгалдаггүй орчинд заавал).
// Үгүй бол data/.secret файлд үүсгэж хадгална.
let SECRET = (process.env.SESSION_SECRET || '').trim();
if (!SECRET && process.env.VERCEL) {
  // Vercel-ийн инстанц бүр өөр түлхүүртэй болбол нэвтрэлт тасарна
  console.error('[auth] SESSION_SECRET тохируулаагүй байна — Vercel Environment Variables-д нэмнэ үү.');
  SECRET = crypto.createHash('sha256').update('studyremind:' + (process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || 'dev')).digest('hex');
} else if (!SECRET) {
  const dir = process.env.DATA_DIR || path.join(__dirname, '..', 'data');
  const SECRET_FILE = path.join(dir, '.secret');
  try { SECRET = fs.readFileSync(SECRET_FILE, 'utf8'); } catch (_) {
    SECRET = crypto.randomBytes(32).toString('hex');
    try { fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(SECRET_FILE, SECRET); } catch (_) { /* зөвхөн санах ойд */ }
  }
}

function hashPassword(password, salt = crypto.randomBytes(16).toString('hex')) {
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return { salt, hash };
}

function verifyPassword(password, salt, hash) {
  const h = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(hash, 'hex');
  return h.length === expected.length && crypto.timingSafeEqual(h, expected);
}

const b64 = (s) => Buffer.from(s).toString('base64url');

function signToken(payload, ttlSeconds) {
  const body = b64(JSON.stringify({ ...payload, exp: Math.floor(Date.now() / 1000) + ttlSeconds }));
  const sig = crypto.createHmac('sha256', SECRET).update(body).digest('base64url');
  return `${body}.${sig}`;
}

function verifyToken(token) {
  if (!token || !token.includes('.')) return null;
  const [body, sig] = token.split('.');
  const expected = crypto.createHmac('sha256', SECRET).update(body).digest('base64url');
  if (sig.length !== expected.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return null;
  const payload = JSON.parse(Buffer.from(body, 'base64url').toString());
  if (payload.exp < Date.now() / 1000) return null;
  return payload;
}

module.exports = { hashPassword, verifyPassword, signToken, verifyToken };
