// Le marché de l'or (comme le forex) ferme du vendredi ~22h UTC au dimanche
// ~22h UTC. En dehors de cette fenêtre, les prix affichés sont figés sur la
// dernière clôture — sans cette détection, l'app afficherait à tort une
// session "active" un samedi alors que rien ne bouge.
function isWeekendClosed(date) {
  const day = date.getUTCDay(); // 0 = dimanche ... 6 = samedi
  const hour = date.getUTCHours();
  if (day === 6) return true;
  if (day === 0 && hour < 22) return true;
  if (day === 5 && hour >= 22) return true;
  return false;
}

// Sessions de marché forex approximatives (heures UTC, hors ajustements DST).
// Utile pour l'or car la volatilité et les faux signaux diffèrent beaucoup
// entre session asiatique calme et chevauchement Londres/New York.
function getSession(date = new Date()) {
  if (isWeekendClosed(date)) {
    return {
      active: [],
      highVolatility: false,
      quiet: true,
      closed: true,
      note: "Marché fermé (week-end) — les prix affichés sont ceux de la dernière clôture, pas des cours en direct.",
      hourUTC: date.getUTCHours(),
    };
  }

  const h = date.getUTCHours();
  const active = [];
  if (h >= 22 || h < 7) active.push('Sydney');
  if (h >= 0 && h < 9) active.push('Tokyo');
  if (h >= 8 && h < 17) active.push('Londres');
  if (h >= 13 && h < 22) active.push('New York');

  const highVolatility = active.includes('Londres') && active.includes('New York');
  const quiet = active.length <= 1;

  let note;
  if (highVolatility) note = 'Chevauchement Londres/New York : liquidité maximale, mouvements souvent plus marqués sur l\'or.';
  else if (active.includes('Londres')) note = 'Session de Londres : volume en hausse, premiers vrais mouvements de la journée.';
  else if (active.includes('New York')) note = 'Session de New York : volatilité soutenue, réaction aux données macro US.';
  else if (quiet) note = 'Session asiatique calme : ranges souvent plus resserrés, prudence sur les faux signaux.';
  else note = '';

  return { active, highVolatility, quiet, closed: false, note, hourUTC: h };
}

module.exports = { getSession, isWeekendClosed };
