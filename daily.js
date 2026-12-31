'use strict';
/* ============ The Daily (links to daily games elsewhere, and everyone's results) and Feedback ============
   Loaded before hub.js, like extras.js. Results arrive as text people copied from the other site's Share button. */
const DAY=864e5,iso=d=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`,isoDay=s=>Math.round(Date.parse(s+'T00:00:00Z')/DAY),dayIso=n=>new Date(n*DAY).toISOString().slice(0,10);
const todayN=()=>isoDay(iso(PARTY.today()));
const isOwner=()=>!!(S.quota&&S.quota.owner);

async function refreshDaily(){try{const[g,r]=await Promise.all([Hub.dailyGames(),Hub.dailyResults(dayIso(todayN()-60))]);S.dgames=g;S.dres=r;S.daily=true}catch(e){if(!S.daily)S.daily=false}}
async function refreshFeedback(){try{S.fb=await Hub.feedback();S.fbOK=true}catch(e){if(!S.fbOK)S.fbOK=false}}

/* ---- reading a pasted result ---- */
const linesOf=t=>String(t).replace(/\r/g,'').split('\n').map(x=>x.trim()).filter(Boolean).slice(0,40);
// numbers a score could be: 310, 4/6, X/6, 1:23. Skips the digits inside keycap emoji.
const TOK=/(?<![\w])(?:\d+(?::\d\d)+|(?:\d[\d,]*(?:\.\d+)?|X)(?:\/\d+)?)(?![\w\uFE0F\u20E3])/gu;
const toksIn=l=>[...l.matchAll(TOK)].map(m=>({t:m[0],at:m.index})).filter(x=>x.t!=='X');
const worth=(t,low)=>{t=t.split('/')[0];if(t==='X')return low?999:-1;if(t.includes(':'))return t.split(':').reduce((a,b)=>a*60+ +b,0);return+t.replace(/,/g,'')};
const keyOf=t=>{const m=/^[^\p{L}]*([\p{L}][\p{L}'’&.\- ]*)/u.exec(linesOf(t)[0]||'');return m?m[1].trim().toLowerCase().slice(0,40):''};
const SQ=/[\u{1F7E5}-\u{1F7EB}\u2B1B\u2B1C]/gu;
// keep only the picture part, never words, so nothing typed in can give an answer away
const picture=L=>L.filter(l=>/\p{Extended_Pictographic}/u.test(l)&&!/[\p{L}\d]/u.test(l.replace(/[\d#*]\uFE0F?\u20E3/gu,''))).slice(0,10).join('\n').slice(0,400);
function readAs(g,text){const L=linesOf(text);if(!L.length||g.rule==='link')return null;const num=/#\s*([\d,]+)/.exec(L.slice(0,3).join(' '));let puzzle=num&&num[1].replace(/,/g,''),grid=picture(L);
  if(g.rule==='groups'){const rows=L.map(l=>l.match(SQ)||[]).filter(r=>r.length===4);if(rows.length<4)return null;const got=rows.filter(r=>r.every(x=>x===r[0])).length,miss=rows.length-got;return{puzzle,score:got>=4?miss:99,label:got<4?'Missed it':miss?`${miss} mistake${miss>1?'s':''}`:'Perfect',grid}}
  const T=toksIn(L[g.line]||''),k=T[g.nth];if(!k)return null;if(!puzzle&&g.line+g.nth>0){const f=toksIn(L[0])[0];if(f&&/^[\d,]+$/.test(f.t)&&!(g.line===0&&g.nth===0))puzzle=f.t.replace(/,/g,'')}
  const v=worth(k.t,g.low);return Number.isFinite(v)?{puzzle,score:v,label:k.t.slice(0,16),grid}:null}
function recognize(text,hint){const head=linesOf(text).slice(0,2).join(' ').toLowerCase(),G=S.dgames.filter(g=>!g.hidden&&g.rule!=='link'),has=g=>g.match&&(' '+head).includes(g.match);
  const g=G.filter(has).sort((a,b)=>b.match.length-a.match.length)[0]||G.find(x=>x.id===hint&&!x.match);if(!g)return null;const r=readAs(g,text);return r?{g,r}:{g,r:null}}
/* Which day a numbered puzzle belongs to: worked out from the newest numbered result anyone has posted. */
function dayOf(g,puzzle){const t=todayN(),n=+puzzle,ref=S.dres.filter(r=>r.game_id===g.id&&/^\d+$/.test(r.puzzle)).sort((a,b)=>b.puzzle-a.puzzle)[0];if(!puzzle||!ref)return t;return Math.min(t,isoDay(ref.day)+n-ref.puzzle)}

/* ---- today's results ---- */
const better=(g,a,b)=>g.low?a.score-b.score:b.score-a.score;
function board(g){const t=dayIso(todayN()),L=S.dres.filter(r=>r.game_id===g.id&&r.day===t&&prof(r.user_id)),top=Math.max(...L.map(r=>/^\d+$/.test(r.puzzle)?+r.puzzle:0));return L.filter(r=>!/^\d+$/.test(r.puzzle)||+r.puzzle===top).sort((a,b)=>better(g,a,b))}
function streak(g,uid){const D=new Set(S.dres.filter(r=>r.game_id===g.id&&r.user_id===uid).map(r=>isoDay(r.day)));let d=todayN(),n=0;if(!D.has(d))d--;while(D.has(d)){n++;d--}return n}
const liveGames=()=>S.dgames.filter(g=>!g.hidden);

/* ---- the newspaper in the room: today's scores, right on the front page ---- */
const short=(g,r)=>g.rule==='groups'?r.label.replace(/ mistakes?/,' miss').replace('Missed it','Lost'):r.label;
const mark=on=>`<span class="mk${on?' on':''}" aria-hidden="true">${on?'✓':''}</span>`;
/* the day's best, ties included; nobody gets to brag about a loss */
const champ=(g,B)=>{const w=B.filter(r=>!lost(g,r)&&r.score===B[0].score);return w.length?{n:w.length>2?`${who(w[0].user_id)} & ${w.length-1} more`:w.map(r=>who(r.user_id)).join(' & '),s:short(g,w[0])}:null};
function paperTile(){if(!S.daily||!liveGames().length)return'';const me=Hub.me().id,all=liveGames().filter(g=>g.rule!=='link').map(g=>{const b=board(g);return{g,b,done:b.some(r=>r.user_id===me),top:champ(g,b)}}),did=all.filter(x=>x.done).length,n=all.length>(wide?3:4)?all.slice().sort((a,b)=>a.done-b.done).slice(0,wide?3:4):all,rest=all.length-n.length,fin=all.length&&did===all.length;
  const head=!all.length?"Today's games":fin?'You finished them all!':did?`You've done ${did} of ${all.length}`:"You haven't played yet";
  return`<button class="gazette${fin?' fin':''}" data-act="daily" aria-label="The Daily. ${esc(head)}. ${all.map(x=>`${esc(x.g.name)}: ${x.done?'done':'not played yet'}, ${x.top?`top score ${esc(x.top.n)}, ${esc(x.top.s)}`:'no top score yet'}`).join('. ')}"><span class="mast">The Daily</span><span class="hl">${esc(head)}</span>${n.map(({g,b,done,top})=>`<span class="ln${done?' done':''}">${mark(done)}<span class="gn">${esc(g.name)}</span><span class="ps">${top?`<b>${esc(top.n)}</b> <em>${esc(top.s)}</em>`:`<i>${b.length?'No winner yet':'Up for grabs'}</i>`}</span></span>`).join('')}${rest?`<span class="hl">+${rest} more inside</span>`:''}</button>`}
