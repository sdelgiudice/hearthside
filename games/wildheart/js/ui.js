'use strict';
/* ============ Wildheart UI: HUD, panels, touch, hero select, brag card ============ */
const isOpen=id=>$(id).classList.contains('on');
const LEFTP=['pChar','pSk','pShop','pWp','pStash','pCaul','pQuest','pSmith','pEnch','pOpt','pWard'];
const INVHINT=()=>isOpen('pShop')?'Right-click (or tap → Sell) to sell.':isOpen('pStash')?'Right-click to move between bag and stash.':isOpen('pCaul')?'Right-click to move items into the cauldron.':IS_TOUCH?'Tap an item for options.':'Click to pick up and place. Right-click to equip or drink. Drop gems and runes onto socketed items.';
function openP(id){if($(id).classList.contains('pL'))LEFTP.forEach(x=>x!==id&&$(x).classList.remove('on'));$(id).classList.add('on');renderPanels();$('invHint').textContent=INVHINT()}
function closeP(id){if(!isOpen(id))return;$(id).classList.remove('on');if(id==='pCaul')returnCauldron();$('invHint').textContent=INVHINT();hideTip();if(id==='pInv')selItem=null}
function toggleP(id){isOpen(id)?closeP(id):openP(id)}
let bannerT=null;function banner(a,b){$('bn1').textContent=a;$('bn2').textContent=b||'';$('banner').style.opacity=1;clearTimeout(bannerT);bannerT=setTimeout(()=>$('banner').style.opacity=0,2600)}
function showTip(html,x,y,wide){const t=$('tip');t.innerHTML=html;t.classList.toggle('wide',!!wide);t.style.display='block';const r=t.getBoundingClientRect();let L0=x+18,Tp=y-r.height-10;if(L0+r.width>innerWidth-6)L0=x-r.width-18;if(Tp<6)Tp=y+20;t.style.left=Math.max(6,L0)+'px';t.style.top=Math.min(innerHeight-r.height-6,Tp)+'px'}
function hideTip(){$('tip').style.display='none'}
let domTip=false,selItem=null;
function bossCard(m){const c=$('bossCard');$('banner').style.opacity=0;$('bcN').textContent=m.boss.n;$('bcT').textContent=m.boss.title;c.classList.add('on');setTimeout(()=>c.classList.remove('on'),3200)}
function bossPhase(n){banner(n===1?'The beast grows furious!':'Enraged!',n===1?'New attacks incoming':'Finish it!')}
function renderHeld(){const h=$('held');if(!held){h.style.display='none';return}h.src=itemIcon(held);h.style.width=held.w*30+'px';h.style.height=held.h*30+'px';h.style.display='block';h.style.left=(mouse.x-held.w*15)+'px';h.style.top=(mouse.y-held.h*15)+'px';hideTip()}
function gridHTML(L){return L.map(it=>`<img class="it ${it.rar!=='normal'?'bg-'+it.rar:''} ${selItem===it?'sel':''}" src="${itemIcon(it)}" style="left:${it.x*30+1}px;top:${it.y*30+1}px;width:${it.w*30-1}px;height:${it.h*30-1}px" alt="">${it.sockets?`<span class="sk-n" style="left:${it.x*30+it.w*30-14}px;top:${it.y*30+2}px">${it.sock.length}/${it.sockets}</span>`:''}`).join('')}
function renderInv(){if(!P)return;let e='';for(const s in SLOTS){const[x,y,w,h]=SLOTS[s],it=P.equip[s];e+=`<div class="slot ${it?'bg-'+it.rar:''} ${selItem===it&&it?'sel':''}" data-slot="${s}" style="left:${x}px;top:${y}px;width:${w}px;height:${h}px">${it?`<img src="${itemIcon(it)}" style="width:${Math.min(w,it.w*30)}px" alt="">`:`<span class="ph">${{amulet:'amu',ring1:'ring',ring2:'ring',shield:P.cls==='barb'||P.cls==='rogue'?'off':'shield'}[s]||s}</span>`}</div>`}
  $('eq').innerHTML=e;const gh=invH();$('grid').style.height=(gh*30+2)+'px';$('grid').innerHTML=gridHTML(P.inv);$('gold').textContent=`Gold: ${P.gold}`;renderSel();if(isOpen('pStash'))renderStash();if(isOpen('pCaul'))renderCaul()}
