/* Budget Pal — household purchase & reimbursement tracker */
(() => {
'use strict';

// ---------- Constants ----------
const DEFAULT_CATEGORIES = ['Groceries', 'Grocery Shopping', 'Dining', 'Gas & Auto', 'Travel', 'Home', 'Bills', 'Loans', 'Kids', 'For The Family', 'Shopping', 'Fun', 'Misc'];
const NEW_CATEGORIES = ['Grocery Shopping', 'For The Family']; // added to existing files once
const PALETTE = ['#3d6fb6', '#b4527a', '#c27c2c', '#3f8f63', '#7a5bb5', '#2a8a8f', '#a0522d', '#5f6b7a'];
const JOINT = 'Joint', JOINT_COLOR = '#8a8a90';
const RESERVED = ['joint', 'all', 'owed', 'auto', 'import'];

// ---------- People ----------
const peopleOf = d => (d && Array.isArray(d.people) ? d.people : []);
const people = () => peopleOf(state.data);
const names = () => people().map(p => p.name);
const payers = () => [...names(), JOINT];
const personByName = n => people().find(p => p.name === n) || null;
const colorOf = n => (n === JOINT ? JOINT_COLOR : personByName(n)?.color || JOINT_COLOR);
const dot = n => `<i class="dot" style="background:${colorOf(n)}"></i>`;
const CATEGORY_RULES = [
  ['Groceries', ['grocery', 'market', 'trader joe', 'publix', 'aldi', 'costco', 'whole foods', 'kroger', 'safeway', 'stop & shop']],
  ['Dining', ['breakfast', 'lunch', 'dinner', 'mcdonald', 'chick-fil-a', 'pizza', 'deli', 'dunkin', 'starbucks', 'restaurant', 'cafe', 'burger', 'taco']],
  ['Gas & Auto', ['gas', 'fuel', 'oil change', 'car wash', 'tires', 'auto', 'mechanic']],
  ['Travel', ['rental car', 'parking', 'hotel', 'flight', 'airbnb', 'toll', 'uber', 'lyft']],
  ['Home', ['mortgage', 'rent', 'home depot', 'lowe', 'hardware', 'repair']],
  ['Bills', ['netflix', 'spotify', 'hulu', 'electric', 'cell phone', 'phone bill', 'water bill', 'insurance', 'internet', 'comcast', 'verizon']],
  ['Loans', ['loan']],
  ['Kids', ['childcare', 'daycare', '529', 'diaper', 'school']],
  ['Shopping', ['amazon', 'walmart', 'target', 'best buy']],
  ['Fun', ['movie', 'concert', 'game', 'liquor', 'wine', 'brewery']],
];

const APP_VERSION = '1.52'; // bump with each release (matches the ?v= number in index.html)
// ---------- Setup ----------
const byName = (a, b) => String(a).localeCompare(String(b), undefined, { sensitivity: 'base' });
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];

const state = {
  me: null, email: '', settings: null, data: null, fileId: null, version: null, owner: null, sync: 'ok',
  cycleStart: null,          // ISO date of selected cycle start
  purchases: [],             // selected cycle
  open: [],                  // all unsettled purchases on people's own cards
  transfers: [], recurring: [],
  catMemory: new Map(),      // description (lower) → last category
  descriptions: [],
  filter: 'All', cat: 'All', search: '', openEntries: new Set(), showBills: false, editingPerson: null,
  editing: null, editingRec: null, catTouched: false,
};

// ---------- Date helpers (all ISO yyyy-mm-dd, local time) ----------
const pad = n => String(n).padStart(2, '0');
const toISO = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const todayISO = () => toISO(new Date());
const parts = iso => iso.split('-').map(Number);
const fromISO = iso => { const [y, m, d] = parts(iso); return new Date(y, m - 1, d); };
const daysIn = (y, m) => new Date(y, m, 0).getDate(); // m is 1-12
const safeISO = (y, m, d) => { // m may overflow
  const base = new Date(y, m - 1, 1); const yy = base.getFullYear(), mm = base.getMonth() + 1;
  return `${yy}-${pad(mm)}-${pad(Math.min(d, daysIn(yy, mm)))}`;
};
const addDays = (iso, n) => { const d = fromISO(iso); d.setDate(d.getDate() + n); return toISO(d); };
const addMonths = (iso, n) => { const [y, m, d] = parts(iso); return safeISO(y, m + n, d); };
const daysBetween = (a, b) => Math.round((fromISO(b) - fromISO(a)) / 86400000);
function cycleStartFor(iso) {
  const sd = state.settings?.cycle_start_day ?? 23;
  const [y, m, d] = parts(iso);
  return d >= sd ? safeISO(y, m, sd) : safeISO(y, m - 1, sd);
}
const cycleEnd = start => addDays(addMonths(start, 1), -1);
function nextClosing(day, from = todayISO()) {
  const [y, m] = parts(from);
  const thisMonth = safeISO(y, m, day);
  return thisMonth >= from ? thisMonth : safeISO(y, m + 1, day);
}
// Due date of a recurring bill inside the cycle starting at cs
function recurringDue(r, cs) {
  const sd = state.settings.cycle_start_day; const [y, m] = parts(cs);
  return r.day_of_month >= sd ? safeISO(y, m, r.day_of_month) : safeISO(y, m + 1, r.day_of_month);
}
const fmtDate = (iso, opts = { month: 'short', day: 'numeric' }) => fromISO(iso).toLocaleDateString('en-US', opts);

// ---------- Money ----------
const usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
const usd0 = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
const money = n => usd.format(n);
const round2 = n => Math.round(n * 100) / 100;
const sum = arr => round2(arr.reduce((a, p) => a + Number(p.amount), 0));
function parseMoney(s) {
  const n = Number(String(s).replace(/[$,\s]/g, ''));
  return Number.isFinite(n) ? round2(n) : NaN;
}

// ---------- Misc helpers ----------
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
function toast(msg, err = false) {
  const t = $('#toast'); t.textContent = msg; t.className = 'toast' + (err ? ' err' : ''); t.hidden = false;
  clearTimeout(toast._t); toast._t = setTimeout(() => (t.hidden = true), err ? 5000 : 2600);
}
function friendlyError(e) {
  const m = e?.message || String(e);
  if (/Failed to fetch|NetworkError/i.test(m)) return 'No connection. Check your signal and try again.';
  return m;
}
// ---------- Smart category + tidy names ----------
const STOP = new Set(['the', 'and', 'for', 'from', 'with', 'store', 'shop', 'inc', 'llc', 'co', 'of', 'at', 'to', 'a', 'an', 'my', 'our']);
const normDesc = d => String(d || '').toLowerCase().replace(/#\s*\d+/g, ' ').replace(/[’']s\b/g, '').replace(/[^a-z0-9& ]+/g, ' ').replace(/\b\d+\b/g, ' ').replace(/\s+/g, ' ').trim();
const words = d => normDesc(d).split(' ').filter(w => w.length > 2 && !STOP.has(w));
// Which of the user's own categories a built-in rule's category maps to (e.g. Groceries → Grocery Shopping).
function ownCategory(cat) {
  const list = state.settings?.categories || DEFAULT_CATEGORIES;
  if (list.includes(cat)) return cat;
  const head = cat.toLowerCase().slice(0, 5);
  return list.find(c => c.toLowerCase().startsWith(head)) || null;
}
// Best guess for a description: your own history first (exact, then starts-with, then shared words), then keyword rules.
function guessCategory(desc) {
  const n = normDesc(desc);
  if (n.length < 2) return null;
  const hist = state.catHistory || [];
  const pick = (rows, min = 1) => {
    if (rows.length < min) return null;
    const score = new Map();
    rows.forEach((r, i) => score.set(r.cat, (score.get(r.cat) || 0) + r.w * (1 + 0.5 / (i + 1))));
    const ranked = [...score].sort((x, y) => y[1] - x[1]);
    const total = ranked.reduce((t, x) => t + x[1], 0);
    return ranked[0][1] / total >= 0.6 ? ranked[0][0] : null; // only when the history clearly agrees
  };
  const exact = hist.filter(h => h.n === n).map(h => ({ cat: h.cat, w: 1 }));
  let g = pick(exact); if (g) return g;
  if (exact.length) return exact[0].cat; // mixed history: use the most recent one
  if (n.length >= 3) { g = pick(hist.filter(h => h.n.startsWith(n)).map(h => ({ cat: h.cat, w: 1 }))); if (g) return g; }
  for (const [cat, keys] of CATEGORY_RULES) if (keys.some(k => n.includes(k))) { const c = ownCategory(cat); if (c) return c; }
  const ws = words(desc);
  if (ws.length) {
    g = pick(hist.filter(h => ws.some(w => h.w.includes(w))).map(h => ({ cat: h.cat, w: ws.filter(w => h.w.includes(w)).length })), 2);
    if (g) return g;
  }
  return null;
}
// Tidies what was typed: extra spaces go, a name you've used before keeps its usual spelling,
// and all-lowercase text becomes Title Case ("hobby lobby" → "Hobby Lobby").
const nameKey = x => String(x || '').toLowerCase().replace(/[^a-z0-9]/g, ''); // "Ted's IGA" = "teds iga"
const SMALL = new Set(['a', 'an', 'and', 'at', 'for', 'in', 'of', 'on', 'or', 'the', 'to', 'with']);
function tidyDesc(desc) {
  const t = String(desc || '').replace(/\s+/g, ' ').trim();
  if (!t) return t;
  const known = state.descriptions.find(d => nameKey(d) === nameKey(t));
  if (known) return known;
  if (t !== t.toLowerCase()) return t; // they chose their own capitals: leave it
  return t.split(' ').map((w, i) => (i > 0 && SMALL.has(w) ? w : w.charAt(0).toUpperCase() + w.slice(1))).join(' ');
}
// ---------- Name suggestions under "What" ----------
function suggestNames(q) {
  const list = state.nameSuggest || [];
  const n = q.trim().toLowerCase();
  if (!n) return list.slice(0, 8);
  const key = x => x.toLowerCase().replace(/[^a-z0-9]/g, '');
  const kq = key(n);
  const starts = list.filter(s => s.name.toLowerCase().startsWith(n) || key(s.name).startsWith(kq));
  const words = list.filter(s => !starts.includes(s) && s.name.toLowerCase().split(/\s+/).some(w => w.startsWith(n)));
  const has = list.filter(s => !starts.includes(s) && !words.includes(s) && kq.length > 1 && key(s.name).includes(kq));
  return [...starts, ...words, ...has].filter(s => s.name.toLowerCase() !== n).slice(0, 8);
}
function showSuggest() {
  const box = $('#descSuggest'), inp = $('#fDesc');
  const items = suggestNames(inp.value);
  if (!items.length || state.suggestOff) { box.hidden = true; inp.setAttribute('aria-expanded', 'false'); return; }
  box.innerHTML = (inp.value.trim() ? '' : '<div class="sg-head">Used most</div>') + items.map((s, i) =>
    `<button type="button" class="sg-item" role="option" data-sg="${i}"><span>${esc(s.name)}</span><span class="muted small">${esc(s.cat)}</span></button>`).join('');
  box._items = items; box.hidden = false; inp.setAttribute('aria-expanded', 'true');
}
function hideSuggest() { $('#descSuggest').hidden = true; $('#fDesc').setAttribute('aria-expanded', 'false'); }
function pickSuggest(s) {
  const inp = $('#fDesc'); inp.value = s.name; hideSuggest();
  inp.dispatchEvent(new Event('input')); // runs the category guess
  if (!state.catTouched) { fillCats($('#fCat'), s.cat); $('#fCatAuto').hidden = false; updateLimitHint(); }
  inp.blur(); // picked from the list: put the keyboard away
}

function confirmBox(title, text, okLabel = 'OK', noLabel = 'Cancel') {
  const d = $('#confirmDialog');
  $('#confirmTitle').textContent = title; $('#confirmText').textContent = text; $('#confirmYes').textContent = okLabel; $('#confirmNo').textContent = noLabel;
  d.returnValue = ''; d.showModal();
  return new Promise(res => d.addEventListener('close', () => res(d.returnValue === 'yes'), { once: true }));
}
function debounce(fn, ms) { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; }

// =====================================================================
// Google Drive storage: all data lives in one JSON file in Drive
// =====================================================================
const CFG = window.BUDGET_CONFIG || {};
const SCOPE = 'https://www.googleapis.com/auth/drive.file';
const FILE_NAME = 'Budget Pal data.json';
const DRIVE = 'https://www.googleapis.com/drive/v3';
const UPLOAD = 'https://www.googleapis.com/upload/drive/v3';
const LS = { token: 'bp_token', file: 'bp_file', email: 'bp_email', cache: 'bp_cache', pending: 'bp_pending' };
const store = {
  get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} },
  del(k) { try { localStorage.removeItem(k); } catch {} },
};
const needsTap = msg => Object.assign(new Error(msg || 'Tap "Continue with Google" to sync.'), { needsTap: true });

// ---------- Sign-in (Google Identity Services) ----------
let tokenClient = null, tokenWaiters = [];
function tokenValid() { const t = store.get(LS.token); return t && t.exp > Date.now() + 60000 ? t.access : null; }
function initAuth() {
  const settle = (fn) => { const w = tokenWaiters; tokenWaiters = []; w.forEach(fn); };
  tokenClient = google.accounts.oauth2.initTokenClient({
    client_id: CFG.googleClientId, scope: SCOPE,
    callback: resp => {
      if (resp.error) return settle(w => w.reject(new Error(resp.error_description || resp.error)));
      store.set(LS.token, { access: resp.access_token, exp: Date.now() + (Number(resp.expires_in) || 3600) * 1000 });
      settle(w => w.resolve(resp.access_token));
    },
    error_callback: err => settle(w => w.reject(new Error(
      err?.type === 'popup_closed' ? 'Sign-in was closed before it finished.' :
      err?.type === 'popup_failed_to_open' ? 'Chrome blocked the Google sign-in window. Tap the button again.' : (err?.message || 'Google sign-in failed.')))),
  });
}
// When the 1-hour token has expired this opens Google's sign-in window,
// so it must run soon after a tap. Non-interactive calls just fail.
function getToken(interactive) {
  const t = tokenValid(); if (t) return Promise.resolve(t);
  if (!interactive || !tokenClient) return Promise.reject(needsTap());
  return new Promise((resolve, reject) => {
    tokenWaiters.push({ resolve, reject });
    if (tokenWaiters.length === 1) {
      const hint = store.get(LS.email);
      tokenClient.requestAccessToken(hint ? { prompt: '', login_hint: hint } : { prompt: 'consent' });
    }
  });
}

// ---------- Drive calls ----------
async function gfetch(url, opts = {}) {
  const token = await getToken(false);
  let res;
  try { res = await fetch(url, { cache: 'no-store', ...opts, headers: { ...(opts.headers || {}), Authorization: 'Bearer ' + token } }); }
  catch { throw new Error('No connection. Check your signal and try again.'); }
  if (res.status === 401) { store.del(LS.token); throw needsTap('Your Google sign-in expired. Tap "Continue with Google".'); }
  if (!res.ok) {
    let msg = String(res.status); try { msg = (await res.json()).error?.message || msg; } catch {}
    if (res.status === 404) throw Object.assign(new Error('Couldn\'t find the Budget Pal file in Drive. It may have been deleted, or it isn\'t shared with this Google account.'), { notFound: true });
    throw new Error('Google Drive: ' + msg);
  }
  return res;
}
const q = s => encodeURIComponent(s);
async function aboutMe() { return (await (await gfetch(`${DRIVE}/about?fields=user(emailAddress,displayName)`)).json()).user; }
async function listFiles(query) {
  const r = await gfetch(`${DRIVE}/files?q=${q(query)}&orderBy=modifiedTime desc&fields=files(id,name,modifiedTime)&supportsAllDrives=true&includeItemsFromAllDrives=true`);
  return (await r.json()).files || [];
}
// Older data files get the current name (quietly; skipped if this account can't rename it)
async function renameToCurrent(id) {
  try {
    await gfetch(`${DRIVE}/files/${id}?supportsAllDrives=true`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: FILE_NAME }) });
    return true;
  } catch (e) { return false; }
}
async function findFiles() {
  const named = await listFiles(`name='${FILE_NAME}' and trashed=false`);
  if (named.length) return named;
  // A data file saved under an earlier name: the app can only see files it made or was given,
  // so any JSON "... data.json" here is ours. Give it the current name so it's found directly next time.
  const older = (await listFiles(`mimeType='application/json' and trashed=false`)).filter(f => / data\.json$/i.test(f.name || ''));
  if (older.length) {
    if (await renameToCurrent(older[0].id)) older[0].name = FILE_NAME;
  }
  return older;
}
async function fileMeta(id) {
  return (await gfetch(`${DRIVE}/files/${id}?fields=name,version,trashed,owners(emailAddress,displayName)&supportsAllDrives=true`)).json();
}
async function readFile(id) {
  const [meta, data] = await Promise.all([fileMeta(id), gfetch(`${DRIVE}/files/${id}?alt=media&supportsAllDrives=true`).then(r => r.json())]);
  if (meta.trashed) throw Object.assign(new Error('The Budget Pal file is in the Drive trash. Restore it from drive.google.com → Trash.'), { notFound: true });
  return { meta, data };
}
async function writeFile(id, data) {
  const r = await gfetch(`${UPLOAD}/files/${id}?uploadType=media&fields=version&supportsAllDrives=true`,
    { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) });
  return (await r.json()).version;
}
async function createDriveFile(meta, body, contentType) {
  const b = 'bp' + Math.random().toString(36).slice(2);
  const payload = `--${b}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(meta)}\r\n--${b}\r\nContent-Type: ${contentType}\r\n\r\n${body}\r\n--${b}--`;
  const r = await gfetch(`${UPLOAD}/files?uploadType=multipart&fields=id`, { method: 'POST', headers: { 'Content-Type': `multipart/related; boundary=${b}` }, body: payload });
  return (await r.json()).id;
}
async function shareFile(id, email) {
  await gfetch(`${DRIVE}/files/${id}/permissions?sendNotificationEmail=true&supportsAllDrives=true&emailMessage=${q('Budget Pal: open the app and choose "Open the file shared with me".')}`,
    { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ role: 'writer', type: 'user', emailAddress: email }) });
}

// ---------- Google Picker (to open a file someone shared with you) ----------
function loadScript(src) {
  return new Promise((res, rej) => { const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = () => rej(new Error('Couldn\'t load ' + src)); document.head.appendChild(s); });
}
async function pickSharedFile() {
  const token = await getToken(true);
  if (!window.gapi) await loadScript('https://apis.google.com/js/api.js');
  if (!window.google?.picker) await new Promise(r => gapi.load('picker', r));
  return new Promise(resolve => {
    const P = google.picker;
    const shared = new P.DocsView(P.ViewId.DOCS).setMimeTypes('application/json').setOwnedByMe(false).setMode(P.DocsViewMode.LIST);
    const mine = new P.DocsView(P.ViewId.DOCS).setMimeTypes('application/json').setMode(P.DocsViewMode.LIST);
    new P.PickerBuilder()
      .setAppId(String(CFG.googleProjectNumber)).setOAuthToken(token).setDeveloperKey(CFG.googleApiKey)
      .setOrigin(location.protocol + '//' + location.host)
      .addView(shared).addView(mine).setTitle('Pick your Budget Pal data file')
      .setCallback(d => {
        if (d.action === P.Action.PICKED) resolve(d.docs[0].id);
        else if (d.action === P.Action.CANCEL) resolve(null);
      })
      .build().setVisible(true);
  });
}

