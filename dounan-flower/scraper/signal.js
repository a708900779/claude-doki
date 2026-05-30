function weatherRiskScore(weatherDays) {
  const future = (weatherDays || []).filter(d => !d.isPast);
  let frost = 0, heavyRain = 0, lowSun = 0, consec = 0, maxConsec = 0;
  for (const d of future) {
    if (d.tmin != null && d.tmin < 3) frost++;
    if (d.precip != null && d.precip >= 10) heavyRain++;
    if (d.sunHours != null && d.sunHours < 4) lowSun++;
    if (d.precip != null && d.precip >= 1) { consec++; if (consec > maxConsec) maxConsec = consec; }
    else consec = 0;
  }
  const score = frost * 2 + heavyRain * 1.5 + lowSun * 0.5 + (maxConsec >= 4 ? 2 : 0);
  return { score, frost, heavyRain, lowSun, maxConsec };
}

function computeSignal(weatherDays, priceContext, holidayContext) {
  const w = weatherRiskScore(weatherDays);
  const demandBoost = holidayContext ? holidayContext.demandBoost : 0;

  let adjust = 0;
  if (priceContext) {
    if (priceContext.supplyHint === 'falling') adjust += 1;
    else if (priceContext.supplyHint === 'rising') adjust -= 1;
    if (priceContext.transactionHint === 'strong') adjust += 1;
    else if (priceContext.transactionHint === 'weak') adjust -= 1;
  }

  const pressureScore = w.score + demandBoost + adjust;
  const pressureLevel = pressureScore >= 6 ? 'high' : pressureScore >= 3 ? 'medium' : 'low';

  const factors = [];
  if (w.frost > 0) factors.push('未来15天有 ' + w.frost + ' 个霜冻日(最低<3℃)');
  if (w.heavyRain > 0) factors.push('未来15天有 ' + w.heavyRain + ' 个大雨日(≥10mm)');
  if (w.lowSun > 0) factors.push('未来15天有 ' + w.lowSun + ' 个寡照日(日照<4h)');
  if (w.maxConsec >= 4) factors.push('未来有连续 ' + w.maxConsec + ' 天降雨');
  if (holidayContext && holidayContext.upcoming.length) {
    for (const h of holidayContext.upcoming.slice(0, 3)) {
      factors.push('距' + h.name + ' ' + h.daysUntil + ' 天 · ' + h.flowerCn);
    }
  }
  if (priceContext) {
    if (priceContext.level === 'low') factors.push('当前价格低于同期均值(便宜)');
    else if (priceContext.level === 'high') factors.push('当前价格高于同期均值(偏贵)');
    if (priceContext.trend === 'rising') factors.push('价格近期上涨中');
    else if (priceContext.trend === 'falling') factors.push('价格近期下跌中');
    if (priceContext.volatility === 'high') factors.push('近14日价格波动偏大(风险高)');
    if (priceContext.supplyHint === 'falling') factors.push('月度供货量下降');
    if (priceContext.supplyHint === 'rising') factors.push('月度供货量上升');
    if (priceContext.transactionHint === 'strong') factors.push('月度成交率高(需求旺)');
    if (priceContext.transactionHint === 'weak') factors.push('月度成交率偏低');
  } else {
    factors.push('价格数据暂缺，建议仅依据天气与节日');
  }

  const priceHigh = priceContext && priceContext.level === 'high';
  const volHigh = priceContext && priceContext.volatility === 'high';

  let level, label, color, summary;
  if (pressureLevel === 'high' && !priceHigh && !volHigh) {
    level = 'buy'; label = '适合囤花'; color = '#e74c3c';
    summary = '未来供给偏紧/需求临近且当前价格不贵，是较好的囤花窗口';
  } else if (pressureLevel === 'high' || pressureLevel === 'medium') {
    level = 'watch'; label = '可适度关注'; color = '#f39c12';
    summary = pressureLevel === 'high'
      ? '上行压力较大，但价格偏高/波动大，建议关注而非追高'
      : '存在一定上行压力，建议持续关注';
  } else {
    level = 'wait'; label = '暂不急于囤花'; color = '#27ae60';
    summary = '未来供给充足、需求平淡，价格上涨动力不足，可再等待';
  }

  return {
    level, label, color, summary, factors,
    detail: {
      pressureScore: Math.round(pressureScore * 100) / 100,
      pressureLevel, weatherRisk: w.score, demandBoost, adjust
    }
  };
}

module.exports = { computeSignal, weatherRiskScore };
