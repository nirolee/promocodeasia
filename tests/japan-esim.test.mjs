import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { compareJapan, feeds, flyKeys, maxAge, productLink, sources, validQuote } from '../src/lib/japan-esim.ts';
import { citiCatalog, parseCatalog, parsePrices, previousBook, refreshPrices, SourceUnavailable } from '../src/lib/japan-prices.server.ts';

const now = Date.parse('2027-01-02T04:00:00Z');
const tag = (value, attrs = 'type="application/ld+json"') =>
  '<script ' + attrs + '>' + JSON.stringify(value) + '</script>';
const makeWoo = (patch = {}) => ({
  min_qty: 1, is_in_stock: true, is_purchasable: true, variation_is_active: true, variation_is_visible: true,
  display_price: 199, display_regular_price: 229,
  price_html: '<del>&#78;&#84;&#36;229</del><ins>&#78;&#84;&#36;199</ins>',
  attributes: { 'attribute_pa_data-type': 'daily1gb', attribute_pa_validity2: '5-days', attribute_pa_carrier: 'softbank' },
  ...patch,
});
const woo = (rows, id = 25128, priceCurrency = 'TWD') => tag({ offers: { price: 1, priceCurrency } }) +
  '<form data-product_id="' + id + '" data-product_variations="' +
  JSON.stringify(rows).replaceAll('&', '&amp;').replaceAll('"', '&quot;') + '"></form>';
const title = 'eSIM日本【SOFTBANK原生線路】每日1GB後降速 / 5天';
const variant = (overrides = {}) => ({
  name: '日本 eSIM - ' + title,
  offers: { price: '179.00', priceCurrency: 'TWD', availability: 'https://schema.org/InStock',
    url: sources.yoyogo + '?variant=55661', ...overrides },
});
const shop = (...variants) => tag({ '@type': 'ProductGroup', productGroupID: '9795674046747', hasVariant: variants });
const extras = (overrides = {}) => JSON.stringify({ id: 9795674046747,
  variants: [{ id: 55661, available: true, price: 17900, compare_at_price: 35800, title, ...overrides }] });
const promo = (price, rate = 87) => '<b>全館 ' + rate + ' 折</b> 滿 2 件再折 $20' +
  tag({ 55661: price }, 'type="application/json" class="yyg-promo__prices"');

test('只讀指定商品的在售單張台幣價，不讀起價、缺貨、批量、全程流量或吃到飽', () => {
  const row = makeWoo();
  assert.deepEqual(parsePrices('citi', woo([row])), [['citySoft', 5, 1, 199, 229]]);
  for (const patch of [{ is_in_stock: false }, { is_purchasable: false }, { variation_is_active: false },
    { variation_is_visible: false }, { min_qty: 2 }, { display_price: -1 }, { display_price: 0 },
    { display_price: 1.99 }, { price_html: 'US$199' },
    ...['total5gb', 'highspeed', 'daily10gb'].map(v => ({attributes: {...row.attributes,'attribute_pa_data-type': v}})),
    { attributes: {...row.attributes, extra: '指定信用卡'} }]) {
    assert.deepEqual(parsePrices('citi', woo([makeWoo(patch)])), []);
  }
  assert.deepEqual(parsePrices('citi', woo([row, row])), []);
  assert.throws(() => parsePrices('citi', woo([row], 999)));
  assert.throws(() => parsePrices('citi', woo([row], 25128, 'USD')));
  assert.throws(() => parsePrices('citi', woo([row]) + tag({ priceCurrency: 'HKD' })));
  assert.equal(parsePrices('citi', woo([makeWoo({price_html:'NT$199'})]))[0][4], 0);
});

test('不同商店的中文選項按實際表單編碼，使用對應天數和流量', () => {
  const a = { 'attribute_pa_data-type': 'daily2gb', attribute_pa_validity2: '1-day' };
  const [m] = parsePrices('momo', woo([makeWoo({attributes:a})], 11051));
  assert.equal(new URL(productLink(m)).searchParams.get('attribute_pa_validity2'), '1-day');
  assert.equal(new URL(productLink(m)).searchParams.has('attribute_pa_carrier'), false);
  const [c] = parsePrices('citi', woo([makeWoo({attributes:{...a,attribute_pa_carrier:encodeURIComponent('全網-多電信').toLowerCase()}})]));
  assert.equal(new URL(productLink(c)).searchParams.get('attribute_pa_carrier'), '全網-多電信');
  const fly = makeWoo({ attributes: {[flyKeys[0]]:'每日2GB', [flyKeys[1]]:'7天'} });
  const [f] = parsePrices('fly2', woo([fly], 46189));
  const u = new URL(productLink(f));
  assert.equal(decodeURIComponent(u.pathname).includes('每日2gb'), true);
  assert.equal(u.searchParams.get('attribute_%e5%a4%a9%e6%95%b8'), '7天');
  assert.deepEqual(parsePrices('fly1', woo([fly], 46100)), []);
});

