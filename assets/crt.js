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
    contact:function(){print('site    felixdsh2.eu.cc\nrss     /rss.xml');},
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

// intro overlay: slow boot, waits for click; canvas wizard magic.
// Wand orb + stardust vortex + rune trail; click casts a magic circle, then enters.
(function(){
  var intro=document.getElementById('intro');
  if(!intro||document.documentElement.classList.contains('no-intro'))return;
  if(matchMedia('(prefers-reduced-motion: reduce)').matches)return;
  var canvas=document.createElement('canvas');
  canvas.className='intro-magic';canvas.setAttribute('aria-hidden','true');
  intro.appendChild(canvas);
  var ctx=canvas.getContext('2d');
  var W=0,H=0,DPR=1;
  function resize(){
    DPR=Math.min(window.devicePixelRatio||1, innerWidth<720?1.25:1.5);
    W=innerWidth;H=innerHeight;
    canvas.width=W*DPR;canvas.height=H*DPR;
    canvas.style.width=W+'px';canvas.style.height=H+'px';
    ctx.setTransform(DPR,0,0,DPR,0,0);
  }
  resize();addEventListener('resize',resize);
  function acc(){
    var c=getComputedStyle(document.body).getPropertyValue('--acc').trim()||'#33ff66';
    return c;
  }
  var COL=acc();
  function rgba(hex,a){
    hex=hex.replace('#','');
    if(hex.length===3)hex=hex.split('').map(function(x){return x+x}).join('');
    var n=parseInt(hex,16);
    return 'rgba('+((n>>16)&255)+','+((n>>8)&255)+','+(n&255)+','+a+')';
  }
  var mouse={x:W/2,y:H/2,px:W/2,py:H/2,vx:0,vy:0,active:false,down:false,angle:-0.7};
  var trail=[],dust=[],runes=[],bursts=[],ambient=[];
  var RUNES=['✦','✧','ᚱ','ᚨ','ᛟ','ᛗ','✶','·'];
  for(var i=0;i<46;i++)ambient.push({x:Math.random()*W,y:Math.random()*H,r:Math.random()*1.4+.4,s:Math.random()*.25+.06,ph:Math.random()*6.28});
  var lastSpawn=0,lastRune=0,casting=0,castX=0,castY=0,frame=0;
  function spawnDust(x,y,n,spread,speed){
    for(var i=0;i<n&&dust.length<240;i++){
      var a=Math.random()*6.283,d=Math.random()*spread;
      dust.push({x:x+Math.cos(a)*d,y:y+Math.sin(a)*d,
        vx:(Math.random()-.5)*speed,vy:(Math.random()-.5)*speed-.25,
        r:Math.random()*2+.6,life:1,decay:.008+Math.random()*.014,
        star:Math.random()<.22,ph:Math.random()*6.28});
    }
  }
  function spawnRune(x,y){
    if(runes.length>22)return;
    runes.push({x:x+(Math.random()-.5)*26,y:y+(Math.random()-.5)*26,
      vy:-.35-Math.random()*.4,vx:(Math.random()-.5)*.3,
      ch:RUNES[(Math.random()*RUNES.length)|0],
      size:10+Math.random()*9,life:1,rot:(Math.random()-.5)*.7});
  }
  intro.addEventListener('pointermove',function(e){
    var r=intro.getBoundingClientRect(),x=e.clientX-r.left,y=e.clientY-r.top;
    mouse.vx=x-mouse.x;mouse.vy=y-mouse.y;
    mouse.px=mouse.x;mouse.py=mouse.y;mouse.x=x;mouse.y=y;mouse.active=true;
    if(Math.abs(mouse.vx)+Math.abs(mouse.vy)>1.2)
      mouse.angle=Math.atan2(mouse.vy,mouse.vx);
    intro.style.setProperty('--mx',x+'px');
    intro.style.setProperty('--my',y+'px');
    var nx=x/r.width-.5,ny=y/r.height-.5;
    intro.style.setProperty('--px',(nx*10)+'px');
    intro.style.setProperty('--py',(ny*8)+'px');
    intro.style.setProperty('--gx',(nx*5).toFixed(2));
    if(trail.length&&Math.hypot(x-trail[trail.length-1].x,y-trail[trail.length-1].y)>90)trail.length=0;
    trail.push({x:x,y:y,life:1});
    if(trail.length>42)trail.shift();
    var now=performance.now(),speed=Math.hypot(mouse.vx,mouse.vy);
    if(now-lastSpawn>28){lastSpawn=now;spawnDust(x,y,speed>14?4:2,10,1.1);}
    if(now-lastRune>260&&speed>5){lastRune=now;spawnRune(x,y);}
  },{passive:true});
  intro.addEventListener('pointerdown',function(e){
    var r=intro.getBoundingClientRect(),x=e.clientX-r.left,y=e.clientY-r.top;
    mouse.x=x;mouse.y=y;mouse.active=true;mouse.down=true;
    casting=performance.now();castX=x;castY=y;
    bursts.push({x:x,y:y,t0:casting});
    spawnDust(x,y,70,18,4.2);
    for(var i=0;i<10;i++)spawnRune(x,y);
  },{passive:true});
  intro.addEventListener('pointerup',function(){mouse.down=false;},{passive:true});
  intro.addEventListener('pointerleave',function(){mouse.active=false;},{passive:true});

  function drawStar(x,y,r,alpha,rot){
    ctx.save();ctx.translate(x,y);ctx.rotate(rot||0);
    ctx.globalAlpha=alpha;ctx.fillStyle='#fff';
    ctx.shadowColor=COL;ctx.shadowBlur=10;
    ctx.beginPath();
    ctx.moveTo(0,-r);ctx.quadraticCurveTo(r*.16,-r*.16,r,0);
    ctx.quadraticCurveTo(r*.16,r*.16,0,r);
    ctx.quadraticCurveTo(-r*.16,r*.16,-r,0);
    ctx.quadraticCurveTo(-r*.16,-r*.16,0,-r);
    ctx.fill();ctx.restore();ctx.globalAlpha=1;
  }
  function drawTrail(){
    if(trail.length<2)return;
    for(var pass=0;pass<3;pass++){
      ctx.beginPath();
      for(var i=0;i<trail.length;i++){
        var p=trail[i];
        if(i===0)ctx.moveTo(p.x,p.y);else ctx.lineTo(p.x,p.y);
      }
      ctx.strokeStyle=rgba(COL,[.10,.22,.5][pass]);
      ctx.lineWidth=[11,5,1.8][pass];
      ctx.lineCap='round';ctx.lineJoin='round';
      ctx.shadowColor=COL;ctx.shadowBlur=pass===2?14:0;
      ctx.stroke();
    }
    ctx.shadowBlur=0;
  }
  function drawWand(t){
    if(!mouse.active)return;
    var bob=Math.sin(t/420)*2;
    var x=mouse.x,y=mouse.y+bob*.3;
    // wand shaft trailing opposite movement, tilted like held by invisible hand
    var a=mouse.angle+2.55+Math.sin(t/600)*.08;
    var len=44;
    var hx=x+Math.cos(a)*len,hy=y+Math.sin(a)*len;
    var grad=ctx.createLinearGradient(x,y,hx,hy);
    grad.addColorStop(0,'rgba(255,255,255,.95)');
    grad.addColorStop(.25,rgba(COL,.9));
    grad.addColorStop(1,'rgba(30,22,14,.95)');
    ctx.strokeStyle=grad;ctx.lineWidth=3.4;ctx.lineCap='round';
    ctx.shadowColor=COL;ctx.shadowBlur=12;
    ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(hx,hy);ctx.stroke();
    ctx.lineWidth=1.2;ctx.strokeStyle='rgba(255,235,190,.75)';
    ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+Math.cos(a)*13,y+Math.sin(a)*13);ctx.stroke();
    ctx.shadowBlur=0;
    // orb core + halo rings
    var pulse=1+Math.sin(t/180)*.16+(mouse.down?.5:0);
    var halo=ctx.createRadialGradient(x,y,0,x,y,34*pulse);
    halo.addColorStop(0,'rgba(255,255,255,.95)');
    halo.addColorStop(.18,rgba(COL,.75));
    halo.addColorStop(.55,rgba(COL,.18));
    halo.addColorStop(1,rgba(COL,0));
    ctx.fillStyle=halo;
    ctx.beginPath();ctx.arc(x,y,34*pulse,0,6.283);ctx.fill();
    ctx.strokeStyle=rgba(COL,.55);ctx.lineWidth=1;
    ctx.beginPath();ctx.arc(x,y,(13+Math.sin(t/300)*2)*pulse,t/900,t/900+4.4);ctx.stroke();
    ctx.beginPath();ctx.arc(x,y,(19+Math.cos(t/380)*2.5)*pulse,-t/1100,-t/1100+3.6);ctx.stroke();
    drawStar(x,y,10*pulse,.95,t/700);
    ctx.fillStyle='#fff';
    ctx.beginPath();ctx.arc(x,y,2.6,0,6.283);ctx.fill();
  }
  function drawBurst(b,now){
    var age=(now-b.t0)/1150;
    if(age>1)return false;
    var ease=1-Math.pow(1-age,3);
    var R=42+ease*170,alpha=1-age*.85;
    ctx.save();ctx.translate(b.x,b.y);
    ctx.globalAlpha=alpha;
    ctx.strokeStyle=COL;ctx.shadowColor=COL;ctx.shadowBlur=16;
    // outer + inner magic circles
    ctx.lineWidth=2.4;
    ctx.beginPath();ctx.arc(0,0,R,0,6.283);ctx.stroke();
    ctx.lineWidth=1;
    ctx.beginPath();ctx.arc(0,0,R*.78,0,6.283);ctx.stroke();
    ctx.beginPath();ctx.arc(0,0,R*.42,0,6.283);ctx.stroke();
    // rotating rune ring
    ctx.fillStyle=COL;ctx.font='15px "JetBrains Mono",monospace';
    ctx.textAlign='center';ctx.textBaseline='middle';
    for(var i=0;i<12;i++){
      var a=now/650+i/12*6.283;
      ctx.save();
      ctx.translate(Math.cos(a)*R*.89,Math.sin(a)*R*.89);
      ctx.rotate(a+1.57);
      ctx.fillText(RUNES[i%RUNES.length],0,0);
      ctx.restore();
    }
    // hexagram-ish star polygon
    for(var tri=0;tri<2;tri++){
      ctx.beginPath();
      for(var j=0;j<=3;j++){
        var a2=-now/800+tri*3.1416+j/3*6.283;
        var px=Math.cos(a2)*R*.66,py=Math.sin(a2)*R*.66;
        if(j===0)ctx.moveTo(px,py);else ctx.lineTo(px,py);
      }
      ctx.stroke();
    }
    // radial rays
    ctx.lineWidth=1.4;
    for(var k=0;k<12;k++){
      var a3=k/12*6.283+age*.7;
      var r1=R*.95,r2=R*(1.08+((k%3)*.07));
      ctx.beginPath();
      ctx.moveTo(Math.cos(a3)*r1,Math.sin(a3)*r1);
      ctx.lineTo(Math.cos(a3)*r2,Math.sin(a3)*r2);
      ctx.stroke();
    }
    ctx.restore();ctx.globalAlpha=1;ctx.shadowBlur=0;
    drawStar(b.x,b.y,22*(1-age*.4),alpha,now/500);
    return true;
  }
  function tick(){
    var now=performance.now();
    if(!document.body.contains(intro))return;
    frame++;
    ctx.clearRect(0,0,W,H);
    ctx.globalCompositeOperation='lighter';
    // ambient drifting motes
    for(var i=0;i<ambient.length;i++){
      var m=ambient[i];
      m.y-=m.s;m.x+=Math.sin(now/1400+m.ph)*.14;
      if(m.y<-4){m.y=H+4;m.x=Math.random()*W;}
      ctx.globalAlpha=.16+.14*Math.sin(now/700+m.ph);
      ctx.fillStyle=COL;
      ctx.beginPath();ctx.arc(m.x,m.y,m.r,0,6.283);ctx.fill();
    }
    ctx.globalAlpha=1;
    drawTrail();
    for(var ti=trail.length-1;ti>=0;ti--){
      trail[ti].life-=.045;
      if(trail[ti].life<=0)trail.splice(ti,1);
    }
    // stardust: swirl / vortex attraction to wand tip
    for(var di=dust.length-1;di>=0;di--){
      var p=dust[di];
      if(mouse.active){
        var dx=mouse.x-p.x,dy=mouse.y-p.y;
        var dist=Math.hypot(dx,dy)||1;
        if(dist<190){
          var pull=.028*(1-dist/190);
          var orbit=.055*(1-dist/190);
          p.vx+=dx/dist*pull - dy/dist*orbit;
          p.vy+=dy/dist*pull + dx/dist*orbit;
        }
      }
      p.vx*=.965;p.vy=p.vy*.965-.012;
      p.x+=p.vx;p.y+=p.vy;p.life-=p.decay;
      if(p.life<=0){dust.splice(di,1);continue;}
      var tw=.55+.45*Math.sin(now/130+p.ph);
      if(p.star)drawStar(p.x,p.y,p.r*3.4,p.life*tw,p.ph+now/900);
      else{
        ctx.globalAlpha=p.life*tw;
        ctx.fillStyle=Math.random()<.12?'#fff':COL;
        ctx.shadowColor=COL;ctx.shadowBlur=7;
        ctx.beginPath();ctx.arc(p.x,p.y,p.r,0,6.283);ctx.fill();
        ctx.shadowBlur=0;ctx.globalAlpha=1;
      }
    }
    // floating runes
    ctx.textAlign='center';ctx.textBaseline='middle';
    for(var ri=runes.length-1;ri>=0;ri--){
      var rn=runes[ri];
      rn.x+=rn.vx+Math.sin(now/500+rn.size)*.18;
      rn.y+=rn.vy;rn.life-=.011;
      if(rn.life<=0){runes.splice(ri,1);continue;}
      ctx.save();ctx.translate(rn.x,rn.y);ctx.rotate(rn.rot);
      ctx.globalAlpha=rn.life*.85;
      ctx.fillStyle=COL;ctx.shadowColor=COL;ctx.shadowBlur=9;
      ctx.font=rn.size+'px "JetBrains Mono",monospace';
      ctx.fillText(rn.ch,0,0);
      ctx.restore();
    }
    ctx.globalAlpha=1;ctx.shadowBlur=0;
    bursts=bursts.filter(function(b){return drawBurst(b,now);});
    drawWand(now);
    ctx.globalCompositeOperation='source-over';
    requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);
})();
