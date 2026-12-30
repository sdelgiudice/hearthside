'use strict';
/* ============ Wildheart render: icons, world, lighting, overlays ============ */
function drawWpnAt(wp,t){if(wp.v==='pistol'||wp.v==='rifle'){C.rotate(-1.35);drawWpn(wp.v,wp.c,wp.g,t)}else if(wp.v==='claw'){C.rotate(-1.4);drawWpn('claw',wp.c,wp.g,t)}else drawWpn(wp.v,wp.c,wp.g,t)}

/* ---------- icons ---------- */
const ICO={};
function withCtx(g,fn){const k=C,f=FLASH;C=g;FLASH=false;const sx=SX,sy=SY,sf=SF,sz=SZ;GLOWS.length=0;fn();C=k;FLASH=f;SX=sx;SY=sy;SF=sf;SZ=sz}
function itemIcon(it){const b=baseByName(it.base),key=(it.ic||'x')+'|'+(b?b.n:it.name)+'|'+it.rar+'|'+(it.g||'')+(it.tier!=null?it.tier:'')+(it.r!=null?it.r:'')+(it.kind||'');if(ICO[key])return ICO[key];
  const W=it.w*30,H=it.h*30,c=document.createElement('canvas');c.width=W*2;c.height=H*2;const g=c.getContext('2d');g.scale(2,2);
  withCtx(g,()=>{const cx=W/2,cy=H/2,col=b&&b.col||'#888';
    if(it.t==='weapon'){const L0=Math.hypot(W,H)*.55;g.translate(cx,cy);g.rotate(it.w===1?0:.6);const len={club:34,axe:38,mace:34,hammer:46,staff:72,spear:84,scythe:70,sickle:34,sword:40,gsword:58,dagger:24,gaxe:56,claw:18,bow:52,pistol:20,rifle:40,wand:24}[b.v]||40;
      const s=Math.min(1.4,(Math.max(W,H)*.9)/len);g.scale(s,s);
      if(b.v==='pistol'||b.v==='rifle'){g.translate(b.v==='rifle'?-14:-7,0);drawWpn(b.v,col,null,0)}else if(b.v==='claw'){g.translate(-8,0);drawWpn('claw',col,null,0)}else if(b.v==='bow'){drawWpn('bow',col,null,0)}else{const top={staff:42,spear:52,scythe:46,gsword:46,gaxe:42,hammer:36}[b.v]||30;g.translate(0,(top-(b.v==='staff'?-30:-10))/2-6);drawWpn(b.v,col,null,0)}}
    else if(it.t==='helm'){g.translate(cx-2,cy+80);g.scale(1.5,1.5);E(1.5,-51,6,7,'#c8a080','#7a5a40');drawHelm({v:b.v,c:col})}
    else if(it.t==='armor'){g.translate(cx,cy+30);g.scale(1.4,1.4);drawTorso({v:b.v,c:col});E(-9,-43,3,3,shade(col,.9));E(9,-43,3,3,shade(col,.9))}
    else if(it.t==='shield'){g.translate(cx+11*(b.v==='orb'||b.v==='totem'?1:1.3),cy+30*(b.v==='tower'?1.15:1));const s=b.v==='orb'?2.2:b.v==='totem'?1.4:1.45;g.scale(s,s);if(b.v==='orb')g.translate(1,22);drawOff({v:b.v,c:col})}
    else if(it.t==='gloves'){for(const[x,f]of[[cx-8,1],[cx+8,-1]]){E(x,cy+4,7,9,shade(col,1.2),shade(col,.45));for(let k=0;k<4;k++)L([x-4.5+k*3*f,cy-3,x-5+k*3.2*f,cy-12],2.6,shade(col,1.05));E(x,cy+12,7,2.5,'#c8a040')}}
    else if(it.t==='boots'){for(const x of[cx-8,cx+6]){PG([x-4,cy-14,x+4,cy-14,x+4,cy+6,x+10,cy+8,x+10,cy+13,x-5,cy+13],shade(col,1.2),shade(col,.4));L([x-4,cy-12,x+4,cy-12],2,'#c8a040')}}
    else if(it.t==='belt'){PG([3,cy-5,W-3,cy-5,W-3,cy+5,3,cy+5],shade(col,1.2),shade(col,.45));PG([cx-6,cy-7,cx+6,cy-7,cx+6,cy+7,cx-6,cy+7],'#f0d070','#8a6a10');E(cx,cy,3,4,shade(col,.6))}
    else if(it.t==='ring'){g.lineWidth=4;g.strokeStyle='#e0b850';g.beginPath();g.ellipse(cx,cy+3,8,6,0,0,6.283);g.stroke();E(cx,cy-4,4,4,'#ff8090','#a01030')}
    else if(it.t==='amulet'){g.strokeStyle='#c8a040';g.lineWidth=1.5;g.beginPath();g.moveTo(cx-9,cy-12);g.quadraticCurveTo(cx,cy+2,cx+9,cy-12);g.stroke();E(cx,cy+4,6,7,'#f0d070','#8a6a10');E(cx,cy+4,3,3.5,'#9ad8ff','#1a5ab0')}
    else if(it.t==='potion'){const pc=it.kind==='hp'?['#ff7a68','#7a0806']:['#8a9aff','#0a1068'];E(cx,cy+3,8,9,pc[0],pc[1]);PG([cx-3,cy-12,cx+3,cy-12,cx+3,cy-6,cx-3,cy-6],'#e8e0d0','#8a8270');E(cx-3,cy,2,3,'rgba(255,255,255,.6)')}
    else if(it.t==='gem'){const G0=GEMS[it.g],s=4+it.tier*1.6;PG([cx,cy-s*1.3,cx+s,cy-s*.3,cx+s*.6,cy+s,cx-s*.6,cy+s,cx-s,cy-s*.3],shade(G0.c,1.5),shade(G0.c,.5));PG([cx,cy-s*1.3,cx+s*.3,cy-s*.3,cx-s*.3,cy-s*.3],'rgba(255,255,255,.7)')}
    else if(it.t==='rune'){PG([cx-9,cy-11,cx+9,cy-12,cx+10,cy+11,cx-10,cy+12],'#8a8478','#3a3630');g.fillStyle='#ffb060';g.font='bold 13px Cinzel,Georgia';g.textAlign='center';g.textBaseline='middle';g.fillText(RUNES[it.r][0],cx,cy+1)}
    else if(it.t==='quest'){if(it.q==='satchel'){PG([cx-10,cy-4,cx+10,cy-4,cx+9,cy+10,cx-9,cy+10],'#9a6a3a','#4a2a10');Qc(cx-7,cy-4,cx,cy-14,cx+7,cy-4,2,'#6a4a2a');PG([cx-10,cy-4,cx+10,cy-4,cx+6,cy+3,cx-6,cy+3],'#b07a44','#5a3412');E(cx,cy+2,2,2,'#ffd860')}else if(it.q==='acorn'){E(cx,cy+3,7,8,'#c89048','#5a3010');PG([cx-8,cy-3,cx+8,cy-3,cx+6,cy-8,cx-6,cy-8],'#7a5a30','#3a2010');L([cx,cy-8,cx+2,cy-12],2,'#5a3a10')}else{E(cx,cy,10,10,'#f0d070','#8a5a10');E(cx,cy,5,5,'#ff9a3a','#7a2a00')}}
    if(it.rar==='unique'||it.rar==='legendary'||it.rar==='set'||it.rar==='rw'){g.setTransform(2,0,0,2,0,0);g.globalCompositeOperation='source-atop';g.fillStyle={unique:'rgba(230,170,60,.18)',legendary:'rgba(255,130,40,.22)',set:'rgba(90,230,90,.15)',rw:'rgba(230,200,140,.15)'}[it.rar];g.fillRect(0,0,W,H)}});
  return ICO[key]=c.toDataURL()}
