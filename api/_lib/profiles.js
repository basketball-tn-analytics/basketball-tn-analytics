// Fiches équipes et joueurs enrichies (espace administrateur) : validation, lecture, écriture.
// Le stockage suit l'interface de supabaseStore() (rows, upsert, remove) pour être testable en mémoire.
// Règles : chaque fait porte une source ; une image n'est servie au public que si ses droits sont vérifiés.
'use strict';
const {createHash} = require('node:crypto');

const text = max => v => { const s = String(v).trim(); return s.length <= max ? s : Error('trop long (' + max + ' caractères max)'); };
const int = (lo, hi) => v => { const n = Number(v); return Number.isInteger(n) && n >= lo && n <= hi ? n : Error('entre ' + lo + ' et ' + hi); };
const url = https => v => { const s = String(v).trim(); try { const u = new URL(s); if (u.protocol === 'https:' || (!https && u.protocol === 'http:')) return s.length <= 600 ? s : Error('adresse trop longue'); } catch {} return Error(https ? 'adresse https:// attendue' : 'adresse http(s):// attendue'); };
const date = v => /^\d{4}-\d{2}-\d{2}$/.test(String(v)) && !Number.isNaN(Date.parse(v)) ? String(v) : Error('date AAAA-MM-JJ attendue');
const bool = v => v === true || v === 'true' || v === 1;
const oneOf = list => v => list.includes(v) ? v : Error('valeur attendue : ' + list.join(', '));
const season = v => /^\d{4}-\d{4}$/.test(String(v)) ? String(v) : Error('saison AAAA-AAAA attendue');

const TEAM = {
  full_name: text(120), short_name: text(40), name_ar: text(120), city: text(80), founded_year: int(1850, 2100),
  arena: text(120), colors: text(80), website: url(false), wikipedia_url: url(false),
  logo_url: url(true), logo_credit: text(200), logo_rights_ok: bool, bio: text(4000),
};
const PLAYER = {
  full_name: text(120), name_ar: text(120), birth_date: date, birth_year: int(1950, 2020), birth_place: text(120),
  nationality: text(80), height_cm: int(150, 240), weight_kg: int(50, 180), position: text(40), hand: oneOf(['droitier', 'gaucher']),
  photo_url: url(true), photo_credit: text(200), photo_rights_ok: bool, bio: text(4000),
};
const KINDS = ['transfert', 'international', 'palmares', 'carriere', 'autre'];
const FACT = {kind: oneOf(KINDS), season, happened_on: date, label: text(400), source_url: url(false), source_name: text(120)};
const FIELDS = {team: TEAM, player: PLAYER};
const LABELS = {
  full_name: 'Nom complet', short_name: 'Nom court', name_ar: 'Nom en arabe', city: 'Ville', founded_year: 'Année de fondation',
  arena: 'Salle', colors: 'Couleurs', website: 'Site officiel', wikipedia_url: 'Wikipédia', logo_url: 'Logo', logo_credit: 'Crédit du logo',
  bio: 'Présentation', birth_date: 'Date de naissance', birth_year: 'Année de naissance', birth_place: 'Lieu de naissance',
  nationality: 'Nationalité', height_cm: 'Taille', weight_kg: 'Poids', position: 'Poste', hand: 'Main', photo_url: 'Photo',
  photo_credit: 'Crédit photo', kind: 'Type', season: 'Saison', happened_on: 'Date', label: 'Fait', source_url: 'Source', source_name: 'Nom de la source',
};

// Nettoie un objet selon un schéma : champ vide → null, valeur invalide → erreur lisible.
function clean(spec, input, required = []) {
  const row = {}, errors = [];
  for (const [k, check] of Object.entries(spec)) {
    const v = input?.[k];
    if (check === bool) { row[k] = bool(v); continue; }
    if (v == null || String(v).trim() === '') { row[k] = null; if (required.includes(k)) errors.push((LABELS[k] ?? k) + ' : obligatoire'); continue; }
    const out = check(v);
    if (out instanceof Error) errors.push((LABELS[k] ?? k) + ' : ' + out.message); else row[k] = out;
  }
  return [row, errors];
}

function cleanSources(list) {
  const out = [], errors = [];
  for (const s of (Array.isArray(list) ? list : String(list ?? '').split(/\s+/)).map(x => String(x).trim()).filter(Boolean)) {
    const u = url(false)(s); if (u instanceof Error) errors.push('Source « ' + s.slice(0, 60) + ' » : ' + u.message); else if (!out.includes(u)) out.push(u);
  }
  if (out.length > 20) errors.push('20 sources au plus');
  return [out, errors];
}

// Côté public : une image sans droits vérifiés n'est pas servie.
function publicView(row, img) {
  const out = {...row};
  if (!row[img + '_rights_ok']) { out[img + '_url'] = null; out[img + '_credit'] = null; }
  return out;
}

async function list(store, level) {
  const [teams, players, facts] = await Promise.all([
    store.rows('team_profiles', {}, 'team_code,' + Object.keys(TEAM).join(',') + ',sources,updated_at'),
    store.rows('player_profiles', {}, 'canonical_key,' + Object.keys(PLAYER).join(',') + ',sources,updated_at'),
    store.rows('profile_facts', {}, 'id,subject_type,subject_key,kind,season,happened_on,label,source_url,source_name,created_at'),
  ]);
  const pro = level === 'pro';
  const order = (a, b) => String(b.season ?? b.happened_on ?? '').localeCompare(String(a.season ?? a.happened_on ?? '')) || String(a.created_at).localeCompare(String(b.created_at));
  return {
    teams: teams.map(r => pro ? r : publicView(r, 'logo')),
    players: players.map(r => pro ? r : publicView(r, 'photo')),
    facts: facts.slice().sort(order),
  };
}

