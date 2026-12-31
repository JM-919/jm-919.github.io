/* Nothing · terminal theme companion
   Adds top-bar nav/clock, hero panel, ticker and an interactive shell.
   Article data comes from posts.json (fallback: window.__POSTS). */
(function () {
  "use strict";
  var inPosts = /\/posts\//.test(location.pathname);
  var root = inPosts ? "../" : "./";
  document.documentElement.setAttribute("data-theme", "dark");

  function el(tag, cls, html) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (html != null) e.innerHTML = html;
    return e;
  }
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  /* ---------- top bar: nav + clock ---------- */
  var header = document.querySelector(".site-header");
  if (header) {
    var nav = el("nav", "term-nav");
    [["HOME", "index.html"], ["ARCHIVE", "archive.html"], ["TAGS", "tags.html"],
     ["ABOUT", "about.html"], ["GITHUB", "https://github.com/JM-919"]
    ].forEach(function (it) {
      var a = el("a", null, it[0]);
      a.href = /^https?:/.test(it[1]) ? it[1] : root + it[1];
      nav.appendChild(a);
    });
    var icons = header.querySelector(".header-icons");
    header.insertBefore(nav, icons || null);
    var clock = el("div", "term-clock",
      '<span class="dot"></span><span class="on">ONLINE</span><span class="t">--:--:--</span>');
    header.insertBefore(clock, icons || null);
    var tEl = clock.querySelector(".t");
    function tick() {
      var d = new Date(), p = function (n) { return (n < 10 ? "0" : "") + n; };
      tEl.textContent = p(d.getHours()) + ":" + p(d.getMinutes()) + ":" + p(d.getSeconds());
    }
    tick(); setInterval(tick, 1000);
  }


  /* ---------- sidebar: terminal numbering, paths, active state ---------- */
  var here = location.pathname.split("/").pop() || "index.html";
  document.querySelectorAll(".sidebar-menu a").forEach(function (a, i) {
    var ch = a.querySelector(".ch");
    if (ch) ch.textContent = (i + 1 < 10 ? "0" : "") + (i + 1);
    var href = a.getAttribute("href") || "";
    var file = href.split("/").pop().split("?")[0];
    var path = /^https?:/.test(href) ? "ext ↗" : "~/" + (file || "index.html").replace(".html", "");
    a.appendChild(el("span", "path", esc(path)));
    if (file === here || (inPosts && file === "index.html")) a.classList.add("active");
  });
  var sideFoot = document.querySelector(".sidebar-foot");
  if (sideFoot) sideFoot.appendChild(el("div", "term-side-status",
    "STATUS <b>● ONLINE</b><br>POSTS 10 · CHARS 220,000"));
  document.querySelectorAll(".term-nav a").forEach(function (a) {
    var file = (a.getAttribute("href") || "").split("/").pop();
    if (file === here || (inPosts && file === "ARCHIVE.html")) a.classList.add("on");
    if (file === here) a.classList.add("on");
  });

  /* ---------- hero (index only) ---------- */
  var bannerInner = document.querySelector(".banner-inner");
  var isIndex = !!bannerInner;
  if (isIndex) {
    var main = el("div", "term-hero-main");
    while (bannerInner.firstChild) main.appendChild(bannerInner.firstChild);
    main.insertBefore(el("p", "term-eyebrow", "REVERSE ENGINEERING / NOTES"),
      main.firstChild);
    bannerInner.appendChild(main);

    var rows = [
      ["0x0000", "push", "rbp ; Nothing"],
      ["0x0004", "mov", "rdi, [posts] ; 10 entries"],
      ["0x000B", "call", "analyze_license"],
      ["0x0010", "cmp", "eax, 0x220000 ; chars"],
      ["0x0016", "je", "publish"],
      ["0x001C", "xor", "eax, eax ; keep digging"],
      ["0x0021", "jmp", "0x000B"]
    ];
    var panel = el("div", "term-panel");
    panel.innerHTML =
      '<div class="term-panel-head"><b>binary.view</b><span>alex_blog.bin · x86_64</span></div>' +
      '<div class="term-panel-body">' +
      rows.map(function (r) {
        return '<div class="row"><span class="addr">' + r[0] + '</span>' +
          '<span class="op">' + r[1] + '</span><span class="arg">' + esc(r[2]) + "</span></div>";
      }).join("") + "</div>" +
      '<div class="term-panel-foot"><span>POSTS <b data-stat="posts">10</b></span>' +
      '<span>CHARS <b data-stat="chars">220,000</b></span>' +
      '<span>STATUS <b>ONLINE</b></span></div>';
    bannerInner.appendChild(panel);
    var lineEls = panel.querySelectorAll(".row"), cur = 0;
    function step() {
      lineEls.forEach(function (r, i) { r.classList.toggle("on", i === cur); });
      cur = (cur + 1) % lineEls.length;
    }
    step();
    if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches)
      setInterval(step, 900);

    var banner = document.querySelector(".banner");
    var words = ["ANDROID", "DEX", "LICENSING", "REVERSE ENGINEERING", "PATCH MODS", "ARM64",
      "KEYSTORE", "WSL2", "KEYGEN", "HOOK", "SMALI", "IDA"];
    var seq = words.map(function (w) {
      return "<span>" + esc(w) + " <b>//</b></span>";
    }).join("");
    var ticker = el("div", "term-ticker",
      '<div class="track">' + seq + seq + "</div>");
    banner.parentNode.insertBefore(ticker, banner.nextSibling);

    var catStrip = document.getElementById("cat-strip");
    if (catStrip) {
      var head = el("div", "term-sec-head",
        '<span class="no">01</span><span>// POSTS</span><span class="rule"></span>' +
        '<span class="hint">ls -lt ~/posts</span>');
      catStrip.parentNode.insertBefore(head, catStrip);
    }
  }

  /* ---------- post cards: index number + category ---------- */
  document.querySelectorAll(".post-card").forEach(function (card, i) {
    var body = card.querySelector(".card-body");
    if (!body) return;
    body.insertBefore(el("span", "term-idx",
      "[" + (i + 1 < 10 ? "0" : "") + (i + 1) + "]"), body.firstChild);
    var badge = card.querySelector(".cat-badge");
    var meta = card.querySelector(".card-meta");
    if (badge && meta)
      meta.appendChild(el("span", "term-cat", esc(badge.textContent.trim())));
  });

  /* ---------- article page: file path line ---------- */
  var postHeader = document.querySelector(".post-header");
  if (postHeader) {
    var file = decodeURIComponent(location.pathname.split("/").pop() || "");
    postHeader.insertBefore(
      el("p", "term-file", "alex@felixdsh2:~/posts$ cat <b>" + esc(file) + "</b>"),
      postHeader.firstChild);
  }

  /* ---------- shell ---------- */
  var posts = null;
  function loadPosts() {
    if (posts) return Promise.resolve(posts);
    return fetch(root + "posts.json").then(function (r) {
      if (!r.ok) throw new Error(r.status);
      return r.json();
    }).then(function (d) {
      posts = d.posts || [];
      return posts;
    }).catch(function () {
      posts = (window.__POSTS || []).slice();
      return posts;
    });
  }
  // refresh hero stats from real data when available
  if (isIndex) loadPosts().then(function (ps) {
    if (!ps.length) return;
    var total = ps.reduce(function (a, p) { return a + (p.chars || 0); }, 0);
    var a = document.querySelector('[data-stat="posts"]');
    var b = document.querySelector('[data-stat="chars"]');
    if (a) a.textContent = ps.length;
    if (b && total) b.textContent = total.toLocaleString("en-US");
  });

  var footer = document.querySelector(".site-footer");
  var wrap = el("div", "term-shell-wrap");
  wrap.innerHTML =
    '<div class="term-sec-head"><span class="no">' + (isIndex ? "02" : "01") +
    '</span><span>// TERMINAL</span><span class="rule"></span>' +
    '<span class="hint">type `help`</span></div>' +
    '<div class="term-shell">' +
    '<div class="term-shell-head"><b>alex@felixdsh2: ~</b><span>bash · utf-8</span></div>' +
    '<div class="term-shell-out" aria-live="polite"></div>' +
    '<form class="term-shell-form"><span class="prompt">alex@felixdsh2:~$</span>' +
    '<input class="term-shell-input" type="text" autocomplete="off" ' +
    'autocapitalize="off" spellcheck="false" aria-label="terminal input"></form>' +
    '<div class="term-shell-pills">' +
    ["help", "ls", "about", "clear"].map(function (c) {
      return '<button type="button" data-cmd="' + c + '">' + c + "</button>";
    }).join("") + "</div></div>";
  if (footer) footer.parentNode.insertBefore(wrap, footer);
  else document.body.appendChild(wrap);

  var out = wrap.querySelector(".term-shell-out");
  var form = wrap.querySelector(".term-shell-form");
  var input = wrap.querySelector(".term-shell-input");
  var history = [], hIdx = -1;

  function print(html, cls) {
    var ln = el("div", "ln" + (cls ? " " + cls : ""), html);
    out.appendChild(ln);
    out.scrollTop = out.scrollHeight;
    return ln;
  }
  function postUrl(p) { return root + "posts/" + encodeURIComponent(p.slug) + ".html"; }
  function findPost(arg, ps) {
    if (!arg) return null;
    var n = parseInt(arg, 10);
    if (!isNaN(n) && String(n) === arg.replace(/^0+/, "") || /^[0-9]+$/.test(arg)) {
      if (n >= 1 && n <= ps.length) return { p: ps[n - 1], n: n };
    }
    var hit = ps.filter(function (p) {
      return p.slug.indexOf(arg) >= 0 || p.title.indexOf(arg) >= 0;
    })[0];
    return hit ? { p: hit, n: ps.indexOf(hit) + 1 } : null;
  }

  var COMMANDS = ["help", "ls", "cat", "open", "about", "whoami", "date", "clear"];
  function run(raw) {
    var line = raw.trim();
    print(esc(line), "cmd");
    if (!line) return;
    history.push(line); hIdx = history.length;
    var parts = line.split(/\s+/), cmd = parts[0].toLowerCase();
    var arg = parts.slice(1).join(" ");
    if (cmd === "help") {
      print('<span class="lime">help</span>          show this help\n' +
        '<span class="lime">ls</span>            list all posts\n' +
        '<span class="lime">cat</span> &lt;n&gt;       show the summary of post n\n' +
        '<span class="lime">open</span> &lt;n&gt;      open post n\n' +
        '<span class="lime">about</span>         about this site\n' +
        '<span class="lime">whoami</span> / <span class="lime">date</span> / <span class="lime">clear</span>');
    } else if (cmd === "clear") {
      out.innerHTML = "";
    } else if (cmd === "whoami") {
      print("alex — Code · Reverse Engineering · Always on the road");
    } else if (cmd === "date") {
      print(esc(new Date().toString()));
    } else if (cmd === "about") {
      print("Nothing · felixdsh2.eu.cc\n" +
        "Notes on Android reverse engineering, licensing algorithm analysis, patch mods, and all kinds of tinkering.\n" +
        '<span class="dim">github:</span> <a href="https://github.com/JM-919" target="_blank" rel="noopener">github.com/JM-919</a>');
    } else if (cmd === "ls") {
      loadPosts().then(function (ps) {
        if (!ps.length) { print('<span class="coral">ls: could not read the post index</span>'); return; }
        var rowsHtml = ps.map(function (p, i) {
          return "<tr><td class=\"n\">[" + (i + 1 < 10 ? "0" : "") + (i + 1) + "]</td>" +
            '<td class="d">' + esc(p.date || "") + "</td>" +
            '<td class="c">' + esc(p.category || "") + "</td>" +
            '<td><a href="' + postUrl(p) + '">' + esc(p.title) + "</a></td></tr>";
        }).join("");
        print("<table>" + rowsHtml + "</table>" +
          '<span class="dim">' + ps.length + " posts · open &lt;n&gt; to read</span>");
      });
    } else if (cmd === "cat" || cmd === "open") {
      if (!arg) { print('<span class="coral">usage: ' + cmd + " &lt;n&gt;</span>"); return; }
      loadPosts().then(function (ps) {
        var hit = findPost(arg, ps);
        if (!hit) {
          print('<span class="coral">' + cmd + ": " + esc(arg) +
            ": no such post (run ls for numbers)</span>");
          return;
        }
        var p = hit.p;
        if (cmd === "open") {
          print('<span class="dim">opening</span> [' + hit.n + "] " + esc(p.title) + " …");
          setTimeout(function () { location.href = postUrl(p); }, 350);
        } else {
          print('<span class="lime">[' + hit.n + "] " + esc(p.title) + "</span>\n" +
            '<span class="dim">' + esc(p.date || "") + " · " + esc(p.category || "") +
            " · " + (p.chars ? p.chars.toLocaleString("en-US") + " chars" : "") +
            (p.readMins ? " · " + p.readMins + " min read" : "") + "</span>\n" +
            esc(p.desc || "") + "\n" +
            '<span class="dim">tags:</span> ' + esc((p.tags || []).join(" / ")) + "\n" +
            '<span class="dim">→</span> <a href="' + postUrl(p) + '">open ' + hit.n + " — read the full post</a>");
        }
      });
    } else {
      print('<span class="coral">bash: ' + esc(cmd) +
        ": command not found</span> <span class=\"dim\">(try help)</span>");
    }
  }

  print('<span class="dim">Alex\'s Blog terminal — type</span> <span class="lime">help</span> ' +
    '<span class="dim">for commands,</span> <span class="lime">ls</span> <span class="dim">to list posts.</span>');
  form.addEventListener("submit", function (e) {
    e.preventDefault();
    run(input.value);
    input.value = "";
  });
  wrap.querySelectorAll(".term-shell-pills button").forEach(function (b) {
    b.addEventListener("click", function () { run(b.dataset.cmd); input.focus(); });
  });
  wrap.querySelector(".term-shell").addEventListener("click", function (e) {
    if (e.target.tagName !== "A" && e.target.tagName !== "BUTTON") input.focus();
  });
  input.addEventListener("keydown", function (e) {
    if (e.key === "ArrowUp") {
      e.preventDefault();
      if (hIdx > 0) input.value = history[--hIdx] || "";
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      if (hIdx < history.length) input.value = history[++hIdx] || "";
    } else if (e.key === "Tab") {
      e.preventDefault();
      var v = input.value.trim().toLowerCase();
      if (!v || /\s/.test(v)) return;
      var hits = COMMANDS.filter(function (c) { return c.indexOf(v) === 0; });
      if (hits.length === 1) input.value = hits[0] + " ";
      else if (hits.length > 1) print('<span class="dim">' + hits.join("  ") + "</span>");
    }
  });
})();
