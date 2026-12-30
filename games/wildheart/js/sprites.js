'use strict';
/* ============ Wildheart sprites: primitives, paperdoll, bear forms, monsters, bosses, icons ============ */
let SX=0,SY=0,SF=1,SZ=1,FLASH=false;const GLOWS=[];
function E(x,y,rx,ry,c1,c2){C.beginPath();C.ellipse(x,y,Math.max(.1,rx),Math.max(.1,ry),0,0,6.283);if(FLASH)C.fillStyle='#fff';else if(c2){const g=C.createRadialGradient(x-rx*.35,y-ry*.45,0,x,y,Math.max(rx,ry)*1.15);g.addColorStop(0,c1);g.addColorStop(1,c2);C.fillStyle=g}else C.fillStyle=c1;C.fill()}
function L(p,w,c){C.beginPath();C.moveTo(p[0],p[1]);for(let i=2;i<p.length;i+=2)C.lineTo(p[i],p[i+1]);C.lineWidth=w;C.lineCap='round';C.lineJoin='round';C.strokeStyle=FLASH?'#fff':c;C.stroke()}
function Qc(x1,y1,cx,cy,x2,y2,w,c){C.beginPath();C.moveTo(x1,y1);C.quadraticCurveTo(cx,cy,x2,y2);C.lineWidth=w;C.lineCap='round';C.strokeStyle=FLASH?'#fff':c;C.stroke()}
function PG(p,c1,c2){C.beginPath();C.moveTo(p[0],p[1]);let x0=1e9,x1=-1e9,y0=1e9,y1=-1e9;for(let i=0;i<p.length;i+=2){if(i)C.lineTo(p[i],p[i+1]);x0=Math.min(x0,p[i]);x1=Math.max(x1,p[i]);y0=Math.min(y0,p[i+1]);y1=Math.max(y1,p[i+1])}C.closePath();
  if(FLASH)C.fillStyle='#fff';else if(c2){const g=C.createLinearGradient(x0,y0,x1,y1);g.addColorStop(0,c1);g.addColorStop(1,c2);C.fillStyle=g}else C.fillStyle=c1;C.fill()}
function GL(x,y,r,c){GLOWS.push({x:SX+x*SF*SZ,y:SY+y*SZ,r:r*SZ,c})}
function glowAt(x,y,r,c){const g=C.createRadialGradient(x,y,0,x,y,r);g.addColorStop(0,c);g.addColorStop(1,'rgba(0,0,0,0)');C.fillStyle=g;C.fillRect(x-r,y-r,2*r,2*r)}
function flame(x,y,s,t,seed){const f=Math.sin(t*15+seed)*1.3,f2=Math.sin(t*23+seed*2);glowAt(x,y-5*s,20*s,'rgba(255,120,30,.38)');
  C.fillStyle='rgba(255,100,20,.8)';C.beginPath();C.moveTo(x-4*s,y);C.quadraticCurveTo(x-4.5*s,y-6*s,x+f*s,y-(14+f2*1.5)*s);C.quadraticCurveTo(x+4.5*s,y-6*s,x+4*s,y);C.fill();
  C.fillStyle='rgba(255,215,120,.9)';C.beginPath();C.moveTo(x-2.2*s,y);C.quadraticCurveTo(x-2.2*s,y-4*s,x+f*.5*s,y-(8+f2)*s);C.quadraticCurveTo(x+2.2*s,y-4*s,x+2.2*s,y);C.fill()}
const ANIMW={druid:11,bear:9,imp:15,ghoul:8,skel:10,archer:10,boneMage:10,spider:9,spiderling:9,hound:16,cultist:6,bomber:8,wraith:4,gargoyle:12,golem:5,lava:7,pitlord:6,sporeling:12,wolf:16,dire:9,raven:30,totem:6,npc:6,gorehorn:6,boneking:3,brood:9,ashlord:6,toad:12,yeti:7,frostTroll:5,snowWolf:16,lizard:10,serpent:6,vine:4,swamptoad:8,bigtoad:8,hrimgar:5,ssaroth:4,belzarak:5,smith:4,ench:4};
const SPRBOX={default:[-75,-130,150,160],bear:[-60,-110,150,130],dire:[-60,-110,150,130],gorehorn:[-180,-240,340,280],boneking:[-110,-200,220,240],brood:[-200,-120,330,150],ashlord:[-180,-260,360,300],toad:[-120,-180,240,210],bigtoad:[-130,-130,260,160],
 hrimgar:[-200,-290,400,330],ssaroth:[-260,-200,520,240],belzarak:[-260,-340,520,380],pitlord:[-110,-170,220,200],golem:[-90,-150,180,170],frostTroll:[-90,-150,180,170],yeti:[-80,-130,170,150],serpent:[-90,-70,180,90]};
