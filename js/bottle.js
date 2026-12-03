/* Baby Roulette : le biberon (pendu tout doux, révélation du prénom)
   On propose des lettres pour deviner le prénom. Chaque lettre ratée remplit un peu le biberon ;
   au 7ᵉ raté, il est plein (il fait des bulles) : c’est perdu. La première lettre est donnée (partout où elle apparaît).
   Accents ignorés, tirets, espaces et apostrophes affichés d’office. Clavier à l’écran et clavier physique.
   Données du lien : { k: "bottle", n: prénom (ou tableau : jumeaux…), t: titre, s: message de réussite,
                       x: message d’échec, a: révélation après échec (vide = aucune), y: message entre deux bébés } */

import { t, lang } from "./i18n.js";
import { h, svg, button, field, input, valueOr, openSheet, showLinks, wait, reducedMotion } from "./ui.js";
import { readParams, gameLink } from "./share.js";
import { confetti, puff } from "./effects.js";
import { normalize, LAYOUTS, KB_KEY } from "./wordle.js";
import {
  asList, packList, multiFields, namesBlock, mountNames, nameSuccess, revealSheet, failSheet, demoEndSheet
} from "./multi.js";

const ROUTE = "bottle-reveal";
const KIND = "bottle";
const MAX_LENGTH = 20;
export const MAX_MISSES = 7;

// Intérieur du biberon : du haut (y = 100) au fond (y = 280)
const TOP = 100, BOTTOM = 280, DEPTH = BOTTOM - TOP;

const isLetter = c => /^[a-z]$/.test(c);
const letterCount = text => [...normalize(text)].filter(isLetter).length;
let seq = 0;

function readConfig(params) {
  const { data, legacy, broken } = readParams(params);
  if (data && data.k === KIND) {
    const names = asList(data.n).map(n => String(n).slice(0, MAX_LENGTH)).filter(n => letterCount(n) >= 2);
    if (names.length) {
      return { shared: true, names, title: data.t, success: data.s, fail: data.x, anyway: data.a || "", between: data.y };
    }
  }
  if (data || legacy || broken) return { broken: true };
  return { shared: false };
}

export function mount(root, { params }) {
  const cfg = readConfig(params);
  return mountNames(root, {
    params, cfg, route: ROUTE, cls: "bottle", titleKey: "bottle.title", helpKey: "bottle.help",
    creator: openCreator, play
  });
}

/* -------------------------------------------- Dessin du biberon
   Dessin statique du code (aucun contenu venant du lien). `id` évite les doublons d’identifiants
   quand plusieurs biberons sont sur la page (jumeaux…). */

