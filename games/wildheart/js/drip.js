'use strict';
/* ============ Wildheart drip: cosmetic wardrobe (dyes, hats, capes, auras, trails), per hero in P.cos ============
   P.cos = { own:[ids unlocked], dye:{armor,helm,gloves,boots,cape: dye id}, hat, cape, aura, trail, nw:count unseen }
   Cosmetic only: nothing here touches stats. Old saves without `cos` get one in dripInit(). */
RCOL.drip='#ec8ee4';RARW.drip=1;
const DRIP_DIFFN=['Normal','Veteran','Nightmare','Hell'];
const DRIP_SLOTS=['armor','helm','gloves','boots','cape'],DRIP_SLOTN={armor:'Armor',helm:'Helm / hat',gloves:'Gloves',boots:'Boots',cape:'Cape'};
const DRIP_KN={dye:'dye',hat:'hat',cape:'cape',aura:'aura',trail:'trail'};
// how: 'free' | {boss:id, diff?} | {lvl, hc?} | {depth} | 'pat' (rare pattern drop) | {shop:price}
const DRIP=[
 // ---- dyes ----
 {id:'dy_crimson',k:'dye',n:'Crimson',c:'#a82828',how:'free'},{id:'dy_ember',k:'dye',n:'Ember',c:'#c4621e',how:'free'},
 {id:'dy_mustard',k:'dye',n:'Mustard',c:'#c49a2e',how:'free'},{id:'dy_moss',k:'dye',n:'Moss',c:'#5f7d2c',how:'free'},
 {id:'dy_forest',k:'dye',n:'Forest',c:'#2f5a34',how:'free'},{id:'dy_teal',k:'dye',n:'Teal',c:'#2a7c78',how:'free'},
 {id:'dy_sky',k:'dye',n:'Sky',c:'#4a7cb8',how:'free'},{id:'dy_royal',k:'dye',n:'Royal Blue',c:'#3a3e9c',how:'free'},
 {id:'dy_plum',k:'dye',n:'Plum',c:'#6a2e7a',how:'free'},{id:'dy_rose',k:'dye',n:'Rose',c:'#b8607a',how:'free'},
 {id:'dy_umber',k:'dye',n:'Umber',c:'#6a4628',how:'free'},{id:'dy_charcoal',k:'dye',n:'Charcoal',c:'#3a3a40',how:'free'},
 {id:'dy_ivory',k:'dye',n:'Ivory',c:'#d8d0b8',how:'free'},
 {id:'dy_bone',k:'dye',n:'Bone White',c:'#efe6cc',how:{boss:'boneking'}},{id:'dy_frost',k:'dye',n:'Frost',c:'#a8e4ff',how:{boss:'hrimgar'}},
 {id:'dy_jade',k:'dye',n:'Jade',c:'#2fc08a',how:{boss:'ssaroth'}},{id:'dy_infernal',k:'dye',n:'Infernal',c:'#ff5a1a',how:{boss:'belzarak'}},
 {id:'dy_gold',k:'dye',n:'Gold',c:'#e8c04a',how:{lvl:30}},{id:'dy_void',k:'dye',n:'Void',c:'#1c1228',how:{depth:61},rare:1},
 {id:'dy_blood',k:'dye',n:'Blood',c:'#7a0a10',how:{lvl:20,hc:1},rare:1},{id:'dy_midnight',k:'dye',n:'Midnight',c:'#18203e',how:'pat',rare:1},
 {id:'dy_silver',k:'dye',n:'Silver',c:'#c8ccd6',how:{shop:8000}},
 // ---- hats ----
 {id:'h_hood',k:'hat',n:"Traveler's Hood",c:'#5a4a3a',dy:1,how:'free'},{id:'h_beanie',k:'hat',n:'Woolen Cap',c:'#8a3a2a',dy:1,how:'free'},
 {id:'h_brim',k:'hat',n:'Wide-Brim Hat',c:'#6a5038',dy:1,how:'free'},
 {id:'h_horns',k:'hat',n:'Gorehorn Horns',c:'#e8dcc0',how:{boss:'gorehorn'}},{id:'h_bonemask',k:'hat',n:"Varkhul's Bone Mask",c:'#f6eedc',how:{boss:'boneking'}},
 {id:'h_frost',k:'hat',n:'Frost Crown',c:'#bfefff',how:{boss:'hrimgar'}},{id:'h_cowl',k:'hat',n:'Serpent Cowl',c:'#3a7a3a',how:{boss:'ssaroth'}},
 {id:'h_infernal',k:'hat',n:'Infernal Horns',c:'#6a1410',how:{boss:'belzarak'}},{id:'h_toad',k:'hat',n:'Toadstool Cap',c:'#e0342a',how:{boss:'toad'}},
 {id:'h_laurel',k:'hat',n:'Laurel Wreath',c:'#d8b84a',over:1,how:{lvl:20}},{id:'h_halo',k:'hat',n:'Halo of the Hells',c:'#ffe9a0',over:1,how:{boss:'belzarak',diff:3},rare:1},
 {id:'h_wolf',k:'hat',n:'Wolf Pelt Hood',c:'#8a8a8e',how:'pat',rare:1},{id:'h_antler',k:'hat',n:'Antler Crown',c:'#e8dcc0',how:'pat',rare:1},
 {id:'h_wizard',k:'hat',n:'Wizard Hat',c:'#3a3a8a',dy:1,how:{shop:3000}},{id:'h_jester',k:'hat',n:'Jester Cap',c:'#a82828',dy:1,how:{shop:3000}},
 {id:'h_cavalier',k:'hat',n:'Plumed Cavalier',c:'#3a2a4a',dy:1,how:{shop:12000}},
 // ---- capes ----
 {id:'c_cloak',k:'cape',n:'Cloak',c:'#4a3a2c',dy:1,how:'free'},{id:'c_tattered',k:'cape',n:'Tattered Cloak',c:'#3e3a34',dy:1,how:'free'},
 {id:'c_silk',k:'cape',n:'Spider-Silk Cape',c:'#f4f0f8',how:{boss:'brood'}},{id:'c_fur',k:'cape',n:'Fur Mantle',c:'#5a4636',dy:1,how:{boss:'rimehorn'}},
 {id:'c_leaf',k:'cape',n:'Leaf Cape',c:'#3a6a2a',dy:1,how:{boss:'thornking'}},{id:'c_flame',k:'cape',n:'Ashen Flame Cape',c:'#2a0e08',how:{boss:'ashlord'}},
 {id:'c_wings',k:'cape',n:'Bone Wings',c:'#e8e0c8',how:{boss:'belzarak',diff:2},rare:1},{id:'c_shadow',k:'cape',n:'Shadow Cape',c:'#2a1838',how:{depth:75},rare:1},
 {id:'c_feather',k:'cape',n:'Raven Feather Cape',c:'#2a2a34',dy:1,how:'pat',rare:1},{id:'c_royal',k:'cape',n:'Royal Cape',c:'#8a1420',dy:1,how:{shop:30000}},
 // ---- auras ----
 {id:'a_frost',k:'aura',n:'Frost Aura',how:{boss:'hrimgar'}},{id:'a_ember',k:'aura',n:'Ember Aura',how:{boss:'belzarak'}},
 {id:'a_holy',k:'aura',n:'Holy Light',how:{boss:'belzarak',diff:3},rare:1},{id:'a_starlight',k:'aura',n:'Starlight',how:{lvl:50},rare:1},
 {id:'a_void',k:'aura',n:'Void Aura',how:{depth:100},rare:1},{id:'a_blood',k:'aura',n:'Blood Aura',how:{lvl:20,hc:1},rare:1},
 {id:'a_firefly',k:'aura',n:'Fireflies',how:'pat',rare:1},{id:'a_runic',k:'aura',n:'Runic Circle',how:{shop:60000}},
 // ---- trails ----
 {id:'t_sparkle',k:'trail',n:'Gold Sparkles',how:{lvl:10}},{id:'t_snow',k:'trail',n:'Snowfall',how:{boss:'frostbrood'}},
 {id:'t_leaves',k:'trail',n:'Falling Leaves',how:{boss:'mirelord'}},{id:'t_ember',k:'trail',n:'Embers',how:{boss:'kargoth'}},
 {id:'t_petals',k:'trail',n:'Rose Petals',how:{shop:15000}},{id:'t_feathers',k:'trail',n:'Raven Feathers',how:'pat',rare:1},
 {id:'t_mist',k:'trail',n:'Plague Mist',how:'pat',rare:1},
];
const DRIPI={};for(const d of DRIP)DRIPI[d.id]=d;

