import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import type { AllVersions } from '../src/fetch-all.ts';
import type { CrashItem } from '../src/fetchers/crashes.ts';
import type { SecurityReport, SdkAdvisory } from '../src/fetchers/security.ts';
import type { FrameworkInfo } from '../src/fetchers/frameworks.ts';
import { buildNowCards, nowHref } from '../src/now.ts';
import { renderFrameworksSection } from '../src/render-frameworks.ts';
import { renderSnapshotRail } from '../src/render-feed.ts';
import { renderNewsSection } from '../src/render-docs.ts';
import { toTrackedItems } from '../src/changes.ts';
import { taipeiToday } from '../src/taipei-date.ts';
import { renderCordovaSection, renderCrashesSection, renderSecuritySection } from '../src/render-security.ts';
import type { CordovaPlatform, CordovaReleases } from '../src/fetchers/cordova.ts';

const snapshot = JSON.parse(readFileSync(new URL('./fixtures/all-versions.json', import.meta.url), 'utf8')) as AllVersions;
const NOW = new Date('2026-10-17T04:00:00Z');
const EVIL = '<img src=x onerror=alert(1)>';

/** The snapshot with every "待處理" input emptied, so each test adds exactly what it checks */
const quiet = (over: Partial<AllVersions> = {}): AllVersions => ({
  ...snapshot,
  iosActions: [], androidActions: [], security: null, crashes: null, appleStatus: null,
  ...over,
});
const security = (over: Partial<SecurityReport> = {}): SecurityReport => ({ apple: [], android: [], exploited: [], advisories: [], ...over });
const crash = (over: Partial<CrashItem> = {}): CrashItem => ({
  platform: 'iOS', source: 'GitHub', kind: 'reported', title: 'App crashes', context: 'firebase/firebase-ios-sdk',
  url: 'https://github.com/firebase/firebase-ios-sdk/issues/1', date: '2026-10-10', reactions: 3, comments: 1, newOs: true, ...over,
});

// ---------- now.ts: the "待處理" cards (also api/now.json) ----------

test('no actions, no security report, no crashes, no status: no cards (a quiet day, or every source failed)', () => {
  assert.deepEqual(buildNowCards(quiet(), NOW), []);
});

test('urgent developer actions become cards (an upcoming one without a due date doesn\'t), linked to their source or else to their platform section', () => {
  const cards = buildNowCards(quiet({
    iosActions: [
      { status: 'urgent', title: 'iOS urgent', detail: 'd', url: 'https://developer.apple.com/news/' },
      { status: 'upcoming', title: 'iOS later', detail: 'd' },
    ],
    androidActions: [{ status: 'urgent', title: 'Android urgent', detail: 'd' }],
  }), NOW);
  assert.deepEqual(cards.map(c => [c.type, c.platform, c.title, c.href]), [
    ['期限', 'iOS', 'iOS urgent', 'https://developer.apple.com/news/'],
    ['期限', 'Android', 'Android urgent', '#android'],
  ]);
});

test('announced requirements due within 180 days join the urgent ones, soonest first; later ones and estimates stay out', () => {
  const cards = buildNowCards(quiet({
    iosActions: [
      { status: 'upcoming', title: 'iOS 27 SDK', detail: '2027 年 4 月起生效', dueDate: '2027-04-01' },
      { status: 'upcoming', title: 'Too far', detail: 'd', dueDate: '2027-04-16' },
      { status: 'upcoming', title: 'Estimate', detail: 'd', dueDate: '2027-01-01', estimated: true },
      { status: 'urgent', title: 'iOS urgent', detail: 'd', dueDate: '2026-11-01' },
    ],
    androidActions: [{ status: 'upcoming', title: '16 KB', detail: 'd', dueDate: '2027-02-01' }],
  }), NOW);
  // NOW is 2026-10-17: 180 days later is 2027-04-15
  assert.deepEqual(cards.map(c => [c.title, c.meta]), [
    ['iOS urgent', '需要處理'],
    ['16 KB', '即將到來'],
    ['iOS 27 SDK', '即將到來'],
  ]);
});

