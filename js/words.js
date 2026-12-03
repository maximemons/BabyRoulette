/* Baby Roulette : mots mêlés (révélation du prénom)
   Le prénom est caché dans une grille au milieu d’autres mots. La grille est tirée à partir
   d’une graine stockée dans le lien : tout le monde a la même.
   Données du lien : { k: "words", n: prénom (ou tableau : jumeaux…), t: titre, s: message de réussite,
                       w: [autres mots] (facultatif), z: graine, y: message entre deux bébés } */

import { t } from "./i18n.js";
import { h, button, field, input, valueOr, openSheet, showLinks, toast, wait } from "./ui.js";
import { readParams, gameLink } from "./share.js";
import { confetti } from "./effects.js";
import { normalize } from "./wordle.js";
import { asList, packList, multiFields, namesBlock, mountNames, nameSuccess, revealSheet, demoEndSheet } from "./multi.js";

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
  const names = data && data.k === "words" ? asList(data.n).map(String).filter(n => gridWord(n).length >= 2) : [];
  if (names.length) {
    return {
      shared: true, names, title: data.t, success: data.s, between: data.y,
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
  return mountNames(root, { params, cfg, route: ROUTE, cls: "words", titleKey: "words.title", creator: openCreator, play });
}

// Une grille (une manche : un prénom). Chaque bébé a sa propre grille, toujours la même pour tous les joueurs.
function play(host, ctx) {
  const { cfg, demo } = ctx;
  const shownName = ctx.name;
  const name = gridWord(shownName).slice(0, MAX_SIZE);
  const decoys = cleanDecoys(cfg.decoys && cfg.decoys.length ? cfg.decoys : defaultDecoys(), name);
  const grid = buildGrid(name, decoys, demo ? newSeed() : ((cfg.seed + ctx.index * 7919) % 2147483646) + 1);
  const n = grid.size;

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

  host.append(
    h("div", { class: "ws-target" },
      h("p", { class: "ws-label" }, t("words.mystery")),
      mystery
    ),
    h("div", { class: "ws-board" }, board),
    h("p", { class: "game-help" }, t("words.help")),
    ...(toFind.length ? [h("div", { class: "ws-words" },
      h("p", { class: "ws-label" }, t("words.toFind")),
      h("ul", { class: "ws-list" }, Object.values(chips))
    )] : []),
    hintBtn
  );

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

    if (demo) return demoEndSheet(ctx.creator, t("words.demoEndTitle"));
    revealSheet({ title: nameSuccess(cfg, shownName, ctx.total), name: shownName, onDone: ctx.done, more: ctx.more, last: ctx.last });
  }
}

/* -------------------------------------------- Création */

function openCreator() {
  const title = input({ placeholder: t("words.title"), maxlength: 60 });
  const success = input({ placeholder: t("wordle.fSuccessPh"), maxlength: 120 });
  const decoys = input({ placeholder: defaultDecoys().join(", "), maxlength: 120, autocapitalize: "characters" });

  const names = namesBlock({
    maxlength: 30,
    check: v => {
      const len = gridWord(v).length;
      if (!v.trim()) return t("required");
      if (len < 2) return t("wordle.nameShort");
      if (len > MAX_SIZE) return t("words.nameLong");
      return "";
    },
    onInput: placeholders
  });
  const multi = multiFields(count => { names.setCount(count); placeholders(); });

  function placeholders() {
    success.placeholder = multi.count > 1 ? t("multi.successPh") : t("wordle.fSuccessPh") + (names.values()[0] || "");
  }

  const sheet = openSheet({
    title: t("words.name"),
    content: h("div", { class: "form" },
      field(t("wordle.fTitle"), title),
      multi.countField,
      names.el,
      field(t("wordle.fSuccess"), success),
      field(t("words.fDecoys"), decoys, { optional: true, hint: t("words.fDecoysHint") }),
      multi.betweenField
    ),
    actions: [
      button(t("cancel"), { variant: "ghost", onclick: () => sheet.close() }),
      button(t("createLink"), { variant: "primary", onclick: submit })
    ]
  });

  function submit() {
    if (!names.validate()) return;
    const list = names.values();
    const data = { k: "words", n: packList(list), t: valueOr(title), s: valueOr(success), z: newSeed(), ...multi.extra() };
    // Les mots sont toujours écrits dans le lien : la grille ne dépend pas de la langue du joueur
    const custom = decoys.value.split(/[,;\n]/).map(s => s.trim()).filter(Boolean);
    const avoid = new Set(list.map(gridWord));
    data.w = cleanDecoys(custom.length ? custom : defaultDecoys(), gridWord(list[0])).filter(w => !avoid.has(w));
    sheet.close(true);
    showLinks([{ url: gameLink(ROUTE, data) }], data.t);
  }
}
