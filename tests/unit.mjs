// Tests unitaires sans dépendance (node tests/unit.mjs).
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFileSync} from 'node:fs';
import {phaseLabel, comparePhases, isKnownPhase, normalizePhase, playoffRound, playoutRound, latestRound, roundTag} from '../public/phases.js';
import {mockData} from './mock-data.mjs';
import * as idn from '../pipeline/identity.mjs';
import {coverage, reportUrl, methodScreen} from '../public/method.js';
import {memoryStore} from './fan-store.mjs';
import {roundSummary, evaluation, fixtureRoundSummary} from '../public/home.js';
import {appearances, toggleFavorite, search as globalSearch, fold} from '../public/appearances.js';
import {project, phi} from '../public/projection.js';
import {chronological, splitTeamRows} from '../public/standings.js';
import {AR, EN, translateText, setTeamCodes} from '../public/i18n.js';
import {UI} from '../public/i18n-ui.js';
import {renderBody, localized, crestCols, sourceList} from '../public/news.js';
import {chartHtml} from '../public/newscharts.js';
import {matchFacts, storyline, keyFactor, storyAngle, writeAnalysis, matchCharts, sparkline} from '../public/matchstory.js';
import {roundFacts, writeRoundAnalysis, roundCharts, roundHeadline} from '../public/roundstory.js';
import {competitionOf, seasonsOf, competitionOptions, teamsOf, normalizeScope} from '../public/competitions.js';

const require = createRequire(import.meta.url);
const dna = require('../api/_lib/teamdna.js');
const pm = require('../api/_lib/predict.js');
const pdna = require('../api/_lib/playerdna.js');
const arch = require('../api/_lib/archetypes.js');
const wf = require('../api/_lib/winfactors.js');
const close = (a, b, eps = 1e-9, msg) => assert.ok(Math.abs(a - b) <= eps, msg ?? `${a} ≉ ${b}`);

let n = 0;
const test = (name, fn) => { fn(); n++; };

test('phases connues traduites, variantes d’écriture comprises', () => {
  assert.equal(phaseLabel('regular'), 'Saison régulière');
  assert.equal(phaseLabel('Regular Season'), 'Saison régulière');
  assert.equal(phaseLabel('saison régulière'), 'Saison régulière');
  assert.equal(phaseLabel('play-offs'), 'Play-offs');
  assert.equal(phaseLabel('PLAYOFFS'), 'Play-offs');
  assert.equal(phaseLabel('play-out'), 'Play-out');
  assert.equal(phaseLabel('final'), 'Finale');
  // Codes réels relevés sur Supabase (2026-11-30) : aller, retour, regular, playoffs, semifinals, third_place.
  assert.equal(phaseLabel('aller'), 'Phase aller');
  assert.equal(phaseLabel('retour'), 'Phase retour');
  assert.equal(phaseLabel('semifinals'), 'Demi-finales');
  assert.equal(phaseLabel('third_place'), 'Match(s) pour la 3e place');
});

test('code inconnu conservé tel quel, code vide signalé', () => {
  assert.equal(phaseLabel('poule_A'), 'poule_A');
  assert.equal(isKnownPhase('poule_A'), false);
  assert.equal(phaseLabel(''), 'Phase non renseignée');
  assert.equal(phaseLabel(null), 'Phase non renseignée');
});

test('normalisation stable', () => {
  assert.equal(normalizePhase(' Play – Off '), 'play_off');
});

test('ordre de compétition puis inconnues par ordre alphabétique', () => {
  const sorted = ['zeta', 'playoffs', 'final', 'regular', 'alpha', 'play-out'].sort(comparePhases);
  assert.deepEqual(sorted, ['regular', 'playoffs', 'final', 'play-out', 'alpha', 'zeta']);
  assert.deepEqual(['retour', 'aller'].sort(comparePhases), ['aller', 'retour']);
  assert.deepEqual(['third_place', 'final', 'semifinals', 'playoffs', 'regular'].sort(comparePhases), ['regular', 'playoffs', 'semifinals', 'third_place', 'final']);
});

// ---- ADN d'équipe (ACP + K-means) ----
test('Jacobi : valeurs propres connues', () => {
  const {values, vectors} = dna.jacobiEigen([[2, 1], [1, 2]]);
  close(values[0], 3); close(values[1], 1);
  close(Math.abs(vectors[0][0]), Math.SQRT1_2, 1e-9);
});

test('standardisation : moyenne 0, écart-type 1, variable constante à 0', () => {
  const {Z} = dna.standardize([[1, 5], [2, 5], [3, 5]]);
  close(Z.reduce((s, r) => s + r[0], 0), 0);
  close(Math.sqrt(Z.reduce((s, r) => s + r[0] ** 2, 0) / 3), 1);
  assert.ok(Z.every(r => r[1] === 0));
});

test('ACP : variance expliquée = 1, composantes orthonormées, axe principal retrouvé', () => {
  const X = Array.from({length: 50}, (_, i) => [i, 2 * i + (i % 3), (i * 7) % 5]);
  const P = dna.pca(dna.standardize(X).Z);
  close(P.explained.reduce((a, b) => a + b, 0), 1, 1e-9);
  for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) close(P.components[a].reduce((s, x, j) => s + x * P.components[b][j], 0), a === b ? 1 : 0, 1e-8);
  assert.ok(P.explained[0] > 0.6, 'les deux premières variables corrélées dominent PC1');
});

test('K-means + silhouette : deux groupes séparés, résultat reproductible', () => {
  const pts = [...Array.from({length: 15}, (_, i) => [0 + (i % 3) * 0.1, (i % 5) * 0.1]), ...Array.from({length: 15}, (_, i) => [10 + (i % 3) * 0.1, 10 + (i % 5) * 0.1])];
  const a = dna.kmeans(pts, 2), b = dna.kmeans(pts, 2);
  assert.deepEqual(a.labels, b.labels);
  assert.equal(new Set(a.labels.slice(0, 15)).size, 1);
  assert.notEqual(a.labels[0], a.labels[29]);
  assert.ok(dna.silhouette(pts, a.labels) > 0.9);
});

test('observations : calculs exacts et anomalie AST > FGM exclue', () => {
  const t = {match_id: 1, team_code: 'A', seconds_played: 12000, fg2_made: 20, fg2_attempted: 40, fg3_made: 10, fg3_attempted: 30, ft_attempted: 20, off_rebounds: 10, def_rebounds: 30, turnovers: 12, assists: 18};
  const o = {...t, team_code: 'B', assists: 40};
  const {rows, excluded} = dna.buildObservations({matches: [{id: 1, home_team: 'A', away_team: 'B', round_no: 1}], teamStats: [t, o]});
  assert.equal(rows.length, 1);
  assert.deepEqual(excluded, [{match_id: 1, team_code: 'B', reason: 'anomalie AST > FGM'}]);
  const x = rows[0].x, poss = 70 + 0.44 * 20 - 10 + 12;
  close(x.pace40, poss); close(x.tpa_rate, 30 / 70); close(x.ast_fgm, 18 / 30); close(x.tov100, 100 * 12 / poss);
  close(x.orb_pct, 10 / 40); close(x.fta_rate, 20 / 70); close(x.efg_pct, 35 / 70);
});

test('ADN : TOV /100 sur les possessions du match ; durée manquante exclue, sans repli à 12 000', () => {
  const t = {match_id: 1, team_code: 'A', seconds_played: 12000, fg2_made: 20, fg2_attempted: 40, fg3_made: 10, fg3_attempted: 30, ft_attempted: 20, off_rebounds: 10, def_rebounds: 30, turnovers: 12, assists: 18};
  const o = {...t, team_code: 'B', turnovers: 22, seconds_played: null};
  const {rows, excluded} = dna.buildObservations({matches: [{id: 1, home_team: 'A', away_team: 'B', round_no: 1}], teamStats: [t, o]});
  const pa = 70 + 8.8 - 10 + 12, pb = 70 + 8.8 - 10 + 22;
  close(rows[0].x.tov100, 100 * 12 / ((pa + pb) / 2));
  assert.deepEqual(excluded, [{match_id: 1, team_code: 'B', reason: 'durée de jeu manquante'}]);
});

test('ADN : contrat complet sur données synthétiques, état « insuffisant » sous 20 observations', () => {
  const d = mockData();
  const r = dna.teamDNA({...d, season: '2026-2027'});
  assert.equal(r.status, 'ok');
  for (const k of ['model_version', 'grain', 'data_cutoff', 'method', 'pca', 'kmeans', 'observations', 'teams', 'limits', 'coverage']) assert.ok(k in r, k);
  assert.equal(r.observations.length, r.coverage.observations);
  assert.ok(r.kmeans.candidates.length >= 2 && r.kmeans.candidates.every(c => c.silhouette >= -1 && c.silhouette <= 1));
  assert.equal(r.kmeans.clusters.reduce((s, c) => s + c.size, 0), r.observations.length);
  for (const t of r.teams) close(Object.values(t.cluster_share).reduce((a, b) => a + b, 0), 1, 1e-9);
  const small = dna.teamDNA({...d, matches: d.matches.slice(0, 5), season: '2026-2027'});
  assert.equal(small.status, 'insufficient');
  assert.equal(dna.teamDNA({...d, season: '2026-2027'}).kmeans.silhouette, r.kmeans.silhouette, 'reproductible');
});

// ---- Profils joueurs ----
test('Profils joueurs : agrégation joueur-saison, formules USG%/TS%/AST% et seuil de minutes', () => {
  const team = {match_id: 1, team_code: 'A', seconds_played: 12000, points: 80, fg2_made: 20, fg2_attempted: 40, fg3_made: 8, fg3_attempted: 24, ft_made: 16, ft_attempted: 20, off_rebounds: 10, def_rebounds: 25, assists: 14, steals: 6, turnovers: 12, blocks: 3};
  const line = {match_id: 1, team_code: 'A', player_id: 'p1', source_name: 'X', played: true, seconds_played: 2400, points: 20, fg2_made: 5, fg2_attempted: 10, fg3_made: 2, fg3_attempted: 6, ft_made: 4, ft_attempted: 5, off_rebounds: 2, def_rebounds: 6, assists: 4, steals: 1, turnovers: 3, blocks: 1};
  const bench = {...line, player_id: 'p2', seconds_played: 300};
  const {rows, excluded} = pdna.buildPlayerObservations({matches: [{id: 1}], teamStats: [team], playerStats: [line, bench], links: [{player_id: 'p1', canonical_key: 'x', canonical_name: 'Joueur X'}], minMinutes: 30});
  assert.equal(rows.length, 1);
  assert.deepEqual(excluded.map(e => e.reason), ['sous le seuil de minutes']);
  const r = rows[0];
  assert.equal(r.key, 'A:x'); assert.equal(r.name, 'Joueur X'); assert.equal(r.linked, true);
  const pUses = 16 + 0.44 * 5 + 3, tUses = 64 + 0.44 * 20 + 12; // joueur 40 min = durée équipe / 5
  close(r.x.usg_pct, 100 * pUses / tUses);
  close(r.x.ts_pct, 100 * 20 / (2 * (16 + 0.44 * 5)));
  close(r.x.ast_pct, 100 * 4 / (28 - 7));
  close(r.x.tpa_rate, 100 * 6 / 16);
  close(r.x.drb40, 6);
});

test('Profils joueurs : contrat complet, voisins cohérents, reproductible, « insuffisant » au-dessus du seuil', () => {
  const d = mockData();
  const r = pdna.playerDNA({...d, season: '2026-2027'});
  assert.equal(r.status, 'ok');
  for (const k of ['model_version', 'grain', 'min_minutes', 'method', 'pca', 'kmeans', 'players', 'limits', 'coverage']) assert.ok(k in r, k);
  assert.equal(r.players.length, r.coverage.observations);
  assert.equal(r.kmeans.clusters.reduce((s, c) => s + c.size, 0), r.players.length);
  close(r.pca.explained_variance.reduce((a, b) => a + b, 0), 1, 1e-9);
  for (const p of r.players) {
    assert.equal(p.similar.length, 5);
    assert.ok(!p.similar.some(s => s.key === p.key));
    assert.ok(p.similar.every((s, i, a) => i === 0 || a[i - 1].distance <= s.distance));
  }
  assert.equal(pdna.playerDNA({...d, season: '2026-2027'}).kmeans.silhouette, r.kmeans.silhouette, 'reproductible');
  // Matchs non validés exclus : la journée finale (verified=false) ne compte pas.
  const unverified = new Set(d.matches.filter(g => !g.verified).map(g => g.id));
  const p0 = r.players[0];
  assert.equal(p0.games, d.playerStats.filter(x => !unverified.has(x.match_id) && x.team_code + ':' + x.player_id === p0.key).length);
  const forced = pdna.playerDNA({...d, season: '2026-2027', k: 4});
  assert.equal(forced.kmeans.k, 4);
  assert.equal(forced.kmeans.k_mode, r.kmeans.k === 4 ? 'silhouette' : 'imposé');
  assert.equal(forced.kmeans.best_k, r.kmeans.k);
  assert.equal(pdna.playerDNA({...d, season: '2026-2027', minMinutes: 100000}).status, 'insufficient');
});

test('Archétypes : nom selon le centroïde, sans doublon, nom neutre sous le seuil', () => {
  const keys = pdna.FEATURES.map(([k]) => k), z = o => keys.map(k => o[k] ?? 0);
  const names = arch.nameClusters([z({tpa_rate: 1.5, orb40: -0.8}), z({blk40: 1.8, drb40: 1.2, tpa_rate: -1.5}), z({ast_pct: 1.6, usg_pct: 0.9}), z({}), z({ts_pct: 0.1})], keys, arch.PLAYER_ARCHETYPES).map(n => n.name);
  assert.deepEqual(names, ['Shooteur extérieur', 'Pivot protecteur', 'Meneur créateur', 'Profil équilibré 1', 'Profil équilibré 2']);
  // Indicateur principal trop faible : pas de nom, même si le score combiné passe le seuil.
  assert.equal(arch.nameClusters([z({tpa_rate: 0.2, orb40: -1.5, fta_rate: -1.5})], keys, [arch.PLAYER_ARCHETYPES.find(a => a.name === 'Shooteur extérieur')])[0].name, 'Profil équilibré');
  const r = pdna.playerDNA({...mockData(), season: '2026-2027', k: 4});
  assert.ok(r.kmeans.clusters.every(c => typeof c.name === 'string' && c.name.length));
  const named = r.kmeans.clusters.map(c => c.name).filter(n => !n.startsWith('Profil équilibré'));
  assert.equal(new Set(named).size, named.length, 'pas de doublon');
  assert.ok(dna.teamDNA({...mockData(), season: '2026-2027'}).kmeans.clusters.every(c => typeof c.name === 'string'));
});

// ---- Probabilité avant match ----
const league = () => { const d = mockData(); return {...d, matches: d.matches.map(g => ({...g}))}; };

test('fuite temporelle : modifier les matchs futurs ne change aucune prédiction passée', () => {
  const d = league(), games = pm.prepare({...d, season: '2026-2027'});
  const before = pm.walkForward(games);
  assert.ok(before.folds.length > 0, 'au moins une journée validée');
  const r = before.folds[0], cutoff = r.cutoff;
  // On inverse les scores et on modifie les box scores de tous les matchs à partir de la journée testée.
  const future = new Set(games.filter(g => g.played_on >= cutoff).map(g => g.id));
  const d2 = {...d, matches: d.matches.map(g => (future.has(g.id) ? {...g, home_score: g.away_score, away_score: g.home_score} : g)),
    teamStats: d.teamStats.map(t => (future.has(t.match_id) ? {...t, turnovers: t.turnovers + 15, fg3_made: 0} : t))};
  const after = pm.walkForward(pm.prepare({...d2, season: '2026-2027'}));
  const pick = (w, ids) => Object.fromEntries(Object.entries(w.predictions).map(([k, v]) => [k, v.filter(x => ids.has(x.match_id)).map(x => x.p)]));
  const ids = new Set(games.filter(g => g.round_no === r.round_no).map(g => g.id));
  assert.deepEqual(pick(after, ids), pick(before, ids));
});

test('caractéristiques : un match du jour même n’est jamais utilisé', () => {
  const games = pm.prepare({...league(), season: '2026-2027'});
  const day = games[3].played_on;
  const f1 = pm.featuresAt(games, day, games[3].home_team, games[3].away_team);
  const f2 = pm.featuresAt(games.filter(g => g.played_on < day), day, games[3].home_team, games[3].away_team);
  assert.deepEqual(f1.x, f2.x);
});

test('logistique : retrouve le signe et l’ordre de grandeur d’un effet connu', () => {
  let s = 3; const r = () => ((s = (s * 1103515245 + 12345) % 2147483648) / 2147483648);
  const X = Array.from({length: 400}, () => [r() * 4 - 2, r() * 4 - 2]);
  const y = X.map(([a]) => (r() < 1 / (1 + Math.exp(-2 * a)) ? 1 : 0));
  const m = pm.fitLogistic(X, y, 0.01);
  const slope = m.beta[1] / m.sd[0];
  assert.ok(slope > 1.4 && slope < 2.8, 'pente ' + slope);
  assert.ok(Math.abs(m.beta[2]) < 0.4, 'variable sans effet ≈ 0');
});

test('métriques : accuracy, Brier, log loss exacts', () => {
  const m = pm.metrics([{p: 0.8, y: 1}, {p: 0.4, y: 0}, {p: 0.6, y: 0}, {p: 0.3, y: 1}]);
  close(m.accuracy, 0.5); close(m.brier, (0.04 + 0.16 + 0.36 + 0.49) / 4);
  close(m.log_loss, -(Math.log(0.8) + Math.log(0.6) + Math.log(0.4) + Math.log(0.3)) / 4);
  assert.equal(m.calibration.reduce((s, b) => s + b.n, 0), 4);
});

test('prédiction : contrat, probabilité dans ]0,1[, état « insuffisant »', () => {
  const d = league();
  const r = pm.prediction({...d, season: '2026-2027', home: 'JSK', away: 'EST'});
  if (r.status === 'ok') {
    for (const k of ['model_version', 'data_cutoff', 'method', 'validation', 'limits', 'coverage']) assert.ok(k in r, k);
    for (const m of Object.values(r.validation.models)) assert.ok(m.brier >= 0 && m.brier <= 1);
    assert.ok(r.prediction.probability_home > 0 && r.prediction.probability_home < 1);
    assert.equal(r.prediction.hypothetical, true);
    const best = Object.entries(r.validation.models).sort((x, y) => x[1].brier - y[1].brier)[0][0];
    assert.equal(r.primary_model, best, 'modèle principal = meilleur Brier');
    assert.equal(r.prediction.probability_home, r.prediction.by_model[best]);
  } else assert.equal(r.status, 'insufficient');
  const small = pm.prediction({...d, matches: d.matches.slice(0, 6), season: '2026-2027'});
  assert.equal(small.status, 'insufficient');
});

// Rapprochement des noms (noms fictifs).
test('noms : accents, casse, ordre, particules, translittérations, graphies collées', () => {
  assert.equal(idn.nameKey('BEN ALI Mohamed'), idn.nameKey('Mohamed Ben-Ali'));
  assert.equal(idn.nameKey('Mohammed BENALI'), idn.nameKey('Med Ben Ali'));
  assert.equal(idn.nameKey('Hédi Trabelsi'), idn.nameKey('HEDI TRABELSI'));
  assert.equal(idn.nameKey('Youssef El Amri (C)'), idn.nameKey('Yousef ELAMRI'));
  assert.equal(idn.nameSimilarity('Trabelsi Hedi', 'Hedi Trabelsi').score, 1);
  assert.ok(idn.nameSimilarity('H. Trabelsi', 'Hedi Trabelsi').score >= 0.85);
  assert.ok(idn.nameSimilarity('Hedi Trabelsy', 'Hedi Trabelsi').score >= 0.9);
  assert.ok(idn.nameSimilarity('Hedi Trabelsi', 'Karim Jlassi').score < 0.6);
  // Graphies collées : préfixe de prénom et mots sans espace.
  assert.ok(idn.sameCompact('MEDAMINE SASSI', 'Sassi Mohamed Amine'));
  assert.ok(idn.sameCompact('Sassi Ameur Hedi', 'SASSIAMEUR Hedi'));
  assert.ok(idn.nameSimilarity('SASSIAMEUR Hedi', 'Hedi Sassi Ameur').score >= 0.97);
  // Un patronyme seul ne suffit pas.
  assert.ok(idn.nameSimilarity('TRABELSI', 'Hedi Trabelsi').score < 0.82);
});

const idRows = [
  {match_id: 1, team_code: 'AAA', player_id: 'p1', jersey: '7', source_name: 'TRABELSI Hedi', source_id: 's1'},
  {match_id: 1, team_code: 'AAA', player_id: 'p2', jersey: '9', source_name: 'Trabelsi Hamza', source_id: 's1'},
  {match_id: 2, team_code: 'AAA', player_id: 'p3', jersey: '7', source_name: 'Hedi Trabelsy', source_id: 's2'},
  {match_id: 2, team_code: 'AAA', player_id: 'p4', jersey: '9', source_name: 'Hamza Trabelsi', source_id: 's2'},
  {match_id: 3, team_code: 'BBB', player_id: 'p5', jersey: '4', source_name: 'Hedi TRABELSI', source_id: 's3'},
  {match_id: 3, team_code: 'BBB', player_id: 'p6', jersey: '5', source_name: 'Karim Jlassi', source_id: 's3'},
];
const pairOf = (pairs, x, y) => pairs.find(p => [p.a.player_id, p.b.player_id].sort().join() === [x, y].sort().join());

test('paires : jamais deux joueurs du même match, inter-clubs exclus par défaut', () => {
  const ids = idn.identities({playerStats: idRows});
  const pairs = idn.candidatePairs(ids);
  assert.ok(pairOf(pairs, 'p1', 'p3'));
  assert.ok(pairOf(pairs, 'p2', 'p4'));
  assert.ok(!pairOf(pairs, 'p1', 'p2'), 'même match : jamais proposés');
  assert.ok(!pairOf(pairs, 'p3', 'p4'), 'même match : jamais proposés');
  assert.ok(!pairOf(pairs, 'p1', 'p4'), 'prénoms différents');
  assert.ok(!pairOf(pairs, 'p1', 'p5'), 'inter-clubs exclus par défaut');
  const signalled = pairOf(idn.candidatePairs(ids, {crossTeam: true}), 'p1', 'p5');
  assert.equal(signalled?.scope, 'inter-clubs (non applicable)');
  assert.ok(signalled.problems.length, 'inter-clubs bloqué');
});

test('paires : conflit transitif avec un groupe existant signalé', () => {
  // p1 et p7 sont déjà liés (clé hedi). p8 n'a jamais joué avec p1 mais a joué avec p7.
  const rows = [...idRows,
    {match_id: 4, team_code: 'AAA', player_id: 'p7', jersey: '7', source_name: 'Hedi Trabelsi', source_id: 's4'},
    {match_id: 4, team_code: 'AAA', player_id: 'p8', jersey: '11', source_name: 'Hedi Trabelssi', source_id: 's4'},
  ];
  const links = [{player_id: 'p1', canonical_key: 'hedi', canonical_name: 'Hedi Trabelsi', team_code: 'AAA'}, {player_id: 'p7', canonical_key: 'hedi', canonical_name: 'Hedi Trabelsi', team_code: 'AAA'}];
  const ids = idn.identities({playerStats: rows, links});
  const pairs = idn.candidatePairs(ids);
  const p = pairOf(pairs, 'p1', 'p8');
  assert.ok(p, 'proposée pour information');
  assert.equal(p.confidence, 'bloquée');
  assert.ok(p.problems.some(x => x.startsWith('même match')));
  // Et buildLinks refuse le groupe même si un humain valide la paire.
  const r = idn.buildLinks(ids, [['p1', 'p8']]);
  assert.equal(r.links.length, 0);
  assert.equal(r.conflicts.length, 1);
  // Paire valide rattachée à la clé existante, avec maillot et source.
  const ok = idn.buildLinks(ids, [['p1', 'p3']]);
  assert.deepEqual(ok.links, [{player_id: 'p3', canonical_key: 'hedi', canonical_name: 'Hedi Trabelsi', team_code: 'AAA', jersey: '7', source_id: 's2', source_match_id: 2}]);
});

