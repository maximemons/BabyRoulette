/* Baby Roulette : message personnalisé (catégorie Annonce)
   « Tu vas être mamie ! », « Veux-tu être mon parrain ? »… Le message est caché, au choix :
   - dans une carte à déplier (on l’ouvre d’un tap),
   - sous un flou (on tapote ou on secoue le téléphone, comme l’œuf, et il devient net),
   - dans une bulle de savon (on la touche, ou on souffle dans le micro, pour la faire éclater).
   Tout tient dans le lien, sans serveur. Le créateur peut faire un lien par personne (un message chacun).
   Données du lien : { k: "msg", o: destinataire, m: message, s: petit mot en plus, w: signature,
                       e: emoji, v: "card" | "blur" | "bubble", p: palette } */

import { t } from "./i18n.js";
import {
  h, svg, ICONS, button, field, input, valueOr, openSheet, showLinks, fieldset, wait, reducedMotion,
  demoBanner, brokenNotice, madeWith, clearCreateFlag, firstGrapheme
} from "./ui.js";
import { readParams, gameLink } from "./share.js";
import { confetti } from "./effects.js";
import { PALETTES, paletteOf, palettePicker } from "./reveal.js";
import { shakeListener } from "./shake.js";

const ROUTE = "announce";
const KIND = "msg";
const MODES = ["card", "blur", "bubble"];
const MODE_ICONS = { card: "💌", blur: "🌫️", bubble: "🫧" };
export const EMOJIS = ["💌", "👶", "🍼", "🧸", "🐣", "🌸", "⭐", "🎀", "🌈", "💕"];
const BLUR_TAPS = 8;
const BUBBLE_TAPS = 3;
const MAX_PEOPLE = 12;

export const paletteColors = p => {
  const pal = PALETTES[paletteOf(p)];
  return [...pal.boy.slice(0, 2), ...pal.girl.slice(0, 2), "#FFC94A", "#FFFFFF"];
};

const str = (v, max) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const touchDevice = () => matchMedia("(pointer: coarse)").matches;
const hasMic = () => !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia) && window.isSecureContext !== false;

function readConfig(params) {
  const { data, legacy, broken } = readParams(params);
  if (data && data.k === KIND && str(data.m, 160)) {
    return {
      shared: true,
      to: str(data.o, 40),
      message: str(data.m, 160),
      sub: str(data.s, 200),
      from: str(data.w, 60),
      emoji: firstGrapheme(str(data.e, 16)) || "💌",
      mode: MODES.includes(data.v) ? data.v : "card",
      palette: paletteOf(data.p)
    };
  }
  if (data || legacy || broken) return { broken: true };
  return { shared: false };
}

function demoConfig(mode) {
  return {
    shared: false, to: "", message: t("ann.demoMessage"), sub: t("ann.demoSub"), from: "",
    emoji: "🎀", mode, palette: "classic"
  };
}

export function mount(root, { params }) {
  let cfg = readConfig(params);
  const demo = !cfg.shared;
  if (demo) cfg = { ...demoConfig(MODES.includes(params.get("v")) ? params.get("v") : "card"), broken: cfg.broken };
  document.title = t("ann.pageTitle");

  const stage = h("div", { class: "ann-stage" });
  const greeting = h("p", { class: "ann-greeting" }, cfg.to ? `${cfg.to}, ${t("ann.forYou")}` : t("ann.forYouAnon"));
  const demoModes = demo
    ? h("div", { class: "ann-demo-modes", role: "group", "aria-label": t("ann.fMode") },
      MODES.map(m => h("a", {
        class: "filter-chip", href: `#/${ROUTE}?v=${m}`,
        "aria-pressed": String(m === cfg.mode)
      }, `${MODE_ICONS[m]} ${t(`ann.mode.${m}`)}`)))
    : null;

  const section = h("section", { class: "game game--announce", "data-palette": cfg.palette },
    cfg.broken ? brokenNotice() : null,
    demoModes,
    greeting,
    stage,
    demo ? demoBanner(openCreator) : madeWith()
  );
  root.append(section);

  let stop = null;
  const start = () => {
    if (stop) stop();
    stage.replaceChildren();
    const play = cfg.mode === "blur" ? playBlur : cfg.mode === "bubble" ? playBubble : playCard;
    stop = play(stage, cfg, () => revealed(stage, cfg, start));
  };
  start();

  if (demo && params.has("create")) {
    clearCreateFlag(ROUTE);
    openCreator();
  }
  return () => { if (stop) stop(); };
}

