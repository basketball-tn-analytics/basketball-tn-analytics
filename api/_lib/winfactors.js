// Facteurs de victoire : ce qui accompagne la victoire dans un match de Pro A.
// Module pur (aucun accès réseau) : testé par tests/unit.mjs, utilisé par api/models.js.
// Grain : une observation = un match (point de vue de l'équipe à domicile), y = victoire à domicile.
// Les variables sont des ÉCARTS DU MATCH LUI-MÊME (domicile − extérieur) : modèle explicatif, pas une
// prédiction d'avant-match (voir predict.js pour cela). Association statistique, pas causalité.
'use strict';
const {fitLogistic} = require('./predict.js');
const {rng} = require('./teamdna.js');

const MODEL_VERSION = 'win-factors-1.0.0';
const MIN_GAMES = 30;
const LAMBDAS = [0.1, 0.3, 1, 3, 10, 30]; // pénalité L2 (variables standardisées), choisie par validation croisée interne ; plancher 0,1 contre la quasi-séparation (probabilités extrêmes)
const FOLDS = 5, REPEATS = 10, BOOT = 300, SEED = 7;
const CLOSE_GAP = 0.005; // écart de log loss sous lequel on garde le modèle le plus simple

const num = v => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const fga = r => r.fg2_attempted + r.fg3_attempted;
const fgm = r => r.fg2_made + r.fg3_made;
const tovPoss = r => fga(r) + 0.44 * r.ft_attempted + r.turnovers; // dénominateur du TOV% (Oliver)
const poss = r => fga(r) + 0.44 * r.ft_attempted - r.off_rebounds + r.turnovers;
const REQUIRED = ['points', 'fg2_made', 'fg2_attempted', 'fg3_made', 'fg3_attempted', 'ft_made', 'ft_attempted', 'off_rebounds', 'def_rebounds', 'assists', 'steals', 'turnovers', 'blocks', 'fouls'];
const complete = r => r && REQUIRED.every(k => num(r[k]) !== null) && fga(r) > 0 && fgm(r) > 0 && poss(r) > 0;

// Indicateurs d'une équipe dans un match (me) face à son adversaire (op). Pourcentages en points (0–100).
function teamKpis(me, op) {
  const p = (poss(me) + poss(op)) / 2;
  return {
    efg: 100 * (fgm(me) + 0.5 * me.fg3_made) / fga(me),
    tov: 100 * me.turnovers / tovPoss(me),
    orb: 100 * me.off_rebounds / Math.max(1, me.off_rebounds + op.def_rebounds),
    drb: 100 * me.def_rebounds / Math.max(1, me.def_rebounds + op.off_rebounds),
    ftr: 100 * me.ft_attempted / fga(me),
    ts: 100 * me.points / (2 * (fga(me) + 0.44 * me.ft_attempted)),
    tpar: 100 * me.fg3_attempted / fga(me),
    ast: 100 * me.assists / fgm(me),
    stl: 100 * me.steals / p,
    blk: op.fg2_attempted > 0 ? 100 * me.blocks / op.fg2_attempted : 0,
    pf: 100 * me.fouls / p,
    ortg: 100 * me.points / p,
    tp_pct: me.fg3_attempted > 0 ? 100 * me.fg3_made / me.fg3_attempted : null,
    ft_pct: me.ft_attempted > 0 ? 100 * me.ft_made / me.ft_attempted : null,
    // volumes bruts, pour convertir un levier en actions concrètes
    _fga: fga(me), _fgm: fgm(me), _tovPoss: tovPoss(me), _orbChances: me.off_rebounds + op.def_rebounds, _poss: p,
  };
}

