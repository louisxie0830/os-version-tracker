# 資料來源合規清冊

<!-- 由 src/source-registry.ts 產生：npm run sources:doc。請改那個檔案，不要直接編輯本檔。 -->

最後檢查：2026-10-17 · 共 29 個來源（風險低 8、中 9、高 12）

共同做法：每天三次（另加程式更新或手動重建時），以可識別的 User-Agent（`os-version-tracker`）請求；不登入、不繞過任何存取限制；每個請求有逾時限制。截至最後檢查日，除標示為「robots.txt 例外」的 dl.google.com 端點外，已檢查的列示端點都未被各網站的 robots.txt 禁止（gs.statcounter.com 與 gdmf.apple.com 沒有 robots.txt）；robots.txt 隨時可能改變，也不等於法律上的授權。每週會自動重新檢查（`npm run check:robots`），結果與 robots.txt 快照保存在該次執行的紀錄中。

風險等級：

- **低**：官方 feed、API、開放資料下載，或採開放授權的內容。
- **中**：公開網頁，robots.txt 未禁止，但條款沒有明確允許或禁止自動讀取。
- **高**：經營者的網站條款限制以自動方式取得「非刻意提供」的內容（Apple），或 robots.txt 禁止但仍讀取的例外（dl.google.com）。目前保留，因為只擷取版本、日期等事實資訊並附原始連結；經營者反對時會停止擷取（見 DISCLAIMER.md 第 3 節）。

