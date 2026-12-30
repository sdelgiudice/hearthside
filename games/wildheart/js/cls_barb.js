'use strict';
/* ============ Wildheart class module: Barbarian (Rage) ============
   Two-handed bruiser. Specs: Two-Handed (Warlord), Warcries (Warchanter), Berserker (Berserker).
   Only adds to registries defined in CLASS_API.md. All helpers are prefixed barb_. */

/* ---------- small helpers ---------- */
const barb_R=(a,b)=>a+Math.random()*(b-a);
const barb_D=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const barb_CL=(v,a,b)=>v<a?a:v>b?b:v;
const barb_SHOUTS=['battleShout','rallyingCry','terrifyingHowl','taunt','thunderShout','ancestorsCall'];
const barb_ST={busy:false,skill:false,idle:0,undyCd:0};   // module state (reentrancy guards, timers)
function barb_sl(id){try{return (typeof sl==='function'&&P&&P.S)?(sl(id)||0):0}catch(e){return 0}}
function barb_bossOK(){try{return typeof BOSS!=='undefined'&&!!BOSS}catch(e){return false}}
function barb_ok(m){return !!m&&!m.dead&&!m.dormant&&(m.kind!=='B'||barb_bossOK())}
function barb_mons(x,y,r){const o=[];if(!G||!G.mons)return o;for(const m of G.mons)if(barb_ok(m)&&Math.hypot(m.x-x,m.y-y)<r+(m.r||.3))o.push(m);return o}
function barb_stun(m,s){if(!m||m.dead)return;m.stun=Math.max(m.stun||0,s*(m.kind==='B'?.3:1))}
function barb_gain(n){if(!P||!P.S)return;P.mp=Math.min(P.S.maxMana||100,(P.mp||0)+n);barb_ST.idle=0}
function barb_dir(){const d=(P&&P.dir)||{x:1,y:0},l=Math.hypot(d.x,d.y)||1;return{x:d.x/l,y:d.y/l}}
function barb_aim(aim,len){if(aim&&isFinite(aim.x)&&isFinite(aim.y))return aim;const d=barb_dir();return{x:P.x+d.x*(len||4),y:P.y+d.y*(len||4)}}
function barb_face(t){try{if(t)faceTo(P,t)}catch(e){}}
function barb_wroll(mult){const r=wdmg(mult);return r[0]+Math.random()*Math.max(0,r[1]-r[0])}
function barb_shake(s,h){shake=Math.max(shake,s);if(h)hitStop=Math.max(hitStop,h)}
function barb_base(n){return BASES.find(b=>b.n===n)}
function barb_twoHanded(){const w=P&&P.equip&&P.equip.weapon,b=w&&barb_base(w.base);return !!(b&&b.th)}
function barb_dual(){const o=P&&P.equip&&P.equip.shield;return !!(o&&o.t==='weapon')}
function barb_sc(c){return P&&P.spec==='warcry'?Math.round(c*.7):c}          // shout cost (Warcries passive)
function barb_sd(t){return P&&P.spec==='warcry'?t*1.5:t}                       // shout duration (Warcries passive)
function barb_leg(k){return !!(P&&P.S&&P.S.leg&&P.S.leg[k])}
function barb_buff(id,t,l,extra){P.buffs[id]=Object.assign({t,l},extra||{});calc()}
/* weapon hit with Executioner bonus; flags the hit as a skill hit so onHit doesn't double-apply */
function barb_hit(m,mult){if(!m||m.dead)return 0;let k=mult;const ex=barb_sl('executioner');if(ex&&m.max&&m.hp/m.max<.35)k*=1+(30+6*ex)/100;
  barb_ST.skill=true;let d=0;try{d=weaponHit(m,k)||0}finally{barb_ST.skill=false}barb_ST.idle=0;return d}
function barb_cone(m,r,dot){const o=[];const d0=barb_dir();for(const x of barb_mons(P.x,P.y,r)){if(x===m)continue;const dx=x.x-P.x,dy=x.y-P.y,d=Math.hypot(dx,dy)||1;if((dx*d0.x+dy*d0.y)/d>dot)o.push(x)}return o}
function barb_pull(m,f){const dx=P.x-m.x,dy=P.y-m.y,d=Math.hypot(dx,dy)||1,gap=d-((m.r||.3)+.3+.35);if(gap>.05)knock(m,P,-Math.min(f,gap))}
function barb_bolt(x,y){G.spells.push({k:'barb_bolt',x,y,t:.28,max:.28,pts:Array.from({length:7},()=>barb_R(-14,14))});flash(x,y,2.6,'170,200,255',.25);burst(x,y,10,'rgba(190,220,255,.95)',2.6,60,1,true,.4)}
function barb_tier(){if(!P)return null;const T=CLASSES.barb.sig.tiers,lv=P.lvl||1;let sel=T.find(x=>x.id===P.sigSel&&lv>=x.lvl);if(!sel){for(const x of T)if(lv>=x.lvl)sel=x}return sel?sel.id:null}
function barb_tierHas(id){const t=barb_tier();return t===id||t==='sky'}
function barb_ragingNow(){try{return !!(P&&P.S&&P.buffs&&(P.buffs.barb_berserk||P.buffs.barb_blood||P.mp>=(P.S.maxMana||100)*.75))}catch(e){return false}}

/* ---------- bases ---------- */
BASES.push(
 {n:'Bearded Axe',t:'weapon',w:1,h:3,d:[3,7],l:1,ic:'axe',v:'axe',col:'#a8a098',sock:3,cls:'barb'},
 {n:'Tribal Greataxe',t:'weapon',w:2,h:4,d:[15,34],l:19,ic:'gaxe',v:'gaxe',col:'#c0b8a8',sock:3,th:1,cls:'barb'},
 {n:'Wolfmantle',t:'armor',w:2,h:3,a:[14,20],l:5,ic:'armor',v:'fur',col:'#8a6a48',sock:3,cls:'barb'},
 {n:'Horned War Helm',t:'helm',w:2,h:2,a:[10,16],l:9,ic:'helm',v:'horned',col:'#a89878',sock:2,cls:'barb'},
 {n:'Warlord Pelt',t:'armor',w:2,h:3,a:[50,66],l:23,ic:'armor',v:'fur',col:'#5a4a3a',sock:3,cls:'barb'}
);

/* ---------- specs ---------- */
SPECS.twohand={n:'Two-Handed',cls:'barb',title:'Warlord',c:'#e07040',desc:'Crushing two-handed blows, spinning steel and earth-splitting slams.',
  passive:'+25% damage and +10% attack speed while wielding a two-handed weapon.',skills:['slam','recklessSwing','whirlwind','groundBreaker','executioner','titansFall']};
SPECS.warcry={n:'Warcries',cls:'barb',title:'Warchanter',c:'#e0c050',desc:'Battle shouts that empower you, terrify foes and call the ancestors.',
  passive:'Shouts last 50% longer and cost 30% less rage.',skills:['rallyingCry','terrifyingHowl','taunt','ironWill','thunderShout','ancestorsCall']};
SPECS.berserker={n:'Berserker',cls:'barb',title:'Berserker',c:'#d03030',desc:'Relentless dual-wielding fury that trades blood for power.',
  passive:'You can dual-wield, even two-handed weapons. +25% attack speed while dual-wielding.',skills:['frenzyStrikes','doubleSwing','bloodRage','leapingFury','unstoppable','berserk']};

