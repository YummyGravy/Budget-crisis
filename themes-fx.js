/* Animated backgrounds copied from the Theme Kit (theme-kit/theme-effects.js). */
var $=function(id){return document.getElementById(id)};
/* Animated theme backgrounds: falling snow/rain/leaves + gravy flow (#wx div), starfield + circuit board (#stars canvas).
   Needs <div id="wx" aria-hidden="true"></div> and <canvas id="stars" aria-hidden="true"></canvas> as first children of <body>,
   plus a $ helper: const $=id=>document.getElementById(id). Respects html.noanim (animations off). */
/* ---------- falling weather: each particle has its own rate ---------- */
(function(){const box=$("wx");if(!box)return;const de=document.documentElement,R=(a,b)=>a+Math.random()*(b-a);let cur="";
 function build(id){box.textContent="";
  if(id==="fall")for(let i=0;i<16;i++){const d=R(11,24),near=Math.random()<.35,s=near?R(26,36):R(14,22),p=document.createElement("span");p.className="lf c"+(i%4);
   p.style.cssText=`--fps:20;--x:${R(-4,98).toFixed(1)}%;--y:${R(5,85).toFixed(0)}vh;--s:${s.toFixed(0)}px;--d:${d.toFixed(1)}s;--dl:${(-R(0,d)).toFixed(1)}s;--dx:${R(-60,90).toFixed(0)}px;--sw:${R(2.2,4.5).toFixed(1)}s;--a:${R(10,34).toFixed(0)}px;--o:${near?.95:.7}`;
   p.append(document.createElement("i"));p.style.setProperty('--n',Math.max(1,Math.round(parseFloat(p.style.getPropertyValue('--d'))*20)));if(p.style.getPropertyValue('--sw'))p.style.setProperty('--n2',Math.max(1,Math.round(parseFloat(p.style.getPropertyValue('--sw'))*20)));box.append(p)}
  if(id==="winter")for(let i=0;i<46;i++){const z=Math.random(),s=2+z*4.5,d=R(9,16)-z*4,p=document.createElement("span");p.className="sf";
   p.style.cssText=`--fps:20;--x:${R(-3,100).toFixed(1)}%;--y:${R(3,90).toFixed(0)}vh;--s:${s.toFixed(1)}px;--d:${d.toFixed(1)}s;--dl:${(-R(0,d)).toFixed(1)}s;--dx:${R(-50,30).toFixed(0)}px;--sw:${R(2.5,5).toFixed(1)}s;--a:${R(6,18).toFixed(0)}px;--o:${(.55+z*.45).toFixed(2)}`;
   p.append(document.createElement("i"));p.style.setProperty('--n',Math.max(1,Math.round(parseFloat(p.style.getPropertyValue('--d'))*20)));if(p.style.getPropertyValue('--sw'))p.style.setProperty('--n2',Math.max(1,Math.round(parseFloat(p.style.getPropertyValue('--sw'))*20)));box.append(p)}
  if(id==="gravy"){["a","b","c"].forEach(k=>{const g=document.createElement("div");g.className="gv "+k;box.append(g)});
   const lanes=[18,42,64,30,55];for(let i=0;i<5;i++){const d=R(22,38),p=document.createElement("span");p.className="tk";const r0=R(-40,40);
    p.style.cssText=`--fps:20;--x:${(lanes[i]+R(-5,5)).toFixed(1)}%;--y:${R(10,80).toFixed(0)}vh;--s:${R(56,84).toFixed(0)}px;--d:${d.toFixed(1)}s;--dl:${(-R(0,d)).toFixed(1)}s;--dx:${R(-30,30).toFixed(0)}px;--r0:${r0.toFixed(0)}deg;--r1:${(r0+R(-70,70)).toFixed(0)}deg;--b:${R(1.8,3.2).toFixed(1)}s`;
    p.append(document.createElement("i"));p.style.setProperty('--n',Math.max(1,Math.round(parseFloat(p.style.getPropertyValue('--d'))*20)));if(p.style.getPropertyValue('--sw'))p.style.setProperty('--n2',Math.max(1,Math.round(parseFloat(p.style.getPropertyValue('--sw'))*20)));box.append(p)}}
  if(id==="forestrain")for(let i=0;i<80;i++){const z=Math.random(),d=1.15-z*.5+R(-.08,.08),p=document.createElement("span");p.className="rd";
   p.style.cssText=`--fps:20;--x:${R(-2,125).toFixed(1)}%;--y:${R(3,90).toFixed(0)}vh;--l:${(14+z*20).toFixed(0)}px;--d:${d.toFixed(2)}s;--dl:${(-R(0,d)).toFixed(2)}s;--o:${(.22+z*.45).toFixed(2)}`;p.style.setProperty('--n',Math.max(1,Math.round(parseFloat(p.style.getPropertyValue('--d'))*20)));box.append(p)}
  if(id==="spring")for(let i=0;i<54;i++){const z=Math.random(),d=1.4-z*.65+R(-.1,.1),p=document.createElement("span");p.className="rd";
   p.style.cssText=`--fps:20;--x:${R(-2,125).toFixed(1)}%;--y:${R(3,90).toFixed(0)}vh;--l:${(12+z*16).toFixed(0)}px;--d:${d.toFixed(2)}s;--dl:${(-R(0,d)).toFixed(2)}s;--o:${(.28+z*.4).toFixed(2)}`;p.style.setProperty('--n',Math.max(1,Math.round(parseFloat(p.style.getPropertyValue('--d'))*20)));if(p.style.getPropertyValue('--sw'))p.style.setProperty('--n2',Math.max(1,Math.round(parseFloat(p.style.getPropertyValue('--sw'))*20)));box.append(p)}}
 function sync(){const id=de.getAttribute("data-scheme")||"";if(id===cur)return;cur=id;build(["fall","winter","spring","gravy","forestrain"].includes(id)?id:"")}
 new MutationObserver(sync).observe(de,{attributes:true,attributeFilter:["data-scheme"]});sync()})();

