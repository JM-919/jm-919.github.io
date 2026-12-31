---
order: 3
title: "PikachuTV — A Mobile Video Aggregator Player (Modified from videodl)"
desc: "Follows the standard approach of Chinese video apps: the Apple CMS (maccms) collection API at api.php/provide/vod. collect/Vod.java currently ships 9 tested sources (add or remove as needed):"
date: 2026-09-24
category: "Tech Notes"
tags: ["Android"]
words: 14575
readMins: 73
slug: "p-09-ZY影视"
---
<blockquote>Starting point: <a href="<a href="https://github.com/CharlesPikachu/videodl"" target="_blank" rel="noopener">https://github.com/CharlesPikachu/videodl"</a> target="_blank" rel="noopener">CharlesPikachu/videodl</a>(PyPI videofetch,PolyForm-Noncommercial-1.0.0)<br>Note: the early version only did “paste a link → parse and download”, which was too narrow; it is now <strong>a Douban-style video aggregator with tap-to-play</strong>, with downloading kept as a side capability.</blockquote>
<figure class="post-figure"><img src="../assets/img/ZY影视_edit_203977610032969.jpg" alt="Figure 1 · Home screen in use (dark theme): five entries at the top + multiple collection sources to switch between + a waterfall of latest-update posters" loading="lazy" decoding="async"><figcaption>Figure 1 · Home screen in use (dark theme): five entries at the top + multiple collection sources to switch between + a waterfall of latest-update posters</figcaption></figure>
<h2>1. What It Looks Like Now</h2>
<div class="table-wrap"><table><thead><tr><th>Page</th><th>Content</th></tr></thead><tbody><tr><td>Home</td><td>9 collection sources in a horizontal swipe switcher + a waterfall of latest-update cards (cover / rating badge / update note) + categories (Movies / Series / Variety / Anime) + load more at the bottom</td></tr><tr><td>Search</td><td>Searches 9 sources concurrently in one go; results are labeled by source in a cover grid</td></tr><tr><td>Details</td><td>Cover + rating / genre / year / region / director / cast + synopsis + episode grid</td></tr><tr><td>Player</td><td>Full-screen playback with custom-drawn controls: play/pause, draggable progress bar, time, <strong>playback speed 0.75–2x</strong>, <strong>episode sidebar</strong>, previous/next episode, auto-play next, <strong>one tap to add the current episode to downloads</strong></td></tr></tbody></table></div>
<h2>2. Where the Data Comes From</h2>
<p>It follows the standard approach of Chinese video apps: <strong>the Apple CMS (maccms) standard collection API</strong> api.php/provide/vod.<br>The current collect/Vod.java has 9 sources built in that are <strong>verified working in real tests</strong> (easy to add or remove):</p>
<figure class="code"><figcaption>text</figcaption><pre><code>Quantum cj.lziapi.com   Feifan cj.ffzyapi.com   Jisu jszyapi.com
Modu caiji.moduapi.cc   <span class="n">360</span> 360zy.com            Wujin api.wujinapi.me
Suoni suoniapi.com      Guangsu api.guangsuapi.com  Tianya tyyszy.com</code></pre></figure>
<ul><li>Home: ac=detail&amp;pg=N (optionally with t=category-id)</li><li>Search: ac=detail&amp;wd=keyword (URL-encoded; 9 threads search all sources concurrently)</li><li>Details: ac=detail&amp;ids=vod_id → parse vod_play_url (Ep01$url#Ep02$url; multiple sources are separated by $$$ and the first group is used)</li></ul>
<p>All network requests happen on the <strong>Java side</strong> (HttpURLConnection), bypassing WebView cross-origin limits; JS only renders.</p>
<h2>3. How Playback Works</h2>
<p>WebView + <strong>hls.js</strong> (assets/hls.min.js is bundled, 415KB, works offline):</p>
<figure class="code lang-js"><figcaption>js</figcaption><pre><code><span class="k">if</span> (Hls.isSupported()) { hls = <span class="k">new</span> Hls(); hls.loadSource(url); hls.attachMedia(video); }
<span class="k">else</span> { video.src = url; }   <span class="c">// System-native HLS fallback</span></code></pre></figure>
<p>Why not ExoPlayer/Media3: this project is packaged by hand with aapt2+javac+d8 (no Gradle dependency management), so <br>pulling in media3 would drag along a pile of androidx AARs, whereas hls.js is a single file that goes straight into assets.</p>
<h2>4. Building / Modifying It Yourself</h2>
<figure class="code lang-bash"><figcaption>bash</figcaption><pre><code>bash abuild/build.sh        <span class="c"># → pikachu-dl/android/build/pikachudl.apk (~176KB, v1+v2+v3 signed)</span></code></pre></figure>
<ul><li>Add/swap collection sources: edit the SITES array in src/com/pikachu/dl/collect/Vod.java</li><li>Change the UI: edit assets/index.html (single-file SPA: home/search/details/player)</li><li>Bridge APIs: VOD (sites/home/search/detail) and PK (downloads/tasks/clipboard/diagnostics) in WebActivity</li><li>AIDE Pro can open pikachu-dl/android/ directly (no aapt resource dependencies; only system resources are referenced)</li></ul>
<h2>5. Real-Device Verification (PTP-AN70 / Android 16, API 37)</h2>
<p>All run on a real device via adb:</p>
<div class="table-wrap"><table><thead><tr><th>Item</th><th>Result</th></tr></thead><tbody><tr><td>Install/launch</td><td>adb install -r Success;am start -W Status: ok(COLD 217ms)</td></tr><tr><td>Crashes</td><td>No AndroidRuntime/FATAL in logcat</td></tr><tr><td>Home</td><td>Fetched 20 titles and rendered 20 cards (subtitle “20 titles · lz”)</td></tr><tr><td>Aggregated search</td><td>Searching “Xian Ni” found <strong>41 results</strong> (Quantum/Feifan/Jisu/Modu/360/Guangsu merged across sources)</td></tr><tr><td>Details</td><td>Title/episodes/play URL all correct (Golden Spider City: HD, 1 episode)</td></tr><tr><td><strong>Playback</strong></td><td>Quantum source, Golden Spider City m3u8: currentTime advanced steadily 1.2→17.2s, duration 3993s, videoWidth 1080, buffer 18→107s, Hls instance alive</td></tr><tr><td>Download (side feature)</td><td>Direct link finished at 788493B; HLS segments merged to 17907B, matching the Python result on the Termux side</td></tr><tr><td>Sniffing (side feature)</td><td>Hidden WebView successfully captured mov_bbb.mp4/.ogg</td></tr></tbody></table></div>
<h3>Pitfalls Hit and Fixed</h3>
<ol><li><strong>First version crashed on launch</strong>: the manifest declared .ui.MainActivity but the class did not exist → added it, plus CrashLog (crashes are written to disk and the stack trace pops up on next launch) and a launch fallback page.</li><li><strong>Sniffer could not capture streams</strong>: the sniffing WebView was missing addJavascriptInterface → added SniffBridge; the injected script now absolutizes relative URLs.</li><li><strong>Detail page layout exploded</strong> (cover filled the screen, text ran vertically): with .dhead as flex, .info computed to width 0 → switched to display:grid;grid-template-columns:110px 1fr (verified at runtime via CDP: 110/307 correct).</li><li><strong>Search too slow</strong>: thread pool 4 → SITES.length, everything concurrent at once.</li></ol>
<p>Reproduction/verification commands (any authorized adb):</p>
<figure class="code lang-bash"><figcaption>bash</figcaption><pre><code><span class="k">adb</span> install -r pikachudl.apk
<span class="k">adb</span> shell am start -n com.pikachu.dl/.ui.MainActivity
PID=$(<span class="k">adb</span> shell pidof com.pikachu.dl | tr -d <span class="s">'\r'</span>)
<span class="k">adb</span> forward tcp:<span class="n">9222</span> localabstract:webview_devtools_remote_$PID
<span class="c"># The page has WebView debugging on; drive/assert directly via the DevTools protocol:</span>
<span class="c">#   Runtime.evaluate -&gt; VOD.search('Xian Ni') / PK.tasks() / video.currentTime</span></code></pre></figure>
<h2>6. Known Limitations</h2>
<ul><li>Collection sites shut down / change domains; when a source dies, swap in a new site in Vod.SITES.</li><li>Some sources put anti-hotlink checks on segments (validating Referer/UA); if a source will not play, add a local forwarding proxy on the Java side.</li><li>Overseas test streams (like test-streams.mux.dev) are unreachable on Chinese networks; that is a network problem, not a player problem.</li><li>Playback goes through WebView MSE; H.265/4K software decoding may not be supported on some models.</li></ul>
<h2>7. Disclaimer</h2>
<p>For personal learning and technical research only. It stores and distributes no video content (all sources come from third-party public collection APIs).<br>Please comply with local laws and each site's terms; upstream videodl is PolyForm-Noncommercial-1.0.0, and this project is likewise <strong>for non-commercial use only</strong>.</p>
<h2>8. Interaction Bug Fixes (Round 2 · 4 Items)</h2>
<p>All 4 items below were reproduced and confirmed; every one was a code defect:</p>
<div class="table-wrap"><table><thead><tr><th>Symptom</th><th>Root cause</th><th>Fix</th></tr></thead><tbody><tr><td>No back navigation / gestures</td><td>On back press, Java called the JS <code>back()</code>, but that function <strong>had never been written</strong> (in the new UI it is called <code>goHome</code>)</td><td>Added <code>back()</code>: player open → close player, episode sidebar open → collapse it, details → back to the source page, search/tasks → back home, home → <code>PK.exit()</code> exit the app</td></tr><tr><td>Episode picker did nothing</td><td>The player sidebar <code>#plistBox</code> <strong>had never been populated</strong> (only the detail page's <code>#epsBox</code> had episodes)</td><td>Added <code>fillPlaylist()</code>, which populates it from the current source during playback, highlights the current episode, and auto-scrolls to it</td></tr><tr><td>No playback controls</td><td><code>#pcenter</code> was <code>pointer-events:none</code> (the big center play button was not clickable); and there were no gestures at all</td><td>Added: <strong>swipe left/right = scrub</strong>, <strong>swipe up/down on the left half = brightness</strong>, <strong>swipe up/down on the right half = volume</strong>, <strong>double-tap = play/pause</strong>, single tap = show/hide controls; the big center button is clickable. Brightness and volume go through the newly added <code>PK.brightness/volume/volumeLevel</code> native bridge</td></tr><tr><td>Download errors</td><td>Collection sites stuff some resources in as <strong>share-page short links</strong>(<code>v.lz15uu.com/share/xxx</code> (request returns 404) instead of direct links; my direct-link check blocked them and then did nothing</td><td>Added an <strong>automatic source-switching engine</strong> <code>Vod.detailSmart()</code>: if the current source has no direct link, it asks the other sources concurrently by title and returns multiple playable candidates; <strong>source-switch tabs</strong> appear at the top of the UI for manual switching</td></tr></tbody></table></div>
<p>Fixed along the way:</p>
<ul><li><strong>No autoplay</strong>: WebView blocks gesture-less playback by default → added <code>setMediaPlaybackRequiresUserGesture(false)</code> (a must for a video app).</li><li><strong>Wrong default source</strong>: it used “the first source that responded”, which might have only 1 episode → changed to <strong>default to the source with the most episodes</strong>.</li><li><strong>Details too slow</strong> (11.6s): it used to switch sources serially only after the current one failed → changed to “ask the current source synchronously first + on failure ask the 4 most reliable sources concurrently + whoever answers first wins + 2.5s grace period after the first result to wrap up + fall back to showing the original source if all fail”. Measured <strong>3.6 seconds</strong>.</li><li><strong>Stale hint text</strong>: success did not clear <code>hsub</code>, so the previous “something went wrong” stayed up forever → fixed.</li></ul>
<h3>Real-Device Re-verification This Round (driven directly via CDP + assertions, not screenshot guesswork)</h3>
<div class="table-wrap"><table><thead><tr><th>Item</th><th>Result</th></tr></thead><tbody><tr><td>Back key</td><td><code>typeof back === function</code>;<code>adb shell input keyevent 4</code> after <code>v-detail</code> went from shown to <code>none</code> (really navigated back)</td></tr><tr><td>Episode sidebar</td><td><code>#plistBox</code> buttons: <strong>18</strong> (always 0 before the fix); opening the sidebar shows <code>class=on</code></td></tr><tr><td>source switching</td><td>Details returned <code>["Modu(18)","360(18)"]</code>, defaulting to the 18-episode source, with tappable tabs at the top to switch</td></tr><tr><td>Playback</td><td><code>currentTime 0.1→4.8→…</code>, <code>paused:false</code>, <code>duration 873</code>, <code>videoWidth 1920</code> (autoplay now allowed)</td></tr><tr><td>Switching episodes</td><td><code>playEp(1)</code> changed the title to “· Ep02”, and the new <code>duration 824</code> played normally</td></tr><tr><td>Download</td><td><code>XianNi_Ep01.ts</code> <strong>status=2 done</strong>, 27173 bytes, source labeled “Modu” (the direct link after source switching)</td></tr><tr><td>Detail speed</td><td><strong>3.6s</strong> returned (11.6s before the optimization)</td></tr><tr><td>Center button</td><td><code>#pbig</code>'s <code>pointer-events: auto</code></td></tr></tbody></table></div>
<h2>9. Round 3 Fixes: Task List / Quality / UI Polish</h2>
<h3>The Other 3 Items</h3>
<div class="table-wrap"><table><thead><tr><th>Symptom</th><th>Root cause</th><th>Fix</th></tr></thead><tbody><tr><td><strong>Tapped download, but no video info in tasks</strong></td><td>When I moved the JS from index.html to app.js, <strong>the whole onTasks function and the task-polling setInterval got lost in the move</strong>. showTasks() calling onTasks threw a ReferenceError directly (swallowed by try/catch) → the tasks page was forever blank and never auto-refreshed. Also, downloadCur() only popped a toast and <strong>did not jump to the tasks page</strong></td><td>Restored onTasks (greatly enhanced) + polling; tapping download now auto-switches to the tasks page</td></tr><tr><td><strong>No quality selection</strong></td><td>The player really had no such UI</td><td>Added a “Quality” button + sidebar. Also, to be clear about one thing: every collection-source m3u8 I tested was <strong>single-bitrate</strong> (hls.levels length &lt;= 1), so bitrate switching means nothing for them. The panel is therefore two-layered: ① when the current source has multiple bitrates, list them (Auto/1080P/720P…) ② <strong>line switching</strong> (list the other sources and switch with one tap to keep playing the same episode) — that is the quality/line experience Chinese video apps actually use</td></tr><tr><td><strong>UI could be better</strong></td><td>Going through it item by item, yes it could</td><td>See below</td></tr></tbody></table></div>
<h3>UI Issues Polished Along the Way</h3>
<ul><li><strong>Task cards</strong>: previously a single line of text; now there is a progress bar, status badge, percentage, file size, <strong>live speed</strong>, on-disk path, and pause/delete/path buttons</li><li><strong>Task badge</strong>: the “Tasks” button at the top shows how many downloads are running</li><li><strong>Failed/cancelled tasks can retry</strong>: added the PK.resume(id) bridge + a “Retry” button (before, a failure could only be deleted and re-downloaded)</li><li><strong>Home search box</strong>: no need to tap “Search” in the top-right first; search right from the home page</li><li><strong>Episode folding</strong>: more than 30 episodes start folded, with “Expand all N episodes” at the bottom (tested with a 159-episode title)</li><li><strong>Press feedback</strong>: cards and buttons scale/fade on :active, so taps feel responsive</li><li><strong>Background service-start failures no longer silent</strong>: Android 12+ forbids starting a foreground service from the background, and the old code only logged after catch; now it explicitly prompts “Keep the app in the foreground, then tap download”</li></ul>
<h3>Real-Device Verification This Round</h3>
<div class="table-wrap"><table><thead><tr><th>Item</th><th>Result</th></tr></thead><tbody><tr><td>Task list</td><td>Before the fix #tasks was always empty; now cards are complete: foreground-test.mp4 / Done 770.0KB / 100% / path / Delete · Path</td></tr><tr><td>Live progress</td><td>3s after creating the task: “Downloading 31% 350.6KB/s”; at 6s: “Done 770.0KB”; still there at 12s (polling really is refreshing)</td></tr><tr><td>Jump after download</td><td>After downloadCur(), v-task shows automatically</td></tr><tr><td>Quality panel</td><td>Opening it shows “Current source is single-bitrate” + “Line switching” (listing each source and its episode count)</td></tr><tr><td>Episode folding</td><td>At 159 episodes, class=eps fold and “Expand all 159 episodes” appears</td></tr><tr><td>Home search</td><td>Typing “Xian Ni” in #kwHome → auto-jumps to the search page and returns 89 aggregated results</td></tr><tr><td>Badge/count</td><td>taskCount and taskBadge update with task state</td></tr></tbody></table></div>
<h2>10. Round 4: Multi-Source Search Display / Duplicate Title Bar Removed / Landscape & Aspect Ratio</h2>
<div class="table-wrap"><table><thead><tr><th>Requirement</th><th>Approach</th></tr></thead><tbody><tr><td><strong>Search should use multiple sources and show multi-source results</strong></td><td>Search already hit 9 sources concurrently, but results were mixed together with no visible origin. Now they are <strong>grouped by source</strong>: each group has a heading (source name + count) with that source's result grid below. Measured: searching “Xian Ni” = <strong>41 results / 6 sources</strong>, grouped as Quantum 20 · Feifan 2 · Jisu 6 · Modu 3 · 360 (4) · Guangsu 6</td></tr><tr><td><strong>Remove the image-logo area</strong></td><td>That spot was actually <strong>two title bars stacked together</strong>: the system ActionBar “PikachuDL” (left over from not setting a theme when creating the project) + the in-page “PikachuTV”. Added Theme.DeviceDefault.NoActionBar to the application to remove the system bar, and compressed the page header to one line (logo and big title gone; only the status line + search/tasks entries remain)</td></tr><tr><td><strong>Player needs a landscape toggle</strong></td><td>Added PK.landscape(bool) / PK.isLandscape() bridges; the player top bar gained a “Landscape / Portrait” button that toggles on tap and updates its own label</td></tr><tr><td><strong>Portrait and landscape need aspect-ratio options too</strong></td><td>Added a “Frame” button to the top bar, cycling Fit (contain) → Fill (fill) → Crop (cover), with a gesture hint on each switch</td></tr></tbody></table></div>
<h3>Fixed Along the Way</h3>
<ul><li><strong>Gray cover blocks</strong>: some sources' image hosts validate Referer, and no-referrer actually gets no image → added an onerror fallback that shows the <strong>first character of the title</strong> as a placeholder instead of a blank block</li><li><strong>XML error</strong>: when adding the theme to the manifest I put a comment between tag attributes (XML does not allow that), breaking the build; moved it outside the tag</li></ul>
<h2>11. Round 5: Three Real Bugs (Including One Fatal Layout Bug)</h2>
<p>“Synopsis running vertically / episode picker in the middle / episode buttons all truncated to ‘Ep…’” — <strong>three symptoms, one root cause</strong>:</p>
<h3>Bug 1 (fatal): renderDetail was missing one <code>&lt;/div&gt;</code>,<code>.dhead</code> was never closed</h3>
<figure class="code lang-js"><figcaption>js</figcaption><pre><code><span class="c">// Wrong: only meta and info were closed</span>
+ <span class="s">'&lt;/div&gt;&lt;/div&gt;'</span>
<span class="c">// Right: dhead must be closed too</span>
+ <span class="s">'&lt;/div&gt;&lt;/div&gt;&lt;/div&gt;'</span></code></pre></figure>
<p>Consequence: everything after it — “Synopsis / Episodes / episode grid” — was treated as a child of <code>.dhead</code> (the two-column grid) → it fell into the 110px column, so <br>the synopsis ran vertically and buttons were truncated to “Ep...”. Measured after the fix: elements mixed into <code>.desc</code> 110px→<strong>429px</strong>, <code>.eps</code> 110px→<strong>429px</strong>,<br><code>.dhead</code> went 3→<strong>0</strong>.</p>
<blockquote>Side note: last round I misdiagnosed <code>info width = 0</code> as a flex problem and detoured into grid — the real cause was this unclosed div.</blockquote>
<h3>Bug 2: My Patch Never Hit the Disk</h3>
<p>Last round's script edited <code>app.js</code> (A fixed the div, B replaced the search block) and <strong>forgot <code>io.open(p,"w")</code></strong>, changing only memory; <br>the <code>index.html</code> part of the same script did write to disk, so only half the changes took effect — that is where “changed it but nothing changed” came from.<br>Now every rewrite <strong>reads back and verifies</strong> and prints <code>&gt;&gt;&gt; app.js written to disk</code>.</p>
<h3>Bug 3: Replacing a Code Block Deleted the Neighboring Function Too (Second Time)</h3>
<p>When I replaced the whole “Search” block with a new implementation, I deleted <strong><code>openSearch</code> / <code>doSearch</code> in the same block along with it</strong> →<br>Tapping the top “Search” button and pressing Enter in the input both did nothing (the bridge itself was fine; <code>onVodSearch</code> was being called).<br>Restored, and added a <strong>function health check</strong>: before each build, check that all 44 key functions exist and report any missing.</p>
<h3>Two More UX/Performance Issues Fixed</h3>
<ul><li><strong>Search was absurdly slow</strong>: the Java side used to <code>for (Future f : fs) f.get(9, SECONDS)</code> <strong>wait serially</strong>, worst case <strong>81 seconds</strong> across 9 sources. Changed to <code>ExecutorCompletionService</code>:<strong>show whichever returns first</strong> (measured: first batch in 2 seconds), with a 10-second overall cap.</li><li><strong>Search UI redone</strong>: vertically stacked groups took too much screen → changed to <strong>source-tab filtering at the top</strong>(<code>All 8 | Feifan 8 | Quantum 20 …</code>), cards are labeled with their source in the bottom-left corner, and tapping a tab shows only that source.</li></ul>
<h3>Real-Device Verification This Round</h3>
<div class="table-wrap"><table><thead><tr><th>Item</th><th>Result</th></tr></thead><tbody><tr><td>Detail layout</td><td><code>.info=307 / .desc=429 / .eps=429</code>,<code>.dhead</code> mixed into <strong>0</strong>, episode button “Ep01” is 101px wide</td></tr><tr><td>Search entry</td><td>Tap top “Search” → switches to the search page; type + tap “Search” → triggers</td></tr><tr><td>Search speed</td><td><strong>2 seconds</strong> for 8 results (incremental refresh), 22 in the end</td></tr><tr><td>Source tabs</td><td><code>All 8 / Feifan 8</code>, per-source filtering works</td></tr><tr><td>Card source label</td><td>Every card shows its source in the bottom-left corner</td></tr><tr><td>Function health check</td><td>44 key functions, <strong>0 missing</strong></td></tr></tbody></table></div>
<h2>12. Round 6: Douban Ratings (for Choosing What to Watch) + Category Fix + Landscape Full Screen</h2>
<h3>1) Douban Video Info (Rating / Basis for Choosing) — Integrated</h3>
<p>Uses Douban's <strong>public APIs</strong>, in two steps:</p>
<figure class="code"><figcaption>text</figcaption><pre><code>① Search suggestions:  https:<span class="c">//movie.douban.com/j/subject_suggest?q=&lt;title&gt;   → Douban id / cover / year</span>
② Detail rating:  https:<span class="c">//m.douban.com/rexxar/api/v2/movie/&lt;id&gt;?for_mobile=1</span>
             Referer: https:<span class="c">//m.douban.com/movie/subject/&lt;id&gt;/   → rating / synopsis / genres</span></code></pre></figure>
