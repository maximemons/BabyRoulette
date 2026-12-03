/* Baby Roulette : la roue (révélation du genre ou du prénom)
   On lance la roue ; elle ralentit, semble s’arrêter juste à côté… puis bascule sur la bonne case.
   - Genre : { k: "wheel", g, t, b, f, s, y, p } (voir reveal.js). Cases garçon et fille en alternance.
   - Prénom : { k: "wheelname", n: prénom (ou tableau), w: [autres prénoms de la roue], t, s, y }.
   Les prénoms sont écrits dans le SVG avec textContent, jamais en HTML. */

import { t, lang, NAMES } from "./i18n.js";
import { h, button, field, input, valueOr, openSheet, showLinks, reducedMotion, shuffle, wait } from "./ui.js";
import { readParams, gameLink } from "./share.js";
import { confetti } from "./effects.js";
import { mountGender } from "./reveal.js";
import { normalize } from "./wordle.js";
import {
  asList, packList, multiFields, namesBlock, mountNames, nameSuccess, revealSheet, demoEndSheet
} from "./multi.js";

const GENDER_ROUTE = "wheel-reveal";
const NAME_ROUTE = "wheel-name";
const GENDER_SLICES = 8;
const MIN_DECOYS = 3;
const MAX_DECOYS = 15;
const MAX_LENGTH = 20;
const R = 96;
const NS = "http://www.w3.org/2000/svg";

function el(tag, attrs = {}, text) {
  const node = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) if (v != null) node.setAttribute(k, String(v));
  if (text != null) node.textContent = text;
  return node;
}

const point = (deg, r) => {
  const a = (deg * Math.PI) / 180;
  return [r * Math.sin(a), -r * Math.cos(a)];
};

const short = name => ([...name].length > 13 ? `${[...name].slice(0, 12).join("")}…` : name);

/* =========================================================
   La roue (commune aux deux jeux)
   slices : [{ label, cls, upright }] ; target : index de la case gagnante
   ========================================================= */

function wheel(host, { slices, target, onStop, spinLabel }) {
  const n = slices.length;
  const step = 360 / n;
  let rotation = 0, spinning = false, spun = false, alive = true, lastIndex = -1;

  const rotor = el("g", { class: "wheel-rotor" });
  slices.forEach((s, i) => {
    const [x1, y1] = point((i - 0.5) * step, R);
    const [x2, y2] = point((i + 0.5) * step, R);
    const g = el("g", { class: `wheel-slice ${s.cls || ""}` });
    g.append(el("path", { d: `M0 0L${x1.toFixed(2)} ${y1.toFixed(2)}A${R} ${R} 0 ${step > 180 ? 1 : 0} 1 ${x2.toFixed(2)} ${y2.toFixed(2)}Z` }));
    const label = el("g", { transform: `rotate(${(i * step).toFixed(2)})` });
    if (s.upright) {
      label.append(el("text", { class: "wheel-emoji", x: 0, y: -R * 0.64, "text-anchor": "middle", "dominant-baseline": "central" }, s.label));
    } else {
      const size = n <= 6 ? 13 : n <= 9 ? 11 : n <= 12 ? 9.5 : 8;
      label.append(el("text", {
        class: "wheel-text", transform: "rotate(-90)", x: R * 0.58, y: 0,
        "text-anchor": "middle", "dominant-baseline": "central", "font-size": size
      }, short(s.label)));
    }
    g.append(label);
    rotor.append(g);
  });
  rotor.append(el("circle", { class: "wheel-rim", r: R, cx: 0, cy: 0 }));

  const svgEl = el("svg", { viewBox: "-104 -104 208 208", class: "wheel-svg", "aria-hidden": "true" });
  svgEl.append(rotor);

  const pointer = h("span", { class: "wheel-pointer", "aria-hidden": "true" });
  const hub = h("button", { class: "wheel-hub", type: "button", "aria-label": spinLabel, onclick: spin }, "?");
  const disc = h("div", { class: "wheel" }, svgEl, pointer, hub);
  const status = h("p", { class: "wheel-status", "aria-live": "polite" });
  const spinBtn = button(spinLabel, { variant: "primary", onclick: spin });
  spinBtn.classList.add("btn-lg");
  host.append(disc, status, spinBtn);

  const indexAt = rot => ((Math.round(-rot / step) % n) + n) % n;

  function setRotation(r) {
    rotation = r;
    rotor.setAttribute("transform", `rotate(${r.toFixed(3)})`);
    const i = indexAt(r);
    if (i !== lastIndex) {
      if (lastIndex !== -1) {
        pointer.classList.remove("is-tick");
        void pointer.offsetWidth;
        pointer.classList.add("is-tick");
        if (navigator.vibrate) navigator.vibrate(4);
      }
      lastIndex = i;
    }
  }
  setRotation(-step * Math.floor(Math.random() * n) + step * 0.3);

  function tween(from, to, ms, ease) {
    return new Promise(resolve => {
      const t0 = performance.now();
      function frame(now) {
        if (!alive) return resolve();
        const p = Math.min(1, (now - t0) / ms);
        setRotation(from + (to - from) * ease(p));
        if (p < 1) requestAnimationFrame(frame); else resolve();
      }
      requestAnimationFrame(frame);
    });
  }

  const easeOut = p => 1 - Math.pow(1 - p, 4);
  const easeInOut = p => (p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2);

  async function spin() {
    if (spinning || spun) return;
    spinning = true;
    spun = true;
    spinBtn.disabled = true;
    hub.disabled = true;
    disc.classList.add("is-spinning");
    const quick = reducedMotion();

    // Position finale : la case gagnante sous le repère, un peu décalée pour ne pas faire « truqué »
    const jitter = (Math.random() - 0.5) * step * 0.4;
    const base = rotation + 360 * (quick ? 2 : 6);
    let final = -target * step + jitter;
    final += Math.ceil((base - final) / 360) * 360;

    // Suspense : la roue s’arrête presque sur la case voisine, puis bascule (en avant, ou en revenant)
    const back = Math.random() < 0.3;
    const fake = back ? final + step * 0.62 : final - step * 0.62;

    status.textContent = t("wheel.spinning");
    await tween(rotation, fake, quick ? 1600 : 6200, easeOut);
    if (!alive) return;
    status.textContent = t("wheel.almost");
    disc.classList.add("is-suspense");
    await wait(quick ? 400 : 1100);
    if (!alive) return;
    await tween(rotation, final, quick ? 500 : 1500, easeInOut);
    if (!alive) return;
    disc.classList.remove("is-spinning", "is-suspense");
    disc.classList.add("is-stopped");
    status.textContent = "";
    spinBtn.hidden = true;
    rotor.children[target]?.classList.add("is-winner");
    onStop();
  }

  return () => { alive = false; };
}

