import { parse, type DefaultTreeAdapterMap } from 'parse5';
import {
  type Book, type Feed, type Plan, type Quote, type Batch, carriers, feeds, flyKeys, sources,
  validAge, validAmount, validQuote,
} from './japan-esim.ts';

type Node = DefaultTreeAdapterMap['node'];
type Element = DefaultTreeAdapterMap['element'];
type Json = Record<string, unknown>;
const object = (v: unknown): v is Json => !!v && typeof v === 'object' && !Array.isArray(v);
const attr = (n: Element, name: string) => n.attrs.find(a => a.name === name)?.value;
const wooId = { citi: '25128', momo: '11051', fly1: '46100', fly2: '46189' };

// 不執行第三方腳本。只讀指定商品表單及結構化報價，不帶入商家提供的 HTML。
function* elements(doc: Node): Generator<Element> {
  const todo = [doc];
  while (todo.length) {
    const n = todo.pop()!;
    if ('tagName' in n) yield n;
    if ('childNodes' in n) for (const child of n.childNodes) todo.push(child);
  }
}

interface Promotion { percent: number; prices: Json }

function selectProduct(html: string, feed: Feed) {
  let form: string | undefined;
  let group: Json | undefined;
  let promo: Promotion | undefined;
  const rate = feed === 'yoyogo' && /<b>\s*全館\s*([1-9]\d?)\s*折\s*<\/b>/.exec(html);
  const currencies = new Set<string>();
  for (const node of elements(parse(html))) {
    if (rate && node.tagName === 'script' && attr(node, 'type') === 'application/json' &&
        attr(node, 'class') === 'yyg-promo__prices') {
      const content = node.childNodes[0];
      const raw = content && 'value' in content ? content.value : '';
      const prices: unknown = JSON.parse(raw);
      if (!object(prices)) throw Error('活動資料異常');
      promo = { percent: Number(rate[1].padEnd(2, '0')), prices };
    }
    if (node.tagName === 'form' && feed !== 'yoyogo' && attr(node, 'data-product_id') === wooId[feed]) {
      form = attr(node, 'data-product_variations');
    }
    if (node.tagName !== 'script' || attr(node, 'type') !== 'application/ld+json') continue;
    const text = node.childNodes.map(c => 'value' in c ? c.value : '').join('');
    try {
      const data: unknown = JSON.parse(text);
      if (object(data) && data['@type'] === 'ProductGroup' && String(data.productGroupID) === '9795674046747') group = data;
      for (const m of text.matchAll(/"priceCurrency"\s*:\s*"([^"]+)"/g)) currencies.add(m[1]);
    } catch { /* 略過無法解析的其他結構化資料。 */ }
  }
  if (currencies.size !== 1 || !currencies.has('TWD')) throw Error('無法確認台幣');
  if (rate && !promo) throw Error('缺少活動價表');
  return { group, form, promo };
}

