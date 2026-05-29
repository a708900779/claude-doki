const db = require('./db'); // used by run() added in next task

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

module.exports = { getMissingMonths };