test('security cards: recently exploited Apple / Android fixes, and the KEV summary with its platforms', () => {
  const report = security({
    apple: [
      { name: 'iOS 27.0.1', url: 'https://support.apple.com/x', date: '2026-10-01', cves: 2, exploited: ['CVE-2026-1'] },
      { name: 'iOS 26.6', date: '2026-07-01', exploited: ['CVE-2026-0'] }, // older than 45 days
      { name: 'iOS 27.0.2', date: '2026-10-10', exploited: [] }, // nothing exploited
      { name: 'iOS 27.0.3', date: '2026-10-12', exploited: ['CVE-2026-2'] }, // no advisory page
    ],
    android: [{ title: 'Android Security Bulletin October 2026', url: 'https://source.android.com/b', published: '2026-10-06', patchLevels: ['2026-10-01', '2026-10-05'], exploited: ['CVE-2026-3'] }],
    exploited: ['iOS', 'Android', '跨平台', 'iOS', 'Android'].map((platform, i) => ({
      cve: `CVE-2026-9${i}`, platform: platform as 'iOS', product: `P${i}`, name: 'n', dateAdded: '2026-10-0' + (i + 1), description: 'd', ransomware: false, url: 'https://cisa.example',
    })),
  });
  const cards = buildNowCards(quiet({ security: report }), NOW);
  assert.deepEqual(cards.map(c => c.title), [
    'iOS 27.0.1 修補了可能已遭利用的漏洞',
    'iOS 27.0.3 修補了可能已遭利用的漏洞',
    'Android Security Bulletin October 2026：CVE-2026-3',
    '5 個與 iOS / Android / WebView 相關的漏洞已遭利用',
  ]);
  assert.equal(cards[1].href, '#security', 'no advisory page: the section');
  assert.equal(cards[2].body, '修補程式等級 2026-10-05 以上已修正。');
  const kev = cards[3];
  assert.equal(kev.platform, '跨平台', 'mixed platforms');
  assert.match(kev.body, /^CVE-2026-90（P0）、CVE-2026-91（P1）、CVE-2026-92（P2）、CVE-2026-93（P3） 等 5 個$/);
  const single = buildNowCards(quiet({ security: security({ exploited: [report.exploited[0]] }) }), NOW)[0];
  assert.equal(single.platform, 'iOS');
});

test('crash cards: only reports about the newest OS, at most three, from SDKs and Cordova', () => {
  const cards = buildNowCards(quiet({ crashes: {
    ios: [], android: [], community: [crash({ title: 'community, not a card' })],
    sdks: [crash({ title: 'a' }), crash({ title: 'old OS', newOs: false }), crash({ title: 'b', date: undefined })],
    cordova: [crash({ title: 'c' }), crash({ title: 'd' })],
  } }), NOW);
  assert.deepEqual(cards.map(c => c.title), ['a', 'b', 'c']);
  assert.equal(cards[1].meta, 'firebase/firebase-ios-sdk', 'no date: just the context');
});

test('Apple service status cards: ongoing and upcoming events, labelled by kind', () => {
  const cards = buildNowCards(quiet({ appleStatus: { services: 51, url: 'https://developer.apple.com/system-status/', events: [
    { id: '1', service: 'TestFlight', type: 'Outage', state: 'ongoing', start: '2026-10-17T01:00:00.000Z' },
    { id: '2', service: 'Xcode Cloud', type: 'Maintenance', state: 'upcoming', start: '2026-10-18T01:00:00.000Z', end: '2026-10-18T03:00:00.000Z' },
    { id: '3', service: 'APNs', type: 'Issue', state: 'resolved', start: '2026-10-14T01:00:00.000Z', end: '2026-10-14T02:00:00.000Z' },
  ] } }), NOW);
  assert.deepEqual(cards.map(c => [c.title, c.meta]), [['TestFlight 中斷', 'Apple 服務狀態 · 進行中'], ['Xcode Cloud 維護', 'Apple 服務狀態 · 即將']]);
});

test('card links from upstream data are checked: unsafe schemes fall back to the card\'s section', () => {
  assert.equal(nowHref('#banks', '#x'), '#banks');
  assert.equal(nowHref('javascript:alert(1)', '#crashes'), '#crashes');
  assert.equal(nowHref('data:text/html,hi', '#security'), '#security');
  assert.equal(nowHref(undefined, '#ios'), '#ios');
  assert.equal(nowHref('https://e.com/a', '#ios'), 'https://e.com/a');
  const cards = buildNowCards(quiet({
    crashes: { ios: [], android: [], community: [], cordova: [], sdks: [crash({ url: 'javascript:alert(1)' })] },
    security: security({ android: [{ title: 'Bulletin', url: 'javascript:void(0)', published: '2026-10-06', patchLevels: [], exploited: ['CVE-1'] }] }),
  }), NOW);
  assert.deepEqual(cards.map(c => c.href), ['#security', '#crashes']);
});

// ---------- render-frameworks.ts ----------

const release = (version: string, over: Partial<FrameworkInfo['recentMinors'][number]> = {}) => ({ version, date: '2026-10-15', url: `https://github.com/facebook/react-native/releases/tag/v${version}`, ...over });
const rn = (minors = [release('0.88.0', { breaking: 2, deprecated: 1, security: 0 }), release('0.87.1', { breaking: 0, deprecated: 0, security: 0 }), release('0.86.3')]): FrameworkInfo => ({
  name: 'React Native', latest: minors[0], recentMinors: minors, releaseNotesUrl: 'https://github.com/facebook/react-native/releases', breakingChangesUrl: 'https://reactnative.dev/blog',
});
const flutter: FrameworkInfo = {
  name: 'Flutter', latest: release('3.47.7', { dart: '3.13.5' }), recentMinors: [release('3.47.7', { dart: '3.13.5' }), release('3.44.9')],
  releaseNotesUrl: 'https://docs.flutter.dev/release/release-notes', breakingChangesUrl: 'https://docs.flutter.dev/release/breaking-changes',
};
const advisory = (vulnerable: string, over: Partial<SdkAdvisory> = {}): SdkAdvisory => ({
  id: 'GHSA-x', severity: 'high', summary: 's', published: '2026-10-01', packages: ['react-native'], platform: '跨平台', url: 'https://github.com/advisories/GHSA-x',
  ranges: [{ package: 'react-native', vulnerable, patched: '0.88.1' }], cve: 'CVE-2026-5', ...over,
});

