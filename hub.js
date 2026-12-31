'use strict';
/* ============ Hearthside hub: sign-in, the room (home), scores, notes, players, profile ============
   Drawings live in room.js (window.ART). */
const $=s=>document.querySelector(s);
const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
/* Controller colors. 'wolf' is the default for new accounts and means "pick one for me": colors are handed out in join order. */
const AVC={frost:'#3f86c4',rose:'#d95f8c',moss:'#4fa65a',tangerine:'#e8842a',dusk:'#8a62c8',teal:'#2fa39a',ember:'#d4483a',gold:'#d9a520',blood:'#a83248',bone:'#a89c88'};
const AUTO=['frost','rose','moss','tangerine','dusk','teal','ember','gold'];
function color(p){if(!p)return'#8a7a6a';if(AVC[p.avatar])return AVC[p.avatar];
  // by join order, so one person choosing a color never changes anybody else's
  const i=S.members.slice().sort((a,b)=>a.created_at<b.created_at?-1:1).findIndex(x=>x.id===p.id);return AVC[AUTO[Math.max(0,i)%AUTO.length]]}
const av=(p,cls='',online)=>`<span class="av ${cls}" style="--c:${color(p&&(prof(p.id)||S.members.find(m=>m.username===p.username))||p)}">${esc(((p&&p.display)||'?').slice(0,1).toUpperCase())}${online?'<i class="on"></i>':''}</span>`;
const ago=t=>{const s=(Date.now()-new Date(t).getTime())/1000;return s<60?'just now':s<3600?Math.floor(s/60)+'m ago':s<86400?Math.floor(s/3600)+'h ago':Math.floor(s/86400)+'d ago'};
const TABS=[['home','Room'],['feed','Photos'],['boards','Scores'],['friends','Players'],['me','Me']];
let tab='home',S={members:[],friends:[],feed:[],wall:[],recent:[],champs:[],saves:{},events:[],posters:[],quota:{},room:false,matches:[],daily:false,dgames:[],dres:[],fbOK:false,fb:[]},unsub=null,unroom=null,unlive=null,unhouse=null,hb=null;
const game0=GAMES[0];let bsel={game:game0.id,board:game0.boards[0].id,cls:''};

function toast(html,ms){const t=document.createElement('div');t.className='toast';t.innerHTML=html;$('#toasts').appendChild(t);setTimeout(()=>t.remove(),ms||4200)}
$('#toasts').addEventListener('click',e=>{const b=e.target.closest('[data-join]');if(b)play(b.dataset.id,b.dataset.join)});
function fail(e){console.error(e);toast(`<span class="bad">${esc(e&&e.user?e.message:'Something went wrong. Check your connection.')}</span>`)}

/* ---------------- auth ---------------- */
let authMode='in';
/* the phone couldn't reach us: nobody has been signed out, so don't show a sign-in form that can't work */
function renderDown(){document.documentElement.classList.remove('shelled');$('#app').innerHTML=`<div id="auth"><div class="logo"><h1 class="lamp" aria-label="${esc(Hub.name)}">${ART.lamp()}</h1></div><div class="card"><h2>Can't connect right now</h2><p>Nothing is lost, and you haven't been signed out. Check your signal or Wi-Fi, then try again.</p><button class="primary" style="width:100%" id="again">Try again</button></div></div>`;
  $('#again').onclick=()=>location.reload();addEventListener('online',()=>location.reload(),{once:true})}
function renderAuth(msg){if(Hub.mode==='down')return renderDown();document.documentElement.classList.remove('shelled');
  const test=Hub.mode==='test';
  $('#app').innerHTML=`<div id="auth"><div class="logo"><h1 class="lamp" aria-label="${esc(Hub.name)}">${ART.lamp()}</h1></div>
  ${test?`<div class="banner"><b>Test mode.</b> No server is set up yet, so accounts live only on this device. Use invite code <b>TEST-0000</b> for the first account.</div>`:''}
  <div class="card"><div class="tabs2"><button data-m="in" class="${authMode==='in'?'on':''}">Sign in</button><button data-m="up" class="${authMode==='up'?'on':''}">Join with invite</button></div>
  <form id="af" autocomplete="on">
   <label for="u">Username</label><input id="u" name="username" autocomplete="username" autocapitalize="none" spellcheck="false" maxlength="16" required>
   ${authMode==='up'?`<label for="dn">Display name</label><input id="dn" maxlength="16" placeholder="What friends see"><label for="code">Invite code</label><input id="code" autocapitalize="characters" spellcheck="false" placeholder="XXXX-XXXX" required>`:''}
   <label for="pw">Password</label><input id="pw" type="password" name="password" autocomplete="${authMode==='up'?'new-password':'current-password'}" minlength="6" required>
   <div class="err" id="aerr">${esc(msg||'')}</div>
   <button class="primary" style="width:100%;margin-top:6px" type="submit">${authMode==='up'?'Create account':'Sign in'}</button></form></div>
   ${authMode==='in'?`<p class="dim small" style="text-align:center;margin-top:14px">Forgot your password? Ask whoever runs ${esc(Hub.name)} to reset it.</p>`:''}</div>`;
  $('#auth').addEventListener('click',e=>{const b=e.target.closest('[data-m]');if(b){authMode=b.dataset.m;renderAuth()}});
  $('#af').addEventListener('submit',async e=>{e.preventDefault();const btn=e.submitter||$('#af button[type=submit]');btn.disabled=true;$('#aerr').textContent='';
    try{const u=$('#u').value,pw=$('#pw').value;if(authMode==='up'){await Hub.signUp(u,pw,$('#code').value,$('#dn').value.trim()||u);await Hub.postActivity({game:'hub',kind:'join',text:`joined ${Hub.name}. Say hello!`}).catch(()=>{})}else await Hub.signIn(u,pw);start()}
    catch(err){$('#aerr').textContent=err.user?err.message:'Something went wrong. Close Hearthside, open it and try again.';btn.disabled=false;console.error(err)}})}
function renderPending(){document.documentElement.classList.remove('shelled');$('#app').innerHTML=`<div id="auth"><div class="logo"><div class="lamp">${ART.lamp()}</div></div><h1>Almost there</h1><div class="card"><p>Your account exists but hasn't used an invite yet.</p>
  <form id="pf"><label for="u">Username</label><input id="u" autocapitalize="none" maxlength="16" required><label for="code">Invite code</label><input id="code" required><div class="err" id="aerr"></div><button class="primary" style="width:100%">Finish</button></form>
  <p class="small"><a href="#" id="so">Sign out</a></p></div></div>`;
  $('#so').onclick=async e=>{e.preventDefault();await Hub.signOut();renderAuth()};
  $('#pf').onsubmit=async e=>{e.preventDefault();try{await Hub.finishSignUp($('#u').value,$('#code').value);start()}catch(err){$('#aerr').textContent=err.message}}}

/* ---------------- shell ---------------- */
function shell(){
  document.documentElement.classList.toggle('inroom',tab==='home');
  /* only #view scrolls, never the page: iPhones let a pinned bar drift when the page itself scrolls */
  document.documentElement.classList.add('shelled');scrollTo(0,0);
  const was=$('#view'),y=was&&was.dataset.t===tab?was.scrollTop:0;if(y)queueMicrotask(()=>$('#view').scrollTop=y);
  $('#app').innerHTML=`<div id="view" data-t="${tab}" tabindex="-1">${tab==='home'?`<div id="room"><div id="stage">${ROOM}</div></div>`:'<main id="main"></main>'}</div>
   <nav id="remote" aria-label="Remote control">${TABS.map(([k,n])=>`<button data-tab="${k}" class="${tab===k?'on':''}"${tab===k?' aria-current="page"':''}>${n}${k==='friends'&&incoming().length?'<i class="dot" aria-label="new request"></i>':k==='me'&&fbDot()?'<i class="dot" aria-label="new feedback"></i>':''}</button>`).join('')}</nav>`;
  $('#remote').addEventListener('click',e=>{const b=e.target.closest('[data-tab]');if(b)go(b.dataset.tab)});
  if(tab==='home'){wire($('#room'));wireShelf();fit()}
}
function go(t){tab=t;history.replaceState(null,'','#'+t);shell();$('#view').focus({preventScroll:true});render();if(t==='feed'||t==='home')Promise.all([refresh('wall'),t==='home'&&S.daily&&refreshDaily()]).then(()=>tab===t&&render());if(t==='me'&&S.fbOK)refreshFeedback().then(()=>tab===t&&!typing()&&!sheet.open&&render())}
const prof=id=>S.members.find(p=>p.id===id);
const myF=()=>S.friends.filter(f=>f.status==='accepted').map(f=>({f,p:prof(f.requester===Hub.me().id?f.addressee:f.requester)})).filter(x=>x.p);
const incoming=()=>S.friends.filter(f=>f.status==='pending'&&f.addressee===Hub.me().id);
const outgoing=()=>S.friends.filter(f=>f.status==='pending'&&f.requester===Hub.me().id);

