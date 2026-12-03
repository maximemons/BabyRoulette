/* Baby Roulette : faire-part de naissance (catégorie Annonce)
   Une enveloppe qu’on ouvre d’un tap : le rabat se soulève, la carte sort, puis le prénom et les détails
   apparaissent un à un. Tout tient dans le lien, sans serveur.
   Données du lien : { k: "card", n: prénom(s), d: date (AAAA-MM-JJ), h: heure (HH:MM), w: poids (g),
                       l: taille (cm), c: lieu, f: parents, m: phrase d’annonce, x: petit mot de la fin,
                       e: emoji, p: palette, i: lien photo du haut, v: lien photo du dos }
   Photos (facultatives) : des liens https vers des images hébergées ailleurs, dans le JSON :
     i: photo du haut (à la place de l’emoji), v: photo du dos de la carte.
   Les anciens liens (photo encodée en base64url dans &ph= / &pv=) restent lisibles.
   Si une image ne se charge pas, on retombe sur l’emoji / le dos décoré.
   La carte sort de l’enveloppe côté dos, se retourne d’elle-même côté texte, puis se retourne à chaque clic. */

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

/* ---------------------------------------------------- Photos : des liens vers des images */

const MAX_URL = 600;
const MAX_LEGACY_CHARS = 60000;

// Lien d’image accepté : https:// uniquement (le site est en https, un http serait bloqué), sans espace
function photoUrl(value) {
  if (typeof value !== "string") return "";
  const v = value.trim();
  if (!v || v.length > MAX_URL || /\s/.test(v)) return "";
  try {
    const u = new URL(v);
    if (u.protocol !== "https:" || !u.hostname.includes(".") || u.username || u.password) return "";
    return u.href;
  } catch { return ""; }
}

// Anciens liens : photo encodée dans le lien (&ph= / &pv=, WebP ou JPEG en base64url). Lus encore, plus créés.
function legacyPhotoSrc(value) {
  if (typeof value !== "string" || !value || value.length > MAX_LEGACY_CHARS || !/^[A-Za-z0-9_-]+$/.test(value)) return "";
  let b64 = value.replace(/-/g, "+").replace(/_/g, "/");
  while (b64.length % 4) b64 += "=";
  let head;
  try { head = atob(b64.slice(0, 16)); } catch { return ""; }
  const code = k => head.charCodeAt(k);
  const isJpeg = code(0) === 0xFF && code(1) === 0xD8 && code(2) === 0xFF;
  const isWebp = head.slice(0, 4) === "RIFF" && head.slice(8, 12) === "WEBP";
  if (!isJpeg && !isWebp) return "";
  return `data:image/${isJpeg ? "jpeg" : "webp"};base64,${b64}`;
}

// <img> d’une photo distante : pas de referrer, chargement paresseux ; si l’image ne charge pas, `onFail`
function remoteImg(src, attrs, onFail) {
  return h("img", {
    src, referrerpolicy: "no-referrer", decoding: "async", ...attrs,
    onerror: onFail ? e => onFail(e.currentTarget) : null
  });
}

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
      palette: paletteOf(data.p),
      photo: photoUrl(data.i) || legacyPhotoSrc(params.get("ph")),
      back: photoUrl(data.v) || legacyPhotoSrc(params.get("pv"))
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
    emoji: "🐣", palette: "classic", photo: "", back: ""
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
    h("span", { class: "bc-env-card", "aria-hidden": "true" },
      cfg.photo
        ? remoteImg(cfg.photo, { class: "bc-env-photo", alt: "" }, img => img.replaceWith(h("span", null, cfg.emoji)))
        : h("span", null, cfg.emoji)),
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

  const card = h("article", { class: "bc-card bc-face", "aria-label": `${t("bc.name")} : ${cfg.name}` },
    h("span", { class: "bc-corner bc-corner--tl", "aria-hidden": "true" }),
    h("span", { class: "bc-corner bc-corner--br", "aria-hidden": "true" }),
    h("span", { class: "bc-stars", "aria-hidden": "true" }, ["✦", "✧", "✦", "✧", "✦"].map((s, k) => h("i", { style: { "--k": k } }, s))),
    cfg.photo
      ? h("span", { class: "bc-photo bc-in", style: step() },
          remoteImg(cfg.photo, { alt: t("bc.photoAlt") }, img => {
            const wrap = img.parentNode;
            wrap.className = "bc-emoji bc-in";
            wrap.setAttribute("aria-hidden", "true");
            wrap.replaceChildren(cfg.emoji);
          }))
      : h("span", { class: "bc-emoji bc-in", style: step(), "aria-hidden": "true" }, cfg.emoji),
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

  // Dos de la carte : la photo, ou à défaut (ou si elle ne charge pas) un joli dos aux couleurs de la palette
  const deco = () => h("span", { class: "bc-back-deco", "aria-hidden": "true" },
    h("span", { class: "bc-back-badge" },
      cfg.photo ? remoteImg(cfg.photo, { alt: "" }, img => img.replaceWith(cfg.emoji)) : cfg.emoji),
    h("span", { class: "bc-back-heart" }, "♥"));
  const back = h("div", { class: `bc-back bc-face${cfg.back ? " has-photo" : ""}` },
    cfg.back
      ? remoteImg(cfg.back, { class: "bc-back-photo", alt: t("bc.backAlt") }, img => {
          back.classList.remove("has-photo");
          img.replaceWith(deco());
        })
      : deco()
  );

  const inner = h("div", { class: "bc-flip-inner is-back" }, card, back);
  const flip = h("div", { class: "bc-flip", title: t("bc.flip"), onclick: () => turn() }, inner);
  const flipBtn = h("button", { class: "link-btn bc-flip-btn", type: "button", onclick: () => turn() },
    h("span", { "aria-hidden": "true" }, "⟲"), h("span", null, t("bc.flip")));
  const again = h("button", { class: "link-btn ann-again", type: "button", onclick: () => { alive = false; replay(); } },
    svg(ICONS.refresh), h("span", null, t("bc.again")));

  let showingBack = true, revealed = false, alive = true;
  function setSide(toBack) {
    showingBack = toBack;
    inner.classList.toggle("is-back", toBack);
    card.inert = toBack; card.setAttribute("aria-hidden", String(toBack));
    back.inert = !toBack; back.setAttribute("aria-hidden", String(!toBack));
    if (!toBack && !revealed) {
      revealed = true;
      card.classList.add("is-in");
      setTimeout(() => { if (alive) confetti({ colors: paletteColors(cfg.palette) }); }, reducedMotion() ? 0 : 500);
    }
  }
  function turn() {
    if (navigator.vibrate) navigator.vibrate(10);
    setSide(!showingBack);
  }

  stage.classList.remove("is-opening");
  stage.replaceChildren(flip, h("div", { class: "bc-actions" }, flipBtn, again));
  setSide(true);
  requestAnimationFrame(() => flip.classList.add("is-in"));
  // On laisse voir le dos, puis la carte se retourne d’elle-même côté texte (sauf si on l’a déjà fait au clic)
  const hold = reducedMotion() ? 1200 : cfg.back ? 2600 : 1800;
  setTimeout(() => { if (alive && document.body.contains(flip) && !revealed) setSide(false); }, hold);
}

