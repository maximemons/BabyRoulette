/* Baby Roulette : tournoi de prénoms (ancien nameTournament.html)
   Données du lien : { k: "tour", t: titre, n: [prénoms] (ou une liste par bébé : [[…], […]]),
                       u: identifiant des compteurs de votes, y: message entre deux bébés }
   Avec « &result=1 » (ou l’ancien « &result=true ») : page des résultats ; « &tv=1 » en plus : grand écran.
   Votes : <u><prénom> pour le premier bébé (comme avant), <u>b<i>-<prénom> pour les suivants.
   Une seule participation par appareil (voir played.js). */

import { t, lang, NAMES } from "./i18n.js";
import {
  h, svg, ICONS, button, field, input, valueOr, openSheet, showLinks, linkBox, toast,
  demoBanner, brokenNotice, madeWith, clearCreateFlag, shuffle, wait
} from "./ui.js";
import { readParams, gameLink } from "./share.js";
import { hit, get, set } from "./counter.js";
import { confetti } from "./effects.js";
import { multiFields, runRounds, recapCard, babyLabel, MAX_BABIES } from "./multi.js";
import { loadPlayed, savePlayed } from "./played.js";
import { isTv, startTv, tvButton } from "./tv.js";

const ROUTE = "name-tournament";
const MAX_NAMES = 32;
const AUTO_KEY = "autoRefresh";
const AUTO_EVERY = 30 * 1000;
const PLAYED = "br-tour-";

const voteKey = (u, i, name) => (i ? `${u}b${i}-${name}` : u + name);

function cleanList(list) {
  return Array.isArray(list) ? list.map(String).filter(Boolean).slice(0, MAX_NAMES) : [];
}

function readConfig(params) {
  const { data, legacy, broken } = readParams(params);
  if (data && data.k === "tour" && Array.isArray(data.n)) {
    const lists = (Array.isArray(data.n[0]) ? data.n.slice(0, MAX_BABIES).map(cleanList) : [cleanList(data.n)])
      .filter(l => l.length > 1);
    if (lists.length) return { shared: true, title: data.t, lists, uuid: data.u || "", between: data.y, raw: data };
  }
  if (legacy && legacy.length >= 3) {
    try {
      const names = JSON.parse(legacy.slice(1, -1).join(";"));
      if (Array.isArray(names) && names.length > 1) {
        const uuid = legacy[legacy.length - 1];
        const lists = [names.map(String)];
        return { shared: true, title: legacy[0], lists, uuid, raw: { k: "tour", t: legacy[0], n: lists[0], u: uuid } };
      }
    } catch { /* lien abîmé */ }
  }
  if (data || legacy || broken) return { broken: true };
  return { shared: false };
}

export function mount(root, { params }) {
  const cfg = readConfig(params);
  const title = cfg.title || t("tour.title");
  document.title = title;

  if (cfg.shared && params.has("result")) return mountResults(root, cfg, title, isTv(params));
  return mountPlay(root, cfg, title, params);
}

/* =========================================================
   Jouer
   ========================================================= */

function mountPlay(root, cfg, title, params) {
  const demo = !cfg.shared;
  let lists;
  if (demo) {
    const list = NAMES[lang()] || NAMES.en;
    const half = list.length / 2;
    lists = [Math.random() < 0.5 ? list.slice(0, half) : list.slice(half)];
  } else {
    lists = cfg.lists;
  }
  const count = lists.length;

  const stage = h("div", { class: "rounds" });
  root.append(
    h("section", { class: "game game--tour" },
      cfg.broken ? brokenNotice() : null,
      h("h1", { class: "game-title" }, title),
      stage,
      demo ? demoBanner(openCreator) : madeWith()
    )
  );

  if (demo && params.has("create")) {
    clearCreateFlag(ROUTE);
    openCreator();
  }

  // Déjà joué sur cet appareil : on montre les choix, sans rejouer
  const saved = demo ? null : loadPlayed(PLAYED, cfg.uuid);
  const choices = saved && Array.isArray(saved.w) ? saved.w.map(String) : [];
  if (saved && (saved.done || !Array.isArray(saved.w) || choices.length >= count)) {
    stage.append(alreadyPlayed(choices));
    return null;
  }

  // Participation commencée (jumeaux…) : on reprend au bébé suivant
  if (choices.length) {
    stage.append(h("p", { class: "notice" }, `${t("tour.yourChoices")} ${choices.map((c, i) => (count > 1 ? `${babyLabel(i)} : ${c}` : c)).join(" · ")}`));
  }

  return runRounds(stage, {
    count,
    start: choices.length,
    between: cfg.between,
    play: (i, host, done) => playTournament(host, lists[i], demo, winner => {
      if (demo) return;
      choices[i] = winner;
      const last = i === count - 1;
      savePlayed(PLAYED, cfg.uuid, { w: choices, done: last }, last);
      if (cfg.uuid) hit(voteKey(cfg.uuid, i, winner)).then(() => toast(t("tour.voteSaved"))).catch(() => {});
      setTimeout(done, 1400);
    }),
    recap: () => recapCard({ title: t("tour.thanks"), items: choices.map((c, i) => ({ label: babyLabel(i), value: c })) })
  });

  function alreadyPlayed(list) {
    return h("div", { class: "winner" },
      h("p", { class: "notice" }, t("tour.alreadyPlayed")),
      list.length ? h("p", { class: "winner-label" }, t(list.length > 1 ? "tour.yourChoices" : "tour.yourChoice")) : null,
      list.map((c, i) => h("p", { class: "winner-name is-small" }, count > 1 ? `${babyLabel(i)} : ${c}` : c))
    );
  }
}