| 來源 | 名稱 | 風險 | 方式 | 授權或條款 |
| --- | --- | --- | --- | --- |
| `ios` | Apple 軟體更新目錄 / Developer Releases | 高 | RSS / Atom、API、JSON 檔 | Apple RSS（官方提供）；endoflife.date（MIT）；gdmf.apple.com 為未公開文件的軟體更新目錄 |
| `android` | endoflife.date · Android 官方版本說明與 Blog | 低 | API、RSS / Atom、HTML 網頁 | endoflife.date（MIT）；Android Developers Blog feed（官方提供）；Android 文件依 Apache 2.0、其他內容依 CC BY 2.5（Android 網站法律聲明）；Google 服務條款 |
| `appleDeadline` | Apple Developer News | 低 | RSS / Atom | Apple Developer News RSS（官方提供） |
| `googleDeadline` | Google Play 目標 API 等級規定 | 中 | HTML 網頁 | Android 文件依 Apache 2.0、其他內容依 CC BY 2.5（Android 網站法律聲明）；Google 服務條款 |
| `iosToolchain` | xcodereleases.com · endoflife.date | 中 | JSON 檔、API | xcodereleases.com 未標示使用條款；endoflife.date（MIT） |
| `androidToolchain` | Google Maven · Gradle · Android SDK repository | 高 | XML 檔、HTML 網頁、API、JSON 檔 | Google Maven 與 Android SDK repository（Google 服務條款）；Maven Central（使用條款）；Gradle（網站條款）；JetBrains 版本清單（JetBrains 網站條款）；Kotlin 文件（Apache 2.0）；Android 文件（Apache 2.0） |
| `adoption` | Apple App Store 使用率 | 高 | HTML 網頁 | Apple 網站使用條款 |
| `appleNews` | Apple Developer News | 低 | RSS / Atom | Apple Developer News RSS（官方提供） |
| `androidNews` | Android Developers Blog | 低 | RSS / Atom | Android Developers Blog feed（官方提供） |
| `androidCompat` | AGP 相容性 · Kotlin Gradle plugin 相容性 | 中 | HTML 網頁 | Android 文件依 Apache 2.0、其他內容依 CC BY 2.5（Android 網站法律聲明）；Google 服務條款；Kotlin 文件依 Apache 2.0 |
| `xcodeSupport` | Apple Xcode 支援表 | 高 | HTML 網頁 | Apple 網站使用條款 |
| `appleRequirements` | Apple Upcoming Requirements | 高 | HTML 網頁 | Apple 網站使用條款 |
| `playPolicy` | Google Play 政策期限 | 中 | HTML 網頁 | Google 服務條款 |
| `playBilling` | Play Billing Library 淘汰時程 | 高 | HTML 網頁 | Android 文件依 Apache 2.0、其他內容依 CC BY 2.5（Android 網站法律聲明）；Google 服務條款 |
| `pageSize` | Android 16 KB 分頁大小指南 | 中 | HTML 網頁 | Android 文件依 Apache 2.0、其他內容依 CC BY 2.5（Android 網站法律聲明）；Google 服務條款 |
| `ciImages` | GitHub Actions runner images · Xcode Cloud | 高 | Markdown 檔、HTML 網頁 | actions/runner-images（MIT）；Xcode Cloud release notes 依 Apple 網站使用條款 |
| `agpJdk` | AGP 各版本 release notes | 中 | HTML 網頁 | Android 文件依 Apache 2.0、其他內容依 CC BY 2.5（Android 網站法律聲明）；Google 服務條款 |
| `privacy` | Apple 隱私清單與第三方 SDK 規定 | 高 | JSON 檔、HTML 網頁 | Apple 網站使用條款；文件頁面背後的 JSON 不是公開提供的資料介面 |
| `osShare` | StatCounter Global Stats（台灣、全球） | 低 | CSV 匯出 | CC BY-SA 3.0 |
| `twBanks` | App Store / Google Play（台灣區） | 中 | API、網頁內嵌資料 | iTunes Lookup API（Apple 公開提供的 API）；Google Play 商店頁依 Google Play 服務條款 |
| `devNews` | Apple / Android / Swift / Kotlin / Firebase / Cordova / Google 與 GitHub 資安部落格官方 feed · 數位發展部資安署 · 金管會 · 銀行局 · TWCERT/CC | 中 | RSS / Atom、JSON 檔、HTML 網頁 | 各官方 feed（供訂閱讀取）；Apple、Google、Swift.org、JetBrains、Apache Cordova、Firebase、GitHub 各自的網站條款；行政院與金管會網站資料開放宣告（金管會與銀行局）；數位發展部資安署新聞稿開放資料（CC0）；TWCERT/CC 網站著作權聲明 |
| `cordova` | npm registry · Apache Cordova RELEASENOTES.md | 低 | API、Markdown 檔 | npm registry 公開 API；Apache Cordova 原始碼與 release notes 依 Apache 2.0；GitHub 服務條款 |
| `security` | Apple 安全性更新 · Android 與 Pixel 安全性公告 · Chrome Releases · Samsung · MediaTek · CISA KEV · GitHub Advisory Database | 高 | JSON 檔、API、HTML 網頁、RSS / Atom | CISA KEV（CC0 1.0）；GitHub Advisory Database（CC BY 4.0）；Android 與 Pixel 安全性公告（Android 開放原始碼專案授權）；Apple 安全性更新頁（Apple 網站使用條款）；Chrome Releases（Google 服務條款）；Samsung Mobile Security 與 MediaTek 安全公告（各自的網站條款） |
| `crashes` | Apple / Android release notes · GitHub SDK 與 Cordova issues | 高 | API、JSON 檔、HTML 網頁 | GitHub 服務條款；Stack Overflow 使用者內容依 CC BY-SA（Stack Exchange API 條款要求標示來源與作者）；Apple release notes 依 Apple 網站使用條款 |
| `appleStatus` | Apple Developer System Status | 高 | JSON 檔 | Apple 網站使用條款；狀態頁背後的資料檔不是公開提供的資料介面 |
| `appleDeprecations` | Apple 文件的淘汰標記（收據驗證、伺服器通知） | 高 | JSON 檔 | Apple 網站使用條款 |
| `behaviorChanges` | Android 行為變更（以新版本為目標的 App） | 低 | HTML 網頁 | Google 服務條款 |
| `sdkReleases` | Firebase（Apple / Android）與 Google Play services 版本說明 | 中 | HTML 網頁 | Google 服務條款 |
| `frameworks` | GitHub react/react-native releases · Flutter release index | 低 | API、JSON 檔、HTML 網頁 | GitHub 服務條款；Flutter 官方版本清單（Flutter 工具本身讀取的公開資料） |

## 各來源細節

### `ios`：Apple 軟體更新目錄 / Developer Releases

- 風險：高
- 授權或條款：Apple RSS（官方提供）；endoflife.date（MIT）；gdmf.apple.com 為未公開文件的軟體更新目錄
- 端點：
  - RSS / Atom `https://developer.apple.com/news/releases/rss/releases.rss`（條款：<https://www.apple.com/legal/internet-services/terms/site.html>）
  - API `https://endoflife.date/api/ios.json`（條款：<https://github.com/endoflife-date/endoflife.date/blob/master/LICENSE>）
  - JSON 檔 `https://gdmf.apple.com/v2/pmv`（條款：<https://www.apple.com/legal/internet-services/terms/site.html>）
- 說明：RSS 與 endoflife.date 風險低；gdmf.apple.com 不是 Apple 公開提供的資料介面。只取版本、日期與規定名稱等事實資訊並附原始連結