/* =========================================================
   Roue du genre
   ========================================================= */

export function mountGenderWheel(root, { params }) {
  return mountGender(root, {
    params, route: GENDER_ROUTE, kind: "wheel", nameKey: "wheel.name", titleKey: "wheel.title",
    helpKey: "wheel.help", cls: "wheel", play: playGender
  });
}

function playGender(host, g, baby, onDone) {
  // Cases garçon / fille en alternance ; en démo, une case « ? » où la roue s’arrête
  const slices = Array.from({ length: GENDER_SLICES }, (_, i) => {
    const boy = i % 2 === 0;
    return { label: boy ? g.boy : g.girl, cls: boy ? "is-boy" : "is-girl", upright: true };
  });
  let target;
  if (g.demo) {
    target = GENDER_SLICES - 1;
    slices[target] = { label: "?", cls: "is-mystery", upright: true };
  } else {
    const ok = slices.map((s, i) => i).filter(i => (i % 2 === 0) === baby.male);
    target = ok[Math.floor(Math.random() * ok.length)];
  }

  const result = h("p", { class: "slot-result", "aria-live": "polite" });
  const stop = wheel(host, {
    slices, target, spinLabel: t("wheel.spin"),
    onStop: () => {
      if (g.demo) {
        result.textContent = t("wheel.demoText");
        return;
      }
      result.classList.add("is-win");
      result.textContent = baby.message;
      confetti({ colors: baby.colors });
      onDone();
    }
  });
  host.append(result);
  return stop;
}

/* =========================================================
   Roue du prénom
   ========================================================= */

const letters = text => normalize(text).replace(/[^a-z]/g, "");

function readNameConfig(params) {
  const { data, legacy, broken } = readParams(params);
  if (data && data.k === "wheelname") {
    const names = asList(data.n).map(n => String(n).slice(0, MAX_LENGTH)).filter(n => letters(n).length >= 1);
    if (names.length) {
      return {
        shared: true, names, title: data.t, success: data.s, between: data.y,
        decoys: Array.isArray(data.w) ? data.w.map(String) : []
      };
    }
  }
  if (data || legacy || broken) return { broken: true };
  return { shared: false };
}

