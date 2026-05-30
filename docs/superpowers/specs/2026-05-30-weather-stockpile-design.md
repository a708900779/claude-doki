# 花农天气 + 囤花时机面板

**日期**: 2026-05-30
**状态**: 已批准

## 目标

在网站顶部增加一个面板，展示斗南/呈贡核心产区近15天与未来15天的天气，并结合 KIFA 价格指数走势，给出"当前是否适合囤花"的透明信号，辅助囤货时机决策。

## 背景

- KIFA/斗南交易的鲜切花核心产区集中在昆明东南的呈贡、晋宁、宜良及玉溪通海一带，斗南本身位于呈贡区产区中心
- 天气（霜冻、连续阴雨、寡照）直接影响产量与品质 → 影响供给 → 影响价格
- 现有数据库 `daily_index` 已有 2015–2026 价格指数，可提供价格情境

## 地点与数据源

- **地点**：斗南/呈贡，坐标 `latitude=24.86, longitude=102.77`
- **数据源**：Open-Meteo（免费、无需 API Key）
  - 单次调用 forecast 接口：`past_days=15` + `forecast_days=16`（今天+未来15天），共 31 天
  - 已验证可用：返回 `2026-05-15 ~ 2026-06-14` 共 31 天数据
- **请求 URL 模板**：
  ```
  https://api.open-meteo.com/v1/forecast?latitude=24.86&longitude=102.77&daily=temperature_2m_max,temperature_2m_min,precipitation_sum,sunshine_duration,weather_code&past_days=15&forecast_days=16&timezone=Asia%2FShanghai
  ```
- **采集变量**：
  - `temperature_2m_max` / `temperature_2m_min`（℃）
  - `precipitation_sum`（mm）
  - `sunshine_duration`（秒，前端/逻辑换算为小时）
  - `weather_code`（WMO 天气代码，用于图标）

## 架构（4 个小模块，职责单一）

| 文件 | 职责 | 依赖 |
|------|------|------|
| `dounan-flower/scraper/weather.js` | `fetchWeather()` — 调 Open-Meteo，返回标准化日数组 | 网络（fetch） |
| `dounan-flower/scraper/price_context.js` | `getPriceContext()` — 查 `daily_index`，算价格情境 | db |
| `dounan-flower/scraper/signal.js` | `computeSignal(weatherDays, priceContext)` — 纯函数，输出囤花建议 | 无（纯函数） |
| `dounan-flower/web/server.js` | 新增 `GET /api/weather`，3小时内存缓存，编排上述模块 | 上述三者 |

### `weather.js` — `fetchWeather()`

异步函数，返回：
```js
{
  location: '斗南/呈贡',
  days: [
    { date: '2026-05-15', tmax: 25.3, tmin: 14.2, precip: 2.5, sunHours: 12.3, code: 61, isPast: true },
    ...
  ]
}
```
- `isPast`: 日期 < 今天为 `true`，否则 `false`（今天算未来侧，用于"今天"分隔线）
- `sunHours`: `sunshine_duration / 3600`，保留1位小数
- 网络失败抛异常（由调用方 catch）

### `price_context.js` — `getPriceContext()`

查询现有 `daily_index`（source='kifa'），返回：
```js
{
  latest: 94.04,            // 最新价格指数(A)
  latestDate: '2026-05-29',
  seasonalAvg: 142.5,       // 历史同期均值（同一日历月跨年份的 price_index 平均）
  recentAvg7: 98.6,         // 近7个有数据日的均值
  trend: 'rising' | 'falling' | 'flat',  // 最新 vs 近7天均值，差异>3%为涨/跌
  level: 'low' | 'normal' | 'high'        // 最新 vs seasonalAvg：<0.9低 / >1.1高 / 其余正常
}
```
- 若数据库无数据，返回 `null`（信号逻辑据此降级）

### `signal.js` — `computeSignal(weatherDays, priceContext)`（纯函数）

