// Bêta : code testeur de l'espace public et avis des testeurs.
// GET  /api/beta                                    {beta, required, admitted} (jamais en cache)
// POST /api/beta {action: 'enter', code}            saisie du code testeur -> cookie HttpOnly btn_beta
// POST /api/beta {action: 'leave'}                  retire le cookie
// POST /api/beta {action: 'feedback', kind, message, contact?, page?, lang?}   avis (tout accès au site)
// GET  /api/beta?feedback=1                         avis reçus (administration seulement)
// POST /api/beta {action: 'feedback-status', id, status}   statut d'un avis (administration seulement)
'use strict';
const {access, guard, supabaseStore} = require('./_lib/supabase.js');
const beta = require('./_lib/beta.js');
const limiter = require('./_lib/limiter.js');

const clientIp = req => String(req.headers['x-forwarded-for'] || req.headers['x-real-ip'] || req.socket?.remoteAddress || '').split(',')[0].trim();

async function readBody(req) {
  if (req.body && typeof req.body === 'object') return req.body;
  if (typeof req.body === 'string') return JSON.parse(req.body);
  let raw = '';
  for await (const chunk of req) { raw += chunk; if (raw.length > 8192) throw Error('Corps trop long'); }
  return raw ? JSON.parse(raw) : {};
}

// Traitement commun (Vercel et serveur de test) : renvoie [statut, corps, Set-Cookie?].
// deps : {store, salt, access(req, methods), guard(req, methods), env}
async function handle(deps, req, now = Date.now()) {
  const env = deps.env ?? process.env;
  if (req.method !== 'GET' && req.method !== 'POST') return [405, {error: 'Method not allowed'}];
  const q = new URL(req.url, 'http://local').searchParams;
  if (req.method === 'GET') {
    if (!q.get('feedback')) return [200, beta.state(req, env)];
    const denied = await deps.guard(req, ['GET']);
    if (denied) return [denied[0], {error: denied[1]}];
    return [200, {feedback: await beta.list(deps.store)}];
  }
  let body;
  try { body = await readBody(req); } catch { return [400, {error: 'Requête invalide'}]; }
  const action = body?.action;
  if (action === 'enter') {
    // Essais limités par adresse (un code juste est aussi refusé pendant le blocage), et petit délai sur un code faux.
    const out = beta.enter(body, env), ip = clientIp(req);
    if (out[0] === 200 && await limiter.blocked(deps.store, 'beta', ip, now)) return [429, {error: limiter.MESSAGE}];
    if (out[0] === 401 && await limiter.failed(deps.store, 'beta', ip, now)) return [429, {error: limiter.MESSAGE}];
    if (out[0] === 401 && deps.delay !== 0) await new Promise(r => setTimeout(r, deps.delay ?? 600));
    return out;
  }
  if (action === 'leave') return beta.leave();
  if (action === 'feedback') {
    const a = await deps.access(req, ['POST']);
    if (a.error) return [a.error[0], {error: a.error[1]}];
    return beta.feedback(deps.store, deps.salt, {body, ip: clientIp(req), level: a.level, userAgent: req.headers['user-agent']}, now);
  }
  if (action === 'feedback-status') {
    const denied = await deps.guard(req, ['POST']);
    if (denied) return [denied[0], {error: denied[1]}];
    return beta.setStatus(deps.store, body);
  }
  return [400, {error: 'Action inconnue'}];
}

module.exports = async function handler(req, res) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'private, no-store');
  try {
    const salt = process.env.FAN_SALT || process.env.SUPABASE_SERVICE_ROLE_KEY || '';
    const store = process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY ? supabaseStore() : null;
    const [status, body, cookie] = await handle({store, salt, access, guard}, req);
    if (cookie) res.setHeader('Set-Cookie', cookie);
    return res.status(status).json(body);
  } catch (e) { console.error(e.message); return res.status(502).json({error: 'Service indisponible'}); }
};
module.exports.handle = handle;
