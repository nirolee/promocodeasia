import { daysSince, STALE_AFTER_DAYS, todayTW } from './codes.ts';

export const DJB = {
  product: 'https://djbcard.com/product/japan-esim-series/?djb-lang=zh_TW',
  pointsChecked: '2026-12-26',
  fubon: {
    terms: 'https://cardpromote.taipeifubon.com.tw/promotion/Detail?sn=C000299',
    checked: '2026-12-26',
    starts: '2026-02-15',
    ends: '2026-12-31',
  },
} as const;

export function djbRules(day = todayTW()) {
  const recent = (checked: string) => checked <= day && daysSince(checked, day) <= STALE_AFTER_DAYS;
  const bank = DJB.fubon;
  return {
    coupon: recent(bank.checked) && bank.starts <= day && day <= bank.ends,
    points: recent(DJB.pointsChecked),
  };
}

export type DjbOrder = { price: string; points: string; other: string; coupon: boolean; days?:string; early?:string; fee?:string };
export type DjbField = Exclude<keyof DjbOrder, 'coupon'>;

function amount(input: string) {
  const value = input.normalize('NFKC').trim();
  if (!value) return null;
  if (!/^(?:\d{1,6}|\d{1,3},\d{3})$/.test(value)) return NaN;
  return Number(value.replace(',', ''));
}

const numberFormat = new Intl.NumberFormat('zh-TW', { maximumFractionDigits: 2 });
const money = (n: number) => 'NT$' + numberFormat.format(n);

export function estimateDjb(order: DjbOrder, day = todayTW()) {
  const rules = djbRules(day);
  const price = amount(order.price);
  const available = amount(order.points) ?? 0;
  const early = amount(order.early ?? '');
  const days = amount(order.days ?? '');
  const fee = amount(order.fee ?? '') ?? 0;
  const quote = amount(order.other);
  const other = quote === null ? null : quote + fee;
  if (days !== null && (!Number.isInteger(days) || days < 1 || days > 365)) return {field:'days',error:'上網天數請填 1 到 365 的整數。'} as const;
  if (Number.isNaN(early)) return {field:'early',error:'早鳥或會員價請填台幣整數，或留空。'} as const;
  if (Number.isNaN(fee)) return {field:'fee',error:'另收手續費請填 0 至 999,999 元的整數。'} as const;
  if (fee && quote === null) return {field:'fee',error:'請先填粉絲連結或其他平台的折後價。若已含手續費，請留空或填 0。'} as const;
  if (price === 0 || Number.isNaN(price)) return { field: 'price', error: '折扣前原價限 1 至 999,999 元的整數。若只有早鳥價，原價請留空。' } as const;
  if (Number.isNaN(available)) return { field: 'points', error: '請填 0 至 999,999 的整數，或留空。' } as const;
  if (Number.isNaN(other)) return { field: 'other', error: '請填其他方案的整數金額，限 0 至 999,999 元，或留空。' } as const;
  if (price === null && (available > 0 || (order.coupon && rules.coupon))) {
    return { field: 'price', error: '比較折抵或用券需要 DJB 原價，不會從早鳥價再扣一次。' } as const;
  }
  if (price === null && early === null) {
    return { field: 'price', error: '請填 DJB 早鳥或會員價，或填入 DJB 原價。' } as const;
  }
  if (price === null && other === null) {
    return { field: 'other', error: '請再填粉絲連結或其他平台的折後價，或用 DJB 原價和早鳥價比較。' } as const;
  }

  // 兩個含折扣的報價可以直接比較，不補一個假原價，也不從折後金額扣點。
  const voucher = price !== null && order.coupon && rules.coupon ? price * 9 / 10 : null;
  const used = Math.min(price ?? 0, available);
  const redeemed = price !== null && used ? price - used : null;
  const direct = Math.min(...[price, voucher, redeemed, early].filter((n): n is number => n !== null));
  const total = Math.min(direct, other ?? direct);
  const units = rules.points ? numberFormat.format(used) + ' 點' : money(used) + ' 折抵金';
  const pointsLabel = rules.points ? '點數' : '折抵金';
  const retain = '保留' + pointsLabel;
  let advice = '暫按原價計算，可再填其他方案的結帳價比較。';
  if (other !== null && other < direct) {
    advice = '連結報價比 DJB 少付 ' + money(direct - other) + '。若規格相同，請回原連結確認折扣仍在。';
  } else if (other === direct) {
    advice = redeemed === direct && voucher !== direct && early !== direct
      ? '兩邊同價，選其他方案可' + retain + '。'
      : '兩邊實付相同，再比較熱點分享、限速和退費條件。';
  } else if (early === direct) {
    advice = '早鳥或會員價已含折扣，不再疊券或扣點。' + (other !== null ? '比連結報價少付 ' + money(other-direct) + '。' : '比原價少付 ' + money((price ?? direct)-direct) + '。');
  } else if (voucher === direct && price !== null) {
    advice = redeemed === voucher
      ? '用券和' + pointsLabel + '同價，建議用券' + retain + '。'
      : '用富邦 9 折券，比' + (redeemed === null ? '原價' : '用' + pointsLabel) + '少付 ' + money((redeemed ?? price) - direct) + '。';
  } else if (redeemed === direct && price !== null) {
    advice = '使用 ' + units + '，比' + (voucher === null ? '原價' : '用券') + '少付 ' + money((voucher ?? price) - direct) + '。';
    if (available > price) advice += '最多折至零元。';
  } else if (other !== null) {
    advice = 'DJB 原價比連結報價少付 ' + money(other - direct) + '。';
  }
  const gap = other === null ? 0 : Math.abs(Math.round((direct - other) * 10)) / 10;
  const perDay = days && gap ? (gap / days < .01 ? ' · 每天省不到 NT$0.01' : ' · 每天約省 ' + money(gap / days)) : '';
  const comparison = other === null ? '' : direct === other ? '兩邊同價'
    : (direct < other ? 'DJB' : '連結報價') + ' 省 ' + money(gap) + perDay;

  const rows = [
    { label: 'DJB 原價', value: price },
    { label: '富邦 9 折券', value: voucher },
    { label: rules.points ? '用 ' + units : '使用折抵金', value: redeemed },
    { label: 'DJB 早鳥或會員價', value: early },
    { label: fee ? '連結價（含手續費 ' + money(fee) + '）' : '連結或其他平台', value: other },
  ].flatMap(({ label, value }) => value === null ? [] : [{ label, price: money(value), best: value === total }]);

  const daily = days ? days + ' 天 · 平均每天 ' + money(total / days) : '';
  const nextStep = other !== null && other < direct
    ? '請回原連結結帳，確認最後一頁的折扣、手續費與上網規格。'
    : other !== null && direct < other && direct === early
      ? '結帳請選早鳥或會員價，確認折扣已套用，不再疊券或扣點。'
      : advice;
  return { total: money(total), daily, rows, advice, nextStep, comparison, matched: price === null ? undefined : direct < price } as const;
}

export function djbLinkExample() {
  const result = estimateDjb({ price: '', early: '515', other: '510', fee: '30', days: '5', points: '', coupon: false });
  if ('error' in result) throw new Error(result.error);
  return result;
}

export function djbExample(day = todayTW(), coupon = true) {
  const result = estimateDjb({ price: '600', points: '80', coupon, other: '' }, day);
  if ('error' in result) throw new Error(result.error);
  return result;
}
