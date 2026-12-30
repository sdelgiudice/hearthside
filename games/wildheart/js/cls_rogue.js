'use strict';
/* ============ Wildheart class module: Rogue (Assassin / Ranger / Gunslinger) ============ */

/* ---------- small helpers (all prefixed rogue_) ---------- */
let rogue_wasStealth=false,rogue_reloadT=0,rogue_voidCd=0,rogue_combo=0;
const rogue_pct=v=>Math.round(v*100);
function rogue_valid(m){return !!m&&!m.dead&&!m.dormant&&!(m.kind==='B'&&typeof BOSS!=='undefined'&&!BOSS)}
function rogue_dir(){const d=P.dir||{x:1,y:0},h=Math.hypot(d.x,d.y)||1;return{x:d.x/h,y:d.y/h}}
function rogue_ang(aim){if(aim){const dx=aim.x-P.x,dy=aim.y-P.y;if(Math.hypot(dx,dy)>.05)return Math.atan2(dy,dx)}const d=rogue_dir();return Math.atan2(d.y,d.x)}
function rogue_pt(aim){return aim&&isFinite(aim.x)&&isFinite(aim.y)?aim:{x:P.x+rogue_dir().x*5,y:P.y+rogue_dir().y*5}}
function rogue_face(aim){const a=rogue_ang(aim);faceTo(P,{x:P.x+Math.cos(a),y:P.y+Math.sin(a)});P.swing=.2}
function rogue_wv(){try{const lk=lookOf(P.equip||{});return lk.wpn?lk.wpn.v:null}catch(e){return null}}
function rogue_gun(){const v=rogue_wv();return v==='pistol'||v==='rifle'?v:null}
function rogue_gain(n){if(typeof gainRes==='function'){gainRes(n);return}const mx=(P.S&&(P.S.maxRes||P.S.maxMana))||100;P.mp=Math.min(mx,(P.mp||0)+n)}
function rogue_txt(e,t,c){if(typeof floatTxt==='function')floatTxt(e,t,c)}
function rogue_sig(){const T=CLASSES.rogue.sig.tiers,lv=P.lvl||1;let s=T.find(x=>x.id===P.sigSel&&x.lvl<=lv);if(!s)for(const x of T)if(x.lvl<=lv)s=x;return s?s.id:'dusk'}
function rogue_stealth(sec){stealth(sec+(rogue_sig()==='dusk'?1:0))}
function rogue_near(x,y,r,excl){let b=null,bd=r;for(const m of G.mons){if(!rogue_valid(m)||(excl&&excl.has(m)))continue;const d=Math.hypot(m.x-x,m.y-y);if(d<bd){bd=d;b=m}}return b}
function rogue_target(tm,r){return rogue_valid(tm)?tm:(autoTarget(r)||nearestMon(Math.min(r,5)))}
function rogue_poisonOn(m,d){if(!rogue_valid(m))return;const b=P.buffs&&P.buffs.rogue_poison,leg=P.S.leg.rogue_venom;if(!b&&!leg)return;const l=b?b.l:Math.max(1,sl('poisonBlades')||1);applySt(m,'poison',Math.max(1,d*(.25+.05*l)),4)}
function rogue_hawkStats(l){const pm=P&&P.S?(P.S.petMul||1):1,lv=P?P.lvl:1;return{hp:Math.round((30+15*l)*(1+lv*.08)*pm),d:[Math.round((3+2.5*l)*(1+lv*.07)*pm),Math.round((6+4*l)*(1+lv*.07)*pm)]}}
function rogue_eagle(){return P.spec==='bows'?sl('eagleEye'):0}
/* spawn a skill projectile. o: {type,sp,life,dmg,r,col,pierce,maxHits,amb,hit} */
function rogue_proj(a,o,x0,y0){const sp=o.sp||13,x=x0!=null?x0:P.x+Math.cos(a)*.4,y=y0!=null?y0:P.y+Math.sin(a)*.4;
  const p={x,y,vx:Math.cos(a)*sp,vy:Math.sin(a)*sp,life:o.life||.8,own:'p',type:o.type||'knife',dmg:o.dmg,r:o.r||.2,dk:o.dk||'phys',col:o.col||'255,240,210',rogue:1,hits:0};
  if(o.pierce)p.pierce=new Set();
  p.onHit=(m,pp)=>{try{pp.hits++;
    if(o.amb&&pp.hits===1&&rogue_valid(m)){const bonus=rf(o.dmg[0],o.dmg[1])*(1+(P.S.ambush||0)/100);dmgMon(m,bonus,'phys',true);hitStop=Math.max(hitStop,.05);flash(m.x,m.y,1.6,'190,120,255',.2)}
    rogue_poisonOn(m,(o.dmg[0]+o.dmg[1])/2);
    if(o.hit)o.hit(m,pp);
    if(o.maxHits&&pp.hits>=o.maxHits)pp.life=0}catch(e){}};
  G.proj.push(p);return p}
function rogue_breakStealth(){if(P.stealth>0)P.stealth=0}
function rogue_arrowDmg(mult){const e=rogue_eagle();return wdmg(mult*(rogue_wv()==='bow'?1.15:1)*(e?1+.01*e:1))}
function rogue_gunDmg(mult){return wdmg(mult*(rogue_gun()?1.25:1))}
/* legendary arrow effects */
function rogue_arrowHit(m,pp,depth){const S=P.S;
  if(S.leg.rogue_split&&!pp.split){pp.split=1;const a0=Math.atan2(pp.vy,pp.vx);for(const s of[-.45,.45]){const a=a0+s,ox=m.x+Math.cos(a)*(m.r+.35),oy=m.y+Math.sin(a)*(m.r+.35);
      const c=rogue_proj(a,{type:'parrow',sp:14,life:.5,dmg:[pp.dmg[0]*.6,pp.dmg[1]*.6],r:.18},ox,oy);c.split=1}burst(m.x,m.y,6,'rgba(160,220,255,.9)',2,30,1,true,.3)}
  if(S.leg.rogue_twinHawk&&rnd()<.25){const h=rogue_hawkStats(Math.max(1,sl('hawkCompanion')||1));tele({kind:'circle',x:m.x,y:m.y,r:.8,t:.35,own:'p',dmg:[h.d[0]*2,h.d[1]*2],fx:'slam'});SFX('raven',.2)}}
function rogue_bulletHit(m,pp){const S=P.S;
  if(S.leg.rogue_ricochet&&!pp.ric){const ex=new Set([m]),n=rogue_near(m.x,m.y,5,ex);if(n){const a=Math.atan2(n.y-m.y,n.x-m.x),ox=m.x+Math.cos(a)*(m.r+.3),oy=m.y+Math.sin(a)*(m.r+.3);
      const c=rogue_proj(a,{type:'pbullet',sp:22,life:.4,dmg:[pp.dmg[0]*.7,pp.dmg[1]*.7],r:.16,hit:rogue_bulletHit},ox,oy);c.ric=1;flash(m.x,m.y,1.2,'255,230,160',.12);SFX('gun',.08)}}}