function renderSel(){const d=$('selBox');if(!selItem||!IS_TOUCH){d.innerHTML='';d.style.display='none';return}d.style.display='block';const it=selItem,inEq=Object.values(P.equip).includes(it);
  let b='';if(inEq)b+=`<button data-sa="unequip">Unequip</button>`;else if(isEquip(it))b+=`<button data-sa="equip">Equip</button>`;if(it.t==='potion')b+=`<button data-sa="drink">Drink</button>`;
  if(it.t==='gem'||it.t==='rune')b+=`<button data-sa="socket">Socket…</button>`;if(!inEq&&isOpen('pShop')&&it.t!=='quest')b+=`<button data-sa="sell">Sell ${itemVal(it)}g</button>`;
  if(!inEq&&isOpen('pStash'))b+=`<button data-sa="stash">To stash</button>`;if(!inEq&&isOpen('pCaul'))b+=`<button data-sa="caul">To cauldron</button>`;if(!inEq)b+=`<button data-sa="move">Move</button><button data-sa="drop">Drop</button>`;
  d.innerHTML=`<div class="tipbox">${tipHTML(it)}</div><div class="row">${b}</div>`}
function renderChar(){if(!P||!isOpen('pChar'))return;const S=P.S,pts=P.statPts;const row=(n,k,v)=>`<div class="stat"><b>${n}</b><span>${v}${k&&pts?` <button data-stat="${k}" aria-label="Add point to ${n}">+</button>`:''}</span></div>`;
  $('charBody').innerHTML=`<p class="cin" style="text-align:center;margin:0 0 8px;color:${P.spec?SPECS[P.spec].c:'#ddd'}">${esc(P.name)} · Level ${P.lvl} ${P.spec?SPECS[P.spec].title:CLS().n}${P.hc?' · Hardcore':''} · ${DIFFS[P.diff||0].n}</p>
  <div class="stat"><b>Experience</b><span>${P.xp} / ${need(P.lvl)}</span></div>${pts?`<p class="c-rare" style="text-align:center;margin:8px 0">${pts} stat points to spend</p>`:''}
  ${row('Strength','str',S.str)}${row('Dexterity','dex',S.dex)}${row('Vitality','vit',S.vit)}${row('Energy','ene',S.ene)}<div style="height:10px"></div>
  ${P.cls==='druid'?row('Form','',P.form==='bear'?(S.form?S.form.n:'Werebear'):'Human'):''}${row('Damage','',`${S.dmn}-${S.dmx}${S.fire?` +${S.fire} fire`:''}${S.cold?` +${S.cold} cold`:''}`)}${row('Attack rating','',S.arT)}${row('Critical chance','',S.critC.toFixed(1)+'%')}${row('Defense','',S.armorT)}
  ${row('Life','',`${Math.ceil(P.hp)} / ${S.maxLife}`)}${row({mana:'Mana',rage:'Rage',energy:'Energy'}[S.res||'mana'],'',`${Math.floor(P.mp)} / ${S.maxMana}`)}${row('Attack speed','',`${(1/S.atkT).toFixed(2)}/s`)}${row('Spell damage','',`+${Math.round((S.spellMul-1)*100)}%`)}${row('Companion power','',`+${Math.round((S.petMul-1)*100)}%`)}
  ${S.ll?row('Life leech','',S.ll+'%'):''}${row('Magic find','',S.mf+'%')}${row('Run speed','',`+${S.frw}%`)}${row('Deepest floor','',P.deepest)}${row('Bosses slain','',P.stats.bosses||0)}
  <p class="hint">Strength: +1% melee damage. Dexterity: attack rating and crits. Vitality: +3 life. Energy: +2 mana and +1.5% spell damage.</p>`}