test('liens : deux clés existantes, inter-clubs et même match refusés', () => {
  const links = [{player_id: 'p1', canonical_key: 'k1', canonical_name: 'X', team_code: 'AAA'}, {player_id: 'p3', canonical_key: 'k2', canonical_name: 'Y', team_code: 'AAA'}];
  const ids = idn.identities({playerStats: idRows, links});
  assert.ok(idn.buildLinks(ids, [['p1', 'p3']]).conflicts[0].problems.includes('deux clés existantes distinctes'));
  const plain = idn.identities({playerStats: idRows});
  assert.ok(idn.buildLinks(plain, [['p1', 'p5']]).conflicts[0].problems[0].startsWith('équipes différentes'));
  const bad = idn.buildLinks(plain, [['p1', 'p3'], ['p3', 'p2']]);
  assert.equal(bad.links.length, 0);
  assert.ok(bad.conflicts[0].problems.some(x => x.startsWith('même match')));
});

test('liens : maillot et source obligatoires, homonymes sur clés distinctes', () => {
  const rows = idRows.map(r => r.player_id === 'p6' ? {...r, jersey: null} : r);
  const ids = idn.identities({playerStats: rows});
  const single = idn.buildLinks(ids, [], {includeSingletons: true});
  assert.equal(single.links.length, 5);
  assert.ok(single.conflicts[0].problems.some(x => x.startsWith('maillot manquant')));
  const keyOf = id => single.links.find(l => l.player_id === id).canonical_key;
  assert.notEqual(keyOf('p1'), keyOf('p5'), 'homonymes non regroupés : clés distinctes');
  assert.equal(new Set(single.links.map(l => l.canonical_key)).size, 5);
  const ok = idn.buildLinks(ids, [['p1', 'p3']]);
  assert.equal(ok.links.length, 2);
  assert.equal(new Set(ok.links.map(l => l.canonical_key)).size, 1);
  assert.ok(ok.links.every(l => l.jersey === '7' && l.source_id));
});

test('graphies : MED collé prudent, forme brute exacte, compacte floue', () => {
  // « MEDDEB » est un patronyme : pas de découpage en MOHAMED + DEB.
  assert.deepEqual(idn.nameTokens('ALI MEDDEB'), ['ALI', 'MEDDEB']);
  assert.ok(idn.sameCompact('ALIMEDDEB', 'Ali Meddeb'));
  assert.ok(idn.sameCompact('MEDAMINE Sassi', 'Mohamed Amine Sassi'));
  // Nom complet collé avec une faute : proche, à relire ; patronyme seul : écarté.
  const glued = idn.nameSimilarity('HEDITRABELSY', 'Hedi Trabelsi');
  assert.ok(glued.score >= 0.82 && glued.score < 1, String(glued.score));
  assert.equal(glued.reason, 'graphie compacte proche');
  assert.ok(idn.nameSimilarity('TRABELSI', 'Hedi Trabelsi').score <= 0.6);
});

test('source : maillot retenu, match le plus récent, source validée uniquement', () => {
  const rows = [
    {match_id: 'm-b', team_code: 'AAA', player_id: 'q1', jersey: '7', source_name: 'Hedi Trabelsi', source_id: 'sB'},
    {match_id: 'm-a', team_code: 'AAA', player_id: 'q1', jersey: '7', source_name: 'Hedi Trabelsi', source_id: 'sA'},
    {match_id: 'm-c', team_code: 'AAA', player_id: 'q1', jersey: '12', source_name: 'Hedi Trabelsi', source_id: 'sC'},
    {match_id: 'm-d', team_code: 'AAA', player_id: 'q1', jersey: '7', source_name: 'Hedi Trabelsi', source_id: 'sD'},
  ];
  // Dates : m-a la plus récente ; l'ordre des identifiants ne compte pas. m-c porte un autre maillot, m-d n'est pas validé.
  const matches = [{id: 'm-a', played_on: '2026-11-20'}, {id: 'm-b', played_on: '2026-10-01'}, {id: 'm-c', played_on: '2026-11-28'}, {id: 'm-d', played_on: '2026-11-29'}];
  const sources = [{drive_file_id: 'sA', match_id: 'm-a', status: 'validated'}, {drive_file_id: 'sB', match_id: 'm-b', status: 'validated'}, {drive_file_id: 'sC', match_id: 'm-c', status: 'validated'}, {drive_file_id: 'sD', match_id: 'm-d', status: 'review'}];
  const [p] = idn.identities({playerStats: rows, matches, sources});
  assert.equal(p.jersey, '7');
  assert.equal(p.source_id, 'sA');
  assert.equal(p.source_match_id, 'm-a');
});

test('saison : propositions limitées, contrôles sur tout l’historique', () => {
  // p1 et p7 liés (clé hedi). p7 a joué le match 11 avec p8 ; le périmètre ne contient que p1 et p8.
  const rows = [
    {match_id: 10, team_code: 'AAA', player_id: 'p1', jersey: '7', source_name: 'Hedi Trabelsi', source_id: 's10'},
    {match_id: 11, team_code: 'AAA', player_id: 'p7', jersey: '7', source_name: 'TRABELSI Hedi', source_id: 's11'},
    {match_id: 11, team_code: 'AAA', player_id: 'p8', jersey: '9', source_name: 'Hedi Trabelssi', source_id: 's11'},
    {match_id: 12, team_code: 'AAA', player_id: 'p8', jersey: '9', source_name: 'Hedi Trabelssi', source_id: 's12'},
  ];
  const links = [{player_id: 'p1', canonical_key: 'hedi', canonical_name: 'Hedi Trabelsi', team_code: 'AAA'}, {player_id: 'p7', canonical_key: 'hedi', canonical_name: 'Hedi Trabelsi', team_code: 'AAA'}];
  const ids = idn.identities({playerStats: rows, links});
  const pairs = idn.candidatePairs(ids, {scope: new Set(['p1', 'p8'])});
  const p = pairOf(pairs, 'p1', 'p8');
  assert.equal(p.confidence, 'bloquée', 'le match 11 (hors saison) reste contrôlé');
  assert.equal(pairs.length, 1, 'seules les identités du périmètre sont proposées');
});

test('nom collé autour d’un prénom connu, faute dans le patronyme : proposé, plafonné', () => {
  for (const [a, b] of [['OMARKEDA', 'Omar Kada'], ['KEDAOMAR', 'KADAOmar'], ['OMARKEDA', 'OMARKADA']]) {
    const r = idn.nameSimilarity(a, b);
    assert.ok(r.score >= 0.82 && r.score <= 0.9, a + ' / ' + b + ' ' + r.score);
    assert.ok(r.reason.startsWith('nom collé, prénom reconnu'));
  }
  // MOHAMADOU n'est pas MOHAMAD + OU… : « MOHAMADOUFALLE » = « MOUHAMADOU FALLE ».
  assert.deepEqual(idn.nameTokens('MOHAMADOUFALLE'), ['MOUHAMADOU', 'FALLE']);
  assert.deepEqual(idn.nameTokens('MOHAMADALI'), ['MOHAMED', 'ALI']);
  assert.ok(idn.nameSimilarity('MOHAMADOFALLE', 'Falle Mouhamadou').score >= 0.9);
  // Prénom seul en commun : jamais suffisant.
  assert.ok(idn.nameSimilarity('OMARKEDA', 'Omar Zaied').score <= 0.6);
  assert.ok(idn.nameSimilarity('OMARKEDA', 'Omar Ben Ali').score <= 0.6);
});

test('même équipe + même maillot, noms différents : proposé seulement avec sameJersey, à relire', () => {
  const row = (match_id, player_id, jersey, source_name) => ({match_id, team_code: 'AAA', player_id, jersey, source_name, source_id: 's' + match_id});
  const rows = [row(1, 'w1', '7', 'Wahib Zorgati'), row(2, 'w2', '7', 'Karim Zorgati'), row(3, 'w3', '9', 'Karim Zorgati Bis'), row(1, 'w4', '7', 'Sami Trad')];
  const ids = idn.identities({playerStats: rows});
  assert.ok(!idn.candidatePairs(ids).some(p => p.jerseyOnly));
  const pairs = idn.candidatePairs(ids, {sameJersey: true});
  const p = pairs.find(x => [x.a.player_id, x.b.player_id].sort().join() === 'w1,w2');
  assert.ok(p && p.jerseyOnly && p.confidence === 'maillot' && p.reason === 'même maillot, noms différents');
  // Jamais deux joueurs du même match (w1 et w4 sont sur la feuille du match 1).
  assert.ok(!pairs.some(x => [x.a.player_id, x.b.player_id].sort().join() === 'w1,w4'));
  // Ces paires passent en dernier dans l'ordre de relecture.
  assert.equal(pairs[pairs.length - 1].jerseyOnly, true);
});

test('initiales et patronyme seul : jamais une preuve', () => {
  const sim = (x, y) => idn.nameSimilarity(x, y).score;
  assert.ok(sim('A. DUPONT', 'B. DUPONT') < 0.82, 'initiales incompatibles');
  const compatible = sim('A. Dupont', 'Alexandre Dupont');
  assert.ok(compatible >= 0.82 && compatible <= 0.88, 'initiale compatible : à relire, jamais haute');
  assert.ok(sim('DUPONT', 'DUPONT') <= 0.6, 'patronyme identique seul');
  assert.ok(sim('A. DUPONT', 'DUPONT') <= 0.6);
  assert.ok(sim('Alexandre Dupont', 'Bernard Dupont') < 0.82, 'prénom différent, même patronyme');
  assert.equal(idn.nameSimilarity('ALEXANDREDUPONT', 'Alexandre Dupont').reason, 'nom complet collé');
  assert.ok(sim('ALEXANDREDUPONT', 'Alexandre Dupont') < 0.97, 'collé : moyenne, pas haute');
  // Avec maillot commun, une initiale compatible n'atteint pas « haute ».
  const rows = [
    {match_id: 1, team_code: 'AAA', player_id: 'i1', jersey: '5', source_name: 'A. Dupont', source_id: 's1'},
    {match_id: 2, team_code: 'AAA', player_id: 'i2', jersey: '5', source_name: 'Alexandre Dupont', source_id: 's2'},
    {match_id: 3, team_code: 'AAA', player_id: 'i3', jersey: '8', source_name: 'B. Dupont', source_id: 's3'},
  ];
  const pairs = idn.candidatePairs(idn.identities({playerStats: rows}));
  assert.notEqual(pairOf(pairs, 'i1', 'i2')?.confidence, 'haute');
  assert.ok(!pairOf(pairs, 'i1', 'i3'));
});

test('corrections : lien erroné retiré puis rattaché, deux clés fusionnées, SQL contrôlé', () => {
  const row = (match_id, team_code, player_id, jersey, source_name) => ({match_id, team_code, player_id, jersey, source_name, source_id: 's' + match_id});
  const rows = [
    row(1, 'AAA', 'k1', '3', 'Hedi Kahouli'), row(2, 'AAA', 'k1', '3', 'Hedi Kahouli'),
    row(1, 'AAA', 'j1', '7', 'Sami Jaziri'), row(2, 'AAA', 'j1', '7', 'Sami Jaziri'), row(4, 'AAA', 'j1', '7', 'Sami Jaziri'),
    row(4, 'AAA', 'k2', '9', 'Hedi Khaouli'),
    row(5, 'BBB', 'g1', '11', 'Mokhtar Ghayeza'), row(6, 'BBB', 'g1', '11', 'Mokhtar Ghayeza'),
    row(7, 'BBB', 'g2', '11', 'Ghayaza Mokhtar'), row(8, 'BBB', 'g3', '11', 'Ghayaza Mokhtar'),
    row(5, 'BBB', 'x1', '4', 'Ali Ben Salah'), row(9, 'BBB', 'x1', '4', 'Ali Ben Salah'),
  ];
  const L = (player_id, team_code, canonical_key, canonical_name) => ({player_id, team_code, canonical_key, canonical_name, jersey: '0', source_url: 'u'});
  const links = [L('k1', 'AAA', 'kahouli', 'Hedi Kahouli'), L('j1', 'AAA', 'jaziri', 'Sami Jaziri'), L('k2', 'AAA', 'jaziri', 'Sami Jaziri'),
    L('g1', 'BBB', 'ghayeza', 'Mokhtar Ghayeza'), L('g2', 'BBB', 'ghayaza', 'Ghayaza Mokhtar'), L('g3', 'BBB', 'ghayaza', 'Ghayaza Mokhtar'), L('x1', 'BBB', 'bensalah', 'Ali Ben Salah')];
  const ids = idn.identities({playerStats: rows, links});
  // Le lien erroné est signalé : même match (4) et nom sans rapport.
  const issue = idn.existingLinkIssues(ids).find(i => i.canonical_key === 'jaziri');
  assert.ok(issue.problems.some(x => x.startsWith('même match')));
  assert.deepEqual(issue.low, ['k2']);
  assert.ok(issue.scores.k2 < 0.6 && issue.scores.j1 === 1);
  // Sans correction, la paire k1-k2 est bloquée ; après retrait du lien de k2, elle devient applicable.
  assert.ok(idn.buildLinks(ids, [['k1', 'k2']]).conflicts.length);
  const fixed = idn.applyCorrections(ids, [{type: 'unlink', player_id: 'k2'}, {type: 'merge', a: 'g1', b: 'g2'}]);
  assert.equal(fixed.conflicts.length, 0);
  const merge = fixed.changes.find(c => c.type === 'merge');
  assert.deepEqual([merge.from_key, merge.to_key, merge.players.sort().join()], ['ghayaza', 'ghayeza', 'g2,g3']);
  const built = idn.buildLinks(fixed.ids, [['k1', 'k2']]);
  assert.equal(built.conflicts.length, 0);
  assert.deepEqual(built.links.map(l => [l.player_id, l.canonical_key]), [['k2', 'kahouli']]);
  // Fusion refusée si les deux groupes ont un match commun ; action inconnue refusée.
  const bad = idn.applyCorrections(ids, [{type: 'merge', a: 'g1', b: 'x1'}, {type: 'drop'}, {type: 'unlink', player_id: 'zz'}]);
  assert.equal(bad.changes.length, 0);
  assert.equal(bad.conflicts.length, 3);
  assert.ok(bad.conflicts[0].problems.some(x => x.startsWith('même match')));
  // SQL : corrections conditionnées avant les insertions, anciennes lignes en commentaire.
  const {sql, restoreSql, before} = idn.linksSql({changes: fixed.changes, links: built.links, snapshot: links});
  const iLock = sql.indexOf('lock table public.player_identity_links'), iSnap = sql.indexOf('groupe_modifie_entre_temps'), iDelete = sql.indexOf('delete from public.player_identity_links'), iUpdate = sql.indexOf('update public.player_identity_links'), iInsert = sql.indexOf('insert into public.player_identity_links');
  assert.ok(iLock > 0 && iSnap > iLock && iDelete > iSnap && iUpdate > iDelete && iInsert > iUpdate);
  assert.ok(sql.includes("lien_modifie_entre_temps") && sql.includes('if n <> 2'));
  // Instantané complet des 4 groupes touchés : jaziri (source), ghayaza et ghayeza (fusion), kahouli (cible).
  assert.equal((sql.match(/string_agg/g) || []).length, 4);
  assert.ok(sql.includes('j1|Sami Jaziri|0|u'));
  assert.deepEqual(before.map(r => r.player_id).sort(), ['g1', 'g2', 'g3', 'j1', 'k1', 'k2']);
  // Restauration : garde sur l'état après, suppression des lignes touchées, réinsertion de l'état avant.
  const iGuard = restoreSql.indexOf('etat_different_de_l_application'), iDel = restoreSql.indexOf('delete from public.player_identity_links where player_id::text in');
  assert.ok(iGuard > 0 && iDel > iGuard && restoreSql.indexOf("values ('k2','jaziri'") > iDel);
  assert.ok(restoreSql.includes("values ('g3','ghayaza'") || restoreSql.includes("values ('g1','ghayaza'") || restoreSql.includes("'ghayaza'"));
  assert.ok(!restoreSql.includes('update public.player_identity_links'));
  assert.throws(() => idn.linksSql({template: 'https://exemple'}));
});

test('restauration : opérations enchaînées reconstruites depuis l’état avant', () => {
  const row = (match_id, player_id, source_name) => ({match_id, team_code: 'BBB', player_id, jersey: '11', source_name, source_id: 's' + match_id});
  const rows = [row(5, 'g1', 'Mokhtar Ghayeza'), row(6, 'g1', 'Mokhtar Ghayeza'), row(7, 'g2', 'Ghayaza Mokhtar')];
  const L = (player_id, canonical_key, checked_at) => ({player_id, team_code: 'BBB', canonical_key, canonical_name: canonical_key, jersey: '11', source_url: 'u', checked_at});
  const links = [L('g1', 'ghayeza', '2026-11-01 10:00:00+00'), L('g2', 'ghayaza', '2026-11-02 11:11:11.123456+00')];
  const fix = idn.applyCorrections(idn.identities({playerStats: rows, links}), [{type: 'merge', a: 'g1', b: 'g2'}, {type: 'unlink', player_id: 'g2'}]);
  assert.deepEqual(fix.changes.map(c => c.type), ['merge', 'unlink']);
  const {restoreSql} = idn.linksSql({changes: fix.changes, snapshot: links});
  // g2 revient sous sa clé d'origine avec son checked_at exact, quel que soit l'enchaînement.
  assert.ok(restoreSql.includes("values ('g2','ghayaza','ghayaza','BBB','11','u','2026-11-02 11:11:11.123456+00')"));
  assert.ok(restoreSql.includes("values ('g1','ghayeza','ghayeza','BBB','11','u','2026-11-01 10:00:00+00')"));
  // Garde : état après attendu = g1 seul dans ghayeza, rien dans ghayaza.
  assert.ok(restoreSql.includes("'g1|BBB|ghayeza|ghayeza|11|u'"));
});

test('revue : refus contredit par une chaîne, décision inconnue, correction dupliquée', () => {
  const row = (match_id, player_id, source_name) => ({match_id, team_code: 'AAA', player_id, jersey: '5', source_name, source_id: 's' + match_id});
  const rows = [row(1, 'a', 'Hedi Trabelsi'), row(2, 'b', 'TRABELSI Hedi'), row(3, 'c', 'Hedi Trabelsy')];
  const data = {playerStats: rows, links: [], matches: [1, 2, 3].map(id => ({id})), sources: [1, 2, 3].map(id => ({drive_file_id: 's' + id, match_id: id, status: 'validated'}))};
  const ids = idn.identities(data), pairs = idn.candidatePairs(ids, {crossTeam: true});
  const ev = (decisions, corrections) => idn.evaluateReview({ids, pairs, data, decisions, corrections});
  const ok = ev([{id: 'a|b', decision: 'yes'}, {id: 'b|c', decision: 'yes'}]);
  assert.equal(ok.conflicts.length, 0);
  assert.equal(ok.links.length, 3);
  const chain = ev([{id: 'a|b', decision: 'yes'}, {id: 'b|c', decision: 'yes'}, {id: 'a|c', decision: 'no'}]);
  assert.ok(chain.conflicts.some(c => c.problems.join(' ').includes('refusée')));
  assert.ok(ev([{id: 'a|z', decision: 'yes'}]).error);
  assert.ok(ev([{id: 'a|b', decision: 'yes'}, {id: 'a|b', decision: 'no'}]).error);
  assert.ok(ev([], [{type: 'unlink', player_id: 'a'}]).error, 'retrait d’un lien inexistant');
});

test('CSV aller-retour avec ; et guillemets', () => {
  const rows = [{a: 'x;y', b: 'il a dit "oui"'}, {a: '1', b: ''}];
  assert.deepEqual(idn.parseCsv(idn.toCsv(rows, ['a', 'b'])), rows);
});

// ---- Facteurs de victoire ----
test('facteurs de victoire : indicateurs d’un match calculés comme Oliver', () => {
  const me = {points: 80, fg2_made: 20, fg2_attempted: 40, fg3_made: 10, fg3_attempted: 20, ft_made: 10, ft_attempted: 10, off_rebounds: 10, def_rebounds: 25, assists: 15, steals: 6, turnovers: 12, blocks: 3, fouls: 18};
  const op = {...me, off_rebounds: 15, def_rebounds: 30, fg2_attempted: 50};
  const k = wf.teamKpis(me, op);
  close(k.efg, 100 * (30 + 5) / 60);
  close(k.tov, 100 * 12 / (60 + 4.4 + 12));
  close(k.orb, 100 * 10 / (10 + 30));
  close(k.ftr, 100 * 10 / 60);
  close(k.blk, 100 * 3 / 50);
  close(k.ts, 100 * 80 / (2 * (60 + 4.4)));
});

test('facteurs de victoire : VIF ≈ 1 sans lien, très grand pour une variable recopiée', () => {
  const rand = dna.rng(3), X = Array.from({length: 200}, () => [rand(), rand(), rand()]);
  for (const v of wf.vif(X)) assert.ok(v < 1.2, `VIF ${v}`);
  const v2 = wf.vif(X.map(r => [r[0], r[1], r[0] + 1e-4 * r[2]]));
  assert.ok(v2[0] > 1000 && v2[2] > 1000);
});

test('facteurs de victoire : intervalle de Wilson borné et centré', () => {
  const i = wf.wilson(45, 50);
  assert.ok(i.low > 0.75 && i.high < 1 && i.low < 0.9 && i.high > 0.9);
  assert.equal(wf.wilson(0, 0), null);
});

// Saison synthétique : la victoire dépend de l'adresse et des pertes de balle, pas des lancers francs.
function synthSeason(nGames = 80, seed = 11) {
  const rand = dna.rng(seed), teams = ['AAA', 'BBB', 'CCC', 'DDD', 'EEE', 'FFF'];
  const matches = [], teamStats = [], rounds = [{season_code: 'S', round_no: 1, phase: 'regular'}];
  const box = (f2m, tov, fta) => ({seconds_played: 12000, points: 0, fg2_made: f2m, fg2_attempted: 50, fg3_made: 6, fg3_attempted: 20, ft_made: Math.round(fta * 0.7), ft_attempted: fta, off_rebounds: 10 + Math.floor(rand() * 4), def_rebounds: 25, assists: 12, steals: 5, turnovers: tov, blocks: 2, fouls: 18});
  for (let i = 0; i < nGames; i++) {
    const h = teams[i % 6], a = teams[(i + 1 + Math.floor(i / 6)) % 6 === i % 6 ? (i + 2) % 6 : (i + 1 + Math.floor(i / 6)) % 6];
    const hb = box(20 + Math.floor(rand() * 10), 10 + Math.floor(rand() * 8), 10 + Math.floor(rand() * 12));
    const ab = box(20 + Math.floor(rand() * 10), 10 + Math.floor(rand() * 8), 10 + Math.floor(rand() * 12));
    hb.points = 2 * hb.fg2_made + 18 + hb.ft_made; ab.points = 2 * ab.fg2_made + 18 + ab.ft_made;
    const z = 0.6 * (hb.fg2_made - ab.fg2_made) - 0.5 * (hb.turnovers - ab.turnovers) + (rand() - 0.5) * 2;
    const y = z > 0 ? 1 : 0;
    matches.push({id: i + 1, season_code: 'S', round_no: 1, home_team: h, away_team: a, played_on: '2026-10-' + String(1 + (i % 28)).padStart(2, '0'), home_score: y ? 80 : 70, away_score: y ? 70 : 80, status: 'final'});
    teamStats.push({match_id: i + 1, team_code: h, ...hb}, {match_id: i + 1, team_code: a, ...ab});
  }
  return {matches, teamStats, rounds};
}

