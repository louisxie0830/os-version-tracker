import { createHash } from 'node:crypto';
import type { AllVersions } from './fetch-all.js';
import { esc, externalLink } from './render-actions.js';
import { securityFindings, FISAC_URL, type EpssScore, type FinancialNotice, type SecurityFinding } from './security-intelligence.js';

const empty = (message: string) => `<p class="table-note">${message}</p>`;
const stamp = (value?: string) => value ? esc(value.slice(0, 19).replace('T', ' ')) : '未取得';
/**
 * The finding tables list every CVE in every advisory (well over a thousand rows, megabytes of markup). The page
 * carries only the first SECURITY_TABLE_SHOWN of each; the browser builds the rest from the page's finding data
 * (src/browser/security-rows.ts) when a filter or "顯示全部" needs them
 */
export const SECURITY_TABLE_SHOWN = 50;
/**
 * `total` is the table's full length when only its first rows are given (the finding tables); `values` holds each
 * row's filter values ("iOS|exploited"), what the table's filter menu matches
 */
const table = (caption: string, headers: string[], rows: string[][], capped?: string, total = rows.length, values?: string[]) => {
  if (!total) return empty('本次沒有可顯示的資料，請查看「來源狀態」；未取得資料不代表沒有風險。');
  const cap = capped && total > SECURITY_TABLE_SHOWN;
  const body = rows.slice(0, cap ? SECURITY_TABLE_SHOWN : undefined).map((row, i) => `<tr${values ? ` data-filter="${esc(values[i])}"` : ''}>${row.map((cell, j) => `<td data-label="${esc(headers[j])}">${cell}</td>`).join('')}</tr>`).join('');
  return `<div class="table-wrap"><table class="compat-table stack-on-mobile security-table"><caption>${esc(caption)}</caption><thead><tr>${headers.map(h => `<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${body}</tbody></table></div>${cap
    ? `<p class="table-note" data-security-cap="${esc(capped)}">先顯示前 ${SECURITY_TABLE_SHOWN} 筆（共 ${total} 筆，依處理順序）；上方篩選會套用到全部。<button type="button" class="news-show-more" data-security-show-all="${esc(capped)}">顯示全部 ${total} 筆</button></p>`
    : ''}`;
};
/** A finding's filter values: its platform, and "exploited" when it has been (src/browser/security-rows.ts: the same) */
export const findingFilter = (f: Pick<SecurityFinding, 'platform' | 'exploited'>): string => `${f.platform}${f.exploited ? '|exploited' : ''}`;
const FINDING_CHOICES: Array<[string, string]> = [['all', '全部'], ['iOS', 'iOS'], ['Android', 'Android'], ['跨平台', '跨平台'], ['exploited', '只看已遭利用']];
const filter = (id: string, choices: Array<[string, string]>) => `<label class="security-search">篩選此表<select data-security-filter="${id}">${choices.map(([value, text]) => `<option value="${esc(value)}">${esc(text)}</option>`).join('')}</select></label>`;
const storeIdentity = (raw?: string) => {
  try {
    const url = new URL(raw ?? '');
    return url.hostname === 'apps.apple.com' ? url.pathname.match(/\/id(\d+)/)?.[1] ?? '未取得' : url.hostname === 'play.google.com' ? url.searchParams.get('id') ?? '未取得' : '未取得';
  } catch { return '未取得'; }
};

function financialTable(items: FinancialNotice[], phishing: boolean): string {
  return table(phishing ? '官方偽冒與釣魚通報' : '金融資安公告時間軸', ['公告／更新', '官方資訊', '目前可確認'], items.map(n => [
    `${n.published ? `${esc(n.published)} 公告<br>` : ''}${esc(n.updated)} 更新`,
    `${externalLink(n.url, esc(n.title))}<div class="tl-source">${esc(n.source)}</div>${(n.indicators ?? []).length ? `<ul class="security-indicators">${n.indicators!.map(i => `<li><code>${esc(i.value)}</code> · ${i.reportedStatus === 'inactive' ? '來源標示已失效' : '有效性待確認'}</li>`).join('')}</ul>` : ''}`,
    `${phishing ? '來源列為疑似偽冒／釣魚線索' : n.kind === 'regulatory' ? '主管機關裁罰公告' : '官方公告；事件階段待逐案確認'}<div class="tl-source">首次收錄 ${stamp(n.observedAt)}</div>`,
  ]), undefined, items.length, items.map(n => n.kind));
}

/** The finding rows, built in the browser as well (src/browser/security-rows.ts): keep both the same */
export function remediationCells(f: SecurityFinding): string[] {
  return [
    `${externalLink(f.url, esc(f.id))}<div>${esc(f.product)}</div><div class="tl-source">${esc(f.component ?? f.platform)} · ${esc(f.date)}</div>`,
    esc(f.affected ?? '官方資料尚未取得或未明列，待確認'),
    `${esc(f.fixed ?? '尚未取得修補版本，請查看原廠公告')}<div class="tl-source">${esc(f.action ?? '暫時緩解措施尚未取得，請以原始公告為準')}</div>`,
    f.exploited ? '<span class="status status-urgent">已有利用紀錄／原廠警示</span>' : '目前收錄資料未標示；不代表未遭利用',
  ];
}
export function priorityCells(f: SecurityFinding, i: number, score?: EpssScore): string[] {
  return [`<span class="priority-rank">${i + 1}</span>${f.exploited ? '<span class="status status-urgent">已遭利用</span>' : ''}`,
    `${externalLink(f.url, esc(f.id))}<div>${esc(f.product)}</div>`,
    `${esc(f.severity ?? '未提供分級')}${f.cvss !== undefined ? ` · ${f.cvss.toFixed(1)}/10` : ' · CVSS 未提供'}`,
    score ? `${(score.score * 100).toFixed(2)}%<div class="tl-source">百分位 ${(score.percentile * 100).toFixed(1)} · ${esc(score.date)}</div>` : '未取得評分'];
}


/** The security center's data, served next to the page (static build and server) */
export const SECURITY_DATA_FILE = 'security-data.json';
const dataCache = new WeakMap<AllVersions, { body: string; version: string }>();
/**
 * Every finding (with its EPSS score): what the browser builds the finding rows from. Over a thousand findings, so it is its own file, fetched when
 * the security center is near the screen, rather than part of the page. `version` names this content in the
 * page's link to it, so a cached copy of another snapshot is never used
 */
export function securityData(data: AllVersions): { body: string; version: string } {
  const cached = dataCache.get(data);
  if (cached) return cached;
  const report = data.security;
  const scores = new Map((report?.epss ?? []).map(s => [s.cve, s]));
  const body = JSON.stringify({
    findings: securityFindings(report).map(f => {
      const score = scores.get(f.cve ?? '');
      return { ...f, ...(score ? { epss: { score: score.score, percentile: score.percentile, date: score.date } } : {}) };
    }),
  });
  const result = { body, version: createHash('sha256').update(body).digest('hex').slice(0, 12) };
  dataCache.set(data, result);
  return result;
}

export function renderSecurityCenter(data: AllVersions, existing: string): string {
  const report = data.security;
  const findings = securityFindings(report);
  const scores = new Map((report?.epss ?? []).map(s => [s.cve, s]));
  const notices = report?.financialNotices ?? [];
  const shown = findings.slice(0, SECURITY_TABLE_SHOWN);
  const remediation = table('漏洞與原廠修補對照', ['漏洞／產品', '原廠適用資訊／受影響範圍', '原廠修補與措施', '利用狀態'], shown.map(remediationCells), 'remediation', findings.length, shown.map(findingFilter));
  const priority = table('漏洞評估順序（尚未比對你的環境）', ['評估順序', '漏洞／產品', '嚴重度／CVSS', 'EPSS'],
    shown.map((f, i) => priorityCells(f, i, scores.get(f.cve ?? ''))), 'priority', findings.length, shown.map(findingFilter));
  const statusLabels = { ok: '取得資料', partial: '部分資料未取得', failed: '抓取失敗' };
  const sourceRows = [...(report?.subsources ?? []), ...(report?.newsSources ?? [])].map(s => [externalLink(s.url, esc(s.label)),
    `<span class="status status-${s.status === 'ok' ? 'ok' : 'urgent'}">${statusLabels[s.status]}</span> · ${s.count} 筆`,
    stamp(s.checkedAt), stamp(s.lastSuccessAt), esc(s.error ?? '—')]);
  for (const key of ['devNews'] as const) {
    const source = data.sources[key];
    if (source && !report?.newsSources?.length) sourceRows.push([externalLink(source.url, esc(source.label)), source.ok ? '主來源有資料；不代表所有新聞 feed 都成功' : '抓取失敗', stamp(source.fetchedAt), source.ok ? stamp(source.fetchedAt) : stamp(source.staleFrom), '金融事件由既有官方新聞來源彙整']);
  }
  const sources = table('各資安來源完整性', ['來源', '狀態／筆數', '本次檢查（UTC）', '最後完整成功（UTC）', '說明'], sourceRows);
  const tabs: Array<[string, string, string]> = [
    ['overview', '漏洞與修補', `${existing}<h3>漏洞與原廠修補對照</h3><p class="table-note">保留各產品與版本分支的修補資訊。Safari 修補不直接視為 iOS 修補；沒有明確版本時顯示待確認。</p>${filter('remediation', FINDING_CHOICES)}<div id="security-remediation">${remediation}</div>`],
    ['incidents', '金融事件', `<h3>金融資安事件與裁罰時間軸</h3><p class="table-note">依主管機關公開公告排列；公告、事件發生及服務恢復是不同時間。商店下架原因未公布時，不能據此判定遭駭。</p>${filter('incidents', [['all', '全部'], ['incident', '事件公告'], ['regulatory', '裁罰']])}<div id="security-incidents">${financialTable(notices.filter(n => n.kind !== 'phishing'), false)}</div>`],
    ['phishing', '偽冒通報', `<h3>偽冒銀行網站與假 App 通報</h3><p class="table-note">只顯示官方通報的線索及來源狀態；可疑網址以 hxxp、[.] 呈現，不提供直接開啟。收錄範圍為 F-ISAC 最新公開清單，完整內容請見 ${externalLink(FISAC_URL, 'F-ISAC')}。</p><div id="security-phishing">${financialTable(notices.filter(n => n.kind === 'phishing'), true)}</div><h4>已收錄銀行的官方商店識別</h4>${table('官方商店連結對照', ['銀行／App', 'App Store ID／連結', 'Google Play 套件／連結'], data.twBanks.map(b => [esc(`${b.bank}／${b.app}`), b.ios ? `${esc(storeIdentity(b.ios.url))}<br>${externalLink(b.ios.url, '官方商店頁')}` : '未取得', b.android ? `${esc(storeIdentity(b.android.url))}<br>${externalLink(b.android.url, '官方商店頁')}` : '未取得']))}`],
    ['priority', '優先處理', `<h3>漏洞處理優先順序</h3><p class="table-note">本站先排已有利用紀錄的項目，再依嚴重度、EPSS 與公告時間排列；這是評估順序，不是銀行安全評分。EPSS 是未來 30 天漏洞遭利用的機率估計，不是你或某家銀行被駭的機率。缺評分不當作 0 分。</p>${filter('priority', FINDING_CHOICES)}<div id="security-priority">${priority}</div>`],
    ['sources', '來源狀態', `<h3>來源完整性與資料時效</h3><p class="table-note">分開標示成功、部分失敗與沿用資料。這裡的最後成功時間指完整來源；每筆 EPSS 評分另外保留資料日期。舊版快照未記錄子來源狀態時，不推定成功。已遭利用的歷史漏洞保留在修補對照，不因超過 180 天就視為已處理。</p>${sources}`],
  ];
  return `<security-center data-src="${SECURITY_DATA_FILE}?v=${securityData(data).version}"><div class="security-tabs" role="tablist" aria-label="資安檢視">${tabs.map(([id, name], i) => `<button type="button" role="tab" id="security-tab-${id}" aria-controls="security-panel-${id}" aria-selected="${i === 0}" data-security-tab="${id}">${name}</button>`).join('')}</div>
    <p data-security-feedback role="status"></p>
    ${tabs.map(([id, , body]) => `<div id="security-panel-${id}" role="tabpanel" aria-labelledby="security-tab-${id}" tabindex="0" data-security-panel="${id}">${body}</div>`).join('')}
  </security-center>`;
}