// =====================================================================
// Data: shape, starting file, and every change (pure functions)
// =====================================================================
let idReplay = null; // while a queued change runs, reuse the ids it made the first time
const freshId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const newId = () => {
  if (!idReplay) return freshId();
  const { job } = idReplay; const i = idReplay.i++;
  if (i >= job.ids.length) job.ids.push(freshId());
  return job.ids[i];
};
const nowIso = () => new Date().toISOString();
const DEFAULT_SETTINGS = { cycle_income: 0, cycle_start_day: 1, reminder_days: 5 };

function normalize(d) {
  d = d && typeof d === 'object' ? d : {};
  d.app = 'budget-pal'; d.version = 1;
  d.settings = { ...DEFAULT_SETTINGS, ...(d.settings || {}) };
  // People used to be {name: email, ...} with closing days in settings.
  if (!Array.isArray(d.people)) {
    const old = d.people && typeof d.people === 'object' ? d.people : {};
    d.people = Object.keys(old).map((name, i) => ({
      name, email: old[name] || '', color: PALETTE[i % PALETTE.length],
      closing_day: Number(d.settings[name.toLowerCase() + '_closing_day']) || 28,
    }));
  }
  delete d.settings.matt_closing_day; delete d.settings.taylor_closing_day;
  d.people.forEach((p, i) => { p.color = p.color || PALETTE[i % PALETTE.length]; p.closing_day = Number(p.closing_day) || 28; p.email = p.email || ''; });
  if (!Array.isArray(d.settings.categories)) d.settings.categories = [...DEFAULT_CATEGORIES];
  d.settings.categories_added = d.settings.categories_added || [];
  if (!d.settings.limits || typeof d.settings.limits !== 'object' || Array.isArray(d.settings.limits)) d.settings.limits = {};
  if (!d.settings.limit_ignored || typeof d.settings.limit_ignored !== 'object' || Array.isArray(d.settings.limit_ignored)) d.settings.limit_ignored = {}; // category → cycle start it's ignored for
  for (const c of NEW_CATEGORIES) if (!d.settings.categories_added.includes(c)) {
    if (!d.settings.categories.includes(c)) d.settings.categories.push(c);
    d.settings.categories_added.push(c);
  }
  d.purchases = Array.isArray(d.purchases) ? d.purchases : [];
  d.transfers = Array.isArray(d.transfers) ? d.transfers : [];
  d.recurring = Array.isArray(d.recurring) ? d.recurring : [];
  d.contributions = Array.isArray(d.contributions) ? d.contributions : [];
  d.calc_history = Array.isArray(d.calc_history) ? d.calc_history : []; // calculator history, kept for good // extra money put into joint, on top of the usual amount
  return d;
}
function newFileData(settings, starters) { return normalize({ settings, people: starters }); }

function cleanPurchase(row, locked, d) {
  const out = {
    purchase_date: String(row.purchase_date || ''), description: String(row.description || '').trim(),
    category: String(row.category || 'Misc').trim() || 'Misc', notes: String(row.notes || '').trim() || null,
  };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(out.purchase_date)) throw new Error('Pick a date.');
  if (!out.description) throw new Error('Enter what it was.');
  if (!locked) {
    out.amount = round2(Number(row.amount)); out.payer = row.payer;
    if (!Number.isFinite(out.amount) || out.amount === 0) throw new Error('Enter an amount.');
    if (![...peopleOf(d).map(p => p.name), JOINT].includes(out.payer)) throw new Error('Pick who paid.');
  }
  return out;
}
const findIn = (list, id, what = 'That entry') => {
  const x = list.find(r => r.id === id);
  if (!x) throw new Error(`${what} no longer exists. It may have been changed on the other phone.`);
  return x;
};

const ops = {
  addPurchase(d, row, me) {
    const c = cleanPurchase(row, false, d);
    d.purchases.push({ id: newId(), ...c, settled: c.payer === 'Joint' || !!row.paid, paid_by_hand: c.payer !== 'Joint' && !!row.paid, transfer_id: null, recurring_id: null, recurring_cycle: null, created_by: me, created_at: nowIso() });
  },
  updatePurchase(d, id, row) {
    const p = findIn(d.purchases, id), locked = !!p.transfer_id, c = cleanPurchase(row, locked, d);
    const wasJoint = p.payer === 'Joint';
    Object.assign(p, c, { updated_at: nowIso() });
    // "Got paid": marks it paid back without a transfer (e.g. paid in cash). Joint is never owed.
    if (!locked) {
      if (p.payer === 'Joint') { p.settled = true; p.paid_by_hand = false; }
      else if (row.paid !== undefined) { p.settled = !!row.paid; p.paid_by_hand = !!row.paid; }
      else if (wasJoint) p.settled = false;
    }
  },
  deletePurchase(d, id) {
    const p = findIn(d.purchases, id);
    if (p.transfer_id) throw new Error('This purchase was already paid back. Undo that transfer first.');
    d.purchases = d.purchases.filter(x => x.id !== id);
  },
  recordTransfer(d, person, through, me) {
    if (!d.people.some(p => p.name === person)) throw new Error(`${person} isn't one of the people in this file.`);
    const items = d.purchases.filter(p => p.payer === person && !p.settled && p.purchase_date <= through);
    const amount = sum(items);
    if (!items.length || amount === 0) throw new Error(`Nothing is owed to ${person} right now.`);
    const t = { id: newId(), payer: person, amount, transfer_date: through, created_by: me, created_at: nowIso() };
    d.transfers.push(t);
    items.forEach(p => { p.settled = true; p.transfer_id = t.id; });
    return t;
  },
  undoTransfer(d, id) {
    findIn(d.transfers, id, 'That transfer');
    d.purchases.forEach(p => { if (p.transfer_id === id) { p.settled = false; p.transfer_id = null; } });
    d.transfers = d.transfers.filter(t => t.id !== id);
  },
  saveRecurring(d, r) {
    const row = {
      description: String(r.description || '').trim(), amount: round2(Number(r.amount)), payer: r.payer,
      category: r.category || 'Bills', day_of_month: Number(r.day_of_month), active: !!r.active,
    };
    if (!row.description) throw new Error('Enter what the bill is.');
    if (!(row.amount > 0)) throw new Error('Enter an amount above zero.');
    if (!(row.day_of_month >= 1 && row.day_of_month <= 31)) throw new Error('Day must be 1–31.');
    if (r.id) Object.assign(findIn(d.recurring, r.id, 'That bill'), row);
    else d.recurring.push({ id: newId(), ...row, start_date: r.start_date || todayISO() });
  },
  addCalc(d, row, by) {
    d.calc_history.push({ id: newId(), expr: String(row.expr).slice(0, 200), result: Number(row.result), by, at: nowIso() });
  },
  addContribution(d, row, by) {
    const amount = round2(Number(row.amount));
    if (!(amount > 0)) throw new Error('Enter an amount above $0.');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(row.date || '')) throw new Error('Pick a date.');
    d.contributions.push({ id: newId(), date: row.date, amount, note: String(row.note || '').trim().slice(0, 80) || null, created_by: by, created_at: nowIso() });
  },
  // Every entry and bill with this name (ignoring capitals and punctuation) moves to one category.
  recategorize(d, name, cat) {
    const k = nameKey(name);
    for (const p of d.purchases) if (nameKey(p.description) === k) p.category = cat;
    for (const r of d.recurring) if (nameKey(r.description) === k) r.category = cat;
    if (!d.settings.categories.includes(cat)) d.settings.categories.push(cat);
  },
  deleteContribution(d, id) { findIn(d.contributions, id, 'That contribution'); d.contributions = d.contributions.filter(c => c.id !== id); },
  deleteRecurring(d, id) { findIn(d.recurring, id, 'That bill'); d.recurring = d.recurring.filter(r => r.id !== id); },
  saveSettings(d, s) { Object.assign(d.settings, s); },
  claimPerson(d, name, email) {
    const p = d.people.find(x => x.name === name);
    if (!p) throw new Error(`${name} isn't in this file anymore.`);
    if (p.email && p.email !== email) throw new Error(`${name} is already linked to another Google account.`);
    d.people.forEach(x => { if (x.email === email) x.email = ''; });
    p.email = email;
  },
  savePerson(d, oldName, row) {
    const name = String(row.name || '').trim().replace(/\s+/g, ' '), day = Number(row.closing_day);
    if (!name) throw new Error('Enter a name.');
    if (RESERVED.includes(name.toLowerCase())) throw new Error(`"${name}" is used by the app. Pick another name.`);
    if (d.people.some(p => p.name.toLowerCase() === name.toLowerCase() && p.name !== oldName)) throw new Error(`There's already someone called ${name}.`);
    if (!(day >= 1 && day <= 31)) throw new Error('Closing day must be 1–31.');
    if (!oldName) {
      const used = new Set(d.people.map(p => p.color));
      d.people.push({ name, email: '', closing_day: day, color: PALETTE.find(c => !used.has(c)) || PALETTE[d.people.length % PALETTE.length] });
      return;
    }
    const p = d.people.find(x => x.name === oldName);
    if (!p) throw new Error(`${oldName} no longer exists. It may have been changed on the other phone.`);
    if (name !== oldName) { // rename everywhere
      for (const list of [d.purchases, d.transfers, d.recurring]) list.forEach(x => { if (x.payer === oldName) x.payer = name; });
    }
    p.name = name; p.closing_day = day;
  },
  removePerson(d, name, myEmail) {
    const p = d.people.find(x => x.name === name);
    if (!p) return;
    if (p.email && p.email === myEmail) throw new Error('You can\'t remove yourself.');
    const used = d.purchases.some(x => x.payer === name) || d.transfers.some(x => x.payer === name) || d.recurring.some(x => x.payer === name);
    if (used) throw new Error(`${name} has entries or bills, so they can't be removed. You can rename them instead.`);
    d.people = d.people.filter(x => x.name !== name);
  },
  addCategory(d, name) {
    name = String(name || '').trim().replace(/\s+/g, ' ');
    if (!name) throw new Error('Enter a category name.');
    if (d.settings.categories.some(c => c.toLowerCase() === name.toLowerCase())) throw new Error(`${name} is already a category.`);
    d.settings.categories.push(name);
  },
  // Renames a category everywhere: the list, every entry and every recurring bill.
  // Renaming onto an existing category merges the two.
  renameCategory(d, oldName, name) {
    name = String(name || '').trim().replace(/\s+/g, ' ');
    if (!name) throw new Error('Enter a category name.');
    if (name === oldName) return;
    const other = d.settings.categories.find(c => c !== oldName && c.toLowerCase() === name.toLowerCase());
    if (other) { name = other; d.settings.categories = d.settings.categories.filter(c => c !== oldName); }
    else {
      const i = d.settings.categories.indexOf(oldName);
      if (i >= 0) d.settings.categories[i] = name; else d.settings.categories.push(name);
    }
    for (const p of d.purchases) if (p.category === oldName) p.category = name;
    for (const r of d.recurring) if (r.category === oldName) r.category = name;
    const lim = d.settings.limits || (d.settings.limits = {});
    if (lim[oldName] !== undefined) { if (lim[name] === undefined) lim[name] = lim[oldName]; delete lim[oldName]; } // merging keeps the target's own limit
    const ig = d.settings.limit_ignored || (d.settings.limit_ignored = {});
    if (ig[oldName] !== undefined) { if (ig[name] === undefined) ig[name] = ig[oldName]; delete ig[oldName]; }
  },
  saveRecurringAndPost(d, row, today) { ops.saveRecurring(d, row); ops.postDue(d, today); },
  importRecurring(d, bills, today) {
    bills.forEach(b => d.recurring.some(x => x.description.toLowerCase() === b.description.toLowerCase() && x.day_of_month === b.day_of_month) || ops.saveRecurring(d, b));
    ops.postDue(d, today);
  },
  importPurchases(d, items) {
    const key = p => [p.purchase_date, p.description.toLowerCase(), Number(p.amount).toFixed(2), p.payer].join('|');
    const have = new Set(d.purchases.map(key));
    for (const p of items) if (!have.has(key(p)))
      d.purchases.push({ id: newId(), ...p, transfer_id: null, recurring_id: null, recurring_cycle: null, created_by: 'import', created_at: nowIso() });
  },
  removeCategory(d, name) { d.settings.categories = d.settings.categories.filter(c => c !== name); delete d.settings.limits[name]; delete d.settings.limit_ignored[name]; },
  // Skip a category's limit for one budget cycle (no warnings); it comes back by itself next cycle.
  // forever: the limit stays set but never warns, until turned back on.
  ignoreLimit(d, cat, cycleStart, on, forever = false) {
    const ig = d.settings.limit_ignored;
    for (const k of Object.keys(ig)) if (ig[k] !== 'forever' && ig[k] < cycleStart && k !== cat) delete ig[k]; // tidy old ones
    if (on) ig[cat] = forever ? 'forever' : cycleStart; else delete ig[cat];
  },
  // Soft spending limit for a category, per budget cycle, everyone combined. 0 / empty clears it.
  setLimit(d, cat, amount) {
    const n = round2(Number(amount) || 0);
    if (n < 0) throw new Error('A limit can\'t be negative.');
    if (n) d.settings.limits[cat] = n; else delete d.settings.limits[cat];
  },
  // Enters recurring bills whose day has arrived (current + previous cycle).
  postDue(d, today) {
    const sd = d.settings.cycle_start_day, cur = cycleStartWith(today, sd);
    const posted = new Set(d.purchases.filter(p => p.recurring_id).map(p => p.recurring_id + '|' + p.recurring_cycle));
    let n = 0;
    for (const cs of [addMonths(cur, -1), cur]) {
      for (const r of d.recurring) {
        if (!r.active) continue;
        const [y, m] = parts(cs);
        const due = r.day_of_month >= sd ? safeISO(y, m, r.day_of_month) : safeISO(y, m + 1, r.day_of_month);
        if (due > today || due < (r.start_date || '0000-01-01') || posted.has(r.id + '|' + cs)) continue;
        d.purchases.push({ id: newId(), purchase_date: due, description: r.description, amount: r.amount, payer: r.payer,
          category: r.category, notes: null, settled: r.payer === 'Joint', transfer_id: null, recurring_id: r.id, recurring_cycle: cs,
          created_by: 'auto', created_at: nowIso() });
        n++;
      }
    }
    return n;
  },
};
function cycleStartWith(iso, sd) { const [y, m, d] = parts(iso); return d >= sd ? safeISO(y, m, sd) : safeISO(y, m - 1, sd); }

// ---------- Reading & writing the file ----------
function useData(d, version) {
  state.server = d; if (version) state.version = version;
  store.set(LS.cache, { fileId: state.fileId, version: state.version, data: d, at: nowIso() });
  showLocal();
}
// What's on screen = the Drive copy plus any changes still waiting to save.
function showLocal() {
  const d = JSON.parse(JSON.stringify(state.server));
  for (const job of [...state.pending]) {
    try { runJob(job, d); }
    catch (e) { dropJob(job); toast(`Couldn't save a change: ${friendlyError(e)}`, true); }
  }
  state.data = d; derive(); render(); savingUI();
}
function derive() {
  const d = state.data;
  state.settings = d.settings;
  state.me = d.people.find(p => p.email && p.email === state.email)?.name || null;
  if (!state.cycleStart) state.cycleStart = cycleStartFor(todayISO());
  const cs = state.cycleStart, ce = cycleEnd(cs);
  const byDateDesc = (a, b) => (a.purchase_date < b.purchase_date ? 1 : a.purchase_date > b.purchase_date ? -1 : (a.created_at < b.created_at ? 1 : -1));
  state.purchases = d.purchases.filter(p => p.purchase_date >= cs && p.purchase_date <= ce).sort(byDateDesc);
  state.open = d.purchases.filter(p => p.payer !== 'Joint' && !p.settled).sort((a, b) => (a.purchase_date < b.purchase_date ? -1 : 1));
  state.extras = d.contributions.filter(c => c.date >= cs && c.date <= ce).sort((a, b) => (a.date < b.date ? 1 : -1));
  state.transfers = [...d.transfers].sort((a, b) => (a.created_at < b.created_at ? 1 : -1)).slice(0, 30);
  state.recurring = [...d.recurring].sort((a, b) => a.day_of_month - b.day_of_month || a.description.localeCompare(b.description));
  state.catMemory = new Map(); state.descriptions = [];
  // Names you've used, most-used first (recent ones count a bit more), for the suggestions under "What".
  const freq = new Map(), now = Date.now();
  for (const p of d.purchases) {
    if (p.created_by === 'auto') continue;
    const k = p.description.trim().toLowerCase(); if (!k) continue;
    const age = (now - Date.parse(p.purchase_date)) / 864e5, w = age < 45 ? 2 : age < 120 ? 1.3 : 1;
    const f = freq.get(k) || { name: p.description.trim(), cat: p.category, n: 0, last: '' };
    f.n += w; if (p.purchase_date >= f.last) { f.last = p.purchase_date; f.name = p.description.trim(); f.cat = p.category; }
    freq.set(k, f);
  }
  state.nameSuggest = [...freq.values()].sort((a, b) => b.n - a.n || (a.last < b.last ? 1 : -1));
  state.catHistory = [...d.purchases].filter(p => p.created_by !== 'auto').sort((a, b) => (a.created_at < b.created_at ? 1 : -1)).slice(0, 600)
    .map(p => { const n = normDesc(p.description); return { n, w: n.split(' ').filter(w => w.length > 2 && !STOP.has(w)), cat: p.category }; });
  for (const p of [...d.purchases].sort((a, b) => (a.created_at < b.created_at ? 1 : -1))) {
    const k = p.description.toLowerCase();
    if (!state.catMemory.has(k)) { state.catMemory.set(k, p.category); state.descriptions.push(p.description); }
  }
}
async function loadData() {
  const { meta, data } = await readFile(state.fileId);
  state.owner = meta.owners?.[0] || null;
  const d = normalize(data);
  if (!Array.isArray(data.purchases)) throw new Error('That file isn\'t a Budget Pal data file.');
  useData(d, meta.version);
  if (meta.name && meta.name !== FILE_NAME && / data\.json$/i.test(meta.name)) renameToCurrent(state.fileId);
  setSync('ok');
}

// ---------- Saving: instant on screen, written to Drive in the background ----------
// Each change is a named op + its arguments, so waiting changes survive closing the app.
state.pending = store.get(LS.pending) || [];
function runJob(job, d) {
  idReplay = { job, i: 0 };
  try { return ops[job.name](d, ...job.args); } finally { idReplay = null; }
}
function savePending() { store.set(LS.pending, state.pending); }
function dropJob(job) { state.pending = state.pending.filter(j => j !== job); savePending(); }
function savingUI() {
  const n = state.pending.length;
  document.querySelector('.topbar')?.classList.toggle('saving', n > 0 && !!state.saving); // small spinner beside the dates
  const b = $('#syncBanner'); if (!b) return;
  const waiting = n > 0 && !state.saving;
  if (waiting || state.sync === 'signedout' || state.sync === 'offline') {
    b.hidden = false;
    $('#syncText').textContent = (waiting ? `${n} change${n === 1 ? '' : 's'} waiting to save. ` : '')
      + (state.sync === 'offline' ? 'Offline: will save when you\'re back online.' : state.sync === 'signedout' ? 'Sign in to save.' : 'Retrying…');
    $('#syncBtn').hidden = state.sync !== 'signedout';
  } else b.hidden = true;
}