// Variables des modèles (écart domicile − extérieur, en points de %, ou /100 possessions).
const FOUR = [
  ['efg', 'Écart eFG%', 'Adresse pondérée (un 3 points vaut 1,5 tir)'],
  ['tov', 'Écart TOV%', 'Pertes de balle par possession utilisée (plus bas = mieux)'],
  ['orb', 'Écart OREB%', 'Rebond offensif ; l’écart inclut aussi le rebond défensif (DRB% = 100 − OREB% adverse)'],
  ['ftr', 'Écart FTA/FGA', 'Lancers francs obtenus par tir tenté'],
];
const EXTRA = [
  ['tpar', 'Écart 3PA/FGA', 'Part des tirs pris à 3 points'],
  ['ast', 'Écart AST/FGM', 'Part des paniers assistés'],
  ['stl', 'Écart STL /100 poss.', 'Interceptions par 100 possessions'],
  ['blk', 'Écart BLK% (sur 2PA adverses)', 'Contres sur tirs à 2 adverses'],
  ['pf', 'Écart fautes /100 poss.', 'Fautes commises par 100 possessions'],
];
const MODELS = {
  base: {label: 'Avantage du terrain seul', features: []},
  four: {label: 'Four Factors', features: FOUR},
  advanced: {label: 'Four Factors + KPIs avancés', features: [...FOUR, ...EXTRA]},
};
// Indicateurs écartés du modèle multivarié, avec la raison (affichée telle quelle).
const EXCLUDED = [
  ['ortg', 'ORtg / DRtg / Net Rating', 'Ce sont les points ramenés aux possessions : l’équipe qui a le meilleur ORtg du match gagne toujours. Les mettre dans le modèle reviendrait à expliquer le score par le score.'],
  ['ts', 'TS%', 'Combinaison de l’adresse (eFG%) et des lancers francs (FTA/FGA, LF%) : redondant avec les Four Factors (voir VIF).'],
  ['drb', 'DRB%', 'Déjà contenu dans l’écart OREB% : DRB% d’une équipe = 100 − OREB% de son adversaire.'],
  ['pace', 'Rythme', 'Identique pour les deux équipes d’un même match : il ne peut pas départager le vainqueur.'],
];
// Duels « qui gagne cet indicateur gagne-t-il le match ? » (sens : +1 plus haut = mieux, −1 plus bas = mieux, 0 sans sens a priori).
const DUELS = [
  ['efg', 'eFG%', 1], ['ts', 'TS%', 1], ['tov', 'TOV%', -1], ['orb', 'OREB%', 1], ['ftr', 'FTA/FGA', 1],
  ['tp_pct', '3P%', 1], ['ft_pct', 'LF%', 1], ['ast', 'AST/FGM', 1], ['stl', 'STL /100 poss.', 1], ['blk', 'BLK%', 1],
  ['pf', 'Fautes /100 poss.', -1], ['tpar', '3PA/FGA', 0],
];

// Observations match par match ; chaque exclusion est tracée avec sa raison.
function buildGames({matches, teamStats, season, phase = 'all', rounds = []}) {
  const phaseOf = new Map(rounds.map(r => [r.season_code + ':' + r.round_no, r.phase]));
  const box = new Map(teamStats.map(t => [t.match_id + ':' + t.team_code, t]));
  const games = [], excluded = [];
  const scope = matches.filter(g => g.status === 'final' && (!season || g.season_code === season) && (phase === 'all' || phaseOf.get(g.season_code + ':' + g.round_no) === phase));
  for (const g of scope) {
    const hb = box.get(g.id + ':' + g.home_team), ab = box.get(g.id + ':' + g.away_team);
    if (num(g.home_score) === null || num(g.away_score) === null || g.home_score === g.away_score) { excluded.push({match_id: g.id, reason: 'score final manquant ou nul'}); continue; }
    if (!complete(hb) || !complete(ab)) { excluded.push({match_id: g.id, reason: 'box score équipe incomplet'}); continue; }
    const h = teamKpis(hb, ab), a = teamKpis(ab, hb);
    games.push({match_id: g.id, round_no: g.round_no, played_on: g.played_on ?? null, home: g.home_team, away: g.away_team, y: g.home_score > g.away_score ? 1 : 0, h, a});
  }
  return {games, excluded, scope: scope.length};
}

const diffRow = (g, feats) => feats.map(([k]) => g.h[k] - g.a[k]);
const clampP = p => Math.min(1 - 1e-6, Math.max(1e-6, p));
const logLoss = (p, y) => -(y ? Math.log(clampP(p)) : Math.log(1 - clampP(p)));
const sigmoid = z => 1 / (1 + Math.exp(-z));
const mean = xs => xs.reduce((s, x) => s + x, 0) / xs.length;
const sdOf = xs => { const m = mean(xs); return Math.sqrt(xs.reduce((s, x) => s + (x - m) ** 2, 0) / Math.max(1, xs.length - 1)); };
const quantile = (xs, q) => { const a = [...xs].sort((x, y) => x - y), i = (a.length - 1) * q, lo = Math.floor(i); return a[lo] + (a[Math.min(lo + 1, a.length - 1)] - a[lo]) * (i - lo); };

