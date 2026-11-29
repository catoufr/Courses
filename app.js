'use strict';
/* Appli Courses — V1 (local, hors ligne). La synchronisation viendra se brancher dans save(). */

const KEY = 'courses.v1';
const APP_VERSION = '4.3';
const DEFAULT_CATS = ['Fruits et légumes', 'Boucherie / volaille', 'Poissonnerie', 'Charcuterie / traiteur', 'Crèmerie / frais',
  'Boulangerie / viennoiserie', 'Épicerie salée', 'Épicerie sucrée', 'Surgelés', 'Boissons sans alcool', 'Alcools', 'Bébé / enfant',
  'Hygiène / beauté', 'Entretien / ménage', 'Maison / bazar', 'Bricolage / outillage', 'Textile', 'Animaux', 'Autre'];
// Liste des versions 1 et 2 : reconnue à la migration pour reporter les produits dans les nouvelles catégories.
const OLD_DEFAULT_CATS = ['Fruits et légumes', 'Boucherie / poisson', 'Crèmerie / frais', 'Boulangerie',
  'Épicerie', 'Boissons', 'Surgelés', 'Hygiène / entretien', 'Autre'];
const OLD_TO_NEW = { 'Boucherie / poisson': 'Boucherie / volaille', 'Boulangerie': 'Boulangerie / viennoiserie', 'Épicerie': 'Épicerie salée', 'Boissons': 'Boissons sans alcool', 'Hygiène / entretien': 'Hygiène / beauté' };

const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const $ = (s, r = document) => r.querySelector(s);
const norm = s => String(s == null ? '' : s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
const CAT_RULES = [
  [/vetement|textile|chaussette|chaussure|maillot|shorty|lingerie/, 'Textile'],
  [/bebe|puericult|couche|enfant|infantile/, 'Bébé / enfant'],
  [/hygiene|beaute|\bsoin|toilette|coton|shampo|savon|dentifrice|deodorant|douche|feminin|rasoir/, 'Hygiène / beauté'],
  [/entretien|menage|vaisselle|lessive|nettoy|adoucissant|essuie|sac poubelle|droguerie/, 'Entretien / ménage'],
  [/alcool|\bvins?\b|biere|spiritueux|whisky|rhum|apero|champagne|cidre/, 'Alcools'],
  [/\beaux?\b|\bjus\b|soda|sirop|boisson|limonade|\bthe\b|\bcafe\b/, 'Boissons sans alcool'],
  [/surgel|\bglaces?\b/, 'Surgelés'],
  [/charc|traiteur|saucisson|jambon|pate de foie|rillette|\bfoie\b/, 'Charcuterie / traiteur'],
  [/poisson|maree|crevette|saumon|surimi/, 'Poissonnerie'],
  [/boucher|viande|volaille|poulet|boeuf|\bporc\b|steak|nugget/, 'Boucherie / volaille'],
  [/fruit|legume|salade|tomate|pomme|banane/, 'Fruits et légumes'],
  [/boulang|viennois|\bpain\b|baguette|brioche/, 'Boulangerie / viennoiserie'],
  [/cremerie|laitier|fromage|yaourt|ultra frais|\bfrais\b|beurre|oeuf|creme|dessert|\blait\b/, 'Crèmerie / frais'],
  [/biscuit|chocolat|confiserie|bonbon|sucre|confiture|petit.?dej|cereale|gateau|patisserie/, 'Épicerie sucrée'],
  [/epicerie|conserve|\bpates?\b|\briz\b|sauce|huile|condiment|\bplats?\b|farine|chips/, 'Épicerie salée'],
  [/bricolage|outil|jardin|quincaillerie|peinture/, 'Bricolage / outillage'],
  [/animaux|chien|\bchat\b|croquette/, 'Animaux'],
  [/bazar|maison|jouet|papeterie|cuisine|decoration/, 'Maison / bazar'],
];
// Devine une catégorie à partir d'un texte (titre de ticket, libellé…), parmi celles qui existent.
function guessCategory(text, cats) {
  const k = norm(text); if (!k) return '';
  const r = CAT_RULES.find(([re, c]) => re.test(k) && cats.includes(c));
  return r ? r[1] : '';
}
const sameList = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);
const pretty = s => { s = String(s || '').trim(); return (s && s === s.toUpperCase() && s !== s.toLowerCase()) ? s.charAt(0) + s.slice(1).toLowerCase() : s; };

/* ---------- Données ---------- */
function fresh() {
  const l = { id: uid(), name: 'Courses', items: [], storeId: null, createdAt: Date.now() };
  return { schema: 3, categories: [...DEFAULT_CATS], stores: [], products: [], lists: [l], currentList: l.id, history: [], tickets: [], labelMap: {}, updatedAt: Date.now() };
}
function migrate(d) {
  const from = Number(d && d.schema) || 1;
  const s = Object.assign(fresh(), d);
  if (!Array.isArray(s.lists) || !s.lists.length) { const f = fresh(); s.lists = f.lists; s.currentList = f.currentList; }
  if (!s.lists.some(l => l.id === s.currentList)) s.currentList = s.lists[0].id;
  if (!Array.isArray(s.categories) || !s.categories.length) s.categories = [...DEFAULT_CATS];
  if (!s.categories.includes('Autre')) s.categories.push('Autre');
  if (!Array.isArray(s.products)) s.products = [];
  if (!Array.isArray(s.history)) s.history = [];
  if (!Array.isArray(s.tickets)) s.tickets = [];
  if (!Array.isArray(s.stores)) s.stores = [];
  if (!s.labelMap || typeof s.labelMap !== 'object') s.labelMap = {};
  s.products.forEach(p => { if (!p.place || typeof p.place !== 'object') p.place = {}; });
  s.tickets.forEach(t => {
    let st = t.storeId && s.stores.find(x => x.id === t.storeId);
    if (!st && t.store) {
      const k = norm(t.store); st = s.stores.find(x => norm(x.name) === k);
      if (!st) { st = { id: uid(), name: t.store, aliases: [] }; s.stores.push(st); }
      t.storeId = st.id;
    }
  });
  // v3 : catégories communes à tous les magasins. Les catégories par magasin de la v2 sont abandonnées ;
  // le rayon réel (place[storeId].aisle) est conservé, vide, pour le futur plan du magasin.
  if (from < 3) {
    if (sameList(s.categories, OLD_DEFAULT_CATS)) {
      s.products.forEach(p => { if (OLD_TO_NEW[p.category]) p.category = OLD_TO_NEW[p.category]; });
      s.categories = [...DEFAULT_CATS];
    }
    s.products.forEach(p => {
      if (!p.category || p.category === 'Autre') {
        const old = Object.values(p.place || {}).map(x => x && x.cat).find(Boolean);
        const g = old && guessCategory(old, s.categories); if (g) p.category = g;
      }
      Object.keys(p.place).forEach(k => { const a = p.place[k] && p.place[k].aisle; p.place[k] = { aisle: a || '' }; });
    });
  }
  s.stores.forEach(st => { delete st.cats; if (!Array.isArray(st.aliases)) st.aliases = []; });
  s.lists.forEach(l => { if (!l.storeId || !s.stores.some(x => x.id === l.storeId)) l.storeId = null; });
  s.schema = 3;
  return s;
}
function load() {
  try { const r = localStorage.getItem(KEY); if (r) return migrate(JSON.parse(r)); } catch (e) { console.error(e); }
  return fresh();
}
let S = load();
let tab = 'lists';
let catQuery = '';
let catStoreF = '';   // filtre « enseigne » du catalogue (jusqu'au rechargement)
let attachFor = null;
let catsOpen = false;  // section Catégories des Réglages, repliée au chargement
let suggOpen = false; // bloc Suggestions replié au chargement
let stEdit = null;

function save() {
  S.updatedAt = Date.now();
  try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { toast('Stockage plein : exporte tes données'); }
  if (typeof sync !== 'undefined' && sync.be) syncSoon();
}

const curList = () => S.lists.find(l => l.id === S.currentList) || S.lists[0];
const prodById = id => S.products.find(p => p.id === id);
const prodByName = n => S.products.find(p => p.name.toLowerCase() === n.trim().toLowerCase());
const orderedCats = used => [...S.categories, ...used.filter(c => !S.categories.includes(c))];

/* Magasins : nom + alias (noms imprimés sur les tickets). Les rayons de chaque magasin (product.place[storeId].aisle) viendront avec le plan. */
const storeById = id => (id && S.stores.find(s => s.id === id)) || null;
const storeByName = n => { const k = norm(n); if (!k) return null; return S.stores.find(s => norm(s.name) === k) || S.stores.find(s => (s.aliases || []).some(a => norm(a) === k)) || null; };
function ensureStore(name) { let s = storeByName(name); if (!s) { s = { id: uid(), name: String(name).trim(), aliases: [] }; S.stores.push(s); } return s; }
const activeStore = () => { const l = curList(); return l && l.storeId && storeById(l.storeId) ? l.storeId : null; };
const groupOf = p => p.category || 'Autre';

function addItem(pid, qty) {
  const L = curList();
  const ex = L.items.find(i => i.productId === pid && i.status !== 'cart');
  if (ex) { ex.qty += qty; if (ex.status === 'unavailable') ex.status = 'todo'; }
  else L.items.push({ id: uid(), productId: pid, qty, note: '', status: 'todo' });
  const pr = prodById(pid); if (pr && typeof openCats !== 'undefined') openCats.lists.add(groupOf(pr));
  save();
}

function suggestions(sid) {
  const on = new Set(curList().items.map(i => i.productId));
  const m = {};
  S.history.filter(h => !sid || h.storeId === sid).forEach(h => { const e = (m[h.productId] = m[h.productId] || { n: 0, last: 0 }); e.n++; e.last = Math.max(e.last, h.date); });
  return Object.entries(m)
    .filter(([id, v]) => v.n >= 2 && !on.has(id) && prodById(id))
    .sort((a, b) => b[1].n - a[1].n || b[1].last - a[1].last)
    .slice(0, 80).map(([id, v]) => ({ id, n: v.n }));
}

