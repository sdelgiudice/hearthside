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
const ONLINE_MS=150000,MONTH=30*864e5;
// Notes on the chalkboard are stored in the activity table with these kinds. Games never hear about them (they arrive as 'social', not 'activity').
const SOCIAL=['note','reply','heart','unnote'];const HOUSE=['say','invite'];const QUIET=[...SOCIAL,'call',...HOUSE];const evt=r=>r&&QUIET.includes(r.kind)?'social':'activity';
// Only a real FaceTime invitation is ever stored or opened.
const callUrl=u=>{try{u=new URL(String(u||'').trim());return u.protocol==='https:'&&u.hostname==='facetime.apple.com'&&/^\/join/.test(u.pathname)&&!u.username&&!u.port&&u.href.length<600?u.href:''}catch(e){return''}};
// one line of plain text: no control characters or invisible direction marks
const clean=(t,n)=>typeof t==='string'?t.replace(/[\u0000-\u001f\u007f\u200b-\u200f\u2028-\u202e\u2060-\u2069]+/g,' ').trim().slice(0,n):'';
const err=m=>{const e=new Error(m);e.user=true;throw e};
const cleanUser=u=>{u=String(u||'').trim().toLowerCase();if(!/^[a-z0-9_]{3,16}$/.test(u))err('Usernames are 3–16 letters, numbers or underscores.');return u};

const DEVICE=()=>{const u=navigator.userAgent,ipad=/iPad/.test(u)||/Macintosh/.test(u)&&navigator.maxTouchPoints>1;return(/iPhone/.test(u)?'iPhone':ipad?'iPad':/Android/.test(u)?'Android':/Macintosh/.test(u)?'Mac':/Windows/.test(u)?'Windows':'Computer')+(matchMedia('(display-mode: standalone)').matches||navigator.standalone?', app':', browser')};

/* ---------------- Supabase backend ---------------- */
let dialing=null;const redial=RT=>dialing||(dialing=(async()=>{try{await Promise.race([RT.disconnect(),new Promise(r=>setTimeout(r,1500))])}catch(e){}RT.connect();setTimeout(()=>{dialing=null},3000)})());
function live(){
  const sb=window.supabase.createClient(CFG.supabaseUrl,CFG.supabaseKey,{auth:{persistSession:true,autoRefreshToken:true,storageKey:'hub-auth'}});
  let me=null,net=false,subCh=null,subN=0,wallC=null;const subs=new Set();
  const q=async p=>{const{data,error}=await p;if(error)err(error.message);return data};
  async function loadMe(){const{data:{session},error:e1}=await sb.auth.getSession();net=!!e1&&(!e1.status||e1.status>=500);if(!session){me=null;return null}
    const{data,error:e2}=await sb.from('profiles').select('*').eq('id',session.user.id).maybeSingle();net=!!e2;me=data||{id:session.user.id,pending:true};return me}
  return{
    mode:'live',
    async init(){return loadMe()},
    /* true when the last look at who's signed in failed because the server couldn't be reached */
    netDown:()=>net,
    me:()=>me,
    async signUp(username,password,code,display){username=cleanUser(username);if((password||'').length<6)err('Passwords need at least 6 characters.');
      const ok=await q(sb.rpc('invite_ok',{p_code:code}));if(!ok)err('That invite code is not valid or has already been used.');
      const{error}=await sb.auth.signUp({email:EMAIL(username),password});if(error){if(/registered|exists/i.test(error.message))err('That username is taken.');err(error.message)}
      const{data:{session}}=await sb.auth.getSession();if(!session){const r=await sb.auth.signInWithPassword({email:EMAIL(username),password});if(r.error)err('Account made, but sign-in failed. In Supabase, turn off "Confirm email" (see the setup guide).')}
      await q(sb.rpc('claim_invite',{p_code:code,p_username:username,p_display:(display||username).slice(0,16)}));return loadMe()},
    async finishSignUp(username,code,display){await q(sb.rpc('claim_invite',{p_code:code,p_username:cleanUser(username),p_display:(display||username).slice(0,16)}));return loadMe()},
    async signIn(username,password){username=cleanUser(username);const{error}=await sb.auth.signInWithPassword({email:EMAIL(username),password});if(error)err(error.status===429?'Too many tries. Wait a minute, then try again.':error.status>=400&&error.status<500?'Wrong username or password.':'Could not reach the server. Check your connection and try again.');return loadMe()},
    async signOut(){await sb.auth.signOut();me=null},
    async changePassword(pw){if((pw||'').length<6)err('Passwords need at least 6 characters.');const{error}=await sb.auth.updateUser({password:pw});if(error)err(error.message)},
    async updateProfile(p){await q(sb.from('profiles').update(p).eq('id',me.id));Object.assign(me,p)},
    async heartbeat(status){if(me&&!me.pending)await sb.rpc('heartbeat',{p_status:status||''})},
    async loadSave(game){const d=await q(sb.from('saves').select('data,updated_at').eq('user_id',me.id).eq('game',game).maybeSingle());return d?d.data:null},
    async putSave(game,data){await q(sb.from('saves').upsert({user_id:me.id,game,data,updated_at:new Date().toISOString()}))},
    async postScore(s){await q(sb.rpc('post_score',{p_game:s.game,p_board:s.board,p_hero_id:String(s.heroId),p_hero:s.hero,p_cls:s.cls||'',p_diff:s.diff||0,p_hc:!!s.hc,p_value:s.value,p_lower_better:!!s.lowerBetter,p_meta:s.meta||{}}))},
    async postActivity(a){await q(sb.from('activity').insert({user_id:me.id,game:a.game,kind:a.kind,text:a.text.slice(0,200),meta:a.meta||{}}))},
    async board(game,board,lowerBetter,limit=50){return q(sb.from('scores').select('*,profiles(display,username,avatar)').eq('game',game).eq('board',board).order('value',{ascending:!!lowerBetter}).limit(limit))},
    async feed(limit=60){return q(sb.from('activity').select('*,profiles(display,username,avatar)').not('kind','in','('+QUIET.join(',')+')').order('created_at',{ascending:false}).limit(limit))},
    /* house chat and invites: activity rows of kinds 'say' and 'invite', shown for 30 days; everyone clears out their own old ones */
    async houseLog(after){return q(sb.from('activity').select('id,user_id,kind,meta,created_at').in('kind',HOUSE).gt('id',after||0).gte('created_at',new Date(Date.now()-MONTH).toISOString()).order('id',{ascending:false}).limit(200))},
    async housePost(kind,text,meta){return q(sb.from('activity').insert({user_id:me.id,game:'hub',kind,text:text.slice(0,200),meta}).select('id,user_id,kind,meta,created_at').single())},
    async houseSweep(){await q(sb.from('activity').delete().eq('user_id',me.id).in('kind',HOUSE).lt('created_at',new Date(Date.now()-MONTH).toISOString()))},
    /* every photo post, reply, heart and take-down there has ever been, newest first. The first call fetches them all in pages;
       after that only new rows are fetched (looking back a little, in case two people posted at the same moment). */
    async wall(limit){if(limit)return q(sb.from('activity').select('*').in('kind',SOCIAL).order('created_at',{ascending:false}).limit(limit));
      if(!wallC||wallC.u!==me.id)wallC={u:me.id,rows:new Map(),top:0};const c=wallC;let after=Math.max(0,c.top-20),d;
      do{d=await q(sb.from('activity').select('id,user_id,kind,meta,created_at').in('kind',SOCIAL).gt('id',after).order('id',{ascending:true}).limit(500));for(const r of d)c.rows.set(r.id,r);if(d.length)after=d[d.length-1].id;c.top=Math.max(c.top,after)}while(d.length===500);
      return[...c.rows.values()].sort((a,b)=>b.id-a.id)},
    /* Photos live in their own table (schema.sql, "photos"). hasPhotos() is false until the owner has run that part. */
    async hasPhotos(){const{error}=await sb.from('photos').select('id').limit(1);return!error},
    async addPhoto(p){return(await q(sb.from('photos').insert({user_id:me.id,thumb:p.thumb,img:p.img}).select('id').single())).id},
    async photo(id,col){const d=await q(sb.from('photos').select(col==='thumb'?'thumb':'img').eq('id',id).maybeSingle());return d?d.thumb||d.img:null},
    async removePhoto(id){await q(sb.from('photos').delete().eq('id',id).eq('user_id',me.id))},
    async removeActivity(id){await q(sb.from('activity').delete().eq('id',id).eq('user_id',me.id))},
    /* Calendar, posters and "Design a poster" (schema.sql, last section). These throw until the owner has run that part. */
    /* The family's voice call: a FaceTime link kept as an activity row of kind 'call' (newest wins), so members only and no extra table. */
    async callLink(){const d=await q(sb.from('activity').select('meta').eq('kind','call').order('created_at',{ascending:false}).limit(1).maybeSingle());return callUrl(d&&d.meta&&d.meta.url)},
    async setCallLink(u){const url=u?callUrl(u):'';if(u&&!url)err("That isn't a FaceTime link. It should start with https://facetime.apple.com/join");await q(sb.from('activity').insert({user_id:me.id,game:'hub',kind:'call',text:url?'set up the family call.':'turned off the family call.',meta:{url}}));
      const old=await q(sb.from('activity').select('id').eq('kind','call').eq('user_id',me.id).order('created_at',{ascending:false}));if(old.length>1)await q(sb.from('activity').delete().in('id',old.slice(1).map(r=>r.id)).eq('user_id',me.id))},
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
    /* A game's built-in guide, answered by AI (supabase/functions/guide). In Supabase its address is 'super-endpoint' (shown there under the name guide); an address can't be changed once made. d = {game, q, guide, state}; resolves to the answer text. */
    async askGuide(d){const{data,error}=await sb.functions.invoke('super-endpoint',{body:d});if(error)err('The guide is not answering. Try again in a minute.');if(data.error)err(data.error);return data.answer},
    /* Buzzed In: quiz boards written by AI (supabase/functions/quiz; in Supabase it is named quiz and its address is swift-action). The board is read back with quizBoard once its status is 'done'. */
    async quizQuota(){return q(sb.rpc('quiz_quota'))},
    async quizStart(d){const{data,error}=await sb.functions.invoke('swift-action',{body:d});if(error)err('The quiz writer is not answering. Try again in a minute.');if(data.error)err(data.error);return data.id},
    async quizBoard(id){return q(sb.from('quiz_boards').select('id,user_id,status,note,board,level,rounds').eq('id',id).maybeSingle())},
    watchRoom(cb){const ch=sb.channel('hub-room').on('postgres_changes',{event:'*',schema:'public',table:'events'},()=>{B._used(1);cb()}).on('postgres_changes',{event:'*',schema:'public',table:'posters'},()=>{B._used(1);cb()}).subscribe();return()=>sb.removeChannel(ch)},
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
    /* Feedback and The Daily (schema.sql, last two sections). These throw until the owner has run that part. */
    async feedback(){return q(sb.from('feedback').select('*').order('created_at',{ascending:false}).limit(300))},
    async sendFeedback(f){await q(sb.rpc('send_feedback',{p_game:String(f.game||'hub'),p_kind:f.kind==='bug'?'bug':'idea',p_body:String(f.text||''),p_device:DEVICE()}))},
    async answerFeedback(id,f){await q(sb.from('feedback').update({status:f.status,reply:f.reply,updated_at:new Date().toISOString()}).eq('id',id))},
    async removeFeedback(id){await q(sb.from('feedback').delete().eq('id',id))},
    async dailyGames(){return q(sb.from('daily_games').select('*').order('pos').order('id'))},
    async saveDailyGame(id,g){await q(id?sb.from('daily_games').update(g).eq('id',id):sb.from('daily_games').insert(g))},
    async removeDailyGame(id){await q(sb.from('daily_games').delete().eq('id',id))},
    async dailyResults(since,game){let x=sb.from('daily_results').select('*').gte('day',since);if(game)x=x.eq('game_id',game);return q(x.order('day',{ascending:false}).order('id',{ascending:false}).limit(1000))},
    async postDaily(r){const{error}=await sb.from('daily_results').insert(Object.assign({user_id:me.id},r));if(error)err(error.code==='23505'?'You already posted that one.':error.message)},
    async removeDaily(id){await q(sb.from('daily_results').delete().eq('id',id))},
    /* live play (schema.sql, "Live play"): the pipe Hub.room is built on. Private channels, so only members get in. */
    async _ready(){return q(sb.rpc('live_ready'))},
    async _count(n){await q(sb.rpc('live_count',{p_n:Math.round(n)}))},
    async liveReport(){return q(sb.rpc('live_report'))},
    _wire(topic,key,on){let ch=null,up=false,dead=false,meta=null,gen=0,dog=0;const RT=sb.realtime,wait=ms=>new Promise(r=>setTimeout(r,ms));
      const status=(u,why)=>{clearTimeout(dog);if(!u&&!dead)dog=setTimeout(build,why==='denied'?60000:15000);if(u!==up||why==='denied'){up=u;on.status(u,why)}};
      async function build(){if(dead)return;const g=++gen;clearTimeout(dog);dog=setTimeout(build,20000);
        try{if(ch){const o=ch;ch=null;await Promise.race([sb.removeChannel(o),wait(1500)]);try{o.teardown()}catch(e){}}
          const{data:{session}}=await sb.auth.getSession();if(dead||g!==gen)return;if(!session)return status(false,'denied');await RT.setAuth();if(dead||g!==gen)return;
          const c=ch=sb.channel(topic,{config:{private:true,broadcast:{self:false,ack:false},presence:{key,enabled:true}}});
          c.on('presence',{event:'sync'},()=>{if(c===ch){B._used(1);on.pres(c.presenceState())}}).on('broadcast',{event:'m'},p=>{if(c===ch)on.cast(p.payload)})
           .subscribe((s,e)=>{if(c!==ch||dead)return;if(s==='SUBSCRIBED')status(true);else if(/unauthorized|permission|do not have/i.test(e&&e.message||'')){gen++;const o=ch;ch=null;sb.removeChannel(o);status(false,'denied')}else status(false,s)})}
        catch(e){status(false,'error')}}
      build();
      return{track(m){meta=m;if(ch&&up)ch.track(m).catch(()=>{})},untrack(){meta=null;if(ch&&up)ch.untrack().catch(()=>{})},cast(m){if(ch&&up)ch.send({type:'broadcast',event:'m',payload:m}).catch(()=>{})},
        // a phone that slept can be left holding a dead connection that still looks open, so start a fresh one
        wake(){if(!dead)sb.auth.getSession().then(()=>sb.realtime.setAuth()).catch(()=>{}).then(()=>redial(sb.realtime)).then(()=>{if(!up&&!dead){clearTimeout(dog);dog=setTimeout(build,6000)}})},
        drop(ms){RT.disconnect();setTimeout(()=>RT.connect(),ms||3000)},
        close(){dead=true;gen++;clearTimeout(dog);const o=ch;ch=null;if(o)setTimeout(()=>sb.removeChannel(o),0)}}},
    /* one connection however many parts of the page are listening */
    subscribe(cb){subs.add(cb);const all=(k,r)=>{B._used(1);[...subs].forEach(f=>{try{f(k,r)}catch(e){console.error(e)}})};
      if(!subCh)subCh=sb.channel('hub-live-'+(++subN)).on('postgres_changes',{event:'INSERT',schema:'public',table:'activity'},p=>all(evt(p.new),p.new))
        .on('postgres_changes',{event:'*',schema:'public',table:'friendships'},p=>all('friends',p.new)).subscribe();
      return()=>{if(subs.delete(cb)&&!subs.size&&subCh){sb.removeChannel(subCh);subCh=null}}},
  }}

