'use strict';
/* ============ Wildheart class module: Mage (classic elementalist) ============
   Specialties: fire (Pyromancer) · ice (Cryomancer) · arcane (Archmage)
   Signature: an evolving Familiar (Spark > Wisp > Elemental > Drake > Phoenix)
   Most spell missiles here are SPELLS entities ('mage_bolt') so homing, piercing,
   chill/burn and explosions are fully controlled by this file. */

/* ---------- small helpers ---------- */
let mage_T=0,mage_famCd=0,mage_famHad=false,mage_rebirthCd=0,mage_novaCd=0;
const mage_rf=(a,b)=>a+Math.random()*(b-a);
const mage_cl=(v,a,b)=>v<a?a:v>b?b:v;
const mage_d=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const mage_pick=a=>a[Math.floor(Math.random()*a.length)];
const MAGE_PX=45; // tile radius -> screen units for ringAt/glowAt
const MAGE_EL={
 fire:{dk:'fire',c:'255,140,40',c1:'#ffe0a0',c2:'#ff5010',proj:'fire'},
 cold:{dk:'cold',c:'150,210,255',c1:'#f4fbff',c2:'#4a9aff',proj:'frost'},
 arcane:{dk:'arcane',c:'200,120,255',c1:'#f6e6ff',c2:'#9040ff',proj:'arcane'},
};
const MAGE_TIERS=['spark','wisp','elemental','drake','phoenix'];
const MAGE_BLINK=5;
function mage_elem(){return P&&P.spec==='fire'?'fire':P&&P.spec==='ice'?'cold':'arcane'}
function mage_leg(k){return !!(P&&P.S&&P.S.leg&&P.S.leg[k])}
function mage_ok(m){return !!m&&!m.dead&&!(m.kind==='B'&&typeof BOSS!=='undefined'&&!BOSS)}
function mage_mons(x,y,r){const o=[];if(!G||!G.mons)return o;for(const m of G.mons)if(mage_ok(m)&&Math.hypot(m.x-x,m.y-y)<r+(m.r||.3))o.push(m);return o}
function mage_near(x,y,r,skip){let b=null,bd=r;if(!G||!G.mons)return null;for(const m of G.mons){if(!mage_ok(m)||m.dormant||(skip&&skip.has(m)))continue;const d=Math.hypot(m.x-x,m.y-y);if(d<bd){bd=d;b=m}}return b}
function mage_ang(aim){return aim?Math.atan2(aim.y-P.y,aim.x-P.x)||0:Math.atan2((P.dir&&P.dir.y)||0,(P.dir&&P.dir.x)||1)}
function mage_ground(aim,max){let dx=(aim?aim.x:P.x)-P.x,dy=(aim?aim.y:P.y)-P.y,d=Math.hypot(dx,dy);
  if(d>max){dx=dx/d*max;dy=dy/d*max;d=max}
  for(let k=0;k<=12;k++){const f=1-k/12,x=P.x+dx*f,y=P.y+dy*f;if(walk(x,y))return{x,y}}return{x:P.x,y:P.y}}
function mage_pose(aim){if(aim)faceTo(P,aim);P.swing=.2;if(P.path)P.path=[];P.tgt=null;P.root=Math.max(P.root||0,.15)}
function mage_later(t,fn){G.spells.push({k:'mage_delay',t,fn})}
function mage_absorb(l){return Math.min(60,30+1.5*l)}
function mage_shieldRatio(l){return Math.max(.6,1.5-.04*l)}

/* status tracking (own timestamps so hooks work regardless of engine internals) */
function mage_chilled(m){return (m.mage_chT||0)>mage_T||!!(m.st&&((m.st.chill||0)>0||(m.st.freeze||0)>0))}
function mage_frozen(m){return (m.mage_frT||0)>mage_T||!!(m.st&&(m.st.freeze||0)>0)}
function mage_burning(m){return (m.mage_bnT||0)>mage_T||!!(m.st&&m.st.burn)}
function mage_chill(m,sec){if(!mage_ok(m))return;if(P.spec==='ice')sec*=1.3;applySt(m,'chill',0,sec);m.mage_chT=Math.max(m.mage_chT||0,mage_T+sec)}
function mage_freeze(m,sec){if(!mage_ok(m))return;if(m.kind==='u')sec*=.6;applySt(m,'freeze',0,sec);if(m.kind!=='B')m.mage_frT=Math.max(m.mage_frT||0,mage_T+sec);mage_chill(m,sec+1.5)}
function mage_burn(m,dps,sec){if(!mage_ok(m)||!(dps>0))return;applySt(m,'burn',dps,sec);m.mage_bnT=Math.max(m.mage_bnT||0,mage_T+sec)}
// all mage damage funnels through here: specialty passives, spell crits, burn-on-hit
function mage_hit(m,d,kind,o){if(!mage_ok(m)||!(d>0))return 0;o=o||{};let x=d;
  if(P.spec==='fire'&&kind==='fire')x*=1.2;
  if(P.spec==='ice'&&mage_chilled(m))x*=1.2;
  if(kind==='cold'&&mage_leg('mage_rime')&&mage_frozen(m))x*=1.5;
  const crit=!o.nocrit&&Math.random()*100<((P.S&&P.S.critC)||5);if(crit){x*=1.75;hitStop=Math.max(hitStop,.03)}
  dmgMon(m,x,kind,crit);
  if(kind==='fire'&&P.spec==='fire'&&!m.dead)mage_burn(m,x*.15,3);
  return x}
function mage_status(m,el,d){if(!mage_ok(m))return;if(el==='fire')mage_burn(m,d*.2,3);else if(el==='cold')mage_chill(m,1.6)}

/* ---------- mage bolts (SPELLS-driven projectiles) ---------- */
function mage_bolt(o){const b=Object.assign({k:'mage_bolt',r:.22,home:0,hr:5,sz:1,pierce:0,tr:0,chill:0,burn:0,split:0},o);
  b.vx=Math.cos(o.a)*o.sp;b.vy=Math.sin(o.a)*o.sp;b.hit=o.hit||new Set();G.spells.push(b);return b}
function mage_boltEnd(s,m){if(s.done)return;s.done=1;const c=MAGE_EL[s.el].c;
  if(s.boom){mage_explode(s.x,s.y,s.boomR,s.boomD,s.el,m)}
  else{burst(s.x,s.y,s.el==='cold'?5:4,`rgba(${c},.9)`,1.4,30,.9*s.sz,true,.35);if(!m)breakBarrels(s.x,s.y,.4)}}
function mage_boltHit(s,m){s.hit.add(m);const d=mage_rf(s.dmg[0],s.dmg[1]);mage_hit(m,d,MAGE_EL[s.el].dk);
  if(s.chill)mage_chill(m,s.chill);if(s.burn)mage_burn(m,d*s.burn,3);
  if(s.split&&m.dead){for(let k=0;k<2;k++)mage_bolt({x:m.x,y:m.y,a:Math.random()*6.283,sp:7,life:1.2,el:s.el,dmg:s.dmg,home:9,hr:6,sz:.65,hit:new Set(s.hit)})}
  if(s.pierce>0){s.pierce--;burst(m.x,m.y,4,`rgba(${MAGE_EL[s.el].c},.9)`,1.6,30,.8,true,.3);return}
  mage_boltEnd(s,m)}
function mage_explode(x,y,r,dmg,el,skip){const E2=MAGE_EL[el];
  for(const m of mage_mons(x,y,r))if(m!==skip){const d=mage_rf(dmg[0],dmg[1]);mage_hit(m,d,E2.dk,{nocrit:1});mage_status(m,el,d)}
  breakBarrels(x,y,r);flash(x,y,r+1.4,E2.c,.3);ring(x,y,r,E2.c,.4);burst(x,y,18,`rgba(${E2.c},.9)`,3,60,1.1,true,.6);
  if(el==='fire'){burst(x,y,8,'#3a2a20',2,40,1,false,.6);SFX('boom',.04)}else SFX(el==='cold'?'spike':'sock',.05);
  shake=Math.max(shake,.1);
  if(el==='fire'&&mage_leg('mage_sunheart'))G.haz.push({x,y,r:Math.min(1.4,r*.8),t:3,max:3,dps:dmg[0]*.5,own:'p',kind:'fire'})}
function mage_glowTrail(s,col,sz){const[sx,sy]=toS(s.x,s.y),svx=(s.vx-s.vy),svy=(s.vx+s.vy)*.5,n=Math.hypot(svx,svy)||1;
  for(let k=3;k>=1;k--)glowAt(sx-svx/n*k*6*sz,sy-14-svy/n*k*6*sz,(9-k*1.5)*sz,`rgba(${col},${.35-k*.07})`);
  return[sx,sy-14,svx/n,svy/n]}

/* ---------- SPELLS ---------- */
SPELLS.mage_delay={upd(s,dt){s.t-=dt;if(s.t<=0){s.done=1;if(P&&!P.dead&&s.fn)s.fn()}},draw(){}};

SPELLS.mage_bolt={
 upd(s,dt){s.life-=dt;if(s.life<=0){mage_boltEnd(s,null);return}
  if(s.home>0){const t=mage_near(s.x,s.y,s.hr,s.hit);if(t){const cur=Math.atan2(s.vy,s.vx),want=Math.atan2(t.y-s.y,t.x-s.x);let da=want-cur;while(da>Math.PI)da-=6.2832;while(da<-Math.PI)da+=6.2832;
    const na=cur+mage_cl(da,-s.home*dt,s.home*dt),sp=Math.hypot(s.vx,s.vy);s.vx=Math.cos(na)*sp;s.vy=Math.sin(na)*sp}}
  const steps=Math.max(1,Math.ceil(Math.hypot(s.vx,s.vy)*dt/.25));
  for(let i=0;i<steps;i++){s.x+=s.vx*dt/steps;s.y+=s.vy*dt/steps;
    if(!walk(s.x,s.y)){s.x-=s.vx*dt/steps*1.5;s.y-=s.vy*dt/steps*1.5;mage_boltEnd(s,null);return}
    for(const m of G.mons){if(!mage_ok(m)||s.hit.has(m))continue;if(Math.hypot(m.x-s.x,m.y-s.y)<(m.r||.3)+s.r){mage_boltHit(s,m);if(s.done)return}}}
  s.tr-=dt;if(s.tr<=0){s.tr=.05;burst(s.x,s.y,1,`rgba(${MAGE_EL[s.el].c},.8)`,.4,12,.8*s.sz,true,.3)}},
 draw(s,time){const c=MAGE_EL[s.el].c,[sx,sy,nx,ny]=mage_glowTrail(s,c,s.sz);
  if(s.el==='cold'){glowAt(sx,sy,10*s.sz,`rgba(${c},.55)`);C.save();C.globalAlpha=.95;C.strokeStyle='rgba(235,250,255,.95)';C.lineWidth=2.6*s.sz;C.lineCap='round';C.beginPath();C.moveTo(sx-nx*9*s.sz,sy-ny*9*s.sz);C.lineTo(sx+nx*5*s.sz,sy+ny*5*s.sz);C.stroke();C.restore();glowAt(sx+nx*4*s.sz,sy+ny*4*s.sz,4*s.sz,'rgba(255,255,255,.9)')}
  else if(s.el==='fire'){glowAt(sx,sy,16*s.sz,`rgba(${c},.55)`);glowAt(sx,sy,8*s.sz,'rgba(255,210,120,.9)');glowAt(sx,sy,3.5*s.sz,'rgba(255,255,230,1)')}
  else{glowAt(sx,sy,13*s.sz,`rgba(${c},.5)`);glowAt(sx,sy,5*s.sz,'rgba(255,235,255,1)');const a=time*14;glowAt(sx+Math.cos(a)*6*s.sz,sy+Math.sin(a)*3*s.sz,3*s.sz,'rgba(230,180,255,.9)')}}};

SPELLS.mage_cone={upd(s,dt){s.t-=dt;if(s.t<=0)s.done=1},
 draw(s,time){const al=mage_cl(s.t/s.max,0,1);for(let k=1;k<=7;k++){const d=s.R*k/7,j=Math.sin(time*30+k*2)*.12,[px,py]=toS(s.x+Math.cos(s.a+j)*d,s.y+Math.sin(s.a+j)*d);
  glowAt(px,py-12,6+k*5,`rgba(255,${190-k*18},${70-k*6},${.42*al})`);if(k%2)glowAt(px,py-12,3+k,`rgba(255,240,190,${.5*al})`)}}};

