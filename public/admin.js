// Administration des fiches équipes et joueurs (espace pro). Le mot de passe reste en mémoire de l'onglet.
// Lecture : /api/stats (équipes, identités) et /api/profiles ; écriture : POST /api/profiles.
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const safeUrl = u => { try { const x = new URL(u); return x.protocol === 'https:' ? x.href : ''; } catch { return ''; } };

const FIELDS = {
  team: [['full_name', 'Nom complet'], ['short_name', 'Nom court'], ['name_ar', 'Nom en arabe'], ['city', 'Ville'], ['founded_year', 'Année de fondation', 'number'],
    ['arena', 'Salle'], ['colors', 'Couleurs'], ['website', 'Site officiel', 'url'], ['wikipedia_url', 'Page Wikipédia', 'url']],
  player: [['full_name', 'Nom complet'], ['name_ar', 'Nom en arabe'], ['position', 'Poste', 'list', ['', 'Meneur', 'Arrière', 'Ailier', 'Ailier fort', 'Pivot', 'Arrière / ailier', 'Ailier / pivot']],
    ['height_cm', 'Taille (cm)', 'number'], ['weight_kg', 'Poids (kg)', 'number'], ['birth_date', 'Date de naissance', 'date'], ['birth_year', 'Année de naissance (si date inconnue)', 'number'],
    ['birth_place', 'Lieu de naissance'], ['nationality', 'Nationalité'], ['hand', 'Main', 'list', ['', 'droitier', 'gaucher']]],
};
const IMG = {team: ['logo', 'Logo'], player: ['photo', 'Photo']};
const KINDS = [['transfert', 'Transfert'], ['international', 'International (sélection, coupe d’Afrique…)'], ['palmares', 'Palmarès'], ['carriere', 'Carrière'], ['autre', 'Autre']];

// draft / factDraft : saisie en cours, conservée si l'enregistrement est refusé.
let auth = '', kind = 'team', stats = null, profiles = null, selected = '', busy = false, note = null, editFact = null, draft = null, factDraft = null;

async function api(url, method = 'GET', body) {
  const r = await fetch(url, {method, headers: {Authorization: auth, ...(body ? {'Content-Type': 'application/json'} : {})}, ...(body ? {body: JSON.stringify(body)} : {}), cache: 'no-store'});
  const out = await r.json().catch(() => ({error: 'Réponse serveur invalide'}));
  if (!r.ok) throw Error(out.error || 'HTTP ' + r.status);
  return out;
}

function players() {
  const m = new Map();
  for (const l of stats.links) if (!m.has(l.canonical_key)) m.set(l.canonical_key, {key: l.canonical_key, name: l.canonical_name, teams: new Set()});
  for (const l of stats.links) m.get(l.canonical_key).teams.add(l.team_code);
  return [...m.values()].map(p => ({...p, teams: [...p.teams]})).sort((a, b) => a.name.localeCompare(b.name, 'fr'));
}
const profileOf = key => kind === 'team' ? profiles.teams.find(p => p.team_code === key) : profiles.players.find(p => p.canonical_key === key);
const factsOf = key => profiles.facts.filter(f => f.subject_type === kind && f.subject_key === key);
const has = key => !!profileOf(key) || factsOf(key).length > 0;

function renderList() {
  const q = $('admin-search').value.trim().toLocaleLowerCase('fr'), team = $('admin-team-filter').value;
  $('admin-team-filter-wrap').hidden = kind === 'team';
  const items = kind === 'team'
    ? stats.teams.map(t => ({key: t.code, name: t.code, sub: t.name || ''}))
    : players().filter(p => !team || p.teams.includes(team)).map(p => ({key: p.key, name: p.name, sub: p.teams.join(' / ')}));
  const rows = items.filter(i => !q || (i.name + ' ' + i.sub).toLocaleLowerCase('fr').includes(q));
  $('admin-list').innerHTML = rows.map(i => '<li><button type="button" data-key="' + esc(i.key) + '" aria-current="' + (i.key === selected) + '"><span>' + esc(i.name) + ' <small>' + esc(i.sub) + '</small></span><i class="admin-dot' + (has(i.key) ? ' on' : '') + '" title="' + (has(i.key) ? 'Fiche renseignée' : 'Fiche vide') + '"></i></button></li>').join('') || '<li class="muted">Aucun résultat.</li>';
}

function input([k, label, type = 'text', options], value) {
  const v = value ?? '';
  if (type === 'list') return '<label>' + esc(label) + '<select name="' + k + '">' + (options.includes(v) ? options : [...options, v]).map(o => '<option value="' + esc(o) + '"' + (o === v ? ' selected' : '') + '>' + esc(o || '—') + '</option>').join('') + '</select></label>';
  return '<label>' + esc(label) + '<input name="' + k + '" type="' + type + '" value="' + esc(v) + '"' + (type === 'number' ? ' step="1"' : '') + '></label>';
}

