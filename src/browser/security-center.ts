{
  const KEY = 'osvt-security-workspace-v1';
  const CASE_STATUS: Record<string, string> = { pending: '待確認', working: '處理中', mitigated: '已採取措施', fixed: '已修補／服務恢復', verified: '已驗證', 'not-applicable': '不適用' };
  class SecurityCenter extends LightElement {
    protected setup(signal: AbortSignal): boolean {
      const source = this.getAttribute('data-src');
      if (!source) return false;
      const feedback = this.querySelector<HTMLElement>('[data-security-feedback]');
      const say = (message: string) => { if (feedback) feedback.textContent = message; };
      // Every finding is in its own file (over a thousand findings), not in the page: fetched once
      // the security center is near the screen or first needed. A failed fetch is tried again on the next need
      let findings: SecurityRowFinding[] = [];
      let loading: Promise<boolean> | undefined;
      const load = (): Promise<boolean> => loading ??= fetch(source)
        .then(response => { if (!response.ok) throw new Error(`HTTP ${response.status}`); return response.json() as Promise<{ findings?: SecurityRowFinding[] }>; })
        .then(value => {
          if (signal.aborted) return false;
          findings = Array.isArray(value.findings) ? value.findings : [];
          fillChoices();
          this.dispatchEvent(new CustomEvent('security-data', { bubbles: true, detail: { ok: true } }));
          return true;
        }, () => {
          loading = undefined;
          if (!signal.aborted) say('無法載入完整漏洞資料：表格先顯示前 50 筆，套件比對暫時無法使用，請稍後再試。');
          return false;
        });
      let state = SecurityTools.fresh();
      try { const saved = localStorage.getItem(KEY); if (saved) state = SecurityTools.workspace(JSON.parse(saved)); }
      catch { say('無法讀取已存紀錄；新的紀錄仍可在本次頁面使用。'); }
      const write = () => {
        try { localStorage.setItem(KEY, JSON.stringify(state)); say('已儲存在此瀏覽器。'); }
        catch { say('瀏覽器無法儲存，這次的紀錄在離開頁面後不會保留。'); }
        redraw();
      };
      const makeTable = (target: Element | null, labels: string[], rows: string[][]) => {
        if (!target) return;
        target.replaceChildren();
        if (!rows.length) { const p = document.createElement('p'); p.textContent = '尚未有紀錄。'; target.append(p); return; }
        const wrap = document.createElement('div'); wrap.className = 'table-wrap';
        const table = document.createElement('table'); table.className = 'compat-table stack-on-mobile security-table';
        const head = document.createElement('thead'), header = document.createElement('tr');
        for (const label of labels) { const th = document.createElement('th'); th.scope = 'col'; th.textContent = label; header.append(th); }
        head.append(header); table.append(head);
        const body = document.createElement('tbody');
        for (const values of rows) { const tr = document.createElement('tr'); values.forEach((value, i) => { const td = document.createElement('td'); td.dataset.label = labels[i]; td.textContent = value; tr.append(td); }); body.append(tr); }
        table.append(body); wrap.append(table); target.append(wrap);
      };
      const redraw = () => {
        const last = new Map(state.cases.map(c => [c.subject, c]));
        for (const span of this.querySelectorAll<HTMLElement>('[data-security-state]')) {
          const item = last.get(span.dataset.securityState ?? '');
          span.textContent = item ? `${CASE_STATUS[item.status]}（個人紀錄） · ${item.at.slice(0, 10)}` : '待確認適用性';
        }
        for (const target of this.querySelectorAll('[data-security-case-list]')) makeTable(target, ['個人追蹤／銀行／服務', '處理狀態', '發生／恢復（台灣時間）', '證據／處置說明', '記錄時間（UTC）'], [...state.cases].reverse().map(c => [
          [c.title || c.subject, c.bank, c.service].filter(Boolean).join(' · '), CASE_STATUS[c.status], `發生 ${c.occurredAt || '待確認'}／恢復 ${c.recoveredAt || '待確認'}`, `${c.evidence} ${c.note}`, c.at]));
      };
      const tabs = [...this.querySelectorAll<HTMLButtonElement>('[data-security-tab]')];
      const panels = [...this.querySelectorAll<HTMLElement>('[data-security-panel]')];
      const choose = (id: string, focus = false) => {
        const selected = tabs.find(t => t.dataset.securityTab === id) ?? tabs[0];
        if (!selected) return;
        for (const tab of tabs) { const yes = tab === selected; tab.setAttribute('aria-selected', String(yes)); tab.tabIndex = yes ? 0 : -1; }
        for (const panel of panels) panel.hidden = panel.dataset.securityPanel !== selected.dataset.securityTab;
        keepInAddress('security-view', selected.dataset.securityTab ?? null);
        if (focus) selected.focus();
      };
      for (const tab of tabs) {
        tab.addEventListener('click', () => choose(tab.dataset.securityTab ?? ''), { signal });
        tab.addEventListener('keydown', event => {
          const at = tabs.indexOf(tab);
          const next = event.key === 'ArrowRight' ? (at + 1) % tabs.length : event.key === 'ArrowLeft' ? (at + tabs.length - 1) % tabs.length : event.key === 'Home' ? 0 : event.key === 'End' ? tabs.length - 1 : -1;
          if (next >= 0) { event.preventDefault(); choose(tabs[next].dataset.securityTab ?? '', true); }
        }, { signal });
      }
      choose(readFromAddress('security-view') ?? 'overview');
      // The page carries a finding table's first rows only: the first filter text or "顯示全部" builds the whole
      // table from the finding data. Rows past the cap stay hidden (data-security-extra) until "顯示全部"
      const SHOWN = 50;
      const built = new Set<string>();
      const complete = (kind: string): HTMLElement | null => {
        const target = this.querySelector<HTMLElement>(`#security-${kind}`);
        const body = target?.querySelector('tbody');
        if (!target || !body || built.has(kind)) return target;
        built.add(kind);
        if (!this.querySelector(`[data-security-cap="${kind}"]`)) return target;
        const labels = [...target.querySelectorAll('thead th')].map(th => th.textContent ?? '');
        const rows: HTMLTableRowElement[] = [];
        findings.forEach((f, i) => {
          const cells = SecurityRows.cells(kind, f, i);
          if (!cells) return;
          const tr = SecurityRows.row(cells, labels);
          if (i >= SHOWN) { tr.hidden = true; tr.setAttribute('data-security-extra', ''); }
          rows.push(tr);
        });
        if (rows.length) { body.replaceChildren(...rows); redraw(); }
        return target;
      };
      for (const input of this.querySelectorAll<HTMLInputElement>('[data-security-filter]')) input.addEventListener('input', async () => {
        if (input.value.trim()) await load();
        if (signal.aborted) return;
        // The text now in the box (typing goes on while the data loads)
        const query = input.value.trim().toLowerCase();
        const target = query ? complete(input.dataset.securityFilter ?? '') : this.querySelector(`#security-${input.dataset.securityFilter}`);
        for (const row of target?.querySelectorAll<HTMLTableRowElement>('tbody tr') ?? []) {
          row.hidden = query ? !(row.textContent ?? '').toLowerCase().includes(query) : row.hasAttribute('data-security-extra');
        }
      }, { signal });
      for (const button of this.querySelectorAll<HTMLButtonElement>('[data-security-show-all]')) button.addEventListener('click', async () => {
        if (!(await load()) || signal.aborted) return;
        const target = complete(button.dataset.securityShowAll ?? '');
        for (const row of target?.querySelectorAll<HTMLTableRowElement>('tbody tr[data-security-extra]') ?? []) {
          row.removeAttribute('data-security-extra');
          row.hidden = false;
        }
        button.closest('[data-security-cap]')?.remove();
      }, { signal });
      // The finding choices of the tracking form come from the finding data (over a thousand of them)
      const choices = [...this.querySelectorAll<HTMLSelectElement>('select[data-security-finding-options]')];
      function fillChoices() {
        for (const select of choices) {
          if (select.hasAttribute('data-security-filled')) continue;
          select.setAttribute('data-security-filled', '');
          select.append(...findings.map(f => Object.assign(document.createElement('option'), { value: f.key, textContent: `${f.id} · ${f.product}` })));
        }
      }
      for (const select of choices) for (const type of ['focus', 'pointerdown']) select.addEventListener(type, () => void load(), { signal });
      if (typeof IntersectionObserver === 'function') {
        const near = new IntersectionObserver(entries => { if (entries.some(e => e.isIntersecting)) { near.disconnect(); void load(); } }, { rootMargin: '800px 0px' });
        near.observe(this);
        signal.addEventListener('abort', () => near.disconnect());
      } else void load();
      const values = (form: HTMLFormElement): Record<string, string> => Object.fromEntries([...new FormData(form)].map(([key, value]) => [key, String(value).trim().slice(0, 1000)]));
      for (const form of this.querySelectorAll<HTMLFormElement>('[data-security-case-form]')) form.addEventListener('submit', event => {
        event.preventDefault();
        const v = values(form), at = new Date().toISOString();
        const title = v.subject === 'manual' ? v.title : (form.elements.namedItem('subject') as HTMLSelectElement).selectedOptions[0]?.textContent ?? '';
        if (!title || !v.evidence || !(v.status in CASE_STATUS)) { say('請填寫標題、處理狀態與證據。'); return; }
        state.cases.push({ subject: v.subject === 'manual' ? `manual:${title}` : v.subject, title, status: v.status, evidence: v.evidence, note: v.note, at,
          bank: v.bank, service: v.service, occurredAt: v.occurredAt, recoveredAt: v.recoveredAt });
        state.cases = state.cases.slice(-500); write();
      }, { signal });
      redraw();
      return true;
    }
  }
  defineElement('security-center', SecurityCenter);
}
