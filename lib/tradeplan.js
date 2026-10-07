// Traduit le signal composite en niveaux concrets (entrée/stop/objectif) en
// s'appuyant sur l'ATR (volatilité) et les supports/résistances déjà détectés.
// Reste une heuristique mécanique, pas un conseil en investissement.
function buildTradePlan({ price, supports, resistances, atr, signalScore }) {
  if (price == null || atr == null) return { direction: null };

  const direction = signalScore >= 15 ? 'achat' : signalScore <= -15 ? 'vente' : null;
  if (!direction) return { direction: null };

  const buffer = atr * 0.5;
  let stop;
  let target;

  if (direction === 'achat') {
    stop = supports[0] != null ? supports[0] - buffer : price - atr;
    target = resistances[0] != null ? resistances[0] : price + atr * 1.5;
  } else {
    stop = resistances[0] != null ? resistances[0] + buffer : price + atr;
    target = supports[0] != null ? supports[0] : price - atr * 1.5;
  }

  const risk = Math.abs(price - stop);
  const reward = Math.abs(target - price);

  return {
    direction,
    entry: Math.round(price * 100) / 100,
    stop: Math.round(stop * 100) / 100,
    target: Math.round(target * 100) / 100,
    riskPoints: Math.round(risk * 100) / 100,
    rewardPoints: Math.round(reward * 100) / 100,
    riskReward: risk > 0 ? Math.round((reward / risk) * 100) / 100 : null,
  };
}

module.exports = { buildTradePlan };