test('frameworks section: absent when both frameworks failed or in an older snapshot', () => {
  assert.equal(renderFrameworksSection({ ...snapshot, frameworks: undefined }), '');
  assert.equal(renderFrameworksSection({ ...snapshot, frameworks: {} }), '');
});

test('frameworks section: one framework failing still shows the other', () => {
  const html = renderFrameworksSection({ ...snapshot, frameworks: { reactNative: rn() } });
  assert.match(html, /React Native 0\.88\.0/);
  assert.doesNotMatch(html, /Flutter 3\./);
  const flutterOnly = renderFrameworksSection({ ...snapshot, frameworks: { flutter } });
  assert.match(flutterOnly, /Flutter 3\.47\.7/);
  assert.match(flutterOnly, /<td data-label="Dart">3\.13\.5<\/td>[\s\S]*<td data-label="Dart">—<\/td>/, 'a missing Dart version shows a dash');
});

test('frameworks section: release notes flags, "none flagged", and "—" when the .0 release is unknown', () => {
  const html = renderFrameworksSection({ ...snapshot, frameworks: { reactNative: rn() } });
  assert.match(html, /<strong>破壞性變更 2<\/strong> · 棄用 1/);
  assert.match(html, /0\.87\.1[\s\S]*?沒有標示/);
  assert.match(html, /0\.86\.3[\s\S]*?<td data-label="release notes 標示">—<\/td>/);
  assert.match(html, /0\.88\.0<\/a> <span class="badge badge-stable badge-sm">最新<\/span>/);
});

test('frameworks section: only advisories affecting a listed version, marked by whether the latest is affected', () => {
  const render = (advisories: SdkAdvisory[]) => renderFrameworksSection({ ...snapshot, frameworks: { reactNative: rn() }, security: { ...security(), advisories } });
  assert.match(render([]), /列出的版本沒有已知漏洞/);
  assert.match(render([advisory('>= 0.59.0, < 0.64.1')]), /列出的版本沒有已知漏洞/, 'long fixed: not listed');
  assert.match(render([advisory('>= 0.86.0, < 0.88.1')]), /最新版仍受影響[\s\S]*0\.88\.1 修正 · CVE-2026-5/);
  const older = render([advisory('>= 0.86.0, < 0.87.0')]);
  assert.match(older, /舊版本線受影響/);
  assert.doesNotMatch(older, /最新版仍受影響/);
});

test('frameworks section: upstream text is escaped', () => {
  const html = renderFrameworksSection({ ...snapshot, frameworks: { reactNative: rn([release(EVIL, { breaking: 0, deprecated: 0, security: 0 })]) } });
  assert.ok(!html.includes(EVIL));
  assert.match(html, /&lt;img src=x onerror=alert\(1\)&gt;/);
});

// ---------- render-security.ts ----------

test('security section: missing reports retain source health and local tools; empty lists say so', () => {
  const missing = renderSecuritySection({ ...snapshot, security: null });
  assert.match(missing, /本次尚未取得資安報告/);
  assert.doesNotMatch(missing, /data-security-case-form|新增處理紀錄/, 'no personal tracking form');
  assert.match(missing, /data-security-tab="sources"/);
  const html = renderSecuritySection({ ...snapshot, security: security() });
  for (const empty of ['近 180 天沒有新增', '近 120 天沒有相關的安全性更新', '目前抓不到 Android 安全性公告', '這些套件目前沒有資安公告']) assert.ok(html.includes(empty), empty);
});

