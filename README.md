# Nothing

A purely static, zero-dependency personal tech blog: hand-written native HTML / CSS / JavaScript,
no framework and no third-party build chain. Styles, scripts, post data, and all illustrations are
**inlined into each page**, so every HTML file is a self-contained single file that can be deployed
directly to GitHub Pages or any static host.

Live site: <https://felixdsh2.eu.cc>

## Features

- **Full-screen ink-wash banner**: hand-drawn SVG sea of clouds and fairy mountains (pale moon +
  triple distant peaks + cloud bands + cranes) + typewriter subtitle + round buttons
- **Post cards**: procedurally generated ink-landscape covers + twin sword glints + gilt inner frame +
  ink category badge, with excerpt / date / character count / reading time / tags
- **Post header art**: a 19×19 wooden Go board mid-game (39 grid lines + 9 star points + 14–20
  black/white stones), seeded by post number so every post has a different position
- **Tag wall / category wall / archive timeline**: rendered to HTML at build time, fully visible
  with JS disabled or offline
- **Search modal**: live full-site search over posts (title / excerpt / tags / category);
  Enter and click both navigate
- **Sidebar drawer + fixed desktop sidebar**: Home / Tags / Categories / Archive / About /
  Guestbook / Friends / GitHub, with single-character seal-style markers
- **Day/night themes**: ink-night and rice-paper palettes, remembered in localStorage,
  fully mirrored color schemes
- **Ambient effects**: ink snow (canvas, ≤42 flakes) and ink-trail always on; automatically
  disabled when the system prefers reduced motion
- Reading progress bar, previous / next post, back to top
- Footer: live site uptime ticker / page views / visitor count
- Comments: utterances (backed by GitHub Issues, keyed by `pathname`)
- Site-wide `noindex` + `robots.txt` blocking indexing

## Layout

```
index.html               Home (banner + category filter + card list)
archive.html             Archive timeline
tags.html                Tag wall
categories.html          Category wall
about.html               About
contact.html             Guestbook
friends.html             Friends (link exchange)
sitemap.xml              Sitemap
robots.txt               Blocks all indexing
posts.json               Post data (build artifact; pages do not depend on it at runtime)
posts/*.html             Post pages (one self-contained file each)

assets/css/style.css     All styles (inlined into pages at build time)
assets/js/app.js         All scripts (inlined into pages at build time)

build_lib.js             Page template library (head / top bar / sidebar / banner / footer / modal / post page)
build_posts.js           Markdown → post pages + posts.json
build_site.js            Generates home / archive / tags / categories / about / guestbook / friends / sitemap
ink_cover.js             7 ink-landscape covers (inline SVG, procedurally generated)
board_cover.js           Go-board post header art + cssUri() escaping helper
deploy_github.js         Publishes via the GitHub Contents API (diffs against remote, incremental upload/delete)
devserver.js             Local preview server
.slugmap.json            Live path mapping: old post URLs never change (comments and counters stay valid)
.buildstamp              Per-build version stamp, written into every internal link as ?v=
```

## Local preview

```bash
node devserver.js 8152
# open http://127.0.0.1:8152/ in a browser
```

## Publishing a new post

```bash
# 1) Put the .md file in /storage/emulated/0/MD文件
node build_posts.js "/storage/emulated/0/MD文件" .
node build_site.js

# 2) Upload (the token is read only from the environment, never written to disk)
GH_TOKEN=xxxxx node deploy_github.js
```

The build is **pre-rendered**: `.nojekyll` disables Jekyll, so uploading a `.md` file directly
does not create a page — home / archive / tags / categories / sitemap are all build artifacts
and must go through the two steps above.

### Two ways a Markdown file can start

1. **Plain Markdown**: the first `# Title` line is the post title; the date comes from the
   file's modification time;
2. **Jekyll front matter** (common in existing drafts, recommended):

```markdown
---
title: "Win11 + WSL2 + Ubuntu 24.04: Tinkering with DeepSeek Harness Plugins"
date: 2026-09-27 10:00:00 +0800
categories: [Dev Environment, Windows]
tags: [Win11, WSL2, Ubuntu24.04]
description: "The excerpt shown on the home-page card"
---

Body……
```

The builder extracts `title / date / categories / tags / description` as post metadata (title,
date, first category, up to 3 tags, excerpt); keys like `permalink` and `layout` are ignored,
and Jekyll's `<!--more-->` excerpt marker is simply dropped — none of them are rendered into
the body.

### Why post URLs never change

`p-0N-xxx` is a post's permanent path; comments and view counts are keyed by `pathname`.
At build time the slug mapping is merged from **three sources** (`.slugmap.json` → `posts.json`
→ existing `posts/*.html` filenames; first one wins, never overwritten), then **written back to
`.slugmap.json`** after the build, and stale post pages that are no longer used are deleted.

