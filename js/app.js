/* Baby Roulette : navigation, en-tête, accueil, à propos, page introuvable */

import { t, lang, setLang, LANGS, LANG_NAMES, NAMES } from "./i18n.js";
import { h, svg, closeAllSheets } from "./ui.js";
import { addView, getViews } from "./counter.js";
import * as slot from "./slot.js";
import * as wordle from "./wordle.js";
import * as tournament from "./tournament.js";
import * as scratch from "./scratch.js";
import * as egg from "./egg.js";
import * as words from "./words.js";
import * as pool from "./pool.js";
import * as memory from "./memory.js";
import * as blur from "./blur.js";
import * as cups from "./cups.js";
import * as anagram from "./anagram.js";
import * as bottle from "./bottle.js";
import * as advice from "./advice.js";
import * as announce from "./announce.js";
import * as birthcard from "./birthcard.js";
import { bottleSvg } from "./bottle.js";
import { mountGenderWheel, mountNameWheel } from "./wheel.js";
import * as mylinks from "./mylinks.js";
import { init as initStore, count as savedCount } from "./store.js";

/* =========================================================
   Routes
   ========================================================= */

const ROUTES = {
  "": { name: "home", page: "index", mount: mountHome },
  "gender-reveal": { name: "slot", page: "genderreveal", mount: slot.mount },
  "name-reveal": { name: "wordle", page: "wordle", mount: wordle.mount },
  "name-tournament": { name: "tournament", page: "nametournament", mount: tournament.mount },
  "scratch-reveal": { name: "scratch", page: "scratchreveal", mount: scratch.mount },
  "egg-reveal": { name: "egg", page: "eggreveal", mount: egg.mount },
  "word-search": { name: "words", page: "wordsearch", mount: words.mount },
  "baby-pool": { name: "pool", page: "babypool", mount: pool.mount },
  "memory-reveal": { name: "memory", page: "memoryreveal", mount: memory.mount },
  "blur-reveal": { name: "blur", page: "blurreveal", mount: blur.mount },
  "cup-reveal": { name: "cups", page: "cupreveal", mount: cups.mount },
  "wheel-reveal": { name: "wheel", page: "wheelreveal", mount: mountGenderWheel },
  "anagram-reveal": { name: "anagram", page: "anagramreveal", mount: anagram.mount },
  "wheel-name": { name: "wheelname", page: "wheelname", mount: mountNameWheel },
  "bottle-reveal": { name: "bottle", page: "bottlereveal", mount: bottle.mount },
  "advice-wall": { name: "advice", page: "advicewall", mount: advice.mount },
  "announce": { name: "announce", page: "announce", mount: announce.mount },
  "birth-card": { name: "birthcard", page: "birthcard", mount: birthcard.mount },
  "my-links": { name: "mylinks", page: "mylinks", mount: mylinks.mount },
  "about": { name: "about", page: "about", mount: mountAbout }
};
const NOT_FOUND = { name: "notfound", page: null, mount: mountNotFound };

// Jeux de l’accueil, rangés par catégorie : genre, prénom, tournoi (jeux où toute la famille participe),
// annonce (un message ou un faire-part à envoyer)
const CATEGORIES = [
  { id: "gender", games: [
    { route: "wheel-reveal", key: "wheel", color: "blue", art: artWheel },
    { route: "gender-reveal", key: "slot", color: "pink", art: artSlot },
    { route: "scratch-reveal", key: "scratch", color: "blue", art: artScratch },
    { route: "egg-reveal", key: "egg", color: "butter", art: artEgg },
    { route: "memory-reveal", key: "memory", color: "mint", art: artMemory },
    { route: "cup-reveal", key: "cups", color: "pink", art: artCups }
  ] },
  { id: "name", games: [
    { route: "wheel-name", key: "wheelname", color: "mint", art: artNameWheel },
    { route: "name-reveal", key: "wordle", color: "blue", art: artWordle },
    { route: "word-search", key: "words", color: "mint", art: artWords },
    { route: "blur-reveal", key: "blur", color: "pink", art: artBlur },
    { route: "anagram-reveal", key: "anagram", color: "butter", art: artAnagram },
    { route: "bottle-reveal", key: "bottle", color: "pink", art: artBottle }
  ] },
  { id: "tour", games: [
    { route: "name-tournament", key: "tour", color: "butter", art: artTournament },
    { route: "baby-pool", key: "pool", color: "pink", art: artPool },
    { route: "advice-wall", key: "advice", color: "mint", art: artAdvice }
  ] },
  { id: "ann", games: [
    { route: "announce", key: "ann", color: "blue", art: artAnnounce },
    { route: "birth-card", key: "bc", color: "pink", art: artBirthCard }
  ] }
];
const CAT_KEY = "br-home-cat";

