// Noms d'archétypes pour les clusters (joueurs et équipes).
// Règle transparente : chaque archétype est un vecteur de poids sur les indicateurs standardisés ;
// score = produit scalaire centroïde·poids / norme des poids (≈ écart-type le long de ce profil).
// Attribution gloutonne sans doublon (meilleur score d'abord) ; sous les seuils, nom neutre.
// Le nom résume un centroïde : il ne décrit pas chaque membre du cluster.
'use strict';

const MIN_SCORE = 0.35;
const MIN_PRIMARY = 0.4; // l'indicateur principal (poids ±1) doit lui-même s'écarter d'au moins 0,4 écart-type

const PLAYER_ARCHETYPES = [
  {name: 'Meneur créateur', w: {ast_pct: 1, usg_pct: 0.5, tov_pct: 0.3, tpa_rate: 0.2, orb40: -0.3}},
  {name: 'Scoreur principal', w: {usg_pct: 1, fta_rate: 0.5, ts_pct: 0.3, ast_pct: 0.2}},
  {name: 'Shooteur extérieur', w: {tpa_rate: 1, orb40: -0.4, fta_rate: -0.4, blk40: -0.3}},
  {name: 'Pivot protecteur', w: {blk40: 1, drb40: 0.6, orb40: 0.4, tpa_rate: -0.5}},
  {name: 'Intérieur rebondeur', w: {orb40: 1, drb40: 0.6, fta_rate: 0.3, tpa_rate: -0.5, ast_pct: -0.3}},
  {name: 'Finisseur près du cercle', w: {ts_pct: 1, fta_rate: 0.6, tpa_rate: -0.5, usg_pct: -0.2}},
  {name: 'Shooteur efficace', w: {tpa_rate: 1, ts_pct: 0.8, tov_pct: -0.3}},
  {name: 'Défenseur extérieur', w: {stl40: 1, tpa_rate: 0.3, usg_pct: -0.3, blk40: -0.2}},
  {name: 'Joueur de rôle', w: {usg_pct: -1, ast_pct: -0.5, fta_rate: -0.2}},
  {name: 'Pénétrateur', w: {fta_rate: 1, tov_pct: 0.5, tpa_rate: -0.3}},
  {name: 'Arrière à faible rendement', w: {ts_pct: -1, usg_pct: 0.4, tpa_rate: 0.3}},
];

const TEAM_ARCHETYPES = [
  {name: 'Jeu rapide', w: {pace40: 1, tov100: 0.2}},
  {name: 'Jeu lent et contrôlé', w: {pace40: -1, tov100: -0.4}},
  {name: 'Adresse extérieure', w: {tpa_rate: 1, efg_pct: 0.6, fta_rate: -0.3}},
  {name: 'Jeu collectif', w: {ast_fgm: 1, tov100: -0.3, efg_pct: 0.2}},
  {name: 'Jeu intérieur et rebond', w: {orb_pct: 1, fta_rate: 0.5, tpa_rate: -0.5}},
  {name: 'Pénétration et lancers', w: {fta_rate: 1, ast_fgm: -0.4, tpa_rate: -0.3}},
  {name: 'Attaque peu efficace', w: {efg_pct: -1, tov100: 0.6}},
  {name: 'Soirée d’adresse', w: {efg_pct: 1, tov100: -0.3}},
];

function primaryOk(centroid, keys, w) {
  return Object.entries(w).filter(([, x]) => Math.abs(x) === 1).every(([k, x]) => x * centroid[keys.indexOf(k)] >= MIN_PRIMARY);
}

function score(centroid, keys, w) {
  const norm = Math.sqrt(Object.values(w).reduce((s, x) => s + x * x, 0));
  return keys.reduce((s, k, j) => s + (w[k] ?? 0) * centroid[j], 0) / norm;
}

// centroids : tableaux de z alignés sur keys. Renvoie [{name, score}] dans l'ordre des clusters.
function nameClusters(centroids, keys, catalog) {
  const pairs = [];
  // Un centroïde sans aucun écart ≥ 0,5 (étiquette « Proche de la moyenne ») garde un nom neutre.
  centroids.forEach((c, i) => catalog.forEach((a, j) => { if (c.some(z => Math.abs(z) >= 0.5) && primaryOk(c, keys, a.w)) pairs.push({i, j, s: score(c, keys, a.w)}); }));
  pairs.sort((a, b) => b.s - a.s || a.i - b.i || a.j - b.j);
  const out = centroids.map(() => null), used = new Set();
  for (const p of pairs) {
    if (out[p.i] || used.has(p.j) || p.s < MIN_SCORE) continue;
    out[p.i] = {name: catalog[p.j].name, score: p.s};
    used.add(p.j);
  }
  // Clusters sans archétype net : nom neutre, numéroté s'il y en a plusieurs.
  const rest = out.map((o, i) => (o ? null : i)).filter(i => i !== null);
  rest.forEach((i, n) => { out[i] = {name: 'Profil équilibré' + (rest.length > 1 ? ' ' + (n + 1) : ''), score: null}; });
  return out;
}

module.exports = {nameClusters, score, PLAYER_ARCHETYPES, TEAM_ARCHETYPES, MIN_SCORE, MIN_PRIMARY};