/* ---------------- Local test backend (this device only) ---------------- */
function mock(){
  const K='hub-test-db',S='hub-test-session';
  /* ?as=2 makes this tab a second pretend player, ?as=3 a third… so live play can be tried in one browser */
  const AS=(()=>{const m=/[?&]as=(\d)/.exec(location.search);try{if(m)sessionStorage.setItem('hub-test-as',m[1]);return +sessionStorage.getItem('hub-test-as')||0}catch(e){return 0}})();
  const db=()=>{let d;try{d=JSON.parse(localStorage.getItem(K))}catch(e){}if(!d)d={users:[],profiles:[],invites:[{code:'TEST-0000',created_by:null}],friendships:[],saves:[],scores:[],activity:[],seq:1};return d};
  const put=d=>localStorage.setItem(K,JSON.stringify(d));
  let me=null;const listeners=[];const emit=(t,r)=>listeners.forEach(f=>{try{f(t,r)}catch(e){}});
  const prof=(d,id)=>{const p=d.profiles.find(p=>p.id===id);return p?{display:p.display,username:p.username,avatar:p.avatar}:null};
  const delay=v=>new Promise(r=>setTimeout(()=>r(v),40));
  return{
    mode:'test',
    async init(){const d=db();let id=localStorage.getItem(S);if(id&&AS>1){id='as'+AS;if(!d.profiles.some(p=>p.id===id)){d.profiles.push({id,username:'player'+AS,display:'Player '+AS,avatar:'wolf',created_at:new Date().toISOString(),last_seen:new Date().toISOString(),status:''});put(d)}}me=d.profiles.find(p=>p.id===id)||null;return me},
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
    async feed(limit=60){const d=db();return delay(d.activity.filter(a=>!QUIET.includes(a.kind)).reverse().slice(0,limit).map(a=>Object.assign({},a,{profiles:prof(d,a.user_id)})))},
    async houseLog(after){return delay(db().activity.filter(a=>HOUSE.includes(a.kind)&&a.id>(after||0)&&Date.now()-new Date(a.created_at)<MONTH).reverse().slice(0,200))},
    async housePost(kind,text,meta){const d=db(),r={id:d.seq++,user_id:me.id,game:'hub',kind,text:text.slice(0,200),meta,created_at:new Date().toISOString()};d.activity.push(r);put(d);emit(evt(r),r);return r},
    async houseSweep(){const d=db();d.activity=d.activity.filter(a=>!(HOUSE.includes(a.kind)&&a.user_id===me.id&&Date.now()-new Date(a.created_at)>=MONTH));put(d)},
    async wall(limit=Infinity){return delay(db().activity.filter(a=>SOCIAL.includes(a.kind)).reverse().slice(0,limit))},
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
    async callLink(){const r=db().activity.filter(a=>a.kind==='call').pop();return delay(callUrl(r&&r.meta&&r.meta.url))},
    async setCallLink(u){const url=u?callUrl(u):'';if(u&&!url)err("That isn't a FaceTime link. It should start with https://facetime.apple.com/join");const d=db();d.activity=d.activity.filter(a=>a.kind!=='call');d.activity.push({id:d.seq++,user_id:me.id,game:'hub',kind:'call',text:url?'set up the family call.':'turned off the family call.',meta:{url},created_at:new Date().toISOString()});put(d)},
    async posterQuota(){const d=db(),D=d.designs||[],own=(d.profiles[0]||{}).id===me.id;return delay({owner:own,everyone:!!d.postersOpen,on:own||!!d.postersOpen,per_week:5,left:Math.max(0,5-D.filter(x=>x.user_id===me.id&&x.status==='done').length),pot_empty:false,spent:own?D.length*.14:null,average:own&&D.length?.14:null,month_cap:10})},
    async openPosters(on){const d=db();d.postersOpen=on;put(d)},
    async designs(){return delay((db().designs||[]).filter(x=>x.user_id===me.id).reverse())},
    async gallery(){return delay((db().designs||[]).filter(x=>x.status==='done'&&!x.hidden).reverse())},
    async hideDesign(id){const d=db();d.designs.find(x=>x.id===id).hidden=true;put(d)},
    async design(id){return delay((db().designs||[]).find(x=>x.id===id)||null)},
    // Test mode never calls Claude: it hands back a stand-in picture (or a polite no, if you ask for "fail").
    /* test mode: a pretend AI board a few seconds later ("fail" in a topic pretends it could not be written) */
    async quizQuota(){const d=db(),n=(d.quiz||[]).filter(x=>x.user_id===me.id&&x.status!=='failed').length;return delay({owner:(d.profiles[0]||{}).id===me.id,everyone:true,on:true,per_day:5,left:Math.max(0,5-n),pot_empty:false,spent:null,average:null,month_cap:10})},
    async quizStart(p){const d=db(),id=d.seq++,T=(p.topics||[]).filter(Boolean).slice(0,6),R=p.rounds===2?2:1;(d.quiz=d.quiz||[]).push({id,user_id:me.id,status:'writing',level:p.level,rounds:R});put(d);
      setTimeout(()=>{const e=db(),x=e.quiz.find(x=>x.id===id);if(T.some(t=>/fail/i.test(t)))Object.assign(x,{status:'failed',note:'Test mode: pretending that board could not be written.'});
        else{const names=Array.from({length:6*R},(_,i)=>T[i%6]&&i<6?T[i]:'Test topic '+(i+1));x.status='done';x.board={v:1,checked:true,cats:names.map((n,i)=>({n:String(n).slice(0,26),c:[1,2,3,4,5].map(k=>k===5&&i===1?null:{q:'This is test clue '+k+' about '+n,a:'answer '+(i+1)+'-'+k,alt:[],w:['wrong one','wrong two','wrong three']})})),final:{n:'Test final',q:'This is the test final clue',a:'final answer',alt:[],w:['wrong one','wrong two','wrong three']}}}put(e)},3000);return delay(id)},
    async quizBoard(id){return delay((db().quiz||[]).find(x=>x.id===id)||null)},
    async askGuide(d){await delay();return 'Test mode has no AI. On the real site, the guide would answer: "'+String(d.q).slice(0,80)+'"'},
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
    async feedback(){const d=db(),own=(d.profiles[0]||{}).id===me.id;return delay((d.feedback||[]).filter(f=>own||f.user_id===me.id).reverse())},
    async sendFeedback(f){const d=db(),body=String(f.text||'').trim();if(body.length<3)err('Say a little more about it.');const t=new Date().toISOString();(d.feedback=d.feedback||[]).push({id:d.seq++,user_id:me.id,game:String(f.game||'hub'),kind:f.kind==='bug'?'bug':'idea',body:body.slice(0,1000),device:DEVICE(),status:'new',reply:'',created_at:t,updated_at:t});put(d)},
    async answerFeedback(id,f){const d=db();Object.assign(d.feedback.find(x=>x.id===id),{status:f.status,reply:f.reply,updated_at:new Date().toISOString()});put(d)},
    async removeFeedback(id){const d=db();d.feedback=d.feedback.filter(x=>x.id!==id);put(d)},
    async dailyGames(){const d=db();if(!d.dgames){d.dgames=[['Wordle','https://www.nytimes.com/games/wordle/index.html','number',0,1,true],['Connections','https://www.nytimes.com/games/connections','groups',0,0,true],['Krillion','https://krillion.io','number',1,0,false]].map((g,i)=>({id:d.seq++,name:g[0],url:g[1],match:g[0].toLowerCase(),rule:g[2],line:g[3],nth:g[4],low:g[5],pos:i+1,hidden:false}));put(d)}return delay(d.dgames.slice().sort((a,b)=>a.pos-b.pos))},
    async saveDailyGame(id,g){const d=db();if(id)Object.assign(d.dgames.find(x=>x.id===id),g);else d.dgames.push(Object.assign({id:d.seq++,hidden:false},g));put(d)},
    async removeDailyGame(id){const d=db();d.dgames=d.dgames.filter(x=>x.id!==id);d.daily=(d.daily||[]).filter(x=>x.game_id!==id);put(d)},
    async dailyResults(since,game){return delay((db().daily||[]).filter(r=>r.day>=since&&(!game||r.game_id===game)))},
    async postDaily(r){const d=db();d.daily=d.daily||[];if(d.daily.some(x=>x.user_id===me.id&&x.game_id===r.game_id&&x.puzzle===r.puzzle))err('You already posted that one.');d.daily.push(Object.assign({id:d.seq++,user_id:me.id,created_at:new Date().toISOString()},r));put(d)},
    async removeDaily(id){const d=db();d.daily=d.daily.filter(x=>x.id!==id);put(d)},
    async _ready(){return Date.now()},
    async _count(n){const d=db();d.live=(d.live||0)+n;put(d)},
    async liveReport(){return delay({today:db().live||0,month:db().live||0})},
    /* same shape as the real pipe, but it only reaches other tabs of this browser */
    _wire(topic,key,on){if(typeof BroadcastChannel!=='function')return{track(){},untrack(){},cast(){},wake(){},drop(){},close(){}};
      const bc=new BroadcastChannel('hub-live:'+topic),r=Math.random().toString(36).slice(2),L=new Map();let up=false,dead=false,meta=null;
      const tell=(p,m)=>bc.postMessage({p,r,k:key,m}),pres=()=>{if(!up)return;const s={};if(meta)s[key]=[meta];for(const x of L.values())(s[x.k]=s[x.k]||[]).push(x.m);on.pres(s)};
      const open=()=>{if(dead)return;up=true;L.clear();tell('who');on.status(true);pres()};
      bc.onmessage=e=>{const x=e.data;if(!up||dead)return;if(x.cast)return on.cast(x.cast);
        if(x.p==='who'){if(meta)tell('in',meta)}else if(x.p==='in'){const o=L.get(x.r);L.set(x.r,{k:x.k,m:x.m,at:Date.now()});if(!o||JSON.stringify(o.m)!==JSON.stringify(x.m))pres()}else if(x.p==='out'&&L.delete(x.r))pres()};
      const beat=setInterval(()=>{if(!up)return;if(meta)tell('in',meta);let g=false;for(const[k,x]of L)if(Date.now()-x.at>65000)L.delete(k),g=true;if(g)pres()},2000);setTimeout(open,30);
      const off=()=>{if(up&&meta)tell('out')};addEventListener('pagehide',off);
      return{track(m){meta=m;if(up){tell('in',m);pres()}},untrack(){off();meta=null;pres()},cast(m){if(up)bc.postMessage({cast:m})},wake(){},drop(ms){off();up=false;on.status(false,'dropped');setTimeout(open,ms||3000)},
        close(){off();dead=true;up=false;clearInterval(beat);removeEventListener('pagehide',off);setTimeout(()=>bc.close(),50)}}},
    subscribe(cb){listeners.push(cb);const f=e=>{if(e.key===K)cb('sync',{})};addEventListener('storage',f);return()=>{listeners.splice(listeners.indexOf(cb),1);removeEventListener('storage',f)}},
  }}

