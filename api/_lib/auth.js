const crypto = require('crypto');
const { DEFAULT_ADMIN_PASSWORD } = require('./defaults');

const COOKIE_NAME = 'sj_admin_session';
const SESSION_TTL_SECONDS = 60 * 60 * 12; // 12 hours

function getAdminPassword() {
  return process.env.ADMIN_PASSWORD || DEFAULT_ADMIN_PASSWORD;
}

function getSessionSecret() {
  return (
    process.env.ADMIN_SESSION_SECRET ||
    process.env.ADMIN_PASSWORD ||
    DEFAULT_ADMIN_PASSWORD
  );
}

function base64UrlEncode(input) {
  return Buffer.from(input)
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
}

function base64UrlDecode(input) {
  const normalized = input.replace(/-/g, '+').replace(/_/g, '/');
  const padding = normalized.length % 4 === 0 ? '' : '='.repeat(4 - (normalized.length % 4));
  return Buffer.from(normalized + padding, 'base64').toString('utf8');
}

function sign(value) {
  return crypto
    .createHmac('sha256', getSessionSecret())
    .update(value)
    .digest('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
}

function safeEqual(a, b) {
  const bufA = Buffer.from(String(a));
  const bufB = Buffer.from(String(b));
  if (bufA.length !== bufB.length) {
    // Keep timing roughly constant even when lengths differ.
    crypto.timingSafeEqual(bufA, bufA);
    return false;
  }
  return crypto.timingSafeEqual(bufA, bufB);
}

function checkPassword(password) {
  return safeEqual(password || '', getAdminPassword());
}

function createToken() {
  const payload = { role: 'admin', exp: Math.floor(Date.now() / 1000) + SESSION_TTL_SECONDS };
  const encoded = base64UrlEncode(JSON.stringify(payload));
  return `${encoded}.${sign(encoded)}`;
}

function verifyToken(token) {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, signature] = parts;
  if (!safeEqual(signature, sign(encoded))) return null;
  try {
    const payload = JSON.parse(base64UrlDecode(encoded));
    if (!payload || payload.role !== 'admin') return null;
    if (typeof payload.exp !== 'number' || payload.exp < Math.floor(Date.now() / 1000)) {
      return null;
    }
    return payload;
  } catch {
    return null;
  }
}

function parseCookies(req) {
  const header = req.headers && req.headers.cookie;
  const cookies = {};
  if (!header) return cookies;
  for (const part of header.split(';')) {
    const index = part.indexOf('=');
    if (index === -1) continue;
    const key = part.slice(0, index).trim();
    const value = part.slice(index + 1).trim();
    if (!key) continue;
    try {
      cookies[key] = decodeURIComponent(value);
    } catch {
      cookies[key] = value;
    }
  }
  return cookies;
}

function isSecureRequest(req) {
  if (process.env.VERCEL) return true;
  if (req.headers && req.headers['x-forwarded-proto'] === 'https') return true;
  return Boolean(req.socket && req.socket.encrypted);
}

function getSessionFromRequest(req) {
  const cookies = parseCookies(req);
  return verifyToken(cookies[COOKIE_NAME]);
}

function isAuthenticated(req) {
  return Boolean(getSessionFromRequest(req));
}

function buildSessionCookie(req, token, maxAge) {
  const parts = [
    `${COOKIE_NAME}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${maxAge}`,
  ];
  if (isSecureRequest(req)) parts.push('Secure');
  return parts.join('; ');
}

function setSessionCookie(req, res) {
  const token = createToken();
  res.setHeader('Set-Cookie', buildSessionCookie(req, token, SESSION_TTL_SECONDS));
  return token;
}

function clearSessionCookie(req, res) {
  res.setHeader('Set-Cookie', buildSessionCookie(req, '', 0));
}

module.exports = {
  COOKIE_NAME,
  checkPassword,
  createToken,
  verifyToken,
  getSessionFromRequest,
  isAuthenticated,
  setSessionCookie,
  clearSessionCookie,
};
