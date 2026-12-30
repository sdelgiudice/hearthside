'use strict';
/* ============ Wildheart combat: stats, classes, skills, pets, monsters, bosses, loot ============ */
const need=l=>Math.round(60*Math.pow(l,2.2));
const CLS=()=>CLASSES[P&&P.cls]||CLASSES.druid;
function sl(id,s){s=s||P.S;const b=P.skills[id]||0;if(!b)return 0;const k=SK[id];if(!k)return 0;if(k.cls&&k.cls!==(P.cls||'druid'))return 0;
  if(k.tree!=='starter'&&(!P.spec||P.spec!==k.tree||P.lvl<UNLOCKS[SPECS[k.tree].skills.indexOf(id)]))return 0;
  return b+(s.all||0)+(s['tree_'+k.tree]||0)+(s[SKMOD[id]]||0)}
function unlockLvl(id){const k=SK[id];if(!k||k.tree==='starter')return k?(k.lv||1):1;return UNLOCKS[SPECS[k.tree].skills.indexOf(id)]}
const spellD=(lo,hi,a,b,l)=>{const m=P&&P.S?P.S.spellMul:1;return[Math.round((lo+a*l)*m),Math.round((hi+b*l)*m)]};
const wdmg=mult=>[Math.round(P.S.dmn*mult),Math.round(P.S.dmx*mult)];
function petMul(){return P&&P.S?P.S.petMul:1}
function wolfStats(l){const pk=P.S?sl('pack'):0,m=(1+.1*pk)*petMul(),lv=P.lvl;return{hp:Math.round((40+25*l)*(1+lv*.08)*m),d:[Math.round((2+2*l)*(1+lv*.07)*m),Math.round((5+3*l)*(1+lv*.07)*m)]}}
function maxWolves(){const pk=P.S?sl('pack'):0;return Math.min(8,1+(pk?1+Math.floor(pk/4):0)+(P.spec==='wild'?1:0)+(P.S&&P.S.leg.packBoom?2:0))}
function direStats(l){const m=petMul(),lv=P.lvl;return{hp:Math.round((200+80*l)*(1+lv*.08)*m),d:[Math.round((8+6*l)*(1+lv*.07)*m),Math.round((14+9*l)*(1+lv*.07)*m)]}}
const RESN={mana:'mana',rage:'rage',energy:'energy'};
function calc(){const CL=CLS();
  const s={str:P.str,dex:P.dex,vit:P.vit,ene:P.ene,life:0,mana:0,armor:0,ar:0,ed:0,dmin:0,dmax:0,ll:0,ml:0,ias:0,frw:0,mf:0,gf:0,regen:0,all:0,light:0,bearPct:0,emberPct:0,fire:0,cold:0,spellPct:0,crit:0,petPct:0,
    sk_ember:0,sk_wolves:0,sk_bear:0,sk_maul:0,sk_quake:0,leg:{},lifeP:0,armorP:0,dmgP:0,dr:0,xpP:0,manaRegen:1,resRegen:1,regenPct:0,deflect:0,aff:0,ambush:0,resMax:0,speedP:0};
  for(const sp in SPECS)s['tree_'+sp]=0;
  const setCnt={};
  for(const k in P.equip){const it=P.equip[k];if(!it)continue;s.armor+=it.armor||0;for(const[m,v]of itemMods(it))s[m]=(s[m]||0)+v;if(it.set)setCnt[it.set]=(setCnt[it.set]||0)+1;if(it.leg)s.leg[it.leg]=1;const b=baseByName(it.base);if(b&&b.cls===P.cls)s.aff++}
  for(const id in setCnt)for(const n in SETS[id].bonus)if(setCnt[id]>=+n)for(const[m,v]of SETS[id].bonus[n])s[m]=(s[m]||0)+v;
  const B=P.buffs||{};
  if(B.fury)s.dmgP+=50;if(B.stone)s.armorP+=100;if(B.fortune)s.mf+=100;if(B.mana){s.manaRegen*=3;s.resRegen*=2}if(B.wisdom)s.xpP+=50;if(B.skill)s.all+=2;if(B.vigor)s.regenPct+=5;
  const D=DIFFS[P.diff||0];s.mf+=D.rew;s.gf+=D.rew;s.xpP+=D.rew;
  P.S=s;
  if(P.cls==='druid'){
    if(B.frenzy){const l=B.frenzy.l;s.ias+=30+3*l;s.ll+=4+.3*l;s.dmgP+=15+3*l}
    if(B.gale){const l=B.gale.l;s.armorP+=15+5*l;s.deflect=Math.min(70,30+2*l)}
    const hide=sl('thickHide',s);if(hide){s.armorP+=20+8*hide;s.lifeP+=5+2*hide;s.dr+=Math.min(25,1+hide)}
    if(P.spec==='elemental'){s.spellPct+=20;s.manaRegen*=1.3}if(P.spec==='wild')s.petPct+=25}
  if(CL.calc)try{CL.calc(s)}catch(e){console.error(e)}
  s.dmgP+=10*s.aff;s.lifeP+=5*s.aff;
  const w=P.equip.weapon,bw=w&&baseByName(w.base),off=P.equip.shield,offW=off&&off.t==='weapon'?off:null,bear=P.form==='bear';
  let wmin=w?w.dmin:1,wmax=w?w.dmax:3;if(offW){wmin=(wmin+offW.dmin)/2;wmax=(wmax+offW.dmax)/2;s.ias+=15}s.dual=!!offW;
  let life=38+s.vit*3+(P.lvl-1)*3+s.life,mana=12+s.ene*2+(P.lvl-1)*1.5+s.mana,mult=1+(s.ed+s.str+s.dmgP)/100,armor=s.armor+Math.floor(s.dex/4),ias=s.ias,speed=4*(1+(s.frw+s.speedP)/100);
  s.form=null;
  if(bear){const bl=sl('bear',s),F=FORMS.find(f=>f.id===P.bearForm)||FORMS[0],fm=P.spec==='ursine'?1.5:1,fb=F.b;s.form=F;
    life*=1.3+.07*bl;mult+=.3+.15*bl+s.bearPct/100;armor*=1.5+.1*bl;speed=3.7*(1+s.frw/100);
    if(fb.lifeP)life*=1+fb.lifeP*fm/100;if(fb.armorP)armor*=1+fb.armorP*fm/100;if(fb.dmgP)mult+=fb.dmgP*fm/100;if(fb.ias)ias+=fb.ias*fm;if(fb.ll)s.ll+=fb.ll*fm;if(fb.speedP)speed*=1+fb.speedP/100;
    s.formFire=fb.fireP?fb.fireP*fm/100:0;s.formChill=!!fb.chill;s.formIgnite=!!fb.ignite;
    if(P.spec==='ursine'){life*=1.1;armor*=1.1}}
  life*=1+s.lifeP/100;armor*=1+s.armorP/100;
  s.res=CL.res||'mana';s.maxLife=Math.round(life);s.maxMana=Math.round(s.res==='mana'?mana:100+s.resMax);s.armorT=Math.round(armor);
  s.dmn=Math.max(1,Math.round((wmin+s.dmin)*mult));s.dmx=Math.max(s.dmn+1,Math.round((wmax+s.dmax)*mult));
  s.arT=20+s.dex*5+P.lvl*8+s.ar;s.atkT=(bear?.6:.72)/(1+ias/100);s.speed=speed;s.lightR=7+s.light;
  s.critC=Math.min(75,5+s.dex/10+s.crit);s.spellMul=1+s.ene*.015+s.spellPct/100;s.petMul=1+s.petPct/100;s.dr=Math.min(60,s.dr);
  s.ranged=!bear&&bw&&bw.rng?bw.rng:null;
  if(s.ranged==='bullet'){const offGun=offW&&(baseByName(offW.base)||{}).rng==='bullet';P.ammoMax=(bw.v==='rifle'?1:2)*(offGun?2:1);if(P.ammo==null||P.ammo>P.ammoMax)P.ammo=P.ammoMax}else{P.ammoMax=0}
  P.S=s;if(P.hp!=null){P.hp=Math.min(P.hp,s.maxLife);P.mp=Math.min(P.mp,s.maxMana)}}

/* ---------- feedback ---------- */
function floatTxt(e,t,c,big){G.texts.push({x:e.x,y:e.y,z:30,t,c,l:.9,big,ox:rf(-6,6)})}
function burst(x,y,n,col,sp=2,up=40,sz=1,add=false,life=.6){for(let i=0;i<n;i++){const a=rnd()*6.28,s=rf(.3,1)*sp;G.fx.push({x,y,z:rf(6,20),vx:Math.cos(a)*s,vy:Math.sin(a)*s,vz:rf(10,up)*1.6,l:rf(.5,1)*life,ml:life,c:col,s:sz*rf(1,2.2),add,g:200})}}
function flash(x,y,r,c,life=.25){G.fx.push({light:1,x,y,lr:r,lc:c,l:life,ml:life})}
function ring(x,y,r,c,l=.5){G.fx.push({ring:1,x,y,r:0,mr:r,l,ml:l,c})}
let lastMsg='',lastMsgT=0;
function msg(t,cls=''){const n=performance.now();if(t===lastMsg&&n-lastMsgT<1500)return;lastMsg=t;lastMsgT=n;const d=document.createElement('div');d.textContent=t;d.className=cls;$('log').appendChild(d);while($('log').children.length>6)$('log').firstChild.remove();setTimeout(()=>{d.style.opacity=0;setTimeout(()=>d.remove(),700)},5000)}
function gainRes(n){if(!P||!P.S)return;P.mp=clamp(P.mp+n,0,P.S.maxMana);if(n>0&&P.S.res==='rage')P.rageT=3}

/* ---------- damage ---------- */
const DKC={fire:'#ffb050',cold:'#9ad8ff',lightning:'#fff59a',poison:'#9aff70',arcane:'#d8a0ff',pet:'#bfe4ff'};
function dmgMon(m,d,kind,crit){if(m.dead)return;if(m.dormant)wakeGargoyle(m);if(m.kind==='B'&&!BOSS)return;
  if(m.shieldT>0){floatTxt(m,'immune','#ffe9a0');return}
  if(m.st.sunder>0)d*=1.25;if(m.st.freeze>0&&P.spec==='ice')d*=1.2;
  m.hp-=d;m.flash=.09;if(!m.aggro)aggroPack(m);
  if(m.shielded&&!(m.shieldCd>0)){m.shieldT=1;m.shieldCd=4}
  floatTxt(m,Math.round(d)+(crit?'!':''),DKC[kind]||(crit?'#ffe060':'#ffffff'),crit);
  const bone=m.t.bone;if(kind!=='dot'){const fx=kind==='fire'||kind==='cold'||kind==='lightning'||kind==='poison'||kind==='arcane';burst(m.x,m.y,fx?6:4,fx?DKC[kind]:bone?'#e8e0c8':'#9a1010',1.8,40,1,fx);
    if(kind==='phys')burst(m.x,m.y,3,'#fff0c0',2.6,30,.7,true,.25);SFX(kind==='fire'?'boom':'hit',.06)}
  if(kind!=='pet'&&kind!=='dot'){const CL=CLS();if(CL.onHit)try{CL.onHit(m,d,kind)}catch(e){console.error(e)}}
  if(m.hp<=0)kill(m)}
