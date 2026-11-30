// Tests unitaires sans dépendance (node tests/unit.mjs).
import assert from 'node:assert/strict';
import {phaseLabel, comparePhases, isKnownPhase, normalizePhase} from '../public/phases.js';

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

console.log(`${n} tests unitaires OK`);
