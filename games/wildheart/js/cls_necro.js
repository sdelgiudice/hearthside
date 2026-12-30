'use strict';
/* ============ Wildheart class module: Necromancer (master of the dead) ============
   Resource: Mana, plus Essence (P.ess 0-100, filled by the engine on kills; this module adds more and spends it).
   Corpses EMPOWER minions: you can always raise, but raising on a corpse gives +50% life/damage and refunds half the mana.
   Curse state lives on monsters in m.necro_c = {key: expiry on necro_clk, doomD:[min,max]} (own object, so no engine
   status-timer code ever touches it). Bone Armor absorbs damage through CLASSES.necro.onHurt (returns reduced damage)
   and also grants a flat +10% damage reduction (s.dr) while active. */

/* ---------- small helpers (contract-safe) ---------- */
let necro_clk=0;
const necro_d=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const necro_rf=(a,b)=>a+Math.random()*(b-a);
const necro_cl=(v,a,b)=>v<a?a:v>b?b:v;
const necro_GREEN='130,255,140',necro_PURP='170,90,255',necro_BONE='235,225,200';
function necro_msg(t){if(typeof msg==='function')msg(t)}
function necro_inTown(){return !!(typeof G!=='undefined'&&G&&G.town)}
function necro_mons(){return (typeof G!=='undefined'&&G&&G.mons)||[]}
function necro_bossOn(m){return m.kind!=='B'||(typeof BOSS!=='undefined'&&BOSS===m)}
function necro_ok(m){return m&&!m.dead&&!m.dormant&&necro_bossOn(m)}
function necro_sl(id){return (typeof P!=='undefined'&&P&&P.S)?sl(id):0}
function necro_lvl(){return (typeof P!=='undefined'&&P&&P.lvl)||1}
function necro_pm(){const S=typeof P!=='undefined'&&P&&P.S;return S?(S.petMul||1+(S.petPct||0)/100):1}
function necro_leg(k){return !!(typeof P!=='undefined'&&P&&P.S&&P.S.leg&&P.S.leg[k])}
function necro_spec(k){return typeof P!=='undefined'&&P&&P.spec===k}
function necro_boneMul(){return 1+(necro_spec('bone')?.3:0)}
function necro_curseMul(){return necro_spec('curses')?1.5:1}
function necro_curseR(r){return r*(necro_spec('curses')?1.2:1)}
function necro_ccost(c){return Math.round(c*(necro_spec('curses')?.75:1))}
function necro_ess(n){P.ess=necro_cl((P.ess||0)+n,0,100)}
function necro_dir(){const d=P.dir||{x:1,y:0},n=Math.hypot(d.x,d.y)||1;return{x:d.x/n,y:d.y/n}}
function necro_aimDir(aim){const dx=aim.x-P.x,dy=aim.y-P.y,n=Math.hypot(dx,dy);return n>.05?{x:dx/n,y:dy/n}:necro_dir()}
function necro_mul(dm,k){return[dm[0]*k,dm[1]*k]}
function necro_roll(dm){return necro_rf(dm[0],dm[1])}
function necro_area(x,y,r,fn){for(const m of necro_mons().slice())if(necro_ok(m)&&Math.hypot(m.x-x,m.y-y)<r+(m.r||.3))fn(m)}
function necro_nearest(pt,r){let b=null,bd=r;for(const m of necro_mons())if(necro_ok(m)){const d=necro_d(m,pt);if(d<bd){bd=d;b=m}}return b}
function necro_face(t){if(typeof faceTo==='function')faceTo(P,t);P.path=[];P.tgt=null}
function necro_target(aim,tm,maxR){
  if(tm&&!tm.dead)return{x:tm.x,y:tm.y};const d=necro_d(aim,P);
  if(d<=maxR)return{x:aim.x,y:aim.y};const k=maxR/(d||1);return{x:P.x+(aim.x-P.x)*k,y:P.y+(aim.y-P.y)*k}}
function necro_spot(aim,src,r){
  let pos=src==='mouse'&&walk(aim.x,aim.y)&&necro_d(aim,P)<6&&clearLine(P,aim)?{x:aim.x,y:aim.y}:null;
  if(!pos){const d=necro_dir();pos={x:P.x+d.x*.8,y:P.y+d.y*.8}}
  if(!free(pos.x,pos.y,r||.2))pos={x:P.x,y:P.y};return pos}
function necro_corpse(aim){if(typeof takeCorpse!=='function')return null;return takeCorpse(aim.x,aim.y,3)||takeCorpse(P.x,P.y,6)}
function necro_ess_ok(n){return (P.ess||0)>=n}

/* ---------- curses ---------- */
const necro_CURSECOL={weaken:'190,120,255',siphon:'255,70,90',terror:'255,200,90',wither:'150,200,255',doom:'140,255,110'};
function necro_has(m,k){return !!(m&&m.necro_c&&m.necro_c[k]>necro_clk)}
function necro_cursed(m){if(!m||!m.necro_c)return false;for(const k in necro_CURSECOL)if(m.necro_c[k]>necro_clk)return true;return false}
function necro_curse(m,k,dur,extra){if(!m||m.dead)return;m.necro_c=m.necro_c||{};m.necro_c[k]=Math.max(m.necro_c[k]||0,necro_clk+dur);const bm=m.kind==='B'?.35:1;
  if(k==='weaken')applySt(m,'weaken',0,dur);
  else if(k==='terror')applySt(m,'fear',0,dur*bm);
  else if(k==='wither'){applySt(m,'chill',0,dur);applySt(m,'sunder',0,dur)}
  else if(k==='siphon')m.necro_c.siphonP=Math.max(m.necro_c.siphonP||0,extra||.05);
  else if(k==='doom')m.necro_c.doomD=extra||m.necro_c.doomD||[10,20]}
function necro_curseFx(x,y,r,col){ring(x,y,r,col,.6);ring(x,y,r*.55,col,.45);flash(x,y,r+1,col,.35);burst(x,y,26,`rgba(${col},.85)`,2.2,50,1.1,true,.8);SFX('portal',.15)}
function necro_censer(x,y,r,l){if(!necro_leg('necro_censer'))return;const d=spellD(4,7,2.5,3.5,l);
  G.haz.push({x,y,r:r*.8,t:4,max:4,dps:(d[0]+d[1])/2,own:'p',kind:'poison'})}
function necro_castCurse(k,l,aim,tm,r,dur,extra){const c=necro_target(aim,tm,10);necro_face(c);const R=necro_curseR(r),D=dur*necro_curseMul();let n=0;
  necro_area(c.x,c.y,R,m=>{necro_curse(m,k,D,extra);n++});necro_curseFx(c.x,c.y,R,necro_CURSECOL[k]);necro_censer(c.x,c.y,R,l);P.swing=.2;P.root=.2;return{c,R,D,n}}

/* ---------- minions ---------- */
function necro_maxSkel(){const lg=necro_sl('skelLegion');return Math.min(10,2+(lg?1+Math.floor(lg/4):0)+(necro_spec('summoner')?1:0)+(necro_leg('necro_crook')?2:0))}
function necro_maxMage(){const l=necro_sl('skelMages');return Math.min(6,1+Math.floor(l/6)+(necro_spec('summoner')?1:0))}
function necro_maxCol(){return 1}
function necro_skelStats(l,emp){const lg=necro_sl('skelLegion'),m=(1+.1*lg)*necro_pm()*(emp?1.5:1),lv=necro_lvl();
  return{hp:Math.round((45+26*l)*(1+lv*.08)*m),d:[Math.round((3+2*l)*(1+lv*.07)*m),Math.round((6+3*l)*(1+lv*.07)*m)]}}
function necro_mageStats(l,emp){const lg=necro_sl('skelLegion'),m=(1+.06*lg)*necro_pm()*(emp?1.5:1),lv=necro_lvl();
  return{hp:Math.round((28+16*l)*(1+lv*.08)*m),d:[Math.round((3+2.2*l)*(1+lv*.07)*m),Math.round((6+3.4*l)*(1+lv*.07)*m)]}}
function necro_colStats(l,emp){const m=necro_pm()*(emp?1.5:1),lv=necro_lvl();
  return{hp:Math.round((240+90*l)*(1+lv*.08)*m),d:[Math.round((9+6.5*l)*(1+lv*.07)*m),Math.round((16+10*l)*(1+lv*.07)*m)]}}
function necro_count(kind){return P.pets.filter(p=>p.kind===kind).length}
function necro_trim(kind,max){const a=P.pets.filter(p=>p.kind===kind);while(a.length>=max){const o=a.shift();P.pets.splice(P.pets.indexOf(o),1);burst(o.x,o.y,12,'#e8e0c8',1.8,40)}}
function necro_petDie(p){burst(p.x,p.y,16,'#e8e0c8',2.2,50);
  if(necro_leg('necro_gravemother')&&typeof G!=='undefined'&&G){explodeAt(p.x,p.y,1.9,[p.dmin*2,p.dmax*2],'p','spirit');burst(p.x,p.y,20,`rgba(${necro_GREEN},.9)`,3,60,1,true);
    if(G.corpses&&p.kind!=='necro_tide')G.corpses.push({x:p.x,y:p.y,type:'skel',t:20})}}
function necro_raise(type,pos,l,emp,dur){
  let st,kind,spd,rad,spr;
  if(type==='mage'){st=necro_mageStats(l,emp);kind='necro_mage';spd=3.6;rad=.28;spr='necro_mage'}
  else if(type==='colossus'){st=necro_colStats(l,emp);kind='necro_colossus';spd=3.1;rad=.55;spr='necro_colossus'}
  else if(type==='tide'){st=necro_skelStats(l,true);kind='necro_tide';spd=4.6;rad=.28;spr='necro_tide'}
  else{st=necro_skelStats(l,emp);kind='necro_skel';spd=4.2;rad=.28;spr=emp?'necro_skelE':'necro_skel'}
  const p=mkPet(kind,pos.x,pos.y,st.hp,st.d,spd,rad);
  p.spr=spr;p.necro=1;p.emp=!!emp;p.col=type==='mage'?'140,200,255':necro_GREEN;
  if(type==='mage'){p.ai='ranged';p.proj='cold';p.range=6;p.cdm=1.5}
  else if(type==='colossus'){p.ai='melee';p.cdm=1.25;p.taunt=true}
  else{p.ai='melee';p.cdm=type==='tide'?.7:.85}
  if(dur!=null)p.dur=dur;else p.keep=true;
  p.onDie=()=>necro_petDie(p);
  P.pets.push(p);
  burst(pos.x,pos.y,emp?26:16,'#e8e0c8',2,60);burst(pos.x,pos.y,emp?20:10,`rgba(${necro_GREEN},.9)`,1.6,70,1,true,.8);
  flash(pos.x,pos.y,emp?3:2,necro_GREEN,.45);if(emp)ring(pos.x,pos.y,1.2,necro_GREEN,.5);SFX('break',.05);
  return p}