async function refresh(what){try{
  const jobs=[];if(!what||what==='members')jobs.push(Hub.members().then(r=>S.members=r));if(!what||what==='friends')jobs.push(Hub.friendships().then(r=>S.friends=r));
  if(!what||what==='feed')jobs.push(Hub.feed(200).then(r=>S.feed=r));if(!what||what==='wall')jobs.push(Hub.wall().then(r=>S.wall=r));if(!what)jobs.push(Hub.hasPhotos().then(r=>photosOK=r).catch(()=>{}),Hub.recent().then(r=>S.recent=r).catch(()=>{}),champs(),refreshRoom(),refreshDaily(),refreshFeedback());if(!what||what==='wall')jobs.push(refreshCall());if(!what)for(const g of GAMES)jobs.push(Hub.loadSave(g.id).then(r=>S.saves[g.id]=r).catch(()=>{}));await Promise.all(jobs)}catch(e){fail(e)}}

function render(){if(tab==='home')return $('#stage')&&rHome();const m=$('#main');if(m)({boards:rBoards,friends:rFriends,feed:rFeed,me:rMe})[tab](m)}

/* ---------------- the room ---------------- */
const ROOM=`${ART.defs}<div id="floor"></div><div id="cut" aria-hidden="true"></div>
  <h1 id="sign" class="lamp" aria-label="Hearthside">${ART.lamp()}</h1>
  <section id="here" aria-label="Who's here"></section><section id="tv" aria-label="On the TV"></section><section id="shelf" aria-label="Games"></section><section id="pc" aria-label="House chat"></section><section id="news" aria-label="The Daily"></section><section id="ideas" aria-label="Suggestion box and family call"></section>
  <section id="pegs" aria-label="Away"></section><section id="snaps" aria-label="Newest photos"></section><section id="album" aria-label="Photo album"></section>
  <div id="win" role="img"></div><div id="kin"></div><div id="wall"><div id="cal"></div><div id="posts" aria-label="Posters"></div></div><div id="swagL" aria-hidden="true"></div><div id="swagR" aria-hidden="true"></div><div id="boom" aria-hidden="true">${ART.boom()}</div><div id="bean" aria-hidden="true">${ART.bean()}</div><div id="fl"></div><div id="eggs"></div>`;
let wide=true,onTV=null;
const typing=()=>{const a=document.activeElement;return!!a&&/INPUT|TEXTAREA/.test(a.tagName)};
// Only touch the page when something really changed, so heartbeats don't make the room flicker.
const put=(sel,html)=>{const e=$(sel);if(e&&e._h!==html){e._h=html;e.innerHTML=html}};

/* Laptop: one scene scaled to the window. Everything is placed on a 1280×800 sheet; the view is 1478×924, which shows a strip of
   wall above the sheet (where everyone's posters hang, at negative tops) and a little more wall each side. Phone: one tall wall you scroll down. */
function fit(){const st=$('#stage');if(!st)return;const w=$('#view').clientWidth,h=innerHeight,s=Math.min(w/1478,h/924),was=wide;wide=s>=.6;
  document.documentElement.classList.toggle('wide',wide);
  if(wide){st.style.zoom='';st.style.transform=`translate(${(w-1478*s)/2+99*s}px,${(h-924*s)/2+124*s}px) scale(${s})`}
  else{st.style.transform='';st.style.zoom=Math.min(w/390,1.5)}
  if(was!==wide&&S.members.length)rHome()}

function lastPlayed(){const L={};for(const r of S.recent)L[r.game]=new Date(r.updated_at).getTime();
  try{const l=JSON.parse(localStorage.getItem('hub-last')||'{}');if(l.uid===Hub.me().id)for(const k in l.at)L[k]=Math.max(L[k]||0,l.at[k])}catch(e){}return L}
function play(id,join){const g=GAMES.find(x=>x.id===id),uid=Hub.me().id;let l={};try{l=JSON.parse(localStorage.getItem('hub-last')||'{}')}catch(e){}
  if(l.uid!==uid)l={uid,at:{}};l.at[id]=Date.now();try{localStorage.setItem('hub-last',JSON.stringify(l))}catch(e){}location.href=g.url+(join?'?join='+encodeURIComponent(join):'')}
function sum(g){try{return g.summary(S.saves[g.id])}catch(e){return null}}
const nameSize=(n,base,room)=>Math.min(base,Math.floor(room/(n.length*.47)));

