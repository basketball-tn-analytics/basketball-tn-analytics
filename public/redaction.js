// Rédaction des actualités (administrateur du site). Le mot de passe reste en mémoire de l'onglet.
// Lecture : /api/stats (matchs, équipes) et /api/news (tous les articles) ; écriture : POST /api/news.
import {renderBody} from './news.js';

const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const KINDS = [['analyse', 'Analyse de match'], ['avant-match', 'Avant-match'], ['actualite', 'Actualité'], ['interview', 'Interview'], ['portrait', 'Portrait']];
const ORIGINS = [['redaction', 'Rédaction (texte écrit par une personne)'], ['synthese', 'Synthèse des feuilles de match, relue']];
const LANGS = [['fr', 'Français (obligatoire)'], ['ar', 'Arabe'], ['en', 'Anglais']];

let auth = '', stats = null, articles = [], selected = '', draft = null, busy = false, note = null, langTab = 'fr', preview = false, confirmDelete = false;

async function api(url, method = 'GET', body) {
  const r = await fetch(url, {method, headers: {Authorization: auth, ...(body ? {'Content-Type': 'application/json'} : {})}, ...(body ? {body: JSON.stringify(body)} : {}), cache: 'no-store'});
  const out = await r.json().catch(() => ({error: 'Réponse serveur invalide'}));
  if (!r.ok) throw Error(out.error || 'HTTP ' + r.status);
  return out;
}
const day = iso => iso ? new Date(iso).toLocaleString('fr-FR', {dateStyle: 'medium', timeStyle: 'short', timeZone: 'Africa/Tunis'}) : '';
const current = () => selected === 'new' ? {} : articles.find(a => a.id === selected) ?? {};

function renderList() {
  const q = $('news-search').value.trim().toLocaleLowerCase('fr');
  const rows = articles.filter(a => !q || (a.title_fr + ' ' + (a.team_codes ?? []).join(' ')).toLocaleLowerCase('fr').includes(q));
  $('news-list').innerHTML = rows.map(a => '<li><button type="button" data-id="' + esc(a.id) + '" aria-current="' + (a.id === selected) + '"><span>' + esc(a.title_fr) + ' <small>' + esc(KINDS.find(k => k[0] === a.kind)?.[1] ?? a.kind) + ' · ' + (a.status === 'published' ? 'publié ' + esc(day(a.published_at)) : 'brouillon') + '</small></span><i class="admin-dot' + (a.status === 'published' ? ' on' : '') + '" title="' + (a.status === 'published' ? 'Publié' : 'Brouillon') + '"></i></button></li>').join('') || '<li class="muted">Aucun article.</li>';
}

function select(name, options, value) { return '<select name="' + name + '">' + options.map(([v, l]) => '<option value="' + esc(v) + '"' + (String(value ?? '') === v ? ' selected' : '') + '>' + esc(l) + '</option>').join('') + '</select>'; }
function matchOptions() {
  const teams = new Map((stats?.teams ?? []).map(t => [t.code, t.name]));
  const ms = (stats?.matches ?? []).slice().sort((a, b) => String(b.played_on ?? '').localeCompare(String(a.played_on ?? '')) || (b.round_no ?? 0) - (a.round_no ?? 0));
  return [['', 'Aucun match lié'], ...ms.map(m => [m.id, m.season_code + ' · J' + m.round_no + ' · ' + m.home_team + ' ' + (m.home_score ?? '') + '–' + (m.away_score ?? '') + ' ' + m.away_team + (m.played_on ? ' · ' + m.played_on : '') + (teams.size ? '' : '')])];
}

