// Gestion des comptes de l'espace pro (administrateur du site). Le mot de passe reste en mémoire de l'onglet.
// Lecture : GET /api/accounts ; écriture : POST /api/accounts ; clubs : /api/stats.
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const PLAN = {essentiel: 'Essentiel', performance: 'Performance', recruteur: 'Recruteur', media: 'Médias', pilote: 'Pilote (gratuit)'};
const ROLE = {responsable: 'Responsable du compte', entraineur: 'Entraîneur', analyste: 'Analyste', dirigeant: 'Dirigeant'};
const KIND = {club: 'Club', recruteur: 'Recruteur / agent', media: 'Média', federation: 'Fédération'};
let auth = '', data = null, teams = [], selected = '', busy = false;

async function api(method = 'GET', body, url = '/api/accounts') {
  const r = await fetch(url, {method, headers: {Authorization: auth, ...(body ? {'Content-Type': 'application/json'} : {})}, ...(body ? {body: JSON.stringify(body)} : {}), cache: 'no-store'});
  const out = await r.json().catch(() => ({error: 'Réponse serveur invalide'}));
  if (!r.ok) throw Error(out.error || 'HTTP ' + r.status);
  return out;
}
const note = (text, kind = 'ok') => { $('acc-note').textContent = text; $('acc-note').className = 'review-' + kind; };
const options = (map, cur) => Object.entries(map).map(([v, l]) => '<option value="' + esc(v) + '"' + (v === cur ? ' selected' : '') + '>' + esc(l) + '</option>').join('');

function renderList() {
  $('acc-list').innerHTML = data.organizations.map(o => '<li><button type="button" data-org="' + esc(o.id) + '" aria-current="' + (o.id === selected) + '"><strong>' + esc(o.name) + '</strong><small>' + esc(PLAN[o.plan] ?? o.plan) + ' · ' + o.members.length + '/' + o.seats + (o.active_now ? '' : ' · inactif') + '</small></button></li>').join('') || '<li class="muted">Aucune organisation.</li>';
}
function renderEditor() {
  const o = data.organizations.find(x => x.id === selected) ?? {id: '', name: '', kind: 'club', plan: 'pilote', seats: '', starts_on: new Date().toISOString().slice(0, 10), ends_on: '', active: true, notes: '', members: []};
  const teamOpts = '<option value="">—</option>' + teams.map(t => '<option value="' + esc(t.code) + '"' + (t.code === o.team_code ? ' selected' : '') + '>' + esc(t.code + (t.name ? ' · ' + t.name : '')) + '</option>').join('');
  const members = o.id ? '<h3>Membres (' + o.members.length + '/' + o.seats + ')</h3><table class="account-table"><tbody>' + (o.members.map(m => '<tr><td>' + esc(m.email ?? m.user_id) + '<br><small class="muted">' + esc(ROLE[m.role] ?? m.role) + (m.last_sign_in_at ? ' · dernière connexion ' + esc(new Date(m.last_sign_in_at).toLocaleDateString('fr-FR')) : ' · jamais connecté') + '</small></td><td><button type="button" class="secondary" data-reset="' + esc(m.user_id) + '">Nouveau mot de passe</button> <button type="button" class="secondary" data-remove="' + esc(m.user_id) + '">Retirer</button></td></tr>').join('') || '<tr><td class="muted">Aucun membre.</td></tr>') + '</tbody></table>' +
    '<form id="member-form" class="account-form"><h3>Ajouter un membre</h3><label>E-mail<input name="email" type="email" required maxlength="254"></label><label>Rôle<select name="role">' + options(ROLE, 'analyste') + '</select></label><label>Mot de passe provisoire (nouveau compte, 10 caractères au moins)<input name="password" type="text" minlength="10" maxlength="128" autocomplete="off"></label><button type="submit">Ajouter</button></form>' : '';
  $('acc-editor').innerHTML = '<div class="panel"><form id="org-form" class="account-form"><h2>' + (o.id ? esc(o.name) : 'Nouvelle organisation') + '</h2>' +
    '<label>Nom<input name="name" required minlength="2" maxlength="120" value="' + esc(o.name) + '"></label>' +
    '<label>Type<select name="kind">' + options(KIND, o.kind) + '</select></label>' +
    '<label>Club suivi par défaut<select name="team_code">' + teamOpts + '</select></label>' +
    '<label>Formule<select name="plan">' + options(PLAN, o.plan) + '</select></label>' +
    '<label>Nombre de comptes (vide = valeur de la formule)<input name="seats" type="number" min="1" max="50" value="' + esc(o.seats) + '"></label>' +
    '<label>Début<input name="starts_on" type="date" value="' + esc(o.starts_on ?? '') + '"></label>' +
    '<label>Fin (vide = sans fin)<input name="ends_on" type="date" value="' + esc(o.ends_on ?? '') + '"></label>' +
    '<label><input name="active" type="checkbox"' + (o.active !== false ? ' checked' : '') + '> Actif</label>' +
    '<label>Notes (privées)<textarea name="notes" maxlength="1000" rows="3">' + esc(o.notes ?? '') + '</textarea></label>' +
    '<button type="submit">Enregistrer</button></form>' + members + '</div>';
}
function render() { renderList(); renderEditor(); }

