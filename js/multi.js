/* Baby Roulette : jumeaux, triplés… (plusieurs bébés dans un même lien)
   Un jeu « à plusieurs bébés » se joue en manches : une par bébé. À la fin d’une manche, le message
   choisi par le créateur (`y` dans le lien) s’affiche, puis le jeu du bébé suivant apparaît en dessous.
   À la fin de la dernière manche, un récapitulatif reprend tous les bébés.
   Dans le lien : une valeur seule pour un bébé (liens identiques à la première version), un tableau sinon. */

import { t, lang, NAMES } from "./i18n.js";
import {
  h, button, field, input, valueOr, openSheet, reducedMotion,
  demoBanner, brokenNotice, madeWith, clearCreateFlag
} from "./ui.js";
import { confetti } from "./effects.js";

export const MAX_BABIES = 6;

export const babyLabel = i => `${t("multi.baby")} ${i + 1}`;

// Valeur lue dans un lien : seule (un bébé) ou en tableau (plusieurs)
export function asList(value, max = MAX_BABIES) {
  const list = (Array.isArray(value) ? value : [value]).filter(v => v != null && v !== "");
  return list.slice(0, max);
}

// Valeur écrite dans un lien
export const packList = list => (list.length === 1 ? list[0] : list);

/* ---------------------------------------------------- Formulaire de création */

// Choix du nombre de bébés + message affiché entre deux manches (masqué pour un seul bébé)
export function multiFields(onCount) {
  let count = 1;
  const between = input({ placeholder: t("multi.betweenPh"), maxlength: 120 });
  const betweenField = field(t("multi.fBetween"), between, { hint: t("multi.fBetweenHint") });
  betweenField.hidden = true;

  const select = h("select", { class: "select" },
    Array.from({ length: MAX_BABIES }, (_, i) => h("option", { value: String(i + 1) }, t(`multi.count${i + 1}`)))
  );
  select.addEventListener("change", () => {
    count = Number(select.value) || 1;
    betweenField.hidden = count === 1;
    if (onCount) onCount(count);
  });

  return {
    countField: field(t("multi.fCount"), select),
    betweenField,
    get count() { return count; },
    // Champs à ajouter aux données du lien
    extra: () => (count > 1 ? { y: valueOr(between) } : {})
  };
}

// Un champ « Prénom » par bébé, avec un contrôle propre à chaque jeu (check renvoie un message d’erreur ou "")
export function namesBlock({ check, maxlength = 20, onInput }) {
  const wrap = h("div", { class: "names-block" });
  let rows = [];

  function setCount(n) {
    const old = rows.map(r => r.input.value);
    rows = Array.from({ length: n }, (_, i) => {
      const el = input({ maxlength, autocapitalize: "words", required: true, value: old[i] || "" });
      const err = h("p", { class: "field-error", role: "alert" });
      const f = field(n > 1 ? `${t("wordle.fName")} · ${babyLabel(i)}` : t("wordle.fName"), el);
      f.append(err);
      const row = { input: el, err, field: f };
      el.addEventListener("input", () => {
        if (err.textContent) validateOne(row);
        if (onInput) onInput();
      });
      return row;
    });
    wrap.replaceChildren(...rows.map(r => r.field));
  }

  function validateOne(row) {
    const msg = check(row.input.value);
    row.err.textContent = msg;
    row.input.setAttribute("aria-invalid", msg ? "true" : "false");
    return !msg;
  }

  function validate() {
    let bad = null;
    rows.forEach(r => { if (!validateOne(r) && !bad) bad = r; });
    if (bad) bad.input.focus();
    return !bad;
  }

  setCount(1);
  return { el: wrap, setCount, validate, values: () => rows.map(r => r.input.value.trim()) };
}

/* ---------------------------------------------------- Manches */

/* Enchaîne les manches dans `stage`. play(i, host, done) dessine la manche i dans host et appelle done()
   quand elle est finie ; elle peut renvoyer une fonction de nettoyage. `start` : première manche à jouer. */
export function runRounds(stage, { count, between, play, recap, start = 0 }) {
  const cleanups = [];
  const timers = [];
  let alive = true;
  const smooth = () => (reducedMotion() ? "auto" : "smooth");

  function begin(i) {
    if (!alive) return;
    const host = h("div", { class: `round${count > 1 ? " is-multi" : ""}`, "data-round": i });
    if (count > 1) {
      host.append(h("p", { class: "round-label" }, babyLabel(i), h("small", null, ` / ${count}`)));
    }
    stage.append(host);
    if (i > start) host.scrollIntoView({ behavior: smooth(), block: "start" });

    let finished = false;
    const done = () => {
      if (finished || !alive) return;
      finished = true;
      if (i + 1 < count) {
        const card = h("div", { class: "round-between", role: "status" },
          h("span", { class: "round-between-icon", "aria-hidden": "true" }, "👶".repeat(Math.min(count, 4))),
          h("p", null, between || t("multi.betweenPh"))
        );
        stage.append(card);
        card.scrollIntoView({ behavior: smooth(), block: "center" });
        timers.push(setTimeout(() => begin(i + 1), reducedMotion() ? 400 : 2000));
      } else if (count > 1 && recap) {
        const el = recap();
        if (el) {
          stage.append(el);
          el.scrollIntoView({ behavior: smooth(), block: "center" });
        }
      }
    };
    const c = play(i, host, done);
    if (typeof c === "function") cleanups.push(c);
  }

  begin(Math.min(start, count - 1));
  return () => {
    alive = false;
    timers.forEach(clearTimeout);
    cleanups.forEach(f => f());
  };
}

