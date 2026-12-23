// Pages publiques rendues par le serveur : un article par adresse, la liste des articles, le plan du site et llms.txt.
// Le site lui-même s'affiche en JavaScript : ces pages donnent aux moteurs de recherche, aux aperçus de partage et aux
// assistants d'IA le texte complet, sans script. Fonctions pures : articles déjà filtrés par news.list(store, 'public').
'use strict';
const SITE = 'https://www.hoopsalla.xyz', NAME = 'HoopSalla';
const LANGS = ['fr', 'ar', 'en'], OG = {fr: 'fr_FR', ar: 'ar_TN', en: 'en_US'}, LOCALE = {fr: 'fr-FR', ar: 'ar-TN-u-nu-latn', en: 'en-GB'};
const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const FONTS = 'https://fonts.googleapis.com/css2?family=Barlow:wght@400;500;600;700;800&family=Barlow+Condensed:wght@600;700;800&family=Cairo:wght@400;600;700;800&family=Outfit:wght@800&display=swap';
const T = {
  slogan: {fr: 'Le basket arabe en chiffres', ar: 'كرة السلة العربية بالأرقام', en: 'Arab basketball by the numbers'},
  list: {fr: 'Analyses et actualités du basket tunisien', ar: 'تحليلات وأخبار كرة السلة التونسية', en: 'Tunisian basketball analysis and news'},
  listText: {fr: 'Analyses chiffrées, avant-matchs et actualités du championnat tunisien de basket (Pro A), en français, arabe et anglais.', ar: 'تحليلات بالأرقام وما قبل المباريات وأخبار البطولة التونسية لكرة السلة (Pro A) بالعربية والفرنسية والإنجليزية.', en: 'Numbers-based analysis, previews and news from the Tunisian basketball league (Pro A), in French, Arabic and English.'},
  missing: {fr: 'Article introuvable ou retiré', ar: 'المقال غير موجود أو تم سحبه', en: 'Article not found or withdrawn'},
  down: {fr: 'Articles indisponibles pour le moment', ar: 'المقالات غير متاحة حاليًا', en: 'Articles are unavailable right now'},
  open: {fr: 'Résultats, classement et statistiques', ar: 'النتائج والترتيب والإحصائيات', en: 'Scores, standings and stats'},
  privacy: {fr: 'Confidentialité', ar: 'الخصوصية', en: 'Privacy'},
  langs: {fr: 'Langue', ar: 'اللغة', en: 'Language'},
};
// Mêmes liens que le pied de page de public/index.html.
const SOCIAL = '<p class="foot-social"><a href="https://www.instagram.com/hoopsalla/" target="_blank" rel="noopener me"><svg aria-hidden="true" viewBox="0 0 24 24"><rect x="3.5" y="3.5" width="17" height="17" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17" cy="7" r=".8"/></svg>Instagram</a><a href="https://www.facebook.com/hoopsalla/" target="_blank" rel="noopener me"><svg aria-hidden="true" viewBox="0 0 24 24"><path d="M14 21v-8h3l.5-3.5H14V7.4c0-1.1.5-1.9 2-1.9h1.6V2.6A17 17 0 0 0 15.2 2.4c-2.6 0-4.4 1.6-4.4 4.6v2.5H8V13h2.8v8z"/></svg>Facebook</a></p>';
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const https = u => { try { const x = new URL(u); return x.protocol === 'https:' ? x.href : ''; } catch { return ''; } };
const web = u => { try { const x = new URL(u); return /^https?:$/.test(x.protocol) ? x.href : ''; } catch { return ''; } };
const host = u => new URL(u).hostname.replace(/^www\./, '');
const dir = l => l === 'ar' ? 'rtl' : 'ltr';
const day = (iso, l) => iso ? new Date(iso).toLocaleDateString(LOCALE[l], {day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Africa/Tunis'}) : '';
const has = (a, l) => ['title', 'body'].every(f => String(a[f + '_' + l] ?? '').trim());
// Langues réellement disponibles : une page n'existe que si le titre et le texte y sont traduits.
const languages = a => LANGS.filter(l => l === 'fr' || has(a, l));
const articlePath = (slug, l = 'fr') => (l === 'fr' ? '' : '/' + l) + '/article/' + slug;
const listPath = (l = 'fr') => (l === 'fr' ? '' : '/' + l) + '/articles';
const modified = a => a.updated_at ?? a.published_at;

// Données structurées : bloc JSON inerte (jamais exécuté), « < » neutralisé pour ne pas fermer la balise.
const jsonLd = o => '<script type="application/ld+json">' + JSON.stringify(o).replace(/</g, '\\u003c') + '</script>';
const publisher = {'@type': 'Organization', name: NAME, url: SITE + '/', sameAs: ['https://www.instagram.com/hoopsalla/', 'https://www.facebook.com/hoopsalla/'], logo: {'@type': 'ImageObject', url: SITE + '/apple-touch-icon.png'}};

function shell({l, title, description, path = '', paths = {}, type = 'website', image, head = '', body, noindex = false}) {
  const alternates = Object.entries(paths);
  return '<!doctype html>\n<html lang="' + l + '" dir="' + dir(l) + '"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="theme-color" content="#0a1530">' +
    '<title>' + esc(title) + ' · ' + NAME + '</title>' + (description ? '<meta name="description" content="' + esc(description) + '">' : '') +
    (noindex ? '<meta name="robots" content="noindex">' : '<meta name="robots" content="max-image-preview:large,max-snippet:-1"><link rel="canonical" href="' + SITE + esc(path) + '">' +
      alternates.map(([k, p]) => '<link rel="alternate" hreflang="' + k + '" href="' + SITE + esc(p) + '">').join('') + '<link rel="alternate" hreflang="x-default" href="' + SITE + esc(paths.fr ?? path) + '">' +
      '<meta property="og:type" content="' + type + '"><meta property="og:url" content="' + SITE + esc(path) + '"><meta property="og:site_name" content="' + NAME + '"><meta property="og:title" content="' + esc(title) + '"><meta property="og:description" content="' + esc(description) + '">' +
      '<meta property="og:image" content="' + esc(image || SITE + '/og-image.png') + '">' + (image ? '' : '<meta property="og:image:width" content="1200"><meta property="og:image:height" content="630">') +
      '<meta property="og:locale" content="' + OG[l] + '">' + alternates.filter(([k]) => k !== l).map(([k]) => '<meta property="og:locale:alternate" content="' + OG[k] + '">').join('') + '<meta name="twitter:card" content="summary_large_image">') + head +
    '<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin><link rel="stylesheet" href="' + esc(FONTS) + '"><link rel="icon" href="/favicon.svg" type="image/svg+xml"><link rel="apple-touch-icon" href="/apple-touch-icon.png"><link rel="stylesheet" href="/styles.css"></head>\n' +
    '<body class="article-page"><header class="annex-header"><a class="brand" href="/"><span class="logo" aria-hidden="true"></span><div><span class="brand-name">hoopsalla</span> <small>' + esc(T.slogan[l]) + '</small></div></a>' +
    (alternates.length > 1 ? '<nav class="lang-switch" aria-label="' + esc(T.langs[l]) + '">' + alternates.map(([k, p]) => '<a href="' + esc(p) + '" hreflang="' + k + '" lang="' + k + '" data-page-lang="' + k + '"' + (k === l ? ' class="active" aria-current="page"' : '') + '>' + (k === 'ar' ? 'ع' : k.toUpperCase()) + '</a>').join('') + '</nav>' : '') + '</header>\n' +
    '<main>' + body + '</main>\n<footer><p class="foot-brand"><span class="logo" aria-hidden="true"></span><span><b class="brand-name">hoopsalla</b><span>' + esc(T.slogan[l]) + '</span></span></p>' + SOCIAL + '<p class="foot-text"><a href="/">' + esc(T.open[l]) + '</a> · <a href="' + listPath(l) + '">' + esc(T.list[l]) + '</a> · <a href="/confidentialite.html">' + esc(T.privacy[l]) + '</a></p></footer>' +
    '<script type="module" src="/article.js"></script></body></html>';
}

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
      image: [cover || SITE + '/og-image.png'], author: newsroom ? {'@type': 'Organization', name: NAME, url: SITE + '/'} : {'@type': 'Person', name: a.author}, publisher,
      about: [{'@type': 'Thing', name: 'Basketball'}, ...codes.map(c => ({'@type': 'SportsTeam', name: clubName(c), alternateName: c, sport: 'Basketball'}))], ...(sources.length ? {citation: sources} : {})},
    {'@type': 'BreadcrumbList', itemListElement: [[NAME, '/'], [T.list[l], listPath(l)], [title, path]].map(([name, p], i) => ({'@type': 'ListItem', position: i + 1, name, item: SITE + p}))},
  ]});
  const body = '<a class="secondary back-board" href="' + listPath(l) + '">' + (l === 'ar' ? '→' : '←') + ' ' + esc(w('back')) + '</a><article class="panel nw-article" data-slug="' + esc(a.slug) + '">' +
    '<div class="nw-meta"><span class="nw-kind k-' + esc(a.kind) + '">' + esc(kindOf(a, l, ui)) + '</span></div><h1>' + esc(title) + '</h1>' + (summary ? '<p class="nw-lede">' + esc(summary) + '</p>' : '') +
    '<p class="nw-by"><time datetime="' + esc(a.published_at) + '">' + esc(day(a.published_at, l)) + '</time>' + (a.author ? '<span>' + esc(w('by')) + ' ' + esc(a.author) + '</span>' : '') + (edited ? '<span>' + esc(w('updated')) + ' <time datetime="' + esc(a.updated_at) + '">' + esc(day(a.updated_at, l)) + '</time></span>' : '') + '</p>' +
    '<p class="nw-origin o-' + esc(a.origin) + '">' + esc((ui.ORIGIN[a.origin] ?? ui.ORIGIN.redaction)[l]) + '</p>' +
    (a.correction ? '<p class="nw-correction"><b>' + esc(w('correction')) + ' :</b> <span>' + esc(a.correction) + '</span></p>' : '') +
    (cover ? '<figure class="nw-figure"><img src="' + esc(cover) + '" alt="" referrerpolicy="no-referrer">' + (a.cover_credit ? '<figcaption>' + esc(a.cover_credit) + '</figcaption>' : '') + '</figure>'
      : codes.length ? '<div class="nw-crests" style="--cols:' + ui.crestCols(codes.length) + '">' + codes.map(c => '<span>' + crest(c, 'lg') + '<abbr class="team-code" title="' + esc(clubName(c)) + '">' + esc(c) + '</abbr></span>').join('') + '</div>' : '') +
    (a.match_id ? '<p><a class="secondary nw-sheet" href="/#tab=game&amp;gameView=detail&amp;team=all&amp;game=' + encodeURIComponent(a.match_id) + '">' + esc(w('sheet')) + '</a></p>' : '') +
    '<div class="nw-body">' + ui.renderBody(a['body_' + l], l, {crest, logo, teams: codes}) + '</div>' +
    (sources.length ? '<div class="nw-sources"><h3>' + esc(w('sources')) + '</h3><ul>' + sources.map(u => '<li><a href="' + esc(u) + '" rel="noopener nofollow" target="_blank">' + esc(host(u)) + '</a></li>').join('') + '</ul></div>' : '') +
    '<div class="share-row"><button type="button" class="secondary" data-share-page data-done="' + esc(w('copied')) + '" hidden>' + esc(w('copy')) + '</button><a class="btn-link" href="/">' + esc(T.open[l]) + '</a></div></article>' +
    (related.length ? '<section class="panel"><h2>' + esc(w('related')) + '</h2><div class="nw-grid">' + related.map(x => listCard(x, l, ui)).join('') + '</div></section>' : '');
  return shell({l, title, description, path, paths, type: 'article', image: cover, head, body});
}

