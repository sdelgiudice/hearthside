'use strict';
/* ============ The calendar, everyone's poster, and "Design a poster" ============
   Loaded before hub.js; these functions run later and use hub.js helpers (S, esc, open, prof, color, img…). */
const MON=['January','February','March','April','May','June','July','August','September','October','November','December'];
const evName=e=>e.person&&prof(e.person)?prof(e.person).display:e.title;
const evTitle=e=>e.kind==='birthday'?`${evName(e)}'s birthday`:e.kind==='anniversary'?`${evName(e)}: anniversary`:evName(e);
const inDays=n=>n===0?'today':n===1?'tomorrow':n<21?`in ${n} days`:n<70?`in ${Math.round(n/7)} weeks`:`in ${Math.round(n/30.4)} months`;
const mine=e=>e.user_id===Hub.me().id||S.quota&&S.quota.owner;
const later=(e,ms=9000)=>Promise.race([e,new Promise(r=>setTimeout(r,ms))]);

/* load everything this file needs; S.room stays false until the owner has run that part of schema.sql */
async function refreshRoom(){try{const[e,p,q]=await Promise.all([Hub.events(),Hub.posters(),Hub.posterQuota()]);S.events=e;S.posters=p;S.quota=q;S.room=true}catch(x){if(!S.room)S.room=false}}

/* ---- calendar ---- */
function calTile(){if(!S.room)return'';const d=PARTY.today(),n=PARTY.upcoming(S.events,d)[0],h=PARTY.holidays(d,14)[0],s=n&&n.days<=30&&!(h&&!h.days&&n.days)?`${evName(n.e)}<br>${inDays(n.days)}`:h?`${h.h.name}<br>${inDays(h.days)}`:'Add a<br>birthday';
  return`<button class="calpad" data-act="cal" aria-label="Calendar. ${d.toDateString()}. ${esc(s.replace('<br>',' '))}"><span class="mo">${MON[d.getMonth()]}</span><span class="dn">${d.getDate()}</span><span class="nx">${s.split('<br>').map(esc).join('<br>')}</span></button>`}
const when=(d,y)=>d.toLocaleDateString(undefined,Object.assign({weekday:'short',month:'short',day:'numeric'},y?{year:'numeric'}:{}));
function calSheet(){const d=PARTY.today(),U=PARTY.upcoming(S.events,d),H=PARTY.holidays(d,75),all=[...U.map(x=>({x,days:x.days})),...H.map(x=>({h:x,days:x.days}))].sort((a,b)=>a.days-b.days),past=S.events.filter(e=>!U.some(u=>u.e===e));
  open(`<h2>Coming up</h2><div class="evs">${all.map(({x,h})=>h?`<div class="ev hol"><div><b>${esc(h.h.name)}</b><small>${when(h.when)}, ${inDays(h.days)}</small></div></div>`:
   `<div class="ev${x.days?'':' now'}"><div><b>${esc(evTitle(x.e))}</b><small>${when(x.when,!x.e.yearly)}, ${inDays(x.days)}${x.years?x.e.kind==='birthday'?` · turning ${x.years}`:x.e.kind==='anniversary'?` · ${x.years} year${x.years===1?'':'s'}`:'':''}</small></div>${mine(x.e)?`<button class="link" data-act="ev" data-id="${x.e.id}" aria-label="Change ${esc(evTitle(x.e))}">Change</button>`:''}</div>`).join('')}
   ${past.filter(mine).map(e=>`<div class="ev hol"><div><b>${esc(evTitle(e))}</b><small>Already happened</small></div><button class="link" data-act="ev" data-id="${e.id}">Change</button></div>`).join('')}</div>
   ${U.length?'':'<p class="dim">No birthdays or anniversaries yet. Add one and the room will dress up for it.</p>'}<button class="primary" data-act="ev">Add a date</button>`)}