test('facteurs de victoire : bons signes, leviers cohérents, KPIs tautologiques exclus', () => {
  const r = wf.winFactors({...synthSeason(), season: 'S'});
  assert.equal(r.status, 'ok');
  const c = Object.fromEntries(r.models.four.coefficients.map(x => [x.key, x]));
  assert.ok(c.efg.std > 0 && c.efg.robust, 'eFG% doit aider');
  assert.ok(c.tov.std < 0 && c.tov.robust, 'les pertes doivent pénaliser');
  assert.ok(c.efg.std_interval.low <= c.efg.std && c.efg.std <= c.efg.std_interval.high);
  // Aucun indicateur construit sur les points (ORtg, Net Rating) n'entre dans un modèle.
  for (const m of Object.values(r.models)) for (const x of m.coefficients ?? []) assert.ok(!['ortg', 'ts', 'drb'].includes(x.key));
  assert.ok(r.excluded_kpis.some(e => e.key === 'ortg'));
  // Moins de pertes ET plus de pertes provoquées doivent toutes deux augmenter les chances.
  for (const t of r.teams) {
    const l = Object.fromEntries(t.levers.map(x => [x.key, x]));
    assert.ok(l.tov_off.gain > 0 && l.tov_def.gain > 0 && l.efg_off.gain > 0 && l.efg_def.gain > 0, t.team_code);
    assert.ok(l.tov_off.close_game_gain > 0 && l.tov_off.close_game_gain < 0.5);
    close(l.tov_off.extra_wins, l.tov_off.gain * t.n_games, 1e-9);
  }
  // Le modèle de base (terrain seul) fait nettement moins bien que les Four Factors.
  assert.ok(r.models.four.cv.log_loss < r.models.base.cv.log_loss - 0.1);
  assert.ok(['four', 'advanced'].includes(r.primary_model));
});

test('facteurs de victoire : déterministe et plis partagés stratifiés', () => {
  const d = synthSeason(60, 5);
  const a = wf.winFactors({...d, season: 'S'}), b = wf.winFactors({...d, season: 'S'});
  delete a.computed_at; delete b.computed_at;
  assert.deepEqual(a, b);
  const y = d.matches.map(g => (g.home_score > g.away_score ? 1 : 0)), outer = wf.outerFolds(y, 7);
  assert.equal(outer.length, 50);
  for (let r = 0; r < 10; r++) assert.equal(outer.slice(r * 5, r * 5 + 5).flat().sort((x, z) => x - z).join(), y.map((_, i) => i).join());
});

test('facteurs de victoire : trop peu de matchs signalé', () => {
  const r = wf.winFactors({...synthSeason(20), season: 'S'});
  assert.equal(r.status, 'insufficient');
});

{
  // accès : public seulement si PUBLIC_ACCESS=1 et sans en-tête ; pro avec le bon mot de passe ; jeton club refusé si invalide.
  const sb = require('../api/_lib/supabase.js');
  const keep = {...process.env};
  const basic = (pw, user = 'basketball') => 'Basic ' + Buffer.from(user + ':' + pw).toString('base64');
  const req = (authorization, method = 'GET') => ({method, headers: authorization ? {authorization} : {}});
  const realFetch = globalThis.fetch, realError = console.error; console.error = () => {};
  try {
    Object.assign(process.env, {SUPABASE_URL: 'https://exemple.invalid', SUPABASE_SERVICE_ROLE_KEY: 'k', DASHBOARD_PASSWORD: 'secret'});
    globalThis.fetch = async () => { throw Error('hors ligne'); };
    delete process.env.PUBLIC_ACCESS; delete process.env.ADMIN_PASSWORD;
    assert.deepEqual((await sb.access(req())).error, [401, 'Mot de passe incorrect']);
    assert.equal((await sb.access(req(basic('secret')))).level, 'pro');
    assert.equal((await sb.access(req(basic('faux')))).error[0], 401);
    assert.equal((await sb.access(req('Bearer court'))).error[0], 401, 'jeton trop court refusé sans appel réseau');
    // Administration séparée : le mot de passe pro (entrée du site) n'ouvre jamais l'administration.
    assert.deepEqual(await sb.guard(req(basic('secret'))), [401, 'Mot de passe administrateur requis'], 'mot de passe pro refusé par guard');
    assert.equal((await sb.access(req(basic('secret', 'admin')))).level, 'admin', 'sans ADMIN_PASSWORD, l’ancien mot de passe sert encore par l’entrée d’administration');
    process.env.ADMIN_PASSWORD = 'autre-secret';
    assert.equal((await sb.access(req(basic('secret', 'admin')))).error[0], 401, 'avec ADMIN_PASSWORD, l’ancien mot de passe ne suffit plus');
    assert.equal((await sb.access(req(basic('autre-secret')))).error[0], 401, 'le mot de passe administrateur ne passe pas par l’entrée pro');
    assert.equal((await sb.access(req(basic('autre-secret', 'admin')))).level, 'admin');
    assert.equal((await sb.access(req(basic('secret')))).level, 'pro', 'le mot de passe pro reste valable pour l’espace pro');
    assert.equal(await sb.guard(req(basic('autre-secret', 'admin'))), null);
    process.env.PUBLIC_ACCESS = '1';
    assert.equal((await sb.access(req())).level, 'public');
    assert.equal((await sb.access(req(basic('faux')))).error[0], 401, 'un mauvais mot de passe ne retombe pas en public');
    assert.equal((await sb.access(req(null, 'POST'))).error[0], 405);
    assert.deepEqual(await sb.guard(req()), [401, 'Mot de passe administrateur requis'], 'guard reste réservé à l’administration');
    delete process.env.DASHBOARD_PASSWORD;
    assert.equal((await sb.access(req(basic('autre-secret', 'admin')))).level, 'admin', 'administration sans mot de passe pro');
    delete process.env.ADMIN_PASSWORD;
    assert.equal((await sb.access(req())).level, 'public', 'le public fonctionne sans mot de passe configuré');
    assert.equal((await sb.access(req(basic('secret')))).error[0], 503);
  } finally { globalThis.fetch = realFetch; console.error = realError; require('../api/_lib/limiter.js')._reset(); sb._reset(); for (const k of ['SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY', 'DASHBOARD_PASSWORD', 'ADMIN_PASSWORD', 'PUBLIC_ACCESS']) { if (k in keep) process.env[k] = keep[k]; else delete process.env[k]; } }
  n++;
}

test('méthode : couverture calculée depuis les données, lien de signalement prérempli', () => {
  const d = {matches: [{id: 1, season_code: 'S', round_no: 2, played_on: '2026-12-15', verified: true}, {id: 2, season_code: 'S', round_no: 3, played_on: '2026-12-20', verified: false}, {id: 3, season_code: 'T', round_no: 9}],
    playerStats: [{match_id: 1, player_id: 'a', played: true}, {match_id: 2, player_id: 'b', played: true}, {match_id: 2, player_id: 'c', played: false}, {match_id: 3, player_id: 'z', played: true}],
    links: [{player_id: 'a'}, {player_id: 'z'}]};
  assert.deepEqual(coverage(d, 'S'), {matches: 2, verified: 1, lastRound: 3, lastTag: 'J3', lastDate: '2026-12-20', players: 2, linked: 1});
  const u = new URL(reportUrl('Stats', 'https://exemple.invalid/#tab=stats'));
  assert.equal(u.searchParams.get('title'), '[Erreur de données] Stats');
  assert.ok(u.searchParams.get('body').includes('https://exemple.invalid/#tab=stats'));
  const html = methodScreen(d, 'S', 'https://exemple.invalid/');
  assert.ok(html.includes('50 %') && html.includes('J3') && !/NaN|undefined/.test(html));
});

test('accueil : dernière journée, top 5 par évaluation, leaders', () => {
  const row = (match_id, player_id, points, extra = {}) => ({match_id, player_id, team_code: 'A', source_name: 'Nom ' + player_id, played: true, points, off_rebounds: 1, def_rebounds: 2, assists: 3, steals: 0, blocks: 0, fg2_made: 2, fg2_attempted: 4, fg3_made: 0, fg3_attempted: 0, ft_made: 0, ft_attempted: 0, turnovers: 1, ...extra});
  assert.equal(evaluation(row(1, 'x', 10)), 10 + 3 + 3 - 2 - 1);
  assert.equal(evaluation(row(1, 'x', 10, {efficiency: 22})), 22);
  assert.equal(evaluation({points: 3}), null);
  const d = {matches: [{id: 1, season_code: 'S', round_no: 1, verified: true, played_on: '2026-10-01'}, {id: 2, season_code: 'S', round_no: 2, verified: true, played_on: '2026-10-08'}, {id: 3, season_code: 'S', round_no: 2, verified: false, played_on: '2026-10-09'}],
    playerStats: [row(1, 'a', 40), row(2, 'b', 12), row(2, 'c', 20, {assists: 9}), row(3, 'd', 50)], links: [{player_id: 'c', canonical_name: 'Joueur C'}]};
  const sm = roundSummary(d, 'S');
  assert.equal(sm.round, 2); assert.equal(sm.games.length, 2); assert.deepEqual(sm.rounds, [2, 1]);
  assert.deepEqual(sm.top.map(p => p.name), ['Joueur C', 'Nom b'], 'match non validé exclu, nom canonique utilisé');
  assert.equal(sm.leaders.assists.name, 'Joueur C');
  assert.equal(roundSummary(d, 'S', 1).top[0].name, 'Nom a');
  assert.equal(roundSummary(d, 'T'), null);
});

test('projection Monte-Carlo : matchs restants, sommes cohérentes, reproductible', () => {
  close(phi(0), 0.5, 1e-6); close(phi(1.96), 0.975, 1e-3); close(phi(-1.96), 0.025, 1e-3);
  const T = ['A', 'B', 'C', 'D', 'E', 'F'];
  const g = [];
  for (const h of T) for (const a of T) if (h !== a && g.length < 20) g.push({home: h, away: a, hs: 70 + 3 * (5 - T.indexOf(h)), as: 68 + 3 * (5 - T.indexOf(a))});
  const r = project(T, g, {sims: 3000});
  assert.equal(r.remaining, 30 - 20);
  close(r.rows.reduce((s, x) => s + x.expWins, 0), 30, 1e-6, 'victoires projetées = matchs du calendrier');
  close(r.rows.reduce((s, x) => s + x.playoff, 0), 6, 1e-9, 'six places de play-offs');
  close(project(T, g, {sims: 500, spots: 4}).rows.reduce((s, x) => s + x.playoff, 0), 4, 1e-9);
  close(r.rows.reduce((s, x) => s + x.first, 0), 1, 1e-9);
  for (const x of r.rows) { assert.ok(x.expWins >= x.wins && x.expWins <= x.wins + x.left + 1e-9); close(x.ranks.reduce((s, y) => s + y, 0), 1, 1e-9); }
  assert.equal(r.rows[0].team, 'A', 'la meilleure équipe reste en tête');
  assert.deepEqual(project(T, g, {sims: 3000}).rows.map(x => x.playoff), r.rows.map(x => x.playoff), 'même graine, même résultat');
  assert.equal(project(['A'], []), null);
});


// ---- Espace fans ----
const fans = require('../api/_lib/fans.js');
const fanHandle = require('../api/fans.js').handle;
const atest = async (name, fn) => { await fn(); n++; };
const FAN_A = 'a'.repeat(32), FAN_B = 'b'.repeat(32), SALT = 'sel-de-test';

test('points de pronostic : vainqueur 3, écart à 5 près +2', () => {
  assert.equal(fans.scorePrediction({winner: 'home', margin: 10}, 80, 72), 5);
  assert.equal(fans.scorePrediction({winner: 'home', margin: 20}, 80, 72), 3);
  assert.equal(fans.scorePrediction({winner: 'home', margin: null}, 80, 72), 3);
  assert.equal(fans.scorePrediction({winner: 'away', margin: 8}, 80, 72), 0);
  assert.equal(fans.scorePrediction({winner: 'home'}, null, 72), null);
});

test('clôture des votes : minuit à Tunis, 7 jours après le dernier match', () => {
  assert.equal(fans.roundCloses('2026-12-15'), '2026-12-22T23:00:00.000Z');
});

test('jeton fan haché, code public court sans texte libre', () => {
  const k = fans.fanKey(SALT, FAN_A);
  assert.match(k, /^[0-9a-f]{32}$/);
  assert.notEqual(k, FAN_A);
  assert.match(fans.fanCode(k), /^Fan [0-9A-F]{5}$/);
});

