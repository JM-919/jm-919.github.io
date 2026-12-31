/* Nothing — native terminal theme */
(function(){
"use strict";
const $=(s,c=document)=>c.querySelector(s), $$=(s,c=document)=>[...c.querySelectorAll(s)];
const POSTS=window.__POSTS||[], PREFIX=window.__PREFIX||"";
const esc=s=>String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
/* clock + year */
const clock=$("#clock");const tick=()=>{if(clock)clock.textContent=new Date().toLocaleTimeString("en-GB")};tick();setInterval(tick,1000);
const y=$("#year");if(y)y.textContent=new Date().getFullYear();
/* progress + to-top */
const prog=$(".progress"),top=$("#to-top");
addEventListener("scroll",()=>{const h=document.documentElement;const p=h.scrollTop/(h.scrollHeight-h.clientHeight||1);
if(prog)prog.style.width=(p*100)+"%";if(top)top.classList.toggle("show",h.scrollTop>700)},{passive:true});
if(top)top.onclick=()=>scrollTo({top:0,behavior:"smooth"});
/* mobile menu */
const burger=$("#burger"),menu=$("#mobile-menu");
if(burger)burger.onclick=()=>menu.classList.toggle("open");
if(menu)$$("a",menu).forEach(a=>a.onclick=()=>menu.classList.remove("open"));
/* reveal */
const io=new IntersectionObserver(es=>es.forEach(e=>{if(e.isIntersecting){e.target.classList.add("in");io.unobserve(e.target)}}),{threshold:.08});
$$(".reveal").forEach(el=>io.observe(el));
/* scrollspy (home sections) */
const spy=new IntersectionObserver(es=>es.forEach(e=>{if(!e.isIntersecting)return;
const map={about:"ABOUT",posts:"POSTS",terminal:"TERMINAL",contact:"CONTACT",skills:"POSTS",research:"POSTS"};
const name=map[e.target.id];if(!name)return;
$$(".mainnav a").forEach(a=>a.classList.toggle("on",a.dataset.nav===name))}),{rootMargin:"-40% 0px -55% 0px"});
["about","posts","skills","research","terminal","contact"].forEach(id=>{const el=document.getElementById(id);if(el)spy.observe(el)});
/* typewriter */
const tw=$("#typewriter");
if(tw){const lines=["whoami → nothing","notes on reverse engineering","licensing algorithms, dissected","patch mods & binary anatomy","ls ~/posts → 10 entries"];
let li=0,ci=0,del=false;
(function step(){const s=lines[li];tw.textContent=s.slice(0,ci);
if(!del){ci++;if(ci>s.length){del=true;return setTimeout(step,1900)}}
else{ci--;if(ci===0){del=false;li=(li+1)%lines.length}}
setTimeout(step,del?26:58)})()}
/* binary.view stepper */
const dis=$("#disasm");
if(dis){const code=[["+00","55","push rbp"],["+01","48 89 E5","mov rbp, rsp"],["+04","89 F8","mov eax, edi"],["+06","83 F0 5A","xor eax, 0x5A"],["+09","C1 C0 05","rol eax, 5"],["+0C","83 C0 37","add eax, 0x37"],["+0F","6B C0 1F","imul eax, eax, 0x1F"],["+12","89 C2","mov edx, eax"],["+14","C1 EA 10","shr edx, 0x10"],["+17","31 D0","xor eax, edx"],["+19","5D","pop rbp"],["+1A","C3","ret"]];
dis.innerHTML=code.map(c=>`<li><span class="off">${c[0]}</span><span class="bytes">${c[1]}</span><span class="ins">${c[2]}</span></li>`).join("");
const regs=$("#regs"),note=$("#bin-note");let i=0,eax=0,edx=0;const input=0xDCA55B4C;
function hex(n){return "0x"+(n>>>0).toString(16).toUpperCase().padStart(8,"0")}
function draw(){regs.innerHTML=[["RAX",hex(eax)],["RDX",hex(edx)],["INPUT / EDI",hex(input)],["RIP",code[i][0]]].map(r=>`<div><span>${r[0]}</span><b>${r[1]}</b></div>`).join("");
$$("li",dis).forEach((li,j)=>li.classList.toggle("on",j===i));
if(note)note.textContent=i===code.length-1?"return "+hex(eax):"step "+(i+1)+" / "+code.length}
function apply(j){switch(j){case 2:eax=input;break;case 3:eax^=0x5A;break;case 4:eax=(eax<<5)|(eax>>>27);break;
case 5:eax=(eax+0x37)>>>0;break;case 6:eax=Math.imul(eax,0x1F)>>>0;break;case 7:edx=eax;break;
case 8:edx>>>=0x10;break;case 9:eax=(eax^edx)>>>0;break}}
draw();
setInterval(()=>{i=(i+1)%code.length;if(i===0){eax=0;edx=0}apply(i);draw()},820)}
/* accordion */
$$(".acc").forEach(acc=>{const head=$(".acc-head",acc),body=$(".acc-body",acc);
head.onclick=()=>{const open=acc.classList.contains("open");
$$(".acc.open").forEach(a=>{a.classList.remove("open");$(".acc-body",a).style.maxHeight=0});
if(!open){acc.classList.add("open");body.style.maxHeight=body.scrollHeight+"px"}}});
const firstAcc=$(".acc");if(firstAcc)$(".acc-head",firstAcc).click();
/* posts filter + search */
const cards=$$(".work-card"),pills=$$(".pill"),psearch=$("#post-search"),empty=$("#posts-empty");
let curCat="All",curTag="";
function applyFilter(){const q=(psearch?psearch.value:"").trim().toLowerCase();let shown=0;
cards.forEach(c=>{const ok=(curCat==="All"||c.dataset.cat===curCat)&&(!curTag||c.dataset.tags.split(" ").includes(curTag))&&(!q||c.dataset.title.includes(q)||c.textContent.toLowerCase().includes(q));
c.style.display=ok?"":"none";if(ok){shown++;c.classList.add("in")}});
if(empty)empty.hidden=shown>0}
pills.forEach(p=>p.onclick=()=>{pills.forEach(x=>x.classList.remove("on"));p.classList.add("on");curCat=p.dataset.filter;curTag="";applyFilter()});
if(psearch)psearch.oninput=applyFilter;
const reset=$("#reset-filter");if(reset)reset.onclick=()=>{curCat="All";curTag="";if(psearch)psearch.value="";pills.forEach(x=>x.classList.toggle("on",x.dataset.filter==="All"));applyFilter()};
const qs=new URLSearchParams(location.search);
if(qs.get("cat")){const p=pills.find(x=>x.dataset.filter===qs.get("cat"));if(p)p.click()}
if(qs.get("tag")){curTag=qs.get("tag");applyFilter()}
/* global search */
const overlay=$("#search-overlay"),gsearch=$("#global-search"),results=$("#search-results");
function openSearch(){if(!overlay)return;overlay.hidden=false;setTimeout(()=>gsearch.focus(),30);renderSearch("")}
function closeSearch(){if(overlay)overlay.hidden=true}
let pf=null,pfTried=false;
async function pagefindSearch(q){if(!pfTried){pfTried=true;try{pf=await import(PREFIX+"pagefind/pagefind.js");await pf.init()}catch(e){pf=null}}
if(!pf)return null;const r=await pf.search(q);const out=[];
for(const hit of r.results.slice(0,8)){const d=await hit.data();out.push({url:d.url,title:(d.meta&&d.meta.title)||d.url,excerpt:d.excerpt})}return out}
async function renderSearch(q){const raw=q.trim();q=raw.toLowerCase();
if(raw){const pfHits=await pagefindSearch(raw).catch(()=>null);
if(pfHits&&pfHits.length){results.innerHTML=pfHits.map(h=>`<a href="${h.url}"><b>${esc(h.title)}</b><span>${h.excerpt}</span></a>`).join("");return}}
const hits=POSTS.filter(p=>!q||(p.title+" "+p.desc+" "+p.category+" "+p.tags.join(" ")).toLowerCase().includes(q));
results.innerHTML=hits.length?hits.map(p=>`<a href="${PREFIX}posts/${encodeURIComponent(p.slug)}.html"><b>${esc(p.title)}</b><span>${p.date} · ${esc(p.category)} · ${(p.words||0).toLocaleString()} words</span></a>`).join(""):'<a><b>No matches</b><span>grep returned exit code 1</span></a>'}
const sbtn=$("#search-btn");if(sbtn)sbtn.onclick=openSearch;
const sclose=$("#search-close");if(sclose)sclose.onclick=closeSearch;
if(overlay)overlay.addEventListener("click",e=>{if(e.target===overlay)closeSearch()});
if(gsearch)gsearch.oninput=()=>renderSearch(gsearch.value);
addEventListener("keydown",e=>{if(e.key==="Escape"){closeSearch();if(menu)menu.classList.remove("open")}
if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==="k"){e.preventDefault();openSearch()}});
/* TOC for posts */
const tocNav=$("#toc-nav"),article=$(".article-body");
if(tocNav&&article){const heads=$$("h2,h3",article);const links=[];
heads.forEach((h,i)=>{if(!h.id)h.id="sec-"+i;const a=document.createElement("a");a.href="#"+h.id;a.textContent=h.textContent.trim();if(h.tagName==="H3")a.className="l3";tocNav.appendChild(a);links.push([h,a])});
const tio=new IntersectionObserver(es=>es.forEach(e=>{if(e.isIntersecting)links.forEach(([h,a])=>a.classList.toggle("on",h===e.target))}),{rootMargin:"-20% 0px -70% 0px"});
heads.forEach(h=>tio.observe(h))}
/* comments (utterances) */
const ut=$("#ut-box");
if(ut){const sc=document.createElement("script");sc.src="https://utteranc.es/client.js";
sc.setAttribute("repo","JM-919/jm-919.github.io");sc.setAttribute("issue-term","pathname");
sc.setAttribute("theme","github-dark");sc.setAttribute("crossorigin","anonymous");sc.async=true;
sc.onerror=()=>{const f=$("#ut-fallback");if(f)f.hidden=false};ut.appendChild(sc);
setTimeout(()=>{if(!ut.querySelector("iframe")){const f=$("#ut-fallback");if(f)f.hidden=false}},8000)}
/* shell */
const out=$("#shell-out"),inp=$("#shell-in");
if(out&&inp){const total=POSTS.reduce((a,p)=>a+(p.words||0),0);
const print=(html,cls)=>{const d=document.createElement("div");if(cls)d.className=cls;d.innerHTML=html;out.appendChild(d);out.scrollTop=out.scrollHeight};
const line=(t,cls)=>print(esc(t),cls);
print('<span class="hl">nothing terminal</span> <span class="dim">— type \'help\' to list commands</span>');
const hist=[];let hi=0;
const files=POSTS.map((p,i)=>({n:i+1,p}));
function ls(){files.forEach(({n,p})=>print(`<span class="dim">[${n}]</span> <a href="${PREFIX}posts/${encodeURIComponent(p.slug)}.html">${esc(p.title)}</a> <span class="dim">· ${p.date} · ${(p.words||0).toLocaleString()}w</span>`))}
function cat(arg){const f=files.find(x=>String(x.n)===arg)||files.find(x=>x.p.title.toLowerCase().includes((arg||"").toLowerCase()));
if(!f)return line("cat: "+(arg||"")+" : no such post (try ls)","err");
print(`<span class="hl">[${f.n}] ${esc(f.p.title)}</span>`);
line(f.p.date+" · "+f.p.category+" · "+(f.p.words||0).toLocaleString()+" words · "+f.p.readMins+" min read","dim");
line(f.p.desc);line("tags: "+f.p.tags.join(" / "),"dim");
print(`→ <a href="${PREFIX}posts/${encodeURIComponent(f.p.slug)}.html">open ${f.n} — read the full post</a>`)}
const cmds={
help(){["help            list commands","ls              list posts","cat <n>         show post summary","open <n>        open post","about           about nothing","skills          focus areas","contact         contact info","whoami          who am i","banner          show banner","date            current date","echo <text>     echo text","love            ???","sudo            ???","clear           clear terminal"].forEach(l=>line(l))},
ls,cat:(a)=>cat(a.join(" ")),
open(a){const f=files.find(x=>String(x.n)===a[0]);if(!f)return line("open: no such post (try ls)","err");location.href=PREFIX+"posts/"+encodeURIComponent(f.p.slug)+".html"},
about(){line("Nothing · felixdsh2.eu.cc");line("Notes on Android reverse engineering, licensing algorithm analysis, patch mods, and all kinds of tinkering.");
print('github: <a href="https://github.com/JM-919" target="_blank" rel="noopener">github.com/JM-919</a>')},
skills(){["Licensing Algorithms","Android Reverse Engineering","Patch Mods","Server Anatomy","Dev Environment"].forEach(s=>line("▸ "+s))},
contact(){line("github  github.com/JM-919");line("email   xyxf13@gmail.com");line("site    felixdsh2.eu.cc")},
whoami(){line("nothing — Code · Reverse Engineering · Always on the road")},
banner(){print('<span class="hl">███╗   ██╗ ██████╗ ████████╗██╗  ██╗██╗███╗   ██╗ ██████╗ </span>');
print('<span class="hl">████╗  ██║██╔═══██╗╚══██╔══╝██║  ██║██║████╗  ██║██╔════╝ </span>');
print('<span class="hl">██╔██╗ ██║██║   ██║   ██║   ███████║██║██╔██╗ ██║██║  ███╗</span>');
print('<span class="hl">██║╚██╗██║██║   ██║   ██║   ██╔══██║██║██║╚██╗██║██║   ██║</span>');
print('<span class="hl">██║ ╚████║╚██████╔╝   ██║   ██║  ██║██║██║ ╚████║╚██████╔╝</span>');
line(POSTS.length+" posts · "+total.toLocaleString()+" words · status ONLINE","dim")},
date(){line(new Date().toString())},
echo(a){line(a.join(" "))},
love(){line("♥ keep digging.","hl")},
sudo(){line("nothing is not in the sudoers file. This incident will be reported.","err")},
clear(){out.innerHTML=""}};
function run(raw){const t=raw.trim();print('<span class="prompt">nothing@felixdsh2:~$</span> '+esc(t));
if(!t)return;hist.push(t);hi=hist.length;
const[cmd,...args]=t.split(/\s+/);
if(cmds[cmd])cmds[cmd](args);else line("bash: "+cmd+": command not found (try help)","err")}
inp.addEventListener("keydown",e=>{
if(e.key==="Enter"){run(inp.value);inp.value=""}
else if(e.key==="ArrowUp"){e.preventDefault();if(hi>0)inp.value=hist[--hi]||""}
else if(e.key==="ArrowDown"){e.preventDefault();if(hi<hist.length-1)inp.value=hist[++hi];else{hi=hist.length;inp.value=""}}
else if(e.key==="Tab"){e.preventDefault();const v=inp.value.trim();
const hit=Object.keys(cmds).filter(c=>c.startsWith(v));
if(hit.length===1)inp.value=hit[0]+" ";else if(hit.length>1)line(hit.join("  "),"dim")}});
$$(".shell-pills button").forEach(b=>b.onclick=()=>{run(b.dataset.cmd);inp.focus()});
const shellEl=$("#shell");if(shellEl)shellEl.addEventListener("click",e=>{if(e.target.tagName!=="A"&&e.target.tagName!=="BUTTON")inp.focus()})}
})();