function evSheet(e){const k=e?e.kind:'birthday',pick=e&&e.person?e.person:e?'':'';
  open(`<h2>${e?'Change this date':'Add a date'}</h2><form id="evf" data-id="${e?e.id:''}"><div class="seg" role="radiogroup" aria-label="What kind">${[['birthday','Birthday'],['anniversary','Anniversary'],['other','Something else']].map(([v,n])=>`<label><input type="radio" name="kind" value="${v}"${v===k?' checked':''}><span>${n}</span></label>`).join('')}</div>
   <div class="f who"><label for="evp">Whose birthday?</label><select id="evp" name="person">${S.members.map(p=>`<option value="${esc(p.id)}"${p.id===pick?' selected':''}>${esc(p.display)}</option>`).join('')}<option value=""${e&&!e.person?' selected':''}>Someone not on Hearthside</option></select></div>
   <div class="f name"><label for="evt"></label><input id="evt" name="title" maxlength="40" value="${esc(e?e.title:'')}" autocomplete="off"></div>
   <div class="ymd"><div><label for="evm">Month</label><select id="evm" name="month">${MON.map((m,i)=>`<option value="${i+1}"${e&&e.month===i+1?' selected':''}>${m}</option>`).join('')}</select></div><div><label for="evd">Day</label><input id="evd" name="day" type="number" inputmode="numeric" min="1" max="31" required value="${e?e.day:''}"></div><div><label for="evy">Year</label><input id="evy" name="year" type="number" inputmode="numeric" min="1900" max="2200" value="${e&&e.year||''}"></div></div>
   <p class="dim small hint"></p><label class="chk"><input type="checkbox" name="yearly"${!e||e.yearly?' checked':''}> Every year</label><div class="err" role="alert"></div>
   <div class="row"><button class="primary">${e?'Save':'Add it'}</button>${e?`<button type="button" class="ghost" data-act="evdel" data-id="${e.id}">Remove</button>`:''}</div></form>`);
  const f=$('#evf'),sync=()=>{const v=f.kind.value,b=v==='birthday',out=b&&!f.person.value;f.querySelector('.who').hidden=!b;f.querySelector('.name').hidden=b&&!out;f.querySelector('.name label').textContent=b?'Their name':v==='anniversary'?"Whose anniversary?":'What is it?';f.title.placeholder=b?'Grandma':v==='anniversary'?'Mom & Dad':'Family reunion';
    f.querySelector('.chk').hidden=v!=='other';f.querySelector('.hint').textContent=v==='other'?(f.yearly.checked?'':'Add the year for something that happens once.'):b?'The year is optional. With it, the room can say how old they are.':'The year is optional. With it, the room can count the years.'};
  f.title=f.querySelector('#evt');f.addEventListener('change',sync);sync();
  f.onsubmit=async v=>{v.preventDefault();v.stopPropagation();const er=f.querySelector('.err'),kind=f.kind.value,person=kind==='birthday'&&f.person.value||null,title=(person?prof(person).display:f.title.value.trim()).slice(0,40),month=+f.month.value,day=+f.day.value,year=+f.year.value||null,yearly=kind!=='other'||f.yearly.checked,b=f.querySelector('.primary');er.textContent='';
    if(!title)return er.textContent=kind==='other'?'Give it a name.':'Add a name.';if(!(day>=1&&day<=new Date(year||2024,month,0).getDate()))return er.textContent=`${MON[month-1]} doesn't have a day ${day||'like that'}.`;if(!yearly&&!year)return er.textContent='Add the year for something that happens once.';
    b.disabled=true;try{const row={kind,title,person,month,day,year,yearly};if(e)await Hub.updateEvent(e.id,row);else await Hub.addEvent(row);await refreshRoom();render();calSheet()}catch(x){er.textContent=x.user?x.message:"That didn't save. Try again.";b.disabled=false}}}

/* ---- posters ---- */
const posterOf=id=>S.posters.find(p=>p.user_id===id&&(p.design||POSTERS.some(x=>x.id===p.art)));
const art=(p,cls='')=>p.design?`<img class="poster ${cls}" data-design="${p.design}" alt="">`:(POSTERS.find(x=>x.id===p.art)||POSTERS[0]).draw(p.tint);
/* Drawings are only ever shown through <img>, where a picture can't run code or load anything. */
const drawn=new Map(),svgURL=s=>'data:image/svg+xml;charset=utf-8,'+encodeURIComponent(s);
/* a big collection only fetches what's on screen */
const peek=new IntersectionObserver(L=>L.forEach(v=>{if(v.isIntersecting){peek.unobserve(v.target);hangOne(v.target)}}),{rootMargin:'200px',scrollMargin:'200px'});
function hangArt(){document.querySelectorAll('img[data-design]:not([src])').forEach(i=>i.closest('.pgrid')?peek.observe(i):hangOne(i))}
async function hangOne(i){const k=i.dataset.design;if(!drawn.has(k))drawn.set(k,Hub.design(+k).catch(()=>null));const d=await drawn.get(k);if(d&&d.svg)i.src=svgURL(d.svg);else{drawn.delete(k);i.classList.add('lost')}}
/* Three spots: people who are here first, then a different set each day. */
function wallPosters(){if(!S.room)return'';const n=Math.floor(PARTY.today()/864e5),L=S.members.filter(p=>posterOf(p.id)),k=L.length||1,at=L.map((p,i)=>({p,o:(i+n*3)%k,h:p.id===Hub.me().id||Hub.isOnline(p)})).sort((a,b)=>b.h-a.h||a.o-b.o).slice(0,3).map(x=>x.p),me=posterOf(Hub.me().id);
  const T=at.map((p,i)=>`<button class="post p${i}" data-act="poster" data-id="${esc(p.id)}" aria-label="${esc(p.display)}'s poster">${art(posterOf(p.id))}<i class="tape"></i><span class="sticker">${esc(p.display)}</span></button>`);
  if(!me&&T.length<3)T.push(`<button class="post p${T.length} none" data-act="pickposter" aria-label="Pick your poster"><i class="tape"></i><span>your<br>poster<br>here</span></button>`);return T.join('')}
