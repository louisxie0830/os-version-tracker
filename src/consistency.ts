import type { AllVersions, SourceKey } from './fetch-all.js';
import { compareVersions } from './versions.js';

/**
 * Cross-checks of the whole snapshot, run on every refresh: where two sources say the same thing they must
 * agree, dates can't be in the future, links must be links, shares must add up, a toolchain must fit the
 * versions it's for. What can be settled for certain is corrected here (an iOS build the release feed names
 * otherwise, listed in `fixed`); everything else is returned as problems per source, which the refresh reports like any other
 * data-quality gap (an issue after it repeats).
 */

export type ConsistencyInput = Pick<AllVersions,
  'ios' | 'android' | 'iosToolchain' | 'androidToolchain' | 'xcodeSupport' | 'androidCompat' | 'agpJdk' | 'devNews' |
  'appleNews' | 'androidNews' | 'twBanks' | 'security' | 'osShare' | 'iosAdoption' | 'crashes' | 'frameworks' | 'timeline'>;

const DAY_MS = 86_400_000;
const ISO_DAY = /^\d{4}-\d{2}-\d{2}/;
const major = (v: string | undefined) => Number(/(\d+)/.exec(v ?? '')?.[1] ?? NaN);
const numeric = (v: string) => /(\d+(?:\.\d+)*)/.exec(v)?.[1] ?? '';

/** The version and build the Apple Developer Releases feed posted for iOS ("iOS 27.3.1 (24C101)") */
function feedReleases(devNews: ConsistencyInput['devNews']): Array<{ version: string; build: string }> {
  return (devNews ?? []).filter(n => n.source === 'Apple Developer Releases')
    .flatMap(n => { const m = /^iOS (\d+(?:\.\d+){0,2}) \(([0-9A-Za-z]+)\)$/.exec(n.title.trim()); return m ? [{ version: m[1], build: m[2] }] : []; });
}

export interface ConsistencyResult {
  /** What still needs someone to look, per source */
  problems: Map<SourceKey, string[]>;
  /** What was corrected in `data` here, for the run log */
  fixed: string[];
}

