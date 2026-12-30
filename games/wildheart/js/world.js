'use strict';
/* ============ Wildheart world: acts, floors, outdoor areas, arenas, camps, transitions ============ */
function baseFloor(w,h,town,depth,pal){const F={town,depth,w,h,m:new Uint8Array(w*h),k:new Uint8Array(w*h),ex:new Uint8Array(w*h),lt:new Float32Array(w*h),rv:new Uint8Array(w*h),edge:new Uint8Array(w*h),ao:new Uint8Array(w*h),
  mons:[],items:[],objs:[],decals:[],torches:[],tmap:new Map(),proj:[],fx:[],texts:[],haz:[],tele:[],traps:[],corpses:[],spells:[],arena:null,pal,act:0};for(let i=0;i<w*h;i++)F.rv[i]=rnd()*256;return F}
function finish(F){const{w,h,m}=F;const at=(x,y)=>x>=0&&y>=0&&x<w&&y<h?m[y*w+x]:0;
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){const i=y*w+x;F.edge[i]=0;F.ao[i]=0;if(m[i]){F.ao[i]=F.outdoor?0:(at(x-1,y)?0:1)|(at(x,y-1)?0:2);continue}let e=0;for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++)if(at(x+dx,y+dy)===1)e=1;F.edge[i]=e}}
function addLight(F,cx,cy,rad,int){for(let y=Math.floor(cy-rad);y<=cy+rad;y++)for(let x=Math.floor(cx-rad);x<=cx+rad;x++){if(x<0||y<0||x>=F.w||y>=F.h)continue;const d=Math.hypot(x+.5-cx,y+.5-cy);if(d<rad){const i=y*F.w+x;F.lt[i]=Math.max(F.lt[i],int*(1-d/rad))}}}
function placeTorches(F,chance,spacing){const{w,h,m}=F;for(let y=1;y<h-1;y++)for(let x=1;x<w-1;x++){if(m[y*w+x])continue;let face=null;if(m[(y+1)*w+x]===1)face='L';else if(m[y*w+x+1]===1)face='R';if(!face||rnd()>chance)continue;if(F.torches.some(t=>Math.abs(t.x-x)+Math.abs(t.y-y)<spacing))continue;
  const t={x,y,face,lx:face==='L'?x+.5:x+1.4,ly:face==='L'?y+1.4:y+.5,seed:rnd()*9};F.torches.push(t);F.tmap.set(y*w+x,t);addLight(F,t.lx,t.ly,5.5,.85)}}
function roomSpot(F,r){for(let k=0;k<25;k++){const x=r.x+rf(.6,r.w-.6),y=r.y+rf(.6,r.h-.6);if(F.m[(y|0)*F.w+(x|0)]===1)return{x,y}}return null}
/* ---------- acts & monster pools ---------- */
const localFloor=d=>((d-1)%15)+1;
function actMons(d){if(inAbyss(d)){const s=new Set();ACTS.forEach(A=>A.mons.forEach(m=>s.add(m)));return[...s]}const A=ACTS[actOf(d)],L=localFloor(d);return A.mons.slice(0,Math.min(A.mons.length,3+Math.floor(L/2)))}
function monTypes(d){return actMons(d)}
const effDepth=d=>Math.max(d,(P?P.lvl:1)-3);
function scaleM(d){const e=effDepth(d);return{e,hm:1+.45*(e-1)+.02*(e-1)**2,dm:(1+.3*(e-1)+.01*(e-1)**2)*(1.6-Math.min(.4,e*.013))}}
function spawnPack(F,room,d,forced){const types=actMons(d),tk=forced||pick(types),t=MT[tk];if(!t)return;let n=Math.round((ri(t.pack[0],t.pack[1])+Math.min(3,Math.floor(d/12)))*rf(1.3,1.5));const champ=!forced&&rnd()<.24+Math.min(.16,d*.008);if(champ)n=Math.max(2,Math.ceil(n*.6));
  const pool=UMODS.filter(u=>u[0]!=='Stone Skin'&&(u[0]!=='Multishot'||t.ranged)),pm=champ?pool.slice().sort(()=>rnd()-.5).slice(0,d>10?2:1):[];
  for(let i=0;i<n;i++){const p=roomSpot(F,room);if(p){const m=mkMon(tk,p.x,p.y,d,champ?'c':'n');if(champ){pm.forEach(([nm,f])=>{f(m);m.mods.push(nm)});m.max=m.hp}F.mons.push(m)}}
  if(t.with){for(let i=0;i<ri(3,5);i++){const p=roomSpot(F,room);if(p)F.mons.push(mkMon(t.with,p.x,p.y,d,'n'))}}}
