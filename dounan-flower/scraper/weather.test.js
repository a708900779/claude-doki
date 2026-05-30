const assert = require('assert');
const { fetchWeather } = require('./weather');

(async () => {
  const w = await fetchWeather();
  assert.strictEqual(w.location, '斗南/呈贡', 'location');
  assert(Array.isArray(w.days), 'days 应为数组');
  assert(w.days.length >= 25 && w.days.length <= 35, 'days 长度约31，实际 ' + w.days.length);

  const d0 = w.days[0];
  assert(typeof d0.date === 'string', 'date 字段');
  assert(typeof d0.tmax === 'number' && typeof d0.tmin === 'number', '气温字段');
  assert('precip' in d0 && 'sunHours' in d0 && 'code' in d0, 'precip/sunHours/code 字段');

  assert(w.days.some(d => d.isPast === true), '应有过去日');
  assert(w.days.some(d => d.isPast === false), '应有未来日(含今天)');
  console.log('PASS: fetchWeather 返回 ' + w.days.length + ' 天，过去/未来标记正确');
  console.log('\n全部测试通过！');
})().catch(e => { console.error('测试失败:', e.message); process.exit(1); });
