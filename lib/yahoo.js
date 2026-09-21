const BASE = 'https://query1.finance.yahoo.com/v8/finance/chart/';

const SYMBOLS = {
  gold: 'GC=F',
  dxy: 'DX-Y.NYB',
  us10y: '^TNX',
  vix: '^VIX',
  spx: '^GSPC',
};

async function fetchChart(symbol, { interval = '1d', range = '1y' } = {}) {
  const url = `${BASE}${encodeURIComponent(symbol)}?interval=${interval}&range=${range}`;
  const res = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0' } });
  if (!res.ok) throw new Error(`Yahoo Finance a refusé la requête pour ${symbol} (${res.status})`);
  const json = await res.json();
  const result = json?.chart?.result?.[0];
  if (!result) throw new Error(`Pas de données pour ${symbol}`);
  return result;
}

function toSeries(result) {
  const ts = result.timestamp || [];
  const q = result.indicators.quote[0];
  const bars = [];
  for (let i = 0; i < ts.length; i++) {
    if (q.close[i] == null) continue;
    bars.push({
      time: ts[i] * 1000,
      open: q.open[i],
      high: q.high[i],
      low: q.low[i],
      close: q.close[i],
      volume: q.volume ? q.volume[i] : null,
    });
  }
  return bars;
}

async function getQuoteWithHistory(symbol, { range = '1y', interval = '1d' } = {}) {
  const result = await fetchChart(symbol, { interval, range });
  const bars = toSeries(result);
  const meta = result.meta;
  const last = bars[bars.length - 1];
  // meta.chartPreviousClose is the close just before the *range* start (unreliable for
  // range > 1d, e.g. it's ~1y old when range=1y). fulldayChange/-Percent track the real
  // previous trading day and stay correct regardless of the requested range.
  const price = meta.regularMarketPrice ?? last?.close;
  const prevClose = price != null && meta.fulldayChange != null ? price - meta.fulldayChange : meta.previousClose ?? (bars[bars.length - 2]?.close);
  const change = meta.fulldayChange ?? (prevClose != null && price != null ? price - prevClose : null);
  const changePct = meta.fulldayChangePercent ?? (prevClose ? (change / prevClose) * 100 : null);
  const nowSec = Date.now() / 1000;
  const regular = meta.currentTradingPeriod?.regular;
  const marketState = regular && nowSec >= regular.start && nowSec <= regular.end ? 'REGULAR' : 'CLOSED';
  return {
    symbol,
    price,
    prevClose,
    change,
    changePct,
    dayHigh: meta.regularMarketDayHigh ?? null,
    dayLow: meta.regularMarketDayLow ?? null,
    marketState,
    bars,
  };
}

module.exports = { SYMBOLS, fetchChart, toSeries, getQuoteWithHistory };
