/* Baby Roulette : liens créés, gardés sur l’appareil (rien n’est envoyé à un serveur).

   Pour ne rien perdre, chaque enregistrement est écrit à trois endroits :
     1. localStorage « br-links »          (lecture immédiate)
     2. localStorage « br-links-bak »      (copie de secours si la première est abîmée)
     3. IndexedDB « baby-roulette » / kv    (survit si localStorage est vidé ou plein)
   Chaque copie est un instantané complet { v, rev, saved, items } : au démarrage, la copie valide la plus
   récente gagne et répare les autres (une suppression ne revient donc pas d’une vieille copie).
   Les écritures relisent d’abord la copie la plus récente (autre onglet compris), puis vérifient ce qui a été écrit.
   Le navigateur est prié de rendre le stockage persistant (navigator.storage.persist), et l’export en fichier
   reste la sauvegarde ultime (changement de téléphone, navigation privée, nettoyage du navigateur). */

const KEY = "br-links";
const BAK = "br-links-bak";
const DB_NAME = "baby-roulette";
const DB_STORE = "kv";
const VERSION = 1;
const MAX_ITEMS = 300;
const IDB_TIMEOUT = 2500;

let cache = empty();
let ready = null;
const listeners = new Set();

function empty() {
  return { v: VERSION, rev: 0, saved: 0, items: [] };
}

/* ---------------------------------------------------- Validation */

// Une adresse n’est gardée que si c’est un lien http(s) vers un jeu (#/…) : rien d’autre ne peut finir dans un href
export function safeUrl(value) {
  try {
    const u = new URL(String(value));
    if (u.protocol !== "https:" && u.protocol !== "http:") return null;
    if (!u.hash.startsWith("#/")) return null;
    return u.href;
  } catch {
    return null;
  }
}

