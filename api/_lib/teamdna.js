// ADN d'équipe : ACP + K-means sur des observations équipe-match.
// Module pur (aucun accès réseau) : testé par tests/unit.mjs, utilisé par api/models.js.
// Grain : une observation = une équipe dans un match. Les profils d'équipes sont des moyennes
// de ces observations projetées sur les mêmes axes ; les clusters restent au grain équipe-match.
'use strict';
const {nameClusters, TEAM_ARCHETYPES} = require('./archetypes.js');

const MODEL_VERSION = 'team-dna-1.2.0';
const FEATURES = [
  ['pace40', 'Rythme /40'],
  ['tpa_rate', '3PA/FGA'],
  ['ast_fgm', 'AST/FGM'],
  ['tov100', 'TOV /100 poss. du match'],
  ['orb_pct', 'OREB%'],
  ['fta_rate', 'FTA/FGA'],
  ['efg_pct', 'eFG%'],
];
const K_RANGE = [2, 3, 4, 5, 6];
const N_INIT = 20;
const SEED = 42;
const MIN_OBS = 20;

const num = v => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const fga = r => num(r.fg2_attempted) + num(r.fg3_attempted);
const fgm = r => num(r.fg2_made) + num(r.fg3_made);
const possessions = r => fga(r) + 0.44 * num(r.ft_attempted) - num(r.off_rebounds) + num(r.turnovers);
const complete = r => r && ['fg2_attempted', 'fg3_attempted', 'fg2_made', 'fg3_made', 'ft_attempted', 'off_rebounds', 'def_rebounds', 'turnovers', 'assists'].every(k => num(r[k]) !== null);

// Construit les observations équipe-match ; chaque exclusion est tracée avec sa raison.
function buildObservations({matches, teamStats}) {
  const byMatch = new Map();
  for (const t of teamStats) {
    if (!byMatch.has(t.match_id)) byMatch.set(t.match_id, new Map());
    byMatch.get(t.match_id).set(t.team_code, t);
  }
  const rows = [], excluded = [];
  for (const g of matches) {
    const box = byMatch.get(g.id);
    for (const [team, opp] of [[g.home_team, g.away_team], [g.away_team, g.home_team]]) {
      const t = box?.get(team), o = box?.get(opp);
      const skip = reason => excluded.push({match_id: g.id, team_code: team, reason});
      if (!complete(t) || !complete(o)) { skip('box score équipe incomplet'); continue; }
      if (fga(t) <= 0 || fgm(t) <= 0) { skip('aucun tir réussi ou tenté'); continue; }
      if (num(t.assists) > fgm(t)) { skip('anomalie AST > FGM'); continue; }
      const pt = possessions(t), po = possessions(o), poss = (pt + po) / 2;
      if (!(pt > 0) || !(po > 0)) { skip('possessions non positives'); continue; }
      if (!(num(t.seconds_played) > 0)) { skip('durée de jeu manquante'); continue; }
      const sec = t.seconds_played;
      const orbDen = num(t.off_rebounds) + num(o.def_rebounds);
      if (!(orbDen > 0)) { skip('dénominateur OREB% nul'); continue; }
      rows.push({
        match_id: g.id, team_code: team, opponent: opp, played_on: g.played_on ?? null, round_no: g.round_no,
        x: {
          pace40: poss * 12000 / sec,
          tpa_rate: t.fg3_attempted / fga(t),
          ast_fgm: t.assists / fgm(t),
          tov100: 100 * t.turnovers / poss, // possessions du match (moyenne des deux équipes), comme le rythme et les ratings
          orb_pct: t.off_rebounds / orbDen,
          fta_rate: t.ft_attempted / fga(t),
          efg_pct: (fgm(t) + 0.5 * t.fg3_made) / fga(t),
        },
      });
    }
  }
  return {rows, excluded};
}