export function bottleSvg(id) {
  const body = "M32 120C32 106 42 96 56 96H104C118 96 128 106 128 120V262C128 276 118 286 104 286H56C42 286 32 276 32 262Z";
  const teat = "M46 74C46 60 60 58 63 48C65 40 68 30 80 30C92 30 95 40 97 48C100 58 114 60 114 74Z";
  const wave = "M-40 0Q-30 -7 -20 0T0 0T20 0T40 0T60 0T80 0T100 0T120 0T140 0T160 0T180 0T200 0V200H-40Z";
  return `
<svg viewBox="0 0 160 310" class="bottle-svg">
  <defs>
    <clipPath id="bb-${id}"><path d="${body}"/></clipPath>
  </defs>
  <path class="bottle-teat" d="${teat}"/>
  <path class="bottle-teat-line" d="${teat}"/>
  <rect class="bottle-collar" x="38" y="70" width="84" height="28" rx="9"/>
  <path class="bottle-collar-line" d="M48 84H112"/>
  <path class="bottle-body" d="${body}"/>
  <g clip-path="url(#bb-${id})">
    <g class="bottle-milk">
      <g class="bottle-wave"><path d="${wave}"/></g>
      <circle class="bottle-bubble" cx="54" cy="${TOP + 26}" r="4"/>
      <circle class="bottle-bubble" cx="96" cy="${TOP + 40}" r="3"/>
      <circle class="bottle-bubble" cx="74" cy="${TOP + 58}" r="2.5"/>
    </g>
    <path class="bottle-shine" d="M44 128V250"/>
  </g>
  <g class="bottle-marks">
    <path d="M112 130h10M115 160h7M112 190h10M115 220h7M112 250h10"/>
  </g>
  <path class="bottle-line" d="${body}"/>
  <g class="bottle-face">
    <g class="bottle-eyes">
      <ellipse cx="64" cy="176" rx="5" ry="6.5"/>
      <ellipse cx="96" cy="176" rx="5" ry="6.5"/>
    </g>
    <path class="bottle-brows" d="M56 161l12 4M104 161l-12 4"/>
    <ellipse class="bottle-cheek" cx="54" cy="192" rx="7" ry="4.5"/>
    <ellipse class="bottle-cheek" cx="106" cy="192" rx="7" ry="4.5"/>
    <path class="bottle-mouth bottle-mouth--happy" d="M72 190Q80 199 88 190"/>
    <path class="bottle-mouth bottle-mouth--meh" d="M73 194H87"/>
    <ellipse class="bottle-mouth bottle-mouth--oh" cx="80" cy="195" rx="5" ry="6"/>
    <path class="bottle-sweat" d="M118 150C114 156 114 161 118 162C122 161 122 156 118 150Z"/>
  </g>
  <g class="bottle-bubbles">
    <g style="--k:0"><circle cx="30" cy="250" r="9"/><path d="M25.9 249.1A4.5 4.5 0 0 1 29.6 245.5"/></g>
    <g style="--k:1"><circle cx="132" cy="230" r="7"/><path d="M128.8 229.3A3.5 3.5 0 0 1 131.7 226.5"/></g>
    <g style="--k:2"><circle cx="24" cy="180" r="6"/><path d="M21.3 179.4A3.0 3.0 0 0 1 23.7 177.0"/></g>
    <g style="--k:3"><circle cx="138" cy="150" r="10"/><path d="M133.5 149.0A5.0 5.0 0 0 1 137.5 145.0"/></g>
    <g style="--k:4"><circle cx="40" cy="120" r="7"/><path d="M36.9 119.3A3.5 3.5 0 0 1 39.6 116.5"/></g>
    <g style="--k:5"><circle cx="124" cy="110" r="6"/><path d="M121.3 109.4A3.0 3.0 0 0 1 123.7 107.0"/></g>
    <g style="--k:6"><circle cx="80" cy="286" r="8"/><path d="M76.4 285.2A4.0 4.0 0 0 1 79.6 282.0"/></g>
  </g>
</svg>`;
}

// Hauteur du lait (0 → vide, 1 → plein) : décalage vers le bas du groupe « lait »
export function setFill(stage, ratio) {
  const r = Math.max(0, Math.min(1, ratio));
  stage.style.setProperty("--milk-y", `${(1 - r) * (DEPTH + 12)}px`);
  const mood = r >= 1 ? "panic" : r >= 0.7 ? "worried" : r >= 0.35 ? "meh" : "happy";
  stage.dataset.mood = mood;
}

/* -------------------------------------------- Une partie (une manche : un prénom) */