function necro_empowerFx(c){ring(c.x,c.y,1.4,necro_GREEN,.6);burst(c.x,c.y,14,'#7a0c0c',2,40)}

/* ---------- signature: Lichdom ---------- */
const necro_TIERS=[
 {id:'pallid',n:'Pallid Lich',lvl:1,desc:'Lich Form: +10% spell damage.'},
 {id:'bonewrought',n:'Bonewrought',lvl:8,desc:'Adds +20% defense and +15% minion life and damage in Lich Form.'},
 {id:'deathless',n:'Deathless',lvl:15,desc:'Adds 5% life steal; your spells heal you for 3% of the damage they deal.'},
 {id:'soulreaver',n:'Soulreaver',lvl:22,desc:'Adds +15% spell damage and regenerates 2 Essence per second in Lich Form.'},
 {id:'lichlord',n:'Lich Lord',lvl:30,desc:'Adds +10% to all damage, no life penalty, and a bone shield that absorbs up to 25% of your life and regrows when you are not hit.'},
];
function necro_tier(){if(typeof P==='undefined'||!P)return 0;let i=necro_TIERS.findIndex(t=>t.id===P.sigSel);const mx=necro_TIERS.reduce((a,t,j)=>P.lvl>=t.lvl?j:a,0);if(i<0||i>mx)i=mx;return i}

/* ---------- registries: specs ---------- */
Object.assign(SPECS,{
 summoner:{n:'Summoner',cls:'necro',title:'Gravecaller',c:'#8adf8a',desc:'Command a legion of skeletons, bone mages and a towering Bone Colossus.',
   passive:'Minions gain +25% life and damage, +1 maximum skeleton, and consuming a corpse grants 5 Essence.',skills:['skelLegion','skelMages','boneColossus','corpseBurst','commandDead','graveTide']},
 bone:{n:'Bone',cls:'necro',title:'Bonelord',c:'#e8dcc0',desc:'Sculpt bone into lances, walls, prisons and storms of blades.',
   passive:'+30% bone damage and Bone Armor absorbs 50% more.',skills:['boneLance','boneWall','bonePrison','boneArmor','boneSpirit','boneStorm']},
 curses:{n:'Curses',cls:'necro',title:'Plaguebringer',c:'#9a6ad8',desc:'Wither, terrify and rot your enemies until they collapse.',
   passive:'Curses last 50% longer, cover 20% more area and cost 25% less mana.',skills:['curseWeaken','plagueCloud','siphonLife','curseTerror','curseWither','curseDoom']},
});

/* ---------- registries: skills ---------- */
Object.assign(SK,{
 boneDart:{n:'Bone Dart',cls:'necro',tree:'starter',lv:1,ic:'boneDart',repeat:true,cost:l=>Math.round(2+l*.35),
   desc:'Fling a sharpened shard of bone at an enemy.',info:l=>{const d=necro_mul(spellD(4,7,3,4.5,l),necro_boneMul()).map(Math.round);return`${d[0]}-${d[1]} bone damage`}},
 raiseDead:{n:'Raise Dead',cls:'necro',tree:'starter',lv:1,ic:'raiseDead',cost:l=>Math.round(10+l*.3),
   desc:'Raise a skeleton warrior. Raised on a corpse it rises Empowered (+50% life and damage) and refunds half the mana.',
   info:l=>{const s=necro_skelStats(l,false);return`${s.hp} life · ${s.d[0]}-${s.d[1]} damage · up to ${necro_maxSkel()} skeletons`}},
 lichForm:{n:'Lich Form',cls:'necro',tree:'starter',lv:1,ic:'lichForm',cost:()=>8,cd:()=>1,
   desc:'Shed your flesh and become a lich: stronger spells and minions, hardened bone, but less life. Press again to return.',
   info:l=>`+${15+3*l}% spell damage · minions +${8+2*l}% · +${30+5*l}% defense · -20% life`},
 // Summoner
 skelLegion:{n:'Skeleton Legion',cls:'necro',tree:'summoner',passive:1,ic:'skelLegion',desc:'Passive. More skeletons answer your call, and they are tougher.',
   info:l=>`+${1+Math.floor(l/4)} maximum skeletons · skeletons +${10*l}% life and damage`},
 skelMages:{n:'Skeletal Mages',cls:'necro',tree:'summoner',ic:'skelMages',cost:l=>Math.round(14+l*.4),cd:()=>.5,
   desc:'Raise a skeleton mage that hurls frost bolts from afar. Empowered on a corpse.',
   info:l=>{const s=necro_mageStats(l,false);return`${s.hp} life · ${s.d[0]}-${s.d[1]} cold damage · up to ${necro_maxMage()} mages`}},
 boneColossus:{n:'Bone Colossus',cls:'necro',tree:'summoner',ic:'boneColossus',cost:l=>Math.round(25+l*.6),cd:()=>1,
   desc:'Fuse the dead into a towering colossus that taunts enemies and crushes them. Only one may stand. Empowered on a corpse.',
   info:l=>{const s=necro_colStats(l,false);return`${s.hp} life · ${s.d[0]}-${s.d[1]} damage · taunts`}},
 corpseBurst:{n:'Corpse Burst',cls:'necro',tree:'summoner',ic:'corpseBurst',cost:l=>Math.round(9+l*.5),cd:()=>.3,
   desc:'Detonate corpses near the target. With no corpse, spend 20 Essence to burst a weaker soul blast instead.',
   info:l=>{const d=spellD(14,22,9,13,l);return`${d[0]}-${d[1]} damage · radius ${(2+.05*l).toFixed(1)} · up to ${1+Math.floor(l/7)} corpses`}},
 commandDead:{n:'Command the Dead',cls:'necro',tree:'summoner',ic:'commandDead',cost:()=>18,cd:()=>15,
   desc:'Your minions surge with grave power: more damage and speed, and they knit their bones back together.',
   info:l=>`10s · minions +${40+4*l}% damage, +30% speed, heal ${30+l}%`},
 graveTide:{n:'Grave Tide',cls:'necro',tree:'summoner',ic:'graveTide',cost:l=>30+l,cd:()=>20,
   desc:'The earth splits and an army of skeletons bursts out around the target for 12 seconds. Consumes all Essence: +1 skeleton per 25.',
   info:l=>{const d=spellD(20,30,10,15,l);return`${8+Math.floor(l/6)} skeletons · eruption ${d[0]}-${d[1]}`}},
 // Bone
 boneLance:{n:'Bone Lance',cls:'necro',tree:'bone',ic:'boneLance',repeat:true,cost:l=>Math.round(7+l*.5),
   desc:'Hurl a spear of bone that pierces every enemy in its path.',info:l=>{const d=necro_mul(spellD(10,16,7,10,l),necro_boneMul()).map(Math.round);return`${d[0]}-${d[1]} bone damage · pierces`}},
 boneWall:{n:'Bone Wall',cls:'necro',tree:'bone',ic:'boneWall',cost:l=>Math.round(12+l*.5),cd:()=>1.5,
   desc:'Raise a line of bone spikes that impales, slows and holds back enemies.',
   info:l=>{const d=necro_mul(spellD(4,7,2.5,3.5,l),necro_boneMul()).map(Math.round);return`${7+Math.floor(l/4)} spikes · ${(4+.2*l).toFixed(1)}s · ${d[0]}-${d[1]} per hit`}},
 bonePrison:{n:'Bone Prison',cls:'necro',tree:'bone',ic:'bonePrison',cost:l=>Math.round(12+l*.4),cd:l=>Math.max(3,6-.15*l),
   desc:'A ring of spikes erupts around the target, impaling and trapping everything inside.',
   info:l=>{const d=necro_mul(spellD(12,18,7,10,l),necro_boneMul()).map(Math.round);return`${d[0]}-${d[1]} damage · trapped ${(1.5+.08*l).toFixed(1)}s`}},
 boneArmor:{n:'Bone Armor',cls:'necro',tree:'bone',ic:'boneArmor',cost:l=>Math.round(14+l*.6),cd:()=>4,
   desc:'Encase yourself in whirling bone plates that absorb damage. While it holds you also take 10% less damage.',
   info:l=>`absorbs ${necro_armorAmt(l)} damage · 45s`},
 boneSpirit:{n:'Bone Spirit',cls:'necro',tree:'bone',ic:'boneSpirit',cost:l=>Math.round(14+l*.7),cd:()=>.6,
   desc:'Release a vengeful spirit that hunts down an enemy and bursts. Spends 15 Essence (if you have it) for +60% damage.',
   info:l=>{const d=necro_mul(spellD(24,36,14,20,l),necro_boneMul()).map(Math.round);return`${d[0]}-${d[1]} damage · homing`}},
 boneStorm:{n:'Bone Storm',cls:'necro',tree:'bone',ic:'boneStorm',cost:l=>Math.round(30+l),cd:()=>16,
   desc:'A whirlwind of bone blades orbits you, shredding everything that comes close.',
   info:l=>{const d=necro_mul(spellD(6,10,4,6,l),necro_boneMul()).map(Math.round);return`${(8+.2*l).toFixed(1)}s · ${d[0]}-${d[1]} 4 times per second`}},
 // Curses
 curseWeaken:{n:'Weaken',cls:'necro',tree:'curses',ic:'curseWeaken',cost:l=>necro_ccost(8+l*.3),cd:()=>.5,
   desc:'Curse an area: enemies deal 30% less damage.',info:l=>`${((6+.4*l)*necro_curseMul()).toFixed(1)}s · radius ${necro_curseR(2.4+.1*l).toFixed(1)}`},
 plagueCloud:{n:'Plague Cloud',cls:'necro',tree:'curses',ic:'plagueCloud',cost:l=>necro_ccost(12+l*.6),cd:()=>.8,
   desc:'Unleash a choking cloud of plague that poisons everything inside.',
   info:l=>{const d=spellD(5,8,3,4.5,l);return`${(5+.2*l).toFixed(1)}s · ${Math.round((d[0]+d[1])/2)} poison per second`}},
 siphonLife:{n:'Siphon Life',cls:'necro',tree:'curses',ic:'siphonLife',cost:l=>necro_ccost(10+l*.4),cd:()=>1,
   desc:'Curse an area: hitting cursed enemies heals you (your minions\' hits heal you for half).',
   info:l=>`${((8+.4*l)*necro_curseMul()).toFixed(1)}s · heal ${(4+.5*l).toFixed(1)}% of damage dealt`},
 curseTerror:{n:'Terror',cls:'necro',tree:'curses',ic:'curseTerror',cost:l=>necro_ccost(14+l*.4),cd:()=>8,
   desc:'Fill enemies with dread: they flee in terror.',info:l=>`${((2+.15*l)*necro_curseMul()).toFixed(1)}s fear · radius ${necro_curseR(2.6+.1*l).toFixed(1)}`},
 curseWither:{n:'Wither',cls:'necro',tree:'curses',ic:'curseWither',cost:l=>necro_ccost(12+l*.5),cd:()=>1,
   desc:'Rot enemies where they stand: they are slowed and take 25% more damage.',info:l=>`${((5+.3*l)*necro_curseMul()).toFixed(1)}s · radius ${necro_curseR(2.5+.1*l).toFixed(1)}`},
 curseDoom:{n:'Doom',cls:'necro',tree:'curses',ic:'curseDoom',cost:l=>necro_ccost(30+l),cd:()=>12,
   desc:'Mark enemies for death. When a doomed enemy dies it erupts in plague and Doom leaps to nearby foes.',
   info:l=>{const d=spellD(18,28,10,15,l);return`${((10+.4*l)*necro_curseMul()).toFixed(1)}s · ${d[0]}-${d[1]} poison burst · spreads`}},
});
function necro_armorAmt(l){return Math.round((24+14*l)*(1+necro_lvl()*.05)*(necro_spec('bone')?1.5:1))}