{
  const d = mockData(), last = d.matches.filter(m => m.verified).at(-1);
  // « Maintenant » = 2 jours après la dernière journée validée (round 23 dans les données simulées).
  const now = Date.parse(last.played_on + 'T12:00:00Z') + 2 * 86400000;
  const store = memoryStore(d), cast = (fanId, body, ip = '1.1.1.1', level = 'public') => fans.cast(store, SALT, {fanId, ip, level, body}, now);
  const players = d.playerStats.filter(r => r.match_id === last.id).map(r => r.player_id);

  await atest('vote MVP : joueur du match accepté, modifiable, hors match refusé', async () => {
    assert.equal((await cast(FAN_A, {action: 'mvp', match_id: last.id, player_id: players[0]}))[0], 200);
    assert.equal((await cast(FAN_A, {action: 'mvp', match_id: last.id, player_id: players[1]}))[0], 200);
    assert.equal(store.tables.fan_mvp_votes.length, 1, 'un seul bulletin par appareil et par match');
    assert.equal((await cast(FAN_B, {action: 'mvp', match_id: last.id, player_id: 'XYZ-1'}))[0], 400);
    assert.equal((await cast('pas-un-jeton', {action: 'mvp', match_id: last.id, player_id: players[0]}))[0], 400);
    const old = d.matches.find(m => m.round_no === 2);
    assert.equal((await cast(FAN_B, {action: 'mvp', match_id: old.id, player_id: d.playerStats.find(r => r.match_id === old.id).player_id}))[0], 409, 'journée close');
    const unverified = d.matches.find(m => !m.verified);
    assert.equal((await cast(FAN_B, {action: 'mvp', match_id: unverified.id, player_id: d.playerStats.find(r => r.match_id === unverified.id).player_id}))[0], 409, 'feuille non validée');
  });

  await atest('équipe type : 5 joueurs distincts de la journée', async () => {
    const round = d.matches.filter(m => m.round_no === last.round_no).flatMap(m => d.playerStats.filter(r => r.match_id === m.id).map(r => r.player_id));
    const five = round.slice(0, 5);
    assert.equal((await cast(FAN_A, {action: 'team', season: '2026-2027', round_no: last.round_no, player_ids: five}))[0], 200);
    assert.equal((await cast(FAN_A, {action: 'team', season: '2026-2027', round_no: last.round_no, player_ids: five.slice(0, 4)}))[0], 400);
    assert.equal((await cast(FAN_A, {action: 'team', season: '2026-2027', round_no: last.round_no, player_ids: [...five.slice(0, 4), five[0]]}))[0], 400);
    assert.equal((await cast(FAN_A, {action: 'team', season: '2026-2027', round_no: last.round_no, player_ids: [...five.slice(0, 4), 'XYZ-9']}))[0], 400);
  });

  await atest('calendrier réservé à l’administration, pronostic clos au coup d’envoi', async () => {
    const fx = {action: 'fixture', season: '2026-2027', round_no: 30, home_team: 'JSK', away_team: 'EST', tipoff_at: new Date(now + 86400000).toISOString()};
    assert.equal((await cast(FAN_A, fx))[0], 401);
    assert.equal((await cast(FAN_A, fx, '1.1.1.1', 'admin'))[0], 200);
    assert.equal((await cast(FAN_A, {...fx, home_team: 'ZZZ'}, '1.1.1.1', 'admin'))[0], 400);
    assert.equal(store.tables.fixtures[0].time_tbc, false);
    assert.equal((await cast(FAN_A, {...fx, time_tbc: true}, '1.1.1.1', 'admin'))[0], 200);
    assert.equal(store.tables.fixtures.length, 1); assert.equal(store.tables.fixtures[0].time_tbc, true);
    const id = store.tables.fixtures[0].id;
    assert.equal((await cast(FAN_A, {action: 'predict', fixture_id: id, winner: 'home', margin: 8}))[0], 200);
    assert.equal((await cast(FAN_B, {action: 'predict', fixture_id: id, winner: 'nul'}))[0], 400);
    assert.equal((await cast(FAN_B, {action: 'predict', fixture_id: id, winner: 'away', margin: 0}))[0], 400);
    assert.equal((await cast(FAN_A, {action: 'fixture-delete', id}, '1.1.1.1', 'admin'))[0], 409, 'pronostics existants');
    const late = await fans.cast(store, SALT, {fanId: FAN_B, ip: '2.2.2.2', level: 'public', body: {action: 'predict', fixture_id: id, winner: 'away'}}, now + 2 * 86400000);
    assert.equal(late[0], 409);
  });

  await atest('plafond de bulletins par adresse IP', async () => {
    const m = d.matches.filter(x => x.round_no === last.round_no && x.verified)[0];
    const p = d.playerStats.find(r => r.match_id === m.id).player_id;
    let last429 = null;
    for (let i = 0; i < fans.IP_CAP + 2; i++) last429 = (await cast(i.toString(16).padStart(32, 'c'), {action: 'mvp', match_id: m.id, player_id: p}, '9.9.9.9'))[0];
    assert.equal(last429, 429);
  });

  await atest('résultats publics : décomptes sans jeton, classement après le match', async () => {
    const id = store.tables.fixtures[0].id;
    let r = await fans.results(store, {season: '2026-2027'}, now);
    const f = r.fixtures.find(x => x.id === id);
    assert.equal(f.open, true); assert.equal(f.tally.home, 1); assert.equal(f.result, null);
    const rr = r.rounds.find(x => x.round_no === last.round_no);
    assert.equal(rr.open, true);
    assert.equal(rr.matches.find(x => x.match_id === last.id).ballots, 1);
    assert.equal(rr.team.ballots, 1);
    assert.ok(!JSON.stringify(r).includes(fans.fanKey(SALT, FAN_A)), 'aucune clé fan exposée');
    // Le match se joue : JSK gagne de 9, le pronostic (JSK, 8) vaut 5 points.
    d.matches.push({id: 999, season_code: '2026-2027', round_no: 30, home_team: 'JSK', away_team: 'EST', played_on: '2027-01-10', home_score: 80, away_score: 71, status: 'final', verified: false});
    r = await fans.results(store, {season: '2026-2027'}, now);
    assert.deepEqual(r.leaderboard[0], {code: fans.fanCode(fans.fanKey(SALT, FAN_A)), points: 5, played: 1, correct: 1});
    assert.equal(r.fixtures.find(x => x.id === id).open, false);
    // Classement de la dernière journée jouée, à part de celui de la saison.
    assert.deepEqual(r.round_leaderboard, {round_no: 30, rows: r.leaderboard});
    d.matches.pop();
    assert.equal((await fans.results(store, {season: '2026-2027'}, now)).round_leaderboard, null);
  });

  await atest('profil fan : pseudo unique et filtré, avatar, club, masquage par l’administration', async () => {
    const save = (id, p, ip) => cast(id, {action: 'profile', avatar: 'ball', team: '', ...p}, ip);
    let r = await save(FAN_A, {name: '  Lynx   Fictif ', avatar: 'lion', team: 'JSK'});
    assert.deepEqual(r, [200, {ok: true, profile: {name: 'Lynx Fictif', avatar: 'lion', team: 'JSK', hidden: false}}]);
    r = await save(FAN_B, {name: 'lynx-fictif'});
    assert.equal(r[0], 409); assert.equal(r[1].code, 'nick_taken');
    for (const name of ['a', '<b>x</b>', '0612345678', '😀😀', 'x'.repeat(17), 'nom\u202Einverse']) assert.equal((await save(FAN_B, {name}))[1].code, 'nick_format', name);
    for (const name of ['Fan A1B2C', 'Hoop Salla', 'Admin 1', 'c0nnard', 'C.o.n']) assert.equal((await save(FAN_B, {name}))[1].code, 'nick_refused', name);
    for (const name of ['Constantin', 'Dominique', 'زبيدة', 'نيكول', 'Zied_99']) assert.equal((await save(FAN_B, {name}))[0], 200, name);
    assert.equal((await save(FAN_B, {avatar: 'inconnu'}))[0], 400); assert.equal((await save(FAN_B, {team: 'ZZZ'}))[0], 400);
    assert.equal((await save('pas-un-jeton', {name: 'Test'}))[0], 400);
    // Pseudo vide : retour au code.
    assert.equal((await save(FAN_B, {name: ''}))[1].profile.name, '');
    d.matches.push({id: 999, season_code: '2026-2027', round_no: 30, home_team: 'JSK', away_team: 'EST', played_on: '2027-01-10', home_score: 80, away_score: 71, status: 'final', verified: false});
    const code = fans.fanCode(fans.fanKey(SALT, FAN_A)), row = async () => (await fans.results(store, {season: '2026-2027'}, now)).leaderboard[0];
    assert.deepEqual(await row(), {code, name: 'Lynx Fictif', avatar: 'lion', team: 'JSK', points: 5, played: 1, correct: 1});
    assert.equal((await cast(FAN_B, {action: 'profile-hide', code}))[0], 401);
    assert.equal((await cast(FAN_B, {action: 'profile-hide', code}, '1.1.1.1', 'admin'))[0], 200);
    assert.equal((await row()).name, undefined);
    // Changer de pseudo ne lève pas le masquage.
    assert.equal((await save(FAN_A, {name: 'Autre Fictif'}))[1].profile.hidden, true); assert.equal((await row()).name, undefined);
    assert.equal((await cast('', {action: 'profile-hide', code, hidden: false}, '1.1.1.1', 'admin'))[0], 200);
    assert.equal((await row()).name, 'Autre Fictif');
    assert.equal((await fans.mine(store, SALT, FAN_A, {season: '2026-2027'}))[1].profile.name, 'Autre Fictif');
    // Table absente : le classement reste lisible, avec les codes.
    const err = console.error; console.error = () => {};
    try { const broken = {...store, rows: (t, ...a) => t === 'fan_profiles' ? Promise.reject(Error('absente')) : store.rows(t, ...a)}; assert.deepEqual((await fans.results(broken, {season: '2026-2027'}, now)).leaderboard[0], {code, points: 5, played: 1, correct: 1}); } finally { console.error = err; }
    let last = 0;
    for (let i = 0; i <= fans.IP_CAP; i++) last = (await save(i.toString(16).padStart(32, 'e'), {}, '8.8.8.8'))[0];
    assert.equal(last, 429);
    d.matches.pop(); store.tables.fan_profiles.length = 0;
  });

  await atest('e-mail du fan : code, profil retrouvé sur un autre appareil, limites, effacement', async () => {
    const sent = [], mail = {daily: 90, async send(to, code, lang) { sent.push({to, code, lang}); }};
    const go = (fanId, body, {ip = '5.5.5.5', at = now, m = mail} = {}) => fans.cast(store, SALT, {fanId, ip, level: 'public', body, mail: m}, at);
    const me = async id => (await fans.mine(store, SALT, id, {season: '2026-2027'}, mail))[1];
    const [A, B, C] = ['1a', '2b', '3c'].map(x => x.repeat(16)), wrong = code => String((Number(code) + 1) % 1000000).padStart(6, '0');
    assert.equal((await go(A, {action: 'email-code', email: 'fan@exemple.org'}, {m: null}))[1].code, 'mail_off');
    for (const email of ['', 'pas-une-adresse', 'a@b', 'a b@exemple.org', 'a@exemple.org,b@exemple.org', 'x'.repeat(260) + '@exemple.org']) assert.equal((await go(A, {action: 'email-code', email}))[1].code, 'mail_format', email);
    assert.equal(sent.length, 0);
    await go(A, {action: 'profile', name: 'Fan Mobile', avatar: 'lion', team: 'JSK'});
    const code = (await me(A)).code;
    assert.deepEqual(await go(A, {action: 'email-code', email: ' Fan@Exemple.org ', lang: 'ar'}), [200, {ok: true}]);
    assert.equal(sent[0].to, 'fan@exemple.org'); assert.match(sent[0].code, /^\d{6}$/); assert.equal(sent[0].lang, 'ar');
    // Ni l'adresse ni le code ne sont enregistrés.
    assert.ok(!/exemple|"\d{6}"/i.test(JSON.stringify([store.tables.fan_emails, store.tables.fan_email_codes])));
    assert.equal((await go(A, {action: 'email-verify', code: wrong(sent[0].code)}))[1].code, 'mail_code');
    assert.equal((await go(B, {action: 'email-verify', code: sent[0].code}))[1].code, 'mail_expired', 'code lié à l’appareil qui l’a demandé');
    assert.deepEqual(await go(A, {action: 'email-verify', code: sent[0].code}), [200, {ok: true, restored: false}]);
    assert.equal((await go(A, {action: 'email-verify', code: sent[0].code}))[1].code, 'mail_expired', 'code utilisable une seule fois');
    assert.deepEqual((await me(A)).email, {on: true, linked: true});
    assert.equal((await go(A, {action: 'email-code', email: 'autre@exemple.org'}))[1].code, 'mail_linked');
    // Même adresse sur un autre appareil : même réponse à la demande, puis le profil s'ouvre.
    assert.deepEqual(await go(B, {action: 'email-code', email: 'fan@exemple.org'}), [200, {ok: true}]);
    assert.equal((await go(B, {action: 'email-verify', code: sent.at(-1).code}, {at: now + 11 * 60000}))[1].code, 'mail_expired');
    assert.deepEqual(await go(B, {action: 'email-verify', code: sent.at(-1).code}), [200, {ok: true, restored: true, profile: {team: 'JSK'}}]);
    assert.equal((await me(B)).code, code); assert.equal((await me(B)).profile.name, 'Fan Mobile');
    await go(B, {action: 'profile', name: 'Fan Partout', avatar: 'lion', team: ''});
    assert.equal((await me(A)).profile.name, 'Fan Partout');
    // Dissocier : les deux appareils gardent le profil, l'adresse redevient libre.
    assert.equal((await go(B, {action: 'email-unlink'}))[0], 200);
    assert.equal((await me(A)).email.linked, false); assert.equal((await me(B)).code, code);
    // Cinq essais par code, bon code compris ensuite.
    await go(C, {action: 'email-code', email: 'fan@exemple.org'});
    for (let i = 0; i < 5; i++) assert.equal((await go(C, {action: 'email-verify', code: wrong(sent.at(-1).code)}))[1].code, 'mail_code');
    assert.equal((await go(C, {action: 'email-verify', code: sent.at(-1).code}))[1].code, 'mail_tries');
    // Cinq codes par jour et par adresse, plafond du site, compteur en panne : aucun envoi de trop.
    let r; for (let i = 0; i < 3; i++) r = await go(C, {action: 'email-code', email: 'fan@exemple.org'}, {ip: '6.6.6.' + i});
    const n = sent.length; assert.equal(r[1].code, 'mail_limit'); assert.equal(n, 5);
    assert.equal((await go(C, {action: 'email-code', email: 'plafond@exemple.org'}, {m: {...mail, daily: 3}}))[1].code, 'mail_limit');
    await assert.rejects(fans.cast({...store, attempt: async () => { throw Error('panne'); }}, SALT, {fanId: C, ip: '7.7.7.7', level: 'public', body: {action: 'email-code', email: 'panne@exemple.org'}, mail}, now));
    assert.equal(sent.length, n);
    // Effacement depuis un appareil relié : plus aucune trace du profil.
    const keyA = fans.fanKey(SALT, A);
    store.tables.fan_predictions.push({fixture_id: 'x', fan_key: keyA, season_code: '2026-2027', winner: 'home'});
    assert.equal((await go(B, {action: 'erase'}))[0], 200);
    assert.ok(!JSON.stringify(store.tables).includes(keyA)); assert.notEqual((await me(B)).code, code);
    // Tables pas encore créées : l'espace fans marche comme avant.
    const old = {...store, rows: (t, ...a) => /fan_(devices|emails)/.test(t) ? Promise.reject(Error('Database read failed: ' + t + ' 404')) : store.rows(t, ...a)};
    assert.equal((await fans.mine(old, SALT, A, {season: '2026-2027'}))[1].code, code);
  });

  await atest('mini-ligues : création, invitation, points depuis la création, retrait, départ, effacement', async () => {
    const d = mockData(), store = memoryStore(d), lg = require('../api/_lib/fanleagues.js'), S = '2026-2027', at = Date.parse('2027-01-10T12:00:00Z');
    const [A, B, C] = ['1', '2', '3'].map(x => x.repeat(32)), go = (fanId, body, now = at, ip = '3.3.3.3') => fans.cast(store, SALT, {fanId, ip, level: 'public', body: {season: S, ...body}}, now);
    const see = async (id, code) => (await fans.leagues(store, SALT, id, {season: S, code}))[1];
    assert.equal((await go(A, {action: 'league-create', name: 'Ligue Fictive', nick: 'Alpha'}))[1].code, 'league_season');
    const game = (id, round_no, day) => ({id, season_code: S, round_no, home_team: 'JSK', away_team: 'EST', tipoff_at: day + 'T14:00:00.000Z'});
    store.tables.fixtures.push(game('avant', 41, '2027-01-08'), game('un', 42, '2027-01-12'), game('deux', 43, '2027-01-14'));
    for (const name of ['x', '<b>ligue</b>', '😀😀', 'y'.repeat(25), '0612345678a']) assert.equal((await go(A, {action: 'league-create', name, nick: 'Alpha'}))[1].code, 'league_format', name);
    for (const name of ['HoopSalla', 'Les c0nnards']) assert.equal((await go(A, {action: 'league-create', name, nick: 'Alpha'}))[1].code, 'league_refused', name);
    assert.equal((await go(A, {action: 'league-create', name: 'Ligue Fictive'}))[1].code, 'nick_format', 'pseudo demandé');
    assert.equal(store.tables.fan_leagues.length, 0);
    const [s, made] = await go(A, {action: 'league-create', name: ' L’équipe  du café ', nick: 'Alpha'});
    assert.equal(s, 200); assert.match(made.code, lg.CODE);
    const code = made.code;
    // Invitation : code tapé en minuscules, nom et créateur visibles, aucune clé.
    assert.deepEqual((await see(B, ' ' + code.toLowerCase())).invite, {code, name: 'L’équipe du café', season: S, members: 1, by: 'Alpha', joined: false, full: false, removed: false});
    assert.equal((await see(B, 'ZZZZZZZZ')).invite, null); assert.equal((await see(B, "';drop")).invite, null);
    assert.equal((await go(B, {action: 'league-join', code, nick: 'Alpha'}))[1].code, 'nick_taken');
    assert.equal((await go(B, {action: 'league-join', code, nick: 'Bravo'}, at + 1000))[0], 200);
    assert.equal((await go(B, {action: 'league-join', code}, at + 2000))[0], 200, 'déjà membre : sans effet');
    assert.equal((await go(C, {action: 'league-join', code, nick: 'Charlie'}, at + 3000))[0], 200);
    assert.equal(store.tables.fan_league_members.length, 3);
    // Points : seulement les matchs qui débutent après la création ; dernière journée à part.
    const pick = (id, fanId, winner, margin = null) => store.tables.fan_predictions.push({fixture_id: id, fan_key: fans.fanKey(SALT, fanId), season_code: S, winner, margin});
    pick('avant', C, 'home', 10); pick('un', A, 'home', 10); pick('un', B, 'away'); pick('deux', B, 'home'); pick('deux', A, 'away');
    for (const [id, r, day] of [['avant', 41, '2027-01-08'], ['un', 42, '2027-01-12'], ['deux', 43, '2027-01-14']]) d.matches.push({id: 'lg-' + id, season_code: S, round_no: r, home_team: 'JSK', away_team: 'EST', played_on: day, home_score: 80, away_score: 70, status: 'final', verified: true});
    let l = (await see(B)).leagues[0];
    assert.deepEqual(l.rows.map(r => [r.name, r.points, r.last, r.correct, r.played]), [['Alpha', 5, 0, 1, 2], ['Bravo', 3, 3, 1, 2], ['Charlie', 0, 0, 0, 0]]);
    assert.equal(l.last_round, 43); assert.equal(l.owner, false); assert.ok(l.rows[1].me && l.rows[0].owner);
    assert.ok(![A, B, C].some(x => JSON.stringify(l).includes(fans.fanKey(SALT, x))), 'aucune clé de fan exposée');
    assert.equal((await see(FAN_A)).leagues.length, 0, 'classement réservé aux membres');
    // Retrait par le créateur seulement, sans retour possible par le même lien.
    const codeC = l.rows[2].code;
    assert.equal((await go(B, {action: 'league-remove', code, fan: codeC}))[1].code, 'league_owner');
    assert.equal((await go(FAN_A, {action: 'league-delete', code}))[0], 403);
    assert.equal((await go(A, {action: 'league-remove', code, fan: codeC}))[0], 200);
    assert.equal((await go(C, {action: 'league-join', code}))[1].code, 'league_removed'); assert.equal((await see(C)).leagues.length, 0);
    // Le créateur efface ses données : la ligue passe au membre suivant, puis disparaît avec lui.
    assert.equal((await go(A, {action: 'erase'}))[0], 200);
    l = (await see(B)).leagues[0]; assert.equal(l.owner, true); assert.equal(l.rows.length, 1);
    assert.equal((await go(B, {action: 'league-leave', code}))[0], 200);
    assert.deepEqual([store.tables.fan_leagues.length, store.tables.fan_league_members.length], [0, 0]);
    // Limites : ligue complète, ligues par fan, créations par connexion.
    let r; for (let i = 0; i <= lg.PER_FAN; i++) r = await go(B, {action: 'league-create', name: 'Ligue fictive'}); assert.equal(r[1].code, 'league_max');
    const full = store.tables.fan_leagues[0].code; for (let i = 1; i < lg.MEMBERS; i++) store.tables.fan_league_members.push({code: full, fan_key: i.toString(16).padStart(32, '0'), removed: false, joined_at: ''});
    assert.equal((await go(C, {action: 'league-join', code: full}))[1].code, 'league_full');
    const busy = {...store, attempt: async () => lg.PER_IP + 1}; assert.equal((await fans.cast(busy, SALT, {fanId: C, ip: '1', level: 'public', body: {action: 'league-create', name: 'Encore une', season: S}}, at))[1].code, 'league_limit');
    // Tables pas encore créées : le reste de l'espace fans marche, l'effacement aussi.
    const old = {...store, rows: (t, ...a) => /fan_league/.test(t) ? Promise.reject(Error('Database read failed: ' + t + ' 404')) : store.rows(t, ...a)};
    assert.deepEqual((await fans.leagues(old, SALT, B, {season: S}))[1], {leagues: [], off: true});
    assert.equal((await fans.cast(old, SALT, {fanId: B, ip: '1', level: 'public', body: {action: 'league-create', name: 'Encore', season: S}}, at))[1].code, 'league_off');
    assert.equal((await fans.cast(old, SALT, {fanId: B, ip: '1', level: 'public', body: {action: 'erase'}}, at))[0], 200);
    // Page d'invitation : aperçu dans une messagerie, nom échappé, ouverture de la vue Ligues ; lien inconnu renvoyé vers l'application.
    const pages = require('../api/_lib/pages.js'), page = (lang, i) => pages.handle({page: 'invite', slug: 'ABCD2345', lang}, {loadInvite: async () => i});
    const [st, , html] = await page('ar', {code: 'ABCD2345', name: 'A&B "amis"', members: 2});
    assert.equal(st, 200); assert.match(html, /og:title" content="[^"]*A&amp;B &quot;amis&quot;/); assert.match(html, /noindex/); assert.match(html, /url=\/\?lang=ar&amp;via=ligue#tab=fans&amp;fview=league&amp;ligue=ABCD2345/);
    assert.deepEqual((await page('fr', null)).slice(0, 1).concat((await page('fr', null))[3]), [302, '/?via=ligue#tab=fans&fview=league&ligue=ABCD2345']);
  });
  await atest('e-mail du fan : message en trois langues, sans contenu du visiteur', async () => {
    const {message, mailer} = require('../api/_lib/fanmail.js');
    for (const l of ['fr', 'ar', 'en', '__proto__', '<b>']) { const m = message('012345', l); assert.ok(m.subject.includes('012345') && m.text.includes('012345') && m.html.includes('012345')); assert.ok(!m.html.includes('undefined') && !m.html.includes('<b>')); }
    assert.ok(message('012345', 'ar').html.includes('dir="rtl"')); assert.equal(mailer({}), null);
  });

  await atest('avatars : mêmes choix côté page et côté serveur', async () => {
    const src = require('node:fs').readFileSync(new URL('../public/fans.js', import.meta.url), 'utf8');
    assert.deepEqual([.../const AVATARS = \{([^}]*)\}/.exec(src)[1].matchAll(/(\w+):/g)].map(x => x[1]), fans.AVATARS);
  });

  await atest('API : votes de l’appareil, saison invalide, corps illisible', async () => {
    const req = (method, url, headers = {}, body) => ({method, url, headers, body});
    let [status, body] = await fanHandle(store, SALT, req('GET', '/api/fans?season=2026-2027&mine=1', {'x-fan-id': FAN_A}), 'public', now);
    assert.equal(status, 200);
    assert.equal(body.mvp[String(last.id)], players[1]);
    assert.equal(Object.keys(body.predictions).length, 1);
    [status] = await fanHandle(store, SALT, req('GET', '/api/fans?season=abc'), 'public', now);
    assert.equal(status, 400);
    [status] = await fanHandle(store, SALT, req('POST', '/api/fans', {'x-fan-id': FAN_A}, '{pas du json'), 'public', now);
    assert.equal(status, 400);
    const [s2, out, cache] = await fanHandle(store, SALT, req('POST', '/api/fans?season=2026-2027', {'x-fan-id': FAN_B}, {action: 'mvp', match_id: last.id, player_id: players[2]}), 'public', now);
    assert.equal(s2, 200); assert.equal(cache, 'private'); assert.equal(out.results.status, 'ok');
  });
}

// ---- Fiches enrichies (espace administrateur) ----
{
  const prof = require('../api/_lib/profiles.js');
  const profHandle = require('../api/profiles.js').handle;
  const data = mockData(), store = memoryStore(data), key = data.links[0].canonical_key;
  const run = async () => {
    let [status, out] = await prof.save(store, 'public', {action: 'team', key: 'JSK', profile: {city: 'Kairouan'}});
    assert.equal(status, 401, 'public ne peut pas écrire');
    [status, out] = await prof.save(store, 'admin', {action: 'team', key: 'XXX', profile: {}});
    assert.equal(status, 400);
    [status, out] = await prof.save(store, 'admin', {action: 'team', key: 'JSK', profile: {city: 'Kairouan'}});
    assert.equal(status, 400); assert.match(out.error, /source/);
    [status, out] = await prof.save(store, 'admin', {action: 'team', key: 'JSK', profile: {city: 'Kairouan', founded_year: '1942', logo_url: 'http://exemple.org/l.png', sources: ['https://exemple.org/club']}});
    assert.equal(status, 400); assert.match(out.error, /https/);
    [status, out] = await prof.save(store, 'admin', {action: 'team', key: 'JSK', profile: {city: 'Kairouan', founded_year: '1942', logo_url: 'https://exemple.org/l.png', logo_rights_ok: true, sources: 'https://exemple.org/club'}});
    assert.equal(status, 400); assert.match(out.error, /Crédit/);
    [status] = await prof.save(store, 'admin', {action: 'team', key: 'JSK', profile: {city: 'Kairouan', founded_year: '1942', logo_url: 'https://exemple.org/l.png', sources: 'https://exemple.org/club https://exemple.org/club'}});
    assert.equal(status, 200);
    const row = store.tables.team_profiles[0];
    assert.equal(row.founded_year, 1942); assert.deepEqual(row.sources, ['https://exemple.org/club']); assert.equal(row.logo_rights_ok, false);
    // Image sans droits vérifiés : visible en pro, masquée en public.
    assert.equal((await prof.list(store, 'admin')).teams[0].logo_url, 'https://exemple.org/l.png');
    assert.equal((await prof.list(store, 'public')).teams[0].logo_url, null);
    [status] = await prof.save(store, 'admin', {action: 'player', key, profile: {height_cm: '300', sources: ['https://exemple.org/j']}});
    assert.equal(status, 400);
    [status] = await prof.save(store, 'admin', {action: 'player', key, profile: {height_cm: '198', position: 'Pivot', photo_url: 'https://exemple.org/p.jpg', photo_credit: 'Exemple, CC BY 4.0', photo_rights_ok: true, sources: ['https://exemple.org/j']}});
    assert.equal(status, 200);
    assert.equal((await prof.list(store, 'public')).players[0].photo_url, 'https://exemple.org/p.jpg');
    [status] = await prof.save(store, 'admin', {action: 'player', key: 'inconnu', profile: {}});
    assert.equal(status, 400);
    // Faits : source obligatoire, modification et suppression.
    [status, out] = await prof.save(store, 'admin', {action: 'fact', subject_type: 'player', subject_key: key, fact: {kind: 'transfert', label: 'Arrivée au club'}});
    assert.equal(status, 400); assert.match(out.error, /Source/);
    [status] = await prof.save(store, 'admin', {action: 'fact', subject_type: 'player', subject_key: key, fact: {kind: 'transfert', season: '2025-2026', label: 'Arrivée au club', source_url: 'https://exemple.org/t'}});
    assert.equal(status, 200);
    const id = store.tables.profile_facts[0].id;
    [status] = await prof.save(store, 'admin', {action: 'fact', subject_type: 'player', subject_key: key, fact: {id, kind: 'palmares', label: 'Champion', source_url: 'https://exemple.org/t'}});
    assert.equal(status, 200); assert.equal(store.tables.profile_facts.length, 1); assert.equal(store.tables.profile_facts[0].kind, 'palmares');
    const req = (method, body) => ({method, url: '/api/profiles', headers: {}, body});
    const [s3, o3, cache] = await profHandle(store, req('POST', {action: 'fact-delete', id}), 'admin');
    assert.equal(s3, 200); assert.equal(cache, 'private'); assert.equal(o3.profiles.facts.length, 0);
    const [s4, , c4] = await profHandle(store, req('GET'), 'public');
    assert.equal(s4, 200); assert.equal(c4, 'public');
    // Images : signature vérifiée, taille bornée, espace pro seulement.
    const png = 'data:image/png;base64,' + Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]).toString('base64');
    let [si, oi] = await prof.save(store, 'admin', {action: 'image', subject_type: 'team', subject_key: 'JSK', data: png}, 1e12);
    assert.equal(si, 200); assert.match(oi.url, /^https:\/\/exemple\.org\/stockage\/team\/[0-9a-f]{16}-[0-9a-z]+\.png$/);
    [si, oi] = await prof.save(store, 'admin', {action: 'image', subject_type: 'team', subject_key: 'JSK', data: 'data:image/svg+xml;base64,' + Buffer.from('<svg onload="x()"/>').toString('base64')});
    assert.equal(si, 400); assert.match(oi.error, /PNG/);
    [si] = await prof.save(store, 'admin', {action: 'image', subject_type: 'team', subject_key: 'JSK', data: 'data:image/png;base64,' + Buffer.alloc(prof.MAX_IMAGE + 1, 1).toString('base64')});
    assert.equal(si, 400);
    [si] = await prof.save(store, 'public', {action: 'image', subject_type: 'team', subject_key: 'JSK', data: png});
    assert.equal(si, 401);
    [si] = await prof.save(store, 'admin', {action: 'image', subject_type: 'player', subject_key: 'inconnu', data: png});
    assert.equal(si, 400);
    assert.equal(store.tables.images.length, 1);
  };
  await run(); n++;
}
test('langues : notes de méthode, légendes et formulaires entièrement traduits (lot 9)', () => {
  const notes = [
    "Estimations box score : USG mesure les actions terminées (tirs, LF × 0,44, pertes), pas le temps de possession de balle. +/- ON/OFF par 40 minutes, non ajusté aux adversaires, rotations et contexte ; ce n’est pas un Net Rating par 100 possessions. Aucun tracking ni play-by-play. Les valeurs manquantes restent indisponibles.",
    "Tri par pourcentage de victoires puis différentiel moyen. Pts = 2 par victoire, 1 par défaite (barème FIBA, forfaits non distingués). Départages officiels (confrontations directes) non appliqués : classement indicatif. Trait épais : qualification en play-offs (les 6 premiers). Scores finaux de tous les matchs importés ; ORtg/DRtg sur les lignes d’équipe disponibles.",
    "Mêmes filtres, même seuil de matchs et même mode que le tableau ci-dessous (Par match, minimum 3 matchs).",
    "Classements provisoires : données collectives disponibles pour les équipes, box scores complets uniquement pour les joueurs. Pourcentages calculés sur les tirs cumulés ; minimum 3 matchs. Les pertes de balle sont classées par volume décroissant.",
    "Référence : championnat, saison et phase sélectionnées, indépendamment du filtre équipe. Minimum 5 matchs et 100 minutes. Seuils : TS/eFG 40 tentatives équivalentes/FGA, 2P/3P/LF 20 tentatives, AST/TOV 5 pertes, ON/OFF 100 min de chaque côté. P = part des joueurs éligibles à valeur inférieure ou égale (inversée pour TOV%). Les identités non rapprochées restent signalées. USG mesure le volume, pas la qualité ; les percentiles ne sont pas des notes globales.",
    ": écart d’au moins 15 % avec la moyenne de la saison (pertes : moins = vert ; minutes et +/- non colorés en écart). Non coloré sous 3 matchs. Petits échantillons : lire avec la colonne MJ.",
    "Grain : joueur-saison · 36 joueurs retenus sur 36 (0 sous 100 min), 4 équipes, 46 matchs validés · variance expliquée PC1+PC2 : 69 % · k = 2 retenu par silhouette (silhouette k=2 : 0,46 · k=3 : 0,32 · k=4 : 0,25 · k=5 : 0,24 · k=6 : 0,19) · données jusqu’au 2026-12-09 · player-dna-1.1.0",
    "Seuil : 100 minutes sur box scores validés ; les petits volumes restent bruités (TS%, 3PA/FGA).",
    "Profils non exclusifs : P75 sur deux indicateurs du rôle. BH = 2×AST−TOV ; /40 par minutes cumulées. Rebonds % estimés à partir des minutes et opportunités équipe/adversaire. Activité défensive = interceptions + contres + rebonds défensifs ; ne mesure pas la défense globale.",
    "Indicateurs de saison (ratings pour 100 possessions estimées) ; moyenne Top 4 = moyenne simple des équipes de référence. Le Top 4 suit le classement actuel des filtres, pas le classement au moment de chaque match. Échantillons courts : lire avec les bilans.",
    "Points par match ; ratings pour 100 possessions estimées. Petits échantillons : lire avec la colonne MJ.",
    "Grain : équipe-match · 96 observations, 4 équipes, 0 exclues · variance expliquée PC1+PC2 : 41 % · k = 2 retenu par silhouette (k=2 : 0,14 · k=3 : 0,12 · k=4 : 0,12 · k=5 : 0,12 · k=6 : 0,12) · données jusqu’au 2026-12-12 · team-dna-1.2.0",
    "Calendrier des matchs à venir · espace pro",
    "Pour corriger une heure : ressaisir le même match (même journée, domicile, extérieur) avec la bonne heure. Les pronostics ferment automatiquement au coup d’envoi. Un match qui a déjà des pronostics ne peut plus être retiré. Le résultat est lu dans les matchs importés.",
    "Seuil de classement percentile : 100 minutes ON et 100 minutes OFF ; affichage brut possible sous ce seuil. Non ajusté aux coéquipiers et adversaires ; ce n’est pas un Net Rating par 100 possessions.",
    "((V du 1er − V) + (D − D du 1er)) ÷ 2.",
    "Lecture : compare l’attaque d’une équipe à ce que l’adversaire concède, chacun par rapport à la moyenne de la ligue. Indication descriptive, pas une prédiction.",
    "Intervalle à 90 % : 2,2 à 11,3 pts · soit ≈ 1,8 victoire(s) de plus sur ses 24 matchs · dans un match à 50/50 : +9,4 pts.",
    "Gain des KPIs avancés sur les mêmes plis : 0,025 ± 0,079 de log loss (meilleurs sur 36/50 plis). λ retenu : 3 (Four Factors), 3 (avec KPIs). Four Factors par défaut ; KPIs avancés retenus seulement si leur gain de log loss en validation croisée imbriquée (mêmes 10 × 5 plis) dépasse 0.005 et 1,645 erreur type corrigée.",
    "Indicateur : l’équipe qui fait mieux…",
    "Grain : match (point de vue domicile) · 48 matchs (28 victoires à domicile), 0 exclus · validation croisée stratifiée répétée (10 × 5 plis), imbriquée : λ choisi dans chaque pli d’entraînement · bootstrap des matchs (300 tirages, λ fixé), intervalles 5 %–95 % · données jusqu’au 2026-12-12 · win-factors-1.0.0",
    "Toute la ligue · 96 matchs",
    "Seuil : 15,73 % (médiane descriptive, recalculée sur les filtres). Haut : strictement supérieur ; bas : inférieur ou égal. 0 sans USG exclu(s) du split, pas du tableau d’historique. Taux calculés sur sommes, autres indicateurs par match."
    ];
  const FR = /[éèêàùç]|\b(les|des|par|sur|avec|pour|matchs|équipes?|joueurs|tirs|seuil|plis)\b/i;
  for (const n of notes) for (const l of ['en', 'ar']) assert.ok(!FR.test(translateText(n, l)), l + ' : ' + translateText(n, l));
});
test('langues : chaque texte traduit en arabe l’est aussi en anglais, et inversement', () => {
  assert.deepEqual(Object.keys(AR).filter(k => !(k in EN)), []);
  assert.deepEqual(Object.keys(EN).filter(k => !(k in AR)), []);
});
test('langues : modèles de l’interface complets et textes construits traduits', () => {
  const count = (x, c) => x.split(c).length;
  for (const [fr, v] of Object.entries(UI)) {
    assert.equal(v.length, 2, fr);
    for (const x of v) { assert.ok(x, fr); assert.equal(count(x, '#'), count(fr, '#'), fr); assert.equal(count(x, '@'), count(fr, '@'), fr); }
  }
  setTeamCodes(['AAA', 'BBB']);
  assert.equal(translateText('AAA · J10 · V 90–80 vs BBB · bilan 4-6', 'en'), 'AAA · R10 · W 90–80 vs BBB · record 4-6');
  assert.equal(translateText('Classement', 'ar'), AR['Classement']);
  assert.equal(translateText('Trier par PTS', 'en'), 'Sort by PTS');
  assert.equal(translateText('Joueur Fictif', 'en'), 'Joueur Fictif');
  assert.equal(translateText('Classement', 'fr'), 'Classement');
  assert.equal(translateText(EN['Bilan'], 'en'), EN['Bilan']);
  assert.equal(translateText('. AAA en fait partie : référence = les 3 autres équipes du Top 4.', 'en'), '. AAA is one of them: reference = the 3 other Top 4 teams.');
});

