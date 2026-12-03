import { pathToFileURL } from 'node:url';

const taipeiDate = now => new Date(now + 8 * 60 * 60 * 1000).toISOString().slice(0, 10);

/** Select by the batch's current Taiwan date; never by an article's publication date. */
export function readTodayNotifications(api, now = Date.now()) {
  const snapshot = api?.notifications;
  const date = taipeiDate(now);
  if (!snapshot || snapshot.cachedAt !== api.cachedAt || snapshot.timeZone !== 'Asia/Taipei' || snapshot.dateBasis !== 'firstSeen') throw new Error('Missing or inconsistent notification snapshot');
  if (snapshot.today?.date !== date) throw new Error(`Data has not refreshed for ${date}; snapshot date is ${snapshot.today?.date ?? 'unknown'}`);
  const { items, count } = snapshot.today;
  if (!Array.isArray(items) || count !== items.length || new Set(items.map(item => item.id)).size !== count) throw new Error('Invalid daily notification items or count');
  for (const item of items) {
    const at = Date.parse(item.firstSeen);
    if (!Number.isFinite(at) || taipeiDate(at) !== date) throw new Error('Notification does not belong to the batch date');
  }
  return { date, cachedAt: api.cachedAt, count, items };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const url = process.argv[2] || 'https://louisxie0830.github.io/os-version-tracker/api.json';
    const response = await fetch(url, { cache: 'no-store', signal: AbortSignal.timeout(30_000) });
    if (!response.ok) throw new Error(`API request failed: HTTP ${response.status}`);
    console.log(JSON.stringify(readTodayNotifications(await response.json()), null, 2));
  } catch (error) { console.error(error.message); process.exitCode = 1; }
}