function applySt(m,k,v,t){if(m.dead)return;if(k==='burn'||k==='bleed'||k==='poison'){const o=m.st[k];if(!o||o.d<v)m.st[k]={d:v,t};else o.t=Math.max(o.t,t)}else{if(m.kind==='B'&&(k==='freeze'||k==='fear'))t*=.3;m.st[k]=Math.max(m.st[k]||0,t)}}
function aggroPack(m){m.aggro=true;if(m.dormant)wakeGargoyle(m);for(const o of G.mons)if(!o.dead&&dist(o,m)<5){o.aggro=true;if(o.dormant)wakeGargoyle(o)}}
function wakeGargoyle(m){m.dormant=false;m.aggro=true;SFX('break');burst(m.x,m.y,14,'#9a9a9a',2.4,50)}
function kill(m){if(m.dead)return;m.dead=true;m.dt=0;m.hp=0;gainXP(m.xp);P.stats.kills=(P.stats.kills||0)+1;questEvent('kill',m.type);if(m.kind==='c'||m.kind==='u')questEvent('elite');
  const bone=m.t.bone;G.decals.push({x:m.x,y:m.y,t:bone?'bones':'blood',s:rnd()*9});burst(m.x,m.y,14,bone?'#e8e0c8':'#7a0c0c',2.6,60);SFX('mdie',.08);
  if(!m.summoned&&m.kind!=='B')G.corpses.push({x:m.x,y:m.y,type:m.type,t:30});
  if(P.cls==='necro'&&dist(m,P)<12)P.ess=Math.min(100,(P.ess||0)+5);
  const CL=CLS();if(CL.onKill)try{CL.onKill(m)}catch(e){console.error(e)}
  if(m.type==='bomber'||m.fireEnc)explodeAt(m.x,m.y,1.7,[m.dmin*.8,m.dmax*.8],'m');
  dripDrop(m);
  if(m.kind==='B'){shake=.8;hitStop=.25;flash(m.x,m.y,8,'255,220,150',1.5);for(let i=0;i<4;i++)setTimeout(()=>{if(G)burst(m.x+rf(-1,1),m.y+rf(-1,1),30,'rgba(255,200,120,.9)',4,120,1.4,true,1.2)},i*180);bossLoot(m);bossDefeated(m)}
  else{dropLoot(m);if(m.kind==='u'){msg(`${m.name} has been slain.`,'c-unique');shake=.3;hitStop=.08;flash(m.x,m.y,4,'255,200,120',.5)}}
  if(P.tgt===m)P.tgt=null}
function gainXP(x){x*=1+(P.S.xpP||0)/100;P.xp+=Math.round(x);let up=false;while(P.xp>=need(P.lvl)){P.xp-=need(P.lvl);P.lvl++;P.statPts+=5;P.skillPts++;up=true;hubEvent('level',{lvl:P.lvl})}
  if(up){calc();P.hp=P.S.maxLife;if(P.S.res==='mana')P.mp=P.S.maxMana;SFX('lvl');banner('Level '+P.lvl,'+5 stat points · +1 skill point');ring(P.x,P.y,3,'255,220,120',.8);flash(P.x,P.y,6,'255,230,150',1);burst(P.x,P.y,30,'#ffe090',2,90,1,true,1);
    msg(`You reached level ${P.lvl}!`,'c-rare');
    if(P.lvl>=6&&!P.spec)msg('Choose your specialty! Press K.','c-rare');
    for(const id in SK)if(SK[id].cls===P.cls&&SK[id].tree===P.spec&&unlockLvl(id)===P.lvl)msg(`New ability unlocked: ${SK[id].n}. Press K.`,'c-rare');
    const tiers=CLS().sig?CLS().sig.tiers:[];const nf=tiers.find(f=>f.lvl===P.lvl);if(nf){msg(`New ${CLS().sig.n.replace(/s$/,'')} unlocked: ${nf.n}.`,'c-rare');if(P.cls!=='druid')P.sigSel=nf.id}
    save();renderPanels()}}
function hurtPlayer(d,m,kind){if(P.dead)return;if((P.dashT>0&&!(P.dashOpt&&P.dashOpt.iframes===false))||P.charge||P.ifr>0){floatTxt(P,'dodge','#a0ffe8');return}
  if(P.dodge&&rnd()*100<P.dodge){floatTxt(P,'dodge','#a0ffe8');return}
  const ml=m?m.mlvl:G.depth+1;let dr=clamp(P.S.armorT/(P.S.armorT+40+ml*14),0,.75);if(ml>P.lvl)dr*=Math.max(.5,1-(ml-P.lvl)*.05);
  d*=(1-dr)*(1-P.S.dr/100);if(m&&m.st.weaken>0)d*=.7;
  const CL=CLS();if(CL.onHurt)try{const r=CL.onHurt(d,m);if(typeof r==='number')d=r}catch(e){console.error(e)}
  if(d<=0){floatTxt(P,'absorbed','#bfe8ff');return}
  P.hp-=d;hurtFlash=Math.min(.4,hurtFlash+.12+d/P.S.maxLife);if(P.S.res==='rage')gainRes(3);
  floatTxt(P,Math.round(d),'#ff5040');SFX('hurt',.15);burst(P.x,P.y,3,'#8a1010',1.4,30);
  if(m){if(m.vamp)m.hp=Math.min(m.max,m.hp+d);if(P.S.deflect&&rnd()<.3)knock(m,P,.8);if(m.manaBurn){P.mp=Math.max(0,P.mp-P.S.maxMana*.08);burst(P.x,P.y,6,'rgba(120,140,255,.9)',1.5,30,1,true)}
    const el=m.t.el||(m.boss&&m.boss.el);if(el==='cold')P.slow=Math.max(P.slow,1.2);if(el==='poison')P.psn={dps:d*.25,t:3};if(el==='fire')P.psn={dps:d*.15,t:2,fire:1}}
  if(P.hp<=0){if(P.S.noDie)P.hp=1;else die()}}
function hurtPet(w,d){if(w.inv)return;w.hp-=d;w.flash=.09;if(w.hp<=0)killPet(w)}
function killPet(w){P.pets=P.pets.filter(x=>x!==w);burst(w.x,w.y,14,'#9fdcff',2,60,1,true);if(w.onDie)try{w.onDie(w)}catch(e){}if(w.kind==='wolf'&&P.S.leg.packBoom){explodeAt(w.x,w.y,1.8,[w.dmin*2,w.dmax*2],'p','spirit')}}
function die(){if(P.dead)return;P.dead=true;P.hp=0;SFX('die');hubEvent('death',{depth:G.depth,town:!!G.town});P.stats.deaths=(P.stats.deaths||0)+1;for(const k in KD)KD[k]=false;JOY.on=false;
  if(P.hc){P.fallen=1;$('deadSub').textContent='Hardcore: your legend ends here. Your brag card is preserved.';$('bRevive').textContent='Back to heroes'}
  else{const lost=Math.floor(P.gold*.1);P.gold-=lost;$('deadSub').textContent=lost?`You dropped ${lost} gold in the dark.`:'The deep claims another.';$('bRevive').textContent='Return to camp'}
  $('ovDead').classList.add('on');musicMode('none');save()}
function revive(){$('ovDead').classList.remove('on');if(P.fallen){save();started=false;paused=true;showSelect();return}P.form='human';calc();P.hp=P.S.maxLife;P.mp=P.S.res==='mana'?P.S.maxMana:P.S.res==='energy'?100:0;P.pets=P.pets.filter(p=>p.keep&&p.kind!=='wolf');P.buffs={};P.psn=null;calc();enterFloor(townFor(actOf(P.lastDepth||1)),null)}
function knock(m,from,f){if(m.kind==='B')f*=.2;if(m.t.ai==='rooted')return;const dx=m.x-from.x,dy=m.y-from.y,d=Math.hypot(dx,dy)||1;if(m.t&&m.t.ai==='wraith'){m.x+=dx/d*f;m.y+=dy/d*f;return}tryMove(m,dx/d*f,dy/d*f)}
function explodeAt(x,y,r,dmg,own,style){SFX('explode',.08);shake=Math.max(shake,.15);flash(x,y,r+1.5,style==='spirit'?'120,200,255':style==='poison'?'120,255,90':'255,150,60',.35);ring(x,y,r,style==='spirit'?'150,220,255':style==='poison'?'150,255,110':'255,170,90',.4);
  burst(x,y,24,style==='spirit'?'rgba(150,220,255,.9)':style==='poison'?'rgba(140,255,90,.9)':'rgba(255,140,40,.9)',3.5,70,1.2,true);
  if(own!=='m'){for(const m of G.mons)if(!m.dead&&dist(m,{x,y})<r+m.r&&(m.kind!=='B'||BOSS))dmgMon(m,rf(dmg[0],dmg[1]),style==='poison'?'poison':'fire')}
  if(own!=='p'){if(Math.hypot(P.x-x,P.y-y)<r+P.r)hurtPlayer(rf(dmg[0],dmg[1]),null);for(const p of P.pets)if(p.ai!=='flyer'&&p.ai!=='turret'&&dist(p,{x,y})<r)hurtPet(p,rf(dmg[0],dmg[1]))}
  breakBarrels(x,y,r)}
const reachOf=m=>P.S.ranged?(P.S.ranged==='bullet'&&P.ammo<=0?1.2:6.5):P.r+m.r+(P.form==='bear'?.62:.52);
function hitChance(m){const def=m.mlvl*10;return clamp(.5+(P.S.arT-def)/(P.S.arT+def),.3,.95)}
function ambushMul(){if(P.stealth>0){P.stealth=0;P.ambushFx=.3;return 2*(1+(P.S.ambush||0)/100)}return 1}
function weaponHit(m,mult){const S=P.S;let d=rf(S.dmn,S.dmx)*mult*ambushMul(),crit=rnd()*100<S.critC;if(crit){d*=2;hitStop=Math.max(hitStop,.04)}
  if(m.berserk&&m.hp<m.max*.5){}
  dmgMon(m,d,'phys',crit);if(S.fire||S.formFire){const f=S.fire+d*(S.formFire||0);if(f>0&&!m.dead)dmgMon(m,f,'fire')}
  if(S.cold&&!m.dead){dmgMon(m,S.cold,'cold');applySt(m,'chill',0,1.5)}
  if(S.formChill)applySt(m,'chill',0,2);if(S.formIgnite)applySt(m,'burn',d*.2,3);if(S.leg.sunder)applySt(m,'sunder',0,5);
  if(S.ll)P.hp=Math.min(S.maxLife,P.hp+d*S.ll/100);if(S.ml&&S.res==='mana')P.mp=Math.min(S.maxMana,P.mp+d*S.ml/100);if(S.res==='rage')gainRes(6);P.combatT=3;return d}
function skCost(id){const k=SK[id];return k&&(k.cost||k.mana)?(k.cost||k.mana)(sl(id)):0}
function payCost(id){const c=skCost(id);if(P.mp<c){msg(`Not enough ${RESN[P.S.res]}.`);return false}P.mp-=c;return true}
function meleeHit(m,skill){const S=P.S;let mult=1;
  if(skill==='maul'||skill==='rend'){const l=sl(skill),c=SK[skill].mana(l);if(P.mp<c){msg('Not enough mana.');P.tgt=null;return}P.mp-=c;mult=skill==='maul'?1.6+.22*l:1.1+.12*l}
  else if(skill!=='attack'&&MELEE[skill]){if(!payCost(skill)){P.tgt=null;return}P.atkCd=S.atkT;P.swing=.2;P.root=.12;faceTo(P,m);SFX('swing',.05);if(rnd()>hitChance(m)&&!(P.stealth>0)){floatTxt(m,'miss','#aaa');return}
    try{MELEE[skill](m,sl(skill))}catch(e){console.error(e)}breakBarrels(m.x,m.y,.6);return}
  if(S.ranged&&skill==='attack'){rangedShot(m);return}
  P.atkCd=S.atkT;P.swing=.2;P.root=.12;faceTo(P,m);SFX('swing',.05);
  if(rnd()>hitChance(m)&&!(P.stealth>0)){floatTxt(m,'miss','#aaa');return}
  if(skill==='rend'){const l=sl('rend');const tg=G.mons.filter(o=>!o.dead&&dist(o,P)<reachOf(o)+.5&&((o.x-P.x)*P.dir.x+(o.y-P.y)*P.dir.y)/(dist(o,P)||1)>.35).sort((a,b)=>dist(a,P)-dist(b,P)).slice(0,3);if(!tg.includes(m))tg.unshift(m);
    for(const o of tg.slice(0,3)){const d=weaponHit(o,mult);applySt(o,'bleed',d*(.25+.06*l),4)}burst(m.x,m.y,10,'#ff4040',2.4,30,1,true,.3);SFX('heavy',.05);return}
  const d=weaponHit(m,mult);
  if(skill==='maul'){burst(m.x,m.y,10,'#fff2d0',3,40,1,true,.3);m.stun=Math.max(m.stun,.4);knock(m,P,.7);shake=Math.max(shake,.12);hitStop=Math.max(hitStop,.06);SFX('heavy',.05);
    for(const o of G.mons)if(o!==m&&!o.dead&&dist(o,m)<1.1)dmgMon(o,d*.4,'phys');
    if(S.leg.fangFire)explodeAt(m.x,m.y,1.6,[d*.5,d*.7],'p')}else knock(m,P,.12);
  breakBarrels(m.x,m.y,.6)}