function renderEditor() {
  if (!selected) { $('news-editor').innerHTML = '<p class="panel muted">Choisis un article ou crée-en un.</p>'; return; }
  const a = {...current(), ...(draft ?? {})};
  const msg = note ? '<p class="admin-msg ' + note.kind + '" role="status">' + esc(note.text) + '</p>' : '<p class="admin-msg" role="status"></p>';
  const tabs = '<div class="admin-switch" role="tablist" aria-label="Langue du texte">' + LANGS.map(([l, n]) => '<button type="button" role="tab" data-lang-tab="' + l + '" aria-selected="' + (l === langTab) + '">' + esc(n) + (l !== 'fr' && !a['body_' + l] ? ' · à traduire' : '') + '</button>').join('') + '</div>';
  const langFields = LANGS.map(([l]) => '<div class="wide admin-form" data-lang-pane="' + l + '"' + (l === langTab ? '' : ' hidden') + ' dir="' + (l === 'ar' ? 'rtl' : 'ltr') + '" lang="' + l + '">' +
    '<label class="wide">Titre<input name="title_' + l + '" maxlength="160"' + (l === 'fr' ? ' required minlength="4"' : '') + ' value="' + esc(a['title_' + l]) + '"></label>' +
    '<label class="wide">Chapeau (résumé de 1 à 2 phrases)<textarea name="summary_' + l + '" maxlength="400" style="min-height:60px">' + esc(a['summary_' + l]) + '</textarea></label>' +
    '<label class="wide">Texte<textarea name="body_' + l + '" maxlength="20000" style="min-height:320px"' + (l === 'fr' ? ' required' : '') + '>' + esc(a['body_' + l]) + '</textarea></label></div>').join('');
  const teamBoxes = (stats?.teams ?? []).map(t => '<label class="check"><input type="checkbox" name="team_codes" value="' + esc(t.code) + '"' + ((a.team_codes ?? []).includes(t.code) ? ' checked' : '') + '> ' + esc(t.code) + '</label>').join('');
  const pv = preview ? '<section class="panel nw-article"><p class="eyebrow">Aperçu (' + esc(langTab) + ')</p><h2 dir="' + (langTab === 'ar' ? 'rtl' : 'ltr') + '">' + esc(a['title_' + langTab] || a.title_fr) + '</h2>' + (a['summary_' + langTab] ? '<p class="nw-lede">' + esc(a['summary_' + langTab]) + '</p>' : '') + '<div class="nw-body" dir="' + (langTab === 'ar' ? 'rtl' : 'ltr') + '">' + renderBody(a['body_' + langTab] || a.body_fr) + '</div></section>' : '';
  $('news-editor').innerHTML = '<section class="panel"><h2>' + esc(a.title_fr || 'Nouvel article') + '</h2>' +
    (a.status === 'published' ? '<p class="muted">Publié le ' + esc(day(a.published_at)) + ' · <a href="/#tab=news&article=' + encodeURIComponent(a.slug) + '" target="_blank" rel="noopener">voir sur le site</a></p>' : a.slug ? '<p class="muted">Brouillon · <a href="/#tab=news&article=' + encodeURIComponent(a.slug) + '" target="_blank" rel="noopener">aperçu sur le site (espace pro)</a></p>' : '') +
    '<form id="news-form" class="admin-form">' +
    '<label>Type' + select('kind', KINDS, a.kind ?? 'analyse') + '</label>' +
    '<label>Origine' + select('origin', ORIGINS, a.origin ?? 'redaction') + '</label>' +
    '<label>Auteur (nom affiché)<input name="author" required minlength="2" maxlength="120" value="' + esc(a.author ?? '') + '"></label>' +
    '<label>Adresse (laisser vide pour la tirer du titre)<input name="slug" maxlength="90" pattern="[a-z0-9]+(-[a-z0-9]+)*" value="' + esc(a.slug ?? '') + '"></label>' +
    '<label class="wide">Match lié' + select('match_id', matchOptions(), a.match_id ?? '') + '</label>' +
    '<fieldset class="wide" style="border:1px solid var(--border);border-radius:8px;padding:8px 12px"><legend>Clubs concernés</legend><div style="display:flex;flex-wrap:wrap;gap:4px 14px">' + teamBoxes + '</div></fieldset>' +
    '<div class="wide">' + tabs + '<p class="muted">Mise en forme : ligne « ## Titre », listes « - », citations « > », **gras**, *italique*, [lien](https://…). Laisser l’arabe ou l’anglais vide : le site affichera le français en le signalant.</p></div>' + langFields +
    '<label class="wide">Sources (une adresse par ligne ; la feuille de match liée est citée automatiquement)<textarea name="sources">' + esc((a.sources ?? []).join('\n')) + '</textarea></label>' +
    '<label>Image (adresse https://)<input name="cover_url" type="url" value="' + esc(a.cover_url ?? '') + '"></label>' +
    '<label>Crédit de l’image<input name="cover_credit" maxlength="200" value="' + esc(a.cover_credit ?? '') + '"></label>' +
    '<label class="check wide"><input type="checkbox" name="cover_rights_ok"' + (a.cover_rights_ok ? ' checked' : '') + '> Droits de l’image vérifiés (licence libre ou autorisation écrite)</label>' +
    '<label class="wide">Note de correction (visible des lecteurs si l’article publié a été corrigé)<input name="correction" maxlength="600" value="' + esc(a.correction ?? '') + '"></label>' +
    '<div class="wide admin-actions"><button name="go" value="draft"' + (busy ? ' disabled' : '') + ' class="secondary">Enregistrer en brouillon</button><button name="go" value="published"' + (busy ? ' disabled' : '') + '>' + (a.status === 'published' ? 'Enregistrer (reste publié)' : 'Publier') + '</button><button type="button" class="secondary" data-preview="1" aria-pressed="' + preview + '">' + (preview ? 'Masquer l’aperçu' : 'Aperçu') + '</button>' +
    (a.id ? (confirmDelete ? '<button type="button" data-delete="1" style="background:#c8102e;border-color:#c8102e">Confirmer la suppression</button><button type="button" class="secondary" data-cancel-delete="1">Annuler</button>' : '<button type="button" class="secondary" data-ask-delete="1">Supprimer</button>') : '') +
    (a.updated_at ? '<span class="muted">Mise à jour : ' + esc(day(a.updated_at)) + '</span>' : '') + '</div>' + msg + '</form></section>' + pv;
}
function render() { renderList(); renderEditor(); }