function posterCard(){if(!S.room)return'';const p=posterOf(Hub.me().id);return`<h2>Your poster</h2><div class="card pcard">${p?`<div class="pv">${art(p)}</div>`:''}<div><p>${p?'This hangs in the room with your name on it.':'Pick a poster to hang in the room with your name on it.'}</p><button class="primary" data-act="pickposter">${p?'Change it':'Pick a poster'}</button>${S.quota.on?' <button data-act="design">Design a poster</button>':''}${p?'<div><button class="link" data-act="downposter">Take it down</button></div>':''}</div></div>`}
/* ---- live play: an estimate of the free allowance, for the owner only ---- */
const liveCard=()=>S.quota.owner?'<h2>Live play</h2><div class="card" id="live"><p class="dim">Checking…</p></div>':'';
async function fillLive(){const e=document.querySelector('#live');if(!e)return;const r=await Hub.liveReport().catch(()=>null);if(!e.isConnected)return;
  if(!r){e.innerHTML='<p>Live play isn\'t set up yet. Run the newest <b>schema.sql</b> in Supabase to turn it on.</p>';return}
  const cap=2e6,p=r.month/cap,n=v=>Number(v).toLocaleString();e.innerHTML=`<p><b>About ${n(r.month)}</b> of ${n(cap)} free live messages used this month. ${n(r.today)} today.</p><div class="meter" role="img" aria-label="${Math.round(p*100)}% used"><i style="width:${Math.min(100,p*100)}%"></i></div><p class="dim small">${p>.7?'Getting close. Time to think about the $25 a month plan.':'Only you see this. It\'s an estimate; Supabase\'s Usage page has the exact number.'}</p><a class="btn" href="livetest.html">Open the live play test</a>`}
let pick0={art:'',tint:0,design:0},shelf0=[];
async function pickSheet(){const p=posterOf(Hub.me().id);pick0={art:p&&p.art||POSTERS[0].id,tint:p&&p.art?p.tint:0,design:p&&p.design||0};
  shelf0=await later(Hub.gallery().catch(()=>[]))||[];if(pick0.design&&!shelf0.some(d=>d.id===pick0.design))pick0.design=0;
  open(`<h2>Pick your poster</h2><div class="picked"></div><div class="tints" role="group" aria-label="Colors"></div><div class="credit"></div><div class="row"><button class="primary" data-act="hang">Hang it up</button>${S.quota.on?'<button data-act="design">Design my own</button>':''}</div>${shelf0.length?`<h3>Drawn by us</h3><div class="pgrid ours">${shelf0.map(d=>`<button data-act="trydrawn" data-id="${d.id}" aria-label="${esc(d.prompt)}, by ${esc(who(d.user_id))}"><img class="poster" data-design="${d.id}" alt=""></button>`).join('')}</div><h3>Ready-made</h3>`:''}<div class="pgrid stock">${POSTERS.map(x=>`<button data-act="trypost" data-id="${x.id}" aria-label="${esc(x.name)}">${x.draw(0)}</button>`).join('')}</div>`);tryPoster()}