const CDEL={};
function renderSk(){if(!P)return;
  const slot=(i)=>{const id=P.bar[i],k=SK[id],l=id?sl(id):0;return`<button class="slotb skb ${P.right===id&&id?'on':''} ${id&&!l?'off':''}" data-bar="${i}" title="${k?k.n+' ('+BARLBL[i]+')':'Empty slot '+BARLBL[i]+'. Bind skills in the skills panel (K).'}">${k?`<img src="${skIcon(k.ic)}" alt="">`:''}<span class="k">${BARLBL[i]}</span>${k&&!k.passive&&l?`<span class="lv">${l}</span>`:''}</button>`};
  $('skbar').innerHTML=`<button class="slotb skb" data-sk="attack" title="Attack nearest (Space)"><img src="${skIcon('attack')}" alt=""><span class="k">Spc</span></button>`+[0,1,2,3,4,5].map(slot).join('')+`<button class="slotb skb" data-sk="dash" title="${CLS().moveName} (Shift)"><img src="${skIcon(CLS().moveIcon)}" alt=""><span class="k">Shft</span></button>`;$('skTitle').textContent=CLS().n+' Skills';
  CDEL.dash=$('skbar').querySelector('[data-sk="dash"]');CDEL.bar=[...$('skbar').querySelectorAll('[data-bar]')];hudC.cd={};
  renderTouch();
  if(!isOpen('pSk'))return;
  const learnable=id=>{const k=SK[id];return P.skillPts>0&&P.lvl>=unlockLvl(id)&&(P.skills[id]||0)<20&&(k.tree==='starter'||P.spec===k.tree)};
  const row=id=>{const k=SK[id],b=P.skills[id]||0,l=sl(id),ul=unlockLvl(id),locked=P.lvl<ul;
    const binds=!k.passive&&l?`<span class="binds">${BARLBL.map((L0,i)=>`<button class="bk ${P.bar[i]===id?'on':''}" data-bind="${id}" data-i="${i}">${L0}</button>`).join('')}</span>`:'';
    return`<div class="sk ${locked?'lock':''}"><img src="${skIcon(k.ic)}" alt=""><div><h3>${k.n}${k.passive?' <span class="dim" style="font-size:12px">· passive</span>':''}</h3><p>${k.desc}</p>
    <p>${l?`<span class="c-magic">Level ${l}${l>b?` (${b} +${l-b})`:''}:</span> ${k.info(l)}`:locked?`<span class="dim">Unlocks at level ${ul}</span>`:`<span class="dim">Not learned yet</span>`}</p>${b<20?`<p class="dim">Next: ${k.info(Math.max(1,l)+(l?1:0))}</p>`:''}
    <div class="row">${learnable(id)?`<button data-learn="${id}">Learn +1</button>`:''}${binds}${id==='bear'&&l?`<button data-shift="1">${P.form==='bear'?'Return to human':'Shift now'}</button>`:''}</div></div></div>`};
  let h=P.skillPts?`<p class="c-rare" style="text-align:center;margin:0 0 6px">${P.skillPts} skill point${P.skillPts>1?'s':''} to spend</p>`:'';
  const CL=CLS();if(!P.spec){h+=P.lvl>=6?`<h3 class="sec">Choose your specialty</h3><div class="specs">${CL.specs.map(k=>{const S=SPECS[k];return`<div class="spec" style="--c:${S.c}"><h4>${S.n}</h4><p class="t">${S.title}</p><p>${S.desc}</p><p class="dim">${S.passive}</p><p class="dim">${S.skills.map(id=>SK[id].n).join(' · ')}</p><button data-spec="${k}">${pendSpec===k?'Confirm '+S.n:'Choose'}</button></div>`}).join('')}</div>`
    :`<p class="hint">At level 6 you choose a specialty: ${CL.specs.map(k=>SPECS[k].n).join(', ')}.</p>`}
  else h+=`<h3 class="sec" style="color:${SPECS[P.spec].c}">${SPECS[P.spec].n} · ${SPECS[P.spec].title}</h3><p class="hint">${SPECS[P.spec].passive}</p>`+SPECS[P.spec].skills.map(row).join('');
  h+=`<h3 class="sec">${CL.n} basics</h3>`+CL.starters.filter(id=>SK[id]).map(row).join('');
  if(CL.id==='druid')h+=`<h3 class="sec">Bear forms</h3><div class="forms">${FORMS.map(F=>{const un=P.lvl>=F.lvl;return`<div class="form ${P.bearForm===F.id?'on':''} ${un?'':'lock'}"><b>${F.n}</b><span class="dim">${un?F.desc:'Unlocks at level '+F.lvl}</span>${un&&P.bearForm!==F.id?`<button data-form="${F.id}">Use</button>`:un?'<span class="c-rare">Active</span>':''}</div>`}).join('')}</div>`;
  else if(CL.sig){const T=CL.sig.tiers,un=T.filter(t=>P.lvl>=t.lvl),cur=T.find(t=>t.id===P.sigSel&&P.lvl>=t.lvl)||un[un.length-1];
    h+=`<h3 class="sec">${CL.sig.n}</h3><p class="hint">One active at a time. Each one includes the powers of those before it.</p><div class="forms">${T.map(F=>{const u=P.lvl>=F.lvl,on=cur&&cur.id===F.id;return`<div class="form ${on?'on':''} ${u?'':'lock'}"><b>${F.n}</b><span class="dim">${u?F.desc:'Unlocks at level '+F.lvl}</span>${u&&!on?`<button data-sig="${F.id}">Use</button>`:on?'<span class="c-rare">Active</span>':''}</div>`}).join('')}</div>`}
  $('skBody').innerHTML=h}