SPELLS.mage_wall={upd(s,dt){s.t-=dt;s.tick-=dt;if(s.tick<=0){s.tick=.5;for(const p of s.pts)for(const m of mage_mons(p.x,p.y,.65))mage_burn(m,s.dps*.25,2)}if(s.t<=0)s.done=1},
 draw(s,time){const al=mage_cl(s.t/.6,0,1)*mage_cl((s.max-s.t)/.25,0,1);for(let i=0;i<s.pts.length;i++){const p=s.pts[i],[sx,sy]=toS(p.x,p.y),f=Math.sin(time*13+i*1.7),h=26+f*6;
  glowAt(sx,sy-10,24,`rgba(255,110,30,${.35*al})`);glowAt(sx+f*2,sy-h*.5,12,`rgba(255,170,60,${.55*al})`);glowAt(sx-f*2,sy-h,7,`rgba(255,230,150,${.6*al})`)}}};

SPELLS.mage_meteor={upd(s,dt){s.t-=dt;if(s.t>0)return;s.done=1;const E2=MAGE_EL.fire;
  for(const m of mage_mons(s.x,s.y,s.r)){const d=mage_rf(s.dmg[0],s.dmg[1]);mage_hit(m,d,'fire');mage_burn(m,d*.12,4);knock(m,s,s.big?.8:.3)}
  breakBarrels(s.x,s.y,s.r);G.haz.push({x:s.x,y:s.y,r:s.r*.75,t:s.big?5:3,max:s.big?5:3,dps:s.dmg[0]*(s.big?.25:.15),own:'p',kind:'fire'});
  flash(s.x,s.y,s.r+3,E2.c,s.big?.8:.35);ring(s.x,s.y,s.r,E2.c,.5);ring(s.x,s.y,s.r*1.6,'255,220,150',.6);burst(s.x,s.y,s.big?60:22,'rgba(255,140,40,.95)',s.big?6:3.5,s.big?140:80,s.big?1.6:1.2,true,s.big?1.1:.7);burst(s.x,s.y,s.big?24:8,'#3a2a20',3,60,1.2,false,.8);
  shake=Math.max(shake,s.big?.7:.25);if(s.big)hitStop=Math.max(hitStop,.12);SFX('meteor',.05);if(s.big)SFX('explode')},
 draw(s,time){const p=mage_cl(s.t/s.max,0,1),[sx,sy]=toS(s.x,s.y),R=s.r*MAGE_PX;
  ringAt(sx,sy,R,`rgba(255,120,40,${.35+.5*(1-p)})`,2);ringAt(sx,sy,R*(1-p),'rgba(255,200,120,.6)',2);glowAt(sx,sy,R*(1-p)*.8,'rgba(255,90,20,.25)');
  const mx=sx-260*p,my=sy-520*p,z=s.big?1.6:1;for(let k=4;k>=1;k--)glowAt(mx-26*k*p-k*8,my-52*k*p-k*16,(14-k*2)*z,`rgba(255,${150-k*20},40,${.45-k*.08})`);
  glowAt(mx,my,22*z,'rgba(255,120,30,.7)');glowAt(mx,my,9*z,'rgba(255,240,200,1)')}};

SPELLS.mage_glacial={upd(s,dt){s.t-=dt;s.sp-=dt;const nx=s.x+s.vx*dt,ny=s.y+s.vy*dt;
  if(!walk(nx,ny))s.t=0;else{s.x=nx;s.y=ny}
  if(s.sp<=0&&s.t>0){s.sp=.15;for(const o of[0,Math.PI])mage_bolt({x:s.x,y:s.y,a:s.ang+o,sp:7,life:.45,el:'cold',dmg:s.sd,r:.18,sz:.6,chill:1.2});s.ang+=1.1;SFX('spike',.12)}
  for(const m of mage_mons(s.x,s.y,.6))mage_chill(m,1);
  if(Math.random()<.6)burst(s.x,s.y,1,'rgba(220,245,255,.9)',.8,20,1,true,.4);
  if(s.t<=0){s.done=1;mage_explode(s.x,s.y,2.2,s.dmg,'cold');for(const m of mage_mons(s.x,s.y,2.2))mage_freeze(m,.6);
    for(let k=0;k<10;k++)mage_bolt({x:s.x,y:s.y,a:k/10*6.283,sp:8,life:.5,el:'cold',dmg:[s.sd[0]*1.5,s.sd[1]*1.5],r:.2,sz:.75,chill:1.5});
    shake=Math.max(shake,.25);SFX('explode',.1)}},
 draw(s,time){const[sx,sy]=toS(s.x,s.y);glowAt(sx,sy-16,30,'rgba(150,210,255,.45)');glowAt(sx,sy-16,14,'rgba(220,245,255,.85)');glowAt(sx,sy-16,6,'rgba(255,255,255,1)');
  C.save();C.strokeStyle='rgba(230,250,255,.8)';C.lineWidth=1.6;for(let k=0;k<6;k++){const a=time*3+k*1.047;C.beginPath();C.moveTo(sx+Math.cos(a)*8,sy-16+Math.sin(a)*8);C.lineTo(sx+Math.cos(a)*17,sy-16+Math.sin(a)*17);C.stroke()}C.restore()}};

SPELLS.mage_blizzard={upd(s,dt){s.t-=dt;s.acc+=dt;s.tick-=dt;
  while(s.t>0&&s.acc>=.1){s.acc-=.1;const a=Math.random()*6.283,rr=s.r*Math.sqrt(Math.random());s.st.push({x:s.x+Math.cos(a)*rr,y:s.y+Math.sin(a)*rr,t:.4})}
  for(const q of s.st){q.t-=dt;if(q.t<=0&&!q.done){q.done=1;for(const m of mage_mons(q.x,q.y,.8)){mage_hit(m,mage_rf(s.dmg[0],s.dmg[1]),'cold',{nocrit:1});mage_chill(m,2)}burst(q.x,q.y,5,'rgba(220,245,255,.9)',1.6,30,1,true,.35);SFX('spike',.1)}}
  s.st=s.st.filter(q=>!q.done);
  if(s.tick<=0){s.tick=.5;for(const m of mage_mons(s.x,s.y,s.r))mage_chill(m,1)}
  if(s.t<=0&&!s.st.length)s.done=1},
 draw(s,time){const[sx,sy]=toS(s.x,s.y),R=s.r*MAGE_PX,al=mage_cl(s.t/.5,0,1);glowAt(sx,sy-60,R*1.1,`rgba(150,200,255,${.18*al})`);ringAt(sx,sy,R,`rgba(200,235,255,${.45*al})`,2);
  C.save();C.lineCap='round';for(const q of s.st){const[qx,qy]=toS(q.x,q.y),p=q.t/.4,h=150*p;C.strokeStyle='rgba(225,245,255,.9)';C.lineWidth=2.4;C.beginPath();C.moveTo(qx+18*p,qy-h-16);C.lineTo(qx+18*p+5,qy-h-30);C.stroke();glowAt(qx+18*p,qy-h-16,6,'rgba(200,235,255,.8)');if(p<.3)glowAt(qx,qy,12,'rgba(200,235,255,.4)')}C.restore()}};

SPELLS.mage_zero={upd(s,dt){s.t-=dt;if(s.t>0)return;s.done=1;let n=0;
  for(const m of s.list)if(mage_ok(m)){n++;mage_hit(m,mage_rf(s.dmg[0],s.dmg[1])*.6,'cold');burst(m.x,m.y,14,'rgba(230,250,255,.95)',3.2,60,1.1,true,.6);burst(m.x,m.y,6,'#bfe8ff',2.5,40,1,false,.6)}
  if(n){shake=Math.max(shake,.35);hitStop=Math.max(hitStop,.06);SFX('break');SFX('spike')}},
 draw(s,time){const p=1-mage_cl(s.t/s.max,0,1),[sx,sy]=toS(s.x,s.y);if(p<.25)ringAt(sx,sy,p/.25*12*MAGE_PX,`rgba(220,245,255,${.8*(1-p/.25)})`,5);
  for(const m of s.list)if(!m.dead){const[mx,my]=toS(m.x,m.y);glowAt(mx,my-22,26,'rgba(150,210,255,.35)');glowAt(mx+Math.sin(time*5+m.x)*6,my-34,4,'rgba(255,255,255,.9)')}}};

SPELLS.mage_gwell={upd(s,dt){s.t-=dt;s.tick-=dt;
  for(const m of mage_mons(s.x,s.y,s.r)){const d=mage_d(m,s);if(d>.35)knock(m,s,-Math.min(d-.3,2.4*dt))}
  if(s.tick<=0){s.tick=.4;for(const m of mage_mons(s.x,s.y,s.r)){mage_hit(m,mage_rf(s.dmg[0],s.dmg[1]),'arcane',{nocrit:1});applySt(m,'weaken',0,1)}}
  if(Math.random()<.8){const a=Math.random()*6.283;burst(s.x+Math.cos(a)*s.r*.9,s.y+Math.sin(a)*s.r*.9,1,'rgba(190,110,255,.8)',.5,10,1,true,.4)}
  if(s.t<=0){s.done=1;ring(s.x,s.y,s.r,'200,120,255',.4);burst(s.x,s.y,20,'rgba(200,120,255,.9)',3,50,1,true,.5)}},
 draw(s,time){const[sx,sy]=toS(s.x,s.y),R=s.r*MAGE_PX,al=mage_cl(s.t/.4,0,1);glowAt(sx,sy,R*.9,`rgba(110,40,200,${.28*al})`);
  for(let k=0;k<3;k++)ringAt(sx,sy,R*(1-((time*.8+k/3)%1)),`rgba(200,130,255,${.5*al})`,2);
  for(let k=0;k<10;k++){const a=time*(2.4+k*.1)+k*.63,rr=R*(.25+.07*k);glowAt(sx+Math.cos(a)*rr,sy+Math.sin(a)*rr*.5,4,`rgba(230,190,255,${.8*al})`)}
  glowAt(sx,sy-6,16,`rgba(240,200,255,${.7*al})`)}};

SPELLS.mage_tslow={upd(s,dt){s.t-=dt;s.tick-=dt;
  if(s.tick<=0){s.tick=.25;for(const m of mage_mons(s.x,s.y,s.r))mage_chill(m,.6)}
  for(const p of G.proj)if(p.own==='m'&&!p.mage_ts&&Math.hypot(p.x-s.x,p.y-s.y)<s.r){p.mage_ts=1;p.vx*=.3;p.vy*=.3;p.life*=2.5;burst(p.x,p.y,3,'rgba(170,200,255,.8)',.6,10,1,true,.3)}
  if(s.t<=0)s.done=1},
 draw(s,time){const[sx,sy]=toS(s.x,s.y),R=s.r*MAGE_PX,al=mage_cl(s.t/.5,0,1)*mage_cl((s.max-s.t)/.3,0,1);
  glowAt(sx,sy,R,`rgba(90,120,255,${.16*al})`);ringAt(sx,sy,R,`rgba(170,200,255,${.6*al})`,2.5);ringAt(sx,sy,R*.92,`rgba(200,170,255,${.3*al})`,1.2);
  C.save();C.strokeStyle=`rgba(210,225,255,${.55*al})`;C.lineCap='round';C.lineWidth=3;const a1=time*.5,a2=time*.08;C.beginPath();C.moveTo(sx,sy);C.lineTo(sx+Math.cos(a1)*R*.7,sy+Math.sin(a1)*R*.35);C.stroke();C.lineWidth=4;C.beginPath();C.moveTo(sx,sy);C.lineTo(sx+Math.cos(a2)*R*.45,sy+Math.sin(a2)*R*.22);C.stroke();C.restore();
  for(let k=0;k<12;k++){const a=k/12*6.283;glowAt(sx+Math.cos(a)*R*.86,sy+Math.sin(a)*R*.43,k%3?3:6,`rgba(210,225,255,${.7*al})`)}}};