function rangedShot(m){const S=P.S;if(S.ranged==='bullet'){if(P.reload>0)return;if(P.ammo<=0){reloadStart();return}P.ammo--;if(P.ammo<=0)reloadStart()}
  P.atkCd=S.atkT*(S.ranged==='bullet'?.8:1);P.swing=.2;P.root=.1;faceTo(P,m);const a=Math.atan2(m.y-P.y,m.x-P.x),sp=S.ranged==='bullet'?16:S.ranged==='arrow'?11:9;
  const amb=ambushMul(),bw=baseByName(P.equip.weapon.base)||{},rifle=bw.v==='rifle',mul=(S.ranged==='bullet'?(rifle?2.2:1.35):1)*amb;
  G.proj.push({x:P.x+Math.cos(a)*.4,y:P.y+Math.sin(a)*.4,vx:Math.cos(a)*sp,vy:Math.sin(a)*sp,life:.9,own:'p',type:'p'+S.ranged,dmg:[S.dmn*mul,S.dmx*mul],r:.2,wpn:1,pierce:rifle?new Set():null});
  SFX(S.ranged==='bullet'?'gun':S.ranged==='arrow'?'arrow':'fire',.05);if(S.ranged==='bullet'){flash(P.x,P.y,1.6,'255,220,150',.1);shake=Math.max(shake,rifle?.12:.05);burst(P.x+Math.cos(a)*.6,P.y+Math.sin(a)*.6,6,'rgba(220,220,220,.6)',1,30,1.2,false,.5)}}
function reloadStart(){if(P.reload>0||!P.ammoMax)return;const bw=baseByName(P.equip.weapon.base)||{};P.reload=(bw.v==='rifle'?1.8:1.2)/(1+(P.S.reloadP||0)/100);SFX('click')}
function reloadNow(){P.ammo=P.ammoMax;P.reload=0;SFX('click');floatTxt(P,'reloaded','#ffe9a0')}
function whiff(){if(P.atkCd>0)return;P.atkCd=P.S.atkT*.7;P.swing=.2;P.root=.08;SFX('swing',.05);breakBarrels(P.x+P.dir.x*.8,P.y+P.dir.y*.8,.8)}
function setForm(f){if(P.form===f)return;const pct=P.hp/P.S.maxLife;P.form=f;calc();P.hp=Math.max(1,pct*P.S.maxLife);renderSk();hud()}
function shift(form){if(P.form===form)return true;if(form==='bear'){if(!sl('bear')){msg('You have not learned Werebear Shape.');return false}const c=P.spec==='ursine'?0:8;if(P.mp<c){msg('Not enough mana to shift.');return false}P.mp-=c}
  const pct=P.hp/P.S.maxLife;P.form=form;calc();P.hp=Math.max(1,pct*P.S.maxLife);SFX(form==='bear'?'roar':'swing');
  const F=FORMS.find(f=>f.id===P.bearForm)||FORMS[0],col={grizzly:'#a07a4a',cave:'#8a7a6a',moon:'#9ab0ff',ember:'#ff8a3a',spirit:'#9ffff0'}[F.id];
  burst(P.x,P.y,26,form==='bear'?col:'#9fff8a',2.4,80,1,form!=='bear'||F.id!=='grizzly');flash(P.x,P.y,3,form==='bear'?'255,190,110':'150,255,130',.4);if(form==='bear')shake=Math.max(shake,.12);renderSk();hud();return true}
function nearestMon(r){let b=null,bd=r;for(const m of G.mons)if(!m.dead&&!m.dormant){const d=dist(m,P);if(d<bd){bd=d;b=m}}return b}
function visAt(x,y){const tx=x|0,ty=y|0;if(tx<0||ty<0||tx>=G.w||ty>=G.h)return 0;const i=ty*G.w+tx;if(!G.ex[i])return 0;return bright(i,tx,ty,1)}
function autoTarget(range){let best=null,bs=1e9;for(const m of G.mons){if(m.dead||(m.kind==='B'&&!BOSS))continue;const dx=m.x-P.x,dy=m.y-P.y,d=Math.hypot(dx,dy);if(d>range)continue;if(visAt(m.x,m.y)<.2)continue;const dot=(dx*P.dir.x+dy*P.dir.y)/(d||1),s=d-dot*1.3;if(s<bs&&(m.t.ai==='wraith'||clearLine(P,m,.1))){bs=s;best=m}}return best}

/* ---------- movement helpers ---------- */
function startDash(dx,dy,speed,dur,o={}){P.dashT=dur;P.dvx=dx*speed;P.dvy=dy*speed;P.tgt=null;P.path=[];P.use=P.pick=null;P.dashHit=new Set();P.dashOpt=o;P.dir={x:dx,y:dy};setFace(P,dx,dy)}
function blinkTo(x,y){let best=null;for(let r=0;r<3&&!best;r+=.25)for(let a=0;a<6.283&&!best;a+=.5){const px=x+Math.cos(a)*r,py=y+Math.sin(a)*r;if(free(px,py,P.r*.8))best={x:px,y:py}}if(!best)return false;
  burst(P.x,P.y,16,'rgba(190,140,255,.9)',2,50,1,true);P.x=best.x;P.y=best.y;P.path=[];P.tgt=null;burst(P.x,P.y,16,'rgba(190,140,255,.9)',2,50,1,true);flash(P.x,P.y,2,'190,140,255',.3);camSnap=false;return true}
function stealth(sec){P.stealth=Math.max(P.stealth||0,sec);for(const m of G.mons)if(!m.dead&&m.kind!=='B'&&dist(m,P)>1.2){m.aggro=false;m.path=[]}burst(P.x,P.y,14,'rgba(40,30,60,.9)',1.5,30);SFX('dash',.1)}
function takeCorpse(x,y,r){let best=null,bd=r;for(const c of G.corpses){const d=Math.hypot(c.x-x,c.y-y);if(d<bd){bd=d;best=c}}if(best){G.corpses.splice(G.corpses.indexOf(best),1);burst(best.x,best.y,10,'#7a0c0c',1.5,40)}return best}

/* ---------- druid skills ---------- */
const CAST={};
Object.assign(CAST,{
 emberBolt(l,aim){const n=P.S.leg.cinder?2:1,dm=spellD(3,6,3,4,l).map(v=>v*(1+P.S.emberPct/100));fireFan(aim,n,dm,.12);return .45},
 emberWave(l,aim){const n=(3+Math.floor(l/4))*(P.S.leg.cinder?2:1),dm=spellD(4,8,3.5,5.5,l).map(v=>v*(1+P.S.emberPct/100));fireFan(aim,n,dm,P.S.leg.cinder?.08:.13);return .5},
 boulder(l,aim){const a=Math.atan2(aim.y-P.y,aim.x-P.x);G.proj.push({x:P.x+Math.cos(a)*.5,y:P.y+Math.sin(a)*.5,vx:Math.cos(a)*6.5,vy:Math.sin(a)*6.5,life:1.6,own:'p',type:'boulder',dmg:spellD(10,16,8,11,l),r:.45,pierce:new Set(),rot:0});SFX('quake',.1);shake=Math.max(shake,.08);return .55},
 cyclone(l,aim){const n=P.S.leg.storm?2:1;for(let i=0;i<n;i++)G.spells.push({k:'cyclone',x:P.x+P.dir.x*.8+(i?.5:0),y:P.y+P.dir.y*.8,t:4+.2*l,tick:0,dmg:spellD(3,6,2.5,3.5,l),vx:0,vy:0});SFX('wind',.2);return .5},
 gale(l){P.buffs.gale={t:30+2*l,l};calc();SFX('wind');ring(P.x,P.y,1.5,'200,240,255',.5);burst(P.x,P.y,20,'rgba(200,240,255,.8)',3,40,1,true);return .4},
 fissure(l,aim){const a=Math.atan2(aim.y-P.y,aim.x-P.x);G.spells.push({k:'fissure',x:P.x,y:P.y,dx:Math.cos(a),dy:Math.sin(a),i:0,t:0,dmg:spellD(14,22,9,13,l)});return .55},
 cataclysm(l,aim){G.spells.push({k:'cata',x:aim.x,y:aim.y,t:3,n:8+Math.floor(l/3),next:0,dmg:spellD(30,46,16,22,l)});SFX('meteor');shake=Math.max(shake,.15);return .6},
 maul(l,aim,tm,src){return meleeSkill('maul',tm,src)},rend(l,aim,tm,src){return meleeSkill('rend',tm,src)},
 charge(l,aim,tm){const t=tm||{x:P.x+P.dir.x*5,y:P.y+P.dir.y*5};P.charge={tx:t.x,ty:t.y,t:.55,l,tgt:tm};P.tgt=null;P.path=[];faceTo(P,t);SFX('dash');SFX('roar',.3);return .2},
 roar(l){const rad=3+.12*l,mult=1+.3*l;for(const m of G.mons)if(!m.dead&&dist(m,P)<rad+m.r&&(m.kind!=='B'||BOSS)){m.stun=Math.max(m.stun,(1+.1*l)*(m.kind==='B'?.3:1));knock(m,P,.6);weaponHit(m,mult)}
   breakBarrels(P.x,P.y,rad);ring(P.x,P.y,rad,'255,210,130',.5);ring(P.x,P.y,rad*.6,'255,240,200',.35);flash(P.x,P.y,rad+1,'255,190,110',.35);burst(P.x,P.y,36,'#8a6a3a',4.5,50);shake=.4;hitStop=.07;SFX('quake',.2);P.root=.3;return .45},
 frenzy(l){P.buffs.frenzy={t:8+.3*l,l};calc();SFX('roar');burst(P.x,P.y,24,'rgba(255,60,40,.9)',2.5,60,1,true);flash(P.x,P.y,3,'255,80,60',.4);return .3},
 bear(){shift(P.form==='bear'?'human':'bear');return .3},
 spiritWolf(l,aim,tm,src){if(G.town){msg('Your spirits rest while in camp.');return 0}const wolves=P.pets.filter(p=>p.kind==='wolf');if(wolves.length>=maxWolves())P.pets.splice(P.pets.indexOf(wolves[0]),1);
   let pos=src==='mouse'&&walk(aim.x,aim.y)&&dist(aim,P)<6&&clearLine(P,aim)?aim:{x:P.x+P.dir.x*.8,y:P.y+P.dir.y*.8};if(!free(pos.x,pos.y,.2))pos={x:P.x,y:P.y};
   const w=wolfStats(l),p=mkPet('wolf',pos.x,pos.y,w.hp,w.d,4.4,.28);p.ai='melee';p.spr='wolf';p.keep=1;p.col='120,190,255';P.pets.push(p);burst(pos.x,pos.y,20,'#9fdcff',1.6,60,1,true);flash(pos.x,pos.y,2.5,'120,190,255',.5);SFX('howl',.3);return .5},
 ravens(l){if(G.town)return 0;const n=(3+Math.floor(l/4))*(P.S.leg.ravenHeal?2:1),d=[Math.round((2+2*l)*petMul()),Math.round((4+3*l)*petMul())];
   for(let i=0;i<n;i++){const r=mkPet('raven',P.x+rf(-.5,.5),P.y+rf(-.5,.5),1,d,7,.15);r.ai='flyer';r.spr='raven';r.dur=12;r.cdm=.7;r.blind=1;r.inv=1;P.pets.push(r)}SFX('raven');burst(P.x,P.y,14,'#2a2a3a',2,80);return .4},
 totem(l,aim,tm,src){if(G.town)return 0;const tot=P.pets.filter(p=>p.kind==='totem'),mx=l>=10?2:1;if(tot.length>=mx)P.pets.splice(P.pets.indexOf(tot[0]),1);
   let pos=src==='mouse'&&walk(aim.x,aim.y)&&dist(aim,P)<7?aim:{x:P.x+P.dir.x*1.2,y:P.y+P.dir.y*1.2};if(!free(pos.x,pos.y,.2))pos={x:P.x,y:P.y};
   const t=mkPet('totem',pos.x,pos.y,1,spellD(4,7,3,4,l),0,.3);t.ai='turret';t.spr='totem';t.proj='thorn';t.range=7;t.dur=15+l;t.cdm=.6;t.inv=1;t.col='130,255,140';P.pets.push(t);burst(pos.x,pos.y,16,'#6ad08a',2,40,1,true);SFX('break');return .4},
 grove(l){G.haz.push({x:P.x,y:P.y,r:2.6,t:6,max:6,dps:(2+.6*l)/100,own:'p',kind:'heal'});SFX('heal');ring(P.x,P.y,2.6,'120,255,150',.6);return .4},
 direBear(l){if(G.town){msg('Your spirits rest while in camp.');return 0}P.pets=P.pets.filter(p=>p.kind!=='dire');const b=direStats(l),pos={x:P.x+P.dir.x,y:P.y+P.dir.y};if(!free(pos.x,pos.y,.4)){pos.x=P.x;pos.y=P.y}
   const p=mkPet('dire',pos.x,pos.y,b.hp,b.d,3.8,.48);p.ai='melee';p.spr='dire';p.keep=1;p.taunt=1;p.cdm=1.1;p.big=1;p.col='120,255,170';P.pets.push(p);SFX('roar');burst(pos.x,pos.y,30,'#7fdca0',2.5,80,1,true);flash(pos.x,pos.y,3,'130,230,160',.5);return .6},
 howl(l){P.buffs.howl={t:10,l};for(const p of P.pets)if(p.max)p.hp=Math.min(p.max,p.hp+p.max*.3);SFX('howl');ring(P.x,P.y,4,'150,255,190',.6);burst(P.x,P.y,20,'rgba(150,255,190,.9)',3,60,1,true);return .4},
});
function fireFan(aim,n,dmg,spread){P.path=[];P.tgt=null;faceTo(P,aim);P.root=.18;const a0=Math.atan2(aim.y-P.y,aim.x-P.x);
  for(let i=0;i<n;i++){const a=a0+(i-(n-1)/2)*spread;G.proj.push({x:P.x+Math.cos(a)*.35,y:P.y+Math.sin(a)*.35,vx:Math.cos(a)*8.5,vy:Math.sin(a)*8.5,life:.95,own:'p',type:'fire',dmg,r:.22,cinder:P.S.leg.cinder})}
  flash(P.x,P.y,2.5,'255,160,60',.2);SFX('fire',.1);P.swing=.2}
