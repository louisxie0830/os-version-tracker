import { REPO_BLOB } from './source-registry.js';
import type { AllVersions } from './fetch-all.js';
import { displayDate, esc, externalLink } from './render-actions.js';
import { platformClass, platformTokens, renderChoiceChips, renderSources } from './render-common.js';

/** Reference sections: developer news, privacy rules and the legal notice. */


/** Key points on the page; the full terms live in DISCLAIMER.md / DISCLAIMER.en.md in the repository */
export function renderLegalSection(): string {
  return `<section class="panel" id="legal">
    <h2>免責聲明 · Disclaimer</h2>
    <ul class="legal-points">
      <li><strong>非官方網站：</strong>與 Apple、Google 及本網站提及的公司、銀行均無隸屬、合作或背書關係；商標屬於各自的權利人。</li>
      <li><strong>僅供參考：</strong>資料由程式自動抓取，可能延遲、不完整或錯誤，不構成法律、法規遵循或任何專業建議。在法律允許的範圍內，作者對因使用本網站所生的損害不負責任。</li>
      <li><strong>隱私：</strong>不使用 Cookie 或追蹤工具，也不蒐集訪客的個人資料；本站會為標示來源而處理公開社群內容（Stack Overflow、GitHub）的作者名稱，詳見<a href="legal/#7-隱私">隱私說明</a>。</li>
      <li>本專案以生成式 AI 工具輔助開發。</li>
    </ul>
    <p class="legal-lead" lang="en">Unofficial site, not affiliated with Apple, Google or any company or bank mentioned. Data is collected automatically and provided for reference only, without warranty. No cookies or tracking, and no personal data about visitors; the names of authors of public community content (Stack Overflow, GitHub) are shown to credit them, see the <a href="legal/en/#7-privacy">privacy section</a>. Built with the help of generative AI tools.</p>
    <p class="legal-links">使用前請閱讀完整條款：<a href="legal/">中文版</a> · <a href="legal/en/" lang="en">English version</a> · <a href="legal/sources/">資料來源合規清冊</a> · ${externalLink(`${REPO_BLOB}/SECURITY.md`, '私密回報（權利主張、個資請求、資安漏洞）')}</p>
  </section>`;
}

const NEWS_CATEGORY: Record<string, string> = { announcement: '公告', release: '版本發布', blog: '部落格', security: '資安' };

const NEWS_SHOWN = 25;

export function renderNewsSection(data: AllVersions): string {
  // Security posts and notices live in the security section (all security information in one place), when it
  // is on the page (renderSecuritySection needs data.security); without it they stay here
  const all = data.devNews ?? [];
  const items = data.security ? all.filter(n => n.category !== 'security') : all;
  if (!items.length) return '';
  const sources = [...new Set(items.map(i => i.source))];
  const securityLink = data.security && items.length < all.length ? '資安公告與文章集中在<a href="#security">資安</a>區塊。' : '';
  // Rows past the first NEWS_SHOWN wait behind "show more"; data-news holds the values that let a row through
  // the news filter (its platform, "security" for security news when they are shown here, and "important")
  const capped = items.length > NEWS_SHOWN;
  const rows = items.map((n, i) => `<li class="news-item${i >= NEWS_SHOWN ? ' list-extra' : ''}" data-news="${esc(platformTokens(n.platform))}${n.category === 'security' ? '|security' : ''}${n.important ? '|important' : ''}" data-key="news:${esc(n.url)}">
      <span class="news-date">${esc(displayDate(n.date))}</span>
      <span class="tl-platform ${platformClass(n.platform)}">${esc(n.platform)}</span>
      <span class="news-cat">${NEWS_CATEGORY[n.category] ?? ''}</span>
      ${n.important ? '<span class="status status-urgent news-flag">重要</span>' : ''}
      ${externalLink(n.url, esc(n.title), 'news-title')}
      <span class="news-source">${esc(n.source)}</span>
    </li>`).join('');
  return `<section class="panel" id="news">
    <h2>開發者新聞</h2>
    <p class="table-note">彙整 ${sources.length} 個來源近 60 天的公告、版本發布與部落格（每個來源最多 12 則，發文較多的來源因此涵蓋較短的期間），標題維持原文。「重要」為規定、期限、棄用、重大版本或服務異常等需要留意的項目。${securityLink}</p>
    <news-list filters="news">
      ${renderChoiceChips('news', '篩選新聞', [['all', '全部'], ['iOS', 'iOS'], ['Android', 'Android'], ['跨平台', '跨平台'], ...(items.some(n => n.category === 'security') ? [['security', '資安'] as [string, string]] : []), ['important', '只看重要']], { className: 'news-filters' })}
      <div class="case mt-12">
        <ul class="news news-feed${capped ? ' is-collapsed' : ''}"${capped ? ' data-capped' : ''} id="news-list" data-news-items data-search-rows>${rows}</ul>
        ${capped ? `<button type="button" class="news-show-more" id="news-show-more" data-show-more>顯示更多（共 ${items.length} 則）</button>` : ''}
        <div class="news-empty" data-news-empty hidden>沒有符合的新聞</div>
        <p class="sr-only" role="status" data-filter-status></p>
      </div>
    </news-list>
    ${renderSources(data, ['devNews'])}
  </section>`;
}

