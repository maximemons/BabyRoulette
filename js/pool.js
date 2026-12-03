/* Baby Roulette : pronostics de naissance
   Chacun parie (genre, date, poids, taille, cheveux) ; les réponses sont comptées par tranche
   sur countapi, comme les votes du tournoi. Après la naissance, le créateur saisit les vraies
   réponses depuis son lien à lui, et tout le monde voit qui avait vu juste.
   Données du lien : { k: "pool", t: titre, q: [questions], d: terme "AAAA-MM-JJ", u: identifiant,
                       c: nombre de bébés (absent = 1) }
   « &result=1 » : page des résultats ; « &a=<code> » en plus : saisie des vraies réponses ;
   « &tv=1 » : diffusion sur grand écran.
   Jumeaux, triplés… : la date est commune, les autres questions sont posées pour chaque bébé.
   Compteurs : <u><question><tranche> (votes), <u>real<question> (vraie tranche + 1, 0 = pas encore),
   <u>admin (code du lien du créateur). Pour le bébé n° i > 1, la question s’écrit <question>b<i-1> (ex. weightb1). */

import { t, lang } from "./i18n.js";
import {
  h, button, field, fieldset, input, valueOr, openSheet, showLinks, linkBox, toast,
  demoBanner, brokenNotice, madeWith, clearCreateFlag
} from "./ui.js";
import { readParams, gameLink } from "./share.js";
import { hit, get, set } from "./counter.js";
import { confetti } from "./effects.js";
import { MAX_BABIES, babyLabel, multiFields } from "./multi.js";
import { loadPlayed, savePlayed } from "./played.js";
import { isTv, startTv, tvButton } from "./tv.js";

const ROUTE = "baby-pool";
const ORDER = ["sex", "date", "weight", "height", "hair"];
const STORE = "br-pool-";

const num = (n, digits = 0) => n.toLocaleString(lang(), { minimumFractionDigits: digits, maximumFractionDigits: digits });

// Tranches entre des bornes : « < 2,5 kg », « 2,5 – 3,0 kg », …, « > 4,0 kg »
function ranges(bounds, unit, digits) {
  const f = v => num(v, digits);
  return [
    `< ${f(bounds[0])} ${unit}`,
    ...bounds.slice(1).map((b, i) => `${f(bounds[i])} – ${f(b)} ${unit}`),
    `> ${f(bounds[bounds.length - 1])} ${unit}`
  ];
}

const QUESTIONS = {
  sex: { size: 2, labels: () => [t("slot.boy"), t("slot.girl")], colors: ["blue", "pink"] },
  date: { size: 6, labels: () => [0, 1, 2, 3, 4, 5].map(i => t(`pool.date${i}`)) },
  weight: { size: 5, labels: () => ranges([2.5, 3, 3.5, 4], "kg", 1) },
  height: { size: 5, labels: () => ranges([46, 48, 50, 52], "cm", 0) },
  hair: { size: 3, labels: () => [0, 1, 2].map(i => t(`pool.hair${i}`)) }
};

const voteKey = (u, q, i) => `${u}${q}${i}`;
const realKey = (u, q) => `${u}real${q}`;
const adminKey = u => `${u}admin`;

function dueLabel(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || "");
  if (!m) return "";
  const date = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return date.toLocaleDateString(lang(), { day: "numeric", month: "long", year: "numeric" });
}

// Questions posées : une par question pour un seul bébé ; pour plusieurs, la date une fois, le reste par bébé
function itemsFor(questions, count) {
  if (count <= 1) return questions.map(q => ({ q, id: q, baby: -1 }));
  const items = [];
  if (questions.includes("date")) items.push({ q: "date", id: "date", baby: -1 });
  for (let b = 0; b < count; b++) {
    questions.filter(q => q !== "date").forEach(q => items.push({ q, id: b ? `${q}b${b}` : q, baby: b }));
  }
  return items;
}

function questionTitle(item, due) {
  const title = t(`pool.q.${item.q}`);
  return item.q === "date" && due ? { title, sub: `${t("pool.dueOn")} ${dueLabel(due)}` } : { title, sub: "" };
}

// Intertitre « Bébé 2 » quand on change de bébé dans une liste de questions
function withBabyHeads(items, render, cls = "pool-baby") {
  const out = [];
  let current = -2;
  items.forEach(item => {
    if (item.baby >= 0 && item.baby !== current) out.push(h("h2", { class: cls }, babyLabel(item.baby)));
    current = item.baby;
    out.push(render(item));
  });
  return out;
}

const loadPicks = u => loadPlayed(STORE, u);
const savePicks = (u, picks) => savePlayed(STORE, u, picks, true);

