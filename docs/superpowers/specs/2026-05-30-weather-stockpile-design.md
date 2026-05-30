# 花农天气 + 囤花时机面板

**日期**: 2026-05-30
**状态**: 已批准

## 目标

在网站顶部增加一个面板，展示斗南/呈贡核心产区近15天与未来15天的天气，并结合 KIFA 价格指数走势、多国节日需求日历、价格波动率，给出"当前是否适合囤花"的透明信号，辅助囤货时机决策。

## 背景

- KIFA/斗南交易的鲜切花核心产区集中在昆明东南的呈贡、晋宁、宜良及玉溪通海一带，斗南本身位于呈贡区产区中心
- 影响囤货时机的核心是"未来价格是否会涨"，驱动因素包括：
  - **天气** → 影响产量与品质 → 影响供给
  - **节日需求**（国内 + 出口市场）→ 需求集中释放 → 价格上涨。云南是面向东南亚/俄/日/韩的鲜花出口枢纽，出口市场节日会从斗南抽货抬价
  - **价格自身的位置、趋势、波动率**
- 现有数据库 `daily_index` 已有 2015–2026 价格指数，`monthly_summary` 有月度成交率/供货量

## 地点与数据源

- **地点**：斗南/呈贡，坐标 `latitude=24.86, longitude=102.77`
- **天气数据源**：Open-Meteo（免费、无需 API Key）
  - 单次调用 forecast 接口：`past_days=15` + `forecast_days=16`（今天+未来15天），共 31 天
  - 已验证可用：返回 31 天数据
  - **请求 URL 模板**：
    ```
    https://api.open-meteo.com/v1/forecast?latitude=24.86&longitude=102.77&daily=temperature_2m_max,temperature_2m_min,precipitation_sum,sunshine_duration,weather_code&past_days=15&forecast_days=16&timezone=Asia%2FShanghai
    ```
- **采集变量**：`temperature_2m_max`/`temperature_2m_min`(℃)、`precipitation_sum`(mm)、`sunshine_duration`(秒)、`weather_code`(WMO)

## 架构（5 个小模块，职责单一）

| 文件 | 职责 | 依赖 |
|------|------|------|
| `dounan-flower/scraper/weather.js` | `fetchWeather()` — 调 Open-Meteo，返回标准化日数组 | 网络 |
| `dounan-flower/scraper/holidays.js` | `getHolidayContext(today)` — 内置多国节日日历，算未来窗口内需求拉动 | 无（纯逻辑+内置数据） |
| `dounan-flower/scraper/price_context.js` | `getPriceContext()` — 查 db，算价位/趋势/波动率/供给方向 | db |
| `dounan-flower/scraper/signal.js` | `computeSignal(weatherDays, priceContext, holidayContext)` — 纯函数，输出囤花建议 | 无（纯函数） |
| `dounan-flower/web/server.js` | 新增 `GET /api/weather`，3小时内存缓存，编排上述模块 | 上述四者 |

### `weather.js` — `fetchWeather()`

返回：
```js
{
  location: '斗南/呈贡',
  days: [
    { date: '2026-05-15', tmax: 25.3, tmin: 14.2, precip: 2.5, sunHours: 12.3, code: 61, isPast: true },
    ...
  ]
}
```
- `isPast`: 日期 < 今天为 `true`（今天及之后为 `false`，用于"今天"分隔线）
- `sunHours`: `sunshine_duration / 3600`，保留1位
- 网络失败抛异常（由调用方 catch）

### `holidays.js` — 多国节日日历 + `getHolidayContext()`

**锁定市场**：中国(domestic)、越南(vietnam)、俄罗斯(russia)、韩国(korea)、日本(japan)、全球西方节(global)。

**节日数据结构**（内置数组，清晰可编辑；含 2026–2027 解析后的公历日期）：
```js
{ name: '俄罗斯妇女节', market: 'russia', flower: 'rose',
  magnitude: 3,            // 3=重大 2=中等 1=轻微
  dates: { 2026: '2026-03-08', 2027: '2027-03-08' } }
```
固定公历直接给；母亲节/父母节等"第N个周X"与春节/七夕/盂兰盆等农历类，按年硬编码公历日期（2026–2027）。

**内置日历（量级 ★=magnitude）**：