let pendSpec=null;
function renderShop(){if(!isOpen('pShop'))return;const t=potTier(P.deepest),hp=makePot('hp',t),mp=makePot('mp',t),ph=20+t*25,pm=15+t*20,gp=150+P.lvl*45,rb=1000+P.lvl*300,tok=P.inv.some(i=>i.q==='rebirth');
  const br=P.bagRows||0,bc=BAGCOST[br];
  $('shopBody').innerHTML=`<p style="margin-top:0">"Bring me what the deep coughs up, ${CLS().n.toLowerCase()}. I pay in honest coin."</p>
  ${br<4?`<div class="shoprow"><span><b class="c-rare">Bigger pack</b><br><span class="dim">Add bag row ${br+1} of 4 (bag ${4+br}→${5+br} rows)</span></span><button data-bag="1" ${P.gold<bc?'disabled':''}>${bc.toLocaleString()} gold</button></div>`:'<div class="shoprow"><span class="dim">Your pack is as big as it gets.</span></div>'}
  <div class="shoprow"><span>${hp.name}</span><button data-buy="hp" ${P.gold<ph?'disabled':''}>${ph} gold</button></div>
  <div class="shoprow"><span>${mp.name}</span><button data-buy="mp" ${P.gold<pm?'disabled':''}>${pm} gold</button></div>
  <div class="shoprow"><span>Gamble: a sealed bundle</span><button data-buy="gamble" ${P.gold<gp?'disabled':''}>${gp} gold</button></div>
  <div class="shoprow"><span>Sell every white and blue item in your bags</span><button data-buy="sellall">Sell</button></div>
  ${P.spec?`<div class="shoprow"><span><b class="c-unique">Rite of Rebirth</b><br><span class="dim">Forget your specialty and refund its skill points</span></span><button data-buy="rebirth" ${!tok&&P.gold<rb?'disabled':''}>${pendRebirth?'Confirm':tok?'Use token':rb+' gold'}</button></div>`:''}
  <p class="hint">Right-click items in your inventory to sell them.</p><p style="text-align:center" class="cin c-unique">Gold: ${P.gold}</p>`}
let pendRebirth=false;
function renderWp(){if(!isOpen('pWp'))return;const ac=P.inv.some(i=>i.q==='acorn'),D=DIFFS[P.diff||0];
  let h=`<p style="margin-top:0">The old stone hums. It remembers every camp, every fifth floor you have reached, and your deepest.</p>
  <h3 class="sec">Difficulty</h3><div class="diffs">${DIFFS.map((d,i)=>`<button data-diff="${i}" class="${(P.diff||0)===i?'on':''}">${d.n}</button>`).join('')}</div>
  <p class="hint">${D.n}: monsters ×${D.hp} life, ×${D.dmg} damage${D.rew?` · +${D.rew}% experience, gold and magic find`:''}${D.leg>1?` · ×${D.leg} legendary chance`:''}.</p>`;
  for(let a=0;a<4;a++){const lo=a*15+1;if(a>0&&P.deepest<lo)break;const list=[];if(a===0||P.deepest>=lo)list.push(lo);for(let d=lo+4;d<=Math.min(P.deepest,lo+14);d+=5)if(d>=lo)list.push(d);if(P.deepest>=lo&&P.deepest<=lo+14&&!list.includes(P.deepest))list.push(P.deepest);
    h+=`<h3 class="sec">Act ${['I','II','III','IV'][a]}: ${ACTS[a].n}</h3><div class="shoprow"><span>${ACTS[a].camp}${G.town&&G.act===a?' · you are here':''}</span><button data-wp="camp${a}" ${G.town&&G.act===a?'disabled':''}>Travel</button></div>`+
      list.map(d=>`<div class="shoprow"><span>Floor ${d}${d===P.deepest?' · deepest':''}${d%5===0?(d%15===0?' · act boss':' · boss'):''}</span><button data-wp="${d}">Travel</button></div>`).join('')}
  if(P.deepest>60){const list=[61];for(let d=65;d<=P.deepest;d+=5)list.push(d);if(!list.includes(P.deepest))list.push(P.deepest);h+=`<h3 class="sec">The Abyss</h3>`+list.map(d=>`<div class="shoprow"><span>Floor ${d}${d===P.deepest?' · deepest':''}</span><button data-wp="${d}">Travel</button></div>`).join('')}
  $('wpBody').innerHTML=h+
  (ac?`<div class="shoprow"><span class="c-quest">Plant the Odd Acorn…</span><button data-wp="secret">Plant</button></div>`:'')}
function renderStash(){if(!isOpen('pStash'))return;$('sgrid').innerHTML=gridHTML(curStash());
  $('stabs').innerHTML=['Shared'].concat(STASHT.map((_,i)=>'Tab '+(i+2))).map((n,i)=>`<button data-tab="${i}" class="${STAB===i?'on':''}">${n}</button>`).join('')+(STASHT.length<3?`<button data-tab="${STASHT.length+1}" ${P.gold<TABCOST[STASHT.length]?'disabled':''}>+ Tab (${TABCOST[STASHT.length].toLocaleString()}g)</button>`:'')}
