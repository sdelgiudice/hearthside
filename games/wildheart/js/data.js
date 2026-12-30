'use strict';
/* ============ Wildheart data tables ============ */
// t: slot type; v: visual; col: main color; th: two-handed; rng: ranged projectile; cls: class affinity; sock: max sockets
const W=(n,w,h,d,l,v,col,o={})=>Object.assign({n,t:'weapon',w,h,d,l,ic:v,v,col,sock:Math.min(w*h,3)},o);
const A=(n,t,w,h,a,l,v,col,o={})=>Object.assign({n,t,w,h,a,l,ic:o.ic||t,v,col,sock:t==='helm'?2:t==='armor'?3:t==='shield'?2:0},o);
const BASES=[
 W('Club',1,3,[2,6],1,'club','#7a5432'),W('Hand Axe',1,3,[3,6],1,'axe','#9aa2aa'),W('Dagger',1,2,[1,5],1,'dagger','#c8ccd4',{cls:'rogue',sock:1}),
 W('Short Staff',1,3,[2,8],2,'staff','#6b4a2a',{cls:'druid'}),W('Short Sword',1,3,[2,7],2,'sword','#c8ccd4'),
 W('Hunting Bow',2,3,[2,7],2,'bow','#8a5a30',{th:1,rng:'arrow',cls:'rogue'}),W('Sickle',1,2,[2,7],3,'sickle','#b8c0c8',{cls:'druid',sock:2}),
 W('Wand',1,2,[2,5],3,'wand','#6a4a8a',{rng:'bolt',cls:'mage',sock:1}),W('Spiked Club',1,3,[5,8],4,'club','#6a4626'),
 W('Spear',1,4,[3,11],4,'spear','#a8b0b8',{th:1}),W('Claw',1,2,[3,7],5,'claw','#d0d4dc',{cls:'druid',sock:2}),W('Mace',2,3,[4,10],6,'mace','#8a9098'),
 W('Flintlock Pistol',1,2,[4,12],7,'pistol','#6a5a4a',{rng:'bullet',cls:'rogue',sock:1}),W('Scythe',2,4,[6,16],8,'scythe','#a8b0b8',{th:1,cls:'necro'}),
 W('Broadsword',1,3,[5,12],8,'sword','#d0d4dc'),W('War Axe',2,3,[6,13],9,'axe','#a0a8b0'),W('Gnarled Staff',1,4,[6,15],11,'staff','#5a3a1e',{th:1,cls:'druid'}),
 W('Greatsword',2,4,[9,22],12,'gsword','#d8dce4',{th:1,cls:'barb'}),W('Long Bow',2,4,[5,16],12,'bow','#6a4020',{th:1,rng:'arrow',cls:'rogue'}),
 W('Great Axe',2,4,[10,24],14,'gaxe','#b0b8c0',{th:1,cls:'barb'}),W('Great Hammer',2,3,[10,20],15,'hammer','#8a9098',{th:1}),
 W('Moonsickle',1,2,[8,18],16,'sickle','#d8e8ff',{cls:'druid',sock:2}),W('Musket',2,4,[10,30],17,'rifle','#5a4030',{th:1,rng:'bullet',cls:'rogue'}),
 W('Rune Dagger',1,2,[9,20],20,'dagger','#b8c8e8',{cls:'rogue',sock:2}),W('War Scythe',2,4,[14,32],21,'scythe','#c0c8d0',{th:1,cls:'necro'}),
 W('Moonbark Staff',1,4,[13,27],22,'staff','#4a3a5a',{th:1,cls:'druid'}),W('Wildclaw',1,2,[12,26],24,'claw','#e8d0a0',{cls:'druid',sock:2}),
 W("Executioner's Blade",2,4,[20,44],27,'gsword','#e0e4ec',{th:1,cls:'barb'}),W('Ironwood Club',1,3,[15,26],28,'club','#4a3020'),
 W('Dragon Pistol',1,2,[16,36],30,'pistol','#8a3020',{rng:'bullet',cls:'rogue',sock:2}),W('Thunder Maul',2,3,[24,48],32,'hammer','#9ab0d0',{th:1}),
 A('Leather Cap','helm',2,2,[2,4],1,'cap','#7a5434'),A('Wolf Pelt','helm',2,2,[3,6],1,'pelt','#8a8a8a',{cls:'druid',ic:'pelt'}),A('Circlet','helm',2,2,[4,7],5,'circlet','#e0c060'),
 A('Antler Crown','helm',2,2,[7,12],6,'antlers','#e0d0a8',{cls:'druid',ic:'antler'}),A('Horned Helm','helm',2,2,[9,14],8,'horned','#9aa0a8'),A('Bone Helm','helm',2,2,[11,18],12,'bone','#e8e0c8'),
 A('Bear Pelt','helm',2,2,[13,20],14,'pelt','#8a5a30',{cls:'druid',ic:'pelt'}),A('Great Helm','helm',2,2,[18,26],16,'great','#b0b8c0'),A('Spirit Mask','helm',2,2,[17,27],20,'antlers','#c8f0ff',{cls:'druid',ic:'antler'}),
 A('Crown','helm',2,2,[24,34],26,'crown','#f0c850'),A('Totem Mask','helm',2,2,[30,40],30,'bone','#c89060',{cls:'druid'}),
 A('Druid Robe','armor',2,3,[4,7],1,'robe','#3e6a2a',{cls:'druid'}),A('Quilted Armor','armor',2,3,[8,11],1,'light','#8a7458'),A('Hide Vest','armor',2,3,[12,18],4,'light','#7a5434'),
 A('Leather Armor','armor',2,3,[16,22],6,'light','#6a4428'),A('Ring Mail','armor',2,3,[22,30],9,'chain','#9aa0a8'),A('Bone Mail','armor',2,3,[26,34],12,'bone','#e0d8c0'),
 A('Scale Mail','armor',2,3,[30,42],15,'scale','#6a8a70'),A('Breastplate','armor',2,3,[36,48],18,'plate','#b8c0c8'),A('Bark Plate','armor',2,3,[45,60],24,'bark','#6a4a2a',{cls:'druid'}),
 A('Full Plate','armor',2,3,[60,78],28,'plate','#c8d0d8'),A('Wyrmhide','armor',2,3,[70,90],32,'scale','#8a3a2a'),
 A('Buckler','shield',2,2,[4,8],1,'round','#8a6a40'),A('Carved Totem','shield',1,3,[2,4],4,'totem','#7a5434',{cls:'druid',ic:'totem'}),A('Crystal Orb','shield',1,1,[1,2],5,'orb','#9ad8ff',{cls:'mage',ic:'orb',sock:1}),
 A('Kite Shield','shield',2,3,[9,14],6,'kite','#8a9098'),A('Totem Shield','shield',2,2,[10,16],8,'round','#a06a3a',{cls:'druid'}),A('Spiked Shield','shield',2,2,[13,19],12,'round','#7a8088'),
 A('Skull Shield','shield',2,2,[12,18],14,'round','#e0d8c0',{cls:'necro'}),A('Tower Shield','shield',2,3,[22,32],18,'tower','#9aa0a8'),
 A('Storm Orb','shield',1,1,[3,5],18,'orb','#c8b0ff',{cls:'mage',ic:'orb',sock:1}),A('Spirit Totem','shield',1,3,[5,9],20,'totem','#c8f0ff',{cls:'druid',ic:'totem'}),
 A('Leather Gloves','gloves',2,2,[2,3],1,'g','#6a4a2a'),A('Heavy Gloves','gloves',2,2,[4,6],5,'g','#5a3a22'),A('Chain Gloves','gloves',2,2,[6,10],10,'g','#9aa0a8'),
 A('Bracers','gloves',2,2,[8,12],14,'g','#8a6a40'),A('Gauntlets','gloves',2,2,[12,16],20,'g','#b8c0c8'),A('War Gauntlets','gloves',2,2,[16,22],28,'g','#c8d0d8'),
 A('Boots','boots',2,2,[2,3],1,'b','#5a3a20'),A('Light Boots','boots',2,2,[3,5],5,'b','#7a5434'),A('Heavy Boots','boots',2,2,[5,8],8,'b','#4a2e18'),
 A('Chain Boots','boots',2,2,[7,10],12,'b','#9aa0a8'),A('Greaves','boots',2,2,[10,14],18,'b','#b8c0c8'),A('War Boots','boots',2,2,[14,20],28,'b','#c8d0d8'),
 A('Sash','belt',2,1,[2,2],1,'s','#7a5434'),A('Light Belt','belt',2,1,[3,4],5,'s','#6a4626'),A('Belt','belt',2,1,[4,6],8,'s','#5a3a1e'),
 A('Heavy Belt','belt',2,1,[6,9],13,'s','#4a2e18'),A('Plated Belt','belt',2,1,[8,12],18,'s','#9aa0a8'),A('War Belt','belt',2,1,[12,16],28,'s','#b8c0c8'),
 {n:'Ring',t:'ring',w:1,h:1,l:1,ic:'ring',sock:0},{n:'Ring',t:'ring',w:1,h:1,l:1,ic:'ring',sock:0},{n:'Amulet',t:'amulet',w:1,h:1,l:1,ic:'amulet',sock:0},
];
const ARMT=['helm','armor','shield','gloves','boots','belt'],JEW=['ring','amulet'];
const PRE=[
 {n:'Jagged',s:'ed',r:[15,40],p:1,cap:250,t:['weapon']},{n:'Cruel',s:'ed',r:[40,80],p:1,cap:300,l:10,w:4,t:['weapon']},
 {n:'Bronze',s:'ar',r:[10,30],t:['weapon','gloves','ring','amulet']},{n:'Sturdy',s:'armor',r:[5,14],t:ARMT},
 {n:'Ruby',s:'life',r:[6,15],t:['helm','armor','shield','belt','ring','amulet','boots']},{n:'Azure',s:'mana',r:[6,15],t:['helm','ring','amulet','weapon','gloves','shield']},
 {n:'Vampiric',s:'ll',r:[2,5],p:1,cap:12,t:['weapon','ring','amulet','gloves']},{n:'Feral',s:'bearPct',r:[10,30],p:1,cap:120,t:['weapon','helm','amulet','armor']},
 {n:'Kindling',s:'emberPct',r:[10,30],p:1,cap:150,t:['weapon','amulet','ring','helm']},{n:'Gleaming',s:'light',r:[1,2],fix:1,t:['helm','ring','amulet']},
 {n:'Brutal',s:'dmax',r:[1,4],t:['weapon','ring','gloves']},{n:'Honed',s:'dmin',r:[1,3],t:['weapon','ring']},{n:"Druid's",s:'all',r:[1,1],fix:1,w:2,l:8,t:['amulet','helm','weapon']},
 {n:'Smoldering',s:'fire',r:[2,6],t:['weapon','gloves','ring']},{n:'Frosted',s:'cold',r:[2,6],t:['weapon','gloves','amulet']},
 {n:'Arcane',s:'spellPct',r:[8,20],p:1,cap:120,t:['weapon','shield','amulet','helm']},{n:'Keen',s:'crit',r:[2,5],p:1,cap:20,t:['weapon','gloves','ring']},
 {n:"Packleader's",s:'petPct',r:[10,30],p:1,cap:150,t:['weapon','shield','helm','amulet']},
 {n:'Grizzled',s:'tree_ursine',r:[1,1],fix:1,w:3,l:6,t:['weapon','helm','armor','amulet']},{n:'Stormborn',s:'tree_elemental',r:[1,1],fix:1,w:3,l:6,t:['weapon','helm','shield','amulet']},
 {n:'Feralkin',s:'tree_wild',r:[1,1],fix:1,w:3,l:6,t:['weapon','helm','shield','amulet']},
];
const SUF=[
 {n:'of Strength',s:'str',r:[2,6],t:['weapon','ring','amulet','gloves','belt','armor','helm']},{n:'of Dexterity',s:'dex',r:[2,6],t:['weapon','ring','amulet','gloves','boots']},
 {n:'of Vigor',s:'vit',r:[2,6],t:['ring','amulet','armor','belt','helm','shield','boots']},{n:'of the Mind',s:'ene',r:[2,6],t:['ring','amulet','helm','weapon','shield']},
 {n:'of Haste',s:'frw',r:[10,25],p:1,cap:40,t:['boots']},{n:'of Fury',s:'ias',r:[10,20],p:1,cap:40,t:['weapon','gloves','amulet','ring']},
 {n:'of Renewal',s:'regen',r:[1,3],t:['ring','amulet','armor','helm','shield','belt']},{n:'of Fortune',s:'mf',r:[8,25],p:1,cap:80,t:['ring','amulet','helm','boots','gloves']},
 {n:'of Greed',s:'gf',r:[20,60],p:1,cap:150,t:['ring','amulet','belt','boots','gloves']},{n:'of the Pack',s:'sk_wolves',r:[1,2],fix:1,w:4,t:['weapon','helm','amulet']},
 {n:'of the Grizzly',s:'sk_bear',r:[1,2],fix:1,w:4,t:['weapon','helm','amulet','armor']},{n:'of Mauling',s:'sk_maul',r:[1,2],fix:1,w:4,t:['weapon','helm','gloves']},
 {n:'of Cinders',s:'sk_ember',r:[1,2],fix:1,w:4,t:['weapon','helm','amulet']},{n:'of Thunder',s:'sk_quake',r:[1,2],fix:1,w:3,t:['weapon','helm','boots']},
 {n:'of Siphoning',s:'ml',r:[2,5],p:1,cap:10,t:['weapon','ring','amulet']},{n:'of Precision',s:'crit',r:[2,5],p:1,cap:20,t:['amulet','ring','helm']},
];
const UNIQ=[
 {n:'Ursine Heart',b:'Amulet',l:5,m:[['sk_bear',2],['life',30],['str',10]]},{n:'Thornroot',b:'Gnarled Staff',l:10,m:[['ed',90],['sk_ember',2],['ene',15],['mana',20]]},
 {n:'Pelt of the Elder Bear',b:'Wolf Pelt',l:4,m:[['all',1],['bearPct',30],['armor',25]]},{n:'Moonfang',b:'Ring',l:8,m:[['ll',6],['dex',15],['mf',25]]},
 {n:'Barkskin',b:'Hide Vest',l:6,m:[['armor',60],['life',40],['regen',4]]},{n:"Packmother's Grip",b:'Leather Gloves',l:5,m:[['sk_wolves',2],['ias',20],['str',6]]},
 {n:'Rootwalkers',b:'Heavy Boots',l:9,m:[['frw',30],['vit',20],['mf',15]]},{n:'Grovebinder',b:'Sash',l:3,m:[['mana',40],['ene',10],['life',25]]},
 {n:'Earthsplitter',b:'Great Hammer',l:15,m:[['ed',150],['sk_quake',3],['ias',20],['ll',5]]},{n:"The Mauler's Oath",b:'War Axe',l:9,m:[['ed',110],['sk_maul',2],['bearPct',25]]},
 {n:'Hearthstone Band',b:'Ring',l:3,m:[['life',20],['mana',20],['regen',3],['light',2]]},{n:'Ashen Totem',b:'Totem Shield',l:8,m:[['armor',40],['sk_ember',1],['emberPct',40],['vit',10]]},
 {n:'Crown of Antlers',b:'Antler Crown',l:12,m:[['all',2],['life',40],['mf',30]]},
 {n:'Gutripper',b:'Dagger',l:6,m:[['ed',80],['crit',8],['ll',4]]},{n:'Widowmaker',b:'Hunting Bow',l:8,m:[['ed',90],['dex',15],['ias',20]]},
 {n:'Cinder Crown',b:'Circlet',l:10,m:[['tree_elemental',2],['fire',8],['mana',40]]},{n:'Wardstone',b:'Kite Shield',l:9,m:[['armor',70],['life',50],['vit',12]]},
 {n:'Hellstride',b:'Chain Boots',l:14,m:[['frw',30],['fire',10],['dex',12]]},{n:'Gravebloom Mail',b:'Bone Mail',l:14,m:[['petPct',40],['tree_wild',1],['life',50]]},
 {n:'The Thunderhead',b:'Great Helm',l:18,m:[['all',1],['cold',14],['armor',60],['crit',6]]},{n:'Blackpowder Oath',b:'Flintlock Pistol',l:12,m:[['ed',120],['crit',10],['dmax',8]]},
];
const LEGEND=[
 {n:'Fang of the First Bear',b:'Claw',spec:'ursine',l:10,m:[['tree_ursine',3],['ed',180],['ll',5],['str',15]],fx:'fangFire',desc:'Maul ignites a burst of fire around its target.'},
 {n:'Hidebreaker',b:'Great Hammer',spec:'ursine',l:12,m:[['tree_ursine',2],['ed',200],['life',60],['ias',15]],fx:'sunder',desc:'Your blows sunder enemies: they take 25% more damage for 5 seconds.'},
 {n:'Cinderheart Orb',b:'Crystal Orb',spec:'elemental',l:10,m:[['tree_elemental',3],['spellPct',40],['mana',60]],fx:'cinder',desc:'Ember Bolt and Ember Wave fire twice as many embers, and their bursts leave burning ground.'},
 {n:'Stormroot Staff',b:'Gnarled Staff',spec:'elemental',l:12,m:[['tree_elemental',3],['spellPct',50],['ene',25],['ed',80]],fx:'storm',desc:'Cyclone splits into two storms, and Rolling Boulder ends in a quake.'},
 {n:"Packcaller's Totem",b:'Carved Totem',spec:'wild',l:10,m:[['tree_wild',3],['petPct',50],['life',40]],fx:'packBoom',desc:'+2 maximum wolves. Wolves burst into spirit fire when they fall.'},
 {n:"Ravenmother's Sickle",b:'Moonsickle',spec:'wild',l:14,m:[['tree_wild',3],['petPct',40],['ed',120],['ias',15]],fx:'ravenHeal',desc:'Raven Swarm calls twice as many ravens, and each peck heals you.'},
];
const SETS={
 grove:{n:"Grovewarden's Regalia",items:[{n:"Grovewarden's Antlers",b:'Antler Crown',m:[['tree_wild',1],['life',25]]},{n:"Grovewarden's Bark",b:'Bark Plate',m:[['armor',60],['regen',4]]},{n:"Grovewarden's Totem",b:'Carved Totem',m:[['petPct',30],['mana',30]]},{n:"Grovewarden's Treads",b:'Heavy Boots',m:[['frw',20],['vit',10]]}],
   bonus:{2:[['petPct',25]],3:[['tree_wild',2]],4:[['all',1],['life',80],['mf',40]]}},
 moon:{n:'Mantle of the Moonbear',items:[{n:'Moonbear Pelt',b:'Bear Pelt',m:[['bearPct',25],['armor',30]]},{n:'Moonbear Hide',b:'Hide Vest',m:[['life',50],['armor',40]]},{n:'Moonbear Grips',b:'Heavy Gloves',m:[['ias',15],['str',10]]},{n:'Moonbear Cinch',b:'Heavy Belt',m:[['life',40],['regen',3]]}],
   bonus:{2:[['bearPct',25]],3:[['tree_ursine',2]],4:[['ll',6],['life',120],['ias',20]]}},
 storm:{n:"Stormcaller's Vestments",items:[{n:"Stormcaller's Circlet",b:'Circlet',m:[['mana',40],['spellPct',15]]},{n:"Stormcaller's Robe",b:'Druid Robe',m:[['ene',15],['mana',50]]},{n:"Stormcaller's Orb",b:'Crystal Orb',m:[['spellPct',25],['cold',6]]},{n:"Stormcaller's Steps",b:'Light Boots',m:[['frw',20],['ene',10]]}],
   bonus:{2:[['spellPct',20]],3:[['tree_elemental',2]],4:[['all',1],['spellPct',40],['mana',100]]}},
};
const GEMS={ruby:{n:'Ruby',c:'#e8283c',w:['fire',[2,4,7,11,16]],a:['life',[8,14,22,32,45]]},sapphire:{n:'Sapphire',c:'#2a6aff',w:['cold',[2,4,7,11,16]],a:['mana',[8,14,22,32,45]]},
 emerald:{n:'Emerald',c:'#22c060',w:['dex',[3,5,8,12,16]],a:['dex',[3,5,8,12,16]]},topaz:{n:'Topaz',c:'#f0c020',w:['mf',[8,12,18,26,35]],a:['mf',[8,12,18,26,35]]},
 amethyst:{n:'Amethyst',c:'#a050e8',w:['ar',[20,40,60,90,130]],a:['str',[3,5,8,12,16]]},diamond:{n:'Diamond',c:'#e8f4ff',w:['ed',[10,18,26,36,50]],a:['armor',[10,18,28,40,60]]},
 skull:{n:'Skull',c:'#d8d0c0',w:['ll',[1,2,3,4,6]],a:['regen',[1,2,3,4,6]]}};
