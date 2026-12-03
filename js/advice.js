/* Baby Roulette : mur de conseils (catégorie Tournoi)
   Chacun épingle un ou plusieurs conseils (ou petits mots) pour les futurs parents, sur un mur partagé.
   Pas de « déjà joué » ici : on peut revenir et en déposer autant qu’on veut.

   Sans serveur à nous, les textes sont rangés dans les compteurs de countapi, qui ne gardent que des nombres :
   le conseil est écrit en UTF-8, découpé en morceaux de 7 octets, et chaque morceau devient un nombre.
     <u>n            nombre de conseils déposés (chacun réserve son numéro i avec « hit » : pas de collision)
     <u>c<i>_<k>     morceau k du conseil i
     <u>h<i>         en-tête du conseil i : longueur × 2³² + somme de contrôle (0 = absent ou retiré)
     <u>admin        code du lien du créateur (modération)
   Les morceaux sont écrits avant l’en-tête : un conseil à moitié écrit n’est jamais affiché.
   Les conseils déjà lus sont gardés sur l’appareil : seul l’en-tête est relu ensuite.

   Liens : #/advice-wall?d=… (déposer et lire), &result=1&a=<code> (créateur : retirer un conseil),
           &result=1&tv=1 (grand écran).
   Données du lien : { k: "advice", t: titre, m: question posée, u: identifiant } */

import { t } from "./i18n.js";
import {
  h, button, field, input, valueOr, openSheet, showLinks, toast, linkBox, fieldset,
  demoBanner, brokenNotice, madeWith, clearCreateFlag, reducedMotion
} from "./ui.js";
import { readParams, gameLink } from "./share.js";
import { hit, get, set, getExact, setExact } from "./counter.js";
import { confetti } from "./effects.js";
import { isTv, startTv, tvButton } from "./tv.js";

const ROUTE = "advice-wall";
const KIND = "advice";
const BYTES = 7;                    // octets par compteur (nombre < 2⁵⁶)
const MAX_TEXT = 220;
const MAX_NAME = 30;
const MAX_BYTES = 700;
const PAGE = 30;
const REFRESH = 30 * 1000;
const PARALLEL = 8;
const COLORS = ["butter", "pink", "blue", "mint"];
const NAME_KEY = "br-advice-name";
const CACHE = "br-advice-";
const MINE = "br-advice-mine-";

const countKey = u => `${u}n`;
const headKey = (u, i) => `${u}h${i}`;
const chunkKey = (u, i, k) => `${u}c${i}_${k}`;
const adminKey = u => `${u}admin`;

/* =========================================================
   Codage des conseils en nombres
   ========================================================= */

// Somme de contrôle FNV-1a 32 bits
function checksum(bytes) {
  let x = 0x811c9dc5;
  for (const b of bytes) {
    x ^= b;
    x = Math.imul(x, 0x01000193) >>> 0;
  }
  return x >>> 0;
}

export function encodeAdvice({ text, name, color }) {
  const bytes = new TextEncoder().encode(JSON.stringify([text, name, color]));
  const chunks = [];
  for (let k = 0; k < bytes.length; k += BYTES) {
    let v = 0n;
    for (let j = 0; j < BYTES; j++) v = (v << 8n) | BigInt(bytes[k + j] || 0);
    chunks.push(v.toString());
  }
  return { head: bytes.length * 2 ** 32 + checksum(bytes), chunks, size: bytes.length };
}

export function decodeAdvice(head, chunks) {
  const len = Math.floor(head / 2 ** 32);
  const sum = head % 2 ** 32;
  const bytes = new Uint8Array(chunks.length * BYTES);
  chunks.forEach((digits, k) => {
    let v = BigInt(digits);
    for (let j = BYTES - 1; j >= 0; j--) { bytes[k * BYTES + j] = Number(v & 255n); v >>= 8n; }
  });
  const used = bytes.slice(0, len);
  if (len < 2 || checksum(used) !== sum) return null;
  try {
    const [text, name, color] = JSON.parse(new TextDecoder().decode(used));
    if (typeof text !== "string" || !text.trim()) return null;
    return {
      text: clean(text, MAX_TEXT),
      name: typeof name === "string" ? clean(name, MAX_NAME).replace(/\n/g, " ") : "",
      color: Number.isInteger(color) && color >= 0 && color < COLORS.length ? color : 0
    };
  } catch {
    return null;
  }
}

