const fs = require('fs/promises');
const path = require('path');
const { DEFAULT_STORE } = require('./defaults');

const STORE_KEY = 'sirjay:store:v1';
const BLOB_PATHNAME = 'sirjay/store.json';
const LOCAL_FILE = path.join(process.cwd(), 'data', 'store.json');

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

async function readUpstash(config) {
  const result = await upstashCommand(config, ['GET', STORE_KEY]);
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

async function writeUpstash(config, store) {
  const result = await upstashCommand(config, [
    'SET',
    STORE_KEY,
    JSON.stringify(store),
  ]);
  if (result !== 'OK') {
    throw new Error('Upstash write was not acknowledged');
  }
}

async function readBlob() {
  const { list } = await import('@vercel/blob');
  const token = getBlobToken();
  const { blobs } = await list({ prefix: BLOB_PATHNAME, token });
  const blob = blobs.find((item) => item.pathname === BLOB_PATHNAME);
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

async function writeBlob(store) {
  const { put } = await import('@vercel/blob');
  await put(BLOB_PATHNAME, JSON.stringify(store), {
    access: 'public',
    addRandomSuffix: false,
    allowOverwrite: true,
    contentType: 'application/json',
    token: getBlobToken(),
  });
}

async function readLocal() {
  try {
    const text = await fs.readFile(LOCAL_FILE, 'utf8');
    return JSON.parse(text);
  } catch (error) {
    if (error && error.code === 'ENOENT') return null;
    throw error;
  }
}

async function writeLocal(store) {
  await fs.mkdir(path.dirname(LOCAL_FILE), { recursive: true });
  await fs.writeFile(LOCAL_FILE, `${JSON.stringify(store, null, 2)}\n`, 'utf8');
}

async function readRaw() {
  const mode = getStorageMode();
  if (mode === 'upstash') return readUpstash(getUpstashConfig());
  if (mode === 'blob') return readBlob();
  if (mode === 'local') return readLocal();
  return null;
}

async function writeRaw(store) {
  const mode = getStorageMode();
  if (mode === 'upstash') return writeUpstash(getUpstashConfig(), store);
  if (mode === 'blob') return writeBlob(store);
  if (mode === 'local') return writeLocal(store);
  throw new StorageConfigError(
    'Persistent storage is not configured. Add an Upstash Redis (or Vercel Blob) store to your Vercel project and redeploy.'
  );
}

async function getStore() {
  const raw = await readRaw();
  return mergeStore(raw);
}

async function saveStore(store) {
  await writeRaw(store);
  return store;
}

module.exports = {
  StorageConfigError,
  getStorageMode,
  getStore,
  saveStore,
  mergeStore,
};
