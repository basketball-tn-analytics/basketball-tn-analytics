// Probabilité de victoire avant match, validée chronologiquement (walk-forward par journée).
// Module pur : testé par tests/unit.mjs (dont un test de fuite temporelle), utilisé par api/models.js.
// Règle centrale : toute caractéristique d'un match n'utilise que des matchs joués STRICTEMENT avant
// la date de coupure ; aucun KPI du match prédit n'entre dans le modèle.
'use strict';

const MODEL_VERSION = 'prematch-1.1.0';
const ELO = {initial: 1500, k: 20, home: 60}; // paramètres fixés a priori, non ajustés sur les résultats testés
const LAMBDA = 1; // pénalité L2 (variables standardisées, constante non pénalisée)
const SHRINK = 3; // rétrécissement vers 0 : valeur × n / (n + 3)
const MIN_TRAIN = 20;
const FEATURES = [
  ['elo_diff', 'Écart Elo (/100)'],
  ['net_diff', 'Écart Net Rating'],
  ['efg_diff', 'Écart eFG% net'],
  ['tov_diff', 'Écart TOV% net'],
  ['orb_diff', 'Écart OREB% net'],
  ['ftr_diff', 'Écart FTA/FGA net'],
];

const num = v => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const fga = r => r.fg2_attempted + r.fg3_attempted;
const fgm = r => r.fg2_made + r.fg3_made;
const poss = r => fga(r) + 0.44 * r.ft_attempted - r.off_rebounds + r.turnovers;
const okBox = r => r && ['fg2_attempted', 'fg3_attempted', 'fg2_made', 'fg3_made', 'ft_attempted', 'off_rebounds', 'def_rebounds', 'turnovers'].every(k => num(r[k]) !== null) && fga(r) > 0 && poss(r) > 0;
const sigmoid = z => 1 / (1 + Math.exp(-z));
const clamp = p => Math.min(1 - 1e-6, Math.max(1e-6, p));

// Matchs exploitables, triés chronologiquement (date, journée, id).
function prepare({matches, teamStats, season}) {
  const box = new Map();
  for (const t of teamStats) box.set(t.match_id + ':' + t.team_code, t);
  return matches
    .filter(g => g.status === 'final' && (!season || g.season_code === season) && g.played_on && num(g.home_score) !== null && num(g.away_score) !== null && g.home_score !== g.away_score)
    .map(g => ({...g, hb: box.get(g.id + ':' + g.home_team), ab: box.get(g.id + ':' + g.away_team)}))
    .sort((a, b) => String(a.played_on).localeCompare(String(b.played_on)) || a.round_no - b.round_no || a.id - b.id);
}

