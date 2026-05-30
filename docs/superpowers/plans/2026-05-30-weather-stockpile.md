# 花农天气 + 囤花时机面板 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 在网站顶部加一个面板，展示斗南/呈贡近15天+未来15天天气，并结合价格、多国节日需求、波动率给出透明的"囤花时机"信号。

**Architecture:** 5 个小模块——`weather.js`(取天气)、`holidays.js`(多国节日日历)、`price_context.js`(价格情境)、`signal.js`(纯函数合成信号)、`server.js`(新增 `/api/weather` 带3小时缓存)；前端在 `index.html` 顶部加信号横幅 + ECharts 天气图。

**Tech Stack:** Node.js(内置 fetch)、sql.js(经 db.js)、Express、ECharts(前端已引入)

---

### Task 1: `holidays.js` 多国节日日历 + `getHolidayContext()`

**Files:**
- Create: `dounan-flower/scraper/holidays.js`
- Create: `dounan-flower/scraper/holidays.test.js`

- [ ] **Step 1: 创建 `holidays.js`**

文件 `dounan-flower/scraper/holidays.js`：

```js
const FLOWER_CN = { rose:'玫瑰', carnation:'康乃馨', chrysanthemum:'菊花', gladiolus:'剑兰', lily:'百合', mixed:'混合' };

// 节日日历：每条含按年解析的公历日期(2026-2027)。magnitude: 3=重大 2=中等 1=轻微
const HOLIDAYS = [
  // 国内 domestic
  { name:'春节', market:'domestic', flower:'mixed', magnitude:3, dates:{2026:'2026-02-17',2027:'2027-02-06'} },
  { name:'情人节', market:'domestic', flower:'rose', magnitude:3, dates:{2026:'2026-02-14',2027:'2027-02-14'} },
  { name:'妇女节', market:'domestic', flower:'mixed', magnitude:2, dates:{2026:'2026-03-08',2027:'2027-03-08'} },
  { name:'清明', market:'domestic', flower:'chrysanthemum', magnitude:3, dates:{2026:'2026-04-05',2027:'2027-04-05'} },
  { name:'劳动节', market:'domestic', flower:'mixed', magnitude:1, dates:{2026:'2026-05-01',2027:'2027-05-01'} },
  { name:'母亲节', market:'domestic', flower:'carnation', magnitude:3, dates:{2026:'2026-05-10',2027:'2027-05-09'} },
  { name:'520', market:'domestic', flower:'rose', magnitude:3, dates:{2026:'2026-05-20',2027:'2027-05-20'} },
  { name:'毕业季', market:'domestic', flower:'mixed', magnitude:2, dates:{2026:'2026-06-20',2027:'2027-06-20'} },
  { name:'七夕', market:'domestic', flower:'rose', magnitude:3, dates:{2026:'2026-08-19',2027:'2027-08-08'} },
  { name:'教师节', market:'domestic', flower:'carnation', magnitude:2, dates:{2026:'2026-09-10',2027:'2027-09-10'} },
  { name:'国庆', market:'domestic', flower:'mixed', magnitude:2, dates:{2026:'2026-10-01',2027:'2027-10-01'} },
  { name:'圣诞', market:'domestic', flower:'rose', magnitude:2, dates:{2026:'2026-12-25',2027:'2027-12-25'} },
  // 越南 vietnam
  { name:'越南妇女节', market:'vietnam', flower:'mixed', magnitude:3, dates:{2026:'2026-10-20',2027:'2027-10-20'} },
  { name:'越南教师节', market:'vietnam', flower:'mixed', magnitude:3, dates:{2026:'2026-11-20',2027:'2027-11-20'} },
  { name:'越南国际妇女节', market:'vietnam', flower:'mixed', magnitude:2, dates:{2026:'2026-03-08',2027:'2027-03-08'} },
  // 俄罗斯 russia
  { name:'俄罗斯妇女节', market:'russia', flower:'rose', magnitude:3, dates:{2026:'2026-03-08',2027:'2027-03-08'} },
  { name:'俄罗斯知识节', market:'russia', flower:'gladiolus', magnitude:2, dates:{2026:'2026-09-01',2027:'2027-09-01'} },
  { name:'俄罗斯胜利日', market:'russia', flower:'carnation', magnitude:1, dates:{2026:'2026-05-09',2027:'2027-05-09'} },
  { name:'俄罗斯情人节', market:'russia', flower:'rose', magnitude:1, dates:{2026:'2026-02-14',2027:'2027-02-14'} },
  // 韩国 korea
  { name:'韩国父母节', market:'korea', flower:'carnation', magnitude:3, dates:{2026:'2026-05-08',2027:'2027-05-08'} },
  { name:'韩国教师节', market:'korea', flower:'carnation', magnitude:2, dates:{2026:'2026-05-15',2027:'2027-05-15'} },
  { name:'韩国毕业入学季', market:'korea', flower:'mixed', magnitude:2, dates:{2026:'2026-02-28',2027:'2027-02-28'} },
  { name:'韩国成年日', market:'korea', flower:'rose', magnitude:1, dates:{2026:'2026-05-18',2027:'2027-05-17'} },
  // 日本 japan
  { name:'日本母亲节', market:'japan', flower:'carnation', magnitude:3, dates:{2026:'2026-05-10',2027:'2027-05-09'} },
  { name:'日本盂兰盆节', market:'japan', flower:'chrysanthemum', magnitude:2, dates:{2026:'2026-08-13',2027:'2027-08-13'} },
  { name:'日本敬老节', market:'japan', flower:'mixed', magnitude:1, dates:{2026:'2026-09-21',2027:'2027-09-20'} },
  { name:'日本春彼岸', market:'japan', flower:'chrysanthemum', magnitude:1, dates:{2026:'2026-03-20',2027:'2027-03-21'} },
  { name:'日本秋彼岸', market:'japan', flower:'chrysanthemum', magnitude:1, dates:{2026:'2026-09-23',2027:'2027-09-23'} },
  // 全球 global
  { name:'全球情人节', market:'global', flower:'rose', magnitude:3, dates:{2026:'2026-02-14',2027:'2027-02-14'} },
  { name:'全球母亲节', market:'global', flower:'carnation', magnitude:3, dates:{2026:'2026-05-10',2027:'2027-05-09'} },
  { name:'全球圣诞', market:'global', flower:'mixed', magnitude:2, dates:{2026:'2026-12-25',2027:'2027-12-25'} },
];

function daysBetween(today, dateStr) {
  const a = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const [y, m, d] = dateStr.split('-').map(n => parseInt(n, 10));
  const b = new Date(y, m - 1, d);
  return Math.round((b - a) / 86400000);
}

function proximityWeight(d) {
  if (d >= 4 && d <= 14) return 1.0;
  if (d >= 1 && d <= 3) return 0.4;
  if (d >= 15 && d <= 20) return 0.6;
  return 0;
}

function getHolidayContext(today = new Date()) {
  const years = [today.getFullYear(), today.getFullYear() + 1];
  const upcoming = [];
  for (const h of HOLIDAYS) {
    for (const y of years) {
      const dateStr = h.dates[y];
      if (!dateStr) continue;
      const daysUntil = daysBetween(today, dateStr);
      const w = proximityWeight(daysUntil);
      if (w === 0) continue;
      upcoming.push({
        name: h.name, market: h.market, flower: h.flower,
        flowerCn: FLOWER_CN[h.flower] || h.flower,
        magnitude: h.magnitude, daysUntil,
        pull: Math.round(h.magnitude * w * 100) / 100
      });
    }
  }
  upcoming.sort((a, b) => a.daysUntil - b.daysUntil);
  const demandBoost = Math.round(upcoming.reduce((s, u) => s + u.pull, 0) * 100) / 100;
  const demandLevel = demandBoost >= 4 ? 'high' : demandBoost >= 2 ? 'medium' : 'low';
  return { upcoming, demandBoost, demandLevel };
}

module.exports = { getHolidayContext, HOLIDAYS, FLOWER_CN };
```