function tryPoster(){const g=shelf0.find(d=>d.id===pick0.design),by=sheet.querySelector(".credit");sheet.querySelectorAll('.pgrid button').forEach(b=>b.classList.toggle('on',b.dataset.id===(g?String(g.id):pick0.art)));
  if(g){sheet.querySelector('.picked').innerHTML=art({design:g.id});sheet.querySelector('.tints').innerHTML='';by.innerHTML=`<b>${esc(who(g.user_id))}</b> asked for: ${esc(g.prompt)}${g.user_id===Hub.me().id||S.quota.owner?`<br><button class="link" data-act="hidedrawn" data-id="${g.id}">Remove from the collection</button>`:''}`;return hangArt()}
  by.innerHTML='';const x=POSTERS.find(q=>q.id===pick0.art);sheet.querySelector('.picked').innerHTML=x.draw(pick0.tint);sheet.querySelector('.tints').innerHTML=x.tints.map((c,i)=>`<button data-act="trytint" data-i="${i}" class="${i===pick0.tint?'on':''}" aria-label="Colors ${i+1}" aria-pressed="${i===pick0.tint}" style="background:linear-gradient(135deg,${c[0]} 33%,${c[1]} 33% 66%,${c[2]} 66%)"></button>`).join('');
  sheet.querySelectorAll('.pgrid button').forEach(b=>b.classList.toggle('on',b.dataset.id===x.id))}
async function hang(row,msg){await Hub.hangPoster(row);await refreshRoom();sheet.close();render();toast(msg||'Your poster is up.')}

/* ---- design a poster ---- */
const MOODS=['Neon','Comic','Sci-fi','Cozy','Spooky','Groovy'];let dz={mood:'Neon',text:'',busy:0,parent:null};
const waits=['Sharpening the pencils…','Sketching it out…','Mixing the colors…','Inking the outlines…','Letting it dry…'];
async function designSheet(show){open('<h2>Design a poster</h2><p class="dim">One second…</p>');await refreshRoom();const L=await Hub.designs(),q=S.quota,busy=L.find(d=>d.status==='drawing'&&Date.now()-new Date(d.created_at)<24e4),done=L.filter(d=>d.status==='done');if(!sheet.open)return;
  if(busy)return watch(busy.id);
  const cur=show&&done.find(d=>d.id===show),left=q.pot_empty?"This month's poster budget is used up. It starts fresh on the 1st.":q.left?`${q.left} drawing${q.left===1?'':'s'} left this week.`:"That's all your drawings for this week.",can=q.left>0&&!q.pot_empty;dz.parent=cur?cur.id:null;
  open(`<h2>${cur?'Here it is':'Design a poster'}</h2>${cur?`<div class="picked big"><img class="poster" data-design="${cur.id}" alt="Your drawing"></div><div class="row"><button class="primary" data-act="hangdesign" data-id="${cur.id}">Hang it up</button><button data-act="design">Start a new one</button></div>`:''}
   <form id="dzf"><label for="dzt">${cur?'Want something different? Say what to change':'What should it show?'}</label><textarea id="dzt" rows="${cur?2:3}" maxlength="300" placeholder="${cur?'Make the raccoon bigger':'A raccoon riding a skateboard through space'}">${cur?'':esc(dz.text)}</textarea>
   ${cur?'':`<div class="seg moods" role="radiogroup" aria-label="Mood">${MOODS.map(m=>`<label><input type="radio" name="mood" value="${m}"${m===dz.mood?' checked':''}><span>${m}</span></label>`).join('')}</div>`}
   <div class="err" role="alert"></div><div class="row"><button class="${cur?'':'primary'}"${can?'':' disabled'}>${cur?'Redraw it':'Draw it'}</button><span class="dim small">${left}</span></div></form>
   ${done.length>(cur?1:0)?`<h3>Your drawings</h3><div class="pgrid">${done.filter(d=>d!==cur).map(d=>`<button data-act="design" data-id="${d.id}" aria-label="${esc(d.prompt)}"><img class="poster" data-design="${d.id}" alt=""></button>`).join('')}</div>`:''}
   ${q.owner?`<div class="own"><p class="small">Only you see this: <b>$${(+q.spent).toFixed(2)}</b> of $${+q.month_cap} used this month${q.average!=null?`, about <b>$${(+q.average).toFixed(2)}</b> a drawing`:''}. ${q.everyone?'Everyone can design posters.':'Right now only you can design posters.'}</p><button class="sm" data-act="openposters" data-on="${q.everyone?'':1}">${q.everyone?'Make it just me again':'Let everyone design posters'}</button></div>`:''}`);
  const f=$('#dzf');f.onsubmit=async e=>{e.preventDefault();e.stopPropagation();const t=$('#dzt').value.trim(),er=f.querySelector('.err'),b=f.querySelector('button');if(t.length<3)return er.textContent='Say a little more about it.';b.disabled=true;er.textContent='';if(!cur)dz.text=t;if(f.mood)dz.mood=f.mood.value;
    try{watch(await Hub.startDesign({prompt:t,mood:cur?cur.mood:dz.mood,parent:cur?cur.id:null}))}catch(x){er.textContent=x.user?x.message:'The poster machine is not answering. Try again in a minute.';b.disabled=false}}}