/* ---------- class ---------- */
CLASSES.rogue={id:'rogue',n:'Rogue',blurb:'Shadow-cloaked killer of blade, bow and blackpowder',
  res:'energy',base:{str:18,dex:32,vit:16,ene:14},
  starters:['quickStrike','throwingKnives','vanish'],specs:['daggers','bows','guns'],
  startBar:['quickStrike','throwingKnives','vanish',null,null,null],startSkills:{quickStrike:1,throwingKnives:1},
  startGear:{weapon:'Dagger',armor:'Shadow Leathers'},sprite:'rogue',
  moveName:'Shadow Roll',moveIcon:'roll',moveCd:1.0,
  move(){let v=null;try{v=typeof moveVec==='function'?moveVec():null}catch(e){v=null}if(!v||!(Math.abs(v.x)+Math.abs(v.y)))v=rogue_dir();const h=Math.hypot(v.x,v.y)||1,dx=v.x/h,dy=v.y/h;
    startDash(dx,dy,13,.22,{iframes:true});rogue_stealth(1);
    burst(P.x,P.y,14,'rgba(70,64,90,.75)',1.6,25,2.2,false,.6);burst(P.x,P.y,8,'rgba(170,130,255,.8)',1.4,20,1,true,.35);SFX('dash',.1);return true},
  sig:{n:'Shadow Cloaks',tiers:[
    {id:'dusk',n:'Dusk Cloak',lvl:1,desc:'+1 second to every stealth you gain and +3% critical strike chance.'},
    {id:'smoke',n:'Smoke Cloak',lvl:8,desc:'+40% movement speed while in stealth.'},
    {id:'nightveil',n:'Nightveil',lvl:15,desc:'+75% ambush damage from stealth.'},
    {id:'wraith',n:'Wraithcloak',lvl:22,desc:'20% chance to dodge attacks entirely.'},
    {id:'void',n:'Void Cloak',lvl:30,desc:'Kills restore 15 energy and cloak you in stealth for 1 second (once every 2s).'},
  ]},
  calc(s){const v=rogue_wv(),gun=v==='pistol'||v==='rifle';s.ambush=s.ambush||0;
    if(P.spec==='daggers'&&v==='dagger'){s.crit+=10;s.ambush+=50}
    if(P.spec==='bows'&&v==='bow')s.ias+=25;
    if(P.spec==='guns'&&gun)s.dmgP+=25;
    const e=P.spec==='bows'?sl('eagleEye',s):0;if(e)s.crit+=5+Math.round(e*.5);
    const sg=rogue_sig();if(sg==='dusk')s.crit+=3;else if(sg==='smoke'&&P.stealth>0)s.frw+=40;else if(sg==='nightveil')s.ambush+=75},
  onHit(m,d){try{rogue_poisonOn(m,d||0)}catch(e){}},
  onKill(m){try{const S=P.S;
    if(rogue_sig()==='void'){rogue_gain(15);if(rogue_voidCd<=0){rogue_voidCd=2;stealth(1);burst(P.x,P.y,12,'rgba(150,90,255,.85)',1.6,40,1,true,.4)}}
    if(S.leg.rogue_venom&&m&&m.st&&m.st.poison){const base=(m.max||30)*.12+(S.dmx||5);for(const o of G.mons)if(rogue_valid(o)&&Math.hypot(o.x-m.x,o.y-m.y)<2.2)applySt(o,'poison',base*.5,4);
      ring(m.x,m.y,2.2,'120,255,90',.45);burst(m.x,m.y,18,'rgba(120,255,80,.85)',2.2,40,1.3,true,.6)}}catch(e){}},
  onHurt(d){try{if((rogue_sig()==='wraith'||rogue_sig()==='void')&&rnd()<.2){rogue_txt(P,'dodge','#c8b0ff');burst(P.x,P.y,8,'rgba(170,140,255,.8)',1.6,30,1,true,.3);return 0}}catch(e){}},
  update(dt){try{if(rogue_voidCd>0)rogue_voidCd-=dt;
    const st=P.stealth>0;if(st!==rogue_wasStealth){rogue_wasStealth=st;if(rogue_sig()==='smoke')calc()}
    if(P.spec==='guns'&&rogue_gun()&&P.ammoMax&&P.ammo<=0){rogue_reloadT+=dt;if(rogue_reloadT>=.45){rogue_reloadT=0;reloadNow()}}else rogue_reloadT=0}catch(e){}},
};

/* ---------- specialties ---------- */
SPECS.daggers={n:'Daggers',cls:'rogue',title:'Assassin',c:'#c03a4a',desc:'Strike from the shadows with poisoned blades and deadly ambushes.',
  passive:'With a dagger: +10% critical strike chance and +50% ambush damage.',skills:['backstab','flurry','poisonBlades','shadowstep','fanOfBlades','deathMark']};
SPECS.bows={n:'Bows',cls:'rogue',title:'Ranger',c:'#6ab04a',desc:'Rain arrows from afar beside a loyal hunting hawk.',
  passive:'With a bow: +25% attack speed.',skills:['piercingShot','multishot','explosiveArrow','hawkCompanion','rainOfArrows','eagleEye']};
SPECS.guns={n:'Guns',cls:'rogue',title:'Gunslinger',c:'#d8a040',desc:'Pistols, muskets and blackpowder: brutal shots and smoke tricks.',
  passive:'With a gun: +25% damage, and reloads finish in under half a second.',skills:['quickdraw','blunderbuss','powderKeg','steadyAim','smokeBomb','deadeye']};

/* ---------- skills ---------- */
Object.assign(SK,{
 quickStrike:{n:'Quick Strike',cls:'rogue',tree:'starter',lv:1,ic:'rg_qstrike',cost:()=>0,repeat:true,
   desc:'A lightning-fast stab that builds energy. Every third strike in a row cuts deeper.',info:l=>`${rogue_pct(1.1+.1*l)}% weapon damage · +6 energy per hit · 3rd hit ×1.6`},
 throwingKnives:{n:'Throwing Knives',cls:'rogue',tree:'starter',lv:1,ic:'rg_knives',cost:()=>10,repeat:true,
   desc:'Hurl a fan of three knives.',info:l=>`3 knives · ${rogue_pct(.7+.09*l)}% weapon damage each`},
 vanish:{n:'Vanish',cls:'rogue',tree:'starter',lv:3,ic:'rg_vanish',cost:()=>25,cd:l=>Math.max(5,12-.35*l),
   desc:'Melt into the shadows. Enemies lose track of you and your next hit is an ambush.',info:l=>`${(2.5+.1*l).toFixed(1)}s stealth · cooldown ${Math.max(5,12-.35*l).toFixed(1)}s`},
 backstab:{n:'Backstab',cls:'rogue',tree:'daggers',ic:'rg_backstab',cost:()=>24,cd:()=>1.2,
   desc:'A brutal stab. Deals 50% more from stealth or against stunned, blinded or fleeing enemies.',info:l=>`${rogue_pct(2.4+.3*l)}% weapon damage · ×1.5 when unseen`},
 flurry:{n:'Flurry',cls:'rogue',tree:'daggers',ic:'rg_flurry',cost:()=>14,repeat:true,
   desc:'Carve your target with four rapid strikes.',info:l=>`4 hits · ${rogue_pct(.4+.05*l)}% weapon damage each`},
 poisonBlades:{n:'Poison Blades',cls:'rogue',tree:'daggers',ic:'rg_poison',cost:()=>25,cd:()=>1,
   desc:'Coat your weapons in venom: every hit poisons the enemy.',info:l=>`${20+l}s · poison deals ${25+5*l}% of hit damage per second for 4s`},
 shadowstep:{n:'Shadowstep',cls:'rogue',tree:'daggers',ic:'rg_step',cost:()=>20,cd:l=>Math.max(1.5,4-.12*l),
   desc:'Step through the shadows behind your target and strike it with an ambush.',info:l=>`${rogue_pct(1.6+.2*l)}% weapon damage ambush · cooldown ${Math.max(1.5,4-.12*l).toFixed(1)}s`},
 fanOfBlades:{n:'Fan of Blades',cls:'rogue',tree:'daggers',ic:'rg_fan',cost:()=>30,cd:()=>.8,
   desc:'Spin and release a storm of knives in every direction.',info:l=>`${12+Math.floor(l/3)} knives · ${rogue_pct(.7+.09*l)}% weapon damage each`},
 deathMark:{n:'Death Mark',cls:'rogue',tree:'daggers',ic:'rg_mark',cost:()=>45,cd:()=>12,
   desc:'Mark an enemy for death. After 3 seconds the mark detonates, dealing a share of all damage it took plus a massive strike. If it dies early, the mark bursts onto nearby foes.',
   info:l=>`${50+2*l}% of damage taken + ${rogue_pct(3+.35*l)}% weapon damage`},
 piercingShot:{n:'Piercing Shot',cls:'rogue',tree:'bows',ic:'rg_pierce',cost:()=>14,repeat:true,
   desc:'Loose a heavy arrow that tears through every enemy in a line.',info:l=>`${rogue_pct(1.6+.2*l)}% weapon damage · pierces all`},
 multishot:{n:'Multishot',cls:'rogue',tree:'bows',ic:'rg_multi',cost:()=>20,repeat:true,
   desc:'Fire a wide fan of arrows.',info:l=>`${5+Math.min(2,Math.floor(l/7))} arrows · ${rogue_pct(.6+.08*l)}% weapon damage each`},
 explosiveArrow:{n:'Explosive Arrow',cls:'rogue',tree:'bows',ic:'rg_explo',cost:()=>22,repeat:true,
   desc:'An arrow packed with blackpowder that explodes on impact.',info:l=>`${rogue_pct(1+.12*l)}% weapon damage + ${rogue_pct(.9+.14*l)}% blast · radius ${(1.8+.04*l).toFixed(1)}`},
 hawkCompanion:{n:'Hawk Companion',cls:'rogue',tree:'bows',ic:'rg_hawk',cost:()=>30,cd:()=>1,
   desc:'Call a hunting hawk that stays at your side, diving at your enemies. Recast to call a fresh hawk.',info:l=>{const h=rogue_hawkStats(l);return`${h.hp} life · ${h.d[0]}-${h.d[1]} damage`}},
 rainOfArrows:{n:'Rain of Arrows',cls:'rogue',tree:'bows',ic:'rg_rain',cost:()=>40,cd:()=>6,
   desc:'Darken the sky: a hail of arrows falls on the target area.',info:l=>`${20+l} arrows over 1.6s · ${rogue_pct(.55+.07*l)}% weapon damage each · radius ${(2.4+.03*l).toFixed(1)}`},
 eagleEye:{n:'Eagle Eye',cls:'rogue',tree:'bows',ic:'rg_eagle',passive:1,
   desc:'Passive. Your skill arrows fly farther, hit harder and pierce one extra enemy.',info:l=>`+${5+Math.round(l*.5)}% critical chance · +${l}% arrow damage · +40% arrow range · pierce 1`},
 quickdraw:{n:'Quickdraw',cls:'rogue',tree:'guns',ic:'rg_qdraw',cost:()=>12,cd:()=>.9,repeat:true,
   desc:'Fan the hammer for a lightning double-tap, then instantly reload.',info:l=>`2 shots · ${rogue_pct(1.1+.14*l)}% weapon damage each · instant reload`},
 blunderbuss:{n:'Blunderbuss Blast',cls:'rogue',tree:'guns',ic:'rg_blunder',cost:()=>24,cd:()=>1.2,
   desc:'Dump every loaded round into a point-blank cone of shot that hurls enemies back. Each round spent adds pellets and damage.',
   info:l=>`${rogue_pct(.5+.06*l)}% weapon damage per pellet · 6 pellets +2 per round · +25% per round`},
 powderKeg:{n:'Powder Keg',cls:'rogue',tree:'guns',ic:'rg_keg',cost:()=>28,cd:()=>1,
   desc:'Lob a lit powder keg that explodes where it lands.',info:l=>`${rogue_pct(1.8+.25*l)}% weapon damage · radius ${(2+.04*l).toFixed(1)}`},
 steadyAim:{n:'Steady Aim',cls:'rogue',tree:'guns',ic:'rg_aim',cost:()=>32,cd:()=>1.5,
   desc:'Brace, aim, and fire a devastating round that pierces every enemy. Spends all loaded rounds for +20% damage each; rifles hit 30% harder.',
   info:l=>`${rogue_pct(2.8+.32*l)}% weapon damage · pierces`},
 smokeBomb:{n:'Smoke Bomb',cls:'rogue',tree:'guns',ic:'rg_smoke',cost:()=>35,cd:()=>14,
   desc:'Burst a cloud of black smoke. Inside it you stay hidden and every shot is an ambush; enemies inside are blinded.',info:l=>`${(5+.15*l).toFixed(1)}s · radius 2.6`},
 deadeye:{n:'Deadeye',cls:'rogue',tree:'guns',ic:'rg_deadeye',cost:()=>50,cd:()=>10,
   desc:'A perfect shot that executes enemies below 25% life, then chains to the next target.',info:l=>`${rogue_pct(3.2+.35*l)}% weapon damage · ${3+Math.floor(l/5)} chained shots · executes below 25%`},
});
BUFFN.rogue_poison='Poison Blades';

