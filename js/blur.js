/* Baby Roulette : prénom flou (révélation du prénom)
   Le prénom est affiché très flou ; chaque mauvaise réponse le rend un peu plus net.
   Après deux erreurs, on voit le nombre de lettres ; après quatre, la première lettre.
   Le prénom est dessiné dans un canevas (jamais dans le texte de la page), pour ne pas se lire au lecteur d’écran ni se copier.
   Données du lien : { k: "blur", n: prénom (ou tableau : jumeaux…), t: titre, s: message de réussite,
                       x: message d’échec, a: révélation après échec (vide = aucune), y: message entre deux bébés } */

import { t } from "./i18n.js";
import { h, button, field, input, valueOr, openSheet, showLinks, toast, wait } from "./ui.js";
import { readParams, gameLink } from "./share.js";
import { confetti, puff } from "./effects.js";
import { normalize } from "./wordle.js";
import {
  asList, packList, multiFields, namesBlock, mountNames, nameSuccess, revealSheet, failSheet, demoEndSheet
} from "./multi.js";

const ROUTE = "blur-reveal";
const KIND = "blur";
const MAX_TRIES = 6;
const MAX_LENGTH = 20;
const BLUR = [30, 22, 16, 11, 7, 4];   // flou (px) selon le nombre d’erreurs
const HINT_LENGTH = 2;                 // erreurs avant d’afficher le nombre de lettres
const HINT_FIRST = 4;                  // erreurs avant d’afficher la première lettre

// Comparaison sans accents, sans espaces ni tirets : « Marie-Élise » = « marie elise » = « marieelise »
const letters = text => normalize(text).replace(/[^a-z]/g, "");

function readConfig(params) {
  const { data, legacy, broken } = readParams(params);
  if (data && data.k === KIND && data.n) {
    const names = asList(data.n).map(n => String(n).slice(0, MAX_LENGTH));
    if (names.length) return { shared: true, names, title: data.t, success: data.s, fail: data.x, anyway: data.a || "", between: data.y };
  }
  if (data || legacy || broken) return { broken: true };
  return { shared: false };
}

export function mount(root, { params }) {
  const cfg = readConfig(params);
  return mountNames(root, {
    params, cfg, route: ROUTE, cls: "blur", titleKey: "blur.title", helpKey: "blur.help", creator: openCreator, play
  });
}

