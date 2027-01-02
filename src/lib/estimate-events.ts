/** 只传工具名、步骤与既有匹配标记。这里不读取表单值、报价或日期。 */
type Brand = 'discount' | 'djb' | 'agoda' | 'iherb' | 'airalo';
type Step = 'estimate_view' | 'estimate_start' | 'estimate_error' | 'estimate_complete';
type Send = (step: Step, matched?: boolean) => void;

// 每个表单独立计数。重算可以产生新结果，曝光、开始、出错则每次打开页面各一次。
export function estimateSteps(send: Send) {
  let viewed = false, started = false, failed = false, completed = false;
  function view() {
    if (viewed) return;
    viewed = true;
    send('estimate_view');
  }
  function start() {
    view();
    if (started) return;
    started = true;
    send('estimate_start');
  }
  function submit(valid: boolean, matched?: boolean) {
    start();
    if (!valid) {
      completed = false;
      if (!failed) send('estimate_error');
      failed = true;
    } else if (!completed) {
      completed = true;
      send('estimate_complete', matched);
    }
  }
  return {
    view, start, submit,
    reset() { completed = false; },
    get completed() { return completed; },
  };
}

// 观察首个输入框，避免把长表单的页首标题或后台标签页当成实际曝光。
function watchField(input: HTMLInputElement, view: () => void) {
  if (typeof IntersectionObserver !== 'function') return () => {};
  let timer: number | undefined;
  function cancel() {
    window.clearTimeout(timer);
    timer = undefined;
  }
  const observer = new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (entry.intersectionRatio < 0.5 || !entry.isIntersecting || document.hidden) cancel();
      else if (timer === undefined) timer = window.setTimeout(() => {
        cancel();
        if (!document.hidden && input.getClientRects().length) view();
      }, 1000);
    }
  }, { threshold: 0.5 });
  function pause() { cancel(); observer.disconnect(); }
  function resume() {
    pause();
    if (!document.hidden) observer.observe(input);
  }
  document.addEventListener('visibilitychange', resume);
  window.addEventListener('pagehide', pause);
  window.addEventListener('pageshow', resume);
  resume();
  return () => {
    pause();
    document.removeEventListener('visibilitychange', resume);
    window.removeEventListener('pagehide', pause);
    window.removeEventListener('pageshow', resume);
  };
}

export function trackEstimate(form: HTMLFormElement, brand: Brand, placement: () => string) {
  const steps = estimateSteps((step, matched) => {
    if (step === 'estimate_view') stopWatching();
    const tag = (window as Window & { gtag?: (...args: unknown[]) => void }).gtag;
    try {
      tag?.('event', step, {
        brand, placement: placement(),
        // 美元上限是算法示例，不能据此推断用户地区或可兑换资格。
        ...(brand !== 'airalo' && { region: 'TW' }),
        ...(typeof matched === 'boolean' && { matched }),
      });
    } catch { /* 统计不影响试算。 */ }
  });
  const stopWatching = watchField(form.querySelector('input')!, steps.view);

  // requestSubmit() 也会产生受信任的 submit，要求先有按钮或键盘操作。
  let activated = false;
  function activate(e: Event) {
    activated = e.isTrusted;
    window.setTimeout(() => { activated = false; }, 0);
  }
  form.addEventListener('click', e => {
    if ((e.target as Element).closest('button[type=submit]')) activate(e);
  }, true);
  form.addEventListener('keydown', e => { if (e.key === 'Enter') activate(e); }, true);
  return {
    reset: steps.reset,
    get completed() { return steps.completed; },
    edit(e: Event) {
      steps.reset();
      if (e.isTrusted && !document.hidden && !form.hidden) steps.start();
    },
    submit(e: SubmitEvent, valid: boolean, matched?: boolean) {
      if (activated && e.isTrusted && !document.hidden && !form.hidden) steps.submit(valid, matched);
      activated = false;
    },
  };
}