/* ---------- moving backgrounds: Star Trek stars, Matrix rain ---------- */
(function(){let cv=null,ctx=null,raf=0,mode="",W=0,H=0,last=0,acc=0,S=[],D=[];const rq=matchMedia("(prefers-reduced-motion: reduce)");
 const still=()=>rq.matches||document.documentElement.classList.contains("noanim")||document.documentElement.classList.contains("bpidle");
 const CH="アイウエオカキクケコサシスセソタチツテトナニヌネノハヒフヘホマミムメモヤユヨラリルレロワヲン0123456789Z:.=*+-<>|";const FS=16;
 function size(){const d=Math.min(mode==="stars"?1:1.5,devicePixelRatio||1);W=innerWidth;H=innerHeight;cv.width=Math.round(W*d);cv.height=Math.round(H*d);ctx.setTransform(d,0,0,d,0,0);
  if(mode==="stars"){const n=Math.round(Math.min(320,Math.max(120,W*H/4200)));while(S.length<n)S.push(mk(Math.random()));S.length=n}
  else circuit(d)}
 const SC=["255,255,255","255,255,255","200,220,255","200,220,255","90,150,255","120,170,255","255,80,60","255,120,70","255,220,90","255,200,60"];function mk(z){return{x:Math.random()*2-1,y:Math.random()*2-1,z:z,c:SC[(Math.random()*SC.length)|0]}}
 function stars(dt){ctx.clearRect(0,0,W,H);const cx=W/2,cy=H/2,f=Math.max(W,H)*.32,sp=dt*.000055;
  for(const s of S){s.z-=sp;if(s.z<=.03){Object.assign(s,mk(1))}
   const x=cx+s.x/s.z*f,y=cy+s.y/s.z*f;if(x<-20||x>W+20||y<-20||y>H+20){Object.assign(s,mk(.6+Math.random()*.4));continue}
   const tz=Math.min(1.2,s.z+.02),tx=cx+s.x/tz*f,ty=cy+s.y/tz*f,near=1-s.z,a=Math.min(1,near*1.5+.35);
   const w=Math.max(.7,near*2.4);ctx.lineCap="round";ctx.strokeStyle="rgba("+s.c+","+(a*.85).toFixed(3)+")";ctx.lineWidth=w;ctx.beginPath();ctx.moveTo(tx,ty);ctx.lineTo(x+.01,y);ctx.stroke();ctx.fillStyle="rgba("+s.c+","+a.toFixed(3)+")";ctx.beginPath();ctx.arc(x,y,w*.75,0,6.283);ctx.fill()}}
 let T=[],P=[],BG=null;
 function circuit(dpr){T=[];P=[];const G=26,cols=Math.ceil(W/G)+1,rows=Math.ceil(H/G)+1,used=new Set(),DIR=[[1,0],[1,1],[0,1],[-1,1],[-1,0],[-1,-1],[0,-1],[1,-1]],n=Math.round(W*H/5200);
  for(let i=0;i<n;i++){let x=(Math.random()*cols)|0,y=(Math.random()*rows)|0;if(used.has(x+","+y))continue;let di=((Math.random()*4)|0)*2;const pts=[[x*G,y*G]],len=3+((Math.random()*12)|0);used.add(x+","+y);
   for(let k=0;k<len;k++){if(k>0&&Math.random()<.22){const nd=(di+(Math.random()<.5?1:7))%8;pts.push([x*G,y*G]);di=nd}
    const nx=x+DIR[di][0],ny=y+DIR[di][1];if(used.has(nx+","+ny)||nx<0||ny<0||nx>cols||ny>rows)break;x=nx;y=ny;used.add(x+","+y)}
   pts.push([x*G,y*G]);const segs=[];let L=0;for(let j=1;j<pts.length;j++){const l=Math.hypot(pts[j][0]-pts[j-1][0],pts[j][1]-pts[j-1][1]);segs.push(l);L+=l}if(L>G)T.push({pts,segs,L})}
  BG=document.createElement("canvas");BG.width=Math.round(W*dpr);BG.height=Math.round(H*dpr);const g=BG.getContext("2d");g.setTransform(dpr,0,0,dpr,0,0);
  g.fillStyle="#020A05";g.fillRect(0,0,W,H);
  const rg=g.createRadialGradient(W/2,H/2,0,W/2,H/2,Math.max(W,H)*.7);rg.addColorStop(0,"rgba(0,60,25,.35)");rg.addColorStop(1,"rgba(0,0,0,0)");g.fillStyle=rg;g.fillRect(0,0,W,H);
  g.lineCap="round";g.lineJoin="round";
  for(let c=0;c<Math.round(W*H/90000);c++){const w=40+Math.random()*60,hh=24+Math.random()*40,x=Math.random()*W,y=Math.random()*H;g.fillStyle="rgba(10,30,18,.9)";g.strokeStyle="rgba(60,200,110,.28)";g.lineWidth=1.2;g.fillRect(x,y,w,hh);g.strokeRect(x,y,w,hh);
   g.strokeStyle="rgba(60,200,110,.22)";for(let q=6;q<w-3;q+=7){g.beginPath();g.moveTo(x+q,y);g.lineTo(x+q,y-5);g.moveTo(x+q,y+hh);g.lineTo(x+q,y+hh+5);g.stroke()}}
  for(const t of T){g.strokeStyle="rgba(40,190,95,.24)";g.lineWidth=1.6;g.beginPath();g.moveTo(t.pts[0][0],t.pts[0][1]);for(const q of t.pts.slice(1))g.lineTo(q[0],q[1]);g.stroke();
   for(const e of [t.pts[0],t.pts[t.pts.length-1]]){g.fillStyle="#020A05";g.strokeStyle="rgba(70,220,120,.4)";g.lineWidth=1.3;g.beginPath();g.arc(e[0],e[1],3.2,0,6.283);g.fill();g.stroke()}}
  const np=Math.max(6,Math.round(T.length*.3));for(let i=0;i<np;i++)P.push(mkP(Math.random()))}
 function mkP(f){const t=T[(Math.random()*T.length)|0];return{t,d:f*t.L,sp:.05+Math.random()*.07}}
 function at(t,d){d=Math.max(0,Math.min(t.L,d));for(let j=0;j<t.segs.length;j++){if(d<=t.segs[j]||j===t.segs.length-1){const a=t.pts[j],b=t.pts[j+1],k=t.segs[j]?d/t.segs[j]:0;return[a[0]+(b[0]-a[0])*k,a[1]+(b[1]-a[1])*k]}d-=t.segs[j]}}
 function circ(dt){if(!BG||!T.length)return;ctx.drawImage(BG,0,0,W,H);ctx.lineCap="round";
  for(const p of P){p.d+=p.sp*dt;if(p.d>p.t.L+18){Object.assign(p,mkP(0))}
   const h1=at(p.t,p.d),h2=at(p.t,p.d-18);ctx.strokeStyle="rgba(90,255,150,.35)";ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(h2[0],h2[1]);ctx.lineTo(h1[0],h1[1]);ctx.stroke();
   ctx.fillStyle="rgba(90,255,150,.18)";ctx.beginPath();ctx.arc(h1[0],h1[1],6,0,6.283);ctx.fill();ctx.fillStyle="#C8FFD9";ctx.beginPath();ctx.arc(h1[0],h1[1],1.9,0,6.283);ctx.fill()}}
 function loop(t){const dt=Math.min(60,last?t-last:16);last=t;
  acc+=dt;if(mode==="stars"){if(acc>=41){stars(acc);acc=0}}else if(acc>=50){circ(acc);acc=0}
  if(cv&&!still())raf=requestAnimationFrame(loop)}
 function paintStill(){if(mode==="stars")stars(0);else circ(0)}
 function start(m){if(cv&&mode===m){restart();return}stop();mode=m;cv=document.createElement("canvas");cv.id="stars";cv.setAttribute("aria-hidden","true");document.body.prepend(cv);ctx=cv.getContext("2d");S=[];D=[];size();restart()}
 function restart(){cancelAnimationFrame(raf);last=0;if(still())paintStill();else raf=requestAnimationFrame(loop)}
 function stop(){cancelAnimationFrame(raf);if(cv)cv.remove();cv=null;ctx=null;mode=""}
 function check(){const s=document.documentElement.classList.contains("plainbg")?"":document.documentElement.getAttribute("data-scheme");s==="startrek"?start("stars"):s==="matrix"?start("rain"):stop()}
 window.bgCheck=check;
 addEventListener("resize",()=>{if(cv){size();if(still())paintStill()}});
 document.addEventListener("visibilitychange",()=>{if(!cv)return;if(document.hidden)cancelAnimationFrame(raf);else restart()});
 const s0=window.setScheme;window.setScheme=function(id){const t=s0(id);check();return t};window.bgCheck=check;check()})();