function mkMon(type,x,y,d,kind){const t=MT[type],{e,hm,dm}=scaleM(d),D=DIFFS[P?P.diff||0:0];
  const m={type,t,x,y,r:t.r,mlvl:e+1,hp:t.hp*hm*D.hp,dmin:t.d[0]*dm*D.dmg,dmax:t.d[1]*dm*D.dmg,sp:t.sp*rf(.9,1.1),xp:t.xp*hm*1.1,cd:rf(.3,1),flash:0,stun:0,path:[],repath:0,aggro:false,face:rnd()<.5?1:-1,anim:rnd()*9,kind,mods:[],name:t.n,dead:false,dt:0,home:{x,y},sz:t.sz||1,swing:0,atkMul:.87,stuck:0,wt:0,mv:0,st:{},spc:rf(2,5),slot:rnd()*6.283};
  if(t.ai==='gargoyle')m.dormant=true;
  if(kind==='c'){m.hp*=2.5;m.dmin*=1.4;m.dmax*=1.4;m.xp*=3;m.sp*=1.15;m.name='Champion '+t.n;m.sz*=1.1}
  if(kind==='m'){m.hp*=1.4;m.xp*=1.5;m.name=t.n+' Minion'}
  if(kind==='u'){m.hp*=4.5;m.dmin*=1.5;m.dmax*=1.5;m.xp*=7;m.sz*=1.25;m.r*=1.2;m.name=pick(UN1)+pick(UN2)+' '+pick(UN3);const pool=UMODS.filter(u=>u[0]!=='Multishot'||t.ranged);const ms=pool.slice().sort(()=>rnd()-.5).slice(0,d>=20?3:d>=6?2:1);ms.forEach(([n,f])=>{f(m);m.mods.push(n)})}
  m.max=m.hp;return m}
function mkBoss(B,x,y,d){const{e,hm,dm}=scaleM(d),D=DIFFS[P?P.diff||0:0],ab=B.actBoss?1.5:1;
  const m={type:B.id,boss:B,t:{n:B.n,bx:B.bx,r:B.r,cd:B.cd,hp:B.hp,el:B.el},x,y,r:B.r,mlvl:e+2,hp:B.hp*hm*D.hp*ab,dmin:B.d[0]*dm*D.dmg,dmax:B.d[1]*dm*D.dmg,sp:B.sp,xp:400*hm*ab,cd:1.5,flash:0,stun:0,path:[],repath:0,aggro:false,face:-1,anim:0,kind:'B',mods:[],name:B.n,dead:false,dt:0,home:{x,y},sz:1,swing:0,atkMul:1,stuck:0,wt:0,mv:0,st:{},phase:0,ab:{a:3,b:6,c:9},cast:0};
  m.max=m.hp;return m}
function bossFor(d,secret){if(secret)return TOAD;if(inAbyss(d)){const ks=Object.keys(BOSSDEF).filter(k=>k!=='toad');return BOSSDEF[ks[Math.floor(d/5)%ks.length]]}const A=ACTS[actOf(d)],L=localFloor(d);return BOSSDEF[L===15?A.actBoss:L===10?A.bosses[1]:A.bosses[0]]}
function floorPal(d){if(inAbyss(d)){const A=ACTS[d%4];return A.pals[d%A.pals.length]}const A=ACTS[actOf(d)];return A.pals[Math.floor((localFloor(d)-1)/4)%A.pals.length]}
const isOutdoor=d=>!inAbyss(d)&&[2,4,7,9,12,14].includes(localFloor(d));
const floorName=F=>F.town?F.pal.n:F.secret?'The Bramble Court':inAbyss(F.depth)?'The Abyss · '+F.pal.n:F.pal.n;
/* ---------- extras ---------- */
function placeExtras(F,rooms,d,start){
  const urn=/Ossuary|Catacombs|Temple|Vaults/.test(F.pal.n);
  rooms.forEach((r,i)=>{if(i===0||r.arena)return;const n=ri(0,3);for(let k=0;k<n;k++){const p=roomSpot(F,r);if(!p)continue;const c=ri(1,3);for(let j=0;j<c;j++){const x=Math.floor(p.x)+.5+rf(-.25,.25)+(j%2)*.6,y=Math.floor(p.y)+.5+rf(-.25,.25)+Math.floor(j/2)*.6;if(F.m[(y|0)*F.w+(x|0)]===1)F.objs.push({type:'barrel',x,y,urn,red:!urn&&rnd()<.12,hp:1})}}});
  const cand=rooms.filter((r,i)=>i>0&&!r.arena);for(let k=0;k<(rnd()<.6?2:1)&&cand.length;k++){const r=cand.splice(ri(0,cand.length-1),1)[0],S=pick(SHRINES);F.objs.push({type:'shrine',s:S.id,x:r.cx+.5,y:r.cy+.5,used:false})}
  if(d>=3&&!F.outdoor){const w=F.w,m=F.m;let tries=0,n=ri(3,6);while(n>0&&tries++<800){const x=ri(2,w-3),y=ri(2,F.h-3),i=y*w+x;if(m[i]!==1)continue;
      const corr=(m[i-1]===0&&m[i+1]===0)||(m[i-w]===0&&m[i+w]===0);if(!corr||Math.hypot(x+.5-start.x,y+.5-start.y)<8)continue;if(F.traps.some(t=>Math.abs(t.x-x)+Math.abs(t.y-y)<4))continue;
      F.traps.push({x:x+.5,y:y+.5,kind:d>=8&&rnd()<.4?'vent':'spike',ph:rnd()*3,on:0});n--}}}
