// Habillage visuel commun : couleurs des clubs, en-têtes « héros » avec logo, médailles et badges.
// Les logos viennent des fiches (profiles.js) : affichés seulement si leurs droits sont vérifiés.
import {logoImg} from './profiles.js';

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));

// Couleur principale relevée sur le logo de chaque club (lisible sur fond clair).
export const CLUB_COLORS = {CA: '#d71920', CSS: '#1f1f1f', CSHS: '#b8902a', DSG: '#2e3a87', ESG: '#0f8a43', ESR: '#2f4fa2', ESS: '#c8102e', JSK: '#1f7a3d', JSM: '#0c2a4a', SN: '#e06a1b', USA: '#2f5a2f', USM: '#1d2fd6'};
export const clubColor = code => CLUB_COLORS[code] ?? '#0a1530';

// Logo dans un cercle blanc, ou code de l'équipe sur la couleur du club si aucun logo n'est publié.
export const crest = (code, size = '') => {
  const img = logoImg(code, 'crest-img');
  return `<span class="crest ${size}${img ? '' : ' mono'}" style="--club:${clubColor(code)}" title="${esc(code)}">${img || esc(code)}</span>`;
};

// En-tête d'écran : logo, titre, sous-titre, badges (déjà échappés par l'appelant) et chiffres clés.
// Couleur de contraste pour l'adversaire / les points encaissés : rouge, sauf si le club est déjà rouge (alors gris foncé).
const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
export function against(code, base = '#e8203a', alt = '#4b5563') {
  const a = rgb(clubColor(code)), b = rgb(base);
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) < 110 ? alt : base;
}
export function hero({code, kicker = '', title, sub = '', badges = [], stats = []}) {
  return `<section class="hero-card" style="--club:${clubColor(code)}">${crest(code, 'xl')}<div class="hero-main">` +
    (kicker ? `<p class="hero-kicker">${esc(kicker)}</p>` : '') + `<h2>${esc(title)}</h2>` + (sub ? `<p class="hero-sub">${esc(sub)}</p>` : '') +
    (badges.length ? `<div class="hero-badges">${badges.map(b => `<span class="hero-badge">${b}</span>`).join('')}</div>` : '') + '</div>' +
    (stats.length ? `<div class="hero-stats">${stats.map(([v, l]) => `<div><strong>${esc(v)}</strong><span>${esc(l)}</span></div>`).join('')}</div>` : '') + '</section>';
}

// Rang avec médaille pour le podium.
export const medal = i => i < 3 ? `<span class="medal m${i + 1}" aria-label="${i + 1}">${['🥇', '🥈', '🥉'][i]}</span>` : `<span class="rk">${i + 1}</span>`;
