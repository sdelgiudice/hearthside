'use strict';
/* ============ Wildheart main: saves, update loop, input, boot ============ */
const PKEYS=['id','name','cls','hc','fallen','lvl','xp','str','dex','vit','ene','statPts','skillPts','spec','skills','gold','inv','equip','belt','deepest','right','bar','bearForm','quests','stats','caul','gotAcorn','diff','bagRows','sigSel','opts','lastDepth','ess','cos'];
function serializeP(){const o={};for(const k of PKEYS)o[k]=P[k];if(held)o.held=held;return o}
function saveData(){if(P&&CI>=0)SAVE.chars[CI]=serializeP();return{v:2,chars:SAVE.chars,last:SAVE.last,stash:STASH,tabs:STASHT}}
function save(){const d=saveData();try{localStorage.setItem(SAVE_KEY,JSON.stringify({v:2,chars:d.chars,last:d.last}));localStorage.setItem(STASH_KEY,JSON.stringify(STASH));localStorage.setItem(TABS_KEY,JSON.stringify(STASHT))}catch(e){}if(window.ONLINE)try{ONLINE.save(d)}catch(e){console.error(e)}}
const TABS_KEY=HUBK.tabs||'wildheart-stash-tabs-v1';let STASHT=[],STAB=0;const curStash=()=>STAB?STASHT[STAB-1]:STASH;
function migrateV1(o){const p=o.P,c=newChar('Druid',false);Object.assign(c,{lvl:p.lvl,xp:p.xp,str:p.str,dex:p.dex,vit:p.vit,ene:p.ene,statPts:p.statPts||0,gold:p.gold||0,inv:p.inv||[],equip:p.equip||{},belt:p.belt||[[],[],[],[]],deepest:p.deepest||0});
  const s=p.skills||{};c.skills={emberBolt:Math.max(1,s.ember||1),bear:Math.max(1,s.bear||1)};if(s.wolves)c.skills.spiritWolf=s.wolves;c.skillPts=(p.skillPts||0)+(s.maul||0)+(s.quake||0);if(p.held)c.inv.length<40&&c.inv.push(p.held);return c}
function loadAll(boot){let d=boot&&boot.chars?boot:null;if(!d){try{const s=localStorage.getItem(SAVE_KEY);if(s)d=JSON.parse(s)}catch(e){}}
  if(!d){d={chars:[],last:0};try{const o=JSON.parse(localStorage.getItem(OLD_KEY)||'null')||(boot&&boot.P?boot:null);if(o&&o.P)d.chars.push(migrateV1(o))}catch(e){}}
  SAVE={chars:d.chars||[],last:d.last||0};STASH=(boot&&boot.stash)||(()=>{try{return JSON.parse(localStorage.getItem(STASH_KEY)||'[]')}catch(e){return[]}})();
  STASHT=(boot&&boot.tabs)||(()=>{try{return JSON.parse(localStorage.getItem(TABS_KEY)||'[]')}catch(e){return[]}})();if(!Array.isArray(STASHT))STASHT=[]}
addEventListener('pagehide',save);document.addEventListener('visibilitychange',()=>{if(document.hidden){save();if(started&&P&&!P.dead)setPause(true)}});
function audioStart(){initAudio();if(AC&&MUS.mode!==MUS.want){const w=MUS.want;MUS.mode=null;musicMode(w)}}
function startChar(i){audioStart();CI=i;SAVE.last=i;const c=SAVE.chars[i];P=Object.assign(newChar(c.name,c.hc,c.cls||'druid',c.diff||0),JSON.parse(JSON.stringify(c)));P.cls=P.cls||'druid';P.diff=P.diff||0;P.bagRows=P.bagRows||0;P.opts=Object.assign({gold:1,pots:1,gems:1,magic:1,filter:0,mini:1},P.opts||{});P.ess=P.ess||0;
  P.belt=(P.belt||[]).slice(0,4);while(P.belt.length<4)P.belt.push([]);P.stats=Object.assign({kills:0,bosses:0,deaths:0,time:0},P.stats||{});P.quests=P.quests||[];P.caul=P.caul||[];P.bar=P.bar||CLS().startBar.slice();TOWNS.length=0;FC.clear();STAB=0;
  for(const it of P.inv)if(it.sockets&&!it.sock)it.sock=[];
  P.form='human';P.pets=[];P.portal=null;P.buffs={};P.cds={};const h=P.held;delete P.held;held=null;calc();P.hp=P.S.maxLife;P.mp=P.S.res==='rage'?0:P.S.maxMana;
  if(!c.equip||!Object.keys(c.equip).length&&c.lvl===1&&!c.inv.length){const sg=CLS().startGear;P.equip.weapon=mkBase(baseByName(sg.weapon),1);P.equip.armor=mkBase(baseByName(sg.armor),1);if(sg.shield&&baseByName(sg.shield))P.equip.shield=mkBase(baseByName(sg.shield),1);P.belt[0]=[makePot('hp',0),makePot('hp',0)];P.belt[1]=[makePot('hp',0)];P.belt[2]=[makePot('mp',0)];calc();P.hp=P.S.maxLife;P.mp=P.S.maxMana}
  if(h)autoPlace(h);while(P.quests.length<3)P.quests.push(newQuest());dripInit();
  TOWN=townFor(P.lastDepth?actOf(P.lastDepth):0);started=true;paused=false;$('ovTitle').classList.remove('on');enterFloor(TOWN,TOWN.start);renderPanels();if(document.activeElement&&document.activeElement.blur)document.activeElement.blur();
  msg(c.lvl>1?`Welcome back, ${c.name}.`:IS_TOUCH?'Drag the left side to move. Tap ATTACK to fight and to use things.':'Move with WASD. Space attacks and uses things. Take the stairs south.');
  if(!IS_TOUCH)msg(`Skills: Q E R F G V · Shift: ${CLS().moveName} · K opens skills · O sets loot options · Esc for help.`)}

