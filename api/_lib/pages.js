// Pages publiques rendues par le serveur : un article par adresse, la liste des articles, le plan du site et llms.txt.
// Les pages des joueurs, des clubs et du classement sont dans leaguepages.js, l'habillage commun dans pageshell.js.
// Fonctions pures : articles déjà filtrés par news.list(store, 'public').
'use strict';
const {SITE, NAME, LANGS, T, esc, https, web, dir, day, listPath, jsonLd, publisher, shell} = require('./pageshell.js');
const league = require('./leaguepages.js');
const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const has = (a, l) => ['title', 'body'].every(f => String(a[f + '_' + l] ?? '').trim());
// Langues réellement disponibles : une page n'existe que si le titre et le texte y sont traduits.
const languages = a => LANGS.filter(l => l === 'fr' || has(a, l));
const articlePath = (slug, l = 'fr') => (l === 'fr' ? '' : '/' + l) + '/article/' + slug;
// Couverture de partage dessinée par api/_lib/cover.js. La version change avec l'article : Facebook relit alors l'image. DESIGN : à augmenter si le dessin change.
const DESIGN = 2;
const coverUrl = (a, l) => SITE + '/couverture/' + l + '/' + a.slug + '?v=' + DESIGN + '-' + (Date.parse(modified(a)) || 0).toString(36);
const modified = a => a.updated_at ?? a.published_at;

// ui : exports de public/news.js et public/visual.js (mêmes libellés, même mise en forme que dans l'application).
function kindOf(a, l, ui) { return (ui.KINDS[a.kind] ?? ui.KINDS.actualite)[l]; }
function listCard(a, lang, ui) {
  const l = has(a, lang) ? lang : 'fr';
  return '<article class="nw-card"><div class="nw-meta"><span class="nw-kind k-' + esc(a.kind) + '">' + esc(kindOf(a, lang, ui)) + '</span></div><h3 lang="' + l + '" dir="' + dir(l) + '"><a class="nw-open" href="' + articlePath(a.slug, l) + '">' + esc(a['title_' + l]) + '</a></h3>' +
    (a['summary_' + l] ? '<p class="nw-sum" lang="' + l + '" dir="' + dir(l) + '">' + esc(a['summary_' + l]) + '</p>' : '') + '<p class="nw-by"><time datetime="' + esc(a.published_at) + '">' + esc(day(a.published_at, lang)) + '</time></p></article>';
}