/* while the room is open, only the last two days are fetched again */
async function tickDaily(){if(!S.daily||document.hidden)return;try{const d=dayIso(todayN()-1),r=await Hub.dailyResults(d);S.dres=S.dres.filter(x=>x.day<d).concat(r)}catch(e){}}

/* ---- history: every result is kept for good ---- */
let hist={g:0,L:[],show:14};
const fmtN=(g,v,L)=>L.some(r=>r.label.includes(':'))?`${Math.floor(v/60)}:${String(Math.round(v%60)).padStart(2,'0')}`:String(+v.toFixed(1)),lost=(g,r)=>g.rule==='groups'?r.score>=99:/^X\b/.test(r.label);
async function histSheet(id,more){const G=S.dgames.filter(g=>g.rule!=='link'&&(!g.hidden||S.dres.some(r=>r.game_id===g.id))),g=G.find(x=>x.id===id)||G[0];if(!g)return dailySheet();
  if(more)hist.show+=30;else{hist={g:g.id,L:[],show:14};open(`<h2>Past results</h2><p class="dim">One second…</p>`);hist.L=(await Hub.dailyResults('2000-01-01',g.id)).filter(r=>prof(r.user_id));if(!sheet.open||hist.g!==g.id)return}
  const by=new Map();for(const r of hist.L){const k=/^\d+$/.test(r.puzzle)?'#'+r.puzzle:r.day;if(!by.has(k))by.set(k,{k,day:r.day,L:[]});by.get(k).L.push(r)}
  const days=[...by.values()].sort((a,b)=>b.day.localeCompare(a.day)||b.k.localeCompare(a.k,undefined,{numeric:true}));days.forEach(d=>d.L.sort((a,b)=>better(g,a,b)));
  const P=S.members.map(p=>{const R=hist.L.filter(r=>r.user_id===p.id),ok=R.filter(r=>!lost(g,r)),D=[...new Set(R.map(r=>isoDay(r.day)))].sort((a,b)=>a-b);let run=0,top=0,last=-9;for(const d of D){run=d===last+1?run+1:1;last=d;top=Math.max(top,run)}
    return{p,n:R.length,w:days.filter(d=>d.L.length>1&&d.L[0].score===(d.L.find(r=>r.user_id===p.id)||{}).score&&!lost(g,d.L[0])).length,avg:ok.length?fmtN(g,ok.reduce((a,r)=>a+ +r.score,0)/ok.length,ok):'–',best:ok.length?short(g,ok.slice().sort((a,b)=>better(g,a,b))[0]):'–',top}}).filter(x=>x.n).sort((a,b)=>b.w-a.w||b.n-a.n);
  open(`<h2>Past results</h2>${G.length>1?`<div class="chips">${G.map(x=>`<button data-act="history" data-id="${x.id}" class="${x.id===g.id?'on':''}">${esc(x.name)}</button>`).join('')}</div>`:`<p><b>${esc(g.name)}</b></p>`}
   ${P.length?`<div class="scroll"><table><thead><tr><th>Player</th><th>Played</th><th>Wins</th><th>Avg</th><th>Best</th><th>Streak</th></tr></thead><tbody>${P.map(x=>`<tr><td><b>${esc(x.p.display)}</b></td><td>${x.n}</td><td>${x.w}</td><td>${esc(x.avg)}</td><td>${esc(x.best)}</td><td>${x.top}</td></tr>`).join('')}</tbody></table></div><p class="dim small">A win is the best score on a day when at least two people played. Streak is their longest run of days.</p>
   ${days.slice(0,hist.show).map(d=>`<div class="hd"><b>${when(new Date(d.day+'T12:00:00'))}${d.k[0]==='#'?` <small class="dim">${esc(d.k)}</small>`:''}</b><span>${d.L.map(r=>`<span class="pr${d.L.length>1&&r.score===d.L[0].score?' top':''}">${esc(who(r.user_id))} <em>${esc(r.label)}</em></span>`).join('')}</span></div>`).join('')}${days.length>hist.show?'<button data-act="morehist">Show earlier days</button>':''}`:'<p class="empty">No results yet. They\'ll build up here as people post.</p>'}
   <p><button class="link" data-act="daily">Back to today</button></p>`)}