const routeOf = url => {
  try { return new URL(url).hash.replace(/^#\/?/, "").split("?")[0]; } catch { return ""; }
};

// Rôle d’un lien d’après son adresse : à jouer, résultats, grand écran, ou résultats + réponses (créateur des pronostics)
export function roleOf(url) {
  const q = (url.split("#")[1] || "").split("?")[1] || "";
  const p = new URLSearchParams(q);
  if (p.get("result") === "1" || p.get("result") === "true") return p.has("a") ? "admin" : p.get("tv") === "1" ? "tv" : "results";
  return "play";
}

function cleanItem(raw) {
  if (!raw || typeof raw !== "object") return null;
  const links = (Array.isArray(raw.links) ? raw.links : [])
    .map(l => {
      const url = safeUrl(l && l.url);
      return url ? { url, role: ["play", "results", "admin", "tv"].includes(l.role) ? l.role : roleOf(url) } : null;
    })
    .filter(Boolean)
    .slice(0, 12);
  if (!links.length) return null;
  const created = Number(raw.created);
  return {
    id: typeof raw.id === "string" && raw.id ? raw.id.slice(0, 64) : newId(),
    route: routeOf(links[0].url),
    title: typeof raw.title === "string" ? raw.title.slice(0, 120) : "",
    created: Number.isFinite(created) && created > 0 ? created : Date.now(),
    links
  };
}

function cleanSnapshot(raw) {
  if (!raw || typeof raw !== "object" || !Array.isArray(raw.items)) return null;
  const seen = new Set();
  const items = [];
  for (const it of raw.items) {
    const item = cleanItem(it);
    if (!item || seen.has(item.links[0].url)) continue;
    seen.add(item.links[0].url);
    items.push(item);
  }
  items.sort((a, b) => b.created - a.created);
  return {
    v: VERSION,
    rev: Number(raw.rev) || 0,
    saved: Number(raw.saved) || 0,
    items: items.slice(0, MAX_ITEMS)
  };
}

const newer = (a, b) => (!b ? a : !a ? b : (a.rev !== b.rev ? (a.rev > b.rev ? a : b) : (a.saved >= b.saved ? a : b)));

function newId() {
  try { if (crypto.randomUUID) return crypto.randomUUID(); } catch {}
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

/* ---------------------------------------------------- localStorage */

function lsRead(key) {
  try {
    const text = localStorage.getItem(key);
    return text ? cleanSnapshot(JSON.parse(text)) : null;
  } catch {
    return null;
  }
}

// Écrit puis relit : vrai seulement si la copie est bien là
function lsWrite(key, text) {
  try {
    localStorage.setItem(key, text);
    return localStorage.getItem(key) === text;
  } catch {
    return false;
  }
}

export function storageAvailable() {
  try {
    const k = "br-test";
    localStorage.setItem(k, "1");
    localStorage.removeItem(k);
    return true;
  } catch {
    return false;
  }
}

/* ---------------------------------------------------- IndexedDB */

let dbPromise = null;

function withTimeout(promise) {
  return Promise.race([promise, new Promise((_, reject) => setTimeout(() => reject(new Error("timeout")), IDB_TIMEOUT))]);
}

function openDb() {
  if (dbPromise) return dbPromise;
  dbPromise = withTimeout(new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") return reject(new Error("no idb"));
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(DB_STORE);
    req.onsuccess = () => {
      const db = req.result;
      db.onversionchange = () => { db.close(); dbPromise = null; };
      resolve(db);
    };
    req.onerror = () => reject(req.error);
    req.onblocked = () => reject(new Error("blocked"));
  })).catch(err => { dbPromise = null; throw err; });
  return dbPromise;
}

async function idbRead() {
  try {
    const db = await openDb();
    const value = await withTimeout(new Promise((resolve, reject) => {
      const req = db.transaction(DB_STORE, "readonly").objectStore(DB_STORE).get(KEY);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    }));
    return typeof value === "string" ? cleanSnapshot(JSON.parse(value)) : null;
  } catch {
    return null;
  }
}

async function idbWrite(text) {
  try {
    const db = await openDb();
    await withTimeout(new Promise((resolve, reject) => {
      const tx = db.transaction(DB_STORE, "readwrite");
      tx.objectStore(DB_STORE).put(text, KEY);
      tx.oncomplete = resolve;
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    }));
    return true;
  } catch {
    return false;
  }
}

/* ---------------------------------------------------- Lecture / écriture */

// Copie la plus récente disponible tout de suite (sans attendre IndexedDB)
function latestSync() {
  return newer(newer(lsRead(KEY), lsRead(BAK)), cache) || empty();
}

// Écrit l’instantané partout. Renvoie { local, idb } : où la copie a bien été vérifiée.
async function persist(snapshot) {
  cache = snapshot;
  const text = JSON.stringify(snapshot);
  const local = lsWrite(KEY, text);
  lsWrite(BAK, text);
  emit();
  const idb = await idbWrite(text);
  return { local, idb };
}

// Lit les trois copies, garde la plus récente et répare les autres. Appelé une fois au démarrage.
export function init() {
  if (ready) return ready;
  ready = (async () => {
    const a = lsRead(KEY), b = lsRead(BAK), c = await idbRead();
    const best = newer(newer(a, b), c);
    if (!best) return;
    cache = best;
    const text = JSON.stringify(best);
    if (!a || a.rev !== best.rev || a.saved !== best.saved) lsWrite(KEY, text);
    if (!b || b.rev !== best.rev || b.saved !== best.saved) lsWrite(BAK, text);
    if (!c || c.rev !== best.rev || c.saved !== best.saved) await idbWrite(text);
    emit();
  })().catch(() => {});

  // Un autre onglet a enregistré : on se met à jour
  window.addEventListener("storage", e => {
    if (e.key !== KEY) return;
    const fresh = lsRead(KEY);
    if (fresh && newer(fresh, cache) === fresh) { cache = fresh; emit(); }
  });
  return ready;
}

async function mutate(change) {
  await Promise.race([init(), new Promise(r => setTimeout(r, IDB_TIMEOUT))]);
  const base = latestSync();
  const next = cleanSnapshot({ ...base, items: change(base.items.map(i => ({ ...i, links: [...i.links] }))) }) || empty();
  next.rev = base.rev + 1;
  next.saved = Date.now();
  return persist(next);
}

/* ---------------------------------------------------- API */

export const list = () => latestSync().items;

export const count = () => list().length;

export function subscribe(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

function emit() {
  listeners.forEach(fn => { try { fn(cache.items); } catch {} });
}

// Enregistre les liens d’un jeu qui vient d’être créé. Le même jeu recréé à l’identique n’est pas dupliqué.
export async function saveLinks(links, title) {
  const clean = links.map(l => safeUrl(l.url)).filter(Boolean).map(url => ({ url, role: roleOf(url) }));
  if (!clean.length) return { local: false, idb: false };
  askPersistence();
  return mutate(items => {
    const rest = items.filter(i => i.links[0].url !== clean[0].url);
    return [{ id: newId(), title: String(title || ""), created: Date.now(), links: clean }, ...rest];
  });
}

export const remove = id => mutate(items => items.filter(i => i.id !== id));

/* ---------------------------------------------------- Sauvegarde en fichier */

export function exportText() {
  const snap = latestSync();
  return JSON.stringify({ app: "baby-roulette", type: "links", v: VERSION, exported: new Date().toISOString(), items: snap.items }, null, 2);
}

// Ajoute les liens d’un fichier exporté à ceux déjà là (sans doublon). Renvoie le nombre de liens ajoutés.
export async function importText(text) {
  let raw;
  try { raw = JSON.parse(text); } catch { throw new Error("invalid"); }
  const incoming = cleanSnapshot({ items: Array.isArray(raw) ? raw : raw && raw.items });
  if (!incoming || (raw && raw.app && raw.app !== "baby-roulette")) throw new Error("invalid");
  let added = 0;
  await mutate(items => {
    const known = new Set(items.map(i => i.links[0].url));
    const fresh = incoming.items.filter(i => !known.has(i.links[0].url)).map(i => ({ ...i, id: newId() }));
    added = fresh.length;
    return [...items, ...fresh];
  });
  return added;
}

/* ---------------------------------------------------- Stockage persistant */

let persistAsked = false;

export async function askPersistence() {
  if (persistAsked) return;
  persistAsked = true;
  try {
    if (navigator.storage && navigator.storage.persist && !(await navigator.storage.persisted())) {
      await navigator.storage.persist();
    }
  } catch {}
}
