import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { readFileSync } from 'node:fs';
import { formatResults, missingRefs, PAGE_BUDGET, pageBudgetProblems, probePage } from '../src/check-page.ts';
import { renderHTML } from '../src/render.ts';
import type { AllVersions } from '../src/fetch-all.ts';

test('probePage drops the CSP (it forbids the inline probe) and runs the probe first in <head>', () => {
  const html = '<html><head><meta http-equiv="Content-Security-Policy" content="script-src \'self\'"><script src="theme.js"></script></head><body><p>x</p></body></html>';
  const out = probePage(html, 'PROBE()');
  assert.ok(!out.includes('Content-Security-Policy'));
  assert.match(out, /^<html><head><script>PROBE\(\)<\/script><script src="theme.js">/);
});

test('missingRefs: local files that are not in the site, ignoring query strings and the page itself', () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'check-page-'));
  mkdirSync(path.join(dir, 'api'));
  writeFileSync(path.join(dir, 'style.css'), '');
  writeFileSync(path.join(dir, 'api', 'now.json'), '{}');
  try {
    assert.deepEqual(missingRefs(dir, ['style.css?v=abc', 'api/now.json', './', 'app.js', 'icons/x.svg#a']), ['app.js', 'icons/x.svg#a']);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('formatResults: passes only when every run is clean', () => {
  const clean = { width: 390, theme: 'light', issues: {}, errors: [] };
  assert.equal(formatResults([clean]).ok, true);
  const bad = formatResults([clean, { width: 390, theme: 'dark', issues: { 'low text contrast': ['x 2.1:1'] }, errors: ['boom'] }]);
  assert.equal(bad.ok, false);
  assert.match(bad.text, /✖ 390px dark:\n  script errors:\n    boom\n  low text contrast:\n    x 2\.1:1/);
});

test('pageBudgetProblems: a page over its size or row budget is reported, one within both is not', () => {
  assert.deepEqual(pageBudgetProblems('<table><tr><td>x</td></tr></table>'), []);
  assert.deepEqual(pageBudgetProblems('x'.repeat(2_000_000)), ['HTML is 2.00 MB, over the 1.5 MB budget']);
  assert.deepEqual(pageBudgetProblems('<tr>'.repeat(1_501)), ['1501 table rows, over the 1500 budget']);
  assert.deepEqual(pageBudgetProblems('<track><tr>', { bytes: 100, rows: 0 }), ['1 table rows, over the 0 budget'], '<track> is not a row');
});

test('the home page stays within its budget however many security findings there are', () => {
  const data = JSON.parse(readFileSync(new URL('./fixtures/all-versions.json', import.meta.url), 'utf8')) as AllVersions;
  // Findings in the thousands come from the bulletins' CVEs; dated before the urgent list's 30 days, these
  // stand in for them (the urgent list itself is a month of a few tracked packages)
  const advisories = (n: number) => Array.from({ length: n }, (_, i) => ({
    id: `GHSA-load-${i}`, cve: `CVE-2026-${10000 + i}`, summary: `Advisory ${i} with a realistic length of description text`, severity: 'high',
    published: '2025-01-01', packages: [`package-${i}`], platform: '跨平台', url: `https://github.com/advisories/GHSA-load-${i}`,
    ranges: [{ package: `package-${i}`, vulnerable: '< 2.0.0', patched: '2.0.0' }],
  }));
  const page = (n: number) => renderHTML({ ...data, security: { apple: [], android: [], exploited: [], advisories: advisories(n) } as unknown as AllVersions['security'] });
  const few = page(60), many = page(3_000);
  assert.deepEqual(pageBudgetProblems(many), []);
  // The findings past the first rows are not in the page: 50 times the findings, (nearly) the same page
  assert.ok(Buffer.byteLength(many) - Buffer.byteLength(few) < 2_000, `${Buffer.byteLength(many) - Buffer.byteLength(few)} more bytes for 2,940 more findings`);
  assert.ok(PAGE_BUDGET.bytes > Buffer.byteLength(many) * 1.5, 'room to grow before the budget');
});
