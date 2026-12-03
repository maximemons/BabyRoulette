/* Baby Roulette : « déjà joué sur cet appareil » (tournoi, pronostics)
   Le détail (choix, pronostics) est gardé dans localStorage. Une fois la participation terminée,
   l’identifiant du jeu est aussi noté dans un cookie : si localStorage est vidé seul, l’appareil reste
   marqué comme ayant joué. Rien n’empêche d’ouvrir le lien sur un autre appareil ou en navigation privée :
   sans serveur ni compte, c’est le mieux qu’on puisse faire. */

const COOKIE = "br-played";
const MAX_IDS = 60;

const shortId = id => String(id).replace(/[^a-zA-Z0-9]/g, "").slice(0, 12);

function cookieIds() {
  try {
    const m = document.cookie.match(new RegExp(`(?:^|; )${COOKIE}=([^;]*)`));
    return m ? decodeURIComponent(m[1]).split(".").filter(Boolean) : [];
  } catch {
    return [];
  }
}

function cookieAdd(id) {
  try {
    const s = shortId(id);
    if (!s) return;
    const ids = cookieIds().filter(x => x !== s);
    ids.push(s);
    const value = encodeURIComponent(ids.slice(-MAX_IDS).join("."));
    const secure = location.protocol === "https:" ? "; Secure" : "";
    document.cookie = `${COOKIE}=${value}; Max-Age=${60 * 60 * 24 * 400}; Path=/; SameSite=Lax${secure}`;
  } catch { /* cookies désactivés */ }
}

// Participation enregistrée : l’objet gardé, {} si seul le cookie s’en souvient, null si jamais joué
export function loadPlayed(prefix, id) {
  try {
    const raw = localStorage.getItem(prefix + id);
    if (raw) {
      const value = JSON.parse(raw);
      if (value && typeof value === "object") return value;
    }
  } catch { /* stockage indisponible */ }
  return cookieIds().includes(shortId(id)) ? {} : null;
}

// `final` : la participation est terminée (le cookie n’est posé qu’à ce moment)
export function savePlayed(prefix, id, value, final = true) {
  try { localStorage.setItem(prefix + id, JSON.stringify(value)); } catch { /* stockage plein ou bloqué */ }
  if (final) cookieAdd(id);
}
