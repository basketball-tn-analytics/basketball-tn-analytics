// Annuaire des joueurs et des clubs de la Pro A : nom affiché et adresse stable de chaque page (/joueur/…, /club/…).
// Partagé par le serveur (api/_lib/leaguepages.js) et l'application (lien vers la page d'un joueur ou d'un club).
import {DEFAULT_COMPETITION, competitionOf, seasonsOf} from './competitions.js';

export const slugify = s => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
const compact = s => slugify(s).replace(/-/g, '');

// Nom saisi tout en majuscules sur la feuille : majuscule à chaque mot (« FEDI BENABDALLAH » → « Fedi Benabdallah »).
const SMALL = new Set(['de', 'du', 'des', 'la', 'et', 'd', 'l']);
export function properName(s) {
  const name = String(s ?? '').replace(/\s+/g, ' ').trim();
  if (/\p{Ll}/u.test(name)) return name;
  return name.toLowerCase().replace(/\p{L}+/gu, (w, i) => i && SMALL.has(w) ? w : w[0].toUpperCase() + w.slice(1));
}

// Joueurs qui ont une page : identité rapprochée, nom lisible (prénom et nom séparés), au moins un match joué sur une feuille validée.
// Deux joueurs du même nom : le code du club s'ajoute à l'adresse.
export function playerDirectory(data, profiles = [], comp = DEFAULT_COMPETITION) {
  const games = new Map(data.matches.filter(m => m.verified && competitionOf(data, m.season_code) === comp).map(m => [m.id, m]));
  const links = new Map(data.links.map(l => [l.player_id, l])), sheets = new Map(profiles.map(p => [p.canonical_key, p])), players = new Map();
  for (const r of data.playerStats) {
    const l = links.get(r.player_id), g = games.get(r.match_id);
    if (!l || !g || !r.played) continue;
    if (!players.has(l.canonical_key)) {
      const profile = sheets.get(l.canonical_key) ?? null, name = properName(profile?.full_name || l.canonical_name);
      players.set(l.canonical_key, {key: l.canonical_key, name, sheetName: properName(l.canonical_name), profile, rows: [], aliases: new Set([compact(l.canonical_name)])});
    }
    const p = players.get(l.canonical_key);
    p.rows.push({...r, game: g}); p.aliases.add(compact(r.source_name));
  }
  const out = [...players.values()].filter(p => p.name.includes(' ') && slugify(p.name).includes('-'));
  const count = new Map();
  for (const p of out) {
    p.rows.sort((a, b) => String(a.game.played_on ?? '').localeCompare(String(b.game.played_on ?? '')) || (a.game.round_no ?? 0) - (b.game.round_no ?? 0));
    // Page consacrée à la dernière saison jouée ; club de la dernière feuille.
    p.season = p.rows.map(r => r.game.season_code).sort().at(-1);
    p.rows = p.rows.filter(r => r.game.season_code === p.season);
    p.team = p.rows.at(-1).team_code; p.slug = slugify(p.name);
    count.set(p.slug, (count.get(p.slug) ?? 0) + 1);
  }
  for (const p of out) if (count.get(p.slug) > 1) p.slug += '-' + slugify(p.team);
  return out.sort((a, b) => a.name.localeCompare(b.name, 'fr'));
}

// Clubs de la dernière saison.
export function clubDirectory(data, profiles = [], comp = DEFAULT_COMPETITION) {
  const season = seasonsOf(data, comp)[0], sheets = new Map(profiles.map(p => [p.team_code, p]));
  const codes = new Set(data.matches.filter(m => m.season_code === season).flatMap(m => [m.home_team, m.away_team]));
  return data.teams.filter(t => codes.has(t.code)).map(t => {
    const profile = sheets.get(t.code) ?? null, name = profile?.full_name || properName(t.name || t.code);
    return {code: t.code, name, slug: slugify(name), profile, season, aliases: new Set([compact(t.code), compact(t.name)])};
  });
}

// Adresse demandée → fiche. Un nom corrigé change l'adresse : l'ancienne est reconnue par les graphies connues, si une seule fiche correspond.
export function findPage(list, slug) {
  const exact = list.find(x => x.slug === slug);
  if (exact) return {entry: exact, moved: false};
  const c = compact(slug), near = c ? list.filter(x => x.aliases.has(c) || compact(x.slug) === c) : [];
  return near.length === 1 ? {entry: near[0], moved: true} : null;
}

const prefix = lang => lang === 'ar' || lang === 'en' ? '/' + lang : '';
export const playerPath = (slug, lang = 'fr') => prefix(lang) + '/joueur/' + slug;
export const clubPath = (slug, lang = 'fr') => prefix(lang) + '/club/' + slug;
export const playersPath = (lang = 'fr') => prefix(lang) + '/joueurs';
export const tablePath = (lang = 'fr') => prefix(lang) + '/classement';
