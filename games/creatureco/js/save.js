'use strict';
/* ============ Saves ============
   One save holds all of a player's parks:
   { v: 1, parks: [park…], deleted: [parkId…], dex: [speciesId…], medals: { mapId: 0-3 } }
   park = { id, name, mode: 'freeform'|'sandbox', hard, created, saved, play (seconds),
            money, day, hour, seed, cam, terr: { n, h, t } }
   In the hub, ONLINE.save writes it locally and to the cloud (online.js merges copies).
   Standalone, it lives in localStorage only. */
(function () {
  const KEY = 'creatureco-save';
  const SV = CC.save = { data: { v: 1, parks: [], deleted: [], dex: [], medals: {} } };
  let timer = null;

  SV.boot = async () => {
    let d = null;
    if (window.ONLINE) d = await ONLINE.boot();
    else try { d = JSON.parse(localStorage.getItem(KEY)); } catch (e) {}
    if (d && Array.isArray(d.parks)) SV.data = Object.assign({ v: 1, parks: [], deleted: [], dex: [], medals: {} }, d);
    SV.data.parks = SV.data.parks.filter(p => p && p.id && !SV.data.deleted.includes(p.id));
  };

  /* Copy the live park (terrain, camera) into the save data. */
  SV.snapshot = () => {
    const p = CC.state.park; if (!p) return;
    CC.run('save', p);
    p.terr = CC.terrain.serialize(); p.cam = CC.cam.save(); p.saved = Date.now();
    const i = SV.data.parks.findIndex(q => q.id === p.id);
    if (i < 0) SV.data.parks.push(p); else SV.data.parks[i] = p;
  };
  SV.write = () => {
    clearTimeout(timer); timer = null;
    SV.snapshot();
    if (window.ONLINE) ONLINE.save(SV.data);
    else try { localStorage.setItem(KEY, JSON.stringify(SV.data)); } catch (e) { CC.ui.toast("Couldn't save on this device.", 'bad'); }
  };
  SV.soon = () => { if (!timer) timer = setTimeout(SV.write, 2500); };

  /* A brand-new park. Modules add their own sections in their init(park) hooks (see API.md). */
  SV.newPark = (name, mode, map) => {
    const m = map && CC.MAPS && CC.MAPS[map];
    return {
      id: CC.uid(), name: (name || 'My Zoo').trim().slice(0, 24) || 'My Zoo', mode, hard: false, map: m ? map : null,
      created: Date.now(), saved: Date.now(), play: 0, isNew: true,
      money: mode === 'sandbox' ? 0 : m && m.startMoney ? m.startMoney : CC.START_MONEY.freeform, day: 1, hour: 8,
      seed: Math.random() * 1e9 | 0, cam: null, terr: null, rating: 0,
    };
  };
  SV.list = () => SV.data.parks.slice().sort((a, b) => (b.saved || 0) - (a.saved || 0));
  SV.remove = id => {
    SV.data.parks = SV.data.parks.filter(p => p.id !== id);
    if (!SV.data.deleted.includes(id)) SV.data.deleted.push(id);
    if (window.ONLINE) ONLINE.save(SV.data); else try { localStorage.setItem(KEY, JSON.stringify(SV.data)); } catch (e) {}
  };

  // iPhones close background pages without warning: save when hidden.
  document.addEventListener('visibilitychange', () => { if (document.hidden && CC.state.park) SV.write(); });
  addEventListener('pagehide', () => { if (CC.state.park) SV.write(); });
})();
