// Classement : fonctions pures (testées dans tests/unit.mjs), sans accès au DOM.

// Ordre chronologique des matchs d'une saison. La date jouée prime sur le numéro de journée,
// pour qu'un match reporté compte à sa vraie place dans la forme et les séries. Un match sans date
// (résultat externe, par exemple) prend la première date connue de sa journée, sinon il reste
// rangé par numéro de journée.
export function chronological(games) {
  const roundDay = new Map();
  for (const g of games) {
    if (!g.played_on || !Number.isFinite(g.round_no)) continue;
    const d = roundDay.get(g.round_no);
    if (!d || g.played_on < d) roundDay.set(g.round_no, g.played_on);
  }
  const day = g => g.played_on || roundDay.get(g.round_no) || '';
  return games.map((g, i) => ({g, i, d: day(g)})).sort((a, b) => {
    if (a.d && b.d && a.d !== b.d) return a.d < b.d ? -1 : 1;
    return (a.g.round_no ?? 0) - (b.g.round_no ?? 0) || a.i - b.i;
  }).map(x => x.g);
}

// Lignes équipe d'une vue Domicile / Extérieur : seules les feuilles jouées à ce lieu entrent
// dans les ratings (ORtg, DRtg, Net). « all » garde tout.
export function splitTeamRows(rows, matchById, split = 'all') {
  if (split !== 'home' && split !== 'away') return rows;
  return rows.filter(r => {
    const g = matchById.get(r.match_id);
    if (!g) return false;
    const home = g.home_team === r.team_code;
    return split === 'home' ? home : !home;
  });
}
