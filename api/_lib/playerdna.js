// Profils joueurs : ACP + K-means sur des observations joueur-saison.
// Module pur (aucun accès réseau) : testé par tests/unit.mjs, utilisé par api/models.js.
// Grain : une observation = un joueur dans une équipe sur le périmètre saison/phase, au-dessus
// d'un seuil de minutes. Même méthode que l'ADN d'équipe (api/_lib/teamdna.js).
// Identité : même clé que le dashboard (équipe + identité rapprochée, sinon player_id brut).
'use strict';
const {nameClusters, PLAYER_ARCHETYPES} = require('./archetypes.js');
const {standardize, pca, kmeans, silhouette} = require('./teamdna.js');

const MODEL_VERSION = 'player-dna-1.1.0';
const FEATURES = [
  ['usg_pct', 'USG%'],
  ['ts_pct', 'TS%'],
  ['tpa_rate', '3PA/FGA'],
  ['fta_rate', 'FTA/FGA'],
  ['ast_pct', 'AST%'],
  ['tov_pct', 'TOV%'],
  ['orb40', 'OREB /40'],
  ['drb40', 'DREB /40'],
  ['stl40', 'STL /40'],
  ['blk40', 'BLK /40'],
];
const K_RANGE = [2, 3, 4, 5, 6];
const MIN_OBS = 20;
const DEFAULT_MIN_MINUTES = 100;
const MIN_MINUTES_ALLOWED = [60, 100, 150, 200, 300];
const N_SIMILAR = 5;

const num = v => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const STAT_KEYS = ['seconds_played', 'points', 'fg2_made', 'fg2_attempted', 'fg3_made', 'fg3_attempted', 'ft_made', 'ft_attempted', 'off_rebounds', 'def_rebounds', 'assists', 'steals', 'turnovers', 'blocks'];
const complete = r => r && STAT_KEYS.every(k => num(r[k]) !== null);
const fga = r => r.fg2_attempted + r.fg3_attempted;
const fgm = r => r.fg2_made + r.fg3_made;
const uses = r => fga(r) + 0.44 * r.ft_attempted + r.turnovers;

// Agrège les lignes joueur-match en observations joueur-saison ; exclusions tracées.
// USG% et AST% suivent les formules du dashboard (part des possessions/paniers de l'équipe
// pendant le temps de jeu du joueur, temps équipe / 5).
function buildPlayerObservations({matches, teamStats, playerStats, links = [], minMinutes = DEFAULT_MIN_MINUTES}) {
  const matchIds = new Set(matches.map(g => g.id));
  const teamRow = new Map(teamStats.filter(t => matchIds.has(t.match_id)).map(t => [t.match_id + ':' + t.team_code, t]));
  const link = new Map(links.map(l => [l.player_id, l]));
  const groups = new Map();
  const excludedLines = {incomplete: 0, no_team_line: 0};
  for (const r of playerStats) {
    if (!matchIds.has(r.match_id) || r.played === false) continue;
    const t = teamRow.get(r.match_id + ':' + r.team_code);
    if (!complete(r)) { excludedLines.incomplete++; continue; }
    if (!complete(t) || !(t.seconds_played > 0)) { excludedLines.no_team_line++; continue; }
    const l = link.get(r.player_id);
    const key = r.team_code + ':' + (l?.canonical_key ?? r.player_id);
    if (!groups.has(key)) groups.set(key, {key, team_code: r.team_code, name: l?.canonical_name ?? r.source_name, linked: true, lines: []});
    const g = groups.get(key);
    g.linked = g.linked && !!l;
    g.lines.push([r, t]);
  }
  const rows = [], excluded = [];
  for (const g of groups.values()) {
    const sec = g.lines.reduce((s, [r]) => s + r.seconds_played, 0);
    const skip = reason => excluded.push({key: g.key, name: g.name, team_code: g.team_code, minutes: sec / 60, reason});
    if (sec / 60 < minMinutes) { skip('sous le seuil de minutes'); continue; }
    const S = k => g.lines.reduce((s, [r]) => s + r[k], 0);
    const pFga = S('fg2_attempted') + S('fg3_attempted'), pFta = S('ft_attempted'), pTov = S('turnovers');
    if (!(pFga > 0)) { skip('aucun tir tenté'); continue; }
    const pUses = pFga + 0.44 * pFta + pTov;
    const usgDen = g.lines.reduce((s, [r, t]) => s + uses(t) * r.seconds_played / (t.seconds_played / 5), 0);
    const astDen = g.lines.reduce((s, [r, t]) => s + (r.seconds_played / (t.seconds_played / 5)) * fgm(t) - fgm(r), 0);
    if (!(usgDen > 0) || !(astDen > 0)) { skip('dénominateur d’usage nul'); continue; }
    const per40 = k => 2400 * S(k) / sec;
    rows.push({
      key: g.key, team_code: g.team_code, name: g.name, linked: g.linked, games: g.lines.length, minutes: sec / 60,
      pts40: per40('points'),
      x: {
        usg_pct: 100 * pUses / usgDen,
        ts_pct: 100 * S('points') / (2 * (pFga + 0.44 * pFta)),
        tpa_rate: 100 * S('fg3_attempted') / pFga,
        fta_rate: 100 * pFta / pFga,
        ast_pct: 100 * S('assists') / astDen,
        tov_pct: pUses > 0 ? 100 * pTov / pUses : 0,
        orb40: per40('off_rebounds'),
        drb40: per40('def_rebounds'),
        stl40: per40('steals'),
        blk40: per40('blocks'),
      },
    });
  }
  rows.sort((a, b) => a.key.localeCompare(b.key));
  return {rows, excluded, excludedLines, players: groups.size};
}