const chunkCount = head => Math.ceil(Math.floor(head / 2 ** 32) / BYTES);

// Texte propre : pas de caractères de contrôle, trois lignes vides au plus
function clean(text, max) {
  return String(text)
    .replace(/[\u0000-\u0009\u000B-\u001F\u007F]/g, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim()
    .slice(0, max);
}

/* =========================================================
   Lecture et écriture
   ========================================================= */

// Lance les tâches avec au plus `n` requêtes à la fois
async function pool(tasks, n = PARALLEL) {
  const out = new Array(tasks.length);
  let next = 0;
  async function worker() {
    while (next < tasks.length) {
      const i = next++;
      try { out[i] = { ok: true, value: await tasks[i]() }; } catch (e) { out[i] = { ok: false, error: e }; }
    }
  }
  await Promise.all(Array.from({ length: Math.min(n, tasks.length) }, worker));
  return out;
}

function readJson(key, fallback) {
  try { return JSON.parse(localStorage.getItem(key)) || fallback; } catch { return fallback; }
}
function writeJson(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* stockage plein ou bloqué */ }
}

function makeStore(u) {
  const cache = readJson(CACHE + u, {});
  const mine = new Set(readJson(MINE + u, []));
  const saveCache = () => writeJson(CACHE + u, cache);

  // Un conseil : en-tête relu, morceaux relus seulement s’il a changé
  async function readOne(i) {
    let head;
    try { head = Number(await getExact(headKey(u, i))); } catch { head = 0; }
    if (!head) { if (cache[i]) { delete cache[i]; } return null; }
    if (cache[i] && cache[i].h === head) return { i, ...cache[i].d };
    const res = await pool(Array.from({ length: chunkCount(head) }, (_, k) => () => getExact(chunkKey(u, i, k))), 4);
    if (res.some(r => !r.ok)) return null;
    const d = decodeAdvice(head, res.map(r => r.value));
    if (!d) return null;
    cache[i] = { h: head, d };
    return { i, ...d };
  }

  return {
    mine,
    async total() {
      try { return await get(countKey(u)); } catch { return 0; }
    },
    // Conseils numérotés de `from` à `to` (inclus), du plus récent au plus ancien
    async range(from, to) {
      const ids = [];
      for (let i = from; i >= Math.max(1, to); i--) ids.push(i);
      const res = await pool(ids.map(i => () => readOne(i)), 4);
      saveCache();
      return res.map(r => (r.ok ? r.value : null)).filter(Boolean);
    },
    async post(advice) {
      const enc = encodeAdvice(advice);
      const { value } = await hit(countKey(u));
      const i = Number(value);
      if (!i) throw new Error("no index");
      const jobs = enc.chunks.map((digits, k) => () => setExact(chunkKey(u, i, k), digits));
      let res = await pool(jobs, 6);
      const failed = res.map((r, k) => (r.ok ? -1 : k)).filter(k => k >= 0);
      if (failed.length) {
        res = await pool(failed.map(k => jobs[k]), 4);
        if (res.some(r => !r.ok)) throw new Error("chunks");
      }
      await setExact(headKey(u, i), String(enc.head));
      cache[i] = { h: enc.head, d: { ...advice } };
      saveCache();
      mine.add(i);
      writeJson(MINE + u, [...mine]);
      return { i, ...advice };
    },
    async remove(i) {
      await set(headKey(u, i), 0);
      delete cache[i];
      saveCache();
      mine.delete(i);
      writeJson(MINE + u, [...mine]);
    }
  };
}

/* =========================================================
   Page
   ========================================================= */

function readConfig(params) {
  const { data, legacy, broken } = readParams(params);
  if (data && data.k === KIND && typeof data.u === "string" && /^[\w-]{6,64}$/.test(data.u)) {
    return { shared: true, uuid: data.u, title: data.t, prompt: data.m, raw: data };
  }
  if (data || legacy || broken) return { broken: true };
  return { shared: false };
}

export function mount(root, { params }) {
  const cfg = readConfig(params);
  const title = cfg.title || t("advice.title");
  document.title = title;
  if (cfg.shared && params.has("result")) return mountBoard(root, cfg, title, params.get("a"), isTv(params));
  return mountPlay(root, cfg, title, params);
}