/* =========================================================
   Le message, une fois révélé
   ========================================================= */

function messageCard(cfg, extra = "") {
  return h("div", { class: `ann-message ${extra}`.trim() },
    h("span", { class: "ann-emoji", "aria-hidden": "true" }, cfg.emoji),
    h("p", { class: "ann-text" }, cfg.message),
    cfg.sub ? h("p", { class: "ann-sub" }, cfg.sub) : null,
    cfg.from ? h("p", { class: "ann-from" }, `${t("ann.signed")} ${cfg.from}`) : null
  );
}

function revealed(stage, cfg, replay) {
  confetti({ colors: paletteColors(cfg.palette) });
  if (navigator.vibrate) navigator.vibrate([30, 60, 30]);
  const again = h("button", { class: "link-btn ann-again", type: "button", onclick: replay },
    svg(ICONS.refresh), h("span", null, t("ann.again")));
  stage.append(again);
}

/* =========================================================
   Carte à déplier
   ========================================================= */

function playCard(stage, cfg, onDone) {
  let open = false;
  const hint = h("p", { class: "ann-hint", "aria-live": "polite" }, t(touchDevice() ? "ann.cardHintTouch" : "ann.cardHint"));
  const inside = messageCard(cfg, "ann-card-page");
  inside.setAttribute("aria-hidden", "true");
  const card = h("button", { class: "ann-card", type: "button", "aria-label": t("ann.cardAria"), onclick: unfold },
    h("span", { class: "ann-card-left", "aria-hidden": "true" },
      h("span", { class: "ann-card-doodle" }, "♡ ✦ ♡")
    ),
    inside,
    h("span", { class: "ann-card-cover", "aria-hidden": "true" },
      h("span", { class: "ann-card-front" },
        h("span", { class: "ann-card-seal" }, cfg.emoji),
        h("span", { class: "ann-card-to" }, cfg.to ? `${t("ann.for")} ${cfg.to}` : t("ann.surprise")),
        h("span", { class: "ann-card-open" }, t("ann.openMe"))
      ),
      h("span", { class: "ann-card-back" }, h("span", null, "✦ ♡ ✦"))
    )
  );
  stage.append(h("div", { class: "ann-card-wrap" }, card), hint);

  async function unfold() {
    if (open) return;
    open = true;
    card.classList.add("is-open");
    card.disabled = true;
    inside.removeAttribute("aria-hidden");
    hint.textContent = "";
    if (navigator.vibrate) navigator.vibrate(15);
    await wait(reducedMotion() ? 0 : 900);
    if (!document.body.contains(card)) return;
    onDone();
  }
  return () => {};
}

/* =========================================================
   Message flou : tapoter ou secouer
   ========================================================= */