test('security section: badges, missing optional fields, limits and escaping', () => {
  const html = renderSecuritySection({ ...snapshot, security: security({
    exploited: [{ cve: 'CVE-2026-1', platform: 'iOS', product: 'Apple <iOS>', name: EVIL, dateAdded: '2026-10-01', description: 'd', ransomware: true, url: 'https://cisa.example' }],
    apple: [
      { name: 'iOS 27.0.1', url: 'https://support.apple.com/a', date: '2026-10-01', cves: 3, exploited: ['CVE-2026-1'] },
      { name: 'iOS 27.0.2', date: '2026-10-02', exploited: [] },
    ],
    android: Array.from({ length: 4 }, (_, i) => ({ title: `Bulletin ${i}`, url: `https://source.android.com/${i}`, published: '2026-10-06', patchLevels: [], cves: i === 0 ? 0 : undefined, exploited: [] })),
    advisories: [advisory('< 1', { severity: 'critical', cve: undefined }), advisory('< 1', { severity: 'unknown', id: 'GHSA-y' })],
  }) });
  assert.match(html, /勒索軟體使用/);
  assert.ok(!html.includes(EVIL) && html.includes('Apple &lt;iOS&gt;'), 'upstream text escaped');
  assert.match(html, /可能已遭利用：CVE-2026-1/);
  assert.match(html, /2026\/10\/01 · 3 個 CVE/);
  assert.match(html, /2026\/10\/02 · 沒有公布 CVE<\/span>\s*<\/div>\s*<span class="crash-title">iOS 27\.0\.2<\/span>/, 'no advisory page: plain text, not a link');
  assert.match(html, /本月沒有公布 CVE/);
  assert.match(html, /顯示 3 \/ 4 項/, 'Android bulletins: at most three');
  assert.ok(html.includes('Bulletin 2') && !html.includes('Bulletin 3'));
  assert.match(html, /status-urgent">嚴重</);
  assert.match(html, /status-info">未分級</);
  assert.match(html, /<div class="tl-source">GHSA-x<\/div>/, 'no CVE: just the advisory id');
});

test('security section: the urgent list with actions, Chrome and vendor cards, and the security posts with their filters', () => {
  const recent = new Date(Date.now() - 2 * 86_400_000).toISOString().slice(0, 10);
  const html = renderSecuritySection({ ...snapshot, security: security({
    chrome: [{ version: '158.0.8127.36', url: 'https://chromereleases.googleblog.com/1', published: recent, fixes: 204, critical: 6, exploited: ['CVE-2026-130963'] }],
    vendors: [
      { vendor: 'Samsung', title: 'Samsung Security Maintenance Release SMR-NOV-2026', url: 'https://security.samsungmobile.com/securityUpdate.smsb#SMR-NOV-2026', published: recent, cves: 82, critical: 20, exploited: [] },
      { vendor: 'Pixel', title: 'Pixel Update Bulletin November 2026', url: 'https://source.android.com/p', published: recent, patchLevel: '2026-11-05', exploited: [] },
    ],
  }), devNews: [
    { id: `acs:https://moda.gov.tw/1`, source: '數位發展部資安署', platform: '跨平台', category: 'security', title: `NGINX ${EVIL}`, url: 'https://moda.gov.tw/1', date: recent, important: true },
    { id: 'google-security:https://blog.google/1', source: 'Google Security Blog', platform: 'Android', category: 'security', title: 'Android post', url: 'https://blog.google/1', date: recent, important: false },
    { id: 'swift:https://swift.org/1', source: 'Swift.org', platform: 'iOS', category: 'blog', title: 'Swift post', url: 'https://swift.org/1', date: recent, important: false },
  ] });
  const urgent = html.match(/<div class="case urgent-case">([\s\S]*?)<div class="crash-note">/)?.[1] ?? '';
  assert.match(urgent, /共 2 項/);
  assert.match(urgent, /Chrome 158\.0\.8127\.36 修補了已遭利用的漏洞[\s\S]*?建議動作<\/strong>提醒使用者把 Chrome 與 Android System WebView 更新到 158\.0\.8127\.36 以上/);
  assert.match(urgent, /數位發展部資安署/);
  assert.ok(!html.includes(EVIL), 'upstream titles escaped');
  assert.match(html, /Chrome 安全性更新（WebView）[\s\S]*?204 個安全性修補（嚴重 6 個）/);
  assert.match(html, /手機與晶片廠商安全公告[\s\S]*?Samsung[\s\S]*?82 個 CVE（嚴重 20 個）[\s\S]*?修補程式等級 2026\/11\/05/);
  const posts = html.match(/<news-list filters="sec">([\s\S]*?)<\/news-list>/)?.[1] ?? '';
  assert.match(posts, /data-sec="跨平台\|iOS\|Android\|tw\|important"/, 'a Taiwan authority, important; cross-platform shows under iOS and Android too');
  assert.match(posts, /data-sec="Android"/);
  assert.doesNotMatch(posts, /Swift post/, 'only security posts');
  for (const value of ['all', 'iOS', 'Android', '跨平台', 'tw', 'important']) assert.match(posts, new RegExp(`data-value="${value}"`));
  assert.doesNotMatch(html, /\sid="news-list"|\sid="news-show-more"/, 'no ids shared with the developer news list');
  const quietHtml = renderSecuritySection({ ...snapshot, security: security(), devNews: [] });
  assert.match(quietHtml, /目前沒有需要立即處理的資安項目/);
  assert.doesNotMatch(quietHtml, /Chrome 安全性更新|手機與晶片廠商|<news-list/, 'older snapshots: no empty cards for sources they lack');
});

test('developer news leaves security posts to the security section when that section is on the page', () => {
  const items = [
    { id: 'acs:https://moda.gov.tw/1', source: '數位發展部資安署', platform: '跨平台' as const, category: 'security' as const, title: 'Security notice', url: 'https://moda.gov.tw/1', date: '2026-11-20', important: true },
    { id: 'swift:https://swift.org/1', source: 'Swift.org', platform: 'iOS' as const, category: 'blog' as const, title: 'Swift post', url: 'https://swift.org/1', date: '2026-11-20', important: false },
  ];
  const withSecurity = renderNewsSection({ ...snapshot, security: security(), devNews: items });
  assert.doesNotMatch(withSecurity, /Security notice|data-value="security"/);
  assert.match(withSecurity, /集中在<a href="#security">資安<\/a>區塊/);
  const without = renderNewsSection({ ...snapshot, security: null, devNews: items });
  assert.match(without, /Security notice/, 'no security section: the posts stay here');
  assert.match(without, /data-value="security"/);
});

test('now cards and tracked items: exploited Chrome and vendor fixes', () => {
  const report = security({
    chrome: [{ version: '158.0.1.1', url: 'https://chromereleases.googleblog.com/1', published: '2026-10-10', critical: 1, exploited: ['CVE-2026-1'] }, { version: '157.0.1.1', url: 'https://c/2', published: '2026-10-05', critical: 0, exploited: [] }],
    vendors: [{ vendor: 'MediaTek', title: 'MediaTek October', url: 'https://www.mediatek.com/1', published: '2026-10-05', exploited: ['CVE-2026-2'] }],
  });
  const cards = buildNowCards(quiet({ security: report }), NOW);
  assert.deepEqual(cards.map(c => [c.platform, c.title]), [['跨平台', 'Chrome 158.0.1.1 修補了已遭利用的漏洞'], ['Android', 'MediaTek October：CVE-2026-2']]);
  assert.match(cards[1].body, /手機廠商隨系統更新推送/);
  const tracked = toTrackedItems({ deadlines: [], appleNews: [], androidNews: [], devices: [], security: report });
  assert.deepEqual(tracked.filter(t => t.id.startsWith('security:chrome') || t.id.startsWith('security:vendor')).map(t => t.id), ['security:chrome:158.0.1.1', 'security:vendor:https://www.mediatek.com/1']);
});

test('crashes section: absent without data; GitHub and Stack Overflow items credit their authors', () => {
  assert.equal(renderCrashesSection({ ...snapshot, crashes: null }), '');
  const html = renderCrashesSection({ ...snapshot, crashes: {
    ios: [crash({ source: 'iOS release notes', kind: 'known', title: 'Known <issue>', newOs: false, date: undefined })],
    android: [],
    sdks: Array.from({ length: 11 }, (_, i) => crash({ title: `sdk ${i}`, author: { name: 'octocat', url: 'https://github.com/octocat' } })),
    community: [crash({ source: 'Stack Overflow', title: 'SO question', reactions: 7, comments: 2, author: { name: 'dev', url: 'https://stackoverflow.com/users/1' } })],
    cordova: [],
  } });
  assert.match(html, /status-urgent">已知問題<\/span>/);
  assert.ok(html.includes('Known &lt;issue&gt;'));
  assert.match(html, /目前沒有相關的閃退紀錄/, 'an empty list says so');
  assert.match(html, /共 11 項（顯示前 10 項）/, 'SDK list limited to 10');
  assert.match(html, /<span class="case-count">已知問題 1<\/span>/, 'release notes count each kind');
  assert.match(html, /新系統相關/);
  assert.match(html, /2026\/10\/10 回報 · 👍 3 · 💬 1 · 作者 <a lang="en" href="https:\/\/github\.com\/octocat"/);
  assert.match(html, /2026\/10\/10 發問 · ▲ 7 · 回答 2 · 作者 <a lang="en" href="https:\/\/stackoverflow\.com\/users\/1"[^>]*>dev<\/a> · <a lang="en" href="https:\/\/creativecommons\.org\/licenses\/by-sa\/4\.0\/"/);
});

// ---------- the Cordova section (render-security.ts) ----------

const platform = (over: Partial<CordovaPlatform> = {}): CordovaPlatform => ({
  name: 'cordova-ios', platform: 'iOS', latest: '8.0.1', node: '>=20.17.0', releasedAt: '2026-09-01', majorRelease: '8.0.0',
  breaking: [], fixes: [], notesUrl: 'https://github.com/apache/cordova-ios/blob/master/RELEASENOTES.md', issuesUrl: 'https://github.com/apache/cordova-ios/issues', ...over,
} as CordovaPlatform);
const cordova = (over: Partial<CordovaReleases> = {}): CordovaReleases => ({ platforms: [platform()], plugins: [], ...over });
const cordovaAdvisory = (pkg: string, vulnerable: string, patched: string, severity: SdkAdvisory['severity'] = 'medium') =>
  advisory(vulnerable, { id: `GHSA-${pkg}`, packages: [pkg], ranges: [{ package: pkg, vulnerable, patched }], severity });

test('Cordova section: absent when neither releases nor crash data came in; crash list alone is enough', () => {
  assert.equal(renderCordovaSection({ ...snapshot, cordova: null, crashes: null }), '');
  const crashesOnly = renderCordovaSection({ ...snapshot, cordova: null, crashes: { ios: [], android: [], sdks: [], community: [], cordova: [crash({ title: 'white screen' })] } });
  assert.match(crashesOnly, /white screen/);
  assert.doesNotMatch(crashesOnly, /<h3 class="subhead">核心 plugin<\/h3>/, 'no plugin table without release data');
});

test('Cordova platform cards: Node requirement, breaking changes and fixes capped with a "more" note, escaping', () => {
  const html = renderCordovaSection({ ...snapshot, crashes: null, cordova: cordova({ platforms: [
    platform({ breaking: Array.from({ length: 10 }, (_, i) => `break ${i}`), fixes: ['fix <a>'] }),
    platform({ name: 'cordova-android', platform: 'Android', latest: '15.0.0', majorRelease: '15.0.0', node: undefined, releasedAt: undefined }),
  ] }) });
  assert.match(html, /cordova-ios 8\.0\.1<\/span>\s*<span class="case-count">2026\/09\/01 發布/);
  assert.match(html, /從 8\.0\.0 之前的版本升級：破壞性變更/);
  assert.ok(html.includes('break 7') && !html.includes('break 8'), 'at most 8 breaking changes');
  assert.match(html, /另有 2 項，見 release notes/);
  assert.ok(html.includes('fix &lt;a&gt;'), 'release notes text escaped');
  assert.match(html, /需要 Node （未標示）/, 'missing engines.node');
  assert.match(html, /需要 Node 20\.17\.0 以上/, 'a plain lower bound reads as words');
  assert.match(html, /cordova-android 15\.0\.0<\/span>\s*<span class="case-count"><\/span>/, 'no release date: nothing shown');
});

test('Cordova plugins: required platform versions and the known vulnerabilities, flagged when the latest is affected', () => {
  const html = renderCordovaSection({ ...snapshot, crashes: null,
    cordova: cordova({ plugins: [
      { name: 'cordova-plugin-camera', latest: '8.0.0', requires: { cordova: '>=12', 'cordova-android': '>=12.0.0', 'cordova-ios': '>=7.0.0' }, repoUrl: 'https://github.com/apache/cordova-plugin-camera' },
      { name: 'cordova-plugin-file', latest: '8.1.0', requires: {}, repoUrl: 'https://github.com/apache/cordova-plugin-file' },
    ] }),
    security: { ...security(), advisories: [
      cordovaAdvisory('cordova-plugin-camera', '< 9.0.0', '9.0.0', 'high'),
      cordovaAdvisory('cordova-plugin-file', '< 6.0.2', '6.0.2', 'low'),
      cordovaAdvisory('cordova-ios', '< 7.1.1', '7.1.1'),
    ] },
  });
  assert.match(html, /<td data-label="最低平台版本"><div>cordova-android 12\.0\.0 以上<\/div><div>cordova-ios 7\.0\.0 以上<\/div><\/td>/, 'the CLI requirement is left out, one platform a line');
  assert.match(html, /<td data-label="最低平台版本"><span class="tl-source">沒有標示<\/span><\/td>/, 'no requirements: said so');
  assert.match(html, /camera[\s\S]*?最新版仍受影響[\s\S]*?&lt; 9\.0\.0 受影響/);
  assert.match(html, /file[\s\S]*?<details class="advisory-history"><summary><span class="status status-ok">最新版 8\.1\.0 已修正<\/span> 過去的漏洞 1 筆<\/summary>[\s\S]*?status-info">低<\/span>[\s\S]*?6\.0\.2 修正/, 'fixed long ago: folded away under "fixed", with its severity');
  assert.match(html, /cordova-ios 8\.0\.1[\s\S]*?資安狀態[\s\S]*?7\.1\.1 修正/, 'platform card lists its own advisories');
  const clean = renderCordovaSection({ ...snapshot, crashes: null, cordova: cordova(), security: security() });
  assert.match(clean, /沒有已知漏洞/);
});

test('release notes read plainly: commit prefixes, PR numbers and Apple tracking numbers dropped; ranges in words', async () => {
  const { releaseNote, versionNeed, crashTitle } = await import('../src/render-security.ts');
  assert.equal(releaseNote('chore(npm)!: bump cordova-common@6.0.0 (#1234)'), 'bump cordova-common@6.0.0');
  assert.equal(releaseNote('refactor!(SPM): rename Swift package'), 'rename Swift package');
  assert.equal(releaseNote('Use an ASCII EXECUTABLE_NAME'), 'Use an ASCII EXECUTABLE_NAME', 'plain lines unchanged');
  assert.equal(releaseNote('fix: '), 'fix:', 'never empty');
  assert.equal(versionNeed('>=12.0.0'), '12.0.0 以上');
  assert.equal(versionNeed('^20.17.0 || >=22.9.0'), '<code>^20.17.0 || &gt;=22.9.0</code>', 'compound ranges kept exactly');
  assert.equal(crashTitle('Writing Tools becomes unresponsive. (177097101)'), 'Writing Tools becomes unresponsive.');
  assert.equal(crashTitle('Crash in iOS 18 (2026)'), 'Crash in iOS 18 (2026)', 'short numbers are content');
});

test('official crash notes: open problems first, one heading per component, each entry keeps its new-item key', () => {
  const item = (kind: 'known' | 'fixed', context: string, title: string) => crash({ source: 'iOS release notes', kind, context, title, url: `https://developer.apple.com/${title.slice(0, 6)}`, newOs: false });
  const html = renderCrashesSection({ ...snapshot, crashes: { ios: [
    item('fixed', 'Xcode 27.3 · Instruments', 'hang A (100000001)'), item('fixed', 'Xcode 27.3 · Instruments', 'hang B'),
    item('known', 'iOS 27 · Writing Tools', 'still broken'), item('fixed', 'Xcode 27.3 · Previews', 'crash C'),
  ], android: [], sdks: [], community: [], cordova: [] } });
  const ios = html.slice(0, html.indexOf('Android'));
  assert.ok(ios.indexOf('still broken') < ios.indexOf('hang A'), 'known issue first');
  assert.match(ios, /Xcode 27\.3 · Instruments · 2 項<\/span>/);
  assert.equal(ios.match(/class="crash-group"/g)?.length, 3);
  assert.equal(ios.match(/data-key="crash:/g)?.length, 4);
  assert.match(ios, /已知問題 1 · 已修復 3/);
  assert.match(ios, />hang A<\/(a|span)>/, 'tracking number dropped from the shown title');
  assert.match(ios, /data-key="crash:[^"]*hang A \(100000001\)"/, 'the new-item key keeps the original title, so nothing re-highlights');
});

test('framework version tables stack into cards on a phone instead of being cut off', () => {
  const html = renderFrameworksSection({ ...snapshot, frameworks: { reactNative: rn() } });
  assert.match(html, /<table class="compat-table stack-on-mobile">/);
  assert.match(html, /data-label="release notes 標示"/, 'every cell labelled for the stacked view');
});

test('a negative Stack Overflow score reads ▼ 2, not ▲ -2', () => {
  const html = renderCrashesSection({ ...snapshot, crashes: { ios: [], android: [], sdks: [], cordova: [],
    community: [crash({ source: 'Stack Overflow', title: 'Downvoted', reactions: -2, comments: 0 })] } });
  assert.match(html, /▼ 2/);
  assert.doesNotMatch(html, /▲ -/);
});

test('the version snapshot shows the complete Android QPR and iOS beta labels, dates and builds', () => {
  const html = renderSnapshotRail({ ...snapshot, android: [
    { platform: 'Android', version: 'Android 17', releaseDate: '2026-06-16' },
    { platform: 'Android', version: 'Android 17 QPR3 Beta 3', isBeta: true, releaseDate: '2026-10-29', build: 'DP11.261016.003' },
    { platform: 'Android', version: 'Android 17 QPR2 Beta 7.1', isBeta: true, releaseDate: '2026-10-16' },
  ] });
  const entries = [...html.matchAll(/data-snapshot-os="(ios|android)"[^>]*>.*?<span class="snap-version">([^<]*)<\/span>.*?<time datetime="([^"]+)"/g)].map(m => m.slice(1));
  assert.deepEqual(entries, [
    ...snapshot.ios.map(v => ['ios', v.version, v.releaseDate]),
    ['android', 'Android 17', '2026-06-16'],
    ['android', 'Android 17 QPR3 Beta 3', '2026-10-29'],
    ['android', 'Android 17 QPR2 Beta 7.1', '2026-10-16'],
  ]);
  assert.match(html, /Build DP11\.261016\.003/);
});

test('the next deadline counts from an extension still ahead, not the passed original date', () => {
  const day = (offset: number) => new Date(Date.parse(`${taipeiToday()}T00:00:00Z`) + offset * 86_400_000).toISOString().slice(0, 10);
  const timeline = [
    { platform: 'Android', date: day(-56), extensionDate: day(6), title: 'targetSdk 36', detail: '', source: 's', url: 'https://example.com/a' },
    { platform: 'Android', date: day(93), title: 'Play policy', detail: '', source: 's', url: 'https://example.com/b' },
  ];
  const html = renderSnapshotRail({ ...snapshot, timeline } as AllVersions);
  assert.match(html, /<span class="next-days">6<small>天<\/small><\/span>/);
  assert.match(html, /targetSdk 36（已申請延長者的期限）/);
});

test('the Flutter card lists recent breaking changes, each linking to its migration guide; none listed, no block', () => {
  const flutter = { name: 'Flutter' as const, latest: { version: '3.47.8', date: '2026-10-23', url: 'https://github.com/flutter/flutter/releases/tag/3.47.8', dart: '3.13.7' },
    recentMinors: [{ version: '3.47.8', date: '2026-10-23', url: 'u', dart: '3.13.7' }], releaseNotesUrl: 'https://docs.flutter.dev/release/release-notes', breakingChangesUrl: 'https://docs.flutter.dev/release/breaking-changes',
    breakingChanges: [{ minor: '3.47', changes: [{ title: 'Removal of describeEnum <x>', url: 'https://docs.flutter.dev/release/breaking-changes/remove-describeEnum' }] }] };
  const html = renderFrameworksSection({ ...snapshot, frameworks: { flutter } });
  assert.match(html, /<div class="breaking-minor">Flutter 3\.47<\/div>/);
  assert.match(html, /<a lang="en" href="https:\/\/docs\.flutter\.dev\/release\/breaking-changes\/remove-describeEnum"[^>]*>Removal of describeEnum &lt;x&gt;<\/a>/);
  assert.doesNotMatch(renderFrameworksSection({ ...snapshot, frameworks: { flutter: { ...flutter, breakingChanges: undefined } } }), /breaking-list/);
});

test('feed: a week of bank app releases is one row, each app once with its iOS and Android versions', async () => {
  const { renderFeed, weekOf } = await import('../src/render-feed.ts');
  assert.equal(weekOf('2026-12-27'), '2026-12-21', 'Sunday belongs to the week starting Monday');
  assert.equal(weekOf('2026-12-21T03:00:00Z'), '2026-12-21');
  const change = (platform: 'iOS' | 'Android', from: string, to: string, date: string, app = 'E2E 行動銀行', bank = '測試銀行') =>
    ({ key: `${platform.toLowerCase()}:${app}`, bank, app, platform, field: 'app-version' as const, from, to, date, url: `https://example.com/${platform}/${to}` });
  const bankChanges = [
    change('iOS', '1.0.0', '1.0.1', '2026-12-22'), change('iOS', '1.0.1', '1.0.2', '2026-12-24'), change('Android', '1.0.0', '1.0.2', '2026-12-23'),
    change('iOS', '3.1', '3.2', '2026-12-23', '其他 App', '其他銀行'),
    change('Android', '0.9', '1.0.0', '2026-12-16'),
    { key: 'ios:min', bank: '測試銀行', app: 'E2E 行動銀行', platform: 'iOS' as const, from: '15.0', to: '16.0', date: '2026-12-23', url: 'https://example.com/min' },
  ];
  const tracked = toTrackedItems({ deadlines: [], appleNews: [], androidNews: [], devices: [], bankChanges } as Parameters<typeof toTrackedItems>[0])
    .map(t => ({ ...t, firstSeen: `${t.date}T01:00:00Z` }));
  const html = renderFeed({ ...snapshot, tracked, recent: [], bankChanges } as AllVersions);
  const rows = html.match(/<li class="feed-row[^"]*"[^>]*>/g) ?? [];
  assert.equal(rows.length, 3, 'two weeks of releases, and the minimum OS change on its own');
  assert.match(html, /銀行 App 版本更新：2 個 App<\/span><span class="feed-author">12\/22–12\/24 · 共 4 次商店更新/);
  assert.match(html, /data-platform="iOS\|Android" data-key="feed:bank-week:2026-12-21:4"/, 'filters by either platform; a new release re-marks the row');
  assert.match(html, /E2E 行動銀行<span class="bank-update-bank">測試銀行<\/span>[\s\S]*?iOS<\/span><a[^>]*>1\.0\.0 → <strong>1\.0\.2<\/strong><\/a>[\s\S]*?Android<\/span><a[^>]*>1\.0\.0 → <strong>1\.0\.2<\/strong>/, 'earliest to latest version of the week, iOS before Android');
  assert.match(html, /銀行 App 最低版本調整：測試銀行 E2E 行動銀行 iOS 15\.0 → 16\.0/);
  assert.match(html, /銀行 App 版本更新：1 個 App[\s\S]*?12\/16 · 共 1 次/);
});

test('cross-platform news shows under the iOS and Android filters; an empty "now" list says what it holds', async () => {
  const { renderNow } = await import('../src/render-feed.ts');
  const { platformTokens } = await import('../src/render-common.ts');
  assert.equal(platformTokens('跨平台'), '跨平台|iOS|Android');
  assert.equal(platformTokens('iOS'), 'iOS');
  const news = renderNewsSection({ ...snapshot, security: null, devNews: [
    { id: 'x', source: 'Blog', platform: '跨平台', category: 'blog', title: 'Shared', url: 'https://example.com/x', date: '2026-12-20', important: false },
  ] } as AllVersions);
  assert.match(news, /data-news="跨平台\|iOS\|Android"/);
  assert.match(renderNow(snapshot), /待處理只列期限、資安與閃退/);
});
