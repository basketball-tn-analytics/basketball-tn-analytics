// Fiche match en quatre vues (Résumé / Feuille / Analyse / Leaders) : calculs purs, testés dans tests/unit.mjs.
// Aucune séquence horodatée n'est disponible : la granularité maximale est la période (quart-temps, prolongation).

const finite = x => Number.isFinite(x);
export const VIEWS = ['summary', 'sheet', 'analysis', 'leaders'];
export const periodLabel = i => i < 4 ? 'Q' + (i + 1) : 'OT' + (i - 3);

// Périodes : écarts (domicile − extérieur), écart cumulé en fin de période, plus grand écart sur une période.
// complete : les sommes des périodes égalent le score final (sinon pas de courbe cumulée ni de récit).
export function periodSummary(g) {
  const q = (g.periods ?? []).filter(p => Array.isArray(p) && finite(p[0]) && finite(p[1]));
  if (!q.length) return null;
  const diffs = q.map(p => p[0] - p[1]);
  const cum = []; diffs.reduce((s, d) => { cum.push(s + d); return s + d; }, 0);
  const sums = [q.reduce((s, p) => s + p[0], 0), q.reduce((s, p) => s + p[1], 0)];
  const complete = q.length === (g.periods ?? []).length && sums[0] === g.home_score && sums[1] === g.away_score;
  const top = Math.max(...diffs.map(Math.abs));
  const biggest = top ? diffs.map((d, i) => ({i, label: periodLabel(i), diff: d, team: d > 0 ? g.home_team : g.away_team})).filter(x => Math.abs(x.diff) === top) : [];
  return {periods: q.map((p, i) => ({i, label: periodLabel(i), home: p[0], away: p[1], diff: diffs[i], cum: cum[i]})), biggest, complete, overtime: q.length > 4};
}

// Catégories de leaders d'un match (valeur brute de la feuille).
export const CATEGORIES = {
  pts: r => r.points,
  reb: r => finite(r.off_rebounds) && finite(r.def_rebounds) ? r.off_rebounds + r.def_rebounds : null,
  oreb: r => r.off_rebounds,
  ast: r => r.assists,
  eval: r => r.efficiency,
  stl: r => r.steals,
  blk: r => r.blocks,
};

// Classement d'une catégorie : joueurs entrés, valeur connue, rang partagé pour les ex æquo (1, 2, 2, 4).
// Tous à zéro : aucun vainqueur artificiel (top vide).
export function matchLeaders(rows, cat, team = 'all') {
  const val = CATEGORIES[cat];
  if (!val) throw new Error('catégorie inconnue : ' + cat);
  const list = rows.filter(r => r.played !== false && (team === 'all' || r.team_code === team))
    .map(r => ({...r, value: val(r)})).filter(r => finite(r.value))
    .sort((a, b) => b.value - a.value || String(a.name ?? '').localeCompare(String(b.name ?? '')));
  let rank = 0;
  list.forEach((r, i) => { if (i === 0 || r.value !== list[i - 1].value) rank = i + 1; r.rank = rank; });
  if (!list.length || list[0].value <= 0) return {rows: list, top: []};
  return {rows: list, top: list.filter(r => r.rank === 1)};
}

// Points du banc : seulement avec exactement cinq titulaires identifiés et une somme des joueurs égale au total d'équipe.
export function benchPoints(rows, teamTotal) {
  const played = rows.filter(r => r.played !== false);
  if (played.some(r => typeof r.starter !== 'boolean' || !finite(r.points))) return null;
  const starters = played.filter(r => r.starter);
  if (starters.length !== 5 || !finite(teamTotal) || teamTotal <= 0) return null;
  const sum = played.reduce((s, r) => s + r.points, 0);
  if (sum !== teamTotal) return null;
  const bench = played.filter(r => !r.starter).reduce((s, r) => s + r.points, 0);
  return {bench, starters: teamTotal - bench, share: bench / teamTotal};
}

// Tri de la feuille : points (défaut), numéro, titulaires d'abord. Les non-entrés restent en fin de liste.
export function sortSheet(rows, by = 'points') {
  const key = {
    points: (a, b) => (b.points ?? -1) - (a.points ?? -1),
    jersey: (a, b) => (Number(a.jersey) || 999) - (Number(b.jersey) || 999),
    starters: (a, b) => (b.starter === true) - (a.starter === true) || (b.points ?? -1) - (a.points ?? -1),
  }[by] ?? ((a, b) => (b.points ?? -1) - (a.points ?? -1));
  return [...rows].sort((a, b) => (a.played === false) - (b.played === false) || key(a, b) || String(a.name ?? '').localeCompare(String(b.name ?? '')));
}

// Ratio protégé : null si le dénominateur est nul ou inconnu (affiché « — »).
export const ratio = (a, b) => finite(a) && finite(b) && b > 0 ? a / b : null;