/* ---------- ownership and unlocks ---------- */
const dripFree=d=>d.how==='free';
function dripOwn(id,c){c=c||P;const d=DRIPI[id];return !!d&&(dripFree(d)||!!(c&&c.cos&&c.cos.own&&c.cos.own.includes(id)))}
function dripBossDepth(id){for(let a=0;a<ACTS.length;a++){const A=ACTS[a];if(A.bosses&&A.bosses[0]===id)return a*15+5;if(A.bosses&&A.bosses[1]===id)return a*15+10;if(A.actBoss===id)return a*15+15}return 0}
function dripBossName(id){const b=BOSSDEF[id];return b?b.n:id}
function dripHow(d){const h=d.how;if(h==='free')return'Free';if(h==='pat')return'Rare pattern drop';
  if(h.shop)return h.shop.toLocaleString()+' gold in the Shop';
  if(h.boss)return`Slay ${dripBossName(h.boss)}${h.boss==='toad'?' in the Bramble Court':''}${h.diff!=null?' on '+DRIP_DIFFN[h.diff]:''}`;
  if(h.lvl)return`Reach level ${h.lvl}${h.hc?' as a Hardcore hero':''}`;
  if(h.depth)return h.depth===61?'Enter the endless Abyss':`Reach Abyss floor ${h.depth}`;return''}
function dripMet(h,ev,retro){if(!h||typeof h!=='object'||h.shop)return false;
  if(h.boss){if(h.diff!=null&&(P.diff||0)<h.diff)return false;if(ev&&ev.boss===h.boss)return true;
    if(retro&&h.diff==null){const d=dripBossDepth(h.boss);return d>0&&(P.deepest||0)>d}return false}
  if(h.lvl)return P.lvl>=h.lvl&&(!h.hc||!!P.hc);
  if(h.depth)return (P.deepest||0)>=h.depth||(!retro&&!!G&&!G.town&&G.depth>=h.depth);return false}
function dripUnlock(id,quiet){if(!P||!P.cos||dripOwn(id))return false;const d=DRIPI[id];P.cos.own.push(id);P.cos.nw=(P.cos.nw||0)+1;
  if(!quiet){msg(`Wardrobe unlocked: ${d.n} (${DRIP_KN[d.k]})`,'c-drip');SFX('shrine');burst(P.x,P.y,24,'rgba(240,150,230,.9)',1.2,110,1.2,true,1.1);if(d.rare)hubEvent('drip',{n:d.n,k:d.k})}
  dripGlow();return true}
