'use strict';
/* ============ Nibble Nook · family chat (window.NNChat) ============
   The one chat of the game, everywhere. One component in three shapes:
     dock   laptops: bottom-left, three sizes (a one-line bar, a few lines, tall), remembered
     sheet  upright phones: hangs under the clock and the corner map, compact or full, never under the keyboard
     side   sideways phones: a panel down the right-hand side
   What people said comes first: each person has a colour and a small painted face of their character; arrivals, show-offs
   and other island news are thin quiet lines that fold together and can be hidden. Lines that arrive while the chat is
   closed show as a small note by the speech button (at most two, never during a fight, a dialog or a card) and as a count.

   Nothing here talks to a server: typed lines travel by NNNet.say (the hub's room.say), quick lines by the existing `say`
   event, and that is all (no "is typing", no "seen"). History lives on this device only: the last day, at most 200 lines,
   per player (localStorage), and the visit in hand survives a reload (sessionStorage).

   Everything from other players is untrusted: every string is cleaned and cut short, and is only ever put on the page as
   text (textContent), never as HTML. A player who floods is ignored beyond a few lines a second.

   game.js calls: init(X, { says, sayIt }), said(m), quick(id, name, text, me), people(kind, id, name), note(msg, act),
   toggle(), focus(), wanted(), settingsRow(), setting(key, button). See BUILD_API.md, "Chat". */
