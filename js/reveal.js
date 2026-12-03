/* Baby Roulette : morceaux communs aux jeux de révélation du genre
   (bandit manchot, carte à gratter, œuf, Memory, bonneteau, roulette)
   Données du lien : { k: <jeu>, g: 1 garçon | 2 fille (ou un tableau : jumeaux, triplés…), t: titre,
                       b: symbole garçon, f: symbole fille, s: message de réussite,
                       x: message d’échec (bandit manchot, bonneteau), y: message entre deux bébés,
                       p: palette de couleurs (absente = bleu et rose) } */

import { t } from "./i18n.js";
import {
  h, button, field, fieldset, input, valueOr, openSheet, showLinks, firstGrapheme,
  demoBanner, brokenNotice, madeWith, clearCreateFlag
} from "./ui.js";
import { readParams, gameLink } from "./share.js";
import { asList, packList, multiFields, runRounds, recapCard, babyLabel } from "./multi.js";

/* ---------------------------------------------------- Palettes */

// Couleurs des confettis ; les teintes de l’interface sont dans style.css ([data-palette])
export const PALETTES = {
  classic: { boy: ["#4E9BFF", "#9CC8FF", "#FFC94A", "#FFFFFF"], girl: ["#FF6F9F", "#FFB3CB", "#FFC94A", "#FFFFFF"] },
  sage: { boy: ["#6E9E7E", "#A9C9B2", "#F3E3C3", "#FFFFFF"], girl: ["#D9825B", "#EDB497", "#F3E3C3", "#FFFFFF"] },
  sun: { boy: ["#E2A72E", "#F3D27C", "#FFFFFF", "#C9B6EE"], girl: ["#9C7FDB", "#C9B6EE", "#F3D27C", "#FFFFFF"] },
  sea: { boy: ["#2FB3A0", "#8FDCCF", "#FFFFFF", "#FFD1BE"], girl: ["#FF8E6E", "#FFC2AD", "#8FDCCF", "#FFFFFF"] }
};
const PALETTE_IDS = Object.keys(PALETTES);
export const paletteOf = id => (PALETTES[id] ? id : "classic");

// Compatibilité : couleurs bleu / rose
export const BOY_COLORS = PALETTES.classic.boy;
export const GIRL_COLORS = PALETTES.classic.girl;

/* ---------------------------------------------------- Lecture du lien */

export function fromGenderData(data) {
  const babies = asList(data.g).map(g => Number(g) !== 2);       // true = garçon
  return {
    shared: true,
    babies: babies.length ? babies : [true],
    title: data.t, boy: data.b, girl: data.f,
    success: data.s, fail: data.x, between: data.y,
    palette: paletteOf(data.p)
  };
}

export function readGenderConfig(params, kind) {
  const { data, legacy, broken } = readParams(params);
  if (data && data.k === kind) return fromGenderData(data);
  if (data || legacy || broken) return { broken: true };
  return { shared: false };
}

// Valeurs affichées : celles du lien, ou à défaut celles par défaut de la langue
export function genderSetup(cfg, titleKey) {
  const boy = cfg.boy || t("slot.boySymbol");
  const girl = cfg.girl || t("slot.girlSymbol");
  const list = cfg.shared ? cfg.babies : [true];
  const multi = list.length > 1;
  const palette = paletteOf(cfg.palette);
  const pal = PALETTES[palette];
  const babies = list.map(male => ({
    male,
    answer: male ? boy : girl,
    wrong: male ? girl : boy,
    colors: male ? pal.boy : pal.girl,
    // Avec plusieurs bébés, chaque manche annonce son bébé ; le message du créateur va au récapitulatif
    message: multi || !cfg.success ? t(male ? "slot.fSuccessPhBoy" : "slot.fSuccessPhGirl") : cfg.success
  }));
  return {
    demo: !cfg.shared,
    boy, girl, babies, multi, palette,
    // Raccourcis pour un seul bébé
    male: babies[0].male, answer: babies[0].answer, colors: babies[0].colors,
    title: cfg.title || t(titleKey),
    success: cfg.success || (multi ? t("multi.successPh") : babies[0].message),
    fail: cfg.fail,
    between: cfg.between
  };
}

/* ---------------------------------------------------- Coquille commune */

/* Titre, manches (une par bébé), récapitulatif, bandeau de démo.
   play(host, g, baby, done, i) dessine une manche et appelle done() à la fin. */