const SKICO={};
function skIcon(k){if(SKICO[k])return SKICO[k];const c=document.createElement('canvas');c.width=c.height=64;const g=c.getContext('2d');
  const bg={ember:['#6a2410','#1a0604'],wolves:['#24406a','#060c1a'],bear:['#3a4a20','#0c1206'],maul:['#5a3018','#140804'],rend:['#6a1010','#140404'],charge:['#5a3a18','#140a04'],quake:['#5a4a20','#140e04'],hide:['#4a3a28','#100a06'],frenzy:['#7a1010','#1a0202'],
    boulder:['#4a4038','#100e0c'],cyclone:['#3a5a6a','#081418'],gale:['#2a5a6a','#041418'],fissure:['#6a2a08','#180600'],meteor:['#7a3010','#1a0600'],raven:['#2a2a3a','#06060a'],totem:['#2a4a20','#081206'],grove:['#2a5a2a','#061206'],dire:['#2a5a4a','#06140e'],howl:['#3a4a5a','#080c12'],attack:['#4a4038','#0e0c0a'],dash:['#2a5a5a','#041414']}[k]||SKBG[k]||['#444','#111'];
  const rg=g.createRadialGradient(24,18,4,32,32,46);rg.addColorStop(0,bg[0]);rg.addColorStop(1,bg[1]);g.fillStyle=rg;g.fillRect(0,0,64,64);
  const glow=(x,y,r,col)=>{const q=g.createRadialGradient(x,y,0,x,y,r);q.addColorStop(0,col);q.addColorStop(1,'rgba(0,0,0,0)');g.fillStyle=q;g.fillRect(x-r,y-r,2*r,2*r)};
  const st=(w,col,f)=>{g.strokeStyle=col;g.lineWidth=w;g.lineCap='round';g.beginPath();f();g.stroke()};
  const fl=(col,f)=>{g.fillStyle=col;g.beginPath();f();g.fill()};
  g.globalCompositeOperation='lighter';
  if(SKDRAW[k]){try{SKDRAW[k](g,glow,st,fl)}catch(e){console.error('icon',k,e)}}else
  switch(k){
   case'ember':glow(32,36,26,'rgba(255,120,30,.8)');fl('rgba(255,200,90,.95)',()=>{g.moveTo(22,46);g.quadraticCurveTo(18,30,32,12);g.quadraticCurveTo(46,30,42,46)});glow(32,38,10,'rgba(255,255,220,1)');for(const[x,y]of[[16,22],[48,20],[50,40]])glow(x,y,5,'rgba(255,160,40,.9)');break;
   case'wolves':glow(32,34,26,'rgba(90,170,255,.55)');g.globalCompositeOperation='source-over';fl('#cfe4ff',()=>{g.moveTo(16,18);g.lineTo(24,30);g.lineTo(40,30);g.lineTo(48,18);g.lineTo(46,38);g.lineTo(32,52);g.lineTo(18,38);g.closePath()});g.fillStyle='#08203a';g.fillRect(24,34,5,3);g.fillRect(36,34,5,3);g.globalCompositeOperation='lighter';glow(26,35,5,'#60e0ff');glow(38,35,5,'#60e0ff');break;
   case'bear':g.globalCompositeOperation='source-over';fl('#a8743e',()=>g.ellipse(32,40,13,11,0,0,7));for(const[x,y]of[[16,24],[26,16],[38,16],[48,24]])fl('#a8743e',()=>g.ellipse(x,y,6,7,0,0,7));for(const[x,y]of[[16,16],[26,8],[38,8],[48,16]])fl('#f4ead8',()=>{g.moveTo(x-2,y+4);g.lineTo(x,y-1);g.lineTo(x+2,y+4)});break;
   case'maul':glow(32,32,26,'rgba(255,80,40,.4)');for(let i=0;i<3;i++)st(5,'rgba(255,230,210,.95)',()=>{g.moveTo(16+i*12,12);g.quadraticCurveTo(22+i*12,30,14+i*12,52)});break;
   case'rend':glow(32,32,28,'rgba(255,30,30,.5)');for(let i=0;i<3;i++)st(4,'rgba(255,120,120,.95)',()=>{g.moveTo(10,14+i*10);g.quadraticCurveTo(32,28+i*10,54,18+i*10)});for(const[x,y]of[[20,50],[34,54],[46,48]])glow(x,y,4,'rgba(255,40,40,.9)');break;
   case'charge':for(let i=0;i<4;i++)st(4,`rgba(255,200,120,${.9-i*.2})`,()=>{g.moveTo(8+i*2,20+i*8);g.lineTo(34-i*3,20+i*8)});g.globalCompositeOperation='source-over';fl('#a8743e',()=>g.ellipse(44,34,12,10,0,0,7));fl('#d4ae7c',()=>g.ellipse(52,36,5,4,0,0,7));break;
   case'quake':glow(32,46,28,'rgba(255,190,80,.5)');for(let i=0;i<3;i++)st(3,`rgba(255,220,140,${.9-i*.25})`,()=>g.ellipse(32,46,10+i*8,4+i*3,0,Math.PI,0));st(3,'#2a1a08',()=>{g.moveTo(32,48);g.lineTo(28,56);g.lineTo(34,62)});break;
   case'hide':g.globalCompositeOperation='source-over';fl('#8a6a48',()=>{g.moveTo(32,8);g.lineTo(54,18);g.lineTo(50,42);g.lineTo(32,56);g.lineTo(14,42);g.lineTo(10,18);g.closePath()});st(2,'#4a3420',()=>{g.moveTo(20,22);g.lineTo(44,22);g.moveTo(18,32);g.lineTo(46,32);g.moveTo(22,42);g.lineTo(42,42)});break;
   case'frenzy':glow(32,32,30,'rgba(255,30,20,.7)');fl('rgba(255,90,80,.95)',()=>{g.moveTo(32,10);g.quadraticCurveTo(52,30,32,54);g.quadraticCurveTo(12,30,32,10)});glow(32,36,8,'rgba(255,230,220,1)');break;
   case'boulder':g.globalCompositeOperation='source-over';fl('#8a7a6a',()=>g.ellipse(36,36,18,16,0,0,7));st(2,'#3a2e24',()=>{g.moveTo(26,28);g.lineTo(34,36);g.lineTo(30,46);g.moveTo(40,24);g.lineTo(44,34)});st(3,'rgba(220,200,170,.8)',()=>{g.moveTo(6,44);g.lineTo(16,44);g.moveTo(4,52);g.lineTo(14,52)});break;
   case'cyclone':for(let i=0;i<5;i++)st(3,`rgba(210,240,255,${.95-i*.15})`,()=>g.ellipse(32+(i%2?3:-3),14+i*9,18-i*3,4,0,0,6.283));break;
   case'gale':glow(32,32,26,'rgba(150,230,255,.5)');for(let i=0;i<3;i++)st(3,'rgba(220,250,255,.9)',()=>g.arc(32,32,10+i*7,i,i+4));break;
   case'fissure':glow(32,40,28,'rgba(255,110,20,.7)');st(5,'rgba(255,200,80,.95)',()=>{g.moveTo(8,56);g.lineTo(20,42);g.lineTo(30,46);g.lineTo(42,28);g.lineTo(56,12)});break;
   case'meteor':glow(40,40,22,'rgba(255,120,30,.8)');for(let i=0;i<3;i++)st(4,`rgba(255,${200-i*40},80,${.9-i*.25})`,()=>{g.moveTo(40-i*4,40-i*4);g.lineTo(12-i*2,12-i*2)});glow(42,42,9,'rgba(255,250,220,1)');break;
   case'raven':g.globalCompositeOperation='source-over';fl('#1a1a26',()=>{g.moveTo(8,30);g.lineTo(30,24);g.lineTo(56,14);g.lineTo(40,32);g.lineTo(54,46);g.lineTo(30,36);g.closePath()});fl('#e0b040',()=>{g.moveTo(30,26);g.lineTo(22,30);g.lineTo(30,30)});g.globalCompositeOperation='lighter';glow(34,28,4,'#ff4040');break;
   case'totem':g.globalCompositeOperation='source-over';fl('#7a5434',()=>g.rect(27,14,10,46));for(let i=0;i<3;i++)fl(['#a86a3a','#6a8a40','#7a4a8a'][i],()=>g.ellipse(32,22+i*12,8,6,0,0,7));g.globalCompositeOperation='lighter';glow(32,12,12,'rgba(130,255,140,.9)');break;
   case'grove':glow(32,40,28,'rgba(100,255,120,.6)');for(let i=0;i<3;i++){g.globalCompositeOperation='source-over';fl('#2a6a2a',()=>{g.moveTo(14+i*16,50);g.lineTo(20+i*16,20);g.lineTo(26+i*16,50)})}g.globalCompositeOperation='lighter';glow(32,24,8,'rgba(200,255,200,1)');break;
   case'dire':glow(32,36,28,'rgba(120,255,170,.5)');g.globalCompositeOperation='source-over';fl('#bfffe0',()=>g.ellipse(32,38,18,13,0,0,7));fl('#bfffe0',()=>g.ellipse(48,28,9,8,0,0,7));fl('#0a3a2a',()=>g.ellipse(51,27,1.6,1.6,0,0,7));break;
   case'howl':glow(32,32,28,'rgba(150,200,255,.5)');for(let i=0;i<3;i++)st(3,`rgba(200,230,255,${.9-i*.25})`,()=>g.arc(18,40,10+i*9,-1.1,.2));break;
   case'attack':st(5,'#e6dcc8',()=>{g.moveTo(16,50);g.lineTo(46,14)});glow(46,14,10,'rgba(140,255,120,.8)');st(3,'rgba(255,255,255,.6)',()=>g.arc(32,34,20,-2.4,-.6));break;
   case'dash':for(let i=0;i<4;i++)st(4,`rgba(150,255,240,${.9-i*.2})`,()=>{g.moveTo(14+i*3,18+i*9);g.lineTo(48-i*4,18+i*9)});glow(48,30,14,'rgba(120,255,230,.6)');break}
  g.globalCompositeOperation='source-over';g.strokeStyle='rgba(255,255,255,.12)';g.strokeRect(.5,.5,63,63);return SKICO[k]=c.toDataURL()}

