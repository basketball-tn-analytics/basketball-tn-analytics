// Rubrique Actualités : articles rédigés et relus.
// GET  /api/news                         articles publiés (public, cache CDN) ; tous les articles pour l'administrateur
// GET  /api/news?official=1              actualités officielles de la FTBB (titre, date, catégorie, lien), cache CDN 30 min
// POST /api/news {action: 'save'|'delete', ...}   administrateur du site uniquement (mot de passe de l'espace pro)
// Même accès en lecture que /api/stats : public si PUBLIC_ACCESS=1, sinon espace pro ou compte club.
'use strict';
const {access, cacheHeaders, supabaseStore} = require('./_lib/supabase.js');
const news = require('./_lib/news.js');
const official = require('./_lib/official.js');

async function readBody(req) {
  if (req.body && typeof req.body === 'object') return req.body;
  if (typeof req.body === 'string') return JSON.parse(req.body);
  let raw = '';
  for await (const chunk of req) { raw += chunk; if (raw.length > 200000) throw Error('Corps trop long'); }
  return raw ? JSON.parse(raw) : {};
}

// Traitement commun (Vercel et serveur de test) : renvoie [statut, corps, niveau de cache].
async function handle(store, req, level, now = Date.now(), fetchText) {
  if (req.method === 'GET' && /[?&]official=1(&|$)/.test(String(req.url ?? ''))) {
    try { return [200, await official.officialNews(fetchText, now), 'official']; } catch { return [502, {error: 'Actualités officielles indisponibles'}, 'private']; }
  }
  if (req.method === 'GET') return [200, await news.list(store, level), level];
  let body;
  try { body = await readBody(req); } catch { return [400, {error: 'Requête invalide'}, 'private']; }
  const [status, out] = await news.save(store, level, body, now);
  if (status === 200) out.articles = (await news.list(store, level)).articles;
  return [status, out, 'private'];
}

module.exports = async function handler(req, res) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  const a = await access(req, ['GET', 'POST']);
  if (a.error) { cacheHeaders(res, 'private'); return res.status(a.error[0]).json({error: a.error[1]}); }
  try {
    const [status, body, cache] = await handle(supabaseStore(), req, a.level);
    cacheHeaders(res, status === 200 && (cache === 'public' || cache === 'official') ? 'public' : 'private');
    // Flux officiel : identique pour tous, gardé 30 min par le CDN.
    if (status === 200 && cache === 'official') res.setHeader('Cache-Control', 'public, max-age=600, s-maxage=1800, stale-while-revalidate=3600');
    return res.status(status).json(body);
  } catch (e) { console.error(e.message); cacheHeaders(res, 'private'); return res.status(502).json({error: 'Actualités indisponibles'}); }
};
module.exports.handle = handle;