SPELLS.mage_orb={upd(s,dt){s.t-=dt;s.tick-=dt;const nx=s.x+s.vx*dt,ny=s.y+s.vy*dt;if(!walk(nx,ny))s.t=0;else{s.x=nx;s.y=ny}
  if(s.tick<=0){s.tick=.22;for(const m of mage_mons(s.x,s.y,s.r))mage_hit(m,mage_rf(s.dmg[0],s.dmg[1]),'arcane',{nocrit:1});breakBarrels(s.x,s.y,s.r)}
  if(Math.random()<.7)burst(s.x,s.y,1,'rgba(210,150,255,.9)',.8,20,1.2,true,.4);
  if(s.t<=0){s.done=1;mage_explode(s.x,s.y,2,s.bd,'arcane');shake=Math.max(shake,.2);SFX('explode',.08)}},
 draw(s,time){const[sx,sy]=toS(s.x,s.y),y=sy-18;glowAt(sx,y,34,'rgba(160,80,255,.45)');glowAt(sx,y,16,'rgba(220,170,255,.85)');glowAt(sx,y,7,'rgba(255,245,255,1)');
  for(let k=0;k<4;k++){const a=time*6+k*1.571;glowAt(sx+Math.cos(a)*18,y+Math.sin(a)*8,4,'rgba(240,200,255,.9)')}}};

SPELLS.mage_sing={upd(s,dt){s.t-=dt;s.tick-=dt;const pr=1-s.t/s.max,pull=2.5+3.5*pr;
  for(const m of mage_mons(s.x,s.y,s.R)){const d=mage_d(m,s);if(d>.4)knock(m,s,-Math.min(d-.35,pull*dt))}
  for(const p of G.proj)if(p.own==='m'){const dx=s.x-p.x,dy=s.y-p.y,d=Math.hypot(dx,dy);if(d<s.R){if(d<.6){p.life=0;continue}p.vx+=dx/d*18*dt;p.vy+=dy/d*18*dt}}
  if(s.tick<=0){s.tick=.3;for(const m of mage_mons(s.x,s.y,2.5))mage_hit(m,mage_rf(s.dmg[0],s.dmg[1]),'arcane',{nocrit:1})}
  for(let k=0;k<2;k++){const a=Math.random()*6.283,rr=mage_rf(2,s.R);burst(s.x+Math.cos(a)*rr,s.y+Math.sin(a)*rr,1,'rgba(200,130,255,.85)',.4,6,1.1,true,.5)}
  shake=Math.max(shake,.05+.1*pr);
  if(s.t<=0){s.done=1;const E2=MAGE_EL.arcane;
    for(const m of mage_mons(s.x,s.y,4.5)){mage_hit(m,mage_rf(s.bd[0],s.bd[1]),'arcane');knock(m,s,1.4);applySt(m,'weaken',0,4)}
    breakBarrels(s.x,s.y,4.5);shake=Math.max(shake,.9);hitStop=Math.max(hitStop,.18);
    flash(s.x,s.y,12,'230,190,255',1.2);flash(s.x,s.y,6,'255,255,255',.4);ring(s.x,s.y,4.5,E2.c,.7);ring(s.x,s.y,3,'255,230,255',.5);ring(s.x,s.y,7,'150,80,255',1);
    burst(s.x,s.y,90,'rgba(210,140,255,.95)',7,150,1.6,true,1.3);burst(s.x,s.y,40,'rgba(255,255,255,.95)',4,100,1.2,true,.8);
    SFX('explode');SFX('quake');SFX('portal')}},
 draw(s,time){const[sx,sy]=toS(s.x,s.y),pr=1-mage_cl(s.t/s.max,0,1),y=sy-24,R=s.R*MAGE_PX;
  glowAt(sx,sy,R*(1-pr*.5),`rgba(90,30,180,${.25+.15*pr})`);
  for(let k=0;k<4;k++)ringAt(sx,sy,R*(1-((time*1.4+k/4)%1)),`rgba(190,120,255,${.35+.2*pr})`,1.6);
  C.save();C.translate(sx,y);C.rotate(time*2.5);C.scale(1,.42);for(let k=0;k<3;k++){C.strokeStyle=`rgba(${k?'230,180,255':'255,240,255'},${.75-k*.2})`;C.lineWidth=5-k;C.beginPath();C.arc(0,0,26+k*9+pr*10,0,6.283);C.stroke()}C.restore();
  glowAt(sx,y,40+pr*20,'rgba(170,80,255,.5)');glowAt(sx,y,18+pr*6,'rgba(255,200,255,.9)');
  // the event horizon: a dark core drawn over the glow
  C.save();C.globalCompositeOperation='source-over';C.fillStyle='rgba(6,0,14,.95)';C.beginPath();C.arc(sx,y,9+pr*8,0,6.283);C.fill();C.restore()}};

/* ---------- casting internals ---------- */
function mage_fireball(l,aim){mage_pose(aim);const a0=mage_ang(aim),n=mage_leg('mage_sunheart')?3:1,dm=spellD(6,10,5,7,l),r=1.3+.03*l;
  for(let i=0;i<n;i++){const a=a0+(i-(n-1)/2)*.22;mage_bolt({x:P.x+Math.cos(a)*.4,y:P.y+Math.sin(a)*.4,a,sp:9,life:1.1,el:'fire',dmg:dm,r:.26,sz:1.4,burn:.15,boom:1,boomR:r,boomD:[dm[0]*.7,dm[1]*.7]})}
  flash(P.x,P.y,2.5,'255,160,60',.2);SFX('fire',.08);return .5}
function mage_nova(l,free){const r=3+.08*l,dm=spellD(6,10,3,5,l),fz=(.8+.04*l)*(mage_leg('mage_winter')?1.5:1);
  for(const m of mage_mons(P.x,P.y,r)){mage_freeze(m,fz);mage_hit(m,mage_rf(dm[0],dm[1]),'cold');mage_chill(m,4)}
  breakBarrels(P.x,P.y,r);ring(P.x,P.y,r,'200,240,255',.5);ring(P.x,P.y,r*.65,'255,255,255',.35);flash(P.x,P.y,r+1,'170,220,255',.35);
  for(let k=0;k<16;k++){const a=k/16*6.283;burst(P.x+Math.cos(a)*r*.8,P.y+Math.sin(a)*r*.8,2,'rgba(220,245,255,.95)',1.6,40,1.2,true,.5)}
  shake=Math.max(shake,free?.1:.18);SFX('spike');SFX('wind',.2)}
function mage_missiles(l,aim){mage_pose(aim);const inf=mage_leg('mage_infinite'),n=(3+Math.min(2,Math.floor(l/6)))*(inf?2:1),a0=mage_ang(aim),dm=spellD(3,5,2.4,3.4,l);
  for(let i=0;i<n;i++){const a=a0+(i-(n-1)/2)*(1.5/Math.max(1,n-1));mage_bolt({x:P.x+Math.cos(a)*.4,y:P.y+Math.sin(a)*.4,a,sp:7.5,life:1.7,el:'arcane',dmg:dm,home:7,hr:7,sz:.8,split:inf?1:0})}
  flash(P.x,P.y,2,'200,120,255',.2);SFX('sock',.06)}
function mage_gwell(l,aim){mage_pose(aim);const c=mage_ground(aim,8),r=3+.05*l,t=3+.1*l;G.spells.push({k:'mage_gwell',x:c.x,y:c.y,r,t,max:t,tick:0,dmg:spellD(3,5,1.8,2.6,l)});
  ring(c.x,c.y,r,'200,120,255',.5);flash(c.x,c.y,2.5,'190,110,255',.3);SFX('portal',.2)}
function mage_orb(l,aim){mage_pose(aim);const a=mage_ang(aim);G.spells.push({k:'mage_orb',x:P.x+Math.cos(a)*.6,y:P.y+Math.sin(a)*.6,vx:Math.cos(a)*3.4,vy:Math.sin(a)*3.4,t:2.6,max:2.6,tick:0,r:.85,dmg:spellD(4,7,2.2,3.2,l),bd:spellD(12,18,7,10,l)});
  flash(P.x,P.y,2,'200,120,255',.25);SFX('portal',.15)}
function mage_echo(fn){if(mage_leg('mage_echo')&&Math.random()<.3)mage_later(.35,()=>{fn();ring(P.x,P.y,1.4,'230,190,255',.4)})}
function mage_serpentBoom(p){if(p.mage_boom||!mage_leg('mage_pyre'))return;p.mage_boom=1;const l=Math.max(1,sl('fireSerpents'));mage_explode(p.x,p.y,1.8,spellD(10,16,6,9,l),'fire');shake=Math.max(shake,.2)}
function mage_place(base,i,n,ang){const off=(i-(n-1)/2)*1.2,x=base.x+Math.cos(ang+1.571)*off,y=base.y+Math.sin(ang+1.571)*off;return free(x,y,.25)?{x,y}:free(base.x,base.y,.25)?{x:base.x,y:base.y}:{x:P.x,y:P.y}}