/* ---------- world helpers ---------- */
let BR=new Float32Array(1);
function bright(i,x,y,flick){const dx=x+.5-P.x,dy=y+.5-P.y,d=Math.sqrt(dx*dx+dy*dy),Lr=P.S.lightR;const p=d<Lr?Math.min(1,(1-d/Lr)*1.7):0;return Math.max(p,G.lt[i]*flick,G.town?.42:G.outdoor?.34:G.secret?.18:0)}
function shadow(x,y,r){const[sx,sy]=toS(x,y);C.save();C.translate(sx,sy);C.scale(1,.5);const R=r*44,g=C.createRadialGradient(0,0,0,0,0,R);g.addColorStop(0,'rgba(0,0,0,.6)');g.addColorStop(.6,'rgba(0,0,0,.3)');g.addColorStop(1,'rgba(0,0,0,0)');C.fillStyle=g;C.fillRect(-R,-R,2*R,2*R);C.restore()}
function ringAt(sx,sy,r,col,w=2){C.save();C.translate(sx,sy);C.scale(1,.5);C.strokeStyle=col;C.lineWidth=w;C.beginPath();C.arc(0,0,r,0,6.283);C.stroke();C.restore()}
function ellFill(sx,sy,r,col){C.save();C.translate(sx,sy);C.scale(1,.5);C.fillStyle=col;C.beginPath();C.arc(0,0,r,0,6.283);C.fill();C.restore()}
const torchPos=t=>{const[sx,sy]=toS(t.x,t.y);return t.face==='L'?[sx-16,sy-6]:[sx+16,sy-6]};
const FLAMES=[],BEAMS=[],SOLIDP0={arrow:1,parrow:1,bone:1,knife:1};
function drawDecal(d){const[sx,sy]=toS(d.x,d.y);if(d.t==='blood'){E(sx,sy,11,5.5,'rgba(110,8,8,.85)','rgba(40,0,0,.7)');E(sx+9+d.s%3,sy+2,3.5,1.6,'rgba(90,6,6,.8)');E(sx-8,sy-2,2.5,1.2,'rgba(90,6,6,.7)')}
  else if(d.t==='bones'){L([sx-8,sy,sx+5,sy-2],2.2,'#d8d0bc');L([sx-2,sy-4,sx,sy+4],2,'#c8c0aa');E(sx+8,sy-1,3.5,3,'#e8e0cc','#8a8270')}
  else if(d.t==='shroom'){for(let k=0;k<3;k++){const x=sx+(k-1)*6+d.s%4,y=sy+(k%2)*3;L([x,y,x,y-5],1.6,'#e8e0c8');E(x,y-6,4,2.4,['#d04a7a','#e8a040','#9a5ad0'][k],'#3a0a20')}}
  else if(d.t==='ice'){E(sx,sy,10,4.5,'rgba(190,225,255,.55)','rgba(120,170,220,.3)');L([sx-5,sy-1,sx+4,sy+1],1,'rgba(255,255,255,.6)')}
  else if(d.t==='snowdrift'){E(sx,sy,13,5,'#eef4fa','#b8c8d8');E(sx+6,sy-1,6,2.6,'#ffffff')}
  else if(d.t==='vine'){Qc(sx-10,sy,sx,sy-4,sx+10,sy+1,1.6,'#3a6a2a');for(let k=0;k<3;k++)E(sx-6+k*6,sy-1,2.2,1.2,'#4a8a34')}
  else if(d.t==='flower'){for(let k=0;k<3;k++){const x=sx+(k-1)*5,y=sy+(k%2)*2;L([x,y,x,y-4],1,'#3a6a2a');E(x,y-5,2,1.6,['#e04a6a','#e8c040','#c060e0'][k])}}
  else if(d.t==='ember'){E(sx,sy,6,3,'rgba(255,90,20,.5)');E(sx+5,sy+1,2,1,'#ffb040')}
  else if(d.t==='grave'){PG([sx-5,sy,sx-5,sy-12,sx,sy-15,sx+5,sy-12,sx+5,sy],'#7a7a80','#3a3a40')}
  else if(d.t==='grass'){for(let k=0;k<5;k++)L([sx-6+k*3,sy,sx-7+k*3.2,sy-6-k%2*3],1,'rgba(150,200,90,.8)')}
  else{E(sx-3,sy,4,2,'#3a342e','#1a1612');E(sx+4,sy-1,2.5,1.4,'#4a423a','#1a1612')}}
function drawFlat(o,time){const[sx,sy]=toS(o.x,o.y);
  if(o.type==='stairs'){for(let k=0;k<5;k++){const s=1-k*.17,c=60-k*12;C.fillStyle=`rgb(${c},${c*.85|0},${c*.7|0})`;C.beginPath();C.moveTo(sx,sy-14*s+k*3);C.lineTo(sx+30*s,sy+k*3);C.lineTo(sx,sy+14*s+k*3);C.lineTo(sx-30*s,sy+k*3);C.closePath();C.fill()}
    C.fillStyle='#000';C.beginPath();C.moveTo(sx,sy+9);C.lineTo(sx+10,sy+14);C.lineTo(sx,sy+19);C.lineTo(sx-10,sy+14);C.closePath();C.fill();C.strokeStyle='rgba(255,220,170,.25)';C.lineWidth=1.2;C.beginPath();C.moveTo(sx-30,sy);C.lineTo(sx,sy-14);C.lineTo(sx+30,sy);C.stroke()}
  if(o.type==='wp'){C.save();C.translate(sx,sy);C.scale(1,.5);E(0,0,30,30,'#9a9aa8','#34343e');E(0,0,22,22,'#4a4a58','#1e1e28');C.restore();BEAMS.push({x:sx,y:sy,c:'100,170,255',h:26,w:10,a:.25})}}
function drawTrap(t){const[sx,sy]=toS(t.x,t.y);C.save();C.translate(sx,sy);C.scale(1,.5);C.fillStyle=t.kind==='vent'?'#2a1a14':'#3a3a40';C.fillRect(-11,-11,22,22);C.strokeStyle='rgba(0,0,0,.5)';C.strokeRect(-11,-11,22,22);C.restore();
  if(t.kind==='spike'){const up=t.on?1:((t.ph%3)>2?((t.ph%3)-2)/.3*.25:0);for(const[a,b]of[[-6,-1],[0,-3],[6,-1],[-3,2],[3,2]])if(up>0)PG([sx+a-1.5,sy+b,sx+a,sy+b-12*up,sx+a+1.5,sy+b],'#e8e8f0','#6a6a70');else E(sx+a,sy+b,1.2,.7,'#111')}
  else{for(const[a,b]of[[-4,0],[4,0],[0,-2]])E(sx+a,sy+b,1.6,.9,'#ff6020');if((t.ph%4)>2.4&&!t.on)GLOWS.push({x:sx,y:sy,r:12,c:'rgba(255,100,30,.4)'})}}
function drawGroundItem(gi,time){const[sx,sy]=toS(gi.x,gi.y);
  if(gi.gold){for(const[a,b]of[[-4,0],[3,-1],[0,2],[5,2]])E(sx+a,sy+b,3.4,1.8,'#fff0a0','#a07810');return}
  const it=gi.item;C.save();C.translate(sx,sy);C.scale(1,.55);E(0,2,11,7,'rgba(0,0,0,.4)');C.restore();
  if(it.t==='potion'){const c=it.kind==='hp'?['#ff6a58','#7a0806']:['#7a8aff','#0a1068'];E(sx,sy-5,4.5,5,c[0],c[1]);C.fillStyle='#d8d0c0';C.fillRect(sx-1.2,sy-13,2.4,4);GLOWS.push({x:sx,y:sy-5,r:9,c:it.kind==='hp'?'rgba(255,80,60,.35)':'rgba(90,110,255,.35)'})}
  else if(it.t==='gem'){const c=GEMS[it.g].c;PG([sx,sy-8,sx+4,sy-4,sx,sy,sx-4,sy-4],shade(c,1.5),shade(c,.5));GLOWS.push({x:sx,y:sy-4,r:10,c:'rgba(200,230,255,.35)'})}
  else if(it.t==='rune'){E(sx,sy-3,5,3.6,'#8a8478','#3a3630');GLOWS.push({x:sx,y:sy-3,r:9,c:'rgba(255,160,80,.4)'})}
  else if(it.t==='pattern'){PG([sx-6,sy-9,sx+6,sy-9,sx+6,sy-1,sx-6,sy-1],'#f4e8d8','#a8987c');L([sx-6,sy-9,sx-6,sy-1],2,'#b04aa8');L([sx+6,sy-9,sx+6,sy-1],2,'#b04aa8');BEAMS.push({x:sx,y:sy,c:'240,140,230',h:60,w:7,a:.4})}
  else if(it.t==='quest'){E(sx,sy-4,4.5,5,'#c89048','#5a3010');BEAMS.push({x:sx,y:sy,c:'255,210,100',h:70,w:7,a:.45})}
  else if(it.t==='weapon'){C.save();C.translate(sx,sy-2);C.rotate(-.45);L([-13,0,9,0],2.6,'#7a5432');E(11,0,4.5,3.2,'#d0d4dc','#545860');C.restore()}
  else if(JEW.includes(it.t)){E(sx,sy-2,3.4,2.2,'#ffe890','#a07010');E(sx,sy-3,1.4,1.2,it.t==='ring'?'#ff4060':'#40a0ff')}
  else{const b=baseByName(it.base),c=b&&b.col||'#8a6440';E(sx,sy-3,8,4.5,shade(c,1.2),shade(c,.4))}
  const bc={magic:'110,110,255',rare:'240,220,90',set:'90,240,90',unique:'255,170,60',legendary:'255,120,30',rw:'240,210,150'}[it.rar];
  if(bc&&isEquip(it))BEAMS.push({x:sx,y:sy,c:bc,h:it.rar==='legendary'?160:it.rar==='unique'?110:it.rar==='magic'?55:80,w:it.rar==='legendary'?12:it.rar==='unique'?9:6,a:it.rar==='legendary'?.7:it.rar==='unique'?.55:.35})}