function shopify(group: Json | undefined, supplement: string, promo?: Promotion) {
  if (!Array.isArray(group?.hasVariant)) throw Error('查無指定商品');
  // 商品頁確認幣別、現價和庫存。公開的商品 JSON 只用來交叉核對同一規格的對照價。
  const prices = new Map<number, Json>();
  if (supplement) try {
    const extra = JSON.parse(supplement);
    if (String(extra?.id) === String(group.productGroupID) && Array.isArray(extra.variants)) {
      for (const v of extra.variants) if (v && Number.isSafeInteger(v.id)) prices.set(v.id, v);
    }
  } catch { /* 沒有可核對的劃線價就只列現價。 */ }
  const rows: Quote[] = [];
  const product = new URL(sources.yoyogo);
  for (const variant of group.hasVariant) {
    if (!object(variant) || typeof variant.name !== 'string' || !object(variant.offers)) continue;
    const title = variant.name.split(' - ').at(-1)!;
    const spec = /^eSIM日本【(SOFTBANK原生線路|雙電信5G全網通)】每日([12])GB後降速 \/ ([1-9]\d?)天$/.exec(title);
    const o = variant.offers;
    if (!spec || o.priceCurrency !== 'TWD' || !/^https?:\/\/schema\.org\/InStock$/.test(String(o.availability))) continue;
    if (typeof o.url !== 'string' || !URL.canParse(o.url, product)) continue;
    const url = new URL(o.url, product);
    if (url.origin !== product.origin || url.pathname !== product.pathname || !/^\?variant=\d+$/.test(url.search)) continue;
    const id = Number(url.searchParams.get('variant'));
    if (!/^\d+(\.0+)?$/.test(String(o.price))) continue;
    const price = Number(o.price);
    const v = prices.get(id);
    if (v && (v.available !== true || v.title !== title || v.price !== price * 100)) continue;
    const plan = spec[1].startsWith('SOFT') ? 'soft' : 'dual';
    if (promo) {
      // 直接讀商品頁用來顯示的單件活動價，折數只做一致性檢查，不推算缺失規格或套多件折扣。
      const cents = promo.prices[id];
      if (typeof cents === 'number') rows.push([plan, Number(spec[3]), Number(spec[2]), cents / 100, price, id, promo.percent]);
    } else {
      const compare = typeof v?.compare_at_price === 'number' ? v.compare_at_price / 100 : 0;
      rows.push([plan, Number(spec[3]), Number(spec[2]), price,
        validAmount(compare) && compare > price ? compare : 0, id]);
    }
  }
  return rows;
}

function wooSpec(feed: Feed, a: Json): [Plan, number, number] | null {
  if (Object.keys(a).length !== (feed === 'citi' ? 3 : 2)) return null;
  if (feed === 'fly1' || feed === 'fly2') {
    const gb = feed === 'fly1' ? 1 : 2;
    const d = /^([1-9]\d?)天$/.exec(String(a[flyKeys[1]]));
    return d && a[flyKeys[0]] === '每日' + gb + 'GB' ? ['fly', Number(d[1]), gb] : null;
  }
  const d = /^(1-day|(?:[2-9]|[1-9]\d)-days)$/.exec(String(a.attribute_pa_validity2));
  const data = /^daily([12])gb$/.exec(String(a['attribute_pa_data-type']));
  if (!d || !data) return null;
  const days = parseInt(d[1], 10), gb = Number(data[1]);
  if (feed === 'momo') return ['four', days, gb];
  const line = String(a.attribute_pa_carrier);
  for (const key of Object.keys(carriers) as (keyof typeof carriers)[]) {
    if (line === carriers[key] || line === encodeURIComponent(carriers[key]).toLowerCase()) return [key, days, gb];
  }
  return null;
}

function woo(feed: Feed, form?: string) {
  if (!form) throw Error('找不到指定商品的選項');
  const variants: unknown = JSON.parse(form);
  if (!Array.isArray(variants)) throw Error('無法確認規格');
  const rows: Quote[] = [];
  for (const v of variants) {
    if (!object(v) || !object(v.attributes) || v.min_qty !== 1 || v.is_in_stock !== true ||
        v.is_purchasable !== true || v.variation_is_active !== true || v.variation_is_visible !== true) continue;
    const spec = wooSpec(feed, v.attributes);
    const price = v.display_price, regular = v.display_regular_price;
    if (!spec || typeof price !== 'number' || typeof v.price_html !== 'string') continue;
    // 除了整頁的 TWD，逐格確認幣別。缺貨、外幣和最低起價都不補值。
    const display = v.price_html.replace(/&#0*(78|84|36);/g, (_, n) => String.fromCharCode(Number(n)));
    if (!display.includes('NT$')) continue;
    const sale = typeof regular === 'number' && validAmount(regular) && regular > price &&
      /<del\b/.test(display) && /<ins\b/.test(display);
    rows.push([...spec, price, sale && typeof regular === 'number' ? regular : 0]);
  }
  return rows;
}

export function parsePrices(feed: Feed, html: string, supplement = ''): Quote[] {
  const { form, group, promo } = selectProduct(html, feed);
  const rows = feed === 'yoyogo' ? shopify(group, supplement, promo) : woo(feed, form);
  const unique = new Map<string, Quote | null>();
  for (const row of rows) {
    if (!validQuote(row, feed)) continue;
    const key = row.slice(0, 3).join('/');
    unique.set(key, unique.has(key) ? null : row);
  }
  return [...unique.values()].filter((r): r is Quote => !!r)
    .sort((a, b) => a[1] - b[1] || a[2] - b[2] || (a[0] < b[0] ? -1 : 1));
}

type Reader = (url: string) => Promise<string>;
export class SourceUnavailable extends Error {}

async function readPage(url: string, timeout = 18_000) {
  // 呼叫端僅傳固定白名單。禁止重新導向，限制下載大小和等待時間。
  try {
    const r = await fetch(url, {
      redirect: 'manual', signal: AbortSignal.timeout(timeout),
      headers: { 'User-Agent': 'PromoCodeAsia/1.0 (+https://promocodeasia.com/about/)', 'Accept-Language': 'zh-TW,zh;q=0.9' },
    });
    if (r.status === 404 || r.status === 410 || (r.status >= 300 && r.status < 400)) return '';
    if (r.status !== 200 || !r.body) throw new SourceUnavailable('HTTP ' + r.status);
    const reader = r.body.getReader();
    const decoder = new TextDecoder();
    let html = '', length = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      length += value.byteLength;
      if (length > 3_000_000) { await reader.cancel(); return ''; }
      html += decoder.decode(value, { stream: true });
    }
    return html + decoder.decode();
  } catch (e) {
    if (e instanceof SourceUnavailable) throw e;
    throw new SourceUnavailable('連線失敗');
  }
}

