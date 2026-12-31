// Small helpers for Vercel/Node serverless functions.

function sendJson(res, status, data, extraHeaders = {}) {
  const body = JSON.stringify(data);
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  for (const [key, value] of Object.entries(extraHeaders)) {
    res.setHeader(key, value);
  }
  res.end(body);
}

async function readBody(req) {
  if (req.body !== undefined && req.body !== null) {
    if (Buffer.isBuffer(req.body)) {
      const text = req.body.toString('utf8');
      return text ? safeJsonParse(text) : {};
    }
    if (typeof req.body === 'string') {
      return req.body ? safeJsonParse(req.body) : {};
    }
    if (typeof req.body === 'object') {
      return req.body;
    }
  }

  const chunks = [];
  for await (const chunk of req) {
    chunks.push(typeof chunk === 'string' ? Buffer.from(chunk) : chunk);
  }
  const text = Buffer.concat(chunks).toString('utf8');
  return text ? safeJsonParse(text) : {};
}

function safeJsonParse(text) {
  try {
    const parsed = JSON.parse(text);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function methodNotAllowed(res, allowed) {
  return sendJson(res, 405, { error: 'Method not allowed' }, { Allow: allowed.join(', ') });
}

function getQuery(req) {
  try {
    return new URL(req.url, 'http://localhost').searchParams;
  } catch {
    return new URLSearchParams();
  }
}

function getClientIp(req) {
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.length) {
    return forwarded.split(',')[0].trim();
  }
  return (req.socket && req.socket.remoteAddress) || 'unknown';
}

function handleError(res, error) {
  if (error && (error.name === 'StorageConfigError' || error.statusCode === 503)) {
    return sendJson(res, 503, {
      error:
        error.message ||
        'Persistent storage is not configured for this deployment.',
    });
  }
  if (error && error.statusCode && error.statusCode >= 400 && error.statusCode < 500) {
    return sendJson(res, error.statusCode, { error: error.message || 'Bad request' });
  }
  console.error('API error:', error);
  return sendJson(res, 500, { error: 'Internal server error' });
}

function badRequest(message, statusCode = 400) {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
}

module.exports = {
  sendJson,
  readBody,
  methodNotAllowed,
  getQuery,
  getClientIp,
  handleError,
  badRequest,
};
