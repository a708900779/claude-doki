const puppeteer = require('puppeteer-extra');
const StealthPlugin = require('puppeteer-extra-plugin-stealth');
const db = require('./db');

puppeteer.use(StealthPlugin());

const KIFA_BASE = 'https://www.kifa.net.cn';

async function delay(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

async function launchBrowser() {
  return puppeteer.launch({
    headless: 'new',
    args: [
      '--no-sandbox',
      '--disable-setuid-sandbox',
      '--disable-blink-features=AutomationControlled',
      '--disable-dev-shm-usage',
      '--disable-web-security',
      '--disable-features=IsolateOrigins,site-per-process'
    ]
  });
}

async function scrapeKifaDaily() {
  console.log('=== KIFA Daily Scraper (stealth) ===');
  const browser = await launchBrowser();
  const page = await browser.newPage();

  try {
    await page.setUserAgent(
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'
    );
    await page.setExtraHTTPHeaders({ 'Accept-Language': 'zh-CN,zh;q=0.9,en;q=0.8' });
    await page.setViewport({ width: 1920, height: 1080 });

    console.log('Navigating to kifa.net.cn...');
    await page.goto(KIFA_BASE, { waitUntil: 'domcontentloaded', timeout: 60000 });

    // Wait for WAF challenge to resolve (SafeLine WAF takes 3-8 seconds typically)
    console.log('Waiting for WAF challenge...');
    await delay(10000);

    const title = await page.title();
    const bodyText = await page.evaluate(() => document.body.innerText.substring(0, 500));
    console.log('Title:', title);
    console.log('Body:', bodyText.substring(0, 200));

    // Check if we're past the WAF
    if (bodyText.includes('安全检测') || bodyText.includes('雷池')) {
      console.log('WAF still blocking - trying longer wait...');
      await delay(15000);
      const body2 = await page.evaluate(() => document.body.innerText.substring(0, 500));
      if (body2.includes('安全检测') || body2.includes('雷池')) {
        console.log('WAF cannot be bypassed with stealth plugin. Will try alternative sources.');
        await browser.close();
        return false;
      }
    }

    console.log('Successfully bypassed WAF!');

    // Save the page
    const fs = require('fs');
    const content = await page.content();
    fs.writeFileSync(require('path').join(__dirname, '..', 'data', 'kifa_home.html'), content, 'utf8');
    console.log('Homepage saved to data/kifa_home.html');

    // Try to access a historical report
    const reportUrl = KIFA_BASE + '/info.do?method=show&contentId=185109';
    console.log('Trying report:', reportUrl);
    await page.goto(reportUrl, { waitUntil: 'domcontentloaded', timeout: 30000 });
    await delay(5000);

    const reportText = await page.evaluate(() => document.body.innerText.substring(0, 1000));
    console.log('Report content:', reportText.substring(0, 500));

    fs.writeFileSync(require('path').join(__dirname, '..', 'data', 'kifa_report.html'), await page.content(), 'utf8');

    return true;

  } catch (err) {
    console.error('Error:', err.message);
    return false;
  } finally {
    await browser.close();
  }
}

async function main() {
  const args = process.argv.slice(2);
  const mode = args[0] || 'kifa';

  await db.getDb();

  let success = false;
  if (mode === 'kifa') {
    success = await scrapeKifaDaily();
  }

  if (!success) {
    console.log('\nKIFA direct access blocked. Alternative strategies:');
    console.log('1. Use chinahhxh.com monthly reports (already scraped)');
    console.log('2. Try Tencent News daily reports (呈贡发布)');
    console.log('3. Try 花易宝 huaeb.com API');
    console.log('4. Consider purchasing data from 昆明国际数据交易所');
  }

  db.exportJson();
  db.closeDb();
}

main().catch(err => { console.error(err); process.exit(1); });