/* ---------- update ---------- */
const REPEAT=new Set(['emberBolt','emberWave','boulder','cyclone','fissure','roar','maul','rend']);for(const k in SK)if(SK[k].repeat)REPEAT.add(k);
function update(dt){const S=P.S;P.stats.time=(P.stats.time||0)+dt;dripTick(dt);
  const CL=CLS(),res=S.res||'mana';
  if(res==='mana')P.mp=Math.min(S.maxMana,P.mp+dt*(S.maxMana*.018+.25)*S.manaRegen*(S.resRegen||1));
  else if(res==='energy')P.mp=Math.min(S.maxMana,P.mp+dt*14*(S.resRegen||1));
  else if(res==='rage'){P.rageT=(P.rageT||0)-dt;if(P.rageT<=0&&!G.town)P.mp=Math.max(0,P.mp-dt*5);if(G.town)P.mp=Math.max(0,P.mp-dt*10)}
  P.combatT=(P.combatT||0)-dt;P.ifr=Math.max(0,(P.ifr||0)-dt);P.moveCd=(P.moveCd||0)-dt;
  if(P.stealth>0){P.stealth-=dt;if(P.stealth<=0){P.stealth=0;calc()}}
  if(P.reload>0){P.reload-=dt;if(P.reload<=0)reloadNow()}
  if(P.psn){P.psn.t-=dt;P.hp-=P.psn.dps*dt;if(rnd()<dt*6)burst(P.x,P.y,1,P.psn.fire?'rgba(255,140,40,.9)':'rgba(120,230,60,.9)',1,30,1,true);if(P.psn.t<=0)P.psn=null;if(P.hp<=0){if(S.noDie)P.hp=1;else{die();return}}}
  if(CL.update)try{CL.update(dt)}catch(e){console.error('class update',e)}P.hp=Math.min(S.maxLife,P.hp+dt*(S.regen+S.maxLife*S.regenPct/100+(G.town?S.maxLife*.05:0)));
  if(P.hpPot>0){const h=Math.min(P.hpPot,P.hpRate*dt);P.hpPot-=h;P.hp=Math.min(S.maxLife,P.hp+h)}else P.hpRate=0;
  if(P.mpPot>0){const h=Math.min(P.mpPot,P.mpRate*dt);P.mpPot-=h;P.mp=Math.min(S.maxMana,P.mp+h)}else P.mpRate=0;
  P.atkCd-=dt;P.castCd-=dt;P.swing-=dt;P.root-=dt;P.dashCd-=dt;P.slow=Math.max(0,P.slow-dt);for(const k in P.cds)P.cds[k]-=dt;
  let bchg=false;for(const k in P.buffs){P.buffs[k].t-=dt;if(P.buffs[k].t<=0){delete P.buffs[k];bchg=true}}if(bchg)calc();
  shake=Math.max(0,shake-dt);hurtFlash=Math.max(0,hurtFlash-dt);
  hoverM=lastInput==='mouse'?hoverMonCalc():null;
  if(mouse.l&&!held){mouse.rep-=dt;if(mouse.rep<=0){mouse.rep=.14;if(!P.use&&!P.pick){if(hoverM&&(!P.tgt||P.tgt.dead)){P.tgt=hoverM;P.tskill='attack';P.tHold='mL'}else if(!P.tgt){const w=mouseWorld();P.path=findPath(P.x,P.y,w.x,w.y,2500)}}}}
  if(mouse.r)castSkill(P.right,'mouse');
  BARKEYS.forEach((k,i)=>{if(KD[k]&&REPEAT.has(P.bar[i])&&!P.tgt)castSkill(P.bar[i],'key')});
  if(KD.Space&&(!P.tgt||P.tgt.dead)&&P.atkCd<=0){const m=autoTarget(P.S.ranged?8:3.6);if(m){P.tgt=m;P.tskill='attack';P.tHold='Space';P.trp=0}}
  P.soft=lastInput!=='mouse'?autoTarget(10):null;
  let moving=false;const mv=moveVec(),spd=S.speed*(P.slow>0?.65:1);
  if(P.charge){const c=P.charge,dx=c.tx-P.x,dy=c.ty-P.y,d=Math.hypot(dx,dy);c.t-=dt;const st=16*dt;
    if(d>.8&&c.t>0){const ox=P.x,oy=P.y;tryMove(P,dx/d*Math.min(st,d),dy/d*Math.min(st,d));moving=true;P.ghosts.push({x:P.x,y:P.y,face:P.face,l:.2});if(Math.hypot(P.x-ox,P.y-oy)<st*.2)c.t=0}
    else{const l=c.l;for(const m of G.mons)if(!m.dead&&dist(m,P)<1.6+m.r&&(m.kind!=='B'||BOSS)){m.stun=Math.max(m.stun,(.8+.05*l)*(m.kind==='B'?.3:1));knock(m,P,.6);weaponHit(m,1.2+.15*l)}
      breakBarrels(P.x,P.y,1.6);ring(P.x,P.y,1.6,'255,210,140',.4);burst(P.x,P.y,24,'#7a5a3a',3.5,50);shake=.3;hitStop=.06;SFX('quake',.1);P.charge=null;P.root=.15;if(c.tgt&&!c.tgt.dead){P.tgt=c.tgt;P.tskill='attack';P.tHold='Space'}}}
  else if(P.dashT>0){P.dashT-=dt;tryMove(P,P.dvx*dt,P.dvy*dt);moving=true;if(!(P.dashOpt&&P.dashOpt.noGhost))P.ghosts.push({x:P.x,y:P.y,face:P.face,l:.22});
    if(P.dashOpt&&P.dashOpt.hit)for(const m of G.mons)if(!m.dead&&!P.dashHit.has(m)&&dist(m,P)<P.r+m.r+.4&&(m.kind!=='B'||BOSS)){P.dashHit.add(m);try{P.dashOpt.hit(m)}catch(e){console.error(e)}}
    if(P.dashT<=0&&P.dashOpt&&P.dashOpt.end){try{P.dashOpt.end()}catch(e){console.error(e)}}
    if(P.form==='bear'&&!(P.dashOpt&&P.dashOpt.hit))for(const m of G.mons)if(!m.dead&&!P.dashHit.has(m)&&dist(m,P)<P.r+m.r+.35&&(m.kind!=='B'||BOSS)){P.dashHit.add(m);knock(m,P,.9);m.stun=Math.max(m.stun,.5);weaponHit(m,.6);shake=Math.max(shake,.1);hitStop=Math.max(hitStop,.03)}}
  else{
    if(mv&&P.tgt&&!isHeld(P.tHold))P.tgt=null;
    if(mv&&P.root<=0&&(!P.tgt||dist(P,P.tgt)>reachOf(P.tgt))){P.tgt=null;P.path=[];P.use=P.pick=null;tryMove(P,mv.x*spd*dt,mv.y*spd*dt);P.dir=mv;setFace(P,mv.x,mv.y);moving=true}
    if(P.tgt){const m=P.tgt;if(m.dead||(m.kind==='B'&&!BOSS))P.tgt=null;else{const reach=reachOf(m),d=dist(P,m);
      if(d>reach||(S.ranged&&!clearLine(P,m,.1))){if(!mv){P.trp-=dt;if(P.trp<=0||!P.path.length){P.path=findPath(P.x,P.y,m.x,m.y,2500);P.trp=.25}moving=followPath(P,dt,spd)||moving;if(!P.path.length&&!moving)P.tgt=null}}
      else{P.path=[];faceTo(P,m);if(P.atkCd<=0){meleeHit(m,P.tskill);if(!isHeld(P.tHold))P.tgt=null}}}}
    else if(P.use||P.pick){const o=P.use||P.pick,rr=P.use?(o.type==='stairs'||o.type==='portal'||o.type==='wp'?.9:1.4):.8;
      if(dist(P,o)<rr){P.path=[];if(P.use){P.use=null;useObj(o)}else{P.pick=null;pickup(o)}}
      else{if(!P.path.length)P.path=findPath(P.x,P.y,o.x,o.y,3000);moving=followPath(P,dt,spd)||moving;if(!P.path.length&&dist(P,o)>=rr)P.use=P.pick=null}}
    else if(!mv)moving=followPath(P,dt,spd)||moving}
  P.walking=moving;if(moving)P.anim+=dt;
  for(const g of P.ghosts)g.l-=dt;P.ghosts=P.ghosts.filter(g=>g.l>0);
  const O=P.opts;for(let i=G.items.length-1;i>=0;i--){const gi=G.items[i];if(!gi||gi.noAuto||dist(P,gi)>.8)continue;const it=gi.item;if(gi.gold){if(O.gold)pickup(gi)}else if(it.t==='pattern')pickup(gi);else if(it.t==='potion'){if(O.pots&&canBelt(it))pickup(gi)}else if((O.gems&&(it.t==='gem'||it.t==='rune'))||(O.magic&&isEquip(it)&&it.rar!=='normal')||it.t==='quest'){if(canFit(it))pickup(gi);else{gi.noAuto=true;msg('No room in your inventory.','bad')}}}
  checkArena();
  for(const m of G.mons)updMon(m,dt);G.mons=G.mons.filter(m=>!m.dead||m.dt<.6);
  for(const w of P.pets.slice())updPet(w,dt);
  separate();updSpells(dt);updProj(dt);updHaz(dt);updTele(dt);updTraps(dt);
  for(const c of G.corpses)c.t-=dt;G.corpses=G.corpses.filter(c=>c.t>0);
  if(!G.town&&rnd()<dt*5)G.fx.push({x:P.x+rf(-5,5),y:P.y+rf(-5,5),z:rf(8,30),vx:rf(-.12,.12),vy:rf(-.12,.12),vz:rf(-1,1),l:4,ml:4,c:'rgba(255,240,210,.5)',s:.7,add:true,g:0,mote:true});
  for(const f of G.fx){f.l-=dt;if(f.light)continue;if(f.ring){f.r=f.mr*(1-f.l/f.ml);continue}f.x+=f.vx*dt;f.y+=f.vy*dt;f.vz-=f.g*dt;f.z+=f.vz*dt*.5;if(f.z<0){f.z=0;f.vz*=-.3;f.vx*=.6;f.vy*=.6}}
  G.fx=G.fx.filter(f=>f.l>0);if(G.fx.length>800)G.fx.splice(0,G.fx.length-800);
  for(const t of G.texts){t.l-=dt;t.z+=dt*34}G.texts=G.texts.filter(t=>t.l>0);
  exploreT-=dt;if(exploreT<=0){exploreT=.15;explore()}
  saveT-=dt;if(saveT<=0){saveT=15;save()}
  const ni=nearInteract();prompt=ni&&!autoTarget(3.2)?ni:null;$('tAtk').classList.toggle('use',!!prompt);
  const mb=hoverM||(P.tgt&&!P.tgt.dead&&P.tgt.kind!=='B'?P.tgt:null)||(lastInput!=='mouse'&&P.soft&&P.soft.kind!=='B'&&dist(P.soft,P)<5?P.soft:null);
  if(mb&&mb.kind!=='B'){$('mb').style.display='block';$('mbn').textContent=mb.name;$('mbn').className='nm '+(mb.kind==='u'?'c-unique':mb.kind==='c'?'c-magic':'c-normal');$('mbm').textContent=mb.mods.join(', ');$('mbf').style.width=clamp(mb.hp/mb.max,0,1)*100+'%'}else $('mb').style.display='none';
  hud();if(isOpen('pChar')&&rnd()<.05)renderChar()}