function dripCheck(ev,retro){if(!P||!P.cos)return 0;let n=0;for(const d of DRIP)if(!dripOwn(d.id)&&dripMet(d.how,ev,retro)&&dripUnlock(d.id,retro))n++;if(n&&!retro)renderWard();return n}
function dripHub(k,d){try{if(!P||!P.cos)return;if(k==='boss')dripCheck({boss:d.id});else if(k==='level'||k==='floor')dripCheck()}catch(e){console.error('drip',e)}}
function dripGlow(){const b=$('bW');if(b&&P&&P.cos)b.classList.toggle('glow',(P.cos.nw||0)>0)}
function dripInit(){const c=P.cos=(P.cos&&typeof P.cos==='object')?P.cos:{};c.own=Array.isArray(c.own)?c.own.filter(id=>DRIPI[id]):[];
  c.dye=(c.dye&&typeof c.dye==='object')?c.dye:{};for(const s in c.dye)if(!DRIPI[c.dye[s]]||!dripOwn(c.dye[s]))delete c.dye[s];
  for(const s of['hat','cape','aura','trail'])if(c[s]!=null&&!(s==='hat'&&c[s]==='bare')&&!dripOwn(c[s]))c[s]=null;
  const n=dripCheck(null,true);if(n)msg(`Your past deeds earned ${n} wardrobe piece${n>1?'s':''}. Open Drip to try ${n>1?'them':'it'} on.`,'c-drip');dripGlow()}

/* ---------- look ---------- */
function dripLook(eq,cos){const o=lookOf(eq||{});if(!cos)return o;const dy=cos.dye||{},col=s=>{const d=DRIPI[dy[s]];return d&&d.k==='dye'?d.c:null};
  if(o.armor&&col('armor'))o.armor=Object.assign({},o.armor,{c:col('armor')});
  if(o.gloves&&col('gloves'))o.gloves=col('gloves');if(o.boots&&col('boots'))o.boots=col('boots');
  const h=DRIPI[cos.hat];
  if(cos.hat==='bare')delete o.helm;
  else if(h&&h.k==='hat'){if(h.over){delete o.helm;o.over=h.id}else o.helm={v:h.id,c:(h.dy&&col('helm'))||h.c}}
  else if(o.helm&&col('helm'))o.helm=Object.assign({},o.helm,{c:col('helm')});
  const cp=DRIPI[cos.cape];if(cp&&cp.k==='cape')o.cape={v:cp.id,c:(cp.dy&&col('cape'))||cp.c};
  return o}

/* ---------- hats (drawn by drawHelm in place of the helm; head centre is about (1.5,-51), facing +x) ---------- */
function dripHood(c){const lt=shade(c,1.2),dk=shade(c,.4);
  PG([-8,-42,-8.5,-54,-4,-61,2,-62.5,7.5,-59,9.5,-52,6.5,-56,0,-56.5,-3.5,-48,-3,-41],lt,dk);PG([-8.5,-54,-13,-48,-8,-46],dk,shade(c,.25));L([6.5,-56,9.5,-52],1,shade(c,.3))}