/* ---------------------------------------------------- Un post-it */

function note(item, { mine, onRemove, fresh } = {}) {
  const tilt = ((item.i * 37) % 7) - 3;
  const el = h("li", {
    class: `advice-note advice-note--${COLORS[item.color] || "butter"}${fresh ? " is-fresh" : ""}`,
    style: { "--tilt": `${tilt * 0.7}deg` }
  },
    h("span", { class: "advice-pin", "aria-hidden": "true" }),
    h("p", { class: "advice-text" }, item.text),
    item.name ? h("p", { class: "advice-name" }, `— ${item.name}`) : null,
    mine ? h("span", { class: "advice-mine" }, t("advice.mine")) : null,
    onRemove ? h("button", { class: "link-btn advice-remove", type: "button", onclick: () => onRemove(item, el) }, t("advice.remove")) : null
  );
  return el;
}

/* ---------------------------------------------------- Mur (liste, rechargement, pages) */

function wall({ store, canRemove, tv, onCount }) {
  const list = h("ol", { class: `advice-wall${tv ? " is-tv" : ""}`, "aria-live": "polite" });
  const empty = h("p", { class: "advice-empty muted" }, t("advice.empty"));
  const more = button(t("advice.more"), { variant: "ghost", onclick: loadMore });
  const status = h("p", { class: "advice-loading muted", role: "status" });
  more.hidden = true;
  empty.hidden = true;

  const shown = new Map();        // i → élément
  let total = 0, oldest = Infinity, busy = false;

  const el = h("div", { class: "advice-board" }, status, empty, list, more);

  function render(items, { prepend = false, fresh = false } = {}) {
    const els = items.filter(it => !shown.has(it.i)).map(it => {
      const n = note(it, {
        mine: store && store.mine.has(it.i),
        onRemove: canRemove || (store && store.mine.has(it.i)) ? removeOne : null,
        fresh
      });
      shown.set(it.i, n);
      return n;
    });
    if (prepend) list.prepend(...els); else list.append(...els);
    empty.hidden = shown.size > 0;
    if (onCount) onCount(shown.size);
  }

  async function removeOne(item, noteEl) {
    if (!(await confirmRemove(item))) return;
    try {
      if (store) await store.remove(item.i);
      noteEl.classList.add("is-leaving");
      setTimeout(() => noteEl.remove(), reducedMotion() ? 0 : 350);
      shown.delete(item.i);
      empty.hidden = shown.size > 0;
      if (onCount) onCount(shown.size);
      toast(t("advice.removed"));
    } catch {
      toast(t("pool.saveError"));
    }
  }

  // Premier chargement et rechargements : les plus récents, et les nouveaux en tête
  async function refresh() {
    if (busy || !store) return;
    busy = true;
    if (!shown.size) status.textContent = t("advice.loading");
    try {
      const n = await store.total();
      if (oldest === Infinity) {
        const items = await store.range(n, n - PAGE + 1);
        render(items);
        oldest = n - PAGE + 1;
      } else {
        // Nouveaux conseils, puis ceux déjà affichés (retirés entre-temps ?)
        if (n > total) render(await store.range(n, total + 1), { prepend: true, fresh: true });
        const still = await store.range(Math.min(total, n), Math.max(oldest, 1));
        const alive = new Set(still.map(x => x.i));
        render(still.filter(x => !shown.has(x.i)), { prepend: true, fresh: true });
        for (const [i, noteEl] of shown) {
          if (i <= total && !alive.has(i)) { noteEl.remove(); shown.delete(i); }
        }
        empty.hidden = shown.size > 0;
      }
      total = Math.max(total, n);
      more.hidden = oldest <= 1;
      status.textContent = "";
    } catch {
      status.textContent = t("advice.offline");
    }
    busy = false;
  }

  async function loadMore() {
    if (busy || oldest <= 1) return;
    busy = true;
    more.disabled = true;
    const items = await store.range(oldest - 1, oldest - PAGE);
    oldest -= PAGE;
    render(items);
    more.disabled = false;
    more.hidden = oldest <= 1;
    busy = false;
  }

  return {
    el,
    refresh,
    add(item) { render([item], { prepend: true, fresh: true }); total = Math.max(total, item.i); },
    demo(items) { render(items); }
  };
}