function playBlur(stage, cfg, onDone) {
  let taps = 0, done = false;
  const msg = messageCard(cfg, "ann-blur-card");
  msg.setAttribute("aria-hidden", "true");
  const box = h("button", { class: "ann-blur", type: "button", "aria-label": t("ann.blurAria"), onclick: tap },
    msg,
    h("span", { class: "ann-frost", "aria-hidden": "true" })
  );
  const shake = shakeListener(tap);
  const hint = h("p", { class: "ann-hint", "aria-live": "polite" }, t(shake.touch ? "ann.blurHintTouch" : "ann.blurHint"));
  const dots = h("div", { class: "ann-dots", "aria-hidden": "true" }, Array.from({ length: BLUR_TAPS }, () => h("i")));
  stage.append(box, dots, hint);
  paint();

  function paint() {
    const r = 1 - taps / BLUR_TAPS;
    box.style.setProperty("--blur", `${(r * 16).toFixed(1)}px`);
    box.style.setProperty("--frost", r.toFixed(2));
    [...dots.children].forEach((d, i) => d.classList.toggle("is-on", i < taps));
  }

  function tap() {
    if (done) return;
    shake.ask();
    taps++;
    if (navigator.vibrate) navigator.vibrate(10);
    box.classList.remove("is-wobble");
    void box.offsetWidth;
    box.classList.add("is-wobble");
    paint();
    hint.textContent = taps >= BLUR_TAPS - 2 ? t("egg.step3") : taps >= 3 ? t("ann.blurStep") : hint.textContent;
    if (taps >= BLUR_TAPS) finish();
  }

  function finish() {
    done = true;
    shake.stop();
    box.disabled = true;
    box.classList.add("is-clear");
    msg.removeAttribute("aria-hidden");
    hint.textContent = "";
    dots.remove();
    onDone();
  }

  return () => shake.stop();
}

/* =========================================================
   Bulle de savon : la toucher ou souffler dans le micro
   ========================================================= */

function playBubble(stage, cfg, onDone) {
  let taps = 0, air = 0, popped = false, stopMic = null, alive = true;
  const touch = touchDevice();
  const mic = hasMic();

  const bubble = h("button", { class: "ann-bubble", type: "button", "aria-label": t("ann.bubbleAria"), onclick: tap },
    h("span", { class: "ann-bubble-in", "aria-hidden": "true" }, cfg.emoji),
    h("span", { class: "ann-bubble-shine", "aria-hidden": "true" })
  );
  const wrap = h("div", { class: "ann-bubble-wrap" }, bubble);
  const hint = h("p", { class: "ann-hint", "aria-live": "polite" },
    t(touch ? (mic ? "ann.bubbleHintTouch" : "ann.bubbleHintTouchNoMic") : (mic ? "ann.bubbleHint" : "ann.bubbleHintNoMic")));
  const meter = h("span", { class: "ann-meter", "aria-hidden": "true" }, h("i"));
  const micBtn = mic
    ? button(t("ann.micStart"), { variant: "ghost", icon: '<svg viewBox="0 0 24 24"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21"/></svg>', onclick: startMic })
    : null;
  const micRow = mic ? h("div", { class: "ann-mic" }, micBtn, meter) : null;
  meter.hidden = true;
  stage.append(wrap, hint, micRow);
  grow();

  function grow() {
    const size = 1 + taps * 0.12 + Math.min(air, 1.4) * 0.35;
    bubble.style.setProperty("--grow", size.toFixed(3));
  }

  function tap() {
    if (popped) return;
    taps++;
    if (navigator.vibrate) navigator.vibrate(8);
    bubble.classList.remove("is-boing");
    void bubble.offsetWidth;
    bubble.classList.add("is-boing");
    grow();
    if (taps >= BUBBLE_TAPS) pop();
  }

  async function startMic() {
    micBtn.disabled = true;
    try {
      stopMic = await listenBlow((level, blowing, dt) => {
        if (popped || !alive) return;
        meter.firstChild.style.transform = `scaleX(${level.toFixed(3)})`;
        meter.classList.toggle("is-blowing", blowing);
        air = blowing ? air + dt : Math.max(0, air - dt * 0.4);
        bubble.classList.toggle("is-blown", blowing);
        grow();
        if (air >= 1.3) pop();
      });
      if (!alive) { stopMic(); return; }
      micBtn.hidden = true;
      meter.hidden = false;
      hint.textContent = t("ann.micOn");
    } catch {
      micBtn.disabled = false;
      hint.textContent = t("ann.micDenied");
    }
  }

  async function pop() {
    if (popped) return;
    popped = true;
    if (stopMic) { stopMic(); stopMic = null; }
    if (micRow) micRow.remove();
    hint.textContent = "";
    bubble.disabled = true;
    // Gouttelettes : de petits ronds qui partent dans tous les sens
    const drops = h("span", { class: "ann-drops", "aria-hidden": "true" },
      Array.from({ length: 12 }, (_, i) => h("i", { style: { "--a": `${i * 30 + Math.random() * 14}deg`, "--d": `${70 + Math.random() * 60}px` } }))
    );
    wrap.append(drops);
    bubble.classList.add("is-popped");
    if (navigator.vibrate) navigator.vibrate(25);
    await wait(reducedMotion() ? 0 : 380);
    if (!alive) return;
    wrap.replaceChildren(messageCard(cfg, "is-popin"));
    onDone();
  }

  return () => {
    alive = false;
    if (stopMic) stopMic();
  };
}

