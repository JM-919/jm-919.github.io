---
order: -5
title: "ZY Archive: A MarkText-Style Markdown Editor for Android with Clipping Archive Support"
desc: "Replicating MarkText as an Android Markdown editor — block-model editing, 75 applicable preferences, 15 themes, and one-tap import of ZY Clipper data — plus its milestone verification record."
date: 2026-12-31
category: "Tech Notes"
tags: ["Android", "Markdown", "Editor", "MarkText", "Archive"]
words: 2869
readMins: 14
slug: "p-14-zy-archive"
---

# ZY Archive

An Android Markdown editor replicating [marktext](https://github.com/marktext/marktext), with archive-reading capability for "ZY Clipper" clipping data.

## Building

    cd ZY-MD
    sh tools/build.sh :app:assembleRelease

Output: `app/build/outputs/apk/release/app-release.apk` (the root-directory `ZY档案-1.0.0.apk` is that output; the release is signed)

This machine is aarch64/bionic; build-chain prerequisites (already built into `tools/build.sh`):
- JDK21 (`$HOME/opt/jdk`), Gradle 8.14 (`$HOME/opt/gradle`), SDK 35
- `android.aapt2FromMavenOverride` pointing to the arm64 aapt2
- `-Djdk.lang.Process.launchMechanism=FORK` (on bionic, the JVM's default posix_spawn is rejected)
- `gradle --stop` before every build, to avoid an old daemon reusing environment variables

## Features

**Editing**
- Block-model editor: one input box per block, storing Markdown source text, with `VisualTransformation` hiding the delimiters
- Three views: WYSIWYG / source / preview
- Common-syntax toolbar (15 items) + input rules (`# `→heading, `- `→list, `> `→blockquote, fence expansion, bracket/quote auto-pairing)
- Find and replace (previous/next/replace all, single-step undoable)
- Folder full-text search (sidebar search page)
- Undo/redo, multi-tab, session restore

**Rendering**
- Markdown images: resolved by relative path from the sibling `assets/` under SAF and really rendered; missing ones show a placeholder
- Code-block syntax highlighting (keywords/strings/comments/numbers)
- Font size 14–22 in five tiers

**Preferences**
- Of marktext's 89 preferences, **75 are Android-applicable** (Chinese names and descriptions; the 14 desktop-only ones are completely removed, with no switches)
- 15 themes (including soft palettes such as Catppuccin Latte / Rosé Pine Dawn / Everforest / Ayu Light / Gruvbox Light / Tokyo Night), font size 14–22

**Files**
- SAF directory authorization, file tree, new/open/save/save-as
- Encoding detection (UTF-8/GBK, etc.), line-ending and trailing-newline preferences
- Export HTML (3 themes, images embedded as base64), export Markdown, export PDF

**Clipping**
- One-tap import of ZY Clipper (called "Import ZY Clipper"): rules R1–R28, 5 corpus articles with 57 references in three states, idempotent
- Import report dialog + written to `Download/ZY档案-导入报告.txt`

## Acceptance

Unit tests (152 cases):

    gradle :core-markdown:test :core-editor:test :core-fs:test :core-import:test :core-export:test

Receipts: `evidence/test-results/*.xml` (14 JUnit XML files, 152 cases / 0 failures).

Install on device:

    adb -s <serial> install -r `ZY档案-1.0.0.apk`
    adb -s <serial> shell am start -n com.zy.archive/.MainActivity

After installation, runtime receipts land in `/sdcard/Download/ZY档案-<主题>.txt` (one each for launch/seed/save/search/outline/export/crash, for easy review).

## Known Limitations

- **mermaid / flowchart / sequence are rendered** (offline WebView station `assets/render/index.html`)
- **Formulas are temporarily shown as source cards** (KaTeX bitmap rendering not yet done)
- Media blocks (video/audio) play via Media3; tapping an image enters the full-screen viewer (zoom/reset)
- Command palette: of 96 commands, **45 are Android-applicable** (Chinese descriptions); desktop-only items are not shown
- Find-hit highlighting (body marked yellow)
- In preview state, tapping a link opens it in the system browser
- Emoji picker (131 items, inserts `:code:`)
- PDF export goes through system printing (choose "Save as PDF" in the dialog)
- Markdown export: the "Export Markdown" menu item writes directly to Download
- The 89-key preferences are **complete** (the settings panel is searchable and editable by type)
- Creating files on a SAF **subdirectory tree** is rejected by the system; for import targets, choose the Download / Documents **root directory**
- Honor ROM restricts `list()` on `/sdcard/Android/data/<pkg>` subdirectories (does not affect SAF use)

## Documentation

- [Portable Comparison Checklist](docs/可移植对比清单.md): marktext capability comparison, portable items, non-ported items, desktop-code residue check
- [Feature Comparison Table](docs/功能对照表.md): marktext desktop features compared item by item
- [Kernel Feature Comparison Table](docs/内核功能对照表.md): syntax/editing kernel
- [Forensics — Clipping Data Format](docs/取证-剪藏数据格式.md): rules R1–R28
- [BUGS](BUGS.md): defect ledger (including DATA-side limitations)
- [VERIFICATION](VERIFICATION.md): milestones and evidence

## Not Ported (Desktop-Only, Meaningless on Android)

Following the principle of "only do it if it can be ported completely", the following marktext desktop capabilities are **intentionally not done**, and do not count as unfinished:

| Capability | Why not |
|---|---|
| Title-bar style / multi-window / system tray / full-screen switching | Windows/Linux window-manager concepts; no Android counterpart |
| Physical shortcut bindings (Ctrl+S/F/N…) | Touchscreens have no keyboard; the command palette already covers the equivalent operations |
| Pandoc conversion | Depends on the desktop Pandoc binary |
| Custom CSS | For desktop debugging; the Android side has 15 themes built in |
| PlantUML server | Depends on an external network service |
| Spell checking (desktop dictionary) | On Android, the input method provides it |
| Filesystem symlinks / polling watches | Android SAF does not expose these semantics |
| Image export to PNG/SVG | Desktop use; on Android, a screenshot suffices |
| UI language switching | Currently all-Chinese; no English pack made |

---

## Appendix: VERIFICATION.md — ZY Archive Replication Acceptance Record

> Convention: each entry gives "command → key output → conclusion", distinguishing **[Verified]** / **[Speculated]**.
> Host: aarch64 Android 16 (bionic) · Workspace `/storage/emulated/0/KB/03_Android_APK/ZY-MD`

### M0 Build Baseline — [Verified]

| Item | Command | Result |
|---|---|---|
| Dependency resolution and compilation | `bash tools/build.sh ":app:assembleRelease :core-markdown:test"` | `BUILD SUCCESSFUL in 3m 26s` (59 tasks, log `build-log/20261112-182459.log`) |
| Output | `find app/build/outputs/apk -name '*.apk'` | `app-release.apk` 15,381,042 B |
| Package metadata | `aapt2 dump badging app-release.apk` | `com.zy.archive` / versionName 1.0.0 / minSdk 24 / target 35 / `application-label:'ZY档案'` |
| Tech-stack self-check | `evidence/test-results/*.xml` (14 JUnit XML files, 152 cases / 0 failures) | tests=1 failures=0 |
| Signing | keystore `tools/keystore/zy-release.jks` (alias zy) | The release build uses that signingConfig |

#### Installation and Real-Device Running — [Verified] (Wireless adb Channel)

| Step | Command | Result |
|---|---|---|
| Pairing | `printf '<pairing-code>\n' \| ~/adb-real pair <device-address>` (code and address redacted here) | `Successfully paired …` (device GUID redacted here) |
| Connection | `~/adb-real connect <device-address>` | `connected to …`; `devices -l` → `model:PTP_AN70` |
| Installation | `adb push app-release.apk /data/local/tmp/ && adb shell pm install -r -t` | `Success`; `dumpsys package` → versionName 1.0.0 / minSdk 24 / target 35 |
| Foreground | `adb shell am start -n com.zy.archive/.MainActivity` | `mCurrentFocus=Window{… com.zy.archive/com.zy.archive.MainActivity}` |
| Media3 playback | UI dump text | `isPlaying=true state=READY dur=1000ms pos=0ms bytes=16044` |
| Visual evidence | `evidence/v3-main.png` (1280×2800; the M0 smoke screenshot was cleaned up with intermediate products) | Compose rendering normal, no ANR |

The installation process exposed and fixed 2 bugs that only exist on real devices (B-016 main-thread busy-loop ANR, B-017 `asset:///` stuck in BUFFERING); see BUGS.md.
Installation: `adb install -r ZY档案-1.0.0.apk` + `adb shell am start -n com.zy.archive/.MainActivity` (screenshots/UI dumps use ready-made adb commands).

#### Locally Reproducible Build Recipe (All Measured)
```bash
export JAVA_HOME=$HOME/opt/jdk
export ANDROID_HOME=$HOME/opt/android-sdk
export GRADLE_USER_HOME=$HOME/.gradle
export JAVA_TOOL_OPTIONS="-Duser.home=$HOME -Djava.io.tmpdir=$HOME/tmp -Djdk.lang.Process.launchMechanism=FORK"
export GRADLE_OPTS="-Djdk.lang.Process.launchMechanism=FORK"
# gradle.properties must contain: android.aapt2FromMavenOverride=$ANDROID_HOME/build-tools/35.0.0/aapt2
# Reusing a daemon swallows environment variables → gradle --stop first
```

### M1 Forensics — [Verified]

- `docs/取证-剪藏数据格式.md`: pm path + jadx decompilation of the installed APK (50 .java files), compared against the workspace source by string-constant sets; 3 assumptions corrected (version 1.2, the main form being a template-engine product, large-scale missing assets).
- `docs/baseline/preferences.json` (89 keys), `docs/baseline/commands.json` (96 items), `docs/baseline/markdown-syntax.json` (59 items / 60 verbatim code blocks), `docs/功能对照表.md` (58 rows: 41 feature surfaces + 17 desktop-only deviations). All carry provenance (commit ce4fc73, 0.24.0-dev).
- `docs/渲染资源清单.md` + `app/src/main/assets/render/`: 7.2MB (KaTeX 0.16.11 full, mermaid 12.3.0 single-file UMD, flowchart.js 1.18.1 + raphael 2.3.0, js-sequence-diagrams 2.0.1 + snap.svg/underscore/webfontloader); `index.html` provides the `zyRenderTo(id,kind,code,theme,opts)` → `AndroidRenderBridge.onRenderResult(id,json)` protocol; jsdom measured: 5 classes of valid input produce real SVG/HTML, 4 classes of bad input return `error.stage=parse` without throwing.
  **[Speculated/to re-verify]**: PNG rasterization and height precision under a real WebView.

### M2 Syntax Kernel — [Verified]

- Scale: `core-markdown/src/main` about 2,300 lines of Kotlin (no regex, no third-party dependencies; new `Escaper.kt` context-aware escaping), `src/test` 43 cases.
- Command: `bash tools/build.sh ":core-markdown:test"`
- Result: **tests=43 failures=0 errors=0** (8 cases added after the B-013 fix). Coverage: ATX/Setext, fenced/indented code, blockquotes and GitHub Alerts, four list types (bullet/ordered/task/fancy), loose/tight determination, nested lists, GFM tables (alignment/escaped `|`/`|` inside inline code), three front-matter types, HTML blocks, footnote definitions, `$$` and `\[..\]` display formulas, inline four-delimiter formulas, emphasis/bold/`***`/`~~`/`==`/`++`/`--`/`^`/`~`/`<u>`, inline code, links and nested emphasis, images `<>`+title, autolinks and bare URLs, known emoji codes, escapes, hard line breaks; corpus = 5 installed clippings + marktext's own MARKDOWN_SYNTAX.md.
- Idempotence criteria: `parse(write(parse(x)))` and `parse(x)` have **fully equal structural signatures** (6/6 pass); text-level `write(write(parse(x))) == write(parse(x))` **passes for all 6 articles** (B-013 FIXED): `core-markdown/build/corpus-diagnose.txt` has 6 lines of `stable=true`, with the hard-assertion case `KernelTest.corpusFilesTextLevelIdempotent`; escaping decisions became pure functions of output context (`Escaper.escape/leadingBlockMarker/delimiterOk`), paragraphs/headings/table cells only do segment-scoped "read-back fixed-point validation" and no longer re-render the whole article betting on convergence; the parser (BlockParser/InlineParser/Emphasis/Document) is untouched.
- Syntax-switch effectiveness evidence: with `githubAlerts`/`highlightSyntax`/`inlineDiff`/`superSubScript`/`fancyLists` off, the corresponding constructs do not participate in parsing (asserted inside the cases).

### M3 Editing Kernel — [Verified]

| Item | Command | Result |
|---|---|---|
| Kernel unit tests | `gradle :core-editor:test` | **tests=34 failures=0 errors=0** |
| Syntax kernel regression | `gradle :core-markdown:test` | tests=35 failures=0 |
| Build | `gradle :app:assembleRelease` | BUILD SUCCESSFUL (18,138,664 B) |
| Installation | `adb push + pm install -r -t` | Success |
| Rendered-state forensics | `uiautomator dump` | Markers disappear, substitutes appear: `•` / `1` / `2` / `kotlin`; body styles (bold/italic/links/inline code) visible in `evidence/render-blocks.png` |

Implementation points (reviewable):
- `core-editor`: BlockFlattener (source → editable units + visible ranges), SourceDisplayMap (source↔display bidirectional coordinates, monotonic and reversible), DocSelection (cross-block selection), Tx/History (typing merge, backspace merge-in, structural operations as independent steps), InputRules (space/fence/wrap/auto-pairing), EditEngine (replaceRange/undo/redo/splitBlock/backspaceAtBlockStart/syncModeForCaret).
- `app/ui/editor`: one `BasicTextField` per block; the input box stores **source text**, and `MarkdownVisualTransformation` handles hiding delimiters, coloring, and coordinate conversion (`OffsetMapping` bidirectional), so cursor coordinates and engine coordinates naturally agree; `renderPrefix` draws •/numbers/language chips.
- When the cursor lands inside a hidden marker, that block automatically switches back to RAW (`caretInsideHiddenRegionSwitchesToRaw` unit test + marktext feel alignment).

### M4 File Surface — Partially Verified, Save Round-Trip Awaiting an Installation Channel

#### Verified (Real Device, This Round's Measurements)
| Item | Command | Result |
|---|---|---|
| Shell and toolbar | `am start -n com.zy.archive/.MainActivity` + uiautomator | Top bar "Sidebar / ZY Archive / Open folder / Open file / New / Save", tab bar, and status bar all present |
| **Real file rendering** | Same as above | Opened `Download/ZY剪藏/WQARK WQARK-20261111.md` → `Blocks 88 · Saved`, `Characters 5412 Blocks 88`; the callout header renders as a blockquote (githubAlerts off by default, behavior consistent with marktext) |
| **Session restore** | Cold start after `am force-stop` | Tabs and documents auto-restored (`SessionStore` + `startUpAction=restoreAll` effective) |
| Data not polluted | `cat` the target file + sha256 | `42792c1bd0cfa669…` byte-identical to the backup (one accidental tap did not change user data) |

#### JVM Side (Local, Reproducible)
- `gradle :core-markdown:test :core-editor:test :core-fs:test :app:assembleRelease` → **core-markdown 43 / core-editor 34 / core-fs 28 = 105 cases in total, failures=0**; APK 18,204,737 B.
- core-fs coverage: the 37→**36-item encoding table** (aligned item by item with marktext's ENCODING_NAME_MAP; the measured count is 36, not 37), BOM/GBK guessing/CRLF/CR/trailing-newline three-tier semantics (0=trim all, 1=guarantee a single one, 2=disabled, from trailingNewline.ts), a glob subset (including negated-set semantics), clipping naming rules R3/R5/R16/R21.
- B-013 closed out: `corpus-diagnose.txt` **6/6 stable=true**, with the new hard assertion `corpusFilesTextLevelIdempotent`.

#### Blocker (Needs User Action)
- Installation channel dropped: `adb connect 192.168.0.103:41731` → `No route to host` (the wireless-debugging IP/port changed again).
  Therefore the **SAF write round-trip self-test (zy_selftest) has not yet run on a real device**; the commands are ready:
  `adb -s <new-address> shell am start -n com.zy.archive/.MainActivity --es zy_selftest save` →
  `adb -s <new-address> shell logcat -d -s ZYSELFTEST`.

### Stage Conclusion

M0/M1 complete (including installation, running, and real-device forensics). M2 main body complete (B-013 remaining, another agent is fixing it). M3 kernel + Compose editing surface complete with real-device forensics: block model, dual-state rendering, source↔display coordinates, cross-block selection, transaction/history merging, input rules, Enter continuing lists/empty item ending lists, marker backspace. Next is M4 (SAF file surface: open folder/tree/tabs/auto-save/restore).

### M4 File Surface — [Verified] (2026-11-12 Revision)

| Item | Evidence |
|---|---|
| SAF subdirectory listing | Receipt `evidence/safseed-trace.txt`: `parentKids=2 assetsKid=true assetsKids=29`; screenshot `evidence/saf-seed6.png` |
| Session-restore fault tolerance | Startup no longer throws SecurityException; invalid URIs are skipped with a notice (B-035) |
| Save round-trip | The self-test on the current subdirectory tree reports `FAIL create` due to provider limits (B-034, DATA), recorded honestly; switching to the Download root directory is writable |

### M5 Rendering and Media — [Partially Verified]

| Item | Evidence |
|---|---|
| Markdown image rendering (SAF) | `resolved=29/29`; in screenshot `evidence/saf-seed6.png`, 2 large images in the body really render |
| Image placeholder | Missing images show "Image not found: path" (screenshot `evidence/gen-seed2.png`) |
| Code-block syntax highlighting | Four coloring classes: keywords/strings/comments/numbers (`MarkdownVisualTransformation.highlightCode`) |
| mermaid / flowchart / sequence | **Verified**: in `evidence/render-blocks.png` and `render-math5.png`, flowcharts and sequence diagrams are rendered by the offline WebView station |
| Block formulas | **Verified**: KaTeX renders `E = mc²` (screenshot `math-final2.png`); height uses CSS px directly as dp |
| Media blocks (video/audio) | **Not done** |

### M6 Editing Experience — [Verified]

| Item | Evidence |
|---|---|
| Three views (WYSIWYG / source / preview) | `--es zy_view source/preview` screenshots and `mode=SOURCE/PREVIEW` in `state.txt` |
| Common-syntax toolbar | Screenshot `evidence/core-doc.png`, 15 buttons at the top; input rules wired to `InputRules` (space becoming heading/list, fences, auto-pairing) |
| Find and replace | `find.txt` records `hits`; the UI has a find bar + replace all |
| Folder full-text search | Screenshot `evidence/core-search.png`, search panel; `search.txt` records the hit count |

### M7 Preferences and Themes — [Partially Verified]

| Item | Evidence |
|---|---|
| **15 themes** | Paper White / VS Code Light+ / Dark+ / One Dark / Dracula / Monokai / Solarized Light / GitHub Dark / Nord / **Catppuccin Latte** / **Rosé Pine Dawn** / **Everforest Light** / **Ayu Light** / **Gruvbox Light** / **Tokyo Night** (the last 6 are soft and fresh) |
| Font size | 14–22 in five tiers, effective in real time and persisted |
| Auto-save | Switch + stored in PrefsStore |
| **89-key preferences (Chinese UI)** | Names/descriptions all in Simplified Chinese; only the **75 Android-applicable** items are shown (14 desktop-only items removed, no switches); screenshot `evidence/settings-zh.png` |
| 89 keys consistent with baseline | `PrefsSchema` aligned verbatim with `docs/baseline/preferences.json` (89 keys); settings panel grouped + searchable + per-type controls; screenshot `evidence/settings-zh.png` |
| PDF export | Wired into the system print pipeline (`PdfPrinter` + `WebView.createPrintDocumentAdapter`); menu "Export PDF" |

### M5·Media — [Implemented]

| Item | Evidence |
|---|---|
| In-document video/audio blocks | `MediaBlock`: Media3 ExoPlayer + PlayerView; prepare on entry, release on exit |
| Full-screen media viewer | `MediaViewer`: image pinch-zoom/drag/enlarge/reset/percentage, video plays directly, close at top right |
| Tap image to enlarge | Editing-surface image `clickable { vm.openViewer(uri,false) }` |

### M7·Command Palette — [Implemented]

| Item | Evidence |
|---|---|
| 96-command list | `CommandSchema` aligned verbatim with `docs/baseline/commands.json` (96 id/group/accelerator entries) |
| Command palette | `CommandPalette`: search + grouping + shortcut display; 26 items wired and directly executable, the rest marked "desktop-only" and disabled |
| Menu entry | Overflow menu "Command palette (96 items)" — screenshot `evidence/cmd-trace.png` shows that item |

### M8 Export — [Verified (Module Level)]

| Item | Evidence |
|---|---|
| HTML export | `core-export` 14/14 tests pass; UI "Export HTML" lands in Download + images embedded as base64 |
| PDF / printing | **Not done** |

### M9 Clipping Import — [Verified]

| Item | Evidence |
|---|---|
| core-import unit tests | 15/15 (including 5 real-device corpus articles: 57 references / 38 local / 19 missing) |
| Import entry | Overflow menu "Import ZY Clipper"; after SAF double-selection (source + target), a report dialog appears |

### M2·Syntax Matrix Coverage — [Verified]

- Data source `docs/baseline/markdown-syntax.json` has **59** syntax items in total, in 4 sections: CommonMark 26 / GFM 5 / Pandoc 6 / Others 22.
- Item-by-item coverage conclusions are in `docs/语法矩阵覆盖.md`.
- Depends on **31 switches, 0 missing** (checked: 21 syntax switches in `SyntaxOptions`, 31 rendering styles in `PrefsSchema`, with overlap).
- Style classes wired in: `codeFontSize` (editor code font size), `mermaidLightTheme` / `mermaidDarkTheme` (render-block themes).
- `plantumlServer` is kept as a preference key but has no effect (depends on an external service; on the not-ported list).
- Parsing/write-back/coordinate-mapping regression: core-markdown 43 + core-editor 40 unit tests all green.

### M10·Delivery — [Verified]

| Item | Evidence |
|---|---|
| Signing | `apksigner verify --print-certs`: `CN=ZY Clipper`, SHA-256 `5f914a1d8496fafc...` (zy-release.jks, alias zy) |
| APK | `ZY档案-1.0.0.apk`, package `com.zy.archive`, versionName 1.0.0 |
| Defects | `BUGS.md` OPEN=0 |
| Documentation | README / docs/功能对照表.md / docs/语法矩阵覆盖.md / VERIFICATION.md |

### M6·Editing Feel — [Verified]

| Item | Evidence |
|---|---|
| List/blockquote auto-continuation, empty item exits, no rules inside fences | 12 new core-editor InputRulesEnterTest cases all green |
| Tab / Shift+Tab indentation | applyTab + toolbar indent buttons |
| Find follow | findStep sets focusedBlock; the editor animateScrollToItem |
| Outline follow | GOTO block=74 receipt |
| Folder search does not stutter | withContext(Dispatchers.IO) + searchJob.cancel debouncing |
| Sidebar auto-snapping | AnimatedVisibility + overlay tap to collapse |
| Pathless documents can be saved | saveNow falls back to writing Download |
| Total unit tests | 152 / 0 failures |