// Confirmation dans une fenêtre de l’appli (pas de boîte du navigateur)
function confirmRemove(item) {
  return new Promise(resolve => {
    let answered = false;
    const answer = v => { if (!answered) { answered = true; resolve(v); } };
    const sheet = openSheet({
      title: t("advice.removeConfirm"),
      content: h("blockquote", { class: "advice-quote" }, item.text),
      onClose: () => answer(false),
      actions: [
        button(t("cancel"), { variant: "ghost", onclick: () => sheet.close() }),
        button(t("advice.remove"), { variant: "primary", onclick: () => { answer(true); sheet.close(true); } })
      ]
    });
  });
}

/* ---------------------------------------------------- Déposer un conseil */

function mountPlay(root, cfg, title, params) {
  const demo = !cfg.shared;
  const store = demo ? null : makeStore(cfg.uuid);
  const board = wall({ store });
  let demoSeq = 1000;

  const text = h("textarea", { class: "textarea advice-input", maxlength: MAX_TEXT, rows: 4, placeholder: t("advice.textPh") });
  const name = input({ maxlength: MAX_NAME, autocomplete: "name", placeholder: t("advice.namePh") });
  try { name.value = localStorage.getItem(NAME_KEY) || ""; } catch {}
  const left = h("span", { class: "advice-left" }, String(MAX_TEXT));
  const error = h("p", { class: "field-error", role: "alert" });
  text.addEventListener("input", () => { left.textContent = String(MAX_TEXT - text.value.length); error.textContent = ""; });

  let color = Math.floor(Math.random() * COLORS.length);
  const swatches = COLORS.map((c, i) => h("label", { class: `advice-swatch advice-swatch--${c}` },
    h("input", { type: "radio", name: "advice-color", value: String(i), checked: i === color, onchange: () => { color = i; } }),
    h("span", { class: "sr-only" }, t(`advice.color.${c}`))
  ));

  const sendBtn = button(t("advice.send"), { variant: "primary", onclick: send });
  const form = h("div", { class: "advice-form form" },
    h("p", { class: "advice-prompt" }, cfg.prompt || t("advice.promptPh")),
    field(t("advice.fText"), text),
    h("div", { class: "advice-form-row" },
      field(t("advice.fName"), name, { optional: true }),
      fieldset(t("advice.fColor"), h("div", { class: "advice-swatches" }, swatches))
    ),
    h("div", { class: "advice-form-foot" }, left, sendBtn),
    error
  );

  root.append(
    h("section", { class: "game game--advice" },
      cfg.broken ? brokenNotice() : null,
      h("h1", { class: "game-title" }, title),
      h("p", { class: "game-help" }, t("advice.help")),
      form,
      board.el,
      demo ? demoBanner(openCreator) : madeWith()
    )
  );

  if (demo) {
    board.demo(demoItems());
    if (params.has("create")) { clearCreateFlag(ROUTE); openCreator(); }
    return () => {};
  }

  board.refresh();
  const timer = setInterval(() => { if (document.visibilityState === "visible") board.refresh(); }, REFRESH);

  async function send() {
    const value = clean(text.value, MAX_TEXT);
    if (value.length < 2) { error.textContent = t("advice.tooShort"); text.focus(); return; }
    const who = clean(name.value, MAX_NAME).replace(/\n/g, " ");
    const advice = { text: value, name: who, color };
    if (encodeAdvice(advice).size > MAX_BYTES) { error.textContent = t("advice.tooLong"); return; }
    try { localStorage.setItem(NAME_KEY, who); } catch {}

    if (demo) {
      board.add({ i: ++demoSeq, ...advice });
      done(t("advice.demoSent"));
      return;
    }
    sendBtn.disabled = true;
    sendBtn.classList.add("is-busy");
    try {
      const item = await store.post(advice);
      board.add(item);
      done(t("advice.sent"));
    } catch {
      error.textContent = t("pool.saveError");
    }
    sendBtn.disabled = false;
    sendBtn.classList.remove("is-busy");
  }

  function done(message) {
    text.value = "";
    left.textContent = String(MAX_TEXT);
    toast(message);
    confetti({ count: 70 });
    // Une autre couleur pour le prochain conseil
    color = (color + 1) % COLORS.length;
    swatches[color].querySelector("input").checked = true;
  }

  return () => clearInterval(timer);
}

