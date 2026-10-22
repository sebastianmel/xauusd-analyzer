const http = require('http');
const fs = require('fs');
const path = require('path');
const { URL } = require('url');

const { SYMBOLS, getQuoteWithHistory, fetchChart, toSeries } = require('./lib/yahoo');
const { sma, rsi, atr, supportResistance } = require('./lib/indicators');
const { fetchNews } = require('./lib/news');
const { computeSignal } = require('./lib/signal');
const { buildTradePlan } = require('./lib/tradeplan');
const { getSession } = require('./lib/session');
const { fetchEconomicCalendar, relevantWindow } = require('./lib/calendar');
const { trades, alerts, signalHistory } = require('./lib/store');

const PORT = process.env.PORT || 4173;
const PUBLIC_DIR = path.join(__dirname, 'public');

const cache = new Map();
async function cached(key, ttlMs, fn) {
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < ttlMs) return hit.value;
  const value = await fn();
  cache.set(key, { at: Date.now(), value });
  return value;
}

async function buildAnalysis() {
  const [gold, dxy, us10y, vix, spx, news, calendarRaw] = await Promise.all([
    // Cache court sur l'or : c'est la donnée qu'on veut la plus "en direct".
    cached('gold', 8000, () => getQuoteWithHistory(SYMBOLS.gold, { range: '1y', interval: '1d' })),
    cached('dxy', 20000, () => getQuoteWithHistory(SYMBOLS.dxy, { range: '5d', interval: '1d' })),
    cached('us10y', 20000, () => getQuoteWithHistory(SYMBOLS.us10y, { range: '5d', interval: '1d' })),
    cached('vix', 20000, () => getQuoteWithHistory(SYMBOLS.vix, { range: '5d', interval: '1d' })),
    cached('spx', 20000, () => getQuoteWithHistory(SYMBOLS.spx, { range: '5d', interval: '1d' })),
    cached('news', 300000, () => fetchNews(8).catch(() => [])),
    // Cache long (4h) : ce flux calendrier est agressivement rate-limité côté serveur.
    cached('calendar', 4 * 3600 * 1000, () => fetchEconomicCalendar().catch(() => [])),
  ]);
  const calendar = relevantWindow(calendarRaw, { pastHours: 36, futureHours: 48, impacts: ['High'], currencies: ['USD'] });

  const closes = gold.bars.map((b) => b.close);
  const rsi14 = rsi(closes, 14);
  const sma20 = sma(closes, 20);
  const sma50 = sma(closes, 50);
  const sma200 = sma(closes, 200);
  const atr14 = atr(gold.bars, 14);
  const { supports, resistances } = supportResistance(gold.bars, gold.price, 120);

  const signal = computeSignal({ gold, dxy, us10y, vix, spx, rsi14, sma50, sma200, newsItems: news, calendarEvents: calendar });
  const history = signalHistory.record(signal.score);
  const tradePlan = buildTradePlan({ price: gold.price, supports, resistances, atr: atr14, signalScore: signal.score });
  const session = getSession();

  const macroTag = (label, changeGoodWhenNegative, item) => ({
    label,
    price: item.price,
    change: item.change,
    changePct: item.changePct,
    tag: changeGoodWhenNegative
      ? (item.changePct <= 0 ? 'Bon pour l\'or' : 'Mauvais pour l\'or')
      : (item.changePct >= 0 ? 'Bon pour l\'or' : 'Mauvais pour l\'or'),
  });

  return {
    updatedAt: Date.now(),
    price: {
      current: gold.price,
      change: gold.change,
      changePct: gold.changePct,
      dayHigh: gold.dayHigh,
      dayLow: gold.dayLow,
      marketState: gold.marketState,
    },
    technique: {
      rsi14,
      sma20,
      sma50,
      sma200,
      atr14,
      supports,
      resistances,
      trend:
        gold.price > sma50 && gold.price > sma200
          ? 'Haussière'
          : gold.price < sma50 && gold.price < sma200
          ? 'Baissière'
          : 'Consolidation sous pression',
    },
    macro: {
      dxy: macroTag('Dollar (DXY)', true, dxy),
      us10y: macroTag('Taux US 10 ans', true, us10y),
      vix: macroTag('VIX (Panique)', false, vix),
      spx: macroTag('S&P 500', false, spx),
    },
    news,
    calendar,
    signal: { ...signal, history },
    tradePlan,
    session,
  };
}