- [ ] **Step 2: 创建测试 `holidays.test.js`**

文件 `dounan-flower/scraper/holidays.test.js`：

```js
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

console.log('\n全部测试通过！');
```

- [ ] **Step 3: 运行测试**

Run from `C:\Users\Administrator\claude-doki\dounan-flower`: `node scraper/holidays.test.js`
Expected: 4 行 PASS + `全部测试通过！`

- [ ] **Step 4: 提交**

From `C:\Users\Administrator\claude-doki`:
```
git add dounan-flower/scraper/holidays.js dounan-flower/scraper/holidays.test.js
git commit -m "feat: add multi-country flower holiday calendar with demand-pull scoring"
```

---

### Task 2: `price_context.js` 价格情境

**Files:**
- Create: `dounan-flower/scraper/price_context.js`
- Create: `dounan-flower/scraper/price_context.test.js`

- [ ] **Step 1: 创建 `price_context.js`**

文件 `dounan-flower/scraper/price_context.js`：

```js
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
```

- [ ] **Step 2: 创建测试 `price_context.test.js`**

文件 `dounan-flower/scraper/price_context.test.js`：

```js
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
```

- [ ] **Step 3: 运行测试**

Run from `C:\Users\Administrator\claude-doki\dounan-flower`: `node scraper/price_context.test.js`
Expected: `PASS: classifyLevel 边界`、`PASS: getPriceContext 结构 ...`、`全部测试通过！`

