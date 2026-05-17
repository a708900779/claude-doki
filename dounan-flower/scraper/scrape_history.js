const cheerio = require('cheerio');
const fs = require('fs');
const path = require('path');
const db = require('./db');

const CHINAHHXH_BASE = 'https://www.chinahhxh.com/hhxh/magazineNewsDetail.html?id=73&subCategoryId=77&contentId=';
const REQUEST_DELAY = 1500;
const DATA_DIR = path.join(__dirname, '..', 'data');

// Chinese quote characters used in the source data
const LQ = '‘'; // left single quote '
const RQ = '’'; // right single quote '

function delay(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

async function fetchPage(contentId) {
  const url = CHINAHHXH_BASE + contentId;
  try {
    const resp = await fetch(url, {
      headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36' }
    });
    if (!resp.ok) return null;
    const html = await resp.text();
    return html;
  } catch (e) {
    console.error('  Fetch error contentId=' + contentId + ':', e.message);
    return null;
  }
}

function isKifaReport($) {
  const body = $.text();
  return body.includes('KIFA') && (body.includes('供货量') || body.includes('交易均价'));
}

function parseChineseNumber(text) {
  if (!text) return null;
  text = text.replace(/,/g, '').trim();
  const yiMatch = text.match(/([\d.]+)亿/);
  if (yiMatch) return parseFloat(yiMatch[1]) * 100000000;
  const wanMatch = text.match(/([\d.]+)万/);
  if (wanMatch) return parseFloat(wanMatch[1]) * 10000;
  const numMatch = text.match(/([\d.]+)/);
  if (numMatch) return parseFloat(numMatch[1]);
  return null;
}

function parseMonthYear($) {
  const fullText = $.text();
  // Pattern 1: "2026年2月"
  const match1 = fullText.match(/(\d{4})年(\d{1,2})月/);
  if (match1) return { year: parseInt(match1[1]), month: parseInt(match1[2]) };

  // Pattern 2: "8月KIFA" — month only, infer year from publish date
  const match2 = fullText.match(/(\d{1,2})月KIFA/);
  if (match2) {
    const month = parseInt(match2[1]);
    const pubMatch = fullText.match(/发布时间[：:]\s*(\d{4})-/);
    const year = pubMatch ? parseInt(pubMatch[1]) : new Date().getFullYear();
    return { year, month };
  }

  return null;
}

function parseMonthlyReport(html, contentId) {
  const $ = cheerio.load(html);
  const fullText = $('body').text().replace(/\s+/g, ' ').trim();

  const dateInfo = parseMonthYear($);
  if (!dateInfo) return null;

  const result = {
    year: dateInfo.year,
    month: dateInfo.month,
    total_supply: null,
    total_volume: null,
    total_amount: null,
    avg_price: null,
    transaction_rate: null,
    source: 'chinahhxh',
    source_url: CHINAHHXH_BASE + contentId,
    varieties: []
  };

  // Parse monthly totals
  const supplyMatch = fullText.match(/总供货量([\d.]+[万亿]?支)/);
  if (supplyMatch) result.total_supply = parseChineseNumber(supplyMatch[1]);

  const volMatch = fullText.match(/(?:总)?交易[总]?量([\d.]+[万亿]?支)/);
  if (volMatch) result.total_volume = parseChineseNumber(volMatch[1]);

  const amtMatch = fullText.match(/总成交额[达约]?([\d.]+亿)/);
  if (amtMatch) result.total_amount = parseChineseNumber(amtMatch[1] + '元');

  const avgMatch = fullText.match(/交易均价([\d.]+)元\/支/);
  if (avgMatch) result.avg_price = parseFloat(avgMatch[1]);

  const rateMatch = fullText.match(/成交率([\d.]+)%/);
  if (rateMatch) result.transaction_rate = parseFloat(rateMatch[1]);

  // Parse rose sections
  parseRoseSection(fullText, result, '单头玫瑰', '单头玫瑰');
  parseRoseSection(fullText, result, '多头玫瑰', '多头玫瑰');

  return result;
}

function extractVarietyBlocks(sectionText) {
  const blocks = [];
  const blockRegex = new RegExp(
    '品种(?:是|为|排名前\\d+(?:是|为))\\s*([\\s\\S]*?)' +
    '(?=(?:品种(?:是|为|排名)|交易均价排名|供货量排名|$))', 'g');
  let blockMatch;
  while ((blockMatch = blockRegex.exec(sectionText)) !== null) {
    blocks.push(blockMatch[0]);
  }
  if (blocks.length === 0) {
    const altRegex = new RegExp(
      '品种[\\s\\S]*?(?:分别为|均价分别为)[\\s\\S]*?(?:[。；]|$)', 'g');
    let altMatch;
    while ((altMatch = altRegex.exec(sectionText)) !== null) {
      blocks.push(altMatch[0]);
    }
  }
  return blocks;
}

function parseVarietyBlock(blockText) {
  // Extract variety names between Chinese quotes
  const names = [];
  const nameRegex = new RegExp('[' + LQ + '\']([^' + LQ + '\'' + RQ + ']+)[' + RQ + '\']', 'g');
  let nm;
  while ((nm = nameRegex.exec(blockText)) !== null) {
    names.push(nm[1]);
  }

  // Extract prices after "分别为" or "均价分别为"
  const pricePart = blockText.match(/(?:均价)?分别为([\s\S]*?)(?:[。；]|$)/);
  const prices = [];
  if (pricePart) {
    const priceRegex = /([\d.]+)元?\/支/g;
    let pm;
    while ((pm = priceRegex.exec(pricePart[1])) !== null) {
      prices.push(parseFloat(pm[1]));
    }
  }

  // Extract supply volumes
  const supplyPart = blockText.match(/为\s*([\d.]+万支[\s\S]*?)(?:，|。|$)/);
  const supplies = [];
  if (supplyPart) {
    const supplyRegex = /([\d.]+)万支/g;
    let sm;
    while ((sm = supplyRegex.exec(supplyPart[1])) !== null) {
      supplies.push(parseFloat(sm[1]) * 10000);
    }
  }

  return { names, prices, supplies };
}

function parseRoseSection(fullText, result, category, keyword) {
  const startIdx = fullText.indexOf(keyword);
  if (startIdx === -1) return;

  const singleHead = '单头玫瑰';
  const multiHead = '多头玫瑰';
  const stopKws = category === singleHead
    ? [multiHead, '多头', '满天星', '向日葵', '洋桔梗',
       '绣球', '康乃馨', '勿忘我', '蓝星花']
    : ['满天星', '向日葵', '洋桔梗', '绣球',
       '康乃馨', '勿忘我', '蓝星花'];

  let endIdx = fullText.length;
  for (const kw of stopKws) {
    const idx = fullText.indexOf(kw, startIdx + keyword.length);
    if (idx !== -1 && idx < endIdx) endIdx = idx;
  }

  const sectionText = fullText.substring(startIdx, endIdx);
  const blocks = extractVarietyBlocks(sectionText);
  const seen = new Set();

  for (const block of blocks) {
    const { names, prices, supplies } = parseVarietyBlock(block);
    for (let i = 0; i < names.length; i++) {
      const key = category + '|' + names[i];
      if (seen.has(key)) continue;
      seen.add(key);
      result.varieties.push({
        variety_name: names[i],
        category: category,
        supply_volume: i < supplies.length ? supplies[i] : null,
        avg_price: i < prices.length ? prices[i] : null,
        rank_in_category: result.varieties.length + 1
      });
    }
  }
}

function parseDailyReport(html, dateStr, contentId) {
  const $ = cheerio.load(html);
  const fullText = $('body').text().replace(/\s+/g, ' ').trim();

  const result = {
    date: dateStr,
    price_index: null,
    total_supply: null,
    total_volume: null,
    avg_price: null,
    transaction_rate: null,
    source: 'news',
    source_url: ''
  };

  const volMatch = fullText.match(/交易总量约([\d.]+)万枝/);
  if (volMatch) result.total_volume = parseFloat(volMatch[1]) * 10000;

  const rateMatch = fullText.match(/成交率([\d.]+)%/);
  if (rateMatch) result.transaction_rate = parseFloat(rateMatch[1]);

  return result;
}

async function scanContentIds(startId, endId) {
  console.log('Scanning contentIds from ' + startId + ' to ' + endId + '...');
  const kifaIds = [];

  for (let id = startId; id <= endId; id++) {
    process.stdout.write('  Scanning ' + id + '... ');
    const html = await fetchPage(id);
    await delay(REQUEST_DELAY);

    if (!html) {
      console.log('no response');
      continue;
    }

    const $ = cheerio.load(html);
    if (isKifaReport($)) {
      const dateInfo = parseMonthYear($);
      if (dateInfo) {
        console.log('FOUND: ' + dateInfo.year + '-' + dateInfo.month);
        kifaIds.push({ id, year: dateInfo.year, month: dateInfo.month });
      } else {
        console.log('KIFA but no date');
      }
    } else {
      console.log('not KIFA');
    }
  }

  return kifaIds;
}

async function scrapeKifaReport(contentId) {
  console.log('  Fetching contentId=' + contentId + '...');
  const html = await fetchPage(contentId);
  if (!html) return null;

  const report = parseMonthlyReport(html, contentId);
  if (!report) {
    console.log('  Failed to parse');
    return null;
  }

  console.log('  Parsed: ' + report.year + '-' + report.month +
    ', avg_price=' + report.avg_price + ', varieties=' + report.varieties.length);

  await db.getDb();

  db.insertMonthlySummary({
    year: report.year,
    month: report.month,
    total_supply: report.total_supply,
    total_volume: report.total_volume,
    total_amount: report.total_amount,
    avg_price: report.avg_price,
    transaction_rate: report.transaction_rate,
    source: report.source,
    source_url: report.source_url
  });

  for (const v of report.varieties) {
    db.insertVarietyPrice({
      year: report.year,
      month: report.month,
      variety_name: v.variety_name,
      category: v.category,
      supply_volume: v.supply_volume,
      avg_price: v.avg_price,
      max_price: null,
      rank_in_category: v.rank_in_category,
      source: report.source
    });
  }

  return report;
}

async function main() {
  const args = process.argv.slice(2);
  const startId = parseInt(args[0]) || 1370;
  const endId = parseInt(args[1]) || 1630;

  console.log('=== Dounan Flower History Scraper ===');
  console.log('Scan range: contentId ' + startId + ' ~ ' + endId);

  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });

  const kifaIds = await scanContentIds(startId, endId);
  console.log('\nFound ' + kifaIds.length + ' KIFA monthly reports');

  if (kifaIds.length === 0) {
    console.log('No KIFA reports found, try expanding the scan range');
    return;
  }

  console.log('\nScraping report details...');
  for (const item of kifaIds) {
    await scrapeKifaReport(item.id);
    await delay(REQUEST_DELAY);
  }

  db.exportJson();
  console.log('\nDone! Data saved to data/flower_data.db and data/exports/');
  db.closeDb();
}

main().catch(err => { console.error(err); process.exit(1); });
