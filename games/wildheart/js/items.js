'use strict';
/* ============ Wildheart items: generation, sockets, sets, legendaries, cauldron ============ */
const RARW={normal:1,magic:3,rare:6,set:9,unique:12,legendary:20,rw:14,gem:2,rune:4,quest:1};
const RCOL={normal:'#efe9da',magic:'#8a8aff',rare:'#f2de5e',set:'#5ce05c',unique:'#d0a660',legendary:'#ff9a3a',rw:'#e8cf8a',gem:'#9fe0ff',rune:'#e8a060',quest:'#ffcf6a'};
const baseByName=n=>BASES.find(b=>b.n===n);
function wpick(a){let t=0;for(const x of a)t+=x.w||10;let r=rnd()*t;for(const x of a){r-=x.w||10;if(r<=0)return x}return a[0]}
function rollRarity(bonus=1){const mf=(P&&P.S&&P.S.mf)||0,emf=mf*250/(mf+250),x=rnd();
  const u=.012*bonus*(1+emf/100),s=.012*bonus*(1+emf/100),r=.06*bonus*(1+emf/100),m=.32*bonus*(1+mf/100);
  return x<u?'unique':x<u+s?'set':x<u+s+r?'rare':x<u+s+r+m?'magic':'normal'}
function mkBase(b,ilvl){const mul=1+Math.max(0,ilvl-b.l)*.04,it={id:UID++,base:b.n,t:b.t,w:b.w,h:b.h,ic:b.ic,ilvl,rar:'normal',mods:[],name:b.n,req:b.l};
  if(b.d){it.dmin=Math.round(b.d[0]*mul);it.dmax=Math.max(it.dmin+1,Math.round(b.d[1]*mul))}
  if(b.a)it.armor=Math.round(ri(b.a[0],b.a[1])*mul);return it}
const FIXED=s=>s.startsWith('sk_')||s.startsWith('tree_')||s==='all'||s==='light';
function rollV(a,ilvl){let v=rf(a.r[0],a.r[1]);if(a.fix)v=Math.round(v);else if(a.p)v=Math.min(a.cap,v*(1+ilvl/40));else v=v*(1+ilvl/12);return Math.max(1,Math.round(v))}
function addAff(it,list,n,used,ilvl){let first=null;for(let i=0;i<n;i++){const c=list.filter(a=>a.t.includes(it.t)&&!used.has(a.s)&&(a.l||0)<=ilvl);if(!c.length)break;const a=wpick(c);used.add(a.s);it.mods.push([a.s,rollV(a,ilvl)]);if(!first)first=a.n}return first}
function scaleMods(m,lv,l){const sc=1+Math.max(0,lv-l)/20;return m.map(([s,v])=>[s,FIXED(s)?v:Math.round(v*sc)])}
function makeUnique(u,ilvl){const lv=Math.max(ilvl,u.l),it=mkBase(baseByName(u.b),lv);it.rar='unique';it.name=u.n;it.req=Math.max(u.l,Math.floor(lv*.7));it.mods=scaleMods(u.m,lv,u.l);return it}
function makeLegend(L,ilvl){const lv=Math.max(ilvl,L.l),it=mkBase(baseByName(L.b),lv);it.rar='legendary';it.name=L.n;it.req=Math.max(L.l,Math.floor(lv*.7));it.mods=scaleMods(L.m,lv,L.l);it.leg=L.fx;it.spec=L.spec;return it}
function makeSet(ilvl){const all=[];for(const k in SETS)SETS[k].items.forEach(s=>{const b=baseByName(s.b);if(b.l<=ilvl+3)all.push([k,s])});if(!all.length)return null;
  const[k,s]=pick(all),b=baseByName(s.b),lv=Math.max(ilvl,b.l),it=mkBase(b,lv);it.rar='set';it.name=s.n;it.set=k;it.req=Math.max(b.l,Math.floor(lv*.7));it.mods=scaleMods(s.m,lv,b.l);return it}
