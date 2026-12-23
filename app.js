'use strict';

const STORE_KEY = 'menuManager.v1';
const GROC_KEY = 'menuManager.groceries.v1';
const MEALS = [
  { key: 'dryfruits', label: ':almond: Dry fruits', ph: 'e.g. 5 almonds, 2 walnuts', noDur: true },
  { key: 'breakfast', label: ':idli: Breakfast', ph: 'e.g. Idli & sambar' },
  { key: 'fruit',     label: '🍒 Midday Fruit', ph: 'e.g. Papaya' },
  { key: 'lunch',     label: ':thali: Lunch', ph: 'e.g. Rice, dal, poriyal' },
  { key: 'snack',     label: '☕ Evening Snack', ph: 'e.g. Sundal & tea' },
  { key: 'dinner',    label: ':roti: Dinner', ph: 'e.g. Chapati & kurma' },
];
const DISH_OPTION = 'Made a different dish';
const INSTEAD_OPTIONS = [
  'Ingredients not available',
  DISH_OPTION,
  'Not interested to eat at home',
  'Lazy to make dinner',
  'Family or Friends meet',
  'Had other work outside',
];
// "What was done instead?" choices, specific to each kind of meal.
// `ask` lists the choices that open a follow-up box (choice -> its question).
// Any choice that starts with "Ate outside" also shows an amount box.
const OUT = t => 'Ate outside \u2013 ' + t;
const OUT_COMMON = [OUT('had work outside'), OUT('busy to make food at home'), OUT('no mood to eat at home'), OUT('family or friends meet')];
const askAll = (list, q, extra = {}) => ({ ...extra, ...Object.fromEntries(list.filter(o => o.startsWith('Ate outside')).map(o => [o, q])) });
const isOutside = v => typeof v === 'string' && v.startsWith('Ate outside');
const mkCfg = (plain, outs, ask) => { const options = [...plain, ...outs]; return { options, ask: askAll(options, 'What did you have?', ask) }; };
// breakfast, lunch and dinner share one list, worded for the meal
const mealCfg = m => mkCfg([`Made a different ${m}`, 'Not hungry'], [...OUT_COMMON, OUT('ran out of ingredients'), OUT(`lazy to make ${m}`)], { [`Made a different ${m}`]: 'What did you have?' });
const INSTEAD_BY_SLOT = {
  breakfast: mealCfg('breakfast'),
  lunch: mealCfg('lunch'),
  dinner: mealCfg('dinner'),
  snack: mkCfg(['Had different snack', 'Had only tea / coffee', 'Not hungry', 'Had work'], [...OUT_COMMON, OUT('ingredients not available'), OUT('snack not available')], { 'Had different snack': 'Which snack did you have?' }),
  dryfruits: {
    options: ['Ran out of dry fruits', 'Forgot to eat', 'Missed to soak', 'Had different ones'],
    ask: { 'Had different ones': 'Which dry fruits did you have?' },
  },
  fruit: {
    options: ['Had different fruit', 'Had different snack', 'Had tea / coffee', 'Had work', 'Fruit not available', 'Not hungry'],
    ask: { 'Had different fruit': 'Which fruit did you have?', 'Had different snack': 'Which snack did you have?' },
  },
};
const insteadCfg = slot => INSTEAD_BY_SLOT[slot] || { options: INSTEAD_OPTIONS, ask: { [DISH_OPTION]: 'What dish did you make?' } };
const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/* ---------- storage ---------- */
// earlier wording of "instead" choices -> current wording
const OLD_TO_NEW = {
  'Had dinner outside': OUT('had work outside'),
  'Had other work outside': OUT('had work outside'),
  'Ate outside \u2013 busy with work': OUT('had work outside'),
  'Not interested to eat at home': OUT('no mood to eat at home'),
  'Ate outside \u2013 not in the mood': OUT('no mood to eat at home'),
  'Ate outside \u2013 not in mood to eat at home': OUT('no mood to eat at home'),
  'Family or Friends meet': OUT('family or friends meet'),
  'Ingredients not available': OUT('ingredients not available'),
  'Lazy to make dinner': OUT('lazy to make dinner'),
  'Lazy to make breakfast': OUT('lazy to make breakfast'),
  'Lazy to cook': OUT('lazy to make lunch'),
  'Ate outside \u2013 lazy to cook': OUT('lazy to make lunch'),
  'Snack not available': OUT('snack not available'),
};
let data = load();
// breakfast / lunch / dinner now share one wording ("Made a different <meal>")
for (const rec of Object.values(data)) {
  const ms = rec.meals || {};
  for (const k of ['breakfast', 'lunch', 'dinner']) {
    const it = ms[k];
    if (!it) continue;
    if (it.instead === OUT('ingredients not available')) it.instead = OUT('ran out of ingredients');
    if (it.instead === 'Made a different dish' || it.instead === `Had a different ${k}`) it.instead = `Made a different ${k}`;
  }
  if (ms.dryfruits && ms.dryfruits.instead === 'Dry fruit not available') ms.dryfruits.instead = 'Ran out of dry fruits';
  if (ms.breakfast && ms.breakfast.instead === 'Had only tea / coffee') {
    ms.breakfast.instead = 'Made a different breakfast';
    if (!ms.breakfast.detail) ms.breakfast.detail = 'Tea / coffee';
  }
}
           // { 'YYYY-MM-DD': { meals:{key:item}, chores:[item] } }
function load() {
  try {
    const raw = localStorage.getItem(STORE_KEY) || '{}';
    // earlier wording of the "Ate outside" choices -> current wording
    const fixed = Object.entries(OLD_TO_NEW).reduce((t, [o, n]) => t.split('"instead":"' + o + '"').join('"instead":"' + n + '"'), raw);
    return JSON.parse(fixed) || {};
  } catch { return {}; }
}
function save() { localStorage.setItem(STORE_KEY, JSON.stringify(data)); window.syncTouch?.(); }
let groceries = loadGroceries();   // { week: { 'YYYY-MM-DD(monday)': [item] }, month: { 'YYYY-MM': [item] } }
function loadGroceries() {
  try { const g = JSON.parse(localStorage.getItem(GROC_KEY)); if (g && g.week && g.month) return g; } catch {}
  return { week: {}, month: {} };
}
function saveGroceries() { localStorage.setItem(GROC_KEY, JSON.stringify(groceries)); window.syncTouch?.(); }

/* ---------- preferences (theme, text size, last tab) ---------- */
const PREF_KEY = 'menuManager.prefs.v1';
let prefs = { theme: 'auto', size: 'normal', tab: 'plan' };
try { Object.assign(prefs, JSON.parse(localStorage.getItem(PREF_KEY)) || {}); } catch {}
function savePrefs() { localStorage.setItem(PREF_KEY, JSON.stringify(prefs)); }
function applyPrefs() {
  const h = document.documentElement;
  if (prefs.theme === 'auto') delete h.dataset.theme; else h.dataset.theme = prefs.theme;
  h.dataset.size = prefs.size;
  document.getElementById('themeBtn').textContent = `🌓 Theme: ${prefs.theme[0].toUpperCase() + prefs.theme.slice(1)}`;
  document.getElementById('sizeBtn').textContent = `🔤 Text size: ${prefs.size === 'large' ? 'Large' : 'Normal'}`;
}
function autosize(el) { el.style.height = 'auto'; el.style.height = Math.max(el.scrollHeight, 34) + 'px'; }
function autosizeAll() { document.querySelectorAll('textarea.grow').forEach(autosize); }
function showTab() {
  document.querySelectorAll('[data-tab-section]').forEach(el => { el.hidden = el.dataset.tabSection !== prefs.tab; });
  document.querySelectorAll('.tabbar button').forEach(b => b.classList.toggle('active', b.dataset.tab === prefs.tab));
  document.body.dataset.tab = prefs.tab;
  autosizeAll();
}
addEventListener('resize', () => autosizeAll());

/* ---------- dates ---------- */
const pad = n => String(n).padStart(2, '0');
const key = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const todayKey = () => key(new Date());
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// Weeks run Monday–Sunday; only days inside the chosen month are shown.
function weeksOf(year, month) {
  const first = new Date(year, month, 1);
  const last = new Date(year, month + 1, 0);
  const start = new Date(first);
  start.setDate(start.getDate() - ((start.getDay() + 6) % 7));
  const weeks = [];
  for (let s = new Date(start); s <= last; s.setDate(s.getDate() + 7)) {
    const days = [];
    for (let i = 0; i < 7; i++) {
      const d = new Date(s); d.setDate(d.getDate() + i);
      if (d.getMonth() === month) days.push(d);
    }
    weeks.push(days);
  }
  return weeks;
}

/* ---------- state ---------- */
const now = new Date();
const view = { year: now.getFullYear(), month: now.getMonth(), week: 0, day: '' };
function pickCurrentWeek() {
  const weeks = weeksOf(view.year, view.month);
  const t = todayKey();
  const i = weeks.findIndex(w => w.some(d => key(d) === t));
  view.week = i >= 0 ? i : 0;
  view.day = i >= 0 ? t : key(weeks[0][0]);
}
pickCurrentWeek();