function carveRooms(F,max,reserve){const{w,h,m}=F,rooms=[];const carve=(x,y)=>{if(x>1&&y>1&&x<w-2&&y<h-2)m[y*w+x]=1};
  if(reserve)rooms.push(reserve);
  for(let i=0;i<300&&rooms.length<max;i++){const rw=ri(5,10),rh=ri(5,10),x=ri(2,w-rw-3),y=ri(2,h-rh-3);
    if(rooms.some(r=>x<r.x+r.w+3&&x+rw+3>r.x&&y<r.y+r.h+3&&y+rh+3>r.y))continue;rooms.push({x,y,w:rw,h:rh,cx:x+(rw>>1),cy:y+(rh>>1)})}
  for(const r of rooms)for(let yy=r.y;yy<r.y+r.h;yy++)for(let xx=r.x;xx<r.x+r.w;xx++)carve(xx,yy);
  const corr=(a,b)=>{let x=a.cx,y=a.cy;const sx=()=>{while(x!==b.cx){carve(x,y);carve(x,y+1);x+=Math.sign(b.cx-x)}},sy=()=>{while(y!==b.cy){carve(x,y);carve(x+1,y);y+=Math.sign(b.cy-y)}};if(rnd()<.5){sx();sy()}else{sy();sx()}carve(x,y);carve(x+1,y);carve(x,y+1);carve(x+1,y+1)};
  return{rooms,corr}}
