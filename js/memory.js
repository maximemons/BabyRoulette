/* Baby Roulette : Memory (révélation du genre)
   On retourne les cartes deux par deux pour retrouver les paires. Une fois toutes les paires trouvées,
   les cartes se retournent une à une sur le symbole du bon genre.
   Données du lien : { k: "memory", g, t, b, f, s, y, p } (voir reveal.js) */

import { t } from "./i18n.js";
import { h, shuffle, wait } from "./ui.js";
import { confetti } from "./effects.js";
import { mountGender } from "./reveal.js";

const ROUTE = "memory-reveal";
const KIND = "memory";
const PAIRS = 6;                     // 12 cartes : 3 colonnes × 4 rangées sur téléphone, 4 × 3 au-delà
const MISS_DELAY = 900;              // ms avant de recacher deux cartes différentes
const WAVE = 90;                     // ms entre deux cartes lors de la révélation finale
const DECK = ["🍼", "🧸", "🦆", "🧦", "🎈", "🌙", "⭐", "🐣", "🍪", "🐻", "🚼", "🪀"];


export function mount(root, { params }) {
  return mountGender(root, {
    params, route: ROUTE, kind: KIND, nameKey: "memory.name", titleKey: "memory.title",
    helpKey: "memory.help", cls: "memory", play
  });
}

// Une grille (une manche : un bébé)
function play(host, g, baby, onDone) {
  // Les symboles du jeu ne doivent pas ressembler à la réponse
  const pool = DECK.filter(s => s !== g.boy && s !== g.girl);
  const faces = shuffle(shuffle(pool).slice(0, PAIRS).flatMap(s => [s, s]));

  let first = null, busy = false, moves = 0, found = 0, over = false, alive = true;

  const status = h("p", { class: "memory-status", "aria-live": "polite" });
  const counter = h("p", { class: "memory-counter" });
  const result = h("p", { class: "slot-result", "aria-live": "polite" });
  const revealBtn = h("button", { class: "link-btn", type: "button", onclick: () => finish() }, t("memory.revealAll"));

  const cards = faces.map((face, i) => {
    const faceEl = h("span", { class: "memory-face" }, face);
    const el = h("button", { class: "memory-card", type: "button", onclick: () => flip(card) },
      h("span", { class: "memory-inner", "aria-hidden": "true" },
        h("span", { class: "memory-back" }),
        faceEl
      )
    );
    const card = { el, faceEl, face, index: i, open: false, matched: false };
    label(card);
    return card;
  });

  const grid = h("div", { class: "memory-grid", role: "group", "aria-label": t("memory.aria") }, cards.map(c => c.el));

  host.append(counter, grid, status, revealBtn, result);
  paintCounter();

  /* -------------------------------------------- Cartes */

  function label(card) {
    const n = `${t("memory.card")} ${card.index + 1}`;
    card.el.setAttribute("aria-label", card.open || card.matched ? `${n} : ${card.faceEl.textContent}` : `${n}, ${t("memory.hidden")}`);
  }

  function setOpen(card, open) {
    card.open = open;
    card.el.classList.toggle("is-open", open);
    label(card);
  }

  function paintCounter() {
    counter.textContent = `${t("memory.pairs")} ${found}/${PAIRS} · ${t("memory.moves")} ${moves}`;
  }

  async function flip(card) {
    if (busy || over || card.open || card.matched) return;
    if (navigator.vibrate) navigator.vibrate(8);
    setOpen(card, true);

    if (!first) {
      first = card;
      status.textContent = "";
      return;
    }

    const a = first, b = card;
    first = null;
    moves++;

    if (a.face === b.face) {
      [a, b].forEach(c => { c.matched = true; c.el.classList.add("is-matched"); c.el.disabled = true; label(c); });
      found++;
      paintCounter();
      status.textContent = found === PAIRS ? t("memory.allFound") : t("memory.match");
      if (found === PAIRS) finish();
      return;
    }

    paintCounter();
    status.textContent = t("memory.miss");
    busy = true;
    await wait(MISS_DELAY);
    if (!alive) return;
    setOpen(a, false);
    setOpen(b, false);
    busy = false;
  }

  /* -------------------------------------------- Révélation finale */

  async function finish() {
    if (over) return;
    over = true;
    busy = true;
    revealBtn.hidden = true;

    // Toutes les cartes se cachent, prennent le symbole de la réponse, puis se retournent en vague
    cards.forEach(c => { c.el.disabled = true; setOpen(c, false); c.el.classList.remove("is-matched"); });
    await wait(500);
    if (!alive) return;

    const finals = g.demo ? shuffle(cards.map((_, i) => [g.boy, g.girl, "?"][i % 3])) : cards.map(() => baby.answer);
    cards.forEach((c, i) => {
      c.faceEl.textContent = finals[i];
      c.el.classList.add("is-final");
      c.el.style.setProperty("--d", `${i * WAVE}ms`);
      setOpen(c, true);
    });
    status.textContent = "";
    await wait(cards.length * WAVE + 600);
    if (!alive) return;

    if (g.demo) {
      result.textContent = t("memory.demoText");
      return;
    }
    grid.classList.add(`is-${baby.male ? "boy" : "girl"}`);
    result.classList.add("is-win");
    result.textContent = baby.message;
    confetti({ colors: baby.colors });
    onDone();
  }

  return () => { alive = false; };
}