function renderEditor() {
  if (!selected) { $('admin-editor').innerHTML = '<p class="panel muted">Choisis une fiche dans la liste.</p>'; return; }
  const p = {...(profileOf(selected) ?? {}), ...(draft ?? {})}, [img, imgLabel] = IMG[kind], fs = factsOf(selected);
  const title = kind === 'team' ? (stats.teams.find(t => t.code === selected)?.name ?? selected) : players().find(x => x.key === selected)?.name ?? selected;
  const preview = safeUrl(p[img + '_url']);
  const msg = n => n ? '<p class="admin-msg ' + n.kind + '" role="status">' + esc(n.text) + '</p>' : '<p class="admin-msg" role="status"></p>';
  const ef = factDraft ?? (editFact ? fs.find(f => f.id === editFact) ?? {} : {});
  $('admin-editor').innerHTML =
    '<section class="panel"><h2>' + esc(title) + '</h2><form id="profile-form" class="admin-form">' + FIELDS[kind].map(f => input(f, p[f[0]])).join('') +
    '<label class="wide">Présentation<textarea name="bio" maxlength="4000">' + esc(p.bio) + '</textarea></label>' +
    '<div class="wide admin-preview">' + (preview ? '<img src="' + esc(preview) + '" alt="Aperçu" referrerpolicy="no-referrer">' : '') + '<div style="flex:1;display:grid;gap:8px">' + input([img + '_url', imgLabel + ' (adresse https:// de l’image)', 'url'], p[img + '_url']) + '<label class="admin-upload">Ou envoyer un fichier (PNG, JPEG ou WebP, 2 Mo max)<input type="file" id="image-file" accept="image/png,image/jpeg,image/webp"' + (busy ? ' disabled' : '') + '></label>' + input([img + '_credit', 'Crédit et licence (ex. « Photo X, CC BY-SA 4.0 »)'], p[img + '_credit']) +
    '<label class="check"><input type="checkbox" name="' + img + '_rights_ok"' + (p[img + '_rights_ok'] ? ' checked' : '') + '> Droits vérifiés : licence libre ou autorisation écrite du club / photographe</label></div></div>' +
    '<label class="wide">Sources (une adresse par ligne, obligatoire si une information est saisie)<textarea name="sources">' + esc((p.sources ?? []).join('\n')) + '</textarea></label>' +
    '<div class="wide admin-actions"><button' + (busy ? ' disabled' : '') + '>Enregistrer la fiche</button>' + (p.updated_at ? '<span class="muted">Mise à jour : ' + esc(new Date(p.updated_at).toLocaleString('fr-FR', {timeZone: 'Africa/Tunis'})) + '</span>' : '') + msg(note?.target === 'profile' ? note : null) + '</div></form></section>' +
    '<section class="panel"><h2>Faits sourcés</h2>' + (fs.length ? '<table class="admin-facts"><thead><tr><th>Type</th><th>Saison / date</th><th>Fait</th><th>Source</th><th></th></tr></thead><tbody>' + fs.map(f => '<tr><td>' + esc(KINDS.find(k => k[0] === f.kind)?.[1] ?? f.kind) + '</td><td>' + esc(f.season || f.happened_on || '') + '</td><td>' + esc(f.label) + '</td><td><a href="' + esc(f.source_url) + '" target="_blank" rel="noopener noreferrer">' + esc(f.source_name || 'lien') + '</a></td><td><button type="button" class="secondary" data-edit-fact="' + esc(f.id) + '">Modifier</button> <button type="button" class="secondary" data-del-fact="' + esc(f.id) + '"' + (busy ? ' disabled' : '') + '>Supprimer</button></td></tr>').join('') + '</tbody></table>' : '<p class="muted">Aucun fait pour l’instant.</p>') +
    '<h3>' + (editFact ? 'Modifier le fait' : 'Ajouter un fait') + '</h3><form id="fact-form" class="admin-form">' + input(['kind', 'Type', 'list', KINDS.map(k => k[0])], ef.kind ?? 'transfert') + input(['season', 'Saison (AAAA-AAAA)'], ef.season) + input(['happened_on', 'Date précise', 'date'], ef.happened_on) +
    '<label class="wide">Fait<input name="label" maxlength="400" required value="' + esc(ef.label) + '" placeholder="Ex. : rejoint le club en provenance de …"></label>' + input(['source_url', 'Source (adresse)', 'url'], ef.source_url) + input(['source_name', 'Nom de la source'], ef.source_name) +
    '<div class="wide admin-actions"><button' + (busy ? ' disabled' : '') + '>' + (editFact ? 'Enregistrer le fait' : 'Ajouter le fait') + '</button>' + (editFact ? '<button type="button" class="secondary" data-cancel-fact="1">Annuler</button>' : '') + msg(note?.target === 'fact' ? note : null) + '</div></form></section>';
}
function render() { renderList(); renderEditor(); }

