const fs = require('fs/promises');
const path = require('path');
const { DEFAULT_STORE } = require('./defaults');

const STORE_DOC = {
  key: 'sirjay:store:v1',
  blobPathname: 'sirjay/store.json',
  localFile: path.join(process.cwd(), 'data', 'store.json'),
};

const ANALYTICS_DOC = {
  key: 'sirjay:analytics:v1',
  blobPathname: 'sirjay/analytics.json',
  localFile: path.join(process.cwd(), 'data', 'analytics.json'),
};

class StorageConfigError extends Error {
  constructor(message) {
    super(message);
    this.name = 'StorageConfigError';
    this.statusCode = 503;
  }
}

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function getUpstashConfig() {
  const url =
    process.env.UPSTASH_REDIS_REST_URL ||
    process.env.KV_REST_API_URL ||
    '';
  const token =
    process.env.UPSTASH_REDIS_REST_TOKEN ||
    process.env.KV_REST_API_TOKEN ||
    '';
  if (url && token) {
    return { url: url.replace(/\/+$/, ''), token };
  }
  return null;
}

function getBlobToken() {
  return process.env.BLOB_READ_WRITE_TOKEN || '';
}

function isVercel() {
  return Boolean(process.env.VERCEL);
}

function getStorageMode() {
  if (getUpstashConfig()) return 'upstash';
  if (getBlobToken()) return 'blob';
  if (isVercel()) return 'none';
  return 'local';
}

function mergeStore(raw) {
  const base = clone(DEFAULT_STORE);
  if (!raw || typeof raw !== 'object') return base;

  if (raw.settings && typeof raw.settings === 'object') {
    for (const type of Object.keys(base.settings)) {
      if (raw.settings[type] && typeof raw.settings[type] === 'object') {
        base.settings[type] = {
          ...base.settings[type],
          ...raw.settings[type],
        };
      }
    }
  }

  if (Array.isArray(raw.packages)) {
    base.packages = raw.packages;
  }

  if (Array.isArray(raw.enquiries)) {
    base.enquiries = raw.enquiries;
  }

  return base;
}

function createEmptyAnalytics() {
  return {
    totals: { pageviews: 0, visits: 0, events: 0 },
    daily: {},
    pages: {},
    activeSessions: {},
    recent: [],
    updatedAt: null,
  };
}

function mergeAnalytics(raw) {
  const base = createEmptyAnalytics();
  if (!raw || typeof raw !== 'object') return base;
  if (raw.totals && typeof raw.totals === 'object') {
    base.totals = { ...base.totals, ...raw.totals };
  }
  if (raw.daily && typeof raw.daily === 'object') base.daily = raw.daily;
  if (raw.pages && typeof raw.pages === 'object') base.pages = raw.pages;
  if (raw.activeSessions && typeof raw.activeSessions === 'object') {
    base.activeSessions = raw.activeSessions;
  }
  if (Array.isArray(raw.recent)) base.recent = raw.recent;
  base.updatedAt = raw.updatedAt || null;
  return base;
}

async function upstashCommand(config, command) {
  const response = await fetch(config.url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${config.token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(command),
    cache: 'no-store',
  });
  if (!response.ok) {
    throw new Error(`Upstash request failed with status ${response.status}`);
  }
  const data = await response.json();
  if (data && data.error) {
    throw new Error(`Upstash error: ${data.error}`);
  }
  return data ? data.result : null;
}

async function readUpstash(config, key) {
  const result = await upstashCommand(config, ['GET', key]);
  if (result === null || result === undefined || result === '') return null;
  if (typeof result === 'string') {
    try {
      return JSON.parse(result);
    } catch {
      return null;
    }
  }
  return result;
}

async function writeUpstash(config, key, value) {
  const result = await upstashCommand(config, ['SET', key, JSON.stringify(value)]);
  if (result !== 'OK') {
    throw new Error('Upstash write was not acknowledged');
  }
}

async function readBlob(blobPathname) {
  const { list } = await import('@vercel/blob');
  const token = getBlobToken();
  const { blobs } = await list({ prefix: blobPathname, token });
  const blob = blobs.find((item) => item.pathname === blobPathname);
  if (!blob) return null;
  const response = await fetch(`${blob.url}?t=${Date.now()}`, { cache: 'no-store' });
  if (!response.ok) {
    throw new Error(`Vercel Blob read failed with status ${response.status}`);
  }
  try {
    return await response.json();
  } catch {
    return null;
  }
}

async function writeBlob(blobPathname, value) {
  const { put } = await import('@vercel/blob');
  await put(blobPathname, JSON.stringify(value), {
    access: 'public',
    addRandomSuffix: false,
    allowOverwrite: true,
    contentType: 'application/json',
    token: getBlobToken(),
  });
}

async function readLocal(localFile) {
  try {
    const text = await fs.readFile(localFile, 'utf8');
    return JSON.parse(text);
  } catch (error) {
    if (error && error.code === 'ENOENT') return null;
    throw error;
  }
}

async function writeLocal(localFile, value) {
  await fs.mkdir(path.dirname(localFile), { recursive: true });
  await fs.writeFile(localFile, `${JSON.stringify(value, null, 2)}\n`, 'utf8');
}

async function readRaw(doc) {
  const mode = getStorageMode();
  if (mode === 'upstash') return readUpstash(getUpstashConfig(), doc.key);
  if (mode === 'blob') return readBlob(doc.blobPathname);
  if (mode === 'local') return readLocal(doc.localFile);
  return null;
}

async function writeRaw(doc, value) {
  const mode = getStorageMode();
  if (mode === 'upstash') return writeUpstash(getUpstashConfig(), doc.key, value);
  if (mode === 'blob') return writeBlob(doc.blobPathname, value);
  if (mode === 'local') return writeLocal(doc.localFile, value);
  throw new StorageConfigError(
    'Persistent storage is not configured. Add an Upstash Redis (or Vercel Blob) store to your Vercel project and redeploy.'
  );
}

async function getStore() {
  const raw = await readRaw(STORE_DOC);
  return mergeStore(raw);
}

async function saveStore(store) {
  await writeRaw(STORE_DOC, store);
  return store;
}

async function getAnalytics() {
  const raw = await readRaw(ANALYTICS_DOC);
  return mergeAnalytics(raw);
}

async function saveAnalytics(analytics) {
  await writeRaw(ANALYTICS_DOC, analytics);
  return analytics;
}

module.exports = {
  StorageConfigError,
  getStorageMode,
  getStore,
  saveStore,
  mergeStore,
  getAnalytics,
  saveAnalytics,
  createEmptyAnalytics,
  mergeAnalytics,
};