// Runs a change from a button: shows it straight away, saves in the background.
// Returns the op's result (or true); returns false only if the change itself is invalid.
function act(name, ...args) {
  const job = { name, args, ids: [], at: nowIso() };
  let result;
  try { result = runJob(job, JSON.parse(JSON.stringify(state.data))); }
  catch (e) { toast(friendlyError(e), true); return false; }
  state.pending.push(job); savePending();
  showLocal();
  flush(getToken(true)); // starts sign-in right away if needed (we're still inside the tap)
  return result === undefined ? true : result;
}

// Writes every waiting change in one go: read the latest file, apply them, write it back.
// If the other phone saved in between, start over with its version.
let queue = Promise.resolve(), retryTimer = null;
function flush(tokenReady = getToken(false)) {
  tokenReady.catch(() => {}); // handled inside run
  const run = async () => {
    if (!state.pending.length || !state.fileId) return;
    state.saving = true; savingUI();
    try {
      await tokenReady;
      for (let attempt = 0; ; attempt++) {
        const jobs = [...state.pending];
        if (!jobs.length) break;
        const { meta, data } = await readFile(state.fileId);
        const d = normalize(data);
        const bad = [];
        for (const job of jobs) {
          const before = JSON.stringify(d);
          try { runJob(job, d); } catch (e) { bad.push([job, e]); Object.assign(d, JSON.parse(before)); }
        }
        const latest = (await fileMeta(state.fileId)).version;
        if (latest !== meta.version) { if (attempt < 5) continue; throw new Error('The other phone kept saving at the same moment.'); }
        const v = await writeFile(state.fileId, d);
        state.pending = state.pending.filter(j => !jobs.includes(j)); savePending();
        bad.forEach(([, e]) => toast(`Couldn't save a change: ${friendlyError(e)}`, true));
        state.saving = false; setSync('ok'); useData(d, v);
        if (!state.pending.length) break; // more were added while writing: loop again
      }
    } catch (e) {
      if (e.needsTap) setSync('signedout');
      else if (/connection/i.test(e.message)) setSync('offline');
      else { setSync('ok'); toast(`Not saved yet: ${friendlyError(e)}`, true); }
      clearTimeout(retryTimer);
      if (!e.needsTap) retryTimer = setTimeout(() => flush(), 20000);
    } finally { state.saving = false; savingUI(); }
  };
  const p = queue.then(run, run);
  queue = p.catch(() => {});
  return p;
}
// Background-only change (no tap): e.g. posting due recurring bills.
function mutate(fn) {
  const run = async () => {
    for (let attempt = 0; attempt < 4; attempt++) {
      const { meta, data } = await readFile(state.fileId);
      const d = normalize(data);
      const result = fn(d);
      const latest = (await fileMeta(state.fileId)).version;
      if (latest !== meta.version) continue;
      const v = await writeFile(state.fileId, d);
      useData(d, v); setSync('ok');
      return result;
    }
    throw new Error('The other phone was saving at the same moment. Try again.');
  };
  const p = queue.then(run, run);
  queue = p.catch(() => {});
  return p;
}
window.addEventListener('online', () => flush());

// ---------- Sync status / background refresh ----------
function setSync(s) { state.sync = s; savingUI(); }
async function refresh({ post = false } = {}) {
  if (!state.fileId) return;
  try {
    if (!tokenValid()) throw needsTap();
    if (post) {
      const probe = normalize(JSON.parse(JSON.stringify(state.data)));
      if (ops.postDue(probe, todayISO()) > 0) await mutate(d => ops.postDue(d, todayISO()));
    }
    if (state.pending.length) { await flush(); if (state.pending.length) return; }
    const v = (await fileMeta(state.fileId)).version;
    if (v !== state.version) await loadData(); else setSync('ok');
  } catch (e) {
    if (e.needsTap) setSync('signedout');
    else if (/connection/i.test(e.message)) setSync('offline');
    else toast(friendlyError(e), true);
  }
}
let pollTimer = null;
function startPolling() {
  clearInterval(pollTimer);
  pollTimer = setInterval(() => { if (document.visibilityState === 'visible' && tokenValid()) refresh(); }, 45000);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') refresh({ post: true }); });
}

// =====================================================================
// Start-up screens
// =====================================================================
// ---------- Settings pop-up (opens under the gear, like Lyric Buddy) ----------
function toggleSettings(open) {
  const pop = $('#setpop'); if (!pop) return;
  open = open ?? !pop.open;
  if (open === pop.open) return;
  if (open) { renderThemes(); pop.show(); pop.scrollTop = 0; } else pop.close();
  $('.topbar .gear')?.classList.toggle('on', open);
  $('.topbar .gear')?.setAttribute('aria-expanded', String(open));
}
function show(id) { for (const s of ['gate', 'onboard', 'who', 'notice', 'app']) $('#' + s).hidden = s !== id; }
function notice(text) { $('#noticeText').textContent = text; show('notice'); }
const isWide = () => matchMedia('(min-width: 720px)').matches;
let lastView = 'home';
let textMeasure = null;
function go(v) {
  // The gear opens a small pop-up instead of a screen (pressing it again closes it)
  if (v === 'settings') return toggleSettings();
  toggleSettings(false);
  const cur = document.body.dataset.view;
  if (cur) lastView = cur;
  if (v === 'entries' && isWide()) v = 'home';
  if (v === 'data') requestAnimationFrame(renderCharts);
  document.body.dataset.view = v;
  $$('[data-go]').forEach(b => b.classList.toggle('on', b.dataset.go === v));
  window.scrollTo({ top: 0 });
}

async function waitFor(test, ms = 10000) {
  const t0 = Date.now();
  while (!test()) { if (Date.now() - t0 > ms) return false; await new Promise(r => setTimeout(r, 100)); }
  return true;
}

async function boot() {
  wireUI();
  // Needed for Chrome's "Install app" (and lets the app open with weak signal).
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
  if (!CFG.googleClientId || /YOUR_/.test(CFG.googleClientId + CFG.googleApiKey + CFG.googleProjectNumber)) {
    return notice('Setup isn\'t finished: config.js still needs your Google Client ID, API key and project number.');
  }
  // Show the last saved copy right away, if this phone has one.
  const cache = store.get(LS.cache);
  state.email = (store.get(LS.email) || '').toLowerCase();
  if (cache?.data && cache.fileId === store.get(LS.file)) {
    state.fileId = cache.fileId; state.version = cache.version;
    useData(normalize(cache.data));
    if (state.me) { show('app'); go('home'); }
  }
  if (!(await waitFor(() => window.google?.accounts?.oauth2))) {
    if (state.me) { setSync('offline'); return; }
    return notice('Couldn\'t load Google sign-in. Check your connection and reopen the app.');
  }
  initAuth();
  startPolling();
  if (tokenValid()) { try { await connect(); } catch (e) { handleBootError(e); } }
  else if (state.me) setSync('signedout');
  else show('gate');
}
function handleBootError(e) {
  if (e.needsTap) { if (state.me) setSync('signedout'); else show('gate'); return; }
  if (e.notFound) { store.del(LS.file); store.del(LS.cache); state.fileId = null; }
  if (state.me && !e.notFound) { toast(friendlyError(e), true); return; }
  if (e.notFound) { show('onboard'); toast(friendlyError(e), true); return; }
  notice(friendlyError(e));
}

// Signs in (if needed), finds the file, works out who you are.
async function connect() {
  const me = await aboutMe();
  state.email = me.emailAddress.toLowerCase(); store.set(LS.email, state.email);
  if (!state.fileId) state.fileId = store.get(LS.file);
  if (!state.fileId) { const f = await findFiles(); if (f.length) state.fileId = f[0].id; }
  if (!state.fileId) { show('onboard'); return; }
  store.set(LS.file, state.fileId);
  await loadData();
  if (state.pending.length) flush();
  if (!state.me) return showWho();
  show('app'); go(document.body.dataset.view || 'home');
  refresh({ post: true });
}
async function continueWithGoogle(btn) {
  const tok = getToken(true); // must start inside the tap
  if (btn) { btn.disabled = true; btn.textContent = 'Connecting…'; }
  try { await tok; await connect(); }
  catch (e) { if (e.needsTap || /sign-in/i.test(e.message)) { toast(friendlyError(e), true); return; } handleBootError(e); }
  finally { if (btn) { btn.disabled = false; btn.textContent = 'Continue with Google'; } }
}
async function createNewFile(btn) {
  const tok = getToken(true);
  const email = $('#shareEmail').value.trim();
  if (email && !/^\S+@\S+\.\S+$/.test(email)) return toast('That email doesn\'t look right.', true);
  const income = parseMoney($('#setIncome').value);
  const myName = $('#setMyName').value.trim().replace(/\s+/g, ' '), mc = Number($('#setMyDay').value);
  const otherName = $('#setOtherName').value.trim().replace(/\s+/g, ' '), tc = Number($('#setOtherDay').value);
  if (!myName) return toast('Enter your name.', true);
  if (!(mc >= 1 && mc <= 31)) return toast('Your closing day must be 1–31.', true);
  if (otherName && !(tc >= 1 && tc <= 31)) return toast('Their closing day must be 1–31.', true);
  if (otherName && otherName.toLowerCase() === myName.toLowerCase()) return toast('Use two different names.', true);
  if ([myName, otherName].some(n => n && n.toLowerCase() === JOINT.toLowerCase())) return toast(`"${JOINT}" is the shared account; pick another name.`, true);
  if (!Number.isFinite(income) || income < 0) return toast('Enter the joint contribution per cycle.', true);
  const settings = { cycle_income: income, cycle_start_day: mc >= 28 ? 1 : mc + 1 };
  const starters = [{ name: myName, email: state.email || '', closing_day: mc, color: PALETTE[0] }];
  if (otherName) starters.push({ name: otherName, email: '', closing_day: tc, color: PALETTE[1] });
  btn.disabled = true; btn.textContent = 'Creating…';
  try {
    await tok;
    const id = await createDriveFile({ name: FILE_NAME, mimeType: 'application/json', description: 'Data for the Budget Pal app. Don\'t edit by hand.' },
      JSON.stringify(newFileData(settings, starters)), 'application/json');
    state.fileId = id; store.set(LS.file, id);
    if (email) { try { await shareFile(id, email); toast(`Shared with ${email}`); } catch (e) { toast('Created the file, but sharing failed: ' + friendlyError(e), true); } }
    await connect();
  } catch (e) { toast(friendlyError(e), true); }
  finally { btn.disabled = false; btn.textContent = 'Start a new Budget Pal file'; }
}
// ---------- Which data file this phone uses (Settings › Your data) ----------
async function renderFileInfo() {
  if (!state.fileId) return;
  $('#fileOpen').href = `https://drive.google.com/file/d/${encodeURIComponent(state.fileId)}/view`;
  try {
    const m = await (await gfetch(`${DRIVE}/files/${state.fileId}?fields=name,modifiedTime,owners(emailAddress,displayName)&supportsAllDrives=true`)).json();
    const owner = m.owners?.[0], mine = owner?.emailAddress?.toLowerCase() === state.email;
    if (m.name) { state.fileName = m.name; $('#fileNameShown').textContent = m.name; }
    const when = new Date(m.modifiedTime);
    const saved = isNaN(when) ? '' : ` · last saved ${when.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}, ${when.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}`;
    $('#fileInfo').textContent = `${mine ? 'Yours' : `Shared by ${owner?.displayName || owner?.emailAddress || 'someone'}`}${saved}`;
  } catch { $('#fileInfo').textContent = 'Couldn\'t reach Drive just now.'; }
}
async function switchDataFile() {
  if (state.pending.length) return toast('Wait for your changes to finish saving first.', true);
  if (!(await confirmBox('Switch data file?', 'Pick another Budget Pal file from Drive. This phone will use that one from now on. The current file isn\'t changed or deleted.', 'Choose file'))) return;
  try {
    const id = await pickSharedFile();
    if (!id) return;
    if (id === state.fileId) return toast('That\'s the file you\'re already using.');
    state.fileId = id; store.set(LS.file, id); store.del(LS.cache);
    state.me = null; state.version = null;
    await connect();
    if (state.me) { toggleSettings(true); toast('Switched data file'); }
  } catch (e) { toast(friendlyError(e), true); }
}
async function openShared(btn) {
  btn.disabled = true;
  try {
    const id = await pickSharedFile();
    if (!id) return;
    state.fileId = id; store.set(LS.file, id);
    await connect();
  } catch (e) { toast(friendlyError(e), true); }
  finally { btn.disabled = false; }
}
function showWho() {
  const d = state.data;
  $('#whoEmail').textContent = state.email;
  $('#whoButtons').innerHTML = names().map(n => {
    const taken = personByName(n).email && personByName(n).email !== state.email;
    return `<button class="btn ${taken ? '' : 'primary'}" data-claim="${n}" ${taken ? 'disabled' : ''}>I'm ${n}${taken ? ' (taken)' : ''}</button>`;
  }).join('');
  show('who');
}
async function claim(name) {
  if (act('claimPerson', name, state.email)) {
    state.me = name; derive(); show('app'); go('home'); refresh({ post: true });
  }
}
function signOutDevice() {
  const t = store.get(LS.token);
  try { if (t?.access) google.accounts.oauth2.revoke(t.access, () => {}); } catch {}
  for (const k of Object.values(LS)) store.del(k);
  location.reload();
}

// ---------- Render ----------
function render() {
  if (!state.data) return;
  renderCycleNav(); renderReminders(); renderOwed(); renderSummary(); renderBiggest(); renderCats();
  renderEntries(); renderTransfers(); renderRecurring(); renderSettings(); renderContributions();
  if ($('#calcDialog')?.open) renderCalcHist();
  if (document.body.dataset.view === 'data') renderCharts();
}

// Small screens / big text: switch the dates to a short form (11/23–12/22) instead of cutting them off.
function fitCycleLabel() {
  const btn = $('#cycleLabel'); if (!btn?.dataset.full) return;
  btn.textContent = btn.dataset.full;
  if (btn.scrollWidth > btn.clientWidth + 1) btn.textContent = btn.dataset.short;
}
if (window.ResizeObserver) new ResizeObserver(() => fitCycleLabel()).observe(document.querySelector('.topbar') || document.body);
window.addEventListener('resize', () => fitCycleLabel());
function renderCycleNav() {
  const cs = state.cycleStart, ce = cycleEnd(cs);
  const current = cs === cycleStartFor(todayISO());
  const thisYear = parts(cs)[0] === parts(ce)[0] && parts(ce)[0] === new Date().getFullYear();
  const label = `${fmtDate(cs)} – ${fmtDate(ce, thisYear ? undefined : { month: 'short', day: 'numeric', year: 'numeric' })}`;
  const btn = $('#cycleLabel'); btn.textContent = label; btn.classList.toggle('past', !current);
  btn.dataset.full = label;
  btn.dataset.short = `${fmtDate(cs, { month: 'numeric', day: 'numeric' })}–${fmtDate(ce, { month: 'numeric', day: 'numeric' })}`;
  fitCycleLabel();
  btn.title = current ? 'Current cycle' : 'Tap to jump to the current cycle';
  $('#cycleRange').textContent = current ? `${daysBetween(todayISO(), ce)} days left` : label;
  $('#cycleTitle').textContent = current ? 'This cycle' : (ce < todayISO() ? 'Past cycle' : 'Next cycle');
}

function owedFor(person) { return state.open.filter(p => p.payer === person); }
function closingDay(person) { return personByName(person)?.closing_day || 28; }

// Alerts at the top of Overview: one compact line each, worst first. With more than one,
// they fold into a single bar ("3 alerts") that opens to show them all.
function renderReminders() {
  const today = todayISO(); const items = [];
  if (state.cycleStart === cycleStartFor(today)) {
    const sts = Object.keys(limits()).map(c => limitStatus(c)).sort((a, b) => b.spent / b.limit - a.spent / a.limit);
    for (const st of sts.filter(x => x.level === 'over'))
      items.push({ lvl: 'over', html: `<b>${esc(st.cat)}:</b> ${pctOf(st.spent, st.limit)}% of ${usd0.format(st.limit)} · ${money(st.spent - st.limit)} over` });
  }
  for (const person of names()) {
    const amt = sum(owedFor(person)); if (amt <= 0) continue;
    const close = nextClosing(closingDay(person), today); const days = daysBetween(today, close);
    if (days <= state.settings.reminder_days) {
      const when = days === 0 ? 'today' : days === 1 ? 'tomorrow' : `by ${fmtDate(close)} (${days}d)`;
      items.push({ lvl: 'due', html: `<b>${esc(person)}:</b> transfer ${money(amt)} ${when}` });
    }
  }
  if (state.cycleStart === cycleStartFor(today)) {
    const sts = Object.keys(limits()).map(c => limitStatus(c)).filter(x => x.level === 'near').sort((a, b) => b.spent / b.limit - a.spent / a.limit);
    for (const st of sts) items.push({ lvl: 'near', html: `<b>${esc(st.cat)}:</b> ${pctOf(st.spent, st.limit)}% of ${usd0.format(st.limit)} · ${money(st.left)} left` });
  }
  const line = it => `<li class="al ${it.lvl}"><i></i><span>${it.html}</span></li>`;
  let html = '';
  if (items.length === 1) html = `<ul class="alerts one">${line(items[0])}</ul>`;
  else if (items.length > 1) {
    const worst = items[0].lvl, open = store.get('bp_alerts_open') ? ' open' : '';
    const counts = ['over', 'due', 'near'].map(l => [l, items.filter(i => i.lvl === l).length]).filter(([, n]) => n)
      .map(([l, n]) => `${n} ${l === 'over' ? 'over' : l === 'due' ? 'transfer' + (n > 1 ? 's' : '') + ' due' : 'close'}`).join(' · ');
    html = `<details class="alerts ${worst}" id="alertsBox"${open}><summary><i></i><span>${items.length} alerts</span><span class="al-sum">${counts}</span></summary><ul>${items.map(line).join('')}</ul></details>`;
  }
  if (!state.data.purchases.length && !state.data.recurring.length)
    html += `<div class="reminder backup">No entries yet. Import your old sheet or a recurring-bills list?
      <button class="btn small" data-import>Import CSV</button></div>`;
  $('#reminders').innerHTML = html;
  $('#reminders').hidden = !html;
  $('#alertsBox')?.addEventListener('toggle', e => store.set('bp_alerts_open', e.target.open));
}