async function send(body, target) {
  if (busy) return;
  busy = true; note = {target, kind: '', text: 'Enregistrement…'}; render();
  try { const out = await api('/api/profiles', 'POST', body); profiles = out.profiles; note = {target, kind: 'ok', text: 'Enregistré.'}; if (target === 'fact') { editFact = null; factDraft = null; } else draft = null; }
  catch (e) { note = {target, kind: 'err', text: e.message}; }
  finally { busy = false; render(); }
}

document.addEventListener('submit', e => {
  if (e.target.id === 'profile-form') {
    e.preventDefault();
    const f = new FormData(e.target), profile = {};
    for (const [k] of FIELDS[kind]) profile[k] = f.get(k);
    const img = IMG[kind][0];
    for (const k of ['bio', img + '_url', img + '_credit']) profile[k] = f.get(k);
    profile[img + '_rights_ok'] = f.get(img + '_rights_ok') === 'on';
    profile.sources = String(f.get('sources') || '').split(/\s+/).filter(Boolean);
    draft = {...profile};
    send({action: kind, key: selected, profile}, 'profile');
  } else if (e.target.id === 'fact-form') {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.target));
    factDraft = {...f};
    send({action: 'fact', subject_type: kind, subject_key: selected, fact: {...f, ...(editFact ? {id: editFact} : {})}}, 'fact');
  }
});
document.addEventListener('click', e => {
  const item = e.target.closest('[data-key]'), k = e.target.closest('[data-kind]');
  if (item) { selected = item.dataset.key; note = null; editFact = null; draft = factDraft = null; render(); $('admin-editor').scrollIntoView?.({block: 'start'}); }
  else if (k) { kind = k.dataset.kind; selected = ''; note = null; editFact = null; draft = factDraft = null; document.querySelectorAll('[data-kind]').forEach(b => b.setAttribute('aria-selected', String(b === k))); render(); }
  else if (e.target.closest('[data-edit-fact]')) { editFact = e.target.closest('[data-edit-fact]').dataset.editFact; factDraft = null; note = null; renderEditor(); }
  else if (e.target.closest('[data-cancel-fact]')) { editFact = null; factDraft = null; renderEditor(); }
  else if (e.target.closest('[data-del-fact]')) { const id = e.target.closest('[data-del-fact]').dataset.delFact; send({action: 'fact-delete', id}, 'fact'); }
});
// Envoi d'un fichier : stocké côté serveur, son adresse remplit le champ ; la fiche s'enregistre ensuite.
document.addEventListener('change', e => {
  if (e.target.id !== 'image-file' || !e.target.files?.[0] || busy) return;
  const file = e.target.files[0], form = $('profile-form');
  if (file.size > 2 * 1024 * 1024) { note = {target: 'profile', kind: 'err', text: 'Image trop lourde (2 Mo max)'}; renderEditor(); return; }
  const reader = new FileReader();
  reader.onload = async () => {
    const f = new FormData(form), current = {};
    for (const [k, v] of f) current[k] = v;
    const img = IMG[kind][0];
    current[img + '_rights_ok'] = f.get(img + '_rights_ok') === 'on';
    current.sources = String(f.get('sources') || '').split(/\s+/).filter(Boolean);
    busy = true; note = {target: 'profile', kind: '', text: 'Envoi de l’image…'}; renderEditor();
    try {
      const out = await api('/api/profiles', 'POST', {action: 'image', subject_type: kind, subject_key: selected, data: reader.result});
      draft = {...current, [img + '_url']: out.url};
      note = {target: 'profile', kind: 'ok', text: 'Image envoyée. Indique le crédit, coche les droits si vérifiés, puis enregistre la fiche.'};
    } catch (err) { draft = current; note = {target: 'profile', kind: 'err', text: err.message}; }
    finally { busy = false; renderEditor(); }
  };
  reader.readAsDataURL(file);
});
$('admin-search').addEventListener('input', renderList);
$('admin-team-filter').addEventListener('change', renderList);

$('admin-login-form').addEventListener('submit', async e => {
  e.preventDefault();
  const pw = $('admin-password').value; $('admin-password').value = '';
  auth = 'Basic ' + btoa(String.fromCharCode(...new TextEncoder().encode('basketball:' + pw)));
  $('admin-login-error').textContent = 'Connexion…';
  try {
    const s = await api('/api/stats');
    if (s.access !== 'pro') throw Error('Mot de passe incorrect');
    [stats, profiles] = [s, await api('/api/profiles')];
    $('admin-team-filter').innerHTML = '<option value="">Toutes les équipes</option>' + stats.teams.map(t => '<option value="' + esc(t.code) + '">' + esc(t.code) + '</option>').join('');
    $('admin-login').hidden = true; $('admin-app').hidden = false; $('admin-login-error').textContent = ''; render();
  } catch (err) { auth = ''; $('admin-login-error').textContent = err.message; }
});
$('admin-logout').addEventListener('click', () => { auth = ''; stats = profiles = null; selected = ''; $('admin-app').hidden = true; $('admin-login').hidden = false; });