function send(res, status, body, headers = {}) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', ...headers });
  res.end(JSON.stringify(body));
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let data = '';
    req.on('data', (c) => (data += c));
    req.on('end', () => {
      if (!data) return resolve({});
      try {
        resolve(JSON.parse(data));
      } catch (e) {
        reject(e);
      }
    });
    req.on('error', reject);
  });
}

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
};

function serveStatic(req, res, pathname) {
  let filePath = path.join(PUBLIC_DIR, pathname === '/' ? 'index.html' : pathname);
  if (!filePath.startsWith(PUBLIC_DIR)) {
    res.writeHead(403);
    return res.end('Forbidden');
  }
  fs.readFile(filePath, (err, content) => {
    if (err) {
      res.writeHead(404, { 'Content-Type': 'text/plain' });
      return res.end('Not found');
    }
    const ext = path.extname(filePath);
    res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
    res.end(content);
  });
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`);
  const { pathname } = url;

  try {
    if (pathname === '/api/analysis' && req.method === 'GET') {
      const data = await buildAnalysis();
      return send(res, 200, data);
    }

    if (pathname === '/api/chart' && req.method === 'GET') {
      const range = url.searchParams.get('range') || '5d';
      const interval = url.searchParams.get('interval') || '15m';
      const result = await cached(`chart:${range}:${interval}`, 30000, () =>
        fetchChart(SYMBOLS.gold, { range, interval })
      );
      const bars = toSeries(result).map((b) => ({ time: b.time, close: b.close }));
      return send(res, 200, { bars });
    }

    if (pathname === '/api/news' && req.method === 'GET') {
      const news = await cached('news', 300000, () => fetchNews(8));
      return send(res, 200, news);
    }

    if (pathname === '/api/trades' && req.method === 'GET') {
      return send(res, 200, trades.list());
    }
    if (pathname === '/api/trades' && req.method === 'POST') {
      const body = await readBody(req);
      return send(res, 201, trades.add(body));
    }
    const tradeMatch = pathname.match(/^\/api\/trades\/([^/]+)$/);
    if (tradeMatch && req.method === 'PUT') {
      const body = await readBody(req);
      const updated = trades.update(tradeMatch[1], body);
      if (!updated) return send(res, 404, { error: 'Trade introuvable' });
      return send(res, 200, updated);
    }
    if (tradeMatch && req.method === 'DELETE') {
      const ok = trades.remove(tradeMatch[1]);
      return send(res, ok ? 200 : 404, { ok });
    }

    if (pathname === '/api/alerts' && req.method === 'GET') {
      return send(res, 200, alerts.list());
    }
    if (pathname === '/api/alerts' && req.method === 'POST') {
      const body = await readBody(req);
      return send(res, 201, alerts.add(body));
    }
    const alertMatch = pathname.match(/^\/api\/alerts\/([^/]+)$/);
    if (alertMatch && req.method === 'PUT') {
      const body = await readBody(req);
      const updated = alerts.update(alertMatch[1], body);
      if (!updated) return send(res, 404, { error: 'Alerte introuvable' });
      return send(res, 200, updated);
    }
    if (alertMatch && req.method === 'DELETE') {
      const ok = alerts.remove(alertMatch[1]);
      return send(res, ok ? 200 : 404, { ok });
    }

    if (pathname.startsWith('/api/')) {
      return send(res, 404, { error: 'Route inconnue' });
    }

    return serveStatic(req, res, pathname);
  } catch (err) {
    console.error(err);
    return send(res, 500, { error: err.message || 'Erreur serveur' });
  }
});

server.listen(PORT, () => {
  console.log(`XAU/USD Analyzer disponible sur http://localhost:${PORT}`);
});
