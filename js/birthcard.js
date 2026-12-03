/* Baby Roulette : faire-part de naissance (catégorie Annonce)
   Une enveloppe qu’on ouvre d’un tap : le rabat se soulève, la carte sort, puis le prénom et les détails
   apparaissent un à un. Tout tient dans le lien, sans serveur.
   Données du lien : { k: "card", n: prénom(s), d: date (AAAA-MM-JJ), h: heure (HH:MM), w: poids (g),
                       l: taille (cm), c: lieu, f: parents, m: phrase d’annonce, x: petit mot de la fin,
                       e: emoji, p: palette } */

import { t, lang, NAMES } from "./i18n.js";
import {
  h, svg, ICONS, button, field, input, valueOr, openSheet, showLinks, fieldset, wait, reducedMotion,
  demoBanner, brokenNotice, madeWith, clearCreateFlag, firstGrapheme
} from "./ui.js";
import { readParams, gameLink } from "./share.js";
import { confetti } from "./effects.js";
import { paletteOf, palettePicker } from "./reveal.js";
import { paletteColors, emojiPicker } from "./announce.js";

const ROUTE = "birth-card";
const KIND = "card";
const EMOJIS = ["🐣", "🧸", "🌙", "⭐", "🌸", "🦊", "🐘", "🐰", "🌈", "👶"];

const str = (v, max) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const isDate = v => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v));
const isTime = v => typeof v === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(v);
const num = (v, min, max) => (Number.isFinite(Number(v)) && Number(v) >= min && Number(v) <= max ? Number(v) : null);

function readConfig(params) {
  const { data, legacy, broken } = readParams(params);
  if (data && data.k === KIND && str(data.n, 60)) {
    return {
      shared: true,
      name: str(data.n, 60),
      date: isDate(data.d) ? data.d : "",
      time: isTime(data.h) ? data.h : "",
      weight: num(data.w, 300, 7000),
      length: num(data.l, 20, 70),
      place: str(data.c, 60),
      parents: str(data.f, 80),
      intro: str(data.m, 140),
      outro: str(data.x, 220),
      emoji: firstGrapheme(str(data.e, 16)) || "🐣",
      palette: paletteOf(data.p)
    };
  }
  if (data || legacy || broken) return { broken: true };
  return { shared: false };
}

const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

function demoConfig() {
  const list = NAMES[lang()] || NAMES.en;
  return {
    shared: false, name: list[Math.floor(Math.random() * list.length)], date: today(), time: "07:42",
    weight: 3350, length: 50, place: "", parents: t("bc.demoParents"), intro: "", outro: t("bc.demoOutro"),
    emoji: "🐣", palette: "classic"
  };
}

export function mount(root, { params }) {
  let cfg = readConfig(params);
  const demo = !cfg.shared;
  if (demo) cfg = { ...demoConfig(), broken: cfg.broken };
  document.title = cfg.shared ? `${cfg.name} · ${t("bc.name")}` : t("bc.name");

  const stage = h("div", { class: "bc-stage" });
  root.append(
    h("section", { class: "game game--birthcard", "data-palette": cfg.palette },
      cfg.broken ? brokenNotice() : null,
      stage,
      demo ? demoBanner(openCreator) : madeWith()
    )
  );

  let alive = true;
  const start = () => envelope(stage, cfg, () => alive);
  start();

  if (demo && params.has("create")) {
    clearCreateFlag(ROUTE);
    openCreator();
  }
  return () => { alive = false; };
}

/* =========================================================
   Enveloppe, puis carte
   ========================================================= */

