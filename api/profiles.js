// Fiches équipes et joueurs enrichies (espace administrateur).
// GET  /api/profiles                     fiches publiques (images seulement si droits vérifiés, cache CDN)
// POST /api/profiles {action: 'team'|'player'|'fact'|'fact-delete'|'image', ...}   espace pro uniquement
// (image : data URL PNG/JPEG/WebP ≤ 2 Mo, stockée dans le bucket public profile-images ; renvoie son adresse)
// Même accès en lecture que /api/stats : public si PUBLIC_ACCESS=1, sinon mot de passe de l'espace pro.
'use strict';
const {access, cacheHeaders, supabaseStore} = require('./_lib/supabase.js');
const profiles = require('./_lib/profiles.js');
const {memo} = require('./_lib/memo.js');

async function readBody(req) {
  if (req.body && typeof req.body === 'object') return req.body;
  if (typeof req.body === 'string') return JSON.parse(req.body);
  let raw = '';
  for await (const chunk of req) { raw += chunk; if (raw.length > 3200000) throw Error('Corps trop long'); }
  return raw ? JSON.parse(raw) : {};
}

// Traitement commun (Vercel et serveur de test) : renvoie [statut, corps, niveau de cache].
async function handle(store, req, level, now = Date.now()) {
  if (req.method === 'GET') return [200, await profiles.list(store, level), level];
  let body;
  try { body = await readBody(req); } catch { return [400, {error: 'Requête invalide'}, 'private']; }
  const [status, out] = await profiles.save(store, level, body, now);
  if (status === 200) out.profiles = await profiles.list(store, level);
  return [status, out, 'private'];
}

module.exports = async function handler(req, res) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  const a = await access(req, ['GET', 'POST']);
  if (a.error) { cacheHeaders(res, 'private'); return res.status(a.error[0]).json({error: a.error[1]}); }
  try {
    const [status, body, cache] = await (a.level === 'public' && req.method === 'GET' ? memo('profiles', () => handle(supabaseStore(), req, a.level)) : handle(supabaseStore(), req, a.level));
    cacheHeaders(res, status === 200 && cache === 'public' ? 'public' : 'private');
    return res.status(status).json(body);
  } catch (e) { console.error(e.message); cacheHeaders(res, 'private'); return res.status(502).json({error: 'Fiches indisponibles'}); }
};
module.exports.handle = handle;