function addSockets(it,ilvl,ch){const b=baseByName(it.base);if(!b||!b.sock||rnd()>ch)return;it.sockets=ri(1,Math.min(b.sock,1+Math.floor(ilvl/8)));it.sock=[]}
function makeItem(ilvl,rar,base){
  if(rar==='legendary'){const ls=LEGEND.filter(L=>L.l<=ilvl+4);if(ls.length){const pref=P&&P.spec?ls.filter(L=>L.spec===P.spec):[],cp=P?ls.filter(L=>SPECS[L.spec]&&SPECS[L.spec].cls===(P.cls||'druid')):[];return makeLegend(pref.length&&rnd()<.5?pick(pref):cp.length&&rnd()<.6?pick(cp):pick(ls),ilvl)}rar='unique'}
  if(rar==='set'){const s=makeSet(ilvl);if(s)return s;rar='rare'}
  if(rar==='unique'){const us=UNIQ.filter(u=>u.l<=ilvl+2);if(us.length)return makeUnique(pick(us),ilvl);rar='rare'}
  base=base||pick(BASES.filter(b=>b.l<=ilvl+1));
  if(rar==='normal'&&JEW.includes(base.t))rar='magic';
  const it=mkBase(base,ilvl);it.rar=rar;const used=new Set();
  if(rar==='magic'){let np=rnd()<.6?1:0,ns=rnd()<.6?1:0;if(!np&&!ns)rnd()<.5?np=1:ns=1;const p=addAff(it,PRE,np,used,ilvl),s=addAff(it,SUF,ns,used,ilvl);it.name=(p?p+' ':'')+base.n+(s?' '+s:'')}
  if(rar==='rare'){const n=ri(3,5),np=Math.min(3,ri(1,n-1)),ns=Math.min(3,n-np);addAff(it,PRE,np,used,ilvl);addAff(it,SUF,ns,used,ilvl);it.name=pick(RN1)+' '+pick(RN2[base.t])}
  if(rar!=='normal')it.req=Math.max(base.l,Math.floor(ilvl*.7));
  addSockets(it,ilvl,rar==='normal'?.3:rar==='magic'?.1:.08);
  return it}
const RN1=['Grim','Doom','Bone','Storm','Blood','Raven','Beast','Wraith','Dread','Hollow','Ember','Thorn','Gloom','Moon','Ash','Rune','Wolf','Root'];
const RN2={weapon:['Bite','Smasher','Song','Thirst','Branch','Cleaver','Knell'],helm:['Visage','Crown','Mask','Cowl'],armor:['Shell','Hide','Coat','Ward','Mantle'],shield:['Wall','Ward','Aegis','Bulwark'],gloves:['Grip','Fist','Claw','Hand'],boots:['Stride','Tread','Track','Spur'],belt:['Cord','Lash','Clasp','Coil'],ring:['Loop','Coil','Band','Spiral'],amulet:['Eye','Talisman','Heart','Charm']};
function makePot(kind,tier){const p=PT[tier];return{id:UID++,t:'potion',kind,tier,w:1,h:1,ic:kind==='hp'?'hpot':'mpot',rar:'normal',mods:[],name:`${p[0]?p[0]+' ':''}${kind==='hp'?'Healing':'Mana'} Potion`,amt:kind==='hp'?p[1]:p[2],ilvl:1,req:1}}
function makeGem(g,tier){const G0=GEMS[g];return{id:UID++,t:'gem',g,tier,w:1,h:1,ic:'gem',rar:'gem',mods:[],name:`${GEMTIER[tier]?GEMTIER[tier]+' ':''}${G0.n}`,ilvl:1,req:1}}
function makeRune(i){return{id:UID++,t:'rune',r:i,w:1,h:1,ic:'rune',rar:'rune',mods:[],name:RUNES[i][0]+' Rune',ilvl:1,req:1}}
function makeQuest(q){return{id:UID++,t:'quest',q,w:1,h:1,ic:q,rar:'quest',mods:[],name:{acorn:'Odd Acorn',satchel:"Traveler's Satchel"}[q]||'Token of Rebirth',ilvl:1,req:1}}
function randGem(depth){const tier=clamp(Math.floor(rf(0,1+depth/7)),0,4);return makeGem(pick(Object.keys(GEMS)),tier)}
function randRune(depth){let i=0;const max=Math.min(9,Math.floor(depth/3));while(i<max&&rnd()<.45)i++;return makeRune(i)}
const isEquip=it=>['weapon','helm','armor','shield','gloves','boots','belt','ring','amulet'].includes(it.t);
function sockMod(s,it){if(s.t==='gem'){const G0=GEMS[s.g],e=it.t==='weapon'?G0.w:G0.a;return[e[0],e[1][s.tier]]}if(s.t==='rune'){const R=RUNES[s.r];return it.t==='weapon'?R[1]:R[2]}return null}
function itemMods(it){const out=it.mods.slice();if(it.sock)for(const s of it.sock){const m=sockMod(s,it);if(m)out.push(m)}if(it.rwm)out.push(...it.rwm);return out}
function trySocket(gem,it){if(!it||!isEquip(it)||!it.sockets||it.sock.length>=it.sockets)return false;if(gem.t!=='gem'&&gem.t!=='rune')return false;
  it.sock.push(gem);SFX('sock');
  if(it.rar==='normal'&&it.sock.length===it.sockets&&it.sock.every(s=>s.t==='rune')){const seq=it.sock.map(s=>RUNES[s.r][0]).join(' ');
    const rw=RUNEWORDS.find(w=>w.r.join(' ')===seq&&w.t.includes(it.t));if(rw){it.rw=rw.n;it.rwm=rw.m.map(x=>x.slice());it.name=rw.n;it.rar='rw';msg(`Runeword formed: ${rw.n}!`,'c-rw');SFX('uniq')}}
  return true}