function envelope(stage, cfg, isAlive) {
  let opened = false;
  const env = h("button", { class: "bc-env", type: "button", "aria-label": t("bc.openAria"), onclick: open },
    h("span", { class: "bc-env-back", "aria-hidden": "true" }),
    h("span", { class: "bc-env-card", "aria-hidden": "true" }, h("span", null, cfg.emoji)),
    h("span", { class: "bc-env-pocket", "aria-hidden": "true" }),
    h("span", { class: "bc-env-flap", "aria-hidden": "true" }),
    h("span", { class: "bc-env-seal", "aria-hidden": "true" }, "♥")
  );
  const hint = h("p", { class: "ann-hint" }, t(matchMedia("(pointer: coarse)").matches ? "bc.hintTouch" : "bc.hint"));
  stage.replaceChildren(
    h("p", { class: "bc-kicker" }, t("bc.kicker")),
    h("div", { class: "bc-env-wrap" }, env),
    hint
  );

  async function open() {
    if (opened) return;
    opened = true;
    env.disabled = true;
    hint.textContent = "";
    stage.classList.add("is-opening");
    if (navigator.vibrate) navigator.vibrate(15);
    const fast = reducedMotion();
    env.classList.add("is-open");                    // le rabat se soulève
    await wait(fast ? 0 : 650);
    env.classList.add("is-out");                     // la carte sort, l’enveloppe descend
    await wait(fast ? 0 : 1100);
    if (!isAlive()) return;
    showCard(stage, cfg, () => envelope(stage, cfg, isAlive));
  }
}

function formatDate(iso) {
  try {
    return new Date(`${iso}T12:00:00`).toLocaleDateString(lang(), { weekday: "long", day: "numeric", month: "long", year: "numeric" });
  } catch { return iso; }
}

function formatTime(hm) {
  try {
    const [hh, mm] = hm.split(":").map(Number);
    const d = new Date(2000, 0, 1, hh, mm);
    return d.toLocaleTimeString(lang(), { hour: "2-digit", minute: "2-digit" });
  } catch { return hm; }
}

const formatWeight = g => `${(g / 1000).toLocaleString(lang(), { minimumFractionDigits: 2, maximumFractionDigits: 3 })} kg`;
const formatLength = cm => `${cm.toLocaleString(lang(), { maximumFractionDigits: 1 })} cm`;

function showCard(stage, cfg, replay) {
  let i = 0;
  const step = () => ({ "--i": i++ });

  const details = [
    cfg.date ? ["📅", t("bc.born"), formatDate(cfg.date)] : null,
    cfg.time ? ["⏰", t("bc.at"), formatTime(cfg.time)] : null,
    cfg.weight ? ["⚖️", t("bc.weight"), formatWeight(cfg.weight)] : null,
    cfg.length ? ["📏", t("bc.length"), formatLength(cfg.length)] : null,
    cfg.place ? ["📍", t("bc.place"), cfg.place] : null
  ].filter(Boolean);

  // Le prénom lettre par lettre (les emojis composés restent entiers)
  const graphemes = typeof Intl !== "undefined" && Intl.Segmenter
    ? [...new Intl.Segmenter(undefined, { granularity: "grapheme" }).segment(cfg.name)].map(s => s.segment)
    : [...cfg.name];

  const intro = cfg.intro || (cfg.parents ? `${cfg.parents} ${t("bc.introWith")}` : t("bc.introPh"));

  const card = h("article", { class: "bc-card", "aria-label": `${t("bc.name")} : ${cfg.name}` },
    h("span", { class: "bc-corner bc-corner--tl", "aria-hidden": "true" }),
    h("span", { class: "bc-corner bc-corner--br", "aria-hidden": "true" }),
    h("span", { class: "bc-stars", "aria-hidden": "true" }, ["✦", "✧", "✦", "✧", "✦"].map((s, k) => h("i", { style: { "--k": k } }, s))),
    h("span", { class: "bc-emoji bc-in", style: step(), "aria-hidden": "true" }, cfg.emoji),
    h("p", { class: "bc-intro bc-in", style: step() }, intro),
    h("h1", { class: "bc-name", style: { "--i": i } },
      graphemes.map((g, k) => h("span", { class: g === " " ? "is-space" : "", style: { "--l": k, "--i": i }, "aria-hidden": "true" }, g === " " ? " " : g)),
      h("span", { class: "sr-only" }, cfg.name)
    ),
    h("p", { class: "bc-divider bc-in", style: { "--i": (i += 2) }, "aria-hidden": "true" }, "♡"),
    details.length ? h("dl", { class: "bc-details" },
      details.map(([icon, label, value]) => h("div", { class: "bc-in", style: step() },
        h("dt", null, h("span", { "aria-hidden": "true" }, icon), h("span", { class: "sr-only" }, label)),
        h("dd", null, value)
      ))
    ) : null,
    cfg.parents && cfg.intro ? h("p", { class: "bc-parents bc-in", style: step() }, cfg.parents) : null,
    cfg.outro ? h("p", { class: "bc-outro bc-in", style: step() }, cfg.outro) : null
  );

  const again = h("button", { class: "link-btn ann-again", type: "button", onclick: replay },
    svg(ICONS.refresh), h("span", null, t("bc.again")));
  stage.classList.remove("is-opening");
  stage.replaceChildren(card, again);
  requestAnimationFrame(() => card.classList.add("is-in"));
  setTimeout(() => confetti({ colors: paletteColors(cfg.palette) }), reducedMotion() ? 0 : 700);
}