const FC=new Map();
function drawSprite(name,x,y,face,sz,t,mv,sw,fl,alpha,extra,tint){const[sx,sy]=toS(x,y);
  if(fl>0||C!==ctx){SX=sx;SY=sy;SF=face;SZ=sz;FLASH=fl>0;C.save();C.globalAlpha=alpha;C.translate(sx,sy);C.scale(face*sz,sz);try{(SPR[name]||SPR.imp)(t,mv,sw,extra)}catch(e){}C.restore();FLASH=false;return}
  const w0=ANIMW[name]||11;let tq,fk;if(mv){const N=8,fi=((Math.floor(t*w0/6.283*N)%N)+N)%N;tq=fi/N*6.283/w0;fk='m'+fi}else{const N=6,fi=((Math.floor(t*2.5/6.283*N)%N)+N)%N;tq=fi/N*6.283/2.5;fk='i'+fi}
  const swi=sw>0?Math.min(3,Math.ceil(sw/.2*3)):0,swq=swi?swi/3*.2:0,ek=extra?JSON.stringify(extra):'',key=name+'|'+ek+'|'+fk+'|'+swi+'|'+(tint||'')+'|'+RS;
  let e=FC.get(key);
  if(!e){const B=SPRBOX[name]||SPRBOX.default,c=document.createElement('canvas');c.width=Math.ceil(B[2]*RS);c.height=Math.ceil(B[3]*RS);const g=c.getContext('2d');g.scale(RS,RS);g.translate(-B[0],-B[1]);
    const kC=C,ksx=SX,ksy=SY,ksf=SF,ksz=SZ,gl0=GLOWS.length;C=g;SX=0;SY=0;SF=1;SZ=1;FLASH=false;
    try{(SPR[name]||SPR.imp)(tq,mv,swq,extra)}catch(err){console.error(name,err)}
    if(tint){g.setTransform(1,0,0,1,0,0);g.globalCompositeOperation='source-atop';g.fillStyle=tint;g.fillRect(0,0,c.width,c.height)}
    const gl=GLOWS.splice(gl0);C=kC;SX=ksx;SY=ksy;SF=ksf;SZ=ksz;e={c,B,gl};FC.set(key,e);if(FC.size>900){let n=0;for(const k of FC.keys()){FC.delete(k);if(++n>150)break}}}
  ctx.save();ctx.globalAlpha=alpha;ctx.translate(sx,sy);ctx.scale(face*sz,sz);ctx.drawImage(e.c,e.B[0],e.B[1],e.B[2],e.B[3]);ctx.restore();
  for(const g of e.gl)GLOWS.push({x:sx+g.x*face*sz,y:sy+g.y*sz,r:g.r*sz,c:g.c})}
const shade=(hex,m)=>{const n=parseInt(hex.slice(1),16);return rgbS([n>>16,n>>8&255,n&255],m)};
const GLOWC={legendary:'rgba(255,150,50,.8)',unique:'rgba(255,200,100,.7)',set:'rgba(110,255,110,.6)',rw:'rgba(240,210,140,.6)'};

/* ---------- gear look ---------- */
function lookOf(eq){const o={};const g=it=>it?GLOWC[it.rar]:null,bc=it=>{const b=it&&baseByName(it.base);return b?b:null};
  const h=eq.helm,a=eq.armor,w=eq.weapon,s=eq.shield,gl=eq.gloves,bo=eq.boots;
  if(h){const b=bc(h);o.helm={v:b?b.v:'cap',c:b?b.col:'#7a5434',g:g(h)}}
  if(a){const b=bc(a);o.armor={v:b?b.v:'light',c:b?b.col:'#8a7458',g:g(a)}}
  if(w){const b=bc(w);o.wpn={v:b?b.v:'club',c:b?b.col:'#7a5432',g:g(w)}}
  if(s){const b=bc(s);o.off={v:b?b.v:'round',c:b?b.col:'#8a6a40',g:g(s)}}
  if(gl){const b=bc(gl);o.gloves=b?b.col:'#6a4a2a'}if(bo){const b=bc(bo);o.boots=b?b.col:'#5a3a20'}
  return o}
function drawWpn(v,c,g,t){const wood='#6b4a2a',dk=shade(c,.5),lt=shade(c,1.25);
  switch(v){
   case'club':L([0,10,0,-20],3,wood);E(0,-23,4.2,7.5,lt,dk);if(g)GL(0,-23,12,g);break;
   case'axe':L([0,10,0,-26],2.6,wood);PG([0,-27,9,-32,11,-19,0,-21],lt,dk);L([9,-32,11,-19],1,'#fff');if(g)GL(6,-25,12,g);break;
   case'mace':L([0,10,0,-20],2.8,wood);E(0,-24,5,5,lt,dk);for(const[a,b]of[[-6,-24],[6,-24],[0,-30],[-4,-28],[4,-28]])L([0,-24,a,b],1.6,lt);if(g)GL(0,-24,12,g);break;
   case'hammer':L([0,14,0,-28],3,wood);PG([-9,-36,9,-36,9,-26,-9,-26],lt,dk);L([-9,-36,9,-36],1,'rgba(255,255,255,.5)');if(g)GL(0,-31,14,g);break;
   case'staff':L([0,30,0,-36],3,c);L([0,-36,-3,-42],2,c);L([0,-36,3,-42],2,c);E(0,-40,3.8,3.8,'#f0ffe0','#4caa30');GL(0,-40,14,g||'rgba(150,255,120,.5)');break;
   case'spear':L([0,26,0,-40],2.4,wood);PG([0,-52,3.4,-41,0,-37,-3.4,-41],lt,dk);L([-3,-38,3,-38],1.6,'#c8a040');if(g)GL(0,-46,12,g);break;
   case'scythe':L([0,28,0,-40],2.6,'#4a3420');Qc(0,-40,-10,-46,-20,-30,3.2,lt);Qc(0,-40,-10,-43,-19,-31,1,'#fff');if(g)GL(-10,-40,14,g);break;
   case'sickle':L([0,8,0,-6],2.6,wood);Qc(0,-6,12,-14,2,-24,2.6,lt);if(g)GL(5,-14,10,g);break;
   case'sword':L([0,7,0,0],2.6,'#4a2e18');L([-5,0,5,0],2.4,'#c8a040');PG([-1.8,0,1.8,0,1.2,-28,0,-31,-1.2,-28],lt,dk);if(g)GL(0,-16,12,g);break;
   case'gsword':L([0,10,0,0],3,'#4a2e18');L([-7,0,7,0],2.8,'#c8a040');PG([-2.6,0,2.6,0,2,-42,0,-46,-2,-42],lt,dk);if(g)GL(0,-24,16,g);break;
   case'dagger':L([0,5,0,0],2.4,'#4a2e18');L([-3.5,0,3.5,0],2,'#c8a040');PG([-1.5,0,1.5,0,.8,-15,0,-17,-.8,-15],lt,dk);if(g)GL(0,-9,10,g);break;
   case'gaxe':L([0,20,0,-34],3,wood);PG([0,-36,12,-42,14,-24,0,-27],lt,dk);PG([0,-36,-12,-42,-14,-24,0,-27],lt,dk);if(g)GL(0,-32,16,g);break;
   case'claw':for(let k=0;k<3;k++)L([2,-2+k*2.5,14,-6+k*3],1.8,lt);if(g){GL(10,-3,10,g)}break;
   case'bow':Qc(0,-26,13,0,0,26,2.6,c);L([0,-26,-2,0,0,26],.8,'#e8e0d0');if(g)GL(6,0,14,g);break;
   case'pistol':PG([-2,0,3,-1,4,6,0,7],'#4a3020','#2a1a10');L([0,-2,15,-3],3.2,shade('#8a8a92',1));L([2,-3,5,-6],1.4,'#555');if(g)GL(14,-3,10,g);break;
   case'rifle':PG([-10,1,0,-2,0,3,-10,5],'#5a3a20','#2a1a10');L([0,-1,28,-3],3,'#8a8a92');L([0,0,18,-1],2.4,'#6a4a2a');if(g)GL(26,-3,12,g);break;
   case'wand':L([0,4,0,-16],2.2,c);E(0,-18,2.6,2.6,'#ffe8ff','#a050e8');GL(0,-18,10,g||'rgba(200,120,255,.6)');break;
   default:L([0,10,0,-20],3,wood);E(0,-23,4,7,lt,dk)}}