/* ---------- melee handlers ---------- */
MELEE.quickStrike=(m,l)=>{if(!rogue_valid(m))return;rogue_combo=(rogue_combo%3)+1;const third=rogue_combo===3,d=weaponHit(m,(1.1+.1*l)*(third?1.6:1));rogue_gain(third?9:6);
  burst(m.x,m.y,third?10:5,'rgba(255,240,220,.9)',2.2,30,1,true,.25);if(third){hitStop=Math.max(hitStop,.04);ring(m.x,m.y,.8,'255,220,200',.2)}SFX('swing',.04);knock(m,P,.1);return d};
MELEE.backstab=(m,l)=>{if(!rogue_valid(m))return;const unseen=P.stealth>0||(m.stun||0)>0||(m.st&&((m.st.blind||0)>0||(m.st.fear||0)>0));
  const d=weaponHit(m,(2.4+.3*l)*(unseen?1.5:1));
  burst(m.x,m.y,unseen?22:12,'rgba(255,60,80,.95)',2.8,40,1.2,true,.45);flash(m.x,m.y,2,'255,70,90',.25);hitStop=Math.max(hitStop,unseen?.09:.05);shake=Math.max(shake,unseen?.22:.12);SFX('heavy',.05);
  if(unseen)rogue_txt(m,'BACKSTAB','#ff6070');
  if(m.dead&&P.S.leg.rogue_shadowfang){stealth(2);rogue_gain(20)}return d};
MELEE.flurry=(m,l)=>{if(!rogue_valid(m))return;const mult=.4+.05*l;weaponHit(m,mult);burst(m.x,m.y,4,'rgba(255,230,230,.9)',2,20,1,true,.2);SFX('swing',.02);
  G.spells.push({k:'rogue_seq',m,n:3,gap:.07,t:.07,mult});return 1};

