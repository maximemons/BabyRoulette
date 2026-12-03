/* Baby Roulette : anagramme (révélation du prénom)
   Les lettres du prénom sont mélangées ; on les touche dans le bon ordre pour le reconstituer.
   Une lettre placée se retire en la touchant. Accents ignorés, tirets et espaces donnés d’office.
   Clavier physique : une lettre la place, Retour arrière la retire.
   Données du lien : { k: "anagram", n: prénom (ou tableau : jumeaux…), t: titre, s: message de réussite,
                       y: message entre deux bébés } */

import { t } from "./i18n.js";
import { h, button, field, input, valueOr, openSheet, showLinks, toast, shuffle, wait } from "./ui.js";
import { readParams, gameLink } from "./share.js";
import { confetti } from "./effects.js";
import { normalize } from "./wordle.js";
import {
  asList, packList, multiFields, namesBlock, mountNames, nameSuccess, revealSheet, demoEndSheet
} from "./multi.js";

const ROUTE = "anagram-reveal";
const KIND = "anagram";
const MAX_LENGTH = 20;

const isLetter = c => /^[a-z]$/.test(c);
const letterCount = text => [...normalize(text)].filter(isLetter).length;

function readConfig(params) {
  const { data, legacy, broken } = readParams(params);
  if (data && data.k === KIND) {
    const names = asList(data.n).map(n => String(n).slice(0, MAX_LENGTH)).filter(n => letterCount(n) >= 2);
    if (names.length) return { shared: true, names, title: data.t, success: data.s, between: data.y };
  }
  if (data || legacy || broken) return { broken: true };
  return { shared: false };
}

export function mount(root, { params }) {
  const cfg = readConfig(params);
  return mountNames(root, {
    params, cfg, route: ROUTE, cls: "anagram", titleKey: "anagram.title", helpKey: "anagram.help",
    creator: openCreator, play
  });
}