/* ---------- registries: CAST ---------- */
function necro_safe(fn){return function(l,aim,tm,src){try{aim=aim||{x:P.x+necro_dir().x*5,y:P.y+necro_dir().y*5};return fn(l,aim,tm||null,src)||0}catch(e){if(typeof console!=='undefined')console.warn('necro cast failed',e);return 0}}}
function necro_shoot(aim,n,spread,o){const a0=Math.atan2(aim.y-P.y,aim.x-P.x);for(let i=0;i<n;i++){const a=a0+(i-(n-1)/2)*spread;
  G.proj.push(Object.assign({x:P.x+Math.cos(a)*.4,y:P.y+Math.sin(a)*.4,vx:Math.cos(a)*o.sp,vy:Math.sin(a)*o.sp,life:o.life,own:'p',type:'bone',dk:'phys',r:o.r||.2,col:necro_BONE},o.extra,o.pierce?{pierce:new Set()}:{},{dmg:o.dmg}))}}
Object.assign(CAST,{
 boneDart:necro_safe((l,aim)=>{necro_face(aim);const n=necro_leg('necro_splinter')?3:1;
   necro_shoot(aim,n,.16,{sp:13,life:.8,dmg:necro_mul(spellD(4,7,3,4.5,l),necro_boneMul())});P.swing=.2;P.root=.12;SFX('arrow',.05);flash(P.x,P.y,1.6,necro_BONE,.12);return .35}),
 raiseDead:necro_safe((l,aim,tm,src)=>{if(necro_inTown()){necro_msg('The dead will not rise in camp.');return 0}
   necro_trim('necro_skel',necro_maxSkel());const c=necro_corpse(aim),emp=!!c||necro_leg('necro_crook');const pos=c?{x:c.x,y:c.y}:necro_spot(aim,src);
   necro_raise('skel',pos,l,emp);if(c){necro_empowerFx(c);P.mp+=SK.raiseDead.cost(l)*.5;if(necro_spec('summoner'))necro_ess(5)}P.swing=.2;return .45}),
 lichForm:necro_safe(()=>{const to=P.form==='lich'?'human':'lich';setForm(to);
   burst(P.x,P.y,30,to==='lich'?`rgba(${necro_GREEN},.9)`:'rgba(220,220,200,.8)',2.4,80,1,true);burst(P.x,P.y,16,'#e8e0c8',2.2,60);
   flash(P.x,P.y,3,to==='lich'?necro_GREEN:'220,220,200',.45);ring(P.x,P.y,2,necro_GREEN,.5);SFX(to==='lich'?'portal':'swing');if(to==='lich')shake=Math.max(shake,.1);return .35}),
 skelMages:necro_safe((l,aim,tm,src)=>{if(necro_inTown()){necro_msg('The dead will not rise in camp.');return 0}
   necro_trim('necro_mage',necro_maxMage());const c=necro_corpse(aim),pos=c?{x:c.x,y:c.y}:necro_spot(aim,src);necro_raise('mage',pos,l,!!c);
   if(c){necro_empowerFx(c);P.mp+=SK.skelMages.cost(l)*.5;if(necro_spec('summoner'))necro_ess(5)}P.swing=.2;return .5}),
 boneColossus:necro_safe((l,aim,tm,src)=>{if(necro_inTown()){necro_msg('The dead will not rise in camp.');return 0}
   necro_trim('necro_colossus',necro_maxCol());const c=necro_corpse(aim);let pos=c?{x:c.x,y:c.y}:necro_spot(aim,src,.5);if(!free(pos.x,pos.y,.5))pos={x:P.x,y:P.y};
   necro_raise('colossus',pos,l,!!c);if(c){necro_empowerFx(c);P.mp+=SK.boneColossus.cost(l)*.5;if(necro_spec('summoner'))necro_ess(5)}
   burst(pos.x,pos.y,40,'#d8d0b8',3,90,1.3);ring(pos.x,pos.y,2.2,necro_BONE,.6);shake=Math.max(shake,.25);SFX('quake',.1);P.swing=.2;return .6}),
 corpseBurst:necro_safe((l,aim,tm)=>{const c0=necro_target(aim,tm,10),r=2+.05*l,dm=spellD(14,22,9,13,l),n=1+Math.floor(l/7);necro_face(c0);let used=0;
   for(let i=0;i<n;i++){const c=typeof takeCorpse==='function'?takeCorpse(c0.x,c0.y,4):null;if(!c)break;used++;
     explodeAt(c.x,c.y,r,dm,'p','necro');burst(c.x,c.y,22,'#e8e0c8',3.4,70,1.1);burst(c.x,c.y,18,'#7a0c0c',2.6,60);burst(c.x,c.y,16,`rgba(${necro_GREEN},.9)`,3,80,1,true);
     if(necro_spec('summoner'))necro_ess(4)}
   if(!used){if(!necro_ess_ok(20)){necro_msg('No corpse nearby, and not enough Essence.');return 0}
     P.ess-=20;explodeAt(c0.x,c0.y,r,necro_mul(dm,.7),'p','spirit');burst(c0.x,c0.y,24,`rgba(${necro_GREEN},.9)`,3,80,1,true)}
   shake=Math.max(shake,.2);P.swing=.2;return .4}),
 commandDead:necro_safe(l=>{const mine=P.pets.filter(p=>p.necro);if(!mine.length){necro_msg('You have no minions to command.');return 0}
   const dm=1+(40+4*l)/100,until=necro_clk+10;P.buffs.necro_command={t:10,l};calc();
   for(const p of mine){if(!p.necro_base)p.necro_base={dmin:p.dmin,dmax:p.dmax,sp:p.sp};const b=p.necro_base;p.dmin=b.dmin*dm;p.dmax=b.dmax*dm;p.sp=b.sp*1.3;p.necro_cmd=until;
     if(p.max)p.hp=Math.min(p.max,p.hp+p.max*(.3+.01*l));burst(p.x,p.y,10,`rgba(${necro_GREEN},.9)`,1.6,60,1,true);flash(p.x,p.y,1.5,necro_GREEN,.4)}
   ring(P.x,P.y,4,necro_GREEN,.6);burst(P.x,P.y,20,`rgba(${necro_GREEN},.9)`,3,60,1,true);SFX('howl');P.swing=.2;return .4}),
 graveTide:necro_safe((l,aim,tm)=>{if(necro_inTown()){necro_msg('The dead will not rise in camp.');return 0}
   const c=necro_target(aim,tm,9);necro_face(c);const extra=Math.floor((P.ess||0)/25);P.ess=0;const n=8+Math.floor(l/6)+extra,lv=Math.max(l,necro_sl('raiseDead'));
   for(let i=0;i<n;i++){const a=i/n*6.283+necro_rf(-.2,.2),rr=necro_rf(1,2.2);let pos={x:c.x+Math.cos(a)*rr,y:c.y+Math.sin(a)*rr};if(!free(pos.x,pos.y,.2))pos={x:c.x,y:c.y};if(!free(pos.x,pos.y,.2))pos={x:P.x,y:P.y};
     const p=necro_raise('tide',pos,lv,true,12);if(p)p.anim=-i*.05}
   const d=spellD(20,30,10,15,l);necro_area(c.x,c.y,2.8,m=>{dmgMon(m,necro_roll(d),'phys');knock(m,c,.6)});
   for(let i=0;i<10;i++){const a=i/10*6.283;tele({kind:'circle',x:c.x+Math.cos(a)*2.4,y:c.y+Math.sin(a)*2.4,r:.6,t:.15+i*.03,own:'p',dmg:necro_mul(d,.3),fx:'spike'})}
   ring(c.x,c.y,3,necro_GREEN,.8);ring(c.x,c.y,1.8,necro_BONE,.6);flash(c.x,c.y,6,necro_GREEN,.8);burst(c.x,c.y,50,'#d8d0b8',4,100,1.3);burst(c.x,c.y,40,`rgba(${necro_GREEN},.9)`,4,120,1.3,true,1);
   shake=Math.max(shake,.5);hitStop=Math.max(hitStop,.06);SFX('quake');SFX('bossroar',.3);P.swing=.2;P.root=.3;return .6}),
 boneLance:necro_safe((l,aim)=>{necro_face(aim);const n=necro_leg('necro_splinter')?3:1;
   necro_shoot(aim,n,.14,{sp:12,life:.9,r:.3,pierce:true,dmg:necro_mul(spellD(10,16,7,10,l),necro_boneMul())});P.swing=.2;P.root=.15;SFX('spike',.05);shake=Math.max(shake,.05);return .45}),
 boneWall:necro_safe((l,aim,tm)=>{const c=necro_target(aim,tm,7),dir=necro_aimDir(c),px=-dir.y,py=dir.x,n=7+Math.floor(l/4),pts=[];necro_face(c);
   for(let i=0;i<n;i++){const o=(i-(n-1)/2)*.55,x=c.x+px*o,y=c.y+py*o;if(walk(x,y))pts.push({x,y,h:necro_rf(26,38),lean:necro_rf(-.25,.25)})}
   if(!pts.length)pts.push({x:c.x,y:c.y,h:32,lean:0});const D=4+.2*l;
   G.spells.push({k:'necro_wall',x:c.x,y:c.y,pts,t:D,max:D,age:0,tick:0,dmg:necro_mul(spellD(4,7,2.5,3.5,l),necro_boneMul()),first:true});
   for(const p of pts)burst(p.x,p.y,5,'#e8e0c8',2,50);SFX('spike');shake=Math.max(shake,.12);P.swing=.2;P.root=.2;return .45}),
 bonePrison:necro_safe((l,aim,tm)=>{const c=necro_target(aim,tm,9);necro_face(c);const R=1.25,dur=1.5+.08*l,d=necro_mul(spellD(12,18,7,10,l),necro_boneMul());
   necro_area(c.x,c.y,R,m=>{dmgMon(m,necro_roll(d),'phys');if(!m.dead)applySt(m,'freeze',0,dur*(m.kind==='B'?.3:1))});
   G.spells.push({k:'necro_prison',x:c.x,y:c.y,r:R,t:dur,max:dur,age:0});ring(c.x,c.y,R,necro_BONE,.5);burst(c.x,c.y,24,'#e8e0c8',2.6,60);SFX('spike');shake=Math.max(shake,.15);P.swing=.2;return .4}),
 boneArmor:necro_safe(l=>{const a=necro_armorAmt(l);P.buffs.necro_bonearmor={t:45,l};P.necro_shield=a;P.necro_shieldMax=a;calc();
   ring(P.x,P.y,1.4,necro_BONE,.5);burst(P.x,P.y,24,'#e8e0c8',2.4,60);flash(P.x,P.y,2,necro_BONE,.35);SFX('break');return .35}),
 boneSpirit:necro_safe((l,aim,tm)=>{let d=necro_mul(spellD(24,36,14,20,l),necro_boneMul());if(necro_ess_ok(15)){P.ess-=15;d=necro_mul(d,1.6)}
   const dir=necro_aimDir(aim);necro_face(aim);G.spells.push({k:'necro_spirit',x:P.x+dir.x*.5,y:P.y+dir.y*.5,vx:dir.x*5,vy:dir.y*5,t:4,dmg:d,tgt:tm&&!tm.dead?tm:null,age:0});
   flash(P.x,P.y,2,necro_GREEN,.3);SFX('howl',.2);P.swing=.2;return .45}),
 boneStorm:necro_safe(l=>{const D=8+.2*l;G.spells.push({k:'necro_storm',x:P.x,y:P.y,t:D,max:D,tick:0,ang:0,dmg:necro_mul(spellD(6,10,4,6,l),necro_boneMul())});
   ring(P.x,P.y,2.4,necro_BONE,.6);burst(P.x,P.y,30,'#e8e0c8',3,70);SFX('wind');shake=Math.max(shake,.15);return .4}),
 curseWeaken:necro_safe((l,aim,tm)=>{necro_castCurse('weaken',l,aim,tm,2.4+.1*l,6+.4*l);return .35}),
 plagueCloud:necro_safe((l,aim,tm)=>{const c=necro_target(aim,tm,9);necro_face(c);const r=necro_curseR(2+.05*l),D=5+.2*l,d=spellD(5,8,3,4.5,l),dps=(d[0]+d[1])/2;
   G.haz.push({x:c.x,y:c.y,r,t:D,max:D,dps,own:'p',kind:'poison'});necro_area(c.x,c.y,r,m=>applySt(m,'poison',dps*.5,4));
   burst(c.x,c.y,36,`rgba(${necro_GREEN},.75)`,2,30,1.6,true,1.2);ring(c.x,c.y,r,necro_GREEN,.6);SFX('wind',.1);P.swing=.2;P.root=.2;return .4}),
 siphonLife:necro_safe((l,aim,tm)=>{necro_castCurse('siphon',l,aim,tm,2+.1*l,8+.4*l,(4+.5*l)/100);return .35}),
 curseTerror:necro_safe((l,aim,tm)=>{const r=necro_castCurse('terror',l,aim,tm,2.6+.1*l,2+.15*l);necro_area(r.c.x,r.c.y,r.R,m=>knock(m,r.c,.4));SFX('bossroar',.3);return .35}),
 curseWither:necro_safe((l,aim,tm)=>{necro_castCurse('wither',l,aim,tm,2.5+.1*l,5+.3*l);return .35}),
 curseDoom:necro_safe((l,aim,tm)=>{necro_castCurse('doom',l,aim,tm,2.4+.1*l,10+.4*l,spellD(18,28,10,15,l));SFX('gate',.3);shake=Math.max(shake,.15);return .45}),
});