// Standardisation z-score (écart-type de population). Une variable constante reste à 0.
function standardize(X) {
  const p = X[0].length, n = X.length;
  const mean = Array.from({length: p}, (_, j) => X.reduce((s, r) => s + r[j], 0) / n);
  const sd = mean.map((m, j) => Math.sqrt(X.reduce((s, r) => s + (r[j] - m) ** 2, 0) / n));
  return {Z: X.map(r => r.map((v, j) => (sd[j] > 0 ? (v - mean[j]) / sd[j] : 0))), mean, sd};
}

// Valeurs et vecteurs propres d'une matrice symétrique (méthode de Jacobi).
function jacobiEigen(A) {
  const n = A.length, a = A.map(r => r.slice()), v = A.map((_, i) => A.map((__, j) => (i === j ? 1 : 0)));
  for (let sweep = 0; sweep < 100; sweep++) {
    let off = 0;
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) off += a[i][j] ** 2;
    if (off < 1e-20) break;
    for (let p = 0; p < n; p++) for (let q = p + 1; q < n; q++) {
      if (Math.abs(a[p][q]) < 1e-15) continue;
      const theta = (a[q][q] - a[p][p]) / (2 * a[p][q]);
      const t = Math.sign(theta || 1) / (Math.abs(theta) + Math.sqrt(theta * theta + 1));
      const c = 1 / Math.sqrt(t * t + 1), s = t * c;
      for (let k = 0; k < n; k++) {
        const akp = a[k][p], akq = a[k][q];
        a[k][p] = c * akp - s * akq; a[k][q] = s * akp + c * akq;
      }
      for (let k = 0; k < n; k++) {
        const apk = a[p][k], aqk = a[q][k];
        a[p][k] = c * apk - s * aqk; a[q][k] = s * apk + c * aqk;
      }
      for (let k = 0; k < n; k++) {
        const vkp = v[k][p], vkq = v[k][q];
        v[k][p] = c * vkp - s * vkq; v[k][q] = s * vkp + c * vkq;
      }
    }
  }
  const order = a.map((r, i) => i).sort((i, j) => a[j][j] - a[i][i]);
  return {values: order.map(i => a[i][i]), vectors: order.map(i => v.map(r => r[i]))};
}

// ACP sur données standardisées (= matrice de corrélation). Signe fixé : plus gros poids positif.
function pca(Z) {
  const n = Z.length, p = Z[0].length;
  const C = Array.from({length: p}, (_, i) => Array.from({length: p}, (_, j) => Z.reduce((s, r) => s + r[i] * r[j], 0) / n));
  const {values, vectors} = jacobiEigen(C);
  const comps = vectors.map(vec => {
    const big = vec.reduce((b, x) => (Math.abs(x) > Math.abs(b) ? x : b), 0);
    return big < 0 ? vec.map(x => -x) : vec;
  });
  const total = values.reduce((s, x) => s + Math.max(x, 0), 0) || 1;
  return {
    eigenvalues: values,
    explained: values.map(x => Math.max(x, 0) / total),
    components: comps,
    project: row => comps.map(c => c.reduce((s, w, j) => s + w * row[j], 0)),
  };
}