### `android`：endoflife.date · Android 官方版本說明與 Blog

- 風險：低
- 授權或條款：endoflife.date（MIT）；Android Developers Blog feed（官方提供）；Android 文件依 Apache 2.0、其他內容依 CC BY 2.5（Android 網站法律聲明）；Google 服務條款
- 端點：
  - API `https://endoflife.date/api/android.json`（條款：<https://github.com/endoflife-date/endoflife.date/blob/master/LICENSE>）
  - RSS / Atom `https://developer.android.com/blog/atom.xml`（條款：<https://developer.android.com/legal>）
  - HTML 網頁 `https://developer.android.com/topic/generic-system-image/releases`（條款：<https://developer.android.com/legal>）
  - HTML 網頁 `https://developer.android.com/about/versions/{major}/qpr{number}/release-notes`（條款：<https://developer.android.com/legal>）
- 說明：只取版本號、API 等級、代號、發布日期及 Build。以官方 GSI 清單辨認仍在測試的 QPR 分支，從各分支版本說明取得最新 Beta

### `appleDeadline`：Apple Developer News

- 風險：低
- 授權或條款：Apple Developer News RSS（官方提供）
- 端點：
  - RSS / Atom `https://developer.apple.com/news/rss/news.rss`（條款：<https://www.apple.com/legal/internet-services/terms/site.html>）
- 說明：只取公告標題、日期與連結

### `googleDeadline`：Google Play 目標 API 等級規定

- 風險：中
- 授權或條款：Android 文件依 Apache 2.0、其他內容依 CC BY 2.5（Android 網站法律聲明）；Google 服務條款
- 端點：
  - HTML 網頁 `https://developer.android.com/google/play/requirements/target-sdk`（條款：<https://developer.android.com/legal>）
- 說明：只取期限日期與要求的 API 等級

### `iosToolchain`：xcodereleases.com · endoflife.date

- 風險：中
- 授權或條款：xcodereleases.com 未標示使用條款；endoflife.date（MIT）
- 端點：
  - JSON 檔 `https://xcodereleases.com/data.json`（條款：<https://xcodereleases.com>）
  - API `https://endoflife.date/api/iphone.json`（條款：<https://github.com/endoflife-date/endoflife.date/blob/master/LICENSE>）
- 說明：只取 Xcode 版本、build、需要的 macOS 與發布日期；xcodereleases.com 為社群專案，未找到使用條款（條款欄連到網站首頁）

### `androidToolchain`：Google Maven · Gradle · Android SDK repository

- 風險：高
- 授權或條款：Google Maven 與 Android SDK repository（Google 服務條款）；Maven Central（使用條款）；Gradle（網站條款）；JetBrains 版本清單（JetBrains 網站條款）；Kotlin 文件（Apache 2.0）；Android 文件（Apache 2.0）
- 端點：
  - XML 檔 `https://dl.google.com/dl/android/maven2/com/android/tools/build/gradle/maven-metadata.xml`（條款：<https://policies.google.com/terms>）
    - **robots.txt 例外**：dl.google.com 的 robots.txt 對所有程式 Disallow: /。這些是 Google Maven 與 Android SDK repository 的中繼資料檔，供 Gradle、Android Studio 等建置工具自動讀取；本站只讀取少數固定檔案取版本號，每天三次
  - HTML 網頁 `https://developer.android.com/develop/ui/compose/bom/bom-mapping`（條款：<https://policies.google.com/terms>）
  - XML 檔 `https://dl.google.com/android/repository/repository2-3.xml`（條款：<https://policies.google.com/terms>）
    - **robots.txt 例外**：dl.google.com 的 robots.txt 對所有程式 Disallow: /。這些是 Google Maven 與 Android SDK repository 的中繼資料檔，供 Gradle、Android Studio 等建置工具自動讀取；本站只讀取少數固定檔案取版本號，每天三次
  - XML 檔 `https://repo1.maven.org/maven2/org/jetbrains/kotlin/kotlin-stdlib/maven-metadata.xml`（條款：<https://repo1.maven.org/terms.html>）
  - API `https://services.gradle.org/versions/current`（條款：<https://gradle.org/terms/>）
  - HTML 網頁 `https://gradle.org/releases/`（條款：<https://gradle.org/terms/>）
  - JSON 檔 `https://jb.gg/android-studio-releases-list.json`（條款：<https://www.jetbrains.com/legal/docs/company/useterms/>）
  - HTML 網頁 `https://kotlinlang.org/docs/releases.html`（條款：<https://github.com/JetBrains/kotlin-web-site/blob/master/LICENSE>）
  - HTML 網頁 `https://developer.android.com/studio/releases`（條款：<https://developer.android.com/legal>）
  - HTML 網頁 `https://developer.android.com/build/releases/gradle-plugin`（條款：<https://developer.android.com/legal>）
  - HTML 網頁 `https://developer.android.com/tools/releases/platforms`（條款：<https://developer.android.com/legal>）
  - HTML 網頁 `https://developer.android.com/tools/releases/build-tools`（條款：<https://developer.android.com/legal>）
  - HTML 網頁 `https://developer.android.com/develop/ui/compose/bom/bom-mapping`（條款：<https://developer.android.com/legal>）