function renderOwed() {
  const owedOpen = store.get('bp_owed_open') || {}; // each person's card: collapsed (name + total) unless opened
  const today = todayISO();
  const whole = n => usd0.format(Math.round(n)); // whole dollars on screen; exact amount on hover and in the transfer dialog
  const cards = names().map(person => {
    const items = owedFor(person); const amt = sum(items);
    const close = nextClosing(closingDay(person), today); const days = daysBetween(today, close);
    const due = amt > 0 && days <= state.settings.reminder_days;
    const what = amt === 0 ? 'All paid back' : amt < 0 ? 'Owes joint' : `${items.length} item${items.length === 1 ? '' : 's'}`;
    return `<details class="owed ${due ? 'due' : ''}" data-owed="${esc(person)}"${owedOpen[person] ? ' open' : ''}>
      <summary class="o-top"><span class="who">${dot(person)}${esc(person)}</span><span class="amt money ${amt < 0 ? 'neg' : ''}" title="${money(Math.abs(amt))}">${whole(Math.abs(amt))}</span></summary>
      <div class="meta">${what} · closes ${fmtDate(close)}${days === 0 ? ' (today)' : ` · ${days}d`}</div>
      <button class="btn small ${due ? 'primary' : ''}" data-transfer="${esc(person)}" ${amt === 0 ? 'disabled' : ''}>Record transfer</button>
    </details>`;
  });
  const joint = state.purchases.filter(p => p.payer === JOINT);
  cards.push(`<details class="owed joint" data-owed="${JOINT}"${owedOpen[JOINT] ? ' open' : ''}>
      <summary class="o-top"><span class="who">${dot(JOINT)}${JOINT}</span><span class="amt money" title="${money(sum(joint))}">${whole(sum(joint))}</span></summary>
      <div class="meta">Paid from joint · ${joint.length} entr${joint.length === 1 ? 'y' : 'ies'} this cycle</div>
    </details>`);
  $('#owed').innerHTML = cards.join('');
}

function upcomingRecurring() {
  const cs = state.cycleStart, today = todayISO();
  if (cycleEnd(cs) < today) return [];
  const posted = new Set(state.purchases.filter(p => p.recurring_id).map(p => p.recurring_id));
  return state.recurring.filter(r => r.active && !posted.has(r.id)).map(r => ({ ...r, due: recurringDue(r, cs) }))
    .filter(r => r.due > today && r.due >= r.start_date);
}

function cycleContribution() { return round2(Number(state.settings.cycle_income) + sum(state.extras)); }
function renderSummary() {
  const extra = round2(sum(state.extras));
  const income = cycleContribution();
  const spent = sum(state.purchases);
  const up = upcomingRecurring(); const upAmt = sum(up);
  const left = round2(income - spent);
  const projected = round2(left - upAmt);
  const pct = x => Math.max(0, Math.min(100, (x / Math.max(income, spent + upAmt, 1)) * 100));
  const over = spent > income;
  const byPayer = payers().map(p => `<span>${dot(p)}${esc(p)} ${usd0.format(sum(state.purchases.filter(x => x.payer === p)))}</span>`).join('');
  $('#summary').innerHTML = `
    <div class="sum-grid">
      <div><div class="k">Spent</div><div class="v money">${usd0.format(spent)}</div></div>
      <div><div class="k">Contribution</div><div class="v money">${usd0.format(income)}</div>${extra ? `<div class="x muted small">incl. ${usd0.format(extra)} extra</div>` : ''}</div>
      <div><div class="k">Left to save</div><div class="v money ${left < 0 ? 'neg' : ''}">${usd0.format(left)}</div></div>
    </div>
    <div class="bar">
      <i class="${over ? 'over' : 'spent'}" style="width:${pct(spent)}%"></i>
      <i class="upcoming" style="width:${pct(upAmt)}%"></i>
    </div>
    ${up.length ? `<div class="sum-note">${up.length} bill${up.length === 1 ? '' : 's'} still to come (${money(upAmt)}). Projected left to save: <b class="${projected < 0 ? 'neg' : ''}">${money(projected)}</b></div>` : ''}
    <div class="by-payer">${byPayer}</div>`;
}

function renderBiggest() {
  const total = sum(state.purchases.filter(p => p.amount > 0));
  const top = state.purchases.filter(p => p.amount > 0).sort((a, b) => b.amount - a.amount).slice(0, 6);
  $('#biggest').innerHTML = top.length ? top.map(p => `<li>
      <div><div>${esc(p.description)}</div><div class="d">${fmtDate(p.purchase_date)} · ${esc(p.category)}</div></div>
      <div class="money">${money(p.amount)}</div>
      <div class="pct">${total ? ((p.amount / total) * 100).toFixed(1) : 0}%</div></li>`).join('')
    : '<li class="empty">Nothing yet this cycle.</li>';
}

// ---------- Data view: five ways to look at the numbers ----------
// Categorical colours: a colour-blind-checked set (light and dark steps), assigned to categories in a
// fixed order by name so a category keeps its colour between charts. People keep their own colours.
const SERIES = { light: ['#257de0', '#f47230', '#00b894', '#f2a600', '#ee7fac', '#008a17', '#6a4ce2', '#ec4647'],
                 dark:  ['#338ced', '#e76624', '#00a888', '#d28e05', '#e24d8b', '#0aac23', '#9887ef', '#eb6263'] };
const OTHER = { light: '#9aa0a6', dark: '#6b7075' };
const CHARTS = [['pie', 'Pie'], ['bars3d', '3D bars'], ['trend', 'Trend'], ['pace', 'Daily pace'], ['who', 'Who paid']];
function isDarkSurface() {
  const c = getComputedStyle(document.querySelector('.card') || document.body).backgroundColor.match(/[\d.]+/g) || [255, 255, 255];
  const [r, g, b] = c.map(Number); return (0.2126 * r + 0.7152 * g + 0.0722 * b) < 128;
}
const prevCycle = cs => cycleStartFor(addDays(cs, -1));
function lastCycles(n) { const out = [state.cycleStart]; while (out.length < n) out.unshift(prevCycle(out[0])); return out; }
const inCycle = (cs, p) => p.purchase_date >= cs && p.purchase_date <= cycleEnd(cs);
const shortMonth = cs => fmtDate(cycleEnd(cs), { month: 'short' }); // a cycle is named after the month it ends in
// Category totals for the viewed cycle: the 7 biggest, then everything else as "Other".
function catSlices() {
  const t = new Map();
  for (const p of state.purchases) t.set(p.category, round2((t.get(p.category) || 0) + Number(p.amount)));
  const rows = [...t].filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]);
  const top = rows.slice(0, 7), rest = rows.slice(7);
  const pal = SERIES[isDarkSurface() ? 'dark' : 'light'];
  const order = [...top].map(r => r[0]).sort(byName); // colour by name order: stable, not by rank
  const out = top.map(([c, v]) => ({ label: c, value: v, color: pal[order.indexOf(c)] }));
  if (rest.length) out.push({ label: `Other (${rest.length})`, value: round2(rest.reduce((x, r) => x + r[1], 0)), color: OTHER[isDarkSurface() ? 'dark' : 'light'], other: true });
  return out;
}
const svgEl = (w, h, body, label) => `<svg viewBox="0 0 ${w} ${h}" class="chart-svg" role="img" aria-label="${esc(label)}">${body}</svg>`;
const tip = t => ` data-tip="${esc(t)}"`;
const niceMax = v => { if (v <= 0) return 100; const m = 10 ** Math.floor(Math.log10(v)); return [1, 1.2, 1.6, 2, 2.4, 3, 4, 6, 8, 10].map(k => k * m).find(x => x >= v * 1.04) || 10 * m; };
function axisY(max, top, bottom, left, right, steps = 4) {
  let g = '';
  for (let i = 0; i <= steps; i++) {
    const v = (max / steps) * i, y = bottom - ((bottom - top) * i) / steps;
    g += `<line x1="${left}" x2="${right}" y1="${y}" y2="${y}" class="grid"/><text x="${left - 6}" y="${y + 3.5}" class="tick" text-anchor="end">${v >= 1000 ? '$' + (v / 1000).toFixed(v % 1000 ? 1 : 0) + 'k' : usd0.format(v)}</text>`;
  }
  return g;
}

function chartPie() {
  const sl = catSlices(), total = round2(sl.reduce((t, x) => t + x.value, 0));
  if (!sl.length) return { svg: '', note: 'Nothing spent this cycle yet.', table: [] };
  const R = 92, r = 58, cx = 110, cy = 110; let a = -Math.PI / 2, paths = '';
  for (const x of sl) {
    const ang = (x.value / total) * Math.PI * 2, a2 = a + ang - (sl.length > 1 ? 0.012 : 0); // small gap between slices
    const large = ang > Math.PI ? 1 : 0, P = (rad, an) => `${cx + rad * Math.cos(an)},${cy + rad * Math.sin(an)}`;
    paths += sl.length === 1 ? `<circle cx="${cx}" cy="${cy}" r="${(R + r) / 2}" fill="none" stroke="${x.color}" stroke-width="${R - r}"${tip(`${x.label}: ${money(x.value)} (100%)`)}/>`
      : `<path d="M${P(R, a)} A${R},${R} 0 ${large} 1 ${P(R, a2)} L${P(r, a2)} A${r},${r} 0 ${large} 0 ${P(r, a)}Z" fill="${x.color}"${tip(`${x.label}: ${money(x.value)} (${Math.round((x.value / total) * 100)}%)`)}/>`;
    a += ang;
  }
  const centre = `<text x="${cx}" y="${cy - 2}" text-anchor="middle" class="c-big">${usd0.format(total)}</text><text x="${cx}" y="${cy + 16}" text-anchor="middle" class="tick">spent</text>`;
  const legend = sl.map(x => `<li><i style="background:${x.color}"></i><span class="lg-name">${esc(x.label)}</span><span class="money">${usd0.format(x.value)}</span><span class="lg-pct">${Math.round((x.value / total) * 100)}%</span></li>`).join('');
  return { svg: `<div class="pie-wrap">${svgEl(220, 220, paths + centre, 'Spending by category')}<ul class="legend">${legend}</ul></div>`,
    note: 'Share of this cycle\'s spending by category. Refunds are taken off.', table: [['Category', 'Spent', 'Share'], ...sl.map(x => [x.label, money(x.value), Math.round((x.value / total) * 100) + '%'])] };
}

function chartBars3d() {
  const sl = catSlices().slice(0, 8);
  if (!sl.length) return { svg: '', note: 'Nothing spent this cycle yet.', table: [] };
  const W = 360, H = 250, left = 44, right = W - 14, top = 22, base = 186, dx = 9, dy = 6;
  const max = niceMax(Math.max(...sl.map(x => x.value)));
  const slot = (right - left - dx) / sl.length, bw = Math.min(30, slot * 0.58);
  let g = axisY(max, top, base, left, right);
  const shade = (hex, f) => `color-mix(in srgb, ${hex} ${Math.round(f * 100)}%, black)`;
  sl.forEach((x, i) => {
    const h = Math.max(2, ((base - top) * x.value) / max), x0 = left + slot * i + (slot - bw) / 2, y0 = base - h, t = tip(`${x.label}: ${money(x.value)}`);
    g += `<g${t} class="bar3d">
      <polygon points="${x0 + bw},${y0} ${x0 + bw + dx},${y0 - dy} ${x0 + bw + dx},${base - dy} ${x0 + bw},${base}" fill="${shade(x.color, 0.7)}"/>
      <polygon points="${x0},${y0} ${x0 + dx},${y0 - dy} ${x0 + bw + dx},${y0 - dy} ${x0 + bw},${y0}" fill="color-mix(in srgb, ${x.color} 70%, white)"/>
      <rect x="${x0}" y="${y0}" width="${bw}" height="${h}" fill="${x.color}"/>
      <rect x="${x0 - 4}" y="${top - 10}" width="${bw + dx + 8}" height="${base - top + 70}" fill="transparent"/></g>
      <text x="${x0 + bw / 2 + dx / 2}" y="${y0 - dy - 5}" text-anchor="middle" class="val">${usd0.format(x.value)}</text>
      <text transform="translate(${x0 + bw / 2},${base + 12}) rotate(-35)" text-anchor="end" class="tick">${esc(x.label.length > 14 ? x.label.slice(0, 13) + '…' : x.label)}</text>`;
  });
  return { svg: svgEl(W, H, g, 'Spending by category, 3D bars'), note: 'Biggest categories this cycle. Tap a bar for the exact amount.',
    table: [['Category', 'Spent'], ...sl.map(x => [x.label, money(x.value)])] };
}

function chartTrend() {
  const cycles = lastCycles(6), d = state.data;
  const spent = cycles.map(cs => round2(d.purchases.filter(p => inCycle(cs, p)).reduce((t, p) => t + Number(p.amount), 0)));
  const contrib = cycles.map(cs => round2(Number(state.settings.cycle_income) + d.contributions.filter(c => c.date >= cs && c.date <= cycleEnd(cs)).reduce((t, c) => t + c.amount, 0)));
  const W = 360, H = 230, left = 46, right = W - 84, top = 18, base = 190;
  const max = niceMax(Math.max(...spent, ...contrib, 1));
  const X = i => left + ((right - left) * i) / (cycles.length - 1), Y = v => base - ((base - top) * v) / max;
  const pal = SERIES[isDarkSurface() ? 'dark' : 'light'];
  let g = axisY(max, top, base, left, right);
  g += cycles.map((cs, i) => `<text x="${X(i)}" y="${base + 16}" text-anchor="middle" class="tick">${shortMonth(cs)}</text>`).join('');
  g += `<polyline points="${contrib.map((v, i) => `${X(i)},${Y(v)}`).join(' ')}" class="ln dashed" stroke="currentColor"/>`;
  g += `<polyline points="${spent.map((v, i) => `${X(i)},${Y(v)}`).join(' ')}" class="ln" stroke="${pal[0]}"/>`;
  g += spent.map((v, i) => `<circle cx="${X(i)}" cy="${Y(v)}" r="4.5" fill="${pal[0]}" class="pt"/><circle cx="${X(i)}" cy="${Y(v)}" r="16" fill="transparent"${tip(`${shortMonth(cycles[i])}: spent ${money(v)} of ${money(contrib[i])}`)}/>`).join('');
  g += `<text x="${right + 6}" y="${Y(spent.at(-1)) + 4}" class="lbl" fill="${pal[0]}">Spent</text><text x="${right + 6}" y="${Y(contrib.at(-1)) + 4}" class="lbl muted-fill">Contribution</text>`;
  return { svg: svgEl(W, H, g, 'Spending per cycle'), note: 'Total spent in each of the last 6 cycles, against what went into joint (dashed).',
    table: [['Cycle', 'Spent', 'Contribution'], ...cycles.map((cs, i) => [`${fmtDate(cs)} – ${fmtDate(cycleEnd(cs))}`, money(spent[i]), money(contrib[i])])] };
}

function chartPace() {
  const cs = state.cycleStart, ce = cycleEnd(cs), days = daysBetween(cs, ce) + 1, today = todayISO();
  const lastDay = today < cs ? -1 : today > ce ? days - 1 : daysBetween(cs, today);
  const byDay = new Array(days).fill(0);
  for (const p of state.purchases) { const i = daysBetween(cs, p.purchase_date); if (i >= 0 && i < days) byDay[i] += Number(p.amount); }
  let run = 0; const cum = byDay.map(v => (run = round2(run + v)));
  const goal = cycleContribution();
  const W = 360, H = 230, left = 46, right = W - 14, top = 18, base = 190;
  const max = niceMax(Math.max(goal, ...cum, 1));
  const X = i => left + ((right - left) * i) / (days - 1), Y = v => base - ((base - top) * v) / max;
  const pal = SERIES[isDarkSurface() ? 'dark' : 'light'];
  let g = axisY(max, top, base, left, right);
  [0, Math.floor(days / 3), Math.floor((2 * days) / 3), days - 1].forEach(i => { g += `<text x="${X(i)}" y="${base + 16}" text-anchor="middle" class="tick">${fmtDate(addDays(cs, i))}</text>`; });
  g += `<line x1="${X(0)}" y1="${Y(0)}" x2="${X(days - 1)}" y2="${Y(goal)}" class="ln dashed" stroke="currentColor"/>`;
  if (lastDay >= 0) {
    const pts = cum.slice(0, lastDay + 1).map((v, i) => `${X(i)},${Y(v)}`);
    g += `<polygon points="${X(0)},${base} ${pts.join(' ')} ${X(lastDay)},${base}" fill="${pal[0]}" opacity=".14"/><polyline points="${pts.join(' ')}" class="ln" stroke="${pal[0]}"/>`;
    g += `<circle cx="${X(lastDay)}" cy="${Y(cum[lastDay])}" r="5" fill="${pal[0]}" class="pt"/>`;
    const even = round2((goal * (lastDay + 1)) / days), diff = round2(cum[lastDay] - even);
    g += cum.slice(0, lastDay + 1).map((v, i) => `<rect x="${X(i) - (right - left) / days / 2}" y="${top}" width="${(right - left) / days}" height="${base - top}" fill="transparent"${tip(`${fmtDate(addDays(cs, i))}: ${money(v)} so far${byDay[i] ? ` (${money(byDay[i])} that day)` : ''}`)}/>`).join('');
    var summary = diff > 0 ? `${money(diff)} ahead of an even pace` : `${money(-diff)} under an even pace`;
  }
  return { svg: svgEl(W, H, g, 'Spending through the cycle'), note: `Running total through the cycle; the dashed line spends ${money(goal)} evenly.${typeof summary === 'string' ? ' Right now: ' + summary + '.' : ''}`,
    table: [['Day', 'That day', 'Running total'], ...cum.slice(0, Math.max(0, lastDay + 1)).map((v, i) => [fmtDate(addDays(cs, i)), money(byDay[i]), money(v)])] };
}

function chartWho() {
  const cycles = lastCycles(6), who = payers(), d = state.data;
  const rows = cycles.map(cs => who.map(w => round2(d.purchases.filter(p => p.payer === w && inCycle(cs, p)).reduce((t, p) => t + Number(p.amount), 0))));
  const W = 360, H = 240, left = 46, right = W - 14, top = 14, base = 186;
  const max = niceMax(Math.max(...rows.map(r => r.reduce((a, b) => a + Math.max(0, b), 0)), 1));
  const slot = (right - left) / cycles.length, bw = Math.min(34, slot * 0.6);
  let g = axisY(max, top, base, left, right);
  rows.forEach((r, i) => {
    let y = base; const x0 = left + slot * i + (slot - bw) / 2;
    r.forEach((v, j) => {
      if (v <= 0) return;
      const h = ((base - top) * v) / max, gap = y < base ? 2 : 0;
      g += `<rect x="${x0}" y="${y - h + gap}" width="${bw}" height="${Math.max(1, h - gap)}" fill="${colorOf(who[j])}" rx="${y === base ? 0 : 0}"${tip(`${shortMonth(cycles[i])} · ${who[j]}: ${money(v)}`)}/>`;
      y -= h;
    });
    g += `<text x="${x0 + bw / 2}" y="${base + 16}" text-anchor="middle" class="tick">${shortMonth(cycles[i])}</text>`;
  });
  const legend = who.map(w => `<li><i style="background:${colorOf(w)}"></i><span class="lg-name">${esc(w)}</span></li>`).join('');
  return { svg: `<ul class="legend row">${legend}</ul>` + svgEl(W, H, g, 'Who paid, per cycle'), note: 'How each cycle\'s spending splits between who paid. Tap a block for the amount.',
    table: [['Cycle', ...who], ...cycles.map((cs, i) => [shortMonth(cs), ...rows[i].map(v => money(v))])] };
}