/* =========================================================
   Création
   ========================================================= */

function openCreator() {
  const uid = `bc${Date.now().toString(36)}`;
  const name = input({ maxlength: 60, autocapitalize: "words", required: true });
  const nameErr = h("p", { class: "field-error", role: "alert" });
  const date = h("input", { type: "date", value: today() });
  const time = h("input", { type: "time" });
  const weight = h("input", { type: "number", inputmode: "decimal", step: "0.01", placeholder: "3,40" });
  const length = h("input", { type: "number", inputmode: "decimal", min: "20", max: "70", step: "0.5", placeholder: "50" });
  const place = input({ maxlength: 60, placeholder: t("bc.placePh") });
  const parents = input({ maxlength: 80, placeholder: t("bc.parentsPh") });
  const intro = input({ maxlength: 140, placeholder: t("bc.introPh") });
  const outro = h("textarea", { class: "textarea", maxlength: 220, rows: 2, placeholder: t("bc.outroPh") });
  const emoji = emojiPicker(`${uid}-e`, EMOJIS, "🐣");
  const palette = palettePicker(`${uid}-p`);
  name.addEventListener("input", () => { nameErr.textContent = ""; });

  const nameField = field(t("bc.fName"), name, { hint: t("bc.fNameHint") });
  nameField.append(nameErr);

  const sheet = openSheet({
    title: t("bc.name"),
    content: h("div", { class: "form" },
      nameField,
      h("div", { class: "form-pair" },
        field(t("bc.fDate"), date, { optional: true }),
        field(t("bc.fTime"), time, { optional: true })
      ),
      h("div", { class: "form-pair" },
        field(t("bc.fWeight"), weight, { optional: true }),
        field(t("bc.fLength"), length, { optional: true })
      ),
      field(t("bc.fPlace"), place, { optional: true }),
      field(t("bc.fParents"), parents, { optional: true }),
      field(t("bc.fIntro"), intro, { optional: true, hint: t("bc.fIntroHint") }),
      field(t("bc.fOutro"), outro, { optional: true }),
      fieldset(t("ann.fEmoji"), emoji.el),
      fieldset(t("palette.f"), palette.el)
    ),
    actions: [
      button(t("cancel"), { variant: "ghost", onclick: () => sheet.close() }),
      button(t("createLink"), { variant: "primary", onclick: submit })
    ]
  });

  function submit() {
    if (!name.value.trim()) { nameErr.textContent = t("required"); name.focus(); return; }
    const data = { k: KIND, n: name.value.trim(), e: emoji.value };
    if (isDate(date.value)) data.d = date.value;
    if (isTime(time.value)) data.h = time.value;
    const kg = parseFloat(String(weight.value).replace(",", "."));
    // Poids saisi en kg (3,4) ou en grammes (3400)
    if (Number.isFinite(kg) && kg > 0) data.w = Math.round(kg < 20 ? kg * 1000 : kg);
    const cm = parseFloat(String(length.value).replace(",", "."));
    if (Number.isFinite(cm) && cm > 0) data.l = Math.round(cm * 10) / 10;
    if (place.value.trim()) data.c = place.value.trim();
    if (parents.value.trim()) data.f = parents.value.trim();
    if (intro.value.trim()) data.m = intro.value.trim();
    if (outro.value.trim()) data.x = outro.value.trim();
    if (palette.value !== "classic") data.p = palette.value;
    sheet.close(true);
    showLinks([{ url: gameLink(ROUTE, data) }], `${t("bc.name")} · ${data.n}`);
  }
}
