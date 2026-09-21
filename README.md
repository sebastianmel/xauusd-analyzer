# XAU/USD Analyzer

Outil perso d'analyse de l'or (XAU/USD) : prix en direct, indicateurs techniques (RSI, moyennes mobiles, supports/résistances), corrélations macro (dollar, taux US, VIX, S&P 500), actualités et un signal composite basé sur des règles. Inclut un journal de trades et des alertes de seuil.

Toutes les données viennent de sources publiques gratuites (Yahoo Finance pour les cours, Google News pour les actualités) — pas de clé API nécessaire.

## Lancer l'outil

```bash
npm start
```

Puis ouvrez [http://localhost:4173](http://localhost:4173) dans votre navigateur.

## Ce que fait le signal

Le "Signal composite" combine, avec des poids fixes et transparents (voir `lib/signal.js`) :
- la variation du dollar (DXY), des taux US 10 ans, du VIX et du S&P 500,
- la position du prix par rapport aux moyennes mobiles 50/200 jours,
- le RSI (14),
- le ton des dernières actualités (mots-clés haussiers/baissiers).

Ce n'est **pas** une IA prédictive ni un conseil en investissement — c'est une heuristique pour vous aider à croiser rapidement les facteurs qui influencent l'or. Gérez toujours votre risque.

## Données persistées

- `data/trades.json` — votre journal de trades
- `data/alerts.json` — vos alertes de seuil (prix, RSI, DXY, taux, VIX, S&P 500)

Les alertes ne notifient que pendant que la page est ouverte dans le navigateur (notification navigateur + son).