/* ---------- skills ---------- */
const barb_anc=l=>{const lv=(P&&P.lvl)||1,pm=1+((P&&P.S&&P.S.petPct)||0)/100;return{hp:Math.round((150+60*l)*(1+lv*.08)*pm),d:[Math.round((7+5*l)*(1+lv*.07)*pm),Math.round((12+8*l)*(1+lv*.07)*pm)]}};
const barb_pct=v=>Math.round(v*100)+'%';
Object.assign(SK,{
 bash:{n:'Bash',cls:'barb',tree:'starter',lv:1,ic:'bash',cost:()=>0,repeat:true,
   desc:'A heavy overhand blow that staggers the target and builds rage.',info:l=>`${barb_pct(1.35+.15*l)} weapon damage · +${Math.round(8+.4*l)} rage`},
 battleShout:{n:'Battle Shout',cls:'barb',tree:'starter',lv:1,ic:'bshout',cost:()=>0,cd:()=>14,
   desc:'A rousing bellow: gain rage and a burst of damage and defense.',info:l=>`${Math.round(barb_sd(15+.5*l))}s · +${15+2*l}% damage · +${20+4*l}% defense · +15 rage`},
 groundStomp:{n:'Ground Stomp',cls:'barb',tree:'starter',lv:3,ic:'stomp',cost:()=>10,cd:()=>3,
   desc:'Stamp the earth so hard that nearby enemies are damaged and stunned.',info:l=>`${barb_pct(.8+.18*l)} damage · radius ${(2+.08*l).toFixed(1)} · stun ${(1+.08*l).toFixed(1)}s`},
 slam:{n:'Slam',cls:'barb',tree:'twohand',ic:'slam',cost:l=>Math.round(10+.3*l),
   desc:'Bring your weapon down in a crushing arc that stuns the target and splashes nearby foes.',info:l=>`${barb_pct(1.9+.24*l)} weapon damage · 50% splash · stun 0.6s`},
 recklessSwing:{n:'Reckless Swing',cls:'barb',tree:'twohand',ic:'reckless',cost:l=>Math.round(18+.4*l),cd:()=>1.2,
   desc:'An all-out swing with no thought of defense. Cleaves nearby foes, but you take 20% more damage for 3 seconds.',info:l=>`${barb_pct(2.6+.32*l)} weapon damage · cleaves for 60%`},
 whirlwind:{n:'Whirlwind',cls:'barb',tree:'twohand',ic:'whirl',cost:l=>Math.max(3,Math.round(5-l*.05)),repeat:true,
   desc:'Spin through enemies with your weapon outstretched. Hold to keep spinning; drains rage while you spin.',info:l=>`${barb_pct(.7+.1*l)} weapon damage per spin · radius 1.6`},
 groundBreaker:{n:'Ground Breaker',cls:'barb',tree:'twohand',ic:'gbreak',cost:l=>Math.round(22+.5*l),cd:()=>1.5,
   desc:'Drive your weapon into the ground, tearing open a line of cracking earth that stuns and sunders.',info:l=>`${9+Math.floor(l/5)} eruptions · ${barb_pct(.9+.2*l)} damage each · stun 0.8s`},
 executioner:{n:'Executioner',cls:'barb',tree:'twohand',ic:'execute',passive:1,
   desc:'Passive. You smell weakness: wounded enemies take far more damage and their deaths fuel your rage.',info:l=>`+${30+6*l}% damage to enemies below 35% life · +${3+Math.floor(l/4)} rage per kill`},
 titansFall:{n:"Titan's Fall",cls:'barb',tree:'twohand',ic:'titan',cost:l=>Math.round(40+l),cd:()=>12,
   desc:'Leap high into the air and crash down like a falling mountain, unleashing a colossal shockwave and aftershocks.',info:l=>`${barb_pct(4+.45*l)} damage · radius ${(4.5+.05*l).toFixed(1)} · stun 2.5s · 6 aftershocks`},
 rallyingCry:{n:'Rallying Cry',cls:'barb',tree:'warcry',ic:'rally',cost:()=>barb_sc(15),cd:()=>20,
   desc:'A war cry that steels you and your allies: more damage and life, and companions are healed.',info:l=>`${Math.round(barb_sd(20+l))}s · +${20+3*l}% damage · +${10+l}% life · heals companions 30%`},
 terrifyingHowl:{n:'Terrifying Howl',cls:'barb',tree:'warcry',ic:'thowl',cost:()=>barb_sc(14),cd:()=>10,
   desc:'A bestial howl that sends nearby enemies fleeing in terror and weakens their blows.',info:l=>`radius ${(4+.1*l).toFixed(1)} · fear ${(barb_sd(3+.15*l)).toFixed(1)}s · weaken`},
 taunt:{n:'Taunt',cls:'barb',tree:'warcry',ic:'taunt',cost:()=>0,cd:()=>6,
   desc:'Bellow a challenge: drag nearby enemies to you, gain rage for each and harden your defenses.',info:l=>`pulls within ${(5+.1*l).toFixed(1)} · +${40+5*l}% defense for ${Math.round(barb_sd(6))}s · +3 rage per enemy`},
 ironWill:{n:'Iron Will',cls:'barb',tree:'warcry',ic:'ironwill',passive:1,
   desc:'Passive. While any of your shout buffs is active, your body is iron.',info:l=>`+${30+8*l}% defense · ${Math.min(20,Math.round(4+.8*l))}% less damage taken`},
 thunderShout:{n:'Thunder Shout',cls:'barb',tree:'warcry',ic:'thunder',cost:()=>barb_sc(24),cd:()=>3,
   desc:'A shout so loud it splits the sky: lightning strikes every nearby enemy and stuns them.',info:l=>`${barb_pct(1.2+.3*l)} lightning damage · radius ${(3.5+.1*l).toFixed(1)} · stun ${(1.2+.08*l).toFixed(1)}s`},
 ancestorsCall:{n:"Ancestors' Call",cls:'barb',tree:'warcry',ic:'ancestors',cost:()=>barb_sc(40),cd:()=>30,
   desc:'Call the spirits of your ancestors: spectral warriors who fight at your side.',info:l=>{const a=barb_anc(l);return`${l>=10?3:2} ancestors · ${Math.round(barb_sd(20))}s · ${a.hp} life · ${a.d[0]}-${a.d[1]} damage`}},
 frenzyStrikes:{n:'Frenzy Strikes',cls:'barb',tree:'berserker',ic:'fstrikes',cost:()=>0,repeat:true,
   desc:'Quick furious blows. Each hit stacks attack speed (up to 5 times) and builds rage.',info:l=>`${barb_pct(1+.12*l)} weapon damage · +${(6+.8*l).toFixed(0)}% attack speed per stack · +5 rage`},
 doubleSwing:{n:'Double Swing',cls:'barb',tree:'berserker',ic:'dswing',cost:l=>Math.round(8+.2*l),
   desc:'Strike twice in quick succession. Hits harder while dual-wielding.',info:l=>`2 × ${barb_pct(.85+.12*l)} weapon damage · ${barb_pct(1+.14*l)} each while dual-wielding`},
 bloodRage:{n:'Blood Rage',cls:'barb',tree:'berserker',ic:'bloodrage',cost:()=>0,cd:()=>18,
   desc:'Open your own veins: sacrifice 12% of your life for a huge damage boost, life steal and rage.',info:l=>`${(10+.3*l).toFixed(0)}s · +${40+5*l}% damage · +3% life steal · +25 rage`},
 leapingFury:{n:'Leaping Fury',cls:'barb',tree:'berserker',ic:'lfury',cost:l=>Math.round(20+.4*l),cd:()=>2.5,
   desc:'Bound from enemy to enemy, striking each one as you land on it.',info:l=>`${Math.min(5,3+Math.floor(l/5))} leaps · ${barb_pct(1.3+.18*l)} weapon damage each`},
 unstoppable:{n:'Unstoppable',cls:'barb',tree:'berserker',ic:'unstop',passive:1,
   desc:'Passive. Nothing slows you down, and the closer you are to death the faster you heal.',info:l=>`immune to slows · below 40% life regenerate ${(1+.15*l).toFixed(1)}% life/s · ${Math.min(15,Math.round(3+.6*l))}% less damage taken`},
 berserk:{n:'Berserk',cls:'barb',tree:'berserker',ic:'berserk',cost:()=>35,cd:()=>45,
   desc:'Surrender to the red mist: for a few seconds you cannot drop below 1 life and attack with terrifying speed.',info:l=>`${(6+.1*l).toFixed(1)}s · cannot die · +${80+4*l}% attack speed · +${25+2*l}% damage`},
});

Object.assign(BUFFN,{barb_shout:'Battle Shout',barb_rally:'Rallying Cry',barb_taunt:'Taunt',barb_reckless:'Reckless',barb_frenzy:'Frenzy',barb_blood:'Blood Rage',barb_berserk:'Berserk'});

/* ---------- MELEE (walk-to-target skills) ---------- */
function barb_swing(m){barb_face(m);P.swing=.2;if(P.S&&P.S.atkT)P.atkCd=Math.max(P.atkCd||0,P.S.atkT);SFX('swing',.05)}
Object.assign(MELEE,{
 bash(m,l){barb_swing(m);const d=barb_hit(m,1.35+.15*l);barb_stun(m,.15);knock(m,P,.2);barb_gain(Math.round(8+.4*l));
   burst(m.x,m.y,8,'#ffe0b0',2.4,30,1,true,.25);barb_shake(.08,.04);SFX('heavy',.05);breakBarrels(m.x,m.y,.6);return d},
 slam(m,l){barb_swing(m);const d=barb_hit(m,1.9+.24*l);barb_stun(m,.6);knock(m,P,.8);
   for(const o of barb_mons(m.x,m.y,1.5))if(o!==m)dmgMon(o,d*.5,'phys');
   ring(m.x,m.y,1.5,'255,200,140',.35);burst(m.x,m.y,18,'#8a6a4a',3.2,50);burst(m.x,m.y,10,'#fff0d0',3,40,1,true,.3);barb_shake(.16,.07);SFX('heavy',.04);breakBarrels(m.x,m.y,1.5);
   if(barb_leg('barb_worldsplit'))barb_gbreakSpawn(P.x,P.y,Math.atan2(m.y-P.y,m.x-P.x),Math.max(1,barb_sl('groundBreaker')),.7);return d},
 recklessSwing(m,l){barb_swing(m);const d=barb_hit(m,2.6+.32*l);knock(m,P,.9);barb_stun(m,.3);
   for(const o of barb_cone(m,2.2,.2).slice(0,4))barb_hit(o,(2.6+.32*l)*.6);
   barb_buff('barb_reckless',3,l);burst(m.x,m.y,16,'rgba(255,80,50,.95)',3.6,40,1.2,true,.35);flash(m.x,m.y,2.5,'255,120,80',.25);barb_shake(.22,.09);SFX('heavy');SFX('roar',.4);breakBarrels(m.x,m.y,1.4);return d},
 frenzyStrikes(m,l){barb_swing(m);const d=barb_hit(m,1+.12*l);knock(m,P,.1);const b=P.buffs.barb_frenzy,n=Math.min(5,(b?b.n||0:0)+1);
   barb_buff('barb_frenzy',4,l,{n});barb_gain(5);burst(m.x,m.y,6,'rgba(255,90,60,.9)',2,30,1,true,.25);SFX('hit',.04);return d},
 doubleSwing(m,l){barb_swing(m);const dual=barb_dual(),mult=dual?1+.14*l:.85+.12*l,n=barb_leg('barb_twinfury')?3:2;let tot=0;
   for(let i=0;i<n;i++){if(m.dead)break;tot+=barb_hit(m,mult);if(barb_leg('barb_twinfury'))for(const o of barb_cone(m,2,.3))barb_hit(o,mult*.5)}
   knock(m,P,.3);burst(m.x,m.y,12,'#fff0d0',3,40,1,true,.3);barb_shake(.1,.05);SFX('heavy',.04);SFX('swing',.02);breakBarrels(m.x,m.y,.8);return tot},
});

