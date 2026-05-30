const puppeteer = require('puppeteer');
const db = require('./db');

const KIFA_BASE = 'https://www.kifa.net.cn';
const CHROME_URL = 'http://127.0.0.1:9222';
const DELAY_MS = 400;

/**
 * 计算需要补充的月份列表。
 * latestDateStr: DB 中最新日期字符串，如 '2026-05-22'，或 null（DB 为空）。
 * 返回格式如 ['202504', '202505', '202506']。
 * 包含 latestDateStr 所在月（可能当月数据不完整）直到当前月。
 */
function getMissingMonths(latestDateStr) {
  const now = new Date();
  const endY = now.getFullYear();
  const endM = now.getMonth() + 1;

  let y, m;
  if (latestDateStr) {
    y = parseInt(latestDateStr.substring(0, 4), 10);
    m = parseInt(latestDateStr.substring(5, 7), 10);
  } else {
    y = 2015;
    m = 2;
  }

  const months = [];
  while (y < endY || (y === endY && m <= endM)) {
    months.push(String(y).padStart(4, '0') + String(m).padStart(2, '0'));
    m++;
    if (m > 12) { m = 1; y++; }
  }
  return months;
}

async function run() {
  const log = msg => console.log('[AutoSync] ' + msg);

  await db.getDb();

  const latest = db.queryOne("SELECT MAX(date) as d FROM daily_index WHERE source='kifa'");
  const latestDate = latest && latest.d ? latest.d : null;
  const months = getMissingMonths(latestDate);

  if (months.length === 0) {
    log('数据已是最新，无需同步');
    return;
  }

  const MAX_MONTHS = 12;
  if (months.length > MAX_MONTHS) {
    log('缺失月份过多（' + months.length + ' 个），仅同步最近 ' + MAX_MONTHS + ' 个月。历史数据请运行 node scraper/scrape_kifa_history.js');
    months.splice(0, months.length - MAX_MONTHS);
  }

  log('检测缺失月份: ' + months.slice(0, 3).join(', ') +
      (months.length > 3 ? ' ... 共 ' + months.length + ' 个月' : ' (' + months.length + ' 个月)'));

  // 连接 Chrome
  log('连接 Chrome 9222...');
  let browser;
  try {
    browser = await puppeteer.connect({ browserURL: CHROME_URL, defaultViewport: null });
  } catch (e) {
    log('跳过: 无法连接 Chrome，请以 --remote-debugging-port=9222 启动 Chrome 并访问 kifa.net.cn');
    return;
  }

  // 找到或新建 kifa 页面
  let page;
  try {
    const pages = await browser.pages();
    page = pages.find(p => p.url().includes('kifa.net.cn'));
    if (!page) {
      page = await browser.newPage();
      await page.goto(KIFA_BASE, { waitUntil: 'domcontentloaded', timeout: 30000 });
      await new Promise(r => setTimeout(r, 3000));
    }

    const body = await page.evaluate(() => document.body.innerText);
    if (body.includes('安全检测') || body.includes('雷池')) {
      log('跳过: WAF 未通过，请在 Chrome 中访问 kifa.net.cn 完成验证后重启服务器');
      await browser.disconnect();
      return;
    }
  } catch (e) {
    log('跳过: ' + e.message);
    try { await browser.disconnect(); } catch {}
    return;
  }

  log('WAF 验证通过，开始同步...');

  let total = 0;
  for (const ym of months) {
    // KIFA API timeSetString is 1 month behind actual data dates:
    // query 202604 → returns May 2026 data (20260501~20260529)
    const y = parseInt(ym.substring(0, 4), 10);
    const m = parseInt(ym.substring(4, 6), 10);
    const apiM = m === 1 ? 12 : m - 1;
    const apiY = m === 1 ? y - 1 : y;
    const apiYm = String(apiY).padStart(4, '0') + String(apiM).padStart(2, '0');
    const url = KIFA_BASE + '/kIFAPriceIndex.do?method=getInfo&timeSetString=' + apiYm + '&tag=1';
    try {
      await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 10000 });
      await new Promise(r => setTimeout(r, DELAY_MS));

      const text = await page.evaluate(() => document.body.innerText);

      if (text.includes('安全检测') || text.includes('雷池')) {
        log('WAF 重新触发，停止同步');
        break;
      }

      const data = JSON.parse(text);
      if (!data[0] || !data[0].childs || data[0].childs.length === 0) {
        log(ym + ': 无数据（可能是未来月份），跳过');
        continue;
      }

      let count = 0;
      for (const child of data[0].childs) {
        const s = String(child.timeString);
        const date = s.substring(0, 4) + '-' + s.substring(4, 6) + '-' + s.substring(6, 8);
        db.insertDailyIndex({
          date,
          price_index: child.priceIndexA,
          price_index_q: child.priceIndexQ,
          total_supply: null,
          total_volume: null,
          avg_price: null,
          transaction_rate: null,
          source: 'kifa',
          source_url: url
        });
        count++;
      }

      log(ym + ' → ' + count + ' 条记录');
      total += count;
    } catch (e) {
      log(ym + ' 错误: ' + e.message);
    }
  }

  if (total > 0) {
    db.saveDb();
    log('完成，共写入 ' + total + ' 条');
  } else {
    log('无新数据写入');
  }

  try { await browser.disconnect(); } catch {}
}

module.exports = { getMissingMonths, run };