/* ---------- registries: SPELLS ---------- */
function necro_spike(sx,sy,h,lean,w,a){C.globalAlpha=a;PG([sx-w,sy,sx+lean*h,sy-h,sx+w,sy],'#e8e0cc','#5e5646');L([sx-w*.3,sy-2,sx+lean*h*.9,sy-h*.92],1,'rgba(255,255,240,.6)');C.globalAlpha=1}
function necro_solid(fn){const op=C.globalCompositeOperation;C.globalCompositeOperation='source-over';try{fn()}finally{C.globalCompositeOperation=op;C.globalAlpha=1}}
Object.assign(SPELLS,{
 necro_wall:{upd(s,dt){s.t-=dt;s.age+=dt;s.tick-=dt;if(s.t<=0){s.done=true;for(const p of s.pts)burst(p.x,p.y,4,'#d8d0b8',1.4,30);return}
   for(const m of necro_mons())if(necro_ok(m))for(const p of s.pts){if(Math.hypot(m.x-p.x,m.y-p.y)<.42+(m.r||.3)){knock(m,p,2.4*dt);break}}
   if(s.tick<=0){s.tick=.5;const mult=s.first?2:1;s.first=false;
     for(const m of necro_mons())if(necro_ok(m))for(const p of s.pts){if(Math.hypot(m.x-p.x,m.y-p.y)<.6+(m.r||.3)){dmgMon(m,necro_roll(s.dmg)*mult,'phys');if(!m.dead)applySt(m,'chill',0,1.5);break}}}},
   draw(s){necro_solid(()=>{const g=Math.min(1,s.age/.15),f=Math.min(1,s.t/.4);for(const p of s.pts){const[sx,sy]=toS(p.x,p.y);necro_spike(sx,sy,p.h*g,p.lean,4.5,f);necro_spike(sx+5,sy+2,p.h*.55*g,-p.lean,3,f)}});
     for(const p of s.pts){const[sx,sy]=toS(p.x,p.y);glowAt(sx,sy-6,14,`rgba(${necro_GREEN},${.12*Math.min(1,s.t)})`)}}},
 necro_prison:{upd(s,dt){s.t-=dt;s.age+=dt;if(s.t<=0){s.done=true;burst(s.x,s.y,20,'#d8d0b8',2.4,50);SFX('break',.1)}},
   draw(s){const g=Math.min(1,s.age/.12),f=Math.min(1,s.t/.3),n=12;
     necro_solid(()=>{for(let i=0;i<n;i++){const a=i/n*6.283,x=s.x+Math.cos(a)*s.r,y=s.y+Math.sin(a)*s.r,[sx,sy]=toS(x,y),[cx]=toS(s.x,s.y);necro_spike(sx,sy,(30+(i%3)*6)*g,(cx-sx)/90,4,f)}});
     const[sx,sy]=toS(s.x,s.y);ringAt(sx,sy,s.r*45,`rgba(${necro_BONE},${.4*f})`,2)}},
 necro_spirit:{upd(s,dt){s.t-=dt;s.age+=dt;if(s.t<=0){s.done=true;burst(s.x,s.y,12,`rgba(${necro_GREEN},.8)`,2,40,1,true);return}
   if(!s.tgt||s.tgt.dead||!necro_ok(s.tgt))s.tgt=necro_nearest(s,8);const g=s.tgt,sp=7.5;
   if(g){const dx=g.x-s.x,dy=g.y-s.y,d=Math.hypot(dx,dy)||1,k=Math.min(1,dt*(s.age<.25?2:5));s.vx+=(dx/d*sp-s.vx)*k;s.vy+=(dy/d*sp-s.vy)*k}
   else{const v=Math.hypot(s.vx,s.vy)||1;s.vx=s.vx/v*sp;s.vy=s.vy/v*sp}
   s.x+=s.vx*dt;s.y+=s.vy*dt;if(!walk(s.x,s.y)){s.done=true;burst(s.x,s.y,14,`rgba(${necro_GREEN},.9)`,2.4,50,1,true);return}
   if(Math.random()<.8)burst(s.x,s.y,1,'rgba(200,255,215,.8)',.4,25,1,true,.45);
   for(const m of necro_mons())if(necro_ok(m)&&necro_d(m,s)<(m.r||.3)+.35){dmgMon(m,necro_roll(s.dmg),'phys');necro_area(s.x,s.y,1.3,o=>{if(o!==m)dmgMon(o,necro_roll(s.dmg)*.5,'phys')});
     flash(s.x,s.y,3,necro_GREEN,.4);ring(s.x,s.y,1.3,necro_GREEN,.4);burst(s.x,s.y,26,`rgba(${necro_GREEN},.9)`,3,70,1.2,true);burst(s.x,s.y,10,'#e8e0c8',2.4,50);SFX('explode',.08);shake=Math.max(shake,.12);s.done=true;return}},
   draw(s,time){const[sx,sy]=toS(s.x,s.y),z=sy-26+Math.sin((time||0)*12)*2;glowAt(sx,z,26,'rgba(110,255,140,.45)');glowAt(sx,z,12,'rgba(220,255,230,.9)');
     glowAt(sx-3,z-1,3,'rgba(20,80,30,1)');glowAt(sx+3,z-1,3,'rgba(20,80,30,1)')}},
 necro_storm:{upd(s,dt){s.t-=dt;s.tick-=dt;s.ang+=dt*7;s.x=P.x;s.y=P.y;if(s.t<=0){s.done=true;burst(P.x,P.y,20,'#e8e0c8',3,50);return}
   if(s.tick<=0){s.tick=.25;necro_area(P.x,P.y,2.4,m=>{dmgMon(m,necro_roll(s.dmg),'phys');knock(m,P,.08)});if(typeof breakBarrels==='function')breakBarrels(P.x,P.y,2.2);SFX('swing',.1)}},
   draw(s,time){const f=Math.min(1,s.t/.4,(s.max-s.t)/.25+.2),n=8;for(let i=0;i<n;i++){const a=s.ang+i/n*6.283,rr=1.5+.35*Math.sin(s.ang*.7+i),x=P.x+Math.cos(a)*rr,y=P.y+Math.sin(a)*rr,[sx,sy]=toS(x,y),z=sy-18-6*Math.sin(a*2+i);
     const tx=Math.cos(a+1.57)*10,ty=Math.sin(a+1.57)*5;C.globalAlpha=f;L([sx-tx,z-ty,sx+tx,z+ty],3,'rgba(235,225,200,.9)');C.globalAlpha=1;glowAt(sx,z,12,`rgba(${necro_GREEN},${.35*f})`)}
     const[px,py]=toS(P.x,P.y);ringAt(px,py,2.4*45,`rgba(${necro_BONE},${.18*f})`,2)}},
 necro_marks:{upd(s){if(typeof P!=='undefined'&&P){s.x=P.x;s.y=P.y}},
   draw(s,time){time=time||0;if(typeof P==='undefined'||!P||P.cls!=='necro')return;
     for(const m of necro_mons()){if(m.dead||!m.necro_c)continue;let k2=0;const h=((m.t&&m.t.bx?m.t.bx[1]:50)*(m.sz||1))+10,[sx,sy]=toS(m.x,m.y);
       for(const k in necro_CURSECOL)if(m.necro_c[k]>necro_clk){const a=time*3+k2*1.3;glowAt(sx+Math.cos(a)*8,sy-h+Math.sin(a)*3,6,`rgba(${necro_CURSECOL[k]},.85)`);k2++}
       if(k2)ringAt(sx,sy,(m.r||.3)*55,`rgba(${necro_PURP},.35)`,1.5)}
     const sh=(P.necro_shield||0)+(P.necro_lich||0);if(sh>0){const[px,py]=toS(P.x,P.y),mx=Math.max(1,(P.necro_shieldMax||0)+(P.S?P.S.maxLife*.25:1)),k=necro_cl(sh/mx*2,.3,1),n=5;
       for(let i=0;i<n;i++){const a=time*2.4+i/n*6.283,x=px+Math.cos(a)*20,y=py-30+Math.sin(a)*8;C.globalAlpha=k;L([x-3,y-4,x+3,y+4],3,'rgba(235,225,200,.8)');C.globalAlpha=1;glowAt(x,y,7,`rgba(${necro_BONE},${.4*k})`)}}}},
});

