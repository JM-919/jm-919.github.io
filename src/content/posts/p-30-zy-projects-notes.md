---
order: -20
title: "Project Notes Round-Up: Two Android Mod Deliveries, a ZY-Chat Deployment, the Native .so Registry, a Static Hot-List Page, and How This Blog Is Built"
desc: "Merged project notes: delivery overview for Fengyun Scanner 4.6.0302 and CAD Viewer 6.2.3 (core patches, key findings, shared build pipeline), the ZY-Chat Cloudflare/GitHub deployment configuration, the Android native .so location registry, the zero-backend 28-platform hot-list aggregator, and the full build/design record of this hand-written static blog."
date: 2026-12-31
category: "Tech Notes"
tags: ["Android", "Projects", "Cloudflare", "Static Site"]
words: 4196
readMins: 21
slug: "p-30-zy-projects-notes"
---

This post merges several smaller project notes into one place: the delivery overview for two Android mod projects, the deployment configuration record for ZY-Chat, the registry of where native `.so` files live, the notes for a static hot-list aggregator page, and the build and design record of this blog itself. Credentials, tokens, account identifiers, and the author's GitHub address are redacted throughout.

## 1. Delivery overview: two Android projects

Generated: 2026-11-30

### 1.1 Fengyun Scanner 4.6.0302

Directory: `03_Android_APK/fysmw/` in the knowledge base.

| File | Description |
|---|---|
| Fengyun Scanner 4.6.0302 full-unlock v2 APK | Finished product, with two analysis documents embedded |
| Fengyun Scanner work record (zip) | Complete work record (19 files) |
| Fengyun Scanner feature-limitation analysis | Four gates / local-vs-cloud classification |
| Fengyun Scanner online-verification bypass analysis | Measured conclusion: the server does not check membership |

Core patches:

| File | Method | Change |
|---|---|---|
| VipManager | isVipIntercept() | **The core gate**; returns false when the switch is on |
| VipManager | isVip() | Returns true when the switch is on |
| VipManager | isLogin() | Treated as logged in when the switch is on |
| MyApplication | onCreate() | Registers ModInit |

Key finding: `isVipIntercept()` first checks `configBean.isVip()` (delivered by the server), and the config endpoint `api/custom_data/get` measurably returns 404, so the value is permanently false — the VIP decision is hollowed out by a server-side switch, which is why patching `isVip()` alone had no effect.

The server does not check membership, only the signature:

    sign = MD5(content + timestamp + <redacted>)

The key is hard-coded in 23 places inside the APK (value redacted).

### 1.2 CAD Viewer 6.2.3

Directory: `03_Android_APK/cad/` in the knowledge base.

| File | Description |
|---|---|
| CAD Viewer 6.2.3 fixed APK | Finished product, with the analysis document embedded |
| CAD Viewer work record (zip) | Complete work record (28 files) |
| CAD_MOD analysis report | Complete reverse-engineering report |

Core patches (7 smali files):

| File | Method | Change |
|---|---|---|
| b0/b/c | a()Z | VIP check returns true |
| GApplication | onCreate() | Registers ModInit + modEnsureLogin |
| GApplication | modEnsureLogin() | New: supplies a minimal login state |
| GFuncDelegate | a(...) | Local dispatch via the fid mapping table |
| GSplashActivity | g() | Short-circuited to modGoMain() |
| GSplashActivity | h() | Removes the APK self-check dialog |
| GSplashActivity | modGoMain() | New: jumps straight to DefaultActivity |
| w/d | 5 places | All advertising short-circuited |
| account/a/i | a(b) / catch / error callback | Membership state judged locally |

Key findings:

