'use strict';
/* ============ Nibble Nook ↔ Hearthside bridge ============
   Cloud saves, leaderboards, activity feed, nook snapshots and "online now" status.
   When the game runs on its own (no hub files), window.Hub is missing, this file does nothing,
   and the game saves to localStorage only. The game only calls window.ONLINE if it exists.

   Boards:  biggest (per species: heroId = fish id, cls = water), museum, caught, tw-<week> (weekly tourney)
   Hidden:  nook (value = save time so the newest wins; meta = displayed tanks) so family can visit your nook.
   Economy: proj (hidden; value = shells given + 100 per thing given, meta = { g } my gifts per project), fund
            ("Given to the island": old Island Fund gifts + project shells), seals (collection pips filled).
            Every one of these values only ever rises, because the hub keeps each player's best. */
/* ============ Nibble Nook · safety net (window.NNSafe) ============
   Lives here because this is the first game script to load, and it runs with or without the hub.
   - quiet error log: each distinct problem is logged once, the player is never nagged (NNSafe.oops, NNSafe.errors)
   - a friendly full-screen message with a Reload button when the game cannot start, there is no WebGL,
     or the 3D picture is lost and does not come back (NNSafe.fail); Reload writes the save first (NNSafe.reload)
   - WebGL context loss: pause drawing, say "one moment", carry on when the browser gives the picture back
   - NNSafe.draw(now): should this frame be drawn? No while the page is hidden or the picture is lost, only now
     and then while a panel covers the view, every other frame behind a dimmed panel
     (NNSafe.open is true after a draw() that found nothing in the way: game.js times only those frames)
   - NNSafe.storageFail(cloudOk): tell the player once, gently, that this device is not saving */