function play(host, ctx) {
  const { cfg, demo, name } = ctx;
  const word = [...normalize(name)].slice(0, MAX_LENGTH);
  const letters = new Set(word.filter(isLetter));
  const guessed = new Set();
  const first = word.find(isLetter);
  if (first && letters.size > 1) guessed.add(first);

  let misses = 0, over = false, alive = true;
  let layout = loadLayout();
  const id = `${++seq}`;

  /* -------------------------------------------- Plateau */

  const stage = h("div", { class: "bottle-stage", "aria-hidden": "true" }, svg(bottleSvg(id), "bottle-art"));
  const gauge = h("div", { class: "bottle-gauge", role: "img" },
    Array.from({ length: MAX_MISSES }, () => h("span", null))
  );

  const slots = word.map(c => h("span", {
    class: `bottle-slot${isLetter(c) ? "" : " is-fixed"}${c === " " ? " is-space" : ""}`
  }, isLetter(c) ? "" : c));
  const answer = h("div", { class: "bottle-word", role: "status", "aria-live": "polite", style: { "--len": word.length } }, slots);
  const status = h("p", { class: "bottle-status", "aria-live": "polite" });

  const keyboard = h("div", { class: "keyboard", "aria-label": t("wordle.keyboard") });
  const layoutBtn = h("button", { class: "link-btn", type: "button", onclick: toggleLayout });

  host.append(
    h("div", { class: "bottle-play" }, stage, gauge),
    answer,
    status,
    keyboard,
    h("div", { class: "keyboard-foot" }, layoutBtn)
  );

  buildKeyboard();
  paint();
  setFill(stage, 0);
  document.addEventListener("keydown", onKey);

  /* -------------------------------------------- Clavier */

  function loadLayout() {
    try {
      const saved = localStorage.getItem(KB_KEY);
      if (saved in LAYOUTS) return saved;
    } catch {}
    return lang() === "fr" ? "azerty" : "qwerty";
  }

  function toggleLayout() {
    layout = layout === "azerty" ? "qwerty" : "azerty";
    try { localStorage.setItem(KB_KEY, layout); } catch {}
    buildKeyboard();
  }

  function buildKeyboard() {
    keyboard.replaceChildren(...LAYOUTS[layout].map(line => h("div", { class: "keyboard-row" },
      [...line].map(l => {
        const state = guessed.has(l) ? (letters.has(l) ? "correct" : "absent") : null;
        return h("button", {
          class: "key", type: "button", "data-key": l, "data-state": state,
          disabled: !!state || over, onclick: () => guess(l)
        }, l.toUpperCase());
      })
    )));
    layoutBtn.textContent = t(layout === "azerty" ? "wordle.toQwerty" : "wordle.toAzerty");
  }

  function onKey(e) {
    if (over || e.ctrlKey || e.metaKey || e.altKey) return;
    if (document.querySelector("#sheet-root .sheet-wrap")) return;
    if (e.target.closest && e.target.closest("input, textarea, select")) return;
    const l = normalize(e.key);
    if (isLetter(l)) guess(l);
  }

  /* -------------------------------------------- Affichage */

  function paint(pop) {
    word.forEach((c, i) => {
      if (!isLetter(c)) return;
      const shown = guessed.has(c);
      const el = slots[i];
      el.textContent = shown ? c.toUpperCase() : "";
      el.classList.toggle("is-found", shown);
      if (pop && c === pop) {
        el.classList.remove("is-pop");
        void el.offsetWidth;
        el.classList.add("is-pop");
      }
    });
    const left = MAX_MISSES - misses;
    gauge.setAttribute("aria-label", t("bottle.left").replace("{n}", left));
    [...gauge.children].forEach((d, i) => d.classList.toggle("is-full", i < misses));
    if (!over) status.textContent = misses ? t(left === 1 ? "bottle.lastOne" : "bottle.left").replace("{n}", left) : t("bottle.start");
  }

  /* -------------------------------------------- Lettres */

  async function guess(l) {
    if (over || guessed.has(l)) return;
    guessed.add(l);
    const key = keyboard.querySelector(`.key[data-key="${l}"]`);
    if (key) { key.disabled = true; key.dataset.state = letters.has(l) ? "correct" : "absent"; }

    if (letters.has(l)) {
      if (navigator.vibrate) navigator.vibrate(8);
      paint(l);
      if ([...letters].every(x => guessed.has(x))) finish(true);
      return;
    }

    misses++;
    if (navigator.vibrate) navigator.vibrate(30);
    setFill(stage, misses / MAX_MISSES);
    stage.classList.remove("is-glug");
    void stage.offsetWidth;
    stage.classList.add("is-glug");
    paint();
    if (misses >= MAX_MISSES) finish(false);
  }

  /* -------------------------------------------- Fin de partie */

  async function finish(won) {
    over = true;
    document.removeEventListener("keydown", onKey);
    keyboard.classList.add("is-off");
    keyboard.querySelectorAll(".key").forEach(k => { k.disabled = true; });
    layoutBtn.hidden = true;

    if (won) {
      stage.classList.add("is-happy");
      stage.dataset.mood = "happy";
      status.textContent = "";
      answer.replaceChildren(h("p", { class: "ana-done" }, name));
      confetti();
      await wait(1300);
    } else {
      stage.classList.add("is-overflow");
      status.textContent = t("bottle.overflow");
      await wait(reducedMotion() ? 200 : 1400);
      if (alive) puff(stage);
      // Le prénom n’apparaît pas ici : il ne se dévoile que si le créateur l’a prévu
      await wait(900);
    }
    if (!alive || !document.body.contains(host)) return;

    if (demo) return demoEndSheet(ctx.creator, won ? t("words.demoEndTitle") : t("bottle.demoLost"));
    const end = { name, onDone: ctx.done, more: ctx.more, last: ctx.last };
    if (won) revealSheet({ title: nameSuccess(cfg, name, ctx.total), ...end });
    else failSheet({ fail: cfg.fail || t("bottle.fFailPh"), anyway: cfg.anyway, ...end });
  }

  return () => {
    alive = false;
    document.removeEventListener("keydown", onKey);
  };
}