/* ---------- casts ---------- */
Object.assign(CAST,{
 quickStrike(l,aim,tm,src){return meleeSkill('quickStrike',tm,src)},
 backstab(l,aim,tm,src){return meleeSkill('backstab',tm,src)},
 flurry(l,aim,tm,src){return meleeSkill('flurry',tm,src)},
 throwingKnives(l,aim){const amb=P.stealth>0,a0=rogue_ang(aim),dm=wdmg(.7+.09*l);rogue_face(aim);
   for(let i=-1;i<=1;i++)rogue_proj(a0+i*.14,{type:'knife',sp:12.5,life:.62,dmg:dm,r:.2,amb:amb&&i===0});
   SFX('swing',.04);SFX('arrow',.05);if(amb)rogue_breakStealth();return .32},
 vanish(l){rogue_stealth(2.5+.1*l);burst(P.x,P.y,26,'rgba(60,56,80,.8)',2.4,40,2.6,false,.9);burst(P.x,P.y,14,'rgba(170,130,255,.85)',2,50,1,true,.5);
   ring(P.x,P.y,1.6,'160,120,255',.4);flash(P.x,P.y,2.5,'120,90,200',.3);SFX('wind',.1);return .25},
 poisonBlades(l){P.buffs.rogue_poison={t:20+l,l};calc();burst(P.x,P.y,20,'rgba(120,255,80,.9)',2,50,1,true,.6);ring(P.x,P.y,1.4,'120,255,90',.4);SFX('heal',.1);return .3},
 shadowstep(l,aim,tm){const m=rogue_target(tm,8);
   if(!m){const a=rogue_ang(aim),x=P.x+Math.cos(a)*4,y=P.y+Math.sin(a)*4;burst(P.x,P.y,14,'rgba(60,50,90,.8)',1.6,30,2,false,.5);blinkTo(x,y);rogue_stealth(1);
     burst(P.x,P.y,14,'rgba(170,130,255,.85)',2,40,1,true,.4);SFX('dash',.1);return .25}
   const dx=m.x-P.x,dy=m.y-P.y,d=Math.hypot(dx,dy)||1,bx=m.x+dx/d*(m.r+.55),by=m.y+dy/d*(m.r+.55);
   burst(P.x,P.y,16,'rgba(60,50,90,.8)',1.8,30,2,false,.5);flash(P.x,P.y,2,'140,100,255',.2);blinkTo(bx,by);faceTo(P,m);P.swing=.2;
   stealth(.4);const dmg=weaponHit(m,1.6+.2*l);burst(m.x,m.y,18,'rgba(190,120,255,.9)',2.6,40,1.1,true,.4);flash(m.x,m.y,2.2,'170,110,255',.25);
   hitStop=Math.max(hitStop,.06);shake=Math.max(shake,.15);SFX('dash',.05);SFX('heavy',.05);
   if(m.dead&&P.S.leg.rogue_shadowfang){stealth(2);rogue_gain(20)}return .3},
 fanOfBlades(l){const n=12+Math.floor(l/3),dm=wdmg(.7+.09*l),amb=P.stealth>0,o=rnd()*6.28;P.swing=.2;
   for(let i=0;i<n;i++)rogue_proj(o+i/n*6.283,{type:'knife',sp:11,life:.55,dmg:dm,r:.2,amb});
   ring(P.x,P.y,2.2,'230,230,255',.3);burst(P.x,P.y,16,'rgba(230,230,255,.9)',3,30,1,true,.3);SFX('swing',.02);SFX('arrow',.04);shake=Math.max(shake,.08);if(amb)rogue_breakStealth();return .35},
 deathMark(l,aim,tm){const m=rogue_target(tm,9);if(!m)return 0;faceTo(P,m);P.swing=.2;
   G.spells.push({k:'rogue_mark',m,hp0:m.hp,t:3,max:3,l,x:m.x,y:m.y});
   ring(m.x,m.y,1.4,'255,40,60',.5);flash(m.x,m.y,2.5,'255,40,60',.4);burst(m.x,m.y,16,'rgba(255,40,70,.9)',2,60,1,true,.6);SFX('bossroar',.5);hitStop=Math.max(hitStop,.05);return .35},
 piercingShot(l,aim){const amb=P.stealth>0,a=rogue_ang(aim),e=rogue_eagle();rogue_face(aim);
   rogue_proj(a,{type:'parrow',sp:17,life:.7*(e?1.4:1),dmg:rogue_arrowDmg(1.6+.2*l),r:.24,pierce:1,amb,hit:rogue_arrowHit});
   SFX('arrow',.04);flash(P.x,P.y,1.2,'230,240,255',.1);if(amb)rogue_breakStealth();return .38},
 multishot(l,aim){const amb=P.stealth>0,a0=rogue_ang(aim),n=5+Math.min(2,Math.floor(l/7)),e=rogue_eagle(),dm=rogue_arrowDmg(.6+.08*l);rogue_face(aim);
   for(let i=0;i<n;i++)rogue_proj(a0+(i-(n-1)/2)*.16,{type:'parrow',sp:14,life:.65*(e?1.4:1),dmg:dm,r:.2,pierce:e?1:0,maxHits:e?2:0,amb:amb&&i===(n-1)>>1,hit:rogue_arrowHit});
   SFX('arrow',.03);if(amb)rogue_breakStealth();return .4},
 explosiveArrow(l,aim){const amb=P.stealth>0,a=rogue_ang(aim),e=rogue_eagle(),bl=rogue_arrowDmg(.9+.14*l),r=1.8+.04*l;rogue_face(aim);
   rogue_proj(a,{type:'parrow',sp:14,life:.7*(e?1.4:1),dmg:rogue_arrowDmg(1+.12*l),r:.22,amb,col:'255,170,80',hit:(m,pp)=>{explodeAt(m.x,m.y,r,bl,'p');rogue_arrowHit(m,pp)}});
   SFX('arrow',.04);if(amb)rogue_breakStealth();return .42},
 hawkCompanion(l){if(G.town)return 0;const n=P.S.leg.rogue_twinHawk?2:1;P.pets=P.pets.filter(p=>p.kind!=='hawk');const h=rogue_hawkStats(l);
   for(let i=0;i<n;i++){const x=P.x+rf(-.6,.6),y=P.y+rf(-.6,.6),p=mkPet('hawk',x,y,h.hp,h.d,6.5,.2);p.ai='flyer';p.spr='rogue_hawk';p.keep=true;p.cdm=.9;p.col='255,220,160';P.pets.push(p);
     burst(x,y,14,'#a8703a',1.6,70,1.2,false,.6);burst(x,y,8,'rgba(255,230,170,.9)',1.4,60,1,true,.4)}
   SFX('raven',.1);return .4},
 rainOfArrows(l,aim){const p=rogue_pt(aim),d=Math.hypot(p.x-P.x,p.y-P.y),a=rogue_ang(p),R=Math.min(d,9),x=P.x+Math.cos(a)*R,y=P.y+Math.sin(a)*R;rogue_face(p);
   G.spells.push({k:'rogue_rain',x,y,r:2.4+.03*l,n:20+l,t:1.6,acc:0,dmg:rogue_arrowDmg(.55+.07*l),arrows:[]});
   burst(P.x,P.y,12,'rgba(255,240,210,.9)',.6,140,1,true,.45);P.swing=.2;
   ring(x,y,2.4+.03*l,'255,230,180',.6);SFX('arrow',.02);SFX('wind',.2);return .45},
 quickdraw(l,aim){const amb=P.stealth>0,a=rogue_ang(aim),n=P.S.leg.rogue_ricochet?4:2,dm=rogue_gunDmg(1.1+.14*l);rogue_face(aim);
   for(let i=0;i<n;i++)rogue_proj(a+(i-(n-1)/2)*.045+rf(-.02,.02),{type:'pbullet',sp:20,life:.5,dmg:dm,r:.18,amb:amb&&i===0,hit:rogue_bulletHit},P.x+Math.cos(a)*(.4+i*.25),P.y+Math.sin(a)*(.4+i*.25));
   if(rogue_gun())reloadNow();flash(P.x,P.y,2,'255,220,150',.12);shake=Math.max(shake,.08);SFX('gun',.02);if(amb)rogue_breakStealth();return .3},
 blunderbuss(l,aim){const amb=P.stealth>0,a0=rogue_ang(aim),g=rogue_gun();let ammo=0;if(g&&P.ammoMax){ammo=Math.max(0,P.ammo||0);P.ammo=0}
   const n=6+2*ammo,dm=rogue_gunDmg((.5+.06*l)*(1+.25*ammo));rogue_face(aim);
   for(let i=0;i<n;i++)rogue_proj(a0+rf(-.45,.45),{type:'pbullet',sp:rf(14,18),life:.24,dmg:dm,r:.2,amb:amb&&i===0,hit:(m)=>knock(m,P,.55)});
   const cx=P.x+Math.cos(a0)*1.2,cy=P.y+Math.sin(a0)*1.2;flash(cx,cy,3,'255,200,120',.18);burst(cx,cy,18,'rgba(255,190,90,.9)',3.5,30,1,true,.3);burst(cx,cy,12,'rgba(90,86,90,.7)',2,30,2.4,false,.8);
   shake=Math.max(shake,.22+.04*ammo);hitStop=Math.max(hitStop,.04);SFX('gun',.02);SFX('boom',.05);if(amb)rogue_breakStealth();return .45},
 powderKeg(l,aim){const p=rogue_pt(aim),a=rogue_ang(p),R=Math.min(Math.hypot(p.x-P.x,p.y-P.y),8),dm=rogue_gunDmg(1.8+.25*l),r=2+.04*l;rogue_face(p);
   const tx=P.x+Math.cos(a)*R,ty=P.y+Math.sin(a)*R,list=P.S.leg.rogue_bigbang?[[0,0],[-1,1.4],[1,1.4]]:[[0,0]];
   for(const[s,k]of list){const ox=-Math.sin(a)*s*k,oy=Math.cos(a)*s*k;G.spells.push({k:'rogue_keg',sx:P.x,sy:P.y,tx:tx+ox,ty:ty+oy,t:0,dur:.55+Math.abs(s)*.08,dmg:dm,r:list.length>1?r*.85:r})}
   SFX('swing',.05);SFX('fuse',.1);return .4},
 steadyAim(l,aim){const a=rogue_ang(aim),g=rogue_gun();let ammo=0;if(g&&P.ammoMax){ammo=Math.max(0,P.ammo||0);P.ammo=0}
   const mult=(2.8+.32*l)*(1+.2*ammo)*(g==='rifle'?1.3:1);rogue_face(aim);
   G.spells.push({k:'rogue_aim',a,t:.45,max:.45,mult,amb:P.stealth>0});SFX('fuse',.1);return .55},
 smokeBomb(l){const t=5+.15*l;G.spells.push({k:'rogue_smoke',x:P.x,y:P.y,r:2.6,t,max:t,acc:0});
   rogue_stealth(1);burst(P.x,P.y,40,'rgba(60,58,70,.8)',3.2,40,3,false,1.2);ring(P.x,P.y,2.6,'150,140,170',.5);flash(P.x,P.y,3,'200,190,220',.2);shake=Math.max(shake,.12);SFX('boom',.05);SFX('wind',.1);return .3},
 deadeye(l,aim,tm){const m=rogue_target(tm,11),dm=rogue_gunDmg(3.2+.35*l),n=3+Math.floor(l/5);rogue_face(m||aim);
   if(!m){const a=rogue_ang(aim);rogue_proj(a,{type:'pbullet',sp:26,life:.5,dmg:dm,r:.24,pierce:1,col:'255,220,120'});flash(P.x,P.y,2.4,'255,220,140',.15);SFX('gun',.02);shake=Math.max(shake,.15);return .45}
   G.spells.push({k:'rogue_deadeye',cur:m,fx:P.x,fy:P.y,n:n+1,t:0,dmg:dm,hit:new Set(),segs:[]});
   rogue_breakStealth();shake=Math.max(shake,.35);hitStop=Math.max(hitStop,.1);flash(P.x,P.y,3,'255,220,140',.25);SFX('gun',.01);return .5},
});

/* ---------- persistent effects ---------- */
SPELLS.rogue_seq={upd(s,dt){s.t-=dt;if(s.t>0)return;if(!rogue_valid(s.m)||s.n<=0){s.done=true;return}
   weaponHit(s.m,s.mult);burst(s.m.x,s.m.y,5,'rgba(255,220,220,.9)',2.2,25,1,true,.2);SFX('swing',.02);s.n--;s.t=s.gap;if(s.n<=0)s.done=true},draw(){}};