// cords from the console (the four sockets under the TV) to each controller on the rug
function cords(L,W,gap){return`<svg class="cords" aria-hidden="true">${L.map((p,i)=>{const x0=315+Math.min(i,3)*23,x=350+(i-(L.length-1)/2)*(W+gap),d=`M${x0} -18C${x0} 14 ${x} -8 ${x} ${64-W*.32}`;return`<path d="${d}" fill="none" stroke="#1b1a20" stroke-width="6"/><path d="${d}" fill="none" stroke="${color(p)}" stroke-width="3"/>`}).join('')}</svg>`}
function rHome(){const me=Hub.me(),env=ART.outside(),date=PARTY.today(),fete=PARTY.look(S.events,evName,date);document.documentElement.dataset.time=env.time;$('#stage').classList.toggle('fete',!!fete.deco);
  const all=S.members.length?S.members:[me],on=all.filter(p=>p.id===me.id||Hub.isOnline(p)).sort((a,b)=>(b.id===me.id)-(a.id===me.id)||(a.created_at<b.created_at?-1:1));
  const off=all.filter(p=>!on.includes(p)).sort((a,b)=>new Date(b.last_seen)-new Date(a.last_seen));
  const folks=all.slice().sort((a,b)=>a.created_at<b.created_at?-1:1).map(p=>({name:p.display,c:color(p)})),dress=DECOR.dress(fete.hol,{wide,time:env.time,people:folks,date});$('#stage').dataset.hol=fete.hol||'';
  /* controllers that are out: they shrink as more people turn up, then share a "+3" */
  const max=wide?10:8,show=on.length>max?on.slice(0,max-1):on,more=on.length-show.length,n=show.length+(more?1:0);
  const W=wide?(n<=4?138:n<=5?112:n<=6?90:72):(n<=3?112:84),gap=wide?18:n<=3?10:6;
  put('#here',`<div id="rug">${ART.rug()}${dress.rug||''}</div>${wide&&n<=6?cords(show,W,gap):''}<div class="pads" style="--w:${W}px;gap:${gap}px">${show.map((p,i)=>`<button class="pad" data-act="who" data-id="${esc(p.id)}" style="--c:${color(p)};--r:${[-4,3,-2,4][i%4]}deg" aria-label="${esc(p.display)} is here. ${esc(p.id===me.id?'':p.status)}"><i class="gl"></i>${ART.pad(color(p),true)}${dress.hats||fete.hats&&fete.hats.has(p.id)?PARTY.hat(color(p)==='#d95f8c'?'#3aa7b8':'#e8476c'):''}<span class="sticker" style="font-size:${nameSize(p.display,W*.18,W*.86)}px">${esc(p.display)}</span></button>`).join('')}${more?`<button class="more" data-tab2="friends">+${more}</button>`:''}</div>`);
  /* the TV: whatever you played last, or the box you just picked */
  const L=lastPlayed(),waits=x=>S.matches.some(m=>m.game===x.id),G=GAMES.slice().sort((a,b)=>waits(b)-waits(a)||(L[b.id]||0)-(L[a.id]||0)),open1=S.matches[0],g=GAMES.find(x=>x.id===(onTV||open1&&open1.game))||G[0],s=sum(g),match=S.matches.find(m=>m.game===g.id);
  put('#tv',`<div class="set">${ART.tvset(show.map(color),wide)}</div><div class="deco">${fete.deco||(env.season==='winter'?PARTY.deco('winter'):ART.deco(env.season))}</div><div id="screen">${ART.scene(g)}<div class="osd"><div class="pz">${match?`${esc(match.host).toUpperCase()} IS WAITING · ${match.players} OF ${match.seats} IN`:L[g.id]?'II LAST PLAYED '+ago(L[g.id]).toUpperCase():'NEW GAME'}</div><div class="n">${esc(g.name)}</div><div class="low"><div class="de">${esc(match&&match.title||s||g.tagline)}</div>${match?`<button id="playbtn" class="join" data-act="join" data-id="${g.id}" data-code="${match.code}">Join in</button> <button class="solo" data-act="play" data-id="${g.id}">${s?'Continue':'Play'}</button>`:`<button id="playbtn" data-act="play" data-id="${g.id}">&#9654; ${s?'Continue':'Play'}</button>`}</div></div><div class="scan"></div></div>${fete.top||''}`);
  /* the shelf: every game faces out, last played first, until there are more than it holds. Then the rest are spines in the last spot,
     and panning over them opens the whole shelf. A name tag on a cover means that person is in that game right now. */
  const soon=(window.COMING||[]).filter(c=>!GAMES.some(x=>x.id===c.id)),boxes=[...G.map(x=>({g:x})),...soon.map(x=>({g:x,soon:1}))],T=boxes.length,per=wide?4:3,cap=wide?8:9,face=T>cap?cap-1:T,hid=Math.max(0,T-face-4),rows=Math.max(wide?2:1,Math.ceil(Math.min(T,cap)/per));
  const inGame=x=>on.filter(p=>p.id!==me.id&&(p.status===x.name||p.status===`Playing ${x.name}`||String(p.status||'').startsWith(x.name+' · ')));
  const box=({g:x,soon:q},i)=>{const m=S.matches.find(m=>m.game===x.id),who1=q?[]:inGame(x),names=who1.map(p=>p.display).join(', ');return`<button class="box${q?' soon':''}${x.id===g.id?' playing':''}${i>=face?' side':''}${i>=face+4?' hid':''}" data-act="${q?'soon':'pick'}" data-id="${esc(x.id)}" style="--i:${Math.min(i,14)}" aria-label="${esc(x.name)}${q?', coming soon':x.id===g.id?', on the TV':''}${names?`. Playing now: ${esc(names)}`:''}"><span class="shell">${ART.cover(x)}${names?`<span class="ingame"><b>${esc(who1[0].display)}${who1.length>1?` +${who1.length-1}`:''}</b>playing now</span>`:''}</span><span class="spine" style="--c:${esc((x.colors||['#555'])[0])}"><b>${esc(x.name)}</b></span><span class="lbl${m?' live':''}">${q?'Coming soon':m?'Join '+esc(m.host):x.id===g.id?'On the TV':L[x.id]?ago(L[x.id]):'New'}</span></button>`};
  put('#shelf',`<div class="case" style="--cols:${wide?Math.min(5,Math.max(3,T)):3};--per:${per};--rows:${rows}"><div class="row">${boxes.slice(0,face).map(box).join('')}${T>face?`<div class="spines">${boxes.slice(face).map((b,i)=>box(b,i+face)).join('')}${hid?`<button class="morebox" data-act="shelf" aria-label="Show all ${T} games">+${hid} more</button>`:''}</div>`:''}</div>${Array.from({length:rows},(_,i)=>`<div class="plank" style="--n:${i+1}">${i===rows-1&&dress.edge||''}</div>`).join('')}</div>`);
  /* pegs: people who are away, and always one empty peg for someone new */
  const pm=off.length>4?3:off.length,peg=off.slice(0,pm);
  put('#pegs',`<div class="rail"></div><div class="row">${peg.map(p=>`<button class="peg" data-act="who" data-id="${esc(p.id)}" aria-label="${esc(p.display)} is away"><span class="nm" style="font-size:${Math.max(14,nameSize(p.display,18,66))}px">${esc(p.display)}</span>${ART.hung(color(p))}</button>`).join('')}${off.length>pm?`<button class="peg" data-tab2="friends"><span class="nm" style="font-size:18px">+${off.length-pm} more</span>${ART.hung('#8a7a6a')}</button>`:''}<button class="peg" data-act="invite" aria-label="Invite someone new"><span class="nm" style="font-size:18px">invite</span>${ART.spare()}</button></div>`);
  /* one long string: a spot to add yours, then the 12 newest photos. It slides sideways. Every photo is also in the album. */
  const pics=notes().filter(x=>x.photo),N=pics.slice(0,12),many=N.length+(photosOK?1:0),span=many>4?4:many,step=wide?86:109,end=many>4?Math.ceil(many/4)*4:many,dip=i=>{const t=(i%span+.5)/span;return Math.round(52*t*(1-t))+1},was=($('#snaps .hang')||{}).scrollLeft||0,wasH=$('#snaps')._h;
  put('#snaps',many?`<div class="hang" tabindex="-1"><div class="line" style="width:${many*step}px"><svg class="twine" viewBox="0 0 ${many*step} 30" width="${many*step}" height="30" aria-hidden="true"><path d="M0 4${Array.from({length:end/span},()=>`q${span*step/2} 26 ${span*step} 0`).join('')}" fill="none" stroke="#f0dcae" stroke-width="2.500"/>${Array.from({length:end/span+1},(_,i)=>`<circle cx="${Math.min(Math.max(i*span*step,4),many*step-4)}" cy="4" r="3.500" fill="#d9a441"/>`).slice(0,many%span?-1:undefined).join('')}</svg>${photosOK?`<button class="pol blank" data-act="write" style="--y:${dip(0)}px;--r:-2deg"><b>+</b><span>${N.length?'add a photo':'hang the first photo'}</span></button>`:''}${N.map((x,i)=>`<button class="pol" data-act="note" data-id="${x.id}" style="--y:${dip(i+(photosOK?1:0))}px;--r:${[2,-2.5,1.5,-1.5,2.5][i%5]}deg" aria-label="Photo from ${esc(who(x.user_id))}${x.meta.note?': '+esc(x.meta.note):''}">${img(x,'thumb')}<span>${esc(who(x.user_id))}${x.hearts.length?` <i>♥${x.hearts.length}</i>`:''}</span></button>`).join('')}</div></div><button class="tug l" data-act="tug" data-by="-1" aria-label="Newer photos" hidden>‹</button><button class="tug r" data-act="tug" data-by="1" aria-label="Older photos" hidden>›</button>`:'');
  if($('#snaps')._h!==wasH&&$('#snaps .hang')){const h=$('#snaps .hang');h.scrollLeft=was;h.addEventListener('scroll',tugs,{passive:true});h.addEventListener('wheel',e=>{if(wide&&Math.abs(e.deltaY)>Math.abs(e.deltaX)){e.preventDefault();h.scrollLeft+=e.deltaY}},{passive:false})}tugs();
  put('#album',pics.length?`<button class="albumb" data-tab2="feed" aria-label="Photo album, ${pics.length} photo${pics.length>1?'s':''}"><span class="bk">${ART.album()}<span class="sticker">Photo album</span></span></button>`:'');
  develop();
  rPc();
  put('#news',paperTile());put('#ideas',boxTile()+callTile());$('#stage').classList.toggle('rings',!!$('#ideas .phone'));$('#stage').classList.toggle('press',!!$('#news button'));put('#cal',calTile());put('#posts',wallPosters());hangArt();const swag=fete.swag&&!(dress.kin&&folks.length>4);put('#swagL',swag?fete.swag(0):'');put('#swagR',swag?fete.swag(1):'');
  put('#cut',dress.cut||'');put('#fl',dress.floor||'');put('#kin',dress.kin||'');put('#eggs',dress.eggs||'');
  put('#win',ART.windowPane(env)+(dress.win||''));$('#win').setAttribute('aria-label',`Outside: ${env.season}, ${env.weather}, ${env.time}`);
}
/* the house computer: the last few messages, and a box to type in. On a touch screen the box opens the full chat instead. */
let readT=0;const finger=matchMedia('(pointer:coarse)').matches,line=m=>`<p><b style="color:color-mix(in srgb,${color(prof(m.user))} 50%,#fff)">${m.me?'You':esc(who(m.user))}</b> ${esc(m.text)}</p>`;
function rPc(){const e=$('#pc');if(!e)return;if(!e.firstChild)e.innerHTML=`<div class="crt"><div class="glass"><button class="log" data-act="house" aria-label="Open the house chat"><span class="top"></span><span class="says"></span></button>${finger?'<button class="fake" data-act="house" data-type="1">Say something<i></i></button>':'<form data-form="house"><input maxlength="300" placeholder="Say something" aria-label="Message to everyone" autocomplete="off"><button>Send</button></form>'}</div><i class="led"></i></div><div class="plank"></div>`;
  const L=Hub.house.list(),n=Hub.house.unread();put('#pc .top',`<span>HOUSE CHAT</span>${n?`<em>${n} NEW</em>`:''}`);clearTimeout(readT);if(n&&n<4)readT=setTimeout(()=>pcSeen()&&Hub.house.seen(),6000);put('#pc .says',L.slice(-12).reverse().map(line).join('')||'<p>It\'s quiet in here. Say hi, and everyone sees it, even in the middle of a game.</p>')}
/* the latest big moments, and a funny award that changes daily. On the Scores page. */
const cheers=id=>{const h={};for(const x of S.wall)if(x.kind==='heart'&&x.meta&&x.meta.to===id&&!(x.user_id in h))h[x.user_id]=!!x.meta.on;return Object.keys(h).filter(k=>h[k])};
function moments(){const day=Math.floor((PARTY.today()-PARTY.today().getTimezoneOffset()*6e4)/864e5),A=funny(),i=A.length?day%A.length:0,aw=A[i],L=S.feed.slice(0,8);if(!aw&&!L.length)return'';
  return`<h2>Latest big moments</h2><div class="list moments">${aw?`<button class="item" data-act="flag" data-i="${i}"><span class="star">★</span><span class="body"><b>${esc(aw.t)}</b> ${esc(aw.p.display)}</span></button>`:''}${L.map(a=>{const c=cheers(a.id).length,x=GAMES.find(g=>g.id===a.game);return`<button class="item" data-act="news" data-id="${a.id}">${av(prof(a.user_id)||{},'sm')}<span class="body"><b>${esc(who(a.user_id))}</b> ${esc(a.text)}${x?` <span class="dim small">· ${esc(x.name)}</span>`:''}</span><span class="time">${c?`<i>♥ ${c}</i> `:''}${ago(a.created_at)}</span></button>`}).join('')}</div>${S.feed.length>8?'<p><button data-act="allnews">See them all</button></p>':''}`}
/* the full chat */
function houseLog(){const e=$('#houselog');if(!e)return;const L=Hub.house.list(),low=e.scrollHeight-e.scrollTop-e.clientHeight<60;let d='',u='';
  e.innerHTML=L.map(m=>{const t=new Date(m.at),k=t.toDateString();let h='';if(k!==d){d=k;u='';h=`<h3>${k===new Date().toDateString()?'Today':t.toLocaleDateString(undefined,{weekday:'long',month:'short',day:'numeric'})}</h3>`}const f=m.user!==u;u=m.user;
    return`${h}<div class="msg${m.me?' me':''}">${f?`<small><b>${m.me?'You':esc(who(m.user))}</b> ${t.toLocaleTimeString(undefined,{hour:'numeric',minute:'2-digit'})}</small>`:''}<p>${esc(m.text)}</p></div>`}).join('')||'<p class="dim">Nothing yet. Say hi! Everyone in Hearthside sees it, even in the middle of a game.</p>';if(low||!e._ran){e.scrollTop=1e9;e._ran=1}Hub.house.seen()}
/* keep the box above a phone's keyboard */
function fitChat(){const v=window.visualViewport;if(v&&sheet.classList.contains('chatting')){sheet.style.setProperty('--vh',v.height+'px');sheet.style.setProperty('--vt',v.offsetTop+'px');const e=$('#houselog');if(e)e.scrollTop=1e9}}
if(window.visualViewport)for(const k of['resize','scroll'])visualViewport.addEventListener(k,fitChat);
/* on screen already? then no pop-up is needed */
const pcSeen=()=>{if(document.hidden||tab!=='home')return false;const e=$('#pc .glass');if(!e)return false;const b=e.getBoundingClientRect();return b.top>=0&&b.bottom<=innerHeight-70};
Object.assign(Hub.house,{hold:()=>sheet.open&&!$('#houselog'),front:()=>!!$('#houselog')||pcSeen(),openChat:()=>ACT.house({}),go:(g,code)=>GAMES.some(x=>x.id===g)&&play(g,code)});
const liveKind=g=>g.live||(window.PLAYS||{})[g.id];
const who=id=>(prof(id)||{}).display||'Someone';
async function champs(){const L=[];GAMES.forEach(g=>g.boards.slice(0,3).forEach((b,i)=>L.push({g,b,i})));
  await Promise.all(L.map(c=>Hub.board(c.g.id,c.b.id,c.b.low,1).then(r=>c.r=r[0]).catch(()=>{})));
  S.champs=L.sort((a,b)=>!!b.r-!!a.r||a.i-b.i)}
function funny(){const M=S.members,F=S.feed,out=[],top=(t,art,why,f,src)=>{const c={};(src||F).forEach(a=>{if(f(a))c[a.user_id]=(c[a.user_id]||0)+1});const k=Object.keys(c).sort((a,b)=>c[b]-c[a])[0],p=k&&M.find(x=>x.id===k);if(p)out.push({t,art,p,why:why(c[k])})};
  const s=n=>n===1?'':'s';
  top('Most Likely to Perish','skeleton',n=>`${n} heroic ending${s(n)}. Beautifully done.`,a=>a.kind==='death');
  top('Night Owl','owl',n=>`Up to something after midnight ${n} time${s(n)}.`,a=>{const h=new Date(a.created_at).getHours();return h<5&&a.kind!=='join'});
  const away=M.filter(p=>!Hub.isOnline(p)&&p.id!==Hub.me().id&&Date.now()-new Date(p.last_seen)>2*864e5).sort((a,b)=>new Date(a.last_seen)-new Date(b.last_seen))[0];
  if(away)out.push({t:'Longest Snack Break',art:'fries',p:away,why:`Last seen ${ago(away.last_seen)}. Hope it was a good snack.`});
  top('Boss Botherer','barrel',n=>`${n} boss${n===1?'':'es'} bothered, permanently.`,a=>a.kind==='boss');
  top('Chatterbox','owl',n=>`${n} thing${s(n)} said in the house chat.`,()=>true,Hub.house.list().map(m=>({user_id:m.user})));
  const nu=M.slice().sort((a,b)=>a.created_at<b.created_at?1:-1)[0];
  if(nu)out.push({t:'Newest Player',art:'fries',p:nu,why:`Joined ${ago(nu.created_at)}. Save them a spot on the couch.`});
  return out}

/* the little arrows at each end of the photo string (laptops) */
function tugs(){const h=$('#snaps .hang');if(!h)return;$('.tug.l').hidden=h.scrollLeft<8;$('.tug.r').hidden=h.scrollLeft>h.scrollWidth-h.clientWidth-8}

/* ---- the shelf opens when a mouse rests on the spines, a finger slides across them, or a spine is tapped ---- */
let shelfT=0;
function shelfOpen(on){const e=$('#shelf');clearTimeout(shelfT);if(e&&e.classList.contains('open')!==on){e.classList.toggle('open',on);e.querySelectorAll('.side').forEach(b=>b.setAttribute('aria-expanded',on))}}
function wireShelf(){const e=$('#shelf');let x=0,y=0;
  e.addEventListener('pointerover',v=>{if(v.pointerType!=='mouse')return;clearTimeout(shelfT);if(v.target.closest('.spines')&&!e.classList.contains('open'))shelfT=setTimeout(()=>shelfOpen(true),120)});
  e.addEventListener('pointerleave',v=>{if(v.pointerType!=='mouse')return;clearTimeout(shelfT);shelfT=setTimeout(()=>shelfOpen(false),350)});
  e.addEventListener('touchstart',v=>{x=v.touches[0].clientX;y=v.touches[0].clientY},{passive:true});
  e.addEventListener('touchmove',v=>{const dx=Math.abs(v.touches[0].clientX-x),dy=Math.abs(v.touches[0].clientY-y);if(dx>18&&dx>dy*1.5&&v.target.closest('.spines'))shelfOpen(true)},{passive:true})}
addEventListener('keydown',e=>{if(e.key==='Escape'&&!sheet.open)shelfOpen(false)});
document.addEventListener('click',e=>{const s=$('#shelf');if(s&&s.classList.contains('open')&&!s.contains(e.target))shelfOpen(false)});

/* ---- photos: shrunk on this device before they're sent, which also strips the location and other hidden details ---- */
let photosOK=false;const film=new Map(),PIC=/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/;
const img=(x,size)=>x.photo?`<img class="${size==='thumb'?'thumb':'print'}" data-photo="${x.photo}" data-size="${size}" alt="Photo from ${esc(who(x.user_id))}"${size==='thumb'?'':` style="aspect-ratio:${x.ratio}"`}>`:'';
const eye=new IntersectionObserver(L=>L.forEach(v=>{if(v.isIntersecting){eye.unobserve(v.target);load(v.target)}}),{rootMargin:'300px',scrollMargin:'300px'});
function develop(){document.querySelectorAll('img[data-photo]:not([src])').forEach(i=>film.has(i.dataset.size+i.dataset.photo)?load(i):eye.observe(i))}
async function load(i){const k=i.dataset.size+i.dataset.photo;if(!film.has(k)){film.set(k,Hub.photo(+i.dataset.photo,i.dataset.size).catch(()=>null));const big=[...film.keys()].filter(x=>x.startsWith('img'));if(big.length>20)film.delete(big[0]);if(film.size>500)film.delete(film.keys().next().value)}
  const p=film.get(k),d=await p;if(d&&PIC.test(d))i.src=d;else{if(film.get(k)===p)film.delete(k);i.classList.add('lost')}}
async function shrink(file){const url=URL.createObjectURL(file);try{const im=new Image();im.src=url;await im.decode();
    const at=(max,q)=>{const s=Math.min(1,max/Math.max(im.naturalWidth,im.naturalHeight)),c=document.createElement('canvas');c.width=Math.max(1,Math.round(im.naturalWidth*s));c.height=Math.max(1,Math.round(im.naturalHeight*s));const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);x.drawImage(im,0,0,c.width,c.height);return c.toDataURL('image/jpeg',q)};
    let size=1280,q=.8,out=at(size,q);while(out.length>420000&&size>500){size*=.85;q=Math.max(.6,q-.05);out=at(size,q)}
    return{img:out,thumb:at(220,.7),w:im.naturalWidth,h:im.naturalHeight}}
  catch(e){const x=new Error("That photo couldn't be opened. Try a JPG or a screenshot of it.");x.user=true;throw x}finally{URL.revokeObjectURL(url)}}