function dailySheet(){const me=Hub.me().id,G=liveGames();
  open(`<h2>The Daily</h2><p class="dim small">${PARTY.today().toLocaleDateString(undefined,{weekday:'long',month:'long',day:'numeric'})}. Games open on their own sites. When you finish, copy your result there and add it here.</p>
   ${G.some(g=>g.rule!=='link')?'<button class="primary" data-act="addscore">Add my score</button> <button data-act="history">Past results</button>':''}
   <div class="dgs">${G.map(g=>{const B=g.rule==='link'?[]:board(g),mine=B.some(r=>r.user_id===me);return`<section class="dg"><div class="dh"><h3>${g.rule==='link'?'':mark(mine)}${esc(g.name)}${mine?' <small class="did">Done</small>':''}</h3><a class="go${mine?' again':''}" href="${esc(g.url)}" target="_blank" rel="noopener noreferrer" aria-label="Play ${esc(g.name)}, opens in a new tab">${mine?'Open':'Play'} ↗</a></div>
     ${g.rule==='link'?'':B.length?`<ol>${B.map(r=>{const s=streak(g,r.user_id),tall=r.grid.includes('\n'),best=B.length>1&&r.score===B[0].score;return`<li${best?' class="best"':''}><b>${esc(who(r.user_id))}</b><span class="sc">${esc(r.label)}</span>${r.grid&&!tall?`<span class="em">${esc(r.grid)}</span>`:''}${s>1?`<small>${s} days in a row</small>`:''}${r.user_id===me?`<button class="link" data-act="undaily" data-id="${r.id}">Remove</button>`:''}${tall&&mine?`<details><summary>Show the squares</summary><pre>${esc(r.grid)}</pre></details>`:''}</li>`}).join('')}</ol>`:'<p class="dim small">Nobody has posted yet today.</p>'}</section>`}).join('')}</div>
   <p class="small dim">Know a good one? <button class="link" data-act="suggest">Suggest a game</button>${isOwner()?' <button class="link" data-act="dgames">Change the games</button>':''}</p>`)}