function separate(){const A=G.mons.filter(m=>!m.dead&&!m.dormant).concat(P.pets.filter(p=>p.ai==='melee'||p.kind==='wolf'||p.kind==='dire'));for(let i=0;i<A.length;i++){const a=A[i];
    for(let j=i+1;j<A.length;j++){const b=A[j],dx=b.x-a.x,dy=b.y-a.y,d=Math.hypot(dx,dy),mn=a.r+b.r;if(d<mn&&d>1e-4){const p=(mn-d)/2/d,ka=a.kind==='B'?0:1,kb=b.kind==='B'?0:1;tryMove(a,-dx*p*ka,-dy*p*ka);tryMove(b,dx*p*kb,dy*p*kb)}}
    if(!a.ally&&a.kind!=='B'){const dx=a.x-P.x,dy=a.y-P.y,d=Math.hypot(dx,dy),mn=a.r+P.r;if(d<mn&&d>1e-4)tryMove(a,dx/d*(mn-d),dy/d*(mn-d))}}}

/* ---------- picking & objects ---------- */
function mouseWorld(){return toW(mouse.x/Z,mouse.y/Z)}
function hoverMonCalc(){const mx=mouse.x/Z,my=mouse.y/Z;let best=null,bd=1e9;
  for(const m of G.mons){if(m.dead)continue;const i=(m.y|0)*G.w+(m.x|0);if(!G.ex[i]||BR[i]<.2&&m.kind!=='B')continue;const[sx,sy]=toS(m.x,m.y),bw=m.t.bx[0]*m.sz/2+4,bh=m.t.bx[1]*m.sz+4;
    if(mx>sx-bw&&mx<sx+bw&&my>sy-bh&&my<sy+6){const d=Math.abs(mx-sx)+Math.abs(my-(sy-bh/2));if(d<bd){bd=d;best=m}}}return best}
const OBOX={smith:[14,62,6],ench:[14,62,6],chest:[16,30,8],npc:[14,62,6],portal:[16,58,6],stairs:[30,16,16],wp:[30,16,16],shrine:[12,44,6],cauldron:[18,34,8],stash:[20,36,8],board:[17,42,6],barrel:[10,22,5]};
function hoverObj(){const mx=mouse.x/Z,my=mouse.y/Z;for(const o of G.objs){const box=OBOX[o.type];if(!box)continue;if(!G.ex[(o.y|0)*G.w+(o.x|0)])continue;if((o.type==='chest'&&o.open)||(o.type==='barrel'&&o.broken))continue;const[sx,sy]=toS(o.x,o.y);
    if(mx>sx-box[0]&&mx<sx+box[0]&&my>sy-box[1]&&my<sy+box[2])return o}return null}
function useObj(o){const t=o.type;if(t==='stairs')goDown();else if(t==='chest')openChest(o);else if(t==='npc'){openP('pShop');openP('pInv')}else if(t==='smith'){openP('pSmith');openP('pInv');SFX('click')}else if(t==='ench'){openP('pEnch');openP('pInv');SFX('shrine')}else if(t==='wp')openP('pWp');else if(t==='portal')usePortal(o);
  else if(t==='shrine')useShrine(o);else if(t==='cauldron'){openP('pCaul');openP('pInv');SFX('cauldron')}else if(t==='stash'){openP('pStash');openP('pInv');SFX('open')}else if(t==='board')openP('pQuest');else if(t==='barrel'){faceTo(P,o);P.swing=.2;SFX('swing');breakBarrel(o)}}
