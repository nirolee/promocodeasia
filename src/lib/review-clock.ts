import { dateState, todayTW, weekdayTW, type ReviewState, type reviewDates } from './codes';

type Dates = ReturnType<typeof reviewDates>;
let day = '';

export function canCopy(btn: HTMLElement) {
  const card = btn.closest<HTMLElement>('[data-review-dates]');
  return !btn.closest('[hidden]') && (!card || dateState(JSON.parse(card.dataset.reviewDates!), todayTW()) === 'reviewed');
}

function refresh() {
  const today = todayTW();
  if (day === today) return;
  day = today;
  document.querySelectorAll<HTMLElement>('[data-review-date]').forEach(node => { node.textContent = today; });
  for (const summary of document.querySelectorAll<HTMLElement>('[data-review-groups]')) {
    const totals = { reviewed: 0, pending: 0, expired: 0, soldOut: 0 };
    const batches = JSON.parse(summary.dataset.reviewGroups!) as [Dates, number][];
    for (const [dates, n] of batches) totals[dateState(dates, today)] += n;
    for (const chip of summary.querySelectorAll<HTMLElement>('[data-count]')) {
      const key = chip.dataset.count as ReviewState;
      chip.querySelector('b')!.textContent = String(totals[key]);
      chip.hidden = summary.dataset.compact === '1' && key !== 'reviewed' && !totals[key];
      chip.className = 'pill ' + (key === 'reviewed' && totals[key] ? 'pill-ok' : key === 'pending' && totals[key] ? 'pill-warn' : 'pill-none');
    }
  }
  for (const node of document.querySelectorAll<HTMLElement>('[data-review-any]')) {
    const dates = JSON.parse(node.dataset.reviewAny!) as Dates[];
    node.hidden = !dates.some(d => dateState(d, today) === 'reviewed');
  }
  for (const item of document.querySelectorAll<HTMLElement>('[data-review-dates]')) {
    const state = dateState(JSON.parse(item.dataset.reviewDates!), today);
    item.hidden = state !== (item.dataset.showState || 'reviewed') ||
      (item.dataset.weekday !== undefined && Number(item.dataset.weekday) !== weekdayTW(today));
    const copy = item.querySelector<HTMLButtonElement>('.copybtn');
    if (copy) copy.hidden = item.hidden;
  }
  for (const el of document.querySelectorAll<HTMLElement>('[data-review-section]')) {
    const any = !!el.querySelector('[data-review-dates]:not([hidden])');
    const empty = el.querySelector<HTMLElement>('[data-review-empty]');
    if (empty) empty.hidden = any;
    else el.hidden = !any;
  }
  for (const stale of document.querySelectorAll<HTMLElement>('[data-as-of]')) {
    stale.hidden = stale.dataset.asOf !== today;
  }
  document.dispatchEvent(new CustomEvent('review-date-changed'));
}

export function startReviewClock() {
  if (!document.querySelector('[data-review-groups], [data-review-dates], [data-review-any], [data-as-of], [data-review-date]')) return;
  refresh();
  window.addEventListener('pageshow', refresh);
  document.addEventListener('visibilitychange', refresh);
  // 台北和香港均为 UTC+8。保留标签页过夜时也重新判断，复制时另做一次即时检查。
  function atMidnight() {
    const delay = Date.parse(todayTW() + 'T00:00:00+08:00') + 86400000 - Date.now();
    window.setTimeout(() => { refresh(); atMidnight(); }, Math.max(1000, delay + 100));
  }
  atMidnight();
}
