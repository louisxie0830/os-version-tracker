/**
 * Deterministic browser end-to-end test.
 *
 * It builds a temporary static site from the checked-in snapshot, loads the same compiled assets used in
 * production, and runs the page probe in a real Chrome browser. No live source, persistent state or deployed
 * site is involved, so pull requests exercise the UI without depending on the network.
 */
import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { buildApiFiles, legacyApiJson } from './api.js';
import { PUBLIC_DIR, writeAppScript } from './asset-versions.js';
import { buildCalendar } from './calendar.js';
import { checkPage, formatResults, PAGES, THEMES, WIDTHS } from './check-page.js';
import { buildAtomFeed, buildNotificationsJson } from './changes.js';
import type { AllVersions } from './fetch-all.js';
import { LEGAL_PAGES, renderLegalPage } from './legal-pages.js';
import { renderHTML } from './render.js';
import { SECURITY_DATA_FILE, securityData } from './render-security-center.js';
import { PAGE_CSS } from './render-styles.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FIXTURE = path.join(ROOT, 'test', 'fixtures', 'all-versions.json');
const SITE_URL = 'https://example.test/os-version-tracker';

async function buildFixtureSite(dir: string): Promise<void> {
  const data = JSON.parse(await readFile(FIXTURE, 'utf8')) as AllVersions;
  data.android.push(
    { platform: 'Android', version: 'Android 17 QPR3 Beta 3', build: 'DP11.261016.003 / DP11.261016.004', releaseDate: '2026-10-29', isBeta: true },
    { platform: 'Android', version: 'Android 17 QPR2 Beta 7.1', build: 'CP41.260831.019', releaseDate: '2026-10-16', isBeta: true },
  );
  const sampleBank = data.twBanks.find(app => app.ios && app.android);
  if (sampleBank?.ios && sampleBank.android) {
    sampleBank.ios.rating = 4.8;
    sampleBank.android.rating = 4.2;
  }
  // Exercise the real news-list component, including its 25-row cap and every filter, with no network input.
  data.devNews = Array.from({ length: 26 }, (_, i) => ({
    id: `e2e-news-${i}`,
    source: 'E2E official feed',
    platform: i % 3 === 0 ? 'iOS' : i % 3 === 1 ? 'Android' : '跨平台',
    category: i % 2 ? 'release' : 'announcement',
    title: `E2E release ${i}`,
    url: `https://example.com/news/${i}`,
    date: '2026-10-25',
    important: i === 0,
  }));
  // Exercise the security section's urgent list, Chrome and vendor cards and its own news-list of security posts
  // (with its "show more" cap and every filter), which the snapshot predates
  const today = new Date().toISOString().slice(0, 10);
  // The snapshot predates the security report: an empty one, filled in below
  data.security ??= { apple: [], android: [], exploited: [], advisories: [] };
  {
    data.security.chrome = [{ version: '158.0.8127.36', url: 'https://chromereleases.googleblog.com/2026/11/e2e.html', published: today, fixes: 204, critical: 6, exploited: ['CVE-2026-130963'] }];
    data.security.vendors = [{ vendor: 'Samsung', title: 'Samsung Security Maintenance Release SMR-NOV-2026', url: 'https://security.samsungmobile.com/securityUpdate.smsb#SMR-NOV-2026', published: today, cves: 82, critical: 20, exploited: [] }];
    // More findings than the finding tables carry, so the probe builds the rest in the browser
    data.security.advisories = Array.from({ length: 64 }, (_, i) => ({
      id: `GHSA-e2e-${String(i).padStart(4, '0')}`, cve: `CVE-2026-${90000 + i}`, summary: `E2E advisory ${i}`, severity: i % 5 ? 'high' : 'critical',
      published: today, packages: [`e2e-package-${i}`], platform: '跨平台' as const, url: `https://github.com/advisories/GHSA-e2e-${i}`,
      ranges: [{ package: `e2e-package-${i}`, vulnerable: '< 2.0.0', patched: '2.0.0' }], ecosystems: { [`e2e-package-${i}`]: 'npm' },
    }));
    data.security.epss = [{ cve: 'CVE-2026-90003', score: 0.42, percentile: 0.97, date: today }];
    // Three of them exploited (the KEV catalogue), Android ones, for the filter menu's "只看已遭利用" and "Android"
    data.security.exploited = [90061, 90062, 90063].map(n => ({ cve: `CVE-2026-${n}`, platform: 'Android' as const, product: `E2E product ${n}`, name: `E2E ${n}`,
      dateAdded: today, description: 'E2E exploited', ransomware: false, url: `https://www.cisa.gov/known-exploited-vulnerabilities-catalog?search=CVE-2026-${n}` }));
  }
  data.devNews.push(...Array.from({ length: 17 }, (_, i) => ({
    id: `${i % 2 ? 'acs' : 'google-security'}:https://example.com/security/${i}`,
    source: i % 2 ? '數位發展部資安署' : 'Google Security Blog',
    platform: (i % 3 === 0 ? 'iOS' : i % 3 === 1 ? 'Android' : '跨平台') as 'iOS' | 'Android' | '跨平台',
    category: 'security' as const,
    title: `E2E security notice ${i}`,
    url: `https://example.com/security/${i}`,
    date: today,
    important: i < 2,
  })));
  // Exercise the trend charts (chart-switch, line-chart and its tooltip), which the snapshot predates
  const months = ['2026-05', '2026-06', '2026-07', '2026-08', '2026-09', '2026-10'];
  const trend = (names: string[]) => ({
    months,
    series: names.map((version, i) => ({ version, shares: months.map((_, m) => Math.max(1, 50 - i * 15 + (i ? -m : m * 2))) })),
    url: 'https://gs.statcounter.com/',
  });
  if (data.osShare) {
    data.osShare.trend = { ios: { TW: trend(['26', '18', '17']), ww: trend(['26', '18']) }, android: { TW: trend(['16', '15', '14']) } };
    data.osShare.vendor = { TW: trend(['Apple', 'Samsung', 'Xiaomi']), ww: trend(['Apple', 'Samsung']) };
  }
  // The Cordova section with its longest real values (platform lines, compound Node ranges, folded advisories)
  data.cordova = {
    platforms: [
      { name: 'cordova-ios', platform: 'iOS', latest: '8.2.0', node: '^20.17.0 || >=22.9.0', releasedAt: '2026-11-10', majorRelease: '8.0.0',
        breaking: ['refactor!(SPM): rename Swift package from CordovaLib to Cordova', 'chore(npm)!: bump cordova-common@6.0.0 w/ rebuilt package-lock.json (#1500)'],
        fixes: ['fix: deliver cold-launch deep link URLs after page load'], notesUrl: 'https://github.com/apache/cordova-ios/blob/master/RELEASENOTES.md', issuesUrl: 'https://github.com/apache/cordova-ios/issues' },
      { name: 'cordova-android', platform: 'Android', latest: '15.1.0', node: '>=20.17.0 || >=22.9.0', releasedAt: '2026-07-22', majorRelease: '15.0.0',
        breaking: ['feat!: bump Gradle@8.14.2 & AGP@8.10.1'], fixes: ['fix: webview loses scrollability and creates empty bottom space'],
        notesUrl: 'https://github.com/apache/cordova-android/blob/master/RELEASENOTES.md', issuesUrl: 'https://github.com/apache/cordova-android/issues' },
    ],
    plugins: [
      { name: 'cordova-plugin-inappbrowser', latest: '7.0.0', requires: { cordova: '>=12', 'cordova-android': '>=10.0.0', 'cordova-ios': '>=6.2.0' }, repoUrl: 'https://github.com/apache/cordova-plugin-inappbrowser' },
      { name: 'cordova-plugin-network-information', latest: '3.1.0', requires: {}, repoUrl: 'https://github.com/apache/cordova-plugin-network-information' },
    ],
  } as unknown as AllVersions['cordova'];
  data.security.advisories.push(
    { id: 'GHSA-e2e-iab', cve: 'CVE-2026-47430', summary: 'InAppBrowser advisory', severity: 'critical', published: '2025-01-01', packages: ['cordova-plugin-inappbrowser'], platform: '跨平台' as const,
      url: 'https://github.com/advisories/GHSA-e2e-iab', ranges: [{ package: 'cordova-plugin-inappbrowser', vulnerable: '< 6.0.1', patched: '6.0.1' }], ecosystems: { 'cordova-plugin-inappbrowser': 'npm' } },
  );
  data.bankTrend = [{ date: '2026-10-15', iOS: { '15': 3, '16': 1 }, Android: { '9': 2, '10': 2 } }, { date: '2026-10-16', iOS: { '15': 2, '16': 2 }, Android: { '9': 1, '10': 3 } }];
  await cp(PUBLIC_DIR, dir, { recursive: true });
  await writeAppScript(dir);

  await writeFile(path.join(dir, 'index.html'), renderHTML(data));
  await writeFile(path.join(dir, 'style.css'), PAGE_CSS);
  for (const page of LEGAL_PAGES) {
    await mkdir(path.dirname(path.join(dir, page.path)), { recursive: true });
    await writeFile(path.join(dir, page.path), renderLegalPage(page, await readFile(path.join(ROOT, page.source), 'utf8')));
  }

  await writeFile(path.join(dir, 'api.json'), JSON.stringify(legacyApiJson(data, SITE_URL)));
  await mkdir(path.join(dir, 'api'), { recursive: true });
  for (const [file, body] of buildApiFiles(data, SITE_URL)) await writeFile(path.join(dir, file), body);
  await writeFile(path.join(dir, 'calendar.ics'), buildCalendar(data.timeline, SITE_URL));
  await writeFile(path.join(dir, 'feed.xml'), buildAtomFeed(data.tracked, SITE_URL, data.cachedAt));
  await writeFile(path.join(dir, 'notifications.json'), buildNotificationsJson(data.tracked, data.cachedAt));
  await writeFile(path.join(dir, SECURITY_DATA_FILE), securityData(data).body);
  await writeFile(path.join(dir, 'health.json'), JSON.stringify({ status: 'ok', builtAt: data.cachedAt }));
}

export async function runE2e(): Promise<void> {
  const dir = await mkdtemp(path.join(tmpdir(), 'os-version-tracker-e2e-'));
  try {
    await buildFixtureSite(dir);
    // A small pool is faster than serial execution without exhausting display/process resources on CI or macOS.
    const report = formatResults(await checkPage(dir, WIDTHS, THEMES, PAGES, { concurrency: 4 }));
    (report.ok ? console.log : console.error)(report.text);
    if (!report.ok) throw new Error('Browser end-to-end test failed');
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  runE2e().catch(err => {
    console.error(err);
    process.exitCode = 1;
  });
}