// Plis stratifiés sur y (victoires / défaites réparties), graine fixe.
function folds(y, k, rand) {
  const idx = [[], []];
  y.forEach((v, i) => idx[v].push(i));
  const out = Array.from({length: k}, () => []);
  for (const group of idx) {
    for (let i = group.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [group[i], group[j]] = [group[j], group[i]]; }
    group.forEach((v, i) => out[i % k].push(v));
  }
  return out;
}

// Modèle sans variable : constante = fréquence des victoires à domicile.
function fit(X, y, lambda) {
  if (!X[0].length) { const p = Math.min(0.99, Math.max(0.01, mean(y))); return {beta: [Math.log(p / (1 - p))], mean: [], sd: [], predict: () => p}; }
  return fitLogistic(X, y, lambda);
}

// Log loss moyenne en validation croisée k plis (une seule répétition) pour un λ donné.
function cvLoss(X, y, lambda, rand, k = FOLDS) {
  const fs = folds(y, k, rand); let s = 0;
  for (const test of fs) {
    const inTest = new Set(test), tr = X.map((_, i) => i).filter(i => !inTest.has(i));
    if (new Set(tr.map(i => y[i])).size < 2) continue;
    const m = fit(tr.map(i => X[i]), tr.map(i => y[i]), lambda);
    for (const i of test) s += logLoss(m.predict(X[i]), y[i]);
  }
  return s / X.length;
}

// λ choisi par validation croisée interne (5 plis, 2 répétitions).
function chooseLambda(X, y, rand) {
  if (!X[0].length) return null;
  let best = null;
  for (const l of LAMBDAS) {
    const loss = (cvLoss(X, y, l, rand) + cvLoss(X, y, l, rand)) / 2;
    if (!best || loss < best.loss - 1e-12) best = {lambda: l, loss};
  }
  return best.lambda;
}

// Plis externes partagés par tous les modèles (comparaison appariée), graine fixe.
function outerFolds(y, seed) {
  const rand = rng(seed), out = [];
  for (let r = 0; r < REPEATS; r++) out.push(...folds(y, FOLDS, rand));
  return out;
}

// Validation croisée répétée imbriquée : λ choisi DANS chaque pli d'entraînement (pas de fuite).
function nestedCV(X, y, outer, seed) {
  const rand = rng(seed), preds = [], foldLoss = [];
  for (const test of outer) {
    const inTest = new Set(test), tr = X.map((_, i) => i).filter(i => !inTest.has(i));
    const Xt = tr.map(i => X[i]), yt = tr.map(i => y[i]);
    const m = fit(Xt, yt, chooseLambda(Xt, yt, rand));
    const ps = test.map(i => ({p: m.predict(X[i]), y: y[i]}));
    preds.push(...ps);
    foldLoss.push(mean(ps.map(q => logLoss(q.p, q.y))));
  }
  const n = preds.length;
  return {
    log_loss: mean(preds.map(q => logLoss(q.p, q.y))),
    log_loss_sd: sdOf(foldLoss),
    brier: preds.reduce((s, q) => s + (q.p - q.y) ** 2, 0) / n,
    accuracy: preds.filter(q => (q.p >= 0.5 ? 1 : 0) === q.y).length / n,
    folds: foldLoss.length,
    fold_loss: foldLoss,
  };
}

// Écart apparié de log loss entre deux modèles sur les mêmes plis, avec l'erreur type corrigée
// de Nadeau et Bengio (les plis répétés se recouvrent : l'erreur type naïve serait trop optimiste).
function pairedGain(a, b) {
  const d = a.fold_loss.map((v, i) => v - b.fold_loss[i]), J = d.length, s2 = sdOf(d) ** 2;
  return {mean: mean(d), se: Math.sqrt((1 / J + 1 / (FOLDS - 1)) * s2), folds: J, better_folds: d.filter(x => x > 0).length};
}

