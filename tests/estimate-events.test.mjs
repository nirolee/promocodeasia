import { test } from 'node:test';
import assert from 'node:assert/strict';
import { estimateSteps } from '../src/lib/estimate-events.ts';

function fixture() {
  const events = [];
  const steps = estimateSteps((name, matched) => events.push([name, matched]));
  return { steps, events, names: () => events.map(([name]) => name) };
}

test('曝光与首次操作去重，预览和重置不算完成', () => {
  const { steps, names } = fixture();
  steps.view(); steps.view(); steps.reset();
  assert.deepEqual(names(), ['estimate_view']);
  steps.start(); steps.reset(); steps.start();
  assert.deepEqual(names(), ['estimate_view', 'estimate_start']);
  assert.equal(steps.completed, false);
});

test('快速提交也有前置步骤，校验错误只报一次，修正后可完成', () => {
  const { steps, events, names } = fixture();
  steps.submit(false);
  steps.submit(false);
  assert.equal(steps.completed, false);
  steps.submit(true, false);
  steps.submit(true, false);
  assert.deepEqual(names(), ['estimate_view', 'estimate_start', 'estimate_error', 'estimate_complete']);
  assert.deepEqual(events.at(-1), ['estimate_complete', false]);
  assert.equal(steps.completed, true);
});

test('再次编辑或过期会使结果失效，重新提交不重复曝光', () => {
  const { steps, names } = fixture();
  steps.submit(true);
  steps.reset();
  assert.equal(steps.completed, false);
  steps.submit(true);
  steps.submit(false);
  assert.equal(steps.completed, false);
  assert.deepEqual(names(), ['estimate_view', 'estimate_start', 'estimate_complete', 'estimate_complete', 'estimate_error']);
});

test('同页美元上限和台币总价各自独立', () => {
  const cap = fixture(), total = fixture();
  cap.steps.submit(true);
  assert.deepEqual(total.names(), []);
  total.steps.submit(true);
  cap.steps.reset();
  assert.ok(total.steps.completed && !cap.steps.completed);
  cap.steps.submit(true);
  assert.equal(cap.names().length, 4);
  assert.equal(total.names().length, 3);
});
