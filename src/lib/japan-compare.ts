import { compareJapan, maxAge, sources, type Book } from './japan-esim.ts';
import { watchField } from './estimate-events.ts';

function metric(name: 'esim_compare_view' | 'esim_compare_change' | 'esim_compare_expand') {
  const g = (window as Window & { gtag?: (...args: unknown[]) => void }).gtag;
  try { g?.('event', name, { region: 'TW', placement: 'japan_compare' }); }
  catch { /* 即使統計被封鎖，仍可比價。 */ }
}

export function startComparison(root: HTMLElement) {
  const book: Book = JSON.parse(root.dataset.quotes!);
  const find = <T extends HTMLElement = HTMLElement>(selector: string) => root.querySelector<T>(selector)!;
  const other = find<HTMLSelectElement>('#jp-more-days');
  const arrival = find<HTMLInputElement>('#jp-arrival');
  const expand = find<HTMLButtonElement>('#jp-expand');
  const list = find('#jp-list');
  const rows = [...list.querySelectorAll('li')];
  const dayKeys = [...root.querySelectorAll<HTMLButtonElement>('button[data-days]')];
  const gbKeys = [...root.querySelectorAll<HTMLButtonElement>('button[data-gb]')];
  let days = 5, gb = 1, all = false;
  let viewed = false, changed = false, expanded = false;
  let stop = () => {};
  let timer: number | undefined;
  let validUntil = Infinity;

  function view() {
    if (viewed || document.hidden || !list.querySelector('li:not([hidden]):not(.cached)')) return;
    viewed = true;
    stop();
    metric('esim_compare_view');
  }

  function render() {
    const now = Date.now();
    const result = compareJapan(book, days, gb, arrival.checked, now);
    const more = result.offers.filter(o => o.alternative).length;
    for (const btn of dayKeys) btn.setAttribute('aria-pressed', String(Number(btn.dataset.days) === days));
    for (const btn of gbKeys) btn.setAttribute('aria-pressed', String(Number(btn.dataset.gb) === gb));
    other.value = dayKeys.some(btn => Number(btn.dataset.days) === days) ? '' : String(days);
    other.classList.toggle('chosen', !!other.value);
    find('[data-spec]').textContent = result.summary;
    find('.eyebrow').textContent = result.summary;
    find('#jp-title').textContent = result.headline;
    find('[data-status]').textContent = result.status;
    find('[data-date]').hidden = !result.checked;
    find('time').textContent = result.checked;
    expand.hidden = more === 0;
    expand.setAttribute('aria-expanded', String(all));
    expand.textContent = all ? '每店只看最低價' : '另有 ' + more + ' 條線路 ＋';
    find('[data-empty]').hidden = !!result.offers.length;
    find<HTMLAnchorElement>('[data-empty] [data-brand="flysim"]').href = gb === 1 ? sources.fly1 : sources.fly2;

    rows.forEach((row, i) => {
      const offer = result.offers[i];
      const link = row.querySelector('a')!;
      row.hidden = !offer || (offer.alternative && !all);
      if (!offer) {
        link.removeAttribute('href');
        link.removeAttribute('aria-label');
        delete link.dataset.brand;
        delete row.dataset.plan;
        row.querySelectorAll('[data-jp-price], [data-jp-daily], [data-badge], del').forEach(n => n.textContent = '');
        return;
      }
      row.dataset.plan = offer.plan;
      row.classList.toggle('best', offer.cheapest);
      row.classList.toggle('cached', offer.cached);
      row.querySelector('[data-shop]')!.textContent = offer.name;
      row.querySelector('[data-line]')!.textContent = offer.line;
      row.querySelector('[data-badge]')!.textContent = offer.label;
      row.querySelector('[data-clock]')!.textContent = offer.clock;
      row.querySelector('[data-after]')!.textContent = offer.after;
      row.querySelector('[data-jp-price]')!.textContent = offer.total;
      row.querySelector('[data-jp-daily]')!.textContent = offer.daily;
      row.querySelector<HTMLElement>('.was')!.hidden = !offer.regular;
      row.querySelector('[data-before]')!.textContent = offer.before;
      row.querySelector('del')!.textContent = offer.original;
      link.dataset.brand = offer.brand;
      link.href = offer.href;
      link.setAttribute('aria-label', offer.title);
      row.querySelector('[data-action]')!.textContent = offer.action;
    });

    // 一直開著頁面或從瀏覽器返回，也要在過期時重新比較，不能只在載入時檢查。
    window.clearTimeout(timer);
    validUntil = Math.min(...result.offers.map(o => o.at + maxAge));
    if (Number.isFinite(validUntil)) timer = window.setTimeout(render, Math.max(1, validUntil - now + 5));
  }

  function change(e: Event) {
    all = false;
    render();
    if (!e.isTrusted || document.hidden || changed) return;
    view();
    changed = true;
    metric('esim_compare_change');
  }
  for (const btn of dayKeys) btn.addEventListener('click', e => {
    if (days !== Number(btn.dataset.days)) { days = Number(btn.dataset.days); change(e); }
  });
  for (const btn of gbKeys) btn.addEventListener('click', e => {
    if (gb !== Number(btn.dataset.gb)) { gb = Number(btn.dataset.gb); change(e); }
  });
  other.addEventListener('change', e => {
    if (other.value) { days = Number(other.value); change(e); }
  });
  // checkbox.click() 觸發的 change 也可能被瀏覽器視為可信，直接看啟動時的 click。
  arrival.addEventListener('click', change);
  expand.addEventListener('click', e => {
    all = !all;
    render();
    if (all && e.isTrusted && !document.hidden && !expanded) {
      view();
      expanded = true;
      metric('esim_compare_expand');
    }
  });
  function beforeVisit(e: MouseEvent) {
    if (!(e.target instanceof Element) || !e.target.closest('a[href]')) return;
    if (Date.now() >= validUntil) {
      e.preventDefault();
      render();
    } else if (e.isTrusted && !e.defaultPrevented && e.button === (e.type === 'auxclick' ? 1 : 0)) view();
  }
  list.addEventListener('click', beforeVisit);
  list.addEventListener('auxclick', beforeVisit);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) render(); });
  window.addEventListener('pageshow', render);
  window.addEventListener('pagehide', () => window.clearTimeout(timer));
  render();
  find('[data-filters]').hidden = false;
  stop = watchField(rows[0].querySelector('[data-jp-price]')!, view);
}