function cleanDecoys(list, exclude) {
  const seen = new Set(exclude.map(letters));
  const out = [];
  for (const raw of list) {
    const name = String(raw).trim().replace(/\s+/g, " ").slice(0, MAX_LENGTH);
    const key = letters(name);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push(name);
    if (out.length >= MAX_DECOYS) break;
  }
  return out;
}

const defaultDecoys = () => NAMES[lang()] || NAMES.en;

export function mountNameWheel(root, { params }) {
  const cfg = readNameConfig(params);
  return mountNames(root, {
    params, cfg, route: NAME_ROUTE, cls: "wheel", titleKey: "wheelname.title", helpKey: "wheelname.help",
    creator: openNameCreator, play: playName
  });
}

function playName(host, ctx) {
  const { name, cfg, demo } = ctx;
  let decoys = cleanDecoys(demo ? shuffle(defaultDecoys()).slice(0, 9) : cfg.decoys, [name]);
  if (decoys.length < MIN_DECOYS) decoys = cleanDecoys([...decoys, ...shuffle(defaultDecoys())], [name]).slice(0, Math.max(MIN_DECOYS, decoys.length));
  const all = shuffle([name, ...decoys]);
  const target = all.indexOf(name);
  const colors = ["blue", "pink", "butter", "mint"];
  const slices = all.map((label, i) => {
    let c = colors[i % colors.length];
    if (i === all.length - 1 && all.length % colors.length === 1) c = colors[2];   // jamais deux couleurs identiques côte à côte
    return { label, cls: `is-${c}` };
  });

  return wheel(host, {
    slices, target, spinLabel: t("wheel.spin"),
    onStop: async () => {
      confetti();
      await wait(900);
      if (!document.body.contains(host)) return;
      if (demo) return demoEndSheet(ctx.creator, t("words.demoEndTitle"));
      revealSheet({ title: nameSuccess(cfg, name, ctx.total), name, onDone: ctx.done, more: ctx.more, last: ctx.last });
    }
  });
}

function openNameCreator() {
  const title = input({ placeholder: t("wheelname.title"), maxlength: 60 });
  const success = input({ placeholder: t("wordle.fSuccessPh"), maxlength: 120 });
  const decoys = h("textarea", { class: "textarea", rows: 3, maxlength: 400, placeholder: defaultDecoys().slice(0, 8).join(", ") });
  const error = h("p", { class: "field-error", role: "alert" });

  const names = namesBlock({
    maxlength: MAX_LENGTH,
    check: v => (!v.trim() ? t("required") : letters(v).length < 2 ? t("wordle.nameShort") : ""),
    onInput: placeholders
  });
  const multi = multiFields(count => { names.setCount(count); placeholders(); });

  function placeholders() {
    const list = names.values();
    success.placeholder = multi.count > 1 ? t("multi.successPh") : t("wordle.fSuccessPh") + (list[0] || "");
  }

  const sheet = openSheet({
    title: t("wheelname.name"),
    content: h("div", { class: "form" },
      field(t("wordle.fTitle"), title),
      multi.countField,
      names.el,
      field(t("wheelname.fDecoys"), decoys, { optional: true, hint: t("wheelname.fDecoysHint") }),
      field(t("wordle.fSuccess"), success),
      multi.betweenField,
      error
    ),
    actions: [
      button(t("cancel"), { variant: "ghost", onclick: () => sheet.close() }),
      button(t("createLink"), { variant: "primary", onclick: submit })
    ]
  });

  function submit() {
    if (!names.validate()) return;
    const list = names.values();
    const custom = decoys.value.split(/[,;\n]/).map(s => s.trim()).filter(Boolean);
    let w = cleanDecoys(custom, list);
    if (w.length < MIN_DECOYS) {
      // Pas assez de prénoms : on complète avec ceux de la langue (écrits dans le lien, la roue ne change pas)
      w = cleanDecoys([...w, ...shuffle(defaultDecoys())], list).slice(0, Math.max(9, w.length));
    }
    const data = { k: "wheelname", n: packList(list), w, t: valueOr(title), s: valueOr(success), ...multi.extra() };
    sheet.close(true);
    showLinks([{ url: gameLink(NAME_ROUTE, data) }], data.t);
  }
}