// Un tournoi complet (une manche : un bébé). onWinner(nom) est appelée à la fin.
function playTournament(host, names, demo, onWinner) {
  const stage = h("div", { class: "tour-stage" });
  host.append(stage);
  let round, next, idx, roundNo, total, alive = true;

  function start() {
    round = shuffle(names);
    next = [];
    idx = 0;
    roundNo = 1;
    total = Math.max(1, Math.ceil(Math.log2(round.length)));
    step();
  }

  function step() {
    if (!alive) return;
    if (round.length === 1) return showWinner(round[0]);
    if (idx >= round.length) {
      round = next;
      next = [];
      idx = 0;
      roundNo++;
      return step();
    }
    const a = round[idx], b = round[idx + 1];
    if (b === undefined) {          // nombre impair : qualifié d’office
      next.push(a);
      idx += 2;
      return step();
    }
    showDuel(a, b);
  }

  function showDuel(a, b) {
    const matches = Math.floor(round.length / 2);
    const pills = h("ol", { class: "tour-rounds", "aria-label": t("tour.round") },
      Array.from({ length: total }, (_, i) => h("li", {
        class: i + 1 === roundNo ? "is-current" : i + 1 < roundNo ? "is-done" : "",
        "aria-current": i + 1 === roundNo ? "step" : null
      }, `${t("tour.round")} ${i + 1}`))
    );

    let locked = false;
    const pick = (winner, btn, other) => async () => {
      if (locked) return;
      locked = true;
      btn.classList.add("is-picked");
      other.classList.add("is-out");
      next.push(winner);
      idx += 2;
      await wait(320);
      step();
    };
    const btnA = h("button", { class: "choice choice--a", type: "button" }, a);
    const btnB = h("button", { class: "choice choice--b", type: "button" }, b);
    btnA.addEventListener("click", pick(a, btnA, btnB));
    btnB.addEventListener("click", pick(b, btnB, btnA));

    stage.replaceChildren(
      pills,
      h("p", { class: "tour-prompt" }, t("tour.makeChoice")),
      h("p", { class: "tour-progress" }, `${t("tour.match")} ${idx / 2 + 1} ${t("tour.of")} ${matches}`),
      h("div", { class: "duel" }, btnA, h("span", { class: "duel-vs", "aria-hidden": "true" }, "vs"), btnB)
    );
  }

  function showWinner(name) {
    stage.replaceChildren(
      h("div", { class: "winner" },
        h("p", { class: "winner-label" }, t("tour.final")),
        h("p", { class: "winner-name" }, name),
        // Rejouer seulement en démo : une vraie participation ne compte qu’une fois
        demo ? h("div", { class: "winner-actions" },
          button(t("tour.playAgain"), { variant: "ghost", icon: "refresh", onclick: start })
        ) : null
      )
    );
    confetti();
    onWinner(name);
  }

  start();
  return () => { alive = false; };
}

/* =========================================================
   Résultats
   ========================================================= */

