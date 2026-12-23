// Rubrique Actualités : articles rédigés et relus (analyses de matchs, avant-matchs, actualités, interviews).
// Le stockage suit l'interface de supabaseStore() (rows, upsert, remove) pour être testable en mémoire.
// Règles : auteur et origine toujours visibles ; le public ne reçoit que les articles publiés, et l'image
// de couverture seulement si ses droits sont vérifiés ; une correction après publication reste affichée.
'use strict';
const {clean, cleanSources} = require('./profiles.js');

const KINDS = ['analyse', 'avant-match', 'actualite', 'international', 'interview', 'portrait'];
const ORIGINS = ['redaction', 'synthese'];
const text = (min, max) => v => { const s = String(v).replace(/\r\n?/g, '\n').trim(); return s.length < min ? Error('trop court (' + min + ' caractères min)') : s.length <= max ? s : Error('trop long (' + max + ' caractères max)'); };
const oneOf = list => v => list.includes(v) ? v : Error('valeur attendue : ' + list.join(', '));
const httpsUrl = v => { const s = String(v).trim(); try { if (new URL(s).protocol === 'https:' && s.length <= 600) return s; } catch {} return Error('adresse https:// attendue'); };
const bool = v => v === true || v === 'true' || v === 1;
const int = (lo, hi) => v => { const n = Number(v); return Number.isInteger(n) && n >= lo && n <= hi ? n : Error('entre ' + lo + ' et ' + hi); };

const ARTICLE = {
  kind: oneOf(KINDS), origin: oneOf(ORIGINS),
  title_fr: text(4, 160), title_ar: text(1, 160), title_en: text(1, 160),
  summary_fr: text(1, 400), summary_ar: text(1, 400), summary_en: text(1, 400),
  body_fr: text(20, 20000), body_ar: text(1, 20000), body_en: text(1, 20000),
  author: text(2, 120), season_code: v => /^[A-Z0-9-]{4,30}$/.test(String(v)) ? String(v) : Error('saison invalide'),
  round_no: int(1, 99), cover_url: httpsUrl, cover_credit: text(1, 200), cover_rights_ok: bool, correction: text(1, 600),
};
const LABELS = {
  kind: 'Type', origin: 'Origine', title_fr: 'Titre (français)', title_ar: 'Titre (arabe)', title_en: 'Titre (anglais)',
  summary_fr: 'Chapeau (français)', summary_ar: 'Chapeau (arabe)', summary_en: 'Chapeau (anglais)',
  body_fr: 'Texte (français)', body_ar: 'Texte (arabe)', body_en: 'Texte (anglais)', author: 'Auteur', season_code: 'Saison',
  round_no: 'Journée', cover_url: 'Image', cover_credit: 'Crédit de l’image', correction: 'Note de correction',
};
const COLS = 'id,slug,status,' + Object.keys(ARTICLE).join(',') + ',match_id,team_codes,player_keys,sources,published_at,created_at,updated_at';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;

