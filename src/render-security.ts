import type { AllVersions } from './fetch-all.js';
import type { CordovaPlatform } from './fetchers/cordova.js';
import type { CrashItem } from './fetchers/crashes.js';
import { versionRangeStatus, SDK_PACKAGES, type SdkAdvisory } from './fetchers/security.js';
import { renderSecurityCenter } from './render-security-center.js';
import { displayDate, esc, externalLink } from './render-actions.js';
import type { ActionStatus } from './types.js';
import { platformClass, platformTokens, renderChoiceChips, renderSources } from './render-common.js';
import { sourceId, TW_AUTHORITY, urgentSecurityItems } from './security-urgent.js';

/** Security, crashes and Cordova sections. */

const CRASH_KIND: Record<CrashItem['kind'], { label: string; status: ActionStatus }> = {
  known: { label: '已知問題', status: 'urgent' },
  fixed: { label: '已修復', status: 'ok' },
  reported: { label: '社群回報', status: 'upcoming' },
};

/** Apple's release notes end each entry with its internal tracking number "(177097101)": no use to a reader */
export const crashTitle = (title: string): string => title.replace(/\s*\((?:FB)?\d{6,}\)\s*$/, '');

function crashMeta(c: CrashItem): string {
  if (c.source !== 'GitHub' && c.source !== 'Stack Overflow') return '';
  return `<div class="tl-source">${c.date ? `${esc(displayDate(c.date))} ${c.source === 'GitHub' ? '回報' : '發問'} · ` : ''}${c.source === 'GitHub' ? '👍' : (c.reactions ?? 0) < 0 ? '▼' : '▲'} ${Math.abs(c.reactions ?? 0)} · ${c.source === 'GitHub' ? '💬' : '回答'} ${c.comments ?? 0}${c.author ? ` · 作者 ${externalLink(c.author.url, esc(c.author.name))}` : ''}${c.source === 'Stack Overflow' ? ` · ${externalLink('https://creativecommons.org/licenses/by-sa/4.0/', 'CC BY-SA')}` : ''}</div>`;
}
const crashKey = (c: CrashItem) => `crash:${esc(c.url)}:${esc(c.title.slice(0, 40))}`;

/**
 * A card of crash items. Official release notes (`grouped`) list open problems first, and entries of one kind
 * from one component ("已修復 · Xcode 27.3 · Instruments") under one heading instead of repeating it; the
 * header counts each kind. Community lists are all reports, so only "新系統相關" is marked on them
 */
function renderCrashList(title: string, items: CrashItem[], note: string, limit = 8, grouped = false): string {
  const ordered = grouped ? [...items].sort((a, b) => Number(b.kind === 'known') - Number(a.kind === 'known')) : items;
  const shown = ordered.slice(0, limit);
  const newOs = (c: CrashItem) => (c.newOs ? '<span class="status status-urgent">新系統相關</span>' : '');
  let list: string;
  if (!items.length) list = '<div class="case-body empty">目前沒有相關的閃退紀錄。</div>';
  else if (grouped) {
    const groups: CrashItem[][] = [];
    for (const c of shown) {
      const last = groups.at(-1);
      if (last && last[0].kind === c.kind && last[0].context === c.context) last.push(c); else groups.push([c]);
    }
    list = `<ul class="crash-list" data-search-rows>${groups.map(g => `<li>
        <div class="tl-head">
          <span class="status status-${CRASH_KIND[g[0].kind].status}">${CRASH_KIND[g[0].kind].label}</span>
          <span class="crash-context">${esc(g[0].context)}${g.length > 1 ? ` · ${g.length} 項` : ''}</span>
        </div>
        <ul class="crash-group">${g.map(c => `<li data-key="${crashKey(c)}">${newOs(c)}${externalLink(c.url, esc(crashTitle(c.title)), 'crash-title')}</li>`).join('')}</ul>
      </li>`).join('')}</ul>`;
  } else {
    list = `<ul class="crash-list" data-search-rows>${shown.map(c => `<li data-key="${crashKey(c)}">
        <div class="tl-head">
          ${c.kind === 'reported' ? '' : `<span class="status status-${CRASH_KIND[c.kind].status}">${CRASH_KIND[c.kind].label}</span>`}
          ${newOs(c)}
          <span class="crash-context">${esc(c.context)}</span>
        </div>
        ${externalLink(c.url, esc(crashTitle(c.title)), 'crash-title')}
        ${crashMeta(c)}
      </li>`).join('')}</ul>`;
  }
  const kinds = grouped ? (['known', 'fixed', 'reported'] as const).map(k => [k, items.filter(c => c.kind === k).length] as const).filter(([, n]) => n) : [];
  const count = kinds.length ? kinds.map(([k, n]) => `${CRASH_KIND[k].label} ${n}`).join(' · ') : items.length ? `共 ${items.length} 項` : '';
  return `<div class="case">
    <div class="case-head">
      <span class="case-no">${title}</span>
      <span class="case-count">${count}${items.length > limit ? `（顯示前 ${limit} 項）` : ''}</span>
    </div>
    ${list}
    <div class="crash-note">${note}</div>
  </div>`;
}