function mountResults(root, cfg, title, tv) {
  const multi = cfg.lists.length > 1;
  const status = h("p", { class: "notice", role: "status" }, "…");
  const auto = h("input", { type: "checkbox" });
  let timer = null;
  let first = true;
  let alive = true;
  let screen = null;

  const playUrl = gameLink(ROUTE, cfg.raw);

  const boards = cfg.lists.map((names, i) => {
    const podium = h("div", { class: "podium" });
    const ranking = h("ol", { class: "ranking" });
    const el = h("div", { class: "results-board" },
      multi ? h("h2", { class: "results-baby" }, babyLabel(i)) : null,
      podium,
      h("div", { class: "results-block" },
        h("h2", { class: "section-title" }, t("tour.ranking")),
        ranking
      )
    );
    return { names, podium, ranking, el, index: i };
  });

  const section = h("section", { class: `game game--tour game--results${tv ? " is-tv" : ""}${multi ? " is-multi" : ""}` },
    h("h1", { class: "game-title" }, title),
    status,
    h("div", { class: "results-boards" }, boards.map(b => b.el)),
    tv ? null : h("div", { class: "results-block results-tools" },
      h("div", { class: "results-head" },
        button(t("tour.refresh"), { variant: "ghost", icon: "refresh", onclick: () => load() }),
        tvButton()
      ),
      h("label", { class: "check", title: t("tour.every30") },
        auto, h("span", null, `${t("tour.autoRefresh")} (${t("tour.every30").toLowerCase()})`)
      )
    ),
    tv ? null : h("div", { class: "results-block" }, linkBox(playUrl, { label: t("tour.playLink"), shareTitle: title }))
  );
  root.append(section);

  if (tv) {
    screen = startTv(section, () => load());
  } else {
    auto.checked = sessionStorage.getItem(AUTO_KEY) === "true";
    auto.addEventListener("change", () => {
      sessionStorage.setItem(AUTO_KEY, String(auto.checked));
      schedule();
    });
  }

  function schedule() {
    clearInterval(timer);
    timer = auto.checked ? setInterval(() => load(), AUTO_EVERY) : null;
  }

  async function load() {
    let all;
    try {
      all = await Promise.all(boards.map(b =>
        Promise.all(b.names.map(async name => ({ name, votes: await get(voteKey(cfg.uuid, b.index, name)) })))
      ));
    } catch {
      if (alive) {
        status.className = "notice notice--error";
        status.textContent = t("tour.loadError");
        status.hidden = false;
      }
      return;
    }
    if (!alive) return;
    let totalVotes = 0;
    boards.forEach((b, i) => {
      const scores = all[i];
      scores.sort((x, y) => y.votes - x.votes || x.name.localeCompare(y.name, lang()));
      const votes = scores.reduce((s, x) => s + x.votes, 0);
      totalVotes += votes;
      renderPodium(b.podium, scores, votes);
      renderRanking(b.ranking, scores);
    });

    status.className = "notice";
    status.textContent = totalVotes ? "" : t("tour.noVotes");
    status.hidden = totalVotes > 0;
    if (screen) screen.mark();
    if (first && totalVotes) confetti();
    first = false;
  }

  function renderPodium(podium, scores, totalVotes) {
    podium.classList.toggle("is-static", !first);
    if (!totalVotes) { podium.replaceChildren(); return; }
    const levels = [...new Set(scores.map(s => s.votes))].filter(v => v > 0).slice(0, 3);
    const groups = levels.map(v => scores.filter(s => s.votes === v));
    const order = [[1, "silver"], [0, "gold"], [2, "bronze"]];
    podium.replaceChildren(...order.map(([rank, metal], i) => {
      const group = groups[rank];
      return h("div", { class: `podium-step podium-step--${metal}${group ? "" : " is-empty"}`, style: { "--i": [1, 2, 0][i] } },
        h("p", { class: "podium-names" }, group ? group.map(g => g.name).join(", ") : ""),
        h("p", { class: "podium-votes" }, group ? votesLabel(group[0].votes) : ""),
        h("span", { class: "podium-rank", "aria-hidden": "true" }, String(rank + 1))
      );
    }));
  }

  function renderRanking(ranking, scores) {
    const max = Math.max(1, ...scores.map(s => s.votes));
    ranking.replaceChildren(...scores.map(s => h("li", null,
      h("span", { class: "ranking-name" }, s.name),
      h("span", { class: "ranking-bar", "aria-hidden": "true" }, h("span", { style: { width: `${(s.votes / max) * 100}%` } })),
      h("span", { class: "ranking-votes" }, votesLabel(s.votes))
    )));
  }

  const votesLabel = n => `${n.toLocaleString(lang())} ${t(n > 1 ? "tour.votes" : "tour.vote")}`;

  load();
  if (!tv) schedule();

  return () => {
    alive = false;
    clearInterval(timer);
    if (screen) screen.stop();
  };
}

/* =========================================================
   Création d’un tournoi
   ========================================================= */