**第一步：未来15天供给压力分**（只看 `isPast===false` 的日子）
- `frostDays` = count(tmin < 3)
- `heavyRainDays` = count(precip >= 10)
- `lowSunDays` = count(sunHours < 4)
- `maxConsecutiveRainDays` = 最长连续 precip >= 1 的天数
- `supplyRisk = frostDays*2 + heavyRainDays*1.5 + lowSunDays*0.5 + (maxConsecutiveRainDays >= 4 ? 2 : 0)`
- 分级：`high`(>=6) / `medium`(>=3) / `low`(<3)

**第二步：综合建议**（结合 priceContext）
- 🔴 `适合囤花`（level='buy'）：`supplyRisk === 'high'` 且 价格 `level !== 'high'`（低或正常）
- 🟡 `可适度关注`（level='watch'）：`supplyRisk === 'medium'`，或（`supplyRisk === 'high'` 但价格偏高或正在上涨）
- 🟢 `暂不急于囤花`（level='wait'）：其余（主要是 `supplyRisk === 'low'`）
- 若 `priceContext === null`：仅按供给压力分给信号，因子里注明"价格数据暂缺"

**返回**：
```js
{
  level: 'buy' | 'watch' | 'wait',
  label: '适合囤花' | '可适度关注' | '暂不急于囤花',
  color: '#e74c3c' | '#f39c12' | '#27ae60',
  summary: '未来天气将压制供给，当前价格偏低，是较好的囤花窗口',  // 一句话
  factors: [                          // 透明贡献因子
    '未来15天有 3 个霜冻日',
    '当前价格低于同期均值 12%',
    ...
  ]
}
```

### `server.js` — `GET /api/weather`

- 内存缓存：`{ data, fetchedAt }`，TTL 3 小时（`3*60*60*1000` ms）
- 命中缓存直接返回；否则 `fetchWeather()` + `getPriceContext()` → `computeSignal()` → 组装：
  ```js
  { location, days, signal, priceContext, fetchedAt }
  ```
- `fetchWeather()` 失败 → 返回 `500 { error }`（前端据此显示降级提示，不影响其他接口）

## 前端面板（置顶）

位置：红色 `.header` 之下、`.controls`（月份选择栏）之上。

结构：
1. **信号横幅**：三色背景条，左侧大字建议标签（如"🔴 适合囤花"），右侧一句话 summary，下方一行因子标签（chips）
2. **天气图**（ECharts，高约 220px）：
   - 气温：最高-最低为带状区域（区间面积），两条线
   - 降水：柱状（次坐标轴，mm）
   - 在"今天"位置画一条竖直 markLine 分隔过去/未来15天
   - x 轴为日期（MM-DD）
3. 底部小字："数据来源 Open-Meteo · 斗南/呈贡 · 仅供参考，不构成投资建议"

加载：页面初始 `fetch('/api/weather')` → 渲染横幅 + 图。失败 → 横幅显示"天气数据暂不可用"，页面其余部分正常。

## 错误处理

| 情况 | 处理 |
|------|------|
| Open-Meteo 请求失败/超时 | `/api/weather` 返回 500，前端显示降级提示，下方价格图表不受影响 |
| 数据库无价格数据 | `getPriceContext()` 返回 null，信号仅按天气计算并注明 |
| 缓存未过期 | 直接返回缓存，不打外部 API |

## 测试

- `signal.js`：纯函数，用 Node `assert` 覆盖多组合：
  - 高供给压力 + 低价 → buy
  - 高供给压力 + 高价 → watch
  - 低供给压力 → wait
  - priceContext=null → 仅天气信号、因子含价格缺失说明
  - 边界：supplyRisk 恰好 3 和 6 的分级
- `weather.js`：轻量测试，mock 或实际调用验证返回结构（`days` 长度、字段、isPast 标记正确）
- `price_context.js`：针对现有 db 验证字段计算（level/trend 分类正确）

## 不在本次范围内

- 多地点对比
- 天气数据落库持久化（实时拉取 + 内存缓存即可）
- 历史天气与历史价格的相关性回测
- 机器学习预测
