// Fiches enrichies (espace administrateur) affichées dans les onglets Joueurs et Équipes.
// Données de /api/profiles ; une image n'arrive côté public que si ses droits ont été vérifiés.
import {t, locale} from './i18n.js';
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const safeUrl = u => { try { const x = new URL(u); return x.protocol === 'https:' || x.protocol === 'http:' ? x.href : ''; } catch { return ''; } };
const host = u => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return ''; } };
export const KIND_LABELS = {transfert: 'Transferts', international: 'International', palmares: 'Palmarès', carriere: 'Carrière', autre: 'Autres faits'};

let cache = null, ctx = {rerender: () => {}, getAuth: () => ''};
export function initProfiles(c) { ctx = {...ctx, ...c}; }
export function resetProfiles() { cache = null; }
export function loadProfiles() {
  if (cache) return cache;
  const c = cache = {status: 'loading'};
  const a = ctx.getAuth();
  c.done = fetch('/api/profiles', {headers: a ? {Authorization: a} : {}, cache: a ? 'no-store' : 'default'})
    .then(async r => { const j = await r.json().catch(() => null); if (!r.ok || !Array.isArray(j?.teams)) throw Error(j?.error || 'HTTP ' + r.status); c.status = 'ok'; c.data = j; })
    .catch(e => { c.status = 'error'; c.error = e.message; })
    .finally(() => { if (cache === c) ctx.rerender(); });
  return c;
}

// Fiches et logos prêts avant le premier affichage : le code d'un club n'est pas remplacé sous les yeux du visiteur.
const ready = [];
export async function warmProfiles() {
  const c = loadProfiles(); await c.done;
  if (c.status !== 'ok') return;
  await Promise.all([...new Set(c.data.teams.map(x => teamLogo(x.team_code)).filter(Boolean))].map(u => {
    const img = new Image(); img.referrerPolicy = 'no-referrer'; img.src = u; ready.push(img); return img.decode().catch(() => {});
  }));
}

// Logo d'un club pour les pastilles (pronostics, résultats, classements) : URL https, ou '' tant
// que les fiches ne sont pas chargées ou que les droits ne sont pas vérifiés (l'API le masque alors).
export function teamLogo(code) {
  const c = loadProfiles();
  if (c.status !== 'ok') return '';
  const p = c.data.teams.find(x => x.team_code === code);
  // L'espace pro reçoit aussi les logos non vérifiés (admin) : ils ne s'affichent pas hors de la fiche.
  const u = p?.logo_rights_ok ? safeUrl(p.logo_url) : '';
  return u.startsWith('https:') ? u : '';
}
export const logoImg = (code, cls) => { const u = teamLogo(code); return u ? '<img class="' + cls + '" src="' + esc(u) + '" alt="" decoding="sync" referrerpolicy="no-referrer">' : ''; };

