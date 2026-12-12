// 仅读取仓库中的条款，输出 Markdown。不访问外部链接，不修改已核对日期。
import { BRANDS } from '../src/data/brands.ts';
import { byReview, todayTW, daysSince, versionStale, versionEnd, daysUntil } from '../src/lib/codes.ts';

const today = todayTW();
const source = value => {
  try {
    const u = new URL(value);
    if (u.protocol !== 'https:') return '待補';
    return `[查原始活動](${u.origin}${u.pathname})`;
  } catch { return '待補'; }
};
const reasons = c => [
  versionStale(c, today) && '月版已換',
  daysSince(c.verifiedAt, today) > 30 && '逾 30 天',
  !c.region && '缺地區',
  !c.source && '缺出處',
].filter(Boolean).join('、') || '條款不完整';

const { reviewed, pending, expired, soldOut } = byReview(BRANDS.flatMap(b => b.codes), today);
console.log(`# 優惠條款複核清單 · ${today}\n`);
console.log(`依台北日期、地區與券碼統計。已核對 ${reviewed.length} 組，待複核 ${pending.length} 組，已到期 ${expired.length} 組，售罄 ${soldOut.length} 組。\n`);
console.log('先看有期限、月版已換及最久未核對的條款。只有確認官方來源、地區與限制後才改核對日期。連結已移除查詢參數，請回原活動確認對應頁籤。未查驗付款、名額或回饋。\n');
for (const brand of BRANDS) {
  const groups = byReview(brand.codes, today);
  const items = [...groups.pending, ...groups.reviewed.filter(c => {
    const deadline = c.expiresAt || versionEnd(c);
    return deadline && daysUntil(deadline, today) <= 7;
  })].sort((a,b) => (a.expiresAt || '9999').localeCompare(b.expiresAt || '9999') || a.verifiedAt.localeCompare(b.verifiedAt));
  if (!items.length) continue;
  console.log(`## ${brand.name} · ${items.length} 組\n`);
  console.log('| 券碼 | 地區 | 上次核對 | 距今天數 | 截止日或月版 | 原因 | 來源 |\n|---|---|---|---:|---|---|---|');
  for (const c of items) {
    console.log(`| ${c.code} | ${c.region || '待核'} | ${c.verifiedAt} | ${daysSince(c.verifiedAt, today)} | ${c.expiresAt || (c.officialVersion ? c.officialVersion+' 月版' : '未註明')} | ${groups.pending.includes(c) ? reasons(c) : '7 天內需複查'} | ${source(c.source)} |`);
  }
  console.log('');
}
console.log('## 已核對條款的下次檢查\n');
for (const c of reviewed) {
  const next = new Date(Date.parse(c.verifiedAt) + 30*86400000).toISOString().slice(0,10);
  const due = [c.expiresAt, versionEnd(c), next].filter(Boolean).sort()[0];
  console.log(`- ${due} 前確認 ${c.region} ${c.code}，${source(c.source)}。`);
}
