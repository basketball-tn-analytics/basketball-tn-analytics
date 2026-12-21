// Avis des testeurs (administration du site) : lecture GET /api/beta?feedback=1, statut POST /api/beta.
import {adminLogin, adminLogout} from './admin-session.js';
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const KIND = {bug: 'Bug', donnee: 'Donnée fausse', idee: 'Idée', autre: 'Autre'};
const STATUS = {nouveau: 'Nouveau', vu: 'Vu', traite: 'Traité'};
const LEVEL = {public: 'Public', club: 'Compte club', pro: 'Accès pro', admin: 'Administration'};
let auth = '', rows = [], beta = null;

async function api(method = 'GET', body, url = '/api/beta?feedback=1') {
  const r = await fetch(url, {method, headers: {Authorization: auth, ...(body ? {'Content-Type': 'application/json'} : {})}, ...(body ? {body: JSON.stringify(body)} : {}), cache: 'no-store'});
  const out = await r.json().catch(() => ({error: 'Réponse serveur invalide'}));
  if (!r.ok) throw Error(out.error || 'HTTP ' + r.status);
  return out;
}
const when = iso => new Date(iso).toLocaleString('fr-FR', {day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Africa/Tunis'});

export function filterFeedback(list, status, kind) {
  return list.filter(r => (status === 'tous' || (status === 'ouverts' ? r.status !== 'traite' : r.status === status)) && (!kind || r.kind === kind));
}
function render() {
  const shown = filterFeedback(rows, $('fb-status').value, $('fb-kind').value);
  const fresh = rows.filter(r => r.status === 'nouveau').length;
  $('fb-count').textContent = shown.length + ' affiché' + (shown.length > 1 ? 's' : '') + ' · ' + rows.length + ' au total · ' + fresh + ' nouveau' + (fresh > 1 ? 'x' : '');
  $('fb-beta').textContent = !beta ? '' : beta.required ? 'Bêta privée active : l’espace public demande le code testeur (BETA_CODE).' : beta.beta ? 'Bêta ouverte : bandeau et formulaire d’avis visibles, sans code testeur.' : 'Bêta inactive : le bandeau et le bouton « Donner mon avis » ne sont pas affichés (définir BETA_CODE ou BETA_FEEDBACK=1 dans Vercel).';
  $('fb-list').innerHTML = shown.length ? shown.map(r => '<li class="panel fb-item fb-' + esc(r.status) + '"><div class="fb-meta"><span class="fb-kind">' + esc(KIND[r.kind] ?? r.kind) + '</span><span>' + esc(when(r.created_at)) + '</span><span>' + esc(LEVEL[r.level] ?? r.level ?? '') + '</span>' + (r.lang ? '<span>' + esc(r.lang.toUpperCase()) + '</span>' : '') + '</div>' +
    '<p class="fb-message" dir="auto">' + esc(r.message) + '</p>' +
    (r.page ? '<p class="muted fb-page">Page : ' + esc(r.page) + '</p>' : '') +
    (r.contact ? '<p class="fb-contact">Contact : <strong dir="auto">' + esc(r.contact) + '</strong></p>' : '') +
    '<div class="fb-actions" role="group" aria-label="Statut">' + Object.entries(STATUS).map(([k, l]) => '<button type="button" class="' + (k === r.status ? '' : 'secondary') + '" data-id="' + esc(r.id) + '" data-status="' + k + '" aria-pressed="' + (k === r.status) + '">' + esc(l) + '</button>').join('') + '</div></li>').join('')
    : '<li class="panel muted">Aucun avis pour ces filtres.</li>';
}
async function load() { const [out, st] = await Promise.all([api(), fetch('/api/beta', {cache: 'no-store'}).then(r => r.json()).catch(() => null)]); rows = out.feedback; beta = st; render(); }

if (typeof document !== 'undefined' && $('fb-login-form')) {
  adminLogin({form: $('fb-login-form'), password: $('fb-password'), error: $('fb-login-error'), open: async header => {
    auth = header; await load(); $('fb-login').hidden = true; $('fb-app').hidden = false;
  }});
  $('fb-logout').addEventListener('click', () => { adminLogout(); auth = ''; rows = []; $('fb-app').hidden = true; $('fb-login').hidden = false; });
  $('fb-status').addEventListener('change', render); $('fb-kind').addEventListener('change', render);
  document.addEventListener('click', async e => {
    const b = e.target.closest('[data-status]'); if (!b) return;
    b.disabled = true;
    try { await api('POST', {action: 'feedback-status', id: b.dataset.id, status: b.dataset.status}, '/api/beta'); const r = rows.find(x => x.id === b.dataset.id); if (r) r.status = b.dataset.status; $('fb-note').textContent = ''; render(); }
    catch (err) { $('fb-note').textContent = err.message; b.disabled = false; }
  });
}