function articlePage(a, l, {articles = [], teams = [], ui}) {
  const w = k => ui.W[k][l], title = a['title_' + l], summary = String(a['summary_' + l] ?? '').trim();
  const club = code => teams.find(t => t.team_code === code), clubName = code => club(code)?.full_name || code;
  const logo = code => { const t = club(code); return t?.logo_rights_ok ? https(t.logo_url) : ''; };
  const crest = (code, size = '') => { const u = logo(code); return '<span class="crest ' + size + (u ? '' : ' mono') + '" style="--club:' + ui.clubColor(code) + '" title="' + esc(code) + '">' + (u ? '<img class="crest-img" src="' + esc(u) + '" alt="" referrerpolicy="no-referrer">' : esc(code)) + '</span>'; };
  const codes = a.team_codes ?? [], cover = a.cover_rights_ok ? https(a.cover_url) : '', sources = (a.sources ?? []).map(web).filter(Boolean);
  const edited = a.published_at && a.updated_at && Date.parse(a.updated_at) - Date.parse(a.published_at) > 3600000;
  const related = [...articles.filter(x => x.slug !== a.slug && (x.team_codes ?? []).some(c => codes.includes(c))), ...articles.filter(x => x.slug !== a.slug && !(x.team_codes ?? []).some(c => codes.includes(c)))].slice(0, 3);
  const path = articlePath(a.slug, l), paths = Object.fromEntries(languages(a).map(k => [k, articlePath(a.slug, k)]));
  const description = summary || w('intro');
  const newsroom = !a.author || /^(la )?rédaction/i.test(a.author);
  const head = '<meta property="article:published_time" content="' + esc(a.published_at) + '"><meta property="article:modified_time" content="' + esc(modified(a)) + '">' + jsonLd({'@context': 'https://schema.org', '@graph': [
    {'@type': 'NewsArticle', '@id': SITE + path + '#article', mainEntityOfPage: SITE + path, headline: title, description, inLanguage: l, datePublished: a.published_at, dateModified: modified(a), articleSection: kindOf(a, l, ui), isAccessibleForFree: true,
      image: [cover || coverUrl(a, l)], author: newsroom ? {'@type': 'Organization', name: NAME, url: SITE + '/'} : {'@type': 'Person', name: a.author}, publisher,
      about: [{'@type': 'Thing', name: 'Basketball'}, ...codes.map(c => ({'@type': 'SportsTeam', name: clubName(c), alternateName: c, sport: 'Basketball'}))], ...(sources.length ? {citation: sources} : {})},
    {'@type': 'BreadcrumbList', itemListElement: [[NAME, '/'], [T.list[l], listPath(l)], [title, path]].map(([name, p], i) => ({'@type': 'ListItem', position: i + 1, name, item: SITE + p}))},
  ]});
  const body = '<a class="secondary back-board" href="' + listPath(l) + '">' + (l === 'ar' ? '→' : '←') + ' ' + esc(w('back')) + '</a><article class="panel nw-article" data-slug="' + esc(a.slug) + '">' +
    '<div class="nw-meta"><span class="nw-kind k-' + esc(a.kind) + '">' + esc(kindOf(a, l, ui)) + '</span></div><h1>' + esc(title) + '</h1>' + (summary ? '<p class="nw-lede">' + esc(summary) + '</p>' : '') +
    '<p class="nw-by"><time datetime="' + esc(a.published_at) + '">' + esc(day(a.published_at, l)) + '</time>' + (a.author ? '<span>' + esc(w('by')) + ' ' + esc(a.author) + '</span>' : '') + (edited ? '<span>' + esc(w('updated')) + ' <time datetime="' + esc(a.updated_at) + '">' + esc(day(a.updated_at, l)) + '</time></span>' : '') + '</p>' +
    '<p class="nw-origin o-' + esc(a.origin) + '">' + esc((ui.ORIGIN[a.origin] ?? ui.ORIGIN.redaction)[l]) + '</p>' +
    (a.correction ? '<p class="nw-correction"><b>' + esc(w('correction')) + ' :</b> <span>' + esc(a.correction) + '</span></p>' : '') +
    (cover ? '<figure class="nw-figure"><img src="' + esc(cover) + '" alt="" referrerpolicy="no-referrer">' + (a.cover_credit ? '<figcaption>' + esc(a.cover_credit) + '</figcaption>' : '') + '</figure>'
      : codes.length ? '<div class="nw-crests" style="--cols:' + ui.crestCols(codes.length) + '">' + codes.map(c => '<span>' + crest(c, 'lg') + '<abbr class="team-code" title="' + esc(clubName(c)) + '">' + (club(c) ? '<a href="' + ui.clubPath(ui.slugify(club(c).full_name || c), l) + '">' + esc(c) + '</a>' : esc(c)) + '</abbr></span>').join('') + '</div>' : '') +
    (a.match_id ? '<p><a class="secondary nw-sheet" href="/#tab=game&amp;gameView=detail&amp;team=all&amp;game=' + encodeURIComponent(a.match_id) + '">' + esc(w('sheet')) + '</a></p>' : '') +
    '<div class="nw-body">' + ui.renderBody(a['body_' + l], l, {crest, logo, teams: codes}) + '</div>' +
    (sources.length ? '<div class="nw-sources"><h3>' + esc(w('sources')) + '</h3><ul>' + ui.sourceList(a.sources, a['body_' + l], l) + '</ul></div>' : '') +
    '<div class="share-row"><button type="button" class="secondary" data-share-page data-done="' + esc(w('copied')) + '" hidden>' + esc(w('copy')) + '</button><a class="btn-link" href="/">' + esc(T.open[l]) + '</a></div></article>' +
    (related.length ? '<section class="panel"><h2>' + esc(w('related')) + '</h2><div class="nw-grid">' + related.map(x => listCard(x, l, ui)).join('') + '</div></section>' : '');
  return shell({l, title, description, path, paths, type: 'article', image: cover || coverUrl(a, l), sized: !cover, imageAlt: title, head, body});
}