国内 domestic：
- 春节(混合 ★★★)、情人节 2/14(玫瑰 ★★★)、妇女节 3/8(玫瑰/康乃馨 ★★)、清明(祭祀菊/百合 ★★★)、劳动节 5/1(★)、母亲节 5月第2周日(康乃馨 ★★★)、520(玫瑰 ★★★)、毕业季 6月下(混合 ★★)、七夕(玫瑰 ★★★)、教师节 9/10(康乃馨 ★★)、国庆 10/1(★★)、圣诞 12/25(玫瑰 ★★)

越南 vietnam：
- 妇女节 10/20(★★★)、教师节 11/20(★★★)、国际妇女节 3/8(★★)

俄罗斯 russia：
- 妇女节 3/8(玫瑰/郁金香 ★★★，全年第一大花日)、知识节 9/1(剑兰，学生送师 ★★)、胜利日 5/9(红色康乃馨 ★)、情人节 2/14(玫瑰 ★)

韩国 korea：
- 父母节 5/8(康乃馨 ★★★)、教师节 5/15(康乃馨 ★★)、毕业入学季 2月底–3月初(花束 ★★)、成年日 5月第3周一(玫瑰 ★)

日本 japan：
- 母亲节 5月第2周日(康乃馨 ★★★)、盂兰盆节 8/13–16(祭祀菊 ★★)、敬老节 9月第3周一(★)、春/秋彼岸 ~3/20、~9/23(扫墓菊 ★)

全球 global：
- 情人节 2/14(玫瑰 ★★★)、母亲节 5月第2周日(康乃馨 ★★★)、圣诞 12/25(★★)
- （与国内/各国同日条目分别保留，叠加时自然累加，体现"多国超级窗口"）

**`getHolidayContext(today)`**（`today` 默认当天，可注入便于测试）：
- 取未来 `WINDOW=20` 天内的所有节日条目
- 每条算 `daysUntil` 与**需求拉动** `pull = magnitude * proximityWeight`：
  - `daysUntil ∈ [4,14]` → 1.0（最佳囤货提前量）
  - `daysUntil ∈ [1,3]` → 0.4（多半已priced in/偏晚）
  - `daysUntil ∈ [15,20]` → 0.6（偏早，值得观察）
  - 其他 → 0
- 返回：
  ```js
  {
    upcoming: [ { name, market, flower, magnitude, daysUntil, pull }, ... ], // 按 daysUntil 升序
    demandBoost: 5.4,                 // 上述 pull 之和（多国叠加自然累加）
    demandLevel: 'high'|'medium'|'low' // >=4 high / >=2 medium / <2 low
  }
  ```

### `price_context.js` — `getPriceContext()`

查询 `daily_index`(source='kifa') 与 `monthly_summary`，返回：
```js
{
  latest: 94.04, latestDate: '2026-05-29',
  seasonalAvg: 142.5,            // 同一日历月跨年份 price_index 均值
  recentAvg7: 98.6,              // 近7个有数据日均值
  trend: 'rising'|'falling'|'flat',   // 最新 vs recentAvg7，差>3%为涨/跌
  level: 'low'|'normal'|'high',       // 最新 vs seasonalAvg：<0.9低 / >1.1高 / 其余正常
  volatility: 'low'|'normal'|'high',  // 近14个有数据日 (max-min)/mean：<0.15低 / >0.35高 / 其余正常
  supplyHint: 'rising'|'falling'|null, // 来自最近2条 monthly_summary 的 total_supply 方向，无则 null
  transactionHint: 'strong'|'weak'|null // 最近 monthly_summary 成交率 >90%强 / <70%弱 / 其余及缺失 null
}
```
- 若 `daily_index` 无数据，返回 `null`（信号据此降级）

### `signal.js` — `computeSignal(weatherDays, priceContext, holidayContext)`（纯函数）

**① 天气供给压力**（仅 `isPast===false` 的未来日）：
- `frostDays`=count(tmin<3)，`heavyRainDays`=count(precip>=10)，`lowSunDays`=count(sunHours<4)，`maxConsecRain`=最长连续 precip>=1 天数
- `weatherRisk = frostDays*2 + heavyRainDays*1.5 + lowSunDays*0.5 + (maxConsecRain>=4 ? 2 : 0)`

**② 需求拉动**：`demandBoost = holidayContext.demandBoost`（无则 0）

**③ 供给/需求微调**（priceContext 非空时）：
- `supplyHint==='falling'` → +1；`'rising'` → −1
- `transactionHint==='strong'` → +1；`'weak'` → −1

