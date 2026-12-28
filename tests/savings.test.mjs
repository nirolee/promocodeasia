import test from 'node:test';
import assert from 'node:assert/strict';
import { cents,rate,savings } from '../src/lib/savings.mjs';
import { bankState, compareCards, quoteDifference } from '../src/lib/agoda.ts';
import { estimateDjb } from '../src/lib/djb-estimate.ts';

test('台幣以分計算，接受全形和千分位，拒絕誤輸',()=>{
  assert.equal(cents('１，２３４．５'),123450);
  for(const bad of ['','0','1,2','1.23.4','-12','1000000.01','1e2','20%'])assert.equal(cents(bad),null);
  assert.equal(cents('0',true),0);
  assert.equal(rate('８．５折'),85);assert.equal(rate('85'),85);
  assert.equal(rate('8'),80);assert.equal(rate('10'),100);
  assert.equal(rate('100'),null);
});
test('折數、折上折、回推與進位',()=>{
  for(const [r,d] of [[75,750],[8,800],[85,850],[9,900],[95,950]])
    assert.equal(savings('simple',{price:'1000',rate:r}).cost,d*100);
  assert.equal(savings('stack',{price:1000,rate:8,again:9}).cost,72000);
  assert.equal(savings('simple',{price:0.05,rate:5}).cost,3);
  assert.equal(savings('reverse',{price:850,rate:85}).base,100000);
  assert.ok(savings('stack',{price:1000,rate:8,again:0}).error);
});
test('封頂、等價、未滿額與湊單成本',()=>{
  const compare=(v)=>savings('compare',{price:1200,rate:85,cap:100,min:1000,off:150,...v});
  assert.equal(compare({}).cost,105000);
  assert.match(compare({}).tip,/B 券少付 NT\$50/);
  assert.match(compare({off:100}).tip,/相同/);
  assert.match(compare({price:900,off:100}).tip,/多付 NT\$100/);
  assert.equal(compare({price:900,cap:''}).cost,76500);
  assert.equal(compare({off:1500}).cost,0);
  assert.ok(compare({cap:'-1'}).error);
});
test('買送與刷卡回饋不當場扣款',()=>{
  for(const [bundle,cost] of Object.entries({two:600,half:450,six:480,one:300}))
    assert.equal(savings('bundle',{price:300,bundle}).cost,100*cost);
  const reward=savings('reward',{price:1200,reward:3.5,rewardCap:30});
  assert.equal(reward.saved,3000);assert.equal(reward.lines[0][1],'NT$1,200');
  assert.equal(savings('reward',{price:1200,reward:3.5,rewardCap:0}).cost,120000);
});
test('不同訂房與入住期限，未列的門檻不直接當成符合',()=>{
  const today='2026-12-28';
  assert.equal(bankState('2027-01-27'),'checked');
  assert.equal(bankState('2027-01-28'),'review');
  assert.equal(bankState('2027-04-01'),'ended');
  const rows=compareCards(40000,'2027-06-30',today);
  assert.deepEqual(rows.map(x=>x.discount),[6000,4500,2500,4500,2500]);
  assert.match(rows[3].reason,/另核對/);
  assert.deepEqual(compareCards(40000,'2027-07-01',today).map(x=>x.discount),[null,null,null,4500,2500]);
  assert.equal(compareCards(14999,'2027-01-01',today)[2].discount,null);
  assert.equal(compareCards(15000,'2027-01-01',today)[2].discount,1200);
  for(const s of ['','2026-12-27','2027-02-29'])assert.equal(compareCards(20000,s,today),null);
  assert.equal(compareCards(20000,'2027-03-01','2027-02-01'),null);
  assert.deepEqual(quoteDifference(868000,852000),{winner:'台北富邦',difference:16000});
  assert.equal(quoteDifference(0,11200),null);
});
test('早鳥與券不疊加，手續費計入競品價格，跨年保留實付比價',()=>{
  const order={price:'600',early:'515',points:'80',coupon:true,other:'510',fee:'30',days:'5'};
  for(const day of ['2026-12-28','2027-01-01']){
    const r=estimateDjb(order,day);
    assert.equal(r.total,'NT$515');assert.equal(r.daily,'5 天 · 平均每天 NT$103');
    assert.match(r.advice,/少付 NT\$25/);
    assert.equal(r.rows.at(-1).price,'NT$540');
  }
  for(const days of ['0','-1','366','1.2'])assert.equal(estimateDjb({...order,days}).field,'days');
  assert.equal(estimateDjb({...order,other:''}).field,'fee');
  assert.equal(estimateDjb({...order,early:'-2'}).field,'early');
});