function facts(list) {
  if (!list.length) return '';
  const groups = Object.keys(KIND_LABELS).map(k => [k, list.filter(f => f.kind === k)]).filter(([, fs]) => fs.length);
  return '<div class="profile-facts">' + groups.map(([k, fs]) => '<div><h3>' + esc(t(KIND_LABELS[k])) + '</h3><ul>' + fs.map(f => {
    const when = f.season || (f.happened_on ? new Date(f.happened_on + 'T12:00:00Z').toLocaleDateString(locale(), {year: 'numeric', month: 'short', timeZone: 'UTC'}) : '');
    const src = safeUrl(f.source_url);
    return '<li>' + (when ? '<span class="profile-when">' + esc(when) + '</span> ' : '') + esc(f.label) + (src ? ' <a class="profile-src" href="' + esc(src) + '" target="_blank" rel="noopener noreferrer">' + esc(f.source_name || host(src)) + '</a>' : '') + '</li>';
  }).join('') + '</ul></div>').join('') + '</div>';
}
function sources(list) {
  const xs = (list ?? []).map(safeUrl).filter(Boolean);
  return xs.length ? '<p class="muted profile-sources">' + esc(t('Sources')) + ' : ' + xs.map(u => '<a href="' + esc(u) + '" target="_blank" rel="noopener noreferrer">' + esc(host(u)) + '</a>').join(' · ') + '</p>' : '';
}
function infoList(items) {
  const xs = items.filter(([, v]) => v != null && v !== '');
  return xs.length ? '<dl class="profile-info">' + xs.map(([k, v]) => '<div><dt>' + esc(t(k)) + '</dt><dd>' + v + '</dd></div>').join('') + '</dl>' : '';
}
function image(src, credit, alt, initials) {
  const u = safeUrl(src);
  return u ? '<figure class="profile-img"><img src="' + esc(u) + '" alt="' + esc(alt) + '" loading="lazy" referrerpolicy="no-referrer">' + (credit ? '<figcaption>' + esc(credit) + '</figcaption>' : '') + '</figure>'
    : '<div class="profile-img profile-initials" aria-hidden="true">' + esc(initials) + '</div>';
}
const initialsOf = s => String(s || '?').split(/[\s'-]+/).filter(Boolean).slice(0, 2).map(w => w[0]).join('').toUpperCase();
const wrap = (title, body) => '<section class="panel profile-panel"><h2>' + esc(title) + '</h2>' + body + '</section>';

export function teamProfilePanel(code, name) {
  const c = loadProfiles();
  if (c.status !== 'ok') return '';
  const p = c.data.teams.find(x => x.team_code === code), fs = c.data.facts.filter(f => f.subject_type === 'team' && f.subject_key === code);
  if (!p && !fs.length) return '';
  const link = u => { const s = safeUrl(u); return s ? '<a href="' + esc(s) + '" target="_blank" rel="noopener noreferrer">' + esc(host(s)) + '</a>' : null; };
  const head = '<div class="profile-head">' + image(p?.logo_url, '', t('Logo') + ' ' + (p?.full_name || name), code) + '<div><p class="profile-name">' + esc(p?.full_name || name) + (p?.name_ar ? ' <span lang="ar">' + esc(p.name_ar) + '</span>' : '') + '</p>' +
    infoList([['Ville', esc(p?.city)], ['Fondation', p?.founded_year ?? null], ['Salle', esc(p?.arena)], ['Couleurs', esc(p?.colors)], ['Site officiel', link(p?.website)], ['Wikipédia', link(p?.wikipedia_url)]]) + '</div></div>';
  return wrap(t('Fiche du club') + ' · ' + code, head + (p?.bio ? '<p class="profile-bio">' + esc(p.bio) + '</p>' : '') + facts(fs) + sources(p?.sources));
}

export function playerProfilePanel(key, name) {
  const c = loadProfiles();
  if (c.status !== 'ok' || !key) return '';
  const p = c.data.players.find(x => x.canonical_key === key), fs = c.data.facts.filter(f => f.subject_type === 'player' && f.subject_key === key);
  if (!p && !fs.length) return '';
  const age = p?.birth_date ? Math.floor((Date.now() - Date.parse(p.birth_date)) / (365.25 * 864e5)) : null;
  const born = p?.birth_date ? new Date(p.birth_date + 'T12:00:00Z').toLocaleDateString(locale(), {day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC'}) + ' (' + age + ' ' + t('ans') + ')' : p?.birth_year ?? null;
  const head = '<div class="profile-head">' + image(p?.photo_url, p?.photo_credit, p?.full_name || name, initialsOf(p?.full_name || name)) + '<div><p class="profile-name">' + esc(p?.full_name || name) + (p?.name_ar ? ' <span lang="ar">' + esc(p.name_ar) + '</span>' : '') + '</p>' +
    infoList([['Poste', esc(p?.position)], ['Taille', p?.height_cm ? (p.height_cm / 100).toLocaleString(locale(), {minimumFractionDigits: 2, maximumFractionDigits: 2}) + ' m' : null], ['Poids', p?.weight_kg ? p.weight_kg + ' kg' : null], ['Naissance', born == null ? null : esc(born) + (p?.birth_place ? ' · ' + esc(p.birth_place) : '')], ['Nationalité', esc(p?.nationality)], ['Main', p?.hand ? esc(t(p.hand)) : null]]) + '</div></div>';
  return wrap(t('Fiche du joueur'), head + (p?.bio ? '<p class="profile-bio">' + esc(p.bio) + '</p>' : '') + facts(fs) + sources(p?.sources));
}