function box(sx,sy,a,b,h,c1,c2,top){PG([sx-a,sy,sx,sy+b,sx,sy+b-h,sx-a,sy-h],shade(c1,1),shade(c1,.4));PG([sx,sy+b,sx+a,sy,sx+a,sy-h,sx,sy+b-h],shade(c1,.75),shade(c1,.3));PG([sx-a,sy-h,sx,sy+b-h,sx+a,sy-h,sx,sy-b-h],top||shade(c1,1.3),shade(c1,.7))}
function drawObj(o,time){const[sx,sy]=toS(o.x,o.y);
  if(o.type==='chest'||o.type==='stash'){const big=o.type==='stash';shadow(o.x,o.y,big?.55:.42);const a=big?17:13,b=big?8.5:6.5,h=big?16:13;
    PG([sx-a,sy,sx,sy+b,sx,sy+b-h,sx-a,sy-h],'#8a5a2c','#3a220e');PG([sx,sy+b,sx+a,sy,sx+a,sy-h,sx,sy+b-h],'#6a4220','#24140a');
    L([sx-a,sy-h*.45,sx,sy+b-h*.45,sx+a,sy-h*.45],1.8,'#d8b050');L([sx-a*.5,sy+b*.5,sx-a*.5,sy+b*.5-h],1.6,'#c8a040');L([sx+a*.5,sy+b*.5,sx+a*.5,sy+b*.5-h],1.6,'#a88030');
    if(o.open){PG([sx-a,sy-h,sx,sy+b-h,sx+a,sy-h,sx,sy-b-h],'#140a04','#140a04');PG([sx-a,sy-h,sx,sy-b-h,sx,sy-b-h-12,sx-a,sy-h-12],'#9a6a34','#4a2a10')}
    else{PG([sx-a,sy-h,sx,sy+b-h,sx+a,sy-h,sx,sy-b-h],'#b07a40','#5a3412');E(sx,sy+b-h*.55,2.2,2.6,'#ffe890','#8a6010');GLOWS.push({x:sx,y:sy+b-h*.55,r:6,c:'rgba(255,220,120,.4)'})}
    if(big){E(sx,sy-h-2,5,2.4,'#ffe890','#8a6010');GLOWS.push({x:sx,y:sy-h,r:14,c:'rgba(255,210,120,.3)'})}}
  if(o.type==='barrel'){if(o.broken){E(sx-4,sy,3,1.6,o.urn?'#9a8a70':'#5a3a1e');E(sx+4,sy+1,3.5,1.6,o.urn?'#8a7a60':'#4a2e18');return}shadow(o.x,o.y,.3);
    if(o.urn){E(sx,sy-9,8,10,'#c8b898','#5a4a38');E(sx,sy-19,4.5,2,'#3a3028');L([sx-7,sy-10,sx+7,sy-10],1.2,'#7a6a50')}
    else{const c=o.red?'#9a2a1a':'#8a5a2c';PG([sx-8,sy-2,sx-8,sy-18,sx+8,sy-18,sx+8,sy-2],shade(c,1.1),shade(c,.45));E(sx,sy-18,8,3.5,shade(c,1.3),shade(c,.6));E(sx,sy-2,8,3.5,shade(c,.6));L([sx-8,sy-6,sx+8,sy-6],1.6,'#3a3a40');L([sx-8,sy-14,sx+8,sy-14],1.6,'#3a3a40');
      if(o.red){E(sx,sy-11,3,3,'#ffd040','#a06010');GLOWS.push({x:sx,y:sy-11,r:8,c:'rgba(255,120,40,.4)'})}}}
  if(o.type==='shrine'){const S=SHRINES.find(s=>s.id===o.s);shadow(o.x,o.y,.45);PG([sx-8,sy,sx-6,sy-34,sx,sy-40,sx+6,sy-34,sx+8,sy],'#8a8a92','#3a3a42');PG([sx-12,sy+2,sx+12,sy+2,sx+10,sy-4,sx-10,sy-4],'#6a6a72','#2a2a30');
    const c=o.used?'90,90,100':S.c;E(sx,sy-22,4,6,`rgb(${c})`);if(!o.used){GLOWS.push({x:sx,y:sy-22,r:22+Math.sin(time*3)*3,c:`rgba(${c},.6)`});if(rnd()<.2)G.fx.push({x:o.x+rf(-.2,.2),y:o.y+rf(-.2,.2),z:10,vx:0,vy:0,vz:rf(10,25),l:1,ml:1,c:`rgba(${c},.8)`,s:1.2,add:true,g:0})}}
  if(o.type==='brazier'){shadow(o.x,o.y,.3);L([sx,sy,sx,sy-16],3,'#3a3a40');E(sx,sy-18,8,3.5,'#5a5a60','#1a1a20');FLAMES.push([sx,sy-19,1.5,o.x*3])}
  if(o.type==='cauldron'){shadow(o.x,o.y,.5);for(let k=0;k<5;k++){const a=k/5*6.283;E(sx+Math.cos(a)*14,sy+Math.sin(a)*7,4,2.5,'#6a6460','#2a2620')}FLAMES.push([sx-4,sy,1.2,1]);FLAMES.push([sx+4,sy,1.1,4]);
    E(sx,sy-12,15,12,'#3a3a40','#0a0a0e');E(sx,sy-20,13,5,'#2a2a30');E(sx,sy-20,11,4,'#5adf6a','#1a6a2a');GLOWS.push({x:sx,y:sy-22,r:24,c:'rgba(100,255,120,.35)'});
    if(rnd()<.3)G.fx.push({x:o.x+rf(-.25,.25),y:o.y+rf(-.25,.25),z:12,vx:0,vy:0,vz:rf(10,20),l:.8,ml:.8,c:'rgba(130,255,140,.8)',s:1.5,add:true,g:0})}
  if(o.type==='board'){shadow(o.x,o.y,.4);L([sx-12,sy,sx-12,sy-34],3,'#5a3a1e');L([sx+12,sy,sx+12,sy-34],3,'#5a3a1e');PG([sx-15,sy-38,sx+15,sy-38,sx+15,sy-18,sx-15,sy-18],'#8a6a40','#4a3020');
    for(const[a,b]of[[-10,-34],[0,-35],[6,-30],[-6,-27]])PG([sx+a,sy+b,sx+a+7,sy+b,sx+a+7,sy+b+7,sx+a,sy+b+7],'#efe6cc','#b8ac90');if(P.quests&&P.quests.some(q=>q.n>=q.need)){GLOWS.push({x:sx,y:sy-44,r:12,c:'rgba(255,220,100,.8)'});E(sx,sy-46,2.5,4,'#ffe060')}}
  if(o.type==='npc'){shadow(o.x,o.y,.32);drawSprite('npc',o.x,o.y,1,1,time,0,0,0,1)}
  if(o.type==='smith'){shadow(o.x,o.y,.34);drawSprite('smith',o.x,o.y,1,1,time,0,0,0,1);box(sx+22,sy-2,10,5,10,'#3a3a40');FLAMES.push([sx-18,sy-4,1,2])}
  if(o.type==='ench'){shadow(o.x,o.y,.32);drawSprite('ench',o.x,o.y,-1,1,time,0,0,0,1)}
  if(o.type==='campfire'){for(let k=0;k<6;k++){const a=k/6*6.283;E(sx+Math.cos(a)*11,sy+Math.sin(a)*5.5,3.5,2.2,'#7a7468','#2a2620')}FLAMES.push([sx-2,sy,1.5,o.x]);FLAMES.push([sx+3,sy,1.2,o.y])}
  if(o.type==='fire'){for(let k=0;k<7;k++){const a=k/7*6.283;E(sx+Math.cos(a)*16,sy+Math.sin(a)*8,4.5,3,'#8a8478','#2a2620')}L([sx-12,sy+3,sx+10,sy-3],4,'#4a2e18');L([sx-8,sy-4,sx+12,sy+3],4,'#5a3a1e');E(sx,sy,8,3.5,'#ff8a30','#5a1a04');
    FLAMES.push([sx-3,sy,2,7]);FLAMES.push([sx+4,sy-1,1.7,3]);FLAMES.push([sx,sy+1,2.4,1]);if(rnd()<.35)G.fx.push({x:o.x+rf(-.15,.15),y:o.y+rf(-.15,.15),z:10,vx:rf(-.2,.2),vy:rf(-.2,.2),vz:rf(20,45),l:1,ml:1,c:'rgba(255,170,80,.9)',s:1.4,add:true,g:0})}
  if(o.type==='portal'){E(sx,sy-30,14,28,'#0a1440','#000814');if(rnd()<.35)G.fx.push({x:o.x+rf(-.2,.2),y:o.y+rf(-.2,.2),z:rf(0,30),vx:0,vy:0,vz:rf(15,40),l:.8,ml:.8,c:'rgba(150,190,255,.9)',s:1.4,add:true,g:0})}}
function drawPortalGlow(o,time){const[sx,sy]=toS(o.x,o.y);glowAt(sx,sy-30,46,'rgba(70,130,255,.5)');C.save();C.translate(sx,sy-30);
  for(let k=0;k<4;k++){C.rotate(time*(1.5+k*.4)*(k%2?-1:1)*.3);C.strokeStyle=['rgba(60,110,255,.9)','rgba(120,180,255,.8)','rgba(200,230,255,.7)','rgba(255,255,255,.6)'][k];C.lineWidth=3-k*.5;C.beginPath();C.ellipse(0,0,14-k*3,28-k*5,0,k,k+4.5);C.stroke()}C.restore()}