function pasteSheet(msg,text){open(`<h2>Add my score</h2><p>${msg||'On the other site, tap <b>Share</b> or <b>Copy</b> at the end of the game. Then paste it here.'}</p><form id="pf2"><textarea id="ptx" rows="5" maxlength="2000" aria-label="Your result" placeholder="Paste your result">${esc(text||'')}</textarea><div class="err" role="alert"></div><div class="row"><button class="primary">Add it</button><button type="button" class="ghost" data-act="daily">Back</button></div></form>`);
  $('#pf2').onsubmit=async e=>{e.preventDefault();e.stopPropagation();const b=e.target.querySelector('.primary');b.disabled=true;const er=await postResult($('#ptx').value).catch(x=>x.user?x.message:"That didn't save. Try again.");if(er&&$('#pf2')){$('#pf2 .err').textContent=er;b.disabled=false}};if(!text)$('#ptx').focus()}
/* returns a message when it couldn't be added */
async function postResult(text){if(!text.trim())return'Paste your result first.';await refreshDaily();const f=recognize(text);if(!f)return`That doesn't look like a result from ${liveGames().filter(g=>g.rule!=='link').map(g=>g.name).join(', ').replace(/, ([^,]*)$/,' or $1')}.`;if(!f.r)return`That looks like ${f.g.name}, but the score couldn't be found in it. Copy the whole result and try again.`;
  const{g,r}=f,day=dayOf(g,r.puzzle),t=todayN();if(day<t-30)return'That result is more than a month old.';const iD=dayIso(day),puzzle=(r.puzzle||iD).slice(0,12);
  if(S.dres.some(x=>x.user_id===Hub.me().id&&x.game_id===g.id&&(x.puzzle===puzzle)))return`You already posted ${g.name} ${r.puzzle?'#'+r.puzzle:'today'}.`;
  await Hub.postDaily({game_id:g.id,puzzle,day:iD,score:r.score,label:r.label,grid:r.grid});await refreshDaily();render();dailySheet();toast(`<span>Added: <b>${esc(g.name)}</b> ${esc(r.label)}${day<t?`, for ${day===t-1?'yesterday':'an earlier day'}`:''}</span>`);return''}