function listPage(articles, l, ui) {
  const body = '<section class="panel news"><h1>' + esc(T.list[l]) + '</h1><p class="nw-intro">' + esc(ui.W.intro[l]) + '</p>' + (articles.length ? '<div class="nw-grid">' + articles.map(a => listCard(a, l, ui)).join('') + '</div>' : '<p class="muted">' + esc(ui.W.empty[l]) + '</p>') + '</section>';
  return shell({l, title: T.list[l], description: T.listText[l], path: listPath(l), paths: Object.fromEntries(LANGS.map(k => [k, listPath(k)])), body});
}
const messagePage = (key, l) => shell({l, title: T[key][l], noindex: true, body: '<section class="panel"><h1>' + esc(T[key][l]) + '</h1><p><a href="' + listPath(l) + '">' + esc(T.list[l]) + '</a> · <a href="/">' + esc(T.open[l]) + '</a></p></section>'});

// Plan du site : accueil, liste et articles publiés, avec leurs traductions.
function sitemap(articles) {
  const entry = (paths, last) => Object.values(paths).map(p => '<url><loc>' + SITE + p + '</loc>' + (last ? '<lastmod>' + new Date(last).toISOString() + '</lastmod>' : '') + Object.entries(paths).map(([k, q]) => '<xhtml:link rel="alternate" hreflang="' + k + '" href="' + SITE + q + '"/>').join('') + '</url>\n').join('');
  const latest = articles.map(modified).filter(Boolean).sort().pop();
  return '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n<url><loc>' + SITE + '/</loc></url>\n' +
    entry(Object.fromEntries(LANGS.map(l => [l, listPath(l)])), latest) + articles.map(a => entry(Object.fromEntries(languages(a).map(l => [l, articlePath(a.slug, l)])), modified(a))).join('') + '</urlset>\n';
}