const OBJVERB={smith:'Talk to Brann the Blacksmith',ench:'Talk to Ilsa the Enchanter',chest:'Open chest',npc:'Trade with Maren',wp:'Use waystone',cauldron:'Use the cauldron',stash:'Open shared stash',board:'Read quest board',barrel:'Smash'};
function nearInteract(){let best=null,bd=1.7;for(const o of G.objs){if(!OBOX[o.type]||(o.type==='chest'&&o.open)||(o.type==='barrel'&&o.broken)||(o.type==='shrine'&&o.used))continue;const d=dist(P,o);if(d<bd){bd=d;
    best={o,x:o.x,y:o.y,h:o.type==='npc'||o.type==='smith'||o.type==='ench'?72:o.type==='portal'?70:o.type==='shrine'?54:o.type==='board'?50:40,t:o.type==='stairs'?(o.town?'Descend into the depths':`Descend to floor ${G.depth+1}`):o.type==='portal'?(o.toTown?'Return to camp':'Return to the depths'):o.type==='shrine'?'Pray: '+SHRINES.find(s=>s.id===o.s).desc:OBJVERB[o.type]}}}
  for(const gi of G.items){if(gi.gold)continue;const d=dist(P,gi);if(d<Math.min(bd,1.3)){bd=d;best={gi,x:gi.x,y:gi.y,h:34,t:'Pick up '+gi.item.name}}}return best}

/* ---------- input ---------- */
function leftClick(){if(held){dropHeld();mouse.l=false;return}
  hoverLabel=LABELS.find(l=>mouse.x>=l.x&&mouse.x<=l.x+l.w&&mouse.y>=l.y&&mouse.y<=l.y+l.h)||null;
  if(hoverLabel){P.pick=hoverLabel.gi;P.tgt=P.use=null;P.path=findPath(P.x,P.y,P.pick.x,P.pick.y);mouse.l=false;return}
  const m=hoverMonCalc();if(m&&(m.kind!=='B'||BOSS)){P.tgt=m;P.tskill='attack';P.tHold='mL';P.use=P.pick=null;P.trp=0;return}
  const o=hoverObj();if(o){P.use=o;P.tgt=P.pick=null;P.path=findPath(P.x,P.y,o.x,o.y);mouse.l=false;return}
  P.tgt=P.use=P.pick=null;const w=mouseWorld();P.path=findPath(P.x,P.y,w.x,w.y,3000);ring(w.x,w.y,.5,'200,230,150',.3)}
function spacePress(){const ni=nearInteract(),en=autoTarget(P.S.ranged?8:3.6);if(ni&&!en){if(ni.o)useObj(ni.o);else pickup(ni.gi);return}if(en){P.tgt=en;P.tskill='attack';P.tHold='Space';P.trp=0;P.use=P.pick=null}else whiff()}
function classMove(){if(!P||P.dead||P.moveCd>0||P.dashT>0||P.charge)return;const cl=CLS();let ok=false;try{ok=cl.move()}catch(e){console.error(e)}if(ok!==false){P.moveCd=cl.moveCd*(1-Math.min(.4,(P.S.moveCdP||0)/100));hud()}}
function druidDash(){if(P.dead||P.dashT>0||P.charge)return false;const v=moveVec()||P.dir;P.dashT=.2;P.dvx=v.x*13;P.dvy=v.y*13;P.dashCd=.9;P.tgt=null;P.path=[];P.use=P.pick=null;P.dashHit=new Set();P.dir={x:v.x,y:v.y};setFace(P,v.x,v.y);P.dashOpt={};SFX('dash',.1);burst(P.x,P.y,8,P.form==='bear'?'#a07a4a':'rgba(192,255,240,.9)',1.5,20,1,P.form!=='bear',.3);return true}
function pressKey(c){if(!started||!P)return;if(P.dead)return;
  if(c==='Escape'){const any=['pInv',...LEFTP].filter(isOpen);if(paused)setPause(false);else if(any.length)any.forEach(closeP);else setPause(true);return}
  if(c==='KeyP'||c==='KeyH'){setPause(!paused);return}
  if(paused)return;audioStart();if(KD[c])return;KD[c]=true;
  const bi=BARKEYS.indexOf(c);if(bi>=0){castSkill(P.bar[bi],'key');return}
  switch(c){case'KeyI':case'KeyB':toggleP('pInv');break;case'KeyC':toggleP('pChar');break;case'KeyK':toggleP('pSk');break;case'KeyT':castPortal();break;
    case'KeyZ':drinkKind('hp');break;case'KeyX':drinkKind('mp');break;case'Digit1':case'Digit2':case'Digit3':case'Digit4':drinkBelt(+c.slice(5)-1);break;
    case'ShiftLeft':case'ShiftRight':classMove();break;case'KeyO':toggleP('pOpt');break;case'KeyY':toggleP('pWard');wardOpen();break;case'Space':spacePress();break;case'Tab':case'KeyM':showMap=!showMap;break}}
function releaseKey(c){KD[c]=false}
const PREVENT=new Set(['Space','Tab','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','AltLeft','AltRight']);
addEventListener('keydown',e=>{if(e.target&&e.target.tagName==='INPUT')return;if(!started)return;const c=e.code;if(PREVENT.has(c))e.preventDefault();
  if(c==='AltLeft'||c==='AltRight'){altDown=true;return}if(e.repeat)return;lastInput='kb';pressKey(c)});
addEventListener('keyup',e=>{releaseKey(e.code);if(e.code==='AltLeft'||e.code==='AltRight')altDown=false});
addEventListener('blur',()=>{mouse.l=mouse.r=false;altDown=false;JOY.on=false;for(const k in KD)KD[k]=false});
let tapStart=null;
cv.addEventListener('pointerdown',e=>{audioStart();mouse.x=e.clientX;mouse.y=e.clientY;if(!started||paused||P.dead)return;e.preventDefault();
  if(e.pointerType==='touch'){lastInput='touch';if(!JOY.on&&e.clientX<innerWidth*(innerHeight>innerWidth?.5:.45)&&e.clientY>innerHeight*.3){JOY.on=true;JOY.id=e.pointerId;JOY.ox=JOY.x=e.clientX;JOY.oy=JOY.y=e.clientY;showJoy();try{cv.setPointerCapture(e.pointerId)}catch(_){}return}
    tapStart={x:e.clientX,y:e.clientY};if(held){dropHeld();return}leftClick();mouse.l=false;return}
  lastInput='mouse';if(e.button===0){mouse.l=true;mouse.rep=.14;leftClick()}else if(e.button===2){mouse.r=true;castSkill(P.right,'mouse')}});
cv.addEventListener('pointermove',e=>{if(JOY.on&&e.pointerId===JOY.id){JOY.x=e.clientX;JOY.y=e.clientY;const dx=JOY.x-JOY.ox,dy=JOY.y-JOY.oy,m=Math.hypot(dx,dy);if(m>60){JOY.ox=JOY.x-dx/m*60;JOY.oy=JOY.y-dy/m*60}showJoy()}});
for(const ev of['pointerup','pointercancel'])cv.addEventListener(ev,e=>{if(JOY.on&&e.pointerId===JOY.id){JOY.on=false;showJoy()}});
function showJoy(){const b=$('joy');if(!JOY.on){b.style.display='none';return}b.style.display='block';b.style.left=JOY.ox+'px';b.style.top=JOY.oy+'px';const k=$('joyK');k.style.transform=`translate(${JOY.x-JOY.ox}px,${JOY.y-JOY.oy}px)`}
const mouseUp=e=>{if(e.pointerType&&e.pointerType!=='mouse')return;if(e.button===0)mouse.l=false;if(e.button===2)mouse.r=false};
addEventListener('pointerup',mouseUp);addEventListener('mouseup',mouseUp);addEventListener('pointercancel',()=>{mouse.l=mouse.r=false});
addEventListener('pointermove',e=>{if(e.pointerType==='mouse'){if(mouse.l&&!(e.buttons&1))mouse.l=false;if(mouse.r&&!(e.buttons&2))mouse.r=false}});
addEventListener('mousemove',e=>{mouse.x=e.clientX;mouse.y=e.clientY;if(held){const h=$('held');h.style.left=(mouse.x-held.w*15)+'px';h.style.top=(mouse.y-held.h*15)+'px'}});
addEventListener('contextmenu',e=>e.preventDefault());
cv.addEventListener('mousemove',()=>{domTip=false});