function genFloor(d,secret){return!secret&&isOutdoor(d)?genOutdoor(d):genDungeon(d,secret)}
function genDungeon(d,secret){
  const w=56,h=56,pal=secret?SPAL:floorPal(d),F=baseFloor(w,h,false,d,pal),bossFloor=secret||d%5===0;F.secret=!!secret;F.act=secret?0:inAbyss(d)?d%4:actOf(d);
  let arena=null;if(bossFloor){const aw=15,ah=13,corner=ri(0,3),ax=corner&1?w-aw-3:3,ay=corner&2?h-ah-3:3;arena={x:ax,y:ay,w:aw,h:ah,cx:ax+(aw>>1),cy:ay+(ah>>1),arena:true}}
  const{rooms,corr}=carveRooms(F,arena?10:11,arena);
  const normal=rooms.filter(r=>!r.arena);
  let first=normal[0];if(arena){let bd=-1;for(const r of normal){const dd=Math.abs(r.cx-arena.cx)+Math.abs(r.cy-arena.cy);if(dd>bd){bd=dd;first=r}}}
  const order=[first],left=normal.filter(r=>r!==first);
  while(left.length){const L0=order[order.length-1];let bi=0,bd=1e9;left.forEach((r,i)=>{const dd=Math.abs(r.cx-L0.cx)+Math.abs(r.cy-L0.cy);if(dd<bd){bd=dd;bi=i}});order.push(left.splice(bi,1)[0])}
  for(let i=1;i<order.length;i++)corr(order[i-1],order[i]);
  for(let k=0;k<2;k++){const a=pick(order),b=pick(order);if(a!==b)corr(a,b)}
  if(arena){let near=order[0],bd=1e9;for(const r of order){const dd=Math.abs(r.cx-arena.cx)+Math.abs(r.cy-arena.cy);if(dd<bd){bd=dd;near=r}}corr(near,arena)}
  F.start={x:first.cx+.5,y:first.cy+.5};
  placeTorches(F,secret?.04:.07,5);finish(F);
  if(arena){const gates=[];for(let y=arena.y-1;y<=arena.y+arena.h;y++)for(let x=arena.x-1;x<=arena.x+arena.w;x++){const ring=x===arena.x-1||x===arena.x+arena.w||y===arena.y-1||y===arena.y+arena.h;if(ring&&F.m[y*w+x]===1)gates.push(y*w+x)}
    arena.gates=gates;arena.sealed=false;F.arena=arena;addLight(F,arena.cx+.5,arena.cy+.5,7,.45);
    const B=bossFor(d,secret),bm=mkBoss(B,arena.cx+.5,arena.cy+.5,d);if(inAbyss(d)){const cyc=Math.floor((d-60)/20);bm.hp*=1+cyc*.5;bm.max=bm.hp}F.mons.push(bm);arena.boss=bm;
    for(const[cx,cy]of[[arena.x+1,arena.y+1],[arena.x+arena.w-2,arena.y+1],[arena.x+1,arena.y+arena.h-2],[arena.x+arena.w-2,arena.y+arena.h-2]])F.objs.push({type:'brazier',x:cx+.5,y:cy+.5})}
  else F.objs.push({type:'stairs',x:order[order.length-1].cx+.5,y:order[order.length-1].cy+.5});
  for(let i=0;i<40;i++){const r=pick(order);F.decals.push({x:r.x+rf(.3,r.w-.3),y:r.y+rf(.3,r.h-.3),t:secret?pick(['shroom','shroom','grass']):F.act===1?pick(['bones','ice','rubble','ice']):F.act===2?pick(['grass','bones','rubble','vine']):pick(['bones','blood','rubble','rubble','bones']),s:rnd()*9})}
  order.forEach((r,i)=>{if(i===0)return;if(rnd()<.28){const p=roomSpot(F,r);if(p)F.objs.push({type:'chest',x:Math.floor(p.x)+.5,y:Math.floor(p.y)+.5,open:false})}
    if(secret){spawnPack(F,r,d,'sporeling');return}
    if(i<order.length-1||arena)if(rnd()<.85)spawnPack(F,r,d);if(rnd()<.3&&i>2)spawnPack(F,r,d)});
  if(!arena)placeUnique(F,order[order.length-1],d);
  placeExtras(F,order,d,F.start);
  F.mons=F.mons.filter(mo=>mo.kind==='B'||Math.hypot(mo.x-F.start.x,mo.y-F.start.y)>6);
  return F}