function dripHorn(x0,y0,cx,cy,x1,y1,w,c,tip){Qc(x0,y0,cx,cy,x1,y1,w,c);E(x1,y1,w*.45,w*.45,tip)}
const DRIP_HATS={
 h_hood:c=>dripHood(c),
 h_beanie:c=>{E(1,-57,7.2,4.8,shade(c,1.2),shade(c,.45));L([-6,-54.5,8.2,-54.5],2.6,shade(c,.7));E(-1,-62.5,2.6,2.6,'#f0e8d8','#a89c88')},
 h_brim:c=>{E(1.5,-55.5,13,3.2,shade(c,1.1),shade(c,.4));PG([-4.5,-56,-4,-63,1.5,-65.5,7,-63,7.5,-56],shade(c,1.25),shade(c,.45));L([-4.3,-57.5,7.3,-57.5],1.6,'#2a1e14')},
 h_wizard:c=>{E(1.5,-55.5,11,2.8,shade(c,1.1),shade(c,.35));PG([-5,-56,8,-56,3,-66,-3,-73,-9,-78,-5,-68],shade(c,1.25),shade(c,.4));
   E(1,-61,1.2,1.2,'#ffe58a');E(-2.5,-67,1,1,'#ffe58a');E(4,-58.5,.9,.9,'#ffe58a');GL(-9,-78,5,'rgba(255,230,140,.6)')},
 h_jester:c=>{const g2='#e8c04a';PG([-5,-56,1,-58,-7,-65,-14,-61],shade(c,1.2),shade(c,.4));PG([1,-58,8,-56,14,-64,7,-66],shade(g2,1.1),shade(g2,.45));PG([-2,-58,4,-58,2,-69,-1,-70],shade(c,1.1),shade(c,.4));
   E(1.5,-56,7,2.6,'#2a2030','#0e0a10');for(const[x,y]of[[-14,-61],[14,-64],[-1,-70]]){E(x,y,1.8,1.8,'#ffe58a','#a07810');GL(x,y,4,'rgba(255,220,120,.5)')}},
 h_cavalier:c=>{Qc(-2,-62,-14,-71,-21,-58,3.2,'#f2ece0');Qc(-2,-62,-13,-68,-19,-59,1,'#c8bca8');E(1.5,-55.5,11,3,shade(c,1.1),shade(c,.35));
   PG([-4.5,-56,-3.5,-62,6.5,-63,7.5,-56],shade(c,1.25),shade(c,.4));L([-4.3,-57.5,7.3,-57.5],1.6,'#d8b050')},
 h_horns:()=>{PG([-5.5,-52,-4,-58,2,-60,7.5,-56,7.5,-52],'#5a4030','#2a1a10');dripHorn(-3,-57,-14,-58,-12,-71,3.4,'#e8dcc0','#4a3a2a');dripHorn(6,-58,16,-58,15,-71,3.4,'#f0e6cc','#4a3a2a')},
 h_bonemask:()=>{dripHorn(-4,-58,-8,-61,-7,-66,2,'#e8e0c8','#8a8270');dripHorn(6,-58,10,-61,9,-66,2,'#e8e0c8','#8a8270');E(1.5,-52,7.2,8,'#f6eedc','#9a927c');
   E(-.5,-53,1.9,2.2,'#140806');E(4.4,-53,1.9,2.2,'#140806');E(2,-49.5,.8,1,'#140806');L([-1,-46.5,5.5,-46.5],1.2,'#7a7262');E(4.4,-53,.7,.7,'#ff5a2a');GL(4.4,-53,5,'rgba(255,90,40,.7)')},
 h_frost:()=>{L([-5.5,-55,8,-55],2.2,'#8ad0f0');[-4,-.5,3,6.5].forEach((x,k)=>PG([x-1.7,-55,x,-55-(k%2?9:6),x+1.7,-55],'#effcff','#5aa8d8'));GL(1,-59,14,'rgba(150,220,255,.6)')},
 h_cowl:c=>{dripHood(c);for(const[x,y]of[[-6,-50],[-4,-56],[0,-60],[-6,-44]])E(x,y,1.4,1,'rgba(160,230,120,.45)');E(1,-63,5,3,'#4a9a3a','#1a4a1a');E(5,-63.5,1,1,'#ffe040');L([6,-62,9,-61.5],.6,'#e02a2a')},
 h_infernal:()=>{dripHorn(-1,-57,-8,-62,-4,-72,3.2,'#6a1410','#ffb040');dripHorn(5,-58,12,-63,10,-73,3.2,'#7a1812','#ffb040');GL(-4,-72,7,'rgba(255,120,30,.8)');GL(10,-73,7,'rgba(255,120,30,.8)')},
 h_toad:()=>{E(1.5,-55.5,9.5,2.2,'#f0e0c8','#a89070');E(1.5,-58,10.5,6,'#e0342a','#7a1010');for(const[x,y,r]of[[-3,-60,1.6],[3,-62,1.8],[7,-58.5,1.3],[-6.5,-57,1.1]])E(x,y,r,r*.75,'#fff')},
 h_wolf:()=>{L([-7,-53,-10,-38],3.4,'#5a5a60');E(0,-56,8.5,6,'#8a8a8e','#3a3a40');PG([-4,-60,-2,-66,1,-61],'#7a7a80','#3a3a40');PG([1,-61,4,-67,6,-61],'#7a7a80','#3a3a40');
   E(8.5,-54,4.2,2.6,'#9a9aa0','#4a4a50');E(12,-54.5,1,.9,'#111');E(5,-57.5,.9,.7,'#ffd040');L([6,-52,11,-52],.8,'#fff')},
 h_antler:c=>{drawAntlers(c);L([-5.5,-55,8,-55],2,'#d8b050');E(1.5,-55,1.2,1.2,'#5ae08a');GL(1.5,-55,5,'rgba(90,230,140,.6)')},
};
function drawDripHat(h){const f=DRIP_HATS[h.v];if(f)f(h.c||'#666')}
// hats worn over a bare head, drawn after the body
const DRIP_OVER={
 h_halo:()=>{C.beginPath();C.ellipse(1.5,-67,7.5,2.4,0,0,6.283);C.lineWidth=2;C.strokeStyle=FLASH?'#fff':'#ffe9a0';C.stroke();GL(1.5,-67,16,'rgba(255,230,140,.75)')},
 h_laurel:()=>{for(let k=0;k<9;k++){const a=Math.PI*(.95+k*.14),x=1.5+Math.cos(a)*7,y=-56+Math.sin(a)*2.6;E(x,y-1,2.2,1.1,k%2?'#d8b84a':'#b0942a','#6a5a1a')}
   for(let k=0;k<4;k++){const a=Math.PI*(.15-k*.14),x=1.5+Math.cos(a)*7,y=-56+Math.sin(a)*2.6;E(x,y-1,2,1,'#d8b84a','#6a5a1a')}},
};