- 說明：只取版本號與發布日期，主要來自供建置工具讀取的套件庫中繼資料。dl.google.com 的兩個檔案（AGP 版本、SDK Platform 與 Build Tools）為 robots.txt 例外，因為 developer.android.com 的文件只到小版本號或落後於實際發布（見端點說明）；Compose BOM 改讀文件頁

### `adoption`：Apple App Store 使用率

- 風險：高
- 授權或條款：Apple 網站使用條款
- 端點：
  - HTML 網頁 `https://developer.apple.com/support/app-store/`（條款：<https://www.apple.com/legal/internet-services/terms/site.html>）
- 說明：只取各版本的採用率百分比與統計日期。只取版本、日期與規定名稱等事實資訊並附原始連結

### `appleNews`：Apple Developer News

- 風險：低
- 授權或條款：Apple Developer News RSS（官方提供）
- 端點：
  - RSS / Atom `https://developer.apple.com/news/rss/news.rss`（條款：<https://www.apple.com/legal/internet-services/terms/site.html>）
- 說明：只取標題、日期與連結，標題維持原文

### `androidNews`：Android Developers Blog

- 風險：低
- 授權或條款：Android Developers Blog feed（官方提供）
- 端點：
  - RSS / Atom `https://developer.android.com/blog/atom.xml`（條款：<https://developer.android.com/legal>）
- 說明：只取標題、日期與連結，標題維持原文

### `androidCompat`：AGP 相容性 · Kotlin Gradle plugin 相容性

- 風險：中
- 授權或條款：Android 文件依 Apache 2.0、其他內容依 CC BY 2.5（Android 網站法律聲明）；Google 服務條款；Kotlin 文件依 Apache 2.0
- 端點：
  - HTML 網頁 `https://developer.android.com/build/releases/gradle-plugin`（條款：<https://developer.android.com/legal>）
  - HTML 網頁 `https://developer.android.com/build/releases/about-agp`（條款：<https://developer.android.com/legal>）
  - HTML 網頁 `https://kotlinlang.org/docs/gradle-configure-project.html`（條款：<https://github.com/JetBrains/kotlin-web-site/blob/master/LICENSE>）
- 說明：只取相容性表格中的版本對應（AGP、Gradle、Kotlin、Android Studio）

### `xcodeSupport`：Apple Xcode 支援表

- 風險：高
- 授權或條款：Apple 網站使用條款
- 端點：
  - HTML 網頁 `https://developer.apple.com/xcode/system-requirements/`（條款：<https://www.apple.com/legal/internet-services/terms/site.html>）
- 說明：只取 Xcode、macOS 與 SDK 的版本對應。只取版本、日期與規定名稱等事實資訊並附原始連結

### `appleRequirements`：Apple Upcoming Requirements

- 風險：高
- 授權或條款：Apple 網站使用條款
- 端點：
  - HTML 網頁 `https://developer.apple.com/support/upcoming-requirements/`（條款：<https://www.apple.com/legal/internet-services/terms/site.html>）
  - HTML 網頁 `https://developer.apple.com/help/app-store-connect/release-notes/`（條款：<https://www.apple.com/legal/internet-services/terms/site.html>）
- 說明：只取規定名稱與生效日期。只取版本、日期與規定名稱等事實資訊並附原始連結

### `playPolicy`：Google Play 政策期限

- 風險：中
- 授權或條款：Google 服務條款
- 端點：
  - HTML 網頁 `https://support.google.com/googleplay/android-developer/table/12921780`（條款：<https://policies.google.com/terms>）
  - HTML 網頁 `https://support.google.com/googleplay/android-developer/answer/17492799`（條款：<https://policies.google.com/terms>）
  - HTML 網頁 `https://support.google.com/googleplay/android-developer/answer/18852573`（條款：<https://policies.google.com/terms>）
  - HTML 網頁 `https://developer.android.com/developer-verification/guides`（條款：<https://policies.google.com/terms>）
