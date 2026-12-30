'use strict';
/* ============ Menus and HUD ============
   Title screen, new park, park list, pause menu, HUD, the Build tray (tabs registered by modules),
   the tool chip, the info panel (inspectors and management windows) and toasts. See docs/API.md. */
(function () {
  const $ = CC.$, S = CC.state;
  const ui = CC.ui = {};
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  ui.esc = esc;

  /* ---------- small helpers ---------- */
  const show = (id, on = true) => $(id).classList.toggle('hide', !on);
  const overlay = (id, on = true) => $(id).classList.toggle('on', on);
  ui.modalOpen = () => !!document.querySelector('.ov.on');
  /* kind: '' | 'good' | 'bad';  focus: {x, z} makes the toast tappable to fly the camera there */
  ui.toast = (msg, kind, focus) => {
    const d = document.createElement('div'); d.className = 'toast ' + (kind || ''); d.textContent = msg;
    if (focus) { d.classList.add('tap'); d.onclick = () => CC.cam.set({ tx: focus.x, tz: focus.z }); }
    $('toasts').appendChild(d); setTimeout(() => d.classList.add('out'), 3200); setTimeout(() => d.remove(), 3600);
    while ($('toasts').children.length > 3) $('toasts').firstChild.remove();
  };
  ui.hint = text => { $('hint').textContent = text || ''; show('hint', !!text); };

  /* ---------- HUD ---------- */
  const SEASONS = ['Spring', 'Summer', 'Autumn', 'Winter'], SEASON_DAYS = 28;
  ui.SEASON_DAYS = SEASON_DAYS;
  ui.season = p => SEASONS[Math.floor((p.day - 1) / SEASON_DAYS) % 4];
  ui.money = () => { const p = S.park; if (!p) return; $('hudMoney').textContent = p.mode === 'sandbox' ? '∞' : CC.fmtMoney(p.money); $('hudMoney').classList.toggle('neg', p.mode !== 'sandbox' && p.money < 0); };
  ui.date = () => {
    const p = S.park; if (!p) return;
    const d = p.day - 1, yr = Math.floor(d / (SEASON_DAYS * 4)) + 1, h = Math.floor(p.hour);
    const clock = ((h + 11) % 12 + 1) + (h < 12 ? ' am' : ' pm');
    let wx = ''; try { wx = CC.weather && CC.weather.icon ? CC.weather.icon() + ' ' : ''; } catch (e) {}
    $('parkDate').textContent = `${wx}${ui.season(p)} ${d % SEASON_DAYS + 1} · Year ${yr} · ${clock}`;
  };
  ui.setRating = stars => { $('hudRating').textContent = '★ ' + (Math.round(stars * 10) / 10).toFixed(1); };
  ui.setGuests = n => { $('hudGuests').textContent = '☺ ' + n; };
  ui.cycleSpeed = () => { S.speed = S.speed % 3 + 1; $('bSpeed').textContent = S.speed + '×'; };
  ui.enterPark = () => {
    $('parkName').textContent = S.park.name; ui.money(); ui.date();
    show('hud'); show('dock'); S.speed = 1; $('bSpeed').textContent = '1×';
  };
  ui.leavePark = () => { show('hud', false); show('dock', false); ui.closeTray(); ui.closePanel(); CC.tools.set(null); ui.hint(''); };

  /* ---------- pause menu ---------- */
  ui.togglePause = v => {
    if (!S.playing) return;
    S.paused = v === undefined ? !S.paused : v;
    if (S.paused) { ui.closeTray(); $('saveNote').textContent = window.ONLINE ? 'Your parks save to Hearthside automatically.' : 'Your parks save on this device automatically.'; }
    overlay('ovMenu', S.paused);
  };
  /* Extra pause-menu buttons, e.g. sound toggles: ui.addPauseButton({ id, label: () => 'Music: on', fn }) */
  const pauseBtns = [];
  ui.addPauseButton = b => { pauseBtns.push(b); renderPauseExtras(); };
  function renderPauseExtras() {
    $('pauseExtras').innerHTML = pauseBtns.map((b, i) => `<button class="btn" data-i="${i}">${esc(typeof b.label === 'function' ? b.label() : b.label)}</button>`).join('');
  }
  $('pauseExtras').onclick = e => { const b = e.target.closest('button'); if (!b) return; pauseBtns[+b.dataset.i].fn(); renderPauseExtras(); };
  $('bMenu').onclick = () => ui.togglePause(true);
  $('bResume').onclick = () => ui.togglePause(false);
  $('bSpeed').onclick = ui.cycleSpeed;
  $('bQuit').onclick = () => { overlay('ovMenu', false); CC.main.closePark(); };
  /* Send feedback: the hub draws the form. Hidden when the hub can't do it (older hub, or playing with no hub). */
  const canFeedback = () => !!(window.Hub && typeof window.Hub.openFeedback === 'function');
  for (const b of ['bFb1', 'bFb2']) {
    $(b).classList.toggle('hide', !canFeedback());
    $(b).onclick = async () => {
      if (!canFeedback()) return;
      if (S.park) CC.save.write();
      try { const sent = await window.Hub.openFeedback('creatureco'); if (sent) ui.toast('Thanks! Your feedback was sent.', 'good'); } catch (e) { console.error(e); }
    };
  }
  for (const b of ['bHub1', 'bHub2']) $(b).onclick = () => { if (S.park) CC.save.write(); if (window.ONLINE) ONLINE.exit(); };
  $('bHelp').onclick = () => { overlay('ovHelp'); };
  $('bHelpOk').onclick = () => overlay('ovHelp', false);
  $('helpBody').innerHTML = CC.touch
    ? '<p><b>One finger</b> slides the map. Tap an animal, guest or building to see what it\'s up to.</p><p><b>Two fingers</b> slide, <b>pinch</b> to zoom, <b>twist</b> to turn the view.</p><p>Pick a tool from <b>Build</b>, then tap or drag to use it. Fences: drag along a line. Tap ✕ on the tool bar to put a tool away.</p><p><b>Manage</b> (★) has money, research, staff and goals.</p>'
    : '<p><b>Left click</b> uses the current tool. With no tool, click things to inspect them and drag to slide the map.</p><p><b>Right-drag</b> turns and tilts the view. <b>Scroll</b> zooms. <b>WASD</b> or arrows slide, <b>Q/E</b> turn, <b>R/F</b> tilt.</p><p><b>B</b> opens Build, <b>M</b> opens Manage, <b>[ ]</b> brush size, <b>T</b> rotates a building, <b>Space</b> changes speed, <b>Esc</b> puts the tool away or pauses.</p>';

  /* ---------- Build tray: tabs registered by modules ----------
     ui.addBuildTab({ id, name, order, items: () => [{ tool, name, icon (html), sub, locked: '' | 'reason' }] }) */
  /* Five big categories, each holding a few tabs. */
  const CATS = [
    { id: 'land', name: 'Land', icon: '⛰️', tabs: ['ground', 'land', 'biomes'] },
    { id: 'pens', name: 'Enclosures', short: 'Pens', icon: '🚧', tabs: ['fences', 'exhibits', 'habitat', 'scenery'] },
    { id: 'animals', name: 'Animals', icon: '🦁', tabs: ['animals'] },
    { id: 'guests', name: 'Guests', icon: '🍔', tabs: ['paths', 'buildings', 'attractions'] },
    { id: 'staff', name: 'Staff', icon: '👷', tabs: ['staff'] },
  ];
  const TAB_NAMES = { exhibits: 'Special exhibits', attractions: 'Rides and shows', habitat: 'Shelters and toys', scenery: 'Plants and rocks', fences: 'Fences', buildings: 'Shops', paths: 'Paths', ground: 'Ground', land: 'Shape land', biomes: 'Biome stamps' };
  const catOf = id => CATS.find(c => c.tabs.includes(id)) || CATS[0];
  const lastTab = {};
  const TABS = [];
  ui.addBuildTab = t => { const i = TABS.findIndex(x => x.id === t.id); if (i >= 0) TABS[i] = t; else TABS.push(t); TABS.sort((a, b) => (a.order || 50) - (b.order || 50)); renderTabs(); };
  let tab = 'ground', items = [];
  ui.addBuildTab({ id: 'ground', name: 'Ground', order: 1, items: () => CC.TYPES.map((t, i) => ({ tool: { kind: 'paint', type: i }, name: t.name, icon: `<img src="${CC.terrain.swatches[i]}" alt="">`, sub: CC.fmtMoney(CC.COST.paint) })) });
  ui.addBuildTab({ id: 'land', name: 'Land', order: 2, items: () => [
    { tool: { kind: 'raise' }, name: 'Raise', icon: '<i class="gly">▲</i>', sub: CC.fmtMoney(CC.COST.land) },
    { tool: { kind: 'lower' }, name: 'Lower', icon: '<i class="gly">▼</i>', sub: CC.fmtMoney(CC.COST.land) },
    { tool: { kind: 'level' }, name: 'Level', icon: '<i class="gly">▬</i>', sub: CC.fmtMoney(CC.COST.land) },
    { tool: { kind: 'smooth' }, name: 'Smooth', icon: '<i class="gly">≈</i>', sub: CC.fmtMoney(CC.COST.land) },
  ] });
  ui.addBuildTab({ id: 'biomes', name: 'Biomes', order: 3, items: () => CC.BIOMES.map(b => ({ tool: { kind: 'stamp', biome: b }, name: b.name, sub: CC.fmtMoney(CC.COST.paint) + '/tile',
    icon: '<span class="mosaic">' + [0, 1, 2, 3].map(k => `<img src="${CC.terrain.swatches[CC.T[b.mix[Math.min(k % 2 ? 1 : 0, b.mix.length - 1)][0]]]}" alt="">`).join('') + '</span>' })) });
  function renderTabs() {
    const cat = catOf(tab);
    $('cats').innerHTML = CATS.map(c => `<button data-c="${c.id}"${c === cat ? ' class="on"' : ''}><i>${c.icon}</i><span class="long">${c.name}</span><span class="short">${c.short || c.name}</span></button>`).join('');
    const subs = cat.tabs.map(id => TABS.find(t => t.id === id)).filter(Boolean);
    $('tabs').innerHTML = subs.length > 1 ? subs.map(t => `<button data-id="${t.id}"${t.id === tab ? ' class="on"' : ''}>${esc(TAB_NAMES[t.id] || t.name)}</button>`).join('') : '';
    $('tabs').classList.toggle('hide', subs.length < 2);
  }
  $('cats').onclick = e => { const b = e.target.closest('button'); if (!b) return; const c = CATS.find(x => x.id === b.dataset.c); CC.sfx('click'); renderTab(lastTab[c.id] || c.tabs.find(id => TABS.find(t => t.id === id)) || c.tabs[0]); };
  $('tabs').onclick = e => { const b = e.target.closest('button'); if (b) renderTab(b.dataset.id); };
  function renderTab(id) {
    const t = TABS.find(x => x.id === id) || TABS[0]; tab = t.id; lastTab[catOf(tab).id] = tab;
    renderTabs();
    try { items = t.items(); } catch (e) { console.error(e); items = []; }
    $('toolGrid').innerHTML = items.map((it, j) => `<button class="tool${CC.tools.same(it.tool, CC.tools.cur) ? ' on' : ''}${it.locked ? ' locked' : ''}" data-j="${j}">${it.icon || ''}<span>${esc(it.name)}</span>${it.locked ? `<small class="lock">🔒 ${esc(it.locked)}</small>` : it.sub ? `<small>${esc(it.sub)}</small>` : ''}</button>`).join('') || '<p class="dim small">Nothing here yet.</p>';
    const brushTab = ['ground', 'land'].includes(tab);
    $('traySizes').parentElement.classList.toggle('hide', !brushTab);
  }
  $('toolGrid').onclick = e => {
    const b = e.target.closest('button'); if (!b) return; const it = items[+b.dataset.j];
    if (it.locked) { ui.toast(it.locked === 'Needs research' ? `${it.name} needs research first. See Manage → Research.` : it.locked, 'bad'); CC.sfx('error'); return; }
    CC.sfx('click'); if (it.pick) { it.pick(); return; }
    CC.tools.set(it.tool); ui.closeTray();
  };
  /* On a big screen the Build menu is a window: drag its bar to move it, drag the corner to resize.
     Its place and size are remembered on this device. Phones keep the bottom tray. */
  const TRAY_KEY = 'cc_tray';
  let trayBox = null;
  try { trayBox = JSON.parse(localStorage.getItem(TRAY_KEY) || 'null'); } catch (e) {}
  const isDesk = () => document.body.classList.contains('desk');
  ui.fitTray = () => {
    const el = $('tray'), st = el.style;
    if (!isDesk()) { st.left = st.top = st.width = st.height = ''; return; }
    const W = innerWidth, H = innerHeight, b = trayBox || {};
    const w = Math.max(380, Math.min(b.w || 640, W - 24)), h = Math.max(320, Math.min(b.h || 600, H - 90));
    const x = Math.max(8, Math.min(b.x == null ? W - w - 14 : b.x, W - w - 8)), y = Math.max(64, Math.min(b.y == null ? H - h - 14 : b.y, H - h - 8));
    st.left = x + 'px'; st.top = y + 'px'; st.width = w + 'px'; st.height = h + 'px';
    el.style.setProperty('--tile', Math.round(Math.max(96, Math.min(150, w / 5.2))) + 'px');
  };
  function trayDrag(handle, resize) {
    handle.addEventListener('pointerdown', e => {
      if (!isDesk() || e.button) return;
      e.preventDefault(); e.stopPropagation();
      const r = $('tray').getBoundingClientRect(), sx = e.clientX, sy = e.clientY;
      const b0 = { x: r.left, y: r.top, w: r.width, h: r.height };
      const move = ev => {
        const dx = ev.clientX - sx, dy = ev.clientY - sy;
        trayBox = resize ? { x: b0.x, y: b0.y, w: b0.w + dx, h: b0.h + dy } : { x: b0.x + dx, y: b0.y + dy, w: b0.w, h: b0.h };
        ui.fitTray();
      };
      const up = () => { removeEventListener('pointermove', move); removeEventListener('pointerup', up); removeEventListener('pointercancel', up);
        try { localStorage.setItem(TRAY_KEY, JSON.stringify(trayBox)); } catch (err) {} };
      addEventListener('pointermove', move); addEventListener('pointerup', up); addEventListener('pointercancel', up);
    });
  }
  trayDrag($('trayBar'), false); trayDrag($('trayGrip'), true);
  $('trayBar').ondblclick = () => { trayBox = null; try { localStorage.removeItem(TRAY_KEY); } catch (e) {} ui.fitTray(); };
  ui.openTray = id => { if (!S.playing) return; ui.closePanel(); renderTabs(); renderTab(id || tab); show('tray'); show('bBuild', false); ui.sizes(); ui.fitTray(); };
  ui.closeTray = () => { show('tray', false); show('bBuild', true); };
  ui.trayOpen = () => !$('tray').classList.contains('hide');
  ui.toggleTray = () => ui.trayOpen() ? ui.closeTray() : ui.openTray();
  ui.refreshTray = () => { if (ui.trayOpen()) renderTab(tab); };
  $('bBuild').onclick = () => { CC.sfx('click'); ui.openTray(); };
  $('trayX').onclick = ui.closeTray;
  $('bDoze').onclick = () => { CC.tools.set({ kind: 'bulldoze' }); ui.closeTray(); };

  ui.sizes = () => { for (const id of ['chipSizes', 'traySizes']) [...$(id).children].forEach(b => b.classList.toggle('on', +b.dataset.s === CC.tools.size)); };
  for (const id of ['chipSizes', 'traySizes']) $(id).onclick = e => { const b = e.target.closest('button'); if (b) CC.tools.setSize(+b.dataset.s); };
  ui.toolChanged = () => {
    const t = CC.tools.cur;
    show('chip', !!t);
    if (t) {
      $('chipLabel').textContent = CC.tools.label(t);
      show('chipSizes', ['paint', 'raise', 'lower', 'level', 'smooth'].includes(t.kind));
      show('chipFill', t.kind === 'paint');
      show('chipRot', CC.tools.rotatable(t));
    } else ui.hint('');
    ui.sizes();
  };
  $('chipLabel').onclick = () => ui.openTray();
  $('chipX').onclick = () => CC.tools.set(null);
  $('chipRot').onclick = () => { CC.tools.rotate(); CC.sfx('click'); };
  $('chipFill').onclick = () => { const t = CC.tools.cur; if (t && t.kind === 'paint') { CC.tools.set({ kind: 'fill', type: t.type }); ui.toast('Tap inside an enclosure to fill it.'); } };

  /* ---------- alerts, undo, gates (services live in base.js) ---------- */
  ui.alertsChanged = () => {
    const list = CC.alerts.list(); show('bAlerts', list.length > 0); $('alertN').textContent = list.length;
    $('bAlerts').classList.toggle('bad', list.some(a => a.kind === 'bad'));
    if (panel && panel.key === 'alerts') { if (list.length) renderPanel(); else ui.closePanel(); }
  };
  $('bAlerts').onclick = () => {
    CC.sfx('click');
    ui.openPanel(() => { const list = CC.alerts.list(); return {
      title: 'Things to fix', sub: 'Tap one to go there',
      html: list.map((a, i) => `<button class="alertRow ${a.kind}" data-i="${i}"><i>${a.kind === 'bad' ? '❗' : a.kind === 'warn' ? '⚠️' : '💡'}</i><span>${esc(a.text)}</span></button>`).join('') || '<p class="dim">All good!</p>',
      wire(root) { root.onclick = e => { const b = e.target.closest('.alertRow'); if (b) { const a = list[+b.dataset.i]; ui.closePanel(); CC.alerts.go(a); } }; },
    }; }, 'alerts');
  };
  ui.undoChanged = () => { const t = CC.undo.top(); show('bUndo', !!t && S.playing); };
  $('bUndo').onclick = () => CC.undo.pop();
  ui.gatesChanged = () => { const o = CC.gates.isOpen(); $('bOpen').textContent = o ? 'Open' : 'Closed'; $('bOpen').classList.toggle('isOpen', o); $('bOpen').classList.toggle('isClosed', !o); };
  $('bOpen').onclick = () => {
    if (CC.gates.isOpen()) { if (confirm('Close the zoo? Guests will head home.')) CC.gates.set(false); return; }
    const n = CC.animals ? CC.animals.stats().count : 0;
    if (!n && !confirm("You don't have any animals yet. Open the zoo anyway?")) return;
    CC.gates.set(true); ui.toast('The zoo is open! Guests arrive between 8 am and 6 pm.', 'good');
  };

  /* ---------- info panel: inspectors and management windows ----------
     CC.inspectors[kind] = ref => ({ title, sub, html, actions: [{ label, fn, primary }], update(root) }) or null
     ui.inspect(kind, ref)             open an inspector (tapping things in the park does this)
     ui.openPanel(producer, key)       producer() returns the same shape; used for management windows
     update(root) is called twice a second while open, to refresh live numbers without rebuilding. */
  let panel = null;   // { key, producer, data }
  function renderPanel() {
    if (!panel) return;
    let d; try { d = panel.producer(); } catch (e) { console.error(e); d = null; }
    if (!d) { ui.closePanel(); return; }
    panel.data = d;
    const body = $('panelBody'), st = body.scrollTop;
    $('panelTitle').textContent = d.title || ''; $('panelSub').textContent = d.sub || ''; show('panelSub', !!d.sub);
    body.innerHTML = d.html || '';
    const acts = (d.actions || []).filter(Boolean);
    $('panelActs').innerHTML = acts.map((a, i) => `<button class="btn sm${a.primary ? ' primary' : ''}" data-i="${i}">${esc(a.label)}</button>`).join('');
    show('panelActs', acts.length > 0);
    $('panelActs').onclick = e => { const b = e.target.closest('button'); if (!b) return; CC.sfx('click'); acts[+b.dataset.i].fn(); };
    $('panel').classList.toggle('wide', !!d.wide);
    if (d.wire) d.wire(body);
    if (d.update) d.update(body);
    body.scrollTop = st;
  }
  ui.openPanel = (producer, key) => { ui.closeTray(); panel = { key, producer }; show('panel'); renderPanel(); };
  ui.inspect = (kind, ref) => {
    const f = CC.inspectors[kind]; if (!f) return;
    ui.openPanel(() => f(ref), kind); panel.kind = kind; panel.ref = ref; CC.sfx('select');
  };
  ui.refreshPanel = () => renderPanel();
  ui.closePanel = () => { panel = null; show('panel', false); };
  ui.panelOpen = () => !!panel;
  ui.inspectClosed = (kind, ref) => { if (panel && panel.kind === kind && panel.ref === ref) ui.closePanel(); };
  $('panelX').onclick = ui.closePanel;
  setInterval(() => { if (panel && panel.data && panel.data.update) try { panel.data.update($('panelBody')); } catch (e) { console.error(e); } }, 500);
  /* Tiny HTML helpers for panels */
  ui.stat = (label, value, id) => `<div class="stat"><span>${esc(label)}</span><b${id ? ` data-live="${id}"` : ''}>${value}</b></div>`;
  ui.bar = (label, frac, id) => `<div class="bar"><span>${esc(label)}</span><i><em${id ? ` data-live="${id}"` : ''} style="width:${Math.round(CC.clamp(frac, 0, 1) * 100)}%;background:${frac > .6 ? '#5fb83a' : frac > .3 ? '#f4c430' : '#e0553a'}"></em></i></div>`;
  /* In update(root): ui.live(root, 'id', text) or ui.liveBar(root, 'id', frac) */
  ui.live = (root, id, v) => { const el = root.querySelector(`[data-live="${id}"]`); if (el && el.innerHTML !== String(v)) el.innerHTML = v; };
  ui.liveBar = (root, id, f) => { const el = root.querySelector(`[data-live="${id}"]`); if (el) { el.style.width = Math.round(CC.clamp(f, 0, 1) * 100) + '%'; el.style.background = f > .6 ? '#5fb83a' : f > .3 ? '#f4c430' : '#e0553a'; } };

  /* ---------- Manage menu (★ button): entries registered by modules ----------
     ui.addManage({ id, name, icon, order, open() }) */
  const MANAGE = [];
  ui.addManage = m => { const i = MANAGE.findIndex(x => x.id === m.id); if (i >= 0) MANAGE[i] = m; else MANAGE.push(m); MANAGE.sort((a, b) => (a.order || 50) - (b.order || 50)); };
  ui.openManage = () => ui.openPanel(() => ({
    title: 'Manage your park', sub: S.park ? S.park.name : '',
    html: `<div class="mgrid">${MANAGE.map((m, i) => `<button class="tool" data-m="${i}"><i class="gly">${m.icon || '•'}</i><span>${esc(m.name)}</span></button>`).join('')}</div>`,
    wire(root) { root.querySelector('.mgrid').onclick = e => { const b = e.target.closest('button'); if (b) { CC.sfx('click'); MANAGE[+b.dataset.m].open(); } }; },
  }), 'manage');
  ui.addManage({ id: 'news', name: 'News', icon: '✉', order: 90, open: () => ui.openPanel(() => ({
    title: 'Park news', html: ((S.park && S.park.news) || []).map(n => `<div class="news ${n.kind}"><small>Day ${n.day}</small> ${esc(n.text)}</div>`).join('') || '<p class="dim">Nothing yet.</p>',
  }), 'news') });
  $('bManage').onclick = () => { CC.sfx('click'); ui.openManage(); };

  /* ---------- title, new park, park list ---------- */
  ui.title = () => {
    const parks = CC.save.list();
    show('bContinue', parks.length > 0); show('bParks', parks.length > 0);
    $('bContinue').textContent = parks.length ? 'Continue: ' + parks[0].name : 'Continue';
    $('titleNote').textContent = window.ONLINE ? 'Your parks save to Hearthside.' : 'Playing offline. Parks save on this device.';
    overlay('ovTitle');
  };
  $('bContinue').onclick = () => { const p = CC.save.list()[0]; if (p) { overlay('ovTitle', false); CC.main.openPark(p); } };
  let newMode = 'campaign', newMap = null, nameTouched = false;
  function renderNew() {
    [...$('newMode').children].forEach(c => c.classList.toggle('on', c.dataset.m === newMode));
    const maps = Object.values(CC.MAPS || {}).filter(m => newMode === 'campaign' ? m.campaign : true);
    if (!maps.find(m => m.id === newMap)) newMap = maps.length ? maps[0].id : null;
    $('newMaps').innerHTML = maps.map(m => {
      const lock = newMode === 'campaign' && m.unlocked && !m.unlocked(CC.save.data);
      const medal = (CC.save.data.medals || {})[m.id] || 0;
      return `<button data-map="${m.id}" class="${m.id === newMap ? 'on' : ''}${lock ? ' locked' : ''}"><b>${esc(m.name)}</b><small>${lock ? '🔒 ' + esc(m.lockText || 'Finish the map before') : esc(m.blurb || '')}${medal ? ' · ' + ['', '🥉', '🥈', '🥇'][medal] : ''}</small></button>`;
    }).join('');
    show('newMapsWrap', maps.length > 0);
    if (!nameTouched) { const m = (CC.MAPS || {})[newMap]; $('newName').value = newMode === 'campaign' && m ? m.name : $('newName').value || 'My Zoo'; }
    $('newModeNote').textContent = { campaign: 'Two ways to play: the Map tour (beat a map to unlock the next) or the Grand Zoo (one zoo that grows as you reach goals).', freeform: 'Build what you like with $50,000 to start.', sandbox: 'Unlimited money, everything unlocked. Sandbox parks never post scores.' }[newMode];
  }
  $('newName').oninput = () => { nameTouched = true; };
  $('bNew').onclick = () => { overlay('ovTitle', false); nameTouched = false; renderNew(); overlay('ovNew'); };
  $('bNewBack').onclick = () => { overlay('ovNew', false); ui.title(); };
  $('newMode').onclick = e => { const b = e.target.closest('button'); if (!b) return; newMode = b.dataset.m; renderNew(); };
  $('newMaps').onclick = e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.classList.contains('locked')) { ui.toast('Earn bronze on the map before to unlock this one.', 'bad'); return; }
    newMap = b.dataset.map; renderNew();
  };
  $('bNewGo').onclick = () => {
    if (newMode === 'campaign' && !newMap) { ui.toast('Pick a map.', 'bad'); return; }
    overlay('ovNew', false);
    CC.main.openPark(CC.save.newPark($('newName').value, newMode, newMap));
  };
  $('bParks').onclick = () => { overlay('ovTitle', false); renderParks(); overlay('ovParks'); };
  $('bParksBack').onclick = () => { overlay('ovParks', false); ui.title(); };
  const MODE_NAMES = { campaign: 'Campaign', freeform: 'Freeform', sandbox: 'Sandbox' };
  function renderParks() {
    const parks = CC.save.list();
    $('parkList').innerHTML = parks.map(p => `<div class="parkRow"><button class="btn open" data-id="${p.id}"><b>${esc(p.name)}</b><small>${p.mode === 'campaign' && p.map === 'grand' ? 'Grand Zoo' : MODE_NAMES[p.mode] || ''}${p.hard ? ' · Hardcore' : ''}${p.mode !== 'sandbox' ? ' · ' + CC.fmtMoney(p.money) : ''} · day ${p.day}${p.rating ? ' · ★ ' + p.rating.toFixed(1) : ''}</small></button><button class="btn sm del" data-del="${p.id}" aria-label="Delete ${esc(p.name)}">🗑</button></div>`).join('') || '<p class="dim">No parks yet.</p>';
  }
  $('parkList').onclick = e => {
    const o = e.target.closest('[data-id]'), d = e.target.closest('[data-del]');
    if (o) { const p = CC.save.list().find(q => q.id === o.dataset.id); overlay('ovParks', false); CC.main.openPark(p); }
    if (d) {
      const p = CC.save.list().find(q => q.id === d.dataset.del);
      if (p && confirm(`Delete "${p.name}"? This can't be undone.`)) { CC.save.remove(p.id); renderParks(); if (!CC.save.list().length) { overlay('ovParks', false); ui.title(); } }
    }
  };
})();