/* ---------- capes (drawn behind the body) ---------- */
const DRIP_BOB={druid:[11,1.6,.6,2],barb:[10,1.8,.7,2],rogue:[13,1.3,.5,2.2],mage:[9,1.3,.7,2],necro:[10,1.4,.6,2]};
function dripCapeShape(f,len){const h=len||-3;return[-10,-47,5,-46,3,h-4,-8,h+1,-17+f*.6,h+.5,-25+f,h-2]}
const DRIP_CAPES={
 c_cloak:(c,f)=>{PG(dripCapeShape(f),shade(c,1.2),shade(c,.35));L([-9,-46,5,-46],2.2,shade(c,.6))},
 c_tattered:(c,f)=>{PG([-10,-47,5,-46,3,-10,0,-5,-3,-9,-6,-3,-9,-8,-13,-2,-17+f,-7,-21+f,-2,-25+f,-7],shade(c,1.15),shade(c,.3));L([-9,-46,5,-46],2,shade(c,.55))},
 c_fur:(c,f)=>{PG([-12,-49,6,-48,4,-20,-9,-17,-21+f,-22],shade(c,1.2),shade(c,.35));for(let k=0;k<6;k++)E(-10+k*3,-47+(k%2),3,2.4,'#e8e0d0','#8a8070')},
 c_silk:(c,f)=>{C.save();C.globalAlpha*=.78;PG(dripCapeShape(f,-2),'#fbf8ff','#a8a0b8');C.restore();for(let k=0;k<4;k++)L([-3,-44,-5-k*4+f*k*.2,-3],.6,'rgba(120,110,140,.6)');Qc(-12,-24,-7,-21,-2,-24,.6,'rgba(120,110,140,.6)');GL(-6,-26,14,'rgba(230,220,255,.25)')},
 c_leaf:(c,f)=>{PG(dripCapeShape(f),shade(c,1.2),shade(c,.35));for(let k=0;k<7;k++){const x=2-k*3.8+(k>3?f*.6:0),y=-5+(k%2)*2.5-(k>5?2:0);E(x,y,2.4,1.4,k%2?'#6aaa3a':'#8ab84a','#2a4a1a')}L([-9,-46,5,-46],2,'#5a3a1a')},
 c_royal:(c,f)=>{PG([-10,-47,6,-47,4,-5,-10,-1,-26+f,-3],shade(c,1.25),shade(c,.3));L([4,-5,-10,-1,-26+f,-3],3,'#f4f0e8');for(const x of[1,-6,-13,-20])E(x,-3.2,.7,.9,'#111');L([-10,-47,6,-47],3,'#f4f0e8');E(5,-46,1.6,1.6,'#e8c04a','#8a6a10')},
 c_flame:(c,f,t)=>{PG(dripCapeShape(f,-10),'#4a1a0e','#120402');const fl=Math.sin(t*14)*1.5;
   for(let k=0;k<6;k++){const x=1-k*4.4+(k>2?f*.5:0),y=-13+k*.2;PG([x-2.2,y,x+(k%2?1:-1)*fl*.6,y+7+(k%2?2:0)+fl,x+2.2,y],'rgba(255,150,40,.95)','rgba(200,40,10,.9)')}
   L([-9,-46,5,-46],2,'#ff7a2a');GL(-6,-10,16,'rgba(255,110,30,.55)')},
 c_shadow:(c,f,t)=>{C.save();C.globalAlpha*=.88;PG([-10,-47,5,-46,3,-10,-2,-4,-6,-9,-10,-2,-15+f,-8,-20+f,-2,-26+f,-7],'#3a2450','#06020a');C.restore();
   for(let k=0;k<3;k++)GL(-4-k*5,-4-((t*20+k*7)%14),5,'rgba(150,80,230,.45)');GL(-6,-24,18,'rgba(130,70,210,.3)')},
 c_wings:(c,f,t)=>{const a=Math.sin(t*2)*2;for(const s of[1,.8]){const y0=-42,ex=-28*s,ey=-56-a*s;
     PG([-3,y0,-14*s,-58-a*s,ex,ey,-26*s,-38,-18*s,-30,-10*s,-34],'rgba(90,70,110,.45)','rgba(30,20,40,.35)');
     L([-3,y0,-14*s,-58-a*s,ex,ey],2.4,'#e8e0c8');L([-14*s,-58-a*s,-26*s,-38],1.6,'#dcd4bc');L([-14*s,-58-a*s,-18*s,-30],1.4,'#dcd4bc');E(ex,ey,1.6,1.6,'#f0e8d0')}},
 c_feather:(c,f)=>{PG(dripCapeShape(f),shade(c,1.1),shade(c,.3));for(let y=-42;y<-4;y+=6)for(let x=3;x>-24;x-=4){const xx=x+(y>-20?f*(y+20)/-20*-.5:0);if(xx<-10-(y+47)*.33)continue;E(xx,y,2.2,3.6,shade(c,1.35),shade(c,.4))}L([-9,-46,5,-46],2,'#111')},
};
function dripCape(k,cape,t,mv){const B=DRIP_BOB[k]||[10,1.5,.6,2],bob=mv?Math.abs(Math.cos(t*B[0]))*B[1]:Math.sin(t*B[3])*B[2],f=Math.sin(t*(mv?10:2))*(mv?2.5:.8),dr=DRIP_CAPES[cape.v];
  if(!dr)return;C.save();C.translate(k==='rogue'&&mv?1.2:0,-bob);try{dr(cape.c||'#444',f,t)}catch(e){console.error('cape',e)}C.restore()}
for(const k of['druid','barb','rogue','mage','necro']){const f0=SPR[k];if(!f0)continue;
  SPR[k]=function(t,mv,sw,ex){const lk=k==='druid'?ex:(ex&&ex.lk);if(lk&&lk.cape)dripCape(k,lk.cape,t,mv);const r=f0.call(this,t,mv,sw,ex);if(lk&&lk.over&&DRIP_OVER[lk.over])DRIP_OVER[lk.over]();return r}}

