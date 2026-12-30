'use strict';
/* ============ Hub data layer: Supabase when configured, local "test mode" otherwise ============
   Shared by the hub and every game page. Exposes window.Hub. */
(function(){
const CFG=window.HUB_CONFIG||{};
// Local test mode: open any hub page with ?test=1 (turn off with ?test=0). Uses fake accounts stored on this device, never the real server.
const TQ=/[?&]test=([01])/.exec(location.search);if(TQ){try{TQ[1]==='1'?localStorage.setItem('hub-force-test','1'):localStorage.removeItem('hub-force-test')}catch(e){}}
const FORCE_TEST=(()=>{try{return localStorage.getItem('hub-force-test')==='1'}catch(e){return false}})();
const WANT=!FORCE_TEST&&!!(CFG.supabaseUrl&&CFG.supabaseKey),LIVE=WANT&&!!window.supabase;
const EMAIL=u=>`${u.toLowerCase()}@players.example.com`;
const ONLINE_MS=150000;
// Notes on the chalkboard are stored in the activity table with these kinds. Games never hear about them (they arrive as 'social', not 'activity').
const SOCIAL=['note','reply','heart','unnote'];const evt=r=>r&&SOCIAL.includes(r.kind)?'social':'activity';
const err=m=>{const e=new Error(m);e.user=true;throw e};
const cleanUser=u=>{u=String(u||'').trim().toLowerCase();if(!/^[a-z0-9_]{3,16}$/.test(u))err('Usernames are 3–16 letters, numbers or underscores.');return u};

/* ---------------- Supabase backend ---------------- */
function live(){
  const sb=window.supabase.createClient(CFG.supabaseUrl,CFG.supabaseKey,{auth:{persistSession:true,autoRefreshToken:true,storageKey:'hub-auth'}});
  let me=null;
  const q=async p=>{const{data,error}=await p;if(error)err(error.message);return data};
  async function loadMe(){const{data:{session}}=await sb.auth.getSession();if(!session){me=null;return null}
    const{data}=await sb.from('profiles').select('*').eq('id',session.user.id).maybeSingle();me=data||{id:session.user.id,pending:true};return me}
  return{
    mode:'live',
    async init(){return loadMe()},
    me:()=>me,
    async signUp(username,password,code,display){username=cleanUser(username);if((password||'').length<6)err('Passwords need at least 6 characters.');
      const ok=await q(sb.rpc('invite_ok',{p_code:code}));if(!ok)err('That invite code is not valid or has already been used.');
      const{error}=await sb.auth.signUp({email:EMAIL(username),password});if(error){if(/registered|exists/i.test(error.message))err('That username is taken.');err(error.message)}
      const{data:{session}}=await sb.auth.getSession();if(!session){const r=await sb.auth.signInWithPassword({email:EMAIL(username),password});if(r.error)err('Account made, but sign-in failed. In Supabase, turn off "Confirm email" (see the setup guide).')}
      await q(sb.rpc('claim_invite',{p_code:code,p_username:username,p_display:(display||username).slice(0,16)}));return loadMe()},
    async finishSignUp(username,code,display){await q(sb.rpc('claim_invite',{p_code:code,p_username:cleanUser(username),p_display:(display||username).slice(0,16)}));return loadMe()},
    async signIn(username,password){username=cleanUser(username);const{error}=await sb.auth.signInWithPassword({email:EMAIL(username),password});if(error)err('Wrong username or password.');return loadMe()},
    async signOut(){await sb.auth.signOut();me=null},
    async changePassword(pw){if((pw||'').length<6)err('Passwords need at least 6 characters.');const{error}=await sb.auth.updateUser({password:pw});if(error)err(error.message)},
    async updateProfile(p){await q(sb.from('profiles').update(p).eq('id',me.id));Object.assign(me,p)},
    async heartbeat(status){if(me&&!me.pending)await sb.rpc('heartbeat',{p_status:status||''})},
    async loadSave(game){const d=await q(sb.from('saves').select('data,updated_at').eq('user_id',me.id).eq('game',game).maybeSingle());return d?d.data:null},
    async putSave(game,data){await q(sb.from('saves').upsert({user_id:me.id,game,data,updated_at:new Date().toISOString()}))},
    async postScore(s){await q(sb.rpc('post_score',{p_game:s.game,p_board:s.board,p_hero_id:String(s.heroId),p_hero:s.hero,p_cls:s.cls||'',p_diff:s.diff||0,p_hc:!!s.hc,p_value:s.value,p_lower_better:!!s.lowerBetter,p_meta:s.meta||{}}))},
    async postActivity(a){await q(sb.from('activity').insert({user_id:me.id,game:a.game,kind:a.kind,text:a.text.slice(0,200),meta:a.meta||{}}))},
    async board(game,board,lowerBetter,limit=50){return q(sb.from('scores').select('*,profiles(display,username,avatar)').eq('game',game).eq('board',board).order('value',{ascending:!!lowerBetter}).limit(limit))},
    async feed(limit=60){return q(sb.from('activity').select('*,profiles(display,username,avatar)').not('kind','in','('+SOCIAL.join(',')+')').order('created_at',{ascending:false}).limit(limit))},
    async wall(limit=300){return q(sb.from('activity').select('*').in('kind',SOCIAL).order('created_at',{ascending:false}).limit(limit))},
    /* Photos live in their own table (schema.sql, "photos"). hasPhotos() is false until the owner has run that part. */
    async hasPhotos(){const{error}=await sb.from('photos').select('id').limit(1);return!error},
    async addPhoto(p){return(await q(sb.from('photos').insert({user_id:me.id,thumb:p.thumb,img:p.img}).select('id').single())).id},
    async photo(id,col){const d=await q(sb.from('photos').select(col==='thumb'?'thumb':'img').eq('id',id).maybeSingle());return d?d.thumb||d.img:null},
    async removePhoto(id){await q(sb.from('photos').delete().eq('id',id).eq('user_id',me.id))},
    async removeActivity(id){await q(sb.from('activity').delete().eq('id',id).eq('user_id',me.id))},
    /* Calendar, posters and "Design a poster" (schema.sql, last section). These throw until the owner has run that part. */
    async events(){return q(sb.from('events').select('*'))},
    async addEvent(e){await q(sb.from('events').insert(Object.assign({user_id:me.id},e)))},
    async updateEvent(id,e){await q(sb.from('events').update(e).eq('id',id))},
    async removeEvent(id){await q(sb.from('events').delete().eq('id',id))},
    async posters(){return q(sb.from('posters').select('*'))},
    async hangPoster(p){await q(sb.from('posters').upsert({user_id:me.id,art:p.art||'',tint:p.tint||0,design:p.design||null,updated_at:new Date().toISOString()}))},
    async takePoster(){await q(sb.from('posters').delete().eq('user_id',me.id))},
    async posterQuota(){return q(sb.rpc('poster_quota'))},
    async openPosters(on){await q(sb.rpc('open_posters',{p_on:on}))},
    async designs(){return q(sb.from('designs').select('id,prompt,mood,status,created_at').eq('user_id',me.id).order('created_at',{ascending:false}).limit(12))},
    async gallery(){return q(sb.from('designs').select('id,user_id,prompt,created_at').eq('status','done').eq('hidden',false).order('created_at',{ascending:false}).limit(200))},
    async hideDesign(id){await q(sb.rpc('hide_design',{p_id:id}))},
    async design(id){return q(sb.from('designs').select('svg,status,note').eq('id',id).maybeSingle())},
    async startDesign(d){const{data,error}=await sb.functions.invoke('poster',{body:d});if(error)err('The poster machine is not answering. Try again in a minute.');if(data.error)err(data.error);return data.id},
    watchRoom(cb){const ch=sb.channel('hub-room').on('postgres_changes',{event:'*',schema:'public',table:'events'},()=>cb()).on('postgres_changes',{event:'*',schema:'public',table:'posters'},()=>cb()).subscribe();return()=>sb.removeChannel(ch)},
    async recent(){return q(sb.from('saves').select('game,updated_at').eq('user_id',me.id))},
    async members(){return q(sb.from('profiles').select('*').order('display'))},
    async friendships(){return q(sb.from('friendships').select('*'))},
    async requestFriend(username){username=cleanUser(username);const p=await q(sb.from('profiles').select('id').eq('username',username).maybeSingle());if(!p)err('No player with that username.');if(p.id===me.id)err("That's you!");
      const ex=await q(sb.from('friendships').select('*').or(`and(requester.eq.${me.id},addressee.eq.${p.id}),and(requester.eq.${p.id},addressee.eq.${me.id})`));
      if(ex.length){const f=ex[0];if(f.status==='pending'&&f.addressee===me.id)return this.respondFriend(f.id,true);err(f.status==='accepted'?'You are already friends.':'Request already sent.')}
      await q(sb.from('friendships').insert({requester:me.id,addressee:p.id}))},
    async respondFriend(id,accept){if(accept)await q(sb.from('friendships').update({status:'accepted'}).eq('id',id));else await q(sb.from('friendships').delete().eq('id',id))},
    async removeFriend(id){await q(sb.from('friendships').delete().eq('id',id))},
    async createInvite(){return q(sb.rpc('create_invite'))},
    async myInvites(){return q(sb.from('invites').select('*').eq('created_by',me.id).order('created_at',{ascending:false}))},
    subscribe(cb){const ch=sb.channel('hub-live').on('postgres_changes',{event:'INSERT',schema:'public',table:'activity'},p=>cb(evt(p.new),p.new))
        .on('postgres_changes',{event:'*',schema:'public',table:'friendships'},p=>cb('friends',p.new))
        .on('postgres_changes',{event:'UPDATE',schema:'public',table:'profiles'},p=>cb('profile',p.new)).subscribe();return()=>sb.removeChannel(ch)},
  }}

/* ---------------- Local test backend (this device only) ---------------- */
function mock(){
  const K='hub-test-db',S='hub-test-session';
  const db=()=>{let d;try{d=JSON.parse(localStorage.getItem(K))}catch(e){}if(!d)d={users:[],profiles:[],invites:[{code:'TEST-0000',created_by:null}],friendships:[],saves:[],scores:[],activity:[],seq:1};return d};
  const put=d=>localStorage.setItem(K,JSON.stringify(d));
  let me=null;const listeners=[];const emit=(t,r)=>listeners.forEach(f=>{try{f(t,r)}catch(e){}});
  const prof=(d,id)=>{const p=d.profiles.find(p=>p.id===id);return p?{display:p.display,username:p.username,avatar:p.avatar}:null};
  const delay=v=>new Promise(r=>setTimeout(()=>r(v),40));
  return{
    mode:'test',
    async init(){const d=db(),id=localStorage.getItem(S);me=d.profiles.find(p=>p.id===id)||null;return me},
    me:()=>me,
    async signUp(username,password,code,display){username=cleanUser(username);if((password||'').length<6)err('Passwords need at least 6 characters.');const d=db();code=String(code||'').trim().toUpperCase();
      const inv=d.invites.find(i=>i.code===code&&!i.used_by);if(!inv)err('That invite code is not valid or has already been used.');if(d.profiles.some(p=>p.username===username))err('That username is taken.');
      const id='u'+(d.seq++);d.users.push({id,username,password});const p={id,username,display:(display||username).slice(0,16),avatar:'wolf',created_at:new Date().toISOString(),last_seen:new Date().toISOString(),status:''};d.profiles.push(p);
      inv.used_by=id;inv.used_at=new Date().toISOString();put(d);localStorage.setItem(S,id);me=p;return delay(me)},
    async signIn(username,password){username=cleanUser(username);const d=db(),u=d.users.find(u=>u.username===username&&u.password===password);if(!u)err('Wrong username or password.');localStorage.setItem(S,u.id);me=d.profiles.find(p=>p.id===u.id);return delay(me)},
    async signOut(){localStorage.removeItem(S);me=null},
    async changePassword(pw){if((pw||'').length<6)err('Passwords need at least 6 characters.');const d=db();d.users.find(u=>u.id===me.id).password=pw;put(d)},
    async updateProfile(p){const d=db();Object.assign(d.profiles.find(x=>x.id===me.id),p);put(d);Object.assign(me,p)},
    async heartbeat(status){if(!me)return;const d=db(),p=d.profiles.find(x=>x.id===me.id);if(p){p.last_seen=new Date().toISOString();p.status=status||'';put(d)}},
    async loadSave(game){const s=db().saves.find(s=>s.user_id===me.id&&s.game===game);return delay(s?s.data:null)},
    async putSave(game,data){const d=db();d.saves=d.saves.filter(s=>!(s.user_id===me.id&&s.game===game));d.saves.push({user_id:me.id,game,data,updated_at:new Date().toISOString()});put(d)},
    async postScore(s){const d=db();let r=d.scores.find(x=>x.user_id===me.id&&x.game===s.game&&x.board===s.board&&x.hero_id===String(s.heroId));
      const better=!r||(s.lowerBetter?s.value<r.value:s.value>r.value)||(s.meta&&s.meta.force);
      if(!r){r={id:d.seq++,user_id:me.id,game:s.game,board:s.board,hero_id:String(s.heroId)};d.scores.push(r)}
      if(better)Object.assign(r,{hero:s.hero,cls:s.cls||'',diff:s.diff||0,hc:!!s.hc,value:s.value,meta:s.meta||{},updated_at:new Date().toISOString()});put(d)},
    async postActivity(a){const d=db(),r={id:d.seq++,user_id:me.id,game:a.game,kind:a.kind,text:a.text.slice(0,200),meta:a.meta||{},created_at:new Date().toISOString()};d.activity.push(r);put(d);emit(evt(r),r)},
    async board(game,board,lowerBetter,limit=50){const d=db();return delay(d.scores.filter(s=>s.game===game&&s.board===board&&s.value!=null).sort((a,b)=>lowerBetter?a.value-b.value:b.value-a.value).slice(0,limit).map(s=>Object.assign({},s,{profiles:prof(d,s.user_id)})))},
    async feed(limit=60){const d=db();return delay(d.activity.filter(a=>!SOCIAL.includes(a.kind)).reverse().slice(0,limit).map(a=>Object.assign({},a,{profiles:prof(d,a.user_id)})))},
    async wall(limit=300){return delay(db().activity.filter(a=>SOCIAL.includes(a.kind)).reverse().slice(0,limit))},
    async hasPhotos(){return true},
    async addPhoto(p){const L=JSON.parse(localStorage.getItem('hub-test-photos')||'{}'),id=Date.now();L[id]={u:me.id,thumb:p.thumb,img:p.img};try{localStorage.setItem('hub-test-photos',JSON.stringify(L))}catch(e){err('Test mode is out of room for photos.')}return id},
    async photo(id,col){const p=JSON.parse(localStorage.getItem('hub-test-photos')||'{}')[id];return delay(p?p[col==='thumb'?'thumb':'img']:null)},
    async removePhoto(id){const L=JSON.parse(localStorage.getItem('hub-test-photos')||'{}');if(L[id]&&L[id].u===me.id)delete L[id];localStorage.setItem('hub-test-photos',JSON.stringify(L))},
    async removeActivity(id){const d=db();d.activity=d.activity.filter(a=>!(a.id===id&&a.user_id===me.id));put(d)},
    async events(){return delay(db().events||[])},
    async addEvent(e){const d=db();(d.events=d.events||[]).push(Object.assign({id:d.seq++,user_id:me.id,created_at:new Date().toISOString()},e));put(d)},
    async updateEvent(id,e){const d=db();Object.assign(d.events.find(x=>x.id===id),e);put(d)},
    async removeEvent(id){const d=db();d.events=d.events.filter(x=>x.id!==id);put(d)},
    async posters(){return delay(db().posters||[])},
    async hangPoster(p){const d=db();d.posters=(d.posters||[]).filter(x=>x.user_id!==me.id);d.posters.push({user_id:me.id,art:p.art||'',tint:p.tint||0,design:p.design||null});put(d)},
    async takePoster(){const d=db();d.posters=(d.posters||[]).filter(x=>x.user_id!==me.id);put(d)},
    async posterQuota(){const d=db(),D=d.designs||[],own=(d.profiles[0]||{}).id===me.id;return delay({owner:own,everyone:!!d.postersOpen,on:own||!!d.postersOpen,per_week:5,left:Math.max(0,5-D.filter(x=>x.user_id===me.id&&x.status==='done').length),pot_empty:false,spent:own?D.length*.14:null,average:own&&D.length?.14:null,month_cap:10})},
    async openPosters(on){const d=db();d.postersOpen=on;put(d)},
    async designs(){return delay((db().designs||[]).filter(x=>x.user_id===me.id).reverse())},
    async gallery(){return delay((db().designs||[]).filter(x=>x.status==='done'&&!x.hidden).reverse())},
    async hideDesign(id){const d=db();d.designs.find(x=>x.id===id).hidden=true;put(d)},
    async design(id){return delay((db().designs||[]).find(x=>x.id===id)||null)},
    // Test mode never calls Claude: it hands back a stand-in picture (or a polite no, if you ask for "fail").
    async startDesign(p){const d=db(),id=d.seq++;(d.designs=d.designs||[]).push({id,user_id:me.id,prompt:p.prompt,mood:p.mood,status:'drawing',created_at:new Date().toISOString()});put(d);
      setTimeout(()=>{const e=db(),x=e.designs.find(x=>x.id===id),h=id*67%360;if(/fail/.test(p.prompt))Object.assign(x,{status:'failed',note:'Test mode: pretending that one could not be drawn.'});else Object.assign(x,{status:'done',svg:`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 280"><rect width="200" height="280" fill="hsl(${h} 60% 30%)"/><circle cx="100" cy="120" r="64" fill="hsl(${h+150} 80% 65%)"/><text x="100" y="250" text-anchor="middle" font-family="sans-serif" font-weight="900" font-size="24" fill="#fff">TEST ART</text></svg>`});put(e)},4000);return delay(id)},
    watchRoom(){return()=>{}},
    async recent(){return delay(db().saves.filter(s=>s.user_id===me.id).map(s=>({game:s.game,updated_at:s.updated_at})))},
    async members(){return delay(db().profiles.slice().sort((a,b)=>a.display.localeCompare(b.display)))},
    async friendships(){const d=db();return delay(d.friendships.filter(f=>f.requester===me.id||f.addressee===me.id))},
    async requestFriend(username){username=cleanUser(username);const d=db(),p=d.profiles.find(p=>p.username===username);if(!p)err('No player with that username.');if(p.id===me.id)err("That's you!");
      const ex=d.friendships.find(f=>(f.requester===me.id&&f.addressee===p.id)||(f.requester===p.id&&f.addressee===me.id));
      if(ex){if(ex.status==='pending'&&ex.addressee===me.id)return this.respondFriend(ex.id,true);err(ex.status==='accepted'?'You are already friends.':'Request already sent.')}
      d.friendships.push({id:d.seq++,requester:me.id,addressee:p.id,status:'pending',created_at:new Date().toISOString()});put(d);emit('friends',{})},
    async respondFriend(id,accept){const d=db(),f=d.friendships.find(f=>f.id===id);if(!f)return;if(accept)f.status='accepted';else d.friendships=d.friendships.filter(x=>x!==f);put(d);emit('friends',{})},
    async removeFriend(id){const d=db();d.friendships=d.friendships.filter(f=>f.id!==id);put(d);emit('friends',{})},
    async createInvite(){const d=db();if(d.invites.filter(i=>i.created_by===me.id&&!i.used_by).length>=10)err('You already have 10 unused invite codes.');const c=Math.random().toString(16).slice(2,6).toUpperCase()+'-'+Math.random().toString(16).slice(2,6).toUpperCase();d.invites.push({code:c,created_by:me.id,created_at:new Date().toISOString()});put(d);return c},
    async myInvites(){return delay(db().invites.filter(i=>i.created_by===me.id).reverse())},
    subscribe(cb){listeners.push(cb);const f=e=>{if(e.key===K)cb('sync',{})};addEventListener('storage',f);return()=>{listeners.splice(listeners.indexOf(cb),1);removeEventListener('storage',f)}},
  }}

const B=LIVE?live():WANT?{mode:'down',async init(){return null},me:()=>null,subscribe(){return()=>{}}}:mock();
B.isOnline=p=>p&&Date.now()-new Date(p.last_seen).getTime()<ONLINE_MS;
B.configured=LIVE;
B.name=CFG.name||'Hearthside';
window.Hub=B;

/* ---------------- "Update available" notice ----------------
   tools/build_hub.py writes version.json at the site root on every build. Every page that loads api.js
   (the hub and all games) checks it every few minutes and whenever the app comes back to the foreground.
   If it changed since this page loaded, a small notice offers a refresh. Nothing reloads on its own.
   Before reloading, games get a chance to save: window.ONLINE.beforeReload() (or .flush()), max 4 s. */
(function(){
  const BASE=(document.currentScript&&document.currentScript.src)?new URL('.',document.currentScript.src).href:new URL('.',location.href).href;
  let seen=null,shown=false,dismissed=null,busy=false;
  async function check(){
    if(busy||shown||document.hidden)return;busy=true;
    try{const r=await fetch(BASE+'version.json?t='+Date.now(),{cache:'no-store'});if(!r.ok)return;const v=(await r.json()).v;
      if(!v)return;if(seen==null){seen=v;return}if(v!==seen&&v!==dismissed)show(v)}catch(e){}finally{busy=false}}
  function show(v){shown=true;
    const d=document.createElement('div');d.id='hubUpdate';d.setAttribute('role','status');
    d.style.cssText='position:fixed;left:50%;transform:translateX(-50%);top:calc(56px + env(safe-area-inset-top,0px));z-index:9999;display:flex;align-items:center;gap:10px;'+
      'background:rgba(20,14,9,.96);border:1px solid #d4ae66;border-radius:14px;padding:8px 8px 8px 14px;box-shadow:0 8px 28px rgba(0,0,0,.7);font:600 14px Spectral,Georgia,serif;color:#efe6d0;max-width:calc(100vw - 24px)';
    d.innerHTML='<span>✨ A new version is ready</span><button id="hubUpdGo" style="font:700 13px Cinzel,Georgia,serif;color:#fff;background:linear-gradient(#b0602a,#6a2a10);border:1px solid #e0a060;border-radius:10px;padding:7px 12px;min-height:36px;cursor:pointer">Refresh</button>'+
      '<button id="hubUpdX" aria-label="Later" style="font:700 14px Cinzel,Georgia,serif;color:#9a8e78;background:transparent;border:0;padding:6px 8px;min-height:36px;cursor:pointer">✕</button>';
    const stop=e=>e.stopPropagation();['pointerdown','mousedown','touchstart','click'].forEach(t=>d.addEventListener(t,stop));
    document.body.appendChild(d);
    d.querySelector('#hubUpdGo').onclick=async()=>{d.querySelector('#hubUpdGo').textContent='Saving…';
      try{const O=window.ONLINE,f=O&&(O.beforeReload||O.flush);if(f)await Promise.race([f.call(O),new Promise(r=>setTimeout(r,4000))])}catch(e){}
      location.reload()};
    d.querySelector('#hubUpdX').onclick=()=>{d.remove();shown=false;dismissed=v}}
  B.checkForUpdate=check;
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',check);else check();
  setInterval(check,180000);
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)check()});
})();
})();
