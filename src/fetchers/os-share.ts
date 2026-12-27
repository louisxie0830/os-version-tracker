import { androidApiLevel, newestPossibleAndroidMajor } from '../android-api.js';
import { compareVersions } from '../versions.js';
import { fetchText, SLOW_NETWORK_TIMEOUT_MS } from '../net.js';

/**
 * iOS / Android version market share from StatCounter Global Stats (CC BY-SA 3.0, attribution required).
 * Unlike Apple's official numbers (only "latest / previous / earlier"), these break down every version,
 * per region, which is what you need to choose a deployment target / minSdk for a Taiwanese audience.
 */

export const STATCOUNTER_URL = 'https://gs.statcounter.com/';

export type Region = 'TW' | 'ww';
export type Platform = 'ios' | 'android';

export interface VersionShare {
  version: string;
  share: number;
}

export interface Coverage {
  /** Minimum supported major version, e.g. "17" or "10" */
  min: string;
  /** API level for Android, e.g. 29 */
  api?: number;
  /** Percent of devices on this version or newer */
  covered: number;
}

export interface PlatformShare {
  byMajor: VersionShare[];
  topVersions: VersionShare[];
  coverage: Coverage[];
  url: string;
}

/** Monthly share per major version over the last year, oldest month first */
export interface ShareTrend {
  months: string[]; // YYYY-MM
  series: Array<{ version: string; shares: number[] }>;
  url: string;
}

export interface OsShare {
  month: string; // YYYY-MM
  ios: Partial<Record<Region, PlatformShare>>;
  android: Partial<Record<Region, PlatformShare>>;
  /** Absent in older snapshots, or when StatCounter's range export failed */
  trend?: Record<Platform, Partial<Record<Region, ShareTrend>>>;
  /** Phone brand share over the last year (series named by brand, largest first); absent when unavailable */
  vendor?: Partial<Record<Region, ShareTrend>>;
}

const REGION_NAME: Record<Region, string> = { TW: 'Taiwan', ww: 'Worldwide' };
type Stat = Platform | 'vendor';
const STAT: Record<Stat, { hidden: string; name: string; page: string }> = {
  ios: { hidden: 'ios_version', name: 'iOS Version', page: 'ios-version-market-share' },
  android: { hidden: 'android_version', name: 'Android Version', page: 'android-version-market-share' },
  // Brands are a phone statistic (StatCounter has no tablet split for them)
  vendor: { hidden: 'mobile_vendor', name: 'Mobile Vendor', page: 'vendor-market-share' },
};

function csvUrl(platform: Stat, region: Region, yyyymm: string, fromYyyymm = yyyymm): string {
  const ym = `${yyyymm.slice(0, 4)}-${yyyymm.slice(4)}`;
  const fromYm = `${fromYyyymm.slice(0, 4)}-${fromYyyymm.slice(4)}`;
  const params = new URLSearchParams({
    ...(platform === 'vendor'
      ? { device: 'Mobile', device_hidden: 'mobile' }
      : { device: 'Mobile & Tablet', device_hidden: 'mobile+tablet', 'multi-device': 'true' }),
    statType_hidden: STAT[platform].hidden,
    region_hidden: region,
    granularity: 'monthly',
    statType: STAT[platform].name,
    region: REGION_NAME[region],
    fromInt: fromYyyymm,
    toInt: yyyymm,
    fromMonthYear: fromYm,
    toMonthYear: ym,
    csv: '1',
  });
  return `https://gs.statcounter.com/chart.php?${params}`;
}

function pageUrl(platform: Stat, region: Region): string {
  return `${STATCOUNTER_URL}${STAT[platform].page}/${platform === 'vendor' ? 'mobile' : 'mobile-tablet'}/${region === 'TW' ? 'taiwan' : 'worldwide'}`;
}

/** Parses StatCounter's two-column CSV: "label",share */
export function parseShareCsv(csv: string): VersionShare[] {
  const rows = csv.trim().split(/\r?\n/).slice(1);
  const shares = rows.flatMap(line => {
    const [version, raw, extra] = csvCells(line.trim());
    const share = percentage(raw);
    return version && extra === undefined && share !== undefined ? [{ version, share }] : [];
  });
  if (!shares.some(s => s.share > 0)) throw new Error('No version shares in StatCounter CSV');
  return shares;
}

