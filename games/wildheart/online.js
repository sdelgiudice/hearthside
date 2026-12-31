'use strict';
/* ============ Wildheart ↔ hub bridge: cloud saves, leaderboards, activity, presence ============
   Loaded before the game scripts. The game calls ONLINE.boot/save/event/exit (see hubEvent in core.js). */
(function(){
if(typeof window.Hub==='undefined')return; // standalone: no hub
const GAME='wildheart',HUB_URL='../../index.html';
const uid=localStorage.getItem('hub-uid');
if(!uid&&Hub.mode!=='down'){location.replace(HUB_URL);return}
const sfx=uid?'-'+uid:'';
window.ONLINE_KEYS={save:'wh-chars'+sfx,stash:'wh-stash'+sfx,tabs:'wh-tabs'+sfx,old:'wh-old'+sfx};
const DEL_K='wh-deleted'+sfx,AT_K='wh-savedat'+sfx;
document.addEventListener('DOMContentLoaded',()=>document.body.classList.add('online'));
const DIFF=['Normal','Veteran','Nightmare','Hell'],ROMAN=['I','II','III','IV'];
const J=(k,f)=>{try{return JSON.parse(localStorage.getItem(k))||f}catch(e){return f}};
let ready=false,timer=null,pending=null,beat=null,lastStatus='';
const best={};// heroId|board → best posted this session

function clsName(){return(CLASSES[P.cls||'druid']||{n:'hero'}).n}
function who(){return`${P.name} (level ${P.lvl} ${P.spec&&SPECS[P.spec]?SPECS[P.spec].title:clsName()}${P.diff?' · '+DIFF[P.diff]:''}${P.hc?' · Hardcore':''})`}
function score(board,value,low){if(!P||value==null||!isFinite(value))return;const k=P.id+'|'+board,b=best[k];if(b!=null&&(low?value>=b:value<=b))return;best[k]=value;
  Hub.postScore({game:GAME,board,heroId:P.id,hero:P.name,cls:P.cls||'druid',diff:P.diff||0,hc:!!P.hc,value,lowerBetter:!!low}).catch(e=>{delete best[k];console.warn('score',e)})}
function post(kind,text,meta){Hub.postActivity({game:GAME,kind,text,meta:meta||{}}).catch(e=>console.warn('activity',e))}
function fmt(s){s=Math.round(s);const h=Math.floor(s/3600),m=Math.floor(s/60)%60,x=s%60;return(h?h+':'+String(m).padStart(2,'0'):m)+':'+String(x).padStart(2,'0')}

function merge(local,cloud){
  const del=new Set([...(cloud&&cloud.deleted||[]),...J(DEL_K,[])]),map=new Map();
  for(const c of(cloud&&cloud.chars)||[])map.set(c.id,c);
  for(const c of(local.chars)||[]){const o=map.get(c.id);if(!o||((c.stats||{}).time||0)>((o.stats||{}).time||0))map.set(c.id,c)}
  const lt=+localStorage.getItem(AT_K)||0,newer=cloud&&(cloud.savedAt||0)>lt?cloud:local,older=newer===cloud?local:cloud||{};
  return{chars:[...map.values()].filter(c=>!del.has(c.id)),last:0,stash:newer.stash&&newer.stash.length?newer.stash:older.stash||[],tabs:newer.tabs&&newer.tabs.length?newer.tabs:older.tabs||[],deleted:[...del]}}

async function push(){clearTimeout(timer);timer=null;if(!pending)return;const d=pending;pending=null;
  try{await Hub.putSave(GAME,d)}catch(e){pending=pending||d;console.warn('cloud save failed',e);timer=setTimeout(push,20000)}}

function status(){if(!P||!G)return'Playing Wildheart';return`Wildheart · ${P.name} · ${G.town?G.pal.n:G.secret?'the Bramble Court':'Floor '+G.depth}`}
function startBeat(){const f=()=>{const s=status();Hub.heartbeat(s).catch(()=>{});lastStatus=s};f();beat=setInterval(f,45000)}

window.ONLINE={
  async boot(){
    try{await Hub.init()}catch(e){console.warn(e)}
    const me=Hub.me();
    if(!me){if(Hub.mode==='down'){ready=false;return null}location.replace(HUB_URL);return new Promise(()=>{})}
    if(me.id!==uid){localStorage.setItem('hub-uid',me.id);location.reload();return new Promise(()=>{})}
    const local={chars:J(ONLINE_KEYS.save,{}).chars||[],stash:J(ONLINE_KEYS.stash,[]),tabs:J(ONLINE_KEYS.tabs,[])};
    let cloud=null;try{cloud=await Hub.loadSave(GAME)}catch(e){console.warn('cloud load failed',e);setTimeout(()=>typeof msg==='function'&&msg('Playing offline: your progress will sync when you reconnect.','bad'),1500)}
    const m=merge(local,cloud);ready=true;startBeat();
    Hub.subscribe((kind,row)=>{if(kind==='activity'&&row&&row.user_id!==me.id&&typeof msg==='function'&&started){Hub.members().then(L=>{const p=L.find(x=>x.id===row.user_id);if(p)msg(`${p.display} ${row.text}`,'c-magic')}).catch(()=>{})}});
    return m},
  save(d){if(!ready)return;const data={v:2,chars:d.chars,stash:d.stash,tabs:d.tabs,deleted:J(DEL_K,[]),savedAt:Date.now()};localStorage.setItem(AT_K,String(data.savedAt));pending=data;
    if(!timer)timer=setTimeout(push,3000);if(status()!==lastStatus&&P){lastStatus=status();Hub.heartbeat(lastStatus).catch(()=>{})}},
  flush(){return push()},
  /* House chat pop-ups (Hub.house): wait while something is after you, and pause the game when a reply is started. */
  busy(){return!!(started&&!paused&&P&&G&&!P.dead&&!G.town&&G.mons.some(m=>!m.dead&&m.aggro&&dist(m,P)<9))},
  pause(){if(started&&!paused&&P&&!P.dead)setPause(true)},
  /* "Update available → Refresh": save the hero right now, then push to the cloud before the page reloads. */
  async beforeReload(){try{if(typeof save==='function'&&typeof P!=='undefined'&&P)save()}catch(e){}return push()},
  event(k,d){if(k==='delete'){const L=J(DEL_K,[]);if(!L.includes(d.id)){L.push(d.id);localStorage.setItem(DEL_K,JSON.stringify(L))}return}
    if(!ready||!P)return;
    if(k==='floor'){score('deepest',d.depth);if(P.hc)score('deepest_hc',d.depth);
      if(d.depth>1&&d.depth<=61&&(d.depth-1)%15===0&&d.depth>=(P.deepest||0))post('act',d.depth===61?`${who()} entered the endless Abyss.`:`${who()} reached Act ${ROMAN[(d.depth-1)/15]}: ${ACTS[(d.depth-1)/15].n}.`)}
    else if(k==='boss'){score('bosses',P.stats.bosses||0);if(d.act||d.secret||d.depth%5===0)post('boss',`${who()} slew ${d.n}${d.secret?' in the Bramble Court':' on floor '+d.depth}.`)}
    else if(k==='actclear'){score('act'+d.act,d.sec,true);post('act',`${who()} cleared Act ${ROMAN[d.act-1]} in ${fmt(d.sec)} of play.`)}
    else if(k==='level'){score('level',d.lvl);if(d.lvl%5===0)post('level',`${who()} reached level ${d.lvl}.`)}
    else if(k==='loot'){if(d.rar==='legendary'||d.rar==='unique')post('loot',`${who()} found ${d.rar==='legendary'?'the legendary ':''}${d.name}.`,{rar:d.rar})}
    else if(k==='drip'){post('loot',`${who()} unlocked the ${d.n} for their wardrobe.`,{drip:d.k})}
    else if(k==='death'){if(P.hc)post('death',`${who()} fell on ${d.town?'safe ground':'floor '+d.depth}. A Hardcore hero is lost forever.`)}},
  async exit(){try{await push()}catch(e){}location.href=HUB_URL}
};
addEventListener('visibilitychange',()=>{if(document.hidden)push()});
addEventListener('pagehide',()=>push());
})();
