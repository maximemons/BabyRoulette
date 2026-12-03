/* Baby Roulette : « Mes liens », les jeux créés sur cet appareil (voir store.js) */

import { t, lang } from "./i18n.js";
import { h, button, linkBox, openSheet, toast } from "./ui.js";
import { list, subscribe, remove, exportText, importText, storageAvailable, init } from "./store.js";

// Nom du jeu d’après sa route
const GAME_KEYS = {
  "gender-reveal": "slot.name",
  "scratch-reveal": "scratch.name",
  "egg-reveal": "egg.name",
  "memory-reveal": "memory.name",
  "name-reveal": "wordle.name",
  "word-search": "words.name",
  "blur-reveal": "blur.name",
  "name-tournament": "tour.name",
  "baby-pool": "pool.name",
  "cup-reveal": "cups.name",
  "wheel-reveal": "wheel.name",
  "anagram-reveal": "anagram.name",
  "wheel-name": "wheelname.name",
  "bottle-reveal": "bottle.name",
  "advice-wall": "advice.name",
  "announce": "ann.name",
  "birth-card": "bc.name"
};

// Mur de conseils : le lien du créateur sert à retirer des conseils, pas à saisir des réponses
const roleLabel = (route, role) => (route === "advice-wall" && role === "admin" ? "links.roleModerate" : ROLE_KEYS[role] || "links.rolePlay");

const ROLE_KEYS = { play: "links.rolePlay", results: "links.roleResults", admin: "links.roleAdmin", tv: "links.roleTv" };

export function mount(root) {
  document.title = `${t("links.page")} · Baby Roulette`;

  const listEl = h("div", { class: "my-links" });
  const fileInput = h("input", { type: "file", accept: "application/json,.json", class: "sr-only", tabindex: "-1", onchange: onImport });

  root.append(
    h("section", { class: "panel my-links-panel" },
      h("h1", { class: "page-title" }, t("links.page")),
      h("p", { class: "muted" }, t("links.lead")),
      storageAvailable() ? null : h("p", { class: "notice notice--error", role: "alert" }, t("links.noStorage")),
      h("div", { class: "my-links-tools" },
        button(t("links.export"), { variant: "ghost", onclick: onExport }),
        button(t("links.import"), { variant: "ghost", onclick: () => fileInput.click() }),
        fileInput
      ),
      h("p", { class: "field-hint" }, t("links.backupHint")),
      listEl
    )
  );

  paint();
  init().then(paint);
  const unsubscribe = subscribe(paint);

  function paint() {
    const items = list();
    if (!items.length) {
      listEl.replaceChildren(
        h("div", { class: "my-links-empty" },
          h("p", null, t("links.empty")),
          h("a", { class: "btn btn-primary", href: "#/" }, t("links.browse"))
        )
      );
      return;
    }
    const fmt = new Intl.DateTimeFormat(lang(), { dateStyle: "medium", timeStyle: "short" });
    listEl.replaceChildren(...items.map(item => {
      const game = t(GAME_KEYS[item.route] || "links.unknownGame");
      return h("article", { class: "my-link" },
        h("header", { class: "my-link-head" },
          h("div", null,
            h("p", { class: "my-link-game" }, game),
            h("h2", { class: "my-link-title" }, item.title || game),
            h("p", { class: "my-link-date" }, fmt.format(new Date(item.created)))
          ),
          h("button", { class: "link-btn my-link-delete", type: "button", onclick: () => confirmDelete(item) }, t("links.delete"))
        ),
        item.links.map(l => linkBox(l.url, { label: t(roleLabel(item.route, l.role)), shareTitle: item.title }))
      );
    }));
  }

  function confirmDelete(item) {
    const sheet = openSheet({
      title: t("links.deleteTitle"),
      content: h("p", { class: "sheet-lead" }, t("links.deleteLead")),
      actions: [
        button(t("cancel"), { variant: "ghost", onclick: () => sheet.close() }),
        button(t("links.delete"), {
          variant: "primary",
          onclick: async () => {
            sheet.close(true);
            await remove(item.id);
            paint();
            toast(t("links.deleted"));
          }
        })
      ]
    });
  }

  function onExport() {
    const blob = new Blob([exportText()], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = h("a", { href: url, download: `baby-roulette-${new Date().toISOString().slice(0, 10)}.json` });
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  async function onImport() {
    const file = fileInput.files && fileInput.files[0];
    fileInput.value = "";
    if (!file) return;
    try {
      if (file.size > 2_000_000) throw new Error("too big");
      const added = await importText(await file.text());
      paint();
      toast(`${t("links.imported")} ${added}`);
    } catch {
      toast(t("links.importError"));
    }
  }

  return unsubscribe;
}