function percentage(raw: string | undefined): number | undefined {
  const text = raw?.trim().replace(/%$/, '');
  if (!text || !/^\d+(?:\.\d+)?$/.test(text)) return undefined;
  const n = Number(text);
  return n <= 100 ? n : undefined;
}

/** "iOS 26.6" → "26"; "16.0" → "16"; "9.0 Pie" → "9"; "Other" → undefined */
export function majorOf(platform: Platform, label: string): string | undefined {
  // "iOS 26.6" or, should the space go, "iOS26.6"
  const m = (platform === 'ios' ? label.replace(/^iOS\s*/i, '') : label).match(/^(\d+)/);
  return m?.[1];
}

const round1 = (n: number) => Math.round(n * 10) / 10;

/** One CSV line's cells, quotes removed; a comma inside quotes ("Android 9.0, Pie") stays in its cell */
export function csvCells(line: string): string[] {
  return [...line.matchAll(/(?:^|,)(?:"((?:[^"]|"")*)"|([^,]*))/g)].map(m => (m[1] !== undefined ? m[1].replace(/""/g, '"') : m[2]));
}

/** Major version for a StatCounter label, folding Android's nonsense labels (e.g. "26") into 其他 */
function majorBucket(platform: Platform, label: string): string {
  const major = majorOf(platform, label) ?? '其他';
  return platform === 'android' && Number(major) > newestPossibleAndroidMajor() ? '其他' : major;
}

/**
 * A multi-month StatCounter export ("Date","<column>",… then one row per month): each column's share per
 * month, added up into the group `groupOf` puts it in (columns it returns undefined for are skipped). Months
 * with no data at all (not published yet) are dropped; fewer than two months left is an error.
 */
function monthlyShares(csv: string, groupOf: (column: string) => string | undefined, what: string): { months: string[]; series: Array<[string, number[]]> } {
  const lines = csv.trim().split(/\r?\n/);
  const header = csvCells(lines[0] ?? '').map(h => h.trim());
  const groups = header.slice(1).map(groupOf);
  const months: string[] = [];
  const byGroup = new Map<string, number[]>();
  for (const line of lines.slice(1)) {
    const cells = csvCells(line);
    const month = cells[0]?.replace(/"/g, '');
    if (!/^\d{4}-\d{2}$/.test(month ?? '')) continue;
    if (cells.length !== header.length) continue;
    const values = cells.slice(1).map(x => percentage(x) ?? NaN);
    if (!values.some(v => v > 0)) continue;
    const index = months.push(month) - 1;
    values.forEach((v, i) => {
      const group = groups[i];
      if (!Number.isFinite(v) || group === undefined) return;
      const series = byGroup.get(group) ?? [];
      series[index] = (series[index] ?? 0) + v;
      byGroup.set(group, series);
    });
  }
  if (months.length < 2 || !byGroup.size) throw new Error(`StatCounter ${what} has fewer than two months`);
  return { months, series: [...byGroup].map(([group, shares]) => [group, months.map((_, i) => round1(shares[i] ?? 0))]) };
}

/** Share per major version per month (the multi-month version export) */
export function parseShareHistoryCsv(platform: Platform, csv: string, url: string): ShareTrend {
  const { months, series } = monthlyShares(csv, label => majorBucket(platform, label), 'history');
  return {
    months,
    series: series.map(([version, shares]) => ({ version, shares }))
      .sort((a, b) => (a.version === '其他' ? 1 : b.version === '其他' ? -1 : compareVersions(b.version, a.version))),
    url,
  };
}

/**
 * Parses a multi-month brand export ("Date","Apple","Samsung",…): one series per brand, largest in the
 * latest month first; "Unknown" and "Other" fold into 其他 (kept last).
 */
export function parseVendorHistoryCsv(csv: string, url: string): ShareTrend {
  const { months, series } = monthlyShares(csv, name => (/^(unknown|other)$/i.test(name) ? '其他' : name || undefined), 'brand history');
  return {
    months,
    series: series.map(([version, shares]) => ({ version, shares }))
      .sort((a, b) => (a.version === '其他' ? 1 : b.version === '其他' ? -1 : (b.shares.at(-1) ?? 0) - (a.shares.at(-1) ?? 0))),
    url,
  };
}

export function summarize(platform: Platform, shares: VersionShare[], url: string): PlatformShare {
  const majors = new Map<string, number>();
  for (const s of shares) {
    // StatCounter occasionally reports nonsense Android labels (e.g. "26"); keep only real Android versions
    const major = majorBucket(platform, s.version);
    majors.set(major, (majors.get(major) ?? 0) + s.share);
  }
  const byMajor = [...majors]
    .map(([version, share]) => ({ version, share: round1(share) }))
    .sort((a, b) => (a.version === '其他' ? 1 : b.version === '其他' ? -1 : compareVersions(b.version, a.version)));

  // Coverage is relative to devices whose version is known
  const known = byMajor.filter(m => m.version !== '其他');
  const total = known.reduce((sum, m) => sum + m.share, 0) || 1;
  let running = 0;
  const coverage = known.map(m => {
    running += m.share;
    return {
      min: m.version,
      ...(platform === 'android' && androidApiLevel(m.version) ? { api: androidApiLevel(m.version) } : {}),
      covered: round1((running / total) * 100),
    };
  });

  // StatCounter lists some versions twice ("iOS 27" and "iOS 27.0"): one label each, their shares added up,
  // before ranking (or 27.0 shows twice, each with part of its share)
  const label = (v: string) => (platform === 'ios' ? v.replace(/^iOS\s+/i, '') : v).replace(/\.0(?=\s|$)/, '');
  const merged = new Map<string, number>();
  for (const s of shares) if (s.version !== 'Other') merged.set(label(s.version), (merged.get(label(s.version)) ?? 0) + s.share);
  const topVersions = [...merged]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 8)
    .map(([version, share]) => ({ version, share: round1(share) }));

  return { byMajor, topVersions, coverage, url };
}

