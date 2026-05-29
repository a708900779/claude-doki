# 启动自动同步 KIFA 每日价格指数

**日期**: 2026-05-29  
**状态**: 已批准

## 目标

服务器启动时，自动检测并补充 KIFA 每日价格指数数据库中缺失的最近数据，无需人工干预。

## 背景

- KIFA (`kifa.net.cn`) 有 SafeLine WAF，直接 fetch 或 puppeteer-stealth 均不可靠
- 现有 `scrape_kifa_history.js` 通过连接已认证的 Chrome（端口 9222）调用 JSON API，方式可靠
- DB 中已有 2015–2026 共 3949 条每日记录，需补充从最新日期到当前月的缺口

## 方案：复用 Chrome 9222 会话（方案 B）

不依赖无头浏览器自动绕 WAF，而是要求用户提前在 Chrome 中通过 WAF 验证，服务器复用该会话。

## 架构

### 新文件：`scraper/auto_sync.js`

单一导出函数 `run()`，完整逻辑：

1. **计算缺失月份**：查询 `daily_index` 表中最新日期，生成从该月到当前月的月份列表（格式 `YYYYMM`）
2. **连接 Chrome**：`puppeteer.connect({ browserURL: 'http://127.0.0.1:9222' })`，失败则打印提示并 return
3. **检查 WAF**：找已打开的 `kifa.net.cn` 页面，或新建页面访问首页；检测页面内容是否含"安全检测"/"雷池"，是则打印提示并 return
4. **逐月抓取**：对每个缺失月份调用 `kIFAPriceIndex.do?method=getInfo&timeSetString=YYYYMM&tag=1`，解析 JSON，调用 `db.insertDailyIndex()` 写入
5. **完成**：调用 `db.saveDb()`，打印汇总日志

### 修改文件：`web/server.js`

在 `app.listen` 回调末尾追加：

```js
require('../scraper/auto_sync').run()
  .catch(e => console.log('[AutoSync] 跳过:', e.message));
```

## 日志前缀

所有输出使用 `[AutoSync]` 前缀，便于与服务器其他日志区分：

```
[AutoSync] 检测缺失月份: 202505, 202506 (2个月)
[AutoSync] 连接 Chrome 9222...
[AutoSync] WAF 验证通过
[AutoSync] 202505 → 22 条记录
[AutoSync] 202506 → 3 条记录（当月进行中）
[AutoSync] 完成，共写入 25 条
```

失败示例：
```
[AutoSync] 跳过: 无法连接 Chrome，请启动 Chrome 并访问 kifa.net.cn
[AutoSync] 跳过: WAF 未通过，请在 Chrome 中完成验证
[AutoSync] 数据已是最新，无需同步
```

## 边界处理

| 情况 | 处理 |
|------|------|
| Chrome 未运行 | 打印提示，return（不抛异常） |
| WAF 未通过 | 打印提示，return |
| DB 已是当月最新 | 打印"无需同步"，return |
| 某月 JSON 为空（未来月） | 跳过该月 |
| 重复写入 | DB UNIQUE 约束自动忽略（`insertDailyIndex` 已处理） |
| 网络超时 | catch 后打印错误，continue 下一月 |

## 不在本次范围内

- chinahhxh.com 月度报告的自动同步
- 定时任务调整（scheduler.js 保持不变）
- 前端界面变更