test('單張活動價來自規格價表，百分比只作核對，不套用多件優惠或重複打折', () => {
  const product = shop(variant());
  assert.deepEqual(parsePrices('yoyogo', product + promo(15600), extras()), [['soft',5,1,156,179,55661,87]]);
  assert.deepEqual(parsePrices('yoyogo', product + promo(16100,9), extras()), [['soft',5,1,161,179,55661,90]]);
  assert.deepEqual(parsePrices('yoyogo', product + promo(13600)), []);
  assert.deepEqual(parsePrices('yoyogo', product + promo(null)), []);
  assert.deepEqual(parsePrices('yoyogo', product, extras()), [['soft',5,1,179,358,55661]]);
  assert.deepEqual(parsePrices('yoyogo', product), [['soft',5,1,179,0,55661]]);
  assert.throws(() => parsePrices('yoyogo', product + '<b>全館 87 折</b>'));
});

test('不接受售罄、規格不匹配、非官方網址、商家腳本或重複選項', () => {
  for (const patch of [{availability:'https://schema.org/OutOfStock'}, {price:'19.88'},
    {url:'https://other.invalid/products?variant=55661'}, {url:'javascript:alert(1)'},
    {url:sources.yoyogo+'?variant=55661&redirect=bad'}]) {
    assert.deepEqual(parsePrices('yoyogo',shop(variant(patch))),[]);
  }
  for (const patch of [{available:false},{price:15900},{title:'全程 1 GB'}]) {
    assert.deepEqual(parsePrices('yoyogo',shop(variant()),extras(patch)),[]);
  }
  assert.deepEqual(parsePrices('yoyogo',shop(variant(),variant())),[]);
  assert.deepEqual(parsePrices('yoyogo',shop({...variant(),name:'日本總量 1GB / 5天'})),[]);
});

const sample = {
  yoyogo: {at:now, rows:[['dual',5,1,156,179,1234,87],['soft',5,1,156,179,9876,87],['dual',7,2,320,0,7890]]},
  citi: {at:now, rows:[['citySoft',5,1,199,229],['cityDocomo',5,1,199,0]]},
  momo: {at:now, rows:[['four',5,1,199,0]]},
};
const get = (data = sample, arrival = false, t = now) => compareJapan(data,5,1,arrival,t);

test('依同天同量比較，每店優先一筆，同價並列，掃碼即起算可排除', () => {
  const first = get();
  assert.equal(first.shops,3);
  assert.equal(first.best,156);
  assert.equal(first.offers[0].plan,'soft');
  assert.equal(first.offers[0].daily,'每天約 NT$31.2');
  assert.equal(first.offers[0].before,'87 折前');
  assert.equal(first.offers[2].label,'多 NT$43');
  assert.equal(first.offers.filter(o => !o.alternative).length,3);
  assert.equal(get(sample,true).offers.filter(o => o.cheapest).length,3);
  assert.equal(get(sample,true).best,199);
  assert.equal(compareJapan(sample,7,2,false,now).best,null);
  assert.equal(compareJapan(sample,7,1,false,now).offers.length,0);
});

test('過期、時鐘偏差、上次查價、單一商家均不製造最低價', () => {
  assert.equal(get(sample,false,now+maxAge-1).best,156);
  assert.equal(get(sample,false,now+maxAge).offers.length,0);
  assert.equal(get(sample,false,now-301000).offers.length,0);
  const one=get({citi:sample.citi});
  assert.equal(one.best,null);
  assert.ok(!one.headline.includes('最低'));
  const mixed=get({...sample,yoyogo:{...sample.yoyogo,cached:true}});
  assert.equal(mixed.best,199);
  assert.equal(mixed.offers.at(-1).cached,true);
  assert.equal(mixed.offers.at(-1).cheapest,false);
  assert.equal(get({citi:{...sample.citi,cached:true}}).shops,0);
});