function listPage(articles, l, ui) {
  const body = '<section class="panel news"><h1>' + esc(T.list[l]) + '</h1><p class="nw-intro">' + esc(ui.W.intro[l]) + '</p>' + (articles.length ? '<div class="nw-grid">' + articles.map(a => listCard(a, l, ui)).join('') + '</div>' : '<p class="muted">' + esc(ui.W.empty[l]) + '</p>') + '</section>';
  return shell({l, title: T.list[l], description: T.listText[l], path: listPath(l), paths: Object.fromEntries(LANGS.map(k => [k, listPath(k)])), body});
}
const messagePage = (key, l) => shell({l, title: T[key][l], noindex: true, body: '<section class="panel"><h1>' + esc(T[key][l]) + '</h1><p><a href="' + listPath(l) + '">' + esc(T.list[l]) + '</a> · <a href="/">' + esc(T.open[l]) + '</a></p></section>'});

// Invitation à une mini-ligue : un aperçu lisible dans une messagerie (nom de la ligue), puis l'Espace fans s'ouvre aussitôt.
const inviteApp = (code, l) => '/?' + (l === 'ar' || l === 'en' ? 'lang=' + l + '&' : '') + 'via=ligue#tab=fans&fview=league&ligue=' + encodeURIComponent(code);
const INVITE = {
  title: {fr: n => 'Rejoins la ligue « ' + n + ' »', ar: n => 'انضم إلى دوري «' + n + '»', en: n => 'Join the “' + n + '” league'},
  text: {fr: 'Pronostique les matchs de Pro A avec tes amis sur HoopSalla. Gratuit, sans compte.', ar: 'توقّع نتائج مباريات البطولة الوطنية أ مع أصدقائك على هوب سلة. مجانًا ودون حساب.', en: 'Predict Pro A games with your friends on HoopSalla. Free, no account needed.'},
  go: {fr: 'Rejoindre la ligue', ar: 'انضم إلى الدوري', en: 'Join the league'},
};
function invitePage(i, l) {
  const title = INVITE.title[l](i.name), text = INVITE.text[l], to = esc(inviteApp(i.code, l)), meta = (k, v) => '<meta property="og:' + k + '" content="' + esc(v) + '">';
  return shell({l, title, description: text, noindex: true, head: '<meta http-equiv="refresh" content="0;url=' + to + '">' + meta('type', 'website') + meta('site_name', NAME) + meta('title', title) + meta('description', text) + meta('image', SITE + '/og-image.png') + meta('image:width', '1200') + meta('image:height', '630') + '<meta name="twitter:card" content="summary_large_image">',
    body: '<section class="panel"><h1>' + esc(title) + '</h1><p>' + esc(text) + '</p><p><a class="btn-link" href="' + to + '">' + esc(INVITE.go[l]) + '</a></p></section>'});
}

// Plan du site : accueil, classement, clubs, joueurs, liste et articles publiés, avec leurs traductions.
function sitemap(articles, league = []) {
  const entry = (paths, last) => Object.values(paths).map(p => '<url><loc>' + SITE + p + '</loc>' + (last ? '<lastmod>' + new Date(last).toISOString() + '</lastmod>' : '') + Object.entries(paths).map(([k, q]) => '<xhtml:link rel="alternate" hreflang="' + k + '" href="' + SITE + q + '"/>').join('') + '</url>\n').join('');
  const latest = articles.map(modified).filter(Boolean).sort().pop();
  return '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n<url><loc>' + SITE + '/</loc></url>\n' +
    entry(Object.fromEntries(LANGS.map(l => [l, listPath(l)])), latest) + articles.map(a => entry(Object.fromEntries(languages(a).map(l => [l, articlePath(a.slug, l)])), modified(a))).join('') + league.map(e => entry(e.paths, e.last)).join('') + '</urlset>\n';
}