const B=LIVE?live():WANT?{mode:'down',async init(){return null},me:()=>null,subscribe(){return()=>{}}}:mock();
B.isOnline=p=>p&&Date.now()-new Date(p.last_seen).getTime()<ONLINE_MS;
B.configured=LIVE;
B.name=CFG.name||'Hearthside';
window.Hub=B;

/* ---------------- "Send feedback" for a game's menu: await Hub.openFeedback('<id>') ----------------
   One form for every game, drawn in its own shadow box so no game's styles or keys touch it. Resolves true if something was sent. */
let fbBox=null;
B.openFeedback=game=>fbBox||(fbBox=(async()=>{
  // a menu can be up before the game has finished signing in
  if(!B.me())await Promise.race([Promise.resolve(B.init()).catch(()=>{}),new Promise(r=>setTimeout(r,4000))]);
  return new Promise(done=>{const host=document.createElement('div'),back=document.activeElement,mine=B.me&&B.me(),can=mine&&!mine.pending&&B.sendFeedback;host.style.cssText='position:fixed;inset:0;z-index:2147483000';
  const r=host.attachShadow({mode:'open'});r.innerHTML=`<style>
   *{box-sizing:border-box}.bg{position:absolute;inset:0;display:grid;place-items:center;overflow:auto;padding:calc(12px + env(safe-area-inset-top)) 14px calc(12px + env(safe-area-inset-bottom));background:rgba(20,8,2,.72);font:16px/1.4 Fredoka,system-ui,sans-serif;color:#2a1a10;user-select:text;-webkit-user-select:text;touch-action:auto}
   form{width:min(420px,100%);background:#fbf3df;border-radius:8px;padding:18px 20px;box-shadow:0 14px 40px rgba(0,0,0,.5);margin:auto}h2{margin:0 0 10px;font:400 25px/1.1 Shrikhand,Georgia,serif;color:#b5312a}
   .k{display:flex;flex-wrap:wrap;gap:8px;margin:0 0 12px;border:0;padding:0}.k label{position:relative}.k input{position:absolute;inset:0;width:100%;height:100%;margin:0;opacity:0;cursor:pointer}.k span{display:block;padding:10px 14px;border-radius:10px;box-shadow:inset 0 0 0 2px #dcc7a0}.k input:checked+span{background:linear-gradient(#ffd766,#f29a3a);box-shadow:0 3px 0 #9c4b14;font-weight:600}.k input:focus-visible+span,button:focus-visible,textarea:focus-visible{outline:3px solid #2b5fa8;outline-offset:2px}
   textarea{width:100%;font:16px/1.4 inherit;font-family:inherit;color:inherit;background:#fffdf6;border:2px solid #dcc7a0;border-radius:10px;padding:10px 12px;resize:vertical}small{display:block;font-size:14px;color:#6d5442;margin:8px 0}.e{color:#b5312a;min-height:22px}.b{display:flex;gap:10px}
   button{font:600 16px/1.2 inherit;font-family:inherit;color:inherit;min-height:44px;padding:10px 18px;border:0;border-radius:10px;cursor:pointer;background:linear-gradient(#ffd766,#f29a3a);box-shadow:0 3px 0 #9c4b14}button.x{background:none;box-shadow:inset 0 0 0 2px #dcc7a0}button:disabled{opacity:.5}</style>
   <div class="bg"><form role="dialog" aria-modal="true" aria-labelledby="t"><h2 id="t">Send feedback</h2>${can?`<fieldset class="k" aria-label="Kind"><label><input type="radio" name="k" value="idea"><span>An idea</span></label><label><input type="radio" name="k" value="bug"><span>Something's broken</span></label></fieldset>
   <textarea rows="5" maxlength="1000" aria-label="Your feedback" placeholder="What happened, or what would make it better?"></textarea><small>Whoever runs this hub sees it, with your name and kind of device. It may be shared with Claude, the AI that helps build the games.</small><div class="e" role="alert"></div><div class="b"><button>Send it</button><button type="button" class="x">Cancel</button></div>`:`<p>Open this game from Hearthside while you're signed in and online to send feedback.</p><div class="b"><button type="button" class="x">Close</button></div>`}</form></div>`;
  const f=r.querySelector('form'),e=r.querySelector('.e'),t=r.querySelector('textarea'),close=sent=>{fbBox=null;host.remove();removeEventListener('keydown',esc,true);try{back&&back.focus&&back.focus()}catch(x){}done(!!sent)};
  const esc=v=>{if(v.key==='Escape'){v.preventDefault();v.stopImmediatePropagation();close()}else if(v.key==='Tab'){const L=[...r.querySelectorAll('input,textarea,button')],a=r.activeElement;if(v.shiftKey?a===L[0]:a===L[L.length-1]){v.preventDefault();L[v.shiftKey?L.length-1:0].focus()}}};
  addEventListener('keydown',esc,true);for(const k of['keydown','keyup','keypress','pointerdown','pointerup','pointermove','mousedown','mouseup','mousemove','click','dblclick','wheel','touchstart','touchmove','touchend','contextmenu','paste'])host.addEventListener(k,v=>v.stopPropagation(),{passive:true});
  r.querySelector('.x').onclick=()=>close();
  f.onsubmit=async v=>{v.preventDefault();if(!can)return close();const k=r.querySelector('input:checked'),b=f.querySelector('button');if(!k)return e.textContent='Is it an idea, or something broken?';if(t.value.trim().length<3)return e.textContent='Say a little more about it.';b.disabled=true;e.textContent='';
    try{await B.sendFeedback({game,kind:k.value,text:t.value});f.innerHTML='<h2>Sent. Thank you!</h2>';setTimeout(()=>close(true),1100)}catch(x){e.textContent=x&&x.user?x.message:"That didn't send. Check your connection and try again.";b.disabled=false}};
  document.body.appendChild(host);(r.querySelector('input')||r.querySelector('button')).focus()})})());

/* ---------------- Text chat in live games ----------------
   Every room from Hub.room / openMatch / joinMatch gets this by itself: a small button on the right edge (drag it anywhere up or
   down either side) that only shows while someone else is there. Lines are kept in memory only and are gone when you leave.
   Drawn in its own shadow box like the feedback form, so no game's styles or keys touch it. The game keeps running behind it. */