export function renderCrashesSection(data: AllVersions): string {
  const c = data.crashes;
  if (!c) return '';
  const iosMajor = data.ios.find(v => !v.isBeta)?.version.match(/^\d+/)?.[0];
  const androidMajor = data.android.find(v => !v.isBeta)?.version.match(/\d+/)?.[0];
  return `<section class="panel" id="crashes">
    <h2>閃退與當機</h2>
    <p class="table-note">從官方 release notes 整理出與閃退、當機、無回應相關的已知問題與修正，加上熱門 SDK 在 GitHub 上近 30 天的閃退回報，以及 Stack Overflow 上的社群討論。升級系統或 SDK 前可以先看這裡。</p>
    <div class="crash-grid">
      ${renderCrashList(`iOS ${iosMajor ?? ''} 與 Xcode`, c.ios, 'Apple 官方 release notes 的 Known Issues / Resolved Issues；尚未修復的排在前面', 8, true)}
      ${renderCrashList(`Android ${androidMajor ?? ''}`, c.android, 'Android 官方 release notes（最新 QPR beta）的已知問題與修正；尚未修復的排在前面', 8, true)}
      ${renderCrashList('熱門 SDK（GitHub 近 30 天）', c.sdks, 'Firebase、Facebook、React Native、Flutter、Lottie、Glide、OkHttp、Sentry 等 18 個 repo；社群回報，未必已確認', 10)}
      ${renderCrashList('社群討論（Stack Overflow 近 90 天）', c.community, '依票數與回答數排序；標題含閃退、當機、無回應的 iOS / Android / 跨平台問題')}
    </div>
    <div class="forum-links">
      <span>Apple Developer Forums（需在瀏覽器開啟）：</span>
      <a href="https://developer.apple.com/forums/topics/community" target="_blank" rel="noopener">社群主題</a>
      <a href="https://developer.apple.com/forums/search?q=crash" target="_blank" rel="noopener">搜尋 crash</a>
      <a href="https://developer.apple.com/forums/search?q=hang" target="_blank" rel="noopener">搜尋 hang</a>
      <a href="https://developer.apple.com/forums/topics/developer-tools-and-services/developer-tools-and-services-xcode" target="_blank" rel="noopener">Xcode 討論區</a>
    </div>
    ${renderSources(data, ['crashes'])}
  </section>`;
}

/**
 * A release-note line without its commit prefix and pull request number: "chore(npm)!: bump cordova-common@6.0.0
 * (#1234)" reads "bump cordova-common@6.0.0". The words themselves are kept as written
 */