function petSpr(p){return p.kind==='wolf'?'wolf':p.kind==='dire'?'dire':p.kind}

function render(time,dt){
  const flick=.88+.12*Math.sin(time*13)*Math.sin(time*7.3);
  const tx=(P.x-P.y)*HW,ty=(P.x+P.y)*HH;if(camSnap){camFX=tx;camFY=ty;camSnap=false}const kk=Math.min(1,dt*8);camFX+=(tx-camFX)*kk;camFY+=(ty-camFY)*kk;
  const shx=shake>0?rf(-1,1)*shake*18:0,shy=shake>0?rf(-1,1)*shake*18:0;camX=VW/2-camFX+shx;camY=VH*(IS_TOUCH?(innerHeight>innerWidth?.44:.5):.47)-camFY+shy;
  C=ctx;ctx.setTransform(1,0,0,1,0,0);ctx.globalCompositeOperation='source-over';ctx.globalAlpha=1;ctx.fillStyle='#000';ctx.fillRect(0,0,cv.width,cv.height);
  ctx.setTransform(DPR*Z,0,0,DPR*Z,0,0);GLOWS.length=0;FLAMES.length=0;BEAMS.length=0;
  const ts=tileSprites();if(BR.length!==G.w*G.h)BR=new Float32Array(G.w*G.h);
  const cs=[toW(-80,-120),toW(VW+80,-120),toW(-80,VH+120),toW(VW+80,VH+120)],xs=cs.map(c=>c.x),ys=cs.map(c=>c.y);
  const x0=Math.max(0,Math.floor(Math.min(...xs))),x1=Math.min(G.w-1,Math.ceil(Math.max(...xs))),y0=Math.max(0,Math.floor(Math.min(...ys))),y1=Math.min(G.h-1,Math.ceil(Math.max(...ys)));
  const walls=[];
  for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){const i=y*G.w+x;if(!G.ex[i])continue;BR[i]=bright(i,x,y,flick);
    if(G.m[i]===1){const[sx,sy]=toS(x,y),rv=G.rv[i],spr=G.town&&G.k[i]===2?ts.paths[rv%ts.paths.length]:ts.floors[rv%ts.floors.length];ctx.drawImage(spr,sx-33,sy-1,66,34);const ao=G.ao[i];if(ao&1)ctx.drawImage(ts.ao[0],sx-33,sy-1,66,34);if(ao&2)ctx.drawImage(ts.ao[1],sx-33,sy-1,66,34)}
    else if(G.edge[i])walls.push(i)}
  const vis=(x,y)=>{const tx=x|0,ty=y|0;if(tx<0||ty<0||tx>=G.w||ty>=G.h)return 0;const i=ty*G.w+tx;return G.ex[i]?BR[i]:0};
  for(const d of G.decals)if(vis(d.x,d.y)>.12)drawDecal(d);
  for(const t of G.traps)if(vis(t.x,t.y)>.2)drawTrap(t);
  for(const h of G.haz){if(vis(h.x,h.y)<.1)continue;const[sx,sy]=toS(h.x,h.y),a=Math.min(1,h.t/.5)*Math.min(1,(h.max-h.t)/.3+.3),R=h.r*HW*1.3;
    if(h.kind==='fire')ellFill(sx,sy,R,`rgba(60,10,0,${.5*a})`);else if(h.kind==='poison')ellFill(sx,sy,R,`rgba(40,90,20,${.45*a})`);else if(h.kind==='heal'){ellFill(sx,sy,R,`rgba(40,140,60,${.2*a})`);ringAt(sx,sy,R,`rgba(140,255,160,${.6*a})`,2)}}
  for(const t of G.tele){const[sx,sy]=toS(t.x,t.y),p=1-t.t/t.max,col=t.own==='p'?'255,160,60':'255,40,30';
    if(t.kind==='line'){const[ex,ey]=toS(t.x2,t.y2),ang=Math.atan2(ey-sy,ex-sx),len=Math.hypot(ex-sx,ey-sy),wd=t.w*HW*.75;C.save();C.translate(sx,sy);C.rotate(ang);C.fillStyle=`rgba(${col},${.15+.25*p})`;C.fillRect(0,-wd/2,len,wd);C.fillStyle=`rgba(${col},.45)`;C.fillRect(0,-wd/2,len*p,wd);C.restore()}
    else{const R=t.r*HW*1.42;ellFill(sx,sy,R,`rgba(${col},${.12+.15*p})`);ellFill(sx,sy,R*p,`rgba(${col},.35)`);ringAt(sx,sy,R,`rgba(${col},${.6+.4*p})`,2);
      if(t.fx==='meteor'&&p>.4){const z=(1-p)*260;GLOWS.push({x:sx+z*.3,y:sy-z,r:16,c:'rgba(255,160,60,.9)'});GLOWS.push({x:sx+z*.3,y:sy-z,r:6,c:'rgba(255,250,220,1)'})}}}
  for(const o of G.objs)if((o.type==='stairs'||o.type==='wp')&&vis(o.x,o.y)>.1)drawFlat(o,time);
  for(const gi of G.items)if(vis(gi.x,gi.y)>.2)drawGroundItem(gi,time);
  const Lst=[];
  for(const i of walls){const x=i%G.w,y=(i/G.w)|0;Lst.push({k:x+y+1,w:i,x,y})}
  for(const m of G.mons){const b=vis(m.x,m.y);if(b>.2||m.kind==='B'&&BOSS===m)Lst.push({k:m.x+m.y,m,b:Math.max(b,m.kind==='B'?.6:0)})}
  for(const w of P.pets)Lst.push({k:w.x+w.y+(w.ai==='flyer'||w.kind==='raven'?.5:0),wf:w});
  for(const s of G.spells)if(s.k==='cyclone')Lst.push({k:s.x+s.y,sp:s});
  for(const o of G.objs)if(o.type!=='stairs'&&o.type!=='wp'&&vis(o.x,o.y)>.1)Lst.push({k:o.x+o.y,o});
  for(const p of G.proj)if(p.type==='boulder')Lst.push({k:p.x+p.y,bo:p});
  Lst.push({k:P.x+P.y,p:1});Lst.sort((a,b)=>a.k-b.k);
  const[psx,psy]=toS(P.x,P.y),look=dripLook(P.equip,P.cos);
  for(const e of Lst){
    if(e.w!=null&&G.outdoor){const[sx,sy]=toS(e.x,e.y),ob=obsSprites(G.pal.ob||'tree'),o=ob[G.rv[e.w]%ob.length];let a=1;if(e.k>P.x+P.y+.3&&Math.abs(sx-psx)<70&&sy-psy>-20&&sy-psy<110)a=.3;ctx.globalAlpha=a;ctx.drawImage(o.c,sx-40+(G.rv[e.w]%7-3),sy-104+HH,o.W0,o.H0);ctx.globalAlpha=1}
    else if(e.w!=null){const[sx,sy]=toS(e.x,e.y);let a=1;if(e.k>P.x+P.y+.3&&Math.abs(sx-psx)<70&&sy+HH-psy>-20&&sy+HH-psy<100)a=.28;ctx.globalAlpha=a;ctx.drawImage(ts.walls[G.rv[e.w]%3],sx-33,sy-WH-1,66,36+WH);ctx.globalAlpha=1;
      const t=G.tmap.get(e.w);if(t){const[x,y]=torchPos(t);ctx.fillStyle='#2a1c10';ctx.fillRect(x-1.5,y,3,10);E(x,y+1,3.2,1.6,'#5a4028','#1a1008');FLAMES.push([x,y,1,t.seed])}}
    else if(e.m){const m=e.m,[sx,sy]=toS(m.x,m.y),al=m.dead?Math.max(0,1-m.dt/.5):Math.min(1,e.b*2.2);if(al<=0)continue;
      shadow(m.x,m.y,m.r*m.sz*(m.kind==='B'?1.4:1));
      if(!m.dead&&m===P.soft&&lastInput!=='mouse')ringAt(sx,sy,m.r*52*m.sz,`rgba(255,90,60,${.55+.3*Math.sin(time*7)})`,2.2);
      if(m.kind==='u')GLOWS.push({x:sx,y:sy-10,r:48*m.sz,c:'rgba(255,160,50,.28)'});else if(m.kind==='c')GLOWS.push({x:sx,y:sy-10,r:42,c:'rgba(90,120,255,.3)'});else if(m.kind==='B')GLOWS.push({x:sx,y:sy-20,r:90,c:`rgba(${m.boss.col},.25)`});
      if(m.st.burn)GLOWS.push({x:sx,y:sy-m.t.bx[1]*.5,r:18,c:'rgba(255,120,30,.4)'});if(m.st.chill>0)GLOWS.push({x:sx,y:sy-m.t.bx[1]*.5,r:18,c:'rgba(120,200,255,.4)'});
      const nm=m.kind==='B'?(m.boss.spr||m.boss.base||m.boss.id):(m.t.draw||m.type),tn=m.kind==='B'?m.boss.tint:m.t.tint;drawSprite(nm,m.x,m.y,m.face,m.sz,m.anim,m.mv>0,m.swing,m.flash,al,m.t.ai==='gargoyle'?{dorm:m.dormant}:null,tn);
      if(m.shielded&&!m.dead&&m.shT>0)GLOWS.push({x:sx,y:sy-m.t.bx[1]*m.sz*.5,r:m.t.bx[1]*m.sz*.75,c:'rgba(140,200,255,.35)'});
      if(m.fuse!=null)GLOWS.push({x:sx,y:sy-18,r:24,c:'rgba(255,200,60,.8)'});
      if(m.stun>0&&!m.dead){const a=time*7,hh=m.t.bx[1]*m.sz+6;for(let k=0;k<3;k++)GLOWS.push({x:sx+Math.cos(a+k*2.1)*9,y:sy-hh+Math.sin(a+k*2.1)*3,r:4,c:'rgba(255,240,120,.9)'})}}
    else if(e.wf){const w=e.wf;if(w.ai!=='flyer'&&w.kind!=='raven')shadow(w.x,w.y,w.big?.5:.26);drawSprite(w.spr||petSpr(w),w.x,w.y,w.face,w.sz||(w.kind==='dire'?1.15:1),w.anim,w.mv>0,w.swing,w.flash,w.dur!=null&&w.dur<1?Math.max(0,w.dur):1)}
    else if(e.sp){const s=e.sp,[sx,sy]=toS(s.x,s.y);ctx.globalCompositeOperation='lighter';for(let k=0;k<7;k++){const a=time*9+k;ringAt(sx+Math.cos(a)*(2+k),sy-k*7,10+k*3.5,`rgba(210,240,255,${.5-k*.05})`,2.5)}ctx.globalCompositeOperation='source-over'}
    else if(e.bo){const p=e.bo,[sx,sy]=toS(p.x,p.y);shadow(p.x,p.y,.45);C.save();C.translate(sx,sy-14);C.rotate(p.rot||0);E(0,0,15,14,'#9a8a78','#3a2e24');L([-6,-4,2,3,-2,9],1.6,'#2a1e14');L([5,-8,9,0],1.4,'#2a1e14');C.restore()}
    else if(e.o)drawObj(e.o,time);
    else if(e.p){const cl=CLS(),bearF=P.form==='bear',dru=cl.id==='druid',nm=dru?(bearF?'bear':'druid'):cl.sprite,
        ex=dru?(bearF?{form:(P.S.form&&P.S.form.id)||'grizzly',lk:look}:look):{lk:look,cls:cl.id,spec:P.spec||'',sig:P.sigSel||0,form:P.form||'',raging:cl.id==='barb'&&(P.buffs.barb_berserk||P.buffs.barb_blood||P.mp>=P.S.maxMana*.75)?1:0};
      for(const g of P.ghosts)drawSprite(nm,g.x,g.y,g.face,1,P.anim,true,0,0,g.l*1.3,ex);
      if(P.buffs.gale)GLOWS.push({x:psx,y:psy-30,r:44,c:'rgba(170,230,255,.22)'});if(P.buffs.frenzy)GLOWS.push({x:psx,y:psy-24,r:40,c:'rgba(255,40,30,.3)'});
      dripAura(psx,psy,time);shadow(P.x,P.y,bearF?.5:.32);drawSprite(nm,P.x,P.y,P.face,bearF&&P.S.form&&P.S.form.id==='cave'?1.12:1,P.anim,P.walking,P.swing,0,P.stealth>0?.42:1,ex);
      if(P.stealth>0)GLOWS.push({x:psx,y:psy-24,r:30,c:'rgba(120,90,200,.18)'})}}
  const SOLIDP={arrow:1,parrow:1,bone:1,knife:1};
  for(const p of G.proj){if(!SOLIDP[p.type])continue;const[sx,sy]=toS(p.x,p.y),ex=(p.vx-p.vy)/9*HW*.5,ey=(p.vx+p.vy)/9*HH*.5;
    if(p.type==='bone'){L([sx-ex*1.2,sy-22-ey*1.2,sx+ex*1.2,sy-22+ey*1.2],2.6,'#f0e8d0')}else if(p.type==='knife'){C.save();C.translate(sx,sy-22);C.rotate((p.t||0)*25);L([-5,0,5,0],2.2,'#d8dce4');L([-5,0,-2,0],3,'#3a2a1a');C.restore()}else{L([sx-ex,sy-22-ey,sx+ex,sy-22+ey],1.6,'#d8c8a0');L([sx-ex,sy-22-ey,sx-ex*.7,sy-20-ey*.7],2.4,p.own==='p'?'#40c060':'#c03030')}}
  for(const f of G.fx)if(!f.add&&!f.ring&&!f.light){const[sx,sy]=toS(f.x,f.y);ctx.globalAlpha=clamp(f.l/f.ml*1.5,0,1);ctx.fillStyle=f.c;ctx.fillRect(sx-f.s/2,sy-f.z*2-f.s/2,f.s*1.4,f.s*1.4)}ctx.globalAlpha=1;
  lightPass(time,flick);
  ctx.setTransform(1,0,0,1,0,0);ctx.globalCompositeOperation='multiply';ctx.drawImage(LB,0,0,cv.width,cv.height);
  ctx.globalCompositeOperation='lighter';ctx.setTransform(DPR*Z,0,0,DPR*Z,0,0);
  for(const h of G.haz){if(h.kind!=='fire'&&h.kind!=='poison')continue;if(vis(h.x,h.y)<.1)continue;const[sx,sy]=toS(h.x,h.y),a=Math.min(1,h.t/.5),R=h.r*HW*1.2;C.save();C.translate(sx,sy);C.scale(1,.5);const fl2=.8+.2*Math.sin(time*12+h.x);glowAt(0,0,R*1.2,h.kind==='fire'?`rgba(255,110,20,${.5*a*fl2})`:`rgba(110,255,60,${.35*a})`);C.restore()}
  for(const s of G.spells){const S=SPELLS[s.k];if(S&&S.draw){try{S.draw(s,time)}catch(e){s.done=true;console.error(s.k,e)}ctx.globalCompositeOperation='lighter';ctx.globalAlpha=1}}
  for(const b of BEAMS){const pulse=.8+.2*Math.sin(time*3+b.x);const lg=ctx.createLinearGradient(0,b.y,0,b.y-b.h);lg.addColorStop(0,`rgba(${b.c},${b.a*pulse})`);lg.addColorStop(1,`rgba(${b.c},0)`);ctx.fillStyle=lg;ctx.fillRect(b.x-b.w/2,b.y-b.h,b.w,b.h);glowAt(b.x,b.y-2,b.w*2.4,`rgba(${b.c},${b.a*.8})`)}
  for(const g of GLOWS)glowAt(g.x,g.y,g.r,g.c);
  for(const f of FLAMES)flame(f[0],f[1],f[2],time,f[3]);
  for(const o of G.objs){if(o.type==='portal'&&vis(o.x,o.y)>.1)drawPortalGlow(o,time);if(o.type==='wp'&&vis(o.x,o.y)>.1){const[sx,sy]=toS(o.x,o.y),p=.5+.5*Math.sin(time*2);glowAt(sx,sy,26,`rgba(90,150,255,${.3+.3*p})`);ctx.strokeStyle=`rgba(160,210,255,${.6+.3*p})`;ctx.lineWidth=1.5;ctx.save();ctx.translate(sx,sy);ctx.scale(1,.5);ctx.beginPath();ctx.arc(0,0,14,0,6.283);ctx.moveTo(-8,0);ctx.lineTo(8,0);ctx.moveTo(0,-8);ctx.lineTo(0,8);ctx.stroke();ctx.restore()}}
  for(const p of G.proj){if(SOLIDP[p.type]||p.type==='boulder')continue;const[sx,sy]=toS(p.x,p.y),z=22;
    const C2={fire:['255,180,80','255,140,40','255,245,200'],mfire:['255,90,40','255,70,30','255,200,150'],cold:['150,210,255','90,160,255','230,245,255'],shadow:['200,90,255','150,50,220','240,200,255'],web:['230,230,230','200,200,200','255,255,255'],spore:['150,255,90','90,200,60','230,255,200'],thorn:['140,255,120','80,200,60','220,255,200'],pbolt:['210,120,255','160,80,255','250,220,255'],pbullet:['255,230,150','255,200,80','255,255,230'],arcane:['220,140,255','170,90,255','250,230,255'],poison:['150,255,90','90,200,60','230,255,200'],frost:['170,230,255','110,180,255','240,250,255'],lightning:['200,220,255','140,170,255','255,255,255'],thornm:['140,220,90','80,160,50','220,255,190']}[p.type]||(p.col?[p.col,p.col,'255,255,255']:['255,180,80','255,140,40','255,245,200']);
    const tl=p.type==='pbullet'?.9:p.type==='thorn'?.6:2.2,tx2=sx-(p.vx-p.vy)*tl,ty2=sy-z-(p.vx+p.vy)*tl*.5;
    const lg=ctx.createLinearGradient(sx,sy-z,tx2,ty2);lg.addColorStop(0,`rgba(${C2[0]},.8)`);lg.addColorStop(1,`rgba(${C2[1]},0)`);ctx.strokeStyle=lg;ctx.lineWidth=p.type==='pbullet'||p.type==='thorn'?2.5:7;ctx.lineCap='round';ctx.beginPath();ctx.moveTo(sx,sy-z);ctx.lineTo(tx2,ty2);ctx.stroke();
    glowAt(sx,sy-z,p.type==='pbullet'?10:22,`rgba(${C2[1]},.6)`);glowAt(sx,sy-z,p.type==='pbullet'?4:8,`rgba(${C2[2]},1)`)}
  for(const f of G.fx){if(f.light)continue;const[sx,sy]=toS(f.x,f.y),a=clamp(f.l/f.ml,0,1);
    if(f.ring){ringAt(sx,sy,Math.max(.1,f.r*HW*1.42),`rgba(${f.c},${a})`,4*a+1);continue}
    if(!f.add)continue;ctx.globalAlpha=a*(f.mote?.35:1);glowAt(sx,sy-f.z*2,f.s*2.6,f.c);ctx.globalAlpha=1}
  ctx.globalCompositeOperation='source-over';
  ctx.setTransform(DPR,0,0,DPR,0,0);ctx.fillStyle=VIG;ctx.fillRect(0,0,innerWidth,innerHeight);
  if(hurtFlash>0){ctx.fillStyle=`rgba(160,0,0,${hurtFlash*.5})`;ctx.fillRect(0,0,innerWidth,innerHeight)}
  if(!G.town&&P.hp<P.S.maxLife*.25){ctx.fillStyle=`rgba(130,0,0,${.12+.08*Math.sin(time*5)})`;ctx.fillRect(0,0,innerWidth,innerHeight)}
  for(const e of Lst){if(!e.m||e.m.dead||e.m.hp>=e.m.max||e.m.kind==='B')continue;const m=e.m,[sx,sy]=toS(m.x,m.y),X=sx*Z,Y=(sy-m.t.bx[1]*m.sz-12)*Z,W=m.kind==='u'?54:36;
    ctx.fillStyle='rgba(0,0,0,.7)';ctx.fillRect(X-W/2-1,Y-1,W+2,6);ctx.fillStyle=m.kind==='u'?'#e0a040':m.kind==='c'?'#6070ff':'#d03020';ctx.fillRect(X-W/2,Y,W*clamp(m.hp/m.max,0,1),4)}
  for(const w of P.pets){if(!w.max||w.hp>=w.max||w.kind==='totem')continue;const[sx,sy]=toS(w.x,w.y),X=sx*Z,Y=(sy-(w.kind==='dire'?62:40))*Z;ctx.fillStyle='rgba(0,0,0,.7)';ctx.fillRect(X-15,Y-1,30,5);ctx.fillStyle='#40c070';ctx.fillRect(X-14,Y,28*clamp(w.hp/w.max,0,1),3)}
  drawLabels();
  ctx.textAlign='center';
  for(const t of G.texts){const[sx,sy]=toS(t.x,t.y),age=.9-t.l,sc=age<.12?1.5-age*4:1;ctx.globalAlpha=clamp(t.l/.35,0,1);ctx.font=`800 ${Math.round((t.big?20:14)*sc)}px Cinzel,serif`;ctx.lineWidth=3;ctx.strokeStyle='rgba(0,0,0,.85)';const X=(sx+t.ox)*Z,Y=(sy-t.z)*Z;ctx.strokeText(t.t,X,Y);ctx.fillStyle=t.c;ctx.fillText(t.t,X,Y)}ctx.globalAlpha=1;
  if(prompt&&!held){const[sx,sy]=toS(prompt.x,prompt.y),X=sx*Z,Y=(sy-prompt.h)*Z;ctx.font='700 13px Cinzel,serif';const key=IS_TOUCH?'USE':'SPACE',txt=prompt.t,w=ctx.measureText(txt).width+(IS_TOUCH?44:56);ctx.fillStyle='rgba(8,6,4,.85)';ctx.beginPath();if(ctx.roundRect)ctx.roundRect(X-w/2,Y-14,w,26,13);else ctx.rect(X-w/2,Y-14,w,26);ctx.fill();ctx.strokeStyle='rgba(212,174,102,.6)';ctx.lineWidth=1;ctx.stroke();ctx.textAlign='left';ctx.fillStyle='#d4ae66';ctx.font='800 10px Cinzel,serif';ctx.fillText(key,X-w/2+10,Y+4);ctx.font='700 13px Cinzel,serif';ctx.fillStyle='#efe6d0';ctx.fillText(txt,X-w/2+(IS_TOUCH?38:50),Y+5);ctx.textAlign='center'}
  if(showMap)drawAutomap();else if(P.opts&&P.opts.mini)drawMinimap()}