function meleeSkill(id,tm,src){const m=src==='mouse'?(hoverM||nearestMon(1.8)):tm;if(m){P.tgt=m;P.tskill=id;P.tHold=src==='mouse'?'mR':BARKEYS[P.bar.indexOf(id)]||'KeyE';P.use=P.pick=null;P.trp=0}else if(src==='mouse'){const a=mouseWorld();P.path=findPath(P.x,P.y,a.x,a.y)}else whiff();return .1}
function castSkill(id,src){if(!id||P.dead)return;const k=SK[id];if(!k)return;if(P.castCd>0)return;const l=sl(id);
  if(!l){msg(P.skills[id]?`${k.n} unlocks at level ${unlockLvl(id)}.`:`You have not learned ${k.n} yet. Press K.`);mouse.r=false;return}
  if(k.passive){msg(`${k.n} is passive: it is always active.`);return}
  if((P.cds[id]||0)>0)return;
  if(P.cls==='druid'){if(k.form==='bear'&&P.form!=='bear'){if(!shift('bear')){mouse.r=false;return}P.castCd=.2;return}if(k.form==='human'&&P.form==='bear'){shift('human');P.castCd=.2;return}}
  else if(k.form&&k.form!=='any'&&P.form!==k.form){setForm(k.form);P.castCd=.2;return}
  let aim,tm;if(src==='mouse'){aim=mouseWorld();tm=hoverM}else{tm=autoTarget(MELEE[id]||id==='maul'||id==='rend'?3.8:id==='charge'?7:10);aim=tm?{x:tm.x,y:tm.y}:{x:P.x+P.dir.x*5,y:P.y+P.dir.y*5}}
  const deferred=MELEE[id]||id==='maul'||id==='rend'||id==='bear',cost=skCost(id);if(!deferred&&P.mp<cost){msg(`Not enough ${RESN[P.S.res]}.`);P.castCd=.3;return}
  let cd=0;try{cd=CAST[id](l,aim,tm,src)}catch(e){console.error(e);cd=0}if(!cd)return;
  if(!deferred)P.mp-=cost;P.castCd=cd/(1+P.S.ias/300);if(k.cd)P.cds[id]=k.cd(l);P.combatT=3;if(P.stealth>0&&!k.keepStealth&&!MELEE[id])P.stealth=0;
  if(!k.repeat&&!REPEAT.has(id))mouse.r=false}

/* ---------- pets ---------- */
function mkPet(kind,x,y,hp,d,sp,r){return{kind,x,y,r,hp,max:hp,dmin:d[0],dmax:d[1],sp,cd:0,face:1,anim:rnd()*9,path:[],repath:0,flash:0,ally:true,tgt:null,mv:0,swing:0,stuck:0,ang:rnd()*6.28,ai:'melee',cdm:.85,range:6}}
function petTarget(w,range){let best=null,bd=range;for(const m of G.mons)if(!m.dead&&!m.dormant&&(m.kind!=='B'||BOSS)){const d=dist(m,w);if(d<bd&&dist(m,P)<10){bd=d;best=m}}return best}
function petShoot(w,t,dm){const a=Math.atan2(t.y-w.y,t.x-w.x),sp=w.psp||10;G.proj.push({x:w.x,y:w.y,vx:Math.cos(a)*sp,vy:Math.sin(a)*sp,life:1,own:'p',type:w.proj||'thorn',dmg:[w.dmin*dm,w.dmax*dm],r:.18,dk:w.dk||'pet',col:w.col})}
function updPet(w,dt){w.anim+=dt;w.cd-=dt;w.swing-=dt;if(w.flash>0)w.flash-=dt;if(w.mv>0)w.mv-=dt;const hb=P.buffs.howl,dm=(hb?1+(40+4*hb.l)/100:1)*(P.petDmg||1),spm=hb?1.3:1;
  if(w.dur!=null){w.dur-=dt;if(w.dur<=0){P.pets=P.pets.filter(x=>x!==w);burst(w.x,w.y,6,w.kind==='raven'?'#3a3a4a':'#9fdcff',1.5,40);if(w.onDie)try{w.onDie(w)}catch(e){}return}}
  if(w.upd)try{if(w.upd(w,dt)===false)return}catch(e){}
  if(w.ai==='turret'){if(w.cd<=0){const best=petTarget(w,w.range||7);if(best&&clearLine(w,best,.05)){w.cd=w.cdm;w.swing=.15;faceTo(w,best);petShoot(w,best,dm)}}return}
  if(w.ai==='flyer'){let t=w.tgt;if(!t||t.dead||dist(t,P)>9||(t.kind==='B'&&!BOSS))t=w.tgt=petTarget(P,w.range||6);
    w.ang+=dt*(w.orbit||3+rnd());const cx=t?t.x:P.x,cy=t?t.y:P.y,rad=t?(w.proj?2:.7):1.4,tx=cx+Math.cos(w.ang)*rad,ty=cy+Math.sin(w.ang)*rad;w.x+=(tx-w.x)*Math.min(1,dt*6);w.y+=(ty-w.y)*Math.min(1,dt*6);w.face=Math.cos(w.ang)>0?1:-1;
    if(t&&w.cd<=0){if(w.proj&&dist(w,t)<(w.range||6)){w.cd=w.cdm;petShoot(w,t,dm)}else if(!w.proj&&dist(w,t)<1.1){w.cd=w.cdm;dmgMon(t,rf(w.dmin,w.dmax)*dm,'pet');if(w.blind)applySt(t,'blind',0,2);if(w.kind==='raven'){SFX('raven',.25);if(P.S.leg.ravenHeal)P.hp=Math.min(P.S.maxLife,P.hp+P.S.maxLife*.01)}}}
    if(!t&&dist(w,P)>6){w.x=P.x;w.y=P.y}return}
  if(dist(w,P)>13){w.x=P.x;w.y=P.y;w.tgt=null;w.path=[]}
  if(w.tgt&&(w.tgt.dead||dist(w.tgt,P)>10||(w.tgt.kind==='B'&&!BOSS)))w.tgt=null;
  if(P.tgt&&!P.tgt.dead&&dist(P.tgt,w)<8)w.tgt=P.tgt;
  if(!w.tgt){let bd=7;for(const m of G.mons)if(!m.dead&&m.aggro&&(m.kind!=='B'||BOSS)){const d=dist(m,w);if(d<bd&&dist(m,P)<9){bd=d;w.tgt=m}}}
  const g=w.tgt,reach=w.ai==='ranged'?(w.range||5):w.r+(g?g.r:0)+.4;
  if(g){const d=dist(w,g);if(d<reach&&(w.ai!=='ranged'||clearLine(w,g,.05))){faceTo(w,g);w.path=[];if(w.cd<=0){w.cd=w.cdm;w.swing=.18;if(w.ai==='ranged')petShoot(w,g,dm);else{dmgMon(g,rf(w.dmin,w.dmax)*dm,'pet');if(w.big){knock(g,w,.3);breakBarrels(g.x,g.y,.6)}if(w.onHit)try{w.onHit(w,g)}catch(e){}}}}else chase(w,g,dt,w.sp*spm)}
  else if(dist(w,P)>2.2)chase(w,P,dt,w.sp*spm*(dist(w,P)>5?1.2:.8))}

/* ---------- monsters ---------- */
function monTarget(m){let tg=P,td=P.dead?1e9:dist(m,P);if(P.stealth>0&&td>1.2){tg=null;td=1e9}
  for(const w of P.pets){if(w.ai==='flyer'||w.ai==='turret'||w.inv)continue;const d=dist(m,w);if(w.taunt&&d<3){tg=w;td=d;break}if(d<td-.6){tg=w;td=d}}return[tg,td]}