/* ---------- auras (live, under the hero) ---------- */
function dripRing(sx,sy,r,c,w){C.save();C.translate(sx,sy);C.scale(1,.38);C.beginPath();C.arc(0,0,r,0,6.283);C.lineWidth=w||1.5;C.strokeStyle=c;C.stroke();C.restore()}
function dripDisc(sx,sy,r,c){C.save();C.translate(sx,sy);C.scale(1,.38);C.beginPath();C.arc(0,0,r,0,6.283);C.fillStyle=c;C.fill();C.restore()}
const GP=(x,y,r,c)=>GLOWS.push({x,y,r,c});
const DRIP_AURAS={
 a_frost:(x,y,t)=>{dripRing(x,y,18,'rgba(170,225,255,.55)',1.4);GP(x,y-6,34,'rgba(140,210,255,.26)');for(let k=0;k<3;k++){const a=t*2+k*2.09;GP(x+Math.cos(a)*17,y+Math.sin(a)*6.5-4,5,'rgba(225,248,255,.9)')}},
 a_ember:(x,y,t)=>{const fl=.8+.2*Math.sin(t*13);GP(x,y-8,30*fl,'rgba(255,120,30,.28)');for(let k=0;k<4;k++){const ph=(t*.8+k/4)%1;GP(x+Math.sin(k*2.3+t*1.5)*11,y-4-ph*36,3.5,`rgba(255,160,60,${.9*(1-ph)})`)}},
 a_holy:(x,y,t)=>{const p=.5+.5*Math.sin(t*2);dripRing(x,y,20,`rgba(255,225,140,${.5+.3*p})`,2);
   C.save();C.globalCompositeOperation='lighter';const lg=C.createLinearGradient(0,y,0,y-80);lg.addColorStop(0,`rgba(255,230,150,${.16+.06*p})`);lg.addColorStop(1,'rgba(255,230,150,0)');C.fillStyle=lg;C.fillRect(x-11,y-80,22,80);C.restore();
   GP(x,y-10,40,`rgba(255,220,130,${.2+.08*p})`)},
 a_starlight:(x,y,t)=>{GP(x,y-14,30,'rgba(130,150,255,.18)');for(let k=0;k<6;k++){const a=t*.45+k*1.047,tw=.5+.5*Math.sin(t*4+k*2.1);GP(x+Math.cos(a)*19,y-22+Math.sin(a*1.7+k)*16,2.5+3*tw,`rgba(255,255,255,${.35+.6*tw})`)}},
 a_void:(x,y,t)=>{dripDisc(x,y,20,'rgba(30,6,50,.45)');dripRing(x,y,20,'rgba(170,90,255,.5)',1.2);GP(x,y-8,30,'rgba(140,60,230,.22)');for(let k=0;k<4;k++){const ph=(t*.6+k/4)%1;GP(x+Math.sin(k*2.3+t)*12,y-ph*40,4,`rgba(180,100,255,${.8*(1-ph)})`)}},
 a_blood:(x,y,t)=>{const p=.5+.5*Math.sin(t*3);dripDisc(x,y,17+3*p,'rgba(90,0,6,.35)');GP(x,y-8,30+6*p,`rgba(255,30,30,${.16+.12*p})`)},
 a_firefly:(x,y,t)=>{for(let k=0;k<6;k++){const a=.5+.5*Math.sin(t*5+k*3);GP(x+Math.sin(t*1.3+k*1.7)*20,y-16+Math.sin(t*1.9+k*2.3)*12,3+2*a,`rgba(220,255,120,${.35+.55*a})`)}},
 a_runic:(x,y,t)=>{dripRing(x,y,21,'rgba(150,200,255,.5)',1.2);dripRing(x,y,15,'rgba(150,200,255,.35)',1);for(let k=0;k<8;k++){const a=t*.8+k*.785;GP(x+Math.cos(a)*18,y+Math.sin(a)*6.8,3.2,'rgba(160,210,255,.85)')}GP(x,y-4,26,'rgba(120,170,255,.15)')},
};
function dripAura(sx,sy,t,cos){cos=cos||(P&&P.cos);if(!cos||!cos.aura)return;const f=DRIP_AURAS[cos.aura];if(f)try{f(sx,sy,t)}catch(e){console.error('aura',e)}}

/* ---------- trails (particles while walking) ---------- */
const DRIP_TRAILS={
 t_sparkle:()=>({z:rf(8,30),vz:4,g:0,l:.6,c:'rgba(255,230,140,.95)',s:1,add:true}),
 t_snow:()=>({z:rf(14,30),vz:3,g:4,l:1,c:'rgba(225,242,255,.95)',s:1.3,add:true}),
 t_ember:()=>({z:rf(4,16),vz:rf(20,40),g:0,l:.7,c:'rgba(255,140,40,.95)',s:1.4,add:true}),
 t_leaves:()=>({z:rf(10,26),vz:5,g:20,l:1.1,c:rnd()<.5?'#6a9a3a':'#b08a2a',s:2}),
 t_petals:()=>({z:rf(10,26),vz:5,g:18,l:1.1,c:rnd()<.5?'#f0a0c0':'#e86a9a',s:1.9}),
 t_feathers:()=>({z:rf(12,28),vz:4,g:14,l:1.2,c:rnd()<.7?'#1a1a22':'#3a3a4e',s:2.2}),
 t_mist:()=>({z:rf(2,8),vz:6,g:0,l:1.2,c:'rgba(120,200,80,.35)',s:4}),
};
let dripAcc=0;
function dripTick(dt){if(!P||!P.cos||!P.cos.trail||!P.walking||!G)return;const f=DRIP_TRAILS[P.cos.trail];if(!f)return;dripAcc+=dt;
  while(dripAcc>.05){dripAcc-=.05;const p=f();G.fx.push(Object.assign({x:P.x+rf(-.15,.15),y:P.y+rf(-.15,.15),vx:rf(-.15,.15),vy:rf(-.15,.15),ml:p.l},p))}}

