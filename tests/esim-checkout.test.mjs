import { test } from 'node:test';
import assert from 'node:assert/strict';
import { djbLinkExample, estimateDjb } from '../src/lib/djb-estimate.ts';
import { canExplainCap, estimateAiralo } from '../src/lib/airalo-estimate.ts';
import { BRANDS } from '../src/data/brands.ts';
import { liveCodes, reviewState, todayTW } from '../src/lib/codes.ts';

const day = '2027-01-02';
const quote = (values = {}, when = day) => estimateDjb({
  price: '', early: '515', other: '510', fee: '30', days: '5', points: '', coupon: false, ...values,
}, when);

test('兩個折後價就可比較，手續費僅算一次，不虛構原價或領券資格', () => {
  const result = quote();
  assert.deepEqual(result, djbLinkExample());
  assert.equal(result.total, 'NT$515');
  assert.equal(result.daily, '5 天 · 平均每天 NT$103');
  assert.match(result.comparison, /DJB.*每天約省 NT\$5/);
  assert.match(result.advice, /少付 NT\$25/);
  assert.deepEqual(result.rows.map(r => r.price), ['NT$515','NT$540']);
  assert.equal(result.matched, undefined);
  assert.deepEqual(quote({fee:'0'}),quote({fee:''}));
  assert.deepEqual(quote({early:'５１５',other:'５１０',fee:'３０'}),result);
});

test('連結價低、同價和零元都能識別，沒填天數就不猜', () => {
  const link = quote({fee:'',days:''});
  assert.equal(link.total, 'NT$510');
  assert.match(link.advice, /連結報價.*少付 NT\$5/);
  assert.match(link.nextStep, /回原連結結帳/);
  assert.equal(link.daily,'');
  const equal = quote({fee:'5'});
  assert.equal(equal.comparison,'兩邊同價');
  assert.equal(equal.rows.filter(r => r.best).length,2);
  assert.equal(quote({early:'0'}).total,'NT$0');
  assert.equal(quote({other:'0',fee:'0'}).total,'NT$0');
  assert.equal(quote({price:'550', points:'35',fee:'5'}).advice.includes('可保留點數'),false);
});

test('有折抵才需原價，不能把有誤的原價當成留空', () => {
  for (const price of ['-3','0','1.99','1,00','1e3','1000000']) assert.equal(quote({price}).field,'price');
  assert.equal(quote({points:'3'}).field,'price');
  assert.equal(quote({coupon:true},'2026-12-30').field,'price');
  assert.deepEqual(quote({coupon:true}),quote());
  assert.equal(quote({early:''}).field,'price');
  assert.equal(quote({other:'',fee:''}).field,'other');
  assert.equal(quote({fee:'-5'}).field,'fee');
  assert.equal(quote({price:'600',points:'100'}).total,'NT$500');
});

test('美元先算折抵再取整至美分，達到 20 美元後最多折 3 美元', () => {
  for (const [raw, saving, total, capped] of [
    ['0.01','0.00','0.01',false],['0.10','0.02','0.08',false],
    ['10','1.50','8.50',false],['19.99','3.00','16.99',false],
    ['20.00','3.00','17.00',true],['20.01','3.00','17.01',true],
    ['30','3.00','27.00',true],['１，２３４．５','3.00','1,231.50',true],
  ]) {
    const result = estimateAiralo(raw);
    assert.equal(result.saving,'US$'+saving);
    assert.equal(result.total,'US$'+total);
    assert.equal(result.capped,capped);
  }
  assert.equal(estimateAiralo('30').nominal, 'US$4.50');
  assert.equal(estimateAiralo('30').original, 'US$30.00');
  for (const bad of ['0','', '-10','1e4','1,11','0.125','30元','3 0','1000000.01']) {
    assert.equal(estimateAiralo(bad),null);
  }
});

test('台港資格未核定，示例不能啟用待複核碼，超時或過期停算', () => {
  const brand = BRANDS.find(b => b.slug === 'airalo');
  const code = brand.codes.find(c => c.code === 'APBLOG15');
  assert.equal(reviewState(code,day),'pending');
  assert.deepEqual(liveCodes(brand,day),[]);
  const current = d => canExplainCap(code.verifiedAt,code.expiresAt,d);
  assert.equal(current(day),true);
  assert.equal(current('2027-01-01'),false);
  assert.equal(current(todayTW(new Date('2027-02-01T15:59:59Z'))),true);
  assert.equal(current(todayTW(new Date('2027-02-01T16:00:00Z'))),false);
  assert.equal(canExplainCap('2030-04-25',code.expiresAt,'2030-05-01'),false);
  assert.equal(canExplainCap('','','2027-01-02'),false);
});
