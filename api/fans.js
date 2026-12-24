// Espace fans : votes MVP, équipe type de la journée, pronostics.
// GET  /api/fans?season=2026-2027            résultats publics (cache CDN)
// GET  /api/fans?season=2026-2027&mine=1     votes de l'appareil (en-tête X-Fan-Id, jamais en cache)
// GET  /api/fans?season=2026-2027&leagues=1[&ligue=CODE]   mini-ligues de l'appareil, et invitation (jamais en cache)
// POST /api/fans {action: 'mvp'|'team'|'predict', ...}   vote (en-tête X-Fan-Id)
// POST /api/fans {action: 'profile', name, avatar, team}  profil du fan ; 'profile-hide' {code, hidden} : administration
// POST /api/fans {action: 'league-create', name, nick?} ; 'league-join' {code, nick?} ; 'league-leave' | 'league-delete' {code} ; 'league-remove' {code, fan}
// POST /api/fans {action: 'email-code', email, lang} puis {action: 'email-verify', code} ; 'email-unlink', 'erase' (tout effacer)
// POST /api/fans {action: 'fixture'|'fixture-delete', ...}  calendrier, espace pro seulement
// Même accès que /api/stats : public si PUBLIC_ACCESS=1, sinon mot de passe de l'espace pro.
'use strict';
const {SEASON_RE, access, cacheHeaders, supabaseStore} = require('./_lib/supabase.js');
const fans = require('./_lib/fans.js');
const {mailer} = require('./_lib/fanmail.js');
const {memo} = require('./_lib/memo.js');

const clientIp = req => String(req.headers['x-forwarded-for'] || req.headers['x-real-ip'] || req.socket?.remoteAddress || '').split(',')[0].trim();

async function readBody(req) {
  if (req.body && typeof req.body === 'object') return req.body;
  if (typeof req.body === 'string') return JSON.parse(req.body);
  let raw = '';
  for await (const chunk of req) { raw += chunk; if (raw.length > 4096) throw Error('Corps trop long'); }
  return raw ? JSON.parse(raw) : {};
}

// Traitement commun (Vercel et serveur de test) : renvoie [statut, corps, niveau de cache].
async function handle(store, salt, req, level, now = Date.now(), mail = mailer()) {
  const q = new URL(req.url, 'http://local').searchParams;
  const season = q.get('season') || undefined;
  if (season && !SEASON_RE.test(season)) return [400, {error: 'Saison invalide'}, 'private'];
  const fanId = String(req.headers['x-fan-id'] || '');
  if (req.method === 'GET') {
    if (q.get('leagues')) return [...await fans.leagues(store, salt, fanId, {season, code: q.get('ligue') ?? undefined}), 'private'];
    if (q.get('mine')) return [...await fans.mine(store, salt, fanId, {season}, mail), 'private'];
    return [200, await fans.results(store, {season}, now), level];
  }
  let body;
  try { body = await readBody(req); } catch { return [400, {error: 'Requête invalide'}, 'private']; }
  const [status, out] = await fans.cast(store, salt, {fanId, ip: clientIp(req), level, body, mail}, now);
  // Une ligue ne change pas les résultats publics, sauf si le fan vient de choisir son pseudo.
  const quiet = ['email-code', 'email-unlink'].includes(body?.action) || (String(body?.action).startsWith('league-') && !body.nick);
  // Après un vote, résultats frais (la version publique peut rester quelques minutes en cache CDN).
  if (status === 200 && !quiet) out.results = await fans.results(store, {season: season ?? body?.season}, now);
  return [status, out, 'private'];
}

// Résultats publics : gardés en mémoire par saison, et seulement pour une saison connue (sinon chaque saison inventée relirait la base).
async function publicResults(store, salt, req) {
  const season = new URL(req.url, 'http://local').searchParams.get('season') || '';
  if (season && !SEASON_RE.test(season)) return [400, {error: 'Saison invalide'}, 'private'];
  if (season && !(await memo('saisons', () => store.rows('seasons', {}, 'code'))).some(s => s.code === season)) return [404, {error: 'Saison inconnue'}, 'private'];
  return memo('fans:' + season, () => handle(store, salt, req, 'public'));
}

module.exports = async function handler(req, res) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  const a = await access(req, ['GET', 'POST']);
  if (a.error) { cacheHeaders(res, 'private'); return res.status(a.error[0]).json({error: a.error[1]}); }
  const salt = process.env.FAN_SALT || process.env.SUPABASE_SERVICE_ROLE_KEY;
  try {
    const shared = a.level === 'public' && req.method === 'GET' && !['mine', 'leagues'].some(k => new URL(req.url, 'http://local').searchParams.get(k));
    const [status, body, cache] = await (shared ? publicResults(supabaseStore(), salt, req) : handle(supabaseStore(), salt, req, a.level));
    cacheHeaders(res, status === 200 && cache === 'public' ? 'public' : 'private');
    return res.status(status).json(body);
  } catch (e) { console.error(e.message); cacheHeaders(res, 'private'); return res.status(502).json({error: 'Espace fans indisponible'}); }
};
module.exports.handle = handle;
module.exports.publicResults = publicResults;
