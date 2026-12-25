// Publicité de l'espace public : chargée seulement pour un visiteur non connecté, et seulement si
// l'administrateur a configuré une régie (AdSense : AD_CLIENT et identifiants d'emplacement sur Vercel).
// Trois emplacements au plus par page, jamais dans un tableau de stats, jamais dans l'espace pro.
// La fenêtre de consentement (visiteurs d'Europe et du Royaume-Uni) est celle de Google
// (« Confidentialité et messages », à activer dans le compte AdSense) : elle s'affiche avec le script.
import {L} from './i18n.js';

export const AD_SLOTS = ['top', 'feed', 'standings'];
let cfg = null, enabled = false, requested = false;

export function adsConfig(site, level) {
  const c = site?.ads;
  cfg = c && /^ca-pub-\d{10,20}$/.test(String(c.client ?? '')) ? c : null;
  enabled = level === 'public' && !!cfg;
  return enabled;
}
export const adsEnabled = () => enabled;

// Emplacement prêt à recevoir une annonce, avec la mention « Publicité » dans la langue courante.
export function adSlot(name) {
  const slot = enabled && AD_SLOTS.includes(name) ? String(cfg.slots?.[name] ?? '') : '';
  if (!/^\d{6,20}$/.test(slot)) return '';
  return '<div class="ad-slot ad-' + name + '"><span class="ad-label">' + L({fr: 'Publicité', ar: 'إعلان', en: 'Advertisement'}) + '</span>' +
    '<ins class="adsbygoogle" style="display:block" data-ad-client="' + cfg.client + '" data-ad-slot="' + slot + '" data-ad-format="auto" data-full-width-responsive="true"></ins></div>';
}

// Après chaque affichage : charge le script une fois, puis remplit les nouveaux emplacements.
export function fillAds(doc = document) {
  if (!enabled) return 0;
  const fresh = [...doc.querySelectorAll('ins.adsbygoogle:not([data-adsbygoogle-status]):not([data-requested])')];
  if (!fresh.length) return 0;
  if (!requested) {
    requested = true;
    const s = doc.createElement('script');
    s.async = true; s.crossOrigin = 'anonymous';
    s.src = 'https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=' + encodeURIComponent(cfg.client);
    doc.head.appendChild(s);
  }
  for (const ins of fresh) { ins.dataset.requested = '1'; try { (window.adsbygoogle = window.adsbygoogle || []).push({}); } catch {} }
  return fresh.length;
}

// Mesure d'audience sans cookie (Vercel Web Analytics), si activée sur le projet Vercel.
export function loadAnalytics(site, doc = document) {
  if (!site?.analytics || doc.getElementById('va-script')) return false;
  window.va = window.va || function () { (window.vaq = window.vaq || []).push(arguments); };
  const s = doc.createElement('script');
  s.id = 'va-script'; s.defer = true; s.src = '/_vercel/insights/script.js';
  // Le site change d'écran sans recharger la page : on compte chaque écran nous-mêmes (trackView).
  s.dataset.disableAutoTrack = '1';
  doc.head.appendChild(s);
  measuring = true; if (screen) window.va('pageview', {path: screen});
  trackVia();
  return true;
}

// Liens courts des réseaux (/ig, /fb, /tt, /pronos, /fans dans vercel.json) et invitations aux mini-ligues : l'arrivée est comptée sous « /via/… »,
// puis la marque est retirée de l'adresse pour ne pas être recopiée dans un partage.
const VIA = ['instagram', 'facebook', 'tiktok', 'pronos', 'fans', 'ligue'];
function trackVia() {
  if (typeof location === 'undefined') return;
  const q = new URLSearchParams(location.search), via = q.get('via');
  if (via === null) return;
  if (VIA.includes(via)) window.va('pageview', {path: '/via/' + via});
  q.delete('via');
  try { history.replaceState(history.state, '', location.pathname + (q.size ? '?' + q : '') + location.hash); } catch {}
}

// Écran affiché, compté une fois par changement : rubrique et article seulement, jamais les filtres ni l'identifiant du visiteur.
const SCREENS = {home: '/', game: '/matchs', fans: '/fans', standings: '/classement', leader: '/stats', stats: '/stats/tableau', player: '/joueurs', team: '/clubs', news: '/actualites', glossary: '/lexique', method: '/methode'};
let measuring = false, screen = '';
export function trackView(tab, article = '') {
  // Page rendue par le serveur : son adresse française, quelle que soit la langue lue.
  const next = tab === 'page' ? article : tab === 'news' && article ? '/actualites/' + article : SCREENS[tab] ?? '/pro/' + tab;
  if (next === screen) return false;
  screen = next; if (measuring) window.va('pageview', {path: screen});
  return true;
}
