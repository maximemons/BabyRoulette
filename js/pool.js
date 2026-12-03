/* Baby Roulette : pronostics de naissance
   Chacun parie (sexe, date, poids, taille, cheveux) ; les réponses sont comptées par tranche
   sur countapi, comme les votes du tournoi. Après la naissance, le créateur saisit les vraies
   réponses depuis son lien à lui, et tout le monde voit qui avait vu juste.
   Données du lien : { k: "pool", t: titre, q: [questions], d: terme "AAAA-MM-JJ", u: identifiant }
   « &result=1 » : page des résultats ; « &a=<code> » en plus : saisie des vraies réponses.
   Compteurs : <u><question><tranche> (votes), <u>real<question> (vraie tranche + 1, 0 = pas encore),
   <u>admin (code du lien du créateur). */

import { t, lang } from "./i18n.js";
import {
  h, button, field, fieldset, input, valueOr, openSheet, showLinks, linkBox, toast,
  demoBanner, brokenNotice, madeWith, clearCreateFlag
} from "./ui.js";
import { readParams, gameLink } from "./share.js";
import { hit, get, set } from "./counter.js";
import { confetti } from "./effects.js";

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

function questionTitle(q, due) {
  const title = t(`pool.q.${q}`);
  return q === "date" && due ? { title, sub: `${t("pool.dueOn")} ${dueLabel(due)}` } : { title, sub: "" };
}

function loadPicks(u) {
  try { return JSON.parse(localStorage.getItem(STORE + u)) || null; } catch { return null; }
}
function savePicks(u, picks) {
  try { localStorage.setItem(STORE + u, JSON.stringify(picks)); } catch {}
}

function readConfig(params) {
  const { data, legacy, broken } = readParams(params);
  if (data && data.k === "pool" && data.u && Array.isArray(data.q)) {
    const qs = ORDER.filter(q => data.q.includes(q));
    if (qs.length) return { shared: true, title: data.t, questions: qs, due: data.d || "", uuid: String(data.u) };
  }
  if (data || legacy || broken) return { broken: true };
  return { shared: false };
}

export function mount(root, { params }) {
  const cfg = readConfig(params);
  const title = cfg.title || t("pool.title");
  document.title = title;
  if (cfg.shared && params.has("result")) return mountResults(root, cfg, title, params.get("a"));
  return mountPlay(root, cfg, title, params);
}

/* =========================================================
   Jouer
   ========================================================= */

