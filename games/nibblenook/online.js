'use strict';
/* ============ Nibble Nook ↔ Hearthside bridge ============
   Cloud saves, leaderboards, activity feed, nook snapshots and "online now" status.
   When the game runs on its own (no hub files), window.Hub is missing, this file does nothing,
   and the game saves to localStorage only. The game only calls window.ONLINE if it exists.

   Boards:  biggest (per species: heroId = fish id, cls = water), museum, caught, tw-<week> (weekly tourney)
   Hidden:  nook (value = save time so the newest wins; meta = displayed tanks) so family can visit your nook. */
(function(){
  if (typeof window.Hub === 'undefined') return;           // standalone: no hub
  const GAME = 'nibblenook', NAME = 'Nibble Nook', HUB_URL = '../../index.html';
  const uid = localStorage.getItem('hub-uid');
  if (!uid && Hub.mode !== 'down') { location.replace(HUB_URL); return; }
  const KEY = GAME + '-save-' + (uid || 'offline');
  let ready = false, timer = null, pending = null, status = 'Playing ' + NAME;
  document.addEventListener('DOMContentLoaded', () => document.body.classList.add('online'));

  async function push() {
    clearTimeout(timer); timer = null; if (!pending) return; const d = pending; pending = null;
    try { await Hub.putSave(GAME, d); } catch (e) { pending = pending || d; timer = setTimeout(push, 20000); }
  }
  const beat = () => Hub.heartbeat(status).catch(() => {});
  const me = () => Hub.me() || {};
  const score = (board, heroId, hero, value, extra) => Hub.postScore(Object.assign({ game: GAME, board, heroId, hero: String(hero).slice(0, 24), value }, extra || {})).catch(() => {});
  const post = (kind, text) => Hub.postActivity({ game: GAME, kind, text: text.slice(0, 200) }).catch(() => {});
  const RARE = ['', '', '', 'rare', 'very rare', 'legendary'];

  window.ONLINE = {
    async boot() {
      try { await Hub.init(); } catch (e) {}
      const m = Hub.me();
      if (!m) { if (Hub.mode === 'down') return readLocal(); location.replace(HUB_URL); return new Promise(() => {}); }
      if (m.id !== uid) { localStorage.setItem('hub-uid', m.id); location.reload(); return new Promise(() => {}); }
      let cloud = null; try { cloud = await Hub.loadSave(GAME); } catch (e) { /* offline: play from the local copy */ }
      ready = true; beat(); setInterval(beat, 45000);
      return window.NN_MERGE ? window.NN_MERGE(readLocal(), cloud) : (cloud || readLocal());
    },
    myId() { return me().id || null; },
    myName() { return me().display || me().username || 'Angler'; },
    save(data) {
      localStorage.setItem(KEY, JSON.stringify(data));
      if (!ready) return; pending = data; if (!timer) timer = setTimeout(push, 3000);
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
      if (kind === 'fam') score('famtank', id, this.myName(), d.ids.length, { meta: { ids: d.ids } });
      if (kind === 'questN') score(d.board, id, this.myName(), d.n);
      if (kind === 'quest') post('act', `helped finish the family quest: ${d.text}!`);
      if (kind === 'bestie') post('level', `became best friends with ${d.who}. 💛`);
      if (kind === 'bigone') post('boss', d.n ? `landed THE BIG ONE (${d.cm} cm) with the family\u2019s help! 🐋` : `landed THE BIG ONE (${d.cm} cm)! 🐋`);
      if (kind === 'set') post('loot', `collected ${d.who}\u2019s whole ${d.set} gift set!`);
      if (kind === 'famLevel') post('act', `helped the family aquarium reach ${d.n} species. New on the island: ${d.what}!`);
      if (kind === 'derby') score(d.board, id, this.myName(), d.pts, { meta: { f: d.fish.id } });
      if (kind === 'derbyWin') post('boss', `won the fishing derby with ${d.pts} points!`);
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
      return rows.map(r => ({ user_id: r.user_id, name: (r.profiles && r.profiles.display) || r.hero, ids: (r.meta && r.meta.ids) || [] }));
    },
    /* if I topped last week's tourney, say so in the feed (once) */
    async tourneyCheck(week, fish) {
      if (!fish) return; const flag = GAME + '-tw-posted-' + week; if (localStorage.getItem(flag)) return;
      try { const rows = await this.board('tw-' + week, 1); if (rows[0] && rows[0].user_id === me().id) { localStorage.setItem(flag, '1'); post('boss', `won the weekly tourney with a ${rows[0].value} cm ${fish.name}!`); } } catch (e) {}
    },
    setStatus(s) { status = s; if (ready) beat(); },
    async beforeReload() { if (typeof window.writeSave === 'function') window.writeSave(); return push(); },
    flush() { return push(); },
    async exit() { if (typeof window.writeSave === 'function') window.writeSave(); try { await push(); } catch (e) {} location.href = HUB_URL; }
  };
  function readLocal() { try { return JSON.parse(localStorage.getItem(KEY)); } catch (e) { return null; } }
  addEventListener('visibilitychange', () => { if (document.hidden) push(); });
  addEventListener('pagehide', () => push());
})();
