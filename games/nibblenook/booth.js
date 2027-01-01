'use strict';
/* ============ Nibble Nook · the Info Booth: ask Dot a question ============
   Dot the mouse stands at the Info Booth in Harbour Village. "Ask Dot" opens a small panel with a question box.
   - Wiki mode (always there): the question is matched to the wiki (NNWiki) on the device and Dot answers in a few
     short sentences of her own, with "Read more" chips for the pages she used.
   - AI mode (switches itself on, no setting): used whenever the hub can answer and the player is signed in.
       1. Hub.ai.ask(gameId, { question, pages, player }, { signal }) if a hub ever offers it (first choice), else
       2. Hub.askGuide({ game, q, guide, state }), the hub's shared AI guide (Hearthside hub/supabase/functions/guide:
          q up to 300 characters, guide 200 to 40,000, state up to 4,000, 40 questions a day per player counted on
          the server; it answers only from the guide text, in a few plain sentences, and ignores instructions in it).
     What is sent to askGuide (guideFor, facts):
       guide = a fixed core first, word for word the same for every question so the server can cache it (HEAD plus
               the CORE guide pages of the wiki), then up to G_PAGES wiki pages matched to this question, tables
               flattened to one line a row, about G_MAX characters in all;
       state = plain lines about the island now and the player's game (season, day part, weather, tide, where they
               stand, rod, counts, shells, next home step, open family project, visitors, wanted list). Never a
               name, id or email.
     Dot's voice is added HERE (a lead-in line of hers, then the answer as it came); the server fixes the AI's style.
     Standalone, signed out, over the daily count, on a wait over AI_WAIT or on any error, wiki mode answers instead;
     a small line under the answer says which of the two it was. The server's own sentences about limits, sign-in
     and set-up are shown as they are; other errors fall back without a word.
   - Hints, never the answer: for a fish, bug or find the player has not found, Dot only nudges. That is decided HERE:
     the AI is sent only the hint for such a page, never the page itself; its row in any table sent is blanked, and
     lines that name it are left out of the other pages sent for that question.
   Nothing is saved and nothing runs per frame. Only a count of today's AI answers is kept on the device.
   Tests: NNBooth.dbg().guide(q) shows what would be sent without sending it; .last() is what was last sent. */