/* ---------- UI utilitaires ---------- */
let toastTimer;
let toastUndo = null;
function toast(msg, undo) {
  const t = $('#toast'); toastUndo = undo || null;
  t.textContent = undo ? msg + ' · Annuler' : msg; t.hidden = false;
  if (undo) t.dataset.act = 'undoToast'; else delete t.dataset.act;
  clearTimeout(toastTimer); toastTimer = setTimeout(() => { t.hidden = true; toastUndo = null; }, undo ? 5000 : 2200);
}
function modal(html) { const m = $('#modal'); m.innerHTML = `<div class="sheet">${html}</div>`; m.hidden = false; }
function closeModal() { const m = $('#modal'); m.hidden = true; m.innerHTML = ''; }
const catSelect = (id, sel) => `<select id="${id}">${S.categories.map(c => `<option ${c === sel ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select>`;

/* ---------- Images des tickets (stockées sur l'appareil ; Drive viendra ensuite) ---------- */
const imgs = (() => {
  const mem = new Map(); let dbp = null;
  const db = () => dbp || (dbp = new Promise((res, rej) => {
    if (typeof indexedDB === 'undefined') return rej(new Error('no idb'));
    const r = indexedDB.open('courses-img', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('f');
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  }));
  const tx = (mode, fn) => db().then(d => new Promise((res, rej) => { const t = d.transaction('f', mode); const rq = fn(t.objectStore('f')); t.oncomplete = () => res(rq && rq.result); t.onerror = () => rej(t.error); }));
  return {
    put: (id, blob) => { mem.set(id, blob); return tx('readwrite', st => st.put(blob, id)).catch(() => { }); },
    get: id => mem.has(id) ? Promise.resolve(mem.get(id)) : tx('readonly', st => st.get(id)).then(b => b || null).catch(() => null),
    del: id => { mem.delete(id); return tx('readwrite', st => st.delete(id)).catch(() => { }); },
  };
})();
const frDate = iso => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || ''); return m ? `${m[3]}/${m[2]}/${m[1]}` : (iso || ''); };
function warrantyEnd(t, w) { const d = new Date((t.date || today()) + 'T12:00:00'); d.setMonth(d.getMonth() + (w.months || 24)); return d.toISOString().slice(0, 10); }
// Équipements sous garantie : lignes de tickets cochées 🛡
function warranties() {
  const out = [];
  S.tickets.forEach(t => t.lines.forEach((l, i) => { if (l.warranty) { const p = prodById(l.productId); out.push({ t, i, l, name: p ? p.name : l.label, end: warrantyEnd(t, l.warranty) }); } }));
  return out.sort((a, b) => a.end.localeCompare(b.end));
}


/* ---------- Partage du foyer en temps réel (Firebase) ---------- */
const FIREBASE_CONFIG = {
  apiKey: 'AIzaSyA-V8e2v-XDBg4o9c9CsXBeK7avb5wFYig',
  authDomain: 'courses-famille-941f1.firebaseapp.com',
  projectId: 'courses-famille-941f1',
  storageBucket: 'courses-famille-941f1.firebasestorage.app',
  messagingSenderId: '989100293495',
  appId: '1:989100293495:web:4b8f692d4e340e1ebbf572',
};
const SYNC_KEY = 'courses.sync';
const SYNC_COLS = ['stores', 'products', 'lists', 'items', 'tickets', 'history', 'labels', 'meta'];
// Principe : chaque élément (article, produit, ticket…) est un document du foyer. À chaque sauvegarde locale, on envoie
// seulement ce qui a changé ; les changements des autres arrivent en direct. En cas de modification simultanée du même élément, le dernier gagne.
const canon = o => o === undefined ? 'null' : Array.isArray(o) ? '[' + o.map(canon).join(',') + ']'
  : o && typeof o === 'object' ? '{' + Object.keys(o).sort().filter(k => o[k] !== undefined).map(k => JSON.stringify(k) + ':' + canon(o[k])).join(',') + '}' : JSON.stringify(o);
function hash53(str) {
  let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
  for (let i = 0; i < str.length; i++) { const ch = str.charCodeAt(i); h1 = Math.imul(h1 ^ ch, 2654435761); h2 = Math.imul(h2 ^ ch, 1597334677); }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36);
}
const dh = o => hash53(canon(o));
const strip = o => JSON.parse(JSON.stringify(o));
const labelId = (st, lb) => 'l' + hash53(st + '|' + lb);
let sync = { code: '', status: 'off', msg: '', be: null, ready: false, shadow: {}, timer: null, first: {}, pending: 0 };

function ensureIds() {
  [S.stores, S.products, S.history, S.tickets].forEach(a => a.forEach(x => { if (!x.id) x.id = uid(); }));
  S.lists.forEach(l => l.items.forEach(i => { if (!i.id) i.id = uid(); }));
}
function toDocs() {
  const d = {}; SYNC_COLS.forEach(c => { d[c] = {}; });
  S.stores.forEach(x => { d.stores[x.id] = strip(x); });
  S.products.forEach(x => { d.products[x.id] = strip(x); });
  S.lists.forEach(l => {
    if (!l._ph) d.lists[l.id] = { id: l.id, name: l.name, storeId: l.storeId || null, createdAt: l.createdAt || 0 };
    l.items.forEach(i => { d.items[i.id] = strip({ ...i, listId: l.id }); });
  });
  S.tickets.forEach(x => { d.tickets[x.id] = strip(x); });
  S.history.forEach(x => { d.history[x.id] = strip(x); });
  Object.keys(S.labelMap || {}).forEach(st => Object.keys(S.labelMap[st]).forEach(lb => { if (st && lb) d.labels[labelId(st, lb)] = { s: st, l: lb, p: S.labelMap[st][lb] }; }));
  d.meta.config = { categories: S.categories.slice() };
  return d;
}
const putById = (arr, id, obj) => { const k = arr.findIndex(x => x.id === id); if (k < 0) arr.push(obj); else arr[k] = obj; };
function applyDoc(col, id, data) {
  if (col === 'stores') putById(S.stores, id, data);
  else if (col === 'products') putById(S.products, id, data);
  else if (col === 'tickets') putById(S.tickets, id, data);
  else if (col === 'history') putById(S.history, id, data);
  else if (col === 'lists') {
    const l = S.lists.find(x => x.id === id);
    if (l) { l.name = data.name; l.storeId = data.storeId || null; l.createdAt = data.createdAt || l.createdAt; delete l._ph; }
    else S.lists.push({ id, name: data.name, storeId: data.storeId || null, createdAt: data.createdAt || 0, items: [] });
  } else if (col === 'items') {
    let l = S.lists.find(x => x.id === data.listId);
    if (!l) { l = { id: data.listId, name: 'Liste', storeId: null, createdAt: 0, items: [], _ph: true }; S.lists.push(l); }
    const it = { ...data }; delete it.listId; putById(l.items, id, it);
  } else if (col === 'labels') { (S.labelMap[data.s] = S.labelMap[data.s] || {})[data.l] = data.p; }
  else if (col === 'meta') { if (Array.isArray(data.categories) && data.categories.length) S.categories = data.categories; }
}
function removeLocal(col, id) {
  const not = a => a.filter(x => x.id !== id);
  if (col === 'stores') S.stores = not(S.stores);
  else if (col === 'products') S.products = not(S.products);
  else if (col === 'tickets') S.tickets = not(S.tickets);
  else if (col === 'history') S.history = not(S.history);
  else if (col === 'items') S.lists.forEach(l => { l.items = not(l.items); });
  else if (col === 'lists') {
    S.lists = not(S.lists);
    if (!S.lists.length) { const f = fresh(); S.lists = f.lists; }
    if (!S.lists.some(l => l.id === S.currentList)) S.currentList = S.lists[0].id;
  } else if (col === 'labels') Object.keys(S.labelMap).forEach(st => Object.keys(S.labelMap[st]).forEach(lb => { if (labelId(st, lb) === id) delete S.labelMap[st][lb]; }));
}

function syncCfg() { try { return JSON.parse(localStorage.getItem(SYNC_KEY)) || null; } catch (e) { return null; } }
function syncPersist() { try { localStorage.setItem(SYNC_KEY, JSON.stringify({ code: sync.code, shadow: sync.shadow })); } catch (e) { /* stockage plein */ } }
const STATUS_TXT = { off: '', connecting: 'Connexion…', sending: 'Envoi en cours…', ok: 'Synchronisé', error: 'Problème' };
function setStatus(st, msg) {
  sync.status = st; sync.msg = msg || '';
  const dot = $('#syncDot'); if (dot) { dot.hidden = st === 'off'; dot.className = 'dot ' + st; dot.title = STATUS_TXT[st] + (msg ? ' : ' + msg : ''); }
  const el = $('#syncState'); if (el) el.textContent = STATUS_TXT[st] + (msg ? ' : ' + msg : '');
}
function syncSoon() { clearTimeout(sync.timer); sync.timer = setTimeout(syncPush, 300); }
function syncPush() {
  if (!sync.be || !sync.ready) return;
  ensureIds();
  const cur = toDocs(), ops = [];
  SYNC_COLS.forEach(c => {
    const sh = sync.shadow[c] = sync.shadow[c] || {};
    Object.keys(cur[c]).forEach(id => { const h = dh(cur[c][id]); if (sh[id] !== h) { ops.push({ col: c, id, data: cur[c][id] }); sh[id] = h; } });
    Object.keys(sh).forEach(id => { if (!(id in cur[c])) { ops.push({ col: c, id, data: null }); delete sh[id]; } });
  });
  if (!ops.length) return;
  syncPersist(); setStatus('sending'); sync.pending++;
  sync.be.write(ops).then(() => { sync.pending--; if (!sync.pending) setStatus('ok'); })
    .catch(e => { sync.pending--; setStatus('error', 'envoi refusé (' + ((e && (e.code || e.message)) || '?') + ')'); });
}
let renderLater = false;
function renderSoon() {
  const a = document.activeElement;
  if (a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) && !a.hidden) { renderLater = true; return; }
  render();
}
document.addEventListener('focusout', () => { if (renderLater) setTimeout(() => { const a = document.activeElement; if (renderLater && !(a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName))) { renderLater = false; render(); } }, 150); });
function syncApply(col, changes, ids, fromCache) {
  const sh = sync.shadow[col] = sync.shadow[col] || {}; let changed = false;
  changes.forEach(ch => {
    if (ch.type === 'removed') { if (ch.id in sh) { delete sh[ch.id]; removeLocal(col, ch.id); changed = true; } }
    else { const h = dh(ch.data); if (sh[ch.id] === h) return; sh[ch.id] = h; applyDoc(col, ch.id, ch.data); changed = true; }
  });
  // Premier état fiable du serveur : ce que le foyer n'a plus (supprimé pendant que cet appareil était hors ligne) est retiré ici aussi.
  if (!fromCache && !sync.first[col]) {
    sync.first[col] = true; const present = new Set(ids);
    Object.keys(sh).forEach(id => { if (!present.has(id)) { delete sh[id]; removeLocal(col, id); changed = true; } });
  }
  if (changed) { save(); syncPersist(); renderSoon(); }
}
function genCode() { const A = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; let c = ''; for (let i = 0; i < 10; i++) c += A[Math.floor(Math.random() * A.length)]; return c; }
const cleanCode = v => String(v || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
const showCode = c => c ? c.slice(0, 5) + '-' + c.slice(5) : '';
const makeBackend = code => (globalThis.__fakeBackend ? globalThis.__fakeBackend(code) : firebaseBackend(code));
let fbCache = null;
async function fbLoad() {
  if (fbCache) return fbCache;
  const B = 'https://www.gstatic.com/firebasejs/10.14.1/';
  const [appM, authM, fs] = await Promise.all([import(B + 'firebase-app.js'), import(B + 'firebase-auth.js'), import(B + 'firebase-firestore.js')]);
  const app = appM.initializeApp(FIREBASE_CONFIG);
  const auth = authM.getAuth(app);
  const db = fs.initializeFirestore(app, { localCache: fs.persistentLocalCache({ tabManager: fs.persistentMultipleTabManager() }) });
  if (!auth.currentUser) await authM.signInAnonymously(auth);
  return (fbCache = { fs, db });
}
function firebaseBackend(code) {
  let F = null; const unsubs = [];
  const colRef = c => F.fs.collection(F.db, 'foyers', code, c);
  return {
    async init() { F = await fbLoad(); },
    async fetchAll() {
      const out = {};
      for (const c of SYNC_COLS) { const snap = await F.fs.getDocsFromServer(colRef(c)); out[c] = {}; snap.forEach(d => { out[c][d.id] = d.data(); }); }
      return out;
    },
    listen(cb, onErr) {
      SYNC_COLS.forEach(c => unsubs.push(F.fs.onSnapshot(colRef(c), snap => {
        cb(c, snap.docChanges().map(ch => ({ type: ch.type, id: ch.doc.id, data: ch.doc.data() })), snap.docs.map(d => d.id), snap.metadata.fromCache);
      }, onErr)));
    },
    async write(ops) {
      for (let i = 0; i < ops.length; i += 400) {
        const b = F.fs.writeBatch(F.db);
        ops.slice(i, i + 400).forEach(o => { const ref = F.fs.doc(F.db, 'foyers', code, o.col, o.id); if (o.data) b.set(ref, o.data); else b.delete(ref); });
        await b.commit();
      }
    },
    stop() { unsubs.splice(0).forEach(u => u()); },
  };
}
async function syncStart(code, be) {
  sync.code = code; sync.ready = false; sync.first = {}; setStatus('connecting');
  try {
    sync.be = be || makeBackend(code); if (!be) await sync.be.init();
    sync.ready = true; syncPersist();
    syncPush(); // envoie ce qui a changé hors ligne
    sync.be.listen(syncApply, e => setStatus('error', (e && (e.code || e.message)) || 'écoute interrompue'));
    if (sync.status === 'connecting') setStatus('ok');
    return true;
  } catch (e) { sync.ready = false; sync.be = null; setStatus('error', 'connexion impossible (' + ((e && (e.code || e.message)) || 'réseau') + ')'); return false; }
}
function syncReset() { if (sync.be && sync.be.stop) sync.be.stop(); clearTimeout(sync.timer); sync = { code: '', status: 'off', msg: '', be: null, ready: false, shadow: {}, timer: null, first: {}, pending: 0 }; try { localStorage.removeItem(SYNC_KEY); } catch (e) { /* rien */ } setStatus('off'); }
function syncCardHtml() {
  if (!sync.code) return `<div class="card"><h2>Partage à plusieurs</h2>
    <p>Partage listes, catalogue et tickets en temps réel avec ta famille, sans compte. Un téléphone crée le foyer et donne le code ; les autres le rejoignent avec ce code.</p>
    <div class="row"><button class="pri" data-act="syncCreate">Créer le foyer</button><button class="sec" data-act="syncJoin">Rejoindre un foyer</button></div></div>`;
  return `<div class="card"><h2>Partage à plusieurs</h2>
    <p>Code du foyer : <b class="code">${esc(showCode(sync.code))}</b></p>
    <p id="syncState">${esc(STATUS_TXT[sync.status] + (sync.msg ? ' : ' + sync.msg : ''))}</p>
    <p class="hint">Le code donne accès à toutes les données du foyer : ne le partage qu'avec ta famille. Les images de tickets restent sur le téléphone qui les a ajoutées (Drive à venir).</p>
    <div class="row"><button class="sec" data-act="syncCopy">Copier le code</button><button class="sec" data-act="syncRetry">Resynchroniser</button></div>
    <div class="row"><button class="sec danger" data-act="syncLeave">Quitter le foyer</button></div></div>`;
}


/* ---------- Sauvegarde sur Google Drive (depuis un seul téléphone) ---------- */
// Accès limité aux fichiers créés par l'appli (portée drive.file). Les images ne sont envoyées que depuis ce téléphone ;
// les autres téléphones voient 📎 mais n'ouvrent pas l'image. Seul le propriétaire du Drive l'ouvre.
const GOOGLE_CLIENT_ID = '163280160875-e3ml082aeieji23312rj1cad07u87fcv.apps.googleusercontent.com'; // même client Google que les autres applis (origine catoufr.github.io)
const DRIVE_KEY = 'courses.drive', DRIVE_FOLDER = 'Courses - sauvegarde';
const driveCfg = () => { try { return JSON.parse(localStorage.getItem(DRIVE_KEY)) || {}; } catch (e) { return {}; } };
const driveSave = c => { try { localStorage.setItem(DRIVE_KEY, JSON.stringify(c)); } catch (e) { /* plein */ } };
const driveReady = () => /^\d+-[\w-]+\.apps\.googleusercontent\.com$/.test(GOOGLE_CLIENT_ID);
let gTok = { token: '', exp: 0 };
function loadGis() {
  if (globalThis.google && globalThis.google.accounts && globalThis.google.accounts.oauth2) return Promise.resolve();
  return new Promise((res, rej) => {
    const sc = document.createElement('script'); sc.src = 'https://accounts.google.com/gsi/client'; sc.async = true;
    sc.onload = () => res(); sc.onerror = () => rej(new Error('connexion à Google impossible')); document.head.appendChild(sc);
  });
}
async function driveToken() {
  if (gTok.token && Date.now() < gTok.exp) return gTok.token;
  await loadGis();
  return new Promise((res, rej) => {
    const tc = globalThis.google.accounts.oauth2.initTokenClient({
      client_id: GOOGLE_CLIENT_ID, scope: 'https://www.googleapis.com/auth/drive.file',
      callback: r => { if (r.error) rej(new Error(r.error)); else { gTok = { token: r.access_token, exp: Date.now() + ((r.expires_in || 3600) - 60) * 1000 }; res(gTok.token); } },
      error_callback: e => rej(new Error((e && e.type) || 'autorisation annulée')),
    });
    tc.requestAccessToken({ prompt: '' });
  });
}
async function gfetch(url, opt = {}) {
  const tok = await driveToken();
  const r = await fetch(url, { ...opt, headers: { ...(opt.headers || {}), Authorization: 'Bearer ' + tok } });
  if (!r.ok) { let m = r.status; try { const j = await r.json(); m = (j.error && j.error.message) || m; } catch (e) { /* rien */ } throw new Error('Drive : ' + m); }
  return r.json();
}
async function driveFolder(cfg) {
  if (cfg.folderId) { try { const f = await gfetch('https://www.googleapis.com/drive/v3/files/' + cfg.folderId + '?fields=id,trashed'); if (!f.trashed) return cfg.folderId; } catch (e) { /* recréé ci-dessous */ } }
  const q = encodeURIComponent("mimeType='application/vnd.google-apps.folder' and name='" + DRIVE_FOLDER + "' and trashed=false");
  const l = await gfetch('https://www.googleapis.com/drive/v3/files?fields=files(id)&q=' + q);
  if (l.files && l.files.length) return l.files[0].id;
  const f = await gfetch('https://www.googleapis.com/drive/v3/files?fields=id', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: DRIVE_FOLDER, mimeType: 'application/vnd.google-apps.folder' }) });
  return f.id;
}
// Envoie (ou met à jour si fileId) un fichier dans le dossier : multipart metadata + contenu.
async function driveUpload(folder, name, blob, fileId) {
  const b = 'courses' + Math.random().toString(36).slice(2);
  const meta = JSON.stringify(fileId ? { name } : { name, parents: [folder] });
  const body = new Blob([`--${b}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${meta}\r\n--${b}\r\nContent-Type: ${blob.type || 'application/octet-stream'}\r\n\r\n`, blob, `\r\n--${b}--`]);
  const url = 'https://www.googleapis.com/upload/drive/v3/files' + (fileId ? '/' + fileId : '') + '?uploadType=multipart&fields=id';
  return gfetch(url, { method: fileId ? 'PATCH' : 'POST', headers: { 'Content-Type': 'multipart/related; boundary=' + b }, body });
}
const safeName = x => String(x).replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim();
const extOf = b => b.type === 'application/pdf' ? 'pdf' : b.type === 'image/png' ? 'png' : 'jpg';
function driveMsg(m) { const el = $('#driveState'); if (el) el.textContent = m; }
let driveBusy = false;
async function driveBackup(all) {
  if (driveBusy) return; driveBusy = true;
  const cfg = driveCfg();
  try {
    driveMsg('Connexion à Google…');
    cfg.folderId = await driveFolder(cfg); driveSave(cfg);
    // 1. données (catalogue, listes, historique, tickets) : un fichier par jour
    driveMsg('Envoi des données…');
    const day = today(); cfg.dataFiles = cfg.dataFiles || {};
    const data = new Blob([JSON.stringify(S)], { type: 'application/json' });
    const r = await driveUpload(cfg.folderId, 'courses-donnees-' + day + '.json', data, cfg.dataFiles[day]);
    cfg.dataFiles[day] = r.id; driveSave(cfg);
    // 2. images des tickets présentes sur ce téléphone
    let sent = 0, missing = 0;
    const todo = S.tickets.filter(t => t.hasImg && (all || !t.driveId));
    for (let k = 0; k < todo.length; k++) {
      const t = todo[k]; driveMsg(`Images : ${k + 1} / ${todo.length}…`);
      const blob = await imgs.get(t.id); if (!blob) { missing++; continue; }
      const f = await driveUpload(cfg.folderId, safeName(`${t.date} ${t.store} ${fmt(t.total)}€ ${t.id}`) + '.' + extOf(blob), blob);
      t.driveId = f.id; sent++; save();
    }
    cfg.last = Date.now(); driveSave(cfg);
    const m = `Sauvegarde terminée : données + ${sent} image${sent > 1 ? 's' : ''} envoyée${sent > 1 ? 's' : ''}` + (missing ? `, ${missing} absente${missing > 1 ? 's' : ''} de ce téléphone` : '') + '.';
    driveMsg(m); toast('Sauvegarde Drive terminée'); render(); driveMsg(m);
  } catch (e) { driveMsg('Échec : ' + ((e && e.message) || e)); toast('Sauvegarde Drive : échec'); }
  finally { driveBusy = false; }
}
function driveCardHtml() {
  const c = driveCfg();
  const last = c.last ? 'Dernière sauvegarde : ' + new Date(c.last).toLocaleString('fr-FR') : 'Aucune sauvegarde pour le moment.';
  const n = S.tickets.filter(t => t.hasImg && !t.driveId).length;
  return `<div class="card"><h2>Sauvegarde sur Drive</h2>
    <p>Envoie dans un dossier « ${DRIVE_FOLDER} » de ton Drive une copie des données (catalogue, listes, historique, tickets) et des images de tickets enregistrées sur ce téléphone. Les autres téléphones ne reçoivent pas les images.</p>
    ${driveReady() ? '' : '<p class="err">Connexion Google pas encore configurée dans l\'appli.</p>'}
    <p id="driveState" class="hint">${esc(last)}${n ? ' · ' + n + ' image' + (n > 1 ? 's' : '') + ' à envoyer' : ''}</p>
    <div class="row"><button class="pri" data-act="driveBackup">Sauvegarder sur Drive</button>${c.folderId ? `<a class="sec btn" href="https://drive.google.com/drive/folders/${esc(c.folderId)}" target="_blank" rel="noopener">Ouvrir le dossier</a>` : ''}</div>
    ${S.tickets.some(t => t.driveId) ? '<div class="row"><button class="sec" data-act="driveAll">Tout renvoyer</button></div>' : ''}</div>`;
}

/* ---------- Tickets de caisse : outils ---------- */
const num = v => { if (v == null || v === '') return 0; const n = parseFloat(String(v).replace(',', '.').replace(/[^\d.\-]/g, '')); return isFinite(n) ? n : 0; };
const r2 = n => Math.round(n * 100) / 100;
const fmt = n => r2(n).toFixed(2).replace('.', ',');
const today = () => new Date().toLocaleDateString('sv-SE');
const prodByNorm = n => { const k = norm(n); return k ? S.products.find(p => norm(p.name) === k) : null; };
const mapGet = (store, label) => { const m = S.labelMap[norm(store)]; const id = m && m[norm(label)]; return id && prodById(id) ? id : null; };
const mapSet = (store, label, pid) => { const s = norm(store), l = norm(label); if (!s || !l) return; (S.labelMap[s] = S.labelMap[s] || {})[l] = pid; };
function matchCat(r) {
  const k = norm(r); if (!k) return 'Autre';
  return S.categories.find(c => norm(c) === k) || S.categories.find(c => norm(c).includes(k) || k.includes(norm(c))) || guessCategory(r, S.categories) || 'Autre';
}
// Magasins où chaque produit a été acheté (tickets importés et courses terminées avec un magasin choisi).
function storeIndex() {
  const m = {};
  S.history.forEach(h => { if (h.storeId) (m[h.productId] = m[h.productId] || new Set()).add(h.storeId); });
  return m;
}
function lastPrices(sid) {
  const out = {};
  S.tickets.filter(t => !sid || t.storeId === sid).sort((a, b) => a.date.localeCompare(b.date)).forEach(t => t.lines.forEach(l => { out[l.productId] = { price: l.unitPrice, store: t.store }; }));
  return out;
}
async function copyText(t) {
  try { await navigator.clipboard.writeText(t); return true; } catch (e) { /* repli ci-dessous */ }
  const ta = document.createElement('textarea'); ta.value = t; document.body.appendChild(ta); ta.select();
  let ok = false; try { ok = document.execCommand('copy'); } catch (e) { } ta.remove(); return ok;
}

// Consignes à donner à l'IA (Gemini ou Claude) avec la photo du ticket.
function parseDate(v) {
  const t = String(v || '').trim(); let m, y, mo, d;
  if ((m = t.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/))) { y = m[1]; mo = m[2]; d = m[3]; }
  else if ((m = t.match(/^(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{4}|\d{2})(?!\d)/))) { d = m[1]; mo = m[2]; y = m[3].length === 2 ? '20' + m[3] : m[3]; }
  else return '';
  if (+mo < 1 || +mo > 12 || +d < 1 || +d > 31) return '';
  return `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}
