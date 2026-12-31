---
order: -17
title: "ZY Video Engineering Notes: Code Review by Module, Source Ad Audit, a Reverse-Proxy Design for videodl, and the Capability Audit Summary"
desc: "Engineering deep-dive companion to the PikachuTV/ZY Video introduction: a five-module code review with criteria and fixes, a per-source ad health check (playlist layer vs burned-in picture layer), a signed-token reverse-proxy design for running videodl server-side, the current app introduction, and a summary of the videodl capability audit."
date: 2026-12-31
category: "Tech Notes"
tags: ["Android", "Video", "Code Review", "HLS", "Reverse Proxy"]
words: 10342
readMins: 52
slug: "p-27-zy-video-engineering-notes"
---

This post merges the engineering documents around ZY Video (the mobile video aggregator player modified from videodl): the code review report, the source ad health-check report, the reverse-proxy design analysis, the two introduction documents (current and early), and a summary of the capability audit (`AUDIT.md`). The full introduction with its 35 rounds of iteration is already published separately, so it is not repeated here; the audit's round-by-round version log is likewise summarized rather than reproduced in full.

## 1. Code Review Report (by Module, 2026-10-05, Round 1)

Ground rule: **only things actually verified this round are listed.** "Verified safe" = the implementation was read and a criterion is given; "fixed" = there was a change and verification was run; "not checked" = not yet read line by line, and **not** treated as fixed.

### 1.1 Verified safe this round (with criteria)

| # | Location | Criterion | Conclusion |
|---|---|---|---|
| 1 | Update comparison `WebActivity` 1042/1057 + `Updater.cmpVer` | Numeric compare when `versionCode` exists; otherwise `cmpVer` compares **segment by segment numerically** (`num()` has an internal try, illegal segments count as 0) | No classic string-compare bug like "1.10 < 1.9" ✔ |
| 2 | `Box.unhex()` hex decoding | Call site 1 has an outer `try` reporting "hex decode failed"; call site 2 first checks `matches("[0-9a-fA-F]+")` and even length | Malformed config cannot throw an uncaught exception ✔ |
| 3 | Live channel zapping `liveZap()` | Non-cross-group: explicit message at head/tail, no out-of-bounds; cross-group: `(t+L)%L` wrap, at most one full traversal, silent return if no different channel found; empty list guarded | No out-of-bounds / infinite loop ✔ |
| 4 | `split("?")[0]`-style indexing in Java | All 6 sites are of the "split returns at least 1 element" form | Always safe, not a hazard ✔ |
| 5 | Unguarded `Integer.parseInt` | 16 sites checked one by one: `Box.unhex` has an outer try; `MoreSites`' `(\d+)P` only matches digits and sits inside the parse flow's try; `Updater.num()` has its own try | Not fatal ✔ |
| 6 | WebView lifecycle | `onDestroy` calls `sniffer.destroy()` + `web.destroy()` and `removeCallbacksAndMessages(null)`; the sniff probe has a `sniffArmed` guard (no spinning after stop) | No leak / no busy loop ✔ |
| 7 | Cache caps | `LocalProxy`: 64 playlists, 32 connections; `SpiderHost`: `CACHE_MAX=8` | Long sessions do not grow unbounded ✔ |

### 1.2 Fixed this round and in recent rounds (all verified)

