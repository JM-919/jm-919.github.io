---
order: -18
title: "ZY Archive Engineering Deep-Dive: Bug Ledger, Text-Level Idempotence Design, MarkText Kernel/Feature Mapping, Clipping-Data Forensics (R1–R28), and the Offline Render Bundle"
desc: "Companion to the ZY Archive overview: the full defect ledger (B-001–B-049), the B-013 context-aware escaping design, marktext kernel and feature comparison tables, the forensic specification of ZY Clipper's on-disk format with importer rules R1–R28, portability checklist, syntax-matrix coverage, and the offline render-resource inventory with on-device re-verification."
date: 2026-12-31
category: "Tech Notes"
tags: ["Android", "Markdown", "Editor", "MarkText", "Forensics"]
words: 24663
readMins: 123
slug: "p-28-zy-md-engineering"
---

ZY Archive is an Android Markdown editor replicating [marktext](https://github.com/marktext/marktext), with archive-reading capability for "ZY Clipper" clipping data; the overview (building, features, acceptance, known limitations, and the milestone verification record) is already published separately, so this post is the engineering deep-dive: the defect ledger, verification pointers, and the seven design/forensics documents. Overview material repeated from the README is only sketched: block-model editing (one input per block storing Markdown source, `VisualTransformation` hiding delimiters), three views (WYSIWYG / source / preview), 75 of marktext's 89 preferences applicable on Android, 15 themes, SAF file handling, HTML/Markdown/PDF export, one-tap ZY Clipper import (rules R1–R28, 5 documents, 57 references in three states, idempotent), 152 unit tests, and deliberate non-ports of desktop-only capabilities (title-bar style/multi-window/tray, physical shortcut bindings, Pandoc, custom CSS, PlantUML server, desktop spell-check dictionaries, symlinks/polling watchers, PNG/SVG image export, UI language switching).

Build (aarch64/bionic): `cd ZY-MD && sh tools/build.sh :app:assembleRelease` → `app/build/outputs/apk/release/app-release.apk` (the root `ZY Archive-1.0.0.apk` is that artifact, release-signed). Prerequisites baked into `tools/build.sh`: JDK 21, Gradle 8.14, SDK 35, `android.aapt2FromMavenOverride` pointing at arm64 aapt2, `-Djdk.lang.Process.launchMechanism=FORK` (the JVM's default posix_spawn is rejected on bionic), and `gradle --stop` before every build so a stale daemon cannot swallow environment variables. Tests: `gradle :core-markdown:test :core-editor:test :core-fs:test :core-import:test :core-export:test` (152 cases; receipts in `evidence/test-results/*.xml`, 14 JUnit XML files, 152 / 0 failures). Install: `adb -s <serial> install -r ZY Archive-1.0.0.apk`, launch `com.zy.archive/.MainActivity`; runtime receipts land in `/sdcard/Download/ZY Archive-<topic>.txt` (launch/seed/save/search/outline/export/crash, one each).

## 1. Bug Ledger (BUGS.md)

Convention: each entry = symptom / root cause / fix / regression evidence. **Acceptance criterion: Open entries = 0.** Status marks: FIXED = fixed with regression evidence; OPEN = not closed; DATA = not this app's defect but affects acceptance. (The source file contains a duplicated block of entries B-001–B-037; they are listed once here. B-041/B-042 do not appear in the source.)

### 1.1 Build chain (M0)

- **B-001 AGP cannot execute aapt2 on aarch64/bionic · FIXED** — Symptom: fails before `packageRelease`; AGP tries to run the Maven-delivered x86_64 aapt2. Root cause: AGP defaults to `aapt2FromMaven`; only the SDK's aapt2 is an arm64 ELF (`od -j18 -N2` → `b700`). Fix: `gradle.properties` sets `android.aapt2FromMavenOverride=<SDK>/build-tools/35.0.0/aapt2`. Evidence: `BUILD SUCCESSFUL` after `build-log/20261112-182459.log`; APK exists.
- **B-002 JVM cannot fork a daemon (error=13 Permission denied) · FIXED** — Symptom: `A problem occurred starting process 'Gradle build daemon'`, stack in `ProcessImpl.forkAndExec`. Root cause: on this bionic host the JVM's default `posix_spawn` path is rejected; measured `launchMechanism=FORK/VFOR` works, `POSIX_SPAWN`/default always fails (three-way E.java comparison). Fix: `tools/build.sh` adds `-Djdk.lang.Process.launchMechanism=FORK` to both `GRADLE_OPTS` and `JAVA_TOOL_OPTIONS`.
- **B-003 Reusing an old daemon swallows new environment variables · FIXED** — Symptom: after changing JAVA_TOOL_OPTIONS it still reports `/data/.android`, and BUILD takes only 975ms. Fix: `tools/build.sh` runs `gradle --stop` first every time.
- **B-004 user.home=/data crashes AGP resolving the debug keystore path · FIXED** — Symptom: `AccessDeniedException: /data/.android` (`KeystoreHelper.defaultDebugKeystoreLocation`). Root cause: `-Duser.home` in `org.gradle.jvmargs` does not take effect for the daemon (measured); JVM default `user.home=/data`. Fix: `JAVA_TOOL_OPTIONS=-Duser.home=<HOME>` (HotSpot honors it for every spawned JVM).
- **B-005 Kotlin/Java JVM target mismatch + jvmToolchain(17) cannot find a JDK · FIXED** — Symptom 1: `Inconsistent JVM-target compatibility ... compileJava (17) and compileKotlin (21)`. Symptom 2: after switching to `jvmToolchain(17)`, `ToolchainProvisioningException: Cannot find a Java installation ... languageVersion=17` (only JDK 21 exists locally). Fix: `core-markdown` explicitly sets `kotlinOptions.jvmTarget = "17"`; no toolchain.

### 1.2 Syntax kernel (M2)

- **B-006 Inline matcher treats a "local index" as a "global index" → crash · FIXED** — Symptom: parsing marktext-syntax.md throws `StringIndexOutOfBoundsException: Index -23454 out of bounds for length 82`. Root cause: `matchGfmMath/matchDollarMath/matchEmoji` return a local end, but call sites wrote `i = x.end - off` (negative when off is large). Fix: uniformly `i = x.end`, node `end = off + x.end`. Evidence: `corpusDiagnose` no longer throws; `KernelTest.corpusFilesStableUnderRoundTrip` passes.
- **B-007 `***x***` not recognized as bold+italic · FIXED** — Root cause: the delimiter table ordered `**`→`*`, so the remaining `*` inside found no closing and became literal. Fix: Spec supports mark sets, preferring `***`/`___` (`strongEmAndTriple` passes).
- **B-008 Escaped characters flow back into emphasis matching · FIXED** — Symptom: `\*not italic\*` parsed as italic. Fix: escapes produce independent atomic nodes carrying `Mark.Escaped`, no longer pairing in stage B; the writer writes back `\`+literal.
- **B-009 Empty quote lines inside blockquotes lost → write-back not idempotent · FIXED** — Symptom: `> quote / > / > > nested` collapses to two lines on write-back. Fix: `BlockQuote.blankSeparated` records original blank lines; the writer re-inserts empty quote lines between child blocks.
- **B-010 Bare URLs written back as `[url](url)`, nesting one layer each time · FIXED** — Fix: autolinks with no title/marks write back as `<url>` (CommonMark autolink).
- **B-011 Nested list indentation double-accumulates · FIXED** — Symptom: `- A / - B /   - C` writes back with 4 spaces. Fix: child blocks always render at indent=0, then the parent item `reindent()`s by content column; `list()` no longer stacks its own indent.
- **B-012 Double/single-backslash inline math only recognized `[..]`, not `(..)` · FIXED** — Fix: `matchBackslashMath` supports 4 delimiter combinations, and math detection moves before escape handling.
- **B-013 Text-level idempotence under malformed delimiter noise · FIXED** — Symptom: of 6 corpus documents (5 on-device clips + marktext-syntax.md), 3 had `stable=false`: the GitHub-poisoning clip (continuous `**`, `****` forum noise in body, first diff @743), the WQARK clip (the `PAGE\_*` line, first diff @915), marktext-syntax.md (reference-style link `![Alt text][id]` first diff @5320, plus a fence indent @11980). Structural signatures were all equal (`corpusFilesStableUnderRoundTrip` always passed); only `write(write(parse(x))) != write(parse(x))` failed. Root causes (all on the write-back side; the parser was correct): 1. A `Mark.Escaped` node's text can be **multiple characters** (adjacent escape atoms merged by collapse); old code `bs + n.text` added **one** backslash for the whole string → re-read as "escaped `_`" + bare `*`, losing one layer per write-back round; 2. Delimiter **interiors** were still escaped → the `\*` in `**\*\*III. Statistics**` was extracted as an atom in stage A, fragmenting the inline span so `**…**` could no longer pair and the bold marks vanished next round, paragraph signatures never equal; 3. Convergence relied on a global gamble: `render()` first `forceEscape=false`, then `true`, re-rendering the whole document, and if neither was stable picking the "closer" one; 4. Two incidental byte drifts: `BlockParser.fence` strips up to "fence length" columns of indent from the body while the writer wrote it back verbatim (one layer less per round); inline code's CommonMark "pad spaces at both ends" added a layer per round on this parser (whose read side does not strip spaces). Fix (new `Escaper.kt` + rewritten inline/paragraph parts of `MarkdownWriter.kt`; BlockParser/InlineParser/Emphasis/Document untouched; design in §2): 1. Escape decisions become the pure function `Escaper.escape(literal, EscapeCtx, SyntaxOptions)`, judged per character by output context: line-start block markers (#{1,6}, `-`/`+`/`*` followed by space or line end, `>`, triple backticks, `~~~`, `\d+[.)] `, line-start `|`, `[^x]:`, standalone-line `+++`/`---`/`===`, `$$`, document-first-line `{…}`, escaping whole same-character runs together), boundaries with adjacent same-character runs (prev/next/tail), inline pairing possibilities (`~~`/`==`/`++`/`--`/`^~`/`$` math pairs/emoji codes/bare URLs), `|` inside table cells; no more global forced tier; 2. Delimiter interiors are never escaped; when `Escaper.delimiterOk` judges a pair unusable, switch families: content starting/ending with `*` gets wrapped in `__…__` (`****III. Statistics**` → `__**III. Statistics__`, bold preserved), and only if both families are unsafe degrade to literal text; 3. Escape atoms write one backslash per character; `paragraph()/heading()/cell()` run the "render → re-read → re-render must be byte-identical" fixed-point check **only on their own segment**, degrading to the LITERAL tier only if it fails — the whole document is never re-rendered; 4. Fence body lines starting with spaces get back the same columns as the written fence length; inline code pads spaces only when it starts/ends with a backtick; `www.x`-style autolinks write `<href>` (otherwise the bare domain in the label gets recognized again each round, B-010 family). Regression evidence: `bash tools/build.sh ":core-markdown:test"` → **tests=43 failures=0 errors=0**; `core-markdown/build/corpus-diagnose.txt` all 6 documents `stable=true`; new hard assertion `corpusFilesTextLevelIdempotent` (any non-idempotent document fails, printing the first diff context) + pure-function unit tests `escaperNeutralizesLineStartBlockMarkers`, `escaperLeavesHarmlessPunctuationAlone`, `escaperKeepsDelimiterInteriorRaw`, `delimiterChoiceSwitchesStarRunToUnderscoreRun`, `malformedDelimiterNoiseIsTextLevelIdempotent`, `escapedBackslashRunIsWrittenPerCharacter`, `indentedCodeLinesInsideFenceSurviveRoundTrip`; all 35 original cases still pass.

### 1.3 Real-device running (added after M0 install)

- **B-016 Main-thread busy loop triggers ANR · FIXED** — Symptom: after install the system pops "'ZY Archive' isn't responding. Close it?" Root cause: `LaunchedEffect { while (true) { status.value = status.value } }`, a self-loop with no suspension point monopolizing the main thread. Fix: `while (true) { delay(250); ... }`; re-verified, no ANR.
- **B-017 Media3 playing `asset:///` stuck in BUFFERING · FIXED** — Symptom: `isPlaying=false state=BUFFERING dur=0ms`, no onPlayerError callback (silent hang). Fix: audio sources land in `cacheDir` first, then play via `Uri.fromFile` (matching reality: document media are disk files anyway). Re-verified: UI text `isPlaying=true state=READY dur=1000ms pos=0ms bytes=16044`.

### 1.4 M3 editing kernel (all fixed this round)

- **B-018 Rendered state hides ordered-list numbers too · FIXED** — Symptom: on-device screenshot shows ordered items without numbers. Root cause: EditableBlock only had markerLength (hiding the whole "1. "), no "rendered substitute". Fix: new `renderPrefix` (bullet → •, ordered → number, task → checkbox, code → language name), UI draws the prefix with a Row. Regression: `orderedItemKeepsNumberAsPrefix`, `bulletItemRendersDot`; installed UI dump shows text="1"/"2"/"•".
- **B-019 Code blocks still show fence lines in rendered state · FIXED** — Symptom: ```kotlin and the closing fence visible when rendered. Fix: `codeUnit()` lists only "the body between fences" as the visible region; language name goes into renderPrefix. Regression: `codeFenceIsOneBlockAndOnlyBodyIsVisible`, `codeFenceHidesFenceLines` (hiddenLength == source length − body length).
- **B-020 EditableBlock parameter-order change misaligns positional arguments · FIXED** — Symptom: `Type mismatch: inferred type is Int but String was expected` (three construction sites). Fix: construction uniformly uses named arguments (adding fields later will not re-bite).
- **B-021 SpanStyle positional arguments mismatch · FIXED** — Symptom: `None of the following functions can be called with the arguments supplied` (`fontWeight` is 4th). Fix: `BlockStyles.styleOf` uses all named arguments.
- **B-022 Second ANR cause beyond the main-thread busy loop (eliminated with B-016) · FIXED** — The M0 smoke page's refresh loop keeps `delay(250)`; the editor page introduces no suspension-free loops.

### 1.5 M4 file surface

- **B-024 Two agents sharing one Gradle daemon interrupt each other · FIXED (workflow)** — Symptom: `Gradle build daemon has been stopped: stop command received`; compilation passed but packaging was swallowed. Root cause: `tools/build.sh` runs `gradle --stop` every time (for B-003's environment residue); concurrent tasks reap each other. Fix: build.sh gains a "if interrupted by concurrency, wait 20s and retry" loop; only one task runs Gradle at a time. Evidence: re-running `gradle :app:assembleRelease` → BUILD SUCCESSFUL in 11s.
- **B-025 Using screen taps for install evidence hits floating panels (false-pass risk) · FIXED (method)** — Symptom: after `input tap 1035 790`, uiautomator captured a chat window's text; the save test never touched the app under test; fortunately read-back verification found the file sha256 unchanged, so no misjudgment. Root cause: the floating panel's coverage overlaps the target app; the tap landed in another window and stole focus. Fix: install evidence switched to **intent-driven self-test**: `am start --es zy_selftest save` → `(data/SelfTest)` creates `_zyselftest/` temp files in the authorized SAF directory and runs "write → read back → modify → read back → clean up", results to logcat (tag ZYSELFTEST) + status bar; no more eyeball-coordinate taps. Incidental integration compile errors fixed alongside (B-026…B-030): `ActivityResultContracts.OpenDocumentTree` missing instance parentheses, `items` extension not imported, DataStore's `first()` is an extension function not callable as top-level, `Tab.uri` needs var, `delay(Int)` needs `toLong()`, `ifBlank { null }` type mismatch, duplicate `companion object` declaration.

### 1.6 Unclosed / data-side

- **B-014 Install channel · FIXED (closed after the user provided a wireless-debugging port)** — Channel: arm64 adb → `adb pair` (6-digit pairing code) → `adb connect` → `push` + `pm install -r -t` (host/port redacted here). Note: the `~/bin/adb` wrapper points at a no-longer-existing `$PREFIX/bin/adb.real`; the real binary is `~/adb-real`; the server must stay foreground with `-L tcp:5037 nodaemon server`. Install steps are fixed as `adb install -r` + `adb shell am start` (screenshots/UI dumps directly via adb). Old description kept: `pm install` via bash was blocked by SELinux on the fuse path; copying to /data/local/tmp and running `pm install` via Shizuku was refused by the privileged shell's dangerous-write check, and the app uid has no INSTALL_PACKAGES. Impact at the time: M0's "installable + UI evidence" unfinished; that round's acceptance rested on "APK produced + JVM unit tests + badging".
- **B-015 Clipping image references dangling at scale · DATA** — Forensics (§5) **[verified]**: the GitHub-poisoning article references 19 local assets, 1 exists on disk; the WQARK article's assets directory is empty; MediaStore row counts match disk ⇒ the loss happens at the clipper's "publish to shared storage" step. Impact and decision: the original "100% of image references resolvable/displayable" goal is unreachable. **Acceptance criterion revised**: the importer gives each reference a three-state verdict "local hit / fall back to remote URL / missing marker" and writes the three-state statistics into the import report; body text and existing images must have zero loss.

### 1.7 Test channel (M1 render-resource re-verification)

- **B-023 Re-verification driver mis-asserts math-class svg fields; first on-device run false-positive HAS-FAILS · FIXED** — Symptom: v1/v2 self-test drivers ran 11 cases on device via Via (system WebView kernel 156); title reported `ZYTEST DONE HAS-FAILS`; because Via intercepts both `fetch → http://127.0.0.1:8899` and same-origin `file://` XHR POST, per-case details could not be retrieved, briefly suggesting a kernel defect. Root cause: the driver asserted `svg>500 && png!=null` for the first 7 good inputs, but KaTeX output lives in the `html` field with **no svg element** ⇒ both math cases necessarily false; a test-tool defect, unrelated to the station under test (index.html). Fix: v5 driver asserts per kind (math→html>200; mermaid/flowchart/sequence→svg>500 and png non-zero; bad input→`stage:"parse"`), evidence channel switched to `document.title` encoding (reachable by uiautomator dump). Evidence: on-device title `ZY5:…FAILS=0#E` (11/11 pass; detail table in §7). Note (not a defect): Via (targetSdk 36) blocking network/file evidence channels is browser policy; the production RenderBlockWebView path uses `@JavascriptInterface onRenderResult`, unrelated to Via, and v3 measured that path reachable.

Archived hypothesis corrections:
- The installed ZY Clipper is **versionName 1.2 / versionCode 3**, not the 1.0 in the source Gradle (`build.sh:22` is the real build entry).
- Measured Markdown's main form is the **template-engine product** (`Template.preset(1)`, `useTemplateEngine` default true), not the built-in three templates; the importer must implement "callout header as main form + compatible with the three templates".

### 1.8 File/editing surface (M4–M9, 2026-11-12)

- **B-031 SAF child-document URIs lack tree context → all Markdown images fail to resolve · FIXED** — Symptom: opening a clipped md with 29 image references, UI shows "image not found" everywhere, receipt `resolved=0`. Root cause: `FileRepo.children()` / `MdImages.parentOf()` build child documents with `buildDocumentUri` / `buildChildDocumentsUri` without tree context; ExternalStorageProvider does not recognize permissions on such URIs and queries return empty. Fix: new `FileRepo.treeFor(uri)` (first recover from the URI's own `/tree/<id>/` segment, else match by authorized tree prefix); child queries/construction uniformly use `buildChildDocumentsUriUsingTree` / `buildDocumentUriUsingTree`. Evidence: receipt `evidence/safseed-trace.txt` → `resolved=29`; screenshot `evidence/saf-seed6.png` shows real images in the body.
- **B-032 children() only tries fromTreeUri for document URIs → subdirectories list empty · FIXED** — Symptom: tree root lists, subdirectories always return empty. Root cause: the fallback branch fixedly uses `DocumentFile.fromTreeUri`, necessarily null for document URIs. Fix: batch query first (no longer depending on whether lastPathSegment contains a colon); fallback chooses fromTreeUri / fromSingleUri by `isTreeUri`.
- **B-033 External-storage Android/data subdirectories cannot be readdir'd by the app · DATA** — Symptom: `dirOk=true` but `assetsCount=-1` (`File.list()` returns null). Note: Honor MagicOS restricts enumerating subdirectories of `/sdcard/Android/data/<pkg>/`; **the production path uses SAF and is unaffected**. Impact: only the "adb push seeds into an external directory" acceptance method; switched to program-generated images + SAF dual-path acceptance.
- **B-034 createDocument rejected on SAF subdirectory trees · DATA** — Symptom: self-test "mkdir unsupported" → falling back to root still `FAIL create (this authorization may be read-only)`. Note: ExternalStorageProvider restricts writes on "subdirectory trees"; import targets should be the Download / Documents **root**. Handling: import dialog and self-test report honestly, never fake PASS; root authorization writes fine.
- **B-035 Session restore races acceptance-seed opening · FIXED** — Symptom: after `--es zy_seed` the tab shows the previously restored document. Fix: skip `restoreOnStart` when launched with acceptance parameters.
- **B-036 Theme persistence overrides explicit parameters · FIXED** — Symptom: `--es zy_theme paper` still shows the last saved theme. Fix: after explicitly setting a theme, set `themeLocked`; `loadTheme()` no longer overrides.
- **B-037 Seven text buttons in the top bar crush the title · FIXED** — Symptom: title clipped, buttons overlapping. Fix: "4 icons + overflow menu", title `maxLines=1 + Ellipsis`, tab bar/syntax bar become horizontally scrolling LazyRows.
- **B-038 Block math KaTeX renders blank · FIXED** — Symptom: block math returns ok=true from the WebView station but the picture is blank. Root cause: `index.html` uses `width=device-width`, so KaTeX's returned CSS px are already viewport-scaled; the Kotlin side divided by density again, making height 1/2.75 of actual. Fix: use height directly as `heightPx.dp`, and set `useWideViewPort=true / loadWithOverviewMode=false`. Evidence: screenshot `evidence/math-final2.png` — block math renders `E = mc²`, with a mermaid flowchart (decision/yes/no) and sequence diagram (Alice→Bob) normal on the same page.
- **B-039 Command palette not visible in acceptance screenshot · FIXED** — Symptom: launching with `--es zy_cmd 1`, the screenshot shows the overflow menu, no palette. Root cause: acceptance did `force-stop` then immediately `am start`; the screenshot landed before the first frame; the palette itself is fine. Evidence: `cmd.txt` records `UI cmdOpen=true`; screenshot `evidence/cmd-trace.png` shows "96 commands · 96 hits" and the command list (Save marked Ctrl+S executable, Move/Rename/Print marked "desktop-only").
- **B-040 Image export duplicates "Save as" · FIXED (removed per user request)** — Symptom: image export needs offscreen WebView redraw, content blank (1x1 / pure background); "Save as .md" duplicates "Export Markdown". Handling: **delete the entire image-export chain** (`ImageExporter`, `exportImage`, `pendingExportImage`, `appDecorHost`, menu item, acceptance parameters); "Save as" merged into "Export Markdown", writing directly to Download. Evidence: final menu items in screenshot; `grep -r ImageExporter app/src` is empty.

### 1.9 Interaction fixes (2026-11-12, batch 2)

- **B-043 Find does not follow / outline does not follow · FIXED** — Symptom: tapping "next" changes the highlight but the view does not move; tapping an outline heading does nothing. Root causes: ① `findStep` only `setSelection`, **never sets focusedBlock**; ② `BlockList` **has no LazyListState**, no scroll listening at all (an earlier change never landed on disk). Fix: `focusedBlock = blk` in `findStep`; `BlockList` gains `rememberLazyListState()` + `LaunchedEffect(focusedBlock){ animateScrollToItem }`. Evidence: `evidence/outline-trace.txt` records `GOTO block=74` / `GOTO block=86`.
- **B-044 Folder search jank · FIXED** — Root cause: `runFolderSearch` did directory traversal + per-file reads inside `viewModelScope.launch` (main thread). Fix: whole search body in `withContext(Dispatchers.IO)`, plus `searchJob?.cancel()` debouncing (continuous input does not stack tasks).
- **B-045 Sidebar cannot auto-dock · FIXED** — Symptom: on narrow screens, after the sidebar overlay opens, tapping the body does not collapse it nor squeeze back. Fix: `AnimatedVisibility` slide in/out + translucent scrim on the body side; tapping the scrim collapses.
- **B-046 Pathless documents cannot be saved (data loss) · FIXED** — Symptom: text arriving via share/paste (`uri=null`) tapping save only prompts "use Save as", while Save-as had been merged into Export → **could never be saved**. Fix: `saveNow` with `uri==null` writes `Download/<name>` directly, sets `dirty=false`, `markSaved()`, writes receipt `SAVE-NOPATH`.
- **B-047 Search hits do not navigate · FIXED** — Fix: on hit tap, `pendingFind = searchQuery`; after `openUri` opens, automatically `toggleFind + updateFindQuery + findStep` to jump to the first hit.
- **B-048 File-tree cache never invalidates · FIXED** — Root cause: `childVersion` in `childrenOf` was an empty expression; the cache only cleared manually in `refreshDir`. Fix: add `cacheVersion` comparison; on version change, `childMap.clear()` wholesale.
- **B-049 Over-long source files truncated by read/write round-trips · FIXED (process)** — Symptom: `EditorViewModel.kt` repeatedly lost its tail after read→write round-trips (unclosed `/**`). Handling: that file is now edited surgically via Python; `Diff/diffOf/diffRange` restored, bracket depth=0.

## 2. B-013 Design: Context-Aware Escape Decisions (Text-Level Idempotence)

Scope: only **core-markdown's write-back side** changes (new Escaper.kt, rewritten inline/paragraph parts of MarkdownWriter.kt, regression cases in KernelTest). **BlockParser / InlineParser / Emphasis / Document are untouched, line for line**; the parser's external behavior is unchanged — which is why this document exists: to make clear "why convergence is possible without changing the parser".

### 2.1 The old implementation's three holes

| # | Hole | Direct consequence |
|---|---|---|
| 1 | A `Mark.Escaped` node's text may be **multiple characters** (adjacent escape atoms merged by InlineParser.collapse); old code `bs + n.text` added **one** backslash to the whole string | Source `PAGE\\_*` → written back `PAGE\\_*` (should be `PAGE\\_\\*`); next round reads "escaped `\_`" + bare `*` → one backslash layer lost per write-back |
| 2 | Delimiter **interiors** still fully escaped | The `\*` in `**\*\*III. Statistics**` is extracted as an atom in stage A, the inline span splits into 3 pieces, `**…**` can never pair again → bold marks vanish next round, structural signatures unequal, the paragraph can only fall back to the "no escape" version → never stable |
| 3 | Convergence by whole-document gamble: `render()` renders once with `forceEscape=false`, if unequal again with `true`, and if neither is stable compares which is "closer" | The whole document pays 2–4 full parses; and the criterion is a global switch, not where this text is actually written |

### 2.2 New model: one-shot forming + in-segment fixed-point check

```
MarkdownWriter.render(doc)          // renders once, no whole-document retry
  └ paragraph()/heading()/cell()
        renderStable(inline, ctx)
          1) AUTO  = inline(…, Ctx(level = AUTO))       // context-aware escaping
          2) Check: read this segment back as a standalone document, write it once more at the same tier → must be byte-identical
          3) Only if that fails, degrade to LITERAL (escape all ASCII punctuation + drop emphasis marks), check again
          4) If neither tier satisfies → use AUTO (the corpus hard assertion exposes the problem, never silently)
```

The check covers only **this segment** (a sentinel paragraph in front preserves the fact "is this segment on the document's first line"), therefore:
- the whole document is never retried, and there is no "repeated rendering gambling on convergence";
- if every segment is a fixed point, the whole document necessarily is (inter-block blank-line rules and block types are unchanged).

### 2.3 Escape decisions: Escaper (pure function, unit-testable)

`Escaper.escape(literal, EscapeCtx, SyntaxOptions)`, judged per character; input fully determines output:

- **Line-start block markers** (`EscapeCtx.lineStart / docStart`): `#`{1,6}+space, `-`/`+`/`*` followed by space or line end, `>`, triple backticks, `~~~`, `\d+[.)]` + space (escape the separator, not the digits), line-start `|` (the whole table row escapes), `[^x]:`, standalone-line `+++`/`---`/`===`/`***`/`___`, paired `$`, document-first-line `{…}`. Handling: **escape the whole same-character run together** — re-reading yields a string of escape atoms, and re-writing yields the same bytes.
- **Characters certain to be read away**: backslash, backtick, `*`, `_`, `[`, `]`; `<` (followed by letter/digit/`/`/`!`); bare-URL scheme colons and the dot in `www.`; `:` paired emoji codes; `$` math pairs when a closing exists on the line.
- **Boundaries with adjacent same-character runs**: `EscapeCtx.prevChar/nextChar/tail` provide what else will be written before/after on this line; `pairRisk` judges from that whether paired syntax like `~`/`=`/`+`/`-`/`^` can truly pair (when the switch is off, always allow; `tail` even includes delimiters about to be written). Unpaired continuous `**` forum noise therefore passes safely without "whole-document escalation".
- **Delimiter interiors (`wrap` non-empty): not one character escaped** — the key to fixing hole 2, paired with `Escaper.delimiterOk(delim, content, ctx, opts)` judging whether the pair is usable: content contains the delimiter itself / leading-trailing spaces (flanking) / contains constructs stage A would extract (links, inline code, real escapes, emoji codes, bare URLs) / underscore family touching alphanumerics outside (underscoreBoundary) → unusable. When the `*` family is unusable, fall back to the `_` family (`****III. Statistics**` → `__**III. Statistics__`, bold preserved); when both families are unusable the mark degrades to literal text: **stability over "looking richer"**.

### 2.4 Two incidental byte drifts fixed (also write-back side)

1. **Fence code indentation**: `BlockParser.fence` strips up to `min(fence length, line indent)` columns of whitespace per line; the writer used to write it back verbatim → one layer less per round (marktext-syntax.md's "Indented code" example is exactly this). Now body lines starting with spaces are pre-padded with "the written fence length" columns; when the body does not start with whitespace, bytes are unchanged.
2. **Inline code space padding**: CommonMark's "pad one space at each end" relies on the read side stripping them; this parser does not strip → now pad only when the content starts/ends with a backtick, otherwise verbatim, avoiding an extra space layer per re-read.
3. **www bare links**: `www.c.d` parses to href `http://www.c.d`; writing `[text](href)` lets the bare domain in the label be recognized again (one more layer per round, B-010 family) → autolinks always write `<href>`.

### 2.5 Known residue (does not affect this acceptance; recorded for later)

- When a paragraph body line starts with ≥4 spaces, escaping cannot help (it reads as indented code); then AUTO fails its check, LITERAL also fails, and AUTO is returned — no such paragraph exists in the corpus; if one appears, `corpusFilesTextLevelIdempotent` fails directly and prints the diff point.
- If a delimiter interior contains same-family double-character fragments like `~~x~~`, the mark degrades (emphasis dropped, bytes stay stable).

### 2.6 Acceptance criteria

- `bash tools/build.sh ":core-markdown:test"` → tests=43 failures=0 errors=0;
- `core-markdown/build/corpus-diagnose.txt` → all 6 documents `stable=true`;
- Hard-assertion case `corpusFilesTextLevelIdempotent`: any document with `write(write(parse(x))) != write(parse(x))` fails, the failure message carrying the first diff point with 40/60 characters of context around it.

## 3. Verification Record (VERIFICATION.md — pointer)

The milestone acceptance record is reproduced in full in the overview post's appendix, so only its structure is noted here: M0 build baseline [verified], including install/real-device running via the wireless adb channel and the locally reproducible build recipe (all measured; `gradle.properties` must contain `android.aapt2FromMavenOverride=$ANDROID_HOME/build-tools/35.0.0/aapt2`, and daemon reuse swallows environment variables so `gradle --stop` first); M1 forensics [verified]; M2 syntax kernel [verified]; M3 editing kernel [verified]; M4 file surface — first partially verified with the save round-trip awaiting an install channel (verified on device this round; JVM side local and reproducible; blocker needing user action; stage conclusion), then [verified] in the 2026-11-12 revision; M5 rendering and media [partially verified]; M6 editing experience [verified]; M7 preferences and themes [partially verified]; M5·media [implemented]; M7·command palette [implemented]; M8 export [verified (module level)]; M9 clipping import [verified]; M2·syntax matrix coverage [verified]; M10·delivery [verified]; M6·editing feel [verified].

## 4. MarkText Editing Kernel → ZY Archive M3 Comparison Table

- Baseline: marktext `develop` @ `ce4fc73568fa3da7bdaab6cb6f1aca06a28af7f6` (2026-11-10T07:55:58Z), `0.24.0-dev`; kernel package `@muyajs/core` version `0.2.0`. Captured 2026-11-12T00:25+08:00 (Asia/Shanghai).
- Forensics: `codeload.github.com` tarball (`--http1.1`) extracting `packages/muya/src` (661 .ts files) + desktop renderer wiring points; GitHub REST API not used.
- Machine-readable baselines (behavioral values follow these; this table only does comparison and landing approach): `docs/baseline/kernel-blocks.json` — 42 blockName registrations + inline-format constants + auto-pair map; `docs/baseline/kernel-options.json` — 57 `IMuyaOptions` fields: engine defaults, wiring sources, divergences from preferences; `docs/baseline/kernel-api.json` — 53 Muya public members (11 groups) + 24 engine events + 10 history-contract methods + 17 floating-tool plugins; `docs/baseline/input-rules.json` — 22 quick-insert items / 6 groups, 8 auto-pairs + gating verbatim, 9 format-marker classes, 7 paragraph front-menu items, 111 `MU_*` markers.
- Evidence paths are repository-root relative (`packages/muya/src/...`, `packages/desktop/src/...`); `:NN` are forensics line numbers. Landing vocabulary: **native Compose** | **WebView rendering** | **Media3** | **SAF** | **declared deviation**.

### 4.1 Dual-state rendering (WYSIWYG ↔ Markdown)

| Feature | MarkText kernel behavior (forensics) | Evidence | ZY Archive M3 landing |
|---|---|---|---|
| Forward parsing | markdown → TState tree: `lexBlock` (marked v18 + home-grown extensions) produces tokens, mapped to block/inline state; table cells keep marked verbatim (incl. `\|` escapes), indented code follows marked>=17 trailing-newline handling | `packages/muya/src/state/markdownToState.ts:1,17,436,469,493`; deps `marked ^18.2.0`, `marked-highlight ^2.2.4` | Native Compose: reuse the `core-markdown` kernel (no regex, no third party) to produce an equivalent state tree; align the trailing-newline and escaped-pipe differences per those line numbers |
| Reverse serialization | TState → markdown by `StateToMarkdown`; HTML→markdown separately by `htmlToMarkdown` (paste via turndown) | `packages/muya/src/state/index.ts:9`; `state/stateToMarkdown.ts`; `state/htmlToMarkdown.ts`; deps `turndown ^7.2.4`, `joplin-turndown-plugin-gfm ^1.0.12` | Native Compose `MarkdownWriter`; output-style constants copied from `DEFAULT_TURNDOWN_CONFIG` (§4.6 row 1) |
| Static HTML | `renderToStaticHTML` + `markdownToHtml` for export/preview, DOMPurify-sanitized | `packages/muya/src/state/renderToStaticHTML.ts`; `state/markdownToHtml.ts:12`; `utils/dompurify.ts`; dep `dompurify ^3.4.17` | WebView renders HTML → `PrintDocumentAdapter`; equivalent sanitization (allowlist implementable in Kotlin) |
| TOC | `getTOC` generates the heading tree from state; the outline panel reuses the same result | `packages/muya/src/state/getTOC.ts`; `state/headings.ts:1`; `muya.ts:304` | Native Compose produces it directly from `core-markdown` heading nodes, avoiding a second parse |
| Dirty marking & refresh | `getMarkdown()` is really `editor.jsonState.getMarkdown()`; `flush()` forces write-back; `withPreservedSelection()` keeps the selection when modifying the document | `packages/muya/src/muya.ts:284,290,300` | Native Compose `SnapshotStateList` + explicit flush; same-named `withPreservedSelection` API for comparison tests |
| Rendering-carrier difference | The engine is contenteditable DOM + snabbdom virtual DOM, binding DOM nodes back to block objects via `BLOCK_DOM_PROPERTY`; state has no source-line map, so "sentinel injection" rebuilds it | `packages/muya/src/config/index.ts:6`; `muya.ts:1101-1130` (`setCursorByOffset`/`getCursorOffset` + injectSentinels, comment near 1130: "The tree has no source-line map") | **Declared deviation**: Compose has no DOM and does no sentinel injection → equivalent: write `sourceRange(start,end)` onto every node at parse time; offset conversion is a table lookup, saving a full rebuild |
| Reading-mode narrowing | Under read-only documents the command surface filters by `isReadingCommandAllowed`; `setReadOnly` fires `read-only-changed` | `packages/desktop/src/common/commands/readingMode.ts`; `packages/muya/src/editor/readOnly.ts`; `muya.ts:189` | Native Compose command-availability table filtered by commands.json's `view.*` group |

### 4.2 Block model (42 blockNames)

| Feature | Kernel behavior | Evidence | Landing |
|---|---|---|---|
| Registry | Each block class declares `static blockName`; `registerBlocks()` registers 39 classes into `ScrollPage`; 4 base classes unregistered (`Content`, `Format`, `TreeNode`, `TableBodyCell`) | `packages/muya/src/block/index.ts`; `block/base/treeNode.ts:30`; `base/content.ts:362`; `base/format.ts:329`; full list in `kernel-blocks.json` | Native Compose sealed class expressing the same 42-item roster, names aligned verbatim with blockName (for regression comparison) |
| Block classification | commonMark 15 / content 7 / extra 9 / gfm 7 / base 3 / scrollPage 1 | `kernel-blocks.json` `category` counts | Same classification for package structure; M3 unit tests sliced by category |
| Dual-state block carriers | 7 content blocks carry inline editing and source/rendered switching: `paragraph.content`, `atxheading.content`, `setextheading.content`, `codeblock.content`, `thematicbreak.content`, `table.cell.content`, `language-input` | `packages/muya/src/block/content/*/index.ts`; `base/format.ts:1277-1285` (two heading branches) | Native Compose dual state = the same block migrating between Text (source) / Rendered (WYSIWYG), migration table built on these 7 |
| Extra blocks | `github-alert`, `math-block`/`math-container`/`math-preview`, `diagram`/`diagram-container`/`diagram-preview`, `footnote`, `frontmatter` | `packages/muya/src/block/extra/*/index.ts`; `block/githubAlerts.ts` (88 lines) | WebView rendering (KaTeX/Mermaid/PlantUML) + native Compose containers; switch semantics from markdown-syntax.json's enabledBy |
| Heading folding | `folding.ts` (112 lines) + `heading-fold-toggle`/`heading-copy-link` blocks; folded headings still export in full | `packages/muya/src/block/folding.ts`; `block/commonMark/headingFoldToggle/index.ts:13`; `packages/website/content/docs/end-user/EXPORT.md` | Native Compose block-level collapsed flag + skip at render; export path forces expansion |
| Lists and transforms | `listOperations.ts` (187 lines), `paragraphIndentation.ts` (111 lines), `blockTransforms.ts` (309 lines, label → block) | Same files and line counts | Port function by function: indentation, looseness transactions (`transactions/listLooseness.ts`), quick-insert's 22-label transform table |
| Task lists | `task-list`/`task-list-item`/`task-list-checkbox`; `autoCheck` controls checking; `autoMoveCheckedToEnd` exists in the engine but desktop never wired it | `packages/muya/src/block/gfm/taskList*/index.ts`; `kernel-options.json.stats.declaredButNeverWired` | Native Compose checkbox blocks; **declared deviation**: `autoMoveCheckedToEnd` not implemented (marktext desktop likewise never enabled it), reserved only |
| HTML blocks | `html-block`/`html-container`/`html-preview`; `disableHtml` is the negation of `isHtmlEnabled`; tag allowlist from `html-tags` (incl. void tags) | `packages/muya/src/block/commonMark/html/*.ts`; `config/index.ts:4-5`; `kernel-options.json` disableHtml record | WebView rendering + Kotlin tag allowlist (equivalent html-tags set) |
| Table blocks | Five blocks `table`/`table.inner`/`table.row`/`table.cell`/`table.cell.content` + `tableChessboard` grid picker | `packages/muya/src/block/gfm/table/*.ts`; `ui/tableChessboard`; `muya.ts:1028` (`createTable`) | Native Compose table blocks + chessboard insert dialog; `createTable` parameters aligned with the muya signature |

### 4.3 Selection model

| Feature | Kernel behavior | Evidence | Landing |
|---|---|---|---|
| Selection state | anchor/focus dual endpoints (`IAnchorFocusInfo extends INodeOffset`), plus `IContentCursor{start,end}` and `IRenderCursor` (four optional fields) | `packages/muya/src/selection/types.ts:26-51,63-64` | Native Compose: endpoints as "block path + offset", block path = `TBlockPath = (string\|number)[]` (`block/types.ts:11`) |
| Selection types | Three implementations: `TextSelection`, `ImageSelection`, `TableRectSelection` (table rectangle) | `packages/muya/src/selection/TextSelection.ts`, `ImageSelection.ts`, `TableRectSelection.ts` | Native Compose sealed three-state; rectangle computed from cell start/end indices |
| Affiliation | `affiliation.ts` judges block affiliation with a built-in `PARAGRAPH_TYPES` set (values are HTML tag names) | `packages/muya/src/selection/affiliation.ts:10`; `config/index.ts:211` | **Declared deviation**: Compose has no HTML-tag semantics → equivalent: judge by block-type enum, keep an "enum ↔ tag name" table for HTML export reuse |
| Coordinates & offsets | `offsetCursor` (DOM offset ↔ document offset), `cursorCoords` (selection → screen coordinates, floating tools anchor on it); public API `setCursorByOffset`/`getCursorOffset` | `packages/muya/src/selection/offsetCursor.ts`, `cursorCoords.ts`; `muya.ts:1101,1130` | **Declared deviation**: no DOM Range → equivalent: Compose text layout gives Rect directly (`getBoundingBox`/`getOffsetForPosition`); overlays anchor on that Rect |
| Cross-block & select-all | `selectAll()`; `withPreservedSelection(command)` wraps tree-rebuilding commands to preserve selection | `packages/muya/src/muya.ts:300,479` | Native Compose same-named two methods (on the acceptance list) |
| Selection events | Engine emits `selection-change`; desktop does listen (drives toolbar and status) | `kernel-api.json.events` + `desktopSideListeners` | Native Compose StateFlow exposing the same semantics |

### 4.4 Transactions and history

| Feature | Kernel behavior | Evidence | Landing |
|---|---|---|---|
| History model | `EditorHistory` is OT-based: operations are `ot-json1` `JSONOpList` with `ot-text-unicode`; recording stores doc snapshot + selection, undo uses `inverseOperation` | `packages/muya/src/history/index.ts:1,21,33,133,200`; deps `ot-json1 ^1.0.2`, `fast-diff ^1.3.0` | **Declared deviation**: single device, no concurrency → equivalent: structured diff/apply + inverse, no OT transform stack; but keep `ISerializedHistory` same-shaped for interchange comparison with marktext records |
| History method surface | 10 public methods: `clear`, `getHistory`, `setHistory`, `cutoff`, `markInputBoundary`, `recordRebuild`, `canRedo`, `redo`, `canUndo`, `undo` | `kernel-api.json.historyContract.methods` (with line numbers) | Native Compose same-named method table; `recordRebuild` corresponds to one-shot recording after whole-tree rebuild (M2 idempotence tests already depend on that semantics) |
| Input-boundary merging | `markInputBoundary(inputType, data)` merges continuous same-class input into one undo; `cutoff(selection)` cuts the merge window | `packages/muya/src/history/index.ts:185,191` | Native Compose groups by "input type + time window"; `inputType` values have no constant table (scattered strings), marked for re-verification |
| Change source | `ChangeSource.User` / `ChangeSource.Api` distinguish user edits from program edits, so program write-backs are not recorded as an undo | `packages/muya/src/types.ts` (enum); `kernel-api.json.changeSource` | Native Compose: every mutation must carry a source mark, otherwise switch toggles pollute history |
| Transform stack | `transformStack(stack, operation)` does OT transforms when snapshots and operations interleave | `packages/muya/src/history/index.ts:280` | Declared deviation: not needed single-device; keep "external change during undo" conflict handling, same landing as feature-table deviation row 8 (file-watching conflict dialog) |
| List-looseness transactions | `transactions/listLooseness.ts` dedicated to loose/tight list conversion | `packages/muya/src/editor/transactions/listLooseness.ts` | Native Compose same-named transaction port, affected by `preferLooseListItem` |
| History persistence | `getHistory`/`setHistory` with `restoreEditors`/`restoreViewState`; session restore brings history back | `kernel-api.json`; `packages/desktop/src/renderer/src/prefComponents/general/recoverySettings.vue:81`; schema `restoreEditors`/`restoreViewState` | Native Compose: history serialized into DataStore (capacity cap TBD), cross-process restore reuses M1 session-restore keys |

### 4.5 Input rules and floating tools

| Feature | Kernel behavior | Evidence | Landing |
|---|---|---|---|
| Auto-pair table | `BRACKET_HASH` 8 pairs: `{`→`}`, `[`→`]`, `(`→`)`, `*`→`*`, `_`→`_`, double-quote self-pair, single-quote self-pair, `$`→`$`, `~`→`~` (latter four same-character closing); `BACK_HASH` reverse table for backspace swallowing the pair | `packages/muya/src/config/index.ts:293-316`; full table in `input-rules.json.autoPair` | Native Compose input interceptor, same table; three switches gate brackets/quotes/markdown syntax separately |
| Pairing gating verbatim | Triggers in `content.ts`: `autoPairQuote` matches quotes, `autoPairBracket && /[{[(]/ && postIsNotTouching`, `autoPairMarkdownSyntax` matches `\$`; "non-empty following neighbor" applies only in the insert direction | `packages/muya/src/block/base/content.ts:125-183` (14 verbatim lines in `input-rules.json.autoPair.gatingCode`) | Port gating line by line (incl. `postIsNotTouching` boundary), one regression case each |
| Punctuation guard table | `punctuation` constant, 32 items, affects whether pairing/wrapping swallows punctuation | `packages/muya/src/config/index.ts:386`; `input-rules.json.punctuationGuard` | Native Compose same-table port |
| Quick Insert | Slash summons the insert panel: 6 groups (basic blocks, headings, advanced blocks, GitHub Alerts, list blocks, diagrams), 22 labels (e.g. `atx-heading 1`, `diagram mermaid`, `task-list`); `canInsertLabel` filters by block context, `github-alert ` prefixed items top-level only | `packages/muya/src/ui/paragraphQuickInsertMenu/config.ts:61-342`; `ui/paragraphQuickInsertMenu/index.ts:218-227`; `input-rules.json.quickInsert` | Native Compose bottom sheet + same label table; affected by `hideQuickInsertHint`, `githubAlerts`, `fancyLists` (cross-consistent with markdown-syntax.json enabledBy) |
| Inline format bar | 9 `FORMAT_TYPES`: strong, em, del, mark, inline_diff, inline_code, link, image, inline_math; markers `FORMAT_MARKER_MAP` (`*`, `**`, `~~`, `$`, backtick); tags `FORMAT_TAG_MAP` (`<u>`, `<sub>`, `<sup>`, `<mark>`) | `packages/muya/src/config/index.ts:34-72`; `ui/inlineFormatToolbar`; `kernel-blocks.json.inlineFormats` | Native Compose selection toolbar; sup/sub gated by `superSubScript` (schema default false, engine default true, see §4.6 deviation row) |
| Paragraph front menu | 7 items: `duplicate`, `new`, `delete`, `copy-as`, `copy-as-markdown`, `copy-as-html`, `copy-as-rich` | `packages/muya/src/ui/paragraphFrontMenu/config.ts`; `input-rules.json.frontMenuLabels`; `packages/muya/src/locales/en.ts` (Duplicate/New Paragraph/Delete/Copy as) | Native Compose long-press block-handle menu, action names one-to-one |
| Table row/column menu | Insert row above/below, delete row, insert column left/right, delete column, left/center/right align; carried by `tableRowColumMenu` + `tableColumnToolbar` + `tableDragBar` | `packages/muya/src/ui/tableRowColumMenu`, `tableColumnToolbar`, `tableDragBar`; 11 strings like Insert Row Above in `locales/en.ts` | Native Compose table toolbar + long-press menu |
| Emoji panel | `emojiSelector` + `config/emojis.ts` code table; 9 categories (Smileys & Emotion etc.) + search (`fuse.js`) | `packages/muya/src/config/emojis.ts`; `ui/emojiSelector`; `utils/emoji.ts`; category names in `locales/en.ts` | Native Compose emoji panel; code table compared item-by-item with `config/emojis.ts` (M2's `EmojiMap.kt` calibrated against it) |
| Image tooling | `imageEditTool`, `imagePicker`, `imagePathPicker`, `imageResizeBar`, `imageToolbar`; actual insert/persist via host callbacks `imageAction`, `beforeImageDrop`, `getPathForFile` | `packages/muya/src/ui/*`; callback contracts in `packages/muya/src/types.ts` JSDoc (incl. "DnD Files carry no disk path; only the host can resolve") | **SAF** + native Compose: Android cannot get `File` disk paths → `getPathForFile` declared deviation, equivalent: SAF-copy into the document assets directory then write a relative path (same as M1 image row) |
| Link tools | `linkTools` floating editor (no popup when `hideLinkPopup`); title fetching via host `fetchLinkHtml`, 1.5s timeout or failure falls back to URL | `packages/muya/src/ui/linkTools`; `fetchLinkHtml` comment in `types.ts`; schema `hideLinkPopup` | Native Compose link sheet; fetching via Ktor, keeping timeout and fallback semantics |
| Code-block tools | `codeBlockLanguageSelector` (with `language-input` block); line numbers by `utils/codeBlockLineNumbers.ts`; blank-line trimming by `trimUnnecessaryCodeBlockEmptyLines` | `packages/muya/src/ui/codeBlockLanguageSelector`; `block/content/langInputContent/index.ts:15`; `utils/codeBlockLineNumbers.ts` | Native Compose language input + WebView highlighting; `codeBlockLineNumbers` kept separate from `sourceCodeLineNumbers` (the latter not fed to the engine, see `kernel-options.json`) |
| Footnote tools | `footnoteTool` + `state/transformFootnotes.ts` (definition/reference conversion); gated by `footnote` (default false) | `packages/muya/src/ui/footnoteTool`; `state/transformFootnotes.ts` | Native Compose footnote editing; with the switch off, corresponding constructs do not participate in parsing (same assertion style as M2) |
| Rendered-state markers | 111 `MU_*` markers generated by `EVENT_KEYS = generateKeyHash([...])`; **the constant name misleads toward keyboards — it is really the class-name table covering fold/math/image/table/task/soft-break states** | `packages/muya/src/config/index.ts:83-210`; `input-rules.json.classMarkers` (all 111 + reality note) | **Declared deviation**: Compose has no classes → equivalent: map to a render-attribute enum, one table two uses (state markers = unit-test assertion names) |
| Search and replace | Engine-side `search`/`find`/`replace`/`setSearchVisible`, options incl. regex and single-item replace; highlighting via `inline/searchHighlights.ts`; inline offset projection in `inline/projection.ts` | `packages/muya/src/muya.ts:347-365`; `utils/search.ts`; `inline/searchHighlights.ts`; `inline/projection.ts` | Native Compose find state machine + span highlighting; mind offset projection — do not use local indices as global (same risk class as this repo's B-006) |
| Drag and drop | `dragDropImage.ts` (local image files dragged in → persist via `imageAction`), `dragDropText.ts` | `packages/muya/src/editor/dragDropImage.ts`, `dragDropText.ts`; `imageAction` comment in `types.ts` (drag-in and toolbar-insert paths must behave identically) | Native Compose `onDrop` (SAF Uri list), sharing one persistence function with toolbar insert |
| Overlay assembly list | Desktop assembles 17 plugins: `TableChessboard`, `ParagraphQuickInsertMenu`, `CodeBlockLanguageSelector`, `EmojiSelector`, `ImagePathPicker`, `ImageEditTool`, `ImageResizeBar`, `ImageToolBar`, `InlineFormatToolbar`, `ParagraphFrontButton`, `ParagraphFrontMenu`, `PreviewToolBar`, `LinkTools`, `FootnoteTool`, `TableColumnToolbar`, `TableDragBar`, `TableRowColumMenu` | `kernel-api.json.enginePluginsWiredByDesktop`; wiring point `packages/desktop/src/renderer/src/components/editorWithTabs/editor.vue` | Native Compose corresponding overlay components one by one; these 17 are the M3 acceptance list, missing items must be explicitly marked N/A |
| Shortcut bridge | Overlay items' key hints injected by `createMuyaShortcutResolvers(commandCenterStore.getAccelerator, isMac)`; plugins register with `keyboardShortcuts: false` + `getShortcut` | editor.vue's `Muya.use(...)` section; `packages/desktop/src/common/localShortcut/` | **Declared deviation**: touch has no key hints → equivalent: overlay items show commands.json's accelerator on the right (truly effective with an external keyboard); items with null accelerator show no hint |

### 4.6 Output defaults and dependency surface

| Feature | Kernel behavior | Evidence | Landing |
|---|---|---|---|
| Serialization defaults table | `DEFAULT_TURNDOWN_CONFIG`: `headingStyle=atx`, `hr=---`, `bulletListMarker=-`, `codeBlockStyle=fenced`, `fence=triple backticks`, `emDelimiter=*`, `strongDelimiter=**`, `linkStyle=inlined`, `linkReferenceStyle=full` | `packages/muya/src/config/index.ts:480-490` | Native Compose MarkdownWriter default-style table; `headingStyle`/`bulletListMarker` still overridden by `preferHeadingStyle`/`bulletListMarker` (app layer wins) |
| Engine defaults vs user defaults | 4 real inequivalences: `wrapCodeBlocks` (engine false / schema true), `trimUnnecessaryCodeBlockEmptyLines` (false/true), `codeBlockLineNumbers` (false/true), `superSubScript` (engine true / schema false); plus `disableHtml`, `spellcheckHideMarks` are "negated aliases" whose defaults cannot be compared directly | `kernel-options.json.stats.defaultDivergences` + per-item `defaultDivergence`/`defaultComparison` fields | Landing always follows preferences.json (89 keys); engine defaults only apply to "kernel embedded standalone" — recorded here against mis-copying |
| Declared but never-wired engine items | `frontMatter`, `autoMoveCheckedToEnd`, `json`, `beforeImageDrop`, `getPathForFile` never appear in desktop options (`frontMatter` works via engine default true) | `kernel-options.json.stats.declaredButNeverWired` | Native Compose makes them explicit: `frontMatter` written as constant true and noted in the design doc, no implicit defaults |
| Derived items (no preference key) | `mermaidTheme = resolveMermaidTheme(theme, mermaidLightTheme, mermaidDarkTheme)`; `vegaTheme = darkTheme ? dark : latimes` (no `vegaTheme` key exists in schema) | editor.vue's `Object.assign(options, ...)` section; `packages/desktop/src/common/theme.ts:34-85`; two `derived(preference set)` records in `kernel-options.json` | Native Compose ports these two pure functions (render assets already in place per §7, same entry point) |
| Fuzzy search | Three `fuse.js` dependents: emoji panel search (`ui/emojiSelector/emoji.ts:2,26`), quick-insert menu search (`ui/paragraphQuickInsertMenu/index.ts:7,241`), code-block language candidates (`utils/prism/index.ts:1,56`) | Those three line references; dep `fuse.js ^7.5.0` (`packages/muya/package.json`) | Native Compose may switch to Kotlin subsequence matching, but must keep candidate sets and ordering semantics at all three entries (language candidates from the prism language table) |
| Preview-class dependencies | KaTeX (`katex ^0.19.1`), mermaid 12, vega/vega-lite/vega-embed 6, flowchart.js, plantuml-encoder, prismjs; preview rendering's async coordination uses `rxjs` (code/diagram/math/table, four places) | `packages/muya/package.json`; `block/extra/math/mathPreview.ts`; `block/extra/diagram/diagramPreview.ts`; `block/commonMark/codeBlock/code.ts`; `block/gfm/table/index.ts` | WebView rendering (same asset batch already in `app/src/main/assets/render/`); `rxjs` not migrated → equivalent: Kotlin Flow + de-duplication and race cancellation (prevent stale requests overwriting new results, consistent with the render inventory's id protocol) |
| DOM-class dependencies not migrated | `snabbdom`/`snabbdom-to-html` (virtual DOM), `@floating-ui/dom` (overlay positioning, for baseFloat/baseScrollFloat/footnoteTool), `html-tags`/`entities`, `turndown` (needs real DOM nodes), `dompurify` | `packages/muya/package.json`; `ui/baseFloat/index.ts`; `ui/baseScrollFloat/index.ts`; `utils/turndownService`; `config/index.ts:4-5` | **Declared deviation**: Compose equivalents respectively — positioning from Compose layout; HTML→markdown home-grown (M2 already has the write path); `html-tags`/`entities` as Kotlin constant tables; `dompurify` as allowlist sanitization |
| Engine-side language packs | `packages/muya/src/locales/` 13 language files + `index.ts` (14 .ts total), one-to-one with desktop `packages/desktop/static/locales/`'s 13 JSONs, no additions/omissions; overlay/toolbar strings all via `t()`; `locale` injected by desktop `getMuyaLocale(language)` | `packages/muya/src/locales/`; `MUYA_DEFAULT_OPTIONS.locale = en` in `config/index.ts`; `kernel-options.json.locale` record | Native Compose resource qualifiers; string keys aligned with those 13 locales, avoiding hardcoded Chinese (same basis as the M1 i18n row) |

### 4.7 M3 acceptance criteria (directly executable)

1. Roster counts checked against the baselines, item by item, no approximation: 42 blockNames (39 registered + 4 base classes unregistered), 22 quick-insert labels / 6 groups, 9 FORMAT_TYPES, 7 front-menu actions, 8 auto-pairs, 32 punctuation guards, 111 `MU_*` state markers, 17 overlay plugins, 53 engine public members, 24 engine events (9 of which the upper layer must listen to), 10 history methods, 57 IMuyaOptions fields.
2. Behavior matrix: auto-pair 8 pairs × 3 switches (24 combinations) + `postIsNotTouching` boundary; `markInputBoundary` merge window and `cutoff`; `ChangeSource.Api` writes must not produce undo records; folded headings still export in full; `canInsertLabel` filtering inside list items/nested blocks; emoji and language-candidate fuzzy-search hit ordering.
3. Switch checks: syntax-class switches always from preferences.json; mind the 4 engine-default vs schema inequivalences (§4.6 row 2), and that `sourceCodeLineNumbers`/`preferHeadingStyle`/`plantumlServer` are three keys not fed to the engine — do not look for them in kernel-options.
4. Deviation checks: DOM selection coordinates (sentinel injection / cursorCoords), OT transform stack, `getPathForFile`, the `MU_*` class system, rxjs/@floating-ui/snabbdom/turndown — all declared deviations with equivalents written per row; after implementation, VERIFICATION.md cites this table's row numbers.
5. To re-verify (honest declaration, not to be treated as known): `markInputBoundary`'s `inputType` value set has no constant table in source (scattered strings) and needs enumeration in M3 measurement; `TableRectSelection` and table-cell selection anchor/focus normalization across rows/columns was only read, not run; `PreviewToolBar`'s button set vs the M1 mediaViewer row's division of labor needs merged acceptance.

## 5. MarkText → ZY Archive Feature Comparison Table

- Baseline: marktext (MIT) branch `develop`, `package.json` version = `0.24.0-dev`, commit `ce4fc73568fa3da7bdaab6cb6f1aca06a28af7f6` (2026-11-10T07:55:58Z, from develop.atom); captured 2026-11-11T22:50+08:00 (Asia/Shanghai).
- Forensics: `raw.githubusercontent.com` single files + `codeload.github.com` tarball (needs `--http1.1`, otherwise TLS unexpected eof); the two channels byte-identical by `diff -q`; GitHub REST API not used (rate-limited).
- Machine-readable baselines (this table's behavior follows these three; values not repeated in-table): `docs/baseline/preferences.json` — 89 preference keys (count and order as `schema.json`); `docs/baseline/commands.json` — 96 commands (Windows full set, covering 8 tables); `docs/baseline/markdown-syntax.json` — 59 syntax entries (60 verbatim code blocks + enabledBy forensics mapping).
- Landing vocabulary: **native Compose** (Kotlin/Compose home-grown UI and state) | **WebView rendering** (HTML/layout in WebView, incl. print adapter) | **Media3** (image/animated decoding and fullscreen viewing) | **SAF** (`DocumentsContract`/`MediaStore` file access and export landing) | **declared deviation** (no Android counterpart: explicitly declare the difference and give an equivalent).
- Evidence-path convention: repository prefix `packages/desktop/` omitted by default; paths starting `src/renderer/src/...`, `src/main/...`, `common/...`, `static/...`, `test/...` are relative to `packages/desktop/`; `docs/<NAME>.md` means `packages/website/content/docs/end-user/<NAME>.md` (except `docs/i18n/...`, at repository root); `docs/baseline/*.json` are this repository ZY-MD's products.

### 5.1 Feature surface (non-deviation items)

| Domain | MarkText behavior (forensics summary) | Evidence | ZY Archive landing |
|---|---|---|---|
| Sidebar · file tree | Right sidebar carries the file tree, multi-root directories (addFolder button), row virtualization (rowRegistry), root-node context menu, `mt::project-remove-root` | `src/renderer/src/components/sideBar/index.vue:25-48`; `src/renderer/src/components/sideBar/tree.vue:117,336`; `src/renderer/src/components/sideBar/rowRegistry.ts`; `src/renderer/src/components/sideBar/fileIconClass.ts` | Native Compose: `LazyColumn` tree + expansion set in `mutableStateMapOf`; root set = SAF `takePersistableUriPermission` `tree uri` list |
| Sidebar · file operations | Create/rename via inline input (`SIDEBAR::rename`, `shouldRenameSelection`), delete to system trash (`trashKey.ts`, Delete key), move (`sidebarMove.ts`), commands `file.move-file`/`file.rename-file` | `src/renderer/src/components/sideBar/tree.vue:239-240,528-556`; `src/renderer/src/components/sideBar/renameKey.ts`; `src/main/filesystem/sidebarMove.ts`; `src/main/menu/templates/file.ts:140-147` | Native Compose inline rename; SAF `renameDocument`/`deleteDocument` (Android has no system trash → in-app "recently deleted" stack, N-day retention) |
| Sidebar · sorting & filtering | `fileSortBy` (modified/created/title) + `fileSortOrder`; `treePathExcludePatterns` excludes sidebar nodes by glob | `src/shared/preferences/schema.json` (see preferences.json enum/default); `src/renderer/src/components/sideBar/tree.vue` | Native Compose sorting at the `ContentResolver` query layer; glob filtering by pure-Kotlin matcher, keys copied from preferences.json |
| Sidebar · search panel | `rightColumn === 'search'` switches the search panel; sidebar-top search button + `openSearch()` | `src/renderer/src/components/sideBar/index.vue:12-30,141-147`; `src/renderer/src/components/sideBar/search.vue` | Native Compose panel; search constraints keep `searchExclusions`/`searchMaxFileSize`/`searchIncludeHidden`/`searchNoIgnore`/`searchFollowSymlinks` |
| Sidebar · TOC/outline | Independent outline: heading tree, expand/collapse all, width dragging, `tocPosition` (left/right), `wordWrapInToc` | `src/renderer/src/components/editorWithTabs/outline.vue:13-105,127`; `src/renderer/src/components/sideBar/toc.vue`; schema `tocPosition`/`wordWrapInToc` | WebView rendering produces heading anchors + native Compose outline list; tapping outline → `evaluateJavascript` scrolls to anchor |
| Sidebar · visibility & layout | `view.toggle-sidebar` (Ctrl+J); split dragging (pointermove); `restoreLayoutState` remembers layout | `src/main/menu/templates/view.ts:61-62`; `src/renderer/src/components/sideBar/tree.vue:82,114-135`; `prefComponents/general/recoverySettings.vue:81` | Native Compose drawer/`NavigationRail`; width and visibility in DataStore + `rememberSaveable` |
| Tabs · tab bar | Horizontally scrollable tab bar, wheel-to-horizontal scrolling, active tab auto-scrolls into view, preview-tab hint, unsaved dot, close button | `src/renderer/src/components/editorWithTabs/tabs.vue:5-41,102-129,141-146` | Native Compose `LazyRow` + `animateScrollToItem`; unsaved dot = ViewModel `isSaved` state flow |
| Tabs · drag reorder & context menu | `useTabReorder` drag reordering (with `tabDrag.css`); tab right-click via tabs context menu | `src/renderer/src/components/useTabReorder.ts`; `src/renderer/src/assets/styles/tabDrag.css`; `src/renderer/src/contextMenu/tabs/`; `tabs.vue:26,74,132-134` | Native Compose long-press drag reorder; right-click → `DropdownMenu`; **deviation**: middle-click close has no equivalent → long-press menu "Close" |
| Tabs · shortcut group | `tabs.cycleForward/Backward`, `switchToLeft/Right`, `switchToFirst`…`switchToTenth` (14 total) | `docs/baseline/commands.json` (group=`tabs`); `src/common/keybinding/`; `src/main/keyboard/shortcutHandler.ts` | **Declared deviation**: touch has no keyboard → equivalent: tab-bar swipe to change order + long-press number to pick position; key table kept complete, external keyboards hit commands.json accelerators via `ViewRoot` `onKey` |
| Tabs · preview state | `openFilesInPreviewMode` + `file.isPreview` (light tap enters preview, later operations pin it) | schema `openFilesInPreviewMode`; `tabs.vue:16-21` | Native Compose same-semantics `TabMode.PREVIEW/KEPT`, preview slot reused |
| Tabs · session restore | `startUpAction` (folder/openLastFolder/blank/restoreAll/restoreLastWindow) + `restoreEditors`/`restoreViewState`/`restoreLayoutState`; `sessionHost` cold-start restore | `src/main/applicationState/sessionHost.ts:267-277`; `prefComponents/general/recoverySettings.vue:12-81,109`; schema's 4 keys above | Native Compose + DataStore storing "open set + per-tab scroll/selection"; **deviation**: process kill restores only the document set and view state, no window-level `restoreLastWindow` promise |
| View modes | Reading mode (`view.read-only-mode`), source mode (`view.source-code-mode`), typewriter, focus — four modes | `src/main/menu/templates/view.ts:19-49`; `src/renderer/src/components/editorWithTabs/sourceCode.vue`; `editor.vue:5,227-234,1725,1867,2001,2163`; `src/renderer/src/services/documentMode.ts` | Native Compose mode state machine; typewriter/focus scroll compensation and fading replicated with same-named classes in WebView |
| Syntax/rendering | CommonMark + GFM + Pandoc extensions, 59 syntax entries, 60 verbatim code blocks, each with switches | `docs/baseline/markdown-syntax.json`; `packages/muya/src/block/extra/frontmatter/index.ts`; `packages/muya/src/utils/marked/frontMatter.ts`; `src/main/menu/templates/paragraph.ts` | WebView rendering: accept item by item by markdown-syntax.json section/name; `enabledBy` maps directly to preferences.json keys |
| Command palette | Ctrl+Shift+P opens; fuzzy search, keyboard navigation, subcommands, removable recent use, reading-mode command allowlist filtering | `src/renderer/src/components/commandPalette/index.vue:31-198`; `src/renderer/src/store/commandCenter.ts`; `src/common/commands/readingMode.ts:1` | Native Compose dialog, command data = commands.json's 96 `id`+`description`; **deviation**: arrow-key navigation → list scrolling + tap |
| Quick Open | `file.quick-open` (Ctrl+P) and `file.quick-open-recent` (no default key) | `docs/baseline/commands.json` (group=`misc`); `src/renderer/src/components/commandPalette/index.vue` (placeholder/noResults/rootCommand) | Native Compose quick open (SAF directory index + recent list, same shape as `src/renderer/src/components/recent/index.vue`) |
| Custom shortcuts | `keybindings.json` (app data directory) maps command id to accelerator; clearing disables the key but the menu action still runs; `--safe` skips the custom file; `CmdOrCtrl` etc. platform modifier parsing | `docs/KEYBINDINGS.md` (modifiers/keys/example json sections); `src/main/keyboard/shortcutHandler.ts`; `src/common/keybinding/`; `src/renderer/src/prefComponents/keybindings/` | **Declared deviation**: Android has no `keybindings.json` convention → equivalent: DataStore table keyed by commands.json `id` with accelerator verbatim as value; "clear = disable, do not delete the action" semantics copied |
| Export · built-in | Export HTML (`EXTENSION_HASN.styledHtml`) and PDF (`win.webContents.printToPDF(options)`), printing; page size/orientation/margins, header/footer (none/single-cell/three-cell), export theme, automatic heading numbering, whether to emit front matter | `src/main/menu/actions/file.ts:117-133,160-218`; `src/main/menu/templates/file.ts:163-191`; `src/main/config.ts:76-79`; `src/renderer/src/components/exportSettings/exportOptions.ts:6-76`; `src/renderer/src/services/printService.ts`; `docs/EXPORT.md` | Native Compose export panel (value sets from exportOptions.ts) + **WebView rendering** → `PrintDocumentAdapter` for PDF/print; landing via SAF `CreateDocument` |
| Export · settings persistence | Export dialog choices remembered across sessions | `src/renderer/src/components/exportSettings/persistence.ts` | Native Compose: DataStore same-named fields |
| Export themes | Built-in Academic/GitHub/Liber export themes; dropping a `.css` into data directory `themes/export/` gets recognized (may need restart); theme name declared by first-line CSS comment `/** Name **/` | `src/renderer/src/assets/themes/export/academic.theme.css`, `liber.theme.css`; `docs/EXPORT_THEMES.md`; `docs/APPLICATION_DATA_DIRECTORY.md` | WebView rendering (CSS directory loading, GitHub base not overridable-replaceable); SAF-pick file copied into the export-theme directory; **deviation**: Android needs no restart → a "rescan themes" action instead |
| mediaViewer · entry | In-editor Command-click (macOS)/Ctrl-click (Win-Linux) on images, image preview action, and View on rendered-diagram hover toolbars all enter the fullscreen viewer | `src/renderer/src/components/mediaViewer/index.vue:26-131`; `docs/IMAGES.md` (Media viewer section); `docs/end-user/MARKDOWN_SYNTAX.md:984-993` | Native Compose fullscreen overlay + **Media3**/`ImageDecoder` (incl. GIF); touch equivalent: tap image thumbnail → fullscreen (replacing Ctrl+click) |
| mediaViewer · zoom/pan | `+`/`-` zoom, `0` fit window, `1` actual size, arrow-key pan, `Esc` close, zoom percentage display, wheel zoom and drag pan | `mediaViewer/index.vue:28-70,185-207`; `src/renderer/src/util/zoomPan.ts` (`ZoomPanController`) | Native Compose `graphicsLayer` + `TransformableState` (pinch zoom/single-finger pan); **deviation**: keys → double-tap=100%, pinch-home=fit; external keyboard still maps the same controller |
| mediaViewer · save & copy | In-view save SVG / PNG, copy as image to clipboard; locally rendered PNG uses the editor background; PlantUML SVG/PNG data comes from the configured server | `mediaViewer/index.vue:85-114,149-157`; `src/renderer/src/util/clipboard.ts` (`copyImageToClipboard`/`readImagePng`); `docs/end-user/MARKDOWN_SYNTAX.md:993-999`; `docs/IMAGES.md` | Native Compose + SAF saving bitmap/SVG; clipboard via `ClipboardManager` (PNG uri + image mime); PlantUML network rendering needs explicit user enable (see deviation table row 4) |
| mediaViewer · reload images | `view.reload-images` (F5) re-fetches image resources | `src/main/menu/templates/view.ts:91`; `docs/baseline/commands.json` | Native Compose toolbar "Refresh images"; **deviation**: no F5 key → entry becomes a button |
| Diagram rendering | Fence languages `mermaid`/`plantuml`/`vega-lite`/`flowchart`/`sequence`; Mermaid light/dark themes (`mermaidLightTheme`/`mermaidDarkTheme`) overridable by single-diagram front-matter; `sequenceTheme` (hand/simple); `plantumlServer` | `docs/baseline/markdown-syntax.json` (Others/Diagrams group); `src/common/theme.ts:34-85` (`resolveMermaidTheme`); deps `mermaid ^12.2.0`, `katex ^0.19.1` (`packages/desktop/package.json`); schema `sequenceTheme`/`mermaidLightTheme`/`mermaidDarkTheme`/`plantumlServer` | WebView rendering (mermaid/katex/vega execute directly in WebView, theme resolution replicating `resolveMermaidTheme`); `plantumlServer` fetches via Ktor |
| Spell check | Off by default; when on, editor underlines errors + context menu suggests; engine is Electron built-in (Linux/Windows = Hunspell, macOS = system checker); Hunspell dictionaries auto-downloaded by Electron (may need network); `--disable-spellcheck` session-only | `src/main/spellchecker/index.ts:1-40`; `src/main/contextMenu/editor/spellcheck.ts`; `docs/SPELLING.md`; schema `spellcheckerEnabled`/`spellcheckerNoUnderline`/`spellcheckerLanguage` | Native Compose: `TextView`/`TextField`-layer spans + dictionary (or Android `SpellCheckerService`); **deviation**: Android has no Hunspell auto-download → dictionaries ship as APK resources or import via SAF |
| Spelling · language & custom dictionary | `Spelling → Change Language` changes only the current editor's language, not the saved default; right-click "Add to Dictionary"; settings can list/delete custom words; MarkText provides no standalone Ignore command or manual dictionary install list | `src/renderer/src/commands/spellcheckerLanguage.ts`; `src/main/spellchecker/index.ts` (`addToDictionary`/`removeFromDictionary`/`getCustomDictionaryWords`/`switchLanguage`); `src/renderer/src/prefComponents/spellchecker/index.vue`; `docs/SPELLING.md` | Native Compose language picker + DataStore custom word list (add/delete/list three operations equivalent); the macOS system-checker path is N/A on this platform |
| Images · insert action | `imageInsertAction` = upload / folder / path; clipboard binary images written to the configured image directory; existing path strings kept unchanged | schema `imageInsertAction`/`imagePreferRelativeDirectory`/`imageRelativeDirectoryBase`/`imageRelativeDirectoryName`; `docs/IMAGES.md`; `src/renderer/src/services/imageDrop.ts`; `prefComponents/image/` | Native Compose insert flow (gallery/camera/clipboard three routes) + SAF copy; the three values' semantics copied verbatim from preferences.json |
| Images · relative-directory variables | Relative directory may be `assets`, `../assets`, `.`, `assets/123`, `assets_${filename}` (`${filename}` = document name minus extension); base = `file` (beside document) or `folder` (beside project root); if the project root does not contain the file, fall back to the document directory; unsaved documents fall back to the global image directory | `docs/IMAGES.md` (Prefer relative assets folder section); schema `imageRelativeDirectoryBase`/`imageRelativeDirectoryName` | Native Compose pure-Kotlin template expansion; under SAF, relative segments resolve level by level via `DocumentFile.createDirectory`; unsaved-document path semantics (global directory) kept |
| Images · uploader | The only built-in uploader is PicGo (external CLI): `resolveCommand('picgo')` probing, stripping ANSI SGR from output, uploading via temp file; the legacy GitHub uploader was removed in 0.19 | `src/main/ipc/uploader.ts:10-156` (`mt::uploader::upload`); `src/renderer/src/prefComponents/image/components/uploader/{index.vue,services.ts,guide.vue}`; `docs/IMAGE_UPLOADER_CONFIGRATION.md`; `test/unit/specs/uploader-temp-file.spec.ts` | **Declared deviation**: Android has no PicGo CLI → equivalent: built-in image-host upload (Ktor, configurable endpoint/token) or `ACTION_SEND` the image to an installed upstream app; no "executable path" setting |
| Images · upload secrets | Uploader tokens belong to the "encrypted keys" list, read/written via `keytar` (system keychain); other preferences go through `electron-store` plaintext JSON | `src/main/dataCenter/index.ts:4-6,64-118`; deps `keytar ^7.9.0`, `electron-store ^11.0.2` (`packages/desktop/package.json`) | **Declared deviation**: equivalent: `EncryptedSharedPreferences` (Keystore master key) carries only token-class keys, the other 89 keys stay plaintext-readable, following dataCenter's "sensitive-key split" strategy |
| Themes · built-in | 33 built-in themes (Light 10 + Dark 23, grouped submenus); single-select checked against current `theme`; label vs the id stored in `preferences.json` has historical differences (Cadmium Light→`light`, Graphite Light→`graphite`, etc.) | `src/main/menu/templates/theme.ts:6-45,50-101`; `src/common/theme.ts:1-85`; `src/renderer/src/assets/themes/*.theme.css` (measured 32 files + `src/renderer/src/assets/themes/export/` 2); `docs/THEMES.md` | Native Compose `ColorScheme` table + same-named ids (ids taken directly from the theme.ts list, matching schema `theme` values); editor colors inject the same tokens via WebView CSS |
| Themes · follow system | `followSystemTheme` + `lightModeTheme`/`darkModeTheme`; items disabled with a reason string when not following | `theme.ts:50-79`; schema `followSystemTheme`/`lightModeTheme`/`darkModeTheme`; `src/main/menu/actions/theme.ts` | Native Compose listens to `Configuration.uiMode`; three keys' semantics copied (incl. disabled-reason string slots) |
| Themes · custom CSS | `customCss` (internal) free text, applied over the current theme | schema `customCss`; `src/renderer/src/prefComponents/theme/` | WebView rendering injects `<style>`; settings keep internal semantics (not exposed in normal UI) |
| i18n · language packs | 13 locale JSONs: de/en/es/fr/it/ja/ko/nl/pt/ru/tr/zh-CN/zh-TW; menus, settings, context menus, tooltips all via `t()`; `language` has no schema default, first launch (after app ready) judged by system locale | `static/locales/*.json`; `src/main/i18n.ts:14` (`setLanguage`); `src/common/i18n.ts`; schema `language` description verbatim (see preferences.json); `docs/i18n/README-*.md` | Native Compose: `strings.xml` language qualifiers one-to-one with `static/locales/`; likewise "no default, judged by system + user override allowed"; new languages via resource directories |
| Format commands | strong/emphasis/underline/highlight/inline-code/inline-math/strike/superscript/subscript/hyperlink/image/clear-format (12) | `docs/baseline/commands.json` (group=`format`); `src/main/menu/templates/format.ts`; `docs/EDITING.md` (Selections list) | WebView rendering + native toolbar; superscript/subscript/highlight writability decided by `superSubScript`/`highlightSyntax` switches (mapping in markdown-syntax.json enabledBy) |
| Paragraph commands | heading 1-6, upgrade/degrade heading, table, code-fence, quote-block, math-formula, html-block, order/bullet/task list, loose list item, paragraph, horizontal-line, front-matter (20) | `docs/baseline/commands.json` (group=`paragraph`); `src/main/menu/templates/paragraph.ts`; `packages/muya/src/block/extra/frontmatter/index.ts` | Native Compose block-editing actions; output forms decided by `preferHeadingStyle`/`bulletListMarker`/`orderListDelimiter`/`listIndentation`/`frontmatterType` (values per preferences.json) |
| Find and replace | In-document find/replace (Ctrl+F, Ctrl+R, F3/Shift+F3) + case/whole-word/regex three switches; folder-level search `edit.find-in-folder` (Ctrl+Shift+F) | `src/renderer/src/components/search/index.vue:9-52`; `docs/baseline/commands.json` (group=`edit`); `src/main/ipc/ripgrep.ts` | Native Compose find bar (text-span highlighting + step navigation); folder search per "deviation table row 7" ripgrep equivalent |
| Editing aids | Bracket/quote/markdown-syntax auto-pairing; quick-insert hints, line transformer, table tools, emoji picker (with search) | `docs/EDITING.md` (Quick insert / Line transformer / Table tools / Emoji picker sections); schema `autoPairBracket`/`autoPairMarkdownSyntax`/`autoPairQuote`/`hideQuickInsertHint`/`hideLinkPopup`/`autoCheck` | Native Compose input-interception layer implements pairing; emoji panel uses Android emoji data; hint-class switches copied key by key |
| Encoding and line endings | `endOfLine` (default/lf/crlf), `defaultEncoding` (36-value enum), `autoGuessEncoding`, `trimTrailingNewline` (0-3), `textDirection` (ltr/rtl), `autoNormalizeLineEndings`, `lineHeight`/`fontSize`/`editorLineWidth` (with patterns) | Schema keys above (see preferences.json enum/pattern/minimum); `src/common/encoding.ts`; `docs/EDITING.md` (File encoding / Line endings) | Native Compose codec layer: real mappings for mainstream values like UTF-8/UTF-16/GBK/Big5; **deviation**: bionic/JVM has no full iconv table → uncovered encodings declared "open as UTF-8" and shown in UI, the `defaultEncoding` key still exists in full |
| Reading-aid layout | `wrapCodeBlocks`, `codeBlockLineNumbers`/`sourceCodeLineNumbers`, `trimUnnecessaryCodeBlockEmptyLines`, `hideScrollbar`, `editorLineWidth`, `fontSize`/`lineHeight`/`codeFontSize`, `tabSize` (number or `tab`) | Schema keys above; `src/renderer/src/codeMirror/`; `docs/baseline/preferences.json` | WebView rendering replicates via CSS + CodeMirror options; `tabSize`'s mixed type (number or `tab`) needs a sealed class on the Kotlin side |
| Notifications and status | Editor notification bar (export/conversion/exception hints), e.g. `mt::pandoc-not-exists` when pandoc is missing | `src/renderer/src/components/editorWithTabs/notifications.vue`; `src/main/menu/actions/file.ts:288`; related calls in `src/renderer/src/services/index.ts` | Native Compose snackbar/inline banner; string keys via i18n |

### 5.2 Desktop-only items (per-item declared deviation + equivalent)

| # | MarkText behavior (forensics summary) | Evidence | Deviation and ZY Archive equivalent |
|---|---|---|---|
| 1 | `titleBarStyle` = custom (frameless self-drawn minimize/maximize/close, draggable area) / native; title-bar height per platform 21 (macOS)/32 (others) | `src/renderer/src/components/titleBar/index.vue:12-127,150,187`; `src/main/config.ts:81`; schema `titleBarStyle` | **Declared deviation**: Android has no self-drawn title bar → Compose `TopAppBar` + `enableEdgeToEdge`; the `titleBarStyle` key is kept but does not participate in rendering decisions (baseline comparison only) |
| 2 | Multi-window: `file.new-window` (Ctrl+N), `file.close-window` (Ctrl+Shift+W), `window.minimize`/`toggle-full-screen` (F11)/`toggle-always-on-top`/`zoomIn`/`resetZoom`/`zoomOut`; `openFilesInNewWindow`, `openFolderInNewWindow` | `src/main/menu/templates/window.ts`; `src/main/windows/`; `src/main/commands/`; schema `openFilesInNewWindow`/`openFolderInNewWindow`/`zoom`; `docs/baseline/commands.json` (group=`window`/`file`) | **Declared deviation**: single Activity + multi-tab carries the "window" concept; `zoom*` three commands → in-app font scaling (`fontSize`/`codeFontSize`) and `WebView` zoom (system `fontScale` untouched); `toggle-always-on-top` → no floating window, declared N/A; `toggle-full-screen` → system immersive mode |
| 3 | `keytar` system keychain stores sensitive preferences; `electron-store` + JSON schema stores the rest with validation | `src/main/dataCenter/index.ts`; `src/main/preferences/{index.ts,preferenceFile.ts}`; `src/shared/preferences/schema.json`; deps `keytar ^7.9.0`, `electron-store ^11.0.2` | **Declared deviation**: equivalent: DataStore (89 keys, pre-write validation by preferences.json type/enum/pattern/minimum/maximum) + EncryptedSharedPreferences (sensitive keys); schema validation semantics copied |
| 4 | Pandoc external binary: `--list-extensions` probing, 9 conversion targets (docx/odt/rtf/epub/latex/rst/org/mediawiki/textile), reader options follow `footnote`/`texMathGfm` etc. switches; `showPandocConvert` controls menu display | `src/main/utils/pandoc.ts:18-64`; `src/main/menu/actions/file.ts:186-268`; `src/main/menu/templates/file.ts:181-189`; `src/main/ipc/cmd.ts`; `test/unit/specs/pandoc-{discovery,export,reader,export-notification,export-source-mode}.spec.ts`; schema `showPandocConvert` | **Declared deviation**: Android neither bundles nor shells out to pandoc → ① HTML/PDF via WebView printing; ② docx/odt etc. declared "uncovered features", greyed in UI with reasons, no silent degradation or fake success |
| 5 | `font-list` enumerates system fonts for `editorFontFamily`/`codeFontFamily` selection (autocomplete input) | `src/main/ipc/fonts.ts`; `src/renderer/src/prefComponents/common/fontTextBox/index.vue`; dep `font-list ^2.1.0`; schema's two font keys | **Declared deviation**: Android has no system-font enumeration API → equivalent: built-in allowlist fonts + user picks `.ttf/.otf` via SAF registering a `FontFamily`; font setting semantics unchanged (value still a font-family name string) |
| 6 | `electron-updater`: `autoDownload = false`, available/not-available/downloaded events, `quitAndInstall`, entry in Help/app menu | `src/main/menu/actions/marktext.ts:1-76`; dep `electron-updater ^6.8.12` | **Declared deviation**: updates are the package manager/store's job → equivalent: Play In-App Updates (or "check for updates" jumping to the APK page), no in-app download-install |
| 7 | Folder search/replace by `@vscode/ripgrep` subprocess; constrained by `searchExclusions`/`searchMaxFileSize`/`searchIncludeHidden`/`searchNoIgnore`/`searchFollowSymlinks` five keys; capability probed at startup | `src/main/ipc/ripgrep.ts`; `src/main/ipc/bootInfo.ts`; dep `@vscode/ripgrep ^1.18.0`; schema's 5 keys above (see preferences.json) | **Declared deviation**: SAF-authorized directories cannot be read by external binaries → equivalent: pure-Kotlin recursive `DocumentsContract` scan + glob/regex matching; `.gitignore`-class ignore rules implement only a subset, labeled in settings |
| 8 | `chokidar` watches external modifications (conflict prompts); `watcherUsePolling` polls for network drives | `src/main/filesystem/watcher.ts`; `src/main/filesystem/index.ts`; dep `chokidar ^5.0.0`; schema `watcherUsePolling` | **Declared deviation**: `content://` URIs have no inotify → equivalent: compare `lastModified` on foregrounding/before opening + `FileObserver` for private directories; on conflict offer "reload / keep my version"; `watcherUsePolling` becomes a polling-interval switch |
| 9 | Native app menus: macOS app menu + Dock menu + separate settings-window menu (prefEdit + help); File/Edit/Paragraph/Format/Window/Theme/View/Help eight top-level items | `src/main/menu/templates/index.ts:15-38`; `marktext.ts`; `dock.ts`; `prefEdit.ts`; `help.ts:29-74` (`shell.openExternal` to homepage/releases/discussions/issues/sponsors) | **Declared deviation**: Android has no app main menu → equivalent: "settings page + command palette + long-press context menu" carry all menu actions; Help external links via Custom Tabs; Dock/app menu declared N/A |
| 10 | Printing/PDF depends on the Electron renderer: `webContents.print()` / `printToPDF()` (header/footer, margins, background, export theme) | `src/main/menu/actions/file.ts:117-133`; `src/renderer/src/services/printService.ts`; `src/renderer/src/assets/styles/printService.css`; `docs/EXPORT.md` | **WebView rendering** landing: `WebViewCompat.createPrintDocumentAdapter` + `PrintManager`; three-cell header/footer replicated in print CSS; PDF save-as via SAF; **deviation**: the limitation that pages have no `page-number` field carries over |
| 11 | CLI forms: `--debug`/`--safe`/`-n`/`--read-only`/`--user-data-dir`/`--disable-gpu`/`--disable-spellcheck`/`-v`/`--version`/`-h`; portable builds; Linux desktop integration and environment-variable directories | `docs/CLI.md:8-58`; `docs/PORTABLE.md`; `docs/LINUX.md`; `docs/ENVIRONMENT.md`; `docs/APPLICATION_DATA_DIRECTORY.md`; `src/main/cli/`; `src/common/envPaths.ts` | **Declared deviation**: equivalent: `ACTION_VIEW`/`ACTION_SEND` intents + mime `text/markdown`/`text/plain` and `.md` extension filter; `--read-only` → intent extra; `--safe` → settings "ignore custom shortcuts"; `--user-data-dir`/`--disable-gpu`/portable declared N/A |
| 12 | Developer tools and window reload: `view.toggle-dev-tools` (Ctrl+Alt+I, debug only), `view.dev-reload` (Ctrl+F5, debug only) | `src/main/menu/templates/view.ts:100-116`; `docs/baseline/commands.json` | **Declared deviation**: equivalent: debug builds `WebView.setWebContentsDebuggingEnabled(true)` (Chrome DevTools over ADB) + in-app "reload rendering" button; release exposes no entry |
| 13 | Single instance: a second instance focuses the existing window by default; only `-n`/`openFilesInNewWindow` opens a new window | `src/main/index.ts`; `src/main/windows/`; schema `openFilesInNewWindow` | **Declared deviation**: Android is naturally single-instance → `launchMode=singleTask` + `onNewIntent` funneling into tabs; `openFolderInNewWindow` equivalent "new task stack" (`FLAG_ACTIVITY_MULTIPLE_TASK`, off by default) |
| 14 | Auto-save: `autoSave` + `autoSaveDelay` (minimum 1000, default 5000), menu item `autoSaveMenuItem` | schema `autoSave`/`autoSaveDelay`; `src/main/menu/templates/file.ts:128-131`; `src/main/menu/actions/file.ts`; `src/renderer/src/store/editor.ts` | Native Compose: coroutine `debounce(autoSaveDelay)` writing SAF streams; **deviation**: Android has no "save before window close" hard guarantee → `onStop`/`onPause` force flush + crash recovery relies on session-restore keys |
| 15 | App data directory (preferences/dictionaries/export themes/logs) has a fixed location openable from the menu; logs via `electron-log` | `docs/APPLICATION_DATA_DIRECTORY.md`; `src/main/preferences/preferenceFile.ts`; dep `electron-log ^5.4.4` | **Declared deviation**: directory not exposed → equivalent: `context.filesDir` (+ optional SAF root); "open data directory" becomes SAF picker/export archive; logs via Logcat + in-app ring file, exportable in settings |
| 16 | Spell dictionaries and languages distributed by Electron (Hunspell dictionaries auto-downloaded online) | `docs/SPELLING.md`; `src/main/spellchecker/index.ts` (`availableSpellCheckerLanguages`) | **Declared deviation**: dictionaries become bundled resources or SAF manual import; `spellcheckerLanguage` enum values are the in-app supported list |
| 17 | Image uploader PicGo (external CLI), secrets into the system keychain | See §5.1 "Images · uploader / upload secrets" rows | **Declared deviation**: equivalent: Ktor direct image-host upload + Keystore; no "PicGo executable path" input (that UI in `src/renderer/src/prefComponents/image` is not implemented) |

### 5.3 Known blanks (honest declarations, so the Kotlin side does not invent)

1. `KEYBINDINGS_WINDOWS.md` measuredly has only **8 tables** (File/Edit/Paragraph/Format/Window/View/Tabs/Misc), **no** select, theme, help, or preferences shortcut tables: theme and help menus exist but have no default keys; selection has only `edit.select-all`. Evidence: `src/main/menu/templates/index.ts:29-38`, `theme.ts:54-79` (radio items have no accelerator), `help.ts`, `prefEdit.ts:28-30`.
2. In commands.json, **17 commands have null accelerator** (`-` in the docs tables) and must not be given invented keys, e.g. `file.move-file`, `file.print`, `file.rename-file`, and beyond `file.export-file.pdf`: `edit.copy-as-html`, `format.superscript`, `format.subscript`, `window.zoomIn`/`zoomOut`/`resetZoom`, `window.toggle-always-on-top`, `file.quick-open-recent`.
3. In preferences.json, `defaultDirectoryToOpen` and `language` have **no default** (marked `hasDefault=false`): `language` is judged by system locale on first launch; hardcoding a default would permanently override that judgment (the schema description says so verbatim).
4. markdown-syntax.json's `enabledBy` is per-item manual forensics (each with an `enabledByEvidence` quote); **29 are empty**, meaning "the docs mention no switch" — not inferable as "has a switch". Whole-word scanning false positives `language`/`zoom`/`theme` were explicitly removed, with traces in the `derivation` field.
5. Version `0.24.0-dev` comes from `package.json` (root and `packages/desktop` agree); theme count 33 from `docs/THEMES.md` and `theme.ts` (`assets/themes/*.theme.css` measured 32 + 2 under `src/renderer/src/assets/themes/export/`, the counting-basis difference vs THEMES.md's 33 explained in row 8 of the source).
6. This table does not cover: `packages/muya` editor-kernel DOM/CodeMirror details (only syntax-related paths cited), `docs/FAQ.md`, `docs/INSTALLATION.md`; a kernel-level baseline needs its own forensics round if required.

### 5.4 Implementation status (2026-11-12)

| Surface | marktext (0.24) | ZY Archive | Evidence |
|---|---|---|---|
| Editor | Block model + hidden delimiters | Implemented (BasicTextField + VisualTransformation) | `M3-editor2.png` |
| Three views | Source / typewriter / focus | Source/WYSIWYG/preview implemented (typewriter/focus not done) | `state.txt` |
| 89 preferences | preferences.json | Implemented (panel searchable, grouped, typed controls) | `settings-89.png` |
| 96 commands | commands.json | Panel implemented (26 executable, rest marked desktop-only) | `cmd-trace.png` |
| Shortcuts | Full accelerators | Display only, physical keys unbound | Command palette column |
| Sidebar | File tree/search/outline | Four pages implemented (incl. folder full-text search) | `core-search.png` |
| Tabs | Multi-tab | Implemented (dirty marks/close/switch) | `core-doc.png` |
| Export | HTML / PDF / image | HTML ✅, PDF ✅ (system print), image export not done | `core-export` 14 tests |
| Images | Rendering + zoom viewer | Implemented (SAF relative paths + fullscreen zoom viewer) | `saf-seed6.png` |
| Math | KaTeX | Source-card display, KaTeX bitmap unfinished | B-038 |
| mermaid/flowchart/sequence | Supported | Implemented (offline WebView station) | `render-blocks.png` |
| Media | video/audio | Implemented (Media3 playback + fullscreen viewer) | `MediaBlock` |
| Clipping import | — | Implemented (5 documents zero loss, idempotent) | `core-import` 15 tests |
| i18n | en/zh-CN etc. | Not done (hardcoded Chinese) | — |
| Spell check | Yes | Not done | — |

## 6. Forensics: ZY Clipper (`com.zy.clipper`) On-Disk Data Format

> Purpose: serve as the **importer's** specification. Forensics date: 2026-11-11 (Asia/Shanghai) · Host: aarch64 Android 16 (bionic) · Subject: **installed APK** (forensics closed, see §6.1/6.2) + 5 real exported corpus documents from the installed app. Marking convention: **[verified]** = reproducible command and output exists; **[code-level]** = from decompiling the installed APK and re-checked against raw dex constants, but not observed at runtime; **[conjecture]** = explanatory hypothesis, not closed.

### 6.1 Conclusion summary

1. **[verified] Installed version closed**: `pm path com.zy.clipper` yielded base.apk; `jadx 1.5.6` decompiled successfully (50 .java files). Installed is **versionName 1.2 / versionCode 3** — not the source project's `app/build.gradle` 1.0/1.
2. **[verified] Installed APK and source project agree semantically on "format-related code"** (string-constant sets of 15 key classes compared + raw dex constant hits). The version difference's origin: the real build script `build.sh:22` hardcodes `--version-code 3 --version-name 1.2`, while `app/build.gradle` (1.0/1) is not used by that build path — stale metadata.
3. **[verified] The measured corpus Markdown is neither "clean template" nor "YAML front-matter" but a fourth form**: `Template.preset(1)` (Obsidian callout). All 5 md files **start with three lines** `> [!info] …` / `> Source: …` / `> Author: … · yyyy-MM-dd` (Chinese labels in the original), **none** contains `---` front-matter. Reason: the installed version introduced a template engine, `Prefs.template()` defaults to **1** and `Prefs.useTemplateEngine()` defaults to **true**, so `MarkdownExporter.build()` returns `Template.apply()`'s result directly after generating the body, **skipping the built-in three-template branch wholesale**. This is the largest deviation from the brief's "known facts"; the importer must treat it as the main form.
4. **[verified] Asset references can dangle in batches**: the GitHub-poisoning article references 19 local assets, only 1 exists on disk; the DeepSeek Harness article references 1, assets directory empty. MediaStore-side assets row count (38) matches disk exactly → the loss happens at "publish to shared storage", not at md generation.
5. **[verified] `" (1)"` is appended to file names only, not directory names**: directory names are first truncated by `sanitizeFolder` to **60** characters; file names are not truncated, and on name collision MediaStore appends `" (1)"` (measured `…-3-20261108 (1).md`).
6. **[code-level] The SQLite structure can be given in full** (`zy_clipper.db`, `VER=6`, `clips` 23 columns + `notes` 7 columns, DDL verbatim in §6.8); **[verified] but real in-database data is unobtainable**: `/data/data/com.zy.clipper` is `Permission denied` even for uid 2000 (Shizuku shell), the package is not DEBUGGABLE (`run-as: package not debuggable`), and `/storage/emulated/0/Android/data/com.zy.clipper` does not exist → **row-level value distribution of the DB is an unclosed item**.

### 6.2 Forensics environment and command record

PATH must be supplemented manually (`~/bin` is not on the default PATH; non-interactive shells do not read `~/opt/env.sh`):

```bash
export HOME=/data/data/com.dsharnessmobile.shell/files/home
export PATH=$HOME/bin:$HOME/opt/jdk/bin:$HOME/../usr/bin:/system/bin
```

| # | Command | Key output (summary) |
|---|---|---|
| 1 | `pm path com.zy.clipper` | `package:/data/app/~~<redacted>==/com.zy.clipper-<redacted>==/base.apk` |
| 2 | `ls -l <that path>` | `-rw-r--r-- 1 system system 303463 Nov  8 11:23 …base.apk` (world-readable, `cp` succeeds directly, no detour via /data/local/tmp) |
| 3 | `md5sum $HOME/tmp/zyclip/base.apk` | `bcfdd5172f4a2b729ee94e07cb087004` |
| 4 | `aapt2 dump badging base.apk` | `versionCode='3' versionName='1.2'`, `minSdkVersion:'21'`, `targetSdkVersion:'34'`, `application-label:'ZY Clipper'`, launcher `com.zy.clipper.MainActivity` |
| 5 | `jadx -j 4 --no-res --no-debug-info -d src base.apk` | `INFO - done`; 50 .java files (48 source + `R.java` + 1 lambda synthetic class) |
| 6 | `unzip -o base.apk 'classes*.dex'` then `grep -a -F <constant> classes.dex` | classes.dex 370568 bytes (ZIP timestamp Nov 8 11:18). Hits: `zy-clip/1`×1, `CREATE TABLE clips`×1, the note-callout literal ×1, `> [!info] `×2, the abstract-callout literal ×1, the "clipped at" literal ×1, `keywords: [`×1, `assets/`×4, `<u>`×1, `</u>`×1, the Download/ZY-Clipper path literal ×6, `yyyyMMdd-HHmmss`×1; `strings -a` additionally yielded §6.8's two complete DDLs directly |
| 7 | Shizuku channel `id; ls -l /data/data/com.zy.clipper` | `uid=2000(shell) … context=u:r:shell:s0`; `ls: /data/data/com.zy.clipper: Permission denied` |
| 8 | `run-as com.zy.clipper ls -l databases` | `run-as: package not debuggable: com.zy.clipper` |
| 9 | `dumpsys package com.zy.clipper` | `versionName=1.2`, `dataDir=/data/user/0/com.zy.clipper`, `flags=[HAS_CODE ALLOW_CLEAR_USER_DATA ALLOW_BACKUP KILL_AFTER_RESTORE]` (no DEBUGGABLE) |
| 10 | `ls -d /storage/emulated/0/Android/data/com.zy.clipper` | `No such file or directory` (as the brief said) |
| 11 | `find` on the Download clipper root | 43 files = **5 .md + 38 images** (by extension webp 29 / jpeg 8 / avif 1); 4 in `Crack/`, 1 at library root |
| 12 | `content query --uri content://media/external/downloads --projection _display_name:relative_path:mime_type:_size:date_added --where "relative_path LIKE '%<clipper root>%'"` | 52 rows: 5 `.md` (`mime_type=text/markdown`), 38 `/assets/`, 9 directory rows (`mime_type=NULL`); `relative_path` matches disk paths verbatim |
| 13 | `grep -rl "zy-clip/1" /storage/emulated/0/Download` | Empty → no JSON export product anywhere in shared storage (JSON is written only to private cache, §6.4) |
| 14 | Manifest `provider` + Shizuku `content query --uri content://com.zy.clipper.fileprovider/clip/<path>` | Installed manifest contains `.ClipProvider`, `authorities=com.zy.clipper.fileprovider`, **`exported=false`**; shell call gets `SecurityException: Permission Denial: opening provider com.zy.clipper.ClipProvider from (null) (pid=…, uid=2000) that is not exported from UID 10328` ⇒ **the ContentProvider route to the private DB/files is sealed** (incidentally yielding app UID=10328) |
| 15 | `find /storage/emulated/0 -name article.json -o -name images.json -o -name <self-test report>.json …` | All empty ⇒ self-test/debug products (`cacheDir/debug`, `images.json` in zips) never appeared in shared storage |
| 16 | Honor cloud-drive content-cache scan (694 files; criteria incl. `zy-clip/1`, `> [!info]`, `clipped:`, the notes-divider literal, ZY asset-name regex) | Hit **17** txt-form files (`/storage/emulated/0/Honor/CloudDrive/.fileContent/<hash>/.md`, containing the notes divider); **0** `zy-clip/1`, **0** `> [!info]`, **0** ZY asset names. Further `grep -a -F`: their body strings (test-article fixture strings) are **all absent from classes.dex**, existing only in the source project's `tools/jvmtest/TestExporters.java` and `work/fixture.json` ⇒ **judged engineering self-test products synced by the cloud drive, not evidence of the installed app's format** (§6.16) |
| 17 | `d2j-dex2jar` (attempt to convert dex to jar and run installed bytecode on the JVM) | `command not found`, no `d2j-*` in `$PREFIX/bin` or `~/bin` (contradicting the host's global memory "d2j-dex2jar installed") ⇒ switched to running "jadx-decompiled source + project android stubs", §6.16 |

> Row 6 is the **anti-forgery step**: jadx's key products are re-hit against `classes.dex` raw bytes, avoiding "the decompiler's rewriting style being taken as fact".

### 6.3 Version-consistency judgment

- **[verified]** Installed APK = versionName **1.2** / versionCode **3**; classes.dex 370568 bytes (ZIP timestamp 11-08 11:18, APK 11-08 11:23), same batch.
- **[verified]** `ZY-clipper/build.sh:22`'s `aapt2 link` arguments are exactly `--version-code 3 --version-name 1.2`; `ZY-clipper/app/build.gradle:12-13` still says `versionCode 1 / versionName '1.0'`. ⇒ **The brief's "versionName 1.0" came from the unused Gradle script; all conclusions here follow installed 1.2.**
- **[verified]** All 48 source .java files exist same-named in the decompiled product; the decompiled side adds `R.java` and `ReaderActivity$$ExternalSyntheticLambda1.java` (tool products).
- **[verified]** Per-file text still differs after "strip comments + normalize whitespace" — differences all from jadx control-flow restoration, variable renaming (`str2/sb/i2`), and `Throwable` reordering; further **string-constant-set** comparison over 15 format-related classes shows **no substantive difference** beyond two pseudo-differences (① source writes long strings as multi-segment `+` concatenation, jadx folds them into one; ② differing comment-stripping boundaries causing truncated strings). Typical: `Template.DEFAULT` is 10 concatenated segments in source ↔ 1 complete string in dex, character-identical.
- Conclusion: the format specification below **applies to both the source project and installed 1.2**; where they might fork, dex hits are the final authority.

### 6.4 On-disk path model

**Public library (= the importer's input root)** — **[code-level]** `store/PublicStore.java`:

- `ROOT_NAME` is the clipper's Chinese name; `REL_BASE = Environment.DIRECTORY_DOWNLOADS + "/" + ROOT_NAME` ⇒ **`Download/<clipper root>`**.
- `relPathFor(String... parts)`: from that root, applies `sanitizeFolder` to **each** argument segment; **empty segments skip the whole level**; non-empty segments get a `/` prefix.
- The only user-data publishing entry (call site in `ReaderActivity.publishWithAssets()`):

```java
String stem   = file.getName().replaceFirst("\\.[^.]+$", "");   // strip extension
String folder = (item != null && item.folder != null) ? item.folder : "";
PublicStore.publishPath(ctx, mdFile,    null, null, folder, stem);             // the document itself
PublicStore.publishPath(ctx, assetFile, null, null, folder, stem, "assets");   // each image
```

⇒ Structure is fixed: **`Download/<root>/<category>/<filename-stem>/<name>.<ext>`**, images in its `assets/` subdirectory; **empty category means one level less** (measured at library root: `WQARK WQARK-20261111/`).

**[verified]** Each asset publishes only when `file.length() >= 64`, and **single-image failures are silently swallowed by try/catch** (`ReaderActivity:1458-1464`) ⇒ the mechanism entry for §6.10's "19 references / 1 on disk" (**[conjecture]** as to the specific exception, §6.14).

**Android 10+ via MediaStore, 9 and below via bare files** — **[code-level]** `publishPath`:

- `SDK_INT >= 29`: `contentResolver.insert(Uri.parse("content://media/external/downloads"), {_display_name, mime_type, relative_path, is_pending=1})` → write stream → `is_pending=0` (failure of that update ignored); any exception → `contentResolver.delete(uri)` then throw. **[verified]** MediaStore `relative_path` corresponds verbatim to disk (this host is Android 16 ⇒ all measured corpus took this path).
- `SDK_INT < 29`: `legacyDir(parts)` = `/storage/emulated/0/Download/<root>/<sanitizeFolder(each segment)>/` written directly, plus a `MEDIA_SCANNER_SCAN_FILE` broadcast.
- `_display_name` uses the **source file name** (`file.getName()`), not passed through `sanitizeFolder` ⇒ **the 60-char directory truncation does not apply to file names** (measured file names 72/68 chars).
- Missing `mime_type` is derived from extension by `Saver.mimeFor()`: `md→text/markdown`, `json→application/json`, `html→text/html`, `epub→application/epub+zip`, `docx→application/vnd.openxmlformats-officedocument.wordprocessingml.document`, `zip→application/zip`, `txt→text/plain`, `pdf→application/pdf`, `png→image/png`, others `application/octet-stream`.
- ⇒ The measured `" (1)"` suffix is **MediaStore's own de-duplication product**; the app code has no such naming logic (no `" ("` string in `Saver`/`PublicStore`).

**Private working directory (importer cannot read; for understanding product origins)** — **[code-level]** `store/Saver.java` / `store/Migrator.java`:

- `workRoot(ctx) = ctx.getCacheDir()/work`; `clipsRoot() = workRoot()`.
- `clipDir(ctx, article)` = `<work>/<sanitizeFilename(safeTitle(), 56)>-<yyyyMMdd-HHmmss>` (`Locale.CHINA`); if that directory exists and is **non-empty**, try `…-2`, `…-3` in turn; then create the `assets/` subdirectory and write the absolute path into `article.dirPath`.
- **Every clip** writes the `zy-clip/1` JSON as `<clipDir>/article.json` (`ReaderActivity:2717`) ⇒ **why shared storage shows no JSON** (consistent with forensics command 13 hitting empty).
- `cacheDir(ctx) = getCacheDir()/imgcache`: original-image cache, file name = `Util.sha1(src) + "." + sniff(bytes)`; `clearCache()` recursively deletes and returns freed bytes.
- `Migrator.LEGACY_DIRS = {"clips", "cache", "debug"}`: `cleanLegacy()` **recursively deletes** these three old directories under `getExternalFilesDir(null)` ⇒ old-version data may already be cleared (consistent with `/storage/emulated/0/Android/data/com.zy.clipper` not existing).
- There is also a debug path `getCacheDir()/debug/article.{json,md}` (`ReaderActivity:2723-2725`), whose md uses **`imgMode=1` (remote image links)**, a different form from formal exports.

### 6.5 File and directory names: algorithms + measured reverse-checks

**File names** — **[code-level]** `Exporters.fileName(article, prefs)`:

```text
base = Util.sanitizeFilename(article.safeTitle(), 56)
date = new SimpleDateFormat("yyyyMMdd", Locale.US).format(clippedAt)
prefs "name_tpl" (default 1):  0 -> base    1 -> base + "-" + date    2 -> date + "-" + base
```

**[code-level]** `Util.sanitizeFilename(s, limit)` per-character rules:

1. `\ / : * ? " < > |` and **all control characters with code point < 0x20** → replaced with space. **Full-width `：`, `－`, `。`, `、`, `，` are not in the replacement table and are kept verbatim** (measured directory names contain full-width `：`).
2. Consecutive spaces collapse to 1; leading spaces dropped.
3. `trim()`.
4. Loop-remove **leading dots** (trim again after each).
5. **When overlong, truncate to `limit` and `trim()` again**.
6. Loop-remove **trailing dots**.
7. Empty result → `"clip"`.

**Directory names** — **[code-level]** `PublicStore.sanitizeFolder(s)`: the same character replacement / space collapsing / leading-trailing dot removal, but **cap fixed at 60**, `trim()` after truncation, **no `"clip"` fallback (may return empty → that level is skipped wholesale)**. Two order differences from §6.5 file names: `sanitizeFilename` is "truncate → then strip trailing dots", `sanitizeFolder` is "strip trailing dots → then truncate".

**[verified]** All 5 measured documents pass reverse-checks (script assertions `fileTitlePart == sanitizeFilename(title,56)` and `clipDir == sanitizeFolder(fileTitlePart + "-" + date)`, 5/5 true):

| Title chars | File-name title segment | Directory name | Judgment point |
|---|---|---|---|
| 58 | 56 (truncated) | 60 (truncated) | Truncation evidence; file additionally given `" (1)"` by MediaStore |
| 39 | verbatim | verbatim + `-20261108` (48) | No truncation triggered |
| 31 | verbatim | 40 | No truncation triggered |
| 60 | 56 (truncated) | 60 (truncated) | **Callout title ≠ file-name title segment** |
| 11 (`WQARK/WQARK`) | `WQARK WQARK` | 20 | **Measured evidence of `/` → space** (not just code inference) |

> Row 4 yields a constraint that must enter the specification: **never reverse-derive the title from the file name**; titles come only from the md header.

### 6.6 Markdown actual output format

**Overall assembly order (installed 1.2)** — **[code-level]** `Exporters.run(ctx, host, "md", article, dir, prefs)`:

```java
Annotate.applyToBlocks(article);                     // land each note onto run.markColor / run.markNo
Opt opt = HtmlExporter.options(article, prefs, prefs.mdInlineImages() ? 2 : 0, "assets/");
opt.baseDir = dir;
String md = MarkdownExporter.build(article, prefs, opt);
if (md.length() > 491520) { /* downgrade 1: regenerate with relative paths */ }   // lastNote="embedded images would push md over 480KB; switched to relative references"
if (md.length() > 491520) { md = MarkdownExporter.dropImages(md); } // lastNote="md still too large; image references dropped (images beside it), body kept whole"
Saver.writeText(dir, fileName + ".md", md);          // UTF-8
```

**[code-level]** `MarkdownExporter.build(article, prefs, opt)` internal branch order (decides what forms the importer will see):

```text
1) body = blocks.isEmpty() ? (article.markdown == null ? "" : article.markdown) : fromBlocks(blocks)
2) If blocks empty: body = Annotate.markMarkdown(body, article)   // text-method fallback for == only without block structure
3) If opt != null and blocks non-empty and fromBlocks(blocks) non-blank: body = fromBlocks(blocks) (recomputed)
4) body = rewriteImages(body, article, opt)
5) template = (prefs == null) ? 1 : prefs.template()
6) [installed default goes here] prefs != null && prefs.useTemplateEngine() == true &&
   Template.apply(prefs.activeTemplate(), article, body) non-blank  =>
       out = that result
       If the active template string (lowercased, spaces removed) lacks "{{notes}}"  ->  out += Annotate.notesMarkdown(article)
       return out.endsWith("\n") ? out : out + "\n"
7) [only when the template engine is off] built-in templates: template == 0 -> clean; else -> YAML(+optional summary/original callout)
   out += Annotate.notesMarkdown(article); return out
```

**Main form: `Template.preset(1)` (measured 5/5 hits)** — **[verified]** dex/decompiled character-identical (`·` is U+00B7 with a space each side; line breaks are real newlines; the Chinese labels are shown in English here):

```text
> [!info] {{title}}
> Source: {{url}}
> Author: {{author}} · {{date}}

{{summary}}

{{content}}
{{notes}}
```

Variable expansion (`Template.valueOf`, keys case-insensitive):

| Variable | Source | Format |
|---|---|---|
| `{{title}}` | `article.safeTitle()` | Verbatim, **no truncation, no escaping**; empty title falls back to "Untitled article" (Chinese literal) |
| `{{url}}` | `article.url` | Verbatim |
| `{{author}}` | `article.byline` | May be empty ⇒ `> Author:  · 2026-11-08` appears (measured 4/5 empty) |
| `{{date}}` | `clippedAt` | `yyyy-MM-dd` (`Locale.CHINA`) = **clip date, not publish date** |
| `{{time}}` | `clippedAt` | `HH:mm` (`Locale.CHINA`) |
| `{{summary}}` | `article.summary` | **Bare paragraph, no callout, no `>` prefix** (installed preset(1) does not use `> [!abstract]`) |
| `{{content}}` | §6.6 step 4's body | Image rewriting already done |
| `{{notes}}` | `Annotate.notesMarkdown(article)` | See notes appendix below; empty string when no notes |
| `{{tags}} {{keywords}} {{words}} {{excerpt}} {{lang}} {{site}}` | Same-named fields | `tags` comma string; `keywords` joined with `, `; this preset does not use them ⇒ **these fields are absent from the measured corpus** |

**[code-level]** `Template.apply` fault tolerance: missing `}}` → output verbatim; unknown variable → **kept verbatim as `{{name}}`**; empty/blank template string → use `DEFAULT`; `Prefs.template()==3` with empty template body also falls back to `DEFAULT`.

**Alternative form A: `preset(0)` = `Template.DEFAULT` (standard front-matter)** [reproduced by the §6.16 case B0 live run] — **[verified]** complete string after dex folding:

```text
---
title: {{title}}
source: {{url}}
author: {{author}}
clipped: {{date}} {{time}}
tags: {{tags}}
---

# {{title}}

{{content}}
{{notes}}
```

⇒ **This YAML key set/order differs from the built-in templates below**: `source`/`author`/`clipped`/`tags`, values **unquoted**, `clipped` a bare value like `2026-11-08 13:44` ("date space time").

**Alternative form B: built-in three templates (only when `tpl_engine=false`)** [reproduced by §6.16 cases A0/A1/A2 live runs, character-identical] — **[code-level]** character by character:

- **Template 0 (clean)**:

```text
# <safeTitle>

> Source: <url>
>
> <metaPlain> · Clipped at <yyyy-MM-dd HH:mm>

<body>
<notes>
```

  `metaPlain` = `byline` (only if non-empty) + `" · "` + `siteName` (only if non-empty, and the `" · "` is added only when something precedes) + **unconditional** `" · " + words + " words"` (Chinese unit literal). ⇒ With both empty it produces a leading `" · 1234 words"` (**importer parsing of this line must allow a leading `·`**).
- **Template 1 (YAML front-matter)**: fixed key order, empty-value keys omitted whole-line; **values double-quoted via `yq()`**:

```text
---
title: "…"          # safeTitle
source: "…"         # url
site: "…"           # only if siteName non-empty
author: "…"         # only if byline non-empty
published: "…"      # only if published non-empty
clipped: "yyyy-MM-dd HH:mm"
words: 1234
description: "…"    # only if excerpt non-empty
cover: "…"          # only if cover non-empty
summary: "…"        # only if summary non-empty
keywords: ["a", "b"] # only if keywords non-empty
---

# <safeTitle>

> [!abstract] Summary
> <summary: each newline → newline + "> ">

<body>
<notes>
```

  `yq(s)`: `null` → empty string; otherwise double-quote wrapped, backslashes doubled, double quotes escaped as backslash+quote. **Newlines are not escaped** ⇒ a title containing newlines produces YAML-breaking multi-line values (importer implements lenient parsing, R11/R13).
- **Template 2 (Obsidian callout)**: after template 1's front-matter, before the body, additionally:

```text
> [!info] Original
> [<shorten(url)>](<url>) · <byline>     # when byline empty, the trailing " · " part is omitted
```

  `shorten(url)`: strip `^https?://`; ≤42 chars verbatim; otherwise first 40 chars + `"…"`.

**Block rendering `fromBlocks(article)` (shared by all three forms)** — **[code-level]** each block renders to a string, then separator rules apply:

| Block type `t` | Output | Notes |
|---|---|---|
| `h1`…`h6` (length 2, first char `h`) | `#` × (`t.charAt(1)` − `0`) + one space + inline rendering | No trailing space; empty text drops the block |
| `pre` | `fence + lang + newline + code + newline + fence`; `fence` = backticks × max(3, longest backtick run in code + 1) | **Language directly after backticks, no space** (measured ```plaintext ×4, ```markdown ×1) |
| `img` | `![alt](src)`, newlines in alt → spaces | Alt **not Markdown-escaped** (a `]` breaks syntax) |
| `hr` | Three hyphens `---` | |
| `table` | GFM: each row = pipe + space + cell + space + pipe …; cell content inline-rendered then pipes escaped as backslash+pipe, newlines→spaces; separator row inserted after the first row (` --- ` per column); all-empty rows removed; whole block trimmed | Measured corpus **0 tables** |
| `li` | Indent = 2 spaces × `depth`; unordered `- `; ordered "ordinal (>0 uses itself, else 1) + `. `"; task adds `[x] ` or `[ ] `; then inline rendering, trimmed | |
| `quote` | Split by newlines, each line prefixed `"> "`, result trimmed | Measured 28 `> ` lines |
| Other (`p`) | Inline rendering then trim; blank drops the block | |

**Separator rules (exact)**: adjacent items each carry a class mark (top-level unordered list `liu0`, top-level ordered `lio0`, list items with depth `liu<d>`/`lio<d>`, everything else `x`):

- `prev == cur` and is `liu0` or `lio0` (same top-level list class) → **single** newline;
- `prev` and `cur` both start with `li` and `depth(cur) >= depth(prev)` → **single** newline;
- Otherwise → **blank line** (two newlines).

The result string has **no** trailing newline (the template's `{{content}}` carries one after it). ⇒ But **heading blocks are the exception**: in `fromBlocks` a heading item carries its own newline, plus the separator newlines ⇒ measured **two blank lines** after every body heading (R21).

**[code-level]** With no block structure (`blocks` empty), body takes `article.markdown` verbatim, passing only `Annotate.markMarkdown` + `rewriteImages`, **without** the table's normalization.

**Inline rendering `runsToMd(runs)`: escaping, emphasis order, highlight triggering** — **[code-level]** each run gets these wrappings in sequence (**order is nesting priority; the importer must unwrap in reverse**):

```text
escMd(text) -> backtick code -> **bold** -> *italic* -> ~~strike~~ -> [text](href) -> ==mark== or <u>mark</u>
```

- `escMd`: prefixes `\` before these 6 characters: `*`, `_`, `[`, `]`, backtick, `~`; **math segments between two dollar signs are copied whole, unescaped** (no closing dollar → treated as ordinary characters).
- `code`: backtick count = `maxBacktickRun == 0 ? 1 : maxBacktickRun + 1`; if content starts and ends with backticks, pad one space each side.
- `href`: wrapped as a link only when non-empty and **not starting with `javascript:`**; newlines in link text → spaces.
- **Highlight (key to this topic)**: only when `markColor >= 0` and the wrapped text `trim()` is non-empty:

```text
markColor == 4   ->  <u> … </u>
other markColor  ->  == … ==
```

  - Adjacent runs **of the same color merge** (no repeated open/close); on color change, close the old mark then open the new; at traversal end, close if still open.
  - The whole string finally clears empty marks `====` and `~~~~`; **the `<u>` side has no corresponding cleanup**.
  - Color domain (`util/Marks.java`): `NONE = -1`, `UNDERLINE = 4`, named slots `SLOTS = {0,1,2,3,5,6,7,8}` for yellow/green/blue/red/purple/orange/cyan/pink, custom color = `0x01000000 | rgb` (≥16777216). **Everything except 4 (underline) collapses to `==` ⇒ color is unrecoverable from Markdown.**
  - `markNo` (which note it belongs to) **is not written into Markdown** (only used for HTML color overlay).
- **[verified]** The sole measured highlight sample (that article's line 78, middle ellipsis added by the author):

```text
==*DeepSeek Harness* has now preliminarily formed a user and developer ecosystem scale, …… and may get heavier.==
```

  I.e. `==` wraps outermost, `*italic*` retained inside ⇒ when parsing, **strip `==` first, then `*`**.
- **[verified]** Whole-corpus statistics: 1 legal `==…==` highlight, 0 `<u>`; escape counts: backslash+underscore 9, backslash+left-bracket 2, backslash+right-bracket 2, others 0.
- **[verified]** Empty runs produce garbage sequences (4 asterisks): measured 2 places — `****III. Statistics**`, `****VII. Appendix**` ⇒ **the importer must not treat 4 consecutive asterisks as an emphasis pair boundary** (the app does not guard bolding empty content).
- **[code-level]** Fallback path `Annotate.markMarkdown(text, article)` (only when `blocks` empty): per note, take `quote.trim()` (length ≥2), first `indexOf` in the original text, else `indexOf` in **whitespace-normalized** text; on hit insert `==` + **the normalized quote string** + `==`. Consequences: ① this path **only produces `==`, never `<u>`**; ② inserted text may differ in whitespace distribution from the original; ③ each note hits only the **first** occurrence.

**Notes appendix (character by character)** — **[code-level]** `Annotate.notesMarkdown(article)`: empty `article.notes` → **empty string**; otherwise outputs:

```text
two newlines + "---" + two newlines + "## 📝 My Notes" (Chinese literal) + two newlines
per note:
  "> [!note] Note " + number + newline   (Chinese label literal)
  if quote.trim() non-empty: split by newlines, each line outputs  >  then  ASCII double quote + that line + ASCII double quote + newline
  if annotation text trim non-empty: output ">" + newline + "> " + trimmed text + newline
  one more newline after each note
```

- Quote lines use **ASCII straight double quotes** (measured `cat -A` line ends show `"$`), **no Markdown escaping**.
- Multi-line quotes ⇒ multiple `> "…"` lines; before the annotation, a **bare `>`** line (`>` with no trailing space) then `> text`.
- `number` comes from `ClipStore.notes()` ordered by `block_index ASC, id ASC`, 1-based; **deleted notes cause gaps ⇒ not guaranteed consecutive**.
- **[verified]** The sole article with notes ends: `…` + newline + `---` + notes heading + `> [!note] Note 1` + `> "…"` + blank line, the whole file ending with **two newlines**; the other 4 have no appendix and end with a **single newline**. Exactly the observable result of §6.6 step 6 (template already contains `{{notes}}`, no duplicate append + guarantee at least one trailing newline).
- **[code-level]** There is also `MarkdownExporter.withNotes(md, notes)` (same shape as `notesMarkdown`, but numbering re-sequenced 1..n by input list): **called by no class in the dex call graph** ⇒ the importer need not adapt separately.

**Image-reference rewriting and downgrade chain** — **[code-level]** `rewriteImages(body, article, opt)` iterates `article.images`, target string by `opt.imgMode`:

```text
imgMode==1 (IMG_REMOTE)  or  !img.ok  or  img.file==null  ->  img.src (keep remote original link)
imgMode==2 (IMG_EMBED)                                    ->  BlocksHtml.dataUri(opt.baseDir, img), falling back to img.src if unavailable
imgMode==0 (IMG_ASSETS, default)                          ->  (opt.assetsPrefix ?? "assets/") + img.file
Then literal replacement on body: whole "](\" + img.src + \")\" replaced with "](\" + target + \")\"
```

Three direct consequences for the importer:

1. **Literal replacement, not regex**: only the `](src)` form is rewritten, alt does not participate; multiple occurrences of the same `src` are all replaced at once; if two different `Img`s share one `src`, **the second's file never takes effect** (references still point at the first file).
2. Markdown default `imgMode = mdInlineImages ? 2 : 0`, `assetsPrefix = "assets/"` ⇒ normal products are **`assets/<NN>-<slug>-<sha1_10>.<ext>`** (measured 57 local references all conform). But "copy as Markdown" and the debug directory's `article.md` use `imgMode=1` ⇒ **the same article may produce remote-URL form** (`ReaderActivity:629, 2725`). **All three forms (`assets/`, `data:`, `http(s)://`) must be accepted** — measured corpus references are 100% `assets/` form, the other two are code-level evidence.
3. Size downgrade: over 480KB, first regenerate with relative paths; still over, `dropImages()` — that method **first** tries deleting `![…](data:…)`, and only if length is unchanged (meaning there was no data URI) deletes all `![…](…)` ⇒ **"body complete, zero image references" md can occur**; do not conclude the article had no images from that.

### 6.7 Assets file naming and image bodies

**[code-level]** `ImageCodec.fileName(index, srcUrl, ext)` four-segment form (`Locale.US`):

```text
%02d  -  sanitizeFilename(basename of URL(src).getPath() minus extension, 24) (empty -> img)  -  first 10 lowercase hex of sha1(src)  .  ext
```

- Segment 1 is the **image's index within the article** (0-based; ≥100 takes 3 chars).
- Segment 3 is the **first 10 of the remote URL's SHA-1** ⇒ usable as a strong "same original image across entries, de-dupe/recover" criterion. **[verified]** All 38 files conform, e.g. `00-9c680db585f748b382b0fb0a-639c945c6c.webp`, `00-26-process-commandline-bab6b5c8c5.jpeg`, `16-133110d5dcpw37ckx5n7kz-ec953538ea.avif` (that URL path segment had no extension ⇒ slug keeps the original name).

**[code-level]** `ext`/`mime` are decided by `ImageCodec.decide(sniff(bytes), original byte count, w, h, hasAlpha, isAnimatedGif, imagePolicy, maxEdge, jpegQuality, decoderSupportsWebp)`:

| imagePolicy (`prefs.img_policy`, default 0) | Behavior |
|---|---|
| 0 smart | gif kept (animated reason=`keep-animated-gif`, still `keep-gif`); svg → `keep-vector`; **webp/avif kept** → `keep-modern`; png with alpha → `keep-alpha-png`, otherwise (≤40960 bytes or w×h ≤20000) → `keep-flat-png`, larger → convert to jpeg `photo-to-jpeg`; jpeg → `keep-jpeg`; unrecognized → `unknown-keep` |
| 1 | Non-jpeg all convert to jpeg (`force-jpeg`) |
| 2 | Non-png all convert to png (`force-png`) |
| 3 | `keep-original` (land original bytes, no container change) |

- `maxEdge > 0` and long edge over → `sampleSize` (power of 2, cap 16), `convert = true`, reason appends `+downscale-N`; alpha-less png re-judged jpeg when downsampling.
- `Decision.ext()`: svg→`svg`, avif→`avif`, otherwise format same-name; `mime()`: `bmp/gif/png/avif/jpeg/webp` → `image/*` (svg → `image/svg+xml`), others `application/octet-stream`.
- **Only** when `convert && format ∈ {jpeg,png}` and `encode()` succeeds (output >64 bytes) are transcoded bytes written; **otherwise original bytes land directly** (⇒ measured avif kept verbatim).
- ⇒ For the importer: **extension does not guarantee the real container** (even less for `data:`/remote forms). Robust criterion = **magic sniffing**: `FF D8 FF`→jpeg, `89 50 4E 47`→png, `47 49 46 38`→gif, `42 4D`→bmp, `RIFF….WEBP`→webp, rest as avif/svg/bin. Measured corpus: webp 29 / jpeg 8 / avif 1, **no png/gif/svg**.
- Zip form has its own rule: `ZipExporter` packs `<stem>.html` + `assets/*` + `images.json` (if present) + `<stem>.md` (if present).

### 6.8 SQLite: `zy_clipper.db` (structure verified, data unclosed)

**[code-level]** (both DDLs hit verbatim in `classes.dex`, §6.2 command 6):

- Database name `zy_clipper.db`, `ClipStore.VER = 6`, extends `SQLiteOpenHelper`, no `CursorFactory`.
- `onCreate`:

```sql
CREATE TABLE clips (id INTEGER PRIMARY KEY AUTOINCREMENT,title TEXT, url TEXT, site TEXT, byline TEXT, published TEXT,format TEXT, dir TEXT, path TEXT, bytes INTEGER, images INTEGER,created_at INTEGER, tags TEXT, words INTEGER, excerpt TEXT,summary TEXT, keywords TEXT, read_status INTEGER DEFAULT 0, progress INTEGER DEFAULT 0,body TEXT, uri TEXT, rel_path TEXT, folder TEXT)
CREATE TABLE notes (id INTEGER PRIMARY KEY AUTOINCREMENT,clip_id INTEGER, block_index INTEGER, quote TEXT, color INTEGER,note TEXT, created_at INTEGER)
```

- `onUpgrade` column additions (each wrapped in `try/catch` ⇒ idempotent, safely repeatable):

| Old-version condition | Added columns / actions |
|---|---|
| `old < 2` | `clips.tags TEXT`, `clips.words INTEGER DEFAULT 0`, `clips.excerpt TEXT`, `CREATE TABLE IF NOT EXISTS notes (…)` |
| `old < 4` | `clips.body TEXT` |
| `old < 5` | `clips.uri TEXT`, `clips.rel_path TEXT` |
| `old < VER(6)` | `clips.folder TEXT` |
| `old < 3` | `clips.summary TEXT`, `clips.keywords TEXT`, `clips.read_status INTEGER DEFAULT 0`, `clips.progress INTEGER DEFAULT 0` |

  **[code-level] Note the source's judgment order is `<2 → <4 → <5 → <6 → <3`** (the `<3` segment is written at the method's end); it affects only physical column order, not reading (reads are all by column name).
- `ClipItem` fields vs columns (key set written by `insert`/`update`): `title, url, site, byline, published, format, dir, path, bytes, images, created_at, tags, folder, words, excerpt, summary, keywords, read_status, progress, body, uri, rel_path`; `map(Cursor)` **checks column existence first** for `folder/tags/words/excerpt/summary/keywords/read_status/progress/body/uri/rel_path` (old-database compatibility).
- Key semantics:

| Column | Semantics (evidence: `ClipStore` / `Saver.record` / `ReaderActivity`) |
|---|---|
| `dir` | `clipDir` absolute path, **logical unique key**: `findByDir` hit → update, else insert (`Saver.record`) |
| `path` / `uri` / `rel_path` | Most recent export file's absolute path / `content://media/external/downloads/N` uri / `Download/<root>/…` directory-relative path (from `Published`) |
| `format` | **Comma-joined** set of exported formats (`mergeFormats` de-dupes, e.g. `md,html`) |
| `images` | `article.imageCount()` = count of images with `ok == true` (**not reference count**) |
| `created_at` | `clippedAt`, epoch milliseconds; all list queries `created_at DESC` |
| `read_status` | 0 unread / 1 reading / 2 read; `touchProgress(p)`: p ≥ 97 → 2, p > 0 → 1; filter value 3 means "has notes", via subquery `id IN (SELECT DISTINCT clip_id FROM notes)` |
| `progress` | Reading percentage 0–100 |
| `folder` | User category name (**single segment**); uncategorized criterion `folder IS NULL OR folder=''`; `renameFolder` batch-renames |
| `tags` | Comma string; statistics split on `[,，;；]` (**Chinese/English commas/semicolons supported**), default `""` |
| `body` | Plain-text body, **truncated to 200000 characters before writing** |
| `bytes` | Most recent export file byte count (`file.length()`) |
| `notes.block_index` | Index of the highlight's block in `article.blocks` (**positional ID, invalid after re-parsing**) |
| `notes.color` | The `markColor`: 4 = underline, others per §6.6 |
| `notes.note` | Annotation text (may be empty); `quote` = annotated original |
| `notes.created_at` | Insert moment `System.currentTimeMillis()`; `allHighlights()` descending by it |

- Search criterion (`filtered`/`search`): `title/url/excerpt/tags/summary/body` LIKE, plus subquery `notes.quote/note` LIKE ⇒ if the importer merges with the local database, the equivalent search surface is these 8 fields.
- `clear()` deletes `notes` first, then `clips`; `delete(id)` deletes that clip's notes first. **notes has no foreign-key constraint** (cascade guaranteed by code).

> **[verified] Unclosed declaration**: `/data/data/com.zy.clipper` (uid 2000 likewise `Permission denied`), package not debuggable, `Android/data/com.zy.clipper` **does not exist** ⇒ **`zy_clipper.db`'s real rows cannot be read**. The schema/semantics above are code-level facts, not the device's current value distribution. **Closing it needs one in-app "export json" on some clip, or the user self-collecting via `content query`.**

### 6.9 `zy-clip/1` JSON full key table

**[code-level]** `JsonExporter.build(article)` = `JSONObject.toString(2)` (**2-space indent**). **Android's `org.json.JSONObject` is internally a HashMap ⇒ key order is not guaranteed** (source insertion order is a reading clue, not a contract). On exception it returns `{"error": "<exception toString>"}` (hand-assembled; note this is not legal escaping).

Top-level keys (19):

| Key | Type | Source / notes |
|---|---|---|
| `app` | string | The clipper's Chinese name (`PublicStore.ROOT_NAME`) |
| `schema` | string | **`"zy-clip/1"`** (1 dex hit) |
| `url` | string | `article.url` |
| `title` | string | `safeTitle()` |
| `site` | string | `siteName` |
| `author` | string | `byline` |
| `published` | string | Page publish time (**verbatim string, not normalized**) |
| `excerpt` | string | |
| `cover` | string | `null` → `""` |
| `summary` | string | `null` → `""` |
| `keywords` | string[] | |
| `lang` | string | Default `"zh-CN"` |
| `words` | int | |
| `clippedAt` | long | Epoch milliseconds (**the md's `yyyy-MM-dd HH:mm` shares this source**) |
| `text` | string | Plain-text body (untruncated version; truncation happens only writing the DB) |
| `markdown` | string | Markdown left from the extraction stage |
| `images` | object[] | 11 keys each: `src, alt, file, mime, bytes, origBytes, w, h, ok, animated, decision, note` (`file` null writes JSON **null**; `decision` like `convert:jpeg/photo-to-jpeg`; `bytes/origBytes` integers) |
| `blocks` | object[] | Each must have `t`; **other keys appear only when non-empty/non-zero**: `lang, code, src, alt, depth, ordered (integer 1), runs, rows, tokens`. `rows` = 2D string array; `tokens` = `[[{"x":…,"k":…}],…]` (code-highlight tokens, `k` default `"pl"`) |
| `tags` | string | `null` → `""` |
| `notes` | object[] | 6 keys each: `id, block, quote, color, note, number` (`note` = annotation text) |

`runs` elements (`runsJson`): must have `x`; conditional key `href`; booleans true written as **integer `1`**: `b` (bold), `i` (italic), `code` (inline code), `s` (strikethrough); `img` when `imgSrc != null`.

**[code-level] Three must-know pitfalls:**

1. **`runs` contains no `markColor/markNo`** ⇒ JSON highlight information lives **only in `notes[]`** (with `color` and `block`); inline body marks are lost.
2. **Write/read asymmetry**: writing is `put("img", run.imgSrc)` (**string**), while `Article.parseRuns` reads back with `optJSONObject("img")` (**expecting an object**) ⇒ the app's own `fromJson` drops inline images. **An importer reading `"img": "https://…"` is normal; handle it as a string.**
3. `blocks[]` **does not output `w/h`** (read-back defaults come from a loop-cursor variable) ⇒ block-level dimensions are unusable; image dimensions only in `images[].w/h`.

### 6.10 Measured corpus evidence table (installed real products)

Root: the Download clipper directory (43 files = 5 md + 38 images; webp 29 / jpeg 8 / avif 1)

| md (relative path, common prefix omitted) | Bytes | md chars | Form | Image refs | On disk | `==` / `<u>` | Notes | mtime (local) | MediaStore date_added |
|---|---|---|---|---|---|---|---|---|---|
| `Crack/…-3-202/…-20261108 (1).md` | 11647 | 5488 | obsidian | 1 | **0** | 1 / 0 | 1 | 2026-11-08 13:44 | 1794363674 |
| `Crack/DeepSeek Search …-20261108/…-20261108.md` | 21740 | 10720 | obsidian | 0 | 0 | 0 / 0 | 0 | 2026-11-08 13:44 | 1794363674 |
| `Crack/GitHub-poisoning…-20261108/…-20261108.md` | 10295 | 5866 | obsidian | 19 | **1** | 0 / 0 | 0 | 2026-11-08 04:00 | 1794081603 |
| `Crack/…-202/…-20261111.md` | 18189 | 8675 | obsidian | 29 | 29 | 0 / 0 | 0 | 2026-11-11 10:17 | 1794363674 |
| `WQARK WQARK-20261111/WQARK WQARK-20261111.md` | 12325 | 5878 | obsidian | 8 | 8 | 0 / 0 | 0 | 2026-11-11 20:41 | 1794400893 |

Other structural statistics (all **[verified]**):

- Heading-level distribution: `#`×3, `##`×27, `###`×18.
- Divider `---`: appears **only** before the notes appendix (1 article, 1 place); bodies themselves have no hr blocks.
- 5 code blocks (`plaintext`×4, `markdown`×1); **0 tables, 0 task lists, 0 footnotes, 0 remote image references, 0 `data:` references**.
- **Reverse-decoding trap, measured**: one article's line 75 `title: …` sits **inside a ```markdown fence**; "keywords"/"tags" words also appear in bodies (1 "tags" in the WQARK status-bar description). ⇒ **Naively searching the whole text for `title:` / `tags:` mistakes body for metadata**; restrict to "the file's first block" and "not inside a code fence".
- Image alt distribution: the GitHub-poisoning article's 19 references have **all-empty alt**; another article has `![02-….gif](assets/01-…webp)` — **alt is the original file name (.gif) while the landed file is .webp** ⇒ never infer the container from alt.
- A directory may consist only of assets with the md missing (not measured, but `publishPath`'s image branch has an independent try/catch ⇒ structurally possible).

Machine-readable summary (parsed from these 5): `docs/` forensics-data JSON. Each entry has `file,title,source,author,clippedDate,folder,images[],highlights,notes` plus `extras` (verification fields: `nameTpl1_verified`, `clipDir_verified`, `mediaStoreDedupSuffix`, `assetsPresent/assetsMissing`, `template`, `escapedPunct`, `codeFenceLangs`, `fileMtime`, etc.).

### 6.11 Differences from the brief's "known facts"

| # | Brief said | Installed 1.2 reality | Level |
|---|---|---|---|
| 1 | versionName 1.0 | **1.2 / versionCode 3**; `1.0` from the unused `app/build.gradle` | [verified] |
| 2 | 5 key classes | **50 classes**: adds `Template, Annotate, Marks, Migrator, ObsidianStore, ImageCodec, HotlinkPlan, Summarizer, AutoTag, CodeHighlighter, HlTheme, Diagnostics, Updater`, plus `Docx/Epub/Pdf/Png/Zip/Html/Text/Image/Blocks/WebRender/Quote` exporters | [verified] |
| 3 | "MarkdownExporter three templates 0/1/2" | The three templates **exist but are unreachable by default**: the template engine (`Template` + `Prefs.template=1` + `useTemplateEngine=true`) returns `Template.preset(1)` first. Measured corpus 5/5 = preset(1) | [verified] |
| 4 | Template 2 = Obsidian callout | Installed additionally has a **4th set, preset(1) callout** (`> [!info]` three-line header, no YAML); `> [!abstract] Summary` appears only in built-in templates 1/2, and preset(1)'s `{{summary}}` is a **bare paragraph** | [code-level] |
| 5 | sanitizeFolder replaces forbidden chars with spaces, strips leading/trailing dots, truncates 60 | Correct; **additions**: consecutive spaces collapse to 1, may return empty (that level omitted wholesale); file-name side is `sanitizeFilename(…,56)`, clipDir uses 56, image slug uses 24 | [verified] |
| 6 | clipDir = `<slug>-<yyyyMMdd-HHmmss>` | Correct; **additions**: `Locale.CHINA`; existing non-empty directory appends `-2/-3` | [code-level] |
| 7 | relPath = `Download/<root>/<category>/<title-date>/` | Correct; **additions**: empty category one level less; category segments also pass `sanitizeFolder` (incl. `/`→space ⇒ **categories cannot express nested directories**); images in `…/assets/`; **directory names truncate at 60, file names do not** | [verified] |
| 8 | Annotations output `==text==` or `<u>` | Correct; **trigger conditions added**: `markColor==4` → `<u>`, others (8 named colors + custom) → `==`; with empty `blocks`, `markMarkdown` runs, **producing only `==`** and inserting normalized text | [code-level] |
| 9 | Notes appendix heading + `> [!note] Note N` | Correct; **character-level additions**: prefixed by two newlines + `---`; quote lines `> "…"` (ASCII straight quotes); annotation `>` newline + `> text`; blank line after each; numbering may gap | [verified] |
| 10 | DB VER=6, tables clips/notes | Correct (DDL verbatim-hit in dex), with full columns and migration order given | [code-level] |
| 11 | Schema `zy-clip/1` | Correct; additions: full key table + "`runs` has no markColor, `img` write/read asymmetry, key order not guaranteed, `toString(2)`" | [code-level] |
| 12 | "5 md + 43 images in assets" | **43 files**, of which **38 images** (webp 29 / jpeg 8 / avif 1) + 5 md | [verified] |
| 13 | "MediaStore duplicate product xxx (1).md" | Correct; mechanism is MediaStore de-duplication, acting **only on file names, not on already-truncated directory names**; only the suffixed version remains on disk, the original is gone | [verified] |
| 14 | Private directory unreadable | Correct and deepened: uid 2000 likewise refused; package not debuggable; `Android/data/com.zy.clipper` **does not exist** (old directories cleared by `Migrator.cleanLegacy`) | [verified] |

### 6.12 Fields unrecoverable from md

The main form `preset(1)` carries only **title / url / byline / clip date / summary text / body / notes**. These fields have **zero occurrences** in the measured corpus (whole-text grep hits 0, §6.10): **[verified]**

| Field | Why missing | Alternative source |
|---|---|---|
| `site` (siteName) | preset(1) lacks `{{site}}` | DB `clips.site`; or derive `Util.host(url)` (**[conjecture]** not guaranteed equivalent; siteName is user-renamable in the app) |
| `published` | Same | DB / `zy-clip/1` |
| `excerpt` / `cover` / `lang` / `words` | Same | DB / `zy-clip/1`; `words` can only be re-estimated from the body (**not equivalent**) |
| `tags` | Only `Template.DEFAULT` (preset 0) writes `{{tags}}` | DB `clips.tags` |
| `folder` (category) | No field in md | **Reverse from path** (reliable, R3); or DB `clips.folder` (untruncated) |
| `read_status` / `progress` | Never written to md | DB only |
| `summary` structured value | A bare paragraph like "the body's first paragraph", **mechanically indistinguishable** | DB / JSON |
| Highlight **color** | Non-4 colors all collapse to `==` | JSON `notes[].color` (incl. 8 named colors and custom-color integers) |
| Note ↔ body position (`block_index`) | md has only the `Note N` number | JSON `notes[].block`; or search back by quote text (the app itself uses normalized-text matching) |
| `clippedAt` **time of day** | `{{date}}` is day only | File name likewise day only; exact value needs DB/JSON |
| Image `w/h/mime/decision/origBytes` | Not in md | JSON `images[]` |

### 6.13 Importer implementation specification (item by item)

**Input discovery and entry division**

- **R1 Root criterion**: the directory name is exactly the clipper root name (character for character, not `ZYClipper`/hyphenated variants). The user may SAF-select any ancestor of it; the importer searches downward for the first level with that name. **[verified]**
- **R2 An entry = one `.md` file**; the primary key is the **file name**, not the directory name (directory names truncate at 60 ⇒ two different entries may land in one directory). **[verified]**
- **R3 Category (folder)** = **all** levels between the root and clipDir, joined with `/`. The installed version yields 0 or 1 level, but implement multi-level for forward compatibility. **Empty ⇒ `folder = ""` (not null)**.
- **R4 Format attribution**: only `.md` counts as the main document; same-directory `.html/.json/.txt/.docx/.epub/.pdf/.png/.zip` are **companion formats of the same entry** (corresponding to the DB `format` set) and **must not create entries**; nothing under `assets/` ever creates an entry. MediaStore rows with `mime_type=NULL` are directory rows; filter them. **[verified/code-level]**
- **R5 Stem parsing regex** (verified on 5/5 corpus):

```text
stem = file name minus the .md extension
^(?<title>.+?)-(?<date>\d{8})(?: \((?<dup>\d+)\))?$
```

  - `dup` present ⇒ duplicate publication of the same stem (MediaStore de-duplication). **De-duplication criterion = (source URL, folder, title, date)**; default policy "take the newest by `date_added`/mtime, mark the rest duplicate", with an optional "import all + duplicate warning" behavior.
  - Directory-name equation (for validation, not title extraction): `clipDir == sanitizeFolder(title + "-" + date)`, `sanitizeFolder` per §6.5. **[verified]**
  - Stem not matching (user renamed / edited by other tools) → record `namePattern = "nonstandard"`, still import as `.md`, `date` falls back to the header's `· yyyy-MM-dd`.

**Header field mapping (callout header → structured)**

**Check only the file's opening consecutive `>` block** (ending at the first blank line), avoiding body quotes being taken as header (Chinese label literals shown in English):

| Match (verbatim prefix) | Target field | Rule |
|---|---|---|
| `"> [!info] " + X` (10-char prefix) | `title` | X **verbatim** (may contain site suffixes; may exceed 56 chars; **never overwrite from the file name**) |
| `"> Source: " + U` (5-char prefix in the Chinese original) | `source` | U verbatim, no URL normalization/trailing-slash stripping; empty falls back to DB/JSON `url`; still empty → `source = null` with a warning |
| `"> Author: " + rest` (5-char prefix in the original) | `author`, `clippedDate` | Split at the **last** `" · "` (U+00B7, space each side): before is `author` (may be empty), after must match `^\d{4}-\d{2}-\d{2}$` to count as `clippedDate`; **this is the clip date, not the publish date** |
| `"> [!abstract] Summary"` + following `> ` lines | `summary` | Built-in templates 1/2 form only; strip the `"> "` prefix per line and rejoin with newlines |
| `"> [!info] Original"` + next line `"> [" + T + "](" + U + ")"` + optional `" · " + A` | `source`/`author` supplementary source | Template 2 form; `T` was truncated by `shorten()` (may contain ellipsis) ⇒ **validation only, never the display title** |
| YAML (first line exactly `---`) | See YAML key table below | Front-matter form |

- **R6 Priority**: one md may have both a callout header and YAML (custom-template mixing). Value priority **YAML keys > callout lines > file-name inference**; disagreement ⇒ take the higher priority and write a `conflict` mark.
- **R7 All three forms must be supported**, judged in order: ① starts with `---`+newline ⇒ YAML; ② first block contains `> [!info] ` or the source line ⇒ obsidian-callout (**installed default**); ③ has a `# ` title followed by a source line ⇒ clean template (in that form **the source line appears after the `#` title**, §6.6); ④ none of these ⇒ import as "plain body", `title` derived from the file name minus the `yyyy-MMdd` part, recording `titleDerived = true`. **[code-level]**
- **R8 Clean form's extra recoverable fields**: "Clipped at yyyy-MM-dd HH:mm" yields **time of day**; `metaPlain` can be segmented by `" · "`, word count recognized by `(\d+) words$` (Chinese unit in the original), remaining segments reverse-inferring `byline`/`site` (**the first may be an isolated `·`**, §6.6). Optional enhancement; failure must not block import.

**YAML key table (two sets coexist; implementing only one is not enough)**

| Built-in templates 1/2 (`yq()` quoted) | `Template.DEFAULT` (preset 0, **bare values**) |
|---|---|
| `title, source, site, author, published, clipped, words, description, cover, summary, keywords` | `title, source, author, clipped, tags` |

- **R9 Same-named keys differ in semantics across templates**: `clipped` in built-in templates is `"yyyy-MM-dd HH:mm"` (quoted), in `DEFAULT` it is `yyyy-MM-dd HH:mm` (bare, containing one space) ⇒ parse by taking **the first 10 chars as the day, the last 5 as the time**; do not use strict date types.
- **R10** `DEFAULT`'s `tags:` is a **bare comma string, possibly empty** (a `tags:` empty-value line occurs); built-in templates' `keywords` is a flow array `["a", "b"]`, `words` a bare integer. **[code-level]**
- **R11** `yq()` escapes only backslashes and double quotes, **not newlines** ⇒ values may span lines and break YAML. **Write a line-based parser (key: value + folded-continuation tolerance); do not let a strict YAML library error directly**.
- **R12** Unknown keys must be ignored and preserved verbatim into `frontMatterExtra` (custom templates may write arbitrary keys; `Template.unknownVars` even allows `{{name}}` to remain verbatim in the body). **[code-level]**
- **R13 Anti-front-matter misjudgment**: confirm `---` is **the file's line 1** and that no code fence opens before the second `---`; measured bodies contain `title:` inside fences (§6.10). **[verified]**

**Body semantic reconstruction**

- **R14 Highlights**:
  - `==X==` → `highlight(X, kind=MARK)`; `<u>X</u>` → `highlight(X, kind=UNDERLINE)` (source color **4**). Color is not restored (non-4 colors already collapsed); record `color-lost` in `lossy`.
  - Scanning constraints: ① **no cross-line pairing**; ② content trim length ≥2; ③ **skip inside code fences and inline-code backticks**; ④ **skip `==` in URL query strings** (measured in the same article's links: base64-tail `==`; whole text had 3 `==` occurrences but only 1 legal highlight). **[verified]**
  - Unwrap order is the reverse of generation: first `==`/`<u>`, then links, then `~~`, `*`, `**`, backticks (§6.6).
  - **4 consecutive asterisks must not count as an emphasis pair** (2 measured garbage sequences). **[verified]**
- **R15 Notes appendix**:
  - Start criterion: the notes heading line exactly; **the immediately preceding `---` and blank line belong to the appendix** — strip them together, otherwise a spurious body hr is created (the sole measured `---` is this one).
  - Per note: `^> \[!note\] Note (\d+)$` (Chinese label in the original) takes `number`; following consecutive `> "…"` lines → strip leading/trailing ASCII double quotes and join with newlines as `quote`; then a **bare `>` line** means the next `> text` is `note`; a blank line ends the note.
  - `number` **is not guaranteed consecutive** (source-side deletions gap it) ⇒ keep verbatim, **never renumber**.
  - The appendix and the body's `==` are **two projections of the same annotation** (`number == markNo`). If both are needed: associate by "appendix quote text ↔ body (whitespace-normalized)" search-back (same matching strategy as the source app's `Annotate.markRuns`: exact first, then collapse whitespace, then remove whitespace); if unmatched, **keep side by side**, do not merge or drop. **[code-level]**
- **R16 Image-reference rewriting**:
  - Criterion: `assets/` prefix → resolve relative to **the md's own directory**; `data:` → inline; `http(s)://` → remote (keep + mark `external`).
  - File-name criterion (**parse anchored from the right, not by "3-segment split"**: slugs may contain hyphens and dots; measured slug lengths 7–24 containing `-`, e.g. `00-26-process-commandline-bab6b5c8c5.jpeg`):

```text
^(?<idx>\d{2,})-(?<slug>.*)-(?<h>[0-9a-f]{10})\.(?<ext>jpeg|webp|avif|png|gif|svg|bmp|bin)$
```

    The greedy `.*` version measured **57/57 references + 38/38 disk files all hitting**; non-greedy or fixed `[^.]{1,24}` versions miss (measured failures in this forensics). The `h` group = first 10 of `sha1(src)` ⇒ usable as a "same original image across entries" criterion (this corpus's 57 references have all-distinct h). **[verified]**
  - **Dangling references are the norm** (measured 19→1, 1→0): when the file is missing, **keep the original reference**, record `assetsMissing[]` on the entry, **never drop the image or the article**.
  - Migration landing: `<new library>/<category>/<clipDir>/assets/<same file name>`, **file name unchanged** (index + sha1 first-10 carry uniqueness). **On name collision do not use MediaStore-style `" (1)"`** (it conflicts with the source files' dup-suffix semantics; R5 parsing would misjudge); use `-2` form or content-addressed directories instead.
  - Alt is **unescaped** and may contain `]` ⇒ image-syntax parsing must be robust (matching right parenthesis, or a "last `)` with non-identifier following" strategy), not a naive `](` pairing. **[code-level]**
  - Container judgment by magic bytes (§6.7), not extension.
- **R17 Other product traits to preserve**: UTF-8, **LF**, file ends with exactly 1 newline (2 with a notes appendix); body paragraphs separated by **blank lines**, only consecutive list items by single newlines (§6.6) ⇒ round-trips (import → re-export) must not normalize these away, or diff noise grows.

**Field mapping master table (importer storage suggestions)**

| Target field | Preferred source (main form) | Fallback chain | Nullable |
|---|---|---|---|
| `title` | `> [!info] ` line | YAML/`# ` title → file name minus date segment (marked derived) | No |
| `url` | Source line | YAML `source` → JSON `url` | Yes |
| `author` | Author-line front part | YAML `author` → JSON `author` | Yes |
| `clippedAt` | Author-line rear part `yyyy-MM-dd` (day precision) | File name `-\d{8}` → `mtime` → JSON `clippedAt` (milliseconds, **highest precision**) | No |
| `folder` | Path levels (R3) | DB `clips.folder` → reverse from `rel_path` | Yes (empty string) |
| `summary` | First bare paragraph after the header block (**heuristic, mark `summaryGuessed`**) | YAML `summary` → JSON `summary` | Yes |
| `tags` | — | JSON `tags` / DB `clips.tags` (**unobtainable from md**) | Yes |
| `words`/`keywords`/`lang`/`site`/`published`/`excerpt`/`cover` | — | JSON / DB (**unobtainable from md**) | Yes |
| `readStatus`/`progress` | — | DB only (**unobtainable from md**) | Yes |
| `images[]` | Body `![](...)` references + directory measurement (exists/missing) | JSON `images[]` (with w/h/mime/decision) | May be empty |
| `highlights[]` | Body `==` / `<u>` | JSON `notes[].color` (adds color) | May be empty |
| `notes[]` | Appendix notes | JSON `notes[]` (adds `id/block/color`) | May be empty |
| `formats[]` | Same-directory companion file extensions | DB `format` (comma string) | Yes |
| `dedupKey` | `sha1(url) + "|" + folder + "|" + stem minus dup` | `title + "|" + clippedDate` (when url missing) | No |

- **R18 Merge priority**: if `zy-clip/1` JSON is also readable (export-format json or a future DB channel), **JSON wins** (keys per §6.9; mind **key order not guaranteed** and `"img"` being a string). When `blocks[]` exists prefer structure, otherwise md text parsing. **[code-level]**
- **R19 Idempotence**: repeated import of the same `(folder, stem)` must not create new entries; repeated `" (N)"` versions follow R5's de-duplication policy.
- **R20 Failure surface**: a single md parse failure must not interrupt the batch (per-article `try/continue` + `errors.jsonl`), symmetric with the source app's "per-image try/catch silence" causing losses (§6.4).

### 6.14 Unclosed items (honest declarations)

1. **DB row-level content**: SELinux refusal (uid 2000 likewise) + non-debuggable + no root/frida ⇒ `zy_clipper.db`'s **actual row count, folder/tags value distribution, read_status/progress distribution** unverified. Closing path: one in-app "export json", or the user self-collecting the DB. **Fastest close: 5 minutes.**
2. **The `" (1)"` history**: the previous version's file is no longer on disk and MediaStore has no same-named row (of 52 queried rows only 1 `.md` carries the suffix). Two explanations (original later deleted; or same-name written first then renamed by MediaStore) have no log support ⇒ **[conjecture]**, does not affect the R5 criterion.
3. **The direct exception behind 18 missing images**: the mechanism is located (`ReaderActivity:1458-1464` per-image silent catch), but the **specific exception** (`insert` returning null / `openOutputStream` failure / process killed) cannot be traced back. Circumstantial evidence: that clip's assets directory mtime is 11-10 20:10, **two days later** than the md's 11-08 04:00 ⇒ **[conjecture]** a "only 1 succeeded" re-publish once happened.
4. **Installed real products after the user changes template settings**: §6.6's custom-template and built-in-three-template forms have now been reproduced by **live-running the installed APK's jadx-decompiled code in a JVM stub environment** (§6.16, 11 products, character-identical); still unclosed is "the device runtime truly producing these forms after the user changed `Prefs`" — the `Prefs` sp file is in the private directory, unreadable, so `template/tpl_engine` historical values cannot be checked. **The importer must still implement all of them (R7)**.
5. **Three more landing paths produced no shared-storage samples**: `ObsidianStore` (SAF vault: `<subFolder>/assets/` + `<sanitizeFolder(stem)>.md`), `ZipExporter` (`<stem>.md`/`images.json` in zip), and `Saver.exportToDownloads`'s SDK<29 branch. Code-level evidence only.

### 6.15 Artifact index

| Artifact | Path |
|---|---|
| This specification | `ZY-MD/docs/` forensics document (clipper data format) |
| Machine-readable summary | `ZY-MD/docs/` forensics-data JSON (5 entries, fields per §6.10) |
| Installed APK copy | `~/tmp/zyclip/base.apk` (md5 `bcfdd5172f4a2b729ee94e07cb087004`, 303463 bytes) |
| Decompiled product | `~/tmp/zyclip/src/sources/com/zy/clipper/**` (50 .java) |
| Dex raw constants | `~/tmp/zyclip/x/classes.dex` (370568 bytes) |
| Analysis scripts | `~/tmp/zyclip/{norm,lits,parse2,name,an}.py` (whole-text normalization diff, string-constant-set comparison, md→JSON, naming-rule reverse-check, structural statistics) |
| Forensics corpus (verbatim) | The Download clipper root `/**` (read-only, no files modified) |

> The source document added only those two docs files; it touched no source project or other directory and ran no Gradle.

### 6.16 Appendix A: **JVM live-run** forensics of installed APK code (upgrading §6.6 evidence levels)

**Method and credibility bounds**

Purpose: raise the preset(0), built-in three templates, appendix auto-append, and three image forms from **[code-level]** to **actually executed output**.

- Channel: `d2j-dex2jar` **does not exist** locally (`ls $PREFIX/bin | grep d2j` empty, contradicting global memory's "installed") ⇒ instead compile the **jadx-decompiled product** (the installed APK code's restoration) + the project's own `tools/jvmtest/stubs` (37 `android.*` stub classes) + `tools/jvmtest/json.jar` (org.json) and run on the JVM.
- Compilation set: `core/{Article,Annotate,Template,Prefs,ImageCodec,CodeHighlighter}`, `export/{MarkdownExporter,BlocksHtml,JsonExporter}`, `util/{Util,Marks,Paths}` — 53 source files including stubs.
- Three stand-ins added by the author (dependency-cutting only, no export-logic impact): `com.zy.clipper.ReaderActivity` (only 6 `EXTRA_*` constants, values from decompilation: `url/dir/clip_id/zy_dump/queue/clip_text`), `store.PublicStore` (only `ROOT_NAME`), `core.Updater` (only `DEFAULT_URL`).
- **`export/TextExporter.java` excluded**: its decompiled product contains `unreachable statement` (jadx defect), javac refuses ⇒ txt form remains code-level.
- Input: the project's own fixture (`tools/jvmtest/work/fixture.json`, 35 blocks: p/h2/li×7/pre×6/table/img×6/hr/quote), plus 2 injected notes (color 0 and color 4), tags/summary/keywords/excerpt/cover, `clippedAt` fixed at `1794363674000`.
- 6 images named with the **APK's own** `ImageCodec.fileName()` and truly written to `clip/assets/*` (incidentally live-verifying the naming rule).
- Commands (reproducible):

```bash
cd ~/tmp/zyclip
javac -nowarn -encoding UTF-8 -cp jvm/stubs:<project>/tools/jvmtest/json.jar -d jvm/classes @jvm/c.txt
java -cp jvm/classes:jvm/stubs:<project>/tools/jvmtest/json.jar ZyProbe jvm/run <project>/tools/jvmtest/work/fixture.json
```

> **Known differences** from the installed runtime (affect values, not format): ① JVM timezone is UTC ⇒ `clipped/clippedAt` display `2026-11-11 02:21`, installed on device `10:21` (**formatting uses the device default timezone**; the importer interprets in local timezone); ② `android.util.Base64` is a stub (proves form, not encoding correctness); ③ no MediaStore ⇒ no `" (1)"`; ④ the `Exporters.run` 480KB downgrade chain was not exercised (sample only 1.9KB).

**Case matrix (10 products, all in `~/tmp/zyclip/jvm/run/`)**

| Case | Assembly parameters | Live-run result (key lines) | Judgment |
|---|---|---|---|
| A0 | `tpl_engine=false, template=0` | `# Test title: syntax coverage` / source line / `>` / author/site/277-words/clipped-at line | Template 0 + metaPlain **character-hit** |
| A1 | `tpl_engine=false, template=1` | `---`+`title: "…"`+`source:`+`site:`+`author:`+`published:`+`clipped:`+`words: 277`+`description:`+`cover:`+`summary:`+`keywords: ["…", "…"]`+`---` | Template 1 key order **hit** |
| A2 | `tpl_engine=false, template=2` | All of A1 + abstract callout + original callout / `> [blog.example.com/post/1](https://blog.example.com/post/1) · <author>` | Template 2 = template 1 + original block, `shorten()` scheme-stripping **hit** |
| B0 | `engine=true, template=0` | `title: Test title: syntax coverage` (**unquoted**), `clipped: 2026-11-11 02:21`, `tags: AI,<regression>` | `Template.DEFAULT` **hit** (key names differ from A1) |
| B1 | `engine=true, template=1` | `> [!info] Test title: syntax coverage` / source line / author-date line → blank line → two summary lines → body | **Installed main form** character-hit (isomorphic with measured corpus) |
| B2 | `engine=true, template=2` | File **starts directly with the body**, no title/header at all | Plain-body form ⇒ R7's ④ judgment order is necessary |
| C | `template=3` + custom string **without** `{{notes}}` | Tail auto-appended with `\n\n---\n\n` + notes heading + `\n\n> [!note] Note 1 …` | Step 6's "no `{{notes}}` → append notes" **hit** |
| D | `template=3` + `X {{nope}} Y` | First line outputs `X {{nope}} Y` verbatim | Unknown variables **kept verbatim**, hit |
| E | `imgMode=2` | 6 places `](data:image/jpeg;base64,iVBORw0KGgo=)`, `](data:image/png;base64,…)` | Data-URI form = `data:<img.mime>;base64,<no newlines>` |
| F | `imgMode=1` | 6 places `](https://cdn.example.com/…)` (remote original links) | "Copy to clipboard / article.md" form hit |
| G | `JsonExporter.build` | `schema="zy-clip/1"`, `app=<clipper name>`, `clippedAt=1794363674000` (2-space indent) | Key set hit; **key order per R25** |
| B1 etc. | | 6 places `](assets/00-real-3a99248de4.jpeg)` … | Assets form and file-name rule hit (`%02d-slug-sha1_10.ext`) |

**Specifications added/corrected by the live run (numbering continues §6.13)**

- **R21 Body headings always carry two blank lines**: `fromBlocks` renders a heading item as "`#`+space+text+**one newline**", then separator rules add `\n\n` ⇒ **exactly two blank lines after headings** (live run 5/6, installed measurement **46/47**). The sole exception is the notes-appendix heading (produced by `notesMarkdown`, followed by **1** blank line) ⇒ **this difference directly serves as an "appendix start" criterion** (of 47 measured headings, the only 1-blank-line one is it).
- **R22 `==`/`~~` vs `**`/`*` merging behavior is asymmetric**: `runsToMd`'s tail clears only `====` and `~~~~` ⇒ adjacent same-color highlights and adjacent strikethroughs **merge seamlessly into one interval** (live run: 2 adjacent `s` runs in the fixture produce a single `~~…~~`, whole-text `~~~~` count 0); while adjacent `**` **does not** merge ⇒ `****` garbage appears (2 measured installed). **Importer: `~~`/`==` may be handled as "longest continuous same-marker interval"; `**` must pair strictly and tolerate empty content.**
- **R23 The exact `data:` inline form** = `data:` + `img.mime` + `;base64,` + newline-free base64 (live sample `data:image/jpeg;base64,iVBORw0KGgo=`). Empty mime never yields `data:;base64,`: when `BlocksHtml.dataUri` cannot get the file it **returns null → falls back to remote src** (code-level).
- **R24 Highlights can span other inline marks**: the live run produced `==this is **bold** and *italic* and \`inline_code()\`==` ⇒ `==` wraps outermost, **containing bold/italic/inline-code backticks inside**. Therefore: ① parsing must take the `==` interval first, then do inline parsing inside it; ② judging "is `==` inside code" must use **inline-code intervals**, not parenthesis pairing.
- **R25 `zy-clip/1` key order is hash order, not dependable** (live-run observation):

```text
top level:  app, schema, summary, images, notes, keywords, author, blocks, words, published, title, url, clippedAt, tags, cover, site, markdown, text, excerpt, lang
images[]: note, file, origBytes, decision, src, bytes, mime, w, alt, h, animated, ok
blocks[]: t, runs / (t, code, tokens, lang) / (t, rows)
```

  ⇒ Any implementation parsing JSON by "first lines" or "key order" will err; **values must be taken by key name** (R18 thereby upgraded from inference to measured fact).
- **R26 JSON boolean/integer representation is inconsistent**: `images[].ok/animated` are **true booleans** (`true`/`false`), while `runs[].b/i/code/s` and `blocks[].ordered` are **integer `1`** (absent when false); `notes[]` all integers. ⇒ Deserialization needs lenient truthiness (`true|1` counts as true).
- **R27 Note quote text in JSON is untrimmed**: live run `notes[1].quote` carries a leading space, while the md appendix outputs the trimmed form (`quote.trim()`). ⇒ Cross-aligning notes between JSON and md requires whitespace normalization (the same set as the source app's `Annotate.normalize`: consecutive whitespace → single space).
- **R28 Ordered-list numbering may repeat and comes from ordinal**: live run `1. First / 2. Second / 3. Third` separated by **single newlines** (same-level list), and `ordinal<=0` uniformly writes `1.` ⇒ the importer must not assume "number means level"; preserve original numbers when reordering.

**Impact on §6.14 unclosed items**

- **§6.14-4 partially closed**: built-in three templates and preset(0)/preset(2)/custom strings now all have **live-run products** (11 files). Still unclosed: "the installed runtime truly producing these forms after the user changes settings" — because forms are decided by `Prefs`, whose sp file is in the private directory. **[verified · APK code live-run]**
- One added downgrade note: the txt form (`TextExporter`, with its notes divider + `[N] quote —— note`) remains code-level — the decompiled product does not compile. But the device's Honor cloud-drive cache holds **17** historical products of that form, usable as **circumstantial samples** (their body fixture strings exist only in the source project's `tools/jvmtest/TestExporters.java` and `work/fixture.json`, **not in the APK dex** ⇒ judged engineering self-test products synced by the cloud drive, not ZY Clipper app exports, not installed-format evidence).
- Added exclusion: of 694 cloud-cache files, **0 contain `zy-clip/1`, 0 contain `> [!info]`, 0 contain `assets/<NN>-…-<sha1_10>.`** ⇒ "JSON exports never landed in shared storage" gets a second confirmation (strengthening §6.2 command 13).

**Forensics artifacts used by this appendix (new)**

| Artifact | Path |
|---|---|
| Probe source | `~/tmp/zyclip/probe-src/{ZyProbe,com/zy/clipper/ReaderActivity,com/zy/clipper/store/PublicStore,com/zy/clipper/core/Updater}.java` |
| Classpath | `~/tmp/zyclip/jvm/{stubsrc,classes,run}` |
| 11 live-run products | `~/tmp/zyclip/jvm/run/A-engine-off-template{0,1,2}.md`, `B-preset{0,1,2}.md`, `C-custom-no-notes.md`, `D-unknown-var.md`, `E-imgmode2-datauri.md`, `F-imgmode1-remote.md`, `G-json-zy-clip-1.json` |
| Reading/statistics scripts | `~/tmp/zyclip/{probe_read,probe_read3,hblank2,hx,cloudscan}.py` |

## 7. Portability Comparison Checklist, Syntax-Matrix Coverage, and Render-Resource Inventory

### 7.1 MarkText capability comparison and portability checklist

> Comparison source: marktext develop 0.24 (three forensics baselines under `docs/baseline/`: preferences / commands / markdown-syntax). Judgment principle (user's basis): **only what can be completely implemented on Android gets done; desktop-only is not done and does not count as unfinished**.

**Fully ported (with acceptance evidence)**

| Capability | Status | Evidence |
|---|---|---|
| Block-model editor / hidden delimiters | ✅ | `M3-editor2.png`, core-editor 40 tests |
| Three views (WYSIWYG / source / preview) | ✅ | `state.txt`, screenshots |
| 89 preferences (Chinese, searchable, grouped) | ✅ | `settings-zh.png` |
| 96 commands (45 Android-applicable) | ✅ | `cmd-trace.png` |
| 59 Markdown syntaxes (0 missing) | ✅ | Syntax-matrix coverage (§7.2) |
| 15 themes | ✅ | `themes-15.png` |
| Sidebar four pages (file tree / search / outline / tags) | ✅ | `core-search.png` |
| Multi-tab (dirty marks / close / switch) | ✅ | `core-doc.png` |
| Find and replace | ✅ | `find.txt` |
| Folder full-text search | ✅ | `core-search.png` |
| Image rendering (SAF companion assets) | ✅ | 29/29, `saf-seed6.png` |
| Math / mermaid / flowchart / sequence | ✅ | `math-final2.png` |
| Media (video/audio) + fullscreen viewer | ✅ | `MediaBlock` / `MediaViewer` |
| Export HTML / PDF / **Markdown** | ✅ | `core-export` 14 tests; `export.txt` records `MD file=...md` |
| Clipping import (5 documents zero loss, idempotent) | ✅ | core-import 15 tests |

**Portable but not yet implemented (by value, suggested later)**

| Capability | Feasibility | Notes |
|---|---|---|
| ~~Link tap to open~~ | ✅ Implemented | Preview-state `LinkRanges` + `getOffsetForPosition` → `ACTION_VIEW` |
| Typewriter mode | High | On focus-block change, scroll that block to 1/3 of the viewport |
| Focus mode | High | Non-current paragraphs at reduced opacity |
| ~~Find-result highlighting~~ | ✅ Implemented | `BlockStyles.of(..., findQuery)` hit intervals yellowed; screenshot `find-highlight.png` |
| **Image paste / insert** | Medium | Read clipboard bitmap → write into sibling assets → insert `![]()` |
| ~~Emoji picker~~ | ✅ Implemented | Toolbar 😀 button → 131-item grid → insert `:code:`; screenshot `emoji-picker2.png` |
| **Visual table editing** | Medium-high | Needs table-grid UI + cursor mapping |
| **Multi-level undo history panel** | Medium | History structure exists; add UI |

**Editing feel (filled in this round, all unit-tested)**

| Capability | Status | Notes |
|---|---|---|
| List auto-continuation | Implemented | Enter inherits - / 1. / - [ ], with number auto-increment |
| Empty list item Enter exits | Implemented | Marker-only line: Enter removes the whole marker line |
| Quote auto-continuation | Implemented | `>` line Enter continues `>`, empty quote exits |
| No list rules inside code fences | Implemented | Enter inside fences is an ordinary newline |
| Tab / Shift+Tab indent | Implemented | List items 2 spaces; toolbar ⇤ ⇥ |
| Selection wrap/unwrap toggle | Implemented | InputRules.wrapSelection |
| Heading promote/demote | Implemented | Command palette upgrade/degrade-heading |

**Explicitly not ported (desktop-only)**

| Capability | Reason |
|---|---|
| Title-bar style / multi-window / system tray / fullscreen | Desktop window-manager concepts |
| Physical shortcut bindings (Ctrl+S/F/N…) | Touch has no keyboard; the command palette covers equivalents |
| Pandoc conversion | Depends on the desktop binary |
| Custom CSS | 15 themes already built in |
| PlantUML server | Depends on an external network service |
| Desktop spell check | Android IME provides it |
| Symlinks / polling watchers | SAF does not expose these semantics |
| UI language switching | Currently all-Chinese |
| Multi-cursor editing / drag selection | Different touch interaction model |

**Desktop-code residue check (2026-11-12)**: full grep of `app/src/main/java` for keywords `titleBarStyle` / `multiWindow` / `tray` / `pandoc` / `keytar` / `spellchecker` / `chokidar` / `symlink` / `SystemTray`. Result: **apart from the two generated data tables `PrefsSchema` / `CommandSchema`, business code has 0 references**. I.e. desktop-only capabilities exist only as "preference/command metadata"; no executable desktop logic residue, no cleanup needed.

**Current build and acceptance**: unit tests markdown 43 + editor 40 + fs 28 + import 15 + export 14 = **140 / 0 failures**; `BUGS.md` OPEN=0; APK `ZY Archive-1.0.0.apk`, signed `CN=ZY Clipper`.

### 7.2 Markdown syntax-matrix coverage (59 items)

> Data source `docs/baseline/markdown-syntax.json`.

Chapter distribution:

| Chapter | Items | Representative syntax |
|---|---|---|
| CommonMark | 26 | Headings, Paragraphs, Breaks, Horizontal Rule, Emphasis, Bold... |
| GitHub Flavored Markdown | 5 | Strikethrough, Todo List, Tables, Aligning cells, Extended autolinks |
| Pandoc Extension | 6 | Footnotes, Superscript and subscript, Math Formulas, Inline Math Formulas, Block Math Formulas, TeX Delimiters |
| Others | 22 | GitHub Alerts, Highlight, Inline diff, Multiline blockquote, Keyboard Keys, Emojis... |

Dependent switches: `bulletListMarker` (2 items depend, syntax switch), `cjkEmphasis` (1, syntax), `codeBlockLineNumbers` (2, render style), `codeFontFamily` (2, render style), `codeFontSize` (1, render style), `fancyLists` (2, syntax), `footnote` (1, syntax), `frontmatterType` (4, syntax), `githubAlerts` (1, syntax), `highlightSyntax` (1, syntax), `inlineDiff` (1, syntax), `isHtmlEnabled` (1, syntax), `listIndentation` (3, syntax), `mermaidDarkTheme` (1, render style), `mermaidLightTheme` (1, render style), `multilineBlockquote` (1, syntax), `orderListDelimiter` (2, syntax), `plantumlServer` (2, render style), `preferHeadingStyle` (1, syntax), `preferLooseListItem` (3, syntax), `sequenceTheme` (1, render style), `softNewlineAsSpace` (1, syntax), `sourceCodeLineNumbers` (1, render style), `superSubScript` (1, syntax), `tabSize` (2, syntax), `texMathDollars` (3, syntax), `texMathDoubleBackslash` (4, syntax), `texMathGfm` (3, syntax), `texMathSingleBackslash` (4, syntax), `trimUnnecessaryCodeBlockEmptyLines` (2, render style), `wrapCodeBlocks` (2, render style).

Conclusion: 59 syntaxes across 4 chapters; depending on 31 switches: 21 syntax switches, 31 render styles (as recorded in the source); unresolvable switches: none; parsing/write-back/coordinate mapping covered by core-markdown 43 unit tests + core-editor 40 unit tests.

### 7.3 Render-resource inventory (`app/src/main/assets/render` offline bundle)

> Generated 2026-11-11 23:00 (Asia/Shanghai) | Environment Android/Termux bionic, curl 8.23.0, node v24.18.0. Bytes/sha256 in the tables were computed by script directly on installed files (not hand-copied); source URLs all curl-measured HTTP 200. "200 · byte-identical" = that URL downloaded successfully in measurement and the installed copy cmp-identical to upstream. The sole intentional content change is in the sequence-diagram item below.

**Overview**
- Resource root: `app/src/main/assets/render/`
- Total files: **72** (including home-grown index.html; 60 KaTeX fonts listed separately).
- Total bytes: **7,265,751 B ≈ 6.93 MiB**.
- Size distribution: mermaid 5.28 MiB | katex (incl. fonts) 1.34 MiB | sequence 165.3 KiB | flowchart 125.9 KiB | index.html 20.1 KiB.
- Font strategy: `katex.min.css` references **60** de-duplicated font URLs (20 families × woff2/woff/ttf); this bundle installs **all 60**, CSS-referenced-but-not-installed = **0**. The whole KaTeX directory is ~1.3 MiB, far from the 15MB cap, so no woff2-only trimming is needed.

**Mermaid packaging form**
- **Single-file UMD/IIFE**: `mermaid@12.3.0`'s `dist/mermaid.min.js` (5,537,838 B). The esbuild product's tail looks like `globalThis[...mermaid...] = ...default;`; under `file:///` `window.mermaid` is directly usable. Self-containment verification: grep chunks/ = 0, grep import( = 0; `.mjs` and http domains in the body all sit in license comment blocks, zero runtime network requests (jsdom offline load-render measured passing). Because the single file satisfies offline self-containment, the multi-chunk `dist/` full directory was **not** taken; `mermaid@10.9.8`'s dist is 121 chunk js files (multi-file form), abandoned. Version basis: npm `latest`=12.3.0, `backport`=10.9.8; marktext upstream pins `^11.15` (11.x is likewise esbuild single-file UMD; this bundle's 12.3 is a functional superset).

**Per-file download evidence — code and styles (12 files)**

| # | Relative path | Bytes | sha256 | Source URL | Status |
|---|---|---|---|---|---|
| 1 | `index.html` | 20,599 | `7603e0773f2c0a40fc02dc520104b9988174b98196be08fef5b08b804646513d` | (this task's home-grown bridge page, not downloaded) | local (home-grown) |
| 2 | `katex/katex.min.js` | 275,414 | `e6bfe5deebd4c7ccd272055bab63bd3ab2c73b907b6e6a22d352740a81381fd4` | https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/katex.min.js | 200 · byte-identical |
| 3 | `katex/katex.min.css` | 23,335 | `717bc9ae7853b61f0f76455dddf0ecd4f527a783f42de2ac24684899c1c46258` | https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/katex.min.css | 200 · byte-identical |
| 4 | `katex/contrib/mhchem.min.js` | 33,730 | `f0ca03df194b8c3d6017ff455db6a0ef98857905663fa311a6cded788b15340b` | https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/contrib/mhchem.min.js | 200 · byte-identical |
| 5 | `mermaid/mermaid.min.js` | 5,537,838 | `336df803d87a38b70a01e736e666c8f7601d2ce42f5e47c8fafe5d721074b9a3` | https://registry.npmmirror.com/mermaid/-/mermaid-12.3.0.tgz unpacked dist/mermaid.min.js; direct link https://cdn.jsdelivr.net/npm/mermaid@12.3.0/dist/mermaid.min.js also measured 200 | 200 · byte-identical |
| 6 | `flowchart/flowchart.min.js` | 35,805 | `09d7b4cb8ae36476eeec2f48ff86e2b60f761036459816f12cf976977845be8c` | https://cdn.jsdelivr.net/gh/adrai/flowchart.js@1.18.1/release/flowchart.min.js | 200 · byte-identical |
| 7 | `flowchart/raphael.min.js` | 93,167 | `4da6e9aca75e3576d27ac0962ccadc6d6483cd486901d70d3dee50e77ae7f588` | https://cdn.jsdelivr.net/npm/raphael@2.3.0/raphael.min.js (copy unpacked from https://registry.npmmirror.com/raphael/-/raphael-2.3.0.tgz, cmp identical) | 200 · byte-identical |
| 8 | `sequence/sequence-diagram-snap.js` | 54,379 | `f29b30523163d65b5a09e9d036f9589cb13acb99d975af023a93cabf75e92f3d` | https://raw.githubusercontent.com/marktext/marktext/master/src/muya/lib/assets/libs/sequence-diagram-snap.js | 4-line rewrite (below) |
| 9 | `sequence/snap.svg-min.js` | 82,399 | `ce63e4b1ae68e2d143d460ef071d43e90a8a0a81b20d51cc3406cbc1a3ad2549` | https://cdn.jsdelivr.net/gh/adobe-webplatform/Snap.svg@0.5.1/dist/snap.svg-min.js (same sha256 as marktext's embedded copy) | 200 · byte-identical |
| 10 | `sequence/underscore-umd-min.js` | 19,668 | `89e99999dfa83ee9fb88e58beb7820961dbfcf391cee2f361ffd4a3489309c69` | https://cdn.jsdelivr.net/npm/underscore@1.13.8/underscore-umd-min.js (copy unpacked from https://registry.npmmirror.com/underscore/-/underscore-1.13.8.tgz) | 200 · byte-identical |
| 11 | `sequence/webfontloader.js` | 12,505 | `e0ee294b5487df566aad23b603fd902535634cfa957be8e7620396515afb1047` | https://cdn.jsdelivr.net/npm/webfontloader@1.6.28/webfontloader.js (copy unpacked from https://registry.npmmirror.com/webfontloader/-/webfontloader-1.6.28.tgz) | 200 · byte-identical |
| 12 | `sequence/sequence-diagram.css` | 340 | `df61f0e77063d958c958b69992f0a4eb2c680d31db8fd7ba07a7563708075547` | https://raw.githubusercontent.com/marktext/marktext/master/src/muya/lib/assets/styles/sequence-diagram.css | 200 · byte-identical |

KaTeX fonts (60 files; source URL = `https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/fonts/<file name>`, all measured 200 and byte-identical with the tgz files) are listed in the appendix table at the end of this post.

**Sole content change: sequence-diagram-snap.js (ESM → classic-script globals)**

Source is marktext's embedded js-sequence-diagrams 2.0.1 snap-render version (header comment 2012-2017 Andrew Brampton). The original is ES Module style, unloadable under `file:///` classic `<script>`, so only 4 mechanical line replacements were made, the rest byte-preserved:

| Original line (ESM) | Changed to (classic script) |
|---|---|
| `import _ from 'underscore'` | `var _ = window._;` |
| `import Snap from 'snapsvg-cjs'` | `var Snap = window.Snap;` |
| `import WebFont from 'webfontloader'` | `var WebFont = window.WebFont;` |
| `export default Diagram` | `window.Diagram = Diagram;` |

- A 5-line comment header was added recording this change.
- Upstream original 53,974 B: sha256 `19292ef3674cffc6ad97ca55708a9a0f5a7dcb97847a74c72994c6ec8cb8be54` (raw.githubusercontent measured 200).
- Installed copy (with comment header) 54,379 B: sha256 `f29b30523163d65b5a09e9d036f9589cb13acb99d975af023a93cabf75e92f3d` (row 8 above).
- `snapsvg-cjs` is marktext's npm dependency name; its runtime content is Snap.svg 0.5.1; this bundle takes the official `snap.svg-min.js` directly as a browser global, same sha256 as marktext's embedded copy (`ce63e4b1…d2549`, measured cmp), semantically equivalent.
- Dependency check: `underscore-umd-min.js` hangs `window._` ✔; `webfontloader.js` hangs `window.WebFont` ✔; `snap.svg-min.js` hangs `window.Snap` ✔ (all UMD browser branches measured, jsdom component load all green).

**KaTeX 0.16.11 inclusion and trade-offs**
- Included: `katex.min.js`, `katex.min.css`, `contrib/mhchem.min.js`, `fonts/` **all 60 files**; per task requirements **copy-tex not included** (copy-tex only enhances copy behavior, unrelated to rendering, actively excluded).
- Size: katex directory total 1,409,051 B ≈ 1.34 MiB, far below the 15 MiB cap ⇒ the "keep only woff2 + necessary ttf" downgrade clause does not trigger. All three formats woff2/woff/ttf kept, covering the CSS's full `@font-face` fallback chain (new kernels woff2, old kernels woff/ttf, no missing glyphs).
- If size must shrink later: deleting `*.woff` and `*.ttf` saves ~0.9 MiB (premise: WebView Chromium ≥ 60). Not recommended now.
- Measured check: CSS de-duplicated url references 60 = installed files 60, missing 0.

**index.html usage and Android (Kotlin) integration protocol**

The protocol's single source of truth is the comment block at the head of `app/src/main/assets/render/index.html`; summary here:

1. **Loading**: `file:///android_asset/render/index.html` (or WebViewAssetLoader mapping `https://appassets.androidplatform.net/assets/render/index.html`; relative paths resolve under both schemes).
2. **Ready (zyReady)**: after initialization the page sets `window.zyReady === true`, `document.title = "zy:ready"`, dispatches `zyReady` events (document/window once each), and (if present) calls `AndroidRenderBridge.onZyReady()`. Kotlin side: after `onPageFinished`, poll `evaluateJavascript("window.zyReady===true", …)` 100ms×50, or trust `onZyReady` directly.
3. **JS Interface (fixed name)**: `addJavascriptInterface(obj, "AndroidRenderBridge")`; **sole render callback name `onRenderResult`**:

```kotlin
class ZyBridge(private val wv: RenderBlockWebView) {
    @JavascriptInterface fun onZyReady() { wv.post { wv.onAssetsReady() } }
    @JavascriptInterface fun onRenderResult(id: String, json: String) {
        wv.post { wv.deliver(id.toInt(), JSONObject(json)) }   // id in string form
    }
}
webView.addJavascriptInterface(ZyBridge(this), "AndroidRenderBridge")
```

4. **Invocation (fire-and-forget, results only via callback)**:

```kotlin
val js = "window.zyRenderTo(" + id + "," + JSONObject.quote(kind) + "," +
         JSONObject.quote(code) + "," + JSONObject.quote(theme) + "," +
         JSONObject.quote(optsJson) + ")"
webView.evaluateJavascript(js, null)
```

5. **Pure Promise entry (self-test / no-interface scenarios)**: `window.zyRender(kind, code, theme, opts) → Promise<Result>`; Result isomorphic with the callback json (no id field).
6. **kind**: `math-inline | math-block | mermaid | flowchart | sequence`; **theme**: `light | dark`; unknown kind / non-string code → `error.stage: "input"`.
7. **opts** (JSON string or object, optional): `wantPng`(false) `scale`(1) `timeoutMs`(10000) `background` `lineWidth`(80) `securityLevel`("strict") `htmlLabels`(false) `sequenceTheme`("simple") `fontSize`(16) `macros`(KaTeX).
8. **Result contract (never throws, Promise never rejects)**: success `{id, ok:true, kind, height, width, html, svg, png, error:null}`; failure `{id, ok:false, kind, height:0, width:0, html:null, svg:null, png:null, error:{stage:"parse"|"render"|"load"|"timeout"|"input", message, detail}}`. **All four bad-syntax inputs measured `stage:"parse"`**; `height` is the content CSS-px height at the current viewport width (used directly as block height).
9. **WebView settings**: `javaScriptEnabled = true`; `allowFileAccess = true` (file scheme); `setBackgroundColor(0)` recommended (transparent page background, theme switches foreground only).
10. **Kernel requirement**: Chromium ≥ 98 preferred (mermaid v12 deep copy uses `structuredClone`; the page has a built-in JSON deep-copy fallback; woff2 needs ≥ 58).

**Measured record (evidence chain)**
- Download channels measured: jsdelivr CDN 200; npmmirror 302→`curl -L` 200; github raw 200. Per-file URLs in the table above.
- `cmp` checks: 12 downloaded files' installed copies byte-identical to upstream (status column); the two snap.svg copies (Adobe official 0.5.1 / marktext embedded) share sha256.
- jsdom 31 offline functional test (`file:///` loading, resources all local, no network): `zyReady` ready, nine components all `true` (katex/mhchem/mermaid/raphael/flowchart/Diagram/Snap/underscore/WebFont). Five valid input classes all `ok:true` producing real graphics: mermaid flowchart SVG ≈15KB, flowchart.js SVG ≈4.9KB, sequence SVG ≈2.8KB, KaTeX HTML ≈2.6KB; sequence `hand` theme offline font fallback measured no-throw, normal output. Four bad-syntax inputs (katex/mermaid/flowchart/sequence) all `ok:false + stage:"parse"`, no exceptions thrown. `zyRenderTo` delivered via simulated `AndroidRenderBridge.onRenderResult` (id + JSON complete); dark-theme mermaid smoke passed.
- Note: jsdom has no layout/canvas — `height` values differ from real devices and the PNG branch could only be verified to "structured degradation"; real-device re-verification below.

**Missing items and impact (recorded honestly, nothing fabricated)**
1. **danielbd.woff2 / danielbd.woff** (js-sequence-diagrams hand-theme handwriting font): **missing**. MarkText's `sequence-diagram.css` references them by relative path, but the upstream repository itself lacks both fonts (upstream broken link). Impact: `hand` theme falls back to system monospace (measured no-throw); default `simple` theme unaffected.
2. **copy-tex.min.js**: **actively not included** per task requirements (not unobtainable). Impact: copying from render results yields rendered text, not TeX source.
3. **Mermaid's font-awesome icon font**: **not bundled**. Impact: mindmap etc. icon nodes show empty slots; flow/class/sequence/er/gantt and other common diagrams unaffected.
4. **flowchart.min.js.map**: the map pointed to by the file tail's `sourceMappingURL` was not downloaded. Impact: debugger source maps only, rendering unaffected.
5. **Mermaid dist/ multi-chunk directory**: **not taken** — the single-file UMD already satisfies self-containment; not a missing item.
6. **Real-device WebView re-verification**: **completed (2026-11-12, below)** — Via + Chromium 156 kernel 11/11 cases pass, PNG and height measured non-zero and reasonable; `file:///android_asset` woff2/`document.fonts` behavior remains on the M5 smoke list.

**Real-device re-verification: closed (2026-11-12 00:4x, channel B / adb)**
- Carrier: PTP-AN70 (Android 16 / API 37), system WebView **com.google.android.webview 156.0.8078.47** (dumpsys webviewupdate), loaded via Via (mark.via, kernel = system WebView) over `file://` with `zyT11/render/test.html` (v5 driver, assertions split by kind).
- **Conclusion: 11/11 cases pass (on-device title=`ZY5:…FAILS=0#E`). The PNG rasterization and height-precision items are thereby closed.** The earlier `HAS-FAILS` was a driver assertion false positive (requiring an svg field for math), registered as BUGS.md **B-023 (FIXED, numbering avoiding M3's B-018–022)**.

Per-case details (viewport width 454 CSS px; h/w=height/width; svg/html/png=field byte counts, png decoded bytes; t=elapsed ms):

| # | kind / theme | Result | h | w | svg | html | png | t | Notes |
|---|---|---|---|---|---|---|---|---|---|
| 1 | math-block / light | PASS | 86 | 454 | 0 | 5,135 | n/a | 3 | KaTeX+mhchem (`\ce`) normal |
| 2 | math-inline / dark | PASS | 23 | 454 | 0 | 916 | n/a | 1 | Dark foreground effective |
| 3 | mermaid flowchart / light | PASS | 476 | 454 | 14,278 | 14,509 | **13,706** | 133 | PNG non-zero ✔ |
| 4 | mermaid sequenceDiagram / dark | PASS | 321 | 454 | 23,243 | 23,406 | **10,814** | 67 | Dark ✔ |
| 5 | flowchart.js / light | PASS | 370 | 454 | 7,548 | 7,466 | **9,671** | 42 | Raphael→SVG ✔ |
| 6 | sequence simple / light | PASS | 264 | 454 | 3,278 | 3,312 | **9,413** | 3,051 | First run incl. WebFont gating + snap glyph-spacing cache cold start; same type second run 51ms |
| 7 | sequence hand / light | PASS | 224 | 454 | 2,895 | 2,923 | **8,483** | 51 | Offline fallback font output normal (missing-font impact controllable, measured) |
| 8 | math-block bad input | PASS | 0 | 0 | 0 | 0 | 0 | 1 | stage:parse "KaTeX parse error: Unexpected end of input…" |
| 9 | mermaid bad input | PASS | 0 | 0 | 0 | 0 | 0 | 13 | stage:parse "Parse error on line 1: graph TD; A-->[…" |
| 10 | flowchart bad input | PASS | 0 | 0 | 0 | 0 | 0 | 1 | stage:parse "Cannot read properties of null (reading key)" (flowchart 1.18.1 parses leniently, throws at draw; bridge classifies as parse) |
| 11 | sequence bad input | PASS | 0 | 0 | 0 | 0 | 0 | 0 | stage:parse "Parse error on line 1: Alice->>:( broken…" |

- **PNG rasterization**: all 5/5 SVG-class cases produced non-zero PNG (8.4–13.7KB, data:image/png decoded bytes); the htmlLabels:false strategy avoiding foreignObject measured effective.
- **Height semantics**: non-zero, reasonable magnitude, linked to viewport width (86–476px at 454px width); the Kotlin side takes it by current block width.
- **Performance memo (for M5)**: cold-start single page, 11 cases ~3.7s total, of which sequence first run 3.05s (WebFont gating + snap measurement-cache warmup), then 51ms; RenderBlockWebView should warm up sequence once at start or reuse one instance.
- Evidence-channel fact: Via targetSdk36 intercepts page fetch→http://127.0.0.1 and same-origin file:// XHR (both 0 bytes landed); details were finally retrieved via document.title encoding + uiautomator dump; the station's production path AndroidRenderBridge.onRenderResult does not depend on those channels.
- Re-run materials (kept on device): `/storage/emulated/0/Android/data/mark.via/files/zyT11/render/` (v5 driver test.html + full resources); launch: `adb -s <serial> shell am start -n mark.via/.Trampoline -a android.intent.action.VIEW -c android.intent.category.BROWSABLE -d file:///storage/emulated/0/Android/data/mark.via/files/zyT11/render/test.html`.
- Final state: from "to re-verify" → "measured pass (Chromium 156, 11/11, details above)".

*Intermediate evidence (verbatim downloaded tgz/single files, hashes.tsv, inventory generation script, jsdom test project) is kept in `$HOME/zy-scratch/` (this host's Termux home), re-checkable.*

### Appendix: KaTeX fonts (60 files)

Source URL for each: `https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/fonts/<file name>` (all measured 200, byte-identical with the tgz files).

| # | Font file | Bytes | sha256 |
|---|---|---|---|
| 13 | `fonts/KaTeX_AMS-Regular.ttf` | 63,632 | `68534840bcfdd2bffb6f0e8deb48684dd01e7f04ea2813267577afb906de1d13` |
| 14 | `fonts/KaTeX_AMS-Regular.woff` | 33,516 | `30da91e84c893f875e252689faebdc590b2871145e8adc7f9a9d4dbd8ce0b251` |
| 15 | `fonts/KaTeX_AMS-Regular.woff2` | 28,076 | `0cdd387c9590a1a9f9794560022dbb59654a7d86f187aa0c81495ad42d3a7308` |
| 16 | `fonts/KaTeX_Caligraphic-Bold.ttf` | 12,368 | `07d8e303ce4fc12b4bb54f1004170dd190a1f3db45d400fe68060df3e0897268` |
| 17 | `fonts/KaTeX_Caligraphic-Bold.woff` | 7,716 | `1ae6bd7475590e97e7f145a89e09ccde322f7a6bc0b91607b1c8b8ee28290fed` |
| 18 | `fonts/KaTeX_Caligraphic-Bold.woff2` | 6,912 | `de7701e42cf1f4cf0b766c03fb27977207eee2f4fd5d76fa82188406da43ea4c` |
| 19 | `fonts/KaTeX_Caligraphic-Regular.ttf` | 12,344 | `ed0b74372feefcbb9c0666b2e210da37b7e49fa7fbbf3eeb11db5f693dacfbb7` |
| 20 | `fonts/KaTeX_Caligraphic-Regular.woff` | 7,656 | `3398dd02302557a793f2863f88e02d96ce10df2abffa07c8e9fa90775116e65c` |
| 21 | `fonts/KaTeX_Caligraphic-Regular.woff2` | 6,908 | `5d53e70ad607c2352162dec9e0923fb54ecdafaccbf604cd8dcf7d00facb989b` |
| 22 | `fonts/KaTeX_Fraktur-Bold.ttf` | 19,584 | `9163df9c7122432e6495b4229fa9071cf9ae86a758ae5efc4924ec2e1a6dbce1` |
| 23 | `fonts/KaTeX_Fraktur-Bold.woff` | 13,296 | `9be7ceb88004ab8ad124082246fbfcca4091e36385d4ec6ed1df67375dad50fb` |
| 24 | `fonts/KaTeX_Fraktur-Bold.woff2` | 11,348 | `74444efd593c005e3f4573b44524704c0af0a937fe911cca9e94068d0d140d3f` |
| 25 | `fonts/KaTeX_Fraktur-Regular.ttf` | 19,572 | `1e6f9579e90e2cac37f8f60a597c436e075c114385652b7cbeb0dec0421291b3` |
| 26 | `fonts/KaTeX_Fraktur-Regular.woff` | 13,208 | `5e28753be717dac97f559f49bc10be9cf3c124ddcabda6659d11cb68febc6463` |
| 27 | `fonts/KaTeX_Fraktur-Regular.woff2` | 11,316 | `51814d270d06ff0255dba0799994fa4d8c84d11f09951d47595f4abb1f3602dc` |
| 28 | `fonts/KaTeX_Main-Bold.ttf` | 51,336 | `138ac28d1663b3037e9c5f52371fa5c63d8324f4a38d22cd573e6ea3a3fd0cf8` |
| 29 | `fonts/KaTeX_Main-Bold.woff` | 29,912 | `c76c5d696297d51b9cb1639c7da4334f0e7dec81b42b11213b5e25ef671bb822` |
| 30 | `fonts/KaTeX_Main-Bold.woff2` | 25,324 | `0f60d1b897938ec918c8ce073092411baf9438f6739465693ff18b0f9d20b021` |
| 31 | `fonts/KaTeX_Main-BoldItalic.ttf` | 32,968 | `70ee1f64a20f2048c21940ef46d0144fd215baa953ca69afd1e31e98544f708f` |
| 32 | `fonts/KaTeX_Main-BoldItalic.woff` | 19,412 | `a6f7ec0d846ac7ad975adb8959c37ed49b94acbc4ae436db9ce9e20287e4a64c` |
| 33 | `fonts/KaTeX_Main-BoldItalic.woff2` | 16,780 | `99cd42a3c072d918f2f44984a807cf7aa16e13545fd0875fc07c6c65f99e715b` |
| 34 | `fonts/KaTeX_Main-Italic.ttf` | 33,580 | `0d85ae7cc30f23790a7f1a58c4a112fdca8aae769b6ba11429af1d98b1b6cb3a` |
| 35 | `fonts/KaTeX_Main-Italic.woff` | 19,676 | `f1d6ef86f3b11a528bd5185199bd2443ecb2b0dead96d88674b5a2c12be24bdf` |
| 36 | `fonts/KaTeX_Main-Italic.woff2` | 16,988 | `97479ca6cce906abc961ecac96faa5f9ca2e61b8e7670d475826bcdee9a7c267` |
| 37 | `fonts/KaTeX_Main-Regular.ttf` | 53,580 | `d0332f52868370fd83ae7fa46470f90c8f2eab2fcf12bc4f88080b340c95a830` |
| 38 | `fonts/KaTeX_Main-Regular.woff` | 30,772 | `c6368d87e8a1a3a5d337623d83d8dc4b868f242a9ad476237d6f8d1e0f168cdc` |
| 39 | `fonts/KaTeX_Main-Regular.woff2` | 26,272 | `c2342cd8b869e01752a9321dc17213fc40d4d04c79688c1d43f2cf316abd7866` |
| 40 | `fonts/KaTeX_Math-BoldItalic.ttf` | 31,196 | `f9377ab0271cda59af24bcffbd46a4d0c8a3572ffafdbb38de2ad5ea7b0d5ee5` |
| 41 | `fonts/KaTeX_Math-BoldItalic.woff` | 18,668 | `850c0af5c2238497febaf5e461d880bf458c341f42f4f330f1b1ab5698b1998e` |
| 42 | `fonts/KaTeX_Math-BoldItalic.woff2` | 16,400 | `dc47344dbb6cb5b655c8460d561f4df5f501b90c804ad3c6cec65fe322351ab1` |
| 43 | `fonts/KaTeX_Math-Italic.ttf` | 31,308 | `08ce98e51b04d58945a301e639e02b6998af29fdfd61a7b8afdd07bbfc479d4a` |
| 44 | `fonts/KaTeX_Math-Italic.woff` | 18,748 | `8a8d244581371912b8f3f5a23e2437cb2a59cd9bcaebb0346e722c05737a2571` |
| 45 | `fonts/KaTeX_Math-Italic.woff2` | 16,440 | `7af58c5ec8f132a2ddde9027c6d7814decce4d3b822a11192a42a20e2e973264` |
| 46 | `fonts/KaTeX_SansSerif-Bold.ttf` | 24,504 | `1ece03f79f95277d57dc7f6b435a74e1379b0d46104a8530286b60ff49369ea0` |
| 47 | `fonts/KaTeX_SansSerif-Bold.woff` | 14,408 | `ece03cfd83e22c212cdef66feb8442d25a083beb988db3f1883f3f9738d750ba` |
| 48 | `fonts/KaTeX_SansSerif-Bold.woff2` | 12,216 | `e99ae51144bf1232efcc1bfe5add36262c6866b0faab24fa75740e1b98577a62` |
| 49 | `fonts/KaTeX_SansSerif-Italic.ttf` | 22,364 | `3931dd81faed86ba021bb2bbdc36f5bed9a38d6b4f4077aca59b265aa1b02083` |
| 50 | `fonts/KaTeX_SansSerif-Italic.woff` | 14,112 | `91ee67500cc0129aa0ace3ac5c61ff1692102f0f31d02b69347fba35dcb75bf2` |
| 51 | `fonts/KaTeX_SansSerif-Italic.woff2` | 12,028 | `00b26ac825e2095056396e0553b8ac26d3f8ad158c3826e28b4c45b385c4714a` |
| 52 | `fonts/KaTeX_SansSerif-Regular.ttf` | 19,436 | `f36ea897e19f4a2e571d1e900e4e3710e438deb05a842486045ba0a3e616a4ad` |
| 53 | `fonts/KaTeX_SansSerif-Regular.woff` | 12,316 | `11e4dc8a6471ff6d6ee561d53d10fde8f7489e798257ff449c5d37c197435605` |
| 54 | `fonts/KaTeX_SansSerif-Regular.woff2` | 10,344 | `68e8c73ef42afd3ccec58bf0fba302cce448938e7fc020a5e31f8a952eee1342` |
| 55 | `fonts/KaTeX_Script-Regular.ttf` | 16,648 | `1c67f068fea8bb09bf099c088b1cf64bd27516a6e07f4684344873564bb66a67` |
| 56 | `fonts/KaTeX_Script-Regular.woff` | 10,588 | `d96cdf2b3bdd4d64a8fd5f74a4c467f123a8a73931cd435889f08ffaf9bf947a` |
| 57 | `fonts/KaTeX_Script-Regular.woff2` | 9,644 | `036d4e95149b69ff9bcc0cd55771efeb25ffa3947293e69acd78d5ac328c684b` |
| 58 | `fonts/KaTeX_Size1-Regular.ttf` | 12,228 | `95b6d2f1a50173bfedb8c63e1d1c99b10427d0a4df4201cb44513b226951a22b` |
| 59 | `fonts/KaTeX_Size1-Regular.woff` | 6,496 | `c943cc986384f59e86bea5fd7dc50a9c4dfe567a7c05eb40d6790720dead97c9` |
| 60 | `fonts/KaTeX_Size1-Regular.woff2` | 5,468 | `6b47c40166b6dbe21a5dfca7718413f2147fd2399be1ba605d8ad39cedf25dfe` |
| 61 | `fonts/KaTeX_Size2-Regular.ttf` | 11,508 | `a6b2099fb555c60e3a0db3a08842ebf1d732c6eb4e4bf44913613bed4fc4e39b` |
| 62 | `fonts/KaTeX_Size2-Regular.woff` | 6,188 | `2014c523c3210bcc166648c4d4cc57f05b747df07a24277bf71c51e67dc79e3d` |
| 63 | `fonts/KaTeX_Size2-Regular.woff2` | 5,208 | `d04c54219f9eaec6d4d4fd42dfb28785975a4794d6b2fc71e566b9cd6db842dd` |
| 64 | `fonts/KaTeX_Size3-Regular.ttf` | 7,588 | `500e04d54f0d51666332c9d2089aa803be22aa878eca539e59fa53c6e522b082` |
| 65 | `fonts/KaTeX_Size3-Regular.woff` | 4,420 | `6ab6b62e9b62dae2c00dd90f791bd10950be0ecc3490d7d6045f51c2e8fe0949` |
| 66 | `fonts/KaTeX_Size3-Regular.woff2` | 3,624 | `73d591271b1604960cb10bb90fee021670af7297017e0e98480b332d11f51995` |
| 67 | `fonts/KaTeX_Size4-Regular.ttf` | 10,364 | `c647367d1dd4e162468717d020e1fc0f1dc5c26ebfdffbe55261713bf88c5877` |
| 68 | `fonts/KaTeX_Size4-Regular.woff` | 5,980 | `99f9c6750b489c9462bf04900bd3f939df9b829339daaaaa99ef5495cdddea58` |
| 69 | `fonts/KaTeX_Size4-Regular.woff2` | 4,928 | `a4af7d414440a1c1790825cfb700cf9cf43b0f2c4b04f0ebc523011ad9853ec0` |
| 70 | `fonts/KaTeX_Typewriter-Regular.ttf` | 27,556 | `f01f3e87d9c6a61c0c081ceb577abd864eb00a612f7ac1620dd6915fad2ef5aa` |
| 71 | `fonts/KaTeX_Typewriter-Regular.woff` | 16,028 | `e14fed02b1aba7ce9f5afd5844b5d0321b22351febc720e0de8b8723527609f7` |
| 72 | `fonts/KaTeX_Typewriter-Regular.woff2` | 13,568 | `71d517d67827787cfabdf186914cc3358eda539e37931941f2b2fd4a21f68c0b` |
