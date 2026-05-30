const assert = require('assert');
const { getHolidayContext } = require('./holidays');

// 5月初：康乃馨多国叠加窗口（母亲节/日本母亲节/全球母亲节/韩国父母节/教师节）→ demandBoost 高
{
  const ctx = getHolidayContext(new Date(2026, 4, 1)); // 2026-05-01
  assert.strictEqual(ctx.demandLevel, 'high', '5月初应为高需求');
  assert(ctx.demandBoost >= 4, 'demandBoost 应 >=4，实际 ' + ctx.demandBoost);
  const names = ctx.upcoming.map(u => u.name);
  assert(names.includes('母亲节'), '应含母亲节');
  assert(names.includes('韩国父母节'), '应含韩国父母节');
  console.log('PASS: 5月初康乃馨叠加窗口 demandBoost=' + ctx.demandBoost);
}

// 3月初：妇女节超级窗口（俄/越/国内/日本春彼岸）
{
  const ctx = getHolidayContext(new Date(2026, 2, 1)); // 2026-03-01
  assert.strictEqual(ctx.demandLevel, 'high', '3月初应为高需求');
  assert(ctx.upcoming.some(u => u.name === '俄罗斯妇女节'), '应含俄罗斯妇女节');
  console.log('PASS: 3月初妇女节窗口 demandBoost=' + ctx.demandBoost);
}

// 7月初：窗口内无重大节日 → 空/低
{
  const ctx = getHolidayContext(new Date(2026, 6, 1)); // 2026-07-01
  assert.strictEqual(ctx.demandLevel, 'low', '7月初应为低需求');
  assert.strictEqual(ctx.upcoming.length, 0, '7月初20天内应无节日');
  console.log('PASS: 7月初无节日 demandBoost=' + ctx.demandBoost);
}

// 临近度权重边界：情人节 2/14，距4天=满权，距3天=0.4
{
  const c4 = getHolidayContext(new Date(2026, 1, 10)); // 距 2/14 = 4 天
  const g4 = c4.upcoming.find(u => u.name === '全球情人节');
  assert(g4 && g4.daysUntil === 4 && g4.pull === 3, '距4天应满权 pull=3，实际 ' + JSON.stringify(g4));
  const c3 = getHolidayContext(new Date(2026, 1, 11)); // 距 2/14 = 3 天
  const g3 = c3.upcoming.find(u => u.name === '全球情人节');
  assert(g3 && g3.daysUntil === 3 && g3.pull === 1.2, '距3天应 0.4 权 pull=1.2，实际 ' + JSON.stringify(g3));
  console.log('PASS: 临近度权重边界 4天=满权 / 3天=0.4');
}

// 当天(daysUntil=0)刻意排除：当天再囤来不及为该节日备货
{
  const ctx = getHolidayContext(new Date(2026, 1, 14)); // 2026-02-14 当天
  assert(!ctx.upcoming.some(u => u.name === '全球情人节'), '当天的节日应被排除');
  console.log('PASS: 当天节日刻意排除');
}

// demandBoost 封顶 6：5月叠加窗口原始可达 15+，应被封到 6
{
  const ctx = getHolidayContext(new Date(2026, 4, 1)); // 2026-05-01
  assert(ctx.demandBoost <= 6, 'demandBoost 应 <=6，实际 ' + ctx.demandBoost);
  assert.strictEqual(ctx.demandLevel, 'high', '仍应为 high');
  console.log('PASS: demandBoost 封顶 6');
}

console.log('\n全部测试通过！');