function chatBox(R,opt,tell){
  /* opt.over: the game draws messages itself (speech bubbles), so there's only a one-line box to type in. opt.quick: ready-made lines to tap. opt.button false: the game has its own button. */
  /* opt.at: () => ({x, y}) on screen, just above the player's own head: the box is then a bubble right there. It stays in the upper part of the
     screen, so a phone's keyboard never has to push the game up to reveal it. Tapping or walking anywhere else puts it away (what you typed is kept).
     A line nobody could see is shown the usual way. */
  const over=!!(opt&&opt.over),MAX=Math.max(20,Math.min(200,opt&&opt.max||200)),quick=opt&&Array.isArray(opt.quick)?opt.quick.slice(0,24).map(String):[],noTab=!!(opt&&opt.button===false),head=over&&typeof opt.at==='function'?opt.at:null,touch=matchMedia('(pointer:coarse)').matches;let raf=0,shutAt=0,W=0,H=0;   // the screen's size before the keyboard came up: iPhones report a shorter one after
  
  const LOG=[],flood=new Map(),host=document.createElement('div');let isOpen=false,unread=0,dead=false,hideT=0,drag=null,link='';
  host.style.cssText='position:fixed;inset:0;z-index:2147482000;pointer-events:none;display:none';
  const r=host.attachShadow({mode:'open'});r.innerHTML=`<style>
   *{box-sizing:border-box}:host{font:16px/1.35 Fredoka,system-ui,sans-serif;color:#2a1a10}[hidden]{display:none!important}
   button,a{font:600 16px/1.2 Fredoka,system-ui,sans-serif;color:inherit;min-height:44px;border:0;cursor:pointer;text-decoration:none;-webkit-tap-highlight-color:transparent}button:focus-visible,a:focus-visible,input:focus-visible{outline:3px solid #2b5fa8;outline-offset:2px}
   .tab{position:absolute;pointer-events:auto;width:46px;height:46px;padding:0;display:grid;place-items:center;border-radius:14px;background:rgba(251,243,223,.92);box-shadow:0 2px 8px rgba(0,0,0,.4);touch-action:none;user-select:none;-webkit-user-select:none}
   .tab svg{width:26px;height:26px;pointer-events:none}.n{position:absolute;top:-7px;left:-7px;min-width:23px;height:23px;padding:0 5px;border-radius:12px;background:#c92f2a;color:#fff;font:600 14px/23px Fredoka,system-ui,sans-serif}
   .pop{position:absolute;display:grid;gap:6px;width:min(270px,66vw)}.pop.r{justify-items:end}.pop div{max-width:100%;padding:7px 12px;border-radius:12px;background:rgba(251,243,223,.95);box-shadow:0 2px 8px rgba(0,0,0,.35);overflow-wrap:anywhere;display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden}
   .p{position:absolute;pointer-events:auto;display:flex;flex-direction:column;background:#fbf3df;border-radius:14px;box-shadow:0 8px 30px rgba(0,0,0,.5);overflow:hidden}
   header{display:flex;align-items:center;gap:8px;padding:6px 6px 6px 14px;border-bottom:2px solid #ead9b6}header b{flex:1;font:400 21px/1 Shrikhand,Georgia,serif;color:#b5312a}header a{display:flex;align-items:center;padding:0 14px;border-radius:10px;box-shadow:inset 0 0 0 2px #dcc7a0}.x{width:44px;padding:0;background:none;font-size:20px}
   ol{list-style:none;margin:0;padding:8px 14px;flex:1;min-height:0;overflow-y:auto;overscroll-behavior:contain;user-select:text;-webkit-user-select:text}li{padding:3px 0;overflow-wrap:anywhere}li b{color:#2b5fa8}li.me b{color:#a3501a}li.s{color:#6d5442}
   .e{padding:0 14px;color:#b5312a;font-size:15px}.e:empty{display:none}form{display:flex;gap:8px;padding:8px}input{flex:1;min-width:0;height:46px;font:16px/1.3 Fredoka,system-ui,sans-serif;color:inherit;background:#fffdf6;border:2px solid #dcc7a0;border-radius:10px;padding:0 12px}form .c{display:none}.q{display:flex;gap:8px;overflow-x:auto;padding:8px 8px 2px;scrollbar-width:none}.q::-webkit-scrollbar{display:none}.q button{flex:none;padding:0 14px;border-radius:22px;background:#fffdf6;box-shadow:inset 0 0 0 2px #dcc7a0}.slim header{display:none}.slim ol{max-height:130px}.slim ol:not(.miss){display:none}.slim form .c{display:grid;place-items:center;width:46px;flex:none;border-radius:10px;box-shadow:inset 0 0 0 2px #dcc7a0}.slim form .x{display:block;box-shadow:none;margin-left:-4px}form>.x{display:none}form button:not(.x){padding:0 18px;border-radius:10px;background:linear-gradient(#ffd766,#f29a3a);box-shadow:0 3px 0 #9c4b14}
   .p.head{position:static;display:block;background:none;box-shadow:none;overflow:visible;pointer-events:none}.head form{position:absolute;left:0;top:0;width:224px;gap:0;padding:3px;background:#fffaf0;border:3px solid #4a3526;border-radius:20px;pointer-events:auto;will-change:transform}.head form:after{content:"";position:absolute;left:50%;bottom:-10px;width:14px;height:14px;margin-left:-7px;background:#fffaf0;border:solid #4a3526;border-width:0 3px 3px 0;transform:rotate(45deg)}
   .head input{height:40px;border:0;background:none;padding:0 4px 0 10px;outline:none!important}.head form .x,.head form .c{display:none}.head form button:not(.x){position:relative;z-index:1;width:44px;min-height:40px;padding:0;border-radius:14px;box-shadow:none;font-size:20px}
   .head .q{position:absolute;left:0;right:0;bottom:calc(168px + env(safe-area-inset-bottom));padding:4px max(10px,env(safe-area-inset-right)) 4px max(10px,env(safe-area-inset-left));pointer-events:auto}.head .q button,.head .q a{flex:none;display:grid;place-items:center;min-width:46px;padding:0 12px;border-radius:22px;background:rgba(255,250,240,.94);box-shadow:0 2px 6px rgba(0,0,0,.35)}.head.typing .q,.head.typing ol{display:none}
   .head ol.miss{position:absolute;left:10px;right:10px;bottom:calc(226px + env(safe-area-inset-bottom));max-height:96px;width:fit-content;max-width:min(320px,80vw);padding:6px 12px;border-radius:12px;background:rgba(251,243,223,.94);pointer-events:auto}.head .e{position:absolute;left:50%;top:calc(70px + env(safe-area-inset-top));transform:translateX(-50%);width:max-content;max-width:88vw;padding:6px 12px;border-radius:12px;background:#fbf3df}
   @media(max-height:430px){.head .q{bottom:calc(8px + env(safe-area-inset-bottom));right:190px}.head ol.miss{bottom:calc(66px + env(safe-area-inset-bottom))}}</style>
   <div class="pop" aria-live="polite"></div><button class="tab" aria-label="Chat"><svg viewBox="0 0 26 26" aria-hidden="true"><path d="M4 3h18a3 3 0 0 1 3 3v9a3 3 0 0 1-3 3H12l-6 6v-6H4a3 3 0 0 1-3-3V6a3 3 0 0 1 3-3z" fill="#b5312a"/><path d="M6 8.5h14M6 12.5h9" stroke="#fbf3df" stroke-width="2.2" stroke-linecap="round"/></svg><i class="n" hidden></i></button>
   <section class="p" role="dialog" aria-label="Chat" hidden><header><b>Chat</b><a target="_blank" rel="noopener noreferrer" hidden>Voice call</a><button class="x" aria-label="Close chat">✕</button></header><ol aria-live="polite"></ol>${quick.length?'<div class="q"></div>':''}<div class="e" role="alert"></div><form><a class="c" target="_blank" rel="noopener noreferrer" aria-label="Voice call" hidden><svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true"><path d="M6.5 3l3 5-2 2.200q1.800 4 6 6.300l2.200-2 5 3q-.7 4-4 4Q3 20 2.500 7q0-3.300 4-4z" fill="#25807f"/></svg></a><input maxlength="${MAX}" enterkeyhint="send" autocomplete="off" aria-label="Message" placeholder="Say something"><button>Send</button><button type="button" class="x" aria-label="Close chat">✕</button></form></section>`;
  const q=s=>r.querySelector(s),tab=q('.tab'),pop=q('.pop'),pan=q('.p'),ol=q('ol'),inp=q('input'),e=q('.e'),n=q('.n'),calls=[...r.querySelectorAll('a')];if(over)pan.classList.add('slim');
  if(head){pan.classList.add('head');q('form button').textContent='➤';q('form button').setAttribute('aria-label','Send');if(quick.length)q('.q').append(q('form .c'));inp.placeholder=touch?'Tap to type':'Say something';inp.onfocus=()=>pan.classList.toggle('typing',touch);inp.onblur=()=>pan.classList.remove('typing')}
  function follow(){if(!isOpen||!head)return;raf=requestAnimationFrame(follow);let p=null;try{p=head()}catch(x){}if(!pan.classList.contains('typing')||W!==innerWidth){W=innerWidth;H=innerHeight}const f=q('form'),w=f.offsetWidth/2,h=f.offsetHeight+12;
    const x=Math.max(w+8,Math.min(W-w-8,p&&Number.isFinite(p.x)?p.x:W/2)),y=Math.max(h+56,Math.min(H*(touch?.42:.8),p&&Number.isFinite(p.y)?p.y:H*.4));f.style.transform=`translate(${Math.round(x-w)}px,${Math.round(y-h)}px)`}
  const away=v=>{if(isOpen&&!v.composedPath().includes(host))close()};
  /* where the button sits: which side, and how far down (0 to 1). Remembered on this device. */
  let at={s:'r',y:.42};try{const v=JSON.parse(localStorage.getItem('hub-chat-at'));if(v&&(v.s==='l'||v.s==='r')&&v.y>=0&&v.y<=1)at=v}catch(x){}
  const edge='max(6px,env(safe-area-inset-SIDE))';
  function place(){const v=window.visualViewport,vh=v?v.height:innerHeight,vt=v?v.offsetTop:0,H=innerHeight,W=innerWidth,L=at.s==='l',side=edge.replace('SIDE',L?'left':'right'),y=Math.round(54+at.y*Math.max(0,H-54-46-60));
    tab.style.cssText=`top:${y}px;${L?'left':'right'}:${side}`;pop.className='pop '+at.s;pop.style.cssText=`top:${y}px;${L?'left':'right'}:calc(${side} + ${noTab?0:54}px)`;
    if(head)return;const wide=W>=700&&!over,h=Math.min(wide?380:300,vh-16),bottom=Math.max(0,H-vh-vt);
    pan.style.cssText=wide?`width:330px;height:${h}px;${L?'left':'right'}:${side};bottom:${bottom+8}px`:`${W>=700?`left:50%;width:460px;margin-left:-230px`:'left:8px;right:8px'};${over?'':`height:${h}px;`}bottom:calc(${bottom+8}px + ${bottom>60?'0px':'env(safe-area-inset-bottom)'})`}
  const line=(m,tag)=>{const d=document.createElement(tag),b=document.createElement('b');if(m.sys){d.className='s';d.textContent=m.name+' '+m.text}else{b.textContent=m.me?'You':m.name;d.append(b,' '+m.text);if(m.me)d.className='me'}return d};
  function add(m){LOG.push(m);const low=ol.scrollHeight-ol.scrollTop-ol.clientHeight<40;ol.append(line(m,'li'));while(LOG.length>100){LOG.shift();ol.firstChild.remove()}if(isOpen&&(low||m.me))ol.scrollTop=1e9;
    if(m.seen)return show();if(over&&isOpen&&!m.me)ol.classList.add('miss');
    if(!isOpen&&!m.me){unread++;pop.append(line(m,'div'));while(pop.children.length>2)pop.firstChild.remove();clearTimeout(hideT);hideT=setTimeout(()=>pop.replaceChildren(),7000)}show()}
  function show(){if(dead)return;const s=R.status,on=isOpen||(s==='open'||s==='down')&&(R.others().length>0||LOG.length>0);if(on&&!host.isConnected)document.body.append(host);host.style.display=on?'':'none';tab.hidden=isOpen||noTab;n.hidden=!unread;n.textContent=unread>9?'9+':unread;tab.setAttribute('aria-label',unread?`Chat, ${unread} new`:'Chat')}
  function open(){if(dead||isOpen||performance.now()-shutAt<400)return;isOpen=true;ol.classList.toggle('miss',unread>0);unread=0;pop.replaceChildren();pan.hidden=false;show();place();ol.scrollTop=1e9;if(head){follow();addEventListener('pointerdown',away,true)}if(head&&touch);else if(over||matchMedia('(hover:hover)').matches)inp.focus();else q('.x').focus({preventScroll:true});
    if(B.callLink)B.callLink().then(u=>{link=u||'';for(const a of calls){a.hidden=!link;if(link)a.href=link}}).catch(()=>{})}
  function close(){if(!isOpen)return;isOpen=false;cancelAnimationFrame(raf);removeEventListener('pointerdown',away,true);if(head)shutAt=performance.now();e.textContent='';if(r.activeElement)r.activeElement.blur();pan.hidden=true;show();place();setTimeout(()=>{if(scrollY)scrollTo(0,0)},80)}
  function say(t){t=clean(t,MAX);if(!t)return false;if(!R._chat({t}))return false;const m={me:true,id:R.id,name:'You',text:t};m.seen=tell(m);add(m);return true}
  function got(p,d){if(dead||!d||typeof d!=='object')return;const now=Date.now(),f=(flood.get(p.id)||[]).filter(x=>now-x<5000);if(f.length>=6)return;f.push(now);flood.set(p.id,f);
    if(d.c===1)return add({id:p.id,name:p.name,text:'opened the voice call.',sys:true});const t=clean(d.t,MAX);if(t){const m={me:false,id:p.id,name:p.name,text:t};m.seen=tell(m);add(m)}}
  function end(){if(dead)return;dead=true;isOpen=false;cancelAnimationFrame(raf);removeEventListener('pointerdown',away,true);clearTimeout(hideT);host.remove();removeEventListener('resize',place);if(window.visualViewport)for(const k of['resize','scroll'])visualViewport.removeEventListener(k,place)}
  for(const x of r.querySelectorAll('.x'))x.onclick=close;for(const a of calls)a.onclick=()=>{R._chat({c:1})};
  for(const t of quick){const b=document.createElement('button');b.type='button';b.textContent=t;b.onclick=()=>{if(say(t)){e.textContent='';if(over)close()}else e.textContent="That didn't send. Nobody else is connected right now."};q('.q').append(b)}
  q('form').onsubmit=v=>{v.preventDefault();if(!clean(inp.value,MAX))return;if(say(inp.value)){inp.value='';e.textContent='';if(over)close()}else e.textContent="That didn't send. Nobody else is connected right now."};
  tab.onpointerdown=v=>{drag={x:v.clientX,y:v.clientY,go:false};try{tab.setPointerCapture(v.pointerId)}catch(x){}};
  tab.onpointermove=v=>{if(!drag)return;if(!drag.go&&Math.hypot(v.clientX-drag.x,v.clientY-drag.y)<10)return;drag.go=true;at={s:v.clientX<innerWidth/2?'l':'r',y:Math.max(0,Math.min(1,(v.clientY-23-54)/Math.max(1,innerHeight-160)))};place()};
  tab.onpointerup=()=>{if(drag&&drag.go){try{localStorage.setItem('hub-chat-at',JSON.stringify(at))}catch(x){}setTimeout(()=>{drag=null},0)}else drag=null};tab.onpointercancel=()=>{drag=null};
  tab.onclick=()=>{if(!(drag&&drag.go))open()};
  /* keep typing and tapping away from the game. Letting go of a key still reaches it, so nobody is left walking. */
  for(const k of['keydown','keypress','pointerdown','pointermove','mousedown','mousemove','click','dblclick','wheel','touchstart','touchmove','contextmenu','paste'])host.addEventListener(k,v=>{if(k==='keydown'&&v.key==='Escape')close();v.stopPropagation()},{passive:true});
  addEventListener('resize',place);if(window.visualViewport)for(const k of['resize','scroll'])visualViewport.addEventListener(k,place);
  R.on('players',show);R.on('status',s=>{if(['closed','full','started','gone'].includes(s))end();else{if(s==='elsewhere'||s==='off')close();show()}});place();
  return{got,say,open,close}}