/* ---------- CAST ---------- */
Object.assign(CAST,{
 arcaneBolt(l,aim){mage_pose(aim);const a=mage_ang(aim);mage_bolt({x:P.x+Math.cos(a)*.4,y:P.y+Math.sin(a)*.4,a,sp:11,life:.9,el:'arcane',dmg:spellD(3,6,3,4,l),home:4,hr:4.5,sz:.9});
   flash(P.x,P.y,1.6,'200,120,255',.15);SFX('sock',.06);return .4},
 frostBolt(l,aim){mage_pose(aim);const a=mage_ang(aim);mage_bolt({x:P.x+Math.cos(a)*.4,y:P.y+Math.sin(a)*.4,a,sp:9.5,life:1,el:'cold',dmg:spellD(3,5,2.6,3.6,l),sz:1.1,chill:2+.05*l,pierce:mage_leg('mage_rime')?2:0});
   flash(P.x,P.y,1.6,'150,210,255',.15);SFX('spike',.06);return .45},
 manaShield(l){P.buffs.manaShield={t:45+3*l,l};calc();ring(P.x,P.y,1.4,'120,170,255',.5);flash(P.x,P.y,2.5,'110,150,255',.35);burst(P.x,P.y,22,'rgba(130,170,255,.9)',2.4,50,1,true,.6);SFX('shrine',.3);P.swing=.2;return .35},
 fireball(l,aim){return mage_fireball(l,aim)},
 flameWall(l,aim){mage_pose(aim);const c=mage_ground(aim,7),a=mage_ang(aim)+1.571,dur=4+.15*l,dm=spellD(10,16,5,7.5,l),dps=(dm[0]+dm[1])/2,pts=[];
   for(let i=-3;i<=3;i++){const x=c.x+Math.cos(a)*i*.8,y=c.y+Math.sin(a)*i*.8;if(!walk(x,y))continue;pts.push({x,y});G.haz.push({x,y,r:.55,t:dur,max:dur,dps,own:'p',kind:'fire'});burst(x,y,6,'rgba(255,140,40,.95)',1.6,80,1.2,true,.6)}
   if(!pts.length)return 0;for(const m of mage_mons(c.x,c.y,3.2))if(pts.some(p=>mage_d(p,m)<.8+(m.r||.3))){mage_hit(m,dps*.5,'fire');mage_burn(m,dps*.25,2)}
   G.spells.push({k:'mage_wall',pts,t:dur,max:dur,tick:.5,dps});flash(c.x,c.y,3,'255,140,40',.35);SFX('fire');SFX('boom',.1);shake=Math.max(shake,.08);return .5},
 fireSerpents(l,aim){mage_pose(aim);const base=mage_ground(aim,6),ang=mage_ang(aim),n=l>=10?3:2,mx=n+(mage_leg('mage_pyre')?2:0),hp=Math.round((60+18*l)*(1+P.lvl*.06)),dm=spellD(4,7,3,4,l);
   for(let i=0;i<n;i++){const pos=mage_place(base,i,n,ang),p=mkPet('mage_serpent',pos.x,pos.y,hp,dm,0,.3);
     p.ai='turret';p.spr='mage_serpent';p.proj='fire';p.dk='fire';p.range=7;p.cdm=mage_leg('mage_pyre')?.35:.7;p.dur=12+.3*l;p.col='255,140,40';p.onDie=w=>mage_serpentBoom(w);
     P.pets.push(p);burst(pos.x,pos.y,18,'rgba(255,140,40,.95)',2,70,1.2,true,.7);flash(pos.x,pos.y,2,'255,140,40',.3)}
   let ss=P.pets.filter(p=>p.kind==='mage_serpent');while(ss.length>mx){const o=ss.shift();P.pets.splice(P.pets.indexOf(o),1);burst(o.x,o.y,8,'rgba(255,140,40,.9)',1.5,40,1,true)}
   SFX('fire');return .5},
 inferno(l,aim){mage_pose(aim);const a=mage_ang(aim),R=3.4+.04*l,dm=spellD(3,5,2.2,3.2,l);
   for(const m of mage_mons(P.x,P.y,R)){const dx=m.x-P.x,dy=m.y-P.y,d=Math.hypot(dx,dy);let da=Math.atan2(dy,dx)-a;while(da>Math.PI)da-=6.2832;while(da<-Math.PI)da+=6.2832;
     if((Math.abs(da)<.55||d<.9)&&clearLine(P,m,.05)){mage_hit(m,mage_rf(dm[0],dm[1]),'fire');mage_burn(m,dm[0]*.35,2.5)}}
   for(let k=0;k<4;k++){const rr=mage_rf(.6,R),aa=a+mage_rf(-.45,.45);burst(P.x+Math.cos(aa)*rr,P.y+Math.sin(aa)*rr,1,mage_pick(['rgba(255,130,30,.9)','rgba(255,200,80,.9)','rgba(255,80,20,.85)']),1.2,40,1.7,true,.35)}
   G.spells.push({k:'mage_cone',x:P.x,y:P.y,a,R,t:.2,max:.2});breakBarrels(P.x+Math.cos(a)*R*.6,P.y+Math.sin(a)*R*.6,1);flash(P.x+Math.cos(a)*1.4,P.y+Math.sin(a)*1.4,2.5,'255,140,40',.12);SFX('fire',.22);return .15},
 meteorStrike(l,aim){mage_pose(aim);const c=mage_ground(aim,9),dm=spellD(60,90,30,40,l),sd=spellD(20,30,10,14,l),n=4+Math.floor(l/5);
   G.spells.push({k:'mage_meteor',x:c.x,y:c.y,t:1,max:1,r:2.4,dmg:dm,big:1});
   for(let i=0;i<n;i++){const a=Math.random()*6.283,rr=mage_rf(1.6,4),x=c.x+Math.cos(a)*rr,y=c.y+Math.sin(a)*rr,t=1.25+i*.16;G.spells.push({k:'mage_meteor',x,y,t,max:t,r:1.2,dmg:sd})}
   flash(P.x,P.y,3,'255,160,60',.3);burst(P.x,P.y,24,'rgba(255,150,50,.9)',2,90,1.2,true,.8);SFX('meteor');shake=Math.max(shake,.2);return .6},
 iceShards(l,aim){mage_pose(aim);const a0=mage_ang(aim),n=3+Math.min(2,Math.floor(l/7)),dm=spellD(3,6,2.6,3.6,l),rime=mage_leg('mage_rime');
   for(let i=0;i<n;i++){const a=a0+(i-(n-1)/2)*.16;mage_bolt({x:P.x+Math.cos(a)*.4,y:P.y+Math.sin(a)*.4,a,sp:10.5,life:.55,el:'cold',dmg:dm,r:.2,sz:.85,chill:1.5,pierce:rime?2:0})}
   flash(P.x,P.y,1.8,'150,210,255',.15);SFX('spike',.06);return .45},
 frostNova(l){mage_nova(l,false);P.swing=.2;return .4},
 glacialSphere(l,aim){mage_pose(aim);const a=mage_ang(aim);G.spells.push({k:'mage_glacial',x:P.x+Math.cos(a)*.6,y:P.y+Math.sin(a)*.6,vx:Math.cos(a)*2.6,vy:Math.sin(a)*2.6,t:2.4,max:2.4,sp:.1,ang:a,dmg:spellD(10,16,6,9,l),sd:spellD(2,4,1.6,2.4,l)});
   flash(P.x,P.y,2,'150,210,255',.25);SFX('wind',.2);return .5},
 iceArmor(l){P.buffs.iceArmor={t:60+4*l,l};calc();ring(P.x,P.y,1.4,'200,240,255',.5);burst(P.x,P.y,24,'rgba(220,245,255,.9)',2.4,60,1,true,.7);flash(P.x,P.y,2.5,'170,220,255',.35);SFX('spike');SFX('shrine',.3);P.swing=.2;return .35},
 blizzard(l,aim){mage_pose(aim);const c=mage_ground(aim,9),r=(2.6+.04*l)*(mage_leg('mage_winter')?1.5:1);
   G.spells.push({k:'mage_blizzard',x:c.x,y:c.y,r,t:4,max:4,acc:0,tick:0,dmg:spellD(5,8,3,4.5,l),st:[]});ring(c.x,c.y,r,'200,235,255',.5);SFX('wind');return .5},
 absoluteZero(l){const dm=spellD(40,60,20,28,l),list=[];
   for(const m of mage_mons(P.x,P.y,12)){mage_freeze(m,3);mage_hit(m,mage_rf(dm[0],dm[1]),'cold');if(!m.dead)list.push(m)}
   G.spells.push({k:'mage_zero',x:P.x,y:P.y,t:3,max:3,list,dmg:dm});
   shake=Math.max(shake,.6);hitStop=Math.max(hitStop,.15);flash(P.x,P.y,14,'190,230,255',1.2);flash(P.x,P.y,5,'255,255,255',.4);
   ring(P.x,P.y,4,'255,255,255',.4);ring(P.x,P.y,8,'200,240,255',.7);ring(P.x,P.y,12,'150,210,255',1);
   burst(P.x,P.y,80,'rgba(220,245,255,.95)',6,120,1.6,true,1.4);burst(P.x,P.y,30,'#d8f0ff',4,80,1.2,false,1);
   SFX('explode');SFX('spike');SFX('wind');P.swing=.2;return .7},
 arcaneMissiles(l,aim){mage_missiles(l,aim);mage_echo(()=>mage_missiles(l,aim));return .5},
 gravityWell(l,aim){mage_gwell(l,aim);mage_echo(()=>mage_gwell(l,aim));return .5},
 timeSlow(l){const r=3.6+.05*l,t=5+.2*l;G.spells.push({k:'mage_tslow',x:P.x,y:P.y,r,t,max:t,tick:0});ring(P.x,P.y,r,'170,200,255',.6);flash(P.x,P.y,r,'140,170,255',.4);SFX('portal');P.swing=.2;return .4},
 arcaneOrb(l,aim){mage_orb(l,aim);mage_echo(()=>mage_orb(l,aim));return .55},
 mirrorImages(l,aim){mage_pose(aim);const n=l>=10?3:2,hp=Math.round((40+20*l)*(1+P.lvl*.08)),dm=spellD(2,4,1.4,2,l);
   P.pets=P.pets.filter(p=>p.kind!=='mage_mirror');
   for(let i=0;i<n;i++){const a=i/n*6.283+Math.random(),x=P.x+Math.cos(a)*1.2,y=P.y+Math.sin(a)*1.2,pos=free(x,y,.25)?{x,y}:{x:P.x,y:P.y},p=mkPet('mage_mirror',pos.x,pos.y,hp,dm,3.4,.3);
     p.ai='ranged';p.spr='mage_mirror';p.proj='arcane';p.dk='arcane';p.range=6;p.cdm=1.1;p.dur=15+.5*l;p.col='190,120,255';P.pets.push(p);burst(pos.x,pos.y,14,'rgba(200,140,255,.9)',2,60,1,true,.6)}
   flash(P.x,P.y,3,'200,140,255',.4);ring(P.x,P.y,1.5,'220,180,255',.4);SFX('portal',.2);return .45},
 singularity(l,aim){mage_pose(aim);const c=mage_ground(aim,8);G.spells.push({k:'mage_sing',x:c.x,y:c.y,t:2.6,max:2.6,tick:.3,R:7,dmg:spellD(6,9,3,4,l),bd:spellD(70,100,30,45,l)});
   flash(c.x,c.y,4,'170,90,255',.6);ring(c.x,c.y,7,'190,120,255',.8);SFX('portal');SFX('bossroar',.5);shake=Math.max(shake,.2);return .6},
});

