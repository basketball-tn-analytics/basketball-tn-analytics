// Dernières apparitions d'un joueur, à partir des feuilles validées de son équipe.
// Distingue : joué (minutes > 0), non entré (sur la feuille, 0 seconde), minutes inconnues
// (sur la feuille, sans statut ni temps) et absent de la feuille (match validé de l'équipe sans ligne
// pour ce joueur, après sa première apparition). Un absent ne reçoit jamais une ligne de zéros.
export function appearances({team, matches = [], rows = [], limit = 8}) {
  const order = g => [g.played_on ?? '', g.round_no ?? 0, String(g.id)];
  const cmp = (a, b) => { const x = order(a), y = order(b); return x[0] < y[0] ? -1 : x[0] > y[0] ? 1 : x[1] - y[1] || x[2].localeCompare(y[2], undefined, {numeric: true}); };
  const byMatch = new Map(rows.map(r => [String(r.match_id), r]));
  const games = matches.filter(g => g.verified && (g.home_team === team || g.away_team === team)).sort(cmp);
  const first = games.findIndex(g => byMatch.has(String(g.id)));
  if (first < 0) return [];
  return games.slice(first).map(g => {
    const r = byMatch.get(String(g.id)) ?? null, home = g.home_team === team;
    // Statut explicite de la feuille d'abord (non entré), puis les secondes, puis temps inconnu.
    const kind = !r ? 'absent' : r.played === false ? 'dnp' : r.played === true || r.seconds_played > 0 ? 'played' : r.seconds_played === 0 ? 'dnp' : 'unknown';
    const pf = home ? g.home_score : g.away_score, pa = home ? g.away_score : g.home_score;
    return {match: g, row: r, kind, home, opp: home ? g.away_team : g.home_team, win: Number.isFinite(pf) && Number.isFinite(pa) ? pf > pa : null, pf, pa};
  }).slice(-limit).reverse();
}

// Favoris locaux (joueurs) : liste de clés stables, sans doublon, bornée.
export function toggleFavorite(list, key, max = 20) {
  const xs = Array.isArray(list) ? list.filter(x => typeof x === 'string' && x) : [];
  return xs.includes(key) ? xs.filter(x => x !== key) : [key, ...xs].slice(0, max);
}

// Recherche globale : clubs, joueurs et matchs publics. Insensible aux accents et à la casse.
export const fold = s => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[\u064B-\u065F\u0670]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
export function search({q, teams = [], players = [], matches = [], limit = 12, tag = g => 'J' + (g.round_no ?? '?')}) {
  const n = fold(q);
  if (n.length < 2) return [];
  const words = n.split(' ');
  const hit = text => { const f = fold(text); return words.every(w => f.includes(w)); };
  const out = [];
  for (const t of teams) if (hit(t.code + ' ' + (t.name ?? ''))) out.push({type: 'club', key: t.code, label: t.code, sub: t.name ?? '', score: fold(t.code) === n ? 0 : 1});
  for (const p of players) if (hit(p.name)) out.push({type: 'player', key: p.key, team: p.team, label: p.name, sub: p.team, score: fold(p.name).startsWith(n) ? 1 : 2});
  const ms = matches.filter(g => hit(g.home_team + ' ' + g.away_team)).sort((a, b) => String(b.played_on ?? '').localeCompare(String(a.played_on ?? '')));
  for (const g of ms.slice(0, 5)) out.push({type: 'match', key: String(g.id), label: g.home_team + ' – ' + g.away_team, sub: tag(g) + (g.played_on ? ' · ' + g.played_on : ''), score: 3});
  // Homonymes : même nom affiché dans plusieurs clubs, le club est toujours visible.
  const names = new Map();
  for (const r of out) if (r.type === 'player') names.set(fold(r.label), (names.get(fold(r.label)) ?? 0) + 1);
  for (const r of out) if (r.type === 'player' && names.get(fold(r.label)) > 1) r.homonym = true;
  return out.sort((a, b) => a.score - b.score || a.label.localeCompare(b.label)).slice(0, limit);
}