(function () {
  const KEEP = 200, DOM_MAX = 120, DAY = 864e5, GROUP_GAP = 5 * 60e3, TIME_GAP = 4 * 60e3, SYS_GAP = 10 * 60e3, MAXLEN = 90;
  /* eight name colours, each at least 4.7 : 1 on the chat's cream (checked), so colour is readable; the name is always written too */
  const COLS = ['#b23a2a', '#1d6f94', '#557a12', '#7a48b5', '#a8560f', '#14795a', '#b0327a', '#3a5fc0'];
  const BAD = /[\u0000-\u001f\u007f\u200b\u200c\u200e\u200f\u2028-\u202e\u2060-\u2069\ufeff]+/g;   /* control and direction-override marks (the joiner inside family emoji is kept) */
  let STACK = null, EMO = null; try { STACK = new RegExp('(\\p{M}{3})\\p{M}+', 'gu'); EMO = new RegExp('^(?:[\\p{Extended_Pictographic}\\p{Emoji_Modifier}\\u200d\\ufe0f\\u20e3]|[\\u{1F1E6}-\\u{1F1FF}]){1,8}$', 'u'); } catch (e) {}
  /* plain text, cut by whole characters: no control or direction-override marks, no towers of accents */
  function clean(t, n) { let s = String(t == null ? '' : t).replace(BAD, ' ').replace(/\s+/g, ' ').trim(); if (STACK) s = s.replace(STACK, '$1'); if (s.length > n) s = Array.from(s).slice(0, n).join(''); return s; }
  const isEmo = t => !!EMO && t.length <= 16 && EMO.test(t);
  /* somebody else's name: cleaned, never empty, and never "You" (that is what the plain game calls every player) */
  const nameOf = n => { const s = clean(n, 24); return !s || /^you$/i.test(s) ? 'Friend' : s; };

  let X = null, G = null, NET = null, opt = {}, pid = 'x', TOUCH = false, ready = false;
  let el = null, logEl = null, inEl = null, jumpEl = null, toastEl = null, quickEl = null, errEl = null, hereEl = null, prevEl = null;
  const L = [];   // every line kept: { t, k: 'say' | 'emo' | 'sys', id, n, x, me, sk: 'join' | 'leave' | 'note', act (memory only) }
  const S = { shape: 'dock', open: false, solo: false, auto: false, start: Date.now(), seen: 0, unread: 0, newAt: 0, below: 0, quick: false, kb: false };
  const UI = { d: 'mid', o: 'mid', p: 'mid', news: true, pop: true, q: {} };   // this device's choices
  const flood = new Map(); let noteFlood = [];

  /* ---------- storage ---------- */
  const get = (st, k, d) => { try { const v = JSON.parse(st.getItem(k)); return v == null ? d : v; } catch (e) { return d; } };
  const set = (st, k, v) => { try { st.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } };
  const kDay = () => 'nibblenook-chat-' + pid, kVisit = () => 'nibblenook-chat-visit-' + pid, kFace = () => 'nibblenook-chat-faces-' + pid;
  function saveUI() { set(localStorage, 'nibblenook-chat-ui', UI); }
  const pack = l => { const o = { t: l.t, k: l.k, x: l.x }; if (l.id) o.id = l.id; if (l.n) o.n = l.n; if (l.me) o.me = 1; if (l.sk) o.sk = l.sk; return o; };
  function unpack(o) { if (!o || typeof o !== 'object' || !isFinite(o.t) || !['say', 'emo', 'sys'].includes(o.k)) return null; const x = clean(o.x, 160); if (!x) return null;
    return { t: +o.t, k: o.k, x, id: typeof o.id === 'string' ? o.id.slice(0, 64) : '', n: clean(o.n, 24), me: o.me ? 1 : 0, sk: ['join', 'leave', 'here', 'note'].includes(o.sk) ? o.sk : o.k === 'sys' ? 'note' : '' }; }
  function persist() { const rows = L.slice(-KEEP).map(pack); set(localStorage, kDay(), rows); set(sessionStorage, kVisit(), { start: S.start, seen: S.seen, rows: rows.filter(r => r.t >= S.start) }); }
  function load() {
    const now = Date.now(), v = get(sessionStorage, kVisit(), null), day = get(localStorage, kDay(), []);
    if (v && isFinite(v.start) && v.start <= now && now - v.start < DAY) { S.start = +v.start; S.seen = isFinite(v.seen) ? +v.seen : 0; } else { S.start = now; S.seen = now; }
    const seenKey = new Set(), rows = [];
    for (const o of [].concat(Array.isArray(day) ? day : [], v && Array.isArray(v.rows) ? v.rows : [])) { const l = unpack(o); if (!l || now - l.t > DAY || l.t > now + 6e4) continue; const key = l.t + '|' + l.id + '|' + l.x; if (seenKey.has(key)) continue; seenKey.add(key); rows.push(l); }
    rows.sort((a, b) => a.t - b.t); L.length = 0; for (const l of rows.slice(-KEEP)) L.push(l);
    S.unread = L.filter(l => l.k !== 'sys' && !l.me && l.t > S.seen && l.t >= S.start).length; talk = L.some(speech);
  }

  /* ---------- who is who: a colour and a face each ---------- */
  let colMap = null;
  function hash(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  /* the colour is the player id's own (a hash), moved along only if someone this device has already met wears it; remembered */
  function colOf(id) {
    if (!colMap) { colMap = get(localStorage, 'nibblenook-chat-cols', {}); if (!colMap || typeof colMap !== 'object') colMap = {}; }
    let i = colMap[id]; if (Number.isInteger(i) && i >= 0 && i < COLS.length) return COLS[i];
    const used = new Set(Object.values(colMap)); i = hash(String(id)) % COLS.length; for (let n = 0; n < COLS.length && used.has(i); n++) i = (i + 1) % COLS.length;
    const ids = Object.keys(colMap); if (ids.length > 40) delete colMap[ids[0]]; colMap[id] = i; set(localStorage, 'nibblenook-chat-cols', colMap); return COLS[i];
  }
  /* Faces: a small picture of the person's real character, drawn once with the game's own renderer into an off-screen
     picture (the way the Tailor pictures clothes: no second 3D context), kept as a 72 px image per player and drawn again
     only when their look changes. Until it is ready, and whenever it cannot be made, a coloured initial stands in. */
  let faces = null, faceQ = [], faceT = 0, rs = null, rc = null, rt = null, buf = null, LUT = null;
  function faceStore() { if (!faces) { faces = get(localStorage, kFace(), {}); if (!faces || typeof faces !== 'object') faces = {}; for (const k in faces) if (!faces[k] || typeof faces[k].u !== 'string' || faces[k].u.indexOf('data:image/png') !== 0) delete faces[k]; } return faces; }
  const peerOf = id => { try { return NET && NET.peers().get(id) || null; } catch (e) { return null; } };
  const lookKey = p => JSON.stringify(p && p.pal || 0);
  function faceOf(id) { const f = faceStore()[id], p = peerOf(id); if (p && (!f || f.k !== lookKey(p))) faceAsk(id); return f ? f.u : ''; }
  function faceAsk(id) { if (!faceQ.includes(id)) faceQ.push(id); if (!faceT) faceT = setTimeout(faceRun, 120); }
  function faceRun() {
    faceT = 0; const id = faceQ.shift(); if (id === undefined) return; const p = peerOf(id);
    if (p && G && G.started && !document.hidden) { let u = ''; try { u = faceDraw(id, p.pal); } catch (e) { u = ''; }
      if (u) { const F = faceStore(); F[id] = { k: lookKey(p), u, at: Date.now() }; const ids = Object.keys(F); if (ids.length > 8) { ids.sort((a, b) => (F[a].at || 0) - (F[b].at || 0)); delete F[ids[0]]; } set(localStorage, kFace(), F);
        for (const root of [el, toastEl]) if (root) root.querySelectorAll('.ncFace').forEach(n => { if (n.dataset.id === id) facePaint(n, id); }); } }
    if (faceQ.length) faceT = setTimeout(faceRun, 160);
  }
  function faceDraw(id, pal) {
    const T = window.THREE, R = X.R, A = X.A; if (!T || !R || !A || R.getContext().isContextLost()) return '';
    if (!rs) { rs = new T.Scene(); rs.add(new T.HemisphereLight('#fff6e6', '#8a6a50', 2.6)); const dl = new T.DirectionalLight('#ffffff', 1.8); dl.position.set(3, 6, 5); rs.add(dl); rc = new T.PerspectiveCamera(30, 1, .1, 100);
      LUT = new Uint8ClampedArray(256); for (let i = 0; i < 256; i++) { const c = i / 255; LUT[i] = Math.round(255 * (c <= .0031308 ? c * 12.92 : 1.055 * Math.pow(c, 1 / 2.4) - .055)); } }
    const W = 144, g = A.avatar(A.paletteFor(id, pal)); if (g.userData.pole) g.userData.pole.visible = false; g.rotation.y = .38; rs.add(g); let out = '';
    try {
      if (!rt) { rt = new T.WebGLRenderTarget(W, W); buf = new Uint8Array(W * W * 4); }
      const ty = 1.98, dist = .86 / Math.tan(.26) * 1.04; rc.position.set(dist * .16, ty + dist * .1, dist); rc.lookAt(0, ty, 0); rc.updateProjectionMatrix();
      const prev = R.getRenderTarget(), col = R.getClearColor(new T.Color()), al = R.getClearAlpha();
      try { R.setRenderTarget(rt); R.setClearColor(0x000000, 0); R.clear(); R.render(rs, rc); R.readRenderTargetPixels(rt, 0, 0, W, W, buf); } finally { R.setRenderTarget(prev); R.setClearColor(col, al); }
      const big = document.createElement('canvas'); big.width = big.height = W; const bg = big.getContext('2d'), im = bg.createImageData(W, W), D = im.data; let seen = 0;
      for (let y = 0; y < W; y++) { const src = (W - 1 - y) * W * 4, dst = y * W * 4; for (let x = 0; x < W * 4; x += 4) { D[dst + x] = LUT[buf[src + x]]; D[dst + x + 1] = LUT[buf[src + x + 1]]; D[dst + x + 2] = LUT[buf[src + x + 2]]; if ((D[dst + x + 3] = buf[src + x + 3]) > 8) seen++; } }
      if (seen > W * W * .06) { bg.putImageData(im, 0, 0); const c = document.createElement('canvas'); c.width = c.height = 72; const cg = c.getContext('2d'); cg.imageSmoothingQuality = 'high'; cg.drawImage(big, 0, 0, 72, 72); out = c.toDataURL('image/png'); c.width = c.height = big.width = big.height = 1; }   /* a blank picture is never kept */
    } finally { rs.remove(g); A.free(g); }
    return out;
  }
  function facePaint(node, id, name) { const u = faceStore()[id] ? faceStore()[id].u : ''; if (name) node.dataset.n = name; node.textContent = '';
    if (u) { const im = document.createElement('img'); im.alt = ''; im.width = im.height = 36; im.src = u; node.appendChild(im); node.classList.add('pic'); } else { node.classList.remove('pic'); node.textContent = (Array.from(node.dataset.n || '?')[0] || '?').toUpperCase(); } }
  function faceNode(id, name) { const n = document.createElement('span'); n.className = 'ncFace'; n.dataset.id = id; n.style.setProperty('--c', colOf(id)); n.setAttribute('aria-hidden', 'true'); faceOf(id); facePaint(n, id, name); return n; }

  /* ---------- small helpers ---------- */
  const mk = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };
  const others = () => { try { return NET ? NET.countAll() : 0; } catch (e) { return 0; } };
  const canChat = () => !!(NET && NET.live && NET.live());
  const speech = l => l.k !== 'sys';
  let talk = false; const hasTalk = () => talk;   /* is there anything said to read back? Kept as a flag: the speech button asks every frame */
  const reduce = () => { try { return matchMedia('(prefers-reduced-motion:reduce)').matches; } catch (e) { return false; } };
  const quietIsle = () => document.body.classList.contains('quiet');
  function when(t) { const d = Date.now() - t; if (d < 60e3) return 'just now'; if (d < 3600e3) return Math.floor(d / 60e3) + ' min'; const D = new Date(t); let s = ''; try { s = D.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }); } catch (e) { s = D.getHours() + ':' + String(D.getMinutes()).padStart(2, '0'); } return D.toDateString() === new Date().toDateString() ? s : 'yesterday ' + s; }
  const names = a => a.length === 1 ? a[0] : a.length === 2 ? a[0] + ' and ' + a[1] : a[0] + ' and ' + (a.length - 1) + ' others';

  /* ---------- the shape it takes ---------- */
  function shapeNow() { return !TOUCH && innerWidth >= 560 ? 'dock' : innerWidth > innerHeight && innerHeight <= 500 ? 'side' : 'sheet'; }
  /* the dock's size as shown: alone on the island it folds to its bar by itself (your own choice is kept for company) */
  const dockSize = () => !others() && !S.solo ? 'bar' : UI.d;
  const dockOn = () => ready && G.started && canChat() && (others() > 0 || hasTalk());
  const openSize = () => UI.d !== 'bar' ? UI.d : UI.o === 'tall' ? 'tall' : 'mid';
  const seeable = () => !!(el && el.getClientRects().length);
  /* is the list of lines on screen to be read? */
  function showing() { if (!el || !ready) return false; if (S.shape === 'dock') return dockOn() && dockSize() !== 'bar' && seeable(); return S.open && seeable(); }
  const atBottom = () => logEl.scrollHeight - logEl.scrollTop - logEl.clientHeight < 30;
  const toBottom = () => { logEl.scrollTop = logEl.scrollHeight; S.below = 0; jump(); };

  /* ---------- building the page piece ---------- */
  function build() {
    el = mk('section', 'nc'); el.id = 'nnChat'; el.setAttribute('aria-label', 'Family chat');
    el.innerHTML = '<div class="ncGrip" role="button" tabindex="0" aria-label="Make the chat bigger or smaller"><i></i></div>' +
      '<header class="ncHead"><button type="button" class="ncTitle" aria-label="Family chat"><span class="ncIcon" aria-hidden="true">💬</span><b>Family chat</b><span class="ncPrev"></span><i class="ncN" hidden></i></button><span class="ncHere"></span>' +
      '<button type="button" class="ncBtn ncNews" title="Island news in the chat"><svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M12 3a6 6 0 0 0-6 6v3.6L4.2 16a1 1 0 0 0 .9 1.5h13.800a1 1 0 0 0 .9-1.500L18 12.600V9a6 6 0 0 0-6-6zM9.500 19a2.600 2.600 0 0 0 5 0z" fill="currentColor"/></svg></button>' +
      '<button type="button" class="ncBtn ncSize"><svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M6 14l6-6 6 6" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg></button>' +
      '<button type="button" class="ncBtn ncShut"><svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path class="ncMinus" d="M6 12h12" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"/><path class="ncCross" d="M7 7l10 10M17 7L7 17" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"/></svg></button></header>' +
      '<div class="ncBody"><div class="ncLog" role="log" aria-live="polite" aria-label="What was said" tabindex="0"></div><button type="button" class="ncJump" hidden></button></div>' +
      '<div class="ncQuick" hidden></div><div class="ncErr" role="alert"></div>' +
      '<form class="ncForm" autocomplete="off"><button type="button" class="ncQ" aria-label="Quick lines and emotes" aria-expanded="false">😊</button><label class="ncField"><input class="ncIn" type="text" maxlength="' + MAXLEN + '" enterkeyhint="send" autocomplete="off" autocapitalize="sentences" aria-label="Say something to family"><span class="ncLeft" aria-hidden="true"></span></label>' +
      '<span class="ncAlone"></span><button type="submit" class="ncSend" aria-label="Send"><svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M4 12l15-7-5 15-3-6z" fill="currentColor" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg></button></form>';
    const q = s => el.querySelector(s); logEl = q('.ncLog'); inEl = q('.ncIn'); jumpEl = q('.ncJump'); quickEl = q('.ncQuick'); errEl = q('.ncErr'); hereEl = q('.ncHere'); prevEl = q('.ncPrev');
    toastEl = mk('div'); toastEl.id = 'nnChatToasts';
    document.body.appendChild(el); document.body.appendChild(toastEl);
    /* nothing typed or tapped in the chat ever reaches the game underneath */
    for (const k of ['pointerdown', 'pointermove', 'pointerup', 'touchstart', 'touchmove', 'mousedown', 'wheel', 'click', 'dblclick', 'keydown', 'keyup', 'contextmenu']) { el.addEventListener(k, ev => ev.stopPropagation()); toastEl.addEventListener(k, ev => ev.stopPropagation()); }
    q('.ncTitle').onclick = () => { if (S.shape === 'dock' && dockSize() === 'bar') dockSet(openSize(), true); else if (S.shape === 'sheet') sizeFlip(); };
    q('.ncNews').onclick = () => { UI.news = !UI.news; saveUI(); chrome(); render(); toBottom(); };
    q('.ncSize').onclick = sizeFlip;
    q('.ncShut').onclick = () => { if (S.shape === 'dock') dockSet('bar'); else close(); };
    jumpEl.onclick = () => { toBottom(); seenAll(); };
    logEl.addEventListener('scroll', () => { if (atBottom()) { if (S.below) { S.below = 0; jump(); } if (showing()) seenAll(); } else jump(); }, { passive: true });
    logEl.addEventListener('click', ev => { const b = ev.target.closest('button'); if (!b) return; if (b.classList.contains('ncLook') && b._go) { try { if (S.shape !== 'dock') close(); b._go(); } catch (e) { console.error(e); } } else if (b.classList.contains('ncMore')) { const blk = b.closest('.ncSys'); if (blk) { blk.classList.add('all'); b.remove(); } } });
    q('.ncQ').onclick = () => quickShow(!S.quick);
    quickEl.onclick = ev => { const b = ev.target.closest('[data-q]'); if (!b || quickEl.classList.contains('wait')) return; const t = b.dataset.q; UI.q[t] = (UI.q[t] || 0) + 1; saveUI(); quickEl.classList.add('wait'); setTimeout(() => quickEl.classList.remove('wait'), 700);
      try { if (opt.sayIt) opt.sayIt(t); } catch (e) { console.error(e); } quickShow(false); if (!TOUCH && others()) inEl.focus(); };
    q('.ncForm').onsubmit = ev => { ev.preventDefault(); send(); };
    inEl.addEventListener('input', () => { errEl.textContent = ''; left(); });
    inEl.addEventListener('keydown', ev => { if (ev.key === 'Escape') { ev.preventDefault(); inEl.blur(); if (S.shape !== 'dock') close(); else if (S.auto && !inEl.value) dockSet('bar'); } });
    inEl.addEventListener('focus', () => { S.kb = TOUCH; el.classList.add('typing'); if (S.quick) quickShow(false); place(); setTimeout(place, 320); });
    inEl.addEventListener('blur', () => { S.kb = false; el.classList.remove('typing'); place(); setTimeout(() => { try { if (window.scrollY) window.scrollTo(0, 0); } catch (e) {} place(); }, 120); });
    el.addEventListener('keydown', ev => { if (ev.key === 'Escape' && ev.target !== inEl) { if (S.quick) quickShow(false); else if (S.shape !== 'dock') close(); else if (document.activeElement && el.contains(document.activeElement)) document.activeElement.blur(); } });
    grip(q('.ncGrip'));
    addEventListener('resize', () => { reshape(); place(); });
    if (window.visualViewport) for (const k of ['resize', 'scroll']) visualViewport.addEventListener(k, () => { if (S.open || S.kb) place(); });
    document.addEventListener('visibilitychange', () => { if (!document.hidden) tick(); });
  }
  /* the grip: a tap steps the size, a drag up or down picks it */
  function grip(g) {
    let d = null; const order = () => S.shape === 'dock' ? ['bar', 'mid', 'tall'] : ['mid', 'tall'];
    const cur = () => S.shape === 'dock' ? dockSize() : UI.p, put = v => { if (S.shape === 'dock') dockSet(v, false, true); else { UI.p = v; saveUI(); chrome(); place(); } };
    g.addEventListener('pointerdown', ev => { d = { y: ev.clientY, moved: false, from: order().indexOf(cur()) }; try { g.setPointerCapture(ev.pointerId); } catch (e) {} ev.preventDefault(); });
    g.addEventListener('pointermove', ev => { if (!d) return; const dy = (ev.clientY - d.y) * (S.shape === 'dock' ? -1 : 1), o = order(); if (Math.abs(dy) < 22) return; d.moved = true; const want = Math.max(0, Math.min(o.length - 1, d.from + Math.round(dy / 70) + (dy > 0 ? 1 : -1) * (Math.abs(dy) < 70 ? 1 : 0))); if (o[want] !== cur()) put(o[want]); });
    const up = () => { if (d && !d.moved) sizeFlip(); d = null; }; g.addEventListener('pointerup', up); g.addEventListener('pointercancel', () => { d = null; });
    g.addEventListener('keydown', ev => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); sizeFlip(); } });
  }
  function sizeFlip() { if (S.shape === 'dock') dockSet(dockSize() === 'tall' ? 'mid' : 'tall', false, true); else if (S.shape === 'sheet') { UI.p = UI.p === 'tall' ? 'mid' : 'tall'; saveUI(); chrome(); place(); } }
  function dockSet(size, focus, keep) {
    const was = dockSize(); S.auto = false;
    if (size === 'bar') { S.solo = false; if (others()) UI.d = 'bar'; } else { if (!others()) S.solo = true; UI.d = UI.o = size; }   /* alone, folding it away does not change what you chose for company */
    saveUI(); if (size === 'bar') { if (el.contains(document.activeElement)) document.activeElement.blur(); shut(); }
    chrome(); if (was === 'bar' && size !== 'bar') opened(); else if (was !== 'bar' && size !== 'bar' && keep) { const low = atBottom(); requestAnimationFrame(() => { if (low) toBottom(); }); setTimeout(() => { if (low) toBottom(); }, 260); }
    if (focus && others()) inEl.focus();
  }

  /* ---------- drawing the lines ---------- */
  let tail = null, domN = 0, lastTimeT = 0, dirty = false, pinN = 0;
  function divider(text, cls) { const d = mk('div', 'ncDiv' + (cls ? ' ' + cls : '')); d.appendChild(mk('span', '', text)); logEl.appendChild(d); tail = null; return d; }
  function render() {
    if (!logEl) return; logEl.textContent = ''; tail = null; domN = 0; lastTimeT = 0; dirty = false;
    const list = (UI.news ? L : L.filter(speech)).slice(-DOM_MAX); let old = false, visit = false, fresh = false;
    for (const l of list) {
      if (l.t < S.start && !old) { old = true; divider(new Date(l.t).toDateString() === new Date().toDateString() ? 'Earlier today' : 'Yesterday', 'day'); }
      if (l.t >= S.start && old && !visit) { visit = true; divider('This visit', 'day'); }
      if (S.newAt && !fresh && l.t >= S.newAt && speech(l) && !l.me) { fresh = true; divider('New', 'new'); }
      draw(l, false);
    }
    if (!list.length) { const e = mk('div', 'ncEmpty'); e.appendChild(mk('b', '', others() ? 'Say hello!' : 'All quiet on the island')); e.appendChild(mk('span', '', others() ? 'What you say shows over your head too.' : 'When family are here, what you say to each other is kept here for the day.')); logEl.appendChild(e); }
  }
  function draw(l, anim, live) {
    if (!UI.news && !speech(l)) return; const emp = logEl.querySelector('.ncEmpty'); if (emp) emp.remove();
    if (!speech(l)) { if (!tail || tail.kind !== 'sys' || l.t - tail.last > SYS_GAP) { const b = mk('div', 'ncSys' + (anim ? ' in' : '')); logEl.appendChild(b); tail = { kind: 'sys', el: b, lines: [], last: l.t }; domN++; } tail.lines.push(l); tail.last = l.t; sysFill(tail); return; }
    const key = l.me ? '\u0000me' : l.id;
    if (!l.me && live) faceOf(l.id);   /* a live line: if their look has changed since the face was drawn, it is drawn again */
    if (!tail || tail.kind !== 'g' || tail.key !== key || l.t - tail.last > GROUP_GAP || tail.n !== l.n) {
      const g = mk('div', 'ncG' + (l.me ? ' me' : '')), body = mk('div', 'ncGB'), who = mk('div', 'ncWho'), showT = !lastTimeT || l.t - lastTimeT > TIME_GAP;
      if (!l.me) { g.appendChild(faceNode(l.id, l.n)); const b = mk('b', '', l.n || 'Friend'); b.style.color = colOf(l.id); who.appendChild(b); }
      if (showT) { const tm = mk('time', '', when(l.t)); tm.dataset.t = l.t; who.appendChild(tm); lastTimeT = l.t; }
      if (who.childNodes.length) body.appendChild(who); g.appendChild(body); logEl.appendChild(g); tail = { kind: 'g', key, n: l.n, el: body, last: l.t };
    }
    const emo = l.k === 'emo' || isEmo(l.x), m = mk('div', 'ncM' + (emo ? ' emo' : '') + (anim ? ' in' : ''), l.x); m.dir = 'auto'; tail.el.appendChild(m); tail.last = l.t; domN++;
  }
  /* a run of island news folded into one quiet block: who came and went in one sentence each, then the latest notes */
  function sysFill(b) {
    const came = new Map(), notes = []; const here = []; for (const l of b.lines) { if (l.sk === 'here') { if (!here.includes(l.n)) here.push(l.n || 'Someone'); } else if (l.sk === 'join' || l.sk === 'leave') { const k = l.id || l.n, o = came.get(k) || { n: l.n, s: '' }; o.n = l.n || o.n; o.s += l.sk === 'join' ? 'j' : 'l'; came.set(k, o); } else notes.push(l); }
    const by = { in: [], out: [], both: [], back: [] }; for (const o of came.values()) { const first = o.s[0], last = o.s[o.s.length - 1]; (o.s.length === 1 ? (first === 'j' ? by.in : by.out) : last === 'j' ? (first === 'j' ? by.in : by.back) : first === 'j' ? by.both : by.out).push(o.n || 'Someone'); }
    b.el.textContent = ''; const row = (text, act, extra) => { const r = mk('div', 'ncS' + (extra ? ' ' + extra : '')); r.appendChild(mk('span', '', text)); if (act && typeof act.go === 'function') { const k = mk('button', 'ncLook', clean(act.label, 12) || 'Look'); k.type = 'button'; k._go = act.go; r.appendChild(k); } b.el.appendChild(r); };
    if (here.length) row(names(here) + (here.length > 1 ? ' are' : ' is') + ' here'); if (by.in.length) row(names(by.in) + ' arrived'); if (by.back.length) row(names(by.back) + ' came back'); if (by.both.length) row(names(by.both) + ' came and went'); if (by.out.length) row(names(by.out) + ' headed home');
    const open = b.el.classList.contains('all'), hid = Math.max(0, notes.length - 3); if (hid && !open) { const m = mk('button', 'ncMore', '+' + hid + ' earlier'); m.type = 'button'; b.el.appendChild(m); }
    notes.forEach((l, i) => row(l.x, l.act, i < hid ? 'old' : ''));
  }
  function jump() { const up = !atBottom(); jumpEl.hidden = !up; if (up) jumpEl.textContent = S.below ? '↓ ' + S.below + ' new' : '↓ Latest'; }
  function times() { if (!logEl) return; logEl.querySelectorAll('time[data-t]').forEach(n => { const s = when(+n.dataset.t); if (n.textContent !== s) n.textContent = s; }); }

  /* ---------- lines coming in ---------- */
  function add(l) {
    const now = Date.now(); l.t = L.length && now <= L[L.length - 1].t ? L[L.length - 1].t + 1 : now; L.push(l); if (L.length > KEEP) L.splice(0, L.length - KEEP); if (speech(l)) talk = true;
    const sp = speech(l), vis = showing(), low = vis && atBottom();
    if (el) { if (vis) { draw(l, !reduce(), true); if (domN > DOM_MAX + 24 && low) { render(); toBottom(); } } else dirty = true; }
    if (vis && (low || l.me)) toBottom(); else if (vis && sp) { S.below++; jump(); }
    if (sp && !l.me) { if (vis && low && !document.hidden) S.seen = l.t; else { S.unread++; if (!vis) toastAdd(l); } }
    if (l.me) { S.seen = l.t; }
    persist(); chrome();
  }
  function seenAll() { if (!L.length) return; const t = L[L.length - 1].t; if (S.seen >= t && !S.unread) return; S.seen = t; S.unread = 0; S.below = 0; toastEl.textContent = ''; TQ.length = 0; S.toasting = false; persist(); chrome(); jump(); }
  function guard(id) { const now = Date.now(), f = (flood.get(id) || []).filter(x => now - x < 4000); if (f.length >= 5) { flood.set(id, f); return false; } f.push(now); flood.set(id, f); if (flood.size > 40) flood.delete(flood.keys().next().value); return true; }

  /* ---------- notes for lines that arrive while the chat is closed ---------- */
  const TQ = [];
  /* is the player's attention somewhere a note must not land? */
  function busy() { const B = document.body.classList;
    if (!G || !G.started || document.hidden) return true; if (G.fish || G.aim || G.helpBig || G.guide || G.deco || G.view || G.photo || G.fb || G.showing) return true;
    for (const c of ['tpool', 'closeup', 'skyview', 'viewing', 'photo', 'deco', 'snk', 'looking', 'mapbig', 'bite']) if (B.contains(c)) return true;
    try { return !!X.uiOpen(); } catch (e) { return false; } }
  const popsOn = () => UI.pop && !quietIsle();
  function toastAdd(l) { if (!popsOn()) return; TQ.push(l); while (TQ.length > 2) TQ.shift(); toastPump(); }
  function toastPump() {
    if (!TQ.length || !toastEl) return; if (showing()) { TQ.length = 0; return; } if (busy()) return;   /* it waits: tick() tries again */
    while (TQ.length) { const l = TQ.shift(); if (Date.now() - l.t > 45e3) continue; toastShow(l); }
  }
  function toastShow(l) {
    while (toastEl.children.length >= 2) toastEl.firstChild.remove(); toastPlace();
    const b = mk('button', 'ncToast'); b.type = 'button'; b.setAttribute('aria-label', 'Open the chat to reply'); b.appendChild(faceNode(l.id, l.n));
    const tx = mk('span', 'ncTT'), nm = mk('b', '', l.n || 'Friend'); nm.style.color = colOf(l.id); tx.appendChild(nm); const body = mk('span', isEmo(l.x) ? 'emo' : '', l.x); body.dir = 'auto'; tx.appendChild(body); b.appendChild(tx);
    b.onclick = () => { openReply(); }; toastEl.appendChild(b); requestAnimationFrame(() => b.classList.add('on'));
    const ms = Math.min(7000, 4200 + l.x.length * 40); setTimeout(() => { b.classList.remove('on'); setTimeout(() => { b.remove(); if (!toastEl.children.length && S.toasting) { S.toasting = false; chrome(); } }, 320); }, ms);
    if (!S.toasting) { S.toasting = true; chrome(); }   /* the folded dock drops its one-line preview while the note above it says the same */
  }
  /* phones: just above the speech button; laptops: just above the folded dock */
  function toastPlace() {
    const st = toastEl.style; st.left = st.right = st.top = st.bottom = ''; toastEl.className = S.shape === 'dock' ? 'dock' : 'phone';
    if (S.shape === 'dock') return; const b = document.getElementById('bSay'), r = b && b.getClientRects().length ? b.getBoundingClientRect() : null;
    if (r) { st.bottom = Math.round(innerHeight - r.top + 10) + 'px'; if (r.left + r.width / 2 > innerWidth / 2) st.right = Math.max(8, Math.round(innerWidth - r.right - 4)) + 'px'; else st.left = Math.max(8, Math.round(r.left - 4)) + 'px'; }
  }

  /* ---------- opening, closing, where it sits ---------- */
  function opened() { S.newAt = 0; if (S.unread) { const f = L.find(l => speech(l) && !l.me && l.t > S.seen); S.newAt = f ? f.t : 0; } render(); toastEl.textContent = ''; TQ.length = 0;
    const go = () => { const nd = logEl.querySelector('.ncDiv.new'); pinN++; if (nd && logEl.scrollHeight - nd.offsetTop > logEl.clientHeight) logEl.scrollTop = Math.max(0, nd.offsetTop - 6); else logEl.scrollTop = logEl.scrollHeight; jump(); if (atBottom()) seenAll(); else { S.unread = 0; chrome(); } };
    go(); requestAnimationFrame(go); here(); times(); }
  function shut() { S.newAt = 0; quickShow(false); errEl.textContent = ''; }
  function open(focus) { if (!ready || !el || !canChat()) return false; if (S.shape === 'dock') { if (!dockOn()) return false; if (dockSize() === 'bar') dockSet(openSize(), focus); else if (focus && others()) inEl.focus(); return true; }
    if (!S.open) { S.open = true; chrome(); place(); opened(); el.classList.add('on'); place(); } if (focus && others()) { try { inEl.focus({ preventScroll: true }); } catch (e) { inEl.focus(); } } return true; }
  function close() { if (S.shape === 'dock') { dockSet('bar'); return; } if (!S.open) return; S.open = false; if (el.contains(document.activeElement)) document.activeElement.blur(); el.classList.remove('on'); shut(); seenAll(); chrome(); }
  function openReply() { open(true); }
  function reshape() { const s = shapeNow(); if (s === S.shape) return; const was = S.shape; S.shape = s; if ((was === 'dock') !== (s === 'dock')) { S.open = false; el.classList.remove('on'); render(); } chrome(); }
  /* classes, labels, counts: everything that is not the lines themselves */
  function chrome() {
    if (!el) return; const dock = S.shape === 'dock', size = dock ? dockSize() : S.shape === 'side' ? 'tall' : UI.p, n = others(), alone = !n;
    el.className = 'nc nc-' + S.shape + ' sz-' + size + (dock ? (dockOn() ? ' on' : '') : S.open ? ' on' : '') + (alone ? ' alone' : '') + (UI.news ? '' : ' nonews') + (S.kb ? ' typing' : '') + (el.classList.contains('kb') ? ' kb' : '') + (el.classList.contains('tiny') ? ' tiny' : '') + (el.classList.contains('nolog') ? ' nolog' : '') + (S.quick ? ' quick' : '') + (S.toasting ? ' toasting' : '');
    const nb = el.querySelector('.ncNews'); nb.setAttribute('aria-pressed', UI.news ? 'true' : 'false'); nb.setAttribute('aria-label', UI.news ? 'Island news is shown in the chat. Hide it' : 'Island news is hidden from the chat. Show it');
    const sz = el.querySelector('.ncSize'); sz.setAttribute('aria-label', size === 'tall' ? 'Make the chat smaller' : 'Make the chat taller'); sz.title = size === 'tall' ? 'Smaller' : 'Taller';
    const sh = el.querySelector('.ncShut'); sh.setAttribute('aria-label', dock ? 'Fold the chat away' : 'Close the chat'); sh.title = dock ? 'Fold away' : 'Close';
    el.querySelector('.ncTitle').setAttribute('aria-label', dock && size === 'bar' ? 'Family chat' + (S.unread ? ', ' + S.unread + ' new' : '') + '. Open' : 'Family chat');
    inEl.placeholder = TOUCH ? 'Say something' : 'Say something\u2026  (Enter)'; inEl.disabled = alone;
    el.querySelector('.ncAlone').textContent = alone ? 'Nobody else is on the island just now.' : '';
    const nn = el.querySelector('.ncN'); nn.hidden = !S.unread; nn.textContent = S.unread > 9 ? '9+' : String(S.unread || '');
    if (dock && size === 'bar') { const last = [...L].reverse().find(speech); prevEl.textContent = ''; if (last) { const b = mk('b', '', (last.me ? 'You' : last.n || 'Friend') + ': '); if (!last.me) b.style.color = colOf(last.id); prevEl.appendChild(b); prevEl.appendChild(document.createTextNode(last.x)); } } else prevEl.textContent = '';
    const bs = document.getElementById('bSay'); if (bs) { const shown = S.unread && !showing(); if (shown) bs.dataset.n = S.unread > 9 ? '9+' : String(S.unread); else delete bs.dataset.n; bs.setAttribute('aria-label', shown ? 'Family chat, ' + S.unread + ' new' : 'Family chat'); bs.setAttribute('aria-expanded', showing() ? 'true' : 'false'); }
  }
  function here() { if (!hereEl) return; hereEl.textContent = ''; let list = []; try { list = [...NET.peers().values()]; } catch (e) {} const who = list.map(p => nameOf(p.name));
    for (const p of list.slice(0, 4)) { const f = faceNode(p.id, nameOf(p.name)); if (p.away) f.classList.add('away'); f.title = nameOf(p.name) + (p.away ? ' (stepped away)' : ''); hereEl.appendChild(f); }
    if (list.length > 4) hereEl.appendChild(mk('span', 'ncPlus', '+' + (list.length - 4))); hereEl.setAttribute('aria-label', who.length ? 'On the island: ' + who.join(', ') : ''); }
  /* Phones: the sheet hangs under the clock and the corner map and stops above the action buttons; with the keyboard up it
     ends above the keyboard (visualViewport), and if the browser does not say where the keyboard is, a safe guess is used. */
  function place() {
    if (!el || S.shape === 'dock') { if (el) { el.style.cssText = ''; el.classList.remove('kb', 'tiny', 'nolog'); } return; }
    const vv = window.visualViewport, H = innerHeight, W = innerWidth, side = S.shape === 'side', rect = id => { const n = document.getElementById(id); return n && n.getClientRects().length ? n.getBoundingClientRect() : null; };
    let vb = vv ? vv.offsetTop + vv.height : H, vt = vv ? vv.offsetTop : 0; const kb = S.kb && TOUCH;
    if (kb && vb > H - 90) vb = Math.round(H * (side ? .42 : .55));   /* no word from the browser about the keyboard: assume a tall one */
    const mini = rect('mini'), clock = rect('clock'), menu = rect('bMenu'); let acts = H - 120; { const a = document.getElementById('acts'); if (a) for (const c of a.children) if (c.getClientRects().length) acts = Math.min(acts, c.getBoundingClientRect().top); }   /* the top of the highest action button */
    let top, bottom;
    if (side) { top = Math.max(menu ? menu.bottom + 6 : 52, vt + 4); bottom = kb ? vb - 4 : H - 8; if (kb && bottom - top < 150) top = vt + 4; }
    else { top = Math.max(vt + 4, (mini ? mini.bottom : clock ? clock.bottom : 48) + 10); bottom = kb ? vb - 6 : Math.min(vb - 8, acts - 12); if (bottom - top < 150) top = Math.max(vt + 4, bottom - 150); }
    const avail = Math.max(kb ? 58 : 96, Math.round(bottom - top)), tiny = kb && avail < 170;
    el.classList.toggle('kb', kb); el.classList.toggle('tiny', tiny); el.classList.toggle('nolog', tiny && avail < 82);
    el.style.top = Math.round(top) + 'px'; el.style.setProperty('--nc-h', avail + 'px');
    /* the list's own height: what is left once the fixed rows have theirs */
    let fixed = 0; for (const c of el.children) if (!c.classList.contains('ncBody') && c.getClientRects().length) fixed += c.offsetHeight; fixed += 6;
    const room = Math.max(tiny ? 0 : 44, avail - fixed), want = side || UI.p === 'tall' ? room : Math.min(room, S.quick ? 56 : H >= 760 ? 124 : 92), low = atBottom();
    el.style.setProperty('--nc-log', Math.round(want) + 'px'); if (low) { const my = ++pinN; toBottom(); setTimeout(() => { if (my === pinN && S.open && !S.below) logEl.scrollTop = logEl.scrollHeight; }, 240); }   /* stay at the newest line while the height eases */
  }

  /* ---------- typing and quick lines ---------- */
  function left() { const n = MAXLEN - Array.from(inEl.value).length, sp = el.querySelector('.ncLeft'); sp.textContent = n <= 20 ? String(Math.max(0, n)) : ''; sp.classList.toggle('low', n <= 5); }
  function send() {
    const t = clean(inEl.value, MAXLEN); if (!t) { if (!TOUCH) { inEl.blur(); if (S.auto) dockSet('bar'); } return; }
    if (!others()) { errEl.textContent = 'Nobody else is on the island just now, so that was not sent.'; return; }
    let ok = false; try { ok = NET.say(t) === true; } catch (e) { ok = false; }
    if (ok) { inEl.value = ''; errEl.textContent = ''; left(); S.auto = false; } else errEl.textContent = 'That did not send. Your words are still here: try again in a moment.';
    if (S.shape !== 'dock') place();
  }
  function quickShow(on) {
    S.quick = !!on; if (!quickEl) return; const qb = el.querySelector('.ncQ'); qb.setAttribute('aria-expanded', on ? 'true' : 'false');
    if (on) { const says = (opt.says || []).map(String), rank = (a, b) => (UI.q[b] || 0) - (UI.q[a] || 0), emo = says.filter(isEmo).sort(rank), words = says.filter(s => !isEmo(s)).sort(rank);
      quickEl.textContent = ''; const e = mk('div', 'ncQE'), w = mk('div', 'ncQW'); for (const s of emo) { const b = mk('button', '', s); b.type = 'button'; b.dataset.q = s; b.setAttribute('aria-label', 'Send ' + s); e.appendChild(b); } for (const s of words) { const b = mk('button', '', s); b.type = 'button'; b.dataset.q = s; w.appendChild(b); }
      quickEl.appendChild(e); quickEl.appendChild(w); if (!others()) quickEl.appendChild(mk('p', 'ncQN', 'These still show over your head.')); if (document.activeElement === inEl && TOUCH) inEl.blur(); }
    quickEl.hidden = !on; chrome(); place(); if (S.shape === 'dock' && on) requestAnimationFrame(() => { if (!S.below) logEl.scrollTop = logEl.scrollHeight; });
  }

  /* ---------- twice a second: nothing per frame ---------- */
  let timeT = 0, wasOn = false, lastN = -1, bornAt = 0;
  function tick() {
    if (!ready || !el) return; reshape();
    const n = others(); if (n !== lastN) { if (lastN === 0 && n > 0) S.solo = false; lastN = n; here(); chrome(); }
    if (S.shape === 'dock') { const on = dockOn(); if (on !== wasOn) { wasOn = on; chrome(); if (on) { render(); toBottom(); here(); } } }
    if (dirty && showing()) opened();   /* lines came while it was out of sight (a close-up, the big map): draw them now, with the New line */
    else if (S.open) { let fight = false; try { fight = !!(G.fish && (G.fish.state === 'reel' || G.fish.state === 'bite')) || !!X.uiOpen(); } catch (e) {} if (fight && document.activeElement !== inEl) close(); }
    if (showing()) { if (S.unread && atBottom() && !document.hidden) seenAll(); if (++timeT >= 40) { timeT = 0; times(); } }
    if (TQ.length) toastPump();
  }

  const NNChat = window.NNChat = {
    init(x, o) {
      if (ready) return; X = x; G = x.G; NET = x.NET || window.NNNet || null; opt = o || {}; TOUCH = !!x.TOUCH; pid = String(G.me && G.me.id || 'x').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 64) || 'x';
      const ui = get(localStorage, 'nibblenook-chat-ui', null); if (ui && typeof ui === 'object') { if (['bar', 'mid', 'tall'].includes(ui.d)) UI.d = ui.d; if (ui.o === 'tall') UI.o = 'tall'; if (['mid', 'tall'].includes(ui.p)) UI.p = ui.p; UI.news = ui.news !== false; UI.pop = ui.pop !== false; if (ui.q && typeof ui.q === 'object') for (const k of Object.keys(ui.q).slice(0, 40)) if (isFinite(ui.q[k])) UI.q[k.slice(0, 40)] = +ui.q[k]; }
      else { try { if (localStorage.getItem('nibblenook-chatdock') === '0') UI.d = 'bar'; } catch (e) {} }   /* the old dock's fold is carried over once */
      load(); bornAt = Date.now(); S.shape = shapeNow(); build(); ready = true; render(); chrome(); here(); toBottom(); setInterval(tick, 500);
    },
    /* a typed line, mine or somebody's (the hub's `chat` event, or another tab standalone) */
    said(m) { if (!ready || !m) return; const me = !!m.me, id = me ? pid : String(m.id || '').slice(0, 64), x = clean(m.text, 120); if (!x || (!me && (!id || !guard(id)))) return; add({ k: isEmo(x) ? 'emo' : 'say', id, n: me ? 'You' : nameOf(m.name), x, me: me ? 1 : 0 }); },
    /* a ready-made line or emote (the `say` event). Mine is kept only when somebody could hear it. */
    quick(id, name, text, me) { if (!ready) return; const x = clean(text, 40); if (!x) return; if (me) { if (!others()) return; } else if (!id || !guard(String(id))) return; add({ k: isEmo(x) ? 'emo' : 'say', id: me ? pid : String(id).slice(0, 64), n: me ? 'You' : nameOf(name), x, me: me ? 1 : 0 }); },
    /* somebody arrived or went home */
    people(kind, id, name) { if (!ready || (kind !== 'join' && kind !== 'leave')) return; const raw = clean(name, 24) || 'Someone', n = nameOf(name); NNChat._skip = raw + (kind === 'join' ? ' arrived on the island' : ' headed home');
      if (kind === 'join' && Date.now() - bornAt < 6000) { kind = 'here';   /* they were here before me: I am the one who arrived. After a reload that is no news at all. */
        for (let i = L.length - 1, now = Date.now(); i >= 0 && now - L[i].t < 15 * 60e3; i--) { const o = L[i]; if (o.k === 'sys' && o.id === String(id)) { if (o.sk !== 'leave') { here(); return; } break; } } }
      add({ k: 'sys', sk: kind, id: String(id || '').slice(0, 64), n, x: NNChat._skip }); here(); },
    /* a line of island news (game.js news()): kept as a quiet line when it is about family (it names someone who is here, or it carries a button such as Look) */
    note(msg, act) {
      if (!ready) return; const x = clean(msg, 160); if (!x || x === NNChat._skip) { NNChat._skip = ''; return; } if (!others() && !act) return;
      let fam = !!act || /family|Big One|\u{1F40B}/u.test(x); if (!fam) try { for (const p of NET.peers().values()) if (p.name && x.includes(clean(p.name, 24))) { fam = true; break; } } catch (e) {} if (!fam) return;
      const now = Date.now(); noteFlood = noteFlood.filter(t => now - t < 10000); if (noteFlood.length >= 6) return; noteFlood.push(now); const last = L[L.length - 1]; if (last && last.k === 'sys' && last.x === x && now - last.t < 20000) return;
      add({ k: 'sys', sk: 'note', id: '', n: '', x, act: act && typeof act.go === 'function' ? { label: act.label, go: act.go } : null });
    },
    /* the speech button */
    toggle() { if (!ready || !canChat()) return false; if (S.shape === 'dock') { if (!dockOn()) return false; if (dockSize() === 'bar') open(true); else dockSet('bar'); return true; } if (S.open) close(); else open(false); return true; },
    /* Enter on a laptop: put the cursor in the box. False = there is no chat to type in just now. */
    focus() { if (!ready || !canChat() || !others()) return false; if (S.shape === 'dock') { if (!dockOn()) return false; const bar = dockSize() === 'bar'; if (bar) dockSet(openSize(), true); else inEl.focus(); S.auto = bar; return true; } return open(true); },
    open, close, isOpen: () => showing(),
    /* should the speech button show? Someone is here, or there is something to read back. */
    wanted() { return ready && canChat() && (others() > 0 || hasTalk()); },
    unread: () => S.unread,
    settingsRow() { const q = quietIsle(); return '<div class="toggle"><span>Chat notes<small class="tsub">' + (q ? 'Quiet island is on, so a family line only adds to the count on the speech button.' : 'When family say something and the chat is closed, a small note shows by the speech button. Quiet keeps only the count.') + '</small></span> <button class="btn" data-chat="pop"' + (q ? ' disabled' : '') + '>' + (UI.pop && !q ? 'On' : 'Quiet') + '</button></div>' +
      '<div class="toggle"><span>Chat history<small class="tsub">Family chat is not stored on any server. The last day of it is kept on this device only.</small></span> <button class="btn" data-chat="clear"' + (L.length ? '' : ' disabled') + '>Forget</button></div>'; },
    setting(key, btn) {
      if (key === 'pop') { UI.pop = !UI.pop; saveUI(); if (!UI.pop && toastEl) { toastEl.textContent = ''; TQ.length = 0; } return true; }
      if (key === 'clear') { if (btn && btn.dataset.sure !== '1') { btn.dataset.sure = '1'; btn.textContent = 'Sure?'; setTimeout(() => { if (btn.isConnected) { btn.dataset.sure = ''; btn.textContent = 'Forget'; } }, 3000); return false; }
        L.length = 0; talk = false; S.unread = 0; S.seen = Date.now(); S.newAt = 0; try { localStorage.removeItem(kDay()); sessionStorage.removeItem(kVisit()); localStorage.removeItem(kFace()); } catch (e) {} faces = null; persist(); render(); chrome(); return true; }
      return false; },
    /* for tests */
    _state: () => ({ shape: S.shape, open: S.open, size: S.shape === 'dock' ? dockSize() : UI.p, unread: S.unread, lines: L.length, dom: domN, showing: showing(), busy: busy(), toasts: toastEl ? toastEl.children.length : 0, held: TQ.length, start: S.start }),
    _lines: () => L.map(pack), _skip: ''
  };
})();
