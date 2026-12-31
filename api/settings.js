const { getStore, saveStore } = require('./_lib/store');
const { isAuthenticated } = require('./_lib/auth');
const {
  sendJson,
  readBody,
  methodNotAllowed,
  handleError,
  badRequest,
} = require('./_lib/http');

const SETTING_FIELDS = {
  general: ['siteTitle', 'heroHeadline', 'heroSubtext', 'promoPrice', 'showPromo'],
  payment: ['paystackPublicKey', 'currency', 'enablePayments', 'refPrefix'],
  contact: [
    'whatsappNumber',
    'whatsappNumber2',
    'displayPhone',
    'displayPhone2',
    'telegramHandle',
    'telegramLink',
    'whatsappChannel',
    'supportEmail',
  ],
  content: ['faq1q', 'faq1a', 'faq2q', 'faq2a', 'faq3q', 'faq3a', 'footerAbout'],
};

function sanitizeSettings(type, input) {
  const data = {};
  for (const field of SETTING_FIELDS[type]) {
    if (Object.prototype.hasOwnProperty.call(input, field) && input[field] !== undefined) {
      data[field] = String(input[field]).slice(0, 2000);
    }
  }
  return data;
}

function featuredPackageIndex(packages) {
  const numeric = packages.findIndex(
    (pkg) => pkg && typeof pkg.price === 'number' && Number.isFinite(pkg.price)
  );
  return numeric !== -1 ? numeric : 0;
}

module.exports = async (req, res) => {
  try {
    if (req.method === 'GET') {
      const store = await getStore();
      return sendJson(res, 200, {
        settings: store.settings,
        packages: store.packages,
      });
    }

    if (req.method === 'PUT' || req.method === 'POST') {
      if (!isAuthenticated(req)) {
        return sendJson(res, 401, { error: 'Unauthorized' });
      }

      const body = await readBody(req);
      const type = body.type;
      if (!SETTING_FIELDS[type]) {
        throw badRequest('Invalid settings type');
      }
      if (!body.data || typeof body.data !== 'object') {
        throw badRequest('Missing settings data');
      }

      const store = await getStore();
      const data = sanitizeSettings(type, body.data);
      store.settings[type] = { ...store.settings[type], ...data };

      // Keep the "Promo Price" field in sync with the featured tutorial package.
      if (type === 'general' && data.promoPrice !== undefined) {
        const price = Number(data.promoPrice);
        if (Number.isFinite(price) && price >= 0 && store.packages.length > 0) {
          const index = featuredPackageIndex(store.packages);
          store.packages[index] = {
            ...store.packages[index],
            price,
            priceLabel: '',
          };
        }
      }

      await saveStore(store);
      return sendJson(res, 200, {
        settings: store.settings,
        packages: store.packages,
      });
    }

    return methodNotAllowed(res, ['GET', 'PUT', 'POST']);
  } catch (error) {
    return handleError(res, error);
  }
};
