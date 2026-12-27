// The security center's personal workspace, as stored in this browser: checked on every read so a damaged entry never breaks the page.
interface SecurityCaseRecord { subject: string; title: string; status: string; evidence: string; note: string; at: string; bank?: string; service?: string; occurredAt?: string; recoveredAt?: string }
interface SecurityVerification { target: string; control: string; test: string; result: string; testedAt: string; evidence: string; reviewer: string; note: string; at: string }
interface SecurityPatchRecord { system: string; published: string; mainline: string; kernel: string; at: string }
interface SecurityWorkspace { schema: 1; cases: SecurityCaseRecord[]; verifications: SecurityVerification[]; patches: SecurityPatchRecord[] }

const SecurityTools = (() => {
  const record = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object' && !Array.isArray(value);
  const text = (value: unknown, limit = 1000): string => typeof value === 'string' ? value.trim().slice(0, limit) : '';
  const fresh = (): SecurityWorkspace => ({ schema: 1, cases: [], verifications: [], patches: [] });
  function workspace(raw: unknown): SecurityWorkspace {
    if (!record(raw) || raw.schema !== 1 || !Array.isArray(raw.cases) || !Array.isArray(raw.verifications) || !Array.isArray(raw.patches)) throw new Error('個人紀錄格式不正確。');
    const fields = (row: unknown, keys: string[]): Record<string, string> | null => record(row) && keys.every(k => typeof row[k] === 'string') ? Object.fromEntries(keys.map(k => [k, text(row[k])])) : null;
    const out = fresh();
    for (const value of raw.cases.slice(-500)) {
      const v = fields(value, ['subject', 'title', 'status', 'evidence', 'note', 'at']);
      if (v && ['pending', 'working', 'mitigated', 'fixed', 'verified', 'not-applicable'].includes(v.status) && v.subject && v.evidence && !Number.isNaN(Date.parse(v.at))) {
        const extra = record(value) ? Object.fromEntries(['bank', 'service', 'occurredAt', 'recoveredAt'].map(key => [key, text(value[key], 300)])) : {};
        out.cases.push({ ...v, ...extra } as unknown as SecurityCaseRecord);
      }
    }
    for (const value of raw.verifications.slice(-500)) {
      const v = fields(value, ['target', 'control', 'test', 'result', 'testedAt', 'evidence', 'reviewer', 'note', 'at']);
      if (v && /^MASVS-(STORAGE|CRYPTO|AUTH|NETWORK|PLATFORM|CODE|RESILIENCE|PRIVACY)$/.test(v.control)
        && ['pending', 'pass', 'fail', 'not-applicable'].includes(v.result) && v.target && v.test && /^\d{4}-\d{2}-\d{2}$/.test(v.testedAt)
        && (v.result !== 'pass' || !!v.evidence) && (v.result !== 'not-applicable' || !!v.note)) out.verifications.push(v as unknown as SecurityVerification);
    }
    for (const value of raw.patches.slice(-100)) {
      const v = fields(value, ['system', 'published', 'mainline', 'kernel', 'at']);
      if (v && /^\d{4}-\d{2}-\d{2}$/.test(v.system) && /^\d{4}-\d{2}-\d{2}$/.test(v.published)) out.patches.push(v as unknown as SecurityPatchRecord);
    }
    return out;
  }
  return { workspace, fresh };
})();