function renderCharts() {
  const box = $('#chartBox'); if (!box || !state.data) return;
  const kind = store.get('bp_chart') || 'pie';
  $('#chartPick').innerHTML = CHARTS.map(([k, l]) => `<button type="button" class="${k === kind ? 'on' : ''}" data-chart="${k}" aria-pressed="${k === kind}">${l}</button>`).join('');
  const c = { pie: chartPie, bars3d: chartBars3d, trend: chartTrend, pace: chartPace, who: chartWho }[kind]();
  const cyc = `${fmtDate(state.cycleStart)} – ${fmtDate(cycleEnd(state.cycleStart))}`;
  $('#chartTitle').textContent = { pie: 'Where it went', bars3d: 'Biggest categories', trend: 'Spending per cycle', pace: 'Pace this cycle', who: 'Who paid' }[kind];
  $('#chartSub').textContent = kind === 'trend' || kind === 'who' ? `6 cycles to ${fmtDate(cycleEnd(state.cycleStart))}` : cyc;
  box.innerHTML = c.svg || `<div class="empty">${esc(c.note)}</div>`;
  $('#chartNote').textContent = c.svg ? c.note : '';
  const showTable = !!store.get('bp_chart_table');
  $('#chartTableBtn').textContent = showTable ? 'Hide table' : 'Show as table';
  $('#chartTable').hidden = !showTable || !c.table.length;
  $('#chartTable').innerHTML = c.table.length ? `<table><thead><tr>${c.table[0].map(h => `<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${c.table.slice(1).map(r => `<tr>${r.map(v => `<td>${esc(String(v))}</td>`).join('')}</tr>`).join('')}</tbody></table>` : '';
}
function chartTip(e) {
  const t = e.target.closest?.('[data-tip]'), tipEl = $('#chartTip');
  if (!t) { tipEl.hidden = true; return; }
  const wrap = $('#chartCard').getBoundingClientRect(), r = t.getBoundingClientRect();
  tipEl.textContent = t.dataset.tip; tipEl.hidden = false;
  const scale = wrap.width / ($('#chartCard').offsetWidth || wrap.width);
  const x = (r.left + r.width / 2 - wrap.left) / scale, y = (r.top - wrap.top) / scale;
  tipEl.style.left = Math.max(8, Math.min(x - tipEl.offsetWidth / 2, $('#chartCard').offsetWidth - tipEl.offsetWidth - 8)) + 'px';
  tipEl.style.top = Math.max(4, y - tipEl.offsetHeight - 8) + 'px';
}

// ---------- Extra contributions (Manage) ----------
function renderContributions() {
  const base = Number(state.settings.cycle_income) || 0, extra = round2(sum(state.extras));
  const current = state.cycleStart === cycleStartFor(todayISO());
  $('#contribCount').textContent = usd0.format(base + extra) + (current ? ' this cycle' : ` · ${fmtDate(state.cycleStart)} cycle`);
  $('#contribList').innerHTML = `<div class="contrib-row base"><span class="grow">Usual contribution <span class="muted small">(Budget cycle)</span></span><span class="money">${money(base)}</span></div>`
    + state.extras.map(c => `<div class="contrib-row"><span class="grow">${esc(c.note || 'Extra contribution')}<span class="muted small"> · ${fmtDate(c.date)}${c.created_by ? ' · ' + esc(c.created_by) : ''}</span></span>
        <span class="money">+${money(c.amount)}</span><button type="button" class="icon-btn small" data-delcontrib="${c.id}" aria-label="Remove ${esc(c.note || 'contribution')}">✕</button></div>`).join('')
    + (state.extras.length ? `<div class="contrib-row total"><span class="grow">Total</span><span class="money">${money(base + extra)}</span></div>` : '');
  const d = $('#cDate');
  if (!d.dataset.touched) d.value = current ? todayISO() : state.cycleStart;
  d.min = state.cycleStart; d.max = cycleEnd(state.cycleStart);
}

// ---------- Category limits ----------
const NEAR = 0.8; // "getting close" from 80% of the limit
const limits = () => state.settings.limits || {};
// Spending in a category for the cycle starting cs (refunds count against it). skipId leaves out the entry being edited.
function catSpentIn(cat, cs, skipId = null) {
  const ce = cycleEnd(cs);
  return round2(state.data.purchases.filter(p => p.category === cat && p.id !== skipId && p.purchase_date >= cs && p.purchase_date <= ce)
    .reduce((t, p) => t + Number(p.amount), 0));
}
// Where a category stands this cycle: spent, bills still to come, and ok / near / over.
function limitStatus(cat, cs = state.cycleStart) {
  const limit = Number(limits()[cat]) || 0;
  const spent = catSpentIn(cat, cs);
  const coming = cs === state.cycleStart ? round2(sum(upcomingRecurring().filter(r => r.category === cat))) : 0;
  const igv = (state.settings.limit_ignored || {})[cat];
  const ignored = !!limit && (igv === cs || igv === 'forever');
  const ignoredForever = !!limit && igv === 'forever';
  const level = !limit ? 'none' : ignored ? 'ignored' : spent > limit ? 'over' : spent >= limit * NEAR ? 'near' : spent + coming > limit ? 'expected' : 'ok';
  return { cat, limit, spent, coming, level, ignored, ignoredForever, left: round2(limit - spent) };
}
const pctOf = (x, limit) => Math.round((x / limit) * 100);

function renderLimits() {
  const box = $('#limitList'); if (!box) return;
  const cats = [...state.settings.categories].sort(byName);
  const set = cats.filter(c => limits()[c]).length;
  $('#limitCount').textContent = set ? `${set} set` : 'none set';
  box.innerHTML = cats.map(c => {
    const st = limitStatus(c);
    const fill = st.limit ? Math.min(100, (st.spent / st.limit) * 100) : 0;
    const exp = st.limit ? Math.min(100 - fill, (st.coming / st.limit) * 100) : 0;
    const note = !st.limit ? `${money(st.spent)} this cycle` : st.ignoredForever ? `${money(st.spent)} · ignored always, no warnings` : st.ignored ? `${money(st.spent)} · ignored for this cycle, back next cycle`
      : st.level === 'over' ? `${money(st.spent)} · ${money(-st.left)} over`
      : `${money(st.spent)} · ${money(st.left)} left${st.coming ? ` · ${money(st.coming)} in bills to come` : ''}`;
    return `<div class="limit-row ${st.level}">
      <div class="lr-top"><span class="lr-name">${esc(c)}</span>
        <label class="lr-amt"><span>$</span><input data-limit="${esc(c)}" inputmode="decimal" placeholder="No limit" value="${st.limit ? st.limit : ''}" aria-label="Limit for ${esc(c)}"></label></div>
      ${st.limit ? `<div class="track"><i style="width:${fill}%"></i><b style="width:${exp}%"></b></div>` : ''}
      <div class="lr-bottom"><div class="lr-note">${note}</div>${!st.limit ? '' : st.ignored
        ? `<button type="button" class="btn small lr-ignore on" data-ignore="${esc(c)}" data-mode="off">${st.ignoredForever ? 'Ignored always · undo' : 'Ignored · undo'}</button>`
        : `<span class="lr-btns"><button type="button" class="btn small lr-ignore" data-ignore="${esc(c)}" data-mode="cycle">Ignore this cycle</button><button type="button" class="btn small lr-ignore" data-ignore="${esc(c)}" data-mode="forever">Ignore always</button></span>`}</div></div>`;
  }).join('');
}
function saveLimitInput(inp) {
  const cat = inp.dataset.limit, raw = inp.value.trim();
  const n = raw ? parseMoney(raw) : 0;
  if (raw && !(n >= 0)) { toast('Enter an amount, or leave it empty for no limit.', true); inp.value = limits()[cat] || ''; return; }
  if (round2(n) === round2(Number(limits()[cat]) || 0)) return;
  if (act('setLimit', cat, n)) toast(n ? `${cat} limit: ${money(n)} per cycle` : `${cat} limit removed`);
}

// The entry form's line under Category: how this purchase sits against the limit.
function updateLimitHint() {
  const el = $('#fLimit'); if (!el) return;
  const cat = $('#fCat').value, limit = Number(limits()[cat]) || 0;
  if (!limit) { el.hidden = true; return; }
  const date = $('#fDate').value || todayISO(), cs = cycleStartFor(date);
  { const igv = (state.settings.limit_ignored || {})[cat];
    if (igv === cs || igv === 'forever') { el.hidden = false; el.className = 'limit-hint ok'; el.textContent = `${cat}'s limit is ignored${igv === 'forever' ? '' : ' this cycle'}.`; return; } }
  const before = catSpentIn(cat, cs, state.editing?.id);
  let amt = parseMoney($('#fAmount').value) || 0; if ($('#fRefund').checked) amt = -amt;
  const after = round2(before + amt), left = round2(limit - after);
  el.hidden = false;
  el.className = 'limit-hint ' + (after > limit ? 'over' : after >= limit * NEAR ? 'near' : 'ok');
  el.textContent = after > limit
    ? (before > limit ? `${cat} is already over its ${money(limit)} limit this cycle (${money(after - limit)} over with this).` : `This puts ${cat} ${money(after - limit)} over its ${money(limit)} limit.`)
    : `${cat}: ${money(left)} left of ${money(limit)} this cycle${amt ? ' after this' : ''}.`;
}

function renderCats() {
  renderLimits();
  const totals = new Map();
  for (const p of state.purchases) totals.set(p.category, round2((totals.get(p.category) || 0) + Number(p.amount)));
  for (const c of Object.keys(limits())) if (!totals.has(c)) totals.set(c, 0); // budgets show even before any spending
  const rows = [...totals].filter(([c, v]) => v > 0 || limits()[c]).sort((a, b) => byName(a[0], b[0]));
  const max = Math.max(1, ...rows.filter(([c]) => !limits()[c]).map(r => r[1]));
  $('#cats').innerHTML = rows.length ? rows.map(([c, v]) => {
    const st = limitStatus(c);
    if (!st.limit) return `<div class="cat-row">
      <span>${esc(c)}</span><div class="track"><i style="width:${(Math.max(0, v) / max) * 100}%"></i></div>
      <span class="money">${money(v)}</span></div>`;
    const fill = Math.min(100, (Math.max(0, st.spent) / st.limit) * 100), exp = Math.min(100 - fill, (st.coming / st.limit) * 100);
    return `<div class="cat-row has-limit ${st.level}" title="${esc(c)}: ${money(st.spent)} of ${money(st.limit)}${st.coming ? `, ${money(st.coming)} in bills to come` : ''}">
      <span>${esc(c)}</span><div class="track"><i style="width:${fill}%"></i><b style="width:${exp}%"></b></div>
      <span class="money">${money(st.spent)}<small> / ${st.ignored ? 'ignored' : usd0.format(st.limit)}</small></span></div>`;
  }).join('') : '<div class="empty">Nothing yet this cycle.</div>';
}

function renderEntries() {
  const who = ['All', ...payers(), 'Owed'];
  if (!who.includes(state.filter)) state.filter = 'All';
  const opt = (v, label, cur) => `<option value="${esc(v)}"${v === cur ? ' selected' : ''}>${esc(label)}</option>`;
  $('#fWho').innerHTML = who.map(c => opt(c, c === 'All' ? 'Everyone' : c === 'Owed' ? 'Owed only' : c, state.filter)).join('');
  const cats = [...new Set([...state.settings.categories, ...state.purchases.map(p => p.category)].filter(Boolean))].sort(byName);
  if (state.cat !== 'All' && !cats.includes(state.cat)) cats.push(state.cat);
  const flag = c => { const l = limitStatus(c).level; return l === 'over' ? `${c} · over limit` : l === 'near' ? `${c} · near limit` : c; };
  $('#fCatSel').innerHTML = opt('All', 'All categories', state.cat) + cats.map(c => opt(c, flag(c), state.cat)).join('');
  const lim = state.cat !== 'All' && limitStatus(state.cat);
  $('#catLimitBar').hidden = !(lim && lim.limit);
  if (lim && lim.limit) {
    $('#catLimitBar').className = 'cat-limit-bar ' + lim.level;
    $('#catLimitBar').textContent = lim.ignored ? `${lim.cat}: ${money(lim.spent)} · limit ignored${lim.ignoredForever ? '' : ' this cycle'}` : lim.level === 'over' ? `${lim.cat}: ${money(lim.spent)} of ${money(lim.limit)} · ${money(-lim.left)} over`
      : `${lim.cat}: ${money(lim.spent)} of ${money(lim.limit)} · ${money(lim.left)} left${lim.coming ? ` · ${money(lim.coming)} in bills to come` : ''}`;
  }
  $('#fWho').classList.toggle('on', state.filter !== 'All'); $('#fCatSel').classList.toggle('on', state.cat !== 'All');
  $('#showBills').checked = state.showBills;
  const q = state.search.trim().toLowerCase();
  const match = p => (state.filter === 'All' || (state.filter === 'Owed' ? (!p.settled && p.payer !== JOINT) : p.payer === state.filter)) &&
    (state.cat === 'All' || p.category === state.cat) &&
    (!q || `${p.description} ${p.category} ${p.notes || ''}`.toLowerCase().includes(q));
  const rows = state.purchases.filter(match);
  const upcoming = state.showBills && state.filter !== 'Owed'
    ? upcomingRecurring().filter(match).map(r => ({ ...r, purchase_date: r.due, upcoming: true })) : [];
  $('#entryCount').textContent = `${rows.length} · ${money(sum(rows))}` + (upcoming.length ? ` · ${upcoming.length} upcoming` : '');
  const all = [...rows, ...upcoming].sort((a, b) => (a.purchase_date < b.purchase_date ? 1 : a.purchase_date > b.purchase_date ? -1 : (a.upcoming ? -1 : 0) - (b.upcoming ? -1 : 0)));
  if (!all.length) { $('#list').innerHTML = '<div class="empty">No entries.</div>'; return; }
  let html = '', day = null;
  const dayTotals = new Map(); all.forEach(p => dayTotals.set(p.purchase_date, round2((dayTotals.get(p.purchase_date) || 0) + Number(p.amount))));
  for (const p of all) {
    if (p.purchase_date !== day) {
      day = p.purchase_date;
      html += `<div class="day"><span>${fmtDate(day, { weekday: 'short', month: 'short', day: 'numeric' })}</span><span class="money">${money(dayTotals.get(day))}</span></div>`;
    }
    // Each entry is one line (dot · name · owed · amount); tap it to see category, who paid, notes and Edit.
    const isOpen = state.openEntries.has(p.id);
    if (p.upcoming) {
      html += `<details class="entry-d upcoming" data-eid="${p.id}"${isOpen ? ' open' : ''}><summary class="entry">
        ${dot(p.payer)}
        <div class="m"><span class="t">${esc(p.description)}</span></div>
        <div class="r"><span class="badge soon">upcoming</span><span class="money">${money(p.amount)}</span></div></summary>
        <div class="e-more"><div class="e-info"><span>${esc(p.category)}</span><span>${esc(p.payer)}</span><span>recurring bill, due ${fmtDate(p.purchase_date)}</span></div>
          <button type="button" class="btn small" data-rec="${p.id}">Edit bill</button></div>
      </details>`;
      continue;
    }
    const owed = !p.settled && p.payer !== JOINT;
    html += `<details class="entry-d" data-eid="${p.id}"${isOpen ? ' open' : ''}><summary class="entry">
      ${dot(p.payer)}
      <div class="m"><span class="t">${esc(p.description)}</span></div>
      <div class="r">${owed ? '<span class="badge">owed</span>' : p.recurring_id ? '<span class="badge auto">auto</span>' : ''}<span class="money ${p.amount < 0 ? 'pos' : ''}">${p.amount < 0 ? '−' + money(-p.amount) : money(p.amount)}</span></div></summary>
      <div class="e-more"><div class="e-info"><span>${esc(p.category)}</span><span>${esc(p.payer)} paid</span>${p.payer === JOINT ? '' : p.paid_by_hand ? '<span>got paid</span>' : p.settled ? '<span>paid back by transfer</span>' : ''}</div>
        ${p.notes ? `<div class="e-note">${esc(p.notes)}</div>` : ''}
        <button type="button" class="btn small" data-edit="${p.id}">Edit</button></div>
    </details>`;
  }
  $('#list').innerHTML = html;
}

function renderTransfers() {
  const latest = {}; for (const t of state.transfers) if (!latest[t.payer]) latest[t.payer] = t.id;
  $('#transfers').innerHTML = state.transfers.length ? state.transfers.map(t => `<div class="item">
      ${dot(t.payer)}
      <div class="grow">${esc(t.payer)}<div class="muted small">${fmtDate(t.transfer_date, { month: 'short', day: 'numeric', year: 'numeric' })}</div></div>
      <span class="money">${money(t.amount)}</span>
      ${latest[t.payer] === t.id ? `<button class="btn small" data-undo="${t.id}">Undo</button>` : ''}
    </div>`).join('') : '<div class="empty">No transfers recorded yet.</div>';
}

function renderRecurring() {
  const ord = n => n + ([11, 12, 13].includes(n % 100) ? 'th' : ({ 1: 'st', 2: 'nd', 3: 'rd' }[n % 10] || 'th'));
  $('#recurringList').innerHTML = state.recurring.length ? state.recurring.map(r => `<button class="item ${r.active ? '' : 'off'}" data-rec="${r.id}">
      ${dot(r.payer)}
      <div class="grow">${esc(r.description)}<div class="muted small">${ord(r.day_of_month)} · ${esc(r.payer)} · ${esc(r.category)}${r.active ? '' : ' · paused'}</div></div>
      <span class="money">${money(r.amount)}</span></button>`).join('')
    : '<div class="empty">No recurring bills.</div>';
  const active = state.recurring.filter(r => r.active);
  $('#recurringCount').textContent = active.length ? `${active.length} active · ${money(sum(active))}/cycle` : '';
}

function renderSettings() {
  const f = $('#settingsForm');
  if (!f.contains(document.activeElement))
    for (const k of ['cycle_income', 'cycle_start_day', 'reminder_days']) f.elements[k].value = state.settings[k];
  const owner = state.owner ? (state.owner.emailAddress === state.email ? 'your' : `${state.owner.displayName || state.owner.emailAddress}'s`) : 'a shared';
  $('#backupStatus').innerHTML = `Everything is saved in <b>${esc(state.fileName || FILE_NAME)}</b> in ${esc(owner)} Google Drive. Drive keeps earlier versions of it automatically.
    ${state.fileId ? `<a href="https://drive.google.com/file/d/${encodeURIComponent(state.fileId)}/view" target="_blank" rel="noopener">Open in Drive</a>` : ''}`;
  $('#whoami').textContent = `Signed in as ${state.me || '?'} (${state.email}).`;
  $('#swapSides').checked = document.body.classList.contains('swapped');
  renderThemes();
  // people
  const ord = n => n + ([11, 12, 13].includes(n % 100) ? 'th' : ({ 1: 'st', 2: 'nd', 3: 'rd' }[n % 10] || 'th'));
  $('#peopleList').innerHTML = people().map(p => `<button class="item" data-person="${esc(p.name)}">
      ${dot(p.name)}
      <div class="grow">${esc(p.name)}${p.name === state.me ? ' <span class="muted small">(you)</span>' : ''}</div>
      <span class="muted">Edit</span></button>`).join('') + `<div class="item">${dot(JOINT)}<div class="grow">${JOINT}</div></div>`;
  // categories
  const cats = [...state.settings.categories].sort(byName);
  $('#catCount').textContent = `${cats.length}`;
  $('#catList').innerHTML = cats.map(c => `<span class="cat-chip"><button type="button" class="cat-name" data-editcat="${esc(c)}" aria-label="Rename ${esc(c)}">${esc(c)}</button><button type="button" data-delcat="${esc(c)}" aria-label="Remove ${esc(c)}">×</button></span>`).join('');
}

