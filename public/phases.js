// Libellés français des phases de compétition (rounds.phase).
// Le code brut reste la valeur de référence (filtres, URL, API) ; seul l'affichage est traduit.
// Aucune règle de compétition n'est déduite ici : un code inconnu est affiché tel quel.

// Code normalisé -> [libellé, ordre d'affichage]
const PHASES = {
  aller: ['Phase aller', 8],
  phase_aller: ['Phase aller', 8],
  retour: ['Phase retour', 9],
  phase_retour: ['Phase retour', 9],
  regular: ['Saison régulière', 10],
  regular_season: ['Saison régulière', 10],
  saison_reguliere: ['Saison régulière', 10],
  first_phase: ['1re phase', 11],
  phase_1: ['1re phase', 11],
  second_phase: ['2e phase', 12],
  phase_2: ['2e phase', 12],
  playoffs: ['Play-offs', 20],
  playoff: ['Play-offs', 20],
  play_off: ['Play-offs', 20],
  play_offs: ['Play-offs', 20],
  super_playoffs: ['Super play-offs', 21],
  quarterfinals: ['Quarts de finale', 22],
  quarter_finals: ['Quarts de finale', 22],
  semifinals: ['Demi-finales', 23],
  semi_finals: ['Demi-finales', 23],
  third_place: ['Match(s) pour la 3e place', 23.5],
  third_place_game: ['Match(s) pour la 3e place', 23.5],
  final: ['Finale', 24],
  finals: ['Finale', 24],
  playout: ['Play-out', 30],
  play_out: ['Play-out', 30],
  playouts: ['Play-out', 30],
  play_outs: ['Play-out', 30],
  playdown: ['Play-down', 31],
  play_down: ['Play-down', 31],
  relegation: ['Maintien / relégation', 32],
};

export function normalizePhase(code) {
  return String(code ?? '').trim().toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[\s\-–]+/g, '_');
}

// Libellé affiché ; un code inconnu est rendu tel quel, un code vide donne « Phase non renseignée ».
export function phaseLabel(code) {
  if (code === null || code === undefined || String(code).trim() === '') return 'Phase non renseignée';
  return PHASES[normalizePhase(code)]?.[0] ?? String(code);
}

// Numéro d'une journée à l'intérieur des play-offs ou des play-outs (la FTBB les numérote de 1 à 10, la base continue
// après la phase régulière) : 23 -> 1 si les play-offs commencent à la journée 23. null hors de la phase.
const PLAYOFF_CODES = new Set(['playoffs', 'playoff', 'play_off', 'play_offs']), PLAYOUT_CODES = new Set(['playout', 'playouts', 'play_out', 'play_outs']);
const within = codes => (rounds, season, round) => {
  const rs = (rounds ?? []).filter(r => r.season_code === season && codes.has(normalizePhase(r.phase))).map(r => Number(r.round_no));
  return rs.includes(Number(round)) ? Number(round) - Math.min(...rs) + 1 : null;
};
export const playoffRound = within(PLAYOFF_CODES), playoutRound = within(PLAYOUT_CODES);

// Repère court d'une journée (axes, tableaux, historiques), le même dans les trois langues hors phase régulière :
// J12, PO1 (play-offs, journée 1), PT1 (play-out, journée 1).
export function roundTag(rounds, season, round) {
  const po = playoffRound(rounds, season, round), pt = playoutRound(rounds, season, round);
  return po ? 'PO' + po : pt ? 'PT' + pt : 'J' + (round ?? '—');
}

// Dernière journée jouée parmi games [{round_no, played_on}]. Play-offs et play-outs avancent en parallèle : entre les deux,
// la plus récente par date gagne, les play-offs en cas d'égalité ou de date inconnue. Ailleurs, le plus grand numéro
// (un match en retard ne fait pas reculer la journée).
export function latestRound(rounds, season, games) {
  const out = new Set(games.filter(g => playoutRound(rounds, season, g.round_no)).map(g => g.round_no)), all = games.map(g => g.round_no).filter(Number.isFinite);
  const top = rs => rs.length ? Math.max(...rs) : null, a = top(all.filter(r => !out.has(r))), b = top(all.filter(r => out.has(r)));
  if (a == null || b == null) return a ?? b;
  const date = r => games.filter(g => g.round_no === r).map(g => String(g.played_on ?? '')).sort().at(-1);
  return date(b) > date(a) ? b : a;
}

export function isKnownPhase(code) {
  return normalizePhase(code) in PHASES;
}

// Tri : phases connues dans l'ordre de la compétition, inconnues ensuite par ordre alphabétique.
export function comparePhases(a, b) {
  const oa = PHASES[normalizePhase(a)]?.[1] ?? 99, ob = PHASES[normalizePhase(b)]?.[1] ?? 99;
  return oa - ob || String(a).localeCompare(String(b), 'fr');
}