/* ---------- registries: class ---------- */
CLASSES.necro={
 id:'necro',n:'Necromancer',blurb:'Master of the dead: raises legions, shapes bone and spreads plague',
 res:'mana',base:{str:15,dex:20,vit:20,ene:25},
 starters:['boneDart','raiseDead','lichForm'],specs:['summoner','bone','curses'],
 startBar:['boneDart',null,null,'raiseDead','lichForm',null],startSkills:{boneDart:1,raiseDead:1,lichForm:1},
 startGear:{weapon:'Wand',armor:'Grave Shroud'},sprite:'necro',
 moveName:'Bone Step',moveIcon:'bonestep',moveCd:1.2,
 move(){const d=necro_dir(),ox=P.x,oy=P.y,l=Math.max(1,necro_sl('boneDart'));
   startDash(d.x,d.y,13,.22,{iframes:true});
   if(G&&!G.town){const px=-d.y,py=d.x,pts=[];for(let i=-1;i<=1;i++){const x=ox+px*i*.5,y=oy+py*i*.5;if(walk(x,y))pts.push({x,y,h:necro_rf(18,26),lean:necro_rf(-.2,.2)})}
     if(pts.length)G.spells.push({k:'necro_wall',x:ox,y:oy,pts,t:1.6,max:1.6,age:0,tick:0,dmg:necro_mul(spellD(3,6,2,3,l),necro_boneMul()),first:true})}
   burst(ox,oy,14,'#e8e0c8',2,40);burst(ox,oy,8,`rgba(${necro_GREEN},.8)`,1.6,40,1,true);SFX('dash');SFX('spike',.1);return true},
 sig:{n:'Lichdom',tiers:necro_TIERS},
 calc(s){
   if(P.spec==='summoner')s.petPct+=25;
   if(P.buffs&&P.buffs.necro_bonearmor)s.dr+=10;
   if(P.form==='lich'){const l=Math.max(1,sl('lichForm',s)),ti=necro_tier();
     s.spellPct+=15+3*l;s.petPct+=8+2*l;s.armorP+=30+5*l;if(ti<4)s.lifeP-=20;s.resRegen=(s.resRegen||1)*1.15;
     if(ti>=0)s.spellPct+=10;
     if(ti>=1){s.armorP+=20;s.petPct+=15}
     if(ti>=2)s.ll+=5;
     if(ti>=3)s.spellPct+=15;
     if(ti>=4){s.dmgP+=10;s.spellPct+=10}}},
 onHit(m,d,kind){if(!m||!(d>0))return;
   if(necro_has(m,'siphon')){const h=d*(m.necro_c.siphonP||.05)*(kind==='pet'?.5:1);P.hp=Math.min(P.S.maxLife,P.hp+h)}
   if(P.form==='lich'&&necro_tier()>=2&&kind!=='pet')P.hp=Math.min(P.S.maxLife,P.hp+d*.03)},
 onKill(m){if(!m)return;
   if(necro_spec('summoner'))necro_ess(2);
   const c=m.necro_c;if(!c)return;
   if(necro_leg('necro_contagion')&&necro_cursed(m)){const keys=Object.keys(necro_CURSECOL).filter(k=>c[k]>necro_clk);
     necro_area(m.x,m.y,3,o=>{if(o===m)return;for(const k of keys)necro_curse(o,k,Math.max(3,c[k]-necro_clk),k==='doom'?c.doomD:k==='siphon'?c.siphonP:null)});ring(m.x,m.y,3,necro_PURP,.5)}
   if(c.doom>necro_clk){const d=c.doomD||[10,20],x=m.x,y=m.y,left=Math.max(4,c.doom-necro_clk);c.doom=0;
     flash(x,y,3.5,necro_GREEN,.5);ring(x,y,2.6,necro_GREEN,.5);burst(x,y,30,`rgba(${necro_GREEN},.9)`,3.4,70,1.3,true,1);SFX('explode',.1);shake=Math.max(shake,.15);
     G.haz.push({x,y,r:1.6,t:4,max:4,dps:d[0]*.4,own:'p',kind:'poison'});
     const near=necro_mons().filter(o=>necro_ok(o)&&o!==m&&!necro_has(o,'doom')&&necro_d(o,m)<4).sort((a,b)=>necro_d(a,m)-necro_d(b,m)).slice(0,3);
     for(const o of near){necro_curse(o,'doom',left,d);burst(o.x,o.y,8,`rgba(${necro_GREEN},.9)`,1.6,50,1,true)}
     necro_area(x,y,2.6,o=>{if(o===m)return;dmgMon(o,necro_roll(d),'poison');if(!o.dead)applySt(o,'poison',d[0]*.3,4)})}},
 onHurt(d,m){let r=d;
   if(P.buffs&&P.buffs.necro_bonearmor&&P.necro_shield>0&&r>0){const a=Math.min(r,P.necro_shield);P.necro_shield-=a;r-=a;burst(P.x,P.y,5,'#e8e0c8',1.8,40);
     if(necro_leg('necro_marrow')&&m&&!m.dead){dmgMon(m,a*1.5+5,'phys');burst(m.x,m.y,6,'#e8e0c8',2,30)}
     if(P.necro_shield<=0){delete P.buffs.necro_bonearmor;calc();burst(P.x,P.y,24,'#e8e0c8',3,60);SFX('break');
       if(necro_leg('necro_marrow'))explodeAt(P.x,P.y,2.4,necro_mul(spellD(12,20,6,9,Math.max(1,necro_sl('boneArmor'))),necro_boneMul()),'p','necro')}}
   if(P.necro_lich>0&&r>0){const a=Math.min(r,P.necro_lich);P.necro_lich-=a;r-=a;burst(P.x,P.y,4,`rgba(${necro_GREEN},.8)`,1.6,40,1,true)}
   if(d>0)P.necro_lastHurt=necro_clk;return r},
 update(dt){necro_clk+=dt;if(typeof P==='undefined'||!P||!P.S)return;
   for(const p of P.pets)if(p.necro_cmd&&p.necro_cmd<=necro_clk&&p.necro_base){p.dmin=p.necro_base.dmin;p.dmax=p.necro_base.dmax;p.sp=p.necro_base.sp;p.necro_cmd=0;p.necro_base=null}
   if(!(P.buffs&&P.buffs.necro_bonearmor))P.necro_shield=0;
   const lich=P.form==='lich',ti=necro_tier();
   if(lich&&ti>=3)necro_ess(2*dt);
   if(lich&&ti>=4){const cap=P.S.maxLife*.25;if(necro_clk-(P.necro_lastHurt||-99)>2)P.necro_lich=Math.min(cap,(P.necro_lich||0)+P.S.maxLife*.04*dt)}else P.necro_lich=0;
   if(typeof G!=='undefined'&&G&&G.spells&&!G.spells.some(s=>s.k==='necro_marks'))G.spells.push({k:'necro_marks',x:P.x,y:P.y})},
};
Object.assign(BUFFN,{necro_bonearmor:'Bone Armor',necro_command:'Command the Dead'});

/* ---------- registries: items ---------- */
BASES.push(
 {n:'Bone Wand',t:'weapon',w:1,h:2,d:[5,11],l:10,ic:'wand',v:'wand',col:'#e8e0c8',rng:'bolt',cls:'necro',sock:2},
 {n:'Grave Shroud',t:'armor',w:2,h:3,a:[4,7],l:1,ic:'armor',v:'robe',col:'#2a2a2a',cls:'necro',sock:3},
 {n:'Shrunken Head',t:'shield',w:1,h:1,a:[2,4],l:6,ic:'orb',v:'orb',col:'#8a6a4a',cls:'necro',sock:1},
 {n:'Lich Crown',t:'helm',w:2,h:2,a:[14,22],l:16,ic:'helm',v:'crown',col:'#c8d0b0',cls:'necro',sock:2},
);
LEGEND.push(
 {n:'The Ossuary Crook',b:'War Scythe',spec:'summoner',cls:'necro',l:12,m:[['tree_summoner',3],['petPct',50],['ed',120],['life',40]],fx:'necro_crook',
   desc:'+2 maximum skeletons, and every skeleton you raise rises Empowered, corpse or not.'},
 {n:"Gravemother's Heart",b:'Shrunken Head',spec:'summoner',cls:'necro',l:10,m:[['tree_summoner',3],['petPct',40],['mana',50]],fx:'necro_gravemother',
   desc:'Your minions explode in grave fire for 200% of their damage when they fall, and leave a fresh corpse behind.'},
 {n:'Spinecleaver',b:'Bone Wand',spec:'bone',cls:'necro',l:12,m:[['tree_bone',3],['spellPct',50],['ene',20],['mana',40]],fx:'necro_splinter',
   desc:'Bone Dart and Bone Lance split into three projectiles.'},
 {n:'Marrowguard',b:'Grave Shroud',spec:'bone',cls:'necro',l:14,m:[['tree_bone',2],['armor',90],['life',60],['spellPct',25]],fx:'necro_marrow',
   desc:'Bone Armor lashes attackers for 150% of the damage it absorbs, and bursts in a nova of bone when it breaks.'},
 {n:'The Pale Censer',b:'Skull Shield',spec:'curses',cls:'necro',l:12,m:[['tree_curses',3],['spellPct',30],['armor',40],['mana',40]],fx:'necro_censer',
   desc:'Every curse you cast leaves a lingering plague cloud over its area.'},
 {n:"Doomsayer's Scythe",b:'Scythe',spec:'curses',cls:'necro',l:10,m:[['tree_curses',3],['ed',150],['ll',5],['ene',15]],fx:'necro_contagion',
   desc:'When a cursed enemy dies, all of its curses leap to every enemy within 3 yards.'},
);
Object.assign(MODTXT,{tree_summoner:v=>`+${v} to Summoner Skills`,tree_bone:v=>`+${v} to Bone Skills`,tree_curses:v=>`+${v} to Curse Skills`});

