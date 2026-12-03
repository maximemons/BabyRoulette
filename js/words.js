/* Baby Roulette : mots mêlés (révélation du prénom)
   Le prénom est caché dans une grille au milieu d’autres mots. La grille est tirée à partir
   d’une graine stockée dans le lien : tout le monde a la même.
   Données du lien : { k: "words", n: prénom, t: titre, s: message de réussite,
                       w: [autres mots] (facultatif), z: graine } */

import { t, lang, NAMES } from "./i18n.js";
import {
  h, button, field, input, valueOr, openSheet, showLinks, toast,
  demoBanner, brokenNotice, madeWith, clearCreateFlag, wait
} from "./ui.js";
import { readParams, gameLink } from "./share.js";
import { confetti } from "./effects.js";
import { normalize } from "./wordle.js";

const ROUTE = "word-search";
const MIN_SIZE = 8;
const MAX_SIZE = 12;
const MAX_DECOYS = 6;
const DIRS = [[0, 1], [1, 0], [1, 1], [-1, 1]];            // →  ↓  ↘  ↗
const FILL = "AAAEEEEEIIIOOUUSSNNRRTTLLDCMPGBVHFYK";        // lettres de remplissage, courantes en tête

// « Marie-Lou » → « MARIELOU » : lettres seules, sans accents, en majuscules
export const gridWord = text => normalize(text).replace(/[^a-z]/g, "").toUpperCase();

function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let x = Math.imul(a ^ (a >>> 15), 1 | a);
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

const newSeed = () => Math.floor(Math.random() * 2147483646) + 1;

function defaultDecoys() {
  return t("words.decoys").split(",").map(gridWord).filter(Boolean);
}

function cleanDecoys(list, name) {
  const seen = new Set([name]);
  const out = [];
  for (const raw of list) {
    const w = gridWord(raw);
    if (w.length < 3 || w.length > MAX_SIZE || seen.has(w)) continue;
    seen.add(w);
    out.push(w);
    if (out.length >= MAX_DECOYS) break;
  }
  return out;
}

/* -------------------------------------------- Construction de la grille */

export function buildGrid(name, decoys, seed) {
  const rand = rng(seed);
  const pick = n => Math.floor(rand() * n);
  const longest = Math.max(name.length, ...decoys.map(w => w.length));
  let best = null;

  for (let size = Math.max(MIN_SIZE, longest); size <= MAX_SIZE; size++) {
    for (let attempt = 0; attempt < 40; attempt++) {
      const cells = new Array(size * size).fill(null);
      const placed = {};

      const place = word => {
        for (let tries = 0; tries < 200; tries++) {
          const [dr, dc] = DIRS[pick(DIRS.length)];
          const r0 = pick(size), c0 = pick(size);
          const r1 = r0 + dr * (word.length - 1), c1 = c0 + dc * (word.length - 1);
          if (r1 < 0 || r1 >= size || c1 < 0 || c1 >= size) continue;
          const pos = [...word].map((_, i) => (r0 + dr * i) * size + (c0 + dc * i));
          if (pos.some((p, i) => cells[p] !== null && cells[p] !== word[i])) continue;
          pos.forEach((p, i) => { cells[p] = word[i]; });
          return pos;
        }
        return null;
      };

      const namePos = place(name);
      if (!namePos) continue;
      placed[name] = namePos;
      for (const w of decoys) {
        const pos = place(w);
        if (pos) placed[w] = pos;
      }
      const count = Object.keys(placed).length;
      if (!best || count > best.count) {
        // Lettres de remplissage : un tiers piochées dans le prénom, pour brouiller les pistes
        const filled = cells.map(c => c || (rand() < 0.33 ? name[pick(name.length)] : FILL[pick(FILL.length)]));
        best = { size, cells: filled, placed, count };
      }
      if (count === decoys.length + 1) return best;
    }
  }
  return best;
}

/* -------------------------------------------- Lien */

function readConfig(params) {
  const { data, legacy, broken } = readParams(params);
  if (data && data.k === "words" && data.n && gridWord(data.n).length >= 2) {
    return {
      shared: true, name: String(data.n), title: data.t, success: data.s,
      decoys: Array.isArray(data.w) ? data.w.map(String) : null,
      seed: Number(data.z) || 1
    };
  }
  if (data || legacy || broken) return { broken: true };
  return { shared: false };
}

/* -------------------------------------------- Jeu */

