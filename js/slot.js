/* Baby Roulette : machine à sous de la révélation du genre (ancien genderReveal.html)
   Données du lien : { k: "slot", g: 1 garçon | 2 fille (ou tableau), t: titre, b: symbole garçon,
                       f: symbole fille, s: message de réussite, x: message d’échec, y, p } (voir reveal.js) */

import { t } from "./i18n.js";
import { h, button, reducedMotion, wait } from "./ui.js";
import { readParams } from "./share.js";
import { confetti } from "./effects.js";
import { mountGender, fromGenderData } from "./reveal.js";

const ROUTE = "gender-reveal";
const WIN_AT = 6;          // la bonne combinaison tombe au plus tard au 6e essai
const LIGHTS = 9;

function readConfig(params) {
  const { data, legacy, broken } = readParams(params);
  if (data && data.k === "slot") return fromGenderData(data);
  if (legacy && legacy.length >= 6) {
    const [g, title, boy, girl, success, ...fail] = legacy;
    return { shared: true, babies: [g === "1"], title, boy, girl, success, fail: fail.join(";"), palette: "classic" };
  }
  if (data || legacy || broken) return { broken: true };
  return { shared: false };
}

export function mount(root, { params }) {
  return mountGender(root, {
    params, route: ROUTE, kind: "slot", nameKey: "slot.name", titleKey: "slot.title",
    cls: "slot", withFail: "slot.fFailPh", read: readConfig, play
  });
}

// Une machine (une manche : un bébé)
function play(host, g, baby, onDone) {
  const demo = g.demo;
  const { boy, girl } = g;
  const answer = baby.answer;
  const wrong = baby.wrong;
  const fail = g.fail || t("slot.fFailPh");

  let pulls = 0;
  let busy = false;
  let alive = true;
  let won = false;

  /* -------------------------------------------- Interface */

  const reels = [0, 1, 2].map(() => {
    const strip = h("div", { class: "reel-strip" }, h("span", { class: "reel-item is-mystery" }, "?"));
    return { el: h("div", { class: "reel" }, strip), strip, current: "?" };
  });

  const result = h("p", { class: "slot-result", "aria-live": "polite" });

  const lever = h("button", { class: "lever", type: "button", "aria-label": t("slot.pull"), onclick: pull },
    h("span", { class: "lever-stick" }, h("span", { class: "lever-ball" }))
  );

  const machine = h("div", { class: "machine" },
    h("div", { class: "machine-lights", "aria-hidden": "true" },
      Array.from({ length: LIGHTS }, (_, i) => h("span", { style: { "--i": i } }))
    ),
    h("div", { class: "machine-window" }, reels.map(r => r.el)),
    h("div", { class: "machine-base", "aria-hidden": "true" }),
    lever
  );

  const pullBtn = button(t("slot.pull"), { variant: "primary", onclick: pull });
  pullBtn.classList.add("btn-lg");

  host.append(machine, pullBtn, result);

  /* -------------------------------------------- Tirage */

  const draw = () => (Math.random() > 0.5 ? boy : girl);

  function outcome() {
    let r;
    do {
      r = [draw(), draw(), draw()];
    } while (r.filter(s => s === answer).length !== 3 && Math.random() > 0.3);

    if (!demo && pulls === WIN_AT) return [answer, answer, answer];

    const same = r[0] === r[1] && r[1] === r[2];
    // Jamais de gain en démo ni au premier essai, et jamais trois fois le mauvais symbole
    if (same && (demo || pulls === 1 || r[0] === wrong)) {
      const i = Math.floor(Math.random() * 3);
      r[i] = r[i] === boy ? girl : boy;
    }
    return r;
  }

  async function spinReel(reel, final, index) {
    const cell = reel.el.clientHeight;
    const quick = reducedMotion();
    const count = quick ? 1 : 12 + index * 5;
    const items = [reel.current, ...Array.from({ length: count }, draw), final];

    reel.strip.replaceChildren(...items.map(s => h("span", { class: "reel-item" }, s)));
    reel.strip.style.transition = "none";
    reel.strip.style.transform = "translateY(0)";
    void reel.strip.offsetHeight;

    const duration = quick ? 250 : 950 + index * 380;
    reel.strip.style.transition = `transform ${duration}ms cubic-bezier(.2, .8, .3, 1.06)`;
    reel.strip.style.transform = `translateY(${-(items.length - 1) * cell}px)`;
    await wait(duration + 40);

    reel.strip.style.transition = "none";
    reel.strip.style.transform = "translateY(0)";
    reel.strip.replaceChildren(h("span", { class: "reel-item" }, final));
    reel.current = final;
  }

  async function pull() {
    if (busy || won) return;
    busy = true;
    pulls++;
    pullBtn.disabled = true;
    machine.classList.remove("is-win");
    machine.classList.add("is-spinning");
    result.className = "slot-result";
    result.textContent = "";

    lever.classList.remove("is-pulled");
    void lever.offsetWidth;
    lever.classList.add("is-pulled");

    const r = outcome();
    await Promise.all(reels.map((reel, i) => spinReel(reel, r[i], i)));
    if (!alive) return;
    machine.classList.remove("is-spinning");

    const win = !demo && r.every(s => s === answer);
    if (win) {
      won = true;
      machine.classList.add("is-win");
      result.classList.add("is-win");
      result.textContent = baby.message;
      confetti({ colors: baby.colors });
      lever.disabled = true;
      pullBtn.hidden = true;
      onDone();
      return;
    }
    result.textContent = demo ? t("slot.demoFail") : fail;
    busy = false;
    pullBtn.disabled = false;
  }

  return () => { alive = false; };
}