/* ---------- inventory handling ---------- */
let sockMode=null;
function equipItem(it,slot){if(SLOTS[slot][4]!==it.t&&!(slot==='shield'&&it.t==='weapon'))return false;if(it.req>P.lvl){msg(`Requires level ${it.req}.`,'bad');return false}
  const b=baseByName(it.base)||{},dual=P.cls==='barb'||P.cls==='rogue',bigDual=P.cls==='barb'&&P.spec==='berserker',thOf=x=>x&&(baseByName(x.base)||{}).th;
  if(slot==='shield'&&it.t==='weapon'){if(!dual){msg('Only Barbarians and Rogues can wield a second weapon.','bad');return false}if(b.th&&!bigDual){msg('Only a Berserker can wield two-handers in the off hand.','bad');return false}if(b.rng&&b.rng!=='bullet'){msg('Bows need both hands.','bad');return false}
    if(thOf(P.equip.weapon)&&!bigDual){msg('You are wielding a two-handed weapon.','bad');return false}return true}
  if(slot==='shield'&&thOf(P.equip.weapon)&&!(bigDual&&false)){msg('You are wielding a two-handed weapon.','bad');return false}
  if(slot==='weapon'&&b.th&&P.equip.shield&&!(bigDual&&P.equip.shield.t==='weapon')){const s=P.equip.shield;if(!autoPlace(s)){msg('No room to unequip your off hand.','bad');return false}P.equip.shield=null}return true}
const SLOTS={weapon:[10,48,60,120,'weapon'],helm:[120,0,60,60,'helm'],amulet:[192,18,30,30,'amulet'],armor:[120,68,60,90,'armor'],shield:[230,48,60,120,'shield'],gloves:[10,180,60,60,'gloves'],ring1:[84,170,30,30,'ring'],belt:[120,168,60,30,'belt'],ring2:[186,170,30,30,'ring'],boots:[230,180,60,60,'boots']};
function afterEquip(){calc();renderInv();renderHeld();hud();renderChar()}
function slotClick(slot,touch){const cur=P.equip[slot]||null;
  if(sockMode&&cur){if(trySocket(sockMode,cur)){P.inv.splice(P.inv.indexOf(sockMode),1);sockMode=null;selItem=cur;afterEquip()}return}
  if(held){if((held.t==='gem'||held.t==='rune')&&cur){if(trySocket(held,cur)){held=null;afterEquip()}else msg('No free socket.','bad');return}
    if(!equipItem(held,slot))return;P.equip[slot]=held;held=cur;SFX('click')}
  else if(cur){if(touch){selItem=cur;renderInv();return}held=cur;P.equip[slot]=null}
  afterEquip()}
function quickUse(it){
  if(it.t==='quest'&&it.q==='satchel'){if((P.bagRows||0)>=4){msg('Your pack cannot grow any larger.');return}P.inv.splice(P.inv.indexOf(it),1);P.bagRows=(P.bagRows||0)+1;SFX('rare');msg('You stitch the satchel onto your pack: one more bag row.','c-rare');selItem=null;renderInv();save();return}
  if(isOpen('pShop')&&it.t!=='quest'&&isEquip(it)||isOpen('pShop')&&(it.t==='gem'||it.t==='rune'||it.t==='potion')){P.inv.splice(P.inv.indexOf(it),1);const v=itemVal(it);P.gold+=v;SFX('gold');msg(`Sold ${it.name} for ${v} gold.`);selItem=null;renderInv();renderShop();hud();return}
  if(isOpen('pStash')){if(gPlace(curStash(),10,6,it)){P.inv.splice(P.inv.indexOf(it),1);selItem=null;SFX('click');renderInv();save()}else msg('The stash is full.','bad');return}
  if(isOpen('pCaul')){if(P.caul.length<4){P.inv.splice(P.inv.indexOf(it),1);P.caul.push(it);selItem=null;SFX('click');renderInv()}else msg('The cauldron is full.');return}
  if(it.t==='potion'){P.inv.splice(P.inv.indexOf(it),1);if(!beltAdd(it))drinkPot(it);selItem=null;renderInv();hud();return}
  if(!isEquip(it))return;
  const slot=Object.keys(SLOTS).find(s=>SLOTS[s][4]===it.t&&!P.equip[s])||Object.keys(SLOTS).find(s=>SLOTS[s][4]===it.t);if(!slot)return;
  const idx=P.inv.indexOf(it);P.inv.splice(idx,1);if(!equipItem(it,slot)){P.inv.push(it);return}const old=P.equip[slot];P.equip[slot]=it;
  if(old&&!autoPlace(old)){P.equip[slot]=old;P.inv.push(it);msg('No room to swap.','bad')}SFX('click');selItem=null;afterEquip()}
function dropHeld(){if(!held)return;G.items.push({x:P.x+rf(-.3,.3),y:P.y+rf(-.3,.3),item:held,t:0,noAuto:true});held=null;renderHeld();SFX('drop')}
function gridDown(e,L,GW,GH,el,isStash){e.preventDefault();e.stopPropagation();audioStart();const r=el.getBoundingClientRect(),cx=Math.floor((e.clientX-r.left-1)/30),cy=Math.floor((e.clientY-r.top-1)/30),touch=e.pointerType==='touch';
  const it=gAt(L,cx,cy);
  if(sockMode&&it&&!isStash){if(trySocket(sockMode,it)){P.inv.splice(P.inv.indexOf(sockMode),1);sockMode=null;selItem=it;renderInv()}else{msg('That item has no free socket.','bad')}return}
  if(e.button===2&&!touch){if(it&&!held){if(isStash){if(autoPlace(it)){L.splice(L.indexOf(it),1);SFX('click');renderInv();save()}else msg('No room in your inventory.','bad')}else quickUse(it)}return}
  if(held){if((held.t==='gem'||held.t==='rune')&&it&&isEquip(it)&&it.sockets){if(trySocket(held,it)){held=null;renderInv();renderHeld()}else msg('No free socket.','bad');return}
    const x=clamp(cx-Math.floor((held.w-1)/2),0,GW-held.w),y=clamp(cy-Math.floor((held.h-1)/2),0,GH-held.h),ov=gOver(L,held.w,held.h,x,y);
    if(!ov.length){held.x=x;held.y=y;L.push(held);held=null}else if(ov.length===1){const o=ov[0];L.splice(L.indexOf(o),1);held.x=x;held.y=y;L.push(held);held=o}SFX('click')}
  else if(it){if(touch&&!isStash){selItem=selItem===it?null:it;renderInv();return}L.splice(L.indexOf(it),1);held=it;SFX('click')}
  renderInv();renderHeld();if(isStash)save()}
