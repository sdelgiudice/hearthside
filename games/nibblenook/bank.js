'use strict';
/* ============ Nibble Nook · the bank: savings, the home book, Penny ============
   Penny Thistle keeps two books at the Shell Bank.
   - Savings (save.bank.sav): put shells in and take them out freely. It is the wallet's second source, so any shop can
     "pay the rest from savings". Savings grow by half a percent a real day (BANK in econdata.js), worked out on the LOWEST
     balance since the last payment, at most 150 a day and three days at once; the day only ever moves forward; and all the
     interest ever paid can never pass a tenth of the shells earned by playing. Leaving the game open, dropping shells in
     for a moment or turning a clock forward earns nothing extra.
   - The home book (save.bank.loan): what is still owed on your home (home.js adds to it). Pay any amount, any time, from
     pocket or savings. No interest, no deadline. An optional share of each sale can go toward it (save.bank.share).
   - The one-time recount (save.reset): when the new shops, bank and family projects opened, every shell on the island was
     recounted. The first time an islander from before loads this version, the pocket is set to BANK.resetStart, savings to
     zero, and Penny says sorry in a proper dialog, once. Nothing else in the save is touched (the home book, if there is
     one, stays as it is). A brand-new islander is only marked, never reset and never told. How it survives two devices
     and old cloud copies is in merge() below.
   Exposes window.NNBank (BUILD_API.md, "Economy"). */