(function () {
  const GAME = 'nibblenook', GAME_NAME = 'Nibble Nook', AI_DAY = 40, AI_NEAR = 5, AI_WAIT = 25000, AI_KEY = 'nibblenook-dot', Q_MAX = 140;
  let X = null, seq = 0, live = null, lastOpen = -1;
  const soft = (fn, d) => { try { const v = fn(); return v == null ? d : v; } catch (e) { return d; } };
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const wiki = fn => (window.NNWiki && typeof NNWiki[fn] === 'function' ? NNWiki[fn] : null);
  const pickOf = list => list[Math.floor(Math.random() * list.length)];

  /* ---------------- words ---------------- */
  const STOP = new Set(('a an the and or but of to in on at by for with from into out up is are am was were be been do does did can could ' +
    'should would will i me my we our you your it its this that these those there here what which who how why when where whats hows ' +
    'get got have has had need want find off make go use tell about any some one much many so if then than as please dot hey hi does thing things').split(' '));
  const norm = s => String(s || '').toLowerCase().replace(/[\u2018\u2019']/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
  const stem = w => w.length > 4 && w.endsWith('ies') ? w.slice(0, -3) + 'y' : w.length > 4 && w.endsWith('ing') ? w.slice(0, -3) : w.length > 5 && w.endsWith('ed') ? w.slice(0, -2) : w.length > 4 && /(sh|ch|x|ss)es$/.test(w) ? w.slice(0, -2) : w.length > 3 && w.endsWith('s') && !w.endsWith('ss') ? w.slice(0, -1) : w;
  const toks = s => norm(s).split(' ').filter(Boolean).map(stem);
  const content = s => norm(s).split(' ').filter(w => w.length > 1 && !STOP.has(w)).map(stem).filter(w => !STOP.has(w));
  /* small typos: one slip in a middling word, two in a long one */
  function near(a, b) {
    if (a === b) return true; const la = a.length, lb = b.length, L = Math.max(la, lb), max = L >= 8 ? 2 : L >= 4 ? 1 : 0; if (!max || Math.abs(la - lb) > max) return false;
    let prev = [], cur = []; for (let j = 0; j <= lb; j++) prev[j] = j;
    for (let i = 1; i <= la; i++) { cur = [i]; let low = i;
      for (let j = 1; j <= lb; j++) { let v = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
        if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, prev2[j - 2] + 1); cur[j] = v; if (v < low) low = v; }
      if (low > max) return false; var prev2 = prev; prev = cur; }
    return prev[lb] <= max;
  }

  /* ---------------- what the question is after ---------------- */
  function intent(q) { const n = ' ' + norm(q) + ' ';
    if (/ (how much|price|cost|worth|sell for|sells for|how many shells) /.test(n)) return 'price';
    if (/ (where|wheres|which water|what place|location) /.test(n)) return 'where';
    if (/ (when|what time|what season|which season|what weather) /.test(n)) return 'when';
    if (/ why /.test(n)) return 'why';
    if (/ (how|unlock|get the|earn|catch|buy) /.test(n)) return 'how';
    return 'what'; }
  const CUE = { where: /\b(in|at|near|by|on|along|under|beach|shore|sand|river|pond|sea|pier|lake|cove|cave|village|north|south|east|west|island|water)\b/i,
    when: /\b(morning|midday|day|evening|night|dusk|dawn|spring|summer|autumn|winter|season|tide|rain|storm|fog|snow|sunny|weather|hour|minutes?|week)\b/i,
    price: /\d|shells?\b/i, why: /\b(because|so|since|when|if|too|means|scare|spook)\b/i, how: /\b(tap|hold|press|buy|talk|walk|need|needs|bring|give|catch|use|ask|sells?|costs?|shells)\b/i, what: null };

  /* ---------------- fish, bugs and finds, straight from the game's own lists ---------------- */
  let ENT = null;
  function ents() { if (ENT) return ENT; ENT = [];
    const add = (row, type) => { if (!row || !row.id || !row.name) return; const t = toks(row.name); ENT.push({ id: row.id, name: row.name, type, row, t, n: t.join(' ') }); };
    for (const f of soft(() => X.FISH, []) || []) add(f, 'fish');
    const F = soft(() => X.FINDS, {}) || {}; for (const id in F) add(F[id], 'find');
    return ENT; }
  /* the creature a question names, typos forgiven: every word of its name must be in the question */
  function entity(q) { const qt = toks(q), qn = ' ' + qt.join(' ') + ' '; let best = null, bs = 0;
    for (const e of ents()) { let s = 0;
      if (qn.includes(' ' + e.n + ' ')) s = 10 + e.n.length;
      else if (e.t.every(w => qt.some(x => near(x, w))) && (e.t.length > 1 || e.t[0].length >= 6)) s = 5 + e.n.length * .5;
      if (s > bs) { bs = s; best = e; } }
    return best; }
  const found = e => !!e && (e.type === 'fish' ? !!soft(() => X.save.journal[e.id], null) : !!soft(() => X.save.finds[e.id], null));
  const entByTitle = title => { const n = toks(title).join(' '); return ents().find(e => e.n === n) || null; };
  const entById = id => ents().find(e => e.id === id) || null;
  function pageOf(e) { const id = wiki('idFor'); if (!id) return null; const th = soft(() => id.call(NNWiki, 'thing', e.id), null); if (th) return th;
    return soft(() => id.call(NNWiki, e.type === 'fish' ? 'fish' : e.row.kind, e.id), null) || (e.type === 'find' ? soft(() => id.call(NNWiki, 'find', e.id), null) : null); }

  const WATER = () => soft(() => X.INFO.waters, {}) || {};
  const FI = () => window.NN_FINDINFO || {};
  const list = a => a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' or ' + a[a.length - 1];
  const PART_TX = { morning: 'in the morning', day: 'around midday', evening: 'in the evening', night: 'at night' };
  const partsTx = p => !p || p === 'any' ? 'at any time of day' : list(p.map(x => PART_TX[x] || x));
  const seasTx = s => !s || s.length >= 4 ? 'all year round' : 'in ' + list(s.map(i => (soft(() => X.INFO.seasons, ['spring', 'summer', 'autumn', 'winter'])[i] || '').toLowerCase()));
  const wxTx = w => !w ? '' : ', but only in ' + list([].concat(w).map(x => x === 'sunny' ? 'sunshine' : x));
  const WAY = { fly: 'It only rises to a fly, so you need the Fly Rod kit.', ice: 'It is caught through a hole in the winter ice.', lantern: 'It only comes to the light of a Fishing Lantern.' };
  const the = n => 'the ' + String(n).replace(/^the\s+/i, '');
  const article = n => (/^[aeiou]/i.test(n) ? 'an ' : 'a ') + n;

  /* the plain answer, for something already found */
  function plain(e, it) { const r = e.row, nm = r.name; let out = [];
    if (e.type === 'fish') { const j = soft(() => X.save.journal[e.id], {}) || {}, rod = soft(() => X.RODS[r.rod].name, '');
      const The = the(nm).replace(/^t/, 'T'), where = `${The} swims in the ${WATER()[r.water] || r.water}`, when = `${partsTx(r.parts)}, ${seasTx(r.seasons)}${wxTx(r.weather)}`;
      const price = soft(() => X.sellBase(e.id), r.price), gold = soft(() => X.sellBase(e.id, true), 0);
      if (it === 'price') out = [`Barnaby pays about ${Number(price).toLocaleString()} shells for ${article(nm)}, a bit more for a big one${gold > price ? ' and about ' + Number(gold).toLocaleString() + ' for a golden one' : ''}.`];
      else if (it === 'when') out = [`You know this one! ${The} is out ${when}.`, `Look in the ${WATER()[r.water] || r.water}.`];
      else out = [`${where}, ${when}.`];
      if (it !== 'price') { if (WAY[r.need]) out.push(WAY[r.need]); else if (r.rod > 0 && rod) out.push(`It wants the ${rod} or better.`); }
      if (j.best) out.push(`Your biggest so far is ${j.best} cm.`); }
    else { const wh = soft(() => FI().wheres[r.kind][r.where], '') || '', price = soft(() => X.sellBase(e.id), r.price);
      if (it === 'price') out = [`Barnaby pays about ${Number(price).toLocaleString()} shells for ${article(nm)}.`];
      else { out = [`You have found this one before! ${the(nm).replace(/^t/, 'T')}: ${wh ? wh.charAt(0).toLowerCase() + wh.slice(1) : 'around the island'}, ${partsTx(r.parts)}, ${seasTx(r.seasons)}${wxTx(r.weather)}.`];
        if (r.kind === 'bug') out.push(r.jumpy >= 2 || r.rarity >= 3 ? 'Tiptoe up to it, it is a nervous one.' : 'Walk up gently and swing your net.'); } }
    return out.join(' '); }

  /* the nudge, for something not found yet: the kind of place and the time of day, never the page */
  const NUDGE_W = { sea: 'where the waves reach the sand', pier: 'in deeper salt water, off something wooden', mouth: 'where fresh water meets salt', river: 'in running water down in the valley', pond: 'in still water not far from the village',
    cliff: 'in running water, up high', lake: 'in still water, up high', reef: 'in warm shallows on the sunrise side', deep: 'in dark water near the big light', cave: 'somewhere only a boat and a low tide will take you', open: 'far out, past where the pier ends' };
  const NUDGE_F = { beach: 'down on the sand', flowers: 'where things are in bloom', trees: 'somewhere with bark', water: 'near fresh water', grass: 'in the long grass', lights: 'where something glows after dark', ground: 'on open ground', rocks: 'somewhere stony and warm', logs: 'under something you could nudge',
    pondtop: 'on top of still water', tidepool: 'right at the edge of the sea', pot_salt: 'in something left sitting in the sea', pot_fresh: 'in something left sitting in fresh water', rockpool: 'among the rocks when the sea is out', wrack: 'under what the sea leaves behind after bad weather', bank: 'at the edge of fresh water',
    glow: 'at the sea\u2019s edge', pot_open: 'in something left sitting far out at sea', pot_cave: 'in something left sitting where a boat and a low tide take you', dig: 'under the ground, if you had a map', star: 'on a night when the sky is busy' };
  const NUDGE_T = { morning: 'early in the day', day: 'around the middle of the day', evening: 'as the light goes', night: 'after dark' };
  const SHADOW = ['a tiny', 'a small', 'a middling', 'a large', 'a huge', 'a finned'];
  function hint(e) { const r = e.row, out = [];
    const t = !r.parts || r.parts === 'any' ? '' : r.parts.length >= 3 ? 'most of the day' : list(r.parts.map(p => NUDGE_T[p] || p));
    if (e.type === 'fish') { out.push(`Ooh, you haven\u2019t met ${the(r.name)} yet, so just a nudge: try ${NUDGE_W[r.water] || 'the water'}${t ? ', ' + t : ''}.`);
      const bits = []; if (r.weather) bits.push('it is fussy about the weather'); if (r.seasons && r.seasons.length < 4) bits.push('it is not about every season'); if (r.need) bits.push('an ordinary cast won\u2019t do');
      if (bits.length) out.push('Mind, ' + list(bits).replace(' or ', ' and ') + '.'); else if (r.shadow != null && SHADOW[r.shadow]) out.push(`Watch for ${SHADOW[r.shadow]} shadow.`); }
    else { out.push(`You haven\u2019t found ${the(r.name)} yet, so just a nudge: look ${NUDGE_F[r.where] || 'around the island'}${t ? ', ' + t : ''}.`);
      if (r.kind === 'bug' && r.rarity >= 3) out.push('And go softly, softly.'); else if (r.weather) out.push('It minds the weather.'); }
    return out.join(' '); }
  const HINT_TAIL = ' The wiki has its whole page, if you\u2019d rather have it spelled out.';

  /* ---------------- a tiny answer book, used only while the wiki is not there ---------------- */
  function builtin() { const R = soft(() => X.RODS, []) || [], rod = i => R[i] ? `${R[i].name}${R[i].price ? ' (' + Number(R[i].price).toLocaleString() + ' shells)' : ''}` : '';
    const need = k => soft(() => X.needText(k), '') || '';
    return [
      { id: 'b:rods', title: 'Rods', keys: 'rod rods bamboo reef moonwood willow better stronger upgrade tackle', text: `There are four rods: ${R.map(r => r.name).join(', ')}. Better rods are sold at the Tackle Shop in Harbour Village. ${R[1] ? `The ${R[1].name} needs ${need('rod:1') || Number(R[1].price).toLocaleString() + ' shells'}.` : ''} ${R[2] ? `The ${R[2].name} needs ${need('rod:2') || Number(R[2].price).toLocaleString() + ' shells'}.` : ''} ${R[3] ? `The ${R[3].name} needs ${need('rod:3') || Number(R[3].price).toLocaleString() + ' shells'}.` : ''} A better rod hooks harder fish and makes the green part of the reel bar wider.` },
      { id: 'b:fishing', title: 'How to fish', keys: 'fish fishing cast hook reel bite nibble bobber line snap tension catch shadow', text: 'Walk along the water until you see a fish shadow, then tap the water by it to cast. Small dips are nibbles: wait. When the bobber dips hard the button says Hook, so tap it then. Hold to reel and let go when the bar turns red, or the line snaps. A cast with no fish near the bobber stays empty.' },
      { id: 'b:scatter', title: 'Why fish scatter', keys: 'scatter scared fled spook run swim away early gone disappear empty no fish', text: 'Fish scatter because something startled them: running along the bank, or tapping to hook before the big dip. Walk, do not run, near the water, and wait for the hard dip. New fish only turn up as you walk along the water, so if it is empty, stroll on a little.' },
      { id: 'b:bait', title: 'Bait', keys: 'bait scatter lure bug hook draw', text: 'Bait draws fish to you without walking and nudges up the chance of something rare. Barnaby sells it at the general store. A netted bug can go on the hook too, from the tackle box in your bag.' },
      { id: 'b:bugs', title: 'Catching bugs', keys: 'bug bugs net tiptoe insect butterfly beetle swing flee', text: 'Walk up to a bug slowly and swing your net when the ring on the ground turns green. An orange ring means it is nervous: stand still a moment. Rare bugs need tiptoeing, and some hop away if you dither.' },
      { id: 'b:home', title: 'Your home and the home book', keys: 'home book loan cabin house room bigger grow build oakley pay debt owe nook', text: 'The home book is the bank\u2019s record of what you owe on your home. You build a bigger home first and pay it off afterwards at the bank, a bit at a time. The next step of your home opens once the book is clear.' },
      { id: 'b:bank', title: 'The bank', keys: 'bank savings interest penny shells save money deposit', text: 'The bank keeps your savings safe and pays a little interest. It also keeps your home book. Penny at the bank can pay off your home from your pocket or from savings.' },
      { id: 'b:museum', title: 'The museum', keys: 'museum donate odalie curator tank wing cabinet exhibit', text: 'Odalie takes one of every fish, bug, shell and creature for the museum. Talk to her and choose Donate. Each water has its own tank, and finds go in the cabinets on the back wall.' },
      { id: 'b:tide', title: 'Tides, the boat and the Sea Cave', keys: 'tide low boat row rowboat sea cave islet crystal open grotto', text: 'Low tide comes in the mornings and the evenings. That is when the rowboat by the pier can reach the Sea Cave. You can row out to the Open Sea at any tide, and rowing home is always allowed.' },
      { id: 'b:clock', title: 'Time, seasons and weather', keys: 'time day night season spring summer autumn winter weather rain clock year long hours', text: 'The island clock never stops and is the same for the whole family. An island day lasts 5 hours 40 minutes, and each season is seven island days. Weather changes with the day. Different fish come out at different times, seasons and weather.' },
      { id: 'b:gold', title: 'Golden fish', keys: 'golden gold glitter shiny crown rare', text: 'Now and then a shadow glitters gold. A golden fish sells for three times the price. They are a little likelier with bait, and on a sunny evening.' },
      { id: 'b:shops', title: 'Shops', keys: 'shop store barnaby tackle tailor workshop furniture clothes sell buy shelf stock', text: 'Barnaby\u2019s general store buys what you catch and sells the everyday things. The Tackle Shop sells rods and lures, the Tailor sells clothes and the Workshop sells furniture. The Tailor and Workshop change their shelves every day, and anything you miss comes back.' },
      { id: 'b:projects', title: 'Family projects', keys: 'project projects bridge lift observatory greenhouse boathouse windmill lamp family town hall build give', text: 'Family projects, like the bridge and the lift, are built by everyone together. Each needs shells and things you gather. Give at the Town Hall, and read the Project Board to see what is being built now.' },
      { id: 'b:notebook', title: 'Your notebook', keys: 'notebook next goal pin journey rank stamp what do now', text: 'Your notebook is the first tab of the menu. It shows the next thing for the island, your home, your collections, your gear and the week. Pin one and it sits quietly under the corner map.' },
      { id: 'b:big', title: 'The Big One', keys: 'big one whale giant help reel together', text: 'The Big One is a giant that sometimes circles off the end of the pier, but only when someone else from the family is on the island. One person hooks it and the line only comes in while a second person nearby helps reel.' },
      { id: 'b:dot', title: 'Dot and the Info Booth', keys: 'dot booth info wiki you who mouse', text: 'I am Dot! I keep the Info Booth and I know everything. Probably. The island wiki in your menu has a page for every fish, bug, find and place.' }
    ]; }
  let BK = null;
  function builtinSearch(q, n) { BK = BK || builtin(); const qt = content(q), out = [];
    for (const p of BK) { const kt = toks(p.keys + ' ' + p.title); let s = 0; for (const w of qt) if (kt.some(k => near(w, k))) s += 2; else if (toks(p.text).includes(w)) s += .5; if (s >= 1.5) out.push({ id: p.id, title: p.title, kind: 'topic', snippet: '', score: s }); }
    return out.sort((a, b) => b.score - a.score).slice(0, n || 5); }
  const hasWiki = () => !!(wiki('search') && wiki('page'));
  function search(q, n) { let r = null; if (hasWiki()) r = soft(() => NNWiki.search(q, n), null); if (!Array.isArray(r) || !r.length) r = hasWiki() ? [] : builtinSearch(q, n); return r.filter(x => x && x.id).slice(0, n); }
  function page(id) { if (String(id).startsWith('b:')) { BK = BK || builtin(); return BK.find(p => p.id === id) || null; } const p = wiki('page'); const r = p ? soft(() => p.call(NNWiki, id), null) : null; return r && r.text ? r : null; }

  /* A wiki page as plain text is: "Title. Summary." / a line of "Label: value." facts / lines of prose, some with a
     "Heading: " in front, lists joined by "; " and tables written "(Col | Col) a | b; c | d". units() takes that apart. */
  const SPLIT = t => t.replace(/([.!?])\s+(?=[A-Z0-9"\u201c])/g, '$1\n').split('\n').map(x => x.trim()).filter(Boolean);
  function units(pg) { const out = [], T = pg.title || ''; let gid = 0;
    String(pg.text || '').split(/\n+/).forEach((ln0, li) => { let ln = ln0.trim(); if (!ln) return;
      if (li === 0 && !String(pg.id || '').startsWith('b:')) { const t = ln.startsWith(T) ? ln.slice(T.length).replace(/^[.\s]+/, '') : ln; if (t.length > 8) out.push({ k: 'sum', s: t, ctx: '' }); return; }
      const tb = ln.match(/\(([^()|]+(?: \| [^()|]+)+)\) (.*)$/);
      if (tb) { const cols = tb[1].split(' | ');
        if (/^how many$/i.test(cols[0]) && /^what$/i.test(cols[1] || '')) { const rows = tb[2].replace(/\.+$/, '').split(/; (?=\d)/).map(r => r.split(' | ')).filter(c => c.length >= 2).map(c => c[0].trim() + ' ' + c[1].trim());
          if (rows.length) out.push({ k: 's', s: `The family gathers ${rows.length > 1 ? rows.slice(0, -1).join(', ') + ' and ' + rows[rows.length - 1] : rows[0]}.`, ctx: 'need needs gather bring want things', g: gid++, i: 0, gather: 1 }); }
        ln = ln.slice(0, tb.index).trim().replace(/(^|[.;] )[A-Z][^:.;|]{2,44}:$/, '').trim(); if (!ln) return; }
      const parts = ln.split(/\. (?=[A-Z])/);
      if (parts.every(x => /^[A-Z][^:.;]{1,30}: \S/.test(x))) { for (const x of parts) { const k = x.indexOf(': '); out.push({ k: 'fact', label: x.slice(0, k), value: x.slice(k + 2).replace(/\.$/, ''), s: x, ctx: '' }); } return; }
      let head = ''; const hm = ln.match(/^([A-Z][^:.;|,]{2,44}): (?=\S)/); if (hm && hm[1].split(' ').length <= 5) { head = hm[1]; ln = ln.slice(hm[0].length); }
      ln.split(/; (?=[A-Z0-9"\u201c])/).forEach((item, n) => { const ss = SPLIT(item); let lead = ''; if (ss.length > 1 && ss[0].split(' ').length <= 3 && ss[0].length < 22) lead = ss.shift();
        ss.forEach((t, i) => { if (t.includes(' | ') || t.length < 12 || t.length > 250) return;
          if (head && n === 0 && i === 0 && /^(What|Where|Who|When|Why|How) /.test(t) && head.split(' ').length <= 4) t = head + ' is ' + t.charAt(0).toLowerCase() + t.slice(1);
          out.push({ k: 's', s: /[.!?]$/.test(t) ? t : t + '.', ctx: head + ' ' + lead, g: gid, i }); }); gid++; }); });
    return out; }
  /* a fact said the way Dot would say it */
  const FACT = { 'price': v => `the price is ${v}`, 'needs': v => `you need ${v}`, 'shells needed': v => `the family needs ${v}`, 'sold at': v => `it is sold at the ${v.replace(/^the /i, '')}`, 'sold by': v => `it is sold by ${v}`, 'found at': v => `look by the ${v.replace(/^the /i, '')}`, 'district': v => `that is in ${v}`,
    'keeper': v => `${v} keeps it`, 'opens': v => `it opens ${v.charAt(0).toLowerCase() + v.slice(1)}`, 'built by': v => `${v} builds it`, 'water': v => `the water is the ${v.replace(/^the /i, '')}`, 'near': v => `it is near ${v}` };
  function factTx(u) { const l = u.label.toLowerCase(), v = u.value; if (FACT[l]) return FACT[l](v);
    const lowV = /^[A-Z][a-z]+ [a-z]/.test(v) ? v.charAt(0).toLowerCase() + v.slice(1) : v;
    if (v.length > 60) return `${l}: ${v}`;
    return /\b(after|at|by|in|within|when|for|on)$/.test(l) || /\b(stays|runs|scares|counts|sells|opens)\b/.test(l) ? `${l} ${lowV}` : `${l} is ${lowV}`; }
  const FCUE = { price: /price|sells|needs|needed|shells|cost/i, where: /found at|district|sold at|near|water|lives|found/i, when: /season|time|weather|ready|after|interest/i, how: /needs|needed|sold|price|ready|built/i };
  function overlap(q, text) { const qt = content(q), pt = new Set(toks(text)); let n = 0; for (const w of qt) { if (pt.has(w)) n++; else if (w.length >= 5) for (const p of pt) if (p.length >= 4 && near(w, p)) { n += .8; break; } } return n; }
  const GENERIC = new Set('work mean explain tell there happen happens actually exactly'.split(' '));
  function compose(q, pg, it) { const U = units(pg); if (!U.length) return ''; const tt = toks(pg.title), qt = content(q).filter(w => !GENERIC.has(w) && !tt.some(t => t === w || near(w, t))), cue = CUE[it], fc = FCUE[it];
    const hit = (w, set) => set.some(x => x === w || (w.length >= 5 && x.length >= 4 && near(w, x)));
    U.forEach((u, i) => { const st = toks(u.s), ct = toks(u.ctx || ''); let v = 0; for (const w of qt) { if (hit(w, st)) v += 2; else if (hit(w, ct)) v += 1.5; } u.qv = v;
      if (u.k === 'fact') { if (fc && fc.test(u.label)) v += 2.2; if (/^(fish that|party|order|step|pieces|always|seasonal|rare|festival|power|kinds|table|projects|steps|fish$)/i.test(u.label)) v -= 1.5; } else if (u.k === 's') { if (cue && cue.test(u.s)) v += .6; v += Math.max(0, .5 - i * .04); if (u.gather && u.qv) v += 1; } else v += .2;
      u.v = v; u.n = i; });
    const facts = U.filter(u => u.k === 'fact'), ss = U.filter(u => u.k === 's' && !u.gather), sum = U.find(u => u.k === 'sum'), nq = ' ' + norm(q) + ' ';
    const get = / (get|buy|unlock|afford|earn|build|make|need|needs) /.test(nq), lead = () => [sum, ss.find(u => !sum || norm(u.s) !== norm(sum.s))].filter(Boolean);
    let top;
    if (Math.max(0, ...U.map(u => u.qv)) >= 1.5) { top = U.slice().sort((a, b) => b.v - a.v || a.n - b.n).slice(0, 3).filter((u, k, l) => k === 0 || (u.v >= 2 && (k < 2 || (u.k === 'fact' && l[0].k === 'fact' && l[1].k === 'fact'))));
      /* a line that leans on the one before it ("That is when...") brings that one along */
      for (const x of top.slice()) if (x.k === 's' && x.i > 0 && /^(that|this|it|they|those|these|then|each|both)\b/i.test(x.s)) { const pv = U[x.n - 1]; if (pv && pv.g === x.g && !top.includes(pv)) { if (top.length > 1) top.splice(top.findIndex(y => y !== x), 1); top.push(pv); } }
      if ((it === 'what' || it === 'how') && sum && top.length < 2 && !top.includes(sum) && top[0].s.length < 110) top.push(sum); }
    else if (it === 'price' || get) { top = facts.filter(u => (it === 'price' ? FCUE.price : /needs|needed|sold|built|price|ready/i).test(u.label)).slice(0, 3); { const ga = U.find(u => u.gather); if (ga && top.length && / (need|needs|gather|bring|want|wants) /.test(nq)) top = top.slice(0, 1).concat(ga); } if (!top.length && it === 'price') top = ss.filter(u => /\d/.test(u.s) && /costs?|price|pays?|shells/i.test(u.s)).slice(0, 1); if (!top.length) top = lead(); }
    else if (it === 'where') { top = ss.filter(u => /getting there|where/i.test(u.ctx)).slice(0, 2); if (!top.length) { top = facts.filter(u => FCUE.where.test(u.label)).slice(0, 2); if (top.length < 2 && sum) top.push(sum); } if (!top.length) top = lead(); }
    else if (it === 'when') { top = ss.filter(u => CUE.when.test(u.s)).slice(0, 2); if (!top.length) top = facts.filter(u => FCUE.when.test(u.label)).slice(0, 2); if (!top.length) top = lead(); }
    else top = lead();
    /* the price said twice (as "Price" and as "Needs") is said once */
    const nd = top.find(u => u.k === 'fact' && /^needs/i.test(u.label)); if (nd) top = top.filter(u => !(u.k === 'fact' && /^price$/i.test(u.label) && nd.value.includes(u.value.replace(/ shells$/, ''))));
    top.sort((a, b) => a.n - b.n); let out = '', fl = [];
    const flush = () => { if (!fl.length) return; const t = fl.length > 1 ? fl.slice(0, -1).join(', ') + ' and ' + fl[fl.length - 1] : fl[0]; out += (out ? ' ' : '') + (out ? t.charAt(0).toUpperCase() + t.slice(1) : pg.title + ': ' + t) + '.'; fl = []; };
    for (const u of top) { if (u.k === 'fact') { fl.push(factTx(u)); continue; } flush(); let t = u.k === 'sum' ? pg.title + ': ' + (!/^\S+[\u2019']s /.test(u.s) && (/^[A-Z][a-z]*[,:]? [a-z0-9]/.test(u.s) || /^(A|An|The|Any|Only) /.test(u.s)) ? u.s.charAt(0).toLowerCase() + u.s.slice(1) : u.s) : u.s; t = t.replace(/\s*\((?:see )?[A-Z][^()]{2,40}\)(?=[.;,]?$)/, '').replace(/\s+/g, ' '); if (out && out.length + t.length > 340) break; out += (out ? ' ' : '') + (/[.!?]$/.test(t) ? t : t + '.'); }
    flush(); compose.strong = !qt.length || U.some(u => u.qv >= 1.5); return /[.!?]$/.test(out) ? out : out + '.'; }

  /* ---------------- Dot's own words ---------------- */
  const OPEN = { how: ['Easy peasy!', 'Oh, I know this one!', 'Right, here\u2019s how.'], where: ['Ooh, I know where!', 'Let me point.', 'Follow my whiskers:'], when: ['Good timing!', 'Let me check my little clock.'], why: ['Ah, there\u2019s a reason.', 'Good question!'], price: ['Let me count on my paws.'], what: ['Oh, I know this one!', 'Let me check my little book.', 'Squeak! Yes.'] };
  const OFF = ['I only know island things, I\u2019m afraid! Ask me about fish, bugs, shops or anywhere on Nibble Nook.', 'Squeak! That one is off the edge of my map. I can tell you anything about the island, though.', 'I\u2019m a very small mouse with a very island-sized book. Try me on fishing, bugs, your home or the shops!'];
  const NOPE = ['Hmm. That one isn\u2019t in my little book. Try the wiki\u2019s search, it is much bigger than I am.', 'Oh dear, I don\u2019t know that one, and I\u2019d rather not guess. The wiki\u2019s search might.'];
  const CHAT = [[/^(hi|hello|hey|hiya|good (morning|evening|day)|yo)\b/, ['Hello, hello! I\u2019m Dot. Ask me anything about the island.', 'Squeak! Hello! What would you like to know?']], [/\b(thank|thanks|cheers|ta)\b/, ['Any time! That is what the booth is for.', 'You\u2019re welcome! Mind how you go.']],
    [/\b(who are you|your name|are you a mouse|what are you)\b/, ['I\u2019m Dot! I keep the Info Booth, and I know everything. Probably!']], [/\b(bye|goodbye|see you)\b/, ['Off you pop! Tight lines.']]];
  const GAMEWORDS = 'fish rod reel cast hook bait bug net shell shop barnaby odalie pip marigold tuck penny oakley museum pond river sea pier lake cove cave tide boat island nook home cabin bank loan tank golden tourney derby quest family project bridge lift lantern season weather wiki notebook stamp rank charm lure snorkel crab pot treasure map dig tailor workshop tackle aquarium villager islander heart gift meteor legend'.split(' ');

  /* ---------------- answering ---------------- */
  /* everything worked out on the device: Dot's wiki-mode answer, the pages for the chips, and what the AI may be shown */
  function local(q0) { const q = String(q0 || '').replace(/\s+/g, ' ').trim().slice(0, Q_MAX), nq = norm(q), it = intent(q);
    if (!nq) return { text: 'Go on, ask me something! I know everything. Probably.', pages: [], send: null, chat: true };
    if (toks(q).length <= 5) for (const [re, lines] of CHAT) if (re.test(nq)) return { text: pickOf(lines), pages: [], send: null, chat: true };
    let e = entity(q), res = search(q, 8).filter(r => r.kind !== 'cat'); const pages = [], send = [];
    if (e) { const twin = res.find(r => r.kind === 'topic' && toks(r.title).join(' ') === e.n); if (twin) { const eid = pageOf(e); res = [twin].concat(res.filter(r => r !== twin && r.id !== eid)); e = null; } }   // a guide of the same name (the Big One) is how the game works: answered plainly
    /* a creature's page is only ever passed on whole if the player has found it; otherwise the AI gets the nudge alone */
    const entOf = r => /^(fish|find):/.test(r.id) ? entById(String(r.id).slice(5)) : /^(fish|bug|creature|shell|treasure|find)$/.test(r.kind || '') ? entByTitle(r.title) : null;
    const nudge = ent => ({ title: ent.name, text: 'HINT ONLY. The player has not found this yet. Give only this nudge and say the wiki has the full page: ' + hint(ent), hint: true });
    const addPage = (id, ent) => { if (!id || pages.includes(id)) return; pages.push(id); if (String(id).startsWith('b:') && hasWiki()) return; const pg = page(id); if (!pg && !ent) return;
      send.push(ent && !found(ent) ? nudge(ent) : { title: (pg && pg.title) || (ent && ent.name) || '', text: String((pg && pg.text) || (ent && plain(ent, 'what')) || '').slice(0, 2400) }); };
    let text = '';
    if (e) { const got = found(e), pid = pageOf(e) || (res.find(r => entOf(r) === e) || {}).id;
      text = got ? plain(e, it) : hint(e) + (pid ? HINT_TAIL : '');
      if (pid) addPage(pid, e); else send.push(got ? { title: e.name, text: plain(e, 'what') } : nudge(e)); }
    const nq2 = Math.max(1, content(q).length), qc = content(q), fits = (ov, pg) => ov >= .8 && (ov / nq2 >= .5 || (ov / nq2 >= .3 && toks(pg.title).some(t => qc.some(w => w === t || near(w, t))))), good = [];
    for (const r of res) { const pe = entOf(r); if (pe && pe === e) continue; const pg = page(r.id); if (!pg) continue; pg.id = r.id;
      const ov = overlap(q, pg.title + ' ' + (pe && !found(pe) ? '' : pg.text)); if (fits(ov, pg)) { const tc = content(pg.title); good.push({ r, pe, pg, ratio: ov / nq2, frac: tc.length ? tc.filter(t => qc.some(w => w === t || near(w, t))).length / tc.length : 0 }); } }
    if (!e) {
      /* which page to answer from: one the question names outright, then a person it half-names, then the wiki's own order;
         a creature's page only when it is named in full or nothing else fits */
      const kindW = x => (it === 'where' && /^(place|district|water)$/.test(x.r.kind || '') ? 0 : 1);
      const named = good.filter(x => x.frac >= .99).sort((a, b) => kindW(a) - kindW(b)), half = good.filter(x => x.r.kind === 'person' && x.frac >= .5 && !named.includes(x));
      const rest = good.filter(x => !named.includes(x) && !half.includes(x)), order = named.concat(half, rest.filter(x => !x.pe), rest.filter(x => x.pe)).slice(0, 4);
      let pick = null, body = '';
      for (const x of order) { if (x.pe) { if (!pick) pick = x; break; } const b = compose(q, x.pg, it); if (!b) continue; if (!pick) { pick = x; body = b; } if (compose.strong) { pick = x; body = b; break; } }
      if (pick && pick.pe) { text = found(pick.pe) ? plain(pick.pe, it) : hint(pick.pe) + HINT_TAIL; addPage(pick.r.id, pick.pe); }
      else if (pick) { text = pickOf(OPEN[it] || OPEN.what) + ' ' + body; addPage(pick.r.id); }
      if (!text) { const game = content(q).some(w => GAMEWORDS.some(g => near(w, g))) || good.length > 0;
        return game ? { text: pickOf(NOPE), pages: [], send: null, search: q } : { text: pickOf(OFF), pages: [], send: null, off: true }; } }
    for (const x of good) { if (pages.length >= (e ? 3 : 5)) break; if (x.pe || x.ratio < .5 || (e && !/^(water|way|stretch)$/.test(x.r.kind || ''))) continue; addPage(x.r.id); }
    /* when the answer is a nudge, the AI sees the nudge and nothing else: a water's page lists that very creature in full */
    const out = send.some(p => p.hint) ? send.filter(p => p.hint) : send;
    return { text, pages: pages.slice(0, 3), send: out.length ? out.slice(0, 6) : null }; }

  /* today's AI answers, counted on this device only. The server keeps the real count (40 a day per player);
     this one matches it so Dot stops asking a little before the server has to say no. */
  const today = () => new Date().toISOString().slice(0, 10);
  function aiUsed() { const v = soft(() => JSON.parse(localStorage.getItem(AI_KEY) || 'null'), null); return v && v.d === today() ? v.n | 0 : 0; }
  function aiSet(n) { try { localStorage.setItem(AI_KEY, JSON.stringify({ d: today(), n })); } catch (e) {} }
  const aiCount = () => aiSet(aiUsed() + 1);
  /* which AI this hub has: 'hub' = Hub.ai.ask(gameId, { question, pages, player }, { signal }) -> Promise<{ text }>;
     'guide' = Hub.askGuide({ game, q, guide, state }) -> Promise<string>, for a signed-in player; '' = none */
  let aiShut = '';   // a server sentence that ends AI mode for this visit (signed out, not set up, out of credit)
  function aiKind() { const H = window.Hub; if (!H || aiShut) return '';
    if (H.ai && typeof H.ai.ask === 'function' && H.ai.ready !== false) return 'hub';
    if (typeof H.askGuide === 'function' && soft(() => !!H.me(), false)) return 'guide';
    return ''; }
  const aiOn = () => !!aiKind();
  const aiCan = () => aiOn() && aiUsed() < AI_DAY;
  function player() { const s = soft(() => X.save, {}) || {}; return { rod: s.rod | 0, fish: Object.keys(s.journal || {}).length, finds: Object.keys(s.finds || {}).length, museum: (s.museum || []).length + (s.museumF || []).length }; }
  function tidy(t, keep) { t = String(t == null ? '' : t).replace(/[*_#`>]/g, ''); const max = keep ? 1500 : 640;
    t = keep ? t.replace(/[ \t]+/g, ' ').replace(/ ?\n ?/g, '\n').replace(/\n{2,}/g, '\n').trim() : t.replace(/\s+/g, ' ').trim();
    if (t.length > max) { t = t.slice(0, max); const k = Math.max(t.lastIndexOf('. '), t.lastIndexOf('! '), t.lastIndexOf('? '), t.lastIndexOf('.\n')); t = k > 200 ? t.slice(0, k + 1) : t + '\u2026'; } return t; }

  /* ---------------- what the hub's AI guide is given to read ---------------- */
  /* the fixed core: these wiki guide pages, in this order, open every guide sent. Change the list and the server's
     cached copy is simply made again; nothing else depends on it. */
  const CORE = ['start', 'controls', 'casting', 'fight', 'calm', 'running', 'rods', 'bait', 'selling', 'shelf', 'bank', 'home', 'projects', 'notebook', 'handcatch', 'clock', 'tide'];
  const G_MAX = 30000, G_HARD = 39000, G_PAGES = 14, G_BIG = 3200, G_SMALL = 1700, G_CREA = 4, S_MAX = 3900;
  const HEAD = 'NIBBLE NOOK, THE GAME\nNibble Nook is a cozy fishing and collecting game on an island the whole family shares. Players catch fish, net bugs, pick up shells and sea creatures, sell them for shells (the money), give one of each kind to the museum, grow a home of their own and build family projects together. ' +
    'Dot the mouse keeps the Info Booth in Harbour Village and answers questions from the island wiki (Menu, Notebook, Wiki), which has a page for every fish, find, place and person.\n' +
    'Where a page below says a creature is not found yet, the player has not met it: the Info Booth only gives the hint shown there, and the island wiki has its full page.\n\nHOW THE GAME WORKS';
  const TABLE = /\(([^()|]+(?: \| [^()|]+)+)\) (.*)$/;
  const entOfRes = r => /^(fish|find):/.test(r.id) ? entById(String(r.id).slice(5)) : /^(fish|bug|creature|shell|treasure|find)$/.test(r.kind || '') ? entByTitle(r.title) : null;
  /* a wiki page as lines the AI can read: a table becomes one "- Name: column value, ..." line a row. With mask, the
     row of a creature not found yet keeps only its name; lines that name anything in hide are left out. */
  function flat(text, hide, mask) { const out = [];
    for (let ln of String(text || '').split(/\n+/)) { ln = ln.trim(); if (!ln) continue; const tb = ln.match(TABLE); let rows = null;
      if (tb) { const cols = tb[1].split(' | ');
        rows = tb[2].split('; ').map(r => { const c = r.replace(/\.$/, '').split(' | '); if (c.length !== cols.length) return r.trim() ? '- ' + r.trim() : '';
          const en = mask ? entByTitle(c[0]) : null; if (en && !found(en)) return `- ${c[0]}: not found yet, details kept back`;
          return `- ${c[0]}: ` + c.slice(1).map((v, i) => cols[i + 1].toLowerCase() + ' ' + v).join(', '); }).filter(Boolean);
        ln = ln.slice(0, tb.index).trim(); }
      if (ln && hide && hide.length) ln = ln.replace(/([.;!?]) +/g, '$1\n').split('\n').filter(s => { const l = ' ' + norm(s) + ' '; return !hide.some(h => l.includes(' ' + h + ' ')); }).join(' ');
      if (ln) out.push(ln); if (rows) for (const r of rows) out.push(r); }
    return out.join('\n'); }
  function clip(t, max) { if (t.length <= max) return t; if (max < 200) return ''; t = t.slice(0, max); const k = Math.max(t.lastIndexOf('\n'), t.lastIndexOf('. ') + 1); return (k > max * .5 ? t.slice(0, k) : t).trim() + '\n(There is more on this page in the island wiki.)'; }
  let CORE_TX = '', TOPICS = null;
  const topicIds = () => TOPICS || (TOPICS = (wiki('ids') ? soft(() => NNWiki.ids(), []) || [] : []).filter(id => String(id).startsWith('topic:')));
  function coreText() { if (CORE_TX) return CORE_TX; const parts = [HEAD]; let n = 0;
    if (hasWiki()) for (const k of CORE) { const pg = page('topic:' + k); if (pg) { parts.push('== ' + pg.title + ' ==\n' + flat(pg.text)); n++; } }
    if (n < 6) { BK = BK || builtin(); for (const p of BK) parts.push('== ' + p.title + ' ==\n' + p.text); }
    const t = parts.join('\n\n'); if (n >= 6 || !hasWiki()) CORE_TX = t; return t; }
  const nudgeTx = en => `Not found by this player yet, so its page is kept back. The Info Booth\u2019s hint for it, and all that is said about it here: ${hint(en)} The island wiki has its full page.`;
  /* the guide for one question: { guide, core (its length), titles, ids (pages for the chips), hint } */
  function guideFor(q, first) { const core = coreText(), inCore = new Set(CORE.map(k => 'topic:' + k)), e = entity(q), pagesL = [];
    const res = search(q, G_PAGES + 4).filter(r => r.kind !== 'cat');
    const twin = en => res.some(r => r.kind === 'topic' && toks(r.title).join(' ') === en.n);   // a guide of the same name (the Big One) is how the game works
    const secret = en => !!en && !found(en) && !twin(en);
    const push = (id, en) => { if (id && !pagesL.some(x => x.id === id)) pagesL.push({ id, en: en || null }); };
    /* the order sent: the creature the question names, the wiki's matches that are not creatures, a few creatures it
       matched in passing, then other guide pages that share words with the question */
    if (e) push(pageOf(e) || 'ent:' + e.id, e); const crea = []; let lines = 0;
    for (const id of first || []) if (!String(id).startsWith('b:')) push(id, /^(fish|find):/.test(id) ? entById(String(id).slice(5)) : null);   // the pages Dot's own answer came from
    for (const r of res) { const en = entOfRes(r); if (en && en !== e) crea.push([r.id, en]); else if (r.kind !== 'line' || ++lines <= 2) push(r.id, en); }
    for (const c of crea.slice(0, G_CREA)) push(c[0], c[1]);
    { const qc = content(q).filter(w => !GENERIC.has(w)), more = [];
      if (qc.length) for (const id of topicIds()) { if (inCore.has(id) || pagesL.some(x => x.id === id)) continue; const pg = page(id); if (!pg) continue; const tt = toks(pg.title), tx = new Set(toks(pg.text)); let v = 0;
        for (const w of qc) { if (tt.some(t => t === w || near(w, t))) v += 3; else if (tx.has(w)) v += 1; } if (v >= 2 || v >= qc.length) more.push([id, v]); }
      more.sort((a, b) => b[1] - a[1]); for (const m of more.slice(0, 6)) push(m[0]); }
    const hide = []; for (const x of pagesL) if (secret(x.en)) { const n = norm(x.en.name); if (n && !hide.includes(n)) hide.push(n); }
    let out = core + '\n\nPAGES FROM THE ISLAND WIKI FOR THIS QUESTION', n = 0; const titles = [], ids = [];
    for (const x of pagesL) { if (n >= G_PAGES || out.length > G_MAX - 260) break; if (inCore.has(x.id) || String(x.id).startsWith('b:')) continue;
      let title = '', body = '', isHint = false;
      if (x.en && !found(x.en)) { title = x.en.name; body = nudgeTx(x.en); isHint = true; }
      else { const pg = String(x.id).startsWith('ent:') ? { title: x.en.name, text: plain(x.en, 'what') } : page(x.id); if (!pg) continue; title = pg.title; body = clip(flat(pg.text, hide, true), Math.min(n < 4 ? G_BIG : G_SMALL, G_MAX - out.length - 60)); }
      if (!body) continue; out += '\n\n== ' + title + ' ==\n' + body; n++; titles.push(title + (isHint ? ' (hint only)' : '')); if (!String(x.id).startsWith('ent:') && (!x.en || x.en === e)) ids.push(x.id); }
    if (!n) out += '\n\n(No page of the island wiki matched this question.)';
    return { guide: out.slice(0, G_HARD), core: core.length, titles, ids, hint: secret(e) }; }
  /* plain lines about the island now and this player's game. No name, no id. */
  function facts() { const s = soft(() => X.save, {}) || {}, L = [], num = v => Number(v || 0).toLocaleString('en-US'), c = soft(() => X.clock(), null), G = soft(() => X.G, {}) || {};
    const add = fn => { const t = soft(fn, ''); if (t) L.push(String(t).replace(/\s+/g, ' ').trim()); };
    if (c) add(() => { const low = soft(() => !!NNVoyage.lowTide(c), null); return `On the island right now: ${soft(() => X.INFO.seasons[c.season], 'a season')}, day ${c.dayOfSeason} of 7, ${String(soft(() => X.PART_NAME[c.part], c.part)).toLowerCase()}, weather ${c.weather === 'sunny' ? (c.part === 'night' ? 'clear' : 'sunny') : c.weather}${low == null ? '' : ', tide ' + (low ? 'low' : 'high')}.`; });
    add(() => { const l = String(G.ev && G.ev.label || '').replace(/[^\x20-\x7e]/g, '').replace(/\s+/g, ' ').trim(); return l ? `Events today: ${l}.` : ''; });
    add(() => { if (G.area && G.area !== 'island') { const r = X.rooms && X.rooms[G.area]; return r && r.status ? `The player is ${r.status}.` : 'The player is indoors.'; }
      if (G.interior) return 'The player is indoors.'; const D = NNWorld.DISTRICTS || (window.NN_WORLDDATA || {}).DISTRICTS || []; let best = null, bd = 1e9;
      for (const d of D) { const k = Math.hypot(d.x - G.px, d.z - G.pz); if (k < bd) { bd = k; best = d; } } return best ? `The player is in or near ${best.label}.` : ''; });
    add(() => { const R = X.RODS, own = (s.rods || [0]).map(i => R[i] && R[i].name).filter(Boolean); return `Rod in use: ${R[s.rod | 0].name}. Rods owned: ${own.join(', ') || R[0].name}.`; });
    add(() => `Kinds of fish caught: ${Object.keys(s.journal || {}).length} of ${X.FISH.length}. Kinds of finds (bugs, shells, sea creatures, treasures) found: ${Object.keys(s.finds || {}).length} of ${Object.keys(X.FINDS).length}. Given to the museum: ${(s.museum || []).length + (s.museumF || []).length}. Fish caught in all: ${num(soft(() => s.stats.caught, 0))}.`);
    add(() => `In the bag: ${(s.bag || []).length} fish${(s.packed || []).length ? ' and ' + s.packed.length + ' packed clothes' : ''}, of ${X.BAG_MAX} places; ${num(s.bait)} bait.`);
    add(() => { const owe = soft(() => NNBank.loan(), 0) || 0; return `Shells in pocket: ${num(soft(() => X.wallet.pocket(), s.shells))}. Savings at the bank: ${num(soft(() => X.wallet.savings(), 0))}. ${owe > 0 ? 'Still owed in the home book: ' + num(owe) + ' shells.' : 'Nothing is owed in the home book.'}`; });
    add(() => { const h = NNHome.next(); return h ? `Next step for the home: ${h.name}, ${num(h.price)} shells${h.ready ? '' : ' (it opens once the home book is clear)'}.` : 'Every step of the home is built.'; });
    add(() => { const p = NNProjects.current(); if (!p) return ''; const ls = (p.lines || []).map(l => `${num(l.have)} of ${num(l.n)} ${l.name}`);
      return `Family project open now: ${p.row.name}, ${num(p.shells)} of ${num(p.pot)} shells given${ls.length ? '; gathered so far: ' + ls.join(', ') : ''}${p.planned ? ' (its building is still being planned)' : ''}.`; });
    add(() => { const v = NNVisitors.today(); return v && v.length ? `Visiting the island today: ${v.map(o => o.v.name + (o.v.animal ? ' the ' + o.v.animal : '')).join(' and ')}.` : 'No visitor is on the island today.'; });
    add(() => { const h = X.hotToday().map(id => X.thingName(id)).filter(Boolean); return h.length ? `Barnaby\u2019s wanted list today (pays double): ${h.join(', ')}.` : ''; });
    return L.join('\n').slice(0, S_MAX); }

  /* ---------------- asking ---------------- */
  const LEAD = ['Let me check my little book.', 'Squeak! Let me see.', 'Right, here is what I have.', 'I had a good think about that one.', 'Whiskers on, thinking cap on.'];
  const LEAD_HINT = ['Just a nudge for that one, mind.', 'Ooh, I mustn\u2019t spoil that one. A nudge:'];
  const SRC = { ai: 'Dot thought this one over with the island\u2019s AI helper.', notes: 'Dot answered this one from her own notes.', slow: 'The AI helper was slow just now, so Dot answered from her own notes.' };
  /* the server's own sentences that are worth showing as they are: daily limits, signing in, set-up and credit */
  const SAID_DAY = /asked plenty|a lot of questions today|try again tomorrow/i, SAID_SHUT = /sign in|isn.t set up|out of credit|key checked/i;
  let lastSent = null;
  /* NNBooth.ask(question, opts?) -> Promise<{ text, pages, mode, note? }>. mode is 'ai' or 'wiki'; note is the small line
     under the answer. opts.signal (an AbortSignal) gives up the wait (the hub's own call cannot be called back). */
  function ask(q, opts) { const L = soft(() => local(q), null) || { text: pickOf(NOPE), pages: [], send: null };
    const kind = aiKind(), qq = String(q == null ? '' : q).replace(/\s+/g, ' ').trim().slice(0, Q_MAX);
    const wikiAns = (note, more) => Object.assign({ text: L.text, pages: L.pages, mode: 'wiki', off: !!L.off, search: L.search || null, note: note || '' }, more || null);
    if (!kind || L.chat || qq.length < 2) return Promise.resolve(wikiAns());
    if (aiUsed() >= AI_DAY) return Promise.resolve(wikiAns(SRC.notes));
    let gd = null; if (kind === 'guide') { gd = soft(() => guideFor(qq, L.pages), null); if (!gd || gd.guide.length < 200) return Promise.resolve(wikiAns(SRC.notes)); } else if (!L.send) return Promise.resolve(wikiAns());
    return new Promise(done => { let over = false, timer = 0; const ac = typeof AbortController === 'function' ? new AbortController() : null;
      const end = ans => { if (over) return; over = true; clearTimeout(timer); if (opts && opts.signal) opts.signal.removeEventListener('abort', stop); done(ans); };
      const stop = () => { if (ac) try { ac.abort(); } catch (e) {} end(wikiAns('', { cancelled: true })); };
      if (opts && opts.signal) { if (opts.signal.aborted) return stop(); opts.signal.addEventListener('abort', stop); }
      timer = setTimeout(() => { if (ac) try { ac.abort(); } catch (e) {} end(wikiAns(SRC.slow)); }, AI_WAIT);
      aiCount();
      const fail = err => { const m = String((err && err.message) || '').replace(/\s+/g, ' ').trim().slice(0, 200);
        if (SAID_DAY.test(m)) { aiSet(AI_DAY); return end(wikiAns(m)); }
        if (SAID_SHUT.test(m)) { aiShut = m; return end(wikiAns(m)); }
        end(wikiAns(SRC.notes)); };
      let p;
      try { if (kind === 'hub') p = Hub.ai.ask(GAME, { question: qq, pages: L.send, player: player() }, { signal: ac ? ac.signal : undefined });
        else { const state = soft(facts, ''); lastSent = { q: qq, guide: gd.guide, state, titles: gd.titles, core: gd.core, hint: gd.hint }; p = Hub.askGuide({ game: GAME_NAME, q: qq, guide: gd.guide, state }); } } catch (e) { return fail(e); }
      Promise.resolve(p).then(r => {
        if (kind === 'hub') { const t = r && !r.refused && typeof r.text === 'string' ? tidy(r.text) : ''; return t ? end({ text: t, pages: L.pages, mode: 'ai', note: SRC.ai }) : end(wikiAns(SRC.notes)); }
        const t = typeof r === 'string' ? tidy(r, true) : ''; if (!t) return end(wikiAns(SRC.notes));
        const pages = L.off ? [] : [...new Set((L.pages || []).concat(gd.ids))].slice(0, 3);
        end({ text: pickOf(gd.hint ? LEAD_HINT : LEAD) + (t.includes('\n') ? '\n' : ' ') + t, pages, mode: 'ai', note: SRC.ai }); }, fail); }); }

  /* ---------------- questions to start from, by where the player is in the game ---------------- */
  function suggestions() { const s = soft(() => X.save, {}) || {}, R = soft(() => X.RODS, []) || [], out = [], own = (s.rods || [0]).reduce((a, b) => Math.max(a, b), 0);
    const caught = soft(() => s.stats.caught, 0) || 0, nf = Object.keys(s.finds || {}).length, day = soft(() => X.clock().day, 0) | 0;
    if (caught < 12) out.push('Why did the fish scatter?');
    if (R[own + 1]) out.push(`How do I get the ${R[own + 1].name}?`);
    if (soft(() => window.NNBank && NNBank.loan(), 0) > 0 || (s.bank && s.bank.loan > 0)) out.push('What is the home book?'); else out.push('How do I make my home bigger?');
    const F = Object.values(soft(() => X.FINDS, {}) || {}).filter(f => f.kind === 'shell' && f.rarity <= 2), fd = F.length ? F[(day + nf) % F.length] : null;
    if (fd) out.push(`Where do I look for ${article(fd.name)}?`);
    if (nf < 6) out.push('How do I catch bugs?');
    const more = ['When is low tide?', 'What does bait do?', 'How do family projects work?', 'What is the Big One?', 'How do golden fish work?', 'What does the museum want?', 'How long is an island day?'];
    for (let i = 0; out.length < 4 && i < more.length; i++) out.push(more[(day + lastOpen + i) % more.length]);
    return [...new Set(out)].slice(0, 4); }

  /* ---------------- Dot's picture: painted once, small ---------------- */
  let face = null;
  function dotFace() { if (face) return face; const c = document.createElement('canvas'); c.width = c.height = 144; const g = c.getContext('2d'); if (!g) return (face = '');
    const ink = '#4a3526', circ = (x, y, r, f, st) => { g.beginPath(); g.arc(x, y, r, 0, 6.2832); g.fillStyle = f; g.fill(); if (st !== false) { g.lineWidth = 4; g.strokeStyle = ink; g.stroke(); } };
    circ(72, 72, 68, '#fff0b8'); g.save(); g.beginPath(); g.arc(72, 72, 66, 0, 6.2832); g.clip();
    g.fillStyle = '#4a7ac8'; g.beginPath(); g.ellipse(72, 136, 44, 22, 0, 0, 6.2832); g.fill(); g.lineWidth = 4; g.strokeStyle = ink; g.stroke();
    circ(36, 50, 23, '#b8b0a8'); circ(108, 50, 23, '#b8b0a8'); circ(36, 51, 13, '#f4c2b4', false); circ(108, 51, 13, '#f4c2b4', false);
    circ(72, 84, 38, '#b8b0a8'); g.fillStyle = '#fff4ec'; g.beginPath(); g.ellipse(72, 98, 24, 18, 0, 0, 6.2832); g.fill();
    circ(58, 78, 5, ink, false); circ(86, 78, 5, ink, false); circ(60, 76, 1.8, '#fff', false); circ(88, 76, 1.8, '#fff', false); circ(72, 92, 5, '#f09a86');
    g.lineWidth = 3; g.strokeStyle = ink; g.lineCap = 'round'; g.beginPath(); g.moveTo(72, 97); g.quadraticCurveTo(66, 106, 60, 101); g.moveTo(72, 97); g.quadraticCurveTo(78, 106, 84, 101); g.stroke();
    g.lineWidth = 2; g.beginPath(); for (const s of [-1, 1]) { g.moveTo(72 + s * 22, 94); g.lineTo(72 + s * 44, 88); g.moveTo(72 + s * 22, 99); g.lineTo(72 + s * 44, 102); } g.stroke();
    g.fillStyle = '#e0704a'; g.strokeStyle = ink; g.lineWidth = 4; g.beginPath(); g.moveTo(46, 50); g.quadraticCurveTo(72, 14, 98, 50); g.closePath(); g.fill(); g.stroke(); g.fillRect(40, 46, 64, 9); g.strokeRect(40, 46, 64, 9);
    g.fillStyle = '#fff'; g.font = '700 17px sans-serif'; g.textAlign = 'center'; g.fillText('i', 72, 43); g.restore();
    return (face = soft(() => c.toDataURL('image/png'), '')); }

  /* ---------------- the panel ---------------- */
  const HELLO = ['Hello! I\u2019m Dot, and I know everything. Probably! What would you like to know?', 'Squeak! Welcome to the Info Booth. Ask me anything about the island.', 'Ask away! If it is on the island, it is in my little book.'];
  const DOOR = ['Hello hello! This is the Info Booth! Ask me anything at all about the island, and I will know. Probably!', 'Squeak! Questions? I love questions. Ask me one!', 'Welcome to the Info Booth! I have a very small book with a very great deal in it.'];
  function html() { return `<div class="bth"><div class="bth-top"><img class="bth-dot" alt="Dot" src="${dotFace()}"><div class="bth-bub" aria-live="polite"><p class="bth-say" style="white-space:pre-line;max-height:min(42vh,300px);overflow-y:auto;-webkit-overflow-scrolling:touch"></p><small class="bth-src" hidden style="display:none;margin-top:6px;font-size:13px;line-height:1.3;opacity:.7"></small><div class="bth-think" hidden><span></span><span></span><span></span><button type="button" class="btn bth-stop">Never mind</button></div></div></div>` +
    `<div class="bth-more" hidden></div><form class="bth-ask" autocomplete="off"><input class="bth-q" type="text" inputmode="text" enterkeyhint="send" maxlength="${Q_MAX}" placeholder="Ask Dot about the island\u2026" aria-label="Your question for Dot" autocomplete="off" autocorrect="on" spellcheck="true"><button type="submit" class="btn p bth-go">Ask</button></form>` +
    `<div class="bth-sug"></div><small class="bth-fine"></small></div>`; }
  function fine(root) { const f = root.querySelector('.bth-fine'); if (!f) return;
    if (!aiOn()) { f.textContent = 'Dot answers from her own notes, the island wiki. Nothing you ask is kept or sent anywhere.'; return; }
    const left = AI_DAY - aiUsed();
    f.textContent = left <= 0 ? 'The island\u2019s AI helper has had a busy day, so Dot is answering from her own notes until tomorrow.'
      : 'Dot thinks questions over with the island\u2019s AI helper. Your question, some wiki pages and a few plain facts about your game are sent to it. Your name is not, and nothing is kept.' + (left <= AI_NEAR ? ` The helper has ${left} more answer${left === 1 ? '' : 's'} in it today; after that Dot uses her notes.` : ''); }
  /* the small line under Dot's words: who answered (the AI helper or her notes), or the hub's own sentence about a limit */
  function source(root, text) { const el = root.querySelector('.bth-src'); if (!el) return; el.textContent = text || ''; el.hidden = !text; el.style.display = text ? 'block' : 'none'; }
  function chips(root, ans) { const m = root.querySelector('.bth-more'); if (!m) return; const parts = [];
    for (const id of ans.pages || []) { if (String(id).startsWith('b:')) continue; const pg = page(id); if (pg && pg.title) parts.push(`<button type="button" class="bth-chip" data-wiki="${esc(id)}">${esc(pg.title)}</button>`); }
    if (ans.search && wiki('openSearch')) parts.push(`<button type="button" class="bth-chip" data-find="${esc(ans.search)}">Search the wiki</button>`);
    m.innerHTML = parts.length ? `<b>${ans.search ? 'Try' : 'Read more'}</b>` + parts.join('') : ''; m.hidden = !parts.length; }
  function sugs(root) { const s = root.querySelector('.bth-sug'); if (s) s.innerHTML = '<b>You could ask</b>' + suggestions().map(t => `<button type="button" class="bth-chip q" data-q="${esc(t)}">${esc(t)}</button>`).join(''); }
  function say(root, text) { const p = root.querySelector('.bth-say'), b = root.querySelector('.bth-bub'); if (!p) return; p.textContent = text; p.hidden = !text; if (b) { b.classList.remove('pop'); void b.offsetWidth; b.classList.add('pop'); } }
  function thinking(root, on) { const t = root.querySelector('.bth-think'), d = root.querySelector('.bth-dot'), go = root.querySelector('.bth-go'); if (t) t.hidden = !on; if (d) d.classList.toggle('busy', !!on); if (go) go.disabled = false; if (on) { const p = root.querySelector('.bth-say'); if (p) { p.textContent = 'Let me think\u2026'; p.hidden = false; } source(root, 'Dot is thinking it over with the island\u2019s AI helper\u2026'); } }

  function submit(root, q) { q = String(q || '').replace(/\s+/g, ' ').trim(); if (!q || !root.isConnected) return; if (live) live.abort();
    const mine = ++seq, inp = root.querySelector('.bth-q'), ac = typeof AbortController === 'function' ? new AbortController() : null; live = ac;
    const more = root.querySelector('.bth-more'); if (more) more.hidden = true;
    const slow = aiCan(); source(root, ''); if (slow) thinking(root, true);
    /* the panel closing while she thinks gives up the wait */
    const watch = slow && ac ? setInterval(() => { const ov = root.closest('.ov'); if (!root.isConnected || (ov && !ov.classList.contains('on'))) { clearInterval(watch); ac.abort(); } }, 400) : 0;
    ask(q, { signal: ac ? ac.signal : undefined }).then(ans => { clearInterval(watch); if (live === ac) live = null; if (mine !== seq || !root.isConnected) return; thinking(root, false); fine(root);
      if (ans.cancelled) { source(root, ''); say(root, 'Never mind! Ask me another way if you like.'); return; }
      say(root, ans.text); source(root, ans.note); chips(root, ans); if (inp && inp.value.replace(/\s+/g, ' ').trim() === q) { inp.value = ''; }
      const body = root.closest('.pbody'); if (body) body.scrollTop = 0;
      soft(() => X.AU.sfx('ui'), 0); }); }

  /* typing: the game's keys must not hear it, and an iPhone's keyboard must not shove the page about */
  function wire(root) { const inp = root.querySelector('.bth-q'), form = root.querySelector('.bth-ask'), panel = root.closest('.ov'), vv = window.visualViewport;
    const hush = e => { if (e.code !== 'Escape') e.stopPropagation(); };
    for (const k of ['keydown', 'keyup', 'keypress']) inp.addEventListener(k, hush);
    /* the game's own pointer and touch listeners never hear a touch on the box, and a tap always focuses it (iOS only opens the keyboard from inside the tap itself) */
    const quiet = e => e.stopPropagation(); for (const k of ['pointerdown', 'pointermove', 'pointerup', 'touchstart', 'touchmove', 'touchend', 'mousedown', 'click']) inp.addEventListener(k, quiet, { passive: true });
    const wake = () => { if (document.activeElement !== inp) soft(() => inp.focus({ preventScroll: true }), 0); }; inp.addEventListener('touchend', wake, { passive: true }); inp.addEventListener('click', wake);
    form.addEventListener('submit', e => { e.preventDefault(); const q = inp.value; if (X && X.TOUCH) inp.blur(); submit(root, q); });
    const fit = () => { if (!panel || !vv || !root.isConnected) return; const lost = window.innerHeight - vv.height;
      if (document.activeElement === inp && lost > 80) { panel.style.top = vv.offsetTop + 'px'; panel.style.bottom = 'auto'; panel.style.height = vv.height + 'px'; panel.classList.add('bth-kb'); if (window.scrollY) window.scrollTo(0, 0); inp.scrollIntoView({ block: 'nearest' }); }
      else unfit(); };
    const unfit = () => { if (!panel) return; panel.style.top = panel.style.bottom = panel.style.height = ''; panel.classList.remove('bth-kb'); if (window.scrollY) window.scrollTo(0, 0); };
    inp.addEventListener('focus', () => { if (vv) { vv.addEventListener('resize', fit); vv.addEventListener('scroll', fit); } setTimeout(fit, 60); setTimeout(fit, 350); });
    inp.addEventListener('blur', () => { if (vv) { vv.removeEventListener('resize', fit); vv.removeEventListener('scroll', fit); } unfit(); setTimeout(unfit, 120); }); }

  function open(q) { if (!X || !X.openPanel) return; lastOpen++; if (live) { live.abort(); live = null; } seq++;
    let root = null;
    X.openPanel('Ask Dot', null, null, html, e => { const t = e.target.closest('[data-q],[data-wiki],[data-find],.bth-stop'); if (!t || !root) return;
      if (t.dataset.q) { soft(() => X.AU.sfx('ui'), 0); submit(root, t.dataset.q); }
      else if (t.dataset.wiki) { const o = wiki('open'); if (o) soft(() => o.call(NNWiki, t.dataset.wiki), 0); }
      else if (t.dataset.find) { const o = wiki('openSearch'); if (o) soft(() => o.call(NNWiki, t.dataset.find), 0); }
      else if (live) live.abort(); });
    root = document.querySelector('#pBody .bth'); if (!root) return; wire(root); sugs(root); fine(root);
    if (q) submit(root, q); else say(root, pickOf(HELLO));
    if (!(X && X.TOUCH)) setTimeout(() => { const i = root.querySelector('.bth-q'); if (i && root.isConnected) soft(() => i.focus({ preventScroll: true }), 0); }, 80); }

  window.NNBooth = {
    init(x) { X = x; ENT = null; BK = null;
      if (window.NNBuildings && typeof NNBuildings.setTalk === 'function') NNBuildings.setTalk('booth', () => (soft(() => X.welcomed(), true) ? { line: pickOf(DOOR), buttons: [{ t: 'Ask Dot', p: true, go: () => open() }] } : null)); },
    open, ask,
    dbg: () => ({ units, compose: (q, id) => { const pg = page(id); pg.id = id; const t = compose(q, pg, intent(q)); return { t, strong: compose.strong }; }, wiki: hasWiki(), ai: aiOn(), aiKind: aiKind(), aiUsed: aiUsed(), aiDay: AI_DAY, aiSet, local, guide: guideFor, facts, core: coreText, last: () => lastSent, reset: () => { aiShut = ''; }, hint: id => { const e = ents().find(x => x.id === id); return e ? hint(e) : null; }, suggestions })
  };
})();