export function checkConsistency(data: ConsistencyInput, now = new Date()): ConsistencyResult {
  const problems = new Map<SourceKey, string[]>();
  const fixed: string[] = [];
  const add = (source: SourceKey, message: string) => problems.set(source, [...(problems.get(source) ?? []), message]);
  const tomorrow = new Date(now.getTime() + DAY_MS).toISOString().slice(0, 10);

  // ---- Versions: two official sources for iOS; betas ahead of the release they lead to
  const iosStable = data.ios.find(v => !v.isBeta);
  const feed = feedReleases(data.devNews);
  if (iosStable) {
    const same = feed.find(r => r.version === iosStable.version);
    if (same && iosStable.build && same.build !== iosStable.build) {
      fixed.push(`iOS ${iosStable.version}：軟體更新目錄的 build ${iosStable.build} 與開發者發布的 ${same.build} 不同，已改用開發者發布`);
      iosStable.build = same.build;
    }
    const newest = feed.map(r => r.version).sort((a, b) => compareVersions(b, a))[0];
    if (newest && compareVersions(newest, iosStable.version) > 0 && major(newest) === major(iosStable.version)) add('ios', `開發者發布已有 iOS ${newest}，版本表仍是 ${iosStable.version}`);
    for (const beta of data.ios.filter(v => v.isBeta)) {
      if (compareVersions(numeric(beta.version), iosStable.version) <= 0) add('ios', `Beta ${beta.version} 不比正式版 ${iosStable.version} 新，可能是舊資料`);
    }
  }
  const androidStable = data.android.find(v => !v.isBeta);
  if (androidStable) {
    for (const beta of data.android.filter(v => v.isBeta)) {
      if (major(beta.version) < major(androidStable.version)) add('android', `${beta.version} 比正式版 ${androidStable.version} 舊，可能是舊資料`);
    }
  }

  // ---- Toolchains against the versions and tables they belong with
  const xcode = data.iosToolchain?.xcodeStable;
  if (xcode && data.xcodeSupport.length && !data.xcodeSupport.some(x => x.xcode === xcode.version || compareVersions(x.xcode, xcode.version) > 0)) {
    add('xcodeSupport', `Xcode ${xcode.version} 已發布，相容性表最新只到 ${data.xcodeSupport[0].xcode}`);
  }
  if (xcode?.iosSdk && iosStable && Math.abs(major(xcode.iosSdk) - major(iosStable.version)) > 1) {
    add('iosToolchain', `Xcode ${xcode.version} 的 iOS SDK ${xcode.iosSdk} 和 iOS ${iosStable.version} 差了不只一個主版本`);
  }
  const agp = data.androidToolchain?.agpStable?.version;
  if (agp) {
    const line = agp.split('.').slice(0, 2).join('.');
    const gradle = data.androidCompat?.agpGradle;
    if (gradle?.length && !gradle.some(r => r.agp === line || compareVersions(r.agp, line) > 0)) add('androidCompat', `AGP ${agp} 已發布，AGP／Gradle 對照表沒有 ${line}`);
    if (data.agpJdk.length && !data.agpJdk.some(r => r.agp === line || compareVersions(r.agp, line) > 0)) add('agpJdk', `AGP ${agp} 已發布，AGP／JDK 對照表沒有 ${line}`);
  }

  // ---- Dates: a release, post or update can't be in the future, and must be a date
  const dated: Array<[SourceKey, string, string | undefined]> = [
    ...data.ios.map(v => ['ios', `iOS ${v.version}`, v.releaseDate] as [SourceKey, string, string | undefined]),
    ...data.android.map(v => ['android', v.version, v.releaseDate] as [SourceKey, string, string | undefined]),
    ['iosToolchain', `Xcode ${xcode?.version ?? ''}`, xcode?.releaseDate],
    ['androidToolchain', 'Android Studio', data.androidToolchain?.studioStable?.releaseDate],
    ...(data.devNews ?? []).map(n => ['devNews', `${n.source}「${n.title.slice(0, 40)}」`, n.date] as [SourceKey, string, string | undefined]),
    ...data.appleNews.map(n => ['appleNews', `「${n.title.slice(0, 40)}」`, n.date] as [SourceKey, string, string | undefined]),
    ...data.androidNews.map(n => ['androidNews', `「${n.title.slice(0, 40)}」`, n.date] as [SourceKey, string, string | undefined]),
    ...data.twBanks.flatMap(b => (['ios', 'android'] as const).filter(p => b[p]?.updated).map(p => ['twBanks', `${b.app} ${p}`, b[p]!.updated] as [SourceKey, string, string | undefined])),
    ...(data.security?.apple ?? []).map(r => ['security', r.name, r.date] as [SourceKey, string, string | undefined]),
    ...(data.security?.exploited ?? []).map(e => ['security', e.cve, e.dateAdded] as [SourceKey, string, string | undefined]),
    ...(data.security?.advisories ?? []).map(a => ['security', a.id, a.published] as [SourceKey, string, string | undefined]),
    ...[...(data.crashes?.sdks ?? []), ...(data.crashes?.community ?? []), ...(data.crashes?.cordova ?? [])].filter(c => c.date).map(c => ['crashes', `「${c.title.slice(0, 40)}」`, c.date] as [SourceKey, string, string | undefined]),
    ...Object.values(data.frameworks ?? {}).filter(f => f && typeof f === 'object' && 'latest' in f).map(f => ['frameworks', `${(f as { name: string }).name}`, (f as { latest?: { date?: string } }).latest?.date] as [SourceKey, string, string | undefined]),
  ];
  const future = new Map<SourceKey, string[]>();
  const malformed = new Map<SourceKey, string[]>();
  for (const [source, what, date] of dated) {
    if (!date || date === 'unknown') continue;
    if (!ISO_DAY.test(date)) malformed.set(source, [...(malformed.get(source) ?? []), `${what}（${date}）`]);
    else if (date.slice(0, 10) > tomorrow) future.set(source, [...(future.get(source) ?? []), `${what}（${date.slice(0, 10)}）`]);
  }
  for (const [source, list] of future) add(source, `${list.length} 筆日期在未來：${list.slice(0, 3).join('、')}${list.length > 3 ? '…' : ''}`);
  for (const [source, list] of malformed) add(source, `${list.length} 筆日期格式無法辨識：${list.slice(0, 3).join('、')}${list.length > 3 ? '…' : ''}`);

  // ---- Freshness: feeds that post every week going quiet for weeks means a feed stopped being read
  const newest = (dates: Array<string | undefined>) => dates.filter((d): d is string => !!d && ISO_DAY.test(d)).sort().at(-1);
  const staleAfter = (source: SourceKey, label: string, dates: Array<string | undefined>, days: number) => {
    const last = newest(dates);
    if (last && (now.getTime() - Date.parse(`${last.slice(0, 10)}T00:00:00Z`)) / DAY_MS > days) add(source, `${label}最新一則是 ${last.slice(0, 10)}，已超過 ${days} 天沒有新內容`);
  };
  staleAfter('devNews', '開發者新聞', (data.devNews ?? []).map(n => n.date), 21);
  staleAfter('appleNews', 'Apple 開發者新聞', data.appleNews.map(n => n.date), 90);
  staleAfter('androidNews', 'Android 開發者新聞', data.androidNews.map(n => n.date), 90);

  // ---- Links: every link the page shows must be an http(s) address
  const links: Array<[SourceKey, string | undefined]> = [
    ...(data.devNews ?? []).map(n => ['devNews', n.url] as [SourceKey, string | undefined]),
    ...data.appleNews.map(n => ['appleNews', n.url] as [SourceKey, string | undefined]),
    ...data.androidNews.map(n => ['androidNews', n.url] as [SourceKey, string | undefined]),
    ...data.timeline.map(t => [t.source === 'apple' ? 'appleRequirements' : 'playPolicy', t.url] as [SourceKey, string | undefined]),
    ...data.twBanks.flatMap(b => [['twBanks', b.ios?.url], ['twBanks', b.android?.url]] as Array<[SourceKey, string | undefined]>),
    ...(data.security?.apple ?? []).map(r => ['security', r.url] as [SourceKey, string | undefined]),
    ...(data.security?.exploited ?? []).map(e => ['security', e.url] as [SourceKey, string | undefined]),
    ...(data.security?.advisories ?? []).map(a => ['security', a.url] as [SourceKey, string | undefined]),
    ...[...(data.crashes?.ios ?? []), ...(data.crashes?.android ?? []), ...(data.crashes?.sdks ?? []), ...(data.crashes?.community ?? []), ...(data.crashes?.cordova ?? [])].map(c => ['crashes', c.url] as [SourceKey, string | undefined]),
  ];
  const badLinks = new Map<SourceKey, number>();
  for (const [source, url] of links) {
    if (url === undefined) continue;
    let ok = false;
    try { ok = /^https?:$/.test(new URL(url).protocol); } catch { ok = false; }
    if (!ok) badLinks.set(source, (badLinks.get(source) ?? 0) + 1);
  }
  for (const [source, n] of badLinks) add(source, `${n} 個連結不是有效的網址`);

  // ---- Bank apps: the minimum OS an app needs can't be newer than the newest OS
  for (const b of data.twBanks) {
    if (b.ios?.minOs && iosStable && major(b.ios.minOs) > major(iosStable.version)) add('twBanks', `${b.app} iOS 最低需求 ${b.ios.minOs} 比最新 iOS ${iosStable.version} 還新`);
    if (b.android?.minOs && androidStable && major(b.android.minOs) > major(androidStable.version)) add('twBanks', `${b.app} Android 最低需求 ${b.android.minOs} 比最新 Android 還新`);
    const target = (b.android as { targetSdk?: number } | undefined)?.targetSdk;
    if (target && androidStable?.apiLevel && target > Number(androidStable.apiLevel) + 1) add('twBanks', `${b.app} targetSdk ${target} 比最新 API ${androidStable.apiLevel} 還新`);
    for (const p of ['ios', 'android'] as const) if (b[p] && !/\d/.test(b[p]!.version ?? '')) add('twBanks', `${b.app} ${p} 版本號「${b[p]!.version ?? ''}」無法辨識`);
  }

  // ---- Shares: a breakdown by version adds up to about 100%
  const sum = (values: number[]) => values.reduce((a, b) => a + b, 0);
  for (const platform of ['ios', 'android'] as const) {
    for (const [region, share] of Object.entries((data.osShare?.[platform] ?? {}) as Record<string, { byMajor?: Array<{ share: number }> }>)) {
      const total = sum((share.byMajor ?? []).map(s => s.share));
      if (share.byMajor?.length && (total < 90 || total > 105)) add('osShare', `${platform} ${region} 各版本市佔加總 ${total.toFixed(1)}%，不在 90–105% 之間`);
    }
  }
  for (const key of ['recentDevices', 'allDevices'] as const) {
    const list = data.iosAdoption?.[key];
    if (list?.length && Math.abs(sum(list.map(x => x.value)) - 100) > 3) add('adoption', `iOS 採用率（${key}）加總 ${sum(list.map(x => x.value))}%，不是 100%`);
  }

  // ---- Security: identifiers and scores in their ranges
  const badCve = (data.security?.exploited ?? []).filter(e => !/^CVE-\d{4}-\d{4,}$/.test(e.cve));
  if (badCve.length) add('security', `${badCve.length} 筆已遭利用漏洞的 CVE 編號格式不對：${badCve.slice(0, 3).map(e => e.cve).join('、')}`);
  const badScore = (data.security?.epss ?? []).filter(s => !(s.score >= 0 && s.score <= 1 && s.percentile >= 0 && s.percentile <= 1));
  if (badScore.length) add('security', `${badScore.length} 筆 EPSS 分數不在 0–1 之間`);

  // ---- Deadlines: one title on one date twice reads as a repeat (buildDeadlineTimeline names them apart)
  const seen = new Map<string, number>();
  for (const t of data.timeline) seen.set(`${t.date}|${t.title}`, (seen.get(`${t.date}|${t.title}`) ?? 0) + 1);
  const repeated = [...seen].filter(([, n]) => n > 1).map(([k]) => k.split('|').slice(1).join('|'));
  if (repeated.length) add('playPolicy', `期限時間軸有同日同名的項目：${repeated.slice(0, 3).join('、')}`);

  return { problems, fixed };
}