/* ---------- skills ---------- */
const mage_rng=d=>`${d[0]}-${d[1]}`;
Object.assign(SK,{
 arcaneBolt:{n:'Arcane Bolt',cls:'mage',tree:'starter',lv:1,ic:'mage_arcanebolt',cost:l=>Math.round(2+l*.3),mana:l=>Math.round(2+l*.3),repeat:true,
  desc:'Loose a quick bolt of arcane force that curves toward nearby enemies.',info:l=>`${mage_rng(spellD(3,6,3,4,l))} arcane damage · seeks targets`},
 frostBolt:{n:'Frost Bolt',cls:'mage',tree:'starter',lv:1,ic:'mage_frostbolt',cost:l=>Math.round(3+l*.35),mana:l=>Math.round(3+l*.35),repeat:true,
  desc:'Hurl a shard of ice that chills its target, slowing movement and attacks.',info:l=>`${mage_rng(spellD(3,5,2.6,3.6,l))} cold damage · chills ${(2+.05*l).toFixed(1)}s`},
 manaShield:{n:'Mana Shield',cls:'mage',tree:'starter',lv:3,ic:'mage_manashield',cost:()=>15,mana:()=>15,cd:()=>1,
  desc:'Wrap yourself in a ward that absorbs part of every blow by draining mana instead of life. Breaks when your mana runs dry.',
  info:l=>`${45+3*l}s · absorbs ${mage_absorb(l)}% of damage · ${mage_shieldRatio(l).toFixed(2)} mana per point absorbed`},
 fireball:{n:'Fireball',cls:'mage',tree:'fire',ic:'mage_fireball',cost:l=>Math.round(6+l*.6),mana:l=>Math.round(6+l*.6),repeat:true,
  desc:'Launch a roaring ball of flame that explodes on impact.',info:l=>{const d=spellD(6,10,5,7,l);return`${mage_rng(d)} fire · explodes for ${Math.round(d[0]*.7)}-${Math.round(d[1]*.7)} in radius ${(1.3+.03*l).toFixed(1)}`}},
 flameWall:{n:'Flame Wall',cls:'mage',tree:'fire',ic:'mage_flamewall',cost:l=>Math.round(14+l*.6),mana:l=>Math.round(14+l*.6),cd:()=>1,
  desc:'Raise a wall of fire across the battlefield. Enemies that cross it are scorched and set ablaze.',info:l=>{const d=spellD(10,16,5,7.5,l);return`${(4+.15*l).toFixed(1)}s · ${Math.round((d[0]+d[1])/2)} fire per second · 5 tiles wide`}},
 fireSerpents:{n:'Fire Serpents',cls:'mage',tree:'fire',ic:'mage_serpents',cost:()=>18,mana:()=>18,cd:()=>1,
  desc:'Call serpents of living flame from the ground. They stay put and spit firebolts at your enemies.',info:l=>`${l>=10?3:2} serpents · ${Math.round(12+.3*l)}s · ${mage_rng(spellD(4,7,3,4,l))} per firebolt`},
 combustion:{n:'Combustion',cls:'mage',tree:'fire',ic:'mage_combustion',passive:1,
  desc:'Passive. Burning enemies explode when they die, spreading the flames to everything nearby.',info:l=>`${mage_rng(spellD(6,10,4,6,l))} fire in radius ${(1.6+.04*l).toFixed(1)} · spreads burning`},
 inferno:{n:'Inferno',cls:'mage',tree:'fire',ic:'mage_inferno',cost:l=>Math.round(2+l*.2),mana:l=>Math.round(2+l*.2),repeat:true,
  desc:'Hold to breathe a continuous cone of flame that sets everything ablaze.',info:l=>`${mage_rng(spellD(3,5,2.2,3.2,l))} fire per pulse (about 6 per second) · range ${(3.4+.04*l).toFixed(1)}`},
 meteorStrike:{n:'Meteor',cls:'mage',tree:'fire',ic:'mage_meteor',cost:l=>Math.round(35+l),mana:l=>Math.round(35+l),cd:()=>9,
  desc:'Tear a burning star from the sky. It crushes everything below, trailed by a rain of lesser meteors, and leaves the ground ablaze.',
  info:l=>`${mage_rng(spellD(60,90,30,40,l))} fire impact · ${4+Math.floor(l/5)} lesser meteors (${mage_rng(spellD(20,30,10,14,l))})`},
 iceShards:{n:'Ice Shards',cls:'mage',tree:'ice',ic:'mage_iceshards',cost:l=>Math.round(5+l*.5),mana:l=>Math.round(5+l*.5),repeat:true,
  desc:'Fire a spread of razor ice shards that chill what they strike.',info:l=>`${3+Math.min(2,Math.floor(l/7))} shards · ${mage_rng(spellD(3,6,2.6,3.6,l))} cold each · chills`},
 frostNova:{n:'Frost Nova',cls:'mage',tree:'ice',ic:'mage_frostnova',cost:l=>Math.round(12+l*.5),mana:l=>Math.round(12+l*.5),cd:()=>1.5,
  desc:'Release a ring of frost that freezes nearby enemies solid.',info:l=>`radius ${(3+.08*l).toFixed(1)} · ${mage_rng(spellD(6,10,3,5,l))} cold · freeze ${(.8+.04*l).toFixed(1)}s`},
 glacialSphere:{n:'Glacial Sphere',cls:'mage',tree:'ice',ic:'mage_glacial',cost:l=>Math.round(16+l*.6),mana:l=>Math.round(16+l*.6),cd:()=>1,
  desc:'Roll a slow sphere of ice that sprays shards around itself, then bursts and freezes everything close.',
  info:l=>`${mage_rng(spellD(10,16,6,9,l))} cold burst · shards ${mage_rng(spellD(2,4,1.6,2.4,l))}`},
 iceArmor:{n:'Ice Armor',cls:'mage',tree:'ice',ic:'mage_icearmor',cost:()=>15,mana:()=>15,cd:()=>1,
  desc:'Encase yourself in enchanted ice. Enemies that strike you are chilled and take cold damage.',info:l=>`${60+4*l}s · +${30+5*l}% defense · attackers take ${mage_rng(spellD(3,5,1.5,2,l))} cold`},
 blizzard:{n:'Blizzard',cls:'mage',tree:'ice',ic:'mage_blizzard',cost:l=>Math.round(22+l*.8),mana:l=>Math.round(22+l*.8),cd:()=>3,
  desc:'Summon a storm of falling ice over an area for 4 seconds.',info:l=>`4s · radius ${(2.6+.04*l).toFixed(1)} · ${mage_rng(spellD(5,8,3,4.5,l))} cold per icicle · chills`},
 absoluteZero:{n:'Absolute Zero',cls:'mage',tree:'ice',ic:'mage_zero',cost:l=>Math.round(40+l),mana:l=>Math.round(40+l),cd:()=>18,
  desc:'Drop the world to absolute cold. Every enemy in sight freezes solid and takes heavy damage, then shatters for more 3 seconds later.',
  info:l=>{const d=spellD(40,60,20,28,l);return`freeze 3s · ${mage_rng(d)} cold · shatter ${Math.round(d[0]*.6)}-${Math.round(d[1]*.6)}`}},
 arcaneMissiles:{n:'Arcane Missiles',cls:'mage',tree:'arcane',ic:'mage_missiles',cost:l=>Math.round(6+l*.5),mana:l=>Math.round(6+l*.5),repeat:true,
  desc:'Fan out a volley of missiles that hunt down nearby enemies.',info:l=>`${3+Math.min(2,Math.floor(l/6))} missiles · ${mage_rng(spellD(3,5,2.4,3.4,l))} arcane each · homing`},
 gravityWell:{n:'Gravity Well',cls:'mage',tree:'arcane',ic:'mage_gravity',cost:l=>Math.round(16+l*.6),mana:l=>Math.round(16+l*.6),cd:()=>3,
  desc:'Open a well of crushing gravity that drags enemies to its center and weakens them.',info:l=>`${(3+.1*l).toFixed(1)}s · radius ${(3+.05*l).toFixed(1)} · ${mage_rng(spellD(3,5,1.8,2.6,l))} arcane every 0.4s · weakens`},
 timeSlow:{n:'Time Slow',cls:'mage',tree:'arcane',ic:'mage_timeslow',cost:()=>20,mana:()=>20,cd:()=>12,
  desc:'Bend time around you. Enemies and their missiles inside the field crawl.',info:l=>`${(5+.2*l).toFixed(1)}s · radius ${(3.6+.05*l).toFixed(1)} · enemies slowed · missiles 70% slower`},
 arcaneOrb:{n:'Arcane Orb',cls:'mage',tree:'arcane',ic:'mage_orb',cost:l=>Math.round(14+l*.6),mana:l=>Math.round(14+l*.6),cd:()=>.6,
  desc:'Release a slow orb of pure arcana that tears through everything it passes, then explodes.',info:l=>`${mage_rng(spellD(4,7,2.2,3.2,l))} per pulse · ${mage_rng(spellD(12,18,7,10,l))} explosion`},
 mirrorImages:{n:'Mirror Images',cls:'mage',tree:'arcane',ic:'mage_mirror',cost:()=>20,mana:()=>20,cd:()=>10,
  desc:'Split off illusions of yourself. They cast weak bolts and draw enemy attacks away from you.',
  info:l=>`${l>=10?3:2} images · ${Math.round((40+20*l)*(1+P.lvl*.08))} life · ${mage_rng(spellD(2,4,1.4,2,l))} per bolt · ${Math.round(15+.5*l)}s`},
 singularity:{n:'Singularity',cls:'mage',tree:'arcane',ic:'mage_singularity',cost:l=>Math.round(45+l),mana:l=>Math.round(45+l),cd:()=>14,
  desc:'Collapse space into a black hole that drags in enemies and their missiles, then detonates.',
  info:l=>`pulls for 2.6s · ${mage_rng(spellD(6,9,3,4,l))} per pulse · ${mage_rng(spellD(70,100,30,45,l))} detonation`},
});

Object.assign(SPECS,{
 fire:{n:'Fire',cls:'mage',title:'Pyromancer',c:'#ff7a30',desc:'Fireballs, walls of flame and meteors that burn crowds to ash.',
  passive:'Fire damage +20%. Fire spells set enemies ablaze. Your attacks deal extra fire damage.',skills:['fireball','flameWall','fireSerpents','combustion','inferno','meteorStrike']},
 ice:{n:'Ice',cls:'mage',title:'Cryomancer',c:'#9ad8ff',desc:'Freeze, slow and shatter: control the battlefield with frost.',
  passive:'Chilled enemies take +20% damage from you. Your chills last 30% longer and your attacks deal extra cold damage.',skills:['iceShards','frostNova','glacialSphere','iceArmor','blizzard','absoluteZero']},
 arcane:{n:'Arcane',cls:'mage',title:'Archmage',c:'#c08aff',desc:'Raw arcane power: seeking missiles, gravity and bent time.',
  passive:'+20% spell damage and +40% mana regeneration.',skills:['arcaneMissiles','gravityWell','timeSlow','arcaneOrb','mirrorImages','singularity']},
});

Object.assign(BUFFN,{manaShield:'Mana Shield',iceArmor:'Ice Armor'});

Object.assign(MODTXT,{tree_fire:v=>`+${v} to Fire Skills`,tree_ice:v=>`+${v} to Ice Skills`,tree_arcane:v=>`+${v} to Arcane Skills`});

/* ---------- bases ---------- */
BASES.push(
 {n:'Apprentice Robe',t:'armor',v:'robe',cls:'mage',w:2,h:3,a:[4,7],l:1,ic:'armor',col:'#3a3a8a',sock:3},
 {n:'Runed Circlet',t:'helm',v:'circlet',cls:'mage',w:2,h:2,a:[6,10],l:8,ic:'helm',col:'#b0a0ff',sock:2},
 {n:'Arcanist Staff',t:'weapon',v:'staff',cls:'mage',w:1,h:4,d:[5,13],l:10,ic:'staff',col:'#3a2a5a',th:1,rng:'bolt',sock:3},
 {n:'Spellblade',t:'weapon',v:'sword',cls:'mage',w:1,h:3,d:[6,14],l:14,ic:'sword',col:'#9ab8ff',sock:2},
 {n:'Archmage Robe',t:'armor',v:'robe',cls:'mage',w:2,h:3,a:[34,46],l:20,ic:'armor',col:'#5a2a8a',sock:3},
);

/* ---------- legendaries ---------- */
LEGEND.push(
 {n:'Heart of the Sun',b:'Crystal Orb',spec:'fire',cls:'mage',l:10,m:[['tree_fire',3],['spellPct',40],['mana',50]],fx:'mage_sunheart',
  desc:'Fireball splits into three, and every fire explosion you cause leaves burning ground.'},
 {n:'Pyreheart Staff',b:'Arcanist Staff',spec:'fire',cls:'mage',l:12,m:[['tree_fire',3],['spellPct',50],['ene',20],['fire',12]],fx:'mage_pyre',
  desc:'+2 maximum Fire Serpents. Serpents spit twice as fast and erupt in a fiery explosion when they expire or fall.'},
 {n:"Glacier's Edge",b:'Spellblade',spec:'ice',cls:'mage',l:14,m:[['tree_ice',3],['spellPct',40],['cold',16],['crit',6]],fx:'mage_rime',
  desc:'Frost Bolt and Ice Shards pierce through two enemies, and your cold damage against frozen enemies is increased by 50%.'},
 {n:'Crown of the Long Winter',b:'Runed Circlet',spec:'ice',cls:'mage',l:10,m:[['tree_ice',2],['mana',60],['armor',40],['life',30]],fx:'mage_winter',
  desc:'When struck, release a Frost Nova (once every 3 seconds). Your freezes last 50% longer and Blizzard covers a 50% larger area.'},
 {n:'Orb of the Infinite',b:'Storm Orb',spec:'arcane',cls:'mage',l:18,m:[['tree_arcane',3],['spellPct',50],['mana',80]],fx:'mage_infinite',
  desc:'Arcane Missiles fires twice as many missiles, and every missile that kills splits into two more.'},
 {n:'Vestment of the Archmage',b:'Archmage Robe',spec:'arcane',cls:'mage',l:22,m:[['tree_arcane',2],['all',1],['ene',30],['mana',80],['armor',60]],fx:'mage_echo',
  desc:'Arcane Missiles, Gravity Well and Arcane Orb have a 30% chance to echo, casting a second time for free.'},
);

/* ---------- signature: the Familiar ---------- */
function mage_tierIdx(){if(!P)return 0;const T=CLASSES.mage.sig.tiers;let best=0;for(let i=0;i<T.length;i++)if(P.lvl>=T[i].lvl)best=i;
  if(P.sigSel){const i=T.findIndex(t=>t.id===P.sigSel);if(i>=0&&P.lvl>=T[i].lvl)return i}return best}
function mage_famStats(ti){const lv=P.lvl,sm=(P.S&&P.S.spellMul)||1,m=[1,1.25,1.55,1.9,2.3][ti]*(1+.5*(sm-1));
  return{hp:Math.round(((P.S&&P.S.maxLife)||80)*1.5+50),d:[Math.round((1.5+.8*lv)*m),Math.round((3+1.4*lv)*m)]}}
function mage_famSync(p,ti,el){const st=mage_famStats(ti),E2=MAGE_EL[el];
  p.spr='mage_fam_'+MAGE_TIERS[ti]+'_'+el;p.proj=E2.proj;p.dk=E2.dk;p.col=E2.c;p.dmin=st.d[0];p.dmax=st.d[1];p.max=st.hp;p.hp=Math.min(p.hp,p.max);
  p.cdm=[1.2,1,.9,.8,.7][ti];p.range=6;p.psp=9;p.mage_tier=ti;p.mage_el=el;p.mage_lv=P.lvl;p.mage_sm=(P.S&&P.S.spellMul)||1}
function mage_famSpawn(){const ti=mage_tierIdx(),el=mage_elem(),st=mage_famStats(ti),p=mkPet('mage_fam',P.x+.6,P.y-.6,st.hp,st.d,6,.2);
  p.ai='flyer';p.keep=true;p.inv=1;p.orbit=2.2;p.mage_sp=3;mage_famSync(p,ti,el);P.pets.push(p);
  burst(p.x,p.y,18,`rgba(${MAGE_EL[el].c},.9)`,2,60,1,true,.7);flash(p.x,p.y,2,MAGE_EL[el].c,.35);return p}
