'use strict';
/* ============ Hearthside hub: sign-in, library, leaderboards, friends, feed, profile ============ */
const $=s=>document.querySelector(s);
const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const AVC={wolf:'#8a5a2a',ember:'#c0502a',frost:'#3a7ab0',moss:'#4a7a3a',dusk:'#6a3a8a',bone:'#8a8270',blood:'#9a1a1a',gold:'#b08a2a'};
const av=(p,cls='',online)=>`<span class="av ${cls}" style="--c:${AVC[p&&p.avatar]||AVC.wolf}">${esc(((p&&p.display)||'?').slice(0,1).toUpperCase())}${online?'<i class="on"></i>':''}</span>`;
const ago=t=>{const s=(Date.now()-new Date(t).getTime())/1000;return s<60?'just now':s<3600?Math.floor(s/60)+'m ago':s<86400?Math.floor(s/3600)+'h ago':Math.floor(s/86400)+'d ago'};
const ICON={home:'<path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',boards:'<path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0zM7 6H4v2a3 3 0 0 0 3 3M17 6h3v2a3 3 0 0 1-3 3"/>',
  friends:'<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0M16 4.5a3.5 3.5 0 0 1 0 7M18 14a6 6 0 0 1 3.5 6"/>',feed:'<path d="M4 6h16M4 12h16M4 18h10"/>',me:'<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>'};
const TABS=[['home','Home'],['boards','Boards'],['friends','Friends'],['feed','Activity'],['me','Profile']];
let tab='home',S={members:[],friends:[],feed:[],saves:{}},unsub=null,hb=null;
const game0=GAMES[0];let bsel={game:game0.id,board:game0.boards[0].id,cls:''};

function toast(html){const t=document.createElement('div');t.className='toast';t.innerHTML=html;$('#toasts').appendChild(t);setTimeout(()=>t.remove(),4200)}
function fail(e){console.error(e);toast(`<span class="bad">${esc(e&&e.user?e.message:'Something went wrong. Check your connection.')}</span>`)}

/* ---------------- auth ---------------- */
let authMode='in';
function renderAuth(msg){
  const test=Hub.mode==='test';
  $('#app').innerHTML=`<div id="auth"><div class="logo"><div class="sigil"></div><h1>${esc(Hub.name)}</h1><p class="dim" style="margin:0">Your family's game room</p></div>
  ${Hub.mode==='down'?`<div class="banner bad">Can't reach the game server right now. Check your connection and reload.</div>`:''}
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
    catch(err){$('#aerr').textContent=err.user?err.message:'Could not reach the server.';btn.disabled=false;console.error(err)}})}
function renderPending(){$('#app').innerHTML=`<div id="auth"><div class="logo"><div class="sigil"></div><h1>Almost there</h1></div><div class="card"><p>Your account exists but hasn't used an invite yet.</p>
  <form id="pf"><label for="u">Username</label><input id="u" autocapitalize="none" maxlength="16" required><label for="code">Invite code</label><input id="code" required><div class="err" id="aerr"></div><button class="primary" style="width:100%">Finish</button></form>
  <p class="small"><a href="#" id="so">Sign out</a></p></div></div>`;
  $('#so').onclick=async e=>{e.preventDefault();await Hub.signOut();renderAuth()};
  $('#pf').onsubmit=async e=>{e.preventDefault();try{await Hub.finishSignUp($('#u').value,$('#code').value);start()}catch(err){$('#aerr').textContent=err.message}}}

