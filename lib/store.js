const fs = require('fs');
const path = require('path');

const DATA_DIR = path.join(__dirname, '..', 'data');
const TRADES_FILE = path.join(DATA_DIR, 'trades.json');
const ALERTS_FILE = path.join(DATA_DIR, 'alerts.json');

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

module.exports = { trades, alerts };