/* ---------- shouts (shared with Horn of the First Tribe echoes) ---------- */
const barb_SH={
 battleShout(l,echo){barb_buff('barb_shout',barb_sd(15+.5*l),l);if(!echo)barb_gain(15);
   ring(P.x,P.y,2.5,'255,180,90',.5);burst(P.x,P.y,22,'rgba(255,170,80,.9)',3,60,1,true);flash(P.x,P.y,3,'255,170,90',.3);SFX('roar')},
 rallyingCry(l){barb_buff('barb_rally',barb_sd(20+l),l);for(const p of P.pets||[])if(p.max)p.hp=Math.min(p.max,p.hp+p.max*.3);
   ring(P.x,P.y,4,'255,220,120',.6);ring(P.x,P.y,2.5,'255,240,180',.4);burst(P.x,P.y,30,'rgba(255,220,120,.9)',3,90,1,true,.9);flash(P.x,P.y,4,'255,220,130',.4);SFX('shrine',.3);SFX('roar',.3)},
 terrifyingHowl(l){const r=4+.1*l;for(const m of barb_mons(P.x,P.y,r)){if(m.kind!=='B')applySt(m,'fear',0,barb_sd(3+.15*l));applySt(m,'weaken',0,barb_sd(5+.2*l));m.aggro=true}
   ring(P.x,P.y,r,'190,120,255',.6);ring(P.x,P.y,r*.6,'230,190,255',.45);burst(P.x,P.y,26,'rgba(180,110,255,.9)',4,50,1,true);barb_shake(.12);SFX('howl');SFX('roar',.3)},
 taunt(l){const r=5+.1*l;let n=0;for(const m of barb_mons(P.x,P.y,r)){m.aggro=true;barb_pull(m,2.2);n++}barb_buff('barb_taunt',barb_sd(6),l);barb_gain(Math.min(18,3*n));
   ring(P.x,P.y,r,'255,120,80',.45);ring(P.x,P.y,1.2,'255,200,160',.35);burst(P.x,P.y,16,'rgba(255,120,80,.9)',2,50,1,true);SFX('roar')},
 thunderShout(l){const r=3.5+.1*l,mult=1.2+.3*l;let k=0;for(const m of barb_mons(P.x,P.y,r)){dmgMon(m,barb_wroll(mult),'lightning');barb_stun(m,1.2+.08*l);if(k++<8)barb_bolt(m.x,m.y)}
   ring(P.x,P.y,r,'170,200,255',.5);ring(P.x,P.y,r*.55,'230,240,255',.35);flash(P.x,P.y,r+1.5,'160,190,255',.35);burst(P.x,P.y,30,'rgba(180,210,255,.95)',4.5,70,1,true);barb_shake(.3,.06);SFX('quake',.1);SFX('boom',.05);breakBarrels(P.x,P.y,r)},
 ancestorsCall(l){if(G&&G.town){msg('Your ancestors rest while in camp.');return false}P.pets=(P.pets||[]).filter(p=>p.kind!=='barb_anc');const a=barb_anc(l),n=l>=10?3:2;
   for(let i=0;i<n;i++){const ang=i/n*6.283+.5;let x=P.x+Math.cos(ang)*1.1,y=P.y+Math.sin(ang)*1.1;if(!free(x,y,.3)){x=P.x;y=P.y}
     const p=mkPet('barb_anc',x,y,a.hp,a.d,4,.34);p.ai='melee';p.spr='barb_ancestor';p.dur=barb_sd(20);p.col='150,200,255';p.cdm=.9;P.pets.push(p);
     burst(x,y,26,'rgba(160,210,255,.9)',2,110,1.2,true,1);flash(x,y,2.5,'150,200,255',.6);ring(x,y,1,'190,230,255',.5)}
   G.spells.push({k:'barb_bolt',x:P.x,y:P.y,t:.35,max:.35,pts:Array.from({length:7},()=>barb_R(-10,10))});barb_shake(.35,.08);SFX('bossroar',.5);SFX('portal',.3);return true},
};
function barb_afterShout(id,l){
  if(barb_leg('barb_stormvoice')){let k=0;for(const m of barb_mons(P.x,P.y,6).sort((a,b)=>barb_D(a,P)-barb_D(b,P))){if(k++>=6)break;dmgMon(m,barb_wroll(1.5),'lightning');barb_stun(m,.4);barb_bolt(m.x,m.y)}if(k)SFX('boom',.05)}
  if(barb_leg('barb_echo')&&id!=='ancestorsCall')G.spells.push({k:'barb_echo',id,l,t:1.5})}
function barb_castShout(id){return(l)=>{const r=barb_SH[id](l,false);if(r===false)return 0;barb_afterShout(id,l);P.swing=.2;return .35}}

/* ---------- ground breaker fissure ---------- */
function barb_gbreakSpawn(x,y,a,l,scale){G.spells.push({k:'barb_gbreak',x,y,dx:Math.cos(a),dy:Math.sin(a),i:0,tt:0,n:9+Math.floor(l/5),mult:(.9+.2*l)*(scale||1),hit:new Set(),cracks:[],end:false})}

/* ---------- CAST ---------- */
Object.assign(CAST,{
 bash(l,aim,tm,src){return meleeSkill('bash',tm,src)},
 slam(l,aim,tm,src){return meleeSkill('slam',tm,src)},
 recklessSwing(l,aim,tm,src){return meleeSkill('recklessSwing',tm,src)},
 frenzyStrikes(l,aim,tm,src){return meleeSkill('frenzyStrikes',tm,src)},
 doubleSwing(l,aim,tm,src){return meleeSkill('doubleSwing',tm,src)},
 battleShout:barb_castShout('battleShout'),rallyingCry:barb_castShout('rallyingCry'),terrifyingHowl:barb_castShout('terrifyingHowl'),
 taunt:barb_castShout('taunt'),thunderShout:barb_castShout('thunderShout'),
 ancestorsCall(l){const r=barb_SH.ancestorsCall(l,false);if(r===false)return 0;barb_afterShout('ancestorsCall',l);P.swing=.2;return .6},
 groundStomp(l){const r=2+.08*l;P.swing=.2;for(const m of barb_mons(P.x,P.y,r)){barb_hit(m,.8+.18*l);barb_stun(m,1+.08*l);knock(m,P,.4)}
   ring(P.x,P.y,r,'230,200,150',.45);burst(P.x,P.y,28,'#7a5a3a',3.6,45);burst(P.x,P.y,10,'rgba(255,230,180,.8)',2.5,30,1,true,.3);flash(P.x,P.y,r+.8,'255,200,140',.25);
   barb_shake(.25,.06);SFX('quake',.1);breakBarrels(P.x,P.y,r);return .4},
 whirlwind(l,aim){const a=barb_aim(aim,3),dx=a.x-P.x,dy=a.y-P.y,d=Math.hypot(dx,dy);const dir=d>.4?{x:dx/d,y:dy/d}:barb_dir();
   if(d>.4){faceTo(P,a);startDash(dir.x,dir.y,4.6,.34,{iframes:false})}
   const old=G.spells.find(s=>s.k==='barb_whirl');if(old)old.t=.4;else G.spells.push({k:'barb_whirl',t:.4,a:0});
   for(const m of barb_mons(P.x+dir.x*.4,P.y+dir.y*.4,1.6)){barb_hit(m,.7+.1*l);knock(m,P,.15)}
   if(barb_leg('barb_bladestorm'))for(let i=0;i<2;i++){const an=Math.random()*6.283;G.proj.push({x:P.x,y:P.y,vx:Math.cos(an)*8,vy:Math.sin(an)*8,life:.6,own:'p',type:'barb_blade',dmg:wdmg(.45+.05*l),r:.3,col:'220,230,255',pierce:new Set()})}
   breakBarrels(P.x,P.y,1.6);SFX('swing',.08);SFX('wind',.3);P.swing=.2;return .3},
 groundBreaker(l,aim){const a=barb_aim(aim,5),an=Math.atan2(a.y-P.y,a.x-P.x);faceTo(P,a);P.swing=.2;barb_gbreakSpawn(P.x,P.y,an,l,1);
   burst(P.x+Math.cos(an)*.6,P.y+Math.sin(an)*.6,16,'#7a5a3a',3,50);barb_shake(.2,.06);SFX('heavy');SFX('quake',.1);return .5},
 titansFall(l,aim,tm){const tg=tm&&!tm.dead?tm:barb_aim(aim,5);let dx=tg.x-P.x,dy=tg.y-P.y,d=Math.hypot(dx,dy);const dur=.5,jump=d>.35;
   if(jump){dx/=d;dy/=d;d=Math.min(7,d)}const tx=P.x+(jump?dx*d:0),ty=P.y+(jump?dy*d:0);
   if(jump){faceTo(P,tg);startDash(dx,dy,d/dur,dur,{iframes:true})}
   G.spells.push({k:'barb_titan',t:dur,max:dur,l,tx,ty,landed:false,wave:0});
   burst(P.x,P.y,22,'#8a6a4a',3,60);burst(P.x,P.y,14,'rgba(255,200,120,.9)',2,90,1,true,.5);SFX('roar');SFX('dash');P.swing=.2;return .55},
 bloodRage(l){const mx=P.S.maxLife,cost=mx*.12;P.hp=Math.max(1,P.hp-cost);barb_buff('barb_blood',10+.3*l,l);barb_gain(25);
   if(typeof floatTxt==='function')floatTxt(P,'-'+Math.round(cost),'#ff4040');
   burst(P.x,P.y,30,'#a01010',3,70,1.2);burst(P.x,P.y,18,'rgba(255,40,30,.9)',2.5,60,1,true,.6);flash(P.x,P.y,3,'255,40,30',.45);ring(P.x,P.y,1.8,'255,60,40',.4);SFX('roar');SFX('hurt',.2);return .35},
 leapingFury(l,aim,tm){const n=Math.min(5,3+Math.floor(l/5)),mult=1.3+.18*l;let first=tm&&barb_ok(tm)?tm:null;
   if(!first){const a=barb_aim(aim,4);let bd=6;for(const m of barb_mons(P.x,P.y,6)){const dd=barb_D(m,a);if(dd<bd){bd=dd;first=m}}}
   if(!first){const d=barb_dir(),tx=P.x+d.x*3,ty=P.y+d.y*3;const from={x:P.x,y:P.y};blinkTo(tx,ty);G.spells.push({k:'barb_bounce',list:[],i:0,tt:9,mult,trail:[{a:from,b:{x:P.x,y:P.y},l:.35}],done:false,fin:.35});
     burst(P.x,P.y,14,'#8a6a4a',2.6,40);SFX('dash');SFX('swing');P.swing=.2;return .3}
   G.spells.push({k:'barb_bounce',first,n,mult,hit:new Set(),i:0,tt:0,trail:[],fin:0,cur:null});SFX('roar',.3);return .14*n+.1},
 berserk(l){barb_buff('barb_berserk',6+.1*l,l);barb_berserkFx();return .4},
});
function barb_berserkFx(){ring(P.x,P.y,3.5,'255,40,30',.6);ring(P.x,P.y,2,'255,140,100',.45);flash(P.x,P.y,5,'255,40,20',.6);burst(P.x,P.y,40,'rgba(255,40,30,.95)',4,110,1.4,true,1);burst(P.x,P.y,20,'#7a0a0a',3,70);
  barb_shake(.45,.12);SFX('bossroar',.5);SFX('roar',.3)}

