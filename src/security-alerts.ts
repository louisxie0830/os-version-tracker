import { github as githubApi } from './alerts.js';
import type { UrgentItem } from './security-urgent.js';

/**
 * Opens a GitHub issue for each new "需要立即處理" security item, so the people watching the repo get an email
 * (GitHub sends one for every new issue) within the hour, without waiting for the site's next refresh.
 * The issues themselves are the memory: each carries its items' keys in hidden comments, and an item whose key
 * is already in an issue (open or closed) is never sent again. Closing an issue marks it handled.
 *
 * One vulnerability is often reported by several sources (CISA KEV, Apple or Chrome, the Android bulletin, phone
 * makers): items about the same CVE go into one issue, and a source reporting a CVE that already has an issue is
 * added to it as a comment rather than opening another. Each issue lists its CVEs in hidden comments too.
 */

export const SECURITY_LABEL = 'security-alert';
/** Only items this recent are sent: older ones were on the page already, and a first run shouldn't flood */
export const SEND_WITHIN_DAYS = 7;
/** At most this many issues per run; the rest go out on the next run */
export const MAX_PER_RUN = 5;

const KEY_MARK = /<!-- security-key: (.+?) -->/g;
const CVE_MARK = /<!-- security-cve: (CVE-\d{4}-\d{4,}) -->/g;
const marks = (items: UrgentItem[]) => [
  ...items.map(i => `<!-- security-key: ${i.key} -->`),
  ...[...new Set(items.flatMap(i => i.cves ?? []))].map(c => `<!-- security-cve: ${c} -->`),
];
const DAY_MS = 24 * 60 * 60 * 1000;

type GithubCall = typeof githubApi;

const details = (item: UrgentItem) => [
  `**建議動作：**${item.action}`,
  '',
  `- 平台：${item.platform}`,
  `- 來源：${item.source}`,
  `- 日期：${item.date}`,
  `- 原始公告：${item.url}`,
];

/** One issue for one item, or for several items about the same CVEs (each source with its own action) */
export function issueBody(item: UrgentItem | UrgentItem[], siteUrl: string): string {
  const items = Array.isArray(item) ? item : [item];
  const cves = [...new Set(items.flatMap(i => i.cves ?? []))];
  return [
    ...(items.length > 1 ? [`${items.length} 個來源回報了相同的漏洞（${cves.join('、')}），合併在這個 issue：`, ''] : []),
    ...items.flatMap((i, n) => [...(items.length > 1 ? [`### ${n + 1}. ${i.source}：${i.title}`, ''] : []), ...details(i), '']),
    ...(siteUrl ? [`網站：${siteUrl}/#security`, ''] : []),
    '處理完成後請關閉這個 issue；同一個項目不會再開第二次，同一個漏洞的其他來源會加在這裡。',
    '',
    ...marks(items),
  ].join('\n');
}

/** A comment adding sources that report a CVE already in the issue */
export function commentBody(items: UrgentItem[]): string {
  const cves = [...new Set(items.flatMap(i => i.cves ?? []))];
  return [`其他來源也回報了這個漏洞（${cves.join('、')}）：`, '', ...items.flatMap(i => [`### ${i.source}：${i.title}`, '', ...details(i), ''])].join('\n').trimEnd();
}

/** Puts items that share a CVE together (directly or through another item), keeping the order they came in */
export function groupByCve(items: UrgentItem[]): UrgentItem[][] {
  const groups: Array<{ items: UrgentItem[]; cves: Set<string> }> = [];
  for (const item of items) {
    const cves = item.cves ?? [];
    const joined = groups.filter(g => cves.some(c => g.cves.has(c)));
    const into = joined[0] ?? { items: [], cves: new Set<string>() };
    if (!joined.length) groups.push(into);
    for (const other of joined.slice(1)) {
      into.items.push(...other.items);
      for (const c of other.cves) into.cves.add(c);
      groups.splice(groups.indexOf(other), 1);
    }
    into.items.push(item);
    for (const c of cves) into.cves.add(c);
  }
  return groups.map(g => g.items);
}

/** The fix to act on before the warning that it is exploited: an update, then an advisory, KEV, a notice */
const RANK = ['apple:', 'chrome:', 'android:', 'vendor:', 'ghsa:', 'kev:', 'notice:'];
const rank = (i: UrgentItem) => { const at = RANK.findIndex(p => i.key.startsWith(p)); return at < 0 ? RANK.length : at; };

export interface SentIssues {
  keys: Set<string>;
  /** CVE → the issue about it (its number and current body) */
  byCve: Map<string, { number: number; body: string }>;
}