const view = document.getElementById("view");
const backBtn = document.getElementById("btn-back");
let cleanup = null;
let lastPath = null;

function parseHash() {
  const raw = location.hash.replace(/^#\/?/, "");
  const cut = raw.indexOf("?");
  const path = (cut < 0 ? raw : raw.slice(0, cut)).replace(/\/+$/, "");
  const params = new URLSearchParams(cut < 0 ? "" : raw.slice(cut + 1));
  return { path, params };
}

function render() {
  if (cleanup) cleanup();
  cleanup = null;
  closeAllSheets();

  const { path, params } = parseHash();
  const route = ROUTES[path] || NOT_FOUND;

  document.title = "Baby Roulette";
  view.className = `view view--${route.name}`;
  view.replaceChildren();
  backBtn.classList.toggle("hidden", path === "");

  cleanup = route.mount(view, { params }) || null;

  if (path !== lastPath) {
    if (route.page) addView(route.page);
    window.scrollTo(0, 0);
  }
  lastPath = path;
}

/* =========================================================
   En-tête, pied de page, langue
   ========================================================= */

function translateShell() {
  document.documentElement.lang = lang();
  document.querySelectorAll("[data-i18n]").forEach(el => { el.textContent = t(el.dataset.i18n); });
  backBtn.setAttribute("aria-label", t("back"));
  document.getElementById("lang-label").textContent = t("language");
  document.querySelector('meta[name="description"]')?.setAttribute("content", `Baby Roulette : ${t("tagline")}`);
}

function initLang() {
  const select = document.getElementById("lang-select");
  select.replaceChildren(...LANGS.map(l => h("option", { value: l }, LANG_NAMES[l])));
  select.value = lang();
  select.addEventListener("change", () => {
    setLang(select.value);
    translateShell();
    render();
  });
}

/* =========================================================
   Accueil
   ========================================================= */

function mountHome(root) {
  const blocks = [
    { letter: "B", color: "blue" },
    { letter: "A", color: "pink" },
    { letter: "B", color: "butter" },
    { letter: "Y", color: "mint" }
  ];

  root.append(
    h("section", { class: "hero", translate: "no" },
      h("div", { class: "hero-blocks", "aria-hidden": "true" },
        blocks.map((b, i) => h("span", { class: `toy-block toy-block--${b.color}`, style: { "--i": i } }, b.letter))
      ),
      h("h1", { class: "hero-title" }, h("span", { class: "sr-only" }, "Baby "), "Roulette"),
      h("p", { class: "hero-lead" }, t("tagline"))
    ),

    ...[savedBanner(), gamesSection()].filter(Boolean),

    h("section", { class: "home-section", "aria-labelledby": "how-title" },
      h("h2", { class: "section-title", id: "how-title" }, t("howTitle")),
      h("ol", { class: "steps" },
        ["step1", "step2", "step3"].map(k => h("li", null, h("p", null, t(k))))
      )
    )
  );
}

// Raccourci vers « Mes liens » quand des jeux ont déjà été créés sur cet appareil
function savedBanner() {
  const n = savedCount();
  if (!n) return null;
  return h("a", { class: "saved-banner", href: "#/my-links" },
    h("span", { class: "saved-banner-count" }, String(n)),
    h("span", null, h("strong", null, t("links.homeTitle")), h("span", null, t("links.homeLead")))
  );
}

function gameCard(g) {
  return h("li", { class: `game-card game-card--${g.color}` },
    h("a", { class: "game-card-art", href: `#/${g.route}`, tabindex: "-1", "aria-hidden": "true" }, g.art()),
    h("div", { class: "game-card-body" },
      h("h3", null, h("a", { href: `#/${g.route}` }, t(`${g.key}.name`))),
      h("p", null, t(`${g.key}.desc`)),
      h("div", { class: "game-card-actions" },
        h("a", { class: "btn btn-primary", href: `#/${g.route}` }, t("tryIt")),
        h("a", { class: "btn btn-ghost", href: `#/${g.route}?create=1` }, t("createYours"))
      )
    )
  );
}

// Liste des jeux avec des filtres : Tous, Genre, Prénom, Tournoi (choix mémorisé)
function gamesSection() {
  let current = "all";
  try {
    const saved = localStorage.getItem(CAT_KEY);
    if (saved === "all" || CATEGORIES.some(c => c.id === saved)) current = saved;
  } catch {}

  const groups = CATEGORIES.map(c => h("section", { class: "game-group", "data-cat": c.id, "aria-labelledby": `cat-${c.id}` },
    h("div", { class: "game-group-head" },
      h("h3", { class: `game-group-title game-group-title--${c.id}`, id: `cat-${c.id}` }, t(`cat.${c.id}`)),
      h("p", null, t(`cat.${c.id}Lead`))
    ),
    h("ul", { class: "game-list" }, c.games.map(gameCard))
  ));

  const chips = ["all", ...CATEGORIES.map(c => c.id)].map(id => {
    const count = id === "all" ? CATEGORIES.reduce((n, c) => n + c.games.length, 0) : CATEGORIES.find(c => c.id === id).games.length;
    return h("button", {
      class: `filter-chip filter-chip--${id}`, type: "button", "data-cat": id,
      onclick: () => select(id)
    }, t(`cat.${id}`), h("span", { class: "filter-count" }, String(count)));
  });

  function select(id) {
    current = id;
    try { localStorage.setItem(CAT_KEY, id); } catch {}
    chips.forEach(c => c.setAttribute("aria-pressed", String(c.dataset.cat === id)));
    groups.forEach(g => { g.hidden = id !== "all" && g.dataset.cat !== id; });
  }
  select(current);

  return h("section", { class: "home-section", "aria-labelledby": "games-title" },
    h("h2", { class: "section-title", id: "games-title" }, t("gamesTitle")),
    h("div", { class: "filters", role: "group", "aria-label": t("cat.filter") }, chips),
    groups
  );
}

function artSlot() {
  return h("div", { class: "art art-slot" },
    h("span", null, "♂"), h("span", null, "?"), h("span", null, "♀")
  );
}

function artWordle() {
  const tiles = [["B", "ok"], ["A", "near"], ["B", "ok"], ["Y", ""], ["", ""]];
  return h("div", { class: "art art-wordle" }, tiles.map(([l, s]) => h("span", { class: s }, l)));
}

function artTournament() {
  const names = NAMES[lang()] || NAMES.en;
  return h("div", { class: "art art-tour" },
    h("span", null, names[0]), h("i", null, "vs"), h("span", null, names[names.length - 1])
  );
}

function artScratch() {
  return h("div", { class: "art art-scratch" },
    h("span", null, "♀"), h("span", { class: "is-coated" }, "✨"), h("span", { class: "is-coated is-half" }, "")
  );
}

function artEgg() {
  return h("div", { class: "art art-egg" }, h("i", null), h("b", null));
}

function artWords() {
  const rows = ["BXLE", "OAMU", "KLBR", "SAEY"];
  const hit = [0, 5, 10, 15];              // B A B Y en diagonale
  return h("div", { class: "art art-words" },
    [...rows.join("")].map((l, i) => h("span", { class: hit.includes(i) ? "ok" : "" }, l))
  );
}

function artMemory() {
  const cards = [["🧸", "is-open"], ["", ""], ["", ""], ["🧸", "is-open"]];
  return h("div", { class: "art art-memory" }, cards.map(([s, c]) => h("span", { class: c }, s)));
}

function artBlur() {
  const names = NAMES[lang()] || NAMES.en;
  return h("div", { class: "art art-blur" }, h("span", null, names[names.length - 4]));
}

function artCups() {
  return h("div", { class: "art art-cups" }, h("span", null), h("span", { class: "is-up" }), h("span", null), h("b", null, "👶"));
}

function artWheel() {
  return h("div", { class: "art art-wheel" }, h("i", null), h("b", null));
}

function artNameWheel() {
  return h("div", { class: "art art-wheel art-wheel--names" }, h("i", null), h("b", null));
}

function artAnagram() {
  const names = NAMES[lang()] || NAMES.en;
  const name = names.find(n => n.length === 5) || "EMMA";
  const letters = [...name.toUpperCase()];
  const mixed = [...letters.slice(1), letters[0]];
  return h("div", { class: "art art-anagram" }, mixed.map((l, i) => h("span", { style: { "--i": i } }, l)));
}

function artBottle() {
  const stage = h("div", { class: "bottle-stage" });
  stage.append(svg(bottleSvg("home"), "bottle-art"));
  return h("div", { class: "art art-bottle", "aria-hidden": "true" }, stage);
}

function artAdvice() {
  return h("div", { class: "art art-advice" }, h("span", null, "💡"), h("span", null, "💕"), h("span", null, "🍼"));
}

function artAnnounce() {
  return h("div", { class: "art art-ann" }, h("span", null, "💌"));
}

function artBirthCard() {
  return h("div", { class: "art art-bc" }, h("i"), h("span", null, "🐣"), h("b"));
}

function artPool() {
  return h("div", { class: "art art-pool" },
    [35, 70, 100, 55, 25].map((v, i) => h("span", { style: { "--v": `${v}%`, "--i": i } }))
  );
}

/* =========================================================
   À propos (statistiques de visite)
   ========================================================= */

function mountAbout(root) {
  const rows = [
    ["", t("statsTotal")],
    ["index", t("statsHome")],
    ["genderreveal", t("slot.name")],
    ["wordle", t("wordle.name")],
    ["scratchreveal", t("scratch.name")],
    ["eggreveal", t("egg.name")],
    ["memoryreveal", t("memory.name")],
    ["wordsearch", t("words.name")],
    ["blurreveal", t("blur.name")],
    ["cupreveal", t("cups.name")],
    ["wheelreveal", t("wheel.name")],
    ["anagramreveal", t("anagram.name")],
    ["wheelname", t("wheelname.name")],
    ["bottlereveal", t("bottle.name")],
    ["nametournament", t("tour.name")],
    ["babypool", t("pool.name")],
    ["advicewall", t("advice.name")],
    ["announce", t("ann.name")],
    ["birthcard", t("bc.name")],
    ["mylinks", t("links.page")],
    ["about", t("about")]
  ];
  document.title = `${t("about")} · Baby Roulette`;

  const list = h("dl", { class: "stats" });
  rows.forEach(([page, label]) => {
    const value = h("dd", null, "…");
    list.append(h("div", { class: page ? "" : "stats-total" }, h("dt", null, label), value));
    getViews(page)
      .then(n => { value.textContent = n.toLocaleString(lang()); })
      .catch(() => { value.textContent = "—"; });
  });

  root.append(
    h("section", { class: "panel" },
      h("h1", { class: "page-title" }, t("statsTitle")),
      list
    )
  );
}

/* =========================================================
   Page introuvable
   ========================================================= */

function mountNotFound(root) {
  const babies = ["👶🏻", "👶🏼", "👶🏽", "👶🏾", "👶🏿"];
  document.title = `${t("nf.page")} · Baby Roulette`;
  root.append(
    h("section", { class: "notfound" },
      h("p", { class: "notfound-code", "aria-hidden": "true" },
        h("span", null, "4"), h("span", { class: "notfound-baby" }, babies[Math.floor(Math.random() * babies.length)]), h("span", null, "4")
      ),
      h("h1", { class: "page-title" }, t("nf.page")),
      h("p", { class: "muted" }, t("nf.lead")),
      h("a", { class: "btn btn-primary", href: "#/" }, t("nf.home"))
    )
  );
}

/* =========================================================
   Démarrage
   ========================================================= */

document.getElementById("year").textContent = new Date().getFullYear();
initLang();
translateShell();
render();
// Les copies des liens enregistrés sont relues (et réparées si besoin) ; l’accueil se met à jour ensuite
initStore().then(() => { if (parseHash().path === "" && !view.querySelector(".saved-banner") && savedCount()) render(); });
window.addEventListener("hashchange", render);

if ("serviceWorker" in navigator && location.protocol === "https:") {
  navigator.serviceWorker.register("./sw.js").catch(() => {});
}