// Les eTickets téléchargés portent souvent la date dans le nom du fichier (ex. Ticket_de_caisse_27072026-185033.pdf).
function fileDate(name) {
  const m = String(name || '').match(/(?<!\d)(\d{2})[-_.]?(\d{2})[-_.]?(20\d{2})(?!\d)/);
  return m ? parseDate(`${m[1]}/${m[2]}/${m[3]}`) : '';
}

function buildPrompt(n) {
  n = n || 1;
  const multi = n > 1;
  const head = multi
    ? `Tu reçois ${n} photos ou PDF : chacun est un ticket de caisse de supermarché distinct (enseignes et dates peuvent différer). Extrais les informations de CHAQUE ticket, dans l'ordre où ils te sont donnés, et réponds UNIQUEMENT avec un bloc de code \`\`\`json contenant un JSON valide, sans aucun texte avant ni après (le bloc de code est indispensable : il permet de copier la réponse en un clic). Ce JSON est de la forme { "tickets": [ … ] } avec exactement un objet par ticket (${n} au total), chacun de cette forme :`
    : `Tu reçois la photo ou le PDF d'un ticket de caisse de supermarché. Extrais-en les informations et réponds UNIQUEMENT avec un bloc de code \`\`\`json contenant un JSON valide, sans aucun texte avant ni après (le bloc de code est indispensable : il permet de copier la réponse en un clic), de cette forme :`;
  return `${head}
{
  "magasin": "enseigne du supermarché",
  "magasin_imprime": "nom imprimé en texte en haut du ticket",
  "date": "AAAA-MM-JJ",
  "total": 0.00,
  "nb_lignes": 0,
  "lignes": [
    {
      "designation": "libellé exact imprimé sur le ticket",
      "nom": "nom court et lisible du produit (ex. Lait demi-écrémé 1L)",
      "quantite": 1,
      "unite": "",
      "prix_unitaire": 0.00,
      "montant_ligne": 0.00,
      "remise": 0.00,
      "categorie": "une catégorie de la liste ci-dessous"
    }
  ]
}
Règles :
- "magasin" : la marque de l'enseigne (ex. U, Leclerc, Intermarché, Carrefour). Elle est souvent seulement dans le logo ou dans les marques maison : déduis-la, ne recopie pas le nom de la ville ni de la société. "magasin_imprime" : le nom imprimé en texte en haut du ticket (ville, société…), recopié tel quel.
- "date" : la date de l'achat, au format AAAA-MM-JJ. Elle est souvent en petits caractères tout en bas du ticket, avec l'heure (ex. 27/07/26 18:50:28). Ignore les périodes de promotion ou de validité (« Du … au … »). Si elle est introuvable, mets null.
- Une entrée par produit acheté. Ignore : totaux, TVA, moyens de paiement, rendu monnaie, vignettes ou points de fidélité, éco-participations, lignes d'information.
- Si le même produit apparaît sur plusieurs lignes, regroupe-les en une seule entrée avec la quantité totale.
- "nom" : nom lisible du produit, abréviations développées quand tu en es sûr. "designation" : le libellé abrégé exact du ticket.
- "quantite" : nombre d'articles, ou poids en kg si le produit est vendu au poids (alors "unite" vaut "kg"). Sinon laisse "unite" vide.
- "prix_unitaire" : le montant imprimé à droite d'une ligne est le TOTAL de la ligne. Donne le prix d'UNE unité TTC (ex. « 2 x 1,19 » → 1,19 ; au poids : le prix au kilo, ex. « 0,158 kg x 17,49 €/kg » → quantité 0,158 et prix 17,49), avant remise, avec un point décimal.
- "remise" : réduction liée à ce produit, en nombre positif (0 s'il n'y en a pas). Les remises sont souvent imprimées sur des lignes séparées, parfois à la fin du ticket (ex. « 2EME A -50% MARQUE ») : rattache-les au produit concerné.
- "categorie" : choisis exactement UNE valeur parmi cette liste : ${S.categories.join(' | ')}. Classe chaque produit selon sa nature (ex. « Mousse de foie » → Charcuterie / traiteur). Les titres imprimés sur certains tickets (rayons, familles de produits) peuvent t'aider à choisir, mais ne les recopie pas. En cas de vrai doute, choisis Autre.
- "montant_ligne" : le montant imprimé à droite de la ligne du produit, avant remise (c'est quantité × prix unitaire). Chaque produit a UN libellé, UN montant à droite sur la même ligne et, juste dessous, le détail « N x prix EUR ». Ne décale jamais un montant vers le produit voisin. Un libellé peut contenir plusieurs morceaux abrégés (ex. « KNACK.ORIG.PRC CSN HER.X4 140G » est UN seul produit). Les titres seuls sur une ligne (ex. « FROMAGE LS », « SURGELE SALE ») ne sont pas des produits.
- "nb_lignes" : le nombre indiqué sur le ticket après « Nombre de lignes d'article » (null s'il n'est pas imprimé).
- "total" : le total TTC du ticket après remises (ex. « TOTAL », « MONTANT DU », « TOTAL À PAYER »). Ce n'est ni le montant d'un seul moyen de paiement (CB, titres-restaurant, espèces) ni le nombre d'articles.
- Contrôle avant de répondre, pour chaque ticket : (1) le nombre de lignes lues (avant tout regroupement de doublons) est égal à "nb_lignes" ; (2) pour chaque ligne, quantite × prix_unitaire = montant_ligne ; (3) la somme des montant_ligne moins les remises est égale à "total". Si un contrôle échoue, relis le ticket ligne par ligne et corrige avant de répondre.
- Si une information est illisible, mets null plutôt que d'inventer.`;
}

