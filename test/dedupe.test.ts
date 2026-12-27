import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dedupeData, duplicatesIn, uniqueBy } from '../src/dedupe.ts';
import { tidyBankChanges, plainVersion, type BankChange } from '../src/history.ts';

test('uniqueBy keeps the first entry of each identity, in order', () => {
  assert.deepEqual(uniqueBy([{ id: 1, v: 'a' }, { id: 2, v: 'b' }, { id: 1, v: 'c' }], i => String(i.id)), [{ id: 1, v: 'a' }, { id: 2, v: 'b' }]);
});

test('dedupeData: identical objects in any list, and entries of the same identity, are removed; values may repeat', () => {
  const data = {
    tracked: [{ id: 'a', title: 'A' }, { id: 'b', title: 'B' }, { id: 'a', title: 'A again' }],
    timeline: [{ title: 'T', date: '2027-01-01', url: 'u1' }, { title: 'T', date: '2027-01-01', url: 'u2' }, { title: 'T', date: '2027-01-01', url: 'u1' }],
    security: { apple: [{ name: 'iOS', findings: [
      { id: 'CVE-1', product: 'iOS', fixed: '27', component: 'Kernel' }, { id: 'CVE-1', product: 'iOS', fixed: '27', component: 'Kernel' },
      { id: 'CVE-1', product: 'iOS', fixed: '27', component: 'WebKit' },
    ] }] },
    nested: { list: [{ x: 1 }, { x: 1 }, { x: 2 }] },
    shares: [3, 3, 3],
    names: ['a', 'a'],
    untouched: [{ x: 1 }],
  };
  const { data: out, removed } = dedupeData(data);
  assert.deepEqual(out.tracked.map(i => i.title), ['A', 'B'], 'same id: the first kept');
  assert.deepEqual(out.timeline.map(i => i.url), ['u1', 'u2'], 'same title and date but another link is another entry');
  assert.deepEqual(out.security.apple[0].findings.map(f => f.component), ['Kernel', 'WebKit'], 'one CVE in two components is two rows');
  assert.deepEqual(out.nested.list, [{ x: 1 }, { x: 2 }], 'identical objects in any list');
  assert.deepEqual(out.shares, [3, 3, 3]); assert.deepEqual(out.names, ['a', 'a']);
  assert.equal(out.untouched, data.untouched, 'a list without repeats is the same list');
  assert.deepEqual(removed, [{ list: 'tracked', count: 1 }, { list: 'timeline', count: 1 }, { list: 'security.apple[].findings', count: 1 }, { list: 'nested.list', count: 1 }]);
  assert.deepEqual(duplicatesIn(out), [], 'nothing left to remove');
  assert.equal(dedupeData(out).data, out, 'clean data comes back as it is');
  assert.equal(data.tracked.length, 3, 'the input is not changed');
});

const change = (date: string, from: string, to: string, extra: Partial<BankChange> = {}): BankChange =>
  ({ key: 'ios:1', bank: 'B', app: 'A', platform: 'iOS', from, to, date, url: 'https://apps.apple.com/tw/app/id1', ...extra });

test('tidyBankChanges: a value flipping back and forth within a day is one change', () => {
  assert.deepEqual(tidyBankChanges([change('2026-12-18', '13.0', '15.0'), change('2026-12-18', '15.0', '13.0'), change('2026-12-18', '13.0', '15.0')]),
    [change('2026-12-18', '13.0', '15.0')]);
  // On another day a reverse change is real (the requirement was lowered again)
  assert.equal(tidyBankChanges([change('2026-12-18', '13.0', '15.0'), change('2026-12-19', '15.0', '13.0')]).length, 2);
});

test('tidyBankChanges: an app version written "V1.4.4" and "1.4.4" is one update, listed on the first day; stale downgrades go', () => {
  const app = (date: string, from: string, to: string, platform: 'iOS' | 'Android' = 'iOS') => change(date, from, to, { field: 'app-version', platform });
  assert.deepEqual(tidyBankChanges([
    app('2026-12-03', 'V1.4.3', 'V1.4.4'), app('2026-12-04', '1.4.3', '1.4.4'),
    app('2026-12-07', '1.4.4', '1.4.3'), app('2026-12-08', '1.4.4', '1.4.4'),
    app('2026-12-04', '1.4.3', '1.4.4', 'Android'),
  ]), [app('2026-12-03', '1.4.3', '1.4.4'), app('2026-12-04', '1.4.3', '1.4.4', 'Android')], 'the other platform\'s same update stays');
  assert.equal(plainVersion(' v2.0 '), '2.0'); assert.equal(plainVersion('version 2'), 'version 2');
});
