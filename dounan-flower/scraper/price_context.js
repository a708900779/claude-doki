const db = require('./db');

function classifyLevel(latest, seasonalAvg) {
  if (!seasonalAvg) return 'normal';
  const r = latest / seasonalAvg;
  if (r < 0.9) return 'low';
  if (r > 1.1) return 'high';
  return 'normal';
}

function getPriceContext() {
  const latestRow = db.queryOne(
    "SELECT date, price_index FROM daily_index WHERE source='kifa' AND price_index IS NOT NULL ORDER BY date DESC LIMIT 1"
  );
  if (!latestRow) return null;
  const latest = latestRow.price_index;
  const latestDate = latestRow.date;
  const month = latestDate.substring(5, 7);

  const seasonalRow = db.queryOne(
    "SELECT AVG(price_index) a FROM daily_index WHERE source='kifa' AND substr(date,6,2)=? AND price_index IS NOT NULL",
    [month]
  );
  const seasonalAvg = seasonalRow && seasonalRow.a ? Math.round(seasonalRow.a * 100) / 100 : null;

  const recent = db.queryAll(
    "SELECT price_index FROM daily_index WHERE source='kifa' AND price_index IS NOT NULL ORDER BY date DESC LIMIT 14"
  ).map(r => r.price_index);

  const recent7 = recent.slice(0, 7);
  const recentAvg7 = recent7.length
    ? Math.round(recent7.reduce((s, v) => s + v, 0) / recent7.length * 100) / 100
    : latest;

  let trend = 'flat';
  if (recentAvg7) {
    const diff = (latest - recentAvg7) / recentAvg7;
    if (diff > 0.03) trend = 'rising';
    else if (diff < -0.03) trend = 'falling';
  }

  let volatility = 'normal';
  if (recent.length >= 5) {
    const mx = Math.max(...recent), mn = Math.min(...recent);
    const mean = recent.reduce((s, v) => s + v, 0) / recent.length;
    const range = mean ? (mx - mn) / mean : 0;
    if (range < 0.15) volatility = 'low';
    else if (range > 0.35) volatility = 'high';
  }

  const level = classifyLevel(latest, seasonalAvg);

  let supplyHint = null, transactionHint = null;
  const ms = db.queryAll(
    "SELECT total_supply, transaction_rate FROM monthly_summary ORDER BY year DESC, month DESC LIMIT 2"
  );
  if (ms.length >= 2 && ms[0].total_supply != null && ms[1].total_supply != null) {
    if (ms[0].total_supply > ms[1].total_supply) supplyHint = 'rising';
    else if (ms[0].total_supply < ms[1].total_supply) supplyHint = 'falling';
  }
  if (ms.length >= 1 && ms[0].transaction_rate != null) {
    if (ms[0].transaction_rate > 90) transactionHint = 'strong';
    else if (ms[0].transaction_rate < 70) transactionHint = 'weak';
  }

  return { latest, latestDate, seasonalAvg, recentAvg7, trend, level, volatility, supplyHint, transactionHint };
}

module.exports = { getPriceContext, classifyLevel };