/* ---------------- Live play: Hub.room, matches and who's-here ----------------
   One system for every game (docs/ADDING_A_GAME.md, "Live play"). Each backend supplies _wire(topic, key, on): a pipe with
   a who's-connected list. Everything else lives here: arrivals, dropped connections, seats, hosts, sending as little as possible.
   Alone in a room, nothing is sent after joining. */
(function(){
  if(!B._wire){B.room=()=>null;B.openMatch=()=>null;B.joinMatch=()=>null;B.watchMatches=()=>()=>{};B.linkedMatch=()=>null;return}
  const BUDGET=CFG.liveBudget||60;           // messages a second for a whole room, all copies counted (Supabase Free allows 100 for the project)
  const rnd=n=>{const a='ABCDEFGHJKMNPQRSTUVWXYZ23456789',b=crypto.getRandomValues(new Uint8Array(n));return Array.from(b,x=>a[x%a.length]).join('')};
  const pnow=()=>performance.now(),obj=v=>v&&typeof v==='object'?v:null,num=(v,d)=>Number.isFinite(v)?v:d;
  const SS={get(k){try{return JSON.parse(sessionStorage.getItem(k))}catch(e){return null}},set(k,v){try{v==null?sessionStorage.removeItem(k):sessionStorage.setItem(k,JSON.stringify(v))}catch(e){}}};
  let skew=0,readyP=null;const time=()=>Date.now()+skew,rooms=new Set();
  // false until the owner has run the live-play part of schema.sql, or while signed out
  B.liveReady=()=>readyP||(readyP=(async()=>{const a=Date.now(),s=await B._ready().catch(()=>null);if(!s){setTimeout(()=>{readyP=null},30000);return false}skew=+s-(a+Date.now())/2;return true})());

  /* ---- usage estimate: every live message this device sent or received ---- */
  let used=0;const UK='hub-live-n';
  const stash=()=>{if(!used)return;try{localStorage.setItem(UK,(+localStorage.getItem(UK)||0)+used);used=0}catch(e){}};
  async function report(){stash();let n=0;try{n=+localStorage.getItem(UK)||0;if(n)localStorage.removeItem(UK)}catch(e){}if(n)try{await B._count(n)}catch(e){used+=n;stash()}}
  B._used=n=>{used+=n};setInterval(()=>{if(used>200||used&&!rooms.size)stash()},20000);setInterval(()=>{if(B.me())report()},300000);
  addEventListener('pagehide',stash);

  /* ---- a room ---- */
  function make(topic,o){
    const uid=B.me().id,c=rnd(8),id=o.perDevice?uid+'#'+c:uid,peers=new Map(),byes=new Set(),H={},t0=o.t||0;
    const my={t:t0,r:t0,j:0,name:String(B.me().display||'').slice(0,24),info:obj(o.info)||{}};
    let wire=null,status='connecting',opened=false,synced=false,batch=false,crew=null,closed=false,hid=document.hidden,hidAt=0,shared=o.shared===undefined?null:o.shared,ver=o.shared?1:0,share=false,hostId=null,timer=0,
      hi=false,ask=false,bye=false,want,sentS='',lastS=-1e9,lastSend=-1e9,q=[],tok=12,tokAt=pnow(),aloneT=0,trackT=0,tracks=[],away=null;
    const hold=o.hold||15000,talk=o.chat!==false,maxRate=Math.min(15,o.rate||6);
    const emit=(k,...a)=>(H[k]||[]).slice().forEach(f=>{try{f(...a)}catch(e){console.error(e)}});
    const set=(s,why)=>{if(status!==s){status=s;emit('status',s,why)}};
    const audience=()=>{let n=0;for(const p of peers.values())if(!p.away)n++;return n};
    const rate=()=>{const n=audience()+1;return Math.max(.5,Math.min(maxRate,BUDGET/(n*n)))};
    const view=p=>({id:p.id,name:p.name,info:p.info,away:p.away,me:false,host:p.id===hostId,state:p.state});
    const mine=()=>({id,name:my.name,info:my.info,away:false,me:true,host:id===hostId,state:want});
    const order=()=>[...peers.values(),{id,t:my.t}].sort((a,b)=>a.t-b.t||(a.id<b.id?-1:1));
    function pickHost(){if(!synced||closed||batch)return;const L=[...peers.values()].map(p=>({id:p.id,r:p.r,away:p.away}));L.push({id,r:my.r,away:hid});
      const live=L.filter(x=>!x.away),h=(live.length?live:L).sort((a,b)=>a.r-b.r||(a.id<b.id?-1:1))[0].id;if(h!==hostId){hostId=h;if(h===id&&shared!=null)share=true;emit('host',h,h===id);kick()}}
    const meta=()=>({c,j:my.j,t:my.t,r:my.r,n:my.name,i:my.info});
    // the server allows 5 presence updates per 30 s for each device
    function track(){if(!wire||trackT)return;const n=pnow();tracks=tracks.filter(x=>n-x<30000);const w=tracks.length<3?0:Math.max(0,30500-(n-tracks[tracks.length-3]));
      trackT=setTimeout(()=>{trackT=0;if(closed||!wire||status!=='open')return;tracks.push(pnow());B._used(1);wire.track(meta())},w)}
    function changed(){emit('players',R.players());pickHost();kick()}
    function meet(pid,m,viaHello){
      if(byes.has(m.c))return null;let p=peers.get(pid);
      if(p&&p.c!==m.c&&num(m.j,0)<p.j)return null;
      const fresh=!p||p.c!==m.c;
      if(!p){p={id:pid,name:'Player',info:{},t:num(m.t,time()),r:num(m.r,time()),j:0,away:false,hid:false,miss:0,state:null,trail:[]};peers.set(pid,p);p.isNew=true}
      if(!fresh&&!viaHello&&p.heard)return p;                // a hello is newer than the who's-connected list
      p.c=m.c;p.j=num(m.j,0);p.t=num(m.t,p.t);p.r=num(m.r,p.r);if(typeof m.n==='string'&&m.n)p.name=m.n.slice(0,24);if(obj(m.i))p.info=m.i;if(viaHello)p.heard=true;
      if(fresh){hi=true;kick(40+Math.random()*200)}
      if(p.isNew){p.isNew=false;emit('join',view(p));changed()}else if(viaHello){emit('update',view(p));changed()}
      return p}
    function drop(p){clearTimeout(p.goneT);peers.delete(p.id);emit('leave',view(p));changed()}
    const setAway=(p,a)=>{if(p.away!==a){p.away=a;emit(a?'away':'back',view(p));changed()}};
    function onPres(st){if(closed)return;const seen=new Set();batch=true;
      for(const k in st){const L=st[k].filter(m=>m&&m.c);if(!L.length)continue;const m=L.reduce((a,b)=>num(b.j,0)>num(a.j,0)?b:a);
        if(k===id){if(m.c!==c&&num(m.j,0)>my.j){batch=false;return elsewhere()}const t=Math.min(...L.map(x=>num(x.t,my.t)));if(t<my.t){my.t=t;track();hi=true}continue}   // same person, new device: keep their seat
        if(byes.has(m.c))continue;seen.add(k);const p=meet(k,m,false);if(p&&p.miss){p.miss=0;clearTimeout(p.goneT);setAway(p,p.hid)}}
      for(const p of [...peers.values()])if(!seen.has(p.id)&&!p.miss){p.miss=pnow();
        p.goneT=setTimeout(()=>{setAway(p,true);p.goneT=setTimeout(()=>drop(p),hold)},2500)}
      batch=false;if(st[id]||peers.size)synced=true;seatCheck();if(!closed)pickHost()}
    function onCast(m){if(closed||!obj(m)||typeof m.f!=='string'||typeof m.c!=='string')return;B._used(1);
      if(m.f===id){if(m.c!==c&&obj(m.h)&&num(m.h.j,0)>my.j)elsewhere();return}
      if(m.b){byes.add(m.c);const p=peers.get(m.f);if(p&&p.c===m.c)drop(p);return}
      let p=peers.get(m.f);if(obj(m.h)){p=meet(m.f,Object.assign({},m.h,{c:m.c}),true)||p}
      if(!p||p.c!==m.c)return;
      if(m.a===0||m.a===1){p.hid=!!m.a;setAway(p,p.hid||!!p.miss)}
      if(m.q){hi=true;kick(40+Math.random()*200)}
      if(num(m.z,0)&&m.f===hostId||num(m.z,0)&&!o.seats){o.seats=m.z;o.title=String(m.w||'').slice(0,40)}
      if(obj(m.l)&&!o.seated&&m.l.indexOf(id)<0&&(m.l.length>=o.seats||m.k)){return R.leave(false,m.k?'started':'full')}
      if(m.f===hostId&&obj(m.l)){R.locked=!!m.k;crew=m.k?m.l:null}
      seatCheck();if(closed)return;
      if(m.v!==undefined&&num(m.v,0)>=ver&&(m.v>ver||m.f===hostId||shared==null)){ver=m.v;shared=m.g;emit('shared',shared)}
      if(obj(m.s))got(p,m.s);
      if(Array.isArray(m.e))for(const e of m.e)if(Array.isArray(e)&&typeof e[0]==='string')e[0]==='~chat'?box&&box.got(view(p),e[1]):emit('msg',e[0],e[1],view(p))}
    function got(p,s){const n=pnow(),gap=1000/rate(),L=p.trail,last=L[L.length-1];
      if(last&&n-last.at>gap*1.6)L.push({at:n-gap,s:last.s});L.push({at:n,s});while(L.length>5)L.shift();p.state=s;emit('state',view(p))}
    function seatCheck(){if(!o.seats||o.seated||!opened)return;const L=order();if(L.length>o.seats&&L.findIndex(x=>x.id===id)>=o.seats)R.leave(false,'full')}
    /* one message carries everything that's waiting: hello, position and events */
    function pump(){timer=0;if(closed||status!=='open')return;const n=pnow(),a=audience();
      if(!a&&!bye){q=[];if(!peers.size)hi=false;sentS='';return}
      const per=rate();tok=Math.min(12,tok+(n-tokAt)/1000*Math.max(3,per));tokAt=n;
      const ss=want===undefined?'':JSON.stringify(want),sGap=1000/per,sDue=ss!==sentS&&n-lastS>=sGap-2,eDue=q.length>0&&n-lastSend>=60&&tok>=1,must=hi||ask||away!==null||share;
      if(must||sDue||eDue){const m={f:id,c};
        if(must){if(hi||ask)m.h={n:my.name,i:my.info,t:my.t,r:my.r,j:my.j};if(ask)m.q=1;m.a=hid?1:0;away=null;
          if(hostId===id){if(shared!=null){m.g=shared;m.v=ver}if(o.seats){m.l=R.locked&&crew||order().map(x=>x.id);m.z=o.seats;m.w=o.title||'';if(R.locked)m.k=1}}hi=ask=share=false;if(want!==undefined&&m.h)m.s=want}
        if(ss&&(ss!==sentS||m.s))m.s=want;if(m.s){sentS=ss;lastS=n}
        if(q.length){m.e=q;q=[];tok--}
        lastSend=n;B._used(1);wire.cast(m)}
      const w=[];if(want!==undefined&&JSON.stringify(want)!==sentS)w.push(lastS+1000/per-n);if(q.length)w.push(Math.max(60-(n-lastSend),tok<1?(1-tok)/Math.max(3,per)*1000:0));if(w.length)kick(Math.max(8,Math.min(...w)))}
    let due=0;function kick(ms){const at=pnow()+(ms||0);if(timer&&due<=at)return;clearTimeout(timer);due=at;timer=setTimeout(pump,ms||0)}
    function elsewhere(){if(status==='elsewhere')return;if(wire)wire.close();wire=null;clearTimers();peers.clear();opened=synced=false;hostId=null;set('elsewhere');lobbySync()}
    function clearTimers(){clearTimeout(timer);clearTimeout(trackT);clearTimeout(aloneT);timer=trackT=0;for(const p of peers.values())clearTimeout(p.goneT)}
    async function connect(){set('connecting');const ok=await B.liveReady();if(closed)return;if(!ok){set('off');aloneT=setTimeout(connect,35000);return}
      const n=time();my.j=n;if(!my.t)my.t=n;my.r=my.r&&!opened&&o.t&&o.keepHost?my.r:n;
      if(wire)wire.close();wire=B._wire('hs:'+topic,id,{status(up,why){if(closed)return;if(up){const again=opened;opened=true;if(again){my.r=time();ask=true}set('open');track();pickHost();emit('open',again);kick();lobbySync();
            if(o.mustExist&&!again)aloneT=setTimeout(()=>{if(!closed&&!peers.size)R.leave(false,'gone')},6000)}
          else set(why==='denied'?'off':'down',why)},pres:onPres,cast:onCast})}
    function onHide(){if(document.hidden===hid||closed)return;hid=document.hidden;
      if(hid){hidAt=pnow();if(opened&&peers.size){away=1;pump()}pickHost()}
      else{if(status==='elsewhere')return connect();const slept=pnow()-hidAt;if(slept>3000){my.r=time();track()}away=0;ask=true;if(slept>10000&&wire)wire.wake();pickHost();kick()}}
    function onNet(){if(!closed&&wire)wire.wake()}
    function onGone(){R.leave(true)}
    document.addEventListener('visibilitychange',onHide);addEventListener('online',onNet);addEventListener('pagehide',onGone);
    const back=e=>{if(e.persisted&&closed==='page'){closed=false;byes.clear();connect()}};addEventListener('pageshow',back);
    let box=null;
    const R={topic,code:o.code||null,locked:false,get seats(){return o.seats||0},get title(){return o.title||''},
      get id(){return id},get status(){return status},get host(){return hostId},get isHost(){return hostId===id},get shared(){return shared},get rate(){return rate()},
      on(k,f){(H[k]=H[k]||[]).push(f);if(k==='status')setTimeout(()=>f(status),0);return()=>{H[k]=H[k].filter(x=>x!==f)}},
      players(){return order().map(x=>x.id===id?mine():view(x))},
      others(){return[...peers.values()].map(view)},
      /* something happened: arrives once, in order. false = nobody was there to hear it */
      send(kind,data){if(closed||status!=='open'||!audience()||q.length>60)return false;q.push([String(kind),data===undefined?null:data]);kick();return true},
      /* where I am right now: call it every frame, only changes are sent and only as often as the room can afford */
      state(s){want=s;if(!timer&&status==='open'&&peers.size)kick()},
      /* where someone is right now, smoothed between updates */
      at(pid){const p=peers.get(pid);if(!p||!p.trail.length)return null;const L=p.trail,sm=o.smooth||{},gap=1000/rate(),T=pnow()-gap*1.15;let i=L.length-1;while(i>0&&L[i-1].at>T)i--;
        const b=L[i],a=L[i-1];if(!a||T>=b.at||(sm.same&&a.s[sm.same]!==b.s[sm.same]))return b.s;const f=Math.max(0,Math.min(1,(T-a.at)/(b.at-a.at||1))),r=Object.assign({},b.s);
        for(const k of sm.move||['x','y','z'])if(Number.isFinite(a.s[k])&&Number.isFinite(b.s[k]))r[k]=a.s[k]+(b.s[k]-a.s[k])*f;
        for(const k of sm.turn||['r'])if(Number.isFinite(a.s[k])&&Number.isFinite(b.s[k])){let d=(b.s[k]-a.s[k])%(2*Math.PI);if(d>Math.PI)d-=2*Math.PI;if(d<-Math.PI)d+=2*Math.PI;r[k]=a.s[k]+d*f}return r},
      setInfo(i){my.info=obj(i)||{};if(status==='open'){track();hi=true;kick()}},
      /* host only: the score, the turn, the map… anyone who joins or comes back is given the latest */
      share(g){if(closed||status!=='open'||!R.isHost)return false;shared=g;ver++;share=true;kick();save();return true},
      lock(on=true){R.locked=!!on;crew=on?order().map(x=>x.id):null;lobbySync();if(R.isHost){share=true;kick()}},
      takeOver(){if(status==='elsewhere')connect()},
      /* the shared text chat */
      say(t){return!!box&&box.say(t)},openChat(){if(box)box.open()},_chat(d){return R.send('~chat',d)},
      leave(page,why){if(closed&&closed!=='page')return;const was=closed;if(!was&&status==='open'&&peers.size&&wire)wire.cast({f:id,c,b:1}),B._used(1);if(page){save()}else if(o.code)SS.set('hub-match',null);
        closed=page===true?'page':true;clearTimers();if(wire)wire.close();wire=null;peers.clear();opened=synced=false;hostId=null;lobbySync();
        if(closed===true){rooms.delete(R);document.removeEventListener('visibilitychange',onHide);removeEventListener('online',onNet);removeEventListener('pagehide',onGone);removeEventListener('pageshow',back);set(why||'closed')}},
      _drop(ms){if(wire)wire.drop(ms)}};
    function save(){if(o.code)SS.set('hub-match',{game:o.game,code:o.code,seats:o.seats,title:o.title,t:my.t,mine:!!o.mine||R.isHost,shared:JSON.stringify(shared||0).length<1e5?shared:null,at:Date.now(),uid})}
    if(o.code){R.on('host',save);R.on('open',()=>{setTimeout(()=>{if(!closed)o.seated=true},8000);save()})}
    // tell the lobby about a match while I'm its host and it's still open to join
    let lob=null;function lobbySync(){if(!o.code)return;const show=!closed&&status==='open'&&R.isHost&&!R.locked;
      if(show){const e={k:'m',g:o.game,c:o.code,n:peers.size+1,s:o.seats,h:my.name,u:uid,w:String(o.title||'').slice(0,40)};lob=lob||lobby();lob.say(e)}else if(lob){lob.stop();lob=null}}
    R.on('host',lobbySync);R.on('players',lobbySync);
    if(talk&&document.body)try{box=chatBox(R,o.chat,m=>{let seen=false;for(const f of(H.chat||[]).slice())try{if(f({id:m.id,name:m.name,text:m.text,me:m.me})===true)seen=true}catch(e){console.error(e)}return seen})}catch(e){console.error(e)}
    rooms.add(R);connect();return R}

  /* ---- the lobby: which matches are open right now, and who has the hub open ---- */
  let L=null;
  function lobby(){
    if(!L){const me=B.me(),subs=new Set(),says=new Map();let wire=null,list=[],trackT=0,last='',times=[],dead=false,retry=0;
      const track=()=>{if(trackT)return;const n=pnow();times=times.filter(x=>n-x<30000);trackT=setTimeout(()=>{trackT=0;const e=[...says.values()].pop();const j=JSON.stringify(e||0);if(!wire||!wire.up||j===last)return;last=j;times.push(pnow());B._used(1);e?wire.track(e):wire.untrack()},times.length<3?30:Math.max(30,30500-(n-times[times.length-3])))};
      L={list:()=>list,subs,says,track,close(){dead=true;clearTimeout(trackT);clearTimeout(retry);if(wire)wire.close();L=null}};
      const go=async()=>{if(!await B.liveReady()){if(!dead)retry=setTimeout(go,35000);return}if(dead)return;
        wire=B._wire('hs:lobby',me.id+':'+rnd(6),{status(up){wire&&(wire.up=up);if(up){last='';track()}else if(list.length){list=[];subs.forEach(f=>f(list))}},
          pres(st){B._used(1);const m=new Map(),here=new Set();for(const k in st)for(const e of st[k]){if(!e)continue;if(e.k==='m'&&typeof e.g==='string'&&/^[A-Z0-9]{4}$/.test(e.c))m.set(e.g+e.c,{game:e.g,code:e.c,players:num(e.n,1),seats:num(e.s,4),host:String(e.h||'').slice(0,24),hostId:e.u,title:String(e.w||''),full:num(e.n,1)>=num(e.s,4)});if(e.k==='h')here.add(e.u)}
            list=[...m.values()];list.here=[...here];subs.forEach(f=>f(list))},cast(){}})};
      go()}
    const me=L,key={};return{say(e){me.says.set(key,e);me.track()},stop(){me.says.delete(key);me.track();quit()}};
    function quit(){setTimeout(()=>{if(L===me&&!me.subs.size&&!me.says.size)me.close()},50)}}

  /* ---- what games call ---- */
  const okName=n=>/^[a-z0-9][a-z0-9:_-]{0,47}$/.test(n),usable=()=>{const m=B.me();return m&&!m.pending};
  // the options are required: Nibble Nook's first live version calls Hub.room(name) alone and expects an older draft, so it gets null and carries on as before
  B.room=(name,o)=>o&&okName(name)&&usable()?make('room:'+name,Object.assign({},o)):null;
  B.openMatch=(game,o)=>{if(!okName(game)||!usable())return null;const code=rnd(4);return make(`match:${game}:${code}`,Object.assign({hold:120000,seats:4},o,{game,code,seated:true,mine:true}))};
  B.joinMatch=(game,code,o)=>{code=String(code||'').toUpperCase();if(!okName(game)||!usable()||!/^[A-Z0-9]{4}$/.test(code))return null;
    const s=SS.get('hub-match'),b=s&&s.game===game&&s.code===code&&s.uid===B.me().id?s:null;
    return make(`match:${game}:${code}`,Object.assign({hold:120000},o,{seats:0},b?{t:b.t,seats:b.seats,title:b.title,shared:b.shared||undefined,seated:true,mine:b.mine,mustExist:!b.mine}:{mustExist:true},{game,code}))};
  B.watchMatches=(cb,o)=>{if(!usable())return()=>{};const x=lobby(),me=L;me.subs.add(cb);if(o&&o.here)x.say({k:'h',u:B.me().id});if(me.list().length)setTimeout(()=>cb(me.list()),0);let on=true;return()=>{if(!on)return;on=false;me.subs.delete(cb);x.stop()}};
  /* the match this page was opened for: from a Join button, or the one you were in when the page closed (up to 10 minutes) */
  B.linkedMatch=game=>{const u=new URL(location.href),c=u.searchParams.get('join');if(c!=null){u.searchParams.delete('join');history.replaceState(history.state,'',u)}
    if(c&&/^[A-Za-z0-9]{4}$/.test(c))return c.toUpperCase();const s=SS.get('hub-match'),m=B.me();return s&&m&&s.game===game&&s.uid===m.id&&Date.now()-s.at<6e5?s.code:null};
  const out=B.signOut;B.signOut=async function(){[...rooms].forEach(r=>r.leave());if(L){L.subs.clear();L.says.clear();L.close()}await report().catch(()=>{});readyP=null;return out.apply(B,arguments)};
  const ini=B.init;B.init=async function(){const r=await ini.apply(B,arguments);if(B.me())setTimeout(report,4000);return r};
})();

