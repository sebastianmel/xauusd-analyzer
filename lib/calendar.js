// Calendrier économique. Investing.com bloque les requêtes serveur (Cloudflare
// anti-bot, 403) — on ne contourne pas ce type de protection, donc on utilise
// ce flux public équivalent (Forex Factory), gratuit, sans clé, largement
// utilisé par des outils de trading. Il ne donne que prévision/précédent (pas
// de valeur "réalisée"), donc on ne l'utilise que pour signaler le calendrier
// et le risque de volatilité, jamais pour biaiser le score directionnel.
const BASE = 'https://nfs.faireconomy.media';

async function fetchFeed(name) {
  const res = await fetch(`${BASE}/${name}`, { headers: { 'User-Agent': 'Mozilla/5.0' } });
  if (!res.ok) throw new Error(`Calendrier économique indisponible (${res.status})`);
  return res.json();
}

async function fetchEconomicCalendar() {
  const [thisWeek, nextWeek] = await Promise.all([
    fetchFeed('ff_calendar_thisweek.json').catch(() => []),
    fetchFeed('ff_calendar_nextweek.json').catch(() => []),
  ]);

  const seen = new Set();
  const merged = [];
  for (const e of [...thisWeek, ...nextWeek]) {
    if (!e.date) continue;
    const key = `${e.title}|${e.date}|${e.country}`;
    if (seen.has(key)) continue;
    seen.add(key);
    merged.push({ ...e, time: new Date(e.date).getTime() });
  }
  return merged.sort((a, b) => a.time - b.time);
}

function relevantWindow(events, { pastHours = 36, futureHours = 48, impacts = ['High'], currencies = ['USD'] } = {}) {
  const now = Date.now();
  const from = now - pastHours * 3600 * 1000;
  const to = now + futureHours * 3600 * 1000;
  return events.filter(
    (e) =>
      e.time >= from &&
      e.time <= to &&
      (!impacts || impacts.includes(e.impact)) &&
      (!currencies || currencies.includes(e.country))
  );
}

module.exports = { fetchEconomicCalendar, relevantWindow };
