const {
  checkPassword,
  isAuthenticated,
  setSessionCookie,
  clearSessionCookie,
} = require('./_lib/auth');
const { sendJson, readBody, methodNotAllowed, handleError } = require('./_lib/http');

module.exports = async (req, res) => {
  try {
    if (req.method === 'GET') {
      return sendJson(res, 200, { authenticated: isAuthenticated(req) });
    }

    if (req.method === 'POST') {
      const body = await readBody(req);
      const action = body.action || 'login';

      if (action === 'logout') {
        clearSessionCookie(req, res);
        return sendJson(res, 200, { ok: true });
      }

      if (action !== 'login') {
        return sendJson(res, 400, { error: 'Invalid action' });
      }

      const password = typeof body.password === 'string' ? body.password : '';
      if (!password) {
        return sendJson(res, 400, { error: 'Password is required' });
      }

      if (!checkPassword(password)) {
        return sendJson(res, 401, { error: 'Incorrect password. Please try again.' });
      }

      setSessionCookie(req, res);
      return sendJson(res, 200, { ok: true, authenticated: true });
    }

    return methodNotAllowed(res, ['GET', 'POST']);
  } catch (error) {
    return handleError(res, error);
  }
};
