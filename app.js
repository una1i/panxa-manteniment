/* =========================================================
   Manteniment · La Panxa del Bou — v3
   - Mode equip: dades compartides en un full de Google (Apps Script)
   - Mode prova: dades només en aquest dispositiu (IndexedDB)
   ========================================================= */
'use strict';

/* ================= CONFIGURACIÓ ================= */
/* Adreça del full (aplicació web de l'Apps Script). Amb això posat, ningú no l'ha d'escriure per entrar. */
const FULL_URL = 'https://script.google.com/macros/s/AKfycbyT4byy07znbTw8pFDbmJXYFeHERjGQqB2DbNxr0tuJG3sO60JS5EXkC4RBufxHxGxvNw/exec';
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
/* Els contactes (impressió 3D, serigrafia…) es guarden amb els proveïdors però no en formen part */
const esC = p => p?.tipus === 'contacte';
const isOficial = p => !esC(p) && (!p?.estat || p.estat === 'Oficial');
const candidats = () => db.proveidors.filter(p => !esC(p) && !isOficial(p));
const checkCount = p => CAND_CHECK.filter(([k]) => p.check && p.check[k]).length;
const DEFAULT_AREES = ['Monitors', 'Recepció', 'Bar', 'Neteja', 'Esdeveniments'];
const COLLS = ['incidencies', 'proveidors', 'productes', 'preus', 'despeses', 'projectes', 'materials', 'tasques', 'registres', 'usuaris'];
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
  cal: '<rect x="3.5" y="5" width="17" height="15.5" rx="2"/><path d="M3.5 10h17M8 2.8v4M16 2.8v4"/>',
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
  pin: '<path d="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/>',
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
/* El PIN només es queda al dispositiu si el responsable ho demana; si no, s'oblida en tancar el navegador */
let session = (() => { try { const s = JSON.parse(localStorage.getItem(SKEY)); if (s && !s.pin) { const p = sessionStorage.getItem(SKEY + ':pin'); if (p) s.pin = p; } return s; } catch (e) { return null; } })();
const saveSession = () => {
  try {
    if (!session) { localStorage.removeItem(SKEY); sessionStorage.removeItem(SKEY + ':pin'); return; }
    const { pin, ...rest } = session;
    localStorage.setItem(SKEY, JSON.stringify(session.recPin ? session : rest));
    pin && !session.recPin ? sessionStorage.setItem(SKEY + ':pin', pin) : sessionStorage.removeItem(SKEY + ':pin');
  } catch (e) { }
};
const isRemote = () => !!session && session.mode === 'remote';
const isAdmin = () => !!session && (session.mode === 'local' ? session.role !== 'equip' : session.role === 'admin');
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
const defaultConfig = () => ({ categories: [...DEFAULT_CATS], iva: 21, nifPropi: '', estrellaId: '', autoLlegir: true, equip: [], zones: [], arees: [...DEFAULT_AREES], carpM: [] });
const emptyDb = () => ({ v: 3, config: defaultConfig(), incidencies: [], proveidors: [], productes: [], preus: [], despeses: [], projectes: [], materials: [], tasques: [], registres: [], usuaris: [] });
function normalize(raw) {
  const d = emptyDb();
  if (raw && typeof raw === 'object') {
    COLLS.forEach(c => { if (Array.isArray(raw[c])) d[c] = raw[c]; });
    const cfg = raw.config || {};
    Object.keys(cfg).forEach(k => { if (cfg[k] != null && cfg[k] !== '') d.config[k] = cfg[k]; });
    ['categories', 'equip', 'zones', 'arees'].forEach(k => { if (!Array.isArray(d.config[k])) d.config[k] = k === 'categories' ? [...DEFAULT_CATS] : k === 'arees' ? [...DEFAULT_AREES] : []; });
    if (!d.config.categories.length) d.config.categories = [...DEFAULT_CATS];
    /* Carpetes reanomenades */
    const REN = { 'Monitors i cursos': 'Monitors', 'Recepció i botiga': 'Recepció', 'Recepció i bar': 'Recepció', 'Competicions i esdeveniments': 'Esdeveniments' }, nou = x => REN[x] || x;
    d.config.arees = [...new Set(d.config.arees.flatMap(x => x === 'Recepció i botiga' || x === 'Recepció i bar' ? ['Recepció', 'Bar'] : [nou(x)]))];
    ['tasques', 'despeses'].forEach(c => (d[c] || []).forEach(x => { if (REN[x.area]) x.area = REN[x.area]; }));
    (d.proveidors || []).forEach(p => { if (Array.isArray(p.arees)) p.arees = p.arees.map(nou); });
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
/* Aparells que van entrar amb una adreça antiga del full: passen a la bona sense perdre els canvis pendents */
if (FULL_URL && session && session.url && session.url !== FULL_URL) {
  try {
    ['panxa-cua:', 'panxa-no-desats:'].forEach(p => { const v = localStorage.getItem(p + session.url); if (v && !localStorage.getItem(p + FULL_URL)) localStorage.setItem(p + FULL_URL, v); localStorage.removeItem(p + session.url); });
  } catch (e) { }
  session.url = FULL_URL; saveSession();
}
const sync = { srv: null, queue: [], failed: [], busy: false, status: 'ok', timer: null };
/* Còpia del que diu el full, per enviar només els camps que hem canviat */
let base = new Map();
const bKey = (c, id) => c + ':' + id;
function setBase(d) { base = new Map(); COLLS.forEach(c => (d[c] || []).forEach(r => base.set(bKey(c, r.id), JSON.stringify(r)))); }
const FKEY = () => 'panxa-no-desats:' + (session?.url || '');
const loadFailed = () => { try { sync.failed = JSON.parse(localStorage.getItem(FKEY())) || []; } catch (e) { sync.failed = []; } };
const saveFailed = () => { try { localStorage.setItem(FKEY(), JSON.stringify(sync.failed)); } catch (e) { } };
const loadQueue = () => { try { sync.queue = JSON.parse(localStorage.getItem(QKEY())) || []; } catch (e) { sync.queue = []; } loadFailed(); };
const saveQueue = () => { try { localStorage.setItem(QKEY(), JSON.stringify(sync.queue)); } catch (e) { } };
const opKey = o => o.op === 'config' ? 'c:' + o.key : o.coll + ':' + (o.rec ? o.rec.id : o.id);

function put(coll, rec) {
  rec.modificat = nowIso(); rec.modificatPer = me();
  if (!rec.creat) { rec.creat = rec.modificat; rec.creatPer = me(); }
  applyOp({ op: 'put', coll, rec });
  const full = JSON.parse(JSON.stringify(rec)), b = base.get(bKey(coll, rec.id));
  if (!b) { enqueue({ op: 'put', coll, rec: full }); return rec; }
  const old = JSON.parse(b), part = { id: rec.id };
  new Set([...Object.keys(old), ...Object.keys(full)]).forEach(k => { if (JSON.stringify(old[k]) !== JSON.stringify(full[k])) part[k] = k in full ? full[k] : null; });
  part.modificat = full.modificat; part.modificatPer = full.modificatPer;
  enqueue({ op: 'put', coll, rec: part, parc: true });
  return rec;
}
function del(coll, id) { applyOp({ op: 'del', coll, id }); enqueue({ op: 'del', coll, id }); }
function setCfg(key, value) { applyOp({ op: 'config', key, value }); enqueue({ op: 'config', key, value }); }
function applyOp(o) {
  _rg = null;
  if (o.op === 'config') { db.config[o.key] = o.value; return; }
  const arr = db[o.coll]; if (!arr) return;
  const i = arr.findIndex(x => x.id === (o.rec ? o.rec.id : o.id));
  if (o.op === 'del') { if (i >= 0) arr.splice(i, 1); return; }
  if (o.parc) {   /* només alguns camps: es barregen amb el que ja hi ha */
    const r = i >= 0 ? { ...arr[i] } : { id: o.rec.id };
    Object.entries(o.rec).forEach(([k, v]) => { if (v === null) delete r[k]; else r[k] = v; });
    if (i >= 0) arr[i] = r; else arr.push(r);
    return;
  }
  if (i >= 0) { if (arr[i] !== o.rec) arr[i] = o.rec; } else arr.push(o.rec);
}
function enqueue(op) {
  saveLocal();
  if (!isRemote()) return;
  const k = opKey(op), prev = sync.queue.find(o => opKey(o) === k);
  if (op.parc && prev && prev.op === 'put') op = { ...op, parc: !!prev.parc, rec: { ...prev.rec, ...op.rec } };   /* no perdre els camps del canvi anterior */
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
    if (failed.length) {   /* no es perden: es queden en aquest dispositiu i surt un avís */
      failed.forEach(f => { const k = opKey(f.op); sync.failed = sync.failed.filter(x => opKey(x.op) !== k); sync.failed.push({ op: f.op, err: f.err, t: nowIso() }); });
      saveFailed(); toast('No s\'ha pogut desar: ' + failed[0].err); setTimeout(() => pull(true), 500);
    }
    setSync(sync.queue.length ? 'saving' : 'ok');
    sync.busy = false;
    if (sync.queue.length) flush();
  } catch (e) {
    sync.busy = false; setSync('offline');
    clearTimeout(sync.timer); sync.timer = setTimeout(flush, 20000);
  }
}
/* Avisos fixos (no es poden prémer): codi del full antic i canvis que no s'han desat */
function avisosSync() {
  if (!isRemote()) return '';
  const av = (t, x, extra = '') => `<div class="avis"><span class="ai">${ic('alert')}</span><span><b>${t}</b><span class="x">${x}</span>${extra}</span></div>`;
  let h = '';
  if (sync.srv === 0) h += isAdmin()
    ? av('Falta actualitzar el codi del full de Google', 'Fins que no ho facis, les tasques, les carpetes i els colors no es desaran per a tothom.')
    : av('Algunes coses no es poden desar', 'Avisa el responsable: ha d\'actualitzar el codi del full de Google. Fins llavors, les tasques que facis es queden només en aquest aparell.');
  if (sync.failed.length) h += av(`${pl(sync.failed.length, 'canvi no desat', 'canvis no desats')}`, `Es guarden en aquest aparell perquè no es perdin. Últim error: ${esc(sync.failed[sync.failed.length - 1].err || '')}`,
    `<span style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px">${btn('retry-failed', 'Tornar a provar', 'line', 'refresh')}${isAdmin() ? btn('drop-failed', 'Descartar-los', 'ghost', 'trash') : ''}</span>`);
  return h ? `<div class="alerts" style="margin-bottom:18px">${h}</div>` : '';
}
let needRender = false;
const userBusy = () => $('#modal').open || $('#confirmDlg').open || document.activeElement?.matches?.('[data-search],input,textarea,select');
async function pull(quiet) {
  if (!isRemote()) return;
  try {
    const r = await api('load');
    if (!r.ok) { if (r.auth === false) return authLost(r.error); if (!quiet && r.error) toast(r.error); setSync('offline'); return; }
    sync.srv = r.versio || 0;
    if (session.role !== r.role) { session.role = r.role; saveSession(); }
    if (r.jo) { const u = r.jo.personal && r.jo.nom ? r.jo.nom : session.user; if (JSON.stringify(session.jo) !== JSON.stringify(r.jo) || u !== session.user) { session.jo = r.jo; session.user = u; saveSession(); } }
    db = normalize(r.db);
    setBase(db);
    sync.failed.forEach(f => applyOp(f.op));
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
const provByName = n => db.proveidors.find(p => !esC(p) && norm(p.nom) === norm(n));
const contactes = () => db.proveidors.filter(esC);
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
const zones = () => [...new Set([...(db.config.zones || []), ...db.incidencies.map(i => i.zona), ...db.materials.map(m => m.zona), ...db.tasques.map(t => t.zona)].filter(Boolean))].sort((a, b) => a.localeCompare(b, 'ca'));
const team = () => [...new Set([...(db.config.equip || []), ...(db.usuaris || []).filter(u => u.actiu !== false).map(u => u.nom), me()].filter(Boolean))].sort((a, b) => a.localeCompare(b, 'ca'));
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
  const r = provStats().filter(x => provEsp(P(x.id))).filter(x => x.productes > 0 || x.factures > 0);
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
const spentIn = r => sum(dsp().filter(d => inRange(d.data, r)), d => d.total);

/* ================= ANÀLISI AUTOMÀTIC ================= */
function analysis() {
  const out = [];
  const urgent = openInc().filter(i => i.urgencia === 'Urgent');
  if (urgent.length) out.push({ lvl: 'bad', t: `${pl(urgent.length, 'incidència urgent', 'incidències urgents')} per resoldre`, x: urgent.slice(0, 2).map(i => esc(i.titol)).join(' · '), h: 'incidencies' });
  const fora = openInc().filter(i => i.prevista && i.prevista < today());
  if (fora.length) out.push({ lvl: 'bad', t: `${pl(fora.length, 'incidència fora de termini', 'incidències fora de termini')}`, x: fora.slice(0, 2).map(i => `${esc(i.titol)} (${fmtDate(i.prevista)})`).join(' · '), h: 'incidencies' });
  const old = openInc().filter(i => i.creat && days(i.creat, today()) > 7);
  if (old.length) out.push({ lvl: 'warn', t: `${pl(old.length, 'incidència oberta', 'incidències obertes')} fa més d'una setmana`, x: old.slice(0, 2).map(i => esc(i.titol)).join(' · '), h: 'incidencies' });
  if (!isAdmin()) return out;
  const tard = pendentsAra().filter(x => x.grup === 'tard'), perd = rutinesPerdudes();
  if (tard.length) out.push({ lvl: 'bad', t: pl(tard.length, 'tasca endarrerida', 'tasques endarrerides'), x: tard.slice(0, 2).map(x => esc(x.t.titol)).join(' · '), h: 'control' });
  if (perd.length) out.push({ lvl: 'warn', t: `Ahir ${perd.length === 1 ? 'va quedar 1 rutina' : `van quedar ${perd.length} rutines`} sense acabar`, x: perd.slice(0, 3).map(t => esc(t.titol)).join(' · '), h: 'control' });
  const rev = dsp().filter(d => d.revisada === false);
  if (rev.length) out.push({ lvl: 'warn', t: `${pl(rev.length, 'factura pujada', 'factures pujades')} per l'equip per revisar`, x: 'Comprova les dades i desa-les per donar-les per bones.', h: 'despeses', f: { estat: 'revisar' } });
  let saving = 0, n = 0, ex = null;
  dsp().forEach(d => (d.linies || []).forEach(l => {
    const best = pricesFor(l.producteId)[0];
    if (best && best.proveidorId !== d.proveidorId && num(l.preu) > best.preu * 1.05) {
      const s = (num(l.preu) - best.preu) * (num(l.quantitat) || 1); saving += s; n++;
      if (!ex || s > ex.s) ex = { s, prod: prodName(l.producteId), prov: provName(best.proveidorId) };
    }
  }));
  if (n) out.push({ lvl: 'bad', t: `Podries haver estalviat ${eur(saving)}`, x: `${pl(n, 'línia', 'línies')} de factura per sobre del millor preu. Ex.: ${esc(ex.prod)} és més barat a ${esc(ex.prov)}.`, h: 'preus' });
  const ups = [];
  db.productes.forEach(pr => db.proveidors.filter(p => !esC(p)).forEach(pv => { const t = trendFor(pr.id, pv.id); if (t != null && t > 5) ups.push({ pr, pv, t }); }));
  ups.sort((a, b) => b.t - a.t);
  if (ups.length) out.push({ lvl: 'warn', t: ups.length === 1 ? '1 preu ha pujat' : `${ups.length} preus han pujat`, x: ups.slice(0, 3).map(u => `${esc(u.pr.nom)} a ${esc(u.pv.nom)} (${pctTxt(u.t)})`).join(' · '), h: 'producte-' + ups[0].pr.id });
  const pend = dsp().filter(d => !d.pagat);
  if (pend.length) {
    const oldest = pend.reduce((m, d) => (d.data || '9') < (m.data || '9') ? d : m, pend[0]);
    const dd = days(oldest.data, today());
    out.push({ lvl: dd > 30 ? 'bad' : 'warn', t: `${eur(sum(pend, d => d.total))} pendents de pagar`, x: `${pl(pend.length, 'factura', 'factures')}. ${dd > 0 ? `La més antiga fa ${pl(dd, 'dia', 'dies')}.` : 'Totes són d\'avui.'}`, h: 'despeses', f: { estat: 'pendent' } });
  }
  const noFile = dsp().filter(d => !(d.fitxers || []).length);
  if (noFile.length) out.push({ lvl: 'info', t: `${pl(noFile.length, 'despesa', 'despeses')} sense factura adjunta`, x: 'Adjunta-hi la foto o el PDF per tenir-ho a punt per a la gestoria.', h: 'despeses', f: { adj: 'no' } });
  const seen = {}; let dup = 0;
  dsp().forEach(d => { const k = d.numFactura ? `${d.proveidorId}|${norm(d.numFactura)}` : `${d.proveidorId}|${d.data}|${num(d.total).toFixed(2)}`; if (seen[k]) dup++; else seen[k] = 1; });
  if (dup) out.push({ lvl: 'bad', t: dup === 1 ? '1 possible factura duplicada' : `${dup} possibles factures duplicades`, x: 'Mateix proveïdor i número de factura, o mateix import i data.', h: 'despeses' });
  db.projectes.filter(p => num(p.pressupost) > 0 && p.estat !== 'Acabat').forEach(p => {
    const g = sum(dsp().filter(d => d.projecteId === p.id), d => d.total), r = g / num(p.pressupost);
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
  f: { per: '', proj: '', prov: '', cat: '', estat: '', adj: '', area: '' },
  tk: { seg: 'pendents', area: '', meves: false, qui: '' }, provA: '',
  pf: { cat: '' },
  inc: { estat: 'obertes', zona: '', meves: false },
  sp: (() => { try { const v = localStorage.getItem('panxa-espai'); return ['m', 'c'].includes(v) ? v : 'r'; } catch (e) { return 'r'; } })(), cal: { m: today().slice(0, 7), d: today() },
  cmp: [], per: curPeriod('mes')
};
const N = { responsables: ['responsables', 'Responsables', 'user'], contactes: ['contactes', 'Contactes', 'phone'], inici: ['inici', 'Inici', 'home'], calendari: ['calendari', 'Calendari', 'cal'], tasques: ['tasques', 'Tasques', 'check'], control: ['control', 'Control', 'chart'], incidencies: ['incidencies', 'Incidències', 'alert'], preus: ['preus', 'Preus', 'tag'], proveidors: ['proveidors', 'Proveïdors', 'truck'], pendents: ['pendents', 'Pendents de contactar', 'phone'], despeses: ['despeses', 'Despeses', 'receipt'], projectes: ['projectes', 'Projectes', 'folder'], material: ['material', 'Material', 'box'], informes: ['informes', 'Informes', 'chart'] };
const navDe = t => t.split(' ').map(k => N[k]);
const NAV_M = navDe('inici incidencies calendari despeses tasques preus proveidors pendents projectes material informes');
const NAV_C = navDe('inici contactes');
const NAV_R = navDe('inici calendari tasques responsables control proveidors preus despeses informes');
/* Menús personalitzats: noms, ordre i què s'amaga. config.menu = { r: [{k, nom, off}], m: [...] } */
function menuDe(sp) {
  const def = sp === 'm' ? NAV_M : sp === 'c' ? NAV_C : NAV_R, cfg = (db.config.menu || {})[sp] || [], seen = new Set();
  const out = cfg.filter(x => def.some(n => n[0] === x.k) && !seen.has(x.k) && seen.add(x.k)).map(x => ({ ...x }));
  def.forEach(n => { if (!seen.has(n[0])) out.push({ k: n[0] }); });
  return out;
}
const nomDe = (k, sp) => menuDe(sp).find(x => x.k === k)?.nom || '';
const nomV = (k, def) => esc(nomDe(k, isAdmin() ? esp() : ['incidencies', 'material'].includes(k) ? 'm' : 'r') || def || N[k][1]);
function navAra() {
  const f = l => l.filter(x => !x.off || x.k === 'inici').map(x => [x.k, esc(x.nom || N[x.k][1]), N[x.k][2]]);
  if (isAdmin()) return f(menuDe(state.sp));
  return [...f(menuDe('r')).filter(n => WORKER_VIEWS.includes(n[0])), ...f(menuDe('m')).filter(n => ['incidencies', 'material'].includes(n[0]))];
}
const tabsAra = () => navAra().slice(0, 4).map(n => n[0]);
const WORKER_VIEWS = ['inici', 'calendari', 'tasques', 'carpeta', 'tasca', 'incidencies', 'incidencia', 'material', 'mes', 'config'];
const NAV_OF = { contacte: 'contactes', tasca: 'tasques', carpeta: 'tasques', candidat: 'pendents', producte: 'preus', proveidor: 'proveidors', comparar: 'proveidors', projecte: 'projectes', incidencia: 'incidencies' };
const allowed = v => isAdmin() || WORKER_VIEWS.includes(v);

const go = h => { if (location.hash === '#' + h) route(); else location.hash = h; };
window.addEventListener('hashchange', route);
document.addEventListener('click', e => {
  const a = e.target.closest('a[data-tsp]'); if (!a || e.metaKey || e.ctrlKey) return;
  e.preventDefault(); if (state.sp !== a.dataset.tsp) setEsp(a.dataset.tsp); go(a.dataset.v);
});
function route() {
  const h = location.hash.slice(1) || 'inici';
  const i = h.indexOf('-');
  state.view = i < 0 ? h : h.slice(0, i);
  state.param = i < 0 ? '' : h.slice(i + 1);
  if (!VIEWS[state.view]) state.view = 'inici';
  if (!['calendari', 'tasca', 'carpeta'].includes(state.view)) state.tk.area = '';
  /* obrir una fitxa de l'altre espai hi canvia sol */
  if (session && isAdmin()) {
    const tk = state.view === 'tasca' && TK(state.param.split('-')[0]);
    const v = tk ? (areaOf(tk) === MANT ? 'm' : 'r') : ['contacte', 'contactes'].includes(state.view) ? 'c' : ['incidencia', 'incidencies', 'projecte', 'projectes', 'material', 'pendents', 'candidat', 'despeses', 'preus', 'producte', 'proveidors', 'proveidor', 'comparar', 'informes'].includes(state.view) ? 'm' : ['responsables', 'control', 'carpeta'].includes(state.view) ? 'r' : '';
    if (v && v !== state.sp) setEsp(v);
  }
  render();
  window.scrollTo({ top: 0 });
}
function renderChrome() {
  const fab = $('#fab');
  document.body.classList.toggle('nosession', !session);
  if (!session) { $('#tabbar').innerHTML = ''; fab.hidden = true; return; }
  const nav = navAra(), sp = esp();
  document.body.dataset.esp = sp;
  pintaTema(sp);
  const cur = state.view === 'tasca' && esResp(TK(state.param.split('-')[0])) ? 'responsables' : NAV_OF[state.view] || state.view;
  const open = openInc().length;
  const tkN = pendentsAvui().length;
  const count = k => k === 'tasques' && tkN ? `<span class="count">${tkN}</span>` : k === 'incidencies' && open ? `<span class="count">${open}</span>` : '';
  const tb = $('#topbar');
  if (!tb.dataset.built) {
    tb.dataset.built = '1';
    tb.innerHTML = `<div class="in"><a class="brand" href="#inici" data-tsp="r" data-v="inici"><img class="brand-x" src="img/logo-manteniment.png" alt="PXB Manteniment"><div><div class="brand-name"></div><div class="brand-sub">La Panxa del Bou</div></div></a><div class="spsw" role="group" aria-label="Canviar d'espai"><button data-act="space" data-v="r">Tasques</button><button data-act="space" data-v="m">Manteniment</button><button data-act="space" data-v="c">Contactes</button></div>
      <div class="srch"><label class="sbox">${ic('search')}<input id="gsearch" type="search" placeholder="Busca a tota la web…" autocomplete="off" aria-label="Cercar a tota la web"></label><div class="res" id="gres" hidden></div></div>
      <div class="tb-r"><button class="tb-cerca" id="tbCerca" aria-label="Cercar" aria-expanded="false">${ic('search')}</button><button class="sync" data-act="sync-now" aria-label="Estat de la sincronització"></button><a href="#personalitza" class="avatar pers" id="tbPers" aria-label="Personalitza" title="Personalitza">${ic('edit')}</a><a href="#config" class="avatar" id="tbAvatar" aria-label="El meu perfil"></a></div></div>`;
    bindSearch();
    $('#tbCerca').onclick = () => { const on = document.body.classList.toggle('cerca'); $('#tbCerca').setAttribute('aria-expanded', on); if (on) $('#gsearch').focus(); };
  }
  $('.brand-name').textContent = nomEsp(sp);
  document.title = nomEsp(sp) + ' · La Panxa del Bou';
  $('.topbar').classList.toggle('adm', isAdmin());
  $$('.spsw button').forEach(b => { b.setAttribute('aria-pressed', b.dataset.v === sp); b.textContent = nomEsp(b.dataset.v); });
  $('#tbAvatar').textContent = initials(me());
  if (isAdmin()) {
    const R_VIEWS = ['tasques', 'carpeta', 'tasca', 'responsables', 'control', 'calendari'];
    const MES_V = ['mes', 'config', 'personalitza', 'usuaris', 'usuari'];
    const act = ([v, s]) => s === '' ? MES_V.includes(state.view) : s !== sp ? false : s === 'r' ? (v === 'inici' ? state.view === 'inici' : state.view !== 'inici' && !MES_V.includes(state.view)) : !MES_V.includes(state.view);
    const T = [['inici', 'r', 'Avui', 'home'], ['tasques', 'r', nomEsp('r'), 'check'], ['inici', 'm', nomEsp('m'), 'wrench'], ['inici', 'c', nomEsp('c'), 'phone'], ['mes', '', 'Més', 'more']];
    $('#tabbar').innerHTML = T.map(t => `<a href="#${t[0]}" ${t[1] ? `data-tsp="${t[1]}" data-v="${t[0]}"` : ''} class="${act(t) ? 'active' : ''}">${ic(t[3])}<span>${esc(t[2])}</span>${t[1] === 'r' && t[0] === 'tasques' && tkN ? `<span class="count">${tkN}</span>` : t[1] === 'm' && open ? `<span class="count">${open}</span>` : ''}</a>`).join('');
  } else {
  const tabs = tabsAra();
  const all = Object.fromEntries(nav.map(n => [n[0], n]));
  $('#tabbar').innerHTML = tabs.map(k => { const [, l, i] = all[k]; return `<a href="#${k}" class="${cur === k ? 'active' : ''}">${ic(i)}<span>${l}</span>${count(k)}</a>`; }).join('') +
    `<a href="#mes" class="${tabs.includes(cur) ? '' : 'active'}">${ic('more')}<span>Més</span></a>`;
  }
  fab.hidden = false;
  if (!fab.innerHTML) fab.innerHTML = ic('plus') + '<span>Nou</span>';
  const items = isAdmin() && sp === 'c'
    ? [['new-cont', 'phone', 'Nou contacte', 'Impressió 3D, serigrafia, retolació…']]
    : isAdmin() && sp === 'r'
    ? [['new-tk', 'check', 'Nova tasca', 'Per a algú o per a tot l\'equip'], ['new-resp', 'user', 'Tasca de responsables', 'Encàrrecs que no veu l\'equip'], ['new-despesa', 'receipt', 'Nova factura', 'Foto o PDF, es llegeix sola'], ['new-preu', 'tag', 'Nou preu', ''], ['new-prov', 'truck', 'Nou proveïdor', ''], ['new-inc', 'alert', 'Avisar avaria', 'Passa a Manteniment']]
    : isAdmin()
    ? [['new-tk', 'check', 'Tasca de manteniment', 'Només la veuen els responsables'], ['new-despesa', 'receipt', 'Nova factura', 'Foto o PDF, es llegeix sola'], ['new-inc', 'alert', 'Avisar incidència', 'Avaria o feina pendent'], ['new-preu', 'tag', 'Nou preu', "Pressupost d'un comercial"], ['new-mat', 'box', 'Material utilitzat', 'Què has gastat i on'], ['new-prov', 'truck', 'Nou proveïdor', ''], ['new-proj', 'folder', 'Nou projecte', '']]
    : [['new-inc', 'alert', 'Avisar avaria', 'Amb foto, si pots'], ['new-mat', 'box', 'Apuntar material', 'Què has gastat i on'], ['new-despesa', 'receipt', 'Pujar factura', 'Foto o PDF del tiquet']];
  $('#fabMenu').innerHTML = items.map(([a, i, t, s]) => `<button data-act="${a}"><span class="qi">${ic(i)}</span><span><b>${t}</b>${s ? `<span>${s}</span>` : ''}</span></button>`).join('');
  setSync(sync.status);
}
function render() {
  _off = null; _rg = null; needRender = false;
  renderChrome();
  const app = $('#app');
  if (!session) { app.innerHTML = viewConnect(); bindConnect(); return; }
  if (!allowed(state.view)) state.view = 'inici';
  app.innerHTML = avisosSync() + VIEWS[state.view]();
  const s = $('[data-search]'); if (s) s.value = state.q[state.view] || '';
  hydrateThumbs();
}

/* ================= PECES COMUNES ================= */
const ph = (title, sub = '', btns = '') => `<div class="ph"><div><h1>${title}</h1>${sub ? `<p>${sub}</p>` : ''}</div><div class="ph-actions">${btns}</div></div>`;
const back = (h, l) => `<a class="back" href="#${h}">${ic('back')} ${N[h] && l === N[h][1] ? nomV(h) : l}</a>`;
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
    <span><span class="t">${esc(i.titol)}</span><div class="m">${[i.zona, i.assignat ? 'Per a ' + i.assignat : 'Sense assignar', i.prevista && i.estat !== 'Feta' ? (i.prevista < today() ? 'Fora de termini (' + fmtDate(i.prevista) + ')' : 'Fins al ' + fmtDate(i.prevista)) : '', ago(i.creat)].filter(Boolean).map(esc).join(' · ')}${(i.fotos || []).length ? ' · ' + ic('camera').replace('class="i ', 'style="width:15px;height:15px;vertical-align:-2px" class="i ') : ''}</div></span>
    <span class="r">${i.prevista && i.estat !== 'Feta' && i.prevista < today() ? '<span class="tape t-red">Fora de termini</span>' : `<span class="tape ${EST_T[i.estat] || ''}">${esc(i.estat || 'Pendent')}</span>`}</span></a>`).join('')}</div>`;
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
      <td data-l="Categoria">${esc(d.categoria)}<div class="s">${esc(areaOf(d))}</div></td>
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
const invite = { url: FULL_URL || urlParams.get('s') || '', code: urlParams.get('c') || '' };
if (invite.url) history.replaceState(null, '', location.pathname + location.hash);
function viewConnect() {
  return `<div class="connect">
    <div class="hero-logo crop"><img src="img/logo-manteniment.png" alt="PXB · La Panxa del Bou"></div>
    <form class="sheet" id="connectForm" novalidate>
      <h2>${invite.code ? "T'han convidat a l'equip" : "Entra amb l'equip"}</h2>
      <p class="muted small" style="margin-top:-4px">Totes les dades es guarden al full de Google del rocòdrom, i tothom veu el mateix.</p>
      <div class="fields">
        <div class="field"><label for="cName">El teu nom</label><input id="cName" autocomplete="name" placeholder="Ex.: Marta" value="${esc(session?.user || '')}"><div class="hint">Si entres amb un codi personal, no cal: l'app ja sap qui ets.</div></div>
        <div class="field" ${invite.url ? 'hidden' : ''}><label for="cUrl">Adreça del full (URL de l'Apps Script) <span class="req">*</span></label><input id="cUrl" inputmode="url" placeholder="https://script.google.com/macros/s/…/exec" value="${esc(invite.url)}"></div>
        <div class="field half"><label for="cCode">El teu codi <span class="req">*</span></label><input id="cCode" autocomplete="off" autocapitalize="none" autocorrect="off" spellcheck="false" value="${esc(invite.code)}"><div class="hint">El codi personal que t'ha donat el responsable, o el codi d'equip.</div></div>
        <div class="field half"><label for="cPin">PIN de responsable</label><input id="cPin" type="password" autocomplete="off" autocapitalize="none" autocorrect="off" spellcheck="false" placeholder="Només si ets el responsable"><label class="small muted" style="display:flex;gap:8px;align-items:center;margin-top:8px"><input type="checkbox" id="cRec" style="width:20px;height:20px;accent-color:var(--or)"> Recorda el PIN en aquest dispositiu</label><div class="hint">Deixa-ho sense marcar a l'ordinador de recepció o a qualsevol aparell compartit.</div></div>
      </div>
      <p id="cErr" class="small" style="color:var(--bad);min-height:1.2em;margin:10px 0 0"></p>
      <button class="btn or block" type="submit" id="cGo">${ic('user')}Entrar</button>
    </form>
    ${FULL_URL ? '' : `<details class="sheet howto">
      <summary>Com es prepara el full de Google (només el responsable, un cop)</summary>
      <ol>
        <li>Crea un full de càlcul nou a Google Drive. Posa-li el nom que vulguis.</li>
        <li>Al full, obre <b>Extensions → Apps Script</b>. Esborra el que hi ha i enganxa-hi el contingut del fitxer <code>Codi-Google-Apps-Script.gs</code>.</li>
        <li>A dalt del codi, canvia <code>CODI_EQUIP</code> (el codi per a tot l'equip) i <code>PIN_RESPONSABLE</code> (el teu PIN). Desa.</li>
        <li><b>Implementa → Implementació nova</b>. Tipus: <b>Aplicació web</b>. Executa com a: <b>Jo</b>. Qui hi té accés: <b>Qualsevol persona</b>. Implementa i accepta els permisos.</li>
        <li>Copia l'<b>URL de l'aplicació web</b> (acaba en <code>/exec</code>) i enganxa-la aquí, amb el codi i el teu PIN.</li>
        <li>Un cop dins, a <b>Configuració</b> tens un enllaç per convidar l'equip: només hauran d'escriure el seu nom.</li>
      </ol>
    </details>`}
    <p class="small muted" style="text-align:center">O bé <button class="btn line sm" data-act="local-mode">Prova-la només en aquest dispositiu</button></p>
  </div>`;
}
function bindConnect() {
  const f = $('#connectForm'); if (!f) return;
  f.addEventListener('submit', async e => {
    e.preventDefault();
    const s = { mode: 'remote', url: $('#cUrl').value.trim(), code: $('#cCode').value.trim(), pin: $('#cPin').value.trim(), recPin: !!$('#cRec')?.checked, user: $('#cName').value.trim() };
    const err = $('#cErr');
    if (!/^https:\/\/script\.google(usercontent)?\.com\//.test(s.url)) return err.textContent = "L'adreça ha de començar per https://script.google.com/";
    if (!s.code) return err.textContent = "Escriu el teu codi personal o el codi d'equip.";
    const b = $('#cGo'); b.disabled = true; err.textContent = ''; b.lastChild.textContent = 'Connectant…';
    try {
      const r = await api('login', {}, s);
      if (!r.ok) throw new Error(r.error || 'No ha funcionat');
      if (r.jo?.personal && r.jo.nom) s.user = r.jo.nom;
      if (!s.user) throw new Error('Escriu el teu nom.');
      s.role = r.role; s.jo = r.jo || null;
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
/* Pantalla principal: data, títol i (si cal) el comptador del dia */
const dataLlarga = (d = new Date()) => { const m = MONTHS_LONG[d.getMonth()]; return `${DIES_L[d.getDay()]} ${d.getDate()} ${/^[aeiou]/.test(m) ? "d'" : 'de '}${m}`; };
function capInici(titol, dreta = '', barra = null) {
  const frase = ESPS(esp()).frase || '';
  return `<section class="hoy"><p class="ey">${esc(dataLlarga())}</p><div class="hoy-t"><h1>${titol}</h1>${dreta ? `<span class="hoy-r">${dreta}</span>` : ''}</div>
    ${barra == null ? '' : `<div class="hoy-bar"><div style="width:${barra.toFixed(1)}%"></div></div>`}${frase ? `<p class="sub2">${esc(frase)}</p>` : ''}</section>`;
}
/* La primera avaria oberta, només si n'hi ha: vermella si és urgent o alta */
function franjaAvaria(open) {
  const top = open[0]; if (!top) return '';
  const greu = ['Urgent', 'Alta'].includes(top.urgencia);
  const k = (top.urgencia === 'Urgent' ? 'Avaria urgent' : greu ? 'Avaria important' : 'Avaria oberta') + (open.length > 1 ? ` · 1 de ${open.length} obertes` : '');
  return `<a class="franja ${greu ? 'bad' : ''}" href="#incidencia-${top.id}"><span class="fi">${ic('alert')}</span><span class="fx"><span class="fk">${k}</span><b>${esc(top.titol)}</b><span class="fm">${[top.zona, top.assignat ? 'Per a ' + top.assignat : 'Sense assignar', ago(top.creat)].filter(Boolean).map(esc).join(' · ')}</span></span>${ic('next')}</a>`;
}
function avuiHTML() {
  const tot = feinaActual().filter(x => x.grup === 'avui' || x.grup === 'tard'), pend = tot.filter(x => !x.s.done);
  pend.sort((a, b) => (b.s.qui === me()) - (a.s.qui === me()));
  if (!tot.length) return '';
  return `<section class="sec"><div class="sec-h"><h2>Per fer avui</h2><a href="#tasques">Totes</a></div>
    ${taskRows(pend.slice(0, 6), '<p class="muted" style="margin:0">Tot el d\'avui està fet.</p>')}${pend.length > 6 ? `<p class="small" style="margin:10px 0 0"><a href="#tasques">Veure les ${pend.length} pendents</a></p>` : ''}</section>`;
}
VIEWS.inici = () => {
  if (esp() === 'c') return iniciC();
  if (esp() === 'm') lastAlerts = analysis();
  const open = sortInc(openInc()), top = open[0];
  const now = new Date(), mes = MONTHS_LONG[now.getMonth()];
  const hello = sub => `<section class="hello"><p class="ey">${esc(nomEsp(esp()))} · La Panxa del Bou</p><h1>Hola, ${esc(me())}!</h1><p class="sub2">${esc(ESPS(esp()).frase || '') || sub}</p></section>`;
  const reco = `<div class="reco"><p class="k">${top ? 'Ara mateix' : 'Tot en ordre'}</p>
    ${top ? `<a class="rt" href="#incidencia-${top.id}"><span class="plate ${esc(top.urgencia || 'Normal')}">${ic('alert')}</span><div><h2>${esc(top.titol)}</h2><p>${[top.urgencia, top.zona, top.assignat ? 'Per a ' + top.assignat : 'Sense assignar', ago(top.creat)].filter(Boolean).map(esc).join(' · ')}</p></div></a>
      ${open.length > 1 ? `<a class="more" href="#incidencies">Veure les ${open.length} incidències obertes</a>` : ''}
      <a class="cta" href="#incidencia-${top.id}">${ic('wrench')}Anar a la incidència</a>`
    : `<div class="rt"><span class="plate ok">${ic('check')}</span><div><h2>Cap incidència oberta</h2><p>Si veus alguna cosa trencada, avisa-ho aquí.</p></div></div>
      <button class="cta" data-act="new-inc">${ic('alert')}Avisar incidència</button>`}</div>`;
  const qb = (act, icon, t, main = false, h = '') => `<button class="${main ? 'main' : ''}" data-act="${act}" ${h ? `data-h="${h}"` : ''}><span class="qi">${ic(icon)}</span><span><b>${t}</b><span></span></span></button>`;
  if (esp() === 'r') return iniciR(hello, qb);
  const empty = !tks().length && !db.proveidors.length && !dsp().length && !db.preus.length && !db.incidencies.length;
  const curM = spentIn(periodRange(curPeriod('mes'))), prevM = spentIn(periodRange(shiftPeriod(curPeriod('mes'), -1)));
  const diff = prevM > 0 ? (curM - prevM) / prevM * 100 : null;
  const pend = dsp().filter(d => !d.pagat);
  const star = generalStar();
  const quick = `<div class="quick">${qb('new-despesa', 'receipt', 'Nova factura', true)}${qb('new-inc', 'alert', 'Incidència')}${qb('new-preu', 'tag', 'Nou preu')}${qb('new-tk', 'check', 'Nova tasca')}</div>`;
  const sub = `${mes[0].toUpperCase() + mes.slice(1)} ${now.getFullYear()} · ${pl(open.length, 'incidència oberta', 'incidències obertes')}`;
  if (empty) return `${capInici(esc(nomEsp(esp())))}${franjaAvaria(open)}
    <section class="sec"><h2>Comença en 3 passos</h2><div class="steps">
      <div class="step"><div class="n">1</div><h3>L'equip</h3><p>A Configuració, posa els noms de l'equip i les zones del rocòdrom, i envia'ls l'enllaç per entrar.</p><a class="btn line sm" href="#config">Configuració</a></div>
      <div class="step"><div class="n">2</div><h3>Proveïdors i preus</h3><p>Apunta el que et dona cada comercial per al mateix producte i la web els compara.</p><button class="btn line sm" data-act="new-preu">${ic('plus')}Preu</button></div>
      <div class="step"><div class="n">3</div><h3>Factures</h3><p>Puja la foto o el PDF: llegeix data, total, IVA i número sola.</p><button class="btn or sm" data-act="new-despesa">${ic('plus')}Factura</button></div>
    </div></section>`;
  const recent = [...dsp()].sort((a, b) => (b.data || '').localeCompare(a.data || '')).slice(0, 5);
  const nFact = dsp().filter(d => (d.data || '').slice(0, 7) === ymd(now).slice(0, 7)).length;
  const comp = diff == null ? 'Sense dades del mes anterior' : `${eur(Math.abs(curM - prevM))} ${curM >= prevM ? 'més' : 'menys'} que el mes anterior`;
  const comptes = { incidencies: [`${pl(open.length, 'oberta', 'obertes')}`, open.some(i => i.urgencia === 'Urgent') ? '1 urgent' : ''], despeses: [`${pl(nFact, 'factura', 'factures')} aquest mes`, pend.length ? `${eur(sum(pend, d => d.total))} per pagar` : ''],
    tasques: [`${pl(tks().filter(t => t.tipus !== 'plantilla').length, 'tasca', 'tasques')} de manteniment`, ''], preus: ['Compara el mateix producte entre botigues', ''], proveidors: [`${pl(db.proveidors.filter(isOficial).length, 'oficial', 'oficials')}`, candidats().filter(c => (c.estat || '') === 'Pendent de contactar').length ? `${candidats().filter(c => (c.estat || '') === 'Pendent de contactar').length} per trucar` : ''],
    pendents: [`${pl(candidats().length, 'proveïdor candidat', 'proveïdors candidats')}`, ''], projectes: [`${pl(db.projectes.filter(p => projEst(p) === 'Actiu').length, 'actiu', 'actius')}`, ''], material: ['El que es gasta i on', ''], informes: ['Mesos, trimestres i any', ''], calendari: ['Feines i dates límit', ''] };
  const seccions = navAra().filter(([k]) => k !== 'inici');
  return `<div class="ph"><div><h1>${esc(nomEsp(esp()))}</h1></div><div class="ph-actions"><button class="btn or" data-act="new-despesa">${ic('plus')}Factura</button></div></div>
    ${franjaAvaria(open)}
    <section class="sec"><div class="mes-box">
      <div class="sec-h"><h2>Despesa de ${esc(mes)}</h2><a href="#informes">Informes</a></div>
      <p class="mes-n">${eur(curM)}</p>
      <p class="mes-h">${comp} · ${pl(nFact, 'factura', 'factures')}</p>
      ${pend.length ? `<a class="mes-p" href="#despeses"><span class="dot warn"></span><span>Pendent de pagar: <b>${eur(sum(pend, d => d.total))}</b> · ${pl(pend.length, 'factura', 'factures')}</span>${ic('next')}</a>` : ''}
    </div></section>
    <section class="sec"><div class="hub">${seccions.map(([k, l, i]) => { const [m, w] = comptes[k] || ['', '']; return `<a class="hub-i" href="#${k}"><span class="hub-ic" ${icCol(k) ? `style="--hc:${icCol(k)}"` : ''}>${ic(i)}</span><span><b>${l}</b><span>${esc(m)}${w ? ` · <em class="${k === 'incidencies' ? 'u' : ''}">${esc(w)}</em>` : ''}</span></span>${ic('next')}</a>`; }).join('')}</div></section>
    <section class="sec"><h2>Per revisar</h2>${alertsHTML(lastAlerts)}</section>
    <section class="sec"><div class="sec-h"><h2>Últimes despeses</h2><a href="#despeses">Totes</a></div>
      ${recent.length ? `<div class="rows">${recent.map(d => `<button class="row" data-act="edit-despesa" data-id="${d.id}" style="grid-template-columns:minmax(0,1fr) auto"><span><span class="t">${esc(provName(d.proveidorId) || d.concepte || '—')}</span><div class="m">${fmtDate(d.data)}${d.concepte ? ' · ' + esc(d.concepte) : ''}</div></span><span class="r amt">${eur(d.total)}</span></button>`).join('')}</div>` : '<p class="muted">Encara no n\'hi ha.</p>'}
        </section>`;
};

/* ---------- CERCADOR GLOBAL ---------- */
function searchAll(q) {
  q = norm(q); if (q.length < 2) return null;
  const g = [];
  const add = (title, items) => { if (items.length) g.push([title, items.slice(0, 5)]); };
  add('Incidències', db.incidencies.filter(i => hit(q, i.titol, i.zona, i.descripcio, i.assignat)).map(i => [i.titol, [i.estat, i.zona].filter(Boolean).join(' · '), 'incidencia-' + i.id]));
  add('Tasques', db.tasques.filter(t => (isAdmin() || (delEsp(t) && (t.tipus === 'puntual' || (t.tipus === 'rutina' && t.activa !== false)))) && hit(q, t.titol, t.zona, ...(t.passos || []).map(p => p.tx))).map(t => [t.titol, [areaOf(t), t.tipus === 'rutina' ? freqTxt(t) : t.tipus === 'plantilla' ? 'Plantilla' : ''].filter(Boolean).join(' · '), t.tipus === 'plantilla' ? 'tasques' : 'tasca-' + t.id]));
  if (isAdmin()) {
    add('Productes', db.productes.filter(p => hit(q, p.nom, p.categoria)).map(p => { const b = pricesFor(p.id)[0]; return [p.nom, b ? `Millor preu ${eur(b.preu)} · ${provName(b.proveidorId)}` : p.categoria, 'producte-' + p.id]; }));
    add('Proveïdors', db.proveidors.filter(p => !esC(p) && hit(q, p.nom, p.comercial, p.nif, p.ofereix, p.grup)).map(p => [p.nom, [isOficial(p) ? '' : p.estat, p.comercial, p.telefon].filter(Boolean).join(' · '), (isOficial(p) ? 'proveidor-' : 'candidat-') + p.id]));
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
  return `${ph(nomV('incidencies', 'Incidències'), isAdmin() ? 'Avaries i feines pendents del rocòdrom.' : 'Avisa el que vegis trencat i segueix com va. Se n\'encarrega manteniment.', `<button class="btn or keep" data-act="new-inc">${ic('plus')}Avisar</button>`)}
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
  const acts = !isAdmin() && i.assignat !== me() ? '' : i.estat === 'Feta'
    ? btn('inc-reopen', 'Reobrir', 'line', 'refresh', `data-id="${i.id}"`)
    : (i.estat !== 'En curs' ? btn('inc-start', i.assignat === me() ? 'Començar' : "M'hi poso jo", 'ink', 'play', `data-id="${i.id}"`) : '') + btn('inc-done', 'Marcar feta', 'or', 'check', `data-id="${i.id}"`);
  const mats = db.materials.filter(m => m.incidenciaId === i.id);
  return `${back('incidencies', 'Incidències')}
    <div class="inc-head"><span class="tape ${URG_T[i.urgencia] || ''}">${esc(i.urgencia || 'Normal')}</span><span class="tape ${EST_T[i.estat] || ''}">${esc(i.estat || 'Pendent')}</span>${i.zona ? `<span class="tape">${esc(i.zona)}</span>` : ''}</div>
    ${ph(esc(i.titol), `Avisada per ${esc(i.creatPer || '—')} · ${ago(i.creat)}${i.assignat ? ` · Assignada a <b>${esc(i.assignat)}</b>` : ' · Sense assignar'}${i.prevista && i.estat !== 'Feta' ? (i.prevista < today() ? ` · <span class="up">Fora de termini des del ${fmtDate(i.prevista)}</span>` : ` · Fins al <b>${fmtDate(i.prevista)}</b>`) : ''}`, `<button class="btn line keep" data-act="edit-inc" data-id="${i.id}">${ic('edit')}Editar</button>`)}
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
  const rows = db.productes.filter(prodEsp).filter(p => hit(q, p.nom, p.categoria, ...pricesFor(p.id).map(o => provName(o.proveidorId)))).filter(p => !cat || p.categoria === cat).sort((a, b) => a.nom.localeCompare(b.nom, 'ca'));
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
  return `${ph(nomV('preus', 'Preus'), "Toca un producte per veure tots els preus i escollir el proveïdor estrella.", `${btn('new-prod', 'Producte', 'line', 'plus')}<button class="btn or keep" data-act="new-preu">${ic('plus')}Preu</button>`)}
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
  const rows = stats.filter(s => { const p = P(s.id); return hit(q, p.nom, p.comercial, p.ofereix, p.nif) && provEsp(p) && (!state.provA || areesProv(p).includes(state.provA)); });
  const nc = esp() === 'm' ? candidats().filter(p => p.estat !== 'Descartat').length : 0;
  const body = !db.proveidors.filter(p => isOficial(p) && provEsp(p)).length ? emptyBox('Cap proveïdor oficial encara', 'Afegeix les empreses i comercials amb qui treballes.', `<button class="btn or" data-act="new-prov">${ic('plus')}Proveïdor</button>`)
    : !rows.length ? emptyBox('Sense resultats', 'Prova amb una altra cerca.')
    : `<div class="tbl cards"><table><thead><tr><th>Proveïdor</th><th class="num">Productes</th><th class="num">Millor preu a</th><th class="num">Diferència mitjana</th><th class="num">Gastat</th><th>Contacte</th></tr></thead>
      <tbody>${rows.map((s, i) => { const p = P(s.id); return `<tr data-h="proveidor-${p.id}">
        <td class="first">${gs && gs.id === p.id ? `<span class="star">${ic('star', 'fill').replace('class="i ', 'style="width:15px;height:15px;vertical-align:-2px" class="i ')}</span> ` : ''}${i + 1}. ${esc(p.nom)}${p.ofereix ? `<div class="s">${esc(p.ofereix)}</div>` : ''}<div class="s">${esc(areesProv(p).join(' · '))}</div></td>
        <td class="num" data-l="Productes">${s.productes}</td>
        <td class="num" data-l="Millor preu a">${s.wins ? `<span class="tape t-ok">${s.wins}</span>` : '0'}</td>
        <td class="num" data-l="Diferència mitjana">${s.avgDiff == null ? '—' : s.avgDiff < 0.5 ? '<span class="down">el més barat</span>' : `<span class="up">${pctTxt(s.avgDiff)}</span>`}</td>
        <td class="num" data-l="Gastat">${eur(s.gastat)}${s.pendent ? `<div class="s up">${eur(s.pendent)} pendent</div>` : ''}</td>
        <td data-l="Contacte">${esc(p.comercial)}${p.telefon ? `<div class="s">${esc(p.telefon)}</div>` : ''}</td></tr>`; }).join('')}</tbody></table></div>`;
  return `${ph(nomV('proveidors', 'Proveïdors'), 'Rànquing: primer qui guanya en més productes, després qui té la diferència mitjana més baixa.', `${btn('go', 'Comparar', 'ink', 'cmp', 'data-h="comparar"')}<button class="btn or keep" data-act="new-prov">${ic('plus')}Proveïdor</button>`)}
    ${esp() === 'm' && db.proveidors.some(isOficial) ? `<div class="star-band" style="margin-bottom:18px"><div class="star-badge">${ic('star', 'fill')}</div><div style="flex:1"><div class="k">Proveïdor estrella general · ${gs?.manual ? 'escollit per tu' : 'automàtic'}</div><div class="n">${gs ? esc(provName(gs.id)) : '—'}</div>
      <select class="sel" data-genstar aria-label="Escollir proveïdor estrella"><option value="">Automàtic (suggeriment)</option>${db.proveidors.filter(isOficial).map(p => `<option value="${p.id}" ${db.config.estrellaId === p.id ? 'selected' : ''}>${esc(p.nom)}</option>`).join('')}</select></div></div>` : ''}
    ${nc ? `<div class="alerts" style="margin-bottom:16px"><a class="alert info" href="#pendents" style="text-decoration:none"><span class="ai">${ic('phone')}</span><span><b>${pl(nc, 'proveïdor candidat', 'proveïdors candidats')} per contactar</b><span class="x">No són oficials fins que tu ho decideixis.</span></span>${ic('next')}</a></div>` : ''}
    <div class="toolbar">${searchBox('Cerca proveïdor, comercial, NIF…')}</div>
    ${esp() === 'm' ? '' : `<div class="chips">${['', ...areesR()].map(a => `<button class="chip ${state.provA === a ? 'on' : ''}" data-act="prov-area" data-v="${esc(a)}">${esc(a || 'Totes les carpetes')}</button>`).join('')}</div>`}${body}`;
};
VIEWS.proveidor = () => {
  const p = P(state.param);
  if (!p) return `${back('proveidors', 'Proveïdors')}${emptyBox('Proveïdor no trobat', '')}`;
  if (!isOficial(p)) { state.param = p.id; return VIEWS.candidat(); }
  const s = provStats().find(x => x.id === p.id), gs = generalStar();
  const prods = db.productes.map(pr => { const ps = pricesFor(pr.id), mine = ps.find(o => o.proveidorId === p.id); return mine ? { pr, mine, best: ps[0], n: ps.length } : null; }).filter(Boolean).sort((a, b) => a.pr.nom.localeCompare(b.pr.nom, 'ca'));
  const contact = [p.comercial && `<b>${esc(p.comercial)}</b>`, p.telefon && `<a href="tel:${esc(p.telefon.replace(/\s/g, ''))}">${esc(p.telefon)}</a>`, p.email && `<a href="mailto:${esc(p.email)}">${esc(p.email)}</a>`, p.web && `<a href="${esc(/^https?:/.test(p.web) ? p.web : 'https://' + p.web)}" target="_blank" rel="noopener">${esc(p.web)}</a>`, p.nif && `NIF ${esc(p.nif)}`].filter(Boolean).join(' · ');
  return `${back('proveidors', 'Proveïdors')}
    ${ph(`${gs && gs.id === p.id ? ic('star', 'stari') : ''}${esc(p.nom)}`, `${contact || 'Sense dades de contacte'}${p.ofereix ? `<br>${esc(p.ofereix)}` : ''}<br>Carpetes: ${esc(areesProv(p).join(', '))}`, `${btn('edit-prov', 'Editar', 'line', 'edit', `data-id="${p.id}"`)}<button class="btn or keep" data-act="new-preu" data-prov="${p.id}">${ic('plus')}Preu</button>`)}
    <div class="stats">${stat('Gastat', eur(s.gastat), pl(s.factures, 'factura', 'factures'), true)}${stat('Productes', s.productes)}${stat('Millor preu a', s.wins, 'productes')}${stat('Pendent', eur(s.pendent))}</div>
    <section class="sec"><h2>Productes i preus</h2>
    ${prods.length ? `<div class="tbl cards"><table><thead><tr><th>Producte</th><th class="num">El seu preu</th><th class="num">Millor del mercat</th><th>Diferència</th></tr></thead>
      <tbody>${prods.map(({ pr, mine, best, n }) => { const d = best.preu > 0 ? (mine.preu - best.preu) / best.preu * 100 : 0; const st = starFor(pr.id); return `<tr data-h="producte-${pr.id}">
        <td class="first">${st && st.id === p.id ? ic('star', 'stari') : ''}${esc(pr.nom)}<div class="s">per ${esc(pr.unitat)} · ${fmtDate(mine.data)}</div></td>
        <td class="num ${best.proveidorId === p.id && n > 1 ? 'best' : ''}" data-l="El seu preu"><b>${eur(mine.preu)}</b></td>
        <td class="num" data-l="Millor">${eur(best.preu)}<div class="s">${esc(provName(best.proveidorId))}</div></td>
        <td data-l="Diferència">${n === 1 ? '<span class="tape">únic</span>' : best.proveidorId === p.id ? '<span class="tape t-ok">el més barat</span>' : `<span class="tape t-bad">${pctTxt(d)}</span>`}</td></tr>`; }).join('')}</tbody></table></div>` : emptyBox('Sense preus', "Encara no tens cap preu d'aquest proveïdor.")}
    </section>
    ${feinesFa(p)}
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

/* ---------- CONTACTES (tercer espai, només responsable) ----------
   Empreses i persones per a feines puntuals: impressió 3D, serigrafia, retolació…
   Es guarden a la llista de proveïdors amb tipus 'contacte'. */
const CONT_SEG = ['Trucada', 'Correu', 'Encàrrec', 'Visita', 'Nota'];
const contCats = () => [...new Set(contactes().map(c => c.cat).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'ca'));
const estrelles = n => n ? `<span class="estr" aria-label="${n} de 5">${'★'.repeat(n)}<span>${'★'.repeat(5 - n)}</span></span>` : '';
/* Ubicació: obre l'adreça a l'app de mapes del mòbil (Google Maps o la que hi hagi) */
const mapaLink = c => c.adreca ? `<a class="btn line sm" href="https://www.google.com/maps/search/?api=1&amp;query=${encodeURIComponent([c.nom, c.adreca, c.poblacio].filter(Boolean).join(', '))}" target="_blank" rel="noopener">${ic('pin')}Veure al mapa</a>` : '';
const darrerCont = c => (c.seguiment || []).reduce((m, s) => s.t > m ? s.t : m, '');
function contRows(list) {
  if (!list.length) return '';
  return `<div class="rows">${list.map(c => `<a class="row" href="#contacte-${c.id}" style="grid-template-columns:minmax(0,1fr) auto">
    <span><span class="t">${esc(c.nom)}</span><div class="m">${[c.cat, c.poblacio, c.comercial].filter(Boolean).map(esc).join(' · ') || 'Sense categoria'}</div></span>
    <span class="r">${c.valoracio ? estrelles(+c.valoracio) : c.treballat === 'Sí' ? '<span class="tape t-ok">Hi hem treballat</span>' : ''}</span></a>`).join('')}</div>`;
}
function iniciC() {
  const cs = contactes(), cats = contCats();
  const recents = cs.filter(darrerCont).sort((a, b) => darrerCont(b).localeCompare(darrerCont(a))).slice(0, 4);
  const bons = cs.filter(c => +c.valoracio >= 4).sort((a, b) => b.valoracio - a.valoracio).slice(0, 4);
  if (!cs.length) return `${capInici(esc(nomEsp('c')))}<section class="sec">${emptyBox('Encara no hi ha cap contacte', 'Guarda aquí les empreses per a feines puntuals: impressió 3D, serigrafia, retolació, fusteria a mida…', `<button class="btn or" data-act="new-cont">${ic('plus')}Nou contacte</button>`)}</section>`;
  return `${capInici(esc(nomEsp('c')), `<b>${cs.length}</b> ${cs.length === 1 ? 'contacte' : 'contactes'}`)}
    <section class="sec"><div class="sec-h"><h2>Per categoria</h2><a href="#contactes">Tots</a></div>
      <div class="rows">${cats.map(k => { const n = cs.filter(c => c.cat === k).length; return `<a class="row" href="#contactes-${slug(k)}" style="grid-template-columns:minmax(0,1fr) auto"><span class="t">${esc(k)}</span><span class="r muted">${n}</span></a>`; }).join('')}
      ${cs.some(c => !c.cat) ? `<a class="row" href="#contactes-sense" style="grid-template-columns:minmax(0,1fr) auto"><span class="t">Sense categoria</span><span class="r muted">${cs.filter(c => !c.cat).length}</span></a>` : ''}</div></section>
    ${bons.length ? `<section class="sec"><h2>Els més ben valorats</h2>${contRows(bons)}</section>` : ''}
    ${recents.length ? `<section class="sec"><h2>Últims amb qui hem parlat</h2>${contRows(recents)}</section>` : ''}`;
}
VIEWS.contactes = () => {
  const q = qOf(), cat = state.param, cs = contactes();
  const k = cat === 'sense' ? '' : contCats().find(x => slug(x) === cat);
  const list = cs.filter(c => (!cat || (cat === 'sense' ? !c.cat : c.cat === k)) && hit(q, c.nom, c.cat, c.comercial, c.poblacio, c.adreca, c.notes))
    .sort((a, b) => (+b.valoracio || 0) - (+a.valoracio || 0) || a.nom.localeCompare(b.nom, 'ca'));
  return `${ph(cat ? esc(k || 'Sense categoria') : nomV('contactes', 'Contactes'), cat ? `<a href="#contactes">Tots els contactes</a>` : 'Empreses per a feines puntuals. Només les veus tu.', `<button class="btn or" data-act="new-cont" ${k ? `data-cat="${esc(k)}"` : ''}>${ic('plus')}Contacte</button>`)}
    <div class="toolbar">${searchBox('Cerca nom, categoria, persona, població…')}</div>
    ${list.length ? contRows(list) : emptyBox(q ? 'Cap contacte coincideix' : 'Cap contacte aquí', q ? 'Prova amb una altra paraula.' : '', '')}`;
};
VIEWS.contacte = () => {
  const c = P(state.param);
  if (!c || !esC(c)) return `${back('contactes', 'Contactes')}${emptyBox('Contacte no trobat', '')}`;
  const hist = [...(c.seguiment || [])].sort((a, b) => b.t.localeCompare(a.t));
  const pres = [...(c.pressupostos || [])].sort((a, b) => (b.data || '').localeCompare(a.data || ''));
  const v = +c.valoracio || 0;
  return `${back('contactes', 'Contactes')}
    <div class="inc-head">${c.cat ? `<span class="tape">${esc(c.cat)}</span>` : ''}${c.treballat === 'Sí' ? '<span class="tape t-ok">Hi hem treballat</span>' : ''}</div>
    ${ph(esc(c.nom), esc([c.comercial, c.poblacio].filter(Boolean).join(' · ')), btn('edit-cont', 'Editar', 'line', 'edit', `data-id="${c.id}"`))}
    <div class="big-actions" style="margin-top:0">${contactLinks(c)}${mapaLink(c)}${contactLinks(c) || mapaLink(c) ? '' : '<span class="muted small">Sense telèfon, correu, web ni adreça.</span>'}</div>
    ${c.adreca ? `<p class="small" style="margin:10px 0 0">${ic('pin')} ${esc([c.adreca, c.poblacio].filter(Boolean).join(', '))}</p>` : ''}
    ${c.notes ? `<div class="sheet pad" style="margin-top:14px;white-space:pre-line">${esc(c.notes)}</div>` : ''}
    <div class="cols-2">
      <div>
        <section class="sec"><h2>Valoració</h2>
          <div class="estr-in" role="group" aria-label="Valoració">${[1, 2, 3, 4, 5].map(n => `<button class="${n <= v ? 'on' : ''}" data-act="cont-val" data-id="${c.id}" data-v="${n === v ? 0 : n}" aria-label="${n} de 5" aria-pressed="${n <= v}">★</button>`).join('')}</div>
          <div class="seg" role="group" aria-label="Hi hem treballat?" style="margin-top:12px">${[['Sí', 'Hi hem treballat'], ['No', 'Encara no']].map(([x, l]) => `<button class="${c.treballat === x ? 'on' : ''}" data-act="cont-treb" data-id="${c.id}" data-v="${x}">${l}</button>`).join('')}</div></section>
        <section class="sec"><div class="sec-h"><h2>Pressupostos</h2><button class="link" data-act="cont-pres" data-id="${c.id}">＋ Afegir</button></div>
          ${pres.length ? `<div class="rows">${pres.map(p => `<div class="row" style="grid-template-columns:minmax(0,1fr) auto auto"><span><span class="t">${esc(p.concepte)}</span><div class="m">${[fmtDate(p.data), (p.fitxers || []).length ? pl(p.fitxers.length, 'fitxer', 'fitxers') : ''].filter(Boolean).join(' · ')}</div>
            ${(p.fitxers || []).length ? `<div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:6px">${p.fitxers.map(f => `<button class="btn line sm" data-act="file" data-fid="${f.id}">${/pdf/.test(f.type || '') ? 'PDF' : 'Foto'} · ${esc(f.name)}</button>`).join('')}</div>` : ''}</span>
            <span class="r amt">${p.import ? eur(p.import) : ''}</span><button class="ibtn del" data-act="cont-pres-del" data-id="${c.id}" data-p="${p.id}" aria-label="Esborrar pressupost">${ic('trash')}</button></div>`).join('')}</div>`
          : '<p class="muted small">Guarda aquí els pressupostos que et donin, amb la foto o el PDF.</p>'}</section>
      </div>
      <section class="sec"><div class="sec-h"><h2>Seguiment</h2><button class="link" data-act="cont-nota" data-id="${c.id}">＋ Apuntar</button></div>
        ${hist.length ? `<ul class="timeline">${hist.map(h => `<li><div class="w"><b>${esc(h.tipus || 'Nota')}</b> · ${esc(h.per || '')} · ${ago(h.t)}</div><div class="tx">${esc(h.tx)}</div></li>`).join('')}</ul>` : '<p class="muted small">Apunta les trucades, els correus i els encàrrecs que hi facis.</p>'}
        ${feinesFa(c)}
        <p style="margin-top:18px"><button class="btn danger sm" data-act="del-cont" data-id="${c.id}">${ic('trash')}Esborrar contacte</button></p>
      </section>
    </div>`;
};
function formContacte(id, cat = '') {
  const c = id ? P(id) : null;
  openForm({
    title: c ? 'Editar contacte' : 'Nou contacte', values: c || { cat },
    fields: [
      { k: 'nom', l: 'Empresa o nom', req: true, ph: 'Ex.: Estampats Vallès' },
      { k: 'cat', l: 'Què fa', half: true, list: contCats, ph: 'Ex.: Serigrafia', hint: 'Serveix per agrupar-los.' },
      { k: 'poblacio', l: 'Població', half: true, ph: 'Ex.: Sabadell' },
      { k: 'adreca', l: 'Adreça', ph: 'Ex.: Carrer de la Indústria, 12', hint: 'Amb l\'adreça surt el botó per obrir-la al mapa.' },
      { k: 'comercial', l: 'Persona de contacte', half: true },
      { k: 'telefon', l: 'Telèfon', t: 'tel', half: true },
      { k: 'email', l: 'Email', t: 'email', half: true },
      { k: 'web', l: 'Web', half: true },
      { k: 'notes', l: 'Notes', t: 'textarea', ph: 'Què fan bé, terminis, comanda mínima…' }
    ],
    onSave: v => {
      const o = contactes().find(x => norm(x.nom) === norm(v.nom)); if (o && o.id !== id) { toast(`Ja tens «${o.nom}» als contactes`); return false; }
      if (c) Object.assign(c, v);
      const rec = c || { id: uid(), ...v, tipus: 'contacte', seguiment: [], pressupostos: [] };
      put('proveidors', rec); toast('Contacte desat');
      if (!c) go('contacte-' + rec.id); else render();
    }
  });
}
function formPressupost(c) {
  fx = { files: [], pending: [], removed: [], kind: 'pressupost' };
  openForm({
    title: 'Nou pressupost', values: { data: today() },
    fields: [
      { k: 'concepte', l: 'De què és?', req: true, ph: 'Ex.: 50 samarretes amb el logo' },
      { k: 'import', l: 'Import (€)', t: 'number', half: true, hint: 'Opcional' },
      { k: 'data', l: 'Data', t: 'date', half: true }
    ],
    bottom: `<label class="dropzone" id="drop"><input type="file" id="fileIn" accept="image/*,application/pdf" multiple hidden><span class="qi">${ic('receipt')}</span><span><b>Adjunta el pressupost</b><span>Foto o PDF (opcional)</span></span></label><div class="files" id="fileList"></div>`,
    onMount: bindFiles,
    onSave: async v => {
      const fitxers = await commitFiles();
      c.pressupostos = [...(c.pressupostos || []), { id: uid(), concepte: v.concepte, import: num(v.import) || '', data: v.data, fitxers }];
      c.seguiment = [...(c.seguiment || []), { t: nowIso(), per: me(), tipus: 'Pressupost', tx: v.concepte + (num(v.import) ? ' · ' + eur(num(v.import)) : '') }];
      put('proveidors', c); render(); toast('Pressupost desat');
    }
  });
}

/* ---------- RESPONSABLES (dins de Tasques) ---------- */
const quiFaOpts = () => [['', '— Encara no ho sabem —'],
  ...contactes().sort((a, b) => a.nom.localeCompare(b.nom, 'ca')).map(c => [c.id, `${c.nom}${c.cat ? ' · ' + c.cat : ''} (contacte)`]),
  ...db.proveidors.filter(isOficial).sort((a, b) => a.nom.localeCompare(b.nom, 'ca')).map(p => [p.id, `${p.nom} (proveïdor)`])];
function quiFaHTML(t) {
  const c = quiFa(t);
  if (!c) return `<div class="cont-link"><span class="tiny">Qui ens ho fa</span><span class="muted" style="flex:1">Encara no ho sabem</span><button class="btn line sm" data-act="edit-tk" data-id="${t.id}">${ic('edit')}Triar</button></div>`;
  const tel = c.telefon ? `<a class="btn line sm" href="tel:${esc(c.telefon.replace(/\s/g, ''))}">${ic('phone')}Trucar</a>` : '';
  return `<div class="cont-link"><span class="tiny">Qui ens ho fa · ${esC(c) ? 'contacte' : 'proveïdor'}</span><a href="#${esC(c) ? 'contacte' : 'proveidor'}-${c.id}"><b>${esc(c.nom)}</b>${c.cat || c.ofereix ? ` · ${esc(c.cat || c.ofereix)}` : ''}</a>${tel}</div>`;
}
function feinesFa(c) {
  const ts = db.tasques.filter(t => esResp(t) && t.quiFaId === c.id);
  if (!ts.length) return '';
  return `<section class="sec"><h2>Feines que ens fa</h2>${taskRows(ts.map(t => ({ t, per: perKey(t), s: estatTasca(t, perKey(t)), grup: '' })))}</section>`;
}
VIEWS.responsables = () => {
  const f = state.resp || 'pendents', q = qOf();
  const totes = db.tasques.filter(t => esResp(t) && t.tipus !== 'plantilla' && hit(q, t.titol, t.notes, t.zona, quiFa(t)?.nom));
  const rows = totes.map(t => ({ t, per: perKey(t), s: estatTasca(t, perKey(t)), grup: '' }));
  const pend = rows.filter(x => !x.s.done).sort((a, b) => (a.t.limit || '9').localeCompare(b.t.limit || '9')), fetes = rows.filter(x => x.s.done);
  const qui = [...new Map(pend.map(x => quiFa(x.t)).filter(Boolean).map(c => [c.id, c])).values()];
  return `${ph(nomV('responsables', 'Responsables'), 'Feines i encàrrecs que només veieu els responsables, amb qui us les fa.', `<button class="btn or" data-act="new-resp">${ic('plus')}Tasca</button>`)}
    <div class="seg" role="group" aria-label="Filtre"><button class="${f === 'pendents' ? 'on' : ''}" data-act="resp-f" data-v="pendents">Pendents<span class="n">${pend.length}</span></button><button class="${f === 'fetes' ? 'on' : ''}" data-act="resp-f" data-v="fetes">Fetes<span class="n">${fetes.length}</span></button></div>
    <div class="toolbar">${searchBox('Cerca feina o qui la fa…')}</div>
    ${f === 'fetes' ? taskRows(fetes, emptyBox('Encara no n\'hi ha cap de feta', ''))
      : taskRows(pend, emptyBox('Cap feina pendent', 'Apunta-hi els encàrrecs que no són de l\'equip: samarretes, impressions 3D, rètols, comandes…', `<button class="btn or" data-act="new-resp">${ic('plus')}Tasca</button>`))}
    ${f === 'pendents' && qui.length ? `<section class="sec"><h2>Qui ens fa les feines pendents</h2><div class="rows">${qui.map(c => { const n = pend.filter(x => x.t.quiFaId === c.id).length; return `<div class="row" style="grid-template-columns:minmax(0,1fr) auto"><a href="#${esC(c) ? 'contacte' : 'proveidor'}-${c.id}" style="color:inherit;text-decoration:none"><span class="t">${esc(c.nom)}</span><div class="m">${esC(c) ? 'Contacte' : 'Proveïdor'}${c.cat ? ' · ' + esc(c.cat) : ''} · ${pl(n, 'feina', 'feines')}</div></a>${c.telefon ? `<a class="btn line sm" href="tel:${esc(c.telefon.replace(/\s/g, ''))}">${ic('phone')}Trucar</a>` : '<span></span>'}</div>`; }).join('')}</div></section>` : ''}`;
};

/* ---------- DESPESES ---------- */
const emptyF = () => ({ per: '', proj: '', prov: '', cat: '', estat: '', adj: '', area: '' });
VIEWS.despeses = () => {
  const q = qOf(), f = state.f;
  const perR = f.per === 'mes' ? periodRange(curPeriod('mes')) : f.per === 'mesant' ? periodRange(shiftPeriod(curPeriod('mes'), -1)) : f.per === 'trim' ? periodRange(curPeriod('trimestre')) : f.per === 'any' ? periodRange(curPeriod('any')) : null;
  const list = dsp()
    .filter(d => hit(q, d.concepte, provName(d.proveidorId), d.numFactura, d.notes, projName(d.projecteId), d.creatPer, ...(d.linies || []).map(l => prodName(l.producteId))))
    .filter(d => !perR || inRange(d.data, perR))
    .filter(d => !f.proj || (f.proj === '_none' ? !d.projecteId : d.projecteId === f.proj))
    .filter(d => !f.prov || d.proveidorId === f.prov)
    .filter(d => !f.cat || d.categoria === f.cat)
    .filter(d => !f.area || areaOf(d) === f.area)
    .filter(d => !f.estat || (f.estat === 'pagada' ? d.pagat : f.estat === 'revisar' ? d.revisada === false : !d.pagat))
    .filter(d => !f.adj || (f.adj === 'si' ? (d.fitxers || []).length : !(d.fitxers || []).length));
  const anyF = Object.values(f).some(Boolean) || q;
  const sel = (k, opts, all) => `<select data-filter="${k}" aria-label="${all}"><option value="">${all}</option>${opts.map(([v, l]) => `<option value="${esc(v)}" ${f[k] === v ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select>`;
  return `${ph(nomV('despeses', 'Despeses'), `Factures i tiquets ${esp() === 'm' ? 'de manteniment' : 'del rocòdrom'}. ` + 'Toca l\'estat per marcar-les com a pagades.', `<button class="btn or keep" data-act="new-despesa">${ic('plus')}Factura</button>`)}
    <div class="toolbar">${searchBox('Cerca proveïdor, concepte, nº, producte…')}
      ${sel('per', [['mes', 'Aquest mes'], ['mesant', 'Mes passat'], ['trim', 'Aquest trimestre'], ['any', 'Aquest any']], 'Tot el temps')}
      ${esp() === 'r' ? '' : sel('proj', [['_none', 'Sense projecte'], ...db.projectes.map(p => [p.id, p.nom])], 'Tots els projectes')}
      ${sel('prov', db.proveidors.filter(provEsp).map(p => [p.id, p.nom]).sort((a, b) => a[1].localeCompare(b[1], 'ca')), 'Tots els proveïdors')}
      ${esp() === 'm' ? '' : sel('area', areesR().map(a => [a, a]), 'Totes les carpetes')}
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
  return `${ph(nomV('projectes', 'Projectes'), 'Separa les despeses per projectes (una sala, una reforma, el manteniment ordinari) i controla el pressupost i l\'estat de cadascun.', `<button class="btn or keep" data-act="new-proj">${ic('plus')}Projecte</button>`)}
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
  return `${ph(nomV('material', 'Material utilitzat'), 'Què es fa servir a cada feina: serveix per saber quant en cal comprar.', `<button class="btn or keep" data-act="new-mat">${ic('plus')}Apuntar</button>`)}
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
  const ds = dsp().filter(d => inRange(d.data, r));
  const tot = sum(ds, d => d.total), prev = spentIn(periodRange(shiftPeriod(p, -1))), ly = spentIn(periodRange({ ...p, y: p.y - 1 }));
  const ch = prev > 0 ? (tot - prev) / prev * 100 : null, chY = ly > 0 && p.t !== 'any' ? (tot - ly) / ly * 100 : null;
  const group = (kf, nf) => { const m = {}; ds.forEach(d => { const k = kf(d) || ''; m[k] = (m[k] || 0) + num(d.total); }); return Object.entries(m).map(([k, v]) => [nf(k), v, k]).sort((a, b) => b[1] - a[1]); };
  const incs = db.incidencies.filter(i => inRange(String(i.creat || '').slice(0, 10), r));
  const fetes = db.incidencies.filter(i => i.tancat && inRange(String(i.tancat).slice(0, 10), r));
  let chart;
  if (p.t === 'any') { const c = new Date(); chart = colchart(MONTHS.map((m, i) => [m, spentIn(periodRange({ t: 'mes', y: p.y, n: i }))]), p.y === c.getFullYear() ? c.getMonth() : -1); }
  else if (p.t === 'trimestre') chart = colchart([0, 1, 2].map(i => [MONTHS[p.n * 3 + i], spentIn(periodRange({ t: 'mes', y: p.y, n: p.n * 3 + i }))]));
  else { const last = new Date(p.y, p.n + 1, 0).getDate(), wk = []; for (let s = 1; s <= last; s += 7) { const e = Math.min(last, s + 6); wk.push([`${s}–${e}`, sum(ds.filter(d => { const dd = +String(d.data).slice(8, 10); return dd >= s && dd <= e; }), d => d.total)]); } chart = colchart(wk); }
  return `${ph(nomV('informes', 'Informes'), '', `${btn('csv-period', 'CSV gestoria', 'line', 'dl')}${btn('zip-period', 'Factures (ZIP)', 'ink', 'dl')}`)}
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
      ${esp() === 'm' ? `<section class="sec"><h2>Per projecte</h2><div class="sheet pad">${bars(group(d => d.projecteId, k => projName(k) || 'Sense projecte').map(x => [x[0], x[1], PJ(x[2])?.color]))}</div></section>` : ''}
    </div>
    ${esp() === 'm' ? '' : `<section class="sec"><h2>Per carpeta</h2><div class="sheet pad">${bars(group(d => areaOf(d), k => k))}</div></section>`}
    <div class="cols-2e">
      <section class="sec"><h2>Per proveïdor</h2><div class="sheet pad">${bars(group(d => d.proveidorId, k => provName(k) || 'Sense proveïdor').slice(0, 8))}</div></section>
      ${esp() === 'm' ? `<section class="sec"><h2>Incidències</h2><div class="stats s3">${stat('Avisades', incs.length)}${stat('Resoltes', fetes.length)}${stat('Obertes ara', openInc().length)}</div></section>` : ''}
    </div>
    <section class="sec"><h2>Factures del període</h2>${despesesTable(ds, { empty: 'Cap despesa en aquest període.' })}</section>`;
};

/* ---------- MÉS (mòbil) ---------- */
VIEWS.mes = () => {
  const nav = isAdmin() ? [['responsables', nomDe('responsables', 'r') || 'Responsables', 'user'], ['calendari', 'Calendari de tasques', 'cal'], ['control', nomDe('control', 'r') || 'Control', 'chart'], ['usuaris', 'Usuaris i accessos', 'lock']] : navAra().slice(4);
  return `${ph('Més')}
    <div class="rows">${nav.map(([k, l, i]) => `<a class="row" href="#${k}" ${isAdmin() ? `data-tsp="r" data-v="${k}"` : ''} style="grid-template-columns:auto minmax(0,1fr) auto"><span class="qi" style="display:grid">${ic(i)}</span><span class="t">${l}</span>${ic('next')}</a>`).join('')}
      ${isAdmin() ? `<a class="row" href="#personalitza" style="grid-template-columns:auto minmax(0,1fr) auto"><span style="display:grid">${ic('edit')}</span><span class="t">Personalitza: noms, colors, carpetes i menú</span>${ic('next')}</a>` : ''}
      <a class="row" href="#config" style="grid-template-columns:auto minmax(0,1fr) auto"><span style="display:grid">${ic('gear')}</span><span class="t">Configuració i perfil</span>${ic('next')}</a></div>
    <p class="tiny" style="margin-top:14px">Connectat com a <b>${esc(me())}</b> (${isAdmin() ? 'responsable' : 'equip'}) · <span class="sync" data-label="no"></span> <span id="syncTxt">${esc({ ok: 'Tot desat', saving: 'Desant…', offline: 'Sense connexió', local: 'Només aquest dispositiu' }[sync.status])}</span></p>`;
};

/* ---------- CONFIGURACIÓ ---------- */
VIEWS.config = () => {
  const c = db.config;
  const shareLink = isRemote() ? `${location.origin}${location.pathname}?${FULL_URL && session.url === FULL_URL ? '' : `s=${encodeURIComponent(session.url)}&`}c=${encodeURIComponent(session.code || '')}` : '';
  return `${ph('Configuració')}
    <section class="sec" style="margin-top:0"><h2>El meu perfil</h2><div class="sheet pad">
      <div class="fields" style="padding:0">
        <div class="field half"><label for="pName">Nom</label><input id="pName" value="${esc(me())}" ${session?.jo?.personal ? 'readonly' : ''}>${session?.jo?.personal ? '<div class="hint">El nom el posa el responsable a Usuaris.</div>' : ''}</div>
        <div class="field half"><label>Accés</label><div style="padding-top:10px">${isAdmin() ? `<span class="tape t-or">Responsable</span>` : '<span class="tape">Equip</span>'} <span class="small muted">${isRemote() ? 'Dades compartides al full de Google' : 'Només en aquest dispositiu'}</span></div></div>
      </div>
      <div class="big-actions" style="margin-bottom:0">${session?.jo?.personal ? '' : btn('save-profile', 'Desar nom', 'ink')}${isRemote() && !isAdmin() ? btn('become-admin', 'Sóc el responsable', 'line', 'lock') : ''}${btn('logout', isRemote() ? 'Tancar sessió' : 'Connectar amb el full de Google', 'line', isRemote() ? 'out' : 'link')}</div>
    </div></section>
    ${isRemote() ? `<section class="sec"><h2>Connexió</h2><div class="sheet pad">
      <p style="margin-top:0"><span class="sync" data-label="no"></span> <b>${esc({ ok: 'Tot desat', saving: 'Desant…', offline: 'Sense connexió', local: '' }[sync.status])}</b>${sync.queue.length ? ` · ${pl(sync.queue.length, 'canvi pendent', 'canvis pendents')} d'enviar` : ''}</p>
      ${btn('sync-now', 'Sincronitzar ara', 'line', 'refresh')}
      ${isAdmin() ? `<h3 style="margin-top:20px">Convidar l'equip</h3><p class="small muted" style="margin-top:0">Envia aquest enllaç als treballadors (per WhatsApp, per exemple). Només hauran d'escriure el seu nom. Porta el codi d'equip a dins: qui el tingui hi pot entrar. Si algú deixa l'equip, canvia el codi al full de Google i envia l'enllaç nou.</p>
        <div class="field"><input readonly value="${esc(shareLink)}" id="shareLink" aria-label="Enllaç d'invitació"></div>
        <div class="big-actions" style="margin-bottom:0">${btn('copy-link', 'Copiar enllaç', 'or', 'copy')}</div>` : ''}
    </div></section>` : ''}
    ${isAdmin() ? `<section class="sec"><h2>Equip i zones</h2><div class="sheet pad"><div class="fields" style="padding:0">
        <div class="field half"><label for="cfEquip">Noms de l'equip (un per línia)</label><textarea id="cfEquip" rows="6">${esc((c.equip || []).join('\n'))}</textarea><div class="hint">Per assignar tasques i incidències.</div></div>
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
  'retry-failed': () => { sync.failed.forEach(f => enqueue(f.op)); sync.failed = []; saveFailed(); render(); toast('Tornant a provar…'); },
  'drop-failed': async () => { if (!(await askConfirm(`Descartar ${pl(sync.failed.length, 'canvi no desat', 'canvis no desats')}? Es perdran del tot.`))) return; sync.failed = []; saveFailed(); await pull(); toast('Descartats'); },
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
  'star-prod': b => { const p = PR(b.dataset.prod); if (!p) return; p.estrellaId = p.estrellaId === b.dataset.prov ? '' : b.dataset.prov; put('productes', p); render(); toast(p.estrellaId ? `${provName(p.estrellaId)} és l'estrella de ${p.nom}` : 'Estrella automàtica (millor preu)'); },
  'prov-area': b => { state.provA = b.dataset.v; render(); },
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
  if (t.matches('[data-genstar]')) { setCfg('estrellaId', t.value); render(); toast(t.value ? `${provName(t.value)} és el proveïdor estrella` : 'Proveïdor estrella automàtic'); }
});
document.addEventListener('input', e => {
  const t = e.target;
  if (!t.matches('[data-search]')) return;
  state.q[state.view] = t.value;
  const pos = t.selectionStart;
  render();
  const n = $('[data-search]'); if (n) { n.focus(); try { n.setSelectionRange(pos, pos); } catch (er) { } }
});
function toggleFab(force) { const m = $('#fabMenu'), open = force ?? m.hidden; m.hidden = !open; $('#fab').classList.toggle('open', open); $('#fab').setAttribute('aria-expanded', open); fabBg().hidden = !open; bloqueig(); }
/* Quan hi ha una finestra o el menú «Nou» obert, la pàgina de darrere no es mou ni respon */
function fabBg() {
  let b = $('#fabBg');
  if (!b) { b = document.createElement('div'); b.id = 'fabBg'; b.hidden = true; $('#fabMenu').before(b); ['click', 'touchmove', 'wheel'].forEach(ev => b.addEventListener(ev, e => { e.preventDefault(); e.stopPropagation(); if (ev === 'click') toggleFab(false); }, { passive: false })); }
  return b;
}
let _lockY = null;
function bloqueig() {
  const on = !!document.querySelector('dialog[open]') || !$('#fabMenu').hidden;
  if (on && _lockY == null) { _lockY = window.scrollY; document.documentElement.classList.add('lock'); }
  else if (!on && _lockY != null) { const y = _lockY; _lockY = null; document.documentElement.classList.remove('lock'); if (Math.abs(window.scrollY - y) > 2) window.scrollTo(0, y); }
}
document.querySelectorAll('dialog').forEach(d => { new MutationObserver(bloqueig).observe(d, { attributes: true, attributeFilter: ['open'] }); d.addEventListener('close', bloqueig); });
/* La barra lateral comença just on acaba la capçalera, mesuri el que mesuri */
if (window.ResizeObserver) new ResizeObserver(() => { const h = $('#topbar')?.offsetHeight; if (h) document.documentElement.style.setProperty('--tbh', h + 'px'); }).observe($('#topbar'));

/* ---------- Esborrar amb desfer ---------- */
const QUE = { despeses: 'aquesta despesa (i la seva factura)', preus: 'aquest preu', materials: 'aquest material' };
async function removeWithUndo(coll, id, msg) { if (!(await askConfirm(`Esborrar ${QUE[coll] || 'aquest element'}?`))) return; const s = snapshot(); del(coll, id); undoable(msg, s); }
async function deleteProducte(id) {
  const p = PR(id); if (!p) return;
  const inv = db.despeses.filter(d => (d.linies || []).some(l => l.producteId === id)).length, mat = db.materials.filter(m => m.producteId === id).length;
  if (inv || mat) return toast(`No es pot esborrar: surt a ${pl(inv, 'factura', 'factures')} i ${pl(mat, 'material', 'materials')}. Pots canviar-li el nom.`);
  const pr = db.preus.filter(x => x.producteId === id);
  if (!(await askConfirm(pr.length ? `S'esborrarà «${p.nom}» i els seus ${pl(pr.length, 'preu', 'preus')}.` : `Esborrar el producte «${p.nom}»?`))) return;
  const s = snapshot(); pr.forEach(x => del('preus', x.id)); del('productes', id); go('preus'); undoable('Producte esborrat', s);
}
async function deleteProveidor(id) {
  const p = P(id); if (!p) return;
  const inv = db.despeses.filter(d => d.proveidorId === id).length;
  if (inv) return toast(`No es pot esborrar: té ${pl(inv, 'factura', 'factures')}. Pots canviar-li el nom.`);
  const pr = db.preus.filter(x => x.proveidorId === id);
  if (!(await askConfirm(pr.length ? `S'esborrarà «${p.nom}» i els seus ${pl(pr.length, 'preu', 'preus')}.` : `Esborrar «${p.nom}»?`))) return;
  const s = snapshot();
  pr.forEach(x => del('preus', x.id));
  db.productes.filter(x => x.estrellaId === id).forEach(x => { x.estrellaId = ''; put('productes', x); });
  if (db.config.estrellaId === id) setCfg('estrellaId', '');
  del('proveidors', id); go('proveidors'); undoable('Proveïdor esborrat', s);
}
async function deleteProjecte(id) {
  const p = PJ(id); if (!p) return;
  const ds = db.despeses.filter(d => d.projecteId === id), ms = db.materials.filter(m => m.projecteId === id);
  if (!(await askConfirm(ds.length + ms.length ? `S'esborrarà el projecte «${p.nom}». Les seves despeses i materials es queden, però sense projecte.` : `Esborrar el projecte «${p.nom}»?`))) return;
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
  catch (err) { console.error(err); toast(err.message); }
  finally { b.disabled = false; b.textContent = label; }
});
function fieldHTML(f, val) {
  const id = 'f_' + f.k, cls = `field ${f.half ? 'half' : ''} ${f.t === 'checkbox' ? 'check' : ''}`;
  const lab = `<label for="${id}">${f.l}${f.req ? ' <span class="req">*</span>' : ''}</label>`, hint = f.hint ? `<div class="hint">${f.hint}</div>` : '';
  if (f.t === 'checkbox') return `<div class="${cls}"><label><input type="checkbox" id="${id}" ${val ? 'checked' : ''}> ${f.l}</label>${hint}</div>`;
  if (f.t === 'select') return `<div class="${cls}">${lab}<select id="${id}">${f.opts().map(o => { const [v, l] = Array.isArray(o) ? o : [o, o]; return `<option value="${esc(v)}" ${String(v) === String(val) ? 'selected' : ''}>${esc(l)}</option>`; }).join('')}</select>${hint}</div>`;
  if (f.t === 'radios') return `<div class="${cls}"><span class="flabel">${f.l}</span><div class="radios" id="${id}" role="radiogroup">${f.opts().map(o => { const [v, l] = Array.isArray(o) ? o : [o, o]; return `<label><input type="radio" name="${id}" value="${esc(v)}" ${v === val ? 'checked' : ''}><span>${esc(l)}</span></label>`; }).join('')}</div>${hint}</div>`;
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
const provNames = () => db.proveidors.filter(p => !esC(p)).map(p => p.nom).sort((a, b) => a.localeCompare(b, 'ca'));
const prodNames = () => db.productes.map(p => p.nom).sort((a, b) => a.localeCompare(b, 'ca'));
const projOpts = cur => { const o = [['', '— Sense projecte —'], ...db.projectes.filter(p => p.estat !== 'Acabat').map(p => [p.id, p.nom])]; if (cur && !o.some(x => x[0] === cur) && PJ(cur)) o.push([cur, PJ(cur).nom]); return o; };

/* ---------- Incidència ---------- */
let fx = null;
function photoZone(label = 'Afegeix fotos', sub = 'Fes una foto de l\'avaria (opcional). Que no hi surti ningú, sobretot nens.') {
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
      ...(isAdmin() ? [{ k: 'assignat', l: 'Qui se n\'encarrega?', t: 'select', half: true, opts: () => [['', '— Ningú encara —'], ...team().map(n => [n, n === me() ? `${n} (jo)` : n])] },
        { k: 'prevista', l: 'Data límit per fer-la', t: 'date', half: true, hint: 'Fins quan es pot fer. Surt al calendari i avisa si passa.' }] : []),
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
        if ('assignat' in v && i.assignat !== v.assignat) changes.push(v.assignat ? `Assignada a ${v.assignat}` : 'Sense assignar');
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
    fields: [{ k: 'pin', l: 'PIN de responsable', req: true }, { k: 'rec', l: 'Recorda el PIN en aquest dispositiu', t: 'checkbox', hint: "Deixa-ho sense marcar a l'ordinador de recepció o a qualsevol aparell compartit." }],
    onMount: () => { $('#f_pin').type = 'password'; $('#f_pin').autocapitalize = 'none'; },
    onSave: async v => {
      const r = await api('login', {}, { ...session, pin: v.pin });
      if (!r.ok || r.role !== 'admin') { toast(r.error || 'PIN incorrecte'); return false; }
      session.pin = v.pin; session.recPin = !!v.rec; session.role = 'admin'; saveSession(); await pull(); toast('Ara tens accés de responsable');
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
    bottom: `<div class="field"><span class="flabel">A quines carpetes va?</span><div class="dies" id="provArees">${arees().map(a => `<label><input type="checkbox" value="${esc(a)}" ${(p ? areesProv(p) : [state.provA || areaDef()]).includes(a) ? 'checked' : ''}><span>${esc(a)}</span></label>`).join('')}</div></div>`,
    onSave: v => {
      v.arees = $$('#provArees input:checked').map(x => x.value);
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
  const vals = { ...src, proveidor: provName(src.proveidorId), total: src.total ?? '', iva: src.iva ?? db.config.iva, projecteId: src.projecteId ?? '', categoria: src.categoria || db.config.categories[0], area: d ? areaOf(d) : src.area || areaDef() };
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
    { k: 'area', l: 'Carpeta', t: 'select', half: true, opts: arees },
    { k: 'categoria', l: 'Categoria', t: 'select', half: true, opts: () => db.config.categories },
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
        if (p && !d && !$('#f_area').dataset.touched) $('#f_area').value = areesProv(p).find(a => (a === MANT) === (esp() === 'm')) || areesProv(p)[0];
        if (p && !$('#f_categoria').dataset.touched) { const last = db.despeses.filter(x => x.proveidorId === p.id).sort((a, b) => (b.data || '').localeCompare(a.data || ''))[0]; if (last) $('#f_categoria').value = last.categoria; }
      });
      $('#f_area').addEventListener('change', e => { e.target.dataset.touched = 1; });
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
        projecteId: v.projecteId || '', categoria: v.categoria, area: v.area, notes: v.notes, fitxers, linies,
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
  const ok = files.filter(f => /^image\//.test(f.type) || (['factura', 'pressupost'].includes(fx.kind) && (f.type === 'application/pdf' || /\.pdf$/i.test(f.name))));
  if (!ok.length) return toast(fx.kind !== 'foto' ? 'Només fotos o PDF' : 'Només fotos');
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
  let prov = nifs.map(n => db.proveidors.find(p => !esC(p) && p.nif && p.nif.toUpperCase() === n)).find(Boolean);
  if (!prov) { const low = norm(text); prov = db.proveidors.filter(p => !esC(p)).sort((a, b) => b.nom.length - a.nom.length).find(p => p.nom.length >= 4 && low.includes(norm(p.nom))); }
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
  catch (e) { toast(e.message); }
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

/* ---------- PERSONALITZACIÓ ---------- */
const ESP_DEF = { r: { nom: 'Tasques', col: '#FF6A13' }, m: { nom: 'Manteniment', col: '#161514' }, c: { nom: 'Contactes', col: '#3A3A3C' } };
const ESPS = sp => { const c = (db.config.esps || {})[sp] || {}; return { ...ESP_DEF[sp], ...Object.fromEntries(Object.entries(c).filter(x => x[1])) }; };
const nomEsp = sp => ESPS(sp).nom;
const CAP_COLS = ['#FF6A13', '#161514', '#F2B200', '#2A5E9E', '#1E7F46', '#7B4BC4', '#C22F1C', '#00807F'];
const ACC_COLS = ['#FF6A13', '#F2B200', '#5DA9FF', '#4FC28A', '#B79BFF', '#FF8A7A', '#3FC4C0', '#F58AC8'];
const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const hex = a => '#' + a.map(x => Math.round(x).toString(16).padStart(2, '0')).join('');
const lum = h => rgb(h).map(v => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }).reduce((t, v, i) => t + v * [.2126, .7152, .0722][i], 0);
const contrast = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); };
const barreja = (a, b, p) => hex(rgb(a).map((v, i) => v + (rgb(b)[i] - v) * p));
const fins = (c, cap, fons, min) => { let o = c; for (let p = 0; p <= 1 && contrast(o, fons) < min; p += .05) o = barreja(c, cap, p); return o; };
const okHex = (c, d) => /^#[0-9a-f]{6}$/i.test(c || '') ? c : d;
const icCol = k => okHex(db.config.iconCols?.[k], '');
const sobre = c => contrast(okHex(c, '#161514'), '#161514') >= contrast(okHex(c, '#161514'), '#FFFFFF') ? '#161514' : '#FFFFFF';
function pintaTema(sp) {
  const st = document.documentElement.style, cap = okHex(ESPS(sp).col, ESP_DEF[sp].col), tx = sobre(cap), acc = ESPS(sp).acc || db.config.accent;
  st.setProperty('--cap', cap); st.setProperty('--cap-t', tx);
  if (okHex(acc, '') && acc.toUpperCase() !== '#FF6A13') {
    const a = fins(acc, '#FFFFFF', '#161514', 5);   /* el text dels botons és fosc */
    st.setProperty('--or', a); st.setProperty('--or-d', fins(acc, '#000000', '#E6E3DE', 4.5)); st.setProperty('--or-l', barreja(a, '#FFFFFF', .82));
  } else ['--or', '--or-d', '--or-l'].forEach(k => st.removeProperty(k));
  $('meta[name=theme-color]')?.setAttribute('content', '#FFFFFF');
}
VIEWS.personalitza = () => {
  const sp = esp(), e = ESPS(sp), men = menuDe(sp), cs = carps(), ult = men.length - 1;
  const ord = (k, i, n, act) => `<button class="ibtn" data-act="${act}" data-k="${esc(k)}" data-d="-1" ${i ? '' : 'disabled'} aria-label="Pujar"><span class="gira">${ic('next')}</span></button><button class="ibtn" data-act="${act}" data-k="${esc(k)}" data-d="1" ${i < n ? '' : 'disabled'} aria-label="Baixar"><span class="gira b">${ic('next')}</span></button>`;
  let vis = 0;
  return `${ph('Personalitza', 'Els canvis es desen sols i els veu tothom.')}
    <div class="seg" role="group" aria-label="Què vols personalitzar?" style="margin-bottom:18px">${['r', 'm', 'c'].map(x => `<button class="${x === sp ? 'on' : ''}" data-act="pe-sp" data-v="${x}">${esc(nomEsp(x))}</button>`).join('')}</div>
    <div class="cols-2e"><section class="sec" style="margin-top:0"><h2>Aquest espai</h2><div class="sheet pad"><div class="fields" style="padding:0">
        <div class="field"><label for="peNom">Nom de l'espai</label><input id="peNom" data-pe="nom" maxlength="18" value="${esc(e.nom)}"></div>
        <div class="field"><label for="peFrase">Frase sota el títol de l'inici</label><input id="peFrase" data-pe="frase" maxlength="90" value="${esc(e.frase || '')}" placeholder="La normal"></div>

        <div class="field"><span class="flabel">Color dels botons</span>${colorPick('peAcc', okHex(e.acc || db.config.accent, '#FF6A13'), ACC_COLS)}<div class="hint">Si el color és molt fosc, s'aclareix perquè es llegeixi el text.</div></div>
      </div></div></section>
    <section class="sec" style="margin-top:0" ${sp === 'c' ? 'hidden' : ''}><div class="sec-h"><h2>Carpetes de tasques</h2></div><div class="sheet pe-l">
      ${cs.map((a, i) => `<div class="pe-r"><span class="cf" style="--c:${areaCol(a)};--t:${sobre(areaCol(a))}">${ic(carpIco(a))}</span><button class="pe-n" data-act="pe-carp" data-k="${esc(a)}">${esc(a)}</button><span class="pe-b">${ord(a, i, cs.length - 1, 'carp-mou')}<button class="ibtn" data-act="pe-carp" data-k="${esc(a)}" aria-label="Editar ${esc(a)}">${ic('edit')}</button></span></div>`).join('') || '<p class="muted" style="margin:0 0 12px">Encara no n\'hi ha cap.</p>'}
      ${btn('new-carp', 'Nova carpeta', 'line', 'plus')}</div></section></div>
    <section class="sec"><h2>Menú</h2><p class="muted" style="margin-top:-6px">Escriu-hi el nom que vulguis, ordena les seccions i amaga les que no facis servir.${sp === 'm' ? ' Toca el quadre de color per canviar el color de la icona.' : ''}</p><div class="sheet pe-l">
      ${men.map((x, i) => { const on = !x.off || x.k === 'inici'; if (on) vis++; return `<div class="pe-r ${on ? '' : 'off'}"><span class="pe-i" ${sp === 'm' && icCol(x.k) ? `style="color:${icCol(x.k)}"` : ''}>${ic(N[x.k][2])}</span><span><input data-pemenu="${x.k}" id="pm_${x.k}" maxlength="24" value="${esc(x.nom || N[x.k][1])}" aria-label="Nom de ${N[x.k][1]}"></span><span class="pe-b">${sp === 'm' && x.k !== 'inici' ? `<label class="pe-col" title="Color de la icona"><input type="color" data-picol="${x.k}" value="${icCol(x.k) || '#3F7BA6'}" aria-label="Color de la icona de ${esc(x.nom || N[x.k][1])}"></label>` : ''}${on && vis <= 4 ? '<span class="tape t-ok">Barra</span>' : ''}${x.k === 'inici' ? '' : `<button class="btn line sm" data-act="menu-off" data-k="${x.k}">${on ? 'Amagar' : 'Mostrar'}</button>`}${ord(x.k, i, ult, 'menu-mou')}</span></div>`; }).join('')}</div></section>
    <section class="sec"><h2>Més coses que pots canviar</h2><div class="rows">
      <a class="row" href="#config" style="grid-template-columns:auto minmax(0,1fr) auto">${ic('user')}<span><span class="t">Equip, zones i categories de despesa</span><div class="m">A Configuració</div></span>${ic('next')}</a>
      <a class="row" href="#tasques" style="grid-template-columns:auto minmax(0,1fr) auto">${ic('check')}<span><span class="t">Tasques, rutines i plantilles</span><div class="m">Obre'n una i prem Editar</div></span>${ic('next')}</a></div>
      <p style="margin-top:18px"><button class="btn danger sm" data-act="pe-reset">${ic('refresh')}Restablir aquest espai</button></p></section>`;
};
function setEspCfg(k, v) { const sp = esp(), a = { ...(db.config.esps || {}) }; a[sp] = { ...(a[sp] || {}), [k]: v }; setCfg('esps', a); }
function setMenu(fn) { const sp = esp(), l = menuDe(sp); fn(l); setCfg('menu', { ...(db.config.menu || {}), [sp]: l }); }
const mou = (l, i, d) => { const j = i + d; if (i < 0 || j < 0 || j >= l.length) return; [l[i], l[j]] = [l[j], l[i]]; };
document.addEventListener('change', e => {
  const t = e.target; if (state.view !== 'personalitza' || !isAdmin() || t.closest('dialog')) return;
  const nom = v => v.trim().replace(/\s+/g, ' ');
  if (t.dataset.pe) setEspCfg(t.dataset.pe, nom(t.value));
  else if (t.dataset.pemenu) setMenu(l => { const x = l.find(q => q.k === t.dataset.pemenu), v = nom(t.value); x.nom = v === N[x.k][1] ? '' : v; });
  else if (t.name === 'peCol' || t.dataset.own === 'peCol') setEspCfg('col', t.value);
  else if (t.name === 'peAcc' || t.dataset.own === 'peAcc') setEspCfg('acc', t.value);
  else if (t.dataset.picol) setCfg('iconCols', { ...(db.config.iconCols || {}), [t.dataset.picol]: t.value });
  else return;
  /* si el focus ja és a un altre camp, s'hi torna després de repintar */
  setTimeout(() => { const id = document.activeElement?.id; render(); if (id) document.getElementById(id)?.focus(); toast('Desat'); }, 220);
});

/* ---------- TASQUES I CHECKLISTS ----------
   tasques:   el que defineix el responsable (puntual, rutina o plantilla)
   registres: el que marca cada persona. Cadascú escriu només el seu registre,
              així dues persones poden marcar la mateixa llista alhora. */
const FREQ = ['Cada dia', 'Cada setmana', 'Cada mes'];
const DIES = [[1, 'dl'], [2, 'dt'], [3, 'dc'], [4, 'dj'], [5, 'dv'], [6, 'ds'], [0, 'dg']];
const TK = id => db.tasques.find(x => x.id === id);
/* Dos espais: 'r' = Tasques (tot l'equip) i 'm' = Manteniment (responsable) */
const MANT = 'Manteniment';
/* Responsables: dins de Tasques, feines que només veuen els responsables (samarretes, impressions 3D…),
   cadascuna amb el proveïdor o contacte que ens la fa */
const RESP = 'Responsables';
const esResp = t => t?.area === RESP;
const quiFa = t => t?.quiFaId ? P(t.quiFaId) : null;
const areesR = () => { const a = db.config.arees.filter(x => x !== MANT && x !== RESP); return a.length ? a : DEFAULT_AREES; };
const arees = () => [MANT, ...areesR()];
const esp = () => isAdmin() ? state.sp : 'r';
const areaOf = x => x?.area || MANT;
const areaDef = () => esp() === 'm' ? MANT : areesR()[0];
const delEsp = x => (areaOf(x) === MANT) === (esp() === 'm') && (isAdmin() || !esResp(x)) && (isAdmin() || !carpsMeves() || carpsMeves().includes(areaOf(x)) || x.assignat === me());
/* Carpetes que pot veure un monitor (null = totes). Les tria el responsable a Usuaris. */
const carpsMeves = () => { const c = session?.jo?.carpetes || []; return isAdmin() || !c.length ? null : c; };
const areesProv = p => p?.arees?.length ? p.arees : [MANT];
const provEsp = p => !esC(p) && (esp() === 'm' ? areesProv(p).includes(MANT) : areesProv(p).some(a => a !== MANT));
const dsp = () => db.despeses.filter(delEsp);
const tks = () => db.tasques.filter(delEsp);
const prodEsp = p => { const o = pricesFor(p.id).map(x => P(x.proveidorId)).filter(Boolean); return !o.length || o.some(provEsp); };
const CARP_COLS = ['#2A5E9E', '#7B4BC4', '#00807F', '#1E7F46', '#C22F1C', '#B5177A', '#8A6A00', '#5A554F'];
const carps = () => esp() === 'm' ? db.config.carpM || [] : carpsMeves() ? areesR().filter(a => carpsMeves().includes(a)) : areesR();
const carpDe = t => esp() === 'm' ? t.sub || '' : areaOf(t);
const cKey = a => (esp() === 'm' ? 'm:' : '') + a;
const areaCol = a => db.config.carpCols?.[cKey(a)] || CARP_COLS[Math.max(0, carps().indexOf(a)) % CARP_COLS.length];
const carpIco = a => IC[db.config.carpIco?.[cKey(a)]] ? db.config.carpIco[cKey(a)] : 'folder';
const tCol = t => carpDe(t) ? areaCol(carpDe(t)) : 'var(--ink)';
function setEsp(v) { state.sp = v; state.tk = { seg: 'pendents', area: '', meves: false, qui: '' }; state.provA = ''; state.f = emptyF(); try { localStorage.setItem('panxa-espai', v); } catch (e) { } }
const addDays = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
const monday = d => addDays(d, -((d.getDay() + 6) % 7));
const slug = s => norm(s).normalize('NFD').replace(/[^a-z0-9]/g, '') || 'x';
const parseYmd = s => new Date(+s.slice(0, 4), +s.slice(5, 7) - 1, +(s.slice(8, 10) || 1));
const perKey = (t, d = new Date()) => t.tipus !== 'rutina' ? 'u' : t.freq === 'Cada setmana' ? ymd(monday(d)) : t.freq === 'Cada mes' ? ymd(d).slice(0, 7) : ymd(d);
const toca = (t, d = new Date()) => t.freq !== 'Cada dia' || !(t.dies || []).length || t.dies.includes(d.getDay());
/* Rang de dates opcional (feines temporals, com les de Nadal) i dies en què es pot fer una setmanal */
const enRang = (t, d = new Date()) => { const k = ymd(d); return (!t.desde || k >= t.desde) && (!t.fins || k <= t.fins); };
const potAvui = (t, d = new Date()) => enRang(t, d) && (t.freq !== 'Cada setmana' || !(t.diesSet || []).length || t.diesSet.includes(d.getDay()));
/* Text de la freqüència: "Cada dia", "dl, dc, dv", "Un cop per setmana"… */
const FREQ_L = { 'Cada dia': 'Dies concrets', 'Cada setmana': 'Un cop per setmana', 'Cada mes': 'Un cop al mes' };
function freqTxt(t) {
  if (t.freq === 'Cada setmana') {
    const s = [...(t.diesSet || [])].sort().join();
    return !s || s === '0,1,2,3,4,5,6' ? 'Un cop per setmana' : s === '0,6' ? 'Cada cap de setmana' : s === '1,2,3,4,5' ? 'Un cop entre setmana' : 'Un cop per setmana (' + DIES.filter(([n]) => t.diesSet.includes(n)).map(x => x[1]).join(', ') + ')';
  }
  if (t.freq !== 'Cada dia') return FREQ_L[t.freq] || t.freq;
  const d = t.dies || [];
  return !d.length || d.length === 7 ? 'Cada dia' : DIES.filter(([n]) => d.includes(n)).map(x => x[1]).join(', ');
}
/* Si una rutina de dies concrets no s'ha fet, torna a sortir els dies triats a «Si no s'ha fet, passa a»,
   fins que es faci o torni a tocar. Retorna el període (dia original) que s'arrossega, o ''. */
function arrossegada(t, d = new Date()) {
  if (t.tipus !== 'rutina' || t.freq !== 'Cada dia' || t.activa === false || !(t.passaA || []).length || toca(t, d) || !t.passaA.includes(d.getDay()) || !enRang(t, d)) return '';
  for (let k = 1; k <= 7; k++) {
    const o = addDays(d, -k);
    if (toca(t, o)) return existia(t, o) && !estatTasca(t, ymd(o)).done ? ymd(o) : '';
  }
  return '';
}
const passosDe = t => (t.passos || []).length ? t.passos.map(p => p.tid && TK(p.tid) ? { ...p, tx: TK(p.tid).titol } : p) : [{ id: 'fi', tx: t.titol }];
/* Tasques generals: puntuals sense data límit. No surten al calendari; són una llista que tothom veu.
   Una rutina pot incloure'n: llavors surten dins la rutina, els dies que toca, i no a la llista. */
const generals = () => tks().filter(t => t.tipus === 'puntual' && !t.limit);
const enRutina = id => db.tasques.some(r => r.tipus === 'rutina' && r.activa !== false && (!r.fins || r.fins >= today()) && (r.passos || []).some(p => p.tid === id));
const rutinaDe = id => db.tasques.find(r => r.tipus === 'rutina' && r.activa !== false && (r.passos || []).some(p => p.tid === id));
function perLabel(t, per) {
  if (per === 'u') return t.limit ? diaHora(t) : 'Sense data';
  if (per === perKey(t)) return t.freq === 'Cada setmana' ? 'Aquesta setmana' : t.freq === 'Cada mes' ? 'Aquest mes' : 'Avui';
  if (t.freq === 'Cada mes') return `${MONTHS_LONG[+per.slice(5, 7) - 1]} ${per.slice(0, 4)}`;
  if (t.freq === 'Cada dia') { const d = parseYmd(per); return `Del ${DIES_L[d.getDay()].toLowerCase()} ${d.getDate()}/${d.getMonth() + 1}`; }
  return (t.freq === 'Cada setmana' ? 'Setmana del ' : '') + fmtDate(per);
}
let _rg = null;
function regsDe(t, per) {
  if (!_rg) { _rg = new Map(); db.registres.forEach(r => { const k = r.tascaId + '|' + r.periode; _rg.has(k) ? _rg.get(k).push(r) : _rg.set(k, [r]); }); }
  return _rg.get(t.id + '|' + per) || [];
}
function estatTasca(t, per = perKey(t)) {
  const rs = regsDe(t, per), ps = passosDe(t), fet = {};
  let qui = t.assignat || '', at = '', notes = [];
  rs.forEach(r => {
    Object.entries(r.fet || {}).forEach(([k, f]) => { if (!fet[k] || f.t > fet[k].t) fet[k] = { ...f, per: r.per }; });
    if (!t.assignat && r.agafa && r.agafa.t > at) { at = r.agafa.t; qui = r.agafa.v ? r.per : ''; }
    (r.notes || []).forEach(n => notes.push({ ...n, per: r.per }));
  });
  const fets = ps.filter(p => fet[p.id]?.v);
  return { fet, n: fets.length, tot: ps.length, done: fets.length === ps.length, qui, notes: notes.sort((a, b) => b.t.localeCompare(a.t)), darrer: fets.map(p => fet[p.id].t).sort().pop() || '' };
}
function elMeuRegistre(t, per) {
  const id = `${t.id}_${per}_${slug(me())}`;
  return db.registres.find(r => r.id === id) || { id, tascaId: t.id, periode: per, per: me(), titol: t.titol, fet: {}, notes: [] };
}
/* Tot el que toca ara: rutines actives del període i tasques puntuals */
function feinaActual() {
  const av = today();
  return tks().filter(t => (t.tipus === 'puntual' && !enRutina(t.id)) || (t.tipus === 'rutina' && t.activa !== false && ((toca(t) && potAvui(t)) || arrossegada(t)))).map(t => {
    const arr = t.tipus === 'rutina' && !(toca(t) && potAvui(t)) ? arrossegada(t) : '';
    const per = arr || perKey(t), s = estatTasca(t, per);
    /* la que ve d'un altre dia se suma a les d'avui i s'ordena per prioritat amb les altres */
    const grup = arr ? 'avui' : t.tipus === 'rutina' ? (t.freq === 'Cada setmana' ? 'setmana' : t.freq === 'Cada mes' ? 'mes' : 'avui')
      : t.limit && t.limit < av ? 'tard' : t.limit === av ? 'avui' : t.limit ? 'data' : 'puntual';
    return { t, per, s, grup, arr };
  }).sort((a, b) => urgRank(b.t) - urgRank(a.t) || String(a.t.limit || '9').localeCompare(String(b.t.limit || '9')) || String(a.t.hora || '99').localeCompare(String(b.t.hora || '99')) || a.t.titol.localeCompare(b.t.titol, 'ca'));
}
function triaGenerals(src) {
  const ja = (src.passos || []).filter(p => p.tid).map(p => p.tid);
  const l = generals().filter(g => ja.includes(g.id) || !enRutina(g.id));
  return `<div class="field" id="genW"><span class="flabel">Tasques de la llista</span>${l.length ? `<div class="dies gen">${l.map(g => `<label><input type="checkbox" value="${g.id}" ${ja.includes(g.id) ? 'checked' : ''}><span>${esc(g.titol)}</span></label>`).join('')}</div>` : '<p class="small muted" style="margin:4px 0 0">Encara no hi ha tasques generals. Crea-les amb «Nova tasca» sense data.</p>'}<div class="hint">Les que triïs sortiran dins aquesta rutina els dies que marquis, i deixaran de sortir a la llista de tasques generals.</div></div>`;
}
const DIES_LL = ['diumenge', 'dilluns', 'dimarts', 'dimecres', 'dijous', 'divendres', 'dissabte'];
const deDia = k => 'de ' + DIES_LL[parseYmd(k).getDay()] + (days(k, today()) >= 7 ? ' ' + fmtDate(k).slice(0, 5) : '');
const GRUPS = [['tard', 'Endarrerides'], ['avui', 'Avui'], ['setmana', 'Aquesta setmana'], ['mes', 'Aquest mes'], ['data', 'Amb data límit'], ['puntual', 'Tasques generals']];
const pendentsAra = () => feinaActual().filter(x => !x.s.done);
const pendentsAvui = () => pendentsAra().filter(x => x.grup === 'tard' || x.grup === 'avui');
/* Períodes passats d'una rutina, del més antic a l'actual */
function periodes(freq, n) {
  const now = new Date(), out = [];
  for (let i = n - 1; i >= 0; i--) out.push(freq === 'Cada dia' ? addDays(now, -i) : freq === 'Cada setmana' ? addDays(monday(now), -7 * i) : new Date(now.getFullYear(), now.getMonth() - i, 1));
  return out;
}
const perFi = (t, d) => ymd(t.freq === 'Cada setmana' ? addDays(d, 6) : t.freq === 'Cada mes' ? new Date(d.getFullYear(), d.getMonth() + 1, 0) : d);
const existia = (t, d) => perFi(t, d) >= ymd(new Date(t.creat || Date.now()));
/* Rutines que es van quedar a mitges el dia d'abans */
function rutinesPerdudes() {
  const d = addDays(new Date(), -1);
  return tks().filter(t => t.tipus === 'rutina' && t.activa !== false && t.freq === 'Cada dia' && toca(t, d) && enRang(t, d) && existia(t, d) && !estatTasca(t, ymd(d)).done);
}

function taskRows(list, buit = '') {
  if (!list.length) return buit;
  return `<div class="rows">${list.map(({ t, per, s, grup, arr }) => `<a class="row tk ${s.done ? 'fet' : ''}" href="#tasca-${t.id}${per === 'u' || per === perKey(t) ? '' : '-' + per}">
    <span class="tk-n ${s.done ? 'ok' : s.n ? 'mig' : s.tot === 1 ? 'u' : ''}">${s.done ? ic('check') : s.tot > 1 ? `${s.n}/${s.tot}` : ''}</span>
    <span><span class="t">${esc(t.titol)}</span><div class="m">${[carpDe(t), t.zona, s.qui ? (s.qui === me() ? 'Per a tu' : 'Per a ' + s.qui) : esp() === 'm' ? '' : (esResp(t) ? (quiFa(t) ? 'Ho fa ' + quiFa(t).nom : 'Encara no sabem qui ho fa') : 'Oberta a tothom'), arr ? 'Ve ' + deDia(arr) : t.tipus === 'puntual' ? (t.limit ? perLabel(t, per) : '') : perLabel(t, per)].filter(Boolean).map(esc).join(' · ')}</div></span>
    <span class="r">${s.done ? `<span class="tape t-ok">Feta</span>` : grup === 'tard' ? '<span class="tape t-red">Tard</span>' : ['Alta', 'Urgent'].includes(t.urgencia) ? `<span class="tape ${URG_T[t.urgencia]}">${esc(t.urgencia)}</span>` : arr ? '<span class="tape t-red">Endarrerida</span>' : ['Alta', 'Urgent'].includes(t.urgencia) ? `<span class="tape ${URG_T[t.urgencia]}">${esc(t.urgencia)}</span>` : s.n ? '<span class="tape t-info">A mitges</span>' : ''}</span></a>`).join('')}</div>`;
}
const areaSel = (k, cur) => !carps().length ? '' : `<select data-tkf="${k}" aria-label="Carpeta"><option value="">Totes les carpetes</option>${carps().map(a => `<option ${cur === a ? 'selected' : ''}>${esc(a)}</option>`).join('')}</select>`;

/* Carpetes: cada tasca del rocòdrom viu en una */
const carpSlug = a => slug(a);
function carpetesHTML() {
  const ara = feinaActual();
  return `<div class="carps">${carps().map(a => {
    const x = ara.filter(y => carpDe(y.t) === a), p = x.filter(y => !y.s.done), tard = p.filter(y => y.grup === 'tard').length, avui = p.filter(y => y.grup === 'avui').length;
    return `<a class="carp" href="#carpeta-${carpSlug(a)}" style="--c:${areaCol(a)}"><span class="cf">${carpIco(a) === 'folder' ? '' : ic(carpIco(a))}</span><span><b>${esc(a)}</b><small>${p.length ? [tard ? `<em>${tard} tard</em>` : '', avui ? `${avui} per avui` : '', pl(p.length, 'pendent', 'pendents')].filter(Boolean).join(' · ') : x.length ? 'Tot fet' : 'Cap tasca'}</small></span></a>`;
  }).join('')}${isAdmin() ? `<button class="carp nova" data-act="new-carp"><span class="cf">${ic('plus')}</span><span><b>Nova carpeta</b></span></button>` : ''}</div>`;
}
VIEWS.carpeta = () => {
  const a = carps().find(x => carpSlug(x) === state.param);
  if (!a) return `${back('tasques', 'Totes les carpetes')}${emptyBox('Carpeta no trobada', "Potser s'ha esborrat o ha canviat de nom.")}`;
  state.tk.area = a;
  return VIEWS.tasques();
};
const ICONS = ['folder', 'check', 'star', 'user', 'cal', 'box', 'tag', 'truck', 'receipt', 'wrench', 'alert', 'chart', 'home', 'phone', 'camera', 'msg'];
/* Tria de color: mostres i un color lliure */
function colorPick(name, cur, list) {
  const own = !list.some(c => c.toLowerCase() === String(cur).toLowerCase());
  return `<div class="cols">${list.map((c, i) => `<label><input type="radio" name="${name}" value="${c}" ${c.toLowerCase() === String(cur).toLowerCase() ? 'checked' : ''} aria-label="Color ${i + 1}"><span style="--c:${c};--t:${sobre(c)}">${ic('check')}</span></label>`).join('')}<label class="lliure ${own ? 'on' : ''}" style="--c:${esc(cur)}"><input type="color" data-own="${name}" value="${esc(cur)}"><span></span>Un altre</label></div>`;
}
const ckColors = () => { const o = { ...(db.config.carpCols || {}) }; carps().forEach(x => { o[cKey(x)] = areaCol(x); }); return o; };
const desaCarps = l => setCfg(esp() === 'm' ? 'carpM' : 'arees', l);
function formCarpeta(a) {
  const col = a ? areaCol(a) : CARP_COLS[carps().length % CARP_COLS.length], ico = a ? carpIco(a) : 'folder';
  openForm({
    title: a ? 'Editar carpeta' : 'Nova carpeta', values: { nom: a || '' },
    fields: [{ k: 'nom', l: 'Nom', req: true, ph: esp() === 'm' ? 'Ex.: Electricitat' : 'Ex.: Extraescolars' }],
    bottom: `<div class="field"><span class="flabel">Color</span>${colorPick('carpCol', col, CARP_COLS)}</div>
      <div class="field"><span class="flabel">Icona</span><div class="cols icos">${ICONS.map((k, i) => `<label><input type="radio" name="carpIco" value="${k}" ${k === ico ? 'checked' : ''} aria-label="Icona ${i + 1}"><span>${ic(k)}</span></label>`).join('')}</div></div>
      ${a && (esp() === 'm' || carps().length > 1) ? `<div class="field"><button type="button" class="btn danger sm" id="delCarp">${ic('trash')}Esborrar carpeta</button></div>` : ''}`,
    onMount: () => $('#delCarp')?.addEventListener('click', () => { modal.close(); esborraCarpeta(a); }),
    onSave: v => {
      const nom = v.nom.replace(/\s+/g, ' ');
      if (slug(nom) === 'x') { toast('El nom ha de tenir alguna lletra o número'); return false; }
      if ([...carps(), MANT].some(x => x !== a && slug(x) === slug(nom))) { toast(`El nom «${nom}» ja està agafat`); return false; }
      const cols = ckColors(), icos = { ...(db.config.carpIco || {}) }, l = carps();
      if (a) { delete cols[cKey(a)]; delete icos[cKey(a)]; }
      cols[cKey(nom)] = triaCol('carpCol') || col; icos[cKey(nom)] = $('input[name="carpIco"]:checked')?.value || 'folder';
      desaCarps(a ? l.map(x => x === a ? nom : x) : [...l, nom]); setCfg('carpCols', cols); setCfg('carpIco', icos);
      if (a && a !== nom) mouCarpeta(a, nom);
      if (state.view === 'carpeta') { history.replaceState(null, '', '#carpeta-' + carpSlug(nom)); route(); }
      else if (!a && state.view === 'tasques') go('carpeta-' + carpSlug(nom)); else render();
      toast(a ? 'Carpeta desada' : 'Carpeta creada');
    }
  });
}
const triaCol = name => { const o = $(`[data-own="${name}"]`); return o?.closest('.on') ? o.value : $(`input[name="${name}"]:checked`)?.value; };
document.addEventListener('input', e => {
  const t = e.target;
  if (t.dataset?.own) { const l = t.closest('label'); l.classList.add('on'); l.style.setProperty('--c', t.value); $$(`input[name="${t.dataset.own}"]`).forEach(x => { x.checked = false; }); }
  else if (t.type === 'radio' && t.closest('.cols')) t.closest('.cols').querySelector('.lliure')?.classList.remove('on');
});
/* Passa tot el que hi ha en una carpeta a una altra (tasques, despeses i proveïdors) */
function mouCarpeta(a, b) {
  if (esp() === 'm') { db.tasques.filter(t => areaOf(t) === MANT && t.sub === a).forEach(t => { t.sub = b; put('tasques', t); }); return; }
  ['tasques', 'despeses'].forEach(c => db[c].filter(x => x.area === a).forEach(x => { x.area = b; put(c, x); }));
  db.proveidors.filter(p => (p.arees || []).includes(a)).forEach(p => { p.arees = [...new Set(p.arees.map(x => x === a ? b : x))]; put('proveidors', p); });
}
function esborraCarpeta(a) {
  const n = esp() === 'm' ? tks().filter(t => t.sub === a).length : db.tasques.filter(t => t.area === a).length + db.despeses.filter(d => d.area === a).length + db.proveidors.filter(p => (p.arees || []).includes(a)).length;
  openForm({
    title: `Esborrar «${a}»`, saveLabel: 'Esborrar carpeta',
    fields: n ? [{ k: 'dest', l: 'On passem el que hi ha a dins?', t: 'select', opts: () => [...(esp() === 'm' ? [['', '— Sense carpeta —']] : []), ...carps().filter(x => x !== a)], hint: `No es perd res: ${n === 1 ? '1 element canvia' : n + ' elements canvien'} de carpeta${esp() === 'm' ? '' : ' (tasques, despeses i proveïdors)'}.` }] : [],
    top: n ? '' : '<p style="margin:0">La carpeta és buida.</p>',
    onSave: v => {
      const sn = snapshot();
      if (n) mouCarpeta(a, v.dest);
      setCfg('carpCols', ckColors()); desaCarps(carps().filter(x => x !== a));
      if (state.view !== 'personalitza') go('tasques'); undoable('Carpeta esborrada', sn);
    }
  });
}

VIEWS.tasques = () => {
  const q = qOf(), f = state.tk, adm = isAdmin();
  if (!adm && (f.seg === 'rutines' || f.seg === 'plantilles')) f.seg = 'pendents';
  const ok = t => !esResp(t) && hit(q, t.titol, t.zona, t.notes, t.area, ...(t.passos || []).map(p => p.tx)) && (!f.area || carpDe(t) === f.area);
  const all = feinaActual().filter(x => ok(x.t) && (!f.meves || x.s.qui === me()));
  const pend = all.filter(x => !x.s.done);
  const rut = tks().filter(t => t.tipus === 'rutina' && ok(t)), pla = tks().filter(t => t.tipus === 'plantilla' && ok(t));
  const segB = (k, l, n) => `<button class="${f.seg === k ? 'on' : ''}" data-act="tk-seg" data-v="${k}">${l}${n == null ? '' : `<span class="n">${n}</span>`}</button>`;
  const nou = { rutines: ['rutina', 'Rutina'], plantilles: ['plantilla', 'Plantilla'] }[f.seg] || ['puntual', 'Tasca'];
  let body;
  if (f.seg === 'fetes') {
    const past = [];
    tks().filter(t => ok(t) && t.tipus !== 'plantilla').forEach(t => {
      const pers = [...new Set(db.registres.filter(r => r.tascaId === t.id).map(r => r.periode))];
      pers.forEach(per => { const s = estatTasca(t, per); if (s.done && (!f.meves || Object.values(s.fet).some(x => x.v && x.per === me()))) past.push({ t, per, s }); });
    });
    past.sort((a, b) => b.s.darrer.localeCompare(a.s.darrer));
    body = taskRows(past.slice(0, 60), emptyBox('Encara no hi ha res fet', 'Aquí sortirà tot el que es vagi completant.'));
  } else if (f.seg === 'rutines') {
    body = rut.length ? `<div class="rows">${rut.map(t => `<a class="row tk" href="#tasca-${t.id}" style="${t.activa === false ? 'opacity:.6' : ''}"><span class="tk-n">${ic('refresh')}</span><span><span class="t">${esc(t.titol)}</span><div class="m">${[areaOf(t), t.freq === 'Cada dia' && (t.dies || []).length && t.dies.length < 7 ? DIES.filter(d => t.dies.includes(d[0])).map(d => d[1]).join(', ') : t.freq, pl(passosDe(t).length, 'punt', 'punts'), t.assignat ? 'Per a ' + t.assignat : (esResp(t) ? (quiFa(t) ? 'Ho fa ' + quiFa(t).nom : 'Encara no sabem qui ho fa') : 'Oberta a tothom')].map(esc).join(' · ')}</div></span><span class="r">${t.activa === false ? '<span class="tape">Aturada</span>' : ''}</span></a>`).join('')}</div>`
      : emptyBox('Cap rutina', 'Llistes que es reinicien soles cada dia, setmana o mes. Ex.: obrir, tancar, revisar cordes.', `<button class="btn or" data-act="new-tk" data-v="rutina">${ic('plus')}Rutina</button>`);
  } else if (f.seg === 'plantilles') {
    body = pla.length ? `<div class="projs">${pla.map(t => `<div class="tpl"><h3>${esc(t.titol)}</h3><p class="small muted">${esc(areaOf(t))} · ${pl(passosDe(t).length, 'punt', 'punts')}</p><ul>${passosDe(t).slice(0, 4).map(p => `<li>${esc(p.tx)}</li>`).join('')}${passosDe(t).length > 4 ? `<li class="muted">i ${passosDe(t).length - 4} més</li>` : ''}</ul><div class="big-actions" style="margin:auto 0 0">${btn('tk-use', 'Activar', 'or', 'play', `data-id="${t.id}"`)}<button class="ibtn" data-act="edit-tk" data-id="${t.id}" aria-label="Editar">${ic('edit')}</button><button class="ibtn del" data-act="del-tk" data-id="${t.id}" aria-label="Esborrar">${ic('trash')}</button></div></div>`).join('')}</div>`
      : emptyBox('Cap plantilla', "Llistes preparades que actives quan cal. Ex.: visita d'escola o competició.", `<button class="btn or" data-act="new-tk" data-v="plantilla">${ic('plus')}Plantilla</button>`);
  } else {
    body = GRUPS.map(([k, l]) => { const g = pend.filter(x => x.grup === k); return g.length ? `<section class="sec tk-g"><h2>${l}</h2>${taskRows(g)}</section>` : ''; }).join('')
      || emptyBox('Tot fet!', q || f.area || f.meves ? 'No hi ha res pendent amb aquests filtres.' : 'No hi ha cap tasca pendent ara mateix.');
  }
  const carp = state.view === 'carpeta', arrel = !carp && (esp() === 'r' || isAdmin());
  if (arrel && f.seg === 'pendents' && !q) body = `${carpetesHTML()}<h2 style="margin:28px 0 0">Tot el que està pendent</h2>${body}`;
  return `${carp ? `${back('tasques', 'Totes les carpetes')}${ph(`<span class="cf" style="--c:${areaCol(f.area)}">${ic(carpIco(f.area))}</span>${esc(f.area)}`, pl(pend.length, 'tasca pendent', 'tasques pendents'), adm ? `${btn('edit-carp', 'Editar carpeta', 'line', 'edit')}<button class="btn or keep" data-act="new-tk" data-v="${nou[0]}">${ic('plus')}${nou[1]}</button>` : '')}` : ph(nomV('tasques', 'Tasques'), esp() === 'm' ? 'La teva feina de manteniment. Els monitors no la veuen.' : adm ? 'Rutines, encàrrecs i checklists de tot l\'equip.' : 'Marca cada punt quan el facis. Queda apuntat qui i quan.', adm ? `${esp() === 'r' ? `<a class="btn line" href="#responsables">${ic('user')}Responsables</a>` : ''}<a class="btn line" href="#calendari">${ic('cal')}Calendari</a>${btn('go', 'Control', 'line', 'chart', 'data-h="control"')}<button class="btn or keep" data-act="new-tk" data-v="${nou[0]}">${ic('plus')}${nou[1]}</button>` : '')}
    <div class="seg">${segB('pendents', 'Pendents', pend.length)}${segB('fetes', 'Fetes')}${adm ? segB('rutines', 'Rutines', rut.length) + segB('plantilles', 'Plantilles', pla.length) : ''}</div>
    <div class="toolbar">${searchBox('Cerca tasca, zona, punt…')}${['pendents', 'fetes'].includes(f.seg) ? `<button class="chip ${f.meves ? 'on' : ''}" data-act="tk-meves">${f.seg === 'fetes' ? 'Fetes per mi' : 'Per a mi'}</button>` : ''}</div>
    ${body}`;
};
VIEWS.tasca = () => {
  const [id, ...rest] = state.param.split('-'), t = TK(id);
  if (!t || (!isAdmin() && !delEsp(t))) return `${back('tasques', 'Tasques')}${emptyBox('Tasca no trobada', "Potser s'ha esborrat.")}`;
  const ara = perKey(t), per = rest.join('-') || ara, s = estatTasca(t, per), obert = (per === ara || per === arrossegada(t)) && t.activa !== false, unic = !(t.passos || []).length;
  const ant = t.tipus === 'rutina' ? periodes(t.freq, t.freq === 'Cada dia' ? 14 : 6).filter(d => toca(t, d) && existia(t, d)).map(d => perKey(t, d)).reverse() : [];
  return `${esResp(t) ? back('responsables', 'Responsables') : !carpDe(t) ? back('tasques', 'Tasques') : back('carpeta-' + carpSlug(carpDe(t)), esc(carpDe(t)))}
    <div class="inc-head">${carpDe(t) ? `<span class="tape t-ink">${esc(carpDe(t))}</span>` : ''}<span class="tape">${esc(t.tipus === 'rutina' ? freqTxt(t) : t.limit ? 'Puntual' : 'Tasca general')}</span>${t.tipus === 'puntual' && rutinaDe(t.id) ? `<a class="tape t-info" href="#tasca-${rutinaDe(t.id).id}">A la rutina «${esc(rutinaDe(t.id).titol)}»</a>` : ''}${per === arrossegada(t) ? '<span class="tape t-red">Endarrerida</span>' : ''}${t.zona ? `<span class="tape">${esc(t.zona)}</span>` : ''}${['Alta', 'Urgent'].includes(t.urgencia) ? `<span class="tape ${URG_T[t.urgencia]}">${esc(t.urgencia)}</span>` : ''}${t.activa === false ? '<span class="tape t-warn">Aturada</span>' : ''}</div>
    ${ph(esc(t.titol), `${esc(perLabel(t, per))} · ${s.qui ? `Per a <b>${esc(s.qui)}</b>` : esp() === 'm' ? 'Sense assignar' : (esResp(t) ? (quiFa(t) ? 'Ho fa ' + quiFa(t).nom : 'Encara no sabem qui ho fa') : 'Oberta a tothom')}`, isAdmin() ? `<button class="btn line keep" data-act="edit-tk" data-id="${t.id}">${ic('edit')}Editar</button>` : '')}
    <div class="cols-2"><div>
      ${t.notes ? `<p style="white-space:pre-wrap;margin-top:0">${esc(t.notes)}</p>` : ''}${esResp(t) && isAdmin() ? quiFaHTML(t) : ''}
      <div class="tk-prog"><b>${s.done ? 'Tot fet' : `${s.n} de ${s.tot}`}</b><div class="progress"><div style="width:${(s.n / s.tot * 100).toFixed(1)}%"></div></div></div>
      <div class="chk">${passosDe(t).map(p => { const f = s.fet[p.id], on = !!f?.v; return `<button class="${on ? 'on' : ''}" role="checkbox" aria-checked="${on}" data-act="tk-check" data-id="${t.id}" data-p="${esc(p.id)}" data-per="${esc(per)}" ${obert ? '' : 'disabled'}><span class="bx">${ic('check')}</span><span><span class="tx">${esc(unic ? 'Marcar com a feta' : p.tx)}</span>${on ? `<small>${esc(f.per)} · ${ago(f.t)}</small>` : ''}</span></button>`; }).join('')}</div>
      ${obert ? `<div class="big-actions">${!t.assignat && !s.done ? (s.qui === me() ? btn('tk-take', 'Deixar-la oberta', 'line', 'x', `data-id="${t.id}" data-v=""`) : btn('tk-take', "M'hi poso jo", 'ink', 'user', `data-id="${t.id}" data-v="1"`)) : ''}${btn('tk-note', 'Afegir nota', 'line', 'msg', `data-id="${t.id}"`)}${isAdmin() && t.tipus === 'puntual' && !s.done ? btn('tk-assigna', t.limit ? 'Canviar dia o persona' : 'Assignar dia i persona', 'line', 'cal', `data-id="${t.id}"`) : ''}${btn('new-inc', 'Avisar incidència', 'line', 'alert')}</div>` : per !== ara ? `<p class="small muted">${per > ara ? 'Encara no toca: es podrà marcar quan arribi el dia.' : 'Aquest període ja està tancat: només es pot consultar.'}</p>` : ''}
    </div><section>
      <h2>Notes</h2>${s.notes.length ? `<ul class="timeline">${s.notes.map(n => `<li><div class="w"><b>${esc(n.per)}</b> · ${ago(n.t)}</div><div class="tx">${esc(n.tx)}</div></li>`).join('')}</ul>` : '<p class="muted small">Cap nota. Serveix per dir què ha faltat o què has trobat.</p>'}
      ${ant.length ? `<h2 style="margin-top:26px">Historial</h2>` + `<div class="hist">${ant.map(k => { const x = estatTasca(t, k); return `<a href="#tasca-${t.id}${k === ara ? '' : '-' + k}" class="${k === per ? 'cur' : ''}"><span>${esc(perLabel(t, k))}</span><span class="tape ${x.done ? 't-ok' : k === ara ? '' : x.n ? 't-warn' : 't-bad'}">${x.done ? 'Feta' : `${x.n}/${x.tot}`}</span></a>`; }).join('')}</div>` : ''}
      ${isAdmin() ? `<p style="margin-top:22px">${t.tipus === 'rutina' ? `<button class="btn line sm" data-act="tk-stop" data-id="${t.id}">${t.activa === false ? 'Tornar a activar' : 'Aturar la rutina'}</button> ` : ''}<button class="btn danger sm" data-act="del-tk" data-id="${t.id}">${ic('trash')}Esborrar</button></p>` : ''}
    </section></div>`;
};

/* ---------- CALENDARI ---------- */
/* «Avui a les 10:00», «Dm 30/12, durant el dia»… */
function diaHora(t) {
  if (!t.limit) return '';
  const d = parseYmd(t.limit), dd = days(today(), t.limit);
  const dia = dd === 0 ? 'Avui' : dd === 1 ? 'Demà' : `${DIES_L[d.getDay()].slice(0, 2)} ${d.getDate()}/${d.getMonth() + 1}`;
  return t.hora ? `${dia} a les ${t.hora}` : `${dia}, durant el dia`;
}
function formAssigna(id) {
  const t = TK(id); if (!t) return;
  openForm({
    title: 'Assignar tasca', saveLabel: 'Assignar',
    top: `<p class="muted" style="margin-top:0">${esc(t.titol)}</p>`,
    values: { assignat: t.assignat || '', limit: t.limit || today(), hora: t.hora || '' },
    fields: [
      { k: 'assignat', l: 'Per a qui?', t: 'select', opts: () => [['', "Tot l'equip"], ...team().map(n => [n, n === me() ? `${n} (jo)` : n])] },
      { k: 'limit', l: 'Quin dia?', t: 'date', half: true, req: true },
      { k: 'hora', l: 'Hora', t: 'time', half: true, hint: 'Opcional. Sense hora, es fa durant el dia.' }
    ],
    onSave: v => { put('tasques', { ...t, ...v }); render(); toast(v.assignat ? `Assignada a ${v.assignat}` : 'Desat'); }
  });
}
const DIES_L = { 1: 'Dilluns', 2: 'Dimarts', 3: 'Dimecres', 4: 'Dijous', 5: 'Divendres', 6: 'Dissabte', 0: 'Diumenge' };
function feinaDia(d) {
  const k = ymd(d), last = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate(), f = state.tk;
  const ts = tks().filter(t => (!f.area || carpDe(t) === f.area) && (t.tipus === 'puntual' ? t.limit === k
    : t.tipus === 'rutina' && t.activa !== false && existia(t, d) && enRang(t, d) && (t.freq === 'Cada setmana' ? ((t.diesSet || []).length ? t.diesSet.includes(d.getDay()) : d.getDay() === (t.diaSet ?? 1)) : t.freq === 'Cada mes' ? d.getDate() === Math.min(t.diaMes || 1, last) : toca(t, d))))
    .map(t => { const per = perKey(t, d), s = estatTasca(t, per); return { t, per, s, grup: t.tipus === 'puntual' && k < today() ? 'tard' : '' }; }).filter(x => !f.meves || x.s.qui === me());
  const inc = esp() === 'm' ? db.incidencies.filter(i => i.prevista === k && (!f.meves || i.assignat === me())) : [];
  return { dia: ts.filter(x => x.t.tipus === 'rutina' && x.t.freq === 'Cada dia'), altres: ts.filter(x => x.t.tipus !== 'rutina' || x.t.freq !== 'Cada dia'), inc };
}
VIEWS.calendari = () => {
  const c = state.cal, f = state.tk, [y, m] = c.m.split('-').map(Number), av = today(), man = esp() === 'm';
  const ini = monday(new Date(y, m - 1, 1)), fi = new Date(y, m, 0), n = Math.ceil((Math.round((fi - ini) / 864e5) + 1) / 7) * 7;
  const col = tCol;
  const cells = [...Array(n)].map((_, i) => {
    const d = addDays(ini, i), k = ymd(d), x = feinaDia(d), past = k < av;
    const ev = [...x.inc.map(i2 => ({ tx: i2.titol, c: 'var(--bad)', done: i2.estat === 'Feta', late: past })), ...x.altres.map(a => ({ tx: a.t.titol, c: col(a.t), done: a.s.done, late: past && a.t.tipus === 'puntual' }))];
    const rd = x.dia.filter(a => a.s.done).length;
    const ar = `${DIES_L[d.getDay()]} ${d.getDate()}: ${pl(ev.length, 'tasca', 'tasques')}${x.dia.length ? `, ${rd} de ${x.dia.length} rutines diàries fetes` : ''}`;
    return `<button class="cd ${d.getMonth() !== m - 1 ? 'out' : ''} ${k === av ? 'avui' : ''} ${k === c.d ? 'sel' : ''}" data-act="cal-d" data-d="${k}" aria-label="${ar}" aria-pressed="${k === c.d}">
      <span class="dn">${d.getDate()}</span>
      ${ev.slice(0, 3).map(e => `<span class="ev ${e.done ? 'done' : e.late ? 'late' : ''}" style="--c:${e.c}">${esc(e.tx)}</span>`).join('')}${ev.length > 3 ? `<span class="mes">i ${ev.length - 3} més</span>` : ''}
      ${x.dia.length ? `<span class="rt ${past || k === av ? rd === x.dia.length ? 'ok' : past ? 'no' : '' : ''}">${past || k === av ? `${rd}/${x.dia.length}` : x.dia.length}<i> ${x.dia.length === 1 ? 'rutina' : 'rutines'}</i></span>` : ''}</button>`;
  }).join('');
  const sd = parseYmd(c.d), x = feinaDia(sd), sense = tks().filter(t => t.tipus === 'puntual' && !t.limit && (!f.area || carpDe(t) === f.area)).map(t => ({ t, per: 'u', s: estatTasca(t, 'u'), grup: '' })).filter(a => !a.s.done && (!f.meves || a.s.qui === me()));
  const buit = !x.dia.length && !x.altres.length && !x.inc.length;
  return `${ph(nomV('calendari', 'Calendari'), man ? 'La teva feina de manteniment, dia a dia.' : 'Les tasques del rocòdrom, dia a dia.', isAdmin() ? `<button class="btn or keep" data-act="new-tk" data-d="${c.d}">${ic('plus')}Tasca</button>` : '')}
    <div class="cal-bar"><div class="period"><button class="ibtn" data-act="cal-m" data-v="-1" aria-label="Mes anterior">${ic('back')}</button><div class="label">${MONTHS_LONG[m - 1]} ${y}</div><button class="ibtn" data-act="cal-m" data-v="1" aria-label="Mes següent">${ic('next')}</button>${btn('cal-m', 'Avui', 'line sm', '', 'data-v="0"')}</div>
      <div class="toolbar">${areaSel('area', f.area)}<button class="chip ${f.meves ? 'on' : ''}" data-act="tk-meves">Per a mi</button></div></div>
    <div class="cal-w"><div class="cal"><div class="cal-h">${DIES.map(d => `<span>${d[1]}</span>`).join('')}</div><div class="cal-g">${cells}</div>
      ${man ? `<p class="cal-l">${carps().map(a => `<span style="--c:${areaCol(a)}">${esc(a)}</span>`).join('')}<span style="--c:var(--ink)">${carps().length ? 'Sense carpeta' : 'Tasca'}</span><span style="--c:var(--bad)">Data límit d'una incidència</span></p>` : `<p class="cal-l">${areesR().map(a => `<span style="--c:${areaCol(a)}">${esc(a)}</span>`).join('')}</p>`}</div>
    <section class="cal-day"><h2>${c.d === av ? 'Avui, ' : ''}${DIES_L[sd.getDay()].toLowerCase()} ${sd.getDate()}</h2>
      ${buit ? `<p class="muted">No hi ha res previst.</p>` : ''}
      ${x.inc.length ? incRows(x.inc) : ''}${taskRows(x.altres)}
      ${x.dia.length ? `<h3>Rutines diàries</h3>${taskRows(x.dia)}` : ''}
      ${isAdmin() ? `<p><button class="btn line" data-act="new-tk" data-d="${c.d}">${ic('plus')}Tasca per a aquest dia</button></p>` : ''}
      ${sense.length ? `<h3>Pendents sense data</h3>${taskRows(sense)}` : ''}</section></div>`;
};

/* ---------- INICI DEL ROCÒDROM ---------- */
function proxHTML(n) {
  const out = [], man = esp() === 'm';
  for (let i = 1; i <= n; i++) {
    const d = addDays(new Date(), i), x = feinaDia(d);
    x.inc.filter(q => q.estat !== 'Feta').forEach(q => out.push([d, 'incidencia-' + q.id, q.titol, 'var(--bad)', ['Incidència', q.zona]]));
    x.altres.filter(q => !q.s.done).forEach(q => out.push([d, 'tasca-' + q.t.id + (q.per === 'u' || q.per === perKey(q.t) ? '' : '-' + q.per), q.t.titol, tCol(q.t), [carpDe(q.t) || 'Tasca', q.t.zona, q.s.qui && q.s.qui !== me() ? q.s.qui : '']]));
  }
  return out.length ? `<div class="prox">${out.slice(0, 8).map(([d, h, t, c, m]) => `<a href="#${h}"><span class="pd"><b>${d.getDate()}</b>${DIES.find(q => q[0] === d.getDay())[1]}</span><span><span class="t">${esc(t)}</span><small><i style="--c:${c}"></i>${m.filter(Boolean).map(esc).join(' · ')}</small></span></a>`).join('')}</div>` : '<p class="muted">No hi ha res amb data aquests dies.</p>';
}
function iniciR(hello, qb) {
  const open = sortInc(openInc()), adm = isAdmin();
  const al = []; lastAlerts = al;
  if (adm) {
    const tard = pendentsAra().filter(x => x.grup === 'tard'), perd = rutinesPerdudes(), rev = dsp().filter(d => d.revisada === false), pend = dsp().filter(d => !d.pagat);
    if (tard.length) al.push({ lvl: 'bad', t: pl(tard.length, 'tasca endarrerida', 'tasques endarrerides'), x: tard.slice(0, 2).map(x => esc(x.t.titol)).join(' · '), h: 'control' });
    if (perd.length) al.push({ lvl: 'warn', t: `Ahir ${perd.length === 1 ? 'va quedar 1 rutina' : `van quedar ${perd.length} rutines`} sense acabar`, x: perd.slice(0, 3).map(t => esc(t.titol)).join(' · '), h: 'control' });
    if (rev.length) al.push({ lvl: 'warn', t: `${pl(rev.length, 'factura', 'factures')} de l'equip per revisar`, x: 'Comprova les dades i desa-les.', h: 'despeses', f: { estat: 'revisar' } });
    if (pend.length) al.push({ lvl: 'warn', t: `${eur(sum(pend, d => d.total))} pendents de pagar`, x: pl(pend.length, 'factura', 'factures'), h: 'despeses', f: { estat: 'pendent' } });
  }
  const mine = open.filter(i => i.assignat === me());
  const dia = feinaActual().filter(x => x.grup === 'avui' || x.grup === 'tard'), fetes = dia.filter(x => x.s.done).length;
  const quick = adm ? `${qb('new-tk', 'check', 'Nova tasca', true)}${qb('go', 'cal', 'Calendari', false, 'calendari')}${qb('go', 'chart', 'Control', false, 'control')}${qb('new-inc', 'alert', 'Avisar avaria')}`
    : `${qb('new-inc', 'alert', 'Avisar avaria', true)}${qb('go', 'cal', 'Calendari', false, 'calendari')}${qb('new-despesa', 'receipt', 'Pujar factura')}`;
  const h = new Date().getHours(), salut = (h < 14 ? 'Bon dia' : h < 21 ? 'Bona tarda' : 'Bona nit') + ', ' + esc((me() || '').split(' ')[0]);
  const pendP = adm ? db.despeses.filter(d => !d.pagat) : [];
  return `${capInici(salut)}
    ${franjaAvaria(open)}
    <div class="xifres">
      <a href="#tasques" class="xf"><b>${fetes}/${dia.length}</b><span>tasques fetes avui</span></a>
      <a href="#incidencies" class="xf"><b>${open.length}</b><span>${open.length === 1 ? 'avaria oberta' : 'avaries obertes'}</span></a>
      ${adm ? `<a href="#despeses" class="xf" data-tsp="m" data-v="despeses"><b>${eur0(sum(pendP, d => d.total))}</b><span>per pagar</span></a>` : `<a href="#calendari" class="xf"><b>${feinaActual().filter(x => x.grup !== 'avui' && x.grup !== 'tard' && !x.s.done).length}</b><span>pròximes</span></a>`}
    </div>
    ${avuiHTML() || `<section class="sec">${emptyBox("No hi ha tasques per avui", adm ? 'Crea rutines com obrir, tancar o netejar i sortiran aquí cada dia.' : 'Quan n\'hi hagi, sortiran aquí.', adm ? `<button class="btn or" data-act="new-tk" data-v="rutina">${ic('plus')}Rutina</button>` : '')}</section>`}
    <div class="cols-2"><section class="sec"><div class="sec-h"><h2>Pròxims dies</h2><a href="#calendari">Calendari</a></div>
      ${proxHTML(7)}</section>
    ${adm ? `<section class="sec"><h2>Per revisar</h2>${alertsHTML(al)}</section>` : `<section class="sec"><div class="sec-h"><h2>${mine.length ? 'Avaries per a tu' : 'Altres avaries'}</h2><a href="#incidencies">Totes</a></div>${mine.length ? incRows(mine) : open.length > 1 ? incRows(open.slice(1, 5)) : '<p class="muted">Cap altra avaria oberta.</p>'}</section>`}</div>`;
}

/* ---------- CONTROL (responsable) ---------- */
VIEWS.control = () => {
  const ara = feinaActual(), avui = ara.filter(x => x.grup === 'avui' || x.grup === 'tard'), tard = ara.filter(x => x.grup === 'tard' && !x.s.done), perd = rutinesPerdudes();
  const wk = ymd(monday(new Date()));
  const quiF = state.tk.qui;
  const regs = db.registres.filter(r => TK(r.tascaId) && delEsp(TK(r.tascaId)));
  const act = regs.map(r => { const ks = Object.values(r.fet || {}).filter(x => x.v); return ks.length && TK(r.tascaId) ? { r, n: ks.length, t: ks.map(x => x.t).sort().pop() } : null; }).filter(Boolean).filter(x => !quiF || x.r.per === quiF).sort((a, b) => b.t.localeCompare(a.t));
  const quis = [...new Set(regs.map(r => r.per))].sort((a, b) => a.localeCompare(b, 'ca'));
  const grid = (freq, n, titol) => {
    const ts = tks().filter(t => t.tipus === 'rutina' && t.freq === freq && t.activa !== false); if (!ts.length) return '';
    const ds = periodes(freq, n).reverse();
    return `<section class="sec"><h2>${titol}</h2><div class="tbl scroll"><table class="matrix ctl"><thead><tr><th>Rutina</th>${ds.map((d, i) => `<th class="${i === 0 ? 'now' : ''}">${freq === 'Cada mes' ? MONTHS[d.getMonth()] : freq === 'Cada setmana' ? `${d.getDate()}/${d.getMonth() + 1}` : `${DIES.find(x => x[0] === d.getDay())[1]} ${d.getDate()}`}</th>`).join('')}</tr></thead>
      <tbody>${ts.map(t => `<tr><td><a href="#tasca-${t.id}">${esc(t.titol)}</a><div class="s">${esc(areaOf(t))}</div></td>${ds.map((d, i) => {
        if (!toca(t, d) || !existia(t, d)) return '<td class="none">·</td>';
        const k = perKey(t, d), s = estatTasca(t, k), last = i === 0;
        return `<td><a class="cel ${s.done ? 'ok' : last ? 'ara' : s.n ? 'mig' : 'no'}" href="#tasca-${t.id}${last ? '' : '-' + k}" title="${esc(perLabel(t, k))}: ${s.n} de ${s.tot}">${s.done ? ic('check') : `${s.n}/${s.tot}`}</a></td>`; }).join('')}</tr>`).join('')}</tbody></table></div></section>`;
  };
  const has = tks().some(t => t.tipus !== 'plantilla');
  return `${back('tasques', 'Tasques')}${ph(nomV('control', 'Control'), "Què s'ha fet, què falta i qui ho ha fet.")}
    <div class="stats">${stat('Fetes avui', `${avui.filter(x => x.s.done).length} de ${avui.length}`, 'tasques que tocaven avui', true, 'check')}${stat('Endarrerides', tard.length, 'puntuals fora de termini', false, 'alert')}${stat('Ahir sense acabar', perd.length, 'rutines diàries', false, 'refresh')}${stat('Aquesta setmana', regs.reduce((n, r) => n + Object.values(r.fet || {}).filter(x => x.v && ymd(new Date(x.t)) >= wk).length, 0), 'punts marcats', false, 'chart')}</div>
    ${!has ? `<section class="sec">${emptyBox('Encara no hi ha tasques', 'Crea la primera rutina o tasca i aquí en veuràs el seguiment.', `<button class="btn or" data-act="new-tk" data-v="rutina">${ic('plus')}Rutina</button>`)}</section>` : ''}
    ${tard.length ? `<section class="sec"><h2>Endarrerides</h2>${taskRows(tard)}</section>` : ''}
    ${grid('Cada dia', 7, 'Rutines diàries')}${grid('Cada setmana', 4, 'Rutines setmanals')}${grid('Cada mes', 4, 'Rutines mensuals')}
    ${has ? `<section class="sec"><div class="sec-h"><h2>Qui ha fet què</h2><select class="sel" data-tkf="qui" aria-label="Persona"><option value="">Tot l'equip</option>${quis.map(x => `<option ${quiF === x ? 'selected' : ''}>${esc(x)}</option>`).join('')}</select></div>
      ${act.length ? `<div class="rows">${act.slice(0, 20).map(({ r, n, t }) => { const k = TK(r.tascaId); return `<a class="row" href="#tasca-${k.id}${r.periode === perKey(k) ? '' : '-' + r.periode}"><span class="avatar sm">${esc(initials(r.per))}</span><span><span class="t">${esc(k.titol)}</span><div class="m">${esc(r.per)} · ${(k.passos || []).length ? pl(n, 'punt', 'punts') + ' de ' + k.passos.length : 'feta'}</div></span><span class="r small muted">${ago(t)}</span></a>`; }).join('')}</div>` : '<p class="muted">Encara no ha marcat res ningú.</p>'}</section>` : ''}`;
};

/* ---------- Formularis de tasques ---------- */
function formTasca(tipus, id, preset = {}) {
  const t = id ? TK(id) : null, src = t || preset; tipus = t?.tipus || tipus;
  const nom = { puntual: 'tasca', rutina: 'rutina', plantilla: 'plantilla' }[tipus];
  const dies = src.dies?.length ? src.dies : DIES.map(d => d[0]);
  const resp = esp() !== 'm' && src.area === RESP;
  openForm({
    title: (t ? 'Editar ' : 'Nova ') + nom + (esp() === 'm' ? ' de manteniment' : resp ? ' de responsables' : ''),
    values: { urgencia: 'Normal', freq: FREQ[0], assignat: esp() === 'm' ? me() : '', ...src, area: src.area || areaDef(), passos: (src.passos || []).filter(p => !p.tid).map(p => p.tx).join('\n') },
    fields: [
      { k: 'titol', l: 'Què cal fer?', req: true, ph: { puntual: 'Ex.: Endreçar el material de préstec', rutina: 'Ex.: Obrir el rocòdrom', plantilla: "Ex.: Visita d'escola" }[tipus] },
      ...(esp() === 'm' ? carps().length ? [{ k: 'sub', l: 'Carpeta', t: 'select', half: true, opts: () => [['', '— Sense carpeta —'], ...carps()] }] : [] : resp ? [] : [{ k: 'area', l: 'Carpeta', t: 'select', half: true, opts: areesR }]),
      ...(resp ? [{ k: 'quiFaId', l: 'Qui ens ho fa?', t: 'select', half: true, opts: quiFaOpts, hint: 'Un proveïdor o un contacte. Els pots afegir a Proveïdors o a Contactes.' }] : []),
      { k: 'zona', l: 'On?', half: true, list: zones, ph: 'Opcional' },
      ...(tipus === 'rutina' ? [{ k: 'freq', l: 'Cada quant?', t: 'radios', opts: () => FREQ.map(f => [f, FREQ_L[f]]) }] : []),
      ...(tipus !== 'plantilla' ? [{ k: 'assignat', l: 'Per a qui?', t: 'select', half: true, opts: () => [['', "Tot l'equip"], ...team().map(n => [n, n === me() ? `${n} (jo)` : n])], hint: "Tot l'equip: la pot agafar qui vulgui." }] : []),
      ...(tipus === 'puntual' ? [{ k: 'limit', l: 'Quin dia?', t: 'date', half: true, hint: 'Opcional. Sense dia, és una tasca general: no surt al calendari i queda a la llista que veu tot l\'equip.' }, { k: 'hora', l: 'Hora', t: 'time', half: true, hint: 'Opcional. Sense hora, es fa durant el dia.' }] : []),
      ...(tipus !== 'plantilla' ? [{ k: 'urgencia', l: 'Prioritat', t: 'radios', opts: () => URG, hint: tipus === 'rutina' ? 'Les tasques es mostren per ordre de prioritat, també les que passen d\'un dia a un altre.' : '' }] : []),
      { k: 'passos', l: tipus === 'rutina' ? 'Altres punts (un per línia)' : 'Checklist (un punt per línia)', t: 'textarea', ph: 'Encendre llums\nRevisar matalassos\nComprovar autoasseguradors', hint: 'Deixa-ho buit si la tasca és una sola cosa.' },
      { k: 'notes', l: 'Explicació', t: 'textarea' }
    ],
    bottom: tipus === 'rutina' ? `${triaGenerals(src)}<div class="field" id="diesW"><span class="flabel">Quins dies s'ha de fer?</span><div class="dies">${DIES.map(([n, l]) => `<label><input type="checkbox" value="${n}" ${dies.includes(n) ? 'checked' : ''}><span>${l}</span></label>`).join('')}</div><div class="hint">Toca fer-la cada un dels dies marcats (tots = cada dia). Per a una feina que es fa un cop el cap de setmana, tria «Un cop per setmana».</div></div>
      <div class="field" id="passaW"><span class="flabel">Si no s'ha fet, passa a…</span><div class="dies">${DIES.map(([n, l]) => `<label><input type="checkbox" value="${n}" ${(src.passaA || []).includes(n) ? 'checked' : ''}><span>${l}</span></label>`).join('')}</div><div class="hint">Si queda pendent, també sortirà aquests dies com a endarrerida, fins que algú la faci o torni a tocar. Cap marcat = no passa.</div></div>
      <div class="field" id="setW"><span class="flabel">Quins dies es pot fer?</span><div class="dies" id="setDies">${DIES.map(([n, l]) => `<label><input type="checkbox" value="${n}" ${(src.diesSet?.length ? src.diesSet : [0, 1, 2, 3, 4, 5, 6]).includes(n) ? 'checked' : ''}><span>${l}</span></label>`).join('')}</div>
        <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:8px"><button type="button" class="btn line sm" data-preset="6,0">Cap de setmana</button><button type="button" class="btn line sm" data-preset="1,2,3,4,5">Entre setmana</button><button type="button" class="btn line sm" data-preset="0,1,2,3,4,5,6">Tota la setmana</button></div>
        <div class="hint">Es fa un sol cop. Surt aquests dies fins que algú la faci; si no es fa, passa a la setmana següent.</div></div>
      <div class="field half" id="desdeW"><label for="tkDesde">Activa des del</label><input type="date" id="tkDesde" value="${esc(src.desde || '')}"><div class="hint">Opcional. Per a feines temporals, com les de Nadal.</div></div>
      <div class="field half" id="finsW"><label for="tkFins">Fins al</label><input type="date" id="tkFins" value="${esc(src.fins || '')}"><div class="hint">Opcional. Després deixa de sortir sola.</div></div>
      <div class="field half" id="mesW"><label for="tkMes">Quin dia surt al calendari?</label><select id="tkMes">${[...Array(31)].map((_, i) => `<option ${i + 1 === (src.diaMes || 1) ? 'selected' : ''}>${i + 1}</option>`).join('')}</select><div class="hint">Es pot fer qualsevol dia del mes.</div></div>` : '',
    onMount: () => {
      $('#f_passos').rows = 6;
      if (tipus !== 'rutina') return;
      const r = $('#f_freq').closest('.field'), w = $('#diesW'), upd = () => { const i = FREQ.indexOf($('input[name="f_freq"]:checked')?.value); w.hidden = i !== 0; $('#passaW').hidden = i !== 0; $('#setW').hidden = i !== 1; $('#mesW').hidden = i !== 2; };
      r.after(w, $('#passaW'), $('#setW'), $('#mesW'), $('#desdeW'), $('#finsW'));
      if ($('#genW')) $('#f_passos').closest('.field').before($('#genW'));
      $$('[data-preset]').forEach(b => b.onclick = () => { const s = b.dataset.preset.split(',').map(Number); $$('#setDies input').forEach(x => x.checked = s.includes(+x.value)); }); r.addEventListener('change', upd); upd();
    },
    onSave: v => {
      const old = new Map((t?.passos || []).filter(p => !p.tid).map(p => [p.tx, p.id])), oldT = new Map((t?.passos || []).filter(p => p.tid).map(p => [p.tid, p.id]));
      const triades = tipus === 'rutina' ? $$('#genW input:checked').map(x => x.value) : [];
      v.passos = [...triades.map(tid => ({ id: oldT.get(tid) || uid(), tid, tx: TK(tid)?.titol || '' })), ...lines(v.passos).map(tx => ({ id: old.get(tx) || uid(), tx }))];
      if (tipus === 'rutina') { v.dies = $$('#diesW input:checked').map(x => +x.value); v.passaA = v.freq === FREQ[0] ? $$('#passaW input:checked').map(x => +x.value).filter(n => !v.dies.includes(n)) : []; v.diesSet = v.freq === FREQ[1] ? $$('#setDies input:checked').map(x => +x.value) : []; v.diaSet = v.diesSet[0] ?? 1; if (v.freq === FREQ[1] && !v.diesSet.length) { toast('Tria almenys un dia'); return false; } v.desde = $('#tkDesde').value; v.fins = $('#tkFins').value; if (v.desde && v.fins && v.fins < v.desde) { toast('La data final és abans de la inicial'); return false; } v.diaMes = +$('#tkMes').value; if (v.freq === FREQ[0] && !v.dies.length) { toast('Tria almenys un dia'); return false; } }
      if (esp() === 'm') v.area = MANT; else if (resp) v.area = RESP;
      const rec = t ? Object.assign(t, v) : { id: uid(), tipus, ...v };
      put('tasques', rec);
      state.tk.seg = { rutina: 'rutines', plantilla: 'plantilles' }[tipus] || 'pendents';
      if (v.limit && state.view === 'calendari') { state.cal = { m: v.limit.slice(0, 7), d: v.limit }; }
      else if (state.view === 'carpeta' && carpDe(v) !== state.tk.area) go(carpDe(v) ? 'carpeta-' + carpSlug(carpDe(v)) : 'tasques');
      else if (resp && !t && state.view !== 'responsables') go('responsables');
      else if (!resp && !t && !['tasques', 'carpeta'].includes(state.view)) go('tasques');
      render(); toast(`${nom[0].toUpperCase() + nom.slice(1)} desada`);
    }
  });
}
Object.assign(ACTIONS, {
  'new-tk': b => formTasca(b.dataset.v || 'puntual', null, { limit: b.dataset.d || '', [esp() === 'm' ? 'sub' : 'area']: state.tk.area }),
  'new-carp': () => formCarpeta(),
  'pe-carp': b => formCarpeta(b.dataset.k),
  'carp-mou': b => { const l = [...carps()], c = ckColors(); mou(l, l.indexOf(b.dataset.k), +b.dataset.d); setCfg('carpCols', c); desaCarps(l); render(); },
  'menu-mou': b => { setMenu(l => mou(l, l.findIndex(x => x.k === b.dataset.k), +b.dataset.d)); render(); },
  'menu-off': b => { setMenu(l => { const x = l.find(q => q.k === b.dataset.k); x.off = !x.off; }); render(); },
  'pe-reset': async () => { const sp = esp(); if (!(await askConfirm(`Tornar al nom, la frase, els colors i el menú originals de «${nomEsp(sp)}»? Les carpetes no es toquen.`))) return; const sn = snapshot(); setCfg('esps', { ...(db.config.esps || {}), [sp]: {} }); setCfg('menu', { ...(db.config.menu || {}), [sp]: [] }); setCfg('esps', { ...(db.config.esps || {}), [sp]: { acc: '#FF6A13' } }); undoable('Valors originals recuperats', sn); },
  'edit-carp': () => formCarpeta(state.tk.area),
  space: b => {
    const sw = b.closest('.spsw');
    if (matchMedia('(max-width: 760px)').matches && b.dataset.v === state.sp) {   /* al mòbil, l'espai actiu obre la llista dels altres */
      const on = sw.classList.toggle('open'); b.setAttribute('aria-expanded', on);
      $$('button:not([aria-pressed=true])', sw).forEach((x, i) => x.style.top = on ? `${56 + i * 52}px` : '');
      return;
    }
    sw.classList.remove('open'); $$('button', sw).forEach(x => x.style.top = '');
    setEsp(b.dataset.v); if (state.view === 'personalitza') render(); else go('inici'); window.scrollTo(0, 0); },
  'cal-d': b => { state.cal.d = b.dataset.d; if (b.dataset.d.slice(0, 7) !== state.cal.m) state.cal.m = b.dataset.d.slice(0, 7); render(); if (matchMedia('(max-width:820px)').matches) $('.cal-day')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); else $(`.cal [data-d="${b.dataset.d}"]`)?.focus({ preventScroll: true }); },
  'cal-m': b => { const [y, m] = state.cal.m.split('-').map(Number), n = b.dataset.v === '0' ? new Date() : new Date(y, m - 1 + +b.dataset.v, 1); state.cal = { m: ymd(n).slice(0, 7), d: ymd(n).slice(0, 7) === today().slice(0, 7) ? today() : ymd(n) }; render(); },
  'edit-tk': (b, id) => formTasca('', id),
  'del-tk': async (b, id) => { const t = TK(id); if (!t || !(await askConfirm(`Esborrar «${t.titol}»? ${t.tipus === 'rutina' ? "Deixarà de sortir al control. Si només la vols parar, fes servir «Aturar la rutina»." : ''}`))) return; const s = snapshot(); del('tasques', id); if (state.view === 'tasca') go('tasques'); undoable('Esborrada', s); },
  'tk-use': (b, id) => { const p = TK(id); if (p) formTasca('puntual', null, { titol: p.titol, area: p.area, sub: p.sub, zona: p.zona, notes: p.notes, passos: p.passos, limit: today() }); },
  'tk-stop': (b, id) => { const t = TK(id); if (!t) return; t.activa = t.activa === false; put('tasques', t); render(); toast(t.activa ? 'Rutina activada' : 'Rutina aturada'); },
  'tk-seg': b => { state.tk.seg = b.dataset.v; render(); },
  'tk-meves': () => { state.tk.meves = !state.tk.meves; render(); },
  'tk-check': (b, id) => {
    const t = TK(id), per = b.dataset.per, p = b.dataset.p; if (!t || per !== perKey(t)) { render(); toast('Aquest període ja està tancat'); return; }
    const on = !estatTasca(t, per).fet[p]?.v, r = elMeuRegistre(t, per);
    r.fet = { ...r.fet, [p]: { v: on, t: nowIso() } }; put('registres', r); render();
    $(`[data-act="tk-check"][data-p="${CSS.escape(p)}"]`)?.focus({ preventScroll: true });
    if (on && estatTasca(t, per).done) toast('Tot fet. Bona feina!');
  },
  'tk-take': (b, id) => { const t = TK(id); if (!t) return; const r = elMeuRegistre(t, perKey(t)); r.agafa = { v: !!b.dataset.v, t: nowIso() }; put('registres', r); render(); toast(b.dataset.v ? 'Ara és teva' : 'Torna a estar oberta'); },
  'tk-note': (b, id) => { const t = TK(id); if (!t) return; openForm({ title: 'Nota', fields: [{ k: 'tx', l: 'Nota', t: 'textarea', req: true, ph: 'Ex.: Queda poc magnesi líquid.' }], onSave: v => { const r = elMeuRegistre(t, perKey(t)); r.notes = [...(r.notes || []), { t: nowIso(), tx: v.tx }]; put('registres', r); render(); } }); }
});
document.addEventListener('change', e => { const k = e.target.dataset?.tkf; if (k) { state.tk[k] = e.target.value; render(); } });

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

/* Accions dels contactes */
Object.assign(ACTIONS, {
  'new-cont': b => formContacte(null, b?.dataset?.cat || ''),
  'edit-cont': (b, id) => formContacte(id),
  'del-cont': async (b, id) => { const c = P(id); if (!c || !(await askConfirm(`Esborrar el contacte «${c.nom}»? Es perdran les notes i els pressupostos.`))) return; const s = snapshot(); del('proveidors', id); go('contactes'); undoable('Contacte esborrat', s); },
  'cont-val': (b, id) => { const c = P(id); if (!c) return; c.valoracio = +b.dataset.v || ''; put('proveidors', c); render(); },
  'cont-treb': (b, id) => { const c = P(id); if (!c) return; c.treballat = c.treballat === b.dataset.v ? '' : b.dataset.v; put('proveidors', c); render(); },
  'cont-nota': (b, id) => { const c = P(id); if (!c) return; openForm({ title: 'Apuntar al seguiment', saveLabel: 'Desar', values: { tipus: 'Trucada' }, fields: [{ k: 'tipus', l: 'Què ha estat?', t: 'radios', opts: () => CONT_SEG }, { k: 'tx', l: 'Què heu parlat?', t: 'textarea', req: true, ph: 'Ex.: Fan serigrafia a 2 colors; comanda mínima de 30 peces; 10 dies.' }], onSave: v => { c.seguiment = [...(c.seguiment || []), { t: nowIso(), per: me(), tipus: v.tipus, tx: v.tx }]; put('proveidors', c); render(); } }); },
  'cont-pres': (b, id) => { const c = P(id); if (c) formPressupost(c); },
  'cont-pres-del': async (b, id) => { const c = P(id); if (!c) return; const p = (c.pressupostos || []).find(x => x.id === b.dataset.p); if (!p || !(await askConfirm(`Esborrar el pressupost «${p.concepte}»?`))) return; c.pressupostos = c.pressupostos.filter(x => x !== p); put('proveidors', c); render(); toast('Pressupost esborrat'); },
  'new-resp': () => formTasca('puntual', null, { area: RESP }),
  'resp-f': b => { state.resp = b.dataset.v; render(); },
  'pe-sp': b => { setEsp(b.dataset.v); render(); },
  'tk-assigna': (b, id) => formAssigna(id)
});

/* ---------- USUARIS I ACCESSOS ----------
   Cada persona pot tenir el seu codi personal (full «usuaris»). El responsable
   n'afegeix, en canvia el rol (monitor o responsable), tria quines carpetes veu
   i els dona de baixa. Amb el codi d'equip + PIN sempre s'hi pot entrar. */
const usuaris = () => [...(db.usuaris || [])].sort((a, b) => (a.actiu === false) - (b.actiu === false) || String(a.nom).localeCompare(String(b.nom), 'ca'));
const US = id => (db.usuaris || []).find(u => u.id === id);
const nouCodi = (n = 6) => { const a = 'abcdefghjkmnpqrstuvwxyz23456789', r = new Uint32Array(n); crypto.getRandomValues(r); return [...r].map(x => a[x % a.length]).join(''); };
const srvUsuaris = () => !isRemote() || sync.srv >= 5;
const enllacCodi = c => `${location.origin}${location.pathname}?${FULL_URL && session?.url === FULL_URL ? '' : session?.url ? `s=${encodeURIComponent(session.url)}&` : ''}c=${encodeURIComponent(c)}`;
function activitatDe(nom) {
  const ev = [];
  db.registres.filter(r => r.per === nom).forEach(r => {
    const fets = Object.values(r.fet || {}).filter(f => f.v && f.t);
    if (fets.length) ev.push({ t: fets.map(f => f.t).sort().pop(), i: 'check', tx: `Ha marcat «${r.titol || 'tasca'}»`, h: `tasca-${r.tascaId}` });
    (r.notes || []).forEach(n => ev.push({ t: n.t, i: 'edit', tx: `Nota a «${r.titol || 'tasca'}»: ${n.tx}`, h: `tasca-${r.tascaId}` }));
  });
  db.incidencies.filter(i => i.creatPer === nom).forEach(i => ev.push({ t: i.creat, i: 'alert', tx: `Ha avisat «${i.titol}»`, h: `incidencia-${i.id}` }));
  db.materials.filter(m => m.creatPer === nom).forEach(m => ev.push({ t: m.creat, i: 'box', tx: `Material: ${m.nom || m.producte || m.concepte || '—'}`, h: 'material' }));
  db.despeses.filter(d => d.creatPer === nom).forEach(d => ev.push({ t: d.creat, i: 'receipt', tx: `Factura: ${provName(d.proveidorId) || d.concepte || '—'}`, h: 'despeses' }));
  return ev.filter(e => e.t).sort((a, b) => String(b.t).localeCompare(String(a.t)));
}
const rolTape = u => u.actiu === false ? '<span class="tape t-red">De baixa</span>' : u.rol === 'responsable' ? '<span class="tape t-or">Responsable</span>' : '<span class="tape">Monitor</span>';
const carpTxt = u => u.rol === 'responsable' ? 'Ho veu tot' : (u.carpetes || []).length ? u.carpetes.join(', ') : 'Totes les carpetes';
VIEWS.usuaris = () => {
  const l = usuaris(), nomes = db.config.nomesCodisPersonals === true;
  return `${back('mes', 'Més')}${ph('Usuaris i accessos', 'Cada persona entra amb el seu codi. Si algú deixa l\'equip, dona\'l de baixa i ja no podrà entrar.', btn('new-us', 'Nou usuari', 'or', 'plus'))}
    ${srvUsuaris() ? '' : `<div class="alerts" style="margin-bottom:18px"><div class="avis"><span class="ai">${ic('alert')}</span><span><b>Falta actualitzar el codi del full de Google</b><span class="x">Els codis personals no funcionaran fins que hi posis la versió 5 del codi.</span></span></div></div>`}
    ${l.length ? `<div class="rows">${l.map(u => `<a class="row" href="#usuari-${u.id}" style="grid-template-columns:auto minmax(0,1fr) auto"><span class="avatar us ${u.actiu === false ? 'off' : ''}">${esc(initials(u.nom))}</span><span><span class="t">${esc(u.nom)} ${rolTape(u)}</span><div class="m">${esc(carpTxt(u))} · ${u.ultimAcces ? 'Últim accés ' + ago(u.ultimAcces) : 'Encara no ha entrat'}</div></span>${ic('next')}</a>`).join('')}</div>`
      : emptyBox('Encara no hi ha usuaris', 'Afegeix cada monitor i responsable. L\'app els crea un codi personal per entrar.', btn('new-us', 'Afegir el primer', 'or', 'plus'))}
    ${isRemote() ? `<section class="sec"><h2>Entrada amb el codi d'equip</h2><div class="sheet pad">
      <p style="margin-top:0">${nomes ? '<b>Ara només es pot entrar amb codi personal.</b> El codi d\'equip sol ja no serveix. El teu codi d\'equip amb el PIN continua funcionant.' : 'Ara també es pot entrar amb el codi d\'equip comú. Quan tothom tingui el seu codi personal, desactiva-ho perquè només entri qui tu hagis donat d\'alta.'}</p>
      ${btn('us-nomes', nomes ? 'Tornar a permetre el codi d\'equip' : 'Només codis personals', nomes ? 'line' : 'ink', 'lock')}
    </div></section>` : ''}`;
};
VIEWS.usuari = () => {
  const u = US(state.param); if (!u) return `${back('usuaris', 'Usuaris')}${emptyBox('No s\'ha trobat', 'Potser s\'ha esborrat.')}`;
  const ev = activitatDe(u.nom).slice(0, 20), baixa = u.actiu === false;
  return `${back('usuaris', 'Usuaris')}${ph(`${esc(u.nom)} ${rolTape(u)}`, u.ultimAcces ? `Últim accés ${ago(u.ultimAcces)}` : 'Encara no ha entrat', `${btn('edit-us', 'Editar', 'line', 'edit', `data-id="${u.id}"`)}${btn('us-baixa', baixa ? 'Tornar a donar d\'alta' : 'Donar de baixa', baixa ? 'or' : 'line', baixa ? 'refresh' : 'lock', `data-id="${u.id}"`)}`)}
    <div class="cols-2e"><section class="sec" style="margin-top:0"><h2>Accés</h2><div class="sheet pad">
      <p class="small muted" style="margin-top:0">Codi personal</p>
      <p class="us-codi">${baixa ? '<span class="muted">Desactivat</span>' : esc(u.codi || '—')}</p>
      ${baixa ? '' : `<div class="big-actions" style="margin-bottom:0">${btn('us-convida', 'Copiar invitació', 'or', 'copy', `data-id="${u.id}"`)}${btn('us-nou-codi', 'Canviar el codi', 'line', 'refresh', `data-id="${u.id}"`)}</div>
      <p class="tiny" style="margin-bottom:0">La invitació porta l'enllaç i el codi. Envia-la només a ${esc(u.nom)}.</p>`}
      <h3 style="margin-top:20px">Què veu</h3><p style="margin:0">${esc(carpTxt(u))}</p>
    </div></section>
    <section class="sec" style="margin-top:0"><h2>Activitat</h2>
      ${ev.length ? `<div class="rows">${ev.map(e => `<a class="row" href="#${e.h}" style="grid-template-columns:auto minmax(0,1fr)"><span style="display:grid">${ic(e.i)}</span><span><span class="t">${esc(e.tx)}</span><div class="m">${esc(ago(e.t))}</div></span></a>`).join('')}</div>` : emptyBox('Encara res', 'Aquí sortirà el que faci: tasques marcades, avaries, material i factures.')}
    </section></div>
    <p style="margin-top:24px"><button class="btn danger sm" data-act="del-us" data-id="${u.id}">${ic('trash')}Esborrar l'usuari</button></p>`;
};
function formUsuari(id) {
  const u = id ? US(id) : null, cs = areesR(), sel = u?.carpetes || [];
  openForm({
    title: u ? 'Editar usuari' : 'Nou usuari',
    values: { nom: u?.nom || '', rol: u?.rol || 'monitor', codi: u?.codi || nouCodi() },
    fields: [
      { k: 'nom', l: 'Nom', req: true, ph: 'Ex.: Marta' },
      { k: 'rol', l: 'Rol', t: 'radios', opts: () => [['monitor', 'Monitor'], ['responsable', 'Responsable']], hint: 'Responsable: ho veu tot i pot gestionar usuaris, preus i despeses.' },
      { k: 'codi', l: 'Codi personal', req: true, half: true, hint: 'Almenys 6 caràcters. L\'app en proposa un a l\'atzar.' }
    ],
    bottom: `<div class="field" id="usCarpW"><span class="flabel">Quines carpetes de tasques veu?</span><div class="dies" id="usCarps">${cs.map(a => `<label><input type="checkbox" value="${esc(a)}" ${sel.includes(a) ? 'checked' : ''}><span>${esc(a)}</span></label>`).join('')}</div><div class="hint">Si no en marques cap, les veu totes. Sempre veu les tasques que li assignis i les avaries.</div></div>`,
    onMount: () => { ['autocapitalize', 'autocorrect'].forEach(a => $('#f_codi').setAttribute(a, a === 'autocapitalize' ? 'none' : 'off')); $('#f_codi').spellcheck = false; const f = () => { $('#usCarpW').hidden = $('input[name="f_rol"]:checked')?.value === 'responsable'; }; $$('input[name="f_rol"]').forEach(x => x.addEventListener('change', f)); f(); },
    onSave: v => {
      const codi = v.codi.replace(/\s+/g, '');
      if (codi.length < 6) { toast('El codi ha de tenir almenys 6 caràcters'); return false; }
      if ((db.usuaris || []).some(x => x.id !== u?.id && String(x.codi || '').toLowerCase() === codi.toLowerCase())) { toast('Aquest codi ja el té una altra persona'); return false; }
      if ((db.usuaris || []).some(x => x.id !== u?.id && norm(x.nom) === norm(v.nom))) { toast('Ja hi ha un usuari amb aquest nom'); return false; }
      const rec = { ...(u || { id: uid(), actiu: true }), nom: v.nom, rol: v.rol || 'monitor', codi, carpetes: v.rol === 'responsable' ? [] : $$('#usCarps input:checked').map(x => x.value) };
      put('usuaris', rec); if (!u) go('usuari-' + rec.id); else render(); toast(u ? 'Desat' : 'Usuari creat. Copia-li la invitació.');
    }
  });
}

Object.assign(ACTIONS, {
  'new-us': () => formUsuari(),
  'edit-us': (b, id) => formUsuari(id),
  'us-baixa': async (b, id) => {
    const u = US(id); if (!u) return;
    if (u.actiu !== false && session?.jo?.personal && norm(u.nom) === norm(me())) return toast('No et pots donar de baixa a tu mateix');
    if (u.actiu !== false && !(await askConfirm(`Donar de baixa ${u.nom}? Ja no podrà entrar a l'app. El que ha fet es manté.`))) return;
    put('usuaris', { ...u, actiu: u.actiu === false }); render(); toast(u.actiu === false ? `${u.nom} torna a tenir accés` : `${u.nom} ja no pot entrar`);
  },
  'us-nou-codi': async (b, id) => {
    const u = US(id); if (!u || !(await askConfirm(`Canviar el codi de ${u.nom}? L'antic deixarà de funcionar i li hauràs d'enviar el nou.`))) return;
    put('usuaris', { ...u, codi: nouCodi(u.rol === 'responsable' ? 8 : 6) }); render(); toast('Codi canviat');
  },
  'us-convida': async (b, id) => {
    const u = US(id); if (!u) return;
    const tx = `Hola, ${u.nom}! Aquí tens l'accés a l'app de manteniment de La Panxa del Bou:\n${enllacCodi(u.codi)}\nEl teu codi personal és: ${u.codi}\nÉs només teu, no el comparteixis.`;
    try { await navigator.clipboard.writeText(tx); toast('Invitació copiada. Enganxa-la al WhatsApp.'); } catch (e) { toast('No s\'ha pogut copiar. Codi: ' + u.codi); }
  },
  'del-us': async (b, id) => {
    const u = US(id); if (!u || !(await askConfirm(`Esborrar l'usuari ${u.nom}? Ja no podrà entrar. El que ha fet es manté. Si només ha deixat l'equip, millor dona'l de baixa.`))) return;
    const s = snapshot(); del('usuaris', id); go('usuaris'); undoable('Usuari esborrat', s);
  },
  'us-nomes': async () => {
    const on = db.config.nomesCodisPersonals !== true;
    if (on && !(await askConfirm('Només podran entrar les persones amb codi personal. Qui entri amb el codi d\'equip sense PIN quedarà fora. Continuar?'))) return;
    setCfg('nomesCodisPersonals', on); render(); toast(on ? 'Ara només s\'entra amb codi personal' : 'El codi d\'equip torna a funcionar');
  }
});

/* ---------- Estirar cap avall per actualitzar ----------
   Des de dalt de tot, llisca cap avall: surt la roda taronja i es tornen a carregar les dades. */
(function () {
  const el = document.createElement('div'); el.id = 'ptr'; el.setAttribute('aria-hidden', 'true');
  el.innerHTML = '<svg viewBox="0 0 40 40"><circle class="ptr-bg" cx="20" cy="20" r="14"/><circle class="ptr-arc" cx="20" cy="20" r="14"/></svg>';
  document.body.appendChild(el);
  const MAX = 110, LLINDAR = 70;
  let y0 = null, d = 0, ocupat = false;
  const posa = (dist, gir) => { el.style.transform = `translate(-50%, ${dist - 52}px) rotate(${gir}deg)`; el.style.opacity = Math.min(1, dist / 40); el.style.setProperty('--p', Math.min(1, dist / LLINDAR)); };
  const amaga = () => { el.classList.remove('roda', 'llest'); el.style.transition = 'transform .25s, opacity .25s'; posa(0, 0); setTimeout(() => { el.style.transition = ''; }, 260); };
  const pot = e => session && !ocupat && window.scrollY <= 0 && !document.documentElement.classList.contains('lock') && !e.target.closest('input,textarea,select,dialog,.res,.tbl,.scroll');
  window.addEventListener('touchstart', e => { y0 = e.touches.length === 1 && pot(e) ? e.touches[0].clientY : null; d = 0; }, { passive: true });
  window.addEventListener('touchmove', e => {
    if (y0 == null) return;
    const dy = e.touches[0].clientY - y0;
    if (dy <= 0 || window.scrollY > 0) { if (d) { d = 0; posa(0, 0); } return; }
    e.preventDefault();
    d = Math.min(MAX, dy * .5); posa(d, d * 3); el.classList.toggle('llest', d >= LLINDAR);
  }, { passive: false });
  window.addEventListener('touchend', async () => {
    if (y0 == null) return; y0 = null;
    if (d < LLINDAR) { d = 0; amaga(); return; }
    d = 0; ocupat = true; el.style.transition = 'transform .2s'; posa(64, 0); el.classList.add('roda');
    const t = Date.now();
    try { if (isRemote()) { flush(); await pull(true); } else render(); } catch (e) { }
    await new Promise(r => setTimeout(r, Math.max(0, 700 - (Date.now() - t))));
    ocupat = false; amaga();
    toast(isRemote() && sync.status === 'offline' ? 'Sense connexió: dades de l\'última vegada' : 'Dades actualitzades');
  });
})();