/* ---------- item access ---------- */
const blank = () => ({ plan: '', dur: '', done: null, instead: '' });
function dayRec(date) { return data[date] || (data[date] = { meals: {} }); }
function getItem(date, slot, create) {
  const rec = create ? dayRec(date) : data[date];
  if (!rec) return null;
  return rec.meals[slot] || (create ? (rec.meals[slot] = blank()) : null);
}
const hasPlan = it => it && it.plan && it.plan.trim() !== '';
const mins = it => Math.max(0, parseInt(it?.dur, 10) || 0);
// minutes up to 60 stay as they are; longer ones read as hours, e.g. 90 -> "1h 30m"
function fmtDur(raw) {
  const n = parseInt(raw, 10) || 0;
  if (n <= 60) return n ? String(n) : '';
  const h = Math.floor(n / 60), m = n % 60;
  return m ? `${h}h ${m}m` : `${h}h`;
}
function itemsOf(date) {
  const rec = data[date];
  if (!rec) return [];
  return MEALS.map(m => rec.meals[m.key]).filter(hasPlan);
}
function fmtMin(m) {
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60), r = m % 60;
  return r ? `${h}h ${r}m` : `${h}h`;
}

/* ---------- rendering ---------- */
// step one week back/forward, rolling over into the neighbouring month
function stepWeek(dir) {
  const wd = new Date(view.day + 'T00:00').getDay();
  let w = view.week + dir, m = view.month, y = view.year;
  if (w < 0) { m--; if (m < 0) { m = 11; y--; } w = weeksOf(y, m).length - 1; }
  else if (w >= weeksOf(y, m).length) { m++; if (m > 11) { m = 0; y++; } w = 0; }
  view.year = y; view.month = m; view.week = w;
  const wk = weeksOf(y, m)[w];
  view.day = key((wk.find(d => d.getDay() === wd)) || wk[0]);
  render();
}

function render() {
  const weeks = weeksOf(view.year, view.month);
  if (view.week >= weeks.length) view.week = weeks.length - 1;

  const wk = weeks[view.week];
  if (!wk.some(d => key(d) === view.day)) view.day = key(wk[0]);

  // month picker: a year either side of the month being viewed
  let mo = '';
  for (let y = view.year - 1; y <= view.year + 1; y++) for (let m = 0; m < 12; m++) {
    const yr = y === now.getFullYear() ? '' : ` ${String(y).slice(2)}`;
    mo += `<option value="${y}-${m}" ${y === view.year && m === view.month ? 'selected' : ''}>${MONTH_NAMES[m].slice(0, 3)}${yr}</option>`;
  }
  document.getElementById('monthSel').innerHTML = mo;
  document.getElementById('weekSel').innerHTML = weeks.map((w, i) => {
    const a = w[0], b = w[w.length - 1];
    const range = a.getDate() === b.getDate() ? `${a.getDate()}` : `${a.getDate()}\u2013${b.getDate()}`;
    return `<option value="${i}" ${i === view.week ? 'selected' : ''}>Week ${i + 1} (${range})</option>`;
  }).join('') + '<option value="today">\u21A9 Go to today</option>';
  renderChips();

  const cur = wk.find(d => key(d) === view.day);
  document.getElementById('days').innerHTML = dayHTML(cur);
  refreshDay();
  renderBought();
  renderGroceries();
  updateDatalists();
  showTab();
}

function hasData(date) {
  const rec = data[date];
  return !!rec && (MEALS.some(m => hasPlan(rec.meals[m.key])) || (rec.bought || []).length > 0 || !!rec.warmWater || !!rec.warmWaterNight || !!rec.soakAny);
}
function renderChips() {
  const wk = weeksOf(view.year, view.month)[view.week];
  document.getElementById('dayChips').innerHTML = wk.map(d => {
    const k = key(d);
    return `<button data-action="day" data-date="${k}" aria-label="${DAY_NAMES[d.getDay()]} ${d.getDate()}" class="${k === view.day ? 'active' : ''} ${k === todayKey() ? 'is-today' : ''}">${DAY_NAMES[d.getDay()].slice(0, 3)}<b>${d.getDate()}</b>${k === todayKey() ? '<em class="tday">Today</em>' : hasData(k) ? '<i class="dot"></i>' : ''}</button>`;
  }).join('');
}
// suggestions from what you typed on earlier days
function updateDatalists() {
  const sets = Object.fromEntries(MEALS.map(m => [m.key, new Set()]));
  const items = new Set();
  for (const rec of Object.values(data)) {
    for (const m of MEALS) { const pl = rec.meals?.[m.key]?.plan?.trim(); if (pl) sets[m.key].add(pl); }
    for (const g of rec.bought || []) if (g.name) items.add(g.name);
  }
  for (const b of [...Object.values(groceries.week), ...Object.values(groceries.month)]) for (const g of b) if (g.name) items.add(g.name);
  const opts = set => [...set].slice(-60).map(v => `<option value="${esc(v)}">`).join('');
  document.getElementById('dl').innerHTML =
    MEALS.map(m => `<datalist id="sug-${m.key}">${opts(sets[m.key])}</datalist>`).join('') + `<datalist id="sug-items">${opts(items)}</datalist>`;
}