function mage_famSpecial(p){const t=mage_near(p.x,p.y,7);if(!t)return false;const ti=p.mage_tier,el=p.mage_el,E2=MAGE_EL[el],lv=P.lvl,sm=(P.S&&P.S.spellMul)||1,
  d=[Math.round((3+1.2*lv)*sm*.6),Math.round((5+2*lv)*sm*.6)],a=Math.atan2(t.y-p.y,t.x-p.x),ex={chill:el==='cold'?1.5:0,burn:el==='fire'?.2:0};
  if(ti===1){for(let k=0;k<3;k++)mage_bolt(Object.assign({x:p.x,y:p.y,a:a+(k-1)*.6,sp:7,life:1.4,el,dmg:d,home:8,hr:7,sz:.6},ex))}
  else if(ti===2){for(const m of mage_mons(t.x,t.y,2)){const x=mage_rf(d[0],d[1])*1.3;mage_hit(m,x,E2.dk,{nocrit:1});mage_status(m,el,x)}ring(t.x,t.y,2,E2.c,.4);flash(t.x,t.y,2.5,E2.c,.3);burst(t.x,t.y,16,`rgba(${E2.c},.9)`,2.6,50,1,true,.5)}
  else{const n=ti===3?5:7;for(let k=0;k<n;k++)mage_bolt(Object.assign({x:p.x,y:p.y,a:a+(k-(n-1)/2)*.14,sp:9,life:.7,el,dmg:d,sz:.75},ex));
    if(ti===4&&el==='fire')G.haz.push({x:t.x,y:t.y,r:1,t:3,max:3,dps:d[0],own:'p',kind:'fire'})}
  p.swing=.15;SFX(el==='fire'?'fire':el==='cold'?'spike':'sock',.1);return true}
function mage_famTick(dt){if(mage_famCd>0)mage_famCd-=dt;let f=null;for(const p of P.pets)if(p.kind==='mage_fam'){if(f){p.dur=0}else f=p}
  if(!f){if(mage_famHad){mage_famHad=false;mage_famCd=Math.max(mage_famCd,5)}if(mage_famCd<=0){f=mage_famSpawn();mage_famHad=true}return}
  mage_famHad=true;const ti=mage_tierIdx(),el=mage_elem(),sm=(P.S&&P.S.spellMul)||1;
  if(f.mage_tier!==ti||f.mage_el!==el||f.mage_lv!==P.lvl||Math.abs((f.mage_sm||1)-sm)>.01){const up=f.mage_tier!==ti||f.mage_el!==el;mage_famSync(f,ti,el);if(up){burst(f.x,f.y,24,`rgba(${MAGE_EL[el].c},.9)`,2.4,70,1.2,true,.8);flash(f.x,f.y,3,MAGE_EL[el].c,.5)}}
  f.hp=Math.min(f.max,f.hp+f.max*.05*dt);
  if(ti>=1){f.mage_sp=(f.mage_sp||0)-dt;if(f.mage_sp<=0)f.mage_sp=mage_famSpecial(f)?(ti>=3?4:5):.5}}
function mage_rebirth(dt){if(mage_rebirthCd>0){mage_rebirthCd-=dt;return}if(mage_tierIdx()<4||!P.S||P.hp<=0||P.hp>P.S.maxLife*.25)return;
  mage_rebirthCd=90;const el=mage_elem(),E2=MAGE_EL[el],sm=P.S.spellMul||1,d=[Math.round((20+4*P.lvl)*sm),Math.round((30+6*P.lvl)*sm)];
  P.hp=Math.min(P.S.maxLife,P.hp+P.S.maxLife*.5);
  for(const m of mage_mons(P.x,P.y,3.2)){const x=mage_rf(d[0],d[1]);mage_hit(m,x,E2.dk,{nocrit:1});mage_status(m,el,x);knock(m,P,1)}
  flash(P.x,P.y,7,E2.c,1);flash(P.x,P.y,3,'255,255,255',.4);ring(P.x,P.y,3.2,E2.c,.6);ring(P.x,P.y,5,'255,230,180',.8);burst(P.x,P.y,60,`rgba(${E2.c},.95)`,5,140,1.5,true,1.2);
  shake=Math.max(shake,.5);hitStop=Math.max(hitStop,.1);SFX('heal');SFX('explode')}
function mage_serpentTick(dt){if(!mage_leg('mage_pyre'))return;for(const p of P.pets)if(p.kind==='mage_serpent'&&p.dur!=null&&p.dur<=dt*2)mage_serpentBoom(p)}

/* ---------- class ---------- */
CLASSES.mage={
 id:'mage',n:'Mage',blurb:'Elementalist of fire, frost and raw arcana: devastating, but fragile',
 res:'mana',base:{str:10,dex:20,vit:20,ene:30},
 starters:['arcaneBolt','frostBolt','manaShield'],specs:['fire','ice','arcane'],
 startBar:['arcaneBolt','frostBolt',null,'manaShield',null,null],startSkills:{arcaneBolt:1,frostBolt:1},
 startGear:{weapon:'Wand',armor:'Apprentice Robe'},sprite:'mage',
 moveName:'Blink',moveIcon:'mage_blink',moveCd:1.5,
 move(){if(!P||P.dead)return false;let tx,ty;
  if(typeof lastInput!=='undefined'&&lastInput==='mouse'&&typeof mouseWorld==='function'){const a=mouseWorld();tx=a.x;ty=a.y}
  else{const d=P.dir||{x:1,y:0};tx=P.x+d.x*MAGE_BLINK;ty=P.y+d.y*MAGE_BLINK}
  let dx=tx-P.x,dy=ty-P.y,d=Math.hypot(dx,dy);
  if(d<.6){const q=P.dir||{x:1,y:0};dx=q.x;dy=q.y;d=Math.hypot(dx,dy)||1;tx=P.x+dx/d*3;ty=P.y+dy/d*3;d=3}
  if(d>MAGE_BLINK){tx=P.x+dx/d*MAGE_BLINK;ty=P.y+dy/d*MAGE_BLINK}
  const ox=P.x,oy=P.y;if(blinkTo(tx,ty)===false)return false;if(P.x===ox&&P.y===oy)return false;
  faceTo(P,{x:P.x+dx,y:P.y+dy});
  burst(ox,oy,14,'rgba(200,140,255,.9)',2.2,60,1,true,.5);ring(ox,oy,1,'200,140,255',.3);
  const l=Math.max(1,Math.ceil(P.lvl/2)),dm=spellD(2,4,1,1.5,l);
  for(const m of mage_mons(P.x,P.y,1.6)){mage_hit(m,mage_rf(dm[0],dm[1]),'arcane',{nocrit:1});knock(m,P,.5)}
  ring(P.x,P.y,1.6,'220,180,255',.35);flash(P.x,P.y,2.4,'200,140,255',.3);SFX('portal',.1);return true},
 sig:{n:'Arcane Familiar',tiers:[
  {id:'spark',n:'Spark',lvl:1,desc:'A crackling mote of magic that zaps your foes. +10 mana.'},
  {id:'wisp',n:'Wisp',lvl:8,desc:'A drifting wisp that looses seeking bolts every few seconds. +20 mana, +15% mana regeneration.'},
  {id:'elemental',n:'Elemental',lvl:15,desc:'A small elemental that bursts its element around your target. +30 mana, +10% spell damage.'},
  {id:'drake',n:'Drake',lvl:22,desc:'A young drake that breathes elemental fire, frost or arcana. +40 mana, +15% spell damage, +3% critical strike.'},
  {id:'phoenix',n:'Phoenix',lvl:30,desc:'A blazing phoenix. +50 mana, +20% spell damage, +5% critical strike. Once every 90s, falling below 25% life triggers Rebirth: heal 50% and erupt.'},
 ]},
 calc(s){const B=P.buffs||{};
  if(B.iceArmor){const l=B.iceArmor.l||1;s.armorP+=30+5*l}
  if(P.spec==='fire')s.fire+=2+Math.floor(P.lvl/3);
  if(P.spec==='ice')s.cold+=2+Math.floor(P.lvl/3);
  if(P.spec==='arcane'){s.spellPct+=20;s.resRegen=(s.resRegen||1)*1.4}
  const ti=mage_tierIdx();s.mana+=10*(ti+1);
  if(ti>=1)s.resRegen=(s.resRegen||1)*(ti===1?1.15:1);
  if(ti===2)s.spellPct+=10;if(ti===3){s.spellPct+=15;s.crit+=3}if(ti===4){s.spellPct+=20;s.crit+=5}},
 // Mana Shield: hurtPlayer passes post-mitigation damage; we pay part of it from mana and return the remainder.
 onHurt(d,m){if(!P||P.dead||!(d>0))return;const B=P.buffs||{};let out=d;
  if(B.manaShield){const l=B.manaShield.l||1,ratio=mage_shieldRatio(l);let ab=d*mage_absorb(l)/100;const cost=ab*ratio;
    if(P.mp>=cost){P.mp-=cost}else{ab=Math.max(0,P.mp/ratio);P.mp=0;delete P.buffs.manaShield;calc();burst(P.x,P.y,20,'rgba(120,160,255,.9)',3,40,1,true,.5);ring(P.x,P.y,1.5,'120,160,255',.4);SFX('break')}
    out=d-ab;if(Math.random()<.5)burst(P.x,P.y,5,'rgba(130,170,255,.9)',1.6,30,1,true,.35)}
  if(B.iceArmor&&m&&mage_ok(m)&&mage_d(m,P)<3){const l=B.iceArmor.l||1,dm=spellD(3,5,1.5,2,l);mage_chill(m,2+.1*l);mage_hit(m,mage_rf(dm[0],dm[1]),'cold',{nocrit:1});burst(m.x,m.y,6,'rgba(200,235,255,.9)',1.5,30,1,true,.4)}
  if(mage_leg('mage_winter')&&mage_novaCd<=0){mage_novaCd=3;mage_nova(Math.max(1,sl('frostNova')||Math.ceil(P.lvl/3)),true)}
  return out},
 onHit(m,d,kind){if(P.spec==='fire'&&kind==='phys'&&!m.dead)mage_burn(m,d*.1,2)},
 onKill(m){if(!P||!m)return;
  const cb=sl('combustion');
  if(cb&&!m.mage_combusted&&mage_burning(m)){m.mage_combusted=1;const r=1.6+.04*cb,dd=spellD(6,10,4,6,cb);
    for(const o of mage_mons(m.x,m.y,r)){mage_hit(o,mage_rf(dd[0],dd[1]),'fire',{nocrit:1});mage_burn(o,dd[0]*.3,3)}
    breakBarrels(m.x,m.y,r);flash(m.x,m.y,r+1.5,'255,150,60',.35);ring(m.x,m.y,r,'255,170,90',.4);burst(m.x,m.y,22,'rgba(255,140,40,.95)',3.4,70,1.2,true,.6);
    if(mage_leg('mage_sunheart'))G.haz.push({x:m.x,y:m.y,r:1,t:3,max:3,dps:dd[0]*.5,own:'p',kind:'fire'});
    shake=Math.max(shake,.12);SFX('boom',.04)}
  if(P.spec==='ice'&&!m.mage_shattered&&mage_frozen(m)){m.mage_shattered=1;const sd=spellD(4,7,1.2,1.8,P.lvl);
    for(let k=0;k<6;k++)mage_bolt({x:m.x,y:m.y,a:k/6*6.283+Math.random(),sp:8,life:.45,el:'cold',dmg:sd,r:.2,sz:.7,chill:1.5,hit:new Set([m])});
    burst(m.x,m.y,16,'rgba(230,250,255,.95)',3,50,1,true,.5);SFX('break',.08)}},
 update(dt){mage_T+=dt;if(mage_novaCd>0)mage_novaCd-=dt;if(!P||!G||P.dead||!P.pets)return;
  mage_famTick(dt);mage_rebirth(dt);mage_serpentTick(dt);
  if(P.buffs&&P.buffs.manaShield&&P.mp<1){delete P.buffs.manaShield;calc()}},
};

/* ---------- sprites ---------- */
const MAGE_PAL={fire:['#c8402a','#3a0806','#ffb040','255,140,40'],ice:['#c8e0f4','#3a5a80','#ffffff','150,210,255'],arcane:['#8a48c8','#1c0634','#e8c0ff','200,120,255'],none:['#34449a','#0a1034','#d8b050','140,170,255']};
function mage_staff(col,g,gc,lu){L([0,28,0,-34],3,col);L([0,-34,-4,-40],1.8,col);L([0,-34,4,-40],1.8,col);L([-4,-40,0,-46,4,-40],1.4,shade(col,1.4));
  E(0,-40,3.4,3.4,'#ffffff',`rgb(${gc})`);GL(0,-40,12+lu*10,g||`rgba(${gc},.7)`)}
