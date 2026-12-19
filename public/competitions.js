// Plusieurs compétitions (ligues nationales, BAL, championnat arabe, WASL…) dans la même base.
// Une saison appartient à une compétition (seasons.competition_code) ; sans cette information
// (ancienne API, données de test), tout est rattaché à la Pro A tunisienne.
export const DEFAULT_COMPETITION = 'TUN-PROA';

export function competitionOf(data, season) {
  return (data?.seasons ?? []).find(s => s.code === season)?.competition_code ?? DEFAULT_COMPETITION;
}

// Saisons d'une compétition qui ont au moins un match, de la plus récente à la plus ancienne.
export function seasonsOf(data, comp) {
  const played = new Set((data?.matches ?? []).map(m => m.season_code));
  return [...played].filter(s => competitionOf(data, s) === comp).sort((a, b) => b.localeCompare(a));
}

export function competitionName(c, lang) {
  if (!c) return '';
  return (lang === 'ar' ? c.name_ar : lang === 'en' ? c.name_en : c.name_fr) || c.name_fr || c.code;
}

// Liste du sélecteur : compétitions avec des matchs d'abord, puis celles à venir (désactivées).
export function competitionOptions(data, lang) {
  const list = data?.competitions?.length ? data.competitions : [{code: DEFAULT_COMPETITION, name_fr: 'Pro A – Tunisie', name_ar: 'البطولة التونسية للمحترفين أ', name_en: 'Tunisian Pro A', sort_order: 1}];
  return list
    .map(c => ({code: c.code, label: competitionName(c, lang), live: seasonsOf(data, c.code).length > 0, sort: c.sort_order ?? 100}))
    .sort((a, b) => (b.live - a.live) || a.sort - b.sort || a.label.localeCompare(b.label));
}

// Clubs qui ont joué dans la compétition (toutes saisons confondues).
export function teamsOf(data, comp) {
  const codes = new Set();
  for (const m of data?.matches ?? []) if (competitionOf(data, m.season_code) === comp) { codes.add(m.home_team); codes.add(m.away_team); }
  return (data?.teams ?? []).filter(t => codes.has(t.code));
}

// Remet compétition et saison dans un état valide (lien partagé, compétition sans match…).
export function normalizeScope(data, state) {
  const live = competitionOptions(data).filter(c => c.live).map(c => c.code);
  if (!live.includes(state.competition)) state.competition = live.includes(competitionOf(data, state.season)) ? competitionOf(data, state.season) : (live[0] ?? DEFAULT_COMPETITION);
  const seasons = seasonsOf(data, state.competition);
  if (seasons.length && !seasons.includes(state.season)) { state.season = seasons[0]; state.phase = 'all'; }
  return state;
}