This way a new post never "steals a number" by directory order and pushes an already-live post
to a new number (this happened once: a new post took `p-09`, pushed the PikachuTV post to
`p-10`, and the old link broke immediately).

## Images in posts

Standard Markdown image syntax works; **local images are handled automatically by the build** —
no manual HTML edits and no separate upload needed:

- **Small images (≤ 400KB)**: inlined as data URIs, keeping the post page a single
  self-contained file;
- **Large images (> 400KB)**: copied to `assets/img/` and referenced as `../assets/img/…`;
  the build log notes the switch to an external file (with the size in KB), page weight is
  unaffected, and `deploy_github.js` uploads the image along with everything else.

```markdown
On its own line (recommended): becomes a gilt-framed illustration + caption
![Figure 1 · Protocol interaction sequence](shot-01.png)

With a width:
![Figure 2 · Control-flow comparison](diagram.svg =60%)

Inline small image:
see the log ![](icon.png 120px) in this paragraph.

Remote image (referenced as-is, not inlined):
![Figure 3 · Official docs](https://example.com/doc.png)
```

- **Where images live**: next to the Markdown file, or in an `img/` or `images/` subfolder
  beside it; `assets/img/` also works. The build log prints how many images were found
  (inlined count and total KB); a missing file keeps its relative path and raises a
  "image not found" warning.
- **Width syntax**: `=60%` or `320px` (after the URL, inside the parentheses).
- **Captions**: the bracketed text is the caption; leave it empty for an image with no caption.
- **Size**: inlining adds roughly +33% (base64), so anything over 400KB always goes external
  to keep a single page from ballooning to several MB.
- **Manual external hosting also works**: drop the image into `assets/img/` and reference it
  with a relative path; deploy uploads it too.

## Build pipeline

| Step | What it does |
|---|---|
| `build_posts.js` | Reads Markdown → converts to HTML with the in-house converter → applies the `postPage` template → writes `posts/*.html` and `posts.json`; also writes `.buildstamp` |
| `build_site.js` | Reads `posts.json` → generates home cards, archive, tag wall, category wall, about, guestbook, friends, sitemap |
| `deploy_github.js` | Compares each file's sha via the GitHub Contents API; uploads only changed files; deletes extra remote files |
| `ink_cover.js` / `board_cover.js` | Generate the inline SVG data URIs for card covers and post header art |

## Design spec

**Four-color system**: rice paper `#f5f2ea` · ink `#23201a` · vermilion `#9d2933` · gilt
`#b08d57` (teal `#4f7d78` for links).

| Part | Treatment |
|---|---|
| Top bar | Solid ink background + rice-paper white text + gilt bottom rule; bold site name, .18em letter spacing |
| Banner | Picture-frame style: the landscape is its own picture with a 3px ink frame + 9px hard shadow |
| Cards | 3px ink frame + 10px gilt hard shadow; vermilion hard shadow on hover |
| Buttons / pills | 2px square ink border; selected state is solid vermilion with white text |
| Body blocks | 3px ink frame; h2 preceded by a 6px vermilion bar + 2px ink underline |
| Tables | 2px ink borders; ink header row with white text |
| Sidebar | Solid ink block on top + single-character plaques; active item gets a 5px vermilion left bar |
| Footer | Solid ink background, pale text, double gilt rule on top |
| Seal | Square corners + 3px hard shadow (stamped-seal feel), single character **A** |
| Overall | 16.5px type, 2.0 line height, border radius uniformly **0** (square and steady) |

Type: KaiTi (STKaiti / KaiTi) for headings, Songti for body text; all interface icons are
inline SVG with `stroke: currentColor` — **zero color emoji** (✅/❌/⚠ in post bodies are
normalized to monochrome ✓/✗/! at build time).

## Naming rules

| Where | What to use |
|---|---|
| Browser title / top-bar brand / sidebar and about-page heading | **Nothing** (seal A before the top-bar name) |
| Card author / "by Alex" on post pages / home footer copyright | **Alex** |
| Seal (top-bar mini seal / banner large seal / favicon) | **A** |
| Domain / GitHub / email | felixdsh2.eu.cc · JM-919 · xyxf13@gmail.com |

## Engineering notes

### 1. In-house Markdown → HTML converter

Supports fenced and indented code blocks, tables, ordered/unordered lists, blockquotes,
inline code and bold; code blocks get keyword / string / number / comment coloring by
language (`.k` `.s` `.n` `.c`). No third-party dependencies.

### 2. Parentheses inside SVG data URIs must be escaped

