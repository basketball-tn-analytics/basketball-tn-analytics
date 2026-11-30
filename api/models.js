// Résultats des modèles, calculés côté serveur à partir des données Supabase.
// GET /api/models?kind=team-dna&season=2026-2027&phase=all
// GET /api/models?kind=prediction&season=2026-2027&home=JSK&away=EST  (même mot de passe que /api/stats)
'use strict';
const {guard, loadTeamData} = require('./_lib/supabase.js');
const {teamDNA} = require('./_lib/teamdna.js');
const {prediction} = require('./_lib/predict.js');

const KINDS = {
  'team-dna': (d, q) => teamDNA({...d, season: q.season, phase: q.phase || 'all'}),
  'prediction': (d, q) => prediction({...d, season: q.season, home: q.home, away: q.away}),
};

async function compute(kind, query, load = loadTeamData) {
  const fn = KINDS[kind];
  if (!fn) return [400, {error: 'Modèle inconnu'}];
  if (query.season && !/^[0-9]{4}-[0-9]{4}$/.test(query.season)) return [400, {error: 'Saison invalide'}];
  if (query.phase && query.phase.length > 60) return [400, {error: 'Phase invalide'}];
  for (const k of ['home', 'away']) if (query[k] && !/^[A-Za-z0-9_-]{1,20}$/.test(query[k])) return [400, {error: 'Équipe invalide'}];
  return [200, fn(await load(), query)];
}

module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'private, no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  const denied = guard(req);
  if (denied) return res.status(denied[0]).json({error: denied[1]});
  const q = new URL(req.url, 'http://local').searchParams;
  try {
    const [status, body] = await compute(q.get('kind'), {season: q.get('season') || undefined, phase: q.get('phase') || undefined, home: q.get('home') || undefined, away: q.get('away') || undefined});
    return res.status(status).json(body);
  } catch (e) { console.error(e.message); return res.status(502).json({error: 'Calcul indisponible'}); }
};
module.exports.compute = compute;
