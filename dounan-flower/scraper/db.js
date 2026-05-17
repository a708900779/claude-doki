const initSqlJs = require('sql.js');
const fs = require('fs');
const path = require('path');

const DB_PATH = path.join(__dirname, '..', 'data', 'flower_data.db');
const EXPORT_DIR = path.join(__dirname, '..', 'data', 'exports');

let db = null;

async function getDb() {
  if (db) return db;
  const SQL = await initSqlJs();
  try {
    const buffer = fs.readFileSync(DB_PATH);
    db = new SQL.Database(buffer);
  } catch {
    db = new SQL.Database();
  }
  db.run('PRAGMA journal_mode=OFF');
  db.run('PRAGMA synchronous=0');
  createTables();
  return db;
}

function createTables() {
  db.run(`CREATE TABLE IF NOT EXISTS monthly_summary (
    id INTEGER PRIMARY KEY AUTOINCREMENT, year INTEGER NOT NULL, month INTEGER NOT NULL,
    total_supply REAL, total_volume REAL, total_amount REAL, avg_price REAL,
    transaction_rate REAL, source TEXT, source_url TEXT,
    created_at TEXT DEFAULT (datetime('now')),
    UNIQUE(year, month, source))`);

  db.run(`CREATE TABLE IF NOT EXISTS variety_price (
    id INTEGER PRIMARY KEY AUTOINCREMENT, year INTEGER NOT NULL, month INTEGER NOT NULL,
    variety_name TEXT NOT NULL, category TEXT NOT NULL,
    supply_volume REAL, avg_price REAL, max_price REAL, rank_in_category INTEGER,
    source TEXT, created_at TEXT DEFAULT (datetime('now')),
    UNIQUE(year, month, variety_name, category, source))`);

  db.run(`CREATE TABLE IF NOT EXISTS daily_index (
    id INTEGER PRIMARY KEY AUTOINCREMENT, date TEXT NOT NULL,
    price_index REAL, price_index_q REAL,
    total_supply REAL, total_volume REAL, avg_price REAL,
    transaction_rate REAL, source TEXT, source_url TEXT,
    created_at TEXT DEFAULT (datetime('now')),
    UNIQUE(date, source))`);
  // Add price_index_q column if table was created before this update
  try { db.run('ALTER TABLE daily_index ADD COLUMN price_index_q REAL'); } catch {}

  db.run(`CREATE TABLE IF NOT EXISTS tracked_varieties (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    variety_name TEXT NOT NULL, category TEXT NOT NULL,
    priority INTEGER DEFAULT 0,
    UNIQUE(variety_name, category))`);
}

function saveDb() {
  if (!db) return;
  fs.writeFileSync(DB_PATH, Buffer.from(db.export()));
}

function exportJson() {
  if (!db) return;
  if (!fs.existsSync(EXPORT_DIR)) fs.mkdirSync(EXPORT_DIR, { recursive: true });
  const tables = ['monthly_summary', 'variety_price', 'daily_index', 'tracked_varieties'];
  for (const table of tables) {
    try {
      const rows = queryAll(`SELECT * FROM ${table}`);
      fs.writeFileSync(path.join(EXPORT_DIR, `${table}.json`), JSON.stringify(rows, null, 2), 'utf8');
    } catch {}
  }
}

function queryAll(sql, params = []) {
  const stmt = db.prepare(sql);
  if (params.length > 0) stmt.bind(params);
  const rows = [];
  while (stmt.step()) rows.push(stmt.getAsObject());
  stmt.free();
  return rows;
}

function queryOne(sql, params = []) {
  const rows = queryAll(sql, params);
  return rows.length > 0 ? rows[0] : null;
}

function run(sql, params = []) {
  db.run(sql, params);
  saveDb();
}

