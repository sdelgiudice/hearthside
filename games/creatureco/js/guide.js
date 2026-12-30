'use strict';
/* ============ Guided first zoo + goals tracker ============
   A small on-screen checklist that walks a new player through their first zoo, one step at a time,
   then turns into a tracker for the park's current goals (CC.park.goals()). Saved as park.guide. */
(function () {
  const S = CC.state, W = CC.world, N = CC.N, $ = CC.$, esc = s => CC.ui.esc(s);
  const el = document.createElement('div'); el.id = 'guide'; el.className = 'panel hide'; document.body.appendChild(el);

  const hasTag = (tag, ids) => W.objects().some(o => o.def.tags.includes(tag) || ids.includes(o.t));
  const animalCount = () => { try { return CC.animals ? CC.animals.stats().count : 0; } catch (e) { return 0; } };
  const homeEnc = () => { try { const a = CC.animals && CC.animals.list()[0]; return a ? W.encById.get(a.home) || W.enclosureAt(Math.floor(a.x), Math.floor(a.z)) : null; } catch (e) { return null; } };
  function bestScore() {
    let best = 0; if (!CC.animals || !CC.animals.suitability) return 1;
    for (const e of W.enclosures) { try { for (const r of CC.animals.suitability(e) || []) best = Math.max(best, r.score || 0); } catch (err) {} }
    return best;
  }
  function pathNearEnclosure() {
    for (const e of W.enclosures) for (const i of e.tiles) { const x = i % N, z = (i / N) | 0;
      for (let dz = -2; dz <= 2; dz++) for (let dx = -2; dx <= 2; dx++) if (W.path(x + dx, z + dz)) return true; }
    return false;
  }

  const STEPS = [
    { name: 'Build an enclosure', text: 'Animals need a home. Drag a box on the ground and a fence with a gate appears.',
      btn: 'Start drawing', go: () => { CC.tools.set({ kind: 'pen', type: 0 }); }, done: () => W.enclosures.length > 0 },
    { name: 'Adopt two animals', text: 'Zebras are a great start, and they like company. Pick one, then tap inside your enclosure. Do it twice.',
      btn: 'Choose an animal', go: () => CC.ui.openTray('animals'), done: () => animalCount() >= 2 },
    { name: 'Make it feel like home', text: 'Tap the enclosure to see what your animals wish for. Each wish has a shortcut button. Get it to an OK home (60%).',
      btn: 'Show their wishes', go: () => { const e = homeEnc() || W.enclosures[0]; if (e) { CC.cam.set({ tx: e.center.x, tz: e.center.z + 4, dist: 26 }); CC.ui.inspect('enclosure', e); } }, done: () => bestScore() >= .6 },
    { name: 'Hire a keeper', text: 'Keepers feed the animals and clean up. Pick a keeper, then tap near the enclosure.',
      btn: 'Hire staff', go: () => CC.ui.openTray('staff'), done: () => { try { return CC.staff.stats().byRole.keeper > 0; } catch (e) { return true; } } },
    { name: 'Lay a path to the animals', text: 'Guests only walk on paths. Drag a path from the entrance up to your enclosure.',
      btn: 'Lay paths', go: () => CC.tools.set({ kind: 'path', type: 2 }), done: pathNearEnclosure },
    { name: 'Add food, drinks and a restroom', text: 'Put one of each next to a path, with the front facing the path.',
      btn: 'Open shops', go: () => CC.ui.openTray('buildings'),
      done: () => hasTag('food', ['burger', 'pizza']) && hasTag('drink', ['drinks']) && hasTag('restroom', ['restroom']) },
    { name: 'Open the zoo', text: 'Ready? Press the red Closed button at the top to let the guests in.',
      btn: 'Show me the button', go: () => { const b = $('bOpen'); b.classList.add('spot'); setTimeout(() => b.classList.remove('spot'), 4000); }, done: () => CC.gates.isOpen() },
  ];

  let sig = '', min = false, timer = 0;
  const g = () => S.park && S.park.guide;

  function render() {
    const p = S.park, gd = g(); if (!p || !gd) { el.classList.add('hide'); return; }
    // keep out of the way of open menus on upright phones
    const busy = document.body.classList.contains('port') && (CC.ui.trayOpen() || CC.ui.panelOpen());
    let html = '', s2 = '';
    if (!gd.done) {
      while (gd.step < STEPS.length && safe(STEPS[gd.step].done)) { gd.step++; CC.sfx('unlock'); if (gd.step < STEPS.length) CC.ui.toast('Nice! Next: ' + STEPS[gd.step].name.toLowerCase() + '.', 'good'); }
      if (gd.step >= STEPS.length) { gd.done = true; CC.fx.banner('Your zoo is open!', 'Keep your animals and guests happy to earn stars', 'gold'); CC.save.soon(); return render(); }
      const st = STEPS[gd.step];
      s2 = 'g' + gd.step + min + busy;
      html = `<h4 data-a="min"><span>Getting started</span><small>${gd.step + 1} of ${STEPS.length} ${min ? '▸' : '▾'}</small></h4><div class="gBody">` +
        STEPS.map((x, i) => `<div class="gStep${i < gd.step ? ' done' : i === gd.step ? ' cur' : ''}"><i>${i < gd.step ? '✓' : i === gd.step ? '➤' : '○'}</i><span>${x.name}</span></div>`).join('') +
        `<div class="gNow">${st.text}<button class="btn primary" data-a="go">${st.btn}</button></div><button class="gSkip" data-a="skip">Skip the guide</button></div>`;
    } else {
      let goals = null; try { goals = CC.park && CC.park.goals ? CC.park.goals() : null; } catch (e) {}
      let ch = null; try { ch = CC.challenges && CC.challenges.current ? CC.challenges.current() : null; } catch (e) {}
      if (!goals || !goals.items || !goals.items.length) { if (!ch) { el.classList.add('hide'); sig = ''; return; } goals = { title: '', items: [], only: true }; }
      s2 = 'q' + min + busy + goals.title + goals.items.map(i => i.text + (i.done ? 1 : 0)).join('|') + (ch ? '#' + ch.title + ch.cur + '/' + ch.need + ':' + ch.daysLeft : '');
      html = `<h4 data-a="min"><span>${esc(goals.only ? 'Challenge' : goals.done ? 'All medals earned!' : 'Goal: ' + goals.title)}</span><small>${min ? '▸' : '▾'}</small></h4><div class="gBody">` +
        goals.items.map(i => `<div class="gStep${i.done ? ' done' : ' cur'}"><i>${i.done ? '✓' : '○'}</i><span>${esc(i.label)}${i.text ? ' <small class="dim">(' + esc(i.text) + ')</small>' : ''}</span></div>` +
          (i.done || !i.need ? '' : `<div class="gBar"><em style="width:${Math.round(CC.clamp(i.cur / i.need, 0, 1) * 100)}%"></em></div>`)).join('') +
        (ch ? `<div class="gChal"><b>⭐ Challenge: ${esc(ch.title)}</b><span>${esc(ch.text || '')}</span>` +
          (ch.need ? `<div class="gBar"><em style="width:${Math.round(CC.clamp((ch.cur || 0) / ch.need, 0, 1) * 100)}%"></em></div>` : '') +
          `<small class="dim">${ch.daysLeft != null ? esc(ch.daysLeft + (ch.daysLeft === 1 ? ' day left' : ' days left')) : ''}${ch.reward ? ' · Reward: ' + esc(ch.reward) : ''}</small></div>` : '') + '</div>';
    }
    el.classList.toggle('hide', busy || !S.playing);
    if (s2 === sig) return; sig = s2;
    el.classList.toggle('min', min); el.innerHTML = html;
  }
  const safe = f => { try { return !!f(); } catch (e) { return false; } };

  el.onclick = e => {
    const a = e.target.closest('[data-a]'); if (!a || !g()) return; const gd = g();
    if (a.dataset.a === 'min') { min = !min; sig = ''; render(); }
    if (a.dataset.a === 'go') { CC.sfx('click'); STEPS[gd.step].go(); if (document.body.classList.contains('port')) { min = true; sig = ''; render(); } }
    if (a.dataset.a === 'skip') { if (confirm('Skip the getting-started guide?')) { gd.done = true; sig = ''; render(); CC.save.soon(); } }
  };

  CC.guide = { restart() { if (S.park) { S.park.guide = { step: 0, done: false }; min = false; sig = ''; render(); } } };
  CC.ui.addPauseButton({ label: 'Show the getting-started guide', fn: () => { CC.guide.restart(); CC.ui.togglePause(false); } });

  CC.systems.push({
    name: 'guide',
    init(p) { p.guide = { step: 0, done: p.mode === 'sandbox' }; },
    load(p) { if (!p.guide) p.guide = { step: STEPS.length, done: true }; min = !!p.guide.done && CC.touch; sig = ''; render(); },
    unload() { el.classList.add('hide'); sig = ''; },
    frame(dt) { if ((timer -= dt) <= 0) { timer = .6; render(); } },
  });
})();
