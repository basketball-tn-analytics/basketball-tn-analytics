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

// Clé d'un match : saison, journée, paire d'équipes sans ordre (une source externe peut inverser domicile et extérieur).
export const gameKey = g => g.season_code + ':' + g.round_no + ':' + [g.home_team, g.away_team].sort().join('-');

// Classement d'une liste de matchs terminés : victoires, puis différentiel moyen (départages officiels non appliqués).
export function leagueTable(teams, games, split = 'all') {
  const rows = new Map(teams.map(t => [t.code, {team: t.code, name: t.name || t.code, games: []}]));
  for (const g of chronological(games)) {
    if (!Number.isFinite(g.home_score) || !Number.isFinite(g.away_score) || g.home_score === g.away_score) continue;
    for (const [team, home] of [[g.home_team, true], [g.away_team, false]]) {
      if ((split === 'home' && !home) || (split === 'away' && home)) continue;
      if (!rows.has(team)) rows.set(team, {team, name: team, games: []});
      const pf = home ? g.home_score : g.away_score, pa = home ? g.away_score : g.home_score;
      rows.get(team).games.push({g, home, pf, pa, win: pf > pa, external: !!g.external});
    }
  }
  const out = [...rows.values()].filter(r => r.games.length).map(r => {
    const gs = r.games, w = gs.filter(x => x.win).length, l = gs.length - w;
    const rec = xs => xs.length ? xs.filter(x => x.win).length + '-' + xs.filter(x => !x.win).length : '—';
    const last = gs.at(-1).win; let n = 0;
    for (let i = gs.length - 1; i >= 0 && gs[i].win === last; i--) n++;
    const pf = gs.reduce((s, x) => s + x.pf, 0), pa = gs.reduce((s, x) => s + x.pa, 0);
    return {...r, external: gs.filter(x => x.external).length, gp: gs.length, w, l, pts: 2 * w + l, pct: w / gs.length, pf: pf / gs.length, pa: pa / gs.length, diff: (pf - pa) / gs.length, home: rec(gs.filter(x => x.home)), away: rec(gs.filter(x => !x.home)), form: gs.slice(-5).map(x => x.win), streak: (last ? 'V' : 'D') + n};
  }).sort((a, b) => b.pct - a.pct || b.diff - a.diff);
  const lead = out[0];
  for (const r of out) r.gb = ((lead.w - r.w) + (r.l - lead.l)) / 2;
  return out;
}