function recent(batch: Batch | undefined, feed: Feed, now: number): Batch | undefined {
  if (!batch || !validAge(batch.at, now) || !Array.isArray(batch.rows) || !batch.rows.length ||
    batch.rows.length > 200 || !batch.rows.every(r => validQuote(r, feed))) return;
  return { at: batch.at, rows: batch.rows, cached: true };
}

// 只在商家連線失敗時讀上一版正式頁，沿用原查價時間。不能因每天重建而替舊價續期。
export function previousBook(html: string): Book {
  for (const node of elements(parse(html))) {
    if (node.tagName !== 'section' || attr(node, 'id') !== 'japan-compare') continue;
    const data: unknown = JSON.parse(attr(node, 'data-quotes') || '{}');
    if (object(data)) return data as Book;
  }
  throw Error('上一版未含報價');
}

export async function refreshPrices(previous: Book = {}, read: Reader = readPage, now = Date.now,
  lastPublished?: () => Promise<Book>): Promise<Book> {
  let last: Promise<Book> | undefined;
  const results = await Promise.all(feeds.map(async feed => {
    try {
      const url = sources[feed];
      const [html, extra] = await Promise.all([
        read(url), feed === 'yoyogo' ? read(url + '.js').catch(() => '') : '',
      ]);
      const rows = parsePrices(feed, html, extra);
      if (!rows.length) return;
      return { at: now(), rows };
    } catch (error) {
      // 只有短暫連線異常可顯示上次查價，幣別、商品結構或在售狀態有變時不得復活舊價。
      if (error instanceof SourceUnavailable) {
        if (lastPublished) last ??= lastPublished().catch(() => previous);
        const fallback = last ? await last : previous;
        return recent(fallback[feed], feed, now());
      }
    }
  }));
  const result: Book = {};
  feeds.forEach((key, i) => { if (results[i]) result[key] = results[i]; });
  return result;
}

export async function buildPrices(snapshot: Book): Promise<Book> {
  const production = process.env.CF_PAGES === '1' && process.env.CF_PAGES_BRANCH === 'master';
  if (!production && process.env.ESIM_FETCH !== '1') return snapshot;
  const book = await refreshPrices(snapshot, readPage, Date.now, production ?
    async () => previousBook(await readPage('https://promocodeasia.com/esim/', 4500)) : undefined);
  for (const key of feeds) {
    const batch = book[key];
    console.log('[eSIM]', key, batch ? (batch.cached ? '上次查價' : '本次查價') : '不列價', batch?.rows.length ?? 0);
  }
  return book;
}