// Saisie en cours : conservée pendant les changements d'onglet de langue, l'aperçu et en cas de refus.
function readForm() {
  const form = $('news-form'); if (!form) return draft;
  const f = new FormData(form), out = {};
  for (const k of ['kind', 'origin', 'author', 'slug', 'match_id', 'cover_url', 'cover_credit', 'correction', 'sources']) out[k] = f.get(k) ?? '';
  for (const [l] of LANGS) for (const k of ['title', 'summary', 'body']) out[k + '_' + l] = f.get(k + '_' + l) ?? '';
  out.team_codes = f.getAll('team_codes');
  out.cover_rights_ok = f.get('cover_rights_ok') === 'on';
  out.sources = String(out.sources).split(/\s+/).filter(Boolean);
  return out;
}

async function send(body, okText) {
  if (busy) return;
  busy = true; note = {kind: '', text: 'Enregistrement…'}; renderEditor();
  try {
    const out = await api('/api/news', 'POST', body);
    articles = out.articles;
    if (body.action === 'delete') { selected = ''; draft = null; }
    else { selected = articles.find(a => a.slug === out.slug)?.id ?? selected; draft = null; }
    note = {kind: 'ok', text: okText};
  } catch (e) { note = {kind: 'err', text: e.message}; }
  finally { busy = false; confirmDelete = false; render(); }
}

document.addEventListener('submit', e => {
  if (e.target.id !== 'news-form') return;
  e.preventDefault();
  const status = e.submitter?.value === 'published' ? 'published' : 'draft';
  draft = readForm();
  const a = current();
  send({action: 'save', article: {...draft, ...(a.id ? {id: a.id} : {}), status}}, status === 'published' ? 'Publié.' : 'Brouillon enregistré.');
});
document.addEventListener('click', e => {
  const item = e.target.closest('[data-id]'), lt = e.target.closest('[data-lang-tab]');
  if (item) { selected = item.dataset.id; draft = null; note = null; preview = false; confirmDelete = false; langTab = 'fr'; render(); $('news-editor').scrollIntoView?.({block: 'start'}); }
  else if (e.target.id === 'news-new') { selected = 'new'; draft = null; note = null; preview = false; confirmDelete = false; langTab = 'fr'; render(); }
  else if (lt) { draft = readForm(); langTab = lt.dataset.langTab; renderEditor(); }
  else if (e.target.closest('[data-preview]')) { draft = readForm(); preview = !preview; renderEditor(); }
  else if (e.target.closest('[data-ask-delete]')) { draft = readForm(); confirmDelete = true; renderEditor(); }
  else if (e.target.closest('[data-cancel-delete]')) { draft = readForm(); confirmDelete = false; renderEditor(); }
  else if (e.target.closest('[data-delete]')) send({action: 'delete', id: current().id}, 'Article supprimé.');
});
$('news-search').addEventListener('input', renderList);
$('news-login-form').addEventListener('submit', async e => {
  e.preventDefault();
  const pw = $('news-password').value; $('news-password').value = '';
  auth = 'Basic ' + btoa(String.fromCharCode(...new TextEncoder().encode('basketball:' + pw)));
  $('news-login-error').textContent = 'Connexion…';
  try {
    const [s, n] = await Promise.all([api('/api/stats'), api('/api/news')]);
    if (s.access !== 'pro') throw Error('Mot de passe administrateur requis');
    stats = s; articles = n.articles;
    $('news-login').hidden = true; $('news-app').hidden = false; $('news-login-error').textContent = ''; render();
  } catch (err) { auth = ''; $('news-login-error').textContent = err.message; }
});
$('news-logout').addEventListener('click', () => { auth = ''; stats = null; articles = []; selected = ''; draft = null; $('news-app').hidden = true; $('news-login').hidden = false; });
