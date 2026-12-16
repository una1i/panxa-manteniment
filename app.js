/* =========================================================
   Manteniment · La Panxa del Bou — v3
   - Mode equip: dades compartides en un full de Google (Apps Script)
   - Mode prova: dades només en aquest dispositiu (IndexedDB)
   ========================================================= */
'use strict';

/* ================= CONFIGURACIÓ ================= */
const DEFAULT_CATS = ['Preses i volums', "Material d'escalada", 'Fusta i ferreteria', 'Pintura', 'Eines', 'Neteja', 'Reparacions', 'Altres'];
const UNITS = ['unitat', 'm', 'm²', 'kg', 'l', 'caixa', 'paquet', 'rotllo', 'hora'];
const COLORS = ['#FF6A13', '#161514', '#2A5E9E', '#1E7F46', '#7B4BC4', '#C22F1C', '#F2B200', '#00918F'];
const COLOR_NAMES = ['Taronja', 'Negre', 'Blau', 'Verd', 'Lila', 'Vermell', 'Groc', 'Turquesa'];
const IVA_OPTS = [21, 10, 4, 0];
const URG = ['Baixa', 'Normal', 'Alta', 'Urgent'];
const URG_T = { Baixa: '', Normal: 't-warn', Alta: 't-or', Urgent: 't-red' };
const EST = ['Pendent', 'En curs', 'Feta'];
const EST_T = { Pendent: 't-ink', 'En curs': 't-info', Feta: 't-ok' };
const PROJ_EST = ['No començat', 'Actiu', 'Acabat'];
const PROJ_T = { 'No començat': 't-warn', Actiu: 't-ok', Acabat: 't-ink' };
const projEst = p => PROJ_EST.includes(p?.estat) ? p.estat : 'Actiu';
const CAND_EST = ['Pendent de contactar', 'Contactat', 'Pressupost demanat', 'Pressupost rebut', 'Descartat'];
const CAND_T = { 'Pendent de contactar': 't-warn', Contactat: 't-info', 'Pressupost demanat': 't-info', 'Pressupost rebut': 't-ok', Descartat: '' };
const CAND_GRUPS = ['Electricitat, il·luminació i fontaneria', 'Ferreteria i obra', 'Fusta i pintura', 'Altres'];
const CAND_CHECK = [['comptes', "He parlat amb qui porta els comptes d'empresa"], ['pressupost', "M'han fet un pressupost d'una compra real"], ['comercial', "M'assignen un comercial de referència"], ['tarifa', 'Sé quina tarifa tindríem com a empresa'], ['lliuraments', 'Sé com funcionen els lliuraments'], ['devolucions', 'Sé com funcionen les devolucions']];
const isOficial = p => !p?.estat || p.estat === 'Oficial';
const candidats = () => db.proveidors.filter(p => !isOficial(p));
const checkCount = p => CAND_CHECK.filter(([k]) => p.check && p.check[k]).length;
const COLLS = ['incidencies', 'proveidors', 'productes', 'preus', 'despeses', 'projectes', 'materials'];
const LIBS = {
  pdf: 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js',
  pdfWorker: 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js',
  ocr: 'https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js',
  zip: 'https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js'
};

/* ================= UTILITATS ================= */
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const pad = n => String(n).padStart(2, '0');
const ymd = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const today = () => ymd(new Date());
const nowIso = () => new Date().toISOString();
const parseNum = v => { if (typeof v === 'number') return v; const s = String(v ?? '').trim().replace(/\s/g, ''); if (!s) return ''; const n = parseFloat(/,\d*$/.test(s) ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, '')); return isFinite(n) ? n : ''; };
const num = v => { const n = parseNum(v); return n === '' ? 0 : n; };
const norm = s => String(s ?? '').trim().toLowerCase();
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const eurFmt = new Intl.NumberFormat('ca-ES', { style: 'currency', currency: 'EUR' });
const eur0Fmt = new Intl.NumberFormat('ca-ES', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 });
const eur = v => eurFmt.format(num(v));
const eur0 = v => eur0Fmt.format(num(v));
const fmtNum = v => (v === '' || v == null) ? '' : String(+(+v).toFixed(2)).replace('.', ',');
const fmtDate = d => d ? String(d).slice(0, 10).split('-').reverse().join('/') : '';
const pctTxt = v => (v > 0 ? '+' : '') + v.toFixed(0) + '%';
const pl = (n, s, p) => `${n} ${n === 1 ? s : p}`;
const sum = (arr, f) => arr.reduce((s, x) => s + num(f(x)), 0);
const initials = n => String(n || '?').trim().split(/\s+/).slice(0, 2).map(w => w[0]).join('').toUpperCase();
const MONTHS = ['gen', 'feb', 'març', 'abr', 'maig', 'juny', 'jul', 'ag', 'set', 'oct', 'nov', 'des'];
const MONTHS_LONG = ['gener', 'febrer', 'març', 'abril', 'maig', 'juny', 'juliol', 'agost', 'setembre', 'octubre', 'novembre', 'desembre'];
const ORD = ['1r', '2n', '3r', '4t'];
const days = (a, b) => Math.round((new Date(String(b).slice(0, 10)) - new Date(String(a).slice(0, 10))) / 864e5);
function ago(iso) {
  if (!iso) return '';
  const s = (Date.now() - new Date(iso)) / 1000;
  if (s < 90) return 'ara mateix';
  if (s < 3600) return `fa ${Math.floor(s / 60)} min`;
  if (s < 86400) return `fa ${Math.floor(s / 3600)} h`;
  const n = Math.floor(s / 86400);
  return n === 1 ? 'ahir' : n < 30 ? `fa ${n} dies` : fmtDate(iso);
}
function loadScript(src) {
  return new Promise((res, rej) => {
    if (document.querySelector(`script[src="${src}"]`)) return res();
    const s = document.createElement('script');
    s.src = src; s.onload = res; s.onerror = () => rej(new Error("No s'ha pogut carregar " + src));
    document.head.appendChild(s);
  });
}
const blobToB64 = b => new Promise(res => { const fr = new FileReader(); fr.onload = () => res(String(fr.result).split(',')[1]); fr.readAsDataURL(b); });
const b64ToBlob = (b64, type) => { const bin = atob(b64); const u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return new Blob([u], { type }); };

/* ================= ICONES ================= */
const IC = {
  phone: '<path d="M5 3.5h3.5l2 5-2.6 1.6a11 11 0 0 0 6 6l1.6-2.6 5 2v3.5a2 2 0 0 1-2 2A17 17 0 0 1 3 5.5a2 2 0 0 1 2-2z"/>',
  home: '<path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z"/>',
  alert: '<path d="M12 3.5l9.5 16.5h-19z"/><path d="M12 10v4.5M12 17.3v.2"/>',
  tag: '<path d="M3 12V4h8l10 10-8 8z"/><circle cx="7.5" cy="7.5" r="1.3"/>',
  truck: '<path d="M2 6h12v11H2zM14 10h4l3 3.5V17h-7"/><circle cx="6" cy="18" r="2"/><circle cx="17" cy="18" r="2"/>',
  receipt: '<path d="M6 3h12v18l-3-2-3 2-3-2-3 2z"/><path d="M9 8h6M9 12h6M9 16h3"/>',
  folder: '<path d="M3 6.5a1 1 0 0 1 1-1h5l2 2h9a1 1 0 0 1 1 1V18a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1z"/>',
  box: '<path d="M3 7.5L12 3l9 4.5v9L12 21l-9-4.5z"/><path d="M3 7.5l9 4.5 9-4.5M12 12v9"/>',
  chart: '<path d="M5 20v-8M11 20V5M17 20v-6M3 20h18"/>',
  more: '<circle cx="5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="19" cy="12" r="1.6"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M5.3 18.7l2.1-2.1M16.6 7.4l2.1-2.1"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  x: '<path d="M6 6l12 12M18 6L6 18"/>',
  edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13.5 6.5l4 4"/>',
  copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3"/>',
  trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>',
  clip: '<path d="M20 11.5l-8.2 8.2a5 5 0 0 1-7-7L13.5 4a3.4 3.4 0 0 1 4.9 4.9l-8.6 8.5a1.8 1.8 0 0 1-2.6-2.6l7.9-7.8"/>',
  star: '<path d="M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.8L12 16.8l-5.2 2.8 1-5.8-4.3-4.1 5.9-.8z"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  camera: '<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>',
  back: '<path d="M15 18l-6-6 6-6"/>',
  next: '<path d="M9 6l6 6-6 6"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
  cmp: '<path d="M4 8h15l-3-3M20 16H5l3 3"/>',
  dl: '<path d="M12 4v11M7 10.5l5 5 5-5M4 20h16"/>',
  ul: '<path d="M12 16V5M7 9.5l5-5 5 5M4 20h16"/>',
  link: '<path d="M10 14a4.5 4.5 0 0 0 6.4 0l3-3a4.5 4.5 0 0 0-6.4-6.4l-1 1"/><path d="M14 10a4.5 4.5 0 0 0-6.4 0l-3 3a4.5 4.5 0 0 0 6.4 6.4l1-1"/>',
  wrench: '<path d="M14.5 6.5a4 4 0 0 0-5.2 5.2L3.5 17.5l3 3 5.8-5.8a4 4 0 0 0 5.2-5.2l-2.6 2.6-2.3-.6-.6-2.3z"/>',
  play: '<path d="M7 5l12 7-12 7z"/>',
  msg: '<path d="M4 5h16v11H9l-5 4z"/>',
  refresh: '<path d="M20 11a8 8 0 0 0-14.5-4.5L4 8M4 4v4h4M4 13a8 8 0 0 0 14.5 4.5L20 16M20 20v-4h-4"/>',
  lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
  out: '<path d="M10 4H5v16h5M14 8l4 4-4 4M18 12H9"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/>',
  pdf: '<path d="M6 3h9l4 4v14H6z"/><path d="M14 3v5h5"/>',
  image: '<rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="9" cy="10" r="2"/><path d="M21 16l-5-5-9 8"/>'
};
const ic = (n, cls = '') => `<svg class="i ${cls}" viewBox="0 0 24 24" aria-hidden="true">${IC[n] || ''}</svg>`;

/* ================= SESSIÓ ================= */
const SKEY = 'panxa-sessio-v3';
let session = (() => { try { return JSON.parse(localStorage.getItem(SKEY)); } catch (e) { return null; } })();
const saveSession = () => { try { session ? localStorage.setItem(SKEY, JSON.stringify(session)) : localStorage.removeItem(SKEY); } catch (e) { } };
const isRemote = () => !!session && session.mode === 'remote';
const isAdmin = () => !!session && (session.mode === 'local' || session.role === 'admin');
const me = () => session?.user || '';

/* ================= EMMAGATZEMATGE LOCAL (IndexedDB) ================= */
const store = (() => {
  let dbp = null;
  const mem = { kv: {}, files: {} };
  const open = () => dbp || (dbp = new Promise((res, rej) => {
    if (!('indexedDB' in window)) return rej(new Error('no idb'));
    const r = indexedDB.open('panxa-manteniment', 1);
    r.onupgradeneeded = () => { r.result.createObjectStore('kv'); r.result.createObjectStore('files'); };
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  }));
  async function run(st, mode, fn, fb) {
    try {
      const d = await open();
      return await new Promise((res, rej) => {
        const t = d.transaction(st, mode);
        const r = fn(t.objectStore(st));
        t.oncomplete = () => res(r.result);
        t.onerror = t.onabort = () => rej(t.error);
      });
    } catch (e) { return fb(); }
  }
  return {
    get: (st, k) => run(st, 'readonly', s => s.get(k), () => mem[st][k]),
    set: (st, k, v) => run(st, 'readwrite', s => s.put(v, k), () => { mem[st][k] = v; }),
    del: (st, k) => run(st, 'readwrite', s => s.delete(k), () => { delete mem[st][k]; }),
    keys: st => run(st, 'readonly', s => s.getAllKeys(), () => Object.keys(mem[st]))
  };
})();
const cacheKey = () => isRemote() ? 'cache:' + session.url : 'db';

/* ================= DADES ================= */
const defaultConfig = () => ({ categories: [...DEFAULT_CATS], iva: 21, nifPropi: '', estrellaId: '', autoLlegir: true, equip: [], zones: [] });
const emptyDb = () => ({ v: 3, config: defaultConfig(), incidencies: [], proveidors: [], productes: [], preus: [], despeses: [], projectes: [], materials: [] });
function normalize(raw) {
  const d = emptyDb();
  if (raw && typeof raw === 'object') {
    COLLS.forEach(c => { if (Array.isArray(raw[c])) d[c] = raw[c]; });
    const cfg = raw.config || {};
    Object.keys(cfg).forEach(k => { if (cfg[k] != null && cfg[k] !== '') d.config[k] = cfg[k]; });
    ['categories', 'equip', 'zones'].forEach(k => { if (!Array.isArray(d.config[k])) d.config[k] = k === 'categories' ? [...DEFAULT_CATS] : []; });
    if (!d.config.categories.length) d.config.categories = [...DEFAULT_CATS];
  }
  return d;
}
let db = emptyDb();
let localT;
function saveLocal() {
  clearTimeout(localT);
  localT = setTimeout(() => store.set('kv', cacheKey(), JSON.parse(JSON.stringify(db))).catch(() => { }), 150);
}

/* ================= SINCRONITZACIÓ ================= */
const QKEY = () => 'panxa-cua:' + (session?.url || '');
const sync = { queue: [], busy: false, status: 'ok', timer: null };
const loadQueue = () => { try { sync.queue = JSON.parse(localStorage.getItem(QKEY())) || []; } catch (e) { sync.queue = []; } };
const saveQueue = () => { try { localStorage.setItem(QKEY(), JSON.stringify(sync.queue)); } catch (e) { } };
const opKey = o => o.op === 'config' ? 'c:' + o.key : o.coll + ':' + (o.rec ? o.rec.id : o.id);

function put(coll, rec) {
  rec.modificat = nowIso(); rec.modificatPer = me();
  if (!rec.creat) { rec.creat = rec.modificat; rec.creatPer = me(); }
  applyOp({ op: 'put', coll, rec });
  enqueue({ op: 'put', coll, rec: JSON.parse(JSON.stringify(rec)) });
  return rec;
}
function del(coll, id) { applyOp({ op: 'del', coll, id }); enqueue({ op: 'del', coll, id }); }
function setCfg(key, value) { applyOp({ op: 'config', key, value }); enqueue({ op: 'config', key, value }); }
function applyOp(o) {
  if (o.op === 'config') { db.config[o.key] = o.value; return; }
  const arr = db[o.coll]; if (!arr) return;
  const i = arr.findIndex(x => x.id === (o.rec ? o.rec.id : o.id));
  if (o.op === 'del') { if (i >= 0) arr.splice(i, 1); return; }
  if (i >= 0) { if (arr[i] !== o.rec) arr[i] = o.rec; } else arr.push(o.rec);
}
function enqueue(op) {
  saveLocal();
  if (!isRemote()) return;
  const k = opKey(op);
  sync.queue = sync.queue.filter(o => opKey(o) !== k);
  sync.queue.push(op);
  saveQueue();
  setSync('saving');
  clearTimeout(sync.timer);
  sync.timer = setTimeout(flush, 400);
}
async function api(action, extra = {}, s = session) {
  const res = await fetch(s.url, { method: 'POST', body: JSON.stringify({ action, code: s.code, pin: s.pin || '', user: s.user, ...extra }) });
  if (!res.ok) throw new Error('El servidor ha respost ' + res.status);
  return res.json();
}
async function flush() {
  if (!isRemote() || sync.busy || !sync.queue.length) { if (isRemote() && !sync.queue.length && !sync.busy) setSync('ok'); return; }
  sync.busy = true; setSync('saving');
  const ops = sync.queue.slice(0, 40);
  try {
    const r = await api('batch', { ops });
    if (!r.ok) { if (r.auth === false) return authLost(r.error); throw new Error(r.error); }
    const failed = (r.results || []).map((x, i) => x.ok ? null : { op: ops[i], err: x.error }).filter(Boolean);
    sync.queue = sync.queue.filter(o => !ops.includes(o));
    saveQueue();
    if (failed.length) { toast('No s\'ha pogut desar: ' + failed[0].err); setTimeout(() => pull(true), 500); }
    setSync(sync.queue.length ? 'saving' : 'ok');
    sync.busy = false;
    if (sync.queue.length) flush();
  } catch (e) {
    sync.busy = false; setSync('offline');
    clearTimeout(sync.timer); sync.timer = setTimeout(flush, 20000);
  }
}
let needRender = false;
const userBusy = () => $('#modal').open || $('#confirmDlg').open || document.activeElement?.matches?.('[data-search],input,textarea,select');
async function pull(quiet) {
  if (!isRemote()) return;
  try {
    const r = await api('load');
    if (!r.ok) { if (r.auth === false) return authLost(r.error); throw new Error(r.error); }
    if (session.role !== r.role) { session.role = r.role; saveSession(); }
    db = normalize(r.db);
    sync.queue.forEach(applyOp);
    saveLocal();
    setSync(sync.queue.length ? 'saving' : 'ok');
    if (quiet && userBusy()) needRender = true; else render();
  } catch (e) {
    setSync('offline');
    if (!quiet) toast('Sense connexió: treballant amb les últimes dades desades');
  }
}
function authLost(msg) {
  sync.busy = false;
  toast((msg || 'Accés denegat') + '. Torna a connectar.');
  session = null; saveSession(); render();
}
function setSync(s) {
  sync.status = isRemote() ? s : 'local';
  const txt = { ok: 'Tot desat', saving: 'Desant…', offline: 'Sense connexió', local: 'Només aquest dispositiu' }[sync.status];
  $$('.sync').forEach(el => { el.className = 'sync ' + sync.status; el.dataset.txt = txt; el.title = txt; if (el.dataset.label !== 'no') el.textContent = txt; });
}
setInterval(() => { if (isRemote() && document.visibilityState === 'visible' && !sync.queue.length) pull(true); }, 60000);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && isRemote()) { flush(); pull(true); } });
window.addEventListener('online', () => { if (isRemote()) flush(); });

/* Desfer: torna l'estat d'abans enviant només els canvis */
const snapshot = () => JSON.stringify(db);
function restoreSnapshot(snap) {
  const old = JSON.parse(snap);
  COLLS.forEach(c => {
    const prev = new Map((old[c] || []).map(r => [r.id, r]));
    const cur = new Map(db[c].map(r => [r.id, r]));
    prev.forEach((r, id) => { const n = cur.get(id); if (!n || JSON.stringify(n) !== JSON.stringify(r)) put(c, { ...r }); });
    cur.forEach((r, id) => { if (!prev.has(id)) del(c, id); });
  });
  Object.keys(old.config || {}).forEach(k => { if (JSON.stringify(old.config[k]) !== JSON.stringify(db.config[k])) setCfg(k, old.config[k]); });
}
function undoable(msg, snap) { render(); toast(msg, 'Desfer', () => { restoreSnapshot(snap); render(); toast('Desfet'); }); }

