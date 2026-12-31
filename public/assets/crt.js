(function(){
  var themes=['phosphor','lime','amber','mono'];
  var aliases={green:'phosphor',teal:'phosphor',cyan:'phosphor'};
  function applyTheme(t){
    t=aliases[t]||t; if(themes.indexOf(t)<0)return false;
    document.body.dataset.theme=t;
    document.querySelectorAll('[data-theme-btn]').forEach(function(b){b.classList.toggle('on',b.dataset.themeBtn===t);});
    try{localStorage.setItem('crt-theme',t);}catch(e){}
    return true;
  }
  var saved=null; try{saved=localStorage.getItem('crt-theme');}catch(e){}
  applyTheme(saved||'phosphor');
  document.querySelectorAll('[data-theme-btn]').forEach(function(b){
    b.addEventListener('click',function(){applyTheme(b.dataset.themeBtn);});
  });
  // clocks (title bar + status bar)
  function tick(){
    var d=new Date(),p=function(n){return String(n).padStart(2,'0')};
    var t=p(d.getHours())+':'+p(d.getMinutes())+':'+p(d.getSeconds());
    var c=document.getElementById('clock'); if(c)c.textContent=t;
    var s=document.getElementById('statusClock'); if(s)s.textContent=t;
  }
  tick(); setInterval(tick,1000);
  // post filter + search (home)
  var rows=[].slice.call(document.querySelectorAll('.trow[data-cat]'));
  var fbtns=[].slice.call(document.querySelectorAll('.filters button'));
  var search=document.getElementById('postSearch'),cat='All';
  function filter(){
    var q=search?search.value.toLowerCase():'',shown=0;
    rows.forEach(function(r){
      var ok=(cat==='All'||r.dataset.cat===cat)&&(!q||r.textContent.toLowerCase().indexOf(q)>-1);
      r.style.display=ok?'':'none'; if(ok)shown++;
    });
    var n=document.getElementById('shownCount'); if(n)n.textContent=shown+' / '+rows.length+' shown';
  }
  fbtns.forEach(function(b){b.addEventListener('click',function(){
    fbtns.forEach(function(x){x.classList.remove('on')});b.classList.add('on');cat=b.dataset.cat;filter();
  });});
  if(search)search.addEventListener('input',filter);
  // article reading progress in status bar
  var body=document.getElementById('termBody'),prog=document.getElementById('statusProgress');
  if(body&&prog){
    var onScroll=function(){
      var max=body.scrollHeight-body.clientHeight;
      prog.textContent=(max>0?Math.min(100,Math.round(body.scrollTop/max*100)):100)+'%';
    };
    body.addEventListener('scroll',onScroll,{passive:true}); onScroll();
  }
  // shell — fixed command line, output in drawer above it
  var drawer=document.getElementById('shellDrawer'),
      out=document.getElementById('shellOut'),
      inp=document.getElementById('shellIn');
  if(!drawer||!out||!inp)return;
  var posts=window.__POSTS||[],hist=[],hi=-1;
  function esc(s){return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;');}
  function print(html){out.innerHTML+=html+'\n';out.scrollTop=out.scrollHeight;}
  function openDrawer(){drawer.classList.add('open');out.scrollTop=out.scrollHeight;}
  var BANNER='███╗   ██╗ ██████╗ ████████╗██╗  ██╗██╗███╗   ██╗ ██████╗\n████╗  ██║██╔═══██╗╚══██╔══╝██║  ██║██║████╗  ██║██╔════╝\n██╔██╗ ██║██║   ██║   ██║   ███████║██║██╔██╗ ██║██║  ███╗\n██║╚██╗██║██║   ██║   ██║   ██╔══██║██║██║╚██╗██║██║   ██║\n██║ ╚████║╚██████╔╝   ██║   ██║  ██║██║██║ ╚████║╚██████╔╝\n╚═╝  ╚═══╝ ╚═════╝    ╚═╝   ╚═╝  ╚═╝╚═╝╚═╝  ╚═══╝ ╚═════╝';
  var cmds={
    help:function(){print('help          this list\nls            list posts (~/posts)\ncat &lt;n&gt;       show post summary\nopen &lt;n&gt;      open post n\nabout         who is nothing\nskills        toolchain\ncontact       links\nwhoami        identity\ntheme &lt;name&gt;  phosphor | lime | amber | mono\ndate          current time\nbanner        print banner\nclear         clear output');},
    ls:function(){
      print('<span class="dim">total '+posts.length+' — ~/posts</span>');
      posts.forEach(function(p,i){
        print('['+String(i+1).padStart(2,'0')+'] <a href="'+p.url+'">'+esc(p.title)+'</a> <span class="dim">'+p.date+' · '+p.words.toLocaleString()+'w · '+p.mins+'min</span>');
      });
    },
    about:function(){print('nothing — reverse engineer. Licensing algorithms, Android patch mods and binary anatomy, written down so the next dig starts further in.');},
    skills:function(){print('desktop   IDA Pro · Ghidra · x64dbg · WinDbg\nmobile    JADX · Frida · Smali · APKTool\ncrypto    RSA · ECDSA · AES-GCM · Keystore\neng       Python · C/C++ · PowerShell · WSL2');},
    contact:function(){print('github  <a href="https://github.com/JM-919">github.com/JM-919</a>\nsite    felixdsh2.eu.cc');},
    whoami:function(){print('nothing — Code · Reverse Engineering · Always on the road');},
    date:function(){print(new Date().toString());},
    banner:function(){print(esc(BANNER));},
    clear:function(){out.innerHTML='';drawer.classList.remove('open');}
  };
  function run(raw){
    var cmd=raw.trim();
    if(cmd==='clear'){cmds.clear();return;}
    openDrawer();
    print('<span class="p">nothing@felixdsh2:~/blog$</span> '+esc(raw));
    if(!cmd)return;
    hist.unshift(cmd);hi=-1;
    var parts=cmd.split(/\s+/),c=parts[0].toLowerCase(),arg=parts[1];
    if(c==='cat'||c==='open'){
      var n=parseInt(arg,10),p=posts[n-1];
      if(!p){print('<span class="err">bash: '+c+': no such post: '+esc(arg||'')+' (try ls)</span>');return;}
      if(c==='open'){print('opening ['+n+'] '+esc(p.title)+' …');location.href=p.url;return;}
      print('['+n+'] <a href="'+p.url+'">'+esc(p.title)+'</a>\n<span class="dim">'+p.date+' · '+esc(p.cat)+' · '+p.words.toLocaleString()+' words · '+p.mins+' min read</span>\n'+esc(p.desc)+'\ntags: '+p.tags.map(function(t){return '#'+esc(t)}).join(' ')+'\n→ type <b>open '+n+'</b> to read the full post');
      return;
    }
    if(c==='theme'){
      if(applyTheme((arg||'').toLowerCase()))print('theme → '+esc(arg.toLowerCase()));
      else print('<span class="err">usage: theme phosphor|lime|amber|mono</span>');
      return;
    }
    if(cmds[c])cmds[c]();
    else print('<span class="err">bash: '+esc(c)+': command not found (try help)</span>');
    out.scrollTop=out.scrollHeight;
  }
  inp.addEventListener('keydown',function(e){
    if(e.key==='Enter'){run(inp.value);inp.value='';}
    else if(e.key==='ArrowUp'){e.preventDefault();if(hi<hist.length-1){hi++;inp.value=hist[hi];}}
    else if(e.key==='ArrowDown'){e.preventDefault();if(hi>0){hi--;inp.value=hist[hi];}else{hi=-1;inp.value='';}}
    else if(e.key==='Tab'){
      e.preventDefault();
      var v=inp.value.toLowerCase();
      var m=Object.keys(cmds).concat(['cat','open','theme']).filter(function(k){return k.indexOf(v)===0});
      if(m.length===1)inp.value=m[0]+' ';
    }
    else if(e.key==='Escape'){drawer.classList.remove('open');inp.blur();}
    else if(e.key==='l'&&e.ctrlKey){e.preventDefault();cmds.clear();}
  });
  document.querySelectorAll('[data-cmd]').forEach(function(b){
    b.addEventListener('click',function(){run(b.dataset.cmd);inp.focus();});
  });
  var closeBtn=document.getElementById('shellClose');
  if(closeBtn)closeBtn.addEventListener('click',function(){drawer.classList.remove('open');});
  out.addEventListener('click',function(e){if(e.target.tagName!=='A')inp.focus();});
  // "/" focuses the command line from anywhere (not while typing)
  document.addEventListener('keydown',function(e){
    var t=e.target;
    if(e.key==='/'&&t.tagName!=='INPUT'&&t.tagName!=='TEXTAREA'){e.preventDefault();inp.focus();}
  });
})();

/* comments (utterances) */
(function(){var ut=document.getElementById('ut-box');if(!ut)return;
var sc=document.createElement('script');sc.src='https://utteranc.es/client.js';
sc.setAttribute('repo','JM-919/jm-919.github.io');sc.setAttribute('issue-term','pathname');
sc.setAttribute('theme','github-dark');sc.setAttribute('crossorigin','anonymous');sc.async=true;
sc.onerror=function(){var f=document.getElementById('ut-fallback');if(f)f.hidden=false};
ut.appendChild(sc);
setTimeout(function(){if(!ut.querySelector('iframe')){var f=document.getElementById('ut-fallback');if(f)f.hidden=false}},8000);})();