const RANGEDV=new Set(['bow','pistol','rifle','claw']);
function drawOff(o){if(!o)return;const c=o.c,dk=shade(c,.45),lt=shade(c,1.25);
  if(o.v==='orb'){const bob=Math.sin(performance.now()/300)*2;E(-12,-36+bob,4.5,4.5,'#ffffff',c);GL(-12,-36+bob,16,o.g||'rgba(150,210,255,.6)');return}
  if(o.v==='totem'){L([-11,-6,-11,-44],3,c);E(-11,-46,3.5,4,lt,dk);L([-14,-40,-8,-40],1.5,'#e8e0c8');GL(-11,-46,10,o.g||'rgba(130,255,170,.4)');return}
  if(o.v==='tower')PG([-17,-46,-5,-48,-4,-14,-16,-12],lt,dk);else if(o.v==='kite')PG([-16,-44,-5,-46,-5,-24,-10,-12,-15,-24],lt,dk);else{E(-11,-30,7,9,lt,dk);E(-11,-30,2,2.4,'#d8b050','#6a4a10')}
  if(o.g)GL(-11,-30,14,o.g)}
function drawHelm(h){if(!h){PG([-7,-50,-6,-58,1,-62,8,-57,8.5,-51,5,-55,-2,-56,-4,-45],'#4a7a30','#16280c');drawAntlers('#efe3be');return}
  const c=h.c,dk=shade(c,.45),lt=shade(c,1.25);
  switch(h.v){
   case'cap':PG([-5.5,-52,-4,-58,2,-60,7.5,-56,7.5,-52],lt,dk);break;
   case'pelt':E(1,-56,8,5.5,lt,dk);E(-4,-60,2.4,2.4,dk);E(4,-61,2.4,2.4,dk);E(8,-53,3.5,2.6,lt,dk);E(5,-57,.9,.9,'#1a0a00');L([-6,-53,-9,-40],3,dk);break;
   case'antlers':PG([-7,-50,-6,-58,1,-62,8,-57,8.5,-51,5,-55,-2,-56,-4,-45],shade(c,.6),shade(c,.25));drawAntlers(c);break;
   case'horned':PG([-6,-50,-5.5,-58,1.5,-61,8,-57,8,-50],lt,dk);Qc(-4,-58,-10,-62,-9,-70,2.4,'#e8e0c8');Qc(6,-59,12,-62,12,-70,2.4,'#e8e0c8');break;
   case'bone':E(1.5,-53,7,7.5,'#f8f0dc','#9a927c');E(-.5,-53,1.8,2,'#1a0808');E(4,-53,1.8,2,'#1a0808');L([-1,-47,5,-47],1.4,'#8a8272');break;
   case'great':PG([-6,-46,-6,-58,1,-61,8.5,-58,8.5,-46],lt,dk);L([1,-52,8.5,-52],1.6,'#111');L([1,-60,1,-46],1,'rgba(255,255,255,.3)');break;
   case'circlet':E(1,-56,5.5,3.2,'#5a3a20','#2a1a10');L([-5,-53,7.5,-53],1.8,c);E(6,-53.5,1.4,1.4,'#9ad8ff');GL(6,-53.5,5,'rgba(150,220,255,.7)');break;
   case'crown':PG([-5,-55,-5,-62,-2,-58,1,-64,4,-58,7,-62,7.5,-55],lt,dk);E(1,-57,1.3,1.3,'#e02040');break
   default:if(typeof drawDripHat==='function')drawDripHat(h)}
  if(h.g)GL(1,-56,14,h.g)}