export function mountGender(root, { params, route, kind, nameKey, titleKey, helpKey, cls, withFail, read, play }) {
  const cfg = read ? read(params) : readGenderConfig(params, kind);
  const g = genderSetup(cfg, titleKey);
  document.title = g.title;
  const creator = () => openGenderCreator({ route, kind, nameKey, titleKey, withFail });

  const stage = h("div", { class: "rounds" });
  root.append(
    h("section", { class: `game game--${cls}`, "data-palette": g.palette },
      cfg.broken ? brokenNotice() : null,
      h("h1", { class: "game-title" }, g.title),
      helpKey ? h("p", { class: "game-help" }, t(helpKey)) : null,
      stage,
      g.demo ? demoBanner(creator) : madeWith()
    )
  );

  if (g.demo && params.has("create")) {
    clearCreateFlag(route);
    creator();
  }

  return runRounds(stage, {
    count: g.babies.length,
    between: g.between,
    play: (i, host, done) => {
      if (!g.demo) host.dataset.answer = g.babies[i].male ? "boy" : "girl";
      return play(host, g, g.babies[i], done, i);
    },
    recap: () => recapCard({
      title: g.success,
      items: g.babies.map((b, i) => ({ label: babyLabel(i), value: b.answer, cls: b.male ? "is-boy" : "is-girl" })),
      colors: [...new Set(g.babies.flatMap(b => b.colors))]
    })
  });
}

/* ---------------------------------------------------- Création */

export function palettePicker(name) {
  let value = "classic";
  const el = h("div", { class: "palettes" },
    PALETTE_IDS.map(id => h("label", { class: "palette-opt", "data-palette": id },
      h("input", { type: "radio", name, value: id, checked: id === "classic", onchange: () => { value = id; } }),
      h("span", null,
        h("i", { class: "palette-dot palette-dot--boy", "aria-hidden": "true" }),
        h("i", { class: "palette-dot palette-dot--girl", "aria-hidden": "true" }),
        t(`palette.${id}`)
      )
    ))
  );
  return { el, get value() { return value; } };
}

// Formulaire : titre, nombre de bébés, genre de chacun, symboles, couleurs, messages
export function openGenderCreator({ route, kind, nameKey, titleKey, withFail }) {
  let genders = [1];

  const title = input({ placeholder: t(titleKey), maxlength: 60 });
  const boyIn = input({ class: "emoji-input", placeholder: t("slot.boySymbol"), maxlength: 16 });
  const girlIn = input({ class: "emoji-input", placeholder: t("slot.girlSymbol"), maxlength: 16 });
  const success = input({ placeholder: t("slot.fSuccessPhBoy"), maxlength: 120 });
  const fail = withFail ? input({ placeholder: t(withFail), maxlength: 120 }) : null;
  const error = h("p", { class: "field-error", role: "alert" });
  const uid = `${kind}-${Date.now()}`;

  const gendersBox = h("div", { class: "genders" });
  const multi = multiFields(count => {
    genders = Array.from({ length: count }, (_, i) => genders[i] || 1);
    paintGenders();
  });
  const palette = palettePicker(`${uid}-palette`);

  function successPh() {
    success.placeholder = genders.length > 1
      ? t("multi.successPh")
      : t(genders[0] === 1 ? "slot.fSuccessPhBoy" : "slot.fSuccessPhGirl");
  }

  function paintGenders() {
    const many = genders.length > 1;
    gendersBox.replaceChildren(...genders.map((value, i) => h("div", { class: "gender-row" },
      many ? h("span", { class: "gender-row-label" }, babyLabel(i)) : null,
      h("div", { class: "segmented" },
        [[1, t("slot.boy"), "blue"], [2, t("slot.girl"), "pink"]].map(([g, label, color]) =>
          h("label", { class: `segmented-opt segmented-opt--${color}` },
            h("input", {
              type: "radio", name: `${uid}-g${i}`, value: g, checked: g === value,
              onchange: () => { genders[i] = g; successPh(); }
            }),
            h("span", null, label)
          )
        )
      )
    )));
    successPh();
  }
  paintGenders();

  const symbols = h("div", { class: "emoji-pair" },
    h("label", { class: "emoji-field" }, boyIn, h("span", null, t("slot.boy"))),
    h("label", { class: "emoji-field" }, girlIn, h("span", null, t("slot.girl")))
  );

  const sheet = openSheet({
    title: t(nameKey),
    content: h("div", { class: "form" },
      field(t("slot.fTitle"), title),
      multi.countField,
      fieldset(t("slot.fGender"), gendersBox),
      fieldset(t("slot.fSymbols"), symbols),
      fieldset(t("palette.f"), palette.el),
      field(t("slot.fSuccess"), success),
      fail ? field(t("slot.fFail"), fail) : null,
      multi.betweenField,
      error
    ),
    actions: [
      button(t("cancel"), { variant: "ghost", onclick: () => sheet.close() }),
      button(t("createLink"), { variant: "primary", onclick: submit })
    ]
  });

  function submit() {
    const b = firstGrapheme(boyIn.value) || t("slot.boySymbol");
    const f = firstGrapheme(girlIn.value) || t("slot.girlSymbol");
    if (b === f) {
      error.textContent = t("slot.sameSymbols");
      girlIn.focus();
      return;
    }
    const data = { k: kind, g: packList(genders), t: valueOr(title), b, f, s: valueOr(success) };
    if (fail) data.x = valueOr(fail);
    Object.assign(data, multi.extra());
    if (palette.value !== "classic") data.p = palette.value;
    sheet.close(true);
    showLinks([{ url: gameLink(route, data) }], data.t);
  }
}