// Facteur d'inflation de la variance (VIF) : 1 / (1 − R²) de chaque variable sur les autres (MCO).
function vif(X) {
  const p = X[0].length;
  return Array.from({length: p}, (_, j) => {
    const yj = X.map(r => r[j]), others = X.map(r => [1, ...r.filter((_, k) => k !== j)]);
    const q = others[0].length;
    const A = Array.from({length: q}, (_, a) => Array.from({length: q}, (_, b) => others.reduce((s, r) => s + r[a] * r[b], 0) + (a === b && a ? 1e-9 : 0)));
    const b = Array.from({length: q}, (_, a) => others.reduce((s, r, i) => s + r[a] * yj[i], 0));
    const coef = solveSym(A, b); if (!coef) return null;
    const my = mean(yj), sst = yj.reduce((s, v) => s + (v - my) ** 2, 0);
    const sse = others.reduce((s, r, i) => s + (yj[i] - r.reduce((t, v, k) => t + v * coef[k], 0)) ** 2, 0);
    const r2 = sst > 0 ? 1 - sse / sst : 1;
    return r2 >= 1 - 1e-12 ? Infinity : 1 / (1 - r2);
  });
}
function solveSym(A, b) {
  const n = b.length, M = A.map((r, i) => [...r, b[i]]);
  for (let c = 0; c < n; c++) {
    let p = c; for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
    [M[c], M[p]] = [M[p], M[c]];
    if (Math.abs(M[c][c]) < 1e-12) return null;
    for (let r = 0; r < n; r++) if (r !== c) { const f = M[r][c] / M[c][c]; for (let k = c; k <= n; k++) M[r][k] -= f * M[c][k]; }
  }
  return M.map((r, i) => r[n] / r[i]);
}

// Coefficients sur l'échelle d'origine : logit = constante (avantage du terrain) + Σ b_j × écart_j.
function rawCoefficients(m) {
  const b = m.sd.map((s, j) => m.beta[j + 1] / s);
  return {intercept: m.beta[0] - b.reduce((t, v, j) => t + v * m.mean[j], 0), b};
}

// Ré-échantillonnage des matchs (bootstrap), λ fixé : intervalles des coefficients et des leviers.
function bootstrap(X, y, lambda, seed) {
  const rand = rng(seed), out = [];
  for (let r = 0; r < BOOT; r++) {
    const idx = X.map(() => Math.floor(rand() * X.length));
    const yb = idx.map(i => y[i]); if (new Set(yb).size < 2) continue;
    const m = fit(idx.map(i => X[i]), yb, lambda);
    out.push({std: m.beta.slice(1), raw: rawCoefficients(m)});
  }
  return out;
}

const interval = xs => (xs.length ? {low: quantile(xs, 0.05), high: quantile(xs, 0.95)} : null);

function fitModel(key, games, outer, seed) {
  const feats = MODELS[key].features, X = games.map(g => diffRow(g, feats)), y = games.map(g => g.y);
  const cv = nestedCV(X, y, outer, seed);
  if (!feats.length) return {key, label: MODELS[key].label, features: [], cv};
  const lambda = chooseLambda(X, y, rng(seed + 1));
  const m = fit(X, y, lambda), raw = rawCoefficients(m), boot = bootstrap(X, y, lambda, seed + 2);
  const v = vif(X);
  return {
    key, label: MODELS[key].label, lambda, cv, _raw: raw, _boot: boot,
    home_advantage_logit: raw.intercept,
    coefficients: feats.map(([k, label, help], j) => {
      const iv = interval(boot.map(s => s.std[j])), rv = interval(boot.map(s => s.raw.b[j]));
      return {key: k, label, help, std: m.beta[j + 1], std_interval: iv, per_point: raw.b[j], per_point_interval: rv, odds_per_point: Math.exp(raw.b[j]), vif: v[j],
        robust: iv ? (iv.low > 0 || iv.high < 0) : false, sd_feature: m.sd[j], mean_feature: m.mean[j]};
    }),
  };
}

