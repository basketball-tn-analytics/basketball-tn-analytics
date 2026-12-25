// Pages rendues par le serveur (réécritures dans vercel.json) : /article/<adresse>, /articles, /joueur/<adresse>, /joueurs,
// /club/<adresse>, /ligue/<code> (invitation à une mini-ligue), /classement (et /ar/…, /en/…), /sitemap.xml et /llms.txt,
// /couverture/<langue>/<adresse> (image de partage d'un article). Articles publiés seulement, même règle d'accès
// public que /api/news et /api/stats. Voir _lib/pages.js et _lib/leaguepages.js.
'use strict';
const {access, cacheHeaders, supabaseStore} = require('./_lib/supabase.js');
const news = require('./_lib/news.js');
const pages = require('./_lib/pages.js');
const league = require('./_lib/leaguepages.js');
const profiles = require('./_lib/profiles.js');
const stats = require('./stats.js');
const {memo} = require('./_lib/memo.js');
const {publicInvite} = require('./_lib/fanleagues.js');
const {cover} = require('./_lib/cover.js');

// Mise en forme partagée avec l'application (modules ES de public/).
async function ui() {
  // Chemins écrits en entier : Vercel ne prépare que les modules qu'il peut lire dans le code.
  const [n, v, ...rest] = (await Promise.all([import('../public/news.js'), import('../public/visual.js'), import('../public/directory.js'), import('../public/competitions.js'), import('../public/standings.js'), import('../public/boxscore.js'), import('../public/phases.js')])).map(m => ({...m.default, ...m}));
  return Object.assign({}, ...rest, n, {clubColor: v.clubColor});
}
const load = store => async () => {
  const [{articles}, teams] = await Promise.all([news.list(store, 'public'), store.rows('team_profiles', {}, 'team_code,full_name,logo_url,logo_rights_ok')]);
  return {articles, teams};
};
// Joueurs, clubs et classement : lecture de /api/stats, fiches publiques et calendrier.
const loadLeague = (store, read = stats.load) => async () => {
  const [data, sheets, fixtures] = await Promise.all([read(), profiles.list(store, 'public'), store.rows('fixtures', {}, 'id,season_code,round_no,home_team,away_team,tipoff_at,time_tbc')]);
  return {data, profiles: sheets, fixtures};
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
    const [status, type, body, location] = await pages.handle(q, {load: () => memo('pages', load(supabaseStore())), loadLeague: () => memo('pages-league', loadLeague(supabaseStore())), loadInvite: code => publicInvite(supabaseStore(), code), ui, draw: cover});
    cacheHeaders(res, status === 200 || status === 301 ? 'public' : 'private');
    if (location) { res.setHeader('Location', location); return res.status(status).end(); }
    return send(status, type, body);
  } catch (e) {
    console.error(e.message); cacheHeaders(res, 'private');
    // Un lien partagé reste lisible : l'application affiche le même article.
    if (q.page === 'article' && q.slug) { res.setHeader('Location', '/#tab=news&article=' + encodeURIComponent(q.slug)); return res.status(302).end(); }
    if (q.page === 'invite' && q.slug) { res.setHeader('Location', pages.inviteApp(q.slug, q.lang)); return res.status(302).end(); }
    if (q.page === 'cover') { res.setHeader('Location', '/og-image.png'); return res.status(302).end(); }
    const lang = ['ar', 'en'].includes(q.lang) ? q.lang : 'fr';
    return send(503, 'text/html; charset=utf-8', (league.PAGES.includes(q.page) ? league : pages).messagePage('down', lang));
  }
};
module.exports.ui = ui;
module.exports.load = load;
module.exports.loadLeague = loadLeague;