(function(){
  if (window.NNSafe) return;
  const S = window.NNSafe = { errors: [], lost: false, ready: false, failed: null, partial: !!(window.NN_LOAD && window.NN_LOAD.failed) };   // partial: a file of the game did not load; such a session never writes or sends a save
  /* A live estimate of 2D canvas memory (an iPhone caps it for the whole page; past the cap new canvases come out blank).
     Every canvas made through document.createElement is remembered by a weak reference, which costs a few bytes and never
     keeps a canvas alive. NNSafe.canvasMB() adds up width x height x 4 of the ones still alive; the game asks only when
     you change rooms (game.js roomDiet). If weak references are missing the estimate is 0 and nothing else changes. */
  S.canvasMB = () => 0; S.canvasN = () => 0;
  try { if (typeof WeakRef === 'function' && !document.__nnCanvas) { document.__nnCanvas = 1;
    let refs = []; const make = document.createElement;
    document.createElement = function (tag) { const el = make.apply(document, arguments); try { if (el && el.nodeName === 'CANVAS') refs.push(new WeakRef(el)); } catch (_) {} return el; };
    const sum = () => { let b = 0; const live = []; for (const r of refs) { const c = r.deref(); if (c) { live.push(r); b += c.width * c.height * 4; } } refs = live; return b; };
    S.canvasMB = () => sum() / 1048576; S.canvasN = () => { sum(); return refs.length; }; } } catch (_) {}
  const seen = {}; let runtimeErr = false, screen = null, banner = null, lostT = null;
  const el = (tag, css, text) => { const e = document.createElement(tag); e.style.cssText = css; if (text) e.textContent = text; return e; };

  S.oops = function (e, where) {
    const k = (where ? where + ': ' : '') + String(e && (e.message || e)).slice(0, 200);
    if (seen[k]) { seen[k]++; return; } seen[k] = 1; if (S.errors.length < 40) S.errors.push(k);
    try { console.error('Nibble Nook' + (where ? ' (' + where + ')' : '') + ':', e); } catch (_) {}
  };
  const record = (msg, where) => { const k = where + ': ' + String(msg).slice(0, 200); if (!seen[k]) { seen[k] = 1; if (S.errors.length < 40) S.errors.push(k); } else seen[k]++; };
  addEventListener('error', ev => {
    if (!ev || (!ev.message && !ev.error)) return;                       // a file that did not load (the hub files when standalone): not a crash
    const msg = ev.message || String(ev.error); record(msg, 'error'); runtimeErr = true;
    if (!S.ready && /webgl/i.test(msg)) S.fail('webgl');
  });
  addEventListener('unhandledrejection', ev => { record(ev && ev.reason && (ev.reason.message || ev.reason), 'promise'); });

  /* ---------- messages ---------- */
  const TEXT = {
    webgl: ['Nibble Nook needs 3D graphics', 'This browser could not start the 3D picture. Closing other tabs or apps and trying again often fixes it.'],
    boot: ['The island did not load', 'Something went wrong while getting things ready. Your progress is safe. Shall we try again?'],
    slow: ['Still getting things ready\u2026', 'This is taking longer than usual. You can keep waiting, or try again.'],
    load: ['The island did not load', 'Part of the game did not arrive, so it has not started and nothing has been changed. Your progress is safe. Shall we try again?'],
    who: ['Still finding out who is playing', 'The family hub is slow to answer, so the game cannot tell whose island to open yet. You can keep waiting, or try again.'],
    lost: ['The picture needs a fresh start', 'Your device took the 3D picture away for a moment and it did not come back. Your progress is saved.']
  };
  S.fail = function (kind) {
    if (screen && S.failed !== 'slow' && S.failed !== 'who') return; S.hide(); S.failed = kind; const t = TEXT[kind] || TEXT.boot;
    screen = el('div', 'position:fixed;inset:0;z-index:9999;display:flex;align-items:center;justify-content:center;padding:20px;background:rgba(24,36,60,.92);font-family:Fredoka,"Trebuchet MS",system-ui,sans-serif');
    const card = el('div', 'background:#fbf3de;color:#4a3526;border:4px solid #4a3526;border-radius:24px;padding:22px 22px 18px;max-width:420px;width:100%;text-align:center;box-shadow:0 8px 0 rgba(0,0,0,.3)');
    card.appendChild(el('div', 'font-size:24px;font-weight:700;margin-bottom:8px', t[0])); card.appendChild(el('div', 'font-size:16px;line-height:1.4;margin-bottom:16px', t[1]));
    const btn = 'font:inherit;font-size:18px;font-weight:600;border:3px solid #4a3526;border-radius:16px;padding:10px 22px;margin:4px;cursor:pointer;color:#4a3526;';
    const again = el('button', btn + 'background:#f0a83a', 'Reload'); again.onclick = () => { again.disabled = true; again.textContent = 'Reloading\u2026'; S.reload(); }; card.appendChild(again);
    if (kind === 'slow' || kind === 'who') { const w = el('button', btn + 'background:#fff', 'Keep waiting'); w.onclick = () => S.hide(); card.appendChild(w); }
    screen.setAttribute('role', 'alertdialog'); screen.appendChild(card); (document.body || document.documentElement).appendChild(screen); try { again.focus(); } catch (_) {}
  };
  S.hide = function () { if (screen) { screen.remove(); screen = null; } S.failed = null; };
  /* write the newest save, give the cloud a moment to take it, then reload */
  S.reload = function () {
    let gone = false; const go = () => { if (!gone) { gone = true; location.reload(); } };
    try { if (typeof window.writeSave === 'function') window.writeSave(); } catch (_) {}
    try { if (window.ONLINE && ONLINE.flush) Promise.resolve(ONLINE.flush()).then(go, go); else return go(); } catch (_) { return go(); }
    setTimeout(go, 2500);
  };
  S.tell = function (msg, ms) {
    let tries = 0; const show = () => { const X = window.NNX;
      if (X && X.toast && X.G && X.G.started) return X.toast(msg, ms || 6000);
      if (++tries < 120) setTimeout(show, 1000); };
    show();
  };
  S.storageFail = function (cloudOk) {
    if (S.warned) return; S.warned = true;
    S.tell(cloudOk ? 'This device could not keep its own copy of your game just now. Your progress is still saved online.'
      : 'Heads up: this device is not letting the game save right now, so new progress may not be kept. Freeing up some space, or leaving private browsing, usually fixes it.', 8000);
  };

  /* ---------- did the game start? ---------- */
  const t0 = Date.now();
  const watch = setInterval(() => {
    const b = document.getElementById('bStart'); if (b && !b.disabled) { S.ready = true; clearInterval(watch); if (S.failed === 'slow' || S.failed === 'boot') S.hide(); return; }
    const dt = Date.now() - t0; if (S.failed || S.waited) return;
    if (runtimeErr && dt > 6000 && !window.NN_DEBUG) S.fail('boot');     // game.js itself never finished starting
    else if (dt > 30000) { S.waited = true; S.fail('slow'); }
  }, 500);

  /* ---------- losing and getting back the 3D picture ---------- */
  const cv = document.getElementById('cv');
  if (cv) {
    /* While the picture is away a soft veil covers the canvas (a lost canvas shows black or a stale frame, depending on the
       device), and it stays a few frames after the picture returns, so the half-rebuilt first frames are never seen.
       NNSafe.onRestore(fn): anything that keeps its own GPU-made pictures or extra renderers registers here and is called
       once each time the main picture comes back (nothing runs per frame). */
    const restoreFns = []; S.onRestore = fn => { if (typeof fn === 'function') restoreFns.push(fn); }; S.restores = 0; S.notes = [];
    const veilOff = () => { const b = banner; if (!b) return; banner = null; b.style.opacity = 0; setTimeout(() => b.remove(), 320); };
    cv.addEventListener('webglcontextlost', ev => {
      ev.preventDefault(); S.lost = true; try { if (typeof window.writeSave === 'function') window.writeSave(); } catch (_) {}
      if (!banner) { banner = el('div', 'position:fixed;inset:0;z-index:9998;background:#cfe3e6;display:flex;align-items:center;justify-content:center;transition:opacity .3s', '');
        banner.appendChild(el('div', 'background:#fbf3de;color:#4a3526;border:4px solid #4a3526;border-radius:20px;padding:14px 22px;font:600 18px Fredoka,"Trebuchet MS",system-ui,sans-serif;text-align:center;box-shadow:0 6px 0 rgba(0,0,0,.3)', 'One moment\u2026 getting the picture back'));
        banner.setAttribute('role', 'status'); document.body.appendChild(banner); }
      clearInterval(lostT); let shown = 0; lostT = setInterval(() => { if (!document.hidden && ++shown >= 8) { clearInterval(lostT); if (S.lost) { if (banner) { banner.remove(); banner = null; } S.fail('lost'); } } }, 1000);   // 8 seconds in view
    });
    cv.addEventListener('webglcontextrestored', () => {
      S.lost = false; S.restores++; clearInterval(lostT); if (S.failed === 'lost') S.hide();
      for (const fn of restoreFns) { try { fn(); } catch (e) { S.errors.push('restore: ' + String(e && e.message || e)); } }
      setTimeout(veilOff, 450);   // three.js rebuilds everything on the first frames after this; the veil lifts once they are drawn
    });
  }

  /* ---------- should this frame be drawn? ---------- */
  let cover = 0, coverT = -1e9, lastDraw = 0, flip = false;
  function measure() {
    const X = window.NNX, G = X && X.G, b = document.body.classList;
    if (G && (G.view || G.photo || G.deco || G.showing) || b.contains('looking')) return 0;     // these show the 3D scene on purpose
    let most = 0; const vw = innerWidth, vh = innerHeight;
    for (const ov of document.querySelectorAll('.ov.on')) { if (ov.id === 'catch' || ov.id === 'boot') continue; const s = ov.firstElementChild; if (!s) continue;
      const r = s.getBoundingClientRect(), w = Math.min(r.right, vw) - Math.max(r.left, 0), h = Math.min(r.bottom, vh) - Math.max(r.top, 0); if (w > 0 && h > 0) most = Math.max(most, w * h / (vw * vh)); }
    return most;
  }
  S.draw = function (now) {
    S.open = false; if (S.lost || document.hidden) return false;
    if (!document.querySelector('.ov.on:not(#catch):not(#boot)')) { cover = 0; coverT = -1e9; lastDraw = now; S.open = true; return true; }   // nothing in the way: every frame, at once
    if (now - coverT > 250) { coverT = now; cover = measure(); }
    if (!cover) { lastDraw = now; return true; }
    if (cover >= .8) { if (now - lastDraw < 500) return false; lastDraw = now; return true; }      // almost nothing of the island shows: two frames a second
    flip = !flip; if (flip) lastDraw = now; return flip;                                            // dimmed behind a panel: every other frame
  };
})();

