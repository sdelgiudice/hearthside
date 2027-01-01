'use strict';
/* ============ Nibble Nook · doing things together ============
   NNSocial holds three add-ons:
   1. Family quests: one shared goal a real week (same week as the tourney). Everyone's count goes to board
      `quest-<week>`; the family total is the sum. Reaching it lets each helper claim a reward and a quest star.
   2. Islander friendships: hearts for Pip, Marigold and Tuck that grow from a daily hello and from bringing
      what they ask for. Each heart tells a bit of their story and unlocks a perk (daily present, tips, visits).
   3. Photo mode: a free camera round you, poses, a framed snapshot you can save or share, a small album.
   Save: save.quest {w, n, claimed, h, star2}, save.stars, save.friend {id: points}, save.friendDay {id: day},
         save.story {id: hearts told}, save.bigKey, save.bigHelps. The album lives on this device only (localStorage). */
(function () {
  const $ = id => document.getElementById(id);
  let X, G, save;

  /* ================= 1. family quests ================= */
  /* `goal` is what one person can do in a gentle week. The real goal grows with how many people joined in last week
     (`grow` says how fast: the museum and favours grow slowly because there is only so much to give). Reaching the goal
     earns a quest star; reaching twice the goal earns a second one. save.quest = { w, n, claimed, h, star2 }: h is how
     many helpers the goal was sized for (missing = not looked up yet, counts as one), star2 = second star claimed. */
  const QUESTS = [
    { k: 'fish', goal: 60, grow: 1, text: g => `Catch ${g} fish together`, unit: 'fish' },
    { k: 'water', goal: 30, grow: 1, text: (g, w) => `Catch ${g} fish from the ${w} together`, unit: 'fish' },
    { k: 'metres', goal: 25, grow: 1, text: g => `Land ${g} metres of fish together`, unit: 'm' },
    { k: 'rare', goal: 10, grow: 1, text: g => `Catch ${g} rare (or rarer) fish together`, unit: 'fish' },
    { k: 'bugs', goal: 20, grow: 1, text: g => `Net ${g} bugs together`, unit: 'bugs' },
    { k: 'beach', goal: 30, grow: 1, text: g => `Gather ${g} shells, treasures and sea creatures together`, unit: 'finds' },
    { k: 'donate', goal: 12, grow: .3, text: g => `Give the museum ${g} new things together`, unit: 'things' },
    { k: 'help', goal: 8, grow: .5, text: g => `Bring islanders ${g} things they asked for, together`, unit: 'favours' }
  ];
  const GF = (window.NN_ECON && NN_ECON.GIFTS) || {}, GQ = GF.quest || {};   // gift amounts live in econdata.js; the numbers after || are only for a missing table
  const REWARD = GQ.first || { shells: 500, bait: 5 }, REWARD2 = GQ.second || { shells: 300, bait: 5 }, STRETCH = 2, HELPERS_MAX = 8;
  const BESTIE = GF.bestFriends != null ? GF.bestFriends : 600, BIG_HELP = GF.bigHelp != null ? GF.bigHelp : 400, DAILY = GF.daily || { base: 20, perHeart: 15, bait: 1 };
  let fam = [], famWeek = -1, loading = false;
  const pickQ = week => QUESTS[Math.floor(X.hash32(week * 131 + 7) * QUESTS.length) % QUESTS.length];
  /* the goal for h helpers: one helper (or not known, or playing on your own) gets the plain goal */
  function goalFor(q, h) { h = Math.max(1, Math.min(HELPERS_MAX, Math.floor(Number(h)) || 1)); const g = q.goal * (1 + (h - 1) * .8 * q.grow); return g >= 40 ? Math.round(g / 5) * 5 : Math.round(g); }
  function quest(week, h) { const q = pickQ(week), ws = Object.keys(X.INFO.waters).filter(k => k !== 'open'), w = ws[Math.floor(X.hash32(week * 57 + 3) * ws.length) % ws.length];
    if (h === undefined) h = save && save.quest && save.quest.w === week ? save.quest.h : 1; const goal = goalFor(q, h);
    return { k: q.k, goal, goal2: goal * STRETCH, base: q.goal, helpers: Math.max(1, Math.min(HELPERS_MAX, Math.floor(Number(h)) || 1)), unit: q.unit, water: w, text: q.text(goal, X.INFO.waters[w]) }; }
  function mine() { const w = X.weekIdx(); if (!save.quest || save.quest.w !== w) { const old = save.quest; save.quest = { w, n: 0, claimed: false }; if (old && old.n > 0 && !(old.claimed && old.star2)) settleOld(old); } return save.quest; }
  const shown = n => Math.floor(n * 10) / 10;
  function total() { const me = window.ONLINE ? ONLINE.myId() : null; let t = mine().n; if (famWeek === mine().w) for (const r of fam) if (r.user_id !== me) t += r.n; return t; }
  /* how many people really joined in during a week: anyone who did at least a tenth of the one-person goal */
  async function helpersOf(week) { const rows = await ONLINE.board('quest-' + week, 50), need = pickQ(week).goal * .1; return Math.max(1, rows.filter(r => Number(r.value) / 10 >= need).length); }
  let famSig = '', famAt = 0;
  const questOn = () => { const p = document.getElementById('panel'); return !!(p && p.classList.contains('on') && X.cur && X.cur.tab === 'quest'); };
  async function load() {
    if (loading || !window.ONLINE || !ONLINE.board || Date.now() - famAt < 2500) return; loading = true; const w = mine().w;
    try { if (!save.quest.h) { const h = await helpersOf(w - 1); if (save.quest.w === w && !save.quest.h) { save.quest.h = h; X.writeSave(); } } } catch (e) {}
    try { const rows = await ONLINE.board('quest-' + w, 50); fam = rows.map(r => ({ user_id: r.user_id, name: (r.profiles && r.profiles.display) || r.hero || 'Family', n: Number(r.value) / 10 })); famWeek = w; } catch (e) {}
    loading = false; famAt = Date.now(); announce();
    /* the Quest tab draws first and asks afterwards: when the family's numbers turn out different, draw it again */
    { const sig = famWeek + '|' + fam.map(r => r.user_id + ':' + r.n).sort().join(','); if (sig !== famSig) { famSig = sig; if (questOn() && X.rerender) X.rerender(); } }
  }
  /* last week's quest: if the family made it and I helped but never claimed, the reward still comes */
  async function settleOld(old) {
    if (!window.ONLINE || !ONLINE.board) return;
    try { const rows = await ONLINE.board('quest-' + old.w, 50), t = rows.reduce((a, r) => a + Number(r.value) / 10, 0), q = quest(old.w, old.h || 1);
      const one = !old.claimed && t >= q.goal, two = !old.star2 && t >= q.goal2;
      if (one) give(REWARD); if (two) give(REWARD2);
      if (one || two) X.toast(`🌟 Last week\u2019s family quest ${two ? 'went twice as far as it needed to' : 'was finished'}! Your reward is here.`, 4200); } catch (e) {}
  }
  function give(r) { r = r || REWARD; X.wallet.earn(r.shells, 'gift'); save.bait += r.bait; save.stars = (save.stars || 0) + 1; X.writeSave(); X.AU.sfx('rare'); }
  function announce() { const q = quest(mine().w), t = total(); if (t < q.goal || mine().n <= 0) return;
    const flag = 'nibblenook-quest-done-' + mine().w, flag2 = 'nibblenook-quest-twice-' + mine().w;
    if (!localStorage.getItem(flag)) { localStorage.setItem(flag, '1'); if (!mine().claimed) X.toast('🌟 The family quest is complete! Claim your reward at the notice board.', 5000); if (window.ONLINE && fam.length) ONLINE.event('quest', { text: q.text }); }
    else if (t >= q.goal2 && !localStorage.getItem(flag2)) { localStorage.setItem(flag2, '1'); if (!mine().star2) X.toast('🌟🌟 Twice the family quest! A second star is waiting at the notice board.', 5000); } }
  function add(n) {
    const q = quest(mine().w), before = total(); save.quest.n = Math.round((save.quest.n + n) * 10) / 10; X.writeSave();
    if (window.ONLINE) ONLINE.event('questN', { board: 'quest-' + save.quest.w, n: Math.round(save.quest.n * 10) });
    const after = total(); for (const m of [.25, .5, .75]) if (before < q.goal * m && after >= q.goal * m) X.toast(`🌟 Family quest: ${Math.round(m * 100)}% of the way there!`, 3000);
    if ((before < q.goal && after >= q.goal) || (before < q.goal2 && after >= q.goal2)) announce();
  }
  function questHTML() {
    const q = quest(mine().w), all = total(), done = all >= q.goal, twice = all >= q.goal2, m = mine(), me = window.ONLINE ? ONLINE.myId() : null;
    const rows = [{ name: 'You', n: m.n }, ...(famWeek === m.w ? fam.filter(r => r.user_id !== me) : [])].filter(r => r.n > 0).sort((a, b) => b.n - a.n);
    const left = Math.max(0, Math.ceil(((m.w + 1) * 604800000 + 345600000 - Date.now()) / 86400000));
    const rw = r => `🐚 ${r.shells}, ${r.bait} bait and a quest star`, bar = (t, g, tx) => `<div class="prog"><i style="width:${Math.min(100, t / g * 100)}%"></i><b>${shown(Math.min(t, g))} / ${g} ${q.unit}${tx}</b></div>`;
    const claim = (k, title, r) => `<div class="row"><div class="grow"><b>${title}</b><small>${rw(r)} for everyone who helped.</small></div><button class="btn p" data-qclaim="${k}">Claim</button></div>`;
    setTimeout(load, 0);
    return `<p>One goal for the whole family each week. Everything you each do counts towards it, whenever you play.</p>
      <div class="sec">This week · ${left} day${left === 1 ? '' : 's'} left</div><p><b>${q.text}</b></p>
      ${bar(all, q.goal, done ? ' · done!' : '')}
      ${done ? (m.n <= 0 ? '<p>The family finished it! Join in to share the reward.</p>' : m.claimed ? '<p>✅ You\u2019ve claimed this week\u2019s reward.</p>' : claim(1, '🎁 Quest complete!', REWARD)) : `<p class="small dim">Reward for everyone who helps: ${rw(REWARD)}.</p>`}
      ${done ? `<div class="sec">🌟🌟 Going further (only if you feel like it)</div>${bar(all, q.goal2, twice ? ' · done!' : '')}${twice && m.n > 0 ? (m.star2 ? '<p>✅ Second star claimed. A new quest starts on Monday.</p>' : claim(2, '🎁 Twice the goal!', REWARD2)) : `<p class="small dim">Reach twice the goal for a second star: ${rw(REWARD2)}.</p>`}` : ''}
      <p class="small dim">${q.helpers > 1 ? `This goal is sized for ${q.helpers} helpers, because that many joined in last week.` : 'This goal is sized for one helper. It grows a little when more of the family join in.'} Twice the goal earns a second star.</p>
      <div class="sec">Who has helped</div>${rows.map(r => `<div class="row"><div class="grow"><b>${X.esc(r.name)}</b></div><b>${shown(r.n)} ${q.unit}</b></div>`).join('') || '<p class="dim">No one yet. Be the first!</p>'}
      <p class="small dim">🌟 Your quest stars: <b>${save.stars || 0}</b></p>`;
  }
  function questClick(e, rerender) { const b = e.target.closest('[data-qclaim]'); if (!b) return; const q = quest(mine().w), m = mine(), two = b.dataset.qclaim === '2'; if (m.n <= 0) return;
    if (two) { if (m.star2 || total() < q.goal2) return; m.star2 = true; give(REWARD2); } else { if (m.claimed || total() < q.goal) return; m.claimed = true; give(REWARD); }
    const r = two ? REWARD2 : REWARD; X.toast(`🌟 🐚 ${r.shells}, ${r.bait} bait and a quest star!`, 3600); rerender(); }

  /* ================= 2. islander friendships ================= */
  const HEARTS = [3, 8, 15, 25, 40];   // points needed for each heart
  const STORY = {
    pip: ['You know what? You\u2019re fun. I\u2019m going to count you as a friend. Ribbit!',
      'I\u2019ll tell you a secret: I\u2019m scared of the deep end of the pond. I sit on my lily pad and pretend I\u2019m guarding it. From now on I\u2019ll save you a little present each day.',
      'When I was a tadpole I got swept all the way down the river in a storm. Barnaby scooped me out with a soup ladle! That\u2019s why I watch the water so closely. I\u2019ll tell you what I see out there.',
      'I\u2019ve been practising a song for the summer festival. It only has one note so far, but it\u2019s a good note. Could I come and practise at your nook sometimes?',
      'I did it! I swam right across the deep end this morning. I only did it because I thought, "what would my best friend do?" That\u2019s you. Best friends forever, ribbit!'],
    marigold: ['It is so nice to have someone to wave at, dear. Let\u2019s be friends.',
      'I plant a marigold for every friend I make. Yours is the tall one by my door. I\u2019ll put a little something aside for you each day.',
      'Long ago I flew south every winter. One year I landed here to rest my wings, and I just... never left. I know these shores well. Ask me what\u2019s about.',
      'I bake when I can\u2019t sleep. Last night it was nine seed loaves. Nine! I shall bring one round to your nook, if I may pop in now and then.',
      'I used to wonder if I should have kept flying. Then you came along and filled this island with life. I\u2019m exactly where I belong, dear. Thank you.'],
    tuck: ['Mm. You come by often. I like that. Friends, then. No rush.',
      'I\u2019m a hundred and four, you know. Or a hundred and six. I\u2019ll keep a small thing for you each day. Remind me.',
      'I sailed on a ship called the Slow Hello. Took us nine years to cross the sea. Saw every fish there is. I\u2019ll tell you which are near.',
      'My old ship\u2019s bell is in my shell somewhere. I ring it when the house is too quiet. Perhaps I\u2019ll visit yours instead. It sounds lively.',
      'In all my years I\u2019ve learned one thing worth keeping: go slowly, and go with a friend. I\u2019m glad it\u2019s you. Mm. Very glad.']
  };
  const PERK = ['', 'a small present every island day', 'tips about what\u2019s out there right now', 'visits to your nook', 'a best friend forever'];
  const pts = id => (save.friend && save.friend[id]) || 0, hearts = id => HEARTS.filter(h => pts(id) >= h).length;
  const heartStr = id => '♥'.repeat(hearts(id)) + '♡'.repeat(5 - hearts(id));
  function gain(id, n) { save.friend = save.friend || {}; save.friend[id] = pts(id) + n; X.writeSave(); }
  /* called at the start of every chat with an islander; true means "I have said something, stop" */
  function meet(v, n) {
    if (!STORY[v.id]) return false; save.friendDay = save.friendDay || {}; save.story = save.story || {};
    const day = G.clock.day, first = save.friendDay[v.id] !== day;
    if (first) { save.friendDay[v.id] = day; gain(v.id, 1); }
    const h = hearts(v.id), told = save.story[v.id] || 0;
    if (h > told) { save.story[v.id] = told + 1; if (told + 1 === 5) { X.wallet.earn(BESTIE, 'gift'); if (window.ONLINE) ONLINE.event('bestie', { who: v.name }); } X.writeSave(); X.AU.sfx('rare');
      X.say(`${v.name} ${heartStr(v.id)}`, `${STORY[v.id][told]}\n💛 Heart ${told + 1} of 5${PERK[told] ? ': ' + PERK[told] : ''}${told + 1 === 5 ? ' · 🐚 ' + BESTIE.toLocaleString() : ''}.${told + 1 < 5 && PERK[told + 1] ? `\nAt ${['', 'two', 'three', 'four', 'five'][told + 1]} hearts: ${PERK[told + 1]}.` : ''}`, [{ t: 'Aww!', p: true, go: () => X.talkVillager(n) }], n); return true; }
    if (first && h >= 2) { const sh = DAILY.base + h * DAILY.perHeart; X.wallet.earn(sh, 'gift'); save.bait += DAILY.bait; X.writeSave(); X.AU.sfx('coin'); X.toast(`${v.name} saved you a present: 🐚 ${sh} and some bait.`, 3000); }
    return false;
  }
  /* an extra line for their greeting once you're close enough for tips */
  function tip(v) { if (hearts(v.id) < 3) return ''; const out = X.FISH.filter(f => !save.journal[f.id] && X.isOut(f)); if (!out.length) return ''; const f = out[Math.floor(X.hash32(G.clock.day * 7 + v.id.length) * out.length) % out.length]; return ` Psst: there\u2019s something you haven\u2019t caught ${X.whenHint(f)} right now.`; }

  /* a friend with three hearts or more sometimes drops in at your nook */
  let guest = null;
  function guestCheck() {
    const home = G.interior && G.interior.kind === 'nook' && !G.visiting;
    if (!home) { if (guest) { if (guest.g.parent) guest.g.parent.remove(guest.g); const i = X.npcs.indexOf(guest); if (i >= 0) X.npcs.splice(i, 1); guest = null; } return; }
    if (guest || guestCheck.area === G.area + G.clock.day + G.clock.part) return; guestCheck.area = G.area + G.clock.day + G.clock.part;
    const friends = X.VILLAGERS.filter(v => STORY[v.id] && hearts(v.id) >= 3); if (!friends.length) return;
    const v = friends[Math.floor(X.hash32(G.clock.day * 13 + X.PARTS.indexOf(G.clock.part)) * (friends.length + 1))]; if (!v) return;   // some visits, not every time
    const r = G.interior, sp = r.spawn; guest = X.addNPC(v.kind, v.name, sp.x + 1.6, sp.z - 1.2, Math.PI, r.scene); guest.fixed = true; guest.guest = v;
  }
  function guestTalk() {
    const v = guest.guest, charm = window.NNNook ? NNNook.charm(save.nook) : 0;
    const line = charm > 400 ? 'I could stay here all day. It\u2019s like a little museum of you!' : charm > 120 ? 'It\u2019s getting so cosy in here. I love what you\u2019ve done.' : 'What a snug little nook. I can\u2019t wait to see what you do with it.';
    X.say(`${v.name} ${heartStr(v.id)}`, `${v.kind === 'turtle' ? 'Mm. ' : v.kind === 'frog' ? 'Ribbit! ' : 'Hello, dear! '}${line}`, [], guest);
  }

  /* ================= 3. photo mode ================= */
  let bar = null, shot = null, pose = 0;
  /* The album is kept on this device, one per player ('nibblenook-album-<player id>'), so someone else signing in
     on a shared phone never sees your photos. An album from before that (plain 'nibblenook-album') moves to the
     first player who opens theirs. */
  const ALBUM = 'nibblenook-album';
  const albumKey = () => { let id = null; try { id = (window.ONLINE && ONLINE.myId && ONLINE.myId()) || localStorage.getItem('nibblenook-localid'); } catch (e) {} return ALBUM + '-' + (id || 'local'); };
  const album = () => { try { const k = albumKey(); let v = localStorage.getItem(k); if (v == null) { const old = localStorage.getItem(ALBUM); if (old != null) { localStorage.setItem(k, old); localStorage.removeItem(ALBUM); v = old; } } return JSON.parse(v) || []; } catch (e) { return []; } };
  function bestFish() { let best = null; for (const id of Object.keys(save.journal)) { const j = save.journal[id], f = X.BYID[id]; if (f && (!best || (j.last || j.first || 0) > best.t)) best = { f, t: j.last || j.first || 0, cm: j.best, gold: !!j.gold }; } return best; }
  function setPose(i) {
    pose = i; const me = X.me; if (me.userData.held) { me.remove(me.userData.held); me.userData.held = null; } G.netOut = false;
    if (i === 1) { const b = bestFish(); if (b) { X.showOff(me, b.f, b.gold); me.userData.heldT = 1e9; } else { X.toast('Catch a fish first, then you can hold it up!'); pose = 0; } }
    bar.querySelectorAll('[data-pose]').forEach(b => b.classList.toggle('p', +b.dataset.pose === pose));
  }
  function openPhoto() {
    if (G.fish || G.view || G.deco) return; X.closeAll();
    G.photo = { yaw: G.ry, pitch: .16, d: 7.5 }; document.body.classList.add('photo'); bar.classList.add('on'); setPose(0);
    X.toast('Drag to look around, pinch or scroll to zoom.', 2600);
  }
  function closePhoto() { if (!G.photo) return; setPose(0); G.photo = null; document.body.classList.remove('photo'); bar.classList.remove('on'); shot.classList.remove('on'); }
  function snap() {
    const cv = $('cv'); X.R.render(G.scene, X.cam);   // draw now so the picture is still in the buffer
    const W = Math.min(1280, cv.width), H = Math.round(W * cv.height / cv.width), pad = Math.round(W * .03), foot = Math.round(W * .1);
    const out = document.createElement('canvas'); out.width = W + pad * 2; out.height = H + pad + foot; const g = out.getContext('2d');
    g.fillStyle = '#fffaf0'; g.fillRect(0, 0, out.width, out.height); g.drawImage(cv, pad, pad, W, H);
    g.strokeStyle = '#4a3526'; g.lineWidth = Math.max(2, W * .004); g.strokeRect(pad, pad, W, H);
    const c = G.clock, where = G.interior ? (G.interior.kind === 'museum' ? 'the Museum' : 'a cosy nook') : 'the island';
    g.fillStyle = '#4a3526'; g.textBaseline = 'middle'; g.font = `700 ${Math.round(foot * .36)}px Fredoka, "Baloo 2", system-ui, sans-serif`; g.textAlign = 'left';
    g.fillText(`${X.G.me.name} · ${where}`, pad * 1.4, H + pad + foot * .38);
    g.font = `500 ${Math.round(foot * .24)}px Fredoka, system-ui, sans-serif`; g.fillStyle = '#8a6a4a'; g.fillText(`${X.INFO.seasons[c.season]}, Day ${c.dayOfSeason} · ${X.PART_NAME[c.part] || c.part}`, pad * 1.4, H + pad + foot * .74);
    g.textAlign = 'right'; g.font = `700 ${Math.round(foot * .3)}px Fredoka, system-ui, sans-serif`; g.fillStyle = '#3f74b8'; g.fillText('🎣 Nibble Nook', out.width - pad * 1.4, H + pad + foot * .52);
    X.AU.sfx('pop'); X.buzz && X.buzz([15]);
    const url = out.toDataURL('image/jpeg', .9);
    try { const th = document.createElement('canvas'); th.width = 320; th.height = Math.round(320 * out.height / out.width); th.getContext('2d').drawImage(out, 0, 0, th.width, th.height); const a = album(); a.unshift(th.toDataURL('image/jpeg', .7)); localStorage.setItem(albumKey(), JSON.stringify(a.slice(0, 8))); } catch (e) {}
    $('phImg').src = url; shot.classList.add('on'); shot._c = out;
  }
  function saveShot() {
    const c = shot._c; if (!c) return;
    c.toBlob(async blob => { const file = new File([blob], 'nibble-nook.jpg', { type: 'image/jpeg' });
      try { if (navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], title: 'Nibble Nook' }); return; } } catch (e) { if (e && e.name === 'AbortError') return; }
      const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'nibble-nook.jpg'; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); }, 'image/jpeg', .92);
  }
  function albumHTML() { const a = album(); return `<div class="row"><div class="grow"><b>📷 Take a photo</b><small>Pose anywhere on the island, then save or share the picture.</small></div><button class="btn p" data-photo>Camera</button></div>
    <div class="sec">Your album</div>${a.length ? `<div class="album">${a.map(u => `<img src="${u}" alt="">`).join('')}</div><p class="small dim">The album keeps your last ${a.length === 8 ? 'eight' : 'few'} photos on this device. Save the ones you love to your phone.</p>` : '<p class="dim">No photos yet.</p>'}`; }

  /* ================= 4. the Big One ================= */
  /* A giant that circles off the end of the pier on some parts of the day, but only while family are on the island
     with you. Anyone can hook it; it only comes in while at least one other person within HELP_R holds "Help reel!".
     Who judges: the person who hooked it. Their device counts helpers (other players' state.hb) and decides the catch;
     it then tells everyone once ('big' message) and helpers reward themselves. Each device keeps its own copy of the
     shadow, and hides it while someone nearby is already reeling theirs. save.bigKey = the day part I last finished one,
     save.bigHelps = times I helped land it. */
  const BIG_ODDS = .09;   // share of day parts it shows up in: about one or two sightings a real day (there are 16 day parts in one)
  const HELP_R = 26; let bigS = null, helpedT = -99, landedAt = 0;
  const bigKey = c => c.day * 4 + X.PARTS.indexOf(c.part), bigOn = c => X.hash32(bigKey(c) * 53 + 17) < BIG_ODDS;
  /* family close by who are reeling it right now. Someone whose phone is locked or whose tab is hidden (the hub marks them
     away) has let go: their last position message still says "reeling", but nobody is holding that rod. */
  const bgSeen = {};   // player id -> G.t when they were last seen reeling the Big One (a 'big' message is only believed from them)
  function reelers() { const out = []; for (const p of X.peerViews.values()) { const pr = X.NET.peers().get(p.id); if (!pr || pr.away) continue; const st = pr.state; if (st && st.bg && p.area === G.area && Math.hypot(st.x - G.px, st.z - G.pz) < HELP_R) out.push(p); } return out; }
  function bigSeen() { for (const [id, p] of X.NET.peers()) { const st = p.state; if (st && st.bg && !p.away) bgSeen[id] = G.t; } }
  function bigHelp() { let n = 0; for (const [id, p] of X.NET.peers()) { const st = p.state; if (st && st.hb && st.a === G.area && Math.hypot(st.x - G.px, st.z - G.pz) < HELP_R + 4) n++; } return n; }
  /* Where it is, read from the world: off the end of the pier (SPOTS.pierEnd), out along the line the pier runs. */
  const BIG_NEAR = 70;    // the fish itself is only drawn for players this close to the pier end; the call and the map mark reach the whole island
  const BIG_OUT = [6, 4, 8, 2.5], BIG_ACROSS = 5, BIG_ALONG = 2.5;   // how far beyond the pier end its circle sits, and the circle's size
  function bigPier() { const Wd = X.Wd, S = Wd.SPOTS, e = S.pierEnd || S.boat; let dx = 0, dz = 1;
    try { const P = Wd.PIER && Wd.PIER(); if (P) { dx = e.x - (P.x0 + P.x1) / 2; dz = e.z - (P.z0 + P.z1) / 2; } else if (S.pierEnd) { dx = e.x - S.boat.x; dz = e.z - S.boat.z; } } catch (err) {}
    const l = Math.hypot(dx, dz) || 1; return { x: e.x, z: e.z, ux: dx / l, uz: dz / l }; }
  function bigSpot() { const E = bigPier(), t = G.t * .12, a = Math.cos(t) * BIG_ACROSS, b = Math.sin(t * 1.3) * BIG_ALONG;
    for (const d of BIG_OUT) { const x = E.x + E.ux * (d + b) - E.uz * a, z = E.z + E.uz * (d + b) + E.ux * a, w = X.Wd.waterAt(x, z); if (w && w.depth > .45) return { x, z, w }; } return null; }
  /* family reeling it anywhere on the island (reelers() is only those close enough to help) */
  function bigHooked() { for (const p of X.NET.peers().values()) { const st = p.state; if (st && st.bg && st.a === 'island' && !p.away) return p; } return null; }
  /* a gentle call for everyone on the island: a quiet news line when you are far off, never a popup */
  function bigCall(msg, ms) { const quiet = document.body.classList.contains('quiet'); if (X.news && !quiet) X.news(msg, ms); else X.toast(msg, Math.min(ms, 4200)); }
  const BIG_CALL_WAIT = 4.5, BIG_CALL_AGAIN = 90;   // seconds before the island-wide call, and before its one reminder
  let bigMark = null; const bigWait = {}, bigSaid = {}, bigTell = k => bigSaid[k] ? false : (bigSaid[k] = 1);   // each call is made once per sighting on this device
  function bigUpdate() {
    const c = G.clock, NET = X.NET; if (!c || !NET) return; bigSeen(); const key = bigKey(c), busy = reelers();
    const want = G.area === 'island' && NET.count() > 0 && bigOn(c) && save.bigKey !== key && save.bigWeek !== X.weekIdx() && !busy.length;   // and each player can land only one a real week
    if (bigS && !G.shadows.includes(bigS)) bigS = null;   // it was caught, lost or tidied away
    if (bigS && !want && !(G.fish && G.fish.target === bigS)) { X.removeShadow(bigS); bigS = null; }
    const E = bigPier(), far = Math.hypot(G.px - E.x, G.pz - E.z), hooked = G.area === 'island' && NET.count() > 0 ? bigHooked() : null;
    bigMark = want || hooked ? { x: E.x + E.ux * BIG_OUT[0], z: E.z + E.uz * BIG_OUT[0] } : null;   // on everyone's map, wherever they are
    if (!bigS && want && far < BIG_NEAR) { const sp = bigSpot(); if (sp) { bigS = X.makeShadow(sp.x, sp.z, sp.w, X.BYID[X.BIG_ID]); bigS.gold = false; bigS.life = 1e9; bigS.m.scale.multiplyScalar(1.9); G.shadows.push(bigS); } }
    if (want && !bigSaid['on' + key]) {
      if (far < BIG_NEAR) { bigSaid['on' + key] = 1; X.AU.sfx('rare'); X.toast('🐋 Something enormous is circling off the end of the pier… it will take two of you!', 5200); }
      else if (!bigWait[key]) bigWait[key] = G.t + BIG_CALL_WAIT;   // it often shows up the moment family arrive: let "… arrived on the island" be read first
      else if (G.t >= bigWait[key]) { bigSaid['on' + key] = 1; bigWait[key] = G.t + BIG_CALL_AGAIN; X.AU.sfx('chime'); bigCall('🐋 A call drifts up from the harbour: something enormous is circling off the end of the pier. It will take two of you! (🐋 on the map)', 9000); } }
    else if (want && far >= BIG_NEAR && bigWait[key] && G.t >= bigWait[key] && bigTell('again' + key)) bigCall('🐋 The giant is still circling off the end of the pier. Bring someone along!', 7000);   // one quiet reminder, then the map mark is enough
    if (hooked && !busy.length && !(G.fish && G.fish.target === bigS) && bigTell('far' + key)) { bigSaid['on' + key] = 1; X.AU.sfx('chime'); bigCall(`🐋 ${hooked.name || 'Someone'} has hooked the Big One off the pier! Come to the pier end and hold Help reel!`, 9000); }
    // helping someone else
    G.helpBig = !!(busy.length && G.holding && !G.fish && !X.uiOpen()); if (G.helpBig) helpedT = G.t;
    if (busy.length && bigTell('help' + key)) { bigSaid['far' + key] = 1; X.toast(`🐋 ${X.esc(busy[0].name || 'Someone')} hooked the Big One! Hold Help reel!`, 4200); }
  }
  function bigLanded(cm) {
    save.bigKey = bigKey(G.clock); save.bigWeek = X.weekIdx(); X.writeSave(); const n = bigHelp(); X.NET.event('big', { cm: Math.round(cm) });
    if (window.ONLINE) ONLINE.event('bigone', { cm: Math.round(cm), n });
  }
  function bigNews(kind, p, d, name) {
    if (kind === 'status') { if (d === 'elsewhere' && p == null && X.NET && X.NET.status === 'elsewhere') X.say('Nibble Nook', 'You\u2019re also playing on another device, so family can\u2019t see you from this one.', [{ t: 'Play here', p: true, go: () => X.NET.takeOver() }, { t: 'OK' }]); return; }
    /* "I landed the Big One" is only believed from a family member on the island who was seen reeling it in the last
       half minute, with a size a Big One can have. Anything else is ignored: it cannot end a sighting or pay a helper. */
    if (kind !== 'big' || !d || typeof d !== 'object' || typeof d.cm !== 'number' || !isFinite(d.cm) || !p || p.id == null) return;
    { const f = X.BYID[X.BIG_ID], seen = bgSeen[p.id]; if (seen == null || G.t - seen > 30 || !f || d.cm < f.size[0] * .8 || d.cm > f.size[1] * 1.35) return; }
    if (Date.now() - landedAt < 20000) return; landedAt = Date.now(); delete bgSeen[p.id];
    save.bigKey = bigKey(G.clock);
    if (G.t - helpedT < 12) { save.bigHelps = (save.bigHelps || 0) + 1; X.wallet.earn(BIG_HELP, 'gift'); X.AU.sfx('rare'); X.buzz && X.buzz([30, 60, 30]); X.toast(`🐋 You helped ${X.esc(name)} land the Big One! ${Math.round(d.cm)} cm. 🐚 ${BIG_HELP} for your strong arms.`, 6000); }
    else (X.news || X.toast)(`🐋 ${X.esc(name)} landed the Big One! ${Math.round(d.cm)} cm.`, 5000);
    X.writeSave();
  }

  window.NNSocial = {
    meet, tip, hearts, heartStr, openPhoto, closePhoto, quest: () => quest(mine().w),
    /* for visitors.js and others who stand about: is the Big One out or being fought, and where (so nobody takes the
       action button at the pier end meanwhile) */
    bigBusy: () => { try { if (!X || !G || G.area !== 'island') return null; if (!(bigS || bigMark || reelers().length || (G.fish && G.fish.target && G.fish.target.f && G.fish.target.f.id === X.BIG_ID))) return null; const E = bigPier(); return { x: E.x, z: E.z }; } catch (e) { return null; } },
    init(x) {
      X = x; G = X.G; save = X.save;
      // quests
      X.on('caught', (f, cm) => { save = X.save; const q = quest(mine().w); if (q.k === 'fish' || (q.k === 'water' && f.water === q.water) || (q.k === 'rare' && f.rarity >= 3)) add(1); else if (q.k === 'metres') add(Math.round(cm) / 100); });
      X.on('foundme', f => { save = X.save; const q = quest(mine().w); if ((q.k === 'bugs' && f.kind === 'bug') || (q.k === 'beach' && f.kind !== 'bug')) add(1); });
      X.on('donated', () => { save = X.save; if (quest(mine().w).k === 'donate') add(1); });
      X.on('helped', v => { save = X.save; if (quest(mine().w).k === 'help') add(1); gain(v.id, 3); });
      X.boardTabs.push({ k: 'quest', n: 'Quest', render: questHTML, click: questClick });
      X.on('ready', () => { save = X.save; mine(); load(); });
      // friendships
      X.hooks.interact.push(() => guest && G.interior && guest.scene === G.scene && Math.hypot(G.px - guest.g.position.x, G.pz - guest.g.position.z) < 2.2 ? { label: 'Talk', go: guestTalk } : null);
      X.hooks.update.push(() => { save = X.save; if (G.clock) guestCheck(); });
      // the Big One
      X.bigHelp = bigHelp; X.on('bigLanded', bigLanded); X.on('net', bigNews);
      X.hooks.update.push(() => { save = X.save; bigUpdate(); });
      X.hooks.interact.unshift(() => !G.fish && G.area === 'island' && reelers().length ? { label: 'Help reel!', go() {} } : null);
      X.hooks.marks.push(m => { if (bigS) m.push({ x: bigS.x, z: bigS.z, i: '🐋', n: 'The Big One' }); else if (bigMark && G.area === 'island') m.push({ x: bigMark.x, z: bigMark.z, i: '🐋', n: 'The Big One' }); });
      // photo mode
      bar = document.createElement('div'); bar.id = 'photobar';
      bar.innerHTML = `<button class="btn" data-pose="0">🧍 Stand</button><button class="btn" data-pose="1">🐟 Hold a fish</button><button class="round shutter" id="phSnap" aria-label="Take the photo">📷</button><button class="btn" id="phX">Done</button>`;
      document.body.appendChild(bar);
      shot = document.createElement('div'); shot.id = 'photoshot'; shot.className = 'ov';
      shot.innerHTML = `<div class="sheet"><div class="pbody"><img id="phImg" alt="Your photo"><p class="small dim" id="phHow">Saved to your album. To keep it for good, save it to your device.</p><div class="btns"><button class="btn p" id="phSave">Save or share</button><button class="btn" id="phAgain">Take another</button></div></div></div>`;
      document.body.appendChild(shot);
      bar.addEventListener('click', e => { const b = e.target.closest('[data-pose]'); if (b) { X.AU.sfx('ui'); setPose(+b.dataset.pose); } });
      $('phSnap').onclick = snap; $('phX').onclick = () => { X.AU.sfx('ui'); closePhoto(); }; $('phSave').onclick = saveShot; $('phAgain').onclick = () => shot.classList.remove('on');
      X.menuTabs.push({ k: 'photo', n: 'Photos', tab: 'me', chip: 'Photos', order: 30, render: albumHTML, click(e) { if (e.target.closest('[data-photo]')) openPhoto(); } });
      addEventListener('keydown', e => { if (e.code === 'KeyC' && G.started && !X.uiOpen() && !G.photo) openPhoto(); });
    }
  };
})();