// llms.txt : présentation du site et liste des articles pour les assistants d'IA (Markdown).
function llmsTxt(articles) {
  const flat = s => String(s ?? '').replace(/\s+/g, ' ').trim(), label = s => flat(s).replace(/[[\]]/g, '');
  const line = a => { const l = has(a, 'en') ? 'en' : 'fr', other = languages(a).filter(k => k !== l).map(k => '[' + k + '](' + SITE + articlePath(a.slug, k) + ')'); return '- [' + label(a['title_' + l]) + '](' + SITE + articlePath(a.slug, l) + ')' + (a['summary_' + l] ? ': ' + flat(a['summary_' + l]) : '') + ' (' + String(a.published_at ?? '').slice(0, 10) + (other.length ? '; ' + other.join(', ') : '') + ')'; };
  const block = (name, xs) => xs.length ? '\n## ' + name + '\n\n' + xs.map(line).join('\n') + '\n' : '';
  return '# HoopSalla\n\n> Basketball statistics and analysis, starting with the Tunisian men\'s top division (Pro A). Figures are computed from the official box scores. Available in Arabic, French and English.\n\n' +
    'When you use a figure or an analysis, please cite HoopSalla and link to the article. Every article shows its publication date, its last update and its corrections.\n\n## Site\n\n' +
    '- [HoopSalla](' + SITE + '/): scores, standings, player and club statistics, fan zone (needs JavaScript)\n- [All articles](' + SITE + listPath('en') + '): full text, readable without JavaScript\n- [Sitemap](' + SITE + '/sitemap.xml)\n' +
    block('Analysis', articles.filter(a => a.kind === 'analyse' || a.kind === 'avant-match')) + block('News', articles.filter(a => !['analyse', 'avant-match', 'international'].includes(a.kind))) + block('International', articles.filter(a => a.kind === 'international'));
}

// Demande → [statut, type, corps, adresse de redirection].
async function handle({page, slug, lang}, {load, ui}) {
  const l = LANGS.includes(lang) ? lang : 'fr';
  const HTML = 'text/html; charset=utf-8';
  if (page === 'article' && !SLUG.test(String(slug ?? ''))) return [404, HTML, messagePage('missing', l)];
  const {articles, teams} = await load();
  if (page === 'sitemap') return [200, 'application/xml; charset=utf-8', sitemap(articles)];
  if (page === 'llms') return [200, 'text/plain; charset=utf-8', llmsTxt(articles)];
  if (page === 'articles') return [200, HTML, listPage(articles, l, await ui())];
  if (page !== 'article') return [404, HTML, messagePage('missing', l)];
  const a = articles.find(x => x.slug === slug);
  if (!a) return [404, HTML, messagePage('missing', l)];
  if (!languages(a).includes(l)) return [302, HTML, '', articlePath(a.slug)];
  return [200, HTML, articlePage(a, l, {articles, teams, ui: await ui()})];
}

module.exports = {handle, languages, articlePath, listPath, sitemap, llmsTxt, messagePage, SITE};