- 說明：只取政策名稱與期限日期；Play Console 技術品質規定（程式碼混淆與最佳化、記憶體用量、登入還原）另取名稱、生效日期或月份與門檻

### `playBilling`：Play Billing Library 淘汰時程

- 風險：高
- 授權或條款：Android 文件依 Apache 2.0、其他內容依 CC BY 2.5（Android 網站法律聲明）；Google 服務條款
- 端點：
  - HTML 網頁 `https://developer.android.com/google/play/billing/deprecation-faq`（條款：<https://developer.android.com/legal>）
  - HTML 網頁 `https://developer.android.com/google/play/billing/release-notes`（條款：<https://policies.google.com/terms>）
  - HTML 網頁 `https://developer.android.com/google/play/billing/play-developer-apis-deprecations`（條款：<https://policies.google.com/terms>）
- 說明：只取各版本的淘汰日期與最新版本號（最新版本號取自 release notes 的標題）

### `pageSize`：Android 16 KB 分頁大小指南

- 風險：中
- 授權或條款：Android 文件依 Apache 2.0、其他內容依 CC BY 2.5（Android 網站法律聲明）；Google 服務條款
- 端點：
  - HTML 網頁 `https://developer.android.com/guide/practices/page-sizes`（條款：<https://developer.android.com/legal>）
- 說明：只取期限日期

### `ciImages`：GitHub Actions runner images · Xcode Cloud

- 風險：高
- 授權或條款：actions/runner-images（MIT）；Xcode Cloud release notes 依 Apple 網站使用條款
- 端點：
  - Markdown 檔 `https://raw.githubusercontent.com/actions/runner-images/main/README.md`（條款：<https://github.com/actions/runner-images/blob/main/LICENSE>）
  - Markdown 檔 `https://cdn.jsdelivr.net/gh/actions/runner-images@main/README.md`（條款：<https://github.com/actions/runner-images/blob/main/LICENSE>）
  - HTML 網頁 `https://developer.apple.com/xcode-cloud/release-notes/`（條款：<https://www.apple.com/legal/internet-services/terms/site.html>）
- 說明：runner 映像資訊風險低；GitHub 原始檔失敗時改讀 jsDelivr 的公開鏡像（同一份檔案）。Xcode Cloud 只取提供的 Xcode 版本。只取版本、日期與規定名稱等事實資訊並附原始連結

### `agpJdk`：AGP 各版本 release notes

- 風險：中
- 授權或條款：Android 文件依 Apache 2.0、其他內容依 CC BY 2.5（Android 網站法律聲明）；Google 服務條款
- 端點：
  - HTML 網頁 `https://developer.android.com/build/releases/gradle-plugin`（條款：<https://developer.android.com/legal>）
  - HTML 網頁 `https://developer.android.com/build/releases/past-releases`（條款：<https://developer.android.com/legal>）
- 說明：只取各 AGP 版本需要的 JDK 版本

### `privacy`：Apple 隱私清單與第三方 SDK 規定

- 風險：高
- 授權或條款：Apple 網站使用條款；文件頁面背後的 JSON 不是公開提供的資料介面
- 端點：
  - JSON 檔 `https://developer.apple.com/tutorials/data/documentation/bundleresources/app-privacy-configuration/nsprivacyaccessedapitypes/nsprivacyaccessedapitype.json`（條款：<https://www.apple.com/legal/internet-services/terms/site.html>）
  - HTML 網頁 `https://developer.apple.com/support/third-party-SDK-requirements/`（條款：<https://www.apple.com/legal/internet-services/terms/site.html>）
- 說明：只取 API 類別、原因代碼與 SDK 名稱（規格名稱等事實資訊）。只取版本、日期與規定名稱等事實資訊並附原始連結

### `osShare`：StatCounter Global Stats（台灣、全球）

- 風險：低
- 授權或條款：CC BY-SA 3.0
- 端點：
  - CSV 匯出 `https://gs.statcounter.com/chart.php?…&csv=1`（條款：<https://creativecommons.org/licenses/by-sa/3.0/>）
- 須標示：StatCounter Global Stats
- 說明：使用網站提供的 CSV 下載；衍生的分布、涵蓋率與趨勢資料同樣以 CC BY-SA 3.0 提供

### `twBanks`：App Store / Google Play（台灣區）