function itemVal(it){if(it.t==='potion')return 5*(it.tier+1);if(it.t==='gem')return 10*Math.pow(2.2,it.tier)|0;if(it.t==='rune')return 25*(it.r+1);if(it.t==='quest')return 1;return Math.round((8+it.ilvl*3)*(RARW[it.rar]||1))}
function shownDmg(it){const ed=itemMods(it).filter(m=>m[0]==='ed').reduce((a,m)=>a+m[1],0);return[Math.round(it.dmin*(1+ed/100)),Math.round(it.dmax*(1+ed/100))]}
const CLSN={druid:'Druid',rogue:'Rogue',mage:'Mage',barb:'Barbarian',necro:'Necromancer'};
function tipHTML(it){if(it.t==='pattern')return dripTip(it);const c=RCOL[it.rar]||'#fff';let h=`<div class="nm" style="color:${c}">${esc(it.name)}</div>`;
  if(isEquip(it)&&it.rar!=='normal')h+=`<div style="color:${c}">${esc(it.base)}</div>`;
  const b=baseByName(it.base);
  if(it.dmin){const d=shownDmg(it);h+=`<div>Damage: ${d[0]} to ${d[1]}${b&&b.th?' · two-handed':''}${b&&b.rng?' · ranged':''}</div>`}
  if(it.armor)h+=`<div>Defense: ${it.armor+itemMods(it).filter(m=>m[0]==='armor').reduce((a,m)=>a+m[1],0)}</div>`;
  if(it.t==='potion')h+=`<div>Restores ${it.amt} ${it.kind==='hp'?'Life':'Mana'}</div>`;
  if(it.t==='gem'){const G0=GEMS[it.g];h+=`<div class="mod">Weapon: ${MODTXT[G0.w[0]](G0.w[1][it.tier])}</div><div class="mod">Armor: ${MODTXT[G0.a[0]](G0.a[1][it.tier])}</div><div class="dim">Pick it up and click a socketed item to insert</div>`}
  if(it.t==='rune'){const R=RUNES[it.r];h+=`<div class="mod">Weapon: ${MODTXT[R[1][0]](R[1][1])}</div><div class="mod">Armor: ${MODTXT[R[2][0]](R[2][1])}</div><div class="dim">Runes in the right order in a plain item form runewords</div>`}
  if(it.t==='quest')h+=`<div class="dim">${it.q==='acorn'?'It hums with strange life. Bring it to the Waystone in camp.':it.q==='satchel'?'Right-click to stitch it onto your pack: one more bag row.':'Trade to Maren to reset your specialty for free.'}</div>`;
  if(it.req>1)h+=`<div class="${P.lvl<it.req?'bad':''}">Required Level: ${it.req}</div>`;
  if(b&&b.cls){const mine=b.cls===(P.cls||'druid');h+=`<div class="${mine?'mod':'dim'}">${CLSN[b.cls]} item${mine?': +10% damage, +5% life':''}</div>`}
  for(const[s,v]of it.mods)if(MODTXT[s])h+=`<div class="mod">${MODTXT[s](v)}</div>`;
  if(it.rwm)for(const[s,v]of it.rwm)h+=`<div class="mod">${MODTXT[s](v)}</div>`;
  if(it.leg){const L=LEGEND.find(x=>x.fx===it.leg);h+=`<div style="color:#ffb060;font-style:italic;margin-top:4px">${esc(L.desc)}</div><div class="dim">${CLSN[SPECS[L.spec].cls]||''} ${SPECS[L.spec].n} legendary</div>`}
  if(it.sockets){h+=`<div class="dim" style="margin-top:4px">Sockets (${it.sock.length}/${it.sockets})</div>`;for(const s of it.sock){const m=sockMod(s,it);h+=`<div style="color:${s.t==='gem'?GEMS[s.g].c:'#e8a060'}">${esc(s.name)}: ${MODTXT[m[0]](m[1])}</div>`}}
  if(it.set){const S=SETS[it.set],eq=setCount(it.set);h+=`<div style="color:#5ce05c;margin-top:6px">${esc(S.n)} (${eq}/${S.items.length})</div>`;
    for(const s of S.items)h+=`<div style="color:${equippedNames().has(s.n)?'#5ce05c':'#5a6a5a'}">${esc(s.n)}</div>`;
    for(const n in S.bonus)h+=`<div style="color:${eq>=+n?'#ffe060':'#6a6a5a'}">${n} pieces: ${S.bonus[n].map(([s,v])=>MODTXT[s](v)).join(', ')}</div>`}
  if(isOpen('pShop')&&it.t!=='quest')h+=`<div class="dim">Sells for ${itemVal(it)} gold · right-click to sell</div>`;
  return h}