SPELLS.rogue_mark={upd(s,dt){const m=s.m,l=s.l;
   if(!m||m.dead){const got=Math.max(0,s.hp0)*(.5+.02*l)*.5;s.done=true;
     for(const o of G.mons)if(rogue_valid(o)&&Math.hypot(o.x-s.x,o.y-s.y)<2.6)dmgMon(o,got,'phys',true);
     ring(s.x,s.y,2.6,'255,40,60',.5);flash(s.x,s.y,4,'255,40,60',.4);burst(s.x,s.y,30,'rgba(255,40,70,.9)',3.5,70,1.2,true,.7);shake=Math.max(shake,.3);SFX('explode',.05);
     if(P.S.leg.rogue_shadowfang){stealth(2);rogue_gain(20)}return}
   s.x=m.x;s.y=m.y;s.t-=dt;if(s.t>0)return;s.done=true;
   const taken=Math.max(0,s.hp0-m.hp);dmgMon(m,taken*(.5+.02*l),'phys',true);if(!m.dead)weaponHit(m,3+.35*l);
   hitStop=Math.max(hitStop,.14);shake=Math.max(shake,.55);flash(m.x,m.y,6,'255,40,60',.6);ring(m.x,m.y,2.4,'255,60,80',.5);ring(m.x,m.y,1.2,'255,200,200',.3);
   burst(m.x,m.y,40,'rgba(255,40,70,.95)',4.5,90,1.4,true,.9);burst(m.x,m.y,20,'#3a0810',3,60,1.6,false,.8);SFX('explode',.02);SFX('heavy',.02);
   if(m.dead&&P.S.leg.rogue_shadowfang){stealth(2);rogue_gain(20)}},
 draw(s,time){if(!s.m||s.m.dead)return;const[sx,sy]=toS(s.m.x,s.m.y),p=1-s.t/s.max,y=sy-(s.m.t&&s.m.t.bx?s.m.t.bx[1]*(s.m.sz||1):50)-14,pulse=.6+.4*Math.sin(time*(6+p*18));
   glowAt(sx,y,14+p*10,`rgba(255,30,60,${.35+.3*pulse})`);C.save();C.translate(sx,y);C.rotate(time*2);C.strokeStyle=`rgba(255,80,100,${.7+.3*pulse})`;C.lineWidth=1.6;
   C.beginPath();C.arc(0,0,7,0,6.283);C.moveTo(-10,0);C.lineTo(10,0);C.moveTo(0,-10);C.lineTo(0,10);C.stroke();C.restore();ringAt(sx,sy,18+p*10,`rgba(255,40,60,${.3+.4*p})`,1.6)}};
SPELLS.rogue_rain={upd(s,dt){s.t-=dt;s.acc+=dt;const rate=1.6/s.n;
   while(s.acc>=rate&&s.n>0){s.acc-=rate;s.n--;const a=rnd()*6.283,rr=Math.sqrt(rnd())*s.r;s.arrows.push({x:s.x+Math.cos(a)*rr,y:s.y+Math.sin(a)*rr,z:90})}
   for(const ar of s.arrows){ar.z-=dt*420;if(ar.z<=0&&!ar.hit){ar.hit=1;
     for(const m of G.mons)if(rogue_valid(m)&&Math.hypot(m.x-ar.x,m.y-ar.y)<.55+m.r){const d=rf(s.dmg[0],s.dmg[1]);dmgMon(m,d,'phys');rogue_poisonOn(m,d)}
     burst(ar.x,ar.y,3,'#8a7a62',1.2,20,1,false,.3);SFX('spike',.05)}}
   s.arrows=s.arrows.filter(a=>a.z>-20);if(s.n<=0&&!s.arrows.length)s.done=true},
 draw(s){const[cx,cy]=toS(s.x,s.y),[ex]=toS(s.x+s.r,s.y),rad=Math.abs(ex-cx)*1.15;ringAt(cx,cy,rad,'rgba(255,230,180,.35)',1.5);
   C.strokeStyle='rgba(255,240,210,.85)';C.lineWidth=1.4;C.beginPath();for(const a of s.arrows){if(a.z<0)continue;const[sx,sy]=toS(a.x,a.y);C.moveTo(sx+5,sy-a.z-16);C.lineTo(sx,sy-a.z)}C.stroke()}};
SPELLS.rogue_keg={upd(s,dt){s.t+=dt;if(rnd()<.6){const p=Math.min(1,s.t/s.dur);burst(s.sx+(s.tx-s.sx)*p,s.sy+(s.ty-s.sy)*p,1,'rgba(255,200,90,.9)',.4,10,.8,true,.25)}
   if(s.t>=s.dur){s.done=true;explodeAt(s.tx,s.ty,s.r,s.dmg,'p');for(const m of G.mons)if(rogue_valid(m)&&Math.hypot(m.x-s.tx,m.y-s.ty)<s.r+m.r)knock(m,{x:s.tx,y:s.ty},.8);
     burst(s.tx,s.ty,16,'rgba(70,64,60,.75)',2.4,40,2.6,false,1);shake=Math.max(shake,.25);breakBarrels(s.tx,s.ty,s.r)}},
 draw(s,time){const p=Math.min(1,s.t/s.dur),x=s.sx+(s.tx-s.sx)*p,y=s.sy+(s.ty-s.sy)*p,[sx,sy]=toS(x,y),h=Math.sin(Math.PI*p)*60+14;
   glowAt(sx,sy-h,12,'rgba(255,150,60,.55)');glowAt(sx+3,sy-h-7,6+3*Math.sin(time*40),'rgba(255,240,160,.95)');
   const[ex,ey]=toS(s.tx,s.ty),[rx]=toS(s.tx+s.r,s.ty);ringAt(ex,ey,Math.abs(rx-ex)*1.1,`rgba(255,140,60,${.25+.35*p})`,1.6)}};
SPELLS.rogue_aim={upd(s,dt){s.t-=dt;if(s.t>0)return;s.done=true;const dm=wdmg(s.mult),amb=s.amb||P.stealth>0,a=s.a;
   rogue_proj(a,{type:'pbullet',sp:28,life:.5,dmg:dm,r:.28,pierce:1,amb,col:'255,230,150',hit:(m)=>{knock(m,P,.4);if(P.S.leg.rogue_bigbang)explodeAt(m.x,m.y,1.6,[dm[0]*.5,dm[1]*.5],'p')}});
   if(amb)rogue_breakStealth();flash(P.x+Math.cos(a)*.8,P.y+Math.sin(a)*.8,3,'255,220,150',.2);burst(P.x+Math.cos(a)*.8,P.y+Math.sin(a)*.8,14,'rgba(255,210,120,.9)',3,30,1,true,.3);
   shake=Math.max(shake,.3);hitStop=Math.max(hitStop,.06);SFX('gun',.01);SFX('explode',.1)},
 draw(s,time){const p=1-s.t/s.max,[sx,sy]=toS(P.x,P.y),[ex,ey]=toS(P.x+Math.cos(s.a)*10,P.y+Math.sin(s.a)*10);
   C.strokeStyle=`rgba(255,${200-120*p|0},${120-100*p|0},${.25+.6*p})`;C.lineWidth=.8+p*1.6;C.beginPath();C.moveTo(sx,sy-30);C.lineTo(ex,ey-30);C.stroke();glowAt(sx,sy-30,8+p*10,`rgba(255,220,140,${.4+.5*p})`)}};
SPELLS.rogue_smoke={upd(s,dt){s.t-=dt;s.acc+=dt;if(s.t<=0){s.done=true;return}
   if(Math.hypot(P.x-s.x,P.y-s.y)<s.r&&(P.stealth||0)<.3)stealth(.35);
   if(s.acc>=.25){s.acc=0;for(const m of G.mons)if(rogue_valid(m)&&Math.hypot(m.x-s.x,m.y-s.y)<s.r+m.r)applySt(m,'blind',0,.6)}
   if(rnd()<.7){const a=rnd()*6.283,rr=Math.sqrt(rnd())*s.r;burst(s.x+Math.cos(a)*rr,s.y+Math.sin(a)*rr,1,'rgba(64,60,74,.55)',.3,12,3.2,false,1.4)}},
 draw(s,time){const[cx,cy]=toS(s.x,s.y),[ex]=toS(s.x+s.r,s.y),R=Math.abs(ex-cx)*1.2,f=Math.min(1,s.t/.6,(s.max-s.t)/.3+.2);
   for(let k=0;k<5;k++){const a=time*.6+k*1.26;glowAt(cx+Math.cos(a)*R*.45,cy+Math.sin(a)*R*.22-10,R*.55,`rgba(120,110,150,${.12*f})`)}ringAt(cx,cy,R,`rgba(150,140,180,${.25*f})`,1.2)}};
SPELLS.rogue_deadeye={upd(s,dt){for(const g of s.segs)g.l-=dt;s.segs=s.segs.filter(g=>g.l>0);s.t-=dt;
   if(s.t>0)return;if(s.n<=0||!rogue_valid(s.cur)){if(!s.segs.length)s.done=true;s.n=0;return}
   const m=s.cur,mx=m.max||m.hp;s.hit.add(m);s.segs.push({x1:s.fx,y1:s.fy,x2:m.x,y2:m.y,l:.35});
   if(m.kind!=='B'&&m.hp<=mx*.25){dmgMon(m,m.hp+1,'phys',true);rogue_txt(m,'EXECUTED','#ffd060');ring(m.x,m.y,1.6,'255,210,120',.4);burst(m.x,m.y,24,'rgba(255,210,120,.95)',3.5,60,1.2,true,.6);SFX('explode',.03)}
   else{const d=rf(s.dmg[0],s.dmg[1])*(m.hp<=mx*.25?2:1)*(1+(P.S.critC||0)/200);dmgMon(m,d,'phys',true);rogue_poisonOn(m,d);burst(m.x,m.y,14,'rgba(255,230,160,.95)',3,40,1,true,.4)}
   flash(m.x,m.y,2.4,'255,220,140',.2);hitStop=Math.max(hitStop,.05);shake=Math.max(shake,.2);SFX('gun',.01);
   s.fx=m.x;s.fy=m.y;s.n--;s.t=.13;let nx=null,bd=6;for(const o of G.mons){if(!rogue_valid(o)||s.hit.has(o))continue;const d=Math.hypot(o.x-m.x,o.y-m.y);if(d<bd&&clearLine(m,o,.05)){bd=d;nx=o}}s.cur=nx;if(!nx)s.n=0},
 draw(s){for(const g of s.segs){const[a,b]=toS(g.x1,g.y1),[c,d]=toS(g.x2,g.y2),al=Math.min(1,g.l/.35);
   C.strokeStyle=`rgba(255,220,140,${al})`;C.lineWidth=2.4*al+.5;C.beginPath();C.moveTo(a,b-26);C.lineTo(c,d-26);C.stroke();glowAt(c,d-26,16*al,`rgba(255,200,100,${.7*al})`)}}};

