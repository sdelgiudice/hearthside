'use strict';
/* ============ Nibble Nook · the long journey ============
   NNProgress adds gentle long-term goals. Nothing here is ever needed, timed or lost.
   1. Angler rank: points worked out afresh from what the save already holds (catches, species, golden fish, size
      medals, finds, donations, favours, friendships, family things), so old saves are credited fairly and nothing can be
      counted twice. save.rankSeen = the highest rank whose welcome gift has been paid.
   2. Stamp book: about 44 long goals read from the save. save.stamps = ids already stamped (the reward is paid on stamping).
   3. Size medals: bronze / silver / gold by where your biggest of a species falls in its size range, and a small
      selling bonus for big fish (X.sizeMul, used by price() in game.js).
   4. Lifetime stats. save.life = { earned, spent, helped } counted from now on (old saves get a fair starting guess).
   5. Things to spend shells on late in the game: titles (save.titles = owned, save.title = worn), the family Island Fund
      on the notice board (save.fund = { n: shells given, got: [milestones claimed] }, board `fund`, family total = sum),
      and a picnic basket of bait for everyone on the island right now.
   Menu > Journey shows it all. Boards: `rank` (points), `fund` (shells given). Both are posted through the existing
   'questN' event of online.js, which is simply "post this number to this board". */