function placeUnique(F,room,d){const ut=pick(actMons(d)),ub=roomSpot(F,room);if(ub){F.mons.push(mkMon(ut,ub.x,ub.y,d,'u'));for(let i=0;i<ri(2,4);i++){const p=roomSpot(F,room);if(p)F.mons.push(mkMon(ut,p.x,p.y,d,'m'))}}}
function genOutdoor(d){const A=ACTS[actOf(d)],w=60,h=60;let F,cells,tries=0;
  do{F=baseFloor(w,h,false,d,A.out);F.outdoor=true;F.act=actOf(d);const m=F.m;
    for(let y=0;y<h;y++)for(let x=0;x<w;x++)m[y*w+x]=(x<3||y<3||x>=w-3||y>=h-3)?0:rnd()<.4?0:1;
    for(let it=0;it<4;it++){const n=new Uint8Array(m);for(let y=1;y<h-1;y++)for(let x=1;x<w-1;x++){let c=0;for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++)if(!m[(y+dy)*w+x+dx])c++;n[y*w+x]=(x<3||y<3||x>=w-3||y>=h-3)?0:c>=5?0:1}m.set(n)}
    const reg=new Int32Array(w*h).fill(-1);let best=-1,bestN=0,rid=0;
    for(let i=0;i<w*h;i++)if(m[i]&&reg[i]<0){const q=[i];reg[i]=rid;let n=0;while(q.length){const c=q.pop();n++;const cx=c%w,cy=(c/w)|0;for(const[dx,dy]of[[1,0],[-1,0],[0,1],[0,-1]]){const ni=(cy+dy)*w+cx+dx;if(m[ni]&&reg[ni]<0){reg[ni]=rid;q.push(ni)}}}if(n>bestN){bestN=n;best=rid}rid++}
    for(let i=0;i<w*h;i++)if(m[i]&&reg[i]!==best)m[i]=0;cells=bestN}while(cells<w*h*.35&&tries++<6);
  const m=F.m,fl=[];for(let i=0;i<w*h;i++)if(m[i])fl.push(i);
  let s=fl[0];for(const i of fl)if((i%w)+((i/w)|0)<(s%w)+((s/w)|0))s=i;
  const D=new Int32Array(w*h).fill(-1),q=[s];D[s]=0;let far=s;while(q.length){const c=q.shift();if(D[c]>D[far])far=c;const cx=c%w,cy=(c/w)|0;for(const[dx,dy]of[[1,0],[-1,0],[0,1],[0,-1]]){const ni=(cy+dy)*w+cx+dx;if(m[ni]&&D[ni]<0){D[ni]=D[c]+1;q.push(ni)}}}
  F.start={x:s%w+.5,y:((s/w)|0)+.5};F.objs.push({type:'stairs',x:far%w+.5,y:((far/w)|0)+.5});finish(F);
  const pts=[];for(let k=0;k<400&&pts.length<13;k++){const i=pick(fl),x=i%w+.5,y=((i/w)|0)+.5;if(Math.hypot(x-F.start.x,y-F.start.y)<9)continue;if(pts.some(p=>Math.hypot(p.x-x,p.y-y)<6))continue;let open=0;for(let dy=-2;dy<=2;dy++)for(let dx=-2;dx<=2;dx++)if(m[((y|0)+dy)*w+(x|0)+dx])open++;if(open<16)continue;pts.push({x,y})}
  const rooms=[{x:F.start.x-2,y:F.start.y-2,w:4,h:4,cx:F.start.x|0,cy:F.start.y|0},...pts.map(p=>({x:p.x-2.5,y:p.y-2.5,w:5,h:5,cx:p.x|0,cy:p.y|0}))];
  rooms.forEach((r,i)=>{if(i===0)return;if(rnd()<.22){const p=roomSpot(F,r);if(p)F.objs.push({type:'chest',x:Math.floor(p.x)+.5,y:Math.floor(p.y)+.5,open:false})}if(rnd()<.85)spawnPack(F,r,d);if(rnd()<.2)spawnPack(F,r,d)});
  placeUnique(F,{x:(far%w)-3,y:((far/w)|0)-3,w:6,h:6},d);
  for(let i=0;i<70;i++){const j=pick(fl);F.decals.push({x:j%w+rf(.1,.9),y:((j/w)|0)+rf(.1,.9),t:F.act===1?pick(['ice','snowdrift','snowdrift','bones']):F.act===2?pick(['grass','vine','flower','grass']):F.act===3?pick(['ember','rubble','bones','ember']):pick(['grass','grass','bones','grave']),s:rnd()*9})}
  for(let i=0;i<5;i++){const p=pick(pts);if(p){F.objs.push({type:'campfire',x:p.x+rf(-1,1),y:p.y+rf(-1,1)});addLight(F,p.x,p.y,5,.8)}}
  placeExtras(F,rooms,d,F.start);
  F.mons=F.mons.filter(mo=>Math.hypot(mo.x-F.start.x,mo.y-F.start.y)>7);
  return F}
const TOWNS=[];
function townFor(a){return TOWNS[a]||(TOWNS[a]=genTown(a))}
function genTown(a=0){const w=30,h=30,A=ACTS[a],F=baseFloor(w,h,true,0,A.campPal);F.act=a;
  for(let y=1;y<h-1;y++)for(let x=1;x<w-1;x++)F.m[y*w+x]=1;
  for(const[x,y]of[[6,6],[7,6],[6,7],[22,7],[23,7],[22,22],[7,22],[7,23],[23,21]])F.m[y*w+x]=0;
  for(let i=2;i<w-2;i++){F.k[15*w+i]=2;F.k[14*w+i]=2;F.k[i*w+15]=2;F.k[i*w+14]=2}
  F.ex.fill(1);F.start={x:15,y:18};
  F.objs.push({type:'fire',x:15,y:15},{type:'npc',x:11.5,y:12.5,name:'Maren the Trader'},{type:'wp',x:19.5,y:11.5},{type:'stairs',x:15,y:26.5,town:true},
    {type:'cauldron',x:10.5,y:18.5},{type:'stash',x:20.5,y:18.5},{type:'board',x:16.5,y:9.6},{type:'smith',x:8.5,y:15.5},{type:'ench',x:22.5,y:14.5});
  addLight(F,15,15,9,1);addLight(F,10.5,18.5,3,.5);addLight(F,8.5,15.5,3,.6);addLight(F,22.5,14.5,3,.5);placeTorches(F,.25,6);finish(F);return F}