function lightPass(time,flick){const s=DPR*Z*LB.width/cv.width;lbx.setTransform(1,0,0,1,0,0);lbx.globalCompositeOperation='source-over';lbx.fillStyle=G.town?(G.pal.amb?`rgb(${G.pal.amb})`:'rgb(92,98,134)'):G.outdoor?`rgb(${G.pal.amb||'70,74,100'})`:G.secret?'rgb(70,60,90)':'rgb(36,34,50)';lbx.fillRect(0,0,LB.width,LB.height);lbx.setTransform(s,0,0,s,0,0);lbx.globalCompositeOperation='lighter';
  const vx0=-200,vx1=VW+200,vy0=-200,vy1=VH+250;
  const Lt=(x,y,rad,c,a,h=0)=>{const[sx,sy]=toS(x,y);const R=rad*HW*1.42;if(sx+R<vx0||sx-R>vx1||sy+R<vy0||sy-R*2>vy1)return;lbx.save();lbx.translate(sx,sy-h);lbx.scale(1,.6);const g=lbx.createRadialGradient(0,0,0,0,0,R);g.addColorStop(0,`rgba(${c},${a})`);g.addColorStop(.4,`rgba(${c},${a*.6})`);g.addColorStop(1,`rgba(${c},0)`);lbx.fillStyle=g;lbx.fillRect(-R,-R,2*R,2*R);lbx.restore()};
  Lt(P.x,P.y,P.S.lightR*1.1,'255,232,200',1,10);
  for(const t of G.torches)if(G.ex[t.y*G.w+t.x])Lt(t.lx,t.ly,5.4,'255,150,70',.95*flick,20);
  for(const o of G.objs){if(o.type==='fire')Lt(o.x,o.y,9.5*flick,'255,140,60',1);else if(o.type==='portal')Lt(o.x,o.y,3.6,'90,150,255',1,20);else if(o.type==='wp')Lt(o.x,o.y,2.6,'110,170,255',.7);else if(o.type==='npc'||o.type==='smith'||o.type==='ench')Lt(o.x,o.y,2.6,o.type==='ench'?'140,200,255':'255,200,120',.6,20);else if(o.type==='campfire')Lt(o.x,o.y,5*flick,'255,140,60',.9);
    else if(o.type==='brazier')Lt(o.x,o.y,4.5*flick,'255,150,70',.9,20);else if(o.type==='cauldron')Lt(o.x,o.y,3,'120,255,140',.6,10);else if(o.type==='shrine'&&!o.used){const S=SHRINES.find(s=>s.id===o.s);Lt(o.x,o.y,3,S.c,.8,20)}}
  for(const p of G.proj)if(!SOLIDP0[p.type]&&p.type!=='boulder')Lt(p.x,p.y,2.2,p.col||(p.type==='fire'||p.type==='mfire'?'255,150,60':p.type==='cold'||p.type==='frost'?'130,190,255':p.type==='shadow'||p.type==='pbolt'||p.type==='arcane'?'190,110,255':'200,255,160'),.8,20);
  for(const w of P.pets)if(w.col&&w.kind!=='wolf'&&w.kind!=='dire'&&w.kind!=='totem')Lt(w.x,w.y,1.8,w.col,.5,10);
  for(const w of P.pets)if(w.kind==='wolf'||w.kind==='dire')Lt(w.x,w.y,1.8,'120,190,255',.55);else if(w.kind==='totem')Lt(w.x,w.y,2,'130,255,140',.5,20);
  for(const s of G.spells)if(s.k==='cyclone')Lt(s.x,s.y,2.4,'200,235,255',.6,20);
  for(const h of G.haz)if(h.kind==='fire')Lt(h.x,h.y,h.r+1.4,'255,120,40',.6*Math.min(1,h.t/.5));else if(h.kind==='heal')Lt(h.x,h.y,h.r+1,'120,255,150',.5);
  for(const t of G.tele)Lt(t.x,t.y,(t.r||1)+1,t.own==='p'?'255,160,60':'255,60,40',.35);
  for(const gi of G.items)if(gi.item&&(gi.item.rar==='unique'||gi.item.rar==='legendary'))Lt(gi.x,gi.y,1.6,gi.item.rar==='legendary'?'255,140,40':'255,190,90',.7);
  for(const f of G.fx)if(f.light)Lt(f.x,f.y,f.lr,f.lc,clamp(f.l/f.ml,0,1),10);
  if(BOSS&&BOSS.boss.id==='ashlord')Lt(BOSS.x,BOSS.y,4,'255,120,40',.6,30);
  lbx.globalCompositeOperation='source-over'}