<p>Measured: <code>Xian Ni 8.0 | Joy of Life 7.9 | The Wandering Earth 7.9</code>,<strong>3 seconds</strong> to return, with the full synopsis and genres in the details.</p>
<ul><li>List page: cards show a <strong>gold Douban-rating badge</strong> in the bottom-right corner (collection sites' vod_score is 0.0 year-round, useless)</li><li>Detail page: shows “Douban 8.0 · Drama/Animation/Fantasy”</li><li>Titles are first <strong>cleaned</strong> (stripping <code>[Movie Commentary]</code>, parentheses, <code>Season X</code>, <code>Mandarin/HD</code> and similar suffixes) before matching, to raise the hit rate</li><li>Results are cached in memory; batch lookups of 24 titles use 4 concurrent threads + a 15-second cap, refreshing as results come back</li></ul>
<h3>2) Tapping a Category Showed Nothing — Not a Bug, but the UX Is Fixed</h3>
<p>After measuring the collection site's category table (the <code>ac=list</code> <code>class</code> field, 44 entries in total), the truth was clear:</p>
<div class="table-wrap"><table><thead><tr><th>Category</th><th>Results returned</th></tr></thead><tbody><tr><td><code>1 Movies</code> (top level)</td><td><strong>1 result</strong></td></tr><tr><td><code>6 Action</code> (second level)</td><td><strong>20 results</strong></td></tr></tbody></table></div>
<p>The UI used to hard-code requests to <code>1/2/3/4</code>, but <strong>top-level categories genuinely have almost no content on collection sites</strong> — so tapping “Movies” showed a blank. <br>Now: on entering the page it pulls <strong>that source's real 44 categories</strong> into the dropdown (including second-level categories), and requests whichever one is selected.</p>
<h3>3) Landscape Full Screen + Scaling</h3>
<ul><li><strong>Immersive full screen in landscape</strong>: added <code>applyFullscreen()</code>, hiding the status and navigation bars in landscape (<code>IMMERSIVE_STICKY</code>), restoring them in portrait — before, system bars remained top and bottom in landscape, so it looked “not full screen”.</li><li>Scaling: <code>objectFit</code>'s switching logic itself worked (<code>contain→fill→cover</code> can verify it); the earlier “no visible change” was the layout collapsed by round 5's unclosed div.</li></ul>
<h3>Pitfalls This Round (None in the Feature Logic)</h3>
<ol><li><strong>Bridge attached to the wrong object</strong>:<code>douban</code> methods were added in front of <code>exit()</code>, while <code>exit()</code> belongs to the <strong>PK bridge</strong>, yet I called <code>VOD.douban</code> in JS — the method simply did not exist, <strong>silently doing nothing</strong>, and I wasted three rounds investigating. Now bridge locations and call names correspond one-to-one (<code>PK.*</code> = downloads/Douban/rotation/brightness, <code>VOD.*</code> = video data).</li><li><strong>gzip not decompressed</strong>:<code>Http.readText</code> was missing <code>Content-Encoding: gzip</code>, and Douban forces gzip responses → the JSON was all garbled. Fixed.</li><li><strong>IPv6-first hang</strong>: this network is IPv4-only (gateway 10.10.14.1), and Java preferring IPv6 by default made connections hang (curl used IPv4, which is why my Termux tests passed). Now <code>preferIPv4Stack=true</code>.</li><li><strong>Swallowed exceptions</strong>:<code>Douban.lookup</code> used to say nothing after catch → now the exception is written into the <code>error</code> field and returned to the UI, so problems like this are visible at a glance.</li></ol>
<h3>Verification Data</h3>
<div class="table-wrap"><table><thead><tr><th>Item</th><th>Result</th></tr></thead><tbody><tr><td>Douban ratings</td><td><code>Xian Ni=8.0, Joy of Life=7.9, The Wandering Earth=7.9</code>, returned in 3s</td></tr><tr><td>Card badges</td><td>Built 3 cards → after 2.5s, <code>.db</code> badges: 3 (7.9/7.9/8.0)</td></tr><tr><td>Detail Douban line</td><td>“Douban 8.0 · Drama/Animation/Fantasy”</td></tr><tr><td>Category table</td><td><code>ac=list</code> got <strong>44 </strong>real categories (1:Movies 2:Series 3:Variety 4:Anime 6:Action …)</td></tr><tr><td>Category content</td><td><code>t=6 (Action)</code> 20 results; <code>t=1 (Movies)</code> only 1 result (that is how the source is)</td></tr><tr><td>Landscape</td><td><code>isLandscape false→true→false</code> + immersive full screen</td></tr></tbody></table></div>
<h2>13. Round 7: 6 Defect Fixes</h2>
<div class="table-wrap"><table><thead><tr><th>Symptom</th><th>Root cause / handling</th></tr></thead><tbody><tr><td><strong>Single-bitrate panel stuck on screen once tapped, with no way back</strong></td><td><strong>A real bug</strong>:<code>back()</code>: in  I only wrote closing for the episode sidebar <code>#plist</code>, and <strong>missed the quality sidebar <code>#qlist</code></strong> — once opened it could never close. Fixed, and the back order is now: <strong>sidebar → player → details → search/tasks → exit app</strong>. Measured: <code>qlist</code> opens <code>on</code> → <code>back()</code> → closes ✓</td></tr><tr><td><strong>Player waiting screen was hideous</strong></td><td>It used a big circle with “…” in it. Replaced with a <strong>spinning loading indicator + “Buffering…” text</strong>(<code>.spin</code> animation), driven by <code>waiting</code> events <code>showLoad/hideLoad</code></td></tr><tr><td><strong>Make the player prettier</strong></td><td>Controls redone: buttons became <strong>rounded capsules + frosted glass (backdrop-filter) + press feedback</strong>; top/bottom bars became <strong>gradient overlays</strong>; the progress bar is thinner (3px) with a white-dot thumb; the big center play button gained frosted glass and an outline</td></tr><tr><td><strong>App loads so slowly on open</strong></td><td>Two layers: ① a <strong>skeleton screen</strong> (6 shimmering placeholder cards, no more staring at a blank screen) ② <strong>home-page local cache</strong>(<code>localStorage</code>, so re-entering / switching back is <strong>instant</strong>, with a background refresh after). The home request also changed to <strong>asking 3 sources concurrently and using whoever has data first</strong> (auto-switching sources under rate limiting; measured 20 titles in 2 seconds)</td></tr><tr><td><strong>No Douban list visible</strong></td><td>The Douban API itself is verified working (<code>Xian Ni 8.0 / Joy of Life 7.9 / The Wandering Earth 7.9</code>, returned in 3 seconds). <strong>It was invisible because the list itself had no data</strong> — the collection site started rate-limiting after I load-tested it too many times today. Rating badges were changed to <code>★ 8.0</code> for visibility; they will show once the source recovers</td></tr><tr><td><strong>Was the category logic fixed?</strong></td><td>Yes. See section 12 for the reason: on collection sites <strong>top-level categories are empty to begin with</strong>(<code>t=1 Movies</code> has only 1 result), yet it hard-coded requests to them. Now, on entering the page, it pulls that source's <strong>real 44 categories</strong>(<code>ac=list</code> (the <code>class</code> field) into the dropdown and requests whichever is selected</td></tr></tbody></table></div>
<h3>Verification This Round</h3>
<div class="table-wrap"><table><thead><tr><th>Item</th><th>Result</th></tr></thead><tbody><tr><td>Quality sidebar</td><td>open <code>on</code> → <code>back()</code> → <strong>close</strong></td></tr><tr><td>Episode sidebar</td><td>open <code>on</code> → <code>back()</code> → <strong>close</strong></td></tr><tr><td>Player</td><td><code>back()</code> → exits the player</td></tr><tr><td>Buffering animation</td><td><code>showLoad()</code> → <code>class=on</code>;<code>hideLoad()</code> → empty</td></tr><tr><td>Skeleton screen</td><td><code>skeleton(6)</code> = 6 placeholder cards</td></tr><tr><td>Home loading</td><td>20 titles within 2s of cold start (3 sources racing concurrently)</td></tr><tr><td>Home cache</td><td>Second refresh shows 20 cards directly within 0.6s</td></tr></tbody></table></div>
<h2>14. Round 8: 4 Defect Fixes</h2>
<h3>1) No ratings anywhere on the home page — it was actually running; the new titles just are not on Douban yet</h3>
<p>CDP measurement: of 20 cards, <strong>5 got Douban badges</strong>, e.g. <code>Won the Jackpot but Still Have to Work → 7.9</code>;<br><code>The Girls Who Play Football</code>, <code>Lanxiang Rugu</code> — these <strong>new series/variety shows really are not on Douban yet</strong> (Douban needs an entry to be created).</p>
<p>Two tweaks along the way:</p>
<ul><li>Badges moved from the card's <strong>bottom-right to the cover's top-left</strong> (they used to be squeezed together with the title and source label, easy to miss)</li><li><strong>Entries with a 0 rating are filtered out</strong> (when an entry is found but unrated, do not show <code>★ 0</code>)</li></ul>
<h3>2) The player waiting screen was “so big and so ugly” — the root cause was <code>&lt;video&gt;</code> having no poster set</h3>
<p>That screen-filling <strong>giant black triangle</strong> was not my UI; it is <strong>the default media icon Chromium draws when <code>&lt;video&gt;</code> has no poster/no picture</strong>.<br> (confirmed via CDP: <code>video.getAttribute("poster") === null</code> = true)</p>
<p>Fix:</p>
<ul><li>Gave <code>&lt;video&gt;</code> a<strong> 1x1 transparent poster</strong> → the default icon no longer appears; buffering is just clean pure black</li><li>Buffering hint replaced with a <strong>spinner + “Connecting…” text</strong>(<code>.spin</code> animation)</li><li><strong>Controls stay visible while buffering</strong>: previously <code>showUI</code> auto-hid after 4.5 seconds, so during long buffering even Back was untappable; now it does not auto-hide while buffering</li></ul>
<h3>3) Landscape gravity sensing was broken; only tapping Portrait made it normal</h3>
<p>It used to use <code>SCREEN_ORIENTATION_SENSOR_LANDSCAPE</code> — that <strong>locks the Activity in landscape</strong>,<br>So however you rotated, it stayed stuck in landscape while the picture rendered at a portrait ratio, and you had to tap Portrait once manually to reset.</p>
<p>Changed to <code>SCREEN_ORIENTATION_SENSOR</code>(<strong>follow gravity</strong>): hold the phone sideways for automatic landscape, upright for automatic portrait.</p>
<h3>4) Some category info is wrong</h3>
<p>This is <strong>the source's problem, not our logic</strong>. The category table comes straight from the collection site's <code>class</code> field:</p>
<figure class="code"><figcaption>text</figcaption><pre><code><span class="n">1</span>: Movies  <span class="n">2</span>: Series  <span class="n">3</span>: Variety  <span class="n">4</span>: Anime  <span class="n">35</span>: Movie Commentary  <span class="n">36</span>: Sports  <span class="n">41</span>: Actors  <span class="n">42</span>: News  <span class="n">46</span>: Short Dramas</code></pre></figure>
<p>Names like <code>Actors</code>, <code>News</code> not matching the actual content is the source site's own type_id mapping being a mess.<br>What we can do is <strong>show the hierarchy clearly</strong>: changed to <code>optgroup</code> grouping (top-level categories as group names, second-level as options),<br>requesting whichever is selected; if a category has no content, pick another, or switch to a different source.</p>
<h3>Verification This Round</h3>
<div class="table-wrap"><table><thead><tr><th>Item</th><th>Result</th></tr></thead><tbody><tr><td>poster</td><td><code>video.getAttribute("poster")</code> = true (the default big icon no longer appears)</td></tr><tr><td>Buffering state</td><td><code>pload=on</code>, text “Connecting…”, <code>pbig=none</code></td></tr><tr><td>Controls during buffering</td><td>After 8 seconds <code>ptop/pbot</code> still <strong>visible</strong></td></tr><tr><td>Landscape</td><td><code>SCREEN_ORIENTATION_SENSOR</code> (follows gravity)</td></tr><tr><td>Douban badges</td><td>5 of 20 cards have badges, <code>Won the Jackpot but Still Have to Work 7.9</code></td></tr><tr><td>Categories</td><td><code>optgroup</code> grouping (9 top-level + various second-level)</td></tr></tbody></table></div>
<h2>15. Round 9: Buffering Logic + Gravity-Sensing Landscape Full Screen</h2>
<h3>1) “Buffering” stayed up forever — the event listener missed the most critical event</h3>
<p>It only hid the buffering hint in the <code>play</code> event. But <strong><code>play</code> fires only once, on “paused → playing”</strong>,<br>Stalling and recovering during playback goes through the <strong><code>playing</code></strong> event — so once it had buffered once, the hint hung there forever.</p>
<p>Fix: cover every moment it should be dismissed</p>
<div class="table-wrap"><table><thead><tr><th>Event</th><th>Handling</th></tr></thead><tbody><tr><td><code>waiting</code></td><td>Show “Buffering…”</td></tr><tr><td><strong><code>playing</code></strong></td><td><strong>Hide</strong> (the key fix)</td></tr><tr><td><code>canplay</code> / <code>canplaythrough</code> / <code>loadeddata</code></td><td>Hide</td></tr><tr><td><code>seeked</code></td><td>Hide (after scrubbing)</td></tr><tr><td><code>timeupdate</code></td><td>Hide as soon as playback progresses (fallback)</td></tr><tr><td><code>pause</code></td><td>Hide (paused is not buffering)</td></tr></tbody></table></div>
<p>Measured: <code>waiting→on</code> / <code>playing→hide</code> / <code>canplay→hide</code> / <code>seeked→hide</code> / <code>pause→hide</code> — all as expected.</p>
<h3>2) Gravity-sensing landscape goes straight to full screen</h3>
<p>Previously <code>applyFullscreen()</code> was only called when <strong>tapping the button</strong> — rotating the phone is a system event and never triggers it.</p>
<p>Fix:</p>
<ul><li>Added <code>onConfigurationChanged()</code>:<strong>to listen for orientation changes</strong>, automatically entering immersive full screen when in landscape with the player open (restoring in portrait)</li><li>Added a <code>PK.playerOpen(bool)</code> bridge: JS reports player state on <code>playEp</code>/<code>closePlayer</code>, so landscape on the list page does not go full screen too</li></ul>
<p>Two pitfalls hit:</p>
<ol><li><code>playerOpen</code> was first written by me in the <code>WebActivity</code> class — <strong>a JS bridge must live in the inner class that registered <code>addJavascriptInterface</code> inner class</strong>(<code>Bridge</code>), so the JS side got <code>undefined</code>. Changed to forwarding.</li><li>I first changed landscape to <code>SCREEN_ORIENTATION_SENSOR</code> (follow gravity), but <strong>when the phone lies flat the system stays in portrait</strong>, so tapping “Landscape” did nothing. Changed back to <code>SCREEN_ORIENTATION_SENSOR_LANDSCAPE</code> (landscape immediately + follow horizontal direction).</li></ol>
<h3>Verification</h3>
<div class="table-wrap"><table><thead><tr><th>Item</th><th>Result</th></tr></thead><tbody><tr><td><code>PK.playerOpen</code></td><td><code>function</code> (bridge in place)</td></tr><tr><td>Rotation full screen</td><td>After rotating to landscape: <strong>no status bar / no navigation bar</strong> (confirmed by a 2800×1280 screenshot)</td></tr><tr><td>Playing</td><td>Progress <code>00:08 / 47:28</code> advancing normally, buffering hint gone</td></tr><tr><td>Button label</td><td>Shows “Portrait” in landscape (following the actual orientation)</td></tr></tbody></table></div>
<h2>16. Round 10: “Fit/Crop/Fill” Did Nothing in Landscape (CSS Sizing Problem)</h2>
<h3>Root cause: the video element itself was not constrained by its container, so object-fit had no room to act</h3>
<p>CDP-measured real sizes in landscape:</p>
<figure class="code"><figcaption>text</figcaption><pre><code>Window window        = 941x453
Parent container <span class="c">#player     = 941x453     ← correct</span>
video element        = 941x941     ← taller than the container!
video computed style = width:<span class="n">100</span>% height:auto flex:<span class="n">1</span> <span class="n">1</span> <span class="n">0</span>%</code></pre></figure>
<p>It originally said <code>#video{width:100%;flex:1;...}</code>,<code>height</code> is <code>auto</code>.<br><strong>the video element has an intrinsic aspect ratio, and flex items default to <code>min-height:auto</code></strong>,<br>so its height stretched to 941 (equal to its width) based on content size, never held down by the container.<br>With the element size itself wrong, <code>object-fit</code> had no “room to act” at all, so of course the three modes looked identical.</p>
<h3>Fix</h3>
<figure class="code lang-css"><figcaption>css</figcaption><pre><code><span class="c">/* Before */</span>
<span class="c">#video{width:100%;flex:1;object-fit:contain;}</span>
<span class="c">/* Now: absolutely positioned to fill the container exactly (no flex dependency) */</span>
<span class="c">#video{position:absolute;inset:0;width:100%;height:100%;min-height:0;min-width:0;object-fit:contain;}</span></code></pre></figure>
<p>And removed <code>#player</code>'s <code>flex-direction:column</code> (video and controls are both absolutely positioned now; no flex layout needed).</p>
<h3>Verification (real 1080p source)</h3>
<p>Playing episode 01 of “Minerva Academy” (<code>videoWidth=1920 videoHeight=1080</code>, progress advancing normally), switching through each mode in landscape:</p>
<div class="table-wrap"><table><thead><tr><th>Mode</th><th>Container</th><th>Video</th><th>Effect</th></tr></thead><tbody><tr><td><code>contain</code> Fit</td><td>941x453</td><td>1920x1080</td><td>Shown in full → <strong>black bars on both sides</strong></td></tr><tr><td><code>cover</code> Crop</td><td>941x453</td><td>1920x1080</td><td>Fills → <strong>top and bottom cropped</strong></td></tr><tr><td><code>fill</code> Fill</td><td>941x453</td><td>1920x1080</td><td>Stretched → <strong>distorted to fill</strong></td></tr></tbody></table></div>
<p><strong>The key point</strong>: across all three switches the <code>video element</code> stayed <code>941x453</code> (= the container) — once the size is stable, the picture changes with the mode.<br>Screenshot confirmed: in landscape full screen, <code>contain</code> mode shows the opening frame in full with black bars on both sides, and controls auto-hide during playback.</p>
<h2>17. Round 11: Returning from Landscape Did Not Snap Back to Portrait</h2>
<h3>Root cause: orientation was locked in the player and never unlocked on exit</h3>
<p>When tapping “Landscape” in the player I called <code>SCREEN_ORIENTATION_SENSOR_LANDSCAPE</code> — that <strong>locks the Activity in landscape</strong>.<br>On exiting the player I only restored full screen (<code>applyFullscreen(false)</code>),<strong>without restoring screen orientation</strong>,<br>so that landscape lock lingered: even holding the phone upright, the UI would not return to portrait.<br> (with system auto-rotate on, this leftover lock is even more obvious)</p>
<h3>Fix</h3>
<p><code>playerOpen(false)</code> (JS's <code>closePlayer()</code> calls it), added:</p>
<figure class="code lang-java"><figcaption>java</figcaption><pre><code>setRequestedOrientation(ActivityInfo.SCREEN_ORIENTATION_USER);</code></pre></figure>
<p><code>SCREEN_ORIENTATION_USER</code> means <strong>hand orientation back to the system</strong>: with system auto-rotate on it follows how you hold the phone; <br>with it off it stays in portrait — no more leftover landscape lock from the player.</p>
<h3>Verification (reading the Activity's orientation value directly, not eyeballing it)</h3>
<p>Added a diagnostic bridge <code>PK.reqOrientation()</code> reading <code>getRequestedOrientation()</code>:</p>
<div class="table-wrap"><table><thead><tr><th>Stage</th><th>reqOrientation</th><th>isLandscape</th></tr></thead><tbody><tr><td>Initial (not playing)</td><td><code>-1</code> UNSPECIFIED (follows system)</td><td>false</td></tr><tr><td>Enter player + landscape</td><td><code>6</code> SENSOR_LANDSCAPE (locked landscape)</td><td>true</td></tr><tr><td><strong>Tap Back to exit</strong></td><td><strong><code>2</code> USER (handed back to system)</strong></td><td><strong>false</strong> ✓</td></tr></tbody></table></div>
<p><code>isLandscape</code> went from <code>true</code> to <code>false</code> —— <strong>really snapped back to portrait</strong>.</p>
<h2>18. Round 12: Playback Source Dies → Seamless Automatic Source Switching</h2>
<h3>Imperceptible automatic switching away from bad sources</h3>
<p>Previously, playback failure only prompted “Loading failed, try switching sources” and required a manual switch. Now it is fully automatic:</p>
<h4>1) When is “this source is broken” decided?</h4>
<div class="table-wrap"><table><thead><tr><th>Trigger</th><th>Notes</th></tr></thead><tbody><tr><td>hls.js <code>ERROR</code>(fatal)</td><td>Playlist/segments cannot be fetched, decoding fails</td></tr><tr><td><code>&lt;video&gt;</code> <code>error</code></td><td>Native playback error</td></tr><tr><td><strong>12 seconds with no picture (timeout)</strong></td><td>Neither an error nor a picture (stuck) — the easiest one to miss; relies on <code>watchPlayback()</code> watching <code>readyState</code>/<code>currentTime</code></td></tr></tbody></table></div>
<h4>2) The switch itself (key: keep the current episode)</h4>
<figure class="code"><figcaption>text</figcaption><pre><code>Mark the current source bad → find the next untried source → locate the same episode in the new source by [episode name] → keep playing</code></pre></figure>
<ul><li>Use <strong>episode-name matching</strong> rather than index, because episode order can differ between sources (“Ep01” vs “Ep1”)</li><li>During the switch only a gesture hint pops up: “Line failed, switching sources automatically…”, <strong>without interrupting the player or requiring any action</strong></li><li>Only after every source has been tried does it prompt “No line will play; try another title”</li></ul>
<h4>3) Get “backup sources” ready in advance (otherwise there is nothing to switch to)</h4>
<p>Previously <code>detailSmart</code>, when the current source had a direct link, <strong>returned immediately without looking for other sources</strong> — so <code>srcList</code> often held only 1 source, and <br>when it really died there was no backup to switch to (measured: only “Quantum (8)”).</p>
<p>Now:</p>
<ul><li><strong>The main source returns immediately</strong> (playback does not wait)</li><li>In the background it keeps using <code>Vod.moreSources()</code> to ask other sources concurrently, and when found, <code>onMoreSources</code> <strong>silently appends</strong> them to <code>srcList</code></li></ul>
<p>Measured: 3 seconds after opening details, <code>["Jisu(163)"]</code> → by 6 seconds it had become <code>["Modu(8)","360(8)","Quantum(8)"]</code> (2 added in the background).</p>
<h3>Verification (controlled setup, not luck)</h3>
<p>Using the real currently-playing URL as the good source, with a dead URL stuffed in as source 0:</p>
<figure class="code"><figcaption>text</figcaption><pre><code>Source<span class="n">0</span> = https:<span class="c">//invalid.host.invalid/broken.m3u8   ← bad</span>
Source<span class="n">1</span> = https:<span class="c">//vod1.maowushi.com/.../index.m3u8    ← good (currently playing)</span>