$('grid').addEventListener('pointerdown',e=>gridDown(e,P.inv,10,invH(),$('grid'),false));
$('sgrid').addEventListener('pointerdown',e=>gridDown(e,curStash(),10,6,$('sgrid'),true));
for(const[gid,L0]of[['grid',()=>P.inv],['sgrid',()=>curStash()]]){$(gid).addEventListener('mousemove',e=>{if(IS_TOUCH)return;const r=$(gid).getBoundingClientRect(),it=gAt(L0(),Math.floor((e.clientX-r.left-1)/30),Math.floor((e.clientY-r.top-1)/30));if(it&&!held){domTip=true;const ct=cmpTip(it);showTip(ct.h,e.clientX,e.clientY,ct.wide)}else{domTip=false;hideTip()}});
  $(gid).addEventListener('mouseleave',()=>{domTip=false;hideTip()})}
$('eq').addEventListener('pointerdown',e=>{e.preventDefault();e.stopPropagation();const s=e.target.closest('[data-slot]');if(!s)return;
  if(e.button===2&&e.pointerType!=='touch'){const it=P.equip[s.dataset.slot];if(it&&!held&&autoPlace(it)){P.equip[s.dataset.slot]=null;afterEquip()}return}slotClick(s.dataset.slot,e.pointerType==='touch')});
$('eq').addEventListener('mousemove',e=>{if(IS_TOUCH)return;const s=e.target.closest('[data-slot]'),it=s&&P.equip[s.dataset.slot];if(it&&!held){domTip=true;showTip(tipHTML(it),e.clientX,e.clientY)}else{domTip=false;hideTip()}});
$('eq').addEventListener('mouseleave',()=>{domTip=false;hideTip()});
$('selBox').addEventListener('click',e=>{const b=e.target.closest('[data-sa]');if(!b||!selItem)return;const it=selItem,a=b.dataset.sa;
  if(a==='equip'||a==='drink'||a==='sell'||a==='stash'||a==='caul'){if(a==='sell'&&!isOpen('pShop'))return;quickUse(it)}
  else if(a==='unequip'){const k=Object.keys(P.equip).find(k=>P.equip[k]===it);if(k&&autoPlace(it)){P.equip[k]=null;selItem=null;afterEquip()}else msg('No room in your inventory.','bad')}
  else if(a==='move'){P.inv.splice(P.inv.indexOf(it),1);held=it;selItem=null;renderInv();msg('Tap a spot in your bag to place it.')}
  else if(a==='drop'){P.inv.splice(P.inv.indexOf(it),1);held=it;selItem=null;dropHeld();renderInv()}
  else if(a==='socket'){sockMode=it;msg('Tap an item with a free socket.')}});
$('cslots').addEventListener('pointerdown',e=>{e.preventDefault();const s=e.target.closest('[data-c]');if(!s)return;const i=+s.dataset.c,it=P.caul[i];
  if(held){if(P.caul.length<4){P.caul.push(held);held=null;renderHeld();renderCaul()}return}if(it){P.caul.splice(i,1);if(e.button===2||e.pointerType==='touch'){if(!autoPlace(it)){held=it;renderHeld()}}else{held=it;renderHeld()}renderInv()}});
$('bTrans').addEventListener('click',()=>{const out=transmute(P.caul);if(!out){msg('Nothing happens. Check the recipes.');return}P.caul=out;SFX('cauldron');SFX('rare');flash(10.5,18.5,3,'120,255,140',.6);msg(`The cauldron bubbles: ${out.map(i=>i.name).join(', ')}`,'c-'+out[0].rar);renderCaul();save()});
document.querySelectorAll('.panel').forEach(p=>{p.addEventListener('pointerdown',e=>e.stopPropagation());p.addEventListener('click',e=>{const b=e.target.closest('button');if(!b||!P)return;audioStart();
  if(b.hasAttribute('data-close')){closeP(p.id);return}
  if(b.dataset.stat&&P.statPts>0){P[b.dataset.stat]++;P.statPts--;calc();renderChar();hud();SFX('click')}
  if(b.dataset.learn){const id=b.dataset.learn,k=SK[id];if(P.skillPts>0&&P.lvl>=unlockLvl(id)&&(P.skills[id]||0)<20&&(k.tree==='starter'||P.spec===k.tree)){const first=!P.skills[id];P.skills[id]=(P.skills[id]||0)+1;P.skillPts--;
    if(first&&!k.passive&&!P.bar.includes(id)){const e2=P.bar.indexOf(null);if(e2>=0)P.bar[e2]=id}calc();renderSk();hud();SFX('click')}}
  if(b.dataset.bind){const id=b.dataset.bind,i=+b.dataset.i;const prev=P.bar.indexOf(id);if(P.bar[i]===id)P.bar[i]=null;else{if(prev>=0)P.bar[prev]=null;P.bar[i]=id}renderSk()}
  if(b.dataset.spec){const k=b.dataset.spec;if(pendSpec!==k){pendSpec=k;renderSk();return}P.spec=k;pendSpec=null;const f=SPECS[k].skills[0];if(!P.skills[f]&&P.skillPts>0){P.skills[f]=1;P.skillPts--;const e2=P.bar.indexOf(null);if(e2>=0&&!SK[f].passive)P.bar[e2]=f}
    calc();SFX('lvl');banner(`You are a ${SPECS[k].title}`,SPECS[k].n+' specialty chosen');renderSk();save()}
  if(b.dataset.form){P.bearForm=b.dataset.form;if(P.form==='bear'){calc()}renderSk();SFX('roar')}
  if(b.dataset.shift){shift(P.form==='bear'?'human':'bear');renderSk()}
  if(b.dataset.claim!=null){const i=+b.dataset.claim,q=P.quests[i];if(q&&q.n>=q.need){P.gold+=q.gold;gainXP(q.xp);if(rnd()<.5)autoPlace(makeItem(Math.max(2,P.deepest+1),rnd()<.3?'rare':'magic'));P.quests.splice(i,1,newQuest());SFX('gold');SFX('shrine');msg(`Quest reward: ${q.gold} gold and ${q.xp} experience.`,'c-rare');renderQuest();hud();renderInv()}}
  if(b.dataset.qx!=null){P.quests.splice(+b.dataset.qx,1,newQuest());renderQuest()}
  if(b.dataset.buy){const t=potTier(P.deepest),k=b.dataset.buy;
    if(k==='hp'||k==='mp'){const pr=k==='hp'?20+t*25:15+t*20;if(P.gold>=pr){const it=makePot(k,t);if(beltAdd(it)||autoPlace(it)){P.gold-=pr;SFX('gold')}else msg('No room.','bad')}}
    if(k==='gamble'){const pr=150+P.lvl*45;if(P.gold>=pr){const it=makeItem(P.lvl+4,rollRarity(3));if(autoPlace(it)){P.gold-=pr;msg(`The bundle holds: ${it.name}`,'c-'+it.rar);if(it.rar==='unique')SFX('uniq');else if(it.rar==='rare'||it.rar==='set')SFX('rare');else SFX('gold')}else msg('No room in your inventory.','bad')}}
    if(k==='sellall'){let g=0,n=0;P.inv=P.inv.filter(it=>{if(isEquip(it)&&(it.rar==='normal'||it.rar==='magic')&&!(it.sock&&it.sock.length)){g+=itemVal(it);n++;return false}return true});P.gold+=g;if(n){SFX('gold');msg(`Sold ${n} items for ${g} gold.`)}else msg('Nothing white or blue to sell.')}
    if(k==='rebirth'){if(!pendRebirth){pendRebirth=true;renderShop();return}pendRebirth=false;const ti=P.inv.findIndex(i=>i.q==='rebirth'),rb=1000+P.lvl*300;if(ti>=0)P.inv.splice(ti,1);else if(P.gold>=rb)P.gold-=rb;else return;
      let refund=0;for(const id of SPECS[P.spec].skills){refund+=P.skills[id]||0;delete P.skills[id]}P.bar=P.bar.map(id=>id&&SK[id].tree===P.spec?null:id);P.spec=null;P.skillPts+=refund;P.buffs={};P.pets=P.pets.filter(p=>p.kind==='wolf');calc();SFX('portal');banner('Reborn','Choose a new specialty in the skills panel');msg(`${refund} skill points refunded.`,'c-rare');save()}
    renderInv();renderShop();hud()}
  if(b.dataset.wp){closeP('pWp');if(b.dataset.wp==='secret')goSecret();else if(b.dataset.wp.startsWith('camp'))goCamp(+b.dataset.wp.slice(4));else goFloor(+b.dataset.wp)}
  if(b.dataset.diff!=null){const d=+b.dataset.diff;if(d!==P.diff){P.diff=d;calc();msg(`Difficulty set to ${DIFFS[d].n}. It applies from the next floor you enter.`,'c-rare');save()}renderWp()}
  if(b.dataset.sig!=null){P.sigSel=b.dataset.sig;calc();FC.clear();renderSk();SFX('shrine');save()}
  if(b.dataset.bag!=null){const n=P.bagRows||0,c=BAGCOST[n];if(n<4&&P.gold>=c){P.gold-=c;P.bagRows=n+1;SFX('gold');msg('Maren stitches a new row onto your pack.','c-rare');renderInv();save()}renderShop();hud()}
  if(b.dataset.tab!=null){const t=+b.dataset.tab;if(t>STASHT.length){const c=TABCOST[STASHT.length];if(P.gold>=c&&STASHT.length<3){P.gold-=c;STASHT.push([]);STAB=STASHT.length;SFX('gold');save()}}else STAB=t;renderStash();renderInv();hud()}
  if(b.dataset.up!=null){const it=P.equip[b.dataset.up],nb=it&&nextBase(it);if(nb){const c=smithCost(nb);if(P.gold>=c){P.gold-=c;upgradeItem(it,nb);SFX('quake');SFX('gold');msg(`Brann hammers your gear into a ${nb.n}.`,'c-rare');calc();save()}}renderSmith();renderInv();hud()}
  if(b.dataset.ench!=null){const[sl0,i]=b.dataset.ench.split(':'),it=P.equip[sl0];if(it){const c=enchCost(it);if(P.gold>=c&&rerollMod(it,+i)){P.gold-=c;SFX('shrine');msg('The runes rearrange themselves.','c-magic');calc();save()}}renderEnch();renderInv();hud()}
  if(b.dataset.opt){const k=b.dataset.opt;if(k==='filter')P.opts.filter=(P.opts.filter+1)%3;else P.opts[k]=P.opts[k]?0:1;renderOpt();save()}})});
