const crypto = require('crypto');
const { getStore, saveStore } = require('./_lib/store');
const { recordEvent } = require('./_lib/analytics');
const { isAuthenticated } = require('./_lib/auth');
const {
  sendJson,
  readBody,
  methodNotAllowed,
  getQuery,
  handleError,
  badRequest,
} = require('./_lib/http');

const MAX_ENQUIRIES = 2000;

function cleanText(value, maxLength) {
  return String(value === undefined || value === null ? '' : value)
    .trim()
    .slice(0, maxLength);
}

module.exports = async (req, res) => {
  try {
    if (req.method === 'GET') {
      if (!isAuthenticated(req)) return sendJson(res, 401, { error: 'Unauthorized' });
      const store = await getStore();
      return sendJson(res, 200, { enquiries: store.enquiries });
    }

    if (req.method === 'POST') {
      const body = await readBody(req);
      const name = cleanText(body.name, 120);
      const phone = cleanText(body.phone, 40);
      const service = cleanText(body.service, 120);
      const message = cleanText(body.message, 2000);

      if (!name) throw badRequest('Name is required');
      if (!phone) throw badRequest('Phone number is required');
      if (!service) throw badRequest('Service is required');

      const enquiry = {
        id: `enq_${crypto.randomBytes(8).toString('hex')}`,
        date: new Date().toISOString().split('T')[0],
        createdAt: new Date().toISOString(),
        name,
        phone,
        service,
        message,
        status: 'pending',
      };

      const store = await getStore();
      store.enquiries.unshift(enquiry);
      if (store.enquiries.length > MAX_ENQUIRIES) {
        store.enquiries = store.enquiries.slice(0, MAX_ENQUIRIES);
      }
      await saveStore(store);

      // Also record the enquiry in website activity analytics.
      try {
        await recordEvent({
          type: 'enquiry',
          sessionId: cleanText(body.sessionId, 80),
          path: cleanText(body.path, 200) || '/',
          label: service,
        });
      } catch (error) {
        console.error('Could not record enquiry analytics:', error);
      }

      return sendJson(res, 201, { ok: true, enquiry });
    }

    if (req.method === 'PATCH' || req.method === 'PUT') {
      if (!isAuthenticated(req)) return sendJson(res, 401, { error: 'Unauthorized' });
      const body = await readBody(req);
      const id = cleanText(body.id, 100);
      if (!id) throw badRequest('Enquiry id is required');

      const status = body.status === 'pending' ? 'pending' : 'replied';
      const store = await getStore();
      const enquiry = store.enquiries.find((item) => item && item.id === id);
      if (!enquiry) throw badRequest('Enquiry not found', 404);
      enquiry.status = status;
      await saveStore(store);
      return sendJson(res, 200, { enquiry, enquiries: store.enquiries });
    }

    if (req.method === 'DELETE') {
      if (!isAuthenticated(req)) return sendJson(res, 401, { error: 'Unauthorized' });
      const query = getQuery(req);
      const clearAll = query.get('all') === 'true' || query.get('all') === '1';
      let id = query.get('id');
      if (!clearAll && !id) {
        const body = await readBody(req);
        id = body.id;
      }

      const store = await getStore();
      if (clearAll) {
        store.enquiries = [];
      } else {
        if (!id) throw badRequest('Enquiry id is required');
        const before = store.enquiries.length;
        store.enquiries = store.enquiries.filter((item) => item && item.id !== id);
        if (store.enquiries.length === before) {
          throw badRequest('Enquiry not found', 404);
        }
      }
      await saveStore(store);
      return sendJson(res, 200, { enquiries: store.enquiries });
    }

    return methodNotAllowed(res, ['GET', 'POST', 'PATCH', 'PUT', 'DELETE']);
  } catch (error) {
    return handleError(res, error);
  }
};
