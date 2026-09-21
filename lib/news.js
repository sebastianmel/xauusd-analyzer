const RSS_URL = 'https://news.google.com/rss/search?q=gold%20price%20OR%20XAUUSD%20OR%20or%20cours%20de%20l%27or&hl=fr&gl=FR&ceid=FR:fr';

const BULLISH_KEYWORDS = [
  'baisse des taux', 'rate cut', 'coupe des taux', 'inflation', 'tensions géopolitiques',
  'geopolitical', 'guerre', 'war', 'incertitude', 'safe haven', 'valeur refuge',
  'récession', 'recession', 'risk-off', 'dollar faible', 'weak dollar', 'record',
  'banques centrales achètent', 'central bank buying', 'or grimpe', 'gold jumps',
  'gold rallies', 'or bondit', 'flight to safety', 'crise', 'crisis',
];

const BEARISH_KEYWORDS = [
  'hausse des taux', 'rate hike', 'relève ses taux', 'dollar fort', 'strong dollar',
  'risk-on', 'appétit pour le risque', 'record boursier', 'stock rally',
  'taux réels', 'real yields', 'fed hawkish', 'reprise économique', 'or chute',
  'gold falls', 'gold drops', 'or recule', 'ventes massives', 'sell-off',
];

function classify(text) {
  const lower = text.toLowerCase();
  let bullish = 0;
  let bearish = 0;
  for (const kw of BULLISH_KEYWORDS) if (lower.includes(kw)) bullish++;
  for (const kw of BEARISH_KEYWORDS) if (lower.includes(kw)) bearish++;
  if (bullish > bearish) return { sentiment: 'bullish', label: "🟢 L'or peut monter" };
  if (bearish > bullish) return { sentiment: 'bearish', label: "🔴 L'or peut baisser" };
  return { sentiment: 'neutral', label: '🟡 Effet neutre' };
}

function extractTag(xml, tag, fromIndex, toIndex) {
  const chunk = xml.slice(fromIndex, toIndex);
  const re = new RegExp(`<${tag}[^>]*>([\\s\\S]*?)<\\/${tag}>`, 'i');
  const m = chunk.match(re);
  if (!m) return '';
  return m[1]
    .replace(/<!\[CDATA\[/g, '')
    .replace(/\]\]>/g, '')
    .trim();
}

function parseRss(xml, limit = 8) {
  const items = [];
  const itemRe = /<item>([\s\S]*?)<\/item>/g;
  let match;
  while ((match = itemRe.exec(xml)) && items.length < limit) {
    const block = match[1];
    const start = 0;
    const end = block.length;
    const title = extractTag(block, 'title', start, end);
    const link = extractTag(block, 'link', start, end);
    const pubDate = extractTag(block, 'pubDate', start, end);
    const source = extractTag(block, 'source', start, end);
    if (!title) continue;
    const { sentiment, label } = classify(title);
    items.push({ title, link, pubDate, source, sentiment, label });
  }
  return items;
}

async function fetchNews(limit = 8) {
  const res = await fetch(RSS_URL, { headers: { 'User-Agent': 'Mozilla/5.0' } });
  if (!res.ok) throw new Error(`Flux d'actualités indisponible (${res.status})`);
  const xml = await res.text();
  return parseRss(xml, limit);
}

module.exports = { fetchNews, classify };