/* ---------------- House chat: one conversation for everyone, wherever they are in Hearthside ----------------
   Messages (kind 'say') and "Want to play?" invites (kind 'invite') are activity rows, so members only and no extra table. They show for 30 days.
   On the hub page hub.js draws the computer; in a game this pops a small card at the top of the screen that can be answered on the spot.
   A game can help, both optional: window.ONLINE.busy() → true holds pop-ups back for up to 45 s; window.ONLINE.pause() is called when someone starts a reply. */
(function(){
  const none=()=>{},off={start:none,stop:none,list:()=>[],unread:()=>0,seen:none,on:()=>none,muted:()=>false,mute:none,async send(){},async invite(){}};
  if(!B.housePost){B.house=off;return}
  const ROOT=(document.currentScript&&document.currentScript.src)?new URL('.',document.currentScript.src).href:new URL('.',location.href).href;
  const store=(k,v)=>{try{if(v===undefined)return localStorage.getItem(k);localStorage.setItem(k,v)}catch(e){return null}},okGame=g=>typeof g==='string'&&/^[a-z0-9-]{1,30}$/.test(g);
  const rows=new Map(),fns=new Set(),names=new Map();let on=false,top=0,cur=0,again=false,unsub=null,poll=0,pulling=null,uid=null,pend=[],since=0,wait=0,hide=0,view=null,unlobby=null;
  const key=k=>'hub-house-'+k+':'+uid,num=k=>+store(key(k))||0,tell=()=>fns.forEach(f=>{try{f()}catch(e){console.error(e)}});
  const fresh=r=>Date.now()-new Date(r.created_at)<6e5,nameOf=id=>names.get(id)||'Someone';
  async function people(id){if(names.has(id))return;try{for(const p of await B.members())names.set(p.id,p.display)}catch(e){}}
  const list=()=>[...rows.values()].filter(r=>r.kind==='say').sort((a,b)=>a.id-b.id).map(r=>({id:r.id,user:r.user_id,text:clean(r.meta.t,300),at:r.created_at,me:r.user_id===uid})).filter(m=>m.text);
  function take(r,quiet){if(!r||!HOUSE.includes(r.kind)||!r.meta||rows.has(r.id))return;rows.set(r.id,r);top=Math.max(top,r.id);if(rows.size>400)rows.delete(Math.min(...rows.keys()));
    if(r.user_id===uid)return;if(r.kind==='invite'){if(r.meta.to===uid&&fresh(r)&&r.id>num('inv')&&(r.meta.a||okGame(r.meta.g)))announce(r)}else if(!quiet&&clean(r.meta.t,300))announce(r)}
  /* catches up on anything a sleeping phone missed */
  const pull=quiet=>pulling?(again=true,pulling):(pulling=(async()=>{try{const L=await B.houseLog(cur);if(!on)return;const n=rows.size;for(const r of L.sort((a,b)=>a.id-b.id)){await people(r.user_id);cur=Math.max(cur,r.id);take(r,quiet)}if(rows.size!==n||quiet)tell()}catch(e){}finally{pulling=null;if(again){again=false;pull()}}})());
  const wake=()=>{if(on&&!document.hidden){pull();show()}};
  const H=B.house={list,name:nameOf,
    start(){const me=B.me();if(on||!me||me.pending)return;on=true;uid=me.id;top=cur=0;rows.clear();pull(true);unsub=B.subscribe(async(k,r)=>{if(k==='sync')return pull();if(r&&HOUSE.includes(r.kind)){await people(r.user_id);if(on){take(r);tell()}}});
      poll=setInterval(()=>{if(!document.hidden)pull()},90000);document.addEventListener('visibilitychange',wake);addEventListener('online',wake);setTimeout(()=>B.houseSweep().catch(none),9000)},
    stop(){if(!on)return;on=false;if(unsub)unsub();unsub=null;clearInterval(poll);document.removeEventListener('visibilitychange',wake);removeEventListener('online',wake);pend=[];shut();rows.clear();names.clear()},
    unread(){const s=num('seen');return list().filter(m=>!m.me&&m.id>s).length},
    seen(){if(uid&&top>num('seen')){store(key('seen'),top);pend=pend.filter(r=>r.kind!=='say');if(view&&view.k==='peek')shut();tell()}},
    on(f){fns.add(f);return()=>fns.delete(f)},muted:()=>store('hub-house-mute')==='1',mute(v){store('hub-house-mute',v?'1':'0');tell()},
    async send(t){t=clean(t,300);if(!t)return;await people(uid);take(await B.housePost('say',`said in the house chat: “${t.slice(0,150)}”`,{t}));H.seen();tell()},
    /* game: {id, name, drop}: drop = you can walk straight in, otherwise the asker opens a match and the other person is taken to it */
    async invite(to,game){await people(to);take(await B.housePost('invite',`asked ${nameOf(to)} to play ${clean(game.name,40)}.`,{to,g:game.id,n:game.name,d:game.drop?1:0}))},
    /* the hub page fills these in */
    hold:null,front:null,openChat:null,go:null};

  /* ---- the pop-up ---- */
  let host=null,r=null;const el=(t,c,x)=>{const e=document.createElement(t);if(c)e.className=c;if(x!=null)e.textContent=x;return e},btn=(x,c,f)=>{const b=el('button',c,x);b.type='button';b.onclick=f;return b};
  function build(){if(host)return;host=document.createElement('div');host.style.cssText='position:fixed;inset:0;z-index:2147481000;pointer-events:none';r=host.attachShadow({mode:'open'});
    r.innerHTML=`<style>*{box-sizing:border-box}:host{font:16px/1.35 Fredoka,system-ui,sans-serif;color:#2a1a10}[hidden]{display:none!important}
     .c{position:absolute;left:50%;width:min(370px,calc(100vw - 20px));transform:translateX(-50%);pointer-events:auto;display:flex;flex-direction:column;border-radius:14px;overflow:hidden;background:#fbf3df;box-shadow:0 0 0 3px #cbbd9b,0 8px 26px rgba(0,0,0,.5);animation:in .25s;touch-action:manipulation}@keyframes in{from{transform:translate(-50%,-16px);opacity:0}}@media(prefers-reduced-motion:reduce){.c{animation:none}}
     button{font:600 16px/1.2 Fredoka,system-ui,sans-serif;color:inherit;min-height:44px;border:0;background:none;cursor:pointer;-webkit-tap-highlight-color:transparent}button:focus-visible,input:focus-visible{outline:3px solid #2b5fa8;outline-offset:-3px}
     .peek{display:flex;align-items:center}.main{flex:1;min-width:0;padding:9px 0 9px 14px;text-align:left;font-weight:500}.main span{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;overflow-wrap:anywhere}.main small{display:block;font-size:14px;color:#6d5442}b{font-weight:600;color:#2b5fa8}.x{width:46px;flex:none;font-size:18px;color:#6d5442}
     header{display:flex;align-items:center;padding-left:14px;border-bottom:2px solid #ead9b6}header strong{flex:1;font:400 20px/1 Shrikhand,Georgia,serif;color:#b5312a}header .m{font-size:14px;color:#6d5442;text-decoration:underline;text-underline-offset:3px}
     ol{list-style:none;margin:0;padding:8px 14px;min-height:0;overflow-y:auto;overscroll-behavior:contain;max-height:190px}li{padding:3px 0;overflow-wrap:anywhere}.me b{color:#a3501a}.e{padding:0 14px 4px;color:#b5312a;font-size:15px}.e:empty{display:none}
     form{display:flex;gap:8px;padding:8px}input{flex:1;min-width:0;height:46px;font:16px/1.3 Fredoka,system-ui,sans-serif;color:inherit;background:#fffdf6;border:2px solid #dcc7a0;border-radius:10px;padding:0 12px}.go{padding:0 18px;border-radius:10px;background:linear-gradient(#ffd766,#f29a3a);box-shadow:0 3px 0 #9c4b14}.no{padding:0 16px;border-radius:10px;box-shadow:inset 0 0 0 2px #dcc7a0}
     .ask{padding:14px}.ask p{margin:0 0 12px;font-size:18px}.ask div{display:flex;gap:10px;flex-wrap:wrap}</style><div class="c" role="status"></div>`;
    for(const k of['keydown','keypress','pointerdown','pointermove','mousedown','mousemove','click','dblclick','wheel','touchstart','touchmove','contextmenu','paste'])host.addEventListener(k,v=>{if(k==='keydown'&&v.key==='Escape')shut();v.stopPropagation()},{passive:true});
    addEventListener('resize',place);if(window.visualViewport)for(const k of['resize','scroll'])visualViewport.addEventListener(k,place)}
  function place(){if(!host||!view)return;const v=window.visualViewport,t=document.getElementById('toasts'),c=r.querySelector('.c');c.style.top=`calc(${Math.round((v?v.offsetTop:0)+(t?t.offsetHeight:0))+9}px + env(safe-area-inset-top))`;c.style.maxHeight=Math.max(150,(v?v.height:innerHeight)-24)+'px'}
  function draw(v,...kids){build();view=v;const c=r.querySelector('.c');c.replaceChildren(...kids);if(!host.isConnected)document.body.append(host);c.style.animation='none';if(v.k!=='open')requestAnimationFrame(()=>{c.style.animation=''});place()}
  function shut(){clearTimeout(hide);if(unlobby){unlobby();unlobby=null}const was=view;view=null;if(host&&host.isConnected){if(r.activeElement)r.activeElement.blur();host.remove()}if(was&&was.k==='open')setTimeout(()=>{if(scrollY)scrollTo(0,0)},80);if(was&&pend.length)setTimeout(show,600)}
  function announce(x){if(!pend.length)since=Date.now();pend.push(x);setTimeout(show,0)}
  function show(){clearTimeout(wait);if(!on||document.hidden||!pend.length)return;if(H.muted()){pend=[];return}if(H.front&&H.front())pend=pend.filter(x=>x.kind!=='say');pend=pend.filter(x=>x.kind==='say'||fresh(x));if(!pend.length)return;
    let busy=false;try{busy=H.hold?H.hold():!!(window.ONLINE&&ONLINE.busy&&ONLINE.busy())&&Date.now()-since<45000}catch(e){}
    if(busy){wait=setTimeout(show,1500);return}
    if(view&&view.k==='open'){logs();pend=pend.filter(x=>x.kind!=='say');return}if(view&&view.k!=='peek')return;
    const i=pend.find(x=>x.kind==='invite');if(i){pend=pend.filter(x=>x!==i);return ask(i)}
    const n=pend.length+(view?view.n:0),m=pend.pop();pend=[];peek(nameOf(m.user_id),clean(m.meta.t,300),n>1?`House chat · ${n} new · tap to reply`:'House chat · tap to reply',()=>H.openChat?(shut(),H.openChat()):open(),n)}
  function peek(who,text,sub,f,n){const b=btn('','main',f),s=el('span');s.append(el('b','',who),' '+text);b.append(s,el('small','',sub));const d=el('div','peek');d.append(b,btn('✕','x',shut));d.lastChild.setAttribute('aria-label','Dismiss');draw({k:'peek',n:n||0},d);clearTimeout(hide);hide=setTimeout(()=>{if(view&&view.k==='peek')shut()},9000)}
  function logs(){const ol=r.querySelector('ol');if(!ol)return;ol.replaceChildren(...list().slice(-30).map(m=>{const li=el('li',m.me?'me':'');li.append(el('b','',m.me?'You':nameOf(m.user)),' '+m.text);return li}));ol.scrollTop=1e9;H.seen()}
  function open(){clearTimeout(hide);try{window.ONLINE&&ONLINE.pause&&ONLINE.pause()}catch(e){}
    const h=el('header'),f=el('form'),i=el('input'),e=el('div','e'),s=el('button','go','Send'),m=btn('Mute pop-ups','m',()=>{H.mute(true);const p=el('p','',"Muted on this device. Turn pop-ups back on from the house chat on Hearthside's home screen."),d=el('div'),a=el('div','ask');d.append(btn('OK','go',shut));a.append(p,d);draw({k:'note'},a)});
    h.append(el('strong','','House chat'),m,btn('✕','x',shut));h.lastChild.setAttribute('aria-label','Close');e.setAttribute('role','alert');i.maxLength=300;i.placeholder='Say something';i.enterKeyHint='send';i.autocomplete='off';i.setAttribute('aria-label','Message');f.append(i,s);
    f.onsubmit=async v=>{v.preventDefault();const t=i.value;if(!clean(t,300)||s.disabled)return;s.disabled=true;e.textContent='';try{await H.send(t);i.value='';logs()}catch(x){e.textContent="That didn't send. Check your connection and try again."}s.disabled=false};
    draw({k:'open'},h,el('ol'),e,f);logs();i.focus();setTimeout(()=>{const o=r.querySelector('ol');if(o)o.scrollTop=1e9},350)}
  async function leave(g,code){if(H.go)return H.go(g,code);const b=r&&r.querySelector('.go');if(b){b.disabled=true;b.textContent='Saving…'}
    try{const O=window.ONLINE,f=O&&(O.beforeReload||O.flush);if(f)await Promise.race([f.call(O),new Promise(x=>setTimeout(x,4000))])}catch(e){}
    location.href=ROOT+'games/'+g+'/index.html'+(code?'?join='+code:'')}
  function ask(x){const m=x.meta,who=nameOf(x.user_id),n=clean(m.n,40)||'a game';store(key('inv'),Math.max(num('inv'),x.id));
    if(m.a)return peek(who,m.a==='yes'?`is on the way to ${n}.`:`can't play ${n} right now.`,'Want to play?',shut);
    const reply=a=>B.housePost('invite',a==='yes'?`is joining ${n}.`:`can't play ${n} right now.`,{to:x.user_id,g:m.g,n,a}).then(y=>rows.set(y.id,y)).catch(none);
    const card=(k,t,...b)=>{const a=el('div','ask'),p=el('p'),d=el('div');p.append(el('b','',who),' '+t);d.append(...b);a.append(p,d);draw({k},a)};
    card('ask',`wants to play ${n}.`,btn('Join','go',()=>{clearTimeout(hide);reply('yes');
      if(m.d)return location.pathname.includes('/games/'+m.g+'/')?shut():leave(m.g);
      card('wait',`is opening a match. You'll go in as soon as it's ready.`,btn('Never mind','no',shut));
      const open=L=>{const f=L.find(q=>q.game===m.g&&q.hostId===x.user_id&&!q.full);if(f&&view&&view.k==='wait'){if(unlobby){unlobby();unlobby=null}leave(m.g,f.code)}};unlobby=B.watchMatches(open);
      hide=setTimeout(()=>{if(view&&view.k==='wait')card('wait',`hasn't opened a match yet.`,btn('Keep waiting','go',()=>card('wait','is opening a match.',btn('Never mind','no',shut))),btn('Never mind','no',shut))},90000)}),btn('Not now','no',()=>{reply('no');shut()}));
    clearTimeout(hide);hide=setTimeout(()=>{if(view&&view.k==='ask')shut()},60000)}
  const ini=B.init;B.init=async function(){const v=await ini.apply(B,arguments);if(!window.HUB_PAGE)H.start();return v};
  const out=B.signOut;B.signOut=async function(){H.stop();return out.apply(B,arguments)};
})();