// Écoute le micro : level (0 → 1), blowing (souffle détecté), dt (secondes depuis la dernière mesure)
async function listenBlow(onFrame) {
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false }
  });
  const AC = window.AudioContext || window.webkitAudioContext;
  const ac = new AC();
  if (ac.state === "suspended") await ac.resume().catch(() => {});
  const analyser = ac.createAnalyser();
  analyser.fftSize = 1024;
  ac.createMediaStreamSource(stream).connect(analyser);
  const buf = new Float32Array(analyser.fftSize);
  const started = performance.now();
  let last = started, base = 0.01, raf = 0;

  function frame(now) {
    analyser.getFloatTimeDomainData(buf);
    let sum = 0;
    for (let i = 0; i < buf.length; i++) sum += buf[i] * buf[i];
    const rms = Math.sqrt(sum / buf.length);
    // Bruit ambiant mesuré pendant la première demi-seconde
    if (now - started < 500) base = Math.max(base, rms);
    const blowing = now - started > 500 && rms > Math.max(0.05, base * 3);
    onFrame(Math.min(1, rms / 0.3), blowing, Math.min(0.1, (now - last) / 1000));
    last = now;
    raf = requestAnimationFrame(frame);
  }
  raf = requestAnimationFrame(frame);

  return () => {
    cancelAnimationFrame(raf);
    stream.getTracks().forEach(tr => tr.stop());
    ac.close().catch(() => {});
  };
}

/* =========================================================
   Création
   ========================================================= */

// Choix d’un emoji parmi quelques-uns
export function emojiPicker(name, list, initial) {
  let value = initial;
  const el = h("div", { class: "ann-emojis" },
    list.map(e => h("label", { class: "ann-emoji-opt" },
      h("input", { type: "radio", name, value: e, checked: e === initial, onchange: () => { value = e; } }),
      h("span", null, e)
    ))
  );
  return { el, get value() { return value; } };
}

function modePicker(name) {
  let value = "card";
  const el = h("div", { class: "ann-modes" },
    MODES.map(m => h("label", { class: "ann-mode-opt" },
      h("input", { type: "radio", name, value: m, checked: m === value, onchange: () => { value = m; } }),
      h("span", null,
        h("b", { "aria-hidden": "true" }, MODE_ICONS[m]),
        h("strong", null, t(`ann.mode.${m}`)),
        h("small", null, t(`ann.mode.${m}Hint`))
      )
    ))
  );
  return { el, get value() { return value; } };
}

