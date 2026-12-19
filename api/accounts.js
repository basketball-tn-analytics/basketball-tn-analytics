// Gestion des comptes de l'espace pro : organisations (club, recruteur, média, fédération), formule,
// dates, membres. Réservé à l'administrateur du site (mot de passe du dashboard), jamais à un compte club.
// GET  /api/accounts                                  organisations, membres, e-mails
// POST /api/accounts {action: 'org-save'|'member-add'|'member-remove'|'member-password', ...}
'use strict';
const {guard, supabaseStore} = require('./_lib/supabase.js');
const accounts = require('./_lib/accounts.js');

async function readBody(req) {
  if (req.body && typeof req.body === 'object') return req.body;
  if (typeof req.body === 'string') return JSON.parse(req.body);
  let raw = '';
  for await (const chunk of req) { raw += chunk; if (raw.length > 20000) throw Error('Corps trop long'); }
  return raw ? JSON.parse(raw) : {};
}

async function handle(deps, req, now = Date.now()) {
  if (req.method === 'GET') return [200, await accounts.listAccounts(deps, now)];
  let body;
  try { body = await readBody(req); } catch { return [400, {error: 'Requête invalide'}]; }
  const [status, out] = await accounts.adminAction(deps, body, now);
  if (status === 200) out.accounts = await accounts.listAccounts(deps, now);
  return [status, out];
}

module.exports = async function handler(req, res) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'private, no-store');
  const denied = await guard(req, ['GET', 'POST']);
  if (denied) return res.status(denied[0]).json({error: denied[1]});
  try {
    const [status, body] = await handle({store: supabaseStore(), auth: accounts.supabaseAuth()}, req);
    return res.status(status).json(body);
  } catch (e) { console.error(e.message); return res.status(502).json({error: 'Comptes indisponibles'}); }
};
module.exports.handle = handle;