1. **The two ID sets must be cross-mapped.** The toolbar `h.g` (281) is not the engine registration ID (7092). Dispatching `h.g` directly fails to find the tool class; the exception is swallowed by a catch, the current tool is closed, and the symptom is "tap it and you're back on the home screen". The mapping was derived by crossing `f.c` in `b0/a/*.smali` with the registry in `h.smali` — 12 groups in total.
2. **getCode is a pure local XOR:**

    ```
    libNativeScene.so:
      mov  w8, #17806
      movk w8, #25548, lsl #16   ; 0x63CC458E
      eor  w0, w2, w8
    ```

    XOR is an involution: fill the buffer with `getCode(target)`, and after the callback restores it, the value is the target.
3. **Splash-screen deadlock.** When not logged in / not a member, `g()` passes `GSplashActivity$d` out as an ad callback; once ads are removed that callback never fires and the splash screen hangs forever. The fix is `modGoMain()`, jumping straight to DefaultActivity.

### 1.3 The essential difference between the two projects

| | Fengyun Scanner | CAD Viewer |
|---|---|---|
| VIP decision | Client + server config | Client |
| Server-side auth | None (signature only) | None |
| Feature compute | Half in the cloud | All local |
| Unlock difficulty | Low (patch one gate) | Medium (build an ID mapping table) |
| Main trap | configBean hollowing out the decision | The two ID sets not being equivalent |

### 1.4 Shared build pipeline

    # 1. Assemble smali
    java -Xmx6g -cp apktool.jar:tools/bin SmaliAssemble smali_dir out.dex 21

    # 2. Merge the Mod classes
    d8 --min-api 21 --lib android.jar --output merged out.dex mod.dex

    # 3. Replace the dex (keep the original zip structure, strip META-INF signatures)
    python3 repack.py

    # 4. Align + sign
    zipalign -P 16 4 modded.apk aligned.apk
    apksigner sign --ks mod.keystore --out final.apk aligned.apk

Note: the assembly API level must equal `minSdkVersion`; set it higher and you get dex 038, which d8 refuses to merge.

## 2. ZY-Chat deployment configuration

### 2.1 Cloudflare (all done)

| Resource | Name | ID |
|---|---|---|
| D1 database | cfchat-db | redacted |
| KV namespace | cfchat-sessions | redacted |
| R2 bucket | Not enabled (the source allows degraded deployment, no FILES binding) | — |
| Account ID | — | redacted |
| Deployment token | scoped: Workers/D1/KV/R2 Write + Account Read | redacted |

The D1 schema has been imported: 32 tables plus seed data (`rbac_roles`, etc.), consistent with `worker/schema.sql`. The config file `ZY-Chat-wrangler.toml` has been generated with the real D1/KV IDs filled in (IDs redacted here).

### 2.2 GitHub (token permissions insufficient; manual step needed)

Target: the ZY-Chat project repository (master branch; repository address redacted).

The personal access token measurably has read-only permissions:

- `GET /actions/secrets` → 403 "Resource not accessible by personal access token"
- `PUT /contents`, `PUT /actions/variables` → 403
- Response header `x-accepted-github-permissions: secrets=read`

GitHub rule: a fine-grained PAT managing Actions Secrets needs Repository permissions → Administration: Read and write (or Secrets: Read and write).

Two steps are needed:

1. Edit the token at https://github.com/settings/personal-access-tokens and set Administration under Repository permissions to Read and write (or tick Secrets), then save.
2. After the token is updated, run one line locally (the script is already written):

    ```bash
    export GH_TOKEN=<redacted>
    python3 ~/tmp/setup_gh_secrets.py
    ```

The script sets these Secrets:

- `CLOUDFLARE_API_TOKEN=<redacted>`
- `CLOUDFLARE_ACCOUNT_ID=<redacted>`
- `ZYCHAT_ADMIN_USERNAME=admin`
- `ZYCHAT_ADMIN_PASSWORD=<redacted>`
- `ZYCHAT_ADMIN_DISPLAY_NAME=Administrator`

The script encrypts with libsodium `crypto_box_seal` (verified locally); plaintext keys are never written to any file.

Alternative: add them manually in the web UI — the project repository's Settings → Secrets and variables → Actions → New repository secret, one by one from the table above.