/* ---------- sprites ---------- */
function necro_skull(x,y,r,eye){E(x,y,r,r*1.05,'#f2ead4','#8a8270');E(x+r*.3,y+r*.55,r*.6,r*.35,'#d8d0bc','#7a7262');
  E(x-r*.15,y,r*.28,r*.32,'#120806');E(x+r*.5,y,r*.28,r*.32,'#120806');if(eye){E(x+r*.5,y,r*.13,r*.13,eye);GL(x+r*.5,y,r*1.4,'rgba(120,255,110,.7)')}}
function necro_arm(lk,sw,mv,w,t,bony,bob){const lu=necro_cl(sw/.2,0,1),wp=lk.wpn,rng=wp&&necro_rangedV(wp.v),a=rng?-.2-lu*.3:-lu*1.1+(mv?w*.06:0);
  const sleeve=lk.armor?shade(lk.armor.c,.75):'#26262a';
  C.save();C.translate(9,-35);C.rotate(a);
  if(bony){L([0,0,3,9],2.2,'#e0d8c2');E(3,9.5,2,2,'#e8e0cc','#8a8270')}else{L([0,0,3,9],4.2,sleeve);E(3,9.5,2.2,2.2,lk.gloves||'#d6dccb')}
  C.translate(3,10);if(wp)drawWpn(wp.v,wp.c,wp.g,t);else{L([0,4,0,-15],2,'#e8e0c8');E(0,-17,2.6,2.6,'#f0ffe0','#4a9a30')}
  C.restore();const hx=9+3*Math.cos(a)-10*Math.sin(a),hy=-35+3*Math.sin(a)+10*Math.cos(a);GL(hx,hy-bob,9,'rgba(120,255,110,.5)')}
function necro_rangedV(v){return typeof RANGEDV!=='undefined'&&RANGEDV.has(v)}
function necro_offhand(lk,t){const o=lk.off;if(!o)return;if(o.wpn){C.save();C.translate(-11,-27);C.rotate(-.25);drawWpn(o.v,o.c,o.g,t);C.restore()}else drawOff(o)}
function necro_human(t,mv,sw,lk){const w=mv?Math.sin(t*10):0,bob=mv?Math.abs(Math.cos(t*10))*1.4:Math.sin(t*2)*.6;C.translate(0,-bob);
  const ar=lk.armor,rc=ar?ar.c:'#2a2a2a',rl=shade(rc,1.2),rd=shade(rc,.35),sway=Math.sin(t*3)*1.3+(mv?w*2:0),boot=lk.boots||'#1e1a18';
  PG([-8,-46,6,-46,5,-14,-2+sway,-3,-5+sway,-9,-9+sway,-1,-12+sway,-8,-15+sway,-2,-13,-20],'#18181c','#040406');
  L([-3,-16,-3-w*4,-1],4.5,'#1c1a1a');E(-3-w*4,-1.5,3.8,2.2,shade(boot,.9),shade(boot,.4));
  L([3,-16,3+w*4,-1],4.5,'#262222');E(3+w*4,-1.5,4,2.3,shade(boot,1.1),shade(boot,.45));
  L([-7,-42,-11,-27],4,shade(rc,.6));E(-11,-27,2.2,2.2,lk.gloves||'#d6dccb');GL(-11,-27-bob,7,'rgba(120,255,110,.45)');
  necro_offhand(lk,t);
  if(ar&&ar.v!=='robe'){drawTorso(ar);PG([-10,-26,10,-26,12,-14,9,-8,6,-12,3,-6,0,-11,-3,-5,-6,-11,-9,-7,-12,-13],rl,rd)}
  else{PG([-9,-45,9,-45,12,-14,9,-8,6,-12,3,-6,0,-11,-3,-5,-6,-11,-9,-7,-12,-13],rl,rd);L([1,-42,2,-12],1,'rgba(0,0,0,.35)');
    for(let k=0;k<3;k++)Qc(-6,-38+k*4,0,-36+k*4,6,-38+k*4,.9,'rgba(220,210,180,.25)');if(ar&&ar.g)GL(0,-30,18,ar.g)}
  L([-10,-26,10,-26],2,'#3a2e24');E(0,-26,2.2,2.2,'#e8e0c8','#7a7262');L([-2,-24,-3,-16],1.2,'#5a4a3a');
  necro_skull(-7.5,-44,3.6,null);necro_skull(7.5,-44.5,3.8,null);
  if(lk.helm){E(1.5,-51,5.6,6.6,'#d6dccb','#7a8272');drawHelm(lk.helm);E(4.5,-51.5,1,1,"#b6ff9a");GL(4.5,-51.5-bob,5,'rgba(120,255,100,.8)')}
  else{PG([-7.5,-44,-8,-56,-2,-62,5,-61,9.5,-55,9,-49,6,-56,0,-57,-3,-50,-4,-44],'#2a2a30','#060608');E(2.5,-51,5,6,'#d6dccb','#6e766a');
    PG([-3,-50,-2,-58,4,-60,9,-55,6,-56,0,-56],'#202026','#060608');E(5,-51.5,1,1.1,'#b6ff9a');E(2,-51.5,.9,1,'#b6ff9a');GL(3.5,-51.5-bob,6,'rgba(120,255,100,.85)');L([3,-47,6,-47.3],.8,'rgba(40,50,40,.7)')}
  necro_arm(lk,sw,mv,w,t,false,bob)}
function necro_lich(t,mv,sw,lk){const ti=necro_tier(),fl=Math.sin(t*2.2)*2.5,w=mv?Math.sin(t*6)*.5:0,lift=6+fl;C.translate(0,-lift);
  const ar=lk.armor,rc=ar?shade(ar.c,.8):'#26262c',rl=shade(rc,1.1);
  GL(0,-6-lift,22,'rgba(90,255,120,.18)');GL(0,-30-lift,34,'rgba(90,255,120,.12)');
  if(ti>=3){for(let k=0;k<3;k++){const a=t*2+k*2.09;const x=Math.cos(a)*16,y=-34+Math.sin(a)*7;C.globalAlpha*=.8;E(x,y,2.2,2.2,'#e6ffe8','#60d070');C.globalAlpha/=.8;GL(x,y-lift,8,'rgba(150,255,190,.8)')}}
  const sway=Math.sin(t*2.6)*2+w*3;
  PG([-9,-46,6,-46,3,-16,-4+sway,0,-8+sway,-10,-12+sway,-2,-15+sway,-12,-13,-24],'rgba(20,20,24,.95)','rgba(6,6,8,.25)');
  PG([-10,-44,10,-44,14,-16,10,-2+sway,6,-12,2,1+sway,-2,-10,-6,-1+sway,-10,-11,-14,-3+sway,-13,-18],rl,'rgba(10,10,12,.15)');
  L([-7,-42,-11,-28],2.2,'#e0d8c2');E(-11,-27,2,2,'#e8e0cc','#8a8270');GL(-11,-27-lift,8,'rgba(120,255,110,.6)');necro_offhand(lk,t);
  PG([-8,-45,8,-45,7,-26,-7,-26],'#141416','#040405');L([0,-45,0,-24],2,'#d8d0bc');for(let k=0;k<4;k++)Qc(-6,-42+k*4,0,-39+k*4,6,-42+k*4,1.6,'#ebe3cc');
  if(ti>=2){E(1,-35,2.6,3.4,'#e0ffd0','#40c040');GL(1,-35-lift,14,'rgba(110,255,120,.85)')}
  L([-9,-26,9,-26],1.8,'#3a2e24');
  necro_skull(-7.5,-45,3.8,null);necro_skull(7.5,-45.5,4,null);
  if(ti>=1){PG([-10,-46,-14,-56,-7,-48],'#f0e8d0','#8a8270');PG([10,-47,14,-57,7,-49],'#f0e8d0','#8a8270');PG([-6,-48,-8,-55,-4,-49],'#e8e0c8','#7a7262')}
  if(!lk.helm&&ti<4)PG([-8,-45,-8,-57,-2,-63,5,-62,10,-56,9,-49,6,-57,0,-58,-4,-50,-5,-45],'#1e1e22','#040406');
  E(2,-52,6,6.8,'#f4efdc','#8a8470');E(3.6,-46.5,4,2.2,'#e0d8c4','#7a7262');L([1,-46,6,-46],.8,'#3a3428');
  E(.2,-52.5,1.7,2,'#0a0604');E(4.6,-52.5,1.7,2,'#0a0604');const ec=ti>=4?'#e8fff0':'#a8ff90';E(.2,-52.5,.8,.8,ec);E(4.6,-52.5,.8,.8,ec);
  GL(2.4,-52.5-lift,ti>=4?10:7,ti>=4?'rgba(170,255,210,.95)':'rgba(120,255,100,.9)');
  if(lk.helm&&ti<4)drawHelm(lk.helm);
  if(ti>=4){Qc(-2,-57,-9,-62,-8,-73,2.6,'#ece4cc');Qc(6,-57,13,-62,13,-73,2.6,'#ece4cc');
    PG([-4,-56,-4,-63,-1,-59,2,-66,5,-59,8,-63,8,-56],'#f0e8d0','#7a7262');E(2,-59,1.2,1.2,'#a0ffb0');GL(2,-60-lift,12,'rgba(140,255,160,.8)')}
  necro_arm(lk,sw,mv,0,t,true,lift)}
