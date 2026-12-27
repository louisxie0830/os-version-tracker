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

test('feedReleases reads releases, betas (a bare "beta" is the first) and re-releases', async () => {
  const { feedReleases } = await import('../src/consistency.ts');
  const post = (title: string) => ({ id: title, source: 'Apple Developer Releases', platform: 'iOS' as const, category: 'release' as const, title, url: 'https://developer.apple.com/news/releases/', date: '2026-12-22', important: false });
  assert.deepEqual(feedReleases([post('iOS 27.4 beta 1 v2 (24D5036l)'), post('iOS 27.4 beta (24D5036h)'), post('Xcode 27.4 RC 2 (27D50)'), post('Xcode 27.3 (27C47)'), post('App Store Connect Update')]), [
    { product: 'iOS', version: '27.4', build: '24D5036l', revision: 2, beta: 'beta 1' },
    { product: 'iOS', version: '27.4', build: '24D5036h', revision: 1, beta: 'beta 1' },
    { product: 'Xcode', version: '27.4', build: '27D50', revision: 1, beta: 'RC 2' },
    { product: 'Xcode', version: '27.3', build: '27C47', revision: 1 },
  ]);
});

test('a beta gets the build of its latest re-release from the feed; a different one is replaced', () => {
  const data = clean();
  const feed = (title: string) => ({ ...data.devNews![0], id: title, title });
  data.devNews!.push(feed('iOS 27.4 beta (24D5036h)'), feed('iOS 27.4 beta 1 v2 (24D5036l)'));
  const first = checkConsistency(data, NOW);
  assert.equal(data.ios[1].build, '24D5036l');
  assert.deepEqual(first.fixed, ['iOS 27.4 beta 1：補上開發者發布的 build 24D5036l']);
  data.ios[1].build = '24D5036h';
  assert.deepEqual(checkConsistency(data, NOW).fixed, ['iOS 27.4 beta 1：build 24D5036h 改為開發者發布的最新版 24D5036l']);
  data.ios[1].version = '27.4 beta 2';
  data.ios[1].build = undefined;
  checkConsistency(data, NOW);
  assert.equal(data.ios[1].build, undefined, 'a beta the feed has not posted keeps what it has');
});

test('Xcode against Apple\'s feed: the build settled, a newer release reported (its betas not)', () => {
  const data = clean();
  const feed = (title: string) => ({ ...data.devNews![0], id: title, title });
  data.devNews!.push(feed('Xcode 27.3 (27C48)'), feed('Xcode 27.5 beta 2 (27F5)'));
  const first = checkConsistency(data, NOW);
  assert.equal(data.iosToolchain!.xcodeStable!.build, '27C48');
  assert.match(first.fixed[0], /Xcode 27\.3：build 27C47 與開發者發布的 27C48 不同/);
  assert.equal(first.problems.size, 0);
  data.devNews!.push(feed('Xcode 27.4 (27D60)'));
  assert.match(checkConsistency(data, NOW).problems.get('iosToolchain')![0], /已有 Xcode 27\.4，工具版本仍是 27\.3/);
});

test('Android\'s API level against Google\'s SDK repository, blamed on the side behind', () => {
  const data = clean();
  (data.androidToolchain as Record<string, unknown>).sdkPlatform = { name: 'SDK Platform', version: 'android-37.2', url: 'https://x' };
  assert.equal(checkConsistency(data, NOW).problems.size, 0, 'a minor platform of the same API');
  (data.androidToolchain as Record<string, unknown>).sdkPlatform = { name: 'SDK Platform', version: 'android-38', url: 'https://x' };
  assert.match(checkConsistency(data, NOW).problems.get('android')![0], /API 37 和 Google SDK 套件庫最新正式平台 API 38 不同/);
  (data.androidToolchain as Record<string, unknown>).sdkPlatform = { name: 'SDK Platform', version: 'android-36', url: 'https://x' };
  assert.ok(checkConsistency(data, NOW).problems.has('androidToolchain'));
});

test('Android Studio against its blog\'s newest stable announcement', () => {
  const data = clean();
  const post = (title: string, date: string) => ({ ...data.devNews![1], id: title, source: 'Android Studio', title, date });
  data.androidToolchain!.studioStable!.name = 'Android Studio Rabbit 3 | 2026.2.3 Patch 1';
  data.devNews!.push(post('Android Studio Rabbit 3 Patch 1 now available', '2026-12-17'), post('Android Studio Stingray 2 Canary 1 now available', '2026-12-20'));
  assert.equal(checkConsistency(data, NOW).problems.size, 0, 'the same release; previews are not stable releases');
  data.devNews!.push(post('Android Studio Rabbit 3 Patch 2 now available', '2026-12-22'));
  assert.match(checkConsistency(data, NOW).problems.get('androidToolchain')![0], /2026-12-22 已發布 Rabbit 3 Patch 2/);
});