- [ ] **Step 4: 提交**

From `C:\Users\Administrator\claude-doki`:
```
git add dounan-flower/scraper/price_context.js dounan-flower/scraper/price_context.test.js
git commit -m "feat: add price context (level/trend/volatility/supply hints)"
```

---

### Task 3: `weather.js` 取天气

**Files:**
- Create: `dounan-flower/scraper/weather.js`
- Create: `dounan-flower/scraper/weather.test.js`

- [ ] **Step 1: 创建 `weather.js`**

文件 `dounan-flower/scraper/weather.js`：

```js
const LAT = 24.86, LON = 102.77;
const URL = 'https://api.open-meteo.com/v1/forecast?latitude=' + LAT + '&longitude=' + LON +
  '&daily=temperature_2m_max,temperature_2m_min,precipitation_sum,sunshine_duration,weather_code' +
  '&past_days=15&forecast_days=16&timezone=Asia%2FShanghai';

function todayStr() {
  const n = new Date();
  return n.getFullYear() + '-' + String(n.getMonth() + 1).padStart(2, '0') + '-' + String(n.getDate()).padStart(2, '0');
}

async function fetchWeather() {
  const resp = await fetch(URL, { signal: AbortSignal.timeout(15000) });
  if (!resp.ok) throw new Error('Open-Meteo HTTP ' + resp.status);
  const data = await resp.json();
  const d = data.daily;
  if (!d || !d.time) throw new Error('Open-Meteo 返回格式异常');
  const today = todayStr();
  const days = d.time.map((date, i) => ({
    date,
    tmax: d.temperature_2m_max[i],
    tmin: d.temperature_2m_min[i],
    precip: d.precipitation_sum[i],
    sunHours: d.sunshine_duration[i] != null ? Math.round(d.sunshine_duration[i] / 3600 * 10) / 10 : null,
    code: d.weather_code[i],
    isPast: date < today
  }));
  return { location: '斗南/呈贡', days };
}

module.exports = { fetchWeather, URL };
```

- [ ] **Step 2: 创建测试 `weather.test.js`**（实测调用 Open-Meteo，需联网）

文件 `dounan-flower/scraper/weather.test.js`：

```js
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
```

- [ ] **Step 3: 运行测试**

Run from `C:\Users\Administrator\claude-doki\dounan-flower`: `node scraper/weather.test.js`
Expected: `PASS: fetchWeather 返回 31 天 ...`、`全部测试通过！`

- [ ] **Step 4: 提交**

From `C:\Users\Administrator\claude-doki`:
```
git add dounan-flower/scraper/weather.js dounan-flower/scraper/weather.test.js
git commit -m "feat: add Open-Meteo weather fetcher for Dounan area"
```

---

### Task 4: `signal.js` 合成囤花信号（纯函数核心）

**Files:**
- Create: `dounan-flower/scraper/signal.js`
- Create: `dounan-flower/scraper/signal.test.js`

- [ ] **Step 1: 创建 `signal.js`**

文件 `dounan-flower/scraper/signal.js`：

```js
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
    if (priceContext.transactionHint === 'strong') factors.push('月度成交率高(需求旺)');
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
```

- [ ] **Step 2: 创建测试 `signal.test.js`**

文件 `dounan-flower/scraper/signal.test.js`：

```js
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
  // 1霜冻(2)+1大雨(1.5) = 3.5? 用精确：weatherRisk=3 用 6个寡照(6*0.5=3)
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
```

- [ ] **Step 3: 运行测试**

Run from `C:\Users\Administrator\claude-doki\dounan-flower`: `node scraper/signal.test.js`
Expected: PASS A–G + `全部测试通过！`

- [ ] **Step 4: 提交**

From `C:\Users\Administrator\claude-doki`:
```
git add dounan-flower/scraper/signal.js dounan-flower/scraper/signal.test.js
git commit -m "feat: add stockpile signal pure function combining weather/price/holidays"
```

---

### Task 5: `server.js` 新增 `GET /api/weather`（缓存3小时）

**Files:**
- Modify: `dounan-flower/web/server.js`

- [ ] **Step 1: 在 `server.js` 顶部 require 区追加依赖**

打开 `dounan-flower/web/server.js`。找到顶部：

