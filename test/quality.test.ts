import { beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { bankFieldGaps, dataQualityProblems, restoreBankListings } from '../src/quality.ts';
import { checkCountNotDropped, resetHistoryState, ROLLBACK_ACCEPT_AFTER } from '../src/history.ts';
import type { TaiwanBankApp, TaiwanBankAppEntry } from '../src/fetchers/tw-banks.ts';

const realWarn = console.warn;
beforeEach(() => { resetHistoryState(); console.warn = () => {}; });
test.after(() => { console.warn = realWarn; });

const entries: TaiwanBankAppEntry[] = Array.from({ length: 10 }, (_, i) => ({ bank: `b${i}`, app: `a${i}`, appStoreId: 100 + i, playPackage: `com.bank${i}` }));
const full = (i: number): TaiwanBankApp => ({
  bank: `b${i}`, app: `a${i}`, kind: 'personal',
  ios: { minOs: '15.0', version: '1.0', updated: '2026-10-01', url: `https://apps.apple.com/tw/app/id${100 + i}` },
  android: { minOs: '8.0', version: '1.0', updated: '2026-10-01', targetSdk: 35, url: `https://play.google.com/store/apps/details?id=com.bank${i}` },
});

test('bankFieldGaps: complete data has no problems', () => {
  assert.deepEqual(bankFieldGaps(entries, entries.map((_, i) => full(i))), []);
});

test('bankFieldGaps: a field most apps have, missing for one, is named by its store id', () => {
  const apps = entries.map((_, i) => full(i));
  delete apps[3].android!.updated;
  assert.deepEqual(bankFieldGaps(entries, apps), ['android.updated 有 1/10 個 App 缺值：com.bank3']);
});

test('bankFieldGaps: a field few apps have is not a gap, and android.version is never checked', () => {
  const apps = entries.map((_, i) => full(i));
  for (const a of apps.slice(0, 5)) delete a.ios!.updated;
  for (const a of apps.slice(0, 2)) delete a.android!.version;
  assert.deepEqual(bankFieldGaps(entries, apps), []);
});

test('bankFieldGaps: one store listing missing is reported; a whole store missing while the other works is reported too', () => {
  const apps = entries.map((_, i) => full(i));
  delete apps[7].ios;
  assert.deepEqual(bankFieldGaps(entries, apps), ['App Store 沒有抓到 1 個 App：id107']);
  assert.deepEqual(bankFieldGaps(entries, entries.map((_, i) => ({ ...full(i), android: undefined }))), ['Google Play 一個 App 都沒有抓到（10 個應有資料；另一個商店正常）'],
    'the source "succeeded" on the App Store alone: only this says Play is gone');
  assert.deepEqual(bankFieldGaps(entries, entries.map((_, i) => ({ ...full(i), ios: undefined, android: undefined }))), [], 'both gone: the source failure covers it');
  const renamed = entries.map((_, i) => ({ ...full(i), ios: { ...full(i).ios!, minOs: '' } }));
  assert.deepEqual(bankFieldGaps(entries, renamed), ['ios.minOs 所有 App 都缺值（10 個），來源格式可能改了']);
  // An app without a Play package isn't expected on Play
  const noPlay = entries.map((e, i) => (i === 0 ? { ...e, playPackage: undefined } : e));
  assert.deepEqual(bankFieldGaps(noPlay, entries.map((_, i) => (i === 0 ? { ...full(i), android: undefined } : full(i)))), []);
});

test('checkCountNotDropped: a drop below half is reported until it persists, then accepted', () => {
  assert.equal(checkCountNotDropped('feed', 20).ok, true, 'baseline');
  assert.equal(checkCountNotDropped('feed', 12).ok, true, 'a smaller dip is fine');
  const first = checkCountNotDropped('feed', 4);
  assert.equal(first.ok, false);
  assert.match(!first.ok ? first.message : '', /feed：筆數從 20 掉到 4（第 1\/3 次/, 'measured from the recent high, not the last dip');
  for (let i = 2; i < ROLLBACK_ACCEPT_AFTER; i++) assert.equal(checkCountNotDropped('feed', 4).ok, false);
  assert.equal(checkCountNotDropped('feed', 4).ok, true, 'accepted as the new normal');
  assert.equal(checkCountNotDropped('feed', 4).ok, true);
});

test('checkCountNotDropped: a slide in small steps is caught (measured from the recent high)', () => {
  for (const count of [100, 70, 55]) assert.equal(checkCountNotDropped('slide', count).ok, true, `${count}`);
  assert.equal(checkCountNotDropped('slide', 40).ok, false, 'under half of the 100 a few refreshes ago');
});

test('checkCountNotDropped: small lists and recoveries', () => {
  checkCountNotDropped('tiny', 5);
  assert.equal(checkCountNotDropped('tiny', 1).ok, true, 'below the baseline size a drop means nothing');
  checkCountNotDropped('list', 30);
  assert.equal(checkCountNotDropped('list', 3).ok, false);
  assert.equal(checkCountNotDropped('list', 29).ok, true, 'back to normal');
  assert.equal(checkCountNotDropped('list', 3).ok, false, 'a new drop starts counting again');
});

test('dataQualityProblems: only successful sources are checked, each reported even when fine', () => {
  const apps = entries.map((_, i) => full(i));
  delete apps[0].ios!.version;
  const run = (ok: Set<string>, count: number) => dataQualityProblems({
    ok: k => ok.has(k), bankEntries: entries, banks: apps, counts: { twBanks: { 'twBanks.apps': count }, devNews: { 'devNews.items': 40 } },
  });
  run(new Set(['twBanks', 'devNews']), 10);
  const result = run(new Set(['twBanks']), 2);
  assert.deepEqual([...result.keys()], ['twBanks'], 'failed devNews is skipped');
  assert.deepEqual(result.get('twBanks'), ['ios.version 有 1/10 個 App 缺值：id100', 'twBanks.apps：筆數從 10 掉到 2（第 1/3 次；連續 3 次就視為正常）']);
});

test('restoreBankListings: a store listing that failed comes back from the last good result, matched by store id and marked', () => {
  const NOW = new Date('2026-12-27T12:00:00Z');
  const previous = [full(0), full(1), full(2)];
  // App 1's Play page failed; the list is in another order now (an app was added at the front)
  const current = [full(9), full(0), { ...full(1), android: undefined }, full(2)];
  const { apps, restored } = restoreBankListings(current, previous, '2026-12-26T21:43:00Z', NOW);
  assert.deepEqual(restored, ['Google Play com.bank1']);
  assert.deepEqual(apps[2].android, { ...full(1).android!, staleFrom: '2026-12-26T21:43:00Z' });
  assert.equal(apps[0], current[0], 'apps that came through are left as they are');
  // Found by its Play package when its App Store page is the one that failed
  const viaPlay = restoreBankListings([{ ...full(1), ios: undefined }], previous, '2026-12-26T21:43:00Z', NOW);
  assert.equal(viaPlay.apps[0].ios?.minOs, '15.0');
  // Failing again: it keeps the date it was really read, until it's two weeks old
  const again = restoreBankListings([{ ...full(1), android: undefined }], apps, '2026-12-27T09:43:00Z', NOW);
  assert.equal(again.apps[0].android?.staleFrom, '2026-12-26T21:43:00Z');
  const old = restoreBankListings([{ ...full(1), android: undefined }], apps, '', new Date('2027-01-15T00:00:00Z'));
  assert.deepEqual(old.restored, [], 'let go after 14 days');
  assert.deepEqual(restoreBankListings(current, undefined, '').restored, []);
  assert.deepEqual(restoreBankListings([{ ...full(5), android: undefined }], previous, '2026-12-26T21:43:00Z', NOW).restored, [], 'an app with no earlier listing');
});
