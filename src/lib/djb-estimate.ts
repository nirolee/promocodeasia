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
  if (Number.isNaN(fee) || (fee && quote === null)) return {field:'fee',error:'請先填其他平台報價，手續費限非負整數。'} as const;
  if (!price) return { field: 'price', error: '請填折扣前的原價，限 1 至 999,999 元的整數。' } as const;
  if (Number.isNaN(available)) return { field: 'points', error: '請填 0 至 999,999 的整數，或留空。' } as const;
  if (Number.isNaN(other)) return { field: 'other', error: '請填其他方案的整數金額，限 0 至 999,999 元，或留空。' } as const;

  // 都從原價分開算。整元乘 9 再除以 10，與點數比較時不先四捨五入。
  const voucher = order.coupon && rules.coupon ? price * 9 / 10 : null;
  const used = Math.min(price, available);
  const redeemed = used ? price - used : null;
  const direct = Math.min(price, voucher ?? price, redeemed ?? price, early ?? price);
  const total = Math.min(direct, other ?? price);
  const units = rules.points ? numberFormat.format(used) + ' 點' : money(used) + ' 折抵金';
  const pointsLabel = rules.points ? '點數' : '折抵金';
  const retain = '保留' + pointsLabel;
  let advice = '暫按原價計算，可再填其他方案的結帳價比較。';
  if (other !== null && other < direct) {
    advice = '其他方案比 DJB 少付 ' + money(direct - other) + '。請確認天數、流量和限速相同。';
  } else if (other === direct) {
    advice = redeemed === direct && voucher !== direct
      ? '兩邊同價，選其他方案可' + retain + '。'
      : '兩邊實付相同，再比較熱點分享、限速和退費條件。';
  } else if (early === direct) {
    advice = '早鳥或會員價已含折扣，不再疊券或扣點。' + (other !== null ? '比其他平台少付 ' + money(other-direct) + '。' : '比原價少付 ' + money(price-direct) + '。');
  } else if (voucher === direct) {
    advice = redeemed === voucher
      ? '用券和' + pointsLabel + '同價，建議用券' + retain + '。'
      : '用富邦 9 折券，比' + (redeemed === null ? '原價' : '用' + pointsLabel) + '少付 ' + money((redeemed ?? price) - direct) + '。';
  } else if (redeemed === direct) {
    advice = '使用 ' + units + '，比' + (voucher === null ? '原價' : '用券') + '少付 ' + money((voucher ?? price) - direct) + '。';
    if (available > price) advice += '最多折至零元。';
  } else if (other !== null) {
    advice = 'DJB 原價比其他方案少付 ' + money(other - price) + '。';
  }

  const rows = [
    { label: 'DJB 原價', value: price },
    { label: '富邦 9 折券', value: voucher },
    { label: rules.points ? '用 ' + units : '使用折抵金', value: redeemed },
    { label: 'DJB 早鳥或會員價', value: early },
    { label: fee ? '其他平台含手續費' : '其他方案', value: other },
  ].flatMap(({ label, value }) => value === null ? [] : [{ label, price: money(value), best: value === total }]);

  const daily = days ? days + ' 天 · 平均每天 ' + money(total / days) : '';
  return { total: money(total), daily, rows, advice, matched: direct < price } as const;
}

export function djbExample(day = todayTW(), coupon = true) {
  const result = estimateDjb({ price: '600', points: '80', coupon, other: '' }, day);
  if ('error' in result) throw new Error(result.error);
  return result;
}
