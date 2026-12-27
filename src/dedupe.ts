/**
 * The last step of every refresh: the data is published without repeats. Sources overlap (the same notice in
 * two feeds, the same CVE listed twice on one page) and a stale store page can bring back a change already
 * recorded, so every list is tidied here rather than trusted:
 * - in every list of objects, anywhere in the data, an object identical to an earlier one is dropped (lists of
 *   numbers or strings, like share percentages, are values that may repeat and are left alone)
 * - the lists with an identity of their own keep one entry per identity, the first (IDENTITIES)
 * Nothing is reordered and no field changes, so the published shape (api.json) stays the same.
 */

type Item = Record<string, unknown>;
const isItem = (value: unknown): value is Item => !!value && typeof value === 'object' && !Array.isArray(value);
const text = (value: unknown) => (typeof value === 'string' ? value : value === undefined ? '' : JSON.stringify(value));

/** One entry per identity, the first, in the order given */
export function uniqueBy<T>(items: readonly T[], identity: (item: T) => string): T[] {
  const seen = new Set<string>();
  return items.filter(item => { const id = identity(item); return !seen.has(id) && !!seen.add(id); });
}

/**
 * Lists named by their path in the data ("[]" for each list level above) and what makes an entry the same
 * entry. Two security findings are the same row only when CVE, product, fix, component and affected versions
 * all match: one CVE fixed in two components (Framework and Google Play system updates) is two rows
 */
export const IDENTITIES: Record<string, (item: Item) => string> = {
  tracked: i => text(i.id),
  recent: i => text(i.id),
  devNews: i => text(i.id),
  appleNews: i => text(i.url),
  androidNews: i => text(i.url),
  timeline: i => [i.title, i.date, i.url].map(text).join('|'),
  'security.apple[].findings': i => [i.id, i.product, i.fixed, i.component, i.affected].map(text).join('|'),
  'security.android[].findings': i => [i.id, i.product, i.fixed, i.component, i.affected].map(text).join('|'),
};

export interface Removed { list: string; count: number }

/** The data without repeats, and how many entries each list lost (none: the same objects back) */
export function dedupeData<T>(data: T): { data: T; removed: Removed[] } {
  const removed: Removed[] = [];
  const visit = (value: unknown, at: string): unknown => {
    if (Array.isArray(value)) {
      const items = value.map(v => visit(v, `${at}[]`));
      if (!items.every(isItem)) return items.some((v, i) => v !== value[i]) ? items : value;
      const identity = IDENTITIES[at];
      const kept = uniqueBy(uniqueBy(items, v => JSON.stringify(v)), v => (identity ? identity(v) : JSON.stringify(v)));
      if (kept.length < items.length) removed.push({ list: at || '(top)', count: items.length - kept.length });
      return kept.length < items.length || items.some((v, i) => v !== value[i]) ? kept : value;
    }
    if (!isItem(value)) return value;
    let changed = false;
    const out: Item = {};
    for (const [key, v] of Object.entries(value)) {
      out[key] = visit(v, at ? `${at}.${key}` : key);
      if (out[key] !== v) changed = true;
    }
    return changed ? out : value;
  };
  return { data: visit(data, '') as T, removed };
}

/** The duplicates left in the data (for the tests and checks): each list with how many entries repeat */
export function duplicatesIn(data: unknown): Removed[] {
  return dedupeData(data).removed;
}
