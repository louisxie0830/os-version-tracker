import type { SourceKey } from './fetch-all.js';

/**
 * A part of a source that failed while the rest of it came through (one of several pages, an optional feed):
 * the source still counts as fetched, so this is how the refresh hears of the gap. It reports it like any other
 * data-quality gap and, for a list source, puts back that part's items from the last good result (`keep` picks
 * them out), so a deadline doesn't drop off the page because one page timed out.
 */
export interface PartFailure {
  source: SourceKey;
  /** What failed, as the report names it ("技術品質頁") */
  part: string;
  message: string;
  /** For a list source: which of the last good items came from this part */
  keep?: (item: never) => boolean;
}

const failures: PartFailure[] = [];

export function partFailed(source: SourceKey, part: string, err: unknown, keep?: PartFailure['keep']): void {
  const message = String((err as Error)?.message ?? err);
  console.warn(`[${source}] ${part} failed (${message}); the rest of the source without it`);
  failures.push({ source, part, message, ...(keep ? { keep } : {}) });
}

/** The failures noted since the last call (each refresh takes its own) */
export function takePartFailures(): PartFailure[] {
  return failures.splice(0);
}

/**
 * `current` with the failed parts' items from `previous` put back, those whose title isn't there already:
 * returns the list and how many came back
 */
export function restoreParts<T extends { title: string }>(current: T[], previous: T[] | undefined, keep: Array<(item: T) => boolean>): { items: T[]; restored: number } {
  if (!previous?.length || !keep.length) return { items: current, restored: 0 };
  const titles = new Set(current.map(d => d.title));
  const back = previous.filter(d => !titles.has(d.title) && keep.some(k => k(d)));
  return { items: back.length ? [...current, ...back] : current, restored: back.length };
}
