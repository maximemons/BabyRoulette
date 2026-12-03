/* Baby Roulette : bonneteau (révélation du genre)
   Bébé se cache sous l’un des trois gobelets, les gobelets sont mélangés, et il faut le retrouver.
   Bébé trouvé : il se transforme en symbole du bon genre. Comme le bandit manchot, le jeu est arrangé :
   jamais trouvé au premier essai, toujours trouvé au plus tard au 3ᵉ. En démo, bébé reste un mystère.
   Données du lien : { k: "cups", g, t, b, f, s, x: message d’échec, y, p } (voir reveal.js) */

import { t } from "./i18n.js";
import { h, svg, button, reducedMotion, wait } from "./ui.js";
import { confetti, puff } from "./effects.js";
import { mountGender } from "./reveal.js";

const ROUTE = "cup-reveal";
const KIND = "cups";
const CUPS = 3;
const WIN_AT = 3;              // bébé est forcément trouvé à cet essai
const BABY = "👶";

// Gobelet retourné (dessin statique)
const CUP = `
<svg viewBox="0 0 100 112" class="cup-svg">
  <path class="cup-body" d="M25 6H75Q80 6 81 11L93 96H7L19 11Q20 6 25 6Z"/>
  <path class="cup-stripe" d="M16 40H84M13 60H87"/>
  <path class="cup-shine" d="M30 18L24 80"/>
  <rect class="cup-rim" x="3" y="92" width="94" height="15" rx="6"/>
</svg>`;

export function mount(root, { params }) {
  return mountGender(root, {
    params, route: ROUTE, kind: KIND, nameKey: "cups.name", titleKey: "cups.title",
    helpKey: "cups.help", cls: "cups", withFail: "cups.miss", play
  });
}

// Une partie (une manche : un bébé)
function play(host, g, baby, onDone) {
  let tries = 0, alive = true, phase = "intro", ballCup = 1;

  const ball = h("span", { class: "cups-ball", "aria-hidden": "true" }, BABY);
  const cups = Array.from({ length: CUPS }, (_, i) => {
    const el = h("button", { class: "cup is-up", type: "button", disabled: true, onclick: () => pick(cup) }, svg(CUP, "cup-shape"));
    const cup = { el, pos: i };
    place(cup);
    return cup;
  });
  const table = h("div", { class: "cups-table" }, ball, cups.map(c => c.el));
  const status = h("p", { class: "cups-status", "aria-live": "polite" }, t("cups.ready"));
  const result = h("p", { class: "slot-result", "aria-live": "polite" });
  const goBtn = button(t("cups.start"), { variant: "primary", onclick: () => round() });
  goBtn.classList.add("btn-lg");

  host.append(table, status, goBtn, result);
  moveBall();
  label();

  function place(cup) {
    cup.el.style.setProperty("--pos", cup.pos);
  }

  function moveBall() {
    ball.style.setProperty("--pos", cups[ballCup].pos);
  }

  // Les gobelets sont nommés de gauche à droite, et l’ordre du clavier suit l’ordre à l’écran
  function label() {
    [...cups].sort((a, b) => a.pos - b.pos).forEach((c, i) => {
      c.el.setAttribute("aria-label", `${t("cups.cup")} ${i + 1}`);
      table.append(c.el);
    });
  }

  /* -------------------------------------------- Mélange */

  async function round() {
    if (phase !== "intro" && phase !== "missed") return;
    phase = "shuffling";
    goBtn.hidden = true;
    result.className = "slot-result";
    result.textContent = "";
    ball.textContent = BABY;
    ball.classList.remove("is-answer");

    // Au premier tour, on montre où est bébé ; ensuite il repart du milieu, bien en vue
    status.textContent = t("cups.watch");
    cups.forEach(c => c.el.classList.add("is-up"));
    await wait(tries ? 700 : 900);
    if (!alive) return;
    cups.forEach(c => c.el.classList.remove("is-up"));
    await wait(450);
    if (!alive) return;
    table.classList.add("is-shuffling");

    const quick = reducedMotion();
    const swaps = quick ? 3 : 7 + tries * 3;
    for (let n = 0; n < swaps; n++) {
      const speed = quick ? 160 : Math.max(230, 480 - n * 25 - tries * 40);
      table.style.setProperty("--speed", `${speed}ms`);
      const a = Math.floor(Math.random() * CUPS);
      const b = (a + 1 + Math.floor(Math.random() * (CUPS - 1))) % CUPS;
      const ca = cups.find(c => c.pos === a), cb = cups.find(c => c.pos === b);
      ca.el.classList.add("is-front");
      cb.el.classList.remove("is-front");
      [ca.pos, cb.pos] = [cb.pos, ca.pos];
      place(ca);
      place(cb);
      moveBall();
      await wait(speed + 40);
      if (!alive) return;
      ca.el.classList.remove("is-front");
    }
    table.classList.remove("is-shuffling");
    label();
    phase = "pick";
    status.textContent = t("cups.pick");
    cups.forEach(c => { c.el.disabled = false; });
  }

  /* -------------------------------------------- Choix */

  async function pick(cup) {
    if (phase !== "pick") return;
    phase = "lifting";
    tries++;
    cups.forEach(c => { c.el.disabled = true; });
    const chosen = cups.indexOf(cup);

    // Bébé est caché : on peut l’arranger sans que ça se voie
    if (!g.demo) {
      if (tries === 1 && chosen === ballCup) ballCup = (chosen + 1 + Math.floor(Math.random() * (CUPS - 1))) % CUPS;
      if (tries >= WIN_AT) ballCup = chosen;
      ball.style.transition = "none";
      moveBall();
      void ball.offsetWidth;
      ball.style.transition = "";
    }
    if (navigator.vibrate) navigator.vibrate(15);

    cup.el.classList.add("is-up");
    await wait(550);
    if (!alive) return;

    if (chosen === ballCup) return found();

    // Raté : on montre où il était
    status.textContent = "";
    await wait(350);
    if (!alive) return;
    cups[ballCup].el.classList.add("is-up");
    puff(table);
    result.textContent = g.demo ? t("cups.miss") : (g.fail || t("cups.miss"));
    phase = "missed";
    goBtn.replaceChildren(h("span", null, t("cups.again")));
    goBtn.hidden = false;
  }

  async function found() {
    phase = "over";
    status.textContent = "";
    if (g.demo) {
      ball.classList.add("is-found");
      result.textContent = t("cups.demoText");
      return;
    }
    // Bébé se transforme en symbole du bon genre
    ball.classList.add("is-found");
    await wait(450);
    if (!alive) return;
    ball.textContent = baby.answer;
    ball.classList.add("is-answer", `is-${baby.male ? "boy" : "girl"}`);
    cups.forEach(c => c.el.classList.add("is-up"));
    result.classList.add("is-win");
    result.textContent = baby.message;
    confetti({ colors: baby.colors });
    onDone();
  }

  return () => { alive = false; };
}