- 風險：中
- 授權或條款：iTunes Lookup API（Apple 公開提供的 API）；Google Play 商店頁依 Google Play 服務條款
- 端點：
  - API `https://itunes.apple.com/lookup`（條款：<https://developer.apple.com/library/archive/documentation/AudioVideo/Conceptual/iTuneSearchAPI/index.html>）
  - 網頁內嵌資料 `https://play.google.com/store/apps/details`（條款：<https://play.google.com/about/play-terms/>）
- 說明：擷取最低支援版本、版本號、targetSdk、更新日期與台灣區商店的平均星等。銀行與 App 名稱部分遮罩

### `devNews`：Apple / Android / Swift / Kotlin / Firebase / Cordova / Google 與 GitHub 資安部落格官方 feed · 數位發展部資安署 · 金管會 · 銀行局 · TWCERT/CC

- 風險：中
- 授權或條款：各官方 feed（供訂閱讀取）；Apple、Google、Swift.org、JetBrains、Apache Cordova、Firebase、GitHub 各自的網站條款；行政院與金管會網站資料開放宣告（金管會與銀行局）；數位發展部資安署新聞稿開放資料（CC0）；TWCERT/CC 網站著作權聲明
- 端點：
  - RSS / Atom `https://developer.apple.com/news/rss/news.rss`（條款：<https://www.apple.com/legal/internet-services/terms/site.html>）
  - RSS / Atom `https://developer.apple.com/news/releases/rss/releases.rss`（條款：<https://www.apple.com/legal/internet-services/terms/site.html>）
  - RSS / Atom `https://www.swift.org/atom.xml`（條款：<https://www.swift.org/legal/license.html>）
  - RSS / Atom `https://developer.android.com/blog/atom.xml`（條款：<https://developer.android.com/legal>）
  - RSS / Atom `https://androidstudio.googleblog.com/feeds/posts/default`（條款：<https://policies.google.com/terms>）
  - RSS / Atom `https://developer.android.com/feeds/androidx-release-notes.xml`（條款：<https://developer.android.com/legal>）
  - RSS / Atom `https://blog.jetbrains.com/kotlin/feed/`（條款：<https://www.jetbrains.com/legal/docs/company/useterms/>）
  - RSS / Atom `https://cordova.apache.org/feed.xml`（條款：<https://www.apache.org/licenses/LICENSE-2.0>）
  - RSS / Atom `https://firebase.blog/rss.xml`（條款：<https://firebase.google.com/terms>）
  - RSS / Atom `https://blog.google/security/rss/`（條款：<https://policies.google.com/terms>）
  - RSS / Atom `https://projectzero.google/feed.xml`（條款：<https://policies.google.com/terms>）
  - RSS / Atom `https://github.blog/security/feed/`（條款：<https://docs.github.com/site-policy/github-terms/github-terms-of-service>）
  - JSON 檔 `https://api.github.com/repos/OWASP/masvs/releases?per_page=10`（條款：<https://docs.github.com/site-policy/github-terms/github-terms-of-service>）
  - RSS / Atom `https://www.fsc.gov.tw/RSS/Messages?serno=201202290009&language=chinese`（條款：<https://www.fsc.gov.tw/ch/main.jsp?websitelink=artsublink.jsp&dataserno=201604250004>）
  - RSS / Atom `https://www.twcert.org.tw/tw/rss-132-1.xml`（條款：<https://www.twcert.org.tw/tw/cp-39-470-19dcd-1.html>）
  - RSS / Atom `https://www.banking.gov.tw/RSS/banking/Messages?serno=201203060004&language=chinese`（條款：<https://www.fsc.gov.tw/ch/main.jsp?websitelink=artsublink.jsp&dataserno=201604250004>）
  - RSS / Atom `https://www.banking.gov.tw/RSS/banking/Messages?serno=201203060002&language=chinese`（條款：<https://www.fsc.gov.tw/ch/main.jsp?websitelink=artsublink.jsp&dataserno=201604250004>）
  - JSON 檔 `https://www-api.moda.gov.tw/OpenData/json/23`（條款：<https://data.gov.tw/dataset/175337>）
  - HTML 網頁 `https://www.ey.gov.tw/Page/B31C61707D4FEEEF?Cate=金融監督管理委員會&ED=&PS=15&SD=&T=&page=1`（條款：<https://www.ey.gov.tw/Page/2EADDBFEDDB6357E>）
  - HTML 網頁 `https://www.banking.gov.tw/ch/home.jsp?id=540&parentpath=0,524,539`（條款：<https://www.fsc.gov.tw/ch/main.jsp?websitelink=artsublink.jsp&dataserno=201604250004>）
  - HTML 網頁 `https://www.banking.gov.tw/ch/home.jsp?id=550&parentpath=0,524,547`（條款：<https://www.fsc.gov.tw/ch/main.jsp?websitelink=artsublink.jsp&dataserno=201604250004>）
