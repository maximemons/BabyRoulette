/* Baby Roulette : morceaux communs aux jeux de révélation du sexe (carte à gratter, œuf surprise)
   Données du lien : { k: <jeu>, g: 1 garçon | 2 fille, t: titre, b: symbole garçon, f: symbole fille,
                       s: message de réussite } */

import { t } from "./i18n.js";
import { h, button, field, fieldset, input, valueOr, openSheet, showLinks, firstGrapheme } from "./ui.js";
import { readParams, gameLink } from "./share.js";

export const BOY_COLORS = ["#4E9BFF", "#9CC8FF", "#FFC94A", "#FFFFFF"];
export const GIRL_COLORS = ["#FF6F9F", "#FFB3CB", "#FFC94A", "#FFFFFF"];

export function readGenderConfig(params, kind) {
  const { data, legacy, broken } = readParams(params);
  if (data && data.k === kind) {
    return { shared: true, male: data.g !== 2, title: data.t, boy: data.b, girl: data.f, success: data.s };
  }
  if (data || legacy || broken) return { broken: true };
  return { shared: false };
}

// Valeurs affichées : celles du lien, ou à défaut celles par défaut de la langue
export function genderSetup(cfg, titleKey) {
  const boy = cfg.boy || t("slot.boySymbol");
  const girl = cfg.girl || t("slot.girlSymbol");
  const male = cfg.shared ? cfg.male : true;
  return {
    demo: !cfg.shared,
    male,
    boy,
    girl,
    answer: male ? boy : girl,
    title: cfg.title || t(titleKey),
    success: cfg.success || t(male ? "slot.fSuccessPhBoy" : "slot.fSuccessPhGirl"),
    colors: male ? BOY_COLORS : GIRL_COLORS
  };
}

// Formulaire : titre, sexe, symboles, message de réussite
export function openGenderCreator({ route, kind, nameKey, titleKey }) {
  let gender = 1;

  const title = input({ placeholder: t(titleKey), maxlength: 60 });
  const boyIn = input({ class: "emoji-input", placeholder: t("slot.boySymbol"), maxlength: 16 });
  const girlIn = input({ class: "emoji-input", placeholder: t("slot.girlSymbol"), maxlength: 16 });
  const success = input({ placeholder: t("slot.fSuccessPhBoy"), maxlength: 120 });
  const error = h("p", { class: "field-error", role: "alert" });

  const genders = h("div", { class: "segmented" },
    [[1, t("slot.boy"), "blue"], [2, t("slot.girl"), "pink"]].map(([g, label, color]) =>
      h("label", { class: `segmented-opt segmented-opt--${color}` },
        h("input", {
          type: "radio", name: `${kind}-gender`, value: g, checked: g === 1,
          onchange: () => {
            gender = g;
            success.placeholder = t(g === 1 ? "slot.fSuccessPhBoy" : "slot.fSuccessPhGirl");
          }
        }),
        h("span", null, label)
      )
    )
  );

  const symbols = h("div", { class: "emoji-pair" },
    h("label", { class: "emoji-field" }, boyIn, h("span", null, t("slot.boy"))),
    h("label", { class: "emoji-field" }, girlIn, h("span", null, t("slot.girl")))
  );

  const sheet = openSheet({
    title: t(nameKey),
    content: h("div", { class: "form" },
      field(t("slot.fTitle"), title),
      fieldset(t("slot.fGender"), genders),
      fieldset(t("slot.fSymbols"), symbols),
      field(t("slot.fSuccess"), success),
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
    const data = { k: kind, g: gender, t: valueOr(title), b, f, s: valueOr(success) };
    sheet.close(true);
    showLinks([{ url: gameLink(route, data) }], data.t);
  }
}
