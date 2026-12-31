---
order: -4
title: "ZY Music — A Standalone Kuwo Player Built with AIDE Pro"
desc: "A standalone Android music and audiobook player using Kuwo's search, encrypted playback-URL, lyric, album, chart, and audiobook APIs, with dual playback engines, downloads, and a full changelog through v5.302."
date: 2026-12-31
category: Tech Notes
tags: [Android, Kuwo, Music Player, AIDE, ijkplayer]
words: 2322
readMins: 12
slug: p-15-zy-music
---

# ZY Music — an AIDE Pro-buildable project (v2.0)

## Features

- Search: songs (title/artist), audiobooks (book title/author)
- Playlist: add a single track or a whole page with "Add all"; play from the list, long-press to remove, previous/next, automatic continuation
- Quality: Standard 128k / High 320k / Lossless FLAC / Smooth AAC
- Batch download: choose the quality once for search results or the playlist, then download track by track with progress shown
- Lyrics: fetched automatically during playback, line-by-line highlighting with auto-scroll centering, toggled with "Lyrics/Collapse"
- Player: system `MediaPlayer` first, automatically falling back to ijkplayer (arm64 + armv7) on failure
- Covers: asynchronous loading + LRU cache
- Download location: on Android 10+, written via MediaStore to `Music/ZYMusic/` (no permission needed, visible system-wide)