/* ---------------- shell ---------------- */
function shell(){
  $('#app').innerHTML=`<header id="top"><div class="brand"><i></i><h1>${esc(Hub.name)}</h1></div></header>
   <nav id="nav">${TABS.map(([k,n])=>`<button data-tab="${k}" class="${tab===k?'on':''}" aria-label="${n}"><svg viewBox="0 0 24 24">${ICON[k]}</svg><span>${n}</span>${k==='friends'&&incoming().length?'<i class="dot"></i>':''}</button>`).join('')}</nav>
   <main id="main"></main>`;
  $('#nav').addEventListener('click',e=>{const b=e.target.closest('[data-tab]');if(!b)return;tab=b.dataset.tab;history.replaceState(null,'','#'+tab);shell();render()});
}
const prof=id=>S.members.find(p=>p.id===id);
const myF=()=>S.friends.filter(f=>f.status==='accepted').map(f=>({f,p:prof(f.requester===Hub.me().id?f.addressee:f.requester)})).filter(x=>x.p);
const incoming=()=>S.friends.filter(f=>f.status==='pending'&&f.addressee===Hub.me().id);
const outgoing=()=>S.friends.filter(f=>f.status==='pending'&&f.requester===Hub.me().id);

async function refresh(what){try{
  const jobs=[];if(!what||what==='members')jobs.push(Hub.members().then(r=>S.members=r));if(!what||what==='friends')jobs.push(Hub.friendships().then(r=>S.friends=r));
  if(!what||what==='feed')jobs.push(Hub.feed().then(r=>S.feed=r));if(!what)for(const g of GAMES)jobs.push(Hub.loadSave(g.id).then(r=>S.saves[g.id]=r).catch(()=>{}));await Promise.all(jobs)}catch(e){fail(e)}}

function render(){const m=$('#main');if(!m)return;({home:rHome,boards:rBoards,friends:rFriends,feed:rFeed,me:rMe})[tab](m)}