const GEMTIER=['Chipped','Flawed','','Flawless','Perfect'];
const RUNES=[['Ka',['ar',30],['life',10]],['Ru',['mana',15],['regen',2]],['Vel',['fire',6],['armor',15]],['Om',['ed',15],['vit',5]],['Sul',['ias',10],['dex',5]],
 ['Tor',['dmax',5],['str',6]],['Ny',['mf',15],['mf',15]],['Zar',['cold',10],['light',1]],['Eld',['ll',4],['life',25]],['Mor',['all',1],['all',1]]];
const RUNEWORDS=[
 {n:'Hearth',r:['Ka','Ru'],t:['armor'],m:[['life',40],['regen',4],['armor',30]]},
 {n:'Moonlit',r:['Ny','Ru'],t:['helm'],m:[['mf',40],['light',2],['all',1]]},
 {n:'Ironbark',r:['Om','Tor'],t:['armor','shield'],m:[['armor',80],['str',10],['vit',10]]},
 {n:'Stillwater',r:['Ru','Eld'],t:['shield'],m:[['mana',50],['life',40],['regen',5]]},
 {n:'Wildfire',r:['Vel','Sul','Zar'],t:['weapon'],m:[['fire',25],['ias',30],['tree_elemental',2]]},
 {n:'Packbond',r:['Sul','Ka','Om'],t:['weapon'],m:[['tree_wild',2],['petPct',50],['life',30]]},
 {n:"Ursa's Rage",r:['Tor','Om','Eld'],t:['weapon'],m:[['tree_ursine',2],['ed',120],['ll',6]]},
 {n:'Thundercall',r:['Zar','Eld','Mor','Vel'],t:['weapon'],m:[['all',3],['ed',200],['cold',30]]},
];
const MODTXT={ed:v=>`+${v}% Enhanced Damage`,ar:v=>`+${v} to Attack Rating`,armor:v=>`+${v} Defense`,life:v=>`+${v} to Life`,mana:v=>`+${v} to Mana`,ll:v=>`${v}% Life Stolen per Hit`,ml:v=>`${v}% Mana Stolen per Hit`,
 bearPct:v=>`+${v}% Damage in Bear Form`,emberPct:v=>`+${v}% Ember Damage`,light:v=>`+${v} to Light Radius`,all:v=>`+${v} to All Skills`,dmax:v=>`+${v} to Maximum Damage`,dmin:v=>`+${v} to Minimum Damage`,
 str:v=>`+${v} to Strength`,dex:v=>`+${v} to Dexterity`,vit:v=>`+${v} to Vitality`,ene:v=>`+${v} to Energy`,frw:v=>`+${v}% Faster Run/Walk`,ias:v=>`+${v}% Increased Attack Speed`,regen:v=>`Replenish Life +${v}`,
 mf:v=>`${v}% Better Chance of Getting Magic Items`,gf:v=>`${v}% Extra Gold from Monsters`,fire:v=>`Adds ${v} Fire Damage to Attacks`,cold:v=>`Adds ${v} Cold Damage to Attacks`,
 spellPct:v=>`+${v}% Spell Damage`,crit:v=>`+${v}% Critical Strike Chance`,petPct:v=>`+${v}% Companion Damage and Life`,
 tree_ursine:v=>`+${v} to Ursine Skills`,tree_elemental:v=>`+${v} to Elemental Skills`,tree_wild:v=>`+${v} to Wild Skills`,
 sk_wolves:v=>`+${v} to Spirit Wolf`,sk_bear:v=>`+${v} to Werebear Shape`,sk_maul:v=>`+${v} to Maul`,sk_ember:v=>`+${v} to Ember skills`,sk_quake:v=>`+${v} to Earthshaker Roar`};