// there is no litchi emoji, so draw one
const LITCHI = '<svg class="litchi" viewBox="0 0 24 24" width="1.15em" height="1.15em" aria-hidden="true"><path d="M12 5.2c.2-1.6 1.4-2.8 3.2-3" stroke="#4f8f4a" stroke-width="1.8" fill="none" stroke-linecap="round"/><path d="M12 5c2.6-1.6 5.4-1 6.4.4-2 .9-4.6 1-6.4-.4z" fill="#5da85a"/><circle cx="12" cy="14" r="8.2" fill="#d6405a"/><g fill="#f08aa0"><circle cx="8" cy="11" r="1"/><circle cx="12" cy="9.8" r="1"/><circle cx="16" cy="11" r="1"/><circle cx="6.8" cy="15" r="1"/><circle cx="10" cy="14" r="1"/><circle cx="14" cy="14" r="1"/><circle cx="17.2" cy="15" r="1"/><circle cx="8.5" cy="18" r="1"/><circle cx="12" cy="18.6" r="1"/><circle cx="15.5" cy="18" r="1"/></g></svg>';
const IDLI = '<svg class="cicon" viewBox="0 0 24 24" width="1.15em" height="1.15em" aria-hidden="true"><path d="M10 1.8c-.7.7.7 1.2 0 2M14 1.8c-.7.7.7 1.2 0 2" stroke="#9aa9ae" stroke-width="1.3" fill="none" stroke-linecap="round"/><rect x="10.5" y="5" width="3" height="1.6" rx=".7" fill="#1d6a7e"/><path d="M5 11.4c0-3.4 3-5.2 7-5.2s7 1.8 7 5.2z" fill="#2f8fa6"/><path d="M4.4 11.4h15.2v6.9a2.6 2.6 0 0 1-2.6 2.6H7a2.6 2.6 0 0 1-2.6-2.6z" fill="#e6eef1" stroke="#6f8790" stroke-width="1"/><path d="M4.4 13.6H2.4a.7.7 0 0 0-.7.7v1.6c0 .4.3.7.7.7h2M19.6 13.6h2a.7.7 0 0 1 .7.7v1.6c0 .4-.3.7-.7.7h-2" fill="none" stroke="#5f7880" stroke-width="1.3" stroke-linecap="round"/><circle cx="12" cy="16" r="1.5" fill="#d9534f"/></svg>';
const THALI = '<svg class="cicon" viewBox="0 0 24 24" width="1.15em" height="1.15em" aria-hidden="true"><circle cx="12" cy="12" r="10" fill="#eef2f3" stroke="#9fb0b5" stroke-width="1.2"/><circle cx="12" cy="12" r="8" fill="none" stroke="#c7d3d6" stroke-width=".8"/><circle cx="7.6" cy="8.4" r="2.2" fill="#e8c26a" stroke="#b99a45" stroke-width=".8"/><circle cx="12" cy="6.4" r="2.2" fill="#c96b4a" stroke="#9c4c33" stroke-width=".8"/><circle cx="16.4" cy="8.4" r="2.2" fill="#f4ecd0" stroke="#c9bd94" stroke-width=".8"/><path d="M5.8 17.6c0-2.2 1.6-3.4 3.4-3.4s3.4 1.2 3.4 3.4z" fill="#fff" stroke="#c9c9c0" stroke-width=".8"/><circle cx="16" cy="15.8" r="2.8" fill="#e3c28d" stroke="#b9945a" stroke-width=".8"/></svg>';
const ROTI = '<svg class="cicon" viewBox="0 0 24 24" width="1.15em" height="1.15em" aria-hidden="true"><circle cx="10.5" cy="12.5" r="8.6" fill="#3d4a50"/><path d="M18.6 15.6l3.8 2.5" stroke="#3d4a50" stroke-width="2.3" stroke-linecap="round"/><path d="M10.5 6.2c1.2-.6 2.4-.2 3.2.5.8-.5 2-.3 2.7.5.9.1 1.6.9 1.5 1.9.9.7 1 2 .3 2.9.3 1 0 2.1-.9 2.7-.2 1-1.2 1.7-2.2 1.6-.7.8-1.9 1-2.8.5-.9.6-2.1.4-2.8-.4-1 .2-2-.4-2.3-1.4-1-.2-1.7-1.2-1.4-2.2-.8-.7-.9-2-.2-2.8-.2-1 .4-2 1.4-2.3.2-.9 1-1.5 1.9-1.4.4-.3.9-.4 1.6-.1z" fill="#efc487" stroke="#b9853f" stroke-width=".8"/><ellipse cx="9.6" cy="10.6" rx="3.4" ry="2.2" fill="#f8e0b4" opacity=".9"/><circle cx="8" cy="11.8" r=".8" fill="#a8672a"/><circle cx="12.6" cy="13.6" r=".9" fill="#a8672a"/><circle cx="10.4" cy="15.2" r=".7" fill="#a8672a"/><circle cx="13.8" cy="10.2" r=".6" fill="#a8672a"/></svg>';
const TOQUE = '<svg class="cicon" viewBox="0 0 24 24" width="1.15em" height="1.15em" aria-hidden="true"><path d="M7 13c-2.6-.6-3.6-3-2.6-5 .8-1.6 2.6-2.2 4-1.6.5-2.2 2-3.4 3.6-3.4s3.1 1.2 3.6 3.4c1.4-.6 3.2 0 4 1.6 1 2-.1 4.4-2.6 5z" fill="#2f8fa6" stroke="#1d6a7e" stroke-width="1" stroke-linejoin="round"/><path d="M7 13h10v7.2a1 1 0 0 1-1 1H8a1 1 0 0 1-1-1z" fill="#2f8fa6" stroke="#1d6a7e" stroke-width="1" stroke-linejoin="round"/><path d="M10 6v6M14 6v6" stroke="#8cc9d8" stroke-width="1" stroke-linecap="round"/><path d="M7 16.4h10v2.4H7z" fill="#fff"/></svg>';
const TOQUEQ = '<svg class="cicon" viewBox="0 0 24 24" width="1.15em" height="1.15em" aria-hidden="true"><path d="M7 13c-2.6-.6-3.6-3-2.6-5 .8-1.6 2.6-2.2 4-1.6.5-2.2 2-3.4 3.6-3.4s3.1 1.2 3.6 3.4c1.4-.6 3.2 0 4 1.6 1 2-.1 4.4-2.6 5z" fill="#2f8fa6" stroke="#1d6a7e" stroke-width="1" stroke-linejoin="round"/><path d="M7 13h10v7.2a1 1 0 0 1-1 1H8a1 1 0 0 1-1-1z" fill="#2f8fa6" stroke="#1d6a7e" stroke-width="1" stroke-linejoin="round"/><path d="M10 6v6M14 6v6" stroke="#8cc9d8" stroke-width="1" stroke-linecap="round"/><path d="M7 16.4h10v2.4H7z" fill="#fff"/><circle cx="19" cy="18.6" r="4.6" fill="#f4a63a" stroke="#fff" stroke-width="1"/><text x="19" y="21.2" font-size="7.6" font-weight="800" font-family="system-ui,Arial" fill="#fff" text-anchor="middle">?</text></svg>';
const GLASS = '<svg class="cicon" viewBox="0 0 24 24" width="1.15em" height="1.15em" aria-hidden="true"><path d="M9.5 1.6c-.8.8.8 1.4 0 2.4M14.5 1.6c-.8.8.8 1.4 0 2.4" stroke="#9aa9ae" stroke-width="1.3" fill="none" stroke-linecap="round"/><path d="M6 7h12l-1.4 13a1 1 0 0 1-1 .9H8.4a1 1 0 0 1-1-.9z" fill="#e3f2f8" stroke="#8fa3aa" stroke-width="1" stroke-linejoin="round"/><path d="M6.8 12h10.4l-.8 8a1 1 0 0 1-1 .9H8.6a1 1 0 0 1-1-.9z" fill="#8fc7e0"/></svg>';
let _aid = 0;
const ALMOND = () => { const i = 'al' + (++_aid);
  const nut = (x, y, r, s) => `<g transform="translate(${x} ${y}) rotate(${r}) scale(${s})"><path d="M0 -7.2C2.2 -5.4 4.6 -2.4 4.7 1.2 4.8 4.6 2.8 6.8 0 7.4-2.8 6.8-4.8 4.6-4.7 1.2-4.6-2.4-2.2-5.4 0-7.2z" fill="url(#g${i})" stroke="#6b3d17" stroke-width=".7" stroke-linejoin="round"/><path d="M-2.2 -2.2C-1.6 -4 -.4 -5 .6 -5.4" stroke="url(#h${i})" stroke-width="1.6" fill="none" stroke-linecap="round"/><path d="M-1.8 1.4c.5 2 1.2 3.2 2.2 4M1.8 -1c.4 1.4.6 2.6.4 3.8" stroke="#8a5424" stroke-width=".55" fill="none" stroke-linecap="round" opacity=".7"/></g>`;
  const blanched = (x, y, r, s) => `<g transform="translate(${x} ${y}) rotate(${r}) scale(${s})"><path d="M0 -7.2C2.2 -5.4 4.6 -2.4 4.7 1.2 4.8 4.6 2.8 6.8 0 7.4-2.8 6.8-4.8 4.6-4.7 1.2-4.6-2.4-2.2-5.4 0-7.2z" fill="#f1e3c4" stroke="#b9a173" stroke-width=".7" stroke-linejoin="round"/><path d="M-2.2 -2.2C-1.6 -4 -.4 -5 .6 -5.4" stroke="#fff" stroke-width="1.5" fill="none" stroke-linecap="round" opacity=".8"/><path d="M0 -4.6v10" stroke="#d3bf92" stroke-width=".6" stroke-linecap="round"/></g>`;
  return `<svg class="cicon" viewBox="0 0 24 24" width="1.3em" height="1.3em" aria-hidden="true"><defs><radialGradient id="g${i}" cx="35%" cy="30%" r="80%"><stop offset="0" stop-color="#e2b078"/><stop offset=".55" stop-color="#b9783c"/><stop offset="1" stop-color="#7d4a1f"/></radialGradient><linearGradient id="h${i}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".55"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient></defs>${nut(8, 9, -24, 1)}${blanched(16, 10, 22, 1)}${nut(12, 17, 4, 1.05)}</svg>`; };
const ICONS = { ':toqueq:': TOQUEQ, ':almond:': ALMOND, ':glass:': GLASS, ':toque:': TOQUE, ':litchi:': LITCHI, ':idli:': IDLI, ':thali:': THALI, ':roti:': ROTI };
const iconHTML = t => { const v = ICONS[t]; return typeof v === 'function' ? v() : (v || t); };
const splitLabel = l => { const i = l.indexOf(' '); return [l.slice(0, i), l.slice(i + 1)]; };
const mhead = (label, right = '') => {
  const [ico, name] = splitLabel(label);
  const m = name.match(/^(.*?)\s*\((.*)\)$/);   // "Warm water (after dinner)" -> title + small subtitle
  const title = m ? `${m[1]}<small>${m[2]}</small>` : name;
  return `<div class="mhead"><span class="ico ${ICONS[ico] ? 'colour' : ''}">${iconHTML(ico)}</span><span class="mname">${title}</span>${right}</div>`;
};
const pills = (name, val, extra = '', dis = '') => `<div class="yn" role="radiogroup" aria-label="Done or not done">
      <label class="pill y" title="Yes"><input type="radio" name="${name}" ${extra} value="yes" aria-label="Yes" ${val === 'yes' ? 'checked' : ''} ${dis}><span>✓</span></label>
      <label class="pill n" title="No"><input type="radio" name="${name}" ${extra} value="no" aria-label="No" ${val === 'no' ? 'checked' : ''} ${dis}><span>✕</span></label>
    </div>`;

/* ---------- compact Plan page: grouped rows, details open on tap ---------- */
const MAIN_SLOTS = ['breakfast', 'lunch', 'dinner'];
const BITE_SLOTS = ['warmWater', 'dryfruits', 'fruit', 'snack'];
let openSlot = null;
function cmInfo(date, slot) {
  const rec = data[date] || { meals: {} };
  if (slot === 'warmWater') return { icon: iconHTML(':glass:'), name: 'Warm water', plan: (rec.warmWaterAdded || '').trim(), state: rec.warmWater || '', ph: 'Add what you add' };
  if (slot === 'night') return { icon: iconHTML(':glass:'), name: 'Warm water', plan: (rec.warmWaterNightAdded || '').trim(), state: rec.warmWaterNight || '', ph: 'Add what you add' };
  if (slot === 'prep') {
    const soak = (rec.soak || []).map(k => (k.name || '').trim()).filter(Boolean);
    return { icon: iconHTML(':toque:'), name: 'Prep', plan: rec.soakAny === 'no' ? 'Nothing to prep' : soak.join(', '), state: rec.soakAny || '', ph: 'Prep for tomorrow?' };
  }
  const m = MEALS.find(x => x.key === slot), it = rec.meals[slot] || blank();
  const planned = hasPlan(it);
  return { icon: iconHTML(m.label.split(' ')[0]), name: plainLabel(m), plan: (it.plan || '').trim(), state: planned ? (it.done || '') : '', ph: 'Tap to plan', min: m.noDur ? 0 : mins(it), reason: planned && it.done === 'no' ? (it.instead || '') : '' };
}
const tickHTML = (slot, st) => `<button type="button" class="cm-tick st-${st || 'p'}" data-action="cm-tick" data-slot="${slot}" aria-label="Mark done">${st === 'y' ? '✓' : st === 'no' || st === 'n' ? '✗' : ''}</button>`;
function cmSum(date, slot, kind) {
  const i = cmInfo(date, slot);
  const st = i.state === 'yes' ? 'y' : i.state === 'no' ? 'n' : '';
  const open = openSlot === slot ? ' open' : '';
  const sub = i.plan ? `${esc(i.plan)}${i.reason ? ` · <em>${esc(i.reason)}</em>` : ''}` : `<span class="ph">${i.ph}</span>`;
  const t = `<div class="cm-t"><b>${i.icon} ${i.name}</b><small>${sub}</small></div>`;
  if (kind === 'tile') return `<div class="cm-sum cm-tile st-${st || 'p'}${open}" data-sum="${slot}" data-action="cm-open" data-slot="${slot}" role="button" tabindex="0">${t}${tickHTML(slot, st)}</div>`;
  return `<div class="cm-sum cm-row st-${st || 'p'}${open}" data-sum="${slot}" data-action="cm-open" data-slot="${slot}" role="button" tabindex="0">${tickHTML(slot, st)}${t}${i.min ? `<span class="cm-min">${i.min} min</span>` : ''}<span class="cm-arr">▾</span></div>`;
}
function refreshSums() {
  const date = view.day;
  document.querySelectorAll('.day [data-sum]').forEach(el => {
    const slot = el.dataset.sum;
    el.outerHTML = cmSum(date, slot, el.classList.contains('cm-tile') ? 'tile' : 'row');
  });
}
function eatOutHTML(date) {
  const o = outsideSpend([new Date(date + 'T00:00')]);
  const names = MEALS.filter(m => o.byMeal[m.key] !== undefined).map(plainLabel);
  const who = names.length > 3 ? `${names.length} meals` : names.join(', ');
  const amt = o.total ? `: ${money(o.total).replace(/\.00$/, '')}` : '';
  return `<div class="eatcap" data-eatout ${o.count ? '' : 'hidden'}>🍽️ Ate out today${amt}${who ? ' · ' + who : ''}</div>`;
}