/* ---------- persistent effects ---------- */
Object.assign(SPELLS,{
 barb_whirl:{upd(s,dt){s.t-=dt;s.a+=dt*22;if(s.t<=0)s.done=true},
   draw(s){const[sx,sy]=toS(P.x,P.y),al=barb_CL(s.t/.4,0,1);C.save();C.translate(sx,sy-20);C.scale(1,.5);C.lineCap='round';
     for(let k=0;k<3;k++){const a=s.a+k*2.094;C.strokeStyle=`rgba(230,240,255,${.55*al})`;C.lineWidth=4;C.beginPath();C.arc(0,0,62,a,a+1.3);C.stroke();
       C.strokeStyle=`rgba(255,200,140,${.3*al})`;C.lineWidth=9;C.beginPath();C.arc(0,0,54,a+.2,a+1.1);C.stroke()}C.restore();glowAt(sx,sy-20,70,`rgba(220,230,255,${.18*al})`)}},
 barb_land:{upd(s,dt){s.t-=dt;if(s.t>0)return;s.done=true;const r=1.7;
     for(const m of barb_mons(P.x,P.y,r)){barb_hit(m,.6+.02*(P.lvl||1));barb_stun(m,.8);knock(m,P,.5)}
     ring(P.x,P.y,r,'230,200,150',.4);burst(P.x,P.y,22,'#7a5a3a',3.2,40);flash(P.x,P.y,2.4,'255,210,150',.2);barb_shake(.18,.04);SFX('heavy',.05);breakBarrels(P.x,P.y,r)},
   draw(){}},
 barb_bolt:{upd(s,dt){s.t-=dt;if(s.t<=0)s.done=true},
   draw(s){const[sx,sy]=toS(s.x,s.y),al=barb_CL(s.t/s.max,0,1),H=180;C.save();C.lineCap='round';C.lineJoin='round';
     for(const[w,c]of[[7,`rgba(120,160,255,${.35*al})`],[2.5,`rgba(235,245,255,${al})`]]){C.strokeStyle=c;C.lineWidth=w;C.beginPath();C.moveTo(sx+s.pts[0],sy-H);
       for(let i=1;i<s.pts.length;i++)C.lineTo(sx+s.pts[i]*(1-i/s.pts.length),sy-H+H*i/s.pts.length);C.lineTo(sx,sy-6);C.stroke()}
     C.restore();glowAt(sx,sy-8,40,`rgba(170,200,255,${.5*al})`)}},
 barb_echo:{upd(s,dt){s.t-=dt;if(s.t>0)return;s.done=true;if(!P||P.dead||!barb_SH[s.id])return;try{barb_SH[s.id](s.l,true);if(barb_leg('barb_stormvoice'))barb_afterShout('echo',s.l)}catch(e){console.error(e)}},
   draw(s){if(!P)return;const[sx,sy]=toS(P.x,P.y),p=1-barb_CL(s.t/1.5,0,1);ringAt(sx,sy,30+p*60,`rgba(255,220,150,${.25*(1-p)})`,2)}},
 barb_gbreak:{upd(s,dt){for(const c of s.cracks)c.l-=dt;s.cracks=s.cracks.filter(c=>c.l>0);
     if(!s.end){s.tt-=dt;if(s.tt<=0){s.tt=.06;s.i++;const x=s.x+s.dx*s.i*.85,y=s.y+s.dy*s.i*.85;
       if(s.i>s.n||!free(x,y,.05)){s.end=true}else{
         for(const m of barb_mons(x,y,.95))if(!s.hit.has(m)){s.hit.add(m);barb_hit(m,s.mult);barb_stun(m,.8);applySt(m,'sunder',0,3)}
         breakBarrels(x,y,.9);s.cracks.push({x,y,a:Math.atan2(s.dy,s.dx)+barb_R(-.5,.5),l:1.4,j:[barb_R(-6,6),barb_R(-6,6),barb_R(-6,6)]});
         burst(x,y,10,'#6a5040',2.6,70,1.2);burst(x,y,6,'rgba(255,170,80,.9)',2,60,1,true,.4);flash(x,y,1.6,'255,170,90',.25);barb_shake(.1);SFX('break',.05)}}}
     if(s.end&&!s.cracks.length)s.done=true},
   draw(s){C.save();C.lineCap='round';for(const c of s.cracks){const[sx,sy]=toS(c.x,c.y),al=barb_CL(c.l/1.4,0,1),ca=Math.cos(c.a),sa=Math.sin(c.a);
       const[ax,ay]=toS(c.x-ca*.5,c.y-sa*.5),[bx,by]=toS(c.x+ca*.5,c.y+sa*.5),ux=bx-ax,uy=by-ay,ul=Math.hypot(ux,uy)||1,nx=-uy/ul,ny=ux/ul;
       const pts=[[0,0],[.3,c.j[0]],[.55,c.j[1]],[.8,c.j[2]],[1,0]].map(([q,o])=>[ax+ux*q+nx*o,ay+uy*q+ny*o*.5]);
       for(const[w,col]of[[6,`rgba(255,120,30,${.35*al})`],[2,`rgba(255,230,160,${.9*al})`]]){C.strokeStyle=col;C.lineWidth=w;C.beginPath();C.moveTo(pts[0][0],pts[0][1]);for(const p of pts)C.lineTo(p[0],p[1]);C.stroke()}
       glowAt(sx,sy,26,`rgba(255,140,50,${.3*al})`)}C.restore()}},
 barb_titan:{upd(s,dt){s.t-=dt;
     if(!s.landed&&s.t<=0){s.landed=true;s.wave=.8;const l=s.l,r=4.5+.05*l,mult=4+.45*l;
       for(const m of barb_mons(P.x,P.y,r)){barb_hit(m,mult);barb_stun(m,2.5);knock(m,P,1.2);applySt(m,'sunder',0,5)}
       for(let i=0;i<6;i++){const a=i/6*6.283+Math.random()*.4,rr=r*.75;tele({kind:'circle',x:P.x+Math.cos(a)*rr,y:P.y+Math.sin(a)*rr,r:1.3,t:.45+i*.09,own:'p',dmg:wdmg(1+.15*l),fx:'slam'})}
       ring(P.x,P.y,r,'255,200,120',.7);ring(P.x,P.y,r*.65,'255,240,200',.5);ring(P.x,P.y,r*1.25,'255,150,80',.9);flash(P.x,P.y,r+3,'255,200,130',.6);
       burst(P.x,P.y,60,'#7a5a3a',5.5,90,1.4);burst(P.x,P.y,40,'rgba(255,190,110,.95)',5,140,1.5,true,1);burst(P.x,P.y,20,'rgba(255,255,230,1)',3,180,1,true,.6);
       shake=Math.max(shake,.9);hitStop=Math.max(hitStop,.22);SFX('explode');SFX('quake',.05);SFX('bossroar',.4);breakBarrels(P.x,P.y,r)}
     if(s.landed){s.wave-=dt;if(s.wave<=0)s.done=true}},
   draw(s){if(!s.landed){const[sx,sy]=toS(s.tx,s.ty),p=1-barb_CL(s.t/s.max,0,1);ringAt(sx,sy,(4.5+.05*s.l)*45*(1-p*.6),`rgba(255,170,80,${.3+.5*p})`,2.5);glowAt(sx,sy,60+p*40,`rgba(255,160,70,${.15+.3*p})`);return}
     const[sx,sy]=toS(P.x,P.y),p=1-barb_CL(s.wave/.8,0,1),R=(4.5+.05*s.l)*45;
     for(let k=0;k<3;k++){const q=barb_CL(p*1.3-k*.15,0,1);if(q>0&&q<1)ringAt(sx,sy,R*q*1.2,`rgba(255,${210-k*40},${140-k*30},${.8*(1-q)})`,5-k)}
     glowAt(sx,sy,R*.8,`rgba(255,190,110,${.4*(1-p)})`)}},
 barb_bounce:{upd(s,dt){for(const t of s.trail)t.l-=dt;s.trail=s.trail.filter(t=>t.l>0);
     if(s.list){if(!s.trail.length)s.done=true;return}         // no-target hop: just fade the trail
     if(s.i>=s.n){if(!s.trail.length)s.done=true;return}
     s.tt-=dt;if(s.tt>0)return;
     let m=null;if(s.i===0)m=barb_ok(s.first)?s.first:null;else{let bd=4.5;for(const o of barb_mons(P.x,P.y,4.5))if(!s.hit.has(o)){const d=barb_D(o,P);if(d<bd){bd=d;m=o}}}
     if(!m){s.i=s.n;return}
     s.hit.add(m);s.i++;s.tt=.13;const from={x:P.x,y:P.y};blinkTo(m.x,m.y);barb_face(m);P.swing=.2;
     barb_hit(m,s.mult);barb_stun(m,.35);knock(m,P,.3);s.trail.push({a:from,b:{x:P.x,y:P.y},l:.4});
     burst(m.x,m.y,14,'rgba(255,90,60,.95)',3,50,1,true,.35);burst(P.x,P.y,10,'#7a5a3a',2.5,40);barb_shake(.14,.05);SFX('heavy',.03)},
   draw(s){C.save();C.lineCap='round';for(const t of s.trail){const[ax,ay]=toS(t.a.x,t.a.y),[bx,by]=toS(t.b.x,t.b.y),al=barb_CL(t.l/.4,0,1),mx=(ax+bx)/2,my=Math.min(ay,by)-40;
       for(const[w,c]of[[8,`rgba(255,60,40,${.3*al})`],[2.5,`rgba(255,220,190,${.8*al})`]]){C.strokeStyle=c;C.lineWidth=w;C.beginPath();C.moveTo(ax,ay-20);C.quadraticCurveTo(mx,my-20,bx,by-20);C.stroke()}}C.restore()}},
});