// Leviers (Four Factors) traduits en actions concrètes par match. Effet moyen sur les matchs réels de
// l'équipe (domicile/extérieur compris) : « si chaque match avait eu cette action en plus ».
// amount(t) : variation de l'écart du facteur, en points, à partir des volumes moyens de l'équipe.
const LEVERS = [
  {key: 'efg_off', feature: 'efg', side: 'attaque', text: '+2 paniers à 2 points réussis', amount: t => 100 * 2 / t.own._fga},
  {key: 'efg_def', feature: 'efg', side: 'défense', text: '−2 paniers à 2 points concédés', amount: t => 100 * 2 / t.opp._fga},
  {key: 'tov_off', feature: 'tov', side: 'attaque', text: '−3 pertes de balle', amount: t => -100 * 3 / t.own._tovPoss},
  {key: 'tov_def', feature: 'tov', side: 'défense', text: '+3 pertes de balle provoquées', amount: t => -100 * 3 / t.opp._tovPoss}, // TOV% adverse en hausse : l'écart (nous − eux) baisse
  {key: 'orb_off', feature: 'orb', side: 'attaque', text: '+3 rebonds offensifs', amount: t => 100 * 3 / t.own._orbChances},
  {key: 'orb_def', feature: 'orb', side: 'défense', text: '+3 rebonds défensifs', amount: t => 100 * 3 / t.opp._orbChances},
  {key: 'ftr_off', feature: 'ftr', side: 'attaque', text: '+4 lancers francs obtenus', amount: t => 100 * 4 / t.own._fga},
  {key: 'ftr_def', feature: 'ftr', side: 'défense', text: '−4 lancers francs concédés', amount: t => 100 * 4 / t.opp._fga},
];
// Sens « favorable » de chaque indicateur pour l'équipe qui le produit : TOV% plus bas = mieux.
const GOOD = {efg: 1, tov: -1, orb: 1, ftr: 1};
const avgKpis = rows => Object.fromEntries(Object.keys(rows[0]).map(k => [k, mean(rows.map(r => r[k]).filter(v => v !== null))]));
// Unités concrètes par match correspondant à un écart de `points` sur un facteur.
const UNITS = {efg: (v, pts) => pts * v._fga / 200, tov: (v, pts) => pts * v._tovPoss / 100, orb: (v, pts) => pts * v._orbChances / 100, ftr: (v, pts) => pts * v._fga / 100};

function teamLevers(games, model) {
  const feats = FOUR.map(([k]) => k), idx = Object.fromEntries(feats.map((k, j) => [k, j]));
  const per = new Map();
  const entry = t => { if (!per.has(t)) per.set(t, {own: [], opp: [], obs: [], wins: 0}); return per.get(t); };
  for (const g of games) {
    for (const [t, me, op, s, won] of [[g.home, g.h, g.a, 1, g.y], [g.away, g.a, g.h, -1, 1 - g.y]]) {
      const e = entry(t); e.own.push(me); e.opp.push(op); e.wins += won;
      e.obs.push({s, x: feats.map(k => me[k] - op[k])}); // s : +1 domicile, −1 extérieur
    }
  }
  const teams = [...per.keys()].sort();
  const profiles = teams.map(t => ({team: t, own: avgKpis(per.get(t).own), opp: avgKpis(per.get(t).opp)}));
  // Référence « top 25 % » de la ligue pour chaque facteur, en attaque (own) et en défense (opp).
  const q75 = (k, side) => { const vals = profiles.map(p => p[side][k]); return quantile(vals, (side === 'own' ? GOOD[k] : -GOOD[k]) > 0 ? 0.75 : 0.25); };
  // Probabilité de victoire de l'équipe dans un match : logit = s × avantage du terrain + Σ b × écart (point de vue équipe).
  const p = (raw, o, j, delta) => sigmoid(o.s * raw.intercept + o.x.reduce((t, v, i) => t + raw.b[i] * (v + (i === j ? delta : 0)), 0));
  const avgGain = (raw, obs, j, delta) => mean(obs.map(o => p(raw, o, j, delta) - p(raw, o, j, 0)));
  const closeGain = (raw, j, delta) => sigmoid(raw.b[j] * delta) - 0.5;
  const evalLever = (obs, feature, delta) => {
    const j = idx[feature], gain = avgGain(model._raw, obs, j, delta);
    return {
      delta_points: delta, gain, gain_interval: interval(model._boot.map(s => avgGain(s.raw, obs, j, delta))),
      extra_wins: gain * obs.length,
      close_game_gain: closeGain(model._raw, j, delta), close_game_interval: interval(model._boot.map(s => closeGain(s.raw, j, delta))),
    };
  };
  return profiles.map(t => {
    const e = per.get(t.team);
    const fitted = mean(e.obs.map(o => p(model._raw, o, 0, 0)));
    const levers = LEVERS.map(l => ({key: l.key, feature: l.feature, side: l.side, action: l.text, ...evalLever(e.obs, l.feature, l.amount(t))}));
    const gaps = [];
    for (const k of feats) for (const side of ['own', 'opp']) {
      const target = q75(k, side), cur = t[side][k], dir = side === 'own' ? GOOD[k] : -GOOD[k];
      const shortfall = dir * (target - cur); if (!(shortfall > 1e-9)) continue;
      // Rattraper le top 25 % : l'écart du match bouge de (cible − actuel) en attaque, de −(cible − actuel) en défense.
      gaps.push({feature: k, side: side === 'own' ? 'attaque' : 'défense', current: cur, target, units_per_game: UNITS[k](t[side], shortfall), ...evalLever(e.obs, k, side === 'own' ? target - cur : cur - target)});
    }
    gaps.sort((a, b) => b.gain - a.gain);
    const best = [...levers].sort((a, b) => b.gain - a.gain)[0];
    return {
      team_code: t.team, n_games: e.obs.length, wins: e.wins, fitted_win_rate: fitted,
      profile: Object.fromEntries(feats.map(k => [k, {own: t.own[k], opp: t.opp[k], diff: t.own[k] - t.opp[k], league_top25_own: q75(k, 'own'), league_top25_opp: q75(k, 'opp')}])),
      volumes: {fga: t.own._fga, opp_fga: t.opp._fga, tov_poss: t.own._tovPoss, opp_tov_poss: t.opp._tovPoss, orb_chances: t.own._orbChances, opp_orb_chances: t.opp._orbChances},
      levers, best_lever: best?.key ?? null, gaps: gaps.slice(0, 3),
    };
  });
}

