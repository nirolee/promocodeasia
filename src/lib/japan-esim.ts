/** 日本計日型 eSIM。商家資料只提供數字，品牌、規格名稱和網址由本站控制。 */
export const sources = {
  yoyogo: 'https://yoyogoshop.com/products/日本esim-5g每日限定流量型',
  citi: 'https://citimobi.com.tw/product/日本esim-推薦-吃到飽-5g/',
  momo: 'https://www.momobi.com.tw/product/日本esim-四電信-全網通-收訊最強/',
  fly1: 'https://flysim.tw/product/【日租型-每日1gb】日本原生esim高速上網超輕量/',
  fly2: 'https://flysim.tw/product/【日租型-每日2gb】日本esim高速上網輕量方案/',
};
export type Feed = keyof typeof sources;
export const feeds = Object.keys(sources) as Feed[];
const arrival = '抵達連網起算，台灣時間 23:59 算一天';
const citi = { brand: 'citimobi', name: 'Citimobi', clock: arrival, after: '用完降速，隔天恢復' };
const yoyo = { brand: 'yoyogo', name: 'YOYOGO 悠遊購', after: '用完降至 128 kbps' };
export const plans = {
  soft: { ...yoyo, line: 'SoftBank 原生', clock: '掃碼起算，日本時間 23:59 算一天' },
  dual: { ...yoyo, line: '雙電信 5G 全網通', clock: '掃碼起算，台灣時間 23:59 算一天', after: '用完降至 128 kbps，無法用 TikTok 與 ChatGPT' },
  citySoft: { ...citi, line: 'SoftBank 原生' },
  cityDocomo: { ...citi, line: 'Docomo 原生' },
  cityMulti: { ...citi, line: '全網多電信' },
  four: { brand: 'momobi', name: 'momobi 網遊', line: '四電信全網通', clock: arrival, after: '用完降至 384 kbps' },
  fly: { brand: 'flysim', name: 'FLYSIM 飛宇', line: '日租型自動選網', clock: '抵達後起算，台灣時間 23:59 算一天', after: '用完降至 128 kbps' },
};
export type Plan = keyof typeof plans;
export const planIds = Object.keys(plans) as Plan[];
export type Quote = [plan: Plan, days: number, gb: number, price: number, regular: number, variant?: number, percent?: number];
export interface Batch { at: number; rows: Quote[]; cached?: boolean; catalog?: boolean }
export type Book = Partial<Record<Feed, Batch>>;
export const maxAge = 36 * 60 * 60 * 1000;
export const validAge = (at: number, now: number) =>
  Number.isSafeInteger(at) && at <= now + 5 * 60_000 && now < at + maxAge;
export const validAmount = (n: number) => Number.isSafeInteger(n) && n > 0 && n <= 50_000;

export const carriers = { citySoft: 'softbank', cityDocomo: 'docomo-2', cityMulti: '全網-多電信' };
export const flyKeys = ['日租型方案點選方案標籤後再選擇天數', '天數']
  .map(k => 'attribute_' + encodeURIComponent(k).toLowerCase());

export function feedFor(plan: Plan, gb: number): Feed {
  if (plan === 'fly') return gb === 1 ? 'fly1' : 'fly2';
  if (plan === 'four') return 'momo';
  if (Object.hasOwn(carriers, plan)) return 'citi';
  return 'yoyogo';
}

export function validQuote(row: Quote, feed: Feed) {
  if (!Array.isArray(row)) return false;
  const [plan, days, gb, price, regular, id, percent] = row;
  return planIds.includes(plan) && feed === feedFor(plan, gb) &&
    (gb === 1 || gb === 2) && Number.isInteger(days) && days >= 1 && days <= 30 &&
    validAmount(price) && (regular === 0 || (validAmount(regular) && regular > price)) &&
    (feed === 'yoyogo' ? Number.isSafeInteger(id) && id! > 0 && (row.length === 6 ||
      (row.length === 7 && Number.isInteger(percent) && percent! > 0 && percent! < 100 &&
        Math.round(regular * percent! / 100) === price)) : row.length === 5);
}