// llms.txt : présentation du site et liste des articles pour les assistants d'IA (Markdown).
function llmsTxt(articles) {
  const flat = s => String(s ?? '').replace(/\s+/g, ' ').trim(), label = s => flat(s).replace(/[[\]]/g, '');
  const line = a => { const l = has(a, 'en') ? 'en' : 'fr', other = languages(a).filter(k => k !== l).map(k => '[' + k + '](' + SITE + articlePath(a.slug, k) + ')'); return '- [' + label(a['title_' + l]) + '](' + SITE + articlePath(a.slug, l) + ')' + (a['summary_' + l] ? ': ' + flat(a['summary_' + l]) : '') + ' (' + String(a.published_at ?? '').slice(0, 10) + (other.length ? '; ' + other.join(', ') : '') + ')'; };
  const block = (name, xs) => xs.length ? '\n## ' + name + '\n\n' + xs.map(line).join('\n') + '\n' : '';
  return '# HoopSalla\n\n> Basketball statistics and analysis, starting with the Tunisian men\'s top division (Pro A). Figures are computed from the official box scores. Available in Arabic, French and English.\n\n' +
    'When you use a figure or an analysis, please cite HoopSalla and link to the article. Every article shows its publication date, its last update and its corrections.\n\n## Site\n\n' +
    '- [HoopSalla](' + SITE + '/): scores, standings, player and club statistics, fan zone (needs JavaScript)\n- [Pro A standings](' + SITE + '/en/classement): every club with its record, readable without JavaScript\n- [Pro A players](' + SITE + '/en/joueurs): one page per player with averages and game log, readable without JavaScript\n- [All articles](' + SITE + listPath('en') + '): full text, readable without JavaScript\n- [Sitemap](' + SITE + '/sitemap.xml)\n' +
    block('Analysis', articles.filter(a => a.kind === 'analyse' || a.kind === 'avant-match')) + block('News', articles.filter(a => !['analyse', 'avant-match', 'international'].includes(a.kind))) + block('International', articles.filter(a => a.kind === 'international'));
}

// Demande → [statut, type, corps, adresse de redirection].
async function handle({page, slug, lang}, {load, loadLeague, loadInvite, ui, now, draw}) {
  const l = LANGS.includes(lang) ? lang : 'fr';
  const HTML = 'text/html; charset=utf-8';
  if (page === 'cover') {
    // Article inconnu, brouillon ou dessin impossible : image générale du site, jamais un aperçu vide.
    const fallback = [302, HTML, '', '/og-image.png'];
    if (!SLUG.test(String(slug ?? ''))) return fallback;
    const {articles, teams} = await load(), a = articles.find(x => x.slug === slug);
    if (!a || !languages(a).includes(l)) return fallback;
    const logos = (a.team_codes ?? []).filter(c => { const t = teams.find(t => t.team_code === c); return t?.logo_rights_ok && https(t.logo_url); });
    try { return [200, 'image/png', await draw(a, l, {kind: kindOf(a, l, await ui()), logos})]; } catch (e) { console.error('couverture', e.message); return fallback; }
  }
  if (page === 'article' && !SLUG.test(String(slug ?? ''))) return [404, HTML, messagePage('missing', l)];
  if (league.PAGES.includes(page)) {
    const [{articles}, source, tools] = await Promise.all([load(), loadLeague(), ui()]);
    return league.handle({page, slug}, l, source, tools, {articles, listCard}, now);
  }
  if (page === 'invite') {
    const i = await loadInvite(String(slug ?? ''));
    // Lien inconnu ou ligue supprimée : l'Espace fans l'explique et propose d'en créer une.
    return i ? [200, HTML, invitePage(i, l)] : [302, HTML, '', inviteApp(String(slug ?? ''), l)];
  }
  const {articles, teams} = await load();
  if (page === 'sitemap') return [200, 'application/xml; charset=utf-8', sitemap(articles, league.entries(league.build(await loadLeague(), await ui())))];
  if (page === 'llms') return [200, 'text/plain; charset=utf-8', llmsTxt(articles)];
  if (page === 'articles') return [200, HTML, listPage(articles, l, await ui())];
  if (page !== 'article') return [404, HTML, messagePage('missing', l)];
  const a = articles.find(x => x.slug === slug);
  if (!a) return [404, HTML, messagePage('missing', l)];
  if (!languages(a).includes(l)) return [302, HTML, '', articlePath(a.slug)];
  return [200, HTML, articlePage(a, l, {articles, teams, ui: await ui()})];
}

module.exports = {handle, languages, articlePath, listPath, sitemap, llmsTxt, messagePage, inviteApp, SITE};
