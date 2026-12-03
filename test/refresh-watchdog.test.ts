import { test } from 'node:test';
import assert from 'node:assert/strict';
import { latestDueWindow, needsRecovery, runWatchdog } from '../scripts/refresh-watchdog.js';

const now = Date.parse('2026-12-03T03:00:00Z');
const run = (fields = {}) => ({ head_branch: 'master', created_at: '2026-12-02T22:00:00Z', updated_at: '2026-12-02T22:05:00Z', status: 'completed', conclusion: 'success', ...fields });

test('watchdog windows respect Taipei midnight, grace period and Pacific daylight saving time', () => {
  for (const [time, expected] of [
    ['2026-12-03T03:00:00Z', '2026-12-02T21:43:00Z'],
    ['2026-12-02T22:27:00Z', '2026-12-02T18:43:00Z'],
    ['2026-12-02T22:28:00Z', '2026-12-02T21:43:00Z'],
    ['2026-07-02T19:00:00Z', '2026-07-02T17:43:00Z'],
    ['2026-12-02T20:00:00Z', '2026-12-02T18:43:00Z'],
  ]) assert.equal(latestDueWindow(Date.parse(time)), Date.parse(expected));
});

test('watchdog checks publication rather than old successful or stuck workflow runs', () => {
  assert.equal(needsRecovery({ now, builtAt: '2026-12-02T15:19:10Z', runs: [run()] }), true);
  assert.equal(needsRecovery({ now, builtAt: '2026-12-02T22:01:00Z', runs: [] }), false);
  assert.equal(needsRecovery({ now, builtAt: 'bad', runs: [] }), true);
  assert.equal(needsRecovery({ now, builtAt: '2026-12-04T00:00:00Z', runs: [] }), true);
  assert.equal(needsRecovery({ now, runs: [run({ created_at: '2026-12-03T02:50:00Z', status: 'in_progress', conclusion: null })] }), false);
  assert.equal(needsRecovery({ now, runs: [run({ status: 'in_progress', conclusion: null })] }), true);
  assert.equal(needsRecovery({ now, runs: [run({ updated_at: '2026-12-03T02:58:00Z' })] }), false);
  assert.equal(needsRecovery({ now, runs: [run({ head_branch: 'other', updated_at: '2026-12-03T02:58:00Z' })] }), true);
});

test('watchdog dispatches for stale JSON and does nothing when published health is fresh', async () => {
  const requests = [];
  const triggered = await runWatchdog({ repo: 'owner/tracker', token: 'test', now, log: () => {}, fetchImpl: async (url, init) => {
    requests.push({ url, method: init?.method });
    if (url.endsWith('/health.json')) return Response.json({ status: 'ok', builtAt: '2026-12-02T15:19:10Z' });
    if (url.includes('/runs?')) return Response.json({ workflow_runs: [run()] });
    return new Response(null, { status: 204 });
  } });
  assert.equal(triggered, true);
  assert.equal(requests.length, 3);
  assert.equal(requests[2].method, 'POST');
  let checked = 0;
  assert.equal(await runWatchdog({ repo: 'owner/tracker', token: 'test', now, log: () => {}, fetchImpl: async () => {
    checked++;
    return Response.json({ status: 'ok', builtAt: '2026-12-03T02:00:00Z' });
  } }), false);
  assert.equal(checked, 1);
});