```js
const express = require('express');
const path = require('path');
const db = require('../scraper/db');
```

替换为：

```js
const express = require('express');
const path = require('path');
const db = require('../scraper/db');
const { fetchWeather } = require('../scraper/weather');
const { getPriceContext } = require('../scraper/price_context');
const { getHolidayContext } = require('../scraper/holidays');
const { computeSignal } = require('../scraper/signal');
```

- [ ] **Step 2: 在 `/api/stats` 路由之后、`app.get('/')` 之前插入天气路由**

找到 `app.get('/', (req, res) => {`（首页路由）。在它**之前**插入：

```js
// API: 天气 + 囤花信号（内存缓存 3 小时）
let weatherCache = null;
const WEATHER_TTL = 3 * 60 * 60 * 1000;

app.get('/api/weather', async (req, res) => {
  try {
    const now = Date.now();
    if (weatherCache && (now - weatherCache.fetchedAt) < WEATHER_TTL) {
      return res.json(weatherCache.data);
    }
    await db.getDb();
    const weather = await fetchWeather();
    const priceContext = getPriceContext();
    const holiday = getHolidayContext();
    const signal = computeSignal(weather.days, priceContext, holiday);
    const data = {
      location: weather.location, days: weather.days,
      signal, priceContext, holiday, fetchedAt: now
    };
    weatherCache = { data, fetchedAt: now };
    res.json(data);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});
```

- [ ] **Step 3: 启动服务器并验证**

先杀掉占用 3456 的旧进程（PowerShell）：
```
$p = Get-NetTCPConnection -LocalPort 3456 -ErrorAction SilentlyContinue | Select-Object -ExpandProperty OwningProcess -Unique; if ($p) { Stop-Process -Id $p -Force }
```
启动（后台）：`node web/server.js`（工作目录 `dounan-flower`）

验证：`curl http://localhost:3456/api/weather`
Expected: JSON 含 `signal.level`(buy/watch/wait)、`signal.factors`(数组)、`days`(约31条)、`holiday.demandBoost`。
再确认现有接口未受影响：`curl http://localhost:3456/api/stats` 返回正常 JSON。

- [ ] **Step 4: 提交**

From `C:\Users\Administrator\claude-doki`:
```
git add dounan-flower/web/server.js
git commit -m "feat: add GET /api/weather endpoint with 3h cache"
```

---

### Task 6: 前端置顶面板（信号横幅 + 天气图）

**Files:**
- Modify: `dounan-flower/web/index.html`

- [ ] **Step 1: 在 `<style>` 末尾（`</style>` 之前）追加面板样式**

在 `dounan-flower/web/index.html` 的 `#stats-info { ... }` 这行之后、`</style>` 之前插入：

```css
.weather-panel { background: #fff; padding: 16px 30px; box-shadow: 0 2px 4px rgba(0,0,0,0.06); }
.signal-banner { border-radius: 10px; padding: 14px 18px; color: #fff; display: flex; flex-wrap: wrap; align-items: center; gap: 12px; background: #95a5a6; }
.signal-banner .sig-label { font-size: 22px; font-weight: 700; white-space: nowrap; }
.signal-banner .sig-summary { font-size: 14px; opacity: 0.95; flex: 1; min-width: 200px; }
.signal-banner .sig-factors { display: flex; flex-wrap: wrap; gap: 6px; width: 100%; }
.signal-banner .chip { background: rgba(255,255,255,0.22); border-radius: 12px; padding: 3px 10px; font-size: 12px; }
.weather-chart { width: 100%; height: 220px; margin-top: 12px; }
.weather-foot { font-size: 11px; color: #999; margin-top: 8px; }
```

- [ ] **Step 2: 在 `.header` 之后、`.controls` 之前插入面板 HTML**

找到：
```html
<div class="header">
  <h1>斗南花市 KIFA 鲜切花价格指数</h1>
  <p>昆明国际花卉拍卖交易中心 每日价格指数 | 2015.02 - 至今</p>
</div>
```
在它**之后**插入：

```html
<div class="weather-panel">
  <div id="signalBanner" class="signal-banner">天气与囤花信号加载中…</div>
  <div id="weatherChart" class="weather-chart"></div>
  <div class="weather-foot">数据来源 Open-Meteo · 斗南/呈贡 · 节日需求含中越俄韩日及全球市场 · 鲜花保鲜约7–14天 · 仅供参考，不构成投资建议</div>
</div>
```

- [ ] **Step 3: 在 JS 顶部变量区追加 `weatherChartInst`**

