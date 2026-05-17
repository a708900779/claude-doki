const puppeteer = require('puppeteer');
const fs = require('fs');
const path = require('path');
const db = require('./db');

const DATA_DIR = path.join(__dirname, '..', 'data');
const DELAY_MS = 400; // delay between API calls

function parseDate(ymd) {
  const s = String(ymd);
  return {
    date: s.substring(0, 4) + '-' + s.substring(4, 6) + '-' + s.substring(6, 8),
    year: parseInt(s.substring(0, 4)),
    month: parseInt(s.substring(4, 6)),
    day: parseInt(s.substring(6, 8))
  };
}

async function main() {
  console.log('=== KIFA Historical Price Index Scraper ===');
  console.log('Connecting to Chrome...');

  const browser = await puppeteer.connect({
    browserURL: 'http://127.0.0.1:9222',
    defaultViewport: null
  });

  const pages = await browser.pages();
  let page = pages.find(p => p.url().includes('kifa.net.cn'));
  if (!page) {
    page = await browser.newPage();
    await page.goto('https://www.kifa.net.cn/kIFAPriceIndex.do?method=index', { waitUntil: 'domcontentloaded', timeout: 30000 });
  }

  // Check WAF
  let body = await page.evaluate(() => document.body.innerText);
  if (body.includes('安全检测') || body.includes('雷池')) {
    console.log('ERROR: WAF detected. Please re-verify in Chrome and re-run.');
    await browser.disconnect();
    return;
  }

  console.log('Connected OK. Starting data collection...\n');

  await db.getDb();

  // Track progress
  const progressFile = path.join(DATA_DIR, 'scrape_progress.json');
  let progress = { lastMonth: '201501', totalDays: 0, errors: [] };
  if (fs.existsSync(progressFile)) {
    progress = JSON.parse(fs.readFileSync(progressFile, 'utf8'));
    console.log('Resuming from:', progress.lastMonth);
  }

  const startYM = progress.lastMonth;
  const endYM = '202604'; // up to April 2026 (returns May 2026 data)

  // Generate list of months to scrape
  let [sy, sm] = [parseInt(startYM.substring(0,4)), parseInt(startYM.substring(4,6))];
  let [ey, em] = [parseInt(endYM.substring(0,4)), parseInt(endYM.substring(4,6))];

  const months = [];
  let y = sy, m = sm;
  while (y < ey || (y === ey && m <= em)) {
    months.push(String(y).padStart(4,'0') + String(m).padStart(2,'0'));
    m++;
    if (m > 12) { m = 1; y++; }
  }

  console.log('Total months to scrape:', months.length);
  console.log('Range:', months[0], '→', months[months.length-1]);
  console.log('');

  let totalRecords = 0;
  let startTime = Date.now();

  for (let i = 0; i < months.length; i++) {
    const ym = months[i];
    const url = 'https://www.kifa.net.cn/kIFAPriceIndex.do?method=getInfo&timeSetString=' + ym + '&tag=1';

    try {
      await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 10000 });
      await new Promise(r => setTimeout(r, DELAY_MS));

      body = await page.evaluate(() => document.body.innerText);

      if (body.includes('安全检测') || body.includes('雷池')) {
        console.log('\nWAF re-triggered at month', ym);
        console.log('Please re-verify in Chrome, then press Enter in this terminal...');
        // Save progress
        progress.lastMonth = ym;
        fs.writeFileSync(progressFile, JSON.stringify(progress, null, 2));

        // Wait for user to fix WAF - poll until page works
        let retries = 0;
        while (retries < 300) { // 5 minutes max
          await new Promise(r => setTimeout(r, 1000));
          retries++;
          try {
            await page.goto('https://www.kifa.net.cn/kIFAPriceIndex.do?method=index', { waitUntil: 'domcontentloaded', timeout: 5000 });
            body = await page.evaluate(() => document.body.innerText);
            if (!body.includes('安全检测') && !body.includes('雷池')) {
              console.log('WAF resolved! Continuing...');
              break;
            }
          } catch(e) {}
        }
        // Retry this month
        i--;
        continue;
      }

      const data = JSON.parse(body);

      if (!data[0] || !data[0].childs || data[0].childs.length === 0) {
        // Empty month - might be in the future
        process.stdout.write(ym + '(empty) ');
        continue;
      }

      const monthData = data[0];
      let monthRecords = 0;

      for (const child of monthData.childs) {
        const d = parseDate(child.timeString);

        db.insertDailyIndex({
          date: d.date,
          price_index: child.priceIndexA,
          price_index_q: child.priceIndexQ,
          total_supply: null,
          total_volume: null,
          avg_price: null,
          transaction_rate: null,
          source: 'kifa',
          source_url: url
        });

        monthRecords++;
        totalRecords++;
      }

      // Progress indicator
      const elapsed = ((Date.now() - startTime) / 1000).toFixed(0);
      const rate = (totalRecords / Math.max(1, (Date.now() - startTime) / 60000)).toFixed(0);
      process.stdout.write(
        '\r  [' + (i+1) + '/' + months.length + '] ' +
        ym + ' → ' + monthData.timeSetString +
        ' (' + monthRecords + ' days) | ' +
        totalRecords + ' total | ' + elapsed + 's | ~' + rate + '/min   '
      );

      // Save progress every 12 months
      if (i % 12 === 0) {
        progress.lastMonth = ym;
        progress.totalDays = totalRecords;
        fs.writeFileSync(progressFile, JSON.stringify(progress, null, 2));
        db.saveDb();
        db.exportJson();
      }

    } catch (e) {
      console.log('\n  Error at', ym + ':', e.message);
      progress.errors.push({ month: ym, error: e.message });
      progress.lastMonth = ym;
      fs.writeFileSync(progressFile, JSON.stringify(progress, null, 2));
    }
  }

  console.log('\n\n=== Scraping Complete ===');
  console.log('Total daily records:', totalRecords);

  // Save final data
  db.saveDb();
  db.exportJson();
  console.log('Data saved to data/flower_data.db and data/exports/');

  // Clean up progress file
  try { fs.unlinkSync(progressFile); } catch {}

  await browser.disconnect();
  db.closeDb();
}

main().catch(err => { console.error('Fatal error:', err); process.exit(1); });
