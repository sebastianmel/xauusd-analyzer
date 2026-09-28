const fs = require('fs');
const path = require('path');

const DATA_DIR = path.join(__dirname, '..', 'data');
const TRADES_FILE = path.join(DATA_DIR, 'trades.json');
const ALERTS_FILE = path.join(DATA_DIR, 'alerts.json');
const HISTORY_FILE = path.join(DATA_DIR, 'signal-history.json');
const HISTORY_MAX_POINTS = 500;
const HISTORY_MIN_GAP_MS = 5 * 60 * 1000;

function ensure(file) {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  if (!fs.existsSync(file)) fs.writeFileSync(file, '[]', 'utf8');
}

function readAll(file) {
  ensure(file);
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    return [];
  }
}

function writeAll(file, data) {
  ensure(file);
  fs.writeFileSync(file, JSON.stringify(data, null, 2), 'utf8');
}

function makeId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

const trades = {
  list: () => readAll(TRADES_FILE),
  add: (trade) => {
    const all = readAll(TRADES_FILE);
    const record = { id: makeId(), createdAt: Date.now(), status: 'ouvert', ...trade };
    all.unshift(record);
    writeAll(TRADES_FILE, all);
    return record;
  },
  update: (id, patch) => {
    const all = readAll(TRADES_FILE);
    const idx = all.findIndex((t) => t.id === id);
    if (idx === -1) return null;
    all[idx] = { ...all[idx], ...patch };
    writeAll(TRADES_FILE, all);
    return all[idx];
  },
  remove: (id) => {
    const all = readAll(TRADES_FILE);
    const next = all.filter((t) => t.id !== id);
    writeAll(TRADES_FILE, next);
    return next.length !== all.length;
  },
};

const alerts = {
  list: () => readAll(ALERTS_FILE),
  add: (alert) => {
    const all = readAll(ALERTS_FILE);
    const record = { id: makeId(), createdAt: Date.now(), active: true, triggeredAt: null, ...alert };
    all.unshift(record);
    writeAll(ALERTS_FILE, all);
    return record;
  },
  update: (id, patch) => {
    const all = readAll(ALERTS_FILE);
    const idx = all.findIndex((a) => a.id === id);
    if (idx === -1) return null;
    all[idx] = { ...all[idx], ...patch };
    writeAll(ALERTS_FILE, all);
    return all[idx];
  },
  remove: (id) => {
    const all = readAll(ALERTS_FILE);
    const next = all.filter((a) => a.id !== id);
    writeAll(ALERTS_FILE, next);
    return next.length !== all.length;
  },
};

const signalHistory = {
  list: () => readAll(HISTORY_FILE),
  // Throttled: only keeps one point per HISTORY_MIN_GAP_MS so the sparkline
  // reflects real drift instead of every 20s cache-miss refresh.
  record: (score) => {
    const all = readAll(HISTORY_FILE);
    const last = all[all.length - 1];
    if (last && Date.now() - last.time < HISTORY_MIN_GAP_MS) return all;
    all.push({ time: Date.now(), score });
    const trimmed = all.length > HISTORY_MAX_POINTS ? all.slice(all.length - HISTORY_MAX_POINTS) : all;
    writeAll(HISTORY_FILE, trimmed);
    return trimmed;
  },
};

module.exports = { trades, alerts, signalHistory };