function monHit(m,tg,mult=1){if(m.st.blind>0&&rnd()<.5){floatTxt(tg,'miss','#aaa');return}if(rnd()>.85)return;let d=rf(m.dmin,m.dmax)*mult;if(m.berserk&&m.hp<m.max*.5)d*=1.4;
  if(tg===P){hurtPlayer(d,m);if(m.fireEnc)explodeAt(P.x,P.y,.8,[d*.3,d*.4],'m')}else hurtPet(tg,d);if(m.vamp||m.t.ai==='wraith')m.hp=Math.min(m.max,m.hp+d*.5)}
function monShoot(m,tg,type,spd,spread){const dx=tg.x-m.x,dy=tg.y-m.y,a0=Math.atan2(dy,dx),n=m.multishot?3:1;for(let i=0;i<n;i++){const a=a0+(i-(n-1)/2)*.22;G.proj.push({x:m.x,y:m.y,vx:Math.cos(a)*spd,vy:Math.sin(a)*spd,life:1.6,own:'m',type,dmg:[m.dmin,m.dmax],r:.2,src:m})}}
function radial(m,n,type,spd,off=0){for(let i=0;i<n;i++){const a=i/n*6.283+off;G.proj.push({x:m.x,y:m.y,vx:Math.cos(a)*spd,vy:Math.sin(a)*spd,life:2,own:'m',type,dmg:[m.dmin*.7,m.dmax*.7],r:.22,src:m})}}
function tele(o){G.tele.push(Object.assign({t:1,max:1,own:'m'},o,{max:o.t||1}))}
function summon(type,x,y,n,spread=1.5){for(let i=0;i<n;i++){for(let k=0;k<8;k++){const px=x+rf(-spread,spread),py=y+rf(-spread,spread);if(free(px,py,.2)){const s=mkMon(type,px,py,G.depth,'n');s.aggro=true;s.summoned=1;G.mons.push(s);burst(px,py,10,'rgba(200,60,255,.8)',1.5,50,1,true);break}}}}
function updMon(m,dt){m.anim+=dt;if(m.flash>0)m.flash-=dt;if(m.mv>0)m.mv-=dt;m.swing-=dt;if(m.shieldT>0)m.shieldT-=dt;if(m.shieldCd>0)m.shieldCd-=dt;if(m.dead){m.dt+=dt;return}
  const st=m.st;for(const k in st)if(typeof st[k]==='number'&&st[k]>0)st[k]-=dt;
  for(const k of['burn','bleed','poison']){const o=st[k];if(o){o.t-=dt;o.acc=(o.acc||0)+dt;if(o.acc>=.5){o.acc=0;m.hp-=o.d*.5;m.flash=.05;if(rnd()<.5)burst(m.x,m.y,2,k==='burn'?'rgba(255,140,40,.9)':k==='poison'?'rgba(140,255,90,.9)':'#a01010',.8,30,1,k!=='bleed');if(m.hp<=0){kill(m);return}}if(o.t<=0)delete st[k]}}
  if(m.t.regen&&m.hp<m.max)m.hp=Math.min(m.max,m.hp+m.max*.015*dt);
  if(m.kind==='B'){if(st.freeze>0)return;updBoss(m,dt);return}
  if(m.dormant){if(dist(m,P)<3.5&&visAt(m.x,m.y)>.2&&!(P.stealth>0))wakeGargoyle(m);return}
  if(m.stun>0){m.stun-=dt;return}if(st.freeze>0)return;
  if(m.fuse!=null){m.fuse-=dt;m.flash=Math.sin(m.fuse*40)>0?.05:0;if(m.fuse<=0){m.fuse=null;kill(m)}return}
  const slow=st.chill>0?.6:1,bz=m.berserk&&m.hp<m.max*.5?1.4:1;m.cd-=dt*slow*bz;m.spc-=dt;
  let[tg,td]=monTarget(m);
  if(st.fear>0){const dx=m.x-P.x,dy=m.y-P.y,d=Math.hypot(dx,dy)||1;tryMove(m,dx/d*m.sp*.8*dt,dy/d*m.sp*.8*dt);faceTo(m,{x:m.x+dx,y:m.y+dy});m.mv=.1;return}
  if(!tg){m.aggro=false;return}
  if(m.coldAura&&dist(m,P)<3)P.slow=Math.max(P.slow,.4);
  if(!m.aggro){if(td<7.5&&(m.t.ai==='wraith'||clearLine(m,tg,.1)))aggroPack(m);else{if(m.t.ai==='rooted')return;m.wt-=dt;if(m.wt<=0){m.wt=rf(2,5);m.wg={x:m.home.x+rf(-2,2),y:m.home.y+rf(-2,2)}}if(m.wg&&dist(m,m.wg)>.3&&walk(m.wg.x,m.wg.y)){const dx=m.wg.x-m.x,dy=m.wg.y-m.y,d=Math.hypot(dx,dy);tryMove(m,dx/d*m.sp*.35*dt,dy/d*m.sp*.35*dt);faceTo(m,m.wg);m.mv=.1}return}}
  if(td>20){m.aggro=false;return}
  const ai=m.t.ai,sp=m.sp*slow*bz;
  if(m.tele&&m.spc<=0&&td>4){m.spc=4;for(let k=0;k<10;k++){const px=tg.x+rf(-1.5,1.5),py=tg.y+rf(-1.5,1.5);if(free(px,py,m.r*.8)){burst(m.x,m.y,12,'rgba(170,100,255,.9)',2,50,1,true);m.x=px;m.y=py;burst(px,py,12,'rgba(170,100,255,.9)',2,50,1,true);break}}}
  if(ai==='cultist'&&m.spc<=0){m.spc=5;const c=G.corpses.find(c=>Math.hypot(c.x-m.x,c.y-m.y)<6);if(c){G.corpses.splice(G.corpses.indexOf(c),1);summon(c.type,c.x,c.y,1,.1);m.swing=.4;flash(c.x,c.y,2,'200,60,255',.5);SFX('portal',.3)}}
  if(ai==='lava'&&m.mv>0){m.trail=(m.trail||0)-dt;if(m.trail<=0){m.trail=.5;G.haz.push({x:m.x,y:m.y,r:.6,t:3,max:3,dps:m.dmax*.6,own:'m',kind:'fire'})}}
  if((ai==='golem'||m.type==='frostTroll'||m.type==='yeti')&&m.spc<=0&&td<2.5){m.spc=5;tele({kind:'circle',x:m.x,y:m.y,r:1.9,t:.9,dmg:[m.dmin*1.3,m.dmax*1.3],fx:m.type==='golem'?'slam':'frost'});m.stun=.9}
  if(ai==='pitlord'&&m.spc<=0&&td<4){m.spc=6;tele({kind:'circle',x:m.x,y:m.y,r:2.3,t:1,dmg:[m.dmin,m.dmax],fx:'fire'});m.stun=1}
  if(ai==='hound'&&m.spc<=0&&td>1.6&&td<3.2&&clearLine(m,tg,.2)){m.spc=3;const dx=tg.x-m.x,dy=tg.y-m.y,d=Math.hypot(dx,dy);tryMove(m,dx/d*1.4,dy/d*1.4);burst(m.x,m.y,6,'rgba(255,100,40,.8)',1.5,20,1,true)}
  if(ai==='bomber'){if(td<1.1){m.fuse=.6;SFX('fuse');return}chase(m,tg,dt,sp);return}
  const ranged=m.t.ranged,reach=ranged?6.5:m.r+tg.r+.4;
  if(td<=reach&&(!ranged||clearLine(m,tg,.1))){faceTo(m,tg);m.path=[];
    if(ranged&&td<3.5&&ai!=='rooted'){const dx=m.x-tg.x,dy=m.y-tg.y,d=Math.hypot(dx,dy)||1;tryMove(m,dx/d*sp*.75*dt,dy/d*sp*.75*dt);m.mv=.1}
    if(m.cd<=0){m.cd=m.t.cd*m.atkMul*rf(.85,1.05);m.swing=.22;
      if(ranged){monShoot(m,tg,ranged,ranged==='arrow'?9:ranged==='cold'?6:ranged==='thornm'?8:5.5);SFX(ranged==='arrow'||ranged==='thornm'?'arrow':'fire',.15)}
      else{monHit(m,tg);if(ai==='pitlord')for(const w of P.pets)if(w!==tg&&w.ai!=='flyer'&&w.ai!=='turret'&&dist(w,m)<m.r+1.2)hurtPet(w,rf(m.dmin,m.dmax)*.6)}}}
  else if(ai==='rooted')return;
  else if(ai==='wraith'){const dx=tg.x-m.x,dy=tg.y-m.y,d=Math.hypot(dx,dy)||1;m.x=clamp(m.x+dx/d*sp*dt,1,G.w-2);m.y=clamp(m.y+dy/d*sp*dt,1,G.h-2);faceTo(m,tg);m.mv=.1}
  else if(!ranged&&td<4&&td>1.4&&m.slot!=null){const a=m.slot,gx=tg.x+Math.cos(a)*1,gy=tg.y+Math.sin(a)*1;chase(m,{x:gx,y:gy,r:.1},dt,sp)}
  else chase(m,tg,dt,sp)}
