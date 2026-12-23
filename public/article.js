// Page rendue par le serveur (article, joueur, club, classement) : partage, choix de langue gardé pour le reste du site, mesure d'audience.
// La page se lit entièrement sans ce fichier.
import {loadAnalytics, trackView} from './ads.js';

const KEY = 'btn-lang', page = document.documentElement.lang;
// L'application s'ouvrira dans la langue de l'article, sauf si le lecteur en a déjà choisi une.
try { if (!localStorage.getItem(KEY)) localStorage.setItem(KEY, page); } catch {}
for (const a of document.querySelectorAll('[data-page-lang]')) a.addEventListener('click', () => { try { localStorage.setItem(KEY, a.dataset.pageLang); } catch {} });

const share = document.querySelector('[data-share-page]');
if (share) {
  const url = document.querySelector('link[rel=canonical]')?.href ?? location.href, label = share.textContent;
  const touch = Boolean(navigator.share) && matchMedia('(pointer:coarse)').matches;
  share.hidden = !touch && !navigator.clipboard;
  share.addEventListener('click', () => {
    if (touch) return navigator.share({title: document.querySelector('h1')?.textContent, url}).catch(() => {});
    navigator.clipboard.writeText(url).then(() => { share.textContent = share.dataset.done; setTimeout(() => { share.textContent = label; }, 2000); }, () => {});
  });
}

const view = document.querySelector('[data-view]')?.dataset.view;
if (view) trackView('page', view); else trackView('news', document.querySelector('[data-slug]')?.dataset.slug ?? '');
fetch('/api/site').then(r => r.ok ? r.json() : null).then(loadAnalytics).catch(() => {});
