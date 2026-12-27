import { shownDate, type TrackedItem } from './changes.js';
import { SITE_URL, type AllVersions } from './fetch-all.js';
import { buildNowCards } from './now.js';
import { displayDate, esc, externalLink, renderReleaseDate } from './render-actions.js';
import { calendarSubscriptionUrl, safeUrl } from './safe-url.js';
import { platformClass, renderChoiceChips, taipeiTime } from './render-common.js';
import { daysUntil, taipeiToday } from './taipei-date.js';

/** "Now" cards, the feed wall, and the two side rails (filters and section nav; snapshot and subscribe). */

// Kept for existing importers
export { KIND_LABEL } from './changes.js';

/** Feed filter types; every tracked kind maps to one */
const FEED_TYPE: Record<TrackedItem['kind'], string> = {
  security: '資安',
  crash: '閃退',
  deadline: '期限',
  'apple-news': '公告',
  'android-news': '公告',
  'dev-news': '公告',
  device: '新機型',
  bank: '銀行 App',
  // Service incidents are announcements from Apple's status page
  status: '公告',
};

const FEED_TYPES = ['資安', '閃退', '期限', '公告', '新機型', '銀行 App'];

const FEED_PLATFORMS = ['iOS', 'Android', '跨平台'];

const FEED_SHOWN = 15;

const typeClass = (type: string) => `type-tag type-${({ 資安: 'security', 閃退: 'crash', 期限: 'deadline', 公告: 'news', 新機型: 'version', '銀行 App': 'bank' } as Record<string, string>)[type] ?? 'news'}`;