[<span class="n">2</span>.5s] {<span class="s">"src"</span>:<span class="n">1</span>, <span class="s">"site"</span>:<span class="s">"Good source B"</span>, <span class="s">"vw"</span>:<span class="n">1920</span>, <span class="s">"playing"</span>:true}   ✓</code></pre></figure>
<p><strong>Within 2.5 seconds it automatically switched from the bad source to the good one; the picture appeared and playback continued, with no action needed throughout.</strong></p>
<h2>19. Can the Built-in Text Ads Be Removed? — Conclusion: No, but They Can Be Cropped Out</h2>
<h3>Conclusion first: those ads are “burned” into the picture; the player cannot change them</h3>
<p>Verified by fetching the actual m3u8 being played:</p>
<figure class="code"><figcaption>text</figcaption><pre><code>video.textTracks.length   = <span class="n">0</span>        ← no separate subtitle track
hls.subtitleTracks.length = <span class="n">0</span>
m3u8 contents:
  <span class="c">#EXTM3U</span>
  <span class="c">#EXT-X-STREAM-INF:PROGRAM-ID=1,BANDWIDTH=2979000,RESOLUTION=1920x1080</span>
  /<span class="n">20260923</span>/1xNjGdi6/2979kb/hls/index.m3u8
  ↑ no SUBTITLES declaration anywhere in the file</code></pre></figure>