function readConfig(params) {
  const { data, legacy, broken } = readParams(params);
  if (data && data.k === "pool" && data.u && Array.isArray(data.q)) {
    const qs = ORDER.filter(q => data.q.includes(q));
    const count = Math.min(MAX_BABIES, Math.max(1, Number(data.c) || 1));
    if (qs.length) return { shared: true, title: data.t, questions: qs, due: data.d || "", uuid: String(data.u), count, raw: data };
  }
  if (data || legacy || broken) return { broken: true };
  return { shared: false };
}

export function mount(root, { params }) {
  const cfg = readConfig(params);
  const title = cfg.title || t("pool.title");
  document.title = title;
  if (cfg.shared && params.has("result")) return mountResults(root, cfg, title, params.get("a"), isTv(params));
  return mountPlay(root, cfg, title, params);
}

/* =========================================================
   Jouer
   ========================================================= */

function mountPlay(root, cfg, title, params) {
  const demo = !cfg.shared;
  const items = demo ? itemsFor(ORDER, 1) : itemsFor(cfg.questions, cfg.count);
  const due = demo ? demoDue() : cfg.due;
  const stage = h("div", { class: "pool-stage" });
  let alive = true;

  root.append(
    h("section", { class: "game game--pool" },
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

  const saved = !demo && loadPicks(cfg.uuid);
  if (saved) showResults(saved, false);
  else showForm();

  function showForm() {
    const picks = {};
    const error = h("p", { class: "field-error", role: "alert" });
    const cards = withBabyHeads(items, item => {
      const { title: qt, sub } = questionTitle(item, due);
      const def = QUESTIONS[item.q];
      return h("fieldset", { class: "pool-card" },
        h("legend", { class: "pool-q" }, qt),
        sub ? h("p", { class: "pool-sub" }, sub) : null,
        h("div", { class: "pool-chips" },
          def.labels().map((label, i) => h("label", { class: `pool-chip${def.colors ? ` pool-chip--${def.colors[i]}` : ""}` },
            h("input", { type: "radio", name: `pool-${item.id}`, value: i, onchange: () => { picks[item.id] = i; error.textContent = ""; } }),
            h("span", null, label)
          ))
        )
      );
    });
    const submitBtn = button(t("pool.submit"), { variant: "primary", onclick: submit });
    submitBtn.classList.add("btn-lg");
    stage.replaceChildren(h("p", { class: "game-help" }, t("pool.help")), ...cards, error, submitBtn);

    async function submit() {
      const missing = items.find(item => picks[item.id] === undefined);
      if (missing) {
        error.textContent = t("pool.missing");
        stage.querySelector(`input[name="pool-${missing.id}"]`).focus();
        return;
      }
      if (demo) { showResults(picks, true); return; }
      submitBtn.disabled = true;
      try {
        await Promise.all(items.map(item => hit(voteKey(cfg.uuid, item.id, picks[item.id]))));
      } catch {
        submitBtn.disabled = false;
        error.textContent = t("pool.saveError");
        return;
      }
      if (!alive) return;
      savePicks(cfg.uuid, picks);
      toast(t("pool.thanks"));
      showResults(picks, true);
    }
  }

  function showResults(picks, fresh) {
    const view = resultsView({ cfg, items, due, picks, demo });
    stage.replaceChildren(
      ...(fresh ? [] : [h("p", { class: "notice" }, t("pool.already"))]),
      view.el
    );
    if (fresh && !demo) confetti({ count: 90 });
  }

  return () => { alive = false; };
}

function demoDue() {
  const d = new Date();
  d.setDate(d.getDate() + 60);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/* =========================================================
   Résultats (bloc commun au joueur et au créateur)
   ========================================================= */

function resultsView({ cfg, items, due, picks, demo, onLoaded, tv }) {
  const list = h("div", { class: "pool-results" });
  const head = h("div", { class: "results-head" },
    h("h2", { class: "section-title" }, t("pool.results")),
    demo || tv ? null : button(t("tour.refresh"), { variant: "ghost", icon: "refresh", onclick: () => load() })
  );
  const status = h("p", { class: "notice", role: "status" }, demo ? t("pool.demoResults") : "…");
  const count = h("p", { class: "pool-count" });
  const score = h("p", { class: "pool-score", "aria-live": "polite" });
  const el = h("div", { class: "results-block pool-block" }, head, count, status, score, list);

  async function fetchAll() {
    if (demo) {
      const counts = {}, real = {};
      items.forEach(({ q, id }) => {
        counts[id] = Array.from({ length: QUESTIONS[q].size }, () => Math.floor(Math.random() * 7));
        if (picks && picks[id] !== undefined) counts[id][picks[id]]++;
        real[id] = -1;
      });
      return { counts, real };
    }
    const jobs = [];
    items.forEach(({ q, id }) => {
      for (let i = 0; i < QUESTIONS[q].size; i++) jobs.push(get(voteKey(cfg.uuid, id, i)));
      jobs.push(get(realKey(cfg.uuid, id)));
    });
    const settled = await Promise.allSettled(jobs);
    if (settled.every(s => s.status === "rejected")) throw new Error("offline");
    const values = settled.map(s => (s.status === "fulfilled" ? s.value : 0));
    const counts = {}, real = {};
    let k = 0;
    items.forEach(({ q, id }) => {
      counts[id] = values.slice(k, k + QUESTIONS[q].size);
      k += QUESTIONS[q].size;
      real[id] = values[k++] - 1;
    });
    return { counts, real };
  }

  async function load() {
    let res;
    try {
      res = await fetchAll();
    } catch {
      status.className = "notice notice--error";
      status.textContent = t("tour.loadError");
      status.hidden = false;
      return;
    }
    const { counts, real } = res;
    const players = Math.max(0, ...items.map(({ id }) => counts[id].reduce((a, b) => a + b, 0)));
    if (!demo) {
      status.className = "notice";
      status.textContent = players ? "" : t("pool.noVotes");
      status.hidden = players > 0;
    }
    count.textContent = `${num(players)} ${t(players > 1 ? "pool.players" : "pool.player")}`;

    list.replaceChildren(...withBabyHeads(items, item => {
      const { q, id } = item;
      const def = QUESTIONS[q];
      const labels = def.labels();
      const max = Math.max(1, ...counts[id]);
      const { title: qt, sub } = questionTitle(item, due);
      return h("div", { class: "pool-result" },
        h("h3", { class: "pool-q" }, qt),
        sub ? h("p", { class: "pool-sub" }, sub) : null,
        h("ol", { class: "ranking pool-ranking" }, labels.map((label, i) => {
          const mine = picks && picks[id] === i;
          const right = real[id] === i;
          return h("li", { class: `${mine ? "is-mine" : ""} ${right ? "is-real" : ""}`.trim() },
            h("span", { class: "ranking-name" },
              label,
              mine ? h("em", { class: "pool-tag" }, t("pool.yours")) : null,
              right ? h("em", { class: "pool-tag pool-tag--real" }, t("pool.real")) : null
            ),
            h("span", { class: "ranking-bar", "aria-hidden": "true" }, h("span", { style: { width: `${(counts[id][i] / max) * 100}%` } })),
            h("span", { class: "ranking-votes" }, num(counts[id][i]))
          );
        }))
      );
    }));

    const answered = items.filter(({ id }) => real[id] >= 0);
    if (picks && answered.length) {
      const good = answered.filter(({ id }) => picks[id] === real[id]).length;
      score.textContent = `${t("pool.score")} ${good} / ${answered.length}`;
    } else {
      score.textContent = "";
    }
    if (onLoaded) onLoaded(real);
  }

  load();
  return { el, load };
}

/* =========================================================
   Page des résultats (lien du créateur)
   ========================================================= */

function mountResults(root, cfg, title, code, tv) {
  const picks = tv ? null : loadPicks(cfg.uuid);
  const items = itemsFor(cfg.questions, cfg.count);
  const adminBox = h("div");
  let admin = null;
  let screen = null;
  const view = resultsView({
    cfg, items, due: cfg.due, picks, tv,
    onLoaded: real => {
      if (admin) admin.sync(real);
      if (screen) screen.mark();
    }
  });
  const playUrl = gameLink(ROUTE, cfg.raw);

  const section = h("section", { class: `game game--pool game--results${tv ? " is-tv" : ""}` },
    h("h1", { class: "game-title" }, title),
    view.el,
    tv ? null : h("div", { class: "results-tv" }, tvButton()),
    adminBox,
    tv ? null : h("div", { class: "results-block" }, linkBox(playUrl, { label: t("tour.playLink"), shareTitle: title }))
  );
  root.append(section);
  if (tv) screen = startTv(section, () => view.load());

  if (code && !tv) {
    get(adminKey(cfg.uuid))
      .then(value => {
        if (String(value) !== String(code)) return;
        admin = adminForm(cfg, items, () => view.load());
        adminBox.replaceChildren(admin.el);
        view.load();
      })
      .catch(() => {});
  }

  return () => { if (screen) screen.stop(); };
}

// Saisie des vraies réponses, une fois bébé né
function adminForm(cfg, items, reload) {
  const radios = {};
  const groups = withBabyHeads(items, ({ q, id }) => {
    const def = QUESTIONS[q];
    radios[id] = [];
    const opts = [t("pool.unknown"), ...def.labels()].map((label, i) => {
      const r = h("input", { type: "radio", name: `pool-real-${id}`, value: i - 1 });
      radios[id].push(r);
      return h("label", { class: "pool-chip" }, r, h("span", null, label));
    });
    return fieldset(t(`pool.q.${q}`), h("div", { class: "pool-chips" }, opts));
  }, "pool-baby pool-baby--admin");
  const saveBtn = button(t("pool.adminSave"), { variant: "primary", onclick: save });

  const el = h("div", { class: "results-block pool-admin" },
    h("h2", { class: "section-title" }, t("pool.adminTitle")),
    h("p", { class: "muted" }, t("pool.adminLead")),
    h("div", { class: "form" }, groups),
    saveBtn
  );

  function sync(real) {
    items.forEach(({ id }) => {
      const idx = (real[id] ?? -1) + 1;
      if (radios[id][idx]) radios[id][idx].checked = true;
    });
  }

  async function save() {
    saveBtn.disabled = true;
    const jobs = items.map(({ id }) => {
      const r = radios[id].find(x => x.checked);
      const value = r ? Number(r.value) + 1 : 0;
      return set(realKey(cfg.uuid, id), value);
    });
    const res = await Promise.allSettled(jobs);
    saveBtn.disabled = false;
    if (res.some(x => x.status === "rejected")) { toast(t("pool.saveError")); return; }
    toast(t("pool.adminSaved"));
    confetti();
    reload();
  }

  return { el, sync };
}

/* =========================================================
   Création
   ========================================================= */

function openCreator() {
  const title = input({ placeholder: t("pool.title"), maxlength: 60 });
  const due = h("input", { type: "date" });
  const dueField = field(t("pool.fDue"), due);
  const error = h("p", { class: "field-error", role: "alert" });
  const checks = Object.fromEntries(ORDER.map(q => [q, h("input", { type: "checkbox", checked: true })]));
  const tvCheck = h("input", { type: "checkbox" });
  const multi = multiFields(() => {});
  multi.betweenField.remove();
  checks.date.addEventListener("change", () => { dueField.hidden = !checks.date.checked; });

  const createBtn = button(t("createLink"), { variant: "primary", onclick: submit });
  const sheet = openSheet({
    title: t("pool.name"),
    content: h("div", { class: "form" },
      field(t("pool.fTitle"), title),
      multi.countField,
      fieldset(t("pool.fQuestions"), h("div", { class: "pool-checks" },
        ORDER.map(q => h("label", { class: "check" }, checks[q], h("span", null, t(`pool.q.${q}`))))
      )),
      dueField,
      h("div", { class: "field" },
        h("label", { class: "check" }, tvCheck, h("span", null, t("tv.option"))),
        h("p", { class: "field-hint" }, t("tv.optionHint"))
      ),
      error
    ),
    actions: [
      button(t("cancel"), { variant: "ghost", onclick: () => sheet.close() }),
      createBtn
    ]
  });

  async function submit() {
    const questions = ORDER.filter(q => checks[q].checked);
    if (!questions.length) { error.textContent = t("pool.atLeastOne"); return; }
    if (checks.date.checked && !due.value) { error.textContent = t("pool.dueRequired"); due.focus(); return; }
    error.textContent = "";

    createBtn.disabled = true;
    const uuid = (crypto.randomUUID && crypto.randomUUID()) ||
      `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
    const code = 100000 + Math.floor(Math.random() * 899999);
    const jobs = [set(adminKey(uuid), code)];
    itemsFor(questions, multi.count).forEach(({ q, id }) => {
      for (let i = 0; i < QUESTIONS[q].size; i++) jobs.push(set(voteKey(uuid, id, i), 0));
      jobs.push(set(realKey(uuid, id), 0));
    });
    const res = await Promise.allSettled(jobs);
    createBtn.disabled = false;
    if (res[0].status === "rejected") { error.textContent = t("pool.saveError"); return; }

    const data = { k: "pool", t: valueOr(title), q: questions, u: uuid };
    if (checks.date.checked) data.d = due.value;
    if (multi.count > 1) data.c = multi.count;
    sheet.close(true);
    const links = [
      { label: t("tour.playLink"), url: gameLink(ROUTE, data) },
      { label: t("pool.adminLink"), url: gameLink(ROUTE, data, `&result=1&a=${code}`) }
    ];
    if (tvCheck.checked) links.push({ label: t("tv.link"), url: gameLink(ROUTE, data, "&result=1&tv=1") });
    showLinks(links, data.t);
  }
}
