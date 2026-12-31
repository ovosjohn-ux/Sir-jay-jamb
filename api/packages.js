const crypto = require('crypto');
const { getStore, saveStore } = require('./_lib/store');
const { isAuthenticated } = require('./_lib/auth');
const {
  sendJson,
  readBody,
  methodNotAllowed,
  getQuery,
  handleError,
  badRequest,
} = require('./_lib/http');

function parsePrice(value) {
  if (value === null || value === undefined || value === '') return null;
  const price = Number(value);
  if (!Number.isFinite(price) || price < 0) return null;
  return Math.round(price * 100) / 100;
}

function cleanPackageInput(body, { partial = false } = {}) {
  const out = {};

  if (!partial || body.name !== undefined) {
    const name = String(body.name || '').trim().slice(0, 120);
    if (!name) throw badRequest('Package name is required');
    out.name = name;
  }

  if (!partial || body.description !== undefined) {
    out.description = String(body.description || '').trim().slice(0, 1000);
  }

  if (!partial || body.icon !== undefined) {
    out.icon = String(body.icon || '📘').trim().slice(0, 8) || '📘';
  }

  if (!partial || body.status !== undefined) {
    const status = body.status === 'enquiry' ? 'enquiry' : 'active';
    out.status = status;
  }

  if (!partial || body.price !== undefined || body.priceLabel !== undefined) {
    const price = parsePrice(body.price);
    if (price !== null) {
      out.price = price;
      out.priceLabel = '';
    } else {
      out.price = null;
      const label = String(body.priceLabel || '').trim().slice(0, 40);
      out.priceLabel = label || (partial ? 'Enquire' : 'Enquire');
    }
  }

  return out;
}

function featuredPackageId(packages) {
  const numeric = packages.find(
    (pkg) => pkg && typeof pkg.price === 'number' && Number.isFinite(pkg.price)
  );
  return numeric ? numeric.id : packages[0] ? packages[0].id : null;
}

module.exports = async (req, res) => {
  try {
    if (req.method === 'GET') {
      const store = await getStore();
      return sendJson(res, 200, { packages: store.packages });
    }

    if (req.method === 'POST') {
      if (!isAuthenticated(req)) return sendJson(res, 401, { error: 'Unauthorized' });
      const body = await readBody(req);
      const data = cleanPackageInput(body);
      if (data.price === null && !data.priceLabel) {
        throw badRequest('Enter a numeric price, or add a custom price label.');
      }

      const store = await getStore();
      const pkg = {
        id: `pkg_${crypto.randomBytes(6).toString('hex')}`,
        ...data,
      };
      store.packages.push(pkg);
      await saveStore(store);
      return sendJson(res, 201, { package: pkg, packages: store.packages });
    }

    if (req.method === 'PUT' || req.method === 'PATCH') {
      if (!isAuthenticated(req)) return sendJson(res, 401, { error: 'Unauthorized' });
      const body = await readBody(req);
      const id = String(body.id || '').trim();
      if (!id) throw badRequest('Package id is required');

      const store = await getStore();
      const index = store.packages.findIndex((pkg) => pkg && pkg.id === id);
      if (index === -1) throw badRequest('Package not found', 404);

      const updates = cleanPackageInput(body, { partial: true });
      const wasFeatured = featuredPackageId(store.packages) === id;
      store.packages[index] = { ...store.packages[index], ...updates };

      if (wasFeatured && typeof store.packages[index].price === 'number') {
        store.settings.general = {
          ...store.settings.general,
          promoPrice: String(store.packages[index].price),
        };
      }

      await saveStore(store);
      return sendJson(res, 200, {
        package: store.packages[index],
        packages: store.packages,
        settings: store.settings,
      });
    }

    if (req.method === 'DELETE') {
      if (!isAuthenticated(req)) return sendJson(res, 401, { error: 'Unauthorized' });
      const query = getQuery(req);
      let id = query.get('id');
      if (!id) {
        const body = await readBody(req);
        id = body.id;
      }
      if (!id) throw badRequest('Package id is required');

      const store = await getStore();
      const before = store.packages.length;
      store.packages = store.packages.filter((pkg) => pkg && pkg.id !== id);
      if (store.packages.length === before) {
        throw badRequest('Package not found', 404);
      }
      await saveStore(store);
      return sendJson(res, 200, { packages: store.packages });
    }

    return methodNotAllowed(res, ['GET', 'POST', 'PUT', 'PATCH', 'DELETE']);
  } catch (error) {
    return handleError(res, error);
  }
};
