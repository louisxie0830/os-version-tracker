import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readTodayNotifications } from '../scripts/read-today-notifications.js';

const now = Date.parse('2026-12-03T00:00:00Z');
const item = { id: 'old-post', date: '2026-11-09', firstSeen: '2026-12-02T22:00:00Z' };
const api = (changes = {}) => ({ cachedAt: '2026-12-03T00:00:00Z', notifications: { cachedAt: '2026-12-03T00:00:00Z', timeZone: 'Asia/Taipei', dateBasis: 'firstSeen', today: { date: '2026-12-03', count: 1, items: [item] }, ...changes } });

test('batch uses the Taiwan execution date even when the article was published weeks ago', () => {
  assert.deepEqual(readTodayNotifications(api(), now).items, [item]);
});

test('batch refuses stale days, mismatched snapshots, wrong dates and duplicate notifications', () => {
  assert.throws(() => readTodayNotifications(api(), Date.parse('2026-12-03T16:00:00Z')), /has not refreshed/);
  assert.throws(() => readTodayNotifications(api({ cachedAt: 'old' }), now), /inconsistent/);
  assert.throws(() => readTodayNotifications(api({ today: { date: '2026-12-03', count: 1, items: [{ ...item, firstSeen: '2026-12-02T00:00:00Z', date: '2026-12-03' }] } }), now), /batch date/);
  assert.throws(() => readTodayNotifications(api({ today: { date: '2026-12-03', count: 2, items: [item, item] } }), now), /Invalid daily/);
});