/* ---------- class registration ---------- */
CLASSES.barb={
  id:'barb',n:'Barbarian',blurb:'A towering tribal warrior who turns pain into rage and rage into ruin.',
  res:'rage',base:{str:30,dex:20,vit:30,ene:10},
  starters:['bash','groundStomp','battleShout'],specs:['twohand','warcry','berserker'],
  startBar:['bash',null,null,'groundStomp','battleShout',null],startSkills:{bash:1,battleShout:1},
  startGear:{weapon:'Bearded Axe',armor:'Quilted Armor'},sprite:'barb',
  moveName:'Leap',moveIcon:'leap',moveCd:1.2,
  move(){try{if(!P||P.dead)return false;let dir=null,d=4.5;
      const mv=typeof moveVec==='function'?moveVec():null;
      if(mv){dir=mv}else{const m=autoTarget(6.5);if(m){const dx=m.x-P.x,dy=m.y-P.y,dd=Math.hypot(dx,dy)||1;dir={x:dx/dd,y:dy/dd};d=Math.max(0,dd-((m.r||.3)+.55));faceTo(P,m)}else dir=barb_dir()}
      d=Math.min(6,d);const sp=15,dur=Math.max(.12,d/sp);
      if(d>.3)startDash(dir.x,dir.y,sp,dur,{iframes:true});
      G.spells.push({k:'barb_land',t:d>.3?dur:.08});
      burst(P.x,P.y,12,'#8a6a4a',2.2,40);SFX('dash',.1);P.swing=.2;return true}catch(e){console.error(e);return false}},
  sig:{n:'Ancestral Spirits',tiers:[
    {id:'stone',n:'Spirit of Stone',lvl:1,desc:'The mountain watches over you: +30% defense and 3% less damage taken.'},
    {id:'wolf',n:'Wolfblood',lvl:8,desc:'The wolf runs in your veins: +15% attack speed and +15% movement speed.'},
    {id:'thunder',n:'Thunderborn',lvl:15,desc:'The storm answers your blows: 12% of your hits call down lightning on the target and those beside it.'},
    {id:'blood',n:'Bloodfather',lvl:22,desc:'The first chieftain feasts with you: +4% life steal, and each kill grants 8 rage and heals 2% life.'},
    {id:'sky',n:'Sky-King',lvl:30,desc:'All the ancestors at once: every bonus above, and your rage never fades.'}]},
  calc(s){const B=P.buffs||{},sp=P.spec;
    s.lifeP+=10;s.dr+=3;                                                      // innate toughness: tankiest class
    if(B.barb_shout){const l=B.barb_shout.l||1;s.dmgP+=15+2*l;s.armorP+=20+4*l}
    if(B.barb_rally){const l=B.barb_rally.l||1;s.dmgP+=20+3*l;s.lifeP+=10+l}
    if(B.barb_taunt){const l=B.barb_taunt.l||1;s.armorP+=40+5*l;s.dr+=5}
    if(B.barb_reckless)s.dr-=20;
    if(B.barb_frenzy){const l=B.barb_frenzy.l||1;s.ias+=(B.barb_frenzy.n||1)*(6+.8*l)}
    if(B.barb_blood){const l=B.barb_blood.l||1;s.dmgP+=40+5*l;s.ll+=3}
    if(B.barb_berserk){const l=B.barb_berserk.l||1;s.ias+=80+4*l;s.dmgP+=25+2*l;s.noDie=1}
    const iw=sl('ironWill',s);if(iw&&(B.barb_shout||B.barb_rally||B.barb_taunt)){s.armorP+=30+8*iw;s.dr+=Math.min(20,Math.round(4+.8*iw))}
    const un=sl('unstoppable',s);if(un)s.dr+=Math.min(15,Math.round(3+.6*un));
    if(sp==='twohand'&&barb_twoHanded()){s.dmgP+=25;s.ias+=10}
    if(sp==='berserker'&&barb_dual())s.ias+=25;
    const t=barb_tier(),all=t==='sky';
    if(t==='stone'||all){s.armorP+=30;s.dr+=3}
    if(t==='wolf'||all){s.ias+=15;s.frw+=15}
    if(t==='blood'||all)s.ll+=4;
    s.barbThunder=(t==='thunder'||all)?1:0},
  onHit(m,d,kind){if(barb_ST.busy||!m||!P||!P.S)return;barb_ST.idle=0;barb_ST.busy=true;
    try{if(kind==='phys'||kind==='attack'||kind==null){
        const ex=barb_sl('executioner');if(ex&&!barb_ST.skill&&!m.dead&&m.max&&m.hp/m.max<.35&&d>0)dmgMon(m,d*(30+6*ex)/100,'phys');
        if(P.S.barbThunder&&!m.dead&&Math.random()<.12){const v=barb_wroll(.8);dmgMon(m,v,'lightning');for(const o of barb_mons(m.x,m.y,1.4))if(o!==m)dmgMon(o,v*.5,'lightning');barb_bolt(m.x,m.y);SFX('boom',.08)}}}
    catch(e){console.error(e)}finally{barb_ST.busy=false}},
  onKill(m){if(!P||!P.S)return;const ex=barb_sl('executioner');if(ex)barb_gain(3+Math.floor(ex/4));
    if(barb_tierHas('blood')){barb_gain(8);P.hp=Math.min(P.S.maxLife,P.hp+P.S.maxLife*.02)}},
  onHurt(d,m){barb_ST.idle=0;if(!P)return;if(P.buffs&&P.buffs.barb_berserk&&P.hp<1)P.hp=1;barb_undying()},
  update(dt){if(!P||!P.S||P.dead)return;barb_ST.idle+=dt;if(barb_ST.undyCd>0)barb_ST.undyCd-=dt;const S=P.S,mx=S.maxLife;
    if(P.buffs&&P.buffs.barb_berserk&&P.hp<1)P.hp=1;
    barb_undying();
    const un=barb_sl('unstoppable');if(un){if(P.slow)P.slow=0;if(P.stun)P.stun=0;if(P.hp<mx*.4)P.hp=Math.min(mx,P.hp+mx*(1+.15*un)/100*dt)}
    if(barb_tier()==='sky'&&barb_ST.idle>3&&P.mp>0)P.mp=Math.min(S.maxMana||100,P.mp+5*dt)},   // offsets engine rage decay (5/s after 3s idle)
};
function barb_undying(){if(!barb_leg('barb_undying')||barb_ST.undyCd>0||P.dead||P.hp<=0||P.hp>=P.S.maxLife*.25)return;barb_ST.undyCd=60;
  const l=Math.max(1,barb_sl('berserk'));P.buffs.barb_berserk={t:6+.1*l,l};calc();P.hp=Math.min(P.S.maxLife,P.hp+P.S.maxLife*.2);barb_berserkFx();msg('The Unbroken Heart roars to life!','c-unique')}

/* ---------- legendaries ---------- */
LEGEND.push(
 {n:'Worldsplitter',b:'Great Axe',spec:'twohand',cls:'barb',l:15,m:[['tree_twohand',3],['ed',190],['str',15],['life',50]],fx:'barb_worldsplit',
   desc:'Slam splits the earth: every Slam also tears a Ground Breaker fissure toward its target.'},
 {n:'Gravecleaver',b:'Greatsword',spec:'twohand',cls:'barb',l:12,m:[['tree_twohand',3],['ed',200],['ias',15],['crit',6]],fx:'barb_bladestorm',
   desc:'Whirlwind flings spinning steel: every spin hurls two piercing blade-waves outward.'},
 {n:'Horn of the First Tribe',b:'Horned War Helm',spec:'warcry',cls:'barb',l:10,m:[['tree_warcry',3],['life',60],['armor',50],['vit',12]],fx:'barb_echo',
   desc:"Your shouts echo: 1.5 seconds later every shout except Ancestors' Call strikes again at full strength."},
 {n:'Stormvoice Torc',b:'Amulet',spec:'warcry',cls:'barb',l:14,m:[['tree_warcry',2],['all',1],['life',40],['str',10]],fx:'barb_stormvoice',
   desc:'Every shout calls lightning down on up to 6 nearby enemies for 150% weapon damage, briefly stunning them.'},
 {n:'Twinfang',b:'War Axe',spec:'berserker',cls:'barb',l:10,m:[['tree_berserker',3],['ed',170],['ias',20],['ll',4]],fx:'barb_twinfury',
   desc:'Double Swing strikes a third time, and every strike cleaves all enemies in front of you for 50%.'},
 {n:'Heart of the Unbroken',b:'Wolfmantle',spec:'berserker',cls:'barb',l:12,m:[['tree_berserker',3],['life',80],['armor',60],['regen',5]],fx:'barb_undying',
   desc:'When your life falls below 25% you go Berserk and heal 20% of your life. Can happen once every 60 seconds.'}
);
Object.assign(MODTXT,{tree_twohand:v=>`+${v} to Two-Handed Skills`,tree_warcry:v=>`+${v} to Warcry Skills`,tree_berserker:v=>`+${v} to Berserker Skills`});

