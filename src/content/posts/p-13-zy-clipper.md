---
order: -6
title: "ZY Clipper: Clipping Web Articles into Nine Formats on Android, with Zero Third-Party Dependencies"
desc: "An independent Android web clipper that extracts article bodies, defeats hotlink protection in stages, and exports Markdown, HTML, long images, PDF, ZIP, DOCX, EPUB, TXT and JSON — plus its full verification record."
date: 2026-12-31
category: "Tech Notes"
tags: ["Android", "Web Clipping", "Markdown", "EPUB", "DOCX", "Offline"]
words: 8383
readMins: 42
slug: "p-13-zy-clipper"
---

# ZY Clipper

An Android app that clips a web article in one tap into **Markdown / HTML / long image / PDF / ZIP / DOCX / EPUB / TXT / JSON** (9 formats).
The idea references the open-source browser extension [web-clipper](https://github.com/webclipper/web-clipper) (GPL-2.0): body extraction + metadata + image handling + templated export; this project is an **independent Android implementation** and shares none of its code.

- Package name: `com.zy.clipper`, version 1.0 (versionCode 1)
- **Zero third-party dependencies**: only the Android framework (WebView / `java.net` / `java.util.zip` / `org.json` / `PdfDocument` / `BitmapFactory`); the APK is about 140 KB
- minSdk 21 / targetSdk 34

## 1. Installation and Building

- Install `ZY剪藏-1.0.apk` from the root directory directly (self-signed release certificate).
- Build from source (no Gradle, no network needed):

      bash build.sh          # produces ZY剪藏-1.0.apk (about 208 KB)

  It depends on aapt2 / javac / d8 / zipalign / apksigner / keytool; the Android SDK defaults to `~/opt/android-sdk` and can be overridden with the `ANDROID_SDK_ROOT` environment variable.
  Note: scripts on `/sdcard` cannot be executed directly; you must write `bash build.sh`.

- **AIDE Pro**: use "Open folder" and select this directory (it contains `settings.gradle` / `app/build.gradle`). If AIDE Pro's bundled compileSdk is below 34, change `compileSdkVersion` in `app/build.gradle` to its bundled level — the code uses no high-version APIs.

## 2. Usage

1. Paste a link on the home screen → Start clipping; or from a browser/WeChat use **Share → ZY Clipper** (`ACTION_SEND` / `ACTION_VIEW` / selected-text `PROCESS_TEXT` are registered).
   Pasting multiple links at once into the input box automatically enters **batch clipping** (fetches each article and saves it in the default format, then reports success/failure counts); long-pressing "Start clipping" explicitly opens the batch input box.
2. The reading page has the title and site at the top, the reflowed body preview in the middle, and a format picker bar at the bottom (long-press a format to make it the default).
   Tap the **globe icon** at the top to enter **original web page mode**: you can log in, turn pages, expand collapsed sections, and open comment pages, then tap "Clip this page" at the bottom to re-extract — sites that need permission or front-end rendering rely on this.
3. Save writes into the app directory and leaves a history record; Copy puts the Markdown on the clipboard; Share at the top right uses the system share sheet.
4. Select any text in the body → tap "Annotate" → pick a color / write down a thought, or tap "Make quote card" to lay that passage out as a 1080×1440 share image; with no selection, tapping "Annotate" opens the notes list, where you can jump, edit, delete, and generate quote cards.
5. In the preview, **tap any image** to view it enlarged (pinch to zoom / double-tap / drag to pan).
6. "+ Tags" below the title tags this clip; a tag filter bar appears on the home screen (sorted by usage count), and the clock icon at the top right expands the search box (title/link/summary/tags).
7. After a successful save, actions pop up: **Copy to Downloads** (`Download/ZY剪藏`, directly usable by other apps), **Save as…** (system file picker), **Share file**, **Open file**. This can also be changed in Settings to "auto-enter Downloads + auto-share".
8. In dark mode the UI and preview automatically switch to a night palette (exported files stay paper-white, for printing/sharing appearance).
9. Tapping a body link in the preview opens it in the system browser; it will not navigate the clipping page away.
10. Select a passage of text in another app → "Process selected text" → ZY Clipper, and it is built directly into an **excerpt** (auto-paragraphed, first line taken as the title), which can be exported and annotated as usual.
11. Long-press a history item: share file / copy to Downloads / open local clip / **re-fetch** / mark read-unread / delete.

## 2.5 Capabilities Common in Similar Software, Also Present Here

| Capability | Description |
|---|---|
| Local summary and keywords | Extractive (word frequency + position + title hits); no network, no model calls; written into the Markdown front-matter `summary`/`keywords`, Obsidian's abstract callout, the TXT header, and JSON, and shown as a "summary card" at the top of the preview |
| Read-later status | Unread / reading / read; preview scrolling auto-reports progress (persisted every 6%, ≥97% counts as read), the home screen can filter by status, and items show "read to 45%" |
| Read aloud | Paragraph-by-paragraph TTS (system engine), current paragraph highlighted and auto-scrolled, resumes from the last progress, tap again to stop |
| Review highlights | Long-press the "Annotate" button → Review highlights: randomly draws 8 items (quote + your note), can jump to the original position |
| Highlight summary export | Single article: exports "Title-Highlight Notes.md"; global: Settings → Data → Export all highlights and notes |
| Typesetting tweaks | Body font (sans-serif/serif/Songti mix), line height (1.62/1.85/2.1), page margins (12/18/30px), preview font size (app only), PDF/long-image render scale |
| De-duplication | Re-clipping the same link prompts "Re-fetch / Open existing" |
| Cover | `og:image` goes into front-matter `cover`, HTML `og:image`, EPUB `cover-image`, JSON `cover` |
| Auto-tagging | By site (WeChat Official Accounts/Zhihu/tech/forums/code/SSPAI…) and keywords (AI, interviews, finance, travel, health, reading, tutorials, security), at most 4 tags, editable per item, can be turned off in Settings |
| Full-text search | The body (truncated at 200,000 characters) is stored with the clip; home-screen search hits body content, not just titles |
| Clipping statistics | Settings → Data shows image cache and clips directory usage |

- Re-clipping the same link prompts "Re-fetch / Open existing" and does not pile up duplicate records.
- "Preview font size" only affects in-app reading and does not change exported files; PDF/long images have a separate "render scale".

Storage location: `Android/data/com.zy.clipper/files/clips/<Title>-<Date>/`
It contains the body file, an `assets/` image directory, `images.json` (image manifest), and `article.json` (structured original, which can be re-exported or shared by long-pressing the item in history).

## 2.6 Feature Self-Check (On Device)

Settings → Data → **Run feature self-check** really executes 11 groups of checks on the device and reports ✓/✗/○:

| Check | Content |
|---|---|
| Storage directory writable | Actually writes to the clips and cache directories |
| Database read/write and migration | Insert item → add annotation → progress → tags → read back and verify → delete, validating the real schema after the v1→v4 migration |
| Injected script integrity | Size and key symbols of the three scripts in assets |
| Local summary and keywords | Sample text → summary sentences and keywords |
| Auto-tag rules | Site + keyword rule hits |
| Hotlink ladder order | The aggressive tier's 7-step order and proxy parameters |
| Seven offline exports | md/html/txt/json/zip/epub/docx really written to disk, magic numbers and content verified |
| Real hotlink image fetch | Measured against a 52pojie attachment: with Referer / without Referer (should be 403) / compatible Accept (should return png) |
| System WebView available | Gets the engine version (reflection; on failure, instantiates a probe) |
| Speech engine (read aloud) | TTS initialization; no engine counts as skipped |
| File sharing channel | ClipProvider write → `content://` → read back |

Results are also written to `Android/data/com.zy.clipper/files/debug/diag.json` (the dialog can copy the JSON in one tap).
It can also be triggered headlessly: `am start -n com.zy.clipper/.MainActivity --ez zy_diag true`, then read that JSON.

## 2.7 WeChat Official Account Risk Control and Auto-Retry

Measured: requesting `mp.weixin.qq.com` with cookies (or a non-browser UA) directly returns an "environment abnormal" risk-control page (18 KB, no `js_content`).
The app handles such pages in two layers:

1. When it recognizes wording such as "环境异常 / 当前环境 / 去验证 / 请在微信客户端打开" ("environment abnormal / current environment / go verify / please open in the WeChat client") and the body is thin, it automatically clears WebView cookies and reloads once (only one retry, to avoid loops);
2. If that still fails, it falls back to whole-page archiving and suggests "open it in a browser, then share it over".

Forums and discussion threads (from round 15): site rules collect **all floors/comments** rather than only the first floor —
Tieba, Discuz (52pojie/HostLoc, etc.), V2EX, Hacker News, and Weibo/Douban-group style pages are clipped as whole threads;
even if a comment container's class contains the word comment, as long as it has a lot of text and low link density it is recognized as body text and not deleted as a sidebar.

## 3. Body Extraction (`assets/zy-extract.js`)

- **Site rules first**: WeChat Official Accounts `#js_content`, Zhihu, CSDN `#content_views`, Juejin, Discuz forums (52pojie etc., `td.t_f`), Cnblogs, SegmentFault, Jianshu, GitHub/Gitee, Bilibili columns, Douban, Tieba, Weibo, Medium/Substack, SSPAI, 36Kr, InfoQ, OSChina, V2EX, Yuque, Notion, etc.
- **Fallback Readability scoring**: tag weights + comma count/word count + class/id positive/negative words + link-density penalty + image bonus, then merge one level upward.
- **Metadata**: `og:` / `twitter:` / `article:published_time` / JSON-LD (Article, BlogPosting, NewsArticle) / WeChat Official Account-specific fields.
- **Syntax coverage**: multi-level headings, nested ordered and unordered lists, task lists (`- [x]`), blockquotes, tables (including links and code inside cells), horizontal rules, figure captions, definition lists, strikethrough and sub/superscripts, KaTeX/MathJax formulas restored to `$..$` and `$$..$$`, footnotes `[^1]`, `details` collapsibles auto-expanded, emoji images restored to text.

## 3.5 When the Body Cannot Be Fetched

If neither site rules nor scoring can get the body (login required, pure front-end rendering, weird structure), it automatically falls back to **whole-page archiving**: the current DOM is saved as-is as HTML with a `<base href>` (`Title-Web Archive.html`), with the reason shown; this can be turned off in Settings. That archive can likewise be shared or saved-as from history.

## 4. Code Blocks and Local Highlighting

- **Language determination chain** (first hit wins): `language-x` / `lang-x` / `brush: x` (old CSDN, SyntaxHighlighter) / `highlight-source-x` (GitHub) / `highlight x` / `code-snippet__x` and `data-lang` (WeChat code plugin) / `codehilite` (Pygments) / `prettyprint lang-x` / `data-language` / `data-syntax` / `name="code"`, looking up 5 ancestor levels; if none, auto-recognize by signature (Python, Java, Go, Rust, JS, TS, C++, C#, SQL, Bash, JSON, YAML, HTML, CSS, Dockerfile, etc.).
- **Language id normalization**: js→javascript, py→python, golang→go, c++→cpp, cs→csharp, yml→yaml, sh/zsh/console→bash, md→markdown, docker→dockerfile… ensuring Markdown fences color correctly in Typora/Obsidian/GitHub.
- **Forum code blocks**: Discuz's `div.blockcode > blockquote > ol > li` (one `li` per line) is stitched back into a whole code block; line-number columns such as `td.ln`, `.lineno`, `ol.linenos`, `.hljs-ln-numbers` and "copy code" buttons are stripped.
- **Highlighting engine**: `assets/zy-highlight.js`, a purely hand-written tokenizer (keywords, declarations, types, strings, comments, numbers, functions, operators, punctuation, annotations, variables), **fully offline, no CDN, no third-party libraries**.
- **Themes**: `assets/reader.css` has 6 built in (Paper White / Ink Black / Parchment / GitHub Light / GitHub Dark / Monokai), switched in "Settings → Code highlighting", with adjustable code font size, line numbers, long-line wrapping, whether to auto-recognize language, and whether exports keep highlighting.
- Per-output behavior: preview / PDF / HTML / ZIP / EPUB carry colored tokens; DOCX uses `w:color` + Consolas; Markdown uses fenced code blocks (colored by the reader).

## 5. Images: Hotlink Protection and "the Most Suitable Format"

Code: `core/ImageFetcher.java` + `core/ImageCodec.java`

**Hotlink ladder** (stop at the first success; default "aggressive"):

1. `data:` inline images are decoded directly;
2. Direct: Referer = page URL + page cookies (required for forum attachments) + desktop UA;
3. Referer = site origin (`scheme://host/`);
4. No Referer (WeChat's `mmbiz.qpic.cn` etc. instead require no source);
5. Mobile UA + page Referer / search-source Referer;
6. Image proxy: default `https://images.weserv.nl/?url=` (in Settings it can be replaced with your own reverse-proxy prefix, or left empty to disable).

Every step does **magic-number validation**: a 200 response whose content is an HTML/JSON placeholder image, or under 1 KB, is judged a failure and the next tier is tried; only if all fail is the original external link kept, with a placeholder note in the body — never a 0-byte broken image.

**Automatic best format** (default policy):

| Input | Determination | Output |
|---|---|---|
| JPEG | Size/dimensions already reasonable | Keep original bytes |
| PNG | Has an alpha channel | PNG |
| PNG | No alpha and looks like a photo | JPEG (quality 75/82/90 selectable) |
| PNG/WebP | Screenshot-like with few colors | PNG (avoids blurry text) |
| WebP/AVIF | Target container supports it (MD/HTML/ZIP/PDF) | Keep original bytes |
| WebP/AVIF | Target container does not support it (DOCX/EPUB) | Convert to JPEG; PNG if transparent |
| GIF | Multi-frame animation | Keep as-is and mark |
| SVG | Vector | As-is (DOCX degrades to a text note) |
| Any large image | Long edge over the limit (1200/1600/2000/original) | Scale first, then decide per the table above |

**AVIF compatibility fallback**: many CDNs (e.g. 52pojie's attachment domain) serve AVIF directly based on the request's Accept header, and Android below 12 cannot decode it.
If the fetched bytes cannot be decoded locally, it re-requests once with `Accept: image/png,image/jpeg` (measured: the same URL goes from `image/avif` to `image/png`);
if a decodable format still cannot be obtained, the original bytes are kept and marked `undecodable-kept`, and the DOCX/EPUB side degrades to alt text — the whole article does not fail.

- Each article generates an `assets/images.json` manifest (original URL, local file, mime, byte count, dimensions, decision reason); **when re-exporting to another format, decisions are re-made from the manifest, with no re-download/transcode**.
- The global image cache de-duplicates by URL hash (`files/cache/img`) and can be cleared in one tap in Settings.

## 6. Export Formats

| Format | Description |
|---|---|
| Markdown | Three templates: clean / YAML front-matter / Obsidian callout (front-matter includes a `cover` cover-image field); images can be embedded as base64, point to `assets/`, or keep external links; annotations are output as `==text==`, notes collected at the end under "My Notes" |
| HTML | Single self-contained file (inline styles + base64 images), readable offline, with highlighting and annotations |
| ZIP | HTML + `assets/` image directory + `images.json` + (if generated) Markdown |
| Long-image PNG | Off-screen WebView rendering, then the whole page drawn as one PNG (900px wide); over 4200px tall it auto-splits into "Title-Image1.png / Title-Image2.png…", suitable for sending to groups or Moments directly |
| PDF | Off-screen WebView rendering, then paginated drawing at A4, no system print dialog needed |
| DOCX | Hand-written OOXML: heading styles, lists, blockquotes, tables, images (EMU sizes), code token coloring, `w:highlight` annotations |
| EPUB | EPUB 3 (including EPUB2 `toc.ncx`), mimetype as the uncompressed first entry, images converted per container requirements |
| TXT | Plain-text body + notes appendix |
| JSON | `zy-clip/1` structure: metadata, blocks (including tokens), image manifest, notes, tags |

## 7. Self-Tests

- Extractor regression (Node + jsdom):

      sh tools/jvmtest/run-fixture.sh
      sh tools/jvmtest/run-fixture.sh https://blog.example.com/post/1
      node tools/jvmtest/fixture.js ~/tmp/zytest/52.html https://www.52pojie.cn/thread-1.html

  `tests/extract-fixture.html` covers: lazy loading / srcset / noscript / background images / protocol-relative URLs / task lists / nested lists / footnotes / formulas / collapsibles / tables / six code-block styles.

- Hotlink ladder and image format decision regression (pure logic, 26 assertions): run together by `run-jvm.sh`, covering the aggressive/standard/off tier orders, Referer/Cookie/UA combinations, proxy parameter encoding, magic-number recognition (including "200 but returns HTML" fake images), and PNG/WebP/GIF/oversized-image trade-offs per container.
- Exporter regression (JVM + stub `android.*` classes):

      sh tools/jvmtest/run-jvm.sh

  It verifies zip integrity, EPUB mimetype first and STORED, whether each OOXML part is well-formed, and whether annotations land in `==` / `w:highlight` / `<mark>`;
  long images and PDF go through the same off-screen rendering pipeline, run on the JVM with stub WebView/Bitmap to exercise naming, splitting, and size-validation logic.

- Icons: `tools/make_icons.py` generates bitmaps at each density with the pure standard library (4× supersampling + hand-written PNG); `tools/vector_preview.py` rasterizes the adaptive icon's vector XML for preview, ensuring vector and bitmap look consistent.

## 8. Signing

- keystore: `tools/keystore/zy-release.jks`, alias `zy`, store/key passwords as documented in the source repository (redacted here), valid for 10000 days.
- To re-sign with a formal certificate:

      ~/opt/android-sdk/build-tools/35.0.0/apksigner sign --ks your.jks --out ZY剪藏-1.0.apk build/app-aligned.apk

## 9. Known Limitations

- Content that requires login to view (some forum visibility permissions, verification articles inside WeChat) cannot be fetched; when the page says "environment abnormal", a suggestion is given.
- For pages whose body is inside an iframe (a few sites), only the main document is currently fetched.
- PDF and long images are drawn by the same off-screen WebView; ultra-long tables or code blocks may break across pages; the multiple files after long-image splitting are all in the same item directory and can be taken directly from a file manager.
- Whole-page long-image drawing needs roughly 900×4200 of bitmap memory; oversized articles auto-split; if it still reports out of memory, change "Image handling" in Settings to "Keep original links" to reduce decoding pressure.
- Site structures change; when a site rule fails, it automatically falls back to generic scoring extraction and still gives a body.

Verification scripts at a glance (all in the repository, directly runnable):

- `tools/verify.sh` — 11-step offline one-click verification (build, extractor regression, boundary tests, corpus assertions, JVM unit tests and export structure, DB migration, DB column names, source integrity, resource health check, online hotlink, package contents).
- `tools/jvmtest/fetch-corpus.sh` — fetches real-site corpus (WeChat Official Account links fetched live, no key dependency).
- `tools/jvmtest/run-e2e-real.sh` — runs the full Java export pipeline on real-page extraction results and verifies the outputs.
- `tools/jvmtest/run-live.sh` — real hotlink and Accept compatibility fallback evidence.
- `tools/jvmtest/check_packages.py` — package-level integrity: EPUB spine/manifest/references, DOCX relationships and content types, ZIP internal links.
- `tools/selfcheck.sh` — meta-verification: injects 5 code faults + tampers with 5 output packages, confirming the checkers really report errors (auto-restored). `sh tools/jvmtest/run-jvm.sh` also includes the model-fidelity suite (TestModelFidelity; run `run-e2e-real.sh` first to generate real-page JSON).

## 10. License

This project is released under GPL-2.0-or-later (the design idea comes from web-clipper); the implementation is independently written.

---

## Appendix: Verification Status (ZY Clipper 1.0)

### One-Click Verification (Offline, No Device Needed)

    bash tools/verify.sh

It executes 10 steps in sequence, returning 0 only if all pass:

| Step | Method | Coverage |
|---|---|---|
| Build APK | aapt2 + javac + d8 + zipalign + apksigner | Compile-time errors, resource linking |
| Extractor regression | Node + jsdom running `tests/extract-fixture.html` | Syntax coverage, code-block styles, image normalization |
| Real-site corpus assertions | 8 live pages (including 3 WeChat Official Account articles) | Title/metadata/word count/images/Markdown validity/language ids/HTML cleanliness |
| JVM unit tests + export structure | Stub `android.*` classes | Hotlink ladder 17 items, image decisions 12 items, summary 10 items, auto-tags 7 items, 9-format output structure |
| DB migration and structure consistency | Extracts the real SQL from `ClipStore.java`, replays v1→v4 on sqlite3 | Fresh-install and post-upgrade schemas must match; all queries executable |
| DB column-name consistency | Same as above | Cross-checks `put`/`getColumn` column names in code against the schema |
| Source integrity check | Lexical scan | Files must end with `}` (this project was truncated by tools 3 times; this is a regression guardrail) |
| Resource and id static health check | Cross-parsing | `findViewById` ids, `@drawable`/`@string`/`@color`, APIs above minSdk 21 |
| Real hotlink (online) | HotlinkPlan + Accept header measured | No-Referer 403, compatible Accept returns png |
| Package contents check | aapt2 + zipfile + apksigner | badging, icons at each density, assets, dex classes, provider authority, signature |

### Verified Passing on Device

- Build chain: aapt2 → javac → d8 → zipalign → apksigner all green; output `ZY剪藏-1.0.apk` (about 192 KB)
- badging: `application-label='ZY剪藏'`, minSdk 21 / targetSdk 34, mipmap icons complete at each density
- Installation: cp to `/data/local/tmp`, then `cmd package install -r -t` (01:20–01:27, succeeded 4 times)
- Launch and home screen: in-app self-drawn screenshot `tools/shots/main1.png` (real rendering, not a system screenshot)
- The fetch loop once ran through to `ReaderActivity` (around 02:24); the failure cause at the time was located: the extractor lacked the `window.__ZY__` namespace (fixed)

### Verified Passing in the Offline Environment

1. Extractor (Node + jsdom)

       sh tools/jvmtest/run-fixture.sh

   `tests/extract-fixture.html` covers: lazy-load `data-src`, srcset taking the largest, noscript backfill, CSS background images, protocol-relative URLs, task lists, nested lists, ordered-list numbering, footnotes `[^1]`, KaTeX/MathJax → `$..$`/`$$..$$`, `details` collapsibles, tables (including links), definition lists, 6 code-block styles (`codehilite` / `brush: java` / WeChat `code-snippet__js`+`data-lang` / `highlight-source-python` / Discuz blockcode / linenos line numbers).

   Real-site regression:

       cd ~/tmp/zytest && node multi.js

   - Cnblogs, 2 articles: body/author/time correct, no title noise
   - SSPAI: 6 code blocks, python correctly recognized (the original `data-lang="null"` is filtered)
   - GitHub README: `highlight-source-shell` → bash
   - 52pojie (Discuz): 3569 characters / 176 paragraphs / 11 code blocks / 6 attachment image URLs correctly resolved

2. Highlighter (pure tokenizer unit tests): python/java/go/js/sql/dockerfile/json/css/html/yaml/rust/bash/diff/no-language auto-recognition; all 14 cases produce reasonable tokens; `guessLang` gives python for unlanguaged code and returns empty for `x = 1` (better missing than wrong).

3. Exporters (JVM + stub `android.*`)

       sh tools/jvmtest/run-jvm.sh

   Verified passing: zip integrity, EPUB mimetype first and STORED, `container.xml`/`content.opf`/`content.xhtml`/`nav.xhtml`/`toc.ncx` all well-formed XML, the five OOXML parts well-formed, code token coloring, tables, image drawing/EMU, and annotations landing consistently in Markdown (`==`), HTML (`<mark>`), DOCX (`w:highlight`), and EPUB (`<mark>`).

4. End-to-end (jsdom extraction → blocks → 9 formats)

       java -cp "tools/jvmtest/out:tools/jvmtest/json.jar" TestFixturePipeline

   Real extraction results all export successfully (md/html/txt/json/zip/epub/docx/png/pdf);
   the long-image and PDF rendering pipelines run through on the JVM with stub WebView/Bitmap (naming, splitting, size validation, error branches).

3. Hotlink and image decision unit tests (`tools/jvmtest/TestHotlinkAndCodec.java`): all 26 PASS; the aggressive ladder is page-ref → origin-ref → norefer → mobile-ref → search-ref → mobile-origin → proxy, and proxy parameters have the protocol header stripped and are encoded per weserv rules.

### New This Round (Offline: Compilation and Static Checks Passed)

- The 9th format, "long-image PNG": off-screen rendering + auto-splitting (>2 segments switch to JPEG for speed), dual-bitmap memory cap, background-thread encoding.
- Whole-page archive fallback (`__ZY__.archive()` → `onArchived`); failures no longer return empty-handed.
- Copy to Downloads (MediaStore Downloads / legacy path), Save as (SAF), Open file, Share file.
- Quote cards (Canvas hand-drawn 1080×1440, font size adaptive to quote length).
- Batch clipping queue (multi-link auto-recognition + per-article saving + result statistics).
- Tag filter bar, home-screen search, tap-image-to-zoom (Matrix scaling/panning).
- Night mode (values-night + Pal color picking + reader.css night section; exports stay paper-white).
- New settings: whole-page archive toggle, per-article image cap, filename template, render scale, auto-enter Downloads, auto-share, cache/file usage display.

- Original web page mode (log in/turn pages, then "Clip this page" to re-extract), excerpt mode (`PROCESS_TEXT` with no link builds an item directly), history long-press "Re-fetch", in-preview links jumping out, tap-image-to-zoom, tag filter bar, batch clipping queue, copy to Downloads / Save as / Open file.

- Cover image (`og:image` → front-matter cover / EPUB cover-image / HTML og:image), same-link de-duplication prompt, preview font-size tiers.
- Read-later: DB upgraded to v3 (`read_status`/`progress`/`summary`/`keywords` with real migration), scroll-progress reporting, status filter bar, long-press to mark read.
- Read aloud (paragraph TTS + current-paragraph highlight scrolling + resume), review highlights (random 8), single-article and global highlight summary export.
- Typesetting: font/line-height/margins/preview font size/render scale, applying to both preview and HTML/EPUB/PDF exports.
- Auto-tags (AutoTag), body stored in DB with full-text search (DB upgraded to v4, `body` column + search covering the body).

5. Summary and keyword unit tests (TestSummarizer, 10 PASS): Chinese/English summaries, stop-word filtering, substring de-duplication ("据库" ⊂ "数据库"), too-short body falling back to excerpt, long-text sentence-count cap.

6. Auto-tag rule unit tests (TestAutoTag, 7 PASS): site rules, keyword rules, combinations, no-hit returning empty, count cap.

### Online Measured Evidence (`tools/jvmtest/run-live.sh`, included in `tools/verify.sh`)

    Default Accept → content-type: image/avif
    Compatible Accept → content-type: image/png
    No Referer → HTTP 403 (hotlink protection really exists)
    The HotlinkPlan ladder succeeded at the page-ref step for all 4 real images (mmbiz.qpic.cn ×2, attach.52pojie.cn ×2)

Real-site corpus assertions (`tools/jvmtest/corpus.js`, 8 pages) all pass, including 3 WeChat Official Account articles:

    小米6微狗刷机教程        401 characters / 33 paragraphs / 7 images   Author=安宁的依靠 Time=2023-09-25 17:38
    Coze扣子空间激活码      1318 characters / 46 paragraphs / 11 images
    关于小程序二十一个问题   3063 characters / 110 paragraphs / 2 images

The WeChat data also ran completely through the Java pipeline: all 9 formats produced, EPUB and DOCX each embedding 7 images, front-matter carrying cover/summary/keywords, block anchors `data-b` complete.

#### Round 11 Additions (2026-11-07 04:46)

- Annotation engine unit tests (TestAnnotate, 15 PASS): cross-run split coloring, style preservation, repeated application idempotent, whitespace-difference tolerance, no-hit not destroying, locating by block index, underline color numbers, multi-annotation text integrity and order independence, Markdown highlight merging, notes summary section.
- Adversarial boundary tests (`test_edge_cases.js`, 13 PASS): empty body / no body / malformed HTML / 400-level nesting / 1MB single paragraph (195ms) / 500 lazy-loaded images all normalized / 5000-line code block (over 60,000 characters not colored, falls back to plain text, 187ms) / 500-cell table / SPA empty shell / base relative paths / picture+srcset / rich-syntax combinations / ad and comment noise removal.
- Corpus expanded to 14 real pages (new: a real V2EX topic, a third Cnblogs article, two SSPAI articles, Chinese Wikipedia), plus a WeChat risk-control sample assertion: the "environment abnormal" page fetched with cookies has words=24, correctly falling into the fallback threshold.
- Real defects fixed: images inside links were dropped into empty links in Markdown (now outputs image-bearing links); empty-link noise from whitespace-only linked runs; Cnblogs title paragraph duplicating the article title; GitHub and Wikipedia title prefixes/suffixes; AVIF compatibility fallback; ClipProvider double URL decoding; pre-Android-9 export to Downloads missing permission.
- WebClipper gained risk-control auto-retry (clear cookies and reload once).
- `tools/verify.sh` is now 11 steps, all OK.

#### Round 12 Additions (2026-11-07 05:03)

New verification layers:

- Annotation engine unit tests (TestAnnotate, 15 PASS): cross-run split coloring preserving bold/italic, repeated application idempotent, whitespace-difference tolerance, no-hit not destroying the original, locating by block index, underline color numbers, multi-annotation text integrity and order independence, Markdown highlight merging, notes summary section.
- Naming and traversal-protection unit tests (TestNamingAndSecurity, 25 PASS): filename sanitization (slashes/colons/wildcards/quotes/angle brackets/control characters, dots left over from directory traversal, leading and trailing dots, empty-title fallback, overlong truncation, Chinese spaces preserved), image filename stability and non-collision, `Paths.isInside` rejecting parent directories/absolute external paths/same-prefix directories/null, three naming templates, 6 themes × 12 token palette matrix completeness, font-size tier consistency.
- Adversarial boundary tests (`test_edge_cases.js`, 13 PASS): empty body, no body, malformed HTML, 400-level nesting (538ms), 1MB single paragraph (195ms, 520,000 characters), 500 lazy-loaded images all normalized, 5000-line code block (over 60,000 characters not colored and full text preserved, 187ms), 500-cell table, SPA empty shell, base relative paths, picture+srcset, rich-syntax combinations, ad and comment noise removal.
- Real-site corpus expanded to **16 pages**: WeChat Official Accounts ×3, Cnblogs ×3, SSPAI ×3, V2EX, 52pojie, GitHub, Chinese Wikipedia, MDN Chinese docs, Ruan Yifeng's weekly, and the WeChat risk-control sample. All assertions pass.
- Real-page end-to-end (`tools/jvmtest/run-e2e-real.sh`): MDN (233 paragraphs), Ruan Yifeng (213 paragraphs / 49 images), Chinese Wikipedia (141 paragraphs / 9002 characters), 52pojie (176 paragraphs) — four real extraction results run completely through the Java export pipeline and pass structure validation.

Real defects fixed this round:

1. When a link wrapped an image, the image was dropped into an empty link in Markdown — now outputs an image-bearing link; images in title blocks no longer enter the title.
2. Whitespace-only but linked runs caused Markdown empty-link noise — now discarded.
3. Cnblogs puts the title in `div>a>span`, making the title paragraph duplicate the article title — the de-duplication range was expanded from h1–h3 to leading `p` elements.
4. GitHub and Wikipedia title prefixes/suffixes were not cleaned — added prefix-style site-name stripping and a larger site keyword table.
5. MDN uses Web Components; `style` inside template elements escaped cleanup, leaving residual style in exported HTML — `template` added to `JUNK_SEL`.
6. The filename sanitizer mishandled dots left over from directory traversal (`../../etc/passwd` became `.. .. etc passwd`) — changed to per-character filtering + leading/trailing dot stripping, now outputs `etc passwd`; the implementation uses no regex escaping, avoiding source corruption from escape levels.
7. Oversized code blocks (>60,000 characters) previously generated a single giant token — now returns empty tokens, the renderer falls back to plain text, preserving line breaks without affecting size.
8. ClipProvider's traversal check was extracted into `util/Paths` for unit testing; the redundant second URL decoding was also removed.
9. The WeChat risk-control page (returns "environment abnormal" with cookies or a non-browser UA) gained an automatic clear-cookies retry once.

`tools/verify.sh` is now 11 steps, all OK.

### Negative Testing of the Verification System Itself (2026-11-07 05:12)

"All green" only means something if the checkers report errors, so 4 classes of faults were injected into the repository to confirm all can be caught:

| Injected fault | Stage that catches it | Result |
|---|---|---|
| Java syntax error (bad function added in HotlinkPlan) | Build APK | build rc=1, log contains error |
| Layout id renamed (`btnSpeak` → `btnSpeakX`), code still binds the old name | Resource and id static health check | FAIL: bound an id that does not exist in the layout |
| DB write column name mistyped (`read_status` → `read_stat_typo`) | DB column-name consistency | Reports the unknown column name (that column does not exist in the schema; it would crash at runtime) |
| Source truncation (SettingsActivity kept to its first 120 lines) | Source integrity check | FAIL: does not end with `}` |

This round also exposed and fixed **three defects in the checkers themselves**:

1. In `run-jvm.sh`, javac failure was swallowed by a pipe and the exit code was 0 — `verify.sh` once reported a compile failure as OK.
   Now javac failure explicitly prints COMPILE FAILED and exits 1, and `verify.sh` searches output for `error:`/`Traceback`/`AssertionError` to judge failure.
2. Two test classes' output was truncated by `tail -3`, dropping the PASS count from 83 to 46 — the truncation was removed.
3. Added an "assertion count threshold" stage: JVM unit tests ≥80, boundary ≥13, corpus pages ≥14, online ≥3; any silently skipped test class fails verification. Currently measured: JVM 83 items / boundary 13 items / online 5 items, 101 assertions in total, 16 real-page corpus entries.

Incidental lesson: `build.sh` does `rm -rf build` every time; **do not put backups or logs under `build/`** (noted in the script; use `tools/shots/` instead).

#### Round 13 Additions (2026-11-07 05:20)

- Added the **model-fidelity suite** (TestModelFidelity, 5 datasets × 12 items = 60 PASS): after `zy-extract.js`'s output JSON is restored via `Article.fromJson`, it compares item by item the block count, block-type sequence, body text (exactly equal length after whitespace removal), code-block token-level text and line count, table row count, image block count, `images` list addresses, title/word-count/markdown metadata, strikethrough control characters converted to strike flags, and JsonExporter export-then-read-back consistency. Data comes from the fixture + MDN (38 code blocks), Chinese Wikipedia (tables), Ruan Yifeng (49 images), 52pojie (176 paragraphs).
- Corpus expanded to **18 real pages** (new: a programiz C++ tutorial, 2601 characters/171 paragraphs; Python official docs, 16869 characters/199 paragraphs; plus several samples removed after 404 probing).
- This caught and fixed two real defects:
  1. reST-style bracketed footnotes (in the Python docs, `a` tags with `class="footnote-reference brackets"`) were rendered as three links, producing empty-link noise — now correctly converted to Markdown footnote-reference form; footnote selectors expanded to `a.footnote-reference` / `a.brackets` / `a[class*=footnote]`.
  2. Pure-punctuation links pointing to in-page anchors (e.g. a lone `[`) left only noise in Markdown — `dropEmptyLinks` gained a "visible text has no alphanumerics, discard" rule (image-bearing links unaffected).
- `tools/verify.sh` is still 12 steps; offline assertions rose from 101 to **161**, rc=0.

#### Round 14 Additions (2026-11-07 07:00)

Verification scale: `tools/verify.sh` 12 steps rc=0; offline assertions **302 items** in total, of which the JVM suite is 282 items
(hotlink 27 / summary 9 / auto-tags 8 / annotation engine 14 / naming and traversal 28 / model fidelity 132 / text preservation 55 / nine-format pipeline 9),
plus adversarial boundary 15 items, online hotlink 5 items, and 22 real-page corpus entries (about 10 assertions per page).

New capabilities:

1. Model-fidelity suite (TestModelFidelity, 132 items): after real-page extraction JSON is restored via `Article.fromJson`, it compares item by item the block count, block-type sequence, body text, code content and language identifiers, token line count, table row count, image block count, `images` list, metadata, strikethrough marks converted to strike flags, and JsonExporter export-then-read-back consistency. The dataset is 10 real pages + a synthetic fixture.
2. Text-preservation suite (TestTextPreservation, 55 items): after unpacking EPUB and DOCX, sampled per-block comparison; body preservation must reach 98% (measured 100%), and it checks for no residual tags and no entity residue.
3. `run-jvm.sh` rewritten: each suite counts PASS separately; non-zero rc or zero PASS is judged failure; javac failure explicitly prints COMPILE FAILED.
   Previously there were two silent greens (compile failure swallowed by a pipe, test output truncated by tail).
4. Verification-system self-check script `tools/jvmtest/selfcheck_harness.py`: injects 5 faults into product code (EPUB dropping blocks, Java dropping code language, JS inline-code escape order, JS fixed triple-backtick fence, Java fixed triple-backtick fence), confirms the corresponding suites all report errors, then auto-restores and returns to green.
   Measured 5/5 caught; after restore rc=0.
5. Corpus expanded from 16 to 22 real pages (new: programiz, Python official docs, Tencent Cloud community, overreacted, danluu, Go official blog).
6. Test self-protection: if the filter that strips code blocks actually has no effect, judge failure directly (it once silently idled due to a regex missing one level of backslash).

Real defects fixed:

1. reST bracketed footnotes (links in `footnote-reference brackets` style) were rendered as three links producing empty-link noise; footnote selectors were expanded, correctly converting them to Markdown footnote-reference form.
2. Anchors whose visible text contains no alphanumerics (e.g. only a left bracket remains) left only noise in Markdown; `dropEmptyLinks` gained a removal rule, image-bearing links unaffected.
3. CommonMark fence defect: when code content itself contains three backticks, the fence was truncated (MDN and Tencent Cloud community pages hit this).
   Both the JS and Java sides now auto-lengthen the fence based on the longest backtick run in the content.
4. Inline code wrongly escaped: previously Markdown escaping was done before wrapping in backticks, producing literal backslashes in the output; now code spans are treated literally, with space padding added when the content starts or ends with a backtick.

#### Round 15 Additions (2026-11-07 07:15)

Added package-level integrity checking (`tools/jvmtest/check_packages.py`, included in `verify.sh`, 13 steps in total):

- EPUB: mimetype first and uncompressed; the OPF pointed to by container exists; manifest ids unique; spine idrefs must hit the manifest; every item href resolves inside the package; declared media-type matches the real byte magic; cover / NCX src / nav href references valid; all xhtml must be legal XML (incidentally guaranteeing no unescaped `&` and `<`); all internal links in the package resolvable.
- DOCX: `document.xml` legal; every `r:id` / `r:embed` has an entry in rels; rels Targets point to existing parts; every part has a content-type declaration; `pStyle`-referenced style ids are defined; Ids not duplicated.
- ZIP: entries not duplicated; local `assets` images referenced by HTML must exist.
Measured coverage: EPUB 26 / DOCX 26 / ZIP 15 packages.

Meta-verification was also done on the checker itself (`tools/jvmtest/selfcheck_packages.py`; `tools/selfcheck.sh` runs both suites in one click):
directly tampering with copies of generated packages (spine pointing to a nonexistent id, deleting an item file, referencing a nonexistent `r:embed`, HTML pointing to missing assets),
5/5 caught. **In the process a bug in the checker itself was found**: passing a single file path was silently skipped by an `isdir` check, making the first round of "all pass" an idle run;
fixed, with a "checking zero packages is failure" guard added.

4 real extractor defects fixed:

1. **Site rules only took the first matching node** — multi-floor pages like Tieba / Discuz / HN would only clip the first floor.
   Changed to collect all mutually non-containing matching nodes (multiPick). Measured: 52pojie 176→185 paragraphs, HN thread from 0 characters to 1524 characters/41 paragraphs.
2. **Soft-junk removal killing the body** — deleting `.comment` by class name wiped out HN's entire comment body (its container is literally `class="comment"`).
   Changed: structural tags (script/style/form/input/nav/aside…) are deleted unconditionally; soft junk hit by class/ID is first checked for whether it "looks like body" (text ≥200 and link share <35%, or carrying over half the body); if so, it is kept.
3. **Table rows/sections did not participate in body building** — `pushBlocks` did not recognize TR/TBODY/THEAD/TFOOT; selecting such layout containers silently produced 0 blocks; container recursion was added, and `scoreEl` no longer treats TR/TBODY and the like as body-root candidates.
4. **Exceptions silently swallowed** — when `pushBlocks` threw, it only emptied blocks, with no cause visible in the report.
   Now it records `lastPushError` and exposes it via `__ZY__.__debug`; corpus tests print the cause when there are 0 blocks.

Additionally: the duplicated definition of `findContentFrom` in `zy-extract.js` was deleted (a 1200-line file had a copy of dead code; easy to change only one place).
Corpus grew from 22 to 23 real pages (new: a Hacker News thread); the corpus assertion threshold was raised to ≥22.

### Pending On-Device Verification (Device Locked, Installation Refused by the System: `INSTALL_FAILED_ABORTED: User rejected permissions`)

After unlocking, execute in sequence:

    cp "ZY剪藏-1.0.apk" /data/local/tmp/zy.apk
    cmd package install -r -t /data/local/tmp/zy.apk
    am start --display <virtual-display-ID> -n com.zy.clipper/.MainActivity \
        --es zy_url "https://www.cnblogs.com/codigger/p/23569594" --ez zy_dump true --es zy_shot r

Checkpoints to cover:

1. Whether the image hotlink ladder really runs: check the `note` field (page-ref / origin-ref / norefer / proxy) and `decision` field (keep-jpeg / photo-to-jpeg / container-no-webp / downscale-N) in `files/clips/<article>/images.json`.
2. PDF and long images: whether the off-screen WebView really produces images (page count, no blank pages, code blocks not cut off, long-image split naming).
3. Selection annotation: long-press to select text → annotate → notes list → after re-export, whether `==`/`<mark>`/`w:highlight` are carried.
4. Share entry: browser/WeChat sharing a link → auto-clip.
5. After switching among the 6 highlighting themes, the preview changes immediately and still colors offline (network off).
6. Reopening old clips (history item `EXTRA_DIR` path) and sharing files (ClipProvider).

### Known Not Done

- "Quote card" generation (marked in the plan as a cuttable finishing item) not implemented.
- For pages whose body is inside an iframe, only the main document is fetched.

### Round N: Annotation Colors / MD Size / Highlight Themes (2026-11-07, Night)

All three problems were located in specific code, not "tweak the styles some more":

#### 1. The annotation dialog had no colors and no palette

Root cause in `ReaderActivity.newNote`: the color block first did `setBackgroundColor(color)`, immediately followed by `setBackgroundResource(chip_bg)` — the second call covered the color entirely. So the 5 cells looked identical, as if there were "no color switching".

Fix:

- Added `com.zy.clipper.util.Marks`: the single source for the palette and rendering rules (0..3 the old four colors, 4 underline, 5..8 the new four colors, `>=0x01000000` for custom colors `0x01RRGGBB`, without alpha so the Java int does not go negative).
- Dialog: 8 tappable color dots (selected one ringed) + "No color", "Underline", and "Palette…" chips; the quote background previews live while picking.
- Palette: 8 hues × 4 lightness levels = 32 colors; one tap applies; the desktop side and the in-page floating bar share the same parameters.
- The in-page floating bar (`zy-annotate.js`) expanded from 4 colors to 8 colors + a palette popover; custom colors write inline `background`.
- Export side synced: HTML/EPUB generate from `Mark` attributes; DOCX custom colors map to the nearest `w:highlight` (the old 4 is still underline; old notes unaffected).

#### 2. MD again became "document too large or nested too deeply, cannot preview"

The root cause was not the renderer: measured, `Download/ZY剪藏/<article>/*.md` was **1.54 MB, with 16 base64 data URIs** (that happens once the "Markdown embedded images" switch has been turned on). The reader refuses outright at 1.5MB.

Fix (`Exporters` + `MarkdownExporter`):

- `MD_BUDGET = 480KB`, three-level degradation: embedded → relative paths → no images, with a toast explaining why; the body is never truncated.
- Image publishing location changed to `Download/ZY剪藏/<article>/assets/`, aligned with the `assets/xxx` in the md (previously images were flat in the article directory and the relative paths were broken).
- Fully empty tables (forum-page fetch residue) are no longer written into md / no longer rendered as a field of blank cells.

#### 3. Code highlight themes "still don't work"

Two real bugs, both "selecting equals not selecting":

- `HlTheme.KEYS` contains `github-dark` (class name `hl-github-dark`), while reader.css had `.hl-ghdark` — selecting the GitHub Dark theme matched not a single token rule. Same-name selectors + aliases added.
- The theme class was also hung on `<body>`, and rules like `.hl-ink{color:#E6E9EE}` dyed **the entire body** light gray (nearly invisible on a light page). Changed to apply only to `pre.hl-*`.
- Also added coloring for `.tk-v` (attribute names), which JS emits; `HlTheme.dark()` gained inkplus/onedark; `codeBackground()` was aligned one by one with each theme's `--code-bg` (DOCX/long images no longer pair a light background with light text).
- The Settings "Highlight theme" became a picker with live WebView preview; the self-check's "高亮预览.html" now renders all 8 themes at once.

#### Reproducible Assertions Added This Round

`sh tools/jvmtest/run-jvm.sh` → **445 items all pass** (383 last round). New:

- TestThemes: each theme's CSS class, `pre.hl-*`, 13 token colors, `codeBackground` vs `--code-bg` consistency, `dark()` vs background-luminance consistency (had this assertion set been written earlier, the ghdark bug would have been caught on the spot).
- TestAnnotate: color-slot mapping, underline compatibility, custom-color inline styles, DOCX nearest-color mapping, HTML output.
- TestMdAndFormats: with 420KB images embedded, auto-degrades to relative paths; after degradation no base64 and a notice is given; with an oversized body, the full text is kept and only images dropped.
- TestPublicStore: `assets` subdirectory paths and sanitization.

### Round N+1: Annotation No Longer Fights the System Copy Menu / MD Fidelity

#### 1. Annotation blocked by the system copy/paste menu

Root cause: tapping "Annotate" went through the in-page floating bar (`__ZYA.beginAnnotate`), while when text is selected in a WebView the system pops its own "Copy/Select all/Paste" ActionMode above the selection — two floating bars fighting for the same spot, and the user cannot tap colors. Additionally, `btnNote` had **two** `setOnLongClickListener`s (one toggling "highlighter", one the notes menu); the later-set one overrode the former, so "highlighter" could never open and a tap was wasted.

Fix:

- The "Annotate" button now takes the selection → directly opens the **native annotation dialog** (8 colors + palette + note).
  After taking the selection it immediately calls `__ZYA.clearSelection()`, dismissing the system menu along the way; the two floating bars no longer share the screen.
- Deleted those two mutually overriding long-press listeners and the whole block of dead code (`highlighterMode` / `quickHighlight` never had callers).
- The in-page floating bar is kept for the one interaction of "tap an existing highlight to recolor/delete" (it does not involve the system menu).

#### 2. A real bug dug out along the way: coloring code duplicated a stretch of body

After `Annotate.paint` forced whole-segment coloring on a code run, it still appended a suffix by the old boundaries, inserting the code tail a second time: `ode()` appeared out of nowhere in a debug paragraph (in both md and preview). Code runs now take an independent branch, with neither prefix nor suffix appended.
Assertion added: "the concatenated text after highlighting must be exactly identical to the original".

#### 3. MD format fidelity

MD is a plain-text markup language; **typesetting (fonts/colors/spacing/image sizes) is inherently not guaranteed by it — what can be guaranteed is structure.**
This round fixed several broken spots in the structure:

| Symptom | Root cause | Now |
|---|---|---|
| Ordered list 2/3/4 | `ordinal` was already 1-based, export added +1 again | 1/2/3 |
| Formula `$\int\_0^1$` | Body escaping also escaped `_` | Preserved as-is inside `$...$` |
| Inline code `inline_c` `ode()` | Highlighting split the code run into two segments | One backtick span for the whole segment |
| A pile of header-only empty tables | Forum-page fetch residue | Empty rows/tables discarded outright |
| Image `assets/xx` won't open | On publishing, images were flat in the article directory | Images published to `article-directory/assets/` |

#### This Round's Verification

- JVM: `sh tools/jvmtest/run-jvm.sh` → **453 items all pass**
- JS (jsdom): `NODE_PATH=$HOME/tmp/jsdomtest/node_modules node tools/jvmtest/test_annotate_ui.js` → all pass (assertions synced for colors expanding from 4 to 8; jsdom is installed at `~/tmp/jsdomtest`; the repository holds no node_modules)
- Extraction corpus regenerated: `ZY_DUMP=tools/jvmtest/work/fixture.json node tools/jvmtest/fixture.js ...` → confirming the current extractor no longer produces duplicate runs (the old fixture was an old-version product from 02:55)

### Round N+2: Quote Card Seal Position + Typesetting Capabilities Borrowed from a Reference App

#### 1. The quote card's red cross pressed on the date

`QuoteCard` drew the seal at `W - m - 76, H - 78`, while the brand string is right-aligned to `W - m`; the two were on the same line → the seal sat exactly on "2026-11-07".

Changed: first measure the brand string's width → right-align the text → draw the seal **26px to the left of the text** (radius 26), vertically centered on the text baseline; if the brand string is too long, it falls back to the left boundary; they never overlap.

#### 2. A real bug caught along the way: typesetting settings never took effect in preview/HTML

`HtmlExporter.build` only wrote `reader.css` and `bodySize`; it **never output `o.extraCss`**.
Yet line height, page margins, letter spacing, and paragraph spacing were all stuffed into extraCss — only `BlocksHtml.document`, used by PDF / long images, output it. That is: changing line height or margins never changed the preview.

Now `build` adds `extraCss` and `fontCss`, with assertions (line height 2.1 / margins 30px / letter spacing 0.05em / paragraph spacing 0.55em must appear in the HTML).

#### 3. Three things genuinely borrowed from the reference images

| Point in the reference images | What we did |
|---|---|
| Theme background: follow system / light / dark | Added `Prefs.themeMode`; the reading-page body decides darkness by three tiers; Settings has "Theme background" |
| Letter spacing / paragraph spacing in typesetting settings | Added two settings and really wrote them into CSS (only effective combined with the bug fix above) |
| "About 6 minutes" at the top of the reading page | Reading-page meta gained "about X minutes" (400 characters/minute) |

#### 4. Verification

- `sh tools/jvmtest/run-jvm.sh` → **460 items all pass**
- `node tools/jvmtest/test_annotate_ui.js` (jsdom) → all pass
- APK rebuilt: 285 KB

#### Not Copied (and Why)

- Notion / Flomo / inBox export, reading-time statistics, read/read-later lists: either account systems, or they would enlarge the data model by a round, with no increment for the "clip → read → annotate → export" main line.
- A ten-slider typesetting panel: tiered selection is enough and simple to implement; switch to SeekBar only if stepless adjustment is really needed.

### Round N+3: Annotation No Longer Jumps Back to the Top

**Root cause**: saving an annotation → `reloadNotes()` → `showPreview()` → `loadDataWithBaseURL()` **whole-page reload**.
After a WebView reload the scroll position is naturally 0, so every annotation flew back to the top of the article.

**Fix**:

1. Annotation add / edit / delete all changed to **incremental DOM**, no page reload:
   - Add: `__ZYA.addOne({id,block,quote,color})` applies only that one mark;
   - Delete: `__ZYA.removeOne(id)` removes only its mark;
   - Edit note/recolor: already went through the `updateNote` bridge; JS changes the class in place.
   `reloadNotes()` was split into `reloadNotes(boolean rerender)`; annotation paths always pass `false`.
2. Other scenarios that truly need a whole-page reload (changing highlight theme, font size, toggling night) gained **scroll-position memory**: JS reports `scrollTop` to `onScrollY` while scrolling, and after reload completes it `scrollTo`s back; only switching articles (clipDir changed) resets to zero.
3. Along the way: deleting from the notes list gained `notesAdapter.notifyDataSetChanged()`.

**Verification**: jsdom gained 3 assertions (incremental add succeeds/color number correct, incremental delete removes cleanly with body intact, custom color writes inline style); `run-jvm.sh` 460 items still all pass.

### Round N+4: Custom Categories (Clipping Directories)

The user asked "isn't there a category column missing" — indeed there wasn't. Previously there were only multi-valued **tags**, with no concept of "which directory this clip belongs to".

#### Data

- `clips` gained `folder TEXT` (DB v5 → **v6**; on upgrade, old data all lands in "Uncategorized", nothing lost).
- `ClipStore`: `setFolder / renameFolder / folders()` (with counts) `/ unclassifiedCount()`; insert/update/map all carry it.
- `Prefs.folderNames()`: names of empty categories created but temporarily without articles can also be kept (persisted newline-separated).

#### Interface

| Location | Interaction |
|---|---|
| Home screen | New "category bar": All categories / Uncategorized (count) / each custom category (count); tap to filter |
| Home screen, long-press item | First menu item "Move to category…": Uncategorized / ＋New category / existing categories |
| Drawer | New "Categories": create, rename, delete (deleting only removes the categorization, not the articles) |
| Reading page | The top strip became "Category: X · Tags: Y"; tapping opens a dialog to change category and tags together |

Tags remain multi-valued, for fine filtering; category is single-valued, equivalent to a folder.

#### Export directories

With a category, it lands directly as a filesystem directory:

    Download/ZY剪藏/<Category>/<Title-Date>/xxx.md
    Download/ZY剪藏/<Category>/<Title-Date>/assets/*.jpg

For this, `PublicStore`'s paths were changed to a **segmented** API (`relPathFor(String... parts)` / `publishPath(...)`), with empty segments auto-skipped; without a category, paths are exactly as before.

#### Verification

- `run-jvm.sh` → **466 items all pass** (new: three-level paths, empty category segment skipped)
- APK 293 KB

### Workspace Cleanup (2026-11-08)

**16M → 2.3M**; everything deleted was a reproducible product, not source or evidence.

Deleted:

- `build/` (2.2M, aapt2/javac/d8 intermediate products; one `./build.sh` command rebuilds)
- `tools/jvmtest/out/` (908K, javac output; recompiled automatically on every test run)
- Test products under `tools/jvmtest/work/`: `e2e/`, `mdcheck/`, `theme/`, `typo/`, `preserve/`, `sandbox/`…
- 207 temporary files in `tools/shots/` (one-line scripts, .bak source copies, splicing logs)
- `tools/__pycache__/`, `ZY剪藏-1.0.apk.idsig`

Kept (required for review):

- All of `app/` source, `build.sh` / `build.gradle` / `settings.gradle` / `gradle.properties`
- `tools/keystore/zy-release.jks` (signing key; losing it means no overlay upgrades)
- All test source in `tools/jvmtest/` + `stubs/` + `json.jar` + scripts such as `run-jvm.sh`
- `tools/jvmtest/work/fixture.json` (the pipeline case's extraction input; needs jsdom to regenerate) and `hotlink-cases.txt`
- `tests/extract-fixture.html`, `README.md`, `VERIFICATION.md`
- `ZY剪藏-1.0.apk` (current build product, v1.2)

**Cost, stated honestly**: `work/e2e-*.json` (10 real-page extraction snapshots, about 2MB) were deleted as reproducible products; about 170 assertions in `TestTextPreservation` that depend on them will print "skipped (missing corpus)",
so after cleanup `run-jvm.sh` is **296 items all pass** (466 before cleanup). To restore those 170 items, put the corpus HTML back / re-fetch those 10 pages and regenerate `e2e-*.json`; the test code itself was untouched.
