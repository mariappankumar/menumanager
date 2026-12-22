'use strict';
// Keeps this device and the online copy (api/sync.js) in step. The app keeps working from
// localStorage; every value carries the time it changed, and the newer one wins.
(() => {
  const STATE_KEY = 'menuManager.sync.v1';
  const BACKUP_KEY = 'menuManager.presync.v1';   // this device as it was before its first sync

  let state = { seeded: false, e: {} };          // e: { path: [time, value] }
  try { const s = JSON.parse(localStorage.getItem(STATE_KEY)); if (s && s.e) state = s; } catch {}
  const persist = () => localStorage.setItem(STATE_KEY, JSON.stringify(state));

  const stable = v => v && typeof v === 'object'
    ? '{' + Object.keys(v).sort().map(k => k + ':' + stable(v[k])).join(',') + '}'
    : JSON.stringify(v);
  const filled = v => v !== '' && v !== null && v !== undefined && v !== false;
  const scalar = v => (typeof v === 'string' && v.length <= 1000) || typeof v === 'number' || typeof v === 'boolean';

  // list items: prep items have ids; groceries and purchases are matched by name
  function keysOf(list, kind) {
    const seen = {};
    return list.map(g => {
      if (kind === 'soak') return g.id;
      const n = String(g.name || '').trim().toLowerCase();
      seen[n] = (seen[n] || 0) + 1;
      return `${n}#${seen[n]}`;
    });
  }

  function flatten() {
    const out = {};
    const put = (path, v) => { out[JSON.stringify(path)] = v; };
    const putList = (path, list, kind) => {
      const keys = keysOf(list, kind);
      list.forEach((g, i) => { const { id, ...rest } = g; put([...path, keys[i]], kind === 'soak' ? rest : g); });
    };
    for (const [date, rec] of Object.entries(data)) {
      for (const [slot, it] of Object.entries(rec.meals || {}))
        for (const [f, v] of Object.entries(it || {})) if (filled(v)) put(['d', date, 'm', slot, f], v);
      for (const [f, v] of Object.entries(rec)) if (scalar(v) && filled(v)) put(['d', date, 'f', f], v);
      putList(['d', date, 'soak'], rec.soak || [], 'soak');
      putList(['d', date, 'bought'], rec.bought || [], 'bought');
    }
    for (const scope of ['week', 'month'])
      for (const [period, list] of Object.entries(groceries[scope])) putList(['g', scope, period], list, 'grocery');
    return out;
  }

  // an untouched default grocery must never override what another device typed
  const pristine = (p, v) => p[0] === 'g' && DEFAULT_GROCERIES.includes(v.name) && !v.qty && !v.price && !v.bought;

  // note the time of everything that changed since last look
  function stamp() {
    const cur = flatten(), e = state.e;
    const after = p => Math.max(Date.now(), (e[p] ? e[p][0] : 0) + 1);
    for (const [p, v] of Object.entries(cur)) {
      if (e[p] && stable(e[p][1]) === stable(v)) continue;
      const t = !e[p] && pristine(JSON.parse(p), v) ? 0 : state.seeded ? after(p) : 1;
      e[p] = [t, JSON.parse(JSON.stringify(v))];
    }
    for (const p of Object.keys(e)) if (e[p][1] !== null && !(p in cur)) e[p] = [after(p), null];
    state.seeded = true;
    persist();
  }

  // the site is public, so anything coming back is checked before it reaches the app
  const word = s => typeof s === 'string' && /^[A-Za-z]+$/.test(s) && !(s in Object.prototype) && s !== 'prototype';
  const cleanItem = v => v && typeof v === 'object' && !Array.isArray(v)
    && Object.entries(v).every(([k, x]) => word(k) && k !== 'id' && (x === null || scalar(x)));
  function valid(p, v) {
    if (!Array.isArray(p) || !p.every(s => typeof s === 'string')) return false;
    if (p[0] === 'g') return p.length === 4 && ['week', 'month'].includes(p[1]) && /^\d{4}-\d\d(-\d\d)?$/.test(p[2])
      && (v === null || (cleanItem(v) && typeof v.name === 'string'));
    if (p[0] !== 'd' || !/^\d{4}-\d\d-\d\d$/.test(p[1])) return false;
    if (p[2] === 'm') return p.length === 5 && MEALS.some(m => m.key === p[3]) && word(p[4]) && (v === null || scalar(v));
    if (p[2] === 'f') return p.length === 4 && word(p[3]) && !['meals', 'soak', 'bought'].includes(p[3]) && (v === null || scalar(v));
    if (p[2] === 'soak') return p.length === 4 && /^[a-z0-9]{1,20}$/i.test(p[3]) && (v === null || cleanItem(v));
    return p[2] === 'bought' && p.length === 4 && (v === null || (cleanItem(v) && typeof v.name === 'string'));
  }

  function apply(changes) {
    const lists = new Map();
    for (const [p, v] of changes) {
      if (p[0] === 'd' && p[2] === 'm') {
        const it = v === null ? data[p[1]]?.meals?.[p[3]] : getItem(p[1], p[3], true);
        if (it) it[p[4]] = v === null ? (p[4] === 'done' ? null : '') : v;
      } else if (p[0] === 'd' && p[2] === 'f') {
        if (v !== null) dayRec(p[1])[p[3]] = v; else if (data[p[1]]) data[p[1]][p[3]] = '';
      } else {
        const id = JSON.stringify(p.slice(0, 3));
        if (!lists.has(id)) lists.set(id, new Map());
        lists.get(id).set(p[3], v);
      }
    }
    for (const [id, ops] of lists) {
      const [a, b, c] = JSON.parse(id);
      const kind = a === 'g' ? 'grocery' : c;
      const adds = [...ops.values()].some(v => v !== null);
      let list = a === 'g' ? groceries[b][c] : data[b]?.[c];
      if (!list) {
        if (!adds) continue;
        list = a === 'g' ? (groceries[b][c] = []) : (dayRec(b)[c] = []);
      }
      const keys = keysOf(list, kind), next = [];
      const item = (k, v) => kind === 'soak' ? { id: k, ...v } : { ...v };
      list.forEach((g, i) => {
        const k = keys[i];
        if (!ops.has(k)) next.push(g);
        else if (ops.get(k) !== null) next.push(item(k, ops.get(k)));
        ops.delete(k);
      });
      for (const [k, v] of ops) if (v !== null) next.push(item(k, v));
      list.splice(0, list.length, ...next);
    }
  }

  function merge(remote) {
    stamp();   // edits made while waiting for the answer
    const changes = [];
    for (const [key, entry] of Object.entries(remote)) {
      let p;
      try { p = JSON.parse(key); } catch { continue; }
      if (!Array.isArray(entry) || !Number.isFinite(entry[0]) || !valid(p, entry[1])) continue;
      const [t, v] = entry, mine = state.e[key];
      if (mine && (t < mine[0] || stable(v) === stable(mine[1]))) { if (t > mine[0]) mine[0] = t; continue; }
      state.e[key] = [t, v];
      if (mine || v !== null) changes.push([p, v]);
    }
    if (!changes.length) { persist(); return false; }
    apply(changes);
    persist();
    localStorage.setItem(STORE_KEY, JSON.stringify(data));
    localStorage.setItem(GROC_KEY, JSON.stringify(groceries));
    stamp();
    return true;
  }

  function showStatus(text) { const el = document.getElementById('syncStatus'); if (el) el.textContent = text; }
  // redrawing would interrupt typing
  const typing = () => !!document.activeElement?.matches('textarea, input:not([type=checkbox]):not([type=radio]), select:not(#monthSel):not(#weekSel)');

  let busy = false, again = false, timer, stampTimer;
  const later = ms => { clearTimeout(timer); timer = setTimeout(sync, ms); };

  async function sync() {
    if (busy) { again = true; return; }
    busy = true;
    try {
      if (!localStorage.getItem(BACKUP_KEY)) localStorage.setItem(BACKUP_KEY, JSON.stringify({ days: data, groceries }));
      stamp();
      if (!navigator.onLine) return showStatus('Offline · saved on this device');
      const res = await fetch('api/sync', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ entries: state.e }) });
      if ([404, 405, 501, 503].includes(res.status)) return showStatus('Sync not set up yet');
      if (!res.ok) return showStatus('Sync failed · will retry');
      const { entries } = await res.json();
      if (typing()) { later(5000); return; }
      if (merge(entries || {})) render();
      showStatus(`✓ Synced at ${new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}`);
    } catch {
      showStatus('Offline · saved on this device');
    } finally {
      busy = false;
      if (again) { again = false; later(500); }
    }
  }

  window.syncTouch = () => {   // the app just saved something
    clearTimeout(stampTimer);
    stampTimer = setTimeout(stamp, 300);
    later(2000);
  };
  window.syncNow = sync;
  addEventListener('online', sync);
  addEventListener('pagehide', stamp);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') sync(); else stamp(); });
  setInterval(() => { if (document.visibilityState === 'visible') sync(); }, 60000);
  sync();
})();