| Problem | Fix | Verification |
|---|---|---|
| **Spider sources eaten by de-duplication** (none of the user's added spiders joined search) | `allSites()` gained `sig()`: spiders keyed by key, maccms by api+path | Real device 28→30 sources; user spider "Guazi" measured **99 results**; gate ⑱ + `jvmtest` 1.50 |
| Adding a source with the same API as a built-in "reported success but could not be found" | De-dupe against built-ins by api+path, reject honestly and name the clash | Real device + `jvmtest` 1.49 |
| Obscure sources rejected by "real test failed" | Multiple keywords + keyword-less (`-`) liveness check | `jvmtest` 1.49 (keyword-less check ok/n=20) |
| Key collisions writing duplicate entries | Collisions always get an automatic suffix (`hasKey`) | `jvmtest` 1.49 (`cjlziapico_2`) |
| Detail page left with only 3–4 sources | New bridge `detailPeers`: pull details directly from peer sources already known from search | Real device 14 sources; `jvmtest` 1.48 (15 sources → 13 sources) |
| VOD/live playback speed shared | Split into `PS.rate` / `PS.rateLive` + `curRate()` | Real device: VOD 1.25x, live still 1x |
| Playback memory wiped by `pos:0` | Only reset on episode change; same episode keeps position | User confirmed "playback memory is fixed" |
| Accidental seek gestures | 28px start threshold, direction ratio 1.6, 18px dead zone | Real device: 20×16 and 80×60 do not seek, 100×10 seeks (102→381s) |
| Auto-next-episode countdown popup | Silent 3-second `setTimeout`; dragging the progress bar / `playing` auto-cancels | Real device: panel never appears, episode 02 starts after ~3s |
| Ad filtering (inserted ads / CUE / subtitle injection / foreign-directory blocks) | `AdFilter` + proxy playlist cleaning + switch on by default | Real device: playlist 975→964 lines, 0 segments from the ad directory |

### 1.3 Module 1: Updates (download / verify / install) — **fully reviewed, no bug**

| Stage | Implementation | Criterion |
|---|---|---|
| Download | Lands as `.part` first; only `renameTo` over the old package after md5 passes | A break/kill mid-download cannot leave a "looks complete, actually half" package to fool the installer |
| HTTP | `code != 200 && code != 206` → throw | 404/403 etc. are never written into the file as content |
| Integrity | If a 32-char md5 is supplied, `md5Of()` verifies; on mismatch **delete the package and report expected/actual** | Truncated downloads are also caught by md5 |
| Failure cleanup | `attempt()`'s catch deletes `.part` | No garbage left |
| Retry | Only on `IOException` (network class) retry once via CDN; md5 mismatch/404 do not retry | No wasted work |
| Install permission | `Build.VERSION.SDK_INT >= 26 → canRequestPackageInstalls()`; manifest has `REQUEST_INSTALL_PACKAGES` | The common targetSdk 33 "cannot install" cause (missing permission) is absent here |
| Launching the installer | Custom `ApkProvider` + `FLAG_GRANT_READ_URI_PERMISSION \| FLAG_ACTIVITY_NEW_TASK`; before install, verify "file exists and ≥1024 bytes" | No `FileUriExposedException` (targetSdk≥24) |
| Provider security | `openFile()` **ignores the path in the URI**, only serves `Updater.apkFile(ctx)`; read-only; `android:exported="false"` | No path traversal; other apps cannot read files through it |
| Version comparison | Numeric when versionCode exists; otherwise `cmpVer()` segment-wise numeric (`num()` has try) | No "1.10 < 1.9" classic bug |

### 1.4 Module 2: Platform parsing / parse lines — **no must-fix bug; two "pending" items, since fixed**

Verified safe:

| Location | Criterion |
|---|---|
| `VipParse.build()` | Line URLs are assembled via `enc()` = `URLEncoder.encode(s,"UTF-8")`; only the `raw` line is concatenated as-is — Chinese/special characters cannot break assembly |
| `VipParse.gateScript()` | The src injected into JS is wrapped with `JSONObject.quote()` — quotes cannot break the script |
| `CommonParsers.resolve()` | Fixed 6-thread pool; `AtomicBoolean done` stops at first success; **deadline polling** (150ms steps); **every path calls `shutdownNow()`**; results aggregated under `synchronized`, at most 4 per provider | No thread leak, no unbounded waiting |
| `Extractor.media()` | Extension parsed from URL, abnormal forms fall back to `mp4`; `m3u8/mpd` → `quality=hls`; carries `page/referer/cookie` ownership | Data structure correct |

The two pending items — **fixed in 2.1** (`Extractor.probeMedia()` content probing, one mechanism curing both):

| Pending item | Fix | Verification |
|---|---|---|
| ① Aggregator candidates not probed (error pages/ad links would be played as streams, failing first and waiting for source switch) | `CommonParsers.resolve()` probes candidates on the same background thread (at most 6, keep 4): **web-page candidates are dropped outright** | `jvmtest` 1.52: `gitee page -> page [OK]` |
| ② Extension-less HLS direct links handed whole to `<video src>` | If probing finds `hls`, mark `ext=m3u8/mime=hls`; JS `isHls` **additionally recognizes `ep.ext==='m3u8'`** | `jvmtest` 1.52: `real playlist -> hls [OK]`; real device 2.1 plays normally (`readyState=4`, 1920×816) |

Gate `uicheck` ㉑ (`probeMedia` exists / `CommonParsers` drops page and marks m3u8 / JS isHls recognizes ext). Released as **2.1** (versionCode 103, md5 `8d6b91da7bb5b8b847cd3820ed00a49b`, uploaded to Gitee).

Original pending items (kept verbatim for comparison):

1. **Aggregator parse candidates had no "actually playable" check**: `CommonParsers` handed anything `.m3u8`-looking to the player. If a parse service's response contained a "stream-looking" address (a link in an error page/ad), playback would fail first and then auto-switch source. — A thorough fix needs a HEAD/GET probe per candidate, costing a few seconds per parse; the "fail then auto-switch" fallback made it an acceptable design.
2. **Extension-less HLS direct links**: addresses like `.../playlist?token=<redacted>` — JS-side `isHls` only looked at `.m3u8`/`mpegurl`, so they could be played as `<video src>` (structurally doomed). The local proxy side has `#EXTM3U` magic detection covering the "via proxy" path; the direct path had no cover. — A real fix: route "no extension + possibly HLS" addresses through the local proxy before playback (so magic detection applies). It needed a real such stream on a real device to verify, hence "pending".

### 1.5 Module 3: Casting `core/Dlna.java` — **no bug**

| Stage | Criterion |
|---|---|
| SSDP discovery | `DatagramSocket` has `setSoTimeout(600)`; outer `while (now < end)` bounds total time; de-dupe by `LOCATION`; socket closed in `finally`; multicast lock `lockMulticast/unlockMulticast` paired | Cannot hang, leak the socket, or duplicate devices |
| Device description `describe()` | 4s/5s timeouts; both regexes are **non-greedy + consume characters each round** (the `sm.find()` loop cannot spin); `controlURL` resolved with `URI.resolve`; any exception returns null | Malformed XML cannot drag discovery to death |
| SOAP control `soap()` | 5s connect / 8s read timeouts; carries `SOAPAction`; `setFixedLengthStreamingMode`; **HTTP ≥400 and `<upnp:error` both count as failure** returning `ERR:…` | Failures have explicit return values, never silent success |
| One "looks like a bug but isn't" | In `soap()`, `setRequestMethod("POST")` comes after `Http.open()` — checked specifically: `Http.open()` only does `openConnection()` + headers/timeouts, **does not initiate a connection**, so changing the method there is legal | Casting will not be wholly broken by `ProtocolException` |
| No-multicast environments | `manual(hostOrUrl)` supports manually entering the TV IP / description URL | Fallback path exists |

**Suggested end-to-end verification (not done this round, listed as todo)**: run a **fake DLNA renderer** locally (receive M-SEARCH → reply LOCATION → serve describe XML → receive SOAP and reply 200) and walk the full `discover → describe → setUri/play/pause/seek` chain. That is more reliable than "looks right", but needs a real device; this round was static review only.

### 1.6 Module 4: WebView interception / sniff hit determination — **two real bugs dug out, fixed and verified on device**

| # | Problem | Impact | Fix | Verification |
|---|---|---|---|---|
| 1 | `addFound()` used `foundCount`/`foundSeen`, but **neither was declared anywhere** | Every sniff hit threw `ReferenceError` on the first line → **not one stream grabbed via parse lines ever connected** (looked like it ran; everything was eaten by the exception) | Declare `var foundCount = 0, foundSeen = {};` and reset at **the start of each sniff round** (otherwise the 40-item cap accumulates across rounds) | Real device: `foundCount` increments 0→2 normally |
| 2 | Ownership check `var mine = !sniffWant \|\| …` | When `sniffWant` was empty it **counted as a hit instead** → late stray hits after stop/finish would attach to the current episode (cross-talk / wrong content) | Changed to `var mine = !!sniffWant && sniffWant.t === epToken();` (must be sniffing and owned by the current episode) | Real device: empty 0→0 not attached; while sniffing 0→1 attaches |
| 3 | Java `onSniff` accepted hits unconditionally | **Video ads** mounted by the parse page itself would be taken as "parse results" | ① Only accept while `sniffArmed`; ② `AdFilter.isAdUrl()` skips known ad hosts | Static + gate ⑲ + `jvmtest` 1.51 (ad hosts blocked, normal CDNs not harmed) |
| — | `PkWebClients.hit()` criterion | Only recognizes playlists/whole files, explicitly excludes `.m4s`/bare `/hls/` fragments, API21+ GET only | **Was already correct, unchanged** | Confirmed by reading code |

Gates: `uicheck` ⑲ (ownership check + `sniffArmed` + `isAdUrl`), ⑳ (undeclared variables must be declared and reset). Released: **1.98** (versionCode 101, md5 `669a9f569a36efc0dd832d8f5776e45a`, uploaded to Gitee).

### 1.7 Module 5: Live table parsing boundaries `collect/Live.java` — **no bug**

| Location | Criterion |
|---|---|
| `parseM3u()` | Channel name from `lastIndexOf(',')` (commas inside attributes cannot truncate wrongly), falls back to `tvg-name`; bare address lines without `#EXTINF` are skipped | Malformed m3u cannot throw, cannot mistake attributes for channel names |
| `parseTxt()` | `indexOf(',')` + `c <= 0` guard; `#genre#` recognizes groups; only accepts addresses starting with `http` | Blank lines/comments/bad lines all skipped safely |
| `merge()` / `key()` | First merges by "normalized group + channel name" (CCTV1 / CCTV-1 / CCTV-1 Chinese name do not duplicate), each URL subject to a `perCh` quota | Same channel from many sources cannot explode the list |
| `pull()` cache protection | Empty result → **keep the old table** and surface the error to the UI; result less than half the old table → also keep the old table | Upstream jitter cannot blank the live page (previously reported on device) |
| Oversized tables | A 3759-line / 700+-channel table was pulled on device (9.6s → 6217ms, pool 8) | No timeout/memory problem |

Conclusion: this module **needs no fixes**; malformed-input tolerance and "don't let a bad pull wipe the old table" — the two things most likely to cause user-visible incidents — are both handled.

### 1.8 Review summary (five modules done)

| Module | Conclusion |
|---|---|
| 1 Updates (download/verify/install/Provider) | No bug |
| 2 Platform parsing / parse lines | No must-fix bug; 2 pending (aggregator candidates unprobed, extension-less HLS direct links uncovered) — since fixed in 2.1 |
| 3 Casting `Dlna` | No bug (end-to-end fake-renderer verification still todo) |
| 4 WebView interception / sniffing | **2 real bugs fixed** (undeclared variable killing all parse-line stream grabbing; ownership check treating empty as hit) + real-device verification |
| 5 Live table parsing | No bug |

**Release 2.0**: the results of the module 1–5 review (including module 4's two key fixes and all gates) became the 2.0 baseline. Items explicitly **not** counted as fixed were carried forward in order (the update download/verify/install segment and `collect/Live.java` table-parsing boundaries were later closed by modules 1 and 5 above). Next-round plan: go in 3→1→2→4→5 order (shortest path first, most likely user-visible problems first), reporting **"found / fixed / pending"** per module; real bugs get fixed + device-verified + released immediately.

## 2. Source Ad Health-Check Report (2026-10-05)

### 2.1 Method (real data, not guessing from names)

| Layer | Approach | Coverage |
|---|---|---|
| Playlist layer (delivery chain) | For each source, search the same show → take the real m3u8 → fetch master+variant playlists → count CUE/SCTE-35 markers, injected subtitle groups, preview-image tracks, ad hosts/paths/named segments, and **foreign-directory inserted blocks** (main-directory share & anomalous segment share) | Playlists obtained for 19/27 sources |
| Picture layer (burned-in text ads) | Open the same show per source on a real device, play ~12 seconds, screenshot, inspect by eye | 13 shots (12 with source matching target) |
| Parse sources | Fetch each line's page HTML, check for marquee scrolling text / overlays / ad words | 10/10 lines |

Definitions:
- **Playlist-layer "foreign-directory insertion"** = when the main directory share is ≥60%, the number of segments coming from other directories (in practice: "feature in one directory + ad block in another").
- **Picture-layer "has ads"** = promotional/sponsor text appearing in the video pixels — this kind **cannot be removed at the playlist layer** (it is part of the content itself).
- Sampling was done **with ad filtering on**: the picture layer shows the post-filter result, the playlist layer counts the raw playlist.

### 2.2 Per-source results (VOD sources)

| Source | Playlist layer | Picture layer (sample) | Conclusion |
|---|---|---|---|
| TXNQ Zhuiju | Episodes are platform pages (no direct links) | — | Playback goes via platform parsing; no episode-level picture sampling this round |
| Quantum  | No recognizable ad features | — | Playlist layer clean |
| Feifan  | No recognizable ad features | Copyright card (part of the feature), no ads | Clean |
| Jisu  | No recognizable ad features | Screenshot taken (rs=4, not yet inspected frame by frame) | Playlist layer clean |
| Modu  | Foreign-directory insertion: 54 segments (main dir 88%) | Screenshot taken (rs=4, not yet inspected) | Inserted blocks at playlist layer |
| 360 | Foreign-directory insertion: 8 segments (main dir 98%) | Copyright card, no ads | Inserted blocks at playlist layer; no ads seen in picture |
| Wujin  | Stream fetch failed (HTTP 403, script side) | — | Not covered |
| Suoni  | Stream fetch failed (HTTP 403, script side) | — | Not covered (real-device chain previously worked) |
| Guangsu  | No recognizable ad features | — | Playlist layer clean |
| Tianya  | Stream fetch failed (API not JSON) | — | Not covered |
| Hongniu  | No recognizable ad features | Screenshot taken (rs=4) | Playlist layer clean |
| Jinying  | No recognizable ad features | Screenshot taken (rs=4) | Playlist layer clean |
| Dianying Tiantang  | No recognizable ad features | Copyright card, no ads | Clean |
| Uku | Stream fetch failed (connection reset) | — | Not covered |
| Baidu  | No recognizable ad features | — | Playlist layer clean |
| Aidan  | No recognizable ad features | — | Playlist layer clean |
| Baofeng  | Foreign-directory insertion: 9 segments (main dir 98%) | Screenshot taken (rs=4) | Inserted blocks at playlist layer |
| Sina  | No recognizable ad features | — | Playlist layer clean |
| Guancai (VOX)  | Episodes are iQIYI pages (no direct links) | — | Via platform parsing; no picture sampling |
| IK | Stream fetch failed (connection reset) | — | Not covered |
| Zuida  | Stream fetch failed (connection reset) | — | Not covered |
| Jian'an  | Episodes have no direct links (platform pages) | — | Also: its search ignores keywords (returns the whole library), already blocked by the relevance guard |
| Juliang  | No recognizable ad features | Screenshot taken (rs=4) | Playlist layer clean |
| Xigua  | No recognizable ad features | Screenshot taken (rs=4) | Playlist layer clean |
| Ruyiyun  | Stream fetch failed (connection reset) | — | Not covered |
| Maoyan  | Foreign-directory insertion: 6 segments (main dir 97%) | Screenshot source mismatch (voided) | Inserted blocks at playlist layer; earlier device test: 4 ad blocks × 3 segments |
| iQIYI  | Foreign-directory insertion: 5 segments (main dir 98%) | Picture has burned-in text ad: "This program is sponsored by 778901.com, register and get 888 / main business: card games, electronic, live dealer, sports, esports" | The only source confirmed on device to have picture-layer ads; text is burned into video pixels, playlist filtering cannot remove it |

**Playlist-layer summary**: of the 19 sources with playlists, **5 have "foreign-directory inserted blocks"** (Modu 54 / Baofeng 9 / 360 8 / Maoyan 6 / iQIYI 5 segments), the other 14 are clean; **no source** showed CUE/SCTE-35 markers or `TYPE=SUBTITLES` injected subtitle groups (both kinds we could already delete, and measurement confirms they are absent).

**Picture-layer summary**: of 12 sampled sources, **only the iQIYI source was confirmed to have "text ads burned into the picture"**; Feifan/Dianying Tiantang/360 show the **feature's own copyright card** (not an ad). Modu/Hongniu/Jinying/Jisu/Juliang/Xigua/Baofeng were captured at `readyState=4` (frame-by-framedetermination could continue on request).

### 2.3 Parse sources (10 lines)

| Line | Page check | Notes |
|---|---|---|
| TXNQ | 11,080 chars, no marquee, has "scan code" text + 2 overlay styles | Has promotional elements, but **our player never displays the parse page** (only takes the stream URL in a hidden sniffing WebView) |
| Supi  | 49,289 chars, 15 overlays, no ad words | Same as above, does not affect the picture |
| Qilin 1  | 177 chars (empty shell) | Possibly dead |
| M1907 | 1,035 chars + 1 iframe | Normal player shell |
| Node | 4,936 chars, no player markers | Doubtful |
| Bangning  | 134 chars (empty shell) | Possibly dead |
| 66wang 2 / 66wang 3 / 66wang 1 | Connection failed/timeout | All three currently unreachable; using them in the parse panel means waiting in vain |

**Conclusion**: **not one parse line uses marquee scrolling text**; promotions/overlays on parse pages **never appear in our picture** (architecturally, that page is never displayed).

### 2.4 Uncovered areas and limits (stated honestly)

1. **8 sources yielded no playlist**: Wujin/Suoni (403), Tianya (non-JSON), Uku/IK/Zuida/Ruyiyun (connection reset). Mostly script-side failures (UA/rate limiting), not proof the sources are unusable — they still return results in on-device aggregated search.
2. **Picture layer sampled only 12 sources, 1 frame each** (at ~12s of playback): ads appearing only in the first seconds or every dozen minutes could be missed by a single frame.
3. Sources like **Jian'an/TXNQ/Guancai** whose episodes are platform pages have no direct links to test at the playlist layer; they can only be inspected after platform parsing at playback time (not sampled one by one this round).
4. Some sources' (Maoyan/Aikan) screenshots mismatched the source this round and were voided.

### 2.5 Code review findings from this round (**no code changed at that point**)

| # | Location | Problem | Severity | Suggestion |
|---|---|---|---|---|
| 1 | `app.js adStatsWhisper()` (hooked on FRAG_LOADED) | One `PK.adStats()` IPC + JSON.parse per video segment (every ~2–6s) — waste introduced when ad filtering was added last round | Low (performance) | Throttle (e.g. ask at most once per 5s) |
| 2 | `app.js platCache{}` | Page-URL → parse-result map **unbounded**, grows slowly over long viewing (KB per entry) | Low | Keep only the most recent N |
| 3 | Whole Java codebase | 100+ `catch (Throwable ignored)` (47 in WebActivity), swallowing real exceptions | Medium (latent risk) | Do not change all at once; only add logging to paths that "affect user judgment" |
| 4 | `LocalProxy` | Playlist cache cap 64 ✔, connection cap 32 ✔; `SpiderHost` spiders/loaders unbounded (keyed by jar+class+ext, actually tiny) | Low | Can leave alone |
| 5 | Sniff probe | Self-checked ✔: has `sniffArmed` guard, no spinning after stop; `onDestroy` destroys both WebViews | — | No change needed |

That round **changed no code** (per "don't touch other things without my agreement"). Items 1 and 2 were clear small fixes pending a nod.

### 2.6 Fix results (user: fix everything, mind the boundary logic)

| # | Problem | Handling | Verification |
|---|---|---|---|
| 1 | adStatsWhisper IPC per segment | 5-second throttle + reset timer in playEp (boundary: first segment of a new episode is not swallowed) | Real-device playback readyState=4; gate ⑬ |
| 2 | platCache unbounded | Unified `platCachePut`, cap 40; empty keys not written, in-use page not evicted, anti-infinite-loop boundary | Real device: pushed 200 entries → exactly 40 kept; in-use page retained true; 0 dirty empty-key entries |
| 3 | 170 empty Java catches swallowing exceptions | New `core/Swallow` (accounting only, no control-flow change), instrumentation at 170 empty catches / 22 files, Swallow itself excluded to prevent recursion | Offline unit test 1.47: count 302 (null not counted), ring 60 ✔ |
| 4 | SpiderHost instance/classloader cache unbounded | `CACHE_MAX=8`, clear-then-add (in-flight calls hold references, unaffected) | Compiles + real-device playback normal |
| 5 | Sniff probe | Self-check: no change needed (has sniffArmed guard, onDestroy destroys) | — |

1.87 on real device: no crash file after install, plays the test show at readyState=4 / 1920x1080 / playlist via 127.0.0.1 proxy.

### 2.7 Check progress

- **① Re-scan of uncovered sources: done.** Wujin **now covered (playlist layer clean)**; Suoni/Uku/IK/Ruyiyun/Zuida/Baofeng still unfetchable script-side (403/connection reset) while returning results in on-device search → recorded as "not covered", not "unusable"; Tianya replies "search not supported yet".
- **② Multi-frame inspection per source: partially done.** 12 sources × 1 frame captured anddetermination： **iQIYI = burned-in picture ad**; Feifan/Dianying Tiantang/360 = copyright card, no ads; the rest captured at readyState=4 but not yet inspected frame by frame. The multi-frame version was interrupted by the wireless debugging port repeatedly failing.

## 3. videodl Parsing Algorithms → Reverse-Proxy Design Analysis

> Conclusion first: **the repository has no ready-made HTTP service** (only a stdio MCP at `mcp/server_local.py`), so "reverse proxy" = wrapping `parsefromurl` in a service of your own. Its value: **everything that cannot be ported to the phone (Node/WASM, browser automation, DRM, a clean egress IP) works fine on a server.**

### 3.1 Split "reverse proxy" into two layers; they solve different problems

| | A. Parse reverse proxy (API layer) | B. Stream reverse proxy (media layer) |
|---|---|---|
| What it does | Wraps `parsefromurl(url)` as an HTTP endpoint | Fetches bytes from the CDN with the right Referer/UA/Cookie and streams them to the client |
| Solves | Unportable algorithms: WASM, Node, browser, DRM, too many dependencies | Anti-hotlinking, region restrictions, CORS, WebView cannot set request headers, expiring direct links |
| Returns | JSON: direct link + required request headers | Video byte stream (with Range support) |
| Phone counterpart | The 20+ Java parsers in `Extractor.resolve()` | `LocalProxy.java` + `Http.java` |
| Typical gain | YouTube / Tencent ckey / Mango TV / DRM sites all become usable | 1080P seeking works, no more 403 |

**Use both together**: A obtains the address and headers → the server signs "address + headers" into a token → the client exchanges the token at B for bytes. The client never sees the Cookie and cannot use B as an open proxy.

### 3.2 Repository algorithms classified by "can it go on a server"

| Category | Count | Typical | Difficulty on a server |
|---|---|---|---|
| Pure HTTP + regex/JSON | ~50 | Youku, iQIYI, Haokan, Pear Video, Weibo, CCTV… | **Zero cost**, pip install and run |
| Needs Node / WASM | 4 | Tencent ckey (`ckey.wasm`), CCTV `decrypt.js`, xmflv, YouTube `jsinterp` | `apt install nodejs` on the server, code runs as-is |
| Needs browser automation | 4 | Kuaishou, Mango TV, Xinpianchang, gvvip (DrissionPage) | `playwright install chromium`, **headed mode** is more stable |
| Needs DRM decryption | 2 | Player.pl, Witty TV (`modules/cdm/*.wvd` + pywidevine) | Technically runnable, **highest legal risk, recommended against** |
| Third-party aggregator parsing | 37 | im1907, snapany, vget… | Same on a server, but stability is out of your control |

**Key point**: the workarounds used inside our own app (Tencent via the old platform=11 API, CCTV taking only hls_url) **do not need workarounds on a server** — run the repository originals and the success rate is higher.

### 3.3 Data contract: which VideoInfo fields the proxy actually needs

`parsefromurl()` returns `list[VideoInfo]`; the proxy only needs to extract these fields (the rest are for the downloader/ffmpeg):

    download_url                     # direct link
    default_download_headers         # ★ must be carried to the CDN verbatim, else 403
    default_download_cookies         # ★ same
    audio_download_url               # DASH separate audio track (proxy/merge together if present)
    default_audio_download_headers
    ext / title / cover_url / source / identifier
    download_with_ffmpeg             # hints whether the server must merge (common for Mango/Tencent/VIP episodes)

> Copy this table for the proxy API's field design; do not invent your own.

### 3.4 API design

    POST /api/parse
        Header: X-Auth: <shared secret>
        Body: {"url": "https://...", "sources": ["BilibiliVideoClient"], "cookies": {...}}
        Reply: {"ok": true, "cached": false, "items": [
              {"title":"...", "source":"BilibiliVideoClient",
               "play": "/api/proxy?t=<signature>",           # used for both play and download
               "audio":"/api/proxy?t=<signature>",           # only when merging is needed
               "ext":"mp4", "quality":"1080P", "cover":"https://...",
               "note":"needs ffmpeg merge"}]}

    GET  /api/proxy?t=<signature>       # m3u8 auto-rewritten; everything else passed through (incl. Range)
    GET  /api/health
    GET  /api/stats                # optional: bandwidth / hit rate

**The signed token is the soul of this design**; its content is an HMAC of "URL + Referer + Cookie + expiry":

    payload = {"u": direct link, "r": Referer, "c": Cookie, "a": audio track address, "e": expiry timestamp}
    t = base64url(payload_json) + "." + hmac_sha256(SECRET, payload_json)

Three benefits at once:

1. **No allowlist needed**: only addresses we signed pass `/api/proxy`; hand-editing the URL invalidates the signature → natural SSRF / open-proxy protection;
2. **Cookies are never sent down** to the client; they stay on the server;
3. **It can expire**: Bilibili/Tencent direct links are time-limited anyway (minutes to hours); when the token expires the client simply re-parses.

### 3.5 Eight things the implementation must get right (pitfall list)

1. **Range must pass through**: forward `Range` / `206` / `Content-Range` / `Accept-Ranges` verbatim, otherwise large mp4s cannot seek (already stepped on this in LocalProxy on the phone).
2. **Client disconnect must cut the upstream**: Flask generator + `try/finally` closing the upstream connection, otherwise after the user leaves the server keeps pulling 1.6GB for them at 1KB/s (measured on Tencent CDN).
3. **m3u8 rewriting**: segment lines and the `#EXT-X-KEY` URI must all become signed `/api/proxy` addresses; **mind real newlines** (in LocalProxy we once wrote `\n` as a literal and broke the whole chain).
4. **DASH merging**: when `audio_download_url` exists, the server runs `ffmpeg -i v -i a -c copy out.mp4` and streams that to the client. On the phone this is "a big project"; on a server it is one command — one of the proxy's biggest wins.
5. **Result caching**: parsing is slow (many clients probing concurrently); cache by `url` for 5–15 minutes; but **direct links expire**, so store the parse time and check remaining validity on return.
6. **Concurrency and rate limiting**: videodl's client is a global singleton (that is how the repository's MCP uses it); with multiple workers, one per worker; limit parse concurrency with a thread pool (`clients_threadings` can be passed directly).
7. **Timeouts**: the repository defaults to `max_retries=5` with no timeout; the server side must add its own (on the phone we hit "a poisoned domain dragging one parse to 90 seconds").
8. **Egress IP**: YouTube's `Sign in to confirm you're not a bot` is an **IP-reputation** problem — a server with a clean egress (home broadband/VPS/proxy pool) just works. This is something the proxy can solve and the phone never can.

### 3.6 Deployment shape

    [Phone App] ──HTTPS──> [Nginx: TLS+rate limit] ──> [gunicorn/uvicorn multi-worker]
                                                            │
                                                videodl (one client per worker)
                                                node / ffmpeg / chromium (as needed)
                                                            │
                                                    each site's API + CDN

- Image contents: `python3 + nodejs + ffmpeg` (add `playwright` for browser sites), `pip install -r requirements.txt`;
- **Bandwidth is the main cost**: 1080P is ~2–5 Mbps per stream, 10 simultaneous ≈ 30 Mbps. For personal use, it is recommended to **use it only as a parse service** (layer B stays on the client's local proxy), so the server only carries API traffic (a few KB per call) and costs almost nothing; only move layer B to the server when you must solve "region restrictions / anti-hotlinking".

### 3.7 App-side integration

A switch on the existing structure (small change):

1. `assets/index.html`: two inputs in settings — **parse server address** + **shared secret** (stored in localStorage);
2. `WebActivity.Bridge.resolve()`: try the server `POST /api/parse` first (3–5s timeout); on success return items directly to JS (url already in `/api/proxy?t=` form, referer/cookie empty);
3. Failure or unconfigured → **fall back to local parsing** (the current 20+ Java parsers), experience unchanged;
4. Playback/download unchanged: `playEp` sees an empty referer and skips the local proxy, playing the server address directly.

That yields a "**dual engine**": with the server up everything parses; with it down/offline the app still works.

### 3.8 Risks and boundaries (must be stated)

- Publishing the repository's capability as a service = **running your own whole-web parse site**; target sites will ban IPs and accounts. For personal use, always: shared secret + listen only on LAN/Tailscale + rate limiting.
- **DRM (Player.pl / Witty TV) is explicitly a legal red line**; even though technically feasible it is not recommended, and no decryption code was written in the reference implementation.
- Do not make it an open proxy where "anyone can fill in any URL" — the signed-token mechanism exists precisely to plug that hole.

### 3.9 Trade-off vs. "keep porting to Java by hand"

| | Reverse proxy | Java port (status quo) |
|---|---|---|
| Coverage | Repository's 70 + 37 aggregators, **all usable** | 37/70 implemented |
| WASM/Node/browser/DRM | Install on server and go | Basically impossible |
| Region restrictions | Solvable by changing egress IP | Unsolvable |
| DASH merging | One ffmpeg line | Must write an fMP4 muxer |
| Cost | Server + bandwidth | 0 |
| Dependency | Must reach the server | Fully offline-capable |
| Privacy | Cookies/links pass through your server | On-device only |

**The optimum is not either/or but coexistence**: the server as the "heavy workshop" (YouTube, complex sites other than DRM, DASH merging), local Java as the "pocket toolbox" (direct-connect sites like Bilibili/Youku/iQIYI, and the offline fallback).

### 3.10 Reference implementation (placed in server/, syntax and core logic verified)

    server/videodl-proxy.py     single-file Flask service (334 lines)
    server/Dockerfile           python + node + ffmpeg image
    server/requirements.txt

Run it:

    pip install -r server/requirements.txt
    export VD_AUTH=<shared secret>  VD_SECRET=<redacted>   # openssl rand -hex 32
    python3 server/videodl-proxy.py           # default 0.0.0.0:8788

Use it:

    # Parse
    curl -s -X POST http://127.0.0.1:8788/api/parse \
         -H 'X-Auth: <shared secret>' -H 'Content-Type: application/json' \
         -d '{"url":"https://www.bilibili.com/video/BV1GJ411x7h7"}' | jq

    # Play (append items[0].play to the server address; players/downloaders eat it directly)
    # http://127.0.0.1:8788/api/proxy?t=xxxxx

    # When audio merging is needed
    # /api/merge?t=<video token>&a=<audio token>

#### What was verified (measured locally)

    Sign/verify: pass
    Swap URL, keep old signature: rejected ✔
    Flip one signature character: rejected ✔
    Forge without secret: rejected ✔
    Expired token: rejected ✔
    m3u8 rewriting: real newlines (7), KEY URI rewritten ✔, relative segments completed ✔, absolute segments rewritten ✔
    serialize field mapping: referer/cookie enter the token correctly and are not returned in plaintext to the client ✔

#### Concrete app-side changes (4 steps, small)

1. **Top-bar settings** (two inputs in index.html, stored in localStorage like SESSDATA):

       <input id="srvUrl" placeholder="Parse server, e.g. http://100.64.0.5:8788" />
       <input id="srvKey" placeholder="Shared secret" />

2. **Add a branch in the Bridge** (WebActivity.java, before Extractor.resolve):

       String srv = prefs.getString("srv_url", "");        // from settings
       if (srv.length() > 0) {
           try {
               JSONObject body = new JSONObject().put("url", url);
               // POST srv + "/api/parse", with X-Auth, 5s timeout
               // On success: make items' play/audio absolute, build Data.Media back to JS
               //   url  = srv + item.play      (referer/cookie empty — server already handled it)
               //   title/quality/source copied as-is
           } catch (Exception e) { /* timeout or failure: silent fallback */ }
       }
       List<Data.Media> items = Extractor.resolve(url, referer, cookie);   // local fallback

3. **Playback/download unchanged**: `playEp` sees empty `referer` and skips LocalProxy, playing the server address directly; downloads go straight via `Http`.

4. **Degradation policy**: no server response in 3–5 seconds counts as unconfigured; local parsing takes over — user experience unchanged, but with the server up, YouTube / Tencent ckey / Mango TV / DASH merging all become available automatically.

> Recommendation: by default **put only parsing on the server** (API traffic a few KB per call, almost free); only move the stream there too when solving "region restrictions / anti-hotlinking" (that is where the bandwidth cost is).

## 4. ZY Video — Mobile Video Player (Personal Work): Current Introduction

> **This document covers only the Android app.** The web version is **a separate line** (not in this repository) with its own `README/CHANGELOG`; the two document sets are **kept apart, never mixed**.

> In one sentence: a desktop "paste a link → parse and download" script turned into a **tap-to-play** phone player; from 3.3 the "download" mainline also returned to the app (DASH dual-track merging and TS-to-mp4 both done on the phone in pure Java, offline, no re-encoding). Pure Java + a local web UI, no Gradle, no AndroidX, no third-party SDK; one command produces a package.

> APKs are published in a **Gitee releases directory** (the app's built-in update source is there too); this repository **holds only the Android side**: APK + Android docs.

### 4.1 Introduction

ZY Video is an Android video player I built to solve one thing: **watching films and following series on the phone**.

- **Aggregated search + multi-source fallback** — 20+ built-in collection sources searched **concurrently**, results grouped by source with single-source filtering; the same title shows a dozen-plus sources on the detail page, and if one will not play you switch to another. Source switching only moves **within the same show and same episode** (from 3.0) — never jumps to another show or back to episode 1; "search other sources again" merges newly found sources into the current list without affecting the one playing;
- **Ad filtering (playlist layer)** — CUE/SCTE-35 ad blocks, injected subtitle groups, ad segments, foreign-directory inserted blocks, and **short inserted blocks** bracketed by `#EXT-X-DISCONTINUITY` (from 3.0); filtering cleans the playlist through the local proxy without changing any "which episode you are watching" state. Ads **burned into the pixels** (e.g. some sources' card-game watermarks) are unreachable at the playlist layer; the app marks them `⚠ burned-in picture ad` in the source-switch list and prefers clean sources by default (can be turned off in settings);
- **Live TV** — multiple live tables (CCTV / satellite / local / Hong Kong-Macao-Taiwan / overseas, plus platform rotations like Bilibili / Huya / Douyu / YY / Migu); tapping a channel first probes **on your device, on your SIM's network** (playlist → can the newest segment actually return bytes) and only plays a line that truly produces picture; channel tables auto-update on launch, are searchable, favoritable, and speed-testable;
- **Douban ratings** — list cards and detail pages show Douban scores (direct to Douban; with throttling, fallback channels and local cache, see 3.0/3.1);
- **Add/switch your own sources** (from 3.6) — "Me → Video sources" ships measured-working collection sources and live tables, and you can add your own: after entering an address the app **downloads, parses and verifies on the spot**; anything that does not parse into content is rejected with a reason; switching a source takes effect in search and home immediately;
- **Casting** — phone and TV on the same WiFi, one tap to push to the TV (DLNA: SSDP discovery + AVTransport control); seeking follows on the TV;
- **Remembers progress** — watch history / continue watching: which show, which episode, how many seconds; one tap resumes (from 3.1, history residue from "played only a few seconds" is cleaned);
- **Sniffing while watching** — if the page hides the stream, a hidden WebView intercepts media requests at the network layer (from 3.0; candidates scraped from the page DOM are probed before adoption, so 404s/ad placeholders are never taken as streams);
- **Downloads to local storage** (from 3.3) — tap "Download" in the player to save what you are watching: direct links use **Range chunked parallel download + resume** (kill the process and it continues next time; 5 retries with exponential backoff); Bilibili 1080P+/4K only offers **separate DASH audio/video streams**, now **defragmented + dual-track merged** by the in-app `Mp4Mux` into a progressive mp4 (pure Java, offline, no re-encoding); HLS segments are converted to mp4 by `Ts2Mp4` after download, and what cannot convert (H.265/AC-3 and the like) is **kept as.ts and labeled honestly** for external players — never a fake mp4;
- **Playback core note** (from 3.5) — 3.3–3.4 integrated the ijkplayer native core and the APK grew to 4.3MB, but on real devices it **crashed on play** with no root cause found, so it was **removed wholesale**: back to the hls.js path (direct links to the system player, m3u8 segments fetched by hls.js), APK back to 746KB, zero third-party dependencies.
- **Downloads also get ad filtering** — HLS playlists pass through `AdFilter` before hitting disk, so the downloaded file itself is clean; `EXT-X-KEY` AES-128 and `EXT-X-MAP` (fMP4 segments) are both supported;
- **Self-updating** — silently checks for new versions at launch, **auto-downloads and auto-launches the installer** (one tap on "Install" in the system dialog); no manual package fetching. Data like channel tables also auto-updates.

It grew out of **videodl** (a desktop "paste a link → parse and download" script), while what I wanted was a phone player — so the UI became a local web page shipped with the app, parsing moved into the Android shell, and round by round it became what it is now (each round is recorded in `pikachu-dl/README.md`).

### 4.2 Architecture

    Android shell (pure Java: no Gradle / no AndroidX / no third-party dependencies)
      ui/WebActivity        one WebView + JS bridge, UI entirely in assets
      core/Http             HttpURLConnection only: fetch streams/pages + Range chunks + progress callbacks
      core/LocalProxy       local proxy: fallback for sources needing Referer/UA, and m3u8 cleaning here (ad filtering)
      core/AdFilter         ad filtering: CUE/subtitle groups/ad segments/foreign-directory blocks/short inserts (pure Java, unit-testable)
      core/Dlna             SSDP discovery + SOAP control (casting)
      core/Updater + ApkProvider   in-app update (read manifest → download → md5 verify → launch installer)
      core/Swallow          accounting for swallowed exceptions (long-run troubleshooting)
      collect/Vod           collection sources (Apple CMS): search / details / multi-source switching / add-source real testing
      collect/SourceHub     video/live source management: built-in list, add/remove/switch, config parsing (type=1 collection API)
      collect/Live          live table fetching, probing, merging, line memory
      collect/SpiderHost    TVBox spider jars (DexClassLoader, downloaded on demand and cached)
      collect/Douban        Douban ratings (throttling + fallback channel + local cache)
      extract/              parse layer: platform-specific parsers + online parse fallback + 10 parse lines
    Page layer (assets: index.html + app.js + hls.min.js, pure ES5 single page, runs on old kernels)
    Build chain: abuild/build.sh = aapt2 → javac → d8 → zip → apksig (v1+v2+v3 signing)

### 4.3 Installation

1. Download the latest `ZY Video-<version>.apk` from **Releases**;
2. First install requires allowing "install unknown apps" in system settings;
3. Open and use — afterwards **no manual package fetching**: the app checks for new versions itself.

- Minimum **Android 3.2 (API 13)**;
- The UI runs on the system WebView kernel; a newer kernel (Android 4.4+) gives the best experience.

### 4.4 Usage

> Four bottom tabs: **Home · Search · Downloads · Me** (history / live / **video sources** / updates all live in "Me"); search also works by pressing Enter in the home search box.

**Home**
- The search box **suggests as you type**: first matches from "recently searched / watch history / titles loaded on this page";
- A "continue watching" strip; one tap resumes from where you left off;
- Below: Douban charts and a category grid, auto-loading more as you scroll.

**Search**
- Type a title and press Enter → all sources **search concurrently** (built-in collection sources + your own TVBox sources); whoever returns first appears first;
- Results filter by source: `📺 TVBox sources` / `📡 CMS sources`, one drawer each, one row when collapsed;
- Tap a card for the detail page → episode counts per source listed at top (grouped the same way) → pick an episode and play;
- Source switching stays **within the same show and episode** — no jumping shows, no returning to episode 1.

**Player**

Two rows of buttons sit directly on the picture, no second-level menu:

| Position | Buttons |
|---|---|
| Top row | Back · Cast · Landscape · Parse · Settings |
| Bottom row | Previous · Play · Next · Speed · Auto-next · Skip · Episodes |

- One tap toggles state: landscape ↔ portrait, auto-next on ↔ off, skip on ↔ off; on narrow screens the rows scroll horizontally instead of eating buttons.
- **Gestures**: left-half vertical swipe = brightness, right-half = volume (both continue **from the current value**, no jump to the middle on touch); horizontal swipe = seek (casting: the TV follows); **double-tap** picture = play/pause.
- Gesture-back from landscape: **first returns to portrait**, a second press exits to the detail page — no need to rotate the phone back.
- Top-right OSD shows `resolution · time · network speed · bitrate` (can be turned off in settings).

**Live**
- Tap "Live", pick a group → tap a channel to play; a channel usually has several lines — if one will not play, switch in "Episodes".
- On tap, lines are **probed on your local network first** (playlist → can the newest segment return bytes); the line measured to produce picture ranks first (marked ✓✓ after the line name).
- "Speed test" (top right) tests every channel in the current group; playable ones turn green and move to the front.
- **Line memory**: the line that produced picture is remembered for next time; lines failing twice in a row, or undecodable locally (H.265/AC-3 etc.), are cleared automatically.
- If it truly will not play, "Episodes" offers **open this line in another player** (VLC / MX / EXO) — instantly separating source problems from local-player problems.

**Downloads**
- Tap "**Download**" in the player's top row → a drawer lists **the downloadable options for this episode** (Bilibili 1080P+/4K is DASH, marked "download only": the player cannot play it, but the download merges into mp4); the detail page top bar also has "⤓ Download";
- Each task on the "Downloads" page has progress/speed/size and can **pause · resume · delete · play locally · hand to an external player**; four in-place switches at top: concurrency (1–4 tasks), chunking (chunks per direct link), output (mp4 / ts), location (public / app directory);
- Where files go: Android 10+ via system MediaStore (**no permission needed**, visible to file managers and other apps); 6.0–9.0 prompts once for storage permission (refusing still downloads, landing in the app directory with an explanation); 4.x writes directly;
- Resume works across restarts; **no foreground service yet this round** — if the system reclaims the process under memory pressure, in-progress downloads interrupt (and resume next time), stated honestly.

**History**
- Watch records listed one by one; single delete or checkbox batch delete;
- The home "continue watching" strip resumes in one tap.

**Video sources**
- Grouped as **video sources / live sources**: video sources decide which collection APIs search uses; live sources all merge into the "Live" page;
- Each row can **switch** (video sources) / **copy** the address / **delete** (only your own);
- Top-right "**Add source**": name (optional) + address, tick "this is a live table" to parse as one; the app downloads and parses on the spot and rejects anything yielding no sources/channels, with reasons;
- Built-in sources are all measured-working and cannot be deleted.

**Settings**

Both the player's top right and the live page's top right have "Settings", all on one page, effective immediately and remembered:

| Item | Options / notes |
|---|---|
| Theme | Dark / Light / Follow system (silently follows the phone by default) |
| Aspect ratio | Fit / Fill / Crop / 16:9 / 4:3 / Original |
| Buffer tier | Smooth (less buffering) / Standard / Steadier (slow networks) |
| Connection timeout | 8–30s: how long live waits for picture before counting "unreachable" |
| Auto-switch line | On / Off |
| On-picture display | Resolution · time · network speed · bitrate |
| Cross-group zapping | Whether previous/next channel may cross groups |
| Reverse channel order | On / Off |
| Ad filtering | CUE / SCTE-35 ad blocks · injected subtitle groups · ad segments · foreign-directory blocks · short inserts |
| Avoid burned-in-ad sources | Prefer sources that do not burn ads into the picture; also marked in the "switch source" list |
| Clear live line memory | Forget "which line truly produced picture on this device" |
| Open this line in another player | Hand to VLC / MX / EXO |

Ad-related switches **reload the current episode preserving progress** when changed (otherwise the playing stream is still the old address and the change does nothing).

**Updates**
- Fully automatic by default: silent check at launch; with a new version it **auto-downloads and launches the system installer**, you just tap "Install" in the system dialog.
- Downloads are md5-verified before going to the installer; you can also check manually on the "Updates" page or turn "auto-update" off.

### 4.5 Engineering choices

- **No Gradle**: aapt2 + javac + d8 + apksig assembled into `abuild/build.sh`; a one-line change still packages in 20 seconds;
- **The browser as parser**: many sites' play addresses exist only in page JS at runtime, so a hidden WebView lets the page request the stream itself and intercepts the address at the `shouldInterceptRequest` layer — far more robust than reverse-engineering each backend;
- **Ad filtering prefers under-killing to wrong-killing**: every rule is measured from **real playlists** (foreign-directory blocks, short inserts bracketed by DISC, sources with dense DISC must stay untouched), and after changes the real playlists are regressed again;
- **Pressing down to old systems**: minimum support pressed from Android 5.0 to **3.2 (API 13)**, with two static checkers written for it — `abuild/apicheck.py` (every framework member in the dex × target platform package) and `abuild/csscheck.py` (every CSS feature × Chrome version) — turning "guessing which API belongs to which level" into a checkable list;
- **Verifiable without a real device**: `abuild/jvmtest.sh` compiles the project to classes and runs the whole parse chain plus dozens of regression assertions on a computer; `abuild/urlcheck.js` runs "page address vs playable direct link"determination and UI regression; `abuild/uicheck.py` statically checks UI elements and the bridge; `abuild/reposcan.py` fetches aggregator data sources → extracts collection APIs → **actually sends search requests to each**, counting only those truly returning title lists as valid;
- **Self-made updates**: no update SDK; a manifest + a hand-written `ContentProvider` + md5 verification launches the installer;
- **No downloads** (historical note in the source): the app only "watches" (VOD/live/parse/cast/update); the whole download apparatus (foreground service, task table, m3u8 segment merging) was **deleted wholesale** in 1.24 — later re-added in 3.3 as described above;
- **Clean up every round**: temporary probes, build intermediates, and abandoned implementations do not stay in the repository.

### 4.6 Versions and updates

- Current version **3.2.41** (versionCode 156); per-version changes in `CHANGELOG.md` (one entry per 3.2-series release);
- Update package naming `ZY Video-<version>.apk`; the app reads the version from the filename to judge newness (segment-wise numeric, 1.11 > 1.9);
- Two update-source paths: `releases/update.json` (if the main site is unreachable, direct to the `raw.giteeusercontent.com` CDN) and the Gitee directory API; either working suffices; **network failure is not a crash** and no longer pops a "last crash" page;
- English docs in `README.en.md` / `CHANGELOG.en.md`;
- Releasing: `abuild/release.sh` does "version +1 → build → produce package, md5 and update manifest" in one command; upload the package to the Releases directory and the app discovers it on next check;
- Verification: an `md5.txt` in the same directory enables pre-install verification; without it installation still works — the system installer verifies the signature itself.

### 4.7 Disclaimer

This project is for personal learning and personal use only; do not use it commercially or to spread infringing content. Parsing capability comes from public third-party APIs whose availability changes at any time; one line failing and switching to another is normal.

### 4.8 The early introduction (pikachu-dl/ introduction, version 1.12 era)

The earlier introduction document describes the same app at **version 1.12 (versionCode 15)**, and is kept here for the differences: home had **six entries** (Search / Live / History / Tasks / Direct link / Updates); the player's top row was Back | Cast · Landscape · Fit · Parse · Download; downloads were a **foreground service, 2 concurrent, resume, automatic m3u8 segment merging, progress in the notification bar** (`core/DlService`, `core/Http`/`Hls`); the architecture had no `AdFilter`/`SourceHub`/`Douban`/`SpiderHost`/`Swallow` yet; engineering notes covered no-Gradle, browser-as-parser, pressing to API 13 with the two static checkers, JVM verification, and self-made updates. Its one-liner: "a desktop 'paste a link → parse and download' script turned into a **tap-to-play** phone player; pure Java + local web UI, no Gradle, no AndroidX, no third-party SDK, one command to package", minimum Android 3.2 (API 13), same disclaimer. Everything else in that document is superseded by §4.1–4.7 above.

## 5. Capability Audit Summary (AUDIT.md — summary, not full text)

`AUDIT.md` (111KB) is the running ledger "videodl repository capability comparison: what is not yet implemented", updated round by round up to round 121. The full text is mostly a version log; what follows is its conclusion/problem-list substance. Where it overlaps the code review above, the review's version governs.

### 5.1 Headline comparison

Baseline: `videodl` v0.9.1 (local clone `videodl-src/`), checked file by file. Counting basis: the **70 site clients** in the README feature table + the **37 aggregator parse clients** under `modules/common/` + engine-level capabilities.

| Layer | Repository has | Implemented | Not implemented |
|---|---|---|---|
| Site clients | 70 | 35 dedicated + 7 via generic sniffing = **42** (round 3.3 added 5) | **28** |
| Aggregator parsing (common) | 37 | Framework integrated, **6 measured usable locally** (kit9/longzhu/anyfetcher/xiaolvfang/qzxdptools/gvvip) | 31 need signatures/browser/or the site is dead |
| Engine-level capabilities (download/DRM/JS/proxy/config…) | 16 classes | **7 classes** (round 3.3 added DASH merging + TS-to-mp4) | **9 classes** |

Round 28 update: 9 new dedicated parsers (Zuiyou, Yinyuetai, Mango TV, Duxiaoshi, CCtalk, Xuexi Qiangguo, Kugou MV, NetEase Open Courses, Sina Video); the generic-sniffing upgrade lit up 7 more (China Daily, Huanqiu, People.cn, NetEase News, Xinhuanet, Oasis, Eyepetizer). The audit's chapter 1 list is the **pre-upgrade snapshot** (52/70 unimplemented: 31 Chinese platforms, 21 overseas); the remaining 36 follow the updated list in §5.4.

### 5.2 Aggregator parse clients: all 37 originally unimplemented

These are not "parsers for a site" but **third-party online parse services**: throw any link at their API and they return a direct link. The repository can run only this class via `-g/--apply-common-video-clients-only`, as fallback for Douyin / TikTok / Xiaohongshu / YouTube / Facebook / Twitter etc. The 37 (client → service domain): anyfetcher (anyfetcher.com), apicx (apicx.asia), bugpk (sv.bugpk.com), bv (bestvideow.com), gv (greenvideo.cc), gvvip (greenvideo.cc), iiilab (roar.iiilab.com), im1907 (im1907.top), jisuyun (jx.2s0.cn), jxm3u8 (jx.m3u8.tv), kedou (kedou.life), kit9 (apis.kit9.cn), kukutool (dy.kukutool.com), kuleu (api.kuleu.com), longzhu (hhlqilongzhu.cn), mizhi (api.98dou.cn), nologo (nologo.code24.top), odown (odown.cc), pv (parsevideo.com), qingqiu (api.hk0.cc), qingting (33tool.com), qzxdptools (tools.qzxdp.cn), ray (raydownloader.com), senjiexi (jiexi.789jiexi.icu), snapany (snapany.com), snapwc (snapwc.com), spapi (api.spapi.cn), veedmate (veedmate.com), vget (vget.xyz), videofk (videofk.com), vthreads (vthreads.top), wzjun (sd.wzjun.com), xcvts (api.xcvts.cn), xiaolvfang (xiaolvfang.com), xiazaitool (xiazaitool.com), xmflv (jx.xmflv.com), zanqianba (zanqianba.com). Common traits: **need JS / forged random IP headers / some AES-encrypted parameters** (`utils/aes.py`, `utils/ip.py`); 33 of 37 use `RandomIPGenerator` to forge `X-Forwarded-For`-style headers.

### 5.3 Engine-level capabilities: 11 classes originally unimplemented

| # | Capability | Repository implementation | Our approach | Impact |
|---|---|---|---|---|
| 1 | **Widevine DRM decryption** | `utils/cdm.py` + `modules/cdm/*.wvd` (3 device files) + pywidevine, used by playerpl / wittytv | None | Encrypted streams from those two sites are unobtainable |
| 2 | **Browser automation** | `utils/chromium.py` (DrissionPage), used by kuaishou / mgtv / xinpianchang / gvvip | Hidden WebView + JS injection + network-layer stream grabbing (half a set) | Sites needing taps/login/paging cannot be done |
| 3 | **JS / WASM execution engine** | Tencent's `vqq_ckey-*.js` + `ckey.wasm` (runs node); CCTV's `decrypt.js`; xmflv's `xiami_token.wasm`; YouTube's `jsinterp.py` + botguard | All bypassed: Tencent via platform=11 old API, CCTV taking hls_url directly, YouTube via InnerTube | No Plan B when bypassing fails |
| 4 | **ffmpeg ecosystem** | `_downloadwithffmpeg`, `MergeCCTVTsFilesFFmpegCommand`, `RemuxCopyFFmpegCommand`, N_m3u8DL-RE | ✅ **Done in round 3.3**: `core/Ts2Mp4.java` pure-Java remux (H.264/AAC), output mp4 by default; unconvertible stays.ts, labeled honestly. **Why not bundle ffmpeg**: package 701KB→60–120MB per ABI, minSdk 13 voided, GPL source obligations, command-line build chain would need the NDK; **N_m3u8DL-RE is.NET 8** — no dotnet in the Termux repo, no CLR on device, cannot enter or run | Resolved (HEVC/AC-3 still needs an external player) |
| 5 | **DASH separate audio/video download + merge** | `audio_download_url` / `audio_save_path` / `_downloadwithnaiveallinone`, used by bilibili and youtube | ✅ **Done in round 3.3**: `Extractor` hands DASH over as paired "video track + audio track" Media, `core/Mp4Mux.java` defragments + reorders sample tables → progressive mp4. **Case-by-case comparison against real ffmpeg 9.0.2** (`abuild/mux-test.sh`): 0 decode errors, video packet/frame counts identical, no moof in output | Resolved (Bilibili 1080P+/4K downloadable; playback still needs a single track — WebView cannot play separate tracks) |
| 6 | **Subtitles** | iqiyi / tencent / `utils/hls.py` have subtitle parameters (`spcaptiontype`, `subtitle_format`) | None | No subtitle downloading |
| 7 | **Free proxy pool** | `freeproxy` + `ProxiflyProxiedSession` + `auto_set_proxies`, per-client toggle | None | No retreat when region/risk-control blocks (the YouTube situation is unsolvable) |
| 8 | **Configurable invocation** | `-a` platform allowlist, `-c` per-client work_dir, `-r` arbitrary requests overrides (headers/proxies), `-t` per-client threads | All hardcoded | Users cannot change behavior |
| 9 | **Three separate cookie sets** | `default_search_cookies` / `default_parse_cookies` / `default_download_cookies` | Single cookie input | "Download with account A, parse with account B" impossible |
| 10 | **Retries and session keeping** | `max_retries=5`, `maintain_session`, per-client configurable | Only scattered 2–3 retries (e.g. Youku) | Lower success rate on weak networks |
| 11 | **CLI interactive terminal + MCP Server** | videodl's click CLI (no args → interactive terminal); `mcp/server_local.py` (FastMCP, 2 tools: parsefromurl / download) | Has `py/pikachu_dl.py` (Termux command-line shell), but no MCP | Cannot be called directly by AI agents |

Three more honest notes:
- **`search(keyword)` in the repository is an empty shell** — `BaseVideoClient.search()` directly `raise NotImplementedError`, and **none of the 70 clients overrides it**. So "cross-site keyword search" is not something we lack; the repository itself never built it. (Our app's "search" uses Apple CMS collection sources, a different ecosystem.)
- **`utils/smuggler.py` (BrightcoveSmuggler) is referenced by no client** — defined but unwired.
- **The daily-check report generator** (`scripts/daily_check_videodl.py`) is not ours — we **consume** its output (built-in snapshot + 6-channel online refresh + manual import), we do not generate it. No need to add.

### 5.4 Already implemented (for comparison) and remaining list

**18 site clients** (at audit start): Bilibili, Douyin, Kuaishou, Youku, iQIYI, Tencent, YouTube (restricted), AcFun, Haokan Video, Quanmin K Ge, Huya, Pear Video, Zhihu, Pipixia, CCTV, Weibo, Liujianfang, Weishi. **5 engine capabilities**: HLS/segment downloading (home-grown `Hls.java`), parallel Range resume downloading, local anti-hotlink proxy + self-built playlists, WebView sniffing (DOM + network layer), player (hls.js + adaptive landscape + auto-next + seamless source switching). **What we have that the repository does not**: Apple CMS collection-source aggregation (9 sources + search/categories/details), Douban ratings, videodl daily-report consumption, the phone APK itself and its signing/packaging chain.

Updated unimplemented list (round 28, 36 remaining). Chinese platforms (10, round 3.3 filled 5): C56 (API works but returns only a Sohu play-page address, needs one more hop; site half-dead), CCTV News (known approach: item_id → base64 → JSON; doable, medium effort), Leshi (tkey(ror32) and playJson verified locally with three dispatch tiers, but CDN `g3.letv.com` cuts connections locally and `bplay.g3proxy.letv.com` returns **421** → no final address, not listed), Meipai (custom sig, md5 pairwise-swapped; doable, low value), M1905 (site 403), Mingpao (local DNS unreachable, unverifiable), Rednote/Xiaohongshu (upstream daily report itself dead), Xigua (upstream dead), Xinpianchang (site 403 + upstream uses browser automation), Dongchedi (needs a_bogus signature; upstream dead). Overseas platforms (21) — local network unreachable, unverifiable even if written: ArteTV, ABC, BeaconTV, CCC, DailyMotion, FoxNews, Genius, IYF, KakaoTV, MYVIDEO.GE, NuVid, NewsPicks, Oriental Daily Malaysia, Player.pl, Reddit, Rutube, TBNUK, TED, Unity, WWE, Witty TV; Player.pl and Witty TV additionally need **Widevine DRM decryption** (another tier of effort). Why the "doable" ones were not done that round: CCTVNews / Leshi / Meipai / C56 are "doable but site half-dead or extremely low value"; the round's trade-off was to solidify **9 mainstream sites + 7 generic-sniffing sites** first (all device-verified playable) and leave medium-effort remainders for later, avoiding a pile of unverified additions at once.

Round 29 update: site clients added CCTV News (EMAS signature) / Meipai (custom sig) / C56 → 30 dedicated + 7 generic = **37/70**, 33 remaining; C56's API returns only a Sohu play page and the real address finally came via **aggregator fallback** (aggregator/vget, plays at 960px) — incidentally proving the fallback chain works. Aggregator parsing: all 37 registered into CommonParsers, 6 usable locally, the rest 403/405/needing signature keys/needing a browser/dead. Watch history: continue-watching horizontal cards + progress bar + finished checkmark + auto-resume positioning. Skip intro/outro: per-show or default; intro auto-skips, outro counts as finished (with auto-next, goes straight to the next episode).

### 5.5 Priority suggestions from the audit

| Priority | Item | Reason |
|---|---|---|
| P0 | **DASH audio/video merging** (#5) | Directly decides Bilibili 1080P+/4K and every DASH-only source |
| P0 | **ffmpeg-style remux/merge** (#4) | Turns output from.ts into.mp4; can also do DASH merging (steadier than a hand-written fMP4 muxer) |
| P1 | Fill in 4 algorithm-known sites (Zuiyou, NetEase Open Courses, Yinyuetai, Mango TV) | Algorithms ready, low cost |
| P1 | **Three cookie sets + configurability** (#8/#9) | Hard need for membership/multi-account scenarios |
| P2 | Widevine DRM (#1) | Only 2 sites need it, and it is a sensitive capability; touch last |
| P2 | Browser automation (#2) | WebView already covers half; diminishing returns |
| P3 | 22 overseas sites | Local network unreachable, unverifiable |
| P3 | 37 aggregator parsers | All third-party services, stability out of our control; if done, pick only the 3–5 steadiest |

(Both P0 items were subsequently completed in round 3.3, as recorded in §5.3.)

### 5.6 What the rest of AUDIT.md contains (round log, summarized)

Rounds 30–121 of the audit are a per-round changelog rather than new capability analysis; in brief: minimum system lowered to Android 3.2 (API 13) with dex framework references checked against the official API 13 platform package (405 usable / 0 unregistered overreach) and a legacy-CSS generator for old kernels; an Android 7.1 "tap play, nothing happens" root-caused to `inset:0`; 10 VIP parse lines integrated, then lines becoming "sources" (TXNQ + platform-page auto-parsing); collection APIs measured and 6 sources added; player redesign + in-app updates via Gitee; repeated UI/text trims and releases 1.2–1.10; live TV made truly watchable (multi-source merge + on-device probing + deep probing, 1.15), CCTV channels via the CCTV official site, aggregator live-source collection pages, gesture fixes, live line memory and invalid-line cleanup, TVBoxOS-inspired live/player options; download feature set deleted wholesale (1.24) and later restored (3.3, with 5 more sites and pure-Java mux comparison); ijkplayer integrated then removed (3.5); source management replacing decryption plus a fresh UI (3.6.0/176) and TVBox spider integration (3.6.2/178). The detailed per-round entries, including the still-open items noted at round 120 (three cookie sets, overseas sites unreachable from the local network), remain in the source `AUDIT.md`.