$('bar').addEventListener('pointerdown',e=>e.stopPropagation());
$('bar').addEventListener('click',e=>{const b=e.target.closest('button');if(!b||!P)return;audioStart();
  if(b.dataset.belt!=null)drinkBelt(+b.dataset.belt);
  if(b.dataset.bar!=null){const id=P.bar[+b.dataset.bar];if(id&&!SK[id].passive){P.right=id;msg(`${SK[id].n} is on right-click.`);renderSk()}}
  if(b.dataset.sk==='dash')classMove();if(b.dataset.sk==='attack')spacePress();b.blur()});
$('menuB').addEventListener('click',e=>{const b=e.target.closest('button');if(!b||!P)return;audioStart();if(b.id==='bMenu'){$('menuB').classList.toggle('open');b.blur();return}$('menuB').classList.remove('open');if(b.id==='bC')toggleP('pChar');if(b.id==='bI')toggleP('pInv');if(b.id==='bK')toggleP('pSk');if(b.id==='bT')castPortal();if(b.id==='bH')setPause(true);if(b.id==='bM')showMap=!showMap;if(b.id==='bO')toggleP('pOpt');if(b.id==='bW'){toggleP('pWard');wardOpen()}b.blur()});
$('menuB').addEventListener('pointerdown',e=>e.stopPropagation());
$('lo').addEventListener('pointerdown',e=>{e.stopPropagation();if(IS_TOUCH&&P&&started)drinkKind('hp')});$('mo').addEventListener('pointerdown',e=>{e.stopPropagation();if(IS_TOUCH&&P&&started)drinkKind('mp')});
function setPause(v){if(!started)return;paused=v;$('ovPause').classList.toggle('on',v);mouse.l=mouse.r=false;JOY.on=false;showJoy();for(const k in KD)KD[k]=false;if(v)save()}

/* ---------- overlays ---------- */
const KEYS=[['WASD / arrows','Move'],['Space','Attack nearest enemy (hold to keep fighting) · open, pick up, use'],['Shift','Class movement: Dash, Leap, Shadow Roll, Blink or Bone Step'],['O','Loot and minimap settings'],['Y','Wardrobe (Drip): dyes, hats, capes, auras, trails'],['Q E R F G V','Your six skill slots (bind skills in the skills panel)'],
 ['Z · X','Healing · mana potion (or 1-4)'],['I · C · K','Inventory · Character · Skills'],['T','Town portal'],['Tab · M','Map'],['Esc','Pause'],['Mouse','Optional: click to move and attack, right-click casts'],['Touch','Drag the left side to move; buttons on the right']];