/* ---------- bases, legendaries, mod text ---------- */
BASES.push(
 {n:'Stiletto',t:'weapon',w:1,h:2,d:[4,11],l:9,ic:'dagger',v:'dagger',col:'#d8dce8',sock:1,cls:'rogue'},
 {n:'Duelist Pistol',t:'weapon',w:1,h:2,d:[8,19],l:14,ic:'pistol',v:'pistol',col:'#3a3a44',sock:1,rng:'bullet',cls:'rogue'},
 {n:'Shadow Leathers',t:'armor',w:2,h:3,a:[7,10],l:1,ic:'armor',v:'light',col:'#4a4252',sock:3,cls:'rogue'},
 {n:'Night Hood',t:'helm',w:2,h:2,a:[4,7],l:3,ic:'helm',v:'cap',col:'#3a3348',sock:2,cls:'rogue'},
);
LEGEND.push(
 {n:"Widow's Kiss",b:'Rune Dagger',spec:'daggers',cls:'rogue',l:18,m:[['tree_daggers',3],['ed',170],['crit',8],['dex',15]],fx:'rogue_venom',desc:'Poison Blades is always active. Poisoned enemies burst into a toxic cloud when they die, poisoning foes around them.'},
 {n:'Shadowfang',b:'Stiletto',spec:'daggers',cls:'rogue',l:10,m:[['tree_daggers',2],['ed',150],['ambush',60],['ias',15]],fx:'rogue_shadowfang',desc:'Killing an enemy with Backstab, Shadowstep or Death Mark cloaks you in stealth for 2 seconds and restores 20 energy.'},
 {n:'Stormstring',b:'Long Bow',spec:'bows',cls:'rogue',l:14,m:[['tree_bows',3],['ed',180],['ias',20],['dex',15]],fx:'rogue_split',desc:'Piercing Shot, Multishot and Explosive Arrow split into two more arrows on their first hit.'},
 {n:"Skyhunter's Talon",b:'Hunting Bow',spec:'bows',cls:'rogue',l:10,m:[['tree_bows',3],['ed',140],['petPct',40],['crit',6]],fx:'rogue_twinHawk',desc:'Hawk Companion calls two hawks, and your skill arrows have a 25% chance to call a hawk dive onto their target.'},
 {n:'Thunderclap Pair',b:'Duelist Pistol',spec:'guns',cls:'rogue',l:14,m:[['tree_guns',3],['ed',170],['crit',8],['dmax',8]],fx:'rogue_ricochet',desc:'Quickdraw fires four shots, and bullets from your skills ricochet to a second enemy.'},
 {n:'The Grand Powderhorn',b:'Musket',spec:'guns',cls:'rogue',l:17,m:[['tree_guns',3],['ed',200],['fire',12],['life',40]],fx:'rogue_bigbang',desc:'Powder Keg splits into three kegs, and Steady Aim detonates on every enemy it pierces.'},
);
MODTXT.tree_daggers=v=>`+${v} to Assassin Skills`;MODTXT.tree_bows=v=>`+${v} to Ranger Skills`;MODTXT.tree_guns=v=>`+${v} to Gunslinger Skills`;
if(!MODTXT.ambush)MODTXT.ambush=v=>`+${v}% Ambush Damage`;

/* ---------- sprites ---------- */
SPR.rogue=function(t,mv,sw,ex){ex=ex||{};const lk=ex.lk||{};
  const w=mv?Math.sin(t*13):0,bob=mv?Math.abs(Math.cos(t*13))*1.3:Math.sin(t*2.2)*.5,lu=Math.max(0,Math.min(1,(sw||0)/.2));C.translate(mv?1.2:0,-bob);
  const ac=lk.armor?lk.armor.c:'#4a4252',hc=lk.helm?lk.helm.c:'#2e2838',trim={daggers:'#c03a4a',bows:'#6ab04a',guns:'#d8a040'}[ex.spec]||'#7a6a9a';
  const bootC=lk.boots||'#2a2026',glv=lk.gloves||'#2e2630',strap='#1a1418',brass='#d8b050';
  const wp=lk.wpn,v=wp?wp.v:null,off=lk.off,dual=!!(off&&off.wpn),gun=v==='pistol'||v==='rifle'||(dual&&(off.v==='pistol'||off.v==='rifle'));
  /* cape */
  const cf=Math.sin(t*(mv?10:2))*(mv?2.5:1),trail=mv?5:0;
  if(!lk.cape)PG([-6,-47,3,-47,-1,-15,-9-trail+cf,-11,-14-trail+cf,-17,-11-trail,-30],shade(hc,.75),shade(hc,.25));
  if(!lk.cape)L([-1,-15,-9-trail+cf,-11,-14-trail+cf,-17],1.2,trim);
  /* back leg */
  L([-2,-18,-2-w*6,-1],4,shade(ac,.28));L([-2-w*4.6,-8,-2-w*6,-2],4.6,shade(bootC,.75));E(-2-w*6+1,-1.4,3.4,1.9,shade(bootC,.8),shade(bootC,.3));
  /* back arm (+ off-hand weapon) */
  const lu2=dual&&lu>0?Math.sin(lu*Math.PI):0;
  C.save();C.translate(-5,-40);const ba=v==='bow'||v==='rifle'?-.9:dual?(off.v==='pistol'||off.v==='rifle'?-1.0-lu2*.2:.3-lu2*1.5):(mv?-w*.4:0)+.15;C.rotate(ba);
  L([0,0,-1,10],3.4,shade(ac,.45));E(-1,10.5,2.2,2.2,glv);
  if(dual){C.translate(-1,11);if(off.v==='pistol'||off.v==='rifle'){C.rotate(-ba-lu2*.35);drawWpn(off.v,off.c,off.g,t)}else drawWpn(off.v,off.c,off.g,t)}
  C.restore();
  /* front leg */
  L([2,-18,2+w*6,-1],4.2,shade(ac,.38));L([2+w*4.6,-8,2+w*6,-2],4.8,bootC);E(2+w*6+1,-1.4,3.6,2,shade(bootC,1.05),shade(bootC,.35));L([2+w*4.8,-7.5,2+w*5.2,-6],1,brass);
  /* torso: fitted jerkin */
  PG([-8,-46,8,-46,9.5,-20,0,-18,-8.5,-20],shade(ac,.8),shade(ac,.3));
  PG([-9,-22,9.5,-22,10,-13,4,-15,0,-12,-4,-15,-9.5,-13],shade(ac,.6),shade(ac,.22));
  L([0,-45,0.5,-23],.8,'rgba(0,0,0,.35)');
  L([-7,-45,8,-23],1.8,strap);E(.6,-34,1.5,1.5,brass,'#6a5010');E(-6,-44,1.2,1.2,brass,'#6a5010');
  L([-8,-38,8.5,-38],1.1,strap);
  if(gun){L([7,-46,-8,-22],2.8,'#3a2818');for(let k=0;k<6;k++){const p=(k+1)/7.5;E(7-15*p,-46+24*p,1,1.7,'#e8c060','#7a5a10')}}
  /* belt + pouches */
  PG([-9.5,-25,9.5,-25,9.8,-21.5,-9.8,-21.5],'#2a2026','#0e0a0e');E(1,-23.2,1.9,1.6,'#f0d070','#7a5a10');E(-6,-20.5,2.2,2.8,'#4a3828','#1a1008');E(7,-20.5,2,2.6,'#4a3828','#1a1008');
  if(!dual&&v!=='dagger'){L([-8,-21,-10,-9],2,'#1a1418');L([-10,-9,-10.5,-6],1.2,'#c8ccd4')}
  if(lk.armor&&lk.armor.g)GL(0,-30,16,lk.armor.g);
  L([-7.5,-46.5,7.5,-46.5],1.6,trim);
  /* head: hood + mask */
  E(1.5,-46,3,2,'#b08868');
  E(2,-52,5.4,6.2,'#e2b994','#7a4e30');
  PG([-2,-51,8,-51.5,7.6,-46.5,2.5,-44.5,-2.5,-47],shade(hc,.6),shade(hc,.2));
  E(5.2,-53.6,1.3,.8,'#f4eee6');E(5.7,-53.6,.6,.6,'#140c08');L([3,-55.6,7.4,-55.2],.9,'rgba(20,12,12,.85)');
  PG([-7.5,-46,-8,-55,-3.5,-61.5,3,-63,8,-59.5,9.2,-53.5,7.2,-56.4,3,-57.6,-1,-56.6,-2.5,-47],shade(hc,1.05),shade(hc,.3));
  PG([-3.5,-61.5,-12,-59,-7.6,-53],shade(hc,.85),shade(hc,.3));
  Qc(8,-59.5,9.8,-53,7.6,-47.5,1.4,shade(hc,.2));
  const hard=lk.helm&&!['cap','pelt'].includes(lk.helm.v);if(hard)drawHelm(lk.helm);else if(lk.helm&&lk.helm.g)GL(1,-56,14,lk.helm.g);
  /* bow / rifle support arm */
  if(v==='bow'&&!dual){const sx=15.2-lu*8;L([-3,-41,5,-37.5,sx,-39],3.4,shade(ac,.55));E(sx,-39,2.2,2.2,glv)}
  if(v==='rifle'&&!dual){L([-3,-41,12,-35.5,25,-37.5],3.4,shade(ac,.55));E(25,-37.5,2.2,2.2,glv)}
  /* front arm + main weapon */
  C.save();C.translate(7,-40);
  const a=v==='bow'?-1.25:(v==='pistol'||v==='rifle')?-1.05-lu*.12:(mv?w*.25:0)+.25-lu*1.55;C.rotate(a);
  L([0,0,2.5,10],3.6,shade(ac,.62));L([1.7,6,2.4,9.6],3.9,strap);E(2.5,10.5,2.3,2.3,glv);C.translate(2.5,11);
  if(wp){if(v==='pistol'||v==='rifle'){C.rotate(-a-lu*.35);drawWpn(v,wp.c,wp.g,t);if(lu>.6)GL(v==='rifle'?30:17,-3,10,'rgba(255,210,120,.8)')}
    else if(v==='bow'){C.rotate(-a);drawWpn('bow',wp.c,wp.g,t);if(lu>0){const px=-3-lu*7;L([0,-26,px,0,0,26],.9,'#f0e8d8');L([px,0,15,0],1.2,'#c8b090');PG([15,-1.6,19,0,15,1.6],'#d8dce4')}}
    else if(v==='claw'){C.rotate(-1.4);drawWpn('claw',wp.c,wp.g,t)}
    else drawWpn(v,wp.c,wp.g,t)}
  C.restore();
  if(off&&!dual)drawOff(off)};