const quality = s => (s >= 0.5 ? 'forte' : s >= 0.25 ? 'modérée' : 'faible');

function describe(centroid) {
  const parts = centroid.map((z, j) => [z, FEATURES[j][1]]).filter(([z]) => Math.abs(z) >= 0.5)
    .sort((a, b) => Math.abs(b[0]) - Math.abs(a[0])).slice(0, 2).map(([z, l]) => l + (z > 0 ? ' élevé' : ' bas'));
  return parts.length ? parts.join(' · ') : 'Proche de la moyenne';
}

function playerDNA({matches, teamStats, playerStats, links = [], rounds = [], season, phase = 'all', minMinutes = DEFAULT_MIN_MINUTES, k = null}) {
  const phaseOf = new Map(rounds.map(r => [r.season_code + ':' + r.round_no, r.phase]));
  // Comme le dashboard : seules les feuilles individuelles validées comptent.
  const scope = matches.filter(g => g.status === 'final' && g.verified && (!season || g.season_code === season) && (phase === 'all' || phaseOf.get(g.season_code + ':' + g.round_no) === phase));
  const {rows, excluded, excludedLines, players} = buildPlayerObservations({matches: scope, teamStats, playerStats, links, minMinutes});
  const dates = scope.map(g => g.played_on).filter(Boolean).sort();
  const base = {
    kind: 'player-dna', model_version: MODEL_VERSION, grain: 'joueur-saison', season: season ?? null, phase, min_minutes: minMinutes,
    data_cutoff: dates.at(-1) ?? null, computed_at: new Date().toISOString(),
    features: FEATURES.map(([key, label]) => ({key, label})),
    coverage: {verified_matches: scope.length, players, observations: rows.length, excluded: excluded.length, below_threshold: excluded.filter(e => e.reason === 'sous le seuil de minutes').length, excluded_lines: excludedLines, teams: new Set(rows.map(r => r.team_code)).size},
  };
  if (rows.length < MIN_OBS) return {...base, status: 'insufficient', reason: `Moins de ${MIN_OBS} joueurs au-dessus de ${minMinutes} minutes (${rows.length}).`};

  const X = rows.map(r => FEATURES.map(([k]) => r.x[k]));
  const {Z, mean, sd} = standardize(X);
  const P = pca(Z);
  const scores = Z.map(P.project);
  const candidates = K_RANGE.filter(k => k < rows.length).map(k => {
    const km = kmeans(Z, k);
    return {k, km, silhouette: silhouette(Z, km.labels)};
  });
  const best = candidates.reduce((b, c) => (c.silhouette > b.silhouette + 1e-12 ? c : b));
  // k imposé par l'utilisateur (lecture plus fine) ; sinon meilleur score de silhouette.
  const chosen = candidates.find(c => c.k === k) ?? best;
  const names = nameClusters(chosen.km.centroids, FEATURES.map(([k]) => k), PLAYER_ARCHETYPES);
  const loadings = Object.fromEntries(FEATURES.map(([key], j) => [key, P.components.map(c => c[j])]));
  const dist = (a, b) => Math.sqrt(a.reduce((s, x, i) => s + (x - b[i]) ** 2, 0));

  const limits = ['Résultats descriptifs : un cluster résume un profil statistique, pas un poste ni une valeur.', 'Noms des clusters attribués par règle à partir du profil moyen (archétype le plus proche, sans doublon) : ils résument le cluster, pas chacun de ses membres.', `Seuil : ${minMinutes} minutes sur box scores validés ; les petits volumes restent bruités (TS%, 3PA/FGA).`, 'Rebonds, interceptions et contres par 40 minutes : dépendent aussi du rythme et du rôle dans l’équipe.'];
  if (quality(chosen.silhouette) === 'faible') limits.unshift(`Séparation faible (silhouette ${chosen.silhouette.toFixed(2).replace('.', ',')}) : les profils se chevauchent, les clusters sont des tendances.`);
  if (chosen !== best) limits.unshift(`k = ${chosen.k} imposé : la silhouette préfère k = ${best.k} (${best.silhouette.toFixed(2).replace('.', ',')}). Lecture plus fine, séparation plus faible.`);
  if (rows.length < 60) limits.push(`Petit échantillon (${rows.length} joueurs) : résultats sensibles à l’ajout de matchs.`);

  return {
    ...base, status: 'ok',
    method: {standardization: 'z-score, écart-type de population, calculé sur les joueurs retenus', pca: 'décomposition propre de la matrice de corrélation (Jacobi), signe : plus gros poids positif', kmeans: `k-means++, 20 initialisations, graine 42, k = ${K_RANGE.join(', ')}, choix par silhouette moyenne`, similarity: `distance euclidienne sur les ${FEATURES.length} indicateurs standardisés`},
    standardization: {mean: Object.fromEntries(FEATURES.map(([k], j) => [k, mean[j]])), sd: Object.fromEntries(FEATURES.map(([k], j) => [k, sd[j]]))},
    pca: {explained_variance: P.explained, eigenvalues: P.eigenvalues, loadings},
    kmeans: {
      k: chosen.k, k_mode: chosen === best ? 'silhouette' : 'imposé', best_k: best.k, silhouette: chosen.silhouette, quality: quality(chosen.silhouette),
      candidates: candidates.map(c => ({k: c.k, silhouette: c.silhouette, inertia: c.km.inertia})),
      clusters: chosen.km.centroids.map((c, id) => ({id, name: names[id].name, name_score: names[id].score, label: describe(c), size: chosen.km.labels.filter(l => l === id).length, centroid_z: Object.fromEntries(FEATURES.map(([k], j) => [k, c[j]]))})),
    },
    players: rows.map((r, i) => ({
      key: r.key, name: r.name, team_code: r.team_code, linked: r.linked, games: r.games, minutes: r.minutes, pts40: r.pts40,
      pc1: scores[i][0], pc2: scores[i][1], cluster_id: chosen.km.labels[i],
      x: r.x, z: Object.fromEntries(FEATURES.map(([k], j) => [k, Z[i][j]])),
      similar: rows.map((o, j) => [j, dist(Z[i], Z[j])]).filter(([j]) => j !== i).sort((a, b) => a[1] - b[1]).slice(0, N_SIMILAR).map(([j, d]) => ({key: rows[j].key, name: rows[j].name, team_code: rows[j].team_code, distance: d, cluster_id: chosen.km.labels[j]})),
    })),
    limits,
  };
}

module.exports = {K_RANGE, playerDNA, buildPlayerObservations, describe, FEATURES, MODEL_VERSION, DEFAULT_MIN_MINUTES, MIN_MINUTES_ALLOWED};