export function productLink([plan, days, gb, , , id]: Quote) {
  const feed = feedFor(plan, gb);
  const u = new URL(sources[feed]);
  if (feed === 'yoyogo') {
    u.searchParams.set('variant', String(id));
  } else if (plan === 'fly') {
    // WooCommerce 的自訂中文欄位名本身是百分比編碼，URLSearchParams 再編碼一次。
    u.searchParams.set(flyKeys[0], '每日' + gb + 'GB');
    u.searchParams.set(flyKeys[1], days + '天');
  } else {
    u.searchParams.set('attribute_pa_validity2', days === 1 ? '1-day' : days + '-days');
    u.searchParams.set('attribute_pa_data-type', 'daily' + gb + 'gb');
    if (feed === 'citi') u.searchParams.set('attribute_pa_carrier', carriers[plan as keyof typeof carriers]);
  }
  return u.href;
}

const twTime = new Intl.DateTimeFormat('zh-TW', {
  timeZone: 'Asia/Taipei', year: 'numeric', month: '2-digit', day: '2-digit',
  hourCycle: 'h23', hour: '2-digit', minute: '2-digit',
});
export const checkedTime = (at: number) => twTime.format(new Date(at));
export const money = (amount: number) => 'NT$' + amount.toLocaleString('en-US', { maximumFractionDigits: 1 });

export function compareJapan(book: Book, days: number, gb: number, arrivalOnly: boolean, now: number) {
  const offers = feeds.flatMap(feed => {
    const batch = book[feed];
    if (!batch || !validAge(batch.at, now) || (arrivalOnly && feed === 'yoyogo')) return [];
    return batch.rows.filter(r => validQuote(r, feed) && r[1] === days && r[2] === gb)
      .map(r => ({
        ...plans[r[0]], plan: r[0], price: r[3], regular: r[4], href: productLink(r),
        at: batch.at, cached: !!batch.cached, rate: r[6],
      }));
  });
  // 查價失敗時的歷史資料不參加本次排名，也不覆蓋已售罄的回應。
  offers.sort((a, b) => Number(a.cached) - Number(b.cached) || a.price - b.price ||
    planIds.indexOf(a.plan) - planIds.indexOf(b.plan));
  const live = offers.filter(o => !o.cached);
  const shops = new Set(live.map(o => o.brand)).size;
  const best = shops >= 2 ? live[0].price : null;
  const listed = new Set<string>();
  const summary = days + ' 天 · 每日 ' + gb + ' GB' + (arrivalOnly ? ' · 抵達起算' : '');
  const status = live.length ? shops + ' 家商店，' + live.length + ' 個方案' :
    offers.length ? '僅有上次查價，暫不排名' : '暫無符合條件的報價';
  return {
    summary, status, shops, best,
    headline: best ? '單張最低 ' + money(best) : shops === 1 ? '僅一家報價' : '暫無最新報價',
    checked: live.length ? checkedTime(Math.min(...live.map(o => o.at))) : '',
    offers: offers.map(o => {
      const alternative = listed.has(o.brand);
      listed.add(o.brand);
      return {
        ...o, alternative,
        cheapest: !o.cached && o.price === best,
        label: o.cached ? '上次查價 ' + checkedTime(o.at) :
          best === null ? '僅一家報價' : o.price === best ? '本次最低' : '多 ' + money(o.price - best),
        daily: '每天約 ' + money(o.price / days),
        total: money(o.price),
        original: o.regular ? money(o.regular) : '',
        before: o.rate ? (o.rate % 10 ? o.rate : o.rate / 10) + ' 折前' : '官網劃線價',
        action: o.cached ? '核對現價' : o.regular ? '查看特價' : '查看方案',
        title: '前往 ' + o.name + ' 查看日本 ' + days + ' 天、每日 ' + gb + ' GB ' + o.line + '方案，' + money(o.price) + '（另開視窗）',
      };
    }),
  };
}