<p>“This film is sponsored by [Kaiyuan Poker xxxx.com] / We offer: beauty video chat, poker, slots, fishing games; 888 bonus on signup”<br>Those two lines were <strong>composited directly into the video pixels</strong> by the collection site during encoding — hard subtitles, part of the image just like the people and background in the frame; <br>the player cannot “turn them off” (just as it cannot remove a piece of clothing in the frame).</p>
<h3>But they can be pushed out of view: a new “Crop Ads” frame mode</h3>
<p>The player's “Frame” button is now a <strong>four-step cycle</strong>:</p>
<div class="table-wrap"><table><thead><tr><th>Mode</th><th>Effect</th></tr></thead><tbody><tr><td>Fit</td><td>Shown in full, possibly with black bars</td></tr><tr><td>Fill</td><td>Stretched to fill (distorted)</td></tr><tr><td>Crop</td><td>Fills and crops the overflow</td></tr><tr><td><strong>Crop Ads</strong></td><td><strong>Zooms 1.25x + shifts up 10%, pushing the two ad lines at the bottom out of the visible area</strong></td></tr></tbody></table></div>
<p>Measured switching results:</p>
<figure class="code"><figcaption>text</figcaption><pre><code>Fill     -&gt; objectFit=fill     transform=none
Crop     -&gt; objectFit=cover    transform=none
Crop Ads -&gt; objectFit=contain  transform=matrix(<span class="n">1.25</span>,<span class="n">0</span>,<span class="n">0</span>,<span class="n">1.25</span>,<span class="n">0</span>,-<span class="n">56</span>.x)   ✓
Fit      -&gt; objectFit=contain  transform=none</code></pre></figure>
<p>Cost: a little is cropped from the top and bottom (about 10% at the bottom, 2% at the top). If the ad is not at the bottom, this mode does not help.</p>
<h3>Another route: switch sources</h3>
<p>Different collection sources encode their copies separately, and <strong>some sources do not have that ad line</strong>.<br>Tap “Quality” at the top of the player → “Line switching” to watch the same episode from another source; playback failure also switches automatically.</p>
<h2>20. Rolling Back “Crop Ads” + Fixing Two Real Problems (with Self-Reflection)</h2>
<h3>What I Did Wrong</h3>
<p>“Crop Ads” was <strong>scope creep</strong> (the question was only “can the ads be removed”, yet the implementation stuffed in a whole mode),<br>and the implementation (<code>transform: scale(1.25) translateY(-10%)</code>)<strong>skewed the picture</strong> — that is why the UI looked “cut into some weird shape”.<br>It has been <strong>removed entirely</strong>, and frame modes are back to the original three: Fit / Fill / Crop.</p>
<h3>Two Real Bugs Found and Fixed Along the Way</h3>
<h4>Bug 1: the “Quality” panel leaked out on the right</h4>
<p>CDP measurement:</p>
<figure class="code"><figcaption>text</figcaption><pre><code>Window window = <span class="n">453</span> wide
<span class="c">#qlist      = rect left=368, width=281   ← the 368–453 stretch shows on screen</span>
<span class="c">#qlist's transform = translateX(280.9px)</span></code></pre></figure>
<p>The sidebar was hidden off-screen with <code>transform: translateX(100%)</code>, but its width (62%) and translation did not add up exactly, so <br><strong>about 85px always remained in the visible area</strong>, looking like a strip hanging on the right side of the picture.</p>
<p>Changed to toggling with <strong><code>display</code> toggling</strong> (when closed, <code>display:none</code>, measured <code>rect=0..0</code>, taking no space at all):</p>
<figure class="code lang-css"><figcaption>css</figcaption><pre><code><span class="c">#qlist{...display:none;}   #qlist.on{display:block;}</span>
<span class="c">#plist{...display:none;}   #plist.on{display:block;}</span></code></pre></figure>
<h4>Bug 2: after switching sources and starting to play, it got switched away again</h4>
<p>The auto-switch timeout check (12 seconds with no picture) and the <code>video error</code> check <strong>lacked the precondition “it is already playing”</strong>,<br>So a slower source would just show a picture, then get judged a “bad source” by the later check and switched once more.</p>
<p>Added a guard <code>playedOk</code>:</p>
<figure class="code lang-js"><figcaption>js</figcaption><pre><code><span class="k">function</span> autoSwitchSource(reason){
  <span class="k">if</span> (playedOk) { clearFailWatch(); <span class="k">return</span>; }   <span class="c">// Already playing normally; never switch the picture away</span>
  ...
}
<span class="c">// Progress on playing / timeupdate -&gt; playedOk = true (and clear the timeout timer)</span>
<span class="c">// playEp starts -&gt; playedOk = false (a new episode restarts the judgment)</span></code></pre></figure>
<p>Measured: <code>playedOk=true</code> then invoking auto-switch → <strong>no switch</strong>; after 6 seconds of playback <code>srcIdx</code> stayed 0 and progress kept moving.</p>
<h3>Verification This Round</h3>
<div class="table-wrap"><table><thead><tr><th>Item</th><th>Result</th></tr></thead><tbody><tr><td>Frame modes</td><td>Back to three steps: <code>Fit/Fill/Crop</code>,<code>transform</code> all “none”</td></tr><tr><td>Geometry</td><td>Landscape <code>video rect=[0,0,941,453]</code> = <code>player rect</code> <strong>exactly overlapping</strong> (no longer offset)</td></tr><tr><td>Sidebar</td><td>When closed, <code>display:none</code>, <code>rect=0..0</code> (no longer leaking on the right)</td></tr><tr><td>Playback lock</td><td><code>playedOk=true</code> auto-switch was blocked; after 6 seconds of continuous playback <code>srcIdx</code> unchanged, progress advancing normally (17s/52min)</td></tr></tbody></table></div>
<h3>Self-Reflection</h3>
<p>The right approach to “can the ads be removed” was: <strong>give the conclusion first (hard subtitles cannot be removed) + then evaluate whether a workaround is needed</strong>,<br>rather than directly changing how the player renders — that touches core display logic, is high-risk, was not asked for, and in testing it skewed the picture.<br>From now on, for anything involving “changing playback/display behavior”, I will propose a plan before acting.</p>
<h2>21. Integrating videodl: Source-Status Daily Report + Direct-Link Parsing (Bilibili Verified Playable)</h2>
<p><strong>On top of the existing collection-source player, </strong>two pieces were added, not interfering with each other.</p>
<h3>1. videodl Source-Availability Daily Report (No Need to Check GitHub Yourself)</h3>
<p>New page: the <strong>“Sources”</strong> button in the top-right of the home page. Inside is the status of 70 clients from videodl's official daily check:</p>
<div class="table-wrap"><table><thead><tr><th></th><th></th></tr></thead><tbody><tr><td>✓ Fully working</td><td>61</td></tr><tr><td>! Partially working</td><td>1 (Bilibili 5/12, API changed)</td></tr><tr><td>✗ Completely broken</td><td>8 (Douyin, Xiaohongshu, Xigua, Dongchedi, Ted, Kakao, Beacon, Xinpianchang)</td></tr></tbody></table></div>
<p><strong>“Fetch automatically every day” hit a real obstacle, so I built a three-level fallback</strong>:</p>
<p>On this device, DNS for <strong><code>github.com</code> / <code>raw.githubusercontent.com</code> / <code>cdn.jsdelivr.net</code> is fully poisoned</strong><br>(<code>Could not resolve host</code>, while Baidu/Bilibili are fine), so “pull from GitHub on launch” simply does not work. Hence:</p>
<ol><li><strong>Built-in snapshot</strong>: the official report (2026-09-23), trimmed and packed into the APK (5KB), <strong>viewable offline</strong></li><li><strong>Multi-channel concurrent update</strong>: tapping “Update online” tries 6 channels at once (GitHub raw / two jsDelivr nodes / ghproxy / gh-proxy / gitclone), <strong>using whichever works first</strong>, with a 12-second total timeout; measured: <strong>a channel succeeded</strong> (the page label changes from “built-in snapshot” to “online update”)</li><li><strong>Manual-import fallback</strong>: download <code>videodl_status.json</code> on another internet-connected device and put it in the app's private directory as the “import path” hint says</li></ol>
<h3>2. videodl-Style Direct-Link Parsing (Bilibili / Douyin / Kuaishou / Generic Web Pages)</h3>
<p>New page: the <strong>“Direct Link”</strong> button in the top-right of the home page. Paste a link → parse → play or download.</p>
<p>Measured (real device):</p>
<figure class="code"><figcaption>text</figcaption><pre><code>Input  https:<span class="c">//www.bilibili.com/video/BV1GJ411x7h7</span>
Parsed  [Official MV] Never Gonna Give You Up - Rick Astley  (bilibili, video/mp4)
Playback  videoWidth=<span class="n">1280</span>  currentTime advancing normally  ✓ screenshot confirmed the picture appeared</code></pre></figure>
<p>Supported scope (honestly stated):<strong>Bilibili (BV/av) / Douyin share links / Kuaishou / generic web pages (og:video, &amp;lt;video&amp;gt;) / all kinds of direct links</strong>.<br>YouTube, Youku, iQIYI, and Tencent each need their own signing algorithms (videodl implements them in Python); <strong>not built into the mobile app</strong> — to watch those, use “Search” via the collection sources.</p>
<h3>3. Two Hard Obstacles to Making Bilibili Actually Play</h3>
<p><strong>Obstacle 1: CDN anti-hotlinking + browsers cannot set Referer</strong><br>In WebView, <code>&lt;video&gt;</code>/hls.js <strong>has no right to set Referer</strong> (a browser security restriction), while Bilibili's CDN returns 403 without a Referer.<br>The solution is a <strong>local stream proxy</strong>(<code>LocalProxy</code> inside the app, on a random port):</p>
<figure class="code"><figcaption>text</figcaption><pre><code>Player requests  http:<span class="c">//127.0.0.1:&lt;port&gt;/p?u=&lt;encoded real URL&gt;&amp;r=&lt;referer&gt;&amp;c=&lt;cookie&gt;</span>
Java side       fetches the stream with the correct Referer/UA and forwards the bytes back
m3u8 is also rewritten  → every segment in it also goes through the proxy (otherwise segments are still blocked)
Range forwarding supported  → scrubbing works</code></pre></figure>
<p><strong>Obstacle 2: Bilibili gates on UA; a mobile UA gets 403 outright</strong><br>Four groups measured:</p>
<div class="table-wrap"><table><thead><tr><th>Request headers</th><th>Result</th></tr></thead><tbody><tr><td>No Referer</td><td><strong>403</strong></td></tr><tr><td>Referer=home page + <strong>mobile UA</strong></td><td><strong>403</strong> (this is why my first version failed)</td></tr><tr><td>Referer=home page + desktop UA</td><td><strong>200</strong> (11.8MB downloaded in full)</td></tr><tr><td>Referer=video page + desktop UA</td><td>200</td></tr></tbody></table></div>
<p>After uniformly switching to a <strong>desktop Chrome UA</strong> in the proxy, Bilibili direct links return 206/200 and the picture is normal.</p>
<p>One more fixed along the way: <strong>Bilibili returns MP4, not m3u8</strong>(<code>mime: video/mp4</code>),<br>, while my original <code>playEp</code> always used hls.js whenever it was available → feeding MP4 to hls.js inevitably fails.<br>Now it checks the extension/MIME first: hls.js only for m3u8, otherwise straight to <code>&lt;video&gt;</code>.</p>
<h2>22. Bilibili End-to-End Working (Parse → Play → Download) + the Real Barriers to HD</h2>
<h3>Done: Bilibili 720P single file; both playback and download verified in real tests</h3>
<div class="table-wrap"><table><thead><tr><th>Stage</th><th>Result</th></tr></thead><tbody><tr><td>Parse</td><td><code>BV1GJ411x7h7</code> → [Official MV] Never Gonna Give You Up (bilibili, video/mp4)</td></tr><tr><td>Playback</td><td>Via the local proxy, 1280x720, picture normal (screenshot confirmed)</td></tr><tr><td><strong>Download</strong></td><td><strong>49.6MB, done in 27 seconds</strong>, progress 2%→100%, no errors</td></tr></tbody></table></div>
<p><strong>That download failed at first</strong>(<code>st=3</code>), because playback went through the proxy but <strong>the download forgot to</strong> ——<br><code>DlService</code> used a mobile UA, and Bilibili 403'd as usual. Now downloads and playback both go through the local proxy.</p>
<p>Also added a <strong>Cookie input box</strong> to the “Direct Link” page (fill in <code>SESSDATA=xxx</code>); it is sent during parsing to unlock higher quality.</p>
<h3>On “original video / HD”: where it is stuck and what it needs</h3>
<p>Measured ceilings of Bilibili's two APIs when <strong>not logged in</strong>:</p>
<figure class="code"><figcaption>text</figcaption><pre><code>fnval=<span class="n">1</span>   (currently used)  quality=<span class="n">64</span> → 720P,  accept_quality=[<span class="n">64</span>, <span class="n">16</span>]        single-file MP4, with audio
fnval=<span class="n">4048</span> (DASH)     accept_quality=[<span class="n">112</span>,<span class="n">80</span>,<span class="n">64</span>,<span class="n">32</span>,<span class="n">16</span>]
                      but actually only gives 480P (<span class="n">32</span>)/360P(<span class="n">16</span>) —— logged-out is dropped below even the single file</code></pre></figure>
<p><strong>Conclusion</strong>: logged out, <strong>the 720P single file currently obtained is already the optimal solution</strong> (DASH is even lower). <br>Real HD (1080P / 1080P+ / 4K) needs two things:</p>
<ol><li><strong>Login cookie</strong>(<code>SESSDATA</code>) → an input box has been added in the app</li><li><strong>DASH audio/video merging</strong> → because at 1080P and above Bilibili <strong>forces DASH</strong> (video and audio streams are separate, each fMP4 segments)</li></ol>
<h3>I tried bundling ffmpeg into the APK — not feasible</h3>
<p>Third-party dependencies fetched on demand: downloaded the <code>ffmpeg 8.1.2</code> deb (11MB) from the Termux repo; after extracting, measured:</p>
<figure class="code"><figcaption>text</figcaption><pre><code>The ffmpeg binary is only 399KB, but it has <span class="n">11</span> dynamic dependencies
Running it directly → CANNOT LINK EXECUTABLE: library <span class="s">"libz.so.1"</span> not found</code></pre></figure>
<p>Termux's ffmpeg must run inside Termux's own prefix environment (depending on <code>libandroid-support.so</code> and a whole set of others); <br><strong>it cannot start in the app sandbox</strong>. So the “bundle a ready-made ffmpeg” route is a dead end.</p>
<h3>For 1080P, I can implement merging myself (without ffmpeg)</h3>
<p>Bilibili DASH streams are standard <strong>fMP4</strong> (measured file header <code>ftyp isom</code>), and merging is essentially ISO BMFF box rearrangement:</p>
<figure class="code"><figcaption>text</figcaption><pre><code>Read the video init (trak in moov) + audio init
→ synthesize one moov containing <span class="n">2</span> tracks
→ alternate-append segment moof+mdat
→ output one complete MP4 (audio and video intact)</code></pre></figure>
<p>Pure Java can do it (about 400 lines), <strong>the APK size barely grows</strong>, and it depends on no external binaries.<br>This capability can only be verified after filling in <code>SESSDATA</code> on the “Direct Link” page.</p>
<h2>23. Bilibili Download Fix + Aligning with the Repo's Four Link Types</h2>
<h3>1. “Parses and plays, but won't download” — the root cause was introduced by me</h3>
<p>The failing one (<code>Giving Ice to the Myanmar Merchants Today!</code>) errored with a long string of Bilibili URL; reproduced precisely by av number:</p>
<figure class="code"><figcaption>text</figcaption><pre><code>Failure cause: I made downloads go through the local proxy too → Bilibili's ultra-long signed URL (with e=ig8euxZM2rNcNb... and a big string)
          got encoded into the ?u= parameter → request line too large → DlService errored outright</code></pre></figure>