// ---------- Purchase form ----------
function payerRadios(box, groupName, selected, disabled = false) {
  const list = payers(); if (selected && !list.includes(selected)) list.push(selected);
  box.innerHTML = list.map(n => `<label><input type="radio" name="${groupName}" value="${esc(n)}" ${n === selected ? 'checked' : ''} ${disabled ? 'disabled' : ''}><span>${esc(n)}</span></label>`).join('');
}
function fillCats(sel, value) {
  const base = state.settings?.categories?.length ? state.settings.categories : DEFAULT_CATEGORIES;
  const list = (base.includes(value) || !value ? [...base] : [...base, value]).sort(byName);
  sel.innerHTML = list.map(c => `<option ${c === value ? 'selected' : ''}>${esc(c)}</option>`).join('');
}
function openEntry(p = null) {
  state.editing = p; state.catTouched = !!p;
  const locked = !!p?.transfer_id;
  $('#entryTitle').textContent = p ? 'Edit entry' : 'Add purchase';
  $('#fAmount').value = p ? Math.abs(p.amount).toFixed(2) : '';
  $('#fRefund').checked = p ? p.amount < 0 : false;
  $('#fDesc').value = p?.description || '';
  payerRadios($('#fPayerOpts'), 'payer', p?.payer || state.me, locked);
  fillCats($('#fCat'), p?.category || 'Misc'); $('#fCatAuto').hidden = true;
  $('#fDate').value = p?.purchase_date || todayISO();
  $('#fNotes').value = p?.notes || '';
  $('#fAmount').disabled = locked; $('#fRefund').disabled = locked;
  $('#fPaid').checked = !!(p && p.settled && p.payer !== JOINT); $('#fPaid').disabled = locked;
  syncPaidRow();
  $('#fDelete').hidden = !p || locked;
  const t = locked && state.transfers.find(x => x.id === p.transfer_id);
  $('#lockedNote').hidden = !locked;
  $('#lockedNote').textContent = locked ? `Paid back${t ? ' on ' + fmtDate(t.transfer_date) : ''}. Amount and payer are locked; undo that transfer under Manage to change them.` : '';
  $('#entryDialog').showModal(); updateLimitHint();
}
// "Got paid" only makes sense for someone's own card; Joint is never owed back.
function syncPaidRow() {
  const who = $('#fPayer input:checked')?.value || state.me, locked = !!state.editing?.transfer_id;
  $('#fPaidRow').hidden = who === JOINT;
  $('#fPaidNote').textContent = locked ? 'Paid back by a transfer. Undo the transfer under Manage to change this.'
    : `Turn on if ${who} already got this back another way (cash, Venmo…). It then won't count as owed.`;
}
async function saveEntry(e) {
  e.preventDefault();
  const p = state.editing; const locked = !!p?.transfer_id;
  const amt = parseMoney($('#fAmount').value);
  if (!locked && (!Number.isFinite(amt) || amt <= 0)) return toast('Enter an amount above zero.', true);
  const row = {
    description: tidyDesc($('#fDesc').value), category: $('#fCat').value,
    purchase_date: $('#fDate').value, notes: $('#fNotes').value.trim() || null,
  };
  if (!row.description) return toast('Enter what it was.', true);
  if (!locked) { row.amount = $('#fRefund').checked ? -amt : amt; row.payer = $('#fPayer input:checked')?.value || state.me; row.paid = row.payer !== JOINT && $('#fPaid').checked; }
  // Category changes are global: if other entries with the same name sit in a different category, offer to move them all.
  let all = false;
  if (p ? p.category !== row.category : state.catTouched) {
    const k = nameKey(row.description);
    const others = [...state.data.purchases, ...state.data.recurring].filter(x => x.id !== p?.id && nameKey(x.description) === k && x.category !== row.category);
    if (others.length) {
      const from = [...new Set(others.map(x => x.category))];
      all = await confirmBox(`Change every "${row.description}"?`,
        `${others.length} other entr${others.length === 1 ? 'y' : 'ies'} named "${row.description}" ${others.length === 1 ? 'is' : 'are'} in ${from.join(', ')}. Move ${others.length === 1 ? 'it' : 'them all'} to ${row.category} too? Future ones will be suggested as ${row.category}.`,
        'Change all', 'Just this one');
    }
  }
  const ok = p ? act('updatePurchase', p.id, row) : act('addPurchase', row, state.me);
  if (!ok) return;
  if (all) act('recategorize', row.description, row.category);
  $('#entryDialog').close();
  toast(all ? `Saved · every "${row.description}" is now ${row.category}` : p ? 'Saved' : `Added ${money(Math.abs(row.amount))}`);
  const cs = cycleStartFor(row.purchase_date); // show the cycle it landed in
  if (cs !== state.cycleStart) { state.cycleStart = cs; derive(); render(); }
}
async function deleteEntry() {
  const p = state.editing; if (!p) return;
  if (!(await confirmBox('Delete entry?', `${p.description}, ${money(Math.abs(p.amount))} on ${fmtDate(p.purchase_date)}.`, 'Delete'))) return;
  if (!act('deletePurchase', p.id)) return;
  $('#entryDialog').close(); toast('Deleted');
}

// ---------- Transfers ----------
async function recordTransfer(person) {
  const today = todayISO();
  const items = owedFor(person).filter(p => p.purchase_date <= today);
  const amt = sum(items);
  const text = amt >= 0
    ? `Move ${money(amt)} from the joint account to ${person}. This marks ${items.length} purchase${items.length === 1 ? '' : 's'} through today as paid back.`
    : `Refunds exceed purchases: ${person} moves ${money(-amt)} back to the joint account. This settles ${items.length} entr${items.length === 1 ? 'y' : 'ies'}.`;
  if (!(await confirmBox(`Record transfer to ${person}?`, text, 'Record transfer'))) return;
  const t = act('recordTransfer', person, today, state.me);
  if (t) toast(`Recorded ${money(Math.abs(t.amount))} for ${person}`);
}
async function undoTransfer(id) {
  const t = state.transfers.find(x => x.id === id); if (!t) return;
  if (!(await confirmBox('Undo transfer?', `${t.payer}, ${money(t.amount)} on ${fmtDate(t.transfer_date)}. Its purchases go back to "owed".`, 'Undo'))) return;
  if (act('undoTransfer', id)) toast('Transfer undone');
}

// ---------- Recurring form ----------
function openRec(r = null) {
  state.editingRec = r;
  $('#recTitle').textContent = r ? 'Edit recurring bill' : 'New recurring bill';
  $('#rDesc').value = r?.description || ''; $('#rAmount').value = r ? Number(r.amount).toFixed(2) : '';
  $('#rDay').value = r?.day_of_month || ''; $('#rActive').checked = r ? r.active : true;
  payerRadios($('#rPayerOpts'), 'rpayer', r?.payer || JOINT);
  fillCats($('#rCat'), r?.category || 'Bills');
  $('#rDelete').hidden = !r;
  $('#recDialog').showModal();
}
async function saveRec(e) {
  e.preventDefault();
  const amt = parseMoney($('#rAmount').value); const day = Number($('#rDay').value);
  if (!Number.isFinite(amt) || amt <= 0) return toast('Enter an amount above zero.', true);
  if (!(day >= 1 && day <= 31)) return toast('Day must be 1–31.', true);
  const row = { description: $('#rDesc').value.trim(), amount: amt, day_of_month: day, active: $('#rActive').checked,
    payer: $('#rPayer input:checked')?.value || 'Joint', category: $('#rCat').value };
  if (!row.description) return toast('Enter what the bill is.', true);
  const r = state.editingRec;
  if (r) row.id = r.id; else row.start_date = todayISO();
  const today = todayISO();
  if (!act('saveRecurringAndPost', row, today)) return;
  $('#recDialog').close(); toast('Saved');
}
async function deleteRec() {
  const r = state.editingRec; if (!r) return;
  if (!(await confirmBox('Delete recurring bill?', `${r.description}. Entries already posted stay.`, 'Delete'))) return;
  if (!act('deleteRecurring', r.id)) return;
  $('#recDialog').close(); toast('Deleted');
}

// ---------- Settings ----------
async function saveSettings(e) {
  e.preventDefault();
  const f = e.target.elements;
  const row = {
    cycle_income: parseMoney(f.cycle_income.value), cycle_start_day: Number(f.cycle_start_day.value),
    reminder_days: Number(f.reminder_days.value),
  };
  if (!Number.isFinite(row.cycle_income) || row.cycle_income < 0) return toast('Income must be a number.', true);
  if (!(row.cycle_start_day >= 1 && row.cycle_start_day <= 28)) return toast('Cycle start day must be 1–28.', true);
  if (!act('saveSettings', row)) return;
  document.activeElement?.blur(); toast('Settings saved');
  state.cycleStart = cycleStartFor(todayISO()); derive(); render();
}

// ---------- CSV export ----------
// ---------- Import from CSV ----------
// Accepts: this app's own spreadsheet copies, the old sheet's columns
// (Date, Expense, Amount, Owed, Paid, Notes…), or a recurring-bills list
// (Expense, Amount, Owed, Category, Day, Start).
function parseCSV(text) {
  const rows = []; let row = [], cell = '', inQ = false;
  text = text.replace(/^﻿/, '');
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (inQ) { if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else inQ = false; } else cell += c; }
    else if (c === '"') inQ = true;
    else if (c === ',') { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(cell); rows.push(row); row = []; cell = ''; }
    else cell += c;
  }
  if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
  return rows.filter(r => r.some(c => c.trim() !== ''));
}
const MONTHS = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
// Dates without a year get the most recent year that isn't in the future.
function parseDateLoose(s) {
  s = String(s || '').trim(); let y, m, d, m2;
  if ((m2 = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/))) [y, m, d] = [+m2[1], +m2[2], +m2[3]];
  else if ((m2 = s.match(/^(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?$/))) [m, d, y] = [+m2[1], +m2[2], m2[3] ? +m2[3] : null];
  else if ((m2 = s.match(/^([A-Za-z]{3})[a-z]*[-\s](\d{1,2})(?:,?[-\s](\d{2,4}))?$/)) && MONTHS[m2[1].toLowerCase()]) [m, d, y] = [MONTHS[m2[1].toLowerCase()], +m2[2], m2[3] ? +m2[3] : null];
  else if ((m2 = s.match(/^(\d{1,2})[-\s]([A-Za-z]{3})/)) && MONTHS[m2[2].toLowerCase()]) [d, m, y] = [+m2[1], MONTHS[m2[2].toLowerCase()], null];
  else return null;
  if (y && y < 100) y += 2000;
  if (!y) { const t = todayISO(); y = +t.slice(0, 4); if (`${y}-${pad(m)}-${pad(d)}` > t) y--; }
  if (!(m >= 1 && m <= 12 && d >= 1 && d <= 31)) return null;
  return safeISO(y, m, d);
}
async function importCsv(file) {
  if (!file) return;
  let rows;
  try { rows = parseCSV(await file.text()); } catch { return toast('Couldn\'t read that file.', true); }
  if (rows.length < 2) return toast('That file has no rows to import.', true);
  const head = rows[0].map(h => h.trim().toLowerCase());
  const col = (...names) => head.findIndex(h => names.includes(h));
  const cDate = col('date'), cDesc = col('expense', 'description', 'what'), cAmt = col('amount'), cWho = col('owed', 'payer', 'paid by', 'who paid');
  const cPaid = col('paid', 'paid back', 'settled'), cCat = col('category'), cNotes = col('notes'), cDay = col('day', 'day of month'), cStart = col('start', 'start date'), cActive = col('active');
  const whoOf = v => payers().find(p => p.toLowerCase() === String(v || '').trim().toLowerCase());
  let skipped = 0;

  if (cDate < 0 && cDay >= 0) { // ----- recurring bills
    const bills = [];
    for (const r of rows.slice(1)) {
      const b = { description: (r[cDesc] || '').trim(), amount: parseMoney(r[cAmt]), payer: whoOf(r[cWho]), category: (cCat >= 0 && r[cCat].trim()) || 'Bills',
        day_of_month: Number(r[cDay]), start_date: (cStart >= 0 && parseDateLoose(r[cStart])) || todayISO(), active: cActive < 0 || !/^(false|no|0)$/i.test(r[cActive].trim()) };
      if (!b.description || !(b.amount > 0) || !b.payer || !(b.day_of_month >= 1 && b.day_of_month <= 31)) { skipped++; continue; }
      bills.push(b);
    }
    const dup = b => state.data.recurring.some(x => x.description.toLowerCase() === b.description.toLowerCase() && x.day_of_month === b.day_of_month);
    const fresh = bills.filter(b => !dup(b));
    if (!fresh.length) return toast(bills.length ? 'Those recurring bills are already in the app.' : 'No recurring bills found in that file.', true);
    if (!(await confirmBox(`Import ${fresh.length} recurring bill${fresh.length === 1 ? '' : 's'}?`,
      `${fresh.map(b => b.description).join(', ')}.${bills.length - fresh.length ? ` ${bills.length - fresh.length} already in the app will be skipped.` : ''}${skipped ? ` ${skipped} unreadable row${skipped === 1 ? '' : 's'} skipped.` : ''}`, 'Import'))) return;
    const today = todayISO();
    if (act('importRecurring', fresh, today))
      toast(`Imported ${fresh.length} recurring bills`);
    return;
  }

  if (cDate < 0 || cDesc < 0 || cAmt < 0 || cWho < 0) return toast('The file needs Date, Expense, Amount and Owed columns.', true);
  const items = [];
  for (const r of rows.slice(1)) {
    const date = parseDateLoose(r[cDate]), amount = parseMoney(r[cAmt]), payer = whoOf(r[cWho]), desc = (r[cDesc] || '').replace(/\s+/g, ' ').trim();
    if (!date || !Number.isFinite(amount) || amount === 0 || !payer || !desc) { skipped++; continue; }
    const paid = payer === 'Joint' || (cPaid < 0 ? true : /^(true|yes|1|x)$/i.test(String(r[cPaid]).trim()));
    items.push({ purchase_date: date, description: desc, amount, payer, settled: paid,
      category: (cCat >= 0 && r[cCat].trim()) || guessCategory(desc) || 'Misc', notes: (cNotes >= 0 && r[cNotes].trim()) || null });
  }
  const key = p => [p.purchase_date, p.description.toLowerCase(), Number(p.amount).toFixed(2), p.payer].join('|');
  const existing = new Set(state.data.purchases.map(key));
  const fresh = items.filter(p => !existing.has(key(p)));
  if (!fresh.length) return toast(items.length ? 'Everything in that file is already in the app.' : 'No entries found in that file.', true);
  const dates = fresh.map(p => p.purchase_date).sort();
  const owed = fresh.filter(p => !p.settled).length;
  const text = `${money(sum(fresh))} total, ${fmtDate(dates[0], { month: 'short', day: 'numeric', year: 'numeric' })} – ${fmtDate(dates.at(-1), { month: 'short', day: 'numeric', year: 'numeric' })}.`
    + (owed ? ` ${owed} not marked paid will show as owed.` : ' All marked as paid back.')
    + (items.length - fresh.length ? ` ${items.length - fresh.length} already in the app will be skipped.` : '')
    + (skipped ? ` ${skipped} unreadable row${skipped === 1 ? '' : 's'} skipped.` : '');
  if (!(await confirmBox(`Import ${fresh.length} entries?`, text, 'Import'))) return;
  const ok = act('importPurchases', fresh);
  if (ok) toast(`Imported ${fresh.length} entries`);
}

// ---------- Spreadsheet copy in Drive ----------
async function saveSpreadsheetCopy() {
  const tok = getToken(true);
  const btn = $('#backupDrive'); btn.disabled = true; btn.textContent = 'Saving…';
  try {
    await tok;
    const d = state.data, paidOn = new Map(d.transfers.map(t => [t.id, t.transfer_date]));
    const qq = v => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const rows = [...d.purchases].sort((a, b) => (a.purchase_date < b.purchase_date ? -1 : a.purchase_date > b.purchase_date ? 1 : 0));
    const lines = [['Date', 'Expense', 'Amount', 'Owed', 'Paid', 'Category', 'Notes', 'Paid back on', 'Auto'].join(',')];
    for (const p of rows) lines.push([p.purchase_date, qq(p.description), Number(p.amount).toFixed(2), p.payer, p.settled ? 'TRUE' : 'FALSE',
      qq(p.category), qq(p.notes), p.transfer_id ? paidOn.get(p.transfer_id) || '' : '', p.recurring_id ? 'TRUE' : ''].join(','));
    const id = await createDriveFile({ name: `Budget Pal copy ${todayISO()}`, mimeType: 'application/vnd.google-apps.spreadsheet' }, lines.join('\n'), 'text/csv');
    toast(`Saved a spreadsheet with ${rows.length} entries to your Drive`);
    $('#copyLink').innerHTML = `<a href="https://docs.google.com/spreadsheets/d/${encodeURIComponent(id)}" target="_blank" rel="noopener">Open the copy</a>`;
  } catch (e) { if (e.needsTap) setSync('signedout'); toast(friendlyError(e), true); }
  finally { btn.disabled = false; btn.textContent = 'Save a spreadsheet copy to Drive'; }
}

