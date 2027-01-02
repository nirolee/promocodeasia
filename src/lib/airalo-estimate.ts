import { cents } from './savings.mjs';
import { daysSince, STALE_AFTER_DAYS } from './codes.ts';

// 只核对公开的计算规则。是否可用、是否有名额仍由结账页判断。
export function canExplainCap(checked: string, end: string, today: string) {
  return checked <= today && today <= end && daysSince(checked, today) <= STALE_AFTER_DAYS;
}

const usd = new Intl.NumberFormat('zh-TW', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const amount = (n: number) => 'US$' + usd.format(n / 100);

export function estimateAiralo(raw: string) {
  const price = cents(raw);
  if (price === null) return null;
  // 按折抵金额四舍五入到美分。是否达到上限用未舍入的值判断。
  const nominal = Math.round(price * 15 / 100);
  const saving = Math.min(nominal, 300);
  const capped = price * 15 >= 300 * 100;
  return {
    original: amount(price),
    nominal: amount(nominal),
    total: amount(price - saving),
    saving: amount(saving),
    capped,
    hint: capped ? '已達上限，不必為了折扣加購。'
      : saving === 0 ? '折抵金額四捨五入後不到 1 美分。'
      : '只買需要的流量，不必為了折扣多花錢。',
  };
}