SPR.rogue_hawk=function(t,mv,sw){const f=Math.sin(t*16)*7,dive=Math.max(0,Math.min(1,(sw||0)/.2));C.translate(0,-34+dive*12);C.rotate(dive*.45);
  PG([-1,-2,-7,-12-f,-16,-10-f*1.2,-6,0],'#5a3a20','#2a1808');
  PG([-6,-1,-13,-3.5,-13,3,-6,1.5],'#6a4422','#2a1808');L([-12.2,-3,-12.2,2.6],1,'#e8dcc0');
  E(0,0,7,3.6,'#8a5a30','#3a2410');E(1,1.4,4.5,2,'#e8dcc0','#8a7a60');
  E(7,-2.2,3.2,3,'#f4eee0','#9a9080');PG([9.5,-2.8,12.6,-1.4,9.6,-.4],'#f0c040','#8a6010');E(8.2,-3,.8,.8,'#1a0a00');GL(8.2,-3,4,'rgba(255,210,80,.6)');
  PG([1,-1,-3,-14+f,-13,-14+f*1.1,-19,-8+f*.9,-5,1],'#a8703a','#3a2410');L([-13,-14+f*1.1,-19,-8+f*.9],1.2,'#2a1808');
  if(dive>0)GL(6,0,10,'rgba(255,230,170,.5)')};

/* ---------- skill icons ---------- */
function rogue_icBlade(g,x,y,ang,len,col,hilt){g.save();g.translate(x,y);g.rotate(ang);g.fillStyle=col;g.beginPath();g.moveTo(0,-2.6);g.lineTo(len,0);g.lineTo(0,2.6);g.closePath();g.fill();
  g.fillStyle=hilt||'#6a4a2a';g.fillRect(-7,-1.6,7,3.2);g.fillStyle='#c8a040';g.fillRect(-1.5,-4,2,8);g.restore()}
function rogue_icArrow(g,x1,y1,x2,y2,col,w){const a=Math.atan2(y2-y1,x2-x1);g.strokeStyle=col;g.lineWidth=w||2.4;g.lineCap='round';g.beginPath();g.moveTo(x1,y1);g.lineTo(x2,y2);g.stroke();
  g.fillStyle=col;g.beginPath();g.moveTo(x2+Math.cos(a)*6,y2+Math.sin(a)*6);g.lineTo(x2+Math.cos(a+2.4)*5,y2+Math.sin(a+2.4)*5);g.lineTo(x2+Math.cos(a-2.4)*5,y2+Math.sin(a-2.4)*5);g.closePath();g.fill();
  g.beginPath();g.moveTo(x1,y1);g.lineTo(x1+Math.cos(a+2.6)*6,y1+Math.sin(a+2.6)*6);g.moveTo(x1+Math.cos(a)*3,y1+Math.sin(a)*3);g.lineTo(x1+Math.cos(a)*3+Math.cos(a+2.6)*6,y1+Math.sin(a)*3+Math.sin(a+2.6)*6);g.stroke()}
function rogue_icPistol(g,x,y,s){g.save();g.translate(x,y);g.scale(s,s);g.fillStyle='#4a3020';g.beginPath();g.moveTo(-6,0);g.lineTo(2,-2);g.lineTo(4,10);g.lineTo(-3,11);g.closePath();g.fill();
  g.fillStyle='#9a9aa4';g.fillRect(-2,-6,26,5);g.fillStyle='#d8b050';g.fillRect(-4,-7,5,3);g.restore()}
Object.assign(SKBG,{roll:['#3a2a5a','#0a0614'],rg_qstrike:['#4a3a48','#0e0a0e'],rg_knives:['#3a3e4a','#0a0c10'],rg_vanish:['#2e2448','#06040e'],rg_backstab:['#5a1420','#120306'],
  rg_flurry:['#5a2a34','#12060a'],rg_poison:['#2a5a20','#061204'],rg_step:['#3a2a5a','#08060e'],rg_fan:['#3a3a4e','#0a0a12'],rg_mark:['#6a0a1a','#140204'],
  rg_pierce:['#2a4a5a','#060e14'],rg_multi:['#3a4a2a','#0a1206'],rg_explo:['#5a3a14','#140a02'],rg_hawk:['#4a3a22','#0e0a04'],rg_rain:['#2a3a4a','#060a10'],rg_eagle:['#5a4a1a','#120e02'],
  rg_qdraw:['#4a3a2a','#100a06'],rg_blunder:['#5a2a10','#140602'],rg_keg:['#4a2e14','#120802'],rg_aim:['#3a2a2a','#0e0606'],rg_smoke:['#3a3a44','#0a0a0e'],rg_deadeye:['#5a4210','#140e02']});
