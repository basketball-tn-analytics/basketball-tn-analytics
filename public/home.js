// Accueil public « La journée » : résultats de la dernière journée importée et meilleurs joueurs.
// Fonctions pures (testées dans tests/unit.mjs), sans accès au DOM.
import {latestRound} from './phases.js';
import {phaseMap, inPhase} from './matchday.js';

// Évaluation FIBA : colonne de la feuille si présente, sinon PTS + REB + AST + STL + BLK − tirs manqués − LF manqués − pertes.
export function evaluation(r) {
  if (Number.isFinite(r.efficiency)) return r.efficiency;
  const k = ['points', 'off_rebounds', 'def_rebounds', 'assists', 'steals', 'blocks', 'fg2_made', 'fg2_attempted', 'fg3_made', 'fg3_attempted', 'ft_made', 'ft_attempted', 'turnovers'];
  if (!k.every(x => Number.isFinite(r[x]))) return null;
  return r.points + r.off_rebounds + r.def_rebounds + r.assists + r.steals + r.blocks
    - (r.fg2_attempted - r.fg2_made) - (r.fg3_attempted - r.fg3_made) - (r.ft_attempted - r.ft_made) - r.turnovers;
}

// Résumé d'une journée (la dernière de la phase par défaut). La phase filtre les journées comme le classement,
// pour ne jamais juxtaposer une journée retour et un classement aller ; une journée sans phase connue reste dans « Toutes ».
export function roundSummary(data, season, round = null, phase = 'all') {
  const phases = phaseMap(data.rounds ?? []);
  const pool = data.matches.filter(m => m.season_code === season && Number.isFinite(m.round_no) && inPhase(phases, season, m.round_no, phase));
  if (!pool.length) return null;
  const r = round != null && pool.some(m => m.round_no === round) ? round : latestRound(data.rounds, season, pool);
  const games = pool.filter(m => m.round_no === r).sort((a, b) => String(a.played_on).localeCompare(String(b.played_on)) || a.id - b.id);
  const ids = new Map(games.map(g => [g.id, g]));
  const names = new Map(data.links.map(l => [l.player_id, l.canonical_name]));
  const lines = data.playerStats
    .filter(p => ids.has(p.match_id) && ids.get(p.match_id).verified && p.played !== false)
    .map(p => ({
      name: names.get(p.player_id) ?? p.source_name, team: p.team_code, match_id: p.match_id,
      eval: evaluation(p), points: p.points, reb: Number.isFinite(p.off_rebounds) && Number.isFinite(p.def_rebounds) ? p.off_rebounds + p.def_rebounds : null, assists: p.assists,
    }));
  const best = (k, n) => lines.filter(x => Number.isFinite(x[k])).sort((a, b) => b[k] - a[k] || a.name.localeCompare(b.name)).slice(0, n);
  const dates = games.map(g => g.played_on).filter(Boolean).sort();
  return {
    round: r, first: dates[0] ?? null, last: dates.at(-1) ?? null, games,
    top: best('eval', 5), leaders: {points: best('points', 1)[0] ?? null, reb: best('reb', 1)[0] ?? null, assists: best('assists', 1)[0] ?? null},
    rounds: [...new Set(pool.map(m => m.round_no))].sort((a, b) => b - a),
  };
}

// Journée sans feuille importée (calendrier seul) : même forme que roundSummary, sans leaders ni résultats,
// pour que l'accueil puisse afficher une journée à venir. Dates tirées des coups d'envoi.
export function fixtureRoundSummary(round, cards = []) {
  const dates = cards.filter(c => c.round_no === round).map(c => c.played_on ?? (c.tipoff_at ? c.tipoff_at.slice(0, 10) : null)).filter(Boolean).sort();
  return {round, first: dates[0] ?? null, last: dates.at(-1) ?? null, games: [], top: [], leaders: {points: null, reb: null, assists: null}, rounds: [], fixturesOnly: true};
}