// État des équipes calculé uniquement sur `past` (matchs déjà triés, tous antérieurs à la coupure).
function teamState(past) {
  const elo = new Map(), agg = new Map();
  const get = t => { if (!agg.has(t)) agg.set(t, {n: 0, nb: 0, pf: 0, pa: 0, poss: 0, efg: 0, efgA: 0, tov: 0, tovA: 0, orb: 0, orbA: 0, ftr: 0, ftrA: 0}); return agg.get(t); };
  for (const g of past) {
    const rh = elo.get(g.home_team) ?? ELO.initial, ra = elo.get(g.away_team) ?? ELO.initial;
    const exp = 1 / (1 + 10 ** (-(rh + ELO.home - ra) / 400)), res = g.home_score > g.away_score ? 1 : 0;
    elo.set(g.home_team, rh + ELO.k * (res - exp)); elo.set(g.away_team, ra - ELO.k * (res - exp));
    if (!okBox(g.hb) || !okBox(g.ab)) { get(g.home_team).n++; get(g.away_team).n++; continue; }
    const p = (poss(g.hb) + poss(g.ab)) / 2;
    for (const [t, me, op, pf, pa] of [[g.home_team, g.hb, g.ab, g.home_score, g.away_score], [g.away_team, g.ab, g.hb, g.away_score, g.home_score]]) {
      const s = get(t); s.n++; s.nb++; s.pf += pf; s.pa += pa; s.poss += p;
      s.efg += (fgm(me) + 0.5 * me.fg3_made) / fga(me); s.efgA += (fgm(op) + 0.5 * op.fg3_made) / fga(op);
      s.tov += me.turnovers / poss(me); s.tovA += op.turnovers / poss(op);
      s.orb += me.off_rebounds / Math.max(1, me.off_rebounds + op.def_rebounds); s.orbA += op.off_rebounds / Math.max(1, op.off_rebounds + me.def_rebounds);
      s.ftr += me.ft_attempted / fga(me); s.ftrA += op.ft_attempted / fga(op);
    }
  }
  const profile = t => {
    const s = agg.get(t), w = s && s.nb ? s.nb / (s.nb + SHRINK) : 0, m = k => (s && s.nb ? s[k] / s.nb : 0);
    return {
      elo: elo.get(t) ?? ELO.initial, games: s?.n ?? 0,
      net: s && s.poss ? w * 100 * (s.pf - s.pa) / s.poss : 0,
      efg: w * (m('efg') - m('efgA')), tov: w * (m('tov') - m('tovA')), orb: w * (m('orb') - m('orbA')), ftr: w * (m('ftr') - m('ftrA')),
    };
  };
  return {profile};
}

function features(home, away, st) {
  const h = st.profile(home), a = st.profile(away);
  return {x: [(h.elo + ELO.home - a.elo) / 100, h.net - a.net, 100 * (h.efg - a.efg), 100 * (h.tov - a.tov), 100 * (h.orb - a.orb), 100 * (h.ftr - a.ftr)], h, a};
}

// Caractéristiques de chaque match à partir des seuls matchs antérieurs à `cutoff` (exclu).
function featuresAt(games, cutoff, home, away) {
  return features(home, away, teamState(games.filter(g => g.played_on < cutoff)));
}

function solve(A, b) {
  const n = b.length, M = A.map((r, i) => [...r, b[i]]);
  for (let c = 0; c < n; c++) {
    let p = c; for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
    [M[c], M[p]] = [M[p], M[c]];
    if (Math.abs(M[c][c]) < 1e-12) return null;
    for (let r = 0; r < n; r++) if (r !== c) { const f = M[r][c] / M[c][c]; for (let k = c; k <= n; k++) M[r][k] -= f * M[c][k]; }
  }
  return M.map((r, i) => r[n] / r[i]);
}

// Régression logistique L2 (Newton/IRLS). Standardisation calculée sur l'entraînement uniquement.
function fitLogistic(X, y, lambda = LAMBDA) {
  const p = X[0].length, n = X.length;
  const mean = Array.from({length: p}, (_, j) => X.reduce((s, r) => s + r[j], 0) / n);
  const sd = mean.map((m, j) => Math.sqrt(X.reduce((s, r) => s + (r[j] - m) ** 2, 0) / n) || 1);
  const Z = X.map(r => [1, ...r.map((v, j) => (v - mean[j]) / sd[j])]);
  let beta = new Array(p + 1).fill(0);
  for (let it = 0; it < 50; it++) {
    const mu = Z.map(z => sigmoid(z.reduce((s, v, j) => s + v * beta[j], 0)));
    const g = beta.map((b, j) => Z.reduce((s, z, i) => s + z[j] * (y[i] - mu[i]), 0) - (j ? lambda * b : 0));
    const H = beta.map((_, j) => beta.map((__, k) => Z.reduce((s, z, i) => s + z[j] * z[k] * mu[i] * (1 - mu[i]), 0) + (j === k && j ? lambda : 0)));
    const step = solve(H, g); if (!step) break;
    beta = beta.map((b, j) => b + step[j]);
    if (Math.max(...step.map(Math.abs)) < 1e-8) break;
  }
  return {beta, mean, sd, predict: x => sigmoid(beta[0] + x.reduce((s, v, j) => s + beta[j + 1] * (v - mean[j]) / sd[j], 0))};
}