// Accepte un ticket seul, { "tickets": [...] } ou une liste de tickets : renvoie toujours une liste.
function parseTickets(txt) {
  const t = String(txt || '').trim().replace(/^```(?:json)?/i, '').replace(/```$/, '').trim();
  if (t.includes('libellé exact imprimé')) throw new Error("c'est la consigne, pas la réponse de l'IA");
  const a = t.search(/[\[{]/), b = Math.max(t.lastIndexOf('}'), t.lastIndexOf(']'));
  if (a < 0 || b < a) throw new Error('aucun JSON trouvé');
  const d = JSON.parse(t.slice(a, b + 1));
  const arr = Array.isArray(d) ? d : Array.isArray(d && d.tickets) ? d.tickets : [d];
  const ok = arr.filter(x => x && Array.isArray(x.lignes) && x.lignes.length);
  if (!ok.length) throw new Error('aucune ligne de produit');
  return ok;
}
function parseTicket(txt) { return parseTickets(txt)[0]; }

function buildReview(d, fd) {
  const m1 = String(d.magasin || '').trim(), m2 = String(d.magasin_imprime || '').trim();
  const st = storeByName(m1) || storeByName(m2);
  const store = st ? st.name : (m1 || m2);
  const printed = [m1, m2].filter(Boolean);
  const raw = d.lignes.map(l => {
    const label = String(l.designation || l.nom || '').trim();
    const nom = String(l.nom || l.designation || '').trim();
    const mapped = mapGet(store, label);
    const p = (mapped && prodById(mapped)) || prodByNorm(nom);
    const rc = String(l.categorie ?? l.rayon ?? '').trim();
    const ai = rc && !/^(null|undefined|-)$/i.test(rc) ? matchCat(rc) : '';
    // Produit déjà classé : on garde sa catégorie. Produit nouveau, ou resté dans « Autre » : catégorie proposée par l'IA.
    const known = p && p.category && p.category !== 'Autre';
    const cat = known ? p.category : (ai || (p && p.category) || 'Autre');
    return {
      on: true, label, nom: p ? p.name : nom, cat,
      qty: num(l.quantite) || 1, unit: String(l.unite || '').trim(), price: num(l.prix_unitaire), disc: Math.abs(num(l.remise)),
      warr: false, wm: 24,
      amt: l.montant_ligne == null || l.montant_ligne === '' ? null : num(l.montant_ligne),
    };
  });
  // Un même produit imprimé sur plusieurs lignes est regroupé (quantités et remises additionnées).
  const lines = [], idx = {};
  raw.forEach(l => {
    const k = norm(l.label || l.nom) + '|' + l.price + '|' + norm(l.unit);
    if (idx[k] != null) { const m = lines[idx[k]]; m.qty = Math.round((m.qty + l.qty) * 1000) / 1000; m.disc = r2(m.disc + l.disc); if (m.amt != null && l.amt != null) m.amt = r2(m.amt + l.amt); else m.amt = null; if (m.cat === 'Autre' && l.cat !== 'Autre') m.cat = l.cat; }
    else { idx[k] = lines.length; lines.push(l); }
  });
  const date = parseDate(d.date) || fd || today();
  const nb = d.nb_lignes == null ? 0 : Math.round(num(d.nb_lignes));
  return { store, printed, date, total: num(d.total), lines, nb, rawCount: raw.length };
}

function shrinkImage(file, max = 2200) {
  return new Promise(res => {
    const img = new Image(); const url = URL.createObjectURL(file);
    img.onload = () => {
      try {
        const k = Math.min(1, max / Math.max(img.width, img.height));
        const c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        c.toBlob(b => { URL.revokeObjectURL(url); res(b ? new File([b], 'ticket.jpg', { type: 'image/jpeg' }) : file); }, 'image/jpeg', 0.85);
      } catch (e) { URL.revokeObjectURL(url); res(file); }
    };
    img.onerror = () => { URL.revokeObjectURL(url); res(file); };
    img.src = url;
  });
}
async function loadPhoto(f) {
  const pdf = f.type === 'application/pdf' || /\.pdf$/i.test(f.name || '');
  if (!pdf && !/^image\//.test(f.type || '') && !/\.(jpe?g|png|webp|heic|heif|gif|bmp)$/i.test(f.name || '')) { toast('Fichier non pris en charge : choisis un PDF ou une image'); return false; }
  const out = pdf ? f : await shrinkImage(f);
  imp.photos.push({ file: out, url: pdf ? null : URL.createObjectURL(out), isPdf: pdf, name: f.name || (pdf ? 'ticket.pdf' : 'ticket.jpg'), fileDate: fileDate(f.name) });
  return true;
}
async function attachImage(id, f) {
  const t = S.tickets.find(x => x.id === id); if (!t) return;
  const pdf = f.type === 'application/pdf' || /\.pdf$/i.test(f.name || '');
  if (!pdf && !/^image\//.test(f.type || '')) { toast('Choisis un PDF ou une image'); return; }
  await imgs.put(id, pdf ? f : await shrinkImage(f)); t.hasImg = true; save(); toast('Ticket joint'); closeModal(); render();
}
async function loadPhotos(files) { for (const f of files) await loadPhoto(f); render(); }

// Au retour depuis Claude ou Gemini : si le presse-papiers contient la réponse, on remplit le formulaire.
async function checkClipboardForTicket() {
  if (!imp.waiting || imp.review) return;
  try {
    const t = await navigator.clipboard.readText();
    if (!/"lignes"/.test(t)) return;
    const list = parseTickets(t);
    imp.json = t; startQueue(list); tab = 'tickets';
    render(); window.scrollTo(0, 0); toast(list.length > 1 ? list.length + ' tickets reconnus' : 'Ticket reconnu');
  } catch (e) { /* pas de droit de lecture ou pas encore la réponse : l'utilisateur colle à la main */ }
}

/* ---------- Vues ---------- */
const newImp = () => ({ photos: [], queue: [], pos: 0, total: 0, review: null, json: '', error: '', waiting: false });
let imp = newImp();
// Charge le ticket suivant de la file (construit à ce moment pour tenir compte des produits déjà créés).
function showNext() { const q = imp.queue[0]; imp.review = q ? buildReview(q.d, q.fd) : null; }
function startQueue(list) {
  const n = imp.photos.length;
  imp.queue = list.map((d, i) => ({ d, ph: n === list.length ? imp.photos[i] : null, fd: n === list.length && imp.photos[i] ? imp.photos[i].fileDate : '' }));
  imp.total = list.length; imp.error = ''; imp.waiting = false; showNext();
}
function resetImp() { imp.photos.forEach(p => { if (p.url) URL.revokeObjectURL(p.url); }); imp = newImp(); }

function render() {
  const av = $('#appVer'); if (av) av.textContent = 'v' + APP_VERSION;
  document.querySelectorAll('#tabs button').forEach(b => b.classList.toggle('on', b.dataset.tab === tab));
  const v = $('#view');
  v.innerHTML = tab === 'lists' ? viewLists() : tab === 'catalog' ? viewCatalog() : tab === 'tickets' ? viewTickets() : tab === 'warranty' ? viewWarranty() : viewData();
}

// Catégories repliées au chargement ; l'état (ouvert/fermé) dure jusqu'au rechargement de l'appli.
const openCats = { lists: new Set(), catalog: new Set(), sugg: new Set() };
function catSection(view, c, count, body, force) {
  const open = force || openCats[view].has(c);
  return `<section><button class="cath" data-act="toggleCat" data-v="${view}" data-c="${esc(c)}" aria-expanded="${open}"><span>${open ? '▾' : '▸'} ${esc(c)}</span><em>${count}</em></button>${open ? body : ''}</section>`;
}
function catsOf(view) {
  const set = new Set();
  if (view === 'lists') curList().items.forEach(i => { const p = prodById(i.productId); set.add(p ? groupOf(p) : 'Autre'); });
  else if (view === 'sugg') suggestions(activeStore()).forEach(x => set.add(groupOf(prodById(x.id))));
  else { const idx = storeIndex(); S.products.forEach(p => { if (!catStoreF || (idx[p.id] && idx[p.id].has(catStoreF))) set.add(groupOf(p)); }); }
  return [...set];
}
function expandBar(view) {
  const names = catsOf(view); if (names.length < 2) return '';
  const all = names.every(c => openCats[view].has(c));
  return `<div class="expbar"><button class="sec sm" data-act="expandAll" data-v="${view}">${all ? 'Tout réduire' : 'Tout développer'}</button></div>`;
}

function itemRow(i) {
  const p = prodById(i.productId);
  const u = p && p.unit ? ' ' + esc(p.unit) : '';
  const sub = (u ? u.trim() : '') + (i.note ? (u ? ' · ' : '') + esc(i.note) : '') + (i.status === 'unavailable' ? (u || i.note ? ' · ' : '') + 'indisponible' : '') || '&nbsp;';
  const mark = i.status === 'cart' ? '✔' : i.status === 'unavailable' ? '✖' : '';
  return `<div class="item ${i.status}">
    <button class="chk" data-act="toggle" data-id="${i.id}" aria-label="Dans le caddie">${mark}</button>
    <div class="txt" data-act="edit" data-id="${i.id}"><b>${esc(p ? p.name : '?')}</b><span>${sub}</span></div>
    <div class="qty"><button class="ic sm" data-act="qtyDown" data-id="${i.id}" aria-label="Moins">−</button><b>${i.qty}</b><button class="ic sm" data-act="qtyUp" data-id="${i.id}" aria-label="Plus">＋</button></div>
    <button class="ic sm" data-act="unavail" data-id="${i.id}" title="Indisponible" aria-label="Indisponible">⊘</button>
    <button class="ic sm" data-act="rmItem" data-id="${i.id}" title="Retirer" aria-label="Retirer de la liste">🗑</button>
  </div>`;
}

function viewLists() {
  const L = curList();
  const opts = S.lists.map(l => `<option value="${l.id}" ${l.id === L.id ? 'selected' : ''}>${esc(l.name)}</option>`).join('');
  const idx0 = storeIndex(), sid0 = activeStore();
  // Avec un magasin choisi : produits qu'on y a achetés + produits jamais achetés avec un magasin connu. Sans magasin : tout le catalogue.
  const dl = S.products.filter(p => !sid0 || !idx0[p.id] || idx0[p.id].has(sid0)).map(p => `<option value="${esc(p.name)}">`).join('');
  const total = L.items.length;
  const done = L.items.filter(i => i.status === 'cart').length;
  const sid = activeStore();
  const storeOpts = '<option value="">🏬 Aucun magasin</option>' + S.stores.map(s => `<option value="${s.id}" ${s.id === sid ? 'selected' : ''}>🏬 ${esc(s.name)}</option>`).join('');
  let h = `<div class="bar"><select id="listSel">${opts}</select>
    <button class="ic" data-act="newList" aria-label="Nouvelle liste">＋</button>
    <button class="ic" data-act="listMenu" aria-label="Menu de la liste">⋯</button></div>
    <div class="bar"><select id="storeSel" aria-label="Magasin">${storeOpts}</select></div>
    ${sid ? '<p class="hint">Articles rangés par catégorie. L\'ordre par rayon du magasin viendra avec le plan.</p>' : ''}
    <form id="addForm" class="add" autocomplete="off">
      <input id="addName" list="prodList" placeholder="Ajouter un article…" required>
      <datalist id="prodList">${dl}</datalist>
      <input id="addQty" type="number" min="1" value="1" inputmode="numeric" aria-label="Quantité">
      ${catSelect('addCat', 'Autre')}
      <button class="pri">Ajouter</button>
    </form>`;

  const sug = suggestions(sid);
  if (sug.length) {
    const sg = {}; sug.forEach(x => { const c = groupOf(prodById(x.id)); (sg[c] = sg[c] || []).push(x); });
    h += `<div class="card"><button class="cath" data-act="toggleSugg" aria-expanded="${suggOpen}"><span>${suggOpen ? '▾' : '▸'} Suggestions${sid ? ' · ' + esc(storeById(sid).name) : ''}</span><em>${sug.length}</em></button>`;
    if (suggOpen) {
      h += `<p>Tes achats habituels${sid ? ' dans ce magasin' : ''}, pas encore sur la liste :</p>` + expandBar('sugg') +
        orderedCats(Object.keys(sg)).filter(c => sg[c]).map(c => catSection('sugg', c, sg[c].length,
          `<div class="chips">` + sg[c].map(x => `<button class="chip" data-act="addSug" data-id="${x.id}">+ ${esc(prodById(x.id).name)}</button>`).join('') + `</div>`)).join('');
    }
    h += `</div>`;
  }

  if (total) h += `<div class="progress">${done} / ${total} dans le caddie</div>`;
  const groups = {};
  L.items.forEach(i => { const p = prodById(i.productId); const c = p ? groupOf(p) : 'Autre'; (groups[c] = groups[c] || []).push(i); });
  const rank = { todo: 0, cart: 1, unavailable: 2 };
  let secs = '';
  orderedCats(Object.keys(groups)).forEach(c => {
    const arr = groups[c]; if (!arr) return;
    arr.sort((a, b) => rank[a.status] - rank[b.status]);
    secs += catSection('lists', c, arr.length, arr.map(itemRow).join(''));
  });
  h += expandBar('lists') + secs;
  if (!total) h += `<p class="empty">Liste vide. Ajoute un article ci-dessus.</p>`;
  if (done) h += `<button class="sec finish" data-act="finish">Terminer les courses (${done} article${done > 1 ? 's' : ''} pris)</button>`;
  return h;
}

function catListHtml(q) {
  q = q.toLowerCase();
  const idx = storeIndex();
  const ps = S.products.filter(p => p.name.toLowerCase().includes(q) && (!catStoreF || (idx[p.id] && idx[p.id].has(catStoreF)))).sort((a, b) => a.name.localeCompare(b.name, 'fr'));
  if (!ps.length) return `<p class="empty">${catStoreF ? 'Aucun produit acheté dans cette enseigne.' : S.products.length ? 'Aucun résultat.' : 'Catalogue vide. Il se remplit tout seul quand tu ajoutes des articles aux listes.'}</p>`;
  const g = {}; ps.forEach(p => { const k = groupOf(p); (g[k] = g[k] || []).push(p); });
  const lp = lastPrices(catStoreF);
  return orderedCats(Object.keys(g)).filter(c => g[c]).map(c => catSection('catalog', c, g[c].length,
    g[c].map(p =>
      `<div class="item"><div class="txt" data-act="editProd" data-id="${p.id}"><b>${esc(p.name)}</b><span>${p.unit ? esc(p.unit) : 'sans unité'}${lp[p.id] ? ' · ' + fmt(lp[p.id].price) + ' € · ' + esc(lp[p.id].store) : ''}</span></div>
       <button class="ic sm" data-act="prodToList" data-id="${p.id}" title="Ajouter à la liste" aria-label="Ajouter à la liste">＋</button></div>`).join(''), !!q)).join('');
}
function viewCatalog() {
  const so = '<option value="">🏬 Toutes les enseignes</option>' + S.stores.map(x => `<option value="${x.id}" ${x.id === catStoreF ? 'selected' : ''}>🏬 ${esc(x.name)}</option>`).join('');
  return `<div class="bar"><input id="catSearch" type="search" placeholder="Rechercher un produit…" value="${esc(catQuery)}">
    <button class="pri" data-act="addProd">＋ Produit</button></div>
    <div class="bar"><select id="catStoreSel" aria-label="Enseigne">${so}</select></div>${expandBar('catalog')}<div id="catList">${catListHtml(catQuery)}</div>`;
}

function viewWarranty() {
  const ws = warranties(), now = today();
  const rows = ws.map(w => {
    const ok = w.end >= now;
    const left = ok ? Math.max(0, Math.round((new Date(w.end) - new Date(now)) / 2629800000)) : 0;
    return `<div class="card wcard ${ok ? '' : 'exp'}"><b>${esc(w.name)}</b>
      <span>${esc(w.t.store)} · acheté le ${esc(frDate(w.t.date))} · ${fmt(w.l.unitPrice)} €</span>
      <span class="badge ${ok ? 'ok' : 'bad'}">${ok ? 'Sous garantie jusqu\'au ' + frDate(w.end) + ' (≈ ' + left + ' mois)' : 'Garantie expirée le ' + frDate(w.end)}</span>
      <div class="row">${w.t.hasImg ? `<button class="sec" data-act="tkView" data-id="${w.t.id}">Ouvrir le ticket</button><button class="sec" data-act="tkPrint" data-id="${w.t.id}">🖨 Imprimer</button>` : `<button class="sec" data-act="tkAttach" data-id="${w.t.id}">📎 Joindre le ticket</button>`}
        <button class="sec" data-act="tkOpen" data-id="${w.t.id}">Modifier</button></div></div>`;
  }).join('');
  return `<div class="card"><h2>Équipements sous garantie</h2>
    <p>Pour ajouter un équipement : coche « 🛡 Sous garantie » à l'import d'un ticket, ou ouvre un ticket déjà importé (onglet Tickets) et coche la ligne.</p></div>
    ${rows || '<p class="empty">Aucun équipement pour le moment.</p>'}`;
}
function viewTickets() {
  if (imp.review) return viewReview();
  const tl = S.tickets.slice().sort((a, b) => b.date.localeCompare(a.date)).map(t =>
    `<div class="item"><div class="txt" data-act="tkOpen" data-id="${t.id}"><b>${esc(t.store)} · ${esc(frDate(t.date))}</b><span>${t.lines.length} article${t.lines.length > 1 ? 's' : ''} · ${fmt(t.total)} €${t.lines.some(l => l.warranty) ? ' · 🛡 ' + t.lines.filter(l => l.warranty).length : ''}${t.hasImg ? ' · 📎' + (t.driveId ? '☁' : '') : ''}</span></div>
     <button class="ic sm" data-act="tkDel" data-id="${t.id}" aria-label="Supprimer le ticket">✕</button></div>`).join('')
    || '<p class="empty">Aucun ticket importé.</p>';
  return `<div class="card"><h2>Ticket de caisse</h2>
      <p>Prends un ticket en photo, ou choisis un ou plusieurs fichiers : images ou PDF (eTickets). Tu peux mélanger des tickets de dates et de magasins différents : l'IA les lit tous d'un coup. Les images sont réduites avant l'envoi.</p>
      <input type="file" id="tkCam" accept="image/*" capture="environment" hidden>
      <input type="file" id="tkFile" multiple hidden>
      <div class="row"><button class="pri" data-act="tkCam">📷 Photo</button><button class="sec" data-act="tkFile">📄 Fichiers (PDF, images)</button></div>
      ${imp.photos.map((ph, i) => `<div class="tkph">${ph.url ? `<img src="${ph.url}" alt="Ticket ${i + 1}">` : '<span class="pdf">📄</span>'}<span class="nm">${esc(ph.name)}</span><button class="ic sm" data-act="tkRemove" data-id="${i}" aria-label="Retirer">✕</button></div>`).join('')}
      ${imp.photos.length > 1 ? `<p class="hint">${imp.photos.length} tickets prêts à analyser ensemble.</p>` : ''}</div>
    <div class="card"><h2>Lire le ticket avec une IA</h2>
      <p>Ajoute d'abord les tickets ci-dessus. Puis :<br>
      <b>1.</b> « Analyser avec Claude ou Gemini » copie la consigne et envoie les tickets vers l'appli que tu choisis.
      <b>2.</b> Dans l'appli, colle la consigne si elle n'apparaît pas, puis touche « copier » sur la réponse.
      <b>3.</b> Reviens ici : le formulaire se remplit tout seul (sinon, touche « Coller la réponse »). Vérifie, corrige, valide : les tickets s'enchaînent un par un.</p>
      <button class="pri wide" data-act="tkAnalyze">Analyser avec Claude ou Gemini</button>
      <div class="two"><button class="sec" data-act="tkCopy">Copier la consigne</button><button class="sec" data-act="tkOpenClaude">Ouvrir Claude</button></div>
      <button class="sec wide" data-act="tkOpenGemini">Ouvrir Gemini</button>
      <button class="sec wide" data-act="tkPaste">Coller la réponse</button>
      <details ${imp.json || imp.error ? 'open' : ''}><summary>Coller la réponse à la main</summary>
        <textarea id="tkJson" rows="5" placeholder="Colle ici le JSON de l'IA">${esc(imp.json)}</textarea>
        <button class="sec wide" data-act="tkParse">Analyser cette réponse</button></details>
      ${imp.error ? `<p class="err">${esc(imp.error)}</p>` : ''}</div>
    <div class="card"><h2>Tickets importés</h2>${tl}</div>`;
}

// Ligne suspecte : quantité × prix ne donne pas le montant imprimé sur le ticket (décalage de lecture de l'IA).
const lineWarn = l => l.amt != null && Math.abs(l.qty * l.price - l.amt) > 0.03;
function reviewTotals() {
  const sum = r2(imp.review.lines.filter(l => l.on).reduce((s, l) => s + (l.qty * l.price - l.disc), 0));
  return { sum, diff: r2(sum - (imp.review.total || 0)) };
}
function sumHtml() {
  const { sum, diff } = reviewTotals(); const R = imp.review;
  if (!R.total) return `Somme des lignes : ${fmt(sum)} €`;
  return `Somme des lignes : ${fmt(sum)} € · ticket : ${fmt(R.total)} € ` + (Math.abs(diff) <= 0.05 ? '✔' : `<b class="warn">écart ${fmt(diff)} €</b>`);
}
function viewReview() {
  const R = imp.review;
  const stores = S.stores.map(x => `<option value="${esc(x.name)}">`).join('');
  const st = storeByName(R.store);
  const rows = R.lines.map((l, i) => {
    const p = prodByNorm(l.nom);
    const cats = (S.categories.includes(l.cat) ? S.categories : [...S.categories, l.cat]).map(c => `<option ${c === l.cat ? 'selected' : ''}>${esc(c)}</option>`).join('');
    return `<div class="rl ${l.on ? '' : 'off'}">
      <label class="rhead"><input type="checkbox" data-rf="on" data-i="${i}" ${l.on ? 'checked' : ''}><span class="lab">${esc(l.label)}</span><span class="badge bad" id="lw${i}" ${lineWarn(l) ? '' : 'hidden'} title="quantité × prix ≠ montant du ticket">⚠ montant</span>${l.cat === 'Autre' ? '<span class="badge prop">à classer</span>' : ''}<span class="badge ${p ? 'ok' : 'new'}">${p ? 'existe' : 'nouveau'}</span></label>
      <div class="rgrid">
        <input class="full" data-rf="nom" data-i="${i}" value="${esc(l.nom)}" placeholder="Nom du produit">
        <select class="full" data-rf="cat" data-i="${i}" aria-label="Catégorie">${cats}</select>
        <label>Qté<input type="number" step="any" min="0" inputmode="decimal" data-rf="qty" data-i="${i}" value="${l.qty}"></label>
        <label>Prix €<input type="number" step="0.01" min="0" inputmode="decimal" data-rf="price" data-i="${i}" value="${l.price}"></label>
        <label>Remise €<input type="number" step="0.01" min="0" inputmode="decimal" data-rf="disc" data-i="${i}" value="${l.disc}"></label>
        <b class="lt" id="lt${i}">${fmt(l.qty * l.price - l.disc)} €</b>
        <div class="full wr"><label class="wchk"><input type="checkbox" data-rf="warr" data-i="${i}" ${l.warr ? 'checked' : ''}> 🛡 Sous garantie</label>
          <label class="wm">durée <input type="number" min="1" max="240" inputmode="numeric" data-rf="wm" data-i="${i}" value="${l.wm}"> mois</label></div>
      </div></div>`;
  }).join('');
  const many = imp.total > 1; const nth = imp.total - imp.queue.length + 1;
  const btns = `<div class="row"><button class="sec" data-act="tkCancel">${many ? 'Tout annuler' : 'Annuler'}</button>${many ? '<button class="sec" data-act="tkSkip">Ignorer</button>' : ''}<button class="pri" data-act="tkValidate">Valider (${R.lines.filter(l => l.on).length})</button></div>`;
  return `<div class="toprow">${btns}</div><div class="card"><h2>Vérifier le ticket${many ? ` ${nth} / ${imp.total}` : ''}</h2>
      <label class="fl">Magasin<input id="tkStore" list="storeList" value="${esc(R.store)}"></label><datalist id="storeList">${stores}</datalist>
      <div class="two"><label class="fl">Date<input id="tkDate" type="date" value="${esc(R.date)}"></label>
      <label class="fl">Total ticket €<input id="tkTotal" type="number" step="0.01" inputmode="decimal" value="${R.total || ''}"></label></div>
      <p id="tkSum">${sumHtml()}</p>
      ${R.nb && R.rawCount > R.nb ? `<p class="err">L'IA a renvoyé ${R.rawCount} lignes, le ticket en indique ${R.nb} : une ligne est probablement en trop ou coupée en deux.</p>` : ''}
      ${R.lines.some(lineWarn) ? '<p class="err">⚠ Des lignes ont un montant différent du ticket : prix ou nom décalé. Compare avec le ticket.</p>' : ''}
      <p>${st ? 'Magasin connu.' : 'Nouveau magasin : il sera créé à la validation.'} Les produits déjà classés gardent leur catégorie.</p></div>${rows}
    ${btns}`;
}

function reviewInput(t) {
  const R = imp.review; if (!R) return;
  if (t.id === 'tkStore') R.store = t.value;
  else if (t.id === 'tkDate') R.date = t.value;
  else if (t.id === 'tkTotal') R.total = num(t.value);
  else {
    const i = +t.dataset.i, l = R.lines[i], f = t.dataset.rf; if (!l) return;
    if (f === 'on') l.on = t.checked; else if (f === 'warr') l.warr = t.checked; else if (f === 'nom' || f === 'cat') l[f] = t.value; else l[f] = num(t.value);
    if (f === 'nom') { const p2 = prodByNorm(t.value); if (p2 && p2.category && p2.category !== 'Autre') l.cat = p2.category; }
    const lt = $('#lt' + i); if (lt) lt.textContent = fmt(l.qty * l.price - l.disc) + ' €';
    const lw = $('#lw' + i); if (lw) lw.hidden = !lineWarn(l);
  }
  const s = $('#tkSum'); if (s) s.innerHTML = sumHtml();
}

function storeModalHtml(s) {
  const al = (s.aliases || []).length ? esc(s.aliases.join(', ')) : 'aucun';
  return `<h3>🏬 ${esc(s.name)}</h3>
    <p class="note">Noms reconnus sur les tickets : ${al}</p>
    <div class="row"><button class="sec" data-act="stRen">Renommer</button><button class="sec" data-act="stAlias">Noms reconnus</button></div>
    <div class="row"><button class="sec danger" data-act="stDel">Supprimer le magasin</button></div>
    <div class="row"><button class="pri" data-act="close">Fermer</button></div>`;
}
const stRefresh = () => { const s = storeById(stEdit); if (s) modal(storeModalHtml(s)); };

function viewData() {
  const stores = S.stores.map(s => `<div class="cat"><span>🏬 ${esc(s.name)}${(s.aliases || []).length ? ' · ' + esc(s.aliases.join(', ')) : ''}</span>
    <button class="ic sm" data-act="storeEdit" data-id="${s.id}" aria-label="Gérer">✎</button></div>`).join('') || '<p class="empty">Aucun magasin : ils se créent à l\'import du premier ticket.</p>';
  const cats = S.categories.map((c, i) => `<div class="cat"><span>${esc(c)}</span>
    <button class="ic sm" data-act="catUp" data-id="${i}" aria-label="Monter">↑</button>
    <button class="ic sm" data-act="catDown" data-id="${i}" aria-label="Descendre">↓</button>
    <button class="ic sm" data-act="catRen" data-id="${i}" aria-label="Renommer">✎</button>
    ${c === 'Autre' ? '' : `<button class="ic sm" data-act="catDel" data-id="${i}" aria-label="Supprimer">✕</button>`}</div>`).join('');
  return `<div class="card"><h2>Sauvegarde</h2>
      <p>Exporte tes données (listes, catalogue, historique) dans un fichier à ranger sur ton Drive. Import : remplace tout le contenu.</p>
      <div class="row"><button class="pri" data-act="export">Exporter</button><button class="sec" data-act="import">Importer</button></div>
      <input type="file" id="impFile" accept="application/json,.json" hidden></div>
    <div class="card"><h2>Magasins</h2><p>Créés automatiquement à l'import des tickets. Le nom imprimé sur le ticket (ville, société) est mémorisé pour reconnaître le magasin. Les rayons de chaque magasin viendront plus tard.</p>${stores}
      <div class="row"><button class="sec" data-act="storeAdd">＋ Ajouter un magasin</button></div></div>
    <div class="card"><button class="cath" data-act="toggleCats" aria-expanded="${catsOpen}"><span>${catsOpen ? '▾' : '▸'} Catégories</span><em>${S.categories.length}</em></button>
      ${catsOpen ? `<p>Communes à tous les magasins. L'ordre ici est l'ordre d'affichage. L'IA classe les produits dans cette liste : après un changement, recopie la consigne.</p>${cats}
      <div class="row"><button class="sec" data-act="catAdd">＋ Ajouter une catégorie</button></div>` : ''}</div>
    ${syncCardHtml()}
    ${driveCardHtml()}
    <div class="card"><h2>Zone sensible</h2><div class="row"><button class="sec danger" data-act="reset">Tout effacer</button></div></div>
    <p class="empty">${S.products.length} produits · ${S.history.length} achats archivés<br>Version de l'appli : v${APP_VERSION}</p>`;
}

/* ---------- Actions ---------- */
const ACT = {
  toggle(id) { const i = curList().items.find(x => x.id === id); if (!i) return; i.status = i.status === 'cart' ? 'todo' : 'cart'; save(); render(); },
  unavail(id) { const i = curList().items.find(x => x.id === id); if (!i) return; i.status = i.status === 'unavailable' ? 'todo' : 'unavailable'; save(); render(); },
  async syncCreate() {
    if (!confirm('Créer un foyer avec les données de cet appareil ? Un code te sera donné pour les autres téléphones.')) return;
    sync.shadow = {}; const code = genCode();
    if (await syncStart(code)) { toast('Foyer créé'); render(); } else { const m = sync.msg; syncReset(); toast('Échec : ' + m); render(); }
  },
  async syncJoin() {
    const code = cleanCode(prompt('Code du foyer (ex. ABCDE-FGHJK) ?')); if (!code) return;
    if (code.length < 10) { toast('Code trop court'); return; }
    toast('Connexion…');
    let be, docs;
    try { be = makeBackend(code); await be.init(); docs = await be.fetchAll(); } catch (e) { toast('Foyer injoignable : ' + ((e && (e.code || e.message)) || 'réseau')); return; }
    if (!SYNC_COLS.some(c => Object.keys(docs[c] || {}).length)) { toast('Aucun foyer avec ce code'); return; }
    if (!confirm('Remplacer les données de cet appareil par celles du foyer ?')) return;
    S = fresh(); S.lists = []; S.products = []; S.categories = [...DEFAULT_CATS];
    sync.shadow = {};
    SYNC_COLS.forEach(c => { sync.shadow[c] = {}; Object.keys(docs[c] || {}).forEach(id => { applyDoc(c, id, docs[c][id]); sync.shadow[c][id] = dh(docs[c][id]); }); });
    S.lists.forEach(l => { delete l._ph; });
    if (!S.lists.length) S.lists = fresh().lists;
    S.currentList = S.lists[0].id; save();
    if (await syncStart(code, be)) { toast('Foyer rejoint'); tab = 'lists'; render(); } else { toast('Échec : ' + sync.msg); render(); }
  },
  driveBackup() { if (!driveReady()) { toast('Connexion Google à configurer'); return; } driveBackup(false); },
  driveAll() { if (!driveReady()) return; if (confirm('Renvoyer toutes les images vers le Drive, même celles déjà envoyées ?')) driveBackup(true); },
  async syncCopy() { toast((await copyText(showCode(sync.code))) ? 'Code copié' : 'Copie impossible'); },
  syncRetry() { sync.shadow = {}; sync.first = {}; if (sync.be && sync.ready) { syncPush(); toast('Envoi complet lancé'); } else { const c = sync.code; sync.code = ''; syncStart(c).then(() => render()); } },
  syncLeave() { if (!confirm('Quitter le foyer ? Les données restent sur cet appareil mais ne sont plus partagées.')) return; syncReset(); render(); },
  qtyUp(id) { const i = curList().items.find(x => x.id === id); if (!i) return; i.qty++; save(); render(); },
  qtyDown(id) { const i = curList().items.find(x => x.id === id); if (!i || i.qty <= 1) return; i.qty--; save(); render(); },
  rmItem(id) {
    const L = curList(); const k = L.items.findIndex(x => x.id === id); if (k < 0) return;
    const [it] = L.items.splice(k, 1); save(); render();
    toast('Article retiré', () => { L.items.splice(Math.min(k, L.items.length), 0, it); save(); render(); });
  },
  undoToast() { const f = toastUndo; toastUndo = null; $('#toast').hidden = true; if (f) f(); },
  toggleCats() { catsOpen = !catsOpen; render(); },
  toggleSugg() { suggOpen = !suggOpen; render(); },
  toggleCat(_, t) { const set = openCats[t.dataset.v]; const c = t.dataset.c; if (set.has(c)) set.delete(c); else set.add(c); render(); },
  expandAll(_, t) {
    const v = t.dataset.v, set = openCats[v], names = catsOf(v);
    if (names.every(c => set.has(c))) set.clear(); else names.forEach(c => set.add(c));
    render();
  },
  addSug(pid) { addItem(pid, 1); render(); },

  newList() {
    const n = (prompt('Nom de la nouvelle liste ?') || '').trim(); if (!n) return;
    const l = { id: uid(), name: n, items: [], storeId: curList().storeId || null, createdAt: Date.now() };
    S.lists.push(l); S.currentList = l.id; save(); render();
  },
  listMenu() {
    modal(`<h3>${esc(curList().name)}</h3>
      <div class="row"><button class="sec" data-act="listRen">Renommer</button></div>
      <div class="row"><button class="sec" data-act="listClear">Vider la liste</button></div>
      <div class="row"><button class="sec danger" data-act="listDel">Supprimer la liste</button></div>
      <div class="row"><button class="sec" data-act="close">Fermer</button></div>`);
  },
  listRen() {
    const L = curList(); const n = (prompt('Nouveau nom ?', L.name) || '').trim();
    if (n) { L.name = n; save(); } closeModal(); render();
  },
  listClear() {
    if (!confirm('Retirer tous les articles de cette liste ?')) return;
    curList().items = []; save(); closeModal(); render();
  },
  listDel() {
    const L = curList();
    if (S.lists.length === 1) { toast('Il faut garder au moins une liste'); return; }
    if (!confirm(`Supprimer la liste « ${L.name} » ?`)) return;
    S.lists = S.lists.filter(l => l.id !== L.id); S.currentList = S.lists[0].id; save(); closeModal(); render();
  },
  finish() {
    const L = curList(); const got = L.items.filter(i => i.status === 'cart'); if (!got.length) return;
    if (!confirm(`${got.length} article(s) pris seront archivés dans l'historique et retirés de la liste. Continuer ?`)) return;
    const d = Date.now();
    got.forEach(i => { const p = prodById(i.productId); S.history.push({ id: uid(), date: d, productId: i.productId, name: p ? p.name : '?', qty: i.qty, listName: L.name, storeId: L.storeId || null }); });
    L.items = L.items.filter(i => i.status !== 'cart'); save(); render(); toast('Courses archivées');
  },

  edit(id) {
    const i = curList().items.find(x => x.id === id); if (!i) return; const p = prodById(i.productId);
    modal(`<h3>${esc(p ? p.name : '?')}</h3>
      <form id="itemForm" data-id="${i.id}">
        <label>Quantité</label><input id="eQty" type="number" min="1" value="${i.qty}" inputmode="numeric">
        <label>Note (marque, taille…)</label><input id="eNote" value="${esc(i.note)}">
        <label>Catégorie</label>${catSelect('eCat', p ? p.category : 'Autre')}
        <div class="row"><button type="button" class="sec danger" data-act="delItem" data-id="${i.id}">Retirer</button><button class="pri">Enregistrer</button></div>
      </form>`);
  },
  delItem(id) { const L = curList(); L.items = L.items.filter(i => i.id !== id); save(); closeModal(); render(); },

  addProd() { prodForm(null); },
  editProd(id) { prodForm(prodById(id)); },
  prodToList(id) { addItem(id, 1); toast('Ajouté à « ' + curList().name + ' »'); },
  delProd(id) {
    const p = prodById(id); if (!p) return;
    if (!confirm(`Supprimer « ${p.name} » du catalogue ? Il sera aussi retiré des listes.`)) return;
    S.products = S.products.filter(x => x.id !== id);
    S.lists.forEach(l => { l.items = l.items.filter(i => i.productId !== id); });
    save(); closeModal(); render();
  },

  export() {
    const blob = new Blob([JSON.stringify(S, null, 2)], { type: 'application/json' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob);
    a.download = `courses-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  },
  import() { $('#impFile').click(); },
  reset() {
    if (!confirm(sync.code ? 'Tout effacer ? Le foyer est actif : tout sera aussi effacé chez les autres téléphones. Pense à exporter avant.' : 'Tout effacer (listes, catalogue, historique) ? Pense à exporter avant.')) return;
    S = fresh(); save(); render(); toast('Données effacées');
  },

  catAdd() { const n = (prompt('Nom de la catégorie ?') || '').trim(); if (!n || S.categories.includes(n)) return; S.categories.splice(S.categories.length - 1, 0, n); save(); render(); },
  catRen(i) {
    i = +i; const old = S.categories[i]; const n = (prompt('Nouveau nom ?', old) || '').trim();
    if (!n || n === old) return;
    if (S.categories.includes(n)) {
      if (!confirm(`« ${n} » existe déjà : fusionner « ${old} » dedans ?`)) return;
      S.products.forEach(p => { if (p.category === old) p.category = n; }); S.categories.splice(i, 1);
    } else { S.categories[i] = n; S.products.forEach(p => { if (p.category === old) p.category = n; }); }
    save(); render();
  },
  catDel(i) {
    i = +i; const c = S.categories[i]; if (c === 'Autre') return;
    if (!confirm(`Supprimer la catégorie « ${c} » ? Ses produits passent dans « Autre ».`)) return;
    S.products.forEach(p => { if (p.category === c) p.category = 'Autre'; }); S.categories.splice(i, 1); save(); render();
  },
  catUp(i) { i = +i; if (i < 1) return; [S.categories[i - 1], S.categories[i]] = [S.categories[i], S.categories[i - 1]]; save(); render(); },
  catDown(i) { i = +i; if (i >= S.categories.length - 1) return; [S.categories[i + 1], S.categories[i]] = [S.categories[i], S.categories[i + 1]]; save(); render(); },

  tkCam() { $('#tkCam').click(); },
  tkFile() { $('#tkFile').click(); },
  async tkCopy() { toast((await copyText(buildPrompt(imp.photos.length))) ? 'Consigne copiée' : 'Copie impossible'); },
  async tkAnalyze() {
    if (!imp.photos.length) { toast("Ajoute d'abord un ticket (photo ou fichier)"); return; }
    const pr = buildPrompt(imp.photos.length);
    const copied = await copyText(pr); imp.waiting = true;
    const data = { files: imp.photos.map(x => x.file), text: pr, title: 'Tickets de caisse' };
    if (navigator.canShare && navigator.canShare(data)) { try { await navigator.share(data); } catch (e) { /* annulé */ } }
    else toast(copied ? 'Consigne copiée : ouvre Claude ou Gemini et joins les tickets' : 'Partage indisponible');
  },
  async tkOpenClaude() { await copyText(buildPrompt(imp.photos.length)); imp.waiting = true; toast('Consigne copiée : colle-la et joins les tickets'); window.open('https://claude.ai/new', '_blank'); },
  async tkOpenGemini() { await copyText(buildPrompt(imp.photos.length)); imp.waiting = true; toast('Consigne copiée : colle-la et joins les tickets'); window.open('https://gemini.google.com/app', '_blank'); },
  async tkPaste() {
    try { imp.json = await navigator.clipboard.readText(); }
    catch (e) { imp.error = 'Lecture du presse-papiers impossible : colle la réponse à la main ci-dessous.'; render(); return; }
    ACT.tkParse();
  },
  tkParse() {
    try { startQueue(parseTickets(imp.json)); }
    catch (e) { imp.error = 'Réponse non reconnue : ' + e.message; }
    render(); window.scrollTo(0, 0);
  },
  tkRemove(i) { const ph = imp.photos[+i]; if (!ph) return; if (ph.url) URL.revokeObjectURL(ph.url); imp.photos.splice(+i, 1); render(); },
  tkSkip() { imp.queue.shift(); showNext(); if (!imp.review) { resetImp(); tab = 'tickets'; } render(); window.scrollTo(0, 0); },
  tkCancel() { imp.review = null; imp.queue = []; imp.total = 0; render(); },
  tkValidate() {
    const R = imp.review; if (!R) return;
    const storeName = R.store.trim(); if (!storeName) { toast('Indique le magasin'); return; }
    const on = R.lines.filter(l => l.on && l.nom.trim()); if (!on.length) { toast('Aucune ligne sélectionnée'); return; }
    const st = ensureStore(storeName);
    st.aliases = st.aliases || [];
    (R.printed || []).forEach(n => { const o = storeByName(n); if (norm(n) && norm(n) !== norm(st.name) && !o) st.aliases.push(n.trim()); });
    const tid = uid(); const dateMs = new Date(R.date + 'T12:00:00').getTime() || Date.now();
    const lines = []; let created = 0, reclassed = 0;
    on.forEach(l => {
      let p = prodByNorm(l.nom);
      const cat = l.cat && S.categories.includes(l.cat) ? l.cat : (l.cat ? matchCat(l.cat) : 'Autre');
      if (!p) { p = { id: uid(), name: l.nom.trim(), category: cat, unit: l.unit || '', place: {} }; S.products.push(p); created++; }
      else { if (!p.unit && l.unit) p.unit = l.unit; if (p.category !== cat) { p.category = cat; reclassed++; } }
      mapSet(st.name, l.label, p.id);
      lines.push({ label: l.label, productId: p.id, qty: l.qty, unitPrice: l.price, discount: l.disc, lineTotal: r2(l.qty * l.price - l.disc), ...(l.warr ? { warranty: { months: Math.max(1, Math.round(l.wm) || 24) } } : {}) });
      S.history.push({ id: uid(), date: dateMs, productId: p.id, name: p.name, qty: l.qty, listName: 'Ticket ' + st.name, ticketId: tid, storeId: st.id });
    });
    const sum = r2(lines.reduce((s, l) => s + l.lineTotal, 0));
    const ph = imp.queue[0] && imp.queue[0].ph; const tk = { id: tid, store: st.name, storeId: st.id, date: R.date, total: R.total || sum, lines };
    if (ph && ph.file) { tk.hasImg = true; imgs.put(tid, ph.file); }
    S.tickets.push(tk);
    save();
    const msg = `${created} produit${created > 1 ? 's' : ''} créé${created > 1 ? 's' : ''}` + (reclassed ? `, ${reclassed} reclassé${reclassed > 1 ? 's' : ''}` : '');
    imp.queue.shift(); showNext();
    if (imp.review) { render(); window.scrollTo(0, 0); toast(`Ticket enregistré (${msg}). Suivant : ${imp.total - imp.queue.length + 1} / ${imp.total}`); }
    else { resetImp(); tab = 'catalog'; render(); toast(msg); }
  },
  tkOpen(id) {
    const t = S.tickets.find(x => x.id === id); if (!t) return;
    const lines = t.lines.map((l, i) => { const p = prodById(l.productId);
      return `<div class="wl"><label class="wchk"><input type="checkbox" data-wf="on" data-tk="${t.id}" data-i="${i}" ${l.warranty ? 'checked' : ''}> 🛡</label>
        <span class="nm">${esc(p ? p.name : l.label)}</span><span>${fmt(l.lineTotal)} €</span>
        <label class="wm"><input type="number" min="1" max="240" inputmode="numeric" data-wf="m" data-tk="${t.id}" data-i="${i}" value="${l.warranty ? l.warranty.months : 24}"> mois</label></div>`; }).join('');
    modal(`<h3>${esc(t.store)} · ${esc(frDate(t.date))}</h3><p class="note">Coche les lignes qui sont des équipements sous garantie.</p>
      <div class="wlist">${lines}</div>
      <div class="row">${t.hasImg ? `<button class="sec" data-act="tkView" data-id="${t.id}">Ouvrir le ticket</button><button class="sec" data-act="tkPrint" data-id="${t.id}">🖨 Imprimer</button>` : ''}<button class="sec" data-act="tkAttach" data-id="${t.id}">📎 ${t.hasImg ? 'Remplacer' : 'Joindre'} l'image</button></div>
      <div class="row"><button class="pri" data-act="close">Fermer</button></div>`);
  },
  async tkView(id, t, print) {
    const blob = await imgs.get(id);
    if (!blob) {
      const tk = S.tickets.find(x => x.id === id), c = driveCfg();
      if (tk && tk.driveId && c.folderId) { if (!window.open('https://drive.google.com/file/d/' + tk.driveId + '/view', '_blank')) location.href = 'https://drive.google.com/file/d/' + tk.driveId + '/view'; return; }
      toast("Image non disponible sur ce téléphone"); return;
    }
    const url = URL.createObjectURL(blob);
    if (print && blob.type !== 'application/pdf') {
      const w = window.open('', '_blank'); if (!w) { toast('Autorise les fenêtres pour imprimer'); return; }
      w.document.write('<!doctype html><title>Ticket</title><style>body{margin:0}img{max-width:100%}</style><img src="' + url + '" onload="setTimeout(function(){print()},200)">'); w.document.close();
    } else if (!window.open(url, '_blank')) location.href = url;
  },
  tkPrint(id, t) { return ACT.tkView(id, t, true); },
  tkAttach(id) { attachFor = id; const el = $('#tkAttachInput'); if (el) el.click(); },
  tkDel(id) {
    if (!confirm('Supprimer ce ticket et ses achats archivés ? Les produits du catalogue sont conservés.')) return;
    imgs.del(id); S.tickets = S.tickets.filter(t => t.id !== id); S.history = S.history.filter(h => h.ticketId !== id); save(); render();
  },

  storeEdit(id) { if (!storeById(id)) return; stEdit = id; stRefresh(); },
  storeAdd() {
    const n = (prompt('Nom du magasin ?') || '').trim(); if (!n) return;
    const s = ensureStore(n); save(); render(); ACT.storeEdit(s.id);
  },
  stRen() {
    const s = storeById(stEdit); if (!s) return;
    const n = (prompt('Nouveau nom ?', s.name) || '').trim(); if (!n || n === s.name) return;
    const dup = storeByName(n); if (dup && dup.id !== s.id) { toast('Ce magasin existe déjà'); return; }
    const ok = norm(s.name), nk = norm(n);
    if (ok !== nk && S.labelMap[ok]) { S.labelMap[nk] = Object.assign({}, S.labelMap[nk] || {}, S.labelMap[ok]); delete S.labelMap[ok]; }
    s.name = n; S.tickets.forEach(t => { if (t.storeId === s.id) t.store = n; });
    save(); render(); stRefresh();
  },
  stDel() {
    const s = storeById(stEdit); if (!s) return;
    if (!confirm(`Supprimer le magasin « ${s.name} » ? Les tickets et les produits sont conservés.`)) return;
    S.stores = S.stores.filter(x => x.id !== s.id);
    S.lists.forEach(l => { if (l.storeId === s.id) l.storeId = null; });
    S.products.forEach(p => { if (p.place) delete p.place[s.id]; });
    save(); closeModal(); render();
  },
  stAlias() {
    const s = storeById(stEdit); if (!s) return;
    const v = prompt('Noms imprimés sur les tickets de ce magasin (séparés par une virgule) ?', (s.aliases || []).join(', ')); if (v == null) return;
    s.aliases = v.split(',').map(x => x.trim()).filter(x => x && norm(x) !== norm(s.name) && !(storeByName(x) && storeByName(x).id !== s.id));
    save(); render(); stRefresh();
  },

  close() { closeModal(); render(); },
};

function prodForm(p) {
  modal(`<h3>${p ? 'Modifier le produit' : 'Nouveau produit'}</h3>
    <form id="prodForm" data-id="${p ? p.id : ''}">
      <label>Nom</label><input id="pName" value="${esc(p ? p.name : '')}" required>
      <label>Catégorie</label>${catSelect('pCat', p ? p.category : 'Autre')}
      <label>Unité (facultatif : kg, L, boîte…)</label><input id="pUnit" value="${esc(p ? p.unit : '')}">
      <div class="row">${p ? `<button type="button" class="sec danger" data-act="delProd" data-id="${p.id}">Supprimer</button>` : '<button type="button" class="sec" data-act="close">Annuler</button>'}<button class="pri">Enregistrer</button></div>
    </form>`);
}

/* ---------- Événements ---------- */
document.addEventListener('click', e => {
  if (e.target.id === 'modal') { closeModal(); return; }
  const t = e.target.closest('[data-act],[data-tab]'); if (!t) return;
  if (t.dataset.tab) { tab = t.dataset.tab; render(); window.scrollTo(0, 0); return; }
  const fn = ACT[t.dataset.act]; if (fn) fn(t.dataset.id, t);
});

document.addEventListener('submit', e => {
  e.preventDefault();
  const f = e.target;
  if (f.id === 'addForm') {
    const name = $('#addName').value.trim(); if (!name) return;
    const qty = Math.max(1, parseInt($('#addQty').value, 10) || 1);
    let p = prodByName(name);
    if (!p) { p = { id: uid(), name, category: $('#addCat').value, unit: '', place: {} }; S.products.push(p); }
    addItem(p.id, qty); render(); $('#addName').focus();
  } else if (f.id === 'itemForm') {
    const i = curList().items.find(x => x.id === f.dataset.id); if (!i) return;
    i.qty = Math.max(1, parseInt($('#eQty').value, 10) || 1); i.note = $('#eNote').value.trim();
    const p = prodById(i.productId); if (p) p.category = $('#eCat').value;
    save(); closeModal(); render();
  } else if (f.id === 'prodForm') {
    const name = $('#pName').value.trim(); if (!name) return;
    const dup = prodByName(name);
    if (dup && dup.id !== f.dataset.id) { toast('Ce produit existe déjà'); return; }
    let p = f.dataset.id ? prodById(f.dataset.id) : null;
    if (!p) { p = { id: uid(), name, category: 'Autre', unit: '', place: {} }; S.products.push(p); }
    p.name = name; p.category = $('#pCat').value; p.unit = $('#pUnit').value.trim();
    save(); closeModal(); render();
  }
});

document.addEventListener('input', e => {
  const t = e.target;
  if (t.id === 'addName') {
    const p = prodByName(t.value);
    if (p) { const s = $('#addCat'); if (s) s.value = p.category; }
  } else if (t.id === 'catSearch') {
    catQuery = t.value; $('#catList').innerHTML = catListHtml(catQuery);
  } else if (t.id === 'tkJson') {
    imp.json = t.value;
  } else if (imp.review && (t.dataset.rf || /^tk(Store|Date|Total)$/.test(t.id))) {
    reviewInput(t);
  }
});

document.addEventListener('change', e => {
  if (e.target.id === 'listSel') { S.currentList = e.target.value; save(); render(); }
  else if (e.target.id === 'catStoreSel') { catStoreF = e.target.value; render(); }
  else if (e.target.id === 'storeSel') { curList().storeId = e.target.value || null; save(); render(); }
  else if (e.target.dataset && e.target.dataset.wf) {
    const t = S.tickets.find(x => x.id === e.target.dataset.tk), l = t && t.lines[+e.target.dataset.i]; if (!l) return;
    const row = e.target.closest('.wl'); const on = row.querySelector('[data-wf=on]').checked, m = Math.max(1, Math.round(num(row.querySelector('[data-wf=m]').value)) || 24);
    if (on) l.warranty = { months: m }; else delete l.warranty; save();
  } else if (e.target.id === 'tkAttachInput') {
    const f = e.target.files[0]; e.target.value = ''; if (!f || !attachFor) return; attachImage(attachFor, f);
  } else if (e.target.id === 'tkCam' || e.target.id === 'tkFile') {
    const fs = [...e.target.files]; if (!fs.length) return;
    e.target.value = ''; loadPhotos(fs);
  } else if (imp.review && e.target.dataset && (e.target.dataset.rf === 'on' || e.target.dataset.rf === 'nom')) {
    reviewInput(e.target); render();
  }
  else if (e.target.id === 'impFile') {
    const file = e.target.files[0]; if (!file) return;
    const r = new FileReader();
    r.onload = () => {
      try {
        const d = JSON.parse(r.result);
        if (!d || !Array.isArray(d.lists) || !Array.isArray(d.products)) throw new Error('format');
        if (!confirm(sync.code ? 'Remplacer toutes les données actuelles par ce fichier ? Le changement sera aussi appliqué chez toute la famille.' : 'Remplacer toutes les données actuelles par ce fichier ?')) return;
        S = migrate(d); save(); render(); toast('Import terminé');
      } catch (err) { toast('Fichier invalide'); }
    };
    r.readAsText(file); e.target.value = '';
  }
});

document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') checkClipboardForTicket(); });
if (window.addEventListener) window.addEventListener('focus', checkClipboardForTicket);

render();
{
  const cfg = syncCfg();
  if (cfg && cfg.code) { sync.shadow = cfg.shadow || {}; syncStart(cfg.code); }
  if (window.addEventListener) window.addEventListener('online', () => { if (sync.status === 'error' && sync.code && !sync.ready) syncStart(sync.code); });
}
if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
  navigator.serviceWorker.register('sw.js').catch(() => { });
}