/* ---------------- home ---------------- */
function rHome(m){const me=Hub.me(),fr=myF(),on=S.members.filter(p=>p.id!==me.id&&Hub.isOnline(p));
  const standalone=matchMedia('(display-mode: standalone)').matches||navigator.standalone,ios=/iP(hone|ad|od)/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
  m.innerHTML=`<div class="hello">${av(me,'lg')}<div><h2>Welcome back, ${esc(me.display)}</h2><span class="dim small">${on.length?`${on.length} other${on.length>1?'s':''} online now`:'Nobody else is online right now'}</span></div></div>
  ${Hub.mode==='test'?`<div class="banner"><b>Test mode:</b> not connected to a server yet. Everything here stays on this device until you finish the setup guide.</div>`:''}
  ${ios&&!standalone?`<div class="banner">For the full-screen app: tap <b>Share</b> then <b>Add to Home Screen</b>, and open ${esc(Hub.name)} from its icon.</div>`:''}
  <h2>Your games</h2>${GAMES.map(g=>{const sum=g.summary(S.saves[g.id]);return`<div class="game" style="--c1:${g.colors[0]};--c2:${g.colors[1]}"><div class="art"></div><h3>${esc(g.name)}</h3><p>${esc(g.tagline)}</p>
     <p class="small" style="color:#f4d8a8">${esc(sum||'No heroes yet. Start your first one!')}</p><div class="row"><button class="primary" data-play="${g.id}">▶ Play</button><button class="ghost sm" data-goboard="${g.id}">Leaderboards</button></div></div>`}).join('')}
  <div class="game" style="--c1:#1e1a2a;--c2:#0c0a10;min-height:120px"><h3 class="soon" style="font-size:20px">More games coming</h3><p class="dim small">New games will show up here, sharing your account, friends and leaderboards.</p></div>
  <h2>Online now</h2><div class="strip">${on.length?on.map(p=>`<div class="friend-chip">${av(p,'',1)}<b>${esc(p.display)}</b><span class="dim">${esc(p.status||'In the hub')}</span></div>`).join(''):`<div class="empty">When someone's playing, they show up here.</div>`}</div>
  <h2>Latest</h2>${feedList(S.feed.slice(0,6))}<div style="margin-top:10px"><button class="ghost sm" data-tab2="feed">All activity</button></div>`;
  wire(m)}

/* ---------------- boards ---------------- */
async function rBoards(m){const g=GAMES.find(x=>x.id===bsel.game)||game0,B=g.boards.find(b=>b.id===bsel.board)||g.boards[0];
  m.innerHTML=`<h2>Leaderboards</h2>${GAMES.length>1?`<div class="chips">${GAMES.map(x=>`<button data-bg="${x.id}" class="${x.id===g.id?'on':''}">${esc(x.name)}</button>`).join('')}</div>`:''}
  <div class="chips">${g.boards.map(b=>`<button data-bb="${b.id}" class="${b.id===B.id?'on':''}">${esc(b.n)}</button>`).join('')}</div>
  <div class="chips"><button data-bc="" class="${!bsel.cls?'on':''}">All classes</button>${Object.entries(g.classes).map(([k,n])=>`<button data-bc="${k}" class="${bsel.cls===k?'on':''}">${esc(n)}</button>`).join('')}</div>
  <div id="btab" class="card" style="padding:6px 8px"><p class="dim small" style="padding:8px">Loading…</p></div>`;
  wire(m);
  try{let rows=await Hub.board(g.id,B.id,B.low,100);if(bsel.cls)rows=rows.filter(r=>r.cls===bsel.cls);rows=rows.slice(0,50);const me=Hub.me();
    $('#btab').innerHTML=rows.length?`<table><thead><tr><th>#</th><th>Player</th><th>Hero</th><th class="hide-sm">Class</th><th style="text-align:right">${esc(B.n)}</th></tr></thead><tbody>${rows.map((r,i)=>{const p=r.profiles||{};
      return`<tr class="r${i+1} ${r.user_id===me.id?'me':''}"><td class="rank">${i+1}</td><td><span class="who">${av(p,'sm')}${esc(p.display||'?')}</span></td><td>${esc(r.hero)}${r.hc?'<span class="tag hc">HC</span>':''}${r.diff?`<span class="tag d${r.diff}">${esc(g.diffs[r.diff]||'')}</span>`:''}</td><td class="hide-sm dim">${esc(g.classes[r.cls]||r.cls)}</td><td class="v">${esc(B.fmt(+r.value))}</td></tr>`}).join('')}</tbody></table>`
      :`<p class="empty" style="padding:10px">No entries yet. ${B.low?'Clear the act to set the first time.':'Go set the first record!'}</p>`}catch(e){fail(e)}}

/* ---------------- friends ---------------- */
function rFriends(m){const me=Hub.me(),fr=myF(),inc=incoming(),out=outgoing(),fids=new Set(S.friends.flatMap(f=>[f.requester,f.addressee]));
  const others=S.members.filter(p=>p.id!==me.id&&!fids.has(p.id));
  m.innerHTML=`<h2>Friends</h2><form id="addf" class="row"><input id="fu" placeholder="Add by username" autocapitalize="none" spellcheck="false" style="flex:1;min-width:180px"><button class="primary">Add</button></form>
  ${inc.length?`<h2>Requests</h2><div class="list">${inc.map(f=>{const p=prof(f.requester);return p?`<div class="item">${av(p)}<div class="body"><b>${esc(p.display)}</b><div class="s">@${esc(p.username)} wants to be friends</div></div><div class="acts"><button class="sm primary" data-acc="${f.id}">Accept</button><button class="sm ghost" data-dec="${f.id}">Ignore</button></div></div>`:''}).join('')}</div>`:''}
  <h2>Your friends</h2><div class="list">${fr.length?fr.sort((a,b)=>Hub.isOnline(b.p)-Hub.isOnline(a.p)).map(({f,p})=>{const o=Hub.isOnline(p);return`<div class="item">${av(p,'',o)}<div class="body"><b>${esc(p.display)}</b><div class="s">${o?esc(p.status||'In the hub'):'Last seen '+ago(p.last_seen)}</div></div><div class="acts"><button class="sm ghost" data-unf="${f.id}" aria-label="Remove friend">✕</button></div></div>`}).join(''):`<div class="empty">No friends yet. Add someone by username, or pick from the players below.</div>`}</div>
  ${out.length?`<h2>Sent</h2><div class="list">${out.map(f=>{const p=prof(f.addressee);return p?`<div class="item">${av(p)}<div class="body"><b>${esc(p.display)}</b><div class="s">Waiting for them to accept</div></div><div class="acts"><button class="sm ghost" data-unf="${f.id}">Cancel</button></div></div>`:''}).join('')}</div>`:''}
  ${others.length?`<h2>Other players</h2><div class="list">${others.map(p=>`<div class="item">${av(p,'',Hub.isOnline(p))}<div class="body"><b>${esc(p.display)}</b><div class="s">@${esc(p.username)}</div></div><div class="acts"><button class="sm" data-addu="${esc(p.username)}">Add</button></div></div>`).join('')}</div>`:''}`;
  $('#addf').onsubmit=async e=>{e.preventDefault();try{await Hub.requestFriend($('#fu').value);toast('Friend request sent.');await refresh('friends');rFriends(m)}catch(err){fail(err)}};
  wire(m)}

/* ---------------- feed ---------------- */
function feedList(L){return L.length?`<div class="list feed">${L.map(a=>{const p=a.profiles||prof(a.user_id)||{};const g=GAMES.find(x=>x.id===a.game);
  return`<div class="item k-${esc(a.kind)}">${av(p,'sm')}<div class="body"><b>${esc(p.display||'?')}</b> ${esc(a.text)}${g?` <span class="dim small">· ${esc(g.name)}</span>`:''}</div><span class="time">${ago(a.created_at)}</span></div>`}).join('')}</div>`:`<div class="empty">Nothing yet. Boss kills, legendary finds and Hardcore deaths will show up here.</div>`}
function rFeed(m){m.innerHTML=`<h2>Activity</h2>${feedList(S.feed)}`}

/* ---------------- profile ---------------- */
async function rMe(m){const me=Hub.me();
  m.innerHTML=`<h2>Profile</h2><div class="card"><div class="prof">${av(me,'lg')}<div><h2>${esc(me.display)}</h2><span class="dim">@${esc(me.username)}</span></div></div>
   <label for="dn">Display name</label><div class="row"><input id="dn" value="${esc(me.display)}" maxlength="16" style="flex:1"><button class="sm" id="sdn">Save</button></div>
   <label>Color</label><div class="swatches">${Object.entries(AVC).map(([k,c])=>`<button data-avc="${k}" class="${me.avatar===k?'on':''}" style="background:${c}" aria-label="${k}"></button>`).join('')}</div></div>
  <h2>Invite someone</h2><div class="card"><p class="small dim" style="margin-top:0">${esc(Hub.name)} is invite-only. Make a code and send it to them with the link to this page. Each code works once.</p>
   <button class="primary" id="mkinv">Create invite code</button><div id="invs" class="list" style="margin-top:12px"></div></div>
  <h2>Account</h2><div class="card"><label for="npw">New password</label><div class="row"><input id="npw" type="password" autocomplete="new-password" minlength="6" style="flex:1"><button class="sm" id="spw">Change</button></div>
   <div style="margin-top:16px" class="row"><button class="ghost" id="out">Sign out</button></div>
   <p class="dim small">${Hub.mode==='test'?'Test mode: data is stored on this device only.':'Signed in to '+esc(Hub.name)+'.'}</p></div>`;
  $('#sdn').onclick=async()=>{const v=$('#dn').value.trim();if(v.length<3)return toast('Display names need at least 3 characters.');try{await Hub.updateProfile({display:v.slice(0,16)});toast('Saved.');shell();render()}catch(e){fail(e)}};
  m.querySelectorAll('[data-avc]').forEach(b=>b.onclick=async()=>{try{await Hub.updateProfile({avatar:b.dataset.avc});render()}catch(e){fail(e)}});
  $('#spw').onclick=async()=>{try{await Hub.changePassword($('#npw').value);$('#npw').value='';toast('Password changed.')}catch(e){fail(e)}};
  $('#out').onclick=async()=>{await Hub.signOut();localStorage.removeItem('hub-uid');stopLive();renderAuth()};
  const li=async()=>{try{const L=await Hub.myInvites();$('#invs').innerHTML=L.map(i=>`<div class="item"><div class="body"><span class="inv-code">${esc(i.code)}</span><div class="s">${i.used_by?'Used by '+esc((prof(i.used_by)||{}).display||'someone'):'Not used yet'}</div></div>${i.used_by?'':`<div class="acts"><button class="sm" data-copy="${esc(i.code)}">Copy</button></div>`}</div>`).join('')}catch(e){fail(e)}};
  $('#mkinv').onclick=async()=>{try{await Hub.createInvite();li()}catch(e){fail(e)}};
  $('#invs').addEventListener('click',e=>{const b=e.target.closest('[data-copy]');if(!b)return;const t=`Join me on ${Hub.name}! ${location.href.split('#')[0]}  Invite code: ${b.dataset.copy}`;
    if(navigator.share)navigator.share({text:t}).catch(()=>{});else navigator.clipboard.writeText(t).then(()=>toast('Copied the invite message.'),()=>toast(esc(t)))});
  li()}

/* ---------------- wiring ---------------- */
function wire(m){m.onclick=async e=>{const b=e.target.closest('button');if(!b)return;const d=b.dataset;
  if(d.play){const g=GAMES.find(x=>x.id===d.play);location.href=g.url;return}
  if(d.goboard){bsel.game=d.goboard;tab='boards';shell();render();return}
  if(d.tab2){tab=d.tab2;shell();render();return}
  if(d.bg!=null){bsel.game=d.bg;bsel.board=(GAMES.find(x=>x.id===d.bg)||game0).boards[0].id;render();return}
  if(d.bb!=null){bsel.board=d.bb;render();return}if(d.bc!=null){bsel.cls=d.bc;render();return}
  try{if(d.acc){await Hub.respondFriend(+d.acc,true);toast('You are now friends.')}else if(d.dec)await Hub.respondFriend(+d.dec,false);else if(d.unf)await Hub.removeFriend(+d.unf);else if(d.addu){await Hub.requestFriend(d.addu);toast('Friend request sent.')}else return;
    await refresh('friends');shell();render()}catch(err){fail(err)}}}

function stopLive(){if(unsub)unsub();unsub=null;clearInterval(hb)}
function startLive(){stopLive();const beat=()=>Hub.heartbeat('In the hub').catch(()=>{});beat();hb=setInterval(()=>{beat();refresh('members').then(()=>{if(tab==='home'||tab==='friends')render()})},45000);
  unsub=Hub.subscribe(async(kind,row)=>{const me=Hub.me();if(!me)return;
    if(kind==='activity'){await refresh('feed');if(row&&row.user_id!==me.id){const p=prof(row.user_id);if(p)toast(`${av(p,'sm')}<span><b>${esc(p.display)}</b> ${esc(row.text)}</span>`)}}
    else if(kind==='friends'){await refresh('friends');if(row&&row.addressee===me.id&&row.status==='pending'){const p=prof(row.requester);if(p)toast(`${av(p,'sm')}<span><b>${esc(p.display)}</b> sent you a friend request</span>`)}shell()}
    else if(kind==='profile'){const i=S.members.findIndex(p=>p.id===row.id);if(i>=0)S.members[i]=Object.assign(S.members[i],row);else await refresh('members')}
    else await refresh();if(tab!=='me'&&tab!=='boards')render()})}

addEventListener('hashchange',()=>{const t=location.hash.slice(1);if(Hub.me()&&TABS.some(x=>x[0]===t)&&t!==tab){tab=t;shell();render()}});
async function start(){const me=Hub.me();if(!me)return renderAuth();if(me.pending)return renderPending();localStorage.setItem('hub-uid',me.id);
  tab=(location.hash||'').slice(1)||tab;if(!TABS.some(t=>t[0]===tab))tab='home';
  await refresh();shell();render();startLive()}
(async()=>{if('serviceWorker' in navigator&&location.protocol==='https:')navigator.serviceWorker.register('sw.js').catch(()=>{});
  try{await Hub.init()}catch(e){console.error(e)}start()})();