const PT=[['Minor',50,25],['Light',100,50],['',190,90],['Greater',320,150],['Super',520,240]];
const potTier=d=>Math.min(4,Math.floor(d/5));

/* ---------- monsters ---------- */
const MT={
 imp:{n:'Cave Imp',hp:11,d:[1,3],sp:2.8,xp:7,r:.28,cd:1.15,min:1,pack:[3,6],bx:[26,48]},
 ghoul:{n:'Ghoul',hp:26,d:[2,5],sp:1.5,xp:12,r:.33,cd:1.3,min:1,pack:[2,4],bx:[30,44]},
 skel:{n:'Restless Bones',hp:20,d:[2,6],sp:2.2,xp:11,r:.3,cd:1.1,min:2,pack:[3,5],bx:[24,54],bone:1},
 archer:{n:'Bone Archer',hp:16,d:[2,4],sp:2,xp:13,r:.3,cd:1.9,min:3,pack:[2,4],ranged:'arrow',bx:[30,54],bone:1},
 hound:{n:'Hellhound',hp:16,d:[2,5],sp:3.8,xp:12,r:.32,cd:.75,min:3,pack:[3,5],bx:[46,32]},
 spider:{n:'Pit Spider',hp:18,d:[2,5],sp:3.3,xp:12,r:.32,cd:.8,min:4,pack:[3,6],bx:[50,30]},
 cultist:{n:'Blood Cultist',hp:22,d:[3,6],sp:1.9,xp:18,r:.3,cd:2,min:4,pack:[1,2],bx:[26,60],ranged:'shadow',ai:'cultist',with:'imp'},
 bomber:{n:'Bloated Bomber',hp:14,d:[10,18],sp:2.7,xp:10,r:.32,cd:1,min:5,pack:[2,4],bx:[32,36],ai:'bomber'},
 brute:{n:'Grave Brute',hp:80,d:[6,12],sp:1.5,xp:40,r:.48,cd:1.6,min:6,pack:[1,2],bx:[50,80]},
 boneMage:{n:'Bone Mage',hp:20,d:[3,7],sp:1.8,xp:20,r:.3,cd:2.2,min:6,pack:[2,3],bx:[26,60],ranged:'cold',bone:1},
 wraith:{n:'Wraith',hp:26,d:[3,7],sp:2.4,xp:22,r:.3,cd:1.2,min:7,pack:[2,4],bx:[30,58],ai:'wraith'},
 shaman:{n:'Ash Shaman',hp:30,d:[4,8],sp:1.9,xp:25,r:.3,cd:2.3,min:8,pack:[1,2],ranged:'mfire',bx:[28,76]},
 gargoyle:{n:'Gargoyle',hp:40,d:[5,10],sp:3.4,xp:30,r:.4,cd:1.1,min:8,pack:[1,3],bx:[46,52],ai:'gargoyle'},
 golem:{n:'Flesh Golem',hp:140,d:[10,18],sp:1.2,xp:60,r:.55,cd:2.2,min:9,pack:[1,1],bx:[58,82],ai:'golem'},
 lava:{n:'Lava Fiend',hp:50,d:[6,11],sp:1.7,xp:35,r:.4,cd:1.4,min:11,pack:[1,3],bx:[42,66],ai:'lava'},
 pitlord:{n:'Pit Lord',hp:220,d:[14,24],sp:1.5,xp:110,r:.6,cd:1.8,min:14,pack:[1,1],bx:[72,98],ai:'pitlord'},
 spiderling:{n:'Spiderling',hp:6,d:[1,3],sp:3.8,xp:3,r:.2,cd:.7,min:99,pack:[1,1],bx:[28,18],draw:'spider',sz:.55},
 sporeling:{n:'Sporeling',hp:24,d:[3,7],sp:2.4,xp:20,r:.3,cd:1,min:99,pack:[4,7],bx:[30,42]},
};
const UN1=['Gore','Bile','Rot','Ash','Grim','Bone','Blight','Murk','Skull','Hollow','Pale','Gloom'],UN2=['fang','maw','rend','spine','hide','gut','claw','bane','eye','root'],UN3=['the Ravenous','the Defiler','the Cursed','the Hungry','the Wretched','the Unclean','the Mad','the Vile','the Gnawer','the Old'];
const UMODS=[['Extra Fast',m=>m.sp*=1.4],['Extra Strong',m=>{m.dmin*=1.45;m.dmax*=1.45}],['Stone Skin',m=>m.hp*=1.5],['Swift Strikes',m=>m.atkMul=.65],
 ['Fire Enchanted',m=>m.fireEnc=1],['Cold Aura',m=>m.coldAura=1],['Teleporter',m=>m.tele=1],['Vampiric',m=>m.vamp=1],
 ['Mana Burn',m=>m.manaBurn=1],['Multishot',m=>m.multishot=1],['Berserk',m=>m.berserk=1],['Shielded',m=>m.shielded=1]];
