const assert = require('assert');
const { getMissingMonths } = require('./auto_sync');

const now = new Date();
const curYM = String(now.getFullYear()) + String(now.getMonth() + 1).padStart(2, '0');

// 上个月的日期 → 应返回上月 + 当月（至少 2 个月）
{
  const prev = new Date(now.getFullYear(), now.getMonth() - 1, 15);
  const prevStr = prev.getFullYear() + '-' + String(prev.getMonth() + 1).padStart(2, '0') + '-15';
  const months = getMissingMonths(prevStr);
  assert(months.length >= 2, '至少应包含上月和当月');
  assert.strictEqual(months[months.length - 1], curYM, '最后一个月应为当月');
  console.log('PASS: 上月日期 → 包含上月+当月');
}

// 当月日期 → 只返回当月（重新抓当月，可能数据不完整）
{
  const curStr = now.getFullYear() + '-' + String(now.getMonth() + 1).padStart(2, '0') + '-01';
  const months = getMissingMonths(curStr);
  assert.strictEqual(months.length, 1, '只应返回当月');
  assert.strictEqual(months[0], curYM, '唯一月份应为当月');
  console.log('PASS: 当月日期 → 只含当月');
}

// null（DB 为空）→ 从 201502 开始
{
  const months = getMissingMonths(null);
  assert.strictEqual(months[0], '201502', '第一个月应为 201502');
  assert(months.length > 100, '应返回大量月份');
  console.log('PASS: null → 从 201502 开始');
}

// 12月日期 → 跨年测试：结果应包含 202412 和 202501
{
  const months = getMissingMonths('2024-12-15');
  const idx2412 = months.indexOf('202412');
  const idx2501 = months.indexOf('202501');
  assert(idx2412 !== -1, '应包含 202412');
  assert(idx2501 !== -1, '应包含 202501');
  assert(idx2501 === idx2412 + 1, '202501 应紧跟在 202412 后面');
  console.log('PASS: 12月日期 → 跨年连续');
}

console.log('\n全部测试通过！');
