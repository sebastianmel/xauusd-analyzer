function sma(values, period) {
  if (values.length < period) return null;
  const slice = values.slice(-period);
  return slice.reduce((a, b) => a + b, 0) / period;
}

function rsi(closes, period = 14) {
  if (closes.length < period + 1) return null;
  const gains = [];
  const losses = [];
  for (let i = 1; i < closes.length; i++) {
    const diff = closes[i] - closes[i - 1];
    gains.push(Math.max(diff, 0));
    losses.push(Math.max(-diff, 0));
  }
  let avgGain = gains.slice(0, period).reduce((a, b) => a + b, 0) / period;
  let avgLoss = losses.slice(0, period).reduce((a, b) => a + b, 0) / period;
  for (let i = period; i < gains.length; i++) {
    avgGain = (avgGain * (period - 1) + gains[i]) / period;
    avgLoss = (avgLoss * (period - 1) + losses[i]) / period;
  }
  if (avgLoss === 0) return 100;
  const rs = avgGain / avgLoss;
  return 100 - 100 / (1 + rs);
}

function atr(bars, period = 14) {
  if (bars.length < period + 1) return null;
  const trueRanges = [];
  for (let i = 1; i < bars.length; i++) {
    const cur = bars[i];
    const prev = bars[i - 1];
    trueRanges.push(
      Math.max(cur.high - cur.low, Math.abs(cur.high - prev.close), Math.abs(cur.low - prev.close))
    );
  }
  let value = trueRanges.slice(0, period).reduce((a, b) => a + b, 0) / period;
  for (let i = period; i < trueRanges.length; i++) {
    value = (value * (period - 1) + trueRanges[i]) / period;
  }
  return value;
}

function findSwings(bars, lookback = 3) {
  const highs = [];
  const lows = [];
  for (let i = lookback; i < bars.length - lookback; i++) {
    const window = bars.slice(i - lookback, i + lookback + 1);
    const isHigh = window.every((b) => b.high <= bars[i].high);
    const isLow = window.every((b) => b.low >= bars[i].low);
    if (isHigh) highs.push(bars[i].high);
    if (isLow) lows.push(bars[i].low);
  }
  return { highs, lows };
}

function clusterLevels(levels, tolerancePct = 0.004) {
  const sorted = [...levels].sort((a, b) => a - b);
  const clusters = [];
  for (const lvl of sorted) {
    const last = clusters[clusters.length - 1];
    if (last && Math.abs(lvl - last.avg) / last.avg <= tolerancePct) {
      last.values.push(lvl);
      last.avg = last.values.reduce((a, b) => a + b, 0) / last.values.length;
      last.count++;
    } else {
      clusters.push({ avg: lvl, values: [lvl], count: 1 });
    }
  }
  return clusters.sort((a, b) => b.count - a.count);
}

function supportResistance(bars, currentPrice, lookbackBars = 90) {
  const recent = bars.slice(-lookbackBars);
  const { highs, lows } = findSwings(recent, 3);
  const resistanceClusters = clusterLevels(highs.filter((h) => h > currentPrice));
  const supportClusters = clusterLevels(lows.filter((l) => l < currentPrice));
  return {
    resistances: resistanceClusters
      .slice(0, 3)
      .map((c) => Math.round(c.avg * 100) / 100)
      .sort((a, b) => a - b),
    supports: supportClusters
      .slice(0, 3)
      .map((c) => Math.round(c.avg * 100) / 100)
      .sort((a, b) => b - a),
  };
}

module.exports = { sma, rsi, atr, supportResistance };