/** What was sent: every issue with the label, open or closed (up to 500, newest first), its keys and CVEs */
export async function sentIssues(repo: string, token: string, gh: GithubCall = githubApi): Promise<SentIssues> {
  const keys = new Set<string>();
  const byCve = new Map<string, { number: number; body: string }>();
  for (let page = 1; page <= 5; page++) {
    const res = await gh(`/repos/${repo}/issues?labels=${SECURITY_LABEL}&state=all&per_page=100&page=${page}`, token);
    // Without the list there is no telling what was sent: sending anyway could repeat every item
    if (!res.ok || !Array.isArray(res.data)) throw new Error(`GitHub issues list failed: HTTP ${res.status}`);
    for (const issue of res.data as Array<{ number?: number; body?: string | null }>) {
      const body = issue.body ?? '';
      for (const m of body.matchAll(KEY_MARK)) keys.add(m[1]);
      // Newest first: a CVE in more than one issue (from before they were merged) goes to the newest
      if (typeof issue.number === 'number') for (const m of body.matchAll(CVE_MARK)) if (!byCve.has(m[1])) byCve.set(m[1], { number: issue.number, body });
    }
    if (res.data.length < 100) break;
  }
  return { keys, byCve };
}

/** Keys already sent (sentIssues without the CVEs) */
export async function sentKeys(repo: string, token: string, gh: GithubCall = githubApi): Promise<Set<string>> {
  return (await sentIssues(repo, token, gh)).keys;
}

/** The items to send this run: new, recent, at most MAX_PER_RUN, oldest first (so the inbox reads in order) */
export function toSend(items: UrgentItem[], sent: Set<string>, now = new Date()): UrgentItem[] {
  const since = new Date(now.getTime() - SEND_WITHIN_DAYS * DAY_MS).toISOString().slice(0, 10);
  return items.filter(i => !sent.has(i.key) && i.date >= since)
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(0, MAX_PER_RUN);
}

/**
 * Opens the issues, items about the same CVE in one, and adds a comment to the issue already about a CVE instead
 * of opening another; returns the keys it sent. One failed issue doesn't stop the others
 */
export async function sendSecurityIssues(items: UrgentItem[], config: { repo: string; token: string }, siteUrl: string, now = new Date(), gh: GithubCall = githubApi): Promise<string[]> {
  const { keys, byCve } = await sentIssues(config.repo, config.token, gh);
  const sent: string[] = [];
  for (const group of groupByCve(toSend(items, keys, now))) {
    const ordered = [...group].sort((a, b) => rank(a) - rank(b) || a.date.localeCompare(b.date));
    const names = ordered.map(i => i.key).join(', ');
    const existing = ordered.flatMap(i => i.cves ?? []).map(c => byCve.get(c)).find(Boolean);
    if (existing) {
      const comment = await gh(`/repos/${config.repo}/issues/${existing.number}/comments`, config.token, { method: 'POST', body: { body: commentBody(ordered) } });
      if (!comment.ok) { console.error(`[security-watch] comment on #${existing.number} for ${names} failed: HTTP ${comment.status}`); continue; }
      // The new keys and CVEs go into the issue body, where the next run reads what was sent
      existing.body = `${existing.body.trimEnd()}\n${marks(ordered).join('\n')}`;
      const update = await gh(`/repos/${config.repo}/issues/${existing.number}`, config.token, { method: 'PATCH', body: { body: existing.body } });
      if (!update.ok) console.error(`[security-watch] recording ${names} in #${existing.number} failed: HTTP ${update.status}`);
      sent.push(...ordered.map(i => i.key));
      for (const c of ordered.flatMap(i => i.cves ?? [])) if (!byCve.has(c)) byCve.set(c, existing);
      continue;
    }
    const [lead] = ordered;
    const title = `[資安] ${lead.title}${ordered.length > 1 ? `（${ordered.length} 個來源）` : ''}`;
    const body = issueBody(ordered.length > 1 ? ordered : lead, siteUrl);
    const res = await gh(`/repos/${config.repo}/issues`, config.token, {
      method: 'POST',
      body: { title: title.length > 200 ? `${title.slice(0, 199)}…` : title, body, labels: [SECURITY_LABEL] },
    });
    if (!res.ok) { console.error(`[security-watch] issue for ${names} failed: HTTP ${res.status}`); continue; }
    sent.push(...ordered.map(i => i.key));
    const number = (res.data as { number?: number } | null)?.number;
    if (typeof number === 'number') for (const c of ordered.flatMap(i => i.cves ?? [])) byCve.set(c, { number, body });
  }
  return sent;
}
