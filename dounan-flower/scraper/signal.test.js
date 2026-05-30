const assert = require('assert');
const { computeSignal } = require('./signal');

// 构造 N 个未来霜冻日（tmin<3, 无降水寡照）
function frostDays(n) {
  const arr = [];
  for (let i = 0; i < n; i++) arr.push({ isPast: false, tmin: 0, tmax: 10, precip: 0, sunHours: 8 });
  return arr;
}
const noHoliday = { upcoming: [], demandBoost: 0, demandLevel: 'low' };

// A: 天气压力高(3霜冻=6) + 价低 + 波动正常 → buy
{
  const price = { level: 'low', trend: 'flat', volatility: 'normal', supplyHint: null, transactionHint: null };
  const s = computeSignal(frostDays(3), price, noHoliday);
  assert.strictEqual(s.level, 'buy', 'A 应 buy，实际 ' + s.level + ' score=' + s.detail.pressureScore);
  console.log('PASS A: 天气高+价低 → buy');
}

// B: 天气压力高 + 价高 → watch
{
  const price = { level: 'high', trend: 'flat', volatility: 'normal', supplyHint: null, transactionHint: null };
  const s = computeSignal(frostDays(3), price, noHoliday);
  assert.strictEqual(s.level, 'watch', 'B 应 watch');
  console.log('PASS B: 天气高+价高 → watch');
}

// C: 仅节日需求高(demandBoost=6) + 价低 → buy（天气无压力）
{
  const holiday = { upcoming: [{ name: '俄罗斯妇女节', daysUntil: 7, flowerCn: '玫瑰' }], demandBoost: 6, demandLevel: 'high' };
  const price = { level: 'low', trend: 'flat', volatility: 'normal', supplyHint: null, transactionHint: null };
  const s = computeSignal([], price, holiday);
  assert.strictEqual(s.level, 'buy', 'C 应 buy');
  assert(s.factors.some(f => f.includes('俄罗斯妇女节')), 'C 因子应含俄罗斯妇女节');
  console.log('PASS C: 节日需求高 → buy');
}

// D: 无压力 → wait
{
  const price = { level: 'normal', trend: 'flat', volatility: 'normal', supplyHint: null, transactionHint: null };
  const s = computeSignal([], price, noHoliday);
  assert.strictEqual(s.level, 'wait', 'D 应 wait');
  console.log('PASS D: 无压力 → wait');
}

// E: priceContext=null + 天气高 → buy，因子含价格缺失说明
{
  const s = computeSignal(frostDays(3), null, noHoliday);
  assert.strictEqual(s.level, 'buy', 'E 应 buy');
  assert(s.factors.some(f => f.includes('价格数据暂缺')), 'E 应注明价格缺失');
  console.log('PASS E: 价格缺失+天气高 → buy');
}

// F: 边界 pressureScore=3(medium→watch) 与 =6(high)
{
  const price = { level: 'normal', trend: 'flat', volatility: 'normal', supplyHint: null, transactionHint: null };
  const sun3 = [];
  for (let i = 0; i < 6; i++) sun3.push({ isPast: false, tmin: 10, tmax: 20, precip: 0, sunHours: 2 });
  const s3 = computeSignal(sun3, price, noHoliday);
  assert.strictEqual(s3.detail.pressureScore, 3, 'F score 应=3，实际 ' + s3.detail.pressureScore);
  assert.strictEqual(s3.level, 'watch', 'F score3 应 watch');
  const s6 = computeSignal(frostDays(3), price, noHoliday);
  assert.strictEqual(s6.detail.pressureLevel, 'high', 'F score6 应 high');
  console.log('PASS F: 边界 score3=medium / score6=high');
}

// G: 微调——天气2 + 供货降(+1) + 成交旺(+1) = 4 → medium(watch)；无微调=2 → low(wait)
{
  const w2 = [{ isPast: false, tmin: 0, tmax: 10, precip: 0, sunHours: 8 }]; // 1霜冻=2
  const priceAdj = { level: 'normal', trend: 'flat', volatility: 'normal', supplyHint: 'falling', transactionHint: 'strong' };
  const sAdj = computeSignal(w2, priceAdj, noHoliday);
  assert.strictEqual(sAdj.detail.pressureScore, 4, 'G 调整后应=4，实际 ' + sAdj.detail.pressureScore);
  assert.strictEqual(sAdj.level, 'watch', 'G 调整后应 watch');
  const priceNo = { level: 'normal', trend: 'flat', volatility: 'normal', supplyHint: null, transactionHint: null };
  const sNo = computeSignal(w2, priceNo, noHoliday);
  assert.strictEqual(sNo.level, 'wait', 'G 无调整应 wait');
  console.log('PASS G: 供给/需求微调生效');
}

console.log('\n全部测试通过！');