function necro_skelBody(t,mv,sw,c,d,eye){const w=mv?Math.sin(t*11):0,lu=necro_cl(sw/.2,0,1);
  L([-3,-19,-3-w*3,-10,-3-w*5,0],2.6,d);L([3,-19,3+w*3,-10,3+w*5,0],2.6,c);
  E(0,-20,5.5,2.6,c,d);L([0,-20,0,-36],2.4,d);for(let k=0;k<4;k++)Qc(-5,-34+k*3.5,0,-31.5+k*3.5,5,-34+k*3.5,1.7,c);
  L([-6,-37,6,-37],2.6,c);L([-6,-37,-9,-29],2,d);E(-11,-27,5,6.5,'#7a6a50','#2a2418');E(-11,-27,1.6,1.6,'#c8b070');
  E(1,-44,6,6.5,'#fff8e4','#9a927c');E(2.5,-38,4,2,'#d8d0bc','#8a8272');E(-.5,-44,1.6,1.9,'#1a0808');E(3.8,-44,1.6,1.9,'#1a0808');
  E(3.8,-44,.7,.7,eye);E(-.5,-44,.6,.6,eye);GL(2,-44,6,'rgba(120,255,110,.7)');
  C.save();C.translate(6,-37);C.rotate(-.9+lu*1.8);L([0,0,3,9],2,c);L([3,9,3,-15],2.4,'#9aa0a6');L([3,9,3,-15],.8,'#e8ecf0');L([-1,6,7,6],2,'#4a3a2a');C.restore()}
Object.assign(SPR,{
 necro(t,mv,sw,ex){ex=ex||{};const lk=ex.lk||{};if(ex.form==='lich')necro_lich(t,mv,sw,lk);else necro_human(t,mv,sw,lk)},
 necro_skel(t,mv,sw){necro_skelBody(t,mv,sw,'#f0e8d0','#a8a088','#9aff80')},
 necro_skelE(t,mv,sw){GL(0,-26,26,'rgba(110,255,130,.25)');necro_skelBody(t,mv,sw,'#f4f0dc','#9ab08a','#d0ffc0');
   PG([-6,-38,-9,-45,-3,-39],'#e8e0c8','#7a7262');PG([6,-38,9,-45,3,-39],'#e8e0c8','#7a7262');E(0,-30,2,2.4,'#c0ffb0','#40a040');GL(0,-30,8,'rgba(120,255,120,.7)')},
 necro_tide(t,mv,sw){C.globalAlpha*=.82;GL(0,-24,24,'rgba(110,255,140,.3)');necro_skelBody(t,mv,sw,'#dff8dc','#7aa080','#e0ffe0')},
 necro_mage(t,mv,sw){const lu=necro_cl(sw/.25,0,1),f=Math.sin(t*3)*1.5;
   PG([-8,-40,8,-40,11,-2+f,4,-6,0,-1-f,-4,-6,-11,-2+f],'#2a3a5a','#08101c');L([-8,-38,8,-38],1.4,'#c8b070');for(let k=0;k<3;k++)Qc(-4,-34+k*3.5,0,-32+k*3.5,4,-34+k*3.5,1.4,'#e8e0c8');
   PG([-6,-41,-6,-52,0,-57,7,-52,7,-42],'#1e2a44','#060a14');E(1,-46,5,5.6,'#fff8e4','#9a927c');E(-.5,-46,1.4,1.7,'#0a0606');E(3.4,-46,1.4,1.7,'#0a0606');
   E(3.4,-46,.6,.6,'#b0e8ff');GL(2,-46,6,'rgba(140,210,255,.8)');L([6,-36,10,-30],2,'#e8e0c8');L([11,-2,11,-58],2.2,'#d8d0bc');
   E(11,-60,3.6,3.6,'#e8f8ff','#3a7aff');GL(11,-60,12+lu*10,'rgba(120,190,255,.8)');PG([8,-56,11,-64,14,-56],'#e8e0c8','#7a7262')},
 necro_colossus(t,mv,sw){const w=mv?Math.sin(t*5):0,lu=necro_cl(sw/.3,0,1),br=Math.sin(t*2)*1.2;
   GL(0,-50,60,'rgba(110,255,130,.15)');
   L([-12,-36,-12-w*6,-14,-13-w*7,-2],10,'#b8b098');L([12,-36,12+w*6,-14,13+w*7,-2],10,'#d0c8b0');E(-13-w*7,-2,8,3,'#a8a088','#4a4436');E(13+w*7,-2,8,3,'#c8c0a8','#4a4436');
   for(const[x,y]of[[-12,-18],[12,-18]])necro_skull(x,y,3.6,null);
   E(0,-40,16,7,'#d8d0b8','#6a6452');
   PG([-22,-92+br,22,-92+br,18,-46,0,-40,-18,-46],'#3a3630','#0e0c0a');
   for(let k=0;k<6;k++)Qc(-18+k*.5,-84+k*7+br,0,-78+k*7+br,18-k*.5,-84+k*7+br,3.4,'#ece4cc');L([0,-92+br,0,-42],4,'#d0c8b0');
   E(0,-64+br,5,6,'#c0ffb0','#30a040');GL(0,-64+br,24,'rgba(110,255,120,.8)');
   for(const[x,y,r]of[[-20,-92,8],[20,-92,8],[-26,-84,5],[26,-84,5]])necro_skull(x,y+br,r,null);
   E(4,-104+br,9,9.5,'#f4efdc','#8a8470');E(7,-97+br,6,3,'#e0d8c4','#7a7262');E(1,-105+br,2.4,2.8,'#0a0604');E(8,-105+br,2.4,2.8,'#0a0604');
   E(8,-105+br,1.1,1.1,'#d0ffc0');E(1,-105+br,1,1,'#d0ffc0');GL(4.5,-105+br,12,'rgba(130,255,120,.9)');
   Qc(-2,-110+br,-14,-116+br,-14,-128+br,4,'#ece4cc');Qc(10,-110+br,22,-116+br,22,-128+br,4,'#ece4cc');
   L([-22,-88+br,-30,-60,-28,-40],9,'#c8c0a8');E(-28,-36,9,8,'#d8d0b8','#6a6452');for(let k=0;k<3;k++)PG([-34+k*5,-40,-32+k*5,-50,-30+k*5,-40],'#f0e8d0','#8a8270');
   C.save();C.translate(22,-88+br);C.rotate(-.5+lu*1.7);L([0,0,6,22,8,44],9,'#d8d0b8');E(8,48,10,9,'#e0d8c0','#6a6452');for(let k=0;k<3;k++)PG([2+k*6,52,4+k*6,62,6+k*6,52],'#f0e8d0','#8a8270');C.restore()},
});

/* ---------- skill icons ---------- */
function necro_icoSkull(g,fl,x,y,r,eye,glow){g.globalCompositeOperation='source-over';fl('#ece4cc',()=>g.ellipse(x,y,r,r*1.05,0,0,7));fl('#d0c8b0',()=>g.ellipse(x+r*.05,y+r*.75,r*.6,r*.35,0,0,7));
  fl('#140a08',()=>g.ellipse(x-r*.4,y,r*.28,r*.32,0,0,7));fl('#140a08',()=>g.ellipse(x+r*.4,y,r*.28,r*.32,0,0,7));fl('#140a08',()=>{g.moveTo(x,y+r*.35);g.lineTo(x-r*.12,y+r*.55);g.lineTo(x+r*.12,y+r*.55)});
  g.globalCompositeOperation='lighter';if(eye){glow(x-r*.4,y,r*.4,eye);glow(x+r*.4,y,r*.4,eye)}}
function necro_icoSpike(g,fl,x,y,w,h){g.globalCompositeOperation='source-over';fl('#e8e0cc',()=>{g.moveTo(x-w,y);g.lineTo(x,y-h);g.lineTo(x+w,y)});fl('rgba(90,80,64,.6)',()=>{g.moveTo(x,y);g.lineTo(x,y-h);g.lineTo(x+w,y)});g.globalCompositeOperation='lighter'}
Object.assign(SKBG,{boneDart:['#4a4438','#0e0c0a'],raiseDead:['#2a4a2a','#060e06'],lichForm:['#2a3a2a','#040804'],bonestep:['#3a3a34','#0a0a08'],
 skelLegion:['#2a4a2a','#060e06'],skelMages:['#24345a','#060a16'],boneColossus:['#3a4a30','#0a0e06'],corpseBurst:['#5a1a14','#140404'],commandDead:['#2a5a34','#061208'],graveTide:['#2a4a30','#040a06'],
 boneLance:['#4a4438','#0e0c0a'],boneWall:['#45403a','#0c0a08'],bonePrison:['#3a3a40','#0a0a0e'],boneArmor:['#4a4438','#0e0c0a'],boneSpirit:['#2a4a3a','#06100c'],boneStorm:['#4a4a40','#0e0e0a'],
 curseWeaken:['#3a2a5a','#0a0614'],plagueCloud:['#2a4a1a','#081004'],siphonLife:['#5a1a2a','#140408'],curseTerror:['#5a4a1a','#140e04'],curseWither:['#2a3a5a','#060a14'],curseDoom:['#2a4a1a','#040a02']});