function bid(m){return m.boss.base||m.boss.id}
function bfx(m,dflt){const el=m.boss.el;return el==='cold'?'frost':el==='poison'?'poison':dflt}
function updBoss(m,dt){if(m.stun>0){m.stun-=dt;return}if(BOSS!==m){m.face=P.x-P.y>m.x-m.y?1:-1;return}
  const B=m.boss,f=m.hp/m.max;
  if(m.phase===0&&f<.66){m.phase=1;phaseShift(m)}if(m.phase===1&&f<.33){m.phase=2;phaseShift(m);m.sp*=1.35;m.dmin*=1.2;m.dmax*=1.2}
  if(m.dash){const dx=m.dash.x-m.x,dy=m.dash.y-m.y,d=Math.hypot(dx,dy);if(d<.3||m.dash.t<=0){m.dash=null;if(m.burrow){m.burrow=0;m.hide=0;tele({kind:'circle',x:m.x,y:m.y,r:2.2,t:.05,dmg:[m.dmax,m.dmax*1.4],fx:'slam'});shake=.4}}else{m.dash.t-=dt;const s=Math.min(d,(m.burrow?9:14)*dt);m.x+=dx/d*s;m.y+=dy/d*s;m.mv=.1;if(rnd()<.6)burst(m.x,m.y,2,'#6a4a3a',1,20);return}}
  if(m.cast>0){m.cast-=dt;return}
  for(const k in m.ab)m.ab[k]-=dt;m.cd-=dt;
  const[tg0,td0]=monTarget(m),tg=tg0||P,td=tg0?td0:dist(m,P),id=bid(m),ph=m.phase;
  if(id==='gorehorn'){
    if(m.ab.a<=0){m.ab.a=ph===2?3.5:5.5;const dx=P.x-m.x,dy=P.y-m.y,d=Math.hypot(dx,dy)||1,L0=Math.min(9,d+2);let tx=m.x,ty=m.y;for(let s=0;s<L0;s+=.25){const px=m.x+dx/d*s,py=m.y+dy/d*s;if(!free(px,py,m.r*.7))break;tx=px;ty=py}
      tele({kind:'line',x:m.x,y:m.y,x2:tx,y2:ty,w:1.4,t:.9,dmg:[m.dmax*1.2,m.dmax*1.6],fx:'charge',m});m.cast=.9;SFX('bossroar',.5);return}
    if(ph>=1&&m.ab.b<=0){m.ab.b=12;summon(B.minion||'imp',m.x,m.y,4);m.cast=.6;return}
    if(ph>=2&&m.ab.c<=0){m.ab.c=7;tele({kind:'circle',x:m.x,y:m.y,r:3.2,t:1,dmg:[m.dmin,m.dmax],fx:bfx(m,'slam')});m.cast=1;return}}
  if(id==='boneking'){
    if(m.ab.a<=0){m.ab.a=ph===2?2.6:4;const pt=B.el==='poison'?'thornm':'bone';radial(m,ph===2?18:12,pt,6,rnd());if(ph===2)setTimeout(()=>{if(!m.dead&&G)radial(m,18,pt,6,.17)},400);SFX('arrow');m.cast=.5;return}
    if(m.ab.b<=0){m.ab.b=ph>=1?8:11;summon(B.minion||'skel',m.x,m.y,ph>=1?4:3);m.cast=.7;SFX('portal');return}
    if(m.ab.c<=0){m.ab.c=6;for(let i=0;i<5;i++)tele({kind:'circle',x:P.x+rf(-2,2),y:P.y+rf(-2,2),r:1,t:.9+i*.08,dmg:[m.dmin,m.dmax],fx:bfx(m,'spike')});m.cast=.4;return}
    if(td<3.5){const dx=m.x-P.x,dy=m.y-P.y,d=Math.hypot(dx,dy)||1;tryMove(m,dx/d*m.sp*dt,dy/d*m.sp*dt);m.mv=.1;m.face=P.x-P.y>m.x-m.y?1:-1;return}}
  if(id==='brood'){
    if(m.ab.a<=0){m.ab.a=ph===2?4:7;summon('spiderling',m.x,m.y,ph===2?6:4,1);m.cast=.5;return}
    if(m.ab.b<=0){m.ab.b=6;for(let i=0;i<3;i++)tele({kind:'circle',x:P.x+rf(-1.6,1.6),y:P.y+rf(-1.6,1.6),r:1.5,t:1,dmg:[m.dmin*.5,m.dmax*.5],fx:bfx(m,'poison')});m.cast=.5;return}
    if(m.ab.c<=0){m.ab.c=3;monShoot(m,P,B.el==='cold'?'cold':'web',7);m.cast=.3;return}}
  if(id==='ashlord'){
    if(m.ab.a<=0){m.ab.a=5;const n=4+ph*2;for(let i=0;i<n;i++)tele({kind:'circle',x:P.x+rf(-2.4,2.4),y:P.y+rf(-2.4,2.4),r:1.3,t:1.1+i*.1,dmg:[m.dmax,m.dmax*1.4],fx:'meteor'});m.cast=.6;SFX('meteor');return}
    if(m.ab.b<=0){m.ab.b=7;radial(m,16,'mfire',5,rnd());m.cast=.6;return}
    if(ph>=1&&m.ab.c<=0){m.ab.c=12;summon('imp',m.x,m.y,4);m.cast=.5;return}}
  if(id==='toad'){
    if(m.ab.a<=0){m.ab.a=6;for(let i=0;i<3;i++)tele({kind:'circle',x:P.x+rf(-1.6,1.6),y:P.y+rf(-1.6,1.6),r:1.4,t:1,dmg:[m.dmin*.5,m.dmax*.5],fx:'poison'});m.cast=.5;return}
    if(m.ab.b<=0){m.ab.b=9;summon(B.minion||'sporeling',m.x,m.y,3);m.cast=.5;return}
    if(m.ab.c<=0){m.ab.c=4;radial(m,12,'spore',5,rnd());m.cast=.4;return}}
  if(id==='hrimgar'){
    if(m.ab.a<=0){m.ab.a=ph===2?4:6;const a=Math.atan2(P.y-m.y,P.x-m.x);for(let i=-2;i<=2;i++){const aa=a+i*.25;for(let r=1.5;r<6.5;r+=1.6)tele({kind:'circle',x:m.x+Math.cos(aa)*r,y:m.y+Math.sin(aa)*r,r:.9,t:.8+r*.05,dmg:[m.dmin,m.dmax],fx:'frost'})}m.cast=.9;SFX('wind');return}
    if(m.ab.b<=0){m.ab.b=7;const n=5+ph*3;for(let i=0;i<n;i++)tele({kind:'circle',x:P.x+rf(-3,3),y:P.y+rf(-3,3),r:1,t:1+i*.07,dmg:[m.dmin,m.dmax*1.2],fx:'frost'});m.cast=.5;return}
    if(m.ab.c<=0){m.ab.c=ph>=1?9:13;summon('snowWolf',m.x,m.y,3+ph);m.cast=.5;SFX('howl');return}
    if(ph>=2&&!m.bliz){m.bliz=1;G.haz.push({x:G.arena.cx+.5,y:G.arena.cy+.5,r:7,t:120,max:120,dps:m.dmax*.12,own:'m',kind:'web'})}}
  if(id==='ssaroth'){
    if(m.ab.a<=0){m.ab.a=ph===2?5:7.5;m.burrow=1;m.hide=1;burst(m.x,m.y,30,'#5a4a2a',3,60);const tx=P.x+rf(-.5,.5),ty=P.y+rf(-.5,.5);tele({kind:'circle',x:tx,y:ty,r:2.2,t:1.3,dmg:[m.dmin*.2,m.dmin*.3],fx:'slam'});m.dash={x:tx,y:ty,t:1.3};SFX('quake');return}
    if(m.ab.b<=0){m.ab.b=4;monShoot(m,P,'spore',6);setTimeout(()=>{if(!m.dead&&G)monShoot(m,P,'spore',6)},200);setTimeout(()=>{if(!m.dead&&G)monShoot(m,P,'spore',6)},400);m.cast=.6;return}
    if(m.ab.c<=0){m.ab.c=ph>=1?9:12;summon('lizard',m.x,m.y,3+ph);m.cast=.5;return}
    if(td<2.6&&m.cd<=0){m.cd=2.2;tele({kind:'circle',x:m.x,y:m.y,r:2.6,t:.6,dmg:[m.dmin,m.dmax],fx:'slam'});m.cast=.6;return}}
  if(id==='belzarak'){
    if(m.ab.a<=0){m.ab.a=ph===2?3.2:5;const n=5+ph*3;for(let i=0;i<n;i++)tele({kind:'circle',x:P.x+rf(-3,3),y:P.y+rf(-3,3),r:1.4,t:1.1+i*.08,dmg:[m.dmax,m.dmax*1.5],fx:'meteor'});SFX('meteor');m.cast=.6;return}
    if(m.ab.b<=0){m.ab.b=6;radial(m,20,'mfire',5.5,rnd());setTimeout(()=>{if(!m.dead&&G)radial(m,20,'mfire',5.5,.16)},500);m.cast=.8;return}
    if(m.ab.c<=0){m.ab.c=ph>=1?8:12;summon(pick(['imp','hound','cultist']),m.x,m.y,3+ph);m.cast=.5;SFX('portal');return}
    if(ph>=1&&m.cd<=0&&td<6){m.cd=4;const dx=P.x-m.x,dy=P.y-m.y,d=Math.hypot(dx,dy)||1;tele({kind:'line',x:m.x,y:m.y,x2:m.x+dx/d*8,y2:m.y+dy/d*8,w:1.6,t:.9,dmg:[m.dmax*1.3,m.dmax*1.7],fx:'fire',m});m.cast=.9;return}}
  const reach=m.r+tg.r+.6;
  if(td<=reach){faceTo(m,tg);m.path=[];if(m.cd<=0){m.cd=m.t.cd*(ph===2?.75:1);m.swing=.3;monHit(m,tg,1.2);for(const w of P.pets)if(w!==tg&&w.ai!=='flyer'&&w.ai!=='turret'&&dist(w,m)<m.r+1.4)hurtPet(w,rf(m.dmin,m.dmax)*.6)}}
  else if(!m.hide)chase(m,tg,dt,m.sp)}
function phaseShift(m){SFX('bossroar');shake=.5;flash(m.x,m.y,6,m.boss.col,.8);ring(m.x,m.y,4,m.boss.col,.7);m.stun=0;m.cast=1;burst(m.x,m.y,40,`rgba(${m.boss.col},.9)`,4,100,1.4,true,1);
  if(m.phase===2){m.hp+=m.max*.05}
  bossPhase(m.phase);if(bid(m)==='ashlord'&&m.phase===2){const a=G.arena;for(let x=a.x;x<a.x+a.w;x+=1.5){G.haz.push({x:x+.5,y:a.y+.6,r:.8,t:60,max:60,dps:m.dmax*.4,own:'m',kind:'fire'});G.haz.push({x:x+.5,y:a.y+a.h-.6,r:.8,t:60,max:60,dps:m.dmax*.4,own:'m',kind:'fire'})}}}

/* ---------- spells, hazards, telegraphs, projectiles ---------- */
function updSpells(dt){for(const s of G.spells){
  if(SPELLS[s.k]){try{SPELLS[s.k].upd(s,dt)}catch(e){console.error(e);s.done=1}continue}
  if(s.k==='cyclone'){s.t-=dt;s.tick-=dt;let best=null,bd=6;for(const m of G.mons)if(!m.dead&&!m.dormant&&(m.kind!=='B'||BOSS)){const d=dist(m,s);if(d<bd){bd=d;best=m}}
    const tx=best?best.x:P.x+P.dir.x*3,ty=best?best.y:P.y+P.dir.y*3,dx=tx-s.x,dy=ty-s.y,d=Math.hypot(dx,dy)||1;s.vx=lerp(s.vx,dx/d*3.2,dt*3);s.vy=lerp(s.vy,dy/d*3.2,dt*3);const nx=s.x+s.vx*dt,ny=s.y+s.vy*dt;if(walk(nx,ny)){s.x=nx;s.y=ny}
    if(s.tick<=0){s.tick=.3;for(const m of G.mons)if(!m.dead&&dist(m,s)<1.1+m.r&&(m.kind!=='B'||BOSS)){dmgMon(m,rf(s.dmg[0],s.dmg[1]),'wind');knock(m,s,.15)}breakBarrels(s.x,s.y,1)}
    if(rnd()<.9)G.fx.push({x:s.x+rf(-.3,.3),y:s.y+rf(-.3,.3),z:rf(0,10),vx:rf(-1,1),vy:rf(-1,1),vz:rf(30,60),l:.5,ml:.5,c:'rgba(210,235,255,.7)',s:1.4,add:true,g:0});if(s.t<=0)s.done=1}
  if(s.k==='fissure'){s.t-=dt;if(s.t<=0){s.t=.08;s.i++;const x=s.x+s.dx*(s.i*.95),y=s.y+s.dy*(s.i*.95);if(!walk(x,y)||s.i>7){s.done=1;continue}
    for(const m of G.mons)if(!m.dead&&dist(m,{x,y})<.9+m.r&&(m.kind!=='B'||BOSS))dmgMon(m,rf(s.dmg[0],s.dmg[1]),'fire');breakBarrels(x,y,.9);
    burst(x,y,14,'rgba(255,120,30,.95)',2.2,90,1.3,true,.6);burst(x,y,6,'#5a3a2a',2,50);flash(x,y,2.2,'255,130,50',.4);G.haz.push({x,y,r:.7,t:2.5,max:2.5,dps:s.dmg[0]*.4,own:'p',kind:'fire'});SFX('boom',.04);shake=Math.max(shake,.08)}}
  if(s.k==='cata'){s.t-=dt;s.next-=dt;if(s.next<=0&&s.n>0){s.n--;s.next=3/12;tele({kind:'circle',x:s.x+rf(-3,3),y:s.y+rf(-3,3),r:1.3,t:.6,own:'p',dmg:s.dmg,fx:'meteor'})}if(s.t<=0&&s.n<=0)s.done=1}}
  G.spells=G.spells.filter(s=>!s.done)}