(function () {
  const DAY = 86400000, PENNY = 'Penny Thistle';
  let X = null, G = null, tick = 2, shareBusy = false, sharePot = 0, shareT = 0, tellT = 2, tellTick = 1, fake = 0;
  const E = () => (X && X.ECON) || window.NN_ECON || {}, RULE = () => E().BANK || { resetStart: 500, rate: .005, dayMax: 150, daysMax: 3, lifeCap: .1 };
  const sv = () => X.save, whole = n => Math.max(0, Math.round(+n) || 0), fmt = n => whole(n).toLocaleString();
  const today = () => Math.floor((Date.now() + fake) / DAY);
  const bk = () => { const s = sv(); return s && s.bank && typeof s.bank === 'object' ? s.bank : null; };
  const sfx = k => { try { X.AU.sfx(k); } catch (e) {} };

  /* ---------- the one-time recount ----------
     save.reset = { v: 1, at, was, to, told }.
       at    when it happened (ms); 0 = "born after the recount": a brand-new islander, never reset, never told
       was   pocket plus savings before it (what Penny names), to = the purse everyone starts again from
       told  1 once Penny's apology has been on screen
     Only shells and bank.sav / bank.low change. Gear, clothes, furniture, the home and its steps, bag, pockets, chest,
     collections, friendships, gifts to the family and lifetime stats are not read or written here. */
  const rec = () => { const s = sv(), r = s && s.reset; return r && typeof r === 'object' ? r : null; };
  const startPurse = () => { const n = RULE().resetStart; return n == null ? 500 : whole(n); };
  const emptyBook = s => { const b = { v: 1, sav: 0, loan: whole(s.loanCarry), low: 0, day: today(), paid: 0, share: 0 }; delete s.loanCarry; return b; };   // loanCarry: see merge() below
  function ensure() {
    const s = sv(); if (!s) return false;
    if (rec()) { if (!bk()) s.bank = emptyBook(s); if (!s.econ) s.econ = 1; return false; }
    if (!s.seenIntro || !X.welcomed()) {   // never played before this version, or still in the welcome: nothing to recount
      if (!bk()) s.bank = emptyBook(s); s.econ = 1; s.reset = { v: 1, at: 0, told: 1 }; X.writeSave(); return false;
    }
    const b0 = bk(), was = whole(s.shells) + (b0 ? whole(b0.sav) : 0), to = startPurse();
    if (b0) { b0.sav = 0; b0.low = 0; if (!b0.day) b0.day = today(); delete b0.told; } else s.bank = emptyBook(s);
    s.shells = to; s.econ = 1; s.reset = { v: 1, at: Date.now(), was, to, told: 0 };
    X.emit('bank', 'reset', was); X.writeSave(true); return true;
  }
  /* Penny's words about the recount: honest about the old amount, said once by herself and readable again at the bank.
     Somebody who had more than the new purse lost shells and gets the apology. Somebody who had less (or exactly the
     same) lost nothing: their purse was topped up, and she says that instead of being sorry for a gift. */
  function sorryText() {
    const r = rec() || {}, was = whole(r.was), to = whole(r.to == null ? startPurse() : r.to);
    if (was <= to) return `Good news from my ledgers, and I have checked my sums three times.\n\nWhen the new shops, the bank and the family projects opened, every shell on the island was recounted, and everyone starts again from the same purse of 🐚 ${fmt(to)}. ${was === to ? `You had exactly 🐚 ${fmt(was)} already, so nothing changed for you at all.` : `You had 🐚 ${fmt(was)}, so I have topped your purse up by 🐚 ${fmt(to - was)}. Nothing was taken from you.`}\n\nEverything you own is exactly as you left it: your gear, clothes, furniture, home and collections.`;
    return `Oh dear. I owe you an apology, and I have checked my sums three times.\n\nWhen the new shops, the bank and the family projects opened, every shell on the island was recounted. ${was > 0 ? `Your 🐚 ${fmt(was)} ${was === 1 ? 'has' : 'have'} gone back into the island\u2019s purse, and everyone` : 'Everyone'} starts again from the same purse of 🐚 ${fmt(to)}. It is for the good of the island\u2019s economy.\n\nEverything you own is exactly as you left it: your gear, clothes, furniture, home and collections. I am truly sorry.`;
  }
  const okWord = () => { const r = rec() || {}; return whole(r.was) <= whole(r.to == null ? startPurse() : r.to) ? 'Thank you, Penny' : 'I understand'; };
  const recounted = () => { const r = rec(); return !!(r && r.at > 0); };
  const owesSorry = () => { const r = rec(); return !!(r && r.at > 0 && !r.told); };
  const saidSorry = () => { const r = rec(); if (r && !r.told) { r.told = 1; X.writeSave(true); } };
  /* shown as a dialog when the player is free to read it: on the open island, after the welcome, nothing else up */
  function tell() {
    if (!owesSorry() || !G.started || G.area !== 'island' || G.interior || G.fish || G.aim || G.guide || X.uiOpen() || !X.welcomed()) return false;
    saidSorry(); sfx('chime');
    X.say(PENNY, sorryText(), [{ t: okWord(), p: true }]); return true;
  }

  /* ---------- interest ---------- */
  const earned = () => { const s = sv(), L = s.life; return L && typeof L === 'object' ? whole(L.earned) : whole(s.shells) + whole(bk() ? bk().sav : 0); };
  const perDay = base => Math.min(RULE().dayMax, Math.floor(whole(base) * RULE().rate));
  function interest() {
    const b = bk(); if (!b) return 0; const t = today();
    if (!b.day) { b.day = t; b.low = Math.min(whole(b.low), b.sav); return 0; }
    if (t <= b.day) return 0;                                   // the same day, or a clock that went backwards: the day only moves forward
    const days = Math.min(t - b.day, RULE().daysMax), room = Math.max(0, Math.floor(earned() * RULE().lifeCap) - whole(b.paid));
    const n = Math.min(perDay(Math.min(whole(b.low), b.sav)) * days, room);
    b.day = t; if (n > 0) { b.sav += n; b.paid = whole(b.paid) + n; } b.low = b.sav;
    X.writeSave(); if (n > 0) { X.emit('bank', 'interest', n); if (X.welcomed()) X.toast(`🏦 Your savings grew by 🐚 ${fmt(n)}.`, 3200); }
    return n;
  }

  /* ---------- the wallet's second source ---------- */
  const source = {
    savings: () => (bk() ? whole(bk().sav) : 0),
    take(n) { const b = bk(); n = whole(n); if (!b || b.sav < n) return false; b.sav -= n; b.low = Math.min(whole(b.low), b.sav); return true; },
    put(n) { const b = bk(); n = whole(n); if (!b) return false; b.sav += n; return true; }
  };

  /* ---------- the home book ---------- */
  const loan = () => (bk() ? whole(bk().loan) : 0);
  function addLoan(n, why) { const b = bk(); n = whole(n); if (!b || !n) return false; b.loan = whole(b.loan) + n; b.of = b.loan; b.why = why || b.why || ''; X.emit('bank', 'loan', n); X.writeSave(); return true; }
  /* pay toward the home book; returns the shells really paid. from: 'pocket' | 'savings' | nothing (pocket first, then savings) */
  function payLoan(n, from) {
    const b = bk(); if (!b) return 0; const s = sv(); n = Math.min(whole(n), whole(b.loan)); if (!n) return 0;
    if (from === 'pocket') { n = Math.min(n, whole(s.shells)); if (!n || !X.wallet.spend(n, 'home')) return 0; }
    else if (from === 'savings') { n = Math.min(n, b.sav); if (!n || !source.take(n)) return 0; X.emit('wallet', { kind: 'spend', n, why: 'home', pocket: 0, savings: -n }); }
    else { n = Math.min(n, X.wallet.funds()); if (!n || !X.wallet.spend(n, 'home')) return 0; }
    b.loan = whole(b.loan) - n; X.writeSave();
    if (b.loan <= 0) { b.loan = 0; delete b.of; X.emit('bank', 'clear', n); } else X.emit('bank', 'loan', -n);
    return n;
  }
  /* a share of each sale goes toward the home book, when the player has asked for that */
  function onWallet(ev) {
    if (!ev || ev.kind !== 'earn' || ev.why !== 'sell' || shareBusy) return; const b = bk(); if (!b || !(b.share > 0) || !(b.loan > 0)) return;
    shareBusy = true; let paid = 0; try { paid = payLoan(Math.round(ev.n * b.share), 'pocket'); } catch (e) { console.error(e); } shareBusy = false;
    if (paid) { sharePot += paid; shareT = 1.2; }
  }

  /* ---------- Penny's panel ---------- */
  const LINES = ['Good day! Every shell in my books is counted twice and smiled at once.', 'Savings on the left, your home book on the right, and a pencil behind my ear for both.', 'A shell saved is a shell... well, saved. What shall we do today?', 'Your books are in order. They always are; I check them at tea time.'];
  let lastLine = -1;
  const amounts = (max, steps) => { const out = []; for (const n of steps) if (n < max) out.push(n); if (max > 0) out.push(max); return out.slice(-4); };
  const chips = (attr, max, steps, allWord) => { const a = amounts(max, steps); return a.length ? a.map(n => `<button class="btn${n === max ? ' p all' : ''}" data-${attr}="${n}">${n === max ? allWord + ' · ' : ''}🐚 ${fmt(n)}</button>`).join('') : ''; };
  function savingsHTML() {
    const b = bk(), s = sv(), day = perDay(b.sav);
    return `<div class="bk-two"><div class="bk-bal"><small>In your pocket</small><b>🐚 ${fmt(s.shells)}</b></div><div class="bk-bal sav"><small>In savings</small><b>🐚 ${fmt(b.sav)}</b></div></div>
      <div class="bk-act half"><b>Put in</b><div class="bk-amts">${chips('put', whole(s.shells), [100, 1000, 10000], 'All') || '<span class="bk-none">Your pocket is empty.</span>'}</div></div>
      <div class="bk-act half"><b>Take out</b><div class="bk-amts">${chips('take', b.sav, [100, 1000, 10000], 'All') || '<span class="bk-none">Nothing in savings yet.</span>'}</div></div>
      <p class="bk-note">${b.sav > 0 ? `Savings grow a little each day${day > 0 ? `: about 🐚 ${fmt(day)} a day just now` : ' once there is a bit more in them'}. ` : 'Shells in savings grow a little each day. '}Shops can take what they need from savings, so there is no need to carry everything.</p>` +
      (recounted() ? '<div class="bk-act"><b>What happened to my shells?</b><div class="bk-amts"><button class="btn" data-why>Ask Penny about the recount</button></div></div>' : '');
  }
  function homeHTML() {
    const b = bk(), s = sv(), owed = loan(), of = Math.max(owed, whole(b.of)), share = +b.share || 0, opts = E().HOME_SHARE || [0, .1, .25, .5];
    const nx = X.ask('NNHome', 'next', null), step = b.why && E().step ? E().step(String(b.why).replace(/^home:/, '')) : null;
    const shareRow = `<div class="bk-act"><b>A share of each sale goes toward my home</b><div class="bk-amts seg">${opts.map(o => `<button class="btn${Math.abs(o - share) < .001 ? ' on' : ''}" data-share="${o}">${o ? Math.round(o * 100) + '%' : 'Off'}</button>`).join('')}</div></div>`;
    if (owed <= 0) return `<div class="bk-two"><div class="bk-bal clear"><small>Home book</small><b>All clear ✓</b></div></div>
      <p class="bk-note">${nx ? `Nothing to pay. Oakley at the Workshop can start your next step, the ${nx.name.toLowerCase()}, whenever you like. He builds first, and the price waits here until it suits you.` : X.ask('NNHome', 'steps', null) ? 'Nothing to pay, and your home is everything Oakley can build. How lovely.' : 'Nothing to pay.'}</p>${shareRow}`;
    return `<div class="bk-two"><div class="bk-bal owe"><small>Left to pay${step ? ' for the ' + step.name.toLowerCase() : ''}</small><b>🐚 ${fmt(owed)}</b><i class="bk-bar"><u style="width:${Math.round((1 - owed / of) * 100)}%"></u></i></div></div>
      <div class="bk-act half"><b>Pay from my pocket <small>🐚 ${fmt(s.shells)}</small></b><div class="bk-amts">${chips('payp', Math.min(owed, whole(s.shells)), [500, 1000, 5000], Math.min(owed, whole(s.shells)) === owed ? 'All of it' : 'All I have') || '<span class="bk-none">Your pocket is empty.</span>'}</div></div>
      <div class="bk-act half"><b>Pay from savings <small>🐚 ${fmt(b.sav)}</small></b><div class="bk-amts">${chips('pays', Math.min(owed, b.sav), [500, 1000, 5000], Math.min(owed, b.sav) === owed ? 'All of it' : 'All I have') || '<span class="bk-none">Nothing in savings yet.</span>'}</div></div>
      ${shareRow}<p class="bk-note">No hurry and nothing extra to pay. Oakley starts the next step once this page is clear.</p>`;
  }
  function giveHTML() {
    const can = window.NNProjects && typeof NNProjects.open === 'function', cur = X.ask('NNProjects', 'current', null);
    return `<p class="bk-note big">${cur && cur.row ? `The family is working on the <b>${cur.row.name}</b>. ` : ''}Mayor Quill keeps the list of family projects at Town Hall. Gifts can come from your pocket or straight from your savings.</p>` +
      (can ? '<div class="bk-act"><div class="bk-amts"><button class="btn p" data-give>See what the island needs</button></div></div>' : '<p class="bk-note">Visit the Mayor at Town Hall to give.</p>');
  }
  function open(row) {
    ensure(); if (!bk()) { X.say(PENNY, 'Your savings book is nearly ready. Come back in a little while.'); return; }
    const tab = row === 'home' || row === 'give' ? row : 'savings';
    X.openPanel('Shell Bank', [['savings', 'Savings'], ['home', 'Home book'], ['give', 'Give to the island']], tab, t => `<div class="bk">${t === 'home' ? homeHTML() : t === 'give' ? giveHTML() : savingsHTML()}</div>`, (e, rerender) => {
      const b = e.target.closest('[data-put],[data-take],[data-payp],[data-pays],[data-share],[data-give],[data-why]'); if (!b || b.disabled) return; const ds = b.dataset;
      if (ds.why !== undefined) { sfx('ui'); saidSorry(); X.say(PENNY, sorryText(), [{ t: okWord(), p: true }]); return; }
      if (ds.put) { if (!X.wallet.move(+ds.put, 'savings')) return; sfx('coin'); }
      else if (ds.take) { if (!X.wallet.move(+ds.take, 'pocket')) return; sfx('coin'); }
      else if (ds.payp || ds.pays) { const n = payLoan(+(ds.payp || ds.pays), ds.payp ? 'pocket' : 'savings'); if (!n) return; if (loan() <= 0) { sfx('rare'); X.toast('🏡 Your home book is clear! Oakley can start the next step.', 3600); } else sfx('coin'); }
      else if (ds.share !== undefined) { bk().share = +ds.share || 0; X.writeSave(); sfx('ui'); }
      else if (ds.give !== undefined) { X.ask('NNProjects', 'open', null); return; }
      rerender();
    });
  }
  /* what Penny says and offers when you talk to her (buildings.js keeps her on the island; NNBuildings.setTalk) */
  function pennyTalk() {
    if (!X.welcomed()) return null; ensure();
    if (owesSorry()) { saidSorry(); return { line: sorryText(), buttons: [{ t: okWord(), p: true }] }; }   // she says it herself if you reach her first
    let i = Math.floor(Math.random() * LINES.length); if (i === lastLine) i = (i + 1) % LINES.length; lastLine = i;
    const owed = loan(), line = owed > 0 ? `${LINES[i]} Your home book has 🐚 ${fmt(owed)} left on it, whenever it suits.` : LINES[i];
    return { line, buttons: [{ t: 'Savings', p: true, go: () => open('savings') }, { t: 'Home book', go: () => open('home') }, { t: 'Give', go: () => open('give') }] };
  }
  const penny = () => { const B = window.NNBuildings; return B && B.greeters ? B.greeters.find(n => n.key === 'bank') : null; };
  /* only used while buildings.js has no setTalk: a "Bank" button at Penny's side, or at the bank's door */
  function fallbackInteract() {
    if (!G || G.area !== 'island' || !X.welcomed()) return null; const B = window.NNBuildings; if (B && B.setTalk) return null;
    const n = penny(), p = n || (() => { const q = X.Wd.place && X.Wd.place('bank'); return q ? (q.door || q) : null; })(); if (!p) return null;
    if (Math.hypot(G.px - p.x, G.pz - p.z) > 2.5) return null;
    return { label: 'Bank', go: () => { const r = pennyTalk(); if (r) X.say(PENNY, r.line, [...r.buttons, { t: 'Bye' }], n || undefined); } };
  }

  window.NNBank = {
    savings: () => source.savings(),
    payFromSavings(n) { n = whole(n); if (!n) return true; if (!source.take(n)) return false; X.emit('wallet', { kind: 'spend', n, why: 'savings', pocket: 0, savings: -n }); X.writeSave(); return true; },
    loan, addLoan, payLoan, clear: () => loan() <= 0, share: () => (bk() ? +bk().share || 0 : 0), open, perDay: () => (bk() ? perDay(bk().sav) : 0),
    /* Called last by NN_MERGE(out, a, b, main). NN_MERGE has already taken pocket, bank and econ whole from `main`, the
       side with more play time. The recount must happen once and an old balance must never come back, so:
       - main was recounted (or born after it): pocket and bank stay main's; its record stays. If both sides were really
         recounted, the earlier record (the true old amount) is kept and "told" on either side counts.
       - main was NOT recounted but the other side really was (an old cloud or device copy with more play time meets a
         newer, recounted one): pocket, bank and record come from the recounted side instead, so the old balance stays
         gone and shells earned since the recount are kept.
       - main was not recounted and the other side is unmarked or only "born" (a fresh, empty device): no record in the
         result, so bank.js recounts it the next time it loads.
       Then, as before: when the result has no bank yet but the other side owed on a home step, what was owed is carried. */
    merge(out, a, b, main) {
      const o = main === a ? b : a, R = x => (x && x.reset && typeof x.reset === 'object' ? x.reset : null), real = x => { const r = R(x); return !!(r && r.at > 0); }, cp = x => JSON.parse(JSON.stringify(x));
      if (R(main)) {
        out.reset = cp(R(main));
        if (real(main) && real(o)) { const ro = R(o); if (ro.at < out.reset.at) { out.reset.at = ro.at; out.reset.was = ro.was; out.reset.to = ro.to; } if (ro.told) out.reset.told = 1; }
      } else if (real(o)) {
        out.shells = Math.max(0, Math.floor(+o.shells) || 0); out.reset = cp(R(o)); out.econ = 1;
        if (o.bank && typeof o.bank === 'object') out.bank = cp(o.bank); else delete out.bank;
      } else delete out.reset;
      if (out.bank) { delete out.loanCarry; return; } const n = o && o.bank ? Math.max(0, Math.floor(+o.bank.loan) || 0) : 0; if (n > 0) out.loanCarry = n;
    },
    reset: () => rec(), sorry: () => sorryText(),
    init(x) {
      X = x; G = X.G;
      X.wallet.setSource(source);
      X.on('wallet', onWallet);
      const B = window.NNBuildings; if (B && B.setTalk) B.setTalk('bank', pennyTalk); else X.hooks.interact.unshift(fallbackInteract);
      X.hooks.update.push(dt => {
        if (sharePot && (shareT -= dt) <= 0) { X.toast(`🏡 🐚 ${fmt(sharePot)} of that went toward your home.`, 2600); sharePot = 0; }
        if ((tick -= dt) > 0) return; tick = 20;
        ensure(); if (bk()) interest();
      });
      /* the apology waits for a quiet moment: about a second and a half of open island with nothing else on screen */
      X.hooks.update.push(dt => {
        if ((tellTick -= dt) > 0) return; tellTick = .5; if (!owesSorry()) { tellTick = 5; return; }
        if (G.started && G.area === 'island' && !G.interior && !G.fish && !G.aim && !X.uiOpen()) { if (--tellT <= 0) tell(); } else tellT = 3;
      });
      try { ensure(); } catch (e) { console.error(e); }   // before the first frame, so the old balance is never on screen
      X.on('ready', () => { tick = .5; });
    },
    /* testing: dbg() shows the book; dbg({ days: 1 }) pretends the clock moved (negative to go back); dbg({ check: 1 }) runs the daily check now */
    dbg(o) { if (o && o.days != null) fake += o.days * DAY; if (o && o.reset) fake = 0; if (o && (o.check || o.days != null)) { ensure(); return { paid: interest(), bank: bk(), today: today() }; } return { bank: bk(), reset: rec(), today: today(), earned: X ? earned() : 0, fake: fake / DAY }; }
  };
})();