/* =========================================================
   Création
   ========================================================= */

// Lien vers une photo : champ d’adresse, aperçu, vérification que l’image se charge
function photoLink(shape, label) {
  let value = "", token = 0, checking = null;
  const url = h("input", {
    type: "url", inputmode: "url", autocomplete: "off", autocapitalize: "off", spellcheck: "false",
    maxlength: MAX_URL, placeholder: "https://…", "aria-label": `${label} · ${t("bc.photoPick")}`,
    oninput: () => schedule(), onchange: () => check(), onpaste: () => setTimeout(check, 0)
  });
  const preview = h("span", { class: `bc-pick-preview bc-pick-preview--${shape}`, "aria-hidden": "true" }, "🔗");
  const remove = h("button", { class: "link-btn", type: "button", hidden: true, onclick: clear }, t("bc.photoRemove"));
  const status = h("p", { class: "field-hint", role: "status" });
  const el = h("div", { class: "bc-pick" }, preview,
    h("div", { class: "bc-pick-side" }, url, h("div", { class: "bc-pick-btns" }, remove), status));

  let timer = 0;
  function schedule() { clearTimeout(timer); timer = setTimeout(check, 500); }

  function check() {
    clearTimeout(timer);
    const raw = url.value.trim();
    const mine = ++token;
    status.classList.remove("is-warning");
    remove.hidden = !raw;
    if (!raw) { value = ""; checking = null; preview.replaceChildren("🔗"); status.textContent = ""; return; }
    const src = photoUrl(raw);
    if (!src) {
      value = ""; checking = null;
      preview.replaceChildren("🔗");
      status.classList.add("is-warning");
      status.textContent = t("bc.photoBadUrl");
      return;
    }
    value = src;
    status.textContent = t("bc.photoWorking");
    checking = new Promise(resolve => {
      const img = remoteImg(src, { alt: "" });
      img.addEventListener("load", () => {
        if (mine === token) {
          preview.replaceChildren(img);
          status.textContent = t("bc.photoOk");
        }
        resolve();
      });
      img.addEventListener("error", () => {
        if (mine === token) {
          preview.replaceChildren("⚠️");
          status.classList.add("is-warning");
          status.textContent = t("bc.photoError");
        }
        resolve();
      });
    }).finally(() => { if (mine === token) checking = null; });
  }

  function clear() {
    token++; value = ""; checking = null; clearTimeout(timer);
    url.value = "";
    preview.replaceChildren("🔗");
    remove.hidden = true;
    status.classList.remove("is-warning");
    status.textContent = "";
    url.focus();
  }

  return {
    el,
    // Valeur au moment de l’envoi (le champ a pu changer sans « change »)
    get value() { if (photoUrl(url.value) !== value) check(); return value; },
    // Attend la vérification en cours, 4 s au plus : un lien qui ne charge pas est gardé quand même
    ready: () => Promise.race([checking || Promise.resolve(), wait(4000)])
  };
}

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
  const photo = photoLink("round", t("bc.fPhoto"));
  const backPhoto = photoLink("card", t("bc.fBack"));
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
      fieldset(t("bc.fPhoto"), photo.el),
      fieldset(t("ann.fEmoji"), h("div", null, h("p", { class: "field-hint" }, t("bc.fEmojiHint")), emoji.el)),
      fieldset(t("bc.fBack"), backPhoto.el),
      h("p", { class: "field-hint" }, t("bc.photoNote")),
      fieldset(t("palette.f"), palette.el)
    ),
    actions: [
      button(t("cancel"), { variant: "ghost", onclick: () => sheet.close() }),
      button(t("createLink"), { variant: "primary", onclick: submit })
    ]
  });

  async function submit() {
    if (!name.value.trim()) { nameErr.textContent = t("required"); name.focus(); return; }
    const top = photo.value, rear = backPhoto.value;
    await Promise.all([photo.ready(), backPhoto.ready()]);
    const data = { k: KIND, n: name.value.trim(), e: emoji.value };
    if (top) data.i = top;
    if (rear) data.v = rear;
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