const BOSSES=[
 {id:'gorehorn',n:'Gorehorn',title:'the Flayer of the Deep',hp:750,d:[10,18],sp:2,r:.7,bx:[96,120],cd:1.4,minion:'imp',col:'255,90,60'},
 {id:'boneking',n:'Varkhul',title:'the Bone King',hp:680,d:[8,14],sp:1.6,r:.6,bx:[70,116],cd:1.6,minion:'skel',col:'200,220,255'},
 {id:'brood',n:'Vexis',title:'Broodmother of the Pit',hp:720,d:[9,15],sp:2.2,r:.9,bx:[140,84],cd:1.1,minion:'spiderling',col:'200,80,220'},
 {id:'ashlord',n:'Malgrith',title:'the Ash Lord',hp:820,d:[12,20],sp:1.7,r:.7,bx:[110,140],cd:1.5,minion:'imp',col:'255,140,40'},
];
const TOAD={id:'toad',n:'The Toadstool King',title:'Ruler of the Bramble Court',hp:600,d:[8,14],sp:1.8,r:.7,bx:[90,100],cd:1.3,minion:'sporeling',col:'160,255,120'};
const PALS=[
 {n:'The Mossy Cellars',f:[100,104,80],w:[96,98,76],m:'90,140,60'},{n:'The Sunken Halls',f:[86,98,116],w:[78,88,106],m:'70,120,140'},
 {n:'The Ossuary',f:[128,116,96],w:[138,124,102],m:'160,140,100'},{n:'The Fungal Warrens',f:[96,80,110],w:[86,70,100],m:'150,80,170'},
 {n:'The Ember Depths',f:[124,78,58],w:[108,64,48],m:'200,80,30'},{n:'The Hollow Catacombs',f:[92,92,96],w:[80,78,82],m:'110,110,120'},
 {n:'The Black Root',f:[78,68,56],w:[70,58,46],m:'80,100,40'},
];
const TPAL={n:"Wayfarer's Camp",f:[70,94,48],p:[124,100,70],w:[128,92,56],m:'90,140,60'};
const SPAL={n:'The Bramble Court',f:[74,104,60],w:[70,90,50],m:'200,120,220'};
const SHRINES=[
 {id:'fury',n:'Shrine of Fury',c:'255,90,60',desc:'+50% damage',t:60},{id:'stone',n:'Shrine of Stone',c:'200,200,210',desc:'+100% defense',t:60},
 {id:'fortune',n:'Shrine of Fortune',c:'255,210,80',desc:'+100% magic find',t:90},{id:'mana',n:'Shrine of Clarity',c:'90,140,255',desc:'Mana refilled, triple mana regen',t:60},
 {id:'wisdom',n:'Shrine of Wisdom',c:'190,120,255',desc:'+50% experience',t:120},{id:'skill',n:'Shrine of Mastery',c:'120,255,200',desc:'+2 to all skills',t:60},
 {id:'vigor',n:'Shrine of Vigor',c:'255,120,140',desc:'Fully healed, +5% life per second',t:20},
];
const QUESTS=[
 {k:'kill',txt:(q)=>`Slay ${q.need} ${MT[q.mt].n}s`},{k:'elite',txt:q=>`Slay ${q.need} champions or uniques`},{k:'floor',txt:q=>`Reach floor ${q.need}`},
 {k:'boss',txt:q=>`Defeat the boss of floor ${q.need}`},{k:'chest',txt:q=>`Open ${q.need} chests`},{k:'barrel',txt:q=>`Smash ${q.need} barrels or urns`},
 {k:'shrine',txt:q=>`Use ${q.need} shrines`},{k:'set',txt:q=>`Find a set, unique or legendary item`},
];