// Un prénom flou (une manche : un prénom)
function play(host, ctx) {
  const { cfg, demo, name } = ctx;
  const target = letters(name);

  let misses = 0, over = false, alive = true;
  const tried = new Set();

  /* -------------------------------------------- Plateau */

  const canvas = h("canvas", { class: "blur-canvas", role: "img", "aria-label": t("blur.aria") });
  const frame = h("div", { class: "blur-frame" }, canvas);
  const hints = h("p", { class: "blur-hints", "aria-live": "polite" });
  const tries = h("p", { class: "blur-tries", "aria-live": "polite" });
  const guesses = h("ul", { class: "blur-guesses", "aria-label": t("blur.tried") });

  const guess = input({
    class: "blur-input", maxlength: MAX_LENGTH + 10, autocapitalize: "words", enterkeyhint: "send",
    placeholder: t("blur.guessPh"), "aria-label": t("blur.guessPh")
  });
  const submitBtn = button(t("wordle.enter"), { variant: "primary", type: "submit" });
  const form = h("form", { class: "blur-form", onsubmit: e => { e.preventDefault(); submit(); } }, guess, submitBtn);

  host.append(frame, tries, hints, form, guesses);
  paint();

  /* -------------------------------------------- Dessin du prénom */

  let resizeTimer = 0;
  const onResize = () => { clearTimeout(resizeTimer); resizeTimer = setTimeout(draw, 120); };
  window.addEventListener("resize", onResize);
  const scheme = matchMedia("(prefers-color-scheme: dark)");
  scheme.addEventListener?.("change", draw);

  // On attend la police d’affichage, sinon le prénom serait dessiné dans une autre
  const fontReady = document.fonts?.load ? document.fonts.load('800 64px "Sniglet"').catch(() => {}) : Promise.resolve();
  fontReady.then(() => { if (alive) draw(); });
  draw();

  function draw() {
    const rect = frame.getBoundingClientRect();
    if (!rect.width) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = rect.width, hgt = rect.height;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(hgt * dpr);
    const ctx = canvas.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, hgt);

    const ink = getComputedStyle(document.documentElement).getPropertyValue("--ink").trim() || "#2B2257";
    let size = Math.min(hgt * .55, 96);
    const font = s => `800 ${s}px Sniglet, "Arial Rounded MT Bold", "Trebuchet MS", sans-serif`;
    ctx.font = font(size);
    const width = ctx.measureText(name).width;
    if (width > w * .86) size *= (w * .86) / width;
    ctx.font = font(size);
    ctx.fillStyle = ink;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(name, w / 2, hgt / 2 + size * .04);
  }

  /* -------------------------------------------- État affiché */

  function paint() {
    const blur = over ? 0 : BLUR[Math.min(misses, BLUR.length - 1)];
    canvas.style.setProperty("--blur", `${blur}px`);

    const left = MAX_TRIES - misses;
    tries.textContent = over ? "" : `${t("blur.triesLeft")} ${left}`;

    const parts = [];
    if (misses >= HINT_LENGTH) parts.push(`${t("blur.hintLength")} ${target.length}`);
    if (misses >= HINT_FIRST) parts.push(`${t("blur.hintFirst")} ${target[0].toUpperCase()}`);
    hints.textContent = over ? "" : parts.join(" · ");
  }

  function addGuess(text) {
    guesses.append(h("li", null, text));
  }

  /* -------------------------------------------- Réponses */

  function submit() {
    if (over) return;
    const raw = guess.value.trim();
    const value = letters(raw);
    if (!value) { guess.focus(); return; }
    if (tried.has(value)) {
      toast(t("blur.already"));
      guess.select();
      return;
    }
    tried.add(value);
    guess.value = "";

    if (value === target) return finish(true);

    misses++;
    addGuess(raw);
    frame.classList.remove("is-shake");
    void frame.offsetWidth;
    frame.classList.add("is-shake");
    if (navigator.vibrate) navigator.vibrate(30);

    if (misses >= MAX_TRIES) return finish(false);
    paint();
    tries.textContent = `${t("blur.wrong")} ${tries.textContent}`;
    guess.focus();
  }

  /* -------------------------------------------- Fin de partie */

  async function finish(won) {
    over = true;
    guess.disabled = true;
    submitBtn.disabled = true;
    form.hidden = true;
    paint();
    frame.classList.add(won ? "is-won" : "is-lost");
    if (won) confetti();
    else puff(frame);
    await wait(won ? 1300 : 900);
    if (!alive) return;

    if (demo) return demoEndSheet(ctx.creator, won ? t("words.demoEndTitle") : t("blur.demoLost") + name);

    const end = { name, onDone: ctx.done, more: ctx.more, last: ctx.last };
    if (won) revealSheet({ title: nameSuccess(cfg, name, ctx.total), ...end });
    else failSheet({ fail: cfg.fail || t("wordle.fFailPh"), anyway: cfg.anyway, ...end });
  }

  return () => {
    alive = false;
    clearTimeout(resizeTimer);
    window.removeEventListener("resize", onResize);
    scheme.removeEventListener?.("change", draw);
  };
}

/* -------------------------------------------- Création */

function openCreator() {
  const title = input({ placeholder: t("blur.title"), maxlength: 60 });
  const success = input({ placeholder: t("wordle.fSuccessPh"), maxlength: 120 });
  const fail = input({ placeholder: t("wordle.fFailPh"), maxlength: 120 });
  const anyway = input({ placeholder: t("wordle.fAnywayPh"), maxlength: 120 });
  const reveal = h("input", { type: "checkbox", checked: true, onchange: () => { anyway.disabled = !reveal.checked; } });

  const names = namesBlock({
    maxlength: MAX_LENGTH,
    check: v => (letters(v).length >= 2 ? "" : (v.trim() ? t("wordle.nameShort") : t("required"))),
    onInput: placeholders
  });
  const multi = multiFields(count => { names.setCount(count); placeholders(); });

  function placeholders() {
    const n = names.values()[0] || "";
    success.placeholder = multi.count > 1 ? t("multi.successPh") : t("wordle.fSuccessPh") + n;
    anyway.placeholder = multi.count > 1 ? t("multi.anywayPh") : t("wordle.fAnywayPh") + n;
  }

  const sheet = openSheet({
    title: t("blur.name"),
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