function labelText(gi){return gi.gold?`${gi.gold} Gold`:gi.item.name}
function drawLabels(){LABELS=[];hoverLabel=null;ctx.font='600 13px Cinzel,serif';ctx.textAlign='center';ctx.textBaseline='middle';
  const vis=(x,y)=>{const i=(y|0)*G.w+(x|0);return G.ex[i]?BR[i]:0};
  const F0=P.opts?P.opts.filter:0,shown=gi=>altDown||!gi.item||F0===0||!isEquip(gi.item)||(F0===1?gi.item.rar!=='normal':gi.item.rar!=='normal'&&gi.item.rar!=='magic');
  const list=G.items.filter(gi=>vis(gi.x,gi.y)>.2&&(altDown||!gi.gold)&&shown(gi)).map(gi=>{const[sx,sy]=toS(gi.x,gi.y);const t=labelText(gi),w=ctx.measureText(t).width+14;return{gi,t,x:sx*Z-w/2,y:(sy-20)*Z-11,w,h:21}}).sort((a,b)=>b.y-a.y);
  for(const l of list){let tries=0;while(tries++<30&&LABELS.some(o=>l.x<o.x+o.w&&l.x+l.w>o.x&&l.y<o.y+o.h&&l.y+l.h>o.y))l.y-=22;LABELS.push(l)}
  for(const l of LABELS){const hov=mouse.x>=l.x&&mouse.x<=l.x+l.w&&mouse.y>=l.y&&mouse.y<=l.y+l.h;if(hov)hoverLabel=l;
    ctx.fillStyle=hov?'rgba(46,34,76,.92)':'rgba(0,0,0,.66)';ctx.beginPath();if(ctx.roundRect)ctx.roundRect(l.x,l.y,l.w,l.h,4);else ctx.rect(l.x,l.y,l.w,l.h);ctx.fill();if(hov){ctx.strokeStyle='#9a865a';ctx.lineWidth=1;ctx.stroke()}
    ctx.fillStyle=l.gi.gold?'#ecdca4':RCOL[l.gi.item.rar]||'#fff';ctx.fillText(l.t,l.x+l.w/2,l.y+l.h/2+1)}
  const o=hoverObj();if(o&&!hoverLabel){const nm=objName(o);
    if(nm){const[sx,sy]=toS(o.x,o.y);const w=ctx.measureText(nm).width+16;ctx.fillStyle='rgba(0,0,0,.78)';ctx.fillRect(sx*Z-w/2,(sy-66)*Z-11,w,22);ctx.fillStyle='#ecdca4';ctx.fillText(nm,sx*Z,(sy-66)*Z+1)}}
  ctx.textBaseline='alphabetic';
  if(hoverLabel&&!hoverLabel.gi.gold&&!domTip&&!held&&!IS_TOUCH){const ct=cmpTip(hoverLabel.gi.item);showTip(ct.h,mouse.x,mouse.y,ct.wide)}else if(!domTip)hideTip()}