SPR.mage=function(t,mv,sw,ex){ex=ex||{};const lk=ex.lk||{},pal=MAGE_PAL[ex.spec]||MAGE_PAL.none,rc=pal[0],rd=pal[1],trim=pal[2],gc=pal[3];
  const w=mv?Math.sin(t*9):0,bob=mv?Math.abs(Math.cos(t*9))*1.3:Math.sin(t*2)*.7,lu=mage_cl(sw/.2,0,1),sway=mv?Math.sin(t*9+.8)*2.2:Math.sin(t*1.6)*.8;
  const skin='#f0cca4',skinD='#9a6a46',glv=lk.gloves||null,boot=lk.boots||'#2a1e16';
  // rune circle while casting
  if(lu>0){const R=17+lu*5,pts=[],star=[];for(let k=0;k<=24;k++){const a=k/24*6.283+t*1.5;pts.push(Math.cos(a)*R,Math.sin(a)*R*.36)}
    for(let k=0;k<=5;k++){const a=(k*2%5)/5*6.283-t*1.5;star.push(Math.cos(a)*R*.8,Math.sin(a)*R*.8*.36)}
    E(0,0,R,R*.36,`rgba(${gc},${.16*lu})`);L(pts,1.3,`rgba(${gc},${.75*lu})`);L(star,1,`rgba(${gc},${.55*lu})`);
    for(let k=0;k<6;k++){const a=k/6*6.283+t*1.5;GL(Math.cos(a)*R,Math.sin(a)*R*.36,4+lu*2,`rgba(${gc},${.8*lu})`)}GL(0,-2,30*lu,`rgba(${gc},${.3*lu})`)}
  C.translate(0,-bob);
  // back arm
  L([-6,-42,-10,-31,-11,-25],5,shade(rc,.55));E(-11,-24,2.2,2.2,glv||skin,glv?shade(glv,.5):skinD);
  // feet peeking from the hem
  E(-4-w*4,-1.5,4,2.2,shade(boot,1),shade(boot,.4));E(4+w*4,-1.5,4.2,2.2,shade(boot,1.15),shade(boot,.45));
  // flowing robe skirt
  PG([-8,-31,9,-31,13+sway*.6,-3+w,4,-1,-4,-2,-13+sway,-3-w],shade(rc,1.05),rd);
  Qc(1,-29,2+sway*.4,-14,3+sway*.6,-2,1,'rgba(0,0,0,.25)');Qc(-4,-29,-5+sway*.6,-14,-7+sway,-3,1,'rgba(0,0,0,.2)');Qc(6,-29,8+sway*.3,-14,10+sway*.5,-3,.8,'rgba(255,255,255,.12)');
  L([-13+sway,-3-w,-4,-2,4,-1,13+sway*.6,-3+w],1.6,trim);
  // torso
  const ar=lk.armor;
  if(ar&&ar.v!=='robe')drawTorso(ar);
  else{PG([-9,-45,9,-45,10,-29,-10,-29],shade(rc,1.15),shade(rc,.5));L([-2,-45,3,-33,7,-45],1.4,trim);for(let k=0;k<3;k++)E(3,-30-k*4,.8,.8,trim);if(ar&&ar.g)GL(0,-34,18,ar.g)}
  // sash with focus gem
  PG([-10,-31,10,-31,10.5,-27,-10.5,-27],shade(trim,.75),shade(trim,.35));E(1,-29,2,2,`rgb(${gc})`,shade(rc,.5));GL(1,-29,6,`rgba(${gc},.6)`);
  L([-6,-28,-8+sway,-17],2,shade(trim,.6));L([-4,-28,-5+sway*.8,-19],1.6,shade(trim,.5));
  // mantle
  E(-6,-43,4.6,3.2,shade(rc,1.1),shade(rc,.45));E(7,-43,4.6,3.2,shade(rc,1.1),shade(rc,.45));
  // head, hood or helm
  const helm=lk.helm;
  if(!helm)E(-1,-51,8.2,8.8,shade(rc,.55),shade(rc,.22));
  E(1.5,-51,5.6,6.6,skin,skinD);E(4.6,-51.5,1,1.2,'#1a1008');L([2,-45.5,6,-46],.8,'rgba(80,40,20,.55)');
  if(helm)drawHelm(helm);
  else{PG([-8,-46,-8,-55,-3,-61,5,-61,9,-56,8.5,-52,5,-57,-1,-57,-3,-52,-4,-45],shade(rc,1.05),shade(rc,.35));L([5,-57,8.5,-52],1.2,trim);
    Qc(-6,-58,-12,-56,-13,-47,3,shade(rc,.45));E(4,-55,4,1.4,'rgba(0,0,0,.3)');GL(4.6,-51.5,3,`rgba(${gc},.5)`)}
  // off hand: orb/shield, or a dual-wielded weapon
  const off=lk.off;if(off){if(off.wpn){C.save();C.translate(-11,-24);C.rotate(.15);drawWpn(off.v,off.c,off.g,t);C.restore()}else drawOff(off)}
  // casting arm + weapon
  const wp=lk.wpn,a=-lu*1.25+(mv?w*.05:0);
  C.save();C.translate(8,-40);C.rotate(a);PG([-2.5,-1,3,-1,6,11,0,12],shade(rc,1),shade(rc,.45));E(3,11,2.3,2.3,glv||skin,glv?shade(glv,.5):skinD);C.translate(3,11);
  if(wp){if(wp.v==='staff')mage_staff(wp.c,wp.g,gc,lu);else drawWpn(wp.v,wp.c,wp.g,t)}else{E(0,-1,2,2,'#ffffff',`rgb(${gc})`);GL(0,-1,8+lu*8,`rgba(${gc},.8)`)}
  if(lu>0)GL(0,-3,10+lu*12,`rgba(${gc},${.6*lu})`);
  C.restore()};
SPR.mage_mirror=function(t,mv,sw){C.globalAlpha*=.6;SPR.mage(t,mv,sw,{lk:{},spec:'arcane'});GL(0,-40,34,'rgba(190,120,255,.3)')};
SPR.mage_serpent=function(t,mv,sw){const lu=mage_cl(sw/.15,0,1);GL(0,-10,28,'rgba(255,120,30,.45)');E(0,-1,13,4.2,'rgba(255,110,30,.55)','rgba(120,20,0,.4)');
  for(let k=0;k<7;k++){const y=-3-k*5,x=Math.sin(t*4+k*.9)*(4-k*.3)+lu*k*.8;E(x,y,6-k*.45,4.2-k*.25,k%2?'#ffb040':'#ff7020','#8a1a04')}
  const hx=Math.sin(t*4+6.3)*1.6+3+lu*5,hy=-39-lu*3;E(hx,hy,6.5,4.5,'#ffc060','#a02404');PG([hx+4,hy-1,hx+11+lu*3,hy+1,hx+4,hy+3],'#ffd080','#c04010');
  L([hx-3,hy-3,hx-8,hy-8],1.4,'#ffd080');L([hx-1,hy-4,hx-4,hy-10],1.4,'#ffd080');E(hx+2,hy-2,1.1,1.1,'#fff6c0');GL(hx+2,hy-2,5,'rgba(255,240,180,.9)');
  if(lu>0)GL(hx+12,hy,10*lu,'rgba(255,200,90,.9)');for(let k=0;k<3;k++)GL(Math.sin(t*6+k*2)*5,-10-k*12,8,'rgba(255,170,60,.5)')};
function mage_famDraw(ti,el,t,sw){const E2=MAGE_EL[el],c=E2.c,c1=E2.c1,c2=E2.c2,lu=mage_cl(sw/.15,0,1),h=-34+Math.sin(t*3)*3;
  GL(0,h,20+ti*5,`rgba(${c},.35)`);
  if(ti===0){E(0,h,3.6,3.6,'#ffffff',c1);for(let k=0;k<5;k++){const a=t*5+k*1.257,r2=7+Math.sin(t*20+k)*2;L([Math.cos(a)*3,h+Math.sin(a)*3,Math.cos(a+.3)*r2*.6,h+Math.sin(a+.3)*r2*.6,Math.cos(a)*r2,h+Math.sin(a)*r2],1,c1)}GL(0,h,7,'rgba(255,255,255,.9)')}
  else if(ti===1){const f=Math.sin(t*6)*2;Qc(-2,h+2,-9,h+5+f,-15,h+1-f,3,c2);Qc(-2,h,-8,h+1-f,-13,h-4+f,2,c1);PG([0,h-10,5,h-3,4,h+3,0,h+5,-4,h+3,-5,h-3],c1,c2);
    E(1,h-2,1,1.3,'#1a1030');E(3.4,h-2,1,1.3,'#1a1030');GL(0,h-2,8,`rgba(${c},.8)`)}
  else if(ti===2){E(0,h,5,6,'#ffffff',c2);E(0,h,2.6,3,'#ffffff',c1);
    for(let k=0;k<3;k++){const a=t*3+k*2.094,x=Math.cos(a)*10,y=h+Math.sin(a)*4;PG([x,y-4,x+2.4,y,x,y+4,x-2.4,y],c1,c2)}
    L([-4,h+1,-9,h+6],2,c2);L([4,h+1,9+lu*3,h-2-lu*2],2,c2);GL(0,h,12,`rgba(${c},.8)`)}
  else if(ti===3){const f=Math.sin(t*12)*7;PG([-2,h-2,-10,h-13-f,2,h-14-f*.8,4,h-2],shade(c2,1.2),shade(c2,.5));
    Qc(-7,h,-14,h+3,-19,h-3,2.6,shade(c2,.8));E(0,h,8,4.5,c1,c2);L([5,h-2,9,h-6],3.4,c2);E(11,h-7,4,3,c1,c2);PG([13,h-8,19+lu*2,h-6,13,h-5],c1,c2);
    L([9,h-9,7,h-13],1.2,c1);L([11,h-9,10,h-14],1.2,c1);E(12,h-8,.9,.9,'#ffffff');GL(12,h-8,4,`rgba(${c},1)`);
    PG([-1,h-2,-8,h-11-f*.8,3,h-12-f*.6,4,h-2],c1,c2);if(lu>0)GL(21,h-6,10*lu,`rgba(${c},.9)`)}
  else{const f=Math.sin(t*9)*9;
    for(let k=0;k<3;k++){Qc(-6,h+1,-16-k*2,h+6+k*3,-24-k*3,h+2+k*6,2.4-k*.4,k?c2:c1);GL(-24-k*3,h+2+k*6,5,`rgba(${c},.8)`)}
    PG([-3,h-2,-16,h-20-f,-4,h-16-f*.7,4,h-2],shade(c2,1.1),shade(c2,.45));
    E(0,h,7,4.5,c1,c2);L([4,h-2,7,h-6],3,c1);E(9,h-7,3.6,3.2,c1,c2);PG([11,h-8,17+lu*2,h-6,11,h-5],'#fff2c0','#c08020');
    L([8,h-10,5,h-16],1.2,c1);L([9,h-10,8,h-17],1.2,c1);L([10,h-9,11,h-15],1.2,c1);E(10,h-8,.9,.9,'#ffffff');
    PG([-2,h-2,-14,h-18-f*.8,0,h-17-f*.6,5,h-2],c1,c2);GL(-6,h-10-f*.5,14,`rgba(${c},.6)`);GL(0,h,16,`rgba(${c},.7)`);if(lu>0)GL(19,h-6,12*lu,`rgba(${c},.9)`)}}
for(let i=0;i<MAGE_TIERS.length;i++)for(const el of['fire','cold','arcane'])SPR['mage_fam_'+MAGE_TIERS[i]+'_'+el]=(t,mv,sw)=>mage_famDraw(i,el,t,sw);

