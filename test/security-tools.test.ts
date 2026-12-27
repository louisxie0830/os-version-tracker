import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createContext, runInContext } from 'node:vm';
import { readPart } from '../src/asset-versions.ts';

const ctx = createContext({});
runInContext(readPart('security-tools.js').toString(), ctx);
const tools = runInContext('SecurityTools', ctx) as {
  workspace(raw: unknown): {cases: unknown[]; verifications: unknown[]; patches: unknown[]}; fresh(): unknown;
};
const plain = (raw: unknown) => JSON.parse(JSON.stringify(raw));

test('local workspace imports reject unsupported schema and cannot import a passed test without evidence', () => {
  assert.throws(()=>tools.workspace({}),/格式/);
  const raw={schema:1,cases:[{subject:'case',title:'Title',status:'verified',evidence:'report.pdf',note:'',at:'2026-11-22T00:00:00Z'}],verifications:[{target:'App v1',control:'MASVS-AUTH',test:'Test',result:'pass',testedAt:'2026-11-22',evidence:'',reviewer:'',note:'',at:'2026-11-22T00:00:00Z'}],patches:[]};
  const checked=tools.workspace(raw);assert.equal(checked.cases.length,1);assert.equal(checked.verifications.length,0);
  assert.deepEqual(plain(tools.fresh()),{schema:1,cases:[],verifications:[],patches:[]});
});