function objName(o){return{npc:'Maren the Trader',wp:'Waystone',stairs:o.town?'Descend into the depths':`Stairs to floor ${G.depth+1}`,portal:o.toTown?'Portal to camp':`Portal to floor ${P.portal?P.portal.F.depth:''}`,chest:o.open?'':'Chest',
  shrine:o.used?'Dormant shrine':(SHRINES.find(s=>s.id===o.s)||{}).n,cauldron:"Horadric Cauldron",stash:'Shared Stash',board:'Quest Board',smith:'Brann the Blacksmith',ench:'Ilsa the Enchanter',barrel:o.broken?'':o.urn?'Urn':o.red?'Explosive barrel':'Barrel'}[o.type]}
function drawAutomap(){const s=6,cx=innerWidth/2,cy=innerHeight*.45;ctx.save();ctx.globalAlpha=.85;
  for(let y=0;y<G.h;y++)for(let x=0;x<G.w;x++){const i=y*G.w+x;if(!G.ex[i]||!G.edge[i])continue;const X=cx+((x-y)-(P.x-P.y))*s,Y=cy+((x+y)-(P.x+P.y))*s/2;ctx.fillStyle=G.town?'#8a7a5a':'#c8b888';ctx.fillRect(X-2,Y-1,4,2)}
  for(const o of G.objs){if(!G.ex[(o.y|0)*G.w+(o.x|0)]||o.type==='barrel')continue;const X=cx+((o.x-o.y)-(P.x-P.y))*s,Y=cy+((o.x+o.y)-(P.x+P.y))*s/2;ctx.fillStyle={stairs:'#ff8040',portal:'#60a0ff',wp:'#60a0ff',npc:'#e0c0ff',chest:'#c8a040',fire:'#ff6020',shrine:'#a0ffe0',stash:'#c8a040',cauldron:'#60ff80',board:'#ffe060',brazier:'#ff8040',smith:'#e0c0ff',ench:'#e0c0ff'}[o.type]||'#fff';ctx.fillRect(X-3,Y-3,6,6)}
  if(G.arena){const a=G.arena,X=cx+((a.cx-a.cy)-(P.x-P.y))*s,Y=cy+((a.cx+a.cy)-(P.x+P.y))*s/2;if(G.ex[a.cy*G.w+a.cx]){ctx.fillStyle='#ff3030';ctx.font='700 14px Cinzel';ctx.fillText('☠',X,Y)}}
  ctx.fillStyle='#ff3030';ctx.fillRect(cx-3,cy-3,6,6);ctx.restore();
  ctx.font='600 13px Cinzel';ctx.fillStyle='#d4ae66';ctx.textAlign='right';ctx.fillText(G.town?G.pal.n:G.secret?'The Bramble Court':`Floor ${G.depth} · ${G.pal.n}`,innerWidth-18,66);ctx.fillStyle='#8f846e';ctx.fillText('Tab or M to close map',innerWidth-18,84);ctx.textAlign='center'}

let SAFE=null,SAFEW=0;function safeIn(){if(!SAFE||SAFEW!==innerWidth){const d=document.createElement('div');d.style.cssText='position:fixed;visibility:hidden;top:0;left:0;padding-top:env(safe-area-inset-top);padding-right:env(safe-area-inset-right)';document.body.appendChild(d);const cs=getComputedStyle(d);SAFE={t:parseFloat(cs.paddingTop)||0,r:parseFloat(cs.paddingRight)||0};d.remove();SAFEW=innerWidth}return SAFE}
function drawMinimap(){const s=IS_TOUCH?2.4:3,R0=IS_TOUCH?42:84,land=IS_TOUCH&&innerWidth>innerHeight,cx=innerWidth-R0-(land?118:14)-safeIn().r,cy=R0+safeIn().t+(land?8:IS_TOUCH?54:52);ctx.save();ctx.beginPath();ctx.arc(cx,cy,R0,0,6.283);ctx.fillStyle='rgba(6,5,4,.62)';ctx.fill();ctx.strokeStyle='rgba(150,120,80,.8)';ctx.lineWidth=2;ctx.stroke();ctx.clip();
  const rx=Math.ceil(R0/s)+2,px=P.x|0,py=P.y|0;ctx.fillStyle=G.town?'rgba(200,180,130,.65)':G.outdoor?'rgba(170,200,140,.6)':'rgba(220,200,150,.7)';
  for(let y=py-rx;y<=py+rx;y++)for(let x=px-rx;x<=px+rx;x++){if(x<0||y<0||x>=G.w||y>=G.h)continue;const i=y*G.w+x;if(!G.ex[i]||!G.edge[i])continue;const X=cx+((x-y)-(P.x-P.y))*s,Y=cy+((x+y)-(P.x+P.y))*s/2;ctx.fillRect(X-1.5,Y-.75,3,1.5)}
  for(const o of G.objs){if(o.type==='barrel'||!G.ex[(o.y|0)*G.w+(o.x|0)])continue;const X=cx+((o.x-o.y)-(P.x-P.y))*s,Y=cy+((o.x+o.y)-(P.x+P.y))*s/2;const c={stairs:'#ff8040',portal:'#60a0ff',wp:'#60a0ff',npc:'#e0c0ff',smith:'#e0c0ff',ench:'#e0c0ff',chest:'#c8a040',shrine:'#a0ffe0',stash:'#c8a040',board:'#ffe060'}[o.type];if(!c)continue;ctx.fillStyle=c;ctx.fillRect(X-2.5,Y-2.5,5,5)}
  for(const m of G.mons){if(m.dead)continue;const i=(m.y|0)*G.w+(m.x|0);if(!G.ex[i]||BR[i]<.2)continue;const X=cx+((m.x-m.y)-(P.x-P.y))*s,Y=cy+((m.x+m.y)-(P.x+P.y))*s/2;ctx.fillStyle=m.kind==='B'?'#ff3030':m.kind==='u'?'#ffb040':m.kind==='c'?'#7080ff':'#d04030';ctx.fillRect(X-1.5,Y-1.5,3,3)}
  if(G.arena&&G.ex[G.arena.cy*G.w+G.arena.cx]){const a=G.arena,X=cx+((a.cx-a.cy)-(P.x-P.y))*s,Y=cy+((a.cx+a.cy)-(P.x+P.y))*s/2;ctx.fillStyle='#ff3030';ctx.font='700 12px Cinzel';ctx.textAlign='center';ctx.fillText('☠',X,Y)}
  ctx.fillStyle='#fff';ctx.fillRect(cx-2,cy-2,4,4);ctx.restore();
  ctx.font='600 11px Cinzel';ctx.fillStyle='#d4ae66';ctx.textAlign='center';ctx.fillText(G.town?G.pal.n:G.secret?'Bramble Court':'Floor '+G.depth+(G.outdoor?' · '+G.pal.n:''),cx,cy+R0+14)}