function exportCsv() {
  const q = v => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const total = sum(state.purchases.filter(p => p.amount > 0));
  const lines = [['Date', 'Expense', 'Amount', 'Owed', 'Paid', 'Category', 'Notes', 'Weight'].join(',')];
  for (const p of [...state.purchases].reverse()) {
    lines.push([p.purchase_date, q(p.description), Number(p.amount).toFixed(2), p.payer, p.settled ? 'TRUE' : 'FALSE', q(p.category), q(p.notes),
      total && p.amount > 0 ? ((p.amount / total) * 100).toFixed(2) + '%' : ''].join(','));
  }
  const blob = new Blob([lines.join('\n')], { type: 'text/csv' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob);
  a.download = `budget-pal-${state.cycleStart}-to-${cycleEnd(state.cycleStart)}.csv`; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

// ---------- Wiring ----------
// ---------- People ----------
function openPerson(name = null) {
  const p = name ? personByName(name) : null;
  state.editingPerson = p ? p.name : null;
  $('#personTitle').textContent = p ? `Edit ${p.name}` : 'Add person';
  $('#pName').value = p?.name || ''; $('#pDay').value = p?.closing_day || '';
  $('#pEmail').value = ''; $('#pEmailWrap').hidden = !!p?.email;
  $('#pDelete').hidden = !p || p.email === state.email;
  $('#pNote').textContent = p
    ? (p.email ? `Signed in as ${p.email}. Renaming updates all of ${p.name}'s entries, transfers and bills.` : `${p.name} hasn't signed in yet. Share the file with them, then they open the app and choose "Open the file shared with me".`)
    : 'They get their own "Owed back" card and show up in "Who paid". To use the app themselves, share the file with their Google email; they then open the app and choose "Open the file shared with me".';
  $('#personDialog').showModal();
}
async function savePersonForm(e) {
  e.preventDefault();
  const old = state.editingPerson, row = { name: $('#pName').value, closing_day: $('#pDay').value };
  const email = $('#pEmail').value.trim();
  if (email && !/^\S+@\S+\.\S+$/.test(email)) return toast('That email doesn\'t look right.', true);
  if (!act('savePerson', old, row)) return;
  $('#personDialog').close();
  if (email) { try { await shareFile(state.fileId, email); toast(`Saved, and shared the file with ${email}`); } catch (err) { toast('Saved, but sharing failed: ' + friendlyError(err), true); } }
  else toast('Saved');
}
async function removePerson() {
  const name = state.editingPerson; if (!name) return;
  if (!(await confirmBox(`Remove ${name}?`, 'Only possible if they have no entries, transfers or bills.', 'Remove'))) return;
  if (act('removePerson', name, state.email)) { $('#personDialog').close(); toast(`Removed ${name}`); }
}

// ---------- Themes (cloned from Lyric Buddy; see themes.js) ----------
function renderThemes() {
  const grid = $('#themeGrid'); if (!grid || !window.THEMES) return;
  const cur = window.currentTheme();
  if (!grid.childElementCount) {
    const tile = (id, name, bg, surf, acc, k) => `<button type="button" data-theme="${id}" aria-label="${esc(name)}">
      <span class="thp" style="background:${bg}"><i style="background:${surf}"><b style="background:${acc}"></b><u style="background:${k[0]};--o:${k[1]};--w:${k[2]};--z:${k[3]}"></u></i></span>
      <span class="thn"><span>${esc(name)}</span>${ANIMATED_THEMES.includes(id) ? '<span class="thbolt" title="Animated: uses a bit more battery" aria-label="Animated, uses more battery">⚡</span>' : ''}</span></button>`;
    grid.innerHTML = tile('default', 'Budget Pal', '#f6f5f2', '#ffffff', '#2f6f5e', ['#3d6fb6', '#b4527a', '#c27c2c', '#3f8f63'])
      + THEMES.slice().sort((a, b) => a[1].localeCompare(b[1], undefined, { sensitivity: 'base' }))
        .map(t => tile(t[0], t[1], t[3], t[4], t[8], t[13])).join('');
  }
  $$('#themeGrid [data-theme]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.theme === cur)));
  const t = THEMES.find(x => x[0] === cur);
  $('#themeNow').textContent = `Now using ${t ? t[1] : 'Budget Pal (default)'}. Saved on this phone only. ⚡ = animated, uses more battery.`;
  $('#themeAnim').checked = !document.documentElement.classList.contains('noanim');
  $('#themePlain').checked = document.documentElement.classList.contains('plainbg');
  $('#themeSee').checked = document.documentElement.classList.contains('seethru');
}

// ---------- Rename a category ----------
function openCatDialog(name) {
  state.editingCat = name;
  const n = state.data.purchases.filter(p => p.category === name).length, b = state.data.recurring.filter(r => r.category === name).length;
  $('#catOld').textContent = name;
  $('#catUse').textContent = n || b ? `Used by ${n} entr${n === 1 ? 'y' : 'ies'}${b ? ` and ${b} recurring bill${b === 1 ? '' : 's'}` : ''}. Renaming updates all of them.` : 'Not used by any entries yet.';
  $('#catName').value = name;
  const others = state.settings.categories.filter(c => c !== name).sort(byName);
  $('#catMoveTo').innerHTML = '<option value="">Choose…</option>' + others.map(c => `<option>${esc(c)}</option>`).join('');
  $('#catMoveBtn').disabled = true;
  $('#catDialog').showModal();
}
async function saveCatDialog(e) {
  e.preventDefault();
  const old = state.editingCat, name = $('#catName').value.trim().replace(/\s+/g, ' ');
  if (!old) return;
  if (name === old) return $('#catDialog').close();
  const other = state.settings.categories.find(c => c !== old && c.toLowerCase() === name.toLowerCase());
  if (other && !(await confirmBox(`Merge into ${other}?`, `${other} already exists. Everything in ${old} moves into ${other}, and ${old} is removed.`, 'Merge'))) return;
  if (!act('renameCategory', old, name)) return;
  if (state.cat === old) { state.cat = other || name; renderEntries(); }
  $('#catDialog').close(); toast(other ? `Merged into ${other}` : `Renamed to ${name}`);
}

// ---------- Column resize bar (wide screens) ----------
// --split is the left column's share of the width; saved on this phone.
function setSplit(frac, save = true) {
  frac = Math.min(0.7, Math.max(0.28, frac));
  $('.overview').style.setProperty('--split', (frac * 100).toFixed(1) + '%');
  $('#colResizer').setAttribute('aria-valuenow', String(Math.round(frac * 100)));
  if (save) store.set('bp_split', frac);
}
function wireResizer() {
  const bar = $('#colResizer'), ov = $('.overview'); if (!bar) return;
  const saved = store.get('bp_split'); if (saved) setSplit(saved, false);
  let lastTap = 0;
  bar.addEventListener('pointerdown', e => {
    if (Date.now() - lastTap < 350) { store.del('bp_split'); ov.style.removeProperty('--split'); lastTap = 0; return; } // double-tap: back to default
    lastTap = Date.now();
    e.preventDefault(); bar.setPointerCapture(e.pointerId);
    bar.classList.add('dragging'); document.body.classList.add('resizing');
    const r = ov.getBoundingClientRect(), pad = parseFloat(getComputedStyle(ov).paddingLeft) || 0;
    const move = ev => setSplit((ev.clientX - r.left - pad) / (r.width - 2 * pad), false);
    const up = ev => {
      bar.removeEventListener('pointermove', move); bar.removeEventListener('pointerup', up); bar.removeEventListener('pointercancel', up);
      bar.classList.remove('dragging'); document.body.classList.remove('resizing');
      const v = parseFloat(ov.style.getPropertyValue('--split')); if (v) store.set('bp_split', v / 100);
    };
    bar.addEventListener('pointermove', move); bar.addEventListener('pointerup', up); bar.addEventListener('pointercancel', up);
  });
  bar.addEventListener('keydown', e => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    e.preventDefault();
    const cur = (parseFloat(ov.style.getPropertyValue('--split')) || 45) / 100;
    setSplit(cur + (e.key === 'ArrowLeft' ? -0.03 : 0.03));
  });
}

// ---------- Update log (Settings) ----------
// The entries live in index.html (<script id="changelog">), newest first: [date, version, [lines]].
function renderUpdateLog() {
  let log = [];
  try { log = JSON.parse($('#changelog')?.textContent || '[]'); } catch {}
  if (!log.length) return;
  $('#logLatest').textContent = `${log[0][0]} · v${log[0][1]}`;
  $('#updateLog').innerHTML = log.map(([date, ver, lines], i) => `<div class="log-day${i ? '' : ' latest'}">
      <div class="log-head"><b>${esc(date)}</b><span class="muted small">v${esc(ver)}</span></div>
      <ul>${lines.map(l => `<li>${esc(l)}</li>`).join('')}</ul></div>`).join('');
}

// ---------- Calculator ----------
// Keys build an expression like "12+30×2"; = works it out (× ÷ before + −), and saves it to the history.
// "%" after a number: on its own it's /100; after + or − it's a percent of what came before (200 + 10% = 220).
const calc = { expr: '', fresh: false, shown: 60 };
const OPS = '+−×÷';
function calcEval(src) {
  const t = src.match(/\d*\.?\d+|[+−×÷%()]|-/g) || []; let i = 0;
  const peek = () => t[i], next = () => t[i++];
  function factor() {
    let sign = 1; while (peek() === '−' || peek() === '-') { next(); sign = -sign; }
    const n = next(); if (n === undefined || isNaN(Number(n))) throw new Error('Incomplete');
    let v = sign * Number(n), pct = false;
    if (peek() === '%') { next(); v /= 100; pct = true; }
    return { v, pct };
  }
  function term() {
    let a = factor(); const single = () => a;
    while (peek() === '×' || peek() === '÷') {
      const op = next(), b = factor();
      if (op === '÷' && b.v === 0) throw new Error("Can't divide by 0");
      a = { v: op === '×' ? a.v * b.v : a.v / b.v, pct: false };
    }
    return single();
  }
  let a = term().v;
  while (peek() === '+' || peek() === '−') {
    const op = next(), b = term(), v = b.pct ? a * b.v : b.v;
    a = op === '+' ? a + v : a - v;
  }
  if (i < t.length) throw new Error('Incomplete');
  return Math.round(a * 1e10) / 1e10;
}
const calcFmt = n => n.toLocaleString('en-US', { maximumFractionDigits: 10 });
const prettyExpr = e => e.replace(/\d*\.?\d+/g, m => (m.includes('.') ? m.replace(/^(\d+)/, d => Number(d).toLocaleString('en-US')) : Number(m).toLocaleString('en-US')));
function calcShow(out) {
  $('#calcExpr').textContent = calc.fresh ? $('#calcExpr').textContent : prettyExpr(calc.expr);
  let live = out;
  if (live === undefined) { try { live = calc.expr && !OPS.includes(calc.expr.slice(-1)) ? calcFmt(calcEval(calc.expr)) : ''; } catch { live = ''; } }
  $('#calcOut').textContent = live || (calc.expr ? prettyExpr(calc.expr) : '0');
}
// The number being typed at the end of the expression.
const lastNum = () => (calc.expr.match(/(−?)(\d*\.?\d*)%?$/) || ['', '', ''])[0];
function calcKey(k) {
  if (calc.fresh && /^[\d.]$/.test(k)) { calc.expr = ''; }
  if (calc.fresh) { calc.fresh = false; $('#calcExpr').textContent = ''; }
  const e = calc.expr, last = e.slice(-1);
  if (/^\d$/.test(k)) calc.expr = (last === '%' ? e + '×' : e) + k;
  else if (k === '.') { const n = lastNum(); if (!n.includes('.')) calc.expr = e + (/\d$/.test(e) ? '.' : '0.'); }
  else if (OPS.includes(k)) {
    if (!e) { if (k === '−') calc.expr = '−'; }
    else if (OPS.includes(last)) calc.expr = e.slice(0, -1) + k;
    else calc.expr = e + k;
  }
  else if (k === '%') { if (/\d$/.test(e)) calc.expr = e + '%'; }
  else if (k === 'neg') {
    const m = e.match(/(^|[+−×÷])(−?)(\d*\.?\d+%?)$/);
    if (m) calc.expr = e.slice(0, e.length - m[2].length - m[3].length) + (m[2] ? '' : '−') + m[3];
  }
  else if (k === 'back') calc.expr = e.slice(0, -1);
  else if (k === 'C') { calc.expr = ''; $('#calcExpr').textContent = ''; }
  else if (k === '=') return calcEquals();
  calcShow();
}
function calcEquals() {
  const e = calc.expr.replace(/[+−×÷]$/, '');
  if (!e) return;
  let r; try { r = calcEval(e); } catch (err) { $('#calcOut').textContent = err.message === "Can't divide by 0" ? err.message : 'Finish the sum first'; return; }
  $('#calcExpr').textContent = prettyExpr(e) + ' =';
  calc.expr = String(r).replace('-', '−'); calc.fresh = true;
  $('#calcOut').textContent = calcFmt(r);
  if (/[+−×÷%]/.test(e.replace(/^−/, ''))) act('addCalc', { expr: e, result: r }, state.me); // only real sums go in the history
}
function renderCalcHist() {
  const all = [...(state.data?.calc_history || [])].reverse();
  $('#calcCount').textContent = all.length ? `${all.length} saved` : '';
  const shown = all.slice(0, calc.shown);
  $('#calcHist').innerHTML = shown.length ? shown.map(h => `<li><button type="button" data-calc="${h.id}">
      <span class="ch-expr">${esc(prettyExpr(h.expr))} =</span><span class="ch-res money">${esc(calcFmt(h.result))}</span>
      <span class="ch-meta muted small">${fmtDate(h.at.slice(0, 10))}${h.by && h.by !== state.me ? ' · ' + esc(h.by) : ''}</span></button></li>`).join('')
    : '<li class="empty muted small">Sums you work out show here, and stay here.</li>';
  $('#calcMore').hidden = all.length <= calc.shown;
}
function openCalc() { calc.shown = 60; renderCalcHist(); calcShow(); $('#calcDialog').showModal(); }
// ---------- Power saving ----------
// Animated themes freeze after 30 s with no touches (any tap, scroll or key wakes them), and stay
// frozen while the battery is at 20% or lower and not charging (where the phone's browser reports it).
const ANIM_IDLE_MS = 30000;
let animIdleTimer = 0, animBattLow = false, animLastWake = 0;
function animPrefs() { return { idle: store.get('bp_anim_idle') ?? true, batt: store.get('bp_anim_batt') ?? true }; }
function setAnimPaused(on) {
  const de = document.documentElement, was = de.classList.contains('bpidle');
  de.classList.toggle('bpidle', on);
  if (was && !on) window.bgCheck?.(); // restart the drawn backgrounds (Star Walk, Motherboard)
}
function wakeAnim(force) {
  const now = Date.now();
  if (!force && now - animLastWake < 400) return; // scrolling fires a lot; once in a while is plenty
  animLastWake = now;
  clearTimeout(animIdleTimer);
  const p = animPrefs();
  if (p.batt && animBattLow) return setAnimPaused(true);
  setAnimPaused(false);
  if (p.idle) animIdleTimer = setTimeout(() => setAnimPaused(true), ANIM_IDLE_MS);
}
function wirePowerSave() {
  const p = animPrefs();
  $('#animIdle').checked = p.idle; $('#animBatt').checked = p.batt;
  $('#animIdle').addEventListener('change', e => { store.set('bp_anim_idle', e.target.checked); wakeAnim(true); });
  $('#animBatt').addEventListener('change', e => { store.set('bp_anim_batt', e.target.checked); wakeAnim(true); });
  ['pointerdown', 'keydown', 'wheel', 'touchmove'].forEach(ev => document.addEventListener(ev, () => wakeAnim(), { passive: true, capture: true }));
  document.addEventListener('scroll', () => wakeAnim(), { passive: true, capture: true });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) wakeAnim(true); });
  try {
    navigator.getBattery?.().then(b => {
      const upd = () => { animBattLow = !b.charging && b.level <= 0.2; wakeAnim(true); };
      b.addEventListener('levelchange', upd); b.addEventListener('chargingchange', upd); upd();
    }).catch(() => {});
  } catch (e) {}
  wakeAnim(true);
}

function wireCalc() {
  $('#calcBtn').addEventListener('click', openCalc);
  $('#calcKeys').addEventListener('click', e => { const b = e.target.closest('[data-k]'); if (b) calcKey(b.dataset.k); });
  $('#calcHist').addEventListener('click', e => {
    const b = e.target.closest('[data-calc]'); if (!b) return;
    const h = state.data.calc_history.find(x => x.id === b.dataset.calc); if (!h) return;
    calc.expr = String(h.result).replace('-', '−'); calc.fresh = true; $('#calcExpr').textContent = prettyExpr(h.expr) + ' ='; calcShow(calcFmt(h.result));
  });
  $('#calcMore').addEventListener('click', () => { calc.shown += 100; renderCalcHist(); });
  $('#calcToEntry').addEventListener('click', () => {
    let v; try { v = calc.expr ? calcEval(calc.expr.replace(/[+−×÷]$/, '')) : 0; } catch { v = 0; }
    $('#calcDialog').close(); openEntry();
    if (v) $('#fAmount').value = Math.abs(v).toFixed(2);
    $('#fRefund').checked = v < 0; updateLimitHint();
  });
  $('#calcDialog').addEventListener('keydown', e => {
    const map = { '*': '×', 'x': '×', '/': '÷', '-': '−', '+': '+', Enter: '=', '=': '=', Backspace: 'back', Escape: null, Delete: 'C', '%': '%', '.': '.', ',': '.' };
    const k = /^\d$/.test(e.key) ? e.key : map[e.key];
    if (k) { e.preventDefault(); calcKey(k); }
  });
}