/* ---------- druid skills ---------- */
const UNLOCKS=[6,9,13,18,24,30];
const SPECS={
 ursine:{n:'Ursine',title:'Bearwarden',c:'#d08a4a',desc:'A hulking bear warrior: heavy melee, huge life and armor.',passive:'Bear forms are 50% stronger and shifting costs no mana.',skills:['maul','rend','charge','roar','thickHide','frenzy']},
 elemental:{n:'Elemental',title:'Stormcaller',c:'#ff8a3a',desc:'Fire, wind and earth magic that devastates crowds.',passive:'+20% spell damage and +30% mana regeneration.',skills:['emberWave','boulder','cyclone','gale','fissure','cataclysm']},
 wild:{n:'Wild',title:'Packmaster',c:'#6ad08a',desc:'Fight beside wolves, ravens, totems and a great dire bear.',passive:'Companions gain +25% life and damage, and +1 maximum wolf.',skills:['pack','ravens','totem','grove','direBear','howl']},
};
const FORMS=[
 {id:'grizzly',n:'Grizzly',lvl:1,desc:'A sturdy brown bear.',b:{}},
 {id:'cave',n:'Cave Bear',lvl:8,desc:'+25% life, +20% defense, a little slower.',b:{lifeP:25,armorP:20,speedP:-8}},
 {id:'moon',n:'Moonbear',lvl:15,desc:'+20% attack speed; blows chill enemies.',b:{ias:20,chill:1}},
 {id:'ember',n:'Ember Ursa',lvl:22,desc:'Claws burn: +30% damage as fire, ignites foes.',b:{fireP:30,ignite:1}},
 {id:'spirit',n:'Spirit Bear',lvl:30,desc:'+15% to everything and 6% life steal.',b:{lifeP:15,armorP:15,dmgP:15,ias:10,ll:6}},
];
const SK={
 emberBolt:{n:'Ember Bolt',tree:'starter',lv:1,form:'human',ic:'ember',mana:l=>Math.round(3+l*.4),desc:'Fling a bolt of fire that bursts on impact.',info:l=>{const d=spellD(3,6,3,4,l);return`${d[0]}-${d[1]} fire damage`}},
 bear:{n:'Werebear Shape',tree:'starter',lv:1,form:'any',ic:'bear',mana:()=>8,desc:'Shift into a great bear: more life, armor and melee damage. Press again to return.',info:l=>`+${30+7*l}% life · +${30+15*l}% damage · +${50+10*l}% defense`},
 spiritWolf:{n:'Spirit Wolf',tree:'starter',lv:3,form:'human',ic:'wolves',mana:()=>12,desc:'Summon a spirit wolf companion.',info:l=>{const w=wolfStats(l);return`${w.hp} life · ${w.d[0]}-${w.d[1]} damage · up to ${maxWolves()} wolves`}},
 maul:{n:'Maul',tree:'ursine',form:'bear',ic:'maul',mana:l=>Math.round(3+l*.3),desc:'A crushing swipe that staggers and hurls the target back, splashing nearby foes.',info:l=>`${Math.round((1.6+.22*l)*100)}% weapon damage`},
 rend:{n:'Rending Swipe',tree:'ursine',form:'bear',ic:'rend',mana:l=>Math.round(4+l*.3),desc:'Rake up to three enemies in front of you and make them bleed.',info:l=>`${Math.round((1.1+.12*l)*100)}% damage · bleed ${25+6*l}%/s for 4s`},
 charge:{n:'Primal Charge',tree:'ursine',form:'bear',ic:'charge',mana:()=>6,cd:l=>Math.max(2,4-.1*l),desc:'Barrel into the nearest foe, stunning and damaging everything where you land.',info:l=>`${Math.round((1.2+.15*l)*100)}% damage · stun ${(.8+.05*l).toFixed(1)}s`},
 roar:{n:'Earthshaker Roar',tree:'ursine',form:'bear',ic:'quake',mana:l=>Math.round(10+l*.5),cd:()=>1.1,desc:'Slam the earth: damage and stun everything around you.',info:l=>`${Math.round((1+.3*l)*100)}% damage · radius ${(3+.12*l).toFixed(1)} · stun ${(1+.1*l).toFixed(1)}s`},
 thickHide:{n:'Thick Hide',tree:'ursine',passive:1,ic:'hide',desc:'Passive. Toughens your hide.',info:l=>`+${20+8*l}% defense · +${5+2*l}% life · ${Math.min(25,1+l)}% less damage taken`},
 frenzy:{n:'Blood Frenzy',tree:'ursine',form:'any',ic:'frenzy',mana:()=>15,cd:()=>20,desc:'Fly into a blood rage: faster attacks, life steal and damage.',info:l=>`${(8+.3*l).toFixed(0)}s · +${30+3*l}% attack speed · +${(4+.3*l).toFixed(0)}% life steal · +${15+3*l}% damage`},
 emberWave:{n:'Ember Wave',tree:'elemental',form:'human',ic:'ember',mana:l=>Math.round(5+l*.6),desc:'Hurl a fan of burning embers.',info:l=>{const d=spellD(4,8,3.5,5.5,l);return`${3+Math.floor(l/4)} embers · ${d[0]}-${d[1]} fire each`}},
 boulder:{n:'Rolling Boulder',tree:'elemental',form:'human',ic:'boulder',mana:l=>Math.round(8+l*.5),desc:'Send a boulder crashing through every enemy in its path.',info:l=>{const d=spellD(10,16,8,11,l);return`${d[0]}-${d[1]} damage · pierces · knockback`}},
 cyclone:{n:'Cyclone',tree:'elemental',form:'human',ic:'cyclone',mana:l=>Math.round(12+l*.5),cd:()=>.6,desc:'Conjure a tornado that hunts enemies, shredding everything it touches.',info:l=>{const d=spellD(3,6,2.5,3.5,l);return`${(4+.2*l).toFixed(1)}s · ${d[0]}-${d[1]} wind damage per hit`}},
 gale:{n:'Gale Armor',tree:'elemental',form:'any',ic:'gale',mana:()=>15,cd:()=>1,desc:'Wrap yourself in howling wind that deflects missiles and hurls attackers away.',info:l=>`${30+2*l}s · ${Math.min(70,30+2*l)}% chance to deflect · +${15+5*l}% defense`},
 fissure:{n:'Volcanic Fissure',tree:'elemental',form:'human',ic:'fissure',mana:l=>Math.round(14+l*.7),cd:()=>.8,desc:'Split the ground in a line of erupting fire that leaves the earth burning.',info:l=>{const d=spellD(14,22,9,13,l);return`7 eruptions · ${d[0]}-${d[1]} fire each`}},
 cataclysm:{n:'Cataclysm',tree:'elemental',form:'human',ic:'meteor',mana:l=>Math.round(25+l),cd:()=>10,desc:'Call down a storm of meteors on your enemies.',info:l=>{const d=spellD(30,46,16,22,l);return`${8+Math.floor(l/3)} meteors · ${d[0]}-${d[1]} fire each`}},
 pack:{n:'Spirit Pack',tree:'wild',passive:1,ic:'wolves',desc:'Passive. Your bond with the pack deepens.',info:l=>`+${1+Math.floor(l/4)} maximum wolves · wolves +${10*l}% life and damage`},
 ravens:{n:'Raven Swarm',tree:'wild',form:'human',ic:'raven',mana:()=>10,cd:()=>6,desc:'Release ravens that peck and blind your enemies.',info:l=>{const d=[Math.round(2+2*l),Math.round(4+3*l)];return`${3+Math.floor(l/4)} ravens · 12s · ${d[0]}-${d[1]} damage · blinds`}},
 totem:{n:'Thorn Totem',tree:'wild',form:'human',ic:'totem',mana:()=>14,cd:()=>1,desc:'Plant a totem that fires thorns at nearby enemies.',info:l=>{const d=spellD(4,7,3,4,l);return`${15+l}s · ${d[0]}-${d[1]} per thorn · up to ${l>=10?2:1}`}},
 grove:{n:'Healing Grove',tree:'wild',form:'any',ic:'grove',mana:()=>18,cd:()=>12,desc:'Raise a sacred grove that heals you and your companions.',info:l=>`6s · heals ${(2+.6*l).toFixed(1)}% life per second`},
 direBear:{n:'Dire Bear',tree:'wild',form:'human',ic:'dire',mana:()=>25,cd:()=>1,desc:'Summon a towering dire bear that taunts enemies and fights beside you.',info:l=>{const b=direStats(l);return`${b.hp} life · ${b.d[0]}-${b.d[1]} damage`}},
 howl:{n:"Alpha's Howl",tree:'wild',form:'any',ic:'howl',mana:()=>20,cd:()=>18,desc:'Rally your companions: they heal and grow fierce for a time.',info:l=>`10s · companions +${40+4*l}% damage, +30% speed, heal 30%`},
};
const SKMOD={emberBolt:'sk_ember',emberWave:'sk_ember',bear:'sk_bear',maul:'sk_maul',roar:'sk_quake',spiritWolf:'sk_wolves',pack:'sk_wolves'};
const BARKEYS=['KeyQ','KeyE','KeyR','KeyF','KeyG','KeyV'],BARLBL=['Q','E','R','F','G','V'];