async function watch(id){if(sheet.open){open(`<h2>Drawing your poster</h2><div class="easel"><i></i></div><p id="dzw" aria-live="polite">${waits[0]}</p><p class="dim small">This takes a minute or two. You can close this and keep looking around. When it's done, it joins the family's poster collection.</p>`);sheet.dataset.design=id}
  if(dz.busy===id)return;dz.busy=id;const t0=Date.now();let d=null,n=0;
  while(Date.now()-t0<21e4){await new Promise(r=>setTimeout(r,2500));if(!Hub.me()||dz.busy!==id)return;const w=$('#dzw');if(w)w.textContent=waits[Math.min(waits.length-1,Math.floor(++n/5))];d=await Hub.design(id).catch(()=>null);if(d&&d.status!=='drawing')break}
  dz.busy=0;const here=sheet.open&&+sheet.dataset.design===id;
  if(d&&d.status==='done'){dz.text='';if(here)designSheet(id);else toast('Your poster is ready. Find it under <b>Me</b>.')}
  else{const m=d&&d.note||'That drawing took too long, so it was stopped. It does not count toward your week.';if(here)open(`<h2>No poster this time</h2><p>${esc(m)}</p><button class="primary" data-act="design">Try again</button>`);else toast(esc(m))}}

const EXTRA={
  candy(){toast(`You got ${esc(DECOR.candy())}.`)},
  egg(d,b){const n=DECOR.find(PARTY.today(),+d.i),b0=document.querySelector(`.egg[data-i="${+d.i}"]`);if(b0)b0.classList.add('got');toast(n<5?`You found an egg! ${n} of 5.`:'All five eggs! New hiding spots tomorrow.');setTimeout(()=>tab==='home'&&render(),500)},
  cal(){calSheet()},ev(d){evSheet(d.id?S.events.find(e=>e.id===+d.id):null)},
  async evdel(d){if(d.sure!=='1'){const e=S.events.find(x=>x.id===+d.id);open(`<h2>Remove this date?</h2><p>${esc(evTitle(e))} comes off the calendar for everyone.</p><button class="primary" data-act="evdel" data-id="${d.id}" data-sure="1">Remove it</button> <button class="ghost" data-act="cal">Keep it</button>`);return}await Hub.removeEvent(+d.id);await refreshRoom();render();calSheet()},
  poster(d){const p=prof(d.id),x=posterOf(d.id);if(!p||!x)return;open(`<h2>${esc(p.display)}'s poster</h2><div class="picked big">${art(x)}</div>${p.id===Hub.me().id?'<button data-act="pickposter">Change it</button>':''}`)},
  pickposter(){return pickSheet()},trypost(d){pick0={art:d.id,tint:0,design:0};tryPoster();sheet.firstChild.scrollTo({top:0,behavior:'smooth'})},trytint(d){pick0.tint=+d.i;tryPoster()},trydrawn(d){pick0.design=+d.id;tryPoster();sheet.firstChild.scrollTo({top:0,behavior:'smooth'})},
  async hidedrawn(d){if(d.sure!=='1')return open(`<h2>Remove this drawing?</h2><div class="picked">${art({design:+d.id})}</div><p>Nobody will be able to pick it anymore. If it's already on someone's wall, it stays there.</p><button class="primary" data-act="hidedrawn" data-id="${d.id}" data-sure="1">Remove it</button> <button class="ghost" data-act="pickposter">Keep it</button>`);await Hub.hideDesign(+d.id);await pickSheet()},
  hang(){return hang(pick0.design?{art:'',tint:0,design:pick0.design}:{art:pick0.art,tint:pick0.tint,design:null})},hangdesign(d){return hang({art:'',tint:0,design:+d.id})},
  async downposter(){await Hub.takePoster();await refreshRoom();render();toast('Your poster is down.')},
  design(d){return designSheet(d.id?+d.id:0)},
  async openposters(d){await Hub.openPosters(!!d.on);await designSheet()},
};