const DEL_SVG = `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 6.2l13.5-2.6"/><path d="M10.3 5.2l-.2-1.1a1 1 0 0 1 .8-1.2l2-.4a1 1 0 0 1 1.2.8l.2 1.1"/><path d="M6.5 9h11"/><path d="M6.5 9l.9 10a2 2 0 0 0 2 1.8h5.2a2 2 0 0 0 2-1.8l.9-10"/><path d="M10 12.5v4.5M14 12.5v4.5"/></svg>`;
function dayHTML(d) {
  const date = key(d);
  const rec = data[date] || { meals: {} };
  const isToday = date === todayKey();
  const body = (slot, html, wide) => `<div class="cm-body${wide ? ' cm-wide' : ''}${slot === 'prep' ? '' : ' cm-nohead'}" data-body="${slot}">${html}<button type="button" class="cm-done" data-action="cm-open" data-slot="${slot}">✓ Done</button></div>`;
  const itemBody = slot => { const m = MEALS.find(x => x.key === slot); return itemHTML(date, slot, rec.meals[slot] || blank(), m.label, m.ph); };
  const biteBody = slot => slot === 'warmWater' ? wwHTML(date, rec, 'warmWater', ':glass: Warm water') : itemBody(slot);
  return `<article class="day ${isToday ? 'today' : ''}" data-date="${date}" data-open="${openSlot || ''}">
    ${progressHTML(date)}
    ${eatOutHTML(date)}
    <div class="cgrp">MEALS</div>
    <div class="clist">${MAIN_SLOTS.map(sl => `<div class="cm">${cmSum(date, sl, 'row')}${body(sl, itemBody(sl))}</div>`).join('')}</div>
    <div class="cgrp">BITES &amp; DRINKS</div>
    <div class="cgrid">${[...BITE_SLOTS.slice(0, 1), ...MEALS.map(m => m.key).filter(k => !MAIN_SLOTS.includes(k))].map(sl => cmSum(date, sl, 'tile') + body(sl, biteBody(sl), true)).join('')}</div>
    <div class="cgrp">AFTER DINNER</div>
    <div class="cgrid">${cmSum(date, 'night', 'tile')}${body('night', wwHTML(date, rec, 'warmWaterNight', ':glass: Warm water'), true)}${cmSum(date, 'prep', 'tile')}${body('prep', `
    ${yesNo(date, 'soakAny', rec.soakAny, ':toque: Prep for tomorrow?')}
    <div class="item meal m-soak" ${rec.soakAny === 'yes' ? '' : 'hidden'}>
      ${mhead(':toqueq: What to prep')}
      ${(rec.soak || []).map(k => `<div class="soakrow" data-date="${date}" data-id="${k.id}">
        <div class="row">
          <input class="txt" data-sfield="name" placeholder="e.g. Soak chana, chop onions" value="${esc(k.name)}" aria-label="Item to prep">
          ${pills(`sk-${date}-${k.id}`, k.done, 'data-soakdone')}
          <button class="del" data-action="del-soak" aria-label="Remove this item" title="Remove">${DEL_SVG}</button>
        </div></div>`).join('')}
      <button class="btn small soak-add" data-action="add-soak" data-date="${date}">+ Add item to prep</button>
    </div>`, true)}</div>
    <div class="copy-row"><button class="btn pill" data-action="copy-next">📋 Copy to next day</button></div>
  </article>`;
}

function yesNo(date, field, val, label) {
  return `<div class="item meal m-soak" data-date="${date}">
    ${mhead(label, pills(`${field}-${date}`, val, `data-rec="${field}"`))}
  </div>`;
}
function wwHTML(date, rec, field, label) {
  return `<div class="item meal m-water" data-date="${date}">
    ${mhead(label)}
    <div class="row prow">
      <textarea class="txt grow" rows="1" id="${field}Added-${date}" data-rfield="${field}Added" placeholder="e.g. lemon, honey, jeera">${esc(rec[field + 'Added'])}</textarea>
      ${pills(`${field}-${date}`, rec[field], `data-rec="${field}"`)}
    </div>
  </div>`;
}
function itemHTML(date, slot, it, label, ph) {
  const planned = hasPlan(it);
  const cfg = insteadCfg(slot);
  const isOther = !!it.instead && !cfg.options.includes(it.instead);
  const askQ = cfg.ask[it.instead];
  const dur = slot === 'dryfruits' ? '' : `<label class="dur ${mins(it) > 60 ? 'long' : ''}"><input class="num" data-field="dur" type="text" inputmode="numeric" pattern="[0-9]*" autocomplete="off" placeholder="0" data-raw="${esc(it.dur)}" value="${esc(fmtDur(it.dur))}" aria-label="Duration in minutes"><span>min</span></label>`;
  return `<div class="item meal m-${slot}" data-date="${date}" data-slot="${slot}">
    <div class="row prow">
      <textarea class="txt grow" rows="1" ${slot === 'dryfruits' ? `id="plan-${date}-dryfruits"` : ''} data-field="plan" autocomplete="off" placeholder="${esc(ph)}" aria-label="Plan">${esc(it.plan)}</textarea>
      ${dur}
      ${pills(`r-${date}-${slot}`, it.done, '', planned ? '' : 'disabled')}
    </div>
    ${`<div class="instead" ${it.done === 'no' && planned ? '' : 'hidden'}>
      <label>What was done instead?</label>
      <select class="inst inst-sel" aria-label="What was done instead">
        <option value="">Select…</option>
        ${[...cfg.options].sort((a, b) => a.localeCompare(b)).map(o => `<option ${it.instead === o ? 'selected' : ''}>${esc(o)}</option>`).join('')}
        <option value="__other" ${isOther ? 'selected' : ''}>Other…</option>
      </select>
      <div class="inst-line" ${askQ ? '' : 'hidden'}>
        <input class="inst inst-dish" data-field="detail" placeholder="${esc(askQ || 'What did you have?')}" value="${esc(it.detail)}">
        <label class="g-edit rs spent" ${isOutside(it.instead) ? '' : 'hidden'}><i>₹</i><input data-field="spent" type="number" min="0" step="any" inputmode="decimal" value="${esc(it.spent || '')}" placeholder="Amount" aria-label="Amount spent"></label>
      </div>
      <input class="inst inst-other" data-field="instead" placeholder="Describe what happened instead" value="${isOther ? esc(it.instead) : ''}" ${isOther ? '' : 'hidden'} style="margin-top:6px">
    </div>`}
  </div>`;
}

function progressHTML(date) {
  const its = MEALS.map(m => data[date]?.meals?.[m.key]).filter(it => it && hasPlan(it));
  const n = its.length, done = its.filter(it => it.done === 'yes').length, dev = its.filter(it => it.done === 'no').length;
  const mins_ = its.reduce((t, it) => t + mins(it), 0);
  if (!n) return '<div class="progress" data-progress><span>No meals planned yet</span></div>';
  const bits = [`${done} of ${n} meals done as planned`];
  return `<div class="progress" data-progress><span>${bits.join(' · ')}</span><i><b style="width:${done / n * 100}%"></b><em style="width:${dev / n * 100}%"></em></i></div>`;
}

// money spent on meals eaten outside, over a list of Dates
function outsideSpend(days) {
  const byMeal = {}; let total = 0, count = 0;
  for (const d of days) {
    const rec = data[key(d)];
    if (!rec) continue;
    for (const m of MEALS) {
      const it = rec.meals[m.key];
      if (!hasPlan(it) || it.done !== 'no' || !isOutside(it.instead)) continue;
      const amt = parseFloat(it.spent) || 0;
      count++; total += amt;
      byMeal[m.key] = (byMeal[m.key] || 0) + amt;
    }
  }
  return { total, count, byMeal };
}
function refreshDay() {
  const eo = document.querySelector(`.day[data-date="${view.day}"] [data-eatout]`);
  if (eo) eo.outerHTML = eatOutHTML(view.day);
  const total = itemsOf(view.day).reduce((t, it) => t + mins(it), 0);
  const el = document.querySelector('[data-progress]');
  if (el) el.outerHTML = progressHTML(view.day);
  refreshSums();
  renderChips();
  renderStats();
}