## Directory structure (Eclipse/Ant style, natively supported by AIDE)

    AndroidManifest.xml         label=@string/app_name (ZY音悦)
    project.properties          target=android-33
    src/com/kw/music/
        MainActivity.java       UI: search page / playlist page / lyric layer / playback bar
        KuwoApi.java            APIs: song search, encrypted URL resolution, audiobook search, chapters, lyrics
        KuwoCrypto.java         Kuwo mobi.s encryption (DES variant, key ylzsxkwm)
        Player.java             Dual engine (MediaPlayer -> ijkplayer fallback)
        ImageLoader.java        Asynchronous cover loading
    res/layout/main2.xml        Main UI
    res/layout/item_song.xml    List item
    libs/x/ijkplayer.jar        ijk Java layer
    libs/x/arm64|armv7/*.so     ijk native libraries

## APIs

| Feature | API |
|---|---|
| Song search | `http://search.kuwo.cn/r.s?all=<kw>&ft=music&itemset=web_2013&client=kt&pn=<page>&rn=20&rformat=json&encoding=utf8` |
| Playback URL | `http://mobi.kuwo.cn/mobi.s?f=kuwo&q=<base64(DES(query))>`, where `query=user=0&corp=kuwo&p2p=1&type=convert_url_with_sign&sig=0&format=<fmt>&br=<br>&rid=<rid>` |
| Audiobook search | `http://tingshu.kuwo.cn/tingshu/api/search/Search?rn=10&type=album&version=8.5.6.1&wd=<kw>&pn=<page>&kweexVersion=1.0.2` |
| Audiobook chapters | `https://search.kuwo.cn/r.s?stype=albuminfo&...&albumid=<id>&pn=0&rn=200` |
| Album search | `http://search.kuwo.cn/r.s?all=<kw>&ft=album&pn=<page>&rn=20&rformat=json&encoding=utf8&client=kt` (entries begin with `{'DC_TARGETID':`; after splitting, the leading quote must be restored) |
| Album tracks | `http://search.kuwo.cn/r.s?stype=albuminfo&albumid=<id>&pn=0&rn=200&rformat=json&encoding=utf8&vipver=MUSIC_8.0.4.0&client=kt` (parse `musiclist`; `musicrid` is the rid) |
| URL fallback | `http://antiserver.kuwo.cn/anti.s?type=convert_url&rid=<rid>&format=mp3&response=url` (fallback when the encrypted mobi channel fails; returns a plain-text direct link) |
| Lyrics | `https://www.kuwo.cn/openapi/v1/www/lyric/getlyric?musicId=<rid>&httpsStatus=1&plat=web_www&from=lrc` |

## Verified

- `KuwoCrypto` (Java) and the reference implementation (Python `kuwoutils`) produce byte-identical output for the same query
- Encrypted URL resolution tested live: "晴天" mp3 320; an audiobook mp3 256 / 1485s full chapter; a VIP-exclusive track aac 100 / 312s (the plaintext API only gives an 11s preview)
- The lyric API returns a line-by-line timeline (`lineLyric` + `time` in seconds)
- For FLAC, the server usually downgrades to aac, so the file extension is saved according to the actual returned `data.format`

## Build

```bash
bash build.sh                 # output ZY音悦_v5.301.apk (versionCode 65 / 5.301)
bash build.sh 自定义名.apk    # custom output filename
```

Pipeline: aapt2 compile/link → javac → typecheck/idcheck → d8 → pack zip (ijk native libraries) → zipalign → apksigner.
Toolchain: `$HOME/opt/android-sdk` (build-tools 35.0.0 / platforms/android-35) and `$HOME/opt/jdk`;
signing: `keys/kuwo.keystore` (alias `kuwo`).

---

# ZY Music — Review Reference (Protocol and Conclusions)

The project source is in the same directory: `src/`, `res/`, `libs/`, `AndroidManifest.xml`.
This document records only **protocol details and measured conclusions that cannot be read directly from the code**, for review purposes.

## 1. The original target APK (material, unmodified)

`../kwplayer_ar_kwmusic_m1.apk`

- Package `cn.kuwo.player`, version 12.2.2.4 (versionCode 12224), targetSdk 33, armeabi (32-bit)
- 15 dex files, 144 `.so` files, 225,536,015 bytes, original signature `CN=Kuwo`, md5 `8b0752ce130a2641bf9e517851ff9552`

Conclusion (already tested — do not repeat): after changing `PAY_MODE`/tier on the client side, the playback URL is still an 11.66-second placeholder; the real full audio goes through a signed anti-hotlink API that the client cannot obtain. **So modifying the APK is a dead end**, which is why the project switched to a standalone player.

## 2. Usable Kuwo APIs (all tested live)

### 1) Song search (no auth)

```
http://search.kuwo.cn/r.s?all=<kw>&ft=music&itemset=web_2013&client=kt&pn=<page>&rn=20&rformat=json&encoding=utf8
```

The response is in **single-quoted dictionary style** (not strict JSON), with fields `DC_TARGETID/NAME/ARTIST/ALBUM/DURATION/MINFO`.
Note: `web_albumpic_short` / `web_artistpic_short` tested **completely empty**; covers cannot be taken from here.

### 2) Playback URL (encryption required, the key part)

```
http://mobi.kuwo.cn/mobi.s?f=kuwo&q=<base64(DES(query))>
query = user=0&corp=kuwo&source=kwplayer_ar_6.4.1.1_B_jiakong_vh.apk&p2p=1
        &type=convert_url_with_sign&sig=0&format=mp3|aac&br=128kmp3&rid=<rid>
```

- `sig=0` is **not verified** by the server; anonymous access works
- Returns strict JSON: `{"code":200,"data":{"url","format","bitrate","duration","sig"}}`
- `duration<=30` means a preview (common for VIP-exclusive tracks)
- Encryption implementation: `src/com/kw/music/KuwoCrypto.java` (DES variant, key `ylzsxkwm`); reference source at `../repos/musicapi-main/kuwoutils.py`; the Java and Python versions are **byte-identical** for the same query

Measured quality:

| Request | Result |
|---|---|
| `format=mp3\|aac&br=128kmp3` | mp3 128 |
| `format=mp3\|aac&br=320kmp3` | mp3 320 |
| `format=mp3\|aac&br=192kmp3` | downgraded to mp3 128 |
| `format=flac&br=2000kflac` | real flac 2000 where licensed; otherwise downgraded to aac 48 |
| `format=aac&br=192kaac` | downgraded to aac 48 |

### 3) Lyrics (no auth)

```
https://www.kuwo.cn/openapi/v1/www/lyric/getlyric?musicId=<rid>&httpsStatus=1&plat=web_www&from=lrc
```

Returns a line-by-line timeline `data.lrclist[{lineLyric,time}]`, with `time` in seconds.

### 4) Audiobooks (no auth)

```
Search   http://tingshu.kuwo.cn/tingshu/api/search/Search?rn=10&type=album&version=8.5.6.1&wd=<kw>&pn=<page>&kweexVersion=1.0.2
Chapters https://search.kuwo.cn/r.s?stype=albuminfo&loginUid=0&loginSid=null&prod=kwplayer_ar_9.1.7.0
     &bkprod=kwbook_ar_9.1.7.0&corp=kuwo&show_copyright_off=1&mobi=1&sortby=3&iskwbook=1
     &albumid=<albumId>&pn=0&rn=200
```

Chapter fields: `musiclist[].{name,musicrid,duration}`, where `musicrid` is purely numeric.
Playback still goes through item 2 above (using that numeric rid).

### 5) Web signed APIs (playlists/charts)

Three things are required: the cookie `Hm_Iuvt_cdb524f42f23cer9b268564v7y735ewrq2324` (issued by a GET to `https://bd.kuwo.cn/`), `Secret` (algorithm in `get_Secret` in `../repos/musicapi-main/node/kuwo.js`; Java implementation in `KuwoWeb.calcSecret`), and `csrf` (same value as the cookie).

- Recommended playlists `/api/www/rcm/index/playlist?id=rcm&pn=1&rn=20`
- Playlist details `/api/www/playlist/playListInfo?pid=<id>&pn=1&rn=100`
- Chart songs `/api/www/bang/bang/musicList?bangId=<id>&pn=1&rn=100`

(The chart-list API returns 404; the bangIds were probed: Hot 16, Rising 93, New 17, Classic 26, Western 22, Japanese/Korean 23, Pioneer 104, Bestselling 116, New Voices Recommended 103.)

**Unsigned fallback** (charts):

```
http://kbangserver.kuwo.cn/ksong.s?from=pc&fmt=json&pn=<page-1>&rn=100&type=bang&data=content&id=<bangId>&isbang=1
```

Field names differ from the web version: it uses `id` instead of `rid`.

### 6) Covers

`music/musicInfo?mid=<rid>` → `albumpic` / `pic` / `albumid`.

- `albumcover` domain = real album cover
- `starheads` domain = artist avatar (for songs with `albumid=0`, Kuwo itself has no album)
- When `albumid>0`, use `album/albumInfo?albumId=` to get the real album cover

## 3. The pitfall in the signing algorithm (important)

`f(t,e)` in `kuwo.js` makes `parseInt` degrade into scientific notation on very long digit strings.
Java's direct `Long.parseLong` throws `NumberFormatException`.
It must be implemented with JS semantics as `jsParseInt` / `jsToString` (see `KuwoWeb`), and verified against node with a fixed `Math.random`:

```
token=<redacted>
JAVA=5414f8d2…fdd0165ec15
JS  =5414f8d2…fdd0165ec15   ← byte-identical
```

## 4. In-app conventions

- Download directories: music `Music/ZYMusic`, audiobooks `Audiobooks/ZYAudio` (routed by `Song.audioBook`)
- Playback memory: `prefs pos: p_<rid>` (milliseconds); audiobook memory: `prefs book: i_<albumId>` (episode index)
- Separate lists: `prefs queue_song` / `queue_book`; `plTab` remembers the current tab
- Crash dump: `/sdcard/Android/data/com.kw.music/files/crash.txt`
- Playback events: `/sdcard/Android/data/com.kw.music/files/play.log`

---

# Changelog

## v5.302 — 2026-11-08

All changes relative to the previous repository version (5.301):

- **Notification/lock-screen pause did nothing**: the media notification was attached to a MediaSession but lacked a `MediaSession.Callback`; `onPlay/onPause/onSkipToNext/onSkipToPrevious/onStop/onSeekTo` have been added and wired into playback control; media keys tested working both ways, PLAYING → PAUSED → PLAYING
- **Search fix**: first-page results were not written into the list after parsing, so it forever showed "Loaded 0 items"
- **Search optimization**: when the keyword exactly matches an artist, only that artist's own works are returned (including duets), with no covers mixed in; no match falls back to normal search
- **Album search**: an "Album" tab next to Songs, `ft=album` search (fixing the segmented parse dropping the first field); tapping an album opens its track list
- **Lyric stability**: local cache → Kuwo openapi → LRCLIB (best chosen by duration) → search to determine rid; placeholder shown when there are no lyrics
- **Overlapping-audio fix**: `Player.release` split into independently fault-tolerant stop/reset/release + a global single instance + stopping the old track as soon as a new one starts
- **URL fallback**: when mobi fails, automatically goes through antiserver
- **Slimming**: removed the LX music-source runtime (QuickJS/pump) and the custom book-source module; package size 5.11MB → 3.67MB

## v5.301 notification-control fix — 2026-11-08 (round three)

- **Notification/lock-screen pause did nothing**: the media notification was attached to a MediaSession, but `MediaSession.Callback` was never set, and on Android 13+ the notification card and lock-screen buttons go through the session callback, so taps had no effect. The `onPlay/onPause/onSkipToNext/onSkipToPrevious/onStop/onSeekTo` callbacks have been added and wired into the main UI's playback control; media keys tested working both ways, PLAYING → PAUSED → PLAYING.

## v5.301 remake — 2026-11-08 (round two)

- **Search fix**: first-page results were not written into the list after parsing, leaving it forever at "Loaded 0 items"; fixed
- **Search optimization**: when the keyword exactly matches an artist (Chinese/English name fully identical), only that artist's own works are returned (including duets), no longer mixing in covers/other people's versions; words that match no artist fall back to normal search
- **Album search**: new "Album" tab next to Songs; `ft=album` search (fixing the parse bug where segmentation dropped the first field); tapping an album opens its track list (the `musiclist` from `stype=albuminfo`, with all tracks)
- **Lyric stability**: local cache (`files/lyrics/<rid>.lrc`) → Kuwo openapi → LRCLIB (`syncedLyrics`, best chosen by duration) → Kuwo search to determine rid; shows "No lyrics yet" when none can be obtained
- **Overlapping playback fix**: `Player.release()` split into independently fault-tolerant stop/reset/release; added a global single-instance constraint; starting URL resolution for a new song/chapter immediately releases the old player, so switching songs/books no longer sounds simultaneously
- **URL fallback**: when the encrypted mobi channel fails, automatically goes through antiserver, which returns a plain-text direct link
- **Slimming**: removed the LX custom music-source runtime (QuickJS + `libqjspump`) and the custom book-source module, cleaning out the native libraries/resources; package size 5.11MB → 3.67MB

## v5.301 — 2026-11-08

All updates since v5.3:

### Local music

- New "Local" mode: scans the system media library; tap to play directly
- When playing local songs, embedded tags are read automatically: cover (`MediaMetadataRetriever`, covering MP3/M4A/FLAC), embedded lyrics (ID3 USLT / FLAC LYRICS / MP4 ©lyr, parsed as LRC and shown scrolling)
- Missing title/artist/album are filled from embedded tags; with no embedded lyrics, falls back to an online lyric search by "artist title"

### Sleep timer

- "Timer" on the playback page: 15 / 30 / 60 / 90 minutes or a custom 1–720 minutes, with a live countdown that pauses at zero

### Audiobook sources

- Book-source management: add (`{kw}`/`{page}`/`{albumId}` templates), switch, delete, restore built-in, two-level dialogs
- "Check for built-in source updates" re-fetches endpoints from the repository's `booksrc.json`, so a dead built-in source can be repaired remotely
- "Test current source" actually runs one search and reports three kinds of failure (empty response / format mismatch / parsed as 0 items)

### Music sources (LX custom-source runtime)

- Introduced the QuickJS engine + a self-compiled thin shell `libqjspump.so` (`JS_ExecutePendingJob` resolved from the engine library, so async/await lands reliably)
- Implemented the `lx` bridge per the lx-music-mobile contract (`EVENT_NAMES`/`on`/`send`/`request`/`utils`)
- 16 built-in LX music sources (assets/lx), with support for importing new sources, switching, deleting, restoring built-ins, and checking all for updates (GitHub via an accelerator prefix chain)
- **Wired into playback URL resolution**: the current source takes priority, and on success the subtitle shows "· Music source"; any failure automatically falls back to built-in Kuwo without affecting playback
- Full-chain observability: source loading, success/failure of every URL resolution, cover source, and lyric line count are all written to `lx.log`; the card shows the last resolution result

### Other

- URL resolution/download progress is now shown in a global status bar (visible on any page)
- Multiple out-of-bounds guards: book sources/music sources/playback queue/chapter list access all get empty-list and bounds checks

---

The following is the historical version record:

## v5.3 — 2026-11-06

- The fourth top tab changed from "Mine" back to "Downloads"
- Download progress visible: `stream` gained a byte-level callback, refreshing the percentage in real time from `Content-Length`
- New top global status bar; download/batch-download progress is visible on any page (auto-collapses after 6 seconds)

## v5.2 — 2026-11-06

- Removed the "Play" button from the Favorites page, keeping "Add all" and "Download all"

## v5.1 — 2026-11-06

- Removed the duplicate floating-window toggle on the "Mine" page, keeping only the one at the top of the playback page
- The floating-window button shows its state: Floating window / Floating window On / Floating window No permission

## v5.0 — 2026-11-06

- Fixed the white screen on startup: `ClassCastException` from casting `ImageButton` to `Button`
- Also fixed two more type mismatches of the same kind, `btnNext` and `sb`
- Added pre-build static checks `typecheck.py` (control-type consistency) and `idcheck.py` (id references/zombie controls)

## v4.9 — 2026-11-06

- Bottom playback bar slimmed down: only cover, song title, play, next, and a 3dp read-only progress bar; tapping the whole bar opens the playback page
- Play/next changed to 48dp vector icon buttons, meeting tappable-size requirements
- Previous, lyrics, list, and other operations all moved into the playback page
- Deleted the standalone lyric page that duplicated the playback page (lyrics are now shown only on the playback page)
- Floating-window toggle moved to the top of the playback page (the detail-page toggle was also removed)

## v4.8 — 2026-11-06

- Fixed the floating bar being undraggable: child icons were stealing touch events; changed to the parent container intercepting with `onInterceptTouchEvent`
- Snapping changed to a 180ms animated transition: left quarter snaps left, right quarter snaps right, middle stays in place

## v4.7 — 2026-11-06

- Play/pause/previous/next/close all changed to vector icons, no longer depending on system font symbols
- No longer changes child View visibility while dragging, eliminating drag stutter

## v4.6 — 2026-11-06

- Floating bar half-hides at the edge (only 26dp showing); tap to slide out
- Dynamic-island style: collapsed by default, tap to expand, auto-retracts after 6 seconds
- Added media notification (`MediaSession` + `MediaStyle`): playback can be controlled from the lock screen and notification shade

## v4.5 — 2026-11-06

- Fixed the bottom playback bar still showing when the playback page was open, giving two sets of controls
- Added a background floating bar (`SYSTEM_ALERT_WINDOW`)

## v4.4 — 2026-11-06

- Added auto-update: reads this repository's `update.json`, downloads in-app, and installs via `PackageInstaller`
- Added a Downloads page: download records (format/bitrate/size/time) and direct directory access
- Music and audiobook download directories separated: `Music/ZYMusic`, `Audiobooks/ZYAudio`
- Fixed a concurrent-modification crash when backfilling chart data (`ConcurrentModificationException`)
- Chart API gained an unsigned fallback channel