test('sources on a fixed rhythm that went quiet are reported; on time they are not', () => {
  const data = clean();
  const sec = data.security! as unknown as Record<string, unknown>;
  sec.android = [{ title: 'b', url: 'https://source.android.com/x', published: '2026-12-07', exploited: [] }];
  sec.vendors = [{ vendor: 'Pixel', title: 'p', url: 'https://x', published: '2026-12-07' }];
  sec.chrome = [{ version: '140', url: 'https://x', published: '2026-12-17', fixes: 1, critical: 0, exploited: [] }];
  sec.apple = [{ name: 'iOS 27.3.1 and iPadOS 27.3.1', url: 'https://support.apple.com/1', date: '2026-12-21', exploited: [] }];
  assert.equal(checkConsistency(data, NOW).problems.size, 0);
  const later = new Date('2027-02-20T12:00:00Z');
  for (const n of data.devNews!) n.date = '2027-02-19';
  data.appleNews[0].date = data.androidNews[0].date = '2027-02-01';
  (data.osShare as { month: string }).month = '2026-11';
  const msgs = checkConsistency(data, later).problems;
  const security = msgs.get('security')!;
  assert.ok(security.some(m => /Android 安全性公告（每月）最新一則是 2026-12-07/.test(m)));
  assert.ok(security.some(m => /手機廠商安全性公告/.test(m)) && security.some(m => /CISA 已遭利用漏洞清單/.test(m)) && security.some(m => /Chrome 穩定版/.test(m)));
  assert.match(msgs.get('osShare')![0], /停在 2026-11，已落後 3 個月/);
  data.iosAdoption!.measuredAt = 'March 1, 2026';
  assert.match(checkConsistency(data, NOW).problems.get('adoption')![0], /已超過 9 個月/);
});

test('the current iOS missing from Apple\'s security list after a few days is reported; a longer version is not it', () => {
  const data = clean();
  data.security!.apple = [{ name: 'iOS 27.3.10 and iPadOS 27.3.10', url: 'https://support.apple.com/1', date: '2026-12-21', exploited: [] }] as never;
  data.ios[0].releaseDate = '2026-12-25';
  assert.equal(checkConsistency(data, NOW).problems.size, 0, 'two days on: not yet');
  data.ios[0].releaseDate = '2026-12-15';
  assert.match(checkConsistency(data, NOW).problems.get('security')![0], /iOS 27\.3\.1 發布 12 天了，Apple 安全性更新清單還沒有它/);
});

test('Xcode\'s macOS and Swift against Apple\'s support table: macOS settled, a different Swift line reported', () => {
  const data = clean();
  data.xcodeSupport = [{ xcode: '27.3', iosSdk: '27.3', macOS: 'macOS Tahoe 26.6 or later', swift: '6.4' }] as never;
  Object.assign(data.iosToolchain!.xcodeStable!, { requiresMacOS: '26.6', swift: '6.4.4' });
  assert.deepEqual([...checkConsistency(data, NOW).problems], []);
  data.iosToolchain!.xcodeStable!.requiresMacOS = '26.5';
  data.iosToolchain!.xcodeStable!.swift = '6.3.2';
  const { problems, fixed } = checkConsistency(data, NOW);
  assert.equal(data.iosToolchain!.xcodeStable!.requiresMacOS, '26.6');
  assert.match(fixed[0], /最低 macOS 26\.5 與 Apple 支援表的 26\.6 不同/);
  assert.match(problems.get('iosToolchain')![0], /Swift 6\.3\.2 和 Apple 支援表的 6\.4 不同/);
});

test('the stable AGP\'s requirements: two Google pages agree, and the newest Gradle and Build Tools meet them', () => {
  const data = clean();
  data.agpJdk = [{ agp: '9.5', jdk: '17', minGradle: '9.6.0', minBuildTools: '36.0.0' }] as never;
  data.androidCompat = { agpGradle: [{ agp: '9.5', minGradle: '9.6.0' }] } as never;
  Object.assign(data.androidToolchain!, { gradle: { name: 'Gradle', version: '9.9.4', url: 'https://x' }, buildTools: { name: 'Build Tools', version: '37.0.0', url: 'https://x' } });
  assert.deepEqual([...checkConsistency(data, NOW).problems], []);
  data.androidCompat!.agpGradle![0].minGradle = '9.7';
  data.androidToolchain!.gradle!.version = '9.5.1';
  data.androidToolchain!.buildTools!.version = '35.0.0';
  const p = checkConsistency(data, NOW).problems;
  assert.match(p.get('agpJdk')![0], /版本說明寫 9\.6\.0，相容性表寫 9\.7/);
  assert.ok(p.get('androidToolchain')!.some(m => /最新 Gradle 9\.5\.1 比 AGP 9\.5 要求的 9\.6\.0 還舊/.test(m)));
  assert.ok(p.get('androidToolchain')!.some(m => /Build Tools 35\.0\.0/.test(m)));
});