function feedHref(href: string): string {
  if (/^#[\w-]+$/.test(href)) return `<a class="feed-link" href="${esc(href)}">`;
  const url = safeUrl(href);
  return url ? `<a class="feed-link" href="${esc(url)}" target="_blank" rel="noopener">` : '<a class="feed-link" href="#security">';
}

export function renderNow(data: AllVersions): string {
  const cards = buildNowCards(data);
  const list = cards.length
    ? cards.map(c => `<article class="now-card now-${c.type === '資安' ? 'security' : c.type === '閃退' ? 'crash' : 'deadline'}" data-feed-item data-type="${esc(c.type)}" data-platform="${esc(c.platform)}">
        <div class="now-meta">
          <span class="${typeClass(c.type)}">${esc(c.type)}</span>
          <span class="now-platform">${esc(c.platform)}</span>
          <span>${esc(displayDate(c.meta))}</span>
        </div>
        ${feedHref(c.href)}${esc(displayDate(c.title))}</a>
        <p>${esc(displayDate(c.body))}</p>
      </article>`).join('')
    : '<p class="feed-empty">目前沒有需要立即處理的項目。</p>';
  return `<section class="feed-section" id="now" data-feed-now aria-labelledby="now-h">
    <h2 class="feed-h" id="now-h">待處理</h2>
    <div class="now-list">${list}</div>
    <p class="feed-empty" id="now-empty" data-now-empty hidden>沒有符合篩選的待處理項目。待處理只列期限、資安與閃退，其他類型請看下方「最新動態」。</p>
  </section>`;
}

type BankChange = AllVersions['bankChanges'][number];

/** The tracked id of a store release (changes.ts builds it the same way), to find a feed item's structured change */
const releaseId = (c: BankChange) => `bank:${c.key}:release:${c.platform}:${c.to}:${c.date}`;

/** Monday of the week a date (YYYY-MM-DD…) falls in, as YYYY-MM-DD */
export function weekOf(date: string): string {
  const day = new Date(`${date.slice(0, 10)}T00:00:00Z`);
  day.setUTCDate(day.getUTCDate() - (day.getUTCDay() + 6) % 7);
  return day.toISOString().slice(0, 10);
}

const md = (date: string) => date.slice(5, 10).replace('-', '/');

/**
 * A week of bank app store releases as one feed row: each app once, its iOS and Android versions side by side
 * (the earliest version of the week to the latest), opened for the details. A version per release made the
 * feed mostly bank updates; minimum OS changes are rarer and matter more, so they stay rows of their own
 */
function bankWeekRow(week: string, items: TrackedItem[], changes: Map<string, BankChange>, index: number): string {
  const apps = new Map<string, { name: string; bank: string; platforms: Map<string, { from?: string; to: string; url: string; date: string }> }>();
  const loose: TrackedItem[] = [];
  for (const item of [...items].sort((a, b) => shownDate(a).localeCompare(shownDate(b)))) {
    const c = changes.get(item.id);
    if (!c) { loose.push(item); continue; }
    const app = apps.get(`${c.bank}|${c.app}`) ?? { name: c.app, bank: c.bank, platforms: new Map() };
    apps.set(`${c.bank}|${c.app}`, app);
    const seen = app.platforms.get(c.platform);
    app.platforms.set(c.platform, { from: seen ? seen.from : c.from, to: c.to, url: c.url, date: c.date });
  }
  const platforms = FEED_PLATFORMS.filter(p => items.some(i => i.platform === p));
  const dates = items.map(shownDate).sort();
  const span = md(dates[0]) === md(dates.at(-1)!) ? md(dates[0]) : `${md(dates[0])}–${md(dates.at(-1)!)}`;
  const count = apps.size + loose.length;
  const lines = [...apps.values()].sort((a, b) => a.bank.localeCompare(b.bank, 'zh-Hant')).map(a => `<li>
        <span class="bank-update-app">${esc(a.name)}${a.name.startsWith(a.bank) ? '' : `<span class="bank-update-bank">${esc(a.bank)}</span>`}</span>
        <span class="bank-update-versions">${['iOS', 'Android'].filter(p => a.platforms.has(p)).map(p => {
          const v = a.platforms.get(p)!;
          return `<span class="bank-update-version"><span class="tl-platform ${platformClass(p)}">${p}</span>${externalLink(v.url, `${v.from ? `${esc(v.from)} → ` : ''}<strong>${esc(v.to)}</strong>`)}</span>`;
        }).join('')}</span>
      </li>`).join('') + loose.map(i => `<li>${externalLink(i.url, esc(i.title))}</li>`).join('');
  return `<li class="feed-row feed-group${index >= FEED_SHOWN ? ' list-extra' : ''}" data-feed-item data-type="銀行 App" data-platform="${esc(platforms.join('|'))}" data-key="feed:bank-week:${esc(week)}:${items.length}">
      <span class="feed-date">${esc(md(dates.at(-1)!))}</span>
      <details class="feed-main bank-updates">
        <summary><span class="feed-title">銀行 App 版本更新：${count} 個 App</span><span class="feed-author">${esc(span)} · 共 ${items.length} 次商店更新，點開看各 App 版本</span></summary>
        <ul class="bank-update-list">${lines}</ul>
      </details>
      <span class="feed-tags">${platforms.map(p => `<span class="tl-platform ${platformClass(p)}">${esc(p)}</span>`).join('')}<span class="${typeClass('銀行 App')}">銀行 App</span></span>
    </li>`;
}

export function renderFeed(data: AllVersions): string {
  const changes = new Map((data.bankChanges ?? []).filter(c => c.field === 'app-version').map(c => [releaseId(c), c]));
  const sorted = [...data.tracked].sort((a, b) => shownDate(b).localeCompare(shownDate(a)));
  // Store releases gathered by week, placed where the week's newest one falls
  type Entry = { item: TrackedItem } | { week: string; items: TrackedItem[] };
  const entries: Entry[] = [];
  const weeks = new Map<string, TrackedItem[]>();
  for (const item of sorted) {
    if (item.kind !== 'bank' || !item.id.includes(':release:')) { entries.push({ item }); continue; }
    const week = weekOf(shownDate(item));
    const group = weeks.get(week);
    if (group) group.push(item);
    else { const items = [item]; weeks.set(week, items); entries.push({ week, items }); }
  }
  const items = entries.slice(0, 80);
  const rows = items.map((entry, i) => {
    if ('week' in entry) return bankWeekRow(entry.week, entry.items, changes, i);
    const item = entry.item;
    const type = FEED_TYPE[item.kind];
    const date = shownDate(item).slice(5, 10).replace('-', '/');
    return `<li class="feed-row${i >= FEED_SHOWN ? ' list-extra' : ''}" data-feed-item data-type="${esc(type)}" data-platform="${esc(item.platform)}" data-key="feed:${esc(item.id)}">
      <span class="feed-date">${esc(date)}</span>
      <span class="feed-main">${externalLink(item.url, esc(displayDate(item.title)), 'feed-title')}${item.author ? `<span class="feed-author">作者 ${esc(item.author.name)}</span>` : ''}</span>
      <span class="feed-tags"><span class="tl-platform ${platformClass(item.platform)}">${esc(item.platform)}</span><span class="${typeClass(type)}">${esc(type)}</span></span>
    </li>`;
  }).join('');
  // Rows past the first FEED_SHOWN wait behind "show more" (the stylesheet hides them only when script runs)
  const capped = items.length > FEED_SHOWN;
  return `<section class="feed-section" id="feed" aria-labelledby="feed-h">
    <div class="feed-head">
      <h2 class="feed-h" id="feed-h">最新動態</h2>
      <span class="feed-count" data-feed-count>最近 7 天新增 ${data.recent.length} 項</span>
    </div>
    <div class="feed-box">
      ${items.length ? `<ul class="feed-list${capped ? ' is-collapsed' : ''}"${capped ? ' data-capped' : ''}>${rows}</ul>` : ''}
      <p class="feed-empty" id="feed-empty" data-feed-empty${items.length ? ' hidden' : ''}>${items.length ? '沒有符合篩選的動態。' : '目前沒有動態。'}</p>
      <p class="sr-only" role="status" data-filter-status></p>
      ${capped ? `<button type="button" class="feed-more" id="feed-more" data-show-more>載入更多（共 ${items.length} 項）</button>` : ''}
    </div>
  </section>`;
}

const SECTION_LINKS: Array<[string, string]> = [
  ['now', '待處理'], ['feed', '最新動態'], ['security', '資安'], ['crashes', '閃退'], ['cordova', 'Cordova'], ['frameworks', 'RN · Flutter'],
  ['news', '新聞'], ['trends', '趨勢'], ['ios', 'iOS'], ['android', 'Android'], ['compat', '相容性'], ['deadlines', '上架規定'],
  ['banks', '銀行 App'], ['privacy', '隱私規範'], ['legal', '免責聲明'],
];

export function renderFilterRail(): string {
  const chips = (group: string, label: string, values: string[]) => renderChoiceChips(group, label, [['all', '全部'], ...values.map((v): [string, string] => [v, v])], { attrs: `data-filter-group="${group}"` });
  return `<aside class="rail rail-left" aria-label="篩選與頁面區塊">
    <div class="rail-group">
      <span class="rail-label" id="filter-type">類型</span>
      ${chips('type', '篩選類型', FEED_TYPES)}
    </div>
    <div class="rail-group">
      <span class="rail-label">平台</span>
      ${chips('platform', '篩選平台', FEED_PLATFORMS)}
    </div>
    <section-nav><nav class="section-nav" aria-label="頁面區塊">
      <span class="rail-label">頁面區塊</span>
      ${SECTION_LINKS.map(([id, label]) => `<a href="#${id}">${label}</a>`).join('')}
    </nav></section-nav>
  </aside>`;
}

export function renderSnapshotRail(data: AllVersions): string {
  const webcal = calendarSubscriptionUrl(SITE_URL) ?? 'calendar.ics';
  const tc = data.iosToolchain;
  const agp = data.androidToolchain?.agpStable;
  const rows: Array<{ label: string; version?: string; releaseDate?: string; build?: string; platform?: string }> = [
    ...[...data.ios, ...data.android].map(v => ({
      label: `${v.platform} ${v.isBeta ? 'Beta' : '正式版'}`,
      version: v.version,
      releaseDate: v.releaseDate,
      build: v.build,
      platform: v.platform.toLowerCase(),
    })),
    { label: 'Xcode', version: tc?.xcodeStable?.version, releaseDate: tc?.xcodeStable?.releaseDate },
    { label: 'Xcode Beta', version: tc?.xcodeBeta?.version, releaseDate: tc?.xcodeBeta?.releaseDate },
    { label: 'AGP', version: agp?.version, releaseDate: agp?.releaseDate },
  ];
  const versionRows = rows.map(({ label, version, releaseDate, build, platform }) => {
    if (!version) return '';
    const platformAttr = platform ? ` data-snapshot-os="${esc(platform)}"` : '';
    const date = platform || releaseDate ? `<span class="snap-meta">發布日期 ${renderReleaseDate(releaseDate)}</span>` : '';
    const buildMeta = build ? `<span class="snap-meta">Build ${esc(build)}</span>` : '';
    return `<div${platformAttr}><dt>${esc(label)}</dt><dd><span class="snap-version">${esc(version)}</span>${date}${buildMeta}</dd></div>`;
  }).join('');
  // Taiwan's today, so the morning build (still yesterday in UTC) doesn't count one day too many
  const today = taipeiToday();
  // A deadline that was extended counts from its extension while that's still ahead (the original is past)
  const due = (d: AllVersions['timeline'][number]) => (d.extensionDate && d.extensionDate >= today && d.date < today ? d.extensionDate : d.date);
  const next = data.timeline.filter(d => due(d) >= today).sort((a, b) => due(a).localeCompare(due(b)))[0];
  const days = next ? daysUntil(due(next)) ?? 0 : 0;
  return `<aside class="rail rail-right" aria-label="版本快照">
    <div class="snap">
      <span class="rail-label">目前版本</span>
      <dl>${versionRows}</dl>
    </div>
    ${next ? `<div class="next-deadline">
      <span class="rail-label">下一個期限</span>
      <span class="next-days">${days}<small>天</small></span>
      <span class="next-title">${esc(displayDate(due(next)))} · ${esc(next.title)}${due(next) !== next.date ? '（已申請延長者的期限）' : ''}</span>
      <a href="#deadlines">完整期限時間軸</a>
    </div>` : ''}
    <div class="subscribe-card" id="subscribe">
      <span class="rail-label">訂閱更新</span>
      <p>有新規定、公告或資安消息時自動出現，不用每天來看。</p>
      <a class="btn primary" href="${esc(webcal)}">訂閱行事曆</a>
      <div class="subscribe-row">
        <a class="btn" href="calendar.ics" download>下載 .ics</a>
        <a class="btn" href="feed.xml">RSS / Atom</a>
      </div>
      <span class="rail-foot">資料更新於 ${esc(taipeiTime(data.cachedAt))}（台北）</span>
    </div>
  </aside>`;
}