// ---------- Share this app ----------
const appUrl = () => location.origin + location.pathname.replace(/index\.html$/, '');
function renderShareQR() {
  const box = $('#shareQR'); if (!box || box.dataset.url === appUrl()) return;
  $('#shareUrl').textContent = appUrl().replace(/^https?:\/\//, '');
  if (typeof window.qrcode !== 'function') { box.textContent = 'QR code unavailable offline.'; return; }
  const qr = window.qrcode(0, 'M'); qr.addData(appUrl()); qr.make();
  const n = qr.getModuleCount(); let d = '';
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (qr.isDark(r, c)) d += `M${c},${r}h1v1h-1z`;
  // Always black on white with a quiet border, whatever the theme, so every camera can read it.
  box.innerHTML = `<svg viewBox="-4 -4 ${n + 8} ${n + 8}" role="img" aria-label="QR code for ${esc(appUrl())}" shape-rendering="crispEdges"><rect x="-4" y="-4" width="${n + 8}" height="${n + 8}" fill="#fff"/><path d="${d}" fill="#000"/></svg>`;
  box.dataset.url = appUrl();
}
async function copyAppLink(quiet = false) {
  try { await navigator.clipboard.writeText(appUrl()); toast('Link copied'); }
  catch { if (!quiet) toast(appUrl()); }
}
async function shareApp() {
  const data = { title: 'Budget Pal', text: 'Budget Pal: our shared purchase tracker', url: appUrl() };
  if (navigator.share) { try { await navigator.share(data); } catch (e) { if (e.name !== 'AbortError') copyAppLink(); } }
  else copyAppLink();
}

// ---------- Text size (this device only) ----------
const TEXT_SIZES = [0.85, 0.92, 1, 1.08, 1.16, 1.25, 1.35, 1.5];
// The phone's own font size (Android Settings › Display › Font size), read through Chrome's
// <meta name="text-scale">: with it, the browser's default text size follows the phone. 1 where unsupported.
function phoneTextScale() {
  const probe = document.createElement('div');
  probe.style.cssText = 'position:absolute;visibility:hidden;font-size:medium;zoom:1';
  document.body.appendChild(probe);
  const px = parseFloat(getComputedStyle(probe).fontSize) || 16;
  probe.remove();
  return px / 16;
}
const nearestSize = x => TEXT_SIZES.reduce((best, z) => (Math.abs(z - x) < Math.abs(best - x) ? z : best), 1);
const themeSizes = () => store.get('bp_textsize_by_theme') || {};
const curTheme = () => window.currentTheme?.() || 'default';
// Size for the current theme: what you picked for it, otherwise whatever matches the phone.
function autoTextSize() { return nearestSize(phoneTextScale()); }
function syncTextSize() {
  const own = themeSizes()[curTheme()];
  applyTextSize(own ?? autoTextSize(), own === undefined);
}
function applyTextSize(z, auto = false) {
  z = TEXT_SIZES.includes(z) ? z : 1;
  document.documentElement.style.zoom = z === 1 ? '' : String(z);
  document.documentElement.style.setProperty('--z', String(z));
  store.set('bp_textsize', z); // lets the next launch start at the right size before the app loads
  $$('.fs-val').forEach(el => (el.textContent = Math.round(z * 100) + '%'));
  $$('.fs-note').forEach(el => (el.textContent = auto ? 'Matches your phone\'s font size. Tap A⁻ / A⁺ to set this theme\'s own size.' : 'Set for this theme. "Match phone" goes back to your phone\'s font size.'));
  const fp = $('#fsPhone'); if (fp) fp.checked = auto;
  $$('[data-fs="-1"]').forEach(b => (b.disabled = z === TEXT_SIZES[0]));
  $$('[data-fs="1"]').forEach(b => (b.disabled = z === TEXT_SIZES.at(-1)));
  fitCycleLabel();
}
function stepTextSize(dir) {
  const by = themeSizes();
  if (dir === 0) { delete by[curTheme()]; store.set('bp_textsize_by_theme', by); return syncTextSize(); }
  const cur = store.get('bp_textsize') || 1, i = TEXT_SIZES.indexOf(cur);
  const z = TEXT_SIZES[Math.min(TEXT_SIZES.length - 1, Math.max(0, (i < 0 ? 2 : i) + dir))];
  by[curTheme()] = z; store.set('bp_textsize_by_theme', by);
  applyTextSize(z);
}

// ---------- Layout preferences (this device only) ----------
function setSwapped(on) { document.body.classList.toggle('swapped', on); store.set('bp_swap', on); }
function restorePrefs() {
  document.body.classList.toggle('swapped', !!store.get('bp_swap'));
  state.showBills = !!store.get('bp_bills');
  const open = store.get('bp_sections') || {};
  $$('details.section').forEach(d => { if (d.dataset.sec in open) d.open = open[d.dataset.sec]; });
}

function wireUI() {
  restorePrefs();
  // One-time: last update saved 100% for the current theme without being asked; let it follow the phone instead.
  if (!store.get('bp_ts_v2')) { const by = themeSizes(); for (const k in by) if (by[k] === 1) delete by[k]; store.set('bp_textsize_by_theme', by); store.set('bp_ts_v2', true); }
  syncTextSize();
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') syncTextSize(); }); // phone setting changed?
  $$('[data-fs]').forEach(b => b.addEventListener('click', () => stepTextSize(Number(b.dataset.fs))));
  $$('details.section').forEach(d => d.addEventListener('toggle', () => {
    const open = store.get('bp_sections') || {}; open[d.dataset.sec] = d.open; store.set('bp_sections', open);
  }));
  $('#swapSides').addEventListener('change', e => setSwapped(e.target.checked));
  // Overview left column and Manage: only one card open at a time (Entries is separate)
  for (const sel of ['#dash details.section', '#manage details.section', '#setpop details.section']) {
    $$(sel).forEach(d => d.addEventListener('toggle', () => {
      if (d.open) $$(sel).forEach(o => { if (o !== d && o.open) o.open = false; });
    }));
    $$(sel).filter(d => d.open).slice(1).forEach(d => { d.open = false; });
  }
  $('#themeGrid').addEventListener('click', e => {
    const b = e.target.closest('[data-theme]'); if (!b) return;
    window.setTheme(b.dataset.theme);
    syncTextSize(); // each theme keeps its own text size, or follows the phone
    renderThemes();
  });
  $('#themeAnim').addEventListener('change', e => { window.setThemeAnim(e.target.checked); renderThemes(); });
  $('#themePlain').addEventListener('change', e => { window.setThemePlain(e.target.checked); renderThemes(); });
  $('#catEditForm').addEventListener('submit', saveCatDialog);
  $('#cDate').addEventListener('input', e => (e.target.dataset.touched = '1'));
  $('#chartPick').addEventListener('click', e => { const b = e.target.closest('[data-chart]'); if (b) { store.set('bp_chart', b.dataset.chart); $('#chartTip').hidden = true; renderCharts(); } });
  $('#chartTableBtn').addEventListener('click', () => { store.set('bp_chart_table', !store.get('bp_chart_table')); renderCharts(); });
  $('#chartBox').addEventListener('pointerover', chartTip);
  $('#chartBox').addEventListener('click', chartTip);
  $('#chartBox').addEventListener('pointerleave', () => ($('#chartTip').hidden = true));
  $('#contribForm').addEventListener('submit', e => {
    e.preventDefault();
    const amount = parseMoney($('#cAmount').value), date = $('#cDate').value, note = $('#cNote').value;
    if (!(amount > 0)) return toast('Enter an amount above $0.', true);
    if (act('addContribution', { amount, date, note }, state.me)) {
      toast(`Added ${money(amount)} to this cycle`);
      $('#cAmount').value = ''; $('#cNote').value = ''; delete $('#cDate').dataset.touched;
    }
  });
  $('#contribList').addEventListener('click', async e => {
    const b = e.target.closest('[data-delcontrib]'); if (!b) return;
    const c = state.extras.find(x => x.id === b.dataset.delcontrib); if (!c) return;
    if (await confirmBox('Remove this contribution?', `${money(c.amount)}${c.note ? ' · ' + c.note : ''} on ${fmtDate(c.date)}.`, 'Remove')) act('deleteContribution', c.id);
  });
  $('#limitList').addEventListener('change', e => { const i = e.target.closest('[data-limit]'); if (i) saveLimitInput(i); });
  // Owed back: each person's card opens and closes on its own; remembered on this phone.
  $('#owed').addEventListener('toggle', e => {
    const d = e.target; if (!d.matches?.('details[data-owed]')) return;
    const o = store.get('bp_owed_open') || {}; o[d.dataset.owed] = d.open; store.set('bp_owed_open', o);
  }, true);
  $('#list').addEventListener('toggle', e => {
    const d = e.target; if (!d.matches?.('details[data-eid]')) return;
    if (d.open) state.openEntries.add(d.dataset.eid); else state.openEntries.delete(d.dataset.eid);
  }, true);
  $('#limitList').addEventListener('click', e => {
    const b = e.target.closest('[data-ignore]'); if (!b) return;
    const cat = b.dataset.ignore, mode = b.dataset.mode, on = mode !== 'off';
    const label = state.cycleStart === cycleStartFor(todayISO()) ? 'this cycle' : `the ${fmtDate(state.cycleStart)} cycle`;
    if (act('ignoreLimit', cat, state.cycleStart, on, mode === 'forever'))
      toast(mode === 'forever' ? `${cat} limit ignored always` : on ? `${cat} limit ignored for ${label}` : `${cat} limit back on`);
  });
  $('#limitList').addEventListener('keydown', e => { const i = e.target.closest('[data-limit]'); if (i && e.key === 'Enter') { e.preventDefault(); i.blur(); } });
  $('#fPayerOpts').addEventListener('change', syncPaidRow);
  ['#fAmount', '#fCat', '#fDate', '#fRefund'].forEach(sel => { $(sel).addEventListener('input', updateLimitHint); $(sel).addEventListener('change', updateLimitHint); });
  $('#catMoveTo').addEventListener('change', e => { $('#catMoveBtn').disabled = !e.target.value; });
  // Swap one category for another everywhere: every entry and bill moves over, the old one is removed.
  $('#catMoveBtn').addEventListener('click', async () => {
    const old = state.editingCat, to = $('#catMoveTo').value; if (!old || !to) return;
    const n = state.data.purchases.filter(p => p.category === old).length, b = state.data.recurring.filter(r => r.category === old).length;
    const what = [n && `${n} entr${n === 1 ? 'y' : 'ies'}`, b && `${b} recurring bill${b === 1 ? '' : 's'}`].filter(Boolean).join(' and ') || 'Nothing';
    if (!(await confirmBox(`Replace ${old} with ${to}?`, `${what} will move to ${to}, and ${old} will be removed. This changes past entries too.`, 'Replace'))) return;
    if (!act('renameCategory', old, to)) return;
    if (state.cat === old) { state.cat = to; renderEntries(); }
    $('#catDialog').close(); toast(`${old} replaced with ${to}`);
  });
  $('#catRemove').addEventListener('click', () => {
    const c = state.editingCat;
    confirmBox(`Remove "${c}"?`, "Entries already in this category keep it; it just won't be offered for new ones.", 'Remove')
      .then(ok => { if (ok && act('removeCategory', c)) $('#catDialog').close(); });
  });
  wireResizer();
  $('#shareApp').addEventListener('click', shareApp);
  renderUpdateLog();
  $('#aboutVer').textContent = 'v' + APP_VERSION; $$('.about-ver').forEach(el => (el.textContent = APP_VERSION));
  $('#copyAppLink').addEventListener('click', () => copyAppLink());
  $('#shareOpen').addEventListener('click', () => { toggleSettings(false); $('#shareDialog').showModal(); renderShareQR(); });
  // Tapping outside the pop-up, or Esc, closes it
  document.addEventListener('pointerdown', e => {
    const pop = $('#setpop');
    if (pop?.open && !pop.contains(e.target) && !e.target.closest('.gear') && !e.target.closest('dialog[open]:not(#setpop)')) toggleSettings(false);
  });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && $('#setpop')?.open && !$('dialog[open]:not(#setpop)')) toggleSettings(false); });
  $('#fsPhone').addEventListener('change', e => {
    if (e.target.checked) return stepTextSize(0);
    const by = themeSizes(); by[curTheme()] = store.get('bp_textsize') || 1; store.set('bp_textsize_by_theme', by); syncTextSize();
  });
  $('#themeChange').addEventListener('click', () => {
    toggleSettings(false); renderThemes(); $('#themeDialog').showModal();
    $('#themeGrid [aria-pressed="true"]')?.scrollIntoView({ block: 'nearest' });
  });
  $('#themeSee').addEventListener('change', e => { window.setThemeSee(e.target.checked); renderThemes(); });
  $('#showBills').addEventListener('change', e => { state.showBills = e.target.checked; store.set('bp_bills', state.showBills); renderEntries(); });
  $('#addPerson').addEventListener('click', () => openPerson());
  $('#personForm').addEventListener('submit', savePersonForm);
  $('#pDelete').addEventListener('click', removePerson);
  $('#catForm').addEventListener('submit', async e => {
    e.preventDefault(); const name = $('#catNew').value;
    if (act('addCategory', name)) { $('#catNew').value = ''; toast(`Added ${name.trim()}`); }
  });
  $('#gateBtn').addEventListener('click', e => continueWithGoogle(e.currentTarget));
  $('#syncBtn').addEventListener('click', e => continueWithGoogle(e.currentTarget));
  $('#createBtn').addEventListener('click', e => createNewFile(e.currentTarget));
  $('#openSharedBtn').addEventListener('click', e => openShared(e.currentTarget));
  $('#onboardBack').addEventListener('click', () => { if (state.fileId && state.data) { show('app'); go(lastView || 'home'); toggleSettings(true); } });
  $$('#setpop details[data-sec="data"]').forEach(d => d.addEventListener('toggle', () => d.open && renderFileInfo()));
  $('#fileSwitch').addEventListener('click', switchDataFile);
  $('#fileNew').addEventListener('click', async () => {
    if (state.pending.length) return toast('Wait for your changes to finish saving first.', true);
    if (!(await confirmBox('Start a new file?', 'This phone will set up a brand-new, empty data file. Your current file stays in Drive untouched, and you can switch back to it any time with "Switch file…".', 'Start new'))) return;
    ['#setMyName', '#setMyDay', '#setOtherName', '#setOtherDay', '#setIncome', '#shareEmail'].forEach(s => ($(s).value = ''));
    $('#onboardBack').hidden = false; show('onboard');
  });
  $('#signOut').addEventListener('click', async () => {
    const tok = getToken(true); // still inside the tap, in case saving needs a sign-in
    if (state.pending.length) await flush(tok); // save anything still waiting first
    const n = state.pending.length;
    const text = n
      ? `${n} change${n === 1 ? ' hasn\'t' : 's haven\'t'} reached Drive yet (no connection or sign-in). Signing out now will lose ${n === 1 ? 'it' : 'them'}.`
      : 'Your data stays in Drive. You\'ll sign in with Google again next time.';
    if (await confirmBox('Sign out on this phone?', text, n ? 'Sign out anyway' : 'Sign out')) signOutDevice();
  });
  wireCalc();
  wirePowerSave();

  $$('[data-go]').forEach(b => b.addEventListener('click', () => go(b.dataset.go)));
  matchMedia('(min-width: 720px)').addEventListener('change', () => go(document.body.dataset.view));

  const showCycle = cs => { state.cycleStart = cs; derive(); render(); };
  $('#prevCycle').addEventListener('click', () => showCycle(addMonths(state.cycleStart, -1)));
  $('#nextCycle').addEventListener('click', () => showCycle(addMonths(state.cycleStart, 1)));
  $('#cycleLabel').addEventListener('click', () => showCycle(cycleStartFor(todayISO())));

  $$('[data-add]').forEach(b => b.addEventListener('click', e => { e.preventDefault(); e.stopPropagation(); openEntry(); }));
  $('#entryForm').addEventListener('submit', saveEntry);
  $('#fDelete').addEventListener('click', deleteEntry);
  $('#fDesc').addEventListener('input', () => {
    if (state.catTouched) return;
    const g = guessCategory($('#fDesc').value);
    fillCats($('#fCat'), g || 'Misc'); $('#fCatAuto').hidden = !g; updateLimitHint();
  });
  $('#fCat').addEventListener('change', () => { state.catTouched = true; $('#fCatAuto').hidden = true; });
  $('#fDesc').addEventListener('blur', () => { const el = $('#fDesc'), t = tidyDesc(el.value); if (t !== el.value) el.value = t; setTimeout(hideSuggest, 150); });
  $('#fDesc').addEventListener('focus', showSuggest);
  $('#fDesc').addEventListener('input', showSuggest);
  $('#fDesc').addEventListener('keydown', e => { if (e.key === 'Escape') hideSuggest(); });
  $('#descSuggest').addEventListener('pointerdown', e => e.preventDefault()); // keep the keyboard up while tapping a suggestion
  $('#descSuggest').addEventListener('click', e => { const b = e.target.closest('[data-sg]'); if (b) pickSuggest($('#descSuggest')._items[+b.dataset.sg]); });
  $('#descToggle').addEventListener('click', () => {
    const box = $('#descSuggest'), inp = $('#fDesc');
    if (!box.hidden) return hideSuggest();
    inp.inputMode = 'none'; inp.focus(); showSuggest(); // list only, no keyboard
  });
  // "What": a tap on the words (the typed name or the grey example text) brings up the keyboard;
  // a tap anywhere else in the box only opens the list of names.
  $('#fDesc').addEventListener('pointerdown', e => {
    const inp = e.currentTarget, r = inp.getBoundingClientRect(), cs = getComputedStyle(inp);
    const scale = r.width / (inp.offsetWidth || r.width);
    const ctx = (textMeasure ||= document.createElement('canvas').getContext('2d'));
    ctx.font = `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
    const textW = (ctx.measureText(inp.value || inp.placeholder).width + parseFloat(cs.paddingLeft) + 14) * scale;
    const onText = e.clientX - r.left <= textW;
    if (document.activeElement !== inp) inp.inputMode = onText ? 'text' : 'none';
    else if (onText && inp.inputMode === 'none') { e.preventDefault(); inp.inputMode = 'text'; inp.blur(); setTimeout(() => inp.focus(), 0); }
  });
  $('#fDesc').addEventListener('blur', e => { setTimeout(() => { if (document.activeElement !== e.target) e.target.inputMode = 'text'; }, 200); });
  // Enter on the keyboard moves to the next typing field (and keeps the keyboard up); the last one just closes it.
  document.addEventListener('keydown', e => {
    if (e.key !== 'Enter' || e.isComposing) return;
    const el = e.target; if (!el.matches?.('dialog form input:not([type=checkbox]):not([type=radio]):not([type=date]):not([type=number]), dialog form input[type=number]')) return;
    const form = el.closest('form');
    const fields = [...form.querySelectorAll('input:not([type=checkbox]):not([type=radio]):not([type=date]):not([type=hidden]):not([disabled])')].filter(i => i.offsetParent && !i.readOnly);
    const i = fields.indexOf(el); if (i < 0) return;
    e.preventDefault();
    if (el === $('#fDesc')) hideSuggest();
    if (fields[i + 1]) { fields[i + 1].inputMode = fields[i + 1].getAttribute('inputmode') || 'text'; fields[i + 1].focus(); } else el.blur();
  });

  $('#addRecurring').addEventListener('click', () => openRec());
  $('#recForm').addEventListener('submit', saveRec);
  $('#rDelete').addEventListener('click', deleteRec);
  $('#settingsForm').addEventListener('submit', saveSettings);
  $('#exportCsv').addEventListener('click', exportCsv);
  $('#backupDrive').addEventListener('click', saveSpreadsheetCopy);
  $('#importBtn').addEventListener('click', () => $('#importFile').click());
  $('#importFile').addEventListener('change', e => { const f = e.target.files[0]; e.target.value = ''; importCsv(f); });

  $$('[data-close]').forEach(b => b.addEventListener('click', () => b.closest('dialog').close()));
  $$('dialog.sheet').forEach(d => d.addEventListener('click', e => { if (e.target === d) d.close(); }));

  document.addEventListener('click', e => {
    const t = e.target.closest('[data-transfer],[data-undo],[data-edit],[data-rec],[data-claim],[data-import],[data-person],[data-delcat],[data-editcat]'); if (!t) return;
    if (t.dataset.import !== undefined) $('#importFile').click();
    else if (t.dataset.person) openPerson(t.dataset.person);
    else if (t.dataset.editcat) openCatDialog(t.dataset.editcat);
    else if (t.dataset.delcat) {
      const c = t.dataset.delcat;
      confirmBox(`Remove "${c}"?`, "Entries already in this category keep it; it just won't be offered for new ones.", 'Remove')
        .then(ok => ok && act('removeCategory', c));
    }
    else if (t.dataset.claim) claim(t.dataset.claim);
    else if (t.dataset.transfer) recordTransfer(t.dataset.transfer);
    else if (t.dataset.undo) undoTransfer(t.dataset.undo);
    else if (t.dataset.edit) openEntry(state.purchases.find(p => p.id === t.dataset.edit));
    else if (t.dataset.rec) openRec(state.recurring.find(r => r.id === t.dataset.rec));
  });
  $('#search').addEventListener('input', debounce(e => { state.search = e.target.value; renderEntries(); }, 150));
  $('#fWho').addEventListener('change', e => { state.filter = e.target.value; renderEntries(); });
  $('#fCatSel').addEventListener('change', e => { state.cat = e.target.value; renderEntries(); });
  $('#searchBtn').addEventListener('click', () => {
    const inp = $('#search'), btn = $('#searchBtn');
    if (inp.hidden) { inp.hidden = false; btn.setAttribute('aria-expanded', 'true'); btn.classList.add('on'); inp.focus(); }
    else {
      inp.hidden = true; btn.setAttribute('aria-expanded', 'false'); btn.classList.remove('on');
      if (inp.value) { inp.value = ''; state.search = ''; renderEntries(); }
    }
  });
  $('#search').addEventListener('keydown', e => { if (e.key === 'Escape') $('#searchBtn').click(); });
}

boot();
})();