/* ---------- arena ---------- */
function setGates(F,closed){if(!F.arena)return;for(const i of F.arena.gates)F.m[i]=closed?0:1;F.arena.sealed=closed;finish(F);for(const i of F.arena.gates)F.ex[i]=1}
function inArena(e){const a=G.arena;return a&&e.x>a.x+.6&&e.x<a.x+a.w-.6&&e.y>a.y+.6&&e.y<a.y+a.h-.6}
function checkArena(){const a=G.arena;if(!a||a.sealed||!a.boss||a.boss.dead)return;if(inArena(P)){setGates(G,true);BOSS=a.boss;BOSS.aggro=true;SFX('gate');setTimeout(()=>SFX('bossroar'),250);shake=.6;bossCard(BOSS);musicMode('boss');
    for(const p of P.pets)if(!inArena(p)&&p.ai!=='turret'){p.x=P.x;p.y=P.y}}}
function bossDefeated(m){const a=G.arena;BOSS=null;if(a){setGates(G,false);G.objs.push({type:'stairs',x:a.cx+.5,y:a.cy+.5+1.5});}
  banner(m.boss.n+' has fallen',m.boss.actBoss&&G.depth<60?`${ACTS[actOf(G.depth)].n} is cleared. ${ACTS[actOf(G.depth)+1]?ACTS[actOf(G.depth)+1].n+' awaits below.':''}`:'The way down is open');
  musicMode(G.secret?'secret':'dungeon');P.stats.bosses=(P.stats.bosses||0)+1;hubEvent('boss',{n:m.boss.n,id:m.boss.id,act:!!m.boss.actBoss,depth:G.depth,secret:!!G.secret});
  if(m.boss.actBoss&&!G.secret&&G.depth<=60){const a=actOf(G.depth),st=(P.stats.actStart||{})[a];if(st!=null)hubEvent('actclear',{act:a+1,sec:(P.stats.time||0)-st})}questEvent('boss',G.depth);
  if(!G.secret&&G.depth===5&&!P.gotAcorn){P.gotAcorn=1;dropItem(m.x,m.y,makeQuest('acorn'))}}

/* ---------- transitions ---------- */
function spawnPlayer(x,y){Object.assign(P,{x,y,r:.3,path:[],face:1,dir:{x:.707,y:.707},anim:0,atkCd:0,castCd:0,tgt:null,tHold:'mL',use:null,pick:null,swing:0,hpPot:0,hpRate:0,mpPot:0,mpRate:0,walking:false,dead:false,trp:0,stuck:0,tskill:'attack',root:0,dashT:0,dashCd:0,moveCd:0,dvx:0,dvy:0,ghosts:[],soft:null,dashHit:null,slow:0,charge:null,stealth:0,reload:0,ifr:0});camSnap=true}
function enterFloor(F,pos){G=F;pos=pos||F.start;spawnPlayer(pos.x,pos.y);BOSS=null;if(!F.town)P.lastDepth=F.depth;
  P.pets=P.pets.filter(p=>p.keep);P.pets.forEach(w=>{w.x=pos.x+rf(-.4,.4);w.y=pos.y+rf(-.4,.4);if(!free(w.x,w.y,.2)){w.x=pos.x;w.y=pos.y}w.tgt=null;w.path=[]});
  if(F.arena&&F.arena.sealed&&F.arena.boss&&!F.arena.boss.dead){setGates(F,false);const b=F.arena.boss;b.hp=b.max;b.phase=0;b.x=b.home.x;b.y=b.home.y;b.hide=0;b.burrow=0;b.dash=null;F.mons=F.mons.filter(m=>!m.summoned);F.tele=[];F.haz=[]}
  calc();['pShop','pWp','pStash','pCaul','pQuest','pSmith','pEnch'].forEach(id=>$(id)&&closeP(id));
  const newAct=!F.town&&!F.secret&&!inAbyss(F.depth)&&localFloor(F.depth)===1;if(newAct){P.stats.actStart=P.stats.actStart||{};if(P.stats.actStart[actOf(F.depth)]==null)P.stats.actStart[actOf(F.depth)]=P.stats.time||0}
  if(!F.town&&!F.secret)hubEvent('floor',{depth:F.depth});
  banner(F.town?F.pal.n:F.secret?'The Bramble Court':newAct?`Act ${['I','II','III','IV'][actOf(F.depth)]}: ${ACTS[actOf(F.depth)].n}`:inAbyss(F.depth)?'Abyss · Floor '+F.depth:'Floor '+F.depth,
    F.town?'Rest, trade, then descend':F.secret?'Something is watching from the toadstools':newAct?'Floor '+F.depth+' · '+F.pal.n:floorName(F)+(F.depth%5===0?' · '+(localFloor(F.depth)===15&&!inAbyss(F.depth)?'the act\u2019s master awaits':'a great evil stirs'):''));
  musicMode(F.town?'town':F.secret?'secret':'dungeon');
  explore();if(!F.town)questEvent('floor',F.depth);save();hud()}