export function renderPrivacySection(data: AllVersions): string {
  const p = data.privacy;
  if (!p) return '';
  // One row per category: what it is and the key to declare on the left; its APIs, then the reasons one may
  // declare, each code with Apple's own words (on a phone a hover title is never seen)
  const apis = p.appleRequiredReasonApis.map(c => `<div class="privacy-row">
      <div class="privacy-what">
        ${externalLink(c.url, esc(c.category), 'privacy-name')}
        <code class="privacy-key">${esc(c.key)}</code>
      </div>
      <div class="privacy-detail">
        <div class="privacy-label">API（${c.apis.length} 個）</div>
        <div class="privacy-apis">${c.apis.map(api => `<code>${esc(api)}</code>`).join('')}</div>
        <details class="privacy-reasons"><summary>可宣告的原因代碼：${c.reasons.map(r => esc(r.code)).join('、')}</summary>
          <dl>${c.reasons.map(r => `<dt><code>${esc(r.code)}</code></dt><dd lang="en">${esc(r.description)}</dd>`).join('')}</dl>
        </details>
      </div>
    </div>`).join('');
  const links = (platform: 'ios' | 'android') => p.links.filter(l => l.platform === platform).map(l =>
    `<li>${externalLink(l.url, `${esc(l.title)}`)}<span>${esc(l.note)}</span></li>`).join('');
  return `<section class="panel" id="privacy">
    <h2>隱私規範</h2>
    <div class="subhead">iOS：Required Reason API（使用這些 API 須在 PrivacyInfo.xcprivacy 宣告原因）</div>
    <div class="privacy-list" data-search-rows>${apis}</div>
    <div class="subhead">iOS：須附隱私清單與簽章的常用第三方 SDK（${p.appleSdksRequiringManifest.length} 個）</div>
    <details class="sdk-list"><summary>展開清單：專案用到其中任何一個，請確認版本已內含 PrivacyInfo.xcprivacy 並已簽章</summary>
      <div class="sdk-chips">${p.appleSdksRequiringManifest.map(n => `<span>${esc(n)}</span>`).join('')}</div>
    </details>
    <div class="privacy-links">
      <div><div class="subhead">Apple 官方文件</div><ul>${links('ios')}</ul></div>
      <div><div class="subhead">Google Play（SDK Index 沒有公開資料，請在 Play Console 查看各 App 的 SDK 警告）</div><ul>${links('android')}</ul></div>
    </div>
    ${renderSources(data, ['privacy'])}
  </section>`;
}