function insertMonthlySummary(data) {
  const existing = queryOne(
    'SELECT id FROM monthly_summary WHERE year=? AND month=? AND source=?',
    [data.year, data.month, data.source]
  );
  if (existing) {
    run(`UPDATE monthly_summary SET total_supply=?, total_volume=?, total_amount=?,
      avg_price=?, transaction_rate=?, source_url=? WHERE id=?`,
      [data.total_supply, data.total_volume, data.total_amount, data.avg_price,
       data.transaction_rate, data.source_url, existing.id]);
    return existing.id;
  }
  run(`INSERT INTO monthly_summary (year, month, total_supply, total_volume, total_amount, avg_price, transaction_rate, source, source_url)
    VALUES (?,?,?,?,?,?,?,?,?)`,
    [data.year, data.month, data.total_supply, data.total_volume, data.total_amount,
     data.avg_price, data.transaction_rate, data.source, data.source_url]);
  return queryOne('SELECT last_insert_rowid() as id').id;
}

function insertVarietyPrice(data) {
  const existing = queryOne(
    'SELECT id FROM variety_price WHERE year=? AND month=? AND variety_name=? AND category=? AND source=?',
    [data.year, data.month, data.variety_name, data.category, data.source]
  );
  if (existing) {
    run(`UPDATE variety_price SET supply_volume=?, avg_price=?, max_price=?, rank_in_category=? WHERE id=?`,
      [data.supply_volume, data.avg_price, data.max_price, data.rank_in_category, existing.id]);
    return existing.id;
  }
  run(`INSERT INTO variety_price (year, month, variety_name, category, supply_volume, avg_price, max_price, rank_in_category, source)
    VALUES (?,?,?,?,?,?,?,?,?)`,
    [data.year, data.month, data.variety_name, data.category, data.supply_volume,
     data.avg_price, data.max_price, data.rank_in_category, data.source]);
}

function insertDailyIndex(data) {
  const existing = queryOne(
    'SELECT id FROM daily_index WHERE date=? AND source=?',
    [data.date, data.source]
  );
  if (existing) {
    run(`UPDATE daily_index SET price_index=?, price_index_q=?, total_supply=?, total_volume=?,
      avg_price=?, transaction_rate=?, source_url=? WHERE id=?`,
      [data.price_index, data.price_index_q, data.total_supply, data.total_volume,
       data.avg_price, data.transaction_rate, data.source_url, existing.id]);
    return existing.id;
  }
  run(`INSERT INTO daily_index (date, price_index, price_index_q, total_supply, total_volume, avg_price, transaction_rate, source, source_url)
    VALUES (?,?,?,?,?,?,?,?,?)`,
    [data.date, data.price_index, data.price_index_q, data.total_supply, data.total_volume,
     data.avg_price, data.transaction_rate, data.source, data.source_url]);
}

function importTrackedVarieties(varieties) {
  for (const v of varieties) {
    const existing = queryOne(
      'SELECT id FROM tracked_varieties WHERE variety_name=? AND category=?',
      [v.name, v.category]
    );
    if (!existing) {
      run('INSERT INTO tracked_varieties (variety_name, category, priority) VALUES (?,?,?)',
        [v.name, v.category, v.priority || 0]);
    }
  }
}

function getTrackedVarieties() {
  return queryAll('SELECT * FROM tracked_varieties ORDER BY category, priority DESC');
}

function getMonthlyByMonth(month) {
  return queryAll('SELECT * FROM monthly_summary WHERE month=? ORDER BY year', [month]);
}

function getVarietyByMonth(month, varietyName) {
  return queryAll(
    'SELECT * FROM variety_price WHERE month=? AND variety_name=? ORDER BY year',
    [month, varietyName]
  );
}

function getDailyByMonth(month) {
  return queryAll(
    "SELECT * FROM daily_index WHERE CAST(substr(date,6,2) AS INTEGER)=? ORDER BY date",
    [month]
  );
}

function getAllMonthlySummaries() {
  return queryAll('SELECT * FROM monthly_summary ORDER BY year, month');
}

function closeDb() {
  if (db) { exportJson(); saveDb(); db.close(); db = null; }
}

module.exports = {
  getDb, saveDb, exportJson, closeDb,
  queryAll, queryOne, run,
  insertMonthlySummary, insertVarietyPrice, insertDailyIndex,
  importTrackedVarieties, getTrackedVarieties,
  getMonthlyByMonth, getVarietyByMonth, getDailyByMonth,
  getAllMonthlySummaries
};