const SLOTN={weapon:'Weapon',helm:'Helm',armor:'Armor',shield:'Off hand',gloves:'Gloves',boots:'Boots',belt:'Belt',amulet:'Amulet',ring1:'Ring',ring2:'Ring'};
function renderSmith(){if(!isOpen('pSmith'))return;let h=`<p style="margin-top:0">"Bring it here. I'll fold better steel into it and keep every enchantment on it."</p><p class="hint">Upgrades an equipped item to the next base of its kind. Its magic stays; its damage or defense rises. The level requirement may go up.</p>`;
  for(const k in SLOTN){const it=P.equip[k];if(!it||!isEquip(it))continue;const nb=nextBase(it);h+=`<div class="smrow"><span><b style="color:${RCOL[it.rar]}">${esc(it.name)}</b><small>${nb?`${esc(it.base)} → ${esc(nb.n)} (level ${nb.l})`:'Already the finest base of its kind'}</small></span>${nb?`<button data-up="${k}" ${P.gold<smithCost(nb)?'disabled':''}>${smithCost(nb).toLocaleString()}g</button>`:''}</div>`}
  $('smithBody').innerHTML=h+`<p style="text-align:center" class="cin c-unique">Gold: ${P.gold}</p>`}
function renderEnch(){if(!isOpen('pEnch'))return;let h=`<p style="margin-top:0">"Every rune can be persuaded. Pick the line you dislike."</p><p class="hint">Rerolls one property of an equipped item. Magic and rare items get a new property; uniques, sets and legendaries reroll the value.</p>`;
  for(const k in SLOTN){const it=P.equip[k];if(!it||!it.mods.length)continue;const c=enchCost(it);h+=`<div class="smrow" style="display:block"><b style="color:${RCOL[it.rar]}">${esc(it.name)}</b> <span class="dim">· ${c.toLocaleString()}g per reroll</span>`+it.mods.map(([s0,v],i)=>MODTXT[s0]?`<div class="emod"><span class="mod">${MODTXT[s0](v)}</span><button data-ench="${k}:${i}" ${P.gold<c?'disabled':''}>Reroll</button></div>`:'').join('')+`</div>`}
  $('enchBody').innerHTML=h+`<p style="text-align:center" class="cin c-unique">Gold: ${P.gold}</p>`}
const FILTN=['Show all items','Hide plain (white) items','Hide white and magic items'];
function renderOpt(){if(!isOpen('pOpt'))return;const O=P.opts,t=(k,n)=>`<div class="opt"><span>${n}</span><button data-opt="${k}">${O[k]?'On':'Off'}</button></div>`;
  $('optBody').innerHTML=`<h3 class="sec">Auto-pickup</h3>${t('gold','Gold')}${t('pots','Potions (into your belt)')}${t('gems','Gems and runes')}${t('magic','Magic, rare and better gear')}
  <h3 class="sec">Loot filter</h3><div class="opt"><span>${FILTN[O.filter]}</span><button data-opt="filter">Change</button></div><p class="hint">Filtered items still drop. Hold Alt to show every label.</p>
  <h3 class="sec">Map</h3>${t('mini','Corner minimap')}<p class="hint">Tab or M opens the full map.</p>`}
function renderCaul(){if(!isOpen('pCaul'))return;$('cslots').innerHTML=[0,1,2,3].map(i=>{const it=P.caul[i];return`<div class="cslot" data-c="${i}">${it?`<img src="${itemIcon(it)}" style="max-width:56px;max-height:56px" alt="">`:''}</div>`}).join('');
  $('crec').innerHTML=RECIPES.map(r=>`<li>${r}</li>`).join('')+`<li class="dim">Runewords: socket runes in order into a plain item with the exact number of sockets.</li>`+RUNEWORDS.map(w=>`<li><b class="c-rw">${w.n}</b> · ${w.r.join(' + ')} · ${w.t.join('/')}</li>`).join('')}
function returnCauldron(){if(!P||!P.caul)return;for(const it of P.caul.slice())if(autoPlace(it))P.caul.splice(P.caul.indexOf(it),1)}
function renderQuest(){if(!isOpen('pQuest'))return;while(P.quests.length<3)P.quests.push(newQuest());
  $('questBody').innerHTML=P.quests.map((q,i)=>{const Q=QUESTS.find(x=>x.k===q.k),done=q.n>=q.need;return`<div class="quest ${done?'done':''}"><b>${Q.txt(q)}</b><div class="qbar"><i style="width:${Math.min(100,q.n/q.need*100)}%"></i></div><div class="row"><span class="dim">${q.n}/${q.need} · Reward ${q.gold} gold, ${q.xp} xp</span>${done?`<button data-claim="${i}">Claim</button>`:`<button data-qx="${i}" class="small">Swap</button>`}</div></div>`}).join('')}
