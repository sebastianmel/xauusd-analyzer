function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

// Combine macro + technique + actualités en un score -100 (très baissier pour l'or)
// à +100 (très haussier pour l'or). Heuristique transparente, pas une "IA" au sens strict.
function computeSignal({ gold, dxy, us10y, vix, spx, rsi14, sma50, sma200, newsItems }) {
  const reasons = [];
  let score = 0;

  function add(weight, label, detail) {
    score += weight;
    reasons.push({
      weight,
      label,
      detail,
      impact: weight > 0.5 ? 'bullish' : weight < -0.5 ? 'bearish' : 'neutral',
    });
  }

  if (dxy?.changePct != null) {
    const w = clamp(-dxy.changePct * 6, -15, 15);
    add(w, 'Dollar (DXY)', `${dxy.changePct >= 0 ? '+' : ''}${dxy.changePct.toFixed(2)}% aujourd'hui — un dollar plus fort pèse sur l'or, plus faible le soutient.`);
  }

  if (us10y?.change != null) {
    const w = clamp(-us10y.change * 30, -15, 15);
    add(w, 'Taux US 10 ans', `${us10y.change >= 0 ? '+' : ''}${us10y.change.toFixed(3)} pt aujourd'hui — une hausse des taux augmente le coût d'opportunité de détenir l'or.`);
  }

  if (vix?.changePct != null) {
    const w = clamp(vix.changePct * 3, -10, 10);
    add(w, 'VIX (Panique)', `${vix.changePct >= 0 ? '+' : ''}${vix.changePct.toFixed(2)}% aujourd'hui — une hausse de la peur pousse vers les valeurs refuge comme l'or.`);
    if (vix.price >= 25) add(5, 'Niveau de VIX élevé', `VIX à ${vix.price.toFixed(1)} : marché nerveux, favorable à l'or.`);
    else if (vix.price <= 14) add(-5, 'Niveau de VIX bas', `VIX à ${vix.price.toFixed(1)} : marché calme, appétit pour le risque, défavorable à l'or.`);
  }

  if (spx?.changePct != null) {
    const w = clamp(-spx.changePct * 2, -10, 10);
    add(w, 'S&P 500', `${spx.changePct >= 0 ? '+' : ''}${spx.changePct.toFixed(2)}% aujourd'hui — un marché actions euphorique détourne les capitaux de l'or.`);
  }

  if (gold?.price != null && sma50 != null && sma200 != null) {
    if (gold.price > sma50 && gold.price > sma200) {
      add(15, 'Tendance de fond', `Prix au-dessus des moyennes 50 et 200 jours : tendance haussière de moyen terme.`);
    } else if (gold.price < sma50 && gold.price < sma200) {
      add(-15, 'Tendance de fond', `Prix en dessous des moyennes 50 et 200 jours : tendance baissière de moyen terme.`);
    } else {
      add(0, 'Tendance de fond', `Prix entre les moyennes 50 et 200 jours : consolidation, pas de tendance nette.`);
    }
  }

  if (rsi14 != null) {
    if (rsi14 <= 30) add(10, 'RSI (14)', `RSI à ${rsi14.toFixed(1)} : survente, un rebond technique est possible.`);
    else if (rsi14 >= 70) add(-10, 'RSI (14)', `RSI à ${rsi14.toFixed(1)} : surachat, risque de correction à court terme.`);
    else add(0, 'RSI (14)', `RSI à ${rsi14.toFixed(1)} : zone neutre, ni surachat ni survente.`);
  }

  if (Array.isArray(newsItems) && newsItems.length) {
    const bullish = newsItems.filter((n) => n.sentiment === 'bullish').length;
    const bearish = newsItems.filter((n) => n.sentiment === 'bearish').length;
    const w = clamp((bullish - bearish) * 4, -15, 15);
    add(w, 'Actualités', `${bullish} article(s) haussier(s) vs ${bearish} baissier(s) parmi les titres récents.`);
  }

  const total = clamp(Math.round(score), -100, 100);
  let label;
  let emoji;
  if (total >= 40) { label = 'Achat fort'; emoji = '🟢🟢'; }
  else if (total >= 15) { label = 'Achat'; emoji = '🟢'; }
  else if (total > -15) { label = 'Neutre'; emoji = '🟡'; }
  else if (total > -40) { label = 'Vente'; emoji = '🔴'; }
  else { label = 'Vente forte'; emoji = '🔴🔴'; }

  reasons.sort((a, b) => Math.abs(b.weight) - Math.abs(a.weight));

  return { score: total, label, emoji, reasons };
}

module.exports = { computeSignal };