<p><strong>Fix</strong>: downloads <strong>no longer go through the proxy</strong>; instead the Java side <code>Http.baseHeaders()</code> <strong>picks the UA automatically by Referer</strong> ——<br>when it sees <code>bilibili/douyin/ixigua</code>, it uses a desktop UA; otherwise it keeps the mobile UA. That bypasses anti-hotlinking while avoiding ultra-long URLs.</p>
<p>Reproduction verification:</p>
<figure class="code"><figcaption>text</figcaption><pre><code>av42140368968 → Giving Ice to the Myanmar Merchants Today!
Download <span class="n">87</span>.1MB, <span class="n">48</span> seconds to finish, progress <span class="n">4</span>%→<span class="n">100</span>%, no errors  ✓</code></pre></figure>
<h3>2. Aligning with the Repo: Bilibili Now Supports Four Link Types</h3>
<p>My original Bilibili parser <strong>only recognized <code>BV</code> numbers</strong>, far less than the repo. Now filled in per <code>videodl/modules/sources/bilibili.py</code>:</p>
<div class="table-wrap"><table><thead><tr><th>Link format</th><th>API</th><th>Status</th></tr></thead><tbody><tr><td><code>video/BVxxx</code>, <code>/av123</code></td><td><code>x/web-interface/view</code> + <code>x/player/playurl</code></td><td>✓ Verified in real tests</td></tr><tr><td><strong><code>?p=N</code> multi-part</strong></td><td>Take the cid of page N from the <code>pages</code> array</td><td>✓ Supported</td></tr><tr><td><code>bangumi/play/ep123</code> (bangumi episode)</td><td><code>pgc/view/web/season</code> + <code>pgc/player/web/v2/playurl</code></td><td>✓ Implemented</td></tr><tr><td><code>bangumi/play/ss123</code> (bangumi season)</td><td><code>pgc/web/season/section</code></td><td>✓ Implemented</td></tr><tr><td><strong><code>b23.tv/xxx</code> short link</strong></td><td>Follow redirects to the real URL; error explicitly if dead</td><td>✓ Implemented</td></tr></tbody></table></div>
<p>This also confirmed one thing: the repo's <code>BilibiliVideoClient.__init__</code> default request headers are exactly a <br><strong>desktop Chrome UA + <code>Referer: https://www.bilibili.com/</code></strong> — consistent with what last round found.</p>
<h3>3. Investigating the Short Link Returning 404</h3>
<p><code>https://b23.tv/jNlCCXA</code> returned in my test: <code>{"code":-404,"message":"nothing here"}</code> ——<br><strong>That short link itself is already dead</strong> (expired or deleted by the author); it is not an algorithm problem. This case now prompts explicitly: <br>“Bilibili short link will not open (may be dead)”, instead of a generic “could not parse”.</p>
<hr>
<h2>24. Round 14: Auto-Play Next Episode</h2>
<h3>1. What Was Done</h3>
<p>When an episode ends, no more waiting around: <strong>a 5-second countdown auto-plays the next episode</strong>, during which you can cancel or play immediately.</p>
<div class="table-wrap"><table><thead><tr><th>Capability</th><th>Implementation</th></tr></thead><tbody><tr><td>Auto-play next episode</td><td>Listen to the video.ended event -&gt; onEnded() -&gt; startAutoNext()</td></tr><tr><td>5-second countdown overlay</td><td>#pnext (centered card: episode name + seconds remaining + two buttons)</td></tr><tr><td>Cancel / Play now</td><td>cancelAutoNext() / playNextNow()</td></tr><tr><td>Toggle button</td><td>“Auto-next / No auto-next” in the player bottom bar (#pauto); green = on, gray = off</td></tr><tr><td>Remember the choice</td><td>localStorage.pk_autonext; next open keeps the last choice</td></tr><tr><td>Last episode</td><td>No countdown popup; prompts “This is already the last episode”</td></tr></tbody></table></div>
<p>During the countdown the controls are forced visible (showUI() with uiTimer cleared); otherwise they auto-hide after 4.5 seconds and <br>the user cannot tap “Cancel”. The system Back key <strong>closes the countdown overlay first</strong>, then exits the player.</p>
<h3>2. Real-Device Verification (CDP)</h3>
<figure class="code"><figcaption>text</figcaption><pre><code>#pauto exists = true          autoNext default = true        button label = Auto-next
Trigger onEnded -&gt; {"shown":"on","nm":"Ep2","cd":"5"}
After 2 seconds countdown = 3
Cancel -&gt; {"cls":"","timer":true}
Play now -&gt; curEp = 1 (advanced exactly one episode)
Last episode -&gt; no overlay popup</code></pre></figure>
<hr>
<h2>25. Round 14: Official Parsing for YouTube / Youku / iQIYI / Tencent</h2>
<p>In the repo, these four use “third-party sites + official APIs” and “WASM/Node signature computation” respectively; neither can be copied as-is on a phone.<br>This round, <strong>everything that can be rewritten in pure Java was rewritten into the APK</strong>, and what cannot became multi-level fallbacks + explicit errors.</p>
<h3>1. Youku: Zero Encryption, Pure HTTP (Fully Working)</h3>
<p>The two steps the official web player itself takes; just copy them:</p>
<figure class="code"><figcaption>text</figcaption><pre><code>(1) GET https://log.mmstat.com/eg.js          --&gt; the response header ETag is the utid (device id)
(2) GET https://ups.youku.com/ups/get.json
        ?vid=&lt;vid&gt;&amp;ccode=0564&amp;client_ip=192.168.1.1&amp;utid=&lt;etag&gt;&amp;client_ts=&lt;seconds&gt;
    Cookie must include __ysuid=&lt;timestamp+3 letters&gt;; xreferrer=http://www.youku.com</code></pre></figure>
<p>Each data.stream[] entry carries m3u8_url / width / height / size; deduplicate and sort by height.</p>
<p>Real-device test id_XNjQ0ODIxMzg1Mg==:</p>
<div class="table-wrap"><table><thead><tr><th>Candidate</th><th>Resolution</th><th>Size</th></tr></thead><tbody><tr><td>1080P</td><td>1920x1080</td><td>5.05 MB</td></tr><tr><td>720P</td><td>1280x720</td><td>2.64 MB</td></tr><tr><td>486P</td><td>864x486</td><td>1.19 MB</td></tr><tr><td>360P</td><td>640x360</td><td>0.86 MB</td></tr></tbody></table></div>
<p>Playback test: <strong>1920px, progress advancing normally</strong>. The ups API occasionally returns connection closed; added 3 retries + backoff.</p>
<h3>2. iQIYI: Translating iqiyi.py's Signing Algorithm into Java (Fully Working)</h3>
<p>Dig the tvid out of accelerator.js, then three signatures:</p>
<ul><li>sign = md5(k=v pairs sorted by key name, joined + "&amp;secret_key=howcuteitis"), uppercased</li><li>authKey = md5(md5("") + tm + tvid)</li><li>vf = md5(ov("/dash?" + query)), where ov() is that fixed character permutation from the official player:</li></ul>
<p>v = (70t + 677i + 21n + 87tin + 59) % 30<br>ch = v + (v &lt; 9 ? 48 : 88)          # 48 is the start of '0', 88 is 'X'</p>
<p>Port that loop as-is into calcvf() in IQiyi.java; parameter order must match the Python version <strong>character for character</strong><br> (guaranteed with LinkedHashMap), or the md5 will not match.</p>
<p>The returned data.program.video[].m3u8 <strong>is not a standard m3u8 but a bare .ts URL list</strong> (46 entries). <br>So a new LocalProxy capability was added (see below) to assemble it into a playlist:</p>
<figure class="code"><figcaption>text</figcaption><pre><code>Self-built playlist: http://127.0.0.1:&lt;port&gt;/pl/&lt;id&gt;.m3u8
Segments themselves still go through the /p proxy with Referer attached</code></pre></figure>
<p>Real-device test: 720P / 49.6 MB / playback <strong>1280x536 normal</strong>, download 100% complete, wrote 731.ts.</p>
<h3>3. Tencent: Bypassing ckey (WASM) with the Official Older-but-Working getinfo (Parsing Works, Network Limited)</h3>
<p>The repo's tencent.py uses platform=10201 + vqq_ckey-8.5.js + ckey.wasm, needing Node to compute cKey.<br>Found Tencent's own platform=11 channel, which <strong>needs no encryption at all</strong>:</p>
<figure class="code"><figcaption>text</figcaption><pre><code>GET https://h5vv.video.qq.com/getinfo
    ?isHLS=false&amp;charge=0&amp;vid=&lt;vid&gt;&amp;defn=hd&amp;defnpayver=1&amp;otype=json
    &amp;platform=11&amp;sdtfrom=v1010&amp;host=v.qq.com&amp;fhdswitch=0&amp;show1080p=1