$('keys2').innerHTML=KEYS.map(([a,b])=>`<b>${a}</b><span>${b}</span>`).join('');
$('bRes').addEventListener('click',()=>{setPause(false);$('bRes').blur()});
$('bMus').addEventListener('click',()=>{musOn=!musOn;if(MUSG)MUSG.gain.value=musOn?.32:0;$('bMus').textContent='Music: '+(musOn?'on':'off')});
$('bSfx').addEventListener('click',()=>{sfxOn=!sfxOn;if(SFXG)SFXG.gain.value=sfxOn?1:0;$('bSfx').textContent='Sound: '+(sfxOn?'on':'off')});
$('bBrag').addEventListener('click',()=>{save();showBrag(serializeP())});
$('bHub').addEventListener('click',()=>{save();if(window.ONLINE)ONLINE.exit()});
/* Send feedback: the hub draws the form. Shown only when this hub has it (Hub.openFeedback). */
const hasFeedback=()=>typeof window.Hub!=='undefined'&&typeof Hub.openFeedback==='function';
async function sendFeedback(b){b.blur();if(!hasFeedback())return;if(started&&P){save();if(!paused)setPause(true)}try{await Hub.openFeedback('wildheart')}catch(e){console.warn('feedback',e)}}
if(hasFeedback())['bFb','bFb2'].forEach(id=>{$(id).style.display='';$(id).addEventListener('click',e=>sendFeedback(e.currentTarget))});$('bHub2').addEventListener('click',()=>{if(window.ONLINE)ONLINE.exit()});
$('bXport').addEventListener('click',()=>showXfer(true));$('bXin').addEventListener('click',()=>showXfer(false));$('bXferX').addEventListener('click',()=>$('ovXfer').classList.remove('on'));$('bXferGo').addEventListener('click',xferGo);
$('bQuit').addEventListener('click',()=>{save();started=false;P=null;CI=-1;$('ovPause').classList.remove('on');showSelect()});
$('bRevive').addEventListener('click',()=>{revive();$('bRevive').blur()});
$('bBragX').addEventListener('click',()=>$('ovBrag').classList.remove('on'));
$('bBragCopy').addEventListener('click',()=>{const t=bragC?bragText(bragC):'';(navigator.clipboard?navigator.clipboard.writeText(t):Promise.reject()).then(()=>{$('bBragCopy').textContent='Copied!'},()=>{$('bBragCopy').textContent='Copy failed: select the text below'});setTimeout(()=>$('bBragCopy').textContent='Copy text',2000)});
$('bRotOk').addEventListener('click',()=>{rotateDismissed=true;checkOrient()});
$('ovTitle').addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;audioStart();
  if(b.dataset.play!=null){startChar(+b.dataset.play);return}
  if(b.dataset.brag!=null){showBrag(SAVE.chars[+b.dataset.brag]);return}
  if(b.dataset.del!=null){const i=+b.dataset.del;if(pendDel!==i){pendDel=i;showSelect();return}const gone=SAVE.chars.splice(i,1)[0];pendDel=-1;if(gone)hubEvent('delete',{id:gone.id});save();showSelect();return}
  if(b.dataset.cls){newCls=b.dataset.cls;showSelect();return}
  if(b.dataset.ndiff!=null){newDiff=+b.dataset.ndiff;showSelect();return}
  if(b.id==='bCreate'){const nm=($('hName').value||'').trim().slice(0,16)||CLASSES[newCls].n,hc=$('hHC').checked;SAVE.chars.push(newChar(nm,hc,newCls,newDiff));save();startChar(SAVE.chars.length-1)}});
let last=performance.now();
function frame(t){const dt=Math.min(.05,(t-last)/1000);last=t;if(started&&P){if(!paused&&!P.dead){if(hitStop>0)hitStop-=dt;else update(dt)}render(t/1000,dt)}requestAnimationFrame(frame)}
function paintTitle(){const c=$('titleArt'),g=c.getContext('2d');g.setTransform(2,0,0,2,0,0);g.fillStyle='#000';g.fillRect(0,0,260,150);
  const gr=g.createRadialGradient(130,118,4,130,118,140);gr.addColorStop(0,'rgba(255,140,50,.55)');gr.addColorStop(.5,'rgba(120,50,15,.25)');gr.addColorStop(1,'rgba(0,0,0,0)');g.fillStyle=gr;g.fillRect(0,0,260,150);
  withCtx(g,()=>{SX=70;SY=130;SF=1;SZ=1.3;g.save();g.translate(70,130);g.scale(1.3,1.3);SPR.druid(1.3,0,0,{});g.restore();SX=190;SY=130;SF=-1;SZ=1.2;g.save();g.translate(190,130);g.scale(-1.2,1.2);SPR.bear(1.3,0,0,{form:'grizzly'});g.restore();
    for(let k=0;k<7;k++){const a=k/7*6.283;E(130+Math.cos(a)*14,128+Math.sin(a)*5,4,2.5,'#8a8478','#2a2620')}
    g.globalCompositeOperation='lighter';for(const q of GLOWS)glowAt(q.x,q.y,q.r,q.c);flame(127,128,2.2,1,1);flame(134,128,1.6,1.3,4);g.globalCompositeOperation='source-over'})}
function boot(d){if(window.ONLINE&&!(d&&d.__online)){ONLINE.boot().then(od=>boot(Object.assign(od||{},{__online:1})),()=>boot({__online:1}));return}if(d&&d.__online&&!d.chars)d=null;loadAll(d&&(d.chars||d.P)?d:null);paintTitle();setupTouch();checkOrient();showSelect();requestAnimationFrame(frame)}
window.WH={get P(){return P},get G(){return G},goCamp,goDown,goFloor,goSecret,gainXP,makeItem,makeGem,makeRune,makeQuest,autoPlace,renderInv,renderSk,calc,get SAVE(){return SAVE},startChar};
const hot=window.claude&&window.claude.hot;
if(hot&&hot.snapshot)hot.snapshot(()=>saveData());
if(hot&&hot.ready)hot.ready(boot);else boot((hot&&hot.data)||{});

/* ---------- move heroes between devices / into the hub ---------- */
function showXfer(out){const o=$('ovXfer');o.dataset.mode=out?'out':'in';$('xferH').textContent=out?'Export heroes':'Import heroes';
  $('xferP').textContent=out?'Copy this code, then paste it into Import heroes in the other copy of Wildheart (for example the Hearthside app). Your heroes stay here too.':'Paste a code from Export heroes. Heroes you already have keep whichever copy has more play time.';
  const d=saveData(),json=JSON.stringify({w:1,chars:d.chars,stash:d.stash,tabs:d.tabs});$('xferT').value=out?btoa(unescape(encodeURIComponent(json))):'';$('xferT').readOnly=out;$('bXferGo').textContent=out?'Copy code':'Import';$('xferE').textContent='';o.classList.add('on');if(out)$('xferT').select()}
function xferGo(){const o=$('ovXfer'),t=$('xferT');
  if(o.dataset.mode==='out'){t.select();(navigator.clipboard?navigator.clipboard.writeText(t.value):Promise.reject()).then(()=>$('xferE').textContent='Copied!',()=>{document.execCommand&&document.execCommand('copy');$('xferE').textContent='Select the text and copy it.'});return}
  let d;try{d=JSON.parse(decodeURIComponent(escape(atob(t.value.trim().replace(/\s+/g,'')))))}catch(e){$('xferE').textContent="That code didn't work. Make sure you copied all of it.";return}
  if(!d||!Array.isArray(d.chars)){$('xferE').textContent="That code didn't work.";return}
  let n=0;for(const c of d.chars){const i=SAVE.chars.findIndex(x=>x.id===c.id);if(i<0){SAVE.chars.push(c);n++}else if(((c.stats||{}).time||0)>((SAVE.chars[i].stats||{}).time||0)){SAVE.chars[i]=c;n++}}
  if(Array.isArray(d.stash)&&!STASH.length)STASH=d.stash;if(Array.isArray(d.tabs)&&!STASHT.length)STASHT=d.tabs;save();o.classList.remove('on');showSelect();$('heroes').insertAdjacentHTML('afterbegin',`<p class="c-rare">Imported ${n} hero${n===1?'':'es'}.</p>`)}