/* ---------- sprites ---------- */
function barb_armor(a,paint){if(!a)return;const c=a.c||'#8a7458',dk=shade(c,.42),lt=shade(c,1.25);
  switch(a.v){
   case'fur':case'pelt':PG([-12,-47,-4,-47,-3,-20,-11,-20],lt,dk);PG([4,-47,12,-47,11,-20,3,-20],lt,dk);
     for(let y=-44;y<-22;y+=4){L([-12,y,-14,y+3],1.4,shade(c,.6));L([12,y,14,y+3],1.4,shade(c,.6))}
     L([-4,-46,-3,-21],1.2,shade(c,1.5));L([4,-46,3,-21],1.2,shade(c,1.5));break;
   case'robe':PG([-5,-47,5,-47,6,-6,-6,-6],lt,dk);L([-5,-47,5,-47],1.4,'#d8b050');PG([-3,-30,3,-30,0,-24],shade(c,1.6));break;
   case'chain':PG([-12,-47,12,-47,12,-16,0,-14,-11,-16],lt,dk);for(let y=-44;y<-17;y+=3.5)for(let x=-9;x<11;x+=3.5)E(x+(Math.round(y)%7?1.5:0),y,.75,.55,'rgba(255,255,255,.35)');break;
   case'scale':PG([-12,-47,12,-47,12,-17,0,-15,-11,-17],lt,dk);for(let y=-43;y<-18;y+=3.5)for(let x=-9;x<11;x+=3.6)Qc(x-1.8,y,x,y+2.4,x+1.8,y,1,'rgba(0,0,0,.35)');break;
   case'plate':PG([-11,-46,11,-46,10,-20,0,-17,-10,-20],lt,dk);L([1,-44,1,-21],1.2,'rgba(255,255,255,.35)');Qc(-8,-36,0,-32,9,-36,1.2,'rgba(0,0,0,.3)');PG([-10,-21,11,-21,12,-15,-11,-15],shade(c,.9),shade(c,.4));break;
   case'bone':L([-10,-47,9,-21],2.6,'#5a4030');L([10,-47,-9,-21],2.6,'#5a4030');for(let k=0;k<4;k++)Qc(-8,-41+k*5,1,-38+k*5,10,-41+k*5,2,c);E(0,-34,3,3.4,'#f0e8d0','#8a8270');E(-1,-34,.8,1,'#1a0808');E(1.2,-34,.8,1,'#1a0808');break;
   case'bark':PG([-12,-47,12,-47,12,-18,0,-16,-11,-18],lt,dk);for(const[x,y]of[[-6,-40],[5,-32],[-4,-25],[6,-42]])PG([x-3,y-3,x+3,y-3,x+3,y+3,x-3,y+3],shade(c,1.1),shade(c,.5));break;
   case'light':default:L([-11,-46,9,-21],3.2,shade(c,.55));L([-11,-46,9,-21],1.2,lt);E(-10,-45,4.2,3,lt,dk);PG([-11,-24,11,-24,11,-19,-11,-19],shade(c,.8),dk);
  }
  if(a.g)GL(0,-32,20,a.g)}
SPR.barb=(t,mv,sw,ex)=>{ex=ex||{};const lk=ex.lk||(ex.armor||ex.wpn||ex.helm?ex:{});
  const rage=ex.raging!=null?!!ex.raging:barb_ragingNow();
  const w=mv?Math.sin(t*10):0,bob=mv?Math.abs(Math.cos(t*10))*1.8:Math.sin(t*2)*.7,br=Math.sin(t*2)*.5,lu=barb_CL(sw/.2,0,1);C.translate(0,-bob);
  const skin='#e2a878',skinD='#7a4a2a',paint=rage?'#ff4a2a':'#3a6ad0',fur='#7a5a3c',furD='#2a1a0c',furL='#b08a60',hair='#6a3c1c',hairD='#1e0e06';
  const boot=lk.boots||'#4a3420',glv=lk.gloves||'#5a3a20',ar=lk.armor,wp=lk.wpn,off=lk.off;
  // fur cloak behind
  if(!lk.cape)PG([-12,-49,4,-49,2,-12,-9,-7,-19+w*2,-10],fur,furD);if(!lk.cape)for(let k=0;k<6;k++)L([-17+k*3+w*.4,-10+(k%2)*2,-18+k*3+w*.8,-5+(k%2)*2],1.6,furD);
  // legs
  L([-4,-19,-4-w*5,-2],6.2,'#3a2818');E(-4-w*5,-2,4.8,2.6,shade(boot,.9),shade(boot,.4));L([-4-w*4.2,-9,-4-w*5,-4],6.8,shade(fur,.8));
  L([4,-19,4+w*5,-2],6.6,'#4a3420');E(4+w*5,-2,5,2.7,shade(boot,1.1),shade(boot,.45));L([4+w*4.2,-9,4+w*5,-4],7,fur);
  // back arm (+ dual-wielded weapon)
  const dualW=off&&off.wpn,ab=dualW?(sw>0?.9-2*lu:-.2+(mv?-w*.1:0)):(mv?-w*.12:0)+.15;
  C.save();C.translate(-9,-43);C.rotate(ab);L([0,0,-2,9],6,shade(skin,.85));L([-2,9,-2,15],5.4,shade(skin,.85));L([-2,11,-2,15],6,shade(glv,.85));L([-.5,2,-2,7],1.6,paint);E(-2,16.5,2.8,2.8,shade(skin,.85));
  if(dualW){C.translate(-2,16.5);drawWpn(off.v,off.c,off.g,t)}C.restore();
  // kilt + bare torso
  PG([-11,-23,11,-23,12,-9,7,-12,2,-7,-3,-12,-8,-8,-12,-10],'#5a3e26','#2a1a0c');for(const x of[-9,-4,1,6,10])L([x,-21,x+.5,-11],1,'rgba(0,0,0,.3)');
  PG([-12,-48,12,-48,11,-21,0,-18,-10,-21],'#eab488','#8a5232');
  Qc(-9,-38,-3,-34,0,-39,1.1,'rgba(90,40,20,.5)');Qc(1,-39,5,-34,10,-38,1.1,'rgba(90,40,20,.5)');L([0.5,-33,0.5,-22],.9,'rgba(90,40,20,.45)');
  for(const y of[-31,-27,-23.5])L([-3.5,y,4.5,y],.8,'rgba(90,40,20,.35)');
  // war paint (glows when raging)
  L([-8,-45,-5,-40,-8,-35],2,paint);L([8,-45,5,-40,8,-35],2,paint);L([-2,-30,0.5,-26,3,-30],1.6,paint);
  if(rage){GL(-6,-40,10,'rgba(255,70,30,.6)');GL(6,-40,10,'rgba(255,70,30,.6)');GL(0,-30,18,'rgba(255,60,30,.35)')}
  barb_armor(ar,paint);
  // belt
  PG([-11.5,-24,11.5,-24,11.5,-19.5,-11.5,-19.5],'#5a3a1e','#24140a');E(0.5,-21.8,3,2.6,'#f0e8d0','#8a8270');E(-.6,-22.3,.7,.8,'#1a0808');E(1.6,-22.3,.7,.8,'#1a0808');
  // fur mantle over shoulders
  E(-9,-47,8.5,5.5,furL,furD);E(9,-47,8.5,5.5,furL,furD);E(0,-49,9,4,furL,furD);
  for(let k=0;k<9;k++){const x=-16+k*4;L([x,-45+(k%2),x+(k<4?-1:1),-41+(k%3)],1.6,k%2?furD:fur)}
  // hair behind + braid
  PG([-6,-61,-9,-50,-6,-43,-2,-50,0,-61],hair,hairD);for(let k=0;k<4;k++)E(-7.5-k*.3,-44+k*3,1.6,1.9,hair,hairD);E(-8.6,-32.5,1.2,1.2,'#d8b050');
  // head
  E(1.5,-50,4,3,'#d89a6a');E(2,-56,6.6,7.6,'#eab488','#8a5232');
  PG([0,-53,9,-53,8.5,-46,5.5,-41,3,-45,-.5,-49],'#7a4824','#2a1408');for(let k=0;k<3;k++)E(5.8-k*.2,-41+k*2.6,1.4,1.7,'#7a4824','#2a1408');E(5.4,-33.8,1.1,1.1,'#d8b050');
  E(5.6,-57,1.1,1.2,rage?'#ffd0a0':'#1a1008');L([3.5,-59.2,8,-58.5],1.5,'#3a2010');L([3.2,-55,8.2,-54.2],1.6,paint);L([1,-55,0,-52],1.2,paint);
  if(rage){GL(5.6,-57,6,'rgba(255,90,40,.95)');GL(5.5,-54.5,9,'rgba(255,70,30,.45)')}
  if(lk.helm)drawHelm(lk.helm);else{PG([-5,-59,-3,-64,3,-65.5,8,-62,8.8,-58,4,-60.5,-1,-59.5],hair,hairD);E(-2,-65,2.4,2,hair,hairD);L([-2,-63.5,-2.5,-61],1,'#d8b050')}
  // front arm + weapon
  let a;if(sw>0)a=-1.5+2.6*(1-lu);else a=.12+(mv?w*.08:br*.03);
  C.save();C.translate(10,-43);C.rotate(a);L([0,0,3,8],6.4,skin);L([3,8,4,15],5.8,skin);L([3,10.5,4,15],6.4,glv);L([1,1.5,2.6,6],1.8,paint);if(rage)GL(2,4,6,'rgba(255,70,30,.5)');E(4,16.5,3,3,skin,skinD);
  C.translate(4,16.5);if(wp)drawWpn(wp.v,wp.c,wp.g,t);C.restore();
  if(off&&!off.wpn)drawOff(off);
  if(sw>0&&lu<.6&&lu>.05){const k=1-lu;GL(16,-46+k*20,16,`rgba(255,${rage?120:230},${rage?80:200},${.35*(1-k)})`)}
};
SPR.barb_ancestor=(t,mv,sw)=>{C.globalAlpha*=.72;const f=Math.sin(t*3)*2,w=mv?Math.sin(t*9):0,lu=barb_CL(sw/.2,0,1);C.translate(0,-5-f);
  GL(0,-34,44,'rgba(130,190,255,.32)');const c1='#e6f2ff',c2='#4a6a9a',c3='#a8c8f0';
  PG([-10,-22,10,-22,7,-6,2,2+w*2,-2,-2,-6,4-w*2,-8,-8],c3,'rgba(80,120,180,.2)');                 // wispy legs
  PG([-11,-49,4,-49,2,-14,-16+w*2,-12],'#9ab8e0','#2a4a7a');                                          // spirit cloak
  PG([-12,-48,12,-48,11,-21,0,-18,-10,-21],c1,c2);Qc(-9,-38,-3,-34,0,-39,1,'rgba(40,70,130,.6)');Qc(1,-39,5,-34,10,-38,1,'rgba(40,70,130,.6)');
  L([-8,-45,-5,-40,-8,-35],1.8,'#9ae8ff');L([8,-45,5,-40,8,-35],1.8,'#9ae8ff');GL(0,-40,16,'rgba(150,230,255,.5)');
  E(-9,-47,8,5,c3,c2);E(9,-47,8,5,c3,c2);
  E(2,-56,6.4,7.4,c1,c2);PG([0,-53,9,-53,8,-45,5,-39,3,-45,-.5,-49],'#d8ecff','#6a8ab8');
  PG([-6,-50,-5.5,-59,1.5,-62,8.5,-58,8.5,-52],'#b8d0f0','#3a5a8a');Qc(-4,-59,-11,-63,-10,-72,2.6,'#f0f8ff');Qc(6,-60,13,-63,13,-72,2.6,'#f0f8ff');
  E(5.6,-56.5,1.3,1.1,'#ffffff');GL(5.6,-56.5,7,'rgba(170,230,255,.95)');
  const a=sw>0?-1.5+2.6*(1-lu):.15;C.save();C.translate(10,-43);C.rotate(a);L([0,0,3,8],6,c3);L([3,8,4,15],5.4,c3);E(4,16.5,2.8,2.8,c1,c2);C.translate(4,16.5);
  drawWpn('gaxe','#d8ecff','rgba(150,210,255,.8)',t);C.restore();
  for(let k=0;k<3;k++){const y=-6-((t*30+k*14)%40);GL(-4+k*4+Math.sin(t*4+k)*3,y,5,'rgba(180,230,255,.6)')}};

