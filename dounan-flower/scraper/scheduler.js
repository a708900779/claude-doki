const cron = require('node-cron');
const { exec } = require('child_process');
const path = require('path');

const SCRAPER_DIR = path.join(__dirname);

function runJob(script, label) {
  const cmd = `node "${path.join(SCRAPER_DIR, script)}"`;
  console.log(`[${new Date().toISOString()}] 开始 ${label}...`);
  exec(cmd, { cwd: path.join(SCRAPER_DIR, '..') }, (err, stdout, stderr) => {
    if (err) {
      console.error(`[${label}] 错误:`, err.message);
      return;
    }
    if (stdout) console.log(stdout);
    if (stderr) console.error(stderr);
    console.log(`[${new Date().toISOString()}] ${label} 完成`);
  });
}

// Daily scrape at 08:30 AM (KIFA拍卖通常在上午结束)
cron.schedule('30 8 * * *', () => {
  runJob('scrape_daily.js kifa', 'KIFA每日抓取');
  // Scrape chinahhxh.com for potential new monthly report (around 20th-25th each month)
  const today = new Date();
  if (today.getDate() >= 20 && today.getDate() <= 28) {
    runJob('scrape_history.js 1580 1620', '月度报告扫描');
  }
});

console.log('=== 斗南花市定时抓取调度已启动 ===');
console.log('每日 08:30 自动抓取 KIFA 最新数据');
console.log('每月 20-28 日额外扫描 chinahhxh.com 新月度报告');
console.log('按 Ctrl+C 退出');

// Keep process alive
process.stdin.resume();