/* ---------- skill icons ---------- */
Object.assign(SKBG,{
 mage_arcanebolt:['#4a2a6a','#0e0618'],mage_frostbolt:['#2a4a6a','#060e18'],mage_manashield:['#24366a','#060a1a'],mage_blink:['#3a2a6a','#0a0618'],
 mage_fireball:['#6a2410','#1a0604'],mage_flamewall:['#6a2a08','#180600'],mage_serpents:['#5a2008','#140400'],mage_combustion:['#7a3010','#1a0600'],mage_inferno:['#6a1a08','#180400'],mage_meteor:['#7a3010','#1a0600'],
 mage_iceshards:['#2a4a6a','#061018'],mage_frostnova:['#3a5a7a','#081420'],mage_glacial:['#2a5070','#06121a'],mage_icearmor:['#3a5a6a','#081418'],mage_blizzard:['#34485a','#080e14'],mage_zero:['#4a6a8a','#0a1420'],
 mage_missiles:['#4a2a6a','#0e0618'],mage_gravity:['#3a1a5a','#080214'],mage_timeslow:['#2a3a6a','#060a18'],mage_orb:['#4a2470','#0e041a'],mage_mirror:['#3a2a5a','#0a0614'],mage_singularity:['#2a1040','#040008'],
});
const mage_so=g=>{g.globalCompositeOperation='source-over'},mage_li=g=>{g.globalCompositeOperation='lighter'};
Object.assign(SKDRAW,{
 mage_arcanebolt(g,glow,st,fl){glow(38,26,26,'rgba(190,110,255,.6)');st(5,'rgba(200,140,255,.6)',()=>{g.moveTo(8,56);g.quadraticCurveTo(14,34,38,26)});st(2,'rgba(250,230,255,.95)',()=>{g.moveTo(10,54);g.quadraticCurveTo(16,34,38,26)});
  glow(40,24,12,'rgba(255,255,255,1)');for(const[x,y]of[[52,14],[54,32],[28,12]])glow(x,y,4,'rgba(220,170,255,.9)')},
 mage_frostbolt(g,glow,st,fl){glow(34,30,26,'rgba(120,190,255,.5)');fl('rgba(210,240,255,.95)',()=>{g.moveTo(54,10);g.lineTo(34,24);g.lineTo(12,54);g.lineTo(40,32);g.closePath()});
  st(1.5,'rgba(255,255,255,.9)',()=>{g.moveTo(54,10);g.lineTo(22,44)});for(const[x,y]of[[16,30],[30,50],[46,46]])glow(x,y,4,'rgba(200,240,255,.9)')},
 mage_manashield(g,glow,st,fl){glow(32,32,26,'rgba(70,120,255,.5)');st(3,'rgba(140,180,255,.95)',()=>g.arc(32,32,20,0,6.283));
  for(let k=0;k<6;k++){const a=k/6*6.283;st(1.4,'rgba(170,200,255,.7)',()=>{g.moveTo(32,32);g.lineTo(32+Math.cos(a)*20,32+Math.sin(a)*20)})}glow(32,32,8,'rgba(230,240,255,1)')},
 mage_blink(g,glow,st,fl){mage_so(g);fl('rgba(120,90,200,.45)',()=>{g.ellipse(18,40,7,14,0,0,6.283)});mage_li(g);for(let i=0;i<4;i++)st(3,`rgba(200,160,255,${.9-i*.2})`,()=>{g.moveTo(22,28+i*6);g.lineTo(44,22+i*6)});
  glow(46,30,16,'rgba(200,140,255,.8)');glow(46,30,6,'rgba(255,255,255,1)')},
 mage_fireball(g,glow,st,fl){for(let i=0;i<3;i++)st(6-i*1.5,`rgba(255,${120+i*40},40,${.6-i*.15})`,()=>{g.moveTo(10+i*2,54-i*4);g.lineTo(34,30)});glow(38,26,22,'rgba(255,120,30,.85)');glow(38,26,11,'rgba(255,220,140,1)');glow(38,26,5,'rgba(255,255,240,1)')},
 mage_flamewall(g,glow,st,fl){glow(32,48,30,'rgba(255,90,20,.5)');for(let i=0;i<4;i++){const x=12+i*13;fl('rgba(255,140,40,.9)',()=>{g.moveTo(x-6,54);g.quadraticCurveTo(x-6,34,x,16+(i%2)*6);g.quadraticCurveTo(x+6,34,x+6,54)});glow(x,46,7,'rgba(255,240,180,1)')}},
 mage_serpents(g,glow,st,fl){glow(32,36,26,'rgba(255,110,30,.6)');st(7,'rgba(255,130,40,.95)',()=>{g.moveTo(22,58);g.bezierCurveTo(46,48,14,34,34,22)});st(3,'rgba(255,220,140,.9)',()=>{g.moveTo(22,58);g.bezierCurveTo(46,48,14,34,34,22)});
  fl('rgba(255,190,90,1)',()=>g.ellipse(38,18,8,5,-.3,0,6.283));glow(40,16,4,'rgba(255,255,230,1)')},
 mage_combustion(g,glow,st,fl){glow(32,32,28,'rgba(255,110,30,.7)');for(let k=0;k<10;k++){const a=k/10*6.283;st(k%2?2:4,'rgba(255,200,100,.9)',()=>{g.moveTo(32+Math.cos(a)*8,32+Math.sin(a)*8);g.lineTo(32+Math.cos(a)*(k%2?20:27),32+Math.sin(a)*(k%2?20:27))})}glow(32,32,10,'rgba(255,255,220,1)')},
 mage_inferno(g,glow,st,fl){fl('rgba(255,110,30,.7)',()=>{g.moveTo(10,50);g.lineTo(58,18);g.lineTo(60,46);g.closePath()});fl('rgba(255,200,90,.8)',()=>{g.moveTo(10,50);g.lineTo(50,28);g.lineTo(52,42);g.closePath()});glow(14,48,10,'rgba(255,255,220,1)');glow(50,34,14,'rgba(255,140,40,.6)')},
 mage_meteor(g,glow,st,fl){for(let i=0;i<3;i++)st(7-i*2,`rgba(255,${190-i*40},70,${.85-i*.2})`,()=>{g.moveTo(38-i*3,38-i*3);g.lineTo(8+i*2,8+i*4)});mage_so(g);fl('#5a3a2a',()=>g.arc(42,42,11,0,6.283));mage_li(g);glow(42,42,18,'rgba(255,120,30,.7)');glow(38,38,6,'rgba(255,240,200,1)')},
 mage_iceshards(g,glow,st,fl){glow(28,36,24,'rgba(120,190,255,.45)');for(let i=-1;i<=1;i++){const a=-.7+i*.38,x=10+Math.cos(a)*44,y=54+Math.sin(a)*44;fl('rgba(215,240,255,.95)',()=>{g.moveTo(x,y);g.lineTo(10+Math.cos(a+.06)*20,54+Math.sin(a+.06)*20);g.lineTo(10+Math.cos(a-.06)*20,54+Math.sin(a-.06)*20);g.closePath()});glow(x,y,4,'rgba(255,255,255,1)')}},
 mage_frostnova(g,glow,st,fl){glow(32,32,28,'rgba(140,200,255,.5)');st(3,'rgba(220,245,255,.9)',()=>g.arc(32,32,20,0,6.283));for(let k=0;k<8;k++){const a=k/8*6.283;fl('rgba(230,250,255,.95)',()=>{g.moveTo(32+Math.cos(a)*30,32+Math.sin(a)*30);g.lineTo(32+Math.cos(a+.15)*18,32+Math.sin(a+.15)*18);g.lineTo(32+Math.cos(a-.15)*18,32+Math.sin(a-.15)*18);g.closePath()})}glow(32,32,8,'rgba(255,255,255,1)')},
 mage_glacial(g,glow,st,fl){glow(32,34,24,'rgba(140,200,255,.6)');fl('rgba(200,235,255,.9)',()=>g.arc(32,34,13,0,6.283));glow(28,30,7,'rgba(255,255,255,1)');for(let k=0;k<6;k++){const a=k/6*6.283+.3;st(2.4,'rgba(220,245,255,.9)',()=>{g.moveTo(32+Math.cos(a)*18,34+Math.sin(a)*18);g.lineTo(32+Math.cos(a)*27,34+Math.sin(a)*27)})}},
 mage_icearmor(g,glow,st,fl){glow(32,32,26,'rgba(140,210,255,.5)');mage_so(g);fl('rgba(170,215,240,.9)',()=>{g.moveTo(32,8);g.lineTo(52,18);g.lineTo(48,42);g.lineTo(32,56);g.lineTo(16,42);g.lineTo(12,18);g.closePath()});mage_li(g);
  st(2,'rgba(255,255,255,.9)',()=>{g.moveTo(32,14);g.lineTo(32,50);g.moveTo(20,24);g.lineTo(44,40);g.moveTo(44,24);g.lineTo(20,40)});glow(32,32,7,'rgba(255,255,255,1)')},
 mage_blizzard(g,glow,st,fl){mage_so(g);fl('rgba(200,215,235,.85)',()=>{g.ellipse(24,18,13,8,0,0,6.283);g.ellipse(40,16,14,9,0,0,6.283)});mage_li(g);
  for(let i=0;i<6;i++){const x=14+i*7;st(2,'rgba(220,245,255,.9)',()=>{g.moveTo(x+4,30+(i%2)*6);g.lineTo(x,44+(i%2)*6)})}glow(32,50,18,'rgba(140,200,255,.5)')},
 mage_zero(g,glow,st,fl){glow(32,32,28,'rgba(160,220,255,.6)');for(let k=0;k<6;k++){const a=k/6*6.283;st(3,'rgba(235,250,255,.95)',()=>{g.moveTo(32,32);g.lineTo(32+Math.cos(a)*24,32+Math.sin(a)*24);
   g.moveTo(32+Math.cos(a)*14,32+Math.sin(a)*14);g.lineTo(32+Math.cos(a+.5)*20,32+Math.sin(a+.5)*20);g.moveTo(32+Math.cos(a)*14,32+Math.sin(a)*14);g.lineTo(32+Math.cos(a-.5)*20,32+Math.sin(a-.5)*20)})}glow(32,32,9,'rgba(255,255,255,1)')},
 mage_missiles(g,glow,st,fl){for(let i=0;i<3;i++){st(3,'rgba(210,150,255,.85)',()=>{g.moveTo(8,50-i*6);g.quadraticCurveTo(26,10+i*16,52,18+i*12)});glow(52,18+i*12,6,'rgba(255,235,255,1)')}glow(30,30,22,'rgba(170,90,255,.35)')},
 mage_gravity(g,glow,st,fl){glow(32,32,28,'rgba(140,60,255,.55)');st(3,'rgba(210,160,255,.9)',()=>{for(let k=0;k<=60;k++){const a=k*.24,r=24-k*.38;k?g.lineTo(32+Math.cos(a)*r,32+Math.sin(a)*r):g.moveTo(32+Math.cos(a)*r,32+Math.sin(a)*r)}});glow(32,32,7,'rgba(255,240,255,1)')},
 mage_timeslow(g,glow,st,fl){glow(32,32,26,'rgba(110,140,255,.5)');st(3,'rgba(200,215,255,.95)',()=>g.arc(32,32,21,0,6.283));for(let k=0;k<12;k++){const a=k/12*6.283;st(k%3?1.2:2.4,'rgba(220,230,255,.9)',()=>{g.moveTo(32+Math.cos(a)*16,32+Math.sin(a)*16);g.lineTo(32+Math.cos(a)*20,32+Math.sin(a)*20)})}
  st(3,'rgba(255,255,255,.95)',()=>{g.moveTo(32,32);g.lineTo(32,16);g.moveTo(32,32);g.lineTo(42,38)});glow(32,32,4,'rgba(255,255,255,1)')},
 mage_orb(g,glow,st,fl){glow(32,32,28,'rgba(150,70,255,.6)');glow(32,32,15,'rgba(225,180,255,.95)');glow(32,32,6,'rgba(255,255,255,1)');st(2,'rgba(230,200,255,.8)',()=>g.ellipse(32,32,24,9,-.5,0,6.283))},
 mage_mirror(g,glow,st,fl){mage_so(g);for(let i=0;i<3;i++){const x=16+i*16,al=i===1?.95:.45;fl(`rgba(170,120,255,${al})`,()=>{g.moveTo(x-8,56);g.lineTo(x,24);g.lineTo(x+8,56);g.closePath()});fl(`rgba(230,200,255,${al})`,()=>g.arc(x,20,5,0,6.283))}mage_li(g);glow(32,36,22,'rgba(170,100,255,.35)')},
 mage_singularity(g,glow,st,fl){glow(32,32,30,'rgba(140,60,255,.7)');st(4,'rgba(230,190,255,.95)',()=>g.ellipse(32,32,26,9,-.35,0,6.283));glow(32,32,14,'rgba(255,220,255,.9)');mage_so(g);fl('#05000a',()=>g.arc(32,32,8,0,6.283));mage_li(g)},
});
