const crypto = require('crypto');
const { getAnalytics, saveAnalytics } = require('./store');

const ACTIVE_WINDOW_MS = 5 * 60 * 1000; // a visitor is "online" if seen in the last 5 min
const SESSION_KEEP_MS = 30 * 60 * 1000;
const MAX_RECENT = 150;
const MAX_DAILY_DAYS = 60;
const ALLOWED_TYPES = ['pageview', 'heartbeat', 'click', 'enquiry'];

function cleanText(value, maxLength) {
  return String(value === undefined || value === null ? '' : value)
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .trim()
    .slice(0, maxLength);
}

function dateKey(date = new Date()) {
  return date.toISOString().slice(0, 10);
}

function ensureDaily(analytics, key) {
  if (!analytics.daily[key] || typeof analytics.daily[key] !== 'object') {
    analytics.daily[key] = { pageviews: 0, visits: 0, events: 0 };
  }
  const day = analytics.daily[key];
  day.pageviews = Number(day.pageviews) || 0;
  day.visits = Number(day.visits) || 0;
  day.events = Number(day.events) || 0;
  return day;
}

function pruneAnalytics(analytics, now) {
  const sessions = analytics.activeSessions || {};
  for (const [sessionId, lastSeen] of Object.entries(sessions)) {
    if (!Number.isFinite(lastSeen) || now - lastSeen > SESSION_KEEP_MS) {
      delete sessions[sessionId];
    }
  }
  analytics.activeSessions = sessions;

  const cutoff = dateKey(new Date(now - MAX_DAILY_DAYS * 24 * 60 * 60 * 1000));
  for (const day of Object.keys(analytics.daily || {})) {
    if (day < cutoff) delete analytics.daily[day];
  }

  if (Array.isArray(analytics.recent) && analytics.recent.length > MAX_RECENT) {
    analytics.recent.length = MAX_RECENT;
  }
}

async function recordEvent(input = {}) {
  const type = ALLOWED_TYPES.includes(input.type) ? input.type : null;
  if (!type) return null;

  const analytics = await getAnalytics();
  const now = Date.now();
  const iso = new Date(now).toISOString();
  const day = ensureDaily(analytics, dateKey(new Date(now)));

  const sessionId = cleanText(input.sessionId, 80) || 'anonymous';
  const path = cleanText(input.path, 200) || '/';
  const referrer = cleanText(input.referrer, 300);
  const title = cleanText(input.title, 160);
  const label = cleanText(input.label, 160);

  analytics.totals.pageviews = Number(analytics.totals.pageviews) || 0;
  analytics.totals.visits = Number(analytics.totals.visits) || 0;
  analytics.totals.events = Number(analytics.totals.events) || 0;
  analytics.activeSessions[sessionId] = now;
  analytics.updatedAt = iso;

  if (type === 'pageview') {
    analytics.totals.pageviews += 1;
    day.pageviews += 1;

    if (!analytics.pages[path] || typeof analytics.pages[path] !== 'object') {
      analytics.pages[path] = { pageviews: 0, title: title || path };
    }
    const page = analytics.pages[path];
    page.pageviews = (Number(page.pageviews) || 0) + 1;
    if (title) page.title = title;

    if (input.newSession) {
      analytics.totals.visits += 1;
      day.visits += 1;
    }

    analytics.recent.unshift({
      id: `evt_${crypto.randomBytes(6).toString('hex')}`,
      type: 'pageview',
      path,
      title,
      referrer,
      timestamp: iso,
    });
  } else if (type === 'click' || type === 'enquiry') {
    analytics.totals.events += 1;
    day.events += 1;

    analytics.recent.unshift({
      id: `evt_${crypto.randomBytes(6).toString('hex')}`,
      type,
      path,
      label,
      timestamp: iso,
    });
  }

  pruneAnalytics(analytics, now);
  await saveAnalytics(analytics);
  return analytics;
}

function summarizeAnalytics(analytics, now = Date.now()) {
  const today = dateKey(new Date(now));
  const todayStats = analytics.daily[today] || { pageviews: 0, visits: 0, events: 0 };

  const days = [];
  for (let offset = 6; offset >= 0; offset -= 1) {
    const key = dateKey(new Date(now - offset * 24 * 60 * 60 * 1000));
    const entry = analytics.daily[key] || { pageviews: 0, visits: 0, events: 0 };
    days.push({
      date: key,
      pageviews: Number(entry.pageviews) || 0,
      visits: Number(entry.visits) || 0,
      events: Number(entry.events) || 0,
    });
  }

  const pages = Object.entries(analytics.pages || {})
    .map(([path, info]) => ({
      path,
      title: (info && info.title) || path,
      pageviews: Number(info && info.pageviews) || 0,
    }))
    .sort((a, b) => b.pageviews - a.pageviews)
    .slice(0, 10);

  const activeNow = Object.values(analytics.activeSessions || {}).filter(
    (lastSeen) => Number.isFinite(lastSeen) && now - lastSeen <= ACTIVE_WINDOW_MS
  ).length;

  return {
    totals: analytics.totals,
    today: todayStats,
    activeNow,
    days,
    pages,
    recent: (analytics.recent || []).slice(0, 60),
    updatedAt: analytics.updatedAt || null,
    generatedAt: new Date(now).toISOString(),
  };
}

module.exports = { recordEvent, summarizeAnalytics, ACTIVE_WINDOW_MS };