/* ---------- deviation statistics ---------- */
let sScope = 'day';
let selMeal = null;
let selTab = 'plan';   // which summary tile is showing in Plan Stats
const openMeals = new Set();   // meals whose reasons are expanded in Plan Stats
const plainLabel = m => m.label.replace(/^\S+\s/, '');
// minutes spent cooking: every meal with a duration, except ones skipped (not hungry / ate outside)
function cookTime(days) {
  const byMeal = {}; let total = 0;
  for (const d of days) {
    const rec = data[key(d)]; if (!rec) continue;
    for (const m of MEALS) {
      const it = rec.meals[m.key]; if (!it || !hasPlan(it)) continue;
      const n = mins(it); if (!n) continue;
      if (it.done === 'no' && (it.instead === 'Not hungry' || isOutside(it.instead))) continue;
      byMeal[m.key] = (byMeal[m.key] || 0) + n; total += n;
    }
  }
  return { total, byMeal };
}
const fmtMinShort = m => m >= 60 ? Math.floor(m / 60) + 'h' + (m % 60 ? String(m % 60).padStart(2, '0') : '') : m + 'm';
// lollipop chart: one dot on a stick per item
const lollipopHTML = items => {
  const mx = Math.max(...items.map(i => i.m), 1);
  return `<div class="lolli">${items.map(i => `<div class="lo"><span class="lo-v">${i.m ? fmtMinShort(i.m) : ''}</span><i class="lo-dot ${i.m ? '' : 'z'}"></i><i class="lo-stick" style="height:${i.m ? Math.max(6, Math.round(i.m / mx * 44)) : 0}px"></i><span class="lo-l">${esc(i.l)}</span></div>`).join('')}</div>`;
};
function renderStats() {
  const weeks = weeksOf(view.year, view.month);
  let days, label;
  if (sScope === 'day') {
    const d = new Date(view.day + 'T00:00');
    days = [d]; label = `${DAY_NAMES[d.getDay()]}, ${d.getDate()} ${MONTH_NAMES[d.getMonth()].slice(0, 3)}`;
  } else if (sScope === 'week') {
    days = weeks[view.week];
    label = `Week ${view.week + 1} (${days[0].getDate()}–${days[days.length - 1].getDate()} ${MONTH_NAMES[view.month].slice(0, 3)})`;
  } else {
    days = weeks.flat(); label = `${MONTH_NAMES[view.month]} ${view.year}`;
  }
  let planned = 0, done = 0, no = 0, minPlanned = 0, minDone = 0;
  const meals = Object.fromEntries(MEALS.map(m => [m.key, { planned: 0, dev: 0, reasons: {} }]));
  for (const d of days) {
    const rec = data[key(d)];
    if (!rec) continue;
    for (const m of MEALS) {
      const it = rec.meals[m.key];
      if (!hasPlan(it)) continue;
      planned++; meals[m.key].planned++; minPlanned += mins(it);
      if (it.done === 'yes') { done++; minDone += mins(it); }
      if (it.done !== 'no') continue;
      no++; meals[m.key].dev++;
      const r = !it.instead ? 'No reason selected' : insteadCfg(m.key).options.includes(it.instead) ? it.instead : 'Other';
      meals[m.key].reasons[r] = (meals[m.key].reasons[r] || 0) + 1;
    }
  }
  const pending = planned - done - no;
  const pct = planned - pending ? Math.round(done / (planned - pending) * 100) : null;
  const devMeals = MEALS.filter(m => meals[m.key].dev > 0);
  if (sScope !== 'day') devMeals.sort((a, b) => meals[b.key].dev - meals[a.key].dev);   // biggest first
  const topReasons = (() => { const t = {}; devMeals.forEach(m => Object.entries(meals[m.key].reasons).forEach(([k, n]) => { t[k] = (t[k] || 0) + n; }));
    return Object.entries(t).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 5); })();
  const reasonKinds = (() => { const t = new Set(); devMeals.forEach(m => Object.keys(meals[m.key].reasons).forEach(k => t.add(k))); return t.size; })();
  const cleanMeals = MEALS.filter(m => meals[m.key].planned > 0 && meals[m.key].dev === 0);
  const mealBlock = m => {
    const st = meals[m.key];
    const sorted = Object.entries(st.reasons).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
    const rows = sorted.map(([k, n]) =>
      `<div class="bar"><i style="width:${Math.round(n / st.dev * 100)}%"></i><span>${esc(k)}</span><b>${n}</b></div>`).join('');
    const title = `<span>${iconHTML(m.label.split(" ")[0])} ${plainLabel(m)}</span>`;
    if (sScope === 'day') return `<div class="meal-stat"><div class="meal-head">${title}<small class="dev">${st.dev} of ${st.planned} deviated</small></div>${rows}</div>`;
    const open = openMeals.has(m.key);
    return `<div class="meal-stat collapsible">
      <button class="meal-head" data-action="toggle-meal" data-meal="${m.key}" aria-expanded="${open}">${title}<small class="dev">${st.dev} of ${st.planned} deviated</small><em class="chev">${open ? '\u25BE' : '\u25B8'}</em></button>
      ${open ? rows : `<div class="meal-top">${esc(sorted[0][0])}${sorted.length > 1 ? ` <i>+${sorted.length - 1} more</i>` : ''}</div>`}
    </div>`;
  };
  const cT = cookTime(days), oT = outsideSpend(days);
  const tabs = ['plan'].concat(oT.count ? ['eat'] : [], cT.total ? ['cook'] : []);
  const tab = tabs.includes(selTab) ? selTab : 'plan';
  const hid = k => k === tab ? '' : ' tab-hide';
  const glance = (() => { const bits = [];
    const box = (k, cls, label, val) => `<button class="gbox ${cls} ${tab === k ? 'on' : ''}" data-action="s-tab" data-tab="${k}" role="tab" aria-selected="${tab === k}"><span>${label}</span><b>${val}</b></button>`;
    bits.push(box('plan', 'plan', 'On plan', pct === null ? '\u2013' : pct + '%'));
    if (oT.count) bits.push(box('eat', 'eat', '\uD83C\uDF7D\uFE0F Eating out', money(oT.total).replace(/\.00$/, '')));
    if (cT.total) bits.push(box('cook', 'cook', '\u23F1\uFE0F Cooking', fmtMin(cT.total)));
    return `<div class="gboxes n${bits.length}" role="tablist">${bits.join('')}</div>`; })();
  const cur = devMeals.find(m => m.key === selMeal) || devMeals[0];
  const curRows = cur ? Object.entries(meals[cur.key].reasons).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([k, n]) =>
    `<div class="bar"><i style="width:${Math.round(n / meals[cur.key].dev * 100)}%"></i><span>${esc(k)}</span><b>${n}</b></div>`).join('') : '';
  const scopeBtn = (k, t) => `<button data-action="s-scope" data-scope="${k}" class="${sScope === k ? 'active' : ''}">${t}</button>`;
  document.getElementById('stats').innerHTML = `
    <div class="g-head"><div class="g-sub stat-label">${label}</div>
      <div class="seg">${scopeBtn('day', 'Day')}${scopeBtn('week', 'Week')}${scopeBtn('month', 'Month')}</div></div>
    ${glance}
    <div class="stat-tile${hid('plan')}">
    <h3 class="tile-title">Plan vs reality</h3>
    <div class="rv donut-card">
      ${(() => { const C = 2 * Math.PI * 42, f = planned ? done / planned * C : 0, d = planned ? no / planned * C : 0;
        return `<svg class="donut" viewBox="0 0 100 100" role="img" aria-label="${pct === null ? 'No data' : pct + '% on plan'}">
          <circle cx="50" cy="50" r="42" class="d-bg"/>
          <circle cx="50" cy="50" r="42" class="d-ok" stroke-dasharray="${f} ${C}" transform="rotate(-90 50 50)"/>
          <circle cx="50" cy="50" r="42" class="d-bad" stroke-dasharray="${d} ${C}" stroke-dashoffset="${-f}" transform="rotate(-90 50 50)"/>
          <text x="50" y="52" class="d-num">${pct === null ? '–' : pct + '%'}</text>
          <text x="50" y="66" class="d-lbl">on plan</text></svg>`; })()}
      <div class="d-side">
        <div class="d-row"><em class="dot"></em><span>Planned</span><b>${planned}</b></div>
        <div class="d-row"><em class="dot ok"></em><span>Followed</span><b>${done}</b></div>
        <div class="d-row"><em class="dot bad"></em><span>Deviated</span><b>${no}</b></div>
      </div>
    </div>
    ${planned === 0 ? '<p class="g-sub">No meals planned in this period.</p>' : `
      ${devMeals.length ? (sScope === 'day' ? `<h3>Deviations by meal</h3>${devMeals.map(mealBlock).join('')}` : `<h3>Why plans changed</h3>
        <div class="why">${topReasons.map(([k, n], idx) => `<div class="why-row"><em class="rank ${idx < 3 ? 'hi' : ''}">${idx + 1}</em><span>${esc(k.replace('Ate outside \u2013 ', 'Ate out: '))}</span><i class="why-bar"><u style="width:${Math.round(n / topReasons[0][1] * 100)}%"></u></i><b>${n}</b></div>`).join('')}</div>
        ${reasonKinds > topReasons.length ? `<p class="why-more">+${reasonKinds - topReasons.length} more reason${reasonKinds - topReasons.length === 1 ? '' : 's'} \u2013 tap a meal below</p>` : ''}
        <div class="meal-chips" role="tablist">${devMeals.map(m => `<button class="mchip ${m.key === cur.key ? 'on' : ''}" data-action="pick-meal" data-meal="${m.key}" role="tab" aria-selected="${m.key === cur.key}">${iconHTML(m.label.split(" ")[0])} ${meals[m.key].dev}</button>`).join('')}</div>
        <div class="meal-pane"><div class="meal-head"><span>${iconHTML(cur.label.split(" ")[0])} ${plainLabel(cur)}</span><small class="dev">${meals[cur.key].dev} of ${meals[cur.key].planned} deviated</small></div>${curRows}</div>`) : (pending === 0 ? '<p class="g-sub">No deviations 🎉</p>' : '')}
      ${cleanMeals.length && devMeals.length ? `<p class="g-sub">No deviations: ${cleanMeals.map(m => plainLabel(m).replace(/ /g, '\u00a0')).join(', ')}</p>` : ''}
      ${pending > 0 ? `<p class="g-sub">${pending} planned item${pending === 1 ? '' : 's'} not marked Yes/No yet.</p>` : ''}`}
    </div>
    ${(() => { const c = cookTime(days); if (!c.total) return '';
      let items;
      if (sScope === 'day') items = MEALS.filter(m => c.byMeal[m.key]).map(m => ({ l: plainLabel(m).split(' ')[0], m: c.byMeal[m.key] }));
      else if (sScope === 'week') items = days.map(d => ({ l: DAY_NAMES[d.getDay()][0], m: cookTime([d]).total }));
      else items = weeks.map((w, n) => ({ l: 'W' + (n + 1), m: cookTime(w).total }));
      return `<div class="cook-card${hid('cook')}"><div class="eo-top"><span>\u23F1\uFE0F Time spent cooking</span><b>${fmtMin(c.total)}</b></div>${lollipopHTML(items)}</div>`; })()}
    ${(() => { const o = outsideSpend(days); if (!o.count) return '';
      let items;
      if (sScope === 'day') items = MEALS.filter(m => o.byMeal[m.key] !== undefined).map(m => ({ l: plainLabel(m).split(' ')[0], m: o.byMeal[m.key] }));
      else if (sScope === 'week') items = days.map(d => ({ l: DAY_NAMES[d.getDay()][0], m: outsideSpend([d]).total }));
      else items = weeks.map((w, n) => ({ l: 'W' + (n + 1), m: outsideSpend(w).total }));
      const mx = Math.max(...items.map(i => i.m), 1);
      const cols = items.map(i => `<div class="ec"><span class="ec-v">${i.m ? '\u20B9' + Math.round(i.m).toLocaleString('en-IN') : ''}</span><i class="ec-bar ${i.m ? '' : 'z'}" style="height:${i.m ? Math.max(8, Math.round(i.m / mx * 70)) : 4}px"></i><span class="ec-l">${i.l}</span></div>`).join('');
      return `<div class="eatout-card${hid('eat')}"><div class="eo-top"><span>\uD83C\uDF7D\uFE0F Spent eating out</span><b>${money(o.total)}</b></div><div class="g-sub">${o.count} meal${o.count === 1 ? '' : 's'} eaten outside</div><div class="ecols">${cols}</div></div>`; })()}`;
}