function renderPanels(){renderInv();renderChar();renderSk();renderShop();renderWp();renderStash();renderCaul();renderQuest();renderSmith();renderEnch();renderOpt();if(typeof renderWard==='function')renderWard()}
const hudC={cd:{}};const RESBG={mana:'radial-gradient(circle at 40% 30%,#9aa8ff,#2234c8 45%,#040630)',rage:'radial-gradient(circle at 40% 30%,#ffb070,#c8480c 45%,#3a0e02)',energy:'radial-gradient(circle at 40% 30%,#fff4b0,#c8a018 45%,#3a2a02)'};
function hud(){if(!P)return;const S=P.S,res=S.res||'mana';if(hudC.res!==res){hudC.res=res;$('mf').style.background=RESBG[res]}const ammo=P.ammoMax?(P.reload>0?'Reloading…':'●'.repeat(Math.max(0,P.ammo))+'○'.repeat(Math.max(0,P.ammoMax-P.ammo))):'';if(hudC.am!==ammo){hudC.am=ammo;$('ammo').textContent=ammo}
  const es=P.cls==='necro'?Math.round(P.ess||0):-1;if(hudC.es!==es){hudC.es=es;$('ess').style.display=es<0?'none':'block';$('ess').style.setProperty('--e',Math.max(0,es)+'%');$('ess').title='Essence '+es}
  const _u=0,lp=clamp(P.hp/S.maxLife,0,1),mp=clamp(P.mp/S.maxMana,0,1);
  const lt=`${Math.ceil(Math.max(0,P.hp))}/${S.maxLife}`,mt=`${Math.floor(P.mp)}/${S.maxMana}`;
  if(hudC.lp!==lp){$('lf').style.height=lp*100+'%';hudC.lp=lp}if(hudC.mp!==mp){$('mf').style.height=mp*100+'%';hudC.mp=mp}
  if(hudC.lt!==lt){$('lt').textContent=lt;hudC.lt=lt}if(hudC.mt!==mt){$('mt').textContent=mt;hudC.mt=mt}
  const xp=P.xp/need(P.lvl);if(hudC.xp!==xp){$('xpf').style.width=xp*100+'%';hudC.xp=xp}
  const bk=JSON.stringify(P.belt.map(c=>c.length?[c[0].ic,c.length]:0));if(hudC.bk!==bk){hudC.bk=bk;$('belt').innerHTML=P.belt.map((c,i)=>`<button class="slotb" data-belt="${i}" title="Potion (${i+1}) · Z drinks healing, X drinks mana">${c.length?`<img src="${itemIcon(c[c.length-1])}" alt="">`:''}<span class="k">${i+1}</span>${c.length>1?`<span class="n">${c.length}</span>`:''}</button>`).join('');
    const hpN=P.belt.reduce((a,c)=>a+(c.length&&c[0].kind==='hp'?c.length:0),0),mpN=P.belt.reduce((a,c)=>a+(c.length&&c[0].kind==='mp'?c.length:0),0);$('tHpN').textContent=hpN||'';$('tMpN').textContent=mpN||''}
  const setCd=(el,key,v)=>{v=Math.round(clamp(v,0,1)*30)/30;if(el&&hudC.cd[key]!==v){el.style.setProperty('--cd',v);hudC.cd[key]=v}};
  const mcd=Math.max(0,P.moveCd||0)/(CLS().moveCd||.9);setCd(CDEL.dash,'dash',mcd);if(CDEL.bar)CDEL.bar.forEach((el,i)=>{const id=P.bar[i],k=SK[id];setCd(el,'b'+i,k&&k.cd&&P.cds[id]>0?P.cds[id]/k.cd(sl(id)||1):0)});
  if(TCD.bar)TCD.bar.forEach((el,i)=>{const id=P.bar[i],k=SK[id];setCd(el,'t'+i,k&&k.cd&&P.cds[id]>0?P.cds[id]/k.cd(sl(id)||1):0)});setCd(TCD.dash,'tdash',mcd);
  const bt=Object.entries(P.buffs).map(([k,b])=>k+Math.ceil(b.t)).join();if(hudC.bt!==bt){hudC.bt=bt;$('buffs').innerHTML=Object.entries(P.buffs).map(([k,b])=>{const S0=SHRINES.find(s=>s.id===k),nm=S0?S0.n.replace('Shrine of ',''):BUFFN[k]||k,c=S0?S0.c:{frenzy:'255,70,50',gale:'170,230,255',howl:'150,255,190'}[k]||'255,255,255';return`<span style="border-color:rgb(${c});color:rgb(${c})">${nm} ${Math.ceil(b.t)}s</span>`}).join('')}
  $('bC').classList.toggle('glow',P.statPts>0);$('bK').classList.toggle('glow',P.skillPts>0||(P.lvl>=6&&!P.spec));
  if(BOSS&&!BOSS.dead){$('bossBar').classList.add('on');$('bbN').textContent=`${BOSS.boss.n}, ${BOSS.boss.title}`;$('bbF').style.width=clamp(BOSS.hp/BOSS.max,0,1)*100+'%';$('bbP').textContent=['','Furious','Enraged'][BOSS.phase]}else $('bossBar').classList.remove('on')}