function updHaz(dt){for(const h of G.haz){h.t-=dt;
  if(h.kind==='heal'){if(dist(P,h)<h.r)P.hp=Math.min(P.S.maxLife,P.hp+P.S.maxLife*h.dps*dt);for(const p of P.pets)if(p.max&&dist(p,h)<h.r)p.hp=Math.min(p.max,p.hp+p.max*h.dps*dt);if(rnd()<.3)G.fx.push({x:h.x+rf(-h.r,h.r)*.7,y:h.y+rf(-h.r,h.r)*.7,z:0,vx:0,vy:0,vz:30,l:.9,ml:.9,c:'rgba(130,255,150,.8)',s:1.3,add:true,g:0});continue}
  if(h.own==='p'){h.acc=(h.acc||0)+dt;if(h.acc>=.5){h.acc=0;for(const m of G.mons)if(!m.dead&&dist(m,h)<h.r+m.r&&(m.kind!=='B'||BOSS)){m.hp-=h.dps*.5;m.flash=.05;if(h.kind==='web'||h.slow)applySt(m,'chill',0,1);if(h.kind==='poison')applySt(m,'poison',h.dps*.2,2);if(m.hp<=0)kill(m)}}}
  else{if(dist(P,h)<h.r+P.r*.5&&P.dashT<=0){P.hp-=h.dps*dt*(1-P.S.dr/100)*(h.kind==='poison'?.8:1);hurtFlash=Math.max(hurtFlash,.08);if(h.kind==='web')P.slow=Math.max(P.slow,.3);if(P.hp<=0)die()}}
  if(h.kind==='fire'&&rnd()<.25)G.fx.push({x:h.x+rf(-h.r,h.r)*.6,y:h.y+rf(-h.r,h.r)*.6,z:0,vx:0,vy:0,vz:rf(20,40),l:.5,ml:.5,c:'rgba(255,140,40,.9)',s:1.3,add:true,g:0});
  if(h.kind==='poison'&&rnd()<.25)G.fx.push({x:h.x+rf(-h.r,h.r)*.6,y:h.y+rf(-h.r,h.r)*.6,z:0,vx:0,vy:0,vz:rf(10,25),l:.7,ml:.7,c:'rgba(120,255,80,.7)',s:1.6,add:true,g:0});
  if(h.kind==='web'&&G.outdoor&&rnd()<.6)G.fx.push({x:h.x+rf(-h.r,h.r),y:h.y+rf(-h.r,h.r),z:rf(30,60),vx:rf(-.5,.5),vy:rf(-.2,.2),vz:-30,l:1.2,ml:1.2,c:'rgba(230,240,255,.8)',s:1,add:true,g:0})}
  G.haz=G.haz.filter(h=>h.t>0)}
function segDist(px,py,ax,ay,bx,by){const dx=bx-ax,dy=by-ay,l2=dx*dx+dy*dy||1,t=clamp(((px-ax)*dx+(py-ay)*dy)/l2,0,1);return Math.hypot(px-ax-dx*t,py-ay-dy*t)}
function updTele(dt){for(const t of G.tele){t.t-=dt;if(t.t>0)continue;t.done=1;const dmg=rf(t.dmg[0],t.dmg[1]);
  if(t.kind==='line'){if(t.fx==='charge'&&t.m&&!t.m.dead){t.m.dash={x:t.x2,y:t.y2,t:1};shake=.3;SFX('heavy')}if(t.own==='p'){for(const m of G.mons)if(!m.dead&&segDist(m.x,m.y,t.x,t.y,t.x2,t.y2)<t.w/2+m.r)dmgMon(m,dmg,t.dk||'phys')}else if(segDist(P.x,P.y,t.x,t.y,t.x2,t.y2)<t.w/2+P.r)hurtPlayer(dmg,t.m);
    if(t.fx==='fire')for(let s=0;s<1;s+=.15)G.haz.push({x:lerp(t.x,t.x2,s),y:lerp(t.y,t.y2,s),r:.7,t:3,max:3,dps:dmg*.2,own:t.own,kind:'fire'});continue}
  const fxc={meteor:'255,140,40',fire:'255,140,40',slam:'230,200,160',spike:'230,230,240',poison:'130,255,90',frost:'170,220,255',arcane:'200,140,255'}[t.fx]||'255,200,150';
  const dk={meteor:'fire',fire:'fire',frost:'cold',poison:'poison',arcane:'arcane'}[t.fx]||'phys';
  if(t.own==='p'){for(const m of G.mons)if(!m.dead&&dist(m,t)<t.r+m.r&&(m.kind!=='B'||BOSS)){dmgMon(m,dmg,t.dk||dk);if(t.fx==='frost')applySt(m,'chill',0,2);if(t.onHit)try{t.onHit(m)}catch(e){}}breakBarrels(t.x,t.y,t.r)}
  else{if(dist(P,t)<t.r+P.r*.5){hurtPlayer(dmg,null);if(t.fx==='frost')P.slow=Math.max(P.slow,1.5)}for(const p of P.pets)if(p.max&&p.ai!=='flyer'&&dist(p,t)<t.r)hurtPet(p,dmg*.7)}
  ring(t.x,t.y,t.r,fxc,.4);flash(t.x,t.y,t.r+1.2,fxc,.3);burst(t.x,t.y,t.fx==='spike'?10:22,t.fx==='spike'?'#e8e8f0':`rgba(${fxc},.9)`,3,t.fx==='spike'?40:80,1.2,t.fx!=='spike'&&t.fx!=='slam');shake=Math.max(shake,t.fx==='meteor'?.2:.12);
  SFX(t.fx==='meteor'?'meteor':t.fx==='spike'?'spike':'heavy',.04);
  if(t.fx==='meteor'||t.fx==='fire')G.haz.push({x:t.x,y:t.y,r:t.r*.7,t:3,max:3,dps:dmg*.25,own:t.own,kind:'fire'});
  if(t.fx==='poison')G.haz.push({x:t.x,y:t.y,r:t.r,t:5,max:5,dps:dmg*.4,own:t.own,kind:'poison'})}
  G.tele=G.tele.filter(t=>!t.done)}
const PDK={fire:'fire',cold:'cold',frost:'cold',lightning:'lightning',poison:'poison',arcane:'arcane',thorn:'pet',pbolt:'arcane'};
function updProj(dt){for(const p of G.proj){p.x+=p.vx*dt;p.y+=p.vy*dt;p.life-=dt;if(p.rot!=null)p.rot+=dt*8;
  if(p.type==='fire'&&rnd()<.8)G.fx.push({x:p.x,y:p.y,z:11,vx:rf(-.3,.3),vy:rf(-.3,.3),vz:rf(-5,12),l:.35,ml:.35,c:pick(['rgba(255,130,30,.9)','rgba(255,200,80,.9)','rgba(255,80,20,.8)']),s:1.6,add:true,g:0});
  if(p.type==='boulder'&&rnd()<.5)burst(p.x,p.y,1,'#6a5a4a',1,20);
  if(p.trail&&rnd()<.7)G.fx.push({x:p.x,y:p.y,z:11,vx:0,vy:0,vz:rf(-3,6),l:.3,ml:.3,c:`rgba(${p.col||'255,255,255'},.8)`,s:1.4,add:true,g:0});
  const wall=p.type==='boulder'?!free(p.x,p.y,.3):!walk(p.x,p.y);
  if(wall){p.life=0;if(p.type==='boulder'){burst(p.x,p.y,16,'#7a6a5a',2.5,50);SFX('quake',.1);shake=Math.max(shake,.1);if(P.S.leg.storm)CAST.roar(Math.max(1,sl('boulder')))}else burst(p.x-p.vx*.02,p.y-p.vy*.02,5,p.col?`rgba(${p.col},.9)`:'rgba(255,140,40,.9)',1.5,30,1,true);
    if(p.cinder)G.haz.push({x:p.x-p.vx*.03,y:p.y-p.vy*.03,r:.7,t:2,max:2,dps:p.dmg[0]*.5,own:'p',kind:'fire'});if(p.onEnd)try{p.onEnd(p)}catch(e){}continue}
  if(p.own==='p'){if(hitBarrel(p))continue;for(const m of G.mons){if(m.dead)continue;if(m.kind==='B'&&!BOSS)continue;if(dist(p,m)<m.r+p.r){
      if(p.pierce){if(p.pierce.has(m))continue;p.pierce.add(m)}
      const dk=p.dk||PDK[p.type]||'phys';
      if(p.wpn){let d=rf(p.dmg[0],p.dmg[1]),crit=rnd()*100<P.S.critC;if(crit)d*=2;if(rnd()>hitChance(m)){floatTxt(m,'miss','#aaa')}else{dmgMon(m,d,'phys',crit);if(P.S.fire)dmgMon(m,P.S.fire,'fire');if(P.S.ll)P.hp=Math.min(P.S.maxLife,P.hp+d*P.S.ll/100);if(P.S.res==='rage')gainRes(4)}}
      else if(p.type==='boulder'){dmgMon(m,rf(p.dmg[0],p.dmg[1]),'phys');knock(m,p,.8);m.stun=Math.max(m.stun,.3)}
      else dmgMon(m,rf(p.dmg[0],p.dmg[1]),dk);
      if(p.onHit)try{p.onHit(m,p)}catch(e){console.error(e)}
      if(p.type==='fire'){for(const o of G.mons)if(o!==m&&!o.dead&&dist(o,p)<1.1)dmgMon(o,rf(p.dmg[0],p.dmg[1])*.5,'fire');burst(p.x,p.y,12,'rgba(255,150,50,.9)',2.8,50,1.2,true);flash(p.x,p.y,2.8,'255,150,60',.3);
        if(p.cinder)G.haz.push({x:p.x,y:p.y,r:.8,t:2.5,max:2.5,dps:p.dmg[0]*.5,own:'p',kind:'fire'})}
      if(p.type==='cold'||p.type==='frost')applySt(m,'chill',0,2);
      if(!p.pierce){p.life=0;break}}}}
  else{if(!P.dead&&dist(p,P)<P.r+p.r){if(P.S.deflect&&rnd()*100<P.S.deflect){p.vx*=-1.2;p.vy*=-1.2;p.own='p';p.life=1.5;p.dmg=[p.dmg[0]*1.5,p.dmg[1]*1.5];SFX('wind',.1);burst(p.x,p.y,6,'rgba(200,240,255,.9)',2,30,1,true);continue}
      hurtPlayer(rf(p.dmg[0],p.dmg[1]),p.src);p.life=0;if(p.type==='cold'||p.type==='web')P.slow=Math.max(P.slow,p.type==='web'?2:1.5);if(p.type==='spore'||p.type==='thornm')P.psn={dps:p.dmg[0]*.3,t:3};
      burst(p.x,p.y,8,p.type==='cold'?'rgba(150,210,255,.9)':p.type==='shadow'?'rgba(190,80,255,.9)':p.type==='spore'||p.type==='thornm'?'rgba(140,255,90,.9)':'rgba(255,90,30,.9)',2,40,1,true)}
    else for(const w of P.pets)if(w.max&&w.ai!=='flyer'&&w.ai!=='turret'&&!w.inv&&dist(p,w)<w.r+p.r){hurtPet(w,rf(p.dmg[0],p.dmg[1]));p.life=0;break}}}
  G.proj=G.proj.filter(p=>{if(p.life<=0&&p.onEnd&&!p.ended){p.ended=1;try{p.onEnd(p)}catch(e){}}return p.life>0})}