/* ---------- shared money helpers ---------- */
const priceOf = g => parseFloat(g.price) || 0;
const money = n => '₹' + n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const sumPrice = list => list.reduce((t, g) => t + priceOf(g), 0);
const addFields = (p, namePh) => `
      <input class="txt g-name-in" id="${p}Name" list="sug-items" autocomplete="off" placeholder="${namePh}" aria-label="Item name">
      <input class="txt g-qty" id="${p}Qty" placeholder="Qty (e.g. 2 kg)" aria-label="Quantity">
      <input class="txt g-price" id="${p}Price" type="number" min="0" step="any" inputmode="decimal" placeholder="Price (₹)" aria-label="Price in rupees">`;
const rowHTML = g => `<input class="g-edit g-q" data-edit="qty" value="${esc(g.qty)}" placeholder="Qty" aria-label="Quantity">
        <label class="g-edit rs"><i>₹</i><input data-edit="price" type="number" min="0" step="any" inputmode="decimal" value="${esc(g.price)}" placeholder="–" aria-label="Price in rupees"></label>`;

/* ---------- bought today (daily purchases) ---------- */
function boughtList(create) {
  const rec = create ? dayRec(view.day) : data[view.day];
  if (!rec) return [];
  return rec.bought || (create ? (rec.bought = []) : []);
}
function spendBetween(start, days) {   // total of daily purchases over `days` days from start (a Date)
  const d = new Date(start); let t = 0;
  for (let i = 0; i < days; i++, d.setDate(d.getDate() + 1)) t += sumPrice(data[key(d)]?.bought || []);
  return t;
}
function weekSpendTotal() { return spendBetween(new Date(mondayKey(weeksOf(view.year, view.month)[view.week]) + 'T00:00'), 7); }
function monthSpendTotal() { return spendBetween(new Date(view.year, view.month, 1), new Date(view.year, view.month + 1, 0).getDate()); }
function renderBought() {
  const list = boughtList(false);
  const d = new Date(view.day + 'T00:00');
  document.getElementById('bought').innerHTML = `
    <div class="g-top">
    <div class="g-head"><h2><span class="ico">💰</span>Bought on ${DAY_NAMES[d.getDay()]}, ${d.getDate()} ${MONTH_NAMES[d.getMonth()].slice(0, 3)}</h2></div>
    <div class="g-sub">${list.length} item${list.length === 1 ? '' : 's'} today${list.length ? ' · tap a quantity or price to edit' : ''}</div>
    <div class="g-add">${addFields('b', 'What did you buy?')}
      <button class="btn" data-action="b-add">Add</button>
    </div>
    </div>
    <ul class="g-list">
      ${list.map((g, i) => `<li data-i="${i}">
        <span class="g-name" style="flex:1">${esc(g.name)}</span>
        ${rowHTML(g)}
        <button class="del" data-action="b-del" data-i="${i}" aria-label="Remove ${esc(g.name)}"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="8.5"/><path d="M8.5 12h7"/></svg></button>
      </li>`).join('') || '<li class="empty">Nothing recorded for this day.</li>'}
    </ul>`;
  document.getElementById('boughtTotal').innerHTML = `
    <div class="summary spend one out-total">
      <div class="stat"><b>${money(sumPrice(list))}</b><span>Total spent on this day</span></div>
    </div>`;
}
function addBought() {
  const name = document.getElementById('bName');
  if (!name.value.trim()) { name.focus(); return; }
  boughtList(true).push({ name: name.value.trim(), qty: bQty.value.trim(), price: bPrice.value });
  save(); renderBought();
  document.getElementById('bName').focus();
}

/* ---------- groceries ---------- */
let gScope = 'week';
function mondayKey(days) {
  const d = new Date(days[0]);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return key(d);
}
function groceryKey() {
  return gScope === 'week'
    ? mondayKey(weeksOf(view.year, view.month)[view.week])
    : `${view.year}-${pad(view.month + 1)}`;
}
// vegetables, then leaves, then fruits, then dairy & eggs
const DEFAULT_GROCERIES = ['Onion', 'Tomato', 'Carrot', 'Beans', 'Curry leaves', 'Coriander leaves', 'Mint leaves', 'Apple', 'Pomegranate', 'Curd', 'Eggs'];
// one-time: lists that were created before the defaults existed get the usual items added (deletable)
if (!localStorage.getItem('menuManager.groceryDefaults.v1')) {
  Object.keys(groceries.week).forEach(k => {
    const list = groceries.week[k], have = new Set(list.map(g => (g.name || '').trim().toLowerCase()));
    DEFAULT_GROCERIES.forEach(name => { if (!have.has(name.toLowerCase())) list.push({ name, qty: '', price: '', bought: false }); });
  });
  saveGroceries();
  localStorage.setItem('menuManager.groceryDefaults.v1', '1');
}
function groceryList() {
  const bucket = groceries[gScope], k = groceryKey();
  if (!bucket[k]) {
    // a brand-new weekly list starts with the usual items (all deletable); monthly starts empty
    bucket[k] = gScope === 'week' ? DEFAULT_GROCERIES.map(name => ({ name, qty: '', price: '', bought: false })) : [];
    saveGroceries();
  }
  return bucket[k];
}
function renderGroceries() {
  const list = groceryList();
  const bought = list.filter(g => g.bought).length;
  const wkDays = weeksOf(view.year, view.month)[view.week] || [];
  const label = gScope === 'week' && wkDays.length
    ? `Week ${view.week + 1} (${wkDays[0].getDate()}\u2013${wkDays[wkDays.length - 1].getDate()} ${MONTH_NAMES[view.month].slice(0, 3)})`
    : `${MONTH_NAMES[view.month]} ${view.year}`;
  // week = this week's list + this week's daily buys
  // month = month list + every week's list in the month + all daily buys of the month
  const weekListsTotal = weeksOf(view.year, view.month).reduce((t, days) => t + sumPrice(groceries.week[mondayKey(days)] || []), 0);
  const total = gScope === 'week'
    ? sumPrice(list) + weekSpendTotal()
    : sumPrice(groceries.month[`${view.year}-${pad(view.month + 1)}`] || []) + weekListsTotal + monthSpendTotal();
  document.getElementById('groceries').innerHTML = `
    <div class="g-top">
    <div class="g-head">
      <div class="g-title"><b>${label}</b><span>${bought} of ${list.length} bought</span></div>
      <div class="seg">
        <button data-action="g-scope" data-scope="week" class="${gScope === 'week' ? 'active' : ''}">Week</button>
        <button data-action="g-scope" data-scope="month" class="${gScope === 'month' ? 'active' : ''}">Month</button>
      </div>
    </div>
    <div class="spend-tile one in-top">
      <div><span>Spent this ${gScope}</span><b>${money(total)}</b></div>
    </div>

    <div class="g-add">${addFields('g', 'Item, e.g. Tomatoes')}
      <button class="btn" data-action="g-add">Add</button>
    </div>
    </div>
    <ul class="g-list">
      ${list.map((g, i) => [g, i]).sort((a, b) => !!a[0].bought - !!b[0].bought).map(([g, i]) => `<li data-i="${i}" class="${g.bought ? 'bought' : ''}">
        <label><input type="checkbox" data-gi="${i}" ${g.bought ? 'checked' : ''}><span class="g-name">${esc(g.name)}</span></label>
        ${rowHTML(g)}
        <button class="del" data-action="g-del" data-i="${i}" aria-label="Remove ${esc(g.name)}"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="8.5"/><path d="M8.5 12h7"/></svg></button>
      </li>`).join('') || '<li class="empty">Nothing on the list yet.</li>'}
    </ul>`;
}
function addGrocery() {
  const name = document.getElementById('gName');
  if (!name.value.trim()) { name.focus(); return; }
  groceryList().push({ name: name.value.trim(), qty: gQty.value.trim(), price: gPrice.value, bought: false });
  saveGroceries(); renderGroceries();
  document.getElementById('gName').focus();
}