{
  const {fanProfile} = await import('../public/fans.js');
  test('profil fan : XP, niveau et badges à partir des votes et pronostics notés', () => {
    const res = {rules: {points: {winner: 3, margin: 2, marginTolerance: 5}}, fixtures: [
      {id: 'f1', result: {home_score: 80, away_score: 71}}, {id: 'f2', result: {home_score: 60, away_score: 70}}, {id: 'f3', result: null}]};
    const my = {code: 'Fan ABCDE', mvp: {m1: 'p1', m2: 'p2'}, team: {'3': ['a', 'b', 'c', 'd', 'e']}, predictions: {f1: {winner: 'home', margin: 8}, f2: {winner: 'home', margin: null}, f3: {winner: 'away', margin: null}}};
    const pr = fanProfile(my, res, [{id: 'm1', round_no: 3}, {id: 'm2', round_no: 4}]);
    assert.equal(pr.points, 5); assert.equal(pr.correct, 1); assert.equal(pr.exact, 1); assert.equal(pr.scored, 2);
    assert.equal(pr.xp, 10 * 2 + 20 + 5 * 3 + 10 * 5);
    assert.equal(pr.level, 2); assert.equal(pr.rounds, 2);
    const b = Object.fromEntries(pr.badges.map(x => [x.id, x]));
    assert.ok(b.first.done && b.coach.done && b.sharp.done);
    assert.ok(!b.scout.done && b.scout.have === 3 && b.scout.need === 5);
    assert.equal(fanProfile({mvp: {}, team: {}, predictions: {}}, res, []).level, 1);
  });
}
{
  const {recap, preview, records, teamRecords} = await import('../public/insights.js');
  const g = {id: 9, round_no: 3, home_team: 'AAA', away_team: 'BBB', home_score: 80, away_score: 70, periods: [[15, 20], [15, 18], [28, 12], [22, 20]]};
  const row = (t, o) => ({team_code: t, fg2_made: 20, fg2_attempted: 40, fg3_made: 5, fg3_attempted: 20, ft_made: 10, off_rebounds: 8, turnovers: 10, ...o});
  const lines = recap(g, {teamRows: [row('AAA', {turnovers: 6}), row('BBB', {turnovers: 18})], playerRows: [{team_code: 'AAA', source_name: 'Joueur Fictif', efficiency: 25, points: 20, off_rebounds: 2, def_rebounds: 6, assists: 3}],
    history: [{home_team: 'AAA', away_team: 'CCC', home_score: 70, away_score: 60}, {home_team: 'DDD', away_team: 'AAA', home_score: 60, away_score: 70}, g]});
  assert.match(lines[0], /^AAA bat BBB 80–70/);
  assert.ok(lines.some(x => /Mené de 8 points à la pause/.test(x)), lines.join('|'));
  assert.ok(lines.some(x => /moins de balles perdues \(6 contre 18\)/.test(x)));
  assert.ok(lines.some(x => /Joueur Fictif \(AAA\)/.test(x)));
  assert.ok(lines.some(x => /3e victoire de suite pour AAA/.test(x)));
  assert.deepEqual(recap({...g, away_score: 80}), []);
  const fa = {w: 4, l: 1, n: 5, games: [1, 1, 1, 1, 0].map((w, i) => ({opp: i === 2 ? 'BBB' : 'X', pf: w ? 80 : 60, pa: 70, round: i + 1}))};
  const fb = {w: 1, l: 4, n: 5, games: [0, 0, 0, 0, 1].map(w => ({opp: 'Y', pf: w ? 80 : 60, pa: 70, round: 1}))};
  assert.match(preview('AAA', 'BBB', {...fa, games: fa.games.map(g => ({...g, tag: 'PO1'}))}, fb), /Dernier duel \(PO1\)/);
  assert.match(preview('AAA', 'BBB', fa, fb), /AAA \(4-1\) reçoit BBB \(1-4\).*AAA arrive en forme : 4 victoires.*Dernier duel \(J3\) : victoire de AAA de 10 points/);
  const rec = records([{points: 30, match_id: 1}, {points: 12, match_id: 2, blocks: 4}, {points: null}]);
  assert.equal(rec.find(r => r.key === 'points').v, 30);
  assert.equal(rec.find(r => r.key === 'blocks').v, 4);
  assert.ok(!rec.find(r => r.key === 'steals'));
  const tr = teamRecords([g, {...g, id: 10, home_score: 60, away_score: 95}], 'BBB');
  assert.equal(tr.find(r => r.key === 'win').v, 35);
  n++;
}
{
  const {against} = await import('../public/visual.js');
  assert.equal(against('CA'), '#4b5563'); assert.equal(against('ESS'), '#4b5563'); assert.equal(against('JSK'), '#e8203a'); n++;
}
{
  // Plusieurs compétitions : saison -> compétition, saisons jouées, sélecteur, clubs, état valide.
  const d = {
    competitions: [{code: 'TUN-PROA', name_fr: 'Ligue A', name_ar: 'أ', name_en: 'League A', sort_order: 1}, {code: 'AAA-CUP', name_fr: 'Coupe', name_ar: 'كأس', name_en: 'Cup', sort_order: 5}, {code: 'BBB-L1', name_fr: 'Ligue B', name_ar: 'ب', name_en: 'League B', sort_order: 9}],
    seasons: [{code: '2025-2026', competition_code: 'TUN-PROA'}, {code: '2026-2027', competition_code: 'TUN-PROA'}, {code: 'BBB-L1-2026-2027', competition_code: 'BBB-L1'}],
    teams: [{code: 'AAA'}, {code: 'BBB'}, {code: 'CCC'}, {code: 'DDD'}],
    matches: [{season_code: '2026-2027', home_team: 'AAA', away_team: 'BBB'}, {season_code: '2025-2026', home_team: 'AAA', away_team: 'CCC'}, {season_code: 'BBB-L1-2026-2027', home_team: 'DDD', away_team: 'CCC'}, {season_code: '2027-2028', home_team: 'AAA', away_team: 'BBB'}],
  };
  assert.equal(competitionOf(d, 'BBB-L1-2026-2027'), 'BBB-L1');
  assert.equal(competitionOf(d, '2027-2028'), 'TUN-PROA', 'saison inconnue = Pro A');
  assert.deepEqual(seasonsOf(d, 'TUN-PROA'), ['2027-2028', '2026-2027', '2025-2026']);
  assert.deepEqual(competitionOptions(d, 'en').map(c => [c.code, c.label, c.live]), [['TUN-PROA', 'League A', true], ['BBB-L1', 'League B', true], ['AAA-CUP', 'Cup', false]]);
  assert.deepEqual(teamsOf(d, 'BBB-L1').map(t => t.code), ['CCC', 'DDD']);
  const st = normalizeScope(d, {competition: 'AAA-CUP', season: 'BBB-L1-2026-2027', phase: 'x'});
  assert.equal(st.competition, 'BBB-L1', 'compétition sans match remplacée par celle de la saison');
  assert.equal(st.season, 'BBB-L1-2026-2027'); assert.equal(st.phase, 'x');
  const st2 = normalizeScope(d, {competition: 'BBB-L1', season: '2026-2027', phase: 'x'});
  assert.equal(st2.season, 'BBB-L1-2026-2027'); assert.equal(st2.phase, 'all');
  assert.deepEqual(competitionOptions({matches: []}).map(c => c.code), ['TUN-PROA'], 'ancienne API : Pro A seule');
  const {SEASON_RE} = require('../api/_lib/supabase.js');
  for (const ok of ['2026-2027', 'LBN-D1-2026-2027', 'BAL-2027', 'AFR-RTB-2026-2027']) assert.ok(SEASON_RE.test(ok), ok);
  for (const ko of ['2026', 'lbn-2026-2027', "2026-2027'", 'A-B-C-D-2026-2027']) assert.ok(!SEASON_RE.test(ko), ko);
  n++;
}
{
  // Comptes de l'espace pro : connexion, abonnement actif, formule, places, gestion administrateur.
  const acc = require('../api/_lib/accounts.js'); acc._reset();
  const store = memoryStore({matches: [], playerStats: [], teams: []});
  const users = [], pw = new Map(), tokens = new Map();
  const auth = {
    async signIn(email, password) { const u = users.find(x => x.email === email); if (!u || pw.get(u.id) !== password) return null; const tk = 'tok-' + u.id + '-' + 'x'.repeat(24); tokens.set(tk, u); return {access_token: tk, refresh_token: 'ref-' + u.id, expires_at: 9e9, user: u}; },
    async refresh(r) { const u = users.find(x => 'ref-' + x.id === r); return u ? {access_token: 'tok-' + u.id + '-' + 'y'.repeat(24), refresh_token: r, user: u} : null; },
    async getUser(tk) { return tokens.get(tk) ?? null; },
    async updateOwnPassword(tk, p) { pw.set(tokens.get(tk).id, p); },
    async signOut() {},
    async listUsers() { return users; },
    async createUser(email, password) { const u = {id: '00000000-0000-4000-8000-' + String(users.length + 1).padStart(12, '0'), email}; users.push(u); pw.set(u.id, password); return u; },
    async setPassword(id, p) { pw.set(id, p); },
  };
  const deps = {store, auth}, NOW = Date.parse('2027-01-15T10:00:00Z');
  let [st, out] = await acc.adminAction(deps, {action: 'org-save', name: 'Club fictif', kind: 'club', plan: 'essentiel', seats: 1, starts_on: '2027-01-01', ends_on: '2027-06-30'}, NOW);
  assert.equal(st, 200); const org = out.id;
  assert.equal((await acc.adminAction(deps, {action: 'org-save', name: 'X', kind: 'club', plan: 'gratuit'}, NOW))[0], 400, 'formule inconnue');
  assert.equal((await acc.adminAction(deps, {action: 'member-add', org_id: org, email: 'coach@exemple.org', role: 'entraineur', password: 'court'}, NOW))[0], 400, 'mot de passe trop court');
  [st, out] = await acc.adminAction(deps, {action: 'member-add', org_id: org, email: 'Coach@Exemple.org', role: 'entraineur', password: 'provisoire-123'}, NOW);
  assert.equal(st, 200); assert.equal(out.created, true);
  assert.equal((await acc.adminAction(deps, {action: 'member-add', org_id: org, email: 'autre@exemple.org', role: 'analyste', password: 'provisoire-456'}, NOW))[0], 409, 'places de la formule');
  assert.equal((await acc.adminAction(deps, {action: 'member-add', org_id: org, email: 'coach@exemple.org', role: 'responsable'}, NOW))[0], 200, 'changement de rôle sans place en plus');
  // Connexion.
  assert.equal((await acc.authAction(deps, {body: {action: 'login', email: 'coach@exemple.org', password: 'faux-mot-de-passe'}, ip: '1'}, NOW))[0], 401);
  [st, out] = await acc.authAction(deps, {body: {action: 'login', email: 'coach@exemple.org', password: 'provisoire-123'}, ip: '1'}, NOW);
  assert.equal(st, 200); assert.equal(out.account.plan, 'essentiel'); assert.equal(out.account.perf, false); assert.equal(out.account.role, 'responsable');
  const v = await acc.verify(deps, out.access_token, NOW);
  assert.equal(v.org.name, 'Club fictif'); assert.equal(await acc.verify(deps, 'inconnu-' + 'z'.repeat(30), NOW), null);
  assert.equal((await acc.authAction(deps, {body: {action: 'refresh', refresh_token: out.refresh_token}}, NOW))[0], 200);
  assert.equal((await acc.authAction(deps, {body: {action: 'password', password: 'nouveau-mot-2027'}, token: out.access_token}, NOW))[0], 200);
  assert.equal((await acc.authAction(deps, {body: {action: 'login', email: 'coach@exemple.org', password: 'nouveau-mot-2027'}, ip: '1'}, NOW))[0], 200);
  // Abonnement échu ou désactivé : connexion refusée.
  assert.equal((await acc.authAction(deps, {body: {action: 'login', email: 'coach@exemple.org', password: 'nouveau-mot-2027'}, ip: '2'}, Date.parse('2027-07-01T10:00:00Z')))[0], 403);
  assert.equal(acc.isActive({active: false, starts_on: '2027-01-01'}, NOW), false);
  assert.equal(acc.isActive({active: true, starts_on: '2027-02-01'}, NOW), false, 'pas encore commencé');
  assert.equal(acc.isActive({active: true, starts_on: '2027-01-01', ends_on: null}, NOW), true, 'sans fin');
  // Deux organisations : la formule Performance l'emporte.
  [st, out] = await acc.adminAction(deps, {action: 'org-save', name: 'Média fictif', kind: 'media', plan: 'performance', starts_on: '2027-01-01'}, NOW);
  await acc.adminAction(deps, {action: 'member-add', org_id: out.id, email: 'coach@exemple.org', role: 'analyste'}, NOW);
  assert.equal((await acc.membershipOf(store, users[0].id, NOW)).perf, true);
  // Retrait.
  await acc.adminAction(deps, {action: 'member-remove', org_id: out.id, user_id: users[0].id}, NOW);
  await acc.adminAction(deps, {action: 'member-remove', org_id: org, user_id: users[0].id}, NOW);
  assert.equal(await acc.membershipOf(store, users[0].id, NOW), null);
  // Limite des tentatives par IP.
  let last; for (let i = 0; i < 12; i++) last = await acc.authAction(deps, {body: {action: 'login', email: 'x@exemple.org', password: 'y'}, ip: '9'}, NOW);
  assert.equal(last[0], 429);
  const list = await acc.listAccounts(deps, NOW);
  assert.equal(list.organizations.length, 2); assert.ok(list.plans.performance.perf);
  acc._reset();
  n++;
}
{
  // Publicité et réglages publics : jamais pour un visiteur connecté, identifiants validés, ads.txt.
  const {siteConfig, adsTxt} = require('../api/_lib/site.js');
  const env = {AD_CLIENT: 'ca-pub-1234567890123456', AD_SLOT_TOP: '1111111111', AD_SLOT_FEED: 'pas-un-nombre', CONTACT_EMAIL: 'contact@exemple.org', WEB_ANALYTICS: '1'};
  const sc = siteConfig(env);
  assert.deepEqual(sc.ads, {client: 'ca-pub-1234567890123456', slots: {top: '1111111111', feed: null, standings: null}});
  assert.equal(sc.contact, 'contact@exemple.org'); assert.equal(sc.analytics, true);
  assert.equal(sc.editor, null, 'pas d’éditeur si la variable est vide'); assert.equal(siteConfig({SITE_EDITOR: ' Association  <Exemple> '}).editor, 'Association Exemple');
  assert.equal(siteConfig({AD_CLIENT: 'pub-123"><script>'}).ads, null);
  assert.equal(adsTxt(env), 'google.com, pub-1234567890123456, DIRECT, f08c47fec0942fa0\n'); assert.equal(adsTxt({}), null);
  const ads = await import('../public/ads.js');
  assert.equal(ads.adsConfig(sc, 'pro'), false); assert.equal(ads.adSlot('top'), '', 'aucune pub en pro');
  assert.equal(ads.adsConfig(sc, 'club'), false); assert.equal(ads.adSlot('top'), '', 'aucune pub pour un compte club');
  assert.equal(ads.adsConfig(sc, 'public'), true);
  assert.ok(ads.adSlot('top').includes('data-ad-slot="1111111111"')); assert.ok(ads.adSlot('top').includes('Publicité'));
  assert.equal(ads.adSlot('feed'), '', 'emplacement non configuré'); assert.equal(ads.adSlot('ailleurs'), '');
  assert.equal(ads.adsConfig({ads: null}, 'public'), false);
  // Audience : un écran compté une fois par changement, rien tant que la mesure n'est pas activée.
  {
    const seen = [], doc = {getElementById: () => null, createElement: () => ({dataset: {}}), head: {appendChild: () => {}}}, before = globalThis.window;
    globalThis.window = {va: (kind, x) => seen.push(kind + ' ' + x.path)};
    try {
      ads.trackView('home'); assert.equal(ads.loadAnalytics({analytics: false}, doc), false); assert.deepEqual(seen, []);
      assert.equal(ads.loadAnalytics({analytics: true}, doc), true);
      ads.trackView('home'); ads.trackView('fans'); ads.trackView('fans'); ads.trackView('news', 'bilan-j20'); ads.trackView('coach');
      assert.deepEqual(seen, ['pageview /', 'pageview /fans', 'pageview /actualites/bilan-j20', 'pageview /pro/coach']);
      // Liens courts : arrivée comptée une fois, adresse nettoyée (langue et écran gardés), valeur inconnue ignorée.
      const {redirects} = JSON.parse(readFileSync(new URL('../vercel.json', import.meta.url), 'utf8')), urls = [];
      const env2 = {location: globalThis.location, history: globalThis.history}, short = [];
      const arrive = url => { const u = new URL(url, 'https://x.test'); seen.length = 0; globalThis.location = {pathname: u.pathname, search: u.search, hash: u.hash}; ads.loadAnalytics({analytics: true}, doc); return seen.filter(x => x.includes('/via/')); };
      globalThis.history = {state: null, replaceState: (a, b, url) => urls.push(url)};
      try {
        for (const r of redirects) { assert.equal(r.permanent, false); short.push(r.source, ...arrive(r.destination)); }
        assert.deepEqual(short, ['/ig', 'pageview /via/instagram', '/fb', 'pageview /via/facebook', '/tt', 'pageview /via/tiktok', '/pronos', 'pageview /via/pronos', '/fans', 'pageview /via/fans']);
        assert.deepEqual(urls, ['/', '/', '/', '/#tab=fans', '/#tab=fans']);
        assert.deepEqual(arrive('/?via=<b>&lang=ar#tab=home'), []); assert.equal(urls.at(-1), '/?lang=ar#tab=home');
        assert.deepEqual(arrive('/?lang=ar'), []); assert.equal(urls.length, 6, 'adresse intacte sans marque');
      } finally { for (const k of ['location', 'history']) if (env2[k] === undefined) delete globalThis[k]; else globalThis[k] = env2[k]; }
    } finally { if (before === undefined) delete globalThis.window; else globalThis.window = before; }
  }
  n++;
}
{
  // Cartes de journée (public/matchday.js) : une seule source pour l'accueil, l'onglet Matchs et les fans. Données fictives.
  const md = await import('../public/matchday.js');
  const S = '2026-2027', NOW = Date.parse('2026-12-20T12:00:00Z');
  const rounds = [{season_code: S, round_no: 9, phase: 'aller'}, {season_code: S, round_no: 10, phase: 'retour'}];
  const M = (id, r, h, a, hs, as, verified) => ({id, season_code: S, round_no: r, home_team: h, away_team: a, home_score: hs, away_score: as, played_on: '2026-12-1' + (id % 10), verified});
  const F = (id, r, h, a, tip, extra = {}) => ({id, season_code: S, round_no: r, home_team: h, away_team: a, tipoff_at: tip, open: Date.parse(tip) > NOW, ...extra});
  // Journée mixte : 6 rencontres connues, 3 scores dont 2 feuilles validées, 1 externe, 2 affiches futures, 1 heure passée sans score.
  const matches = [M(1, 10, 'AAA', 'BBB', 78, 74, true), M(2, 10, 'CCC', 'DDD', 70, 81, true), M(3, 9, 'AAA', 'CCC', 60, 65, false)];
  const ext = [{season_code: S, round_no: 10, home_team: 'EEE', away_team: 'FFF', home_score: 90, away_score: 88}];
  const fixtures = [F('f1', 10, 'AAA', 'BBB', '2026-12-14T15:00:00Z', {result: {match_id: 1}}), F('f2', 10, 'GGG', 'HHH', '2026-12-21T15:00:00Z'),
    F('f3', 10, 'III', 'JJJ', '2026-12-22T15:00:00Z'), F('f4', 10, 'KKK', 'LLL', '2026-12-20T10:00:00Z'), F('f5', 10, 'EEE', 'FFF', '2026-12-15T15:00:00Z')];
  const base = {season: S, matches, rounds, fixtures, externalResults: ext, now: NOW};
  let day = md.matchdayCards(base);
  const j10 = day.cards.filter(c => c.round_no === 10);
  assert.equal(j10.length, 6, '2 feuilles + 1 externe + 2 futures + 1 en attente : 6 cartes');
  assert.deepEqual(md.roundCounts(day, 10), {cards: 6, scored: 3, verified: 2, pending: 1, scheduled: 2});
  assert.equal(j10.filter(c => c.match_id === 1).length, 1, 'une affiche importée remplace sa carte prévue');
  assert.equal(j10.find(c => c.match_id === 1).fixture_id, 'f1', 'le lien de l’affiche est conservé après import');
  assert.equal(j10.filter(c => c.home_team === 'EEE').length, 1, 'un score externe concordant ne crée pas de seconde carte');
  assert.equal(j10.find(c => c.home_team === 'EEE').status, 'external');
  const late = j10.find(c => c.fixture_id === 'f4');
  assert.equal(late.status, 'pending', 'heure passée sans score : résultat en attente'); assert.equal(late.predict, false);
  { const f4 = (base.fixtures ?? []).find(f => f.id === 'f4'); const t4 = Date.parse(f4.tipoff_at);
    const at = now => md.matchdayCards({...base, now}).cards.find(c => c.fixture_id === 'f4');
    assert.equal(at(t4 + 30 * 60000).live, true, 'coup d’envoi il y a 30 min : en cours'); assert.equal(at(t4 + 30 * 60000).status, 'pending');
    assert.equal(at(t4 + 3 * 3600000).live, false, '3 h après : plus en cours'); assert.equal(at(t4 - 60000).live, false); }
  assert.equal(j10.find(c => c.fixture_id === 'f2').predict, true);
  assert.equal(day.lastPlayed, 10); assert.equal(day.nextScheduled, 10);
  // Import tardif d'un quatrième score : même nombre de cartes, même lien d'affiche.
  const later = md.matchdayCards({...base, matches: [...matches, M(4, 10, 'GGG', 'HHH', 80, 70, false)]});
  assert.equal(later.cards.filter(c => c.round_no === 10).length, 6);
  const g4 = later.cards.find(c => c.match_id === 4);
  assert.equal(g4.fixture_id, 'f2'); assert.equal(g4.status, 'final'); assert.equal(g4.predict, false);
  // Le serveur ferme le pronostic : la carte ne le propose pas, même avant l'heure.
  assert.equal(md.matchdayCards({...base, fixtures: [F('f9', 10, 'GGG', 'HHH', '2026-12-21T15:00:00Z', {open: false})]}).cards.find(c => c.fixture_id === 'f9').predict, false);
  // Phase : « aller » ne garde que la J9 ; la J10 (retour) disparaît partout.
  const aller = md.matchdayCards({...base, phase: 'aller'});
  assert.deepEqual(aller.rounds, [9]); assert.equal(aller.lastPlayed, 9); assert.equal(md.pickRound(aller, '10'), 9, 'journée hors phase ignorée');
  assert.equal(md.pickRound(day, '9'), 9, 'lien de journée explicite respecté'); assert.equal(md.pickRound(day, ''), 10);
  // Journée sans phase connue : seulement dans « Toutes », avec indication.
  const unk = md.matchdayCards({...base, fixtures: [F('u1', 11, 'AAA', 'DDD', '2026-12-28T15:00:00Z')]});
  assert.equal(unk.cards.find(c => c.round_no === 11).phaseKnown, false);
  assert.equal(md.matchdayCards({...base, phase: 'retour', fixtures: [F('u1', 11, 'AAA', 'DDD', '2026-12-28T15:00:00Z')]}).cards.some(c => c.round_no === 11), false);
  // Inversion domicile/extérieur entre calendrier et feuille : signalée, pronostics non rattachés.
  // Heure à confirmer : l'affiche reste à venir jusqu'à minuit (heure de Tunis), jamais « en cours » ; le pronostic ferme à l'heure provisoire.
  { const T = '2027-01-02T13:00:00Z', at = now => md.matchdayCards({...base, now: Date.parse(now), fixtures: [F('t1', 11, 'AAA', 'DDD', T, {time_tbc: true})]}).cards.find(c => c.fixture_id === 't1');
    const st = now => { const c = at(now); return [c.time_tbc, c.status, !!c.live, c.predict]; };
    assert.deepEqual(st('2027-01-02T10:00:00Z'), [true, 'scheduled', false, true]);
    assert.deepEqual(st('2027-01-02T14:00:00Z'), [true, 'scheduled', false, false]);
    assert.deepEqual(st('2027-01-02T22:59:00Z'), [true, 'scheduled', false, false]);
    assert.deepEqual(st('2027-01-02T23:00:00Z'), [true, 'pending', false, false]); }
  // Numérotation propre aux play-offs.
  { const rs = [{season_code: S, round_no: 22, phase: 'retour'}, {season_code: S, round_no: 23, phase: 'playoffs'}, {season_code: S, round_no: 32, phase: 'Play-offs'}];
    assert.deepEqual([22, 23, 32, 33].map(r => playoffRound(rs, S, r)), [null, 1, 10, null]);
    // Play-out en parallèle : numérotation à part, dernière journée choisie par date, play-offs en cas d'égalité.
    const rp = [...rs, ...[33, 34, 42].map(n => ({season_code: S, round_no: n, phase: 'playout'}))], G = (round_no, played_on) => ({round_no, played_on});
    assert.deepEqual([23, 33, 42].map(r => playoutRound(rp, S, r)), [null, 1, 10]); assert.equal(playoffRound(rp, S, 33), null);
    assert.deepEqual([22, 23, 32, 33, 42].map(r => roundTag(rp, S, r)), ['J22', 'PO1', 'PO10', 'PT1', 'PT10']);
    assert.equal(latestRound(rp, S, [G(22, '2026-12-26'), G(23, '2027-01-02'), G(33, '2027-01-02')]), 23);
    assert.equal(latestRound(rp, S, [G(23, '2027-01-02'), G(33, '2027-01-02'), G(34, '2027-01-05')]), 34);
    assert.equal(latestRound(rp, S, [G(33, '2027-01-02'), G(22, '2026-12-26')]), 33);
    assert.equal(latestRound(rp, S, [G(20, '2026-12-20'), G(17, '2026-12-22')]), 20, 'match en retard'); assert.equal(latestRound(rp, S, []), null);
    assert.equal(playoffRound(rs, '2025-2026', 23), null); assert.equal(playoffRound(undefined, S, 23), null); }
  const rev = md.matchdayCards({...base, fixtures: [F('r1', 10, 'BBB', 'AAA', '2026-12-14T15:00:00Z')]});
  const rc = rev.cards.find(c => c.match_id === 1);
  assert.equal(rc.conflict, 'reversed'); assert.equal(rc.fixture_id, null); assert.equal(rc.home_team, 'AAA', 'orientation de la feuille conservée');
  assert.deepEqual(rev.conflicts.map(c => c.type), ['reversed']); assert.equal(rev.cards.filter(c => c.round_no === 10 && c.home_team === 'BBB').length, 0);
  // Externe inversé par rapport à l'affiche : une seule carte, signalée, sans lien de pronostic.
  const rex = md.matchdayCards({...base, fixtures: [F('x1', 10, 'FFF', 'EEE', '2026-12-15T15:00:00Z')]});
  assert.equal(rex.cards.filter(c => c.round_no === 10 && [c.home_team, c.away_team].includes('EEE')).length, 1);
  assert.equal(rex.cards.find(c => c.home_team === 'EEE').conflict, 'reversed');
  // Un externe qui double une feuille importée (même inversé) est ignoré.
  const dup = md.matchdayCards({...base, externalResults: [{season_code: S, round_no: 10, home_team: 'BBB', away_team: 'AAA', home_score: 74, away_score: 78}]});
  assert.equal(dup.cards.filter(c => c.round_no === 10 && c.home_team === 'BBB').length, 0);
  // Calendrier indisponible : les résultats restent consultables.
  const off = md.matchdayCards({...base, fixtures: null});
  assert.deepEqual(md.roundCounts(off, 10), {cards: 3, scored: 3, verified: 2, pending: 0, scheduled: 0});
  // Affiche en double dans le calendrier : une carte, conflit signalé.
  const twice = md.matchdayCards({...base, fixtures: [F('d1', 10, 'GGG', 'HHH', '2026-12-21T15:00:00Z'), F('d2', 10, 'HHH', 'GGG', '2026-12-21T18:00:00Z')]});
  assert.equal(twice.cards.filter(c => c.home_team === 'GGG' || c.home_team === 'HHH').length, 1); assert.equal(twice.conflicts[0].type, 'duplicate-fixture');
  // Forme réelle de /api/fans : affiches sans season_code.
  const bare = md.matchdayCards({...base, fixtures: [{id: 'b1', round_no: 11, home_team: 'AAA', away_team: 'DDD', tipoff_at: '2026-12-28T15:00:00Z', open: true, result: null}]});
  assert.equal(bare.cards.find(c => c.fixture_id === 'b1')?.status, 'scheduled', 'affiche sans season_code conservée');
  // Affiche à la une : club suivi, sinon prochaine ouverte, sinon plus petit écart validé, puis non validé, sinon rien.
  const j10c = day.cards.filter(c => c.round_no === 10);
  assert.deepEqual([md.pickFeatured(j10c, {fav: 'CCC', now: NOW}).reason, md.pickFeatured(j10c, {fav: 'CCC', now: NOW}).card.match_id], ['fav', 2]);
  assert.deepEqual([md.pickFeatured(j10c, {now: NOW}).reason, md.pickFeatured(j10c, {now: NOW}).card.fixture_id], ['next', 'f2']);
  const done = j10c.filter(c => c.status !== 'scheduled');
  assert.deepEqual([md.pickFeatured(done, {now: NOW}).reason, md.pickFeatured(done, {now: NOW}).card.match_id], ['closest', 1], '78–74 plus serré que 70–81, l’externe 90–88 non validé est ignoré');
  assert.equal(md.pickFeatured(done.filter(c => c.status === 'external'), {now: NOW}), null, 'résultat externe seul : pas d’affiche');
  const unval = done.filter(c => c.status !== 'verified').concat([{...done.find(c => c.status === 'verified'), status: 'final', match_id: 99}]);
  assert.deepEqual([md.pickFeatured(unval, {now: NOW}).reason, md.pickFeatured(unval, {now: NOW}).card.match_id], ['closest-final', 99], 'repli sur une feuille non validée');
  assert.equal(md.pickFeatured([], {}), null);
  assert.throws(() => md.matchdayCards({season: S}), /heure de référence/);
  // Accueil : la journée par défaut suit la phase, comme le classement.
  const hd = {matches, rounds, playerStats: [], links: []};
  assert.equal(roundSummary(hd, S).round, 10); assert.equal(roundSummary(hd, S, null, 'aller').round, 9);
  assert.equal(roundSummary(hd, S, 10, 'aller').round, 9, 'journée demandée hors phase : repli sur la phase');
  assert.equal(roundSummary(hd, S, null, 'playoffs'), null);
  n++;
}
{
  // Fiche match en quatre vues (public/matchsheet.js). Exemple fictif du plan #56.
  const ms = await import('../public/matchsheet.js');
  const g = {home_team: 'AAA', away_team: 'BBB', home_score: 78, away_score: 74, periods: [[18, 20], [20, 19], [24, 16], [16, 19]]};
  const ps = ms.periodSummary(g);
  assert.deepEqual(ps.periods.map(p => p.diff), [-2, 1, 8, -3]); assert.deepEqual(ps.periods.map(p => p.cum), [-2, -1, 7, 4]);
  assert.equal(ps.complete, true); assert.deepEqual(ps.biggest.map(b => [b.label, b.team, b.diff]), [['Q3', 'AAA', 8]]);
  // Égalité d'écarts absolus : les deux périodes citées ; double prolongation ; périodes incomplètes.
  const ot = ms.periodSummary({home_team: 'AAA', away_team: 'BBB', home_score: 95, away_score: 93, periods: [[20, 15], [15, 20], [20, 20], [20, 20], [10, 10], [10, 8]]});
  assert.deepEqual(ot.biggest.map(b => b.label), ['Q1', 'Q2']); assert.equal(ot.overtime, true); assert.equal(ot.periods.at(-1).label, 'OT2');
  assert.equal(ms.periodSummary({...g, home_score: 80}).complete, false, 'somme ≠ score final');
  assert.equal(ms.periodSummary({...g, periods: [[18, 20], [20, 19], [24, 16], [null, 19]]}).complete, false, 'période manquante');
  assert.equal(ms.periodSummary({...g, periods: []}), null);
  // Leaders : ex æquo au même rang, non-entrés exclus, catégorie à zéro sans vainqueur, filtre club.
  const P = (id, team, extra) => ({player_id: id, name: 'Joueur ' + id, team_code: team, played: true, starter: false, points: 0, off_rebounds: 0, def_rebounds: 0, assists: 0, steals: 0, blocks: 0, efficiency: 0, ...extra});
  const rows = [P('a', 'AAA', {off_rebounds: 4}), P('b', 'BBB', {off_rebounds: 4}), P('c', 'AAA', {off_rebounds: 2}), P('d', 'BBB', {played: false, off_rebounds: null, points: null})];
  const ro = ms.matchLeaders(rows, 'oreb');
  assert.deepEqual(ro.rows.map(r => [r.player_id, r.rank]), [['a', 1], ['b', 1], ['c', 3]]); assert.equal(ro.top.length, 2);
  assert.deepEqual(ms.matchLeaders(rows, 'oreb', 'BBB').rows.map(r => r.player_id), ['b']);
  assert.equal(ms.matchLeaders(rows, 'blk').top.length, 0, 'zéro collectif : aucun leader');
  assert.throws(() => ms.matchLeaders(rows, 'xyz'));
  // Points du banc : exemple du plan (78 pts, titulaires 53) ; refus si 4 titulaires ou somme incohérente.
  const team = [...[12, 11, 10, 10, 10].map((p, i) => P('s' + i, 'AAA', {starter: true, points: p})), ...[9, 8, 8, 0].map((p, i) => P('r' + i, 'AAA', {points: p})), P('x', 'AAA', {played: false, points: null, starter: false})];
  const bp = ms.benchPoints(team, 78);
  assert.equal(bp.bench, 25); close(bp.share, 25 / 78); assert.equal(Math.round(bp.share * 1000) / 10, 32.1);
  assert.equal(ms.benchPoints(team.map((r, i) => i === 0 ? {...r, starter: false} : r), 78), null, 'quatre titulaires');
  assert.equal(ms.benchPoints(team, 80), null, 'somme ≠ total');
  assert.equal(ms.benchPoints(team.map((r, i) => i === 0 ? {...r, starter: null} : r), 78), null, 'titulaire inconnu');
  // Feuille : tri par numéro, titulaires d'abord, non-entrés en fin de liste.
  const sh = [P('n1', 'AAA', {jersey: 9, points: 4}), P('n2', 'AAA', {jersey: 4, points: 10, starter: true}), P('n3', 'AAA', {jersey: 1, played: false, points: null})];
  assert.deepEqual(ms.sortSheet(sh, 'jersey').map(r => r.player_id), ['n2', 'n1', 'n3']);
  assert.deepEqual(ms.sortSheet(sh, 'starters').map(r => r.player_id), ['n2', 'n1', 'n3']);
  assert.equal(ms.ratio(3, 0), null); assert.equal(ms.ratio(12, 40), 0.3);
  n++;
}
{
  const {periodSummary, benchPoints, sortSheet} = await import('../public/matchsheet.js');
  const {recap} = await import('../public/insights.js');
  const g = {home_team:'AAA', away_team:'BBB', home_score:80, away_score:70,
    periods:[[15,20], [15,18], [28,12], [22,20]]};
  const hole = periodSummary({...g, periods:[g.periods[0], null, ...g.periods.slice(2)]});
  assert.deepEqual(hole.periods.map(p=>p.label), ['Q1','Q3','Q4']);
  assert.ok(hole.periods.every(p=>p.cum===null));
  assert.deepEqual(hole.biggest, []);
  assert.equal(periodSummary({...g, periods:[[80,70]]}).complete, false);
  assert.equal(periodSummary({...g, periods:[[15,20],[15,18],[28,12],[21,20],[1,0]]}).complete, false);
  assert.equal(periodSummary({...g, periods:[[15,20],[15,18],[28,12],[22,-1],[0,21]]}).complete, false);
  assert.equal(periodSummary({...g, periods:{}}), null);
  assert.deepEqual(recap({...g, home_score:79}), recap({...g, home_score:79, periods:[]}));
  n++;
  const team = Array.from({length:5}, () => ({played:true, starter:true, points:10}));
  assert.equal(benchPoints([...team, {played:true, starter:false, points:-1}], 49), null);
  assert.equal(benchPoints([...team, {played:false, starter:true, points:0}], 50), null);
  assert.equal(benchPoints([...team, {played:true, starter:false, points:0}], 50).bench, 0);
  const numbers = [null, 8, 0, '00', 1].map(jersey=>({played:true, jersey}));
  assert.deepEqual(sortSheet(numbers,'jersey').map(r=>r.jersey), [0,'00',1,8,null]);
  n++;
}
// Lot 5/6 : dernières apparitions, favoris locaux, recherche globale (données fictives).
{
  const M = (id, d, h, a, hs, as, verified = true) => ({id, played_on: d, round_no: id, home_team: h, away_team: a, home_score: hs, away_score: as, verified});
  const ms = [M(1, '2026-10-01', 'AAA', 'BBB', 70, 60), M(2, '2026-10-08', 'CCC', 'AAA', 80, 75), M(3, '2026-10-15', 'AAA', 'DDD', 66, 64), M(4, '2026-10-22', 'EEE', 'AAA', 50, 90), M(5, '2026-10-29', 'AAA', 'BBB', 70, 71, false), M(6, '2026-09-24', 'AAA', 'FFF', 60, 50)];
  const rows = [{match_id: 2, seconds_played: 600, points: 0}, {match_id: 3, seconds_played: 0, points: 0}, {match_id: 4, seconds_played: null, points: 4}];
  const ap = appearances({team: 'AAA', matches: ms, rows});
  assert.deepEqual(ap.map(x => [x.match.id, x.kind]), [[4, 'unknown'], [3, 'dnp'], [2, 'played']], 'avant la 1re apparition : rien ; non validé exclu ; zéro réel joué distinct du non-entrant');
  const gap = appearances({team: 'AAA', matches: ms, rows: [rows[0], rows[2]]});
  assert.deepEqual(gap.map(x => x.kind), ['unknown', 'absent', 'played'], 'match validé sans ligne : absent, jamais de zéros');
  assert.equal(gap[1].row, null);
  assert.deepEqual([ap[2].opp, ap[2].home, ap[2].win], ['CCC', false, false]);
  assert.deepEqual(appearances({team: 'AAA', matches: ms, rows: []}), [], 'favori sans données : liste vide');
  assert.deepEqual(toggleFavorite(['a', 'b'], 'c'), ['c', 'a', 'b']);
  assert.deepEqual(toggleFavorite(['a', 'b'], 'a'), ['b'], 'retrait du favori');
  assert.deepEqual(toggleFavorite('cassé', 'a'), ['a']);
  assert.equal(fold('  Éric  BÉNA '), 'eric bena');
  const teams = [{code: 'AAA', name: 'Club Alpha'}, {code: 'BBB', name: 'Étoile Bêta'}];
  const players = [{key: 'AAA:1', name: 'Karim Ben Salah', team: 'AAA'}, {key: 'BBB:2', name: 'Karim Ben Salah', team: 'BBB'}, {key: 'AAA:3', name: 'Sami Trabelsi', team: 'AAA'}];
  const r = globalSearch({q: 'karim', teams, players, matches: ms});
  assert.deepEqual(r.map(x => [x.type, x.sub, !!x.homonym]), [['player', 'AAA', true], ['player', 'BBB', true]], 'homonymes avec leur club');
  assert.equal(globalSearch({q: 'etoile', teams, players, matches: ms})[0].key, 'BBB', 'nom accentué trouvé sans accent');
  const ab = globalSearch({q: 'aaa bbb', teams, players, matches: ms});
  assert.deepEqual(ab.map(x => x.key), ['5', '1'], 'match par sigles, le plus récent d’abord');
  assert.equal(globalSearch({q: 'a', teams, players, matches: ms}).length, 0, 'au moins deux caractères');
  n++;
}
// Harmonisation lot 1 : non entré / absent, ordre chronologique, ratings par lieu, ÉVAL inconnue.
{
  const M = (id, d, r, h, a) => ({id, played_on: d, round_no: r, home_team: h, away_team: a, home_score: 70, away_score: 60, verified: true});
  const ms = [M(1, '2026-10-01', 1, 'AAA', 'BBB'), M(2, '2026-10-08', 2, 'CCC', 'AAA'), M(3, '2026-10-15', 3, 'AAA', 'DDD'), M(4, '2026-10-22', 4, 'EEE', 'AAA')];
  const rows = [
    {match_id: 1, played: true, seconds_played: 900, points: 0},
    {match_id: 2, played: false, seconds_played: null},
    {match_id: 3, played: true, seconds_played: null, points: 6},
  ];
  const ap = appearances({team: 'AAA', matches: ms, rows});
  assert.deepEqual(ap.map(x => x.kind), ['absent', 'played', 'dnp', 'played'], 'statut explicite avant le temps : non entré sans minutes, joué à zéro point, absent sans ligne');
  assert.equal(appearances({team: 'AAA', matches: ms, rows: [rows[1]]}).at(-1).kind, 'dnp', 'première apparition en non entré');
  // Report : la journée 2 jouée après la journée 3 compte à sa date ; un résultat sans date prend la date de sa journée.
  const order = chronological([M(10, '2026-11-20', 2, 'A', 'B'), M(11, '2026-11-10', 3, 'A', 'C'), {id: 12, round_no: 3, home_team: 'D', away_team: 'E'}, M(13, '2026-11-01', 1, 'A', 'D')]);
  assert.deepEqual(order.map(g => g.id), [13, 11, 12, 10], 'match reporté rangé à sa date');
  const byId = new Map(ms.map(g => [g.id, g]));
  const tr = [{match_id: 1, team_code: 'AAA'}, {match_id: 2, team_code: 'AAA'}, {match_id: 3, team_code: 'AAA'}, {match_id: 9, team_code: 'AAA'}];
  assert.deepEqual(splitTeamRows(tr, byId, 'home').map(r => r.match_id), [1, 3], 'ratings domicile : seules les feuilles à domicile');
  assert.deepEqual(splitTeamRows(tr, byId, 'away').map(r => r.match_id), [2]);
  assert.equal(splitTeamRows(tr, byId, 'all').length, 4);
  const fr = fixtureRoundSummary(7, [{round_no: 7, tipoff_at: '2027-01-12T15:00:00Z'}, {round_no: 7, tipoff_at: '2027-01-10T15:00:00Z'}, {round_no: 6, played_on: '2027-01-03'}]);
  assert.deepEqual([fr.round, fr.first, fr.last, fr.games.length, fr.top.length], [7, '2027-01-10', '2027-01-12', 0, 0], 'journée à venir sans feuille');
  assert.equal(evaluation({points: 10, off_rebounds: 1, def_rebounds: 2, steals: 0, blocks: 0, turnovers: 1, fg2_made: 4, fg2_attempted: 8, fg3_made: 0, fg3_attempted: 1, ft_made: 2, ft_attempted: 2}), null, 'passe manquante : ÉVAL inconnue, pas de zéro');
  n++;
}