找到：
```js
let yearChartInstances = [];
```
在其后追加：
```js
let weatherChartInst = null;
```

- [ ] **Step 4: 在 `resizeAll()` 中追加天气图 resize**

找到：
```js
function resizeAll() {
  yearChartInstances.forEach(inst => inst.resize());
  let overviewInst = echarts.getInstanceByDom($('#chartOverview'));
  if (overviewInst) overviewInst.resize();
}
```
替换为：
```js
function resizeAll() {
  yearChartInstances.forEach(inst => inst.resize());
  let overviewInst = echarts.getInstanceByDom($('#chartOverview'));
  if (overviewInst) overviewInst.resize();
  if (weatherChartInst) weatherChartInst.resize();
}
```

- [ ] **Step 5: 在 `loadData()` 中调用 `loadWeather()`**

找到 `loadData` 函数体中：
```js
  loadOverviewData();
  await updateForMonth();
}
```
替换为：
```js
  loadWeather();
  loadOverviewData();
  await updateForMonth();
}
```

- [ ] **Step 6: 在 `loadData` 函数之后追加天气渲染函数**

在 `async function loadData() { ... }` 的右括号之后插入：

```js
async function loadWeather() {
  const banner = $('#signalBanner');
  try {
    const res = await fetch('/api/weather');
    if (!res.ok) throw new Error('weather api');
    const w = await res.json();
    renderSignalBanner(w.signal);
    renderWeatherChart(w.days);
  } catch (e) {
    banner.className = 'signal-banner';
    banner.style.background = '#95a5a6';
    banner.textContent = '天气数据暂不可用';
  }
}

function renderSignalBanner(sig) {
  const banner = $('#signalBanner');
  banner.className = 'signal-banner';
  banner.style.background = sig.color;
  const icon = { buy: '🔴', watch: '🟡', wait: '🟢' }[sig.level] || '';
  const chips = (sig.factors || []).map(f => '<span class="chip">' + f + '</span>').join('');
  banner.innerHTML =
    '<span class="sig-label">' + icon + ' ' + sig.label + '</span>' +
    '<span class="sig-summary">' + sig.summary + '</span>' +
    '<span class="sig-factors">' + chips + '</span>';
}

function renderWeatherChart(days) {
  const el = $('#weatherChart');
  const inst = echarts.init(el);
  const dates = days.map(d => d.date.substring(5));
  const tmax = days.map(d => d.tmax);
  const tmin = days.map(d => d.tmin);
  const precip = days.map(d => d.precip);
  const todayIdx = days.findIndex(d => !d.isPast);
  const markX = todayIdx >= 0 ? dates[todayIdx] : null;
  inst.setOption({
    tooltip: { trigger: 'axis' },
    legend: { data: ['最高温', '最低温', '降水'], top: 0 },
    grid: { left: 45, right: 45, top: 30, bottom: 30 },
    xAxis: { type: 'category', data: dates, axisLabel: { fontSize: 10 } },
    yAxis: [
      { type: 'value', name: '℃', position: 'left' },
      { type: 'value', name: 'mm', position: 'right' }
    ],
    series: [
      { name: '最高温', type: 'line', smooth: true, data: tmax, lineStyle: { color: '#e74c3c' }, itemStyle: { color: '#e74c3c' },
        markLine: markX ? { silent: true, symbol: 'none', lineStyle: { color: '#888', type: 'dashed' },
          data: [{ xAxis: markX, label: { formatter: '今天' } }] } : undefined },
      { name: '最低温', type: 'line', smooth: true, data: tmin, lineStyle: { color: '#3498db' }, itemStyle: { color: '#3498db' },
        areaStyle: { color: 'rgba(52,152,219,0.08)' } },
      { name: '降水', type: 'bar', yAxisIndex: 1, data: precip, itemStyle: { color: 'rgba(46,204,113,0.6)' } }
    ]
  });
  weatherChartInst = inst;
}
```

- [ ] **Step 7: 启动服务器并在浏览器验证**

确保服务器运行（Task 5 已启动；如已停止，从 `dounan-flower` 跑 `node web/server.js`）。
浏览器打开 `http://localhost:3456`，确认：
- 顶部红色标题下方出现**信号横幅**（三色 + 建议标签 + 一句话 + 因子 chips）
- 横幅下方出现**天气折线/柱状图**，有"今天"虚线分隔过去/未来15天
- 下方价格图表照常显示

- [ ] **Step 8: 提交**

From `C:\Users\Administrator\claude-doki`:
```
git add dounan-flower/web/index.html
git commit -m "feat: add top weather + stockpile signal panel to dashboard"
```