document.addEventListener('keydown', e => {
  if (e.key === 'Enter' && e.target.matches?.('textarea.grow')) { e.preventDefault(); e.target.blur(); }
  if (e.key === 'Enter' && /^g(Name|Qty|Price)$/.test(e.target.id)) { e.preventDefault(); addGrocery(); }
  if (e.key === 'Enter' && /^b(Name|Qty|Price)$/.test(e.target.id)) { e.preventDefault(); addBought(); }
});

/* ---------- undo toast ---------- */
let toastTimer, undoFn = null;
function toast(msg, undo) {
  const t = document.getElementById('toast');
  undoFn = undo;
  t.innerHTML = `<span>${esc(msg)}</span><button data-action="undo">Undo</button>`;
  t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.hidden = true; undoFn = null; }, 6000);
}

/* ---------- events ---------- */
const root = document;
// duration box: edit as plain minutes, show as hours when longer than 60
root.addEventListener('focusin', e => {
  if (!e.target.matches?.('.dur input')) return;
  e.target.value = e.target.dataset.raw || '';
  e.target.closest('.dur').classList.remove('long');
});
root.addEventListener('focusout', e => {
  if (!e.target.matches?.('.dur input')) return;
  const raw = e.target.dataset.raw || '';
  e.target.value = fmtDur(raw);
  e.target.closest('.dur').classList.toggle('long', (parseInt(raw, 10) || 0) > 60);
});

root.addEventListener('input', e => {
  if (e.target.matches?.('textarea.grow')) autosize(e.target);
  if (e.target.matches?.('.dur input')) {
    const v = e.target.value.replace(/\D/g, '').slice(0, 4);
    e.target.value = v; e.target.dataset.raw = v;
  }
  if (e.target.dataset?.rfield) {
    dayRec(e.target.closest('[data-date]').dataset.date)[e.target.dataset.rfield] = e.target.value;
    save(); refreshSums(); return;
  }
  if (e.target.dataset?.sfield) {
    const row = e.target.closest('.soakrow');
    dayRec(row.dataset.date).soak.find(k => k.id === row.dataset.id).name = e.target.value;
    save(); renderStats(); refreshSums(); return;
  }
  const f = e.target.dataset?.field;
  if (!f) return;
  const itemEl = e.target.closest('.item');
  const { date, slot } = itemEl.dataset;
  const it = getItem(date, slot, true);
  it[f] = e.target.value;
  if (f === 'plan') {
    const planned = hasPlan(it);
    itemEl.querySelectorAll('.yn input').forEach(r => { r.disabled = !planned; });
    const ins = itemEl.querySelector('.instead'); if (ins) ins.hidden = !(planned && it.done === 'no');
  }
  save();
  refreshDay();
});

root.addEventListener('change', e => {
  if (e.target.dataset?.edit) {
    const i = +e.target.closest('li').dataset.i;
    const inBought = !!e.target.closest('#bought');
    const list = inBought ? boughtList(true) : groceryList();
    list[i][e.target.dataset.edit] = e.target.dataset.edit === 'qty' ? e.target.value.trim() : e.target.value;
    if (inBought) { save(); renderBought(); } else { saveGroceries(); renderGroceries(); }
    return;
  }
  if (e.target.dataset?.gi !== undefined) {
    groceryList()[+e.target.dataset.gi].bought = e.target.checked;
    saveGroceries(); renderGroceries();
  } else if (e.target.dataset?.rec) {
    dayRec(e.target.closest('[data-date]').dataset.date)[e.target.dataset.rec] = e.target.value;
    if (e.target.dataset.rec === 'soakAny' && e.target.value === 'yes') {
      const rec = dayRec(e.target.closest('[data-date]').dataset.date);
      if (!rec.soak || !rec.soak.length) rec.soak = [{ id: Math.random().toString(36).slice(2, 9), name: '', done: null }];
    }
    save(); renderStats(); refreshSums();
    if (e.target.dataset.rec === 'soakAny') {
      render();
      if (e.target.value === 'yes') document.querySelector('.soakrow .txt')?.focus();
    }
  } else if (e.target.dataset?.soakdone !== undefined) {
    const row = e.target.closest('.soakrow');
    dayRec(row.dataset.date).soak.find(k => k.id === row.dataset.id).done = e.target.value;
    save(); renderStats();
  } else if (e.target.classList.contains('inst-sel')) {
    const itemEl = e.target.closest('.item');
    const it = getItem(itemEl.dataset.date, itemEl.dataset.slot, true);
    const other = itemEl.querySelector('.inst-other'), dish = itemEl.querySelector('.inst-dish');
    const line = itemEl.querySelector('.inst-line'), spentBox = itemEl.querySelector('.spent');
    const v = e.target.value;
    other.hidden = v !== '__other';
    const q = insteadCfg(itemEl.dataset.slot).ask[v];
    line.hidden = !q;
    if (q) dish.placeholder = q;
    spentBox.hidden = !isOutside(v);
    if (!isOutside(v)) { it.spent = ''; spentBox.querySelector('input').value = ''; }
    it.instead = v === '__other' ? other.value : v;
    if (v === '__other') other.focus();
    if (q) dish.focus();
    save(); renderStats(); refreshSums();
  } else if (e.target.type === 'radio') {
    const itemEl = e.target.closest('.item');
    const { date, slot } = itemEl.dataset;
    const it = getItem(date, slot, true);
    it.done = e.target.value;
    const ins2 = itemEl.querySelector('.instead'); if (ins2) ins2.hidden = it.done !== 'no';
    save();
    refreshDay();
  } else if (e.target.id === 'monthSel') {
    const [y, m] = e.target.value.split('-').map(Number);
    view.year = y; view.month = m;
    if (y === now.getFullYear() && m === now.getMonth()) pickCurrentWeek();
    else { view.week = 0; view.day = key(weeksOf(y, m)[0][0]); }
    render();
  } else if (e.target.id === 'weekSel') {
    if (e.target.value === 'today') { view.year = now.getFullYear(); view.month = now.getMonth(); pickCurrentWeek(); render(); return; }
    view.week = +e.target.value;
    const wk = weeksOf(view.year, view.month)[view.week];
    // keep the same weekday if the new week has it, otherwise first day
    const same = wk.find(d => d.getDay() === new Date(view.day + 'T00:00').getDay());
    view.day = key(same || wk[0]);
    render();
  } else if (e.target.id === 'importFile') {
    importBackup(e.target.files[0]);
    e.target.value = '';
  }
});

