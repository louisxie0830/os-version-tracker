// The browser's copy of the finding rows in src/render-security-center.ts (a classic script can't import a
// module). The page carries only the first rows of each finding table; the rest are built here from the
// page's finding data when a filter or "顯示全部" needs them. test/components.test.ts checks that these cells
// come out as the server's markup for the same findings.

interface SecurityRowFinding {
  id: string; cve?: string; product: string; component?: string; platform: string; affected?: string; fixed?: string;
  action?: string; severity?: string; cvss?: number; exploited: boolean; date: string; url: string;
  epss?: { score: number; percentile: number; date: string };
}

/** A cell's content: text, or an element with a class, a link target, attributes and children */
type SecurityRowNode = string | { tag: string; cls?: string; href?: string; attrs?: Record<string, string>; kids: SecurityRowNode[] };

const SecurityRows = (() => {
  // src/render-actions.ts isEnglish: an English title is marked lang="en" for screen readers set to Chinese
  const english = (text: string) => /[A-Za-z]{2,}/.test(text) && !/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/u.test(text);
  /** src/render-actions.ts externalLink: a safe URL becomes a link, anything else plain text */
  const link = (url: unknown, text: string): SecurityRowNode => {
    const href = safeLinkUrl(url);
    const attrs: Record<string, string> = english(text) ? { lang: 'en' } : {};
    return href ? { tag: 'a', href, attrs, kids: [text] } : { tag: 'span', attrs, kids: [text] };
  };
  const div = (text: string, cls?: string): SecurityRowNode => ({ tag: 'div', cls, kids: [text] });
  const urgent = (tag: string, text: string): SecurityRowNode => ({ tag, cls: 'status status-urgent', kids: [text] });

  const remediation = (f: SecurityRowFinding): SecurityRowNode[][] => [
    [link(f.url, f.id), div(f.product), div(`${f.component ?? f.platform} · ${f.date}`, 'tl-source')],
    [f.affected ?? '官方資料尚未取得或未明列，待確認'],
    [f.fixed ?? '尚未取得修補版本，請查看原廠公告', div(f.action ?? '暫時緩解措施尚未取得，請以原始公告為準', 'tl-source')],
    [f.exploited ? urgent('span', '已有利用紀錄／原廠警示') : '目前收錄資料未標示；不代表未遭利用'],
  ];
  const priority = (f: SecurityRowFinding, i: number): SecurityRowNode[][] => [
    [{ tag: 'span', cls: 'priority-rank', kids: [String(i + 1)] }, ...(f.exploited ? [urgent('span', '已遭利用')] : [])],
    [link(f.url, f.id), div(f.product)],
    [`${f.severity ?? '未提供分級'}${f.cvss !== undefined ? ` · ${f.cvss.toFixed(1)}/10` : ' · CVSS 未提供'}`],
    f.epss ? [`${(f.epss.score * 100).toFixed(2)}%`, div(`百分位 ${(f.epss.percentile * 100).toFixed(1)} · ${f.epss.date}`, 'tl-source')] : ['未取得評分'],
  ];
  /** The cells of finding `i` in the table `kind` (remediation or priority), or null for another table */
  const cells = (kind: string, f: SecurityRowFinding, i: number): SecurityRowNode[][] | null =>
    kind === 'remediation' ? remediation(f) : kind === 'priority' ? priority(f, i) : null;

  const node = (n: SecurityRowNode): Node => {
    if (typeof n === 'string') return document.createTextNode(n);
    const el = document.createElement(n.tag);
    if (n.cls) el.className = n.cls;
    for (const [k, v] of Object.entries(n.attrs ?? {})) el.setAttribute(k, v);
    if (n.href) {
      el.setAttribute('href', n.href);
      el.setAttribute('target', '_blank');
      el.setAttribute('rel', 'noopener noreferrer');
    }
    el.append(...n.kids.map(node));
    return el;
  };
  /** A finding's filter values, as the server gives its rows (findingFilter in render-security-center.ts) */
  const filter = (f: SecurityRowFinding): string => `${f.platform}${f.exploited ? '|exploited' : ''}`;
  /** One table row, with the roles and labels tableSemantics gives the server's rows */
  const row = (cellNodes: SecurityRowNode[][], labels: string[], values?: string): HTMLTableRowElement => {
    const tr = document.createElement('tr');
    if (values !== undefined) tr.dataset.filter = values;
    tr.setAttribute('role', 'row');
    cellNodes.forEach((kids, j) => {
      const td = document.createElement('td');
      td.setAttribute('role', 'cell');
      td.dataset.label = labels[j] ?? '';
      td.append(...kids.map(node));
      tr.append(td);
    });
    return tr;
  };
  return { cells, row, filter };
})();
