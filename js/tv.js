/* Baby Roulette : diffusion sur grand écran (tournoi, pronostics)
   « &tv=1 » sur un lien de résultats : en-tête et pied de page masqués, textes en grand,
   actualisation automatique, écran gardé allumé (Wake Lock) et bouton plein écran. */

import { t, lang } from "./i18n.js";
import { h, button, svg } from "./ui.js";

export const TV_EVERY = 15 * 1000;

const TV_ICON = '<svg viewBox="0 0 24 24"><rect x="3" y="4.5" width="18" height="12" rx="2"/><path d="M8 20h8M12 16.5V20"/></svg>';

export const isTv = params => params.get("tv") === "1";

// Adresse de la page actuelle avec ou sans « &tv=1 »
function hashWith(tv) {
  const raw = location.hash.replace(/&tv=1/g, "");
  return tv ? `${raw}&tv=1` : raw;
}

// Bouton « Diffuser sur grand écran » des pages de résultats
export function tvButton() {
  return h("a", { class: "btn btn-ghost tv-open", href: hashWith(true) }, svg(TV_ICON), h("span", null, t("tv.open")));
}

// Passe la page en mode grand écran ; refresh() est appelée toutes les TV_EVERY ms
export function startTv(section, refresh) {
  document.body.classList.add("is-tv");
  const stamp = h("span", { class: "tv-stamp" });
  const fsBtn = button(t("tv.fullscreen"), { variant: "ghost", onclick: toggleFullscreen });
  if (!document.fullscreenEnabled) fsBtn.hidden = true;

  section.prepend(h("div", { class: "tv-bar" },
    h("span", { class: "tv-live" }, h("i", { "aria-hidden": "true" }), t("tv.live")),
    stamp,
    h("span", { class: "tv-tools" },
      fsBtn,
      h("a", { class: "btn btn-ghost", href: hashWith(false) }, t("tv.exit"))
    )
  ));

  const timer = setInterval(refresh, TV_EVERY);

  // Écran gardé allumé ; le verrou saute quand l’onglet est masqué, on le reprend au retour
  let lock = null;
  async function keepAwake() {
    try { if ("wakeLock" in navigator && document.visibilityState === "visible") lock = await navigator.wakeLock.request("screen"); } catch { lock = null; }
  }
  const onVisible = () => { if (document.visibilityState === "visible") { keepAwake(); refresh(); } };
  document.addEventListener("visibilitychange", onVisible);
  keepAwake();

  function toggleFullscreen() {
    if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {});
    else document.documentElement.requestFullscreen?.().catch(() => {});
  }

  return {
    mark() {
      stamp.textContent = `${t("tv.updated")} ${new Date().toLocaleTimeString(lang(), { hour: "2-digit", minute: "2-digit", second: "2-digit" })}`;
    },
    stop() {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
      document.body.classList.remove("is-tv");
      try { lock && lock.release(); } catch {}
      if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {});
    }
  };
}
