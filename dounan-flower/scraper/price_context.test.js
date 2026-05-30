const assert = require('assert');
const db = require('./db');
const { getPriceContext, classifyLevel } = require('./price_context');

// 纯函数 classifyLevel 边界
assert.strictEqual(classifyLevel(80, 100), 'low', '0.8 应为 low');
assert.strictEqual(classifyLevel(100, 100), 'normal', '1.0 应为 normal');
assert.strictEqual(classifyLevel(120, 100), 'high', '1.2 应为 high');
assert.strictEqual(classifyLevel(100, null), 'normal', '无同期均值应为 normal');
console.log('PASS: classifyLevel 边界');

(async () => {
  await db.getDb();
  const ctx = getPriceContext();
  assert(ctx !== null, '应返回非空(db 有数据)');
  assert(typeof ctx.latest === 'number', 'latest 应为数字');
  assert(['low', 'normal', 'high'].includes(ctx.level), 'level 枚举');
  assert(['rising', 'falling', 'flat'].includes(ctx.trend), 'trend 枚举');
  assert(['low', 'normal', 'high'].includes(ctx.volatility), 'volatility 枚举');
  assert([null, 'rising', 'falling'].includes(ctx.supplyHint), 'supplyHint 枚举');
  assert([null, 'strong', 'weak'].includes(ctx.transactionHint), 'transactionHint 枚举');
  console.log('PASS: getPriceContext 结构 level=' + ctx.level + ' trend=' + ctx.trend + ' vol=' + ctx.volatility);
  console.log('\n全部测试通过！');
})();