function equippedNames(){const s=new Set();for(const k in P.equip)if(P.equip[k])s.add(P.equip[k].name);return s}
function setCount(id){let n=0;for(const k in P.equip){const it=P.equip[k];if(it&&it.set===id)n++}return n}

/* ---------- grids ---------- */
const gAt=(L,cx,cy)=>L.find(it=>cx>=it.x&&cx<it.x+it.w&&cy>=it.y&&cy<it.y+it.h);
const gOver=(L,w,h,x,y)=>L.filter(it=>x<it.x+it.w&&x+w>it.x&&y<it.y+it.h&&y+h>it.y);
const gFits=(L,GW,GH,w,h,x,y)=>x>=0&&y>=0&&x+w<=GW&&y+h<=GH&&!gOver(L,w,h,x,y).length;
function gPlace(L,GW,GH,it){for(let x=0;x<=GW-it.w;x++)for(let y=0;y<=GH-it.h;y++)if(gFits(L,GW,GH,it.w,it.h,x,y)){it.x=x;it.y=y;L.push(it);return true}return false}
const invH=()=>4+Math.min(4,P.bagRows||0);
const autoPlace=it=>gPlace(P.inv,10,invH(),it);
function canFit(it){const H=invH();for(let x=0;x<=10-it.w;x++)for(let y=0;y<=H-it.h;y++)if(gFits(P.inv,10,H,it.w,it.h,x,y))return true;return false}

/* ---------- cauldron ---------- */
const RECIPES=['3 identical gems → 1 gem of the next quality','3 identical runes → the next rune','1 rare item + 1 flawless or perfect gem → reroll the rare','3 magic items + 1 gem → a new rare item',
 '1 plain socketable item + 3 gems → add sockets','2 set, unique or legendary items → a random unique'];