// Actualités : validation des articles, brouillons invisibles du public, date de publication conservée.
{
  const news = require('../api/_lib/news.js');
  const data = mockData(), store = memoryStore(data), g = data.matches[0];
  assert.equal(news.slugify('Analyse : l’Étoile s’impose à Radès !'), 'analyse-letoile-simpose-a-rades');
  let [st, out] = await news.save(store, 'public', {action: 'save', article: {}});
  assert.equal(st, 401, 'écriture réservée à l’administrateur');
  [st, out] = await news.save(store, 'admin', {action: 'save', article: {kind: 'analyse', title_fr: 'Ok', body_fr: 'court', author: ''}});
  assert.equal(st, 400);
  assert.match(out.error, /Titre \(français\)/); assert.match(out.error, /Auteur : obligatoire/);
  const base = {kind: 'analyse', origin: 'synthese', title_fr: 'Analyse fictive du match', body_fr: '## Le tournant\n\nUn texte assez long pour passer la validation.', author: 'Rédaction test', match_id: g.id};
  [st, out] = await news.save(store, 'admin', {action: 'save', article: {...base, team_codes: ['xyz']}});
  assert.equal(st, 400); assert.match(out.error, /Club inconnu : XYZ/);
  [st, out] = await news.save(store, 'admin', {action: 'save', article: {...base, team_codes: [g.home_team]}}, Date.parse('2026-12-01T10:00:00Z'));
  assert.equal(st, 200); assert.equal(out.slug, 'analyse-fictive-du-match');
  const row = store.tables.news_articles[0];
  assert.equal(row.status, 'draft'); assert.equal(row.published_at, null); assert.equal(row.round_no, g.round_no, 'journée reprise du match');
  assert.equal(row.cover_rights_ok, false);
  assert.equal((await news.list(store, 'public')).articles.length, 0, 'brouillon invisible du public');
  assert.equal((await news.list(store, 'admin')).articles.length, 1);
  [st] = await news.save(store, 'admin', {action: 'save', article: {...base, title_fr: 'Autre titre fictif', slug: 'analyse-fictive-du-match'}});
  assert.equal(st, 400, 'adresse déjà prise par un autre article');
  [st] = await news.save(store, 'admin', {action: 'save', article: {...base, id: row.id, status: 'published', cover_url: 'https://exemple.org/a.jpg', cover_credit: 'Test'}}, Date.parse('2026-12-02T10:00:00Z'));
  assert.equal(st, 200);
  const pub = store.tables.news_articles[0].published_at;
  assert.equal(pub, '2026-12-02T10:00:00.000Z');
  [st] = await news.save(store, 'admin', {action: 'save', article: {...base, id: row.id, status: 'published', correction: 'Score corrigé.'}}, Date.parse('2026-12-03T10:00:00Z'));
  assert.equal(store.tables.news_articles[0].published_at, pub, 'une correction ne change pas la date de publication');
  const [p0] = (await news.list(store, 'public')).articles;
  assert.equal(p0.cover_url, null, 'image sans droits vérifiés masquée au public');
  [st, out] = await news.save(store, 'admin', {action: 'save', article: {...base, id: row.id, status: 'published', cover_url: 'https://exemple.org/a.jpg', cover_rights_ok: true}});
  assert.equal(st, 400); assert.match(out.error, /Crédit obligatoire/);
  [st] = await news.save(store, 'admin', {action: 'delete', id: row.id});
  assert.equal(st, 200); assert.equal(store.tables.news_articles.length, 0);
  // Mise en forme : HTML saisi échappé, liens https/http seulement.
  // Graphiques d'article : rendus, échappés, et message plutôt qu'erreur si le bloc est invalide.
  const block = o => '```graphique\n' + JSON.stringify(o) + '\n```';
  const mixed = renderBody('Avant\n\n' + block({type: 'bars', title: 'T <b>', rows: [['AAA', 5], ['BBB', 3]]}) + '\n\n## Après', 'fr');
  assert.ok(mixed.startsWith('<p>Avant</p><figure') && mixed.endsWith('<h3>Après</h3>') && mixed.includes('T &lt;b&gt;') && !mixed.includes('```'));
  assert.ok(chartHtml(JSON.stringify({type: 'parts', title: 'P', signed: true, series: ['A', 'B'], rows: [['X', [5.2, 10.2]]]}), 'fr').includes('+15,4'));
  assert.ok(chartHtml(JSON.stringify({type: 'columns', title: 'C', series: ['A', 'B'], rows: [['J1', 4], ['J2', -11, 1, '<i>']]}), 'en').includes('−11'));
  assert.ok(chartHtml(JSON.stringify({type: 'scatter', title: 'S', x: 'x', y: 'y', mark: ['A'], points: [['A', 1, 2], ['B', -1, 0]]})).includes('<svg'));
  assert.ok(!chartHtml(JSON.stringify({type: 'tiles', title: 'K', items: [{value: '<img src=x>', label: 'l'}]})).includes('<img'));
  // Logos : seulement les clubs de l'article, dans le gras et les graphiques ; rien sans logo publié.
  const lo = {teams: ['AAA', 'BBB'], logo: c => c === 'AAA' ? 'https://exemple.org/a.png' : '', crest: c => '<i>' + c + '</i>'};
  assert.equal(renderBody('**AAA – BBB – CCC** AAA', 'fr', lo), '<p><strong><span class="nw-club-tag"><i>AAA</i>AAA</span> – BBB – CCC</strong> AAA</p>');
  assert.ok(renderBody(block({type: 'scatter', title: 'S', x: 'x', y: 'y', points: [['AAA', 1, 2], ['BBB', -1, 0]]}), 'fr', lo).split('<image ').length === 2);
  for (const bad of ['{', 'null', '{"type":"constructor","title":"x"}', '{"type":"bars","title":"x","rows":[["A","9"]]}', '{"type":"parts","title":"x","series":["A"],"rows":[["A",[-1]]]}'])
    assert.ok(chartHtml(bad).startsWith('<p class="notice">'), bad);
  assert.deepEqual([1, 4, 6, 7, 9, 12].map(crestCols), [1, 4, 6, 4, 5, 6]);
  const html = renderBody('## Titre <b>\n\nPara **gras** et *ital* <script>x</script>\n\n- a\n- [lien](https://exemple.org) [js](javascript:alert(1))\n\n> citation');
  assert.ok(html.includes('<h3>Titre &lt;b&gt;</h3>')); assert.ok(html.includes('<strong>gras</strong>')); assert.ok(html.includes('<em>ital</em>'));
  assert.ok(!html.includes('<script>')); assert.ok(html.includes('href="https://exemple.org/"')); assert.ok(!html.includes('javascript:'));
  assert.ok(html.includes('<ul><li>a</li>')); assert.ok(html.includes('<blockquote>citation</blockquote>'));
  assert.deepEqual(localized({title_fr: 'Bonjour', title_ar: ''}, 'title'), ['Bonjour', 'fr']);
  n++;
}

