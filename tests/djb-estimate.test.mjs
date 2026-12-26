import test from 'node:test';
import assert from 'node:assert/strict';
import { DJB, djbExample, djbRules, estimateDjb } from '../src/lib/djb-estimate.ts';
import { todayTW } from '../src/lib/codes.ts';

const checked = '2026-12-26';
const quote = (change = {}, day = checked) =>
  estimateDjb({ price: '600', points: '80', coupon: true, other: '', ...change }, day);

test('台灣站商家連結指定繁中，靜態範例不預先套用限時券', () => {
  const target = new URL(DJB.product);
  assert.equal(target.origin, 'https://djbcard.com');
  assert.equal(target.pathname, '/product/japan-esim-series/');
  assert.deepEqual([...target.searchParams], [['djb-lang', 'zh_TW']]);
  assert.deepEqual(djbExample(checked, false), quote({coupon: false}));
  assert.doesNotMatch(JSON.stringify(djbExample(checked, false)), /富邦|9 折/);
});

test('DJB 試算範例分開計算折價券與點數，不能折上折', () => {
  assert.deepEqual(quote(), djbExample(checked));
  assert.deepEqual(quote().rows.map(r => r.price), ['NT$600', 'NT$540', 'NT$520']);
  assert.deepEqual(quote().rows.filter(r => r.best).map(r => r.label), ['用 80 點']);
  assert.match(quote().advice, /比用券少付 NT\$20/);
  assert.equal(quote().matched, true);
  assert.equal(quote({ coupon: false, points: '0' }).total, 'NT$600');
  assert.equal(quote({ coupon: false, points: '' }).matched, false);
  assert.equal(quote({ points: '25' }).total, 'NT$540');
  assert.equal(quote({ points: '25', coupon: false }).total, 'NT$575');
  assert.equal(quote({ price: '601', points: '' }).total, 'NT$540.9');
});

test('同價保留點數、現金不會為負，其他方案不會再套 DJB 折扣', () => {
  assert.match(quote({ points: '60' }).advice, /同價.*保留點數/);
  assert.equal(quote({ points: '60' }).rows.filter(r => r.best).length, 2);
  assert.equal(quote({ points: '999' }).total, 'NT$0');
  assert.match(quote({ points: '999' }).advice, /最多折至零元/);
  assert.equal(quote({ other: '510' }).total, 'NT$510');
  assert.equal(quote({ other: '0' }).total, 'NT$0');
  assert.match(quote({ other: '520' }).advice, /其他方案可保留點數/);
  assert.match(quote({ other: '580' }).advice, /使用 80 點/);
  assert.equal(quote({ other: '399', points: '', coupon: false }).matched, false);
});

test('輸入限整元，接受全形和千分位，無效資料不能產生結果', () => {
  assert.equal(quote({ price: ' １，０００ ', points: '３' }).total, 'NT$900');
  assert.equal(quote({ price: '999999', points: '0' }).total, 'NT$899,999.1');
  for (const price of ['0', '', '  ']) assert.equal(quote({price}).field, 'price');
  for (const key of ['price', 'points', 'other']) {
    for (const bad of ['1.5', '-1', '1e3', '2,3', '1 20', 'NaN', '1000000', '1234567890123456']) {
      const invalid = quote({[key]:bad});
      assert.equal(invalid.field, key);
      assert.equal(invalid.rows, undefined);
    }
  }
});

test('台北時區的最後一秒仍能用券，過期和待複核不靠重新建站', () => {
  const end = todayTW(new Date('2026-12-31T15:59:59Z'));
  const after = todayTW(new Date('2026-12-31T16:00:00Z'));
  assert.equal(DJB.fubon.ends, end);
  assert.equal(djbRules('2026-12-25').coupon, false);
  assert.equal(quote({points:''}, end).total, 'NT$540');
  assert.deepEqual(djbRules(after), {coupon:false, points:true});
  assert.equal(quote({points:''}, after).total, 'NT$600');
  assert.equal(quote({}, after).total, 'NT$520');
  assert.equal(djbRules('2027-01-25').points, true);
  assert.deepEqual(djbRules('2027-01-26'), {coupon:false, points:false});
  const manual = quote({}, '2027-01-26');
  assert.doesNotMatch(JSON.stringify(manual), /點數|富邦|9 折/);
  assert.match(manual.advice, /折抵金/);
});