- 說明：只取標題、日期與連結，標題維持原文。金管會或銀行局 RSS 無法使用時，另查銀行局公告清單及行政院部會新聞前 3 頁。行政院僅收錄部分金管會公告，不能涵蓋銀行局所有處分。台灣金融資安只用主管機關的第一手公告，不轉載新聞媒體：金管會與銀行局新聞稿只取符合金融資安關鍵字（盜轉、防詐、銀行遭駭等）的標題，銀行局裁罰只取與資安、個資相關的處分；TWCERT/CC 漏洞公告只取與行動 App、金融相關的標題並保留 60 天；TWCERT/CC 條款要求引用前洽詢，風險列為中

### `cordova`：npm registry · Apache Cordova RELEASENOTES.md

- 風險：低
- 授權或條款：npm registry 公開 API；Apache Cordova 原始碼與 release notes 依 Apache 2.0；GitHub 服務條款
- 端點：
  - API `https://registry.npmjs.org/{package}/latest`（條款：<https://docs.npmjs.com/policies/terms>）
  - API `https://api.github.com/repos/apache/{repo}/releases`（條款：<https://docs.github.com/site-policy/github-terms/github-terms-of-service>）
  - Markdown 檔 `https://raw.githubusercontent.com/apache/{repo}/master/RELEASENOTES.md`（條款：<https://www.apache.org/licenses/LICENSE-2.0>）
  - Markdown 檔 `https://cdn.jsdelivr.net/gh/apache/{repo}@master/RELEASENOTES.md`（條款：<https://www.apache.org/licenses/LICENSE-2.0>）
- 說明：版本與平台需求為事實資訊；破壞性變更與修正項目摘錄自 Apache 2.0 授權的 release notes；GitHub 原始檔失敗時改讀 jsDelivr 的公開鏡像（同一份檔案）

### `security`：Apple 安全性更新 · Android 與 Pixel 安全性公告 · Chrome Releases · Samsung · MediaTek · CISA KEV · GitHub Advisory Database

- 風險：高
- 授權或條款：CISA KEV（CC0 1.0）；GitHub Advisory Database（CC BY 4.0）；Android 與 Pixel 安全性公告（Android 開放原始碼專案授權）；Apple 安全性更新頁（Apple 網站使用條款）；Chrome Releases（Google 服務條款）；Samsung Mobile Security 與 MediaTek 安全公告（各自的網站條款）
- 端點：
  - JSON 檔 `https://www.cisa.gov/sites/default/files/feeds/known_exploited_vulnerabilities.json`（條款：<https://www.cisa.gov/sites/default/files/licenses/kev/license.txt>）
  - API `https://api.github.com/advisories`（條款：<https://github.com/github/advisory-database/blob/main/LICENSE.md>）
  - HTML 網頁 `https://source.android.com/docs/security/bulletin/asb-overview`（條款：<https://source.android.com/docs/setup/about/licenses>）
  - HTML 網頁 `https://support.apple.com/en-us/100100`（條款：<https://www.apple.com/legal/internet-services/terms/site.html>）
  - API `https://api.first.org/data/v1/epss`（條款：<https://www.first.org/epss/>）
  - HTML 網頁 `https://www.fisac.tw/STIX_CASE/QueryStixCase/Query`（條款：<https://www.fisac.tw/Apsys/Legal>）
  - RSS / Atom `https://chromereleases.googleblog.com/feeds/posts/default`（條款：<https://policies.google.com/terms>）
  - HTML 網頁 `https://source.android.com/docs/security/bulletin/pixel`（條款：<https://source.android.com/docs/setup/about/licenses>）
  - HTML 網頁 `https://security.samsungmobile.com/securityUpdate.smsb`（條款：<https://www.samsung.com/us/common/legal/>）
  - HTML 網頁 `https://www.mediatek.com/product-security-bulletin`（條款：<https://www.mediatek.com/terms-of-use>）
- 須標示：GitHub Advisory Database（CC BY 4.0）
- 說明：KEV 與 GitHub Advisory 風險低；Apple 安全性更新頁只取版本名稱、日期與 CVE 編號；Chrome、Pixel、Samsung、MediaTek 只取版本或月份、日期、CVE 數量與已遭利用的 CVE 編號，連回原始公告。FIRST EPSS 每次只查最多 100 個相關 CVE，保留評分日期。F-ISAC 只取最新公開清單與最多三則 TLP WHITE/CLEAR 公開通報的標題、時間、來源及最新線索，不抓取可疑網域或會員情資。套件與 OSV 結果僅由使用者在瀏覽器本機匯入，不送往第三方。只取版本、日期與規定名稱等事實資訊並附原始連結

