import type { Code } from '../data/brands';
import { reviewState, todayTW } from './codes.ts';

export type Order = { amount: string; customer: 'new' | 'returning'; payment: 'card' | 'other' | 'unknown' };

/** 只计算有结构化条件的台湾条款。未列出支付限制时，不推定某种卡一定适用。 */
export function estimate(codes: Code[], order: Order, today = todayTW()) {
  const valid = /^\d{1,7}$/.test(order.amount) && Number(order.amount) > 0;
  if (!valid) return { error: '請填寫 1 至 9,999,999 的整數金額。', rows: [] };
  const amount = Number(order.amount);
  const rows = codes
    .filter(c => c.region === 'TW' && reviewState(c, today) === 'reviewed'
      && c.estimatePercent !== undefined && c.estimatePercent > 0 && c.estimatePercent <= 100)
    .map(c => {
      const reason = c.customer === '新客' && order.customer !== 'new' ? '僅限新客首購'
        : c.overAmount !== undefined && amount <= c.overAmount ? `需超過 NT$${c.overAmount.toLocaleString('en-US')}`
        : '';
      // 金额以整元输入，整数百分比乘出的分数精确到百分之一元。
      const saving = reason ? 0 : (amount * c.estimatePercent!) / 100;
      return { code: c.code, reason, saving, total: amount - saving };
    }).sort((a, b) => b.saving - a.saving);
  const paymentNote = order.payment === 'unknown'
    ? '尚未選擇付款方式，請在結帳時檢查商品與支付資格。'
    : `${order.payment === 'card' ? '卡片' : '其他方式'}付款的限制未列明，請在官方結帳頁確認。`;
  return { rows, paymentNote, error: '' };
}