/* ---------------- "Update available" notice ----------------
   tools/build_hub.py writes version.json at the site root on every build. Every page that loads api.js
   (the hub and all games) checks it every few minutes and whenever the app comes back to the foreground.
   If it changed since this page loaded, a small notice offers a refresh. Nothing reloads on its own.
   Before reloading, games get a chance to save: window.ONLINE.beforeReload() (or .flush()), max 4 s. */
(function(){
  const BASE=(document.currentScript&&document.currentScript.src)?new URL('.',document.currentScript.src).href:new URL('.',location.href).href;
  /* the hub page knows its own version, so a saved old copy notices at once (offered once per version, so it can't nag) */
  const own=window.HUB_PAGE&&(/[?&]v=(\d+)/.exec((document.currentScript||{}).src||'')||[])[1]||null;
  let seen=null,shown=false,dismissed=null,busy=false;
  async function check(){
    if(busy||shown||document.hidden)return;busy=true;
    try{const r=await fetch(BASE+'version.json?t='+Date.now(),{cache:'no-store'});if(!r.ok)return;const v=(await r.json()).v;
      if(!v)return;if(seen==null){seen=v;let told='';try{told=sessionStorage.getItem('hub-old')}catch(e){}if(own&&own<v&&told!==v){try{sessionStorage.setItem('hub-old',v)}catch(e){}show(v)}return}if(v!==seen&&v!==dismissed)show(v)}catch(e){}finally{busy=false}}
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