/* ---------- world objects ---------- */
function breakBarrels(x,y,r){for(const o of G.objs)if(o.type==='barrel'&&!o.broken&&Math.hypot(o.x-x,o.y-y)<r+.3)breakBarrel(o)}
function hitBarrel(p){for(const o of G.objs)if(o.type==='barrel'&&!o.broken&&Math.hypot(o.x-p.x,o.y-p.y)<.35){breakBarrel(o);if(!p.pierce){p.life=0;return true}}return false}
function breakBarrel(o){o.broken=true;SFX('break',.05);burst(o.x,o.y,14,o.urn?'#b8a888':'#7a5432',2.4,60);questEvent('barrel');
  if(o.red){setTimeout(()=>{if(G)explodeAt(o.x,o.y,1.9,[6+G.depth*4,10+G.depth*6],'both')},120);return}
  const r=rnd();if(r<.25)dropGold(o.x,o.y,Math.round(rf(2,6)*(G.depth+1)));else if(r<.35)dropItem(o.x,o.y,makePot(rnd()<.6?'hp':'mp',potTier(G.depth)));else if(r<.40)dropItem(o.x,o.y,makeItem(G.depth+1,rollRarity(1)));else if(r<.42)dropItem(o.x,o.y,rnd()<.6?randGem(G.depth):randRune(G.depth))}
function useShrine(o){if(o.used){msg('The shrine is dormant.');return}o.used=true;const S=SHRINES.find(s=>s.id===o.s);P.buffs[S.id]={t:S.t};
  if(S.id==='mana')P.mp=P.S.maxMana;if(S.id==='vigor')P.hp=P.S.maxLife;calc();if(S.id==='vigor')P.hp=P.S.maxLife;
  SFX('shrine');banner(S.n,S.desc);flash(o.x,o.y,5,S.c,1);ring(o.x,o.y,2.5,S.c,.8);burst(P.x,P.y,30,`rgba(${S.c},.9)`,2,90,1,true,1);questEvent('shrine')}
function updTraps(dt){for(const t of G.traps){t.ph+=dt;const cyc=t.kind==='vent'?4:3,on=t.kind==='vent'?(t.ph%cyc)>2.8:(t.ph%cyc)>2.3&&(t.ph%cyc)<2.8;
  if(on&&!t.on){t.on=1;t.hit=0;if(dist(P,t)<9)SFX(t.kind==='vent'?'fire':'spike',.2)}if(!on)t.on=0;
  if(on){const dm=(4+G.depth*2.2)*DIFFS[P.diff||0].dmg;if(!t.hit&&dist(P,t)<.6&&P.dashT<=0){t.hit=1;hurtPlayer(dm,null)}for(const m of G.mons)if(!m.dead&&dist(m,t)<.6&&!m.trapT){m.trapT=1;dmgMon(m,dm*1.5,t.kind==='vent'?'fire':'phys')}
    if(t.kind==='vent'&&rnd()<.7)G.fx.push({x:t.x+rf(-.2,.2),y:t.y+rf(-.2,.2),z:2,vx:0,vy:0,vz:rf(50,90),l:.5,ml:.5,c:'rgba(255,140,40,.9)',s:2,add:true,g:0})}
  else for(const m of G.mons)if(m.trapT&&dist(m,t)<.8)m.trapT=0}}

/* ---------- loot ---------- */
function spotNear(x,y){for(let k=0;k<14;k++){const nx=x+rf(-.9,.9),ny=y+rf(-.9,.9);if(free(nx,ny,.1))return{x:nx,y:ny}}return{x,y}}
function dropItem(x,y,it){const p=spotNear(x,y);G.items.push({x:p.x,y:p.y,item:it,t:0});
  if(it.rar==='legendary'){SFX('legend');burst(p.x,p.y,40,'#ffb060',1.5,160,1.4,true,1.6);flash(p.x,p.y,4,'255,160,60',1.5);shake=Math.max(shake,.2)}
  else if(it.rar==='unique'){SFX('uniq');burst(p.x,p.y,22,'#ffd080',1,120,1,true,1.2);flash(p.x,p.y,3,'255,200,110',1)}
  else if(it.rar==='set')SFX('set');else if(it.rar==='rare')SFX('rare');else SFX('drop',.08)}
function dropGold(x,y,n){const p=spotNear(x,y);G.items.push({x:p.x,y:p.y,gold:Math.max(1,n),t:0})}
function legChance(){return DIFFS[P.diff||0].leg}
function dropLoot(m){const bonus=m.kind==='u'?3.5:m.kind==='c'?2:m.kind==='m'?1.4:1,rolls=m.kind==='u'?4:m.kind==='c'?2:1,d=G.depth;
  for(let i=0;i<rolls;i++){const r=rnd();
    if(r<.26)dropGold(m.x,m.y,Math.round(rf(3,9)*m.mlvl*(1+P.S.gf/100)*(m.kind!=='n'?2:1)));
    else if(r<.38)dropItem(m.x,m.y,makePot(rnd()<.65?'hp':'mp',potTier(d)));
    else if(r<.42)dropItem(m.x,m.y,randGem(d));
    else if(r<.44&&d>=3)dropItem(m.x,m.y,randRune(d));
    else if(r<.44+.2*bonus)dropItem(m.x,m.y,makeItem(m.mlvl,rollRarity(bonus)))}
  if(m.kind==='u'){dropItem(m.x,m.y,makeItem(m.mlvl+1,rnd()<.25?'unique':'rare'));if(rnd()<.03*legChance())dropItem(m.x,m.y,makeItem(m.mlvl+1,'legendary'))}
  if(m.kind==='c'&&rnd()<.006*legChance())dropItem(m.x,m.y,makeItem(m.mlvl,'legendary'));
  if((m.kind==='u'||m.kind==='c')&&d>=3&&rnd()<.005&&!P.inv.some(i=>i.q==='acorn'))dropItem(m.x,m.y,makeQuest('acorn'))}
function bossLoot(m){const il=m.mlvl+1,act=m.boss.actBoss;dropGold(m.x,m.y,Math.round(rf(80,140)*il*(1+P.S.gf/100)*(act?2:1)));
  dropItem(m.x,m.y,makeItem(il,'unique'));if(act)dropItem(m.x,m.y,makeItem(il,'unique'));if(rnd()<(m.boss.id==='toad'?.4:act?.5:.2)*legChance())dropItem(m.x,m.y,makeItem(il,'legendary'));if(rnd()<.3)dropItem(m.x,m.y,makeItem(il,'set'));
  for(let i=0;i<(act?8:5);i++)dropItem(m.x,m.y,makeItem(il,rollRarity(4)));for(let i=0;i<ri(2,3);i++)dropItem(m.x,m.y,randGem(G.depth+4));for(let i=0;i<ri(1,2);i++)dropItem(m.x,m.y,randRune(G.depth+4));
  for(let i=0;i<3;i++)dropItem(m.x,m.y,makePot(rnd()<.6?'hp':'mp',potTier(G.depth)));if(rnd()<.06)dropItem(m.x,m.y,makeQuest('rebirth'));if(rnd()<(act?.5:.15)&&(P.bagRows||0)<4)dropItem(m.x,m.y,makeQuest('satchel'))}
function openChest(o){if(o.open)return;o.open=true;SFX('open');flash(o.x,o.y,2.5,'255,210,120',.5);questEvent('chest');const il=G.depth+1;dropGold(o.x,o.y,Math.round(rf(5,14)*il));for(let i=0;i<ri(1,3);i++){const r=rnd();if(r<.25)dropItem(o.x,o.y,makePot(rnd()<.6?'hp':'mp',potTier(G.depth)));else if(r<.35)dropItem(o.x,o.y,randGem(G.depth));else dropItem(o.x,o.y,makeItem(il,rollRarity(1.6)))}}
function beltRows(){const b=P.equip.belt;return b?(BELTROWS[b.base]||3):2}
const canBelt=it=>{const R=beltRows();return P.belt.some(c=>!c.length||(c.length<R&&c[0].kind===it.kind&&c[0].tier===it.tier))};
function beltAdd(it){const R=beltRows();for(const col of P.belt){if(col.length&&col.length<R&&col[0].kind===it.kind&&col[0].tier===it.tier){col.push(it);return true}}for(const col of P.belt)if(!col.length){col.push(it);return true}return false}
function pickup(gi){if(!G.items.includes(gi))return;if(gi.gold){P.gold+=gi.gold;SFX('gold',.05);floatTxt(gi,'+'+gi.gold+' gold','#f0d070');G.items.splice(G.items.indexOf(gi),1);hud();renderInv();return}
  const it=gi.item;if(it.t==='pattern'){G.items.splice(G.items.indexOf(gi),1);dripLearn(it);return}if(it.t==='potion'&&beltAdd(it)){}else if(!autoPlace(it)){msg('No room in your inventory.','bad');gi.noAuto=true;return}
  G.items.splice(G.items.indexOf(gi),1);SFX('click');
  if(it.t!=='potion'){msg(`Picked up ${it.name}`,'c-'+it.rar);if(['set','unique','legendary'].includes(it.rar)){questEvent('set');hubEvent('loot',{name:it.name,rar:it.rar})}const bs=P.stats.best;if(isEquip(it)&&(!bs||(RARW[it.rar]||0)>(RARW[bs.rar]||0)))P.stats.best={name:it.name,rar:it.rar}}
  else floatTxt(gi,it.name,it.kind==='hp'?'#ff8070':'#8090ff');renderInv();hud()}
function drinkPot(it){if(it.kind==='hp'){P.hpPot+=it.amt;P.hpRate=Math.max(P.hpRate,P.hpPot/1.6);P.psn=null}else{if(P.S.res==='mana'){P.mpPot+=it.amt;P.mpRate=Math.max(P.mpRate,P.mpPot/1.6)}else gainRes(P.S.res==='rage'?30:40)}SFX('pot',.1);burst(P.x,P.y,8,it.kind==='hp'?'#ff6050':'#6080ff',1,50,1,true,.6)}
function drinkBelt(i){const col=P.belt[i];if(!col||!col.length)return;drinkPot(col.pop());hud()}
function drinkKind(k){const i=P.belt.findIndex(c=>c.length&&c[0].kind===k);if(i>=0){drinkBelt(i);return}const it=P.inv.find(x=>x.t==='potion'&&x.kind===k);if(it){P.inv.splice(P.inv.indexOf(it),1);drinkPot(it);renderInv();return}msg(`No ${k==='hp'?'healing':'mana'} potions left.`)}

/* ---------- quests ---------- */
function newQuest(){const d=Math.max(1,P.deepest),opts=[];const types=actMons(Math.max(1,d)).filter(t=>MT[t]);
  opts.push({k:'kill',mt:pick(types),need:ri(15,30)});opts.push({k:'elite',need:ri(3,6)});opts.push({k:'floor',need:d+ri(2,3)});opts.push({k:'boss',need:Math.ceil((d+1)/5)*5});
  opts.push({k:'chest',need:ri(4,7)});opts.push({k:'barrel',need:ri(15,30)});opts.push({k:'shrine',need:ri(2,4)});if(rnd()<.4)opts.push({k:'set',need:1});
  const have=new Set(P.quests.map(q=>q.k));const c=opts.filter(o=>!have.has(o.k));const q=pick(c.length?c:opts);q.n=0;q.id=UID++;q.gold=Math.round((60+d*35)*rf(.8,1.3));q.xp=Math.round(need(P.lvl)*rf(.12,.22));return q}
function questEvent(k,v){if(!P||!P.quests)return;for(const q of P.quests){if(q.k!==k||q.n>=q.need)continue;
  if(k==='kill'&&v!==q.mt)continue;if(k==='floor'){q.n=Math.max(q.n,v>=q.need?q.need:0);}else if(k==='boss'){if(v>=q.need)q.n=q.need}else q.n++;
  if(q.n>=q.need){msg(`Quest complete: ${QUESTS.find(x=>x.k===q.k).txt(q)}. Claim it at the board in camp.`,'c-rare');SFX('shrine',.5)}}}
