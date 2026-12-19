// Connexion des comptes de l'espace pro (organisations abonnées, Supabase Auth).
// POST /api/auth {action: 'login', email, password}      -> jetons + compte (organisation, formule, rôle)
// POST /api/auth {action: 'refresh', refresh_token}       -> nouveaux jetons
// POST /api/auth {action: 'password', password}            (Authorization: Bearer <jeton>) change son mot de passe
// POST /api/auth {action: 'logout'}                        (Authorization: Bearer <jeton>)
// Réponses jamais mises en cache. La clé service reste côté serveur.
'use strict';
const {supabaseStore} = require('./_lib/supabase.js');
const accounts = require('./_lib/accounts.js');

async function readBody(req) {
  if (req.body && typeof req.body === 'object') return req.body;
  if (typeof req.body === 'string') return JSON.parse(req.body);
  let raw = '';
  for await (const chunk of req) { raw += chunk; if (raw.length > 8000) throw Error('Corps trop long'); }
  return raw ? JSON.parse(raw) : {};
}
const clientIp = req => String(req.headers['x-forwarded-for'] || req.socket?.remoteAddress || '').split(',')[0].trim();

async function handle(deps, req, now = Date.now()) {
  if (req.method !== 'POST') return [405, {error: 'Method not allowed'}];
  let body;
  try { body = await readBody(req); } catch { return [400, {error: 'Requête invalide'}]; }
  const h = String(req.headers.authorization || '');
  return accounts.authAction(deps, {body, token: h.startsWith('Bearer ') ? h.slice(7) : '', ip: clientIp(req)}, now);
}

module.exports = async function handler(req, res) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'private, no-store');
  if (!process.env.SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) return res.status(503).json({error: 'Configuration serveur manquante'});
  try {
    const [status, body] = await handle({store: supabaseStore(), auth: accounts.supabaseAuth()}, req);
    return res.status(status).json(body);
  } catch (e) { console.error(e.message); return res.status(502).json({error: 'Connexion indisponible pour le moment'}); }
};
module.exports.handle = handle;