/* ---------- rare pattern drops ---------- */
function dripDrop(m){if(!P||!P.cos||!G)return;const ch=m.kind==='B'?.2:m.kind==='u'?.04:m.kind==='c'?.02:.002;if(rnd()>=ch)return;
  const pool=DRIP.filter(d=>d.how==='pat'&&!dripOwn(d.id)&&!G.items.some(gi=>gi.item&&gi.item.pat===d.id));if(!pool.length)return;
  const d=pool[Math.floor(rnd()*pool.length)];dropItem(m.x,m.y,{t:'pattern',name:'Pattern: '+d.n,rar:'drip',pat:d.id,base:'',mods:[]});
  SFX('rare');burst(m.x,m.y,18,'rgba(240,150,230,.9)',1,100,1,true,1)}
function dripLearn(it){const d=DRIPI[it.pat];if(!d)return;if(dripOwn(d.id)){const g=500+50*(P.lvl||1);P.gold+=g;msg(`You already know the ${d.n}. The pattern sells for ${g} gold.`);hud();return}
  dripUnlock(d.id);save()}
function dripTip(it){const d=DRIPI[it.pat];return`<div class="nm" style="color:${RCOL.drip}">${esc(it.name)}</div><div>Wardrobe pattern: ${d?DRIP_KN[d.k]:''}</div><div class="dim">Pick it up to add it to this hero's wardrobe. Open Drip to wear it.</div>`}

/* ---------- Wardrobe panel ---------- */
const WARD={tab:'hat',slot:'armor',info:''};
const WTABS=[['hat','Hats'],['cape','Capes'],['dye','Dyes'],['aura','Auras'],['trail','Trails'],['shop','Shop']];
const WNONE={hat:"Gear's helm",cape:'No cape',aura:'No aura',trail:'No trail'};
let wardRAF=0;
function dripName(k,id){if(k==='hat'&&id==='bare')return'Bare head';const d=DRIPI[id];return d?d.n:WNONE[k]}
function renderWard(){if(typeof P==='undefined'||!P||!P.cos||!$('pWard')||!isOpen('pWard'))return;const c=P.cos,own=DRIP.filter(d=>dripOwn(d.id)).length;
  let h=`<div class="wtop"><canvas id="wardCv" width="300" height="260"></canvas><div class="wnow">`+['hat','cape','aura','trail'].map(k=>`<div><span class="dim">${WTABS.find(x=>x[0]===k)[1].replace(/s$/,'')}</span> ${esc(dripName(k,c[k]))}</div>`).join('')+
    `<div class="dim" style="margin-top:6px">${own} of ${DRIP.length} pieces</div></div></div><div class="wtabs">`+WTABS.map(([k,n])=>`<button data-wtab="${k}" class="${WARD.tab===k?'on':''}">${n}</button>`).join('')+'</div>';
  const chip=(d,on)=>{const ow=dripOwn(d.id);return`<button class="wchip${on?' on':''}${ow?'':' lock'}" data-wpick="${d.id}">${d.k==='dye'?`<i style="background:${d.c}"></i>`:''}<b>${esc(d.n)}</b><small>${on?'Wearing':ow?(dripFree(d)?'Free':'Unlocked'):'🔒 '+esc(dripHow(d))}</small></button>`};
  const T=WARD.tab;
  if(T==='dye'){h+=`<div class="wslots">`+DRIP_SLOTS.map(s=>`<button data-wslot="${s}" class="${WARD.slot===s?'on':''}">${DRIP_SLOTN[s]}</button>`).join('')+'</div>';
    const cur=c.dye[WARD.slot];h+=`<div class="wsw"><button class="${!cur?'on':''}" data-wnone="dye" title="Natural">✕</button>`+DRIP.filter(d=>d.k==='dye').map(d=>`<button class="${cur===d.id?'on':''}${dripOwn(d.id)?'':' lock'}" data-wpick="${d.id}" style="background:${d.c}" title="${esc(d.n)}">${dripOwn(d.id)?'':'🔒'}</button>`).join('')+'</div>';
    h+=`<p class="hint">${WARD.info?esc(WARD.info):`${DRIP_SLOTN[WARD.slot]}: ${esc(cur?DRIPI[cur].n:'natural color')}. Dyes color the gear you wear${WARD.slot==='cape'||WARD.slot==='helm'?'; special capes and hats keep their own colors':''}.`}</p>`}
  else if(T==='shop'){h+=`<p class="hint" style="margin-top:2px">Tailored by Maren's cousin. Cosmetic only. Gold: <b class="c-unique">${P.gold.toLocaleString()}</b></p>`;
    for(const d of DRIP.filter(d=>d.how&&d.how.shop)){const ow=dripOwn(d.id),pr=d.how.shop;h+=`<div class="smrow"><span><b style="color:${RCOL.drip}">${esc(d.n)}</b><small>${DRIP_KN[d.k][0].toUpperCase()+DRIP_KN[d.k].slice(1)}</small></span>${ow?'<span class="dim">Owned</span>':`<button data-wbuy="${d.id}" ${P.gold<pr?'disabled':''}>${pr.toLocaleString()}g</button>`}</div>`}}
  else{h+=`<div class="wlist"><button class="wchip${c[T]==null?' on':''}" data-wnone="${T}"><b>${WNONE[T]}</b><small>${c[T]==null?'Wearing':'Default'}</small></button>`;
    if(T==='hat')h+=`<button class="wchip${c.hat==='bare'?' on':''}" data-wbare="1"><b>Bare head</b><small>${c.hat==='bare'?'Wearing':'Hide your helm'}</small></button>`;
    const L0=DRIP.filter(d=>d.k===T);h+=L0.filter(d=>dripOwn(d.id)).concat(L0.filter(d=>!dripOwn(d.id))).map(d=>chip(d,c[T]===d.id)).join('')+'</div>';
    if(WARD.info)h+=`<p class="hint">${esc(WARD.info)}</p>`;
    if(T==='hat'||T==='cape')h+=`<p class="hint">Hats and capes are looks only; your gear's stats don't change.${CLS().id==='druid'&&P.form==='bear'?' Bear form shows auras and trails only.':''}</p>`}
  $('wardBody').innerHTML=h;if(!wardRAF)wardRAF=requestAnimationFrame(dripPreview)}