/* -------------------------------------------- Création */

function openCreator() {
  const title = input({ placeholder: t("bottle.title"), maxlength: 60 });
  const success = input({ placeholder: t("wordle.fSuccessPh"), maxlength: 120 });
  const fail = input({ placeholder: t("bottle.fFailPh"), maxlength: 120 });
  const anyway = input({ placeholder: t("wordle.fAnywayPh"), maxlength: 120 });
  const reveal = h("input", { type: "checkbox", checked: true, onchange: () => { anyway.disabled = !reveal.checked; } });

  const names = namesBlock({
    maxlength: MAX_LENGTH,
    check: v => (letterCount(v) >= 2 ? "" : (v.trim() ? t("wordle.nameShort") : t("required"))),
    onInput: placeholders
  });
  const multi = multiFields(count => { names.setCount(count); placeholders(); });

  function placeholders() {
    const n = multi.count > 1 ? "" : names.values()[0] || "";
    success.placeholder = multi.count > 1 ? t("multi.successPh") : t("wordle.fSuccessPh") + n;
    anyway.placeholder = multi.count > 1 ? t("multi.anywayPh") : t("wordle.fAnywayPh") + n;
  }

  const sheet = openSheet({
    title: t("bottle.name"),
    content: h("div", { class: "form" },
      field(t("wordle.fTitle"), title),
      multi.countField,
      names.el,
      field(t("wordle.fSuccess"), success),
      field(t("wordle.fFail"), fail),
      h("div", { class: "field" },
        h("label", { class: "check" }, reveal, h("span", null, t("wordle.fAnyway"))),
        anyway
      ),
      multi.betweenField
    ),
    actions: [
      button(t("cancel"), { variant: "ghost", onclick: () => sheet.close() }),
      button(t("createLink"), { variant: "primary", onclick: submit })
    ]
  });

  function submit() {
    if (!names.validate()) return;
    const data = {
      k: KIND,
      n: packList(names.values()),
      t: valueOr(title),
      s: valueOr(success),
      x: valueOr(fail),
      a: reveal.checked ? valueOr(anyway) : "",
      ...multi.extra()
    };
    sheet.close(true);
    showLinks([{ url: gameLink(ROUTE, data) }], data.t);
  }
}