function goDown(){const d=G.town?Math.min(P.deepest||1,G.act*15+1)||1:G.secret?Math.max(1,P.deepest):G.depth+1;const dd=G.town?Math.max(1,G.act*15+1):d;P.deepest=Math.max(P.deepest,dd);P.portal=null;removeTownPortals();const F=genFloor(dd);enterFloor(F,F.start);SFX('portal')}
function goFloor(d){P.portal=null;removeTownPortals();const F=genFloor(d);P.deepest=Math.max(P.deepest,d);enterFloor(F,F.start);SFX('portal')}
function goCamp(a){P.portal=null;removeTownPortals();enterFloor(townFor(a),null);SFX('portal')}
function goSecret(){const i=P.inv.findIndex(it=>it.t==='quest'&&it.q==='acorn');if(i<0)return;P.inv.splice(i,1);P.portal=null;removeTownPortals();const F=genDungeon(Math.max(3,P.deepest),true);enterFloor(F,F.start);SFX('portal');msg('The acorn splits open and the world twists...','c-quest')}
function removeTownPortals(){TOWNS.forEach(T0=>{if(T0)T0.objs=T0.objs.filter(o=>o.type!=='portal')})}
function castPortal(){if(G.town){msg('The camp is already safe.');return}if(G.arena&&G.arena.sealed){msg('Dark magic seals this arena.');return}
  G.objs=G.objs.filter(o=>o.type!=='portal');G.objs.push({type:'portal',x:P.x,y:P.y,toTown:true});P.portal={F:G,x:P.x,y:P.y};const T0=townFor(G.secret?0:inAbyss(G.depth)?3:actOf(G.depth));
  removeTownPortals();T0.objs.push({type:'portal',x:16.5,y:20.5,toTown:false});SFX('portal');enterFloor(T0,{x:15.5,y:21.2});msg('You step through the portal to camp.')}