### 2.3 Deployment

Once the Secrets are in place, go to Actions → 00 Deploy Worker → Run workflow. The workflow automatically ensures the D1/KV/R2 resources, imports the schema, generates `wrangler.ci.toml`, and deploys the Worker. With R2 not enabled it degrades automatically (no file storage); everything else works normally.

## 3. Android native .so registry

The `05_Android_Native_SO` directory is kept per the classification rules, but it currently has **no standalone entries**. The reason: every `.so` analysed on this machine is stored **with the decompilation workspace of the APK it belongs to**; extracting copies would both duplicate files and strip context. So the directory only registers locations; it does not copy files.

Existing `.so` locations:

| .so | Project | Actual path |
|---|---|---|
| `libbaiduprotect.so` (arm64 / armeabi-v7a / x86 / x86_64, four sets) | Pibazi `an_Pibazi80.apk` (Baidu hardening 6.9.4) | `../03_Android_APK/<pibazi>/andriod/unpack/apkraw/lib/<abi>/libbaiduprotect.so` |
| `libbaiduprotect.so` (apktool unpack copy) | Same as above | `../03_Android_APK/<pibazi>/andriod/unpack/apktool_out/lib/<abi>/libbaiduprotect.so` |
| `libzygcore-arm64.so` etc. (OLLVM build output) | Zhouyi hardening shell | `../09_Tools-and-Scripts/<zhouyi-and-shell-tools>/tools/ollvm/out/` |
| `libovitalMap.so` (163 MB all-in-one engine) | Ovital Interactive Map 10.7.2 | **Sample missing**; report in `../03_Android_APK/<hongguo-and-ovital-workspace>/apks/OVIP_VERIFY_ALGO.md` |

IG5-side databases (not in this knowledge base, registered only): IG5 once built databases for the following `.so` files, stored under a local `reverse-databases/` directory:

- `libbaiduprotect.so.76e53510b2fc/`
- `jstr.so.cd595ac6e196/`, `jstr2.so.0d90f0c00809/` (self-test samples)

## 4. Today's Hot List: a real-time aggregator of trending charts

A **purely static, zero-backend, zero-build** hot-list aggregation page: 28 platforms / 5 categories / light and dark themes, auto-refreshing every 5 minutes. It is published under the blog site at the `/hotboard/` path (full address redacted).

### What's in it

- **28 platforms**: Weibo / Zhihu / Baidu / Toutiao / WeChat hot articles / SMZDM / Tieba · GitHub / Juejin / SSPAI / IT Home / 36Kr / CSDN / ZCOOL · Hacker News / dev.to / Product Hunt / App Store · Tencent News / Sina Finance / Yicai / Xueqiu · Bilibili / Douyin / Douban Movies / Hupu / WeRead / Dongqiudi
- **5 category tabs**: General hot search / Tech & development / Overseas view / News / Film, TV & entertainment — one click shows only that category
- **Search filter**: type a keyword and non-matching rows in every chart are hidden, with a "N matches" count
- **Light and dark themes**: follows the system or switches manually; the choice is kept in localStorage (an inline first-paint script pre-renders it, so no white flash)
- **Each card is independent**: refresh individually, retry individually on load failure (2 automatic retries); one broken card does not affect the others
- **Collapse / expand**: top 10 shown by default; "expand all (N total)" shows the whole chart
- **Live details**: clock, page uptime, load time; returning to a stale page triggers a catch-up refresh automatically

The motivation, in one line: finding out what's trending today used to mean opening apps one by one — a look at Weibo, a look at Zhihu, another at Bilibili. So one page lays all 28 platforms out on a single screen, refreshes every five minutes, and closes when done. It also runs by simply opening `index.html` in a browser — even double-clicking locally works; only a few CORS-bound sources fail to load that way, and everything works once it is on static hosting.

### Files