function drawAntlers(c){Qc(-3,-58,-10,-66,-14,-77,2.4,c);L([-9,-66,-16,-68],1.8,c);L([-12,-71,-8,-79],1.6,c);Qc(4,-59,10,-68,9,-80,2.4,c);L([9,-67,16,-70],1.8,c);L([10,-74,15,-80],1.6,c)}
function drawTorso(a,w){if(!a){PG([-9,-45,9,-45,11,-16,0,-14,-10,-16],'#6e8a4a','#2a3a1a');return}
  const c=a.c,dk=shade(c,.42),lt=shade(c,1.25);
  switch(a.v){
   case'robe':PG([-9,-45,9,-45,13,-12,0,-9,-12,-12],lt,dk);L([2,-41,4,-14],1,'rgba(0,0,0,.28)');L([-9,-44,9,-44],1.4,'#d8b050');L([-12,-12,13,-12],1.4,'#d8b050');break;
   case'light':PG([-9,-45,9,-45,11,-17,0,-15,-10,-17],lt,dk);L([-8,-44,8,-22],1.6,shade(c,.3));E(-7,-43,4,3,lt,dk);E(7,-43,4,3,lt,dk);break;
   case'chain':PG([-9,-45,9,-45,11,-14,0,-12,-10,-14],lt,dk);for(let y=-42;y<-16;y+=4)for(let x=-7;x<9;x+=4)E(x+(y%8?2:0),y,.8,.6,'rgba(255,255,255,.35)');E(-7,-43,4,3,lt,dk);E(7,-43,4,3,lt,dk);break;
   case'scale':PG([-9,-45,9,-45,11,-15,0,-13,-10,-15],lt,dk);for(let y=-41;y<-17;y+=4)for(let x=-6;x<9;x+=4)Qc(x-2,y,x,y+2.5,x+2,y,1,'rgba(0,0,0,.35)');break;
   case'plate':PG([-9,-45,9,-45,10,-18,0,-16,-9,-18],lt,dk);L([2,-43,3,-20],1,'rgba(255,255,255,.35)');E(-8,-43,5.5,4,lt,dk);E(8,-43,5.5,4,lt,dk);PG([-9,-20,10,-20,11,-13,-10,-13],shade(c,.9),shade(c,.4));break;
   case'bone':PG([-9,-45,9,-45,11,-16,0,-14,-10,-16],'#3a3028','#1a1410');for(let k=0;k<4;k++)Qc(-6,-40+k*5,1,-37+k*5,8,-40+k*5,2,c);E(-8,-44,4,3.4,'#f0e8d0','#8a8270');E(8,-44,4,3.4,'#f0e8d0','#8a8270');break;
   case'bark':PG([-9,-45,9,-45,11,-15,0,-13,-10,-15],lt,dk);for(const[x,y]of[[-5,-38],[4,-30],[-3,-24],[5,-40]])PG([x-3,y-3,x+3,y-3,x+3,y+3,x-3,y+3],shade(c,1.1),shade(c,.5));E(-6,-44,3,1.6,'#5a9a3a');E(6,-25,2.5,1.4,'#5a9a3a');break;
   default:PG([-9,-45,9,-45,11,-16,0,-14,-10,-16],lt,dk)}
  if(a.g)GL(0,-30,18,a.g)}

