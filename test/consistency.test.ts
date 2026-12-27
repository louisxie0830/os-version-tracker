import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkConsistency, type ConsistencyInput } from '../src/consistency.ts';
import { nameApart } from '../src/insights.ts';

const NOW = new Date('2026-12-27T12:00:00Z');

/** A snapshot every check passes */
function clean(): ConsistencyInput {
  return {
    ios: [{ platform: 'iOS', version: '27.3.1', build: '24C101', releaseDate: '2026-12-21' }, { platform: 'iOS', version: '27.4 beta 1', releaseDate: '2026-12-22', isBeta: true }],
    android: [{ platform: 'Android', version: 'Android 17', apiLevel: '37', releaseDate: '2026-06-16' }, { platform: 'Android', version: 'Android 18 Beta 1', releaseDate: '2026-12-04', isBeta: true }],
    iosToolchain: { xcodeStable: { version: '27.3', label: '27.3', build: '27C47', isBeta: false, releaseDate: '2026-12-14', iosSdk: '27.3' }, newestiPhones: [] },
    androidToolchain: { studioStable: { name: 'Studio', version: '2026.2.3', releaseDate: '2026-12-17', url: 'https://developer.android.com/studio' }, agpStable: { name: 'AGP', version: '9.5.3', url: 'https://developer.android.com/build' } },
    xcodeSupport: [{ xcode: '27.3', iosSdk: '27.3' }],
    androidCompat: { agpGradle: [{ agp: '9.5', minGradle: '9.6.0' }] },
    agpJdk: [{ agp: '9.5', jdk: '17' }],
    devNews: [
      { id: 'a', source: 'Apple Developer Releases', platform: 'iOS', category: 'release', title: 'iOS 27.3.1 (24C101)', url: 'https://developer.apple.com/news/releases/', date: '2026-12-21', important: false },
      { id: 'b', source: 'Kotlin Blog', platform: 'Android', category: 'blog', title: 'Kotlin news', url: 'https://blog.jetbrains.com/kotlin/', date: '2026-12-24', important: false },
    ],
    appleNews: [{ title: 'Apple news', url: 'https://developer.apple.com/news/', date: '2026-12-10', important: false }],
    androidNews: [{ title: 'Android news', url: 'https://android-developers.googleblog.com/', date: '2026-12-11', important: false }],
    twBanks: [{ bank: '銀行', app: 'App', ios: { minOs: '15.0', version: '1.4.5', updated: '2026-12-23', url: 'https://apps.apple.com/tw/app/id1' }, android: { minOs: '9', version: 'V1.4.5', updated: '2026-12-18', targetSdk: 36, url: 'https://play.google.com/store/apps/details?id=x' } }],
    security: { apple: [{ name: 'iOS 27.3.1', url: 'https://support.apple.com/1', date: '2026-12-21', exploited: [] }], android: [], exploited: [{ cve: 'CVE-2026-1234', platform: 'iOS', product: 'iOS', name: 'x', dateAdded: '2026-12-22', description: '', ransomware: false, url: 'https://www.cisa.gov/kev' }], advisories: [{ id: 'GHSA-x', summary: '', severity: 'high', published: '2026-06-08', packages: [], platform: 'iOS', url: 'https://github.com/advisories/GHSA-x' }], epss: [{ cve: 'CVE-2026-1234', score: 0.4, percentile: 0.9, date: '2026-12-26' }] },
    osShare: { month: '2026-11', ios: { TW: { byMajor: [{ version: '27', share: 60 }, { version: '26', share: 40 }] } }, android: { TW: { byMajor: [{ version: '17', share: 99 }] } } },
    iosAdoption: { measuredAt: 'June 7, 2026', recentDevices: [{ name: 'iOS 26', value: 86 }, { name: 'iOS 18', value: 11 }, { name: 'Earlier', value: 3 }], allDevices: [] },
    crashes: { ios: [{ platform: 'iOS', source: 'iOS release notes', kind: 'known', title: 'x', context: 'c', url: 'https://developer.apple.com/x' }], android: [], sdks: [{ platform: 'iOS', source: 'GitHub', kind: 'reported', title: 'crash', context: 'c', url: 'https://github.com/a/b/issues/1', date: '2026-12-20' }], community: [], cordova: [] },
    frameworks: { reactNative: { name: 'React Native', latest: { version: '0.89.1', date: '2026-12-15', url: 'https://github.com/x' } } },
    timeline: [{ platform: 'Android', date: '2027-08-25', title: 'Play 政策：A', detail: 'x', source: 'google', url: 'https://support.google.com/x' }],
  } as unknown as ConsistencyInput;
}

test('a consistent snapshot has nothing to report and nothing corrected', () => {
  const { problems, fixed } = checkConsistency(clean(), NOW);
  assert.deepEqual([...problems], []);
  assert.deepEqual(fixed, []);
});

test('iOS: the release feed settles a different build; a newer feed version or a stale beta is reported', () => {
  const data = clean();
  data.ios[0].build = '24C6101';
  const first = checkConsistency(data, NOW);
  assert.equal(data.ios[0].build, '24C101', 'corrected in place');
  assert.match(first.fixed[0], /24C6101 與開發者發布的 24C101 不同/);
  assert.equal(first.problems.size, 0, 'a correction is not a problem to report');
  data.devNews!.push({ ...data.devNews![0], id: 'n', title: 'iOS 27.3.2 (24C200)' });
  data.ios[1].version = '27.3 beta 9';
  const msgs = checkConsistency(data, NOW).problems.get('ios') ?? [];
  assert.ok(msgs.some(m => /已有 iOS 27\.3\.2，版本表仍是 27\.3\.1/.test(m)));
  assert.ok(msgs.some(m => /Beta 27\.3 beta 9 不比正式版/.test(m)));
});