/* ================= FITXERS ================= */
async function compressImage(file, max = 1800, q = 0.82) {
  if (!/^image\/(jpeg|png|webp)/.test(file.type) || file.size < 450000) return file;
  try {
    const bmp = await createImageBitmap(file);
    const k = Math.min(1, max / Math.max(bmp.width, bmp.height));
    const cv = document.createElement('canvas');
    cv.width = Math.round(bmp.width * k); cv.height = Math.round(bmp.height * k);
    cv.getContext('2d').drawImage(bmp, 0, 0, cv.width, cv.height);
    const blob = await new Promise(r => cv.toBlob(r, 'image/jpeg', q));
    return blob && blob.size < file.size ? new File([blob], file.name.replace(/\.\w+$/, '') + '.jpg', { type: 'image/jpeg' }) : file;
  } catch (e) { return file; }
}
async function uploadFile(file, kind) {
  const f = await compressImage(file);
  if (isRemote()) {
    const r = await api('upload', { name: f.name || 'fitxer', mime: f.type || 'application/octet-stream', data: await blobToB64(f), kind });
    if (!r.ok) throw new Error(r.error || 'Error pujant el fitxer');
    await store.set('files', r.file.id, f);
    return { id: r.file.id, name: r.file.name, type: f.type, size: f.size, kind };
  }
  const id = uid();
  await store.set('files', id, f);
  return { id, name: f.name || 'fitxer', type: f.type, size: f.size, kind };
}
async function getBlob(id) {
  let b = await store.get('files', id);
  if (b) return b;
  if (!isRemote()) return null;
  const r = await api('file', { id });
  if (!r.ok) throw new Error(r.error || 'No disponible');
  b = b64ToBlob(r.data, r.type);
  await store.set('files', id, b);
  return b;
}
const thumbUrls = new Map();
async function hydrateThumbs() {
  for (const el of $$('[data-thumb]')) {
    const id = el.dataset.thumb;
    try {
      let url = thumbUrls.get(id);
      if (!url) { const b = await getBlob(id); if (!b) continue; url = URL.createObjectURL(b); thumbUrls.set(id, url); }
      if (document.body.contains(el) && /^image\//.test(el.dataset.type || 'image/')) el.innerHTML = `<img src="${url}" alt="">`;
    } catch (e) { }
  }
}

/* ================= MODEL ================= */
const P = id => db.proveidors.find(x => x.id === id);
const PR = id => db.productes.find(x => x.id === id);
const PJ = id => db.projectes.find(x => x.id === id);
const INC = id => db.incidencies.find(x => x.id === id);
const provName = id => P(id)?.nom || '';
const prodName = id => PR(id)?.nom || '';
const projName = id => PJ(id)?.nom || '';
const provByName = n => db.proveidors.find(p => norm(p.nom) === norm(n));
const prodByName = n => db.productes.find(p => norm(p.nom) === norm(n));
function ensureProv(n, extra = {}) {
  n = String(n ?? '').trim(); if (!n) return '';
  const p = provByName(n);
  if (p) return p.id;
  return put('proveidors', { id: uid(), nom: n, nif: '', comercial: '', telefon: '', email: '', web: '', ofereix: '', notes: '', ...extra }).id;
}
function ensureProd(n, extra = {}) {
  n = String(n ?? '').trim(); if (!n) return '';
  const p = prodByName(n);
  if (p) return p.id;
  return put('productes', { id: uid(), nom: n, categoria: extra.categoria || 'Altres', unitat: extra.unitat || 'unitat', estrellaId: '', notes: '' }).id;
}
const baseOf = d => num(d.total) / (1 + num(d.iva) / 100);
const ivaOf = d => num(d.total) - baseOf(d);
const zones = () => [...new Set([...(db.config.zones || []), ...db.incidencies.map(i => i.zona), ...db.materials.map(m => m.zona)].filter(Boolean))].sort((a, b) => a.localeCompare(b, 'ca'));
const team = () => [...new Set([...(db.config.equip || []), me()].filter(Boolean))].sort((a, b) => a.localeCompare(b, 'ca'));
const openInc = () => db.incidencies.filter(i => i.estat !== 'Feta');
const urgRank = i => URG.indexOf(i.urgencia || 'Normal');
const sortInc = list => [...list].sort((a, b) => (a.estat === 'Feta') - (b.estat === 'Feta') || urgRank(b) - urgRank(a) || String(b.creat || '').localeCompare(String(a.creat || '')));

function offers() {
  const o = db.preus.map(p => ({ ...p, font: 'pressupost' }));
  db.despeses.forEach(d => (d.linies || []).forEach((l, i) => {
    if (l.producteId && d.proveidorId && num(l.preu) > 0) o.push({ id: d.id + '_' + i, producteId: l.producteId, proveidorId: d.proveidorId, preu: num(l.preu), quantitat: num(l.quantitat), data: d.data, font: 'factura', despesaId: d.id });
  }));
  return o;
}
let _off = null;
const allOffers = () => _off || (_off = offers());
function pricesFor(prodId) {
  const m = {};
  allOffers().filter(o => o.producteId === prodId).forEach(o => {
    const c = m[o.proveidorId];
    if (!c || (o.data || '') > (c.data || '') || ((o.data || '') === (c.data || '') && o.font === 'factura')) m[o.proveidorId] = o;
  });
  return Object.values(m).sort((a, b) => a.preu - b.preu);
}
const historyFor = (prodId, provId) => allOffers().filter(o => o.producteId === prodId && (!provId || o.proveidorId === provId)).sort((a, b) => (a.data || '').localeCompare(b.data || ''));
function starFor(prodId) {
  const p = PR(prodId);
  if (p?.estrellaId && P(p.estrellaId)) return { id: p.estrellaId, manual: true };
  const b = pricesFor(prodId)[0];
  return b ? { id: b.proveidorId, manual: false } : null;
}
function trendFor(prodId, provId) {
  const h = historyFor(prodId, provId);
  if (h.length < 2) return null;
  const a = h[h.length - 2].preu, b = h[h.length - 1].preu;
  return a > 0 ? (b - a) / a * 100 : null;
}
function provStats() {
  const s = {};
  db.proveidors.filter(isOficial).forEach(p => { s[p.id] = { id: p.id, productes: 0, wins: 0, stars: 0, diffs: [], gastat: 0, factures: 0, pendent: 0 }; });
  db.productes.forEach(pr => {
    const ps = pricesFor(pr.id); const best = ps[0]?.preu || 0;
    ps.forEach((o, i) => {
      const st = s[o.proveidorId]; if (!st) return;
      st.productes++;
      if (i === 0 && ps.length > 1) st.wins++;
      if (ps.length > 1 && best > 0) st.diffs.push((o.preu - best) / best * 100);
    });
    const star = starFor(pr.id); if (star && s[star.id]) s[star.id].stars++;
  });
  db.despeses.forEach(d => { const st = s[d.proveidorId]; if (!st) return; st.gastat += num(d.total); st.factures++; if (!d.pagat) st.pendent += num(d.total); });
  return Object.values(s).map(x => ({ ...x, avgDiff: x.diffs.length ? x.diffs.reduce((a, b) => a + b, 0) / x.diffs.length : null }))
    .sort((a, b) => b.wins - a.wins || b.stars - a.stars || (a.avgDiff ?? 999) - (b.avgDiff ?? 999) || b.gastat - a.gastat);
}
function generalStar() {
  if (db.config.estrellaId && P(db.config.estrellaId)) return { id: db.config.estrellaId, manual: true };
  const r = provStats().filter(x => x.productes > 0 || x.factures > 0);
  return r.length ? { id: r[0].id, manual: false } : null;
}

/* ================= PERÍODES ================= */
function curPeriod(t) { const n = new Date(); return { t, y: n.getFullYear(), n: t === 'mes' ? n.getMonth() : t === 'trimestre' ? Math.floor(n.getMonth() / 3) : 0 }; }
function periodRange(p) {
  if (p.t === 'mes') return [`${p.y}-${pad(p.n + 1)}-01`, ymd(new Date(p.y, p.n + 1, 1))];
  if (p.t === 'trimestre') return [`${p.y}-${pad(p.n * 3 + 1)}-01`, ymd(new Date(p.y, p.n * 3 + 3, 1))];
  return [`${p.y}-01-01`, `${p.y + 1}-01-01`];
}
const periodLabel = p => p.t === 'mes' ? `${MONTHS_LONG[p.n]} ${p.y}` : p.t === 'trimestre' ? `${ORD[p.n]} trimestre ${p.y}` : String(p.y);
function shiftPeriod(p, d) {
  const q = { ...p };
  if (p.t === 'any') { q.y += d; return q; }
  const max = p.t === 'mes' ? 12 : 4;
  q.n += d;
  if (q.n < 0) { q.n = max - 1; q.y--; }
  if (q.n >= max) { q.n = 0; q.y++; }
  return q;
}
const inRange = (d, [a, b]) => (d || '') >= a && (d || '') < b;
const spentIn = r => sum(db.despeses.filter(d => inRange(d.data, r)), d => d.total);

/* ================= ANÀLISI AUTOMÀTIC ================= */
function analysis() {
  const out = [];
  const urgent = openInc().filter(i => i.urgencia === 'Urgent');
  if (urgent.length) out.push({ lvl: 'bad', t: `${pl(urgent.length, 'incidència urgent', 'incidències urgents')} per resoldre`, x: urgent.slice(0, 2).map(i => esc(i.titol)).join(' · '), h: 'incidencies' });
  const old = openInc().filter(i => i.creat && days(i.creat, today()) > 7);
  if (old.length) out.push({ lvl: 'warn', t: `${pl(old.length, 'incidència oberta', 'incidències obertes')} fa més d'una setmana`, x: old.slice(0, 2).map(i => esc(i.titol)).join(' · '), h: 'incidencies' });
  if (!isAdmin()) return out;
  const rev = db.despeses.filter(d => d.revisada === false);
  if (rev.length) out.push({ lvl: 'warn', t: `${pl(rev.length, 'factura pujada', 'factures pujades')} per l'equip per revisar`, x: 'Comprova les dades i desa-les per donar-les per bones.', h: 'despeses', f: { estat: 'revisar' } });
  let saving = 0, n = 0, ex = null;
  db.despeses.forEach(d => (d.linies || []).forEach(l => {
    const best = pricesFor(l.producteId)[0];
    if (best && best.proveidorId !== d.proveidorId && num(l.preu) > best.preu * 1.05) {
      const s = (num(l.preu) - best.preu) * (num(l.quantitat) || 1); saving += s; n++;
      if (!ex || s > ex.s) ex = { s, prod: prodName(l.producteId), prov: provName(best.proveidorId) };
    }
  }));
  if (n) out.push({ lvl: 'bad', t: `Podries haver estalviat ${eur(saving)}`, x: `${pl(n, 'línia', 'línies')} de factura per sobre del millor preu. Ex.: ${esc(ex.prod)} és més barat a ${esc(ex.prov)}.`, h: 'preus' });
  const ups = [];
  db.productes.forEach(pr => db.proveidors.forEach(pv => { const t = trendFor(pr.id, pv.id); if (t != null && t > 5) ups.push({ pr, pv, t }); }));
  ups.sort((a, b) => b.t - a.t);
  if (ups.length) out.push({ lvl: 'warn', t: ups.length === 1 ? '1 preu ha pujat' : `${ups.length} preus han pujat`, x: ups.slice(0, 3).map(u => `${esc(u.pr.nom)} a ${esc(u.pv.nom)} (${pctTxt(u.t)})`).join(' · '), h: 'producte-' + ups[0].pr.id });
  const pend = db.despeses.filter(d => !d.pagat);
  if (pend.length) {
    const oldest = pend.reduce((m, d) => (d.data || '9') < (m.data || '9') ? d : m, pend[0]);
    const dd = days(oldest.data, today());
    out.push({ lvl: dd > 30 ? 'bad' : 'warn', t: `${eur(sum(pend, d => d.total))} pendents de pagar`, x: `${pl(pend.length, 'factura', 'factures')}. ${dd > 0 ? `La més antiga fa ${pl(dd, 'dia', 'dies')}.` : 'Totes són d\'avui.'}`, h: 'despeses', f: { estat: 'pendent' } });
  }
  const noFile = db.despeses.filter(d => !(d.fitxers || []).length);
  if (noFile.length) out.push({ lvl: 'info', t: `${pl(noFile.length, 'despesa', 'despeses')} sense factura adjunta`, x: 'Adjunta-hi la foto o el PDF per tenir-ho a punt per a la gestoria.', h: 'despeses', f: { adj: 'no' } });
  const seen = {}; let dup = 0;
  db.despeses.forEach(d => { const k = d.numFactura ? `${d.proveidorId}|${norm(d.numFactura)}` : `${d.proveidorId}|${d.data}|${num(d.total).toFixed(2)}`; if (seen[k]) dup++; else seen[k] = 1; });
  if (dup) out.push({ lvl: 'bad', t: dup === 1 ? '1 possible factura duplicada' : `${dup} possibles factures duplicades`, x: 'Mateix proveïdor i número de factura, o mateix import i data.', h: 'despeses' });
  db.projectes.filter(p => num(p.pressupost) > 0 && p.estat !== 'Acabat').forEach(p => {
    const g = sum(db.despeses.filter(d => d.projecteId === p.id), d => d.total), r = g / num(p.pressupost);
    if (r >= 0.9) out.push({ lvl: r > 1 ? 'bad' : 'warn', t: `${esc(p.nom)}: ${Math.round(r * 100)}% del pressupost`, x: `${eur(g)} de ${eur(p.pressupost)}.`, h: 'projecte-' + p.id });
  });
  const curM = spentIn(periodRange(curPeriod('mes')));
  let prev = 0; for (let i = 1; i <= 3; i++) prev += spentIn(periodRange(shiftPeriod(curPeriod('mes'), -i)));
  const avg = prev / 3;
  if (avg > 0 && curM > avg * 1.5) out.push({ lvl: 'warn', t: `Aquest mes portes ${eur(curM)}`, x: `Un ${Math.round((curM / avg - 1) * 100)}% més que la mitjana dels 3 últims mesos.`, h: 'informes' });
  const cands = candidats().filter(p => p.estat === 'Pendent de contactar');
  if (cands.length) out.push({ lvl: 'info', t: `${pl(cands.length, 'proveïdor pendent', 'proveïdors pendents')} de contactar`, x: cands.slice(0, 3).map(p => esc(p.nom)).join(' · '), h: 'pendents' });
  const single = db.productes.filter(pr => pricesFor(pr.id).length === 1);
  if (single.length) out.push({ lvl: 'info', t: `${pl(single.length, 'producte', 'productes')} amb un sol proveïdor`, x: 'Demana un altre pressupost per poder comparar.', h: 'preus' });
  return out;
}

/* ================= NAVEGACIÓ ================= */
const state = {
  view: 'inici', param: '', q: {},
  f: { per: '', proj: '', prov: '', cat: '', estat: '', adj: '' },
  pf: { cat: '' },
  inc: { estat: 'obertes', zona: '', meves: false },
  cmp: [], per: curPeriod('mes')
};
const NAV_ADMIN = [['inici', 'Inici', 'home'], ['incidencies', 'Incidències', 'alert'], ['preus', 'Preus', 'tag'], ['proveidors', 'Proveïdors', 'truck'], ['pendents', 'Pendents de contactar', 'phone'], ['despeses', 'Despeses', 'receipt'], ['projectes', 'Projectes', 'folder'], ['material', 'Material', 'box'], ['informes', 'Informes', 'chart']];
const NAV_WORKER = [['inici', 'Inici', 'home'], ['incidencies', 'Incidències', 'alert'], ['material', 'Material', 'box']];
const TAB_ADMIN = ['inici', 'incidencies', 'preus', 'despeses'];
const TAB_WORKER = ['inici', 'incidencies', 'material'];
const WORKER_VIEWS = ['inici', 'incidencies', 'incidencia', 'material', 'mes', 'config'];
const NAV_OF = { candidat: 'pendents', producte: 'preus', proveidor: 'proveidors', comparar: 'proveidors', projecte: 'projectes', incidencia: 'incidencies' };
const allowed = v => isAdmin() || WORKER_VIEWS.includes(v);

const go = h => { if (location.hash === '#' + h) route(); else location.hash = h; };
window.addEventListener('hashchange', route);
function route() {
  const h = location.hash.slice(1) || 'inici';
  const i = h.indexOf('-');
  state.view = i < 0 ? h : h.slice(0, i);
  state.param = i < 0 ? '' : h.slice(i + 1);
  if (!VIEWS[state.view]) state.view = 'inici';
  render();
  window.scrollTo({ top: 0 });
}
function renderChrome() {
  const fab = $('#fab');
  document.body.classList.toggle('nosession', !session);
  if (!session) { $('#tabbar').innerHTML = ''; fab.hidden = true; return; }
  const nav = isAdmin() ? NAV_ADMIN : NAV_WORKER;
  const cur = NAV_OF[state.view] || state.view;
  const open = openInc().length;
  const count = k => k === 'incidencies' && open ? `<span class="count">${open}</span>` : '';
  const tb = $('#topbar');
  if (!tb.dataset.built) {
    tb.dataset.built = '1';
    tb.innerHTML = `<div class="in"><a class="brand" href="#inici"><img class="brand-x" src="img/logo-pxb-blanc.png" alt="PXB"><div><div class="brand-name">Manteniment</div><div class="brand-sub">La Panxa del Bou</div></div></a>
      <div class="srch"><label class="sbox">${ic('search')}<input id="gsearch" type="search" placeholder="Busca a tota la web…" autocomplete="off" aria-label="Cercar a tota la web"></label><div class="res" id="gres" hidden></div></div>
      <div class="tb-r"><button class="sync" data-act="sync-now" aria-label="Estat de la sincronització"></button><a href="#config" class="avatar" id="tbAvatar" aria-label="El meu perfil"></a></div></div>`;
    bindSearch();
  }
  $('#tbAvatar').textContent = initials(me());
  const tabs = isAdmin() ? TAB_ADMIN : TAB_WORKER;
  const all = Object.fromEntries(nav.map(n => [n[0], n]));
  $('#tabbar').innerHTML = tabs.map(k => { const [, l, i] = all[k]; return `<a href="#${k}" class="${cur === k ? 'active' : ''}">${ic(i)}<span>${l}</span>${count(k)}</a>`; }).join('') +
    `<a href="#mes" class="${tabs.includes(cur) ? '' : 'active'}">${ic('more')}<span>Més</span></a>`;
  fab.hidden = false;
  if (!fab.innerHTML) fab.innerHTML = ic('plus');
  const items = isAdmin()
    ? [['new-despesa', 'receipt', 'Nova factura', 'Foto o PDF, es llegeix sola'], ['new-inc', 'alert', 'Avisar incidència', 'Avaria o feina pendent'], ['new-preu', 'tag', 'Nou preu', "Pressupost d'un comercial"], ['new-mat', 'box', 'Material utilitzat', 'Què has gastat i on'], ['new-prov', 'truck', 'Nou proveïdor', ''], ['new-proj', 'folder', 'Nou projecte', '']]
    : [['new-inc', 'alert', 'Avisar incidència', 'Avaria o feina pendent, amb foto'], ['new-mat', 'box', 'Apuntar material', 'Què has gastat i on'], ['new-despesa', 'receipt', 'Pujar factura', 'Foto o PDF del tiquet']];
  $('#fabMenu').innerHTML = items.map(([a, i, t, s]) => `<button data-act="${a}"><span class="qi">${ic(i)}</span><span><b>${t}</b>${s ? `<span>${s}</span>` : ''}</span></button>`).join('');
  setSync(sync.status);
}
function render() {
  _off = null; needRender = false;
  renderChrome();
  const app = $('#app');
  if (!session) { app.innerHTML = viewConnect(); bindConnect(); return; }
  if (!allowed(state.view)) state.view = 'inici';
  app.innerHTML = VIEWS[state.view]();
  const s = $('[data-search]'); if (s) s.value = state.q[state.view] || '';
  hydrateThumbs();
}

/* ================= PECES COMUNES ================= */
const ph = (title, sub = '', btns = '') => `<div class="ph"><div><h1>${title}</h1>${sub ? `<p>${sub}</p>` : ''}</div><div class="ph-actions">${btns}</div></div>`;
const back = (h, l) => `<a class="back" href="#${h}">${ic('back')} ${l}</a>`;
const emptyBox = (t, s, btn = '') => `<div class="empty"><strong>${t}</strong>${s}${btn ? '<br>' + btn : ''}</div>`;
const searchBox = p => `<input type="search" data-search placeholder="${p}" aria-label="Cercar">`;
const qOf = () => norm(state.q[state.view]);
const hit = (q, ...vals) => !q || vals.some(v => norm(v).includes(q));
const btn = (act, label, cls = 'line', icon = '', extra = '') => `<button class="btn ${cls}" data-act="${act}" ${extra}>${icon ? ic(icon) : ''}${label}</button>`;
function bars(list, fmt = eur) {
  if (!list.length) return '<p class="muted small">Sense dades.</p>';
  const max = Math.max(1, ...list.map(x => x[1]));
  return `<div class="bars">${list.map(([l, v, c]) => `<div class="bar-row"><span title="${esc(l)}">${c ? `<span class="dotc" style="background:${esc(c)}"></span>` : ''}${esc(l)}</span><div class="bar-track"><div class="bar-fill" style="width:${(v / max * 100).toFixed(1)}%"></div></div><span class="bar-val">${fmt(v)}</span></div>`).join('')}</div>`;
}
function colchart(list, nowIdx = -1) {
  const max = Math.max(1, ...list.map(x => x[1]));
  return `<div class="colchart" style="grid-template-columns:repeat(${list.length},minmax(0,1fr))">${list.map(([l, v], i) => `<div class="col ${i === nowIdx ? 'now' : ''}"><span class="cv">${v ? eur0(v) : ''}</span><div class="cb" style="height:${(v / max * 100).toFixed(1)}%"></div><span class="cl">${l}</span></div>`).join('')}</div>`;
}
const progressHTML = r => `<div class="progress ${r > 1 ? 'bad' : r >= 0.9 ? 'warn' : ''}"><div style="width:${Math.min(100, r * 100).toFixed(1)}%"></div></div>`;
const payTape = d => `<button class="tape ${d.pagat ? 't-ok' : 't-bad'}" data-act="pay" data-id="${d.id}" title="Canviar estat">${d.pagat ? 'Pagada' : 'Pendent'}</button>`;
const clipBtn = d => (d.fitxers || []).length ? `<button class="ibtn" data-act="file" data-fid="${d.fitxers[0].id}" title="Veure factura" aria-label="Veure factura">${ic('clip')}</button>` : '<span class="tape t-warn">Sense adjunt</span>';
const stat = (l, n, h = '', hot = false, icon = '') => `<div class="stat ${hot ? 'hot' : ''}"><div class="stat-l">${icon ? ic(icon) : ''}${l}</div><div class="stat-n">${n}</div>${h ? `<div class="stat-h">${h}</div>` : ''}</div>`;
const alertsHTML = al => al.length
  ? `<div class="alerts sheet">${al.slice(0, 8).map((a, i) => `<button class="alert ${a.lvl}" data-act="alert" data-i="${i}"><span class="ai">${ic(a.lvl === 'info' ? 'next' : a.lvl === 'ok' ? 'check' : 'alert')}</span><span><b>${a.t}</b><span class="x">${a.x}</span></span>${ic('next')}</button>`).join('')}</div>`
  : `<div class="alerts sheet"><div class="alert ok" style="cursor:default"><span class="ai">${ic('check')}</span><span><b>Tot en ordre</b><span class="x">No hi ha res a revisar ara mateix.</span></span><span></span></div></div>`;
let lastAlerts = [];

function incRows(list, opts = {}) {
  if (!list.length) return emptyBox(opts.emptyT || 'Cap incidència', opts.empty || 'No hi ha res pendent. Bona feina!', opts.btn ?? `<button class="btn or" data-act="new-inc">${ic('plus')}Avisar incidència</button>`);
  return `<div class="rows">${list.map(i => `<a class="row" href="#incidencia-${i.id}">
    <span class="urg ${esc(i.urgencia || 'Normal')}"></span>
    <span><span class="t">${esc(i.titol)}</span><div class="m">${[i.zona, i.assignat ? 'Per a ' + i.assignat : 'Sense assignar', ago(i.creat)].filter(Boolean).map(esc).join(' · ')}${(i.fotos || []).length ? ' · ' + ic('camera').replace('class="i ', 'style="width:15px;height:15px;vertical-align:-2px" class="i ') : ''}</div></span>
    <span class="r"><span class="tape ${EST_T[i.estat] || ''}">${esc(i.estat || 'Pendent')}</span></span></a>`).join('')}</div>`;
}
function despesesTable(list, opts = {}) {
  if (!list.length) return emptyBox('Cap despesa', opts.empty || 'Encara no hi ha cap despesa aquí.', `<button class="btn or" data-act="new-despesa">${ic('plus')}Nova factura</button>`);
  const sorted = [...list].sort((a, b) => (b.data || '').localeCompare(a.data || ''));
  return `<div class="tbl cards"><table>
    <thead><tr><th>Proveïdor i concepte</th><th>Data</th><th>Projecte</th><th>Categoria</th><th class="num">Total</th><th>Estat</th><th>Factura</th><th></th></tr></thead>
    <tbody>${sorted.map(d => `<tr>
      <td class="first">${esc(provName(d.proveidorId) || '—')}${d.revisada === false ? ' <span class="tape t-warn">Per revisar</span>' : ''}<div class="s">${esc(d.concepte)}${d.numFactura ? ' · Nº ' + esc(d.numFactura) : ''}${d.creatPer ? ' · ' + esc(d.creatPer) : ''}</div></td>
      <td data-l="Data">${fmtDate(d.data)}</td>
      <td data-l="Projecte">${d.projecteId ? `<span class="dotc" style="background:${esc(PJ(d.projecteId)?.color || '#999')}"></span>${esc(projName(d.projecteId))}` : ''}</td>
      <td data-l="Categoria">${esc(d.categoria)}</td>
      <td class="num" data-l="Total"><b>${eur(d.total)}</b><div class="s">IVA ${num(d.iva)}%</div></td>
      <td data-l="Estat">${payTape(d)}</td>
      <td data-l="Factura">${clipBtn(d)}</td>
      <td class="act"><button class="ibtn" data-act="edit-despesa" data-id="${d.id}" title="Editar" aria-label="Editar">${ic('edit')}</button><button class="ibtn" data-act="dup-despesa" data-id="${d.id}" title="Duplicar" aria-label="Duplicar">${ic('copy')}</button><button class="ibtn del" data-act="del-despesa" data-id="${d.id}" title="Esborrar" aria-label="Esborrar">${ic('trash')}</button></td>
    </tr>`).join('')}</tbody>
    <tfoot><tr><td colspan="4">Total · ${pl(list.length, 'factura', 'factures')}</td><td class="num"><b>${eur(sum(list, d => d.total))}</b></td><td colspan="3" class="s">Base ${eur(sum(list, baseOf))} · IVA ${eur(sum(list, ivaOf))}</td></tr></tfoot>
  </table></div>`;
}

/* ================= VISTES ================= */
const VIEWS = {};

/* ---------- CONNEXIÓ ---------- */
const urlParams = new URLSearchParams(location.search);
const invite = { url: urlParams.get('s') || '', code: urlParams.get('c') || '' };
if (invite.url) history.replaceState(null, '', location.pathname + location.hash);
function viewConnect() {
  return `<div class="connect">
    <img class="hero-logo" src="img/logo-manteniment.png" alt="PXB Manteniment · La Panxa del Bou">
    <form class="sheet" id="connectForm" novalidate>
      <h2>${invite.url ? "T'han convidat a l'equip" : "Entra amb l'equip"}</h2>
      <p class="muted small" style="margin-top:-4px">Totes les dades es guarden al full de Google del rocòdrom, i tothom veu el mateix.</p>
      <div class="fields">
        <div class="field"><label for="cName">El teu nom <span class="req">*</span></label><input id="cName" autocomplete="name" placeholder="Ex.: Marta" value="${esc(session?.user || '')}"></div>
        <div class="field" ${invite.url ? 'hidden' : ''}><label for="cUrl">Adreça del full (URL de l'Apps Script) <span class="req">*</span></label><input id="cUrl" inputmode="url" placeholder="https://script.google.com/macros/s/…/exec" value="${esc(invite.url)}"></div>
        <div class="field half" ${invite.code ? 'hidden' : ''}><label for="cCode">Codi d'equip <span class="req">*</span></label><input id="cCode" autocomplete="off" value="${esc(invite.code)}"></div>
        <div class="field ${invite.code ? '' : 'half'}"><label for="cPin">PIN de responsable</label><input id="cPin" type="password" inputmode="numeric" autocomplete="off" placeholder="Només si ets el responsable"></div>
      </div>
      <p id="cErr" class="small" style="color:var(--bad);min-height:1.2em;margin:10px 0 0"></p>
      <button class="btn or block" type="submit" id="cGo">${ic('user')}Entrar</button>
    </form>
    <details class="sheet howto">
      <summary>Com es prepara el full de Google (només el responsable, un cop)</summary>
      <ol>
        <li>Crea un full de càlcul nou a Google Drive. Posa-li de nom <code>Manteniment La Panxa</code>.</li>
        <li>Al full, obre <b>Extensions → Apps Script</b>. Esborra el que hi ha i enganxa-hi el contingut del fitxer <code>Codi-Google-Apps-Script.gs</code>.</li>
        <li>A dalt del codi, canvia <code>CODI_EQUIP</code> (el codi per a tot l'equip) i <code>PIN_RESPONSABLE</code> (el teu PIN). Desa.</li>
        <li><b>Implementa → Implementació nova</b>. Tipus: <b>Aplicació web</b>. Executa com a: <b>Jo</b>. Qui hi té accés: <b>Qualsevol persona</b>. Implementa i accepta els permisos.</li>
        <li>Copia l'<b>URL de l'aplicació web</b> (acaba en <code>/exec</code>) i enganxa-la aquí, amb el codi i el teu PIN.</li>
        <li>Un cop dins, a <b>Configuració</b> tens un enllaç per convidar l'equip: només hauran d'escriure el seu nom.</li>
      </ol>
    </details>
    <p class="small muted" style="text-align:center">O bé <button class="btn ghost sm" data-act="local-mode">prova-la només en aquest dispositiu</button></p>
  </div>`;
}
function bindConnect() {
  const f = $('#connectForm'); if (!f) return;
  f.addEventListener('submit', async e => {
    e.preventDefault();
    const s = { mode: 'remote', url: $('#cUrl').value.trim(), code: $('#cCode').value.trim(), pin: $('#cPin').value.trim(), user: $('#cName').value.trim() };
    const err = $('#cErr');
    if (!s.user) return err.textContent = 'Escriu el teu nom.';
    if (!/^https:\/\/script\.google(usercontent)?\.com\//.test(s.url)) return err.textContent = "L'adreça ha de començar per https://script.google.com/";
    if (!s.code) return err.textContent = "Escriu el codi d'equip (el responsable també).";
    const b = $('#cGo'); b.disabled = true; err.textContent = ''; b.lastChild.textContent = 'Connectant…';
    try {
      const r = await api('login', {}, s);
      if (!r.ok) throw new Error(r.error || 'No ha funcionat');
      s.role = r.role;
      const local = normalize(await store.get('kv', 'db'));
      session = s; saveSession(); loadQueue();
      db = normalize(await store.get('kv', cacheKey()));
      render();
      await pull();
      toast(`Hola, ${s.user}!`);
      const n = COLLS.reduce((a, c) => a + local[c].length, 0);
      if (s.role === 'admin' && n && await askConfirm(`En aquest dispositiu hi ha ${n} registres de la versió de prova. Els vols pujar al full compartit?`)) migrateLocal(local);
    } catch (ex) {
      err.textContent = /fetch|network|Failed/i.test(ex.message) ? "No s'ha pogut connectar. Revisa l'adreça i que l'aplicació web sigui accessible per a «Qualsevol persona»." : ex.message;
      b.disabled = false; b.lastChild.textContent = 'Entrar';
    }
  });
}
async function migrateLocal(local) {
  toast('Pujant les dades…');
  for (const d of local.despeses) {
    const files = [];
    for (const f of d.fitxers || []) {
      try { const b = await store.get('files', f.id); files.push(b ? await uploadFile(new File([b], f.name, { type: f.type }), 'factura') : f); } catch (e) { files.push(f); }
    }
    d.fitxers = files;
  }
  COLLS.forEach(c => local[c].forEach(r => { if (!db[c].some(x => x.id === r.id)) put(c, r); }));
  ['categories', 'iva', 'nifPropi', 'estrellaId'].forEach(k => { if (local.config[k] != null && local.config[k] !== '') setCfg(k, local.config[k]); });
  render(); toast('Dades pujades al full compartit');
}

/* ---------- INICI ---------- */
VIEWS.inici = () => {
  lastAlerts = analysis();
  const open = sortInc(openInc()), top = open[0];
  const now = new Date(), mes = MONTHS_LONG[now.getMonth()];
  const hello = sub => `<section class="hello"><p class="ey">Manteniment de La Panxa del Bou</p><h1>Hola, ${esc(me())}!</h1><p class="sub2">${sub}</p></section>`;
  const reco = `<div class="reco"><p class="k">${top ? 'Ara mateix' : 'Tot en ordre'}</p>
    ${top ? `<a class="rt" href="#incidencia-${top.id}"><span class="plate ${esc(top.urgencia || 'Normal')}">${ic('alert')}</span><div><h2>${esc(top.titol)}</h2><p>${[top.urgencia, top.zona, top.assignat ? 'Per a ' + top.assignat : 'Sense assignar', ago(top.creat)].filter(Boolean).map(esc).join(' · ')}</p></div></a>
      ${open.length > 1 ? `<a class="more" href="#incidencies">Veure les ${open.length} incidències obertes</a>` : ''}
      <a class="cta" href="#incidencia-${top.id}">${ic('wrench')}Anar a la incidència</a>`
    : `<div class="rt"><span class="plate ok">${ic('check')}</span><div><h2>Cap incidència oberta</h2><p>Si veus alguna cosa trencada, avisa-ho aquí.</p></div></div>
      <button class="cta" data-act="new-inc">${ic('alert')}Avisar incidència</button>`}</div>`;
  const qb = (act, icon, t, main = false, h = '') => `<button class="${main ? 'main' : ''}" data-act="${act}" ${h ? `data-h="${h}"` : ''}><span class="qi">${ic(icon)}</span><span><b>${t}</b><span></span></span></button>`;
  if (!isAdmin()) {
    const mine = open.filter(i => i.assignat === me());
    return `${hello('Què cal fer avui al rocòdrom?')}
      <div class="home"><div>
        <div class="stats">${stat('Obertes', open.length, 'incidències al rocòdrom', true, 'alert')}${stat('Per a tu', mine.length, 'assignades a tu', false, 'user')}</div>
        <div class="quick" style="grid-template-columns:repeat(3,minmax(0,1fr))">${qb('new-inc', 'alert', 'Avisar incidència', true)}${qb('new-mat', 'box', 'Apuntar material')}${qb('new-despesa', 'receipt', 'Pujar factura')}</div>
      </div>${reco}</div>
      ${mine.length ? `<section class="sec"><div class="sec-h"><h2>Assignades a tu</h2></div>${incRows(mine)}</section>` : ''}
      <section class="sec"><div class="sec-h"><h2>Incidències obertes</h2><a href="#incidencies">Totes</a></div>${incRows(open.slice(0, 8))}</section>`;
  }
  const empty = !db.proveidors.length && !db.despeses.length && !db.preus.length && !db.incidencies.length;
  const curM = spentIn(periodRange(curPeriod('mes'))), prevM = spentIn(periodRange(shiftPeriod(curPeriod('mes'), -1)));
  const diff = prevM > 0 ? (curM - prevM) / prevM * 100 : null;
  const pend = db.despeses.filter(d => !d.pagat);
  const star = generalStar();
  const quick = `<div class="quick">${qb('new-despesa', 'receipt', 'Nova factura', true)}${qb('new-inc', 'alert', 'Incidència')}${qb('new-preu', 'tag', 'Nou preu')}${qb('go', 'cmp', 'Comparar', false, 'comparar')}</div>`;
  const sub = `${mes[0].toUpperCase() + mes.slice(1)} ${now.getFullYear()} · ${pl(open.length, 'incidència oberta', 'incidències obertes')}`;
  if (empty) return `${hello(sub)}${quick}
    <section class="sec"><h2>Comença en 3 passos</h2><div class="steps">
      <div class="step"><div class="n">1</div><h3>L'equip</h3><p>A Configuració, posa els noms de l'equip i les zones del rocòdrom, i envia'ls l'enllaç per entrar.</p><a class="btn line sm" href="#config">Configuració</a></div>
      <div class="step"><div class="n">2</div><h3>Proveïdors i preus</h3><p>Apunta el que et dona cada comercial per al mateix producte i la web els compara.</p><button class="btn line sm" data-act="new-preu">${ic('plus')}Preu</button></div>
      <div class="step"><div class="n">3</div><h3>Factures</h3><p>Puja la foto o el PDF: llegeix data, total, IVA i número sola.</p><button class="btn or sm" data-act="new-despesa">${ic('plus')}Factura</button></div>
    </div></section>`;
  const recent = [...db.despeses].sort((a, b) => (b.data || '').localeCompare(a.data || '')).slice(0, 5);
  return `${hello(sub)}
    <div class="home"><div>
      <div class="stats">
        ${stat('Aquest mes', eur(curM), diff == null ? 'sense dades del mes anterior' : `<span class="${diff > 0 ? 'up' : 'down'}">${pctTxt(diff)}</span> vs mes anterior`, true, 'receipt')}
        ${stat('Pendent de pagar', eur(sum(pend, d => d.total)), pl(pend.length, 'factura', 'factures'), false, 'clip')}
        ${stat('Aquest trimestre', eur(spentIn(periodRange(curPeriod('trimestre')))), '', false, 'chart')}
        ${stat('Aquest any', eur(spentIn(periodRange(curPeriod('any')))), '', false, 'chart')}
      </div>
      ${quick}
    </div>${reco}</div>
    <div class="cols-2">
      <section class="sec"><div class="sec-h"><h2>Anàlisi automàtic</h2></div>${alertsHTML(lastAlerts)}</section>
      <div>
        <section class="sec"><div class="sec-h"><h2>Proveïdor estrella</h2><a href="#proveidors">Rànquing</a></div>
          ${star ? `<div class="star-band"><div class="star-badge">${ic('star', 'fill')}</div><div><div class="k">${star.manual ? 'Escollit per tu' : 'Automàtic: més productes al millor preu'}</div><div class="n">${esc(provName(star.id))}</div></div></div>`
          : `<div class="empty" style="padding:24px">Afegeix preus de diferents proveïdors per saber qui és el millor.</div>`}
        </section>
        <section class="sec"><div class="sec-h"><h2>Últimes despeses</h2><a href="#despeses">Totes</a></div>
          ${recent.length ? `<div class="rows">${recent.map(d => `<button class="row" data-act="edit-despesa" data-id="${d.id}" style="grid-template-columns:minmax(0,1fr) auto"><span><span class="t">${esc(provName(d.proveidorId) || d.concepte || '—')}</span><div class="m">${fmtDate(d.data)}${d.concepte ? ' · ' + esc(d.concepte) : ''}</div></span><span class="r amt">${eur(d.total)}</span></button>`).join('')}</div>` : '<p class="muted">Encara no n\'hi ha.</p>'}
        </section>
      </div>
    </div>`;
};

/* ---------- CERCADOR GLOBAL ---------- */
function searchAll(q) {
  q = norm(q); if (q.length < 2) return null;
  const g = [];
  const add = (title, items) => { if (items.length) g.push([title, items.slice(0, 5)]); };
  add('Incidències', db.incidencies.filter(i => hit(q, i.titol, i.zona, i.descripcio, i.assignat)).map(i => [i.titol, [i.estat, i.zona].filter(Boolean).join(' · '), 'incidencia-' + i.id]));
  if (isAdmin()) {
    add('Productes', db.productes.filter(p => hit(q, p.nom, p.categoria)).map(p => { const b = pricesFor(p.id)[0]; return [p.nom, b ? `Millor preu ${eur(b.preu)} · ${provName(b.proveidorId)}` : p.categoria, 'producte-' + p.id]; }));
    add('Proveïdors', db.proveidors.filter(p => hit(q, p.nom, p.comercial, p.nif, p.ofereix, p.grup)).map(p => [p.nom, [isOficial(p) ? '' : p.estat, p.comercial, p.telefon].filter(Boolean).join(' · '), (isOficial(p) ? 'proveidor-' : 'candidat-') + p.id]));
    add('Despeses', db.despeses.filter(d => hit(q, d.concepte, d.numFactura, provName(d.proveidorId))).sort((a, b) => (b.data || '').localeCompare(a.data || '')).map(d => [`${provName(d.proveidorId) || d.concepte} · ${eur(d.total)}`, `${fmtDate(d.data)}${d.numFactura ? ' · Nº ' + d.numFactura : ''}`, 'despeses', q]));
    add('Projectes', db.projectes.filter(p => hit(q, p.nom, p.notes)).map(p => [p.nom, projEst(p), 'projecte-' + p.id]));
  }
  add('Material', db.materials.filter(m => hit(q, prodName(m.producteId), m.zona, m.notes)).map(m => [prodName(m.producteId), `${fmtDate(m.data)} · ${fmtNum(m.quantitat)} ${PR(m.producteId)?.unitat || ''}`, 'material', q]));
  return g;
}
function bindSearch() {
  const inp = $('#gsearch'), res = $('#gres');
  const mark = (t, q) => { const s = esc(t), i = norm(t).indexOf(q); return i < 0 ? s : esc(t.slice(0, i)) + '<mark>' + esc(t.slice(i, i + q.length)) + '</mark>' + esc(t.slice(i + q.length)); };
  const show = () => {
    const q = norm(inp.value), g = searchAll(q);
    if (!g) { res.hidden = true; return; }
    res.innerHTML = g.length ? g.map(([t, items]) => `<h4>${t}</h4>${items.map(([a, b, h, qq]) => `<button data-gh="${esc(h)}" ${qq ? `data-gq="${esc(qq)}"` : ''}><b>${mark(a, q)}</b>${b ? `<small>${esc(b)}</small>` : ''}</button>`).join('')}`).join('') : '<div class="none">No he trobat res.</div>';
    res.hidden = false;
  };
  inp.addEventListener('input', show);
  inp.addEventListener('focus', show);
  inp.addEventListener('keydown', e => { if (e.key === 'Escape') { inp.value = ''; res.hidden = true; inp.blur(); } if (e.key === 'Enter') { const f = $('button', res); if (f) f.click(); } });
  res.addEventListener('click', e => {
    const b = e.target.closest('[data-gh]'); if (!b) return;
    const h = b.dataset.gh; if (b.dataset.gq) state.q[h] = b.dataset.gq;
    inp.value = ''; res.hidden = true; inp.blur(); go(h);
  });
  document.addEventListener('click', e => { if (!e.target.closest('.srch')) res.hidden = true; });
}

/* ---------- INCIDÈNCIES ---------- */
VIEWS.incidencies = () => {
  const q = qOf(), f = state.inc;
  const base = db.incidencies.filter(i => hit(q, i.titol, i.descripcio, i.zona, i.assignat, i.creatPer)).filter(i => !f.zona || i.zona === f.zona).filter(i => !f.meves || i.assignat === me());
  const cnt = { obertes: base.filter(i => i.estat !== 'Feta').length, curs: base.filter(i => i.estat === 'En curs').length, fetes: base.filter(i => i.estat === 'Feta').length, totes: base.length };
  const list = sortInc(base.filter(i => f.estat === 'obertes' ? i.estat !== 'Feta' : f.estat === 'curs' ? i.estat === 'En curs' : f.estat === 'fetes' ? i.estat === 'Feta' : true));
  const segB = (k, l) => `<button class="${f.estat === k ? 'on' : ''}" data-act="inc-f" data-k="estat" data-v="${k}">${l}<span class="n">${cnt[k]}</span></button>`;
  return `${ph('Incidències', 'Avaries i feines pendents del rocòdrom. Qualsevol de l\'equip les pot avisar i resoldre.', `<button class="btn or keep" data-act="new-inc">${ic('plus')}Avisar</button>`)}
    <div class="seg">${segB('obertes', 'Obertes')}${segB('curs', 'En curs')}${segB('fetes', 'Fetes')}${segB('totes', 'Totes')}</div>
    <div class="toolbar">${searchBox('Cerca per títol, zona, persona…')}
      <select data-incf="zona" aria-label="Zona"><option value="">Totes les zones</option>${zones().map(z => `<option ${f.zona === z ? 'selected' : ''}>${esc(z)}</option>`).join('')}</select>
      <button class="chip ${f.meves ? 'on' : ''}" data-act="inc-f" data-k="meves">Assignades a mi</button>
    </div>
    ${incRows(list, { emptyT: f.estat === 'fetes' ? 'Cap incidència feta' : 'Cap incidència', empty: q || f.zona || f.meves ? 'Cap incidència amb aquests filtres.' : f.estat === 'obertes' ? 'No hi ha res pendent. Bona feina!' : 'Encara no n\'hi ha.' })}`;
};
VIEWS.incidencia = () => {
  const i = INC(state.param);
  if (!i) return `${back('incidencies', 'Incidències')}${emptyBox('Incidència no trobada', "Potser s'ha esborrat.")}`;
  const hist = [...(i.historial || [])].reverse();
  const acts = i.estat === 'Feta'
    ? btn('inc-reopen', 'Reobrir', 'line', 'refresh', `data-id="${i.id}"`)
    : (i.estat !== 'En curs' ? btn('inc-start', i.assignat === me() ? 'Començar' : "M'hi poso jo", 'ink', 'play', `data-id="${i.id}"`) : '') + btn('inc-done', 'Marcar feta', 'or', 'check', `data-id="${i.id}"`);
  const mats = db.materials.filter(m => m.incidenciaId === i.id);
  return `${back('incidencies', 'Incidències')}
    <div class="inc-head"><span class="tape ${URG_T[i.urgencia] || ''}">${esc(i.urgencia || 'Normal')}</span><span class="tape ${EST_T[i.estat] || ''}">${esc(i.estat || 'Pendent')}</span>${i.zona ? `<span class="tape">${esc(i.zona)}</span>` : ''}</div>
    ${ph(esc(i.titol), `Avisada per ${esc(i.creatPer || '—')} · ${ago(i.creat)}${i.assignat ? ` · Assignada a <b>${esc(i.assignat)}</b>` : ' · Sense assignar'}`, `<button class="btn line keep" data-act="edit-inc" data-id="${i.id}">${ic('edit')}Editar</button>`)}
    <div class="cols-2">
      <div>
        ${i.descripcio ? `<p style="white-space:pre-wrap;margin-top:0">${esc(i.descripcio)}</p>` : ''}
        ${(i.fotos || []).length ? `<div class="thumbs">${i.fotos.map(f => `<button class="thumb" data-act="file" data-fid="${f.id}" data-thumb="${f.id}" data-type="${esc(f.type)}" aria-label="Veure foto">${ic('image')}</button>`).join('')}</div>` : ''}
        <div class="big-actions">${acts}${btn('inc-comment', 'Comentar', 'line', 'msg', `data-id="${i.id}"`)}${btn('new-mat', 'Material utilitzat', 'line', 'box', `data-inc="${i.id}"`)}</div>
        ${mats.length ? `<section class="sec"><h2>Material utilitzat</h2><div class="rows">${mats.map(m => `<div class="row" style="grid-template-columns:minmax(0,1fr) auto;cursor:default"><span><span class="t">${esc(prodName(m.producteId))}</span><div class="m">${esc(m.creatPer || '')} · ${fmtDate(m.data)}</div></span><span class="r amt">${fmtNum(m.quantitat)} ${esc(PR(m.producteId)?.unitat || '')}</span></div>`).join('')}</div></section>` : ''}
      </div>
      <section><h2>Historial</h2>
        <ul class="timeline">${hist.map(h => `<li class="${h.tipus === 'estat' ? 'st' : ''}"><div class="w"><b>${esc(h.per)}</b> · ${ago(h.t)}</div><div class="tx">${esc(h.tx)}</div></li>`).join('')}
          <li class="st"><div class="w"><b>${esc(i.creatPer || '—')}</b> · ${ago(i.creat)}</div><div class="tx">Ha avisat la incidència</div></li></ul>
        ${isAdmin() ? `<p><button class="btn danger sm" data-act="del-inc" data-id="${i.id}">${ic('trash')}Esborrar incidència</button></p>` : ''}
      </section>
    </div>`;
};

/* ---------- PREUS ---------- */
VIEWS.preus = () => {
  const q = qOf(), cat = state.pf.cat;
  const rows = db.productes.filter(p => hit(q, p.nom, p.categoria, ...pricesFor(p.id).map(o => provName(o.proveidorId)))).filter(p => !cat || p.categoria === cat).sort((a, b) => a.nom.localeCompare(b.nom, 'ca'));
  const body = !db.productes.length ? emptyBox('Cap producte encara', 'Afegeix el preu que et dona cada comercial. Si poses el mateix producte amb diferents proveïdors, aquí veuràs qui és el més barat.', `<button class="btn or" data-act="new-preu">${ic('plus')}Primer preu</button>`)
    : !rows.length ? emptyBox('Sense resultats', 'Prova amb una altra cerca.')
    : `<div class="tbl cards"><table><thead><tr><th>Producte</th><th class="num">Millor preu</th><th>Proveïdor estrella</th><th class="num">Proveïdors</th><th>Diferència</th></tr></thead>
      <tbody>${rows.map(p => {
        const ps = pricesFor(p.id), best = ps[0], worst = ps[ps.length - 1], st = starFor(p.id);
        const spread = best && ps.length > 1 && best.preu > 0 ? (worst.preu - best.preu) / best.preu * 100 : null;
        return `<tr data-h="producte-${p.id}"><td class="first">${esc(p.nom)}<div class="s">${esc(p.categoria)} · per ${esc(p.unitat)}</div></td>
          <td class="num" data-l="Millor preu">${best ? `<b>${eur(best.preu)}</b><div class="s">${esc(provName(best.proveidorId))}</div>` : '—'}</td>
          <td data-l="Estrella">${st ? `<span class="star">${ic('star', 'fill').replace('class="i ', 'style="width:15px;height:15px;vertical-align:-2px" class="i ')}</span> ${esc(provName(st.id))}${st.manual ? '' : ' <span class="s">(suggerit)</span>'}` : '—'}</td>
          <td class="num" data-l="Proveïdors">${ps.length}</td>
          <td data-l="Diferència">${spread != null ? `<span class="tape ${spread > 20 ? 't-bad' : 't-warn'}">fins a ${pctTxt(spread)}</span>` : ps.length === 1 ? '<span class="tape">només 1</span>' : ''}</td></tr>`;
      }).join('')}</tbody></table></div>`;
  return `${ph('Preus', "Toca un producte per veure tots els preus i escollir el proveïdor estrella.", `${btn('new-prod', 'Producte', 'line', 'plus')}<button class="btn or keep" data-act="new-preu">${ic('plus')}Preu</button>`)}
    <div class="toolbar">${searchBox('Cerca producte o proveïdor…')}<select data-pfilter="cat" aria-label="Categoria"><option value="">Totes les categories</option>${db.config.categories.map(c => `<option ${cat === c ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select></div>${body}`;
};
VIEWS.producte = () => {
  const p = PR(state.param);
  if (!p) return `${back('preus', 'Preus')}${emptyBox('Producte no trobat', '')}`;
  const ps = pricesFor(p.id), best = ps[0], st = starFor(p.id), hist = historyFor(p.id).reverse();
  const used = sum(db.materials.filter(m => m.producteId === p.id), m => m.quantitat);
  return `${back('preus', 'Preus')}
    ${ph(esc(p.nom), `${esc(p.categoria)} · preus per ${esc(p.unitat)} sense IVA${used ? ` · ${fmtNum(used)} ${esc(p.unitat)} utilitzats` : ''}`, `${btn('edit-prod', 'Editar', 'line', 'edit', `data-id="${p.id}"`)}<button class="btn or keep" data-act="new-preu" data-prod="${p.id}">${ic('plus')}Preu</button>`)}
    ${st ? `<div class="star-band"><div class="star-badge">${ic('star', 'fill')}</div><div><div class="k">${st.manual ? 'Proveïdor estrella escollit per tu' : 'Proveïdor estrella suggerit: el més barat'}</div><div class="n">${esc(provName(st.id))}</div></div></div>` : ''}
    ${!ps.length ? emptyBox('Sense preus', 'Afegeix el primer preu per a aquest producte.', `<button class="btn or" data-act="new-preu" data-prod="${p.id}">${ic('plus')}Preu</button>`) : `
    <section class="sec"><h2>Preus actuals</h2><div class="tbl cards"><table>
      <thead><tr><th>Proveïdor</th><th class="num">Preu</th><th>Comparat amb el millor</th><th>Tendència</th><th>Data</th><th></th></tr></thead>
      <tbody>${ps.map((o, i) => {
        const d = best.preu > 0 ? (o.preu - best.preu) / best.preu * 100 : 0, t = trendFor(p.id, o.proveidorId), on = st && st.manual && st.id === o.proveidorId;
        return `<tr><td class="first"><a href="#${isOficial(P(o.proveidorId)) ? 'proveidor' : 'candidat'}-${o.proveidorId}">${esc(provName(o.proveidorId))}</a>${isOficial(P(o.proveidorId)) ? '' : ' <span class="tape t-warn">candidat</span>'}</td>
          <td class="num ${i === 0 && ps.length > 1 ? 'best' : ''}" data-l="Preu"><b>${eur(o.preu)}</b></td>
          <td data-l="Comparat">${i === 0 ? (ps.length > 1 ? '<span class="tape t-ok">Millor preu</span>' : '<span class="tape">Únic</span>') : `<span class="tape t-bad">${pctTxt(d)} · ${eur(o.preu - best.preu)}</span>`}</td>
          <td data-l="Tendència">${t == null ? '<span class="s">—</span>' : `<span class="${t > 0 ? 'up' : t < 0 ? 'down' : ''}">${t > 0 ? '▲' : t < 0 ? '▼' : '='} ${pctTxt(t)}</span>`}</td>
          <td data-l="Data">${fmtDate(o.data)} <span class="s">${o.font}</span></td>
          <td class="act"><button class="star-btn ${on ? 'on' : ''}" data-act="star-prod" data-prod="${p.id}" data-prov="${o.proveidorId}">${ic('star', on ? 'fill' : '')}${on ? 'Estrella' : 'Fer estrella'}</button></td></tr>`;
      }).join('')}</tbody></table></div></section>
    <section class="sec"><h2>Historial</h2><div class="tbl cards"><table>
      <thead><tr><th>Proveïdor</th><th>Data</th><th class="num">Preu</th><th>Origen</th><th></th></tr></thead>
      <tbody>${hist.map(o => `<tr><td class="first">${esc(provName(o.proveidorId))}</td><td data-l="Data">${fmtDate(o.data)}</td><td class="num" data-l="Preu">${eur(o.preu)}</td>
        <td data-l="Origen"><span class="tape ${o.font === 'factura' ? 't-ink' : ''}">${o.font}</span>${o.notes ? `<div class="s">${esc(o.notes)}</div>` : ''}</td>
        <td class="act">${o.font === 'pressupost' ? `<button class="ibtn" data-act="edit-preu" data-id="${o.id}" aria-label="Editar">${ic('edit')}</button><button class="ibtn del" data-act="del-preu" data-id="${o.id}" aria-label="Esborrar">${ic('trash')}</button>` : `<button class="ibtn" data-act="edit-despesa" data-id="${o.despesaId}" aria-label="Obrir factura">${ic('receipt')}</button>`}</td></tr>`).join('')}</tbody></table></div></section>`}
    <p style="margin-top:24px"><button class="btn danger sm" data-act="del-prod" data-id="${p.id}">${ic('trash')}Esborrar producte</button></p>`;
};

/* ---------- PROVEÏDORS ---------- */
VIEWS.proveidors = () => {
  const q = qOf(), stats = provStats(), gs = generalStar();
  const rows = stats.filter(s => { const p = P(s.id); return hit(q, p.nom, p.comercial, p.ofereix, p.nif); });
  const nc = candidats().filter(p => p.estat !== 'Descartat').length;
  const body = !db.proveidors.filter(isOficial).length ? emptyBox('Cap proveïdor oficial encara', 'Afegeix les empreses i comercials amb qui treballes.', `<button class="btn or" data-act="new-prov">${ic('plus')}Proveïdor</button>`)
    : !rows.length ? emptyBox('Sense resultats', 'Prova amb una altra cerca.')
    : `<div class="tbl cards"><table><thead><tr><th>Proveïdor</th><th class="num">Productes</th><th class="num">Millor preu a</th><th class="num">Diferència mitjana</th><th class="num">Gastat</th><th>Contacte</th></tr></thead>
      <tbody>${rows.map((s, i) => { const p = P(s.id); return `<tr data-h="proveidor-${p.id}">
        <td class="first">${gs && gs.id === p.id ? `<span class="star">${ic('star', 'fill').replace('class="i ', 'style="width:15px;height:15px;vertical-align:-2px" class="i ')}</span> ` : ''}${i + 1}. ${esc(p.nom)}${p.ofereix ? `<div class="s">${esc(p.ofereix)}</div>` : ''}</td>
        <td class="num" data-l="Productes">${s.productes}</td>
        <td class="num" data-l="Millor preu a">${s.wins ? `<span class="tape t-ok">${s.wins}</span>` : '0'}</td>
        <td class="num" data-l="Diferència mitjana">${s.avgDiff == null ? '—' : s.avgDiff < 0.5 ? '<span class="down">el més barat</span>' : `<span class="up">${pctTxt(s.avgDiff)}</span>`}</td>
        <td class="num" data-l="Gastat">${eur(s.gastat)}${s.pendent ? `<div class="s up">${eur(s.pendent)} pendent</div>` : ''}</td>
        <td data-l="Contacte">${esc(p.comercial)}${p.telefon ? `<div class="s">${esc(p.telefon)}</div>` : ''}</td></tr>`; }).join('')}</tbody></table></div>`;
  return `${ph('Proveïdors', 'Rànquing: primer qui guanya en més productes, després qui té la diferència mitjana més baixa.', `${btn('go', 'Comparar', 'ink', 'cmp', 'data-h="comparar"')}<button class="btn or keep" data-act="new-prov">${ic('plus')}Proveïdor</button>`)}
    ${db.proveidors.length ? `<div class="star-band" style="margin-bottom:18px"><div class="star-badge">${ic('star', 'fill')}</div><div style="flex:1"><div class="k">Proveïdor estrella general · ${gs?.manual ? 'escollit per tu' : 'automàtic'}</div><div class="n">${gs ? esc(provName(gs.id)) : '—'}</div>
      <select class="sel" data-genstar aria-label="Escollir proveïdor estrella"><option value="">Automàtic (suggeriment)</option>${db.proveidors.filter(isOficial).map(p => `<option value="${p.id}" ${db.config.estrellaId === p.id ? 'selected' : ''}>${esc(p.nom)}</option>`).join('')}</select></div></div>` : ''}
    ${nc ? `<div class="alerts" style="margin-bottom:16px"><a class="alert info" href="#pendents" style="text-decoration:none"><span class="ai">${ic('phone')}</span><span><b>${pl(nc, 'proveïdor candidat', 'proveïdors candidats')} per contactar</b><span class="x">No són oficials fins que tu ho decideixis.</span></span>${ic('next')}</a></div>` : ''}
    <div class="toolbar">${searchBox('Cerca proveïdor, comercial, NIF…')}</div>${body}`;
};
VIEWS.proveidor = () => {
  const p = P(state.param);
  if (!p) return `${back('proveidors', 'Proveïdors')}${emptyBox('Proveïdor no trobat', '')}`;
  if (!isOficial(p)) { state.param = p.id; return VIEWS.candidat(); }
  const s = provStats().find(x => x.id === p.id), gs = generalStar();
  const prods = db.productes.map(pr => { const ps = pricesFor(pr.id), mine = ps.find(o => o.proveidorId === p.id); return mine ? { pr, mine, best: ps[0], n: ps.length } : null; }).filter(Boolean).sort((a, b) => a.pr.nom.localeCompare(b.pr.nom, 'ca'));
  const contact = [p.comercial && `<b>${esc(p.comercial)}</b>`, p.telefon && `<a href="tel:${esc(p.telefon.replace(/\s/g, ''))}">${esc(p.telefon)}</a>`, p.email && `<a href="mailto:${esc(p.email)}">${esc(p.email)}</a>`, p.web && `<a href="${esc(/^https?:/.test(p.web) ? p.web : 'https://' + p.web)}" target="_blank" rel="noopener">${esc(p.web)}</a>`, p.nif && `NIF ${esc(p.nif)}`].filter(Boolean).join(' · ');
  return `${back('proveidors', 'Proveïdors')}
    ${ph(`${gs && gs.id === p.id ? '★ ' : ''}${esc(p.nom)}`, `${contact || 'Sense dades de contacte'}${p.ofereix ? `<br>${esc(p.ofereix)}` : ''}`, `${btn('edit-prov', 'Editar', 'line', 'edit', `data-id="${p.id}"`)}<button class="btn or keep" data-act="new-preu" data-prov="${p.id}">${ic('plus')}Preu</button>`)}
    <div class="stats">${stat('Gastat', eur(s.gastat), pl(s.factures, 'factura', 'factures'), true)}${stat('Productes', s.productes)}${stat('Millor preu a', s.wins, 'productes')}${stat('Pendent', eur(s.pendent))}</div>
    <section class="sec"><h2>Productes i preus</h2>
    ${prods.length ? `<div class="tbl cards"><table><thead><tr><th>Producte</th><th class="num">El seu preu</th><th class="num">Millor del mercat</th><th>Diferència</th></tr></thead>
      <tbody>${prods.map(({ pr, mine, best, n }) => { const d = best.preu > 0 ? (mine.preu - best.preu) / best.preu * 100 : 0; const st = starFor(pr.id); return `<tr data-h="producte-${pr.id}">
        <td class="first">${st && st.id === p.id ? '★ ' : ''}${esc(pr.nom)}<div class="s">per ${esc(pr.unitat)} · ${fmtDate(mine.data)}</div></td>
        <td class="num ${best.proveidorId === p.id && n > 1 ? 'best' : ''}" data-l="El seu preu"><b>${eur(mine.preu)}</b></td>
        <td class="num" data-l="Millor">${eur(best.preu)}<div class="s">${esc(provName(best.proveidorId))}</div></td>
        <td data-l="Diferència">${n === 1 ? '<span class="tape">únic</span>' : best.proveidorId === p.id ? '<span class="tape t-ok">el més barat</span>' : `<span class="tape t-bad">${pctTxt(d)}</span>`}</td></tr>`; }).join('')}</tbody></table></div>` : emptyBox('Sense preus', "Encara no tens cap preu d'aquest proveïdor.")}
    </section>
    <section class="sec"><h2>Factures</h2>${despesesTable(db.despeses.filter(d => d.proveidorId === p.id))}</section>
    <p style="margin-top:24px"><button class="btn danger sm" data-act="del-prov" data-id="${p.id}">${ic('trash')}Esborrar proveïdor</button></p>`;
};
VIEWS.comparar = () => {
  const stats = provStats().filter(s => s.productes > 0);
  if (stats.length < 2) return `${back('proveidors', 'Proveïdors')}${ph('Comparar proveïdors')}${emptyBox('Calen preus de 2 proveïdors', 'Afegeix preus del mateix producte a diferents proveïdors per posar-los cara a cara.', `<button class="btn or" data-act="new-preu">${ic('plus')}Preu</button>`)}`;
  state.cmp = state.cmp.filter(id => stats.some(s => s.id === id));
  if (!state.cmp.length) state.cmp = stats.slice(0, 3).map(s => s.id);
  const sel = state.cmp;
  const rows = db.productes.map(pr => {
    const ps = pricesFor(pr.id), cells = sel.map(id => ps.find(o => o.proveidorId === id) || null);
    if (!cells.some(Boolean)) return null;
    const pres = cells.filter(Boolean);
    return { pr, cells, min: Math.min(...pres.map(o => o.preu)), many: pres.length > 1, all: pres.length === sel.length };
  }).filter(Boolean).sort((a, b) => a.pr.nom.localeCompare(b.pr.nom, 'ca'));
  const wins = sel.map((id, i) => rows.filter(r => r.many && r.cells[i] && r.cells[i].preu === r.min).length);
  const common = rows.filter(r => r.all), basket = sel.map((id, i) => sum(common, r => r.cells[i].preu)), minB = Math.min(...basket), maxW = Math.max(...wins);
  return `${back('proveidors', 'Proveïdors')}${ph('Comparar proveïdors', 'Tria fins a 5 proveïdors per posar-los cara a cara.')}
    <div class="chips">${stats.map(s => `<button class="chip ${sel.includes(s.id) ? 'on' : ''}" data-act="cmp" data-id="${s.id}">${esc(provName(s.id))}</button>`).join('')}</div>
    ${sel.length < 2 ? emptyBox('Tria almenys 2 proveïdors', '') : `
    <div class="stats" style="grid-template-columns:repeat(${sel.length},minmax(0,1fr))">${sel.map((id, i) => stat(esc(provName(id)), wins[i], 'productes al millor preu', wins[i] === maxW && maxW > 0)).join('')}</div>
    <section class="sec"><div class="tbl scroll"><table class="matrix">
      <thead><tr><th>Producte</th>${sel.map(id => `<th>${esc(provName(id))}</th>`).join('')}</tr></thead>
      <tbody>${rows.map(r => `<tr data-h="producte-${r.pr.id}"><td><b>${esc(r.pr.nom)}</b><div class="s">per ${esc(r.pr.unitat)}</div></td>${r.cells.map(c => c ? `<td class="${r.many && c.preu === r.min ? 'best' : ''}"><b>${eur(c.preu)}</b>${c.preu > r.min ? `<div class="s up">${pctTxt((c.preu - r.min) / r.min * 100)}</div>` : ''}</td>` : '<td class="none" title="Sense preu: demana pressupost">—</td>').join('')}</tr>`).join('')}</tbody>
      ${common.length ? `<tfoot><tr><td>Cistella comuna (${common.length})</td>${basket.map(b => `<td><b>${eur(b)}</b>${b > minB ? `<div class="s">+${eur(b - minB)}</div>` : ''}</td>`).join('')}</tr></tfoot>` : ''}
    </table></div></section>
    <p class="tiny">La cistella comuna suma els productes que tenen preu de tots els proveïdors triats: diu qui és més barat si ho compres tot al mateix lloc. Un guió vol dir que falta aquest preu.</p>`}`;
};

/* ---------- PENDENTS DE CONTACTAR ---------- */
const contactLinks = p => [
  p.telefon && `<a class="btn line sm" href="tel:${esc(p.telefon.replace(/\s/g, ''))}">${ic('phone')}${esc(p.telefon)}</a>`,
  p.email && `<a class="btn line sm" href="mailto:${esc(p.email)}">${ic('msg')}${esc(p.email)}</a>`,
  p.web && `<a class="btn line sm" href="${esc(/^https?:/.test(p.web) ? p.web : 'https://' + p.web)}" target="_blank" rel="noopener">${ic('link')}Web</a>`
].filter(Boolean).join('');
VIEWS.pendents = () => {
  const f = state.candF || 'oberts', q = qOf();
  const all = candidats().filter(p => hit(q, p.nom, p.grup, p.ofereix, p.motiu, p.poblacio));
  const cnt = k => k === 'oberts' ? all.filter(p => p.estat !== 'Descartat').length : all.filter(p => p.estat === k).length;
  const list = all.filter(p => f === 'oberts' ? p.estat !== 'Descartat' : p.estat === f)
    .sort((a, b) => (b.prioritat === 'Primer') - (a.prioritat === 'Primer') || a.nom.localeCompare(b.nom, 'ca'));
  const grups = [...CAND_GRUPS, ...new Set(list.map(p => p.grup).filter(g => g && !CAND_GRUPS.includes(g)))];
  const segB = (k, l) => `<button class="${f === k ? 'on' : ''}" data-act="cand-f" data-v="${k}">${l}<span class="n">${cnt(k)}</span></button>`;
  const row = p => `<a class="row" href="#candidat-${p.id}" style="grid-template-columns:minmax(0,1fr) auto">
    <span><span class="t">${esc(p.nom)}</span>${p.prioritat === 'Primer' ? ' <span class="tape t-or">Primer</span>' : ''}
      <div class="m">${esc([p.poblacio, p.ofereix].filter(Boolean).join(' · '))}</div>
      ${p.motiu ? `<div class="m" style="color:var(--ink)">${esc(p.motiu)}</div>` : ''}</span>
    <span class="r"><span class="tape ${CAND_T[p.estat] || ''}">${esc(p.estat)}</span><div class="tiny" style="margin-top:6px">${checkCount(p)}/${CAND_CHECK.length} preguntes</div></span></a>`;
  return `${ph('Pendents de contactar', 'Proveïdors candidats. No són oficials ni surten al rànquing fins que els facis oficials.', `<button class="btn or keep" data-act="new-cand">${ic('plus')}Candidat</button>`)}
    <details class="sheet pad" style="margin-bottom:16px" ${candidats().some(p => p.estat === 'Pendent de contactar') ? 'open' : ''}><summary style="cursor:pointer;font-weight:700">Quan hi truquis</summary>
      <p style="margin:10px 0 6px">Demana per la persona que porta els <b>comptes d'empresa</b>. Demana un <b>pressupost d'una compra real</b> i, de passada:</p>
      <ul style="margin:0;padding-left:20px"><li>si et poden assignar un <b>comercial de referència</b></li><li>quina <b>tarifa</b> tindríeu com a empresa</li><li>com funcionen els <b>lliuraments</b> i les <b>devolucions</b></li></ul>
      <p class="tiny" style="margin:8px 0 0">Així compares el cost real i també qui et resol un imprevist de divendres.</p></details>
    <div class="seg">${segB('oberts', 'Oberts')}${CAND_EST.map(e => segB(e, { 'Pendent de contactar': 'Per trucar', Contactat: 'Contactats', 'Pressupost demanat': 'Pressupost demanat', 'Pressupost rebut': 'Pressupost rebut', Descartat: 'Descartats' }[e])).join('')}</div>
    <div class="toolbar">${searchBox('Cerca candidat, especialitat, població…')}</div>
    ${!list.length ? emptyBox(f === 'oberts' ? 'Cap proveïdor pendent' : 'Cap candidat en aquest estat', 'Afegeix empreses que vulguis contactar abans de decidir si hi treballeu.', `<button class="btn or" data-act="new-cand">${ic('plus')}Candidat</button>`)
      : grups.map(g => { const ps = list.filter(p => (CAND_GRUPS.includes(p.grup) || !CAND_GRUPS.includes(g) ? p.grup === g : false) || (g === 'Altres' && !p.grup)); return ps.length ? `<section class="sec" style="margin-top:18px"><div class="sec-h"><h2>${esc(g)}</h2></div><div class="rows">${ps.map(row).join('')}</div></section>` : ''; }).join('')}`;
};
VIEWS.candidat = () => {
  const p = P(state.param);
  if (!p) return `${back('pendents', 'Pendents')}${emptyBox('Candidat no trobat', '')}`;
  if (isOficial(p)) { state.param = p.id; return VIEWS.proveidor(); }
  const ps = db.productes.map(pr => { const o = pricesFor(pr.id).find(x => x.proveidorId === p.id); return o ? { pr, o, best: pricesFor(pr.id)[0] } : null; }).filter(Boolean);
  const hist = [...(p.seguiment || [])].reverse();
  return `${back('pendents', 'Pendents de contactar')}
    <div class="inc-head"><span class="tape ${CAND_T[p.estat] || ''}">${esc(p.estat)}</span>${p.prioritat === 'Primer' ? '<span class="tape t-or">Primer</span>' : ''}${p.grup ? `<span class="tape">${esc(p.grup)}</span>` : ''}</div>
    ${ph(esc(p.nom), esc([p.poblacio, p.ofereix].filter(Boolean).join(' · ')), `${btn('edit-prov', 'Editar', 'line', 'edit', `data-id="${p.id}"`)}<button class="btn or keep" data-act="cand-oficial" data-id="${p.id}">${ic('check')}Fer oficial</button>`)}
    ${p.motiu ? `<div class="sheet pad" style="margin-bottom:14px"><div class="tiny">Per què el tenim en compte</div><div style="margin-top:2px">${esc(p.motiu)}</div></div>` : ''}
    <div class="big-actions" style="margin-top:0">${contactLinks(p) || '<span class="muted small">Sense dades de contacte.</span>'}</div>
    <div class="cols-2">
      <div>
        <section class="sec" style="margin-top:6px"><h2>Estat</h2>
          <div class="seg" role="group" aria-label="Estat del contacte">${CAND_EST.map(e => `<button class="${p.estat === e ? 'on' : ''}" data-act="cand-estat" data-id="${p.id}" data-v="${e}">${e}</button>`).join('')}</div></section>
        <section class="sec" style="margin-top:14px"><h2>Què has de preguntar · ${checkCount(p)}/${CAND_CHECK.length}</h2>
          <div class="rows">${CAND_CHECK.map(([k, l]) => `<label class="row" style="grid-template-columns:auto minmax(0,1fr)"><input type="checkbox" data-candcheck="${k}" data-id="${p.id}" ${p.check && p.check[k] ? 'checked' : ''} style="width:22px;height:22px;accent-color:var(--or)"><span>${l}</span></label>`).join('')}</div></section>
        <section class="sec"><div class="sec-h"><h2>Pressupostos</h2><button class="link" data-act="new-preu" data-prov="${p.id}">＋ Afegir preu</button></div>
          ${ps.length ? `<div class="rows">${ps.map(({ pr, o, best }) => `<a class="row" href="#producte-${pr.id}" style="grid-template-columns:minmax(0,1fr) auto"><span><span class="t">${esc(pr.nom)}</span><div class="m">${best.proveidorId === p.id ? 'El més barat que tenim' : `Millor: ${eur(best.preu)} a ${esc(provName(best.proveidorId))}`}</div></span><span class="r amt">${eur(o.preu)}</span></a>`).join('')}</div>`
          : '<p class="muted small">Quan et donin preus, apunta\'ls aquí i es compararan amb la resta de proveïdors.</p>'}</section>
      </div>
      <section class="sec" style="margin-top:6px"><div class="sec-h"><h2>Seguiment</h2><button class="link" data-act="cand-nota" data-id="${p.id}">＋ Nota</button></div>
        ${hist.length ? `<ul class="timeline">${hist.map(h => `<li class="${h.tipus === 'estat' ? 'st' : ''}"><div class="w"><b>${esc(h.per)}</b> · ${ago(h.t)}</div><div class="tx">${esc(h.tx)}</div></li>`).join('')}</ul>` : '<p class="muted small">Apunta aquí què t\'han dit a cada trucada.</p>'}
        <p style="margin-top:18px;display:flex;gap:8px;flex-wrap:wrap">${p.estat !== 'Descartat' ? `<button class="btn line sm" data-act="cand-estat" data-id="${p.id}" data-v="Descartat">${ic('x')}Descartar</button>` : ''}<button class="btn danger sm" data-act="del-prov" data-id="${p.id}">${ic('trash')}Esborrar</button></p>
      </section>
    </div>`;
};

/* ---------- DESPESES ---------- */
const emptyF = () => ({ per: '', proj: '', prov: '', cat: '', estat: '', adj: '' });
VIEWS.despeses = () => {
  const q = qOf(), f = state.f;
  const perR = f.per === 'mes' ? periodRange(curPeriod('mes')) : f.per === 'mesant' ? periodRange(shiftPeriod(curPeriod('mes'), -1)) : f.per === 'trim' ? periodRange(curPeriod('trimestre')) : f.per === 'any' ? periodRange(curPeriod('any')) : null;
  const list = db.despeses
    .filter(d => hit(q, d.concepte, provName(d.proveidorId), d.numFactura, d.notes, projName(d.projecteId), d.creatPer, ...(d.linies || []).map(l => prodName(l.producteId))))
    .filter(d => !perR || inRange(d.data, perR))
    .filter(d => !f.proj || (f.proj === '_none' ? !d.projecteId : d.projecteId === f.proj))
    .filter(d => !f.prov || d.proveidorId === f.prov)
    .filter(d => !f.cat || d.categoria === f.cat)
    .filter(d => !f.estat || (f.estat === 'pagada' ? d.pagat : f.estat === 'revisar' ? d.revisada === false : !d.pagat))
    .filter(d => !f.adj || (f.adj === 'si' ? (d.fitxers || []).length : !(d.fitxers || []).length));
  const anyF = Object.values(f).some(Boolean) || q;
  const sel = (k, opts, all) => `<select data-filter="${k}" aria-label="${all}"><option value="">${all}</option>${opts.map(([v, l]) => `<option value="${esc(v)}" ${f[k] === v ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select>`;
  return `${ph('Despeses', 'Factures i tiquets de manteniment. Toca l\'estat per marcar-les com a pagades.', `<button class="btn or keep" data-act="new-despesa">${ic('plus')}Factura</button>`)}
    <div class="toolbar">${searchBox('Cerca proveïdor, concepte, nº, producte…')}
      ${sel('per', [['mes', 'Aquest mes'], ['mesant', 'Mes passat'], ['trim', 'Aquest trimestre'], ['any', 'Aquest any']], 'Tot el temps')}
      ${sel('proj', [['_none', 'Sense projecte'], ...db.projectes.map(p => [p.id, p.nom])], 'Tots els projectes')}
      ${sel('prov', db.proveidors.map(p => [p.id, p.nom]).sort((a, b) => a[1].localeCompare(b[1], 'ca')), 'Tots els proveïdors')}
      ${sel('cat', db.config.categories.map(c => [c, c]), 'Totes les categories')}
      ${sel('estat', [['pagada', 'Pagades'], ['pendent', 'Pendents de pagar'], ['revisar', 'Per revisar']], 'Tots els estats')}
      ${sel('adj', [['si', 'Amb factura adjunta'], ['no', 'Sense factura adjunta']], 'Amb i sense adjunt')}
      ${anyF ? `<button class="btn ghost" data-act="clear-f">${ic('x')}Treure filtres</button>` : ''}
    </div>
    ${despesesTable(list, { empty: anyF ? 'Cap despesa amb aquests filtres.' : 'Afegeix la primera factura: fes-li una foto o puja el PDF.' })}`;
};

/* ---------- PROJECTES ---------- */
VIEWS.projectes = () => {
  const f = state.projF || 'tots';
  const all = [...db.projectes].sort((a, b) => a.nom.localeCompare(b.nom, 'ca'));
  const cnt = e => all.filter(p => projEst(p) === e).length;
  const noProj = db.despeses.filter(d => !d.projecteId);
  const card = p => {
    const ds = db.despeses.filter(d => d.projecteId === p.id), g = sum(ds, d => d.total), b = num(p.pressupost);
    return `<div class="proj" style="--pc:${esc(p.color || '#FF6A13')}" data-h="projecte-${p.id}">
      <div class="rw"><span class="tape ${PROJ_T[projEst(p)]}">${esc(projEst(p))}</span><span class="tiny">${pl(ds.length, 'factura', 'factures')}</span></div>
      <div class="n">${esc(p.nom)}</div>
      <div class="rw"><b style="font-weight:800;font-size:20px">${eur(g)}</b><span class="muted small">${b ? 'de ' + eur(b) : 'sense pressupost'}</span></div>
      ${b ? progressHTML(g / b) : ''}</div>`;
  };
  const groups = [['Actiu', 'Actius'], ['No començat', 'No començats'], ['Acabat', 'Acabats']].filter(([e]) => f === 'tots' || f === e);
  const segB = (k, l, n) => `<button class="${f === k ? 'on' : ''}" data-act="proj-f" data-v="${k}">${l}<span class="n">${n}</span></button>`;
  return `${ph('Projectes', 'Separa les despeses per projectes (una sala, una reforma, el manteniment ordinari) i controla el pressupost i l\'estat de cadascun.', `<button class="btn or keep" data-act="new-proj">${ic('plus')}Projecte</button>`)}
    ${!all.length ? emptyBox('Cap projecte encara', 'Crea un projecte i després assigna-hi les factures.', `<button class="btn or" data-act="new-proj">${ic('plus')}Projecte</button>`) : `
    <div class="seg">${segB('tots', 'Tots', all.length)}${segB('Actiu', 'Actius', cnt('Actiu'))}${segB('No començat', 'No començats', cnt('No començat'))}${segB('Acabat', 'Acabats', cnt('Acabat'))}</div>
    ${groups.map(([e, t]) => { const ps = all.filter(p => projEst(p) === e); return ps.length ? `<section class="sec" style="margin-top:18px"><div class="sec-h"><h2>${t}</h2></div><div class="projs">${ps.map(card).join('')}</div></section>` : (f === e ? emptyBox(`Cap projecte ${t.toLowerCase()}`, '') : ''); }).join('')}`}
    ${noProj.length ? `<p class="small muted" style="margin-top:16px">${pl(noProj.length, 'despesa', 'despeses')} sense projecte (${eur(sum(noProj, d => d.total))}). <button class="btn ghost sm" data-act="noproj">Veure-les</button></p>` : ''}`;
};
VIEWS.projecte = () => {
  const p = PJ(state.param);
  if (!p) return `${back('projectes', 'Projectes')}${emptyBox('Projecte no trobat', '')}`;
  const ds = db.despeses.filter(d => d.projecteId === p.id), g = sum(ds, d => d.total), b = num(p.pressupost);
  const byCat = db.config.categories.map(c => [c, sum(ds.filter(d => d.categoria === c), d => d.total)]).filter(x => x[1] > 0).sort((x, y) => y[1] - x[1]);
  const mats = db.materials.filter(m => m.projecteId === p.id);
  return `${back('projectes', 'Projectes')}
    ${ph(`<span class="dotc" style="width:16px;height:16px;background:${esc(p.color || '#FF6A13')}"></span>${esc(p.nom)}`, esc(p.notes || ''), `${btn('edit-proj', 'Editar', 'line', 'edit', `data-id="${p.id}"`)}<button class="btn or keep" data-act="new-despesa" data-proj="${p.id}">${ic('plus')}Factura</button>`)}
    <div class="stats s3">${stat('Gastat', eur(g), pl(ds.length, 'factura', 'factures'), true)}${stat('Pressupost', b ? eur(b) : '—', b ? (g <= b ? 'Queden ' + eur(b - g) : `<span class="up">Excés de ${eur(g - b)}</span>`) : '')}${stat('Estat', esc(projEst(p)), p.inici ? 'Inici ' + fmtDate(p.inici) : '')}</div>
    <div class="seg" style="margin-top:14px" role="group" aria-label="Canviar l'estat del projecte">${PROJ_EST.map(e => `<button class="${projEst(p) === e ? 'on' : ''}" data-act="proj-estat" data-id="${p.id}" data-v="${e}">${e}</button>`).join('')}</div>
    ${b ? `<div style="margin-top:12px">${progressHTML(g / b)}<p class="tiny" style="margin:6px 0 0">${Math.round(g / b * 100)}% del pressupost gastat</p></div>` : ''}
    ${byCat.length ? `<section class="sec"><h2>Per categoria</h2><div class="sheet pad">${bars(byCat)}</div></section>` : ''}
    <section class="sec"><h2>Factures</h2>${despesesTable(ds, { empty: 'Assigna factures a aquest projecte des del formulari de la factura.' })}</section>
    <section class="sec"><div class="sec-h"><h2>Material utilitzat</h2><button class="link" data-act="new-mat" data-proj="${p.id}">＋ Afegir</button></div>
    ${mats.length ? `<div class="rows">${mats.map(m => `<div class="row" style="grid-template-columns:minmax(0,1fr) auto;cursor:default"><span><span class="t">${esc(prodName(m.producteId))}</span><div class="m">${fmtDate(m.data)}${m.zona ? ' · ' + esc(m.zona) : ''}</div></span><span class="r amt">${fmtNum(m.quantitat)} ${esc(PR(m.producteId)?.unitat || '')}</span></div>`).join('')}</div>` : '<p class="muted">Cap material apuntat.</p>'}</section>
    <p style="margin-top:24px"><button class="btn danger sm" data-act="del-proj" data-id="${p.id}">${ic('trash')}Esborrar projecte</button></p>`;
};

/* ---------- MATERIAL ---------- */
VIEWS.material = () => {
  const q = qOf();
  const list = db.materials.filter(m => hit(q, prodName(m.producteId), m.zona, m.notes, projName(m.projecteId), m.creatPer)).sort((a, b) => (b.data || '').localeCompare(a.data || ''));
  const tot = {}; list.forEach(m => { tot[m.producteId] = (tot[m.producteId] || 0) + num(m.quantitat); });
  return `${ph('Material utilitzat', 'Què es fa servir a cada feina: serveix per saber quant en cal comprar.', `<button class="btn or keep" data-act="new-mat">${ic('plus')}Apuntar</button>`)}
    <div class="toolbar">${searchBox('Cerca material, zona, persona…')}</div>
    ${Object.keys(tot).length ? `<section style="margin-bottom:18px"><h3>Total consumit${q ? ' (filtrat)' : ''}</h3><div class="chips" style="margin:0">${Object.entries(tot).map(([id, v]) => { const best = isAdmin() ? pricesFor(id)[0] : null; return `<span class="tape t-ink" style="font-size:14px;padding:4px 14px 4px 12px">${esc(prodName(id))}: ${fmtNum(v)} ${esc(PR(id)?.unitat || '')}${best ? ` ≈ ${eur(v * best.preu)}` : ''}</span>`; }).join('')}</div></section>` : ''}
    ${!list.length ? emptyBox('Cap material apuntat', 'Apunta què fas servir a cada feina.', `<button class="btn or" data-act="new-mat">${ic('plus')}Apuntar material</button>`) : `
    <div class="tbl cards"><table><thead><tr><th>Material</th><th>Data</th><th class="num">Quantitat</th><th>Zona</th><th>Projecte</th><th>Qui</th><th></th></tr></thead>
      <tbody>${list.map(m => `<tr><td class="first">${esc(prodName(m.producteId))}${m.notes ? `<div class="s">${esc(m.notes)}</div>` : ''}</td><td data-l="Data">${fmtDate(m.data)}</td>
        <td class="num" data-l="Quantitat"><b>${fmtNum(m.quantitat)}</b> ${esc(PR(m.producteId)?.unitat || '')}</td><td data-l="Zona">${esc(m.zona)}</td><td data-l="Projecte">${esc(projName(m.projecteId))}</td><td data-l="Qui">${esc(m.creatPer || '')}</td>
        <td class="act"><button class="ibtn" data-act="edit-mat" data-id="${m.id}" aria-label="Editar">${ic('edit')}</button>${isAdmin() ? `<button class="ibtn del" data-act="del-mat" data-id="${m.id}" aria-label="Esborrar">${ic('trash')}</button>` : ''}</td></tr>`).join('')}</tbody></table></div>`}`;
};

/* ---------- INFORMES ---------- */
VIEWS.informes = () => {
  const p = state.per, r = periodRange(p);
  const ds = db.despeses.filter(d => inRange(d.data, r));
  const tot = sum(ds, d => d.total), prev = spentIn(periodRange(shiftPeriod(p, -1))), ly = spentIn(periodRange({ ...p, y: p.y - 1 }));
  const ch = prev > 0 ? (tot - prev) / prev * 100 : null, chY = ly > 0 && p.t !== 'any' ? (tot - ly) / ly * 100 : null;
  const group = (kf, nf) => { const m = {}; ds.forEach(d => { const k = kf(d) || ''; m[k] = (m[k] || 0) + num(d.total); }); return Object.entries(m).map(([k, v]) => [nf(k), v, k]).sort((a, b) => b[1] - a[1]); };
  const incs = db.incidencies.filter(i => inRange(String(i.creat || '').slice(0, 10), r));
  const fetes = db.incidencies.filter(i => i.tancat && inRange(String(i.tancat).slice(0, 10), r));
  let chart;
  if (p.t === 'any') { const c = new Date(); chart = colchart(MONTHS.map((m, i) => [m, spentIn(periodRange({ t: 'mes', y: p.y, n: i }))]), p.y === c.getFullYear() ? c.getMonth() : -1); }
  else if (p.t === 'trimestre') chart = colchart([0, 1, 2].map(i => [MONTHS[p.n * 3 + i], spentIn(periodRange({ t: 'mes', y: p.y, n: p.n * 3 + i }))]));
  else { const last = new Date(p.y, p.n + 1, 0).getDate(), wk = []; for (let s = 1; s <= last; s += 7) { const e = Math.min(last, s + 6); wk.push([`${s}–${e}`, sum(ds.filter(d => { const dd = +String(d.data).slice(8, 10); return dd >= s && dd <= e; }), d => d.total)]); } chart = colchart(wk); }
  return `${ph('Informes', '', `${btn('csv-period', 'CSV gestoria', 'line', 'dl')}${btn('zip-period', 'Factures (ZIP)', 'ink', 'dl')}`)}
    <div class="seg">${['mes', 'trimestre', 'any'].map(t => `<button class="${p.t === t ? 'on' : ''}" data-act="per" data-t="${t}">${t === 'mes' ? 'Mensual' : t === 'trimestre' ? 'Trimestral' : 'Anual'}</button>`).join('')}</div>
    <div class="period"><button class="ibtn" data-act="per-move" data-d="-1" aria-label="Període anterior">${ic('back')}</button><div class="label">${periodLabel(p)}</div><button class="ibtn" data-act="per-move" data-d="1" aria-label="Període següent">${ic('next')}</button></div>
    <div class="stats">
      ${stat('Total gastat', eur(tot), ch == null ? 'sense dades del període anterior' : `<span class="${ch > 0 ? 'up' : 'down'}">${pctTxt(ch)}</span> vs ${periodLabel(shiftPeriod(p, -1))}`, true)}
      ${stat('Base imposable', eur(sum(ds, baseOf)))}
      ${stat('IVA suportat', eur(sum(ds, ivaOf)), 'per a la gestoria')}
      ${stat('Factures', ds.length, chY == null ? '' : `<span class="${chY > 0 ? 'up' : 'down'}">${pctTxt(chY)}</span> vs fa un any`)}
    </div>
    <section class="sec"><h2>${p.t === 'any' ? 'Mes a mes' : p.t === 'trimestre' ? 'Per mesos' : 'Per setmanes'}</h2><div class="sheet pad">${chart}</div></section>
    <div class="cols-2e">
      <section class="sec"><h2>Per categoria</h2><div class="sheet pad">${bars(group(d => d.categoria, k => k || 'Sense categoria'))}</div></section>
      <section class="sec"><h2>Per projecte</h2><div class="sheet pad">${bars(group(d => d.projecteId, k => projName(k) || 'Sense projecte').map(x => [x[0], x[1], PJ(x[2])?.color]))}</div></section>
    </div>
    <div class="cols-2e">
      <section class="sec"><h2>Per proveïdor</h2><div class="sheet pad">${bars(group(d => d.proveidorId, k => provName(k) || 'Sense proveïdor').slice(0, 8))}</div></section>
      <section class="sec"><h2>Incidències</h2><div class="stats s3">${stat('Avisades', incs.length)}${stat('Resoltes', fetes.length)}${stat('Obertes ara', openInc().length)}</div></section>
    </div>
    <section class="sec"><h2>Factures del període</h2>${despesesTable(ds, { empty: 'Cap despesa en aquest període.' })}</section>`;
};

/* ---------- MÉS (mòbil) ---------- */
VIEWS.mes = () => {
  const nav = (isAdmin() ? NAV_ADMIN : NAV_WORKER).filter(n => !(isAdmin() ? TAB_ADMIN : TAB_WORKER).includes(n[0]));
  return `${ph('Més')}
    <div class="rows">${nav.map(([k, l, i]) => `<a class="row" href="#${k}" style="grid-template-columns:auto minmax(0,1fr) auto"><span class="qi" style="display:grid">${ic(i)}</span><span class="t">${l}</span>${ic('next')}</a>`).join('')}
      <a class="row" href="#config" style="grid-template-columns:auto minmax(0,1fr) auto"><span style="display:grid">${ic('gear')}</span><span class="t">Configuració i perfil</span>${ic('next')}</a></div>
    <p class="tiny" style="margin-top:14px">Connectat com a <b>${esc(me())}</b> (${isAdmin() ? 'responsable' : 'equip'}) · <span class="sync" data-label="no"></span> <span id="syncTxt">${esc({ ok: 'Tot desat', saving: 'Desant…', offline: 'Sense connexió', local: 'Només aquest dispositiu' }[sync.status])}</span></p>`;
};

/* ---------- CONFIGURACIÓ ---------- */
VIEWS.config = () => {
  const c = db.config;
  const shareLink = isRemote() ? `${location.origin}${location.pathname}?s=${encodeURIComponent(session.url)}&c=${encodeURIComponent(session.code || '')}` : '';
  return `${ph('Configuració')}
    <section class="sec" style="margin-top:0"><h2>El meu perfil</h2><div class="sheet pad">
      <div class="fields" style="padding:0">
        <div class="field half"><label for="pName">Nom</label><input id="pName" value="${esc(me())}"></div>
        <div class="field half"><label>Accés</label><div style="padding-top:10px">${isAdmin() ? `<span class="tape t-or">Responsable</span>` : '<span class="tape">Equip</span>'} <span class="small muted">${isRemote() ? 'Dades compartides al full de Google' : 'Només en aquest dispositiu'}</span></div></div>
      </div>
      <div class="big-actions" style="margin-bottom:0">${btn('save-profile', 'Desar nom', 'ink')}${isRemote() && !isAdmin() ? btn('become-admin', 'Sóc el responsable', 'line', 'lock') : ''}${btn('logout', isRemote() ? 'Tancar sessió' : 'Connectar amb el full de Google', 'line', isRemote() ? 'out' : 'link')}</div>
    </div></section>
    ${isRemote() ? `<section class="sec"><h2>Connexió</h2><div class="sheet pad">
      <p style="margin-top:0"><span class="sync" data-label="no"></span> <b>${esc({ ok: 'Tot desat', saving: 'Desant…', offline: 'Sense connexió', local: '' }[sync.status])}</b>${sync.queue.length ? ` · ${pl(sync.queue.length, 'canvi pendent', 'canvis pendents')} d'enviar` : ''}</p>
      ${btn('sync-now', 'Sincronitzar ara', 'line', 'refresh')}
      ${isAdmin() ? `<h3 style="margin-top:20px">Convidar l'equip</h3><p class="small muted" style="margin-top:0">Envia aquest enllaç als treballadors (per WhatsApp, per exemple). Només hauran d'escriure el seu nom.</p>
        <div class="field"><input readonly value="${esc(shareLink)}" id="shareLink" aria-label="Enllaç d'invitació"></div>
        <div class="big-actions" style="margin-bottom:0">${btn('copy-link', 'Copiar enllaç', 'or', 'copy')}</div>` : ''}
    </div></section>` : ''}
    ${isAdmin() ? `<section class="sec"><h2>Equip i zones</h2><div class="sheet pad"><div class="fields" style="padding:0">
        <div class="field half"><label for="cfEquip">Noms de l'equip (un per línia)</label><textarea id="cfEquip" rows="6">${esc((c.equip || []).join('\n'))}</textarea><div class="hint">Per assignar incidències.</div></div>
        <div class="field half"><label for="cfZones">Zones del rocòdrom (una per línia)</label><textarea id="cfZones" rows="6" placeholder="Ex.: Sala de bloc">${esc((c.zones || []).join('\n'))}</textarea><div class="hint">Per situar les incidències i el material.</div></div>
      </div><div class="big-actions" style="margin-bottom:0">${btn('save-team', 'Desar', 'ink')}</div></div></section>
    <section class="sec"><h2>Factures i categories</h2><div class="sheet pad"><div class="fields" style="padding:0">
        <div class="field"><label for="cfCats">Categories de despesa (una per línia)</label><textarea id="cfCats" rows="6">${esc(c.categories.join('\n'))}</textarea></div>
        <div class="field half"><label for="cfIva">IVA per defecte</label><select id="cfIva">${IVA_OPTS.map(x => `<option value="${x}" ${+c.iva === x ? 'selected' : ''}>${x}%</option>`).join('')}</select></div>
        <div class="field half"><label for="cfNif">NIF de La Panxa del Bou</label><input id="cfNif" value="${esc(c.nifPropi || '')}"><div class="hint">Així no el confon amb el del proveïdor en llegir factures.</div></div>
        <div class="field check"><label><input type="checkbox" id="cfAuto" ${c.autoLlegir !== false ? 'checked' : ''}> Llegir les factures automàticament en adjuntar-les</label></div>
      </div><div class="big-actions" style="margin-bottom:0">${btn('save-cfg', 'Desar', 'ink')}</div></div></section>
    <section class="sec"><h2>Còpies i exportació</h2><div class="sheet pad">
      <p class="small muted" style="margin-top:0">${isRemote() ? 'Les dades ja són al teu full de Google. També pots descarregar una còpia completa.' : 'Les dades es guarden en aquest navegador. Fes una còpia sovint (inclou les factures).'}</p>
      <div class="big-actions" style="margin:0">${btn('backup', 'Fer còpia', 'ink', 'dl')}${!isRemote() ? btn('restore', 'Restaurar còpia', 'line', 'ul') : ''}${btn('csv-all', 'Totes les despeses (CSV)', 'line', 'dl')}</div>
      ${!isRemote() ? `<p style="margin-bottom:0"><button class="btn danger sm" data-act="wipe">${ic('trash')}Esborrar totes les dades</button></p>` : ''}
    </div></section>` : ''}`;
};

/* ================= ACCIONS ================= */
document.addEventListener('click', e => {
  if (e.target.closest('#fab')) { toggleFab(); return; }
  if (!e.target.closest('#fabMenu') && !$('#fabMenu').hidden) toggleFab(false);
  const b = e.target.closest('[data-act]');
  if (!b) {
    const row = e.target.closest('[data-h]');
    if (row && !e.target.closest('a,button,input,select')) go(row.dataset.h);
    return;
  }
  if (b.closest('#fabMenu')) toggleFab(false);
  const { act, id } = b.dataset;
  const A = ACTIONS[act];
  if (A) { if (b.tagName === 'A') e.preventDefault(); A(b, id, e); }
});
const ACTIONS = {
  go: b => go(b.dataset.h),
  'sync-now': () => { if (isRemote()) { flush(); pull(); toast('Sincronitzant…'); } else go('config'); },
  'local-mode': async () => { session = { mode: 'local', user: $('#cName')?.value.trim() || 'Jo', role: 'admin' }; saveSession(); db = normalize(await store.get('kv', 'db')); render(); },
  'new-despesa': b => formDespesa(null, { projecteId: b.dataset.proj || '' }),
  'edit-despesa': (b, id) => isAdmin() && formDespesa(id),
  'dup-despesa': (b, id) => { const d = db.despeses.find(x => x.id === id); if (d) formDespesa(null, { ...d, id: undefined, creat: undefined, creatPer: undefined, data: today(), numFactura: '', fitxers: [], pagat: false }); },
  'del-despesa': (b, id) => removeWithUndo('despeses', id, 'Despesa esborrada'),
  pay: (b, id) => { const d = db.despeses.find(x => x.id === id); if (!d) return; d.pagat = !d.pagat; d.dataPagament = d.pagat ? today() : ''; put('despeses', d); render(); toast(d.pagat ? 'Marcada com a pagada' : 'Marcada com a pendent'); },
  file: b => openFile(b.dataset.fid),
  'new-preu': b => formPreu(null, { producteId: b.dataset.prod || '', proveidorId: b.dataset.prov || '' }),
  'edit-preu': (b, id) => formPreu(id),
  'del-preu': (b, id) => removeWithUndo('preus', id, 'Preu esborrat'),
  'new-prod': () => formProducte(),
  'edit-prod': (b, id) => formProducte(id),
  'del-prod': (b, id) => deleteProducte(id),
  'star-prod': b => { const p = PR(b.dataset.prod); if (!p) return; p.estrellaId = p.estrellaId === b.dataset.prov ? '' : b.dataset.prov; put('productes', p); render(); toast(p.estrellaId ? `★ ${provName(p.estrellaId)} és l'estrella de ${p.nom}` : 'Estrella automàtica (millor preu)'); },
  'new-prov': () => formProveidor(),
  'edit-prov': (b, id) => formProveidor(id),
  'del-prov': (b, id) => deleteProveidor(id),
  'new-cand': () => formProveidor(null, true),
  'cand-f': b => { state.candF = b.dataset.v; render(); },
  'cand-estat': (b, id) => { const p = P(id); if (!p || p.estat === b.dataset.v) return; p.estat = b.dataset.v; p.seguiment = [...(p.seguiment || []), { t: nowIso(), per: me(), tx: `Estat: ${p.estat}`, tipus: 'estat' }]; put('proveidors', p); render(); toast(p.estat); },
  'cand-nota': (b, id) => { const p = P(id); if (!p) return; openForm({ title: 'Nota de seguiment', saveLabel: 'Desar', fields: [{ k: 'tx', l: "Què t'han dit?", t: 'textarea', req: true, ph: "Ex.: Ens fan un 15% com a empresa i porten el material els dimarts." }], onSave: v => { p.seguiment = [...(p.seguiment || []), { t: nowIso(), per: me(), tx: v.tx }]; put('proveidors', p); render(); } }); },
  'cand-oficial': async (b, id) => { const p = P(id); if (!p) return; if (!(await askConfirm(`Fer oficial «${p.nom}»? Passarà a la llista de proveïdors i al rànquing.`))) return; const s = snapshot(); p.estat = 'Oficial'; p.seguiment = [...(p.seguiment || []), { t: nowIso(), per: me(), tx: 'Fet oficial', tipus: 'estat' }]; put('proveidors', p); go('proveidor-' + p.id); undoable(`${p.nom} ja és proveïdor oficial`, s); },
  cmp: (b, id) => { const i = state.cmp.indexOf(id); if (i >= 0) state.cmp.splice(i, 1); else if (state.cmp.length < 5) state.cmp.push(id); else toast('Màxim 5 proveïdors'); render(); },
  'new-proj': () => formProjecte(),
  'edit-proj': (b, id) => formProjecte(id),
  'del-proj': (b, id) => deleteProjecte(id),
  'proj-f': b => { state.projF = b.dataset.v; render(); },
  'proj-estat': (b, id) => { const p = PJ(id); if (!p || projEst(p) === b.dataset.v) return; p.estat = b.dataset.v; if (p.estat === 'Actiu' && !p.inici) p.inici = today(); if (p.estat === 'Acabat') p.final = today(); put('projectes', p); render(); toast(`Projecte: ${p.estat}`); },
  'new-mat': b => formMaterial(null, { projecteId: b.dataset.proj || '', incidenciaId: b.dataset.inc || '' }),
  'edit-mat': (b, id) => formMaterial(id),
  'del-mat': (b, id) => removeWithUndo('materials', id, 'Material esborrat'),
  'new-inc': () => formIncidencia(),
  'edit-inc': (b, id) => formIncidencia(id),
  'del-inc': async (b, id) => { if (await askConfirm('Esborrar aquesta incidència? Es perdrà el seu historial.')) { const s = snapshot(); del('incidencies', id); go('incidencies'); undoable('Incidència esborrada', s); } },
  'inc-start': (b, id) => { const i = INC(id); if (!i) return; const prevA = i.assignat; i.estat = 'En curs'; i.assignat = i.assignat || me(); if (!prevA || prevA !== me()) i.assignat = me(); addHist(i, `Ha començat la feina`, 'estat'); put('incidencies', i); render(); toast('Incidència en curs'); },
  'inc-done': (b, id) => doneForm(id),
  'inc-reopen': (b, id) => { const i = INC(id); if (!i) return; i.estat = 'Pendent'; i.tancat = ''; i.tancatPer = ''; addHist(i, 'Ha reobert la incidència', 'estat'); put('incidencies', i); render(); },
  'inc-comment': (b, id) => commentForm(id),
  'inc-f': b => { const k = b.dataset.k; if (k === 'meves') state.inc.meves = !state.inc.meves; else state.inc[k] = b.dataset.v; render(); },
  noproj: () => { state.f = { ...emptyF(), proj: '_none' }; go('despeses'); },
  'clear-f': () => { state.f = emptyF(); state.q.despeses = ''; render(); },
  alert: b => { const a = lastAlerts[+b.dataset.i]; if (a) { if (a.f) state.f = { ...emptyF(), ...a.f }; go(a.h); } },
  per: b => { state.per = curPeriod(b.dataset.t); render(); },
  'per-move': b => { state.per = shiftPeriod(state.per, +b.dataset.d); render(); },
  'csv-period': () => exportPeriodCSV(),
  'zip-period': () => exportPeriodZip(),
  'save-profile': () => { const n = $('#pName').value.trim(); if (!n) return toast('Escriu un nom'); session.user = n; saveSession(); render(); toast('Nom desat'); },
  'become-admin': () => pinForm(),
  logout: async () => {
    if (isRemote() && sync.queue.length && !(await askConfirm(`Hi ha ${pl(sync.queue.length, 'canvi', 'canvis')} sense enviar. Si surts ara es perdran. Vols sortir igualment?`))) return;
    session = isRemote() ? null : null; saveSession(); db = emptyDb(); render();
  },
  'copy-link': async () => { const v = $('#shareLink').value; try { await navigator.clipboard.writeText(v); toast('Enllaç copiat'); } catch (e) { $('#shareLink').select(); toast("Copia l'enllaç seleccionat"); } },
  'save-team': () => { setCfg('equip', lines($('#cfEquip').value)); setCfg('zones', lines($('#cfZones').value)); render(); toast('Equip i zones desats'); },
  'save-cfg': () => { const cats = lines($('#cfCats').value); setCfg('categories', cats.length ? cats : [...DEFAULT_CATS]); setCfg('iva', +$('#cfIva').value); setCfg('nifPropi', $('#cfNif').value.toUpperCase().replace(/[\s-]/g, '')); setCfg('autoLlegir', $('#cfAuto').checked); render(); toast('Configuració desada'); },
  backup: () => backup(),
  restore: () => $('#restoreInput').click(),
  'csv-all': () => db.despeses.length ? download(`despeses-totes-${today()}.csv`, csv(despesesRows(db.despeses)), 'text/csv;charset=utf-8') : toast('Encara no hi ha despeses'),
  wipe: async () => { if (!(await askConfirm("S'esborraran TOTES les dades i factures d'aquest dispositiu. Has fet una còpia?"))) return; db = emptyDb(); saveLocal(); await cleanupFiles(); go('inici'); toast('Dades esborrades'); }
};
const lines = v => [...new Set(v.split('\n').map(s => s.trim()).filter(Boolean))];
function addHist(i, tx, tipus = 'comentari') { i.historial = [...(i.historial || []), { t: nowIso(), per: me(), tx, tipus }]; }

document.addEventListener('change', e => {
  const t = e.target;
  if (t.matches('[data-filter]')) { state.f[t.dataset.filter] = t.value; render(); }
  if (t.matches('[data-pfilter]')) { state.pf[t.dataset.pfilter] = t.value; render(); }
  if (t.matches('[data-incf]')) { state.inc[t.dataset.incf] = t.value; render(); }
  if (t.matches('[data-candcheck]')) { const p = P(t.dataset.id); if (p) { p.check = { ...(p.check || {}), [t.dataset.candcheck]: t.checked }; put('proveidors', p); render(); } }
  if (t.matches('[data-genstar]')) { setCfg('estrellaId', t.value); render(); toast(t.value ? `★ ${provName(t.value)} és el proveïdor estrella` : 'Proveïdor estrella automàtic'); }
});
document.addEventListener('input', e => {
  const t = e.target;
  if (!t.matches('[data-search]')) return;
  state.q[state.view] = t.value;
  const pos = t.selectionStart;
  render();
  const n = $('[data-search]'); if (n) { n.focus(); try { n.setSelectionRange(pos, pos); } catch (er) { } }
});
function toggleFab(force) { const m = $('#fabMenu'), open = force ?? m.hidden; m.hidden = !open; $('#fab').classList.toggle('open', open); $('#fab').setAttribute('aria-expanded', open); }

/* ---------- Esborrar amb desfer ---------- */
function removeWithUndo(coll, id, msg) { const s = snapshot(); del(coll, id); undoable(msg, s); }
async function deleteProducte(id) {
  const p = PR(id); if (!p) return;
  const inv = db.despeses.filter(d => (d.linies || []).some(l => l.producteId === id)).length, mat = db.materials.filter(m => m.producteId === id).length;
  if (inv || mat) return toast(`No es pot esborrar: surt a ${pl(inv, 'factura', 'factures')} i ${pl(mat, 'material', 'materials')}. Pots canviar-li el nom.`);
  const pr = db.preus.filter(x => x.producteId === id);
  if (pr.length && !(await askConfirm(`S'esborrarà «${p.nom}» i els seus ${pl(pr.length, 'preu', 'preus')}.`))) return;
  const s = snapshot(); pr.forEach(x => del('preus', x.id)); del('productes', id); go('preus'); undoable('Producte esborrat', s);
}
async function deleteProveidor(id) {
  const p = P(id); if (!p) return;
  const inv = db.despeses.filter(d => d.proveidorId === id).length;
  if (inv) return toast(`No es pot esborrar: té ${pl(inv, 'factura', 'factures')}. Pots canviar-li el nom.`);
  const pr = db.preus.filter(x => x.proveidorId === id);
  if (pr.length && !(await askConfirm(`S'esborrarà «${p.nom}» i els seus ${pl(pr.length, 'preu', 'preus')}.`))) return;
  const s = snapshot();
  pr.forEach(x => del('preus', x.id));
  db.productes.filter(x => x.estrellaId === id).forEach(x => { x.estrellaId = ''; put('productes', x); });
  if (db.config.estrellaId === id) setCfg('estrellaId', '');
  del('proveidors', id); go('proveidors'); undoable('Proveïdor esborrat', s);
}
async function deleteProjecte(id) {
  const p = PJ(id); if (!p) return;
  const ds = db.despeses.filter(d => d.projecteId === id), ms = db.materials.filter(m => m.projecteId === id);
  if (ds.length + ms.length && !(await askConfirm(`S'esborrarà el projecte «${p.nom}». Les seves despeses i materials es queden, però sense projecte.`))) return;
  const s = snapshot();
  ds.forEach(d => { d.projecteId = ''; put('despeses', d); }); ms.forEach(m => { m.projecteId = ''; put('materials', m); });
  del('projectes', id); go('projectes'); undoable('Projecte esborrat', s);
}

/* ================= DIÀLEGS ================= */
function toast(msg, label, fn) {
  const t = $('#toast'), b = $('#toastBtn');
  $('#toastMsg').textContent = msg;
  b.hidden = !label;
  if (label) { b.textContent = label; b.onclick = () => { t.classList.remove('show'); fn(); }; }
  t.classList.add('show');
  clearTimeout(toast._t); toast._t = setTimeout(() => t.classList.remove('show'), label ? 6500 : 2600);
}
function askConfirm(msg) {
  return new Promise(resolve => {
    const d = $('#confirmDlg'); $('#confirmMsg').textContent = msg;
    const done = v => { if (d.open) d.close(); resolve(v); };
    $('#cfYes').onclick = () => done(true); $('#cfNo').onclick = () => done(false); d.oncancel = () => done(false);
    d.showModal();
  });
}
const modal = $('#modal');
let formSubmit = null;
$$('[data-close]', modal).forEach(b => { if (!b.textContent.trim()) b.innerHTML = ic('x'); b.addEventListener('click', () => modal.close()); });
$('#vClose').innerHTML = ic('x');
modal.addEventListener('close', () => { if (modal.open) return; formSubmit = null; $('#mBody').innerHTML = ''; if (needRender) render(); });
$('#form').addEventListener('submit', async e => {
  e.preventDefault();
  if (!formSubmit) return;
  const b = $('#mSave'); b.disabled = true; const label = b.textContent; b.textContent = 'Desant…';
  try { const ok = await formSubmit(); if (ok !== false) modal.close(); }
  catch (err) { console.error(err); toast('⚠ ' + err.message); }
  finally { b.disabled = false; b.textContent = label; }
});
function fieldHTML(f, val) {
  const id = 'f_' + f.k, cls = `field ${f.half ? 'half' : ''} ${f.t === 'checkbox' ? 'check' : ''}`;
  const lab = `<label for="${id}">${f.l}${f.req ? ' <span class="req">*</span>' : ''}</label>`, hint = f.hint ? `<div class="hint">${f.hint}</div>` : '';
  if (f.t === 'checkbox') return `<div class="${cls}"><label><input type="checkbox" id="${id}" ${val ? 'checked' : ''}> ${f.l}</label>${hint}</div>`;
  if (f.t === 'select') return `<div class="${cls}">${lab}<select id="${id}">${f.opts().map(o => { const [v, l] = Array.isArray(o) ? o : [o, o]; return `<option value="${esc(v)}" ${String(v) === String(val) ? 'selected' : ''}>${esc(l)}</option>`; }).join('')}</select>${hint}</div>`;
  if (f.t === 'radios') return `<div class="${cls}"><span class="flabel">${f.l}</span><div class="radios" id="${id}" role="radiogroup">${f.opts().map(o => `<label><input type="radio" name="${id}" value="${esc(o)}" ${o === val ? 'checked' : ''}><span>${esc(o)}</span></label>`).join('')}</div>${hint}</div>`;
  if (f.t === 'textarea') return `<div class="${cls}">${lab}<textarea id="${id}" ${f.ph ? `placeholder="${esc(f.ph)}"` : ''}>${esc(val)}</textarea>${hint}</div>`;
  const type = f.t === 'number' ? 'text' : (f.t || 'text');
  const extra = (f.t === 'number' ? ' inputmode="decimal" autocomplete="off"' : '') + (f.list ? ` list="dl_${f.k}" autocomplete="off"` : '') + (f.ph ? ` placeholder="${esc(f.ph)}"` : '');
  const dl = f.list ? `<datalist id="dl_${f.k}">${f.list().map(o => `<option value="${esc(o)}">`).join('')}</datalist>` : '';
  return `<div class="${cls}">${lab}<input id="${id}" type="${type}" value="${esc(f.t === 'number' ? fmtNum(val) : val ?? '')}"${extra}>${dl}${hint}</div>`;
}
function readFields(fields) {
  const out = {}; let bad = null;
  fields.forEach(f => {
    if (f.t === 'radios') { out[f.k] = $(`input[name="f_${f.k}"]:checked`)?.value || ''; return; }
    const el = $('#f_' + f.k); if (!el) return;
    const w = el.closest('.field'); w.classList.remove('invalid');
    const v = f.t === 'checkbox' ? el.checked : f.t === 'number' ? parseNum(el.value) : el.value.trim();
    if (f.req && (v === '' || v == null)) { w.classList.add('invalid'); bad = bad || el; }
    out[f.k] = v;
  });
  if (bad) { bad.focus(); toast('Omple els camps obligatoris'); return null; }
  return out;
}
function openForm({ title, fields, values = {}, top = '', bottom = '', onSave, onMount, saveLabel = 'Desar' }) {
  if (modal.open) modal.close();
  $('#mTitle').textContent = title;
  $('#mBody').innerHTML = top + fields.map(f => fieldHTML(f, values[f.k] ?? (f.def ? f.def() : ''))).join('') + bottom;
  $('#mSave').textContent = saveLabel; $('#mFoot').hidden = false;
  formSubmit = async () => { const v = readFields(fields); if (!v) return false; return onSave(v); };
  modal.showModal();
  if (onMount) onMount();
  const first = $('#mBody input:not([type=checkbox]):not([type=radio]):not([type=file]), #mBody select');
  if (first && !matchMedia('(pointer:coarse)').matches) first.focus();
}
const provNames = () => db.proveidors.map(p => p.nom).sort((a, b) => a.localeCompare(b, 'ca'));
const prodNames = () => db.productes.map(p => p.nom).sort((a, b) => a.localeCompare(b, 'ca'));
const projOpts = cur => { const o = [['', '— Sense projecte —'], ...db.projectes.filter(p => p.estat !== 'Acabat').map(p => [p.id, p.nom])]; if (cur && !o.some(x => x[0] === cur) && PJ(cur)) o.push([cur, PJ(cur).nom]); return o; };

/* ---------- Incidència ---------- */
let fx = null;
function photoZone(label = 'Afegeix fotos', sub = 'Fes una foto de l\'avaria (opcional)') {
  return `<label class="dropzone" id="drop"><input type="file" id="fileIn" accept="image/*" capture="environment" multiple hidden><span class="qi">${ic('camera')}</span><span><b>${label}</b><span>${sub}</span></span></label><div class="files" id="fileList"></div>`;
}
function formIncidencia(id) {
  const i = id ? INC(id) : null;
  fx = { files: [...(i?.fotos || [])], pending: [], removed: [], kind: 'foto' };
  openForm({
    title: i ? 'Editar incidència' : 'Avisar incidència',
    values: i || { urgencia: 'Normal', assignat: '' },
    fields: [
      { k: 'titol', l: 'Què passa?', req: true, ph: 'Ex.: Presa fluixa a la via groga' },
      { k: 'zona', l: 'On?', half: true, list: zones, ph: 'Zona o sala' },
      { k: 'assignat', l: 'Qui se n\'encarrega?', t: 'select', half: true, opts: () => [['', '— Ningú encara —'], ...team().map(n => [n, n === me() ? `${n} (jo)` : n])] },
      { k: 'urgencia', l: 'Urgència', t: 'radios', opts: () => URG },
      { k: 'descripcio', l: 'Detalls', t: 'textarea', ph: 'Explica què has vist i si cal tancar alguna zona.' }
    ],
    bottom: photoZone(),
    saveLabel: i ? 'Desar' : 'Avisar',
    onMount: bindFiles,
    onSave: async v => {
      const fotos = await commitFiles();
      if (i) {
        const changes = [];
        if (i.assignat !== v.assignat) changes.push(v.assignat ? `Assignada a ${v.assignat}` : 'Sense assignar');
        if (i.urgencia !== v.urgencia) changes.push(`Urgència: ${v.urgencia}`);
        Object.assign(i, v, { fotos });
        if (changes.length) addHist(i, changes.join(' · '), 'estat');
        put('incidencies', i); toast('Incidència desada');
      } else {
        const rec = { id: uid(), ...v, estat: 'Pendent', fotos, historial: [] };
        if (v.assignat) addHist(rec, `Assignada a ${v.assignat}`, 'estat');
        put('incidencies', rec); toast('Incidència avisada. Gràcies!');
        if (state.view !== 'incidencies') go('incidencia-' + rec.id);
      }
      render();
    }
  });
}
function doneForm(id) {
  const i = INC(id); if (!i) return;
  openForm({
    title: 'Marcar com a feta', saveLabel: 'Feta',
    fields: [{ k: 'tx', l: "Què s'ha fet?", t: 'textarea', ph: "Ex.: S'ha canviat el cargol i s'ha revisat la presa." }],
    onSave: v => {
      i.estat = 'Feta'; i.tancat = nowIso(); i.tancatPer = me(); if (!i.assignat) i.assignat = me();
      addHist(i, v.tx ? `Feta: ${v.tx}` : 'Ha marcat la incidència com a feta', 'estat');
      put('incidencies', i); render(); toast('Incidència resolta');
    }
  });
}
function commentForm(id) {
  const i = INC(id); if (!i) return;
  openForm({ title: 'Comentari', saveLabel: 'Publicar', fields: [{ k: 'tx', l: 'Comentari', t: 'textarea', req: true }], onSave: v => { addHist(i, v.tx); put('incidencies', i); render(); } });
}
function pinForm() {
  openForm({
    title: 'Accés de responsable', saveLabel: 'Entrar',
    fields: [{ k: 'pin', l: 'PIN de responsable', req: true }],
    onMount: () => { $('#f_pin').type = 'password'; $('#f_pin').inputMode = 'numeric'; },
    onSave: async v => {
      const r = await api('login', {}, { ...session, pin: v.pin });
      if (!r.ok || r.role !== 'admin') { toast('PIN incorrecte'); return false; }
      session.pin = v.pin; session.role = 'admin'; saveSession(); await pull(); toast('Ara tens accés de responsable');
    }
  });
}

/* ---------- Producte, preu, proveïdor, projecte, material ---------- */
function formProducte(id) {
  const p = id ? PR(id) : null;
  openForm({
    title: p ? 'Editar producte' : 'Nou producte', values: p || {},
    fields: [
      { k: 'nom', l: 'Nom del producte', req: true, ph: 'Ex.: Cargol M10 x 50' },
      { k: 'categoria', l: 'Categoria', t: 'select', half: true, opts: () => db.config.categories, def: () => db.config.categories[0] },
      { k: 'unitat', l: 'Unitat', half: true, list: () => UNITS, def: () => 'unitat' },
      { k: 'notes', l: 'Notes', t: 'textarea' }
    ],
    onSave: v => {
      const o = prodByName(v.nom); if (o && o.id !== id) { toast('Ja existeix un producte amb aquest nom'); return false; }
      put('productes', p ? Object.assign(p, v) : { id: uid(), estrellaId: '', ...v }); render(); toast('Producte desat');
    }
  });
}
function formPreu(id, preset = {}) {
  const o = id ? db.preus.find(x => x.id === id) : null;
  const vals = o ? { ...o, producte: prodName(o.producteId), proveidor: provName(o.proveidorId), unitat: PR(o.producteId)?.unitat }
    : { producte: prodName(preset.producteId), proveidor: provName(preset.proveidorId), unitat: PR(preset.producteId)?.unitat || 'unitat' };
  openForm({
    title: o ? 'Editar preu' : 'Nou preu o pressupost', values: vals,
    fields: [
      { k: 'producte', l: 'Producte', req: true, list: prodNames, ph: 'Escriu o tria', hint: 'Si no existeix, es crea sol.' },
      { k: 'proveidor', l: 'Proveïdor', req: true, list: provNames, ph: 'Escriu o tria' },
      { k: 'preu', l: 'Preu per unitat, sense IVA (€)', t: 'number', req: true, half: true, ph: '0,00' },
      { k: 'unitat', l: 'Unitat', half: true, list: () => UNITS },
      { k: 'data', l: 'Data del pressupost', t: 'date', half: true, def: today },
      { k: 'categoria', l: 'Categoria (si és nou)', t: 'select', half: true, opts: () => db.config.categories, def: () => PR(preset.producteId)?.categoria || db.config.categories[0] },
      { k: 'notes', l: 'Notes', t: 'textarea', ph: 'Enviament, terminis, mínim de compra…' }
    ],
    onMount: () => $('#f_producte').addEventListener('change', e => { const p = prodByName(e.target.value); if (p) { $('#f_unitat').value = p.unitat; $('#f_categoria').value = p.categoria; } }),
    onSave: v => {
      const producteId = ensureProd(v.producte, { unitat: v.unitat || 'unitat', categoria: v.categoria });
      const proveidorId = ensureProv(v.proveidor);
      const rec = { producteId, proveidorId, preu: num(v.preu), data: v.data || today(), notes: v.notes };
      put('preus', o ? Object.assign(o, rec) : { id: uid(), ...rec });
      _off = null; const ps = pricesFor(producteId);
      render(); toast(ps.length > 1 && ps[0].proveidorId === proveidorId ? `${v.proveidor} té el millor preu!` : 'Preu desat');
    }
  });
}
function formProveidor(id, cand = false) {
  const p = id ? P(id) : null;
  const isCand = p ? !isOficial(p) : cand;
  openForm({
    title: p ? (isCand ? 'Editar candidat' : 'Editar proveïdor') : (isCand ? 'Nou candidat' : 'Nou proveïdor'), values: p || { prioritat: 'Normal', grup: CAND_GRUPS[0] },
    fields: [
      { k: 'nom', l: 'Empresa', req: true },
      ...(isCand ? [
        { k: 'grup', l: 'Per a què', t: 'select', half: true, opts: () => CAND_GRUPS },
        { k: 'poblacio', l: 'Població', half: true, ph: 'Ex.: Sabadell' },
        { k: 'motiu', l: 'Per què el tenim en compte', t: 'textarea', ph: 'Ex.: Contacte habitual per a electricitat; demanar-li pressupost de LED.' },
        { k: 'prioritat', l: 'Prioritat', t: 'select', half: true, opts: () => [['Primer', 'Contactar primer'], ['Normal', 'Normal']] }
      ] : [{ k: 'nif', l: 'NIF / CIF', half: true, hint: 'Serveix per reconèixer-lo a les factures.' }]),
      { k: 'comercial', l: 'Comercial o contacte', half: true },
      { k: 'telefon', l: 'Telèfon', t: 'tel', half: true },
      { k: 'email', l: 'Email', t: 'email', half: true },
      { k: 'web', l: 'Web', half: true },
      { k: 'ofereix', l: 'Què ofereix', half: true },
      { k: 'notes', l: 'Notes', t: 'textarea', ph: "Condicions, descomptes, temps d'entrega…" }
    ],
    onSave: v => {
      const o = provByName(v.nom); if (o && o.id !== id) { toast(`Ja existeix «${o.nom}»${isOficial(o) ? ' com a proveïdor' : ' com a candidat'}`); return false; }
      if (v.nif) v.nif = v.nif.toUpperCase().replace(/[\s-]/g, '');
      if (p) Object.assign(p, v); 
      const rec = p || { id: uid(), ...v, ...(isCand ? { estat: 'Pendent de contactar', check: {}, seguiment: [] } : {}) };
      put('proveidors', rec); render(); toast(isCand ? 'Candidat desat' : 'Proveïdor desat');
      if (!p && isCand && state.view !== 'pendents') go('candidat-' + rec.id);
    }
  });
}
function formProjecte(id) {
  const p = id ? PJ(id) : null;
  openForm({
    title: p ? 'Editar projecte' : 'Nou projecte', values: p || { color: COLORS[db.projectes.length % COLORS.length] },
    fields: [
      { k: 'nom', l: 'Nom del projecte', req: true, ph: 'Ex.: Sala de festes' },
      { k: 'pressupost', l: 'Pressupost (€)', t: 'number', half: true, hint: 'Opcional' },
      { k: 'estat', l: 'Estat', t: 'select', half: true, opts: () => PROJ_EST, def: () => 'No començat' },
      { k: 'color', l: 'Color', t: 'select', half: true, opts: () => COLORS.map((c, i) => [c, COLOR_NAMES[i]]) },
      { k: 'inici', l: "Data d'inici", t: 'date', half: true },
      { k: 'notes', l: 'Descripció', t: 'textarea' }
    ],
    onSave: v => { put('projectes', p ? Object.assign(p, v) : { id: uid(), ...v }); render(); toast('Projecte desat'); }
  });
}
function formMaterial(id, preset = {}) {
  const m = id ? db.materials.find(x => x.id === id) : null;
  const inc = INC(preset.incidenciaId || m?.incidenciaId);
  const vals = m ? { ...m, producte: prodName(m.producteId), unitat: PR(m.producteId)?.unitat } : { projecteId: preset.projecteId || '', zona: inc?.zona || '', notes: inc ? `Incidència: ${inc.titol}` : '' };
  const fields = [
    { k: 'producte', l: 'Material', req: true, list: prodNames, ph: 'Escriu o tria' },
    { k: 'quantitat', l: 'Quantitat', t: 'number', req: true, half: true },
    { k: 'unitat', l: 'Unitat', half: true, list: () => UNITS, def: () => 'unitat' },
    { k: 'data', l: 'Data', t: 'date', half: true, def: today },
    { k: 'zona', l: 'Zona', half: true, list: zones },
    ...(db.projectes.length ? [{ k: 'projecteId', l: 'Projecte', t: 'select', opts: () => projOpts(vals.projecteId) }] : []),
    { k: 'notes', l: 'Feina feta o notes', t: 'textarea' }
  ];
  openForm({
    title: m ? 'Editar material' : 'Material utilitzat', values: vals, fields,
    onMount: () => $('#f_producte').addEventListener('change', e => { const p = prodByName(e.target.value); if (p) $('#f_unitat').value = p.unitat; }),
    onSave: v => {
      const producteId = ensureProd(v.producte, { unitat: v.unitat || 'unitat' });
      const rec = { producteId, quantitat: num(v.quantitat), data: v.data || today(), projecteId: v.projecteId || '', zona: v.zona, notes: v.notes, incidenciaId: m?.incidenciaId || preset.incidenciaId || '' };
      put('materials', m ? Object.assign(m, rec) : { id: uid(), ...rec }); render(); toast('Material apuntat');
    }
  });
}

/* ---------- Factura ---------- */
function formDespesa(id, preset = {}) {
  const d = id ? db.despeses.find(x => x.id === id) : null;
  const src = d || preset;
  const admin = isAdmin();
  fx = { files: [...(src.fitxers || [])], pending: [], removed: [], nif: '', read: false, kind: 'factura' };
  const vals = { ...src, proveidor: provName(src.proveidorId), total: src.total ?? '', iva: src.iva ?? db.config.iva, projecteId: src.projecteId ?? '', categoria: src.categoria || db.config.categories[0] };
  const top = `<label class="dropzone" id="drop"><input type="file" id="fileIn" accept="image/*,application/pdf" multiple hidden><span class="qi">${ic('camera')}</span><span><b>Adjunta la factura</b><span>Fes una foto o tria el PDF. Es llegirà sola.</span></span></label>
    <div class="files" id="fileList"></div><div class="analysis" id="analysis"></div>`;
  const bottom = `<div class="calc" id="calc"></div>${admin ? `
    <details class="lines" ${(src.linies || []).length ? 'open' : ''}><summary>Productes de la factura (opcional)</summary>
      <p class="small muted" style="margin:6px 0">Amb el preu unitari sense IVA, s'afegeixen sols a la comparativa de preus.</p>
      <div class="line-head"><span>Producte</span><span>Quant.</span><span>Preu u. €</span><span></span></div>
      <div id="lines"></div><datalist id="dl_lineprod">${prodNames().map(n => `<option value="${esc(n)}">`).join('')}</datalist>
      <button type="button" class="btn line sm" id="addLine" style="margin-top:8px">${ic('plus')}Línia</button>
      <div class="tiny" id="linesSum" style="margin-top:6px"></div></details>` : ''}`;
  const fields = [
    { k: 'proveidor', l: 'Proveïdor', list: provNames, ph: 'Escriu o tria' },
    { k: 'data', l: 'Data de la factura', t: 'date', req: true, half: true, def: today },
    { k: 'numFactura', l: 'Nº de factura', half: true },
    { k: 'total', l: 'Total amb IVA (€)', t: 'number', req: true, half: true, ph: '0,00' },
    { k: 'iva', l: 'IVA', t: 'select', half: true, opts: () => IVA_OPTS.map(x => [x, x + '%']) },
    { k: 'concepte', l: 'Concepte', ph: 'Ex.: Cargols i tacs per a la sala 2' },
    ...(db.projectes.length ? [{ k: 'projecteId', l: 'Projecte', t: 'select', half: true, opts: () => projOpts(vals.projecteId) }] : []),
    { k: 'categoria', l: 'Categoria', t: 'select', half: !!db.projectes.length, opts: () => db.config.categories },
    ...(admin ? [{ k: 'pagat', l: 'Ja està pagada', t: 'checkbox' }] : []),
    { k: 'notes', l: 'Notes', t: 'textarea' }
  ];
  openForm({
    title: d ? 'Editar factura' : admin ? 'Nova factura' : 'Pujar factura', values: vals, fields, top, bottom,
    saveLabel: admin ? 'Desar' : 'Enviar',
    onMount: () => {
      bindFiles();
      (src.linies || []).forEach(l => addLine(prodName(l.producteId), l.quantitat, l.preu));
      $('#addLine')?.addEventListener('click', () => addLine());
      ['f_total', 'f_iva'].forEach(k => $('#' + k).addEventListener('input', updateCalc));
      $('#f_iva').addEventListener('change', updateCalc);
      $('#f_proveidor').addEventListener('change', e => {
        const p = provByName(e.target.value);
        if (p && !$('#f_categoria').dataset.touched) { const last = db.despeses.filter(x => x.proveidorId === p.id).sort((a, b) => (b.data || '').localeCompare(a.data || ''))[0]; if (last) $('#f_categoria').value = last.categoria; }
      });
      $('#f_categoria').addEventListener('change', e => { e.target.dataset.touched = 1; });
      $('#mBody').addEventListener('input', e => e.target.classList.remove('auto'));
      updateCalc();
    },
    onSave: async v => {
      const proveidorId = ensureProv(v.proveidor, fx.nif ? { nif: fx.nif } : {});
      if (proveidorId && fx.nif && !P(proveidorId).nif && admin) { const pv = P(proveidorId); pv.nif = fx.nif; put('proveidors', pv); }
      const linies = admin ? $$('.line-row').map(r => ({ prod: $('.l-prod', r).value.trim(), q: parseNum($('.l-qty', r).value), p: parseNum($('.l-preu', r).value) })).filter(l => l.prod)
        .map(l => ({ producteId: ensureProd(l.prod, { categoria: v.categoria }), quantitat: l.q === '' ? 1 : l.q, preu: l.p === '' ? 0 : l.p })) : (src.linies || []);
      const dup = db.despeses.find(x => x.id !== d?.id && x.proveidorId === proveidorId && proveidorId && ((v.numFactura && norm(x.numFactura) === norm(v.numFactura)) || (x.data === v.data && Math.abs(num(x.total) - num(v.total)) < 0.01)));
      if (dup && !(await askConfirm(`Sembla que aquesta factura ja existeix (${provName(proveidorId)}, ${fmtDate(dup.data)}, ${eur(dup.total)}). La vols desar igualment?`))) return false;
      const fitxers = await commitFiles();
      const rec = {
        data: v.data, proveidorId, numFactura: v.numFactura, total: num(v.total), iva: +v.iva,
        concepte: v.concepte || linies.map(l => prodName(l.producteId)).slice(0, 3).join(', '),
        projecteId: v.projecteId || '', categoria: v.categoria, notes: v.notes, fitxers, linies,
        pagat: admin ? v.pagat : false, revisada: admin
      };
      if (rec.pagat && !d?.pagat) rec.dataPagament = today();
      put('despeses', d ? Object.assign(d, rec) : { id: uid(), ...rec });
      render();
      toast(admin ? (d ? 'Factura actualitzada' : `Factura desada · ${eur(rec.total)}`) : 'Factura enviada al responsable. Gràcies!');
    }
  });
}
function bindFiles() {
  renderFiles();
  const fi = $('#fileIn'), dz = $('#drop');
  fi.addEventListener('change', () => { addFiles([...fi.files]); fi.value = ''; });
  ['dragover', 'dragenter'].forEach(ev => dz.addEventListener(ev, e => { e.preventDefault(); dz.classList.add('drag'); }));
  ['dragleave', 'drop'].forEach(ev => dz.addEventListener(ev, e => { e.preventDefault(); dz.classList.remove('drag'); }));
  dz.addEventListener('drop', e => addFiles([...e.dataTransfer.files]));
}
function renderFiles() {
  const el = $('#fileList'); if (!el) return;
  el.innerHTML = fx.files.map(f => `<span class="fchip"><span data-fview="${f.id}">${/pdf/.test(f.type) ? 'PDF' : 'Foto'} · ${esc(f.name)}</span><button type="button" data-frem="${f.id}" aria-label="Treure">${ic('x')}</button></span>`).join('');
  $$('[data-frem]', el).forEach(b => b.onclick = () => {
    const fid = b.dataset.frem; fx.files = fx.files.filter(f => f.id !== fid);
    const pi = fx.pending.findIndex(p => p.meta.id === fid); if (pi >= 0) fx.pending.splice(pi, 1); else fx.removed.push(fid);
    renderFiles();
  });
  $$('[data-fview]', el).forEach(s => s.onclick = () => { const pf = fx.pending.find(p => p.meta.id === s.dataset.fview); if (pf) showBlob(pf.file, pf.meta.name); else openFile(s.dataset.fview); });
}
function addFiles(files) {
  const ok = files.filter(f => /^image\//.test(f.type) || (fx.kind === 'factura' && (f.type === 'application/pdf' || /\.pdf$/i.test(f.name))));
  if (!ok.length) return toast(fx.kind === 'factura' ? 'Només fotos o PDF' : 'Només fotos');
  ok.forEach(file => { const meta = { id: 'tmp_' + uid(), name: file.name || 'fitxer', type: file.type || 'application/pdf', size: file.size }; fx.pending.push({ meta, file }); fx.files.push(meta); });
  renderFiles();
  if (fx.kind !== 'factura') return;
  if (db.config.autoLlegir !== false && !fx.read) { fx.read = true; readInvoice(ok[0]); }
  else if (!fx.read) { $('#analysis').innerHTML = `<button type="button" class="btn ink sm" id="readNow">${ic('search')}Llegir la factura</button>`; $('#readNow').onclick = () => { fx.read = true; readInvoice(ok[0]); }; }
}
async function commitFiles() {
  const out = [];
  for (const f of fx.files) {
    const pf = fx.pending.find(p => p.meta.id === f.id);
    if (!pf) { out.push(f); continue; }
    $('#mSave').textContent = 'Pujant fitxers…';
    out.push(await uploadFile(pf.file, fx.kind));
  }
  return out;
}
function addLine(prod = '', qty = '', preu = '') {
  const row = document.createElement('div'); row.className = 'line-row';
  row.innerHTML = `<input class="l-prod" list="dl_lineprod" value="${esc(prod)}" placeholder="Producte" aria-label="Producte"><input class="l-qty" inputmode="decimal" value="${esc(fmtNum(qty))}" placeholder="1" aria-label="Quantitat"><input class="l-preu" inputmode="decimal" value="${esc(fmtNum(preu))}" placeholder="0,00" aria-label="Preu unitari"><button type="button" class="ibtn del" aria-label="Treure línia">${ic('x')}</button>`;
  $('button', row).onclick = () => { row.remove(); updateCalc(); };
  row.addEventListener('input', updateCalc);
  $('#lines').appendChild(row); updateCalc();
}
function updateCalc() {
  const calc = $('#calc'); if (!calc) return;
  const t = parseNum($('#f_total')?.value), iva = +($('#f_iva')?.value || 0);
  calc.innerHTML = t === '' ? '<span>Escriu el total i es calcula la base i l\'IVA.</span>' : (() => { const b = t / (1 + iva / 100); return `<span>Base <b>${eur(b)}</b></span><span>IVA ${iva}% <b>${eur(t - b)}</b></span><span>Total <b>${eur(t)}</b></span>`; })();
  const ls = $$('.line-row').map(r => (parseNum($('.l-qty', r).value) || 1) * num($('.l-preu', r).value)).reduce((a, b) => a + b, 0);
  const el = $('#linesSum'); if (el) el.innerHTML = ls ? `Suma de línies: <b>${eur(ls)}</b>${t !== '' ? ` · base de la factura: ${eur(t / (1 + iva / 100))}` : ''}` : '';
}

/* ================= LECTURA AUTOMÀTICA DE FACTURES ================= */
const setStatus = h => { const a = $('#analysis'); if (a) { a.className = 'analysis'; a.innerHTML = h; } };
async function readInvoice(file) {
  setStatus('<div class="loading">Llegint la factura…</div>');
  let text = '';
  try {
    if (file.type === 'application/pdf' || /\.pdf$/i.test(file.name)) {
      const pdf = await openPdf(file); text = await pdfText(pdf);
      if (text.replace(/\s/g, '').length < 40) { setStatus('<div class="loading">PDF escanejat: reconeixent el text…</div>'); text = await ocr(await pdfCanvas(pdf)); }
    } else if (/^image\//.test(file.type)) text = await ocr(file);
  } catch (e) { console.warn(e); setStatus("No s'ha pogut llegir automàticament. Omple les dades a mà."); return; }
  if ($('#analysis')) applyAnalysis(analyzeText(text));
}
async function openPdf(file) { await loadScript(LIBS.pdf); window.pdfjsLib.GlobalWorkerOptions.workerSrc = LIBS.pdfWorker; return window.pdfjsLib.getDocument({ data: await file.arrayBuffer() }).promise; }
async function pdfText(pdf) {
  let out = '';
  for (let i = 1; i <= Math.min(pdf.numPages, 4); i++) {
    const c = await (await pdf.getPage(i)).getTextContent(), rows = {};
    c.items.forEach(it => { const y = Math.round(it.transform[5] / 3) * 3; (rows[y] = rows[y] || []).push([it.transform[4], it.str]); });
    Object.keys(rows).sort((a, b) => b - a).forEach(y => { out += rows[y].sort((a, b) => a[0] - b[0]).map(x => x[1]).join(' ').replace(/\s+/g, ' ') + '\n'; });
  }
  return out;
}
async function pdfCanvas(pdf) { const page = await pdf.getPage(1), vp = page.getViewport({ scale: 2.2 }), cv = document.createElement('canvas'); cv.width = vp.width; cv.height = vp.height; await page.render({ canvasContext: cv.getContext('2d'), viewport: vp }).promise; return cv; }
async function ocr(img) {
  await loadScript(LIBS.ocr);
  const { data } = await window.Tesseract.recognize(img, 'spa+cat', { logger: m => { if (m.status === 'recognizing text') setStatus(`<div class="loading">Reconeixent el text… ${Math.round(m.progress * 100)}%</div>`); } });
  return data.text || '';
}
const AMT_RE = /(?:^|[^\d,.])(\d{1,3}(?:\.\d{3})+,\d{2}|\d+,\d{2}|\d{1,3}(?:,\d{3})+\.\d{2}|\d+\.\d{2})(?!\d)/g;
function parseAmount(s) { s = /,\d{2}$/.test(s) ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, ''); const n = parseFloat(s); return isFinite(n) ? n : null; }
const stripDates = l => l.replace(/\b\d{1,2}[\/.\-]\d{1,2}[\/.\-]\d{2,4}\b/g, ' ');
const amountsIn = l => [...stripDates(l).matchAll(AMT_RE)].map(m => parseAmount(m[1])).filter(v => v != null);
function analyzeText(raw) {
  const text = raw.replace(/\r/g, '').replace(/\b([A-Z])[\s\-.](\d{7,8})\b/g, '$1$2');
  const lines = text.split('\n').map(l => l.trim()).filter(Boolean);
  const r = { suggestions: [], warnings: [] };
  const dm = text.match(/(?:data|fecha|date)[^\d\n]{0,25}(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{2,4})/i) || text.match(/\b(\d{1,2})[\/\-.](\d{1,2})[\/\-.](20\d{2}|\d{2})\b/);
  if (dm) { let [, dd, mm, yy] = dm; if (yy.length === 2) yy = '20' + yy; if (+mm >= 1 && +mm <= 12 && +dd >= 1 && +dd <= 31) r.data = `${yy}-${pad(+mm)}-${pad(+dd)}`; }
  const nre = /(?:n[ºo°]\.?\s*(?:de\s*)?factura|factura\s*(?:n[ºo°]\.?|n[úu]m\.?|número)?|n[úu]m(?:ero)?\.?\s*(?:de\s*)?factura|invoice\s*(?:no\.?|#|number)?|fra\.?\s*n[ºo°]?)\s*[:.#]?\s*([A-Z0-9][A-Z0-9\-\/.]{1,24})/gi;
  for (const m of text.matchAll(nre)) { const c = m[1].replace(/[.\-\/]$/, ''); if (/\d/.test(c) && !/^\d{1,2}[\/.\-]\d{1,2}[\/.\-]\d{2,4}$/.test(c)) { r.numFactura = c; break; } }
  let tot = null;
  lines.forEach(l => { if (/total/i.test(l) && !/sub\s*-?\s*total|base|descompte|dto|unitari|bruto|brut\b/i.test(l)) { const a = amountsIn(l); if (a.length) { const v = a[a.length - 1]; if (tot == null || v > tot) tot = v; } } });
  if (tot == null) { const all = lines.flatMap(amountsIn); if (all.length) tot = Math.max(...all); }
  if (tot != null) r.total = tot;
  let base = null;
  lines.forEach(l => { if (/base\s+(imposable|imponible)|subtotal|sub-total/i.test(l)) { const a = amountsIn(l); if (a.length) { const v = a[a.length - 1]; if (base == null || v > base) base = v; } } });
  if (base != null && tot != null && base < tot) r.base = base;
  const iv = text.match(/(?:iva|i\.v\.a\.?)[^\n%]{0,20}?\b(21|10|4)(?:[.,]0+)?\s*%/i) || text.match(/\b(21|10|4)(?:[.,]0+)?\s*%/);
  if (iv) r.iva = +iv[1];
  else if (r.base && r.total) { const rate = (r.total / r.base - 1) * 100, near = IVA_OPTS.find(x => Math.abs(x - rate) < 0.6); if (near != null) r.iva = near; }
  if (r.total && r.base && r.iva != null && Math.abs(r.base * (1 + r.iva / 100) - r.total) > 0.05) r.warnings.push(`La base (${eur(r.base)}) més l'IVA del ${r.iva}% no quadra amb el total (${eur(r.total)}). Pot haver-hi IVA mixt o descomptes.`);
  const own = String(db.config.nifPropi || '').toUpperCase();
  const nifs = [...new Set([...text.matchAll(/\b([ABCDEFGHJNPQRSUVW]\d{7}[0-9A-J]|\d{8}[A-HJ-NP-TV-Z]|[XYZ]\d{7}[A-Z])\b/g)].map(m => m[1]))].filter(n => n !== own);
  r.nif = nifs[0] || '';
  let prov = nifs.map(n => db.proveidors.find(p => p.nif && p.nif.toUpperCase() === n)).find(Boolean);
  if (!prov) { const low = norm(text); prov = [...db.proveidors].sort((a, b) => b.nom.length - a.nom.length).find(p => p.nom.length >= 4 && low.includes(norm(p.nom))); }
  if (prov) { r.proveidor = prov.nom; r.provKnown = true; }
  else { const cand = lines.slice(0, 8).find(l => /[a-zà-ú]{3}/i.test(l) && l.length <= 45 && !/factura|invoice|fecha|data|p[àa]gina|nif|cif|tel|@|www|http|c\/|carrer|calle|avda|cliente|client/i.test(l)); if (cand) r.proveidor = cand.replace(/[^\p{L}\d\s.,&'\-]/gu, '').trim(); }
  const low = lines.map(norm), used = new Set();
  [...db.productes].sort((a, b) => b.nom.length - a.nom.length).forEach(p => {
    if (p.nom.length < 3) return;
    const i = low.findIndex((l, x) => !used.has(x) && l.includes(norm(p.nom))); if (i < 0) return;
    const a = amountsIn(lines[i]); if (!a.length) return;
    used.add(i); r.suggestions.push(lineGuess(p.nom, a, true));
  });
  lines.forEach((l, i) => {
    if (used.has(i) || r.suggestions.length >= 15) return;
    if (/total|base|iva|i\.v\.a|subtotal|descompte|dto|forma de pago|venciment|vencimiento|iban|cuenta|pàgina|página|nif|cif/i.test(l)) return;
    const a = amountsIn(l); if (a.length < 2) return;
    const desc = stripDates(l).split(/\s\d/)[0].replace(/^[A-Z0-9\-]{3,}\s+/, '').replace(/[|:;]+/g, ' ').trim();
    if (!/[a-zà-ú]{3}/i.test(desc) || desc.length > 60) return;
    r.suggestions.push(lineGuess(desc, a, false));
  });
  return r;
}
function lineGuess(name, a, known) {
  let preu = a[0], qty = 1;
  if (a.length >= 2) { const tot = a[a.length - 1], pu = a[a.length - 2]; preu = pu; if (pu > 0) { const q = tot / pu; if (Math.abs(q - Math.round(q)) < 0.02 && q >= 1) qty = Math.round(q); else if (q > 0.01) qty = +q.toFixed(2); } }
  return { name, preu, qty, known };
}
function applyAnalysis(r) {
  const set = (k, v, force) => { const el = $('#f_' + k); if (!el || v == null || v === '' || (el.value && !force)) return false; el.value = k === 'total' ? fmtNum(v) : v; el.classList.add('auto'); return true; };
  const got = [];
  if (r.data && set('data', r.data, true)) got.push(`Data <b>${fmtDate(r.data)}</b>`);
  if (r.proveidor && set('proveidor', r.proveidor)) { got.push(`Proveïdor <b>${esc(r.proveidor)}</b>${r.provKnown ? '' : ' (nou, revisa el nom)'}`); $('#f_proveidor').dispatchEvent(new Event('change')); }
  if (r.total != null && set('total', r.total)) got.push(`Total <b>${eur(r.total)}</b>`);
  if (r.iva != null) { $('#f_iva').value = r.iva; $('#f_iva').classList.add('auto'); got.push(`IVA <b>${r.iva}%</b>`); }
  if (r.numFactura && set('numFactura', r.numFactura)) got.push(`Nº <b>${esc(r.numFactura)}</b>`);
  if (r.nif) { fx.nif = r.nif; got.push(`NIF <b>${esc(r.nif)}</b>`); }
  updateCalc();
  const canLines = !!$('#lines');
  const sugg = canLines && r.suggestions.length ? `<div style="margin-top:10px"><b>Productes detectats</b>
    ${r.suggestions.map((s, i) => `<label class="sg"><input type="checkbox" data-sg="${i}" ${s.known ? 'checked' : ''}> <span>${esc(s.name)} — ${fmtNum(s.qty)} × ${eur(s.preu)}${s.known ? ' <span class="tape t-ok">conegut</span>' : ''}</span></label>`).join('')}
    <button type="button" class="btn ink sm" id="addSugg" style="margin-top:6px">Afegir a la factura</button></div>` : '';
  const a = $('#analysis');
  a.className = 'analysis' + (r.warnings.length || !got.length ? ' warn' : '');
  a.innerHTML = got.length ? `<b>Factura llegida.</b> Revisa els camps marcats en groc:<ul><li>${got.join('</li><li>')}</li></ul>${r.warnings.map(w => `<p style="margin:6px 0 0">${w}</p>`).join('')}${sugg}`
    : `<b>No he trobat dades clares.</b> Omple-les a mà. Les fotos funcionen millor rectes, amb bona llum i tota la factura dins.${sugg}`;
  const b = $('#addSugg');
  if (b) b.onclick = () => { $$('[data-sg]', a).filter(c => c.checked).forEach(c => { const s = r.suggestions[+c.dataset.sg]; addLine(s.name, s.qty, s.preu); }); $('details.lines').open = true; toast('Línies afegides: revisa-les'); b.disabled = true; };
  if (!$('#f_concepte').value && r.suggestions.length) { $('#f_concepte').value = r.suggestions.slice(0, 3).map(s => s.name).join(', '); $('#f_concepte').classList.add('auto'); }
}

/* ================= VISOR DE FITXERS ================= */
async function openFile(fid) {
  const meta = [...db.despeses.flatMap(d => d.fitxers || []), ...db.incidencies.flatMap(i => i.fotos || [])].find(f => f.id === fid) || { name: 'Fitxer' };
  toast('Obrint…');
  try { const b = await getBlob(fid); if (!b) return toast("No s'ha trobat el fitxer"); showBlob(b, meta.name); }
  catch (e) { toast('⚠ ' + e.message); }
}
let viewerUrl = null;
function showBlob(blob, name) {
  if (viewerUrl) URL.revokeObjectURL(viewerUrl);
  viewerUrl = URL.createObjectURL(blob);
  $('#vTitle').textContent = name;
  $('#vBody').innerHTML = (/^image\//.test(blob.type) ? `<img src="${viewerUrl}" alt="${esc(name)}">` : `<iframe src="${viewerUrl}" title="${esc(name)}"></iframe>`) +
    `<div class="vlinks"><a class="btn or sm" href="${viewerUrl}" target="_blank" rel="noopener">Pantalla completa</a><a class="btn line sm" href="${viewerUrl}" download="${esc(name)}">${ic('dl')}Descarregar</a></div>`;
  $('#viewer').showModal();
}
$('#vClose').addEventListener('click', () => $('#viewer').close());
async function cleanupFiles() {
  if (isRemote()) return;
  try {
    const used = new Set([...db.despeses.flatMap(d => (d.fitxers || []).map(f => f.id)), ...db.incidencies.flatMap(i => (i.fotos || []).map(f => f.id))]);
    for (const k of (await store.keys('files')) || []) if (!used.has(k)) await store.del('files', k);
  } catch (e) { }
}

/* ================= EXPORTACIONS ================= */
function download(name, content, type) {
  const blob = content instanceof Blob ? content : new Blob([content], { type });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name;
  document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
}
const csvCell = v => { if (typeof v === 'number') v = String(+v.toFixed(2)).replace('.', ','); if (typeof v === 'boolean') v = v ? 'Sí' : 'No'; v = String(v ?? ''); return /[";\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v; };
const csv = rows => '﻿' + rows.map(r => r.map(csvCell).join(';')).join('\r\n');
const despesesRows = list => [['Data', 'Proveïdor', 'NIF', 'Nº factura', 'Concepte', 'Projecte', 'Categoria', 'Base', 'IVA %', 'Quota IVA', 'Total', 'Pagada', 'Data pagament', 'Pujada per', 'Adjunts']]
  .concat([...list].sort((a, b) => (a.data || '').localeCompare(b.data || '')).map(d => [fmtDate(d.data), provName(d.proveidorId), P(d.proveidorId)?.nif || '', d.numFactura, d.concepte, projName(d.projecteId), d.categoria, baseOf(d), num(d.iva), ivaOf(d), num(d.total), !!d.pagat, fmtDate(d.dataPagament), d.creatPer || '', (d.fitxers || []).length]));
function exportPeriodCSV() {
  const list = db.despeses.filter(d => inRange(d.data, periodRange(state.per)));
  if (!list.length) return toast('No hi ha despeses en aquest període');
  download(`despeses-${periodLabel(state.per).replace(/\s/g, '-')}.csv`, csv(despesesRows(list)), 'text/csv;charset=utf-8');
}
const safeName = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^\w.\-]+/g, '_').slice(0, 40);
async function exportPeriodZip() {
  const r = periodRange(state.per), list = db.despeses.filter(d => inRange(d.data, r) && (d.fitxers || []).length);
  if (!list.length) return toast('No hi ha factures adjuntes en aquest període');
  toast('Preparant el ZIP…');
  try {
    await loadScript(LIBS.zip); const zip = new window.JSZip();
    for (const d of list) for (const [i, f] of d.fitxers.entries()) {
      const b = await getBlob(f.id).catch(() => null); if (!b) continue;
      const ext = (f.name.match(/\.[a-z0-9]+$/i) || [/pdf/.test(f.type) ? '.pdf' : '.jpg'])[0];
      zip.file(`${d.data}_${safeName(provName(d.proveidorId) || 'despesa')}_${safeName(d.numFactura || d.id)}${i ? '_' + (i + 1) : ''}${ext}`, b);
    }
    zip.file('resum.csv', csv(despesesRows(db.despeses.filter(d => inRange(d.data, r)))));
    download(`factures-${safeName(periodLabel(state.per))}.zip`, await zip.generateAsync({ type: 'blob' }));
  } catch (e) { toast("No s'ha pogut crear el ZIP (cal connexió)"); }
}
const blobToDataURL = b => new Promise(res => { const fr = new FileReader(); fr.onload = () => res(fr.result); fr.readAsDataURL(b); });
async function backup() {
  toast('Preparant la còpia…');
  const files = {};
  if (!isRemote()) for (const f of [...db.despeses.flatMap(d => d.fitxers || []), ...db.incidencies.flatMap(i => i.fotos || [])]) { const b = await store.get('files', f.id); if (b) files[f.id] = await blobToDataURL(b); }
  download(`panxa-manteniment-copia-${today()}.json`, JSON.stringify({ app: 'panxa-manteniment', v: 3, data: today(), db, files }), 'application/json');
}
async function restore(file) {
  try {
    const j = JSON.parse(await file.text());
    if (j.app !== 'panxa-manteniment' || !j.db) throw new Error('format');
    if (!(await askConfirm(`Restaurar la còpia del ${fmtDate(j.data)}? Substituirà totes les dades d'aquest dispositiu.`))) return;
    for (const [id, url] of Object.entries(j.files || {})) await store.set('files', id, await (await fetch(url)).blob());
    db = normalize(j.db); saveLocal(); route(); toast('Còpia restaurada');
  } catch (e) { toast('Aquest fitxer no és una còpia vàlida'); }
}
$('#restoreInput').addEventListener('change', e => { const f = e.target.files[0]; e.target.value = ''; if (f) restore(f); });

/* ================= INICI ================= */
(async function init() {
  if (session) {
    if (isRemote()) loadQueue();
    db = normalize(await store.get('kv', cacheKey()));
    if (!isRemote() && !db.despeses.length && !db.preus.length) {
      // dades de versions anteriors
      const v2 = await store.get('kv', 'db');
      if (v2) db = normalize(v2);
    }
  }
  route();
  if (isRemote()) { pull(true); flush(); }
  try { if (navigator.storage?.persist) navigator.storage.persist(); } catch (e) { }
})();
