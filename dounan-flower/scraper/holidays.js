const FLOWER_CN = { rose:'玫瑰', carnation:'康乃馨', chrysanthemum:'菊花', gladiolus:'剑兰', lily:'百合', mixed:'混合' };

// 节日日历：每条含按年解析的公历日期(2026-2027)。magnitude: 3=重大 2=中等 1=轻微
const HOLIDAYS = [
  // 国内 domestic
  { name:'春节', market:'domestic', flower:'mixed', magnitude:3, dates:{2026:'2026-02-17',2027:'2027-02-06'} },
  { name:'情人节', market:'domestic', flower:'rose', magnitude:3, dates:{2026:'2026-02-14',2027:'2027-02-14'} },
  { name:'妇女节', market:'domestic', flower:'mixed', magnitude:2, dates:{2026:'2026-03-08',2027:'2027-03-08'} },
  { name:'清明', market:'domestic', flower:'chrysanthemum', magnitude:3, dates:{2026:'2026-04-05',2027:'2027-04-05'} },
  { name:'劳动节', market:'domestic', flower:'mixed', magnitude:1, dates:{2026:'2026-05-01',2027:'2027-05-01'} },
  { name:'母亲节', market:'domestic', flower:'carnation', magnitude:3, dates:{2026:'2026-05-10',2027:'2027-05-09'} },
  { name:'520', market:'domestic', flower:'rose', magnitude:3, dates:{2026:'2026-05-20',2027:'2027-05-20'} },
  { name:'毕业季', market:'domestic', flower:'mixed', magnitude:2, dates:{2026:'2026-06-20',2027:'2027-06-20'} },
  { name:'七夕', market:'domestic', flower:'rose', magnitude:3, dates:{2026:'2026-08-19',2027:'2027-08-08'} },
  { name:'教师节', market:'domestic', flower:'carnation', magnitude:2, dates:{2026:'2026-09-10',2027:'2027-09-10'} },
  { name:'国庆', market:'domestic', flower:'mixed', magnitude:2, dates:{2026:'2026-10-01',2027:'2027-10-01'} },
  { name:'圣诞', market:'domestic', flower:'rose', magnitude:2, dates:{2026:'2026-12-25',2027:'2027-12-25'} },
  // 越南 vietnam
  { name:'越南妇女节', market:'vietnam', flower:'mixed', magnitude:3, dates:{2026:'2026-10-20',2027:'2027-10-20'} },
  { name:'越南教师节', market:'vietnam', flower:'mixed', magnitude:3, dates:{2026:'2026-11-20',2027:'2027-11-20'} },
  { name:'越南国际妇女节', market:'vietnam', flower:'mixed', magnitude:2, dates:{2026:'2026-03-08',2027:'2027-03-08'} },
  // 俄罗斯 russia
  { name:'俄罗斯妇女节', market:'russia', flower:'rose', magnitude:3, dates:{2026:'2026-03-08',2027:'2027-03-08'} },
  { name:'俄罗斯知识节', market:'russia', flower:'gladiolus', magnitude:2, dates:{2026:'2026-09-01',2027:'2027-09-01'} },
  { name:'俄罗斯胜利日', market:'russia', flower:'carnation', magnitude:1, dates:{2026:'2026-05-09',2027:'2027-05-09'} },
  { name:'俄罗斯情人节', market:'russia', flower:'rose', magnitude:1, dates:{2026:'2026-02-14',2027:'2027-02-14'} },
  // 韩国 korea
  { name:'韩国父母节', market:'korea', flower:'carnation', magnitude:3, dates:{2026:'2026-05-08',2027:'2027-05-08'} },
  { name:'韩国教师节', market:'korea', flower:'carnation', magnitude:2, dates:{2026:'2026-05-15',2027:'2027-05-15'} },
  { name:'韩国毕业入学季', market:'korea', flower:'mixed', magnitude:2, dates:{2026:'2026-02-28',2027:'2027-02-28'} },
  { name:'韩国成年日', market:'korea', flower:'rose', magnitude:1, dates:{2026:'2026-05-18',2027:'2027-05-17'} },
  // 日本 japan
  { name:'日本母亲节', market:'japan', flower:'carnation', magnitude:3, dates:{2026:'2026-05-10',2027:'2027-05-09'} },
  { name:'日本盂兰盆节', market:'japan', flower:'chrysanthemum', magnitude:2, dates:{2026:'2026-08-13',2027:'2027-08-13'} },
  { name:'日本敬老节', market:'japan', flower:'mixed', magnitude:1, dates:{2026:'2026-09-21',2027:'2027-09-20'} },
  { name:'日本春彼岸', market:'japan', flower:'chrysanthemum', magnitude:1, dates:{2026:'2026-03-20',2027:'2027-03-21'} },
  { name:'日本秋彼岸', market:'japan', flower:'chrysanthemum', magnitude:1, dates:{2026:'2026-09-23',2027:'2027-09-23'} },
  // 全球 global
  { name:'全球情人节', market:'global', flower:'rose', magnitude:3, dates:{2026:'2026-02-14',2027:'2027-02-14'} },
  { name:'全球母亲节', market:'global', flower:'carnation', magnitude:3, dates:{2026:'2026-05-10',2027:'2027-05-09'} },
  { name:'全球圣诞', market:'global', flower:'mixed', magnitude:2, dates:{2026:'2026-12-25',2027:'2027-12-25'} },
];

function daysBetween(today, dateStr) {
  const a = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const [y, m, d] = dateStr.split('-').map(n => parseInt(n, 10));
  const b = new Date(y, m - 1, d);
  return Math.round((b - a) / 86400000);
}

function proximityWeight(d) {
  if (d >= 4 && d <= 14) return 1.0;
  if (d >= 1 && d <= 3) return 0.4;
  if (d >= 15 && d <= 20) return 0.6;
  return 0;
}

function getHolidayContext(today = new Date()) {
  const years = [today.getFullYear(), today.getFullYear() + 1];
  const upcoming = [];
  for (const h of HOLIDAYS) {
    for (const y of years) {
      const dateStr = h.dates[y];
      if (!dateStr) continue;
      const daysUntil = daysBetween(today, dateStr);
      const w = proximityWeight(daysUntil);
      if (w === 0) continue;
      upcoming.push({
        name: h.name, market: h.market, flower: h.flower,
        flowerCn: FLOWER_CN[h.flower] || h.flower,
        magnitude: h.magnitude, daysUntil,
        pull: Math.round(h.magnitude * w * 100) / 100
      });
    }
  }
  upcoming.sort((a, b) => a.daysUntil - b.daysUntil);
  const demandBoost = Math.round(upcoming.reduce((s, u) => s + u.pull, 0) * 100) / 100;
  const demandLevel = demandBoost >= 4 ? 'high' : demandBoost >= 2 ? 'medium' : 'low';
  return { upcoming, demandBoost, demandLevel };
}

module.exports = { getHolidayContext, HOLIDAYS, FLOWER_CN };