// Récapitulatif de fin : un message et la liste des bébés
export function recapCard({ title, items, colors }) {
  const el = h("div", { class: "recap", role: "status" },
    h("p", { class: "recap-title" }, title),
    h("ul", { class: "recap-list" }, items.map(it =>
      h("li", { class: it.cls || "" },
        h("span", { class: "recap-label" }, it.label),
        h("span", { class: "recap-value" }, it.value)
      )
    ))
  );
  setTimeout(() => confetti(colors ? { colors } : undefined), 250);
  return el;
}

/* ---------------------------------------------------- Fenêtres de fin (jeux du prénom) */

// Fenêtre qui révèle un prénom. Avec plusieurs bébés, un bouton mène au suivant ; la fermer aussi.
export function revealSheet({ title, name, onDone, more, last }) {
  let fired = false;
  const fire = () => { if (!fired) { fired = true; if (onDone) onDone(); } };
  const sheet = openSheet({
    title,
    tone: "success",
    content: h("p", { class: "reveal-name" }, name),
    onClose: fire,
    actions: more ? [button(t(last ? "continue" : "multi.next"), { variant: "primary", onclick: () => { sheet.close(true); fire(); } })] : []
  });
  return sheet;
}

// Échec (Motus, prénom flou) : message d’échec, puis révélation quand même si le créateur l’a prévue
export function failSheet({ fail, anyway, name, onDone, more, last }) {
  let fired = false;
  const fire = () => { if (!fired) { fired = true; if (onDone) onDone(); } };
  const actions = [];
  if (anyway) {
    actions.push(button(t("continue"), {
      variant: "primary",
      onclick: () => {
        sheet.close(true);
        confetti();
        revealSheet({ title: anyway, name, onDone: fire, more, last });
      }
    }));
  } else if (more) {
    actions.push(button(t(last ? "continue" : "multi.next"), { variant: "primary", onclick: () => { sheet.close(true); fire(); } }));
  }
  const sheet = openSheet({ title: fail, content: null, onClose: fire, actions });
  return sheet;
}

/* ---------------------------------------------------- Coquille commune aux jeux du prénom */

// Message de réussite d’une manche : avec plusieurs bébés, celui par défaut ; le message du créateur va au récapitulatif
export function nameSuccess(cfg, name, total) {
  return total > 1 || !cfg.success ? t("wordle.fSuccessPh") + name : cfg.success;
}

/* mountNames : titre, manches (une par prénom), récapitulatif, bandeau de démo.
   play(host, ctx) dessine une manche ; ctx = { name, index, total, more, last, demo, cfg, done, creator } */
export function mountNames(root, { params, cfg, route, cls, titleKey, helpKey, creator, play }) {
  const demo = !cfg.shared;
  const list = NAMES[lang()] || NAMES.en;
  const names = demo ? [list[Math.floor(Math.random() * list.length)]] : cfg.names;
  const title = cfg.title || t(titleKey);
  document.title = title;
  const total = names.length;

  const stage = h("div", { class: "rounds" });
  root.append(
    h("section", { class: `game game--${cls}` },
      cfg.broken ? brokenNotice() : null,
      h("h1", { class: "game-title" }, title),
      helpKey ? h("p", { class: "game-help" }, t(helpKey)) : null,
      stage,
      demo ? demoBanner(creator) : madeWith()
    )
  );

  if (demo && params.has("create")) {
    clearCreateFlag(route);
    creator();
  }

  return runRounds(stage, {
    count: total,
    between: cfg.between,
    play: (i, host, done) => play(host, {
      name: names[i], index: i, total, more: total > 1, last: i === total - 1, demo, cfg, done, creator
    }),
    recap: () => recapCard({
      title: cfg.success || t("multi.successPh"),
      items: names.map((n, i) => ({ label: babyLabel(i), value: n }))
    })
  });
}

// Fin de partie en démo (jeux du prénom)
export function demoEndSheet(creator, title) {
  const sheet = openSheet({
    title: title || t("wordle.demoEndTitle"),
    content: h("p", { class: "sheet-lead" }, t("wordle.demoEndText")),
    actions: [
      button(t("cancel"), { variant: "ghost", onclick: () => sheet.close() }),
      button(t("createYours"), { variant: "primary", icon: "plus", onclick: () => { sheet.close(true); creator(); } })
    ]
  });
}