/* ============ Drop 2: classes, difficulty, acts ============ */
for(const k in SK){SK[k].cls=SK[k].cls||'druid';if(!SK[k].cost&&SK[k].mana)SK[k].cost=SK[k].mana}
for(const k in SPECS)SPECS[k].cls=SPECS[k].cls||'druid';
const SKDRAW={},SKBG={},MELEE={},SPELLS={},BUFFN={frenzy:'Blood Frenzy',gale:'Gale Armor',howl:"Alpha's Howl"};
const CLASSES={druid:{id:'druid',n:'Druid',blurb:'Shapeshifter of fang, flame and pack',res:'mana',base:{str:20,dex:15,vit:25,ene:20},starters:['emberBolt','bear','spiritWolf'],specs:['ursine','elemental','wild'],
  startBar:['emberBolt',null,null,'bear','spiritWolf',null],startSkills:{emberBolt:1,bear:1},startGear:{weapon:'Short Staff',armor:'Druid Robe'},sprite:'druid',moveName:'Dash',moveIcon:'dash',moveCd:.9,
  move(){return druidDash()},sig:{n:'Bear Forms',tiers:FORMS}}};
const DIFFS=[{n:'Normal',hp:1,dmg:1,rew:0,leg:1,c:'#ddd2bb'},{n:'Veteran',hp:1.4,dmg:1.3,rew:25,leg:1,c:'#9fd0ff'},{n:'Nightmare',hp:2,dmg:1.7,rew:60,leg:1.5,c:'#ff9a5a'},{n:'Hell',hp:3,dmg:2.4,rew:100,leg:2,c:'#ff4a3a'}];
const BELTROWS={Sash:2,'Light Belt':3,Belt:3,'Heavy Belt':4,'Plated Belt':4,'War Belt':4};
const BAGCOST=[2500,10000,40000,150000],TABCOST=[5000,25000,100000];
Object.assign(MT,{
 yeti:{n:'Yeti',hp:60,d:[6,11],sp:2.2,xp:30,r:.45,cd:1.3,min:99,pack:[1,3],bx:[56,74]},
 iceWraith:{n:'Ice Wraith',hp:24,d:[4,8],sp:2.6,xp:22,r:.3,cd:2,min:99,pack:[2,3],bx:[30,58],ai:'wraith',ranged:'cold',draw:'wraith',tint:'rgba(150,220,255,.5)',el:'cold'},
 frostTroll:{n:'Frost Troll',hp:110,d:[9,16],sp:1.5,xp:50,r:.5,cd:1.7,min:99,pack:[1,2],bx:[58,86],regen:1},
 snowWolf:{n:'Snow Wolf',hp:18,d:[3,6],sp:4,xp:12,r:.3,cd:.8,min:99,pack:[4,6],bx:[46,30],ai:'hound'},
 fskel:{n:'Frozen Bones',hp:24,d:[3,7],sp:2,xp:13,r:.3,cd:1.1,min:99,pack:[3,5],bx:[24,54],bone:1,draw:'skel',tint:'rgba(150,210,255,.45)',el:'cold'},
 lizard:{n:'Lizardman',hp:34,d:[4,9],sp:2.6,xp:20,r:.32,cd:1,min:99,pack:[3,5],bx:[30,64]},
 serpent:{n:'Temple Serpent',hp:40,d:[5,10],sp:2.4,xp:24,r:.4,cd:1.2,min:99,pack:[1,3],bx:[62,32],el:'poison'},
 vine:{n:'Vine Horror',hp:50,d:[4,8],sp:0,xp:26,r:.45,cd:1.6,min:99,pack:[1,2],bx:[46,62],ranged:'thornm',ai:'rooted'},
 toad:{n:'Swamp Toad',hp:28,d:[3,7],sp:2,xp:16,r:.35,cd:2,min:99,pack:[2,4],bx:[42,32],ranged:'spore',draw:'swamptoad'},
 jspider:{n:'Jungle Stalker',hp:22,d:[3,7],sp:3.6,xp:14,r:.32,cd:.8,min:99,pack:[3,6],bx:[50,30],draw:'spider',tint:'rgba(90,210,60,.4)',el:'poison'},
});
const BOSSDEF={gorehorn:BOSSES[0],boneking:BOSSES[1],brood:BOSSES[2],ashlord:BOSSES[3],toad:TOAD,
 rimehorn:{id:'rimehorn',base:'gorehorn',n:'Rimehorn',title:'the Frostflayer',hp:780,d:[11,19],sp:2,r:.7,bx:[96,120],cd:1.4,minion:'snowWolf',col:'150,210,255',tint:'rgba(140,200,255,.5)',el:'cold'},
 frostbrood:{id:'frostbrood',base:'brood',n:'Vexira',title:'Broodqueen of the Glacier',hp:740,d:[9,15],sp:2.2,r:.9,bx:[140,84],cd:1.1,minion:'spiderling',col:'150,210,255',tint:'rgba(150,210,255,.45)',el:'cold'},
 hrimgar:{id:'hrimgar',n:'Hrimgar',title:'King of the Frostjaw',hp:1000,d:[14,22],sp:1.8,r:.9,bx:[150,180],cd:1.5,minion:'snowWolf',col:'170,220,255',actBoss:1},
 thornking:{id:'thornking',base:'boneking',n:"Xal'tun",title:'the Thorn-Crowned',hp:760,d:[9,15],sp:1.6,r:.6,bx:[70,116],cd:1.6,minion:'lizard',col:'140,255,120',tint:'rgba(90,200,70,.4)',el:'poison'},
 mirelord:{id:'mirelord',base:'toad',spr:'bigtoad',n:'Grubgullet',title:'Lord of the Mire',hp:780,d:[10,16],sp:1.8,r:.7,bx:[90,100],cd:1.3,minion:'toad',col:'160,255,120',tint:'rgba(90,160,60,.35)'},
 ssaroth:{id:'ssaroth',n:'Ssaroth',title:'the Temple Serpent',hp:1050,d:[13,21],sp:2.4,r:1,bx:[210,120],cd:1.2,minion:'lizard',col:'140,255,120',actBoss:1},
 kargoth:{id:'kargoth',base:'gorehorn',n:'Kargoth',title:'the Rift Butcher',hp:900,d:[14,22],sp:2.1,r:.7,bx:[96,120],cd:1.3,minion:'hound',col:'255,90,40',tint:'rgba(255,60,20,.35)',el:'fire'},
 belzarak:{id:'belzarak',n:'Belzarak',title:'Lord of the Rift',hp:1250,d:[16,26],sp:1.8,r:1,bx:[180,210],cd:1.4,minion:'imp',col:'255,80,40',actBoss:1},
};
const ACTS=[
 {n:'The Crypts',camp:"Wayfarer's Camp",campPal:TPAL,pals:[PALS[0],PALS[1],PALS[2],PALS[5]],out:{n:'The Barrow Fields',f:[74,88,58],w:[84,84,80],m:'90,140,60',ob:'grave',kind:'grass',amb:'70,74,100'},
  mons:['imp','ghoul','skel','archer','spider','hound','cultist','bomber','brute','boneMage','wraith','gargoyle','golem'],bosses:['gorehorn','brood'],actBoss:'boneking'},
 {n:'The Frozen Peaks',camp:'Frostwatch Fort',campPal:{n:'Frostwatch Fort',f:[196,204,214],p:[150,138,124],w:[124,98,72],m:'190,210,240',kind:'snow',amb:'120,128,160'},
  pals:[{n:'The Ice Halls',f:[146,166,188],w:[124,146,172],m:'180,220,255'},{n:'Frostbitten Caverns',f:[106,120,138],w:[96,110,130],m:'150,200,240'}],
  out:{n:'The Snowfields',f:[206,214,226],w:[60,90,70],m:'200,220,255',ob:'pine',kind:'snow',amb:'120,130,165'},
  mons:['snowWolf','fskel','yeti','iceWraith','archer','boneMage','frostTroll','gargoyle'],bosses:['rimehorn','frostbrood'],actBoss:'hrimgar'},
 {n:'The Jungle Temple',camp:'Temple Steps',campPal:{n:'Temple Steps',f:[66,96,52],p:[130,124,100],w:[110,104,84],m:'90,160,70',kind:'jungle',amb:'86,100,92'},
  pals:[{n:'The Sunken Temple',f:[98,104,82],w:[104,110,86],m:'90,170,80'},{n:'The Serpent Vaults',f:[84,96,90],w:[86,100,92],m:'80,180,120'}],
  out:{n:'The Drowned Jungle',f:[58,86,48],w:[40,80,40],m:'90,170,70',ob:'palm',kind:'jungle',amb:'50,74,56'},
  mons:['jspider','lizard','toad','serpent','vine','shaman','cultist','golem'],bosses:['thornking','mirelord'],actBoss:'ssaroth'},
 {n:'The Infernal Rift',camp:'The Last Bastion',campPal:{n:'The Last Bastion',f:[70,56,52],p:[110,84,64],w:[90,70,64],m:'200,80,30',kind:'ash',amb:'110,76,70'},
  pals:[PALS[4],PALS[6],{n:'The Infernal Halls',f:[110,56,46],w:[96,46,40],m:'230,90,30'}],
  out:{n:'The Burning Plains',f:[86,62,52],w:[60,36,32],m:'230,90,30',ob:'spire',kind:'ash',amb:'100,50,40'},
  mons:['imp','hound','cultist','bomber','lava','shaman','gargoyle','pitlord'],bosses:['kargoth','ashlord'],actBoss:'belzarak'},
];
const ABYSS={n:'The Abyss'};
const actOf=d=>d<=0?0:Math.min(3,Math.floor((d-1)/15));
const inAbyss=d=>d>60;