let deferredPrompt = null;
root.addEventListener('click', e => {
  const menu = document.getElementById('menu');
  if (!e.target.closest('#menu') && e.target.closest('[data-action]')?.dataset.action !== 'menu') menu.hidden = true;
  if (!e.target.closest('.tickpop') && !e.target.closest('[data-action="cm-tick"]')) document.querySelector('.tickpop')?.remove();
  const btn = e.target.closest('[data-action]');
  if (!btn) return;
  const a = btn.dataset.action;
  if (a === 'undo') {
    if (undoFn) undoFn();
    undoFn = null; document.getElementById('toast').hidden = true;
  } else if (a === 'cm-open') {
    const slot = btn.dataset.slot;
    openSlot = openSlot === slot ? null : slot;
    const art = document.querySelector('.day'); if (art) art.dataset.open = openSlot || '';
    document.querySelectorAll('.day [data-sum]').forEach(el => el.classList.toggle('open', el.dataset.sum === openSlot));
    autosizeAll();
  } else if (a === 'cm-tick') {
    const slot = btn.dataset.slot, date = view.day, rec = dayRec(date);
    const had = document.querySelector('.tickpop');
    const same = had && had.dataset.slot === slot;
    if (had) had.remove();
    if (same) return;
    // an item with no plan yet: open its editor first
    if (!['warmWater', 'night', 'prep'].includes(slot) && !hasPlan(getItem(date, slot, true))) {
      openSlot = slot; render(); const ta = document.querySelector(`[data-body="${slot}"] textarea`); if (ta) ta.focus(); return;
    }
    const cur = slot === 'prep' ? rec.soakAny : slot === 'warmWater' ? rec.warmWater : slot === 'night' ? rec.warmWaterNight : getItem(date, slot, true).done;
    const art = document.querySelector('.day'), ar = art.getBoundingClientRect(), br = btn.getBoundingClientRect();
    const pop = document.createElement('div');
    pop.className = 'tickpop'; pop.dataset.slot = slot; pop.setAttribute('role', 'menu');
    pop.innerHTML = `<button type="button" class="tp-y ${cur === 'yes' ? 'on' : ''}" data-action="cm-set" data-slot="${slot}" data-v="yes">${slot === 'prep' ? '✓ Yes, prep' : '✓ As planned'}</button><button type="button" class="tp-n ${cur === 'no' ? 'on' : ''}" data-action="cm-set" data-slot="${slot}" data-v="no">${slot === 'prep' ? '✗ No prep' : '✗ Not as planned'}</button>${cur ? `<button type="button" class="tp-c" data-action="cm-set" data-slot="${slot}" data-v="">Clear</button>` : ''}`;
    art.appendChild(pop);
    const ph = pop.offsetHeight, below = br.bottom + ph + 8 < innerHeight - 90;
    pop.style.top = (below ? br.bottom - ar.top + 6 : br.top - ar.top - ph - 6) + 'px';
    pop.style.left = Math.max(4, Math.min(br.left - ar.left - 4, ar.width - pop.offsetWidth - 4)) + 'px';
  } else if (a === 'cm-set') {
    const slot = btn.dataset.slot, v = btn.dataset.v, date = view.day, rec = dayRec(date);
    if (slot === 'prep') {
      const before = { soakAny: rec.soakAny, soak: rec.soak };
      rec.soakAny = v;
      if (!v) {     // Clear empties the whole tile, not only its tick
        rec.soak = [];
        if (openSlot === slot) openSlot = null;
        if (before.soak?.some(k => k.name.trim())) toast('Prep cleared', () => { Object.assign(dayRec(date), before); save(); render(); });
      }
      if (v === 'yes') {     // open the list so there is somewhere to type
        openSlot = slot;
        if (!rec.soak || !rec.soak.length) rec.soak = [{ id: Math.random().toString(36).slice(2, 9), name: '', done: null }];
      }
    } else if (slot === 'warmWater' || slot === 'night') rec[slot === 'night' ? 'warmWaterNight' : 'warmWater'] = v;
    else {
      const it = getItem(date, slot, true); it.done = v;
      if (v === 'no') openSlot = slot;     // open the editor so "What was done instead?" is right there
    }
    save(); render();
  } else if (a === 'menu') {
    menu.hidden = !menu.hidden;
  } else if (a === 'prev-week' || a === 'next-week') {
    stepWeek(a === 'next-week' ? 1 : -1);
  } else if (a === 'tab') {
    prefs.tab = btn.dataset.tab; savePrefs(); showTab(); document.querySelector('main').scrollTo({ top: 0 });
  } else if (a === 'theme') {
    prefs.theme = { auto: 'light', light: 'dark', dark: 'auto' }[prefs.theme]; savePrefs(); applyPrefs();
  } else if (a === 'size') {
    prefs.size = prefs.size === 'large' ? 'normal' : 'large'; savePrefs(); applyPrefs();
  } else if (a === 'copy-next') {
    const cur = data[view.day];
    const from = MEALS.filter(m => hasPlan(cur?.meals?.[m.key]));
    if (!from.length) { alert('Nothing is planned for this day yet.'); return; }
    const next = new Date(view.day + 'T00:00'); next.setDate(next.getDate() + 1);
    const nk = key(next), nlabel = `${DAY_NAMES[next.getDay()].slice(0, 3)}, ${next.getDate()} ${MONTH_NAMES[next.getMonth()].slice(0, 3)}`;
    const rec = dayRec(nk);
    if (MEALS.some(m => hasPlan(rec.meals[m.key])) && !confirm(`Replace the meals already planned for ${nlabel} with this day's menu?`)) return;
    const before = JSON.parse(JSON.stringify(rec.meals));
    for (const m of from) { const it = cur.meals[m.key]; rec.meals[m.key] = { plan: it.plan, dur: it.dur, done: null, instead: '' }; }
    save(); renderChips();
    toast(`Menu copied to ${nlabel}`, () => { dayRec(nk).meals = before; save(); render(); });
  } else if (a === 'prev-month' || a === 'next-month') {
    view.month += a === 'next-month' ? 1 : -1;
    if (view.month < 0) { view.month = 11; view.year--; }
    if (view.month > 11) { view.month = 0; view.year++; }
    view.week = 0;
    if (view.year === now.getFullYear() && view.month === now.getMonth()) pickCurrentWeek();
    render();
  } else if (a === 'today') {
    view.year = now.getFullYear(); view.month = now.getMonth(); pickCurrentWeek(); render();
  } else if (a === 'day') {
    view.day = btn.dataset.date; render(); document.querySelector('main').scrollTo({ top: 0 });
  } else if (a === 'add-soak') {
    const rec = dayRec(btn.dataset.date);
    (rec.soak || (rec.soak = [])).push({ id: Math.random().toString(36).slice(2, 9), name: '', done: null });
    save(); render();
    const rows = document.querySelectorAll('.soakrow .txt'); rows[rows.length - 1]?.focus();
  } else if (a === 'del-soak') {
    const row = btn.closest('.soakrow'), rec = dayRec(row.dataset.date);
    const i = rec.soak.findIndex(k => k.id === row.dataset.id);
    const [gone] = rec.soak.splice(i, 1);
    save(); render();
    toast(`Removed ${gone.name.trim() || 'soak item'}`, () => { rec.soak.splice(i, 0, gone); save(); render(); });
  } else if (a === 'pick-meal') {
    selMeal = btn.dataset.meal; renderStats();
  } else if (a === 'toggle-meal') {
    const k = btn.dataset.meal; openMeals.has(k) ? openMeals.delete(k) : openMeals.add(k); renderStats();
  } else if (a === 's-tab') {
    selTab = btn.dataset.tab; renderStats();
  } else if (a === 's-scope') {
    sScope = btn.dataset.scope; renderStats();
  } else if (a === 'b-add') {
    addBought();
  } else if (a === 'b-del') {
    const date = view.day, i = +btn.dataset.i;
    const [gone] = boughtList(true).splice(i, 1); save(); renderBought(); renderChips();
    toast(`Removed ${gone.name}`, () => { dayRec(date).bought.splice(i, 0, gone); save(); if (date === view.day) renderBought(); renderChips(); });
  } else if (a === 'g-scope') {
    gScope = btn.dataset.scope; renderGroceries();
  } else if (a === 'g-add') {
    addGrocery();
  } else if (a === 'g-del') {
    const list = groceryList(), i = +btn.dataset.i;
    const [gone] = list.splice(i, 1); saveGroceries(); renderGroceries();
    toast(`Removed ${gone.name}`, () => { list.splice(i, 0, gone); saveGroceries(); renderGroceries(); });
  } else if (a === 'export') {
    exportBackup();
  } else if (a === 'import') {
    document.getElementById('importFile').click();
  } else if (a === 'install' && deferredPrompt) {
    deferredPrompt.prompt(); deferredPrompt = null; btn.hidden = true;
  }
});

/* ---------- backup ---------- */
function exportBackup() {
  const blob = new Blob([JSON.stringify({ days: data, groceries }, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `menu-manager-backup-${todayKey()}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
async function importBackup(file) {
  if (!file) return;
  try {
    const obj = JSON.parse(await file.text());
    if (typeof obj !== 'object' || Array.isArray(obj)) throw new Error();
    if (!confirm('Replace everything currently saved on this device with this backup?')) return;
    if (obj.days) { data = obj.days; groceries = obj.groceries || { week: {}, month: {} }; }
    else data = obj;   // older backup format
    save(); saveGroceries(); render();
  } catch { alert('That file is not a valid Menu Manager backup.'); }
}

/* ---------- PWA ---------- */
window.addEventListener('beforeinstallprompt', e => {
  e.preventDefault(); deferredPrompt = e;
  document.getElementById('installBtn').hidden = false;
});
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
}

// title bar: the week row folds away while scrolling down, returns when scrolling up
(() => {
  const main = document.querySelector('main'), bar = document.querySelector('.topbar');
  let last = 0, run = 0;   // run = distance scrolled in the current direction
  main.addEventListener('scroll', () => {
    const room = main.scrollHeight - main.clientHeight, y = main.scrollTop;
    if (y < 0 || y > room) return;                 // rubber-band bounce at the ends: ignore
    main.classList.toggle('scrolled', y > 12);     // pinned list headers need their full height once scrolled
    const d = y - last; last = y;
    run = (d > 0) === (run > 0) ? run + d : d;
    const toEnd = room - y, folded = bar.classList.contains('compact');
    if (!folded && run > 24 && y > 80 && toEnd > 220) { window.__setCompact(true); run = 0; }
    else if (folded && ((run < -24 && toEnd > 80) || y < 8)) { window.__setCompact(false); run = 0; }
  }, { passive: true });
  document.addEventListener('click', e => { if (e.target.closest('[data-action="tab"]')) setCompact(false); });
  // measure the title bar so the page can start right below it
  const navRow = bar.querySelector('.nav-row'), chips = bar.querySelector('.chips'), root = document.documentElement;
  function measure() {
    root.style.setProperty('--bar-h', bar.offsetHeight + 'px');
    root.style.setProperty('--nav-h', Math.max(0, chips.offsetTop - navRow.offsetTop) + 'px');
  }
  new ResizeObserver(measure).observe(bar); measure();
  function setCompact(on) { bar.classList.toggle('compact', on); root.classList.toggle('bar-compact', on); }
  window.__setCompact = setCompact;
})();

applyPrefs();
render();