function mountPlay(root, cfg, title, params) {
  const demo = !cfg.shared;
  const questions = demo ? ORDER : cfg.questions;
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
    const cards = questions.map(q => {
      const { title: qt, sub } = questionTitle(q, due);
      const def = QUESTIONS[q];
      return h("fieldset", { class: "pool-card" },
        h("legend", { class: "pool-q" }, qt),
        sub ? h("p", { class: "pool-sub" }, sub) : null,
        h("div", { class: "pool-chips" },
          def.labels().map((label, i) => h("label", { class: `pool-chip${def.colors ? ` pool-chip--${def.colors[i]}` : ""}` },
            h("input", { type: "radio", name: `pool-${q}`, value: i, onchange: () => { picks[q] = i; error.textContent = ""; } }),
            h("span", null, label)
          ))
        )
      );
    });
    const submitBtn = button(t("pool.submit"), { variant: "primary", onclick: submit });
    submitBtn.classList.add("btn-lg");
    stage.replaceChildren(h("p", { class: "game-help" }, t("pool.help")), ...cards, error, submitBtn);

    async function submit() {
      const missing = questions.find(q => picks[q] === undefined);
      if (missing) {
        error.textContent = t("pool.missing");
        stage.querySelector(`input[name="pool-${missing}"]`).focus();
        return;
      }
      if (demo) { showResults(picks, true); return; }
      submitBtn.disabled = true;
      try {
        await Promise.all(questions.map(q => hit(voteKey(cfg.uuid, q, picks[q]))));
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
    const view = resultsView({ cfg, questions, due, picks, demo });
    stage.replaceChildren(
      fresh ? null : h("p", { class: "notice" }, t("pool.already")),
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

function resultsView({ cfg, questions, due, picks, demo, onLoaded }) {
  const list = h("div", { class: "pool-results" });
  const head = h("div", { class: "results-head" },
    h("h2", { class: "section-title" }, t("pool.results")),
    demo ? null : button(t("tour.refresh"), { variant: "ghost", icon: "refresh", onclick: () => load() })
  );
  const status = h("p", { class: "notice", role: "status" }, demo ? t("pool.demoResults") : "…");
  const count = h("p", { class: "pool-count" });
  const score = h("p", { class: "pool-score", "aria-live": "polite" });
  const el = h("div", { class: "results-block pool-block" }, head, count, status, score, list);

  async function fetchAll() {
    if (demo) {
      const counts = {}, real = {};
      questions.forEach(q => {
        counts[q] = Array.from({ length: QUESTIONS[q].size }, () => Math.floor(Math.random() * 7));
        if (picks && picks[q] !== undefined) counts[q][picks[q]]++;
        real[q] = -1;
      });
      return { counts, real };
    }
    const jobs = [];
    questions.forEach(q => {
      for (let i = 0; i < QUESTIONS[q].size; i++) jobs.push(get(voteKey(cfg.uuid, q, i)));
      jobs.push(get(realKey(cfg.uuid, q)));
    });
    const settled = await Promise.allSettled(jobs);
    if (settled.every(s => s.status === "rejected")) throw new Error("offline");
    const values = settled.map(s => (s.status === "fulfilled" ? s.value : 0));
    const counts = {}, real = {};
    let k = 0;
    questions.forEach(q => {
      counts[q] = values.slice(k, k + QUESTIONS[q].size);
      k += QUESTIONS[q].size;
      real[q] = values[k++] - 1;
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
    const players = Math.max(0, ...questions.map(q => counts[q].reduce((a, b) => a + b, 0)));
    if (!demo) {
      status.className = "notice";
      status.textContent = players ? "" : t("pool.noVotes");
      status.hidden = players > 0;
    }
    count.textContent = `${num(players)} ${t(players > 1 ? "pool.players" : "pool.player")}`;

    list.replaceChildren(...questions.map(q => {
      const def = QUESTIONS[q];
      const labels = def.labels();
      const max = Math.max(1, ...counts[q]);
      const { title: qt, sub } = questionTitle(q, due);
      return h("div", { class: "pool-result" },
        h("h3", { class: "pool-q" }, qt),
        sub ? h("p", { class: "pool-sub" }, sub) : null,
        h("ol", { class: "ranking pool-ranking" }, labels.map((label, i) => {
          const mine = picks && picks[q] === i;
          const right = real[q] === i;
          return h("li", { class: `${mine ? "is-mine" : ""} ${right ? "is-real" : ""}`.trim() },
            h("span", { class: "ranking-name" },
              label,
              mine ? h("em", { class: "pool-tag" }, t("pool.yours")) : null,
              right ? h("em", { class: "pool-tag pool-tag--real" }, t("pool.real")) : null
            ),
            h("span", { class: "ranking-bar", "aria-hidden": "true" }, h("span", { style: { width: `${(counts[q][i] / max) * 100}%` } })),
            h("span", { class: "ranking-votes" }, num(counts[q][i]))
          );
        }))
      );
    }));

    const answered = questions.filter(q => real[q] >= 0);
    if (picks && answered.length) {
      const good = answered.filter(q => picks[q] === real[q]).length;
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

function mountResults(root, cfg, title, code) {
  const picks = loadPicks(cfg.uuid);
  const adminBox = h("div");
  let admin = null;
  const view = resultsView({
    cfg, questions: cfg.questions, due: cfg.due, picks,
    onLoaded: real => { if (admin) admin.sync(real); }
  });
  const playUrl = gameLink(ROUTE, { k: "pool", t: title, q: cfg.questions, d: cfg.due, u: cfg.uuid });

  root.append(
    h("section", { class: "game game--pool game--results" },
      h("h1", { class: "game-title" }, title),
      view.el,
      adminBox,
      h("div", { class: "results-block" }, linkBox(playUrl, { label: t("tour.playLink"), shareTitle: title }))
    )
  );

  if (code) {
    get(adminKey(cfg.uuid))
      .then(value => {
        if (String(value) !== String(code)) return;
        admin = adminForm(cfg, () => view.load());
        adminBox.replaceChildren(admin.el);
        view.load();
      })
      .catch(() => {});
  }
}

// Saisie des vraies réponses, une fois bébé né
function adminForm(cfg, reload) {
  const radios = {};
  const groups = cfg.questions.map(q => {
    const def = QUESTIONS[q];
    radios[q] = [];
    const opts = [t("pool.unknown"), ...def.labels()].map((label, i) => {
      const r = h("input", { type: "radio", name: `pool-real-${q}`, value: i - 1 });
      radios[q].push(r);
      return h("label", { class: "pool-chip" }, r, h("span", null, label));
    });
    return fieldset(t(`pool.q.${q}`), h("div", { class: "pool-chips" }, opts));
  });
  const saveBtn = button(t("pool.adminSave"), { variant: "primary", onclick: save });

  const el = h("div", { class: "results-block pool-admin" },
    h("h2", { class: "section-title" }, t("pool.adminTitle")),
    h("p", { class: "muted" }, t("pool.adminLead")),
    h("div", { class: "form" }, groups),
    saveBtn
  );

  function sync(real) {
    cfg.questions.forEach(q => {
      const idx = (real[q] ?? -1) + 1;
      if (radios[q][idx]) radios[q][idx].checked = true;
    });
  }

  async function save() {
    saveBtn.disabled = true;
    const jobs = cfg.questions.map(q => {
      const r = radios[q].find(x => x.checked);
      const value = r ? Number(r.value) + 1 : 0;
      return set(realKey(cfg.uuid, q), value);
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
  checks.date.addEventListener("change", () => { dueField.hidden = !checks.date.checked; });

  const createBtn = button(t("createLink"), { variant: "primary", onclick: submit });
  const sheet = openSheet({
    title: t("pool.name"),
    content: h("div", { class: "form" },
      field(t("pool.fTitle"), title),
      fieldset(t("pool.fQuestions"), h("div", { class: "pool-checks" },
        ORDER.map(q => h("label", { class: "check" }, checks[q], h("span", null, t(`pool.q.${q}`))))
      )),
      dueField,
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
    questions.forEach(q => {
      for (let i = 0; i < QUESTIONS[q].size; i++) jobs.push(set(voteKey(uuid, q, i), 0));
      jobs.push(set(realKey(uuid, q), 0));
    });
    const res = await Promise.allSettled(jobs);
    createBtn.disabled = false;
    if (res[0].status === "rejected") { error.textContent = t("pool.saveError"); return; }

    const data = { k: "pool", t: valueOr(title), q: questions, u: uuid };
    if (checks.date.checked) data.d = due.value;
    sheet.close(true);
    showLinks([
      { label: t("tour.playLink"), url: gameLink(ROUTE, data) },
      { label: t("pool.adminLink"), url: gameLink(ROUTE, data, `&result=1&a=${code}`) }
    ], data.t);
  }
}