/* ---- the owner's list of games ---- */
const dailyCard=()=>S.daily&&isOwner()?`<h2>Daily games</h2><div class="card"><p>${liveGames().length?`In The Daily now: ${liveGames().map(g=>`<b>${esc(g.name)}</b>`).join(', ')}.`:'The Daily is empty, so the newspaper is put away.'}</p><button data-act="dgames">Change the games</button></div>`:'';
function gamesSheet(){const L=S.dgames;open(`<h2>Daily games</h2><p class="dim small">Only you can change these.</p><div class="evs">${L.map((g,i)=>`<div class="ev${g.hidden?' hol':''}"><div><b>${esc(g.name)}</b><small>${g.hidden?'Hidden':g.rule==='link'?'Link only':g.low?'Low score wins':'High score wins'}</small></div><div class="dacts">${i?`<button class="link" data-act="dup" data-id="${g.id}" aria-label="Move ${esc(g.name)} up">Up</button>`:''}<button class="link" data-act="dhide" data-id="${g.id}" aria-label="${g.hidden?'Show':'Hide'} ${esc(g.name)}">${g.hidden?'Show':'Hide'}</button><button class="link" data-act="dgame" data-id="${g.id}" aria-label="Change ${esc(g.name)}">Change</button></div></div>`).join('')}</div><button class="primary" data-act="dgame">Add a game</button>`)}
function gameSheet(g){let pickd=null;const keep=g&&g.rule!=='link';
  open(`<h2>${g?'Change '+esc(g.name):'Add a daily game'}</h2><form id="dgf"><label for="dgn">Name</label><input id="dgn" maxlength="24" required value="${esc(g?g.name:'')}"><label for="dgu">Link</label><input id="dgu" type="url" inputmode="url" maxlength="300" required placeholder="https://" value="${esc(g?g.url:'')}">
   <label for="dgs">${keep?'To change how scores are read, paste a sample result':'Paste a sample result (leave empty for just a link)'}</label><textarea id="dgs" rows="4" maxlength="2000"></textarea><div id="dgt"></div><div class="seg" role="radiogroup" aria-label="Who wins"${keep?'':' hidden'}><label><input type="radio" name="low" value=""${g&&g.low?'':' checked'}><span>High score wins</span></label><label><input type="radio" name="low" value="1"${g&&g.low?' checked':''}><span>Low score wins</span></label></div>
   <div class="err" role="alert"></div><div class="row"><button class="primary">${g?'Save':'Add it'}</button><button type="button" class="ghost" data-act="dgames">Back</button>${g?`<button type="button" class="link" data-act="ddel" data-id="${g.id}">Delete</button>`:''}</div></form>`);
  const f=$('#dgf'),tx=$('#dgs'),box=$('#dgt'),seg=f.querySelector('.seg'),er=f.querySelector('.err');
  const show=()=>{const L=linesOf(tx.value),any=L.some(l=>toksIn(l).length);seg.hidden=!(any||keep&&!L.length);
    box.innerHTML=!L.length?'':!any?'<p class="small">There are no numbers in that, so it will be just a link.</p>':`<p class="small">Tap the number that's the score:</p><div class="sample">${L.map((l,i)=>{let o='',p=0;toksIn(l).forEach((k,n)=>{o+=esc(l.slice(p,k.at))+`<button type="button" data-l="${i}" data-n="${n}" class="${pickd&&pickd.line===i&&pickd.nth===n?'on':''}">${esc(k.t)}</button>`;p=k.at+k.t.length});return`<div>${o+esc(l.slice(p))}</div>`}).join('')}</div>`};
  tx.oninput=()=>{pickd=null;show()};box.onclick=e=>{const b=e.target.closest('[data-l]');if(b){e.stopPropagation();pickd={line:+b.dataset.l,nth:+b.dataset.n};show()}};
  f.onsubmit=async e=>{e.preventDefault();e.stopPropagation();er.textContent='';let url=$('#dgu').value.trim();if(!/^https:\/\/[^\s"<>]+$/.test(url))return er.textContent='The link needs to start with https://';const row={name:$('#dgn').value.trim(),url},L=linesOf(tx.value);if(!row.name)return er.textContent='Give it a name.';
    if(L.length&&L.some(l=>toksIn(l).length)){if(!pickd)return er.textContent='Tap the number that is the score.';Object.assign(row,{rule:'number',line:pickd.line,nth:pickd.nth,match:keyOf(tx.value)||row.name.toLowerCase()});if(!linesOf(tx.value).slice(0,2).join(' ').toLowerCase().includes(row.match))row.match='';
      if(!row.match)return er.textContent=`The result needs the game's name in its first two lines, so it can be told apart. Leave the sample empty to add just a link.`;const o=S.dgames.find(x=>x.match===row.match&&(!g||x.id!==g.id));if(o)return er.textContent=`That sample looks like ${o.name}, which is already on the list.`}
    else if(!g)row.rule='link';if(!seg.hidden)row.low=!!f.low.value;if(!g)row.pos=Math.max(0,...S.dgames.map(x=>x.pos))+1;
    const b=f.querySelector('.primary');b.disabled=true;try{await Hub.saveDailyGame(g?g.id:null,row);await refreshDaily();render();gamesSheet()}catch(x){er.textContent=x.user?x.message:"That didn't save. Try again.";b.disabled=false}}}

/* ---- feedback ---- */
const FST={new:'New',planned:'Planned',done:'Done',later:'Not now'},fgame=id=>id==='hub'?Hub.name:id==='daily'?'The Daily':(GAMES.find(g=>g.id===id)||{}).name||id;
const seenKey=()=>'hub-fb-seen-'+Hub.me().id,answered=()=>{let t='';try{t=localStorage.getItem(seenKey())||''}catch(e){}return S.fb.filter(f=>f.user_id===Hub.me().id&&f.updated_at>f.created_at&&f.updated_at>t&&(f.status!=='new'||f.reply)).length};
const fbDot=()=>S.fbOK&&!!(isOwner()?S.fb.some(f=>f.status==='new'):answered());
function fbCard(){if(!S.fbOK)return'';const n=isOwner()?S.fb.filter(f=>f.status==='new').length:answered();
  return`<h2>Feedback</h2><div class="card"><p>${isOwner()?n?`<b>${n} new</b> from the family.`:'Nothing new right now.':n?`<b>You have ${n===1?'an answer':n+' answers'}.</b>`:'Found a bug, or have an idea? Send it in.'}</p><button class="primary" data-act="feedback">Send feedback</button>${S.fb.length?` <button data-act="fblist">${isOwner()?'Read it all':'What I sent'}</button>`:''}</div>`}
/* the suggestion box in the room: always opens the form, with a count when there's something to read */
const unread=()=>isOwner()?S.fb.filter(f=>f.status==='new').length:answered();
/* the family phone: opens a shared FaceTime link. Everyone sees it once the owner has added one; until then only the owner does. */
async function refreshCall(){try{S.call=await Hub.callLink()}catch(e){}}
const callTile=()=>S.call||isOwner()?`<button class="ideabox phone" data-act="call" aria-label="Family call"><span class="bx">${ART.phone()}<span class="sticker">${S.call?'Family call':'Set up'}</span></span></button>`:'';
Object.assign(EXTRA,{
  call(){if(!S.call)return isOwner()&&EXTRA.callset();open(`<h2>Family call</h2><p>This opens FaceTime. It doesn't ring anyone, so tell people you're on.</p><a class="btn primary" href="${esc(S.call)}" target="_blank" rel="noopener noreferrer">Join the call</a><p class="small dim">Someone already on the call may need to let you in. On Android or Windows it opens in Chrome or Edge.</p>${isOwner()?'<button data-act="callset">Change the link</button>':''}`)},
  callset(){open(`<h2>Set up the family call</h2><ol><li>Open FaceTime on your iPhone or Mac.</li><li>Tap <b>New Call</b>, then <b>Create Link</b>.</li><li>Copy the link and paste it here.</li></ol><form id="callf"><label for="callu">FaceTime link</label><input id="callu" inputmode="url" autocapitalize="none" autocomplete="off" spellcheck="false" placeholder="https://facetime.apple.com/join…" required><div class="err" role="alert"></div><button class="primary">Save</button>${S.call?' <button type="button" data-act="calloff">Turn the call off</button>':''}</form><p class="small dim">Only people signed in to ${esc(Hub.name)} can see it. If it stops working, make a new one and paste it here.</p>`);
    $('#callf').onsubmit=async e=>{e.preventDefault();const b=e.target.querySelector('.primary');b.disabled=true;try{await Hub.setCallLink($('#callu').value);await refreshCall();render();toast('The family phone is ready.');EXTRA.call()}catch(x){e.target.querySelector('.err').textContent=x.user?x.message:"That didn't save. Try again.";b.disabled=false}}},
  async calloff(){try{await Hub.setCallLink('');await refreshCall();render();sheet.close();toast('The family call is off.')}catch(x){fail(x)}}
});
function boxTile(){if(!S.fbOK)return'';const n=unread();return`<button class="ideabox" data-act="feedback" aria-label="Suggestion box. Send an idea, or tell us something's broken.${n?` ${n} to read.`:''}"><span class="bx">${ART.slots()}<span class="sticker">Suggestions</span>${n?`<i class="cnt">${n}</i>`:''}</span><span class="say">Got an idea?<br>Something broken?</span></button>`}
function fbSheet(game){const n=unread();const L=[['hub',Hub.name],...GAMES.map(g=>[g.id,g.name]),...(S.daily?[['daily','The Daily']]:[])];
  open(`<h2>Send feedback</h2>${S.fb.length?`<p><button class="link" data-act="fblist">${n?isOwner()?`Read ${n} new from the family`:`Read your ${n===1?'answer':n+' answers'}`:isOwner()?'Read what people sent':'What I sent'}</button></p>`:''}<form id="fbf"><label for="fbg">What's it about?</label><select id="fbg">${L.map(([k,n])=>`<option value="${esc(k)}"${k===game?' selected':''}>${esc(n)}</option>`).join('')}</select><div class="seg" role="radiogroup" aria-label="Kind"><label><input type="radio" name="kind" value="idea"${game==='daily'?' checked':''}><span>An idea</span></label><label><input type="radio" name="kind" value="bug"><span>Something's broken</span></label></div>
   <label for="fbt">Tell us about it</label><textarea id="fbt" rows="5" maxlength="1000" placeholder="${game==='daily'?'The name of the game, and a link if you have one':'What happened, or what would make it better?'}"></textarea><p class="dim small">Only whoever runs ${esc(Hub.name)} sees this, with your name and what kind of device you're on. It may be shared with Claude, the AI that helps build the games.</p><div class="err" role="alert"></div><button class="primary">Send it</button></form>`);
  const f=$('#fbf');f.onsubmit=async e=>{e.preventDefault();e.stopPropagation();const er=f.querySelector('.err'),b=f.querySelector('.primary');er.textContent='';if(!f.kind.value)return er.textContent='Is it an idea, or something broken?';if($('#fbt').value.trim().length<3)return er.textContent='Say a little more about it.';b.disabled=true;
    try{await Hub.sendFeedback({game:$('#fbg').value,kind:f.kind.value,text:$('#fbt').value});await refreshFeedback();sheet.close();if(!typing())render();toast('Sent. Thank you!')}catch(x){er.textContent=x.user?x.message:"That didn't send. Try again.";b.disabled=false}}}
let fbShow='new';
function fbList(){const own=isOwner(),L=own?S.fb.filter(f=>f.status===fbShow):S.fb;
  open(`<h2>${own?'Feedback':'What I sent'}</h2>${own?`<div class="chips">${Object.entries(FST).map(([k,n])=>`<button data-act="fbtab" data-k="${k}" class="${k===fbShow?'on':''}">${n} ${S.fb.filter(f=>f.status===k).length||''}</button>`).join('')}</div>`:''}
   ${L.map(f=>`<article class="fb"><p class="dim small">${own?`<b>${esc(who(f.user_id))}</b> · `:''}${esc(fgame(f.game))} · ${f.kind==='bug'?'Something broken':'Idea'} · ${ago(f.created_at)}${own&&f.device?' · '+esc(f.device):''}${own?'':` · <b>${FST[f.status]}</b>`}</p><p class="ntext">${esc(f.body)}</p>${f.reply?`<p class="reply"><b>Answer</b> ${esc(f.reply)}</p>`:''}
    <div class="nacts">${own?Object.entries(FST).filter(([k])=>k!==f.status&&k!=='new').map(([k,n])=>`<button class="sm" data-act="fbset" data-id="${f.id}" data-k="${k}">${n}</button>`).join('')+`<button class="link" data-act="fbreply" data-id="${f.id}">${f.reply?'Change answer':'Answer'}</button>`:f.status==='new'?`<button class="link" data-act="fbdel" data-id="${f.id}">Take it back</button>`:''}</div></article>`).join('')||'<p class="empty">Nothing here.</p>'}`);
  if(!own){try{localStorage.setItem(seenKey(),new Date().toISOString())}catch(e){}}}
function fbReply(f){open(`<h2>Answer ${esc(who(f.user_id))}</h2><p class="ntext">${esc(f.body)}</p><form id="fbr"><textarea id="fbrt" rows="3" maxlength="300" aria-label="Your answer">${esc(f.reply)}</textarea><div class="row"><button class="primary">Save</button><button type="button" class="ghost" data-act="fblist">Back</button></div></form>`);
  $('#fbr').onsubmit=async e=>{e.preventDefault();e.stopPropagation();try{await Hub.answerFeedback(f.id,{status:f.status,reply:$('#fbrt').value.trim()});await refreshFeedback();render();fbList()}catch(x){fail(x)}}}

const gid=d=>S.dgames.find(g=>g.id===+d.id);
Object.assign(EXTRA,{
  async daily(){dailySheet();await refreshDaily();if(sheet.open&&sheet.querySelector('.dgs')&&!sheet.querySelector('details[open]')){dailySheet();if(tab==='home')render()}},
  /* reading what was copied: phones ask first, and some browsers don't allow it, so there's always a box to paste into */
  async addscore(){let t='';try{t=await navigator.clipboard.readText()}catch(e){return pasteSheet()}if(!t.trim()||!recognize(t))return pasteSheet();const er=await postResult(t);if(er)pasteSheet(esc(er),t)},
  async undaily(d){await Hub.removeDaily(+d.id);await refreshDaily();render();dailySheet()},
  history(d){return histSheet(+d.id||0)},morehist(){return histSheet(hist.g,true)},suggest(){fbSheet('daily')},dgames(){gamesSheet()},dgame(d){gameSheet(d.id?gid(d):null)},
  async dhide(d){const g=gid(d);await Hub.saveDailyGame(g.id,{hidden:!g.hidden});await refreshDaily();render();gamesSheet()},
  async dup(d){const L=S.dgames.slice(),i=L.findIndex(g=>g.id===+d.id);if(i<1)return;[L[i-1],L[i]]=[L[i],L[i-1]];await Promise.all(L.map((g,k)=>g.pos===k+1?0:Hub.saveDailyGame(g.id,{pos:k+1})));await refreshDaily();render();gamesSheet()},
  async ddel(d){const g=gid(d);if(d.sure!=='1')return open(`<h2>Delete ${esc(g.name)}?</h2><p>This also erases every result posted for it, and can't be undone. Hiding it keeps them.</p><button class="primary" data-act="dhide" data-id="${g.id}">${g.hidden?'Show it instead':'Hide it instead'}</button> <button class="ghost" data-act="ddel" data-id="${g.id}" data-sure="1">Delete it</button>`);await Hub.removeDailyGame(g.id);await refreshDaily();render();gamesSheet()},
  feedback(d){fbSheet(d.g||'hub')},fblist(){fbList();if(!isOwner()&&(tab==='me'||tab==='home'))render()},fbtab(d){fbShow=d.k;fbList()},
  async fbset(d){const f=S.fb.find(x=>x.id===+d.id);await Hub.answerFeedback(f.id,{status:d.k,reply:f.reply});await refreshFeedback();render();fbList()},
  fbreply(d){fbReply(S.fb.find(x=>x.id===+d.id))},
  async fbdel(d){await Hub.removeFeedback(+d.id);await refreshFeedback();render();fbList()},
});