export function mount(root, { params }) {
  const cfg = readConfig(params);
  const demo = !cfg.shared;
  const list = NAMES[lang()] || NAMES.en;
  const shownName = demo ? list[Math.floor(Math.random() * list.length)] : cfg.name;
  const name = gridWord(shownName).slice(0, MAX_SIZE);
  const decoys = cleanDecoys(cfg.decoys && cfg.decoys.length ? cfg.decoys : defaultDecoys(), name);
  const grid = buildGrid(name, decoys, demo ? newSeed() : cfg.seed);
  const n = grid.size;
  const title = cfg.title || t("words.title");
  document.title = title;

  const toFind = decoys.filter(w => grid.placed[w]);
  const found = new Set();
  let colorSeq = 0, over = false, hinted = false;

  /* Plateau */
  const cellEls = grid.cells.map(l => h("span", { class: "ws-cell", role: "gridcell" }, l));
  const board = h("div", { class: "ws-grid", role: "grid", "aria-label": t("words.grid"), style: { "--n": n } }, cellEls);

  const mystery = h("div", { class: "ws-mystery", "aria-label": t("words.mystery") },
    [...name].map(() => h("span", null, "?"))
  );
  const chips = Object.fromEntries(toFind.map(w => [w, h("li", null, w)]));
  const hintBtn = h("button", { class: "link-btn", type: "button", onclick: hint }, t("words.hint"));

  root.append(
    h("section", { class: "game game--words" },
      cfg.broken ? brokenNotice() : null,
      h("h1", { class: "game-title" }, title),
      h("div", { class: "ws-target" },
        h("p", { class: "ws-label" }, t("words.mystery")),
        mystery
      ),
      h("div", { class: "ws-board" }, board),
      h("p", { class: "game-help" }, t("words.help")),
      toFind.length ? h("div", { class: "ws-words" },
        h("p", { class: "ws-label" }, t("words.toFind")),
        h("ul", { class: "ws-list" }, Object.values(chips))
      ) : null,
      hintBtn,
      demo ? demoBanner(openCreator) : madeWith()
    )
  );

  if (demo && params.has("create")) {
    clearCreateFlag(ROUTE);
    openCreator();
  }

  /* Sélection : glisser d’une lettre à l’autre, ou toucher la première puis la dernière */
  let start = null, current = null, moved = false, pending = null, selected = [];

  function cellAt(e) {
    const r = board.getBoundingClientRect();
    const col = Math.min(n - 1, Math.max(0, Math.floor((e.clientX - r.left) / (r.width / n))));
    const row = Math.min(n - 1, Math.max(0, Math.floor((e.clientY - r.top) / (r.height / n))));
    return { r: row, c: col };
  }

  function line(a, b) {
    let dr = b.r - a.r, dc = b.c - a.c;
    const len = Math.max(Math.abs(dr), Math.abs(dc));
    if (!len) return [a.r * n + a.c];
    // Ramène le geste à l’une des 8 directions
    const step = Math.round(Math.atan2(dr, dc) / (Math.PI / 4));
    dr = Math.round(Math.sin(step * Math.PI / 4));
    dc = Math.round(Math.cos(step * Math.PI / 4));
    const out = [];
    for (let i = 0; i <= len; i++) {
      const r = a.r + dr * i, c = a.c + dc * i;
      if (r < 0 || r >= n || c < 0 || c >= n) break;
      out.push(r * n + c);
    }
    return out;
  }

  function paintSelection(cells) {
    selected.forEach(i => cellEls[i].classList.remove("is-sel"));
    selected = cells;
    selected.forEach(i => cellEls[i].classList.add("is-sel"));
  }

  function setPending(cell) {
    if (pending) cellEls[pending.r * n + pending.c].classList.remove("is-start");
    pending = cell;
    if (pending) cellEls[pending.r * n + pending.c].classList.add("is-start");
  }

  board.addEventListener("pointerdown", e => {
    if (over) return;
    e.preventDefault();
    board.setPointerCapture(e.pointerId);
    start = current = cellAt(e);
    moved = false;
    paintSelection(pending ? line(pending, start) : [start.r * n + start.c]);
  });

  board.addEventListener("pointermove", e => {
    if (!start || over) return;
    const c = cellAt(e);
    if (c.r === current.r && c.c === current.c) return;
    current = c;
    moved = true;
    setPending(null);
    paintSelection(line(start, current));
  });

  const end = () => {
    if (!start || over) return;
    const a = start;
    start = null;
    if (moved) { check(line(a, current)); return; }
    if (pending && (pending.r !== a.r || pending.c !== a.c)) {
      const from = pending;
      setPending(null);
      check(line(from, a));
      return;
    }
    if (pending) { setPending(null); paintSelection([]); return; }
    setPending(a);
  };
  board.addEventListener("pointerup", end);
  board.addEventListener("pointercancel", () => { start = null; paintSelection([]); });

  function check(cells) {
    const word = cells.map(i => grid.cells[i]).join("");
    const rev = [...word].reverse().join("");
    paintSelection([]);
    const hit = [name, ...toFind].find(w => !found.has(w) && (w === word || w === rev));
    if (!hit) {
      if (cells.length > 1) {
        board.classList.remove("is-shake");
        void board.offsetWidth;
        board.classList.add("is-shake");
      }
      return;
    }
    found.add(hit);
    const color = hit === name ? "name" : String(colorSeq++ % 5);
    cells.forEach(i => { cellEls[i].dataset.found = color; });
    if (hit === name) return win();
    chips[hit].classList.add("is-found");
    toast(t("words.found"), 1400);
  }

  function hint() {
    if (hinted || over) return;
    hinted = true;
    hintBtn.hidden = true;
    mystery.children[0].textContent = name[0];
    mystery.children[0].classList.add("is-known");
    const first = cellEls[grid.placed[name][0]];
    first.classList.add("is-hint");
    setTimeout(() => first.classList.remove("is-hint"), 4000);
  }

  async function win() {
    over = true;
    hintBtn.hidden = true;
    board.classList.add("is-done");
    [...mystery.children].forEach((s, i) => {
      s.textContent = name[i];
      s.classList.add("is-known");
      s.style.setProperty("--d", `${i * 70}ms`);
    });
    confetti();
    await wait(1200);
    if (!document.body.contains(board)) return;

    if (demo) {
      const sheet = openSheet({
        title: t("words.demoEndTitle"),
        content: h("p", { class: "sheet-lead" }, t("wordle.demoEndText")),
        actions: [
          button(t("cancel"), { variant: "ghost", onclick: () => sheet.close() }),
          button(t("createYours"), { variant: "primary", icon: "plus", onclick: () => { sheet.close(true); openCreator(); } })
        ]
      });
      return;
    }
    openSheet({
      title: cfg.success || t("wordle.fSuccessPh") + shownName,
      tone: "success",
      content: h("p", { class: "reveal-name" }, shownName)
    });
  }
}