async function act(body, done) {
  if (busy) return; busy = true; note('Enregistrement…', 'info');
  try { const out = await api('POST', body); data = out.accounts; if (out.id) selected = out.id; note(done(out)); render(); }
  catch (err) { note(err.message, 'err'); }
  finally { busy = false; }
}
document.addEventListener('click', e => {
  const o = e.target.closest('[data-org]'); if (o) { selected = o.dataset.org; note(''); render(); return; }
  if (e.target.id === 'acc-new') { selected = ''; note(''); render(); return; }
  const rm = e.target.closest('[data-remove]'); if (rm) act({action: 'member-remove', org_id: selected, user_id: rm.dataset.remove}, () => 'Membre retiré.');
  const rs = e.target.closest('[data-reset]');
  if (rs) {
    const pw = Array.from(crypto.getRandomValues(new Uint8Array(9)), b => 'abcdefghjkmnpqrstuvwxyz23456789'[b % 31]).join('') + '-' + (100 + crypto.getRandomValues(new Uint8Array(1))[0] % 900);
    act({action: 'member-password', user_id: rs.dataset.reset, password: pw}, () => 'Nouveau mot de passe provisoire : ' + pw + ' (à transmettre en privé, il ne sera plus affiché).');
  }
});
document.addEventListener('submit', e => {
  const f = e.target, v = Object.fromEntries(new FormData(f));
  if (f.id === 'org-form') { e.preventDefault(); act({action: 'org-save', id: selected || undefined, name: v.name, kind: v.kind, team_code: v.team_code || null, plan: v.plan, seats: v.seats === '' ? null : Number(v.seats), starts_on: v.starts_on || null, ends_on: v.ends_on || null, active: !!f.active.checked, notes: v.notes || null}, () => 'Organisation enregistrée.'); }
  if (f.id === 'member-form') { e.preventDefault(); act({action: 'member-add', org_id: selected, email: v.email, role: v.role, password: v.password || undefined}, out => out.created ? 'Compte créé : transmets le mot de passe provisoire en privé.' : 'Membre ajouté (compte existant).'); }
});
$('acc-login-form').addEventListener('submit', async e => {
  e.preventDefault();
  const pw = $('acc-password').value; $('acc-password').value = '';
  auth = 'Basic ' + btoa(String.fromCharCode(...new TextEncoder().encode('basketball:' + pw)));
  $('acc-login-error').textContent = 'Connexion…';
  try {
    data = await api();
    teams = (await api('GET', undefined, '/api/stats')).teams ?? [];
    $('acc-login').hidden = true; $('acc-app').hidden = false; $('acc-login-error').textContent = ''; render();
  } catch (err) { auth = ''; $('acc-login-error').textContent = err.message; }
});
$('acc-logout').addEventListener('click', () => { auth = ''; data = null; selected = ''; $('acc-app').hidden = true; $('acc-login').hidden = false; });
