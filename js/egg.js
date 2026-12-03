/* Baby Roulette : œuf surprise à faire éclore (révélation du sexe)
   On tapote l’œuf ou on secoue le téléphone (actif par défaut ; sur iPhone, l’autorisation est demandée au premier tap) : il se fissure peu à peu, puis s’ouvre sur la réponse.
   Données du lien : { k: "egg", g, t, b, f, s } (voir reveal.js) */

import { t } from "./i18n.js";
import { h, svg, demoBanner, brokenNotice, madeWith, clearCreateFlag, wait } from "./ui.js";
import { confetti } from "./effects.js";
import { readGenderConfig, genderSetup, openGenderCreator } from "./reveal.js";

const ROUTE = "egg-reveal";
const KIND = "egg";
const TAPS = 10;                       // nombre de tapes pour faire éclore l’œuf
const STAGES = [2, 4, 6, 8];           // une fissure de plus à chacun de ces paliers
const SHAKE_FORCE = 17;                // m/s², au-delà de la gravité
const SHAKE_GAP = 280;                 // ms entre deux secousses comptées

export const creator = () => openGenderCreator({ route: ROUTE, kind: KIND, nameKey: "egg.name", titleKey: "egg.title" });

// Dessin statique (aucun contenu venant du lien) : coquille en deux moitiés, taches, fissures
const EGG = "M100 8C152 8 186 108 186 160C186 214 148 244 100 244C52 244 14 214 14 160C14 108 48 8 100 8Z";
const ZIGZAG = "0,135 25,120 50,142 75,118 100,140 125,117 150,141 175,119 200,136";
const SPOTS = '<circle cx="62" cy="70" r="9"/><circle cx="138" cy="96" r="13"/><circle cx="84" cy="182" r="11"/><circle cx="150" cy="190" r="7"/><circle cx="44" cy="150" r="6"/><circle cx="112" cy="40" r="5"/>';
const SHELL = `
<svg viewBox="0 0 200 250" class="egg-svg">
  <defs>
    <clipPath id="egg-top"><polygon points="0,0 200,0 ${ZIGZAG.split(" ").reverse().join(" ")}"/></clipPath>
    <clipPath id="egg-bottom"><polygon points="${ZIGZAG} 200,250 0,250"/></clipPath>
    <clipPath id="egg-shape"><path d="${EGG}"/></clipPath>
  </defs>
  <g class="egg-half egg-half--bottom" clip-path="url(#egg-bottom)">
    <path class="egg-body" d="${EGG}"/>
    <g class="egg-spots" clip-path="url(#egg-shape)">${SPOTS}</g>
    <path class="egg-shade" d="M150 60C176 110 184 170 160 214" />
  </g>
  <g class="egg-half egg-half--top" clip-path="url(#egg-top)">
    <path class="egg-body" d="${EGG}"/>
    <g class="egg-spots" clip-path="url(#egg-shape)">${SPOTS}</g>
    <path class="egg-shine" d="M66 46C56 60 48 78 44 96"/>
  </g>
  <g class="egg-cracks" clip-path="url(#egg-shape)">
    <path pathLength="1" d="M130 52l-9 15 10 7-8 13 6 9"/>
    <path pathLength="1" d="M40 112l14 6-7 11 12 7-4 10"/>
    <path pathLength="1" d="M158 150l-14 4 5 12-12 5 3 11"/>
    <polyline pathLength="1" points="${ZIGZAG}"/>
  </g>
</svg>`;

export function mount(root, { params }) {
  const cfg = readGenderConfig(params, KIND);
  const g = genderSetup(cfg, "egg.title");
  document.title = g.title;

  let taps = 0, hatched = false, alive = true, lastShake = 0, motionOn = false, asked = false;

  const prize = h("span", { class: "egg-prize", "aria-hidden": "true" }, g.demo ? "🐣" : g.answer);
  const glow = h("span", { class: `egg-glow egg-glow--${g.demo ? "demo" : g.male ? "boy" : "girl"}`, "aria-hidden": "true" });
  const egg = h("button", { class: "egg", type: "button", "aria-label": t("egg.aria"), onclick: tap },
    glow, prize, svg(SHELL, "egg-shell")
  );
  const touch = matchMedia("(pointer: coarse)").matches && typeof DeviceMotionEvent !== "undefined";
  // iPhone : l’accès aux secousses doit être demandé pendant un geste, donc au premier tap
  const needsPermission = touch && typeof DeviceMotionEvent.requestPermission === "function";
  const firstHint = touch ? t("egg.tapShake") : t("egg.tap");
  const status = h("p", { class: "egg-status", "aria-live": "polite" }, firstHint);
  const result = h("p", { class: "slot-result", "aria-live": "polite" });


  root.append(
    h("section", { class: "game game--egg" },
      cfg.broken ? brokenNotice() : null,
      h("h1", { class: "game-title" }, g.title),
      h("div", { class: "egg-stage" }, egg),
      status,
      result,
      g.demo ? demoBanner(creator) : madeWith()
    )
  );

  if (g.demo && params.has("create")) {
    clearCreateFlag(ROUTE);
    creator();
  }

  // Secousse active par défaut sur téléphone. Sans API d’autorisation (Android), on écoute tout de suite ;
  // avec (Chrome récent, iPhone), on tente dès l’ouverture, et si le navigateur exige un geste, au premier tap.
  if (touch && !needsPermission) listenMotion();
  if (needsPermission) {
    DeviceMotionEvent.requestPermission()
      .then(state => { if (state === "granted") listenMotion(); })
      .catch(() => {});
  }

  /* -------------------------------------------- Tapes et secousses */

  function tap() {
    if (hatched) return;
    if (needsPermission && !motionOn && !asked) askMotion();
    taps++;
    if (navigator.vibrate) navigator.vibrate(12);

    egg.classList.remove("is-wobble");
    void egg.offsetWidth;
    egg.classList.add("is-wobble");

    const stage = STAGES.filter(s => taps >= s).length;
    egg.dataset.stage = String(stage);
    status.textContent = stage >= 4 ? t("egg.step3") : stage >= 2 ? t("egg.step2") : stage >= 1 ? t("egg.step1") : firstHint;

    if (taps >= TAPS) hatch();
  }

  function onMotion(e) {
    const a = e.accelerationIncludingGravity;
    if (!a || a.x == null) return;
    const force = Math.abs(Math.hypot(a.x, a.y, a.z) - 9.81);
    const now = Date.now();
    if (force > SHAKE_FORCE && now - lastShake > SHAKE_GAP) {
      lastShake = now;
      tap();
    }
  }

  function listenMotion() {
    if (motionOn) return;
    motionOn = true;
    window.addEventListener("devicemotion", onMotion);
  }

  async function askMotion() {
    asked = true;
    try {
      if (await DeviceMotionEvent.requestPermission() === "granted") listenMotion();
    } catch { /* refusé : on garde les tapes */ }
  }

  /* -------------------------------------------- Éclosion */

  async function hatch() {
    hatched = true;
    egg.disabled = true;
    window.removeEventListener("devicemotion", onMotion);
    egg.dataset.stage = "4";
    await wait(350);
    if (!alive) return;
    egg.classList.add("is-hatched");
    status.textContent = "";
    await wait(450);
    if (!alive) return;

    if (g.demo) {
      result.textContent = t("egg.demoText");
      return;
    }
    result.classList.add("is-win");
    result.textContent = g.success;
    confetti({ colors: g.colors });
  }

  return () => {
    alive = false;
    window.removeEventListener("devicemotion", onMotion);
  };
}
