/** npm run prices 檢查公開商品。明確加 -- --write 才更新離線驗證用的台幣快照。 */
import { writeFile } from 'node:fs/promises';
import { feeds, checkedTime, compareJapan } from '../src/lib/japan-esim.ts';
import { refreshPrices } from '../src/lib/japan-prices.server.ts';

const book = await refreshPrices();
for (const f of feeds) {
  const batch = book[f];
  console.log(f, batch ? checkedTime(batch.at) + ' 台北時間，' + batch.rows.length + ' 個規格' : '無可核對報價');
}
const result = compareJapan(book, 5, 1, false, Date.now());
console.table(result.offers.map(o => ({ 品牌: o.name, 線路: o.line, 現價: o.total, 對照價: o.original })));
if (feeds.some(f => !book[f]) || result.shops < 2) {
  console.error('未取得完整報價，不覆寫離線快照。');
  process.exitCode = 1;
} else if (process.argv.includes('--write')) {
  const data = JSON.stringify(book, null, 2).replace(/\[\n +("[a-zA-Z]+",[\d,\s]+)\]/g, (_, fields) =>
    '[' + fields.replace(/\s+/g, '') + ']');
  await writeFile(new URL('../src/data/japan-prices.json', import.meta.url), data + '\n');
}