| File | Description |
|---|---|
| `index.html` | Page skeleton (including the anti-flash theme pre-render script) |
| `sources.js` | **The platform list**: add/remove platforms by editing only this file |
| `app.js` | Fetching, rendering, search, theme, auto-refresh |
| `hot.css` | Styles (two theme variable sets + cards/charts/responsive) |
| `.nojekyll` | For static hosting: tells the host not to process these files with Jekyll |

### Data sources

- Main source: the [codelife](https://api.codelife.cc) aggregation API (ships CORS, so the browser can call it directly)
- Official APIs: Hacker News (Algolia) and dev.to — both send CORS headers
- Every request is **browser-direct**; the project goes through no self-hosted server. If a source dies, only that card shows "load failed" plus a retry button

### Running locally

```bash
# Any static server works (don't just double-click index.html,
# or some browsers block fetch under file://)
python3 -m http.server 8899
# then open http://127.0.0.1:8899/
```

### Adding a platform

Add one line to `HOT_SOURCES` in `sources.js` (`cid` is the codelife chart ID; or write `api:'hn'` / `api:'devto'` to use an official API):

```js
{ id:'xxx', cat:'hot', name:'Some platform', char:'X', color:'#e8442e',
  sub:'One-line description', home:'https://...', cid:'chart ID' },
```

### Implementation choices

**No backend.** All data comes from the browser calling each platform's public API directly (mainly codelife's aggregation API, which ships CORS), which removes both the server and its cost; the price is exposure to each API's rate limits.

**Every card is independent.** A failed card retries twice automatically, then shows its own retry button; it never drags the whole page down. This is deliberate, because aggregation pages most easily die from "one source down, whole page white".

**No white flash on theme.** The localStorage choice is written as inline style in the `<head>` on first paint, rather than waiting for JS to switch, so dark-mode users never see a frame of white.

**Search and collapse are local.** No requests; pure DOM filtering, responding as you type.

Data comes from each platform's public API and is for personal browsing only; content and accuracy are subject to the original platforms. Personal-use project; data copyright belongs to each platform; for study and personal use only, not commercial use.

## 5. This blog: build and design record

A purely static, zero-dependency personal tech blog: hand-written native HTML / CSS / JavaScript, no framework, no third-party build chain. Styles, scripts, article data, and all illustrations are **inlined into the pages**; every HTML file is a self-contained single file that can be deployed directly to GitHub Pages or any static host. It is served from the blog's custom domain (address redacted here).

### Features

- **Full-screen ink-wash banner**: a hand-drawn SVG of a sea of clouds and immortal mountains (pale moon + three layers of distant mountains + cloud bands + cranes) + a typewriter subtitle + round buttons
- **Article cards**: procedurally generated ink-landscape covers + twin sword glints + gilt inner frame + ink category badge, with summary / date / word count / reading time / tags
- **Article header art**: a 19×19 wooden Go board mid-game (39 grid lines + 9 star points + 14–20 black and white stones), seeded by article number so every article's board position differs
- **Tag wall / category wall / archive timeline**: rendered to HTML at build time, fully visible with JS disabled or offline
- **Search dialog**: live full-site article search (title / summary / tags / category); Enter and click both navigate
- **Sidebar drawer + fixed desktop sidebar**: Home / Tags / Categories / Archive / About / Guestbook / Links / GitHub, with single-character seal-style markers
- **Day/night themes**: ink-night and rice-paper sets, remembered in localStorage, fully mirrored colour schemes
- **Atmosphere effects**: ink snow (canvas, ≤42 flakes) and an ink-trail cursor, always on, automatically disabled when the system requests reduced motion
- Reading progress bar, previous / next article, back to top
- Footer: live-ticking site uptime / page views / visitor count
- Comments: utterances (backed by GitHub Issues, keyed by `pathname`)
- Site-wide `noindex` + `robots.txt` blocking indexing

### Directory structure

