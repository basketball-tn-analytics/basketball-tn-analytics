// Données 100 % synthétiques et déterministes pour les tests (aucune donnée réelle).
// Générateur pseudo-aléatoire déterministe (résultats reproductibles).
let seed = 42;
// Bits de poids fort : les bits faibles d'un LCG modulo 2^31 ont une période trop courte.
const rnd = (a, b) => { seed = (seed * 1103515245 + 12345) % 2147483648; return a + Math.floor(seed / 2147483648 * (b - a + 1)); };

const ROUNDS = 24; // 48 matchs : assez pour la validation walk-forward

export function mockData() {
  seed = 42;
  const codes = ['JSK', 'EST', 'USM', 'CA'];
  const teams = codes.map(code => ({code, name: 'Équipe ' + code}));
  const matches = [], teamStats = [], playerStats = [], links = [];
  const fixtures = [['JSK', 'EST'], ['USM', 'CA'], ['JSK', 'USM'], ['EST', 'CA'], ['JSK', 'CA'], ['EST', 'USM']];
  let id = 0;
  for (let round = 1; round <= ROUNDS; round++) {
    for (const [a, b] of fixtures.slice(((round - 1) % 3) * 2, ((round - 1) % 3) * 2 + 2)) {
      const [home, away] = round % 2 ? [a, b] : [b, a];
      id++;
      const totals = {};
      for (const t of [home, away]) {
        const lines = [];
        for (let j = 1; j <= 9; j++) {
          const fg2 = rnd(0, 7), fg3 = rnd(0, 3), ft = rnd(0, 4);
          const line = {seconds_played: j <= 5 ? 1600 : 800, points: 2 * fg2 + 3 * fg3 + ft, fg2_made: fg2, fg2_attempted: fg2 + rnd(0, 6), fg3_made: fg3, fg3_attempted: fg3 + rnd(0, 4), ft_made: ft, ft_attempted: ft + rnd(0, 2), off_rebounds: rnd(0, 3), def_rebounds: rnd(0, 6), assists: rnd(0, 5), steals: rnd(0, 3), turnovers: rnd(0, 4), blocks: rnd(0, 2), fouls: rnd(0, 4), fouls_drawn: rnd(0, 4), efficiency: rnd(-2, 20)};
          lines.push(line);
          playerStats.push({match_id: id, team_code: t, player_id: t + '-' + j, jersey: j, source_name: t + ' Joueur ' + j, played: true, starter: j <= 5, plus_minus: rnd(-12, 12), ...line});
        }
        const sum = {};
        for (const k of Object.keys(lines[0])) sum[k] = lines.reduce((s, l) => s + l[k], 0);
        sum.seconds_played = 12000;
        totals[t] = sum;
        teamStats.push({match_id: id, team_code: t, ...sum});
      }
      let hs = totals[home].points, as = totals[away].points;
      if (hs === as) { totals[home].points++; teamStats.at(-2).points++; hs++; }
      const q = s => [Math.floor(s / 4), Math.floor(s / 4), Math.floor(s / 4), s - 3 * Math.floor(s / 4)];
      const hq = q(hs), aq = q(as);
      matches.push({id, season_code: '2026-2027', round_no: round, home_team: home, away_team: away, played_on: new Date(Date.UTC(2026, 9, 1 + 3 * round)).toISOString().slice(0, 10), home_score: hs, away_score: as, status: 'final', verified: round !== ROUNDS, periods: hq.map((h, i) => [h, aq[i]])});
    }
  }
  for (const c of codes) for (let j = 1; j <= 8; j++) links.push({player_id: c + '-' + j, canonical_key: c + '-c' + j, canonical_name: c + ' Joueur ' + j, team_code: c});
  const rounds = Array.from({length: ROUNDS}, (_, i) => ({season_code: '2026-2027', round_no: i + 1, phase: i < ROUNDS - 6 ? 'regular' : 'playoffs'}));
  // Compétitions fictives : une avec des matchs, une à venir (sans match).
  const competitions = [
    {code: 'TUN-PROA', name_fr: 'Pro A – Tunisie', name_ar: 'البطولة التونسية للمحترفين أ', name_en: 'Tunisian Pro A', short_name: 'Pro A', scope: 'national', country_code: 'TUN', data_status: 'live', sort_order: 1},
    {code: 'TST-CUP', name_fr: 'Coupe test', name_ar: 'كأس تجريبية', name_en: 'Test cup', short_name: 'Test', scope: 'continental', country_code: null, data_status: 'planned', sort_order: 10},
  ];
  const seasons = [{code: '2026-2027', label: 'Saison 2026-2027', competition_code: 'TUN-PROA'}];
  return {matches, teams, rounds, teamStats, playerStats, links, externalResults: [], competitions, seasons};
}

