const express = require('express');
const path = require('path');
const db = require('../scraper/db');
const { fetchWeather } = require('../scraper/weather');
const { getPriceContext } = require('../scraper/price_context');
const { getHolidayContext } = require('../scraper/holidays');
const { computeSignal } = require('../scraper/signal');

const app = express();
const PORT = process.env.PORT || 3456;

app.use(express.json());
app.use(express.static(path.join(__dirname)));

// API: Get daily price index aggregated by a specific month across all years
// e.g., /api/monthly-index/5 → all years' May daily data
app.get('/api/monthly-index/:month', async (req, res) => {
  try {
    await db.getDb();
    const month = parseInt(req.params.month);
    const monthStr = String(month).padStart(2, '0');
    // Get all daily records for this month, ordered by date
    const data = db.queryAll(
      "SELECT * FROM daily_index WHERE substr(date,6,2)=? ORDER BY date",
      [monthStr]
    );
    res.json(data);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// API: Get monthly average index for a specific month across all years
// e.g., /api/monthly-avg/5 → [{year: 2015, avg_index: 150.2, ...}, ...]
app.get('/api/monthly-avg/:month', async (req, res) => {
  try {
    await db.getDb();
    const month = parseInt(req.params.month);
    const monthStr = String(month).padStart(2, '0');
    const data = db.queryAll(
      "SELECT substr(date,1,4) as year, AVG(price_index) as avg_price_index, AVG(price_index_q) as avg_price_index_q, COUNT(*) as days FROM daily_index WHERE substr(date,6,2)=? GROUP BY year ORDER BY year",
      [monthStr]
    );
    res.json(data);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// API: Get daily data for a specific day across all years
// e.g., /api/daily-avg/05-15 → all years' May 15th data
app.get('/api/daily-avg/:mmdd', async (req, res) => {
  try {
    await db.getDb();
    const mmdd = req.params.mmdd;
    const data = db.queryAll(
      "SELECT * FROM daily_index WHERE substr(date,6,5)=? ORDER BY date",
      [mmdd]
    );
    res.json(data);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// API: Get all monthly summaries (from chinahhxh.com)
app.get('/api/monthly', async (req, res) => {
  try {
    await db.getDb();
    const data = db.getAllMonthlySummaries();
    res.json(data);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// API: Get variety prices for a specific month across years
app.get('/api/variety/:month', async (req, res) => {
  try {
    await db.getDb();
    const month = parseInt(req.params.month);
    const variety = req.query.name;
    if (!variety) {
      return res.status(400).json({ error: '?name=variety_name' });
    }
    const data = db.getVarietyByMonth(month, variety);
    res.json(data);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// API: Get tracked varieties list
app.get('/api/tracked', async (req, res) => {
  try {
    await db.getDb();
    const data = db.getTrackedVarieties();
    res.json(data);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// API: Get variety trend
app.get('/api/variety-trend/:varietyName', async (req, res) => {
  try {
    await db.getDb();
    const month = parseInt(req.query.month) || null;
    const varietyName = decodeURIComponent(req.params.varietyName);
    let data;
    if (month) {
      data = db.getVarietyByMonth(month, varietyName);
    } else {
      data = db.queryAll(
        'SELECT * FROM variety_price WHERE variety_name=? ORDER BY year, month',
        [varietyName]
      );
    }
    res.json(data);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// API: Stats
app.get('/api/stats', async (req, res) => {
  try {
    await db.getDb();
    const dailyCount = db.queryOne('SELECT COUNT(*) as cnt FROM daily_index');
    const monthlyCount = db.queryOne('SELECT COUNT(*) as cnt FROM monthly_summary');
    const varietyCount = db.queryOne('SELECT COUNT(DISTINCT variety_name) as cnt FROM variety_price');
    const yearRange = db.queryOne('SELECT MIN(substr(date,1,4)) as min_year, MAX(substr(date,1,4)) as max_year FROM daily_index');
    const trackedCount = db.queryOne('SELECT COUNT(*) as cnt FROM tracked_varieties');
    res.json({
      daily_records: dailyCount.cnt,
      monthly_reports: monthlyCount.cnt,
      unique_varieties: varietyCount.cnt,
      year_range: yearRange,
      tracked_varieties: trackedCount.cnt
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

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

app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'index.html'));
});

app.listen(PORT, async () => {
  console.log('KIFA Price Index Server: http://localhost:' + PORT);
  await db.getDb();
  const dc = db.queryOne('SELECT COUNT(*) as cnt FROM daily_index');
  console.log('Daily records: ' + dc.cnt + ' (2015-2026)');
  Promise.resolve()
    .then(() => require('../scraper/auto_sync').run())
    .catch(e => console.error('[AutoSync] 跳过:', e.message));
});
