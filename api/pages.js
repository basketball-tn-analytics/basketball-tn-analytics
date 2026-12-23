// Pages rendues par le serveur (réécritures dans vercel.json) : /article/<adresse>, /articles (et /ar/…, /en/…),
// /sitemap.xml et /llms.txt. Articles publiés seulement, même règle d'accès public que /api/news. Voir _lib/pages.js.
'use strict';
const {access, cacheHeaders, supabaseStore} = require('./_lib/supabase.js');
const news = require('./_lib/news.js');
const pages = require('./_lib/pages.js');
const {memo} = require('./_lib/memo.js');

// Mise en forme partagée avec l'application (modules ES de public/).
async function ui() {
  const [n, v] = await Promise.all([import('../public/news.js'), import('../public/visual.js')]);
  return {...(n.renderBody ? n : n.default), clubColor: (v.clubColor ? v : v.default).clubColor};
}
const load = store => async () => {
  const [{articles}, teams] = await Promise.all([news.list(store, 'public'), store.rows('team_profiles', {}, 'team_code,full_name,logo_url,logo_rights_ok')]);
  return {articles, teams};
};
const query = req => { const q = new URL(req.url, 'http://local').searchParams; return Object.fromEntries(['page', 'slug', 'lang'].map(k => [k, req.query?.[k] ?? q.get(k) ?? undefined])); };

module.exports = async function handler(req, res) {
  const q = query(req), send = (status, type, body) => { res.setHeader('Content-Type', type); return res.status(status).send(body); };
  // Un visiteur du site n'envoie jamais d'identifiants vers ces pages : seul l'accès public est servi.
  const a = await access({method: req.method === 'HEAD' ? 'GET' : req.method, url: req.url, headers: {...req.headers, authorization: ''}});
  if (a.error) {
    cacheHeaders(res, 'private');
    if (a.error[0] !== 401) return send(a.error[0], 'text/plain; charset=utf-8', a.error[1]);
    res.setHeader('Location', '/'); return res.status(302).end();
  }
  try {
    const [status, type, body, location] = await pages.handle(q, {load: () => memo('pages', load(supabaseStore())), ui});
    cacheHeaders(res, status === 200 ? 'public' : 'private');
    if (location) { res.setHeader('Location', location); return res.status(status).end(); }
    return send(status, type, body);
  } catch (e) {
    console.error(e.message); cacheHeaders(res, 'private');
    // Un lien partagé reste lisible : l'application affiche le même article.
    if (q.page === 'article' && q.slug) { res.setHeader('Location', '/#tab=news&article=' + encodeURIComponent(q.slug)); return res.status(302).end(); }
    return send(503, 'text/html; charset=utf-8', pages.messagePage('down', ['ar', 'en'].includes(q.lang) ? q.lang : 'fr'));
  }
};
module.exports.ui = ui;
module.exports.load = load;
