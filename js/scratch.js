/* Baby Roulette : carte à gratter (révélation du sexe)
   Données du lien : { k: "scratch", g, t, b, f, s } (voir reveal.js) */

import { t } from "./i18n.js";
import { h, demoBanner, brokenNotice, madeWith, clearCreateFlag, shuffle } from "./ui.js";
import { confetti } from "./effects.js";
import { readGenderConfig, genderSetup, openGenderCreator } from "./reveal.js";

const ROUTE = "scratch-reveal";
const KIND = "scratch";
const DONE_AT = 0.55;       // part grattée à partir de laquelle la carte se dévoile d’elle-même

export const creator = () => openGenderCreator({ route: ROUTE, kind: KIND, nameKey: "scratch.name", titleKey: "scratch.title" });

export function mount(root, { params }) {
  const cfg = readGenderConfig(params, KIND);
  const g = genderSetup(cfg, "scratch.title");
  document.title = g.title;

  // En démo, pas de réponse : un symbole de chaque et un point d’interrogation
  const symbols = g.demo ? shuffle([g.boy, g.girl, "?"]) : [g.answer, g.answer, g.answer];

  const canvas = h("canvas", { class: "scratch-coat", role: "img", "aria-label": t("scratch.aria") });
  const card = h("div", { class: "scratch-card" },
    h("div", { class: "scratch-prize" }, symbols.map(s => h("span", { class: "scratch-symbol" }, s))),
    canvas
  );
  const result = h("p", { class: "slot-result", "aria-live": "polite" });
  const revealBtn = h("button", { class: "link-btn", type: "button", onclick: () => finish() }, t("scratch.revealAll"));

  root.append(
    h("section", { class: "game game--scratch" },
      cfg.broken ? brokenNotice() : null,
      h("h1", { class: "game-title" }, g.title),
      h("p", { class: "game-help" }, t("scratch.help")),
      card,
      revealBtn,
      result,
      g.demo ? demoBanner(creator) : madeWith()
    )
  );

  if (g.demo && params.has("create")) {
    clearCreateFlag(ROUTE);
    creator();
  }

  /* -------------------------------------------- Couche à gratter */

  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  let started = false, done = false, drawing = false, last = null, moves = 0, w = 0, hgt = 0, dpr = 1;

  function paintCoat() {
    const rect = canvas.getBoundingClientRect();
    if (!rect.width) return;
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    w = rect.width; hgt = rect.height;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(hgt * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.globalCompositeOperation = "source-over";

    const grad = ctx.createLinearGradient(0, 0, w, hgt);
    grad.addColorStop(0, "#BDB6DE");
    grad.addColorStop(0.45, "#ECE9F8");
    grad.addColorStop(0.55, "#E1DDF3");
    grad.addColorStop(1, "#ADA5D3");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, hgt);

    // Petites étoiles et paillettes, toujours au même endroit
    let seed = 7;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 70; i++) {
      ctx.fillStyle = i % 3 ? "rgba(255,255,255,.55)" : "rgba(43,34,87,.12)";
      ctx.beginPath();
      ctx.arc(rnd() * w, rnd() * hgt, 1 + rnd() * 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = "#6A6491";
    ctx.font = `800 ${Math.round(Math.min(w / 9, 34))}px Sniglet, "Arial Rounded MT Bold", sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(t("scratch.coat"), w / 2, hgt / 2);
    ctx.font = `${Math.round(Math.min(w / 12, 26))}px sans-serif`;
    ctx.fillText("✨", w * 0.14, hgt * 0.25);
    ctx.fillText("✨", w * 0.86, hgt * 0.75);
  }

  const point = e => {
    const r = canvas.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };

  function scratch(from, to) {
    ctx.globalCompositeOperation = "destination-out";
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.lineWidth = Math.max(30, w * 0.1);
    ctx.beginPath();
    ctx.moveTo(from.x, from.y);
    ctx.lineTo(to.x + 0.01, to.y);
    ctx.stroke();
  }

  function clearedRatio() {
    const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height);
    let clear = 0, total = 0;
    for (let i = 3; i < data.length; i += 4 * 16) {
      total++;
      if (data[i] < 128) clear++;
    }
    return total ? clear / total : 0;
  }

  canvas.addEventListener("pointerdown", e => {
    if (done) return;
    e.preventDefault();
    canvas.setPointerCapture(e.pointerId);
    drawing = true;
    started = true;
    last = point(e);
    scratch(last, last);
  });
  canvas.addEventListener("pointermove", e => {
    if (!drawing || done) return;
    const p = point(e);
    scratch(last, p);
    last = p;
    if (++moves % 8 === 0 && clearedRatio() >= DONE_AT) finish();
  });
  const stop = () => {
    if (!drawing) return;
    drawing = false;
    if (!done && clearedRatio() >= DONE_AT) finish();
  };
  canvas.addEventListener("pointerup", stop);
  canvas.addEventListener("pointercancel", stop);

  // La police d’affichage peut arriver après le premier dessin : on repeint tant que rien n’est gratté
  const ro = new ResizeObserver(() => { if (!started) paintCoat(); });
  ro.observe(canvas);
  if (document.fonts) document.fonts.ready.then(() => { if (!started) paintCoat(); });

  /* -------------------------------------------- Fin */

  function finish() {
    if (done) return;
    done = true;
    card.classList.add("is-revealed");
    revealBtn.hidden = true;
    if (g.demo) {
      result.textContent = t("scratch.demoText");
      return;
    }
    result.classList.add("is-win");
    result.textContent = g.success;
    confetti({ colors: g.colors });
  }

  return () => ro.disconnect();
}