test('商家故障各自隔離，只有網路失敗可標示上次查價，售罄或改幣別不回填', async () => {
  const result = await refreshPrices(sample,async url=>{
    if (url===sources.yoyogo) throw new SourceUnavailable();
    if (url===sources.citi) return woo([makeWoo({is_in_stock:false})]);
    if (url===sources.momo) return woo([],11051,'USD');
    if (url===sources.fly1) return woo([makeWoo({attributes:{[flyKeys[0]]:'每日1GB',[flyKeys[1]]:'2天'}})],46100);
    return '';
  },()=>now+3600000);
  assert.deepEqual(Object.keys(result),['yoyogo','fly1']);
  assert.equal(result.yoyogo.cached,true);
  assert.equal(result.yoyogo.at,now);
  assert.equal(result.fly1.at,now+3600000);
  assert.deepEqual(await refreshPrices(sample,async()=>{throw new SourceUnavailable()},()=>now+maxAge),{});
});

test('只取一次上次公開報價，不回填已移除的來源，也不更新舊時間', async () => {
  let calls=0;
  const html='<section id="japan-compare" data-quotes="' +
    JSON.stringify({citi:sample.citi,momo:{at:now,rows:[["soft",5,1,1,0,4]]}}).replaceAll('"','&quot;') + '"></section>';
  const last=async()=>{calls++;return previousBook(html)};
  const down=async()=>{throw new SourceUnavailable()};
  const saved=await refreshPrices(sample,down,()=>now+10,last);
  assert.equal(calls,1);
  assert.deepEqual(saved,{citi:{...sample.citi,cached:true}});
  assert.deepEqual(await refreshPrices(sample,down,()=>now+maxAge,last),{});
  assert.throws(()=>previousBook('<main></main>'));
});

test('離線報價每筆都有唯一 HTTPS 規格連結，僅傳商品選項', () => {
  const snapshot=JSON.parse(readFileSync(new URL('../src/data/japan-prices.json',import.meta.url)));
  const seen=new Set();
  for (const feed of feeds) {
    assert.ok(snapshot[feed].at>0 && snapshot[feed].rows.length);
    for (const row of snapshot[feed].rows) {
      assert.ok(validQuote(row,feed));
      const url=new URL(productLink(row));
      assert.equal(url.origin,new URL(sources[feed]).origin);
      assert.equal(url.protocol,'https:');
      assert.ok([...url.searchParams.keys()].every(k=>k==='variant'||k.startsWith('attribute_')));
      assert.ok(!seen.has(url.href));
      seen.add(url.href);
    }
  }
});

const catalog = (item = {}) => {
  const link = new URL(productLink(['citySoft',5,1,199,0]));
  link.searchParams.set('variation_id','25140');
  const fields = { item_group_id:'25128', availability:'in_stock', price:'199 TWD',
    title:'<![CDATA[eSIM日本上網 | 吃到飽 5天 高速不限量 (1GB/日)]]>',
    link:link.href.replaceAll('&','&#038;'), ...item };
  return '<rss><channel><item>' + Object.entries(fields)
    .map(([k,v])=>'<g:'+k+'>'+v+'</g:'+k+'>').join('') +
    '<g:shipping><g:price>0 TWD</g:price></g:shipping></item></channel></rss>';
};

test('Citimobi 官方目錄只取同商品、同規格的台幣單價，不混入運費或沿用劃線價', async () => {
  const rows=[['citySoft',5,1,199,0]];
  assert.deepEqual(parseCatalog(catalog()),rows);
  for (const patch of [{availability:'out_of_stock'},{price:'299 USD'},{item_group_id:'25129'},
    {price:'0 TWD'},{title:'其他方案'},{link:'https://foreign.invalid/item'}]) {
    assert.throws(()=>parseCatalog(catalog(patch)));
  }
  assert.throws(()=>parseCatalog('<!DOCTYPE rss>'+catalog()));
  const result=await refreshPrices(sample,async url=>{
    if (url===sources.citi) throw new SourceUnavailable();
    return url===citiCatalog ? catalog() : '';
  },()=>now+1000);
  assert.deepEqual(result.citi,{at:now+1000,rows,catalog:true});
  let accessed=false;
  const got=await refreshPrices(sample,async url=>{
    if (url===citiCatalog) accessed=true;
    return url===sources.citi ? woo([makeWoo({is_in_stock:false})]) : '';
  });
  assert.equal(got.citi,undefined);
  assert.equal(accessed,false);
});