// Transport errors are already handled by net.ts. Retry only an unusable HTTP 200 export, once.
async function exportCsv<T>(url: string, label: string, parse: (csv: string) => T): Promise<T> {
  const read = () => fetchText(url, {}, SLOW_NETWORK_TIMEOUT_MS, status => `StatCounter ${label} failed: ${status}`);
  const csv = await read();
  try { return parse(csv); } catch (err) {
    console.warn(`[os-share] ${label}: ${(err as Error).message}; retrying export once`);
    await new Promise(resolve => setTimeout(resolve, 1000));
    return parse(await read());
  }
}

async function fetchCsv(platform: Platform, region: Region, yyyymm: string): Promise<VersionShare[]> {
  return exportCsv(csvUrl(platform, region, yyyymm), `${platform}/${region}`, parseShareCsv);
}

/** The previous calendar month is the latest complete one */
function previousMonths(now: Date, count: number): string[] {
  return Array.from({ length: count }, (_, i) => {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1 - i, 1));
    return `${d.getUTCFullYear()}${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
  });
}

// Keep the original columns for this refresh only. Major-version summaries cannot reconstruct point releases.
type Ranges = Map<string, string>;
function sharesForMonth(csv: string, month: string): VersionShare[] {
  const [header, ...rows] = csv.trim().split(/\r?\n/).map(csvCells);
  const row = rows.find(cells => cells[0] === month && cells.length === header.length);
  if (!row) return [];
  const shares = header.slice(1).flatMap((version, i) => {
    const share = percentage(row[i + 1]);
    return version && share !== undefined && share > 0 ? [{ version, share }] : [];
  });
  return shares;
}

async function fetchTrend(platform: Stat, region: Region, now: Date, ranges?: Ranges): Promise<ShareTrend> {
  // Twelve months up to the previous one; an unpublished latest month is dropped by the parser
  const [to] = previousMonths(now, 1);
  const from = previousMonths(now, 12).at(-1)!;
  return exportCsv(csvUrl(platform, region, to, from), `history ${platform}/${region}`, csv => {
    const url = pageUrl(platform, region);
    const trend = platform === 'vendor' ? parseVendorHistoryCsv(csv, url) : parseShareHistoryCsv(platform, csv, url);
    ranges?.set(`${platform}/${region}`, csv);
    return trend;
  });
}

/** Brand share is extra too: a failed export only leaves it out */
async function fetchVendorTrends(now: Date): Promise<OsShare['vendor']> {
  const regions = ['TW', 'ww'] as const;
  const results = await Promise.allSettled(regions.map(region => fetchTrend('vendor', region, now)));
  const vendor: NonNullable<OsShare['vendor']> = {};
  results.forEach((r, i) => {
    if (r.status === 'fulfilled') vendor[regions[i]] = r.value;
    else console.warn(`[os-share] vendor/${regions[i]} history failed (${(r.reason as Error).message})`);
  });
  return Object.keys(vendor).length ? vendor : undefined;
}

/** The trend is extra: a failed range export only leaves it out */
async function fetchTrends(now: Date, ranges: Ranges): Promise<OsShare['trend']> {
  const jobs = (['ios', 'android'] as const).flatMap(platform => (['TW', 'ww'] as const).map(region => ({ platform, region })));
  const results = await Promise.allSettled(jobs.map(j => fetchTrend(j.platform, j.region, now, ranges)));
  const trend: NonNullable<OsShare['trend']> = { ios: {}, android: {} };
  results.forEach((r, i) => {
    const { platform, region } = jobs[i];
    if (r.status === 'fulfilled') trend[platform][region] = r.value;
    else console.warn(`[os-share] ${platform}/${region} history failed (${(r.reason as Error).message})`);
  });
  return Object.keys(trend.ios).length || Object.keys(trend.android).length ? trend : undefined;
}

export async function fetchOsShare(now = new Date()): Promise<OsShare> {
  const ranges: Ranges = new Map();
  const trends = fetchTrends(now, ranges);
  const [share, trend, vendor] = await Promise.all([fetchLatestShare(now, trends.then(() => ranges)), trends, fetchVendorTrends(now)]);
  return { ...share, ...(trend ? { trend } : {}), ...(vendor ? { vendor } : {}) };
}

async function fetchLatestShare(now: Date, ranges: Promise<Ranges>): Promise<OsShare> {
  for (const month of previousMonths(now, 2)) {
    const jobs = (['ios', 'android'] as const).flatMap(platform => (['TW', 'ww'] as const).map(region => ({ platform, region })));
    const results = await Promise.allSettled(jobs.map(j => fetchCsv(j.platform, j.region, month)));
    if (results.some(r => r.status === 'rejected')) {
      const exports = await ranges;
      results.forEach((result, i) => {
        if (result.status === 'fulfilled') return;
        const { platform, region } = jobs[i];
        const csv = exports.get(`${platform}/${region}`);
        if (!csv) return;
        const shares = sharesForMonth(csv, `${month.slice(0, 4)}-${month.slice(4)}`);
        if (shares.length) {
          results[i] = { status: 'fulfilled', value: shares };
          console.info(`[os-share] ${platform}/${region} ${month} recovered from history`);
        }
      });
    }
    if (results.every(r => r.status === 'rejected')) continue;

    const share: OsShare = { month: `${month.slice(0, 4)}-${month.slice(4)}`, ios: {}, android: {} };
    results.forEach((r, i) => {
      const { platform, region } = jobs[i];
      if (r.status === 'fulfilled') share[platform][region] = summarize(platform, r.value, pageUrl(platform, region));
      else console.warn(`[os-share] ${platform}/${region} failed (${(r.reason as Error).message})`);
    });
    return share;
  }
  throw new Error('StatCounter version share unavailable');
}

/**
 * Percent of devices that can install an app whose minimum is `minOs` ("15.0", "8.1"), from a region's coverage:
 * a minimum below every listed major covers everything listed, one between majors counts the next newer one,
 * one above the newest covers nothing. Undefined without data or a numeric minimum.
 */
export function coveredFrom(share: PlatformShare | undefined, minOs: string | undefined): number | undefined {
  const major = Number(minOs?.match(/^\d+/)?.[0]);
  if (!share?.coverage.length || !Number.isFinite(major)) return undefined;
  const atOrAbove = share.coverage.filter(c => Number(c.min) >= major);
  return atOrAbove.length ? Math.max(...atOrAbove.map(c => c.covered)) : 0;
}
