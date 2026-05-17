const XLSX = require('xlsx');
const path = require('path');
const db = require('./db');

async function main() {
  await db.getDb();

  const excelPath = path.join(__dirname, '..', '..', '花趣拿花.xlsx');
  console.log('读取品种清单:', excelPath);

  const wb = XLSX.readFile(excelPath);
  const ws = wb.Sheets[wb.SheetNames[0]];
  const rows = XLSX.utils.sheet_to_json(ws, { header: 1 });

  const varieties = [];
  let currentCategory = '';

  for (let i = 1; i < rows.length; i++) {
    const row = rows[i];
    if (!row || row.length === 0) continue;

    const category = row[0];
    const name = row[1];
    const priority = row[2] || 0; // 3rd column = priority/volume hint

    if (category && category.trim()) {
      currentCategory = category.trim();
    }

    if (!name || !name.trim()) continue;

    varieties.push({
      category: currentCategory,
      name: name.trim(),
      priority: typeof priority === 'number' ? priority : 0
    });
  }

  console.log(`解析到 ${varieties.length} 个品种:`);
  for (const v of varieties) {
    console.log(`  [${v.category}] ${v.name} (priority: ${v.priority})`);
  }

  db.importTrackedVarieties(varieties);

  const count = db.queryOne('SELECT COUNT(*) as cnt FROM tracked_varieties');
  console.log(`\n已导入 ${count.cnt} 个品种到数据库`);

  db.exportJson();
  db.closeDb();
}

main().catch(err => { console.error(err); process.exit(1); });