// Analyses de matchs : faits, retournement, clé statistique, textes FR/AR/EN sans valeur inventée, graphiques.
{
  const ts = [
    {match_id: 'm1', team_code: 'AAA', points: 70, fg2_made: 20, fg2_attempted: 40, fg3_made: 6, fg3_attempted: 20, ft_made: 12, ft_attempted: 15, off_rebounds: 15, def_rebounds: 25, assists: 14, steals: 6, turnovers: 10, blocks: 2},
    {match_id: 'm1', team_code: 'BBB', points: 66, fg2_made: 21, fg2_attempted: 42, fg3_made: 4, fg3_attempted: 18, ft_made: 12, ft_attempted: 20, off_rebounds: 6, def_rebounds: 22, assists: 15, steals: 5, turnovers: 12, blocks: 1},
  ];
  const ps = [
    {match_id: 'm1', team_code: 'AAA', player_id: 1, source_name: 'Joueur Un', played: true, points: 22, off_rebounds: 4, def_rebounds: 7, assists: 3, steals: 1, blocks: 0, efficiency: 24, fg2_made: 7, fg2_attempted: 12, fg3_made: 2, fg3_attempted: 5},
    {match_id: 'm1', team_code: 'BBB', player_id: 2, source_name: 'Joueur Deux', played: true, points: 18, off_rebounds: 1, def_rebounds: 2, assists: null, steals: 0, blocks: 0, efficiency: null},
    {match_id: 'm1', team_code: 'BBB', player_id: 3, source_name: 'Remplaçant', played: false, points: null},
  ];
  const g = {id: 'm1', season_code: '2026-2027', round_no: 5, home_team: 'AAA', away_team: 'BBB', home_score: 70, away_score: 66, verified: true, played_on: '2026-11-01', periods: [[12, 20], [14, 18], [22, 14], [22, 14]]};
  const f = matchFacts(g, ts, ps, [{player_id: 1, canonical_name: 'Joueur Un'}]);
  assert.equal(f.winner, 'AAA'); assert.equal(f.margin, 4); assert.equal(f.players.length, 2, 'non-entré exclu');
  const st = storyline(f);
  assert.ok(st.comeback, 'mené 26-38 à la pause'); assert.deepEqual(st.half, [26, 38]); assert.equal(st.best.i, 2);
  assert.equal(keyFactor(f).k, 'reb', 'rebonds 40 contre 28');
  const t = writeAnalysis(f);
  for (const l of ['fr', 'ar', 'en']) {
    const all = t[l].title + t[l].summary + t[l].body;
    assert.ok(!/undefined|NaN|null|Infinity/.test(all), l + ' : valeur manquante affichée');
    assert.ok(all.includes('Joueur Un') && all.includes('70-66'), l);
  }
  assert.equal(storyAngle(f), 'comeback', 'retournement prioritaire');
  assert.match(t.fr.title, /^(AAA renverse BBB|Mené à la pause, AAA retourne le match contre BBB|Le retour gagnant de AAA face à BBB) \(70-66\)$/);
  assert.deepEqual(writeAnalysis(f), t, 'texte stable pour un même match');
  // Variété : sur des matchs différents, titres et intertitres ne sont pas tous identiques.
  const many = Array.from({length: 12}, (_, i) => writeAnalysis(matchFacts({...g, id: 'v' + i, periods: null}, ts.map(r => ({...r, match_id: 'v' + i})), ps.map(r => ({...r, match_id: 'v' + i})))));
  assert.ok(new Set(many.map(x => x.fr.title)).size >= 3, 'titres variés');
  assert.ok(new Set(many.map(x => x.en.body.split('\n')[0])).size >= 2, 'intertitres variés');
  for (const x of many) for (const l of ['fr', 'ar', 'en']) assert.ok(!/undefined|NaN|\{\w+\}/.test(x[l].title + x[l].summary + x[l].body), l + ' : gabarit incomplet');
  // Ton respectueux envers les clubs (demande du 23/12/2026) : aucun titre humiliant, même sur un gros écart.
  const rude = /écras|déroule|démonstration|étouff|punit|plier|fatale|frappe fort|rout|overwhelm|smother|punish|يكتسح|يسحق|يخنق|يعاقب|يُخضع|تُسقط/i;
  const blowout = Array.from({length: 12}, (_, i) => writeAnalysis(matchFacts({...g, id: 'b' + i, home_score: 99, away_score: 48, periods: null}, ts.map(r => ({...r, match_id: 'b' + i})), ps.map(r => ({...r, match_id: 'b' + i})))));
  for (const x of [...many, ...blowout]) for (const l of ['fr', 'ar', 'en']) assert.ok(!rude.test(x[l].title + x[l].summary), l + ' : ton irrespectueux : ' + x[l].title);
  assert.ok(!/passes/.test(t.fr.body.split('Joueur Deux')[1]?.split('\n')[0] ?? ''), 'passes inconnues non affichées');
  const html = matchCharts(f, {lang: 'ar'});
  assert.ok(html.includes('<svg') && html.includes('ms-duel') && html.includes('مجريات المباراة'));
  assert.ok(sparkline(f, () => '#000').includes('<polyline'));
  // Quarts incohérents : pas de récit par quart, pas de courbe ; feuille non validée : aucun fait joueur.
  const g2 = {...g, periods: [[10, 10], [10, 10], [10, 10], [10, 10]]};
  const f2 = matchFacts(g2, ts, ps);
  assert.equal(f2.quarters, null); assert.equal(storyline(f2), null); assert.equal(sparkline(f2, () => '#000'), '');
  assert.ok(!/undefined|NaN/.test(Object.values(writeAnalysis(f2)).map(x => x.body).join('')));
  assert.equal(matchFacts({...g, verified: false}, ts, ps).players.length, 0);
  assert.equal(matchFacts({...g, away_score: 70}, ts, ps), null, 'match nul ou incomplet ignoré');
  n++;
}