### `crashes`：Apple / Android release notes · GitHub SDK 與 Cordova issues

- 風險：高
- 授權或條款：GitHub 服務條款；Stack Overflow 使用者內容依 CC BY-SA（Stack Exchange API 條款要求標示來源與作者）；Apple release notes 依 Apple 網站使用條款
- 端點：
  - API `https://api.github.com/search/issues`（條款：<https://docs.github.com/site-policy/github-terms/github-terms-of-service>）
  - API `https://api.stackexchange.com/2.3/search/advanced`（條款：<https://stackoverflow.com/legal/api-terms-of-use>）
  - JSON 檔 `https://developer.apple.com/tutorials/data/documentation/…-release-notes.json`（條款：<https://www.apple.com/legal/internet-services/terms/site.html>）
  - HTML 網頁 `https://developer.android.com/about/versions/{major}`（條款：<https://developer.android.com/legal>）
- 須標示：Stack Overflow（CC BY-SA，標示原作者）；GitHub issue（標示原作者）
- 說明：GitHub 與 Stack Overflow 只取標題、作者名稱與連結並標示作者；Apple release notes 只取已知問題的標題。只取版本、日期與規定名稱等事實資訊並附原始連結

### `appleStatus`：Apple Developer System Status

- 風險：高
- 授權或條款：Apple 網站使用條款；狀態頁背後的資料檔不是公開提供的資料介面
- 端點：
  - JSON 檔 `https://www.apple.com/support/systemstatus/data/developer/system_status_en_US.js`（條款：<https://www.apple.com/legal/internet-services/terms/site.html>）
- 說明：只取服務名稱、事件類型、狀態與時間，不轉載 Apple 的說明文字

### `appleDeprecations`：Apple 文件的淘汰標記（收據驗證、伺服器通知）

- 風險：高
- 授權或條款：Apple 網站使用條款
- 端點：
  - JSON 檔 `https://developer.apple.com/tutorials/data/documentation/appstorereceipts.json`（條款：<https://www.apple.com/legal/internet-services/terms/site.html>）
  - JSON 檔 `https://developer.apple.com/tutorials/data/documentation/appstoreservernotifications/app-store-server-notifications-v1.json`（條款：<https://www.apple.com/legal/internet-services/terms/site.html>）
- 說明：只取文件是否標示淘汰與淘汰版本。只取版本、日期與規定名稱等事實資訊並附原始連結

### `behaviorChanges`：Android 行為變更（以新版本為目標的 App）

- 風險：低
- 授權或條款：Google 服務條款
- 端點：
  - HTML 網頁 `https://developer.android.com/about/versions/17/behavior-changes-17`（條款：<https://policies.google.com/terms>）
- 說明：只取最新 Android 版本「以該版本為目標的 App」行為變更頁的各項標題，附原始連結（網址隨最新版本號改變）

### `sdkReleases`：Firebase（Apple / Android）與 Google Play services 版本說明

- 風險：中
- 授權或條款：Google 服務條款
- 端點：
  - HTML 網頁 `https://firebase.google.com/support/release-notes/ios`（條款：<https://policies.google.com/terms>）
  - HTML 網頁 `https://firebase.google.com/support/release-notes/android`（條款：<https://policies.google.com/terms>）
  - HTML 網頁 `https://developers.google.com/android/guides/releases`（條款：<https://policies.google.com/terms>）
- 說明：只取近半年版本中需要處理的項目（破壞性變更、最低版本調整、移除的 API、停止發布的管道）與停用日期，附原始連結

### `frameworks`：GitHub react/react-native releases · Flutter release index

- 風險：低
- 授權或條款：GitHub 服務條款；Flutter 官方版本清單（Flutter 工具本身讀取的公開資料）
- 端點：
  - API `https://api.github.com/repos/react/react-native/releases`（條款：<https://docs.github.com/site-policy/github-terms/github-terms-of-service>）
  - JSON 檔 `https://storage.googleapis.com/flutter_infra_release/releases/releases_macos.json`（條款：<https://policies.google.com/terms>）
  - HTML 網頁 `https://docs.flutter.dev/release/breaking-changes`（條款：<https://policies.google.com/terms>）
- 說明：只取版本號、日期與連結；React Native release notes 只計算段落項目數，不轉載內容