```
index.html               Home (banner + category filter + card list)
archive.html             Archive timeline
tags.html                Tag wall
categories.html          Category wall
about.html               About
contact.html             Guestbook
friends.html             Friend links
sitemap.xml              Sitemap
robots.txt               Blocks all indexing
posts.json               Article data (build-time product; pages don't depend on it at runtime)
posts/*.html             Article pages (one self-contained file each)

assets/css/style.css     All styles (inlined into pages at build time)
assets/js/app.js         All scripts (inlined into pages at build time)

build_lib.js             Page template library (head / top bar / sidebar / banner / footer / dialog / article page)
build_posts.js           Markdown → article pages + posts.json
build_site.js            Generates home / archive / tags / categories / about / guestbook / links / sitemap
ink_cover.js             7 ink-landscape card covers (inline SVG, procedurally generated)
board_cover.js           Go-board article header art + the cssUri() escaping helper
deploy_github.js         Publishes via the GitHub Contents API (diffs against remote, incremental upload/delete)
devserver.js             Local preview server
.slugmap.json            Live path mapping: old article URLs never change (comments and counters stay valid)
.buildstamp              Per-build version stamp, written into every internal link's ?v=
```

### Local preview

```bash
node devserver.js 8152
# open http://127.0.0.1:8152/ in a browser
```

### Publishing a new article

```bash
# 1) Put the .md into the blog repository's posts/ directory
node build_posts.js "<blog>/posts" .
node build_site.js

# 2) Upload (the token is read only from the environment, never written to disk)
GH_TOKEN=<redacted> node deploy_github.js
```

The build is **pre-rendered**: `.nojekyll` disables Jekyll, so uploading a `.md` directly generates no page — home / archive / tags / categories / sitemap are all build-time products and must go through the two steps above.

#### The two ways a Markdown file can start

1. **Plain Markdown**: the first line's `# Title` becomes the article title; the date comes from the file's modification time.
2. **Jekyll front matter** (common in ready-made drafts; recommended):

```markdown
---
title: "Win11 + WSL2 + Ubuntu 24.04: DeepSeek Harness plug-in tinkering notes"
date: 2026-09-27 10:00:00 +0800
categories: [Dev Environment, Windows]
tags: [Win11, WSL2, Ubuntu24.04]
description: "The summary shown on the home-page card"
---

Body...
```

The builder extracts `title / date / categories / tags / description` as article metadata (title, date, first category only, at most 3 tags, summary); keys like `permalink` and `layout` are ignored, and Jekyll's `<!--more-->` summary marker is dropped outright — none of it is rendered into the body.

#### Why article URLs never change

`p-0N-xxx` is an article's permanent path, and comments and view counts are keyed by `pathname`. At build time the slug mapping is merged from **three sources** (`.slugmap.json` → `posts.json` → existing `posts/*.html` filenames; first come first served, never overwritten), written back to `.slugmap.json` when the build finishes, and stale article pages no longer in use are deleted.

That way a new article can no longer "grab a number" by directory order and squeeze an already-live article into a new number (this happened once: a new article took `p-09`, pushed the ZY Video article to `p-10`, and the old link died on the spot).

### Article images

Standard Markdown image syntax is enough; **local images are handled automatically by the build** — no hand-editing HTML, no separate upload:

- **Small images (≤ 400KB)**: inlined as data URIs; the article page stays a single self-contained file.
- **Large images (> 400KB)**: copied automatically to `assets/img/` and referenced as `../assets/img/...`; the build log states that the image was switched to an external link because it exceeds 400KB, page size is unaffected, and `deploy_github.js` uploads the image along with everything else.

```markdown
On its own line (recommended): becomes a gilt-framed illustration + caption
![Figure 1 · Protocol interaction sequence](shot-01.png)

With a width:
![Figure 2 · Control-flow comparison](diagram.svg =60%)

Inline small image:
The log is in ![](icon.png 120px) this paragraph.

Web image (referenced as-is, not inlined):
![Figure 3 · Official docs](https://example.com/doc.png)
```