function transmute(L){const gems=L.filter(i=>i.t==='gem'),runes=L.filter(i=>i.t==='rune'),eq=L.filter(isEquip);
  if(L.length===3&&gems.length===3&&gems.every(g=>g.g===gems[0].g&&g.tier===gems[0].tier)&&gems[0].tier<4)return[makeGem(gems[0].g,gems[0].tier+1)];
  if(L.length===3&&runes.length===3&&runes.every(r=>r.r===runes[0].r)&&runes[0].r<9)return[makeRune(runes[0].r+1)];
  if(L.length===2&&eq.length===1&&eq[0].rar==='rare'&&gems.length===1&&gems[0].tier>=3){const o=eq[0];return[makeItem(o.ilvl,'rare',baseByName(o.base))]}
  if(L.length===4&&eq.length===3&&eq.every(i=>i.rar==='magic')&&gems.length===1){const il=Math.round(eq.reduce((a,i)=>a+i.ilvl,0)/3)+1;return[makeItem(il,'rare')]}
  if(L.length===4&&eq.length===1&&eq[0].rar==='normal'&&!eq[0].sockets&&gems.length===3){const o=eq[0],b=baseByName(o.base);if(b&&b.sock){o.sockets=ri(1,b.sock);o.sock=[];return[o]}}
  if(L.length===2&&eq.length===2&&eq.every(i=>['set','unique','legendary'].includes(i.rar))){const il=Math.max(eq[0].ilvl,eq[1].ilvl);return[makeItem(il,'unique')]}
  return null}

/* ---------- comparison, blacksmith, enchanter ---------- */
function eqFor(it){if(!isEquip(it)||!P)return[];const out=[];for(const k in P.equip){const e=P.equip[k];if(!e||e===it)continue;if(SLOTS[k][4]===it.t||(it.t==='weapon'&&k==='shield'&&e.t==='weapon'))out.push(e)}if(Object.values(P.equip).includes(it))return[];return out}
function cmpTip(it){const eq=eqFor(it);if(!eq.length)return{h:tipHTML(it),wide:false};return{h:`<div class="cmp"><div>${tipHTML(it)}</div>${eq.slice(0,2).map(e=>`<div class="eqd"><div class="eqh">Equipped</div>${tipHTML(e)}</div>`).join('')}</div>`,wide:true}}
function nextBase(it){const b=baseByName(it.base);if(!b)return null;const c=BASES.filter(x=>x.t===b.t&&x.ic===b.ic&&!!x.th===!!b.th&&(x.rng||'')===(b.rng||'')&&x.l>b.l&&!x.cls).sort((a,c2)=>a.l-c2.l);return c[0]||null}
const smithCost=nb=>Math.round(400+nb.l*nb.l*9);
function upgradeItem(it,nb){const b=baseByName(it.base);if(it.dmin&&nb.d){const r0=(b.d[0]+b.d[1])/2,r1=(nb.d[0]+nb.d[1])/2;it.dmin=Math.max(1,Math.round(it.dmin*r1/r0));it.dmax=Math.max(it.dmin+1,Math.round(it.dmax*r1/r0))}
  if(it.armor&&nb.a){const r0=(b.a[0]+b.a[1])/2,r1=(nb.a[0]+nb.a[1])/2;it.armor=Math.round(it.armor*r1/r0)}
  if(it.name===it.base)it.name=nb.n;else if(it.rar==='magic')it.name=it.name.replace(it.base,nb.n);it.base=nb.n;it.req=Math.max(it.req,nb.l);it.w=nb.w;it.h=nb.h;it.ic=nb.ic;it.ilvl=Math.max(it.ilvl,nb.l)}
const enchCost=it=>Math.round((150+it.ilvl*35)*(it.rar==='rare'?1.6:it.rar==='magic'?1:2.5));
function rerollMod(it,i){const[s]=it.mods[i],list=PRE.some(a=>a.s===s)?PRE:SUF.some(a=>a.s===s)?SUF:null;
  if(!list||it.rar==='unique'||it.rar==='legendary'||it.rar==='set'){const a=PRE.concat(SUF).find(a=>a.s===s);if(a){it.mods[i]=[s,rollV(a,it.ilvl)];return true}it.mods[i]=[s,Math.max(1,Math.round(it.mods[i][1]*rf(.85,1.2)))];return true}
  const used=new Set(it.mods.map(m=>m[0]));const c=list.filter(a=>a.t.includes(it.t)&&!used.has(a.s)&&(a.l||0)<=it.ilvl);if(!c.length)return false;const a=wpick(c);it.mods[i]=[a.s,rollV(a,it.ilvl)];return true}