/* -------------------------------------------- Création */

function openCreator() {
  const title = input({ placeholder: t("words.title"), maxlength: 60 });
  const name = input({ maxlength: 30, autocapitalize: "words", required: true });
  const success = input({ placeholder: t("wordle.fSuccessPh"), maxlength: 120 });
  const decoys = input({ placeholder: defaultDecoys().join(", "), maxlength: 120, autocapitalize: "characters" });
  const nameField = field(t("wordle.fName"), name);
  const error = h("p", { class: "field-error", role: "alert" });
  nameField.append(error);

  name.addEventListener("input", () => {
    success.placeholder = t("wordle.fSuccessPh") + name.value.trim();
    if (error.textContent) validate();
  });

  function validate() {
    const len = gridWord(name.value).length;
    let msg = "";
    if (!name.value.trim()) msg = t("required");
    else if (len < 2) msg = t("wordle.nameShort");
    else if (len > MAX_SIZE) msg = t("words.nameLong");
    error.textContent = msg;
    name.setAttribute("aria-invalid", msg ? "true" : "false");
    return !msg;
  }

  const sheet = openSheet({
    title: t("words.name"),
    content: h("div", { class: "form" },
      field(t("wordle.fTitle"), title),
      nameField,
      field(t("wordle.fSuccess"), success),
      field(t("words.fDecoys"), decoys, { optional: true, hint: t("words.fDecoysHint") })
    ),
    actions: [
      button(t("cancel"), { variant: "ghost", onclick: () => sheet.close() }),
      button(t("createLink"), { variant: "primary", onclick: submit })
    ]
  });

  function submit() {
    if (!validate()) { name.focus(); return; }
    const n = name.value.trim();
    const data = { k: "words", n, t: valueOr(title), s: valueOr(success), z: newSeed() };
    // Les mots sont toujours écrits dans le lien : la grille ne dépend pas de la langue du joueur
    const custom = decoys.value.split(/[,;\n]/).map(s => s.trim()).filter(Boolean);
    data.w = cleanDecoys(custom.length ? custom : defaultDecoys(), gridWord(n));
    sheet.close(true);
    showLinks([{ url: gameLink(ROUTE, data) }], data.t);
  }
}