// Liste de prénoms modifiable (une par bébé)
function nameListEditor() {
  const list = h("ol", { class: "name-list" });
  const addBtn = button(t("tour.addName"), { variant: "ghost", icon: "plus", onclick: () => addRow(true) });

  function renumber() {
    const items = [...list.children];
    items.forEach((li, i) => {
      li.querySelector("input").setAttribute("aria-label", `${t("tour.fName")} ${i + 1}`);
      li.querySelector(".name-remove").hidden = items.length <= 2;
    });
    addBtn.disabled = items.length >= MAX_NAMES;
  }

  function addRow(focus) {
    if (list.children.length >= MAX_NAMES) return;
    const nameInput = input({ maxlength: 40, autocapitalize: "words", enterkeyhint: "next" });
    const li = h("li", { class: "name-row" },
      nameInput,
      h("button", {
        class: "icon-btn name-remove", type: "button", "aria-label": t("tour.remove"),
        onclick: () => { li.remove(); renumber(); }
      }, svg(ICONS.close))
    );
    nameInput.addEventListener("keydown", e => {
      if (e.key !== "Enter") return;
      e.preventDefault();
      const nextLi = li.nextElementSibling;
      if (nextLi) nextLi.querySelector("input").focus();
      else if (nameInput.value.trim()) addRow(true);
    });
    list.append(li);
    renumber();
    if (focus) nameInput.focus();
  }

  addRow(false);
  addRow(false);

  const legend = h("legend", null, t("tour.names"));
  const error = h("p", { class: "field-error", role: "alert" });
  const el = h("fieldset", { class: "field" }, legend, list, addBtn, error);

  return {
    el,
    setLegend: text => { legend.textContent = text; },
    // Prénoms saisis, sans doublon ; null (avec message) s’il y en a moins de deux
    values() {
      const seen = new Set();
      const names = [];
      list.querySelectorAll("input").forEach(x => {
        const n = x.value.trim().replace(/\s+/g, " ");
        const key = n.toLocaleLowerCase();
        if (n && !seen.has(key)) { seen.add(key); names.push(n); }
      });
      error.textContent = names.length < 2 ? t("tour.atLeastTwo") : "";
      if (names.length < 2) { list.querySelector("input")?.focus(); return null; }
      return names;
    }
  };
}

function openCreator() {
  const title = input({ placeholder: t("tour.fTitlePh"), maxlength: 60 });
  const editors = [nameListEditor()];
  const listsBox = h("div", { class: "lists-box" }, editors[0].el);
  const tvCheck = h("input", { type: "checkbox" });

  const multi = multiFields(count => {
    while (editors.length < count) editors.push(nameListEditor());
    editors.length = count;
    editors.forEach((e, i) => e.setLegend(count > 1 ? `${t("tour.names")} · ${babyLabel(i)}` : t("tour.names")));
    listsBox.replaceChildren(...editors.map(e => e.el));
  });

  const createBtn = button(t("createLink"), { variant: "primary", onclick: submit });
  const sheet = openSheet({
    title: t("tour.name"),
    content: h("div", { class: "form" },
      field(t("tour.fTitle"), title),
      multi.countField,
      listsBox,
      multi.betweenField,
      h("div", { class: "field" },
        h("label", { class: "check" }, tvCheck, h("span", null, t("tv.option"))),
        h("p", { class: "field-hint" }, t("tv.optionHint"))
      )
    ),
    actions: [
      button(t("cancel"), { variant: "ghost", onclick: () => sheet.close() }),
      createBtn
    ]
  });

  async function submit() {
    const lists = [];
    for (const e of editors) {
      const v = e.values();
      if (!v) return;
      lists.push(v);
    }

    createBtn.disabled = true;
    const uuid = (crypto.randomUUID && crypto.randomUUID()) ||
      `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
    await Promise.allSettled(lists.flatMap((names, i) => names.map(n => set(voteKey(uuid, i, n), 0))));

    const data = { k: "tour", t: valueOr(title), n: lists.length === 1 ? lists[0] : lists, u: uuid, ...multi.extra() };
    sheet.close(true);
    const links = [
      { label: t("tour.playLink"), url: gameLink(ROUTE, data) },
      { label: t("tour.resultsLink"), url: gameLink(ROUTE, data, "&result=1") }
    ];
    if (tvCheck.checked) links.push({ label: t("tv.link"), url: gameLink(ROUTE, data, "&result=1&tv=1"), role: "tv" });
    showLinks(links, data.t);
  }
}
