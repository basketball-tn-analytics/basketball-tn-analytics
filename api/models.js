// Résultats des modèles, calculés côté serveur à partir des données Supabase.
// GET /api/models?kind=team-dna&season=2026-2027&phase=all
// GET /api/models?kind=player-dna&season=2026-2027&phase=all&min_minutes=100[&k=4]
// GET /api/models?kind=win-factors&season=2026-2027&phase=all
// GET /api/models?kind=prediction&season=2026-2027&home=JSK&away=EST
// Même accès que /api/stats : en public (PUBLIC_ACCESS=1, sans mot de passe), seuls les modèles de PUBLIC_KINDS répondent.
'use strict';
const {SEASON_RE, access, cacheHeaders, loadTeamData, loadPlayerData} = require('./_lib/supabase.js');
const {memo} = require('./_lib/memo.js');
const {teamDNA} = require('./_lib/teamdna.js');
const {prediction} = require('./_lib/predict.js');
const {winFactors} = require('./_lib/winfactors.js');
const {playerDNA, DEFAULT_MIN_MINUTES, MIN_MINUTES_ALLOWED, K_RANGE} = require('./_lib/playerdna.js');

const KINDS = {
  'team-dna': (d, q) => teamDNA({...d, season: q.season, phase: q.phase || 'all'}),
  'win-factors': (d, q) => winFactors({...d, season: q.season, phase: q.phase || 'all'}),
  'prediction': (d, q) => prediction({...d, season: q.season, home: q.home, away: q.away}),
  'player-dna': (d, q) => playerDNA({...d, season: q.season, phase: q.phase || 'all', minMinutes: q.min_minutes ? Number(q.min_minutes) : DEFAULT_MIN_MINUTES, k: q.k ? Number(q.k) : null}),
};
// Modèles visibles dans l'espace public ; les autres (prédiction, facteurs de victoire) restent pro.
const PUBLIC_KINDS = new Set(['team-dna', 'player-dna']);
// Modèles de la formule Performance (et pilote, média) : refusés à un compte « Essentiel » ou « Recruteur ».
const PERF_KINDS = new Set(['prediction', 'win-factors']);
// Chargeur par modèle (les modèles joueurs lisent aussi player_stats et les identités).
const LOADERS = {'player-dna': loadPlayerData};

async function compute(kind, query, load = LOADERS[kind] ?? loadTeamData) {
  const fn = KINDS[kind];
  if (!fn) return [400, {error: 'Modèle inconnu'}];
  if (query.season && !SEASON_RE.test(query.season)) return [400, {error: 'Saison invalide'}];
  if (query.phase && query.phase.length > 60) return [400, {error: 'Phase invalide'}];
  for (const k of ['home', 'away']) if (query[k] && !/^[A-Za-z0-9_-]{1,20}$/.test(query[k])) return [400, {error: 'Équipe invalide'}];
  if (query.min_minutes && !MIN_MINUTES_ALLOWED.includes(Number(query.min_minutes))) return [400, {error: 'Seuil de minutes invalide'}];
  if (query.k && !K_RANGE.includes(Number(query.k))) return [400, {error: 'Nombre de clusters invalide'}];
  return [200, fn(await load(), query)];
}

module.exports = async function handler(req, res) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  const a = await access(req);
  cacheHeaders(res, a.level);
  if (a.error) return res.status(a.error[0]).json({error: a.error[1]});
  const q = new URL(req.url, 'http://local').searchParams;
  if (a.level === 'public' && KINDS[q.get('kind')] && !PUBLIC_KINDS.has(q.get('kind'))) return res.status(401).json({error: 'Réservé à l’espace pro'});
  if (a.level === 'club' && !a.account.perf && PERF_KINDS.has(q.get('kind'))) return res.status(403).json({error: 'Inclus dans la formule Performance'});
  try {
    const kind = q.get('kind'), read = LOADERS[kind] ?? loadTeamData;
    const [status, body] = await compute(kind, {season: q.get('season') || undefined, phase: q.get('phase') || undefined, home: q.get('home') || undefined, away: q.get('away') || undefined, min_minutes: q.get('min_minutes') || undefined, k: q.get('k') || undefined}, a.level === 'public' ? () => memo('modele:' + (kind in LOADERS ? kind : 'equipe'), read) : read);
    return res.status(status).json(body);
  } catch (e) { console.error(e.message); return res.status(502).json({error: 'Calcul indisponible'}); }
};
module.exports.compute = compute;
module.exports.PUBLIC_KINDS = PUBLIC_KINDS;
module.exports.PERF_KINDS = PERF_KINDS;