function metrics(preds) {
  if (!preds.length) return null;
  const n = preds.length;
  const acc = preds.filter(p => (p.p >= 0.5 ? 1 : 0) === p.y).length / n;
  const brier = preds.reduce((s, p) => s + (p.p - p.y) ** 2, 0) / n;
  const logLoss = -preds.reduce((s, p) => s + (p.y ? Math.log(clamp(p.p)) : Math.log(1 - clamp(p.p))), 0) / n;
  const bins = [0, 0.2, 0.4, 0.6, 0.8, 1.0001].slice(0, -1).map((lo, i, arr) => {
    const hi = i === arr.length - 1 ? 1.0001 : arr[i + 1], inBin = preds.filter(p => p.p >= lo && p.p < hi);
    return {from: lo, to: Math.min(hi, 1), n: inBin.length, mean_predicted: inBin.length ? inBin.reduce((s, p) => s + p.p, 0) / inBin.length : null, observed_rate: inBin.length ? inBin.filter(p => p.y).length / inBin.length : null};
  });
  return {n, accuracy: acc, correct: Math.round(acc * n), brier, log_loss: logLoss, calibration: bins};
}

// Validation walk-forward : pour chaque journée, entraînement sur les matchs antérieurs à sa première date.
function walkForward(games) {
  const examples = games.map(g => ({g, y: g.home_score > g.away_score ? 1 : 0, f: featuresAt(games, g.played_on, g.home_team, g.away_team)}));
  const rounds = [...new Set(games.map(g => g.round_no))].sort((a, b) => a - b);
  const out = {elo: [], net: [], logistic: []}, folds = [];
  for (const r of rounds) {
    const test = games.filter(g => g.round_no === r);
    const cutoff = test.map(g => g.played_on).sort()[0];
    const train = examples.filter(e => e.g.played_on < cutoff);
    if (train.length < MIN_TRAIN || new Set(train.map(e => e.y)).size < 2) continue;
    const st = teamState(games.filter(g => g.played_on < cutoff));
    const lr = fitLogistic(train.map(e => e.f.x), train.map(e => e.y));
    const netFit = fitLogistic(train.map(e => [e.f.x[1]]), train.map(e => e.y));
    for (const g of test) {
      const {x} = features(g.home_team, g.away_team, st), y = g.home_score > g.away_score ? 1 : 0;
      out.elo.push({match_id: g.id, p: 1 / (1 + 10 ** (-x[0] / 4)), y});
      out.net.push({match_id: g.id, p: netFit.predict([x[1]]), y});
      out.logistic.push({match_id: g.id, p: lr.predict(x), y});
    }
    folds.push({round_no: r, cutoff, n_train: train.length, n_test: test.length});
  }
  return {folds, predictions: out, examples};
}

