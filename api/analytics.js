const { isAuthenticated } = require('./_lib/auth');
const { recordEvent, summarizeAnalytics } = require('./_lib/analytics');
const { getAnalytics } = require('./_lib/store');
const {
  sendJson,
  readBody,
  methodNotAllowed,
  handleError,
} = require('./_lib/http');

const ALLOWED_TYPES = ['pageview', 'heartbeat', 'click', 'enquiry'];

module.exports = async (req, res) => {
  try {
    if (req.method === 'POST') {
      const body = await readBody(req);
      if (!body || typeof body !== 'object' || Array.isArray(body)) {
        return sendJson(res, 400, { error: 'Invalid payload' });
      }
      if (!ALLOWED_TYPES.includes(body.type)) {
        return sendJson(res, 400, { error: 'Invalid event type' });
      }

      try {
        await recordEvent(body);
      } catch (error) {
        // Tracking must never break the public website.
        console.error('Analytics tracking error:', error);
        return sendJson(res, 202, { ok: false });
      }
      return sendJson(res, 202, { ok: true });
    }

    if (req.method === 'GET') {
      if (!isAuthenticated(req)) {
        return sendJson(res, 401, { error: 'Unauthorized' });
      }
      const analytics = await getAnalytics();
      return sendJson(res, 200, summarizeAnalytics(analytics));
    }

    return methodNotAllowed(res, ['GET', 'POST']);
  } catch (error) {
    return handleError(res, error);
  }
};