/* ---------- touch controls ---------- */
const TCD={};
function renderTouch(){if(!IS_TOUCH||!P)return;$('tSk').innerHTML=P.bar.map((id,i)=>{const k=SK[id];return`<button class="tb ts" data-code="${BARKEYS[i]}" ${!k?'disabled':''}>${k?`<img src="${skIcon(k.ic)}" alt="${k.n}">`:BARLBL[i]}</button>`}).join('');TCD.bar=[...$('tSk').children];TCD.dash=$('tDash');$('tDash').innerHTML=`<img src="${skIcon(CLS().moveIcon)}" alt="${CLS().moveName}">`}
function setupTouch(){if(!IS_TOUCH)return;document.body.classList.add('touch');$('tAtk').innerHTML=`<img src="${skIcon('attack')}" alt="">`;$('tDash').innerHTML=`<img src="${skIcon('dash')}" alt="">`;
  const press=(el)=>{const code=el.dataset.code;if(!code)return;el.classList.add('down');pressKey(code)},rel=(el)=>{const code=el.dataset.code;if(!code)return;el.classList.remove('down');releaseKey(code)};
  $('touch').addEventListener('pointerdown',e=>{const b=e.target.closest('[data-code]');if(!b||b.disabled)return;e.preventDefault();initAudio();try{b.setPointerCapture(e.pointerId)}catch(_){}press(b)});
  for(const ev of['pointerup','pointercancel','pointerleave'])$('touch').addEventListener(ev,e=>{const b=e.target.closest('[data-code]');if(b)rel(b)});
  $('touch').addEventListener('contextmenu',e=>e.preventDefault())}
function checkOrient(){document.body.classList.toggle('port',innerHeight>innerWidth);const o=$('ovRotate');if(o)o.classList.remove('on')}
let rotateDismissed=false;

/* ---------- hero select ---------- */
let pendDel=-1,newCls='druid',newDiff=0;
function heroTitle(c){return c.spec&&SPECS[c.spec]?SPECS[c.spec].title:(CLASSES[c.cls||'druid']||CLASSES.druid).n}
function showSelect(){paused=true;$('ovPause').classList.remove('on');$('ovTitle').classList.add('on');musicMode('town');
  const L0=SAVE.chars;$('heroes').innerHTML=L0.length?L0.map((c,i)=>`<div class="hero ${c.fallen?'fallen':''}"><div><b>${esc(c.name)}</b>${c.hc?' <span class="hc">HC</span>':''}<br><span class="dim">Level ${c.lvl} ${heroTitle(c)} · ${DIFFS[c.diff||0].n} · deepest floor ${c.deepest||0}${c.fallen?' · fallen':''}</span></div>
    <div class="row">${c.fallen?'':`<button data-play="${i}">Play</button>`}<button data-brag="${i}" class="small">Brag card</button><button data-del="${i}" class="small">${pendDel===i?'Really delete?':'Delete'}</button></div></div>`).join(''):'<p class="dim">No heroes yet. Create one below.</p>';
  const oldN=$('hName')?$('hName').value:'',oldH=$('hHC')?$('hHC').checked:false;
  $('newHero').innerHTML=`<h3 class="sec">New hero</h3><input id="hName" maxlength="16" placeholder="Name" value="${esc(oldN)}" autocomplete="off" aria-label="Hero name">
   <div class="classes">${['druid','barb','rogue','mage','necro'].filter(k=>CLASSES[k]).map(k=>{const C0=CLASSES[k];return`<button class="cls ${newCls===k?'on':''}" data-cls="${k}"><b>${C0.n}</b><span>${esc(C0.blurb||'')}</span></button>`}).join('')}</div>
   <div class="diffs">${DIFFS.map((d,i)=>`<button data-ndiff="${i}" class="${newDiff===i?'on':''}">${d.n}</button>`).join('')}</div><p class="hint" style="margin:0">Difficulty can be changed later at any Waystone.</p>
   <label class="hcl"><input type="checkbox" id="hHC" ${oldH?'checked':''}> Hardcore: one life, a skull on your brag card</label><button id="bCreate">Create ${CLASSES[newCls].n}</button>`}
