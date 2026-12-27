import { calendarDate } from '../taipei-date.js';
import { cleanText } from './html-table.js';

// These official indexes list fewer items than the feeds. Their dates can use Taiwan's ROC calendar.
export const REGULATOR_INDEXES: Record<string, string> = {
  fsc: 'https://www.ey.gov.tw/Page/B31C61707D4FEEEF?Cate=金融監督管理委員會&ED=&PS=15&SD=&T=&page=1',
  'banking-news': 'https://www.banking.gov.tw/ch/home.jsp?id=540&parentpath=0,524,539',
  'banking-penalty': 'https://www.banking.gov.tw/ch/home.jsp?id=550&parentpath=0,524,547',
};

function published(text: string): string | null {
  const match = text.match(/(?:^|[^0-9])(1\d{2}|20\d\d)[-/.年](\d{1,2})[-/.月](\d{1,2})(?:日)?(?!\d)/);
  if (!match) return null;
  const [, year, month, day] = match;
  return calendarDate(`${Number(year) + (year.length === 3 ? 1911 : 0)}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`);
}

/** Only article links from the expected agency and channel. Never use a page's update date as a publication date. */
export function regulatorItems(id: string, html: string) {
  const fsc = id === 'fsc';
  const origin = fsc ? 'https://www.fsc.gov.tw' : 'https://www.banking.gov.tw';
  const section = fsc ? '96' : id === 'banking-news' ? '540' : '550';
  const table = id === 'banking-penalty' ? 'penalty' : 'news';
  const items = [];
  const entries = fsc ? [html] : Array.from(html.matchAll(/<(tr|li)\b[^>]*>([\s\S]*?)<\/\1>/gi), m => m[2]);
  for (const row of entries) {
    for (const [, raw, body] of row.matchAll(/<a\b[^>]*?\shref\s*=\s*["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi)) {
      const href = raw.replace(/&(?:amp|#38);/gi, '&');
      if (fsc && !/^https:\/\//i.test(href)) continue;
      let url: URL;
      try { url = new URL(href, origin + '/ch/'); } catch { continue; }
      const p = url.searchParams;
      if (url.origin !== origin || url.username || url.password || url.pathname !== '/ch/home.jsp'
        || p.get('id') !== section || !/^\d{8,}$/.test(p.get('dataserno') ?? '')
        || (p.get('dtable') ?? table).toLowerCase() !== table) continue;
      const text = cleanText(body);
      const title = fsc ? text.replace(/\s*金融監督管理委員會\s*\d{3,4}[-/.]\d{1,2}[-/.]\d{1,2}\s*$/, '') : text;
      const date = published(fsc ? text.slice(title.length) : cleanText(row.replace(body, '')));
      if (date && title) items.push({ title, link: url.href, pubDate: date });
    }
  }
  if (!items.length) throw new Error('No dated notices in the official index');
  return items;
}

type Listing = ReturnType<typeof regulatorItems>;

/** The Executive Yuan republishes FSC announcements. It is not the Bureau's complete case register. */
export async function executiveNotices(read: (url: string) => Promise<string>) {
  const base = REGULATOR_INDEXES.fsc;
  const first = await read(base);
  const rows = regulatorItems('fsc', first);
  const pages = Math.min(3, Number(cleanText(first).match(/共\s*(\d+)\s*頁/)?.[1] ?? 1));
  for (let i = 2; i <= pages; i++) {
    try {
      const html = await read(base.replace(/page=1$/, 'page=' + i));
      rows.push(...regulatorItems('fsc', html));
    } catch (error) {
      console.warn(`[dev news] Executive Yuan page ${i} unavailable: ${(error as Error).message}`);
    }
  }
  return [...new Map(rows.map(r => [r.link, r])).values()];
}

export function bankingNotices(rows: Listing, penalties: boolean): Listing {
  return rows.filter(({ title }) => {
    const bank = /銀行|信用合作社|電子支付|金融卡|信用卡|網銀|行動支付|存款帳戶|帳戶安全|盜轉/.test(title);
    const decision = /行政處分|裁罰|核處|罰鍰|處以罰款|予以糾正/.test(title);
    return bank && penalties === decision;
  });
}