/* ---------- characters ---------- */
const SPR={
 druid(t,mv,sw,lk){lk=lk||{};const w=mv?Math.sin(t*11):0,bob=mv?Math.abs(Math.cos(t*11))*1.6:Math.sin(t*2)*.6,lu=clamp(sw/.2,0,1);C.translate(0,-bob);
  const bootC=lk.boots||'#3a2a1a',glv=lk.gloves||'#e8c098';
  if(!lk.cape)PG([-9,-46,5,-46,3,-10,-16+w*2.5,-5],'#2a4a1c','#101e08');
  L([-3,-16,-3-w*5,-1],5,'#2a1d12');E(-3-w*5,-1.5,4,2.4,shade(bootC,.9),shade(bootC,.4));
  L([3,-16,3+w*5,-1],5,'#3b2a1a');E(3+w*5,-1.5,4.2,2.4,shade(bootC,1.1),shade(bootC,.45));if(lk.boots){L([-3-w*3,-9,-3-w*5,-2],5.2,shade(bootC,.8));L([3+w*3,-9,3+w*5,-2],5.2,bootC)}
  L([-7,-42,-11,-27],4.2,'#2a4a1c');E(-11,-27,2.4,2.4,glv);
  drawTorso(lk.armor);
  PG([-10.5,-28,10.5,-28,11,-23.5,-11,-23.5],'#a8823a','#4a3412');E(0,-25.8,2.3,2.1,'#fff0a0','#8a6a20');
  E(1.5,-51,6,7,'#f4d0a6','#9a6a46');E(4.5,-51,1,1.2,'#1a1008');L([3,-46.5,6,-47],.8,'rgba(80,40,20,.6)');
  drawHelm(lk.helm);
  const wp=lk.wpn,rngd=wp&&RANGEDV.has(wp.v),a=rngd?-.2-lu*.3:-lu*1.1+(mv?w*.06:0);
  C.save();C.translate(9,-35);C.rotate(a);L([0,0,3,9],4.2,lk.armor?shade(lk.armor.c,.8):'#5e8c3e');E(3,9.5,2.4,2.4,glv);C.translate(3,10);if(rngd)C.rotate(Math.PI/2*.0);
  if(wp)drawWpnAt(wp,t);else{L([1,20,1,-44],3,'#6b4a2a');E(1,-46,3.6,3.6,'#f0ffe0','#4caa30')}
  C.restore();
  if(!wp){const ox=9+4*Math.cos(a)+(48)*Math.sin(a),oy=-35+4*Math.sin(a)-(48-10)*Math.cos(a);GL(ox,oy-bob,16,'rgba(150,255,120,.55)')}
  drawOff(lk.off)},
 imp(t,mv,sw){const w=mv?Math.sin(t*15):0,lu=clamp(sw/.22,0,1);
  Qc(-6,-14,-16,-14,-18,-25,2,'#8a2a18');PG([-20,-27,-17,-23,-15,-27],'#8a2a18');
  L([-3,-12,-3-w*4,-1],3,'#5a1a10');L([3,-12,3+w*4,-1],3,'#6a2014');
  E(0,-18,7,9,'#e0624a','#5a140a');L([5,-20,10+lu*7,-15-lu*2],2.6,'#b84028');L([10+lu*7,-15-lu*2,13+lu*8,-14-lu*2],1.2,'#fff');
  E(1,-30,7,6.5,'#ea6a50','#6a1a0c');PG([-4,-34,-8,-45,-1,-36],'#f8ecd0','#7a6a50');PG([4,-35,6,-46,7.5,-34],'#f8ecd0','#7a6a50');
  E(4.2,-31,1.6,1.4,'#fff4a0','#ffb000');E(-.6,-31,1.4,1.3,'#fff4a0','#ffb000');GL(2,-31,7,'rgba(255,210,60,.7)');L([2,-26.5,6,-27],1,'#300')},
 ghoul(t,mv,sw){const w=mv?Math.sin(t*8):0,lu=clamp(sw/.22,0,1);
  L([-5,-18,-5-w*5,-1],4.5,'#34442f');L([4,-18,4+w*5,-1],4.5,'#44563e');L([-6,-30,-10,-14],3.5,'#5a7252');
  E(-1,-24,11,12,'#94b08a','#28382a');for(let k=0;k<3;k++)Qc(-6,-28+k*4,-1,-25+k*4,4,-28+k*4,1,'rgba(30,40,25,.5)');
  E(9,-32,7,6.5,'#b2cca4','#3a5034');E(13,-28,4,2.5,'#5a3030','#2a1010');E(11,-34,1.5,1.3,'#ff4030');GL(11,-34,7,'rgba(255,50,30,.65)');
  L([5,-28,12+lu*8,-14-lu*6],3.5,'#86a07c');L([12+lu*8,-14-lu*6,15+lu*9,-11-lu*6],1.4,'#eee')},
 skel(t,mv,sw,bow){const w=mv?Math.sin(t*10):0,c='#f0e8d0',d='#a8a088',lu=clamp(sw/.22,0,1);
  L([-3,-19,-3-w*3,-10,-3-w*5,0],2.6,d);L([3,-19,3+w*3,-10,3+w*5,0],2.6,c);
  E(0,-20,5.5,2.6,c,d);L([0,-20,0,-36],2.4,d);for(let k=0;k<4;k++)Qc(-5,-34+k*3.5,0,-31.5+k*3.5,5,-34+k*3.5,1.7,c);
  L([-6,-37,6,-37],2.6,c);L([-6,-37,-8,-28,-7,-20],2,d);
  E(1,-44,6,6.5,'#fff8e4','#9a927c');E(2.5,-38,4,2,'#d8d0bc','#8a8272');
  E(-.5,-44,1.6,1.9,'#1a0808');E(3.8,-44,1.6,1.9,'#1a0808');E(3.8,-44,.7,.7,'#ff6040');GL(3.8,-44,5,'rgba(255,70,40,.55)');
  if(bow===1){L([6,-37,12,-32],2,c);Qc(12,-50,22,-32,12,-14,2.2,'#8a5a30');L([12,-50,12-lu*6,-32,12,-14],.8,'#ddd')}
  else if(bow===2){PG([-8,-38,8,-38,11,-4,-11,-4],'#3a4a7a','#0c1024');L([6,-37,12,-30],2,c);E(13,-30,3.5,3.5,'#e0f4ff','#3a7aff');GL(13,-30,12,'rgba(120,190,255,.7)');E(1,-46,6.5,5,'#3a4a7a','#0c1024')}
  else{C.save();C.translate(6,-37);C.rotate(-.9+lu*1.8);L([0,0,3,9],2,c);L([3,9,3,-16],2.4,'#c8d0d8');L([3,9,3,-16],.8,'#fff');L([-1,6,7,6],2,'#6a4a2a');C.restore()}},
 archer(t,mv,sw){SPR.skel(t,mv,sw,1)},boneMage(t,mv,sw){SPR.skel(t,mv,sw,2)},
 spider(t,mv,sw){const a=mv?t*18:0;
  for(let s=0;s<2;s++){const col=s?'#2e1e2a':'#180e16';for(let i=0;i<4;i++){const ph=Math.sin(a+i*1.6+s*3)*3,bx=-4+i*4,by=-12,kx=bx-10+i*7+ph,ky=-25-(i===0||i===3?0:3)-s*2,fx=bx-18+i*12+ph*1.5;Qc(bx,by,kx,ky,fx,-s*2,2.3,col)}}
  E(-14,-16,14,11,'#6a4462','#120812');E(-16,-21,3,5,'#e03030','#600808');E(-9,-20,5,3,'rgba(255,255,255,.12)');E(4,-13,9,7,'#563a50','#100610');
  L([11,-10,13,-5],1.6,'#ddd');L([9,-9,10,-4],1.6,'#ddd');E(10,-16,1.4,1.4,'#ff5050');E(7,-17,1.2,1.2,'#ff5050');GL(9,-16,8,'rgba(255,40,40,.6)')},
 spiderling(t,mv,sw){SPR.spider(t,mv,sw)},
 hound(t,mv,sw){const w=mv?Math.sin(t*16):0,lu=clamp(sw/.2,0,1);
  Qc(-14,-18,-22,-22,-26,-16,3,'#3a0c08');L([-10,-13,-10-w*6,-1],3.2,'#2a0806');L([8,-13,8+w*6,-1],3.2,'#2a0806');
  E(-1,-18,15,7.5,'#6a1a10','#1a0404');for(let k=0;k<5;k++){const x=-10+k*4;PG([x,-24,x+2,-30-rnd()*2,x+4,-24],'rgba(255,140,40,.9)','rgba(255,60,20,.6)')}GL(-2,-26,18,'rgba(255,100,30,.4)');
  L([-6,-13,-6+w*6,-1],3.4,'#4a120a');L([11,-13,11-w*6,-1],3.4,'#4a120a');
  const hx=15+lu*4;E(hx,-22,7,6,'#7a2014','#2a0806');E(hx+7,-19,5.5,3.2,'#6a1a10','#2a0806');PG([hx-4,-26,hx-2,-33,hx+1,-27],'#2a0806');
  if(lu>0)PG([hx+3,-17,hx+12,-18,hx+8,-14],'#ffcf80','#ff6020');E(hx+3,-23,1.4,1.2,'#ffe040');GL(hx+3,-23,7,'rgba(255,200,40,.8)')},
 cultist(t,mv,sw){const lu=clamp(sw/.4,0,1);PG([-9,-44,9,-44,13,-2,-13,-2],'#5a1020','#14040a');L([-9,-36,9,-36],1.4,'#c8a040');
  E(0,-48,7,7.5,'#4a0c18','#14040a');E(2,-47,4.5,4.5,'#0a0204');E(1,-47,1.1,1.1,'#ff3040');E(4,-47,1.1,1.1,'#ff3040');GL(2.5,-47,6,'rgba(255,40,60,.6)');
  L([8,-2,8,-60],2.4,'#3a2414');E(8,-62,3.4,4,'#e8e0c8','#8a8270');E(7,-62,.9,.9,'#3a0');GL(8,-62,12+lu*10,'rgba(200,60,255,.7)');L([5,-32,8,-36],3.5,'#5a1020')},
 bomber(t,mv,sw){const p=.5+.5*Math.sin(t*8);L([-4,-8,-5,-1],3,'#5a3a2a');L([4,-8,5,-1],3,'#5a3a2a');E(0,-17,11,11,'#a08060','#3a2418');E(1,-17,7,7,`rgba(255,${120+80*p|0},40,.9)`,'#7a2008');GL(1,-17,16+p*6,'rgba(255,140,40,.6)');
  E(1,-31,5,4.5,'#b09070','#4a3020');E(3,-32,1,1,'#ff0');L([-8,-20,-12,-14],2.5,'#7a5a40');L([9,-20,13,-14],2.5,'#7a5a40')},
 wraith(t,mv,sw){C.globalAlpha*=.75;const f=Math.sin(t*4)*2,lu=clamp(sw/.22,0,1);GL(0,-30,30,'rgba(120,200,255,.25)');
  PG([-10,-46,10,-46,8,-18,2,-8+f,-4,-14-f,-9,-6+f],'rgba(110,140,170,.85)','rgba(20,30,50,.3)');E(0,-50,7,8,'#5a6a80','#141c28');E(2,-49,4.5,5,'#05080c');
  E(.5,-49,1.2,1.2,'#9ff');E(3.5,-49,1.2,1.2,'#9ff');GL(2,-49,7,'rgba(140,255,255,.8)');L([7,-36,14+lu*8,-28],2.2,'rgba(140,170,200,.8)');L([14+lu*8,-28,17+lu*8,-26],1,'#dff')},
 gargoyle(t,mv,sw,ex){const dorm=ex&&ex.dorm,f=dorm?0:Math.sin(t*12),lift=dorm?0:6+Math.sin(t*3)*2;C.translate(0,-lift);
  if(dorm){PG([-12,-2,12,-2,10,4,-10,4],'#5a5a5a','#2a2a2a')}
  PG([-4,-34,-24,-46-f*6,-20,-30,-8,-26],'#7a7a80','#2e2e34');PG([4,-34,24,-46-f*6,20,-30,8,-26],'#8a8a90','#3a3a40');
  E(0,-22,10,12,'#8a8a90','#2e2e34');E(1,-38,7,6.5,'#9a9aa0','#3a3a40');PG([-4,-42,-7,-50,-1,-43],'#6a6a70');PG([5,-43,7,-51,8,-42],'#6a6a70');
  L([-5,-12,-6,dorm?-2:-6],3.5,'#5a5a60');L([5,-12,6,dorm?-2:-6],3.5,'#5a5a60');
  if(!dorm){E(3,-39,1.3,1.1,'#ff5030');E(-1,-39,1.2,1,'#ff5030');GL(1,-39,6,'rgba(255,80,40,.7)')}},
 golem(t,mv,sw){const w=mv?Math.sin(t*5):0,lu=clamp(sw/.3,0,1);
  L([-9,-26,-9-w*5,-2],12,'#8a5a5a');L([9,-26,9+w*5,-2],12,'#9a6a6a');E(0,-44,22,24,'#c08a8a','#4a2228');
  for(const[x1,y1,x2,y2]of[[-14,-50,-4,-34],[6,-56,14,-40],[-8,-30,8,-28]]){L([x1,y1,x2,y2],1.2,'#3a1a1a');for(let k=0;k<4;k++){const x=lerp(x1,x2,k/3),y=lerp(y1,y2,k/3);L([x-2,y-2,x+2,y+2],1,'#3a1a1a')}}
  E(6,-70,8,7,'#c89898','#5a2a30');E(9,-71,1.6,1.4,'#ffe040');GL(9,-71,6,'rgba(255,220,60,.6)');
  L([-18,-56,-26,-26],10,'#a87070');C.save();C.translate(18,-56);C.rotate(-.4+lu*1.5);L([0,0,6,28],11,'#b87a7a');E(6,30,7,6,'#c08a8a','#5a2a30');C.restore()},
 lava(t,mv,sw){const w=mv?Math.sin(t*7):0,lu=clamp(sw/.22,0,1);
  L([-6,-20,-6-w*5,-2],7,'#3a2420');L([6,-20,6+w*5,-2],7,'#4a2a22');E(0,-36,14,17,'#5a3a30','#1a0c08');
  for(const[x,y]of[[-6,-40],[4,-30],[-2,-24],[6,-44]]){L([x-3,y-2,x,y+1,x+3,y-1],1.6,'#ffa030');GL(x,y,7,'rgba(255,130,30,.7)')}
  E(2,-56,8,7,'#6a4a3a','#1a0c08');E(5,-57,1.6,1.4,'#ffe060');GL(5,-57,8,'rgba(255,200,60,.8)');
  L([-12,-44,-16,-24],6,'#4a2e26');C.save();C.translate(12,-44);C.rotate(-.3+lu*1.4);L([0,0,4,20],6,'#5a3a2e');E(4,22,5,5,'#ff8a30','#7a2008');GL(4,22,12,'rgba(255,120,30,.7)');C.restore()},
 pitlord(t,mv,sw){const w=mv?Math.sin(t*6):0,lu=clamp(sw/.3,0,1);
  PG([-8,-70,-36,-90,-30,-64,-14,-56],'#5a1410','#1a0404');PG([8,-70,36,-90,30,-64,14,-56],'#6a1a14','#1a0404');
  L([-10,-30,-10-w*6,-2],12,'#5a1410');L([10,-30,10+w*6,-2],12,'#6a1a14');E(0,-54,24,28,'#a8301e','#2a0604');E(2,-48,14,14,'#c04028','#5a1008');
  E(4,-86,10,9,'#b83a22','#3a0804');Qc(-2,-92,-12,-100,-10,-112,4,'#e8d8b8');Qc(10,-92,18,-100,18,-112,4,'#e8d8b8');E(8,-87,2,1.6,'#ffe040');GL(8,-87,8,'rgba(255,220,60,.8)');
  L([-20,-70,-28,-36],10,'#8a2818');C.save();C.translate(20,-70);C.rotate(-.7+lu*1.8);L([0,0,6,32],10,'#9a2c1a');L([6,40,6,-30],4,'#3a2414');PG([6,-30,26,-40,24,-14,6,-18],'#d0d4dc','#4a4e56');GL(16,-26,18,'rgba(255,120,40,.6)');C.restore()},
 sporeling(t,mv,sw){const w=mv?Math.sin(t*12):0,lu=clamp(sw/.2,0,1);L([-3,-10,-3-w*3,-1],3,'#d8d0b0');L([3,-10,3+w*3,-1],3,'#d8d0b0');
  E(0,-18,7,9,'#f0e8d0','#8a8270');E(2,-32,14,9,'#c83a6a','#4a0a20');for(const[x,y]of[[-5,-35],[4,-37],[9,-31],[-1,-30]])E(x,y,2,1.4,'#fff0f0');
  E(4,-20,1.2,1.2,'#1a0808');E(0,-20,1.1,1.1,'#1a0808');L([6,-16,11+lu*5,-12],2.2,'#e8e0c0');GL(2,-32,10,'rgba(255,120,200,.3)')},
 wolf(t,mv,sw){const w=mv?Math.sin(t*16):0,lu=clamp(sw/.15,0,1);C.globalAlpha*=.85;
  Qc(-14,-16,-22,-20,-24,-27,4,'#b0cce8');L([-10,-12,-10-w*5,-1],3,'#7a98b8');L([8,-12,8+w*5,-1],3,'#7a98b8');
  E(-1,-16,15,7,'#e8f4ff','#5a78a0');L([-6,-12,-6+w*5,-1],3.2,'#a0bada');L([11,-12,11-w*5,-1],3.2,'#a0bada');
  const hx=15+lu*4;E(hx,-22,7,6,'#f4faff','#6a88b0');E(hx+7,-19,5,3,'#f4faff','#7a98c0');
  PG([hx-4,-26,hx-2,-33,hx+1,-27],'#f4faff','#7a98c0');PG([hx+1,-27,hx+3,-33,hx+5,-26],'#f4faff','#7a98c0');
  E(hx+3,-23,1.3,1.1,'#70eaff');GL(-1,-18,30,'rgba(110,180,255,.25)');GL(hx+3,-23,6,'rgba(100,220,255,.75)')},
 dire(t,mv,sw){C.globalAlpha*=.88;SPR.bear(t,mv,sw,{form:'spirit',lk:{}});GL(-2,-30,50,'rgba(120,255,170,.25)')},
 raven(t){const f=Math.sin(t*30)*6;E(0,-30,5,3,'#2a2a3a','#05050a');PG([-2,-31,-10,-36-f,-4,-29],'#3a3a4a','#0a0a12');PG([2,-31,10,-36-f,4,-29],'#2a2a3a','#0a0a12');PG([5,-31,9,-30,5,-29],'#e0b040');E(3,-31.5,.7,.7,'#ff4040')},
 totem(t,mv,sw){L([0,0,0,-40],5,'#6a4626');for(let k=0;k<3;k++)E(0,-14-k*10,4.5,4,['#8a5a30','#6a8a40','#7a4a8a'][k],'#2a1a10');E(0,-44,5,4.5,'#9adf7a','#2a5a1a');
  L([-6,-30,6,-30],1.5,'#e8e0c8');GL(0,-44,14+clamp(sw/.15,0,1)*8,'rgba(130,255,140,.6)')},
 npc(t){L([-3,-14,-3,-1],4,'#2a2018');L([3,-14,3,-1],4,'#2a2018');
  PG([-9,-42,9,-42,12,-6,-12,-6],'#8a5a9a','#241030');PG([-10,-26,10,-26,10,-23,-10,-23],'#a8823a','#4a3412');
  E(1,-48,6,6.5,'#f4d0a6','#9a6a46');PG([-7,-48,-6,-56,2,-58,8,-53,7,-47,4,-53,-3,-53,-5,-42],'#9a9a9a','#363636');E(4,-48,1,1.1,'#1a1008');
  L([6,-36,12,-24],3.5,'#7a4a8a');L([12,-24,12,-18],1,'#444');E(12,-14,3.2,4,'#fff0b0','#c08020');GL(12,-14,18,'rgba(255,210,120,.75)')},
 /* bosses */
 gorehorn(t,mv,sw){const w=mv?Math.sin(t*6):0,lu=clamp(sw/.3,0,1);C.scale(1.5,1.5);
  L([-9,-26,-9-w*6,-2],10,'#4a1a14');L([9,-26,9+w*6,-2],10,'#5a2018');E(0,-46,20,22,'#9a3a2a','#2a0806');PG([-12,-40,12,-40,14,-20,-14,-20],'#d8c8a8','#6a5a48');
  for(const[x,y]of[[-6,-34],[4,-28],[-2,-24]])E(x,y,2.5,1.6,'#7a1010');
  E(4,-72,10,9,'#a8402e','#3a0a06');Qc(-3,-78,-16,-86,-14,-100,4,'#e8dcc0');Qc(11,-79,22,-88,20,-102,4,'#e8dcc0');E(8,-73,2,1.6,'#ffe040');E(2,-73,1.8,1.4,'#ffe040');GL(5,-73,10,'rgba(255,220,60,.8)');
  L([-18,-58,-26,-30],8,'#8a3222');Qc(-26,-30,-32,-22,-26,-16,3,'#c8ccd4');
  C.save();C.translate(18,-58);C.rotate(-.8+lu*2);L([0,0,4,24],8,'#9a3626');Qc(4,24,14,34,6,42,3.4,'#c8ccd4');C.restore()},
 boneking(t,mv,sw){C.scale(1.55,1.55);const lu=clamp(sw/.3,0,1),f=Math.sin(t*3)*1.5;
  PG([-12,-46,12,-46,16,0+f,-16,0-f],'#3a1a4a','#0c0414');L([-12,-46,12,-46],2,'#c8a040');
  SPR.skel(t,false,sw,0);E(1,-50,6,2.5,'#f0c850');PG([-5,-50,-5,-58,-2,-54,1,-60,4,-54,7,-58,7,-50],'#f8d860','#8a6a10');GL(1,-55,12,'rgba(255,210,80,.6)');
  L([10,-40,12,4],2.6,'#d8d0bc');E(12,-44,4,4,'#c8f0ff','#3a7aff');GL(12,-44,16+lu*10,'rgba(150,200,255,.8)');GL(0,-30,40,'rgba(150,180,255,.15)')},
 brood(t,mv,sw){C.scale(2.4,2.4);SPR.spider(t,mv,sw);for(const[x,y]of[[2,-20],[6,-21],[4,-18]])E(x,y,.9,.9,'#ffe040');PG([-20,-24,-16,-30,-12,-24],'#f0c850');GL(-14,-18,30,'rgba(200,80,255,.25)')},
 ashlord(t,mv,sw){const w=mv?Math.sin(t*6):0,lu=clamp(sw/.3,0,1),f=Math.sin(t*4);C.scale(1.55,1.55);
  PG([-6,-60,-38,-84-f*4,-34,-50,-12,-46],'rgba(120,20,10,.9)','rgba(40,5,0,.7)');PG([6,-60,38,-84-f*4,34,-50,12,-46],'rgba(140,24,12,.9)','rgba(40,5,0,.7)');
  L([-8,-24,-8-w*5,-2],9,'#2a1410');L([8,-24,8+w*5,-2],9,'#3a1a14');E(0,-44,17,21,'#3a2420','#0a0402');
  for(const[x,y]of[[-8,-50],[6,-40],[-2,-32],[8,-54],[-6,-36]]){L([x-4,y-2,x,y+2,x+4,y],1.8,'#ffb040');GL(x,y,8,'rgba(255,140,40,.8)')}
  E(3,-70,9,8,'#4a2a24','#0a0402');Qc(-2,-76,-8,-86,-4,-94,3,'#2a1a14');Qc(8,-76,14,-86,10,-94,3,'#2a1a14');E(6,-71,2,1.6,'#ffe060');E(0,-71,1.8,1.5,'#ffe060');GL(3,-71,12,'rgba(255,200,60,.9)');
  for(let k=0;k<3;k++)flame(-4+k*5,-78,.9,t,k);
  C.save();C.translate(16,-56);C.rotate(-.5+lu*1.6);L([0,0,4,22],7,'#3a2018');E(5,24,6,6,'#ffcf60','#ff4010');GL(5,24,20,'rgba(255,140,40,.8)');C.restore()},
 toad(t,mv,sw){C.scale(2.2,2.2);SPR.sporeling(t,mv,sw);PG([-4,-40,-4,-46,-1,-43,2,-48,5,-43,8,-46,8,-40],'#f8d860','#8a6a10');GL(2,-32,30,'rgba(200,255,140,.3)')},
};