// Adresse lisible tirée du titre : minuscules sans accents, tirets, 90 caractères au plus.
function slugify(s) {
  return String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/['’]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 90).replace(/-+$/, '');
}

// Côté public : article publié seulement, image sans droits vérifiés retirée.
function publicView(a) {
  const out = {...a};
  if (!a.cover_rights_ok) { out.cover_url = null; out.cover_credit = null; }
  return out;
}
const newest = (a, b) => String(b.published_at ?? b.updated_at ?? '').localeCompare(String(a.published_at ?? a.updated_at ?? ''));

async function list(store, level) {
  const rows = level === 'admin' ? await store.rows('news_articles', {}, COLS) : await store.rows('news_articles', {status: 'published'}, COLS);
  return {articles: (level === 'admin' ? rows : rows.filter(a => a.status === 'published').map(publicView)).sort(newest)};
}

// Écriture (administrateur du site uniquement). Renvoie [statut, corps].
async function save(store, level, body, now = Date.now()) {
  if (level !== 'admin') return [401, {error: 'Rédaction réservée à l’administrateur du site'}];
  const action = body?.action;
  if (action === 'delete') {
    if (!UUID.test(String(body.id ?? ''))) return [400, {error: 'Identifiant invalide'}];
    await store.remove('news_articles', {id: body.id});
    return [200, {ok: true}];
  }
  if (action !== 'save') return [400, {error: 'Action inconnue'}];
  const input = body.article ?? {};
  const [row, errors] = clean(ARTICLE, input, ['kind', 'title_fr', 'body_fr', 'author']);
  for (const e of errors.splice(0)) errors.push(e.replace(/^(\w+) :/, (m, k) => (LABELS[k] ?? k) + ' :'));
  if (!row.origin) row.origin = 'redaction';
  row.cover_rights_ok = bool(input.cover_rights_ok);
  const id = input.id && UUID.test(input.id) ? input.id : null;
  const existing = id ? (await store.rows('news_articles', {id}, 'id,slug,status,published_at'))[0] : null;
  if (id && !existing) return [404, {error: 'Article introuvable'}];
  const slug = String(input.slug ?? '').trim() ? String(input.slug).trim().toLowerCase() : slugify(row.title_fr);
  if (!SLUG.test(slug) || slug.length < 3 || slug.length > 90) errors.push('Adresse : lettres minuscules, chiffres et tirets (3 à 90)');
  else { const same = await store.rows('news_articles', {slug}, 'id'); if (same.some(r => r.id !== id)) errors.push('Adresse déjà utilisée par un autre article'); }
  const status = input.status === 'published' ? 'published' : 'draft';
  // Lien au match : identifiant connu ; journée et saison reprises du match si absentes.
  let match_id = null;
  if (input.match_id) {
    if (!/^[0-9A-Za-z-]{1,64}$/.test(String(input.match_id))) errors.push('Match : identifiant invalide');
    else {
      const m = (await store.rows('matches', {id: input.match_id}, 'id,season_code,round_no,home_team,away_team'))[0];
      if (!m) errors.push('Match inconnu');
      else { match_id = m.id; row.season_code ??= m.season_code; row.round_no ??= m.round_no; }
    }
  }
  const codes = (Array.isArray(input.team_codes) ? input.team_codes : String(input.team_codes ?? '').split(/[\s,]+/)).map(s => String(s).trim().toUpperCase()).filter(Boolean);
  const team_codes = [...new Set(codes)];
  if (team_codes.length > 12) errors.push('12 clubs au plus');
  for (const c of team_codes) if (!(await store.rows('teams', {code: c}, 'code')).length) errors.push('Club inconnu : ' + c);
  const keys = (Array.isArray(input.player_keys) ? input.player_keys : String(input.player_keys ?? '').split(/\n|,/)).map(s => String(s).trim()).filter(Boolean);
  const player_keys = [...new Set(keys)].slice(0, 30);
  const [sources, srcErrors] = cleanSources(input.sources);
  errors.push(...srcErrors);
  if (row.cover_rights_ok && !row.cover_url) row.cover_rights_ok = false;
  if (row.cover_rights_ok && !row.cover_credit) errors.push('Crédit obligatoire pour une image publiée (droits vérifiés)');
  if (status === 'published' && row.origin === 'synthese' && !sources.length && !match_id) errors.push('Une synthèse publiée doit citer sa feuille de match ou une source');
  if (errors.length) return [400, {error: errors.join(' · '), errors}];
  const iso = new Date(now).toISOString();
  // Date de publication : fixée à la première publication, conservée ensuite (les corrections ne la changent pas).
  const published_at = status === 'published' ? (existing?.published_at ?? iso) : null;
  const out = {...(id ? {id} : {}), slug, status, ...row, match_id, team_codes, player_keys, sources, published_at, updated_at: iso};
  await store.upsert('news_articles', out, id ? 'id' : 'slug');
  return [200, {ok: true, slug}];
}

module.exports = {list, save, slugify, publicView, KINDS, ORIGINS, ARTICLE, COLS};