Object.assign(SKDRAW,{
 roll(g,glow,st,fl){glow(34,34,24,'rgba(150,110,255,.5)');for(let i=0;i<3;i++)st(4,`rgba(210,190,255,${.9-i*.25})`,()=>g.arc(34,34,10+i*7,2.2,5.6));
   g.globalCompositeOperation='source-over';fl('#1a1426',()=>g.arc(34,34,8,0,6.283));fl('#2e2440',()=>{g.moveTo(26,30);g.lineTo(34,20);g.lineTo(40,30)});g.globalCompositeOperation='lighter';glow(37,32,3,'rgba(255,240,255,.9)')},
 rg_qstrike(g,glow,st){g.globalCompositeOperation='source-over';rogue_icBlade(g,18,46,-.85,30,'#e8eaf4');g.globalCompositeOperation='lighter';glow(40,20,10,'rgba(255,255,230,.8)');
   for(let i=0;i<3;i++)st(2,`rgba(255,240,220,${.7-i*.2})`,()=>{g.moveTo(10+i*5,30+i*6);g.lineTo(22+i*5,30+i*6)})},
 rg_knives(g,glow){g.globalCompositeOperation='source-over';for(let i=-1;i<=1;i++)rogue_icBlade(g,30+i*4,50,-1.57+i*.45,24,'#dfe2ec');g.globalCompositeOperation='lighter';glow(32,20,16,'rgba(200,210,255,.4)')},
 rg_vanish(g,glow,st,fl){glow(32,34,26,'rgba(140,100,255,.45)');for(const[x,y,r]of[[20,44,10],[34,48,12],[46,42,9],[28,36,8]])fl('rgba(150,140,190,.35)',()=>g.arc(x,y,r,0,6.283));
   fl('rgba(220,210,255,.35)',()=>{g.moveTo(24,40);g.lineTo(32,12);g.lineTo(40,40);g.closePath()});glow(32,22,6,'rgba(255,255,255,.8)')},
 rg_backstab(g,glow){glow(32,40,26,'rgba(255,30,50,.55)');g.globalCompositeOperation='source-over';rogue_icBlade(g,32,10,1.57,38,'#f0f0f8','#3a1a1a');g.globalCompositeOperation='lighter';glow(32,52,8,'rgba(255,60,60,1)');glow(26,56,4,'rgba(255,40,40,.9)')},
 rg_flurry(g,glow,st){glow(32,32,26,'rgba(255,80,100,.4)');for(let i=0;i<4;i++)st(3,`rgba(255,${210-i*30},${220-i*30},.95)`,()=>{g.moveTo(10+i*3,14+i*10);g.quadraticCurveTo(32,10+i*10,54-i*2,20+i*9)})},
 rg_poison(g,glow,st,fl){glow(32,40,26,'rgba(90,255,60,.45)');g.globalCompositeOperation='source-over';rogue_icBlade(g,14,50,-.9,34,'#b8f0a0','#2a3a1a');g.globalCompositeOperation='lighter';
   for(const[x,y]of[[30,40],[38,48],[44,36]])fl('rgba(120,255,80,.95)',()=>{g.moveTo(x,y-5);g.quadraticCurveTo(x+4,y+1,x,y+3);g.quadraticCurveTo(x-4,y+1,x,y-5)})},
 rg_step(g,glow,st,fl){glow(44,34,20,'rgba(170,120,255,.6)');fl('rgba(120,90,200,.35)',()=>{g.ellipse(18,38,7,14,0,0,6.283)});st(2,'rgba(200,170,255,.9)',()=>{g.setLineDash&&g.setLineDash([3,4]);g.moveTo(20,26);g.quadraticCurveTo(32,10,44,24)});
   g.setLineDash&&g.setLineDash([]);g.globalCompositeOperation='source-over';fl('#1e1830',()=>g.ellipse(44,38,7,14,0,0,6.283));g.globalCompositeOperation='lighter';glow(46,30,4,'rgba(255,255,255,.9)')},
 rg_fan(g,glow){glow(32,32,18,'rgba(220,220,255,.5)');g.globalCompositeOperation='source-over';for(let i=0;i<8;i++){const a=i/8*6.283;rogue_icBlade(g,32+Math.cos(a)*7,32+Math.sin(a)*7,a,16,'#e4e6f0')}g.globalCompositeOperation='lighter'},
 rg_mark(g,glow,st){glow(32,32,28,'rgba(255,20,50,.6)');st(3,'rgba(255,90,110,.95)',()=>g.arc(32,32,14,0,6.283));st(2.4,'rgba(255,160,170,.9)',()=>{g.moveTo(32,8);g.lineTo(32,56);g.moveTo(8,32);g.lineTo(56,32)});glow(32,32,7,'rgba(255,230,230,1)')},
 rg_pierce(g,glow,st){glow(34,30,24,'rgba(140,210,255,.45)');for(const x of[22,36])st(2,'rgba(170,220,255,.6)',()=>g.ellipse(x,32-((x-22)*.6),4,10,0,0,6.283));rogue_icArrow(g,8,46,54,16,'rgba(235,245,255,.95)',2.6)},
 rg_multi(g,glow){glow(20,44,16,'rgba(160,255,120,.4)');for(let i=-2;i<=2;i++){const a=-.8+i*.3;rogue_icArrow(g,14,50,14+Math.cos(a)*40,50+Math.sin(a)*40,'rgba(230,255,210,.9)',2)}},
 rg_explo(g,glow,st){rogue_icArrow(g,8,54,34,28,'rgba(240,230,210,.95)',2.6);glow(42,22,20,'rgba(255,140,40,.85)');glow(42,22,8,'rgba(255,250,210,1)');
   for(let i=0;i<8;i++){const a=i/8*6.283;st(2,'rgba(255,190,90,.9)',()=>{g.moveTo(42+Math.cos(a)*10,22+Math.sin(a)*10);g.lineTo(42+Math.cos(a)*18,22+Math.sin(a)*18)})}},
 rg_hawk(g,glow,st,fl){glow(32,30,24,'rgba(255,210,140,.35)');g.globalCompositeOperation='source-over';fl('#a8703a',()=>{g.moveTo(32,34);g.lineTo(6,16);g.lineTo(14,30);g.lineTo(4,32);g.lineTo(24,38);g.closePath()});
   fl('#a8703a',()=>{g.moveTo(32,34);g.lineTo(58,16);g.lineTo(50,30);g.lineTo(60,32);g.lineTo(40,38);g.closePath()});fl('#6a4422',()=>g.ellipse(32,38,6,10,0,0,6.283));fl('#f4eee0',()=>g.arc(32,28,5,0,6.283));
   fl('#f0c040',()=>{g.moveTo(30,31);g.lineTo(34,31);g.lineTo(32,36);g.closePath()});g.globalCompositeOperation='lighter';glow(30,27,3,'rgba(255,220,80,.9)');glow(34,27,3,'rgba(255,220,80,.9)')},
 rg_rain(g,glow,st){glow(32,54,26,'rgba(255,220,160,.4)');for(let i=0;i<7;i++){const x=8+i*8,y=8+(i%3)*9;rogue_icArrow(g,x-6,y-8,x+4,y+14,'rgba(235,240,255,.9)',1.8)}st(2,'rgba(255,230,180,.6)',()=>g.ellipse(32,54,24,6,0,0,6.283))},
 rg_eagle(g,glow,st,fl){glow(32,32,26,'rgba(255,200,60,.45)');st(3,'rgba(255,230,160,.95)',()=>{g.moveTo(6,32);g.quadraticCurveTo(32,8,58,32);g.quadraticCurveTo(32,56,6,32)});
   fl('rgba(255,190,40,.95)',()=>g.arc(32,32,10,0,6.283));g.globalCompositeOperation='source-over';fl('#140a00',()=>g.ellipse(32,32,3,8,0,0,6.283));g.globalCompositeOperation='lighter';glow(28,28,4,'rgba(255,255,255,.9)')},
 rg_qdraw(g,glow){g.globalCompositeOperation='source-over';rogue_icPistol(g,14,34,1.2);g.globalCompositeOperation='lighter';glow(48,28,12,'rgba(255,200,90,.9)');glow(48,28,5,'rgba(255,255,230,1)');glow(56,40,6,'rgba(255,200,90,.7)')},
 rg_blunder(g,glow,st,fl){fl('rgba(255,170,70,.35)',()=>{g.moveTo(20,32);g.lineTo(60,10);g.lineTo(60,54);g.closePath()});glow(22,32,10,'rgba(255,230,160,1)');
   for(const[x,y]of[[36,26],[44,36],[50,20],[54,44],[40,40],[56,30],[46,14]])glow(x,y,3.4,'rgba(255,240,200,1)');g.globalCompositeOperation='source-over';fl('#5a3a20',()=>g.rect(4,29,16,6));g.globalCompositeOperation='lighter'},
 rg_keg(g,glow,st,fl){g.globalCompositeOperation='source-over';fl('#7a4a22',()=>g.ellipse(30,38,14,16,0,0,6.283));st(2.4,'#2a1a0a',()=>{g.moveTo(16,30);g.lineTo(44,30);g.moveTo(16,46);g.lineTo(44,46)});
   st(2,'#3a2a1a',()=>{g.moveTo(36,24);g.quadraticCurveTo(42,14,48,14)});g.globalCompositeOperation='lighter';glow(48,14,10,'rgba(255,180,60,.95)');glow(48,14,4,'rgba(255,255,220,1)')},
 rg_aim(g,glow,st){glow(40,24,16,'rgba(255,120,80,.4)');st(2.4,'rgba(255,140,120,.95)',()=>g.arc(40,24,11,0,6.283));st(1.6,'rgba(255,180,160,.9)',()=>{g.moveTo(40,8);g.lineTo(40,40);g.moveTo(24,24);g.lineTo(56,24)});
   st(2,'rgba(255,230,200,.8)',()=>{g.moveTo(6,58);g.lineTo(36,28)});glow(40,24,4,'rgba(255,255,255,1)')},
 rg_smoke(g,glow,st,fl){for(const[x,y,r]of[[20,40,12],[36,44,14],[46,32,11],[28,26,10],[40,20,8]])fl('rgba(170,170,190,.28)',()=>g.arc(x,y,r,0,6.283));glow(32,36,22,'rgba(130,120,170,.35)')},
 rg_deadeye(g,glow,st){glow(32,32,28,'rgba(255,200,60,.6)');st(2.6,'rgba(255,230,150,.95)',()=>g.arc(32,32,15,0,6.283));st(2,'rgba(255,240,190,.95)',()=>{g.moveTo(32,6);g.lineTo(32,20);g.moveTo(32,44);g.lineTo(32,58);g.moveTo(6,32);g.lineTo(20,32);g.moveTo(44,32);g.lineTo(58,32)});
   st(1.6,'rgba(255,200,100,.8)',()=>{g.moveTo(32,32);g.lineTo(50,12);g.lineTo(58,22)});glow(32,32,6,'rgba(255,255,240,1)')},
});
