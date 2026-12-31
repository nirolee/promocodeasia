import test from 'node:test';
import assert from 'node:assert/strict';
import { BRANDS, getBrand } from '../src/data/brands.ts';
import { byReview, dateState, liveCodes, reviewDates, reviewState, todayTW, versionEnd } from '../src/lib/codes.ts';
import { estimate } from '../src/lib/estimate.ts';

const day = '2026-12-12';
const rule = { code:'A', region:'TW', verifiedAt:day, benefit:'活動', restriction:'指定商品', source:'https://example.test/terms' };
test('UTC、台北跨日與跨年', () => {
  assert.equal(todayTW(new Date('2026-12-31T15:59:59Z')), '2026-12-31');
  assert.equal(todayTW(new Date('2026-12-31T16:00:00Z')), '2027-01-01');
});
test('最後一天、售罄、待複核互斥，月版不能當作期限', () => {
  const monthly = {...rule, officialVersion:'2026-12'};
  const expiring = {...rule, expiresAt:'2026-12-31'};
  const sold = {...expiring, availability:'sold_out'};
  assert.equal(reviewState(expiring, '2026-12-31'), 'reviewed');
  assert.equal(reviewState(sold, '2026-12-31'), 'soldOut');
  assert.equal(reviewState(sold, '2027-01-01'), 'expired');
  assert.equal(reviewState(monthly, '2026-12-31'), 'reviewed');
  assert.equal(reviewState(monthly, '2027-01-01'), 'pending');
  assert.equal(versionEnd({...rule,officialVersion:'2028-02'}),'2028-02-29');
  assert.equal(reviewState(rule,'2027-01-11'),'reviewed');
  assert.equal(reviewState(rule,'2027-01-12'),'pending');
  assert.equal(reviewState(rule,'2026-12-11'),'pending');
  for (const key of ['verifiedAt','source','region','restriction']) assert.equal(reviewState({...rule,[key]:''},day),'pending');
});
test('首頁、品牌頁及瀏覽器資料按地區一致，舊碼不參與推薦', () => {
  for (const when of [day, '2026-12-31', '2027-01-01','2027-01-12','2027-03-01']) {
    for (const b of BRANDS) {
      const groups=byReview(b.codes,when);
      assert.equal(Object.values(groups).flat().length,b.codes.length);
      assert.deepEqual(groups.reviewed,liveCodes(b,when));
      const ids=new Set();
      for (const c of groups.reviewed) {
        assert.match(c.source,/^https:\/\//);
        assert.ok(c.region && c.restriction && c.verifiedAt);
        const id=c.region+'-'+c.code;
        assert.ok(!ids.has(id),id);
        ids.add(id);
      }
      for (const c of b.codes) assert.equal(dateState(JSON.parse(JSON.stringify(reviewDates(c))),when),reviewState(c,when));
    }
  }
  assert.ok(!liveCodes(getBrand('iherb'),day).some(c=>c.code==='26MOON24'));
});
const rules = [{...rule, code:'FIRST',customer:'新客',estimatePercent:20},{...rule,code:'GOLD',overAmount:2500,estimatePercent:10},{...rule,region:'HK',estimatePercent:20}];
test('台湾和香港 iHerb 的实际条款分开处理，到复核期限撤下试算', () => {
  const codes = getBrand('iherb').codes;
  const checked = codes.find(c => c.code === 'GOLDTW' && c.region === 'TW').verifiedAt;
  const order = (amount, customer, when = checked) => estimate(codes, { amount, customer, payment:'unknown' }, when).rows;
  assert.equal(order('2500','returning').some(r => !r.reason), false);
  assert.deepEqual(order('2501','returning').filter(r=>!r.reason).map(r=>[r.code,r.saving]), [['GOLDTW',250.1]]);
  assert.deepEqual(order('3000','new').map(r=>[r.code,r.total]), [['NEW20',2400],['GOLDTW',2700]]);
  const lastChecked = Math.max(...codes.filter(c => c.region === 'TW' && c.estimatePercent).map(c => Date.parse(c.verifiedAt)));
  const after = new Date(lastChecked+31*86400000).toISOString().slice(0,10);
  assert.deepEqual(order('3000','new',after), []);
});
const calculate = (amount, customer='returning', today=day) => estimate(rules,{amount,customer,payment:'card'},today);
test('嚴格超過門檻，首購券不疊加，不混入港幣門檻', () => {
  for (const val of ['2499','2500']) assert.ok(calculate(val).rows.every(c=>c.reason));
  assert.equal(calculate('2501').rows[0].saving,250.1);
  assert.deepEqual(calculate('3000','new').rows.map(c=>[c.code,c.saving,c.total]),[['FIRST',600,2400],['GOLD',300,2700]]);
  assert.equal(calculate('3000','new','2027-01-12').rows.length,0);
  for (const val of ['0','-1','1e4','30.1','10000000',' ']) assert.ok(calculate(val).error);
});