function openCreator() {
  const uid = `ann${Date.now().toString(36)}`;
  const rowsBox = h("div", { class: "ann-people" });
  const rows = [];
  let lastMessage = null;

  const presets = t("ann.presets").split("|");
  const chips = h("div", { class: "ann-presets" },
    h("span", { class: "field-hint" }, t("ann.ideas")),
    presets.map(p => h("button", {
      class: "ann-preset", type: "button",
      onclick: () => {
        const target = lastMessage || rows[rows.length - 1].message;
        target.value = p;
        target.dispatchEvent(new Event("input"));
        target.focus();
      }
    }, p))
  );

  function addRow() {
    if (rows.length >= MAX_PEOPLE) return;
    const n = rows.length + 1;
    const to = input({ maxlength: 40, autocapitalize: "words", placeholder: t("ann.toPh") });
    const message = input({ maxlength: 160, placeholder: presets[0] });
    const err = h("p", { class: "field-error", role: "alert" });
    message.addEventListener("focus", () => { lastMessage = message; });
    message.addEventListener("input", () => { err.textContent = ""; });
    const removeBtn = h("button", {
      class: "icon-btn", type: "button", "aria-label": t("ann.removePerson"),
      onclick: () => {
        rows.splice(rows.indexOf(row), 1);
        el.remove();
        if (lastMessage === message) lastMessage = null;
        renumber();
      }
    }, svg(ICONS.close));
    const head = h("p", { class: "ann-person-head" }, h("span"), removeBtn);
    const el = h("div", { class: "ann-person" },
      head,
      field(t("ann.fTo"), to, { optional: true }),
      field(t("ann.fMessage"), message),
      err
    );
    const row = { to, message, err, el, head, removeBtn };
    rows.push(row);
    rowsBox.append(el);
    renumber();
    if (n > 1) to.focus();
  }

  function renumber() {
    rows.forEach((r, i) => {
      r.head.firstChild.textContent = rows.length > 1 ? `${t("ann.person")} ${i + 1}` : "";
      r.removeBtn.hidden = rows.length === 1;
    });
    addBtn.hidden = rows.length >= MAX_PEOPLE;
  }

  const addBtn = button(t("ann.addPerson"), { variant: "ghost", icon: "plus", onclick: addRow });
  const sub = h("textarea", { class: "textarea", maxlength: 200, rows: 2, placeholder: t("ann.subPh") });
  const from = input({ maxlength: 60, placeholder: t("ann.fromPh") });
  const emoji = emojiPicker(`${uid}-e`, EMOJIS, "💌");
  const mode = modePicker(`${uid}-m`);
  const palette = palettePicker(`${uid}-p`);

  const sheet = openSheet({
    title: t("ann.name"),
    content: h("div", { class: "form" },
      fieldset(t("ann.fMode"), mode.el),
      h("p", { class: "field-hint" }, t("ann.peopleHint")),
      rowsBox,
      chips,
      addBtn,
      field(t("ann.fSub"), sub, { optional: true }),
      field(t("ann.fFrom"), from, { optional: true }),
      fieldset(t("ann.fEmoji"), emoji.el),
      fieldset(t("palette.f"), palette.el)
    ),
    actions: [
      button(t("cancel"), { variant: "ghost", onclick: () => sheet.close() }),
      button(t("createLink"), { variant: "primary", onclick: submit })
    ]
  });
  addRow();

  function submit() {
    let bad = null;
    rows.forEach(r => {
      if (!r.message.value.trim()) {
        r.err.textContent = t("required");
        if (!bad) bad = r;
      }
    });
    if (bad) { bad.message.focus(); return; }

    const common = { k: KIND, s: sub.value.trim(), w: from.value.trim(), e: emoji.value, v: mode.value };
    if (palette.value !== "classic") common.p = palette.value;
    if (!common.s) delete common.s;
    if (!common.w) delete common.w;

    const links = rows.map(r => {
      const data = { ...common, m: r.message.value.trim() };
      const to = r.to.value.trim();
      if (to) data.o = to;
      return { label: to ? `${t("ann.for")} ${to}` : t("links.rolePlay"), url: gameLink(ROUTE, data) };
    });
    sheet.close(true);
    showLinks(links, valueOr(rows[0].message));
  }
}

export { openCreator };