function prediction({matches, teamStats, season, home, away}) {
  const games = prepare({matches, teamStats, season});
  const cutoff = games.at(-1)?.played_on ?? null;
  const base = {
    kind: 'prediction', model_version: MODEL_VERSION, season: season ?? null, data_cutoff: cutoff, computed_at: new Date().toISOString(),
    features: FEATURES.map(([key, label]) => ({key, label})),
    method: {
      elo: `Elo (départ ${ELO.initial}, K ${ELO.k}, avantage domicile ${ELO.home}), paramètres fixés a priori`,
      net: 'Logistique sur le seul écart de Net Rating d’avant-match (rétréci vers 0 : × n/(n+3))',
      logistic: `Logistique L2 (λ = ${LAMBDA}, constante = avantage du terrain non pénalisée) sur ${FEATURES.length} écarts d’avant-match ; standardisation apprise sur chaque fenêtre d’entraînement`,
      validation: `Walk-forward par journée : entraînement sur les matchs joués strictement avant la première date de la journée testée, au moins ${MIN_TRAIN} matchs ; un match = une observation`,
    },
    coverage: {matches: games.length, teams: new Set(games.flatMap(g => [g.home_team, g.away_team])).size, with_box: games.filter(g => okBox(g.hb) && okBox(g.ab)).length},
  };
  if (games.length < MIN_TRAIN + 2) return {...base, status: 'insufficient', reason: `Moins de ${MIN_TRAIN + 2} matchs finaux datés (${games.length}).`};
  const wf = walkForward(games);
  const validation = {scheme: 'walk-forward par journée', folds: wf.folds, models: Object.fromEntries(Object.entries(wf.predictions).map(([k, v]) => [k, metrics(v)]))};
  const limits = ['Probabilités indicatives : elles ne remplacent ni le scouting ni la décision du staff.', 'Aucune variable individuelle : le modèle n’attribue aucun résultat à un joueur.'];
  const nTest = validation.models.logistic?.n ?? 0;
  if (nTest < 100) limits.push(`Validation sur ${nTest} matchs seulement : écarts entre modèles et calibration à lire avec prudence.`);
  if (base.coverage.with_box < games.length) limits.push(`${games.length - base.coverage.with_box} match(s) sans box score complet : seuls Elo et le score y contribuent.`);
  // Modèle principal : critère fixé à l'avance = Brier le plus bas en validation walk-forward.
  const vm = validation.models, NAMES = {elo: 'Elo', net: 'Net Rating', logistic: 'Logistique L2'};
  const primary = ['net', 'logistic', 'elo'].filter(k => vm[k]).reduce((b, k) => (vm[k].brier < vm[b].brier - 1e-12 ? k : b));
  const fr = v => v.toFixed(3).replace('.', ',');
  if (primary !== 'logistic' && vm.logistic) limits.unshift(`Modèle principal : ${NAMES[primary]} (Brier ${fr(vm[primary].brier)}), car la logistique ne fait pas mieux en validation (Brier ${fr(vm.logistic.brier)}). Les trois modèles restent affichés ; un écart d’un ou deux matchs n’est pas significatif sur cet échantillon.`);
  const out = {...base, status: 'ok', primary_model: primary, primary_criterion: 'Brier le plus bas en validation walk-forward', validation, limits};

  if (home && away && home !== away) {
    const known = new Set(games.flatMap(g => [g.home_team, g.away_team]));
    if (!known.has(home) || !known.has(away)) return {...out, prediction: null, prediction_error: 'Équipe sans match dans la saison.'};
    const train = wf.examples;
    const lr = fitLogistic(train.map(e => e.f.x), train.map(e => e.y));
    const netFit = fitLogistic(train.map(e => [e.f.x[1]]), train.map(e => e.y));
    const st = teamState(games), f = features(home, away, st);
    out.prediction = {
      home, away, hypothetical: true, data_cutoff: cutoff, train_window: {from: games[0].played_on, to: cutoff}, n_train: train.length,
      model: primary,
      probability_home: null, // renseignée ci-dessous avec le modèle principal
      by_model: {elo: 1 / (1 + 10 ** (-f.x[0] / 4)), net: netFit.predict([f.x[1]]), logistic: lr.predict(f.x)},
      inputs: Object.fromEntries(FEATURES.map(([k], j) => [k, f.x[j]])),
      games_before: {[home]: f.h.games, [away]: f.a.games},
      coefficients: Object.fromEntries([['constante (domicile)', lr.beta[0]], ...FEATURES.map(([k], j) => [k, lr.beta[j + 1]])]),
    };
  }
  if (out.prediction) out.prediction.probability_home = out.prediction.by_model[primary];
  return out;
}

module.exports = {prediction, prepare, teamState, featuresAt, fitLogistic, walkForward, metrics, FEATURES, MODEL_VERSION, ELO};
