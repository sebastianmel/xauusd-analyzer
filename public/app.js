const ANALYSIS_REFRESH_MS = 20000;
const CHART_REFRESH_MS = 60000;
const JOURNAL_REFRESH_MS = 120000;
let latestAnalysis = null;
let priceChart = null;
let lastUpdatedAt = null;
let marketClosed = false;

function fmt(n, digits = 2) {
  if (n == null || Number.isNaN(n)) return '--';
  return n.toLocaleString('fr-FR', { minimumFractionDigits: digits, maximumFractionDigits: digits });
}

function toast(msg) {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.classList.add('show');
  setTimeout(() => el.classList.remove('show'), 4000);
}

function beep() {
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.frequency.value = 880;
    osc.connect(gain);
    gain.connect(ctx.destination);
    gain.gain.setValueAtTime(0.15, ctx.currentTime);
    osc.start();
    osc.stop(ctx.currentTime + 0.2);
  } catch { /* audio not available */ }
}

function notify(title, body) {
  toast(`${title} — ${body}`);
  beep();
  if ('Notification' in window && Notification.permission === 'granted') {
    new Notification(title, { body });
  }
}

async function api(path, options) {
  const res = await fetch(path, options);
  if (!res.ok) throw new Error(`Erreur ${res.status} sur ${path}`);
  return res.status === 204 ? null : res.json();
}

function renderPrice(a) {
  document.getElementById('priceValue').textContent = `$${fmt(a.price.current)}`;
  const chEl = document.getElementById('priceChange');
  const sign = a.price.change >= 0 ? '+' : '';
  chEl.textContent = `${sign}${fmt(a.price.change)} (${sign}${fmt(a.price.changePct)}%)`;
  chEl.className = `change ${a.price.change >= 0 ? 'up' : 'down'}`;
  document.getElementById('dayHigh').textContent = `$${fmt(a.price.dayHigh)}`;
  document.getElementById('dayLow').textContent = `$${fmt(a.price.dayLow)}`;
  document.getElementById('trend').textContent = a.technique.trend;
  document.getElementById('marketState').textContent = a.price.marketState === 'REGULAR' ? '● Ouvert' : '● Clôturé';
  lastUpdatedAt = a.updatedAt;

  if (a.session) {
    document.getElementById('sessionLabel').textContent = a.session.closed
      ? 'Fermé'
      : a.session.active.length
      ? a.session.active.join(' + ')
      : '--';
    document.getElementById('sessionNote').textContent = a.session.note || '';
    marketClosed = !!a.session.closed;
  }

  document.querySelectorAll('.live-dot').forEach((el) => el.classList.toggle('closed', marketClosed));
  updateAgoLabel();
}

function updateAgoLabel() {
  const el = document.getElementById('updatedAgo');
  if (!el || lastUpdatedAt == null) return;
  if (marketClosed) {
    el.textContent = 'Marché fermé — dernière clôture';
    return;
  }
  const sec = Math.max(0, Math.round((Date.now() - lastUpdatedAt) / 1000));
  el.textContent = `Actualisé il y a ${sec < 60 ? `${sec}s` : `${Math.floor(sec / 60)} min`}`;
}

function renderSignal(a) {
  const { score, label, emoji, reasons } = a.signal;
  document.getElementById('signalEmoji').textContent = emoji;
  document.getElementById('signalLabel').textContent = label;
  const pct = ((score + 100) / 200) * 100;
  document.getElementById('gaugeFill').style.left = `${pct}%`;

  const list = document.getElementById('reasonsList');
  list.innerHTML = '';
  for (const r of reasons) {
    const li = document.createElement('li');
    li.className = r.impact;
    li.innerHTML = `<span class="r-label">${r.label}</span>${r.detail}`;
    list.appendChild(li);
  }

  renderSignalHistory(a.signal.history);
}

