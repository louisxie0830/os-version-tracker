{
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
          this.dispatchEvent(new CustomEvent('security-data', { bubbles: true, detail: { ok: true } }));
          return true;
        }, () => {
          loading = undefined;
          if (!signal.aborted) say('無法載入完整漏洞資料：表格先顯示前 50 筆，請稍後再試。');
          return false;
        });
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
          const tr = SecurityRows.row(cells, labels, SecurityRows.filter(f));
          if (i >= SHOWN) { tr.hidden = true; tr.setAttribute('data-security-extra', ''); }
          rows.push(tr);
        });
        if (rows.length) body.replaceChildren(...rows);
        return target;
      };
      // A table's filter menu: a row passes when its filter values name the choice. On a capped table a choice
      // builds the whole table first, so it reaches every finding; "全部" puts the cap back
      for (const menu of this.querySelectorAll<HTMLSelectElement>('select[data-security-filter]')) menu.addEventListener('change', async () => {
        const kind = menu.dataset.securityFilter ?? '';
        const capped = !!this.querySelector(`[data-security-cap="${kind}"]`);
        if (menu.value !== 'all' && capped) await load();
        if (signal.aborted) return;
        // The choice now in the menu (it may have changed while the data loaded)
        const choice = menu.value;
        const target = choice !== 'all' ? complete(kind) : this.querySelector(`#security-${kind}`);
        for (const row of target?.querySelectorAll<HTMLTableRowElement>('tbody tr') ?? []) {
          row.hidden = choice !== 'all' ? !(row.dataset.filter ?? '').split('|').includes(choice) : row.hasAttribute('data-security-extra');
        }
      }, { signal });
      for (const button of this.querySelectorAll<HTMLButtonElement>('[data-security-show-all]')) button.addEventListener('click', async () => {
        if (!(await load()) || signal.aborted) return;
        const kind = button.dataset.securityShowAll ?? '';
        const target = complete(kind);
        // Every row now, but still only those the table's filter menu passes
        const choice = this.querySelector<HTMLSelectElement>(`select[data-security-filter="${kind}"]`)?.value ?? 'all';
        for (const row of target?.querySelectorAll<HTMLTableRowElement>('tbody tr[data-security-extra]') ?? []) {
          row.removeAttribute('data-security-extra');
          row.hidden = choice !== 'all' && !(row.dataset.filter ?? '').split('|').includes(choice);
        }
        button.closest('[data-security-cap]')?.remove();
      }, { signal });
      if (typeof IntersectionObserver === 'function') {
        const near = new IntersectionObserver(entries => { if (entries.some(e => e.isIntersecting)) { near.disconnect(); void load(); } }, { rootMargin: '800px 0px' });
        near.observe(this);
        signal.addEventListener('abort', () => near.disconnect());
      } else void load();
      return true;
    }
  }
  defineElement('security-center', SecurityCenter);
}