- **Where images live**: the same directory as the Markdown file, or an `img/` / `images/` subdirectory under it; `assets/img/` also works. The build log prints how many images were found and inlined; a missing file keeps its relative path and raises a "image not found" warning.
- **Width syntax**: `=60%` or `320px` (after the address, inside the parentheses).
- **Captions**: the bracketed text is the caption; leave it empty for image only.
- **Size**: base64 inlining adds about 33%, so anything over 400KB goes external to keep a single page from ballooning to several MB.
- **Manual external hosting also works**: put the image directly in `assets/img/` and reference it by relative path; deploy uploads it too.

### Build pipeline

| Step | What it does |
|---|---|
| `build_posts.js` | Reads Markdown → converts to HTML with the hand-written converter → applies the `postPage` template → writes `posts/*.html` and `posts.json`; also writes `.buildstamp` |
| `build_site.js` | Reads `posts.json` → generates home cards, archive, tag wall, category wall, about, guestbook, links, sitemap |
| `deploy_github.js` | Compares each file's sha via the GitHub Contents API, uploads only changed files, deletes surplus remote files |
| `ink_cover.js` / `board_cover.js` | Generate the inline SVG data URIs for card covers and article header art |

### Design specification

**Four-colour system**: rice paper `#f5f2ea` · ink `#23201a` · cinnabar `#9d2933` · gilt `#b08d57` (teal `#4f7d78` for links).

| Part | Treatment |
|---|---|
| Top bar | Solid ink background + rice-paper white text + gilt bottom rule; site name bold, letter-spacing .18em |
| Banner | Framed-picture style: the landscape is its own picture with a 3px ink frame + 9px hard shadow |
| Cards | 3px ink frame + 10px gilt hard shadow; hover swaps in a cinnabar hard shadow |
| Buttons / pills | 2px square-cornered ink border; selected state is solid cinnabar with white text |
| Body blocks | 3px ink frame; h2 preceded by a 6px cinnabar vertical bar + 2px ink underline |
| Tables | 2px ink borders; header row ink background, white text |
| Sidebar | Solid ink block on top + single-character square plaques; active item gets a 5px cinnabar left bar |
| Footer | Solid ink background, pale text + double gilt top rule |
| Seal | Square corners + 3px hard shadow (stamped-seal texture), single character **Z** |
| Overall | Font size 16.5, line height 2.0, border radius uniformly **0** (square and steady) |

Fonts: KaiTi (STKaiti / KaiTi) for headings, Songti for body text; all interface icons are inline SVG with `stroke: currentColor`, **zero colour emoji** (✅/❌/⚠ in article bodies are normalised at build time to monochrome ✓/✗/!).

### Naming rules

| Where | What is used |
|---|---|
| Browser title / top-bar brand / sidebar and about-page titles | **ZY驿站** (ZY Station), with the Z seal in front in the top bar |
| Card author / article-page "Author ZY" / home footer copyright | **ZY** |
| Seal (small top-bar seal / large banner seal / favicon) | **Z** |
| Domain / GitHub / email | redacted |

### Engineering record

#### 1. Hand-written Markdown → HTML converter

Supports fenced and indented code blocks, tables, ordered/unordered lists, blockquotes, inline code and bold, with keyword / string / number / comment colouring for code blocks (`.k` `.s` `.n` `.c`) — no third-party dependency of any kind.

#### 2. Parentheses in SVG data URIs must be escaped

Cover and banner SVGs contain `url(#gradient)` internally, and `encodeURIComponent` **does not escape `( ) '`**. Put such a data URI into a CSS `url(...)` and **the first `)` truncates the address**; the image silently fails to load (symptom: blank article header art, cards showing only their background texture). Fix: route everything through `cssUri()` (`board_cover.js`), converting `( ) '` to `%28 %29 %27`; banner, favicon, card covers, and article header art all use it, and all 14 data URIs have been verified individually as valid and renderable.

#### 3. The dark-mode "fuse"