function demoItems() {
  return [1, 2, 3, 4, 5, 6].map(n => {
    const [text, name] = t(`advice.demo${n}`).split("|");
    return { i: n, text, name: name || "", color: n % COLORS.length };
  }).reverse();
}

/* ---------------------------------------------------- Lien du créateur, grand écran */

function mountBoard(root, cfg, title, code, tv) {
  const store = makeStore(cfg.uuid);
  const countEl = h("span", { class: "advice-count" });
  const onCount = n => { countEl.textContent = n ? `${n} ${t(n > 1 ? "advice.notes" : "advice.note")}` : ""; };
  let board = wall({ store, canRemove: false, tv, onCount });
  const playUrl = gameLink(ROUTE, cfg.raw);
  const boardHost = h("div", { class: "advice-host" }, board.el);
  const modNote = h("p", { class: "notice", hidden: true }, t("advice.modLead"));

  const section = h("section", { class: `game game--advice game--results${tv ? " is-tv" : ""}` },
    h("h1", { class: "game-title" }, title),
    cfg.prompt ? h("p", { class: "advice-prompt" }, cfg.prompt) : null,
    countEl,
    modNote,
    boardHost,
    tv ? null : h("div", { class: "results-tv" }, tvButton()),
    tv ? null : h("div", { class: "results-block" }, linkBox(playUrl, { label: t("tour.playLink"), shareTitle: title }))
  );
  root.append(section);

  let screen = null;
  if (tv) screen = startTv(section, () => board.refresh().then(() => screen && screen.mark()));
  board.refresh().then(() => screen && screen.mark());
  const timer = tv ? null : setInterval(() => { if (document.visibilityState === "visible") board.refresh(); }, REFRESH);

  // Lien du créateur : bouton « Retirer » sur chaque conseil
  if (code && !tv) {
    get(adminKey(cfg.uuid))
      .then(value => {
        if (String(value) !== String(code)) return;
        board = wall({ store, canRemove: true, onCount });
        boardHost.replaceChildren(board.el);
        modNote.hidden = false;
        board.refresh();
      })
      .catch(() => {});
  }

  return () => {
    if (timer) clearInterval(timer);
    if (screen) screen.stop();
  };
}

/* =========================================================
   Création
   ========================================================= */

function openCreator() {
  const title = input({ placeholder: t("advice.title"), maxlength: 60 });
  const prompt = input({ placeholder: t("advice.promptPh"), maxlength: 140 });
  const tvCheck = h("input", { type: "checkbox" });
  const error = h("p", { class: "field-error", role: "alert" });
  const createBtn = button(t("createLink"), { variant: "primary", onclick: submit });

  const sheet = openSheet({
    title: t("advice.name"),
    content: h("div", { class: "form" },
      field(t("wordle.fTitle"), title),
      field(t("advice.fPrompt"), prompt, { hint: t("advice.fPromptHint") }),
      h("div", { class: "field" },
        h("label", { class: "check" }, tvCheck, h("span", null, t("tv.option"))),
        h("p", { class: "field-hint" }, t("advice.tvHint"))
      ),
      error
    ),
    actions: [
      button(t("cancel"), { variant: "ghost", onclick: () => sheet.close() }),
      createBtn
    ]
  });

  async function submit() {
    createBtn.disabled = true;
    error.textContent = "";
    const uuid = (crypto.randomUUID && crypto.randomUUID()) ||
      `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
    const code = 100000 + Math.floor(Math.random() * 899999);
    const res = await Promise.allSettled([set(adminKey(uuid), code), set(countKey(uuid), 0)]);
    createBtn.disabled = false;
    if (res.some(r => r.status === "rejected")) { error.textContent = t("pool.saveError"); return; }

    const data = { k: KIND, t: valueOr(title), m: valueOr(prompt), u: uuid };
    sheet.close(true);
    const links = [
      { label: t("tour.playLink"), url: gameLink(ROUTE, data) },
      { label: t("advice.adminLink"), url: gameLink(ROUTE, data, `&result=1&a=${code}`) }
    ];
    if (tvCheck.checked) links.push({ label: t("tv.link"), url: gameLink(ROUTE, data, "&result=1&tv=1") });
    showLinks(links, data.t);
  }
}