Cover and banner SVGs contain `url(#gradient)` internally, and `encodeURIComponent` does
**not** escape `( ) '`. Put such a data URI in a CSS `url(...)` and the **first `)` truncates
the address**; the image silently fails to load (blank post header art, cards left with only
the background texture). Fix: everything goes through `cssUri()` (`board_cover.js`), which
turns `( ) '` into `%28 %29 %27`; banner, favicon, card covers, and post header art all use
it, and all 14 data URIs were individually verified as valid and renderable.

### 3. Dark-mode "fuse"

The ink-wash palette was first written for light mode only; in dark mode body text, quotes,
and code were nearly invisible. The fix appends a dark override layer at the end of the
stylesheet, forcing high contrast on every content selector with `!important` (55 rules),
with contrast ratios computed for 15 key color pairings, all ≥5.0; dark mode also has a
complete mirrored scheme (pale swords, pale text on dark ground).

### 4. Build version stamp: a fresh cache key on every deploy

GitHub Pages serves HTML with `max-age=600`, so right after a deploy visitors may still get
the previous page. `build_posts.js` writes `.buildstamp` first, and `build_lib.js` reads it
and appends `?v=<stamp>` to **every internal link** (home, archive, tag wall, cards,
previous/next, tag pills, including JS-rendered links). Comments and counters are keyed by
`pathname`, so the query string does not affect them.

### 5. URL stability and body binding

`.slugmap.json` records the paths actually live; at build time existing post numbers are
reused first, so **old post URLs never change** and comments and view counts never lose
their anchor. Bodies are **bound one-to-one to their post objects** when generated from
Markdown and written back together — no secondary pairing by file index, which would
scramble posts whenever order and numbering disagree.

### 6. Literal `<br>` in body text

Joining paragraphs as `inline(para.join('<br>'))` inserts the tag first and escapes after,
turning every line break into visible `<br>` text. The correct order is escape each line
first, then insert real breaks (`para.map(inline).join('<br>')`); hand-written `<br>` /
`</br>` in the source is also folded into blank lines.

### 7. Card cover width

If a cover carries `aspect-ratio` inside the grid, it gets locked to a fixed pixel width
and leaves blank space on the right. Changed to `width:100%;aspect-ratio:auto`, verified to
fill the whole card.

### 8. Search modal

The modal uses `.search-modal[hidden]{display:none!important}` plus an inline `display`
as a double safeguard, so `display:grid` cannot override `[hidden]` and leave the modal
permanently covering the page with unclickable links.

## Content rules (writing · images · submission)

Posts on this site are presented as **standalone engineering documents**: facts, data,
conclusions, and implementation only, with no conversational phrasing — no quoting other
people's feedback, no restating where a request came from, no addressing the reader as
"you". Post images are inlined automatically as described above, keeping each page a
single self-contained file.

> **Standing rule**: any new Markdown document uploaded in the future follows the same
> approach — completed independently, all conversational content removed, edited and
> uploaded by the author, with dead files cleaned up.

One complete publishing flow:

```bash
# 1) Put the new .md in /storage/emulated/0/MD文件/ (images in the img/ folder beside it)
cd /storage/emulated/0/脚本/github-blog

# 2) Build (prints each post's character count / code blocks / tables / inlined images,
#    and warns about missing images)
node build_posts.js "/storage/emulated/0/MD文件" . && node build_site.js

# 3) Deploy (compares remote shas automatically; uploads only changed files)
GH_TOKEN=xxxxx node deploy_github.js
```

Pre-submission checks:

| Check | Requirement |
|---|---|
| Conversational content | 0 occurrences (no "you", no restated feedback) |
| Images | Build log shows the image count (inlined count, total KB); no "image not found" warnings |
| Dead files | Build leftovers (`.cssbak`, etc.), temp scripts, and extra remote files cleaned up |
| Pages | Home cards / archive / tags / categories counts match posts.json; old post paths unchanged |

## Comments

Comments use **utterances**, stored as GitHub issues and keyed by post path (`pathname`);
the theme follows the site's day/night mode.

- **Reading comments**: anyone can
- **Posting comments**: requires signing in with a GitHub account (spam prevention)
- Requirements: Issues enabled on the repository (Discussions also works) and the
  utterances app installed on the repository

## Analytics

The footer uses busuanzi for site page views, visitor count, and per-post reads. When data
cannot be fetched it shows `—`, never any locally fabricated number.

## Deployment

```bash
GH_TOKEN=<classic token, repo scope> node deploy_github.js
```

The script lists three categories of results — upload / delete / skip. The token is read
only from the environment or `.blogbuild/tok` (chmod 600); it is never written into the
repository or the logs.

## Disclaimer

All posts are personal technical research and notes on publicly available samples. The site
sets `noindex` and a `robots.txt` that blocks all indexing.
