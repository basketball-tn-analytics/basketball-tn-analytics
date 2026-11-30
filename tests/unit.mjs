// Tests unitaires sans dépendance (node tests/unit.mjs).
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {phaseLabel, comparePhases, isKnownPhase, normalizePhase} from '../public/phases.js';
import {mockData} from './mock-data.mjs';

const require = createRequire(import.meta.url);
const dna = require('../api/_lib/teamdna.js');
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

console.log(`${n} tests unitaires OK`);