--&gt; QZOutputJson={ vl.vi[0]: {fn, fvkey, ul.ui[].url, fl.fi[]} }
Final URL = ui[].url + fn (quality suffix stripped) + "?sdtfrom=v1010&amp;vkey=" + fvkey</code></pre></figure>
<p>Tested t410130yz0y: HTTP 206 / video/mp4 / ftypmp42, parsing took 5 seconds,<br>title “Tencent Video: Lanxiang Rugu 01”.</p>
<p>Tencent gives 4 mirrors at once, one of which is the video.dispatch.tc.qq.com dispatcher (often resets the connection outright),<br>so pickMirror() was added: probe all 4 concurrently and use whoever first returns a normal 200/206 (5-second budget).</p>
<p><strong>But </strong>: this device's network to Tencent's CDN is throttled to about 1KB/s (a 64KB Range request takes 65 seconds).<br>Although moov is at byte 32 of the file header, the player must read several hundred KB continuously to actually start, so <br><strong>parsing is correct; playback/download depend on the network</strong> — try again on a different network.</p>
<h3>4. YouTube: Four-Level Fallback + Explaining “Why It Does Not Work” Clearly (This IP Is Judged a Bot)</h3>
<p>The repo's youtube.py prefers third-party sites (ytdown / downr) and only falls back to the official YouTube class,<br>which requires running the player JS in full via jsinterp.py + botguard — unrealistic in the app.</p>
<p>Implemented here is <strong>direct connection to YouTube's own InnerTube API</strong>, trying 7 clients at once:</p>
<figure class="code"><figcaption>text</figcaption><pre><code>ANDROID_VR / IOS / TVHTML5 / ANDROID / WEB / MWEB / WEB_EMBEDDED_PLAYER
POST https://www.youtube.com/youtubei/v1/player?key=&lt;INNERTUBE_API_KEY&gt;
--&gt; entries with a url in streamingData.formats[]/adaptiveFormats[] are direct links (sig/n already included, no further decryption)</code></pre></figure>
<p>Three-level fallback: (1) InnerTube multi-client (2) web ytInitialPlayerResponse (brace-matching parse)<br>(3) third-party sites (ytdown.to / downr.org). Audio tracks are not listed as separate candidates; video-only ones are labeled “no audio track”.</p>
<p><strong>The real conclusion measured on this device</strong> (not a code problem):</p>
<div class="table-wrap"><table><thead><tr><th>Client</th><th>Response</th></tr></thead><tbody><tr><td>ANDROID_VR</td><td>LOGIN_REQUIRED:Sign in to confirm you're not a bot</td></tr><tr><td>TVHTML5</td><td>LOGIN_REQUIRED: same as above</td></tr><tr><td>IOS / ANDROID</td><td>HTTP 400 Precondition check failed</td></tr><tr><td>WEB</td><td>UNPLAYABLE:Video unavailable</td></tr><tr><td>MWEB</td><td>UNPLAYABLE:The page needs to be reloaded</td></tr><tr><td>Web ytInitialPlayerResponse</td><td>status=OK, but streamingData has only serverAbrStreamingUrl (SABR), <strong>not a single direct link</strong></td></tr><tr><td>ytdown.to</td><td>HTTP 403 (Cloudflare blocks this egress IP)</td></tr><tr><td>downr.org</td><td>action_forbidden</td></tr></tbody></table></div>
<p>This device's egress IP is judged a bot by YouTube; and in 2025 the Web side fully switched to <strong>SABR + PO Token</strong>,<br>adaptiveFormats no longer issuing url at all. So the app tells the user explicitly:</p>
<figure class="code"><figcaption>text</figcaption><pre><code>YouTube parsing failed: ANDROID_VR=LOGIN_REQUIRED(...) | ... | web=no direct link (SABR/PO Token needed) | ...
If it says "Sign in to confirm you're not a bot", the current network IP is judged a bot by YouTube; try another network.</code></pre></figure>
<p><strong>On an unflagged home broadband IP, this chain would produce direct links directly</strong> (the code path is working and each response structure was verified item by item).</p>
<h3>5. An Old Bug Fixed Along the Way (Important)</h3>
<p>In LocalProxy.rewriteM3u8(), lines were joined with an escaped backslash-n in append — in Java that equals <br><strong>a literal backslash + n</strong>, not a newline. In other words: <strong>the m3u8-rewriting path had always been broken</strong>,<br>It just never came up, because every playable source before was “no Referer needed, hls.js pulls the CDN directly”.<br>After fixing it to a real newline:</p>
<figure class="code"><figcaption>text</figcaption><pre><code>Youku fetches m3u8 via proxy -&gt; len=3819 / newlines=14 (segments rewritten to 127.0.0.1 proxy URLs)
First segment -&gt; HTTP 206</code></pre></figure>
<p>Also added to LocalProxy:</p>
<ul><li>/pl/&lt;id&gt;.m3u8: registers “a string of bare .ts URLs” as a playlist (for sources without m3u8 like iQIYI/Tencent);</li><li>Responses uniformly carry Connection: close (one connection handles one request, avoiding browser reuse hitting a closed socket);</li><li>Access-Control-Expose-Headers: Content-Range, ... (some engines stuck at readyState=0 when they cannot read Content-Range).</li></ul>
<h3>6. Sniffer Gained Network-Layer Stream Capture</h3>
<p>The hidden WebView previously relied only on injected JS to find video/source/og:video. Now added: <br>WebViewClient.shouldInterceptRequest,<strong>media requests the page itself makes can also be captured</strong>:</p>
<ul><li>GET only (YouTube's SABR serverAbrStreamingUrl is POST; useless even if captured, so skipped outright);</li><li>Collected only on hitting .m3u8/.mp4/.flv/.mpd/.m4s/videoplayback/format=mp4.</li></ul>
<p>Measured: <a href="https://www.qq.com/" target="_blank" rel="noopener">https://www.qq.com/</a> — even pages like this with no video in the DOM yield 1 candidate from the network layer.</p>
<h3>7. Complete Real-Device Results This Round</h3>
<div class="table-wrap"><table><thead><tr><th>Platform</th><th>Parse</th><th>Playback</th><th>Download</th></tr></thead><tbody><tr><td>iQIYI</td><td>1 result in 2s (720P)</td><td>1280x536 normal</td><td>49.6 MB 100%</td></tr><tr><td>Youku</td><td>4 results in 2s (up to 1080P)</td><td>1920px normal</td><td>Segments via proxy normal</td></tr><tr><td>Tencent</td><td>1 result in 5s (HD)</td><td>CDN throttled to 1KB/s; startup must wait</td><td>Same as left</td></tr><tr><td>YouTube</td><td>Egress IP judged a bot (works on another network)</td><td>-</td><td>-</td></tr><tr><td>Bilibili BV/av</td><td>Pass</td><td>1280px normal</td><td>Verified last round</td></tr><tr><td>Generic web pages</td><td>og:video / video tag / network layer</td><td>Pass</td><td>Pass</td></tr><tr><td>All kinds of direct links</td><td>Extension check, direct output</td><td>Pass</td><td>Pass</td></tr></tbody></table></div>
<h3>8. Added/Changed Files</h3>
<figure class="code"><figcaption>text</figcaption><pre><code>extract/Youku.java      Youku official ups chain
extract/IQiyi.java      Java version of iqiyi.py's md5 signing algorithm
extract/Tencent.java    getinfo (platform=11/10801) + mirror probing
extract/YouTube.java    InnerTube 7 clients + web + third-party fallback
core/Digest.java        md5 hex helper
core/LocalProxy.java    /pl self-built playlist + newline fix + connection/header hardening
core/Http.java          Youku/iQIYI/Tencent/YouTube/Kuaishou use desktop UA
extract/Extractor.java  routing for the four platforms (failures do not silently degrade; the platform's own error is thrown)
ui/WebActivity.java     shouldInterceptRequest network-layer stream capture
assets/app.js           onEnded / startAutoNext / cancelAutoNext / playNextNow / toggleAutoNext
assets/index.html       #pnext countdown overlay + #pauto auto-next toggle</code></pre></figure>
<hr>
<h2>26. Round 15: Bilibili 1080P Login State + Porting 11 More Sites</h2>
<h3>1. Bilibili 1080P: The Key to Getting It Is “fnval=1”</h3>
<p>Last round's barrier was “Bilibili 1080P+ is DASH-only (audio/video separate); you must write your own mp4 muxer”.<br>This round first did <strong>the part obtainable without muxing</strong>:</p>
<figure class="code"><figcaption>text</figcaption><pre><code>GET https://api.bilibili.com/x/player/playurl
    ?fnval=1&amp;fourk=1&amp;qn=120&amp;cid=&lt;cid&gt;&amp;bvid=&lt;bvid&gt;
    Cookie: SESSDATA=xxx</code></pre></figure>
<ul><li>fnval=1 asks for <strong>durl (audio+video combined)</strong>, directly playable and downloadable — completely bypassing the muxer;</li><li>qn=120 means “give the highest you can”; Bilibili <strong>downgrades automatically</strong> by account permissions, and data.quality in the response is the real quality;</li><li>logged out, measured only <strong>64(720P)</strong>, consistent with the comment in the repo's BilibiliVideoClient;</li><li>only with SESSDATA does it release 80 (1080P) / 112 / 116 / 120.</li></ul>
<p>The app now <strong>shows the real quality</strong> (no longer a generic hls); quality-code mapping:</p>
<figure class="code"><figcaption>text</figcaption><pre><code>6=240P  16=360P  32=480P  64=720P  74=720P60
80=1080P  112=1080P+  116=1080P60  120=4K  125=HDR  126=Dolby Vision</code></pre></figure>
<p>If some quality is DASH-only, it prompts explicitly:</p>
<figure class="code"><figcaption>text</figcaption><pre><code>This Bilibili quality is DASH-only (1080P+) — separate video/audio streams that need muxing. Fill in SESSDATA to unlock the combined 1080P stream.</code></pre></figure>
<h3>2. SESSDATA Entry (Stored Only on This Device)</h3>
<p>That input box on the “Direct Link” page now:</p>
<ul><li>Writes to localStorage as you type (key = pk_sessdata) and refills automatically next open;</li><li>Is sent as a Cookie only on download/proxy requests, uploaded nowhere;</li><li>Measured: even a fake SESSDATA=test123 runs the whole chain normally (Bilibili just withholds HD); it does not break parsing.</li></ul>
<p>Real-device test (logged out): parsed 1 result, label <strong>720P</strong>, playback 1280px normal; with a fake cookie, still 720P and the cookie field is passed through correctly.</p>
<p><strong>1080P needs your own account's SESSDATA to verify</strong>: fill it into the input box and parse the same BV again; <br>if the label changes from 720P to 1080P it works; if the content itself is 1080P+ / 4K, it hits the DASH prompt above.</p>
<h3>3. A “All Errors Swallowed” Bug Fixed Along the Way</h3>
<p>On parse failure WebActivity called back JS onError(...), but <strong>app.js never had an onError function</strong>.<br>So every platform parse failure was <strong>silent</strong>: the UI stuck at “Parsing…”, looking to the user like “no response at all”.<br>Now added; on failure the backend's original text is shown directly in the candidate box, e.g.:</p>
<figure class="code"><figcaption>text</figcaption><pre><code>Parse failed: YouTube parsing failed: ANDROID_VR=Failed to connect to www.youtube.com/157.240.7.20:443
| IOS=no data | TVHTML5=LOGIN_REQUIRED(Sign in to confirm you're not a bot) | WEB=UNPLAYABLE(Video unavailable) | ...</code></pre></figure>
<h3>4. 11 New Sites (All Verified on a Real Device)</h3>
<p>Site-selection criteria: <strong>no WASM / Node / DRM needed; one GET or POST yields a direct link</strong>.<br>The process was “get the Python reference implementation working on the device first → translate to Java → regress in the APK”, and <br>test URLs came straight from the samples prepared for each client in the repo's scripts/daily_check_videodl.py.</p>
<div class="table-wrap"><table><thead><tr><th>Site</th><th>Algorithm notes</th><th>Parse</th><th>Playback test</th></tr></thead><tbody><tr><td><strong>AcFun</strong></td><td>The page's window.pageInfo is a <strong>chained assignment</strong>, so cut once more at the first =; then take the m3u8 in currentVideoInfo.ksPlayJson</td><td>1 result</td><td>1080x1920 pass, download 100%</td></tr><tr><td><strong>Haokan Video</strong></td><td>haokan.baidu.com/v?_format=json&amp;vid= → clarityUrl[] take the largest by size</td><td>1 result</td><td>762x422 pass</td></tr><tr><td><strong>WeSing</strong></td><td>Page window.__DATA__ → detail.playurl_video</td><td>1 result</td><td>Pass</td></tr><tr><td><strong>Huya</strong></td><td>liveapi.huya.com/moment/getMomentContent?videoId= → definitions[] sorted by resolution</td><td>3 tiers</td><td>1080x1920 pass</td></tr><tr><td><strong>Pear Video</strong></td><td>videoStatus.jsp gives a preview; the <strong>timestamp in the path must be replaced with cont-id-</strong> to get the real video</td><td>1 result</td><td>406x720 pass</td></tr><tr><td><strong>Zhihu</strong></td><td>www.zhihu.com/api/v4/zvideos/id → video.playlist, take the highest quality</td><td>1 result</td><td>Pass</td></tr><tr><td><strong>Pipixia</strong></td><td>After the short-link redirect, take RENDER_DATA (<strong>URL-encoded JSON</strong>)</td><td>1 result</td><td>Pass</td></tr><tr><td><strong>CCTV</strong></td><td>Dig videoCenterId from the page → vc=md5(tsp+2049+salt+uid) → getHttpVideoInfo.do → hls_url</td><td>1 result</td><td>480x270 pass</td></tr><tr><td><strong>Weibo</strong></td><td>Two routes: ids with a colon go via h5.video.weibo.com/api/component; otherwise via m.weibo.cn/statuses/show</td><td>1 result</td><td>1920x1080 pass, download 100%</td></tr><tr><td><strong>6.cn</strong></td><td>v.6.cn/coop/mobile/index.php?padapi=minivideo-watchVideo.php&amp;vid= → content.playurl</td><td>1 result</td><td>Pass</td></tr><tr><td><strong>Weishi</strong></td><td>Page window.Vise.initState → feedsList[0].videoSpecUrls sorted by quality</td><td>1 result</td><td>Pass</td></tr></tbody></table></div>
<p>11 sites<strong>parsed successfully one by one</strong> (about 2 seconds each); 6 also got playback verification and 2 full-download verification.</p>
<p>Two implementation pitfalls noted for reference:</p>
<ul><li><strong>Percent-decoding must not lazily use URLDecoder</strong>: Java's URLDecoder.decode turns plus signs into spaces, and Pipixia's RENDER_DATA JSON breaks if it contains a plus, so I wrote a decoder handling only %XX;</li><li><strong>Huya's width/height are reversed</strong> (portrait video width=1080 / height=1920); the label must use min(width,height) for the “how many P”.</li></ul>
<h3>5. These Did Not Work on This Device (Recorded Honestly)</h3>
<div class="table-wrap"><table><thead><tr><th>Site</th><th>Result</th><th>Reason</th></tr></thead><tbody><tr><td>Xinpianchang</td><td>HTTP 403</td><td>The site rejects non-browser requests outright</td></tr><tr><td>Sohu Video</td><td>No videoInfo in the page</td><td>Page structure changed; the repo's regex is outdated</td></tr><tr><td>Mango TV</td><td>Home page yielded no /b/cid/vid.html</td><td>Page is now JS-rendered</td></tr><tr><td>1905.com</td><td>HTTP 403</td><td>Same as above</td></tr><tr><td>Xigua Video / Xiaohongshu / TED / Douyin (web)</td><td>Already dead in the repo's daily report</td><td>Upstream does not work either</td></tr></tbody></table></div>
<p>If needed, next round can tackle these specifically (most likely needing their app APIs or a login state).</p>
<h3>6. Files</h3>
<figure class="code"><figcaption>text</figcaption><pre><code>extract/MoreSites.java  11 site parsers + routing (610 lines, fits in one file)
extract/Extractor.java  MoreSites wired into routing; Bilibili fnval=1&amp;qn=120 + qn name mapping
assets/app.js           new onError (errors no longer silent) + initSessdata (remembers SESSDATA)
assets/index.html       hint text updated; SESSDATA input box</code></pre></figure>
<hr>
<h2>27. Checking: The “Official Parse” in the Screenshot Unlocks VIP Episodes — Does Our Algorithm?</h2>
<p><strong>Conclusion: no, and this is not an algorithm problem.</strong></p>
<h3>1. First, iQiyi's Server in Its Own Words</h3>
<p>A controlled experiment with Yi Ou Chun (albumId 8582873758311901): same API, same signatures, only tvid changed:</p>
<div class="table-wrap"><table><thead><tr><th>Episode</th><th>is_vip</th><th>Response</th></tr></thead><tbody><tr><td>EP1</td><td>false</td><td>code=A00000, program.video has 4 tiers, the bid=500 m3u8 is 408 KB, normal</td></tr><tr><td>EP11 / EP16 / EP17</td><td>true</td><td>code=A00000,<strong>program.video tiers = 0</strong></td></tr></tbody></table></div>
<p>Raw response for a VIP episode (excerpt):</p>
<figure class="code"><figcaption>text</figcaption><pre><code>{"data": {
  "st": 110,
  "boss_ts": {
    "previewTime": 6, "previewType": "1",
    "code": "Q00505",
    "msg": "Not logged in: preview authentication failed, not allowed",
    "chargeInfo": {"chargeStatus": 1, "vipContentTypeV2": [-1], ...}
  },
  "ctl": {"boss_not_pass": true, "uid": "", "vf": "...", ...},
  "aid": 8582873758311901, "tvid": 7658778705095400, ...
}}</code></pre></figure>
<p>In other words: <strong>iQiyi's server would rather return no program than issue a single segment</strong>.<br><code>boss_not_pass: true</code> and <code>chargeStatus: 1</code> mean “Boss billing authentication failed”.<br>This is not something signatures/encryption can bypass — signatures only decide “is the client legitimate”,<br>while the gate here is “<strong>has this account paid”</strong>".</p>
<h3>2. Every Client-Side Route I Could Try, I Tried; All 0 Tiers</h3>
<div class="table-wrap"><table><thead><tr><th>Attempt</th><th>Result</th></tr></thead><tbody><tr><td>bid=800 / 600 / 500 / 200</td><td>program.video = 0</td></tr><tr><td>ori=pcw / h5 / app</td><td>program.video = 0</td></tr><tr><td>qd_v=a1 / 2</td><td>A00001 (parameter validation failed)</td></tr><tr><td>Back to the old mobile API cache.m.iqiyi.com/tmts/&lt;tvid&gt;/&lt;vid&gt;/</td><td>A00001,vidl = 0</td></tr><tr><td>Adding dfp / changing the k_ft mask</td><td>program.video = 0</td></tr></tbody></table></div>
<p>(Side note: bid is really just a “preference”; one request lists every tier the account can get,<br>so one request is enough for us — no need to loop over bid.)</p>
<h3>3. So How Does That Button in the Screenshot Do It?</h3>
<p>“Official Parse” sitting next to “Parse & Play” on the toolbar is the classic <strong>browser parsing plugin / aggregated parsing service</strong>. It either:</p>
<ol><li><strong>Requests with the member Cookie already logged in in the browser</strong> (equivalent to the person watching); or</li><li>The server holds <strong>its own member/business account</strong>, fetches the stream with that account after you submit a link, and forwards it.</li></ol>
<p>Option 2 is the usual “all-web VIP parsing” approach — that is <strong>account sharing</strong>, not an algorithm. <br>Our app does not have, and should not bundle, someone else's account.</p>
<h3>4. What This Round Actually Added</h3>
<p>The client cannot bypass it, but “making your own member account usable” must be done right:</p>
<ol><li><strong>Precise errors</strong>: it used to only say “no program in iQiyi's response”; now it carries the server's own words out:</li></ol>
<p>iQiyi: this episode is member content [Q00505] Not logged in: preview authentication failed, not allowed.<br>iQiyi's server directly refuses to issue segments; fill in a member Cookie (including P00001) and retry; without membership you can only watch free episodes.</p>
<ol><li><strong>Cookie input box became a generic “Member Cookie”</strong>: it used to say only Bilibili SESSDATA; now it states “for iQiyi, fill in the full Cookie including P00001”. It is <strong>passed through verbatim</strong> into iQiyi requests (Http.getText(url, referer, cookie) all the way to cache.video.iqiyi.com/dash), so a member Cookie takes effect as soon as it is filled in.</li></ol>
<p>To get it on PC: log in to iQiyi → F12 → Application → Cookies → iqiyi.com → copy the whole string containing P00001<br> (usually also P00003, QC005).</p>
<ol><li><strong>Bilibili bangumi likewise</strong>: premium-member episodes now carry the API's message verbatim into the error, instead of a generic “premium membership required”.</li><li>Cookies are still stored only in local localStorage and sent only with requests.</li></ol>
<h3>5. Real-Device Verification</h3>
<figure class="code"><figcaption>text</figcaption><pre><code>[VIP episode] Yi Ou Chun EP16  candidates=0
   Hint: iQiyi: this episode is member content [Q00505] Not logged in: preview authentication failed, not allowed.
         iQiyi's server directly refuses to issue segments; fill in a member Cookie (including P00001) and retry; without membership you can only watch free episodes.
[Free episode] Yi Ou Chun EP1   candidates=1  [720P/ts]   playback OK 1280px 1.9s
[Regression]   Bilibili BV1GJ411x7h7  candidates=1 [720P/mp4]
[Regression]   Youku 4 tiers [1080P/720P/486P/360P]</code></pre></figure>
<p><strong>With iQiyi membership</strong>: fill the Cookie into the input box and parse EP16 again; if tiers appear, this chain works for members.<br><strong>Without membership</strong>: this capability can only rely on collection sources (the “Search” page) — third-party site sources, unrelated to VIP.</p>
<hr>
<h2>28. Round 16: Doing Everything Doable (9 New Dedicated Parsers + Generic Sniffing Upgrade Lighting Up 7 More)</h2>
<p>This round's goal: <strong>leave login-gated Bilibili quality alone</strong>, and collect as many “direct link via pure HTTP” sites as possible.</p>
<h3>1. Generic Sniffing Upgrade: 7 Sites Lit Up at Once</h3>
<p>The old sniff only recognized “bare links with a media extension” and treated attribute sources and bare links in body text the same. Three changes:</p>
<ol><li><strong>Attribute sources no longer require an extension</strong>: @og:video@ / @\&lt;video src\&gt;@ / @\&lt;source src\&gt;@ are playback URLs the author explicitly wrote — the most trustworthy. Zuiyou's URL is @web-v01.izuiyou.com/zyvqwz/...@ (no extension) and used to be dropped.</li><li><strong>Digging the real URL out of query parameters</strong>: some sites hide the playback URL in player-iframe parameters; China Daily is the classic case —</li></ol>
<p><a href="https://v-hls.chinadaily.com.cn/playerv2/index.html?src=//v-hls.chinadaily.com.cn/stream/xxx.m3u8" target="_blank" rel="noopener">https://v-hls.chinadaily.com.cn/playerv2/index.html?src=//v-hls.chinadaily.com.cn/stream/xxx.m3u8</a></p>
<p>Now candidate URLs' queries are split open to find media-pointing values under keys like @src= / url= / video= / playUrl=@ (result: 206 + @application/vnd.apple.mpegurl@).</p>
<ol><li><strong>Protocol-relative links added</strong> (@//host/xxx.m3u8@) and the flv extension.</li></ol>
<p>One change, <strong>with no site-specific code at all</strong>, lit up:</p>
<div class="table-wrap"><table><thead><tr><th>Site</th><th>URL obtained</th></tr></thead><tbody><tr><td>China Daily</td><td>HLS, playback 608x1080</td></tr><tr><td>Huanqiu</td><td>mp4</td></tr><tr><td>People's Daily Online</td><td>mp4, playback 1920x1080</td></tr><tr><td>NetEase News</td><td>HLS</td></tr><tr><td>Xinhuanet</td><td>mp4</td></tr><tr><td>Oasis (Sina)</td><td>mp4 720P ×2</td></tr><tr><td>Eyepetizer</td><td>mp4 ×2</td></tr></tbody></table></div>
<h3>2. 9 New Dedicated Parsers (All Verified on a Real Device)</h3>
<div class="table-wrap"><table><thead><tr><th>Site</th><th>Algorithm notes</th><th>Parse</th><th>Playback</th><th>Download</th></tr></thead><tbody><tr><td><strong>Zuiyou</strong></td><td>POST @detail_h5@ JSON → @data.post.videos[imgs[0].id].url@</td><td>1</td><td>540x960</td><td>100%</td></tr><tr><td><strong>Yinyuetai</strong></td><td>@video-api.yinyuetai.com/video/get@ → @fullClip.urls@ sorted by display (MP3 last)</td><td>1</td><td>Pass</td><td></td></tr><tr><td><strong>Mango TV</strong></td><td>tk2 = <strong>reversed base64</strong> (pure string operations, no WASM needed) → @player/video@ for pm2 → @getSource@ → <strong>one more hop to /atcl (it returns JSON; the real URL is in info)</strong></td><td>1</td><td>1278x720</td><td>100%</td></tr><tr><td><strong>Du Xiaoshi</strong></td><td>@quanmin.hao222.com/wise/growth/api/sv/immerse@ → @clarityUrl@, take the largest</td><td>1</td><td>Pass</td><td></td></tr><tr><td><strong>CCtalk</strong></td><td>@webapi/content/v1.1/video/detail@ → @data.videoUrl@</td><td>1</td><td>Pass</td><td></td></tr><tr><td><strong>Xuexi Qiangguo</strong></td><td>@boot-source.xuexi.cn/data/app/\&lt;id\&gt;.js@ → strip JSONP shell → @sub_items[].videos[0].video_storage_info@</td><td><strong>13</strong></td><td>Pass</td><td></td></tr><tr><td><strong>Kugou MV</strong></td><td>signature = @md5(salt + sorted k=v joined + salt)@ → @data.play[*].downurl@</td><td>1</td><td>1920x1080</td><td></td></tr><tr><td><strong>NetEase Open Courses</strong></td><td>@c.open.163.com/open/mob/movie/list.do?plid=@ → parses a whole course</td><td><strong>4</strong></td><td>1280x720</td><td>100%</td></tr><tr><td><strong>Sina Video</strong></td><td>The official h5play route itself returns 400 now; switched to @api.ivideo.sina.com.cn/public/video/play@</td><td>1</td><td>592x480</td><td></td></tr></tbody></table></div>
<p>Process as usual: <strong>get the Python reference implementation working on the device first → translate to Java → regress in the APK</strong>.</p>
<h3>3. Coverage Change</h3>
<figure class="code"><figcaption>text</figcaption><pre><code>Site clients:  18  →  27 dedicated + 7 generic sniffing = 34/70      (unimplemented 52 → 36)
Aggregator parsing:     0  →   0/37
Engine capabilities:     5  →   5/16</code></pre></figure>
<h3>4. Explicitly “Not Doing / Cannot Do” This Round (Also in AUDIT.md Section 6)</h3>
<p><strong>Doable but low value for effort (left for next round)</strong></p>
<ul><li>CCTV News: get item_id → fetch base64 → decode JSON; feasible, medium effort</li><li>LeTV: ror bit operations for timekey + upload-style decryption; the site is half-dead</li><li>Meipai: custom sig (md5 result with adjacent pairs swapped); feasible but low payoff</li><li>56.com: the API works but only returns a Sohu playback-page URL, needing one more hop; site half-dead</li></ul>
<p><strong>Cannot do / cannot verify on this device</strong></p>
<ul><li>Baidu Tieba / Ku6 / 1905 / Xinpianchang: sites return 403; need a browser fingerprint or login state</li><li>Sohu / Kankan News: page structure changed; the repo's field extraction is outdated</li><li>Ming Pao: DNS unreachable from this device</li><li>Pipigaoxiao: the page is now a JS shell with no RENDER_DATA</li><li>Xiaohongshu / Xigua Video / Dongchedi / TED / Kakao / Beacon: <strong>already dead in the upstream daily report</strong></li><li>21 overseas sites: unreachable on this network; writing them could not be verified</li></ul>
<p><strong>Large effort (not recommended to touch now)</strong></p>
<ul><li>Widevine DRM decryption (only Player.pl / Witty TV need it)</li><li>Browser automation (WebView already covers half of it)</li><li>JS/WASM execution engine</li><li>DASH audio/video muxing + MP4 packaging (the Bilibili-quality case is excluded; remaining need is not urgent)</li><li>37 third-party aggregator parsers (stability completely out of our control)</li></ul>
<h3>5. Files</h3>
<figure class="code"><figcaption>text</figcaption><pre><code>extract/Extractor.java      generic sniffing upgrade: attribute sources exempt from extension + query media digging + protocol-relative links
extract/MoreSites.java      9 more sites appended (12–20) + routing + enc/post/firstUrl helpers
AUDIT.md                    coverage and per-item reasons for the remaining 36 updated</code></pre></figure>
<hr>
<h2>29. Round 17: Sites Completed + 37 Aggregator Fallbacks + Watch History + Skip Intro/Outro</h2>
<h3>1. 3 More Sites (30 Dedicated + 7 Generic = 37/70)</h3>
<div class="table-wrap"><table><thead><tr><th>Site</th><th>Algorithm notes</th><th>Parse</th><th>Playback</th></tr></thead><tbody><tr><td><strong>CCTV News</strong></td><td>EMAS gateway signature: parameters sorted by key name → md5 → <strong>HMAC-SHA256(key=emasgatewayh5)</strong> → three x-emas-gw-* headers; the response is <strong>base64 JSON</strong></td><td>1 HLS result</td><td>1920px pass</td></tr><tr><td><strong>Meipai</strong></td><td>sig = parameter values sorted and joined + two salts + sigTime → md5 → <strong>adjacent characters swapped in pairs</strong></td><td>1 result</td><td>720px pass</td></tr><tr><td><strong>56.com</strong></td><td>Page var videoInfo → only returns a Sohu playback page; <strong>finally rescued by the aggregator fallback</strong></td><td>2 results (aggregator/vget)</td><td>960px pass</td></tr></tbody></table></div>
<p>CCTV News' signature has a pitfall worth recording: upstream,<br>@&amp;@.join(["&amp;&amp;", appKey, md5, ts, api, ver, "&amp;&amp;&amp;&amp;"]),<br>when expanded, <strong>starts with 3 &amp; and ends with 5 &amp;</strong>. I first wrote 4 &amp; at the start, and the API simply never returned a response,<br>with error messages giving no hint it was a signature problem. Places like this can only be guaranteed by “copy the formula + align character by character”.</p>
<h3>2. All 37 Aggregator Parsers Registered (Fallback)</h3>
<p>Corresponding to the repo <code>modules/common/</code>'s 37 clients. <strong>Their business code is not rewritten one by one</strong>; instead the commonality is extracted:</p>
<figure class="code"><figcaption>text</figcaption><pre><code>Table = {name, method, URL, parameter name, parameter style (query/form/json)}
Scanner = unescape \\/ \\u002F in the response, then fish out every playable URL</code></pre></figure>
<p>Why this works: these services' response field names are all over the place (@video_url@ / @url@ / @resource_url@ / @playUrl@ …),<br>but <strong>the direct link itself is always http...mp4 / m3u8</strong>, so their schemas do not need to be understood.</p>
<p><strong>Concurrency + total budget</strong>: firing all 37 at once is too slow, so they run 6 at a time, first result wins, giving up at 14 seconds. <br>Verified-working ones are sorted to the front of the table (hit in the first wave).</p>
<p>Measured on this network (target = Bilibili BV1GJ411x7h7):</p>
<div class="table-wrap"><table><thead><tr><th>Status</th><th>Count</th><th>Examples</th></tr></thead><tbody><tr><td><strong>Working</strong></td><td>6</td><td>kit9, longzhu, anyfetcher, xiaolvfang, qzxdptools, gvvip</td></tr><tr><td>403 / 405 / 500</td><td>9</td><td>mizhi, snapany, qzxdptools (no header), apicx, vthreads, bv, xiazaitool…</td></tr><tr><td>Needs a signing key (RSA two-hop)</td><td>4</td><td>gv, kedou, odown, ray</td></tr><tr><td>Needs a browser / JS guard</td><td>5</td><td>kukutool(_guard), pv, videofk, veedmate, snapwc</td></tr><tr><td>Site down / API changed</td><td>13</td><td>jisuyun (unreachable), qingqiu, kuleu, nologo (missing signature), wzjun, xcvts (apikey expired)…</td></tr></tbody></table></div>
<p><strong>The other 31 all stay in the table</strong>: API URLs and parameter names are all there; if a service recovers or the link type changes (e.g. Douyin), it takes effect automatically <br>with no code changes. This also gives sites like 56.com, which only provide a playback page themselves, a chance to be rescued.</p>
<h3>3. Watch History (Continue Watching)</h3>
<ul><li>During playback, progress is saved <strong>every 5 seconds</strong>; closing the player, switching episodes, and finishing all record it;</li><li>the top of the home page gained a horizontal card strip: show title + episode name + @12:34 / 45:00@ + progress bar, up to 12 entries;</li><li>tapping a card: if still in the same show, jump straight to that episode; otherwise <strong>refetch details → auto-jump to that episode → auto-seek to the last second</strong> (seek on @loadedmetadata@, with a “Seeked to 12:34” gesture hint);</li><li>an episode watched past 90% counts as finished, and <strong>both the episode list and player sidebar check it ✓</strong>;</li><li>Records carry @site@ / @id@, so leaving for another show and coming back still resumes in one tap; “Clear” is in the top-right.</li></ul>
<h3>4. Skip Intro / Outro</h3>
<p>A “Skip” button was added to the player bottom bar (highlighted when set); in the panel:</p>
<ul><li><strong>Toggle</strong>: turning it off means no intervention at all;</li><li><strong>Intro</strong>: auto-seek to that second on start (only once, with a gesture hint at the moment of the jump);</li><li><strong>Outro</strong>: when remaining time drops below that many seconds, <strong>treat it as finished</strong> → combined with auto-next, that is “seamless automatic next episode”;</li><li>next to each input box is a “<strong>Use current progress</strong>” button: intro takes @currentTime@, outro takes @duration - currentTime@; tap it when the intro just ended / outro just started, no manual math;</li><li><strong>Save (this show only)</strong> and <strong>Save as default</strong> are two options: the former applies only to the current show (stored in @per[show title]@), the latter is the global default. Reading prefers this show's setting, falling back to the default.</li></ul>
<h3>5. Two Things Fixed Along the Way</h3>
<ol><li><strong>False positives</strong>: last round, to let “extensionless URLs” through (the Zuiyou kind), attribute sources were all waved through; as a result YouTube's @og:video@ (actually an @/embed/xxx@ playback page) was collected as media. Now split: @&lt;video src&gt;@ / @&lt;source src&gt;@ are extension-exempt (they are media elements; the URL is certainly media), while @og:video@ must still carry a media extension — because og:video often gives a playback page/iframe.</li><li><strong>Timeouts</strong>: poisoned domains (YouTube now resolves to a Facebook IP) used to drag one parse to <strong>over 90 seconds</strong>. Http default timeouts are now tightened to 8s/20s, YouTube's 7 clients get an 18-second total budget, and the aggregator fallback 14 seconds. Measured: platform parsing 1–3 seconds, pure web sniffing 1 second, full failure path 15 seconds.</li></ol>
<h3>6. Real-Device Verification Summary</h3>
<figure class="code"><figcaption>text</figcaption><pre><code>[OK] CCTV News        candidates=1 [CCTV News|HLS]        playback OK 1920px
[OK] Meipai           candidates=1 [Meipai|direct/mp4]      playback OK 720px
[OK] 56.com           candidates=2 [aggregator/vget|direct/mp4] playback OK 960px
[OK] Eyepetizer/Huanqiu/Oasis/NetEase News/Xinhuanet (generic sniffing)  1–2 each
[OK] Mango TV/iQIYI/AcFun/Weibo/Bilibili/Youku (regression)     1–4 each
[OK] Watch history    card rendering / check ✓ / clear all normal
[OK] Skip intro/outro per-show save + global default + button highlight all normal
[--] No-video page    “could not parse” within 15 seconds (no more infinite spinning)</code></pre></figure>
<h3>7. Files</h3>
<figure class="code"><figcaption>text</figcaption><pre><code>extract/CommonParsers.java  table of 37 aggregator parsers + concurrent fallback + generic response scanner
extract/MoreSites.java      CCTV News (21) / Meipai (22) / 56.com (23) appended
extract/Extractor.java      aggregator fallback wired in + sniffing false-positive fix (og:video must carry an extension)
extract/YouTube.java        18-second total budget for the 7 clients
core/Http.java              default timeouts 15s/30s → 8s/20s
assets/app.js               watch history + skip intro/outro + watched checkmarks
assets/index.html           continue-watching strip + skip panel + related styles
AUDIT.md                    coverage 37/70, number of working aggregator fallbacks</code></pre></figure>
<hr>
<h2>30. Fix: “Episodes” Untappable in Portrait</h2>
<p><strong>Symptom</strong>: the “Episodes” button in the portrait player bottom bar disappeared / could not be tapped.</p>
<p><strong>Cause</strong> (measured data): last round added “Auto-next” and “Skip” to the bottom bar,<br>squeezing 8 buttons into one row:</p>
<figure class="code"><figcaption>text</figcaption><pre><code>Viewport width = 453   bottom bar width = 421   bottom bar scrollWidth = 466
Previous [16-75] Pause [81-129] Next [135-194] 1.0x [206-255]
Auto-next [261-309] Skip [315-363] Quality [369-428] Episodes [434-482]  ← beyond viewport 453</code></pre></figure>
<p>“Episodes”' right edge, 482 &gt; viewport 453, was squeezed off-screen, hence untappable (@vis:false@).</p>
<p><strong>Fix</strong>: split the bottom bar into two rows, both allowed to wrap as a fallback.</p>
<figure class="code"><figcaption>text</figcaption><pre><code>Row 1: Previous / Play-Pause / Next / (spring) / Speed
Row 2: Auto-next / Skip / Quality / Episodes</code></pre></figure>
<p><strong>Measured after the fix</strong>:</p>
<figure class="code"><figcaption>text</figcaption><pre><code>Bottom bar: rowW=421 scrollWidth=421 (no longer overflowing)
Row 2: Auto-next [16-62] Skip [68-114] Quality [120-177] Episodes [183-229], all vis=true, overflow=false
Out-of-bounds check: portrait [] / landscape [] (all ptop+prow+prow2 buttons inside the viewport)
Real series: Xian Ni, 1 source / 159 episodes -&gt; sidebar 159 entries, episode panel 335x941 opens/closes normally</code></pre></figure>
<p>As an aside: this also closes out last round's lesson — <strong>the player bottom bar is the easiest place on mobile to overflow</strong>,<br>; before adding more buttons, measure @scrollWidth vs @innerWidth@ first.</p>
<hr>
<h2>31. Round 18: Single-Row Bottom Bar + Renamed to ZY Video + Icon + Center Play Button Redone</h2>
<h3>1. Bottom Bar Back to One Row, Transport Keys Become Symbols</h3>
<p>Last round split it into two rows to fit 8 text buttons, which was indeed ugly. This round's trade-off:</p>
<ul><li><strong>The three transport keys use SVG symbols</strong>: Previous / Play-Pause / Next, width down from ~60px to 42px;</li><li><strong>The “Single-bitrate” button is gone</strong>: its function (quality + line switching) <strong>moved into the “Episodes” panel</strong>, with a “Quality/Lines” entry at the right of the panel title — capability intact, bottom bar cleared;</li><li>4 capsules remain: @1.0x@ / Auto-next / Skip / Episodes.</li></ul>
<p>Measured (viewport 453px):</p>
<figure class="code"><figcaption>text</figcaption><pre><code>Bottom bar: rowW=421  scrollW=421 (no overflow)
All 7 controls vis=true
Episode panel: 159 entries, “Quality/Lines” entry visible; tapping in shows line switching (360/Quantum/Modu, 159 episodes each)</code></pre></figure>
<h3>2. Center Play Button Redone (Glass Texture)</h3>
<p>It used to be “a dark circle + a text ▶”, with wrong font weight and center, looking cheap. Now:</p>
<ul><li>Drawn with <strong>SVG</strong> (rounded-corner triangle, optically centered in its coordinate system, shifted 4px right), no more text symbols;</li><li>Glass texture: @radial-gradient@ highlight + @backdrop-filter: blur(14px) saturate(150%)@</li><ul><li>1px white outline + 6px soft outer glow + @inset@ top/bottom inner shadows (bright line on top, darkened at bottom);</li></ul><li>All four states are independent SVG layers switched by class: @play@ / @pause@ / @wait@ (spinner) / @err@ (red exclamation mark);</li><li>Pressing gives a @scale(.93)@ rebound.</li></ul>
<p>Element-level renders were captured to confirm the effect (CDP @Page.captureScreenshot@ + clip, zoomed 3x).</p>
<h3>3. Rename + Icon</h3>
<ul><li>App name → <strong>ZY Video</strong> (both @android:label@ and the launcher Activity's label changed);</li><li>The icon is <strong>drawn by code</strong> (pure Python writing PNG, no graphics library): rounded square + purple-to-blue diagonal gradient + top-left highlight + bottom-right shading, white ZY (strokes built from “rounded bars”), a green play badge in the bottom-right;</li><li>Produced in <strong>5 densities</strong>: mdpi 48 / hdpi 72 / xhdpi 96 / xxhdpi 144 / xxxhdpi 192, placed in @res/mipmap-*/ic_launcher.png@, with both @android:icon@ and @android:roundIcon@ in the manifest pointing to it;</li><li>The build script gained an @aapt2 compile --dir res@ step (aapt2 link's positional arguments must be compiled resources);</li><li>Output filename → <strong>ZY影视.apk</strong>.</li></ul>
<h3>4. Verification</h3>
<figure class="code"><figcaption>text</figcaption><pre><code>application-label:'ZY影视'
application-icon-160/240/320/480/640 -&gt; res/mipmap-*/ic_launcher.png (all 5 densities present)
Bottom bar scrollW=421, no overflow, all 7 controls visible
Big button: class="big play" 76x76, containing 4 SVGs
Bottom-bar play key: class="pbtn ic play", containing 2 SVGs
Episodes: opens, 159 entries, quality entry visible</code></pre></figure>
<h3>5. Files</h3>
<figure class="code"><figcaption>text</figcaption><pre><code>assets/index.html   bottom bar single row + SVG transport keys + glass play button + quality entry in the episode panel
assets/app.js       setBig()/setPlayIcon() state machines, all #pq references fault-tolerant
res/mipmap-*/        ic_launcher.png in 5 densities
AndroidManifest.xml  label=ZY影视, icon/roundIcon
abuild/build.sh      aapt2 compile resources + output renamed ZY影视.apk</code></pre></figure>
<hr>
<h2>32. Fix: Center Play Button “Red Ball + Off-Center” and the Bottom Bar's Three “Black Buttons”</h2>
<p>All three problems were reproduced and fixed, and none of the causes could be solved by “adjusting a color”.</p>
<h3>1. Why the Center Button Got Dyed into a Red Ball</h3>
<p>The previous version used @radial-gradient(...., rgba(0,0,0,.30))@ — the center was <strong>translucent black</strong>.<br>With @backdrop-filter@, it pulls up the colors of the picture behind it: over a red distribution-license screen,<br>it became a red ball, wrong at any angle.</p>
<p><strong>Changed to neutral white glass</strong>:@linear-gradient(180deg, rgba(255,255,255,.34), rgba(255,255,255,.15))@</p>
<ul><li>@backdrop-filter: blur(16px) saturate(115%)@ + @inset@ 1.5px white outline + top highlight line + bottom inner highlight.</li></ul>
<p>Now, whether what is behind it is black or red, it is a clean piece of frosted glass.</p>
<h3>2. Why the Triangle Looked Off-Center</h3>
<p>The previous version nudged it with @margin-left:4px@, pure feel. Now computed from the <strong>stroked bounding box</strong>:</p>
<figure class="code"><figcaption>text</figcaption><pre><code>Vertex x at 8.5 / 15.5  -&gt;  bounding-box midpoint exactly 12
stroke-width 2.4 expands 1.2 on each side  -&gt;  bounding box still 12
Finally only a 0.6px optical fine-tune</code></pre></figure>
<p>The triangle's three corners are rounded with @stroke-linejoin:round@, no longer hard sharp points.</p>
<h3>3. Why the Bottom Bar's Three Buttons Were “Black” (and the Side Two Empty)</h3>
<p>Two independent problems:</p>
<ol><li><strong>No visible texture</strong>: @.pbtn@'s old background was flat @rgba(255,255,255,.14)@, which over pure-black video is just a dark gray block. Now all frosted glass: translucent white gradient + 1px bright edge + @inset@ top highlight line + soft shadow, echoing the center button; the three transport keys also became <strong>circular</strong>.</li><li><strong>Previous/Next never rendered at all</strong> (the most serious): I set @.pbtn.ic svg@ to @display:none@ by default, thinking “only the play key needs icon switching”, but the SVGs inside Previous/Next had no class and were hidden by the same rule — two empty circles on screen. Changed to hide/switch only the play key's two inner layers (@#pbtn .bi@).</li></ol>
<h3>4. A Third Bug Caught Along the Way: Previous and Next Were Drawn Backwards</h3>
<p>Once display was fixed it was obvious at a glance: the first key drew “bar on the left + triangle pointing right”, which is the <strong>Next</strong> glyph.<br>The two triangles' directions were swapped; now standard ⏮ (left triangle + left bar) and ⏭ (right triangle + right bar).</p>
<h3>5. Verification</h3>
<p>I <strong>cropped the player area separately and zoomed it 3x</strong> to look (CDP @Page.captureScreenshot@ + clip),<br>because full-screen screenshots get covered by other windows:</p>
<figure class="code"><figcaption>text</figcaption><pre><code>Center button: neutral frosted glass, no dyeing, triangle centered (78x78)
Bottom-bar three keys: ⏮ / ▶ / ⏭ three circular frosted-glass buttons, icons complete, directions correct
Bottom-bar geometry: rowW=421 scrollW=421, all 7 controls visible
Episodes 159 entries, Quality/Lines entry normal</code></pre></figure>
<h3>6. Lessons</h3>
<ul><li>Translucent background + @backdrop-filter@ <strong>will always be dyed by the picture behind it</strong>; for neutrality use whites and raise opacity a little;</li><li>setting @display:none@ on a class of elements as “hidden by default” is dangerous — classless elements of the same kind get caught in the crossfire;</li><li>for things like icon direction that are “obvious at a glance”, <strong>the rendered result must be screenshotted and looked at</strong>; judging from code alone does not work.</li></ul>
<hr>
<h2>33. Round 19: The Real Undeletable-Task Bug + App Name at the Top + Global Frosted Glass</h2>
<h3>1. Why “Tencent Video.mp4” Could Not Be Deleted (Two Bugs Stacked)</h3>
<ol><li><strong>After restart, nobody resubmits tasks</strong>: @Store.save()@ writes “running/queued” uniformly as @QUEUED@, but after the app restarts <strong>nothing anywhere throws them back into the thread pool</strong> — so they sat forever at “Queued 0%”, neither running nor showing progress. Now @load()@ marks them <strong>failed (“Interrupted, can retry”)</strong>, so users can retry or delete directly.</li><li><strong>Queued tasks had no delete button at all</strong>: task-card buttons were either/or — “running/queued → Pause”, otherwise “Delete”. So a task stuck in the queue <strong>only had Pause to tap</strong>, and could never be deleted. Now <strong>the delete button exists for every state</strong>.</li></ol>
<p>Buttons measured after the fix: running = Pause/Delete/Path; failed = Retry/Delete/Path<br>That stuck task has also been cleared (the task list is currently empty).</p>
<h3>2. Top “1 source available” Changed to the App Name</h3>
<p>The top is now fixed as <strong>ZY icon + ZY Video + subtitle</strong>, no longer overwritten by “N titles / N sources available”:</p>
<ul><li>Home counts moved to the bottom line: @— Tap here to load more —   20 titles@;</li><li>Detail-page source counts moved into the detail info: @159 playable URLs · 3 sources@;</li><li>Parse errors no longer occupy the top; only a toast + content-area hint.</li></ul>
<h3>3. Global Frosted Glass</h3>
<p>Before, only player controls were glass; other pages were flat dark gray. Unified this round:</p>
<ul><li><strong>Light spots laid down first as background</strong>: frosted glass over pure black shows no effect (nothing to blur), so body gained 4 low-saturation radial gradients (purple/blue/cyan/pink, opacity .13–.34), fixed globally;</li><li><strong>The glass trio</strong>became CSS variables: @--g1/--g2@ (white gradient), @--hair@ (1px bright edge), @--blur@ (20px + 150% saturation), uniformly with @inset 0 1px 0@ top highlight + soft shadow;</li><li>Applied to: top bar, search box/dropdown, primary buttons (green, but with gloss and shadow), ghost buttons, category chips, cover cards, synopsis box, episode buttons, tags, task cards, continue-watching cards, the three sidebar panels (changed to @rgba(11,14,21,.66)@ + 26px blur), skeleton screen.</li></ul>
<h3>4. Two Small Problems Fixed Along the Way</h3>
<ul><li><strong>The player could cover the whole screen</strong>: when @show()@ switched pages with the player still open (@position:fixed;z-index:50@), it stayed on top. Now @show()@ auto-@closePlayer()@s when it detects the player open.</li><li><strong>Tapping “Continue watching” on a direct-link parse record errored</strong> (because it has no site/id). The original direct link is now stored in the record too; tapping in returns to the direct-link page and re-parses the same link automatically.</li></ul>
<h3>5. Verification</h3>
<figure class="code"><figcaption>text</figcaption><pre><code>Top: {"logo":"ZY","h1":"ZY影视","sub":"Video aggregator · Tap to play"}
Tasks: running=Pause/Delete/Path, failed=Retry/Delete/Path (delete buttons complete)
Home: 20 cards + 6 continue-watching cards (132px wide, titles correctly ellipsized)
Bottom bar: scrollW=421, no overflow
Sidebar panels: translucent + 26px blur</code></pre></figure>
<h3>6. Files</h3>
<figure class="code"><figcaption>text</figcaption><pre><code>core/Store.java        leftover queued/running tasks after restart -&gt; marked interrupted
assets/app.js          delete button visible in all states; show() auto-closes player; direct-link records resumable; count info relocated
assets/index.html      ZY icon + app name at top; global frosted-glass CSS (including background light spots)</code></pre></figure>
<hr>
<h2>34. Round 20: Watch-History Management (Cleanup)</h2>
<p>Previously there was only a “Clear” hidden in small print; this round it became a full history-management page.</p>
<h3>1. Entry Points</h3>
<ul><li>A <strong>History</strong> button was added to the top bar (now Search/History/Tasks/Direct Link/Sources; measured: 5 buttons, no overflow);</li><li>the right side of the home “Continue watching” heading also changed from “Clear” to <strong>Manage ›</strong>, leading to the same page.</li></ul>
<h3>2. What the Management Page Can Do</h3>
<div class="table-wrap"><table><thead><tr><th>Capability</th><th>Notes</th></tr></thead><tbody><tr><td><strong>Delete single entries</strong></td><td>A red “Delete” at the right of each row; after deletion, the home continue-watching cards refresh in sync</td></tr><tr><td><strong>Checkbox batch delete</strong></td><td>Circular checkboxes at the left of rows; the button live-updates to “Delete selected 3”</td></tr><tr><td><strong>Select all / Deselect all</strong></td><td>One-tap toggle; the button label changes with it</td></tr><tr><td><strong>Clear all</strong></td><td>With a second confirmation (@confirm@; the main WebView has a WebChromeClient, so dialogs work)</td></tr><tr><td><strong>Auto-cleanup cap</strong></td><td>A “Keep only the most recent [20/40/80/unlimited]” dropdown; changing it trims to the new cap immediately</td></tr></tbody></table></div>
<p>Each row shows: show title / episode number / watched ÷ total duration / source / <strong>relative time</strong> (just now / N minutes ago / N hours ago / N days ago / month-day) + progress bar.</p>
<h3>3. Two Implementation Details</h3>
<ol><li><strong>Deletion is a precise operation and must not go through the “keep N entries” wrap-up</strong>: @histStore()@ itself auto-trims, so single/batch deletion uses a separate @histStoreRaw()@; otherwise “deleting a middle entry” would be trimmed again by the cap logic.</li><li><strong>Cap changes take effect immediately</strong>: @histSetKeep()@ trims to the new value and saves at once, not on the next write.</li></ol>
<h3>4. Verification (Real-Device CDP)</h3>
<figure class="code"><figcaption>text</figcaption><pre><code>Original pk_hist: []
Created records -&gt; 4
Management page: {"count":"4 entries","rows":4,"delete buttons":4}
Checked 2: {"selected":2,"button":"Delete selected 2"}
After deleting selected: 2 entries | 2 entries
Deleted 1 more: 1 entry
Select all: 1 row | button= Deselect all
After clear: 0 entries | empty state= No watch history yet; it will be recorded here automatically after you watch
Top bar: ["Search","History","Tasks","Direct Link","Sources"]  overflow=false</code></pre></figure>
<h3>5. Files</h3>
<figure class="code"><figcaption>text</figcaption><pre><code>assets/index.html   new v-hist management page + top-bar “History” entry + .hrow glass styles
assets/app.js       openHistory/renderHistoryFull/histToggleSel/histToggleAll/
                    histDeleteOne/histDeleteSelected/histSetKeep/ago() + back() compatibility</code></pre></figure>
<hr>
<h2>35. Round 21: Buffer Progress Bar + Thinner Progress Bar</h2>
<h3>1. Why the Progress Bar Was “Thick” — Not Fixable by Tweaking Numbers</h3>
<p>Measured: @#prange@'s CSS clearly says @height:3px@, but @getBoundingClientRect().height@ is <strong>21.4px</strong>.<br>the native @&lt;input type=range&gt;@ box model cannot be compressed (UA default padding/border props it up),<br>so it was <strong>changed to custom-drawn</strong>:</p>
<figure class="code"><figcaption>text</figcaption><pre><code>#ptrack        18px container (touch area only)
  ::before     2.5px translucent track
  #pbuf        the buffered part (white)
  #pfill       the played part (green)
  #pthumb      10px dot
  #prange      transparent input, interaction only, overflowing 9px top and bottom -&gt; 36px touch height</code></pre></figure>
<p>Measured: track 3px, dot 10px, interaction box 36px — <strong>thin and easy to tap</strong>.<br>While press-dragging, the track thickens to 5px and the dot to 14px, thinning back on release (a thin bar is still easy to drag).</p>
<h3>2. Buffer Progress Bar (the “Buffering Acceleration” Effect)</h3>
<p>Two things done together; just drawing a bar would be fake:</p>
<ol><li><strong>Really increase pre-buffering</strong>(hls.js):</li></ol>
<p>maxBufferLength: 60          # target buffer 60 seconds (was 30)<br>maxMaxBufferLength: 180      # cap of 3 minutes<br>maxBufferSize: 80MB<br>backBufferLength: 30<br>startLevel: -1</p>
<ol><li><strong>Draw the buffer</strong>: @#pbuf@'s width takes the end of <strong>the segment containing the current playback position</strong> in @video.buffered@ (or the last segment if unavailable), updated continuously via @progress / timeupdate / durationchange / seeked / canplay@.</li><li><strong>The loading layer also shows a percentage</strong>: while buffering it no longer just says “Buffering…”, but <strong>“Buffering 32%”</strong> — users can see progress moving, a completely different feel. The buffered part also gets a slowly flowing highlight (@.loading@ class), looking like it is “pouring in”.</li></ol>
<p>Measured (Xian Ni Ep01, duration 1577 seconds):</p>
<figure class="code"><figcaption>text</figcaption><pre><code>Played to 7s   -&gt; buffered to 51s
Seeked to 113s -&gt; buffered to 191s
Progress-bar pixels:  played 25px / buffered 42px / track 344px   (buffer clearly ahead)</code></pre></figure>
<h3>3. What This Round <strong>Did Not Do</strong> (with Reasons)</h3>
<div class="table-wrap"><table><thead><tr><th>Not doing for now</th><th>Reason</th></tr></thead><tbody><tr><td><strong>Reverse-proxy integration</strong> (the app-side 4 steps)</td><td>No server yet; code is ready in @server/@, to be wired up when there is a machine</td></tr><tr><td>Widevine DRM(Player.pl / Witty TV)</td><td>A legal red line; technically should not be done either</td></tr><tr><td>Browser automation (Kuaishou/Mango TV/Xinpianchang/gvvip)</td><td>WebView already covers half of it; diminishing returns</td></tr><tr><td>Adapting the 37 aggregator parsers one by one</td><td>The framework and full table are in place, 6 work on this device; the rest take effect automatically when they recover or the link type changes</td></tr><tr><td>22 overseas sites</td><td>Unreachable on this network; writing them could not be verified</td></tr><tr><td>Subtitles / free proxy pools / MCP server / configurability</td><td>Low priority, and does not affect daily use</td></tr></tbody></table></div>
<p>| DASH audio/video muxing (mobile) | The Bilibili-quality case is excluded; beyond that, no source yet has required muxing</p>
<h3>4. Files</h3>
<figure class="code"><figcaption>text</figcaption><pre><code>assets/index.html   custom-drawn progress bar (track/buffer/played/dot) + buffer flowing highlight + thicken on drag
assets/app.js       syncBar()/bufEnd()/bufLoading(); hls.js buffer parameters; loading layer shows buffer percentage</code></pre></figure>