const compose=()=>`<label class="addpic"><input type="file" accept="image/*" aria-label="Choose a photo">Choose a photo</label><div class="snap"></div><textarea maxlength="280" rows="2" placeholder="Add a caption, if you like" aria-label="Caption"></textarea><button class="primary">Hang it up</button>`;
document.addEventListener('change',async e=>{const i=e.target.closest('.addpic input');if(!i||!i.files[0])return;const f=i.closest('form'),file=i.files[0],b=f.querySelector('.primary');i.value='';b.disabled=true;
  try{f._photo=await shrink(file);f.querySelector('.snap').innerHTML=`<img class="print" alt="Your photo"><button type="button" class="link" data-unpic>Remove photo</button>`;f.querySelector('.snap img').src=f._photo.img}catch(x){fail(x)}b.disabled=false});
document.addEventListener('click',e=>{const b=e.target.closest('[data-unpic]');if(b){const f=b.closest('form');f._photo=null;f.querySelector('.snap').innerHTML=''}});

/* ---- close-ups ---- */
const sheet=$('#sheet');
function open(html){sheet.classList.remove('chatting');sheet.innerHTML=`<div class="paper">${html}</div><button class="x" data-act="close" aria-label="Close">✕</button>`;if(!sheet.open)sheet.showModal();sheet.dataset.design='';develop();hangArt()}
sheet.addEventListener('click',e=>{if(e.target===sheet)sheet.close()});sheet.addEventListener('close',()=>{sheet.dataset.note=''});
const card=(p,o)=>`<div class="prof"><span class="mini">${ART.pad(color(p),o)}</span><div><h2>${esc(p.display)}</h2><p class="dim">@${esc(p.username)}</p></div></div>`;
const ACT={...EXTRA,
  close(){sheet.close()},play(d){play(d.id)},join(d){play(d.id,d.code)},
  who(d){const p=prof(d.id)||Hub.me(),me=p.id===Hub.me().id,o=me||Hub.isOnline(p);open(`${card(p,o)}<p>${me?'You are here.':o?`Here now. ${esc(p.status||'In the hub')}.`:`Controller is on its peg. Last seen ${ago(p.last_seen)}.`}</p>${o&&!me&&GAMES.some(liveKind)?`<h3>Want to play?</h3><div class="row wants">${GAMES.filter(liveKind).map(g=>`<button class="primary" data-act="want" data-id="${esc(p.id)}" data-g="${g.id}">${esc(g.name)}</button>`).join('')}</div>`:''}${posterOf(p.id)?`<div class="picked">${art(posterOf(p.id))}</div>`:''}${me?`<button data-act="me">My profile</button>${S.room&&!posterOf(p.id)?' <button class="primary" data-act="pickposter">Pick a poster</button>':''}`:''}`)},
  me(){sheet.close();go('me')},
  invite(){open(`<h2>Room for one more</h2><p>${esc(Hub.name)} is invite-only. Make a code, send it to them, and their controller goes up on the wall.</p><button class="primary" data-act="me">Make an invite code</button>`)},
  soon(d){const c=COMING.find(x=>x.id===d.id);open(`<h2>${esc(c.name)}</h2><p>${esc(c.tagline)}</p><p class="dim">Still being made. It will be playable from this shelf when it's ready.</p>`)},
  shelf(){shelfOpen(true)},
  pick(d){shelfOpen(false);if(!wide)$('#view').scrollTo({top:$('#tv').offsetTop*(+$('#stage').style.zoom||1)-90,behavior:matchMedia('(prefers-reduced-motion:reduce)').matches?'auto':'smooth'});if(onTV===d.id)return;onTV=d.id;$('#screen').classList.add('fuzz');setTimeout(()=>{rHome();const b=$('#playbtn');if(b)b.focus({preventScroll:true})},260)},
  house(d){open(`<h2>House chat</h2><div id="houselog" tabindex="0" aria-live="polite"></div><form class="row" data-form="house"><input maxlength="300" enterkeyhint="send" placeholder="Say something" aria-label="Message to everyone" autocomplete="off"><button class="primary">Send</button></form><label class="chk"><input type="checkbox" id="hpop"${Hub.house.muted()?'':' checked'}>Show pop-ups on this device while I play</label>`);
    sheet.classList.add('chatting');fitChat();houseLog();$('#hpop').onchange=e=>Hub.house.mute(!e.target.checked);if(!finger||d.type)sheet.querySelector('form input').focus()},
  news(d){const a=S.feed.find(x=>x.id===+d.id);if(!a)return;const g=GAMES.find(x=>x.id===a.game),c=cheers(a.id),mine=c.includes(Hub.me().id);open(`<h2>${esc(who(a.user_id))}</h2><p class="big">${esc(a.text)}</p><p class="dim">${g?esc(g.name)+' · ':''}${ago(a.created_at)}</p>${c.length?`<p>Cheered by ${esc(c.map(x=>x===Hub.me().id?'you':who(x)).join(', '))}.</p>`:''}<div class="row">${a.user_id===Hub.me().id?'':`<button class="${mine?'ghost':'primary'}" data-act="cheer" data-id="${a.id}">♥ ${mine?'Take back my cheer':'Cheer'}</button>`}${g?`<button data-act="play" data-id="${g.id}">Play ${esc(g.name)}</button>`:''}</div>`)},
  async cheer(d,b){const id=+d.id;b.disabled=true;await social('heart','cheered.',{to:id,on:!cheers(id).includes(Hub.me().id)});ACT.news({id})},
  allnews(){open(`<h2>Big moments</h2>${feedList(S.feed.slice(0,60))}`)},
  async want(d,b){const p=prof(d.id),g=GAMES.find(x=>x.id===d.g);if(!p||!g)return;b.disabled=true;const k=liveKind(g),drop=!!k.drop;await Hub.house.invite(p.id,{id:g.id,name:g.name,drop});
    open(`<h2>Asked!</h2><p>${esc(p.display)} just got a pop-up with a <b>Join</b> button.</p><p>${drop?`Head in, and you'll see them when they arrive.`:`Go in and open a live match. ${esc(k.how||'')} ${esc(p.display)} is taken to it after tapping Join.`}</p><button class="primary" data-act="play" data-id="${g.id}">Go to ${esc(g.name)}</button> <button class="ghost" data-act="close">Stay here</button>`)},
  scores(d){sheet.close();bsel={game:d.g,board:d.b,cls:''};go('boards')},
  flag(d){const x=funny()[d.i];if(x)open(`<h2>${esc(x.t)}</h2><p><b>${esc(x.p.display)}</b></p><p>${esc(x.why)}</p>`)},
  tug(d){const h=$('#snaps .hang');h.scrollBy({left:d.by*(h.clientWidth-90),behavior:'smooth'})},
  turn(d){noteSheet(+d.id);const b=sheet.querySelector(`[data-by="${d.by}"]:not([disabled])`)||sheet.querySelector('.turn button:not([disabled])');if(b)b.focus()},
  write(){open(`<h2>Hang a photo</h2><form data-form="note">${compose()}</form>`)},
  note(d){noteSheet(+d.id)},
  async heart(d){const x=notes().find(n=>n.id===+d.id);if(!x)return;await social('heart','hearted a photo',{to:x.id,on:!x.hearts.includes(Hub.me().id)})},
  async unnote(d){if(d.sure!=='1'){open(`<h2>Take this down?</h2><p>It comes down for everyone, and can't be brought back.</p><button class="primary" data-act="unnote" data-id="${d.id}" data-sure="1">Take it down</button> <button class="ghost" data-act="close">Keep it</button>`);return}
    const x=notes().find(n=>n.id===+d.id);sheet.close();if(x&&x.photo)await Hub.removePhoto(x.photo);
    if(await social('unnote','took something down',{to:+d.id})){await Hub.removeActivity(+d.id).catch(()=>{});film.clear()}},
};
sheet.addEventListener('click',e=>{const b=e.target.closest('[data-act]');if(b)Promise.resolve(ACT[b.dataset.act](b.dataset,b)).catch(fail)});
addEventListener('submit',async e=>{const f=e.target.closest('[data-form]');if(!f)return;e.preventDefault();if(f.dataset.form==='house'){const i=f.querySelector('input'),b=f.querySelector('button'),t=i.value;if(!t.trim()||b.disabled)return;b.disabled=true;try{await Hub.house.send(t);i.value=''}catch(x){fail(x)}b.disabled=false;return}
  const i=f.querySelector('textarea,input:not([type=file])'),t=i.value.trim(),b=f.querySelector('button.primary,button.sm'),pic=f._photo,isNote=f.dataset.form==='note';if(b.disabled)return;if(isNote&&!pic){f.querySelector('.snap').innerHTML='<p class="err" role="alert">Choose a photo first.</p>';return}if(!isNote&&!t)return;b.disabled=true;let ok=false,pid=null;
  try{if(pic)pid=await Hub.addPhoto(pic);
    ok=isNote?await social('note','shared a photo',{note:t,photo:pid,w:pic.w,h:pic.h}):await social('reply',`wrote back: “${t.slice(0,150)}”`,{note:t,to:+f.dataset.id});
    if(!ok&&pid)Hub.removePhoto(pid).catch(()=>{})}catch(x){fail(x)}
  b.disabled=false;if(ok){i.value='';i.blur();f._photo=null;const n=f.querySelector('.snap');if(n)n.innerHTML='';if(isNote&&sheet.open)sheet.close();render()}});
const hearth=x=>{const mine=x.hearts.includes(Hub.me().id);return`<button class="heart${mine?' on':''}" data-act="heart" data-id="${x.id}" aria-pressed="${mine}" aria-label="Heart this">♥ ${x.hearts.length||''}</button>`};
const thread=x=>`<div class="nhead">${av(prof(x.user_id),'sm')}<b>${esc(who(x.user_id))}</b><small class="dim">${ago(x.created_at)}</small></div>${img(x,'img')}${x.meta.note?`<p class="ntext">${esc(x.meta.note)}</p>`:''}${x.replies.map(r=>`<p class="reply"><b>${esc(who(r.user_id))}</b> ${esc(r.meta.note)}</p>`).join('')}
  <div class="nacts">${hearth(x)}${x.user_id===Hub.me().id?`<button class="link" data-act="unnote" data-id="${x.id}">Take down</button>`:''}</div>
  <form class="row" data-form="reply" data-id="${x.id}"><input maxlength="200" placeholder="Write back" aria-label="Write back"><button class="sm">Send</button></form>`;
function noteSheet(id){const x=notes().find(n=>n.id===id);if(!x)return sheet.close();const P=x.photo?notes().filter(n=>n.photo):[],i=P.indexOf(x),to=(j,t,l)=>`<button class="ghost" data-act="turn" data-by="${j-i}" ${P[j]?`data-id="${P[j].id}"`:'disabled'} aria-label="${l}">${t}</button>`;
  open((P.length>1?`<div class="turn">${to(i-1,'‹','Newer photo')}<span>${i+1} of ${P.length}</span>${to(i+1,'›','Older photo')}</div>`:'')+thread(x));sheet.dataset.note=id}
/* in a photo's close-up, swipe or use the arrow keys for the next one */
let sx=0,sy=0;const turnBy=n=>{const b=sheet.querySelector(`.turn [data-by="${n}"]:not([disabled])`);if(b)b.click()};
sheet.addEventListener('touchstart',e=>{const t=e.touches[0];sx=e.touches.length===1&&e.target.closest('.print')?t.clientX:0;sy=t.clientY},{passive:true});
sheet.addEventListener('touchend',e=>{if(!sx)return;const t=e.changedTouches[0],dx=t.clientX-sx;if(Math.abs(dx)>45&&Math.abs(dx)>Math.abs(t.clientY-sy)*1.5)turnBy(dx<0?1:-1);sx=0},{passive:true});
sheet.addEventListener('keydown',e=>{if(!typing()&&(e.key==='ArrowRight'||e.key==='ArrowLeft'))turnBy(e.key==='ArrowRight'?1:-1)});

/* Notes, replies, hearts and take-downs are all rows in the activity table; this folds them together.
   A take-down only counts when it comes from the person who wrote the note. */
let wallOf=null,noteL=[];
function notes(){const W=S.wall;if(W===wallOf)return noteL;const str=v=>typeof v==='string'&&v,gone=new Set(),H=new Map(),R=new Map(),at=(M,k,v)=>M.has(k)?M.get(k).push(v):M.set(k,[v]);
  for(const r of W){if(!r.meta)continue;if(r.kind==='unnote')gone.add(r.user_id+'|'+r.meta.to);else if(r.kind==='heart')at(H,r.meta.to,r);else if(r.kind==='reply'&&str(r.meta.note))at(R,r.meta.to,r)}
  const n=v=>Number.isFinite(+v)&&+v>0?+v:0;wallOf=W;
  return noteL=W.filter(r=>r.kind==='note'&&r.meta&&(str(r.meta.note)||r.meta.photo>0)&&!gone.has(r.user_id+'|'+r.id)).map(r=>{const h={};
    for(const x of H.get(r.id)||[])if(!(x.user_id in h))h[x.user_id]=!!x.meta.on;// newest first, so the first one seen is current
    return Object.assign({},r,{photo:n(r.meta.photo),ratio:n(r.meta.w)&&n(r.meta.h)?n(r.meta.w)+'/'+n(r.meta.h):'4/3',hearts:Object.keys(h).filter(k=>h[k]),replies:(R.get(r.id)||[]).slice().reverse()})})}
async function social(kind,text,meta){try{await Hub.postActivity({game:'hub',kind,text,meta});await refresh('wall');render();if(sheet.open&&sheet.dataset.note)noteSheet(+sheet.dataset.note);return true}catch(e){fail(e);return false}}

/* ---------------- boards ---------------- */
async function rBoards(m){const g=GAMES.find(x=>x.id===bsel.game)||game0,B=g.boards.find(b=>b.id===bsel.board)||g.boards[0];
  m.innerHTML=`<h1>High scores</h1>${GAMES.length>1?`<div class="chips">${GAMES.map(x=>`<button data-bg="${x.id}" class="${x.id===g.id?'on':''}">${esc(x.name)}</button>`).join('')}</div>`:''}
  <div class="cups">${ART.defs}${S.champs.filter(c=>c.g===g).sort((a,b)=>a.i-b.i).map((c,i)=>`<button class="cup" data-bb="${c.b.id}" aria-label="${esc(c.b.n)}: ${c.r?esc(who(c.r.user_id)):'up for grabs'}">${ART.trophy(i?i===1?'act':'star':'crown',c.r?color(prof(c.r.user_id)):null,i)}<span class="plate"><b>${esc(c.b.n)}</b>${c.r?esc(who(c.r.user_id)):'Up for grabs'}</span></button>`).join('')}</div>
  <div class="chips">${g.boards.map(b=>`<button data-bb="${b.id}" class="${b.id===B.id?'on':''}">${esc(b.n)}</button>`).join('')}</div>
  <div class="chips"><button data-bc="" class="${!bsel.cls?'on':''}">All classes</button>${Object.entries(g.classes).map(([k,n])=>`<button data-bc="${k}" class="${bsel.cls===k?'on':''}">${esc(n)}</button>`).join('')}</div>
  <div id="btab" class="card" style="padding:6px 8px"><p class="dim small" style="padding:8px">Loading…</p></div>${moments()}`;
  wire(m);
  try{let rows=await Hub.board(g.id,B.id,B.low,100);if(bsel.cls)rows=rows.filter(r=>r.cls===bsel.cls);rows=rows.slice(0,50);const me=Hub.me();
    $('#btab').innerHTML=rows.length?`<table><thead><tr><th>#</th><th>Player</th><th>Hero</th><th class="hide-sm">Class</th><th style="text-align:right">${esc(B.n)}</th></tr></thead><tbody>${rows.map((r,i)=>{const p=r.profiles||{};
      return`<tr class="r${i+1} ${r.user_id===me.id?'me':''}"><td class="rank">${i+1}</td><td><span class="who">${av(p,'sm')}${esc(p.display||'?')}</span></td><td>${esc(r.hero)}${r.hc?'<span class="tag hc">HC</span>':''}${r.diff?`<span class="tag d${r.diff}">${esc(g.diffs[r.diff]||'')}</span>`:''}</td><td class="hide-sm dim">${esc(g.classes[r.cls]||r.cls)}</td><td class="v">${esc(B.fmt(+r.value))}</td></tr>`}).join('')}</tbody></table>`
      :`<p class="empty" style="padding:10px">No entries yet. ${B.low?'Clear the act to set the first time.':'Go set the first record!'}</p>`}catch(e){fail(e)}}

/* ---------------- friends ---------------- */
function rFriends(m){const me=Hub.me(),fr=myF(),inc=incoming(),out=outgoing(),fids=new Set(S.friends.flatMap(f=>[f.requester,f.addressee]));
  const others=S.members.filter(p=>p.id!==me.id&&!fids.has(p.id));
  m.innerHTML=`<h1>Players</h1><p class="lead">Everyone in ${esc(Hub.name)}. Got someone to add? <button class="link" data-tab2="me">Make an invite code</button></p><h2>Friends</h2><form id="addf" class="row"><input id="fu" placeholder="Add by username" autocapitalize="none" spellcheck="false" style="flex:1;min-width:180px"><button class="primary">Add</button></form>
  ${inc.length?`<h2>Requests</h2><div class="list">${inc.map(f=>{const p=prof(f.requester);return p?`<div class="item">${av(p)}<div class="body"><b>${esc(p.display)}</b><div class="s">@${esc(p.username)} wants to be friends</div></div><div class="acts"><button class="sm primary" data-acc="${f.id}">Accept</button><button class="sm ghost" data-dec="${f.id}">Ignore</button></div></div>`:''}).join('')}</div>`:''}
  <h2>Your friends</h2><div class="list">${fr.length?fr.sort((a,b)=>Hub.isOnline(b.p)-Hub.isOnline(a.p)).map(({f,p})=>{const o=Hub.isOnline(p);return`<div class="item">${av(p,'',o)}<div class="body"><b>${esc(p.display)}</b><div class="s">${o?esc(p.status||'In the hub'):'Last seen '+ago(p.last_seen)}</div></div><div class="acts"><button class="sm ghost" data-unf="${f.id}" aria-label="Remove friend">✕</button></div></div>`}).join(''):`<div class="empty">No friends yet. Add someone by username, or pick from the players below.</div>`}</div>
  ${out.length?`<h2>Sent</h2><div class="list">${out.map(f=>{const p=prof(f.addressee);return p?`<div class="item">${av(p)}<div class="body"><b>${esc(p.display)}</b><div class="s">Waiting for them to accept</div></div><div class="acts"><button class="sm ghost" data-unf="${f.id}">Cancel</button></div></div>`:''}).join('')}</div>`:''}
  ${others.length?`<h2>Other players</h2><div class="list">${others.map(p=>`<div class="item">${av(p,'',Hub.isOnline(p))}<div class="body"><b>${esc(p.display)}</b><div class="s">@${esc(p.username)}</div></div><div class="acts"><button class="sm" data-addu="${esc(p.username)}">Add</button></div></div>`).join('')}</div>`:''}`;
  $('#addf').onsubmit=async e=>{e.preventDefault();try{await Hub.requestFriend($('#fu').value);toast('Friend request sent.');await refresh('friends');rFriends(m)}catch(err){fail(err)}};
  wire(m)}

/* ---------------- feed ---------------- */
function feedList(L){return L.length?`<div class="list feed">${L.map(a=>{const p=a.profiles||prof(a.user_id)||{};const g=GAMES.find(x=>x.id===a.game);
  return`<div class="item k-${esc(a.kind)}">${av(p,'sm')}<div class="body"><b>${esc(p.display||'?')}</b> ${esc(a.text)}${g?` <span class="dim small">· ${esc(g.name)}</span>`:''}</div><span class="time">${ago(a.created_at)}</span></div>`}).join('')}</div>`:`<div class="empty">Nothing yet. Boss kills, legendary finds and Hardcore deaths will show up here.</div>`}
/* the photo album: every photo, on a page for each month, newest first */
function rFeed(m){const N=notes(),P=N.filter(x=>x.photo),old=N.filter(x=>!x.photo),M=new Map();for(const x of P){const k=new Date(x.created_at).toLocaleDateString('en-US',{month:'long',year:'numeric'});M.has(k)?M.get(k).push(x):M.set(k,[x])}
  const html=`<h1>Photo album</h1>${photosOK?'<p><button class="primary" data-act="write">Add a photo</button></p>':''}
  ${P.length?[...M].map(([k,L])=>`<section class="leaf"><h2>${k}</h2><div class="prints">${L.map(x=>`<button data-act="note" data-id="${x.id}" aria-label="Photo from ${esc(who(x.user_id))}${x.meta.note?': '+esc(x.meta.note):''}"><span class="mount">${img(x,'thumb')}</span><span class="by">${esc(who(x.user_id))}${x.hearts.length?` <i>♥${x.hearts.length}</i>`:''}</span></button>`).join('')}</div></section>`).join(''):'<div class="empty">No photos in the album yet.</div>'}
  ${old.length?`<details class="oldnotes"><summary>Notes from the old blackboard (${old.length})</summary><div class="notes">${old.map(x=>`<article class="card note">${thread(x)}</article>`).join('')}</div></details>`:''}`,was=m.querySelector('#pages');
  if(!was||was._h!==html){const o=m.querySelector('.oldnotes[open]');m.innerHTML=`<div id="pages">${html}</div>`;$('#pages')._h=html;if(o&&m.querySelector('.oldnotes'))m.querySelector('.oldnotes').open=true}
  wire(m);develop()}

/* ---------------- profile ---------------- */
async function rMe(m){const me=Hub.me();
  const standalone=matchMedia('(display-mode: standalone)').matches||navigator.standalone,ios=/iP(hone|ad|od)/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
  m.innerHTML=`<h1>Me</h1>${ios&&!standalone?`<div class="banner">For the full-screen app: tap <b>Share</b>, then <b>Add to Home Screen</b>, and open ${esc(Hub.name)} from its icon.</div>`:''}<div class="card"><div class="prof">${av(me,'lg')}<div><h2>${esc(me.display)}</h2><span class="dim">@${esc(me.username)}</span></div></div>
   <label for="dn">Display name</label><div class="row"><input id="dn" value="${esc(me.display)}" maxlength="16" style="flex:1"><button class="sm" id="sdn">Save</button></div>
   <label>Controller color</label><div class="swatches"><button data-avc="wolf" class="auto ${AVC[me.avatar]?'':'on'}">Pick for me</button>${Object.entries(AVC).map(([k,c])=>`<button data-avc="${k}" class="${me.avatar===k?'on':''}" style="background:${c}" aria-label="${k}"></button>`).join('')}</div></div>
  ${posterCard()}${fbCard()}${dailyCard()}${liveCard()}
  <h2>Invite someone</h2><div class="card"><p class="small dim" style="margin-top:0">${esc(Hub.name)} is invite-only. Make a code and send it to them with the link to this page. Each code works once.</p>
   <button class="primary" id="mkinv">Create invite code</button><div id="invs" class="list" style="margin-top:12px"></div></div>
  <h2>Account</h2><div class="card"><label for="npw">New password</label><div class="row"><input id="npw" type="password" autocomplete="new-password" minlength="6" style="flex:1"><button class="sm" id="spw">Change</button></div>
   <div style="margin-top:16px" class="row"><button class="ghost" id="out">Sign out</button></div>
   <p class="dim small">${Hub.mode==='test'?'Test mode: data is stored on this device only.':'Signed in to '+esc(Hub.name)+'.'}</p></div>`;
  $('#sdn').onclick=async()=>{const v=$('#dn').value.trim();if(v.length<3)return toast('Display names need at least 3 characters.');try{await Hub.updateProfile({display:v.slice(0,16)});toast('Saved.');shell();render()}catch(e){fail(e)}};
  m.querySelectorAll('[data-avc]').forEach(b=>b.onclick=async()=>{try{await Hub.updateProfile({avatar:b.dataset.avc});await refresh('members');render()}catch(e){fail(e)}});
  $('#spw').onclick=async()=>{try{await Hub.changePassword($('#npw').value);$('#npw').value='';toast('Password changed.')}catch(e){fail(e)}};
  $('#out').onclick=async()=>{await Hub.signOut();localStorage.removeItem('hub-uid');stopLive();if(sheet.open)sheet.close();S.recent=[];S.saves={};S.quota={};S.room=S.daily=S.fbOK=false;S.dres=[];S.fb=[];drawn.clear();onTV=null;tab='home';history.replaceState(null,'','#home');document.documentElement.classList.remove('inroom');renderAuth()};
  const li=async()=>{try{const L=await Hub.myInvites();$('#invs').innerHTML=L.map(i=>`<div class="item"><div class="body"><span class="inv-code">${esc(i.code)}</span><div class="s">${i.used_by?'Used by '+esc((prof(i.used_by)||{}).display||'someone'):'Not used yet'}</div></div>${i.used_by?'':`<div class="acts"><button class="sm" data-copy="${esc(i.code)}">Copy</button></div>`}</div>`).join('')}catch(e){fail(e)}};
  $('#mkinv').onclick=async()=>{try{await Hub.createInvite();li()}catch(e){fail(e)}};
  $('#invs').addEventListener('click',e=>{const b=e.target.closest('[data-copy]');if(!b)return;const t=`Join me on ${Hub.name}! ${location.href.split('#')[0]}  Invite code: ${b.dataset.copy}`;
    if(navigator.share)navigator.share({text:t}).catch(()=>{});else navigator.clipboard.writeText(t).then(()=>toast('Copied the invite message.'),()=>toast(esc(t)))});
  li();wire(m);hangArt();fillLive()}

/* ---------------- wiring ---------------- */
function wire(m){m.onclick=async e=>{const b=e.target.closest('button');if(!b)return;const d=b.dataset;
  if(d.play){const g=GAMES.find(x=>x.id===d.play);location.href=g.url;return}
  if(d.goboard){bsel.game=d.goboard;return go('boards')}
  if(d.tab2)return go(d.tab2);
  if(b.matches('.side')&&!$('#shelf').classList.contains('open'))return shelfOpen(true);
  if(d.act)return ACT[d.act](d,b);
  if(d.bg!=null){bsel.game=d.bg;bsel.board=(GAMES.find(x=>x.id===d.bg)||game0).boards[0].id;render();return}
  if(d.bb!=null){bsel.board=d.bb;render();return}if(d.bc!=null){bsel.cls=d.bc;render();return}
  try{if(d.acc){await Hub.respondFriend(+d.acc,true);toast('You are now friends.')}else if(d.dec)await Hub.respondFriend(+d.dec,false);else if(d.unf)await Hub.removeFriend(+d.unf);else if(d.addu){await Hub.requestFriend(d.addu);toast('Friend request sent.')}else return;
    await refresh('friends');shell();render()}catch(err){fail(err)}}}

function stopLive(){if(unsub)unsub();if(unroom)unroom();if(unlive)unlive();unsub=unroom=unlive=null;if(unhouse)unhouse();unhouse=null;S.matches=[];dz.busy=0;clearInterval(hb)}
function startLive(){stopLive();const beat=()=>Hub.heartbeat('In the hub').catch(()=>{});beat();hb=setInterval(()=>{beat();Promise.all([refresh('members'),tab==='home'&&tickDaily()]).then(()=>{if(tab==='home'||tab==='friends'&&!typing())render()})},45000);
  if(S.room)unroom=Hub.watchRoom(async()=>{await refreshRoom();if(tab==='home')render()});
  /* matches waiting for players, and a nudge the moment someone opens or leaves the hub */
  let here='',told=new Set(),nudge=0;unlive=Hub.watchMatches(L=>{const me=Hub.me();if(!me)return;const h=(L.here||[]).slice().sort().join();if(h!==here){here=h;clearTimeout(nudge);nudge=setTimeout(()=>Hub.me()&&refresh('members').then(()=>{if(tab==='home'||tab==='friends'&&!typing())render()}),1500)}
    S.matches=L.filter(m=>!m.full&&m.hostId!==me.id&&GAMES.some(g=>g.id===m.game));
    for(const m of S.matches){const k=m.game+m.code,g=GAMES.find(x=>x.id===m.game);if(!told.has(k)&&tab!=='home')toast(`<span><b>${esc(m.host)}</b> started ${esc(g.name)}</span><button data-join="${m.code}" data-id="${esc(m.game)}">Join</button>`,9000);told.add(k)}if(tab==='home')render()},{here:true});
  Hub.house.start();unhouse=Hub.house.on(()=>{if($('#houselog'))houseLog();if(tab==='home')rPc()});
  unsub=Hub.subscribe(async(kind,row)=>{const me=Hub.me();if(!me||row&&(row.kind==='say'||row.kind==='invite'))return;
    if(kind==='activity'){await refresh('feed');if(row&&row.user_id!==me.id){const p=prof(row.user_id);if(p)toast(`${av(p,'sm')}<span><b>${esc(p.display)}</b> ${esc(row.text)}</span>`)}}
    else if(kind==='social'){await refresh('wall');if(row&&row.user_id!==me.id&&(row.kind==='note'||row.kind==='reply')){const p=prof(row.user_id);if(p)toast(`${av(p,'sm')}<span><b>${esc(p.display)}</b> ${row.kind==='reply'?'wrote back':row.meta&&row.meta.photo?'shared a photo':'left a note'}</span>`)}
      if(row&&row.kind==='heart'&&row.user_id!==me.id&&row.meta&&row.meta.on){const a=S.feed.find(x=>x.id===row.meta.to&&x.user_id===me.id);if(a)toast(`<span><b>${esc(who(row.user_id))}</b> cheered: you ${esc(a.text)}</span>`)}}
    else if(kind==='friends'){await refresh('friends');if(row&&row.addressee===me.id&&row.status==='pending'){const p=prof(row.requester);if(p)toast(`${av(p,'sm')}<span><b>${esc(p.display)}</b> sent you a friend request</span>`)}if(!typing())shell()}
    else await refresh();if(tab!=='me'&&tab!=='boards'&&!typing())render()})}

addEventListener('hashchange',()=>{const t=location.hash.slice(1);if(Hub.me()&&TABS.some(x=>x[0]===t)&&t!==tab){go(t)}});
async function start(){const me=Hub.me();if((!me||me.pending)&&Hub.netDown&&Hub.netDown())return renderDown();if(!me)return renderAuth();if(me.pending)return renderPending();localStorage.setItem('hub-uid',me.id);
  tab=(location.hash||'').slice(1)||tab;if(!TABS.some(t=>t[0]===tab))tab='home';
  await refresh();shell();render();startLive()}
ART.paint();addEventListener('resize',fit);
/* closing the iPhone keyboard can leave the whole page nudged up */
addEventListener('focusout',()=>setTimeout(()=>{if($('#view')&&!typing()&&(scrollX||scrollY))scrollTo(0,0)},60));
(async()=>{if('serviceWorker' in navigator&&location.protocol==='https:')navigator.serviceWorker.register('sw.js').catch(()=>{});
  try{await Hub.init()}catch(e){console.error(e)}start()})();