// Duels : quand une équipe fait mieux que son adversaire sur un indicateur, combien de fois gagne-t-elle ?
function wilson(k, n, z = 1.645) {
  if (!n) return null;
  const p = k / n, d = 1 + z * z / n, c = (p + z * z / (2 * n)) / d, h = z * Math.sqrt(p * (1 - p) / n + z * z / (4 * n * n)) / d;
  return {low: c - h, high: c + h};
}
function duels(games) {
  return DUELS.map(([k, label, dir]) => {
    let n = 0, w = 0;
    for (const g of games) {
      const a = g.h[k], b = g.a[k]; if (a === null || b === null || Math.abs(a - b) < 1e-9) continue;
      const homeBetter = dir >= 0 ? a > b : a < b; n++; if ((homeBetter ? 1 : 0) === g.y) w++;
    }
    return {key: k, label, direction: dir, n, wins: w, win_rate: n ? w / n : null, interval: wilson(w, n)};
  });
}

function winFactors({matches, teamStats, rounds = [], season, phase = 'all'}) {
  const {games, excluded, scope} = buildGames({matches, teamStats, rounds, season, phase});
  const base = {
    kind: 'win-factors', model_version: MODEL_VERSION, grain: 'match (point de vue domicile)', season: season ?? null, phase,
    data_cutoff: games.map(g => g.played_on).filter(Boolean).sort().at(-1) ?? null, computed_at: new Date().toISOString(),
    coverage: {matches_in_scope: scope, games: games.length, excluded: excluded.length, excluded_detail: excluded, home_wins: games.filter(g => g.y).length},
  };
  if (games.length < MIN_GAMES || new Set(games.map(g => g.y)).size < 2) return {...base, status: 'insufficient', reason: `Moins de ${MIN_GAMES} matchs exploitables (${games.length}).`};

  const outer = outerFolds(games.map(g => g.y), SEED);
  const fitted = Object.fromEntries(Object.keys(MODELS).map((k, i) => [k, fitModel(k, games, outer, SEED + 100 * (i + 1))]));
  // Critère fixé à l'avance : les KPIs avancés ne sont retenus que si leur gain de log loss en validation
  // croisée imbriquée (mêmes plis) dépasse CLOSE_GAP ET 1,645 erreur type corrigée ; sinon le modèle le plus simple.
  const ll = k => fitted[k].cv.log_loss;
  const gain = pairedGain(fitted.four.cv, fitted.advanced.cv);
  const primary = gain.mean > CLOSE_GAP && gain.mean > 1.645 * gain.se ? 'advanced' : 'four';

  // VIF des variables du modèle avancé, et celui que TS% aurait s'il y était ajouté (redondance avec eFG% + FTA/FGA).
  const adv = [...FOUR, ...EXTRA], vAdv = vif(games.map(g => diffRow(g, adv))), vTs = vif(games.map(g => diffRow(g, [...adv, ['ts']])));
  const vifTable = [...adv.map(([k, label], j) => ({key: k, label, vif: vAdv[j], in_model: true})), {key: 'ts', label: 'Écart TS% (si ajouté)', vif: vTs.at(-1), in_model: false, efg_vif_with_ts: vTs[0]}];

  const levers = teamLevers(games, fitted.four);
  const clean = m => { const {_raw, _boot, ...rest} = m; return {...rest, cv: {...m.cv, fold_loss: undefined}, bootstrap_samples: _boot?.length ?? 0}; };
  const limits = [
    'Association statistique dans le match lui-même, pas une prédiction d’avant-match ni une preuve de causalité : bien tirer et bien gagner vont ensemble, mais le modèle ne dit pas comment y arriver.',
    `${games.length} matchs : intervalles à 90 % par ré-échantillonnage des matchs (bootstrap, ${BOOT} tirages). Un levier dont l’intervalle est large est à lire comme une piste, pas comme un chiffre.`,
    'Leviers calculés « toutes choses égales par ailleurs » : effet moyen de l’action ajoutée à chacun des matchs réels de l’équipe. Une équipe qui gagne déjà presque tout a peu à gagner : la colonne « match serré » donne l’effet sur un match à 50/50.',
    'Les KPIs avancés passent par les Four Factors (une interception est aussi une perte adverse, un contre un tir raté) : les leviers chiffrés restent sur les Four Factors.',
  ];
  const f3 = v => v.toFixed(3).replace('.', ',');
  limits.push(primary === 'four'
    ? `Les KPIs avancés n’améliorent pas nettement la validation croisée (log loss ${f3(ll('advanced'))} contre ${f3(ll('four'))}, gain ${f3(gain.mean)} ± ${f3(gain.se)}) : le modèle Four Factors, plus simple, reste le modèle principal.`
    : `Les KPIs avancés améliorent la validation croisée (log loss ${f3(ll('advanced'))} contre ${f3(ll('four'))}, gain ${f3(gain.mean)} ± ${f3(gain.se)}) : ils apportent une information que les Four Factors n’ont pas.`);
  limits.push('Fautes : une partie vient des fautes volontaires de fin de match, ce qui brouille leur lecture.');
  if (excluded.length) limits.push(`${excluded.length} match(s) exclu(s) : ${[...new Set(excluded.map(e => e.reason))].join(', ')}.`);

  return {
    ...base, status: 'ok', primary_model: primary, primary_criterion: `Four Factors par défaut ; KPIs avancés retenus seulement si leur gain de log loss en validation croisée imbriquée (mêmes ${REPEATS} × ${FOLDS} plis) dépasse ${CLOSE_GAP} et 1,645 erreur type corrigée`,
    advanced_gain: gain,
    method: {
      model: 'Régression logistique L2 (IRLS) sur les écarts du match, domicile − extérieur ; constante non pénalisée = avantage du terrain',
      standardization: 'z-score appris sur chaque échantillon d’entraînement',
      lambda: `choisi par validation croisée interne 5 plis parmi ${LAMBDAS.join(', ')}`,
      validation: `validation croisée stratifiée répétée (${REPEATS} × ${FOLDS} plis), imbriquée : λ choisi dans chaque pli d’entraînement`,
      uncertainty: `bootstrap des matchs (${BOOT} tirages, λ fixé), intervalles 5 %–95 %`,
      collinearity: 'VIF (1/(1−R²)) de chaque écart sur les autres ; au-delà de 5 la variable est largement redondante',
    },
    models: Object.fromEntries(Object.entries(fitted).map(([k, m]) => [k, clean(m)])),
    vif: vifTable,
    excluded_kpis: EXCLUDED.map(([key, label, reason]) => ({key, label, reason})),
    duels: duels(games),
    teams: levers,
    limits,
  };
}

module.exports = {winFactors, buildGames, teamKpis, nestedCV, outerFolds, pairedGain, vif, folds, duels, wilson, MODELS, LEVERS, MODEL_VERSION, MIN_GAMES};