(function () {
  const $ = id => document.getElementById(id);
  let X, G, save, FISH = [], BYID = {}, FINDS = {}, FL = [];

  /* ================= numbers to tune ================= */
  /* keep RANKS in step with the copy in entry.js (the family board shows the rank name) */
  const RANKS = [
    { n: 'Barefoot Beginner', at: 0, i: '🌱' }, { n: 'Pond Dabbler', at: 30, i: '🪷' }, { n: 'Minnow Minder', at: 100, i: '🐟' },
    { n: 'Reed Rambler', at: 250, i: '🌾' }, { n: 'Brook Wanderer', at: 500, i: '🥾' }, { n: 'Tide Watcher', at: 900, i: '🌊' },
    { n: 'Pier Regular', at: 1500, i: '⚓' }, { n: 'River Reader', at: 2400, i: '📖' }, { n: 'Reef Rover', at: 3800, i: '🪸' },
    { n: 'Lantern Angler', at: 5800, i: '🏮' }, { n: 'Storm Caster', at: 8500, i: '⛈️' }, { n: 'Deepwater Hand', at: 12500, i: '🐙' },
    { n: 'Moonwood Master', at: 18000, i: '🌙' }, { n: 'Keeper of the Cove', at: 27000, i: '🗝️' }, { n: 'Island Legend', at: 40000, i: '👑' }
  ];
  const RANK_SHELLS = [0, 50, 100, 150, 250, 400, 600, 800, 1100, 1500, 2000, 2600, 3300, 4200, 6000];
  const RANK_BAIT = [0, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 8, 8, 10, 15];
  const P = {
    catch: [0, 1, 2, 4, 8, 20],          // every fish landed, by rarity
    first: [0, 10, 20, 40, 80, 200],     // a species for the first time
    gold: 15, goldFirst: 50,             // every golden fish; a species' first golden one
    medal: [0, 5, 15, 40],               // your best size medal for a species (bronze, silver, gold)
    find: [0, 1, 1, 2, 4, 8], findFirst: 5,   // every find; a new kind of find (x its rarity)
    museum: 15, cabinet: 10, aquarium: 10,    // each thing given
    favour: 12, friend: 3, friendCap: 40,     // each favour; each friendship point up to best friends
    star: 100, bigHelp: 60, stamp: 25, fundPer: 250, fundCap: 2000
  };
  const MEDAL = [null, { n: 'Bronze', i: '🥉', at: .5 }, { n: 'Silver', i: '🥈', at: .75 }, { n: 'Gold', i: '🥇', at: .9 }];
  const SIZE_BONUS = .25, SIZE_FROM = .5;    // selling: nothing below the middle of the range, up to +25% at the very top
  const TITLES = {
    tireless: 'Tireless Angler', everyfish: 'Friend of Every Fish', legend: 'Legend Seeker', sun: 'Sun-Touched', gilded: 'The Gilded Angler',
    whopper: 'Whopper Whisperer', curious: 'Curious Soul', patron: 'Museum Patron', neighbour: 'Good Neighbour', wrangler: 'Big One Wrangler',
    famstar: 'Family Star', islandpatron: 'Island Patron', kite: 'Kite Flyer', lantern: 'Lantern Lighter', heart: 'Heart of the Island', founder: 'Island Founder',
    early: 'Early Riser', puddle: 'Puddle Admiral', naps: 'Captain of Naps', pearl: 'Pearl of the Pier', moon: 'Moonlight Mariner'
  };
  const TITLE_SHOP = [['early', 8000], ['puddle', 20000], ['naps', 40000], ['pearl', 80000], ['moon', 150000]];
  const FUND_STEPS = [
    { at: 5000, n: 'Picnic on the Green', i: '🧺', bait: 10 }, { at: 20000, n: 'Kite Day', i: '🪁', bait: 15, title: 'kite' },
    { at: 50000, n: 'Lantern Night', i: '🏮', bait: 20, title: 'lantern' }, { at: 120000, n: 'Harbour Supper', i: '🍲', bait: 25 },
    { at: 250000, n: 'Grand Island Fair', i: '🎪', bait: 40, title: 'heart' }, { at: 500000, n: 'Founders\u2019 Day', i: '🎆', bait: 60, title: 'founder' }
  ];
  const FUND_GIVE = [500, 2000, 10000], TREAT_PRICE = 600, TREAT_BAIT = 3;
  const HEARTS = [3, 8, 15, 25, 40];   // same as social.js

  /* ================= small helpers ================= */
  const num = n => Math.round(n).toLocaleString();
  const arr = k => Array.isArray(save[k]) ? save[k] : (save[k] = []);
  const life = () => (save.life && typeof save.life === 'object') ? save.life : (save.life = firstLife());
  const fund = () => { if (!save.fund || typeof save.fund !== 'object') save.fund = { n: 0, got: [] }; if (!Array.isArray(save.fund.got)) save.fund.got = []; save.fund.n = Number(save.fund.n) || 0; return save.fund; };
  const big = () => X.BIG_ID || 'the_big_one';
  const solo = () => FISH.filter(f => f.id !== big());            // every goal leaves out the Big One, which needs two people
  const jr = () => save.journal || {};
  const caught = () => (save.stats && save.stats.caught) || 0;
  /* a fair starting guess for an older save: what it holds now plus what its rods and rooms cost */
  function firstLife() { let spent = 0; for (const r of save.rods || []) spent += (X.RODS[r] || {}).price || 0; const sz = (save.nook && save.nook.size) || 0; spent += [0, 2500, 9500, 25500][sz] || 0;
    return { earned: (save.shells || 0) + spent, spent, helped: (save.setGot || []).length, t0: Date.now() }; }
  const favours = () => Math.max(life().helped || 0, (save.setGot || []).length);

  /* ================= size medals ================= */
  const pctOf = (f, cm) => { const span = f.size[1] - f.size[0]; return span > 0 ? Math.max(0, Math.min(1, (cm - f.size[0]) / span)) : 0; };
  const medalAt = p => p >= MEDAL[3].at ? 3 : p >= MEDAL[2].at ? 2 : p >= MEDAL[1].at ? 1 : 0;
  function medalOf(id) { const f = BYID[id], j = jr()[id]; return f && j ? medalAt(pctOf(f, j.best)) : 0; }
  const cmFor = (f, lv) => Math.ceil((f.size[0] + (f.size[1] - f.size[0]) * MEDAL[lv].at) * 10) / 10;
  function medalCount() { const c = [0, 0, 0, 0]; for (const f of FISH) c[medalOf(f.id)]++; return c; }
  function sizeMul(it) { const f = BYID[it.f]; if (!f) return 1; const p = pctOf(f, it.cm); return p <= SIZE_FROM ? 1 : 1 + SIZE_BONUS * (p - SIZE_FROM) / (1 - SIZE_FROM); }
  function sizeNote(it) { const pc = Math.round((sizeMul(it) - 1) * 100); return pc >= 1 ? ` · 📏 big one +${pc}%` : ''; }
  function medalTag(id) { const m = medalOf(id); return m ? `<span class="mdl" title="${MEDAL[m].n} size medal">${MEDAL[m].i}</span>` : ''; }
  function medalNote(id) { const f = BYID[id], m = medalOf(id); if (!f || !jr()[id]) return '';
    const next = m < 3 ? `${MEDAL[m + 1].n.toLowerCase()} from ${cmFor(f, m + 1)} cm` : 'as big as medals go';
    return `<br>Size medal: <b>${m ? MEDAL[m].i + ' ' + MEDAL[m].n : 'none yet'}</b> <span class="small">(${next})</span>`; }

  /* ================= angler rank: points come straight from the save ================= */
  function points() {
    let p = 0; const j = jr();
    for (const id in j) { const f = BYID[id], e = j[id]; if (!f || !e) continue; p += (e.n || 0) * P.catch[f.rarity] + P.first[f.rarity] + (e.gold ? e.gold * P.gold + P.goldFirst : 0) + P.medal[medalAt(pctOf(f, e.best))]; }
    const fj = save.finds || {}; for (const id in fj) { const f = FINDS[id], e = fj[id]; if (!f || !e) continue; p += (e.n || 0) * P.find[f.rarity] + P.findFirst * f.rarity; }
    p += (save.museum || []).length * P.museum + (save.museumF || []).length * P.cabinet + (save.famGiven || []).length * P.aquarium;
    p += favours() * P.favour; for (const k in (save.friend || {})) p += Math.min(P.friendCap, save.friend[k] || 0) * P.friend;
    p += (save.stars || 0) * P.star + (save.bigHelps || 0) * P.bigHelp + arr('stamps').length * P.stamp + Math.min(P.fundCap, Math.floor(fund().n / P.fundPer));
    return Math.floor(p);
  }
  const rankOf = pts => { let r = 0; for (let i = 0; i < RANKS.length; i++) if (pts >= RANKS[i].at) r = i; return r; };
  let lastPts = 0, medalsNow = {}, postedPts = -1;
  function snapshot() { lastPts = points(); for (const id in jr()) medalsNow[id] = medalOf(id); }
  const postKey = () => 'nibblenook-rank-posted-' + ((window.ONLINE && ONLINE.myId && ONLINE.myId()) || '');
  function postRank(force) { if (!window.ONLINE || !ONLINE.event || lastPts <= 0) return; if (!force && Math.abs(lastPts - postedPts) < 25) return; postedPts = lastPts; ONLINE.event('questN', { board: 'rank', n: lastPts }); try { localStorage.setItem(postKey(), String(postedPts)); } catch (e) {} }

  /* ================= stamp book ================= */
  const species = () => solo().filter(f => jr()[f.id]).length;
  const golden = () => solo().filter(f => jr()[f.id] && jr()[f.id].gold).length;
  const legends = () => solo().filter(f => f.rarity === 5);
  const medalN = lv => solo().filter(f => medalOf(f.id) >= lv).length;
  const findN = kind => FL.filter(f => (!kind || f.kind === kind) && (save.finds || {})[f.id]).length;
  const wings = () => Object.keys(X.INFO.waters).filter(w => { const fs = solo().filter(f => f.water === w); return fs.length && fs.every(f => (save.museum || []).includes(f.id)); }).length;
  const SETS = { pip: /^(hat:lily$|[fw]_pip_)/, marigold: /^(hat:sunflower$|[fw]_mar_)/, tuck: /^(hat:souwester$|[fw]_tuck_)/ }, SET_N = 7;
  const setN = v => (save.setGot || []).filter(k => SETS[v].test(k)).length;
  const heartsOf = v => { const p = (save.friend && save.friend[v]) || 0; return Math.max(HEARTS.filter(h => p >= h).length, Math.min(5, (save.story && save.story[v]) || 0)); };
  const GROUPS = [['catch', '🎣 Casting'], ['species', '🐟 Species'], ['gold', '✨ Golden fish'], ['size', '📏 Size medals'], ['finds', '🐚 Finds'], ['museum', '🏛️ Museum'], ['folk', '💛 Islanders'], ['family', '🏝️ Family']];
  let STAMPS = [];
  function buildStamps() {
    const S = (id, g, i, n, t, cur, goal, r) => STAMPS.push({ id, g, i, n, t, cur, goal, r });
    const nSp = solo().length, nLeg = legends().length, nF = FL.length, nW = Object.keys(X.INFO.waters).length, kinds = (window.NN_FINDINFO || {}).kinds || {};
    S('c100', 'catch', '🎣', 'First Hundred', 'Catch 100 fish', caught, 100, { shells: 150 });
    S('c500', 'catch', '🎣', 'Five Hundred Hellos', 'Catch 500 fish', caught, 500, { shells: 500, bait: 5 });
    S('c2000', 'catch', '🎣', 'Two Thousand Tugs', 'Catch 2,000 fish', caught, 2000, { shells: 1500, bait: 10 });
    S('c10000', 'catch', '🎣', 'Ten Thousand Casts', 'Catch 10,000 fish', caught, 10000, { shells: 6000, title: 'tireless' });
    S('s25', 'species', '🐟', 'A Fine Start', 'Find 25 species', species, 25, { shells: 200 });
    S('s50', 'species', '🐟', 'Well Acquainted', 'Find 50 species', species, 50, { shells: 500, bait: 5 });
    S('s100', 'species', '🐟', 'A Hundred Friends', 'Find 100 species', species, Math.min(100, nSp), { shells: 1500, bait: 10 });
    /* eighth pass: with well over 200 kinds of fish, a hundred is no longer nearly everyone, so there is one more step before the full set */
    if (nSp > 220) S('s200', 'species', '🐟', 'Nearly Everyone', 'Find 200 species', species, 200, { shells: 3000, bait: 10 });
    S('sAll', 'species', '🐟', 'Every Fish in the Sea', `Find all ${nSp} species (the Big One is its own stamp)`, species, nSp, { shells: 5000, title: 'everyfish' });
    S('leg', 'species', '🌟', 'Tall Tales, All True', `Catch all ${nLeg} legendary fish`, () => legends().filter(f => jr()[f.id]).length, nLeg, { shells: 2500, title: 'legend' });
    S('g10', 'gold', '✨', 'Golden Ten', 'Catch a golden one of 10 species', golden, 10, { shells: 500 });
    S('g25', 'gold', '✨', 'Golden Shoal', 'Catch a golden one of 25 species', golden, 25, { shells: 1500, bait: 10 });
    S('g50', 'gold', '✨', 'Sunlit Fifty', 'Catch a golden one of 50 species', golden, 50, { shells: 4000, title: 'sun' });
    S('gAll', 'gold', '✨', 'All That Glitters', `Catch a golden one of all ${nSp} species`, golden, nSp, { shells: 10000, title: 'gilded' });
    S('m10', 'size', '🥇', 'Ten Whoppers', 'Earn a gold size medal on 10 species', () => medalN(3), 10, { shells: 400, bait: 5 });
    S('m50', 'size', '🥇', 'Fifty Whoppers', 'Earn a gold size medal on 50 species', () => medalN(3), 50, { shells: 3000, title: 'whopper' });
    S('b100', 'size', '🥉', 'Measured Them All', 'Earn any size medal on 100 species', () => medalN(1), Math.min(100, nSp), { shells: 2000, bait: 10 });
    S('f20', 'finds', '🔎', 'Pockets Full', 'Find 20 kinds of curiosity', () => findN(), 20, { shells: 200 });
    S('f40', 'finds', '🔎', 'Sharp Eyes', 'Find 40 kinds of curiosity', () => findN(), 40, { shells: 600, bait: 5 });
    S('fAll', 'finds', '🔎', 'Nothing Left Unturned', `Find all ${nF} curiosities`, () => findN(), nF, { shells: 2500, title: 'curious' });
    for (const [k, i, n] of [['shell', '🐚', 'Beachcomber'], ['bug', '🦋', 'Meadow Tiptoer'], ['creature', '🦀', 'Tide-pool Friend'], ['treasure', '💎', 'Treasure Seeker']]) { const tot = FL.filter(f => f.kind === k).length; if (tot) S('k_' + k, 'finds', i, n, `Find every one of the ${(kinds[k] || k).toLowerCase()} (${tot})`, () => findN(k), tot, { shells: 400 }); }
    S('w1', 'museum', '🏛️', 'A Wing of One\u2019s Own', 'Complete one museum wing', wings, 1, { shells: 300 });
    S('w5', 'museum', '🏛️', 'Halfway Round the Hall', 'Complete 5 museum wings', wings, 5, { shells: 1200, bait: 5 });
    S('wAll', 'museum', '🏛️', 'The Whole Hall', `Complete all ${nW} museum wings`, wings, nW, { shells: 4000, title: 'patron' });
    S('cab', 'museum', '🗄️', 'Cabinet of Curiosities', `Give the museum all ${nF} curiosities`, () => (save.museumF || []).length, nF, { shells: 2000, bait: 10 });
    for (const v of X.VILLAGERS || []) if (SETS[v.id]) {
      S('set_' + v.id, 'folk', '🎁', `${v.name}\u2019s Gift Set`, `Collect all ${SET_N} of ${v.name}\u2019s gifts`, () => setN(v.id), SET_N, { shells: 300, bait: 3 });
      S('bf_' + v.id, 'folk', '💛', `Best Friends with ${v.name}`, `Reach five hearts with ${v.name}`, () => heartsOf(v.id), 5, { shells: 300, bait: 3 });
    }
    S('fav25', 'folk', '🤝', 'Helping Hand', 'Bring islanders 25 things they asked for', favours, 25, { shells: 400, bait: 5 });
    S('fav100', 'folk', '🤝', 'Good Neighbour', 'Bring islanders 100 things they asked for', favours, 100, { shells: 2000, title: 'neighbour' });
    S('big1', 'family', '🐋', 'The Big One', 'Land the Big One, with a helper', () => (jr()[big()] ? 1 : 0), 1, { shells: 1500, title: 'wrangler' });
    S('bigH5', 'family', '🐋', 'Strong Arms', 'Help someone land the Big One 5 times', () => save.bigHelps || 0, 5, { shells: 1000, bait: 10 });
    S('q1', 'family', '🌟', 'First Quest Star', 'Earn a family quest star', () => save.stars || 0, 1, { shells: 200 });
    S('q5', 'family', '🌟', 'Five Quest Stars', 'Earn 5 family quest stars', () => save.stars || 0, 5, { shells: 800, bait: 5 });
    S('q20', 'family', '🌟', 'Twenty Quest Stars', 'Earn 20 family quest stars', () => save.stars || 0, 20, { shells: 3000, title: 'famstar' });
    S('aq10', 'family', '🐠', 'Something for Everyone', 'Give 10 species to the family aquarium', () => (save.famGiven || []).length, 10, { shells: 300 });
    S('aq40', 'family', '🐠', 'A Tank Worth Visiting', 'Give 40 species to the family aquarium', () => (save.famGiven || []).length, 40, { shells: 1500, bait: 10 });
    S('fund5', 'family', '🏝️', 'Chipping In', 'Give 5,000 shells to the Island Fund', () => fund().n, 5000, { bait: 10 });
    S('fund50', 'family', '🏝️', 'Island Patron', 'Give 50,000 shells to the Island Fund', () => fund().n, 50000, { bait: 25, title: 'islandpatron' });
  }
  const rewardText = r => [r.shells ? '🐚 ' + num(r.shells) : '', r.bait ? '🪱 ' + r.bait : '', r.title ? `title “${TITLES[r.title]}”` : ''].filter(Boolean).join(' · ');
  function ownTitle(id) { if (TITLES[id] && !arr('titles').includes(id)) save.titles.push(id); }
  /* stamp whatever has been reached; each stamp pays once, when it is stamped. Returns what was paid. */
  function stampCheck() {
    const got = STAMPS.filter(s => !arr('stamps').includes(s.id) && s.cur() >= s.goal); if (!got.length) return null;
    const sum = { shells: 0, bait: 0, titles: [], names: got.map(s => s.n) };
    for (const s of got) { save.stamps.push(s.id); sum.shells += s.r.shells || 0; sum.bait += s.r.bait || 0; if (s.r.title) { ownTitle(s.r.title); sum.titles.push(TITLES[s.r.title]); } }
    save.shells += sum.shells; save.bait += sum.bait; return sum;
  }
  function rankCheck() { const r = rankOf(points()), seen = save.rankSeen || 0; if (r <= seen) return null; let shells = 0, bait = 0; for (let i = seen + 1; i <= r; i++) { shells += RANK_SHELLS[i]; bait += RANK_BAIT[i]; }
    save.rankSeen = r; save.shells += shells; save.bait += bait; return { r, shells, bait, steps: r - seen }; }
  let checkT = 0, welcomed = false;
  function check() {
    save = X.save; if (!G.started) return;
    const firstTime = save.rankSeen === undefined && !arr('stamps').length, st = stampCheck(), rk = rankCheck();
    if (save.rankSeen === undefined) save.rankSeen = 0;
    if (!st && !rk) { if (firstTime) X.writeSave(); lastPts = points(); return; }
    const shells = (st ? st.shells : 0) + (rk ? rk.shells : 0); life().earned = (life().earned || 0) + shells; lastShells = save.shells; X.writeSave(true); snapshot();
    const bait = (st ? st.bait : 0) + (rk ? rk.bait : 0), gift = [shells ? '🐚 ' + num(shells) : '', bait ? `🪱 ${bait} bait` : ''].filter(Boolean).join(' and ');
    X.AU.sfx('rare');
    if (firstTime && !welcomed && (st && st.names.length > 1 || rk && rk.steps > 1)) { welcomed = true; X.toast(`🧭 New in the Menu: your Journey. For all you\u2019ve done so far you are ${an(RANKS[save.rankSeen].n)}${st ? ` with ${st.names.length} stamp${st.names.length > 1 ? 's' : ''}` : ''}. A welcome gift: ${gift}.`, 8000); }
    else {
      if (rk) X.toast(`${RANKS[rk.r].i} You are now ${an(RANKS[rk.r].n)}! The islanders chipped in: 🐚 ${num(rk.shells)} and ${rk.bait} bait.`, 5200);
      if (st) setTimeout(() => X.toast(st.names.length === 1 ? `📖 Stamped: ${st.names[0]}! ${rewardText({ shells: st.shells, bait: st.bait })}${st.titles.length ? ` · new title “${st.titles[0]}”` : ''}` : `📖 ${st.names.length} new stamps in your Stamp Book! ${rewardText({ shells: st.shells, bait: st.bait })}`, 5200), rk ? 2600 : 0);
    }
    if (rk) { X.buzz && X.buzz([20, 40, 20]); postRank(true); } else postRank();
    if (X.cur && X.cur.tab === 'journey' && $('panel').classList.contains('on') && X.rerender) X.rerender();
  }
  const an = s => (/^[AEIOU]/.test(s) ? 'an ' : 'a ') + s;

  /* the little "+N" on the catch card, when a catch was worth a good few points */
  function onCaught(f) {
    save = X.save; const before = lastPts, was = medalsNow[f.id] || 0; snapshot(); const d = lastPts - before, m = medalsNow[f.id] || 0;
    setTimeout(() => { const el = $('cBadges'); if (!el) return; let h = ''; if (m > was) h += `<span class="jr-m">${MEDAL[m].i} ${MEDAL[m].n} size!</span>`; if (d >= 10) h += `<span class="jr-p">+${d} ⭐</span>`; if (h) el.insertAdjacentHTML('beforeend', h); }, 0);
    checkT = 1.2;   // look for a new rank or stamp once the card is up
  }

  /* ================= lifetime stats ================= */
  function statsHTML() {
    const j = jr(), ids = Object.keys(j).filter(id => BYID[id]), L = life(), mc = medalCount();
    const goldN = ids.reduce((a, id) => a + (j[id].gold || 0), 0);
    const rare = ids.slice().sort((a, b) => BYID[b].rarity - BYID[a].rarity || j[a].n - j[b].n || BYID[b].price - BYID[a].price)[0];
    const bigst = ids.slice().sort((a, b) => j[b].best - j[a].best)[0];
    const byW = {}; for (const id of ids) byW[BYID[id].water] = (byW[BYID[id].water] || 0) + (j[id].n || 0); const favW = Object.keys(byW).sort((a, b) => byW[b] - byW[a])[0];
    const first = Math.min(...ids.map(id => j[id].first || Infinity)), hrs = ((save.stats && save.stats.playSec) || 0) / 3600, bo = j[big()];
    const cell = (v, l) => `<div><b>${v}</b>${l}</div>`;
    return `<div class="jr-stats">
      ${cell(num(caught()), 'fish caught')}${cell(`${ids.length} / ${FISH.length}`, 'species found')}
      ${cell(`✨ ${golden()}`, 'golden species')}${cell(`✨ ${num(goldN)}`, 'golden fish')}
      ${cell(rare ? X.esc(BYID[rare].name) : 'none yet', rare ? 'rarest catch · ' + X.RAR[BYID[rare].rarity - 1].toLowerCase() : 'rarest catch')}
      ${cell(bigst ? `${j[bigst].best} cm` : 'none yet', bigst ? 'biggest · ' + X.esc(BYID[bigst].name) : 'biggest catch')}
      ${cell(favW ? X.INFO.waters[favW] : 'not yet', favW ? `favourite water · ${num(byW[favW])} fish` : 'favourite water')}
      ${cell(`🥇 ${mc[3]} · 🥈 ${mc[2]} · 🥉 ${mc[1]}`, 'size medals')}
      ${cell(`${findN()} / ${FL.length}`, 'curiosities found')}${cell(num((save.museum || []).length + (save.museumF || []).length + (save.famGiven || []).length), 'things donated')}
      ${cell(num(favours()), 'favours for islanders')}${cell(`🌟 ${save.stars || 0}`, 'family quest stars')}
      ${cell('🐚 ' + num(L.earned || 0), 'shells earned')}${cell('🐚 ' + num(fund().n), 'given to the Island Fund')}
      ${cell(bo ? `${bo.best} cm` : 'not yet', bo ? `the Big One · landed ${bo.n}×` : 'the Big One')}${cell(num(save.bigHelps || 0), 'times you helped land it')}
      ${cell(hrs < 10 ? hrs.toFixed(1) : num(hrs), 'hours on the island')}${cell(isFinite(first) ? new Date(first).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' }) : 'today', 'first catch')}
    </div><p class="small dim">Size medals: 🥉 in the top half of a species\u2019 size range, 🥈 in the top quarter, 🥇 in the top tenth. Big fish also sell for a little more, up to +${Math.round(SIZE_BONUS * 100)}%.</p>`;
  }

  /* ================= the Journey tab ================= */
  let view = 'stamps';
  function headHTML() {
    const pts = points(), r = rankOf(pts), nx = RANKS[r + 1], t = save.title && arr('titles').includes(save.title) ? TITLES[save.title] : '';
    const w = nx ? (pts - RANKS[r].at) / (nx.at - RANKS[r].at) * 100 : 100;
    return `<div class="jr-head"><div class="jr-badge">${RANKS[r].i}<small>${r + 1}</small></div><div class="grow"><b class="jr-rank">${RANKS[r].n}</b>${t ? `<span class="jr-title">“${t}”</span>` : ''}
      <div class="prog jr-prog"><i style="width:${Math.max(2, Math.min(100, w))}%"></i><b>${nx ? `⭐ ${num(pts)} / ${num(nx.at)} · next: ${nx.n}` : `⭐ ${num(pts)} · the top of the ladder`}</b></div></div></div>
      <div class="jr-tabs">${[['stamps', `Stamps ${arr('stamps').length}/${STAMPS.length}`], ['stats', 'My story'], ['ranks', 'Ranks'], ['titles', 'Titles']].map(([k, n]) => `<button class="btn${view === k ? ' p' : ''}" data-jv="${k}">${n}</button>`).join('')}</div>`;
  }
  function stampsHTML() {
    return `<p class="small dim">Long, gentle goals. There is no hurry and nothing to miss: each one is stamped the moment you get there, with a small thank-you.</p>` + GROUPS.map(([g, name]) => { const list = STAMPS.filter(s => s.g === g); if (!list.length) return '';
      return `<div class="sec">${name} <span class="dim small">${list.filter(s => save.stamps.includes(s.id)).length}/${list.length}</span></div>` + list.map(s => { const done = save.stamps.includes(s.id), c = Math.min(s.goal, Math.floor(s.cur()));
        return `<div class="row jr-st${done ? ' done' : ''}"><span class="jr-ic">${s.i}</span><div class="grow"><b>${s.n}</b><small>${s.t}</small>${done ? '' : `<div class="jr-bar"><i style="width:${Math.min(100, c / s.goal * 100)}%"></i></div>`}<small class="jr-rw">${done ? 'Stamped · ' : `${num(c)} / ${num(s.goal)} · `}${rewardText(s.r)}</small></div>${done ? '<span class="jr-ink">✔</span>' : ''}</div>`; }).join(''); }).join('');
  }
  function ranksHTML() {
    const pts = points(), r = rankOf(pts);
    return `<p class="small dim">Your rank only ever goes up, and nothing needs it. It is a keepsake of everything you have done here.</p>` +
      RANKS.map((k, i) => `<div class="row jr-rk${i === r ? ' now' : i < r ? ' done' : ' locked'}"><span class="jr-ic">${i <= r ? k.i : '·'}</span><div class="grow"><b>${i + 1}. ${k.n}</b><small>${i ? `⭐ ${num(k.at)}` : 'Where everyone starts'}${i ? ` · gift 🐚 ${num(RANK_SHELLS[i])}, ${RANK_BAIT[i]} bait` : ''}</small></div>${i === r ? '<b>You</b>' : i < r ? '<span class="jr-ink">✔</span>' : ''}</div>`).join('') +
      `<div class="sec">Where the ⭐ come from</div><p class="small">Every fish you land (${P.catch.slice(1).join(' / ')} by rarity) · a new species (${P.first.slice(1).join(' / ')}) · a golden fish (${P.gold}, and ${P.goldFirst} for a species\u2019 first) · your best size medal for each species (${P.medal.slice(1).join(' / ')}) · finds (${P.find[1]} to ${P.find[5]} each, ${P.findFirst} to ${P.findFirst * 5} for a new kind) · things given to the museum (${P.museum} a fish, ${P.cabinet} a curiosity) and the family aquarium (${P.aquarium}) · favours for islanders (${P.favour}) and friendship · family quest stars (${P.star}) · helping land the Big One (${P.bigHelp}) · stamps (${P.stamp}) · the Island Fund.</p>`;
  }
  let sure = '';
  function titlesHTML() {
    const own = arr('titles').filter(id => TITLES[id]);
    return `<p class="small dim">A title sits under your rank. Wear whichever you like, or none.</p><div class="sec">Yours</div>` +
      (own.map(id => `<div class="row${save.title === id ? ' trying' : ''}"><div class="grow"><b>“${TITLES[id]}”</b></div><button class="btn${save.title === id ? '' : ' p'}" data-jwear="${id}">${save.title === id ? 'Take off' : 'Wear'}</button></div>`).join('') || '<p class="dim">None yet. Some stamps and Island Fund celebrations come with one.</p>') +
      `<div class="sec">From Barnaby\u2019s fancy drawer</div><p class="small dim">Only for fun, for when your shell jar is overflowing.</p>` +
      TITLE_SHOP.filter(([id]) => !own.includes(id)).map(([id, pr]) => `<div class="row"><div class="grow"><b>“${TITLES[id]}”</b><small>A title, nothing more</small></div><button class="btn" data-jbuy="${id}" ${save.shells < pr ? 'disabled' : ''}>${sure === id ? 'Sure? Tap again' : '🐚 ' + num(pr)}</button></div>`).join('') +
      `<p class="small dim">You have 🐚 ${num(save.shells)}.</p>`;
  }
  function journeyHTML() { save = X.save; return headHTML() + (view === 'stats' ? statsHTML() : view === 'ranks' ? ranksHTML() : view === 'titles' ? titlesHTML() : stampsHTML()); }
  function journeyClick(e, rerender) {
    save = X.save; const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
    if (d.jv) { view = d.jv; sure = ''; X.AU.sfx('ui'); rerender(); const pb = $('pBody'); if (pb) pb.scrollTop = 0; }
    if (d.jwear) { save.title = save.title === d.jwear ? '' : d.jwear; X.AU.sfx('pop'); X.writeSave(); rerender(); }
    if (d.jbuy) { const it = TITLE_SHOP.find(t => t[0] === d.jbuy); if (!it || arr('titles').includes(it[0]) || save.shells < it[1]) return;
      if (sure !== it[0]) { sure = it[0]; rerender(); return; }
      sure = ''; save.shells -= it[1]; ownTitle(it[0]); save.title = it[0]; X.AU.sfx('coin'); X.writeSave(true); X.toast(`You are now “${TITLES[it[0]]}”. Very distinguished.`, 3600); rerender(); }
  }

  /* ================= the Island Fund (notice board) ================= */
  let famFund = [], fundLoaded = false, fundBusy = false, treatAt = {};
  const famTotal = () => { const me = window.ONLINE && ONLINE.myId ? ONLINE.myId() : null; let t = fund().n; for (const r of famFund) if (r.user_id !== me) t += r.n; return t; };
  async function fundLoad() { if (fundBusy || !window.ONLINE || !ONLINE.board) return; fundBusy = true;
    try { const rows = await ONLINE.board('fund', 50); famFund = rows.map(r => ({ user_id: r.user_id, name: (r.profiles && r.profiles.display) || r.hero || 'Family', n: Math.max(0, Number(r.value) || 0) })); const was = fundLoaded; fundLoaded = true; if (!was && X.cur && X.cur.tab === 'fund' && $('panel').classList.contains('on') && X.rerender) X.rerender(); } catch (e) {}
    fundBusy = false; }
  function fundHTML() {
    save = X.save; const F = fund(), t = famTotal(), me = window.ONLINE && ONLINE.myId ? ONLINE.myId() : null, nx = FUND_STEPS.find(s => t < s.at), alone = !X.NET || X.NET.count() === 0;
    const rows = [{ name: 'You', n: F.n }, ...famFund.filter(r => r.user_id !== me)].filter(r => r.n > 0).sort((a, b) => b.n - a.n);
    if (!fundLoaded) setTimeout(fundLoad, 0);
    return `<p>A jar on Barnaby\u2019s counter for island celebrations. Spare shells only: it buys nothing but a party, and there is never any hurry.</p>
      <div class="prog"><i style="width:${nx ? Math.min(100, t / nx.at * 100) : 100}%"></i><b>🐚 ${num(t)}${nx ? ` / ${num(nx.at)} · ${nx.i} ${nx.n}` : ' · every celebration held!'}</b></div>
      <div class="btns jr-give">${FUND_GIVE.map(n => `<button class="btn${sure === 'f' + n ? ' p' : ''}" data-fgive="${n}" ${save.shells < n ? 'disabled' : ''}>${sure === 'f' + n ? 'Sure? Tap again' : 'Give 🐚 ' + num(n)}</button>`).join('')}</div>
      <p class="small dim">You have 🐚 ${num(save.shells)} · you have given 🐚 ${num(F.n)}.</p>
      <div class="sec">Celebrations</div>${FUND_STEPS.map((s, i) => { const reached = t >= s.at, got = F.got.includes(i);
        return `<div class="row${reached ? '' : ' locked'}"><span class="jr-ic">${s.i}</span><div class="grow"><b>${s.n}</b><small>🐚 ${num(s.at)} together · for everyone who chipped in: 🪱 ${s.bait}${s.title ? ` and the title “${TITLES[s.title]}”` : ''}</small></div>${got ? '<span class="jr-ink">✔</span>' : reached && F.n > 0 ? `<button class="btn p" data-fclaim="${i}">Celebrate!</button>` : ''}</div>`; }).join('')}
      ${''/* picnic basket (bait for everyone on the island) is switched off: the owner said no to gifts between players */}
      <div class="sec">Who has chipped in</div>${rows.map(r => `<div class="row"><div class="grow"><b>${X.esc(r.name)}</b></div><b>🐚 ${num(r.n)}</b></div>`).join('') || '<p class="dim">No one yet.</p>'}`;
  }
  function fundClick(e, rerender) {
    save = X.save; const b = e.target.closest('button'); if (!b) return; const d = b.dataset, F = fund();
    if (d.fgive) { const n = +d.fgive; if (!FUND_GIVE.includes(n) || save.shells < n) return; if (sure !== 'f' + n) { sure = 'f' + n; rerender(); return; }
      sure = ''; const before = famTotal(); save.shells -= n; F.n += n; X.writeSave(true); X.AU.sfx('coin'); if (window.ONLINE && ONLINE.event) ONLINE.event('questN', { board: 'fund', n: F.n });
      const step = FUND_STEPS.find(s => before < s.at && famTotal() >= s.at); X.toast(step ? `${step.i} The jar is full enough for ${step.n}! Tap Celebrate.` : `Thank you! 🐚 ${num(n)} into the jar.`, 3600); checkT = .5; rerender(); }
    if (d.fclaim !== undefined) { const i = +d.fclaim, s = FUND_STEPS[i]; if (!s || F.got.includes(i) || F.n <= 0 || famTotal() < s.at) return;
      F.got.push(i); save.bait += s.bait; if (s.title) ownTitle(s.title); X.writeSave(true); X.AU.sfx('rare'); confetti(); X.toast(`${s.i} ${s.n}! 🪱 ${s.bait} bait${s.title ? ` and the title “${TITLES[s.title]}” (Menu, Journey, Titles)` : ''}.`, 5200); rerender(); }
    if (d.ftreat !== undefined) { if (!X.NET || X.NET.count() === 0 || save.shells < TREAT_PRICE) return; save.shells -= TREAT_PRICE; X.writeSave(true); X.NET.event('treat', { n: TREAT_BAIT }); X.AU.sfx('chime'); confetti(18); X.toast('🧺 A picnic basket for everyone on the island!', 3600); rerender(); }
  }
  /* someone treated the island: a little bait for me (at most one basket from each person every five minutes) */
  function onNet(kind, p, d, name) { if (kind !== 'treat' || !p) return; save = X.save; const now = Date.now(), id = p.id || name; if (now - (treatAt[id] || 0) < 300000) return; treatAt[id] = now;
    save.bait += TREAT_BAIT; X.writeSave(); X.AU.sfx('pop'); X.toast(`🧺 ${X.esc(name || 'Someone')} shared a picnic basket: ${TREAT_BAIT} bait for you!`, 4200); }
  function confetti(n) { const box = document.createElement('div'); box.className = 'jr-confetti'; const cols = ['#ffd24a', '#ff8a6a', '#7ad0f0', '#9ae07a', '#f0a0e0', '#fff3c8'];
    for (let i = 0; i < (n || 44); i++) { const s = document.createElement('i'); s.style.cssText = `left:${Math.random() * 100}%;background:${cols[i % cols.length]};animation-delay:${(Math.random() * .7).toFixed(2)}s;animation-duration:${(1.8 + Math.random() * 1.4).toFixed(2)}s;transform:rotate(${Math.floor(Math.random() * 360)}deg)`; box.appendChild(s); }
    document.body.appendChild(box); setTimeout(() => box.remove(), 4200); }

  /* ================= merging two devices' saves (called at the end of NN_MERGE in game.js) ================= */
  function merge(out, a, b) {
    const uni = k => { const u = [...new Set([...(Array.isArray(a[k]) ? a[k] : []), ...(Array.isArray(b[k]) ? b[k] : [])])]; if (u.length || out[k]) out[k] = u; };
    uni('stamps'); uni('titles');
    if (a.rankSeen !== undefined || b.rankSeen !== undefined) out.rankSeen = Math.max(a.rankSeen || 0, b.rankSeen || 0);
    if (a.life || b.life) { const la = a.life || {}, lb = b.life || {}; out.life = { earned: Math.max(la.earned || 0, lb.earned || 0), spent: Math.max(la.spent || 0, lb.spent || 0), helped: Math.max(la.helped || 0, lb.helped || 0), t0: Math.min(la.t0 || Infinity, lb.t0 || Infinity) }; if (!isFinite(out.life.t0)) delete out.life.t0; }
    if (a.fund || b.fund) { const fa = a.fund || {}, fb = b.fund || {}; out.fund = { n: Math.max(Number(fa.n) || 0, Number(fb.n) || 0), got: [...new Set([...(fa.got || []), ...(fb.got || [])])] }; }
    const qa = a.quest, qb = b.quest; if (qa && qb && out.quest && qa.w === qb.w) { if (qa.star2 || qb.star2) out.quest.star2 = true; const h = Math.max(qa.h || 0, qb.h || 0); if (h) out.quest.h = h; }
  }

  const CSS = `
  .cell .mdl{position:absolute;left:3px;top:1px;font-size:15px;filter:drop-shadow(0 1px 0 rgba(0,0,0,.25))}
  #cBadges .jr-p{background:#fff3c8;color:#7a5a10}#cBadges .jr-m{background:#e8f4ff;color:#2a4a6a}
  .jr-head{display:flex;align-items:center;gap:12px;margin-bottom:10px}
  .jr-badge{flex:none;width:64px;height:64px;border-radius:50%;border:3px solid var(--ink);background:radial-gradient(circle at 35% 30%,#fff7d0,#f2c24a);display:flex;align-items:center;justify-content:center;font-size:30px;position:relative;box-shadow:0 3px 0 rgba(0,0,0,.25)}
  .jr-badge small{position:absolute;right:-6px;bottom:-4px;min-width:24px;height:24px;line-height:19px;border-radius:12px;border:3px solid var(--ink);background:var(--cream);font-size:12px;font-weight:700;text-align:center;box-sizing:border-box}
  .jr-head .grow{flex:1;min-width:0}.jr-rank{display:block;font-size:20px;line-height:1.15}.jr-title{display:block;font-size:13.5px;font-style:italic;opacity:.8}
  .jr-prog{margin:6px 0 0;height:28px}.jr-prog i{background:linear-gradient(#ffe28a,#f0a83a)}.jr-prog b{line-height:22px;font-size:12.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;padding:0 8px}
  .jr-tabs{display:flex;gap:6px;flex-wrap:wrap;margin-bottom:10px}.jr-tabs .btn{flex:1 1 auto;padding:6px 8px;font-size:13.5px;white-space:nowrap}
  .jr-ic{flex:none;width:34px;text-align:center;font-size:24px}
  .jr-st small,.jr-rk small{display:block}.jr-st.done{background:linear-gradient(#fff6d8,var(--cream))}.jr-st .jr-rw{opacity:.7;font-size:12px}
  .jr-bar{height:8px;border:2px solid var(--ink);border-radius:6px;background:#fff;overflow:hidden;margin:4px 0 2px}.jr-bar i{display:block;height:100%;background:linear-gradient(#8ad0f0,#4a9ad0)}
  .jr-ink{flex:none;width:34px;height:34px;line-height:28px;text-align:center;border-radius:50%;border:3px solid #b0503a;color:#b0503a;font-weight:700;transform:rotate(-12deg);box-sizing:border-box}
  .jr-rk.now{background:#ffe9a8}.jr-rk.locked{opacity:.6}
  .jr-stats{display:grid;grid-template-columns:repeat(auto-fill,minmax(140px,1fr));gap:8px;margin-bottom:10px}
  .jr-stats div{background:var(--cream);border:3px solid var(--ink);border-radius:14px;padding:6px 8px;font-size:12.5px;line-height:1.2;text-align:center;min-width:0}
  .jr-stats b{display:block;font-size:16px;overflow-wrap:anywhere}
  .jr-give{justify-content:flex-start;flex-wrap:wrap;margin:0 0 8px}
  .jr-confetti{position:fixed;inset:0;pointer-events:none;overflow:hidden;z-index:9999}
  .jr-confetti i{position:absolute;top:-20px;width:9px;height:14px;border-radius:2px;animation:jrfall 2.4s linear forwards}
  @keyframes jrfall{to{top:105%;transform:rotate(540deg) translateX(40px)}}`;

  let lastShells = null;
  window.NNProgress = {
    merge, medalOf, points: () => points(), rank: () => rankOf(points()), RANKS, TITLES,
    init(x) {
      X = x; G = X.G; save = X.save; FISH = X.FISH; BYID = X.BYID; FINDS = X.FINDS; FL = Object.values(FINDS);
      const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
      buildStamps(); life(); fund(); arr('stamps'); arr('titles'); snapshot(); lastShells = save.shells;
      Object.assign(X, { sizeMul, sizeNote, medalTag, medalNote, medalOf, rankPoints: points });
      X.menuTabs.push({ k: 'journey', n: 'Journey', render: journeyHTML, click: journeyClick });
      X.boardTabs.push({ k: 'fund', n: 'Fund', render: fundHTML, click: fundClick });
      X.on('caught', onCaught);
      X.on('helped', () => { save = X.save; life().helped = favours() + 1; checkT = 1; });
      X.on('foundme', () => { checkT = 1; }); X.on('donated', () => { checkT = 1.5; });
      X.on('net', onNet);
      X.on('ready', () => { save = X.save; snapshot(); postedPts = Number(localStorage.getItem(postKey())) || -1; fundLoad(); });
      X.hooks.update.push(dt => {
        save = X.save; const L = life();
        if (lastShells !== null && save.shells !== lastShells) { const d = save.shells - lastShells; if (d > 0) L.earned = (L.earned || 0) + d; else L.spent = (L.spent || 0) - d; }
        lastShells = save.shells;
        checkT -= dt; if (checkT <= 0) { checkT = 3; if (!X.uiOpen() || (X.cur && (X.cur.tab === 'journey' || X.cur.tab === 'fund'))) check(); else checkT = .6; }
      });
    }
  };
})();