// Une anagramme (une manche : un prénom)
function play(host, ctx) {
  const { cfg, demo, name } = ctx;
  const word = [...normalize(name)].slice(0, MAX_LENGTH);
  const letterIdx = word.map((c, i) => (isLetter(c) ? i : -1)).filter(i => i >= 0);
  const target = letterIdx.map(i => word[i]);

  // Lettres mélangées : jamais dans l’ordre du prénom (sauf si toutes les lettres sont identiques)
  let order = shuffle(target);
  for (let k = 0; k < 30 && order.join("") === target.join("") && new Set(target).size > 1; k++) order = shuffle(target);

  const tiles = order.map((letter, i) => ({ letter, id: i, slot: -1, el: null }));
  const slots = word.map((c, i) => ({ index: i, fixed: !isLetter(c), char: c, tile: null, locked: false, el: null }));
  let over = false, alive = true, checking = false;

  /* -------------------------------------------- Plateau */

  const answer = h("div", { class: "ana-slots", role: "group", "aria-label": t("anagram.answer"), style: { "--len": word.length } },
    slots.map(s => {
      if (s.fixed) {
        s.el = h("span", { class: `ana-slot is-fixed${s.char === " " ? " is-space" : ""}`, "aria-hidden": "true" }, s.char === " " ? "" : s.char);
        return s.el;
      }
      s.el = h("button", { class: "ana-slot", type: "button", onclick: () => unplace(s) });
      return s.el;
    })
  );

  const tray = h("div", { class: "ana-tiles", role: "group", "aria-label": t("anagram.letters") },
    tiles.map(tile => {
      tile.el = h("button", { class: "ana-tile", type: "button", onclick: () => place(tile) }, tile.letter.toUpperCase());
      return tile.el;
    })
  );

  const hintBtn = h("button", { class: "link-btn", type: "button", onclick: hint }, t("anagram.hint"));
  const tools = h("div", { class: "ana-tools" },
    button(t("anagram.shuffle"), { variant: "ghost", icon: "refresh", onclick: reshuffle }),
    button(t("anagram.clear"), { variant: "ghost", onclick: clearAll })
  );
  const status = h("p", { class: "ana-status", "aria-live": "polite" });

  host.append(answer, tray, tools, hintBtn, status);
  paint();
  document.addEventListener("keydown", onKey);

  /* -------------------------------------------- Affichage */

  function paint() {
    slots.forEach((s, i) => {
      if (s.fixed) return;
      const tile = s.tile;
      s.el.textContent = tile ? tile.letter.toUpperCase() : "";
      s.el.classList.toggle("is-filled", !!tile);
      s.el.classList.toggle("is-locked", s.locked);
      s.el.disabled = over || s.locked || !tile;
      s.el.setAttribute("aria-label", `${t("anagram.slot")} ${i + 1} : ${tile ? tile.letter.toUpperCase() : t("anagram.empty")}`);
    });
    tiles.forEach(tile => {
      tile.el.classList.toggle("is-used", tile.slot >= 0);
      tile.el.disabled = over || tile.slot >= 0;
    });
  }

  const freeSlot = () => slots.find(s => !s.fixed && !s.tile);

  /* -------------------------------------------- Lettres */

  function place(tile) {
    if (over || checking || tile.slot >= 0) return;
    const s = freeSlot();
    if (!s) return;
    s.tile = tile;
    tile.slot = s.index;
    if (navigator.vibrate) navigator.vibrate(6);
    s.el.classList.remove("is-pop");
    void s.el.offsetWidth;
    s.el.classList.add("is-pop");
    paint();
    if (!freeSlot()) check();
  }

  function unplace(s) {
    if (over || checking || s.locked || !s.tile) return;
    s.tile.slot = -1;
    s.tile = null;
    status.textContent = "";
    paint();
  }

  function clearAll() {
    if (over || checking) return;
    slots.forEach(s => { if (!s.fixed && !s.locked && s.tile) { s.tile.slot = -1; s.tile = null; } });
    status.textContent = "";
    paint();
  }

  function reshuffle() {
    if (over) return;
    const free = shuffle(tiles.filter(x => x.slot < 0).map(x => x.el));
    tray.append(...free);
  }

  // Un indice : la prochaine lettre est posée à sa place et bloquée
  function hint() {
    if (over || checking) return;
    const s = slots.find(x => !x.fixed && !x.locked);
    if (!s) return;
    const letter = word[s.index];
    if (s.tile && s.tile.letter !== letter) { s.tile.slot = -1; s.tile = null; }
    if (!s.tile) {
      // On prend de préférence une lettre libre, sinon on la retire d’une autre case
      let tile = tiles.find(x => x.letter === letter && x.slot < 0);
      if (!tile) {
        const other = slots.find(x => !x.fixed && !x.locked && x !== s && x.tile && x.tile.letter === letter);
        tile = other.tile;
        other.tile = null;
      }
      s.tile = tile;
      tile.slot = s.index;
    }
    s.locked = true;
    paint();
    if (!freeSlot()) check();
  }

  function onKey(e) {
    if (over || e.ctrlKey || e.metaKey || e.altKey) return;
    if (document.querySelector("#sheet-root .sheet-wrap")) return;
    if (e.target.closest && e.target.closest("input, textarea, select")) return;
    if (e.key === "Backspace") {
      e.preventDefault();
      const last = [...slots].reverse().find(s => !s.fixed && !s.locked && s.tile);
      if (last) unplace(last);
      return;
    }
    const l = normalize(e.key);
    if (!isLetter(l)) return;
    const tile = tiles.find(x => x.letter === l && x.slot < 0);
    if (tile) place(tile);
  }

  /* -------------------------------------------- Vérification */

  async function check() {
    const guess = letterIdx.map(i => slots[i].tile.letter).join("");
    if (guess === target.join("")) return win();
    checking = true;
    status.textContent = t("anagram.wrong");
    answer.classList.remove("is-shake");
    void answer.offsetWidth;
    answer.classList.add("is-shake");
    if (navigator.vibrate) navigator.vibrate(30);
    await wait(900);
    if (!alive) return;
    checking = false;
    // Les lettres mal placées repartent ; les bonnes restent, pour avancer
    slots.forEach(s => {
      if (s.fixed || s.locked || !s.tile) return;
      if (s.tile.letter === word[s.index]) return;
      s.tile.slot = -1;
      s.tile = null;
    });
    paint();
  }

  async function win() {
    over = true;
    document.removeEventListener("keydown", onKey);
    hintBtn.hidden = true;
    tools.hidden = true;
    tray.hidden = true;
    status.textContent = "";
    // Le prénom s’affiche avec ses accents
    answer.replaceChildren(h("p", { class: "ana-done" }, name));
    confetti();
    await wait(1200);
    if (!alive || !document.body.contains(host)) return;
    if (demo) return demoEndSheet(ctx.creator, t("words.demoEndTitle"));
    revealSheet({ title: nameSuccess(cfg, name, ctx.total), name, onDone: ctx.done, more: ctx.more, last: ctx.last });
  }

  return () => {
    alive = false;
    document.removeEventListener("keydown", onKey);
  };
}

/* -------------------------------------------- Création */

function openCreator() {
  const title = input({ placeholder: t("anagram.title"), maxlength: 60 });
  const success = input({ placeholder: t("wordle.fSuccessPh"), maxlength: 120 });

  const names = namesBlock({
    maxlength: MAX_LENGTH,
    check: v => (letterCount(v) >= 2 ? "" : (v.trim() ? t("wordle.nameShort") : t("required"))),
    onInput: placeholders
  });
  const multi = multiFields(count => { names.setCount(count); placeholders(); });

  function placeholders() {
    success.placeholder = multi.count > 1 ? t("multi.successPh") : t("wordle.fSuccessPh") + (names.values()[0] || "");
  }

  const sheet = openSheet({
    title: t("anagram.name"),
    content: h("div", { class: "form" },
      field(t("wordle.fTitle"), title),
      multi.countField,
      names.el,
      field(t("wordle.fSuccess"), success),
      multi.betweenField
    ),
    actions: [
      button(t("cancel"), { variant: "ghost", onclick: () => sheet.close() }),
      button(t("createLink"), { variant: "primary", onclick: submit })
    ]
  });

  function submit() {
    if (!names.validate()) return;
    const data = { k: KIND, n: packList(names.values()), t: valueOr(title), s: valueOr(success), ...multi.extra() };
    sheet.close(true);
    showLinks([{ url: gameLink(ROUTE, data) }], data.t);
  }
}