function newChar(name,hc,cls='druid',diff=0){const C0=CLASSES[cls]||CLASSES.druid,b=C0.base;return{id:UID++,name,cls:C0.id,diff,hc,lvl:1,xp:0,str:b.str,dex:b.dex,vit:b.vit,ene:b.ene,statPts:0,skillPts:0,spec:null,skills:Object.assign({},C0.startSkills),gold:60,inv:[],equip:{},belt:[[],[],[],[]],deepest:0,right:C0.startBar[0],
  bar:C0.startBar.slice(),bearForm:'grizzly',quests:[],stats:{kills:0,bosses:0,deaths:0,time:0},caul:[],bagRows:0,opts:{gold:1,pots:1,gems:1,magic:1,filter:0,mini:1}}}

/* ---------- brag card ---------- */
function bragText(c){return`${c.name}, level ${c.lvl} ${heroTitle(c)}${c.hc?' (Hardcore'+(c.fallen?', fallen':'')+')':''} in Wildheart. Deepest floor ${c.deepest||0}, ${c.stats.bosses||0} bosses slain, ${c.stats.kills||0} kills${c.stats.best?`, best find: ${c.stats.best.name}`:''}.`}
let bragC=null;
function showBrag(c){bragC=c;const cv2=$('bragCv'),g=cv2.getContext('2d');g.setTransform(2,0,0,2,0,0);const W2=320,H2=180;
  const bg=g.createLinearGradient(0,0,W2,H2);bg.addColorStop(0,'#1c140c');bg.addColorStop(1,'#060403');g.fillStyle=bg;g.fillRect(0,0,W2,H2);
  const gl=g.createRadialGradient(80,120,4,80,120,110);gl.addColorStop(0,c.spec?SPECS[c.spec].c+'88':'rgba(255,150,60,.5)');gl.addColorStop(1,'rgba(0,0,0,0)');g.fillStyle=gl;g.fillRect(0,0,W2,H2);
  g.strokeStyle='#8a6c44';g.lineWidth=1.5;g.strokeRect(4,4,W2-8,H2-8);
  withCtx(g,()=>{const lk=dripLook(c.equip||{},c.cos);SX=80;SY=150;SF=1;SZ=1.3;g.save();g.translate(80,150);const cl=c.cls||'druid';if(cl==='druid'&&c.spec==='ursine'){g.scale(1.1,1.1);SPR.bear(1.3,0,0,{form:FORMS.filter(f=>f.lvl<=c.lvl).pop().id,lk})}else if(cl==='druid'){g.scale(1.3,1.3);SPR.druid(1.3,0,0,lk)}else{g.scale(1.3,1.3);try{SPR[CLASSES[cl].sprite](1.3,0,0,{lk,cls:cl,spec:c.spec||''})}catch(e){}}g.restore();
    g.globalCompositeOperation='lighter';for(const q of GLOWS)glowAt(q.x,q.y,q.r,q.c);g.globalCompositeOperation='source-over'});
  g.textAlign='left';g.fillStyle='#d4ae66';g.font='900 20px Cinzel,Georgia';g.fillText(c.name+(c.hc?' ☠':''),150,36);
  g.font='600 11px Cinzel,Georgia';g.fillStyle=c.spec?SPECS[c.spec].c:'#ddd';g.fillText(`Level ${c.lvl} ${heroTitle(c)}${c.fallen?' · fallen':''}`,150,52);
  const rows=[['Deepest floor',c.deepest||0],['Bosses slain',c.stats.bosses||0],['Monsters slain',c.stats.kills||0],['Deaths',c.stats.deaths||0],['Play time',Math.round((c.stats.time||0)/60)+' min']];
  g.font='500 10px Georgia';rows.forEach(([a,b],i)=>{g.fillStyle='#8f846e';g.fillText(a,150,74+i*15);g.fillStyle='#fff';g.textAlign='right';g.fillText(String(b),300,74+i*15);g.textAlign='left'});
  if(c.stats.best){g.fillStyle='#8f846e';g.fillText('Best find',150,158);g.fillStyle=RCOL[c.stats.best.rar]||'#fff';g.font='700 10px Cinzel,Georgia';g.fillText(c.stats.best.name,150,170)}
  g.fillStyle='rgba(212,174,102,.5)';g.font='700 8px Cinzel';g.textAlign='right';g.fillText('WILDHEART',308,170);
  $('bragTxt').textContent=bragText(c);$('ovBrag').classList.add('on')}