test('Android: a beta older than the release is reported', () => {
  const data = clean();
  data.android[1].version = 'Android 16 QPR2 Beta 3';
  assert.match(checkConsistency(data, NOW).problems.get('android')![0], /比正式版 Android 17 舊/);
});

test('toolchains: a released Xcode or AGP missing from its table, an SDK far from the iOS release', () => {
  const data = clean();
  data.iosToolchain!.xcodeStable!.version = '27.4';
  data.iosToolchain!.xcodeStable!.iosSdk = '25.0';
  data.androidToolchain!.agpStable!.version = '9.6.0';
  const p = checkConsistency(data, NOW).problems;
  assert.match(p.get('xcodeSupport')![0], /Xcode 27\.4 已發布，相容性表最新只到 27\.3/);
  assert.match(p.get('iosToolchain')![0], /iOS SDK 25\.0/);
  assert.match(p.get('androidCompat')![0], /沒有 9\.6/);
  assert.match(p.get('agpJdk')![0], /沒有 9\.6/);
});

test('dates: in the future or unreadable, counted per source with examples', () => {
  const data = clean();
  data.devNews![1].date = '2027-03-01';
  data.twBanks[0].ios!.updated = '2027-01-05';
  data.security!.exploited[0].dateAdded = 'last week';
  data.crashes!.sdks[0].date = '2027-02-02';
  const p = checkConsistency(data, NOW).problems;
  assert.match(p.get('devNews')![0], /1 筆日期在未來：Kotlin Blog「Kotlin news」（2027-03-01）/);
  assert.match(p.get('twBanks')![0], /日期在未來/);
  assert.match(p.get('security')![0], /日期格式無法辨識：CVE-2026-1234（last week）/);
  assert.match(p.get('crashes')![0], /日期在未來/);
  // Tomorrow is not the future yet: a time zone ahead of UTC
  data.devNews![1].date = '2026-12-28';
  assert.ok(!(checkConsistency(data, NOW).problems.get('devNews') ?? []).some(m => /未來/.test(m)));
});

test('freshness: a weekly feed quiet for weeks is reported', () => {
  const data = clean();
  for (const n of data.devNews!) n.date = '2026-11-20';
  data.appleNews[0].date = '2026-08-01';
  const p = checkConsistency(data, NOW).problems;
  assert.match(p.get('devNews')![0], /最新一則是 2026-11-20，已超過 21 天/);
  assert.match(p.get('appleNews')![0], /超過 90 天/);
});

test('links: anything but an http(s) address is counted', () => {
  const data = clean();
  data.appleNews[0].url = 'javascript:alert(1)';
  data.crashes!.ios[0].url = 'not a url';
  data.timeline[0].url = 'ftp://x';
  const p = checkConsistency(data, NOW).problems;
  assert.match(p.get('appleNews')![0], /1 個連結不是有效的網址/);
  assert.match(p.get('crashes')![0], /1 個連結/);
  assert.match(p.get('playPolicy')![0], /1 個連結/);
});

test('bank apps: minimum OS or target SDK newer than the newest, unreadable version numbers', () => {
  const data = clean();
  data.twBanks[0].ios!.minOs = '30.0';
  data.twBanks[0].android!.minOs = '19';
  (data.twBanks[0].android as { targetSdk?: number }).targetSdk = 40;
  data.twBanks[0].ios!.version = 'beta';
  const msgs = checkConsistency(data, NOW).problems.get('twBanks')!;
  assert.equal(msgs.length, 4);
  assert.ok(msgs.some(m => /iOS 最低需求 30\.0/.test(m)) && msgs.some(m => /targetSdk 40/.test(m)) && msgs.some(m => /版本號「beta」/.test(m)));
});

test('shares that do not add up, and security identifiers and scores out of range', () => {
  const data = clean();
  (data.osShare!.ios as Record<string, { byMajor: Array<{ version: string; share: number }> }>).TW.byMajor[0].share = 10;
  data.iosAdoption!.recentDevices[0].value = 50;
  data.security!.exploited[0].cve = 'CVE-26-1';
  data.security!.epss![0].score = 4;
  const p = checkConsistency(data, NOW).problems;
  assert.match(p.get('osShare')![0], /ios TW 各版本市佔加總 50\.0%/);
  assert.match(p.get('adoption')![0], /加總 64%/);
  assert.ok(p.get('security')!.some(m => /CVE 編號格式不對：CVE-26-1/.test(m)));
  assert.ok(p.get('security')!.some(m => /EPSS 分數不在 0–1/.test(m)));
});

test('deadlines of one title on one date are reported, and named apart by the subject their detail opens with', () => {
  const data = clean();
  data.timeline.push({ ...data.timeline[0] });
  assert.match(checkConsistency(data, NOW).problems.get('playPolicy')![0], /同日同名的項目：Play 政策：A/);
  const d = (detail: string, date = '2027-08-25') => ({ platform: 'Android' as const, date, title: 'Play 政策：Sensitive', detail, source: 'google', url: 'https://x' });
  assert.deepEqual(nameApart([d('Local Network Permission: restricted.'), d('Manage Contacts Permission: restricted.'), d('Other', '2027-09-01')]).map(x => x.title),
    ['Play 政策：Sensitive（Local Network Permission）', 'Play 政策：Sensitive（Manage Contacts Permission）', 'Play 政策：Sensitive']);
  assert.deepEqual(nameApart([d('A long detail that has no subject line at all here'), d('Same: x'), d('Same: y')]).map(x => x.title),
    ['Play 政策：Sensitive（A long detail that has no…）', 'Play 政策：Sensitive（Same）', 'Play 政策：Sensitive（Same 2）']);
});
