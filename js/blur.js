/* Baby Roulette : prénom flou (révélation du prénom)
   Le prénom est affiché très flou ; chaque mauvaise réponse le rend un peu plus net.
   Après deux erreurs, on voit le nombre de lettres ; après quatre, la première lettre.
   Le prénom est dessiné dans un canevas (jamais dans le texte de la page), pour ne pas se lire au lecteur d’écran ni se copier.
   Données du lien : { k: "blur", n: prénom, t: titre, s: message de réussite,
                       x: message d’échec, a: révélation après échec (vide = aucune) } */

import { t, lang, NAMES } from "./i18n.js";
import {
  h, button, field, input, valueOr, openSheet, showLinks, toast,
  demoBanner, brokenNotice, madeWith, clearCreateFlag, wait
} from "./ui.js";
import { readParams, gameLink } from "./share.js";
import { confetti, puff } from "./effects.js";
import { normalize } from "./wordle.js";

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
    return { shared: true, name: data.n, title: data.t, success: data.s, fail: data.x, anyway: data.a || "" };
  }
  if (data || legacy || broken) return { broken: true };
  return { shared: false };
}

export function mount(root, { params }) {
  const cfg = readConfig(params);
  const demo = !cfg.shared;
  const list = NAMES[lang()] || NAMES.en;
  const name = demo ? list[Math.floor(Math.random() * list.length)] : String(cfg.name).slice(0, MAX_LENGTH);
  const target = letters(name);
  const title = cfg.title || t("blur.title");
  document.title = title;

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

  root.append(
    h("section", { class: "game game--blur" },
      cfg.broken ? brokenNotice() : null,
      h("h1", { class: "game-title" }, title),
      h("p", { class: "game-help" }, t("blur.help")),
      frame,
      tries,
      hints,
      form,
      guesses,
      demo ? demoBanner(openCreator) : madeWith()
    )
  );

  paint();

  if (demo && params.has("create")) {
    clearCreateFlag(ROUTE);
    openCreator();
  }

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

    if (demo) return demoEnd(won);

    if (won) {
      openSheet({
        title: cfg.success || t("wordle.fSuccessPh") + name,
        tone: "success",
        content: h("p", { class: "reveal-name" }, name)
      });
      return;
    }
    const sheet = openSheet({
      title: cfg.fail || t("wordle.fFailPh"),
      content: null,
      actions: cfg.anyway ? [button(t("continue"), { variant: "primary", onclick: revealAnyway })] : []
    });
    function revealAnyway() {
      sheet.close(true);
      openSheet({ title: cfg.anyway, tone: "success", content: h("p", { class: "reveal-name" }, name) });
      confetti();
    }
  }

  function demoEnd(won) {
    const sheet = openSheet({
      title: won ? t("words.demoEndTitle") : t("blur.demoLost") + name,
      content: h("p", { class: "sheet-lead" }, t("wordle.demoEndText")),
      actions: [
        button(t("cancel"), { variant: "ghost", onclick: () => sheet.close() }),
        button(t("createYours"), { variant: "primary", icon: "plus", onclick: () => { sheet.close(true); openCreator(); } })
      ]
    });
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
  const name = input({ maxlength: MAX_LENGTH, autocapitalize: "words", required: true });
  const success = input({ placeholder: t("wordle.fSuccessPh"), maxlength: 120 });
  const fail = input({ placeholder: t("wordle.fFailPh"), maxlength: 120 });
  const anyway = input({ placeholder: t("wordle.fAnywayPh"), maxlength: 120 });
  const reveal = h("input", { type: "checkbox", checked: true, onchange: () => { anyway.disabled = !reveal.checked; } });
  const nameField = field(t("wordle.fName"), name);
  const error = h("p", { class: "field-error", role: "alert" });
  nameField.append(error);

  name.addEventListener("input", () => {
    const n = name.value.trim();
    success.placeholder = t("wordle.fSuccessPh") + n;
    anyway.placeholder = t("wordle.fAnywayPh") + n;
    if (error.textContent) validate();
  });

  function validate() {
    const ok = letters(name.value).length >= 2;
    error.textContent = ok ? "" : (name.value.trim() ? t("wordle.nameShort") : t("required"));
    name.setAttribute("aria-invalid", ok ? "false" : "true");
    return ok;
  }

  const sheet = openSheet({
    title: t("blur.name"),
    content: h("div", { class: "form" },
      field(t("wordle.fTitle"), title),
      nameField,
      field(t("wordle.fSuccess"), success),
      field(t("wordle.fFail"), fail),
      h("div", { class: "field" },
        h("label", { class: "check" }, reveal, h("span", null, t("wordle.fAnyway"))),
        anyway
      )
    ),
    actions: [
      button(t("cancel"), { variant: "ghost", onclick: () => sheet.close() }),
      button(t("createLink"), { variant: "primary", onclick: submit })
    ]
  });

  function submit() {
    if (!validate()) { name.focus(); return; }
    const data = {
      k: KIND,
      n: name.value.trim(),
      t: valueOr(title),
      s: valueOr(success),
      x: valueOr(fail),
      a: reveal.checked ? valueOr(anyway) : ""
    };
    sheet.close(true);
    showLinks([{ url: gameLink(ROUTE, data) }], data.t);
  }
}