export const releaseNote = (line: string): string => line.replace(/^\s*[a-z]+!?(?:\([^)]*\))?!?\s*:\s*/i, '').replace(/\s*\(#\d+\)\s*$/, '').trim() || line.trim();

/** An npm range as a reader says it: ">=12.0.0" is "12.0.0 以上"; anything else stays as written, as code */
export const versionNeed = (range: string): string => {
  const plain = range.trim().match(/^>=\s*(\d+(?:\.\d+)*)$/);
  return plain ? `${esc(plain[1])} 以上` : `<code>${esc(range)}</code>`;
};

function renderCordovaPlatform(p: CordovaPlatform, advisories = ''): string {
  const notes = (title: string, items: string[], limit: number) => items.length
    ? `<div class="cordova-notes"><div class="cordova-notes-title">${title}</div><ul>${items.slice(0, limit).map(i => `<li lang="en">${esc(releaseNote(i))}</li>`).join('')}</ul>${items.length > limit ? `<div class="tl-source">另有 ${items.length - limit} 項，見 release notes</div>` : ''}</div>`
    : '';
  return `<div class="case">
    <div class="case-head">
      <span class="case-no">${esc(p.name)} ${esc(p.latest)}</span>
      <span class="case-count">${p.releasedAt ? `${esc(displayDate(p.releasedAt))} 發布` : ''}</span>
    </div>
    <div class="case-body">
      <div class="action-detail">需要 Node ${p.node ? versionNeed(p.node) : '（未標示）'}</div>
      ${advisories ? `<div class="cordova-notes"><div class="cordova-notes-title">資安狀態</div>${advisories}</div>` : ''}
      ${notes(`從 ${esc(p.majorRelease)} 之前的版本升級：破壞性變更`, p.breaking, 8)}
      ${notes(`${esc(p.latest)} 修正的問題`, p.fixes, 6)}
      <div class="tl-source">${externalLink(p.notesUrl, '完整 release notes')} · ${externalLink(p.issuesUrl, 'GitHub issues')}</div>
    </div>
  </div>`;
}

/** Advisories touching one npm package, with the range that applies to it */
export function advisoriesFor(data: AllVersions, pkg: string): Array<{ advisory: SdkAdvisory; vulnerable?: string; patched?: string }> {
  return (data.security?.advisories ?? []).flatMap(advisory => (advisory.ranges ?? [])
    .filter(r => r.package === pkg)
    .map(r => ({ advisory, vulnerable: r.vulnerable, patched: r.patched })));
}

const advisoryRow = (a: SdkAdvisory, vulnerable: string | undefined, patched: string | undefined, label: string, status: string) => `<div class="plugin-advisory">
      <span class="status status-${status}">${label}</span>
      ${externalLink(a.url, esc(vulnerable ? `${vulnerable} 受影響` : a.summary))}${patched ? `<span class="tl-source">${esc(patched)} 修正${a.cve ? ` · ${esc(a.cve)}` : ''}</span>` : ''}
    </div>`;

/**
 * What the known advisories mean for the latest version, first: still affected, not sure, or fixed. Advisories
 * the latest version is no longer in stay listed, folded away, so an old fix doesn't read as a current risk
 */
export function renderAdvisoryNotes(data: AllVersions, pkg: string, latest: string): string {
  const found = advisoriesFor(data, pkg).map(f => ({ ...f, affected: versionRangeStatus(latest, f.vulnerable) }));
  if (!found.length) return '<span class="status status-ok">沒有已知漏洞</span>';
  const current = found.filter(f => f.affected !== false);
  const past = found.filter(f => f.affected === false);
  const rows = current.map(({ advisory: a, vulnerable, patched, affected }) => advisoryRow(a, vulnerable, patched, affected ? '最新版仍受影響' : '適用版本待確認', affected ? 'urgent' : SEVERITY[a.severity].status));
  const history = past.length
    ? `<details class="advisory-history"><summary>${current.length ? '' : `<span class="status status-ok">最新版 ${esc(latest)} 已修正</span> `}過去的漏洞 ${past.length} 筆</summary>${past.map(({ advisory: a, vulnerable, patched }) => advisoryRow(a, vulnerable, patched, SEVERITY[a.severity].label, SEVERITY[a.severity].status)).join('')}</details>`
    : '';
  return rows.join('') + history;
}

function renderCordovaPlugins(data: AllVersions): string {
  const plugins = data.cordova?.plugins ?? [];
  if (!plugins.length) return '';
  // One line per platform: "cordova-ios 5.1.0 以上"
  const requires = (r: Record<string, string>) => Object.entries(r)
    .filter(([k]) => k !== 'cordova')
    .map(([k, v]) => `<div>${esc(k.startsWith('cordova-') ? k : `cordova-${k}`)} ${versionNeed(v)}</div>`)
    .join('') || '<span class="tl-source">沒有標示</span>';
  const rows = plugins.map(p => `<tr>
      <td class="row-title" data-label="Plugin">${externalLink(p.repoUrl, esc(p.name.replace('cordova-plugin-', '')))}</td>
      <td data-label="最新版"><code>${esc(p.latest)}</code></td>
      <td data-label="最低平台版本">${requires(p.requires)}</td>
      <td class="wrap-cell" data-label="資安狀態">${renderAdvisoryNotes(data, p.name, p.latest)}</td>
    </tr>`).join('');
  return `<h3 class="subhead">核心 plugin</h3>
    <p class="table-note">最新版本與它需要的最低 cordova-ios / cordova-android 版本（取自 npm 的 cordovaDependencies）。資安狀態先說最新版是否受影響；過去的漏洞收合在下方，專案用的版本低於「修正」版本就仍受影響。</p>
    <div class="table-wrap"><table class="compat-table stack-on-mobile">
      <thead><tr><th>Plugin</th><th>最新版</th><th>最低平台版本</th><th>資安狀態</th></tr></thead>
      <tbody data-search-rows>${rows}</tbody>
    </table></div>`;
}

export function renderCordovaSection(data: AllVersions): string {
  const platforms = data.cordova?.platforms ?? [];
  const issues = data.crashes?.cordova ?? [];
  if (!platforms.length && !data.crashes) return '';
  return `<section class="panel" id="cordova">
    <h2>Cordova 版本與閃退</h2>
    <p class="table-note">cordova-ios / cordova-android 的最新版本，以及升級前要注意的破壞性變更（取自官方 RELEASENOTES.md）；7 個核心 plugin 的版本、平台需求與已知漏洞；最後是平台與 plugin 在 GitHub 上近半年的閃退、白屏、無法啟動回報。</p>
    <div class="crash-grid">
      ${platforms.map(p => renderCordovaPlatform(p, renderAdvisoryNotes(data, p.name, p.latest))).join('')}
    </div>
    ${renderCordovaPlugins(data)}
    <div class="mt-16">
      ${renderCrashList('閃退與無法啟動（GitHub 近半年）', issues, 'apache/cordova-ios、cordova-android 與 camera、inappbrowser、file 等 7 個核心 plugin；社群回報，未必已確認。提到最新 iOS / Android 版本的排在前面', 10)}
    </div>
    ${renderSources(data, ['cordova', 'crashes'])}
  </section>`;
}

const SEVERITY: Record<SdkAdvisory['severity'], { label: string; status: string }> = {
  critical: { label: '嚴重', status: 'urgent' },
  high: { label: '高', status: 'urgent' },
  medium: { label: '中', status: 'upcoming' },
  low: { label: '低', status: 'info' },
  unknown: { label: '未分級', status: 'info' },
};

function securityCard(title: string, rows: string[], note: string, empty: string, limit = 8, total = rows.length): string {
  return `<div class="case">
    <div class="case-head">
      <span class="case-no">${title}</span>
      <span class="case-count">${total > limit ? `顯示 ${limit} / ${total} 項` : total ? `共 ${total} 項` : ''}</span>
    </div>
    ${rows.length ? `<ul class="crash-list" data-search-rows>${rows.slice(0, limit).join('')}</ul>` : `<div class="case-body empty">${empty}</div>`}
    <div class="crash-note">${note}</div>
  </div>`;
}

export function renderSecuritySection(data: AllVersions): string {
  const s = data.security;
  if (!s) return `<section class="panel" id="security"><h2>資安</h2><p class="table-note">本次尚未取得資安報告，不能據此判定沒有風險。套件匯入與個人驗證紀錄仍可使用。</p>${renderSecurityCenter(data, '')}${renderSources(data, ['security'])}</section>`;
  const exploitedBadge = (cves: string[]) => cves.length ? `<span class="status status-urgent">可能已遭利用：${esc(cves.join('、'))}</span>` : '';

  const kev = s.exploited.map(v => `<li data-key="security:kev:${esc(v.cve)}">
      <div class="tl-head">
        <span class="tl-platform ${platformClass(v.platform)}">${esc(v.platform)}</span>
        ${v.ransomware ? '<span class="status status-urgent">勒索軟體使用</span>' : ''}
        <span class="crash-context">${esc(displayDate(v.dateAdded))} 列入 · ${esc(v.product)}</span>
      </div>
      ${externalLink(v.url, `${esc(v.cve)}：${esc(v.name)}`, 'crash-title')}
      <div class="tl-source">${esc(v.description)}</div>
    </li>`);

  const apple = s.apple.map(r => `<li${r.url ? ` data-key="security:apple:${esc(r.url)}"` : ''}>
      <div class="tl-head">
        ${exploitedBadge(r.exploited)}
        <span class="crash-context">${esc(displayDate(r.date))}${r.cves ? ` · ${r.cves} 個 CVE` : r.url ? '' : ' · 沒有公布 CVE'}</span>
      </div>
      ${r.url ? externalLink(r.url, esc(r.name), 'crash-title') : `<span class="crash-title">${esc(r.name)}</span>`}
    </li>`);

  const android = s.android.map(b => `<li data-key="security:android:${esc(b.url)}">
      <div class="tl-head">
        ${exploitedBadge(b.exploited)}
        <span class="crash-context">${esc(displayDate(b.published))} 發布${b.patchLevels.length ? ` · 修補程式等級 ${esc(displayDate(b.patchLevels.join(' / ')))}` : ''}${b.cves ? ` · ${b.cves} 個 CVE` : b.cves === 0 ? ' · 本月沒有公布 CVE' : ''}</span>
      </div>
      ${externalLink(b.url, esc(b.title), 'crash-title')}
      ${b.mostSevere ? `<div class="tl-source">最嚴重：${esc(b.mostSevere)}</div>` : ''}
    </li>`);

  const chrome = (s.chrome ?? []).map(c => `<li data-key="security:chrome:${esc(c.version)}">
      <div class="tl-head">
        ${exploitedBadge(c.exploited)}
        <span class="crash-context">${esc(displayDate(c.published))}${c.fixes !== undefined ? ` · ${c.fixes} 個安全性修補` : ''}${c.critical ? `（嚴重 ${c.critical} 個）` : ''}</span>
      </div>
      ${externalLink(c.url, `Chrome ${esc(c.version)} 穩定版`, 'crash-title')}
    </li>`);

  const vendors = (s.vendors ?? []).map(b => `<li data-key="security:vendor:${esc(b.url)}">
      <div class="tl-head">
        ${exploitedBadge(b.exploited)}
        <span class="tl-platform ${platformClass('Android')}">${esc(b.vendor)}</span>
        <span class="crash-context">${esc(displayDate(b.published))}${b.patchLevel ? ` · 修補程式等級 ${esc(displayDate(b.patchLevel))}` : ''}${b.cves !== undefined ? ` · ${b.cves} 個 CVE` : ''}${b.critical ? `（嚴重 ${b.critical} 個）` : ''}</span>
      </div>
      ${externalLink(b.url, esc(b.title), 'crash-title')}
    </li>`);

  const advisories = s.advisories.map(a => `<li data-key="security:ghsa:${esc(a.id)}">
      <div class="tl-head">
        <span class="status status-${SEVERITY[a.severity].status}">${SEVERITY[a.severity].label}</span>
        <span class="tl-platform ${platformClass(a.platform)}">${esc(a.platform)}</span>
        <span class="crash-context">${esc(displayDate(a.published))} · ${esc(a.packages.join('、'))}</span>
      </div>
      ${externalLink(a.url, esc(a.summary), 'crash-title')}
      <div class="tl-source">${esc(a.id)}${a.cve ? ` · ${esc(a.cve)}` : ''}</div>
    </li>`);

  return `<section class="panel" id="security">
    <h2>資安</h2>
    <p class="table-note">所有會影響 App 的資安訊息集中在這裡，全部取自原始發布者：已確認在外遭到利用的漏洞、Apple、Android、Chrome（WebView）與手機廠商的安全性更新、常用 SDK 的資安公告、金融資安事件與偽冒通報，以及資安部落格與台灣主管機關的公告。最上方是需要立即處理的項目與建議動作。</p>
    ${renderUrgent(data)}
    ${renderSecurityCenter(data, `<div class="crash-grid">
      ${securityCard('已遭利用的漏洞（近 180 天）', kev, '美國 CISA 已知遭利用漏洞清單（KEV）；Chromium 會影響 Android WebView 與 Chrome', '近 180 天沒有新增與 iOS / Android / WebView 相關的項目。')}
      ${securityCard('Apple 安全性更新（近 120 天）', apple, 'iOS / iPadOS、Safari（WKWebView 使用的 WebKit）與 Xcode；取自 Apple 安全性更新頁面', '近 120 天沒有相關的安全性更新。')}
      ${securityCard('Android 安全性公告', android, '每月的 Android Security Bulletin；修補程式等級可在裝置的「設定 → 安全性」查看', '目前抓不到 Android 安全性公告。', 3)}
      ${s.chrome ? securityCard('Chrome 安全性更新（WebView）', chrome, 'Chrome Releases 的桌面穩定版公告；Android System WebView 與 Chrome 使用相同的 Chromium 程式碼，修補同步推出', '目前抓不到 Chrome 穩定版公告。', 4) : ''}
      ${s.vendors ? securityCard('手機與晶片廠商安全公告', vendors, 'Pixel、Samsung（台灣 Android 第一大品牌）與 MediaTek 晶片的每月公告；Samsung 只公布月份。Qualcomm 的公告頁需要瀏覽器執行程式才看得到內容，沒有收錄', '目前抓不到廠商安全公告。', 6) : ''}
      ${securityCard('常用 SDK 資安公告', advisories, `取自 GitHub Advisory Database：Cordova、React Native、Expo、Capacitor、Flutter WebView、dio、OkHttp、Gson、Retrofit、Glide、Alamofire、Firebase、Sentry 等 ${SDK_PACKAGES.length} 個套件；依公布日期排序`, '這些套件目前沒有資安公告。', 8)}
    </div>
    ${renderSecurityNews(data)}`)}
    ${renderSources(data, ['security', 'devNews'])}
  </section>`;
}

/** The items to act on now, each with what to do (security-urgent.ts); "nothing urgent" is worth saying too */
function renderUrgent(data: AllVersions): string {
  const items = urgentSecurityItems(data);
  const rows = items.map(i => `<li data-key="security:urgent:${esc(i.key)}">
      <div class="tl-head">
        <span class="tl-platform ${platformClass(i.platform)}">${esc(i.platform)}</span>
        <span class="crash-context">${esc(displayDate(i.date))} · ${esc(i.source)}</span>
      </div>
      ${externalLink(i.url, esc(i.title), 'crash-title')}
      <div class="urgent-action"><strong>建議動作</strong>${esc(i.action)}</div>
    </li>`).join('');
  return `<div class="case urgent-case">
    <div class="case-head">
      <span class="case-no">需要立即處理</span>
      <span class="case-count">${items.length ? `共 ${items.length} 項` : ''}</span>
    </div>
    ${items.length ? `<ul class="crash-list" data-search-rows>${rows}</ul>` : '<div class="case-body empty">目前沒有需要立即處理的資安項目。</div>'}
    <div class="crash-note">已遭利用的漏洞與修補它的更新（近 30 天，廠商每月公告 45 天）、嚴重或高風險的 SDK 公告（近 30 天），以及台灣主管機關的緊急修補呼籲與事件（近 14 天）。新項目會在網站更新前就以 GitHub Issue 通知。</div>
  </div>`;
}

const SECURITY_NEWS_SHOWN = 15;

/**
 * Security posts and notices (the security category of the news feeds): Google and GitHub security blogs,
 * Project Zero, OWASP MASVS, and Taiwan's authorities. Filtered by <news-list> like the developer news.
 */
function renderSecurityNews(data: AllVersions): string {
  const items = (data.devNews ?? []).filter(n => n.category === 'security');
  if (!items.length) return '';
  const capped = items.length > SECURITY_NEWS_SHOWN;
  const rows = items.map((n, i) => {
    const taiwan = TW_AUTHORITY.includes(sourceId(n));
    return `<li class="news-item${i >= SECURITY_NEWS_SHOWN ? ' list-extra' : ''}" data-sec="${esc(platformTokens(n.platform))}${taiwan ? '|tw' : ''}${n.important ? '|important' : ''}" data-key="secnews:${esc(n.url)}">
      <span class="news-date">${esc(displayDate(n.date))}</span>
      <span class="tl-platform ${platformClass(n.platform)}">${esc(n.platform)}</span>
      ${n.important ? '<span class="status status-urgent news-flag">重要</span>' : ''}
      ${externalLink(n.url, esc(n.title), 'news-title')}
      <span class="news-source">${esc(n.source)}</span>
    </li>`;
  }).join('');
  return `<div class="subhead">資安公告與文章（近 60 天）</div>
    <news-list filters="sec">
      ${renderChoiceChips('sec', '篩選資安公告', [['all', '全部'], ['iOS', 'iOS'], ['Android', 'Android'], ['跨平台', '跨平台'], ['tw', '台灣'], ['important', '只看重要']], { className: 'news-filters' })}
      <div class="case mt-12">
        <ul class="news news-feed${capped ? ' is-collapsed' : ''}"${capped ? ' data-capped' : ''} data-news-items data-search-rows>${rows}</ul>
        ${capped ? `<button type="button" class="news-show-more" data-show-more>顯示更多（共 ${items.length} 則）</button>` : ''}
        <div class="news-empty" data-news-empty hidden>沒有符合的資安公告</div>
        <p class="sr-only" role="status" data-filter-status></p>
      </div>
    </news-list>
    <p class="table-note">「重要」為已遭利用的漏洞、CVE、緊急修補呼籲、憑證遭冒用或撤銷、供應鏈攻擊與資料外洩。台灣：數位發展部資安署、金管會與銀行局（金融資安新聞稿、資安或個資相關裁罰）、TWCERT/CC 漏洞公告（行動 App、金融相關）。</p>`;
}