function usePortal(o){if(o.toTown)enterFloor(townFor(G.secret?0:inAbyss(G.depth)?3:actOf(G.depth)),{x:15.5,y:21.2});else if(P.portal){const pf=P.portal;enterFloor(pf.F,{x:pf.x+.45,y:pf.y+.45})}SFX('portal')}
/* ---------- walk & path ---------- */
const T=(x,y)=>x<0||y<0||x>=G.w||y>=G.h?0:G.m[y*G.w+x];
const walk=(x,y)=>T(Math.floor(x),Math.floor(y))===1;
const free=(x,y,r)=>walk(x-r,y-r)&&walk(x+r,y-r)&&walk(x-r,y+r)&&walk(x+r,y+r);
function tryMove(e,dx,dy){const r=e.r*.8;if(free(e.x+dx,e.y,r))e.x+=dx;if(free(e.x,e.y+dy,r))e.y+=dy}
function clearLine(a,b,r=.2){const dx=b.x-a.x,dy=b.y-a.y,d=Math.hypot(dx,dy),n=Math.ceil(d/.3);for(let k=1;k<n;k++){const t=k/n;if(!free(a.x+dx*t,a.y+dy*t,r))return false}return true}
const DIRS=[[1,0,1],[-1,0,1],[0,1,1],[0,-1,1],[1,1,1.414],[1,-1,1.414],[-1,1,1.414],[-1,-1,1.414]];
function findPath(sx,sy,tx,ty,maxN=3000,r=.22){
  const w=G.w,h=G.h,s=(sy|0)*w+(sx|0);let t=(ty|0)*w+(tx|0);const exact=walk(tx,ty);
  if(!exact){let best=-1,bd=1e9;const cx=tx|0,cy=ty|0;for(let dy=-3;dy<=3;dy++)for(let dx=-3;dx<=3;dx++){if(T(cx+dx,cy+dy)===1){const dd=dx*dx+dy*dy;if(dd<bd){bd=dd;best=(cy+dy)*w+cx+dx}}}if(best<0)return[];t=best}
  if(s===t)return exact?[{x:tx,y:ty}]:[];
  const g=new Float32Array(w*h).fill(1e9),f=new Float32Array(w*h).fill(1e9),from=new Int32Array(w*h).fill(-1),closed=new Uint8Array(w*h),open=[s],hx=t%w,hy=(t/w)|0;
  const H=i=>{const dx=Math.abs(i%w-hx),dy=Math.abs(((i/w)|0)-hy);return Math.max(dx,dy)+.414*Math.min(dx,dy)};
  g[s]=0;f[s]=H(s);let n=0,found=false;
  while(open.length&&n++<maxN){let bi=0;for(let i=1;i<open.length;i++)if(f[open[i]]<f[open[bi]])bi=i;const c=open[bi];open[bi]=open[open.length-1];open.pop();
    if(c===t){found=true;break}if(closed[c])continue;closed[c]=1;const cx=c%w,cy=(c/w)|0;
    for(const[dx,dy,cost]of DIRS){const nx=cx+dx,ny=cy+dy;if(T(nx,ny)!==1)continue;if(dx&&dy&&(T(cx+dx,cy)!==1||T(cx,cy+dy)!==1))continue;const ni=ny*w+nx;if(closed[ni])continue;const ng=g[c]+cost;if(ng<g[ni]){g[ni]=ng;f[ni]=ng+H(ni);from[ni]=c;open.push(ni)}}}
  if(!found)return[];
  const pts=[];let c=t;while(c!==s&&c>=0){pts.push({x:c%w+.5,y:((c/w)|0)+.5});c=from[c]}pts.reverse();
  if(exact)pts[pts.length-1]={x:tx,y:ty};
  const out=[];let cur={x:sx,y:sy},i=0;
  while(i<pts.length){let j=Math.min(pts.length-1,i+14);while(j>i&&!clearLine(cur,pts[j],r))j--;out.push(pts[j]);cur=pts[j];i=j+1}
  return out}
function setFace(e,dx,dy){if(Math.abs(dx-dy)>.02)e.face=dx-dy>0?1:-1}
function followPath(e,dt,sp){if(!e.path||!e.path.length)return false;let st=sp*dt;const ox=e.x,oy=e.y,want=st;
  while(st>1e-4&&e.path.length){const p=e.path[0],dx=p.x-e.x,dy=p.y-e.y,d=Math.hypot(dx,dy);if(d<.04){e.path.shift();continue}
    setFace(e,dx,dy);if(e===P)P.dir={x:dx/d,y:dy/d};if(d<=st){tryMove(e,dx,dy);if(Math.hypot(p.x-e.x,p.y-e.y)<.05)e.path.shift();st-=d;break}else{tryMove(e,dx/d*st,dy/d*st);st=0}}
  if(Math.hypot(e.x-ox,e.y-oy)<want*.25){e.stuck=(e.stuck||0)+dt;if(e.stuck>.35){e.path=[];e.stuck=0}}else e.stuck=0;
  return true}
function faceTo(e,t){const dx=t.x-e.x,dy=t.y-e.y;setFace(e,dx,dy);if(e===P){const d=Math.hypot(dx,dy);if(d>.01)P.dir={x:dx/d,y:dy/d}}}
function chase(e,g,dt,sp){e.repath-=dt;
  if(clearLine(e,g,e.r*.8)){e.path=[];const dx=g.x-e.x,dy=g.y-e.y,d=Math.hypot(dx,dy)||1;tryMove(e,dx/d*sp*dt,dy/d*sp*dt);faceTo(e,g)}
  else{if(e.repath<=0||!e.path.length){e.repath=rf(.5,.9);e.path=findPath(e.x,e.y,g.x,g.y,700,e.r*.8)}followPath(e,dt,sp)}
  e.mv=.15}
function explore(){const L=P.S.lightR+1,px=P.x,py=P.y;for(let y=Math.floor(py-12);y<=py+12;y++)for(let x=Math.floor(px-12);x<=px+12;x++){if(x<0||y<0||x>=G.w||y>=G.h)continue;const i=y*G.w+x,d=Math.hypot(x+.5-px,y+.5-py);if(d<L||(G.lt[i]>.25&&d<12))G.ex[i]=1}}