function rng(seed) {
  let s = seed >>> 0;
  return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const dist2 = (a, b) => a.reduce((s, x, i) => s + (x - b[i]) ** 2, 0);

// K-means (initialisation k-means++), meilleure inertie sur nInit essais, graine fixe.
function kmeans(Z, k, {nInit = N_INIT, seed = SEED, maxIter = 300} = {}) {
  const rand = rng(seed + k * 1000);
  let best = null;
  for (let run = 0; run < nInit; run++) {
    const cents = [Z[Math.floor(rand() * Z.length)].slice()];
    while (cents.length < k) {
      const d = Z.map(z => Math.min(...cents.map(c => dist2(z, c))));
      const tot = d.reduce((s, x) => s + x, 0);
      let r = rand() * tot, idx = 0;
      while (idx < d.length - 1 && (r -= d[idx]) > 0) idx++;
      cents.push(Z[idx].slice());
    }
    let labels = new Array(Z.length).fill(-1);
    for (let it = 0; it < maxIter; it++) {
      const next = Z.map(z => { let bi = 0, bd = Infinity; cents.forEach((c, i) => { const d = dist2(z, c); if (d < bd) { bd = d; bi = i; } }); return bi; });
      const changed = next.some((l, i) => l !== labels[i]);
      labels = next;
      for (let c = 0; c < k; c++) {
        const members = Z.filter((_, i) => labels[i] === c);
        if (members.length) cents[c] = members[0].map((_, j) => members.reduce((s, m) => s + m[j], 0) / members.length);
      }
      if (!changed) break;
    }
    const inertia = Z.reduce((s, z, i) => s + dist2(z, cents[labels[i]]), 0);
    if (!best || inertia < best.inertia - 1e-9) best = {labels, centroids: cents.map(c => c.slice()), inertia};
  }
  // Numérotation stable : clusters triés par taille décroissante.
  const sizes = best.centroids.map((_, c) => best.labels.filter(l => l === c).length);
  const order = sizes.map((_, c) => c).sort((a, b) => sizes[b] - sizes[a] || a - b), remap = new Map(order.map((c, i) => [c, i]));
  return {labels: best.labels.map(l => remap.get(l)), centroids: order.map(c => best.centroids[c]), inertia: best.inertia};
}

// Silhouette moyenne (distance euclidienne). Un point seul dans son cluster compte 0.
function silhouette(Z, labels) {
  const k = Math.max(...labels) + 1;
  const s = Z.map((z, i) => {
    const sum = new Array(k).fill(0), cnt = new Array(k).fill(0);
    Z.forEach((w, j) => { if (i !== j) { sum[labels[j]] += Math.sqrt(dist2(z, w)); cnt[labels[j]]++; } });
    if (!cnt[labels[i]]) return 0;
    const a = sum[labels[i]] / cnt[labels[i]];
    const b = Math.min(...sum.map((x, c) => (c !== labels[i] && cnt[c] ? x / cnt[c] : Infinity)));
    return b === Infinity ? 0 : (b - a) / Math.max(a, b);
  });
  return s.reduce((a, b) => a + b, 0) / s.length;
}

const quality = s => (s >= 0.5 ? 'forte' : s >= 0.25 ? 'modérée' : 'faible');

// Étiquette descriptive d'un centroïde : les deux écarts les plus marqués (|z| ≥ 0,5).
function describe(centroid) {
  const parts = centroid.map((z, j) => [z, FEATURES[j][1]]).filter(([z]) => Math.abs(z) >= 0.5)
    .sort((a, b) => Math.abs(b[0]) - Math.abs(a[0])).slice(0, 2).map(([z, l]) => l + (z > 0 ? ' élevé' : ' bas'));
  return parts.length ? parts.join(' · ') : 'Proche de la moyenne';
}

function teamDNA({matches, teamStats, season, phase = 'all', rounds = []}) {
  const phaseOf = new Map(rounds.map(r => [r.season_code + ':' + r.round_no, r.phase]));
  const scope = matches.filter(g => g.status === 'final' && (!season || g.season_code === season) && (phase === 'all' || phaseOf.get(g.season_code + ':' + g.round_no) === phase));
  const {rows, excluded} = buildObservations({matches: scope, teamStats});
  const dates = scope.map(g => g.played_on).filter(Boolean).sort();
  const base = {
    kind: 'team-dna', model_version: MODEL_VERSION, grain: 'équipe-match', season: season ?? null, phase,
    data_cutoff: dates.at(-1) ?? null, computed_at: new Date().toISOString(),
    features: FEATURES.map(([key, label]) => ({key, label})),
    coverage: {matches: scope.length, observations: rows.length, excluded: excluded.length, excluded_detail: excluded, teams: new Set(rows.map(r => r.team_code)).size},
  };
  if (rows.length < MIN_OBS) return {...base, status: 'insufficient', reason: `Moins de ${MIN_OBS} observations équipe-match exploitables (${rows.length}).`};

  const X = rows.map(r => FEATURES.map(([k]) => r.x[k]));
  const {Z, mean, sd} = standardize(X);
  const P = pca(Z);
  const scores = Z.map(P.project);
  const candidates = K_RANGE.filter(k => k < rows.length).map(k => {
    const km = kmeans(Z, k);
    return {k, km, silhouette: silhouette(Z, km.labels)};
  });
  const chosen = candidates.reduce((b, c) => (c.silhouette > b.silhouette + 1e-12 ? c : b));
  const names = nameClusters(chosen.km.centroids, FEATURES.map(([k]) => k), TEAM_ARCHETYPES);
  const loadings = Object.fromEntries(FEATURES.map(([key], j) => [key, P.components.map(c => c[j])]));

  const teams = [...new Set(rows.map(r => r.team_code))].sort().map(code => {
    const idx = rows.map((r, i) => (r.team_code === code ? i : -1)).filter(i => i >= 0);
    const zMean = FEATURES.map((_, j) => idx.reduce((s, i) => s + Z[i][j], 0) / idx.length);
    const share = {};
    for (const i of idx) share[chosen.km.labels[i]] = (share[chosen.km.labels[i]] ?? 0) + 1 / idx.length;
    const proj = P.project(zMean);
    return {team_code: code, n_games: idx.length, pc1: proj[0], pc2: proj[1], z: Object.fromEntries(FEATURES.map(([k], j) => [k, zMean[j]])), cluster_share: share};
  });

  const limits = ['Résultats descriptifs : ni causalité, ni recommandation automatique.', 'Noms des clusters attribués par règle à partir du profil moyen (archétype le plus proche, sans doublon) : ils résument le cluster, pas chacun de ses membres.', 'Clusters au grain équipe-match : un même club peut changer de cluster d’un match à l’autre.'];
  if (quality(chosen.silhouette) === 'faible') limits.unshift(`Séparation faible (silhouette ${chosen.silhouette.toFixed(2).replace('.', ',')}) : les clusters ne décrivent pas des styles stables.`);
  if (rows.length < 100) limits.push(`Petit échantillon (${rows.length} observations) : résultats sensibles à l’ajout de matchs.`);

  return {
    ...base, status: 'ok',
    method: {standardization: 'z-score, écart-type de population, calculé sur le périmètre saison/phase', pca: 'décomposition propre de la matrice de corrélation (Jacobi), signe : plus gros poids positif', kmeans: `k-means++, ${N_INIT} initialisations, graine ${SEED}, k = ${K_RANGE.join(', ')}, choix par silhouette moyenne`},
    standardization: {mean: Object.fromEntries(FEATURES.map(([k], j) => [k, mean[j]])), sd: Object.fromEntries(FEATURES.map(([k], j) => [k, sd[j]]))},
    pca: {explained_variance: P.explained, eigenvalues: P.eigenvalues, loadings},
    kmeans: {
      k: chosen.k, silhouette: chosen.silhouette, quality: quality(chosen.silhouette),
      candidates: candidates.map(c => ({k: c.k, silhouette: c.silhouette, inertia: c.km.inertia})),
      clusters: chosen.km.centroids.map((c, id) => ({id, name: names[id].name, name_score: names[id].score, label: describe(c), size: chosen.km.labels.filter(l => l === id).length, centroid_z: Object.fromEntries(FEATURES.map(([k], j) => [k, c[j]]))})),
    },
    observations: rows.map((r, i) => ({match_id: r.match_id, team_code: r.team_code, opponent: r.opponent, round_no: r.round_no, pc1: scores[i][0], pc2: scores[i][1], cluster_id: chosen.km.labels[i]})),
    teams, limits,
  };
}

module.exports = {teamDNA, buildObservations, standardize, jacobiEigen, pca, kmeans, silhouette, describe, rng, FEATURES, MODEL_VERSION};