/* ---------- skill icons ---------- */
Object.assign(SKBG,{bash:['#6a4a28','#160c04'],bshout:['#7a4018','#1a0804'],stomp:['#5a4a30','#120e06'],leap:['#4a5a6a','#0a1016'],
  slam:['#5a3a20','#140a04'],reckless:['#7a1a10','#1a0402'],whirl:['#4a5a6a','#0a1218'],gbreak:['#5a3a18','#140800'],execute:['#4a1010','#100202'],titan:['#7a4a18','#1a0c02'],
  rally:['#7a6020','#1a1404'],thowl:['#4a2a6a','#0e0618'],taunt:['#6a2a18','#160604'],ironwill:['#4a4e56','#0e1014'],thunder:['#2a3a7a','#04081a'],ancestors:['#2a4a6a','#04101a'],
  fstrikes:['#7a2a10','#1a0602'],dswing:['#5a4a40','#12100c'],bloodrage:['#6a0a0a','#160000'],lfury:['#6a2a2a','#140606'],unstop:['#5a4a38','#120e0a'],berserk:['#8a1008','#1a0200']});
const barb_axeHead=(g,fl,x,y,s,a,col)=>{g.save();g.translate(x,y);g.rotate(a);g.scale(s,s);fl(col||'#d8dce4',()=>{g.moveTo(0,-2);g.lineTo(12,-10);g.quadraticCurveTo(16,0,12,10);g.lineTo(0,2);g.closePath()});g.restore()};
Object.assign(SKDRAW,{
 bash(g,glow,st,fl){glow(42,22,18,'rgba(255,170,80,.8)');g.globalCompositeOperation='source-over';st(5,'#8a6038',()=>{g.moveTo(12,56);g.lineTo(38,24)});barb_axeHead(g,fl,38,24,1.4,-.9);
   g.globalCompositeOperation='lighter';for(let i=0;i<6;i++){const a=i/6*6.28;st(2.5,'rgba(255,230,170,.9)',()=>{g.moveTo(46+Math.cos(a)*6,18+Math.sin(a)*6);g.lineTo(46+Math.cos(a)*13,18+Math.sin(a)*13)})}},
 bshout(g,glow,st,fl){glow(20,32,18,'rgba(255,150,60,.8)');for(let i=0;i<3;i++)st(4-i*.6,`rgba(255,${210-i*30},120,${.95-i*.2})`,()=>g.arc(18,32,12+i*10,-.8,.8));
   fl('rgba(255,240,200,.95)',()=>{g.moveTo(8,24);g.lineTo(20,32);g.lineTo(8,40);g.closePath()})},
 stomp(g,glow,st,fl){glow(32,48,26,'rgba(255,190,110,.55)');for(let i=0;i<3;i++)st(3,`rgba(255,220,160,${.9-i*.25})`,()=>g.ellipse(32,50,10+i*8,3+i*3,0,Math.PI,0));
   g.globalCompositeOperation='source-over';fl('#6a4626',()=>{g.moveTo(22,10);g.lineTo(38,10);g.lineTo(40,36);g.lineTo(46,40);g.lineTo(46,46);g.lineTo(20,46);g.closePath()});st(2,'#2a1a0a',()=>{g.moveTo(22,22);g.lineTo(38,22)})},
 leap(g,glow,st,fl){st(3,'rgba(200,230,255,.6)',()=>{g.moveTo(8,52);g.quadraticCurveTo(28,-4,50,46)});glow(50,48,14,'rgba(255,200,120,.8)');
   for(let i=0;i<3;i++)st(2.5,'rgba(255,220,170,.9)',()=>{g.moveTo(50,48);g.lineTo(40+i*10,58)});g.globalCompositeOperation='source-over';fl('#d8a070',()=>g.ellipse(30,22,5,5,0,0,7));fl('#7a5a3c',()=>{g.moveTo(24,26);g.lineTo(36,26);g.lineTo(34,38);g.lineTo(26,38);g.closePath()})},
 slam(g,glow,st,fl){glow(32,50,24,'rgba(255,180,90,.7)');for(let i=0;i<2;i++)st(3,`rgba(255,220,160,${.9-i*.3})`,()=>g.ellipse(32,52,12+i*10,4+i*3,0,0,6.283));
   g.globalCompositeOperation='source-over';st(5,'#7a5434',()=>{g.moveTo(32,8);g.lineTo(32,42)});fl('#c8ccd4',()=>g.rect(18,34,28,12));st(1.5,'#fff',()=>{g.moveTo(18,34);g.lineTo(46,34)})},
 reckless(g,glow,st,fl){glow(32,32,28,'rgba(255,40,20,.6)');st(7,'rgba(255,200,170,.95)',()=>{g.moveTo(8,10);g.quadraticCurveTo(40,20,56,56)});st(2,'#fff',()=>{g.moveTo(10,11);g.quadraticCurveTo(40,21,54,54)});
   for(const[x,y]of[[18,40],[26,50],[40,58]])glow(x,y,4,'rgba(255,30,20,.95)')},
 whirl(g,glow,st,fl){glow(32,32,26,'rgba(200,220,255,.5)');for(let i=0;i<4;i++)st(3.5,`rgba(220,235,255,${.95-i*.18})`,()=>g.arc(32,32,8+i*6,i*1.6,i*1.6+3.6));
   for(let i=0;i<3;i++){const a=i*2.09;barb_axeHead(g,fl,32+Math.cos(a)*24,32+Math.sin(a)*24,.8,a+1.57)}},
 gbreak(g,glow,st,fl){glow(32,40,28,'rgba(255,140,40,.55)');st(6,'rgba(255,150,40,.7)',()=>{g.moveTo(8,58);g.lineTo(20,44);g.lineTo(28,48);g.lineTo(38,30);g.lineTo(46,32);g.lineTo(56,10)});
   st(2,'rgba(255,240,190,1)',()=>{g.moveTo(8,58);g.lineTo(20,44);g.lineTo(28,48);g.lineTo(38,30);g.lineTo(46,32);g.lineTo(56,10)});
   g.globalCompositeOperation='source-over';for(const[x,y]of[[16,36],[34,22],[48,44]])fl('#7a6a5a',()=>g.rect(x,y,5,5))},
 execute(g,glow,st,fl){glow(32,36,24,'rgba(255,40,40,.5)');g.globalCompositeOperation='source-over';fl('#e8e0c8',()=>g.ellipse(32,32,13,14,0,0,7));fl('#e8e0c8',()=>g.rect(25,40,14,8));
   fl('#2a0808',()=>g.ellipse(26,31,3.5,4,0,0,7));fl('#2a0808',()=>g.ellipse(38,31,3.5,4,0,0,7));fl('#2a0808',()=>{g.moveTo(32,36);g.lineTo(30,40);g.lineTo(34,40)});
   g.globalCompositeOperation='lighter';st(4,'rgba(255,60,40,.95)',()=>{g.moveTo(8,56);g.lineTo(56,8)});glow(26,31,4,'rgba(255,40,30,1)');glow(38,31,4,'rgba(255,40,30,1)')},
 titan(g,glow,st,fl){glow(32,48,30,'rgba(255,170,70,.7)');for(let i=0;i<3;i++)st(3,`rgba(255,${230-i*40},150,${.95-i*.25})`,()=>g.ellipse(32,50,10+i*9,3.5+i*3,0,0,6.283));
   for(let i=0;i<3;i++)st(4-i,`rgba(255,220,160,${.8-i*.2})`,()=>{g.moveTo(26+i*6,4);g.lineTo(28+i*4,34)});glow(32,40,10,'rgba(255,255,230,1)');
   g.globalCompositeOperation='source-over';fl('#7a5a3c',()=>{g.moveTo(24,22);g.lineTo(40,22);g.lineTo(36,40);g.lineTo(28,40);g.closePath()})},
 rally(g,glow,st,fl){glow(32,30,26,'rgba(255,210,90,.6)');g.globalCompositeOperation='source-over';st(3,'#6a4a2a',()=>{g.moveTo(18,58);g.lineTo(18,8)});
   fl('#c83020',()=>{g.moveTo(19,10);g.lineTo(48,14);g.lineTo(40,22);g.lineTo(48,30);g.lineTo(19,30);g.closePath()});g.globalCompositeOperation='lighter';
   for(let i=0;i<2;i++)st(3,'rgba(255,240,170,.95)',()=>{g.moveTo(32+i*10,54);g.lineTo(38+i*10,44);g.lineTo(44+i*10,54)})},
 thowl(g,glow,st,fl){glow(22,34,18,'rgba(190,120,255,.8)');for(let i=0;i<4;i++)st(3,`rgba(220,170,255,${.95-i*.2})`,()=>{const r=10+i*9;g.moveTo(22+r*.6,34-r*.8);g.lineTo(22+r*.9,34-r*.3);g.lineTo(22+r*.75,34);g.lineTo(22+r*.9,34+r*.3);g.lineTo(22+r*.6,34+r*.8)});
   glow(18,30,3,'rgba(255,255,255,1)')},
 taunt(g,glow,st,fl){glow(32,32,14,'rgba(255,140,90,.8)');for(const a of[0,1.57,3.14,4.71]){const cx=32+Math.cos(a)*22,cy=32+Math.sin(a)*22,tx=32+Math.cos(a)*10,ty=32+Math.sin(a)*10;
     st(3.5,'rgba(255,200,160,.95)',()=>{g.moveTo(cx,cy);g.lineTo(tx,ty)});fl('rgba(255,200,160,.95)',()=>{g.moveTo(tx,ty);g.lineTo(tx+Math.cos(a+2.6)*6,ty+Math.sin(a+2.6)*6);g.lineTo(tx+Math.cos(a-2.6)*6,ty+Math.sin(a-2.6)*6);g.closePath()})}},
 ironwill(g,glow,st,fl){g.globalCompositeOperation='source-over';fl('#8a9098',()=>{g.moveTo(32,8);g.lineTo(52,16);g.lineTo(48,40);g.lineTo(32,56);g.lineTo(16,40);g.lineTo(12,16);g.closePath()});
   st(2,'#3a3e44',()=>{g.moveTo(32,12);g.lineTo(32,52)});g.globalCompositeOperation='lighter';glow(32,30,12,'rgba(255,200,120,.8)');st(2.5,'rgba(255,230,170,.95)',()=>{g.moveTo(26,24);g.lineTo(32,36);g.lineTo(38,24)})},
 thunder(g,glow,st,fl){glow(32,36,28,'rgba(120,160,255,.6)');fl('rgba(230,240,255,.98)',()=>{g.moveTo(36,4);g.lineTo(20,34);g.lineTo(30,34);g.lineTo(24,60);g.lineTo(46,26);g.lineTo(35,26);g.lineTo(42,4);g.closePath()});
   for(let i=0;i<2;i++)st(2,`rgba(170,200,255,${.8-i*.3})`,()=>g.arc(32,34,20+i*8,0,6.283))},
 ancestors(g,glow,st,fl){glow(32,34,26,'rgba(140,200,255,.6)');fl('rgba(220,238,255,.85)',()=>{g.moveTo(20,18);g.lineTo(44,18);g.lineTo(46,40);g.lineTo(32,54);g.lineTo(18,40);g.closePath()});
   st(3,'rgba(240,250,255,.95)',()=>{g.moveTo(20,20);g.quadraticCurveTo(8,14,10,2)});st(3,'rgba(240,250,255,.95)',()=>{g.moveTo(44,20);g.quadraticCurveTo(56,14,54,2)});
   g.globalCompositeOperation='source-over';fl('#1a3050',()=>g.rect(22,30,8,4));fl('#1a3050',()=>g.rect(34,30,8,4));g.globalCompositeOperation='lighter';glow(26,32,5,'#a0e8ff');glow(38,32,5,'#a0e8ff')},
 fstrikes(g,glow,st,fl){glow(32,32,26,'rgba(255,90,40,.55)');for(let i=0;i<4;i++)st(3.5,`rgba(255,${200-i*25},150,${.95-i*.15})`,()=>{g.moveTo(10+i*6,12+i*2);g.lineTo(30+i*7,52-i*2)});
   glow(50,16,8,'rgba(255,220,160,.9)')},
 dswing(g,glow,st,fl){glow(32,32,24,'rgba(255,200,140,.45)');g.globalCompositeOperation='source-over';st(4,'#7a5434',()=>{g.moveTo(12,56);g.lineTo(44,14)});st(4,'#7a5434',()=>{g.moveTo(52,56);g.lineTo(20,14)});
   barb_axeHead(g,fl,44,14,1,-.9);barb_axeHead(g,fl,20,14,1,-2.2)},
 bloodrage(g,glow,st,fl){glow(32,38,26,'rgba(255,20,10,.7)');fl('rgba(200,20,20,.98)',()=>{g.moveTo(32,8);g.quadraticCurveTo(50,34,44,44);g.quadraticCurveTo(32,60,20,44);g.quadraticCurveTo(14,34,32,8)});
   glow(28,40,6,'rgba(255,200,180,.9)');for(const x of[14,50])st(2.5,'rgba(255,120,80,.9)',()=>{g.moveTo(x,50);g.quadraticCurveTo(x+(x<32?-4:4),36,x,24)})},
 lfury(g,glow,st,fl){glow(32,32,26,'rgba(255,70,50,.45)');st(3,'rgba(255,210,180,.95)',()=>{g.moveTo(8,50);g.quadraticCurveTo(14,20,22,40);g.quadraticCurveTo(30,12,40,34);g.quadraticCurveTo(48,10,56,26)});
   for(const[x,y]of[[22,42],[40,36],[56,28]])glow(x,y,6,'rgba(255,60,40,.95)')},
 unstop(g,glow,st,fl){glow(32,32,24,'rgba(255,170,90,.5)');for(const[x,y,a]of[[16,40,.6],[48,24,.6]])st(4,'rgba(200,200,210,.95)',()=>g.ellipse(x,y,8,5,a,0,6.283));
   st(5,'rgba(255,220,170,.95)',()=>{g.moveTo(28,20);g.lineTo(36,44)});glow(32,32,8,'rgba(255,255,230,1)');for(let i=0;i<4;i++){const a=i*1.57+.7;st(2,'rgba(255,220,160,.9)',()=>{g.moveTo(32+Math.cos(a)*8,32+Math.sin(a)*8);g.lineTo(32+Math.cos(a)*15,32+Math.sin(a)*15)})}},
 berserk(g,glow,st,fl){glow(32,32,30,'rgba(255,30,10,.75)');fl('rgba(255,90,40,.9)',()=>{g.moveTo(16,50);g.quadraticCurveTo(10,30,20,10);g.quadraticCurveTo(24,24,32,6);g.quadraticCurveTo(40,24,44,10);g.quadraticCurveTo(54,30,48,50);g.closePath()});
   g.globalCompositeOperation='source-over';fl('#2a0404',()=>g.ellipse(32,38,11,12,0,0,7));g.globalCompositeOperation='lighter';glow(27,36,5,'rgba(255,240,180,1)');glow(37,36,5,'rgba(255,240,180,1)');
   st(2,'rgba(255,200,150,.9)',()=>{g.moveTo(26,44);g.lineTo(38,44)})},
});

/* ---------- safety: CAST/MELEE never throw ---------- */
for(const id of['bash','battleShout','groundStomp','slam','recklessSwing','whirlwind','groundBreaker','titansFall','rallyingCry','terrifyingHowl','taunt','thunderShout','ancestorsCall',
  'frenzyStrikes','doubleSwing','bloodRage','leapingFury','berserk']){
  const f=CAST[id];if(f)CAST[id]=(l,aim,tm,src)=>{try{return f(l,aim,tm,src)||0}catch(e){console.error('[barb] '+id,e);return 0}};
  const g=MELEE[id];if(g)MELEE[id]=(m,l)=>{try{return g(m,l)}catch(e){console.error('[barb] melee '+id,e)}}}
for(const k of['barb_whirl','barb_land','barb_bolt','barb_echo','barb_gbreak','barb_titan','barb_bounce']){const S=SPELLS[k],u=S.upd,d=S.draw;
  S.upd=(s,dt)=>{try{u(s,dt)}catch(e){console.error('[barb] '+k,e);s.done=true}};S.draw=(s,tm)=>{try{d(s,tm)}catch(e){s.done=true}}}
