import { pathToFileURL } from 'node:url';

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const hourIn = zone => new Intl.DateTimeFormat('en-GB', { timeZone: zone, hour: '2-digit', hourCycle: 'h23' });
const taipei = hourIn('Asia/Taipei');
const pacific = hourIn('America/Los_Angeles');

/** Latest scheduled refresh after its 45-minute grace period, including Pacific daylight saving time. */
export function latestDueWindow(now) {
  const cutoff = now - 45 * MINUTE;
  for (let hours = 0; hours < 48; hours++) {
    const at = Math.floor(cutoff / HOUR) * HOUR + 43 * MINUTE - hours * HOUR;
    if (at > cutoff) continue;
    if (['05', '17'].includes(taipei.format(at)) || pacific.format(at) === '10') return at;
  }
  throw new Error('No refresh window found');
}

/** A successful workflow alone does not prove the published JSON is fresh. */
export function needsRecovery({ now, builtAt, runs, branch = 'master' }) {
  const since = latestDueWindow(now);
  const published = Date.parse(builtAt ?? '');
  if (published >= since && published <= now + 5 * MINUTE) return false;
  return !runs.some(run => run.head_branch === branch && Date.parse(run.created_at) >= since && (
    (run.status !== 'completed' && now - Date.parse(run.created_at) < 20 * MINUTE)
    || (run.conclusion === 'success' && now - Date.parse(run.updated_at) < 5 * MINUTE)
  ));
}

export async function runWatchdog({ repo, token, siteUrl, now = Date.now(), fetchImpl = fetch, log = console.log }) {
  if (!/^[\w.-]+\/[\w.-]+$/.test(repo ?? '') || !token) throw new Error('GITHUB_REPOSITORY and GH_TOKEN are required');
  const branch = 'master';
  const base = (siteUrl || `https://${repo.split('/')[0]}.github.io/${repo.split('/')[1]}`).replace(/\/$/, '');
  let builtAt;
  try {
    const health = await fetchImpl(`${base}/health.json`, { cache: 'no-store', signal: AbortSignal.timeout(30_000) });
    if (!health.ok) throw new Error('Health request failed');
    const data = await health.json();
    if (data.status === 'ok') builtAt = data.builtAt;
  } catch { log('Published freshness could not be read; checking workflow history.'); }
  const headers = { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' };
  const endpoint = `https://api.github.com/repos/${repo}/actions/workflows/pages.yml`;
  let runs = [];
  if (needsRecovery({ now, builtAt, runs, branch })) {
    const response = await fetchImpl(`${endpoint}/runs?branch=${branch}&per_page=30`, { headers, signal: AbortSignal.timeout(30_000) });
    if (!response.ok) throw new Error(`Cannot check workflow history: HTTP ${response.status}`);
    runs = (await response.json()).workflow_runs;
    if (!Array.isArray(runs)) throw new Error('Invalid workflow history');
  }
  if (!needsRecovery({ now, builtAt, runs, branch })) {
    log('Published data is fresh or a recent deployment is in progress.');
    return false;
  }
  log(`Missing fresh publication since ${new Date(latestDueWindow(now)).toISOString()}; requesting recovery.`);
  const response = await fetchImpl(`${endpoint}/dispatches`, {
    method: 'POST', headers: { ...headers, 'Content-Type': 'application/json' },
    body: JSON.stringify({ ref: branch }), signal: AbortSignal.timeout(30_000),
  });
  if (!response.ok) throw new Error(`Recovery dispatch failed: HTTP ${response.status}`);
  return true;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  runWatchdog({ repo: process.env.GITHUB_REPOSITORY, token: process.env.GH_TOKEN, siteUrl: process.env.SITE_URL })
    .catch(error => { console.error(error.message); process.exitCode = 1; });
}