const WP=[];
function dripPreview(){wardRAF=0;if(!P||!$('pWard')||!isOpen('pWard')){WP.length=0;return}wardRAF=requestAnimationFrame(dripPreview);const cv=$('wardCv');if(!cv)return;
  const g=cv.getContext('2d'),t=performance.now()/1000,x=75,y=112,s=1.45,mv=(t%7)<3.5,cl=CLASSES[P.cls]||CLASSES.druid,nm=cl.id==='druid'?'druid':cl.sprite,lk=dripLook(P.equip,P.cos);
  g.setTransform(1,0,0,1,0,0);g.clearRect(0,0,cv.width,cv.height);g.setTransform(2,0,0,2,0,0);
  const bg=g.createRadialGradient(x,y-40,4,x,y-40,90);bg.addColorStop(0,'rgba(90,64,36,.55)');bg.addColorStop(1,'rgba(0,0,0,0)');g.fillStyle=bg;g.fillRect(0,0,150,130);
  g.fillStyle='rgba(0,0,0,.45)';g.beginPath();g.ellipse(x,y,22,7,0,0,6.283);g.fill();
  const ex=cl.id==='druid'?lk:{lk,cls:cl.id,spec:P.spec||'',sig:P.sigSel||0,form:'',raging:0};
  withCtx(g,()=>{dripAura(x,y,t);SX=x;SY=y;SF=1;SZ=s;g.save();g.translate(x,y);g.scale(s,s);try{SPR[nm](t,mv,0,ex)}catch(e){console.error(e)}g.restore();
    const tf=P.cos.trail&&DRIP_TRAILS[P.cos.trail];if(tf&&mv&&WP.length<70&&Math.random()<.5){const p=tf();WP.push({x:x+rf(-4,4),y:y+rf(-2,2),z:p.z,vz:p.vz,g:p.g,l:p.l,ml:p.l,c:p.c,s:p.s*1.3,add:p.add})}
    for(const p of WP){p.l-=1/60;p.x-=mv?.9:0;p.vz-=p.g/60;p.z=Math.max(0,p.z+p.vz/60*.5)}for(let i=WP.length-1;i>=0;i--)if(WP[i].l<=0)WP.splice(i,1);
    for(const p of WP){g.globalAlpha=clamp(p.l/p.ml*1.5,0,1);g.fillStyle=p.c;g.fillRect(p.x-p.s/2,p.y-p.z*2-p.s/2,p.s*1.4,p.s*1.4)}g.globalAlpha=1;
    g.globalCompositeOperation='lighter';for(const q of GLOWS)glowAt(q.x,q.y,q.r,q.c);g.globalCompositeOperation='source-over';GLOWS.length=0})}
function wardOpen(){if(!P||!P.cos)return;P.cos.nw=0;dripGlow()}
function wardClick(e){const b=e.target.closest('button');if(!b||!P||!P.cos)return;const c=P.cos,ds=b.dataset;let ch=false;
  if(ds.wtab){WARD.tab=ds.wtab;WARD.info=''}
  else if(ds.wslot){WARD.slot=ds.wslot;WARD.info=''}
  else if(ds.wnone){if(ds.wnone==='dye')delete c.dye[WARD.slot];else c[ds.wnone]=null;WARD.info='';ch=true}
  else if(ds.wbare){c.hat='bare';WARD.info='';ch=true}
  else if(ds.wpick){const d=DRIPI[ds.wpick];if(!d)return;
    if(!dripOwn(d.id)){WARD.info=`${d.n}: ${dripHow(d)}.`}
    else{WARD.info=d.k==='dye'?`${DRIP_SLOTN[WARD.slot]}: ${d.n}.`:'';if(d.k==='dye')c.dye[WARD.slot]=d.id;else c[d.k]=d.id;ch=true;SFX('click')}}
  else if(ds.wbuy){const d=DRIPI[ds.wbuy];if(d&&d.how.shop&&!dripOwn(d.id)&&P.gold>=d.how.shop){P.gold-=d.how.shop;P.cos.own.push(d.id);if(d.k==='dye')c.dye[WARD.slot]=d.id;else c[d.k]=d.id;SFX('gold');msg(`Bought the ${d.n}. You're wearing it now.`,'c-drip');hud();ch=true}}
  else return;
  if(ch)save();b.blur();renderWard()}
if($('pWard'))$('pWard').addEventListener('click',wardClick);