Object.assign(SKDRAW,{
 boneDart(g,glow,st,fl){glow(46,18,14,'rgba(140,255,140,.6)');st(6,'#ece4cc',()=>{g.moveTo(14,50);g.lineTo(46,18)});st(2,'rgba(255,255,255,.7)',()=>{g.moveTo(18,44);g.lineTo(44,20)});
   g.globalCompositeOperation='source-over';fl('#ece4cc',()=>{g.ellipse(12,48,5,5,0,0,7)});fl('#ece4cc',()=>{g.ellipse(17,53,5,5,0,0,7)});g.globalCompositeOperation='lighter';
   for(let i=0;i<3;i++)st(2,`rgba(200,255,200,${.6-i*.18})`,()=>{g.moveTo(8+i*4,38-i*2);g.lineTo(2+i*4,44-i*2)})},
 raiseDead(g,glow,st,fl){glow(32,40,26,'rgba(110,255,120,.45)');g.globalCompositeOperation='source-over';fl('#1a1410',()=>g.ellipse(32,54,24,7,0,0,7));g.globalCompositeOperation='lighter';
   necro_icoSkull(g,fl,32,30,13,'rgba(140,255,120,1)',glow);g.globalCompositeOperation='source-over';
   st(3,'#ece4cc',()=>{g.moveTo(12,54);g.lineTo(14,40);g.moveTo(14,40);g.lineTo(10,34);g.moveTo(14,40);g.lineTo(16,33);g.moveTo(52,54);g.lineTo(50,40);g.moveTo(50,40);g.lineTo(54,34);g.moveTo(50,40);g.lineTo(48,33)});g.globalCompositeOperation='lighter'},
 lichForm(g,glow,st,fl){glow(32,30,28,'rgba(110,255,140,.5)');g.globalCompositeOperation='source-over';
   fl('#1e1e24',()=>{g.moveTo(10,62);g.lineTo(16,24);g.lineTo(32,10);g.lineTo(48,24);g.lineTo(54,62)});g.globalCompositeOperation='lighter';necro_icoSkull(g,fl,32,32,12,'rgba(150,255,140,1)',glow);
   g.globalCompositeOperation='source-over';fl('#ece4cc',()=>{g.moveTo(20,18);g.lineTo(22,8);g.lineTo(27,14);g.lineTo(32,4);g.lineTo(37,14);g.lineTo(42,8);g.lineTo(44,18)});g.globalCompositeOperation='lighter';glow(32,10,8,'rgba(160,255,170,.9)')},
 bonestep(g,glow,st,fl){for(let i=0;i<4;i++)st(4,`rgba(200,255,210,${.85-i*.2})`,()=>{g.moveTo(26+i*2,14+i*8);g.lineTo(58-i*3,14+i*8)});
   for(const[x,h]of[[8,26],[16,36],[24,22]])necro_icoSpike(g,fl,x,56,4,h);glow(16,44,16,'rgba(130,255,140,.4)')},
 skelLegion(g,glow,st,fl){glow(32,40,28,'rgba(110,255,120,.35)');necro_icoSkull(g,fl,16,40,8,'rgba(140,255,120,1)',glow);necro_icoSkull(g,fl,48,40,8,'rgba(140,255,120,1)',glow);necro_icoSkull(g,fl,32,26,10,'rgba(160,255,140,1)',glow)},
 skelMages(g,glow,st,fl){glow(46,16,16,'rgba(120,190,255,.8)');st(3,'#d8d0bc',()=>{g.moveTo(46,58);g.lineTo(46,18)});glow(46,16,7,'rgba(230,245,255,1)');
   g.globalCompositeOperation='source-over';fl('#22304e',()=>{g.moveTo(8,60);g.lineTo(14,30);g.lineTo(24,18);g.lineTo(36,30);g.lineTo(40,60)});g.globalCompositeOperation='lighter';necro_icoSkull(g,fl,24,34,9,'rgba(150,210,255,1)',glow)},
 boneColossus(g,glow,st,fl){glow(32,40,30,'rgba(110,255,120,.35)');g.globalCompositeOperation='source-over';
   st(5,'#ece4cc',()=>{g.moveTo(16,10);g.quadraticCurveTo(6,16,8,28);g.moveTo(48,10);g.quadraticCurveTo(58,16,56,28)});
   fl('#d8d0b8',()=>{g.moveTo(10,62);g.lineTo(14,40);g.lineTo(50,40);g.lineTo(54,62)});for(let i=0;i<3;i++)st(3,'#8a8270',()=>{g.moveTo(16,46+i*5);g.lineTo(48,46+i*5)});
   g.globalCompositeOperation='lighter';necro_icoSkull(g,fl,32,26,13,'rgba(140,255,120,1)',glow)},
 corpseBurst(g,glow,st,fl){glow(32,36,28,'rgba(255,90,40,.55)');glow(32,36,14,'rgba(140,255,120,.7)');
   for(let i=0;i<10;i++){const a=i/10*6.283;st(3,i%2?'rgba(236,228,204,.95)':'rgba(255,120,90,.9)',()=>{g.moveTo(32+Math.cos(a)*8,36+Math.sin(a)*8);g.lineTo(32+Math.cos(a)*26,36+Math.sin(a)*26)})}glow(32,36,6,'rgba(255,255,230,1)')},
 commandDead(g,glow,st,fl){for(let i=0;i<3;i++)st(2.5,`rgba(140,255,150,${.9-i*.25})`,()=>g.ellipse(32,54,10+i*8,3+i*2.4,0,0,6.283));
   st(4,'#ece4cc',()=>{g.moveTo(32,52);g.lineTo(32,30);g.moveTo(32,30);g.lineTo(22,16);g.moveTo(32,30);g.lineTo(28,12);g.moveTo(32,30);g.lineTo(36,12);g.moveTo(32,30);g.lineTo(42,16)});glow(32,20,14,'rgba(140,255,150,.7)')},
 graveTide(g,glow,st,fl){glow(32,48,30,'rgba(110,255,130,.55)');st(3,'rgba(160,255,170,.8)',()=>{g.moveTo(2,52);g.quadraticCurveTo(18,40,32,52);g.quadraticCurveTo(46,62,62,48)});
   for(const[x,y,r]of[[12,40,6],[24,30,7],[38,32,7],[52,38,6],[32,46,5]])necro_icoSkull(g,fl,x,y,r,'rgba(150,255,140,1)',glow)},
 boneLance(g,glow,st,fl){glow(52,12,14,'rgba(140,255,140,.5)');st(5,'#ece4cc',()=>{g.moveTo(8,56);g.lineTo(52,12)});g.globalCompositeOperation='source-over';
   fl('#f4eedc',()=>{g.moveTo(58,6);g.lineTo(44,14);g.lineTo(50,20)});g.globalCompositeOperation='lighter';for(let i=0;i<3;i++)st(2,`rgba(220,255,220,${.7-i*.2})`,()=>{g.moveTo(14+i*8,40-i*8);g.lineTo(6+i*8,36-i*8)})},
 boneWall(g,glow,st,fl){glow(32,52,28,'rgba(130,255,140,.3)');for(const[x,h]of[[8,30],[18,42],[28,34],[38,46],[48,36],[58,28]])necro_icoSpike(g,fl,x,58,5,h)},
 bonePrison(g,glow,st,fl){glow(32,40,22,'rgba(255,90,60,.4)');st(2,'rgba(236,228,204,.5)',()=>g.ellipse(32,48,24,9,0,0,6.283));
   for(let i=0;i<8;i++){const a=i/8*6.283,x=32+Math.cos(a)*24,y=48+Math.sin(a)*9;necro_icoSpike(g,fl,x,y,3.5,22+Math.sin(a)*6)}},
 boneArmor(g,glow,st,fl){glow(32,32,26,'rgba(236,228,204,.35)');g.globalCompositeOperation='source-over';fl('#2a2622',()=>{g.moveTo(32,6);g.lineTo(54,16);g.lineTo(50,42);g.lineTo(32,58);g.lineTo(14,42);g.lineTo(10,16)});
   st(2.5,'#ece4cc',()=>{g.moveTo(32,8);g.lineTo(32,54)});for(let i=0;i<4;i++)st(3.5,'#ece4cc',()=>{g.moveTo(16,18+i*8);g.quadraticCurveTo(32,24+i*8,48,18+i*8)});g.globalCompositeOperation='lighter'},
 boneSpirit(g,glow,st,fl){for(let i=0;i<4;i++)glow(16-i*3+i*6,48-i*6,10-i,'rgba(140,255,160,.35)');glow(40,24,22,'rgba(130,255,150,.6)');
   necro_icoSkull(g,fl,40,24,10,'rgba(220,255,220,1)',glow);st(3,'rgba(200,255,210,.6)',()=>{g.moveTo(32,32);g.quadraticCurveTo(18,40,6,58)})},
 boneStorm(g,glow,st,fl){glow(32,32,14,'rgba(140,255,150,.6)');for(let i=0;i<6;i++){const a=i/6*6.283;
   st(4,'rgba(236,228,204,.95)',()=>{g.moveTo(32+Math.cos(a)*14,32+Math.sin(a)*14);g.quadraticCurveTo(32+Math.cos(a+.5)*26,32+Math.sin(a+.5)*26,32+Math.cos(a+1)*24,32+Math.sin(a+1)*24)})}},
 curseWeaken(g,glow,st,fl){glow(32,32,26,'rgba(170,90,255,.6)');st(2,'rgba(210,170,255,.8)',()=>g.arc(32,32,20,0,6.283));
   st(5,'rgba(230,200,255,.95)',()=>{g.moveTo(32,12);g.lineTo(32,48);g.moveTo(20,36);g.lineTo(32,50);g.lineTo(44,36)})},
 plagueCloud(g,glow,st,fl){for(const[x,y,r]of[[22,36,14],[38,30,16],[30,44,12],[46,44,11]])glow(x,y,r*1.4,'rgba(120,255,80,.55)');
   for(const[x,y]of[[20,24],[44,18],[50,34],[14,44]])glow(x,y,4,'rgba(200,255,150,1)')},
 siphonLife(g,glow,st,fl){glow(22,40,18,'rgba(255,50,70,.6)');g.globalCompositeOperation='source-over';fl('#c01830',()=>{g.moveTo(22,22);g.quadraticCurveTo(34,40,22,52);g.quadraticCurveTo(10,40,22,22)});g.globalCompositeOperation='lighter';
   st(3,'rgba(140,255,150,.9)',()=>{g.moveTo(26,34);g.bezierCurveTo(36,20,44,44,56,14)});glow(56,14,8,'rgba(170,255,170,1)')},
 curseTerror(g,glow,st,fl){glow(32,32,28,'rgba(255,200,80,.45)');g.globalCompositeOperation='source-over';fl('#2a1e10',()=>g.ellipse(32,32,16,20,0,0,7));fl('#ffe8a0',()=>g.ellipse(26,26,3.5,5,0,0,7));fl('#ffe8a0',()=>g.ellipse(38,26,3.5,5,0,0,7));
   fl('#0a0604',()=>g.ellipse(32,42,5,8,0,0,7));g.globalCompositeOperation='lighter';glow(26,26,6,'rgba(255,230,150,.9)');glow(38,26,6,'rgba(255,230,150,.9)');for(let i=0;i<3;i++)st(2,`rgba(255,220,140,${.7-i*.2})`,()=>g.arc(32,32,22+i*5,-2.6,-.5))},
 curseWither(g,glow,st,fl){glow(32,34,26,'rgba(130,180,255,.45)');st(4,'#8a8a7a',()=>{g.moveTo(32,60);g.lineTo(32,30);g.lineTo(20,16);g.moveTo(32,38);g.lineTo(46,24);g.moveTo(26,24);g.lineTo(18,26);g.moveTo(42,28);g.lineTo(50,30)});
   for(const[x,y]of[[18,16],[50,22],[14,30]])glow(x,y,4,'rgba(180,210,255,.9)');st(1.5,'rgba(200,220,255,.6)',()=>{g.moveTo(10,10);g.lineTo(54,54)})},
 curseDoom(g,glow,st,fl){glow(32,32,28,'rgba(110,255,90,.5)');st(2,'rgba(160,255,140,.85)',()=>g.arc(32,32,24,0,6.283));
   for(let i=0;i<5;i++){const a=-1.57+i/5*6.283,b=-1.57+(i+2)/5*6.283;st(1.5,'rgba(160,255,140,.6)',()=>{g.moveTo(32+Math.cos(a)*24,32+Math.sin(a)*24);g.lineTo(32+Math.cos(b)*24,32+Math.sin(b)*24)})}
   necro_icoSkull(g,fl,32,32,10,'rgba(170,255,140,1)',glow)},
});