The ink-wash palette was first written for light mode only; in dark mode body text / blockquotes / code were nearly invisible. The fix appends a dark override layer at the end of the stylesheet, forcing high contrast on every content selector with `!important` (55 rules), with contrast ratios computed for 15 key colour pairs, all ≥ 5.0; dark mode also has its own complete mirror scheme with pale swords and light text on dark ground.

#### 4. Build version stamp: a fresh cache key on every deploy

GitHub Pages caches HTML with `max-age=600`, so right after a deploy visitors may still get the previous page. The approach: `build_posts.js` writes `.buildstamp` at the start, `build_lib.js` reads it and appends `?v=<stamp>` to **every internal link** (home, archive, tag wall, cards, previous/next, tag pills, including JS-rendered links). Comments and counters are keyed by `pathname` and unaffected by the query string.

#### 5. URL stability and body binding

`.slugmap.json` stores the actual live paths; at build time an existing article's number is reused first, so **old article URLs never change** and comments and view counts never lose their home. When articles are generated from Markdown, each body is **bound one-to-one to its article object** and written back together, rather than being re-paired by file index afterwards — when order and numbering disagree, index pairing cross-wires the bodies.

#### 6. Literal `<br>` in body text

If paragraph joining is written as `inline(para.join('<br>'))`, tags are inserted before escaping and every line break becomes visible `<br>` text. The correct form escapes each line first and then inserts real breaks (`para.map(inline).join('<br>')`); author-written `<br>` / `</br>` are also folded into blank lines uniformly.

#### 7. Card cover width

If a cover carries `aspect-ratio` inside the grid, it gets locked to a fixed pixel width and leaves blank space on the right. Changed to `width:100%;aspect-ratio:auto`; measured to fill the whole card.

#### 8. Search dialog

The dialog uses `.search-modal[hidden]{display:none!important}` plus an inline `display` as double insurance, preventing `display:grid` from overriding `[hidden]` and leaving the dialog permanently covering the page with unclickable links.

### Content conventions (writing · images · submission)

Articles on the site are presented throughout as **independently completed engineering documents**: facts, data, conclusions, and implementation only, with no conversational phrasing — no quoting other people's feedback, no restating where a requirement came from, no addressing the reader as "you". Article images are inlined automatically as described above, keeping pages single-file self-contained.

A complete publishing flow:

```bash
# 1) New Markdown goes into posts/ (images into the img/ beside it)
cd <blog repository>

# 2) Build (prints each article's word count / code blocks / tables /
#    image inlining, and warns about missing images)
node build_posts.js "<blog>/posts" . && node build_site.js

# 3) Deploy (remote shas compared automatically; only changed files upload)
GH_TOKEN=<redacted> node deploy_github.js
```

Pre-submission self-check:

| Check | Requirement |
|---|---|
| Conversational content | 0 instances (no second-person address, no feedback restated) |
| Images | Build log shows the image count with inlined count/size; no "image not found" warnings |
| Dead files | Build leftovers (`.cssbak`, etc.), temporary scripts, and surplus remote files cleaned up |
| Pages | Home cards / archive / tags / categories counts match posts.json; old article paths unchanged |

### Comments

Comments use **utterances**, stored as GitHub issues and keyed by article path (`pathname`); the theme follows the site's day/night switch.

- **Reading comments**: anyone can
- **Posting comments**: requires signing in with a GitHub account (spam prevention)
- Dependencies: Issues enabled on the repository (Discussions also works) and the utterances App installed on the repository

### Visit statistics

The footer integrates busuanzi statistics for site page views, visitor count, and per-article reads. When data cannot be fetched it shows `—`, never any fake local numbers.

### Deployment

```bash
GH_TOKEN=<redacted> node deploy_github.js
```

The script lists three result classes — upload / delete / skip. The token is read only from the environment or a local token file (`chmod 600`); it is never written into the repository or the logs.

### Statement

Articles on the site are personal technical research and records on public samples; the site sets `noindex` and `robots.txt` to block all indexing.
