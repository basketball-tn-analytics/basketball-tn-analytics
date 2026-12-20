// Projection de fin de phase régulière par simulation Monte-Carlo.
// Hypothèse : championnat en matchs aller-retour (chaque équipe reçoit chaque adversaire une fois).
// Matchs restants : pour chaque paire, les manches sans résultat connu (deux manches par paire).

// Générateur pseudo-aléatoire reproductible (mulberry32) : même projection à chaque affichage.
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
// Fonction de répartition de la loi normale (approximation d'Abramowitz et Stegun, erreur < 1e-7).
export function phi(x) { const t = 1 / (1 + 0.2316419 * Math.abs(x)), d = 0.3989423 * Math.exp(-x * x / 2); const p = d * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274)))); return x > 0 ? 1 - p : p; }

// Notes d'équipe par moindres carrés régularisés : écart = note_dom − note_ext + avantage du terrain.
export function ratings(teams, games, ridge = 2) {
  const r = new Map(teams.map(t => [t, 0])); let home = 0;
  for (let it = 0; it < 200; it++) {
    home = games.length ? games.reduce((s, g) => s + (g.hs - g.as) - (r.get(g.home) - r.get(g.away)), 0) / games.length : 0;
    for (const t of teams) {
      let num = 0, n = 0;
      for (const g of games) {
        if (g.home === t) { num += (g.hs - g.as) - home + r.get(g.away); n++; }
        else if (g.away === t) { num += -(g.hs - g.as) + home + r.get(g.home); n++; }
      }
      r.set(t, num / (n + ridge));
    }
    const mean = [...r.values()].reduce((s, x) => s + x, 0) / teams.length;
    for (const t of teams) r.set(t, r.get(t) - mean);
  }
  const res = games.map(g => (g.hs - g.as) - (r.get(g.home) - r.get(g.away) + home));
  const sigma = res.length > 2 ? Math.max(6, Math.sqrt(res.reduce((s, x) => s + x * x, 0) / (res.length - 1))) : 12;
  return {rating: r, home, sigma};
}

// games : [{home, away, hs, as}] résultats connus de la phase ; spots = places qualificatives (play-offs). Renvoie null si moins de 2 équipes.
export function project(teams, games, {sims = 5000, seed = 20261219, spots = 6} = {}) {
  if (teams.length < 2) return null;
  // Deux manches par paire : une manche connue laisse la manche retour (domicile inversé), aucune laisse les deux.
  const legs = new Map();
  for (const g of games) { const k = [g.home, g.away].sort().join('|'); (legs.get(k) ?? legs.set(k, []).get(k)).push(g); }
  const remaining = [];
  for (let i = 0; i < teams.length; i++) for (let j = i + 1; j < teams.length; j++) {
    const [x, y] = [teams[i], teams[j]], known = legs.get([x, y].sort().join('|')) ?? [];
    if (known.length === 0) remaining.push({home: x, away: y}, {home: y, away: x});
    else if (known.length === 1) remaining.push({home: known[0].away, away: known[0].home});
  }
  const {rating, home, sigma} = ratings(teams, games);
  const p = remaining.map(g => phi((rating.get(g.home) - rating.get(g.away) + home) / sigma));
  const wins0 = new Map(teams.map(t => [t, 0]));
  for (const g of games) wins0.set(g.hs > g.as ? g.home : g.away, wins0.get(g.hs > g.as ? g.home : g.away) + 1);
  const stat = new Map(teams.map(t => [t, {wins: 0, playoff: 0, first: 0, ranks: Array(teams.length).fill(0)}]));
  const rand = rng(seed);
  for (let s = 0; s < sims; s++) {
    const w = new Map(wins0);
    remaining.forEach((g, i) => { const win = rand() < p[i] ? g.home : g.away; w.set(win, w.get(win) + 1); });
    // Départage simplifié : victoires, puis note d'équipe, puis tirage (les règles FTBB ne sont pas appliquées).
    const order = teams.map(t => [t, w.get(t), rating.get(t), rand()]).sort((x, y) => y[1] - x[1] || y[2] - x[2] || y[3] - x[3]);
    order.forEach(([t, wt], i) => { const st = stat.get(t); st.wins += wt; st.ranks[i]++; if (i < spots) st.playoff++; if (i === 0) st.first++; });
  }
  const rows = teams.map(t => {
    const st = stat.get(t), gp = games.filter(g => g.home === t || g.away === t).length;
    return {team: t, wins: wins0.get(t), gp, left: 2 * (teams.length - 1) - gp, expWins: st.wins / sims, playoff: st.playoff / sims, first: st.first / sims,
      bestRank: st.ranks.findIndex(x => x > 0) + 1, rating: rating.get(t), ranks: st.ranks.map(x => x / sims)};
  }).sort((a, b) => b.expWins - a.expWins || b.rating - a.rating);
  return {rows, remaining: remaining.length, sims, home, sigma, totalGames: teams.length * (teams.length - 1)};
}