(function(){
  if (typeof window.Hub === 'undefined') return;           // standalone: no hub
  const GAME = 'nibblenook', NAME = 'Nibble Nook', HUB_URL = '../../index.html';
  const lsGet = k => { try { return localStorage.getItem(k); } catch (e) { return null; } }, lsSet = (k, v) => { try { localStorage.setItem(k, v); return true; } catch (e) { return false; } };
  if (!lsGet('hub-uid') && Hub.mode !== 'down') { location.replace(HUB_URL); return; }
  /* Whose save is this? Nobody's until the hub has said who is signed in: the id this device remembers (hub-uid) may be
     the last person's, so it is never used to pick a save. KEY stays null, and nothing is read or written, until then. */
  let KEY = null, SEENKEY = null;
  let ready = false, timer = null, pending = null, status = 'Playing ' + NAME;
  let booted = false, floor = 0, flushing = null, leaving = false, soonQ = false;
  let seen = null, contact = 0, behind = false, bootDirty = false;   // seen: the cloud copy as this page last saw or wrote it (null: never); behind: the cloud holds a merge this page has not loaded yet
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const within = (p, ms) => Promise.race([p, wait(ms).then(() => { throw new Error('timeout'); })]);
  /* a save's contents as text: without the fields that say how new it is, fields in a fixed order, empty defaults left out (used once, at start-up, to see whether this device's copy added anything to the cloud's) */
  const NEWNESS = { updated: 1, rev: 1, act: 1, dev: 1, vv: 1, playSec: 1, at: 1 }, empty = w => w === 0 || w === undefined || w === null || w === false || w === '' || (typeof w === 'object' && !Object.keys(w).length);
  const sig = o => { try { return JSON.stringify(o, (k, v) => v && typeof v === 'object' && !Array.isArray(v) ? Object.keys(v).sort().reduce((t, q) => { if (!NEWNESS[q] && !empty(v[q])) t[q] = v[q]; return t; }, {}) : v); } catch (e) { return ''; } };
  const fp = o => !o || typeof o !== 'object' ? 'none' : [o.rev | 0, +o.act || 0, +o.updated || 0, o.dev || '', (o.stats && +o.stats.playSec) || 0].join('|');   // changes whenever anyone writes the cloud copy
  /* the cloud copy has been written since this page last saw it AND holds a change this page has not seen (a rewrite with nothing new in it, such as another device noting where the player stood, is only taken note of) */
  const movedOn = c => { if (fp(c) === seen) return false; if (c && window.NN_SYNC && NN_SYNC.ahead && !NN_SYNC.ahead(c)) { sawCloud(c); return false; } return true; };
  const sawCloud = o => { seen = fp(o); contact = Date.now(); if (SEENKEY) lsSet(SEENKEY, seen); };
  if (document.body) document.body.classList.add('online'); else document.addEventListener('DOMContentLoaded', () => document.body.classList.add('online'));   // works however late this script is loaded

  /* Send the newest save to the cloud. One send at a time: anything saved meanwhile goes out right after, so saves can
     never land out of order. Before every send the cloud copy is read: if someone else has written it since this page
     last saw it (another device, another tab), nothing is overwritten. A page in view stops and catches up (game.js
     loads again and merges); a hidden or closing page sends the two copies merged and catches up when next looked at.
     The one send that skips the read is a hidden or closing page that was in touch with the cloud in the last minute:
     a phone may freeze the page before two requests finish. */
  function push() { clearTimeout(timer); timer = null; if (!flushing) flushing = run().then(() => { flushing = null; }, () => { flushing = null; }); return flushing; }
  async function run() {
    while (pending) {
      const raw = pending; pending = null; let d = raw;
      try {
        if (window.NNSafe && NNSafe.partial) return;                       // a half-loaded game sends nothing
        const away = document.hidden || leaving;
        if (!(away && seen !== null && Date.now() - contact < 60000)) {
          const cloud = await within(Hub.loadSave(GAME), 15000);
          if (movedOn(cloud)) {
            if (!away && window.NN_SYNC && NN_SYNC.moved()) return;          // catching up: this page is about to load again
            if (cloud && window.NN_MERGE) { d = window.NN_MERGE(JSON.parse(JSON.stringify(raw)), cloud); behind = true; }
          } else contact = Date.now();
        }
        const snap = JSON.parse(JSON.stringify(d)); await Hub.putSave(GAME, snap); sawCloud(snap);
        if (d === raw && window.NN_SYNC) NN_SYNC.sent(snap.rev);
      } catch (e) { pending = pending || raw; if (!timer) timer = setTimeout(push, 20000); return; }
    }
  }
  const soon = () => { if (soonQ) return; soonQ = true; Promise.resolve().then(() => { soonQ = false; push(); }); };
  function start() { ready = true; beat(); setInterval(beat, 45000); }
  const beat = () => Hub.heartbeat(status).catch(() => {});
  const me = () => Hub.me() || {};
  const score = (board, heroId, hero, value, extra) => Hub.postScore(Object.assign({ game: GAME, board, heroId, hero: String(hero).slice(0, 24), value }, extra || {})).catch(() => {});
  const post = (kind, text) => Hub.postActivity({ game: GAME, kind, text: text.slice(0, 200) }).catch(() => {});
  const RARE = ['', '', '', 'rare', 'very rare', 'legendary'];
  /* with the server out of reach (the hub's "down" mode) the hub cannot say who is signed in; the sign-in it keeps on this device can */
  function deviceSession() { try { const a = JSON.parse(lsGet('hub-auth')); const id = a && (a.user ? a.user.id : a.currentSession && a.currentSession.user && a.currentSession.user.id); return typeof id === 'string' && id ? id : null; } catch (e) { return null; } }
  function own(id) { KEY = GAME + '-save-' + (id || 'offline'); SEENKEY = GAME + '-seen-' + (id || 'offline'); }

  async function load() {
      /* Wait for the hub to say who is playing. If that takes long, say so plainly (Reload / Keep waiting) and keep
         waiting: a guess here once opened one person's island for another. */
      const init = Promise.resolve().then(() => Hub.init()).catch(() => null);
      if (!(await Promise.race([init.then(() => true), wait(10000).then(() => false)]))) { if (window.NNSafe) NNSafe.fail('who'); await init; if (window.NNSafe && NNSafe.failed === 'who') NNSafe.hide(); }
      const m = Hub.me();
      if (!m) { if (Hub.mode === 'down') { own(deviceSession()); return readLocal(); } location.replace(HUB_URL); return new Promise(() => {}); }
      own(m.id);
      let cloud = null, got = false; try { cloud = await within(Hub.loadSave(GAME), 10000); got = true; sawCloud(cloud); } catch (e) { seen = lsGet(SEENKEY); /* offline: play from the local copy; the first send reads the cloud and, if it is not the copy this device last saw, merges before anything is written */ }
      start();
      const local = readLocal(); let out = null;
      try { out = window.NN_MERGE ? window.NN_MERGE(local, cloud) : (cloud || local); }
      catch (e) { NNSafe.oops(e, 'merging saves'); const ps = x => (x && x.stats && x.stats.playSec) || 0; out = ps(cloud) > ps(local) ? cloud : (local || cloud); }   // could not merge: the one with more play time, untouched
      bootDirty = !!out && (!got || !cloud || sig(out) !== sig(cloud));   // this device's copy added something the cloud does not have yet (or the cloud could not be read): it wants sending
      return out;
  }
  window.ONLINE = {
    /* Read this player's save: this device's copy merged with the cloud's. Until this has answered, and for any save
       that holds less play time than the one read here, save() writes nothing: a half-started game must never
       replace real progress with an empty save. */
    async boot() {
      let got = null;
      try { got = await load(); } catch (e) { NNSafe.oops(e, 'reading the save'); ready = false; if (!KEY) throw e; got = readLocal(); }   // something unexpected: this device's copy, and no cloud writes this time (and if it is not even known whose copy: no game)
      floor = (got && got.stats && +got.stats.playSec) || 0; booted = true; return got;
    },
    myId() { return me().id || null; },
    myName() { return me().display || me().username || 'Angler'; },
    key: () => KEY, bootDirty: () => bootDirty, behind: () => behind,
    /* has anyone else written the cloud copy since this page last saw it? 'same' | 'moved' | 'fail' (could not ask) */
    async check() { if (!ready || !booted) return 'fail'; try { const cloud = await within(Hub.loadSave(GAME), 8000); if (movedOn(cloud)) return 'moved'; contact = Date.now(); return 'same'; } catch (e) { return 'fail'; } },
    /* write this device's copy now; opt.send === false keeps it off the cloud for the moment. Returns the text written, or null. */
    save(data, opt) {
      if (window.NNSafe && NNSafe.partial) return null;
      if (!booted || !KEY || !data || !data.stats || !(data.stats.playSec >= floor)) { NNSafe.oops('a save with less progress than the one loaded was not written', 'save'); return null; }
      let s = ''; try { s = JSON.stringify(data); } catch (e) { NNSafe.oops(e, 'save'); return null; }
      let wrote = true; try { localStorage.setItem(KEY, s); } catch (e) { wrote = false; NNSafe.oops(e, 'local save'); NNSafe.storageFail(ready); }   // full or blocked storage must not stop cloud saving
      if (ready && !(opt && opt.send === false)) { pending = data;
        if (document.hidden || leaving) soon(); else if (!timer) timer = setTimeout(push, 3000); }   // a hidden page may be frozen before a timer runs
      return wrote ? s : null;
    },
    event(kind, d) {
      if (!ready) return; const id = me().id;
      if (kind === 'catch') {
        const f = d.fish;
        if (d.record) score('biggest', f.id, f.name, d.cm, { cls: f.water, meta: { f: f.id } });
        if (d.caught % 5 === 0 || d.caught < 5) score('caught', id, this.myName(), d.caught);
        if (d.first && f.rarity >= 4) post('loot', `caught a ${RARE[f.rarity]} ${f.name} (${d.cm} cm)!`);
        if (d.gold) { score('golden', id, this.myName(), d.golds); post('loot', `caught a GOLDEN ${f.name}! ✨`); }
      }
      if (kind === 'donate') {
        score('museum', id, this.myName(), d.count);
        if (d.wing) post('act', `completed the ${d.wing} wing of the museum!`);
        else if (d.count === d.total) post('boss', `completed the entire museum: all ${d.total} fish!`);
        else if (d.count % 25 === 0) post('level', `has donated ${d.count} fish to the museum.`);
      }
      if (kind === 'rod') post('level', `bought the ${d.name}.`);
      if (kind === 'tourney') score(d.board, id, this.myName(), d.cm, { meta: { f: d.fish.id } });
      if (kind === 'nook') { score('nook', id, this.myName(), Date.now(), { meta: { nook: d.nook, look: d.look, cabin: d.cabin, charm: d.charm } }); score('charm', id, this.myName(), d.charm); }
      if (kind === 'find') { if (d.first) score('finds', id, this.myName(), d.count); if (d.first && d.find.rarity >= 4) post('loot', `found a ${RARE[d.find.rarity]} ${d.find.name}!`); }
      if (kind === 'donateF' && d.count === d.total) post('boss', 'filled the museum\u2019s whole cabinet of curiosities!');
      if (kind === 'fam') score('famtank', id, this.myName(), d.ids.length, { meta: { ids: d.ids, gold: d.gold || [] } });
      if (kind === 'questN') score(d.board, id, this.myName(), d.n);
      if (kind === 'quest') post('act', `helped finish the family quest: ${d.text}!`);
      if (kind === 'bestie') post('level', `became best friends with ${d.who}. 💛`);
      if (kind === 'bigone') post('boss', d.n ? `landed THE BIG ONE (${d.cm} cm) with the family\u2019s help! 🐋` : `landed THE BIG ONE (${d.cm} cm)! 🐋`);
      if (kind === 'set') post('loot', `collected ${d.who}\u2019s whole ${d.set} gift set!`);
      if (kind === 'famLevel') post('act', `helped the family aquarium reach ${d.n} species. New on the island: ${d.what}!`);
      if (kind === 'derby') score(d.board, id, this.myName(), d.pts, { meta: { f: d.fish.id } });
      if (kind === 'tags') score('tags', id, this.myName(), Date.now(), { meta: { tags: d.tags, got: d.got } });
      if (kind === 'haul') post('act', `hauled the shared net with ${String(d.who).slice(0, 24)} during the ${d.fish} run! 🥅`);
      if (kind === 'derbyWin') post('boss', `won the fishing derby with ${d.pts} points!`);
      /* the economy stage: family projects, collector's seals, home steps */
      if (kind === 'proj') { score('proj', id, this.myName(), Math.max(0, Math.round(d.value) || 0), { meta: { g: d.g || {} } }); if (d.given != null) score('fund', id, this.myName(), Math.max(0, Math.round(d.given) || 0)); }
      if (kind === 'fund') score('fund', id, this.myName(), Math.max(0, Math.round(d.n) || 0));
      if (kind === 'projDone') post('act', `finished the ${String(d.name).slice(0, 40)} with the family!`);
      if (kind === 'seals') score('seals', id, this.myName(), Math.max(0, Math.round(d.n) || 0));
      if (kind === 'sealLine') post('level', `completed the ${String(d.name).slice(0, 40)} collection!`);
      if (kind === 'home') post('level', `added ${String(d.name).slice(0, 40)} to their home.`);
    },
    async board(board, limit = 20) { return (await Hub.board(GAME, board, false, limit)) || []; },
    /* the family's biggest of one species: { user_id, name, value } or null */
    async familyBest(fishId) { const rows = ((await Hub.board(GAME, 'biggest', false, 500)) || []).filter(x => x.hero_id === fishId); const b = rows[0]; return b ? { user_id: b.user_id, name: (b.profiles && b.profiles.display) || 'Family', value: Number(b.value) } : null; },
    async nooks() {
      const rows = (await Hub.board(GAME, 'nook', false, 50)) || [];
      return rows.map(r => { const m = r.meta || {}; return { user_id: r.user_id, name: (r.profiles && r.profiles.display) || r.hero, nook: m.nook || { tanks: m.tanks || [] }, look: m.look || null, cabin: m.cabin || null, charm: m.charm || 0 }; });
    },
    /* everyone's gifts to the family aquarium: [{ user_id, name, ids }] */
    async family() {
      const rows = (await Hub.board(GAME, 'famtank', false, 50)) || [];
      return rows.map(r => ({ user_id: r.user_id, name: (r.profiles && r.profiles.display) || r.hero, ids: (r.meta && r.meta.ids) || [], gold: (r.meta && r.meta.gold) || [] }));
    },
    /* everyone's gifts to the family projects (projects.js): [{ user_id, name, value, g: { projectId: { s: shells, i: { thingId: n } } } }], unchecked */
    async projRows() {
      const rows = (await Hub.board(GAME, 'proj', false, 50)) || [];
      return rows.map(r => ({ user_id: r.user_id, name: (r.profiles && r.profiles.display) || r.hero, value: Number(r.value) || 0, g: (r.meta && r.meta.g) || {} }));
    },
    /* "Given to the island": what each player gave to the old Island Fund plus project shells: [{ user_id, name, n }] */
    async fundRows() {
      const rows = (await Hub.board(GAME, 'fund', false, 50)) || [];
      return rows.map(r => ({ user_id: r.user_id, name: (r.profiles && r.profiles.display) || r.hero, n: Number(r.value) || 0 }));
    },
    /* collector's seals per player: [{ user_id, name, n }] */
    async sealRows() {
      const rows = (await Hub.board(GAME, 'seals', false, 50)) || [];
      return rows.map(r => ({ user_id: r.user_id, name: (r.profiles && r.profiles.display) || r.hero, n: Number(r.value) || 0 }));
    },
    /* everyone's tagged fish (kin.js): [{ user_id, name, tags, got }], unchecked: kin.js checks every field */
    async tagRows() {
      const rows = (await Hub.board(GAME, 'tags', false, 50)) || [];
      return rows.map(r => ({ user_id: r.user_id, name: (r.profiles && r.profiles.display) || r.hero, tags: (r.meta && r.meta.tags) || [], got: (r.meta && r.meta.got) || [] }));
    },
    /* if I topped last week's tourney, say so in the feed (once) */
    async tourneyCheck(week, fish) {
      if (!fish) return; const flag = GAME + '-tw-posted-' + week; if (localStorage.getItem(flag)) return;
      try { const rows = await this.board('tw-' + week, 1); if (rows[0] && rows[0].user_id === me().id) { localStorage.setItem(flag, '1'); post('boss', `won the weekly tourney with a ${rows[0].value} cm ${fish.name}!`); } } catch (e) {}
    },
    setStatus(s) { status = s; if (ready) beat(); },
    async beforeReload() { leaving = true; if (typeof window.writeSave === 'function') window.writeSave(); try { await push(); } finally { leaving = false; } },
    flush() { return push(); },
    async exit() { leaving = true; if (typeof window.writeSave === 'function') window.writeSave(); try { await push(); } catch (e) {} location.href = HUB_URL; }
  };
  function readLocal() { if (!KEY) return null; try { return JSON.parse(localStorage.getItem(KEY)); } catch (e) { return null; } }
  /* Hiding or leaving the page: write the newest save first, then send it, whatever order the scripts' handlers run in. */
  function hide() { try { if (typeof window.writeSave === 'function') window.writeSave(); } catch (e) {} push(); }
  addEventListener('visibilitychange', () => { if (document.hidden) hide(); });
  addEventListener('pagehide', () => { leaving = true; hide(); });
  addEventListener('pageshow', () => { leaving = false; });
})();