**④ 上行压力分**：`pressureScore = weatherRisk + demandBoost + 微调`
- `pressureLevel`：`>=6` high / `>=3` medium / `<3` low

**⑤ 综合建议**：
- 🔴 `buy`「适合囤花」：`pressureLevel==='high'` 且 `price.level!=='high'` 且 `price.volatility!=='high'`（priceContext 为 null 时，仅按 pressureLevel high 即给 buy）
- 🟡 `watch`「可适度关注」：`pressureLevel==='medium'`；或 `pressureLevel==='high'` 但价格偏高/正在上涨/波动偏高
- 🟢 `wait`「暂不急于囤花」：其余（主要 `pressureLevel==='low'`）

**返回**：
```js
{
  level: 'buy'|'watch'|'wait',
  label: '适合囤花'|'可适度关注'|'暂不急于囤花',
  color: '#e74c3c'|'#f39c12'|'#27ae60',
  summary: '…一句话…',
  factors: [                          // 透明贡献因子（仅列出生效项）
    '未来15天有 3 个霜冻日',
    '距俄罗斯妇女节 18 天 · 玫瑰',
    '5月康乃馨多国叠加窗口（日本母亲节/韩国父母节临近）',
    '当前价格低于同期均值 12%',
    '近14日价格波动偏大',
    ...
  ]
}
```
- `priceContext===null`：因子注明"价格数据暂缺"，建议仅按天气+节日给出

### `server.js` — `GET /api/weather`

- 内存缓存 `{ data, fetchedAt }`，TTL 3 小时
- 命中缓存直接返回；否则 `fetchWeather()` + `getPriceContext()` + `getHolidayContext()` → `computeSignal()` → 组装：
  ```js
  { location, days, signal, priceContext, holiday: holidayContext, fetchedAt }
  ```
- `fetchWeather()` 失败 → 返回 `500 { error }`（前端降级，不影响其他接口）

## 前端面板（置顶）

位置：红色 `.header` 之下、`.controls` 之上。

1. **信号横幅**：三色背景条，左侧大字建议标签（如"🔴 适合囤花"），右侧一句话 summary，下方一行因子标签（chips，含国别节日）
2. **天气图**（ECharts，高约 220px）：气温最高-最低带状区域 + 降水柱状（次轴 mm），"今天"位置竖直 markLine 分隔过去/未来15天，x 轴日期 MM-DD
3. 底部小字："数据来源 Open-Meteo · 斗南/呈贡 · 节日需求含中越俄韩日及全球市场 · 鲜花保鲜约7–14天 · 仅供参考，不构成投资建议"

加载：页面初始 `fetch('/api/weather')` → 渲染横幅 + 图。失败 → 横幅显示"天气数据暂不可用"，页面其余正常。

## 错误处理

| 情况 | 处理 |
|------|------|
| Open-Meteo 请求失败/超时 | `/api/weather` 返回 500，前端降级提示，价格图表不受影响 |
| 数据库无价格数据 | `getPriceContext()` 返回 null，信号仅按天气+节日计算并注明 |
| `monthly_summary` 无成交率/供货量 | `supplyHint`/`transactionHint` 为 null，微调跳过 |
| 缓存未过期 | 直接返回缓存，不打外部 API |

## 测试

- `signal.js`（纯函数，Node `assert` 覆盖）：
  - 天气压力高 + 价低 + 波动正常 → buy
  - 天气压力高 + 价高 → watch
  - 节日需求高（叠加窗口）单独推高 pressure → buy/watch
  - 压力低 → wait
  - priceContext=null → 仅天气+节日，因子含价格缺失说明
  - 边界：pressureScore 恰好 3 与 6 的分级
  - 微调：supplyHint/transactionHint 对 pressure 的加减
- `holidays.js`：注入固定 `today`，验证 daysUntil/pull/demandBoost 计算与多国叠加（如 5 月初康乃馨窗口 demandBoost 偏高）、窗口外节日不计入
- `weather.js`：验证返回结构（days 长度、字段、isPast 标记）
- `price_context.js`：针对现有 db 验证 level/trend/volatility 分类

## 不在本次范围内

- 中国+越南+俄罗斯+韩国+日本+全球以外的市场（泰国、中东、欧美细分等）
- 分花材的独立信号（玫瑰/康乃馨/菊花分别建模）
- 天气/节日与历史价格的相关性回测
- 天气数据落库持久化、机器学习预测
- 保鲜窗口作为打分项（仅作底部提示）