// Écriture (espace pro uniquement). Renvoie [statut, corps].
async function save(store, level, body, now = Date.now()) {
  if (level !== 'pro') return [401, {error: 'Espace administrateur réservé à l’espace pro'}];
  const action = body?.action;
  if (action === 'team' || action === 'player') {
    const key = String(body.key ?? '').trim();
    if (action === 'team') { if (!(await store.rows('teams', {code: key}, 'code')).length) return [400, {error: 'Équipe inconnue'}]; }
    else if (!(await store.rows('player_identity_links', {canonical_key: key}, 'canonical_key')).length) return [400, {error: 'Joueur inconnu (fiche non rapprochée)'}];
    const [row, errors] = clean(FIELDS[action], body.profile);
    const [sources, srcErrors] = cleanSources(body.profile?.sources);
    errors.push(...srcErrors);
    const img = action === 'team' ? 'logo' : 'photo';
    if (row[img + '_rights_ok'] && !row[img + '_url']) row[img + '_rights_ok'] = false;
    if (row[img + '_rights_ok'] && !row[img + '_credit']) errors.push('Crédit obligatoire pour une image publiée (droits vérifiés)');
    const filled = Object.entries(row).some(([k, v]) => v != null && v !== false && !k.endsWith('_rights_ok') && !k.endsWith('_credit') && !k.endsWith('_url'));
    if (filled && !sources.length) errors.push('Ajoute au moins une source pour les informations saisies');
    if (errors.length) return [400, {error: errors.join(' · '), errors}];
    const keyCol = action === 'team' ? 'team_code' : 'canonical_key';
    await store.upsert(action + '_profiles', {[keyCol]: key, ...row, sources, updated_at: new Date(now).toISOString()}, keyCol);
    return [200, {ok: true}];
  }
  if (action === 'fact') {
    const type = body.subject_type, key = String(body.subject_key ?? '').trim();
    if (type !== 'team' && type !== 'player') return [400, {error: 'Sujet invalide'}];
    const known = type === 'team' ? await store.rows('teams', {code: key}, 'code') : await store.rows('player_identity_links', {canonical_key: key}, 'canonical_key');
    if (!known.length) return [400, {error: type === 'team' ? 'Équipe inconnue' : 'Joueur inconnu'}];
    const [row, errors] = clean(FACT, body.fact, ['kind', 'label', 'source_url']);
    if (row.label && row.label.length < 2) errors.push('Fait : trop court');
    if (errors.length) return [400, {error: errors.join(' · '), errors}];
    const id = body.fact?.id && /^[0-9a-f-]{36}$/i.test(body.fact.id) ? body.fact.id : undefined;
    await store.upsert('profile_facts', {...(id ? {id} : {}), subject_type: type, subject_key: key, ...row}, 'id');
    return [200, {ok: true}];
  }
  if (action === 'fact-delete') {
    if (!/^[0-9a-f-]{36}$/i.test(String(body.id ?? ''))) return [400, {error: 'Identifiant invalide'}];
    await store.remove('profile_facts', {id: body.id});
    return [200, {ok: true}];
  }
  if (action === 'image') return image(store, body, now);
  return [400, {error: 'Action inconnue'}];
}

// Envoi d'une image (logo ou photo) : PNG, JPEG ou WebP reconnus par leur signature, 2 Mo max.
// Renvoie l'adresse publique ; la fiche n'est pas modifiée (l'admin enregistre ensuite adresse, crédit, droits).
const MAX_IMAGE = 2 * 1024 * 1024;
function sniff(buf) {
  if (buf.length > 8 && buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return ['image/png', 'png'];
  if (buf.length > 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return ['image/jpeg', 'jpg'];
  if (buf.length > 12 && buf.toString('latin1', 0, 4) === 'RIFF' && buf.toString('latin1', 8, 12) === 'WEBP') return ['image/webp', 'webp'];
  return null;
}
async function image(store, body, now) {
  const type = body.subject_type, key = String(body.subject_key ?? '').trim();
  if (type !== 'team' && type !== 'player') return [400, {error: 'Sujet invalide'}];
  const known = type === 'team' ? await store.rows('teams', {code: key}, 'code') : await store.rows('player_identity_links', {canonical_key: key}, 'canonical_key');
  if (!known.length) return [400, {error: type === 'team' ? 'Équipe inconnue' : 'Joueur inconnu'}];
  const m = /^data:[^;,]*;base64,([A-Za-z0-9+/=]+)$/.exec(String(body.data ?? ''));
  if (!m) return [400, {error: 'Image illisible'}];
  const buf = Buffer.from(m[1], 'base64');
  if (!buf.length || buf.length > MAX_IMAGE) return [400, {error: 'Image trop lourde (2 Mo max)'}];
  const kind = sniff(buf);
  if (!kind) return [400, {error: 'Format accepté : PNG, JPEG ou WebP'}];
  const path = type + '/' + createHash('sha256').update(key).digest('hex').slice(0, 16) + '-' + now.toString(36) + '.' + kind[1];
  const url = await store.putImage(path, buf, kind[0]);
  return [200, {ok: true, url}];
}

module.exports = {list, save, sniff, MAX_IMAGE, clean, cleanSources, TEAM, PLAYER, FACT, KINDS, LABELS};