// Bilan de journée : deux matchs fictifs, chiffres clés, cinq de la journée, classement après la journée.
{
  const line = (id, c, pts, x = {}) => ({match_id: id, team_code: c, points: pts, fg2_made: 20, fg2_attempted: 40, fg3_made: 8, fg3_attempted: 24, ft_made: 10, ft_attempted: 14, off_rebounds: 10, def_rebounds: 24, assists: 14, steals: 6, turnovers: 12, blocks: 2, ...x});
  const ts = [line('a', 'AAA', 80, {fg3_made: 12}), line('a', 'BBB', 78), line('b', 'CCC', 90, {off_rebounds: 16, turnovers: 7}), line('b', 'DDD', 60, {fg3_made: 3})];
  const pl = (id, c, pid, name, pts, ev, x = {}) => ({match_id: id, team_code: c, player_id: pid, source_name: name, played: true, points: pts, off_rebounds: 2, def_rebounds: 5, assists: 4, steals: 1, blocks: 0, efficiency: ev, ...x});
  const ps = [pl('a', 'AAA', 1, 'Alpha Un', 25, 28), pl('a', 'BBB', 2, 'Beta Deux', 30, 26), pl('b', 'CCC', 3, 'Gamma Trois', 18, 22), pl('b', 'DDD', 4, 'Delta Quatre', 12, 9), pl('b', 'CCC', 5, 'Epsilon Cinq', 14, 15), pl('a', 'AAA', 6, 'Zeta Six', 10, null)];
  const gA = {id: 'a', season_code: '2026-2027', round_no: 7, home_team: 'AAA', away_team: 'BBB', home_score: 80, away_score: 78, verified: true, played_on: '2026-11-10', periods: [[15, 25], [15, 20], [25, 18], [25, 15]]};
  const gB = {id: 'b', season_code: '2026-2027', round_no: 7, home_team: 'DDD', away_team: 'CCC', home_score: 60, away_score: 90, verified: true, played_on: '2026-11-11'};
  const gC = {id: 'c', season_code: '2026-2027', round_no: 7, home_team: 'EEE', away_team: 'FFF', home_score: 70, away_score: 65, verified: false, played_on: '2026-11-11'};
  const prev = {id: 'p', season_code: '2026-2027', round_no: 6, home_team: 'CCC', away_team: 'AAA', home_score: 75, away_score: 70, played_on: '2026-11-03'};
  const later = {id: 'l', season_code: '2026-2027', round_no: 8, home_team: 'AAA', away_team: 'CCC', home_score: 99, away_score: 50, played_on: '2026-11-20'};
  const facts = [gA, gB].map(g => matchFacts(g, ts, ps));
  const r = roundFacts(7, facts, [gA, gB, gC], [gA, gB, gC, prev, later]);
  assert.equal(r.games.length, 2); assert.equal(r.played, 3); assert.equal(r.points, 308); assert.equal(r.ppg, 154); assert.equal(r.margin, 16);
  assert.equal(r.homeWins, 1); assert.equal(r.closest.id, 'a'); assert.equal(r.biggest.id, 'b');
  assert.equal(r.comebacks.length, 1, 'AAA mené 30-45 à la pause'); assert.equal(r.bestOffense.code, 'CCC'); assert.equal(r.best3.code, 'AAA'); assert.equal(r.fewestTov.code, 'CCC');
  assert.equal(r.mvp.name, 'Alpha Un'); assert.equal(r.scorer.name, 'Beta Deux'); assert.equal(r.five.length, 5, 'évaluation absente exclue du cinq');
  assert.deepEqual(r.leader.map(x => x.code), ['CCC'], 'CCC 2-0, match de la journée 8 ignoré');
  assert.ok(Math.abs(r.fg3 - 100 * 31 / 96) < 1e-9);
  const t = writeRoundAnalysis(r);
  { const po = writeRoundAnalysis({...r, phase: 'playout', no: 1}); assert.match(po.fr.title, /^Play-out, journée 1 : /); assert.match(po.en.title, /^Play-out, round 1: /); assert.match(t.fr.title, /^Journée 7 : /); }
  for (const l of ['fr', 'ar', 'en']) {
    const all = t[l].title + t[l].summary + t[l].body;
    assert.ok(!/undefined|NaN|null|Infinity|\[object/.test(all), l + ' : valeur invalide');
    assert.ok(all.includes('Alpha Un') && all.includes('CCC 90-60 DDD') && all.includes('AAA 80-78 BBB'), l);
  }
  assert.equal(t.fr.title, 'Journée 7 : ' + roundHeadline(r).fr);
  // Bilan détaillé (demande du 23/12/2026) : introduction, récit match par match, top 6.
  assert.ok(t.fr.body.includes('## Match par match') && t.ar.body.includes('## مباراة بمباراة') && t.en.body.includes('## Game by game'));
  for (const f of r.games) assert.ok(t.fr.body.includes('**' + f.home + ' – ' + f.away + '.**'), 'récit de ' + f.home);
  assert.ok(!/absent|bless|forfait|غياب|injur/i.test(t.fr.body + t.ar.body + t.en.body), 'aucune mention d’absence');
  assert.ok(new Set([5, 6, 7, 8, 9, 10, 11, 12].map(n => roundHeadline({...r, round: n}).fr)).size >= 3, 'accroches variées selon la journée');
  assert.ok(t.fr.body.includes('154 points') && t.fr.body.includes('Bilan provisoire : 2 matchs analysés sur 3 joués dans la journée'));
  const html = roundCharts(r, {lang: 'en', color: () => '#123'});
  assert.ok(html.includes('rs-tiles') && html.includes('rs-margins') && html.includes('Team of the matchday') && html.includes('+30'));
  assert.equal(roundFacts(7, [facts[0]], [gA], []), null, 'une seule feuille : pas de bilan');
  n++;
}

// ---- Bêta privée : code testeur et avis ----
{
  const beta = require('../api/_lib/beta.js');
  const betaHandle = require('../api/beta.js').handle;
  const env = {PUBLIC_ACCESS: '1', BETA_CODE: 'Testeur2027'};
  const fp = beta.fingerprint('Testeur2027');
  const withCookie = c => ({headers: {cookie: 'autre=1; btn_beta=' + c}});
  assert.equal(beta.admitted({headers: {}}, env), false);
  assert.equal(beta.admitted(withCookie(fp), env), true);
  assert.equal(beta.admitted(withCookie('x'.repeat(40)), env), false);
  assert.equal(beta.admitted({headers: {}}, {PUBLIC_ACCESS: '1'}), true, 'sans code : public ouvert');
  assert.equal(beta.required({BETA_CODE: 'Testeur2027'}), false, 'code sans PUBLIC_ACCESS : rien à demander');
  assert.equal(beta.enabled({BETA_FEEDBACK: '1'}), true);
  assert.equal(beta.enabled({BETA_CODE: 'abc'}), false, 'code trop court ignoré');
  assert.ok(!fp.includes('Testeur2027') && fp.length === 40, 'le cookie ne contient pas le code');
  const ok = beta.enter({code: ' testeur2027 '}, env);
  assert.equal(ok[0], 200); assert.match(ok[2], /^btn_beta=[0-9a-f]{40}; Path=\/; Max-Age=\d+; HttpOnly; Secure; SameSite=Lax$/);
  assert.equal(beta.enter({code: 'faux'}, env)[0], 401);
  assert.equal(beta.enter({code: 'x'}, {})[0], 409);
  assert.match(beta.leave()[2], /Max-Age=0/);

  const store = memoryStore({matches: [], playerStats: [], teams: []});
  const deps = {store, salt: 'sel', env, delay: 0,
    access: async req => req.headers.authorization === 'Basic pro' ? {level: 'pro'} : beta.admitted(req, env) ? {level: 'public'} : {error: [401, 'Code testeur requis']},
    guard: async req => req.headers.authorization === 'Basic admin' ? null : [401, 'Mot de passe administrateur requis']};
  const call = (method, body, headers = {}, url = '/api/beta') => betaHandle(deps, {method, url, headers, body}, Date.parse('2026-12-21T10:00:00Z'));
  assert.deepEqual((await call('GET'))[1], {beta: true, required: true, admitted: false});
  assert.deepEqual((await call('GET', null, {cookie: 'btn_beta=' + fp}))[1], {beta: true, required: true, admitted: true});
  assert.equal((await call('POST', {action: 'enter', code: 'faux'}))[0], 401);
  assert.equal((await call('POST', {action: 'feedback', kind: 'bug', message: 'Le score est faux'}))[0], 401, 'avis : code testeur requis');
  assert.equal((await call('POST', {action: 'feedback', kind: 'bug', message: 'abc'}, {cookie: 'btn_beta=' + fp}))[0], 400);
  assert.equal((await call('POST', {action: 'feedback', kind: 'spam', message: 'Bonjour à tous'}, {cookie: 'btn_beta=' + fp}))[0], 400);
  const sent = await call('POST', {action: 'feedback', kind: 'donnee', message: '  Fiche JSK : score J12 faux \u0007 ', contact: 'a@b.tn', page: 'Clubs · /#tab=team', lang: 'ar'}, {cookie: 'btn_beta=' + fp, 'user-agent': 'Test', 'x-forwarded-for': '1.2.3.4'});
  assert.equal(sent[0], 200);
  const row = store.tables.beta_feedback[0];
  assert.equal(row.message, 'Fiche JSK : score J12 faux'); assert.equal(row.level, 'public'); assert.equal(row.status, 'nouveau'); assert.equal(row.lang, 'ar');
  assert.ok(!JSON.stringify(row).includes('1.2.3.4'), 'adresse IP jamais enregistrée');
  for (let i = 1; i < beta.DAILY_CAP; i++) await call('POST', {action: 'feedback', kind: 'idee', message: 'Idée numéro ' + i}, {authorization: 'Basic pro', 'x-forwarded-for': '1.2.3.4'});
  assert.equal((await call('POST', {action: 'feedback', kind: 'idee', message: 'Encore une idée'}, {authorization: 'Basic pro', 'x-forwarded-for': '1.2.3.4'}))[0], 429, 'plafond quotidien');
  assert.equal((await call('POST', {action: 'feedback', kind: 'idee', message: 'Autre connexion'}, {authorization: 'Basic pro', 'x-forwarded-for': '5.6.7.8'}))[0], 200);
  assert.equal((await call('GET', null, {}, '/api/beta?feedback=1'))[0], 401, 'liste réservée à l’administration');
  const listed = await call('GET', null, {authorization: 'Basic admin'}, '/api/beta?feedback=1');
  assert.equal(listed[1].feedback.length, beta.DAILY_CAP + 1); assert.ok(!('ip_hash' in listed[1].feedback[0]));
  assert.equal((await call('POST', {action: 'feedback-status', id: row.id, status: 'traite'}))[0], 401);
  assert.equal((await call('POST', {action: 'feedback-status', id: row.id, status: 'traite'}, {authorization: 'Basic admin'}))[0], 200);
  assert.equal(store.tables.beta_feedback[0].status, 'traite'); assert.equal(store.tables.beta_feedback[0].message, 'Fiche JSK : score J12 faux');
  assert.equal((await call('POST', {action: 'feedback-status', id: row.id, status: 'archive'}, {authorization: 'Basic admin'}))[0], 400);
  assert.equal((await call('POST', {action: 'feedback-status', id: '00000000-0000-4000-8000-000000000000', status: 'vu'}, {authorization: 'Basic admin'}))[0], 404);

  // Accès serveur : avec BETA_CODE, le public sans cookie est refusé, le pro passe, et rien n'est mis en cache CDN.
  const sb = require('../api/_lib/supabase.js');
  const saved = {...process.env}, realFetch = globalThis.fetch; globalThis.fetch = async () => ({ok: true, json: async () => 0});
  Object.assign(process.env, {SUPABASE_URL: 'https://exemple.supabase.co', SUPABASE_SERVICE_ROLE_KEY: 'sb_secret_x', DASHBOARD_PASSWORD: 'pw', PUBLIC_ACCESS: '1', BETA_CODE: 'Testeur2027'});
  assert.deepEqual(await sb.access({method: 'GET', headers: {}}), {error: [401, 'Code testeur requis']});
  assert.deepEqual(await sb.access({method: 'GET', headers: {cookie: 'btn_beta=' + fp}}), {level: 'public'});
  assert.equal((await sb.access({method: 'GET', headers: {authorization: 'Basic ' + Buffer.from('basketball:pw').toString('base64')}})).level, 'pro');
  const hdr = {}; sb.cacheHeaders({setHeader: (k, v) => { hdr[k] = v; }}, 'public');
  assert.equal(hdr['Cache-Control'], 'private, no-store'); assert.equal(hdr.Vary, 'Authorization, Cookie');
  delete process.env.BETA_CODE;
  assert.deepEqual(await sb.access({method: 'GET', headers: {}}), {level: 'public'});
  sb.cacheHeaders({setHeader: (k, v) => { hdr[k] = v; }}, 'public');
  assert.match(hdr['Cache-Control'], /s-maxage/); assert.equal(hdr.Vary, 'Authorization');
  for (const k of Object.keys(process.env)) if (!(k in saved)) delete process.env[k];
  Object.assign(process.env, saved); globalThis.fetch = realFetch;

  const {filterFeedback} = await import('../public/avis.js');
  const fb = [{status: 'nouveau', kind: 'bug'}, {status: 'vu', kind: 'idee'}, {status: 'traite', kind: 'bug'}];
  assert.equal(filterFeedback(fb, 'ouverts', '').length, 2); assert.equal(filterFeedback(fb, 'tous', 'bug').length, 2); assert.equal(filterFeedback(fb, 'traite', '').length, 1);
  n++;
}

{
  // Limite des essais : compteur partagé, repli en mémoire, bon mot de passe refusé pendant le blocage.
  const lim = require('../api/_lib/limiter.js'), sb = require('../api/_lib/supabase.js');
  lim._reset(); sb._reset();
  const keep = {...process.env}, realFetch = globalThis.fetch, realError = console.error; console.error = () => {};
  const shared = new Map(); let calls = 0, down = false;
  globalThis.fetch = async (url, o) => {
    if (down) throw Error('hors ligne');
    assert.ok(String(url).endsWith('/rest/v1/rpc/auth_attempt')); calls++;
    const {p_key, p_add} = JSON.parse(o.body); assert.ok(!p_key.includes('9.9.9.9'), 'adresse jamais envoyée en clair');
    shared.set(p_key, (shared.get(p_key) ?? 0) + p_add);
    return {ok: true, json: async () => shared.get(p_key)};
  };
  const ask = (pw, ip, user = 'admin') => sb.access({method: 'GET', headers: {authorization: 'Basic ' + Buffer.from(user + ':' + pw).toString('base64'), 'x-forwarded-for': ip}});
  try {
    Object.assign(process.env, {SUPABASE_URL: 'https://exemple.invalid', SUPABASE_SERVICE_ROLE_KEY: 'k', DASHBOARD_PASSWORD: 'pro', ADMIN_PASSWORD: 'admin'});
    assert.equal((await ask('admin', '8.8.8.8')).level, 'admin'); const c = calls;
    assert.equal((await ask('admin', '8.8.8.8')).level, 'admin'); assert.equal(calls, c, 'session déjà vérifiée : compteur non relu');
    for (let i = 0; i < lim.MAX; i++) { lim._reset(); assert.equal((await ask('faux' + i, '9.9.9.9')).error[0], 401, 'essai ' + i); }
    lim._reset(); // autre instance : seul le compteur partagé reste
    assert.equal((await ask('faux', '9.9.9.9')).error[0], 429);
    assert.equal((await ask('admin', '9.9.9.9')).error[0], 429, 'bon mot de passe refusé pendant le blocage');
    assert.equal((await ask('pro', '9.9.9.9', 'basketball')).error[0], 429, 'pro et admin partagent la limite');
    assert.equal((await ask('admin', '7.7.7.7')).level, 'admin', 'les autres adresses ne sont pas bloquées');
    down = true; lim._reset();
    for (let i = 0; i < lim.MAX; i++) assert.equal((await ask('faux', '6.6.6.6')).error[0], 401);
    assert.equal((await ask('admin', '6.6.6.6')).error[0], 429, 'base injoignable : repli en mémoire');
  } finally { globalThis.fetch = realFetch; console.error = realError; for (const k of Object.keys(process.env)) if (!(k in keep)) delete process.env[k]; Object.assign(process.env, keep); lim._reset(); sb._reset(); }
  // Fenêtre expirée : l'adresse est libérée.
  for (let i = 0; i < lim.MAX; i++) await lim.failed(null, 'x', '1', 1000);
  assert.equal(await lim.blocked(null, 'x', '1', 1000), true); assert.equal(await lim.blocked(null, 'x', '1', 1000 + lim.WINDOW * 1000), false);
  // Code testeur : même limite.
  const {handle} = require('../api/beta.js'), env = {PUBLIC_ACCESS: '1', BETA_CODE: 'Testeur2027'};
  const enter = code => handle({env, delay: 0, store: null}, {method: 'POST', url: '/api/beta', headers: {'x-forwarded-for': '5.5.5.5'}, body: {action: 'enter', code}});
  assert.equal((await enter('Testeur2027'))[0], 200);
  for (let i = 0; i < lim.MAX; i++) assert.equal((await enter('faux'))[0], 401);
  assert.equal((await enter('Testeur2027'))[0], 429);
  lim._reset(); n++;
}
{
  // Lectures publiques : partagées en mémoire, jamais un échec, jamais une saison inventée.
  const {memo, TTL, _reset} = require('../api/_lib/memo.js'); _reset();
  let reads = 0; const load = async () => ++reads;
  assert.deepEqual(await Promise.all([memo('a', load, 0), memo('a', load, 0)]), [1, 1]);
  assert.equal(await memo('a', load, TTL - 1), 1); assert.equal(await memo('a', load, TTL + 1), 2);
  await assert.rejects(memo('b', async () => { throw Error('panne'); })); assert.equal(await memo('b', async () => 'ok'), 'ok');
  _reset();
  const {publicResults} = require('../api/fans.js'), store = memoryStore({matches: [], playerStats: [], teams: []});
  store.tables.seasons = [{code: '2026-2027'}];
  assert.equal((await publicResults(store, 's', {method: 'GET', url: '/api/fans?season=2026-2027&x=1', headers: {}}))[0], 200);
  assert.equal((await publicResults(store, 's', {method: 'GET', url: '/api/fans?season=1999-2000', headers: {}}))[0], 404);
  _reset(); n++;
}

// Sources d'un article : jamais deux lignes identiques, titre repris du lien dans le texte.
{
  const f = 'https://www.ftbb.org.tn/', lines = (xs, body, l) => sourceList(xs, body, l).split('</li>').slice(0, -1).map(x => x.replace(/<[^>]+>/g, ''));
  assert.deepEqual(lines([f + 'a.pdf', f + 'b.pdf', f + 'a.pdf'], 'Voir *[communiqué <b>](' + f + 'a.pdf)* et [règlements](' + f + 'b.pdf).', 'fr'), ['Communiqué &lt;b&gt; · ftbb.org.tn', 'Règlements · ftbb.org.tn']);
  assert.deepEqual(lines([f + '2026/12/11/x/', f + '2026/12/08/y/'], 'Source : [ftbb.org.tn](' + f + '2026/12/11/x/)', 'en'), ['ftbb.org.tn · 11 December 2026', 'ftbb.org.tn · 8 December 2026']);
  assert.deepEqual(lines([f + '?p=1', f + '?p=2'], null, 'fr'), ['ftbb.org.tn (1)', 'ftbb.org.tn (2)']);
  assert.deepEqual(lines([f + '?p=1', 'javascript:alert(1)'], '', 'ar'), ['ftbb.org.tn']);
  assert.equal(sourceList(null, null, 'fr'), '');
  n++;
}

// Pages rendues par le serveur : article par langue, plan du site et llms.txt, sans brouillon ni HTML saisi.
{
  const {handle} = require('../api/_lib/pages.js'), {load, loadLeague, ui} = require('../api/pages.js');
  const store = memoryStore({matches: [], playerStats: [], teams: []});
  const row = {status: 'published', kind: 'analyse', origin: 'redaction', author: 'Rédaction', team_codes: ['CA'], sources: ['https://exemple.org/s', 'javascript:alert(1)'], cover_url: 'https://exemple.org/c.png', cover_rights_ok: false, published_at: '2026-12-02T10:00:00.000Z', updated_at: '2026-12-03T10:00:00.000Z'};
  store.tables.news_articles = [
    {...row, slug: 'article-un', title_fr: 'Titre </script><b>', summary_fr: 'Chapeau "un"', body_fr: '## Partie\n\nTexte **fort** <img src=x>', title_ar: 'عنوان', body_ar: 'نص المقال', title_en: 'Title only'},
    {...row, slug: 'brouillon-secret', status: 'draft', title_fr: 'Brouillon secret', body_fr: 'Texte secret'}];
  store.tables.team_profiles = [{team_code: 'CA', full_name: 'Club fictif', logo_url: 'https://exemple.org/ca.png', logo_rights_ok: false}];
  const get = q => handle(q, {load: load(store), loadLeague: loadLeague(store, async () => ({matches: [], teams: [], rounds: [], teamStats: [], playerStats: [], links: [], externalResults: [], competitions: [], seasons: []})), ui});
  const [st, type, html] = await get({page: 'article', slug: 'article-un'});
  assert.equal(st, 200); assert.match(type, /^text\/html/);
  assert.ok(html.includes('<link rel="canonical" href="https://www.hoopsalla.xyz/article/article-un">') && html.includes('hreflang="ar" href="https://www.hoopsalla.xyz/ar/article/article-un"') && !html.includes('hreflang="en"'));
  const index = require('node:fs').readFileSync(new URL('../public/index.html', import.meta.url), 'utf8'), social = /<p class="foot-social">.*?<\/p>/;
  assert.equal(social.exec(html)[0], social.exec(index)[0], 'mêmes liens Instagram et Facebook dans l’application et les articles');
  assert.ok(html.includes('<h3>Partie</h3>') && html.includes('<strong>fort</strong>') && !html.includes('<img src=x>') && !html.includes('</script><b>') && !html.includes('javascript:'));
  assert.ok(!html.includes('exemple.org/c.png') && !html.includes('exemple.org/ca.png'), 'images sans droits vérifiés absentes');
  const ld = JSON.parse(/<script type="application\/ld\+json">(.*?)<\/script>/s.exec(html)[1])['@graph'][0];
  assert.deepEqual([ld.headline, ld.author.name, ld.dateModified, ld.about[1].name], ['Titre </script><b>', 'HoopSalla', '2026-12-03T10:00:00.000Z', 'Club fictif']);
  assert.match((await get({page: 'article', slug: 'article-un', lang: 'ar'}))[2], /<html lang="ar" dir="rtl">/);
  assert.deepEqual([(await get({page: 'article', slug: 'article-un', lang: 'en'}))[0], (await get({page: 'article', slug: 'article-un', lang: 'en'}))[3]], [302, '/article/article-un'], 'traduction absente : page française');
  for (const slug of ['brouillon-secret', 'inconnu', '../x', '"><script>', undefined]) assert.equal((await get({page: 'article', slug}))[0], 404, String(slug));
  store.tables.news_articles.push({...row, slug: 'article-monde', kind: 'international', title_fr: 'Monde', body_fr: 'Texte'});
  assert.ok((await get({page: 'llms'}))[2].split('## International')[1].includes('/article/article-monde') && (await get({page: 'article', slug: 'article-monde'}))[2].includes('k-international">International<'));
  store.tables.news_articles.pop();
  for (const page of ['sitemap', 'llms', 'articles']) { const [s, , out] = await get({page}); assert.equal(s, 200); assert.ok(out.includes('/article/article-un') && !out.includes('secret'), page); }
  assert.equal((await get({page: 'sitemap'}))[2].split('<url>').length, 13, 'accueil, trois listes, classement et joueurs en trois langues, deux langues d’article');
  n++;
}

// Couverture de partage : une image par article publié et par langue, image générale sinon.
{
  const {handle} = require('../api/_lib/pages.js'), {load, ui} = require('../api/pages.js'), {cover, wrap, words, titleOrder, crestRows, SAFE} = require('../api/_lib/cover.js');
  const store = memoryStore({matches: [], playerStats: [], teams: []}), row = {status: 'published', kind: 'avant-match', author: 'Rédaction', team_codes: ['CA', 'USM'], published_at: '2026-12-02T10:00:00.000Z', updated_at: '2026-12-03T10:00:00.000Z', body_fr: 'Texte'};
  store.tables.news_articles = [{...row, slug: 'affiche', title_fr: 'USM – CA & <b>', title_ar: 'USM – CA: الصدارة', body_ar: 'نص'}, {...row, slug: 'photo', title_fr: 'Photo', cover_url: 'https://exemple.org/c.png', cover_rights_ok: true}, {...row, slug: 'secret', status: 'draft', title_fr: 'Secret'}];
  store.tables.team_profiles = [{team_code: 'CA', logo_url: 'https://exemple.org/ca.png', logo_rights_ok: true}, {team_code: 'USM', logo_url: 'https://exemple.org/u.png', logo_rights_ok: false}];
  const seen = [], get = (q, draw = async (a, l, o) => { seen.push([a.slug, l, o]); return Buffer.from('png'); }) => handle(q, {load: load(store), ui, draw});
  const tag = html => /property="og:image" content="([^"]*)"/.exec(html)[1];
  const fr = (await get({page: 'article', slug: 'affiche'}))[2], ar = (await get({page: 'article', slug: 'affiche', lang: 'ar'}))[2], v = Date.parse(row.updated_at).toString(36);
  assert.deepEqual([tag(fr), tag(ar)], ['fr', 'ar'].map(l => 'https://www.hoopsalla.xyz/couverture/' + l + '/affiche?v=2-' + v));
  assert.ok(fr.includes('og:image:width" content="1200"') && fr.includes('og:image:alt'));
  const photo = (await get({page: 'article', slug: 'photo'}))[2];
  assert.ok(tag(photo) === 'https://exemple.org/c.png' && !photo.includes('og:image:width'), 'image choisie par la rédaction prioritaire, taille inconnue');
  assert.deepEqual((await get({page: 'cover', slug: 'affiche', lang: 'ar'})).slice(0, 2), [200, 'image/png']);
  assert.deepEqual(seen, [['affiche', 'ar', {kind: 'ما قبل المباراة', logos: ['CA']}]], 'logo sans droits absent');
  for (const q of [{slug: 'secret'}, {slug: 'inconnu'}, {slug: '../x'}, {}, {slug: 'affiche', lang: 'en'}]) assert.deepEqual((await get({page: 'cover', ...q})).filter((_, i) => i !== 1), [302, '', '/og-image.png']);
  const log = console.error; console.error = () => {};
  assert.equal((await get({page: 'cover', slug: 'affiche'}, async () => { throw Error('panne'); }))[3], '/og-image.png'); console.error = log;
  // Recadrage carré de Facebook sur mobile : les logos tiennent dans la colonne centrale.
  for (let k = 1; k <= 12; k++) { const {d, gap, rows, height} = crestRows(Array(k).fill('CA')); assert.ok(SAFE < 630 && rows.flat().length === k && rows.every(r => r.length * (d + gap) - gap <= SAFE) && height <= 160, String(k)); }
  assert.deepEqual(titleOrder(['CA', 'JSK', 'USM'], 'USM – CA : choc'), ['USM', 'CA', 'JSK']);
  assert.deepEqual(words('avec CA – DSG : choc'), ['avec', 'CA\u00a0–\u00a0DSG\u00a0:', 'choc']);
  assert.deepEqual(wrap(['aa', 'bb', 'cc', 'dd'], s => s.length, 8, 2), ['aa bb', 'cc dd']); assert.equal(wrap(['aaaa', 'bbbb'], s => s.length, 4, 1), null);
  for (const [l, t] of [['fr', 'USM – CA & <b>'], ['ar', 'USM – CA: الصدارة'], ['en', 'x'.repeat(160)]]) { const png = await cover({['title_' + l]: t}, l, {kind: 'Type', logos: ['USM', 'CA', 'XX', '../X']}); assert.deepEqual([png.toString('latin1', 1, 4), png.readUInt32BE(16), png.readUInt32BE(20)], ['PNG', 1200, 630], l); }
  n++;
}

// Pages des joueurs, des clubs et du classement : mêmes chiffres que l'application, adresses stables, pas de page pour un nom illisible.
{
  const {handle} = require('../api/_lib/pages.js'), {load, loadLeague, ui} = require('../api/pages.js');
  const data = mockData(), store = memoryStore(data), tools = await ui(), now = Date.parse('2026-12-20T00:00:00Z');
  data.links = data.links.map(l => l.player_id === 'JSK-1' ? {...l, canonical_name: 'ALI BEN TEST'} : l.player_id === 'JSK-2' ? {...l, canonical_name: 'GLUEDNAME'} : l.player_id === 'JSK-3' || l.player_id === 'EST-3' ? {...l, canonical_name: 'Même Nom'} : l.player_id === 'JSK-4' ? {...l, canonical_name: 'Un <b>Piège</b>'} : l);
  store.tables.team_profiles = [{team_code: 'JSK', full_name: 'Club Fictif', name_ar: 'نادي تجريبي', logo_url: 'https://exemple.org/j.png', logo_rights_ok: false}];
  store.tables.player_profiles = [{canonical_key: 'JSK-c1', full_name: 'Ali Ben-Test', name_ar: 'علي', position: 'Meneur', nationality: 'Inconnue', photo_url: 'https://exemple.org/p.png', photo_rights_ok: false, sources: ['https://fr.wikipedia.org/wiki/X', 'https://exemple.org/x']}];
  store.tables.fixtures = [{id: 'f1', season_code: '2026-2027', round_no: 25, home_team: 'JSK', away_team: 'CA', tipoff_at: '2026-12-27T16:00:00Z', time_tbc: false}, {id: 'f0', season_code: '2026-2027', round_no: 2, home_team: 'JSK', away_team: 'EST', tipoff_at: '2026-10-07T16:00:00Z'}];
  const get = q => handle(q, {load: load(store), loadLeague: loadLeague(store, async () => data), ui, now});
  const [st, , html] = await get({page: 'player', slug: 'ali-ben-test'});
  assert.equal(st, 200);
  const rows = data.playerStats.filter(r => r.player_id === 'JSK-1' && data.matches.find(m => m.id === r.match_id).verified), s = tools.stats(rows);
  assert.ok(html.includes('<strong>' + s.points.toLocaleString('fr-FR', {minimumFractionDigits: 1, maximumFractionDigits: 1}) + '</strong><span>PTS'), 'moyenne sur les feuilles validées');
  assert.equal(html.split('@ <a').length + html.split('vs <a').length + html.split('vs <bdi').length + html.split('@ <bdi').length - 4, rows.length, 'une ligne par match joué');
  assert.ok(html.includes('rel="canonical" href="https://www.hoopsalla.xyz/joueur/ali-ben-test"') && html.includes('hreflang="ar" href="https://www.hoopsalla.xyz/ar/joueur/ali-ben-test"') && html.includes('href="/club/club-fictif"'));
  assert.ok(!html.includes('exemple.org') && html.includes('Inconnue'), 'images sans droits et sources sans rapport absentes');
  const ld = JSON.parse(/<script type="application\/ld\+json">(.*?)<\/script>/s.exec(html)[1])['@graph'][0].mainEntity;
  assert.deepEqual([ld['@type'], ld.name, ld.memberOf.name, ld.sameAs], ['Person', 'Ali Ben-Test', 'Club Fictif', ['https://fr.wikipedia.org/wiki/X']]);
  const ar = (await get({page: 'player', slug: 'ali-ben-test', lang: 'ar'}))[2], en = (await get({page: 'player', slug: 'ali-ben-test', lang: 'en'}))[2];
  assert.ok(ar.includes('<h1><bdi>علي</bdi></h1>') && ar.includes('صانع ألعاب') && en.includes('Point guard') && !en.includes('Inconnue'), 'valeur sans traduction : page française seulement');
  // Ancienne graphie (nom collé, code du club) : redirection ; nom illisible ou inconnu : pas de page.
  assert.deepEqual([(await get({page: 'player', slug: 'alibentest'})).filter((_, i) => i !== 1 && i !== 2), (await get({page: 'club', slug: 'jsk', lang: 'en'}))[3]], [[301, '/joueur/ali-ben-test'], '/en/club/club-fictif']);
  for (const slug of ['gluedname', 'inconnu', '../x', '"><script>', undefined]) assert.equal((await get({page: 'player', slug}))[0], 404, String(slug));
  // Homonymes : le club s'ajoute à l'adresse, et l'adresse sans club n'en choisit aucun.
  assert.deepEqual(await Promise.all(['meme-nom-jsk', 'meme-nom-est', 'meme-nom'].map(async slug => (await get({page: 'player', slug}))[0])), [200, 200, 404]);
  assert.ok(!(await get({page: 'players'}))[2].includes('<b>Piège'), 'nom échappé');
  const club = (await get({page: 'club', slug: 'club-fictif'}))[2], top = tools.leagueTable(data.teams, data.matches), i = top.findIndex(r => r.team === 'JSK');
  assert.ok(club.includes('<strong>' + top[i].w + '-' + top[i].l + '</strong>') && club.includes('<bdi>#' + (i + 1) + '</bdi>') && club.split('Prochains matchs')[1].includes('27 décembre') && !club.includes('octobre · '), 'bilan, rang et prochain match');
  const list = (await get({page: 'table'}))[2]; assert.ok(top.every(r => list.includes('<td>' + r.gp + '</td><td>' + r.w + '</td><td>' + r.l + '</td>')));
  const map = (await get({page: 'sitemap'}))[2], urls = [...map.matchAll(/<loc>https:\/\/www\.hoopsalla\.xyz(\/(?:ar\/|en\/)?(?:joueur|club|joueurs|classement)(?:\/[^<]*)?)<\/loc>/g)].map(m => m[1]);
  assert.ok(urls.length > 60 && new Set(urls).size === urls.length && !map.includes('glued'));
  // Chaque adresse du plan du site existe, et chaque lien interne d'une page mène à une page du plan.
  for (const u of urls.filter((_, k) => k % 7 === 0)) { const [, lang, page, slug] = /^\/(?:(ar|en)\/)?(\w+)(?:\/(.+))?$/.exec(u); assert.equal((await get({page: {joueur: 'player', club: 'club', joueurs: 'players', classement: 'table'}[page], slug, lang}))[0], 200, u); }
  for (const page of [html, club, list]) for (const [, h] of page.matchAll(/href="(\/(?:joueur|club)[^"#]*)"/g)) assert.ok(urls.includes(h), h);
  n++;
}

console.log(`${n} tests unitaires OK`);