function renderSignalHistory(history) {
  const el = document.getElementById('signalHistory');
  if (!history || history.length < 2) {
    el.innerHTML = '<span class="empty">Historique du signal : encore trop peu de points, revenez plus tard.</span>';
    return;
  }
  const w = 300;
  const h = 30;
  const last = history[history.length - 1].score;
  const color = last >= 15 ? 'var(--green)' : last <= -15 ? 'var(--red)' : 'var(--muted)';
  const points = history
    .map((p, i) => {
      const x = (i / (history.length - 1)) * w;
      const y = h - ((p.score + 100) / 200) * h;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');
  el.innerHTML = `<svg viewBox="0 0 ${w} ${h}" preserveAspectRatio="none"><polyline points="${points}" fill="none" stroke="${color}" stroke-width="2" /></svg>`;
}

function renderTechnique(a) {
  const { rsi14, sma20, sma50, sma200, atr14, supports, resistances } = a.technique;
  document.getElementById('rsiValue').textContent = rsi14 != null ? fmt(rsi14, 1) : '--';
  document.getElementById('rsiFill').style.left = rsi14 != null ? `${rsi14}%` : '50%';
  document.getElementById('atrValue').textContent = atr14 != null ? `$${fmt(atr14)} / jour` : '--';

  const smaEl = document.getElementById('smaValues');
  const price = a.price.current;
  const line = (label, value) =>
    `<div><span>${label}</span><span>${value != null ? `$${fmt(value)} (${price > value ? 'au-dessus' : 'en dessous'})` : '--'}</span></div>`;
  smaEl.innerHTML = line('SMA 20', sma20) + line('SMA 50', sma50) + line('SMA 200', sma200);

  document.getElementById('resistances').innerHTML =
    resistances.length ? resistances.map((r) => `<div><span>R</span><span>$${fmt(r)}</span></div>`).join('') : '<div>--</div>';
  document.getElementById('supports').innerHTML =
    supports.length ? supports.map((s) => `<div><span>S</span><span>$${fmt(s)}</span></div>`).join('') : '<div>--</div>';
}

function renderTradePlan(a) {
  const el = document.getElementById('tradePlanBody');
  const plan = a.tradePlan;
  if (!plan || !plan.direction) {
    el.innerHTML = '<div class="plan-note">Signal trop neutre pour un biais directionnel clair — pas de plan suggéré pour le moment. Mieux vaut attendre une confirmation.</div>';
    return;
  }
  el.innerHTML = `
    <div class="plan-main ${plan.direction}">${plan.direction === 'achat' ? '🟢 Achat' : '🔴 Vente'} suggéré</div>
    <div class="plan-grid">
      <div class="plan-item"><span class="label">Entrée</span><span class="value">$${fmt(plan.entry)}</span></div>
      <div class="plan-item"><span class="label">Stop</span><span class="value">$${fmt(plan.stop)}</span></div>
      <div class="plan-item"><span class="label">Objectif</span><span class="value">$${fmt(plan.target)}</span></div>
      <div class="plan-item"><span class="label">Ratio risque/rendement</span><span class="value">${plan.riskReward != null ? '1:' + fmt(plan.riskReward, 1) : '--'}</span></div>
    </div>
    <div class="plan-note">Stop et objectif dérivés des supports/résistances et de l'ATR (volatilité quotidienne) — une mécanique, pas une garantie. Vérifiez le ratio risque/rendement avant d'entrer.</div>
    <button type="button" id="prefillTradeBtn" class="small-btn">Préremplir le journal avec ce plan</button>
  `;
}

function renderMacro(a) {
  const grid = document.getElementById('macroGrid');
  grid.innerHTML = '';
  for (const [key, item] of Object.entries(a.macro)) {
    const good = item.tag.startsWith('Bon');
    const div = document.createElement('div');
    div.className = 'macro-item';
    div.innerHTML = `
      <span class="m-label">${item.label}</span>
      <span class="m-tag ${good ? 'good' : 'bad'}">${item.tag}</span>
      <div><span class="m-value">${fmt(item.price)}</span><span class="m-change ${item.change >= 0 ? 'up' : 'down'}">${item.change >= 0 ? '+' : ''}${fmt(item.change)}</span></div>
    `;
    grid.appendChild(div);
  }
}

function renderCalendar(a) {
  const list = document.getElementById('calendarList');
  const events = a.calendar || [];
  list.innerHTML = '';
  if (!events.length) {
    list.innerHTML = '<li>Aucune annonce USD à fort impact dans la fenêtre veille/lendemain.</li>';
    return;
  }
  const now = Date.now();
  for (const e of events) {
    const isPast = e.time <= now;
    const diffH = Math.abs(e.time - now) / 3600000;
    const diffText = diffH < 1 ? `${Math.round(diffH * 60)} min` : `${diffH.toFixed(1)} h`;
    const li = document.createElement('li');
    li.className = isPast ? 'past' : 'future';
    li.innerHTML = `
      <div class="c-title">${e.title}</div>
      <div class="c-meta">${new Date(e.time).toLocaleString('fr-FR', { weekday: 'short', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })} · ${isPast ? 'il y a ' + diffText : 'dans ' + diffText}</div>
      <div class="c-values">Prévision : ${e.forecast || '—'} · Précédent : ${e.previous || '—'}</div>
    `;
    list.appendChild(li);
  }
}

function renderNews(a) {
  const list = document.getElementById('newsList');
  list.innerHTML = '';
  if (!a.news.length) {
    list.innerHTML = '<li>Aucune actualité disponible pour le moment.</li>';
    return;
  }
  for (const n of a.news) {
    const li = document.createElement('li');
    li.innerHTML = `
      <a href="${n.link}" target="_blank" rel="noopener">${n.title}</a>
      <div class="n-meta">${n.source || ''} ${n.pubDate ? '· ' + new Date(n.pubDate).toLocaleString('fr-FR') : ''}</div>
      <div class="n-tag">${n.label}</div>
    `;
    list.appendChild(li);
  }
}

function waitForChartJs(retries = 20) {
  return new Promise((resolve, reject) => {
    (function poll(n) {
      if (typeof Chart !== 'undefined') return resolve();
      if (n <= 0) return reject(new Error('Chart.js indisponible'));
      setTimeout(() => poll(n - 1), 100);
    })(retries);
  });
}

async function renderChart() {
  try {
    await waitForChartJs();
    const { bars } = await api('/api/chart?range=5d&interval=15m');
    const labels = bars.map((b) => new Date(b.time).toLocaleString('fr-FR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }));
    const data = bars.map((b) => b.close);
    const ctx = document.getElementById('priceChart');
    if (priceChart) {
      priceChart.data.labels = labels;
      priceChart.data.datasets[0].data = data;
      priceChart.update();
      return;
    }
    priceChart = new Chart(ctx, {
      type: 'line',
      data: { labels, datasets: [{ data, borderColor: '#d4af37', borderWidth: 2, pointRadius: 0, tension: 0.25, fill: false }] },
      options: {
        responsive: true,
        plugins: { legend: { display: false } },
        scales: { x: { display: false }, y: { display: false } },
      },
    });
  } catch (e) {
    console.error('Chart error', e);
  }
}

function checkAlerts(a, alertList) {
  const values = {
    price: a.price.current,
    rsi: a.technique.rsi14,
    dxy: a.macro.dxy.price,
    us10y: a.macro.us10y.price,
    vix: a.macro.vix.price,
    spx: a.macro.spx.price,
  };
  for (const al of alertList) {
    if (!al.active || al.triggeredAt) continue;
    const val = values[al.metric];
    if (val == null) continue;
    const hit = al.condition === 'above' ? val >= al.value : val <= al.value;
    if (hit) {
      api(`/api/alerts/${al.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ triggeredAt: Date.now() }),
      }).then(loadAlerts);
      const metricLabel = document.querySelector(`#alertMetric option[value="${al.metric}"]`)?.textContent || al.metric;
      notify('Alerte XAU/USD', `${metricLabel} ${al.condition === 'above' ? 'a dépassé' : 'est descendu sous'} ${al.value}`);
    }
  }
}

async function loadAnalysis() {
  try {
    const a = await api('/api/analysis');
    latestAnalysis = a;
    renderPrice(a);
    renderSignal(a);
    renderTechnique(a);
    renderTradePlan(a);
    renderMacro(a);
    renderCalendar(a);
    renderNews(a);
    const alertList = await api('/api/alerts');
    checkAlerts(a, alertList);
  } catch (e) {
    console.error(e);
    toast("Erreur lors de la récupération des données de marché.");
  }
}

function pnlOf(trade) {
  if (trade.exit == null) return null;
  const dir = trade.direction === 'achat' ? 1 : -1;
  return (trade.exit - trade.entry) * dir;
}

async function loadTrades() {
  const list = await api('/api/trades');
  const body = document.getElementById('tradesBody');
  body.innerHTML = '';
  for (const t of list) {
    const pnl = pnlOf(t);
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td>${new Date(t.createdAt).toLocaleDateString('fr-FR')}</td>
      <td>${t.direction === 'achat' ? 'Achat' : 'Vente'}</td>
      <td>$${fmt(t.entry)}</td>
      <td>${t.stop != null ? '$' + fmt(t.stop) : '--'}</td>
      <td>${t.target != null ? '$' + fmt(t.target) : '--'}</td>
      <td>${t.exit != null ? '$' + fmt(t.exit) : '--'}</td>
      <td class="${pnl == null ? '' : pnl >= 0 ? 'pnl-pos' : 'pnl-neg'}">${pnl == null ? '--' : (pnl >= 0 ? '+' : '') + fmt(pnl)}</td>
      <td>${t.signalAtEntry ? `${t.signalAtEntry.emoji} ${t.signalAtEntry.label} (${t.signalAtEntry.score})` : '--'}</td>
      <td>${t.notes || ''}</td>
      <td>
        ${t.status === 'ouvert' ? `<button class="small-btn" data-close="${t.id}">Clôturer</button>` : ''}
        <button class="small-btn" data-del-trade="${t.id}">Suppr.</button>
      </td>
    `;
    body.appendChild(tr);
  }
}

async function loadAlerts() {
  const list = await api('/api/alerts');
  const ul = document.getElementById('alertsList');
  ul.innerHTML = '';
  if (!list.length) {
    ul.innerHTML = '<li>Aucune alerte configurée.</li>';
    return;
  }
  for (const al of list) {
    const label = document.querySelector(`#alertMetric option[value="${al.metric}"]`)?.textContent || al.metric;
    const li = document.createElement('li');
    li.innerHTML = `
      <span class="${al.triggeredAt ? 'triggered' : ''}">${label} ${al.condition === 'above' ? '≥' : '≤'} ${al.value}${al.triggeredAt ? ' — déclenchée' : ''}</span>
      <span>
        ${al.triggeredAt ? `<button class="small-btn" data-reset-alert="${al.id}">Réarmer</button>` : ''}
        <button class="small-btn" data-del-alert="${al.id}">Suppr.</button>
      </span>
    `;
    ul.appendChild(li);
  }
}

document.getElementById('refreshBtn').addEventListener('click', () => {
  loadAnalysis();
  renderChart();
});

document.getElementById('tradePlanBody').addEventListener('click', (e) => {
  if (e.target.id !== 'prefillTradeBtn' || !latestAnalysis?.tradePlan?.direction) return;
  const plan = latestAnalysis.tradePlan;
  document.getElementById('tradeDirection').value = plan.direction;
  document.getElementById('tradeEntry').value = plan.entry;
  document.getElementById('tradeStop').value = plan.stop;
  document.getElementById('tradeTarget').value = plan.target;
  document.getElementById('tradeForm').scrollIntoView({ behavior: 'smooth', block: 'center' });
  toast('Journal prérempli avec le plan suggéré — vérifiez avant de valider.');
});

document.getElementById('tradeForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const trade = {
    direction: document.getElementById('tradeDirection').value,
    entry: parseFloat(document.getElementById('tradeEntry').value),
    stop: parseFloat(document.getElementById('tradeStop').value) || null,
    target: parseFloat(document.getElementById('tradeTarget').value) || null,
    notes: document.getElementById('tradeNotes').value || '',
    signalAtEntry: latestAnalysis
      ? { label: latestAnalysis.signal.label, score: latestAnalysis.signal.score, emoji: latestAnalysis.signal.emoji }
      : null,
  };
  await api('/api/trades', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(trade) });
  e.target.reset();
  loadTrades();
});

document.getElementById('tradesBody').addEventListener('click', async (e) => {
  const closeId = e.target.getAttribute('data-close');
  const delId = e.target.getAttribute('data-del-trade');
  if (closeId) {
    const exit = prompt("Prix de sortie ?");
    if (exit && !Number.isNaN(parseFloat(exit))) {
      await api(`/api/trades/${closeId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ exit: parseFloat(exit), exitAt: Date.now(), status: 'fermé' }),
      });
      loadTrades();
    }
  }
  if (delId) {
    if (confirm('Supprimer ce trade ?')) {
      await api(`/api/trades/${delId}`, { method: 'DELETE' });
      loadTrades();
    }
  }
});

document.getElementById('alertForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  if ('Notification' in window && Notification.permission === 'default') {
    Notification.requestPermission();
  }
  const alert = {
    metric: document.getElementById('alertMetric').value,
    condition: document.getElementById('alertCondition').value,
    value: parseFloat(document.getElementById('alertValue').value),
  };
  await api('/api/alerts', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(alert) });
  e.target.reset();
  loadAlerts();
});

document.getElementById('alertsList').addEventListener('click', async (e) => {
  const delId = e.target.getAttribute('data-del-alert');
  const resetId = e.target.getAttribute('data-reset-alert');
  if (delId) {
    await api(`/api/alerts/${delId}`, { method: 'DELETE' });
    loadAlerts();
  }
  if (resetId) {
    await api(`/api/alerts/${resetId}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ triggeredAt: null }),
    });
    loadAlerts();
  }
});

loadAnalysis();
renderChart();
loadTrades();
loadAlerts();
setInterval(loadAnalysis, ANALYSIS_REFRESH_MS);
setInterval(renderChart, CHART_REFRESH_MS);
setInterval(updateAgoLabel, 1000);
setInterval(loadTrades, JOURNAL_REFRESH_MS);
setInterval(loadAlerts, JOURNAL_REFRESH_MS);
